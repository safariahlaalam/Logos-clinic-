// Places an illustrative lesion inside a closed organ mesh: the point deepest inside it,
// found on a grid with an even/odd ray test. Works in world space.

import * as THREE from 'three';

export interface Placement {
  centre: THREE.Vector3;
  /** Distance from the centre to the nearest surface vertex. */
  clearance: number;
}

/** World-space vertices and triangles of the meshes that make up one structure. */
function worldTriangles(meshes: THREE.Mesh[]): { points: THREE.Vector3[]; tris: THREE.Triangle[] } {
  const points: THREE.Vector3[] = [];
  const tris: THREE.Triangle[] = [];
  for (const mesh of meshes) {
    mesh.updateWorldMatrix(true, false);
    const pos = mesh.geometry.getAttribute('position') as THREE.BufferAttribute | undefined;
    if (!pos) continue;
    const base = points.length;
    for (let i = 0; i < pos.count; i++) points.push(new THREE.Vector3().fromBufferAttribute(pos, i).applyMatrix4(mesh.matrixWorld));
    const index = mesh.geometry.getIndex();
    const count = index ? index.count : pos.count;
    for (let i = 0; i + 2 < count; i += 3) {
      const a = index ? index.getX(i) : i;
      const b = index ? index.getX(i + 1) : i + 1;
      const c = index ? index.getX(i + 2) : i + 2;
      tris.push(new THREE.Triangle(points[base + a], points[base + b], points[base + c]));
    }
  }
  return { points, tris };
}

// A direction no mesh edge is likely to line up with.
const PROBE = new THREE.Vector3(0.5772, 0.6931, 0.4142).normalize();

export function isInside(point: THREE.Vector3, tris: THREE.Triangle[]): boolean {
  const ray = new THREE.Ray(point, PROBE);
  const hit = new THREE.Vector3();
  let crossings = 0;
  for (const t of tris) if (ray.intersectTriangle(t.a, t.b, t.c, false, hit)) crossings++;
  return crossings % 2 === 1;
}

/** The grid point inside the meshes that is furthest from their surface, or null. */
export function deepestInteriorPoint(meshes: THREE.Mesh[], steps = 9): Placement | null {
  const { points, tris } = worldTriangles(meshes);
  if (!tris.length) return null;
  const box = new THREE.Box3().setFromPoints(points);
  const size = box.getSize(new THREE.Vector3());
  let best: Placement | null = null;
  const p = new THREE.Vector3();
  for (let i = 1; i < steps; i++)
    for (let j = 1; j < steps; j++)
      for (let k = 1; k < steps; k++) {
        p.set(box.min.x + (size.x * i) / steps, box.min.y + (size.y * j) / steps, box.min.z + (size.z * k) / steps);
        let clearance = Infinity;
        for (const v of points) clearance = Math.min(clearance, v.distanceToSquared(p));
        clearance = Math.sqrt(clearance);
        if (best && clearance <= best.clearance) continue;
        if (isInside(p, tris)) best = { centre: p.clone(), clearance };
      }
  return best;
}

/** A slightly lobulated ball: clearly a teaching object, not a scanned tumour. */
export function illustrativeLesionGeometry(radius: number): THREE.BufferGeometry {
  const geometry = new THREE.IcosahedronGeometry(radius, 4);
  const pos = geometry.getAttribute('position') as THREE.BufferAttribute;
  const v = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i).normalize();
    const lobes = 1 + 0.08 * Math.sin(3 * v.x + 1) * Math.sin(2 * v.y + 2) + 0.05 * Math.sin(5 * v.z);
    v.multiplyScalar(radius * lobes);
    pos.setXYZ(i, v.x, v.y, v.z);
  }
  geometry.computeVertexNormals();
  return geometry;
}
