'use client';

import React, { useState, useRef, useEffect, useCallback } from 'react';
import * as THREE from 'three';
import {
  Maximize2,
  Minimize2,
  RotateCcw,
  ZoomIn,
  ZoomOut,
  Pencil,
  Eraser,
  MapPin,
  Camera,
  Layers,
  Eye,
  EyeOff,
  CheckCircle2,
  Info,
  Move3d,
  ShieldAlert,
  Sparkles,
  Tag,
  Compass,
  Upload,
} from 'lucide-react';
import {
  Anatomy3DModelType,
  AnatomicalPinMark,
  AnatomySnapshot,
  SpecialtyId,
} from '@/types/logos';
import {
  MODEL_STRUCTURES,
  CATEGORY_LABELS_AR,
  ANATOMY_ASSET_MANIFESTS,
  AnatomicalStructureDef,
  AnatomyLayerVisibility,
  CameraViewPreset,
  loadAnatomicalModelAsync,
  detectWebGLSupport,
  disposeThreeObject,
} from './Anatomy3DModelsBuilder';
import { AnatomicalWatermark } from './AnatomicalWatermark';

interface DentalJaw3DProps {
  specialtyId: SpecialtyId;
  primaryModel: Anatomy3DModelType;
  secondaryModel?: Anatomy3DModelType;
  pins: AnatomicalPinMark[];
  onAddPin: (pin: AnatomicalPinMark) => void;
  onRemovePin: (pinId: string) => void;
  onCaptureSnapshot?: (snapshot: AnatomySnapshot) => void;
  autoAttachToReport: boolean;
}

interface ProjectedLabel {
  id: string;
  nameAr: string;
  color: string;
  x: number;
  y: number;
  visible: boolean;
}

