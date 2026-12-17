// A small soft-tissue solver: extended position-based dynamics (XPBD, Macklin et al. 2016,
// "small steps" 2019) on triangle sheets. Each sheet is one layer of real atlas surface.
// Edges resist stretch (direction dependent along a tension or fibre axis), opposite
// vertices across an edge resist bending, and the resting tension of the tissue is built
// into the rest lengths, so an intact sheet holds still and a cut one opens by itself.
// Layers are joined by attachments that give way at their own strain (a tissue plane
// opening), instruments and fingers hold vertices by soft grips that slip when pulled too
// far, and tissue cannot sink below where it lay (the body beneath supports it).
// Units are the caller's (model units); `cm` converts. No three.js, no DOM: testable alone.

import type { TissueMaterial } from './materials';

type V3 = [number, number, number];

export interface SheetInput {
  /** World positions, 3 per vertex. */
  positions: ArrayLike<number>;
  /** Triangles, 3 vertex numbers each. */
  triangles: ArrayLike<number>;
  /** Outward surface normal per vertex (3 each): tissue may not sink against it. */
  normals: ArrayLike<number>;
  /** Vertices held in place (the edge of the simulated patch, joined to the rest of the body). */
  pinned: ArrayLike<boolean>;
  material: TissueMaterial;
  /** Unit direction of greatest resting tension (Langer's lines or fibres); null = none. */
  axis: V3 | null;
  /** Structure this sheet is made from. */
  structureId: string;
}

export interface TearEvent {
  structureId: string;
  /** Where (world). */
  at: V3;
  /** 'tissue' tore, or a 'plane' between layers opened. */
  kind: 'tissue' | 'plane';
}

/** Seconds an edge must stay overstretched before it tears. */
const TEAR_SEC = 0.12;
/** Shortest length strain is measured over. */
const MIN_EDGE_CM = 0.15;
/** How fast a stitch is drawn closed. */
const TIE_CM_PER_SEC = 1;
/** Compliance of the soft foundation holding each layer to its surface (relative). */
const FOUNDATION = 2e-4;

const key = (a: number, b: number) => (a < b ? a * 4194304 + b : b * 4194304 + a);

/**
 * The incision as seen along `normal`: for any point, its distance from the path (`lat`), its
 * position along it, and which side of it it lies on. Null for a path with no length.
 */
function pathFrame(path: V3[], normal: V3) {
  const segs: Array<{ a: V3; d: V3; len: number; start: number }> = [];
  let total = 0;
  for (let i = 0; i + 1 < path.length; i++) {
    const a = path[i], b = path[i + 1];
    let d: V3 = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
    const dn = d[0] * normal[0] + d[1] * normal[1] + d[2] * normal[2];
    d = [d[0] - dn * normal[0], d[1] - dn * normal[1], d[2] - dn * normal[2]];
    const len = Math.hypot(...d);
    if (len < 1e-9) continue;
    segs.push({ a, d: [d[0] / len, d[1] / len, d[2] / len], len, start: total });
    total += len;
  }
  if (!segs.length) return null;
  const near = (px: number, py: number, pz: number) => {
    let best = Infinity, along = 0, side = 0;
    for (const s of segs) {
      const rx = px - s.a[0], ry = py - s.a[1], rz = pz - s.a[2];
      const rn = rx * normal[0] + ry * normal[1] + rz * normal[2];
      const qx = rx - rn * normal[0], qy = ry - rn * normal[1], qz = rz - rn * normal[2];
      const t = qx * s.d[0] + qy * s.d[1] + qz * s.d[2];
      const tc = Math.min(s.len, Math.max(0, t));
      const lx = qx - s.d[0] * tc, ly = qy - s.d[1] * tc, lz = qz - s.d[2] * tc;
      const lat = Math.hypot(lx, ly, lz);
      if (lat < best) {
        best = lat;
        along = s.start + t;
        // Side: (d × lateral) · normal.
        const cx = s.d[1] * lz - s.d[2] * ly, cy = s.d[2] * lx - s.d[0] * lz, cz = s.d[0] * ly - s.d[1] * lx;
        side = cx * normal[0] + cy * normal[1] + cz * normal[2] >= 0 ? 1 : -1;
      }
    }
    return { lat: best, along, side };
  };
  return { near, total };
}

export class Sheet {
  readonly material: TissueMaterial;
  readonly structureId: string;
  readonly axis: V3 | null;
  n: number;
  x: Float64Array;
  p: Float64Array;
  v: Float64Array;
  w: Float64Array;
  /** Where each vertex lay at the start, and its outward normal there. */
  rest: Float64Array;
  nrm: Float64Array;
  /** Original vertex each one was split from (itself if never split). */
  orig: Int32Array;
  tris: number[];
  /** Edge constraints: endpoints, rest length, compliance, accumulated multiplier. */
  ea = new Int32Array(0);
  eb = new Int32Array(0);
  er = new Float64Array(0);
  ec = new Float64Array(0);
  /** 0 = stretch edge, 1 = bending pair. */
  et = new Uint8Array(0);
  /** Strain each edge carried at rest (set once the layers have settled). */
  es = new Float32Array(0);
  /** Damage of each edge: seconds spent overstretched (fades when relieved); it tears past TEAR_SEC. */
  ed = new Float32Array(0);
  /** Rest length and compliance of every edge by original vertex pair, kept across cuts. */
  private restOf = new Map<number, number>();
  private restStrainOf = new Map<number, number>();
  private compOf = new Map<number, number>();
  private torn = new Set<number>();
  /** Original edges that were inside the surface (not its border) before any cut. */
  private interior = new Set<number>();
  private cm: number;
  /** Counts changes to the triangles (cuts, tears, restores), so derived lists can be reused until the next. */
  topology = 0;
  private edgesAt = -1;
  private edgesCache: Array<[number, number]> = [];

