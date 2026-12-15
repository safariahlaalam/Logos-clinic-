// src/lib/anatomy/gltfLoader.ts
import * as THREE from 'three';
import { GLTFLoader, type GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/examples/jsm/loaders/DRACOLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import {
  ANATOMICAL_STRUCTURES,
  ANATOMICAL_LAYERS,
  type AnatomicalStructureMeta,
  type AnatomyAssetBundle,
  type AnatomyBundlePart,
} from './anatomyCatalog';
import { longAxis, repairWinding } from './geometryRepair';
import { createTissueMaterial, tissueOf, TISSUES } from './tissueMaterials';
import type { QualityTier } from './renderQuality';

// v2: full-detail models with a lighter copy for moving views (same file names as v1).
const CACHE_NAME = 'logos-anatomy-glb-cache-v2';
const OLD_CACHE_NAMES = ['logos-anatomy-glb-cache-v1'];
const MAX_IN_MEMORY_MODELS = 3; // حماية ذاكرة الجوال والحواسيب المتوسطة
/** Scene units for the largest dimension of a model. */
const SCENE_SIZE = 3.2;

/** How surfaces are drawn, and the size of the model's own units. */
export interface SurfaceLook {
  tier: QualityTier;
  light: boolean;
}

export interface LoadedAnatomyScene {
  assetId: string;
  root: THREE.Group;
  structureMeshes: Map<string, THREE.Mesh[]>;
  isStructuredProxy: boolean;
  loadTimeMs: number;
  /** Real millimetres per scene unit, when the model's source unit is known. */
  mmPerUnit?: number;
  /** For models split by system: where each loaded part is added. */
  content?: THREE.Group;
}

const memoryCache = new Map<string, ArrayBuffer>();
let sharedGltfLoader: GLTFLoader | null = null;
let sharedDracoLoader: DRACOLoader | null = null;

function getLoader(): GLTFLoader {
  if (!sharedGltfLoader) {
    sharedGltfLoader = new GLTFLoader();
    sharedDracoLoader = new DRACOLoader();
    sharedDracoLoader.setDecoderPath('/draco/');
    sharedDracoLoader.setDecoderConfig({ type: 'wasm' });
    sharedGltfLoader.setDRACOLoader(sharedDracoLoader);
    sharedGltfLoader.setMeshoptDecoder(MeshoptDecoder);
    if (typeof window !== 'undefined' && 'caches' in window) {
      for (const name of OLD_CACHE_NAMES) void window.caches.delete(name).catch(() => undefined);
    }
  }
  return sharedGltfLoader;
}

/**
 * تفريغ ذاكرة كرت الشاشة بالكامل عند تغيير النموذج أو إغلاق العارض
 */
export function disposeObject3D(root: THREE.Object3D | null): void {
  if (!root) return;
  root.traverse((obj) => {
    if ((obj as THREE.Mesh).isMesh) {
      const mesh = obj as THREE.Mesh;
      mesh.geometry?.dispose();
      (mesh.userData.lowGeometry as THREE.BufferGeometry | undefined)?.dispose();
      (mesh.userData.fullGeometry as THREE.BufferGeometry | undefined)?.dispose();
      const materials = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
      for (const mat of materials) {
        if (!mat) continue;
        for (const value of Object.values(mat)) {
          if (value && typeof value === 'object' && 'isTexture' in value) {
            (value as THREE.Texture).dispose();
          }
        }
        mat.dispose();
      }
    }
  });
}

async function fetchModelBufferWithCache(
  url: string,
  signal?: AbortSignal
): Promise<ArrayBuffer | null> {
  if (memoryCache.has(url)) {
    return memoryCache.get(url)!.slice(0);
  }

  // محاولة الجلب من Cache Storage للعمل دون إنترنت
  if (typeof window !== 'undefined' && 'caches' in window) {
    try {
      const cache = await window.caches.open(CACHE_NAME);
      const cachedResp = await cache.match(url);
      if (cachedResp && cachedResp.ok) {
        const buf = await cachedResp.arrayBuffer();
        storeInMemoryCache(url, buf);
        return buf.slice(0);
      }
    } catch {
      // المتابعة للشبكة في حال عدم توفر الكاش
    }
  }

  const response = await fetch(url, { signal });
  if (!response.ok) return null;

  const contentType = response.headers.get('content-type') || '';
  if (contentType.includes('text/html')) return null;

  if (typeof window !== 'undefined' && 'caches' in window) {
    try {
      const cache = await window.caches.open(CACHE_NAME);
      await cache.put(url, response.clone());
    } catch {
      // تجاهل أخطاء الحصة التخزينية بصمت
    }
  }

  const buffer = await response.arrayBuffer();
  storeInMemoryCache(url, buffer);
  return buffer.slice(0);
}

function storeInMemoryCache(url: string, buf: ArrayBuffer): void {
  if (memoryCache.size >= MAX_IN_MEMORY_MODELS) {
    const oldestKey = memoryCache.keys().next().value;
    if (oldestKey) memoryCache.delete(oldestKey);
  }
  memoryCache.set(url, buf);
}

/** Draws back faces (seen only through a cut) as a flat, darker shade of the surface colour. */
export function withSectionShading(material: THREE.Material): void {
  if (material.userData.sectionShading) return;
  material.userData.sectionShading = true;
  material.side = THREE.DoubleSide;
  material.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <opaque_fragment>',
      '#include <opaque_fragment>\n#if NUM_CLIPPING_PLANES > 0\n  if (!gl_FrontFacing) gl_FragColor.rgb = diffuseColor.rgb * 0.55;\n#endif'
    );
  };
  material.customProgramCacheKey = () => 'logos-section-shading';
}

