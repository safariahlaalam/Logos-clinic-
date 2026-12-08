// Weight-based dosing for children. Pure and deterministic.
//
// The reference table is data: every entry has a version and a source. An
// entry can be used only after a physician of the clinic has checked it
// against a published reference and signed it off in the app (plan decision
// P2). Changing an entry's numbers means raising its version, which voids the
// earlier sign-off. The calculation refuses to run without weight, age and a
// concentration, and every result still needs the doctor's confirmation before
// it enters the prescription.

export const DOSE_TABLE_VERSION = '2026.12-draft-1';

export interface LiquidForm {
  id: string;
  label: string;
  /** Milligrams of the drug in 1 mL. */
  mgPerMl: number;
}

export interface DoseEntry {
  id: string;
  /** Raise this when any number below changes: it voids earlier sign-offs. */
  version: number;
  drugEn: string;
  drugAr: string;
  indicationEn: string;
  indicationAr: string;
  route: 'oral';
  /** per_dose: mg/kg for each dose. per_day: mg/kg for the whole day, split into the doses. */
  basis: 'per_dose' | 'per_day';
  mgPerKg: number;
  dosesPerDay: number;
  frequencyEn: string;
  frequencyAr: string;
  maxSingleMg?: number;
  maxDailyMg: number;
  /** Daily ceiling per kg, when the reference gives one. */
  maxDailyMgPerKg?: number;
  minAgeMonths: number;
  maxAgeMonths?: number;
  minWeightKg?: number;
  forms: LiquidForm[];
  source: string;
}

const DRAFT_SOURCE = 'Draft entry, not yet checked: values as commonly published (e.g. BNF for Children, AAP). The signing physician records the exact reference and edition.';

/** Draft entries. All stay disabled until signed off. */
export const DOSE_TABLE: DoseEntry[] = [
  {
    id: 'paracetamol-oral',
    version: 1,
    drugEn: 'Paracetamol',
    drugAr: 'باراسيتامول',
    indicationEn: 'Pain or fever',
    indicationAr: 'ألم أو حرارة',
    route: 'oral',
    basis: 'per_dose',
    mgPerKg: 15,
    dosesPerDay: 4,
    frequencyEn: 'every 6 hours',
    frequencyAr: 'كل 6 ساعات',
    maxSingleMg: 1000,
    maxDailyMg: 4000,
    maxDailyMgPerKg: 60,
    minAgeMonths: 3,
    forms: [
      { id: 'susp-120-5', label: '120 mg / 5 mL', mgPerMl: 24 },
      { id: 'susp-250-5', label: '250 mg / 5 mL', mgPerMl: 50 },
    ],
    source: DRAFT_SOURCE,
  },
  {
    id: 'ibuprofen-oral',
    version: 1,
    drugEn: 'Ibuprofen',
    drugAr: 'إيبوبروفين',
    indicationEn: 'Pain or fever',
    indicationAr: 'ألم أو حرارة',
    route: 'oral',
    basis: 'per_dose',
    mgPerKg: 10,
    dosesPerDay: 3,
    frequencyEn: 'every 8 hours',
    frequencyAr: 'كل 8 ساعات',
    maxSingleMg: 400,
    maxDailyMg: 1200,
    maxDailyMgPerKg: 30,
    minAgeMonths: 3,
    minWeightKg: 5,
    forms: [{ id: 'susp-100-5', label: '100 mg / 5 mL', mgPerMl: 20 }],
    source: DRAFT_SOURCE,
  },
  {
    id: 'amoxicillin-oral-high',
    version: 1,
    drugEn: 'Amoxicillin',
    drugAr: 'أموكسيسيلين',
    indicationEn: 'Acute otitis media (high dose)',
    indicationAr: 'التهاب الأذن الوسطى الحاد (جرعة عالية)',
    route: 'oral',
    basis: 'per_day',
    mgPerKg: 90,
    dosesPerDay: 2,
    frequencyEn: 'every 12 hours',
    frequencyAr: 'كل 12 ساعة',
    maxDailyMg: 4000,
    minAgeMonths: 3,
    forms: [
      { id: 'susp-125-5', label: '125 mg / 5 mL', mgPerMl: 25 },
      { id: 'susp-250-5', label: '250 mg / 5 mL', mgPerMl: 50 },
      { id: 'susp-400-5', label: '400 mg / 5 mL', mgPerMl: 80 },
    ],
    source: DRAFT_SOURCE,
  },
  {
    id: 'azithromycin-oral',
    version: 1,
    drugEn: 'Azithromycin',
    drugAr: 'أزيثرومايسين',
    indicationEn: 'Respiratory infection (3-day course)',
    indicationAr: 'التهاب تنفسي (3 أيام)',
    route: 'oral',
    basis: 'per_dose',
    mgPerKg: 10,
    dosesPerDay: 1,
    frequencyEn: 'once daily',
    frequencyAr: 'مرة يومياً',
    maxSingleMg: 500,
    maxDailyMg: 500,
    minAgeMonths: 6,
    forms: [{ id: 'susp-200-5', label: '200 mg / 5 mL', mgPerMl: 40 }],
    source: DRAFT_SOURCE,
  },
  {
    id: 'cefixime-oral',
    version: 1,
    drugEn: 'Cefixime',
    drugAr: 'سيفيكسيم',
    indicationEn: 'Urinary tract infection',
    indicationAr: 'التهاب المجاري البولية',
    route: 'oral',
    basis: 'per_day',
    mgPerKg: 8,
    dosesPerDay: 1,
    frequencyEn: 'once daily',
    frequencyAr: 'مرة يومياً',
    maxDailyMg: 400,
    minAgeMonths: 6,
    forms: [{ id: 'susp-100-5', label: '100 mg / 5 mL', mgPerMl: 20 }],
    source: DRAFT_SOURCE,
  },
];

