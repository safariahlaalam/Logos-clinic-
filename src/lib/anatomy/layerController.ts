import * as THREE from 'three';
import type { AnatomyLayerKey, AnatomySystemAsset } from '@/data/anatomyCatalog';

/** Show or hide anatomical layers based on mesh naming prefixes */
export function applyLayerVisibility(
  root: THREE.Object3D,
  asset: AnatomySystemAsset,
  visibleLayers: Record<AnatomyLayerKey, boolean>,
  isolatedMeshName: string | null
): void {
  root.traverse((node) => {
    if (!(node instanceof THREE.Mesh)) return;

    if (isolatedMeshName) {
      node.visible = node.name === isolatedMeshName;
      return;
    }

    const lowerName = node.name.toLowerCase();
    for (const [layerKey, prefixes] of Object.entries(asset.layerPrefixes) as [
      AnatomyLayerKey,
      string[],
    ][]) {
      if (prefixes.some((p) => lowerName.startsWith(p))) {
        node.visible = Boolean(visibleLayers[layerKey]);
        return;
      }
    }
  });
}

/** Apply real-time anatomical dissection plane to all meshes in the scene */
export function applyCrossSectionPlane(
  root: THREE.Object3D,
  clippingPlane: THREE.Plane | null
): void {
  const planes = clippingPlane ? [clippingPlane] : [];

  root.traverse((node) => {
    if (!(node instanceof THREE.Mesh)) return;
    const materials = Array.isArray(node.material)
      ? node.material
      : [node.material];

    materials.forEach((mat) => {
      if (!mat) return;
      mat.clippingPlanes = planes;
      mat.clipShadows = true;
      // DoubleSide ensures the inside wall of a sliced organ is visible
      mat.side = clippingPlane ? THREE.DoubleSide : THREE.FrontSide;
      mat.needsUpdate = true;
    });
  });
}