  constructor(s: SheetInput, unitsPerCm: number) {
    this.material = s.material;
    this.structureId = s.structureId;
    this.axis = s.axis;
    this.cm = unitsPerCm;
    this.n = s.positions.length / 3;
    const n = this.n;
    this.x = Float64Array.from(s.positions);
    this.p = Float64Array.from(s.positions);
    this.v = new Float64Array(n * 3);
    this.w = new Float64Array(n);
    for (let i = 0; i < n; i++) this.w[i] = s.pinned[i] ? 0 : 1;
    this.rest = Float64Array.from(s.positions);
    this.nrm = Float64Array.from(s.normals);
    this.orig = Int32Array.from({ length: n }, (_, i) => i);
    this.tris = Array.from(s.triangles);
    // Rest lengths carry the resting tension: an edge along the tension axis rests shorter.
    const m = s.material;
    const uses = new Map<number, number>();
    for (let t = 0; t < this.tris.length; t += 3)
      for (let k = 0; k < 3; k++) {
        const a = this.tris[t + k];
        const b = this.tris[t + ((k + 1) % 3)];
        const kk = key(a, b);
        uses.set(kk, (uses.get(kk) ?? 0) + 1);
        if (this.restOf.has(kk)) continue;
        const len = this.dist(a, b);
        const along = this.alongness(a, b);
        this.restOf.set(kk, len * (1 - (m.retractAlong * along + m.retractAcross * (1 - along))));
        this.compOf.set(kk, m.stretchAlong * along + m.stretchAcross * (1 - along));
      }
    uses.forEach((u, kk) => u === 2 && this.interior.add(kk));
    this.rebuild();
  }

  private dist(a: number, b: number, arr = this.x) {
    const dx = arr[a * 3] - arr[b * 3], dy = arr[a * 3 + 1] - arr[b * 3 + 1], dz = arr[a * 3 + 2] - arr[b * 3 + 2];
    return Math.sqrt(dx * dx + dy * dy + dz * dz);
  }

  /** cos² of the angle between an edge and the tension axis (0 when there is no axis). */
  private alongness(a: number, b: number) {
    if (!this.axis) return 0.5;
    const dx = this.x[b * 3] - this.x[a * 3], dy = this.x[b * 3 + 1] - this.x[a * 3 + 1], dz = this.x[b * 3 + 2] - this.x[a * 3 + 2];
    const l = Math.hypot(dx, dy, dz) || 1;
    const c = (dx * this.axis[0] + dy * this.axis[1] + dz * this.axis[2]) / l;
    return c * c;
  }

  /** Rebuilds edge and bending constraints from the triangles (after a cut). */
  rebuild() {
    this.topology++;
    const edges = new Map<number, { a: number; b: number; opp: number[] }>();
    for (let t = 0; t < this.tris.length; t += 3)
      for (let k = 0; k < 3; k++) {
        const a = this.tris[t + k];
        const b = this.tris[t + ((k + 1) % 3)];
        const c = this.tris[t + ((k + 2) % 3)];
        const kk = key(a, b);
        const e = edges.get(kk);
        if (e) e.opp.push(c);
        else edges.set(kk, { a, b, opp: [c] });
      }
    const A: number[] = [], B: number[] = [], R: number[] = [], C: number[] = [], T: number[] = [], S: number[] = [];
    edges.forEach((e) => {
      const ok = key(this.orig[e.a], this.orig[e.b]);
      if (this.torn.has(ok)) return;
      A.push(e.a); B.push(e.b);
      R.push(this.restOf.get(ok) ?? this.dist(e.a, e.b));
      C.push(this.compOf.get(ok) ?? this.material.stretchAcross);
      T.push(0);
      S.push(this.restStrainOf.get(ok) ?? 0);
      if (e.opp.length === 2) {
        A.push(e.opp[0]); B.push(e.opp[1]);
        R.push(this.dist(e.opp[0], e.opp[1], this.rest));
        C.push(this.material.bend);
        T.push(1);
        S.push(0);
      }
    });
    this.ea = Int32Array.from(A);
    this.eb = Int32Array.from(B);
    this.er = Float64Array.from(R);
    this.ec = Float64Array.from(C);
    this.et = Uint8Array.from(T);
    this.es = Float32Array.from(S);
    this.ed = new Float32Array(A.length);
  }

