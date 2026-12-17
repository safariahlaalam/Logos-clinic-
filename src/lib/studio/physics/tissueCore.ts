// The simulated tissue at a wound, without drawing: the body-wall surfaces around the first
// incision taken out as soft sheets (patch.ts), solved together (xpbd.ts), cut, held, retracted
// and sutured. Each frame it fills plain arrays for the drawn surfaces, so it can run in a worker
// (tissueHost.ts) as well as on the page's own thread. tissueField.ts draws what it returns.
// Approximate model: see materials.ts for what is estimated and what is sourced.

import * as THREE from 'three';
import { TISSUE_MATERIALS, tissueFor, type TissueKind } from './materials';
import { extractPatch, woundRegion, type Region } from './patch';
import { Sheet, TissueWorld, type Grip, type TearEvent, type WorldSnapshot } from './xpbd';

export type V3 = [number, number, number];
/** At most this many surfaces are simulated at one wound; deeper ones keep the plain opening. */
const MAX_SHEETS = 6;

/** One body-wall layer near the incision: its atlas pieces joined, in world coordinates. */
export interface CoreGroup {
  structureId: string;
  nameEn: string;
  layer: string;
  /** Index box [cx, cy, cz, sx, sy, sz] (cm), for the structure's long axis. */
  box?: number[];
  pos: Float32Array;
  idx: Uint32Array;
}

export interface CoreInput {
  groups: CoreGroup[];
  path: V3[];
  outward: V3;
  unitsPerCm: number;
  radiusCm: number;
  depthCm: number;
}

export interface CoreLayer {
  /** Which input group became this layer (its colour and name come from there). */
  group: number;
  structureId: string;
  nameEn: string;
  layer: string;
  kind: TissueKind;
}

/** What one simulated layer looks like this frame. */
export interface SheetFrame {
  n: number;
  /** The triangles, sent only when they changed since the last frame (a cut, a tear, an undo). */
  tris: Uint32Array | null;
  pos: Float32Array;
  nrm: Float32Array;
  col: Float32Array;
  /** The cut faces: a strip down from each wound edge, as thick as the layer. */
  facePos: Float32Array;
  faceIdx: Uint32Array;
}

export interface CoreFrame {
  sheets: SheetFrame[];
  /** Suture thread as line segments. */
  thread: Float32Array;
}

export interface CoreStats {
  planes: number;
  torn: number;
  sutures: number;
  maxStrain: number;
}

export interface CoreSnapshot {
  world: WorldSnapshot;
  torn: number;
}

export interface TissueCore {
  readonly layers: CoreLayer[];
  cut(points: V3[], outward: V3): number;
  grab(point: V3, by: Grip['by']): number | null;
  moveGrip(id: number, point: V3): void;
  release(id: number): void;
  releaseAll(): void;
  held(): number;
  retract(widthCm: number): void;
  close(): void;
  tick(dt: number): { moving: boolean; tears: TearEvent[] };
  stats(): CoreStats;
  snapshot(): CoreSnapshot;
  restore(s: CoreSnapshot): void;
  /** Fills this frame's arrays (fresh ones each call: they may be handed to another thread). */
  frame(): CoreFrame;
}

/** Long axis of a structure's index box (cm), as a unit vector (fibre direction, approximate). */
function longAxis(box?: number[]): V3 | null {
  if (!box) return null;
  const [sx, sy, sz] = box.slice(3);
  if (sy >= sx && sy >= sz) return [0, 1, 0];
  if (sx >= sz) return [1, 0, 0];
  return [0, 0, 1];
}

/** The wound region the field covers, from the incision (also used to test points on the page's side). */
export function coreRegion(path: V3[], outward: V3, unitsPerCm: number, depthCm: number): Region {
  const o = new THREE.Vector3(...outward).normalize().negate();
  return woundRegion(path, [o.x, o.y, o.z], depthCm * unitsPerCm, 2 * unitsPerCm);
}

/**
 * Area-weighted vertex normals straight from the solver's arrays: the same result as three.js's
 * computeVertexNormals for an indexed surface, without its per-vertex objects (it runs every frame).
 */
function sheetNormals(out: Float32Array, x: Float64Array, tris: number[], n: number) {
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
}

