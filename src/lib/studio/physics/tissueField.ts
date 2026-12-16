// The simulated tissue at a wound: the real atlas surfaces of the body wall around the first
// incision (skin, subcutaneous tissue, fascia, muscle) taken out as soft sheets (patch.ts),
// solved together (xpbd.ts) and drawn in their place. Cuts split them along the stroke,
// wounds open by the tissue's own tension, retractor blades and hands hold the edges,
// sutures draw them together, and the cut faces of each layer show along the wound.
// Approximate model: see materials.ts for what is estimated and what is sourced.

import * as THREE from 'three';
import { TISSUE_MATERIALS, tissueFor, type TissueKind } from './materials';
import { extractPatch, woundRegion, type Region } from './patch';
import { Sheet, TissueWorld, type Grip, type TearEvent, type WorldSnapshot } from './xpbd';

type V3 = [number, number, number];
/** At most this many surfaces are simulated at one wound; deeper ones keep the plain opening. */
const MAX_SHEETS = 6;
const v3 = (p: THREE.Vector3): V3 => [p.x, p.y, p.z];

export interface FieldSurface {
  structureId: string;
  nameEn: string;
  layer: string;
  mesh: THREE.Mesh;
  /** Index box [cx, cy, cz, sx, sy, sz] (cm), for the structure's long axis. */
  box?: number[];
}

export interface FieldLayer {
  structureId: string;
  nameEn: string;
  kind: TissueKind;
}

export interface TissueField {
  readonly layers: FieldLayer[];
  /** Surfaces a pointer can touch (the simulated sheets). */
  readonly meshes: THREE.Mesh[];
  /** Lateral reach of the simulated patch around the first incision (model units). */
  readonly radius: number;
  contains(point: THREE.Vector3): boolean;
  cut(points: THREE.Vector3[], outward: THREE.Vector3): number;
  grab(point: THREE.Vector3, by: Grip['by']): number | null;
  moveGrip(id: number, point: THREE.Vector3): void;
  release(id: number): void;
  releaseAll(): void;
  /** Hands or instruments holding tissue. */
  held(): number;
  /** Retractor blades on both edges of the wound, opened to `widthCm`. */
  retract(widthCm: number): void;
  /** Takes the retractors out and sutures the wound edges together. */
  close(): void;
  tick(dt: number): { moving: boolean; tears: TearEvent[] };
  stats(): { planes: number; torn: number; sutures: number; maxStrain: number };
  snapshot(): FieldSnapshot;
  restore(s: FieldSnapshot): void;
  dispose(): void;
}

export interface FieldSnapshot {
  world: WorldSnapshot;
  torn: number;
}

interface Drawn {
  sheet: Sheet;
  mesh: THREE.Mesh;
  faces: THREE.Mesh;
  strain: Float32Array;
  tris: number[] | null;
  n: number;
}

/**
 * Area-weighted vertex normals straight from the solver's arrays: the same result as
 * computeVertexNormals for an indexed surface, without its per-vertex objects (it runs every frame).
 */
function sheetNormals(g: THREE.BufferGeometry, x: Float64Array, tris: number[], n: number) {
  let attr = g.getAttribute('normal') as THREE.BufferAttribute | undefined;
  if (!attr || attr.count !== n) {
    attr = new THREE.BufferAttribute(new Float32Array(n * 3), 3);
    g.setAttribute('normal', attr);
  }
  const out = attr.array as Float32Array;
  out.fill(0);
  for (let t = 0; t < tris.length; t += 3) {
    const a = tris[t] * 3, b = tris[t + 1] * 3, c = tris[t + 2] * 3;
    const e1x = x[b] - x[a], e1y = x[b + 1] - x[a + 1], e1z = x[b + 2] - x[a + 2];
    const e2x = x[c] - x[a], e2y = x[c + 1] - x[a + 1], e2z = x[c + 2] - x[a + 2];
    const nx = e1y * e2z - e1z * e2y, ny = e1z * e2x - e1x * e2z, nz = e1x * e2y - e1y * e2x;
    out[a] += nx; out[a + 1] += ny; out[a + 2] += nz;
    out[b] += nx; out[b + 1] += ny; out[b + 2] += nz;
    out[c] += nx; out[c + 1] += ny; out[c + 2] += nz;
  }
  for (let i = 0; i < n * 3; i += 3) {
    const l = Math.hypot(out[i], out[i + 1], out[i + 2]);
    if (l > 0) { out[i] /= l; out[i + 1] /= l; out[i + 2] /= l; }
  }
  attr.needsUpdate = true;
}

