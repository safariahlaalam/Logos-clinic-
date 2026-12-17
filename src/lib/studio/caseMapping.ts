// Surgical Studio case analysis: from the terms a report uses to the structures of
// the generic atlas. Matches by name only (exact, or a name that contains the whole
// term), never by guesswork; what does not match is listed as not in the atlas.

import type { StructureIndexEntry } from '@/lib/anatomy/structureIndex';
import { nerveKind, vesselKind } from '@/lib/anatomy/conduction';
import type { CaseSide, StudioCase } from './caseExtraction';

export type CaseTargetKind = 'organ' | 'location' | 'lesion' | 'vessel' | 'nerve' | 'adjacent';

export interface CaseTarget {
  term: string;
  kind: CaseTargetKind;
  side: CaseSide;
  relation?: string;
  quote: string;
  entries: StructureIndexEntry[];
}

export interface CaseMap {
  matched: CaseTarget[];
  unmatched: CaseTarget[];
  /** Where the case is: the most precise location found, else the organ. */
  focus: StructureIndexEntry[];
  /** Structures next to the focus in the generic atlas (not stated by the report). */
  nearby: { arteries: StructureIndexEntry[]; veins: StructureIndexEntry[]; nerves: StructureIndexEntry[]; organs: StructureIndexEntry[] };
}

const ROMAN = ['', 'I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI', 'XII'];
const ABBREVIATIONS: Array<[RegExp, string]> = [
  [/\bivc\b/g, 'inferior vena cava'],
  [/\bsvc\b/g, 'superior vena cava'],
  [/\bsma\b/g, 'superior mesenteric artery'],
  [/\bsmv\b/g, 'superior mesenteric vein'],
  [/\bima\b/g, 'inferior mesenteric artery'],
  [/\bcbd\b/g, 'common bile duct'],
  [/\bica\b/g, 'internal carotid artery'],
  [/\beca\b/g, 'external carotid artery'],
  [/\bcca\b/g, 'common carotid artery'],
  [/\blad\b/g, 'anterior interventricular branch of left coronary artery'],
];

