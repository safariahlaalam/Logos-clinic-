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
  /** A region: only these structures are shown (null: no region filter). */
  regionFocus?: Set<string> | null;
  /** Shown faintly around the region. */
  regionContext?: Set<string> | null;
}): void {
  const {
    structureMeshes,
    layerStates,
    selectedStructureId,
    isolatedStructureId,
    activePathway,
    explodeFactor,
    clippingPlanes,
    regionFocus = null,
    regionContext = null,
  } = params;

  const pathwaySet = activePathway
    ? new Set([...activePathway.orderedNodeIds, ...activePathway.branchIds])
    : null;

  structureMeshes.forEach((meshes, structureId) => {
    const isSelected = selectedStructureId === structureId;
    const isInPathway = pathwaySet ? pathwaySet.has(structureId) : false;
    const isOrigin = activePathway?.originStructureId === structureId;
    const inRegion = !regionFocus || regionFocus.has(structureId);
    const isContext = !inRegion && Boolean(regionContext?.has(structureId));

    meshes.forEach((mesh) => {
      const layer = (mesh.userData.layer || 'other') as AnatomicalLayerId;
      const layerCfg = layerStates[layer] || { visible: true, opacity: 1 };

      // العزل يظهر التركيب المعزول ويخفي غيره، والمسار يُظهر عقد المسار دائماً
      if (isolatedStructureId) {
        mesh.visible = structureId === isolatedStructureId;
      } else if (isInPathway) {
        mesh.visible = true;
      } else {
        mesh.visible = layerCfg.visible && (inRegion || isContext);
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

        let targetOpacity = isContext ? Math.min(layerCfg.opacity, 0.22) : layerCfg.opacity;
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

// ---- Views simulated from the atlas (never a patient's scan) ----

export type ImagingStyle = 'xray_sim' | 'ct_sim';
export type CtWindow = 'soft' | 'bone' | 'lung';

/** How dense each kind of tissue looks: bone brightest. */
const XRAY_DENSITY: Partial<Record<string, number>> = {
  skeleton: 0.5,
  other: 0.16,
  organs: 0.1,
  vascular: 0.07,
  muscles: 0.05,
  skin: 0.05,
  nervous: 0.035,
  lymphatic: 0.035,
  deep_fascia: 0.02,
};

const LUNG = /lobe of (left|right) lung/i;

/** Grey level of a tissue in a CT window (0 black, 1 white). */
export function ctGrey(layer: string, nameEn: string, window: CtWindow): number {
  if (LUNG.test(nameEn)) return window === 'lung' ? 0.38 : 0.06;
  if (/bronch|trachea/i.test(nameEn)) return window === 'lung' ? 0.75 : 0.55;
  const soft: Record<string, number> = { skeleton: 1, other: 0.62, organs: 0.56, vascular: 0.6, muscles: 0.47, nervous: 0.44, lymphatic: 0.5, skin: 0.34, deep_fascia: 0.4 };
  const v = soft[layer] ?? 0.45;
  if (window === 'bone') return layer === 'skeleton' ? 0.95 : layer === 'other' ? 0.35 : 0.18;
  if (window === 'lung') return layer === 'skeleton' ? 1 : 0.62;
  return v;
}

const xrayCache = new Map<string, THREE.ShaderMaterial>();
function xrayMaterial(layer: string, selected: boolean): THREE.ShaderMaterial {
  const key = `${layer}|${selected}`;
  let m = xrayCache.get(key);
  if (!m) {
    m = new THREE.ShaderMaterial({
      uniforms: {
        uDensity: { value: XRAY_DENSITY[layer] ?? 0.05 },
        uTint: { value: new THREE.Color(selected ? '#22d3ee' : '#dbe7f3') },
      },
      vertexShader: `
        varying vec3 vNormal;
        varying vec3 vView;
        void main() {
          vec4 mv = modelViewMatrix * vec4(position, 1.0);
          vNormal = normalize(normalMatrix * normal);
          vView = normalize(-mv.xyz);
          gl_Position = projectionMatrix * mv;
        }`,
      fragmentShader: `
        uniform float uDensity;
        uniform vec3 uTint;
        varying vec3 vNormal;
        varying vec3 vView;
        void main() {
          // A surface seen edge-on crosses more tissue: brighter at the rims, as on a radiograph.
          float rim = 1.0 - abs(dot(normalize(vNormal), normalize(vView)));
          float a = uDensity * (0.35 + 1.4 * pow(rim, 2.0));
          gl_FragColor = vec4(uTint * a, a);
        }`,
      transparent: true,
      depthWrite: false,
      depthTest: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
    });
    xrayCache.set(key, m);
  }
  return m;
}

// One slice plane shared by every CT material: tissue on the plane's positive side is kept.
const CT_PLANE = { value: new THREE.Vector4(0, 1, 0, 0) };
const CT_DEPTH = { value: 0.03 };
const ctCache = new Map<string, THREE.ShaderMaterial>();
function ctMaterial(grey: number, selected: boolean): THREE.ShaderMaterial {
  const key = `${grey.toFixed(2)}|${selected}`;
  let m = ctCache.get(key);
  if (!m) {
    m = new THREE.ShaderMaterial({
      uniforms: {
        uGrey: { value: selected ? new THREE.Color('#22d3ee') : new THREE.Color(grey, grey, grey) },
        uPlane: CT_PLANE,
        uDepth: CT_DEPTH,
      },
      vertexShader: `
        varying vec3 vWorld;
        void main() {
          vec4 w = modelMatrix * vec4(position, 1.0);
          vWorld = w.xyz;
          gl_Position = projectionMatrix * viewMatrix * w;
        }`,
      fragmentShader: `
        uniform vec3 uGrey;
        uniform vec4 uPlane;
        uniform float uDepth;
        varying vec3 vWorld;
        void main() {
          float d = dot(uPlane.xyz, vWorld) + uPlane.w;
          if (d < 0.0) discard;
          // Looking through the cut into a structure (its inside faces): the
          // slice crosses that tissue, so it gets the tissue's grey level.
          // Outer surfaces lie beyond the slice and fade out with depth.
          float k = gl_FrontFacing ? 0.28 * (1.0 - smoothstep(0.0, uDepth, d)) : 1.0;
          gl_FragColor = vec4(uGrey * k, 1.0);
        }`,
      side: THREE.DoubleSide,
    });
    ctCache.set(key, m);
  }
  return m;
}

/** Puts back the atlas materials replaced by applyImagingStyle. */
export function restoreAtlasMaterials(structureMeshes: Map<string, THREE.Mesh[]>): void {
  structureMeshes.forEach((meshes) =>
    meshes.forEach((mesh) => {
      if (mesh.userData.atlasMaterial) {
        mesh.material = mesh.userData.atlasMaterial;
        delete mesh.userData.atlasMaterial;
      }
    })
  );
}

/**
 * Simulated radiograph (additive density, bone brightest) or simulated CT slice
 * (each tissue cut by the slice plane filled with its grey level). Visibility is
 * left as the layer and region state set it.
 */
export function applyImagingStyle(params: {
  structureMeshes: Map<string, THREE.Mesh[]>;
  style: ImagingStyle;
  selectedStructureId: string | null;
  ctWindow?: CtWindow;
  /** CT: the slice; tissue on its positive side is kept. */
  slicePlane?: THREE.Plane;
  /** CT: how far past the slice (scene units) uncut surfaces stay faintly visible. */
  sliceDepth?: number;
}): void {
  const { structureMeshes, style, selectedStructureId, ctWindow = 'soft', slicePlane, sliceDepth = 0.03 } = params;
  if (slicePlane) CT_PLANE.value.set(slicePlane.normal.x, slicePlane.normal.y, slicePlane.normal.z, slicePlane.constant);
  CT_DEPTH.value = sliceDepth;
  structureMeshes.forEach((meshes, id) => {
    const selected = id === selectedStructureId;
    meshes.forEach((mesh) => {
      if (!mesh.userData.atlasMaterial) mesh.userData.atlasMaterial = mesh.material;
      const layer = String(mesh.userData.layer || 'other');
      mesh.material =
        style === 'xray_sim'
          ? xrayMaterial(layer, selected)
          : ctMaterial(ctGrey(layer, String(mesh.userData.nameEn || ''), ctWindow), selected);
    });
  });
}
