// Whole organs as soft bodies: the liver can be lifted by a retractor, the gallbladder drawn
// out by a grasper and a loop of bowel lifted by hand, each bending where it is held and keeping
// its shape elsewhere, and none pulled further than its attachments allow.
//
// Each organ is a set of points about 1.2 cm apart taken from its own atlas surface, kept in shape
// by overlapping clusters (shape matching: Müller M, Heidelberger B, Teschner M, Gross M.
// Meshless deformations based on shape matching. ACM Trans Graph. 2005;24(3):471-478; rotations
// found as in Müller M, Bender J, Chentanez N, Macklin M. A robust method to extract the rotational
// part of deformations. MIG 2016). Where it touches the structures that hold it in the atlas it is
// anchored (pinned, or free to move a set distance where a mesentery holds it), and an organ lying
// on another is joined to it there. A hollow organ lying in loops is sampled and grouped along its
// own wall (distances over its surface), so one loop moves apart from the loop lying against it. The atlas meshes are drawn
// following the nearest points, and are put back exactly as they were at rest and on dispose.
// Relative values (materials.ts ORGAN_BODIES), estimated, not validated.

import * as THREE from 'three';
import { ORGAN_BODIES, type OrganBodyKey, type OrganBodyMaterial } from './materials';

type V3 = [number, number, number];
export type OrganKey = OrganBodyKey;
export type OrganGrip = 'hand' | 'instrument' | 'retractor';

export interface OrganSource {
  key: OrganKey;
  structureId: string;
  /** The organ's own surfaces: its points are taken from these. */
  meshes: THREE.Mesh[];
  /** Surfaces drawn inside it that move with it (the liver's segments). */
  followers: THREE.Mesh[];
}

export interface OrganWorldInput {
  organs: OrganSource[];
  /** Atlas meshes by structure name, for the anchors named in each organ's material. */
  anchorMeshes: (name: RegExp) => THREE.Mesh[];
  unitsPerCm: number;
}

export interface OrganStatus {
  key: OrganKey;
  structureId: string;
  nameEn: string;
  /** Points anchored to the structures that hold it, and joined to another organ. */
  anchored: number;
  joined: number;
  /** How far it is drawn at its attachments, as a share of what they allow (1 = a grip stops). */
  tension: number;
  /** Its most stretched part: how far its points are drawn from its centre beyond where they lay, as a share of its size. */
  strain: number;
  /** Parts bruised and torn by overstretching, and attachments torn by traction. */
  damaged: number;
  torn: number;
  attachmentsTorn: number;
}

/**
 * Harm done by handling (materials.ts ORGAN_BODIES[].injury): a part overstretched for a moment is
 * bruised, then torn; traction held at the limit of an attachment tears the attachment.
 */
export interface OrganInjury {
  key: OrganKey;
  structureId: string;
  kind: 'damage' | 'tear';
  site: 'wall' | 'attachment';
  at: V3;
}

export interface OrganSnapshot {
  x: Float64Array;
  damaged: Uint8Array;
  torn: Uint8Array;
  anchored: Uint8Array;
  free: Float64Array;
  joinOn: Uint8Array;
  counts: Array<[number, number, number]>;
}

export interface OrganWorld {
  /** The simulated organs (those found held by something; others stay rigid). */
  readonly organs: OrganStatus[];
  /** Whether a mesh is drawn by a simulated organ (a touch on it takes hold of that organ). */
  owns(mesh: THREE.Object3D): boolean;
  grab(point: THREE.Vector3, by: OrganGrip, mesh: THREE.Object3D): number | null;
  moveGrip(id: number, point: THREE.Vector3): void;
  release(id: number): void;
  releaseAll(): void;
  held(): number;
  /** Advances by `dt` seconds; true while the organs move. */
  tick(dt: number): boolean;
  /** The harm done since last asked (each reported once). */
  injuries(): OrganInjury[];
  status(): OrganStatus[];
  snapshot(): OrganSnapshot;
  restore(s: OrganSnapshot): void;
  /** Every mesh back exactly as it was. */
  dispose(): void;
}

const STEP = 1 / 60;
const SUBSTEPS = 2;
const ITERATIONS = 3;
const SPACING_CM = 1.2;
const CLUSTER_CM = 2.6;
const GRIP_K = 0.6;
const ANCHOR_K = 0.5;
const JOIN_K = 0.5;
/** How much of an attachment gives way around the point where traction tears it. */
const ATTACHMENT_TEAR_CM = 1.5;

/** Points on a grid of cells: the nearest within reach, and the k nearest. */
class PointGrid {
  private cells = new Map<string, number[]>();
  constructor(private pts: ArrayLike<number>, private n: number, private cell: number) {
    for (let i = 0; i < n; i++) {
      const k = this.key(pts[i * 3], pts[i * 3 + 1], pts[i * 3 + 2]);
      const l = this.cells.get(k);
      if (l) l.push(i);
      else this.cells.set(k, [i]);
    }
  }
  private key(x: number, y: number, z: number) {
    return `${Math.floor(x / this.cell)},${Math.floor(y / this.cell)},${Math.floor(z / this.cell)}`;
  }
  /** Indices within `r` of the point, nearest first. */
  within(x: number, y: number, z: number, r: number): Array<{ i: number; d: number }> {
    const out: Array<{ i: number; d: number }> = [];
    const c = Math.ceil(r / this.cell);
    const cx = Math.floor(x / this.cell), cy = Math.floor(y / this.cell), cz = Math.floor(z / this.cell);
    for (let a = -c; a <= c; a++)
      for (let b = -c; b <= c; b++)
        for (let e = -c; e <= c; e++) {
          const l = this.cells.get(`${cx + a},${cy + b},${cz + e}`);
          if (!l) continue;
          for (const i of l) {
            const d = Math.hypot(this.pts[i * 3] - x, this.pts[i * 3 + 1] - y, this.pts[i * 3 + 2] - z);
            if (d <= r) out.push({ i, d });
          }
        }
    return out.sort((p, q) => p.d - q.d);
  }
  /** The k nearest (searching outwards until enough are found). */
  nearest(x: number, y: number, z: number, k: number): Array<{ i: number; d: number }> {
    let r = this.cell;
    for (let t = 0; t < 12; t++, r *= 2) {
      const l = this.within(x, y, z, r);
      if (l.length >= k || l.length === this.n) return l.slice(0, k);
    }
    return this.within(x, y, z, Infinity).slice(0, k);
  }
}

