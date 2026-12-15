// Tools the anatomy studio assistant may call. They read no clinic or patient data:
// they look up the generic 3D atlas (Z-Anatomy structure index, regions, pathways,
// the procedure library) and return a view action that the studio on the user's
// screen applies. A view action changes only what is shown, never a record.

import zanatomyIndex from '../../../public/models/anatomy/zanatomy-index.json';
import { ANATOMICAL_LAYERS, type AnatomicalLayerId } from '@/lib/anatomy/anatomyCatalog';
import { ANATOMY_REGIONS, ZANATOMY_BUNDLE_ID, regionMembers, resolvePathways, type AnatomyRegionId } from '@/lib/anatomy/regions';
import { parseStructureIndex, type StructureIndexEntry } from '@/lib/anatomy/structureIndex';
import { CORONARY_VESSELS } from '@/lib/anatomy/coronary';
import type { ViewPreset } from '@/lib/anatomy/cameraRig';
import { PROCEDURES, PROCEDURES_BY_ID } from '@/lib/studio/procedures';
import type { ToolDef, ToolSource } from '@/lib/ai/tools';

export type StudioAction =
  | { type: 'region'; region: AnatomyRegionId }
  | { type: 'structure'; mode: 'focus' | 'isolate' | 'hide'; region: AnatomyRegionId; bundleId: string; id: string; name: string; side: string }
  | { type: 'layer'; layer: AnatomicalLayerId; visible: boolean }
  | { type: 'pathway'; pathway: string; region: AnatomyRegionId }
  | { type: 'procedure'; procedure: string }
  | { type: 'view'; view: ViewPreset }
  | { type: 'heart'; beat?: boolean; bpm?: number; block?: string | null }
  | { type: 'reset' };

const ATLAS: ToolSource = { id: 'atlas-zanatomy', ar: 'أطلس Z-Anatomy ثلاثي الأبعاد (تشريح عام)', en: 'Z-Anatomy 3D atlas (generic anatomy)' };
const LIBRARY: ToolSource = { id: 'procedure-library', ar: 'مكتبة الإجراءات في الاستوديو (مسودة)', en: 'Studio procedure library (draft)' };

const str = (v: unknown, max = 120) => (typeof v === 'string' ? v.trim().slice(0, max) : '');
const key = (s: string) => s.toLowerCase().replace(/[\s_-]+/g, ' ').trim();

let atlas: {
  entries: StructureIndexEntry[];
  regionOf: Map<string, AnatomyRegionId>;
  /** Body regions, smallest first. */
  regions: Array<{ id: AnatomyRegionId; focus: Set<string> }>;
} | null = null;

/** The atlas index and, for each structure, the smallest body region that shows it. */
function loadAtlas() {
  if (atlas) return atlas;
  const entries = parseStructureIndex(zanatomyIndex);
  const regions = ANATOMY_REGIONS.filter((r) => !r.group && r.rules && r.bundleId === ZANATOMY_BUNDLE_ID)
    .map((r) => ({ id: r.id, focus: regionMembers(r, entries).focus! }))
    .sort((a, b) => a.focus.size - b.focus.size);
  const regionOf = new Map<string, AnatomyRegionId>();
  for (const e of entries) regionOf.set(e.id, regions.find((r) => r.focus.has(e.id))?.id ?? 'whole_body');
  atlas = { entries, regionOf, regions };
  return atlas;
}

const BODY_REGIONS = ANATOMY_REGIONS.filter((r) => !r.group);
const ORGAN_REGIONS = ANATOMY_REGIONS.filter((r) => r.group === 'organ');
const VIEWS: ViewPreset[] = ['anterior', 'posterior', 'left', 'right', 'superior'];
const ARTERIES = CORONARY_VESSELS.filter((v) => v.kind === 'artery');

function pathwayList() {
  return resolvePathways(loadAtlas().entries);
}