/**
 * A part's lighter copy is stored as an extra primitive over the same vertices
 * (extras.lodOf = the full primitive's number). It is taken out of the scene and
 * kept on the full mesh as userData.lowGeometry, drawn only while the view moves.
 */
export function attachMovingCopies(root: THREE.Object3D): void {
  const copies: THREE.Mesh[] = [];
  root.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (mesh.isMesh && typeof mesh.geometry.userData.lodOf === 'number') copies.push(mesh);
  });
  for (const copy of copies) {
    const full = copy.parent?.children[copy.geometry.userData.lodOf as number] as THREE.Mesh | undefined;
    copy.parent?.remove(copy);
    if (full?.isMesh && typeof full.geometry.userData.lodOf !== 'number') full.userData.lowGeometry = copy.geometry;
    else copy.geometry.dispose();
  }
}

/** Flips the triangles of a mesh's lighter copy the same way. */
function flipWinding(geometry: THREE.BufferGeometry): void {
  const index = geometry.getIndex();
  if (!index) return;
  const arr = index.array;
  for (let i = 0; i + 2 < arr.length; i += 3) {
    const keep = arr[i + 1];
    arr[i + 1] = arr[i + 2];
    arr[i + 2] = keep;
  }
  index.needsUpdate = true;
}

/**
 * ربط كل شبكة مستقلة داخل ملف GLB بمعرّفها التشريحي وطبقاتها
 */
function indexLoadedSceneMeshes(
  root: THREE.Group,
  structures: AnatomicalStructureMeta[],
  map: Map<string, THREE.Mesh[]> = new Map(),
  look?: SurfaceLook & { cmPerUnit: number }
): Map<string, THREE.Mesh[]> {
  const byMeshName = new Map(structures.map((s) => [s.meshName.toLowerCase(), s]));
  const byId = new Map(structures.map((s) => [s.id.toLowerCase(), s]));
  attachMovingCopies(root);
  root.updateMatrixWorld(true);
  const rootScale = root.getWorldScale(new THREE.Vector3()).x || 1;

  root.traverse((obj) => {
    if (!(obj as THREE.Mesh).isMesh) return;
    const mesh = obj as THREE.Mesh;
    // A node with several materials becomes a group of meshes; its name and
    // extras (structureId, layer) are on the group.
    const owner = !mesh.userData.structureId && mesh.parent?.userData?.structureId ? mesh.parent : mesh;
    const rawName = (owner.name || '').toLowerCase();
    const matched = byMeshName.get(rawName) || byId.get(rawName);

    const structureId = matched?.id || owner.userData.structureId || owner.name || `mesh_${mesh.id}`;
    const layer = matched?.layer || owner.userData.layer || 'other';

    mesh.userData.structureId = structureId;
    mesh.userData.layer = layer;
    mesh.userData.nameEn = owner.userData.nameEn || matched?.nameEn || '';
    mesh.userData.originalPosition = mesh.position.clone();
    // Explode outwards from the model centre (the scene origin), in the mesh's own
    // units: models are scaled, and their meshes usually sit at the origin.
    const dir = new THREE.Box3().setFromObject(mesh).getCenter(new THREE.Vector3());
    if (dir.lengthSq() < 1e-6) dir.set(0, 0.2, 0.2);
    const parentScale = mesh.parent ? mesh.parent.getWorldScale(new THREE.Vector3()).x || 1 : 1;
    mesh.userData.explodeOffset = dir.normalize().multiplyScalar(0.9 / parentScale);
    // Each structure gets its own material so highlighting one does not tint others.
    if (repairWinding(mesh.geometry) && mesh.userData.lowGeometry) flipWinding(mesh.userData.lowGeometry);
    // Quantised vertices are stored in the part's own small units, scaled up by its
    // node; the tissue pattern is sized from those units, so it is scaled to match.
    const quantised = Boolean((mesh.geometry.getAttribute('position') as THREE.BufferAttribute | undefined)?.normalized);
    const unitScale = quantised ? mesh.getWorldScale(new THREE.Vector3()).x / rootScale : 1;
    const atlas = Array.isArray(mesh.material) ? null : mesh.material;
    const tissue = look && atlas ? tissueOf(atlas.name, String(mesh.userData.nameEn), String(layer)) : null;
    if (look && tissue) {
      mesh.material = createTissueMaterial({
        tissue,
        cmPerUnit: look.cmPerUnit * unitScale,
        fibre: TISSUES[tissue].pattern === 1 ? longAxis(mesh.geometry) : [0, 1, 0],
        tier: look.tier,
        light: look.light,
      });
    } else if (owner.userData.structureId) {
      mesh.material = Array.isArray(mesh.material) ? mesh.material.map((m) => m.clone()) : mesh.material.clone();
    }
    if (!tissue) for (const m of Array.isArray(mesh.material) ? mesh.material : [mesh.material]) withSectionShading(m);
    mesh.castShadow = true;
    mesh.receiveShadow = true;

    const list = map.get(structureId) || [];
    list.push(mesh);
    map.set(structureId, list);
  });

  return map;
}

