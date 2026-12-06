// src/lib/anatomy/anatomyCache.ts
import * as THREE from 'three';
import { GLTFLoader, type GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/examples/jsm/loaders/DRACOLoader.js';

export type AnatomyLodLevel = 'high' | 'medium' | 'low';

export interface CachedAssetDescriptor {
  assetId: string;
  systemId: string;
  url: string;
  lod: AnatomyLodLevel;
  version: string;
  licenseId: string;
  attribution: string;
}

interface StoredBlobRecord {
  key: string;
  version: string;
  buffer: ArrayBuffer;
  savedAt: number;
  byteLength: number;
}

const DB_NAME = 'logos-anatomy-cache-v1';
const STORE_NAME = 'glb_assets';
const MAX_GPU_SYSTEMS_MOBILE = 4;
const MAX_GPU_SYSTEMS_DESKTOP = 10;

function openCacheDb(): Promise<IDBDatabase | null> {
  if (typeof window === 'undefined' || !('indexedDB' in window)) {
    return Promise.resolve(null);
  }
  return new Promise((resolve) => {
    const req = window.indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME, { keyPath: 'key' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => resolve(null);
  });
}

async function readFromIdb(key: string, version: string): Promise<ArrayBuffer | null> {
  const db = await openCacheDb();
  if (!db) return null;
  return new Promise((resolve) => {
    const tx = db.transaction(STORE_NAME, 'readonly');
    const req = tx.objectStore(STORE_NAME).get(key);
    req.onsuccess = () => {
      const record = req.result as StoredBlobRecord | undefined;
      resolve(record && record.version === version ? record.buffer : null);
    };
    req.onerror = () => resolve(null);
  });
}

async function writeToIdb(record: StoredBlobRecord): Promise<void> {
  const db = await openCacheDb();
  if (!db) return;
  await new Promise<void>((resolve) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    tx.objectStore(STORE_NAME).put(record);
    tx.oncomplete = () => resolve();
    tx.onerror = () => resolve();
  });
}

export function detectOptimalLod(): AnatomyLodLevel {
  if (typeof window === 'undefined') return 'medium';
  const nav = navigator as Navigator & { deviceMemory?: number };
  const isMobile = /Android|iPhone|iPad|iPod/i.test(navigator.userAgent);
  const lowMem = typeof nav.deviceMemory === 'number' && nav.deviceMemory <= 4;
  if (isMobile && lowMem) return 'low';
  if (isMobile || lowMem) return 'medium';
  return 'high';
}

export function disposeObject3DDeep(root: THREE.Object3D): void {
  root.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (mesh.geometry) {
      mesh.geometry.dispose();
    }
    if (mesh.material) {
      const materials = Array.isArray(mesh.material)
        ? mesh.material
        : [mesh.material];
      for (const mat of materials) {
        const std = mat as THREE.MeshStandardMaterial;
        std.map?.dispose();
        std.normalMap?.dispose();
        std.roughnessMap?.dispose();
        std.metalnessMap?.dispose();
        std.aoMap?.dispose();
        std.emissiveMap?.dispose();
        mat.dispose();
      }
    }
  });
}

export class AnatomyAssetMemoryManager {
  private readonly gltfLoader: GLTFLoader;
  private readonly dracoLoader: DRACOLoader;
  private readonly loadedGroups = new Map<
    string,
    { group: THREE.Group; lastUsed: number; descriptor: CachedAssetDescriptor }
  >();
  private readonly inflight = new Map<string, Promise<THREE.Group>>();
  private readonly maxLoadedSystems: number;

  constructor(dracoPath = '/draco/') {
    this.dracoLoader = new DRACOLoader();
    this.dracoLoader.setDecoderPath(dracoPath);
    this.dracoLoader.setDecoderConfig({ type: 'wasm' });

    this.gltfLoader = new GLTFLoader();
    this.gltfLoader.setDRACOLoader(this.dracoLoader);

    const isMobile =
      typeof navigator !== 'undefined' &&
      /Android|iPhone|iPad|iPod/i.test(navigator.userAgent);
    this.maxLoadedSystems = isMobile
      ? MAX_GPU_SYSTEMS_MOBILE
      : MAX_GPU_SYSTEMS_DESKTOP;
  }

  private cacheKey(desc: CachedAssetDescriptor): string {
    return `${desc.assetId}::${desc.lod}`;
  }

  async loadSystem(
    desc: CachedAssetDescriptor,
    signal?: AbortSignal
  ): Promise<THREE.Group> {
    const key = this.cacheKey(desc);
    const existing = this.loadedGroups.get(key);
    if (existing) {
      existing.lastUsed = Date.now();
      return existing.group;
    }

    const pending = this.inflight.get(key);
    if (pending) return pending;

    const task = (async () => {
      let buffer = await readFromIdb(key, desc.version);
      if (!buffer) {
        const res = await fetch(desc.url, { signal });
        if (!res.ok) {
          throw new Error(`Failed to fetch anatomy asset (${desc.assetId}): HTTP ${res.status}`);
        }
        buffer = await res.arrayBuffer();
        void writeToIdb({
          key,
          version: desc.version,
          buffer: buffer.slice(0),
          savedAt: Date.now(),
          byteLength: buffer.byteLength,
        });
      }

      const gltf = await new Promise<GLTF>((resolve, reject) => {
        this.gltfLoader.parse(buffer!, '', resolve, reject);
      });

      const group = gltf.scene;
      group.name = desc.assetId;
      group.userData = {
        ...group.userData,
        assetId: desc.assetId,
        systemId: desc.systemId,
        lod: desc.lod,
        licenseId: desc.licenseId,
        attribution: desc.attribution,
        version: desc.version,
      };

      // Tag individual meshes so no structure is merged into an unselectable blob
      group.traverse((child) => {
        if ((child as THREE.Mesh).isMesh) {
          child.userData.systemId = desc.systemId;
          child.userData.selectable = true;
          if (!child.userData.originalPosition) {
            child.userData.originalPosition = child.position.clone();
          }
        }
      });

      this.evictIfNeeded();
      this.loadedGroups.set(key, {
        group,
        lastUsed: Date.now(),
        descriptor: desc,
      });
      return group;
    })();

    this.inflight.set(key, task);
    try {
      return await task;
    } finally {
      this.inflight.delete(key);
    }
  }

  private evictIfNeeded(): void {
    while (this.loadedGroups.size >= this.maxLoadedSystems) {
      let oldestKey: string | null = null;
      let oldestTime = Infinity;
      for (const [k, entry] of this.loadedGroups.entries()) {
        if (entry.lastUsed < oldestTime) {
          oldestTime = entry.lastUsed;
          oldestKey = k;
        }
      }
      if (!oldestKey) break;
      const victim = this.loadedGroups.get(oldestKey);
      if (victim) {
        victim.group.removeFromParent();
        disposeObject3DDeep(victim.group);
      }
      this.loadedGroups.delete(oldestKey);
    }
  }

  unloadSystem(assetId: string, lod?: AnatomyLodLevel): void {
    for (const [key, entry] of this.loadedGroups.entries()) {
      if (
        entry.descriptor.assetId === assetId &&
        (!lod || entry.descriptor.lod === lod)
      ) {
        entry.group.removeFromParent();
        disposeObject3DDeep(entry.group);
        this.loadedGroups.delete(key);
      }
    }
  }

  disposeAll(): void {
    for (const entry of this.loadedGroups.values()) {
      entry.group.removeFromParent();
      disposeObject3DDeep(entry.group);
    }
    this.loadedGroups.clear();
    this.dracoLoader.dispose();
  }
}
