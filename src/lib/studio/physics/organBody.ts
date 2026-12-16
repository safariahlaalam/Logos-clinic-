// Whole organs as soft bodies: the liver can be lifted by a retractor and the gallbladder drawn
// out by a grasper, each bending where it is held and keeping its shape elsewhere, and neither
// pulled further than its attachments allow.
//
// Each organ is a set of points about 1.2 cm apart taken from its own atlas surface, kept in shape
// by overlapping clusters (shape matching: Müller M, Heidelberger B, Teschner M, Gross M.
// Meshless deformations based on shape matching. ACM Trans Graph. 2005;24(3):471-478; rotations
// found as in Müller M, Bender J, Chentanez N, Macklin M. A robust method to extract the rotational
// part of deformations. MIG 2016). Where it touches the structures that hold it in the atlas it is
// anchored, and an organ lying on another is joined to it there. The atlas meshes are drawn
// following the nearest points, and are put back exactly as they were at rest and on dispose.
// Relative values (materials.ts ORGAN_BODIES), estimated, not validated.

import * as THREE from 'three';
import { ORGAN_BODIES, type OrganBodyMaterial } from './materials';

type V3 = [number, number, number];
export type OrganKey = keyof typeof ORGAN_BODIES;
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
}

export interface OrganSnapshot {
  x: Float64Array;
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
}

interface Grip {
  id: number;
  body: number;
  by: OrganGrip;
  members: Array<{ i: number; ox: number; oy: number; oz: number }>;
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

