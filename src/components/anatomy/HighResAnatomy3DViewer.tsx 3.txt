'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/examples/jsm/loaders/DRACOLoader.js';
import {
  AlertCircle,
  Box,
  FolderOpen,
  Grid3X3,
  Info,
  Loader2,
  Maximize2,
  Minimize2,
  PanelLeftClose,
  PanelLeftOpen,
  RefreshCw,
  RotateCcw,
  Search,
  X,
} from 'lucide-react';

export interface AnatomyModel {
  id: string;
  name: string;
  fileName: string;
  path: string;
  category: string;
  sizeBytes: number | null;
  url: string;
}

interface StorageListItem {
  id: string | null;
  name: string;
  metadata?: {
    size?: number;
    mimetype?: string;
  } | null;
}

interface HighResAnatomy3DViewerProps {
  /** Optional filename, path, or title to select initially (e.g. "heart" or "cardiology/heart.glb") */
  initialModel?: string;
  /** Optional override for the Supabase Storage bucket name (defaults to NEXT_PUBLIC_ANATOMY_BUCKET or "anatomy") */
  bucketName?: string;
  className?: string;
}

const SUPABASE_URL = (process.env.NEXT_PUBLIC_SUPABASE_URL || '').replace(/\/+$/, '');
const SUPABASE_KEY =
  process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ||
  process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_DEFAULT_KEY ||
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ||
  '';
const DEFAULT_BUCKET = process.env.NEXT_PUBLIC_ANATOMY_BUCKET || 'anatomy';

const MODEL_EXTENSION_REGEX = /\.(glb|gltf)$/i;
const ACRONYMS = new Set(['gi', 'cns', 'pns', 'ent', 'tmj', 'acl', 'mcl', 'pcl', 'lcl', '3d', 'ct', 'mri']);

function formatLabel(raw: string): string {
  const withoutExt = raw.replace(MODEL_EXTENSION_REGEX, '');
  return withoutExt
    .replace(/[-_]+/g, ' ')
    .replace(/([a-z])([A-Z])/g, '$1 $2')
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .map((word) => {
      const lower = word.toLowerCase();
      if (ACRONYMS.has(lower)) return word.toUpperCase();
      return lower.charAt(0).toUpperCase() + lower.slice(1);
    })
    .join(' ');
}

function formatFileSize(bytes: number | null): string | null {
  if (!bytes || bytes <= 0) return null;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function buildPublicModelUrl(bucket: string, path: string): string {
  const encodedPath = path
    .split('/')
    .map((segment) => encodeURIComponent(segment))
    .join('/');
  return `${SUPABASE_URL}/storage/v1/object/public/${encodeURIComponent(bucket)}/${encodedPath}`;
}

async function fetchAllBucketModels(
  bucket: string,
  signal?: AbortSignal
): Promise<AnatomyModel[]> {
  if (!SUPABASE_URL) {
    throw new Error('Missing NEXT_PUBLIC_SUPABASE_URL environment variable.');
  }
  if (!SUPABASE_KEY) {
    throw new Error(
      'Missing NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY or NEXT_PUBLIC_SUPABASE_ANON_KEY environment variable.'
    );
  }

  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    apikey: SUPABASE_KEY,
  };

  // Legacy anon keys are JWTs (start with "eyJ"); new sb_publishable_ keys only use the apikey header.
  if (SUPABASE_KEY.startsWith('eyJ')) {
    headers.Authorization = `Bearer ${SUPABASE_KEY}`;
  }

  const results: AnatomyModel[] = [];

  async function scanPrefix(prefix: string): Promise<void> {
    const limit = 100;
    let offset = 0;

    while (true) {
      const response = await fetch(
        `${SUPABASE_URL}/storage/v1/object/list/${encodeURIComponent(bucket)}`,
        {
          method: 'POST',
          headers,
          signal,
          body: JSON.stringify({
            prefix,
            limit,
            offset,
            sortBy: { column: 'name', order: 'asc' },
          }),
        }
      );

      if (!response.ok) {
        const errorText = await response.text().catch(() => '');
        throw new Error(
          `Supabase Storage list failed (${response.status}): ${errorText || response.statusText}`
        );
      }

      const items: StorageListItem[] = await response.json();
      if (!Array.isArray(items) || items.length === 0) break;

      for (const item of items) {
        if (!item?.name || item.name === '.emptyFolderPlaceholder') continue;

        const fullPath = prefix ? `${prefix}/${item.name}` : item.name;

        // Supabase Storage returns id === null for folders
        if (item.id === null) {
          await scanPrefix(fullPath);
          continue;
        }

        if (MODEL_EXTENSION_REGEX.test(item.name)) {
          const topFolder = fullPath.includes('/') ? fullPath.split('/')[0] : '';
          results.push({
            id: fullPath,
            name: formatLabel(item.name),
            fileName: item.name,
            path: fullPath,
            category: topFolder ? formatLabel(topFolder) : 'General',
            sizeBytes: typeof item.metadata?.size === 'number' ? item.metadata.size : null,
            url: buildPublicModelUrl(bucket, fullPath),
          });
        }
      }

      if (items.length < limit) break;
      offset += limit;
    }
  }

  await scanPrefix('');

  return results.sort((a, b) => {
    const catCompare = a.category.localeCompare(b.category);
    return catCompare !== 0 ? catCompare : a.name.localeCompare(b.name);
  });
}