/** A physician's sign-off of one entry version. Stored in the clinic data. */
export interface DoseSignOff {
  entryId: string;
  entryVersion: number;
  by: string;
  on: string; // ISO
  /** The reference and edition the physician checked the entry against. */
  checkedAgainst: string;
  /** Set when a physician withdraws the sign-off; the record is kept. */
  withdrawn?: { by: string; on: string; reason: string };
}

export type EntryState = 'enabled' | 'unreviewed' | 'outdated';

export function entryState(entry: DoseEntry, signOffs: DoseSignOff[] | undefined): EntryState {
  const mine = (signOffs ?? []).filter((s) => s.entryId === entry.id && !s.withdrawn);
  if (mine.some((s) => s.entryVersion === entry.version)) return 'enabled';
  return mine.length ? 'outdated' : 'unreviewed';
}

export function signOffFor(entry: DoseEntry, signOffs: DoseSignOff[] | undefined): DoseSignOff | undefined {
  return (signOffs ?? []).find((s) => s.entryId === entry.id && s.entryVersion === entry.version && !s.withdrawn);
}

export type DoseRefusal =
  | 'not_signed_off'
  | 'no_weight'
  | 'no_age'
  | 'no_concentration'
  | 'too_young'
  | 'too_old'
  | 'under_min_weight';

export const REFUSAL_TEXT: Record<DoseRefusal, [string, string]> = {
  not_signed_off: ['هذا الدواء لم يُراجع ويُعتمد من طبيب بعد، فهو معطل.', 'This entry has not been checked and signed off by a physician, so it is disabled.'],
  no_weight: ['أدخل وزن الطفل. لا تُحسب الجرعة بدون الوزن.', "Enter the child's weight. No dose is calculated without it."],
  no_age: ['تاريخ الميلاد أو العمر مطلوب.', 'Date of birth or age is needed.'],
  no_concentration: ['اختر تركيز الشراب المتوفر.', 'Choose the available concentration.'],
  too_young: ['الطفل أصغر من العمر المسموح لهذا الدواء في الجدول.', 'The child is younger than this entry allows.'],
  too_old: ['الطفل أكبر من العمر المحدد لهذا الدواء في الجدول.', 'The child is older than this entry covers.'],
  under_min_weight: ['وزن الطفل أقل من الحد الأدنى لهذا الدواء في الجدول.', 'The child weighs less than this entry allows.'],
};

export interface DoseResult {
  ok: true;
  entryId: string;
  entryVersion: number;
  tableVersion: string;
  weightKg: number;
  ageMonths: number;
  form: LiquidForm;
  dosesPerDay: number;
  /** Before any ceiling. */
  calculatedMgPerDose: number;
  /** After the ceilings, before rounding the volume. */
  mgPerDose: number;
  /** Volume rounded to a measurable amount (never above the ceiling). */
  volumeMl: number;
  /** The mg actually given by the rounded volume. */
  deliveredMgPerDose: number;
  deliveredMgPerDay: number;
  /** Measuring step used, in mL. */
  stepMl: number;
  cappedBy?: 'max_single' | 'max_daily';
}

export type DoseOutcome = DoseResult | { ok: false; reasons: DoseRefusal[] };

/** Oral syringe graduations: 0.05 mL under 1 mL, 0.1 mL up to 5 mL, 0.5 mL above. */
export function measuringStep(volumeMl: number): number {
  if (volumeMl < 1) return 0.05;
  if (volumeMl < 5) return 0.1;
  return 0.5;
}

const round = (n: number, step: number) => Math.round(Math.round(n / step) * step * 1000) / 1000;
const floorTo = (n: number, step: number) => Math.round(Math.floor(n / step + 1e-9) * step * 1000) / 1000;

