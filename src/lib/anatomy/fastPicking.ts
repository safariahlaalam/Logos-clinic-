// Picking on models with millions of triangles. Each part gets a bounding-volume
// tree (three-mesh-bvh) the first time a ray reaches it, so a click or a zoom
// tests a few dozen triangles instead of every triangle along the ray.
import * as THREE from 'three';
import { acceleratedRaycast, computeBoundsTree, disposeBoundsTree } from 'three-mesh-bvh';

let installed = false;

function install(): void {
  if (installed) return;
  installed = true;
  THREE.BufferGeometry.prototype.computeBoundsTree = computeBoundsTree;
  THREE.BufferGeometry.prototype.disposeBoundsTree = disposeBoundsTree;
  // Meshes without a tree are tested exactly as before.
  THREE.Mesh.prototype.raycast = acceleratedRaycast;
}

const sphere = new THREE.Sphere();
let warmQueue: THREE.Mesh[] = [];
let warming = false;

/**
 * Builds the trees of the shown parts in idle moments, a few at a time, so the
 * first click or zoom after loading is as quick as the later ones.
 */
export function warmPicking(meshes: THREE.Mesh[]): void {
  install();
  warmQueue = meshes.slice();
  if (warming || typeof window === 'undefined') return;
  warming = true;
  const idle: (cb: (d: IdleDeadline) => void) => void =
    typeof window.requestIdleCallback === 'function'
      ? (cb) => window.requestIdleCallback(cb, { timeout: 2000 })
      : (cb) => window.setTimeout(() => cb({ didTimeout: true, timeRemaining: () => 8 }), 50);
  const step = (deadline: IdleDeadline) => {
    while (warmQueue.length && (deadline.timeRemaining() > 2 || deadline.didTimeout)) {
      const mesh = warmQueue.pop()!;
      // While the view moves a mesh shows its lighter copy; the tree belongs to the full one.
      const geometry = (mesh.userData.fullGeometry as THREE.BufferGeometry | undefined) ?? mesh.geometry;
      if (mesh.visible && geometry.index && !geometry.boundsTree) geometry.computeBoundsTree();
      if (deadline.didTimeout) break;
    }
    if (warmQueue.length) idle(step);
    else warming = false;
  };
  idle(step);
}

/** Like raycaster.intersectObjects(meshes, false), building trees for the parts the ray reaches. */
export function intersectMeshes(raycaster: THREE.Raycaster, meshes: THREE.Mesh[]): THREE.Intersection[] {
  install();
  for (const mesh of meshes) {
    const geometry = mesh.geometry;
    if (geometry.boundsTree || !geometry.index || !geometry.getAttribute('position')) continue;
    if (!geometry.boundingSphere) geometry.computeBoundingSphere();
    sphere.copy(geometry.boundingSphere!).applyMatrix4(mesh.matrixWorld);
    if (raycaster.ray.intersectsSphere(sphere)) geometry.computeBoundsTree();
  }
  return raycaster.intersectObjects(meshes, false);
}