  /**
   * Each vertex placed at the middle of the triangles it belongs to. The two copies a cut makes of
   * a point share its position but not its triangles, so this tells which side of the wound each is on.
   */
  sideCentres(): Float64Array {
    const c = new Float64Array(this.n * 3);
    const k = new Float64Array(this.n);
    const X = this.x;
    for (let t = 0; t < this.tris.length; t += 3) {
      const a = this.tris[t] * 3, b = this.tris[t + 1] * 3, d = this.tris[t + 2] * 3;
      const cx = (X[a] + X[b] + X[d]) / 3, cy = (X[a + 1] + X[b + 1] + X[d + 1]) / 3, cz = (X[a + 2] + X[b + 2] + X[d + 2]) / 3;
      for (const v of [this.tris[t], this.tris[t + 1], this.tris[t + 2]]) {
        c[v * 3] += cx; c[v * 3 + 1] += cy; c[v * 3 + 2] += cz;
        k[v]++;
      }
    }
    for (let v = 0; v < this.n; v++) {
      if (k[v]) { c[v * 3] /= k[v]; c[v * 3 + 1] /= k[v]; c[v * 3 + 2] /= k[v]; }
      else { c[v * 3] = X[v * 3]; c[v * 3 + 1] = X[v * 3 + 1]; c[v * 3 + 2] = X[v * 3 + 2]; }
    }
    return c;
  }

  /** Border edges a cut or tear made (were inside the surface, now have one side), as vertex pairs. */
  /** Edges of the wound (inside the original surface, now used by one triangle). Reused until the triangles change; do not modify. */
  woundEdges(): Array<[number, number]> {
    if (this.edgesAt === this.topology) return this.edgesCache;
    const uses = new Map<number, [number, number, number]>();
    for (let t = 0; t < this.tris.length; t += 3)
      for (let k = 0; k < 3; k++) {
        const a = this.tris[t + k];
        const b = this.tris[t + ((k + 1) % 3)];
        const kk = key(a, b);
        const u = uses.get(kk);
        if (u) u[2]++;
        else uses.set(kk, [a, b, 1]);
      }
    const out: Array<[number, number]> = [];
    uses.forEach(([a, b, u]) => {
      if (u === 1 && this.interior.has(key(this.orig[a], this.orig[b]))) out.push([a, b]);
    });
    this.edgesAt = this.topology;
    this.edgesCache = out;
    return out;
  }

  private grow(extra: number) {
    const n = this.n + extra;
    const g = (arr: Float64Array, k: number) => {
      const out = new Float64Array(n * k);
      out.set(arr);
      return out;
    };
    this.x = g(this.x, 3); this.p = g(this.p, 3); this.v = g(this.v, 3); this.w = g(this.w, 1);
    this.rest = g(this.rest, 3); this.nrm = g(this.nrm, 3);
    const o = new Int32Array(n);
    o.set(this.orig);
    this.orig = o;
  }

  /**
   * Cuts along a path (world points, nearest first along the stroke) seen along `normal`:
   * every vertex within `halfWidth` of the path is split in two, one copy for the triangles
   * on each side, so the surface really separates. Returns how many vertices were split.
   */
  cut(path: V3[], normal: V3, halfWidth: number): number {
    if (path.length < 2) return 0;
    const frame = pathFrame(path, normal);
    if (!frame) return 0;
    const { near, total } = frame;
    const X = this.x;
    const incident = new Map<number, number[]>();
    for (let t = 0; t < this.tris.length; t += 3)
      for (let k = 0; k < 3; k++) {
        const v = this.tris[t + k];
        const l = incident.get(v);
        if (l) l.push(t);
        else incident.set(v, [t]);
      }
    const triSide = new Map<number, number>();
    const sideOf = (t: number) => {
      let s = triSide.get(t);
      if (s === undefined) {
        const a = this.tris[t] * 3, b = this.tris[t + 1] * 3, c = this.tris[t + 2] * 3;
        s = near((X[a] + X[b] + X[c]) / 3, (X[a + 1] + X[b + 1] + X[c + 1]) / 3, (X[a + 2] + X[b + 2] + X[c + 2]) / 3).side;
        triSide.set(t, s);
      }
      return s;
    };
    // The longest edge of the triangles round a vertex: the path passes through them when it is that close.
    const reach = (ts: number[]) => {
      let r = 0;
      for (const t of ts)
        for (let k = 0; k < 3; k++) r = Math.max(r, this.dist(this.tris[t + k], this.tris[t + ((k + 1) % 3)]));
      return r;
    };
    const split: Array<{ v: number; tris: number[] }> = [];
    for (let v = 0; v < this.n; v++) {
      if (this.w[v] === 0) continue; // the patch border stays whole
      const q = near(X[v * 3], X[v * 3 + 1], X[v * 3 + 2]);
      if (q.along < 0 || q.along > total) continue;
      const ts = incident.get(v) ?? [];
      // Every vertex whose triangles lie on both sides of the path is split, not only those on it, so
      // no triangle edge is left joining the two sides of the wound.
      if (q.lat > halfWidth && q.lat > reach(ts)) continue;
      const neg = ts.filter((t) => sideOf(t) < 0);
      if (neg.length && neg.length < ts.length) split.push({ v, tris: neg });
    }
    if (!split.length) return 0;
    const first = this.n;
    this.grow(split.length);
    split.forEach(({ v, tris }, i) => {
      const u = first + i;
      for (let k = 0; k < 3; k++) {
        this.x[u * 3 + k] = this.x[v * 3 + k];
        this.p[u * 3 + k] = this.p[v * 3 + k];
        this.v[u * 3 + k] = this.v[v * 3 + k];
        this.rest[u * 3 + k] = this.rest[v * 3 + k];
        this.nrm[u * 3 + k] = this.nrm[v * 3 + k];
      }
      this.w[u] = this.w[v];
      this.orig[u] = this.orig[v];
      for (const t of tris) for (let k = 0; k < 3; k++) if (this.tris[t + k] === v) this.tris[t + k] = u;
    });
    this.n += split.length;
    this.rebuild();
    return split.length;
  }

