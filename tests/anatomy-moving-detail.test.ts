import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { attachMovingCopies } from '@/lib/anatomy/gltfLoader';
import { intersectMeshes } from '@/lib/anatomy/fastPicking';

describe('lighter copies for moving views', () => {
  it('takes each copy out of the scene and keeps it on its full mesh', () => {
    const full = new THREE.SphereGeometry(1, 64, 32);
    const low = new THREE.BufferGeometry();
    low.setAttribute('position', full.getAttribute('position'));
    low.setIndex([0, 1, 2]);
    low.userData.lodOf = 0;
    const part = new THREE.Group();
    const fullMesh = new THREE.Mesh(full);
    part.add(fullMesh, new THREE.Mesh(low));
    const root = new THREE.Group().add(part);

    attachMovingCopies(root);

    expect(part.children).toEqual([fullMesh]);
    expect(fullMesh.userData.lowGeometry).toBe(low);
  });

  it('leaves models without copies untouched', () => {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry());
    const root = new THREE.Group().add(mesh);
    attachMovingCopies(root);
    expect(root.children).toEqual([mesh]);
    expect(mesh.userData.lowGeometry).toBeUndefined();
  });
});

describe('fast picking', () => {
  it('finds the same surface point as a plain raycast', () => {
    const meshes = [-1.5, 0, 1.5].map((x) => {
      const m = new THREE.Mesh(new THREE.SphereGeometry(0.6, 96, 48), new THREE.MeshBasicMaterial());
      m.position.set(x, 0.1, 0);
      m.updateMatrixWorld(true);
      return m;
    });
    const ray = () => new THREE.Raycaster(new THREE.Vector3(1.6, 0.2, 5), new THREE.Vector3(-0.02, 0, -1).normalize());

    const plain = ray().intersectObjects(meshes, false)[0];
    const fast = intersectMeshes(ray(), meshes)[0];

    expect(fast.object).toBe(plain.object);
    expect(fast.point.distanceTo(plain.point)).toBeLessThan(1e-6);
    expect(meshes[2].geometry.boundsTree).toBeDefined();
    expect(meshes[0].geometry.boundsTree).toBeUndefined();
  });
});
