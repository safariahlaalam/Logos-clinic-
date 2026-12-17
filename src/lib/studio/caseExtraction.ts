// Surgical Studio case analysis: the structured case the AI extracts from a
// report, and the checks that keep it to what the report actually says.
// Pure: shared by the API route and the studio panel.

export const CASE_REPORT_TYPES = ['radiology', 'ct', 'mri', 'histopathology', 'biopsy', 'clinical_summary', 'laboratory'] as const;
export type CaseReportType = (typeof CASE_REPORT_TYPES)[number];

export const CASE_REPORT_LABELS: Record<CaseReportType, { en: string; ar: string }> = {
  radiology: { en: 'Radiology report', ar: 'تقرير أشعة' },
  ct: { en: 'CT report', ar: 'تقرير مقطعية' },
  mri: { en: 'MRI report', ar: 'تقرير رنين مغناطيسي' },
  histopathology: { en: 'Histopathology report', ar: 'تقرير نسيجي' },
  biopsy: { en: 'Biopsy report', ar: 'تقرير خزعة' },
  clinical_summary: { en: 'Clinical summary', ar: 'ملخص سريري' },
  laboratory: { en: 'Laboratory results', ar: 'نتائج مختبر' },
};

export const MAX_CASE_REPORT_CHARS = 12000;

export type CaseSide = 'left' | 'right' | 'bilateral' | 'midline' | '';

export interface CaseFinding {
  text: string;
  /** Words copied from the report that say this. */
  quote: string;
  side: CaseSide;
}
export interface CaseDiagnosis extends CaseFinding {
  status: 'confirmed' | 'suspected' | 'differential';
}
export interface CaseLesion extends CaseFinding {
  /** Sizes written in the report, in millimetres. */
  sizesMm: number[];
}
export interface CaseRelation extends CaseFinding {
  /** The structure, in English anatomical terms. */
  structure: string;
  /** e.g. abutting, encasing, invading, displaced, compressed. */
  relation: string;
}
export interface CaseLab {
  test: string;
  value: string;
  unit: string;
  flag: 'high' | 'low' | 'normal' | '';
  quote: string;
}

/** What a report leaves out that the 3D view needs. */
export type CaseGap = 'no_location' | 'no_size' | 'no_side' | 'no_relations';

export interface StudioCase {
  reportType: CaseReportType;
  diagnoses: CaseDiagnosis[];
  /** Organs involved, in English anatomical terms. */
  organs: CaseFinding[];
  /** Anatomical locations more precise than the organ (segment, lobe, quadrant). */
  locations: CaseFinding[];
  lesions: CaseLesion[];
  vessels: CaseRelation[];
  nerves: CaseRelation[];
  adjacent: CaseRelation[];
  histopathology: CaseFinding[];
  imaging: CaseFinding[];
  labs: CaseLab[];
  /** Missing information the model listed (free text, English). */
  missing: string[];
  /** Missing information found by the checks below. */
  gaps: CaseGap[];
  /** Items left out because their quote is not in the report. */
  dropped: number;
}

export const CASE_GAP_LABELS: Record<CaseGap, { en: string; ar: string }> = {
  no_location: { en: 'No anatomical location is documented.', ar: 'لا يذكر التقرير موضعاً تشريحياً.' },
  no_size: { en: 'No lesion size is documented.', ar: 'لا يذكر التقرير حجم الآفة.' },
  no_side: { en: 'The side (left or right) is not documented.', ar: 'لا يذكر التقرير الجهة (يمين أو يسار).' },
  no_relations: { en: 'No relation to vessels, nerves or nearby organs is documented.', ar: 'لا يذكر التقرير علاقة الآفة بالأوعية أو الأعصاب أو الأعضاء المجاورة.' },
};