/** World positions of a mesh's vertices (its full geometry). */
function worldPoints(mesh: THREE.Mesh): Float64Array {
  const g = (mesh.userData.fullGeometry as THREE.BufferGeometry | undefined) ?? mesh.geometry;
  const a = g.getAttribute('position');
  mesh.updateWorldMatrix(true, false);
  const e = mesh.matrixWorld.elements;
  const out = new Float64Array(a.count * 3);
  for (let i = 0; i < a.count; i++) {
    const x = a.getX(i), y = a.getY(i), z = a.getZ(i);
    const w = 1 / (e[3] * x + e[7] * y + e[11] * z + e[15]);
    out[i * 3] = (e[0] * x + e[4] * y + e[8] * z + e[12]) * w;
    out[i * 3 + 1] = (e[1] * x + e[5] * y + e[9] * z + e[13]) * w;
    out[i * 3 + 2] = (e[2] * x + e[6] * y + e[10] * z + e[14]) * w;
  }
  return out;
}

/** A drawn mesh following the points: each vertex moves as its nearest points do, weighted by distance. */
interface Skin {
  mesh: THREE.Mesh;
  geom: THREE.BufferGeometry;
  /** The atlas's own (compressed, shared) buffers, put back on dispose. */
  original: Array<{ geom: THREE.BufferGeometry; name: string; attr: THREE.BufferAttribute | THREE.InterleavedBufferAttribute }>;
  rest: Float32Array;
  restNormals: Float32Array | null;
  bind: Int32Array;
  weight: Float32Array;
  /** World displacement to the mesh's own space (the inverse of its world matrix, without translation). */
  toLocal: THREE.Matrix3;
  bent: boolean;
  /** Its picking tree no longer fits the drawn shape. */
  treeStale: boolean;
}
const K = 4;