  /** Mesh checks: finite positions, valid and non-degenerate triangles, no edge shared by more than two. */
  validate(): string[] {
    const errs: string[] = [];
    for (let i = 0; i < this.n * 3; i++) if (!Number.isFinite(this.x[i])) { errs.push('non-finite position'); break; }
    const uses = new Map<number, number>();
    for (let t = 0; t < this.tris.length; t += 3) {
      const [a, b, c] = [this.tris[t], this.tris[t + 1], this.tris[t + 2]];
      if (a >= this.n || b >= this.n || c >= this.n) { errs.push('triangle index out of range'); break; }
      if (a === b || b === c || a === c) errs.push('degenerate triangle');
      for (const kk of [key(a, b), key(b, c), key(c, a)]) uses.set(kk, (uses.get(kk) ?? 0) + 1);
    }
    uses.forEach((u) => u > 2 && errs.push('non-manifold edge'));
    return [...new Set(errs)];
  }

  /** Largest stretch of any edge beyond its rest length (strain), and per vertex. */
  strain(out?: Float32Array): number {
    let max = 0;
    if (out) out.fill(0);
    for (let e = 0; e < this.ea.length; e++) {
      if (this.et[e]) continue;
      const s = (this.dist(this.ea[e], this.eb[e]) - this.er[e]) / Math.max(this.er[e], MIN_EDGE_CM * this.cm);
      if (s > max) max = s;
      if (out) {
        if (s > out[this.ea[e]]) out[this.ea[e]] = s;
        if (s > out[this.eb[e]]) out[this.eb[e]] = s;
      }
    }
    return max;
  }

  /** One XPBD substep's constraint pass on predicted positions; reports tears. */
  /** While settling, tissue neither tears nor creeps. */
  settling = false;
  /** Strain each original vertex carried when the tissue was at rest (its resting tension). */
  base: Float32Array | null = null;

  /** Strain each vertex carried when the present grips first took hold. */
  held: Float32Array | null = null;
  /** Each edge's share of its tearing load when the present grips first took hold. */
  heldLoad: Float32Array | null = null;

  /** Each edge's load as a share of what tears it (1 = tearing), judged as tearing is. */
  loads(): Float32Array {
    const out = new Float32Array(this.ea.length);
    for (let e = 0; e < this.ea.length; e++) {
      if (this.et[e]) continue;
      const r = this.er[e];
      out[e] = ((this.dist(this.ea[e], this.eb[e]) - r) / Math.max(r, MIN_EDGE_CM * this.cm) - this.es[e]) / this.material.tearStrain;
    }
    return out;
  }

  /** True once any edge carries `frac` of its tearing load and the present grips have added to it. */
  nearTearing(frac: number): boolean {
    const l = this.loads();
    const was = this.heldLoad && this.heldLoad.length === l.length ? this.heldLoad : null;
    for (let e = 0; e < l.length; e++) if (l[e] > frac && l[e] > (was ? was[e] : 0) + 0.02) return true;
    return false;
  }

  /** Strain beyond what the tissue carried before it was held, per vertex: the load hands or instruments added. */
  addedStrain(out: Float32Array): number {
    this.strain(out);
    let max = 0;
    for (let i = 0; i < this.n; i++) {
      const before = this.held && i < this.held.length ? this.held[i] : (this.base?.[this.orig[i]] ?? 0);
      out[i] = Math.max(0, out[i] - before);
      if (out[i] > max) max = out[i];
    }
    return max;
  }

  /**
   * Takes the present (settled) shape as the resting one: any edge still stretched further than
   * the material's own resting tension is given a longer rest length, and the strain each edge
   * carries at rest is remembered, so tearing is judged on the load added to it. Leftover mismatch
   * from the source surface is not read as load.
   */
  rebase() {
    const m = this.material;
    const pre = 1 + Math.max(m.retractAlong, m.retractAcross);
    for (let e = 0; e < this.ea.length; e++) {
      if (this.et[e]) continue;
      const a = this.ea[e], b = this.eb[e];
      const len = this.dist(a, b);
      const k = key(this.orig[a], this.orig[b]);
      if (len > this.er[e] * pre) {
        this.er[e] = len / pre;
        this.restOf.set(k, this.er[e]);
      }
      const s = (len - this.er[e]) / Math.max(this.er[e], MIN_EDGE_CM * this.cm);
      if (s > 0) this.restStrainOf.set(k, s);
    }
    this.rebuild();
    // The settled shape is also where the foundation beneath now holds it.
    this.rest.set(this.x.subarray(0, this.rest.length));
    this.base = new Float32Array(this.n);
    this.strain(this.base);
    this.ed.fill(0);
    this.v.fill(0);
  }