/** Builds the wound's tissue from the body-wall layers around the first incision; null when none lies under it. */
export function createTissueCore(p: CoreInput): TissueCore | null {
  const U = p.unitsPerCm;
  const R = p.radiusCm * U;
  const outN = new THREE.Vector3(...p.outward).normalize();
  const inward = outN.clone().negate();
  const path = p.path;
  const pathV = path.map((q) => new THREE.Vector3(...q));
  const region = coreRegion(path, p.outward, U, p.depthCm);
  const world = new TissueWorld(U, 4);
  // With fewer substeps the solver lags a pull a little, so retractors stop earlier.
  world.tightAt = 0.6;
  const sheets: Array<{ sheet: Sheet; depth: number; group: number }> = [];

  p.groups.forEach((g, gi) => {
    const patch = extractPatch(g.pos, g.idx, region, R, { targetEdge: 0.6 * U, pinBand: 0.7 * U, maxTriangles: 2500, weld: 0.02 * U, cluster: 0.45 * U, facing: [outN.x, outN.y, outN.z] });
    if (!patch || patch.pinned.filter((x) => !x).length < 8) return;
    const kind = tissueFor(g.layer, g.nameEn);
    const material = TISSUE_MATERIALS[kind];
    // Langer's lines are taken as transverse over the trunk (model +X); fibres follow the structure's long axis. Both approximate.
    const axis: V3 | null = material.axis === 'langer' ? [1, 0, 0] : material.axis === 'fibres' ? longAxis(g.box) : null;
    const sheet = new Sheet({ ...patch, material, axis, structureId: g.structureId }, U);
    let depth = 0;
    for (let i = 0; i < sheet.n; i++) depth += (sheet.x[i * 3] - path[0][0]) * inward.x + (sheet.x[i * 3 + 1] - path[0][1]) * inward.y + (sheet.x[i * 3 + 2] - path[0][2]) * inward.z;
    sheets.push({ sheet, depth: depth / sheet.n, group: gi });
  });
  if (!sheets.length) return null;
  // Top layer first; each joined to the one beneath by loose connective tissue. The wall nearest the cut only (performance).
  sheets.sort((a, b) => a.depth - b.depth);
  sheets.splice(MAX_SHEETS);
  const layers: CoreLayer[] = [];
  sheets.forEach((s, i) => {
    world.add(s.sheet);
    const g = p.groups[s.group];
    layers.push({ group: s.group, structureId: g.structureId, nameEn: g.nameEn, layer: g.layer, kind: s.sheet.material.kind });
    if (i > 0) world.attach(i - 1, i, 2.5);
  });
  world.settle();

  const hot = new THREE.Color('#ff9b3d');
  const cold = new THREE.Color('#ffffff');
  const tmp = new THREE.Color();
  // The triangles last sent for each layer: a frame carries them again only when they changed.
  const sent: Array<{ tris: number[] | null; n: number }> = sheets.map(() => ({ tris: null, n: -1 }));
  const strain: Float32Array[] = sheets.map(() => new Float32Array(0));

  const frame = (): CoreFrame => {
    const out = world.sheets.map((s, k): SheetFrame => {
      const last = sent[k];
      let tris: Uint32Array | null = null;
      if (last.tris !== s.tris || last.n !== s.n) {
        tris = Uint32Array.from(s.tris);
        last.tris = s.tris;
        last.n = s.n;
        strain[k] = new Float32Array(s.n);
      }
      const pos = new Float32Array(s.n * 3);
      for (let i = 0; i < s.n * 3; i++) pos[i] = s.x[i];
      const nrm = new Float32Array(s.n * 3);
      sheetNormals(nrm, s.x, s.tris, s.n);
      // Tension shows as a warm tint where tissue is stretched towards tearing.
      const st = strain[k];
      s.strain(st);
      const col = new Float32Array(s.n * 3);
      const rest = s.material.retractAlong;
      for (let i = 0; i < s.n; i++) {
        const t = Math.min(1, Math.max(0, (st[i] - rest - 0.05) / Math.max(0.05, s.material.tearStrain - rest)));
        tmp.copy(cold).lerp(hot, t);
        col[i * 3] = tmp.r; col[i * 3 + 1] = tmp.g; col[i * 3 + 2] = tmp.b;
      }
      const edges = s.woundEdges();
      const th = s.material.thicknessCm * U;
      const facePos = new Float32Array(edges.length * 12);
      const faceIdx = new Uint32Array(edges.length * 6);
      edges.forEach(([a, b], e) => {
        const o = e * 12;
        for (const [m, v] of [[0, a], [1, b]] as const) {
          facePos[o + m * 3] = s.x[v * 3]; facePos[o + m * 3 + 1] = s.x[v * 3 + 1]; facePos[o + m * 3 + 2] = s.x[v * 3 + 2];
          facePos[o + 6 + m * 3] = s.x[v * 3] - nrm[v * 3] * th;
          facePos[o + 6 + m * 3 + 1] = s.x[v * 3 + 1] - nrm[v * 3 + 1] * th;
          facePos[o + 6 + m * 3 + 2] = s.x[v * 3 + 2] - nrm[v * 3 + 2] * th;
        }
        const q = e * 4;
        faceIdx.set([q, q + 1, q + 3, q, q + 3, q + 2], e * 6);
      });
      return { n: s.n, tris, pos, nrm, col, facePos, faceIdx };
    });
    const st = world.sutures();
    const thread = new Float32Array(st.length * 6);
    st.forEach(({ sheet, i, j }, k) => {
      const x = world.sheets[sheet].x;
      thread.set([x[i * 3], x[i * 3 + 1], x[i * 3 + 2] + 0.05 * U, x[j * 3], x[j * 3 + 1], x[j * 3 + 2] + 0.05 * U], k * 6);
    });
    return { sheets: out, thread };
  };

  let torn = 0;
  const pathDir = new THREE.Vector3().subVectors(pathV[pathV.length - 1], pathV[0]);
  /**
   * Where a point lies relative to the (possibly curved) incision, using the nearest point on it:
   * `across` is signed (which edge of the wound), `along` is the arc distance from the start.
   */
  const onPath = (x: number, y: number, z: number): { across: number; along: number } => {
    const q = new THREE.Vector3(x, y, z);
    let best = Infinity, across = 0, along = 0, run = 0;
    const d = new THREE.Vector3(), r = new THREE.Vector3(), sd = new THREE.Vector3();
    for (let i = 1; i < pathV.length; i++) {
      d.subVectors(pathV[i], pathV[i - 1]);
      const L = d.length();
      if (L < 1e-9) continue;
      d.divideScalar(L);
      r.subVectors(q, pathV[i - 1]);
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
  for (let i = 1; i < pathV.length; i++) pathLength += pathV[i].distanceTo(pathV[i - 1]);
  // The point halfway along the incision.
  const mid = pathV[0].clone();
  for (let i = 1, run = 0; i < pathV.length; i++) {
    const seg = pathV[i].distanceTo(pathV[i - 1]);
    if (run + seg >= pathLength / 2) {
      mid.copy(pathV[i - 1]).lerp(pathV[i], seg > 0 ? (pathLength / 2 - run) / seg : 0);
      break;
    }
    run += seg;
  }
  const inside = (q: V3) => region.lateral(q[0], q[1], q[2]) < R - 0.8 * U;
  const v3 = (q: THREE.Vector3): V3 => [q.x, q.y, q.z];

  const core: TissueCore = {
    layers,
    cut(points, outward) {
      const within = points.filter(inside);
      if (within.length < 2) return 0;
      const o = new THREE.Vector3(...outward).normalize();
      return world.cut(within, [o.x, o.y, o.z], 0.22);
    },
    grab(point, by) {
      // Hold what the fingers or jaws meet first: the nearest layer.
      const order = world.sheets
        .map((s, i) => ({ i, d: s.nearest(point).d }))
        .sort((a, b) => a.d - b.d)
        .map((o) => o.i);
      const g = world.grab(point, by === 'hand' ? 0.7 : 0.45, by, { layers: order });
      return g ? g.id : null;
    },
    moveGrip(id, point) {
      world.moveGrip(id, point);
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
      const side = new THREE.Vector3().crossVectors(dir, outN).normalize();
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
        if (g) world.moveGrip(g.id, v3(at.addScaledVector(side, s * (width / 2) * U).addScaledVector(outN, 0.15 * U)));
      }
    },
    close() {
      core.releaseAll();
      // Each wound-edge point is stitched to the nearest one across the wound.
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
    },
    frame,
  };
  return core;
}