/** Long axis of a structure's index box (cm), as a unit vector (fibre direction, approximate). */
function longAxis(box?: number[]): V3 | null {
  if (!box) return null;
  const [sx, sy, sz] = box.slice(3);
  if (sy >= sx && sy >= sz) return [0, 1, 0];
  if (sx >= sz) return [1, 0, 0];
  return [0, 0, 1];
}

/**
 * Builds the wound's tissue from the body-wall surfaces around the first incision.
 * Returns null when no wall surface lies under the incision.
 */
export function createTissueField(p: {
  surfaces: FieldSurface[];
  path: THREE.Vector3[];
  outward: THREE.Vector3;
  unitsPerCm: number;
  radiusCm: number;
  depthCm: number;
  parent: THREE.Object3D;
}): TissueField | null {
  const U = p.unitsPerCm;
  const R = p.radiusCm * U;
  const inward = p.outward.clone().normalize().negate();
  const path = p.path.map(v3);
  const region: Region = woundRegion(path, v3(inward), p.depthCm * U, 2 * U);
  const box = new THREE.Box3().setFromPoints(p.path).expandByScalar(R + p.depthCm * U);
  const world = new TissueWorld(U, 4);
  // With fewer substeps the solver lags a pull a little, so retractors stop earlier.
  world.tightAt = 0.6;
  const layers: FieldLayer[] = [];
  const drawn: Drawn[] = [];
  const group = new THREE.Group();
  group.name = 'simulated-tissue';
  p.parent.add(group);
  const sheets: Array<{ sheet: Sheet; depth: number; color: THREE.Color; surface: FieldSurface }> = [];

  // Skin and fascia come in regional pieces: each layer's pieces are joined into one sheet
  // (their shared borders welded). Each muscle stays its own sheet, with its own fibres.
  const groups = new Map<string, FieldSurface[]>();
  for (const s of p.surfaces) {
    const k = s.layer === 'muscles' ? `m:${s.nameEn}` : `l:${s.layer}`;
    const l = groups.get(k);
    if (l) l.push(s);
    else groups.set(k, [s]);
  }
  for (const members of groups.values()) {
    const pos: number[] = [];
    const idx: number[] = [];
    let s: FieldSurface | null = null;
    let nearest = Infinity;
    const t = new THREE.Vector3();
    for (const m of members) {
      const mesh = m.mesh;
      if (!mesh.visible) continue;
      const geom = (mesh.userData.fullGeometry as THREE.BufferGeometry | undefined) ?? mesh.geometry;
      const attr = geom.getAttribute('position');
      if (!attr) continue;
      mesh.updateWorldMatrix(true, false);
      if (!geom.boundingBox) geom.computeBoundingBox();
      const wb = geom.boundingBox!.clone().applyMatrix4(mesh.matrixWorld);
      if (!wb.intersectsBox(box)) continue;
      // The piece nearest the middle of the incision names the sheet.
      const d = wb.distanceToPoint(p.path[0]);
      if (d < nearest) {
        nearest = d;
        s = m;
      }
      const base = pos.length / 3;
      for (let i = 0; i < attr.count; i++) {
        t.fromBufferAttribute(attr, i).applyMatrix4(mesh.matrixWorld);
        pos.push(t.x, t.y, t.z);
      }
      const index = geom.getIndex();
      if (index) for (let i = 0; i < index.count; i++) idx.push(base + index.getX(i));
      else for (let i = 0; i < attr.count; i++) idx.push(base + i);
    }
    if (!s || !idx.length) continue;
    const mesh = s.mesh;
    const patch = extractPatch(pos, idx, region, R, { targetEdge: 0.6 * U, pinBand: 0.7 * U, maxTriangles: 2500, weld: 0.02 * U, cluster: 0.45 * U, facing: v3(p.outward.clone().normalize()) });
    if (!patch || patch.pinned.filter((x) => !x).length < 8) continue;
    const kind = tissueFor(s.layer, s.nameEn);
    const material = TISSUE_MATERIALS[kind];
    // Langer's lines are taken as transverse over the trunk (model +X); fibres follow the structure's long axis. Both approximate.
    const axis: V3 | null = material.axis === 'langer' ? [1, 0, 0] : material.axis === 'fibres' ? longAxis(s.box) : null;
    const sheet = new Sheet({ ...patch, material, axis, structureId: s.structureId }, U);
    let depth = 0;
    for (let i = 0; i < sheet.n; i++) depth += (sheet.x[i * 3] - path[0][0]) * inward.x + (sheet.x[i * 3 + 1] - path[0][1]) * inward.y + (sheet.x[i * 3 + 2] - path[0][2]) * inward.z;
    const src = (Array.isArray(mesh.material) ? mesh.material[0] : mesh.material) as THREE.MeshStandardMaterial;
    sheets.push({ sheet, depth: depth / sheet.n, color: src.color?.clone() ?? new THREE.Color('#d8a48f'), surface: s });
  }
  if (!sheets.length) {
    p.parent.remove(group);
    return null;
  }
  // Top layer first; each joined to the one beneath by loose connective tissue. The wall nearest the cut only (performance).
  sheets.sort((a, b) => a.depth - b.depth);
  sheets.splice(MAX_SHEETS);
  sheets.forEach((s, i) => {
    world.add(s.sheet);
    layers.push({ structureId: s.surface.structureId, nameEn: s.surface.nameEn, kind: s.sheet.material.kind });
    if (i > 0) world.attach(i - 1, i, 2.5);
    const mat = new THREE.MeshStandardMaterial({ color: s.color, roughness: 0.55, metalness: 0, side: THREE.DoubleSide, vertexColors: true, polygonOffset: true, polygonOffsetFactor: -1 });
    const mesh = new THREE.Mesh(new THREE.BufferGeometry(), mat);
    mesh.userData = { structureId: s.surface.structureId, nameEn: s.surface.nameEn, layer: s.surface.layer, tissuePatch: true };
    mesh.renderOrder = 1;
    const faces = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshStandardMaterial({ color: s.sheet.material.cutColor, roughness: 0.7, metalness: 0, side: THREE.DoubleSide }));
    faces.userData = { ...mesh.userData };
    group.add(mesh, faces);
    drawn.push({ sheet: s.sheet, mesh, faces, strain: new Float32Array(0), tris: null, n: -1 });
  });
  world.settle();

  // Sutures drawn as thread between the stitched points.
  const threadGeom = new THREE.BufferGeometry();
  const thread = new THREE.LineSegments(threadGeom, new THREE.LineBasicMaterial({ color: '#3b82f6' }));
  thread.renderOrder = 5;
  group.add(thread);

  const hot = new THREE.Color('#ff9b3d');
  const cold = new THREE.Color('#ffffff');
  const tmp = new THREE.Color();
  /**
   * Fills a geometry's position (and optional index) buffers in place, growing them only when too
   * small: replacing a buffer every frame would leave the old GPU buffers behind until disposal.
   */
  const fill = (g: THREE.BufferGeometry, count: number, write: (p: Float32Array) => void, indexCount = 0, writeIndex?: (ix: Uint32Array) => void) => {
    let pos = g.getAttribute('position') as THREE.BufferAttribute | undefined;
    if (!pos || pos.count < count) {
      g.dispose();
      pos = new THREE.BufferAttribute(new Float32Array(Math.max(count, 16) * 2 * 3), 3);
      pos.setUsage(THREE.DynamicDrawUsage);
      g.setAttribute('position', pos);
      if (writeIndex) {
        const ix = new THREE.BufferAttribute(new Uint32Array(Math.max(indexCount, 24) * 2), 1);
        ix.setUsage(THREE.DynamicDrawUsage);
        g.setIndex(ix);
      }
    }
    write(pos.array as Float32Array);
    pos.needsUpdate = true;
    if (writeIndex) {
      const ix = g.getIndex()!;
      writeIndex(ix.array as Uint32Array);
      ix.needsUpdate = true;
      g.setDrawRange(0, indexCount);
    } else g.setDrawRange(0, count);
  };

  const draw = () => {
    for (const d of drawn) {
      const s = d.sheet;
      const g = d.mesh.geometry;
      if (d.tris !== s.tris || d.n !== s.n) {
        // The surface changed (cut or tear): new buffers, the old ones freed on the GPU.
        g.dispose();
        // computeVertexNormals keeps an existing normal buffer at its old size, so drop it.
        g.deleteAttribute('normal');
        g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(s.n * 3), 3));
        g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(s.n * 3), 3));
        g.setIndex(s.tris.slice());
        d.strain = new Float32Array(s.n);
        d.tris = s.tris;
        d.n = s.n;
      }
      const pos = g.getAttribute('position') as THREE.BufferAttribute;
      for (let i = 0; i < s.n * 3; i++) pos.array[i] = s.x[i];
      pos.needsUpdate = true;
      sheetNormals(g, s.x, s.tris, s.n);
      g.computeBoundingSphere();
      // Tension shows as a warm tint where tissue is stretched towards tearing.
      s.strain(d.strain);
      const col = g.getAttribute('color') as THREE.BufferAttribute;
      const rest = s.material.retractAlong;
      for (let i = 0; i < s.n; i++) {
        const k = Math.min(1, Math.max(0, (d.strain[i] - rest - 0.05) / Math.max(0.05, s.material.tearStrain - rest)));
        tmp.copy(cold).lerp(hot, k);
        col.setXYZ(i, tmp.r, tmp.g, tmp.b);
      }
      col.needsUpdate = true;
      // Cut faces: a strip down from each wound edge, as thick as the layer.
      const edges = s.woundEdges();
      const nrm = g.getAttribute('normal') as THREE.BufferAttribute;
      const th = s.material.thicknessCm * U;
      const fg = d.faces.geometry;
      fill(
        fg,
        edges.length * 4,
        (fp) =>
          edges.forEach(([a, b], k) => {
            const o = k * 12;
            for (const [m, v] of [[0, a], [1, b]] as const) {
              fp[o + m * 3] = s.x[v * 3]; fp[o + m * 3 + 1] = s.x[v * 3 + 1]; fp[o + m * 3 + 2] = s.x[v * 3 + 2];
              fp[o + 6 + m * 3] = s.x[v * 3] - nrm.getX(v) * th;
              fp[o + 6 + m * 3 + 1] = s.x[v * 3 + 1] - nrm.getY(v) * th;
              fp[o + 6 + m * 3 + 2] = s.x[v * 3 + 2] - nrm.getZ(v) * th;
            }
          }),
        edges.length * 6,
        (fi) =>
          edges.forEach((_, k) => {
            const q = k * 4;
            fi.set([q, q + 1, q + 3, q, q + 3, q + 2], k * 6);
          })
      );
      fg.computeVertexNormals();
      fg.computeBoundingSphere();
    }
    const st = world.sutures();
    fill(threadGeom, st.length * 2, (tp) =>
      st.forEach(({ sheet, i, j }, k) => {
        const x = world.sheets[sheet].x;
        tp.set([x[i * 3], x[i * 3 + 1], x[i * 3 + 2] + 0.05 * U, x[j * 3], x[j * 3 + 1], x[j * 3 + 2] + 0.05 * U], k * 6);
      })
    );
    threadGeom.computeBoundingSphere();
  };
  draw();

  let torn = 0;
  const pathDir = new THREE.Vector3().subVectors(p.path[p.path.length - 1], p.path[0]);
  /**
   * Where a point lies relative to the (possibly curved) incision, using the nearest point on it:
   * `across` is signed (which edge of the wound), `along` is the arc distance from the start.
   */
  const outN = p.outward.clone().normalize();
  const onPath = (x: number, y: number, z: number): { across: number; along: number } => {
    const q = new THREE.Vector3(x, y, z);
    let best = Infinity, across = 0, along = 0, run = 0;
    const d = new THREE.Vector3(), r = new THREE.Vector3(), sd = new THREE.Vector3();
    for (let i = 1; i < p.path.length; i++) {
      d.subVectors(p.path[i], p.path[i - 1]);
      const L = d.length();
      if (L < 1e-9) continue;
      d.divideScalar(L);
      r.subVectors(q, p.path[i - 1]);
      const t = Math.min(L, Math.max(0, r.dot(d)));
      const dist = r.clone().addScaledVector(d, -t).length();
      if (dist < best) {
        best = dist;
        sd.crossVectors(d, outN).normalize();
        across = r.dot(sd);
        along = run + t;
      }
      run += L;
    }
    return { across, along };
  };
  let pathLength = 0;
  for (let i = 1; i < p.path.length; i++) pathLength += p.path[i].distanceTo(p.path[i - 1]);
  // The point halfway along the incision.
  const mid = p.path[0].clone();
  for (let i = 1, run = 0; i < p.path.length; i++) {
    const seg = p.path[i].distanceTo(p.path[i - 1]);
    if (run + seg >= pathLength / 2) {
      mid.copy(p.path[i - 1]).lerp(p.path[i], seg > 0 ? (pathLength / 2 - run) / seg : 0);
      break;
    }
    run += seg;
  }

  const field: TissueField = {
    layers,
    meshes: drawn.flatMap((d) => [d.mesh, d.faces]),
    radius: R,
    contains(point) {
      return region.lateral(point.x, point.y, point.z) < R - 0.8 * U;
    },
    cut(points, outward) {
      const inside = points.filter((q) => field.contains(q));
      if (inside.length < 2) return 0;
      const n = world.cut(inside.map(v3), v3(outward.clone().normalize()), 0.22);
      draw();
      return n;
    },
    grab(point, by) {
      // Hold what the fingers or jaws meet first: the nearest layer.
      const order = world.sheets
        .map((s, i) => ({ i, d: s.nearest(v3(point)).d }))
        .sort((a, b) => a.d - b.d)
        .map((o) => o.i);
      const g = world.grab(v3(point), by === 'hand' ? 0.7 : 0.45, by, { layers: order });
      return g ? g.id : null;
    },
    moveGrip(id, point) {
      world.moveGrip(id, v3(point));
    },
    release(id) {
      world.release(id);
    },
    releaseAll() {
      for (const id of [...world.grips.keys()]) world.release(id);
    },
    held() {
      return world.grips.size;
    },
    retract(widthCm) {
      for (const [id, g] of world.grips) if (g.by === 'retractor') world.release(id);
      const dir = pathDir.lengthSq() > 1e-12 ? pathDir.clone().normalize() : new THREE.Vector3(0, 1, 0);
      const side = new THREE.Vector3().crossVectors(dir, p.outward).normalize();
      // A wound spreads only so far for its length; the blades span the middle of it.
      const lengthCm = pathLength / U;
      const width = Math.min(widthCm, 0.4 * lengthCm);
      const blade = Math.min(2.5, Math.max(0.8, 0.3 * lengthCm));
      // A blade can only take a layer by its cut edge: where a layer was not divided, it is not held.
      const edges = world.sheets.map((sh) => [...new Set(sh.woundEdges().flat())].map((i) => [sh.x[i * 3], sh.x[i * 3 + 1], sh.x[i * 3 + 2]]));
      const centres = world.sheets.map((sh) => sh.sideCentres());
      const nearEdge = (k: number, x: number, y: number, z: number) => edges[k].some((e) => (e[0] - x) ** 2 + (e[1] - y) ** 2 + (e[2] - z) ** 2 < (0.9 * U) ** 2);
      for (const s of [1, -1]) {
        const at = mid.clone().addScaledVector(side, s * 0.7 * U);
        // The blade lies along its edge of the wound: within 0.9 cm of the line, over the blade's length.
        const g = world.grab(v3(at), blade + 1, 'retractor', {
          allLayers: true,
          only: (k, i) => {
            const x = world.sheets[k].x;
            const c = centres[k];
            const o = onPath(c[i * 3], c[i * 3 + 1], c[i * 3 + 2]);
            const across = o.across * s;
            return across > 0 && across < 0.9 * U && Math.abs(o.along - pathLength / 2) < blade * U && nearEdge(k, x[i * 3], x[i * 3 + 1], x[i * 3 + 2]);
          },
        });
        if (g) world.moveGrip(g.id, v3(at.addScaledVector(side, s * (width / 2) * U).addScaledVector(p.outward, 0.15 * U)));
      }
    },
    close() {
      field.releaseAll();
      // Each wound-edge point is stitched to the nearest one across the wound.
      const dir = pathDir.lengthSq() > 1e-12 ? pathDir.clone().normalize() : new THREE.Vector3(0, 1, 0);
      const side = new THREE.Vector3().crossVectors(dir, p.outward).normalize();
      world.sheets.forEach((s, k) => {
        const verts = [...new Set(s.woundEdges().flat())];
        const cen = s.sideCentres();
        const sideOf = (i: number) => onPath(cen[i * 3], cen[i * 3 + 1], cen[i * 3 + 2]).across;
        // A cut splits each point in two: those twins are stitched back together. Points without a
        // twin (a tear's edge) go to the nearest point across the wound, if close.
        const pairs: Array<[number, number]> = [];
        const used = new Set<number>();
        const byOrig = new Map<number, number[]>();
        for (const i of verts) {
          const l = byOrig.get(s.orig[i]);
          if (l) l.push(i);
          else byOrig.set(s.orig[i], [i]);
        }
        byOrig.forEach((l) => {
          for (let k = 1; k < l.length; k++) {
            pairs.push([l[0], l[k]]);
            used.add(l[0]).add(l[k]);
          }
        });
        // Only along the incision: a tear elsewhere is left for the surgeon to see, not pulled shut.
        const onLine = (i: number) => region.lateral(s.x[i * 3], s.x[i * 3 + 1], s.x[i * 3 + 2]) < 0.8 * U;
        const a = verts.filter((i) => !used.has(i) && onLine(i) && sideOf(i) > 0);
        const b = verts.filter((i) => !used.has(i) && onLine(i) && sideOf(i) <= 0);
        for (const i of a) {
          let best = -1, bd = 0.6 * U;
          for (const j of b) {
            const d = Math.hypot(s.x[i * 3] - s.x[j * 3], s.x[i * 3 + 1] - s.x[j * 3 + 1], s.x[i * 3 + 2] - s.x[j * 3 + 2]);
            if (d < bd) { bd = d; best = j; }
          }
          if (best >= 0) pairs.push([i, best]);
        }
        world.suture(k, pairs);
      });
    },
    tick(dt) {
      const r = world.advance(dt);
      torn += r.tears.filter((t) => t.kind === 'tissue').length;
      if (r.moving || r.tears.length) draw();
      return r;
    },
    stats() {
      let maxStrain = 0;
      for (const s of world.sheets) maxStrain = Math.max(maxStrain, s.strain() - s.material.retractAlong);
      return { planes: world.openedPlanes(), torn, sutures: world.sutures().length, maxStrain: Math.max(0, maxStrain) };
    },
    snapshot() {
      return { world: world.snapshot(), torn };
    },
    restore(s) {
      world.restore(s.world);
      torn = s.torn;
      draw();
    },
    dispose() {
      p.parent.remove(group);
      group.traverse((o) => {
        const m = o as THREE.Mesh;
        m.geometry?.dispose();
        const mats = Array.isArray(m.material) ? m.material : m.material ? [m.material] : [];
        mats.forEach((x) => x.dispose());
      });
    },
  };
  return field;
}