export const STUDIO_TOOLS: Record<string, ToolDef> = {
  studio_find_structure: {
    name: 'studio_find_structure',
    kind: 'read',
    description:
      'Searches the 3D atlas by English anatomical name (args: {"query": "femoral nerve"}). Returns up to 12 structures that exist in the model with their side, layer and region. Translate Arabic names to English Terminologia names before searching.',
    run(_ctx, args) {
      const q = key(str(args.query, 80));
      if (q.length < 3) return { ok: false, error: 'Give at least 3 letters of an English anatomical name.' };
      const words = q.split(' ');
      const { entries, regionOf } = loadAtlas();
      const hits = entries
        .filter((e) => {
          const n = key(e.nameEn);
          return words.every((w) => n.includes(w));
        })
        .sort((a, b) => a.nameEn.length - b.nameEn.length)
        .slice(0, 12)
        .map((e) => ({ name: e.nameEn, side: e.side || 'unpaired', layer: e.layer, region: regionOf.get(e.id) }));
      return { ok: true, data: { query: q, matches: hits, note: hits.length ? undefined : 'No structure with that name in this model.' }, sources: [ATLAS] };
    },
  },
  studio_show_structure: {
    name: 'studio_show_structure',
    kind: 'view',
    description:
      'Shows one structure of the atlas in the 3D studio (args: {"name": "<exact English name from studio_find_structure>", "side": "left" | "right" (for paired structures), "mode": "focus" | "isolate" | "hide"}). focus selects and frames it, isolate shows only it, hide removes it from the view (undoable).',
    run(_ctx, args) {
      const name = key(str(args.name));
      const side = str(args.side, 10).toLowerCase();
      const mode = (['focus', 'isolate', 'hide'] as const).find((m) => m === str(args.mode, 10)) ?? 'focus';
      const { entries, regionOf } = loadAtlas();
      const same = entries.filter((e) => key(e.nameEn) === name);
      if (!same.length) return { ok: false, error: 'That structure is not in the model. Call studio_find_structure first and use a name it returns.' };
      const sides = [...new Set(same.map((e) => e.side))];
      const pick = same.find((e) => e.side === side) ?? (sides.length === 1 ? same[0] : undefined);
      if (!pick) return { ok: false, error: `This structure is paired: give "side": ${sides.filter(Boolean).map((s) => `"${s}"`).join(' or ')}.` };
      const region = regionOf.get(pick.id) ?? 'whole_body';
      return {
        ok: true,
        data: { shown: pick.nameEn, side: pick.side || 'unpaired', layer: pick.layer, region, mode },
        sources: [ATLAS],
        view: { type: 'structure', mode, region, bundleId: ZANATOMY_BUNDLE_ID, id: pick.id, name: pick.nameEn, side: pick.side },
      };
    },
  },
  studio_show_region: {
    name: 'studio_show_region',
    kind: 'view',
    description: `Opens a body region or a detailed organ model (args: {"region": "<id>"}). Body regions: ${BODY_REGIONS.map((r) => `${r.id} (${r.nameEn})`).join(', ')}. Organ models: ${ORGAN_REGIONS.map((r) => `${r.id} (${r.nameEn})`).join(', ')}.`,
    run(_ctx, args) {
      const id = str(args.region, 60);
      const region = ANATOMY_REGIONS.find((r) => r.id === id);
      if (!region) return { ok: false, error: 'Unknown region id. Use one of the ids in the tool description.' };
      return { ok: true, data: { region: region.id, name: region.nameEn }, sources: [ATLAS], view: { type: 'region', region: region.id } };
    },
  },
  studio_show_layer: {
    name: 'studio_show_layer',
    kind: 'view',
    description: `Shows or hides a tissue layer (args: {"layer": "<id>", "visible": true | false}). Layers: ${ANATOMICAL_LAYERS.map((l) => `${l.id} (${l.nameEn})`).join(', ')}.`,
    run(_ctx, args) {
      const layer = ANATOMICAL_LAYERS.find((l) => l.id === str(args.layer, 40));
      if (!layer) return { ok: false, error: 'Unknown layer id.' };
      const visible = args.visible !== false;
      return { ok: true, data: { layer: layer.id, name: layer.nameEn, visible }, sources: [ATLAS], view: { type: 'layer', layer: layer.id, visible } };
    },
  },
  studio_trace_pathway: {
    name: 'studio_trace_pathway',
    kind: 'view',
    description: `Traces a nerve or vessel pathway through the model (args: {"pathway": "<id>"}). Pathways: ${'{{PATHWAYS}}'}.`,
    run(_ctx, args) {
      const id = str(args.pathway, 60);
      const p = pathwayList().find((x) => x.id === id);
      if (!p) return { ok: false, error: 'Unknown pathway id.' };
      // The smallest body region that holds the whole pathway.
      const region = loadAtlas().regions.find((r) => p.orderedNodeIds.every((id) => r.focus.has(id)))?.id ?? 'whole_body';
      return {
        ok: true,
        data: { pathway: p.id, name: p.nameEn, structures: p.orderedNodeIds.length, region },
        sources: [ATLAS],
        view: { type: 'pathway', pathway: p.id, region },
      };
    },
  },
  studio_open_procedure: {
    name: 'studio_open_procedure',
    kind: 'view',
    description: `Opens a procedure from the studio library and shows its anatomy (args: {"procedure": "<id>"}). Procedures: ${PROCEDURES.map((p) => `${p.id} (${p.name.en})`).join(', ')}. The library content is a draft not yet reviewed by a clinician; say so.`,
    run(_ctx, args) {
      const p = PROCEDURES_BY_ID.get(str(args.procedure, 80));
      if (!p) return { ok: false, error: 'Unknown procedure id.' };
      return {
        ok: true,
        data: { procedure: p.id, name: p.name.en, review: p.review.status, stages: p.stages.length },
        sources: [LIBRARY],
        view: { type: 'procedure', procedure: p.id },
      };
    },
  },
  studio_set_view: {
    name: 'studio_set_view',
    kind: 'view',
    description: `Turns the camera to a standard view (args: {"view": ${VIEWS.map((v) => `"${v}"`).join(' | ')}}).`,
    run(_ctx, args) {
      const view = VIEWS.find((v) => v === str(args.view, 20));
      if (!view) return { ok: false, error: `Use one of: ${VIEWS.join(', ')}.` };
      return { ok: true, data: { view }, sources: [], view: { type: 'view', view } };
    },
  },
  studio_heart: {
    name: 'studio_heart',
    kind: 'view',
    description: `Controls the illustrative heartbeat and coronary teaching view; opens the heart region (args: {"beat": true | false, "bpm": 40-150, "block": ${ARTERIES.map((a) => `"${a.abbr}"`).join(' | ')} | "none"}). Blocking shows the artery and its branches without flow and the usual territory on the AHA 17-segment map. Educational only, not a patient's heart.`,
    run(_ctx, args) {
      const action: Extract<StudioAction, { type: 'heart' }> = { type: 'heart' };
      if (typeof args.beat === 'boolean') action.beat = args.beat;
      if (args.bpm !== undefined) {
        const bpm = Number(args.bpm);
        if (!Number.isFinite(bpm) || bpm < 40 || bpm > 150) return { ok: false, error: 'bpm must be between 40 and 150.' };
        action.bpm = Math.round(bpm);
      }
      if (args.block !== undefined) {
        const b = str(args.block, 10);
        if (b.toLowerCase() === 'none') action.block = null;
        else {
          const artery = ARTERIES.find((a) => a.abbr.toLowerCase() === b.toLowerCase());
          if (!artery) return { ok: false, error: `Block one of: ${ARTERIES.map((a) => a.abbr).join(', ')}, or "none".` };
          action.block = artery.name;
        }
      }
      return { ok: true, data: { heart: { beat: action.beat, bpm: action.bpm, blocked: action.block } }, sources: [ATLAS], view: action };
    },
  },
  studio_reset: {
    name: 'studio_reset',
    kind: 'view',
    description: 'Resets the 3D studio view: camera, hidden structures, cuts, measurements and the heart animation (args: {}).',
    run() {
      return { ok: true, data: { reset: true }, sources: [], view: { type: 'reset' } };
    },
  },
};

// Pathway ids come from the model; fill them in once the index is read.
STUDIO_TOOLS.studio_trace_pathway.description = STUDIO_TOOLS.studio_trace_pathway.description.replace(
  '{{PATHWAYS}}',
  pathwayList()
    .map((p) => `${p.id} (${p.nameEn})`)
    .join(', ')
);

export const STUDIO_ACTION_TYPES = ['region', 'structure', 'layer', 'pathway', 'procedure', 'view', 'heart', 'reset'] as const;
