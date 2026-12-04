import * as THREE from 'three';
import { GLTFLoader, type GLTF } from 'three/addons/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/addons/loaders/DRACOLoader.js';

let sharedGltfLoader: GLTFLoader | null = null;
const modelCache = new Map<string, Promise<GLTF>>();

function getLoader(): GLTFLoader {
  if (sharedGltfLoader) return sharedGltfLoader;

  const dracoLoader = new DRACOLoader();
  // Serves from /public/draco/ so it works 100% offline on the clinic LAN
  dracoLoader.setDecoderPath('/draco/');
  dracoLoader.preload();

  const gltfLoader = new GLTFLoader();
  gltfLoader.setDRACOLoader(dracoLoader);

  sharedGltfLoader = gltfLoader;
  return sharedGltfLoader;
}

/**
 * Loads and caches a high-res .glb anatomical model.
 * Clones the scene on return so mutations (hiding layers / highlighting) stay isolated.
 */
export async function loadAnatomyModel(
  url: string,
  onProgress?: (percent: number) => void
): Promise<THREE.Group> {
  let cachedPromise = modelCache.get(url);

  if (!cachedPromise) {
    const loader = getLoader();
    cachedPromise = new Promise<GLTF>((resolve, reject) => {
      loader.load(
        url,
        (gltf) => resolve(gltf),
        (event) => {
          if (onProgress && event.lengthComputable) {
            onProgress(Math.round((event.loaded / event.total) * 100));
          }
        },
        (error) => {
          modelCache.delete(url); // Allow retry on failure
          reject(error);
        }
      );
    });
    modelCache.set(url, cachedPromise);
  }

  const gltf = await cachedPromise;
  const clone = gltf.scene.clone(true);

  // Clone materials individually so highlighting one structure doesn't tint siblings
  clone.traverse((child) => {
    if (child instanceof THREE.Mesh) {
      child.castShadow = true;
      child.receiveShadow = true;
      if (Array.isArray(child.material)) {
        child.material = child.material.map((m) => m.clone());
      } else if (child.material) {
        child.material = child.material.clone();
      }
    }
  });

  return clone;
}

/** Properly releases GPU buffers & textures when unmounting or changing systems */
export function disposeObject3D(root: THREE.Object3D): void {
  root.traverse((child) => {
    if (child instanceof THREE.Mesh) {
      child.geometry?.dispose();
      const materials = Array.isArray(child.material)
        ? child.material
        : [child.material];
      materials.forEach((mat) => {
        if (!mat) return;
        for (const value of Object.values(mat)) {
          if (value instanceof THREE.Texture) value.dispose();
        }
        mat.dispose();
      });
    }
  });
}
