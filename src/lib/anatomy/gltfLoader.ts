// src/lib/anatomy/gltfLoader.ts
import * as THREE from 'three';
import { GLTFLoader, type GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/examples/jsm/loaders/DRACOLoader.js';
import {
  ANATOMICAL_STRUCTURES,
  ANATOMICAL_LAYERS,
  type AnatomicalStructureMeta,
  type AnatomyAssetBundle,
  type AnatomyBundlePart,
} from './anatomyCatalog';

const CACHE_NAME = 'logos-anatomy-glb-cache-v1';
const MAX_IN_MEMORY_MODELS = 3; // حماية ذاكرة الجوال والحواسيب المتوسطة
/** Scene units for the largest dimension of a model. */
const SCENE_SIZE = 3.2;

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

/**
 * ربط كل شبكة مستقلة داخل ملف GLB بمعرّفها التشريحي وطبقاتها
 */
function indexLoadedSceneMeshes(
  root: THREE.Group,
  structures: AnatomicalStructureMeta[],
  map: Map<string, THREE.Mesh[]> = new Map()
): Map<string, THREE.Mesh[]> {
  const byMeshName = new Map(structures.map((s) => [s.meshName.toLowerCase(), s]));
  const byId = new Map(structures.map((s) => [s.id.toLowerCase(), s]));
  root.updateMatrixWorld(true);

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
    mesh.userData.originalPosition = mesh.position.clone();
    // Explode outwards from the model centre (the scene origin), in the mesh's own
    // units: models are scaled, and their meshes usually sit at the origin.
    const dir = new THREE.Box3().setFromObject(mesh).getCenter(new THREE.Vector3());
    if (dir.lengthSq() < 1e-6) dir.set(0, 0.2, 0.2);
    const parentScale = mesh.parent ? mesh.parent.getWorldScale(new THREE.Vector3()).x || 1 : 1;
    mesh.userData.explodeOffset = dir.normalize().multiplyScalar(0.9 / parentScale);
    // Each structure gets its own material so highlighting one does not tint others.
    if (owner.userData.structureId) {
      mesh.material = Array.isArray(mesh.material) ? mesh.material.map((m) => m.clone()) : mesh.material.clone();
    }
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
  indexLoadedSceneMeshes(gltf.scene, [], scene.structureMeshes);
  return scene.structureMeshes.size - before;
}

/**
 * مولّد نموذج هيكلي معياري منفصل الأجزاء (يُستخدم فقط عندما لا يكون ملف GLB الحقيقي مرفوعاً بعد)
 * يضمن بقاء كل تركيب تشريحي مستقلاً وقابلاً للتحديد والقص والعزل بدلاً من كتلة واحدة.
 */
function buildModularStructuredProxy(bundle: AnatomyAssetBundle): {
  root: THREE.Group;
  structureMeshes: Map<string, THREE.Mesh[]>;
} {
  const root = new THREE.Group();
  root.name = `proxy_${bundle.id}`;

  const matchingStructures = ANATOMICAL_STRUCTURES.filter(
    (s) => s.audience === bundle.audience && s.region === bundle.region
  );

  const layerColorMap = new Map(ANATOMICAL_LAYERS.map((l) => [l.id, l.defaultColorHex]));
  const structureMeshes = new Map<string, THREE.Mesh[]>();

  const makeMat = (hex: string, opacity = 1) =>
    new THREE.MeshPhysicalMaterial({
      color: new THREE.Color(hex),
      roughness: 0.42,
      metalness: 0.08,
      clearcoat: 0.25,
      transparent: opacity < 1,
      opacity,
      side: THREE.DoubleSide,
    });

  matchingStructures.forEach((meta, idx) => {
    let geom: THREE.BufferGeometry;
    const pos = new THREE.Vector3(0, 0, 0);
    let colorHex = layerColorMap.get(meta.layer) || '#94a3b8';

    switch (meta.id) {
      case 'thoracic_cage': {
        geom = new THREE.CylinderGeometry(1.45, 1.35, 2.2, 24, 1, true);
        colorHex = '#e2e8f0';
        break;
      }
      case 'pectoralis_major': {
        geom = new THREE.BoxGeometry(2.1, 1.15, 0.22);
        pos.set(0, 0.3, 1.32);
        colorHex = '#b91c1c';
        break;
      }
      case 'heart_myocardium':
      case 'pediatric_heart': {
        geom = new THREE.SphereGeometry(meta.audience === 'pediatric' ? 0.55 : 0.72, 32, 24);
        geom.scale(0.92, 1.15, 0.85);
        pos.set(0.18, -0.1, 0.15);
        colorHex = '#be123c';
        break;
      }
      case 'ascending_aorta': {
        const curve = new THREE.CatmullRomCurve3([
          new THREE.Vector3(0.12, 0.45, 0.1),
          new THREE.Vector3(0.22, 1.15, 0.05),
          new THREE.Vector3(-0.18, 1.32, -0.15),
          new THREE.Vector3(-0.35, 0.4, -0.35),
        ]);
        geom = new THREE.TubeGeometry(curve, 32, 0.14, 16, false);
        colorHex = '#dc2626';
        break;
      }
      case 'lca_main': {
        const curve = new THREE.CatmullRomCurve3([
          new THREE.Vector3(0.24, 0.5, 0.25),
          new THREE.Vector3(0.45, 0.42, 0.55),
        ]);
        geom = new THREE.TubeGeometry(curve, 16, 0.045, 12, false);
        colorHex = '#ef4444';
        break;
      }
      case 'lad_artery': {
        const curve = new THREE.CatmullRomCurve3([
          new THREE.Vector3(0.45, 0.42, 0.55),
          new THREE.Vector3(0.42, 0.05, 0.78),
          new THREE.Vector3(0.32, -0.52, 0.68),
          new THREE.Vector3(0.22, -0.82, 0.45),
        ]);
        geom = new THREE.TubeGeometry(curve, 24, 0.036, 12, false);
        colorHex = '#f43f5e';
        break;
      }
      case 'lcx_artery': {
        const curve = new THREE.CatmullRomCurve3([
          new THREE.Vector3(0.45, 0.42, 0.55),
          new THREE.Vector3(0.8, 0.25, 0.35),
          new THREE.Vector3(0.86, -0.1, -0.1),
        ]);
        geom = new THREE.TubeGeometry(curve, 20, 0.034, 12, false);
        colorHex = '#fb7185';
        break;
      }
      case 'rca_artery': {
        const curve = new THREE.CatmullRomCurve3([
          new THREE.Vector3(0.05, 0.48, 0.28),
          new THREE.Vector3(-0.38, 0.25, 0.52),
          new THREE.Vector3(-0.52, -0.32, 0.32),
          new THREE.Vector3(-0.22, -0.68, -0.12),
        ]);
        geom = new THREE.TubeGeometry(curve, 24, 0.038, 12, false);
        colorHex = '#dc2626';
        break;
      }
      case 'left_common_carotid': {
        const curve = new THREE.CatmullRomCurve3([
          new THREE.Vector3(-0.02, 1.3, -0.08),
          new THREE.Vector3(0.08, 2.25, -0.05),
        ]);
        geom = new THREE.TubeGeometry(curve, 16, 0.055, 12, false);
        colorHex = '#e11d48';
        break;
      }
      case 'vagus_nerve': {
        const curve = new THREE.CatmullRomCurve3([
          new THREE.Vector3(0.22, 2.25, -0.08),
          new THREE.Vector3(0.18, 1.25, 0.02),
          new THREE.Vector3(0.1, 0.2, -0.22),
          new THREE.Vector3(0.04, -0.9, -0.25),
        ]);
        geom = new THREE.TubeGeometry(curve, 28, 0.028, 10, false);
        colorHex = '#facc15';
        break;
      }
      case 'lumbosacral_plexus': {
        geom = new THREE.TorusKnotGeometry(0.28, 0.05, 48, 8, 2, 3);
        pos.set(0, 1.35, -0.1);
        colorHex = '#eab308';
        break;
      }
      case 'sciatic_nerve': {
        const curve = new THREE.CatmullRomCurve3([
          new THREE.Vector3(0, 1.25, -0.1),
          new THREE.Vector3(0.15, 0.55, -0.18),
          new THREE.Vector3(0.18, -0.4, -0.15),
        ]);
        geom = new THREE.TubeGeometry(curve, 28, 0.06, 12, false);
        colorHex = '#facc15';
        break;
      }
      case 'tibial_nerve': {
        const curve = new THREE.CatmullRomCurve3([
          new THREE.Vector3(0.18, -0.4, -0.15),
          new THREE.Vector3(0.08, -1.55, -0.12),
        ]);
        geom = new THREE.TubeGeometry(curve, 20, 0.04, 10, false);
        colorHex = '#fde047';
        break;
      }
      case 'common_fibular_nerve': {
        const curve = new THREE.CatmullRomCurve3([
          new THREE.Vector3(0.18, -0.4, -0.15),
          new THREE.Vector3(0.46, -0.95, 0.05),
          new THREE.Vector3(0.48, -1.52, 0.14),
        ]);
        geom = new THREE.TubeGeometry(curve, 20, 0.036, 10, false);
        colorHex = '#fef08a';
        break;
      }
      case 'pediatric_trachea_bronchi': {
        const curve = new THREE.CatmullRomCurve3([
          new THREE.Vector3(0, 1.45, -0.15),
          new THREE.Vector3(0, 0.35, -0.15),
        ]);
        geom = new THREE.TubeGeometry(curve, 16, 0.11, 16, false);
        colorHex = '#38bdf8';
        break;
      }
      default: {
        geom = new THREE.CapsuleGeometry(0.22, 0.55, 8, 16);
        pos.set((idx - 1) * 0.5, 0, 0);
      }
    }

    const initialOpacity = meta.id === 'thoracic_cage' ? 0.35 : 1;
    const mesh = new THREE.Mesh(geom, makeMat(colorHex, initialOpacity));
    mesh.name = meta.meshName;
    mesh.position.copy(pos);
    mesh.userData = {
      structureId: meta.id,
      layer: meta.layer,
      originalPosition: pos.clone(),
      baseColorHex: colorHex,
      baseOpacity: initialOpacity,
    };

    root.add(mesh);
    structureMeshes.set(meta.id, [mesh]);
  });

  return { root, structureMeshes };
}

/**
 * تحميل حزمة تشريحية بشكل كسول مع فك ضغط Draco والرجوع الآمن للنموذج الهيكلي إن لم يتوفر ملف GLB
 */
export async function loadAnatomyBundle(
  bundle: AnatomyAssetBundle,
  signal?: AbortSignal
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

  try {
    const buffer = await fetchModelBufferWithCache(bundle.filePath, signal);
    if (buffer && !signal?.aborted) {
      const loader = getLoader();
      const gltf = await new Promise<GLTF>((resolve, reject) => {
        loader.parse(buffer, '', resolve, reject);
      });

      const root = new THREE.Group();
      root.name = bundle.id;
      root.add(gltf.scene);

      // توحيد الحجم والتموضع حول المركز
      const box = new THREE.Box3().setFromObject(root);
      const center = box.getCenter(new THREE.Vector3());
      const size = box.getSize(new THREE.Vector3());
      const maxDim = Math.max(size.x, size.y, size.z) || 1;
      const scale = SCENE_SIZE / maxDim;
      gltf.scene.position.sub(center);
      root.scale.setScalar(scale);

      const relevantStructures = ANATOMICAL_STRUCTURES.filter(
        (s) => s.audience === bundle.audience
      );
      const structureMeshes = indexLoadedSceneMeshes(root, relevantStructures);

      return {
        assetId: bundle.id,
        root,
        structureMeshes,
        isStructuredProxy: false,
        loadTimeMs: Math.round(performance.now() - start),
      };
    }
  } catch (err) {
    if (signal?.aborted) {
      throw err;
    }
    console.warn(`[LOGOS Anatomy] Falling back to modular proxy for ${bundle.id}:`, err);
  }

  const proxy = buildModularStructuredProxy(bundle);
  return {
    assetId: bundle.id,
    root: proxy.root,
    structureMeshes: proxy.structureMeshes,
    isStructuredProxy: true,
    loadTimeMs: Math.round(performance.now() - start),
  };
}
