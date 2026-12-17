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
  Maximize2,
  Minimize2,
  Plus,
  Minus,
  SlidersHorizontal,
  ScanSearch,
  PanelRight,
  PanelLeftClose,
  PanelLeftOpen,
  ScanLine,
  Grid2x2,
  Sparkles,
  ClipboardList,
  Undo2,
  Redo2,
  ChevronDown,
  HeartPulse,
} from 'lucide-react';
import {
  ANATOMICAL_LAYERS,
  OPT_IN_LAYERS,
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
  type LayerStateMap,
} from '@/lib/anatomy/layerController';
import {
  emptyHiddenHistory,
  hideStructures,
  redoHidden,
  restoreAllStructures,
  showStructures,
  structureTree,
  undoHidden,
  angleDeg,
  clipPlaneFromSpec,
  loadWorkspaces,
  newClipPlane,
  setHiddenStructures,
  storeWorkspaces,
  type ClipPlaneSpec,
  type SavedWorkspace,
  type WorkspaceState,
} from '@/lib/anatomy/workspaceTools';
import { ClippingPanel } from '@/components/anatomy/ClippingPanel';
import { WorkspacesMenu } from '@/components/anatomy/WorkspacesMenu';
import { CoronaryPanel } from '@/components/anatomy/CoronaryPanel';
import { AORTA, ATRIA, BEATING_PARTS, beatAt, coronaryVessel, downstreamOf, flowGlow, vesselDepth } from '@/lib/anatomy/coronary';
import type { StudioAction } from '@/lib/ai/studio-tools';
import { REST_POSE, poseAt, stageStartPose, type ScenarioPose } from '@/lib/studio/scenario';
import { SCENARIOS_BY_ID } from '@/lib/studio/scenarios/liverLesion';
import { buildScenarioScene } from '@/lib/studio/scenarioScene';
import { loadPcsCatalogue, pcsEntry } from '@/lib/studio/pcsCatalogue';
import { composeProcedure, type ComposedProcedure } from '@/lib/studio/sim/compose';
import { ORGAN_BODIES } from '@/lib/studio/physics/materials';
import { act as simAct, currentStep as simStep, demoMove, note as simNote, restore as simRestore, setArrested as simSetArrested, snapshot as simSnapshot, startSession, tearBleed as simTearBleed, tick as simTick, toolAction, CUTTING, type DemoMove, type HitRole, type SimEffect, type SimHit, type SimSnapshot, type SimState } from '@/lib/studio/sim/session';
import { curatedRecordFor } from '@/lib/studio/sim/curatedLinks';
import { PROCEDURES_BY_ID } from '@/lib/studio/procedures';
import { buildSimScene, type SceneCheckpoint, type SimScene } from '@/lib/studio/sim/simScene';
import { setLiveSimulation } from '@/lib/studio/sim/liveContext';
import { nearbyStructures } from '@/lib/studio/caseMapping';
import SurgicalSimPanel, { type SimMode, type SimView } from '@/components/studio/SurgicalSimPanel';
import { environmentForSystem, runs } from '@/lib/studio/environments';
import SectionDock, { type SectionAxis, type SectionFrame, type SectionPoint } from '@/components/studio/SectionDock';
import { ZANATOMY_BUNDLE_ID } from '@/lib/anatomy/regions';
import ScenarioPanel from '@/components/studio/ScenarioPanel';
import SignalPanel, { type SignalSettings, type SignalStats } from '@/components/studio/SignalPanel';
import { buildSignalField, signalInput, toSignalField, type SignalField, type SignalMode, type SignalPart, type SignalRequest } from '@/lib/anatomy/conduction';
import { computeSignalAsync } from '@/lib/anatomy/signalWorkerClient';
import { affectedFrom, affectedMap, consequenceKind, traceRequest, type Consequence } from '@/lib/studio/sim/consequences';
import { attachSignal, createSignalUniforms, setSignalValues, type SignalUniforms } from '@/lib/anatomy/signalShader';
import type { AnatomicalPathway } from '@/lib/anatomy/anatomyCatalog';
import {
  clampPan,
  depthRange,
  fitDistance,
  homeFromBox,
  lerpPose,
  presetPose,
  zoomAbout,
  zoomLimits,
  type CameraPose,
  type ViewHome,
  type ViewPreset,
} from '@/lib/anatomy/cameraRig';
import { AnatomyRenderer } from '@/lib/anatomy/anatomyRenderer';
import { intersectMeshes, warmPicking } from '@/lib/anatomy/fastPicking';
import { defaultQuality, QUALITY_TIERS, qualityTier, readQuality, saveQuality, type QualityChoice, type QualityId } from '@/lib/anatomy/renderQuality';
import { applyTissueQuality } from '@/lib/anatomy/tissueMaterials';
import { prefersReducedMotion } from '@/lib/ui/motion';
import { ClinicalImagingMprViewer, type LoadedScan } from '@/components/anatomy/ClinicalImagingMprViewer';
import { ScanPlanesPanel } from '@/components/anatomy/ScanPlanesPanel';
import ProceduresPanel, { loadIndex, regionForStructure } from '@/components/studio/ProceduresPanel';
import { StructureTree } from '@/components/anatomy/StructureTree';
import { refMatches, type AnatomyRef } from '@/lib/studio/types';
import {
  ANATOMY_REGIONS,
  largestStructures,
  regionMembers,
  resolvePathways,
  type AnatomyRegionId,
} from '@/lib/anatomy/regions';

type CtPlane = 'axial' | 'coronal' | 'sagittal';

const CAMERA_FOV = 42;

/** Live camera state, kept outside React: it changes every frame. */
interface ViewRig {
  home: ViewHome | null;
  /** Zoom still to be applied (log scale), and the point it works on. */
  zoom: number;
  pivot: THREE.Vector3 | null;
  wheelAt: number;
  wheelXY: [number, number];
  glide: { from: CameraPose; to: CameraPose; start: number; ms: number } | null;
  /** The whole view is framed, so a new canvas size should frame it again. */
  framed: boolean;
  moved: boolean;
  /** Something needs drawing. */
  stale: boolean;
  movedAt: number;
  contact: boolean;
  /** Pixels of the canvas covered by panels in full screen. */
  covered: { top: number; bottom: number; left: number; right: number };
}

/** Distance at which everything shown fits the part of the canvas that no panel covers. */
function fitIn(home: ViewHome, camera: THREE.PerspectiveCamera, canvas: HTMLElement | null, covered: ViewRig['covered']): number {
  const w = canvas?.clientWidth || 720;
  const h = canvas?.clientHeight || 520;
  const freeW = Math.max(w * 0.3, w - covered.left - covered.right);
  const freeH = Math.max(h * 0.3, h - covered.top - covered.bottom);
  const half = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)) * (freeH / h);
  return fitDistance(home.size, THREE.MathUtils.radToDeg(Math.atan(half)) * 2, freeW / freeH);
}