export function calculateDose(input: {
  entry: DoseEntry;
  signOffs: DoseSignOff[] | undefined;
  weightKg?: number;
  ageMonths?: number;
  formId?: string;
}): DoseOutcome {
  const { entry } = input;
  const reasons: DoseRefusal[] = [];
  if (entryState(entry, input.signOffs) !== 'enabled') reasons.push('not_signed_off');
  const w = input.weightKg;
  const age = input.ageMonths;
  if (w === undefined || !Number.isFinite(w) || w <= 0) reasons.push('no_weight');
  if (age === undefined || !Number.isFinite(age) || age < 0) reasons.push('no_age');
  const form = entry.forms.find((f) => f.id === input.formId);
  if (!form) reasons.push('no_concentration');
  if (age !== undefined && Number.isFinite(age) && age >= 0) {
    if (age < entry.minAgeMonths) reasons.push('too_young');
    if (entry.maxAgeMonths !== undefined && age >= entry.maxAgeMonths) reasons.push('too_old');
  }
  if (w !== undefined && w > 0 && entry.minWeightKg !== undefined && w < entry.minWeightKg) reasons.push('under_min_weight');
  if (reasons.length || !form || w === undefined || age === undefined) return { ok: false, reasons };

  const n = entry.dosesPerDay;
  const calculatedMgPerDose = entry.basis === 'per_dose' ? entry.mgPerKg * w : (entry.mgPerKg * w) / n;
  let mgPerDose = calculatedMgPerDose;
  let cappedBy: DoseResult['cappedBy'];
  if (entry.maxSingleMg !== undefined && mgPerDose > entry.maxSingleMg) {
    mgPerDose = entry.maxSingleMg;
    cappedBy = 'max_single';
  }
  const dailyCeiling = Math.min(entry.maxDailyMg, entry.maxDailyMgPerKg !== undefined ? entry.maxDailyMgPerKg * w : Infinity);
  if (mgPerDose * n > dailyCeiling) {
    mgPerDose = dailyCeiling / n;
    cappedBy = 'max_daily';
  }
  const ceilingPerDose = Math.min(entry.maxSingleMg ?? Infinity, dailyCeiling / n);

  const rawMl = mgPerDose / form.mgPerMl;
  const stepMl = measuringStep(rawMl);
  let volumeMl = round(rawMl, stepMl);
  if (volumeMl * form.mgPerMl > ceilingPerDose + 1e-9) volumeMl = floorTo(rawMl, stepMl);
  if (volumeMl <= 0) volumeMl = stepMl; // smallest measurable amount
  const deliveredMgPerDose = Math.round(volumeMl * form.mgPerMl * 10) / 10;

  return {
    ok: true,
    entryId: entry.id,
    entryVersion: entry.version,
    tableVersion: DOSE_TABLE_VERSION,
    weightKg: w,
    ageMonths: age,
    form,
    dosesPerDay: n,
    calculatedMgPerDose: Math.round(calculatedMgPerDose * 10) / 10,
    mgPerDose: Math.round(mgPerDose * 10) / 10,
    volumeMl,
    deliveredMgPerDose,
    deliveredMgPerDay: Math.round(deliveredMgPerDose * n * 10) / 10,
    stepMl,
    cappedBy,
  };
}

/** The prescription line made from a confirmed result. */
export function prescriptionLine(entry: DoseEntry, r: DoseResult, confirmedBy: string, isAr: boolean) {
  const basis = entry.basis === 'per_dose' ? `${entry.mgPerKg} mg/kg/dose` : `${entry.mgPerKg} mg/kg/day`;
  return {
    drugName: `${entry.drugEn} ${r.form.label}`,
    genericName: entry.drugEn,
    dosage: `${r.volumeMl} mL (${r.deliveredMgPerDose} mg)`,
    frequency: isAr ? entry.frequencyAr : entry.frequencyEn,
    duration: '',
    instructions:
      `Weight-based: ${basis} × ${r.weightKg} kg` +
      (r.cappedBy ? ` (capped at the ${r.cappedBy === 'max_single' ? 'maximum single dose' : 'maximum daily dose'})` : '') +
      `; dose table ${r.tableVersion}, entry ${entry.id} v${entry.version}; confirmed by ${confirmedBy}`,
  };
}

/** Cleans a sign-off request from a browser. Throws with a readable message. */
export function normalizeSignOff(raw: unknown): { entryId: string; checkedAgainst: string } {
  const r = (raw ?? {}) as Record<string, unknown>;
  const entryId = typeof r.entryId === 'string' ? r.entryId.trim() : '';
  const checkedAgainst = typeof r.checkedAgainst === 'string' ? r.checkedAgainst.trim().slice(0, 200) : '';
  if (!DOSE_TABLE.some((e) => e.id === entryId)) throw new Error('Unknown dose table entry.');
  if (checkedAgainst.length < 5) throw new Error('Name the reference and edition you checked this entry against.');
  return { entryId, checkedAgainst };
}