  /**
   * Tearing, judged once per step on the solved shape (not on the predicted positions inside a
   * substep, which overshoot): an edge loaded past its tearing strain for TEAR_SEC gives way.
   */
  checkTears(dt: number, tears: TearEvent[]) {
    if (this.settling) return;
    const X = this.x;
    let tore = false;
    for (let e = 0; e < this.ea.length; e++) {
      if (this.et[e]) continue;
      const a = this.ea[e], b = this.eb[e];
      if (this.w[a] + this.w[b] === 0) continue;
      const r = this.er[e];
      const strain = (this.dist(a, b) - r) / Math.max(r, MIN_EDGE_CM * this.cm);
      if (strain - this.es[e] > this.material.tearStrain) this.ed[e] += dt;
      else if (this.ed[e] > 0) this.ed[e] = Math.max(0, this.ed[e] - dt * 0.5);
      if (this.ed[e] > TEAR_SEC) {
        this.torn.add(key(this.orig[a], this.orig[b]));
        tore = true;
        tears.push({ structureId: this.structureId, at: [X[a * 3], X[a * 3 + 1], X[a * 3 + 2]], kind: 'tissue' });
      }
    }
    if (tore) {
      // A torn edge ruptures the tissue on both sides of it.
      const kept: number[] = [];
      const o = this.orig;
      for (let t = 0; t < this.tris.length; t += 3) {
        const [a, b, c] = [this.tris[t], this.tris[t + 1], this.tris[t + 2]];
        if (this.torn.has(key(o[a], o[b])) || this.torn.has(key(o[b], o[c])) || this.torn.has(key(o[c], o[a]))) continue;
        kept.push(a, b, c);
      }
      this.tris = kept;
      this.rebuild();
    }
  }

  solve(h: number) {
    const P = this.p, W = this.w;
    const ih2 = 1 / (h * h);
    for (let e = 0; e < this.ea.length; e++) {
      const a = this.ea[e], b = this.eb[e];
      const wa = W[a], wb = W[b];
      const ws = wa + wb;
      if (ws === 0) continue;
      const dx = P[a * 3] - P[b * 3], dy = P[a * 3 + 1] - P[b * 3 + 1], dz = P[a * 3 + 2] - P[b * 3 + 2];
      const len = Math.sqrt(dx * dx + dy * dy + dz * dz);
      if (len < 1e-12) continue;
      const r = this.er[e];
      if (!this.et[e] && !this.settling) {
        // Strain over at least MIN_EDGE_CM, so sliver edges of the source surface do not read as torn.
        const strain = (len - r) / Math.max(r, MIN_EDGE_CM * this.cm);
        // Stretch held past the yield point sets in over time (plastic / viscous creep).
        if (this.material.creepSec > 0 && strain > this.material.yieldStrain) {
          const grow = (len - r * (1 + this.material.yieldStrain)) * (h / this.material.creepSec);
          this.er[e] = r + grow;
          this.restOf.set(key(this.orig[a], this.orig[b]), this.er[e]);
        }
      }
      const C = len - this.er[e];
      const alpha = this.ec[e] * ih2;
      const dl = -C / (ws + alpha);
      const sx = (dx / len) * dl, sy = (dy / len) * dl, sz = (dz / len) * dl;
      P[a * 3] += sx * wa; P[a * 3 + 1] += sy * wa; P[a * 3 + 2] += sz * wa;
      P[b * 3] -= sx * wb; P[b * 3 + 1] -= sy * wb; P[b * 3 + 2] -= sz * wb;
    }
  }

  /**
   * The body beneath: a vertex may not sink more than `depth` below where it lay, and a soft
   * foundation (the loose connective tissue under each layer) draws it back towards its own
   * surface from either side. Sliding along the surface is free, so wounds still gape.
   */
  support(depth: number, h: number) {
    const P = this.p;
    const alpha = FOUNDATION / (h * h);
    for (let i = 0; i < this.n; i++) {
      if (this.w[i] === 0) continue;
      const nx = this.nrm[i * 3], ny = this.nrm[i * 3 + 1], nz = this.nrm[i * 3 + 2];
      let d = (P[i * 3] - this.rest[i * 3]) * nx + (P[i * 3 + 1] - this.rest[i * 3 + 1]) * ny + (P[i * 3 + 2] - this.rest[i * 3 + 2]) * nz;
      if (d < -depth) {
        const k = -depth - d;
        P[i * 3] += nx * k; P[i * 3 + 1] += ny * k; P[i * 3 + 2] += nz * k;
        d = -depth;
      }
      const k = (-d * this.w[i]) / (this.w[i] + alpha);
      P[i * 3] += nx * k; P[i * 3 + 1] += ny * k; P[i * 3 + 2] += nz * k;
    }
  }

  /** Nearest vertex to a point and its distance. */
  nearest(pt: V3): { i: number; d: number } {
    let best = -1, bd = Infinity;
    for (let i = 0; i < this.n; i++) {
      const d = Math.hypot(this.x[i * 3] - pt[0], this.x[i * 3 + 1] - pt[1], this.x[i * 3 + 2] - pt[2]);
      if (d < bd) { bd = d; best = i; }
    }
    return { i: best, d: bd };
  }

  get unitsPerCm() {
    return this.cm;
  }

  /** Everything that changes, for undo. */
  snapshot(): SheetSnapshot {
    return {
      n: this.n, x: this.x.slice(), v: this.v.slice(), w: this.w.slice(), rest: this.rest.slice(), nrm: this.nrm.slice(),
      orig: this.orig.slice(), tris: this.tris.slice(), restOf: new Map(this.restOf), torn: new Set(this.torn),
    };
  }

  restore(s: SheetSnapshot) {
    this.n = s.n;
    this.x = s.x.slice(); this.p = s.x.slice(); this.v = s.v.slice(); this.w = s.w.slice();
    this.rest = s.rest.slice(); this.nrm = s.nrm.slice(); this.orig = s.orig.slice(); this.tris = s.tris.slice();
    this.restOf = new Map(s.restOf); this.torn = new Set(s.torn);
    this.rebuild();
  }
}