  for (const src of input.organs) {
    const material = ORGAN_BODIES[src.key];
    // One point per occupied cell of the organ's surface: the vertex nearest the cell's centre.
    const cells = new Map<string, { i: number; d: number; pts: Float64Array }>();
    const cell = SPACING_CM * U;
    for (const mesh of src.meshes) {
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
    if (cells.size < 8) continue;
    const from = rest.length / 3;
    cells.forEach(({ i, pts }) => rest.push(pts[i * 3], pts[i * 3 + 1], pts[i * 3 + 2]));
    const to = rest.length / 3;
    const own = new Float64Array(rest.slice(from * 3, to * 3));
    const body: Body = {
      key: src.key, structureId: src.structureId, material, from, to,
      grid: new PointGrid(own, to - from, cell),
      meshes: new Set([...src.meshes, ...src.followers]),
      skins: [],
      status: { key: src.key, structureId: src.structureId, nameEn: material.nameEn, anchored: 0, joined: 0, tension: 0 },
    };
    // Each drawn vertex follows its K nearest points.
    for (const mesh of [...src.meshes, ...src.followers]) {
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
        const near = body.grid.nearest(pts[v * 3], pts[v * 3 + 1], pts[v * 3 + 2], K);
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
  bodies.forEach((b) => {
    for (const a of b.material.anchors) {
      for (const mesh of input.anchorMeshes(a.name)) {
        const pts = worldPoints(mesh);
        for (let i = 0; i < pts.length / 3; i++) {
          for (const q of b.grid.within(pts[i * 3], pts[i * 3 + 1], pts[i * 3 + 2], a.reachCm * U + SPACING_CM * U * 0.5)) anchored[b.from + q.i] = 1;
        }
      }
    }
    for (let i = b.from; i < b.to; i++) b.status.anchored += anchored[i];
  });
  // Joins: an organ lying on another is held to it where they touch.
  const joins: Array<{ i: number; j: number; r: number }> = [];
  bodies.forEach((b) => {
    const j = b.material.joinedTo;
    if (!j) return;
    const other = bodies.find((o) => o.key === j.organ);
    if (!other) return;
    for (let i = b.from; i < b.to; i++) {
      const q = other.grid.nearest(x0[i * 3], x0[i * 3 + 1], x0[i * 3 + 2], 1)[0];
      if (q && q.d <= j.reachCm * U + SPACING_CM * U * 0.5) {
        joins.push({ i, j: other.from + q.i, r: q.d });
        b.status.joined++;
      }
    }
  });
  // An organ held by nothing is left rigid: it would drift away when pulled.
  const live = bodies.map((b) => b.status.anchored + b.status.joined > 0);

  // Clusters: one about every other point, taking the points within reach.
  const clusters: Cluster[] = [];
  bodies.forEach((b, bi) => {
    if (!live[bi]) return;
    const centre = b.grid;
    const taken = new Uint8Array(b.to - b.from);
    for (let i = b.from; i < b.to; i++) {
      if (taken[i - b.from]) continue;
      const near = centre.within(x0[i * 3], x0[i * 3 + 1], x0[i * 3 + 2], CLUSTER_CM * U);
      if (near.length < 4) continue;
      for (const q of near) if (q.d < SPACING_CM * U * 1.1) taken[q.i] = 1;
      const members = Int32Array.from(near.map((q) => b.from + q.i));
      let cx = 0, cy = 0, cz = 0;
      for (const m of members) { cx += x0[m * 3]; cy += x0[m * 3 + 1]; cz += x0[m * 3 + 2]; }
      cx /= members.length; cy /= members.length; cz /= members.length;
      const q = new Float64Array(members.length * 3);
      members.forEach((m, k) => { q[k * 3] = x0[m * 3] - cx; q[k * 3 + 1] = x0[m * 3 + 1] - cy; q[k * 3 + 2] = x0[m * 3 + 2] - cz; });
      clusters.push({ body: bi, members, q, rot: [0, 0, 0, 1] });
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

  const tension = () => {
    let any = false;
    bodies.forEach((b) => (b.status.tension = 0));
    for (let i = 0; i < n; i++) {
      if (!anchored[i]) continue;
      const b = bodies[bodyOf[i]];
      const d = Math.hypot(x[i * 3] - x0[i * 3], x[i * 3 + 1] - x0[i * 3 + 1], x[i * 3 + 2] - x0[i * 3 + 2]) / (b.material.slackCm * U);
      if (d > b.status.tension) b.status.tension = d;
    }
    for (const t of joins) {
      const b = bodies[bodyOf[t.i]];
      const len = Math.hypot(x[t.i * 3] - x[t.j * 3], x[t.i * 3 + 1] - x[t.j * 3 + 1], x[t.i * 3 + 2] - x[t.j * 3 + 2]);
      const d = Math.max(0, len - t.r) / (b.material.slackCm * U);
      if (d > b.status.tension) b.status.tension = d;
    }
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
        const host = b.material.joinedTo ? bodies.find((o) => o.key === b.material.joinedTo!.organ) : undefined;
        const limit = b.status.tension >= 1 || (host?.status.tension ?? 0) >= 1;
        const far = (q: V3) => Math.hypot(q[0] - g.from[0], q[1] - g.from[1], q[2] - g.from[2]);
        if (limit && far(g.target) > far(g.at)) g.target = [...g.at] as V3;
        const dx = g.target[0] - g.at[0], dy = g.target[1] - g.at[1], dz = g.target[2] - g.at[2];
        const d = Math.hypot(dx, dy, dz);
        // Hands about 15 cm/s at most, instruments the same, a retractor opened at about 3 cm/s.
        const max = (g.by === 'retractor' ? 3 : 15) * U * h;
        const k = d > max ? max / d : 1;
        g.at = [g.at[0] + dx * k, g.at[1] + dy * k, g.at[2] + dz * k];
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
        for (const c of clusters) {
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
          for (let k = 0; k < m.length; k++) {
            const qx = c.q[k * 3], qy = c.q[k * 3 + 1], qz = c.q[k * 3 + 2];
            const i = m[k];
            goal[i * 3] += R[0] * qx + R[4] * qy + R[8] * qz + cx;
            goal[i * 3 + 1] += R[1] * qx + R[5] * qy + R[9] * qz + cy;
            goal[i * 3 + 2] += R[2] * qx + R[6] * qy + R[10] * qz + cz;
          }
        }
        for (let i = 0; i < n; i++) {
          const cnt = inClusters[i];
          if (!cnt) continue;
          const s = bodies[bodyOf[i]].material.shape;
          for (let c = 0; c < 3; c++) p[i * 3 + c] += (goal[i * 3 + c] / cnt - p[i * 3 + c]) * s;
        }
        // Anchors draw their points back to where they are held; joins hold an organ to the one it lies on.
        for (let i = 0; i < n; i++) {
          if (!anchored[i]) continue;
          for (let c = 0; c < 3; c++) p[i * 3 + c] += (x0[i * 3 + c] - p[i * 3 + c]) * ANCHOR_K;
        }
        for (const t of joins) {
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
        // Picking trees (fastPicking.ts) are refitted to the moved triangles.
        (s.geom as THREE.BufferGeometry & { boundsTree?: { refit(): void } }).boundsTree?.refit();
      }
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
      let near = b.grid.within(point.x, point.y, point.z, r);
      if (near.length < 2) near = b.grid.nearest(point.x, point.y, point.z, 3);
      const members = near.map((q) => {
        const i = b.from + q.i;
        return { i, ox: x[i * 3] - point.x, oy: x[i * 3 + 1] - point.y, oz: x[i * 3 + 2] - point.z };
      });
      const id = nextGrip++;
      grips.set(id, { id, body: bi, by, members, target: [point.x, point.y, point.z], at: [point.x, point.y, point.z], from: [point.x, point.y, point.z] });
      wake();
      return id;
    },
    moveGrip(id, point) {
      const g = grips.get(id);
      if (!g) return;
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
      if (moved > 1e-6 * U) draw();
      if (moved < 1e-4 * U && !grips.size) {
        if (++still > 30) {
          // At rest: back exactly to the atlas shape.
          x.set(x0);
          v.fill(0);
          draw();
          asleep = true;
        }
      } else still = 0;
      return !asleep && moved > 5e-5 * U;
    },
    status() {
      tension();
      return organs;
    },
    snapshot() {
      return { x: x.slice() };
    },
    restore(s) {
      grips.clear();
      if (s.x.length === x.length) x.set(s.x);
      v.fill(0);
      tension();
      draw();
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
