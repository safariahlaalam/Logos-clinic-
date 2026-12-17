#!/usr/bin/env node
// Converts the HCP1065 population-averaged tractography atlas into a model part
// for the whole-body atlas: one tube model per white-matter tract.
//
//   node scripts/anatomy/hcp1065-tracts.mjs <folder with the unzipped .trk files> <names.json>
//
// Source: https://brain.labsolver.org/hcp_trk_atlas.html (hcp1065_avg_tracts_trk.zip),
// Yeh F-C, Nat Commun 13, 4933 (2022). CC BY-SA 4.0, and the WU-Minn HCP Open Access
// Data Use Terms. names.json maps a tract abbreviation to its full name
// (from abbreviation.xlsx on the same page).
//
// The tracts are in the ICBM152 2009a template (millimetres, RAS). They are placed in
// the Z-Anatomy brain (centimetres; X to the left, Y up, Z forward) by a per-axis
// scale and offset fitted to the corpus callosum and the outer cortex. The fit is
// approximate: the tracts come from a template brain, not from this model.
//
// Output: public/models/anatomy/hcp1065-tracts.glb, and the tracts' rows in
// public/models/anatomy/zanatomy-index.json (layer white_matter, system tractography: kept
// apart from the nerve simulation, which works on the peripheral nerves).
import { readFileSync, writeFileSync, readdirSync, statSync } from 'node:fs';
import { basename, dirname, join, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { gunzipSync } from 'node:zlib';
import { MeshoptEncoder } from 'meshoptimizer';

const [trkDir, namesPath] = process.argv.slice(2);
if (!trkDir || !namesPath) {
  console.error('Usage: node scripts/anatomy/hcp1065-tracts.mjs <trk folder> <names.json>');
  process.exit(1);
}
const root = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const indexPath = join(root, 'public/models/anatomy/zanatomy-index.json');
const outPath = join(root, 'public/models/anatomy/hcp1065-tracts.glb');
const NAMES = JSON.parse(readFileSync(namesPath, 'utf8'));

// ---------- Settings ----------
const PER_TRACT = 64; // streamlines kept per tract, spread across the bundle
const STEP_MM = 2; // spacing of tube rings along a streamline
const RADIUS_CM = 0.045; // tube radius
const SIDES = 6;
const LOW_EVERY_STREAMLINE = 3; // the lighter copy keeps a third of the streamlines,
const LOW_EVERY_RING = 3; // every third ring, and three of the six sides
const CORTEX_INSET_CM = 0.35; // white matter stops about this far inside the cortex surface

// ---------- TRK reading ----------
function readTrk(path) {
  const raw = readFileSync(path);
  const b = raw[0] === 0x1f && raw[1] === 0x8b ? gunzipSync(raw) : raw;
  if (b.toString('latin1', 0, 5) !== 'TRACK') throw new Error(`${path}: not a TrackVis file`);
  const le = b.readInt32LE(996) === 1000;
  const i16 = (o) => (le ? b.readInt16LE(o) : b.readInt16BE(o));
  const i32 = (o) => (le ? b.readInt32LE(o) : b.readInt32BE(o));
  const f32 = (o) => (le ? b.readFloatLE(o) : b.readFloatBE(o));
  const vs = [f32(12), f32(16), f32(20)];
  const nScalars = i16(36);
  const nProps = i16(238);
  const m = Array.from({ length: 16 }, (_, k) => f32(440 + 4 * k));
  const hasAffine = Math.abs(m[15]) > 0;
  const dim = [i16(6), i16(8), i16(10)];
  const order = b.toString('latin1', 948, 951);
  const lines = [];
  let o = 1000;
  while (o + 4 <= b.length) {
    const n = i32(o);
    o += 4;
    const pts = new Float64Array(n * 3);
    for (let k = 0; k < n; k++) {
      const x = f32(o) / vs[0] - 0.5;
      const y = f32(o + 4) / vs[1] - 0.5;
      const z = f32(o + 8) / vs[2] - 0.5;
      o += 4 * (3 + nScalars);
      // Voxel to RAS millimetres.
      if (hasAffine) {
        pts[3 * k] = m[0] * x + m[1] * y + m[2] * z + m[3];
        pts[3 * k + 1] = m[4] * x + m[5] * y + m[6] * z + m[7];
        pts[3 * k + 2] = m[8] * x + m[9] * y + m[10] * z + m[11];
      } else {
        pts[3 * k] = x * vs[0];
        pts[3 * k + 1] = y * vs[1];
        pts[3 * k + 2] = z * vs[2];
      }
    }
    o += 4 * nProps;
    if (n >= 2 && pts.every(Number.isFinite) && lineLength(pts) > 0) lines.push(pts);
  }
  return { lines, hasAffine, dim, vs, order, affine: m };
}

function listTrk(dir) {
  const out = [];
  for (const f of readdirSync(dir)) {
    const p = join(dir, f);
    if (statSync(p).isDirectory()) out.push(...listTrk(p));
    else if (/\.trk(\.gz)?$/i.test(f)) out.push(p);
  }
  return out.sort();
}

// ---------- Geometry helpers ----------
const sub = (a, i, b, j) => [a[3 * i] - b[3 * j], a[3 * i + 1] - b[3 * j + 1], a[3 * i + 2] - b[3 * j + 2]];
const len3 = (v) => Math.hypot(v[0], v[1], v[2]);

/** Points every `step` along the line (same units as the line). */
function resample(pts, step) {
  const n = pts.length / 3;
  const out = [pts[0], pts[1], pts[2]];
  let carry = 0;
  for (let i = 1; i < n; i++) {
    const d = sub(pts, i, pts, i - 1);
    const L = len3(d);
    if (L < 1e-9) continue;
    let t = step - carry;
    while (t <= L) {
      const f = t / L;
      out.push(pts[3 * (i - 1)] + d[0] * f, pts[3 * (i - 1) + 1] + d[1] * f, pts[3 * (i - 1) + 2] + d[2] * f);
      t += step;
    }
    carry = L - (t - step);
  }
  const last = out.length - 3;
  const tail = Math.hypot(out[last] - pts[3 * n - 3], out[last + 1] - pts[3 * n - 2], out[last + 2] - pts[3 * n - 1]);
  if (tail > step * 0.3) out.push(pts[3 * n - 3], pts[3 * n - 2], pts[3 * n - 1]);
  return Float64Array.from(out);
}

function lineLength(pts) {
  let L = 0;
  for (let i = 1; i < pts.length / 3; i++) L += len3(sub(pts, i, pts, i - 1));
  return L;
}

/** Twelve evenly spaced points: a fixed-size description of a streamline's course. */
function descriptor(pts) {
  const L = lineLength(pts);
  const r = resample(pts, Math.max(L / 11, 1e-3));
  const d = new Float64Array(36);
  for (let k = 0; k < 12; k++) {
    const i = Math.min(k, r.length / 3 - 1);
    d[3 * k] = r[3 * i];
    d[3 * k + 1] = r[3 * i + 1];
    d[3 * k + 2] = r[3 * i + 2];
  }
  return d;
}
function descDist(a, b) {
  let s = 0;
  for (let k = 0; k < 12; k++) s += Math.hypot(a[3 * k] - b[3 * k], a[3 * k + 1] - b[3 * k + 1], a[3 * k + 2] - b[3 * k + 2]);
  return s / 12;
}

/**
 * Streamlines spread across the bundle: the one nearest the bundle's mean course
 * first, then each next one farthest from those already kept. Strays (the farthest
 * tenth from the mean) are left out.
 */
function pickStreamlines(lines, k) {
  // Orient all lines the same way as the first, so descriptors compare.
  const ref = descriptor(lines[0]);
  const descs = lines.map((l) => {
    const d = descriptor(l);
    const flipped = new Float64Array(36);
    for (let i = 0; i < 12; i++) flipped.set(d.subarray(3 * (11 - i), 3 * (11 - i) + 3), 3 * i);
    return descDist(d, ref) <= descDist(flipped, ref) ? d : flipped;
  });
  const mean = new Float64Array(36);
  for (const d of descs) for (let i = 0; i < 36; i++) mean[i] += d[i] / descs.length;
  const fromMean = descs.map((d) => descDist(d, mean));
  const cut = [...fromMean].sort((a, b) => a - b)[Math.floor(fromMean.length * 0.9)] ?? Infinity;
  const pool = descs.map((_, i) => i).filter((i) => fromMean[i] <= cut);
  if (pool.length <= k) return pool.sort((a, b) => fromMean[a] - fromMean[b]);
  const chosen = [pool.reduce((best, i) => (fromMean[i] < fromMean[best] ? i : best), pool[0])];
  const near = new Map(pool.map((i) => [i, descDist(descs[i], descs[chosen[0]])]));
  while (chosen.length < k) {
    let far = -1;
    let farD = -1;
    for (const [i, d] of near) if (d > farD) (farD = d), (far = i);
    chosen.push(far);
    near.delete(far);
    for (const [i, d] of near) near.set(i, Math.min(d, descDist(descs[i], descs[far])));
  }
  return chosen;
}

// ---------- Placement: template millimetres to Z-Anatomy centimetres ----------
const index = JSON.parse(readFileSync(indexPath, 'utf8'));
const zaRows = index.structures.filter((s) => s[3] !== 'white_matter');
const zaBox = (name) => zaRows.find((s) => s[1] === name)?.[5];
const CORTEX = /gyrus|gyri|pole|lobule|cuneus|precuneus|insula/i;
const cortex = zaRows.filter((s) => s[4] === 'nervous' && CORTEX.test(s[1]) && s[5]);
const zaLateral = Math.max(...cortex.map((s) => Math.abs(s[5][0]) + s[5][3] / 2)) - CORTEX_INSET_CM;
const zaTop = Math.max(...cortex.map((s) => s[5][1] + s[5][4] / 2)) - CORTEX_INSET_CM;
const zaFront = Math.max(...cortex.map((s) => s[5][2] + s[5][5] / 2)) - CORTEX_INSET_CM;
const zaBack = Math.min(...cortex.map((s) => s[5][2] - s[5][5] / 2)) + CORTEX_INSET_CM;
const cc = zaBox('Corpus callosum');
if (!cc) throw new Error('The atlas index has no corpus callosum.');

function fitPlacement(files) {
  // Template extents from the tracts themselves, one file at a time.
  let lateral = 0;
  let top = -Infinity;
  let front = -Infinity;
  let back = Infinity;
  const crossAp = [];
  const crossSi = [];
  for (const f of files) {
    const isCC = f.abbr === 'CC';
    // The cerebrum's extent: cerebellar and cranial nerve fibres do not reach its poles.
    const cerebral = !/cerebell|cranial/i.test(f.group);
    for (const l of readTrk(f.file).lines)
      for (let i = 0; i < l.length; i += 3) {
        if (!cerebral) continue;
        lateral = Math.max(lateral, Math.abs(l[i]));
        top = Math.max(top, l[i + 2]);
        front = Math.max(front, l[i + 1]);
        back = Math.min(back, l[i + 1]);
        // Where a callosal fibre crosses the midline: the callosum's own midsagittal section.
        if (isCC && i >= 3 && Math.sign(l[i]) !== Math.sign(l[i - 3])) {
          crossAp.push(l[i + 1]);
          crossSi.push(l[i + 2]);
        }
      }
  }
  if (!crossAp.length) throw new Error('No corpus callosum tract (CC) was found.');
  // Percentiles, so a few stray crossings do not stretch the callosum.
  const pct = (a, q) => [...a].sort((x, y) => x - y)[Math.floor((a.length - 1) * q)];
  const ccMid = { ap: [pct(crossAp, 0.02), pct(crossAp, 0.98)], si: [pct(crossSi, 0.02), pct(crossSi, 0.98)] };
  // Left-right: symmetric, scaled to the cortex. Front-back: the frontal and occipital
  // poles. Up-down: the callosum's centre and the top of the hemispheres.
  const sx = zaLateral / lateral;
  const sy = (zaFront - zaBack) / (front - back);
  const oy = zaBack - back * sy;
  const ccSi = (ccMid.si[0] + ccMid.si[1]) / 2;
  const sz = (zaTop - cc[1]) / (top - ccSi);
  const oz = cc[1] - ccSi * sz;
  return { sx, sy, oy, sz, oz, lateral, top, front, back, ccMid };
}
const toModel = (p, x, y, z) => [-x * p.sx, z * p.sz + p.oz, y * p.sy + p.oy];

// ---------- Tubes ----------
function buildTube(lines, place) {
  const pos = [];
  const nrm = [];
  const col = [];
  const full = [];
  const low = [];
  lines.forEach((mm, li) => {
    const r = resample(mm, STEP_MM);
    const n = r.length / 3;
    if (n < 2) return;
    const P = [];
    const C = [];
    for (let i = 0; i < n; i++) {
      // Smooth lightly, then place in the model.
      const a = Math.max(0, i - 1);
      const b = Math.min(n - 1, i + 1);
      const x = (r[3 * a] + 2 * r[3 * i] + r[3 * b]) / 4;
      const y = (r[3 * a + 1] + 2 * r[3 * i + 1] + r[3 * b + 1]) / 4;
      const z = (r[3 * a + 2] + 2 * r[3 * i + 2] + r[3 * b + 2]) / 4;
      P.push(toModel(place, x, y, z));
      // Direction colour in the template: red left-right, green front-back, blue up-down.
      const d = sub(r, b, r, a);
      const L = len3(d) || 1;
      C.push([Math.abs(d[0]) / L, Math.abs(d[1]) / L, Math.abs(d[2]) / L]);
    }
    // Tangents and parallel-transported frames.
    const T = P.map((_, i) => {
      const a = P[Math.max(0, i - 1)];
      const b = P[Math.min(n - 1, i + 1)];
      const t = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
      const L = len3(t) || 1;
      return [t[0] / L, t[1] / L, t[2] / L];
    });
    let N = Math.abs(T[0][1]) < 0.9 ? [0, 1, 0] : [1, 0, 0];
    const base = pos.length / 3;
    for (let i = 0; i < n; i++) {
      const t = T[i];
      const dot = N[0] * t[0] + N[1] * t[1] + N[2] * t[2];
      N = [N[0] - dot * t[0], N[1] - dot * t[1], N[2] - dot * t[2]];
      const nl = len3(N) || 1;
      N = [N[0] / nl, N[1] / nl, N[2] / nl];
      const B = [t[1] * N[2] - t[2] * N[1], t[2] * N[0] - t[0] * N[2], t[0] * N[1] - t[1] * N[0]];
      const c = C[i];
      const bright = 0.35 + 0.65 * Math.max(c[0], c[1], c[2]);
      for (let s = 0; s < SIDES; s++) {
        const ang = (2 * Math.PI * s) / SIDES;
        const ca = Math.cos(ang);
        const sa = Math.sin(ang);
        const v = [N[0] * ca + B[0] * sa, N[1] * ca + B[1] * sa, N[2] * ca + B[2] * sa];
        pos.push(P[i][0] + v[0] * RADIUS_CM, P[i][1] + v[1] * RADIUS_CM, P[i][2] + v[2] * RADIUS_CM);
        nrm.push(v[0], v[1], v[2]);
        col.push(c[0] / bright, c[1] / bright, c[2] / bright);
      }
    }
    const ring = (i, s) => base + i * SIDES + (s % SIDES);
    for (let i = 0; i + 1 < n; i++)
      for (let s = 0; s < SIDES; s++) full.push(ring(i, s), ring(i + 1, s), ring(i + 1, s + 1), ring(i, s), ring(i + 1, s + 1), ring(i, s + 1));
    if (li % LOW_EVERY_STREAMLINE === 0) {
      const rings = [];
      for (let i = 0; i < n; i += LOW_EVERY_RING) rings.push(i);
      if (rings[rings.length - 1] !== n - 1) rings.push(n - 1);
      for (let k = 0; k + 1 < rings.length; k++)
        for (let s = 0; s < SIDES; s += 2)
          low.push(ring(rings[k], s), ring(rings[k + 1], s), ring(rings[k + 1], s + 2), ring(rings[k], s), ring(rings[k + 1], s + 2), ring(rings[k], s + 2));
    }
  });
  return { pos, nrm, col, full, low };
}

// ---------- GLB writing (quantised, meshopt-compressed, like the other parts) ----------
await MeshoptEncoder.ready;
const chunks = [];
let byteLength = 0;
const views = [];
const accessors = [];
function addView(data, stride, count, mode, target) {
  const enc = MeshoptEncoder.encodeGltfBuffer(data, count, stride, mode);
  const pad = (4 - (enc.length % 4)) % 4;
  chunks.push(Buffer.from(enc), Buffer.alloc(pad));
  const view = {
    buffer: 1,
    byteOffset: 0,
    byteLength: data.length,
    target,
    ...(mode === 'ATTRIBUTES' ? { byteStride: stride } : {}),
    extensions: { EXT_meshopt_compression: { buffer: 0, byteOffset: byteLength, byteLength: enc.length, mode, byteStride: stride, count } },
  };
  byteLength += enc.length + pad;
  views.push(view);
  return views.length - 1;
}
let fallbackLength = 0;
function placeFallback(view) {
  views[view].byteOffset = fallbackLength;
  fallbackLength += Math.ceil(views[view].byteLength / 4) * 4;
}

const files = listTrk(trkDir);
if (!files.length) throw new Error(`No .trk files in ${trkDir}`);
const tracts = files.map((f) => ({
  file: f,
  abbr: basename(f).replace(/\.trk(\.gz)?$/i, ''),
  group: dirname(relative(trkDir, f)).split(sep).filter((x) => x && x !== '.').pop() ?? '',
}));
const place = fitPlacement(tracts);
console.log('placement', JSON.stringify({ ...place, zaLateral, zaTop, zaFront, zaBack, cc }));

const nodes = [];
const meshes = [];
const rows = [];
let triangles = 0;
let lowTriangles = 0;
for (const tract of tracts) {
  const t = { ...tract, ...readTrk(tract.file) };
  if (!t.hasAffine) throw new Error(`${t.abbr}: no voxel-to-RAS matrix`);
  const sideMatch = t.abbr.match(/_(L|R)$/);
  const side = sideMatch ? (sideMatch[1] === 'L' ? 'left' : 'right') : '';
  const key = t.abbr.replace(/_(L|R)$/, '');
  const nameEn = NAMES[key] ?? NAMES[t.abbr] ?? key.replace(/_/g, ' ');
  const id = `HCP1065_${t.abbr}`;
  const keep = pickStreamlines(t.lines, PER_TRACT).map((i) => t.lines[i]);
  const tube = buildTube(keep, place);
  const count = tube.pos.length / 3;
  if (!count) continue;
  if (count > 65535) throw new Error(`${t.abbr}: ${count} vertices, over the 16-bit index limit`);
  // Quantise to the tract's own box: centre plus one uniform scale.
  const min = [Infinity, Infinity, Infinity];
  const max = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < count; i++)
    for (let a = 0; a < 3; a++) {
      min[a] = Math.min(min[a], tube.pos[3 * i + a]);
      max[a] = Math.max(max[a], tube.pos[3 * i + a]);
    }
  const centre = min.map((v, a) => (v + max[a]) / 2);
  const half = Math.max(...max.map((v, a) => (v - min[a]) / 2)) || 1;
  const qp = new Int16Array(count * 4);
  const qn = new Int16Array(count * 4);
  const qc = new Uint8Array(count * 4);
  const qmin = [32767, 32767, 32767];
  const qmax = [-32767, -32767, -32767];
  for (let i = 0; i < count; i++) {
    for (let a = 0; a < 3; a++) {
      const q = Math.round(((tube.pos[3 * i + a] - centre[a]) / half) * 32767);
      qp[4 * i + a] = q;
      qmin[a] = Math.min(qmin[a], q);
      qmax[a] = Math.max(qmax[a], q);
      qn[4 * i + a] = Math.round(tube.nrm[3 * i + a] * 32767);
      qc[4 * i + a] = Math.round(Math.min(1, tube.col[3 * i + a]) * 255);
    }
    qc[4 * i + 3] = 255;
  }
  const idx = Uint16Array.from([...tube.full, ...tube.low]);
  const vIdx = addView(new Uint8Array(idx.buffer), 2, idx.length, 'TRIANGLES', 34963);
  const vPos = addView(new Uint8Array(qp.buffer), 8, count, 'ATTRIBUTES', 34962);
  const vNrm = addView(new Uint8Array(qn.buffer), 8, count, 'ATTRIBUTES', 34962);
  const vCol = addView(qc, 4, count, 'ATTRIBUTES', 34962);
  [vIdx, vPos, vNrm, vCol].forEach(placeFallback);
  const aPos = accessors.push({ bufferView: vPos, componentType: 5122, normalized: true, type: 'VEC3', count, min: qmin, max: qmax }) - 1;
  const aNrm = accessors.push({ bufferView: vNrm, componentType: 5122, normalized: true, type: 'VEC3', count }) - 1;
  const aCol = accessors.push({ bufferView: vCol, componentType: 5121, normalized: true, type: 'VEC4', count }) - 1;
  const aFull = accessors.push({ bufferView: vIdx, componentType: 5123, type: 'SCALAR', count: tube.full.length, byteOffset: 0 }) - 1;
  const aLow = accessors.push({ bufferView: vIdx, componentType: 5123, type: 'SCALAR', count: tube.low.length, byteOffset: tube.full.length * 2 }) - 1;
  const attributes = { POSITION: aPos, NORMAL: aNrm, COLOR_0: aCol };
  meshes.push({
    name: id,
    primitives: [
      { attributes, indices: aFull, material: 0, mode: 4 },
      ...(tube.low.length ? [{ attributes, indices: aLow, material: 0, mode: 4, extras: { lodOf: 0 } }] : []),
    ],
  });
  nodes.push({
    name: id,
    extras: { structureId: id, layer: 'white_matter', system: 'tractography', nameEn, side },
    translation: centre,
    scale: [half, half, half],
    mesh: meshes.length - 1,
  });
  triangles += tube.full.length / 3;
  lowTriangles += tube.low.length / 3;
  const size = max.map((v, a) => v - min[a]);
  rows.push([id, nameEn, side, 'white_matter', 'tractography', [...centre, ...size].map((v) => Math.round(v * 10) / 10)]);
  console.log(`${t.abbr}: ${t.lines.length} streamlines, kept ${keep.length}, ${tube.full.length / 3} triangles`);
}

