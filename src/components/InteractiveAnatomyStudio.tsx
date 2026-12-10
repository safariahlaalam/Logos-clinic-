'use client';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import {
Camera,
RotateCcw,
Layers,
MapPin,
Trash2,
Eye,
EyeOff,
Sparkles,
CheckCircle2,
AlertCircle,
Box,
} from 'lucide-react';
import {
AnatomicalPinMark,
Anatomy3DModelType,
AnatomySnapshot,
DentalToothCondition,
DentalToothRecord,
SpecialtyId,
} from '@/types/logos';
import { getSpecialtyConfig } from '@/data/specialties';
import {
ANATOMY_MODEL_CATALOG,
AnatomicalMeshMetadata,
DENTAL_CONDITION_COLORS,
buildAnatomyModelGroup,
buildPinsGroup,
} from '@/components/specialty/Anatomy3DModelsBuilder';
export interface InteractiveAnatomyStudioProps {
specialtyId: SpecialtyId;
initialModelType?: Anatomy3DModelType;
pins?: AnatomicalPinMark[];
onChangePins?: (pins: AnatomicalPinMark[]) => void;
dentalChart?: DentalToothRecord[];
onChangeDentalChart?: (records: DentalToothRecord[]) => void;
snapshots?: AnatomySnapshot[];
onCaptureSnapshot?: (snapshot: AnatomySnapshot) => void;
onDeleteSnapshot?: (snapshotId: string) => void;
patientName?: string;
}
type PinSeverity = 'normal' | 'finding' | 'lesion' | 'target';
const SEVERITY_CONFIG: Record<
PinSeverity,
{ labelAr: string; labelEn: string; color: string }
> = {
normal: { labelAr: 'طبيعي', labelEn: 'Normal', color: '#10b981' },
finding: { labelAr: 'موجودة سريرية', labelEn: 'Finding', color: '#f59e0b' },
lesion: { labelAr: 'آفة / مرضي', labelEn: 'Lesion', color: '#ef4444' },
target: { labelAr: 'هدف إجراء', labelEn: 'Procedure Target', color: '#3b82f6' },
};
export function InteractiveAnatomyStudio({
specialtyId,
initialModelType,
pins = [],
onChangePins,
dentalChart = [],
onChangeDentalChart,
snapshots = [],
onCaptureSnapshot,
onDeleteSnapshot,
patientName,
}: InteractiveAnatomyStudioProps) {
const specialty = useMemo(() => getSpecialtyConfig(specialtyId), [specialtyId]);
const resolvedDefaultModel = useMemo<Anatomy3DModelType>(() => {
if (initialModelType && initialModelType !== 'none') return initialModelType;
if (specialty.anatomyModel && specialty.anatomyModel !== 'none') {
return specialty.anatomyModel;
}
return 'surgical_visceral';
}, [initialModelType, specialty]);
const [activeModel, setActiveModel] = useState<Anatomy3DModelType>(resolvedDefaultModel);
const [webglError, setWebglError] = useState<string | null>(null);
const [hoveredStructure, setHoveredStructure] = useState<AnatomicalMeshMetadata | null>(null);
const [selectedToothFdi, setSelectedToothFdi] = useState<string | null>(null);
// Pin creation state
const [pinSeverity, setPinSeverity] = useState<PinSeverity>('lesion');
const [pinNote, setPinNote] = useState('');
const [autoRotate, setAutoRotate] = useState(false);
const [captureFlash, setCaptureFlash] = useState(false);
// Layer visibility toggles
const [layers, setLayers] = useState<Record<string, boolean>>({
organs: true,
vascular: true,
nerves: true,
skeletal: true,
dental: true,
});
// Sync active model when specialty changes
useEffect(() => {
setActiveModel(resolvedDefaultModel);
setSelectedToothFdi(null);
}, [resolvedDefaultModel]);
// Three.js Refs
const mountRef = useRef<HTMLDivElement>(null);
const rendererRef = useRef<THREE.WebGLRenderer | null>(null);
const sceneRef = useRef<THREE.Scene | null>(null);
const cameraRef = useRef<THREE.PerspectiveCamera | null>(null);
const modelGroupRef = useRef<THREE.Group | null>(null);
const pinsGroupRef = useRef<THREE.Group | null>(null);
const interactiveMeshesRef = useRef<THREE.Mesh[]>([]);
const hoveredMeshRef = useRef<THREE.Mesh | null>(null);
// Spherical Orbit Camera State (Zero external control dependencies)
const sphericalRef = useRef<THREE.Spherical>(new THREE.Spherical(5.8, Math.PI / 2.1, 0));
const targetRef = useRef<THREE.Vector3>(new THREE.Vector3(0, 0, 0));
const dragStateRef = useRef<{
isDragging: boolean;
movedDistance: number;
button: number;
lastX: number;
lastY: number;
}>({
isDragging: false,
movedDistance: 0,
button: 0,
lastX: 0,
lastY: 0,
});
// Latest callbacks ref for click handler inside WebGL canvas
const latestPropsRef = useRef({
activeModel,
pins,
onChangePins,
pinSeverity,
pinNote,
setSelectedToothFdi,
setPinNote,
});
latestPropsRef.current = {
activeModel,
pins,
onChangePins,
pinSeverity,
pinNote,
setSelectedToothFdi,
setPinNote,
};
const applyCameraTransform = useCallback(() => {
const cam = cameraRef.current;
if (!cam) return;
const offset = new THREE.Vector3().setFromSpherical(sphericalRef.current);
cam.position.copy(targetRef.current).add(offset);
cam.lookAt(targetRef.current);
}, []);
const setCameraPreset = useCallback(
(preset: 'anterior' | 'posterior' | 'left' | 'right' | 'superior') => {
const radius = 5.6;
targetRef.current.set(0, 0, 0);
if (preset === 'anterior') sphericalRef.current.set(radius, Math.PI / 2.05, 0);
if (preset === 'posterior') sphericalRef.current.set(radius, Math.PI / 2.05, Math.PI);
if (preset === 'left') sphericalRef.current.set(radius, Math.PI / 2.05, Math.PI / 2);
if (preset === 'right') sphericalRef.current.set(radius, Math.PI / 2.05, -Math.PI / 2);
if (preset === 'superior') sphericalRef.current.set(radius, 0.35, 0);
applyCameraTransform();
},
[applyCameraTransform]
);
// Initialize Three.js WebGL Scene
useEffect(() => {
const container = mountRef.current;
if (!container || typeof window === 'undefined') return;
let renderer: THREE.WebGLRenderer;
try {
renderer = new THREE.WebGLRenderer({
antialias: true,
alpha: true,
preserveDrawingBuffer: true,
});
} catch {
setWebglError('متصفحك الحالي لا يدعم العرض ثلاثي الأبعاد (WebGL).');
return;
}
const width = container.clientWidth || 640;
const height = container.clientHeight || 420;
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
renderer.setSize(width, height);
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.12;
container.innerHTML = '';
container.appendChild(renderer.domElement);
rendererRef.current = renderer;
const scene = new THREE.Scene();
sceneRef.current = scene;
const camera = new THREE.PerspectiveCamera(42, width / height, 0.1, 100);
cameraRef.current = camera;
applyCameraTransform();
// Studio Clinical Three-Point Lighting
const ambient = new THREE.AmbientLight(0xffffff, 0.85);
scene.add(ambient);
const keyLight = new THREE.DirectionalLight(0xffffff, 1.35);
keyLight.position.set(4, 6, 6);
scene.add(keyLight);
const fillLight = new THREE.DirectionalLight(0x99f6e4, 0.65);
fillLight.position.set(-5, 2, 4);
scene.add(fillLight);
const rimLight = new THREE.DirectionalLight(0xe0e7ff, 0.55);
rimLight.position.set(0, -4, -5);
scene.add(rimLight);
// Raycaster for hover & click
const raycaster = new THREE.Raycaster();
const pointer = new THREE.Vector2();
const updatePointerFromEvent = (clientX: number, clientY: number) => {
const rect = renderer.domElement.getBoundingClientRect();
pointer.x = ((clientX - rect.left) / rect.width) * 2 - 1;
pointer.y = -((clientY - rect.top) / rect.height) * 2 + 1;
};
const handlePointerDown = (e: PointerEvent) => {
dragStateRef.current = {
isDragging: true,
movedDistance: 0,
button: e.button,
lastX: e.clientX,
lastY: e.clientY,
};
};
const handlePointerMove = (e: PointerEvent) => {
if (dragStateRef.current.isDragging) {
const dx = e.clientX - dragStateRef.current.lastX;
const dy = e.clientY - dragStateRef.current.lastY;
dragStateRef.current.movedDistance += Math.hypot(dx, dy);
dragStateRef.current.lastX = e.clientX;
dragStateRef.current.lastY = e.clientY;
if (e.shiftKey || dragStateRef.current.button === 2) {
targetRef.current.x -= dx * 0.006;
targetRef.current.y += dy * 0.006;
} else {
sphericalRef.current.theta -= dx * 0.0085;
sphericalRef.current.phi = Math.max(
0.18,
Math.min(Math.PI - 0.18, sphericalRef.current.phi - dy * 0.0085)
);
}
applyCameraTransform();
return;
}
// Hover Highlight
updatePointerFromEvent(e.clientX, e.clientY);
raycaster.setFromCamera(pointer, camera);
const hits = raycaster.intersectObjects(interactiveMeshesRef.current, false);
const visibleHit = hits.find((h) => h.object.visible);
if (hoveredMeshRef.current && hoveredMeshRef.current !== visibleHit?.object) {
const prevMat = hoveredMeshRef.current.material as THREE.MeshPhysicalMaterial;
prevMat.emissive?.setHex(hoveredMeshRef.current.userData.originalEmissive ?? 0x000000);
prevMat.emissiveIntensity =
hoveredMeshRef.current.userData.originalEmissiveIntensity ?? 0;
hoveredMeshRef.current = null;
}
if (visibleHit && visibleHit.object instanceof THREE.Mesh) {
const mesh = visibleHit.object;
hoveredMeshRef.current = mesh;
const mat = mesh.material as THREE.MeshPhysicalMaterial;
mat.emissive?.setHex(0x14b8a6);
mat.emissiveIntensity = 0.35;
renderer.domElement.style.cursor = 'crosshair';
setHoveredStructure(mesh.userData as AnatomicalMeshMetadata);
} else {
renderer.domElement.style.cursor = 'grab';
setHoveredStructure(null);
}
};
const handlePointerUp = (e: PointerEvent) => {
const wasClick = dragStateRef.current.movedDistance < 6;
dragStateRef.current.isDragging = false;
if (!wasClick) return;
updatePointerFromEvent(e.clientX, e.clientY);
raycaster.setFromCamera(pointer, camera);
const hits = raycaster.intersectObjects(interactiveMeshesRef.current, false);
const hit = hits.find((h) => h.object.visible);
if (!hit || !(hit.object instanceof THREE.Mesh)) return;
const meta = hit.object.userData as AnatomicalMeshMetadata;
const state = latestPropsRef.current;
if (meta.fdiNumber) {
state.setSelectedToothFdi(meta.fdiNumber);
}
if (state.onChangePins) {
const sev = SEVERITY_CONFIG[state.pinSeverity];
const newPin: AnatomicalPinMark = {
id: `pin-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
modelType: state.activeModel,
structureId: meta.structureId,
structureNameAr: meta.structureNameAr,
structureNameEn: meta.structureNameEn,
category: meta.category,
coordinates3D: [
Number(hit.point.x.toFixed(3)),
Number(hit.point.y.toFixed(3)),
Number(hit.point.z.toFixed(3)),
],
severity: state.pinSeverity,
note: state.pinNote.trim() || undefined,
color: sev.color,
createdAt: new Date().toISOString(),
};
state.onChangePins([...state.pins, newPin]);
state.setPinNote('');
}
};
const handleWheel = (e: WheelEvent) => {
e.preventDefault();
sphericalRef.current.radius = Math.max(
2.6,
Math.min(11.5, sphericalRef.current.radius + e.deltaY * 0.004)
);
applyCameraTransform();
};
const handleContextMenu = (e: MouseEvent) => e.preventDefault();
const dom = renderer.domElement;
dom.addEventListener('pointerdown', handlePointerDown);
dom.addEventListener('pointermove', handlePointerMove);
window.addEventListener('pointerup', handlePointerUp);
dom.addEventListener('wheel', handleWheel, { passive: false });
dom.addEventListener('contextmenu', handleContextMenu);
const handleResize = () => {
if (!container) return;
const w = container.clientWidth || 640;
const h = container.clientHeight || 420;
camera.aspect = w / h;
camera.updateProjectionMatrix();
renderer.setSize(w, h);
};
window.addEventListener('resize', handleResize);
let frameId = 0;
const animate = () => {
frameId = requestAnimationFrame(animate);
renderer.render(scene, camera);
};
animate();
return () => {
cancelAnimationFrame(frameId);
dom.removeEventListener('pointerdown', handlePointerDown);
dom.removeEventListener('pointermove', handlePointerMove);
window.removeEventListener('pointerup', handlePointerUp);
dom.removeEventListener('wheel', handleWheel);
dom.removeEventListener('contextmenu', handleContextMenu);
window.removeEventListener('resize', handleResize);
renderer.dispose();
};
}, [applyCameraTransform]);
// Auto-rotation effect
useEffect(() => {
if (!autoRotate) return;
const interval = setInterval(() => {
if (!dragStateRef.current.isDragging) {
sphericalRef.current.theta += 0.015;
applyCameraTransform();
}
}, 30);
return () => clearInterval(interval);
}, [autoRotate, applyCameraTransform]);
// Rebuild 3D Model when activeModel or dentalChart changes
useEffect(() => {
const scene = sceneRef.current;
if (!scene) return;
if (modelGroupRef.current) {
scene.remove(modelGroupRef.current);
}
const { group, interactiveMeshes } = buildAnatomyModelGroup(
activeModel,
dentalChart
);
interactiveMeshesRef.current = interactiveMeshes;
modelGroupRef.current = group;
scene.add(group);
// Apply current layer visibility
interactiveMeshes.forEach((mesh) => {
const layer = (mesh.userData as AnatomicalMeshMetadata).layer;
if (layer && layers[layer] !== undefined) {
mesh.visible = layers[layer];
}
});
}, [activeModel, dentalChart, layers]);
// Rebuild 3D Pins when pins or activeModel changes
useEffect(() => {
const scene = sceneRef.current;
if (!scene) return;
if (pinsGroupRef.current) {
scene.remove(pinsGroupRef.current);
}
const modelPins = pins.filter((p) => p.modelType === activeModel);
const pinsGroup = buildPinsGroup(modelPins);
pinsGroupRef.current = pinsGroup;
scene.add(pinsGroup);
}, [pins, activeModel]);
const handleToggleLayer = (layerKey: string) => {
setLayers((prev) => ({ ...prev, [layerKey]: !prev[layerKey] }));
};
const handleSetToothCondition = (fdi: string, condition: DentalToothCondition) => {
if (!onChangeDentalChart) return;
const existing = dentalChart.filter((r) => r.fdiNumber !== fdi);
if (condition === 'healthy') {
onChangeDentalChart(existing);
} else {
onChangeDentalChart([
...existing,
{
fdiNumber: fdi,
condition,
updatedAt: new Date().toISOString(),
},
]);
}
};
const handleCaptureSnapshot = () => {
const renderer = rendererRef.current;
const scene = sceneRef.current;
const camera = cameraRef.current;
if (!renderer || !scene || !camera || !onCaptureSnapshot) return;
renderer.render(scene, camera);
const dataUrl = renderer.domElement.toDataURL('image/png');
const descriptor = ANATOMY_MODEL_CATALOG.find((m) => m.type === activeModel);
const modelPins = pins.filter((p) => p.modelType === activeModel);
onCaptureSnapshot({
id: `snap-${Date.now()}`,
modelType: activeModel,
imageDataUrl: dataUrl,
pins: modelPins,
layerVisibility: { ...layers },
caption: `${descriptor?.titleAr || activeModel}${ patientName ? ` — ${patientName}` : '' } (${modelPins.length} علامات)`,
createdAt: new Date().toISOString(),
});
setCaptureFlash(true);
setTimeout(() => setCaptureFlash(false), 600);
};
const currentDescriptor = useMemo(
() =>
ANATOMY_MODEL_CATALOG.find((m) => m.type === activeModel) ||
ANATOMY_MODEL_CATALOG[0],
[activeModel]
);
const activeModelPins = useMemo(
() => pins.filter((p) => p.modelType === activeModel),
[pins, activeModel]
);
return (
<div className="space-y-4">
{/* Top Header & Model Switcher */}
<div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-clinic-border bg-clinic-card p-4 shadow-clinical">
<div className="flex items-center gap-3">
<div className="flex h-10 w-10 items-center justify-center rounded-xl bg-teal-600/15 text-teal-600 dark:text-teal-300">
<Box className="h-5 w-5" />
</div>
<div>
<h3 className="text-sm font-extrabold text-clinic-ink">
استوديو التشريح ثلاثي الأبعاد التفاعلي (3D Anatomy Studio)
</h3>
<p className="text-xs text-clinic-secondary">
{currentDescriptor.subtitleAr}
</p>
</div>
</div>
{/* Specialty / Organ Model Selector */}
<div className="flex flex-wrap items-center gap-2">
<select
value={activeModel}
onChange={(e) => setActiveModel(e.target.value as Anatomy3DModelType)}
className="logos-input min-w-[230px]"
aria-label="اختيار المجسم التشريحي"
>
{ANATOMY_MODEL_CATALOG.map((item) => (
<option key={item.type} value={item.type}>
{item.titleAr}
</option>
))}
</select>
{onCaptureSnapshot && (
<button
type="button"
onClick={handleCaptureSnapshot}
className="inline-flex items-center gap-1.5 rounded-xl bg-teal-600 px-3.5 py-2 text-xs font-bold text-white shadow-sm transition hover:bg-teal-700"
>
<Camera className="h-4 w-4" />
<span>التقاط وإرفاق بالتقرير</span>
</button>
)}
</div>
</div>
{/* Main 3D Viewport + Side Clinical Controls */}
<div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
{/* 3D Canvas Container */}
<div className="relative overflow-hidden rounded-2xl border border-clinic-border bg-gradient-to-b from-slate-900 via-slate-950 to-slate-900 shadow-clinical lg:col-span-8">
{captureFlash && (
<div className="pointer-events-none absolute inset-0 z-30 bg-white/40 transition-opacity" />
)}
{/* Top Floating Camera & Layer Controls */}
<div className="absolute inset-x-3 top-3 z-20 flex flex-wrap items-center justify-between gap-2">
<div className="flex flex-wrap items-center gap-1 rounded-xl border border-white/15 bg-slate-900/80 p-1 backdrop-blur-md">
{[
{ id: 'anterior', label: 'أمامي' },
{ id: 'posterior', label: 'خلفي' },
{ id: 'right', label: 'يمين' },
{ id: 'left', label: 'يسار' },
{ id: 'superior', label: 'علوي' },
].map((v) => (
<button
key={v.id}
type="button"
onClick={() =>
setCameraPreset(
v.id as 'anterior' | 'posterior' | 'left' | 'right' | 'superior'
)
}
className="rounded-lg px-2.5 py-1 text-[11px] font-semibold text-slate-200 transition hover:bg-white/15"
>
{v.label}
</button>
))}
<button
type="button"
onClick={() => setAutoRotate((prev) => !prev)}
className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-[11px] font-semibold transition ${ autoRotate ? 'bg-teal-500 text-white' : 'text-slate-200 hover:bg-white/15' }`}
>
<RotateCcw className="h-3 w-3" />
<span>تدوير</span>
</button>
</div>
{/* Layer Visibility Pills */}
<div className="flex flex-wrap items-center gap-1 rounded-xl border border-white/15 bg-slate-900/80 p-1 backdrop-blur-md">
<Layers className="mx-1.5 h-3.5 w-3.5 text-teal-400" />
{[
{ key: 'organs', label: 'الأعضاء' },
{ key: 'vascular', label: 'الأوعية' },
{ key: 'nerves', label: 'الأعصاب' },
].map((lyr) => (
<button
key={lyr.key}
type="button"
onClick={() => handleToggleLayer(lyr.key)}
className={`inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-semibold transition ${ layers[lyr.key] ? 'bg-teal-600/30 text-teal-200' : 'text-slate-400 hover:text-white' }`}
>
{layers[lyr.key] ? (
<Eye className="h-3 w-3" />
) : (
<EyeOff className="h-3 w-3" />
)}
<span>{lyr.label}</span>
</button>
))}
</div>
</div>
{/* Live Hover Anatomical Structure Banner */}
<div className="pointer-events-none absolute inset-x-3 bottom-3 z-20 flex flex-wrap items-center justify-between gap-2">
<div className="rounded-xl border border-white/15 bg-slate-900/85 px-3.5 py-2 text-xs text-white backdrop-blur-md">
{hoveredStructure ? (
<div className="flex items-center gap-2">
<Sparkles className="h-3.5 w-3.5 text-teal-400" />
<span className="font-bold text-teal-300">
{hoveredStructure.structureNameAr}
</span>
<span className="text-[var(--clinic-muted)]">•</span>
<span className="text-[11px] text-slate-300">
{hoveredStructure.structureNameEn}
</span>
</div>
) : (
<span className="text-[11px] text-slate-300">
انقر على أي عضو لتثبيت علامة تشخيصية • اسحب للتدوير • عجلة الفأرة للتقريب
</span>
)}
</div>
</div>
{/* WebGL Mount Canvas */}
{webglError ? (
<div className="flex h-[430px] flex-col items-center justify-center gap-2 p-6 text-center text-slate-300">
<AlertCircle className="h-8 w-8 text-amber-400" />
<p className="text-sm font-bold">{webglError}</p>
</div>
) : (
<div
ref={mountRef}
className="h-[430px] w-full select-none touch-none"
/>
)}
</div>
{/* Right Panel: Pin Severity, Dental FDI Condition & Saved Pins */}
<div className="space-y-4 lg:col-span-4">
{/* Active Pin Tool Config */}
<div className="rounded-2xl border border-clinic-border bg-clinic-card p-4 shadow-clinical">
<div className="mb-2.5 flex items-center gap-2 text-xs font-extrabold text-clinic-ink">
<MapPin className="h-4 w-4 text-teal-600" />
<span>إعدادات تثبيت العلامة عند النقر</span>
</div>
<div className="grid grid-cols-2 gap-1.5">
{(Object.keys(SEVERITY_CONFIG) as PinSeverity[]).map((sevKey) => {
const cfg = SEVERITY_CONFIG[sevKey];
const active = pinSeverity === sevKey;
return (
<button
key={sevKey}
type="button"
onClick={() => setPinSeverity(sevKey)}
className={`flex items-center gap-2 rounded-xl border px-2.5 py-2 text-right text-[11px] font-bold transition ${ active ? 'border-teal-600 bg-teal-600/10 text-clinic-ink' : 'border-clinic-border bg-clinic-subtle/60 text-clinic-secondary hover:text-clinic-ink' }`}
>
<span
className="h-2.5 w-2.5 shrink-0 rounded-full"
style={{ backgroundColor: cfg.color }}
/>
<span className="truncate">{cfg.labelAr}</span>
</button>
);
})}
</div>
<div className="mt-2.5">
<input
type="text"
value={pinNote}
onChange={(e) => setPinNote(e.target.value)}
placeholder="ملاحظة ترفق تلقائياً مع العلامة التالية..."
className="logos-input w-full"
/>
</div>
</div>
{/* Interactive Dental FDI Tooth Condition Card (When Dental Model Active) */}
{activeModel === 'dental_jaw' && (
<div className="rounded-2xl border border-clinic-border bg-clinic-card p-4 shadow-clinical">
<div className="mb-2 flex items-center justify-between">
<span className="text-xs font-extrabold text-clinic-ink">
مخطط الأسنان التفاعلي (FDI)
</span>
{selectedToothFdi && (
<span className="rounded-lg bg-sky-500/15 px-2 py-0.5 font-mono text-xs font-bold text-sky-700 dark:text-sky-300">
السن #{selectedToothFdi}
</span>
)}
</div>
{selectedToothFdi ? (
<div className="grid grid-cols-3 gap-1.5">
{(Object.keys(DENTAL_CONDITION_COLORS) as DentalToothCondition[]).map(
(condKey) => {
const info = DENTAL_CONDITION_COLORS[condKey];
if (!info) return null;
const currentRec = dentalChart.find(
(r) => r.fdiNumber === selectedToothFdi
);
const isCurrent =
(currentRec?.condition || 'healthy') === condKey;
return (
<button
key={condKey}
type="button"
onClick={() =>
handleSetToothCondition(selectedToothFdi, condKey)
}
className={`flex items-center gap-1.5 rounded-lg border px-2 py-1.5 text-[11px] font-semibold transition ${ isCurrent ? 'border-sky-600 bg-sky-500/15 text-clinic-ink' : 'border-clinic-border bg-clinic-subtle/60 text-clinic-secondary' }`}
>
<span
className="h-2.5 w-2.5 shrink-0 rounded-full border border-black/20"
style={{ backgroundColor: info.hex }}
/>
<span className="truncate">{info.labelAr}</span>
</button>
);
}
)}
</div>
) : (
<p className="text-[11px] text-clinic-secondary">
انقر على أي سن في المجسم ثلاثي الأبعاد لتحديد حالته (تسوس، حشوة، عصب، تاج، زراعة، قلع).
</p>
)}
</div>
)}
{/* Recorded Anatomical Pins List */}
<div className="rounded-2xl border border-clinic-border bg-clinic-card p-4 shadow-clinical">
<div className="mb-2.5 flex items-center justify-between">
<span className="text-xs font-extrabold text-clinic-ink">
العلامات السريرية المثبّتة ({activeModelPins.length})
</span>
{activeModelPins.length > 0 && onChangePins && (
<button
type="button"
onClick={() =>
onChangePins(pins.filter((p) => p.modelType !== activeModel))
}
className="text-[11px] font-semibold text-rose-600 hover:underline"
>
مسح الكل
</button>
)}
</div>
{activeModelPins.length === 0 ? (
<div className="rounded-xl border border-dashed border-clinic-border p-4 text-center text-[11px] text-clinic-muted">
لم يتم تثبيت أي علامات على هذا المجسم بعد.
</div>
) : (
<div className="max-h-56 space-y-2 overflow-y-auto">
{activeModelPins.map((pin) => (
<div
key={pin.id}
className="flex items-start justify-between gap-2 rounded-xl border border-clinic-border bg-clinic-subtle/60 p-2.5 text-xs"
>
<div className="min-w-0 flex-1">
<div className="flex items-center gap-1.5">
<span
className="h-2.5 w-2.5 shrink-0 rounded-full"
style={{ backgroundColor: pin.color }}
/>
<span className="truncate font-bold text-clinic-ink">
{pin.structureNameAr}
</span>
</div>
{pin.note && (
<p className="mt-1 text-[11px] text-clinic-secondary">
{pin.note}
</p>
)}
</div>
{onChangePins && (
<button
type="button"
onClick={() =>
onChangePins(pins.filter((p) => p.id !== pin.id))
}
className="rounded-lg p-1 text-clinic-muted transition hover:bg-rose-500/10 hover:text-rose-600"
title="حذف العلامة"
>
<Trash2 className="h-3.5 w-3.5" />
</button>
)}
</div>
))}
</div>
)}
</div>
</div>
</div>
{/* Captured 3D Snapshots Strip */}
{snapshots.length > 0 && (
<div className="rounded-2xl border border-clinic-border bg-clinic-card p-4 shadow-clinical">
<div className="mb-3 flex items-center gap-2 text-xs font-extrabold text-clinic-ink">
<CheckCircle2 className="h-4 w-4 text-emerald-600" />
<span>اللقطات التشريحية المرفقة بالزيارة ({snapshots.length})</span>
</div>
<div className="grid grid-cols-1 gap-3 sm:grid-cols-2 md:grid-cols-3">
{snapshots.map((snap) => (
<div
key={snap.id}
className="overflow-hidden rounded-xl border border-clinic-border bg-clinic-subtle/50"
>
<img
src={snap.imageDataUrl}
alt={snap.caption || '3D Anatomy Snapshot'}
className="h-36 w-full bg-slate-950 object-contain"
/>
<div className="flex items-center justify-between gap-2 p-2.5 text-[11px]">
<span className="truncate font-semibold text-clinic-ink">
{snap.caption}
</span>
{onDeleteSnapshot && (
<button
type="button"
onClick={() => onDeleteSnapshot(snap.id)}
className="rounded p-1 text-rose-600 hover:bg-rose-500/10"
>
<Trash2 className="h-3.5 w-3.5" />
</button>
)}
</div>
</div>
))}
</div>
</div>
)}
</div>
);
}
export default InteractiveAnatomyStudio;
