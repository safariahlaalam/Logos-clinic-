// src/lib/anatomy/layerController.ts
import * as THREE from 'three';
import type { AnatomicalLayerId, AnatomicalPathway } from './anatomyCatalog';

export interface LayerVisualState {
  visible: boolean;
  opacity: number; // 0.1 -> 1.0
}

export type LayerStateMap = Record<AnatomicalLayerId, LayerVisualState>;

export interface ClippingState {
  enabled: boolean;
  axial: number; // -2 -> 2
  coronal: number;
  sagittal: number;
}

/**
 * تطبيق حالة الطبقات والعزل والتحديد والمسارات على جميع الشبكات في المشهد
 */
export function applyAnatomyVisualState(params: {
  structureMeshes: Map<string, THREE.Mesh[]>;
  layerStates: LayerStateMap;
  selectedStructureId: string | null;
  isolatedStructureId: string | null;
  activePathway: AnatomicalPathway | null;
  explodeFactor: number; // 0 -> 1
  clippingPlanes: THREE.Plane[];
}): void {
  const {
    structureMeshes,
    layerStates,
    selectedStructureId,
    isolatedStructureId,
    activePathway,
    explodeFactor,
    clippingPlanes,
  } = params;

  const pathwaySet = activePathway
    ? new Set([...activePathway.orderedNodeIds, ...activePathway.branchIds])
    : null;

  structureMeshes.forEach((meshes, structureId) => {
    const isSelected = selectedStructureId === structureId;
    const isInPathway = pathwaySet ? pathwaySet.has(structureId) : false;
    const isOrigin = activePathway?.originStructureId === structureId;

    meshes.forEach((mesh) => {
      const layer = (mesh.userData.layer || 'other') as AnatomicalLayerId;
      const layerCfg = layerStates[layer] || { visible: true, opacity: 1 };

      // العزل يظهر التركيب المعزول ويخفي غيره، والمسار يُظهر عقد المسار دائماً
      if (isolatedStructureId) {
        mesh.visible = structureId === isolatedStructureId;
      } else if (isInPathway) {
        mesh.visible = true;
      } else {
        mesh.visible = layerCfg.visible;
      }

      // تطبيق التفجير التشريحي (Explode) بشكل تدريجي انطلاقاً من المركز
      const origPos = mesh.userData.originalPosition as THREE.Vector3 | undefined;
      const explodeOffset = mesh.userData.explodeOffset as THREE.Vector3 | undefined;
      if (origPos && explodeOffset) {
        mesh.position.copy(origPos).addScaledVector(explodeOffset, explodeFactor);
      } else if (origPos) {
        const dir = origPos.clone();
        if (dir.lengthSq() < 0.001) {
          dir.set(0, 0.2, 0.2);
        }
        dir.normalize();
        mesh.position.copy(origPos).addScaledVector(dir, explodeFactor * 0.9);
      }

      // تحديث المادة والشفافية واللون ومستويات القص
      const materials = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
      materials.forEach((m) => {
        const mat = m as THREE.MeshPhysicalMaterial;
        if (!mat) return;

        // Recompiling a shader is only needed when clipping or transparency changes;
        // with thousands of structures doing it on every change stalls the view.
        const prevPlanes = mat.clippingPlanes?.length ?? 0;
        const prevTransparent = mat.transparent;
        mat.clippingPlanes = clippingPlanes;
        mat.clipShadows = true;

        let targetOpacity = layerCfg.opacity;
        if (pathwaySet && !isInPathway) {
          targetOpacity = Math.min(targetOpacity, 0.14);
        }

        mat.opacity = targetOpacity;
        mat.transparent = targetOpacity < 0.99;
        const needsRecompile = prevPlanes !== clippingPlanes.length || prevTransparent !== mat.transparent;

        if (mat.emissive) {
          if (isSelected) {
            mat.emissive.set('#06b6d4');
            mat.emissiveIntensity = 0.55;
          } else if (isOrigin) {
            mat.emissive.set('#10b981');
            mat.emissiveIntensity = 0.5;
          } else if (isInPathway) {
            mat.emissive.set('#8b5cf6');
            mat.emissiveIntensity = 0.4;
          } else {
            mat.emissive.set('#000000');
            mat.emissiveIntensity = 0;
          }
        }
        if (needsRecompile) mat.needsUpdate = true;
      });
    });
  });
}

/**
 * حساب موضع الكاميرا المثالي للتركيز على تركيب تشريحي محدد عند البحث أو الاختيار
 */
export function computeFocusCameraTarget(
  meshes: THREE.Mesh[],
  currentCameraPos: THREE.Vector3
): { position: THREE.Vector3; target: THREE.Vector3 } | null {
  if (!meshes.length) return null;
  const box = new THREE.Box3();
  meshes.forEach((m) => box.expandByObject(m));
  if (box.isEmpty()) return null;

  const target = box.getCenter(new THREE.Vector3());
  const size = box.getSize(new THREE.Vector3());
  const radius = Math.max(size.x, size.y, size.z, 0.45) * 1.9;

  const direction = currentCameraPos.clone().sub(target);
  if (direction.lengthSq() < 0.01) direction.set(0, 0.25, 1);
  direction.normalize();

  return {
    target,
    position: target.clone().addScaledVector(direction, radius),
  };
}

/**
 * حساب المسافة ثلاثية الأبعاد بالمليمتر (افتراض 1 وحدة مشهد = 100 ملم في الأطلس المعياري)
 */
export function computeDistanceMm(
  a: THREE.Vector3,
  b: THREE.Vector3,
  unitsToMmScale = 100
): number {
  return Number((a.distanceTo(b) * unitsToMmScale).toFixed(1));
}
