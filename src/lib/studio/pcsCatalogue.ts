// The ICD-10-PCS procedure catalogue (CMS): every procedure code with its official
// title and, where the atlas has a structure of the same name, that structure.
// Built by scripts/terminology/pcs-catalogue.mjs. A code and a title only: no steps.

export const PCS_CATALOGUE_PATH = '/terminology/procedures-icd10pcs.json';

export interface PcsBodyPart {
  label: string;
  /** right | left | bilateral, or '' */
  side: string;
  /** Atlas structure names that match the body part exactly. */
  atlas: string[];
}

export interface PcsEntry {
  code: string;
  title: string;
  bodyPart: PcsBodyPart | null;
}

export interface PcsCatalogue {
  version: string;
  source: string;
  codes: string[];
  titles: string[];
  lower: string[];
  parts: Int32Array;
  bodyParts: PcsBodyPart[];
}

export function parsePcsCatalogue(raw: unknown): PcsCatalogue | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as { version?: unknown; source?: unknown; bodyParts?: unknown; codes?: unknown };
  if (typeof r.codes !== 'string' || !Array.isArray(r.bodyParts)) return null;
  const bodyParts: PcsBodyPart[] = r.bodyParts.map((b) => {
    const [label, , side, atlas] = Array.isArray(b) ? b : [];
    return {
      label: typeof label === 'string' ? label : '',
      side: typeof side === 'string' ? side : '',
      atlas: Array.isArray(atlas) ? atlas.filter((x): x is string => typeof x === 'string') : [],
    };
  });
  const codes: string[] = [];
  const titles: string[] = [];
  const lower: string[] = [];
  const partList: number[] = [];
  for (const line of r.codes.split('\n')) {
    const [code, title, part] = line.split('\t');
    if (!code || !title) continue;
    const i = Number(part);
    codes.push(code);
    titles.push(title);
    lower.push(title.toLowerCase());
    partList.push(Number.isInteger(i) && i >= 0 && i < bodyParts.length ? i : -1);
  }
  return {
    version: typeof r.version === 'string' ? r.version : '',
    source: typeof r.source === 'string' ? r.source : '',
    codes,
    titles,
    lower,
    parts: Int32Array.from(partList),
    bodyParts,
  };
}

let cataloguePromise: Promise<PcsCatalogue | null> | null = null;
/** The catalogue in the browser, fetched once (a failed fetch is retried next time). */
export function loadPcsCatalogue(): Promise<PcsCatalogue | null> {
  cataloguePromise ??= fetch(PCS_CATALOGUE_PATH)
    .then((r) => (r.ok ? r.json() : null))
    .then(parsePcsCatalogue)
    .catch(() => null)
    .then((c) => {
      if (!c) cataloguePromise = null;
      return c;
    });
  return cataloguePromise;
}

/** The catalogue entry for a code, or null. */
export function pcsEntry(cat: PcsCatalogue, code: string): PcsEntry | null {
  const i = cat.codes.indexOf(code);
  if (i < 0) return null;
  return { code, title: cat.titles[i], bodyPart: cat.parts[i] >= 0 ? cat.bodyParts[cat.parts[i]] : null };
}

const CODE_QUERY = /^[0-9A-HJ-NP-Z]{1,7}$/i;

/**
 * Codes whose title holds every word of the query, or, for a query with a digit
 * that looks like a code, codes starting with it. Kept in CMS order.
 */
export function searchPcs(
  cat: PcsCatalogue,
  query: string,
  { limit = 50, withAnatomy = false }: { limit?: number; withAnatomy?: boolean } = {}
): { total: number; results: PcsEntry[] } {
  const q = query.trim().toLowerCase();
  if (q.length < 2) return { total: 0, results: [] };
  const asCode = CODE_QUERY.test(q) && /\d/.test(q) ? q.toUpperCase() : null;
  const words = q.split(/\s+/).filter(Boolean);
  const results: PcsEntry[] = [];
  let total = 0;
  for (let i = 0; i < cat.codes.length; i++) {
    const hit = asCode ? cat.codes[i].startsWith(asCode) : words.every((w) => cat.lower[i].includes(w));
    if (!hit) continue;
    const part = cat.parts[i] >= 0 ? cat.bodyParts[cat.parts[i]] : null;
    if (withAnatomy && !part?.atlas.length) continue;
    total++;
    if (results.length < limit) results.push({ code: cat.codes[i], title: cat.titles[i], bodyPart: part });
  }
  return { total, results };
}

/** How many codes reach a structure in the 3D atlas. */
export function linkedCount(cat: PcsCatalogue): number {
  let n = 0;
  for (const p of cat.parts) if (p >= 0 && cat.bodyParts[p].atlas.length) n++;
  return n;
}