export interface SheetSnapshot {
  n: number; x: Float64Array; v: Float64Array; w: Float64Array; rest: Float64Array; nrm: Float64Array;
  orig: Int32Array; tris: number[]; restOf: Map<number, number>; torn: Set<number>;
}

export interface WorldSnapshot {
  sheets: SheetSnapshot[];
  att: Attachment[];
}

interface Attachment { a: number; i: number; b: number; j: number; r: number; c: number; broken: boolean; /** A suture: holds, never gives way. */ suture?: boolean; /** Divided by a cut (not a plane that opened). */ divided?: boolean }

export interface Grip {
  id: number;
  /** What holds: a finger, an instrument's jaws, a retractor blade. */
  by: 'hand' | 'instrument' | 'retractor';
  verts: Array<{ s: number; i: number; ox: number; oy: number; oz: number }>;
  /** Where the hand or instrument is going, and where it is now (it moves there at a limited speed). */
  target: V3;
  /** Where it took hold. */
  from: V3;
  at: V3;
  /** Stretch of the tissue around the held points (strain) past which it slips out of the grip: grip strength. */
  slip: number;
  compliance: number;
}

/** Several sheets (the layers of the wall at a wound), their attachments, and the hands and instruments holding them. */
export class TissueWorld {
  sheets: Sheet[] = [];
  private att: Attachment[] = [];
  grips = new Map<number, Grip>();
  private nextGrip = 1;
  private acc = 0;
  /** Some tissue is near tearing: retractors stop opening (as a surgeon stops at resistance). */
  private tight = false;
  private visiblyMoving = false;
  /** Retractors stop opening once any tissue reaches this fraction of its tearing strain. */
  tightAt = 0.75;
  private still = 0;
  asleep = false;
  readonly cm: number;
  /** Fixed physics step (s) and substeps per step: physics runs apart from the frame rate. */
  readonly step = 1 / 60;
  readonly substeps: number;

  /** Substeps trade stiffness for cost: 8 for small test sheets, fewer for large atlas patches. */
  constructor(unitsPerCm: number, substeps = 8) {
    this.cm = unitsPerCm;
    this.substeps = substeps;
  }

  add(sheet: Sheet) {
    this.sheets.push(sheet);
    this.wake();
    return this.sheets.length - 1;
  }

  /** Joins each free vertex of sheet `upper` to the nearest vertex of `lower` within reach (loose connective tissue). */
  attach(upper: number, lower: number, reachCm: number) {
    const su = this.sheets[upper], sl = this.sheets[lower];
    const reach = reachCm * this.cm;
    const c = (su.material.stretchAcross + sl.material.stretchAcross) * 40;
    for (let i = 0; i < su.n; i++) {
      if (su.w[i] === 0) continue;
      const q = sl.nearest([su.x[i * 3], su.x[i * 3 + 1], su.x[i * 3 + 2]]);
      if (q.i >= 0 && q.d <= reach) this.att.push({ a: upper, i, b: lower, j: q.i, r: q.d, c, broken: false });
    }
  }

  wake() {
    this.asleep = false;
    this.still = 0;
  }

  /** Cuts every sheet along the path. */
  cut(path: V3[], normal: V3, halfWidthCm: number): number {
    let n = 0;
    for (const s of this.sheets) n += s.cut(path, normal, halfWidthCm * this.cm);
    // An attachment to a vertex that was split stays with the copy it was made on. The loose tissue
    // joining points on opposite sides of the cut is divided by it too.
    const frame = pathFrame(path, normal);
    if (frame && n)
      for (const t of this.att) {
        if (t.broken || t.suture) continue;
        const A = this.sheets[t.a], B = this.sheets[t.b];
        const qa = frame.near(A.x[t.i * 3], A.x[t.i * 3 + 1], A.x[t.i * 3 + 2]);
        const qb = frame.near(B.x[t.j * 3], B.x[t.j * 3 + 1], B.x[t.j * 3 + 2]);
        const within = (q: { along: number }) => q.along >= 0 && q.along <= frame.total;
        if (qa.side !== qb.side && within(qa) && within(qb) && Math.min(qa.lat, qb.lat) < 2 * this.cm) {
          t.broken = true;
          t.divided = true;
        }
      }
    this.wake();
    return n;
  }

  /** Holds the tissue within `radiusCm` of a point. Returns the grip, or null if nothing is there. */
  grab(at: V3, radiusCm: number, by: Grip['by'], opts: { slipStrain?: number; layers?: number[]; /** A retractor blade takes every layer of the edge, not just the top one. */ allLayers?: boolean; only?: (sheet: number, vertex: number) => boolean } = {}): Grip | null {
    const r = radiusCm * this.cm;
    const verts: Grip['verts'] = [];
    // Hold the topmost layer that is within reach (what the fingers or jaws meet first).
    const order = opts.layers ?? this.sheets.map((_, i) => i);
    for (const s of order) {
      const sh = this.sheets[s];
      for (let i = 0; i < sh.n; i++) {
        if (sh.w[i] === 0 || (opts.only && !opts.only(s, i))) continue;
        const dx = sh.x[i * 3] - at[0], dy = sh.x[i * 3 + 1] - at[1], dz = sh.x[i * 3 + 2] - at[2];
        if (dx * dx + dy * dy + dz * dz <= r * r) verts.push({ s, i, ox: dx, oy: dy, oz: dz });
      }
      if (verts.length && !opts.allLayers) break;
    }
    if (!verts.length) return null;
    const slip = opts.slipStrain ?? (by === 'retractor' ? 10 : by === 'instrument' ? 0.6 : 0.35);
    const g: Grip = { id: this.nextGrip++, by, verts, target: [...at] as V3, at: [...at] as V3, from: [...at] as V3, slip, compliance: by === 'retractor' ? 2e-8 : 1e-7 };
    if (!this.grips.size)
      for (const s of this.sheets) {
        s.held = new Float32Array(s.n);
        s.strain(s.held);
        s.heldLoad = s.loads();
      }
    this.grips.set(g.id, g);
    this.wake();
    return g;
  }

