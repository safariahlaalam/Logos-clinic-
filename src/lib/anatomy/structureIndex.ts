// Names of the structures inside a model split by system (Z-Anatomy): search,
// labels for a picked structure, and which system files a view needs.
// Pure: no three.js, no network.

import {
  normalizeAnatomyQuery,
  type AnatomicalLayerId,
  type AnatomicalStructureMeta,
  type AnatomyAssetBundle,
  type AnatomyBundlePart,
} from './anatomyCatalog';

export interface StructureIndexEntry {
  /** Node name in the GLB; also the id used for picking and annotations. */
  id: string;
  nameEn: string;
  side: '' | 'left' | 'right';
  layer: AnatomicalLayerId;
  system: string;
  /** Centre and size in the model's source units (cm for Z-Anatomy): [cx, cy, cz, sx, sy, sz]. */
  box?: [number, number, number, number, number, number];
}

/** File format: { structures: [[id, nameEn, side, layer, system, box?], ...] }. */
export function parseStructureIndex(raw: unknown): StructureIndexEntry[] {
  const rows = (raw as { structures?: unknown })?.structures;
  if (!Array.isArray(rows)) return [];
  const out: StructureIndexEntry[] = [];
  for (const r of rows) {
    if (!Array.isArray(r) || r.length < 5 || r.slice(0, 5).some((x) => typeof x !== 'string')) continue;
    const [id, nameEn, side, layer, system] = r as string[];
    const b = r[5];
    const box =
      Array.isArray(b) && b.length === 6 && b.every((v) => typeof v === 'number' && Number.isFinite(v))
        ? (b as [number, number, number, number, number, number])
        : undefined;
    out.push({ id, nameEn, side: side === 'left' || side === 'right' ? side : '', layer: layer as AnatomicalLayerId, system, ...(box ? { box } : {}) });
  }
  return out;
}

const SIDE_AR = { left: 'أيسر', right: 'أيمن' } as const;

export function displayName(e: StructureIndexEntry, isAr: boolean): string {
  if (!e.side) return e.nameEn;
  return `${e.nameEn} (${isAr ? SIDE_AR[e.side] : e.side})`;
}

/**
 * Matches every word of the query against the English name, so "femoral nerve"
 * or "nerve femoral" both work. Exact and prefix matches come first.
 */
export function searchStructureIndex(entries: StructureIndexEntry[], query: string, limit = 12): StructureIndexEntry[] {
  const q = normalizeAnatomyQuery(query);
  if (q.length < 2) return [];
  const words = q.split(/\s+/).filter(Boolean);
  const scored: Array<{ e: StructureIndexEntry; score: number }> = [];
  for (const e of entries) {
    const name = normalizeAnatomyQuery(e.nameEn);
    const hay = `${name} ${e.side}`;
    if (!words.every((w) => hay.includes(w))) continue;
    const score = name === q ? 0 : name.startsWith(q) ? 1 : name.includes(q) ? 2 : 3;
    scored.push({ e, score: score * 1000 + name.length });
  }
  return scored.sort((a, b) => a.score - b.score).slice(0, limit).map((s) => s.e);
}

/** A catalogue-shaped record for a structure from the index, for the existing detail card. */
export function structureMetaFromIndex(e: StructureIndexEntry, bundle: AnatomyAssetBundle): AnatomicalStructureMeta {
  return {
    id: e.id,
    meshName: e.id,
    nameEn: displayName(e, false),
    nameLa: '',
    nameAr: displayName(e, true),
    synonyms: [],
    abbreviations: [],
    parentId: null,
    layer: e.layer,
    system: e.system,
    region: bundle.region,
    audience: bundle.audience,
    relatedStructureIds: [],
    clinicalSummaryEn: '',
    clinicalSummaryAr: '',
    // A part from another source carries its own licence (e.g. the brain tracts).
    license: bundle.parts?.find((p) => p.license && (p.layer === e.layer || p.extraLayers?.includes(e.layer)))?.license ?? bundle.license,
  };
}

/** Parts whose layer is shown and that are neither loaded nor loading. */
export function partsToLoad(
  parts: AnatomyBundlePart[],
  visibleLayers: ReadonlySet<AnatomicalLayerId>,
  started: ReadonlySet<string>
): AnatomyBundlePart[] {
  return parts.filter((p) => !started.has(p.id) && [p.layer, ...(p.extraLayers ?? [])].some((l) => visibleLayers.has(l)));
}