/** Loads one system of a split model into the scene returned by loadAnatomyBundle. Returns the structures added. */
export async function loadAnatomyPart(
  scene: LoadedAnatomyScene,
  part: AnatomyBundlePart,
  look?: SurfaceLook,
  signal?: AbortSignal
): Promise<number> {
  if (!scene.content) throw new Error('This model is not split by system.');
  const buffer = await fetchModelBufferWithCache(part.filePath, signal);
  if (!buffer) throw new Error(`Model file not found: ${part.filePath}`);
  if (signal?.aborted) throw new DOMException('Aborted', 'AbortError');
  const gltf = await new Promise<GLTF>((resolve, reject) => getLoader().parse(buffer, '', resolve, reject));
  if (signal?.aborted) {
    disposeObject3D(gltf.scene);
    throw new DOMException('Aborted', 'AbortError');
  }
  const before = scene.structureMeshes.size;
  scene.content.add(gltf.scene);
  const cmPerUnit = ((scene.mmPerUnit ?? 10) * scene.root.scale.x) / 10;
  indexLoadedSceneMeshes(gltf.scene, [], scene.structureMeshes, look && { ...look, cmPerUnit });
  return scene.structureMeshes.size - before;
}

/**
 * تحميل حزمة تشريحية بشكل كسول مع فك ضغط Draco والرجوع الآمن للنموذج الهيكلي إن لم يتوفر ملف GLB
 */
export async function loadAnatomyBundle(
  bundle: AnatomyAssetBundle,
  signal?: AbortSignal,
  look?: SurfaceLook
): Promise<LoadedAnatomyScene> {
  const start = performance.now();

  // Split by system: an empty, correctly placed body; loadAnatomyPart fills it.
  if (bundle.parts?.length && bundle.frame) {
    const { center, maxDim, sourceUnitMm } = bundle.frame;
    const root = new THREE.Group();
    root.name = bundle.id;
    const content = new THREE.Group();
    content.name = `${bundle.id}_content`;
    content.position.set(-center[0], -center[1], -center[2]);
    root.add(content);
    const scale = SCENE_SIZE / maxDim;
    root.scale.setScalar(scale);
    return {
      assetId: bundle.id,
      root,
      content,
      structureMeshes: new Map(),
      isStructuredProxy: false,
      loadTimeMs: Math.round(performance.now() - start),
      mmPerUnit: sourceUnitMm / scale,
    };
  }

  const buffer = await fetchModelBufferWithCache(bundle.filePath, signal);
  if (!buffer) throw new Error(`Model file not found: ${bundle.filePath}`);
  if (signal?.aborted) throw new DOMException('Aborted', 'AbortError');
  const gltf = await new Promise<GLTF>((resolve, reject) => getLoader().parse(buffer, '', resolve, reject));
  const root = new THREE.Group();
  root.name = bundle.id;
  root.add(gltf.scene);
  // Centre the model and scale its largest dimension to the scene size.
  const box = new THREE.Box3().setFromObject(root);
  const center = box.getCenter(new THREE.Vector3());
  const size = box.getSize(new THREE.Vector3());
  const scale = SCENE_SIZE / (Math.max(size.x, size.y, size.z) || 1);
  gltf.scene.position.sub(center);
  root.scale.setScalar(scale);
  const structureMeshes = indexLoadedSceneMeshes(root, ANATOMICAL_STRUCTURES.filter((s) => s.audience === bundle.audience), undefined, look && {
    ...look,
    // Its source unit is not recorded, so the grain (only the grain) is sized as if it were 20 cm across.
    cmPerUnit: (20 * scale) / SCENE_SIZE,
  });
  return {
    assetId: bundle.id,
    root,
    structureMeshes,
    isStructuredProxy: false,
    loadTimeMs: Math.round(performance.now() - start),
    ...(bundle.sourceUnitMm ? { mmPerUnit: bundle.sourceUnitMm / scale } : {}),
  };
}
