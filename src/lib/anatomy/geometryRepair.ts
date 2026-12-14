// Paired structures in the atlas were mirrored from one side of the body. Mirroring
// keeps the normals right but reverses the order of each triangle's corners, so the
// renderer takes the outside of the mirrored side for its inside and shades it flat.
import type * as THREE from 'three';

/** How far triangles' corner order agrees with their normals (-1..1). Sampled on large meshes. */
export function windingAgreement(geometry: THREE.BufferGeometry, maxSamples = 600): number {
  const pos = geometry.getAttribute('position');
  const nor = geometry.getAttribute('normal');
  const index = geometry.getIndex();
  if (!pos || !nor) return 1;
  const triangles = Math.floor((index ? index.count : pos.count) / 3);
  const step = Math.max(1, Math.floor(triangles / maxSamples));
  let agree = 0;
  let area = 0;
  for (let t = 0; t < triangles; t += step) {
    const a = index ? index.getX(t * 3) : t * 3;
    const b = index ? index.getX(t * 3 + 1) : t * 3 + 1;
    const c = index ? index.getX(t * 3 + 2) : t * 3 + 2;
    const ux = pos.getX(b) - pos.getX(a);
    const uy = pos.getY(b) - pos.getY(a);
    const uz = pos.getZ(b) - pos.getZ(a);
    const vx = pos.getX(c) - pos.getX(a);
    const vy = pos.getY(c) - pos.getY(a);
    const vz = pos.getZ(c) - pos.getZ(a);
    const nx = uy * vz - uz * vy;
    const ny = uz * vx - ux * vz;
    const nz = ux * vy - uy * vx;
    const size = Math.hypot(nx, ny, nz);
    const dot =
      nx * (nor.getX(a) + nor.getX(b) + nor.getX(c)) +
      ny * (nor.getY(a) + nor.getY(b) + nor.getY(c)) +
      nz * (nor.getZ(a) + nor.getZ(b) + nor.getZ(c));
    agree += Math.sign(dot) * size;
    area += size;
  }
  return area ? agree / area : 1;
}

/** Reverses the triangles of a mirrored mesh. Shape, normals and names are untouched. Returns whether it was needed. */
export function repairWinding(geometry: THREE.BufferGeometry): boolean {
  const index = geometry.getIndex();
  if (!index || windingAgreement(geometry) >= 0) return false;
  const arr = index.array;
  for (let i = 0; i + 2 < arr.length; i += 3) {
    const keep = arr[i + 1];
    arr[i + 1] = arr[i + 2];
    arr[i + 2] = keep;
  }
  index.needsUpdate = true;
  return true;
}

/** The long axis of a mesh, used as the direction of muscle, tendon and nerve fibres. */
export function longAxis(geometry: THREE.BufferGeometry, maxSamples = 800): [number, number, number] {
  const pos = geometry.getAttribute('position');
  if (!pos?.count) return [0, 1, 0];
  const step = Math.max(1, Math.floor(pos.count / maxSamples));
  let n = 0;
  const mean = [0, 0, 0];
  for (let i = 0; i < pos.count; i += step, n++) {
    mean[0] += pos.getX(i);
    mean[1] += pos.getY(i);
    mean[2] += pos.getZ(i);
  }
  let xx = 0, yy = 0, zz = 0, xy = 0, xz = 0, yz = 0;
  for (let i = 0; i < pos.count; i += step) {
    const x = pos.getX(i) - mean[0] / n;
    const y = pos.getY(i) - mean[1] / n;
    const z = pos.getZ(i) - mean[2] / n;
    xx += x * x;
    yy += y * y;
    zz += z * z;
    xy += x * y;
    xz += x * z;
    yz += y * z;
  }
  // Power iteration on the covariance matrix.
  let v: [number, number, number] = [0.3, 1, 0.2];
  for (let i = 0; i < 24; i++) {
    const w: [number, number, number] = [
      xx * v[0] + xy * v[1] + xz * v[2],
      xy * v[0] + yy * v[1] + yz * v[2],
      xz * v[0] + yz * v[1] + zz * v[2],
    ];
    const l = Math.hypot(...w);
    if (l < 1e-12) return [0, 1, 0];
    v = [w[0] / l, w[1] / l, w[2] / l];
  }
  return v;
}
