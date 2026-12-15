// Signal spread over the atlas meshes: nerve impulses from a stimulated nerve, arterial flow
// away from the heart and venous return towards it. Structures connect where their surfaces
// touch in the model; distances are measured along the mesh surfaces.

import * as THREE from 'three';

export type SignalMode = 'nerve' | 'artery' | 'vein';

export interface SignalPart {
  id: string;
  name: string;
  system: string;
  mesh: THREE.Mesh;
}

export interface SignalRequest {
  mode: SignalMode;
  /** Nerve mode: the stimulated structure. */
  stimulusId?: string | null;
  /** An injured nerve or occluded vessel: nothing passes through it. */
  blockId?: string | null;
  /** Where to start vessel flow when no vessel touches the heart in the loaded model. */
  heartPoint?: THREE.Vector3 | null;
}

export interface SignalField {
  /** Per mesh: distance + 1 along the surface for each vertex; 0 where the signal never arrives. */
  values: Map<THREE.Mesh, Float32Array>;
  reachedIds: Set<string>;
  /** Reached without the block, cut off by it. */
  cutOffIds: Set<string>;
  maxDistance: number;
}

// ---- Which structures take part ----

const HEART = /atrium|ventricle|papillary|leaflet|valve|auricle/i;
/** The great vessels where flow leaves or returns to the heart. */
const FLOW_ROOT = { artery: /ascending aorta|pulmonary trunk/i, vein: /vena cava|coronary sinus|pulmonary vein/i };
const VEIN = /vein|vena|venous|sinus/i;
const PERIPHERAL = /nerve|branch|plexus|trunk|division|\broots?\b|rami|ramus|ganglion|ansa|cauda|chorda tympani/i;
/** Where a peripheral nerve ends proximally in the model: its roots or ganglion. */
const PROXIMAL_END = /roots? of (brachial plexus|spinal nerve|trigeminal)|(anterior|posterior) root of spinal nerve|spinal ganglion|(sensory|motor) root of trigeminal/i;
const SYMPATHETIC = /sympathetic/i;
const NOT_CNS = /eye|lacrimal|cornea|iris|lens|retina|sclera|vitreous|zonular|tympanic|auditory|cochlea|vestibule$|dura|falx|tentorium|chamber|ventricle|canal|ligament|nasolacrimal/i;

/** The named nerve a structure belongs to: "Palmar branch of median nerve" and "Median nerve" give "median". */
export function nerveIdentity(name: string): string | null {
  const n = name.toLowerCase().replace(/[()]/g, '').replace(/ with .*$/, '');
  const of = n.match(/of (?:the )?([a-z ]+?) nerve\b/);
  if (of) return of[1].trim();
  const own = n.match(/^([a-z ]+?) nerve(?: [ivx]+)?$/);
  return own ? own[1].trim() : null;
}

export function vesselKind(name: string, system: string): 'artery' | 'vein' | 'heart' | null {
  if (system !== 'cardiovascular' || /\?/.test(name)) return null;
  if (HEART.test(name) && !/artery|vein|branch/i.test(name)) return 'heart';
  return VEIN.test(name) ? 'vein' : 'artery';
}

export function nerveKind(name: string, system: string): 'peripheral' | 'cns' | null {
  if (system !== 'nervous') return null;
  if (PERIPHERAL.test(name)) return 'peripheral';
  return NOT_CNS.test(name) ? null : 'cns';
}

// ---- Graph over mesh vertices ----

interface Graph {
  meshes: THREE.Mesh[];
  ids: string[];
  base: Int32Array;
  meshOf: Int32Array;
  pos: Float32Array;
  start: Int32Array;
  to: Int32Array;
  w: Float32Array;
  /** Graph vertices touching an anchor (heart or brain and spinal cord). */
  anchored: number[];
  meshLinks: Array<Set<number>>;
}

function edgeIndex(mesh: THREE.Mesh): ArrayLike<number> | null {
  const low = mesh.userData.lowGeometry as THREE.BufferGeometry | undefined;
  const idx = (low ?? mesh.geometry).getIndex();
  return idx ? idx.array : null;
}