export function buildCaseSystemPrompt(): string {
  return `You extract a structured case from one clinical report for a 3D anatomy teaching studio.

ABSOLUTE RULES:
1. Extract only what the report states. Never infer, complete or guess a diagnosis, location, side, size or relationship.
2. Every item must carry "quote": words copied exactly, character for character, from the report (5 to 200 characters) that state it. If you cannot quote it, leave the item out.
3. Write "text", "structure" and organ names in English anatomical terms (e.g. "Liver", "Right kidney", "Portal vein", "Median nerve"), even when the report is in Arabic. Quotes stay in the report's language.
4. "side": "left", "right", "bilateral" or "midline" only when the report says so; otherwise "".
5. Lesion sizes: give each number with its unit exactly as written ("value" and "unit": "mm" or "cm"). Do not convert, round or estimate.
6. List in "missing" the information a surgeon would need that the report does not give (e.g. "distance to the portal vein not stated"). Short English phrases.
7. No treatment advice, no prognosis, no opinions.

Return ONLY JSON of this shape (empty arrays when nothing is stated):
{
  "diagnoses": [{ "text": "", "status": "confirmed|suspected|differential", "side": "", "quote": "" }],
  "organs": [{ "text": "", "side": "", "quote": "" }],
  "locations": [{ "text": "", "side": "", "quote": "" }],
  "lesions": [{ "text": "", "side": "", "sizes": [{ "value": "", "unit": "mm|cm" }], "quote": "" }],
  "vessels": [{ "structure": "", "relation": "", "side": "", "quote": "" }],
  "nerves": [{ "structure": "", "relation": "", "side": "", "quote": "" }],
  "adjacent": [{ "structure": "", "relation": "", "side": "", "quote": "" }],
  "histopathology": [{ "text": "", "quote": "" }],
  "imaging": [{ "text": "", "side": "", "quote": "" }],
  "labs": [{ "test": "", "value": "", "unit": "", "flag": "high|low|normal|", "quote": "" }],
  "missing": [""]
}`;
}

export function buildCaseUserPrompt(reportType: CaseReportType, report: string): string {
  return `Report type: ${CASE_REPORT_LABELS[reportType].en}\nDe-identified report:\n<<<\n${report}\n>>>`;
}

// ---------- Checks ----------

