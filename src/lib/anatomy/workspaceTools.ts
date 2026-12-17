// Studio tools that change only the view, never the model files: hidden structures
// with undo/redo, clipping planes, angle measurement, the structure tree and saved
// workspaces.

import * as THREE from 'three';
import { ANATOMICAL_LAYERS, type AnatomicalLayerId, type AnatomyViewMode } from './anatomyCatalog';
import type { LayerStateMap } from './layerController';
import type { StructureIndexEntry } from './structureIndex';

// ---- Hidden structures, with history ----

export interface HiddenHistory {
  past: string[][];
  present: string[];
  future: string[][];
}

const HISTORY_LIMIT = 100;

export const emptyHiddenHistory = (): HiddenHistory => ({ past: [], present: [], future: [] });

function commit(h: HiddenHistory, next: string[]): HiddenHistory {
  if (next.length === h.present.length && next.every((id, i) => id === h.present[i])) return h;
  return { past: [...h.past, h.present].slice(-HISTORY_LIMIT), present: next, future: [] };
}

export function hideStructures(h: HiddenHistory, ids: string[]): HiddenHistory {
  const set = new Set(h.present);
  for (const id of ids) set.add(id);
  return commit(h, [...set].sort());
}

export function showStructures(h: HiddenHistory, ids: string[]): HiddenHistory {
  const drop = new Set(ids);
  return commit(h, h.present.filter((id) => !drop.has(id)));
}

/** Replaces the hidden set in one undoable step (restoring a workspace). */
export function setHiddenStructures(h: HiddenHistory, ids: string[]): HiddenHistory {
  return commit(h, [...new Set(ids)].sort());
}

export function restoreAllStructures(h: HiddenHistory): HiddenHistory {
  return commit(h, []);
}

export function undoHidden(h: HiddenHistory): HiddenHistory {
  if (!h.past.length) return h;
  return { past: h.past.slice(0, -1), present: h.past[h.past.length - 1], future: [h.present, ...h.future] };
}

export function redoHidden(h: HiddenHistory): HiddenHistory {
  if (!h.future.length) return h;
  return { past: [...h.past, h.present], present: h.future[0], future: h.future.slice(1) };
}

// ---- Clipping planes ----

export type ClipAxis = 'axial' | 'sagittal' | 'coronal';

export interface ClipPlaneSpec {
  id: string;
  axis: ClipAxis;
  /** Where the cut sits across the model along the plane's direction: 0 one end, 1 the other. */
  t: number;
  /** Keep the other side. */
  flip: boolean;
  /** Tilts in degrees about the two in-plane axes; non-zero makes an oblique plane. */
  tiltA: number;
  tiltB: number;
  enabled: boolean;
}

/** Direction the plane faces, before flipping; points towards what is cut away. */
const AXIS_DIR: Record<ClipAxis, [THREE.Vector3, THREE.Vector3, THREE.Vector3]> = {
  // [direction, first tilt axis, second tilt axis]
  axial: [new THREE.Vector3(0, 1, 0), new THREE.Vector3(1, 0, 0), new THREE.Vector3(0, 0, 1)],
  sagittal: [new THREE.Vector3(1, 0, 0), new THREE.Vector3(0, 0, 1), new THREE.Vector3(0, 1, 0)],
  coronal: [new THREE.Vector3(0, 0, 1), new THREE.Vector3(1, 0, 0), new THREE.Vector3(0, 1, 0)],
};

export const MAX_CLIP_PLANES = 6;

export function newClipPlane(axis: ClipAxis, id: string): ClipPlaneSpec {
  return { id, axis, t: 0.5, flip: false, tiltA: 0, tiltB: 0, enabled: true };
}

export function clipDirection(spec: Pick<ClipPlaneSpec, 'axis' | 'tiltA' | 'tiltB'>): THREE.Vector3 {
  const [dir, a, b] = AXIS_DIR[spec.axis];
  const q = new THREE.Quaternion()
    .setFromAxisAngle(a, THREE.MathUtils.degToRad(spec.tiltA))
    .multiply(new THREE.Quaternion().setFromAxisAngle(b, THREE.MathUtils.degToRad(spec.tiltB)));
  return dir.clone().applyQuaternion(q).normalize();
}