function worldPositions(mesh: THREE.Mesh): Float32Array {
  mesh.updateWorldMatrix(true, false);
  const attr = mesh.geometry.getAttribute('position') as THREE.BufferAttribute;
  const out = new Float32Array(attr.count * 3);
  const v = new THREE.Vector3();
  for (let i = 0; i < attr.count; i++) {
    v.fromBufferAttribute(attr, i).applyMatrix4(mesh.matrixWorld);
    out[i * 3] = v.x;
    out[i * 3 + 1] = v.y;
    out[i * 3 + 2] = v.z;
  }
  return out;
}

const cellKey = (x: number, y: number, z: number) => (x * 73856093) ^ (y * 19349663) ^ (z * 83492791);

function buildGraph(parts: SignalPart[], anchors: THREE.Mesh[], link: number): Graph {
  const meshes = parts.map((p) => p.mesh);
  const base = new Int32Array(meshes.length + 1);
  const chunks: Float32Array[] = [];
  meshes.forEach((m, i) => {
    const p = worldPositions(m);
    chunks.push(p);
    base[i + 1] = base[i] + p.length / 3;
  });
  const n = base[meshes.length];
  const pos = new Float32Array(n * 3);
  const meshOf = new Int32Array(n);
  chunks.forEach((c, i) => {
    pos.set(c, base[i] * 3);
    meshOf.fill(i, base[i], base[i + 1]);
  });

  const ea: number[] = [];
  const eb: number[] = [];
  const used = new Uint8Array(n);
  const len = (a: number, b: number) => Math.hypot(pos[a * 3] - pos[b * 3], pos[a * 3 + 1] - pos[b * 3 + 1], pos[a * 3 + 2] - pos[b * 3 + 2]);
  meshes.forEach((m, i) => {
    const idx = edgeIndex(m);
    if (!idx) return;
    const o = base[i];
    for (let t = 0; t + 2 < idx.length; t += 3) {
      const a = o + idx[t], b = o + idx[t + 1], c = o + idx[t + 2];
      used[a] = used[b] = used[c] = 1;
      ea.push(a, b, c);
      eb.push(b, c, a);
    }
  });

  // Bridges where two structures' surfaces meet.
  const inv = 1 / link;
  const cells = new Map<number, number[]>();
  for (let v = 0; v < n; v++) {
    if (!used[v]) continue;
    const k = cellKey(Math.floor(pos[v * 3] * inv), Math.floor(pos[v * 3 + 1] * inv), Math.floor(pos[v * 3 + 2] * inv));
    const bucket = cells.get(k);
    if (bucket) bucket.push(v);
    else cells.set(k, [v]);
  }
  const meshLinks = meshes.map(() => new Set<number>());
  const near = (x: number, y: number, z: number, visit: (u: number) => void) => {
    const cx = Math.floor(x * inv), cy = Math.floor(y * inv), cz = Math.floor(z * inv);
    for (let dx = -1; dx <= 1; dx++)
      for (let dy = -1; dy <= 1; dy++)
        for (let dz = -1; dz <= 1; dz++) {
          const bucket = cells.get(cellKey(cx + dx, cy + dy, cz + dz));
          if (bucket) for (const u of bucket) visit(u);
        }
  };
  const link2 = link * link;
  const seam2 = link2 * 0.0001;
  // Anchor contact looks two cells out.
  const nearWide = (x: number, y: number, z: number, visit: (u: number) => void) => {
    const cx = Math.floor(x * inv), cy = Math.floor(y * inv), cz = Math.floor(z * inv);
    for (let dx = -2; dx <= 2; dx++)
      for (let dy = -2; dy <= 2; dy++)
        for (let dz = -2; dz <= 2; dz++) {
          const bucket = cells.get(cellKey(cx + dx, cy + dy, cz + dz));
          if (bucket) for (const u of bucket) visit(u);
        }
  };
  for (let v = 0; v < n; v++) {
    if (!used[v]) continue;
    let added = 0;
    const x = pos[v * 3], y = pos[v * 3 + 1], z = pos[v * 3 + 2];
    near(x, y, z, (u) => {
      if (u <= v || added >= 3) return;
      const d2 = (pos[u * 3] - x) ** 2 + (pos[u * 3 + 1] - y) ** 2 + (pos[u * 3 + 2] - z) ** 2;
      // Within one mesh only coincident vertices (texture seams) are joined.
      if (d2 > (meshOf[u] === meshOf[v] ? seam2 : link2)) return;
      ea.push(v);
      eb.push(u);
      added++;
      if (meshOf[u] === meshOf[v]) return;
      meshLinks[meshOf[v]].add(meshOf[u]);
      meshLinks[meshOf[u]].add(meshOf[v]);
    });
  }

  // Vertices that touch an anchor structure.
  const anchoredSet = new Set<number>();
  const p = new THREE.Vector3();
  const touch2 = link2 * 4;
  for (const a of anchors) {
    a.updateWorldMatrix(true, false);
    const attr = a.geometry.getAttribute('position') as THREE.BufferAttribute;
    const step = Math.max(1, Math.floor(attr.count / 20000));
    for (let i = 0; i < attr.count; i += step) {
      p.fromBufferAttribute(attr, i).applyMatrix4(a.matrixWorld);
      nearWide(p.x, p.y, p.z, (u) => {
        if ((pos[u * 3] - p.x) ** 2 + (pos[u * 3 + 1] - p.y) ** 2 + (pos[u * 3 + 2] - p.z) ** 2 <= touch2) anchoredSet.add(u);
      });
    }
  }

  // Undirected adjacency in compressed rows.
  const deg = new Int32Array(n + 1);
  for (let e = 0; e < ea.length; e++) {
    deg[ea[e] + 1]++;
    deg[eb[e] + 1]++;
  }
  for (let v = 0; v < n; v++) deg[v + 1] += deg[v];
  const start = deg.slice();
  const fill = deg.slice(0, n);
  const to = new Int32Array(ea.length * 2);
  const w = new Float32Array(ea.length * 2);
  for (let e = 0; e < ea.length; e++) {
    const a = ea[e], b = eb[e], l = len(a, b);
    to[fill[a]] = b;
    w[fill[a]++] = l;
    to[fill[b]] = a;
    w[fill[b]++] = l;
  }
  return { meshes, ids: parts.map((q) => q.id), base, meshOf, pos, start, to, w, anchored: [...anchoredSet], meshLinks };
}