  moveGrip(id: number, to: V3) {
    const g = this.grips.get(id);
    if (!g) return;
    g.target = [...to] as V3;
    this.wake();
  }

  release(id: number) {
    this.grips.delete(id);
    this.wake();
  }

  /** Pushes tissue out of a sphere (a fingertip or blunt instrument pressing). */
  press(center: V3, radiusCm: number) {
    const r = radiusCm * this.cm;
    for (const sh of this.sheets)
      for (let i = 0; i < sh.n; i++) {
        if (sh.w[i] === 0) continue;
        const dx = sh.x[i * 3] - center[0], dy = sh.x[i * 3 + 1] - center[1], dz = sh.x[i * 3 + 2] - center[2];
        const d = Math.hypot(dx, dy, dz);
        if (d < r && d > 1e-9) {
          const k = (r - d) / d;
          sh.x[i * 3] += dx * k; sh.x[i * 3 + 1] += dy * k; sh.x[i * 3 + 2] += dz * k;
        }
      }
    this.wake();
  }

  /** Lets the joined layers come to rest without tearing, then takes that shape as their resting one. */
  settle(steps = 60, rounds = 3) {
    // Re-basing moves the foundation to the settled shape, which shifts the balance a little, so it
    // is repeated until the shape holds.
    const none: TearEvent[] = [];
    for (let r = 0; r < rounds; r++) {
      for (const s of this.sheets) s.settling = true;
      for (let i = 0; i < steps; i++) this.stepOnce(none);
      for (const s of this.sheets) {
        s.settling = false;
        s.rebase();
      }
    }
    this.acc = 0;
    this.wake();
  }

  /** Advances by real time with a fixed step; returns tears and whether anything moved. */
  advance(dtSec: number): { tears: TearEvent[]; moving: boolean } {
    const tears: TearEvent[] = [];
    const tying = this.att.some((t) => t.suture && !t.broken && t.r > 0);
    if (tying) this.asleep = false;
    if (this.asleep && this.gripsAtRest()) return { tears, moving: false };
    // At most two steps per frame: an overloaded frame slows the simulation rather than adding work to the next.
    this.acc = Math.min(this.acc + dtSec, this.step * 2);
    let moved = 0;
    let stepped = false;
    this.checkSlips();
    while (this.acc >= this.step) {
      this.acc -= this.step;
      moved = Math.max(moved, this.stepOnce(tears));
      stepped = true;
    }
    // Still tissue sleeps, held or not, once every hand and instrument has reached where it is going.
    if (moved < 1e-4 * this.cm && this.gripsAtRest()) {
      if (++this.still > 30) this.asleep = true;
    } else this.still = 0;
    // Moving means visibly moving (held tissue at rest is still); a frame with no step keeps the last answer.
    if (stepped) this.visiblyMoving = moved > 5e-5 * this.cm || tears.length > 0;
    return { tears, moving: !this.asleep && this.visiblyMoving };
  }

  /** Every grip has reached its goal (a retractor easing back counts its starting point as the goal). */
  private gripsAtRest(): boolean {
    for (const g of this.grips.values()) {
      const goal = g.by === 'retractor' && this.tight ? g.from : g.target;
      if (Math.hypot(goal[0] - g.at[0], goal[1] - g.at[1], goal[2] - g.at[2]) > 1e-4 * this.cm) return false;
    }
    return true;
  }

  /** Tissue pulled harder than a grip can hold slips out of it. */
  private checkSlips() {
    if (!this.grips.size) return;
    this.tight = false;
    const strains = this.sheets.map((s) => {
      const out = new Float32Array(s.n);
      s.addedStrain(out);
      if (s.nearTearing(this.tightAt)) this.tight = true;
      return out;
    });
    this.grips.forEach((g, id) => {
      let sum = 0;
      for (const q of g.verts) sum += strains[q.s][q.i] ?? 0;
      if (sum / g.verts.length > g.slip) this.grips.delete(id);
    });
  }