/** Area-weighted normals from the triangles (the shape changed), written in place. */
function normalsInto(out: Float32Array, pos: ArrayLike<number>, index: ArrayLike<number>, n: number) {
  out.fill(0);
  for (let t = 0; t + 2 < index.length; t += 3) {
    const a = index[t] * 3, b = index[t + 1] * 3, c = index[t + 2] * 3;
    const e1x = pos[b] - pos[a], e1y = pos[b + 1] - pos[a + 1], e1z = pos[b + 2] - pos[a + 2];
    const e2x = pos[c] - pos[a], e2y = pos[c + 1] - pos[a + 1], e2z = pos[c + 2] - pos[a + 2];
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

interface Body {
  key: OrganKey;
  structureId: string;
  material: OrganBodyMaterial;
  /** Its points in the world's arrays: [from, to). */
  from: number;
  to: number;
  grid: PointGrid;
  meshes: Set<THREE.Object3D>;
  skins: Skin[];
  status: OrganStatus;
}

interface Cluster {
  body: number;
  members: Int32Array;
  /** Rest offsets of the members from the rest centroid. */
  q: Float64Array;
  /** Warm start of the rotation (x, y, z, w). */
  rot: [number, number, number, number];
  /** Root-mean-square size of the rest offsets (strain is measured against it). */
  size: number;
  /** Each member's rest distance from the centre. */
  reach: Float64Array;
}

interface Grip {
  id: number;
  body: number;
  by: OrganGrip;
  members: Array<{ i: number; ox: number; oy: number; oz: number }>;
  /** Where the hand asks to take it, and where it is taken (short of that at the limit of its attachments). */
  want: V3;
  target: V3;
  at: V3;
  /** Where it took hold. */
  from: V3;
}

/**
 * The rotation nearest to A (polar decomposition) by the iteration of Müller et al. 2016, from
 * the previous answer: stable for flat clusters, where A loses rank.
 */
const quat = new THREE.Quaternion();
const dq = new THREE.Quaternion();
const axis = new THREE.Vector3();
const m = new THREE.Matrix4();
function rotationOf(A: number[], q: [number, number, number, number]): ArrayLike<number> {
  quat.set(q[0], q[1], q[2], q[3]);
  for (let it = 0; it < 6; it++) {
    m.makeRotationFromQuaternion(quat);
    const r = m.elements; // column-major: column j = r[4j..4j+2]
    // A columns: A[0..2] is column 0 (row-major storage below: A[row*3+col]).
    let ox = 0, oy = 0, oz = 0, dot = 0;
    for (let j = 0; j < 3; j++) {
      const rx = r[4 * j], ry = r[4 * j + 1], rz = r[4 * j + 2];
      const ax = A[j], ay = A[3 + j], az = A[6 + j];
      ox += ry * az - rz * ay;
      oy += rz * ax - rx * az;
      oz += rx * ay - ry * ax;
      dot += rx * ax + ry * ay + rz * az;
    }
    const s = 1 / (Math.abs(dot) + 1e-9);
    ox *= s; oy *= s; oz *= s;
    const w = Math.hypot(ox, oy, oz);
    if (w < 1e-9) break;
    dq.setFromAxisAngle(axis.set(ox / w, oy / w, oz / w), w);
    quat.premultiply(dq).normalize();
  }
  q[0] = quat.x; q[1] = quat.y; q[2] = quat.z; q[3] = quat.w;
  return m.makeRotationFromQuaternion(quat).elements;
}

export function createOrganWorld(input: OrganWorldInput): OrganWorld {
  const U = input.unitsPerCm;
  // Every organ's points, in one set of arrays.
  const rest: number[] = [];
  const bodies: Body[] = [];
  const ownerOf = new Map<THREE.Object3D, number>();
  // Points next to each other along a wall (global indices).
  const links = new Map<number, Set<number>>();
  /** A wall point and those up to two steps along the wall from it, nearest K to a position (local indices). */
  const wallNear = (start: number, px: number, py: number, pz: number, from: number) => {
    const ring = new Set<number>([start]);
    for (const a of links.get(start) ?? []) {
      ring.add(a);
      for (const b of links.get(a) ?? []) ring.add(b);
    }
    return [...ring]
      .map((i) => ({ i: i - from, d: Math.hypot(rest[i * 3] - px, rest[i * 3 + 1] - py, rest[i * 3 + 2] - pz) }))
      .sort((a, b) => a.d - b.d)
      .slice(0, K);
  };

  for (const src of input.organs) {
    const material = ORGAN_BODIES[src.key];
    // One point per occupied cell of the organ's surface: the vertex nearest the cell's centre.
    // (A wall lying in loops is sampled over its own surface instead, below.)
    const cells = new Map<string, { i: number; d: number; pts: Float64Array }>();
    const cell = SPACING_CM * U;
    for (const mesh of material.surface ? [] : src.meshes) {
      const pts = worldPoints(mesh);
      for (let i = 0; i < pts.length / 3; i++) {
        const x = pts[i * 3], y = pts[i * 3 + 1], z = pts[i * 3 + 2];
        const k = `${Math.floor(x / cell)},${Math.floor(y / cell)},${Math.floor(z / cell)}`;
        const cx = (Math.floor(x / cell) + 0.5) * cell, cy = (Math.floor(y / cell) + 0.5) * cell, cz = (Math.floor(z / cell) + 0.5) * cell;
        const d = Math.hypot(x - cx, y - cy, z - cz);
        const best = cells.get(k);
        if (!best || d < best.d) cells.set(k, { i, d, pts });
      }
    }
    const from = rest.length / 3;
    cells.forEach(({ i, pts }) => rest.push(pts[i * 3], pts[i * 3 + 1], pts[i * 3 + 2]));
    // Along a wall: each vertex goes to the point nearest it over the surface, so two loops lying
    // against each other never share a point; points are joined where a triangle spans both.
    const pointOf = new Map<THREE.Mesh, Int32Array>();
    if (material.surface) {
      for (const mesh of src.meshes) {
        const g = (mesh.userData.fullGeometry as THREE.BufferGeometry | undefined) ?? mesh.geometry;
        const index = g.getIndex();
        if (!index) continue;
        const pts = worldPoints(mesh);
        const nv = pts.length / 3;
        const next: number[][] = Array.from({ length: nv }, () => []);
        for (let t = 0; t + 2 < index.count; t += 3)
          for (let e = 0; e < 3; e++) {
            const a = index.getX(t + e), b = index.getX(t + ((e + 1) % 3));
            next[a].push(b);
            next[b].push(a);
          }
        const of = new Int32Array(nv).fill(-1);
        const best = new Float64Array(nv).fill(Infinity);
        const len = (a: number, b: number) => Math.hypot(pts[a * 3] - pts[b * 3], pts[a * 3 + 1] - pts[b * 3 + 1], pts[a * 3 + 2] - pts[b * 3 + 2]);
        for (let v = 0; v < nv; v++) {
          if (of[v] >= 0) continue;
          const pi = rest.length / 3;
          rest.push(pts[v * 3], pts[v * 3 + 1], pts[v * 3 + 2]);
          of[v] = pi;
          best[v] = 0;
          const queue = [v];
          while (queue.length) {
            const a = queue.pop()!;
            for (const b of next[a]) {
              const d = best[a] + len(a, b);
              if (d >= best[b] || d > cell) continue;
              best[b] = d;
              of[b] = pi;
              queue.push(b);
            }
          }
        }
        pointOf.set(mesh, of);
        for (let t = 0; t + 2 < index.count; t += 3)
          for (let e = 0; e < 3; e++) {
            const a = of[index.getX(t + e)], b = of[index.getX(t + ((e + 1) % 3))];
            if (a < 0 || b < 0 || a === b) continue;
            (links.get(a) ?? links.set(a, new Set()).get(a)!).add(b);
            (links.get(b) ?? links.set(b, new Set()).get(b)!).add(a);
          }
      }
    }
    const to = rest.length / 3;
    if (to - from < 8) {
      rest.length = from * 3;
      continue;
    }
    const own = new Float64Array(rest.slice(from * 3, to * 3));
    const body: Body = {
      key: src.key, structureId: src.structureId, material, from, to,
      grid: new PointGrid(own, to - from, cell),
      meshes: new Set([...src.meshes, ...src.followers]),
      skins: [],
      status: { key: src.key, structureId: src.structureId, nameEn: material.nameEn, anchored: 0, joined: 0, tension: 0, strain: 0, damaged: 0, torn: 0, attachmentsTorn: 0 },
    };
    // Each drawn vertex follows its K nearest points (along a wall: among its own point and those next to it).
    for (const mesh of [...src.meshes, ...src.followers]) {
      const own = pointOf.get(mesh);
      const geom = (mesh.userData.fullGeometry as THREE.BufferGeometry | undefined) ?? mesh.geometry;
      if (!geom.getAttribute('position')) continue;
      const pts = worldPoints(mesh);
      // The atlas keeps positions and normals compressed (16-bit, fitted to the organ at rest) and shared
      // with the lighter copy drawn while the view moves. A moving organ gets plain buffers with the same
      // values, shared the same way, so it can leave its resting extent; the originals go back on dispose.
      const low = mesh.userData.lowGeometry as THREE.BufferGeometry | undefined;
      const original: Skin['original'] = [];
      for (const name of ['position', 'normal']) {
        const a = geom.getAttribute(name);
        if (!a) continue;
        const f = new THREE.BufferAttribute(new Float32Array(a.count * 3), 3);
        f.setUsage(THREE.DynamicDrawUsage);
        for (let i = 0; i < a.count; i++) f.setXYZ(i, a.getX(i), a.getY(i), a.getZ(i));
        original.push({ geom, name, attr: a });
        geom.setAttribute(name, f);
        const la = low?.getAttribute(name);
        if (low && la && la.count === a.count) {
          original.push({ geom: low, name, attr: la });
          low.setAttribute(name, f);
        }
      }
      const pos = geom.getAttribute('position') as THREE.BufferAttribute;
      const nv = pos.count;
      const bind = new Int32Array(nv * K);
      const weight = new Float32Array(nv * K);
      for (let v = 0; v < nv; v++) {
        const near = own && own[v] >= 0 ? wallNear(own[v], pts[v * 3], pts[v * 3 + 1], pts[v * 3 + 2], from) : body.grid.nearest(pts[v * 3], pts[v * 3 + 1], pts[v * 3 + 2], K);
        let sum = 0;
        near.forEach((p, k) => {
          const w = 1 / (p.d / U + 0.05) ** 2;
          bind[v * K + k] = from + p.i;
          weight[v * K + k] = w;
          sum += w;
        });
        for (let k = 0; k < K; k++) weight[v * K + k] = k < near.length ? weight[v * K + k] / sum : 0;
        for (let k = near.length; k < K; k++) bind[v * K + k] = from;
      }
      const nrm = geom.getAttribute('normal') as THREE.BufferAttribute | undefined;
      mesh.updateWorldMatrix(true, false);
      body.skins.push({
        mesh, geom, original,
        rest: Float32Array.from(pos.array as Float32Array),
        restNormals: nrm ? Float32Array.from(nrm.array as Float32Array) : null,
        bind, weight,
        toLocal: new THREE.Matrix3().setFromMatrix4(mesh.matrixWorld).invert(),
        bent: false,
        treeStale: false,
      });
    }
    bodies.push(body);
  }

  const n = rest.length / 3;
  const x0 = Float64Array.from(rest);
  const x = Float64Array.from(rest);
  const p = Float64Array.from(rest);
  const v = new Float64Array(n * 3);
  const bodyOf = new Int32Array(n);
  bodies.forEach((b, k) => bodyOf.fill(k, b.from, b.to));

  // Anchors: points where the organ touches a structure that holds it.
  const anchored = new Uint8Array(n);
  // How far each anchored point moves freely before it is held (a mesentery), world units.
  const free = new Float64Array(n);
  bodies.forEach((b) => {
    // A mesentery holds every part, loosely; where it touches what holds it, it is pinned.
    if (b.material.mesenteryCm) {
      anchored.fill(1, b.from, b.to);
      free.fill(b.material.mesenteryCm * U, b.from, b.to);
    }
    // An organ it is joined to but that is not simulated with it holds it where they touch, like any anchor.
    const absent = (b.material.joinedTo ?? [])
      .filter((j) => !bodies.some((o) => o.key === j.organ))
      .map((j) => ({ name: new RegExp(`^${ORGAN_BODIES[j.organ].nameEn}$`), reachCm: j.reachCm }));
    for (const a of [...b.material.anchors, ...absent]) {
      for (const mesh of input.anchorMeshes(a.name)) {
        const pts = worldPoints(mesh);
        for (let i = 0; i < pts.length / 3; i++) {
          for (const q of b.grid.within(pts[i * 3], pts[i * 3 + 1], pts[i * 3 + 2], a.reachCm * U + SPACING_CM * U * 0.5)) {
            anchored[b.from + q.i] = 1;
            free[b.from + q.i] = 0;
          }
        }
      }
    }
    for (let i = b.from; i < b.to; i++) b.status.anchored += anchored[i];
  });
  // Joins: an organ lying on another is held to it where they touch.
  const joins: Array<{ i: number; j: number; r: number }> = [];
  bodies.forEach((b) => {
    for (const j of b.material.joinedTo ?? []) {
      const other = bodies.find((o) => o.key === j.organ);
      if (!other) continue;
      for (let i = b.from; i < b.to; i++) {
        const q = other.grid.nearest(x0[i * 3], x0[i * 3 + 1], x0[i * 3 + 2], 1)[0];
        if (q && q.d <= j.reachCm * U + SPACING_CM * U * 0.5) {
          joins.push({ i, j: other.from + q.i, r: q.d });
          b.status.joined++;
        }
      }
    }
  });
  // An organ held by nothing is left rigid: it would drift away when pulled.
  const live = bodies.map((b) => b.status.anchored + b.status.joined > 0);

  /** Points of a body within reach of one (local indices), by distance or, along a wall, through the wall. */
  const reach = (b: Body, start: number, r: number, at: Float64Array): Array<{ i: number; d: number }> => {
    const sx = at[start * 3], sy = at[start * 3 + 1], sz = at[start * 3 + 2];
    const dist = (i: number) => Math.hypot(at[i * 3] - sx, at[i * 3 + 1] - sy, at[i * 3 + 2] - sz);
    if (!b.material.surface) {
      const out: Array<{ i: number; d: number }> = [];
      for (let i = b.from; i < b.to; i++) {
        const d = dist(i);
        if (d <= r) out.push({ i: i - b.from, d });
      }
      return out.sort((p, q) => p.d - q.d);
    }
    const seen = new Set<number>([start]);
    const queue = [start];
    const out = [{ i: start - b.from, d: 0 }];
    while (queue.length) {
      const i = queue.shift()!;
      for (const j of links.get(i) ?? []) {
        if (seen.has(j)) continue;
        seen.add(j);
        const d = dist(j);
        if (d > r) continue;
        out.push({ i: j - b.from, d });
        queue.push(j);
      }
    }
    return out.sort((p, q) => p.d - q.d);
  };

  // Clusters: one about every other point, taking the points within reach.
  const clusters: Cluster[] = [];
  bodies.forEach((b, bi) => {
    if (!live[bi]) return;
    const taken = new Uint8Array(b.to - b.from);
    for (let i = b.from; i < b.to; i++) {
      if (taken[i - b.from]) continue;
      const near = b.material.surface ? reach(b, i, CLUSTER_CM * U, x0) : b.grid.within(x0[i * 3], x0[i * 3 + 1], x0[i * 3 + 2], CLUSTER_CM * U);
      if (near.length < 4) continue;
      for (const q of near) if (q.d < SPACING_CM * U * 1.1) taken[q.i] = 1;
      const members = Int32Array.from(near.map((q) => b.from + q.i));
      let cx = 0, cy = 0, cz = 0;
      for (const m of members) { cx += x0[m * 3]; cy += x0[m * 3 + 1]; cz += x0[m * 3 + 2]; }
      cx /= members.length; cy /= members.length; cz /= members.length;
      const q = new Float64Array(members.length * 3);
      members.forEach((m, k) => { q[k * 3] = x0[m * 3] - cx; q[k * 3 + 1] = x0[m * 3 + 1] - cy; q[k * 3 + 2] = x0[m * 3 + 2] - cz; });
      let size = 0;
      for (let k = 0; k < q.length; k++) size += q[k] * q[k];
      const restReach = Float64Array.from(members, (_, k) => Math.hypot(q[k * 3], q[k * 3 + 1], q[k * 3 + 2]));
      clusters.push({ body: bi, members, q, rot: [0, 0, 0, 1], size: Math.sqrt(size / members.length) || SPACING_CM * U, reach: restReach });
    }
  });
  const inClusters = new Float64Array(n);
  for (const c of clusters) for (const m of c.members) inClusters[m]++;

  const grips = new Map<number, Grip>();
  let nextGrip = 1;
  let acc = 0;
  let still = 0;
  let asleep = true;
  const goal = new Float64Array(n * 3);
  const settleOf = new Float64Array(n);
  bodies.forEach((b, k) => live[k] && settleOf.fill(b.material.settle ?? 0, b.from, b.to));
  // Points in a grip this step (not drawn back).
  const heldNow = new Uint8Array(n);
  // Organs held now that settle only once let go.
  const bodyHeld = new Uint8Array(bodies.length);

  // ---- Injury: each part's strain, how long it has been overstretched, and what gave way ----
  const strainOf = new Float32Array(clusters.length);
  const overDamage = new Float32Array(clusters.length);
  const overTear = new Float32Array(clusters.length);
  const damaged = new Uint8Array(clusters.length);
  const torn = new Uint8Array(clusters.length);
  const joinOn = new Uint8Array(joins.length).fill(1);
  // Seconds each organ has been pulled on at the limit of its attachments.
  const overload = new Float32Array(bodies.length);
  const pulledAtLimit = new Uint8Array(bodies.length);
  const pending: OrganInjury[] = [];
  const centreOf = (c: Cluster): V3 => {
    let cx = 0, cy = 0, cz = 0;
    for (const m of c.members) { cx += x[m * 3]; cy += x[m * 3 + 1]; cz += x[m * 3 + 2]; }
    return [cx / c.members.length, cy / c.members.length, cz / c.members.length];
  };
  const recount = () => {
    inClusters.fill(0);
    clusters.forEach((c, ci) => {
      if (!torn[ci]) for (const m of c.members) inClusters[m]++;
    });
  };
  /** After a step: parts overstretched long enough are bruised, then torn; attachments overloaded long enough tear. */
  const judge = () => {
    clusters.forEach((c, ci) => {
      if (torn[ci]) return;
      const b = bodies[c.body];
      const inj = b.material.injury;
      const s = strainOf[ci];
      overDamage[ci] = s > inj.damageStrain ? overDamage[ci] + STEP : 0;
      overTear[ci] = s > inj.tearStrain ? overTear[ci] + STEP : 0;
      if (!damaged[ci] && overDamage[ci] >= inj.sec) {
        damaged[ci] = 1;
        b.status.damaged++;
        pending.push({ key: b.key, structureId: b.structureId, kind: 'damage', site: 'wall', at: centreOf(c) });
      }
      if (overTear[ci] >= inj.sec) {
        // The part gives way: it no longer holds its shape.
        torn[ci] = 1;
        b.status.torn++;
        recount();
        pending.push({ key: b.key, structureId: b.structureId, kind: 'tear', site: 'wall', at: centreOf(c) });
      }
    });
    bodies.forEach((b, bi) => {
      overload[bi] = pulledAtLimit[bi] ? overload[bi] + STEP : 0;
      pulledAtLimit[bi] = 0;
      if (overload[bi] < b.material.injury.overloadSec) return;
      overload[bi] = 0;
      // The most stretched attachment gives way, with what holds within reach of it.
      let worst = -1, wd = -1;
      for (let i = b.from; i < b.to; i++) {
        if (!anchored[i]) continue;
        const d = Math.hypot(x[i * 3] - x0[i * 3], x[i * 3 + 1] - x0[i * 3 + 1], x[i * 3 + 2] - x0[i * 3 + 2]) - free[i];
        if (d > wd) { wd = d; worst = i; }
      }
      joins.forEach((t, k) => {
        if (!joinOn[k] || bodyOf[t.i] !== bi) return;
        const d = Math.hypot(x[t.i * 3] - x[t.j * 3], x[t.i * 3 + 1] - x[t.j * 3 + 1], x[t.i * 3 + 2] - x[t.j * 3 + 2]) - t.r;
        if (d > wd) { wd = d; worst = t.i; }
      });
      if (worst < 0) return;
      const r = ATTACHMENT_TEAR_CM * U;
      const near = (i: number) => Math.hypot(x0[i * 3] - x0[worst * 3], x0[i * 3 + 1] - x0[worst * 3 + 1], x0[i * 3 + 2] - x0[worst * 3 + 2]) <= r;
      for (let i = b.from; i < b.to; i++) if (anchored[i] && near(i)) anchored[i] = 0;
      joins.forEach((t, k) => {
        if (joinOn[k] && bodyOf[t.i] === bi && near(t.i)) joinOn[k] = 0;
      });
      b.status.attachmentsTorn++;
      pending.push({ key: b.key, structureId: b.structureId, kind: 'tear', site: 'attachment', at: [x[worst * 3], x[worst * 3 + 1], x[worst * 3 + 2]] });
    });
  };

  const tension = () => {
    let any = false;
    bodies.forEach((b) => (b.status.tension = 0));
    for (let i = 0; i < n; i++) {
      if (!anchored[i]) continue;
      const b = bodies[bodyOf[i]];
      const d = Math.max(0, Math.hypot(x[i * 3] - x0[i * 3], x[i * 3 + 1] - x0[i * 3 + 1], x[i * 3 + 2] - x0[i * 3 + 2]) - free[i]) / (b.material.slackCm * U);
      if (d > b.status.tension) b.status.tension = d;
    }
    joins.forEach((t, k) => {
      if (!joinOn[k]) return;
      const b = bodies[bodyOf[t.i]];
      const len = Math.hypot(x[t.i * 3] - x[t.j * 3], x[t.i * 3 + 1] - x[t.j * 3 + 1], x[t.i * 3 + 2] - x[t.j * 3 + 2]);
      const d = Math.max(0, len - t.r) / (b.material.slackCm * U);
      if (d > b.status.tension) b.status.tension = d;
    });
    for (const b of bodies) if (b.status.tension >= 1) any = true;
    return any;
  };

  const stepOnce = (): number => {
    const h = STEP / SUBSTEPS;
    tension();
    let maxMove = 0;
    for (let sub = 0; sub < SUBSTEPS; sub++) {
      for (let i = 0; i < n; i++) {
        if (!live[bodyOf[i]]) continue;
        const damp = Math.max(0, 1 - bodies[bodyOf[i]].material.damping * h);
        for (let c = 0; c < 3; c++) {
          v[i * 3 + c] *= damp;
          p[i * 3 + c] = x[i * 3 + c] + v[i * 3 + c] * h;
        }
      }
      grips.forEach((g) => {
        // An organ (or the one it hangs from) drawn to the limit of its attachments is pulled no further
        // from where it was taken hold of; easing it back is always allowed.
        const b = bodies[g.body];
        const host = bodies.find((o) => o.status.tension >= 1 && (b.material.joinedTo ?? []).some((j) => j.organ === o.key));
        const limit = b.status.tension >= 1 || !!host;
        const far = (q: V3) => Math.hypot(q[0] - g.from[0], q[1] - g.from[1], q[2] - g.from[2]);
        if (limit && far(g.want) > far(g.at) + 1e-3 * U) {
          // Still pulled on at the limit: held long enough, the attachment tears (judge()).
          pulledAtLimit[b.status.tension >= 1 ? g.body : bodies.indexOf(host!)] = 1;
          g.target = [...g.at] as V3;
        } else g.target = [...g.want] as V3;
        const dx = g.target[0] - g.at[0], dy = g.target[1] - g.at[1], dz = g.target[2] - g.at[2];
        const d = Math.hypot(dx, dy, dz);
        // Hands about 15 cm/s at most, instruments the same, a retractor opened at about 3 cm/s.
        const max = (g.by === 'retractor' ? 3 : 15) * U * h;
        const k = d > max ? max / d : 1;
        g.at = [g.at[0] + dx * k, g.at[1] + dy * k, g.at[2] + dz * k];
      });
      heldNow.fill(0);
      bodyHeld.fill(0);
      grips.forEach((g) => {
        g.members.forEach((m) => (heldNow[m.i] = 1));
        if (bodies[g.body].material.settleWhileHeld === false) bodyHeld[g.body] = 1;
      });
      for (let it = 0; it < ITERATIONS; it++) {
        grips.forEach((g) => {
          for (const m of g.members) {
            const i = m.i;
            p[i * 3] += (g.at[0] + m.ox - p[i * 3]) * GRIP_K;
            p[i * 3 + 1] += (g.at[1] + m.oy - p[i * 3 + 1]) * GRIP_K;
            p[i * 3 + 2] += (g.at[2] + m.oz - p[i * 3 + 2]) * GRIP_K;
          }
        });
        // Shape: each cluster's best rigid fit to where its points are, averaged over the clusters of each point.
        goal.fill(0);
        const A = [0, 0, 0, 0, 0, 0, 0, 0, 0];
        const measure = it === ITERATIONS - 1;
        for (let ci = 0; ci < clusters.length; ci++) {
          if (torn[ci]) continue;
          const c = clusters[ci];
          let cx = 0, cy = 0, cz = 0;
          const m = c.members;
          for (let k = 0; k < m.length; k++) { cx += p[m[k] * 3]; cy += p[m[k] * 3 + 1]; cz += p[m[k] * 3 + 2]; }
          cx /= m.length; cy /= m.length; cz /= m.length;
          A.fill(0);
          for (let k = 0; k < m.length; k++) {
            const px = p[m[k] * 3] - cx, py = p[m[k] * 3 + 1] - cy, pz = p[m[k] * 3 + 2] - cz;
            const qx = c.q[k * 3], qy = c.q[k * 3 + 1], qz = c.q[k * 3 + 2];
            A[0] += px * qx; A[1] += px * qy; A[2] += px * qz;
            A[3] += py * qx; A[4] += py * qy; A[5] += py * qz;
            A[6] += pz * qx; A[7] += pz * qy; A[8] += pz * qz;
          }
          const R = rotationOf(A, c.rot);
          let off = 0;
          for (let k = 0; k < m.length; k++) {
            const qx = c.q[k * 3], qy = c.q[k * 3 + 1], qz = c.q[k * 3 + 2];
            const i = m[k];
            const gx = R[0] * qx + R[4] * qy + R[8] * qz + cx;
            const gy = R[1] * qx + R[5] * qy + R[9] * qz + cy;
            const gz = R[2] * qx + R[6] * qy + R[10] * qz + cz;
            goal[i * 3] += gx;
            goal[i * 3 + 1] += gy;
            goal[i * 3 + 2] += gz;
            if (measure) {
              // Stretch only: a point drawn further from the centre than it lay. Bending and folding
              // (a sheet turned over, a loop curled) bring points closer and do not count.
              const d = Math.hypot(p[i * 3] - cx, p[i * 3 + 1] - cy, p[i * 3 + 2] - cz) - c.reach[k];
              if (d > 0) off += d * d;
            }
          }
          // Strain: how far its points are stretched from the centre, against its size.
          if (measure) strainOf[ci] = Math.sqrt(off / m.length) / c.size;
        }
        for (let i = 0; i < n; i++) {
          const cnt = inClusters[i];
          if (!cnt) continue;
          const s = bodies[bodyOf[i]].material.shape;
          for (let c = 0; c < 3; c++) p[i * 3 + c] += (goal[i * 3 + c] / cnt - p[i * 3 + c]) * s;
        }
        // Points not held settle back where they lay (materials.ts: settle).
        for (let i = 0; i < n; i++) {
          const s = settleOf[i];
          if (!s || heldNow[i] || bodyHeld[bodyOf[i]]) continue;
          for (let c = 0; c < 3; c++) p[i * 3 + c] += (x0[i * 3 + c] - p[i * 3 + c]) * s;
        }
        // Anchors draw their points back to where they are held; joins hold an organ to the one it lies on.
        for (let i = 0; i < n; i++) {
          if (!anchored[i]) continue;
          const dx = p[i * 3] - x0[i * 3], dy = p[i * 3 + 1] - x0[i * 3 + 1], dz = p[i * 3 + 2] - x0[i * 3 + 2];
          const d = Math.hypot(dx, dy, dz);
          if (d <= free[i]) continue;
          const k = ((d - free[i]) / d) * ANCHOR_K;
          p[i * 3] -= dx * k; p[i * 3 + 1] -= dy * k; p[i * 3 + 2] -= dz * k;
        }
        for (let k = 0; k < joins.length; k++) {
          if (!joinOn[k]) continue;
          const t = joins[k];
          const dx = p[t.i * 3] - p[t.j * 3], dy = p[t.i * 3 + 1] - p[t.j * 3 + 1], dz = p[t.i * 3 + 2] - p[t.j * 3 + 2];
          const len = Math.hypot(dx, dy, dz);
          if (len < 1e-9) continue;
          const corr = ((len - t.r) / len) * JOIN_K * 0.5;
          p[t.i * 3] -= dx * corr; p[t.i * 3 + 1] -= dy * corr; p[t.i * 3 + 2] -= dz * corr;
          p[t.j * 3] += dx * corr; p[t.j * 3 + 1] += dy * corr; p[t.j * 3 + 2] += dz * corr;
        }
      }
      for (let i = 0; i < n; i++) {
        if (!live[bodyOf[i]]) continue;
        for (let c = 0; c < 3; c++) {
          const d = p[i * 3 + c] - x[i * 3 + c];
          v[i * 3 + c] = d / h;
          x[i * 3 + c] = p[i * 3 + c];
          if (Math.abs(d) > maxMove) maxMove = Math.abs(d);
        }
      }
    }
    judge();
    return maxMove;
  };

  /** Moves each drawn mesh with its points, or puts it back exactly when the organ is at rest. */
  const draw = () => {
    for (const b of bodies) {
      let off = 0;
      for (let i = b.from; i < b.to; i++) off = Math.max(off, Math.abs(x[i * 3] - x0[i * 3]), Math.abs(x[i * 3 + 1] - x0[i * 3 + 1]), Math.abs(x[i * 3 + 2] - x0[i * 3 + 2]));
      const atRest = off < 1e-3 * U;
      for (const s of b.skins) {
        if (atRest && !s.bent) continue;
        const pos = s.geom.getAttribute('position') as THREE.BufferAttribute;
        const arr = pos.array as Float32Array;
        const nrm = s.geom.getAttribute('normal') as THREE.BufferAttribute | undefined;
        if (atRest) {
          arr.set(s.rest);
          if (nrm && s.restNormals) (nrm.array as Float32Array).set(s.restNormals);
          s.bent = false;
        } else {
          const e = s.toLocal.elements;
          const nv = pos.count;
          for (let vi = 0; vi < nv; vi++) {
            let dx = 0, dy = 0, dz = 0;
            for (let k = 0; k < K; k++) {
              const w = s.weight[vi * K + k];
              if (!w) continue;
              const i = s.bind[vi * K + k];
              dx += (x[i * 3] - x0[i * 3]) * w;
              dy += (x[i * 3 + 1] - x0[i * 3 + 1]) * w;
              dz += (x[i * 3 + 2] - x0[i * 3 + 2]) * w;
            }
            arr[vi * 3] = s.rest[vi * 3] + e[0] * dx + e[3] * dy + e[6] * dz;
            arr[vi * 3 + 1] = s.rest[vi * 3 + 1] + e[1] * dx + e[4] * dy + e[7] * dz;
            arr[vi * 3 + 2] = s.rest[vi * 3 + 2] + e[2] * dx + e[5] * dy + e[8] * dz;
          }
          const index = s.geom.getIndex();
          if (nrm && index) normalsInto(nrm.array as Float32Array, arr, index.array as ArrayLike<number>, nv);
          s.bent = true;
        }
        // The lighter copy shares these buffers (see above), so it moves too.
        pos.needsUpdate = true;
        if (nrm) nrm.needsUpdate = true;
        s.geom.computeBoundingSphere();
        s.geom.computeBoundingBox();
        s.treeStale = true;
      }
    }
  };
  // Picking trees (fastPicking.ts) are refitted to the moved triangles: at rest, and while moving at most
  // every REFIT_MS (refitting a large organ's tree costs about as much as solving it).
  const REFIT_MS = 200;
  let refitAt = 0;
  const refit = (force: boolean) => {
    const now = performance.now();
    if (!force && now - refitAt < REFIT_MS) return;
    refitAt = now;
    for (const b of bodies)
      for (const s of b.skins) {
        if (!s.treeStale) continue;
        (s.geom as THREE.BufferGeometry & { boundsTree?: { refit(): void } }).boundsTree?.refit();
        s.treeStale = false;
      }
  };

  const wake = () => {
    asleep = false;
    still = 0;
  };

  const organs = bodies.filter((_, i) => live[i]).map((b) => b.status);
  const world: OrganWorld = {
    organs,
    owns(mesh) {
      let o: THREE.Object3D | null = mesh;
      // The hit may be the mesh or (for picking proxies) a child of it.
      while (o) {
        const k = ownerOf.get(o);
        if (k !== undefined) return live[k];
        o = o.parent;
      }
      return false;
    },
    grab(point, by, mesh) {
      let o: THREE.Object3D | null = mesh;
      let bi: number | undefined;
      while (o && bi === undefined) {
        bi = ownerOf.get(o);
        o = o.parent;
      }
      if (bi === undefined || !live[bi]) return null;
      const b = bodies[bi];
      // A hand spreads over more of the surface than forceps or a retractor blade.
      const r = (by === 'hand' ? 2 : by === 'retractor' ? 1.6 : 0.9) * U;
      // Where the organ is now (it may already be drawn away from where it lay).
      let seed = b.from, best = Infinity;
      for (let i = b.from; i < b.to; i++) {
        const d = Math.hypot(x[i * 3] - point.x, x[i * 3 + 1] - point.y, x[i * 3 + 2] - point.z);
        if (d < best) { best = d; seed = i; }
      }
      const near = reach(b, seed, r + best, x);
      const members = near.map((q) => {
        const i = b.from + q.i;
        return { i, ox: x[i * 3] - point.x, oy: x[i * 3 + 1] - point.y, oz: x[i * 3 + 2] - point.z };
      });
      const id = nextGrip++;
      grips.set(id, { id, body: bi, by, members, want: [point.x, point.y, point.z], target: [point.x, point.y, point.z], at: [point.x, point.y, point.z], from: [point.x, point.y, point.z] });
      wake();
      return id;
    },
    moveGrip(id, point) {
      const g = grips.get(id);
      if (!g) return;
      g.want = [point.x, point.y, point.z];
      g.target = [point.x, point.y, point.z];
      wake();
    },
    release(id) {
      grips.delete(id);
      wake();
    },
    releaseAll() {
      grips.clear();
      wake();
    },
    held() {
      return grips.size;
    },
    tick(dt) {
      if (asleep && !grips.size) return false;
      acc = Math.min(acc + dt, STEP * 2);
      let moved = 0;
      while (acc >= STEP) {
        acc -= STEP;
        moved = Math.max(moved, stepOnce());
      }
      if (moved > 1e-6 * U) {
        draw();
        refit(false);
      } else refit(true); // held still: the tree catches up with the last shape drawn
      if (moved < 1e-4 * U && !grips.size) {
        if (++still > 30) {
          // At rest. Back where it lay: exactly to the atlas shape (an organ that settles gets there);
          // left elsewhere, it stays there until moved again.
          let off = 0;
          for (let i = 0; i < n; i++) off = Math.max(off, Math.abs(x[i] - x0[i]));
          if (off < 0.05 * U) {
            x.set(x0);
            draw();
          }
          v.fill(0);
          refit(true);
          asleep = true;
        }
      } else still = 0;
      return !asleep && moved > 5e-5 * U;
    },
    status() {
      tension();
      bodies.forEach((b) => (b.status.strain = 0));
      clusters.forEach((c, ci) => {
        const b = bodies[c.body];
        if (!torn[ci] && strainOf[ci] > b.status.strain) b.status.strain = strainOf[ci];
      });
      return organs;
    },
    injuries() {
      return pending.splice(0);
    },
    snapshot() {
      return {
        x: x.slice(), damaged: damaged.slice(), torn: torn.slice(), anchored: anchored.slice(), free: free.slice(), joinOn: joinOn.slice(),
        counts: bodies.map((b) => [b.status.damaged, b.status.torn, b.status.attachmentsTorn] as [number, number, number]),
      };
    },
    restore(s) {
      grips.clear();
      if (s.x.length === x.length) x.set(s.x);
      v.fill(0);
      if (s.torn.length === torn.length) {
        damaged.set(s.damaged);
        torn.set(s.torn);
        anchored.set(s.anchored);
        free.set(s.free);
        joinOn.set(s.joinOn);
        bodies.forEach((b, k) => ([b.status.damaged, b.status.torn, b.status.attachmentsTorn] = s.counts[k]));
        recount();
      }
      strainOf.fill(0);
      overDamage.fill(0);
      overTear.fill(0);
      overload.fill(0);
      pending.length = 0;
      tension();
      draw();
      refit(true);
      wake();
    },
    dispose() {
      grips.clear();
      x.set(x0);
      v.fill(0);
      for (const b of bodies) for (const s of b.skins) s.bent = true;
      draw();
      // The atlas's own buffers back, as they were before the organ was first touched.
      for (const b of bodies)
        for (const s of b.skins) {
          for (const o of s.original) o.geom.setAttribute(o.name, o.attr);
          s.geom.computeBoundingSphere();
          s.geom.computeBoundingBox();
          (s.geom as THREE.BufferGeometry & { boundsTree?: { refit(): void } }).boundsTree?.refit();
        }
    },
  };
  bodies.forEach((b, k) => b.meshes.forEach((m) => ownerOf.set(m, k)));
  return world;
}
