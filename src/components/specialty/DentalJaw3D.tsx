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
  build3DOrganGroup,
  AnatomicalStructureDef,
} from './Anatomy3DModelsBuilder';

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

export function DentalJaw3D({
  primaryModel,
  secondaryModel,
  pins,
  onAddPin,
  onRemovePin,
  onCaptureSnapshot,
  autoAttachToReport,
}: DentalJaw3DProps) {
  if (primaryModel === 'none') {
    return null;
  }

  const [activeModel, setActiveModel] = useState<Exclude<Anatomy3DModelType, 'none'>>(
    primaryModel as Exclude<Anatomy3DModelType, 'none'>
  );
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [zoom, setZoom] = useState(1);
  const [showVesselsAndNerves, setShowVesselsAndNerves] = useState(true);
  const [drawMode, setDrawMode] = useState(false);
  const [penColor, setPenColor] = useState('#DC2626');
  const [selectedStructure, setSelectedStructure] = useState<AnatomicalStructureDef | null>(null);
  const [pinNoteInput, setPinNoteInput] = useState('');
  const [snapshotSavedFeedback, setSnapshotSavedFeedback] = useState(false);

  const mountRef = useRef<HTMLDivElement | null>(null);
  const drawCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const isDrawingRef = useRef(false);

  // Three.js interactive refs
  const cameraRef = useRef<THREE.PerspectiveCamera | null>(null);
  const organGroupRef = useRef<THREE.Group | null>(null);
  const rendererRef = useRef<THREE.WebGLRenderer | null>(null);
  const markerMeshesRef = useRef<THREE.Mesh[]>([]);
  const isDragging3DRef = useRef(false);
  const prevMouseRef = useRef({ x: 0, y: 0 });
  const targetRotRef = useRef({ x: 0.15, y: 0.25 });

  useEffect(() => {
    if (primaryModel !== 'none') {
      setActiveModel(primaryModel as Exclude<Anatomy3DModelType, 'none'>);
      setSelectedStructure(null);
      targetRotRef.current = { x: 0.15, y: 0.25 };
    }
  }, [primaryModel]);

  const structures = MODEL_STRUCTURES[activeModel] || [];

  // ==========================================================================
  // Initialize & Update Real Three.js WebGL Scene for Current Specialty Model
  // ==========================================================================
  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const width = container.clientWidth || 640;
    const height = container.clientHeight || 380;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x0f172a);

    const camera = new THREE.PerspectiveCamera(42, width / height, 0.1, 100);
    camera.position.set(0, 0.15, 4.1 / zoom);
    cameraRef.current = camera;

    const renderer = new THREE.WebGLRenderer({
      antialias: true,
      preserveDrawingBuffer: true,
    });
    renderer.setSize(width, height);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    container.innerHTML = '';
    container.appendChild(renderer.domElement);
    rendererRef.current = renderer;

    // Three-point clinical studio lighting
    const ambient = new THREE.AmbientLight(0xffffff, 0.75);
    scene.add(ambient);

    const keyLight = new THREE.DirectionalLight(0xffffff, 1.15);
    keyLight.position.set(3, 4, 5);
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(0x38bdf8, 0.55);
    rimLight.position.set(-4, -2, -3);
    scene.add(rimLight);

    // Subtle 3D reference grid
    const grid = new THREE.GridHelper(5, 16, 0x1e293b, 0x1e293b);
    grid.position.y = -1.65;
    scene.add(grid);

    // Build ONLY the active specialty 3D organ
    const organGroup = build3DOrganGroup(activeModel, showVesselsAndNerves);
    organGroup.rotation.set(targetRotRef.current.x, targetRotRef.current.y, 0);
    scene.add(organGroup);
    organGroupRef.current = organGroup;

    // Interactive 3D Landmark Spheres inside the 3D scene
    const markerMeshes: THREE.Mesh[] = [];
    for (const st of structures) {
      const isSelected = selectedStructure?.id === st.id;
      const isPinned = pins.some((p) => p.structureId === st.id);
      const markerGeo = new THREE.SphereGeometry(isSelected || isPinned ? 0.095 : 0.072, 18, 18);
      const markerMat = new THREE.MeshStandardMaterial({
        color: isPinned ? 0xef4444 : st.color,
        emissive: isSelected || isPinned ? 0xffffff : st.color,
        emissiveIntensity: isSelected ? 0.65 : 0.3,
        roughness: 0.2,
      });
      const marker = new THREE.Mesh(markerGeo, markerMat);
      marker.position.set(st.pos3D[0], st.pos3D[1], st.pos3D[2]);
      marker.userData = { structure: st };
      organGroup.add(marker);
      markerMeshes.push(marker);
    }
    markerMeshesRef.current = markerMeshes;

    let animId = 0;
    const animate = () => {
      animId = requestAnimationFrame(animate);
      if (organGroupRef.current) {
        organGroupRef.current.rotation.x +=
          (targetRotRef.current.x - organGroupRef.current.rotation.x) * 0.14;
        organGroupRef.current.rotation.y +=
          (targetRotRef.current.y - organGroupRef.current.rotation.y) * 0.14;
      }
      renderer.render(scene, camera);
    };
    animate();

    const handleResize = () => {
      if (!container || !rendererRef.current || !cameraRef.current) return;
      const w = container.clientWidth || 640;
      const h = container.clientHeight || 380;
      cameraRef.current.aspect = w / h;
      cameraRef.current.updateProjectionMatrix();
      rendererRef.current.setSize(w, h);
    };
    window.addEventListener('resize', handleResize);

    return () => {
      cancelAnimationFrame(animId);
      window.removeEventListener('resize', handleResize);
      renderer.dispose();
    };
  }, [activeModel, showVesselsAndNerves, isFullscreen, pins, selectedStructure]);

  // Update Camera Zoom smoothly
  useEffect(() => {
    if (cameraRef.current) {
      cameraRef.current.position.z = 4.1 / zoom;
      cameraRef.current.updateProjectionMatrix();
    }
  }, [zoom]);

  // Mouse / Pointer Orbit + 3D Raycasting Click on Landmarks
  const handle3DPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (drawMode) return;
    isDragging3DRef.current = true;
    prevMouseRef.current = { x: e.clientX, y: e.clientY };
  };

  const handle3DPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!isDragging3DRef.current || drawMode) return;
    const dx = e.clientX - prevMouseRef.current.x;
    const dy = e.clientY - prevMouseRef.current.y;
    targetRotRef.current.y += dx * 0.01;
    targetRotRef.current.x = Math.max(
      -Math.PI / 2.2,
      Math.min(Math.PI / 2.2, targetRotRef.current.x + dy * 0.01)
    );
    prevMouseRef.current = { x: e.clientX, y: e.clientY };
  };

  const handle3DPointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    const movedDist = Math.hypot(
      e.clientX - prevMouseRef.current.x,
      e.clientY - prevMouseRef.current.y
    );
    isDragging3DRef.current = false;

    // If click (minimal drag), perform 3D Raycast to select anatomical landmark
    if (movedDist < 5 && mountRef.current && cameraRef.current) {
      const rect = mountRef.current.getBoundingClientRect();
      const mouse = new THREE.Vector2(
        ((e.clientX - rect.left) / rect.width) * 2 - 1,
        -((e.clientY - rect.top) / rect.height) * 2 + 1
      );
      const raycaster = new THREE.Raycaster();
      raycaster.setFromCamera(mouse, cameraRef.current);
      const hits = raycaster.intersectObjects(markerMeshesRef.current, false);
      if (hits.length > 0) {
        const hitStruct = hits[0].object.userData?.structure as AnatomicalStructureDef;
        if (hitStruct) {
          setSelectedStructure(hitStruct);
        }
      }
    }
  };

  // Freehand Drawing Overlay Handlers
  const startDraw = (e: React.MouseEvent<HTMLCanvasElement>) => {
    if (!drawMode || !drawCanvasRef.current) return;
    isDrawingRef.current = true;
    const rect = drawCanvasRef.current.getBoundingClientRect();
    const ctx = drawCanvasRef.current.getContext('2d');
    if (!ctx) return;
    ctx.strokeStyle = penColor;
    ctx.lineWidth = 3;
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

  const handleConfirmPin = () => {
    if (!selectedStructure) return;
    onAddPin({
      id: `pin-${Date.now()}`,
      modelType: activeModel,
      structureId: selectedStructure.id,
      structureNameAr: selectedStructure.nameAr,
      structureNameEn: selectedStructure.nameEn,
      category: selectedStructure.category,
      note: pinNoteInput.trim() || selectedStructure.descriptionAr,
      color: selectedStructure.color,
      coordinates3D: selectedStructure.pos3D,
    });
    setPinNoteInput('');
  };

  const handleAttachSnapshotToReport = useCallback(() => {
    if (!onCaptureSnapshot) return;
    const webglDataUrl = rendererRef.current?.domElement?.toDataURL('image/png') || '';
    const snap: AnatomySnapshot = {
      id: `snap-${Date.now()}`,
      modelType: activeModel,
      imageDataUrl: webglDataUrl,
      pins,
      caption: `مخطط تشريحي ثلاثي الأبعاد (${activeModel})`,
      createdAt: new Date().toISOString(),
    };
    onCaptureSnapshot(snap);
    setSnapshotSavedFeedback(true);
    setTimeout(() => setSnapshotSavedFeedback(false), 2500);
  }, [activeModel, pins, onCaptureSnapshot]);

  const modelTitleAr: Record<Exclude<Anatomy3DModelType, 'none'>, string> = {
    dental_jaw: 'مجسم الفك والأسنان ثلاثي الأبعاد (3D Dental Arch)',
    facial_anatomy: 'مجسم تشريح الوجه والأعصاب والشرايين (3D Facial Anatomy)',
    cardiac_heart: 'مجسم القلب والحجرات والصمامات والشرايين التاجية (3D Heart)',
    ocular_eye: 'مجسم العين والقرنية والعدسة والشبكية (3D Eye Anatomy)',
    neuro_brain_spine: 'مجسم الدماغ والعمود الفقري والمسارات العصبية (3D Neuro & Spine)',
    surgical_visceral: 'مجسم الأعضاء البطنية والجراحية (3D Visceral Anatomy)',
    orthopedic_msk: 'مجسم مفصل الركبة والأربطة والغضاريف (3D Knee Joint)',
    ent_airway: 'مجسم الجيوب الأنفية والحنجرة (3D ENT & Airway)',
    urology_renal: 'مجسم الكلى والحالبين والمثانة (3D Renal & Urology)',
    obgyn_pelvic: 'مجسم الرحم والمبيضين (3D Pelvic Anatomy)',
  };

  return (
    <div
      className={
        isFullscreen
          ? 'fixed inset-0 z-50 flex flex-col bg-slate-950 text-white'
          : 'overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm'
      }
    >
      {/* Top Toolbar */}
      <div
        className={`flex flex-wrap items-center justify-between gap-2 border-b px-4 py-2.5 ${
          isFullscreen
            ? 'border-slate-800 bg-slate-900'
            : 'border-slate-100 bg-slate-50/90'
        }`}
      >
        <div className="flex items-center gap-2">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-teal-600/15 text-teal-600">
            <Move3d className="h-4 w-4" />
          </div>
          <div>
            <h3 className={`text-xs font-bold ${isFullscreen ? 'text-white' : 'text-slate-900'}`}>
              {modelTitleAr[activeModel]}
            </h3>
            <p className="text-[11px] text-slate-400">
              اسحب بالماوس لتدوير المجسم 360° أو انقر على النقاط التشريحية للتأشير والشرح للمريض
            </p>
          </div>
        </div>

        {/* Controls */}
        <div className="flex flex-wrap items-center gap-1.5">
          {/* التبديل بين الفك وتشريح الوجه لأطباء الأسنان فقط */}
          {secondaryModel && secondaryModel !== 'none' && (
            <div className="flex rounded-lg border border-slate-200 bg-white p-0.5 text-[11px]">
              <button
                type="button"
                onClick={() => setActiveModel(primaryModel as Exclude<Anatomy3DModelType, 'none'>)}
                className={`rounded-md px-2.5 py-1 font-semibold transition ${
                  activeModel === primaryModel
                    ? 'bg-teal-600 text-white'
                    : 'text-slate-600 hover:bg-slate-100'
                }`}
              >
                الفك والأسنان 3D
              </button>
              <button
                type="button"
                onClick={() => setActiveModel(secondaryModel as Exclude<Anatomy3DModelType, 'none'>)}
                className={`rounded-md px-2.5 py-1 font-semibold transition ${
                  activeModel === secondaryModel
                    ? 'bg-teal-600 text-white'
                    : 'text-slate-600 hover:bg-slate-100'
                }`}
              >
                تشريح الوجه 3D
              </button>
            </div>
          )}

          {/* إظهار/إخفاء الشرايين والأعصاب */}
          <button
            type="button"
            onClick={() => setShowVesselsAndNerves((v) => !v)}
            className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-[11px] font-medium text-slate-700 hover:bg-slate-100"
          >
            {showVesselsAndNerves ? <Eye className="h-3.5 w-3.5 text-rose-600" /> : <EyeOff className="h-3.5 w-3.5" />}
            <span>{showVesselsAndNerves ? 'إخفاء الأعصاب/الشرايين' : 'إظهار الأعصاب/الشرايين'}</span>
          </button>

          {/* الرسم الحر */}
          <button
            type="button"
            onClick={() => setDrawMode((d) => !d)}
            className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-[11px] font-medium transition ${
              drawMode
                ? 'border-rose-500 bg-rose-600 text-white'
                : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-100'
            }`}
          >
            <Pencil className="h-3.5 w-3.5" />
            <span>{drawMode ? 'إيقاف الرسم' : 'رسم توضيحي'}</span>
          </button>

          {drawMode && (
            <>
              {['#DC2626', '#0284C7', '#16A34A', '#EAB308'].map((c) => (
                <button
                  key={c}
                  type="button"
                  onClick={() => setPenColor(c)}
                  style={{ backgroundColor: c }}
                  className={`h-5 w-5 rounded-full border-2 ${
                    penColor === c ? 'border-slate-900 scale-110' : 'border-white'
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

          {/* تقريب وتبعيد */}
          <button
            type="button"
            onClick={() => setZoom((z) => Math.min(2.2, +(z + 0.2).toFixed(1)))}
            className="rounded-lg border border-slate-200 bg-white p-1.5 text-slate-700 hover:bg-slate-100"
            title="تقريب"
          >
            <ZoomIn className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={() => setZoom((z) => Math.max(0.6, +(z - 0.2).toFixed(1)))}
            className="rounded-lg border border-slate-200 bg-white p-1.5 text-slate-700 hover:bg-slate-100"
            title="تبعيد"
          >
            <ZoomOut className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={() => {
              setZoom(1);
              targetRotRef.current = { x: 0.15, y: 0.25 };
            }}
            className="rounded-lg border border-slate-200 bg-white p-1.5 text-slate-700 hover:bg-slate-100"
            title="إعادة ضبط الزاوية"
          >
            <RotateCcw className="h-3.5 w-3.5" />
          </button>

          {/* ملء الشاشة */}
          <button
            type="button"
            onClick={() => setIsFullscreen((f) => !f)}
            className="inline-flex items-center gap-1 rounded-lg bg-slate-900 px-2.5 py-1.5 text-[11px] font-semibold text-white hover:bg-slate-800"
          >
            {isFullscreen ? <Minimize2 className="h-3.5 w-3.5" /> : <Maximize2 className="h-3.5 w-3.5" />}
            <span>{isFullscreen ? 'تصغير' : 'ملء الشاشة'}</span>
          </button>
        </div>
      </div>

      {/* Main Viewport + Structures Sidebar */}
      <div className={`grid grid-cols-1 lg:grid-cols-12 ${isFullscreen ? 'flex-1 overflow-hidden' : ''}`}>
        {/* 3D WebGL Canvas Area */}
        <div
          onPointerDown={handle3DPointerDown}
          onPointerMove={handle3DPointerMove}
          onPointerUp={handle3DPointerUp}
          className={`relative flex items-center justify-center bg-slate-950 lg:col-span-8 cursor-grab active:cursor-grabbing ${
            isFullscreen ? 'h-full' : 'h-[360px]'
          }`}
        >
          {/* Three.js WebGL Mount */}
          <div ref={mountRef} className="h-full w-full" />

          {/* Transparent Freehand Drawing Canvas Overlay */}
          <canvas
            ref={drawCanvasRef}
            width={760}
            height={420}
            onMouseDown={startDraw}
            onMouseMove={moveDraw}
            onMouseUp={endDraw}
            onMouseLeave={endDraw}
            className={`absolute inset-0 h-full w-full ${
              drawMode ? 'pointer-events-auto cursor-crosshair' : 'pointer-events-none'
            }`}
          />

          {/* Selected 3D Structure Floating Card */}
          {selectedStructure && (
            <div className="absolute bottom-3 left-3 right-3 rounded-xl border border-teal-500/40 bg-slate-900/95 p-3 text-white shadow-xl backdrop-blur-md">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <span className="rounded bg-teal-500/20 px-2 py-0.5 text-[10px] font-bold text-teal-300">
                    {CATEGORY_LABELS_AR[selectedStructure.category]}
                  </span>
                  <h4 className="mt-1 text-xs font-bold text-white">
                    {selectedStructure.nameAr} — <span className="text-slate-400">{selectedStructure.nameEn}</span>
                  </h4>
                  <p className="text-[11px] text-slate-300">{selectedStructure.descriptionAr}</p>
                </div>

                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    value={pinNoteInput}
                    onChange={(e) => setPinNoteInput(e.target.value)}
                    placeholder="ملاحظة سريرية على هذا الجزء..."
                    className="rounded-lg border border-slate-700 bg-slate-800 px-2.5 py-1.5 text-xs text-white placeholder-slate-400 focus:border-teal-400 focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={handleConfirmPin}
                    className="inline-flex items-center gap-1 rounded-lg bg-teal-600 px-3 py-1.5 text-xs font-bold text-white hover:bg-teal-500"
                  >
                    <MapPin className="h-3.5 w-3.5" />
                    <span>تثبيت</span>
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Right Structures List & Optional Report Attachment */}
        <div
          className={`flex flex-col justify-between border-t p-3.5 lg:col-span-4 lg:border-t-0 lg:border-r ${
            isFullscreen
              ? 'border-slate-800 bg-slate-900 text-slate-100'
              : 'border-slate-100 bg-slate-50/70 text-slate-800'
          }`}
        >
          <div className="space-y-2 overflow-y-auto max-h-[260px]">
            <div className="flex items-center gap-1.5 text-xs font-bold">
              <Layers className="h-3.5 w-3.5 text-teal-600" />
              <span>الأجزاء التشريحية لهذا الاختصاص ({structures.length})</span>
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
                        ? 'border-teal-500 bg-teal-600/15 font-bold'
                        : isFullscreen
                        ? 'border-slate-800 bg-slate-800/70 hover:bg-slate-800'
                        : 'border-slate-200 bg-white hover:border-teal-300'
                    }`}
                  >
                    <div className="flex items-center gap-2">
                      <span
                        className="h-2.5 w-2.5 shrink-0 rounded-full"
                        style={{ backgroundColor: st.color }}
                      />
                      <span>{st.nameAr}</span>
                    </div>
                    <span className="text-[10px] text-slate-400">
                      {isPinned ? 'مثبّت ✓' : CATEGORY_LABELS_AR[st.category]}
                    </span>
                  </button>
                );
              })}
            </div>

            {pins.length > 0 && (
              <div className="pt-2">
                <div className="mb-1 text-[11px] font-bold text-rose-600">
                  التأشيرات المثبتة ({pins.length}):
                </div>
                <div className="space-y-1">
                  {pins.map((p) => (
                    <div
                      key={p.id}
                      className="flex items-center justify-between rounded-lg bg-rose-500/10 px-2.5 py-1.5 text-[11px]"
                    >
                      <span className="truncate font-medium">{p.structureNameAr}</span>
                      <button
                        type="button"
                        onClick={() => onRemovePin(p.id)}
                        className="text-rose-500 hover:text-rose-700 font-bold"
                      >
                        ×
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* Optional Attach to Report Control */}
          <div className="mt-3 border-t border-slate-200/60 pt-3">
            <div className="mb-2 flex items-start gap-1.5 text-[11px] text-slate-500">
              <Info className="mt-0.5 h-3.5 w-3.5 shrink-0 text-teal-600" />
              <span>
                {autoAttachToReport
                  ? 'الإرفاق التلقائي بالتقرير الطبي مفعّل من الإعدادات.'
                  : 'المجسم للشرح الآن؛ يمكنك إرفاق لقطة بالتقرير عند الحاجة.'}
              </span>
            </div>

            {onCaptureSnapshot && (
              <button
                type="button"
                onClick={handleAttachSnapshotToReport}
                className="flex w-full items-center justify-center gap-1.5 rounded-xl bg-teal-600 px-3 py-2 text-xs font-bold text-white shadow-sm transition hover:bg-teal-700"
              >
                {snapshotSavedFeedback ? (
                  <>
                    <CheckCircle2 className="h-4 w-4" />
                    <span>تم إرفاق اللقطة بالتقرير الطبي ✓</span>
                  </>
                ) : (
                  <>
                    <Camera className="h-4 w-4" />
                    <span>إرفاق لقطة الـ 3D بالتقرير الطبي</span>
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