/** For comparing a quote with the report: case, spacing, quote marks and dashes do not matter. */
export function normalizeForQuote(s: string): string {
  return s
    .normalize('NFKC')
    .toLowerCase()
    .replace(/[‘’‚‛`´]/g, "'")
    .replace(/[“”„«»]/g, '"')
    .replace(/[‐-―−]/g, '-')
    .replace(/[ً-ْـ]/g, '') // Arabic diacritics and tatweel
    .replace(/\s+/g, ' ')
    .trim();
}

const str = (v: unknown, max = 300) => (typeof v === 'string' ? v.trim().slice(0, max) : '');
const SIDES: CaseSide[] = ['left', 'right', 'bilateral', 'midline'];
const side = (v: unknown): CaseSide => (SIDES.includes(v as CaseSide) ? (v as CaseSide) : '');
const list = (v: unknown): Record<string, unknown>[] => (Array.isArray(v) ? v.filter((x): x is Record<string, unknown> => !!x && typeof x === 'object').slice(0, 40) : []);

/** Numbers as written in a quote: "3.2 x 2,1 cm" gives 3.2 and 2.1. */
function numbersIn(quote: string): number[] {
  return [...quote.replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x0660)).matchAll(/\d+(?:[.,]\d+)?/g)].map((m) => Number(m[0].replace(',', '.')));
}

const PAIRED = /kidney|lung|breast|ovar|testi|adrenal|suprarenal|ureter|tube|eye|orbit|ear|parotid|submandibular|tonsil|hemisphere|lobe of (?:the )?(?:brain|cerebrum)|arm|forearm|hand|leg|thigh|foot|knee|hip|shoulder|elbow|wrist|ankle|femoral|iliac|subclavian|carotid|axillary|brachial|radial|ulnar|popliteal|tibial|thyroid lobe|hemithorax|pleura/i;

/**
 * Keeps only items whose quote is in the report, and sizes that their quote
 * states. The report given here must be the same text the model saw.
 */
export function validateCaseExtraction(raw: unknown, report: string, reportType: CaseReportType): StudioCase {
  const r = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const hay = normalizeForQuote(report);
  let dropped = 0;
  const quoted = (o: Record<string, unknown>): string | null => {
    const q = str(o.quote, 400);
    const n = normalizeForQuote(q);
    if (n.length >= 3 && hay.includes(n)) return q;
    dropped++;
    return null;
  };
  const findings = (v: unknown): CaseFinding[] =>
    list(v).flatMap((o) => {
      const quote = quoted(o);
      const text = str(o.text);
      return quote && text ? [{ text, quote, side: side(o.side) }] : [];
    });
  const relations = (v: unknown): CaseRelation[] =>
    list(v).flatMap((o) => {
      const quote = quoted(o);
      const structure = str(o.structure, 120);
      return quote && structure ? [{ structure, text: structure, relation: str(o.relation, 120), quote, side: side(o.side) }] : [];
    });

  const diagnoses: CaseDiagnosis[] = list(r.diagnoses).flatMap((o) => {
    const quote = quoted(o);
    const text = str(o.text);
    const status = o.status === 'confirmed' || o.status === 'differential' ? o.status : 'suspected';
    return quote && text ? [{ text, quote, side: side(o.side), status }] : [];
  });
  const lesions: CaseLesion[] = list(r.lesions).flatMap((o) => {
    const quote = quoted(o);
    const text = str(o.text);
    if (!quote || !text) return [];
    const stated = numbersIn(quote);
    const sizesMm = list(o.sizes).flatMap((s) => {
      const value = Number(str(s.value, 20).replace(',', '.'));
      const unit = str(s.unit, 4).toLowerCase();
      // A size counts only if its number is written in the quote.
      if (!Number.isFinite(value) || value <= 0 || !stated.includes(value) || (unit !== 'mm' && unit !== 'cm')) return [];
      return [Math.round((unit === 'cm' ? value * 10 : value) * 10) / 10];
    });
    return [{ text, quote, side: side(o.side), sizesMm: sizesMm.slice(0, 3) }];
  });
  const labs: CaseLab[] = list(r.labs).flatMap((o) => {
    const quote = quoted(o);
    const test = str(o.test, 120);
    const value = str(o.value, 40);
    // The value must be in the quote, not computed.
    if (!quote || !test || !value || !normalizeForQuote(quote).includes(normalizeForQuote(value))) return [];
    const flag = o.flag === 'high' || o.flag === 'low' || o.flag === 'normal' ? o.flag : '';
    return [{ test, value, unit: str(o.unit, 20), flag, quote }];
  });

  const out: StudioCase = {
    reportType,
    diagnoses,
    organs: findings(r.organs),
    locations: findings(r.locations),
    lesions,
    vessels: relations(r.vessels),
    nerves: relations(r.nerves),
    adjacent: relations(r.adjacent),
    histopathology: findings(r.histopathology),
    imaging: findings(r.imaging),
    labs,
    missing: (Array.isArray(r.missing) ? r.missing : []).map((m) => str(m, 200)).filter(Boolean).slice(0, 12),
    gaps: [],
    dropped,
  };
  out.gaps = caseGaps(out);
  return out;
}

/** What the 3D view would need that the case does not give. */
export function caseGaps(c: StudioCase): CaseGap[] {
  if (c.reportType === 'laboratory') return [];
  const gaps: CaseGap[] = [];
  if (!c.organs.length && !c.locations.length) gaps.push('no_location');
  if (c.lesions.length && !c.lesions.some((l) => l.sizesMm.length)) gaps.push('no_size');
  const anatomical = [...c.organs, ...c.locations, ...c.lesions, ...c.diagnoses];
  if (anatomical.some((f) => PAIRED.test(f.text)) && !anatomical.some((f) => f.side)) gaps.push('no_side');
  if (c.lesions.length && !c.vessels.length && !c.nerves.length && !c.adjacent.length) gaps.push('no_relations');
  return gaps;
}

/** How much the case says, for the audit log (counts only, never report text). */
export function caseCounts(c: StudioCase): string {
  return `dx ${c.diagnoses.length}, organs ${c.organs.length}, lesions ${c.lesions.length}, vessels ${c.vessels.length}, nerves ${c.nerves.length}, adjacent ${c.adjacent.length}, dropped ${c.dropped}`;
}