/** The clipping plane for a spec, across the given model bounds. three.js hides the negative side. */
export function clipPlaneFromSpec(spec: ClipPlaneSpec, bounds: THREE.Box3): THREE.Plane {
  const d = clipDirection(spec);
  let lo = Infinity;
  let hi = -Infinity;
  const { min, max } = bounds;
  for (const x of [min.x, max.x]) for (const y of [min.y, max.y]) for (const z of [min.z, max.z]) {
    const v = d.x * x + d.y * y + d.z * z;
    lo = Math.min(lo, v);
    hi = Math.max(hi, v);
  }
  const t = THREE.MathUtils.clamp(spec.t, 0, 1);
  const s = lo + t * (hi - lo);
  // Keep d·p <= s (or >= s when flipped).
  return spec.flip ? new THREE.Plane(d, -s) : new THREE.Plane(d.clone().negate(), s);
}

// ---- Angles ----

/** Angle at vertex b between rays b→a and b→c, in degrees (one decimal). Scale-free. */
export function angleDeg(a: THREE.Vector3, b: THREE.Vector3, c: THREE.Vector3): number | null {
  const u = a.clone().sub(b);
  const v = c.clone().sub(b);
  if (u.lengthSq() < 1e-12 || v.lengthSq() < 1e-12) return null;
  return Number(THREE.MathUtils.radToDeg(u.angleTo(v)).toFixed(1));
}

// ---- Structure tree ----

export interface TreeRow {
  /** English name shared by the left and right structures. */
  name: string;
  items: Array<{ id: string; side: StructureIndexEntry['side'] }>;
}

/**
 * The model's structures grouped by layer, left and right merged into one row.
 * Grouping only: the indexes carry no anatomical parent-child relations.
 */
export function structureTree(
  entries: StructureIndexEntry[],
  focus: Set<string> | null,
  filter = ''
): Map<AnatomicalLayerId, TreeRow[]> {
  const q = filter.trim().toLowerCase();
  const byLayer = new Map<AnatomicalLayerId, Map<string, TreeRow>>();
  for (const e of entries) {
    if (focus && !focus.has(e.id)) continue;
    if (q && !e.nameEn.toLowerCase().includes(q)) continue;
    let rows = byLayer.get(e.layer);
    if (!rows) byLayer.set(e.layer, (rows = new Map()));
    let row = rows.get(e.nameEn);
    if (!row) rows.set(e.nameEn, (row = { name: e.nameEn, items: [] }));
    row.items.push({ id: e.id, side: e.side });
  }
  const out = new Map<AnatomicalLayerId, TreeRow[]>();
  for (const l of ANATOMICAL_LAYERS) {
    const rows = byLayer.get(l.id);
    if (!rows) continue;
    const order = { right: 0, '': 1, left: 2 } as const;
    out.set(
      l.id,
      [...rows.values()]
        .map((r) => ({ ...r, items: r.items.sort((a, b) => order[a.side] - order[b.side]) }))
        .sort((a, b) => a.name.localeCompare(b.name))
    );
  }
  return out;
}

// ---- Saved workspaces ----

export interface WorkspaceState {
  regionId: string;
  bundleId: string;
  viewMode: AnatomyViewMode;
  camera: { position: [number, number, number]; target: [number, number, number] };
  layers: LayerStateMap;
  hidden: string[];
  isolated: string | null;
  selected: string | null;
  explode: number;
  clipOn: boolean;
  clips: ClipPlaneSpec[];
  pathwayId: string | null;
  labels: boolean;
}

export interface SavedWorkspace {
  id: string;
  name: string;
  savedAt: string;
  state: WorkspaceState;
}

export const WORKSPACES_KEY = 'logos.anatomy.workspaces.v1';
export const MAX_WORKSPACES = 30;

const isNum = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
const isVec3 = (v: unknown): v is [number, number, number] => Array.isArray(v) && v.length === 3 && v.every(isNum);
const isStrOrNull = (v: unknown): v is string | null => v === null || typeof v === 'string';
const VIEW_MODES: AnatomyViewMode[] = ['surface', 'dissection', 'xray_sim', 'ct_sim'];

