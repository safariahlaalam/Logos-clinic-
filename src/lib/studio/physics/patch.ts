// Takes the part of a real atlas surface that lies around a wound and prepares it for the
// solver: the triangles near the incision path, welded into one connected sheet and
// divided evenly (midpoints of the original flat triangles, so the surface does not move)
// until no edge is longer than the target, with the rim held in place. No geometry is
// invented: every point lies on the atlas triangle it came from. Surfaces finer than the
// simulation needs are first resampled by vertex clustering (each cell's vertices averaged),
// which moves points by less than one cell.

type V3 = [number, number, number];

export interface Region {
  /** Lateral distance of a point from the incision path (seen along the inward normal), or Infinity if out of depth. */
  lateral(x: number, y: number, z: number): number;
}

/** The capsule around an incision path, down to `depth` below it (same rule as the incision shader). */
export function woundRegion(path: V3[], inward: V3, depth: number, above: number): Region {
  const segs = path.length > 1 ? path.slice(1).map((b, i) => [path[i], b] as const) : [[path[0], path[0]] as const];
  return {
    lateral(x, y, z) {
      let best = Infinity;
      for (const [a, b] of segs) {
        const abx = b[0] - a[0], aby = b[1] - a[1], abz = b[2] - a[2];
        const L2 = abx * abx + aby * aby + abz * abz;
        const px = x - a[0], py = y - a[1], pz = z - a[2];
        const t = L2 > 1e-12 ? Math.min(1, Math.max(0, (px * abx + py * aby + pz * abz) / L2)) : 0;
        const dx = px - abx * t, dy = py - aby * t, dz = pz - abz * t;
        const d = dx * inward[0] + dy * inward[1] + dz * inward[2];
        if (d < -above || d > depth) continue;
        const lx = dx - inward[0] * d, ly = dy - inward[1] * d, lz = dz - inward[2] * d;
        best = Math.min(best, Math.hypot(lx, ly, lz));
      }
      return best;
    },
  };
}

export interface Patch {
  positions: Float64Array;
  triangles: Uint32Array;
  normals: Float64Array;
  pinned: boolean[];
  /** Triangles taken from the atlas, before dividing. */
  sourceTriangles: number;
}

/**
 * The sheet of one surface inside `radius` of the region (world positions, optional index).
 * Returns null when the surface does not reach the region.
 */