  private stepOnce(tears: TearEvent[]): number {
    const h = this.step / this.substeps;
    let maxMove = 0;
    for (let sub = 0; sub < this.substeps; sub++) {
      for (const s of this.sheets) {
        const damp = Math.max(0, 1 - s.material.damping * h);
        for (let i = 0; i < s.n * 3; i++) {
          if (s.w[(i / 3) | 0] === 0) { s.p[i] = s.x[i]; continue; }
          s.v[i] *= damp;
          s.p[i] = s.x[i] + s.v[i] * h;
        }
      }
      // Hands and instruments move continuously (about 15 cm/s at most; a retractor is opened at about 1.5 cm/s), never jump.
      this.grips.forEach((g) => {
        // A retractor that meets tissue near tearing eases back towards where it took hold.
        const back = g.by === 'retractor' && this.tight;
        const goal = back ? g.from : g.target;
        const dx = goal[0] - g.at[0], dy = goal[1] - g.at[1], dz = goal[2] - g.at[2];
        const d = Math.hypot(dx, dy, dz);
        const max = (back ? 1 : g.by === 'retractor' ? 1.5 : 15) * this.cm * h;
        const k = d > max ? max / d : 1;
        g.at = [g.at[0] + dx * k, g.at[1] + dy * k, g.at[2] + dz * k];
        // Having eased back, it stays where the resistance let go instead of opening into it again.
        if (back) g.target = [...g.at] as V3;
      });
      // Grips: each held vertex is drawn to the grip's point (plus where it sat in the grip).
      this.grips.forEach((g, id) => {
        const alpha = g.compliance / (h * h);
        for (const q of g.verts) {
          const s = this.sheets[q.s];
          const tx = g.at[0] + q.ox, ty = g.at[1] + q.oy, tz = g.at[2] + q.oz;
          const dx = s.p[q.i * 3] - tx, dy = s.p[q.i * 3 + 1] - ty, dz = s.p[q.i * 3 + 2] - tz;
          const k = s.w[q.i] / (s.w[q.i] + alpha);
          s.p[q.i * 3] -= dx * k; s.p[q.i * 3 + 1] -= dy * k; s.p[q.i * 3 + 2] -= dz * k;
        }
      });
      for (const s of this.sheets) s.solve(h);
      // Attachments between layers: they hold, then the plane opens when stretched too far.
      const ih2 = 1 / (h * h);
      for (const t of this.att) {
        if (t.broken) continue;
        if (t.suture && t.r > 0) t.r = Math.max(0, t.r - TIE_CM_PER_SEC * this.cm * h);
        const A = this.sheets[t.a], B = this.sheets[t.b];
        if (t.i >= A.n || t.j >= B.n) continue;
        const dx = A.p[t.i * 3] - B.p[t.j * 3], dy = A.p[t.i * 3 + 1] - B.p[t.j * 3 + 1], dz = A.p[t.i * 3 + 2] - B.p[t.j * 3 + 2];
        const len = Math.hypot(dx, dy, dz);
        // The loose tissue between layers gives way once pulled apart by planeStrain × 2 cm.
        if (!t.suture && len - t.r > Math.min(A.material.planeStrain, B.material.planeStrain) * 2 * this.cm) {
          t.broken = true;
          tears.push({ structureId: A.structureId, at: [A.p[t.i * 3], A.p[t.i * 3 + 1], A.p[t.i * 3 + 2]], kind: 'plane' });
          continue;
        }
        const ws = A.w[t.i] + B.w[t.j];
        if (ws === 0 || len < 1e-12) continue;
        const dl = -(len - t.r) / (ws + t.c * ih2);
        const sx = (dx / len) * dl, sy = (dy / len) * dl, sz = (dz / len) * dl;
        A.p[t.i * 3] += sx * A.w[t.i]; A.p[t.i * 3 + 1] += sy * A.w[t.i]; A.p[t.i * 3 + 2] += sz * A.w[t.i];
        B.p[t.j * 3] -= sx * B.w[t.j]; B.p[t.j * 3 + 1] -= sy * B.w[t.j]; B.p[t.j * 3 + 2] -= sz * B.w[t.j];
      }
      for (const s of this.sheets) s.support(0.05 * this.cm, h);
      for (const s of this.sheets)
        for (let i = 0; i < s.n * 3; i++) {
          const d = s.p[i] - s.x[i];
          s.v[i] = d / h;
          s.x[i] = s.p[i];
          if (Math.abs(d) > maxMove) maxMove = Math.abs(d);
        }
    }
    for (const s of this.sheets) s.checkTears(this.step, tears);
    return maxMove;
  }

  /** Sutures: draws vertex pairs of one sheet together (wound edges approximated). */
  suture(sheet: number, pairs: Array<[number, number]>) {
    const s = this.sheets[sheet];
    // Each stitch starts at the present gap and is drawn closed over time, as a knot is tied down.
    for (const [i, j] of pairs) {
      const r = Math.hypot(s.x[i * 3] - s.x[j * 3], s.x[i * 3 + 1] - s.x[j * 3 + 1], s.x[i * 3 + 2] - s.x[j * 3 + 2]);
      this.att.push({ a: sheet, i, b: sheet, j, r, c: s.material.stretchAcross * 4, broken: false, suture: true });
    }
    this.wake();
  }

  /** Sutures in place, as vertex pairs per sheet (for drawing the thread). */
  sutures(): Array<{ sheet: number; i: number; j: number }> {
    return this.att.filter((a) => a.suture && !a.broken).map((a) => ({ sheet: a.a, i: a.i, j: a.j }));
  }

  snapshot(): WorldSnapshot {
    return { sheets: this.sheets.map((s) => s.snapshot()), att: this.att.map((a) => ({ ...a })) };
  }

  restore(s: WorldSnapshot) {
    s.sheets.forEach((sn, i) => this.sheets[i]?.restore(sn));
    this.att = s.att.map((a) => ({ ...a }));
    this.grips.clear();
    this.wake();
  }

  /** Attachments that have given way (planes opened). */
  openedPlanes(): number {
    return this.att.filter((a) => a.broken && !a.divided).length;
  }
}