function startingQuality(): QualityChoice {
  if (typeof window === 'undefined') return { id: 'balanced', light: true };
  const nav = navigator as Navigator & { deviceMemory?: number };
  return (
    readQuality(window.localStorage) ?? {
      id: defaultQuality({
        cores: nav.hardwareConcurrency,
        memoryGb: nav.deviceMemory,
        touchOnly: window.matchMedia('(hover: none) and (pointer: coarse)').matches,
      }),
      light: true,
    }
  );
}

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
  // The 3D view to return to when the patient's images are closed.
  const modelModeRef = useRef<AnatomyViewMode>('dissection');
  if (viewMode !== 'imaging') modelModeRef.current = viewMode;
  const [activeTab, setActiveTab] = useState<'layers' | 'pathways' | 'annotations' | 'procedures' | 'heart'>('layers');
  // Heart tab: illustrative beat and coronary flow, and an artery blocked for teaching.
  const [heartBeating, setHeartBeating] = useState(false);
  const [heartBpm, setHeartBpm] = useState(72);
  const [heartBlocked, setHeartBlocked] = useState<string | null>(null);
  const heartBpmRef = useRef(72);
  heartBpmRef.current = heartBpm;
  const heartTickRef = useRef<((now: number) => boolean) | null>(null);
  const [regionId, setRegionId] = useState<AnatomyRegionId>('whole_body');
  const region = ANATOMY_REGIONS.find((r) => r.id === regionId) ?? ANATOMY_REGIONS[0];
  const activeBundle = useMemo(() => ANATOMY_ASSET_BUNDLES.find((b) => b.id === region.bundleId), [region.bundleId]);
  const isImaging = viewMode === 'imaging';
  const isSimulated = viewMode === 'xray_sim' || viewMode === 'ct_sim';
  // A staged lesion scenario open in the procedures tab.
  const [scenarioRun, setScenarioRun] = useState<{ id: string; stage: number; paused: boolean; nonce: number } | null>(null);
  const scenarioRunRef = useRef(scenarioRun);
  scenarioRunRef.current = scenarioRun;
  const scenario = scenarioRun ? SCENARIOS_BY_ID.get(scenarioRun.id) ?? null : null;
  const scenarioActive = Boolean(scenario && regionId === scenario.region && !isSimulated);
  const scenarioTickRef = useRef<((now: number) => boolean) | null>(null);
  const scenarioClockRef = useRef<{ nonce: number; elapsed: number; last: number; start: ScenarioPose; frameDue: boolean; dirty: boolean; epoch: number }>({
    nonce: -1,
    elapsed: 0,
    last: 0,
    start: REST_POSE,
    frameDue: false,
    dirty: true,
    epoch: -1,
  });
  // Interactive surgical simulation composed from a catalogue code.
  const [sim, setSim] = useState<{
    plan: ComposedProcedure;
    region: AnatomyRegionId;
    roles: Map<string, HitRole>;
    accessInView: boolean;
    protect: { arteries: string[]; veins: string[]; nerves: string[] };
    nonce: number;
  } | null>(null);
  const simActive = Boolean(sim && regionId === sim.region && !isSimulated);
  const [simView, setSimView] = useState<SimView | null>(null);
  /** What lies beyond each divided vessel or nerve, traced once per structure and operation. */
  const [simConsequences, setSimConsequences] = useState<Consequence[]>([]);
  const consequenceCacheRef = useRef(new Map<string, string[]>());
  const [simTool, setSimTool] = useState('camera');
  const simToolRef = useRef(simTool);
  simToolRef.current = simTool;
  const simRef = useRef<{
    scene: SimScene;
    session: SimState;
    stroke: null | { points: THREE.Vector3[]; wall: THREE.Vector3[]; normal: THREE.Vector3; hits: Map<string, { hit: SimHit; point: THREE.Vector3; normal: THREE.Vector3 }>; onWall: boolean; length: number };
    hover: { x: number; y: number } | null;
    movedAt: number;
  } | null>(null);
  const simSessionRef = useRef<SimState | null>(null);
  /** The simulation's frame: whether it moved, and 'light' while simulated tissue moves (drawn like a camera move). */
  const simTickRef = useRef<((now: number) => boolean | 'light') | null>(null);
  // Simulation controls: freeze, slow motion, undo and stepping back, demonstration.
  const [simPaused, setSimPausedState] = useState(false);
  const simPausedRef = useRef(false);
  const setSimPaused = (v: boolean) => {
    simPausedRef.current = v;
    setSimPausedState(v);
  };
  const [simSpeed, setSimSpeedState] = useState(1);
  const simSpeedRef = useRef(1);
  const setSimSpeed = (v: number) => {
    simSpeedRef.current = v;
    setSimSpeedState(v);
  };
  const [simMode, setSimMode] = useState<SimMode>('clinician');
  const simHistoryRef = useRef<Array<{ snap: SimSnapshot; cp: SceneCheckpoint }>>([]);
  /** The step each restore point was taken in. */
  const [simHistory, setSimHistory] = useState<number[]>([]);
  const [simDemo, setSimDemo] = useState<'idle' | 'step' | 'play'>('idle');
  const simDemoRef = useRef(0);
  const stopSimDemo = () => {
    simDemoRef.current++;
    setSimDemo('idle');
  };
  // Nerve impulse or blood flow running over the atlas.
  const [signalMode, setSignalMode] = useState<SignalMode>('nerve');
  const [signal, setSignal] = useState<SignalSettings | null>(null);
  const [signalStats, setSignalStats] = useState<SignalStats | null>(null);
  const [signalBusy, setSignalBusy] = useState(false);
  const signalTickRef = useRef<((now: number) => boolean) | null>(null);
  const signalUniformsRef = useRef<SignalUniforms | null>(null);
  const signalSpeedRef = useRef(1);
  const signalFramedRef = useRef('');
  signalSpeedRef.current = signal?.speed ?? 1;
  /** Counts runs of the visual state, so the scenario re-applies itself after each. */
  const visualEpochRef = useRef(0);

  // حالات التحكم بالمشهد
  const [layerStates, setLayerStates] = useState<LayerStateMap>(createInitialLayerState);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedStructureId, setSelectedStructureId] = useState<string | null>(null);
  const [isolatedStructureId, setIsolatedStructureId] = useState<string | null>(null);
  /** Structures removed from the scene by the user, with undo/redo; the model files never change. */
  const [hiddenHist, setHiddenHist] = useState(emptyHiddenHistory);
  const hiddenSet = useMemo(() => new Set(hiddenHist.present), [hiddenHist.present]);
  const [activePathwayId, setActivePathwayId] = useState<string | null>(null);
  const [explodeFactor, setExplodeFactor] = useState(0);
  const [clipEnabled, setClipEnabled] = useState(false);
  // Cutting planes: start as the three body planes, nothing cut.
  const [clipPlanes, setClipPlanes] = useState<ClipPlaneSpec[]>(defaultClipPlanes);
  const [clipOutlines, setClipOutlines] = useState(false);
  const clipBoundsRef = useRef<{ key: string; box: THREE.Box3 | null } | null>(null);
  const clipOutlineRef = useRef<THREE.Group | null>(null);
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
  const [measureKind, setMeasureKind] = useState<'distance' | 'angle'>('distance');
  const [measuredAngle, setMeasuredAngle] = useState<number | null>(null);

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

  const [quality, setQuality] = useState<QualityChoice>(startingQuality);
  const qualityRef = useRef(quality);
  const [full, setFull] = useState(false);
  const [panelOpen, setPanelOpen] = useState(true);
  /** Small screens in full screen: the tools open over the model only when asked for. */
  const [toolsOpen, setToolsOpen] = useState(false);
  /** A large screen: while operating in full screen, the instruments get their own column. */
  const [wide, setWide] = useState(false);
  useEffect(() => {
    const mq = window.matchMedia('(min-width: 1024px)');
    const update = () => setWide(mq.matches);
    update();
    mq.addEventListener('change', update);
    return () => mq.removeEventListener('change', update);
  }, []);
  // The patient's opened scan: kept here so it outlives switching between views.
  const [scan, setScan] = useState<LoadedScan | null>(null);
  const [scanOpen, setScanOpen] = useState(true);
  const showScanPlanes = Boolean(scan && scanOpen && !isImaging);
  const showPanel = panelOpen && !isImaging;
  // Rail | context panel | 3D view | scan planes (hidden items take no column).
  const workstationCols = showPanel
    ? showScanPlanes
      ? 'xl:grid-cols-[3.25rem_19rem_minmax(0,1fr)_19rem]'
      : 'xl:grid-cols-[3.25rem_19rem_minmax(0,1fr)]'
    : showScanPlanes
    ? 'xl:grid-cols-[3.25rem_minmax(0,1fr)_19rem]'
    : 'xl:grid-cols-[3.25rem_minmax(0,1fr)]';
  // Raised to rebuild the view after the graphics card dropped it.
  const [epoch, setEpoch] = useState(0);
  const shellRef = useRef<HTMLElement | null>(null);
  const layoutRef = useRef<() => void>(() => {});
  const engineRef = useRef<AnatomyRenderer | null>(null);
  const rigRef = useRef<ViewRig>({
    home: null, zoom: 0, pivot: null, wheelAt: 0, wheelXY: [0, 0], glide: null,
    framed: true, moved: false, stale: true, movedAt: 0, contact: true,
    covered: { top: 0, bottom: 0, left: 0, right: 0 },
  });

  // مراجع Three.js
  const mountRef = useRef<HTMLDivElement | null>(null);
  const rendererRef = useRef<THREE.WebGLRenderer | null>(null);
  const sceneRef = useRef<THREE.Scene | null>(null);
  const cameraRef = useRef<THREE.PerspectiveCamera | null>(null);
  const controlsRef = useRef<OrbitControls | null>(null);
  const loadedSceneRef = useRef<LoadedAnatomyScene | null>(null);
  const markersGroupRef = useRef<THREE.Group | null>(null);
  const slicePlaneRef = useRef(new THREE.Plane(new THREE.Vector3(0, 1, 0), 0));


  // Models split by system (Z-Anatomy): the names of every structure, and which
  // system files have been started; each loads when its layer is first shown.
  const [structureIndex, setStructureIndex] = useState<StructureIndexEntry[]>([]);
  const [partsVersion, setPartsVersion] = useState(0);
  const [partsLoading, setPartsLoading] = useState(0);
  const [partError, setPartError] = useState<string | null>(null);
  const startedPartsRef = useRef<Set<string>>(new Set());
  const pendingFocusRef = useRef<string | null>(null);
  const framedAssetRef = useRef<string | null>(null);
  /** A procedure structure to show once its model's index has loaded. */
  const procFocusRef = useRef<AnatomyRef | null>(null);
  /** The open procedure's anatomy, kept solid while the rest of the region fades. */
  const [procHighlight, setProcHighlight] = useState<AnatomyRef[] | null>(null);
  /** Frame these structures together instead of one, on the next focus. */
  const procFrameRef = useRef<AnatomyRef[] | null>(null);
  // Saved workspaces (this device) and one waiting for its model to load.
  const [workspaces, setWorkspaces] = useState<SavedWorkspace[]>([]);
  const [workspaceMsg, setWorkspaceMsg] = useState<string | null>(null);
  const pendingWorkspaceRef = useRef<WorkspaceState | null>(null);
  // Actions from the studio assistant, applied once their region's model is ready.
  const pendingStudioRef = useRef<{ region: AnatomyRegionId; actions: StudioAction[] } | null>(null);
  const [studioTick, setStudioTick] = useState(0);
  const pendingViewRef = useRef<ViewPreset | null>(null);
  const [procRequest, setProcRequest] = useState<{ id: string; nonce: number } | null>(null);
  const studioActionsRef = useRef<(actions: StudioAction[]) => void>(() => undefined);
  // A procedure the assistant opened is not reopened when the tab is visited later.
  useEffect(() => {
    if (activeTab !== 'procedures') {
      setProcRequest(null);
      setScenarioRun(null);
      setSim(null);
    }
  }, [activeTab]);
  const [workspaceTick, setWorkspaceTick] = useState(0);
  const frameIdsRef = useRef<Set<string> | null>(null);
  const isSplitBundle = Boolean(activeBundle?.parts?.length);

  const structureIndexById = useMemo(() => new Map(structureIndex.map((e) => [e.id, e])), [structureIndex]);
  const members = useMemo(() => regionMembers(region, structureIndex), [region, structureIndex]);
  const pathways = useMemo(() => resolvePathways(structureIndex), [structureIndex]);
  const structureNames = useMemo(() => new Set(structureIndex.map((e) => e.nameEn)), [structureIndex]);
  // Structure tree in the Layers tab: the region's structures by layer.
  const [treeFilter, setTreeFilter] = useState('');
  const [openLayers, setOpenLayers] = useState<Set<AnatomicalLayerId>>(new Set());
  const tree = useMemo(() => structureTree(structureIndex, members.focus, treeFilter), [structureIndex, members.focus, treeFilter]);
  const activePathway = useMemo(() => pathways.find((p) => p.id === activePathwayId) || null, [pathways, activePathwayId]);
  const procHighlightIds = useMemo(() => {
    if (!procHighlight || !activeBundle) return null;
    const refs = procHighlight.filter((r) => r.bundleId === activeBundle.id);
    const ids = new Set(structureIndex.filter((e) => refs.some((r) => refMatches(e, r))).map((e) => e.id));
    return ids.size ? ids : null;
  }, [procHighlight, activeBundle, structureIndex]);

  const selectedStructure = useMemo(() => {
    if (!selectedStructureId) return null;
    const fromCatalog = ANATOMICAL_STRUCTURES.find((s) => s.id === selectedStructureId);
    if (fromCatalog) return fromCatalog;
    const fromIndex = structureIndexById.get(selectedStructureId);
    return fromIndex && activeBundle ? structureMetaFromIndex(fromIndex, activeBundle) : null;
  }, [selectedStructureId, structureIndexById, activeBundle]);

  const searchResults = useMemo(() => {
    if (!searchQuery.trim()) return [];
    if (structureIndex.length && activeBundle) {
      return searchStructureIndex(structureIndex, searchQuery, 12).map((e) => structureMetaFromIndex(e, activeBundle));
    }
    return searchAnatomicalStructures(searchQuery, { audience }).slice(0, 8);
  }, [searchQuery, audience, structureIndex, activeBundle]);

  useEffect(() => {
    setStructureIndex([]);
    // Node ids belong to one model: hidden structures do not carry over.
    setHiddenHist(emptyHiddenHistory());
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
    scene.background = new THREE.Color('#050607');

    const width = container.clientWidth || 720;
    const height = container.clientHeight || 520;

    const camera = new THREE.PerspectiveCamera(CAMERA_FOV, width / height, 0.05, 100);
    camera.position.set(0, 0.4, 4.4);

    const engine = new AnatomyRenderer(scene, camera, qualityTier(qualityRef.current.id));
    const renderer = engine.renderer;
    engine.setSize(width, height);
    engine.setTier(qualityTier(qualityRef.current.id), qualityRef.current.light);

    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.09;

    const markersGroup = new THREE.Group();
    markersGroup.name = 'clinical_markers_group';
    scene.add(markersGroup);

    sceneRef.current = scene;
    cameraRef.current = camera;
    rendererRef.current = renderer;
    engineRef.current = engine;
    controlsRef.current = controls;
    markersGroupRef.current = markersGroup;

    const rig = rigRef.current;
    Object.assign(rig, { home: null, zoom: 0, pivot: null, glide: null, framed: true, stale: true });
    controls.addEventListener('change', () => {
      rig.moved = true;
    });
    controls.addEventListener('start', () => {
      rig.glide = null;
      rig.zoom = 0;
      rig.framed = false;
    });

    // The wheel zooms on whatever is under the pointer (OrbitControls would always zoom on one fixed point).
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      e.stopPropagation();
      const now = performance.now();
      const far = Math.hypot(e.clientX - rig.wheelXY[0], e.clientY - rig.wheelXY[1]) > 24;
      if (!rig.pivot || far || now - rig.wheelAt > 260) {
        rig.pivot = pickPivot(e.clientX, e.clientY);
        rig.wheelXY = [e.clientX, e.clientY];
      }
      rig.wheelAt = now;
      const step = THREE.MathUtils.clamp(e.deltaMode === 1 ? e.deltaY * 16 : e.deltaY, -140, 140);
      rig.zoom = THREE.MathUtils.clamp(rig.zoom + step * 0.0017 * (e.ctrlKey ? 4 : 1), -1.4, 1.4);
      rig.glide = null;
      rig.framed = false;
    };
    container.addEventListener('wheel', onWheel, { capture: true, passive: false });

    // A graphics card under pressure can drop the view, leaving it blank. Rebuild it on the light setting.
    let rebuild = 0;
    const onLost = (e: Event) => {
      e.preventDefault();
      window.clearTimeout(rebuild);
      rebuild = window.setTimeout(() => {
        setQuality((q) => ({ ...q, id: 'performance' }));
        setEpoch((n) => n + 1);
      }, 400);
    };
    renderer.domElement.addEventListener('webglcontextlost', onLost);

    const placeLabels = () => {
      const labels = labelWorldRef.current;
      if (!labels.length) return;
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
    };

    const setPose = (p: CameraPose) => {
      camera.position.copy(p.position);
      controls.target.copy(p.target);
      rig.moved = true;
    };

    let frameId = 0;
    let last = performance.now();
    const animate = (now: number) => {
      frameId = requestAnimationFrame(animate);
      const dt = Math.min(120, Math.max(1, now - last));
      last = now;
      const { home } = rig;
      const pose = (): CameraPose => ({ position: camera.position, target: controls.target });
      const fit = home ? fitIn(home, camera, container, rig.covered) : 4;

      if (rig.glide) {
        const t = Math.min(1, (now - rig.glide.start) / rig.glide.ms);
        setPose(t >= 1 ? rig.glide.to : lerpPose(rig.glide.from, rig.glide.to, 1 - Math.pow(1 - t, 3)));
        if (t >= 1) rig.glide = null;
      } else if (home && rig.pivot && Math.abs(rig.zoom) > 0.0008) {
        const part = rig.zoom * (1 - Math.exp(-dt / 65));
        rig.zoom -= part;
        setPose(zoomAbout(pose(), rig.pivot, Math.exp(part), home, fit));
      }
      controls.update();
      if (rig.moved && home) {
        const back = clampPan(pose(), home);
        if (back) setPose(back);
        const limits = zoomLimits(home, fit);
        controls.minDistance = Math.min(limits.min, camera.position.distanceTo(controls.target));
        controls.maxDistance = limits.max;
        const { near, far } = depthRange(pose(), home);
        camera.near = near;
        camera.far = far;
        camera.updateProjectionMatrix();
      }

      const heartMoving = heartTickRef.current ? heartTickRef.current(now) : false;
      const scenarioMoving = scenarioTickRef.current ? scenarioTickRef.current(now) : false;
      const signalMoving = signalTickRef.current ? signalTickRef.current(now) : false;
      const simMoving = simTickRef.current ? simTickRef.current(now) : false;
      const beating = heartMoving || scenarioMoving || signalMoving || !!simMoving;
      if (rig.moved || (simMoving === 'light' && !heartMoving && !scenarioMoving && !signalMoving)) {
        // Moving tissue redraws every frame: like a camera move, it uses the lighter copies and an
        // adaptive resolution; the full picture returns once it rests.
        rig.moved = false;
        rig.stale = true;
        rig.movedAt = now;
        engine.drawMoving(dt);
        placeLabels();
      } else if (beating) {
        // Full detail while the heart moves, at a resolution the frame time allows; full resolution and contact shading return once it stops.
        engine.drawAnimating(dt);
        placeLabels();
        rig.stale = true;
        rig.movedAt = now;
      } else if (rig.stale && now - rig.movedAt > 140) {
        rig.stale = engine.drawStill(rig.contact, camera.position.distanceTo(controls.target));
        placeLabels();
      }
    };
    frameId = requestAnimationFrame(animate);

    const onResize = () => {
      if (!container || !rendererRef.current || !cameraRef.current) return;
      const w = container.clientWidth || 720;
      const h = container.clientHeight || 520;
      camera.aspect = w / h;
      // Full screen: centre the view in the space the panels leave free.
      const c = rig.covered;
      if (c.top || c.bottom || c.left || c.right) camera.setViewOffset(w, h, (c.right - c.left) / 2, (c.bottom - c.top) / 2, w, h);
      else camera.clearViewOffset();
      camera.updateProjectionMatrix();
      engine.setSize(w, h);
      if (rig.framed && rig.home && !rig.glide) {
        const dir = camera.position.clone().sub(controls.target).normalize();
        setPose({
          target: rig.home.center.clone(),
          position: dir.multiplyScalar(fitIn(rig.home, camera, container, rig.covered)).add(rig.home.center),
        });
      }
      rig.moved = true;
    };
    layoutRef.current = onResize;
    const resizeObserver = new ResizeObserver(onResize);
    resizeObserver.observe(container);

    return () => {
      cancelAnimationFrame(frameId);
      window.clearTimeout(rebuild);
      resizeObserver.disconnect();
      container.removeEventListener('wheel', onWheel, { capture: true });
      renderer.domElement.removeEventListener('webglcontextlost', onLost);
      controls.dispose();
      if (loadedSceneRef.current) {
        scene.remove(loadedSceneRef.current.root);
        disposeObject3D(loadedSceneRef.current.root);
        loadedSceneRef.current = null;
      }
      disposeObject3D(markersGroup);
      engine.dispose();
      engineRef.current = null;
      rendererRef.current = null;
      sceneRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isImaging, epoch]);

  // Anything React changed may change the picture: draw it once.
  useEffect(() => {
    rigRef.current.stale = true;
  });

  useEffect(() => {
    qualityRef.current = quality;
    saveQuality(window.localStorage, quality);
    const tier = qualityTier(quality.id);
    loadedSceneRef.current?.structureMeshes.forEach((list) =>
      list.forEach((m) => {
        const own = (m.userData.atlasMaterial ?? m.material) as THREE.Material | THREE.Material[];
        for (const mat of Array.isArray(own) ? own : [own]) applyTissueQuality(mat, tier, quality.light);
      })
    );
    engineRef.current?.setTier(tier, quality.light);
  }, [quality]);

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

    loadAnatomyBundle(activeBundle, controller.signal, { tier: qualityTier(qualityRef.current.id), light: qualityRef.current.light })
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
  }, [activeBundle, isImaging, epoch]);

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
      for (const l of ANATOMICAL_LAYERS) next[l.id] = { ...prev[l.id], visible: OPT_IN_LAYERS.has(l.id) ? prev[l.id].visible : members.layers.has(l.id) };
      return next;
    });
  }, [region, members]);

  useEffect(() => {
    setWorkspaces(loadWorkspaces(typeof window === 'undefined' ? undefined : window.localStorage));
  }, []);

  // A restored workspace, applied once its model and structure list have loaded.
  useEffect(() => {
    const ws = pendingWorkspaceRef.current;
    const loaded = loadedSceneRef.current;
    if (!ws || isLoadingModel || activeBundle?.id !== ws.bundleId || !structureIndex.length || loaded?.assetId !== ws.bundleId) return;
    pendingWorkspaceRef.current = null;
    pendingRegionFitRef.current = false;
    framedAssetRef.current = ws.bundleId;
    setViewMode(ws.viewMode);
    setLayerStates(ws.layers);
    setHiddenHist((h) => setHiddenStructures(h, ws.hidden.filter((id) => structureIndexById.has(id))));
    setIsolatedStructureId(ws.isolated && structureIndexById.has(ws.isolated) ? ws.isolated : null);
    setSelectedStructureId(ws.selected && structureIndexById.has(ws.selected) ? ws.selected : null);
    setExplodeFactor(ws.explode);
    setClipEnabled(ws.clipOn);
    setClipPlanes(ws.clips);
    setActivePathwayId(ws.pathwayId);
    setLabelsOn(ws.labels);
    setCompareIds([]);
    setCompareOnly(false);
    glideTo({ position: new THREE.Vector3(...ws.camera.position), target: new THREE.Vector3(...ws.camera.target) });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [structureIndex, members, activeBundle, isLoadingModel, workspaceTick]);

  // Studio assistant actions waiting for their region (declared after the region effect,
  // so layer changes land after the region's own layer choice).
  useEffect(() => {
    const p = pendingStudioRef.current;
    if (!p || p.region !== regionId || isLoadingModel || !structureIndex.length || activeBundle?.id !== region.bundleId) return;
    if (loadedSceneRef.current?.assetId !== region.bundleId) return;
    pendingStudioRef.current = null;
    for (const a of p.actions) applyStudioAction(a);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [structureIndex, members, activeBundle, isLoadingModel, studioTick, regionId]);

  // A structure picked in the procedure library, after its region's model is ready.
  useEffect(() => {
    const want = procFocusRef.current;
    if (!want || activeBundle?.id !== want.bundleId || !structureIndex.length) return;
    // Right after a model switch the list can still be the previous model's: wait for the right one.
    const entry = structureIndex.find((e) => refMatches(e, want));
    if (!entry) return;
    procFocusRef.current = null;
    pendingRegionFitRef.current = false;
    prepareProcFrame(entry.id);
    goToStructure(entry.id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [structureIndex, members, activeBundle]);

  // A procedure highlight shows its structures even when their system is hidden (skin at the umbilicus).
  useEffect(() => {
    if (!procHighlightIds) return;
    const layers = new Set<AnatomicalLayerId>();
    procHighlightIds.forEach((id) => {
      const layer = structureIndexById.get(id)?.layer;
      if (layer) layers.add(layer);
    });
    setLayerStates((prev) => {
      const hidden = [...layers].filter((l) => !prev[l]?.visible);
      if (!hidden.length) return prev;
      const next = { ...prev };
      for (const l of hidden) next[l] = { ...prev[l], visible: true };
      return next;
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [procHighlightIds]);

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
      loadAnatomyPart(loaded, part, { tier: qualityTier(qualityRef.current.id), light: qualityRef.current.light })
        .then(() => {
          if (loadedSceneRef.current !== loaded) return;
          setPartsVersion((v) => v + 1);
          warmPicking([...loaded.structureMeshes.values()].flat());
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

    const isCt = viewMode === 'ct_sim';
    // Planes span the region's structures, measured once per model, region and load.
    const boundsKey = `${loaded.assetId}|${partsVersion}|${regionId}`;
    if (clipBoundsRef.current?.key !== boundsKey) {
      const b = new THREE.Box3();
      loaded.structureMeshes.forEach((meshes, id) => {
        if (!members.focus || members.focus.has(id)) meshes.forEach((m) => b.expandByObject(m));
      });
      clipBoundsRef.current = { key: boundsKey, box: b.isEmpty() ? null : b };
    }
    const clipBox = clipBoundsRef.current.box;
    const activePlanes =
      clipEnabled && !isSimulated && clipBox ? clipPlanes.filter((p) => p.enabled).map((p) => clipPlaneFromSpec(p, clipBox)) : [];
    clipOutlineRef.current?.removeFromParent();
    clipOutlineRef.current?.traverse((o) => (o as THREE.LineLoop).geometry?.dispose());
    clipOutlineRef.current = null;
    if (clipOutlines && activePlanes.length && clipBox && sceneRef.current) {
      clipOutlineRef.current = planeOutlines(activePlanes, clipBox);
      sceneRef.current.add(clipOutlineRef.current);
    }

    // Surface shows the skin; the simulated CT shows every tissue of the region.
    let effectiveLayerStates: LayerStateMap = layerStates;
    if (viewMode === 'surface') effectiveLayerStates = { ...layerStates, skin: { visible: true, opacity: 0.92 } };
    if (viewMode === 'xray_sim') effectiveLayerStates = { ...layerStates, skeleton: { visible: true, opacity: 1 } };
    if (isCt) {
      effectiveLayerStates = { ...layerStates };
      for (const l of ANATOMICAL_LAYERS) {
        const wanted = !OPT_IN_LAYERS.has(l.id) && (!region.rules || members.layers.has(l.id));
        effectiveLayerStates[l.id] = { visible: wanted, opacity: 1 };
      }
    }

    // What the region shows: its structures, a pathway being traced, or two being compared.
    let focus = members.focus;
    let context: Set<string> | null = compareOnly ? null : members.context;
    if (compareOnly && compareIds.length) focus = new Set(compareIds);
    else if (focus && activePathway) focus = new Set([...focus, ...activePathway.orderedNodeIds]);
    else if (procHighlightIds && !activePathway) {
      context = new Set([...(focus ?? loaded.structureMeshes.keys()), ...members.context]);
      focus = procHighlightIds;
    }

    if (sceneRef.current) sceneRef.current.background = new THREE.Color(isSimulated ? '#000000' : '#050607');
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
      regionContext: context,
      hiddenIds: hiddenSet,
      contextOpacity: focus === procHighlightIds && procHighlightIds ? 0.06 : undefined,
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

    const rig = rigRef.current;
    const box = visibleBounds(loaded.structureMeshes);
    rig.home = box ? homeFromBox(box) : null;
    if (rig.home) engineRef.current?.frameLight(rig.home.center, rig.home.radius);
    // A single-model organ opens framed from the front; its shape differs from the body's.
    const camera = cameraRef.current;
    if (rig.home && camera && !isSplitBundle && framedAssetRef.current !== loaded.assetId) {
      framedAssetRef.current = loaded.assetId;
      const dir = new THREE.Vector3(0, 0.09, 1).normalize();
      glideTo({ target: rig.home.center.clone(), position: dir.multiplyScalar(fitIn(rig.home, camera, mountRef.current, rig.covered)).add(rig.home.center) }, true);
      const focusId = pendingFocusRef.current;
      if (focusId && loaded.structureMeshes.has(focusId)) {
        pendingFocusRef.current = null;
        requestAnimationFrame(() => focusOnStructure(focusId));
      }
    }
    // Contact shading reads solid surfaces only: not cuts, simulated scans or see-through layers.
    rig.contact =
      !isSimulated && !scenarioActive && !activePlanes.length && !activePathway && !(focus && context?.size) &&
      !Object.values(effectiveLayerStates).some((l) => l.visible && l.opacity < 0.99);
    visualEpochRef.current += 1;
    rig.stale = true;
  }, [
    layerStates,
    selectedStructureId,
    isolatedStructureId,
    activePathway,
    explodeFactor,
    clipEnabled,
    clipPlanes,
    clipOutlines,
    regionId,
    viewMode,
    isSimulated,
    loadTimeMs,
    partsVersion,
    members,
    region,
    compareOnly,
    compareIds,
    procHighlightIds,
    hiddenSet,
    ctPlane,
    ctPos,
    ctWindow,
    scenarioActive,
  ]);

  // Heartbeat, coronary flow and a blocked artery, on the heart region's meshes.
  // Runs after the visual state above and puts every mesh back as it was when it stops.
  useEffect(() => {
    const loaded = loadedSceneRef.current;
    if (!loaded || regionId !== 'heart' || isSimulated || (!heartBeating && !heartBlocked)) return;
    const blocked = heartBlocked ? downstreamOf(heartBlocked) : new Set<string>();
    type Part = {
      mesh: THREE.Mesh;
      materials: THREE.MeshPhysicalMaterial[];
      base: THREE.Vector3;
      scale: THREE.Vector3;
      colours: THREE.Color[];
      emissive: Array<[THREE.Color, number] | null>;
      centre: THREE.Vector3;
      beats: boolean;
      atrium: boolean;
      glow: { kind: 'artery' | 'vein' | 'aorta'; depth: number } | null;
      blocked: boolean;
    };
    const parts: Part[] = [];
    const box = new THREE.Box3();
    loaded.structureMeshes.forEach((meshes, id) => {
      const name = structureIndexById.get(id)?.nameEn ?? String(meshes[0]?.userData.nameEn ?? '');
      const vessel = coronaryVessel(name);
      const beats = BEATING_PARTS.test(name);
      if (!beats && !vessel && name !== AORTA) return;
      const glow = vessel ? { kind: vessel.kind, depth: vesselDepth(name) } : name === AORTA ? { kind: 'aorta' as const, depth: 0 } : null;
      meshes.forEach((mesh) => {
        if (beats) box.expandByObject(mesh);
        const materials = (Array.isArray(mesh.material) ? mesh.material : [mesh.material]) as THREE.MeshPhysicalMaterial[];
        parts.push({
          mesh,
          materials,
          base: mesh.position.clone(),
          scale: mesh.scale.clone(),
          colours: materials.map((m) => m.color.clone()),
          emissive: materials.map((m) => (m.emissive ? [m.emissive.clone(), m.emissiveIntensity] : null)),
          centre: new THREE.Vector3(),
          beats,
          atrium: ATRIA.test(name),
          glow,
          blocked: blocked.has(name),
        });
      });
    });
    if (!parts.length || box.isEmpty()) return;
    const centre = box.getCenter(new THREE.Vector3());
    for (const p of parts) p.centre.copy(p.mesh.parent ? p.mesh.parent.worldToLocal(centre.clone()) : centre);

    const grey = new THREE.Color('#4a5260');
    for (const p of parts) if (p.blocked) p.materials.forEach((m) => m.color.copy(grey));
    const arterial = new THREE.Color('#ff3b3b');
    const venous = new THREE.Color('#3f7dff');
    const offset = new THREE.Vector3();
    const start = performance.now();
    heartTickRef.current = heartBeating
      ? (now) => {
          const b = beatAt(now - start, heartBpmRef.current);
          for (const p of parts) {
            if (p.beats) {
              const s = 1 - (p.atrium ? 0.05 * b.atria : 0.055 * b.ventricles);
              p.mesh.scale.copy(p.scale).multiplyScalar(s);
              p.mesh.position.copy(p.centre).addScaledVector(offset.copy(p.base).sub(p.centre), s);
            }
            if (p.glow && !p.blocked && p.mesh.userData.structureId !== selectedStructureId) {
              const g = flowGlow(p.glow.kind, p.glow.depth, b);
              for (const m of p.materials) {
                if (!m.emissive) continue;
                m.emissive.copy(p.glow.kind === 'vein' ? venous : arterial);
                m.emissiveIntensity = 0.85 * g;
              }
            }
          }
          return true;
        }
      : null;
    rigRef.current.stale = true;
    return () => {
      heartTickRef.current = null;
      for (const p of parts) {
        p.mesh.position.copy(p.base);
        p.mesh.scale.copy(p.scale);
        p.materials.forEach((m, i) => {
          m.color.copy(p.colours[i]);
          const e = p.emissive[i];
          if (e && m.emissive) {
            m.emissive.copy(e[0]);
            m.emissiveIntensity = e[1];
          }
        });
      }
      rigRef.current.stale = true;
    };
  }, [heartBeating, heartBlocked, regionId, partsVersion, explodeFactor, structureIndexById, selectedStructureId, isSimulated]);


  /** What a signal trace runs on: every loaded structure's meshes, where the heart is, and the link distance. */
  const traceParts = (loaded: LoadedAnatomyScene) => {
    const parts: SignalPart[] = [];
    loaded.structureMeshes.forEach((meshes, id) => {
      const e = structureIndexById.get(id);
      if (!e) return;
      for (const mesh of meshes) parts.push({ id, name: e.nameEn, system: e.system, mesh });
    });
    let heartPoint: THREE.Vector3 | null = null;
    const lv = [...structureIndexById.values()].find((e) => e.nameEn === 'Left ventricle' && e.box);
    if (lv?.box && loaded.content) heartPoint = loaded.content.localToWorld(new THREE.Vector3(lv.box[0], lv.box[1], lv.box[2]));
    return { parts, heartPoint, link: 3 / (loaded.mmPerUnit ?? 10) };
  };

  // Nerve impulses and blood flow: traces the connected structures once, then moves pulses
  // along them in the shader. Puts materials, colours and geometry back when it stops.
  const signalKey = signal ? `${signal.mode}|${signal.stimulusId}|${signal.blockId}` : '';
  useEffect(() => {
    const loaded = loadedSceneRef.current;
    if (!signal || !loaded || isSimulated || isLoadingModel) {
      setSignalStats(null);
      return;
    }
    let cancelled = false;
    let undo: (() => void) | null = null;
    const abort = new AbortController();
    setSignalBusy(true);
    const timer = window.setTimeout(() => {
      if (cancelled) return;
      const { parts, heartPoint, link } = traceParts(loaded);
      const req: SignalRequest = { mode: signal.mode, stimulusId: signal.stimulusId, blockId: signal.blockId, heartPoint };
      // The trace runs in a worker; if the worker cannot run it, here as before.
      const { input, meshes } = signalInput(parts, req);
      computeSignalAsync(input, req, link, abort.signal)
        .then(
          (r) => (r ? toSignalField(meshes, r) : null),
          (err: unknown) => {
            if (err instanceof DOMException && err.name === 'AbortError') throw err;
            return buildSignalField(parts, req, link);
          }
        )
        .then((field) => {
          if (!cancelled) apply(field);
        })
        .catch(() => undefined);
    }, 30);

    const apply = (field: SignalField | null) => {
      const loaded = loadedSceneRef.current;
      if (!signal || !loaded) return;
      const mm = loaded.mmPerUnit ?? 10;
      setSignalBusy(false);
      if (!field || !field.reachedIds.size) {
        setSignalStats({ reached: 0, cutOffIds: field ? [...field.cutOffIds] : [], empty: true });
        return;
      }
      const colour = signal.mode === 'nerve' ? '#4ff3ff' : signal.mode === 'artery' ? '#ff3b3b' : '#3f8bff';
      const uniforms = createSignalUniforms(colour);
      const train = field.maxDistance / 5;
      uniforms.uSigSpeed.value = field.maxDistance / 6;
      uniforms.uSigSpacing.value = signal.mode === 'nerve' ? train : field.maxDistance / 6;
      uniforms.uSigWidth.value = uniforms.uSigSpacing.value * 0.2;
      uniforms.uSigMax.value = field.maxDistance;
      uniforms.uSigDir.value = signal.mode === 'vein' ? -1 : 1;
      // A pulse swells the surface by about 0.8 mm (1.2 mm for vessels), in the meshes' own units.
      const first = field.values.keys().next().value as THREE.Mesh | undefined;
      const worldPerLocal = first ? first.getWorldScale(new THREE.Vector3()).x || 1 : 1;
      uniforms.uSigSwell.value = (signal.mode === 'nerve' ? 0.8 : 1.2) / mm / worldPerLocal;
      signalUniformsRef.current = uniforms;
      const undoers: Array<() => void> = [];
      const patched = new Set<THREE.Material>();
      field.values.forEach((values, mesh) => {
        setSignalValues(mesh, values);
        undoers.push(() => setSignalValues(mesh, null));
        for (const m of Array.isArray(mesh.material) ? mesh.material : [mesh.material]) {
          if (patched.has(m)) continue;
          patched.add(m);
          undoers.push(attachSignal(m, uniforms));
        }
      });
      // Cut-off structures turn grey, the injured or occluded one dark red.
      const tint = (ids: Iterable<string>, colourTo: THREE.Color) => {
        for (const id of ids)
          for (const mesh of loaded.structureMeshes.get(id) ?? [])
            for (const m of (Array.isArray(mesh.material) ? mesh.material : [mesh.material]) as THREE.MeshPhysicalMaterial[]) {
              if (!m.color) continue;
              const before = m.color.clone();
              m.color.copy(colourTo);
              undoers.push(() => m.color.copy(before));
            }
      };
      // Reached structures darken so the pulses read clearly against them.
      tint(field.reachedIds, new THREE.Color(signal.mode === 'nerve' ? '#26313d' : signal.mode === 'artery' ? '#3a1418' : '#141d3a'));
      tint(field.cutOffIds, new THREE.Color('#4a5260'));
      if (signal.blockId) tint([signal.blockId], new THREE.Color('#7a1020'));
      // Time advances at the chosen speed, so changing it never makes the pulses jump.
      let last = performance.now();
      const still = prefersReducedMotion();
      if (still) uniforms.uSigTime.value = 60;
      signalTickRef.current = (now) => {
        if (!still) uniforms.uSigTime.value += (Math.max(0, now - last) / 1000) * signalSpeedRef.current;
        last = now;
        return !still;
      };
      undo = () => {
        signalTickRef.current = null;
        signalUniformsRef.current = null;
        for (let i = undoers.length - 1; i >= 0; i--) undoers[i]();
      };
      if (signalFramedRef.current !== signalKey) {
        signalFramedRef.current = signalKey;
        const camera = cameraRef.current;
        const box = new THREE.Box3();
        field.values.forEach((_, mesh) => box.expandByObject(mesh));
        if (camera && !box.isEmpty()) {
          const at = homeFromBox(box);
          const dist = fitDistance(at.size.clone().max(new THREE.Vector3(0.1, 0.1, 0.1)), camera.fov, camera.aspect, 1.25);
          glideTo({ target: at.center, position: new THREE.Vector3(0, 0.09, 1).normalize().multiplyScalar(dist).add(at.center) });
        }
      }
      setSignalStats({ reached: field.reachedIds.size, cutOffIds: [...field.cutOffIds].sort((a, b) => (structureIndexById.get(a)?.nameEn ?? a).localeCompare(structureIndexById.get(b)?.nameEn ?? b)), empty: false });
      rigRef.current.stale = true;
    };
    return () => {
      cancelled = true;
      abort.abort();
      window.clearTimeout(timer);
      setSignalBusy(false);
      undo?.();
      rigRef.current.stale = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [signalKey, partsVersion, explodeFactor, isSimulated, isLoadingModel, structureIndexById, regionId]);

  // Show the system the signal runs in.
  useEffect(() => {
    if (!signal) return;
    const layer: AnatomicalLayerId = signal.mode === 'nerve' ? 'nervous' : 'vascular';
    // The body wall would hide the signal: it fades, and the Layers tab can bring it back.
    setLayerStates((prev) => {
      const next = { ...prev, [layer]: { ...prev[layer], visible: true, opacity: 1 } };
      for (const l of ['skin', 'superficial_fascia', 'deep_fascia', 'muscles'] as AnatomicalLayerId[])
        if (prev[l]?.visible) next[l] = { ...prev[l], opacity: Math.min(prev[l].opacity, 0.15) };
      return next;
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [signal?.mode]);

  // Staged lesion scenario: builds its scene once the region's model is ready; the tick
  // moves the pose through the current stage and re-applies it after the visual state.
  useEffect(() => {
    const loaded = loadedSceneRef.current;
    const root = sceneRef.current;
    if (!scenarioActive || !scenario || !loaded || !root || isLoadingModel || activeBundle?.id !== region.bundleId) return;
    const built = buildScenarioScene({
      structureMeshes: loaded.structureMeshes,
      nameOf: (id, mesh) => structureIndexById.get(id)?.nameEn ?? String(mesh.userData.nameEn ?? ''),
      scenario,
      root,
    });
    if (!built) return;
    const frame = (kind: 'region' | 'liver' | 'host') => {
      const camera = cameraRef.current;
      if (!camera) return;
      if (kind === 'region') return viewFrom('anterior');
      const at = homeFromBox(kind === 'host' ? built.hostBox : built.liverBox);
      const dist = fitDistance(at.size.clone().max(new THREE.Vector3(0.1, 0.1, 0.1)), camera.fov, camera.aspect, kind === 'host' ? 1.7 : 1.3);
      glideTo({ target: at.center, position: new THREE.Vector3(0, 0.09, 1).normalize().multiplyScalar(dist).add(at.center) });
    };
    const clock = scenarioClockRef.current;
    clock.epoch = -1;
    clock.dirty = true;
    scenarioTickRef.current = (now) => {
      const run = scenarioRunRef.current;
      const c = scenarioClockRef.current;
      const stage = run && run.stage >= 0 ? scenario.stages[run.stage] : null;
      let pose = REST_POSE;
      let moving = false;
      if (stage && run) {
        if (c.frameDue) {
          c.frameDue = false;
          frame(stage.frame);
        }
        if (!run.paused && c.last) c.elapsed += now - c.last;
        const t = prefersReducedMotion() ? 1 : c.elapsed / (stage.seconds * 1000);
        pose = poseAt(c.start, stage.keys, t);
        moving = t < 1 && !run.paused;
      }
      c.last = now;
      const fresh = c.epoch !== visualEpochRef.current;
      if (fresh) {
        built.snapshot();
        c.epoch = visualEpochRef.current;
      }
      if (fresh || moving || c.dirty) {
        c.dirty = false;
        built.apply(pose, new Set(stage?.solid ?? []));
        rigRef.current.contact = false;
        rigRef.current.stale = true;
      }
      return moving;
    };
    rigRef.current.stale = true;
    return () => {
      scenarioTickRef.current = null;
      built.dispose();
      rigRef.current.stale = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [scenarioActive, scenario, partsVersion, explodeFactor, isLoadingModel, activeBundle, structureIndexById]);

  // A new stage (or the same one again) starts from where the stages before it end.
  useEffect(() => {
    const c = scenarioClockRef.current;
    if (!scenario || !scenarioRun) return;
    c.dirty = true;
    if (c.nonce === scenarioRun.nonce) return;
    c.nonce = scenarioRun.nonce;
    c.elapsed = 0;
    c.last = 0;
    c.start = stageStartPose(scenario, scenarioRun.stage);
    c.frameDue = scenarioRun.stage >= 0;
  }, [scenarioRun, scenario]);

  // The scenario shows the body wall, organs and vessels of its region.
  useEffect(() => {
    if (!scenarioActive) return;
    setLayerStates((prev) => {
      const next = { ...prev };
      for (const l of ['skin', 'superficial_fascia', 'deep_fascia', 'muscles', 'organs', 'vascular'] as AnatomicalLayerId[]) next[l] = { ...prev[l], visible: true, opacity: 1 };
      return next;
    });
  }, [scenarioActive]);

  // ---- Interactive surgical simulation ----

  const simCm = () => 10 / (loadedSceneRef.current?.mmPerUnit ?? 10);
  /** Surface normal at a hit, in world space, facing the viewer. */
  const worldNormal = (h: THREE.Intersection): THREE.Vector3 => {
    const n = h.face ? h.face.normal.clone().transformDirection(h.object.matrixWorld) : new THREE.Vector3(0, 0, 1);
    const cam = cameraRef.current;
    if (cam && n.dot(cam.position.clone().sub(h.point)) < 0) n.negate();
    return n;
  };

  /** The region for a simulation: the chest for chest openings, else the smallest region that shows the target. */
  const simRegionFor = (plan: ComposedProcedure, entries: StructureIndexEntry[]): AnatomyRegionId => {
    const route = plan.route;
    const first: AnatomyRegionId[] =
      route === 'sternotomy' || route === 'thoracotomy' || route === 'thoracoscopic'
        ? ['thorax']
        : route === 'laparotomy' || route === 'laparoscopic'
          ? ['abdomen', 'pelvis']
          : route === 'endovascular' && plan.system.code === '2'
            ? ['heart']
            : [];
    const t = plan.target.structures;
    if (!t.length) return plan.region;
    const candidates: AnatomyRegionId[] = [...first, 'abdomen', 'thorax', 'pelvis', 'neck', 'head', 'upper_limb', 'lower_limb', 'heart', 'lungs', 'digestive'];
    return regionForStructure({ bundleId: ZANATOMY_BUNDLE_ID, name: t[0].nameEn, role: 'target' }, t.map((e) => e.id), entries, candidates) ?? plan.region;
  };

  /** Composes the simulation of a catalogue code and opens it in the procedures tab. */
  const startSimulation = async (code: string) => {
    // Operating takes the whole screen (asked for at once, while the click still counts as the user's).
    const entered = !full;
    if (entered) void toggleFull();
    const [cat, entries] = await Promise.all([loadPcsCatalogue(), loadIndex(ZANATOMY_BUNDLE_ID)]);
    const entry = cat ? pcsEntry(cat, code) : null;
    const plan = entry ? composeProcedure(entry, entries) : null;
    if (!plan) {
      if (entered) void leaveFull();
      return;
    }
    const near = nearbyStructures(plan.target.structures, entries, 6);
    const roles = new Map<string, HitRole>();
    for (const e of [...near.nerves, ...near.organs]) roles.set(e.id, 'protect');
    for (const e of [...near.arteries, ...near.veins]) roles.set(e.id, 'supply');
    for (const e of plan.target.structures) roles.set(e.id, 'target');
    const target = simRegionFor(plan, entries);
    // Catheters go in at the groin; when the opened region does not include those vessels the
    // access step is done off view.
    const reg = ANATOMY_REGIONS.find((r) => r.id === target);
    const members = reg ? regionMembers(reg, entries) : null;
    const accessInView =
      !members?.focus || entries.some((e) => /^(common )?femoral (artery|vein)/i.test(e.nameEn) && (members.focus!.has(e.id) || members.context.has(e.id)));
    setScenarioRun(null);
    setSignal(null);
    setProcHighlight(null);
    setIsolatedStructureId(null);
    setSelectedStructureId(null);
    setActivePathwayId(null);
    setCompareIds([]);
    if (isSimulated) setViewMode('dissection');
    setActiveTab('procedures');
    setSimTool('camera');
    setSimView(null);
    if (runs(environmentForSystem(plan.system.code), 'cardiac-cycle')) setHeartBeating(true);
    setSim((prev) => ({
      plan,
      region: target,
      roles,
      accessInView,
      protect: { arteries: near.arteries.map((e) => e.nameEn), veins: near.veins.map((e) => e.nameEn), nerves: near.nerves.map((e) => e.nameEn) },
      nonce: (prev?.nonce ?? 0) + 1,
    }));
    if (target !== regionId) setRegionId(target);
  };

  // A new simulation (or a restart) starts a fresh session.
  useEffect(() => {
    simHistoryRef.current = [];
    setSimHistory([]);
    stopSimDemo();
    setSimPaused(false);
    if (!sim) {
      simSessionRef.current = null;
      setSimView(null);
      setLiveSimulation(null);
      return;
    }
    simSessionRef.current = startSession(sim.plan, { accessInView: sim.accessInView });
  }, [sim]);
  useEffect(() => () => setLiveSimulation(null), []);

  // The simulation shows the body wall over organs, vessels and nerves; routes that go
  // through vessels or natural openings see through the wall.
  useEffect(() => {
    if (!simActive || !sim) return;
    const through = ['endovascular', 'needle', 'oral', 'anal', 'urethral', 'vaginal', 'nasal', 'ear'].includes(sim.plan.route);
    setLayerStates((prev) => {
      const next = { ...prev };
      for (const l of ['organs', 'vascular', 'nervous', 'skeleton'] as AnatomicalLayerId[]) next[l] = { ...prev[l], visible: true, opacity: 1 };
      for (const l of ['skin', 'superficial_fascia', 'deep_fascia', 'muscles'] as AnatomicalLayerId[]) next[l] = { ...prev[l], visible: true, opacity: through ? 0.15 : 1 };
      return next;
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [simActive, sim?.nonce]);

  // Builds the simulator on the region's model once it is ready and runs it every frame.
  useEffect(() => {
    const loaded = loadedSceneRef.current;
    const root = sceneRef.current;
    const session = simSessionRef.current;
    if (!sim || !simActive || !session || !loaded || !root || isLoadingModel || activeBundle?.id !== region.bundleId) return;
    const unitsPerCm = 10 / (loaded.mmPerUnit ?? 10);
    const down = new THREE.Vector3(0, 0, -1); // supine: the back faces the table
    let scene: SimScene | null = null;
    const tissueNoted = new Map<string, number>();
    const castDown = (from: THREE.Vector3) => {
      const ray = new THREE.Raycaster(from, down, 0, 60 * unitsPerCm);
      const meshes = visibleMeshList();
      const hits = engineRef.current ? engineRef.current.withFullDetail(() => intersectMeshes(ray, meshes)) : intersectMeshes(ray, meshes);
      const h = hits.find((x) => !scene?.isOpen(x.point, x.object));
      return h ? { point: h.point.clone(), normal: worldNormal(h) } : null;
    };
    scene = buildSimScene({
      structureMeshes: loaded.structureMeshes,
      entryOf: (id) => structureIndexById.get(id),
      root,
      unitsPerCm,
      route: sim.plan.route,
      roles: sim.roles,
      castDown,
      flow: (() => {
        const env = environmentForSystem(sim.plan.system.code);
        return { arteries: runs(env, 'arterial-pulse'), veins: runs(env, 'venous-flow') };
      })(),
      motion: (() => {
        const env = environmentForSystem(sim.plan.system.code);
        return { respiration: runs(env, 'respiration'), peristalsis: runs(env, 'peristalsis'), csf: runs(env, 'csf-flow'), urine: runs(env, 'urine-flow'), bile: runs(env, 'biliary-flow') };
      })(),
      // Tears and opened tissue planes go into the event log, once per structure every few seconds.
      onTissue: (events) => {
        const now = performance.now();
        for (const e of events) {
          // A tear oozes where it happened, facing the surgeon, until diathermy or a suture stops it.
          if (e.kind === 'tissue') {
            const nm = structureIndexById.get(e.structureId)?.nameEn ?? e.structureId;
            const bleed = simTearBleed(session, e.structureId, nm);
            const cam = cameraRef.current;
            if (bleed && simRef.current) {
              const at = new THREE.Vector3(e.at[0], e.at[1], e.at[2]);
              const normal = cam ? cam.position.clone().sub(at).normalize() : new THREE.Vector3(0, 0, 1);
              simRef.current.scene.addBleed(bleed, at, normal);
            }
          }
          const k = `${e.kind}|${e.structureId}`;
          if (now - (tissueNoted.get(k) ?? -1e9) < 3000) continue;
          tissueNoted.set(k, now);
          const nm = structureIndexById.get(e.structureId)?.nameEn ?? e.structureId;
          if (e.kind === 'tissue') simNote(session, 'warning', { ar: `تمزق النسيج بالشد: ${nm}. ينزّ الدم من التمزق: أوقفه بالكيّ أو الخياطة.`, en: `Tissue torn by traction: ${nm}. The tear oozes: stop it with diathermy or a suture.` });
          else simNote(session, 'info', { ar: `انفصل المستوى النسيجي تحت: ${nm}`, en: `Tissue plane opened beneath: ${nm}` });
        }
      },
      onOrgan: (events) => {
        const now = performance.now();
        for (const e of events) {
          const organ = ORGAN_BODIES[e.key];
          const result = e.kind === 'tear' ? organ.injury[e.site] : null;
          // A torn organ or attachment that bleeds oozes where it tore, until diathermy or a suture stops it;
          // a torn heart bleeds with the beat, sized by the chamber as a cut into it is.
          if (result === 'bleeding' || result === 'cardiac') {
            const box = structureIndexById.get(e.structureId)?.box;
            const heart = result === 'cardiac' ? { calibre: box ? Math.min(box[3], box[4], box[5]) : undefined } : undefined;
            const bleed = simTearBleed(session, e.structureId, organ.nameEn, heart);
            const cam = cameraRef.current;
            if (bleed && simRef.current) {
              const at = new THREE.Vector3(e.at[0], e.at[1], e.at[2]);
              const normal = cam ? cam.position.clone().sub(at).normalize() : new THREE.Vector3(0, 0, 1);
              simRef.current.scene.addBleed(bleed, at, normal);
            }
          }
          const k = `organ|${e.key}|${e.kind}|${e.site}`;
          if (now - (tissueNoted.get(k) ?? -1e9) < 3000) continue;
          tissueNoted.set(k, now);
          const n = { ar: organ.nameAr, en: organ.nameEn };
          if (e.kind === 'damage') {
            simNote(session, 'warning', { ar: `كدمة في ${n.ar} من الشدّ الزائد`, en: `${n.en} bruised by overstretching` });
          } else if (result === 'cardiac') {
            simNote(session, 'error', { ar: `تمزّق ${e.site === 'attachment' ? `اتصال ${n.ar} بأوعيته الكبرى` : n.ar} بالشدّ: ينزف مع كل نبضة: أغلقه بالخياطة.`, en: `${e.site === 'attachment' ? `${n.en} torn from its great vessels` : `${n.en} torn`} by traction: it bleeds with every beat; close it with a suture.` });
          } else if (e.site === 'attachment') {
            simNote(session, 'warning', { ar: `تمزّق ارتباط ${n.ar} بالشدّ: ينزّ الدم: أوقفه بالكيّ أو الخياطة.`, en: `${n.en} torn from its attachment by traction: it oozes; stop it with diathermy or a suture.` });
          } else if (result === 'bile') {
            simNote(session, 'warning', { ar: `تمزّق جدار ${n.ar} بالشدّ: تسرّب الصفراء إلى الجرح.`, en: `${n.en} wall torn by traction: bile leaks into the wound.` });
          } else if (result === 'gastric') {
            simNote(session, 'warning', { ar: `تمزّق جدار ${n.ar} بالشدّ: انسكب محتوى المعدة في الجرح.`, en: `${n.en} wall torn by traction: stomach content spills into the wound.` });
          } else if (result === 'pancreatic') {
            simNote(session, 'warning', { ar: `تمزّق ${n.ar} بالشدّ: تسرّب العصارة البنكرياسية إلى الجرح.`, en: `${n.en} torn by traction: pancreatic juice leaks into the wound.` });
          } else if (result === 'urine') {
            simNote(session, 'warning', { ar: `تمزّق جدار ${n.ar} بالشدّ: تسرّب البول إلى الجرح.`, en: `${n.en} wall torn by traction: urine leaks into the wound.` });
          } else if (result === 'air') {
            simNote(session, 'warning', { ar: `تمزّق سطح ${n.ar} بالشدّ: تسرّب الهواء منه.`, en: `${n.en} surface torn by traction: it leaks air.` });
          } else if (result === 'enteric') {
            simNote(session, 'warning', { ar: `تمزّق جدار ${n.ar} بالشدّ: انسكب محتوى الأمعاء في الجرح.`, en: `${n.en} wall torn by traction: bowel content spills into the wound.` });
          } else {
            simNote(session, 'warning', { ar: `تمزّق ${n.ar} بالشدّ: ينزّ الدم: أوقفه بالكيّ أو الخياطة.`, en: `${n.en} torn by traction: it oozes; stop it with diathermy or a suture.` });
          }
        }
      },
    });
    scene.setTool(simToolRef.current);
    const built = scene;
    simRef.current = { scene: built, session, stroke: null, hover: null, movedAt: 0 };

    // Frame the operative field: the target and a margin around it, from the front.
    const camera = cameraRef.current;
    const box = new THREE.Box3();
    sim.roles.forEach((role, id) => {
      if (role === 'target') loaded.structureMeshes.get(id)?.forEach((m) => m.visible && box.expandByObject(m));
    });
    if (camera && !box.isEmpty()) {
      const at = homeFromBox(box);
      const dist = fitDistance(at.size.clone().max(new THREE.Vector3(16, 16, 16).multiplyScalar(unitsPerCm)), camera.fov, camera.aspect, 1.6);
      glideTo({ target: at.center, position: new THREE.Vector3(0, 0.2, 1).normalize().multiplyScalar(dist).add(at.center) });
    } else viewFrom('anterior');

    let clock = 0; // simulated seconds: they slow down with the speed control and stop while paused
    let last = 0;
    let lastPub = 0;
    let lastKey = '';
    const publish = () => {
      const s = session;
      const open = s.bleeds.filter((b) => !b.stopped);
      const tissue = built.tissue();
      const key = `${s.step}|${s.progress}|${s.done}|${s.errors}|${Math.round(s.lost)}|${s.arrested}|${open.length}|${s.events.length}|${s.divided.length}|${tissue ? [tissue.layers.length, tissue.held, tissue.planes, tissue.torn, tissue.sutures, Math.round(tissue.maxStrain * 20), ...tissue.organs.map((o) => `${Math.round(o.tension * 10)}/${Math.round(o.strain * 10)}/${o.damaged}/${o.torn}/${o.attachmentsTorn}`)].join(',') : '-'}`;
      if (key === lastKey) return;
      lastKey = key;
      setSimView({
        step: s.step,
        progress: s.progress,
        done: s.done,
        errors: s.errors,
        lost: s.lost,
        arrested: s.arrested,
        openBleeds: open.map((b) => ({ id: b.id, name: b.name, kind: b.kind })),
        events: s.events.slice(-30),
        divided: s.divided.map((d) => ({ ...d })),
        tissue,
      });
      setLiveSimulation({
        code: sim.plan.code,
        step: s.step,
        done: s.done,
        errors: s.errors,
        openBleeds: open.map((b) => b.name),
        lost: Math.round(s.lost),
        arrested: s.arrested,
        injured: s.divided.filter((d) => !d.planned).map((d) => d.name),
      });
    };
    publish();
    simTickRef.current = (now) => {
      const r = simRef.current;
      if (!r) return false;
      const real = last ? (now - last) / 1000 : 0;
      last = now;
      if (r.hover && cameraRef.current) {
        const h = raycastAt(r.hover.x, r.hover.y);
        r.scene.moveTool(h?.point ?? null, h ? worldNormal(h) : null, cameraRef.current);
        r.hover = null;
      }
      if (simPausedRef.current) return now - r.movedAt < 300;
      const dt = real * simSpeedRef.current;
      clock += dt;
      const pulse = beatAt(clock * 1000, heartBpmRef.current).ventricles;
      simTick(r.session, dt, pulse);
      const moving = r.scene.tick(dt, pulse, r.session.arrested);
      if (now - lastPub > 250) {
        lastPub = now;
        publish();
      }
      if (r.scene.tissueMoving()) return 'light';
      return moving || now - r.movedAt < 300 || r.session.bleeds.some((b) => !b.stopped);
    };
    rigRef.current.stale = true;
    return () => {
      simTickRef.current = null;
      built.dispose();
      simRef.current = null;
      rigRef.current.stale = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sim, simActive, partsVersion, isLoadingModel, activeBundle, structureIndexById]);

  // Consequences of divided vessels and nerves: each one is traced once (in the worker), then
  // the scene tints what lies beyond the cuts. Undo shortens the list and the tint follows.
  const dividedKey = simView?.divided.map((d) => d.structureId).join('|') ?? '';
  useEffect(() => {
    consequenceCacheRef.current = new Map();
    setSimConsequences([]);
  }, [sim]);
  useEffect(() => {
    const loaded = loadedSceneRef.current;
    const divided = simView?.divided ?? [];
    if (!sim || !simActive || !loaded || isLoadingModel) return;
    let cancelled = false;
    const abort = new AbortController();
    const cache = consequenceCacheRef.current;
    const show = () => {
      const list: Consequence[] = divided.map((d) => ({ cause: d, kind: consequenceKind(d), affectedIds: cache.get(d.structureId) ?? [] }));
      setSimConsequences(list);
      simRef.current?.scene.setAffected(affectedMap(list));
      if (simRef.current) simRef.current.movedAt = performance.now();
      rigRef.current.stale = true;
    };
    const todo = divided.filter((d) => !cache.has(d.structureId));
    if (!todo.length) {
      show();
      return;
    }
    const { parts, heartPoint, link } = traceParts(loaded);
    void (async () => {
      for (const d of todo) {
        const req: SignalRequest = { ...traceRequest(d), heartPoint };
        const { input } = signalInput(parts, req);
        const r = await computeSignalAsync(input, req, link, abort.signal).catch(() => null);
        if (cancelled) return;
        cache.set(d.structureId, affectedFrom(d, r));
      }
      show();
    })();
    return () => {
      cancelled = true;
      abort.abort();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dividedKey, sim, simActive, isLoadingModel, partsVersion, activeBundle]);

  /** A restore point before an act, for undo and stepping back. */
  const simRecord = () => {
    const r = simRef.current;
    if (!r) return;
    simHistoryRef.current.push({ snap: simSnapshot(r.session), cp: r.scene.checkpoint() });
    if (simHistoryRef.current.length > 60) simHistoryRef.current.shift();
    setSimHistory(simHistoryRef.current.map((h) => h.snap.step));
  };

  /** Back to a restore point: the last act (undo), the start of this step, or of the previous one. */
  const simBack = (to: 'undo' | 'stage' | 'previous') => {
    const r = simRef.current;
    const hs = simHistoryRef.current;
    if (!r || !hs.length) return;
    const cur = r.session.step;
    let i = hs.length - 1;
    if (to === 'stage') i = hs.findIndex((h) => h.snap.step === cur);
    if (to === 'previous') {
      const prev = Math.max(-1, ...hs.map((h) => h.snap.step).filter((x) => x < cur));
      i = hs.findIndex((h) => h.snap.step === prev);
    }
    if (i < 0) return;
    stopSimDemo();
    simRestore(r.session, hs[i].snap);
    r.scene.rollback(hs[i].cp, r.session.bleeds);
    simHistoryRef.current = hs.slice(0, i);
    setSimHistory(simHistoryRef.current.map((h) => h.snap.step));
    const through = r.scene.throughWall();
    setLayerStates((prev) => {
      const next = { ...prev };
      for (const l of ['skin', 'superficial_fascia', 'deep_fascia', 'muscles'] as AnatomicalLayerId[]) next[l] = { ...prev[l], visible: true, opacity: through ? 0.15 : 1 };
      return next;
    });
    r.movedAt = performance.now();
    rigRef.current.stale = true;
  };

  /** Shows in 3D what an act did. */
  const applySimEffect = (
    fx: SimEffect,
    at: { point: THREE.Vector3; normal: THREE.Vector3; structureId: string } | null,
    stroke: NonNullable<NonNullable<typeof simRef.current>['stroke']> | null
  ) => {
    const r = simRef.current;
    if (!r || !sim) return;
    const sc = r.scene;
    if (fx.incise && stroke?.wall.length) sc.incise(stroke.wall, stroke.normal, false);
    if (fx.saw && stroke?.points.length) sc.incise(stroke.points, stroke.normal, true);
    for (const b of fx.newBleeds) {
      const h = stroke?.hits.get(b.structureId) ?? at;
      if (h) sc.addBleed(b, h.point, h.normal);
    }
    if (fx.port) {
      if (at) sc.port(at.point, at.normal);
      else if (stroke?.points.length) sc.port(stroke.points[0], stroke.normal);
    }
    if (at) {
      if (fx.clip) sc.clipAt(at.point, at.normal);
      if (fx.device) sc.markDevice(at.point, at.normal, '#a5b4fc');
      if (fx.energy && at.structureId) sc.glow(at.structureId, '#ff8a3d');
      if (fx.suction) sc.suction(at.point);
      if (fx.scope) glideTo({ target: at.point.clone(), position: at.point.clone().addScaledVector(at.normal, 14 * simCm()) });
    }
    if (fx.retract) sc.retract();
    if (fx.close) sc.close();
    // With the ports in, the scope looks from inside: the wall fades and work goes on behind it.
    const s = r.session;
    if (fx.advanced && s.plan.steps[s.step - 1]?.goal === 'port') {
      sc.seeThroughWall();
      setLayerStates((prev) => {
        const next = { ...prev };
        for (const l of ['skin', 'superficial_fascia', 'deep_fascia', 'muscles'] as AnatomicalLayerId[]) next[l] = { ...prev[l], visible: true, opacity: 0.15 };
        return next;
      });
    }
    if (fx.removeTarget) sc.removeStructures([...sim.roles].filter(([, role]) => role === 'target').map(([id]) => id));
    r.movedAt = performance.now();
    rigRef.current.stale = true;
  };

  const addSimStrokePoint = (hit: THREE.Intersection) => {
    const r = simRef.current;
    const st = r?.stroke;
    if (!r || !st) return;
    const prev = st.points[st.points.length - 1];
    if (prev) st.length += prev.distanceTo(hit.point) / simCm();
    st.points.push(hit.point.clone());
    const id = String(hit.object.userData.structureId || '');
    const sh = r.scene.hitFor(id, hit.object);
    if (sh.kind === 'wall') {
      st.onWall = true;
      st.wall.push(hit.point.clone());
    } else if (!st.hits.has(id)) st.hits.set(id, { hit: sh, point: hit.point.clone(), normal: worldNormal(hit) });
    if (toolAction(simToolRef.current) === 'suction') r.scene.suction(hit.point);
    r.movedAt = performance.now();
  };

  /** A click with the instrument in hand. */
  const simTap = (hit: THREE.Intersection | null) => {
    const r = simRef.current;
    if (!r || simPausedRef.current) return;
    stopSimDemo();
    const id = hit ? String(hit.object.userData.structureId || '') : '';
    const sh = hit ? { ...r.scene.hitFor(id, hit.object), onIncision: r.scene.insideOpening(hit.point) } : null;
    const point = hit?.point.clone();
    const normal = hit ? worldNormal(hit) : null;
    const vesselTool = ['clip', 'suture'].includes(toolAction(simToolRef.current ?? ''));
    const bleed = point ? r.scene.nearestBleed(point, 3, vesselTool) ?? undefined : undefined;
    simRecord();
    const fx = simAct(r.session, { type: 'tap', tool: simToolRef.current, hit: sh, bleed });
    applySimEffect(fx, point && normal ? { point, normal, structureId: id } : null, null);
  };

  const chooseSimTool = (tool: string) => {
    setSimTool(tool);
    simRef.current?.scene.setTool(tool);
    if (controlsRef.current) controlsRef.current.enabled = true;
  };

  type SimStroke = NonNullable<NonNullable<typeof simRef.current>['stroke']>;
  /** Where a demonstrated move acts, found in the model on show. */
  const simLocate = (m: DemoMove): { hit: SimHit | null; at: { point: THREE.Vector3; normal: THREE.Vector3; structureId: string } | null; stroke?: SimStroke } | null => {
    const r = simRef.current;
    const loaded = loadedSceneRef.current;
    const camera = cameraRef.current;
    if (!r || !sim || !loaded || !camera) return null;
    const cm = simCm();
    const meshesOf = (ids: string[]) => ids.flatMap((id) => (loaded.structureMeshes.get(id) ?? []).filter((x) => x.visible));
    const centreOf = (ids: string[]) => {
      const b = new THREE.Box3();
      meshesOf(ids).forEach((x) => b.expandByObject(x));
      return b.isEmpty() ? null : b.getCenter(new THREE.Vector3());
    };
    const castTo = (to: THREE.Vector3) => {
      const ray = new THREE.Raycaster(camera.position.clone(), to.clone().sub(camera.position).normalize());
      const meshes = visibleMeshList();
      return engineRef.current ? engineRef.current.withFullDetail(() => intersectMeshes(ray, meshes)) : intersectMeshes(ray, meshes);
    };
    const idOf = (h: THREE.Intersection) => String(h.object.userData.structureId || '');
    const idsWith = (role: HitRole) => [...sim.roles].filter(([, x]) => x === role).map(([id]) => id);
    const targets = idsWith('target');
    const centre = centreOf(targets) ?? controlsRef.current?.target.clone() ?? new THREE.Vector3();
    const facing = camera.position.clone().sub(centre).normalize();
    const onStructure = (ids: string[]) => {
      const c = centreOf(ids);
      if (!c) return null;
      const h = r.scene.reachable(castTo(c)).find((x) => ids.includes(idOf(x)));
      if (h) return { point: h.point.clone(), normal: worldNormal(h), id: idOf(h), mesh: h.object };
      const mesh = meshesOf(ids)[0];
      return { point: c, normal: camera.position.clone().sub(c).normalize(), id: ids[0], mesh };
    };
    const onWall = (to: THREE.Vector3, bone = false) => {
      const h = castTo(to).find((x) => {
        const k = r.scene.hitFor(idOf(x), x.object).kind;
        return k === 'wall' || (bone && k === 'bone');
      });
      return h ? { point: h.point.clone(), normal: worldNormal(h) } : null;
    };
    const wallHit = (onIncision = false): SimHit => ({ structureId: '', name: 'Body wall', kind: 'wall', role: 'other', onIncision });
    const targetName = sim.plan.target.structures[0]?.nameEn ?? sim.plan.target.label;
    const at = (p: { point: THREE.Vector3; normal: THREE.Vector3 }, structureId = '') => ({ point: p.point, normal: p.normal, structureId });
    const s = r.session;
    switch (m.where) {
      case 'bleed': {
        const b = m.bleed != null ? r.scene.bleedAt(m.bleed) : null;
        return { hit: null, at: b ? at(b) : null };
      }
      case 'target': {
        const loc = targets.length ? onStructure(targets) : null;
        if (!loc) return { hit: { structureId: '', name: targetName, kind: 'organ', role: 'target' }, at: { point: centre, normal: facing, structureId: '' } };
        return { hit: { ...r.scene.hitFor(loc.id, loc.mesh), role: 'target' }, at: at(loc, loc.id) };
      }
      case 'supply': {
        // The demonstration controls the target's own vessels where they reach it. The atlas
        // names nearby vessels (often ones to protect), not the small vessels of each organ, so
        // it never clips a named neighbour.
        const loc = targets.length ? onStructure(targets) : null;
        const hit: SimHit = { structureId: '', name: `Vessels of the ${targetName}`, kind: 'artery', role: 'supply', calibre: 0.2 };
        return { hit, at: loc ? at(loc) : { point: centre, normal: facing, structureId: '' } };
      }
      case 'tissue': {
        const loc = targets.length ? onStructure(targets) : null;
        return { hit: { structureId: '', name: 'tissue', kind: 'other', role: 'other' }, at: loc ? at(loc) : { point: centre, normal: facing, structureId: '' } };
      }
      case 'access': {
        if (!s.accessInView) return { hit: null, at: null };
        const ids = structureIndex.filter((e) => /^(common )?femoral artery/i.test(e.nameEn)).map((e) => e.id);
        const loc = ids.length ? onStructure(ids) : null;
        return loc ? { hit: { ...r.scene.hitFor(loc.id, loc.mesh), kind: 'artery', role: 'other' }, at: at(loc, loc.id) } : { hit: null, at: null };
      }
      case 'incision': {
        const w = onWall(centre);
        return { hit: wallHit(true), at: w ? at(w) : { point: centre, normal: facing, structureId: '' } };
      }
      case 'wall': {
        if (m.type === 'tap') {
          // Ports spread around the field; each tap places the next one.
          const side = [0, -1, 1, -0.5, 0.5][s.progress % 5];
          const w = onWall(centre.clone().add(new THREE.Vector3(side * 6 * cm, side ? -3 * cm : 2 * cm, 0)));
          return { hit: wallHit(), at: w ? at(w) : { point: centre, normal: facing, structureId: '' } };
        }
        // An incision along the body's long axis over the field (the sternum for a sternotomy).
        const route = sim.plan.route;
        const sternum = route === 'sternotomy' ? centreOf(structureIndex.filter((e) => /^(body of sternum|sternum|manubrium)/i.test(e.nameEn)).map((e) => e.id)) : null;
        const mid = sternum ? new THREE.Vector3(sternum.x, centre.y, centre.z) : centre;
        const half = (route === 'laparotomy' || route === 'sternotomy' ? 8 : route === 'thoracotomy' || route === 'craniotomy' ? 6 : 3) * cm;
        const saw = toolAction(m.tool) === 'saw';
        const pts: Array<{ point: THREE.Vector3; normal: THREE.Vector3 }> = [];
        for (let k = 0; k <= 10; k++) {
          const w = onWall(mid.clone().add(new THREE.Vector3(0, -half + (2 * half * k) / 10, 0)), saw);
          if (w) pts.push(w);
        }
        if (pts.length < 2) return null;
        let length = 0;
        for (let k = 1; k < pts.length; k++) length += pts[k].point.distanceTo(pts[k - 1].point) / cm;
        const stroke: SimStroke = { points: pts.map((p) => p.point), wall: pts.map((p) => p.point), normal: pts[0].normal, hits: new Map(), onWall: true, length };
        return { hit: null, at: at(pts[0]), stroke };
      }
    }
  };

  /** Performs one demonstrated move in the model; false when there is nowhere to do it. */
  const simRunMove = (m: DemoMove): boolean => {
    const r = simRef.current;
    if (!r) return false;
    const loc = simLocate(m);
    if (!loc) return false;
    chooseSimTool(m.tool);
    if (loc.at && cameraRef.current) r.scene.moveTool(loc.at.point, loc.at.normal, cameraRef.current);
    simRecord();
    if (m.type === 'stroke') {
      const st: SimStroke =
        loc.stroke ??
        ({ points: loc.at ? [loc.at.point] : [], wall: [], normal: loc.at?.normal ?? new THREE.Vector3(0, 0, 1), hits: new Map(loc.hit && loc.at ? [[loc.hit.structureId, { hit: loc.hit, point: loc.at.point, normal: loc.at.normal }]] : []), onWall: false, length: 3 } as SimStroke);
      const hits = loc.stroke ? [] : loc.hit ? [loc.hit] : [];
      applySimEffect(simAct(r.session, { type: 'stroke', tool: m.tool, hits, onWall: st.onWall, length: st.length }), loc.at, st);
    } else applySimEffect(simAct(r.session, { type: 'tap', tool: m.tool, hit: loc.hit, bleed: m.bleed }), loc.at, null);
    return true;
  };

  /** Demonstrates the current step (or every step left), one visible move at a time. */
  const simDemonstrate = async (all: boolean) => {
    const token = ++simDemoRef.current;
    setSimDemo(all ? 'play' : 'step');
    setSimPaused(false);
    const r0 = simRef.current;
    const startStep = r0?.session.step ?? 0;
    for (let n = 0; n < 300 && token === simDemoRef.current; n++) {
      const r = simRef.current;
      if (!r) break;
      const s = r.session;
      const openBleed = s.bleeds.some((b) => !b.stopped);
      if (!all && (s.step !== startStep || s.done) && !openBleed) break;
      const m = demoMove(s);
      if (!m || !simRunMove(m)) break;
      await new Promise((res) => setTimeout(res, 900 / simSpeedRef.current));
    }
    if (token === simDemoRef.current) {
      setSimDemo('idle');
      chooseSimTool('camera');
    }
  };

  // ---- Live sections beside the model ----
  /** The operative target's bounds, or null. */
  const targetBox = (loaded: LoadedAnatomyScene): THREE.Box3 | null => {
    const ids = sim ? [...sim.roles].filter(([, r]) => r === 'target').map(([id]) => id) : selectedStructureId ? [selectedStructureId] : [];
    const t = new THREE.Box3();
    for (const id of ids) for (const m of loaded.structureMeshes.get(id) ?? []) if (m.visible) t.expandByObject(m);
    return t.isEmpty() ? null : t;
  };
  /** What the sections cover: while operating, the operative field (the target and at least 12 cm round it); otherwise all that is on show. */
  const sectionBox = (loaded: LoadedAnatomyScene): THREE.Box3 | null => {
    const all = visibleBounds(loaded.structureMeshes);
    if (!all || !sim) return all;
    const t = targetBox(loaded);
    if (!t) return all;
    const half = t.getSize(new THREE.Vector3()).multiplyScalar(0.75).max(new THREE.Vector3().setScalar(6 * simCm()));
    const c = t.getCenter(new THREE.Vector3());
    const field = new THREE.Box3(c.clone().sub(half), c.clone().add(half)).intersect(all);
    return field.isEmpty() ? all : field;
  };
  /** Draws one section of what is on show; see SectionDock. */
  const drawSection = (axis: SectionAxis, at: SectionPoint, canvas: HTMLCanvasElement): SectionFrame | null => {
    const engine = engineRef.current;
    const loaded = loadedSceneRef.current;
    if (!engine || !loaded) return null;
    const box = sectionBox(loaded);
    if (!box) return null;
    const size = box.getSize(new THREE.Vector3());
    const p = new THREE.Vector3(box.min.x + at.x * size.x, box.min.y + at.y * size.y, box.min.z + at.z * size.z);
    const c = box.getCenter(new THREE.Vector3());
    const far = size.length() * 2 + 1;
    // Axial from the feet and coronal from the front put the patient's right on the image left
    // (+X is the patient's left); sagittal is seen from the left side, anterior on the image left.
    let plane: THREE.Plane;
    let eye: THREE.Vector3;
    let up: THREE.Vector3;
    let W: number;
    let H: number;
    if (axis === 'axial') {
      plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -p.y);
      eye = new THREE.Vector3(c.x, p.y - far / 2, c.z);
      up = new THREE.Vector3(0, 0, 1);
      W = size.x;
      H = size.z;
    } else if (axis === 'coronal') {
      plane = new THREE.Plane(new THREE.Vector3(0, 0, -1), p.z);
      eye = new THREE.Vector3(c.x, c.y, p.z + far / 2);
      up = new THREE.Vector3(0, 1, 0);
      W = size.x;
      H = size.y;
    } else {
      plane = new THREE.Plane(new THREE.Vector3(-1, 0, 0), p.x);
      eye = new THREE.Vector3(p.x + far / 2, c.y, c.z);
      up = new THREE.Vector3(0, 1, 0);
      W = size.z;
      H = size.y;
    }
    const aspect = canvas.clientWidth / Math.max(1, canvas.clientHeight);
    let hw = (W / 2) * 1.04;
    let hh = (H / 2) * 1.04;
    if (hw / hh > aspect) hh = hw / aspect;
    else hw = hh * aspect;
    const cam = new THREE.OrthographicCamera(-hw, hw, hh, -hh, 0.001, far * 1.5);
    cam.up.copy(up);
    cam.position.copy(eye);
    // The camera looks along the plane's normal, at the cut face of the part that is kept.
    cam.lookAt(eye.clone().add(plane.normal));
    cam.updateMatrixWorld();
    cam.updateProjectionMatrix();
    engine.drawInto(cam, [plane], canvas);
    const w = W / (2 * hw);
    const h = H / (2 * hh);
    return { x0: (1 - w) / 2, y0: (1 - h) / 2, w, h };
  };
  const drawSectionRef = useRef(drawSection);
  drawSectionRef.current = drawSection;
  const renderSection = useCallback((axis: SectionAxis, at: SectionPoint, canvas: HTMLCanvasElement) => drawSectionRef.current(axis, at, canvas), []);

  /** Where the sections start: the operative target, else the selected structure. */
  const sectionFocus = useMemo((): SectionPoint | null => {
    const loaded = loadedSceneRef.current;
    if (!loaded || isLoadingModel) return null;
    const box = sectionBox(loaded);
    const t = targetBox(loaded);
    if (!box || !t) return null;
    const c = t.getCenter(new THREE.Vector3());
    const size = box.getSize(new THREE.Vector3());
    const f = (v: number, min: number, len: number) => Math.min(1, Math.max(0, len > 0 ? (v - min) / len : 0.5));
    return { x: f(c.x, box.min.x, size.x), y: f(c.y, box.min.y, size.y), z: f(c.z, box.min.z, size.z) };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sim, selectedStructureId, isLoadingModel, simActive]);
  const sectionStamp = useMemo(() => Date.now(), [layerStates, simView, isLoadingModel, regionId, selectedStructureId]);

  /** The operation panel, whole or as one half of the full-screen workspace. */
  const renderSimPanel = (part: 'all' | 'course' | 'tools' | 'tray' | 'vitals') =>
    sim && (
      <SurgicalSimPanel
        key={`${sim.nonce}-${part}`}
        part={part}
        environment={environmentForSystem(sim.plan.system.code)}
        consequences={simConsequences}
        nameOf={(id) => structureIndexById.get(id)?.nameEn ?? id}
        onReleaseHeld={() => {
          simRef.current?.scene.releaseAll();
          if (simRef.current) simRef.current.movedAt = performance.now();
          rigRef.current.stale = true;
        }}
        isAr={isAr}
        plan={sim.plan}
        view={simView}
        protect={sim.protect}
        tool={simTool}
        onTool={chooseSimTool}
        bpm={heartBpm}
        onBpm={setHeartBpm}
        onArrest={(arrested) => {
          const s = simSessionRef.current;
          if (!s) return;
          simSetArrested(s, arrested);
          setHeartBeating(!arrested);
          if (simRef.current) simRef.current.movedAt = performance.now();
        }}
        onRestart={() => setSim((prev) => (prev ? { ...prev, nonce: prev.nonce + 1 } : prev))}
        onClose={() => setSim(null)}
        loading={!simActive || isLoadingModel}
        mode={simMode}
        onMode={(m) => {
          setSimMode(m);
          if (m === 'patient') chooseSimTool('camera');
        }}
        paused={simPaused}
        onPause={(p) => {
          if (p) stopSimDemo();
          setSimPaused(p);
          if (simRef.current) simRef.current.movedAt = performance.now();
        }}
        speed={simSpeed}
        onSpeed={setSimSpeed}
        history={simHistory}
        onBack={simBack}
        demo={simDemo}
        onDemonstrate={(all) => void simDemonstrate(all)}
        onStopDemo={stopSimDemo}
        record={(() => {
          const id = curatedRecordFor(sim.plan.title);
          const rec = id ? PROCEDURES_BY_ID.get(id) : null;
          return rec ? { name: rec.name, reviewed: rec.review.status === 'clinician_reviewed', references: rec.references.length } : null;
        })()}
        onOpenRecord={() => {
          const id = curatedRecordFor(sim.plan.title);
          if (!id) return;
          setSim(null);
          setProcRequest({ id, nonce: Date.now() });
        }}
      />
    );

  const openScenario = (id: string) => {
    const sc = SCENARIOS_BY_ID.get(id);
    if (!sc) return;
    setProcHighlight(null);
    setActivePathwayId(null);
    setCompareIds([]);
    setIsolatedStructureId(null);
    setSelectedStructureId(null);
    if (isSimulated) setViewMode('dissection');
    scenarioClockRef.current = { ...scenarioClockRef.current, nonce: -1, elapsed: 0, last: 0, start: REST_POSE, frameDue: false, dirty: true };
    setScenarioRun({ id, stage: -1, paused: true, nonce: 0 });
    if (regionId !== sc.region) {
      pendingRegionFitRef.current = true;
      setRegionId(sc.region);
    }
  };

  // Frame a newly chosen region once its structures are on screen.
  useEffect(() => {
    if (!pendingRegionFitRef.current || partsLoading > 0 || isImaging) return;
    if (!loadedSceneRef.current?.structureMeshes.size || !rigRef.current.home) return;
    pendingRegionFitRef.current = false;
    viewFrom(pendingViewRef.current ?? 'anterior');
    pendingViewRef.current = null;
    // eslint-disable-next-line react-hooks/exhaustive-deps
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
        camera.fov = CAMERA_FOV;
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
    camera.updateProjectionMatrix();
    Object.assign(rigRef.current, { glide: null, zoom: 0, pivot: null, framed: false, moved: true });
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
              : '#37D6C0',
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
      if (measurePoints.length >= 2) {
        const lineGeom = new THREE.BufferGeometry().setFromPoints(measurePoints);
        const lineMat = new THREE.LineBasicMaterial({ color: '#10b981' });
        group.add(new THREE.Line(lineGeom, lineMat));
      }
    }
    // Lines drawn on the model: saved ones in blue, the one waiting to be saved in amber.
    const addPath = (pts: Array<[number, number, number]>, color: string) => {
      if (pts.length < 2) return;
      const geom = new THREE.BufferGeometry().setFromPoints(pts.map((p) => new THREE.Vector3(...p)));
      const line = new THREE.Line(geom, new THREE.LineBasicMaterial({ color, depthTest: false }));
      line.renderOrder = 10;
      group.add(line);
    };
    savedAnnotations
      .filter((a) => a.path && (!a.assetId || a.assetId === activeBundle?.id))
      .forEach((a) => addPath(a.path!, '#5B9DFF'));
    if (pendingPath) addPath(pendingPath, '#f59e0b');
  }, [savedAnnotations, pendingPinPos, pendingPath, measurePoints, activeBundle]);

  // التركيز البصري السلس على تركيب محدد
  const focusOnStructure = useCallback((structureId: string) => {
    const loaded = loadedSceneRef.current;
    const camera = cameraRef.current;
    const controls = controlsRef.current;
    if (!loaded || !camera || !controls) return;

    const box = new THREE.Box3();
    const group = frameIdsRef.current?.has(structureId) ? frameIdsRef.current : null;
    frameIdsRef.current = null;
    for (const id of group ?? [structureId]) loaded.structureMeshes.get(id)?.forEach((m) => box.expandByObject(m));
    if (box.isEmpty()) return;
    const at = homeFromBox(box);
    // Leave some of the surroundings in view, so it is clear where the structure sits.
    const dist = fitDistance(at.size.clone().max(new THREE.Vector3(0.1, 0.1, 0.1)), camera.fov, camera.aspect, group ? 1.2 : 1.8);
    const dir = camera.position.clone().sub(controls.target).normalize();
    glideTo({ target: at.center, position: dir.multiplyScalar(dist).add(at.center) });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  /** Moves the camera smoothly (at once when motion is reduced). */
  const glideTo = (to: CameraPose, framed = false) => {
    const camera = cameraRef.current;
    const controls = controlsRef.current;
    if (!camera || !controls) return;
    Object.assign(rigRef.current, {
      zoom: 0,
      pivot: null,
      framed,
      glide: {
        from: { position: camera.position.clone(), target: controls.target.clone() },
        to,
        start: performance.now(),
        ms: prefersReducedMotion() ? 1 : 620,
      },
    });
  };

  /** Frames everything that is shown, seen from one side. */
  const viewFrom = (preset: ViewPreset) => {
    const camera = cameraRef.current;
    const { home } = rigRef.current;
    if (camera && home) glideTo(presetPose(preset, home, fitIn(home, camera, mountRef.current, rigRef.current.covered)), true);
  };

  /** Frames everything that is shown without turning it. */
  const fitView = () => {
    const camera = cameraRef.current;
    const controls = controlsRef.current;
    const { home } = rigRef.current;
    if (!camera || !controls || !home) return;
    const dir = camera.position.clone().sub(controls.target).normalize();
    glideTo({ target: home.center.clone(), position: dir.multiplyScalar(fitIn(home, camera, mountRef.current, rigRef.current.covered)).add(home.center) }, true);
  };

  /** Zoom buttons work on the middle of the view. */
  const zoomBy = (amount: number) => {
    const rect = mountRef.current?.getBoundingClientRect();
    if (!rect) return;
    Object.assign(rigRef.current, {
      glide: null,
      framed: false,
      pivot: pickPivot(rect.left + rect.width / 2, rect.top + rect.height / 2),
    });
    rigRef.current.zoom += amount;
  };

  const leaveFull = async () => {
    const el = shellRef.current;
    if (!el) return;
    if (document.fullscreenElement === el) await document.exitFullscreen().catch(() => {});
    else {
      el.hidePopover?.();
      el.removeAttribute('popover');
      setFull(false);
    }
  };
  const toggleFull = async () => {
    const el = shellRef.current;
    if (!el) return;
    if (full) return leaveFull();
    // On a small screen the layers would cover the model; they stay one press away.
    setPanelOpen(window.matchMedia('(min-width: 1024px)').matches);
    setToolsOpen(false);
    // Some browsers refuse full screen for part of a page (iPhone) or never answer: cover the page instead.
    await Promise.race([
      Promise.resolve(el.requestFullscreen?.()).catch(() => {}),
      new Promise((done) => setTimeout(done, 500)),
    ]);
    if (document.fullscreenElement === el) return;
    el.setAttribute('popover', 'manual');
    el.showPopover?.();
    setFull(true);
  };

  useEffect(() => {
    const onChange = () => {
      const el = shellRef.current;
      if (!el) return;
      const native = document.fullscreenElement === el;
      if (native && el.hasAttribute('popover')) el.removeAttribute('popover');
      setFull(native);
    };
    document.addEventListener('fullscreenchange', onChange);
    return () => document.removeEventListener('fullscreenchange', onChange);
  }, []);

  // Panels float over the canvas in full screen; tell the camera how much they cover.
  useEffect(() => {
    const wide = full && window.innerWidth >= 1024;
    const side = wide && panelOpen ? 368 : 0;
    rigRef.current.covered = full
      ? { top: wide ? 130 : 290, bottom: wide ? 262 : 112, left: isAr ? side : 0, right: isAr ? 0 : side }
      : { top: 0, bottom: 0, left: 0, right: 0 };
    const id = requestAnimationFrame(() => layoutRef.current());
    return () => cancelAnimationFrame(id);
  }, [full, panelOpen, isAr, epoch]);

  useEffect(() => {
    if (!full) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !document.fullscreenElement) void toggleFull();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [full]);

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

  const openPathway = (pw: AnatomicalPathway) => {
    setActivePathwayId(pw.id);
    const layers = new Set(pw.orderedNodeIds.map((id) => structureIndexById.get(id)?.layer).filter(Boolean));
    setLayerStates((prev) => {
      const next = { ...prev };
      layers.forEach((l) => (next[l!] = { ...prev[l!], visible: true }));
      return next;
    });
    goToStructure(pw.originStructureId);
  };

  /** One action from the studio assistant, on the current region. */
  const applyStudioAction = (a: StudioAction) => {
    switch (a.type) {
      case 'region':
        return;
      case 'structure': {
        if (!structureIndexById.has(a.id)) return;
        if (a.mode === 'hide') {
          hideFromScene([a.id]);
          return;
        }
        pendingRegionFitRef.current = false;
        setHiddenHist((h) => showStructures(h, [a.id]));
        goToStructure(a.id);
        setIsolatedStructureId(a.mode === 'isolate' ? a.id : null);
        return;
      }
      case 'layer':
        setLayerStates((prev) => ({ ...prev, [a.layer]: { ...prev[a.layer], visible: a.visible } }));
        return;
      case 'pathway': {
        const pw = pathways.find((p) => p.id === a.pathway);
        if (!pw) return;
        pendingRegionFitRef.current = false;
        setActiveTab('pathways');
        setPanelOpen(true);
        openPathway(pw);
        return;
      }
      case 'procedure':
        setActiveTab('procedures');
        setPanelOpen(true);
        setProcRequest({ id: a.procedure, nonce: Date.now() });
        return;
      case 'view':
        if (pendingRegionFitRef.current) pendingViewRef.current = a.view;
        else viewFrom(a.view);
        return;
      case 'heart':
        setActiveTab('heart');
        setPanelOpen(true);
        if (a.bpm !== undefined) setHeartBpm(a.bpm);
        if (a.beat !== undefined) setHeartBeating(a.beat);
        if (a.block !== undefined) setHeartBlocked(a.block);
        return;
      case 'reset':
        handleResetView();
        return;
    }
  };

  // The region the actions need: the last one named, else the current one when it
  // already shows the structure; the heart teaching view needs the heart region.
  studioActionsRef.current = (all) => {
    // A simulation is started on its own; the other actions follow as usual.
    const simulate = all.find((a): a is Extract<StudioAction, { type: 'simulate' }> => a.type === 'simulate');
    if (simulate) void startSimulation(simulate.code);
    const actions = all.filter((a) => a.type !== 'simulate');
    if (!actions.length) return;
    let target: AnatomyRegionId = regionId;
    for (const a of actions) {
      if (a.type === 'region') target = a.region;
      else if (a.type === 'heart') target = 'heart';
      else if (a.type === 'pathway') target = a.region;
      else if (a.type === 'structure') {
        const here = ANATOMY_REGIONS.find((r) => r.id === target);
        const shownHere = here?.bundleId === a.bundleId && (target === regionId ? !members.focus || members.focus.has(a.id) || members.context.has(a.id) : false);
        if (!shownHere) target = a.region;
      }
    }
    if (isImaging) setViewMode(modelModeRef.current);
    pendingStudioRef.current = { region: target, actions };
    if (target !== regionId) {
      procFocusRef.current = null;
      pendingWorkspaceRef.current = null;
      setProcHighlight(null);
      setSelectedStructureId(null);
      setActivePathwayId(null);
      setCompareIds([]);
      setRegionId(target);
    } else {
      setStudioTick((t) => t + 1);
    }
  };

  useEffect(() => {
    const onActions = (e: Event) => {
      const actions = (e as CustomEvent<unknown>).detail;
      if (Array.isArray(actions) && actions.length) studioActionsRef.current(actions as StudioAction[]);
    };
    window.addEventListener('logos:studio-actions', onActions);
    return () => window.removeEventListener('logos:studio-actions', onActions);
  }, []);

  /** Shows a procedure's structure, switching to the region that contains it. */
  const prepareProcFrame = (focusId: string) => {
    const refs = procFrameRef.current;
    procFrameRef.current = null;
    if (!refs) return;
    frameIdsRef.current = new Set([focusId, ...structureIndex.filter((e) => refs.some((r) => refMatches(e, r))).map((e) => e.id)]);
  };

  const showProcedureStructure = (ref: AnatomyRef, target: AnatomyRegionId, frameWith?: AnatomyRef[]) => {
    procFrameRef.current = frameWith?.filter((r) => r.bundleId === ref.bundleId) ?? null;
    setActivePathwayId(null);
    setCompareIds([]);
    setIsolatedStructureId(null);
    if (target !== regionId) {
      procFocusRef.current = ref;
      setSelectedStructureId(null);
      setRegionId(target);
      return;
    }
    const entry = structureIndex.find((e) => refMatches(e, ref));
    if (!entry) {
      procFocusRef.current = ref;
      return;
    }
    prepareProcFrame(entry.id);
    goToStructure(entry.id);
  };

  const pressRef = useRef<[number, number] | null>(null);
  /** Tissue being pulled by the hand or instrument in use, on a plane facing the camera. */
  const simGrabRef = useRef<{ id: number; plane: THREE.Plane } | null>(null);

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
    // Picks always use the full-detail surfaces, even while the view is moving.
    // The simulated tissue at a wound is touched like the rest of the anatomy.
    const meshes = [...visibleMeshList(), ...(simRef.current?.scene.pickables() ?? [])];
    const hits = engineRef.current
      ? engineRef.current.withFullDetail(() => intersectMeshes(raycaster, meshes))
      : intersectMeshes(raycaster, meshes);
    // Surfaces removed by a cut cannot be touched.
    // Surfaces inside a simulated incision are not drawn and cannot be touched either.
    const opened = simRef.current?.scene;
    return (opened ? opened.reachable(hits) : hits).find((h) => !(materialPlanes(h.object) ?? []).some((p) => p.distanceToPoint(h.point) < 0)) ?? null;
  };

  /** The point a zoom works on: what is under the pointer, else in the middle of the view, else the anatomy's centre. */
  const pickPivot = (clientX: number, clientY: number): THREE.Vector3 | null => {
    const rect = mountRef.current?.getBoundingClientRect();
    const camera = cameraRef.current;
    const controls = controlsRef.current;
    if (!rect || !camera || !controls) return null;
    if (!controls.enableRotate) {
      // Simulated CT: the slice itself.
      const ray = new THREE.Raycaster();
      ray.setFromCamera(new THREE.Vector2(((clientX - rect.left) / rect.width) * 2 - 1, -((clientY - rect.top) / rect.height) * 2 + 1), camera);
      const facing = new THREE.Plane().setFromNormalAndCoplanarPoint(camera.getWorldDirection(new THREE.Vector3()), controls.target);
      return ray.ray.intersectPlane(facing, new THREE.Vector3()) ?? controls.target.clone();
    }
    return (
      raycastAt(clientX, clientY)?.point.clone() ??
      raycastAt(rect.left + rect.width / 2, rect.top + rect.height / 2)?.point.clone() ??
      rigRef.current.home?.center.clone() ??
      controls.target.clone()
    );
  };

  // Drawing on the model: press, drag along the surface, release.
  const handleDrawDown = (event: React.PointerEvent<HTMLDivElement>) => {
    pressRef.current = [event.clientX, event.clientY];
    // Simulation: cutting instruments and suction work by dragging; the others by clicking.
    const sr = simRef.current;
    if (sr && simToolRef.current !== 'camera') {
      const a = toolAction(simToolRef.current);
      // Hands, graspers and retractors take hold of simulated tissue, or of an organ in the wound, and pull it.
      const by = simToolRef.current === 'hand' ? 'hand' : a === 'retract' ? 'retractor' : a === 'grasp' ? 'instrument' : null;
      if (by && event.button === 0 && !simPausedRef.current && cameraRef.current) {
        const hit = raycastAt(event.clientX, event.clientY);
        const id = hit ? sr.scene.grab(hit.point, by, hit.object) : null;
        if (hit && id !== null) {
          stopSimDemo();
          event.currentTarget.setPointerCapture(event.pointerId);
          if (controlsRef.current) controlsRef.current.enabled = false;
          simGrabRef.current = { id, plane: new THREE.Plane().setFromNormalAndCoplanarPoint(cameraRef.current.getWorldDirection(new THREE.Vector3()), hit.point) };
          sr.movedAt = performance.now();
          rigRef.current.stale = true;
          return;
        }
      }
      if (event.button !== 0 || !(CUTTING.has(a) || a === 'suction') || simPausedRef.current) return;
      stopSimDemo();
      const hit = raycastAt(event.clientX, event.clientY);
      if (!hit) return;
      event.currentTarget.setPointerCapture(event.pointerId);
      if (controlsRef.current) controlsRef.current.enabled = false;
      sr.stroke = { points: [], wall: [], normal: worldNormal(hit), hits: new Map(), onWall: false, length: 0 };
      addSimStrokePoint(hit);
      return;
    }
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
    const sr = simRef.current;
    const grab = simGrabRef.current;
    if (sr && grab && cameraRef.current && mountRef.current) {
      const rect = mountRef.current.getBoundingClientRect();
      const ray = new THREE.Raycaster();
      ray.setFromCamera(new THREE.Vector2(((event.clientX - rect.left) / rect.width) * 2 - 1, -((event.clientY - rect.top) / rect.height) * 2 + 1), cameraRef.current);
      const to = ray.ray.intersectPlane(grab.plane, new THREE.Vector3());
      if (to) sr.scene.moveGrab(grab.id, to);
      sr.movedAt = performance.now();
      rigRef.current.stale = true;
      return;
    }
    if (sr) {
      sr.hover = { x: event.clientX, y: event.clientY };
      sr.movedAt = performance.now();
      if (sr.stroke) {
        const hit = raycastAt(event.clientX, event.clientY);
        const prev = sr.stroke.points[sr.stroke.points.length - 1];
        if (hit && (!prev || hit.point.distanceTo(prev) > 0.25 * simCm())) addSimStrokePoint(hit);
        return;
      }
    }
    const pts = drawingRef.current;
    if (!drawMode || !pts || pts.length >= 500) return;
    const hit = raycastAt(event.clientX, event.clientY);
    if (!hit || hit.point.distanceTo(pts[pts.length - 1]) < 0.01) return;
    pts.push(hit.point.clone());
    liveStrokeRef.current?.geometry.setFromPoints(pts);
    rigRef.current.moved = true;
  };
  const handleDrawUp = (event?: React.PointerEvent<HTMLDivElement>) => {
    const sr = simRef.current;
    const grab = simGrabRef.current;
    if (grab) {
      simGrabRef.current = null;
      if (controlsRef.current) controlsRef.current.enabled = true;
      // A retractor stays where it was set; a hand or instrument holds on only with Shift.
      if (sr && !(event?.shiftKey || toolAction(simToolRef.current) === 'retract')) sr.scene.releaseGrab(grab.id);
      if (sr) sr.movedAt = performance.now();
      rigRef.current.stale = true;
      return;
    }
    if (sr?.stroke) {
      const st = sr.stroke;
      sr.stroke = null;
      if (controlsRef.current) controlsRef.current.enabled = true;
      const tool = simToolRef.current;
      const a = toolAction(tool);
      const first = [...st.hits.values()][0];
      // A click without a drag: diathermy coagulates, suction works where it is; a blade does nothing.
      if (st.length < 0.4 || a === 'suction') {
        if (a === 'cautery' || a === 'suction') {
          const hit = first ?? null;
          const sh = hit ? { ...hit.hit, onIncision: sr.scene.insideOpening(hit.point) } : null;
          const at = hit ? { point: hit.point, normal: hit.normal, structureId: hit.hit.structureId } : st.points[0] ? { point: st.points[0], normal: st.normal, structureId: '' } : null;
          const bleed = at ? sr.scene.nearestBleed(at.point, 3) ?? undefined : undefined;
          simRecord();
          applySimEffect(simAct(sr.session, { type: 'tap', tool, hit: sh, bleed }), at, null);
        }
        return;
      }
      simRecord();
      const fx = simAct(sr.session, { type: 'stroke', tool, hits: [...st.hits.values()].map((h) => h.hit), onWall: st.onWall, length: st.length });
      applySimEffect(fx, null, st);
      return;
    }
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
    if (simRef.current && simToolRef.current !== 'camera') {
      const down = pressRef.current;
      const a = toolAction(simToolRef.current);
      if ((down && Math.hypot(event.clientX - down[0], event.clientY - down[1]) > 6) || CUTTING.has(a) || a === 'suction') return;
      simTap(raycastAt(event.clientX, event.clientY));
      return;
    }
    const loaded = loadedSceneRef.current;
    if (!loaded) return;
    // Letting go after turning the model is not a click on a structure.
    const down = pressRef.current;
    if (down && Math.hypot(event.clientX - down[0], event.clientY - down[1]) > 6) return;
    const firstHit = raycastAt(event.clientX, event.clientY);
    if (!firstHit) return;
    const hitStructureId = String(firstHit.object.userData.structureId || '');
    setSelectedStructureId(hitStructureId);

    // وضع القياس
    if (measureMode) {
      const need = measureKind === 'angle' ? 3 : 2;
      const nextPoints = measurePoints.length >= need ? [firstHit.point.clone()] : [...measurePoints, firstHit.point.clone()];
      setMeasurePoints(nextPoints);
      setMeasuredMm(measureKind === 'distance' && nextPoints.length === 2 ? computeDistanceMm(nextPoints[0], nextPoints[1], loaded.mmPerUnit) : null);
      setMeasuredAngle(measureKind === 'angle' && nextPoints.length === 3 ? angleDeg(nextPoints[0], nextPoints[1], nextPoints[2]) : null);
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

  const handleResetView = () => {
    setScenarioRun(null);
    setSim(null);
    setSignal(null);
    setIsolatedStructureId(null);
    setActivePathwayId(null);
    setExplodeFactor(0);
    setClipEnabled(false);
    setClipPlanes(defaultClipPlanes());
    setHeartBeating(false);
    setHeartBlocked(null);
    setMeasurePoints([]);
    setMeasuredMm(null);
    setMeasuredAngle(null);
    setCompareOnly(false);
    setDrawMode(false);
    setHiddenHist(restoreAllStructures);
    if (region.rules) {
      // Back to the region's own layers, framed.
      setLayerStates((prev) => {
        const next = { ...prev };
        for (const l of ANATOMICAL_LAYERS) next[l.id] = { visible: OPT_IN_LAYERS.has(l.id) ? prev[l.id].visible : members.layers.has(l.id), opacity: 1 };
        return next;
      });
      pendingRegionFitRef.current = true;
      setPartsVersion((v) => v + 1);
    } else {
      setLayerStates(createInitialLayerState());
      pendingRegionFitRef.current = true;
      setPartsVersion((v) => v + 1);
    }
  };

  /** Removes structures from the scene (undoable); clears selection and isolation of them. */
  const hideFromScene = (ids: string[]) => {
    if (!ids.length) return;
    setHiddenHist((h) => hideStructures(h, ids));
    if (selectedStructureId && ids.includes(selectedStructureId)) setSelectedStructureId(null);
    if (isolatedStructureId && ids.includes(isolatedStructureId)) setIsolatedStructureId(null);
  };
  const showInScene = (ids: string[]) => setHiddenHist((h) => showStructures(h, ids));

  // A structure picked in 3D opens its layer in the tree.
  useEffect(() => {
    const layer = selectedStructureId ? structureIndexById.get(selectedStructureId)?.layer : undefined;
    if (layer) setOpenLayers((prev) => (prev.has(layer) ? prev : new Set(prev).add(layer)));
  }, [selectedStructureId, structureIndexById]);

  // Keyboard: H hides the selected structure, Ctrl+Z / Ctrl+Y (or Ctrl+Shift+Z) undo and redo.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement | null;
      if (t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName))) return;
      const mod = e.ctrlKey || e.metaKey;
      const key = e.key.toLowerCase();
      if (mod && key === 'z' && !e.shiftKey) setHiddenHist(undoHidden);
      else if (mod && (key === 'y' || (key === 'z' && e.shiftKey))) setHiddenHist(redoHidden);
      else if (!mod && !e.altKey && key === 'h' && selectedStructureId) hideFromScene([selectedStructureId]);
      else return;
      e.preventDefault();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedStructureId, isolatedStructureId]);

  const regionName = (id: string) => {
    const r = ANATOMY_REGIONS.find((x) => x.id === id);
    return r ? (isAr ? r.nameAr : r.nameEn) : id;
  };

  const saveWorkspace = (name: string) => {
    const camera = cameraRef.current;
    const controls = controlsRef.current;
    if (!camera || !controls || !activeBundle) return;
    const ws: SavedWorkspace = {
      id: `ws-${Date.now().toString(36)}`,
      name,
      savedAt: new Date().toISOString(),
      state: {
        regionId,
        bundleId: activeBundle.id,
        viewMode: isImaging ? modelModeRef.current : viewMode,
        camera: { position: camera.position.toArray() as [number, number, number], target: controls.target.toArray() as [number, number, number] },
        layers: layerStates,
        hidden: hiddenHist.present,
        isolated: isolatedStructureId,
        selected: selectedStructureId,
        explode: explodeFactor,
        clipOn: clipEnabled,
        clips: clipPlanes,
        pathwayId: activePathwayId,
        labels: labelsOn,
      },
    };
    setWorkspaces((prev) => storeWorkspaces(window.localStorage, [ws, ...prev]));
    setWorkspaceMsg(isAr ? `حُفظت «${name}»` : `Saved “${name}”`);
  };

  const restoreWorkspace = (w: SavedWorkspace) => {
    const region = ANATOMY_REGIONS.find((r) => r.id === w.state.regionId);
    if (!region || region.bundleId !== w.state.bundleId) {
      setWorkspaceMsg(isAr ? 'نموذج هذه المساحة لم يعد متوفراً.' : 'This workspace’s model is no longer available.');
      return;
    }
    setWorkspaceMsg(null);
    procFocusRef.current = null;
    setProcHighlight(null);
    pendingWorkspaceRef.current = w.state;
    if (w.state.regionId !== regionId) {
      setSelectedStructureId(null);
      setRegionId(w.state.regionId as AnatomyRegionId);
    } else {
      setWorkspaceTick((t) => t + 1);
    }
  };

  const deleteWorkspace = (id: string) => setWorkspaces((prev) => storeWorkspaces(window.localStorage, prev.filter((w) => w.id !== id)));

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
      ref={shellRef}
      dir={isAr ? 'rtl' : 'ltr'}
      data-full={full || undefined}
      data-testid="anatomy-viewer"
      // The viewer is dark in every theme, so its fields keep a dark fill and light text.
      style={{ '--glass-fill-quiet': '#10161B', '--clinic-ink': '#E8EDF2', '--text-faint': '#8B98A5' } as React.CSSProperties}
      className={
        full
          ? '!fixed !inset-0 !m-0 !block !translate-y-0 !transform-none !animate-none h-dvh max-h-none w-screen max-w-none overflow-hidden border-0 bg-studio-bg p-0 text-studio-ink'
          : 'flex flex-col gap-4 rounded-2xl border border-studio-line/70 bg-studio-bg p-4 text-studio-ink shadow-clinical-lg'
      }
    >
      {/* الترويسة الرئيسية: الاسم الرسمي للقسم + التمييز بين البالغين والأطفال + أوضاع العرض */}
      <div className={full ? 'hidden' : 'flex flex-wrap items-center justify-between gap-3 border-b border-studio-line pb-3'}>
        <div>
          <div className="flex items-center gap-2">
            <h2 className="text-lg font-bold text-studio-ink">
              {isAr ? 'التشريح والنماذج التشريحية' : 'Anatomy & Anatomical Models'}
            </h2>
            <span className="rounded-full border border-studio-accent/40 bg-studio-accent/15 px-2.5 py-0.5 text-[11px] font-semibold text-studio-accent">
              {isAr ? 'أطلس البالغين التعليمي' : 'Adult Educational Atlas'}
            </span>
          </div>
          <p className="mt-0.5 text-xs text-studio-mute">
            {isAr
              ? 'أطلس تعليمي تفاعلي منفصل التراكيب — لا يمثل تشريح مريض محدد إلا عند تحميل صور المريض.'
              : 'Interactive educational atlas — never patient-specific anatomy unless the patient’s own images are loaded.'}
          </p>
        </div>
      </div>

      {/* شريط أوضاع العرض + اختيار الحزمة التشريحية + البحث */}
      <div
        className={`grid grid-cols-1 gap-3 lg:grid-cols-12 ${
          full ? 'absolute inset-x-3 top-3 z-40 rounded-2xl border border-studio-line/60 bg-studio-bg2/75 p-2.5 backdrop-blur-xl' : ''
        }`}
      >
        <div className={`flex items-center gap-1.5 lg:col-span-5 lg:flex-wrap ${full ? 'max-lg:overflow-x-auto [&>*]:shrink-0' : 'flex-wrap'}`}>
          {(
            [
              { id: 'surface', ar: 'سطحي', en: 'Surface' },
              { id: 'dissection', ar: 'تشريح طبقي', en: 'Dissection' },
              { id: 'xray_sim', ar: 'أشعة سينية (محاكاة)', en: 'X-ray (simulation)' },
              { id: 'ct_sim', ar: 'مقاطع CT (محاكاة)', en: 'CT slices (simulation)' },
              { id: 'imaging', ar: 'صور المريض (DICOM)', en: 'Patient images (DICOM)' },
            ] as const
          )
            .filter((mode) => full || mode.id !== 'imaging')
            .map((mode) => (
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
                  ? 'bg-studio-accent/15 text-studio-accent ring-1 ring-inset ring-studio-accent/40'
                  : 'border border-studio-line bg-studio-panel text-studio-ink/80 hover:border-studio-mute'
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
              procFocusRef.current = null;
              pendingWorkspaceRef.current = null;
              setSelectedStructureId(null);
              setActivePathwayId(null);
              setCompareIds([]);
            }}
            disabled={isImaging}
            className="w-full rounded-xl border border-studio-line bg-studio-panel px-3 py-2 text-xs text-studio-ink outline-none focus:border-studio-accent disabled:opacity-50"
          >
            {ANATOMY_REGIONS.filter((r) => !r.group).map((r) => (
              <option key={r.id} value={r.id}>
                {isAr ? r.nameAr : r.nameEn}
              </option>
            ))}
            <optgroup label={isAr ? 'أعضاء مفصّلة (أطلس NIH المرجعي)' : 'Detailed organs (NIH reference atlas)'}>
              {ANATOMY_REGIONS.filter((r) => r.group === 'organ').map((r) => (
                <option key={r.id} value={r.id}>
                  {isAr ? r.nameAr : r.nameEn}
                </option>
              ))}
            </optgroup>
          </select>
        </div>

        {/* البحث التشريحي بالعربية والإنجليزية واللاتينية والاختصارات */}
        <div className="relative lg:col-span-4">
          <Search className="pointer-events-none absolute top-2.5 h-4 w-4 text-studio-mute ltr:left-3 rtl:right-3" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder={
              structureIndex.length
                ? isAr
                  ? `ابحث في ${structureIndex.length.toLocaleString('en-US')} تركيباً بالاسم الإنجليزي (مثال: ${isSplitBundle ? 'femoral nerve' : structureIndex[0].nameEn.toLowerCase()})...`
                  : `Search ${structureIndex.length.toLocaleString('en-US')} structures by English name (e.g., ${isSplitBundle ? 'femoral nerve' : structureIndex[0].nameEn.toLowerCase()})...`
                : isAr
                ? 'ابحث بالاسم العربي أو الإنجليزي أو اللاتيني (مثال: LAD، الوركي)...'
                : 'Search English, Latin, Arabic, or abbreviation (e.g., LAD, Sciatic)...'
            }
            className="w-full rounded-xl border border-studio-line bg-studio-panel py-2 text-xs text-studio-ink outline-none focus:border-studio-accent ltr:pl-9 ltr:pr-3 rtl:pl-3 rtl:pr-9"
          />
          {searchResults.length > 0 && (
            <div className="absolute z-30 mt-1 max-h-60 w-full overflow-y-auto rounded-xl border border-studio-line bg-studio-panel p-1 shadow-xl">
              {searchResults.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    setSearchQuery('');
                    goToStructure(item.id);
                  }}
                  className="flex w-full items-center justify-between rounded-lg px-2.5 py-2 text-start text-xs hover:bg-studio-raised"
                >
                  <div>
                    <div className="font-semibold text-studio-ink">
                      {isAr ? item.nameAr : item.nameEn}
                    </div>
                    <div className="text-[11px] text-studio-mute">
                      {item.nameLa ? (
                        <>
                          {item.nameEn} · <span className="italic">{item.nameLa}</span>
                        </>
                      ) : (
                        item.system
                      )}
                    </div>
                  </div>
                  <span className="rounded bg-studio-raised px-1.5 py-0.5 text-[10px] text-studio-accent">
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
      {isImaging && full ? (
        <div className="absolute inset-0 overflow-auto p-3 pt-28">
          {full && (
            <button type="button" onClick={toggleFull} className="mb-3 inline-flex items-center gap-1.5 rounded-lg bg-studio-raised px-3 py-1.5 text-xs font-semibold">
              <Minimize2 className="h-4 w-4" />
              {isAr ? 'إنهاء ملء الشاشة' : 'Exit full screen'}
            </button>
          )}
          <ClinicalImagingMprViewer language={language} scan={scan} onScanChange={(s) => { setScan(s); setScanOpen(true); }} />
        </div>
      ) : (
        <div className={full ? 'absolute inset-0' : `grid grid-cols-1 gap-3 ${workstationCols}`} data-testid="anatomy-workstation">
          {/* Module rail: what the context panel shows, and the patient's own images */}
          {!full && (
            <nav
              aria-label={isAr ? 'وحدات الاستوديو' : 'Studio modules'}
              className="flex gap-1 self-start rounded-lg border border-studio-line bg-studio-bg2 p-1 max-xl:w-full xl:order-1 xl:flex-col"
            >
              {(
                [
                  { id: 'layers', Icon: Layers, ar: 'الطبقات', en: 'Layers' },
                  { id: 'pathways', Icon: GitBranch, ar: 'المسارات', en: 'Pathways' },
                  { id: 'annotations', Icon: MapPin, ar: 'الملاحظات', en: 'Notes' },
                  { id: 'procedures', Icon: ClipboardList, ar: 'الإجراءات الجراحية', en: 'Procedures' },
                  { id: 'heart', Icon: HeartPulse, ar: 'القلب والشرايين التاجية', en: 'Heart and coronaries' },
                ] as const
              ).map(({ id, Icon, ar, en }) => {
                const on = !isImaging && panelOpen && activeTab === id;
                return (
                  <button
                    key={id}
                    type="button"
                    data-tip={isAr ? ar : en}
                    aria-label={isAr ? ar : en}
                    aria-pressed={on}
                    data-testid={`studio-rail-${id}`}
                    onClick={() => {
                      if (isImaging) setViewMode(modelModeRef.current);
                      setActiveTab(id);
                      setPanelOpen(isImaging || !on);
                    }}
                    className={`flex h-10 w-10 items-center justify-center rounded-md transition ${on ? 'bg-studio-accent/15 text-studio-accent ring-1 ring-inset ring-studio-accent/40' : 'text-studio-mute hover:bg-studio-raised hover:text-studio-ink'}`}
                  >
                    <Icon className="h-[18px] w-[18px]" />
                  </button>
                );
              })}
              <span className="mx-1 w-px self-stretch bg-studio-line xl:mx-0 xl:my-1 xl:h-px xl:w-auto" aria-hidden />
              <button
                type="button"
                data-tip={isAr ? 'صور المريض (DICOM)' : 'Patient images (DICOM)'}
                aria-label={isAr ? 'صور المريض (DICOM)' : 'Patient images (DICOM)'}
                aria-pressed={isImaging}
                data-testid="studio-rail-imaging"
                onClick={() => {
                  setViewMode(isImaging ? modelModeRef.current : 'imaging');
                  setDrawMode(false);
                }}
                className={`relative flex h-10 w-10 items-center justify-center rounded-md transition ${isImaging ? 'bg-studio-accent/15 text-studio-accent ring-1 ring-inset ring-studio-accent/40' : 'text-studio-mute hover:bg-studio-raised hover:text-studio-ink'}`}
              >
                <ScanLine className="h-[18px] w-[18px]" />
                {scan && <span className="absolute end-1.5 top-1.5 h-1.5 w-1.5 rounded-full bg-studio-accent" aria-hidden />}
              </button>
              {scan && !isImaging && (
                <button
                  type="button"
                  data-tip={isAr ? 'المستويات الثلاثة بجانب النموذج' : 'Three planes beside the model'}
                  aria-label={isAr ? 'المستويات الثلاثة بجانب النموذج' : 'Three planes beside the model'}
                  aria-pressed={scanOpen}
                  data-testid="studio-rail-planes"
                  onClick={() => setScanOpen((v) => !v)}
                  className={`flex h-10 w-10 items-center justify-center rounded-md transition ${scanOpen ? 'bg-studio-accent/15 text-studio-accent ring-1 ring-inset ring-studio-accent/40' : 'text-studio-mute hover:bg-studio-raised hover:text-studio-ink'}`}
                >
                  <Grid2x2 className="h-[18px] w-[18px]" />
                </button>
              )}
              {!isImaging && (
                <button
                  type="button"
                  data-tip={panelOpen ? (isAr ? 'إخفاء اللوحة' : 'Hide panel') : isAr ? 'إظهار اللوحة' : 'Show panel'}
                  aria-label={panelOpen ? (isAr ? 'إخفاء اللوحة' : 'Hide panel') : isAr ? 'إظهار اللوحة' : 'Show panel'}
                  onClick={() => setPanelOpen((v) => !v)}
                  className="flex h-10 w-10 items-center justify-center rounded-md text-studio-mute transition hover:bg-studio-raised hover:text-studio-ink ms-auto xl:ms-0"
                >
                  {panelOpen ? <PanelLeftClose className="h-[18px] w-[18px] rtl:-scale-x-100" /> : <PanelLeftOpen className="h-[18px] w-[18px] rtl:-scale-x-100" />}
                </button>
              )}
            </nav>
          )}

          {!full && isImaging && (
            <div className="min-w-0 xl:order-3">
              <ClinicalImagingMprViewer language={language} scan={scan} onScanChange={(s) => { setScan(s); setScanOpen(true); }} />
            </div>
          )}

          {!full && showScanPlanes && scan && (
            <div className="min-w-0 xl:order-4 xl:max-h-[calc(100dvh-13rem)]">
              <ScanPlanesPanel
                scan={scan}
                isAr={isAr}
                onOpenFull={() => setViewMode('imaging')}
                onClose={() => setScanOpen(false)}
              />
            </div>
          )}

          {/* مساحة العرض ثلاثية الأبعاد */}
          {!isImaging && (
          <div
            className={
              full
                ? `pointer-events-none absolute inset-0 flex flex-col justify-end gap-2 p-3 [&>*]:pointer-events-auto [&>*]:z-10 ${
                    panelOpen ? 'lg:ltr:pr-[23.5rem] lg:rtl:pl-[23.5rem]' : ''
                  } ${sim ? 'lg:ltr:pl-[18rem] lg:rtl:pr-[18rem]' : ''} ${
                    toolsOpen
                      ? 'max-lg:[&>[data-testid=anatomy-attribution]]:hidden'
                      : `max-lg:[&>*:not(:first-child):not([data-testid=anatomy-attribution])]:hidden lg:[&>*:not(:first-child):not([data-testid=anatomy-attribution]):not([data-testid=section-dock])]:hidden`
                  }`
                : 'flex min-w-0 flex-col gap-3 xl:order-3'
            }
          >
            <div
              className={
                full
                  ? 'absolute inset-0 !z-0 overflow-hidden bg-studio-bg'
                  : 'relative h-[calc(100dvh-17rem)] min-h-[520px] overflow-hidden rounded-lg border border-studio-line bg-studio-bg'
              }
            >
              <div
                ref={mountRef}
                onClick={handleCanvasClick}
                onPointerDown={handleDrawDown}
                onPointerMove={handleDrawMove}
                onPointerUp={handleDrawUp}
                onPointerCancel={handleDrawUp}
                data-testid="anatomy-canvas"
                className={`h-full w-full ${drawMode || measureMode || annotationMode || (simActive && simTool !== 'camera') ? 'cursor-crosshair' : 'cursor-grab active:cursor-grabbing'}`}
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
                        l.id === selectedStructureId ? 'bg-studio-accent text-studio-bg' : 'bg-studio-bg2/80 text-studio-ink'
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

              {/* Zoom, framing and full screen */}
              <div
                className={`absolute z-20 flex flex-col gap-1 rounded-xl border border-studio-line/60 bg-studio-bg2/75 p-1 backdrop-blur ${
                  full ? `max-lg:top-[14.5rem] max-lg:flex-row lg:top-1/3 ltr:left-3 rtl:right-3 ${sim ? 'lg:ltr:left-[18rem] lg:rtl:right-[18rem]' : ''}` : 'top-3 ltr:right-3 rtl:left-3'
                }`}
              >
                {(
                  [
                    { id: 'in', Icon: Plus, label: isAr ? 'تكبير' : 'Zoom in', act: () => zoomBy(-0.45) },
                    { id: 'out', Icon: Minus, label: isAr ? 'تصغير' : 'Zoom out', act: () => zoomBy(0.45) },
                    { id: 'fit', Icon: ScanSearch, label: isAr ? 'أظهر النموذج كاملاً' : 'Show everything', act: fitView },
                    {
                      id: 'full',
                      Icon: full ? Minimize2 : Maximize2,
                      label: full ? (isAr ? 'إنهاء ملء الشاشة' : 'Exit full screen') : isAr ? 'ملء الشاشة' : 'Full screen',
                      act: toggleFull,
                    },
                  ] as const
                ).map(({ id, Icon, label, act }) => (
                  <button
                    key={id}
                    type="button"
                    onClick={act}
                    aria-label={label}
                    title={label}
                    data-testid={`anatomy-view-${id}`}
                    className="flex h-9 w-9 items-center justify-center rounded-lg text-studio-ink transition hover:bg-studio-raised"
                  >
                    <Icon className="h-4 w-4" />
                  </button>
                ))}
                {full && (
                  <button
                    type="button"
                    onClick={() => {
                      setPanelOpen((v) => !v);
                      setToolsOpen(false);
                    }}
                    aria-pressed={panelOpen}
                    aria-label={isAr ? 'لوحة الطبقات' : 'Layers panel'}
                    title={isAr ? 'لوحة الطبقات' : 'Layers panel'}
                    className="flex h-9 w-9 items-center justify-center rounded-lg text-studio-ink transition hover:bg-studio-raised aria-pressed:bg-studio-line"
                  >
                    <PanelRight className="h-4 w-4 rtl:-scale-x-100" />
                  </button>
                )}
                {full && (
                  <button
                    type="button"
                    onClick={() => {
                      setToolsOpen((v) => !v);
                      // On a large screen the side panel stays beside the model.
                      if (!window.matchMedia('(min-width: 1024px)').matches) setPanelOpen(false);
                    }}
                    aria-pressed={toolsOpen}
                    aria-label={isAr ? 'الأدوات' : 'Tools'}
                    title={isAr ? 'الأدوات' : 'Tools'}
                    data-testid="anatomy-tools"
                    className="flex h-9 w-9 items-center justify-center rounded-lg text-studio-ink transition hover:bg-studio-raised aria-pressed:bg-studio-line"
                  >
                    <SlidersHorizontal className="h-4 w-4" />
                  </button>
                )}
              </div>

              {/* شارات الحالة العلوية */}
              <div className="pointer-events-none absolute flex max-w-[70%] flex-wrap items-center gap-2 ltr:left-3 rtl:right-3 data-[full=true]:top-40 lg:data-[full=true]:top-28 top-3" data-full={full}>
                <span className="rounded-lg bg-studio-bg2/80 px-2.5 py-1 text-[11px] font-medium text-studio-accent backdrop-blur">
                  {`${isAr ? region.nameAr : region.nameEn} · ${activeBundle?.license.sourceName ?? ''} · ${(loadedSceneRef.current?.structureMeshes.size ?? 0).toLocaleString('en-US')} ${isAr ? 'تركيب محمّل' : 'structures loaded'}${
                    partsLoading > 0 || isLoadingModel ? (isAr ? ' · جاري التحميل…' : ' · loading…') : ''
                  }`}
                </span>
                {partError && (
                  <span className="rounded-lg bg-red-950/90 px-2.5 py-1 text-[11px] font-bold text-red-300">{partError}</span>
                )}
                {measuredMm !== null && (
                  <span className="rounded-lg bg-emerald-950/90 px-2.5 py-1 text-[11px] font-bold text-emerald-300" data-testid="measure-distance">
                    {isAr ? `المسافة على النموذج: ${measuredMm} ملم` : `Distance on the model: ${measuredMm} mm`}
                  </span>
                )}
                {measuredAngle !== null && (
                  <span className="rounded-lg bg-emerald-950/90 px-2.5 py-1 text-[11px] font-bold text-emerald-300" data-testid="measure-angle">
                    {isAr ? `الزاوية: ${measuredAngle}°` : `Angle: ${measuredAngle}°`}
                  </span>
                )}
                {measureMode && measuredMm === null && measuredAngle === null && (
                  <span className="rounded-lg bg-studio-bg2/80 px-2.5 py-1 text-[11px] text-studio-ink/80 backdrop-blur">
                    {measureKind === 'angle'
                      ? isAr ? `انقر ثلاث نقاط؛ الزاوية عند الثانية (${measurePoints.length}/3)` : `Click three points; the angle is at the second (${measurePoints.length}/3)`
                      : isAr ? `انقر نقطتين (${measurePoints.length}/2)` : `Click two points (${measurePoints.length}/2)`}
                  </span>
                )}
              </div>

              {!activeBundle && (
                <div className="absolute inset-0 flex items-center justify-center p-6" data-testid="anatomy-model-missing">
                  <div className="max-w-sm rounded-xl border border-amber-500/40 bg-studio-bg2/90 p-4 text-center text-xs text-amber-200">
                    {isAr
                      ? 'نموذج هذه المنطقة غير مثبّت بعد على هذا الخادم.'
                      : 'The model for this region is not installed on this server yet.'}
                  </div>
                </div>
              )}

              {isLoadingModel && (
                <div className="absolute inset-0 flex items-center justify-center bg-studio-bg2/70 backdrop-blur-sm">
                  <div className="rounded-xl border border-studio-line bg-studio-panel px-4 py-2 text-xs font-semibold text-studio-accent">
                    {isAr ? 'جاري تحميل النظام التشريحي وفك ضغط Draco...' : 'Loading anatomical bundle & Draco mesh...'}
                  </div>
                </div>
              )}

              {/* بطاقة التركيب المحدد */}
              {selectedStructure && (
                <div
                  className={`absolute max-w-sm rounded-xl border border-studio-line bg-studio-bg2/90 p-3 text-xs backdrop-blur ${
                    full ? 'bottom-44 ltr:left-3 rtl:right-3' : 'bottom-3 ltr:left-3 rtl:right-3'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <button
                      type="button"
                      onClick={() => toggleCompare(selectedStructure.id)}
                      className={`order-last rounded-lg px-2 py-1 text-[11px] font-semibold ${
                        compareIds.includes(selectedStructure.id) ? 'bg-studio-accent/15 text-studio-accent ring-1 ring-inset ring-studio-accent/40' : 'bg-studio-raised text-studio-ink hover:bg-studio-line'
                      }`}
                    >
                      {compareIds.includes(selectedStructure.id) ? (isAr ? 'في المقارنة' : 'Comparing') : isAr ? 'قارن' : 'Compare'}
                    </button>
                    <div>
                      <div className="font-bold text-studio-accent">
                        {isAr ? selectedStructure.nameAr : selectedStructure.nameEn}
                      </div>
                      <div className="text-[11px] text-studio-mute">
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
                          ? 'bg-studio-accent/15 text-studio-accent ring-1 ring-inset ring-studio-accent/40'
                          : 'bg-studio-raised text-studio-ink hover:bg-studio-line'
                      }`}
                    >
                      {isolatedStructureId === selectedStructure.id
                        ? isAr ? 'إلغاء العزل' : 'Un-isolate'
                        : isAr ? 'عزل' : 'Isolate'}
                    </button>
                    {structureIndexById.has(selectedStructure.id) && (
                      <button
                        type="button"
                        data-testid="anatomy-hide-selected"
                        title={isAr ? 'إخفاء من المشهد (H)' : 'Hide from the scene (H)'}
                        onClick={() => hideFromScene([selectedStructure.id])}
                        className="inline-flex items-center gap-1 rounded-lg bg-studio-raised px-2 py-1 text-[11px] font-semibold text-studio-ink hover:bg-studio-line"
                      >
                        <EyeOff className="h-3 w-3" />
                        {isAr ? 'إخفاء' : 'Hide'}
                      </button>
                    )}
                  </div>
                  {(isAr ? selectedStructure.clinicalSummaryAr : selectedStructure.clinicalSummaryEn) && (
                    <p className="mt-1.5 text-[11px] leading-relaxed text-studio-ink/80">
                      {isAr ? selectedStructure.clinicalSummaryAr : selectedStructure.clinicalSummaryEn}
                    </p>
                  )}
                  <div className="mt-2 flex items-center gap-1.5 text-[10px] text-studio-mute">
                    <Info className="h-3 w-3 text-studio-accent" />
                    <span>
                      {selectedStructure.license.sourceName} ({selectedStructure.license.licenseType})
                    </span>
                  </div>
                  {selectedStructure.license.acknowledgement && (
                    <p className="mt-1 text-[10px] leading-relaxed text-studio-mute" dir="ltr">
                      {selectedStructure.license.author ? `${selectedStructure.license.author}. ` : ''}
                      {selectedStructure.license.acknowledgement}
                    </p>
                  )}
                </div>
              )}
            </div>

            {activeBundle && activeBundle.license.sourceName !== 'Z-Anatomy' && (
              <p className="text-[10px] leading-relaxed text-studio-mute" dir="ltr" data-testid="anatomy-attribution">
                3D model: {activeBundle.titleEn} by {activeBundle.license.author ?? activeBundle.license.sourceName} (
                {activeBundle.license.licenseUrl ? (
                  <a href={activeBundle.license.licenseUrl} target="_blank" rel="noopener noreferrer" className="underline">
                    {activeBundle.license.licenseType}
                  </a>
                ) : (
                  activeBundle.license.licenseType
                )}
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
              <p className="text-[10px] leading-relaxed text-studio-mute" dir="ltr" data-testid="anatomy-attribution">
                3D models:{' '}
                <a href="https://github.com/LluisV/Z-Anatomy" target="_blank" rel="noopener noreferrer" className="underline">
                  Z-Anatomy
                </a>{' '}
                by Lluís Vinent Juanico and contributors, based on BodyParts3D © DBCLS (CC BY-SA 2.1 JP). Adapted (converted, lighter
                copy added for moving views, labels removed) and shared under{' '}
                <a href="https://creativecommons.org/licenses/by-sa/4.0/" target="_blank" rel="noopener noreferrer" className="underline">
                  CC BY-SA 4.0
                </a>
                . Surface colour and fine texture are illustrative; shapes are the atlas’s own.
              </p>
            )}

            {/* Live sections of the model, beside it */}
            {!isImaging && <SectionDock isAr={isAr} render={renderSection} stamp={sectionStamp} focus={sectionFocus} live={(!!sim && !simPaused) || heartBeating || !!scenario} />}

            {/* شريط الأدوات التشريحية السفلي */}
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-studio-line bg-studio-panel/90 p-2.5 text-xs">
              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    setMeasureMode((v) => !v);
                    setAnnotationMode(false);
                    setDrawMode(false);
                    setMeasurePoints([]);
                    setMeasuredMm(null);
                    setMeasuredAngle(null);
                  }}
                  className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 font-semibold ${
                    measureMode ? 'bg-emerald-600 text-white' : 'bg-studio-raised text-studio-ink hover:bg-studio-line'
                  }`}
                >
                  <Ruler className="h-3.5 w-3.5" />
                  {isAr ? 'قياس' : 'Measure'}
                </button>
                {measureMode && (
                  <div className="inline-flex rounded-lg bg-studio-raised p-0.5" role="group" aria-label={isAr ? 'نوع القياس' : 'Measurement'}>
                    {(
                      [
                        ['distance', 'مسافة', 'Distance'],
                        ['angle', 'زاوية', 'Angle'],
                      ] as const
                    ).map(([k, ar, en]) => (
                      <button
                        key={k}
                        type="button"
                        aria-pressed={measureKind === k}
                        data-testid={`measure-kind-${k}`}
                        onClick={() => {
                          setMeasureKind(k);
                          setMeasurePoints([]);
                          setMeasuredMm(null);
                          setMeasuredAngle(null);
                        }}
                        className={`rounded-md px-2 py-1 text-[11px] font-semibold ${measureKind === k ? 'bg-emerald-600 text-white' : 'text-studio-ink/80'}`}
                      >
                        {isAr ? ar : en}
                      </button>
                    ))}
                  </div>
                )}

                <button
                  type="button"
                  disabled={isSimulated}
                  onClick={() => setClipEnabled((v) => !v)}
                  className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 font-semibold ${
                    clipEnabled ? 'bg-studio-accent/15 text-studio-accent ring-1 ring-inset ring-studio-accent/40' : 'bg-studio-raised text-studio-ink hover:bg-studio-line'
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
                    annotationMode ? 'bg-amber-600 text-white' : 'bg-studio-raised text-studio-ink hover:bg-studio-line'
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
                    drawMode ? 'bg-amber-600 text-white' : 'bg-studio-raised text-studio-ink hover:bg-studio-line'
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
                    labelsOn ? 'bg-studio-accent/15 text-studio-accent ring-1 ring-inset ring-studio-accent/40' : 'bg-studio-raised text-studio-ink hover:bg-studio-line'
                  }`}
                >
                  <Tags className="h-3.5 w-3.5" />
                  {isAr ? 'الأسماء' : 'Labels'}
                </button>

                <button
                  type="button"
                  onClick={handleExportSnapshot}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-studio-raised px-2.5 py-1.5 font-semibold text-studio-ink hover:bg-studio-line"
                >
                  <Download className="h-3.5 w-3.5" />
                  {isAr ? 'تصدير صورة' : 'Export PNG'}
                </button>

                <div className="inline-flex items-center gap-0.5 rounded-lg bg-studio-raised p-0.5" role="group" aria-label={isAr ? 'البنى المخفية' : 'Hidden structures'}>
                  <button
                    type="button"
                    data-testid="anatomy-undo"
                    disabled={!hiddenHist.past.length}
                    onClick={() => setHiddenHist(undoHidden)}
                    title={isAr ? 'تراجع (Ctrl+Z)' : 'Undo (Ctrl+Z)'}
                    aria-label={isAr ? 'تراجع' : 'Undo'}
                    className="rounded-md p-1.5 text-studio-ink hover:bg-studio-line disabled:opacity-35"
                  >
                    <Undo2 className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    data-testid="anatomy-redo"
                    disabled={!hiddenHist.future.length}
                    onClick={() => setHiddenHist(redoHidden)}
                    title={isAr ? 'إعادة (Ctrl+Y)' : 'Redo (Ctrl+Y)'}
                    aria-label={isAr ? 'إعادة' : 'Redo'}
                    className="rounded-md p-1.5 text-studio-ink hover:bg-studio-line disabled:opacity-35"
                  >
                    <Redo2 className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    data-testid="anatomy-restore-hidden"
                    disabled={!hiddenSet.size}
                    onClick={() => setHiddenHist(restoreAllStructures)}
                    className="inline-flex items-center gap-1 rounded-md px-2 py-1 font-semibold text-studio-ink hover:bg-studio-line disabled:opacity-35"
                  >
                    <Eye className="h-3.5 w-3.5" />
                    {isAr ? `إظهار المخفي (${hiddenSet.size})` : `Show hidden (${hiddenSet.size})`}
                  </button>
                </div>

                <WorkspacesMenu
                  isAr={isAr}
                  workspaces={workspaces}
                  defaultName={`${isAr ? region.nameAr : region.nameEn} · ${new Date().toLocaleTimeString(isAr ? 'ar' : 'en', { hour: '2-digit', minute: '2-digit' })}`}
                  message={workspaceMsg}
                  regionName={regionName}
                  onSave={saveWorkspace}
                  onRestore={restoreWorkspace}
                  onDelete={deleteWorkspace}
                />

                <button
                  type="button"
                  onClick={handleResetView}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-studio-raised px-2.5 py-1.5 font-semibold text-studio-ink hover:bg-studio-line"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  {isAr ? 'إعادة ضبط' : 'Reset'}
                </button>

                <label className="inline-flex items-center gap-1.5 rounded-lg bg-studio-raised px-2.5 py-1 font-semibold text-studio-ink">
                  <span>{isAr ? 'جودة الرسم' : 'Quality'}</span>
                  <select
                    value={quality.id}
                    onChange={(e) => setQuality((q) => ({ ...q, id: e.target.value as QualityId }))}
                    data-testid="anatomy-quality"
                    className="rounded-md bg-studio-panel px-1.5 py-0.5 text-xs text-studio-ink outline-none"
                  >
                    {QUALITY_TIERS.map((t) => (
                      <option key={t.id} value={t.id}>
                        {isAr ? t.nameAr : t.nameEn}
                      </option>
                    ))}
                  </select>
                </label>

                <button
                  type="button"
                  onClick={() => setQuality((q) => ({ ...q, light: !q.light }))}
                  aria-pressed={quality.light}
                  disabled={quality.id === 'performance'}
                  className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 font-semibold disabled:opacity-40 ${
                    quality.light ? 'bg-studio-accent/15 text-studio-accent ring-1 ring-inset ring-studio-accent/40' : 'bg-studio-raised text-studio-ink hover:bg-studio-line'
                  }`}
                >
                  <Sparkles className="h-3.5 w-3.5" />
                  {isAr ? 'ظلال وانعكاسات' : 'Shadows & reflections'}
                </button>
              </div>

              {/* زوايا الكاميرا السريعة */}
              <div className="flex items-center gap-1">
                {(['anterior', 'posterior', 'left', 'right', 'superior'] as const).map((p) => (
                  <button
                    key={p}
                    type="button"
                    onClick={() => viewFrom(p)}
                    className="rounded-md bg-studio-raised px-2 py-1 text-[11px] text-studio-ink/80 hover:bg-studio-line"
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
              <div className="grid grid-cols-1 gap-3 rounded-xl border border-studio-line bg-studio-panel/70 p-3 text-xs md:grid-cols-3" data-testid="ct-sim-controls">
                <div>
                  <div className="mb-1 text-[11px] text-studio-ink/80">{isAr ? 'مستوى المقطع' : 'Slice plane'}</div>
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
                        className={`flex-1 rounded-lg px-2 py-1 text-[11px] font-semibold ${ctPlane === id ? 'bg-studio-accent/15 text-studio-accent ring-1 ring-inset ring-studio-accent/40' : 'bg-studio-raised text-studio-ink/80'}`}
                      >
                        {isAr ? ar : en}
                      </button>
                    ))}
                  </div>
                </div>
                <div>
                  <div className="mb-1 flex justify-between text-[11px] text-studio-ink/80">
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
                    className="w-full accent-studio-accent"
                    aria-label={isAr ? 'موضع المقطع' : 'Slice position'}
                  />
                </div>
                <div>
                  <div className="mb-1 text-[11px] text-studio-ink/80">{isAr ? 'نافذة العرض' : 'Window'}</div>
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
                        className={`flex-1 rounded-lg px-2 py-1 text-[11px] font-semibold ${ctWindow === id ? 'bg-studio-accent/15 text-studio-accent ring-1 ring-inset ring-studio-accent/40' : 'bg-studio-raised text-studio-ink/80'}`}
                      >
                        {isAr ? ar : en}
                      </button>
                    ))}
                  </div>
                </div>
                <p className="text-[10px] text-studio-mute md:col-span-3">
                  {isAr
                    ? 'المقاطع مأخوذة من النموذج ثلاثي الأبعاد بدرجات رمادية تقريبية لكل نسيج؛ ليست قيم هاونسفيلد حقيقية. لصور المريض الحقيقية استخدم «صور المريض (DICOM)».'
                    : 'Slices are cut from the 3D model with approximate grey levels per tissue, not real Hounsfield values. For a patient’s real scan use “Patient images (DICOM)”.'}
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-1 gap-3 rounded-xl border border-studio-line bg-studio-panel/70 p-3 text-xs md:grid-cols-4">
                <div>
                  <div className="mb-1 flex justify-between text-[11px] text-studio-ink/80">
                    <span>{isAr ? 'تفجير الطبقات' : 'Explode view'}</span>
                    <span>{Math.round(explodeFactor * 100)}%</span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={1}
                    step={0.05}
                    disabled={isSimulated}
                    value={explodeFactor}
                    onChange={(e) => setExplodeFactor(Number(e.target.value))}
                    aria-label={isAr ? 'تفجير الطبقات' : 'Explode view'}
                    className="w-full accent-studio-accent disabled:opacity-40"
                  />
                </div>
                <div className="md:col-span-3">
                  {clipEnabled ? (
                    <ClippingPanel
                      planes={clipPlanes}
                      onChange={setClipPlanes}
                      showOutlines={clipOutlines}
                      onShowOutlines={setClipOutlines}
                      isAr={isAr}
                      disabled={isSimulated}
                    />
                  ) : (
                    <p className="text-[11px] text-studio-mute">
                      {isAr ? 'شغّل «مقطع عرضي» لقص النموذج بمستوى أو أكثر، مستقيم أو مائل.' : 'Turn on Clip Planes to cut the model with one or more planes, straight or oblique.'}
                    </p>
                  )}
                </div>
              </div>
            )}

            {compareEntries.length > 0 && (
              <div className="rounded-xl border border-studio-accent/60 bg-studio-panel/80 p-3 text-xs" data-testid="anatomy-compare">
                <div className="mb-2 flex items-center gap-2">
                  <Columns2 className="h-4 w-4 text-studio-accent" />
                  <span className="font-bold text-studio-ink">{isAr ? 'مقارنة التراكيب' : 'Compare structures'}</span>
                  <button
                    type="button"
                    onClick={() => setCompareOnly((v) => !v)}
                    aria-pressed={compareOnly}
                    className={`ms-auto rounded-lg px-2 py-1 text-[11px] font-semibold ${compareOnly ? 'bg-studio-accent/15 text-studio-accent ring-1 ring-inset ring-studio-accent/40' : 'bg-studio-raised text-studio-ink'}`}
                  >
                    {isAr ? 'إظهارها فقط' : 'Show only these'}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setCompareIds([]);
                      setCompareOnly(false);
                    }}
                    className="rounded-lg bg-studio-raised px-2 py-1 text-[11px] text-studio-ink/80"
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
                      className="rounded-lg border border-studio-line bg-studio-bg2/70 p-2 text-start hover:border-studio-accent/60"
                    >
                      <div className="font-semibold text-studio-accent" dir="ltr">{e.nameEn}</div>
                      <div className="mt-1 text-[11px] text-studio-mute">
                        {(isAr ? ANATOMICAL_LAYERS.find((l) => l.id === e.layer)?.nameAr : ANATOMICAL_LAYERS.find((l) => l.id === e.layer)?.nameEn) ?? e.layer}
                        {' · '}
                        {sideOf(e, isAr)}
                      </div>
                      {e.box && activeBundle?.license.sourceName === 'Z-Anatomy' && (
                        <div className="mt-1 font-mono text-[11px] text-studio-ink/80" dir="ltr">
                          {Math.round(e.box[3] * 10)} × {Math.round(e.box[4] * 10)} × {Math.round(e.box[5] * 10)} mm
                        </div>
                      )}
                    </button>
                  ))}
                </div>
                {compareEntries.length === 1 && (
                  <p className="mt-2 text-[11px] text-studio-mute">{isAr ? 'اختر تركيباً ثانياً واضغط «قارن».' : 'Select a second structure and press Compare.'}</p>
                )}
              </div>
            )}
          </div>
          )}

          {/* Operating: the instrument tray and the vital signs, each in its own dock on the other side of the screen */}
          {full && wide && sim && !isImaging && (
            <div className="pointer-events-none absolute bottom-3 top-28 z-30 hidden w-[14rem] flex-col gap-2 lg:flex ltr:left-3 rtl:right-3" data-testid="sim-tools-column">
              {simMode !== 'patient' && (
                <div className="pointer-events-auto flex min-h-0 flex-1 flex-col overflow-y-auto rounded-2xl border border-studio-line/60 bg-studio-bg2/80 p-2.5 backdrop-blur-xl" data-testid="sim-tray-column">
                  {renderSimPanel('tray')}
                </div>
              )}
              <div className="pointer-events-auto mt-auto flex flex-col rounded-2xl border border-studio-line/60 bg-studio-bg2/80 p-2.5 backdrop-blur-xl" data-testid="sim-vitals-column">
                {renderSimPanel('vitals')}
              </div>
            </div>
          )}

          {/* اللوحة الجانبية: الطبقات الـ 10 | المسارات | الملاحظات السريرية */}
          <div
            className={
              full
                ? `absolute bottom-3 top-44 z-30 flex w-[min(22rem,calc(100vw-1.5rem))] flex-col overflow-y-auto rounded-2xl border border-studio-line/60 bg-studio-bg2/80 p-3 backdrop-blur-xl max-lg:top-[18rem] lg:top-28 ltr:right-3 rtl:left-3 ${panelOpen ? '' : 'hidden'}`
                : `min-w-0 flex-col rounded-lg border border-studio-line bg-studio-panel p-3 xl:order-2 xl:max-h-[calc(100dvh-13rem)] xl:overflow-y-auto ${showPanel ? 'flex' : 'hidden'}`
            }
          >
            <div className={`mb-3 grid-cols-5 gap-1 rounded-xl bg-studio-bg2 p-1 text-xs ${full ? 'grid' : 'hidden'}`}>
              <button
                type="button"
                onClick={() => setActiveTab('layers')}
                className={`inline-flex items-center justify-center gap-1 rounded-lg py-1.5 font-semibold ${
                  activeTab === 'layers' ? 'bg-studio-accent/15 text-studio-accent ring-1 ring-inset ring-studio-accent/40' : 'text-studio-mute'
                }`}
              >
                <Layers className="h-3.5 w-3.5" />
                {isAr ? 'الطبقات' : 'Layers'}
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('pathways')}
                className={`inline-flex items-center justify-center gap-1 rounded-lg py-1.5 font-semibold ${
                  activeTab === 'pathways' ? 'bg-studio-accent/15 text-studio-accent ring-1 ring-inset ring-studio-accent/40' : 'text-studio-mute'
                }`}
              >
                <GitBranch className="h-3.5 w-3.5" />
                {isAr ? 'المسارات' : 'Pathways'}
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('annotations')}
                className={`inline-flex items-center justify-center gap-1 rounded-lg py-1.5 font-semibold ${
                  activeTab === 'annotations' ? 'bg-studio-accent/15 text-studio-accent ring-1 ring-inset ring-studio-accent/40' : 'text-studio-mute'
                }`}
              >
                <MapPin className="h-3.5 w-3.5" />
                {isAr ? 'الملاحظات' : 'Notes'}
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('procedures')}
                className={`inline-flex items-center justify-center gap-1 rounded-lg py-1.5 font-semibold ${
                  activeTab === 'procedures' ? 'bg-studio-accent/15 text-studio-accent ring-1 ring-inset ring-studio-accent/40' : 'text-studio-mute'
                }`}
              >
                <ClipboardList className="h-3.5 w-3.5" />
                {isAr ? 'الإجراءات' : 'Procedures'}
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('heart')}
                className={`inline-flex items-center justify-center gap-1 rounded-lg py-1.5 font-semibold ${
                  activeTab === 'heart' ? 'bg-studio-accent/15 text-studio-accent ring-1 ring-inset ring-studio-accent/40' : 'text-studio-mute'
                }`}
              >
                <HeartPulse className="h-3.5 w-3.5" />
                {isAr ? 'القلب' : 'Heart'}
              </button>
            </div>

            {activeTab === 'heart' && (
              <CoronaryPanel
                isAr={isAr}
                inHeart={regionId === 'heart' && !isSimulated}
                onOpenHeart={() => {
                  if (isSimulated) setViewMode('dissection');
                  setRegionId('heart');
                  procFocusRef.current = null;
                  pendingWorkspaceRef.current = null;
                  setProcHighlight(null);
                  setSelectedStructureId(null);
                  setActivePathwayId(null);
                  setCompareIds([]);
                }}
                available={structureNames}
                beating={heartBeating}
                onBeating={setHeartBeating}
                bpm={heartBpm}
                onBpm={setHeartBpm}
                blocked={heartBlocked}
                onBlock={setHeartBlocked}
                onShowVessel={(name) => {
                  const e = structureIndex.find((x) => x.nameEn === name);
                  if (e) goToStructure(e.id);
                }}
              />
            )}

            {activeTab === 'procedures' &&
              (sim ? (
                renderSimPanel(full && wide ? 'course' : 'all')
              ) : scenario ? (
                <ScenarioPanel
                  key={scenario.id}
                  isAr={isAr}
                  scenario={scenario}
                  onRun={(run) => setScenarioRun((prev) => (prev ? { ...prev, ...run } : prev))}
                  onClose={() => setScenarioRun(null)}
                />
              ) : (
                <ProceduresPanel isAr={isAr} regionId={regionId} highlighted={Boolean(procHighlight)} onHighlight={setProcHighlight} onShowStructure={showProcedureStructure} request={procRequest} onOpenScenario={openScenario} onSimulate={(code) => void startSimulation(code)} />
              ))}

            {/* تبويب الطبقات العشر */}
            {activeTab === 'layers' && (
              <div className="flex-1 space-y-2 overflow-y-auto pr-1">
                {structureIndex.length > 0 && (
                  <label className="flex items-center gap-2 rounded-xl border border-studio-line bg-studio-bg2/70 px-2.5 py-1.5 text-xs">
                    <Search className="h-3.5 w-3.5 shrink-0 text-studio-mute" />
                    <input
                      value={treeFilter}
                      onChange={(e) => setTreeFilter(e.target.value)}
                      placeholder={isAr ? 'تصفية البنى بالاسم الإنجليزي' : 'Filter structures'}
                      aria-label={isAr ? 'تصفية البنى' : 'Filter structures'}
                      data-testid="structure-tree-filter"
                      dir="ltr"
                      className="min-w-0 flex-1 bg-transparent text-studio-ink outline-none placeholder:text-studio-mute"
                    />
                  </label>
                )}
                {ANATOMICAL_LAYERS.map((layer) => {
                  const st = layerStates[layer.id];
                  const rows = tree.get(layer.id) ?? [];
                  if (treeFilter.trim() && !rows.length) return null;
                  const open = rows.length > 0 && (openLayers.has(layer.id) || Boolean(treeFilter.trim()));
                  return (
                    <div
                      key={layer.id}
                      className="rounded-xl border border-studio-line bg-studio-bg2/70 p-2.5 text-xs"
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
                          className="flex items-center gap-2 text-start font-semibold text-studio-ink"
                        >
                          {st.visible ? (
                            <Eye className="h-4 w-4 text-studio-accent" />
                          ) : (
                            <EyeOff className="h-4 w-4 text-studio-mute" />
                          )}
                          <span>
                            {layer.order}. {isAr ? layer.nameAr : layer.nameEn}
                          </span>
                        </button>
                        <span className="ms-auto font-mono text-[10px] text-studio-mute">
                          {Math.round(st.opacity * 100)}%
                        </span>
                        {rows.length > 0 && (
                          <button
                            type="button"
                            aria-expanded={open}
                            data-testid={`tree-layer-${layer.id}`}
                            onClick={() =>
                              setOpenLayers((prev) => {
                                const next = new Set(prev);
                                if (next.has(layer.id)) next.delete(layer.id);
                                else next.add(layer.id);
                                return next;
                              })
                            }
                            className="inline-flex items-center gap-0.5 rounded-md px-1 text-[10px] text-studio-mute hover:text-studio-ink"
                            aria-label={isAr ? `بنى ${layer.nameAr}` : `${layer.nameEn} structures`}
                          >
                            {rows.length}
                            <ChevronDown className={`h-3.5 w-3.5 transition ${open ? 'rotate-180' : ''}`} />
                          </button>
                        )}
                      </div>
                      {st.visible && layer.noteEn && (
                        <p className="mt-1.5 text-[11px] leading-relaxed text-studio-mute" data-testid={`layer-note-${layer.id}`}>
                          {isAr ? layer.noteAr : layer.noteEn}
                        </p>
                      )}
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
                          className="mt-2 w-full accent-studio-accent"
                        />
                      )}
                      {open && (
                        <StructureTree
                          rows={rows}
                          isAr={isAr}
                          selectedId={selectedStructureId}
                          hidden={hiddenSet}
                          onSelect={goToStructure}
                          onHide={hideFromScene}
                          onShow={showInScene}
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
                <SignalPanel
                  isAr={isAr}
                  mode={signalMode}
                  onMode={setSignalMode}
                  signal={signal}
                  stats={signalStats}
                  busy={signalBusy}
                  selected={(selectedStructureId && structureIndexById.get(selectedStructureId)) || null}
                  nameOf={(id) => structureIndexById.get(id)?.nameEn ?? id}
                  onChange={setSignal}
                  onGoTo={goToStructure}
                />
                {pathways.length === 0 && (
                  <p className="text-[11px] text-studio-mute">{isAr ? 'لا توجد مسارات لهذا النموذج.' : 'No pathways for this model.'}</p>
                )}
                {pathways.map((pw) => {
                  const isActive = activePathwayId === pw.id;
                  return (
                    <div
                      key={pw.id}
                      className={`rounded-xl border p-3 transition ${
                        isActive
                          ? 'border-studio-accent/40 bg-studio-accent/15'
                          : 'border-studio-line bg-studio-bg2/60'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <div className="font-bold text-studio-ink">
                            {isAr ? pw.nameAr : pw.nameEn}
                          </div>
                          <div className="text-[11px] italic text-studio-mute">{pw.nameLa}</div>
                        </div>
                        <button
                          type="button"
                          onClick={() => (isActive ? setActivePathwayId(null) : openPathway(pw))}
                          className={`rounded-lg px-2.5 py-1 text-[11px] font-semibold ${
                            isActive
                              ? 'bg-studio-accent/15 text-studio-accent ring-1 ring-inset ring-studio-accent/40'
                              : 'bg-studio-raised text-studio-accent hover:bg-studio-line'
                          }`}
                        >
                          {isActive ? (isAr ? 'إيقاف' : 'Clear') : isAr ? 'تتبع' : 'Trace'}
                        </button>
                      </div>
                      <p className="mt-2 text-[11px] leading-relaxed text-studio-ink/80">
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
                              className="rounded-md bg-studio-raised px-2 py-0.5 text-[10px] text-studio-ink hover:bg-studio-accent/25"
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
                    <div className="mt-1 text-studio-ink/80">
                      {isAr ? `الملف المرتبط: ${activePatientName}` : `Linked Patient: ${activePatientName}`}
                    </div>
                  )}
                </div>

                {/* نموذج إضافة ملاحظة */}
                <div className="space-y-2 rounded-xl border border-studio-line bg-studio-bg2/70 p-3">
                  <div className="flex items-center justify-between text-[11px] text-studio-mute">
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
                    className="w-full rounded-lg border border-studio-line bg-studio-panel px-2.5 py-1.5 text-xs text-studio-ink"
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
                    className="w-full rounded-lg border border-studio-line bg-studio-panel px-2.5 py-1.5 text-xs text-studio-ink"
                  />

                  <textarea
                    rows={2}
                    value={annotationNote}
                    onChange={(e) => setAnnotationNote(e.target.value)}
                    placeholder={isAr ? 'تفاصيل سريرية إضافية...' : 'Additional clinical details...'}
                    className="w-full rounded-lg border border-studio-line bg-studio-panel px-2.5 py-1.5 text-xs text-studio-ink"
                  />

                  <button
                    type="button"
                    disabled={savingAnnotation || !(pendingPinPos || pendingPath) || !annotationLabel.trim()}
                    onClick={handleSaveAnnotation}
                    className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg bg-studio-accent px-3 py-2 text-xs font-bold text-studio-bg transition hover:bg-studio-accent/85 disabled:opacity-40"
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
                      className="rounded-xl border border-studio-line bg-studio-bg2/60 p-2.5"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <div className="font-bold text-studio-ink">{ann.label}</div>
                          <div className="text-[10px] text-studio-accent">
                            {ann.annotationType === 'drawing' ? (isAr ? 'رسم · ' : 'Drawing · ') : ''}
                            {ann.structureName}
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => handleDeleteAnnotation(ann.id)}
                          className="text-studio-mute hover:text-rose-400"
                          title={isAr ? 'حذف' : 'Delete'}
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                      {ann.note && <p className="mt-1 text-[11px] text-studio-ink/80">{ann.note}</p>}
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
function defaultClipPlanes(): ClipPlaneSpec[] {
  return (['axial', 'sagittal', 'coronal'] as const).map((axis) => ({ ...newClipPlane(axis, axis), t: 1 }));
}

/** A square outline for each active cutting plane, centred on the model. Not clipped itself. */
function planeOutlines(planes: THREE.Plane[], box: THREE.Box3): THREE.Group {
  const group = new THREE.Group();
  const centre = box.getCenter(new THREE.Vector3());
  const half = box.getSize(new THREE.Vector3()).length() / 2;
  const material = new THREE.LineBasicMaterial({ color: '#37D6C0', transparent: true, opacity: 0.8, depthTest: false });
  for (const plane of planes) {
    const at = plane.projectPoint(centre, new THREE.Vector3());
    const n = plane.normal;
    const u = new THREE.Vector3().crossVectors(n, Math.abs(n.y) < 0.9 ? new THREE.Vector3(0, 1, 0) : new THREE.Vector3(1, 0, 0)).normalize();
    const v = new THREE.Vector3().crossVectors(n, u).normalize();
    const pts = [
      [1, 1],
      [-1, 1],
      [-1, -1],
      [1, -1],
    ].map(([a, b]) => at.clone().addScaledVector(u, a * half).addScaledVector(v, b * half));
    const line = new THREE.LineLoop(new THREE.BufferGeometry().setFromPoints(pts), material);
    line.renderOrder = 20;
    group.add(line);
  }
  return group;
}

function visibleBounds(structureMeshes: Map<string, THREE.Mesh[]>): THREE.Box3 | null {
  const box = new THREE.Box3();
  structureMeshes.forEach((meshes) => meshes.forEach((m) => m.visible && box.expandByObject(m)));
  return box.isEmpty() ? null : box;
}

/** Cutting planes applied to an object's surface. */
function materialPlanes(o: THREE.Object3D): THREE.Plane[] | null {
  const m = (o as THREE.Mesh).material;
  return (Array.isArray(m) ? m[0] : m)?.clippingPlanes ?? null;
}

/** Side as the model names it; structures without a side are unpaired. */
function sideOf(e: StructureIndexEntry, isAr: boolean): string {
  if (e.side === 'left') return isAr ? 'أيسر' : 'Left';
  if (e.side === 'right') return isAr ? 'أيمن' : 'Right';
  return isAr ? 'غير مزدوج' : 'Unpaired';
}

export default HighResAnatomy3DViewer;