/** Shortest surface distance from the seeds, only through allowed meshes. */
export function surfaceDistances(
  g: Pick<Graph, 'start' | 'to' | 'w' | 'meshOf'>,
  seeds: number[],
  allowed: (mesh: number) => boolean,
  /** Filled with each vertex's predecessor on its shortest path (-1 for seeds). */
  pred?: Int32Array
): Float64Array {
  const n = g.meshOf.length;
  const dist = new Float64Array(n).fill(Infinity);
  const heap: number[] = [];
  const hd: number[] = [];
  const push = (v: number, d: number) => {
    let i = heap.length;
    heap.push(v);
    hd.push(d);
    while (i > 0) {
      const p = (i - 1) >> 1;
      if (hd[p] <= d) break;
      heap[i] = heap[p];
      hd[i] = hd[p];
      i = p;
    }
    heap[i] = v;
    hd[i] = d;
  };
  const pop = () => {
    const v = heap[0];
    const lastV = heap.pop()!;
    const lastD = hd.pop()!;
    if (heap.length) {
      let i = 0;
      for (;;) {
        const l = i * 2 + 1;
        if (l >= heap.length) break;
        const c = l + 1 < heap.length && hd[l + 1] < hd[l] ? l + 1 : l;
        if (hd[c] >= lastD) break;
        heap[i] = heap[c];
        hd[i] = hd[c];
        i = c;
      }
      heap[i] = lastV;
      hd[i] = lastD;
    }
    return v;
  };
  for (const s of seeds) {
    if (!allowed(g.meshOf[s])) continue;
    dist[s] = 0;
    push(s, 0);
  }
  while (heap.length) {
    const d0 = hd[0];
    const v = pop();
    if (d0 > dist[v]) continue;
    for (let e = g.start[v]; e < g.start[v + 1]; e++) {
      const u = g.to[e];
      const d = d0 + g.w[e];
      if (d < dist[u] && allowed(g.meshOf[u])) {
        dist[u] = d;
        if (pred) pred[u] = v;
        push(u, d);
      }
    }
  }
  return dist;
}

function component(links: Array<Set<number>>, from: number, ok: (m: number) => boolean): Set<number> {
  const seen = new Set([from]);
  const stack = [from];
  while (stack.length) for (const k of links[stack.pop()!]) if (ok(k) && !seen.has(k)) (seen.add(k), stack.push(k));
  return seen;
}

