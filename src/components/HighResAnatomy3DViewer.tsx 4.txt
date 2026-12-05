'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/examples/jsm/loaders/DRACOLoader.js';

type IconProps = { className?: string };

const SvgIcon = ({
  className = 'h-4 w-4',
  children,
}: IconProps & { children: React.ReactNode }) => (
  <svg
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="2"
    strokeLinecap="round"
    strokeLinejoin="round"
    className={className}
    aria-hidden="true"
  >
    {children}
  </svg>
);

const AlertCircleIcon = ({ className }: IconProps) => (
  <SvgIcon className={className}>
    <circle cx="12" cy="12" r="10" />
    <line x1="12" y1="8" x2="12" y2="12" />
    <line x1="12" y1="16" x2="12.01" y2="16" />
  </SvgIcon>
);

const BoxIcon = ({ className }: IconProps) => (
  <SvgIcon className={className}>
    <path d="M21 8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16Z" />
    <path d="m3.3 7 8.7 5 8.7-5" />
    <path d="M12 22V12" />
  </SvgIcon>
);

const FolderOpenIcon = ({ className }: IconProps) => (
  <SvgIcon className={className}>
    <path d="m6 14 1.5-2.9A2 2 0 0 1 9.24 10H20a2 2 0 0 1 1.94 2.5l-1.54 6a2 2 0 0 1-1.95 1.5H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h3.9a2 2 0 0 1 1.69.9l.81 1.2a2 2 0 0 0 1.67.9H18a2 2 0 0 1 2 2v2" />
  </SvgIcon>
);

const GridIcon = ({ className }: IconProps) => (
  <SvgIcon className={className}>
    <rect width="18" height="18" x="3" y="3" rx="2" />
    <path d="M3 9h18" />
    <path d="M3 15h18" />
    <path d="M9 3v18" />
    <path d="M15 3v18" />
  </SvgIcon>
);

const InfoIcon = ({ className }: IconProps) => (
  <SvgIcon className={className}>
    <circle cx="12" cy="12" r="10" />
    <path d="M12 16v-4" />
    <path d="M12 8h.01" />
  </SvgIcon>
);

const LoaderIcon = ({ className }: IconProps) => (
  <SvgIcon className={className}>
    <path d="M21 12a9 9 0 1 1-6.219-8.56" />
  </SvgIcon>
);

const MaximizeIcon = ({ className }: IconProps) => (
  <SvgIcon className={className}>
    <polyline points="15 3 21 3 21 9" />
    <polyline points="9 21 3 21 3 15" />
    <line x1="21" y1="3" x2="14" y2="10" />
    <line x1="3" y1="21" x2="10" y2="14" />
  </SvgIcon>
);

const MinimizeIcon = ({ className }: IconProps) => (
  <SvgIcon className={className}>
    <polyline points="4 14 10 14 10 20" />
    <polyline points="20 10 14 10 14 4" />
    <line x1="14" y1="10" x2="21" y2="3" />
    <line x1="3" y1="21" x2="10" y2="14" />
  </SvgIcon>
);

const PanelCloseIcon = ({ className }: IconProps) => (
  <SvgIcon className={className}>
    <rect width="18" height="18" x="3" y="3" rx="2" />
    <path d="M9 3v18" />
    <path d="m16 15-3-3 3-3" />
  </SvgIcon>
);

const PanelOpenIcon = ({ className }: IconProps) => (
  <SvgIcon className={className}>
    <rect width="18" height="18" x="3" y="3" rx="2" />
    <path d="M9 3v18" />
    <path d="m14 9 3 3-3 3" />
  </SvgIcon>
);

const RefreshIcon = ({ className }: IconProps) => (
  <SvgIcon className={className}>
    <path d="M3 12a9 9 0 0 1 9-9 9.75 9.75 0 0 1 6.74 2.74L21 8" />
    <path d="M21 3v5h-5" />
    <path d="M21 12a9 9 0 0 1-9 9 9.75 9.75 0 0 1-6.74-2.74L3 16" />
    <path d="M8 16H3v5" />
  </SvgIcon>
);

const RotateResetIcon = ({ className }: IconProps) => (
  <SvgIcon className={className}>
    <path d="M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8" />
    <path d="M3 3v5h5" />
  </SvgIcon>
);

const SearchIcon = ({ className }: IconProps) => (
  <SvgIcon className={className}>
    <circle cx="11" cy="11" r="8" />
    <path d="m21 21-4.3-4.3" />
  </SvgIcon>
);