export function DentalJaw3D({
  specialtyId,
  primaryModel,
  secondaryModel,
  pins,
  onAddPin,
  onRemovePin,
  onCaptureSnapshot,
  autoAttachToReport,
}: DentalJaw3DProps) {
  // Note: hooks must run unconditionally; the 'none' model is handled before render below.
  const [activeModel, setActiveModel] = useState<Exclude<Anatomy3DModelType, 'none'>>(
    primaryModel as Exclude<Anatomy3DModelType, 'none'>
  );
  const [webglAvailable, setWebglAvailable] = useState<boolean>(true);
  const [assetSourceMode, setAssetSourceMode] = useState<'glb_segmented' | 'schematic_fallback'>(
    'schematic_fallback'
  );
  const [customGlbBlobUrl, setCustomGlbBlobUrl] = useState<string | undefined>(undefined);
  const [isLoadingAsset, setIsLoadingAsset] = useState<boolean>(false);

  const [isFullscreen, setIsFullscreen] = useState(false);
  const [zoom, setZoom] = useState(1);
  const [layers, setLayers] = useState<AnatomyLayerVisibility>({
    primaryMode: 'solid',
    showVascular: true,
    showNeural: true,
    showLandmarks: true,
  });
  const [showFloatingLabels, setShowFloatingLabels] = useState(true);
  const [projectedLabels, setProjectedLabels] = useState<ProjectedLabel[]>([]);

  const [drawMode, setDrawMode] = useState(false);
  const [penColor, setPenColor] = useState('#B42318');
  const [selectedStructure, setSelectedStructure] = useState<AnatomicalStructureDef | null>(null);
  const [pinNoteInput, setPinNoteInput] = useState('');
  const [snapshotSavedFeedback, setSnapshotSavedFeedback] = useState(false);

  const mountRef = useRef<HTMLDivElement | null>(null);
  const drawCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const glbFileInputRef = useRef<HTMLInputElement | null>(null);
  const isDrawingRef = useRef(false);

  // Three.js refs for demand-based rendering & cleanup
  const sceneRef = useRef<THREE.Scene | null>(null);
  const cameraRef = useRef<THREE.PerspectiveCamera | null>(null);
  const organGroupRef = useRef<THREE.Group | null>(null);
  const rendererRef = useRef<THREE.WebGLRenderer | null>(null);
  const interactiveObjectsRef = useRef<THREE.Object3D[]>([]);
  const isDragging3DRef = useRef(false);
  const prevMouseRef = useRef({ x: 0, y: 0 });
  const targetRotRef = useRef({ x: 0.12, y: 0.22 });
  const currentRotRef = useRef({ x: 0.12, y: 0.22 });
  const rafIdRef = useRef<number | null>(null);

  useEffect(() => {
    setWebglAvailable(detectWebGLSupport());
  }, []);

  useEffect(() => {
    if (primaryModel !== 'none') {
      setActiveModel(primaryModel as Exclude<Anatomy3DModelType, 'none'>);
      setSelectedStructure(null);
      setCustomGlbBlobUrl(undefined);
      targetRotRef.current = { x: 0.12, y: 0.22 };
    }
  }, [primaryModel]);

  useEffect(() => {
    return () => {
      if (customGlbBlobUrl) {
        URL.revokeObjectURL(customGlbBlobUrl);
      }
    };
  }, [customGlbBlobUrl]);

  const structures = MODEL_STRUCTURES[activeModel] || [];
  const manifest = (ANATOMY_ASSET_MANIFESTS[activeModel] ??
    ANATOMY_ASSET_MANIFESTS.dental_jaw)!;

  // ==========================================================================
  // Project 3D Landmarks to 2D Viewport Coordinates for Clean Floating Labels
  // ==========================================================================
  const updateProjectedLabels = useCallback(() => {
    const container = mountRef.current;
    const camera = cameraRef.current;
    const organGroup = organGroupRef.current;
    if (!container || !camera || !organGroup || !showFloatingLabels) {
      setProjectedLabels([]);
      return;
    }

    const width = container.clientWidth || 640;
    const height = container.clientHeight || 380;
    organGroup.updateMatrixWorld();

    const itemsToProject = structures.filter(
      (st) =>
        selectedStructure?.id === st.id || pins.some((p) => p.structureId === st.id)
    );

    const nextLabels: ProjectedLabel[] = itemsToProject.map((st) => {
      const worldPos = new THREE.Vector3(st.pos3D[0], st.pos3D[1], st.pos3D[2]).applyMatrix4(
        organGroup.matrixWorld
      );
      const projected = worldPos.project(camera);
      const x = (projected.x * 0.5 + 0.5) * width;
      const y = (-(projected.y * 0.5) + 0.5) * height;
      const visible =
        projected.z < 1 && x >= 12 && x <= width - 12 && y >= 12 && y <= height - 12;

      return {
        id: st.id,
        nameAr: st.nameAr.split('(')[0].trim(),
        color: st.color,
        x,
        y,
        visible,
      };
    });

    setProjectedLabels(nextLabels);
  }, [structures, selectedStructure, pins, showFloatingLabels]);

  // ==========================================================================
  // Demand-Based Render Scheduler (Zero CPU/GPU Usage When Idle)
  // ==========================================================================
  const requestDemandRender = useCallback(() => {
    if (rafIdRef.current !== null) return;

    const tick = () => {
      const renderer = rendererRef.current;
      const scene = sceneRef.current;
      const camera = cameraRef.current;
      const organGroup = organGroupRef.current;

      if (!renderer || !scene || !camera) {
        rafIdRef.current = null;
        return;
      }

      const dx = targetRotRef.current.x - currentRotRef.current.x;
      const dy = targetRotRef.current.y - currentRotRef.current.y;
      const isSettling = Math.abs(dx) > 0.0008 || Math.abs(dy) > 0.0008;

      if (isSettling) {
        currentRotRef.current.x += dx * 0.18;
        currentRotRef.current.y += dy * 0.18;
      } else {
        currentRotRef.current.x = targetRotRef.current.x;
        currentRotRef.current.y = targetRotRef.current.y;
      }

      if (organGroup) {
        organGroup.rotation.set(currentRotRef.current.x, currentRotRef.current.y, 0);
      }

      renderer.render(scene, camera);
      updateProjectedLabels();

      if (isSettling || isDragging3DRef.current) {
        rafIdRef.current = requestAnimationFrame(tick);
      } else {
        rafIdRef.current = null;
      }
    };

    rafIdRef.current = requestAnimationFrame(tick);
  }, [updateProjectedLabels]);

  // ==========================================================================
  // Initialize Three.js Studio & Load Segmented GLB or Honest Schematic Fallback
  // ==========================================================================
  useEffect(() => {
    if (!webglAvailable) return;
    const container = mountRef.current;
    if (!container) return;

    let isCancelled = false;
    const width = container.clientWidth || 640;
    const height = container.clientHeight || 380;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x0b1220);
    sceneRef.current = scene;

    const camera = new THREE.PerspectiveCamera(40, width / height, 0.1, 100);
    camera.position.set(0, 0.12, 4.15 / zoom);
    cameraRef.current = camera;

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: true,
        preserveDrawingBuffer: true,
        powerPreference: 'high-performance',
      });
    } catch {
      setWebglAvailable(false);
      return;
    }

    renderer.setSize(width, height);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.08;
    container.innerHTML = '';
    container.appendChild(renderer.domElement);
    rendererRef.current = renderer;

    // Soft Medical Studio Lighting (Hemisphere + Key + Fill + Rim)
    const hemiLight = new THREE.HemisphereLight(0xf8fafc, 0x1e293b, 0.85);
    scene.add(hemiLight);

    const keyLight = new THREE.DirectionalLight(0xffffff, 1.15);
    keyLight.position.set(3.2, 4.5, 4.8);
    scene.add(keyLight);

    const fillLight = new THREE.DirectionalLight(0xe6f4f1, 0.45);
    fillLight.position.set(-3.5, 1.5, 3.2);
    scene.add(fillLight);

    const rimLight = new THREE.DirectionalLight(0x38bdf8, 0.45);
    rimLight.position.set(-2.5, -2.0, -3.5);
    scene.add(rimLight);

    // Subtle clinical studio reference ring on floor
    const grid = new THREE.GridHelper(4.6, 16, 0x1e293b, 0x131d31);
    grid.position.y = -1.68;
    scene.add(grid);

    setIsLoadingAsset(true);

    loadAnatomicalModelAsync(activeModel, layers, customGlbBlobUrl).then((loaded) => {
      if (isCancelled) {
        disposeThreeObject(loaded.group);
        return;
      }

      setIsLoadingAsset(false);
      setAssetSourceMode(loaded.sourceMode);

      const organGroup = loaded.group;
      organGroup.rotation.set(currentRotRef.current.x, currentRotRef.current.y, 0);
      scene.add(organGroup);
      organGroupRef.current = organGroup;

      const raycastTargets: THREE.Object3D[] = [...loaded.selectableMeshes];

      if (layers.showLandmarks) {
        for (const st of structures) {
          const isSelected = selectedStructure?.id === st.id;
          const isPinned = pins.some((p) => p.structureId === st.id);
          const markerGeo = new THREE.SphereGeometry(
            isSelected || isPinned ? 0.092 : 0.068,
            18,
            18
          );
          const markerMat = new THREE.MeshStandardMaterial({
            color: isPinned ? 0xb42318 : st.color,
            emissive: isSelected || isPinned ? 0xffffff : st.color,
            emissiveIntensity: isSelected ? 0.65 : 0.28,
            roughness: 0.22,
          });
          const marker = new THREE.Mesh(markerGeo, markerMat);
          marker.position.set(st.pos3D[0], st.pos3D[1], st.pos3D[2]);
          marker.userData = { structure: st };
          organGroup.add(marker);
          raycastTargets.push(marker);
        }
      }

      interactiveObjectsRef.current = raycastTargets;
      requestDemandRender();
    });

    const handleResize = () => {
      if (!container || !rendererRef.current || !cameraRef.current) return;
      const w = container.clientWidth || 640;
      const h = container.clientHeight || 380;
      cameraRef.current.aspect = w / h;
      cameraRef.current.updateProjectionMatrix();
      rendererRef.current.setSize(w, h);
      if (drawCanvasRef.current) {
        drawCanvasRef.current.width = w;
        drawCanvasRef.current.height = h;
      }
      requestDemandRender();
    };
    window.addEventListener('resize', handleResize);

    // Sync drawing canvas dimensions initially
    if (drawCanvasRef.current) {
      drawCanvasRef.current.width = width;
      drawCanvasRef.current.height = height;
    }

    return () => {
      isCancelled = true;
      if (rafIdRef.current !== null) {
        cancelAnimationFrame(rafIdRef.current);
        rafIdRef.current = null;
      }
      window.removeEventListener('resize', handleResize);
      disposeThreeObject(organGroupRef.current);
      organGroupRef.current = null;
      renderer.dispose();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    webglAvailable,
    activeModel,
    layers,
    customGlbBlobUrl,
    isFullscreen,
    pins,
    selectedStructure,
  ]);

  // Update Camera Zoom on demand
  useEffect(() => {
    if (cameraRef.current) {
      cameraRef.current.position.z = 4.15 / zoom;
      cameraRef.current.updateProjectionMatrix();
      requestDemandRender();
    }
  }, [zoom, requestDemandRender]);

  // Re-project labels when toggled
  useEffect(() => {
    updateProjectedLabels();
  }, [showFloatingLabels, updateProjectedLabels]);

  // ==========================================================================
  // Camera View Presets (Anterior, Posterior, Lateral, Sectional)
  // ==========================================================================
  const applyCameraPreset = (preset: CameraViewPreset) => {
    switch (preset) {
      case 'anterior':
        targetRotRef.current = { x: 0.08, y: 0 };
        break;
      case 'posterior':
        targetRotRef.current = { x: 0.08, y: Math.PI };
        break;
      case 'lateral_right':
        targetRotRef.current = { x: 0.08, y: -Math.PI / 2 };
        break;
      case 'lateral_left':
        targetRotRef.current = { x: 0.08, y: Math.PI / 2 };
        break;
      case 'sectional':
        targetRotRef.current = { x: Math.PI / 2.4, y: 0.18 };
        setLayers((prev) => ({ ...prev, primaryMode: 'translucent' }));
        break;
    }
    requestDemandRender();
  };

  // ==========================================================================
  // Pointer Orbit + 3D Raycasting Selection
  // ==========================================================================
  const handle3DPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (drawMode) return;
    isDragging3DRef.current = true;
    prevMouseRef.current = { x: e.clientX, y: e.clientY };
  };

  const handle3DPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!isDragging3DRef.current || drawMode) return;
    const dx = e.clientX - prevMouseRef.current.x;
    const dy = e.clientY - prevMouseRef.current.y;
    targetRotRef.current.y += dx * 0.011;
    targetRotRef.current.x = Math.max(
      -Math.PI / 2.1,
      Math.min(Math.PI / 2.1, targetRotRef.current.x + dy * 0.011)
    );
    prevMouseRef.current = { x: e.clientX, y: e.clientY };
    requestDemandRender();
  };

  const handle3DPointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    const movedDist = Math.hypot(
      e.clientX - prevMouseRef.current.x,
      e.clientY - prevMouseRef.current.y
    );
    isDragging3DRef.current = false;

    if (movedDist < 5 && mountRef.current && cameraRef.current) {
      const rect = mountRef.current.getBoundingClientRect();
      const mouse = new THREE.Vector2(
        ((e.clientX - rect.left) / rect.width) * 2 - 1,
        -((e.clientY - rect.top) / rect.height) * 2 + 1
      );
      const raycaster = new THREE.Raycaster();
      raycaster.setFromCamera(mouse, cameraRef.current);
      const hits = raycaster.intersectObjects(interactiveObjectsRef.current, false);
      if (hits.length > 0) {
        const hitStruct = hits[0].object.userData?.structure as AnatomicalStructureDef;
        if (hitStruct) {
          setSelectedStructure(hitStruct);
        }
      }
    }
    requestDemandRender();
  };

  // ==========================================================================
  // Freehand Clinical Drawing Overlay
  // ==========================================================================
  const startDraw = (e: React.MouseEvent<HTMLCanvasElement>) => {
    if (!drawMode || !drawCanvasRef.current) return;
    isDrawingRef.current = true;
    const rect = drawCanvasRef.current.getBoundingClientRect();
    const ctx = drawCanvasRef.current.getContext('2d');
    if (!ctx) return;
    ctx.strokeStyle = penColor;
    ctx.lineWidth = 2.75;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(e.clientX - rect.left, e.clientY - rect.top);
  };

  const moveDraw = (e: React.MouseEvent<HTMLCanvasElement>) => {
    if (!isDrawingRef.current || !drawMode || !drawCanvasRef.current) return;
    const rect = drawCanvasRef.current.getBoundingClientRect();
    const ctx = drawCanvasRef.current.getContext('2d');
    if (!ctx) return;
    ctx.lineTo(e.clientX - rect.left, e.clientY - rect.top);
    ctx.stroke();
  };

  const endDraw = () => {
    isDrawingRef.current = false;
  };

  const clearDrawing = () => {
    if (!drawCanvasRef.current) return;
    const ctx = drawCanvasRef.current.getContext('2d');
    if (ctx) {
      ctx.clearRect(0, 0, drawCanvasRef.current.width, drawCanvasRef.current.height);
    }
  };

  // ==========================================================================
  // Clinical Markers & Composite Snapshot Capture
  // ==========================================================================
  const handleConfirmPin = () => {
    if (!selectedStructure) return;
    onAddPin({
      id: `pin-${Date.now()}`,
      modelType: activeModel,
      structureId: selectedStructure.id,
      structureNameAr: selectedStructure.nameAr,
      structureNameEn: selectedStructure.nameEn,
      category: selectedStructure.category,
      note: pinNoteInput.trim() || selectedStructure.clinicalRelevanceAr,
      color: selectedStructure.color,
      coordinates3D: selectedStructure.pos3D,
      createdAt: new Date().toISOString(),
    });
    setPinNoteInput('');
  };

  const handleAttachSnapshotToReport = useCallback(() => {
    if (!onCaptureSnapshot) return;

    let compositeDataUrl = '';
    const webglCanvas = rendererRef.current?.domElement;
    const drawCanvas = drawCanvasRef.current;

    if (webglCanvas) {
      const composite = document.createElement('canvas');
      composite.width = webglCanvas.width;
      composite.height = webglCanvas.height;
      const ctx = composite.getContext('2d');
      if (ctx) {
        ctx.drawImage(webglCanvas, 0, 0);
        if (drawCanvas) {
          ctx.drawImage(drawCanvas, 0, 0, composite.width, composite.height);
        }
        // Stamp honest educational disclaimer on exported snapshot
        ctx.fillStyle = 'rgba(11, 18, 32, 0.78)';
        ctx.fillRect(0, composite.height - 28, composite.width, 28);
        ctx.fillStyle = '#E6F4F1';
        ctx.font = '12px sans-serif';
        ctx.fillText(
          'LOGOS Anatomical Studio — Educational Reference Model (Not Patient Imaging)',
          12,
          composite.height - 10
        );
        compositeDataUrl = composite.toDataURL('image/png');
      }
    }

    const snap: AnatomySnapshot = {
      id: `snap-${Date.now()}`,
      modelType: activeModel,
      imageDataUrl: compositeDataUrl,
      pins,
      caption: `${manifest.titleAr} — مخطط توضيحي تعليمي`,
      createdAt: new Date().toISOString(),
    };
    onCaptureSnapshot(snap);
    setSnapshotSavedFeedback(true);
    setTimeout(() => setSnapshotSavedFeedback(false), 2500);
  }, [activeModel, pins, onCaptureSnapshot, manifest.titleAr]);

  const handleLocalGlbImport = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (customGlbBlobUrl) {
      URL.revokeObjectURL(customGlbBlobUrl);
    }
    const nextUrl = URL.createObjectURL(file);
    setCustomGlbBlobUrl(nextUrl);
    e.target.value = '';
  };

  if (primaryModel === 'none') {
    return null;
  }

  return (
    <div
      className={
        isFullscreen
          ? 'fixed inset-0 z-50 flex flex-col bg-[#0B1220] text-white'
          : 'overflow-hidden rounded-2xl border border-slate-200/90 bg-white shadow-xs'
      }
    >
      {/* Top Studio Header & Controls */}
      <div
        className={`flex flex-wrap items-center justify-between gap-2 border-b px-4 py-2.5 ${
          isFullscreen
            ? 'border-slate-800 bg-[#111827]'
            : 'border-slate-100 bg-[#F7F9F8]'
        }`}
      >
        <div className="flex items-center gap-2.5">
          <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-[#E6F4F1] text-[#0F766E]">
            <Move3d className="h-4 w-4" />
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h3
                className={`text-xs font-extrabold ${
                  isFullscreen ? 'text-white' : 'text-[#1F2933]'
                }`}
              >
                {manifest.titleAr}
              </h3>
              <span
                className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                  assetSourceMode === 'glb_segmented'
                    ? 'bg-emerald-500/15 text-emerald-600'
                    : 'bg-amber-500/15 text-[#B45309]'
                }`}
              >
                {assetSourceMode === 'glb_segmented'
                  ? `GLB Segmented (${manifest.license})`
                  : 'Educational Schematic 3D'}
              </span>
            </div>
            <p className="text-[11px] text-[#667085]">
              اسحب لتدوير المجسم • انقر على البنية التشريحية لعرض الأهمية السريرية والتأشير
            </p>
          </div>
        </div>

        {/* Action Toolbar */}
        <div className="flex flex-wrap items-center gap-1.5">
          {/* Primary / Secondary Specialty Model Switcher */}
          {secondaryModel && secondaryModel !== 'none' && (
            <div className="flex rounded-lg border border-slate-200 bg-white p-0.5 text-[11px]">
              <button
                type="button"
                onClick={() =>
                  setActiveModel(primaryModel as Exclude<Anatomy3DModelType, 'none'>)
                }
                className={`rounded-md px-2.5 py-1 font-semibold transition ${
                  activeModel === primaryModel
                    ? 'bg-[#0F766E] text-white'
                    : 'text-[#1F2933] hover:bg-slate-100'
                }`}
              >
                الفك والأسنان
              </button>
              <button
                type="button"
                onClick={() =>
                  setActiveModel(secondaryModel as Exclude<Anatomy3DModelType, 'none'>)
                }
                className={`rounded-md px-2.5 py-1 font-semibold transition ${
                  activeModel === secondaryModel
                    ? 'bg-[#0F766E] text-white'
                    : 'text-[#1F2933] hover:bg-slate-100'
                }`}
              >
                تشريح الوجه
              </button>
            </div>
          )}

          {/* Layer Controls: X-Ray Transparency */}
          <button
            type="button"
            onClick={() =>
              setLayers((prev) => ({
                ...prev,
                primaryMode: prev.primaryMode === 'solid' ? 'translucent' : 'solid',
              }))
            }
            className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-[11px] font-semibold transition ${
              layers.primaryMode === 'translucent'
                ? 'border-[#0F766E] bg-[#E6F4F1] text-[#0F766E]'
                : 'border-slate-200 bg-white text-[#1F2933] hover:bg-slate-50'
            }`}
            title="تبديل الشفافية المقطعية لإظهار البنى العميقة"
          >
            <Layers className="h-3.5 w-3.5" />
            <span>{layers.primaryMode === 'translucent' ? 'شفافية X-Ray ✓' : 'شفافية'}</span>
          </button>

          {/* Toggle Vascular / Neural Layers */}
          {(manifest.supportedLayers.vascular || manifest.supportedLayers.neural) && (
            <button
              type="button"
              onClick={() =>
                setLayers((prev) => ({
                  ...prev,
                  showVascular: !prev.showVascular,
                  showNeural: !prev.showNeural,
                }))
              }
              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-[11px] font-semibold text-[#1F2933] hover:bg-slate-50"
            >
              {layers.showVascular || layers.showNeural ? (
                <Eye className="h-3.5 w-3.5 text-[#0F766E]" />
              ) : (
                <EyeOff className="h-3.5 w-3.5 text-slate-400" />
              )}
              <span>الأعصاب والأوعية</span>
            </button>
          )}

          {/* Toggle Floating Labels */}
          <button
            type="button"
            onClick={() => setShowFloatingLabels((v) => !v)}
            className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-[11px] font-semibold transition ${
              showFloatingLabels
                ? 'border-[#0F766E]/40 bg-[#E6F4F1]/60 text-[#0F766E]'
                : 'border-slate-200 bg-white text-[#1F2933] hover:bg-slate-50'
            }`}
            title="إظهار أو إخفاء التسميات التشريحية على المجسم"
          >
            <Tag className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">التسميات</span>
          </button>

          {/* Freehand Drawing */}
          <button
            type="button"
            onClick={() => setDrawMode((d) => !d)}
            className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-[11px] font-semibold transition ${
              drawMode
                ? 'border-[#B42318] bg-[#B42318] text-white'
                : 'border-slate-200 bg-white text-[#1F2933] hover:bg-slate-50'
            }`}
          >
            <Pencil className="h-3.5 w-3.5" />
            <span>{drawMode ? 'إيقاف الرسم' : 'رسم'}</span>
          </button>

          {drawMode && (
            <>
              {['#B42318', '#0284C7', '#067647', '#D97706'].map((c) => (
                <button
                  key={c}
                  type="button"
                  onClick={() => setPenColor(c)}
                  style={{ backgroundColor: c }}
                  className={`h-5 w-5 rounded-full border-2 ${
                    penColor === c ? 'scale-110 border-slate-900' : 'border-white'
                  }`}
                />
              ))}
              <button
                type="button"
                onClick={clearDrawing}
                className="rounded-lg border border-slate-200 bg-white p-1.5 text-slate-600 hover:bg-slate-100"
                title="مسح الرسم"
              >
                <Eraser className="h-3.5 w-3.5" />
              </button>
            </>
          )}

          {/* Optional Local GLB Asset Preview Loader */}
          <input
            ref={glbFileInputRef}
            type="file"
            accept=".glb,.gltf"
            onChange={handleLocalGlbImport}
            className="hidden"
          />
          <button
            type="button"
            onClick={() => glbFileInputRef.current?.click()}
            className="hidden items-center gap-1 rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-[11px] font-medium text-[#667085] hover:bg-slate-50 md:inline-flex"
            title="تحميل ملف تشريح GLB / glTF مرخص محلياً"
          >
            <Upload className="h-3.5 w-3.5" />
            <span>GLB</span>
          </button>

          {/* Zoom & Reset */}
          <button
            type="button"
            onClick={() => setZoom((z) => Math.min(2.4, +(z + 0.2).toFixed(1)))}
            className="rounded-lg border border-slate-200 bg-white p-1.5 text-[#1F2933] hover:bg-slate-50"
            title="تقريب"
          >
            <ZoomIn className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={() => setZoom((z) => Math.max(0.6, +(z - 0.2).toFixed(1)))}
            className="rounded-lg border border-slate-200 bg-white p-1.5 text-[#1F2933] hover:bg-slate-50"
            title="تبعيد"
          >
            <ZoomOut className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={() => {
              setZoom(1);
              targetRotRef.current = { x: 0.12, y: 0.22 };
              requestDemandRender();
            }}
            className="rounded-lg border border-slate-200 bg-white p-1.5 text-[#1F2933] hover:bg-slate-50"
            title="إعادة ضبط الكاميرا"
          >
            <RotateCcw className="h-3.5 w-3.5" />
          </button>

          {/* Fullscreen */}
          <button
            type="button"
            onClick={() => setIsFullscreen((f) => !f)}
            className="inline-flex items-center gap-1 rounded-lg bg-[#0F766E] px-2.5 py-1.5 text-[11px] font-bold text-white hover:bg-[#0D655E]"
          >
            {isFullscreen ? (
              <Minimize2 className="h-3.5 w-3.5" />
            ) : (
              <Maximize2 className="h-3.5 w-3.5" />
            )}
            <span>{isFullscreen ? 'تصغير' : 'ملء الشاشة'}</span>
          </button>
        </div>
      </div>

      {/* Standard Anatomical Views Sub-Bar */}
      <div
        className={`flex flex-wrap items-center justify-between gap-2 border-b px-4 py-1.5 text-[11px] ${
          isFullscreen
            ? 'border-slate-800 bg-[#0B1220] text-slate-300'
            : 'border-slate-100 bg-white text-[#667085]'
        }`}
      >
        <div className="flex flex-wrap items-center gap-1">
          <span className="ml-1 inline-flex items-center gap-1 font-semibold">
            <Compass className="h-3.5 w-3.5 text-[#0F766E]" />
            <span>زوايا العرض:</span>
          </span>
          {(
            [
              { id: 'anterior', label: 'أمامي (Anterior)' },
              { id: 'posterior', label: 'خلفي (Posterior)' },
              { id: 'lateral_right', label: 'جانبي أيمن' },
              { id: 'lateral_left', label: 'جانبي أيسر' },
              { id: 'sectional', label: 'مقطعي / علوي' },
            ] as { id: CameraViewPreset; label: string }[]
          ).map((view) => (
            <button
              key={view.id}
              type="button"
              onClick={() => applyCameraPreset(view.id)}
              className={`rounded-md px-2 py-0.5 font-medium transition ${
                isFullscreen
                  ? 'bg-slate-800/80 text-slate-200 hover:bg-slate-700'
                  : 'bg-[#F7F9F8] text-[#1F2933] hover:bg-[#E6F4F1] hover:text-[#0F766E]'
              }`}
            >
              {view.label}
            </button>
          ))}
        </div>

        <span className="text-[10px] text-[#667085]">
          المصدر المرجعي: {manifest.sourceAttribution}
        </span>
      </div>

      {/* Main Viewport + Anatomical Information & Structures Panel */}
      <div
        className={`grid grid-cols-1 lg:grid-cols-12 ${
          isFullscreen ? 'flex-1 overflow-hidden' : ''
        }`}
      >
        {/* 3D WebGL Canvas OR Graceful 2D Anatomical Fallback */}
        <div
          onPointerDown={handle3DPointerDown}
          onPointerMove={handle3DPointerMove}
          onPointerUp={handle3DPointerUp}
          className={`relative flex items-center justify-center bg-[#0B1220] lg:col-span-8 ${
            webglAvailable ? 'cursor-grab active:cursor-grabbing' : ''
          } ${isFullscreen ? 'h-full' : 'h-[390px]'}`}
        >
          {webglAvailable ? (
            <>
              <div ref={mountRef} className="h-full w-full" />

              {/* Loading Indicator */}
              {isLoadingAsset && (
                <div className="pointer-events-none absolute inset-0 flex items-center justify-center bg-[#0B1220]/70 backdrop-blur-xs">
                  <div className="flex items-center gap-2 rounded-xl border border-teal-500/30 bg-[#111827] px-4 py-2 text-xs font-semibold text-[#E6F4F1]">
                    <Sparkles className="h-4 w-4 animate-pulse text-[#0F766E]" />
                    <span>جاري تهيئة النموذج التشريحي...</span>
                  </div>
                </div>
              )}

              {/* 2D Projected Anatomical Labels for Selected / Pinned Structures */}
              {showFloatingLabels &&
                projectedLabels.map(
                  (lbl) =>
                    lbl.visible && (
                      <div
                        key={lbl.id}
                        style={{
                          transform: `translate(${lbl.x}px, ${lbl.y - 18}px) translate(-50%, -100%)`,
                        }}
                        className="pointer-events-none absolute left-0 top-0 z-10 whitespace-nowrap rounded-md border border-white/20 bg-[#111827]/90 px-2 py-0.5 text-[10px] font-bold text-white shadow-sm backdrop-blur-xs"
                      >
                        <span
                          className="ml-1 inline-block h-1.5 w-1.5 rounded-full"
                          style={{ backgroundColor: lbl.color }}
                        />
                        {lbl.nameAr}
                      </div>
                    )
                )}

              {/* Freehand Drawing Overlay */}
              <canvas
                ref={drawCanvasRef}
                onMouseDown={startDraw}
                onMouseMove={moveDraw}
                onMouseUp={endDraw}
                onMouseLeave={endDraw}
                className={`absolute inset-0 h-full w-full ${
                  drawMode ? 'pointer-events-auto cursor-crosshair' : 'pointer-events-none'
                }`}
              />
            </>
          ) : (
            /* Graceful 2D Anatomical Fallback When WebGL Is Unavailable */
            <div className="flex h-full w-full flex-col items-center justify-center p-6 text-center text-white">
              <AnatomicalWatermark specialtyId={specialtyId} opacity={0.22} />
              <div className="mt-2 max-w-md rounded-xl border border-slate-700 bg-[#111827]/90 p-3.5">
                <p className="text-xs font-bold text-[#E6F4F1]">
                  وضع العرض التشريحي ثنائي الأبعاد (2D Anatomical Fallback)
                </p>
                <p className="mt-1 text-[11px] text-slate-400">
                  المتصفح الحالي لا يدعم تسريع WebGL ثلاثي الأبعاد. يمكنك اختيار أي بنية تشريحية
                  من القائمة الجانبية لعرض تفاصيلها السريرية وتثبيت الملاحظات بشكل طبيعي.
                </p>
              </div>
            </div>
          )}

          {/* Honest Educational Model Disclaimer Pill */}
          <div className="pointer-events-none absolute left-3 top-3 flex items-center gap-1.5 rounded-lg border border-white/10 bg-[#111827]/85 px-2.5 py-1 text-[10px] text-slate-300 backdrop-blur-xs">
            <ShieldAlert className="h-3 w-3 shrink-0 text-amber-400" />
            <span>
              نموذج تشريحي تعليمي مرجعي — لا يمثل التصوير الشعاعي الخاص بالمريض
            </span>
          </div>

          {/* Rich Selected Structure Information Card */}
          {selectedStructure && (
            <div className="absolute bottom-3 left-3 right-3 z-20 rounded-xl border border-[#0F766E]/50 bg-[#111827]/95 p-3.5 text-white shadow-lg backdrop-blur-md">
              <div className="flex flex-col gap-2.5 md:flex-row md:items-start md:justify-between">
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="rounded-md bg-[#0F766E]/30 px-2 py-0.5 text-[10px] font-bold text-[#A7C4BC]">
                      {CATEGORY_LABELS_AR[selectedStructure.category]}
                    </span>
                    <h4 className="text-xs font-extrabold text-white">
                      {selectedStructure.nameAr}
                    </h4>
                    <span className="text-[11px] text-slate-400" dir="ltr">
                      ({selectedStructure.nameEn})
                    </span>
                  </div>

                  <p className="text-[11px] leading-relaxed text-slate-300">
                    {selectedStructure.descriptionAr}
                  </p>

                  <p className="rounded-lg bg-[#0F766E]/15 px-2.5 py-1 text-[11px] text-[#E6F4F1]">
                    <strong className="text-[#A7C4BC]">الأهمية السريرية: </strong>
                    {selectedStructure.clinicalRelevanceAr}
                  </p>
                </div>

                <div className="flex shrink-0 items-center gap-2 pt-1">
                  <input
                    type="text"
                    value={pinNoteInput}
                    onChange={(e) => setPinNoteInput(e.target.value)}
                    placeholder="إضافة ملاحظة سريرية..."
                    className="w-44 rounded-lg border border-slate-700 bg-slate-800 px-2.5 py-1.5 text-xs text-white placeholder-slate-400 focus:border-[#0F766E] focus:outline-none sm:w-52"
                  />
                  <button
                    type="button"
                    onClick={handleConfirmPin}
                    className="inline-flex items-center gap-1 rounded-lg bg-[#0F766E] px-3 py-1.5 text-xs font-bold text-white transition hover:bg-[#0D655E]"
                  >
                    <MapPin className="h-3.5 w-3.5" />
                    <span>تثبيت</span>
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Right Anatomical Catalog & Snapshot Attachment Panel */}
        <div
          className={`flex flex-col justify-between border-t p-3.5 lg:col-span-4 lg:border-r lg:border-t-0 ${
            isFullscreen
              ? 'border-slate-800 bg-[#111827] text-slate-100'
              : 'border-slate-100 bg-[#F7F9F8] text-[#1F2933]'
          }`}
        >
          <div className="max-h-[280px] space-y-2 overflow-y-auto pr-0.5">
            <div className="flex items-center justify-between text-xs font-bold">
              <div className="flex items-center gap-1.5">
                <Layers className="h-3.5 w-3.5 text-[#0F766E]" />
                <span>البنى التشريحية ({structures.length})</span>
              </div>
              {selectedStructure && (
                <button
                  type="button"
                  onClick={() => setSelectedStructure(null)}
                  className="text-[10px] font-medium text-[#667085] hover:text-[#0F766E]"
                >
                  إلغاء التحديد
                </button>
              )}
            </div>

            <div className="space-y-1.5">
              {structures.map((st) => {
                const isPinned = pins.some((p) => p.structureId === st.id);
                const isSelected = selectedStructure?.id === st.id;
                return (
                  <button
                    key={st.id}
                    type="button"
                    onClick={() => setSelectedStructure(st)}
                    className={`flex w-full items-center justify-between rounded-xl border px-3 py-2 text-right text-xs transition ${
                      isSelected
                        ? 'border-[#0F766E] bg-[#E6F4F1] font-bold text-[#1F2933]'
                        : isFullscreen
                        ? 'border-slate-800 bg-slate-800/70 text-slate-100 hover:bg-slate-800'
                        : 'border-slate-200/80 bg-white text-[#1F2933] hover:border-[#A7C4BC]'
                    }`}
                  >
                    <div className="flex items-center gap-2 truncate">
                      <span
                        className="h-2.5 w-2.5 shrink-0 rounded-full"
                        style={{ backgroundColor: st.color }}
                      />
                      <span className="truncate">{st.nameAr}</span>
                    </div>
                    <span
                      className={`shrink-0 text-[10px] ${
                        isPinned ? 'font-bold text-[#067647]' : 'text-[#667085]'
                      }`}
                    >
                      {isPinned ? 'مثبّت ✓' : (CATEGORY_LABELS_AR[st.category] ?? '').split('(')[0]}
                    </span>
                  </button>
                );
              })}
            </div>

            {pins.length > 0 && (
              <div className="pt-2">
                <div className="mb-1 text-[11px] font-bold text-[#B42318]">
                  العلامات السريرية المثبتة ({pins.length}):
                </div>
                <div className="space-y-1">
                  {pins.map((p) => (
                    <div
                      key={p.id}
                      className="flex items-center justify-between rounded-lg border border-rose-200/60 bg-rose-500/10 px-2.5 py-1.5 text-[11px]"
                    >
                      <div className="truncate">
                        <span className="font-bold">{p.structureNameAr}</span>
                        {p.note && (
                          <span className="mr-1.5 text-[10px] opacity-80">— {p.note}</span>
                        )}
                      </div>
                      <button
                        type="button"
                        onClick={() => onRemovePin(p.id)}
                        className="mr-2 font-bold text-[#B42318] hover:opacity-75"
                        title="حذف العلامة"
                      >
                        ×
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* Report Snapshot Attachment Footer */}
          <div className="mt-3 border-t border-slate-200/70 pt-3">
            <div className="mb-2 flex items-start gap-1.5 text-[11px] text-[#667085]">
              <Info className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#0F766E]" />
              <span>
                {autoAttachToReport
                  ? 'الإرفاق التلقائي للتأشيرات التشريحية مفعّل في إعدادات العيادة.'
                  : 'التقط لقطة للمجسم مع التأشيرات لإرفاقها بالتقرير السريري عند الحاجة.'}
              </span>
            </div>

            {onCaptureSnapshot && (
              <button
                type="button"
                onClick={handleAttachSnapshotToReport}
                className="flex w-full items-center justify-center gap-1.5 rounded-xl bg-[#0F766E] px-3 py-2 text-xs font-bold text-white shadow-xs transition hover:bg-[#0D655E]"
              >
                {snapshotSavedFeedback ? (
                  <>
                    <CheckCircle2 className="h-4 w-4" />
                    <span>تم حفظ وإرفاق اللقطة بالتقرير ✓</span>
                  </>
                ) : (
                  <>
                    <Camera className="h-4 w-4" />
                    <span>التقاط وإرفاق اللقطة بالتقرير السريري</span>
                  </>
                )}
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