const clean = (s: string) =>
  s
    .toLowerCase()
    .replace(/\([^)]*\)/g, ' ')
    .replace(/[^a-z0-9\s-]/g, ' ')
    .replace(/\b(the|a|an)\b/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

/** The side a term names ("right kidney"), and the term without it. */
export function splitSide(term: string): { base: string; side: CaseSide } {
  let side: CaseSide = '';
  const base = clean(term)
    .replace(/\b(left|right|bilateral)\b/g, (w) => {
      side = w as CaseSide;
      return ' ';
    })
    .replace(/\s+/g, ' ')
    .trim();
  return { base, side };
}

/** Atlas spellings of what the report may call it: "segment 6 of the liver", "right lower lobe". */
function candidates(base: string, side: CaseSide, context: string): string[] {
  let b = base;
  for (const [re, to] of ABBREVIATIONS) b = b.replace(re, to);
  const out = [b];
  if (/\bportal vein\b/.test(b) && !/hepatic portal/.test(b)) out.push(b.replace('portal vein', 'hepatic portal vein'));
  if (/\bbile duct\b/.test(b)) out.push('bile duct');
  // Lung lobes: upper/lower are superior/inferior in the atlas.
  const lobe = b.match(/\b(upper|superior|middle|lower|inferior)\s+lobe\b/);
  if (lobe && (/\blung|pulmonary\b/.test(b) || /\blung\b/.test(context)) && (side === 'left' || side === 'right')) {
    const which = { upper: 'superior', superior: 'superior', middle: 'middle', lower: 'inferior', inferior: 'inferior' }[lobe[1] as 'upper'];
    out.push(`${which} lobe of ${side} lung`);
  }
  return out;
}

const norm = (s: string) => clean(s).replace(/\s+/g, ' ');

/**
 * Atlas structures a term names. `context` is the organ the report speaks of, so
 * "segment 6" finds the liver's segment when the organ is the liver.
 */
/**
 * Whether a structure lies on the wanted side: its own side, else the side its name gives
 * (the atlas has no side for some paired structures, such as "Superior lobe of left lung").
 */
export function onSide(e: StructureIndexEntry, want: string): boolean {
  if (want !== 'left' && want !== 'right') return true;
  const side = e.side || (/\bleft\b/i.test(e.nameEn) ? 'left' : /\bright\b/i.test(e.nameEn) ? 'right' : '');
  return !side || side === want;
}

export function matchTerm(term: string, side: CaseSide, entries: StructureIndexEntry[], context = ''): StructureIndexEntry[] {
  const split = splitSide(term);
  const want: CaseSide = side || split.side;
  if (!split.base) return [];
  const bySide = (list: StructureIndexEntry[]) =>
    want === 'left' || want === 'right' ? list.filter((e) => onSide(e, want)) : list;

  // Liver segments by number (Couinaud): "segment 6", "segment VI", "S6".
  const seg = split.base.match(/\b(?:segment|s)\s*-?\s*(\d{1,2}|[ivx]{1,4})\b/);
  if (seg && /liver|hepatic/.test(`${split.base} ${context}`.toLowerCase())) {
    const n = /^\d+$/.test(seg[1]) ? Number(seg[1]) : ROMAN.indexOf(seg[1].toUpperCase());
    const hit = entries.filter((e) => n > 0 && e.nameEn.endsWith(`of liver (${ROMAN[n]})`));
    if (hit.length) return hit;
  }

  const names = candidates(split.base, want, context.toLowerCase());
  // Exact name, ignoring a trailing numeral such as "Facial nerve (VII)".
  for (const c of names) {
    const exact = bySide(entries.filter((e) => norm(e.nameEn) === c));
    if (exact.length) return exact.slice(0, 4);
  }
  // A name that contains the whole term ("Hepatic portal vein" for "portal vein"),
  // shortest first; at least two words, so "artery" alone matches nothing.
  for (const c of names) {
    if (c.split(' ').length < 2) continue;
    const re = new RegExp(`\\b${c.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`);
    const within = bySide(entries.filter((e) => e.layer !== 'white_matter' && re.test(norm(e.nameEn))));
    if (within.length) return within.sort((a, b) => a.nameEn.length - b.nameEn.length).slice(0, 3);
  }
  return [];
}

/**
 * Share of box b [cx, cy, cz, sx, sy, sz] that lies inside box a grown by
 * `margin` on every side. A long structure that only brushes the focus (a limb
 * nerve, a vessel running to the pelvis) scores low.
 */
function shareInside(a: number[], b: number[], margin: number): number {
  let share = 1;
  for (let k = 0; k < 3; k++) {
    const bs = Math.max(b[k + 3], 0.1);
    const lo = Math.max(a[k] - a[k + 3] / 2 - margin, b[k] - bs / 2);
    const hi = Math.min(a[k] + a[k + 3] / 2 + margin, b[k] + bs / 2);
    share *= Math.max(0, hi - lo) / bs;
  }
  return share;
}

/** Margin around the focus, in the atlas's centimetres. */
const NEAR_CM = 0.8;
/** Share of a structure that must lie within the focus and its margin to count as next to it. */
const NEAR_SHARE = 0.3;

export type NearbyStructures = CaseMap['nearby'];

/** Arteries, veins, nerves and organs that lie mostly within the focus structures' boxes. */
export function nearbyStructures(focus: StructureIndexEntry[], entries: StructureIndexEntry[], limit = 6): NearbyStructures {
  const nearby: NearbyStructures = { arteries: [], veins: [], nerves: [], organs: [] };
  const focusBoxes = focus.flatMap((e) => (e.box ? [e.box] : []));
  if (!focusBoxes.length) return nearby;
  const named = new Set(focus.map((e) => e.id));
  const scored = entries
    .filter((e) => e.box && !named.has(e.id) && e.layer !== 'white_matter')
    .map((e) => ({ e, share: Math.max(...focusBoxes.map((b) => shareInside(b, e.box!, NEAR_CM))) }))
    .filter((x) => x.share >= NEAR_SHARE)
    // Most of it at the focus first; among equals, the larger structure (main trunks before twigs).
    .sort((a, b) => b.share - a.share || volume(b.e) - volume(a.e));
  for (const { e } of scored) {
    const v = vesselKind(e.nameEn, e.system);
    const n = nerveKind(e.nameEn, e.system);
    const bucket = v === 'artery' ? nearby.arteries : v === 'vein' ? nearby.veins : n ? nearby.nerves : e.layer === 'organs' ? nearby.organs : null;
    if (bucket && bucket.length < limit) bucket.push(e);
  }
  return nearby;
}

export function mapCaseToAtlas(c: StudioCase, entries: StructureIndexEntry[]): CaseMap {
  const organContext = c.organs.map((o) => o.text).join(' ');
  const targets: CaseTarget[] = [
    ...c.organs.map((f) => ({ term: f.text, kind: 'organ' as const, side: f.side, quote: f.quote })),
    ...c.locations.map((f) => ({ term: f.text, kind: 'location' as const, side: f.side, quote: f.quote })),
    ...c.vessels.map((f) => ({ term: f.structure, kind: 'vessel' as const, side: f.side, relation: f.relation, quote: f.quote })),
    ...c.nerves.map((f) => ({ term: f.structure, kind: 'nerve' as const, side: f.side, relation: f.relation, quote: f.quote })),
    ...c.adjacent.map((f) => ({ term: f.structure, kind: 'adjacent' as const, side: f.side, relation: f.relation, quote: f.quote })),
  ].map((t) => ({ ...t, entries: matchTerm(t.term, t.side, entries, organContext) }));

  const matched = targets.filter((t) => t.entries.length);
  const unmatched = targets.filter((t) => !t.entries.length);
  const locations = matched.filter((t) => t.kind === 'location');
  const focus = (locations.length ? locations : matched.filter((t) => t.kind === 'organ')).flatMap((t) => t.entries);

  // Structures the report names are not listed again as nearby.
  const named = new Set(matched.flatMap((t) => t.entries.map((e) => e.id)));
  const near = nearbyStructures(focus, entries.filter((e) => !named.has(e.id) || focus.some((f) => f.id === e.id)));
  return { matched, unmatched, focus, nearby: near };
}

const volume = (e: StructureIndexEntry) => (e.box ? e.box[3] * e.box[4] * e.box[5] : 0);