const CloseIcon = ({ className }: IconProps) => (
  <SvgIcon className={className}>
    <path d="M18 6 6 18" />
    <path d="m6 6 12 12" />
  </SvgIcon>
);

export interface AnatomyModel {
  id: string;
  name: string;
  fileName: string;
  path: string;
  category: string;
  sizeBytes: number | null;
  url: string;
}

interface ApiModelItem {
  id?: string;
  name?: string;
  fileName?: string;
  path?: string;
  category?: string;
  size?: number | null;
  sizeBytes?: number | null;
  url: string;
}

interface HighResAnatomy3DViewerProps {
  /** Optional filename, path, or title to select initially (e.g. "heart" or "cardiology/heart.glb") */
  initialModel?: string;
  /** Optional bucket name override */
  bucketName?: string;
  className?: string;
}

const MODEL_EXTENSION_REGEX = /\.(glb|gltf)$/i;
const ACRONYMS = new Set([
  'gi',
  'cns',
  'pns',
  'ent',
  'tmj',
  'acl',
  'mcl',
  'pcl',
  'lcl',
  '3d',
  'ct',
  'mri',
]);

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

async function fetchModelsFromApi(signal?: AbortSignal): Promise<AnatomyModel[]> {
  const response = await fetch('/api/anatomy-models', {
    method: 'GET',
    cache: 'no-store',
    signal,
  });

  if (!response.ok) {
    const errorData = await response.json().catch(() => null);
    throw new Error(
      errorData?.error || `Failed to load anatomy models (${response.status})`
    );
  }

  const data = await response.json();
  const rawModels: ApiModelItem[] = Array.isArray(data)
    ? data
    : Array.isArray(data?.models)
      ? data.models
      : [];

  return rawModels
    .filter((item) => Boolean(item?.url))
    .map((item, idx) => {
      const fileName = item.fileName || item.path || `model-${idx + 1}.glb`;
      const fullPath = item.path || fileName;
      const topFolder = fullPath.includes('/') ? fullPath.split('/')[0] : '';
      const rawSize =
        typeof item.sizeBytes === 'number'
          ? item.sizeBytes
          : typeof item.size === 'number'
            ? item.size
            : null;

      return {
        id: item.id || fullPath,
        name: item.name || formatLabel(fileName),
        fileName,
        path: fullPath,
        category: item.category || (topFolder ? formatLabel(topFolder) : 'General'),
        sizeBytes: rawSize,
        url: item.url,
      };
    })
    .sort((a, b) => {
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

export function HighResAnatomy3DViewer({
  initialModel,
  bucketName = 'anatomy',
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

  // Fetch all models dynamically from /api/anatomy-models
  const loadCatalog = useCallback(
    async (signal?: AbortSignal) => {
      setIsCatalogLoading(true);
      setCatalogError(null);

      try {
        const fetchedModels = await fetchModelsFromApi(signal);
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
        console.error('Failed to load anatomy models:', err);
        setCatalogError(
          err instanceof Error ? err.message : 'Unable to load 3D model list.'
        );
      } finally {
        if (!signal?.aborted) {
          setIsCatalogLoading(false);
        }
      }
    },
    [initialModel]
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
      const mats = Array.isArray(prevMesh.material)
        ? prevMesh.material
        : [prevMesh.material];
      mats.forEach((mat) => {
        if (mat && 'emissive' in mat && mat.userData?.__origEmissiveHex !== undefined) {
          (mat as THREE.MeshStandardMaterial).emissive.setHex(
            mat.userData.__origEmissiveHex
          );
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

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.06;
    controls.minDistance = 0.8;
    controls.maxDistance = 12;
    controls.autoRotate = true;
    controls.autoRotateSpeed = 1.0;
    controlsRef.current = controls;

    const dracoLoader = new DRACOLoader();
    dracoLoader.setDecoderPath('https://www.gstatic.com/draco/versioned/decoders/1.5.7/');
    dracoLoaderRef.current = dracoLoader;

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
      if (moved > 5) return;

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

  // Load selected GLB/GLTF model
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

  useEffect(() => {
    if (controlsRef.current) {
      controlsRef.current.autoRotate = autoRotate;
    }
  }, [autoRotate]);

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
          <div className="flex items-center justify-between border-b border-slate-800 px-3.5 py-3">
            <div className="flex items-center gap-2">
              <BoxIcon className="h-4 w-4 text-sky-400" />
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
                title="Refresh models"
                className="rounded-md p-1.5 text-slate-400 transition hover:bg-slate-800 hover:text-white"
              >
                <RefreshIcon className={`h-3.5 w-3.5 ${isCatalogLoading ? 'animate-spin' : ''}`} />
              </button>
              <button
                type="button"
                onClick={() => setSidebarOpen(false)}
                title="Collapse sidebar"
                className="rounded-md p-1.5 text-slate-400 transition hover:bg-slate-800 hover:text-white"
              >
                <PanelCloseIcon className="h-4 w-4" />
              </button>
            </div>
          </div>

          <div className="border-b border-slate-800/80 p-2.5">
            <div className="relative">
              <SearchIcon className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-500" />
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
                  <CloseIcon className="h-3.5 w-3.5" />
                </button>
              )}
            </div>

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

          <div className="flex-1 space-y-1 overflow-y-auto p-2">
            {isCatalogLoading ? (
              <div className="flex flex-col items-center justify-center gap-2 py-12 text-slate-400">
                <LoaderIcon className="h-5 w-5 animate-spin text-sky-400" />
                <span className="text-xs">Loading models...</span>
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
                <FolderOpenIcon className="mb-2 h-6 w-6 text-slate-600" />
                <p className="text-xs font-medium text-slate-300">
                  {models.length === 0
                    ? `No .glb models returned from "${bucketName}"`
                    : 'No matching models'}
                </p>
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
                      {sizeLabel && (
                        <span className="ml-2 shrink-0 text-slate-500">{sizeLabel}</span>
                      )}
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

        <div className="absolute left-3 top-3 z-10 flex items-center gap-2">
          {!sidebarOpen && (
            <button
              type="button"
              onClick={() => setSidebarOpen(true)}
              title="Open anatomy library"
              className="flex items-center gap-1.5 rounded-lg border border-slate-700/80 bg-slate-900/90 px-2.5 py-1.5 text-xs font-medium text-slate-200 backdrop-blur transition hover:bg-slate-800"
            >
              <PanelOpenIcon className="h-4 w-4 text-sky-400" />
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

        <div className="absolute right-3 top-3 z-10 flex items-center gap-1.5 rounded-lg border border-slate-700/70 bg-slate-900/85 p-1.5 backdrop-blur">
          <button
            type="button"
            onClick={handleResetView}
            title="Reset Camera"
            className="rounded-md p-1.5 text-slate-300 transition hover:bg-slate-800 hover:text-white"
          >
            <RotateResetIcon className="h-4 w-4" />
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
            <RefreshIcon className="h-4 w-4" />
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
            <GridIcon className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={handleToggleFullscreen}
            title="Toggle Fullscreen"
            className="rounded-md p-1.5 text-slate-300 transition hover:bg-slate-800 hover:text-white"
          >
            {isFullscreen ? (
              <MinimizeIcon className="h-4 w-4" />
            ) : (
              <MaximizeIcon className="h-4 w-4" />
            )}
          </button>
        </div>

        {selectedPartName && (
          <div className="absolute bottom-3 left-3 z-10 flex items-center gap-2 rounded-lg border border-sky-500/40 bg-slate-900/90 px-3 py-1.5 text-xs text-sky-200 backdrop-blur">
            <InfoIcon className="h-3.5 w-3.5 text-sky-400" />
            <span>
              Selected: <strong className="text-white">{selectedPartName}</strong>
            </span>
            <button
              type="button"
              onClick={clearMeshHighlight}
              className="ml-1 rounded p-0.5 text-slate-400 hover:bg-slate-800 hover:text-white"
            >
              <CloseIcon className="h-3 w-3" />
            </button>
          </div>
        )}

        {isLoadingModel && (
          <div className="absolute inset-0 z-20 flex flex-col items-center justify-center gap-3 bg-slate-950/75 backdrop-blur-sm">
            <LoaderIcon className="h-8 w-8 animate-spin text-sky-400" />
            <div className="text-sm font-medium text-slate-200">
              Loading {selectedModel?.name}
              {loadProgress > 0 && loadProgress < 100 ? ` (${loadProgress}%)` : '...'}
            </div>
          </div>
        )}

        {modelError && !isLoadingModel && (
          <div className="absolute inset-0 z-20 flex flex-col items-center justify-center gap-3 bg-slate-950/85 p-6 text-center">
            <AlertCircleIcon className="h-10 w-10 text-rose-400" />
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

        <div className="pointer-events-none absolute bottom-3 right-3 z-10 rounded-md bg-slate-900/75 px-2.5 py-1 text-[11px] text-slate-400 backdrop-blur">
          Drag to rotate · Scroll to zoom · Click part to inspect
        </div>
      </div>
    </div>
  );
}

export default HighResAnatomy3DViewer;