function disposeObject(object: THREE.Object3D) {
  object.traverse((child) => {
    if ((child as THREE.Mesh).isMesh) {
      const mesh = child as THREE.Mesh;
      mesh.geometry?.dispose();
      const materials = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
      materials.forEach((mat) => {
        if (!mat) return;
        Object.values(mat).forEach((val) => {
          if (val && typeof val === 'object' && 'isTexture' in val) {
            (val as THREE.Texture).dispose();
          }
        });
        mat.dispose();
      });
    }
  });
}

export default function HighResAnatomy3DViewer({
  initialModel,
  bucketName = DEFAULT_BUCKET,
  className = '',
}: HighResAnatomy3DViewerProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const canvasHostRef = useRef<HTMLDivElement | null>(null);

  const sceneRef = useRef<THREE.Scene | null>(null);
  const cameraRef = useRef<THREE.PerspectiveCamera | null>(null);
  const rendererRef = useRef<THREE.WebGLRenderer | null>(null);
  const controlsRef = useRef<OrbitControls | null>(null);
  const currentModelRef = useRef<THREE.Object3D | null>(null);
  const highlightedMeshRef = useRef<THREE.Mesh | null>(null);
  const dracoLoaderRef = useRef<DRACOLoader | null>(null);
  const loadRequestIdRef = useRef(0);
  const wireframeRef = useRef(false);
  const pointerDownPosRef = useRef<{ x: number; y: number } | null>(null);

  const [models, setModels] = useState<AnatomyModel[]>([]);
  const [isCatalogLoading, setIsCatalogLoading] = useState(true);
  const [catalogError, setCatalogError] = useState<string | null>(null);

  const [selectedModel, setSelectedModel] = useState<AnatomyModel | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<string>('All');
  const [sidebarOpen, setSidebarOpen] = useState(true);

  const [isLoadingModel, setIsLoadingModel] = useState(false);
  const [loadProgress, setLoadProgress] = useState<number>(0);
  const [modelError, setModelError] = useState<string | null>(null);
  const [selectedPartName, setSelectedPartName] = useState<string | null>(null);

  const [wireframe, setWireframe] = useState(false);
  const [autoRotate, setAutoRotate] = useState(true);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [reloadNonce, setReloadNonce] = useState(0);

  useEffect(() => {
    wireframeRef.current = wireframe;
  }, [wireframe]);

  // Fetch all models dynamically from Supabase Storage
  const loadCatalog = useCallback(
    async (signal?: AbortSignal) => {
      setIsCatalogLoading(true);
      setCatalogError(null);

      try {
        const fetchedModels = await fetchAllBucketModels(bucketName, signal);
        setModels(fetchedModels);

        if (fetchedModels.length === 0) {
          setSelectedModel(null);
          return;
        }

        setSelectedModel((prev) => {
          if (prev && fetchedModels.some((m) => m.id === prev.id)) {
            return prev;
          }

          if (initialModel) {
            const target = initialModel.trim().toLowerCase();
            const matched = fetchedModels.find((m) => {
              const baseFile = m.fileName.replace(MODEL_EXTENSION_REGEX, '').toLowerCase();
              return (
                m.id.toLowerCase() === target ||
                m.fileName.toLowerCase() === target ||
                baseFile === target ||
                m.name.toLowerCase() === target
              );
            });
            if (matched) return matched;
          }

          return fetchedModels[0];
        });
      } catch (err) {
        if ((err as Error)?.name === 'AbortError') return;
        console.error('Failed to list Supabase anatomy models:', err);
        setCatalogError(
          err instanceof Error ? err.message : 'Unable to load 3D model list from Supabase.'
        );
      } finally {
        if (!signal?.aborted) {
          setIsCatalogLoading(false);
        }
      }
    },
    [bucketName, initialModel]
  );

  useEffect(() => {
    const controller = new AbortController();
    loadCatalog(controller.signal);
    return () => controller.abort();
  }, [loadCatalog]);

  const categories = useMemo(() => {
    const unique = Array.from(new Set(models.map((m) => m.category)));
    return unique.length > 1 ? ['All', ...unique] : [];
  }, [models]);

  const filteredModels = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();
    return models.filter((model) => {
      const matchesCategory =
        selectedCategory === 'All' || model.category === selectedCategory;
      const matchesQuery =
        !query ||
        model.name.toLowerCase().includes(query) ||
        model.category.toLowerCase().includes(query) ||
        model.fileName.toLowerCase().includes(query);
      return matchesCategory && matchesQuery;
    });
  }, [models, searchQuery, selectedCategory]);

  const clearMeshHighlight = useCallback(() => {
    const prevMesh = highlightedMeshRef.current;
    if (prevMesh) {
      const mats = Array.isArray(prevMesh.material) ? prevMesh.material : [prevMesh.material];
      mats.forEach((mat) => {
        if (mat && 'emissive' in mat && mat.userData?.__origEmissiveHex !== undefined) {
          (mat as THREE.MeshStandardMaterial).emissive.setHex(mat.userData.__origEmissiveHex);
        }
      });
      highlightedMeshRef.current = null;
    }
    setSelectedPartName(null);
  }, []);

  const fitCameraToObject = useCallback((object: THREE.Object3D) => {
    const camera = cameraRef.current;
    const controls = controlsRef.current;
    if (!camera || !controls) return;

    const box = new THREE.Box3().setFromObject(object);
    if (box.isEmpty()) return;

    const size = box.getSize(new THREE.Vector3());
    const center = box.getCenter(new THREE.Vector3());

    // Center the model at the origin and normalize scale
    object.position.sub(center);
    const maxDim = Math.max(size.x, size.y, size.z);
    if (maxDim > 0) {
      const scale = 2.5 / maxDim;
      object.scale.multiplyScalar(scale);
    }

    camera.position.set(0, 0.4, 3.6);
    controls.target.set(0, 0, 0);
    controls.update();
  }, []);

  // Initialize Three.js scene once
  useEffect(() => {
    const host = canvasHostRef.current;
    if (!host) return;

    const width = host.clientWidth || 800;
    const height = host.clientHeight || 600;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color('#0b1120');
    sceneRef.current = scene;

    const camera = new THREE.PerspectiveCamera(45, width / height, 0.05, 100);
    camera.position.set(0, 0.4, 3.6);
    cameraRef.current = camera;

    const renderer = new THREE.WebGLRenderer({
      antialias: true,
      powerPreference: 'high-performance',
    });
    renderer.setSize(width, height);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.1;
    host.appendChild(renderer.domElement);
    rendererRef.current = renderer;

    // Studio medical lighting rig
    const ambientLight = new THREE.AmbientLight(0xffffff, 0.9);
    scene.add(ambientLight);

    const hemiLight = new THREE.HemisphereLight(0xe2e8f0, 0x1e293b, 0.7);
    scene.add(hemiLight);

    const keyLight = new THREE.DirectionalLight(0xffffff, 1.4);
    keyLight.position.set(4, 6, 5);
    scene.add(keyLight);

    const fillLight = new THREE.DirectionalLight(0x93c5fd, 0.65);
    fillLight.position.set(-5, 2, -4);
    scene.add(fillLight);

    const rimLight = new THREE.DirectionalLight(0xf8fafc, 0.5);
    rimLight.position.set(0, -4, -5);
    scene.add(rimLight);

    // Controls
    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.06;
    controls.minDistance = 0.8;
    controls.maxDistance = 12;
    controls.autoRotate = true;
    controls.autoRotateSpeed = 1.0;
    controlsRef.current = controls;

    // DRACO decoder for compressed medical GLB models
    const dracoLoader = new DRACOLoader();
    dracoLoader.setDecoderPath('https://www.gstatic.com/draco/versioned/decoders/1.5.7/');
    dracoLoaderRef.current = dracoLoader;

    // Click-to-inspect sub-mesh parts
    const raycaster = new THREE.Raycaster();
    const pointer = new THREE.Vector2();

    const handlePointerDown = (e: PointerEvent) => {
      pointerDownPosRef.current = { x: e.clientX, y: e.clientY };
    };

    const handlePointerUp = (e: PointerEvent) => {
      const start = pointerDownPosRef.current;
      pointerDownPosRef.current = null;
      if (!start || !currentModelRef.current) return;

      const moved = Math.hypot(e.clientX - start.x, e.clientY - start.y);
      if (moved > 5) return; // User dragged to orbit, not clicked

      const rect = renderer.domElement.getBoundingClientRect();
      pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;

      raycaster.setFromCamera(pointer, camera);
      const hits = raycaster.intersectObject(currentModelRef.current, true);

      clearMeshHighlight();

      const firstMeshHit = hits.find((hit) => (hit.object as THREE.Mesh).isMesh);
      if (!firstMeshHit) return;

      const mesh = firstMeshHit.object as THREE.Mesh;
      const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
      mats.forEach((mat) => {
        if (mat && 'emissive' in mat) {
          const stdMat = mat as THREE.MeshStandardMaterial;
          if (stdMat.userData.__origEmissiveHex === undefined) {
            stdMat.userData.__origEmissiveHex = stdMat.emissive.getHex();
          }
          stdMat.emissive.setHex(0x0284c7);
        }
      });

      highlightedMeshRef.current = mesh;
      const partLabel = mesh.name ? formatLabel(mesh.name) : 'Anatomical Structure';
      setSelectedPartName(partLabel);
    };

    renderer.domElement.addEventListener('pointerdown', handlePointerDown);
    renderer.domElement.addEventListener('pointerup', handlePointerUp);

    // Resize handling
    const resizeObserver = new ResizeObserver((entries) => {
      for (const entry of entries) {
        const { width: newW, height: newH } = entry.contentRect;
        if (newW === 0 || newH === 0) continue;
        camera.aspect = newW / newH;
        camera.updateProjectionMatrix();
        renderer.setSize(newW, newH);
      }
    });
    resizeObserver.observe(host);

    // Animation loop
    let animId = 0;
    const animate = () => {
      animId = requestAnimationFrame(animate);
      controls.update();
      renderer.render(scene, camera);
    };
    animate();

    return () => {
      cancelAnimationFrame(animId);
      resizeObserver.disconnect();
      renderer.domElement.removeEventListener('pointerdown', handlePointerDown);
      renderer.domElement.removeEventListener('pointerup', handlePointerUp);

      if (currentModelRef.current) {
        scene.remove(currentModelRef.current);
        disposeObject(currentModelRef.current);
        currentModelRef.current = null;
      }

      highlightedMeshRef.current = null;
      dracoLoader.dispose();
      controls.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === host) {
        host.removeChild(renderer.domElement);
      }
    };
  }, [clearMeshHighlight]);

  // Load selected GLB/GLTF model from Supabase Storage
  useEffect(() => {
    const scene = sceneRef.current;
    if (!scene || !selectedModel) return;

    const requestId = ++loadRequestIdRef.current;
    clearMeshHighlight();

    if (currentModelRef.current) {
      scene.remove(currentModelRef.current);
      disposeObject(currentModelRef.current);
      currentModelRef.current = null;
    }

    setIsLoadingModel(true);
    setLoadProgress(0);
    setModelError(null);

    const loader = new GLTFLoader();
    loader.setCrossOrigin('anonymous');
    if (dracoLoaderRef.current) {
      loader.setDRACOLoader(dracoLoaderRef.current);
    }

    loader.load(
      selectedModel.url,
      (gltf) => {
        if (requestId !== loadRequestIdRef.current) {
          disposeObject(gltf.scene);
          return;
        }

        const root = gltf.scene;
        // Clone materials per mesh so click-highlighting one part never highlights sibling meshes
        root.traverse((child) => {
          if ((child as THREE.Mesh).isMesh) {
            const mesh = child as THREE.Mesh;
            if (Array.isArray(mesh.material)) {
              mesh.material = mesh.material.map((m) => m.clone());
            } else if (mesh.material) {
              mesh.material = mesh.material.clone();
            }

            const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
            mats.forEach((mat) => {
              if (mat && 'wireframe' in mat) {
                (mat as THREE.MeshStandardMaterial).wireframe = wireframeRef.current;
              }
            });
          }
        });

        fitCameraToObject(root);
        scene.add(root);
        currentModelRef.current = root;
        setIsLoadingModel(false);
        setLoadProgress(100);
      },
      (progressEvent) => {
        if (requestId !== loadRequestIdRef.current) return;
        if (progressEvent.lengthComputable && progressEvent.total > 0) {
          setLoadProgress(Math.round((progressEvent.loaded / progressEvent.total) * 100));
        }
      },
      (err) => {
        if (requestId !== loadRequestIdRef.current) return;
        console.error('Failed to load 3D model from Supabase:', err);
        setIsLoadingModel(false);
        setModelError(
          `Could not load "${selectedModel.path}" from Supabase Storage bucket "${bucketName}". Make sure the bucket is Public.`
        );
      }
    );
  }, [selectedModel, bucketName, reloadNonce, fitCameraToObject, clearMeshHighlight]);

  // Toggle wireframe on active model
  useEffect(() => {
    const model = currentModelRef.current;
    if (!model) return;
    model.traverse((child) => {
      if ((child as THREE.Mesh).isMesh) {
        const mesh = child as THREE.Mesh;
        const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
        mats.forEach((mat) => {
          if (mat && 'wireframe' in mat) {
            (mat as THREE.MeshStandardMaterial).wireframe = wireframe;
          }
        });
      }
    });
  }, [wireframe]);

  // Toggle auto-rotate
  useEffect(() => {
    if (controlsRef.current) {
      controlsRef.current.autoRotate = autoRotate;
    }
  }, [autoRotate]);

  // Fullscreen sync
  useEffect(() => {
    const handleFsChange = () => {
      setIsFullscreen(Boolean(document.fullscreenElement));
    };
    document.addEventListener('fullscreenchange', handleFsChange);
    return () => document.removeEventListener('fullscreenchange', handleFsChange);
  }, []);

  const handleResetView = () => {
    if (cameraRef.current && controlsRef.current) {
      cameraRef.current.position.set(0, 0.4, 3.6);
      controlsRef.current.target.set(0, 0, 0);
      controlsRef.current.update();
    }
  };

  const handleToggleFullscreen = async () => {
    const el = containerRef.current;
    if (!el) return;
    try {
      if (!document.fullscreenElement) {
        await el.requestFullscreen();
      } else {
        await document.exitFullscreen();
      }
    } catch (err) {
      console.error('Fullscreen toggle failed:', err);
    }
  };

  return (
    <div
      ref={containerRef}
      className={`relative flex h-[640px] w-full overflow-hidden rounded-xl border border-slate-800 bg-slate-950 text-slate-100 shadow-xl ${className}`}
    >
      {/* Left Sidebar: Dynamic Supabase Model Catalog */}
      {sidebarOpen && (
        <aside className="z-20 flex w-72 shrink-0 flex-col border-r border-slate-800 bg-slate-900/95">
          {/* Header */}
          <div className="flex items-center justify-between border-b border-slate-800 px-3.5 py-3">
            <div className="flex items-center gap-2">
              <Box className="h-4 w-4 text-sky-400" />
              <span className="text-xs font-semibold uppercase tracking-wider text-slate-300">
                Anatomy Library
              </span>
              {!isCatalogLoading && (
                <span className="rounded-full bg-slate-800 px-2 py-0.5 text-[11px] font-medium text-sky-300">
                  {models.length}
                </span>
              )}
            </div>
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => loadCatalog()}
                title="Refresh models from Supabase"
                className="rounded-md p-1.5 text-slate-400 transition hover:bg-slate-800 hover:text-white"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${isCatalogLoading ? 'animate-spin' : ''}`} />
              </button>
              <button
                type="button"
                onClick={() => setSidebarOpen(false)}
                title="Collapse sidebar"
                className="rounded-md p-1.5 text-slate-400 transition hover:bg-slate-800 hover:text-white"
              >
                <PanelLeftClose className="h-4 w-4" />
              </button>
            </div>
          </div>

          {/* Search Bar */}
          <div className="border-b border-slate-800/80 p-2.5">
            <div className="relative">
              <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-500" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search models..."
                className="w-full rounded-lg border border-slate-700/80 bg-slate-950 py-1.5 pl-8 pr-7 text-xs text-slate-100 placeholder-slate-500 focus:border-sky-500 focus:outline-none"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-500 hover:text-slate-300"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
            </div>

            {/* Category / Folder Pills (shown automatically when bucket has subfolders) */}
            {categories.length > 0 && (
              <div className="mt-2 flex flex-wrap gap-1">
                {categories.map((cat) => (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setSelectedCategory(cat)}
                    className={`rounded-md px-2 py-0.5 text-[11px] font-medium transition ${
                      selectedCategory === cat
                        ? 'bg-sky-500/20 text-sky-300 ring-1 ring-sky-500/40'
                        : 'bg-slate-800/80 text-slate-400 hover:bg-slate-800 hover:text-slate-200'
                    }`}
                  >
                    {cat}
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Scrollable Model List */}
          <div className="flex-1 space-y-1 overflow-y-auto p-2">
            {isCatalogLoading ? (
              <div className="flex flex-col items-center justify-center gap-2 py-12 text-slate-400">
                <Loader2 className="h-5 w-5 animate-spin text-sky-400" />
                <span className="text-xs">Loading models from Supabase...</span>
              </div>
            ) : catalogError ? (
              <div className="rounded-lg border border-rose-500/30 bg-rose-950/30 p-3 text-xs text-rose-200">
                <p className="font-semibold text-rose-300">Could not list models</p>
                <p className="mt-1 text-rose-200/80">{catalogError}</p>
                <button
                  type="button"
                  onClick={() => loadCatalog()}
                  className="mt-2.5 rounded-md bg-rose-500/20 px-2.5 py-1 text-xs font-medium text-rose-200 hover:bg-rose-500/30"
                >
                  Retry
                </button>
              </div>
            ) : filteredModels.length === 0 ? (
              <div className="flex flex-col items-center justify-center px-3 py-10 text-center text-slate-400">
                <FolderOpen className="mb-2 h-6 w-6 text-slate-600" />
                <p className="text-xs font-medium text-slate-300">
                  {models.length === 0
                    ? `No .glb models returned from "${bucketName}"`
                    : 'No matching models'}
                </p>
                {models.length === 0 && (
                  <p className="mt-1 text-[11px] leading-relaxed text-slate-500">
                    Upload .glb/.gltf files to your Supabase &quot;{bucketName}&quot; bucket and
                    ensure a public SELECT policy is enabled under Storage → Policies.
                  </p>
                )}
              </div>
            ) : (
              filteredModels.map((model) => {
                const active = selectedModel?.id === model.id;
                const sizeLabel = formatFileSize(model.sizeBytes);
                return (
                  <button
                    key={model.id}
                    type="button"
                    onClick={() => setSelectedModel(model)}
                    className={`w-full rounded-lg px-3 py-2 text-left transition ${
                      active
                        ? 'bg-sky-500/20 text-sky-300 ring-1 ring-sky-500/40'
                        : 'text-slate-300 hover:bg-slate-800/80'
                    }`}
                  >
                    <div className="truncate text-sm font-medium">{model.name}</div>
                    <div className="mt-0.5 flex items-center justify-between text-[11px] text-slate-400">
                      <span className="truncate">{model.category}</span>
                      {sizeLabel && <span className="ml-2 shrink-0 text-slate-500">{sizeLabel}</span>}
                    </div>
                  </button>
                );
              })
            )}
          </div>
        </aside>
      )}

      {/* Main 3D Viewport */}
      <div className="relative flex-1">
        <div ref={canvasHostRef} className="h-full w-full cursor-grab active:cursor-grabbing" />

        {/* Top-Left Sidebar Toggle + Active Model Title */}
        <div className="absolute left-3 top-3 z-10 flex items-center gap-2">
          {!sidebarOpen && (
            <button
              type="button"
              onClick={() => setSidebarOpen(true)}
              title="Open anatomy library"
              className="flex items-center gap-1.5 rounded-lg border border-slate-700/80 bg-slate-900/90 px-2.5 py-1.5 text-xs font-medium text-slate-200 backdrop-blur transition hover:bg-slate-800"
            >
              <PanelLeftOpen className="h-4 w-4 text-sky-400" />
              Models ({models.length})
            </button>
          )}
          {selectedModel && (
            <div className="rounded-lg border border-slate-700/70 bg-slate-900/80 px-3 py-1.5 backdrop-blur">
              <div className="text-xs font-semibold text-slate-100">{selectedModel.name}</div>
              <div className="text-[10px] text-slate-400">{selectedModel.category}</div>
            </div>
          )}
        </div>

        {/* Top-Right Toolbar */}
        <div className="absolute right-3 top-3 z-10 flex items-center gap-1.5 rounded-lg border border-slate-700/70 bg-slate-900/85 p-1.5 backdrop-blur">
          <button
            type="button"
            onClick={handleResetView}
            title="Reset Camera"
            className="rounded-md p-1.5 text-slate-300 transition hover:bg-slate-800 hover:text-white"
          >
            <RotateCcw className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={() => setAutoRotate((v) => !v)}
            title="Toggle Auto-Rotate"
            className={`rounded-md p-1.5 transition ${
              autoRotate
                ? 'bg-sky-500/20 text-sky-400'
                : 'text-slate-300 hover:bg-slate-800 hover:text-white'
            }`}
          >
            <RefreshCw className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={() => setWireframe((v) => !v)}
            title="Toggle Wireframe"
            className={`rounded-md p-1.5 transition ${
              wireframe
                ? 'bg-sky-500/20 text-sky-400'
                : 'text-slate-300 hover:bg-slate-800 hover:text-white'
            }`}
          >
            <Grid3X3 className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={handleToggleFullscreen}
            title="Toggle Fullscreen"
            className="rounded-md p-1.5 text-slate-300 transition hover:bg-slate-800 hover:text-white"
          >
            {isFullscreen ? <Minimize2 className="h-4 w-4" /> : <Maximize2 className="h-4 w-4" />}
          </button>
        </div>

        {/* Bottom-Left Clicked Structure Inspector */}
        {selectedPartName && (
          <div className="absolute bottom-3 left-3 z-10 flex items-center gap-2 rounded-lg border border-sky-500/40 bg-slate-900/90 px-3 py-1.5 text-xs text-sky-200 backdrop-blur">
            <Info className="h-3.5 w-3.5 text-sky-400" />
            <span>
              Selected: <strong className="text-white">{selectedPartName}</strong>
            </span>
            <button
              type="button"
              onClick={clearMeshHighlight}
              className="ml-1 rounded p-0.5 text-slate-400 hover:bg-slate-800 hover:text-white"
            >
              <X className="h-3 w-3" />
            </button>
          </div>
        )}

        {/* Loading Overlay */}
        {isLoadingModel && (
          <div className="absolute inset-0 z-20 flex flex-col items-center justify-center gap-3 bg-slate-950/75 backdrop-blur-sm">
            <Loader2 className="h-8 w-8 animate-spin text-sky-400" />
            <div className="text-sm font-medium text-slate-200">
              Loading {selectedModel?.name}
              {loadProgress > 0 && loadProgress < 100 ? ` (${loadProgress}%)` : '...'}
            </div>
          </div>
        )}

        {/* Error Overlay */}
        {modelError && !isLoadingModel && (
          <div className="absolute inset-0 z-20 flex flex-col items-center justify-center gap-3 bg-slate-950/85 p-6 text-center">
            <AlertCircle className="h-10 w-10 text-rose-400" />
            <p className="max-w-md text-sm text-slate-200">{modelError}</p>
            <button
              type="button"
              onClick={() => setReloadNonce((n) => n + 1)}
              className="rounded-lg bg-sky-600 px-4 py-2 text-xs font-semibold text-white transition hover:bg-sky-500"
            >
              Retry Model
            </button>
          </div>
        )}

        {/* Bottom-Right Controls Hint */}
        <div className="pointer-events-none absolute bottom-3 right-3 z-10 rounded-md bg-slate-900/75 px-2.5 py-1 text-[11px] text-slate-400 backdrop-blur">
          Drag to rotate · Scroll to zoom · Click part to inspect
        </div>
      </div>
    </div>
  );
}
