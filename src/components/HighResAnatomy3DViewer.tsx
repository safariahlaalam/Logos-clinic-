'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import {
  Layers,
  Search,
  Eye,
  EyeOff,
  Crosshair,
  Ruler,
  Scissors,
  RotateCcw,
  Download,
  MapPin,
  GitBranch,
  ShieldAlert,
  Info,
  Baby,
  User,
  Save,
  Trash2,
  CheckCircle2,
} from 'lucide-react';
import {
  ANATOMICAL_LAYERS,
  ANATOMICAL_PATHWAYS,
  ANATOMICAL_STRUCTURES,
  ANATOMY_ASSET_BUNDLES,
  searchAnatomicalStructures,
  type AnatomicalAudience,
  type AnatomicalLayerId,
  type AnatomicalPathway,
  type AnatomyViewMode,
  type ClinicalAnatomyAnnotation,
} from '@/lib/anatomy/anatomyCatalog';
import {
  disposeObject3D,
  loadAnatomyBundle,
  loadAnatomyPart,
  type LoadedAnatomyScene,
} from '@/lib/anatomy/gltfLoader';
import {
  parseStructureIndex,
  partsToLoad,
  searchStructureIndex,
  structureMetaFromIndex,
  type StructureIndexEntry,
} from '@/lib/anatomy/structureIndex';
import {
  applyAnatomyVisualState,
  computeDistanceMm,
  computeFocusCameraTarget,
  type LayerStateMap,
} from '@/lib/anatomy/layerController';
import { ClinicalImagingMprViewer } from '@/components/anatomy/ClinicalImagingMprViewer';

export interface HighResAnatomy3DViewerProps {
  language?: 'ar' | 'en';
  specialtyId?: string;
  activePatientId?: string;
  activePatientName?: string;
  activeConsultationId?: string;
  onAttachSnapshotToCase?: (payload: {
    imageDataUrl: string;
    annotation?: ClinicalAnatomyAnnotation;
  }) => void;
}

function createInitialLayerState(): LayerStateMap {
  return ANATOMICAL_LAYERS.reduce((acc, layer) => {
    acc[layer.id] = { visible: layer.defaultVisible, opacity: 1 };
    return acc;
  }, {} as LayerStateMap);
}