function parseClip(raw: unknown): ClipPlaneSpec | null {
  const c = raw as Partial<ClipPlaneSpec> | null;
  if (!c || typeof c.id !== 'string' || !['axial', 'sagittal', 'coronal'].includes(c.axis as string)) return null;
  if (!isNum(c.t) || !isNum(c.tiltA) || !isNum(c.tiltB)) return null;
  return {
    id: c.id,
    axis: c.axis as ClipAxis,
    t: THREE.MathUtils.clamp(c.t, 0, 1),
    flip: Boolean(c.flip),
    tiltA: THREE.MathUtils.clamp(c.tiltA, -90, 90),
    tiltB: THREE.MathUtils.clamp(c.tiltB, -90, 90),
    enabled: c.enabled !== false,
  };
}

function parseLayers(raw: unknown): LayerStateMap | null {
  if (!raw || typeof raw !== 'object') return null;
  const out = {} as LayerStateMap;
  for (const l of ANATOMICAL_LAYERS) {
    const s = (raw as Record<string, { visible?: unknown; opacity?: unknown }>)[l.id];
    if (!s || typeof s.visible !== 'boolean' || !isNum(s.opacity)) return null;
    out[l.id] = { visible: s.visible, opacity: THREE.MathUtils.clamp(s.opacity, 0, 1) };
  }
  return out;
}

/** Reads stored workspaces, dropping anything malformed. */
export function parseWorkspaces(raw: unknown): SavedWorkspace[] {
  if (!Array.isArray(raw)) return [];
  const out: SavedWorkspace[] = [];
  for (const w of raw) {
    const s = w?.state;
    if (!w || typeof w.id !== 'string' || typeof w.name !== 'string' || typeof w.savedAt !== 'string' || !s) continue;
    if (typeof s.regionId !== 'string' || typeof s.bundleId !== 'string' || !VIEW_MODES.includes(s.viewMode)) continue;
    if (!isVec3(s.camera?.position) || !isVec3(s.camera?.target)) continue;
    const layers = parseLayers(s.layers);
    if (!layers || !Array.isArray(s.hidden) || !s.hidden.every((x: unknown) => typeof x === 'string')) continue;
    if (!isStrOrNull(s.isolated) || !isStrOrNull(s.selected) || !isStrOrNull(s.pathwayId) || !isNum(s.explode)) continue;
    const clips = Array.isArray(s.clips) ? s.clips.map(parseClip) : [];
    if (clips.some((c: ClipPlaneSpec | null) => !c)) continue;
    out.push({
      id: w.id,
      name: w.name.slice(0, 80),
      savedAt: w.savedAt,
      state: {
        regionId: s.regionId,
        bundleId: s.bundleId,
        viewMode: s.viewMode,
        camera: { position: s.camera.position, target: s.camera.target },
        layers,
        hidden: s.hidden,
        isolated: s.isolated,
        selected: s.selected,
        explode: THREE.MathUtils.clamp(s.explode, 0, 1),
        clipOn: Boolean(s.clipOn),
        clips: (clips as ClipPlaneSpec[]).slice(0, MAX_CLIP_PLANES),
        pathwayId: s.pathwayId,
        labels: Boolean(s.labels),
      },
    });
  }
  return out.slice(0, MAX_WORKSPACES);
}

export function loadWorkspaces(storage: Pick<Storage, 'getItem'> | undefined): SavedWorkspace[] {
  try {
    const raw = storage?.getItem(WORKSPACES_KEY);
    return raw ? parseWorkspaces(JSON.parse(raw)) : [];
  } catch {
    return [];
  }
}

/** Newest first; keeps at most MAX_WORKSPACES. Returns the stored list. */
export function storeWorkspaces(storage: Pick<Storage, 'setItem'> | undefined, list: SavedWorkspace[]): SavedWorkspace[] {
  const kept = list.slice(0, MAX_WORKSPACES);
  try {
    storage?.setItem(WORKSPACES_KEY, JSON.stringify(kept));
  } catch {
    // Full or blocked storage: the list stays for this session only.
  }
  return kept;
}