const json = {
  asset: { version: '2.0', generator: 'LOGOS Clinic hcp1065-tracts.mjs', copyright: 'HCP1065 tractography atlas (Yeh 2022), CC BY-SA 4.0; WU-Minn HCP data' },
  extensionsUsed: ['EXT_meshopt_compression', 'KHR_mesh_quantization'],
  extensionsRequired: ['EXT_meshopt_compression', 'KHR_mesh_quantization'],
  scene: 0,
  scenes: [{ name: 'white_matter', nodes: nodes.map((_, i) => i) }],
  nodes,
  meshes,
  // Not a tissue name: the viewer's tissue shaders would replace the direction colours.
  materials: [{ name: 'Tractography fibre', doubleSided: false, pbrMetallicRoughness: { baseColorFactor: [1, 1, 1, 1], roughnessFactor: 0.45, metallicFactor: 0 } }],
  accessors,
  bufferViews: views,
  buffers: [{ byteLength }, { byteLength: fallbackLength, extensions: { EXT_meshopt_compression: { fallback: true } } }],
};
let jsonBuf = Buffer.from(JSON.stringify(json));
jsonBuf = Buffer.concat([jsonBuf, Buffer.alloc((4 - (jsonBuf.length % 4)) % 4, 0x20)]);
const bin = Buffer.concat(chunks);
const header = Buffer.alloc(12);
header.writeUInt32LE(0x46546c67, 0);
header.writeUInt32LE(2, 4);
header.writeUInt32LE(12 + 8 + jsonBuf.length + 8 + bin.length, 8);
const jh = Buffer.alloc(8);
jh.writeUInt32LE(jsonBuf.length, 0);
jh.writeUInt32LE(0x4e4f534a, 4);
const bh = Buffer.alloc(8);
bh.writeUInt32LE(bin.length, 0);
bh.writeUInt32LE(0x004e4942, 4);
writeFileSync(outPath, Buffer.concat([header, jh, jsonBuf, bh, bin]));

// Index rows: replace any earlier tract rows.
index.structures = [...zaRows, ...rows];
index.source = 'Z-Anatomy (CC BY-SA 4.0); white-matter tracts: HCP1065 atlas, Yeh 2022 (CC BY-SA 4.0, WU-Minn HCP Open Access Data Use Terms)';
index.count = index.structures.length;
writeFileSync(indexPath, JSON.stringify(index));
console.log(`${rows.length} tracts, ${triangles} triangles (${lowTriangles} in the lighter copy), ${(statSync(outPath).size / 1048576).toFixed(1)} MB`);