export function HighResAnatomy3DViewer({
  language = 'ar',
  specialtyId,
  activePatientId,
  activePatientName,
  activeConsultationId,
  onAttachSnapshotToCase,
}: HighResAnatomy3DViewerProps) {
  const isAr = language === 'ar';

  // تفعيل نماذج الأطفال تلقائياً إذا كان التخصص المختار هو طب الأطفال
  const [audience, setAudience] = useState<AnatomicalAudience>(
    specialtyId === 'pediatrics' ? 'pediatric' : 'adult'
  );
  const [viewMode, setViewMode] = useState<AnatomyViewMode>('dissection');
  const [activeTab, setActiveTab] = useState<'layers' | 'pathways' | 'annotations'>('layers');

  const availableBundles = useMemo(
    () => ANATOMY_ASSET_BUNDLES.filter((b) => b.audience === audience),
    [audience]
  );

  const [selectedBundleId, setSelectedBundleId] = useState<string>(
    availableBundles[0]?.id || ANATOMY_ASSET_BUNDLES[0].id
  );

  // ضمان تحديث الحزمة عند التبديل بين البالغين والأطفال
  useEffect(() => {
    if (!availableBundles.some((b) => b.id === selectedBundleId) && availableBundles[0]) {
      setSelectedBundleId(availableBundles[0].id);
    }
  }, [availableBundles, selectedBundleId]);

  const activeBundle = useMemo(
    () => availableBundles.find((b) => b.id === selectedBundleId) || availableBundles[0],
    [availableBundles, selectedBundleId]
  );

  // حالات التحكم بالمشهد
  const [layerStates, setLayerStates] = useState<LayerStateMap>(createInitialLayerState);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedStructureId, setSelectedStructureId] = useState<string | null>(null);
  const [isolatedStructureId, setIsolatedStructureId] = useState<string | null>(null);
  const [activePathwayId, setActivePathwayId] = useState<string | null>(null);
  const [explodeFactor, setExplodeFactor] = useState(0);
  const [clipEnabled, setClipEnabled] = useState(false);
  const [clipAxial, setClipAxial] = useState(2.2);
  const [clipSagittal, setClipSagittal] = useState(2.2);

  // أداة القياس
  const [measureMode, setMeasureMode] = useState(false);
  const [measurePoints, setMeasurePoints] = useState<THREE.Vector3[]>([]);
  const [measuredMm, setMeasuredMm] = useState<number | null>(null);

  // أداة الملاحظات السريرية
  const [annotationMode, setAnnotationMode] = useState(false);
  const [pendingPinPos, setPendingPinPos] = useState<[number, number, number] | null>(null);
  const [annotationLabel, setAnnotationLabel] = useState('');
  const [annotationNote, setAnnotationNote] = useState('');
  const [annotationType, setAnnotationType] =
    useState<ClinicalAnatomyAnnotation['annotationType']>('stenosis');
  const [savedAnnotations, setSavedAnnotations] = useState<ClinicalAnatomyAnnotation[]>([]);
  const [savingAnnotation, setSavingAnnotation] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  // حالة التحميل والأداء
  const [isLoadingModel, setIsLoadingModel] = useState(false);
  const [isProxyModel, setIsProxyModel] = useState(false);
  const [loadTimeMs, setLoadTimeMs] = useState<number | null>(null);

  // مراجع Three.js
  const mountRef = useRef<HTMLDivElement | null>(null);
  const rendererRef = useRef<THREE.WebGLRenderer | null>(null);
  const sceneRef = useRef<THREE.Scene | null>(null);
  const cameraRef = useRef<THREE.PerspectiveCamera | null>(null);
  const controlsRef = useRef<OrbitControls | null>(null);
  const loadedSceneRef = useRef<LoadedAnatomyScene | null>(null);
  const markersGroupRef = useRef<THREE.Group | null>(null);
  const clipPlanesRef = useRef<THREE.Plane[]>([
    new THREE.Plane(new THREE.Vector3(0, -1, 0), 2.2),
    new THREE.Plane(new THREE.Vector3(-1, 0, 0), 2.2),
  ]);

  const activePathway: AnatomicalPathway | null = useMemo(
    () => ANATOMICAL_PATHWAYS.find((p) => p.id === activePathwayId) || null,
    [activePathwayId]
  );

  // Models split by system (Z-Anatomy): the names of every structure, and which
  // system files have been started; each loads when its layer is first shown.
  const [structureIndex, setStructureIndex] = useState<StructureIndexEntry[]>([]);
  const [partsVersion, setPartsVersion] = useState(0);
  const [partsLoading, setPartsLoading] = useState(0);
  const [partError, setPartError] = useState<string | null>(null);
  const startedPartsRef = useRef<Set<string>>(new Set());
  const pendingFocusRef = useRef<string | null>(null);
  const isSplitBundle = Boolean(activeBundle?.parts?.length);

  const structureIndexById = useMemo(() => new Map(structureIndex.map((e) => [e.id, e])), [structureIndex]);

  const selectedStructure = useMemo(() => {
    if (!selectedStructureId) return null;
    const fromCatalog = ANATOMICAL_STRUCTURES.find((s) => s.id === selectedStructureId);
    if (fromCatalog) return fromCatalog;
    const fromIndex = structureIndexById.get(selectedStructureId);
    return fromIndex && activeBundle ? structureMetaFromIndex(fromIndex, activeBundle) : null;
  }, [selectedStructureId, structureIndexById, activeBundle]);

  const searchResults = useMemo(() => {
    if (!searchQuery.trim()) return [];
    if (isSplitBundle && activeBundle) {
      return searchStructureIndex(structureIndex, searchQuery, 12).map((e) => structureMetaFromIndex(e, activeBundle));
    }
    return searchAnatomicalStructures(searchQuery, { audience }).slice(0, 8);
  }, [searchQuery, audience, isSplitBundle, structureIndex, activeBundle]);

  useEffect(() => {
    setStructureIndex([]);
    const path = activeBundle?.structureIndexPath;
    if (!path) return;
    const controller = new AbortController();
    fetch(path, { signal: controller.signal })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => setStructureIndex(parseStructureIndex(data)))
      .catch(() => {});
    return () => controller.abort();
  }, [activeBundle]);

  // جلب الملاحظات المحفوظة من الخادم
  useEffect(() => {
    const controller = new AbortController();
    const qs = activePatientId ? `?patientId=${encodeURIComponent(activePatientId)}` : '';
    fetch(`/api/anatomy-models${qs}`, { signal: controller.signal })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (data?.ok && Array.isArray(data.annotations)) {
          setSavedAnnotations(data.annotations);
        }
      })
      .catch(() => {
        // تجاهل في حال عدم توفر جلسة أثناء المعاينة
      });
    return () => controller.abort();
  }, [activePatientId]);

  // تهيئة مشهد Three.js الأساسي مرة واحدة عند الدخول لوضع ثلاثي الأبعاد
  useEffect(() => {
    if (viewMode === 'xray' || viewMode === 'mri' || viewMode === 'ct') return;
    const container = mountRef.current;
    if (!container) return;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color('#0B1120');

    const width = container.clientWidth || 720;
    const height = container.clientHeight || 520;

    const camera = new THREE.PerspectiveCamera(42, width / height, 0.05, 100);
    camera.position.set(0, 0.4, 4.4);

    const renderer = new THREE.WebGLRenderer({
      antialias: true,
      preserveDrawingBuffer: true, // مطلوب لتصدير صورة PNG للملف السريري
      powerPreference: 'high-performance',
    });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(width, height);
    renderer.localClippingEnabled = true;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.15;

    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.07;
    controls.minDistance = 0.9;
    controls.maxDistance = 12;

    // إضاءة طبية احترافية متعددة الاتجاهات
    const hemiLight = new THREE.HemisphereLight('#e0f2fe', '#0f172a', 1.15);
    const keyLight = new THREE.DirectionalLight('#ffffff', 1.4);
    keyLight.position.set(4, 6, 5);
    const rimLight = new THREE.DirectionalLight('#38bdf8', 0.65);
    rimLight.position.set(-5, 2, -4);
    scene.add(hemiLight, keyLight, rimLight);

    const markersGroup = new THREE.Group();
    markersGroup.name = 'clinical_markers_group';
    scene.add(markersGroup);

    sceneRef.current = scene;
    cameraRef.current = camera;
    rendererRef.current = renderer;
    controlsRef.current = controls;
    markersGroupRef.current = markersGroup;

    let frameId = 0;
    const animate = () => {
      frameId = requestAnimationFrame(animate);
      controls.update();
      renderer.render(scene, camera);
    };
    animate();

    const resizeObserver = new ResizeObserver(() => {
      if (!container || !rendererRef.current || !cameraRef.current) return;
      const w = container.clientWidth || 720;
      const h = container.clientHeight || 520;
      cameraRef.current.aspect = w / h;
      cameraRef.current.updateProjectionMatrix();
      rendererRef.current.setSize(w, h);
    });
    resizeObserver.observe(container);

    return () => {
      cancelAnimationFrame(frameId);
      resizeObserver.disconnect();
      controls.dispose();
      if (loadedSceneRef.current) {
        scene.remove(loadedSceneRef.current.root);
        disposeObject3D(loadedSceneRef.current.root);
        loadedSceneRef.current = null;
      }
      disposeObject3D(markersGroup);
      renderer.dispose();
      rendererRef.current = null;
      sceneRef.current = null;
    };
  }, [viewMode]);

  // تحميل الحزمة التشريحية المختارة بشكل كسول مع إلغاء الطلبات السابقة
  useEffect(() => {
    if (viewMode === 'xray' || viewMode === 'mri' || viewMode === 'ct') return;
    if (!sceneRef.current || !activeBundle) return;

    const controller = new AbortController();
    setIsLoadingModel(true);

    loadAnatomyBundle(activeBundle, controller.signal)
      .then((loaded) => {
        if (controller.signal.aborted || !sceneRef.current) {
          disposeObject3D(loaded.root);
          return;
        }
        if (loadedSceneRef.current) {
          sceneRef.current.remove(loadedSceneRef.current.root);
          disposeObject3D(loadedSceneRef.current.root);
        }
        sceneRef.current.add(loaded.root);
        loadedSceneRef.current = loaded;
        startedPartsRef.current = new Set();
        setPartError(null);
        setIsProxyModel(loaded.isStructuredProxy);
        setLoadTimeMs(loaded.loadTimeMs);
        setPartsVersion((v) => v + 1);
        setIsLoadingModel(false);
      })
      .catch(() => {
        if (!controller.signal.aborted) setIsLoadingModel(false);
      });

    return () => controller.abort();
  }, [activeBundle, viewMode]);

  // Split models: load each system the first time its layer is shown.
  useEffect(() => {
    const loaded = loadedSceneRef.current;
    if (!loaded?.content || !activeBundle?.parts || loaded.assetId !== activeBundle.id) return;
    const visible = new Set(
      (Object.keys(layerStates) as AnatomicalLayerId[]).filter(
        (id) => layerStates[id].visible || (viewMode === 'surface' && id === 'skin')
      )
    );
    const pending = pendingFocusRef.current ? structureIndexById.get(pendingFocusRef.current) : undefined;
    if (pending) visible.add(pending.layer);
    const todo = partsToLoad(activeBundle.parts, visible, startedPartsRef.current);
    for (const part of todo) {
      startedPartsRef.current.add(part.id);
      setPartsLoading((n) => n + 1);
      loadAnatomyPart(loaded, part)
        .then(() => {
          if (loadedSceneRef.current !== loaded) return;
          setPartsVersion((v) => v + 1);
          const focusId = pendingFocusRef.current;
          if (focusId && loaded.structureMeshes.has(focusId)) {
            pendingFocusRef.current = null;
            requestAnimationFrame(() => focusOnStructure(focusId));
          }
        })
        .catch(() => {
          startedPartsRef.current.delete(part.id);
          if (loadedSceneRef.current === loaded) {
            setPartError(isAr ? `تعذّر تحميل ملف ${part.id}` : `Could not load the ${part.id} model`);
          }
        })
        .finally(() => setPartsLoading((n) => n - 1));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [layerStates, viewMode, partsVersion, activeBundle, structureIndexById, selectedStructureId]);

  // تحديث الحالة البصرية (الطبقات، العزل، المسار، التفجير، القص)
  useEffect(() => {
    const loaded = loadedSceneRef.current;
    if (!loaded) return;

    clipPlanesRef.current[0].constant = clipAxial;
    clipPlanesRef.current[1].constant = clipSagittal;
    const activePlanes = clipEnabled ? clipPlanesRef.current : [];

    // في وضع Surface نظهر طبقة الجلد تلقائياً
    const effectiveLayerStates: LayerStateMap =
      viewMode === 'surface'
        ? { ...layerStates, skin: { visible: true, opacity: 0.92 } }
        : layerStates;

    applyAnatomyVisualState({
      structureMeshes: loaded.structureMeshes,
      layerStates: effectiveLayerStates,
      selectedStructureId,
      isolatedStructureId,
      activePathway,
      explodeFactor,
      clippingPlanes: activePlanes,
    });
  }, [
    layerStates,
    selectedStructureId,
    isolatedStructureId,
    activePathway,
    explodeFactor,
    clipEnabled,
    clipAxial,
    clipSagittal,
    viewMode,
    loadTimeMs,
    partsVersion,
  ]);

  // رسم دبابيس الملاحظات السريرية ونقاط القياس على المشهد
  useEffect(() => {
    const group = markersGroupRef.current;
    if (!group) return;
    disposeObject3D(group);
    group.clear();

    // دبابيس الملاحظات المحفوظة للحزمة الحالية
    savedAnnotations
      .filter((a) => !a.assetId || a.assetId === activeBundle?.id)
      .forEach((ann) => {
        const pin = new THREE.Mesh(
          new THREE.SphereGeometry(0.055, 16, 16),
          new THREE.MeshBasicMaterial({
            color: ann.annotationType === 'stenosis' || ann.annotationType === 'lesion'
              ? '#ef4444'
              : '#06b6d4',
          })
        );
        pin.position.set(...ann.position);
        group.add(pin);
      });

    if (pendingPinPos) {
      const pendingPin = new THREE.Mesh(
        new THREE.SphereGeometry(0.065, 16, 16),
        new THREE.MeshBasicMaterial({ color: '#f59e0b' })
      );
      pendingPin.position.set(...pendingPinPos);
      group.add(pendingPin);
    }

    // خط ونقاط القياس بالمليمتر
    if (measurePoints.length > 0) {
      measurePoints.forEach((pt) => {
        const dot = new THREE.Mesh(
          new THREE.SphereGeometry(0.04, 12, 12),
          new THREE.MeshBasicMaterial({ color: '#10b981' })
        );
        dot.position.copy(pt);
        group.add(dot);
      });
      if (measurePoints.length === 2) {
        const lineGeom = new THREE.BufferGeometry().setFromPoints(measurePoints);
        const lineMat = new THREE.LineBasicMaterial({ color: '#10b981' });
        group.add(new THREE.Line(lineGeom, lineMat));
      }
    }
  }, [savedAnnotations, pendingPinPos, measurePoints, activeBundle]);

  // التركيز البصري السلس على تركيب محدد
  const focusOnStructure = useCallback((structureId: string) => {
    const loaded = loadedSceneRef.current;
    const camera = cameraRef.current;
    const controls = controlsRef.current;
    if (!loaded || !camera || !controls) return;

    const meshes = loaded.structureMeshes.get(structureId);
    if (!meshes || meshes.length === 0) return;

    const focus = computeFocusCameraTarget(meshes, camera.position);
    if (focus) {
      camera.position.copy(focus.position);
      controls.target.copy(focus.target);
      controls.update();
    }
  }, []);

  // التقاط النقرات على التراكيب ثلاثية الأبعاد (Raycasting)
  const handleCanvasClick = (event: React.MouseEvent<HTMLDivElement>) => {
    const container = mountRef.current;
    const camera = cameraRef.current;
    const loaded = loadedSceneRef.current;
    if (!container || !camera || !loaded) return;

    const rect = container.getBoundingClientRect();
    const pointer = new THREE.Vector2(
      ((event.clientX - rect.left) / rect.width) * 2 - 1,
      -((event.clientY - rect.top) / rect.height) * 2 + 1
    );

    const raycaster = new THREE.Raycaster();
    raycaster.setFromCamera(pointer, camera);

    const visibleMeshes: THREE.Mesh[] = [];
    loaded.structureMeshes.forEach((list) => {
      list.forEach((m) => {
        if (m.visible) visibleMeshes.push(m);
      });
    });

    const hits = raycaster.intersectObjects(visibleMeshes, false);
    if (hits.length === 0) return;

    const firstHit = hits[0];
    const hitStructureId = String(firstHit.object.userData.structureId || '');
    setSelectedStructureId(hitStructureId);

    // وضع القياس
    if (measureMode) {
      const nextPoints = measurePoints.length >= 2 ? [firstHit.point.clone()] : [...measurePoints, firstHit.point.clone()];
      setMeasurePoints(nextPoints);
      setMeasuredMm(nextPoints.length === 2 ? computeDistanceMm(nextPoints[0], nextPoints[1], loaded.mmPerUnit) : null);
      return;
    }

    // وضع تثبيت ملاحظة سريرية
    if (annotationMode) {
      setPendingPinPos([
        Number(firstHit.point.x.toFixed(3)),
        Number(firstHit.point.y.toFixed(3)),
        Number(firstHit.point.z.toFixed(3)),
      ]);
      setActiveTab('annotations');
    }
  };

  // وضعيات الكاميرا السريعة
  const setCameraPreset = (preset: 'anterior' | 'posterior' | 'left' | 'right' | 'superior') => {
    const camera = cameraRef.current;
    const controls = controlsRef.current;
    if (!camera || !controls) return;
    const positions: Record<typeof preset, [number, number, number]> = {
      anterior: [0, 0.3, 4.4],
      posterior: [0, 0.3, -4.4],
      left: [4.4, 0.3, 0],
      right: [-4.4, 0.3, 0],
      superior: [0, 4.6, 0.1],
    };
    camera.position.set(...positions[preset]);
    controls.target.set(0, 0, 0);
    controls.update();
  };

  const handleResetView = () => {
    setLayerStates(createInitialLayerState());
    setIsolatedStructureId(null);
    setActivePathwayId(null);
    setExplodeFactor(0);
    setClipEnabled(false);
    setMeasurePoints([]);
    setMeasuredMm(null);
    setCameraPreset('anterior');
  };

  const handleExportSnapshot = () => {
    const renderer = rendererRef.current;
    if (!renderer) return;
    const dataUrl = renderer.domElement.toDataURL('image/png');
    const a = document.createElement('a');
    a.href = dataUrl;
    a.download = `logos-anatomy-${activeBundle?.id || 'scene'}.png`;
    a.click();
    if (onAttachSnapshotToCase) {
      onAttachSnapshotToCase({ imageDataUrl: dataUrl });
    }
  };

  const handleSaveAnnotation = async () => {
    if (!selectedStructureId || !annotationLabel.trim() || !pendingPinPos) return;
    setSavingAnnotation(true);
    setStatusMessage(null);

    try {
      const camPos = cameraRef.current?.position;
      const targetPos = controlsRef.current?.target;

      const res = await fetch('/api/anatomy-models', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          patientId: activePatientId,
          consultationId: activeConsultationId,
          assetId: activeBundle?.id,
          structureId: selectedStructureId,
          structureName: selectedStructure
            ? `${selectedStructure.nameEn} (${selectedStructure.nameAr})`
            : selectedStructureId,
          label: annotationLabel.trim(),
          note: annotationNote.trim(),
          annotationType,
          position: pendingPinPos,
          cameraPosition: camPos ? [camPos.x, camPos.y, camPos.z] : [0, 0.4, 4.4],
          cameraTarget: targetPos ? [targetPos.x, targetPos.y, targetPos.z] : [0, 0, 0],
        }),
      });

      const data = await res.json();
      if (data?.ok && data.annotation) {
        setSavedAnnotations((prev) => [...prev, data.annotation]);
        setAnnotationLabel('');
        setAnnotationNote('');
        setPendingPinPos(null);
        setAnnotationMode(false);
        setStatusMessage(
          isAr
            ? 'تم حفظ الملاحظة التشريحية وإرفاقها بنجاح (ملاحظة طبيب وليست تشخيصاً تلقائياً).'
            : 'Clinical annotation saved and attached successfully.'
        );
        if (onAttachSnapshotToCase && rendererRef.current) {
          onAttachSnapshotToCase({
            imageDataUrl: rendererRef.current.domElement.toDataURL('image/png'),
            annotation: data.annotation,
          });
        }
      }
    } catch {
      setStatusMessage(
        isAr ? 'تعذر حفظ الملاحظة على الخادم حالياً.' : 'Failed to save annotation.'
      );
    } finally {
      setSavingAnnotation(false);
    }
  };

  const handleDeleteAnnotation = async (id: string) => {
    try {
      await fetch('/api/anatomy-models', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'delete_annotation', annotationId: id }),
      });
      setSavedAnnotations((prev) => prev.filter((a) => a.id !== id));
    } catch {
      // ignore
    }
  };

  const isClinicalImagingMode = viewMode === 'xray' || viewMode === 'mri' || viewMode === 'ct';

  return (
    <section
      dir={isAr ? 'rtl' : 'ltr'}
      className="flex flex-col gap-4 rounded-2xl border border-slate-700/70 bg-[#0B1120] p-4 text-slate-100 shadow-clinical-lg"
    >
      {/* الترويسة الرئيسية: الاسم الرسمي للقسم + التمييز بين البالغين والأطفال + أوضاع العرض */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800 pb-3">
        <div>
          <div className="flex items-center gap-2">
            <h2 className="text-lg font-bold text-slate-100">
              {isAr ? 'التشريح والنماذج التشريحية' : 'Anatomy & Anatomical Models'}
            </h2>
            <span className="rounded-full border border-violet-500/40 bg-violet-500/15 px-2.5 py-0.5 text-[11px] font-semibold text-violet-300">
              {audience === 'pediatric'
                ? isAr ? 'أطلس طب الأطفال التعليمي' : 'Pediatric Educational Atlas'
                : isAr ? 'أطلس البالغين التعليمي' : 'Adult Educational Atlas'}
            </span>
          </div>
          <p className="mt-0.5 text-xs text-slate-400">
            {isAr
              ? 'أطلس تعليمي تفاعلي منفصل التراكيب — لا يمثل تشريح مريض محدد إلا عند تحميل صور سريرية حقيقية.'
              : 'Interactive educational anatomical atlas — never implies patient-specific anatomy unless real clinical imaging is loaded.'}
          </p>
        </div>

        {/* التبديل بين البالغين والأطفال */}
        <div className="flex items-center gap-2">
          <div className="flex rounded-xl border border-slate-700 bg-slate-900 p-1 text-xs">
            <button
              type="button"
              onClick={() => setAudience('adult')}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 font-semibold transition ${
                audience === 'adult'
                  ? 'bg-gradient-to-r from-violet-600 to-indigo-600 text-white'
                  : 'text-slate-300 hover:text-white'
              }`}
            >
              <User className="h-3.5 w-3.5" />
              {isAr ? 'بالغين' : 'Adult'}
            </button>
            <button
              type="button"
              onClick={() => setAudience('pediatric')}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 font-semibold transition ${
                audience === 'pediatric'
                  ? 'bg-gradient-to-r from-cyan-600 to-teal-600 text-white'
                  : 'text-slate-300 hover:text-white'
              }`}
            >
              <Baby className="h-3.5 w-3.5" />
              {isAr ? 'طب الأطفال' : 'Pediatrics'}
            </button>
          </div>
        </div>
      </div>

      {/* شريط أوضاع العرض + اختيار الحزمة التشريحية + البحث */}
      <div className="grid grid-cols-1 gap-3 lg:grid-cols-12">
        <div className="flex flex-wrap items-center gap-1.5 lg:col-span-5">
          {(
            [
              { id: 'surface', ar: 'سطحي', en: 'Surface' },
              { id: 'dissection', ar: 'تشريح طبقي', en: 'Dissection' },
              { id: 'xray', ar: 'X-Ray حقيقي', en: 'Real X-Ray' },
              { id: 'ct', ar: 'CT (MPR)', en: 'Real CT' },
              { id: 'mri', ar: 'MRI (MPR)', en: 'Real MRI' },
            ] as const
          ).map((mode) => (
            <button
              key={mode.id}
              type="button"
              onClick={() => setViewMode(mode.id)}
              className={`rounded-xl px-3 py-1.5 text-xs font-semibold transition ${
                viewMode === mode.id
                  ? 'bg-gradient-to-r from-violet-600 to-indigo-600 text-white shadow'
                  : 'border border-slate-700 bg-slate-900 text-slate-300 hover:border-slate-500'
              }`}
            >
              {isAr ? mode.ar : mode.en}
            </button>
          ))}
        </div>

        {/* اختيار المنطقة/الحزمة المعيارية */}
        <div className="lg:col-span-3">
          <select
            value={selectedBundleId}
            onChange={(e) => setSelectedBundleId(e.target.value)}
            disabled={isClinicalImagingMode}
            className="w-full rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 text-xs text-slate-100 outline-none focus:border-violet-500 disabled:opacity-50"
          >
            {availableBundles.map((bundle) => (
              <option key={bundle.id} value={bundle.id}>
                {isAr ? bundle.titleAr : bundle.titleEn}
              </option>
            ))}
          </select>
        </div>

        {/* البحث التشريحي بالعربية والإنجليزية واللاتينية والاختصارات */}
        <div className="relative lg:col-span-4">
          <Search className="pointer-events-none absolute top-2.5 h-4 w-4 text-slate-400 ltr:left-3 rtl:right-3" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder={
              isSplitBundle
                ? isAr
                  ? `ابحث في ${structureIndex.length.toLocaleString('en-US')} تركيباً بالاسم الإنجليزي (مثال: femoral nerve)...`
                  : `Search ${structureIndex.length.toLocaleString('en-US')} structures by English name (e.g., femoral nerve)...`
                : isAr
                ? 'ابحث بالاسم العربي أو الإنجليزي أو اللاتيني (مثال: LAD، الوركي)...'
                : 'Search English, Latin, Arabic, or abbreviation (e.g., LAD, Sciatic)...'
            }
            className="w-full rounded-xl border border-slate-700 bg-slate-900 py-2 text-xs text-slate-100 outline-none focus:border-cyan-500 ltr:pl-9 ltr:pr-3 rtl:pl-3 rtl:pr-9"
          />
          {searchResults.length > 0 && (
            <div className="absolute z-30 mt-1 max-h-60 w-full overflow-y-auto rounded-xl border border-slate-700 bg-slate-900 p-1 shadow-xl">
              {searchResults.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    setSelectedStructureId(item.id);
                    setSearchQuery('');
                    if (loadedSceneRef.current?.structureMeshes.has(item.id)) {
                      focusOnStructure(item.id);
                    } else if (isSplitBundle) {
                      // Its system is not loaded yet: show its layer and focus once loaded.
                      pendingFocusRef.current = item.id;
                      setLayerStates((prev) => ({ ...prev, [item.layer]: { ...prev[item.layer], visible: true } }));
                    }
                  }}
                  className="flex w-full items-center justify-between rounded-lg px-2.5 py-2 text-start text-xs hover:bg-slate-800"
                >
                  <div>
                    <div className="font-semibold text-slate-100">
                      {isAr ? item.nameAr : item.nameEn}
                    </div>
                    <div className="text-[11px] text-slate-400">
                      {item.nameLa ? (
                        <>
                          {item.nameEn} · <span className="italic">{item.nameLa}</span>
                        </>
                      ) : (
                        item.system
                      )}
                    </div>
                  </div>
                  <span className="rounded bg-slate-800 px-1.5 py-0.5 text-[10px] text-cyan-300">
                    {item.abbreviations[0] ||
                      (isAr ? ANATOMICAL_LAYERS.find((l) => l.id === item.layer)?.nameAr : ANATOMICAL_LAYERS.find((l) => l.id === item.layer)?.nameEn) ||
                      item.layer}
                  </span>
                </button>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* الجسم الرئيسي: العارض + اللوحة الجانبية */}
      {isClinicalImagingMode ? (
        <ClinicalImagingMprViewer modality={viewMode} language={language} />
      ) : (
        <div className="grid grid-cols-1 gap-4 xl:grid-cols-12">
          {/* مساحة العرض ثلاثية الأبعاد */}
          <div className="flex flex-col gap-3 xl:col-span-8">
            <div className="relative h-[500px] overflow-hidden rounded-2xl border border-slate-800 bg-[#0B1120]">
              <div
                ref={mountRef}
                onClick={handleCanvasClick}
                className="h-full w-full cursor-grab active:cursor-grabbing"
              />

              {/* شارات الحالة العلوية */}
              <div className="pointer-events-none absolute top-3 flex flex-wrap items-center gap-2 ltr:left-3 rtl:right-3">
                <span className="rounded-lg bg-slate-950/80 px-2.5 py-1 text-[11px] font-medium text-cyan-300 backdrop-blur">
                  {isSplitBundle
                    ? isAr
                      ? `Z-Anatomy · ${(loadedSceneRef.current?.structureMeshes.size ?? 0).toLocaleString('en-US')} تركيب محمّل${partsLoading > 0 ? ' · جاري تحميل جهاز…' : ''}`
                      : `Z-Anatomy · ${(loadedSceneRef.current?.structureMeshes.size ?? 0).toLocaleString('en-US')} structures loaded${partsLoading > 0 ? ' · loading a system…' : ''}`
                    : isProxyModel
                    ? isAr
                      ? 'وضع التحقق الهيكلي (أضف ملف GLB المرخص في public/models/anatomy)'
                      : 'Modular Verification Proxy (place licensed GLB in public/models/anatomy)'
                    : isAr
                    ? `نموذج GLB عالي الدقة (${loadTimeMs ?? 0}ms)`
                    : `High-Res GLB Loaded (${loadTimeMs ?? 0}ms)`}
                </span>
                {partError && (
                  <span className="rounded-lg bg-red-950/90 px-2.5 py-1 text-[11px] font-bold text-red-300">{partError}</span>
                )}
                {measuredMm !== null && (
                  <span className="rounded-lg bg-emerald-950/90 px-2.5 py-1 text-[11px] font-bold text-emerald-300">
                    {isAr ? `المسافة: ${measuredMm} ملم` : `Distance: ${measuredMm} mm`}
                  </span>
                )}
              </div>

              {isLoadingModel && (
                <div className="absolute inset-0 flex items-center justify-center bg-slate-950/70 backdrop-blur-sm">
                  <div className="rounded-xl border border-slate-700 bg-slate-900 px-4 py-2 text-xs font-semibold text-cyan-300">
                    {isAr ? 'جاري تحميل النظام التشريحي وفك ضغط Draco...' : 'Loading anatomical bundle & Draco mesh...'}
                  </div>
                </div>
              )}

              {/* بطاقة التركيب المحدد */}
              {selectedStructure && (
                <div className="absolute bottom-3 max-w-sm rounded-xl border border-slate-700 bg-slate-950/90 p-3 text-xs backdrop-blur ltr:left-3 rtl:right-3">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="font-bold text-cyan-300">
                        {isAr ? selectedStructure.nameAr : selectedStructure.nameEn}
                      </div>
                      <div className="text-[11px] text-slate-400">
                        {selectedStructure.nameLa ? (
                          <>
                            {selectedStructure.nameEn} — <span className="italic">{selectedStructure.nameLa}</span>
                          </>
                        ) : (
                          `${selectedStructure.system} · ${
                            (isAr
                              ? ANATOMICAL_LAYERS.find((l) => l.id === selectedStructure.layer)?.nameAr
                              : ANATOMICAL_LAYERS.find((l) => l.id === selectedStructure.layer)?.nameEn) ?? ''
                          }`
                        )}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        setIsolatedStructureId((prev) =>
                          prev === selectedStructure.id ? null : selectedStructure.id
                        )
                      }
                      className={`rounded-lg px-2 py-1 text-[11px] font-semibold ${
                        isolatedStructureId === selectedStructure.id
                          ? 'bg-violet-600 text-white'
                          : 'bg-slate-800 text-slate-200 hover:bg-slate-700'
                      }`}
                    >
                      {isolatedStructureId === selectedStructure.id
                        ? isAr ? 'إلغاء العزل' : 'Un-isolate'
                        : isAr ? 'عزل' : 'Isolate'}
                    </button>
                  </div>
                  {(isAr ? selectedStructure.clinicalSummaryAr : selectedStructure.clinicalSummaryEn) && (
                    <p className="mt-1.5 text-[11px] leading-relaxed text-slate-300">
                      {isAr ? selectedStructure.clinicalSummaryAr : selectedStructure.clinicalSummaryEn}
                    </p>
                  )}
                  <div className="mt-2 flex items-center gap-1.5 text-[10px] text-slate-400">
                    <Info className="h-3 w-3 text-violet-400" />
                    <span>
                      {selectedStructure.license.sourceName} ({selectedStructure.license.licenseType})
                    </span>
                  </div>
                </div>
              )}
            </div>

            {isSplitBundle && activeBundle?.license.sourceName === 'Z-Anatomy' && (
              <p className="text-[10px] leading-relaxed text-slate-500" dir="ltr" data-testid="anatomy-attribution">
                3D models:{' '}
                <a href="https://github.com/LluisV/Z-Anatomy" target="_blank" rel="noopener noreferrer" className="underline">
                  Z-Anatomy
                </a>{' '}
                by Lluís Vinent Juanico and contributors, based on BodyParts3D © DBCLS (CC BY-SA 2.1 JP). Adapted (converted,
                simplified, labels removed) and shared under{' '}
                <a href="https://creativecommons.org/licenses/by-sa/4.0/" target="_blank" rel="noopener noreferrer" className="underline">
                  CC BY-SA 4.0
                </a>
                .
              </p>
            )}

            {/* شريط الأدوات التشريحية السفلي */}
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-800 bg-slate-900/90 p-2.5 text-xs">
              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    setMeasureMode((v) => !v);
                    setAnnotationMode(false);
                    setMeasurePoints([]);
                    setMeasuredMm(null);
                  }}
                  className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 font-semibold ${
                    measureMode ? 'bg-emerald-600 text-white' : 'bg-slate-800 text-slate-200 hover:bg-slate-700'
                  }`}
                >
                  <Ruler className="h-3.5 w-3.5" />
                  {isAr ? 'قياس' : 'Measure'}
                </button>

                <button
                  type="button"
                  onClick={() => setClipEnabled((v) => !v)}
                  className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 font-semibold ${
                    clipEnabled ? 'bg-violet-600 text-white' : 'bg-slate-800 text-slate-200 hover:bg-slate-700'
                  }`}
                >
                  <Scissors className="h-3.5 w-3.5" />
                  {isAr ? 'مقطع عرضي' : 'Clip Planes'}
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setAnnotationMode((v) => !v);
                    setMeasureMode(false);
                  }}
                  className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 font-semibold ${
                    annotationMode ? 'bg-amber-600 text-white' : 'bg-slate-800 text-slate-200 hover:bg-slate-700'
                  }`}
                >
                  <MapPin className="h-3.5 w-3.5" />
                  {isAr ? 'تحديد آفة/ملاحظة' : 'Annotate'}
                </button>

                <button
                  type="button"
                  onClick={handleExportSnapshot}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-slate-800 px-2.5 py-1.5 font-semibold text-slate-200 hover:bg-slate-700"
                >
                  <Download className="h-3.5 w-3.5" />
                  {isAr ? 'تصدير صورة' : 'Export PNG'}
                </button>

                <button
                  type="button"
                  onClick={handleResetView}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-slate-800 px-2.5 py-1.5 font-semibold text-slate-200 hover:bg-slate-700"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  {isAr ? 'إعادة ضبط' : 'Reset'}
                </button>
              </div>

              {/* زوايا الكاميرا السريعة */}
              <div className="flex items-center gap-1">
                {(['anterior', 'posterior', 'left', 'right', 'superior'] as const).map((p) => (
                  <button
                    key={p}
                    type="button"
                    onClick={() => setCameraPreset(p)}
                    className="rounded-md bg-slate-800 px-2 py-1 text-[11px] text-slate-300 hover:bg-slate-700"
                  >
                    {p.slice(0, 3).toUpperCase()}
                  </button>
                ))}
              </div>
            </div>

            {/* شريط التحكم بالتفجير التشريحي ومستويات القص */}
            <div className="grid grid-cols-1 gap-3 rounded-xl border border-slate-800 bg-slate-900/70 p-3 text-xs md:grid-cols-3">
              <div>
                <div className="mb-1 flex justify-between text-[11px] text-slate-300">
                  <span>{isAr ? 'تفجير الطبقات (Explode)' : 'Explode View'}</span>
                  <span>{Math.round(explodeFactor * 100)}%</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={1}
                  step={0.05}
                  value={explodeFactor}
                  onChange={(e) => setExplodeFactor(Number(e.target.value))}
                  className="w-full accent-violet-500"
                />
              </div>

              <div>
                <div className="mb-1 flex justify-between text-[11px] text-slate-300">
                  <span>{isAr ? 'قص محوري (Axial Clip)' : 'Axial Clip'}</span>
                  <span>{clipAxial.toFixed(1)}</span>
                </div>
                <input
                  type="range"
                  min={-2}
                  max={2.2}
                  step={0.1}
                  disabled={!clipEnabled}
                  value={clipAxial}
                  onChange={(e) => setClipAxial(Number(e.target.value))}
                  className="w-full accent-cyan-500 disabled:opacity-40"
                />
              </div>

              <div>
                <div className="mb-1 flex justify-between text-[11px] text-slate-300">
                  <span>{isAr ? 'قص سهمي (Sagittal Clip)' : 'Sagittal Clip'}</span>
                  <span>{clipSagittal.toFixed(1)}</span>
                </div>
                <input
                  type="range"
                  min={-2}
                  max={2.2}
                  step={0.1}
                  disabled={!clipEnabled}
                  value={clipSagittal}
                  onChange={(e) => setClipSagittal(Number(e.target.value))}
                  className="w-full accent-cyan-500 disabled:opacity-40"
                />
              </div>
            </div>
          </div>

          {/* اللوحة الجانبية: الطبقات الـ 10 | المسارات | الملاحظات السريرية */}
          <div className="flex flex-col rounded-2xl border border-slate-800 bg-slate-900/80 p-3 xl:col-span-4">
            <div className="mb-3 grid grid-cols-3 gap-1 rounded-xl bg-slate-950 p-1 text-xs">
              <button
                type="button"
                onClick={() => setActiveTab('layers')}
                className={`inline-flex items-center justify-center gap-1 rounded-lg py-1.5 font-semibold ${
                  activeTab === 'layers' ? 'bg-violet-600 text-white' : 'text-slate-400'
                }`}
              >
                <Layers className="h-3.5 w-3.5" />
                {isAr ? 'الطبقات' : 'Layers'}
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('pathways')}
                className={`inline-flex items-center justify-center gap-1 rounded-lg py-1.5 font-semibold ${
                  activeTab === 'pathways' ? 'bg-violet-600 text-white' : 'text-slate-400'
                }`}
              >
                <GitBranch className="h-3.5 w-3.5" />
                {isAr ? 'المسارات' : 'Pathways'}
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('annotations')}
                className={`inline-flex items-center justify-center gap-1 rounded-lg py-1.5 font-semibold ${
                  activeTab === 'annotations' ? 'bg-violet-600 text-white' : 'text-slate-400'
                }`}
              >
                <MapPin className="h-3.5 w-3.5" />
                {isAr ? 'الملاحظات' : 'Notes'}
              </button>
            </div>

            {/* تبويب الطبقات العشر */}
            {activeTab === 'layers' && (
              <div className="flex-1 space-y-2 overflow-y-auto pr-1">
                {ANATOMICAL_LAYERS.map((layer) => {
                  const st = layerStates[layer.id];
                  return (
                    <div
                      key={layer.id}
                      className="rounded-xl border border-slate-800 bg-slate-950/70 p-2.5 text-xs"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <button
                          type="button"
                          onClick={() =>
                            setLayerStates((prev) => ({
                              ...prev,
                              [layer.id]: { ...prev[layer.id], visible: !prev[layer.id].visible },
                            }))
                          }
                          className="flex items-center gap-2 text-start font-semibold text-slate-200"
                        >
                          {st.visible ? (
                            <Eye className="h-4 w-4 text-cyan-400" />
                          ) : (
                            <EyeOff className="h-4 w-4 text-slate-500" />
                          )}
                          <span>
                            {layer.order}. {isAr ? layer.nameAr : layer.nameEn}
                          </span>
                        </button>
                        <span className="font-mono text-[10px] text-slate-400">
                          {Math.round(st.opacity * 100)}%
                        </span>
                      </div>
                      {st.visible && (
                        <input
                          type="range"
                          min={0.15}
                          max={1}
                          step={0.05}
                          value={st.opacity}
                          onChange={(e) =>
                            setLayerStates((prev) => ({
                              ...prev,
                              [layer.id]: { ...prev[layer.id], opacity: Number(e.target.value) },
                            }))
                          }
                          className="mt-2 w-full accent-cyan-500"
                        />
                      )}
                    </div>
                  );
                })}
              </div>
            )}

            {/* تبويب مستكشف المسارات التشريحية */}
            {activeTab === 'pathways' && (
              <div className="flex-1 space-y-2.5 overflow-y-auto pr-1 text-xs">
                {ANATOMICAL_PATHWAYS.map((pw) => {
                  const isActive = activePathwayId === pw.id;
                  return (
                    <div
                      key={pw.id}
                      className={`rounded-xl border p-3 transition ${
                        isActive
                          ? 'border-violet-500 bg-violet-950/30'
                          : 'border-slate-800 bg-slate-950/60'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <div className="font-bold text-slate-100">
                            {isAr ? pw.nameAr : pw.nameEn}
                          </div>
                          <div className="text-[11px] italic text-slate-400">{pw.nameLa}</div>
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            const nextId = isActive ? null : pw.id;
                            setActivePathwayId(nextId);
                            if (nextId) focusOnStructure(pw.originStructureId);
                          }}
                          className={`rounded-lg px-2.5 py-1 text-[11px] font-semibold ${
                            isActive
                              ? 'bg-violet-600 text-white'
                              : 'bg-slate-800 text-cyan-300 hover:bg-slate-700'
                          }`}
                        >
                          {isActive ? (isAr ? 'إيقاف' : 'Clear') : isAr ? 'تتبع' : 'Trace'}
                        </button>
                      </div>
                      <p className="mt-2 text-[11px] leading-relaxed text-slate-300">
                        {isAr ? pw.descriptionAr : pw.descriptionEn}
                      </p>
                      <div className="mt-2 flex flex-wrap gap-1">
                        {pw.orderedNodeIds.map((nodeId) => {
                          const node = ANATOMICAL_STRUCTURES.find((s) => s.id === nodeId);
                          return (
                            <button
                              key={nodeId}
                              type="button"
                              onClick={() => {
                                setSelectedStructureId(nodeId);
                                focusOnStructure(nodeId);
                              }}
                              className="rounded-md bg-slate-800 px-2 py-0.5 text-[10px] text-slate-200 hover:bg-cyan-700"
                            >
                              {node ? (isAr ? node.nameAr : node.nameEn) : nodeId}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            {/* تبويب الملاحظات السريرية وإرفاقها بملف المريض */}
            {activeTab === 'annotations' && (
              <div className="flex flex-1 flex-col gap-3 overflow-y-auto text-xs">
                <div className="rounded-xl border border-amber-500/30 bg-amber-950/25 p-2.5 text-[11px] text-amber-200">
                  <div className="flex items-center gap-1.5 font-bold">
                    <ShieldAlert className="h-3.5 w-3.5 shrink-0" />
                    <span>
                      {isAr
                        ? 'ملاحظة طبيب سريرية وليست تشخيصاً تلقائياً'
                        : 'Physician clinical annotation — not an automatic diagnosis'}
                    </span>
                  </div>
                  {activePatientName && (
                    <div className="mt-1 text-slate-300">
                      {isAr ? `الملف المرتبط: ${activePatientName}` : `Linked Patient: ${activePatientName}`}
                    </div>
                  )}
                </div>

                {/* نموذج إضافة ملاحظة */}
                <div className="space-y-2 rounded-xl border border-slate-800 bg-slate-950/70 p-3">
                  <div className="flex items-center justify-between text-[11px] text-slate-400">
                    <span>
                      {pendingPinPos
                        ? isAr
                          ? `تم تحديد نقطة على: ${selectedStructure?.nameAr || selectedStructureId}`
                          : `Pinned on: ${selectedStructure?.nameEn || selectedStructureId}`
                        : isAr
                        ? 'اضغط زر "تحديد آفة/ملاحظة" ثم انقر على العضو'
                        : 'Enable Annotate then click a 3D structure'}
                    </span>
                    <Crosshair className="h-3.5 w-3.5 text-amber-400" />
                  </div>

                  <select
                    value={annotationType}
                    onChange={(e) =>
                      setAnnotationType(
                        e.target.value as ClinicalAnatomyAnnotation['annotationType']
                      )
                    }
                    className="w-full rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-xs text-slate-100"
                  >
                    <option value="stenosis">{isAr ? 'تضيق وعائي مشتبه (Stenosis)' : 'Suspected Stenosis'}</option>
                    <option value="lesion">{isAr ? 'آفة مشتبهة (Lesion)' : 'Suspected Lesion'}</option>
                    <option value="landmark">{isAr ? 'معلم تشريحي (Landmark)' : 'Anatomical Landmark'}</option>
                    <option value="note">{isAr ? 'ملاحظة سريرية (Note)' : 'Clinical Note'}</option>
                  </select>

                  <input
                    type="text"
                    value={annotationLabel}
                    onChange={(e) => setAnnotationLabel(e.target.value)}
                    placeholder={
                      isAr
                        ? 'مثال: اشتباه تضيق قريب في شريان LAD'
                        : 'e.g., Suspected proximal LAD stenosis'
                    }
                    className="w-full rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-xs text-slate-100"
                  />

                  <textarea
                    rows={2}
                    value={annotationNote}
                    onChange={(e) => setAnnotationNote(e.target.value)}
                    placeholder={isAr ? 'تفاصيل سريرية إضافية...' : 'Additional clinical details...'}
                    className="w-full rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-xs text-slate-100"
                  />

                  <button
                    type="button"
                    disabled={savingAnnotation || !pendingPinPos || !annotationLabel.trim()}
                    onClick={handleSaveAnnotation}
                    className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg bg-gradient-to-r from-violet-600 to-indigo-600 px-3 py-2 text-xs font-bold text-white disabled:opacity-40"
                  >
                    <Save className="h-3.5 w-3.5" />
                    {savingAnnotation
                      ? isAr ? 'جاري الحفظ...' : 'Saving...'
                      : isAr ? 'حفظ وإرفاق بالملف' : 'Save & Attach to Case'}
                  </button>

                  {statusMessage && (
                    <div className="flex items-center gap-1.5 text-[11px] text-emerald-400">
                      <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
                      <span>{statusMessage}</span>
                    </div>
                  )}
                </div>

                {/* قائمة الملاحظات المحفوظة */}
                <div className="space-y-2">
                  {savedAnnotations.map((ann) => (
                    <div
                      key={ann.id}
                      className="rounded-xl border border-slate-800 bg-slate-950/60 p-2.5"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <div className="font-bold text-slate-100">{ann.label}</div>
                          <div className="text-[10px] text-cyan-400">{ann.structureName}</div>
                        </div>
                        <button
                          type="button"
                          onClick={() => handleDeleteAnnotation(ann.id)}
                          className="text-slate-500 hover:text-rose-400"
                          title={isAr ? 'حذف' : 'Delete'}
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                      {ann.note && <p className="mt-1 text-[11px] text-slate-300">{ann.note}</p>}
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </section>
  );
}

export default HighResAnatomy3DViewer;