export function extractPatch(
  positions: ArrayLike<number>,
  index: ArrayLike<number> | null,
  region: Region,
  radius: number,
  opts: { targetEdge: number; pinBand: number; maxTriangles?: number; /** Vertices closer than this are one (joins pieces). */ weld?: number; /** Resample finer surfaces to this cell size. */ cluster?: number; /** Keep only the side of a closed surface that faces this way (towards the surgeon). */ facing?: V3 }
): Patch | null {
  const triCount = (index ? index.length : positions.length / 3) / 3;
  const at = (t: number, k: number) => (index ? index[t * 3 + k] : t * 3 + k);
  const lat = new Map<number, number>();
  const latOf = (v: number) => {
    let l = lat.get(v);
    if (l === undefined) {
      l = region.lateral(positions[v * 3], positions[v * 3 + 1], positions[v * 3 + 2]);
      lat.set(v, l);
    }
    return l;
  };
  // Weld coincident vertices (atlas surfaces often repeat them at seams).
  const weld = new Map<string, number>();
  const P: number[] = [];
  const T: number[] = [];
  const wq = 1 / (opts.weld ?? 1e-5);
  const q = (v: number) => {
    const k = `${Math.round(positions[v * 3] * wq)},${Math.round(positions[v * 3 + 1] * wq)},${Math.round(positions[v * 3 + 2] * wq)}`;
    let i = weld.get(k);
    if (i === undefined) {
      i = P.length / 3;
      P.push(positions[v * 3], positions[v * 3 + 1], positions[v * 3 + 2]);
      weld.set(k, i);
    }
    return i;
  };
  for (let t = 0; t < triCount; t++) {
    const a = at(t, 0), b = at(t, 1), c = at(t, 2);
    if (latOf(a) > radius && latOf(b) > radius && latOf(c) > radius) continue;
    if (opts.facing) {
      // Face normal from the winding; a closed shell's far side faces away and is left out.
      const ux = positions[b * 3] - positions[a * 3], uy = positions[b * 3 + 1] - positions[a * 3 + 1], uz = positions[b * 3 + 2] - positions[a * 3 + 2];
      const vx = positions[c * 3] - positions[a * 3], vy = positions[c * 3 + 1] - positions[a * 3 + 1], vz = positions[c * 3 + 2] - positions[a * 3 + 2];
      const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
      const nl = Math.hypot(nx, ny, nz);
      if (nl === 0 || (nx * opts.facing[0] + ny * opts.facing[1] + nz * opts.facing[2]) / nl < 0.1) continue;
    }
    const ia = q(a), ib = q(b), ic = q(c);
    if (ia !== ib && ib !== ic && ia !== ic) T.push(ia, ib, ic);
  }
  if (!T.length) return null;
  const sourceTriangles = T.length / 3;
  if (opts.cluster) {
    // Vertex clustering: one vertex per cell (the average of those in it), triangles that collapse dropped.
    const c = opts.cluster;
    const cellOf = new Map<string, number>();
    const sum: number[] = [];
    const cnt: number[] = [];
    const map = new Int32Array(P.length / 3);
    for (let v = 0; v < P.length / 3; v++) {
      const k = `${Math.floor(P[v * 3] / c)},${Math.floor(P[v * 3 + 1] / c)},${Math.floor(P[v * 3 + 2] / c)}`;
      let i = cellOf.get(k);
      if (i === undefined) {
        i = cnt.length;
        cellOf.set(k, i);
        sum.push(0, 0, 0);
        cnt.push(0);
      }
      sum[i * 3] += P[v * 3]; sum[i * 3 + 1] += P[v * 3 + 1]; sum[i * 3 + 2] += P[v * 3 + 2];
      cnt[i]++;
      map[v] = i;
    }
    if (cnt.length < P.length / 3) {
      const seen = new Set<string>();
      const nt: number[] = [];
      for (let t = 0; t < T.length; t += 3) {
        const a = map[T[t]], b = map[T[t + 1]], d = map[T[t + 2]];
        if (a === b || b === d || a === d) continue;
        const key = [a, b, d].sort((x, y) => x - y).join(',');
        if (seen.has(key)) continue;
        seen.add(key);
        nt.push(a, b, d);
      }
      P.length = 0;
      for (let i = 0; i < cnt.length; i++) P.push(sum[i * 3] / cnt[i], sum[i * 3 + 1] / cnt[i], sum[i * 3 + 2] / cnt[i]);
      // Clustering can fold a thin part onto itself: triangles on an edge shared more than twice are dropped.
      const use = new Map<number, number>();
      const ek = (x: number, y: number) => (x < y ? x * 4194304 + y : y * 4194304 + x);
      for (let t = 0; t < nt.length; t += 3) for (let k = 0; k < 3; k++) { const kk = ek(nt[t + k], nt[t + ((k + 1) % 3)]); use.set(kk, (use.get(kk) ?? 0) + 1); }
      T.length = 0;
      for (let t = 0; t < nt.length; t += 3) {
        let ok = true;
        for (let k = 0; k < 3; k++) if ((use.get(ek(nt[t + k], nt[t + ((k + 1) % 3)])) ?? 0) > 2) ok = false;
        if (ok) T.push(nt[t], nt[t + 1], nt[t + 2]);
      }
    }
  }

  // Divide every triangle in four (edge midpoints shared) until edges are short enough.
  const maxTris = opts.maxTriangles ?? 12000;
  let tris = T;
  const longest = () => {
    let m = 0;
    for (let t = 0; t < tris.length; t += 3)
      for (let k = 0; k < 3; k++) {
        const a = tris[t + k], b = tris[t + ((k + 1) % 3)];
        m = Math.max(m, Math.hypot(P[a * 3] - P[b * 3], P[a * 3 + 1] - P[b * 3 + 1], P[a * 3 + 2] - P[b * 3 + 2]));
      }
    return m;
  };
  while (longest() > opts.targetEdge && tris.length / 3 * 4 <= maxTris) {
    const mid = new Map<number, number>();
    const m = (a: number, b: number) => {
      const k = a < b ? a * 4194304 + b : b * 4194304 + a;
      let i = mid.get(k);
      if (i === undefined) {
        i = P.length / 3;
        P.push((P[a * 3] + P[b * 3]) / 2, (P[a * 3 + 1] + P[b * 3 + 1]) / 2, (P[a * 3 + 2] + P[b * 3 + 2]) / 2);
        mid.set(k, i);
      }
      return i;
    };
    const next: number[] = [];
    for (let t = 0; t < tris.length; t += 3) {
      const a = tris[t], b = tris[t + 1], c = tris[t + 2];
      const ab = m(a, b), bc = m(b, c), ca = m(c, a);
      next.push(a, ab, ca, ab, b, bc, ca, bc, c, ab, bc, ca);
    }
    tris = next;
  }

  // Keep the triangles that reach inside the radius, then compact.
  const L = (v: number) => region.lateral(P[v * 3], P[v * 3 + 1], P[v * 3 + 2]);
  const vl = new Map<number, number>();
  const lv = (v: number) => {
    let l = vl.get(v);
    if (l === undefined) vl.set(v, (l = L(v)));
    return l;
  };
  const keep: number[] = [];
  for (let t = 0; t < tris.length; t += 3) if (Math.min(lv(tris[t]), lv(tris[t + 1]), lv(tris[t + 2])) <= radius) keep.push(tris[t], tris[t + 1], tris[t + 2]);
  const remap = new Map<number, number>();
  const pos: number[] = [];
  const out = new Uint32Array(keep.length);
  keep.forEach((v, i) => {
    let r = remap.get(v);
    if (r === undefined) {
      r = pos.length / 3;
      remap.set(v, r);
      pos.push(P[v * 3], P[v * 3 + 1], P[v * 3 + 2]);
    }
    out[i] = r;
  });
  const n = pos.length / 3;
  const normals = new Float64Array(n * 3);
  for (let t = 0; t < out.length; t += 3) {
    const a = out[t] * 3, b = out[t + 1] * 3, c = out[t + 2] * 3;
    const ux = pos[b] - pos[a], uy = pos[b + 1] - pos[a + 1], uz = pos[b + 2] - pos[a + 2];
    const wx = pos[c] - pos[a], wy = pos[c + 1] - pos[a + 1], wz = pos[c + 2] - pos[a + 2];
    const nx = uy * wz - uz * wy, ny = uz * wx - ux * wz, nz = ux * wy - uy * wx;
    for (const v of [a, b, c]) { normals[v] += nx; normals[v + 1] += ny; normals[v + 2] += nz; }
  }
  for (let i = 0; i < n; i++) {
    const l = Math.hypot(normals[i * 3], normals[i * 3 + 1], normals[i * 3 + 2]) || 1;
    normals[i * 3] /= l; normals[i * 3 + 1] /= l; normals[i * 3 + 2] /= l;
  }
  // The rim (and anything beyond it) is held: it joins the rest of the body.
  const pinned: boolean[] = [];
  for (let i = 0; i < n; i++) pinned.push(region.lateral(pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2]) > radius - opts.pinBand);

  return { positions: Float64Array.from(pos), triangles: out, normals, pinned, sourceTriangles };
}