/**
 * Builds the signal for one request. Nerve mode: from the middle of the stimulated nerve
 * distally into all its branches and proximally along its own path to the brain or spinal
 * cord, never back down sibling nerves. Vessel modes: from where the vessels meet the heart.
 */
export function buildSignalField(all: SignalPart[], req: SignalRequest, link: number): SignalField | null {
  const kindOf = (p: SignalPart) => (req.mode === 'nerve' ? nerveKind(p.name, p.system) : vesselKind(p.name, p.system));
  const want = req.mode === 'nerve' ? 'peripheral' : req.mode;
  const anchorKind = req.mode === 'nerve' ? 'cns' : 'heart';
  const stimulus = all.find((p) => p.id === req.stimulusId);
  // The sympathetic chain touches most spinal nerves; it takes part only when stimulated itself.
  const keepSympathetic = Boolean(stimulus && SYMPATHETIC.test(stimulus.name));
  const parts = all.filter((p) => kindOf(p) === want && (req.mode !== 'nerve' || keepSympathetic || !SYMPATHETIC.test(p.name)));
  const anchors = all.filter((p) => kindOf(p) === anchorKind).map((p) => p.mesh);
  if (!parts.length) return null;
  const g = buildGraph(parts, anchors, link);
  const centres = parts.map((p) => new THREE.Box3().setFromObject(p.mesh).getCenter(new THREE.Vector3()));
  const blocked = new Set(parts.flatMap((p, i) => (p.id === req.blockId ? [i] : [])));

  let roots = [...new Set(g.anchored.map((v) => g.meshOf[v]))];
  let seeds: number[];
  let allowed: Set<number>;
  if (req.mode === 'nerve') {
    const s = parts.findIndex((p) => p.id === req.stimulusId);
    if (s < 0) return null;
    const comp = component(g.meshLinks, s, () => true);
    parts.forEach((p, i) => PROXIMAL_END.test(p.name) && roots.push(i));
    roots = [...new Set(roots)].filter((m) => comp.has(m));
    // Each nerve's parent is the structure its shortest surface path to the roots enters from.
    const rootSeeds: number[] = [];
    const rootSet = new Set(roots);
    for (const v of g.anchored) if (comp.has(g.meshOf[v])) rootSeeds.push(v);
    for (const m of rootSet) for (let v = g.base[m]; v < g.base[m + 1]; v++) if (g.start[v + 1] > g.start[v]) rootSeeds.push(v);
    const predV = new Int32Array(g.meshOf.length).fill(-1);
    const rd = surfaceDistances(g, rootSeeds, (m) => comp.has(m), predV);
    const parent = new Int32Array(parts.length).fill(-1);
    const minAt = new Int32Array(parts.length).fill(-1);
    for (const m of comp)
      for (let v = g.base[m]; v < g.base[m + 1]; v++) if (Number.isFinite(rd[v]) && (minAt[m] < 0 || rd[v] < rd[minAt[m]])) minAt[m] = v;
    for (const m of comp) {
      if (rootSet.has(m) || minAt[m] < 0) continue;
      const p = predV[minAt[m]];
      if (p < 0 || g.meshOf[p] === m) continue;
      // A branch named for one nerve never hangs from a different named nerve, however they touch.
      const a = nerveIdentity(parts[g.meshOf[p]].name);
      const b = nerveIdentity(parts[m].name);
      if (!a || !b || a === b) parent[m] = g.meshOf[p];
    }
    if (minAt[s] >= 0) {
      const children = new Map<number, number[]>();
      for (const m of comp) if (parent[m] >= 0) children.set(parent[m], [...(children.get(parent[m]) ?? []), m]);
      allowed = new Set([s]);
      const stack = [s];
      while (stack.length) for (const k of children.get(stack.pop()!) ?? []) if (!allowed.has(k)) (allowed.add(k), stack.push(k));
      for (let m = parent[s]; m >= 0 && !allowed.has(m); m = parent[m]) allowed.add(m);
    } else allowed = comp;
    // The stimulus point: the nerve's vertex closest to its centre.
    let best = -1;
    let bestD = Infinity;
    for (let v = g.base[s]; v < g.base[s + 1]; v++) {
      const d = (g.pos[v * 3] - centres[s].x) ** 2 + (g.pos[v * 3 + 1] - centres[s].y) ** 2 + (g.pos[v * 3 + 2] - centres[s].z) ** 2;
      if (d < bestD && g.start[v + 1] > g.start[v]) (bestD = d, best = v);
    }
    seeds = best >= 0 ? [best] : [];
  } else {
    const heart = anchors.length ? new THREE.Box3().setFromObject(anchors[0]) : null;
    anchors.slice(1).forEach((a) => heart?.expandByObject(a));
    const heartAt = heart?.getCenter(new THREE.Vector3()) ?? req.heartPoint ?? null;
    const named = parts.flatMap((p, i) => (FLOW_ROOT[req.mode as 'artery' | 'vein'].test(p.name) ? [i] : []));
    const rootSet = new Set(named.length ? named : []);
    seeds = g.anchored.filter((v) => rootSet.has(g.meshOf[v]));
    const nearestVertex = (m: number, to: THREE.Vector3) => {
      let best = -1;
      let bestD = Infinity;
      for (let v = g.base[m]; v < g.base[m + 1]; v++) {
        if (g.start[v + 1] === g.start[v]) continue;
        const d = (g.pos[v * 3] - to.x) ** 2 + (g.pos[v * 3 + 1] - to.y) ** 2 + (g.pos[v * 3 + 2] - to.z) ** 2;
        if (d < bestD) (bestD = d, best = v);
      }
      return best;
    };
    if (!seeds.length && heartAt) {
      // No great vessel touches the heart here: start at the vessel nearest the heart.
      const candidates = rootSet.size ? [...rootSet] : centres.map((_, i) => i);
      let best = -1;
      let bestD = Infinity;
      for (const i of candidates) {
        const d = centres[i].distanceToSquared(heartAt);
        if (d < bestD) (bestD = d, best = i);
      }
      const v = best >= 0 ? nearestVertex(best, heartAt) : -1;
      if (v >= 0) seeds = [v];
    }
    roots = [...new Set(seeds.map((v) => g.meshOf[v]))];
    allowed = new Set<number>();
    for (const m of roots) for (const k of component(g.meshLinks, m, () => true)) allowed.add(k);
  }

  const dist = surfaceDistances(g, seeds, (m) => allowed.has(m) && !blocked.has(m));
  // Fill the vertices the lighter copy leaves out from their full-mesh neighbours.
  g.meshes.forEach((mesh, i) => {
    if (!allowed.has(i) || blocked.has(i)) return;
    const idx = mesh.geometry.getIndex()?.array;
    if (!idx) return;
    const o = g.base[i];
    for (let pass = 0; pass < 4; pass++)
      for (let t = 0; t < idx.length; t++) {
        const a = o + idx[t], b = o + idx[t % 3 === 2 ? t - 2 : t + 1];
        const l = Math.hypot(g.pos[a * 3] - g.pos[b * 3], g.pos[a * 3 + 1] - g.pos[b * 3 + 1], g.pos[a * 3 + 2] - g.pos[b * 3 + 2]);
        if (dist[a] + l < dist[b]) dist[b] = dist[a] + l;
        if (dist[b] + l < dist[a]) dist[a] = dist[b] + l;
      }
  });

  const values = new Map<THREE.Mesh, Float32Array>();
  const reachedIds = new Set<string>();
  const cutOffIds = new Set<string>();
  let maxDistance = 0;
  g.meshes.forEach((mesh, i) => {
    if (!allowed.has(i)) return;
    if (blocked.has(i)) return;
    const vals = new Float32Array(g.base[i + 1] - g.base[i]);
    let reached = false;
    for (let v = g.base[i]; v < g.base[i + 1]; v++) {
      const d = dist[v];
      if (Number.isFinite(d)) {
        vals[v - g.base[i]] = d + 1;
        reached = true;
        if (d > maxDistance) maxDistance = d;
      }
    }
    if (reached) {
      values.set(mesh, vals);
      reachedIds.add(g.ids[i]);
    } else cutOffIds.add(g.ids[i]);
  });
  for (const id of reachedIds) cutOffIds.delete(id);
  // Without a block, unreached parts are only pieces the model leaves unconnected.
  if (!blocked.size) cutOffIds.clear();
  return { values, reachedIds, cutOffIds, maxDistance };
}
