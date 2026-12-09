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
  Save,
  Pencil,
  Tags,
  Columns2,
  Trash2,
  CheckCircle2,
} from 'lucide-react';
import {
  ANATOMICAL_LAYERS,
  ANATOMICAL_STRUCTURES,
  ANATOMY_ASSET_BUNDLES,
  searchAnatomicalStructures,
  type AnatomicalAudience,
  type AnatomicalLayerId,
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
  applyImagingStyle,
  restoreAtlasMaterials,
  type CtWindow,
  computeDistanceMm,
  computeFocusCameraTarget,
  type LayerStateMap,
} from '@/lib/anatomy/layerController';
import { ClinicalImagingMprViewer } from '@/components/anatomy/ClinicalImagingMprViewer';
import {
  ANATOMY_REGIONS,
  largestStructures,
  regionMembers,
  resolvePathways,
  type AnatomyRegionId,
} from '@/lib/anatomy/regions';

type CtPlane = 'axial' | 'coronal' | 'sagittal';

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

  // One adult atlas: the whole body (Z-Anatomy) and a separate female pelvis model.
  const audience: AnatomicalAudience = 'adult';
  void specialtyId;
  const [viewMode, setViewMode] = useState<AnatomyViewMode>('dissection');
  const [activeTab, setActiveTab] = useState<'layers' | 'pathways' | 'annotations'>('layers');
  const [regionId, setRegionId] = useState<AnatomyRegionId>('whole_body');
  const region = ANATOMY_REGIONS.find((r) => r.id === regionId) ?? ANATOMY_REGIONS[0];
  const activeBundle = useMemo(() => ANATOMY_ASSET_BUNDLES.find((b) => b.id === region.bundleId), [region.bundleId]);
  const isImaging = viewMode === 'imaging';
  const isSimulated = viewMode === 'xray_sim' || viewMode === 'ct_sim';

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
  const [clipCoronal, setClipCoronal] = useState(2.2);
  // Simulated CT: plane, slice position (0..1 across the shown anatomy) and window.
  const [ctPlane, setCtPlane] = useState<CtPlane>('axial');
  const [ctPos, setCtPos] = useState(0.5);
  const [ctWindow, setCtWindow] = useState<CtWindow>('soft');
  const ctBoundsRef = useRef<THREE.Box3 | null>(null);
  // Labels, drawing on the model, comparing structures.
  const [labelsOn, setLabelsOn] = useState(false);
  const [labelItems, setLabelItems] = useState<Array<{ id: string; text: string; world: THREE.Vector3 }>>([]);
  const labelElsRef = useRef<Map<string, HTMLDivElement>>(new Map());
  const labelWorldRef = useRef<Array<{ id: string; world: THREE.Vector3 }>>([]);
  const [drawMode, setDrawMode] = useState(false);
  const drawingRef = useRef<THREE.Vector3[] | null>(null);
  const liveStrokeRef = useRef<THREE.Line | null>(null);
  const [pendingPath, setPendingPath] = useState<Array<[number, number, number]> | null>(null);
  const [compareIds, setCompareIds] = useState<string[]>([]);
  const [compareOnly, setCompareOnly] = useState(false);
  const pendingRegionFitRef = useRef(true);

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
    new THREE.Plane(new THREE.Vector3(0, 0, -1), 2.2),
  ]);
  const slicePlaneRef = useRef(new THREE.Plane(new THREE.Vector3(0, 1, 0), 0));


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
  const members = useMemo(() => regionMembers(region, structureIndex), [region, structureIndex]);
  const pathways = useMemo(() => resolvePathways(structureIndex), [structureIndex]);
  const activePathway = useMemo(() => pathways.find((p) => p.id === activePathwayId) || null, [pathways, activePathwayId]);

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
    if (isImaging) return;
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
      // Labels follow their structures on screen.
      const labels = labelWorldRef.current;
      if (labels.length) {
        const w = container.clientWidth;
        const h = container.clientHeight;
        const v = new THREE.Vector3();
        // Earlier labels win: a label that would overlap one already placed is hidden.
        const placed: Array<[number, number, number, number]> = [];
        for (const item of labels) {
          const el = labelElsRef.current.get(item.id);
          if (!el) continue;
          v.copy(item.world).project(camera);
          const x = ((v.x + 1) / 2) * w;
          const y = ((1 - v.y) / 2) * h;
          const bw = el.offsetWidth || 80;
          const bh = el.offsetHeight || 16;
          const box: [number, number, number, number] = [x - bw / 2, y - bh * 1.2, x + bw / 2, y - bh * 0.2];
          const off =
            v.z > 1 ||
            Math.abs(v.x) > 1.05 ||
            Math.abs(v.y) > 1.05 ||
            placed.some((p) => box[0] < p[2] + 4 && box[2] > p[0] - 4 && box[1] < p[3] + 2 && box[3] > p[1] - 2);
          if (off) {
            el.style.visibility = 'hidden';
          } else {
            placed.push(box);
            el.style.visibility = 'visible';
            el.style.display = 'block';
            el.style.transform = `translate(${x}px, ${y}px) translate(-50%, -120%)`;
          }
        }
      }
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
  }, [isImaging]);

  // تحميل الحزمة التشريحية المختارة بشكل كسول مع إلغاء الطلبات السابقة
  useEffect(() => {
    if (isImaging || !sceneRef.current) return;
    if (!activeBundle) {
      // The region's model is not installed: clear the previous one.
      if (loadedSceneRef.current) {
        sceneRef.current.remove(loadedSceneRef.current.root);
        disposeObject3D(loadedSceneRef.current.root);
        loadedSceneRef.current = null;
        setPartsVersion((v) => v + 1);
      }
      return;
    }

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
        setLoadTimeMs(loaded.loadTimeMs);
        setPartsVersion((v) => v + 1);
        setIsLoadingModel(false);
      })
      .catch(() => {
        if (controller.signal.aborted) return;
        setIsLoadingModel(false);
        setPartError(isAr ? 'تعذّر تحميل نموذج هذه المنطقة' : 'Could not load the model for this region');
      });

    return () => controller.abort();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeBundle, isImaging]);

  // Choosing a region shows the layers it needs (their files load on demand) and frames it.
  useEffect(() => {
    pendingRegionFitRef.current = true;
    setIsolatedStructureId(null);
    setCompareOnly(false);
    if (!region.rules) {
      setLayerStates(createInitialLayerState());
      return;
    }
    if (!members.layers.size) return;
    setLayerStates((prev) => {
      const next = { ...prev };
      for (const l of ANATOMICAL_LAYERS) next[l.id] = { ...prev[l.id], visible: members.layers.has(l.id) };
      return next;
    });
  }, [region, members]);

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
    clipPlanesRef.current[2].constant = clipCoronal;
    const isCt = viewMode === 'ct_sim';
    const activePlanes = clipEnabled && !isSimulated ? clipPlanesRef.current : [];

    // Surface shows the skin; the simulated CT shows every tissue of the region.
    let effectiveLayerStates: LayerStateMap = layerStates;
    if (viewMode === 'surface') effectiveLayerStates = { ...layerStates, skin: { visible: true, opacity: 0.92 } };
    if (viewMode === 'xray_sim') effectiveLayerStates = { ...layerStates, skeleton: { visible: true, opacity: 1 } };
    if (isCt) {
      effectiveLayerStates = { ...layerStates };
      for (const l of ANATOMICAL_LAYERS) {
        const wanted = !region.rules || members.layers.has(l.id);
        effectiveLayerStates[l.id] = { visible: wanted, opacity: 1 };
      }
    }

    // What the region shows: its structures, a pathway being traced, or two being compared.
    let focus = members.focus;
    if (compareOnly && compareIds.length) focus = new Set(compareIds);
    else if (focus && activePathway) focus = new Set([...focus, ...activePathway.orderedNodeIds]);

    if (sceneRef.current) sceneRef.current.background = new THREE.Color(isSimulated ? '#000000' : '#0B1120');
    restoreAtlasMaterials(loaded.structureMeshes);
    applyAnatomyVisualState({
      structureMeshes: loaded.structureMeshes,
      layerStates: effectiveLayerStates,
      selectedStructureId,
      isolatedStructureId,
      activePathway,
      explodeFactor: isSimulated ? 0 : explodeFactor,
      clippingPlanes: activePlanes,
      regionFocus: focus,
      regionContext: compareOnly ? null : members.context,
    });
    if (isSimulated) {
      let sliceDepth = 0.04;
      if (isCt) {
        const box = ctBoundsRef.current ?? visibleBounds(loaded.structureMeshes);
        ctBoundsRef.current = box;
        if (box) {
          const axis = ctPlane === 'axial' ? 'y' : ctPlane === 'coronal' ? 'z' : 'x';
          const at = box.min[axis] + (box.max[axis] - box.min[axis]) * ctPos;
          const n = ctPlane === 'axial' ? new THREE.Vector3(0, 1, 0) : ctPlane === 'coronal' ? new THREE.Vector3(0, 0, -1) : new THREE.Vector3(1, 0, 0);
          // Keep the tissue on the far side of the slice from the camera.
          slicePlaneRef.current.set(n, ctPlane === 'coronal' ? at : -at);
          const size = box.getSize(new THREE.Vector3());
          sliceDepth = Math.max(size.x, size.y, size.z) * 0.012;
        }
      }
      applyImagingStyle({
        structureMeshes: loaded.structureMeshes,
        style: viewMode as 'xray_sim' | 'ct_sim',
        selectedStructureId,
        ctWindow,
        slicePlane: slicePlaneRef.current,
        sliceDepth,
      });
    }
  }, [
    layerStates,
    selectedStructureId,
    isolatedStructureId,
    activePathway,
    explodeFactor,
    clipEnabled,
    clipAxial,
    clipSagittal,
    clipCoronal,
    viewMode,
    isSimulated,
    loadTimeMs,
    partsVersion,
    members,
    region,
    compareOnly,
    compareIds,
    ctPlane,
    ctPos,
    ctWindow,
  ]);

  // Frame a newly chosen region once its structures are on screen.
  useEffect(() => {
    if (!pendingRegionFitRef.current || partsLoading > 0 || isImaging) return;
    const loaded = loadedSceneRef.current;
    const camera = cameraRef.current;
    const controls = controlsRef.current;
    if (!loaded || !camera || !controls || !loaded.structureMeshes.size) return;
    const box = visibleBounds(loaded.structureMeshes);
    if (!box) return;
    pendingRegionFitRef.current = false;
    const center = box.getCenter(new THREE.Vector3());
    const size = box.getSize(new THREE.Vector3());
    const dist = Math.max(size.y, size.x * 1.3, 0.5) / (2 * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2))) + size.z;
    camera.position.set(center.x, center.y + size.y * 0.05, center.z + dist);
    controls.target.copy(center);
    controls.update();
  }, [partsVersion, partsLoading, regionId, isImaging, layerStates]);

  // Simulated CT: look straight at the slice, without rotating; restore the camera after.
  useEffect(() => {
    const camera = cameraRef.current;
    const controls = controlsRef.current;
    const loaded = loadedSceneRef.current;
    if (!camera || !controls) return;
    if (viewMode !== 'ct_sim') {
      ctBoundsRef.current = null;
      if (!controls.enableRotate) {
        controls.enableRotate = true;
        camera.up.set(0, 1, 0);
        camera.fov = 42;
        camera.updateProjectionMatrix();
        pendingRegionFitRef.current = true;
        setPartsVersion((v) => v + 1);
      }
      return;
    }
    ctBoundsRef.current = loaded ? visibleBounds(loaded.structureMeshes) : null;
    const box = ctBoundsRef.current;
    if (!box) return;
    const center = box.getCenter(new THREE.Vector3());
    const size = box.getSize(new THREE.Vector3());
    camera.fov = 12;
    const span = ctPlane === 'axial' ? Math.max(size.x, size.z) : ctPlane === 'coronal' ? Math.max(size.x, size.y) : Math.max(size.z, size.y);
    const dist = (span * 0.62) / Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
    // Axial seen from the feet and coronal from the front: the patient's left on the viewer's right.
    if (ctPlane === 'axial') {
      camera.up.set(0, 0, 1);
      camera.position.set(center.x, box.min.y - dist, center.z);
    } else if (ctPlane === 'coronal') {
      camera.up.set(0, 1, 0);
      camera.position.set(center.x, center.y, box.max.z + dist);
    } else {
      camera.up.set(0, 1, 0);
      camera.position.set(box.min.x - dist, center.y, center.z);
    }
    camera.far = Math.max(100, dist * 3);
    camera.updateProjectionMatrix();
    controls.enableRotate = false;
    controls.target.copy(center);
    controls.update();
    setPartsVersion((v) => v + 1);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [viewMode, ctPlane, regionId]);

  // Labels: the largest structures on screen, plus the selected one.
  useEffect(() => {
    const loaded = loadedSceneRef.current;
    if (!labelsOn || !loaded || isImaging) {
      labelWorldRef.current = [];
      setLabelItems([]);
      return;
    }
    const shown = new Set<string>();
    loaded.structureMeshes.forEach((meshes, id) => {
      if (meshes.some((m) => m.visible)) shown.add(id);
    });
    const picks = largestStructures(structureIndex, shown, 18).filter((p) => p.id !== selectedStructureId);
    const sel = selectedStructureId && shown.has(selectedStructureId) ? structureIndexById.get(selectedStructureId) : undefined;
    // The selected structure's label comes first so it is never hidden.
    if (sel) picks.unshift(sel);
    const items = picks.map((e) => {
      const box = new THREE.Box3();
      for (const m of loaded.structureMeshes.get(e.id) ?? []) box.expandByObject(m);
      return { id: e.id, text: e.nameEn, world: box.getCenter(new THREE.Vector3()) };
    });
    labelWorldRef.current = items;
    setLabelItems(items);
  }, [labelsOn, partsVersion, layerStates, members, selectedStructureId, structureIndex, structureIndexById, isImaging, explodeFactor, compareOnly]);

  // رسم دبابيس الملاحظات السريرية ونقاط القياس على المشهد
  useEffect(() => {
    const group = markersGroupRef.current;
    if (!group) return;
    disposeObject3D(group);
    group.clear();

    // دبابيس الملاحظات المحفوظة للحزمة الحالية
    savedAnnotations
      .filter((a) => a.annotationType !== 'drawing' && (!a.assetId || a.assetId === activeBundle?.id))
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
    // Lines drawn on the model: saved ones in violet, the one waiting to be saved in amber.
    const addPath = (pts: Array<[number, number, number]>, color: string) => {
      if (pts.length < 2) return;
      const geom = new THREE.BufferGeometry().setFromPoints(pts.map((p) => new THREE.Vector3(...p)));
      const line = new THREE.Line(geom, new THREE.LineBasicMaterial({ color, depthTest: false }));
      line.renderOrder = 10;
      group.add(line);
    };
    savedAnnotations
      .filter((a) => a.path && (!a.assetId || a.assetId === activeBundle?.id))
      .forEach((a) => addPath(a.path!, '#a78bfa'));
    if (pendingPath) addPath(pendingPath, '#f59e0b');
  }, [savedAnnotations, pendingPinPos, pendingPath, measurePoints, activeBundle]);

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

  /** Selects a structure and frames it, loading its system first if needed. */
  const goToStructure = (id: string) => {
    setSelectedStructureId(id);
    if (loadedSceneRef.current?.structureMeshes.has(id)) {
      focusOnStructure(id);
      return;
    }
    const entry = structureIndexById.get(id);
    if (entry) {
      pendingFocusRef.current = id;
      setLayerStates((prev) => ({ ...prev, [entry.layer]: { ...prev[entry.layer], visible: true } }));
    }
  };

  const visibleMeshList = (): THREE.Mesh[] => {
    const out: THREE.Mesh[] = [];
    loadedSceneRef.current?.structureMeshes.forEach((list) => list.forEach((m) => m.visible && out.push(m)));
    return out;
  };

  const raycastAt = (clientX: number, clientY: number) => {
    const container = mountRef.current;
    const camera = cameraRef.current;
    if (!container || !camera) return null;
    const rect = container.getBoundingClientRect();
    const pointer = new THREE.Vector2(((clientX - rect.left) / rect.width) * 2 - 1, -((clientY - rect.top) / rect.height) * 2 + 1);
    const raycaster = new THREE.Raycaster();
    raycaster.setFromCamera(pointer, camera);
    return raycaster.intersectObjects(visibleMeshList(), false)[0] ?? null;
  };

  // Drawing on the model: press, drag along the surface, release.
  const handleDrawDown = (event: React.PointerEvent<HTMLDivElement>) => {
    if (!drawMode) return;
    const hit = raycastAt(event.clientX, event.clientY);
    if (!hit) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    if (controlsRef.current) controlsRef.current.enabled = false;
    drawingRef.current = [hit.point.clone()];
    setSelectedStructureId(String(hit.object.userData.structureId || ''));
    const line = new THREE.Line(new THREE.BufferGeometry(), new THREE.LineBasicMaterial({ color: '#f59e0b', depthTest: false }));
    line.renderOrder = 10;
    liveStrokeRef.current = line;
    markersGroupRef.current?.add(line);
  };
  const handleDrawMove = (event: React.PointerEvent<HTMLDivElement>) => {
    const pts = drawingRef.current;
    if (!drawMode || !pts || pts.length >= 500) return;
    const hit = raycastAt(event.clientX, event.clientY);
    if (!hit || hit.point.distanceTo(pts[pts.length - 1]) < 0.01) return;
    pts.push(hit.point.clone());
    liveStrokeRef.current?.geometry.setFromPoints(pts);
  };
  const handleDrawUp = () => {
    const pts = drawingRef.current;
    drawingRef.current = null;
    if (controlsRef.current) controlsRef.current.enabled = true;
    if (liveStrokeRef.current) {
      markersGroupRef.current?.remove(liveStrokeRef.current);
      liveStrokeRef.current.geometry.dispose();
      liveStrokeRef.current = null;
    }
    if (!pts || pts.length < 2) return;
    setPendingPath(pts.map((p) => [Number(p.x.toFixed(4)), Number(p.y.toFixed(4)), Number(p.z.toFixed(4))]));
    setPendingPinPos(null);
    setAnnotationType('drawing');
    setActiveTab('annotations');
  };

  const toggleCompare = (id: string) =>
    setCompareIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id].slice(-2)));

  // التقاط النقرات على التراكيب ثلاثية الأبعاد (Raycasting)
  const handleCanvasClick = (event: React.MouseEvent<HTMLDivElement>) => {
    if (drawMode) return;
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
      setPendingPath(null);
      if (annotationType === 'drawing') setAnnotationType('lesion');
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
    setIsolatedStructureId(null);
    setActivePathwayId(null);
    setExplodeFactor(0);
    setClipEnabled(false);
    setMeasurePoints([]);
    setMeasuredMm(null);
    setCompareOnly(false);
    setDrawMode(false);
    if (region.rules) {
      // Back to the region's own layers, framed.
      setLayerStates((prev) => {
        const next = { ...prev };
        for (const l of ANATOMICAL_LAYERS) next[l.id] = { visible: members.layers.has(l.id), opacity: 1 };
        return next;
      });
      pendingRegionFitRef.current = true;
      setPartsVersion((v) => v + 1);
    } else {
      setLayerStates(createInitialLayerState());
      setCameraPreset('anterior');
    }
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
    const isDrawing = Boolean(pendingPath);
    const anchor = pendingPinPos ?? pendingPath?.[0];
    if (!selectedStructureId || !annotationLabel.trim() || !anchor) return;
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
          annotationType: isDrawing ? 'drawing' : annotationType,
          position: anchor,
          path: pendingPath ?? undefined,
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
        setPendingPath(null);
        setAnnotationMode(false);
        setDrawMode(false);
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

  const compareEntries = compareIds.map((id) => structureIndexById.get(id)).filter((e): e is StructureIndexEntry => Boolean(e));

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
              {isAr ? 'أطلس البالغين التعليمي' : 'Adult Educational Atlas'}
            </span>
          </div>
          <p className="mt-0.5 text-xs text-slate-400">
            {isAr
              ? 'أطلس تعليمي تفاعلي منفصل التراكيب — لا يمثل تشريح مريض محدد إلا عند تحميل صور المريض.'
              : 'Interactive educational atlas — never patient-specific anatomy unless the patient’s own images are loaded.'}
          </p>
        </div>
      </div>

      {/* شريط أوضاع العرض + اختيار الحزمة التشريحية + البحث */}
      <div className="grid grid-cols-1 gap-3 lg:grid-cols-12">
        <div className="flex flex-wrap items-center gap-1.5 lg:col-span-5">
          {(
            [
              { id: 'surface', ar: 'سطحي', en: 'Surface' },
              { id: 'dissection', ar: 'تشريح طبقي', en: 'Dissection' },
              { id: 'xray_sim', ar: 'أشعة سينية (محاكاة)', en: 'X-ray (simulation)' },
              { id: 'ct_sim', ar: 'مقاطع CT (محاكاة)', en: 'CT slices (simulation)' },
              { id: 'imaging', ar: 'صور المريض (DICOM)', en: 'Patient images (DICOM)' },
            ] as const
          ).map((mode) => (
            <button
              key={mode.id}
              type="button"
              onClick={() => {
                setViewMode(mode.id);
                setDrawMode(false);
              }}
              aria-pressed={viewMode === mode.id}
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
          <label className="sr-only" htmlFor="anatomy-region">{isAr ? 'المنطقة التشريحية' : 'Anatomical region'}</label>
          <select
            id="anatomy-region"
            data-testid="anatomy-region"
            value={regionId}
            onChange={(e) => {
              setRegionId(e.target.value as AnatomyRegionId);
              setSelectedStructureId(null);
              setActivePathwayId(null);
              setCompareIds([]);
            }}
            disabled={isImaging}
            className="w-full rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 text-xs text-slate-100 outline-none focus:border-violet-500 disabled:opacity-50"
          >
            {ANATOMY_REGIONS.map((r) => (
              <option key={r.id} value={r.id}>
                {isAr ? r.nameAr : r.nameEn}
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
                    setSearchQuery('');
                    goToStructure(item.id);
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
      {isImaging ? (
        <ClinicalImagingMprViewer language={language} />
      ) : (
        <div className="grid grid-cols-1 gap-4 xl:grid-cols-12">
          {/* مساحة العرض ثلاثية الأبعاد */}
          <div className="flex flex-col gap-3 xl:col-span-8">
            <div className="relative h-[500px] overflow-hidden rounded-2xl border border-slate-800 bg-[#0B1120]">
              <div
                ref={mountRef}
                onClick={handleCanvasClick}
                onPointerDown={handleDrawDown}
                onPointerMove={handleDrawMove}
                onPointerUp={handleDrawUp}
                onPointerCancel={handleDrawUp}
                data-testid="anatomy-canvas"
                className={`h-full w-full ${drawMode || measureMode || annotationMode ? 'cursor-crosshair' : 'cursor-grab active:cursor-grabbing'}`}
                style={{ touchAction: drawMode ? 'none' : undefined }}
              />

              {labelsOn && (
                <div className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden>
                  {labelItems.map((l) => (
                    <div
                      key={l.id}
                      ref={(el) => {
                        if (el) labelElsRef.current.set(l.id, el);
                        else labelElsRef.current.delete(l.id);
                      }}
                      className={`absolute left-0 top-0 whitespace-nowrap rounded px-1.5 py-0.5 text-[10px] font-semibold shadow ${
                        l.id === selectedStructureId ? 'bg-cyan-500 text-slate-950' : 'bg-slate-950/80 text-slate-100'
                      }`}
                      style={{ display: 'none' }}
                      dir="ltr"
                    >
                      {l.text}
                    </div>
                  ))}
                </div>
              )}

              {isSimulated && (
                <div
                  className="pointer-events-none absolute bottom-3 rounded-lg border border-amber-500/50 bg-amber-950/85 px-2.5 py-1.5 text-[11px] font-bold text-amber-200 ltr:right-3 rtl:left-3"
                  data-testid="imaging-simulation-banner"
                >
                  {isAr
                    ? 'محاكاة تعليمية من الأطلس ثلاثي الأبعاد — ليست صورة مريض'
                    : 'Educational simulation from the 3D atlas — not a patient scan'}
                </div>
              )}

              {/* شارات الحالة العلوية */}
              <div className="pointer-events-none absolute top-3 flex flex-wrap items-center gap-2 ltr:left-3 rtl:right-3">
                <span className="rounded-lg bg-slate-950/80 px-2.5 py-1 text-[11px] font-medium text-cyan-300 backdrop-blur">
                  {`${isAr ? region.nameAr : region.nameEn} · ${activeBundle?.license.sourceName ?? ''} · ${(loadedSceneRef.current?.structureMeshes.size ?? 0).toLocaleString('en-US')} ${isAr ? 'تركيب محمّل' : 'structures loaded'}${
                    partsLoading > 0 || isLoadingModel ? (isAr ? ' · جاري التحميل…' : ' · loading…') : ''
                  }`}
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

              {!activeBundle && (
                <div className="absolute inset-0 flex items-center justify-center p-6" data-testid="anatomy-model-missing">
                  <div className="max-w-sm rounded-xl border border-amber-500/40 bg-slate-950/90 p-4 text-center text-xs text-amber-200">
                    {isAr
                      ? 'نموذج هذه المنطقة غير مثبّت بعد على هذا الخادم.'
                      : 'The model for this region is not installed on this server yet.'}
                  </div>
                </div>
              )}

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
                    <button
                      type="button"
                      onClick={() => toggleCompare(selectedStructure.id)}
                      className={`order-last rounded-lg px-2 py-1 text-[11px] font-semibold ${
                        compareIds.includes(selectedStructure.id) ? 'bg-cyan-600 text-white' : 'bg-slate-800 text-slate-200 hover:bg-slate-700'
                      }`}
                    >
                      {compareIds.includes(selectedStructure.id) ? (isAr ? 'في المقارنة' : 'Comparing') : isAr ? 'قارن' : 'Compare'}
                    </button>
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

            {activeBundle && activeBundle.license.sourceName !== 'Z-Anatomy' && (
              <p className="text-[10px] leading-relaxed text-slate-500" dir="ltr" data-testid="anatomy-attribution">
                3D model: {activeBundle.titleEn} by {activeBundle.license.author ?? activeBundle.license.sourceName} ({activeBundle.license.licenseType}
                {activeBundle.license.sourceUrl ? (
                  <>
                    ,{' '}
                    <a href={activeBundle.license.sourceUrl} target="_blank" rel="noopener noreferrer" className="underline">
                      source
                    </a>
                  </>
                ) : null}
                ). Converted and compressed for the clinic.
              </p>
            )}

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
                    setDrawMode(false);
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
                  disabled={isSimulated}
                  onClick={() => setClipEnabled((v) => !v)}
                  className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 font-semibold ${
                    clipEnabled ? 'bg-violet-600 text-white' : 'bg-slate-800 text-slate-200 hover:bg-slate-700'
                  } disabled:opacity-40`}
                >
                  <Scissors className="h-3.5 w-3.5" />
                  {isAr ? 'مقطع عرضي' : 'Clip Planes'}
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setAnnotationMode((v) => !v);
                    setMeasureMode(false);
                    setDrawMode(false);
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
                  disabled={isSimulated}
                  onClick={() => {
                    setDrawMode((v) => !v);
                    setMeasureMode(false);
                    setAnnotationMode(false);
                  }}
                  aria-pressed={drawMode}
                  className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 font-semibold disabled:opacity-40 ${
                    drawMode ? 'bg-amber-600 text-white' : 'bg-slate-800 text-slate-200 hover:bg-slate-700'
                  }`}
                >
                  <Pencil className="h-3.5 w-3.5" />
                  {isAr ? 'رسم على النموذج' : 'Draw'}
                </button>

                <button
                  type="button"
                  onClick={() => setLabelsOn((v) => !v)}
                  aria-pressed={labelsOn}
                  className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 font-semibold ${
                    labelsOn ? 'bg-cyan-600 text-white' : 'bg-slate-800 text-slate-200 hover:bg-slate-700'
                  }`}
                >
                  <Tags className="h-3.5 w-3.5" />
                  {isAr ? 'الأسماء' : 'Labels'}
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

            {drawMode && (
              <p className="rounded-xl border border-amber-500/40 bg-amber-950/30 p-2.5 text-[11px] text-amber-200">
                {isAr
                  ? 'اسحب على سطح النموذج لرسم خط، ثم احفظه من تبويب الملاحظات. التدوير متوقف أثناء الرسم.'
                  : 'Drag across the model’s surface to draw a line, then save it from the Notes tab. Rotation is paused while drawing.'}
              </p>
            )}

            {viewMode === 'ct_sim' ? (
              <div className="grid grid-cols-1 gap-3 rounded-xl border border-slate-800 bg-slate-900/70 p-3 text-xs md:grid-cols-3" data-testid="ct-sim-controls">
                <div>
                  <div className="mb-1 text-[11px] text-slate-300">{isAr ? 'مستوى المقطع' : 'Slice plane'}</div>
                  <div className="flex gap-1">
                    {(
                      [
                        ['axial', 'محوري', 'Axial'],
                        ['coronal', 'إكليلي', 'Coronal'],
                        ['sagittal', 'سهمي', 'Sagittal'],
                      ] as const
                    ).map(([id, ar, en]) => (
                      <button
                        key={id}
                        type="button"
                        aria-pressed={ctPlane === id}
                        onClick={() => setCtPlane(id)}
                        className={`flex-1 rounded-lg px-2 py-1 text-[11px] font-semibold ${ctPlane === id ? 'bg-cyan-600 text-white' : 'bg-slate-800 text-slate-300'}`}
                      >
                        {isAr ? ar : en}
                      </button>
                    ))}
                  </div>
                </div>
                <div>
                  <div className="mb-1 flex justify-between text-[11px] text-slate-300">
                    <span>{isAr ? 'موضع المقطع' : 'Slice position'}</span>
                    <span>{Math.round(ctPos * 100)}%</span>
                  </div>
                  <input
                    type="range"
                    min={0.01}
                    max={0.99}
                    step={0.005}
                    value={ctPos}
                    onChange={(e) => setCtPos(Number(e.target.value))}
                    className="w-full accent-cyan-500"
                    aria-label={isAr ? 'موضع المقطع' : 'Slice position'}
                  />
                </div>
                <div>
                  <div className="mb-1 text-[11px] text-slate-300">{isAr ? 'نافذة العرض' : 'Window'}</div>
                  <div className="flex gap-1">
                    {(
                      [
                        ['soft', 'أنسجة رخوة', 'Soft tissue'],
                        ['bone', 'عظم', 'Bone'],
                        ['lung', 'رئة', 'Lung'],
                      ] as const
                    ).map(([id, ar, en]) => (
                      <button
                        key={id}
                        type="button"
                        aria-pressed={ctWindow === id}
                        onClick={() => setCtWindow(id)}
                        className={`flex-1 rounded-lg px-2 py-1 text-[11px] font-semibold ${ctWindow === id ? 'bg-cyan-600 text-white' : 'bg-slate-800 text-slate-300'}`}
                      >
                        {isAr ? ar : en}
                      </button>
                    ))}
                  </div>
                </div>
                <p className="text-[10px] text-slate-400 md:col-span-3">
                  {isAr
                    ? 'المقاطع مأخوذة من النموذج ثلاثي الأبعاد بدرجات رمادية تقريبية لكل نسيج؛ ليست قيم هاونسفيلد حقيقية. لصور المريض الحقيقية استخدم «صور المريض (DICOM)».'
                    : 'Slices are cut from the 3D model with approximate grey levels per tissue, not real Hounsfield values. For a patient’s real scan use “Patient images (DICOM)”.'}
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-1 gap-3 rounded-xl border border-slate-800 bg-slate-900/70 p-3 text-xs md:grid-cols-4">
                {(
                  [
                    ['explode', 'تفجير الطبقات', 'Explode view', explodeFactor, setExplodeFactor, 0, 1, 0.05, false],
                    ['axial', 'قص محوري', 'Axial cut', clipAxial, setClipAxial, -2, 2.2, 0.05, true],
                    ['sagittal', 'قص سهمي', 'Sagittal cut', clipSagittal, setClipSagittal, -2, 2.2, 0.05, true],
                    ['coronal', 'قص إكليلي', 'Coronal cut', clipCoronal, setClipCoronal, -2, 2.2, 0.05, true],
                  ] as const
                ).map(([id, ar, en, value, set, min, max, step, isClip]) => (
                  <div key={id}>
                    <div className="mb-1 flex justify-between text-[11px] text-slate-300">
                      <span>{isAr ? ar : en}</span>
                      <span>{id === 'explode' ? `${Math.round(value * 100)}%` : value.toFixed(2)}</span>
                    </div>
                    <input
                      type="range"
                      min={min}
                      max={max}
                      step={step}
                      disabled={(isClip && !clipEnabled) || isSimulated}
                      value={value}
                      onChange={(e) => set(Number(e.target.value))}
                      aria-label={isAr ? ar : en}
                      className="w-full accent-cyan-500 disabled:opacity-40"
                    />
                  </div>
                ))}
              </div>
            )}

            {compareEntries.length > 0 && (
              <div className="rounded-xl border border-cyan-800/60 bg-slate-900/80 p-3 text-xs" data-testid="anatomy-compare">
                <div className="mb-2 flex items-center gap-2">
                  <Columns2 className="h-4 w-4 text-cyan-400" />
                  <span className="font-bold text-slate-100">{isAr ? 'مقارنة التراكيب' : 'Compare structures'}</span>
                  <button
                    type="button"
                    onClick={() => setCompareOnly((v) => !v)}
                    aria-pressed={compareOnly}
                    className={`ms-auto rounded-lg px-2 py-1 text-[11px] font-semibold ${compareOnly ? 'bg-cyan-600 text-white' : 'bg-slate-800 text-slate-200'}`}
                  >
                    {isAr ? 'إظهارها فقط' : 'Show only these'}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setCompareIds([]);
                      setCompareOnly(false);
                    }}
                    className="rounded-lg bg-slate-800 px-2 py-1 text-[11px] text-slate-300"
                  >
                    {isAr ? 'مسح' : 'Clear'}
                  </button>
                </div>
                <div className="grid gap-2 sm:grid-cols-2">
                  {compareEntries.map((e) => (
                    <button
                      key={e.id}
                      type="button"
                      onClick={() => goToStructure(e.id)}
                      className="rounded-lg border border-slate-800 bg-slate-950/70 p-2 text-start hover:border-cyan-700"
                    >
                      <div className="font-semibold text-cyan-300" dir="ltr">{e.nameEn}</div>
                      <div className="mt-1 text-[11px] text-slate-400">
                        {(isAr ? ANATOMICAL_LAYERS.find((l) => l.id === e.layer)?.nameAr : ANATOMICAL_LAYERS.find((l) => l.id === e.layer)?.nameEn) ?? e.layer}
                        {' · '}
                        {sideOf(e, isAr)}
                      </div>
                      {e.box && activeBundle?.license.sourceName === 'Z-Anatomy' && (
                        <div className="mt-1 font-mono text-[11px] text-slate-300" dir="ltr">
                          {Math.round(e.box[3] * 10)} × {Math.round(e.box[4] * 10)} × {Math.round(e.box[5] * 10)} mm
                        </div>
                      )}
                    </button>
                  ))}
                </div>
                {compareEntries.length === 1 && (
                  <p className="mt-2 text-[11px] text-slate-400">{isAr ? 'اختر تركيباً ثانياً واضغط «قارن».' : 'Select a second structure and press Compare.'}</p>
                )}
              </div>
            )}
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
                {pathways.length === 0 && (
                  <p className="text-[11px] text-slate-400">{isAr ? 'لا توجد مسارات لهذا النموذج.' : 'No pathways for this model.'}</p>
                )}
                {pathways.map((pw) => {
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
                            if (nextId) {
                              const layers = new Set(pw.orderedNodeIds.map((id) => structureIndexById.get(id)?.layer).filter(Boolean));
                              setLayerStates((prev) => {
                                const next = { ...prev };
                                layers.forEach((l) => (next[l!] = { ...prev[l!], visible: true }));
                                return next;
                              });
                              goToStructure(pw.originStructureId);
                            }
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
                          const node = structureIndexById.get(nodeId);
                          return (
                            <button
                              key={nodeId}
                              type="button"
                              onClick={() => goToStructure(nodeId)}
                              className="rounded-md bg-slate-800 px-2 py-0.5 text-[10px] text-slate-200 hover:bg-cyan-700"
                              dir="ltr"
                            >
                              {node ? node.nameEn : nodeId}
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
                      {pendingPath
                        ? isAr
                          ? `خط مرسوم من ${pendingPath.length} نقطة على: ${selectedStructure?.nameEn || selectedStructureId}`
                          : `Drawn line (${pendingPath.length} points) on: ${selectedStructure?.nameEn || selectedStructureId}`
                        : pendingPinPos
                        ? isAr
                          ? `تم تحديد نقطة على: ${selectedStructure?.nameAr || selectedStructureId}`
                          : `Pinned on: ${selectedStructure?.nameEn || selectedStructureId}`
                        : isAr
                        ? 'اضغط «تحديد آفة/ملاحظة» ثم انقر على العضو، أو «رسم على النموذج»'
                        : 'Use Annotate and click a structure, or Draw on the model'}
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
                    <option value="drawing" disabled={!pendingPath}>{isAr ? 'رسم على النموذج' : 'Drawing on the model'}</option>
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
                    disabled={savingAnnotation || !(pendingPinPos || pendingPath) || !annotationLabel.trim()}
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
                          <div className="text-[10px] text-cyan-400">
                            {ann.annotationType === 'drawing' ? (isAr ? 'رسم · ' : 'Drawing · ') : ''}
                            {ann.structureName}
                          </div>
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

/** Bounds of every visible structure (scene coordinates), or null if none is shown. */
function visibleBounds(structureMeshes: Map<string, THREE.Mesh[]>): THREE.Box3 | null {
  const box = new THREE.Box3();
  structureMeshes.forEach((meshes) => meshes.forEach((m) => m.visible && box.expandByObject(m)));
  return box.isEmpty() ? null : box;
}

/** Side as the model names it; structures without a side are unpaired. */
function sideOf(e: StructureIndexEntry, isAr: boolean): string {
  if (e.side === 'left') return isAr ? 'أيسر' : 'Left';
  if (e.side === 'right') return isAr ? 'أيمن' : 'Right';
  return isAr ? 'غير مزدوج' : 'Unpaired';
}

export default HighResAnatomy3DViewer;
