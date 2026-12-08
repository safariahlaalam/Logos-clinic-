// Age-dependent normal ranges for children's vital signs. Pure and deterministic.
// Every range carries its source; a value outside the range becomes a flag on
// the visit (shown in the 11-point review and the paediatric overview).
//
// These are reference values for flagging, not diagnoses. The clinic can check
// them against its own references; the table version is stored with each flag.

import type { MeasuredVitals } from '@/lib/clinical/visits';

export const VITAL_RANGES_VERSION = '2026.12-1';

const PALS = 'AHA PALS Provider Manual (2020), normal awake values';
const PALS_BP = 'AHA PALS Provider Manual (2020), hypotension thresholds';
const NICE_FEVER = 'NICE NG143 Fever in under 5s (2019, updated 2021)';
const NICE_SPO2 = 'NICE NG9 Bronchiolitis (2015, updated 2021): SpO₂ persistently below 92%';
const LOGOS_DEFAULT = 'LOGOS default threshold (no single published source)';

export interface AgeBand {
  id: 'neonate' | 'infant' | 'toddler' | 'preschool' | 'school' | 'adolescent';
  ar: string;
  en: string;
  /** Inclusive lower bound, exclusive upper bound, in months. */
  fromMonths: number;
  toMonths: number;
}

export const AGE_BANDS: AgeBand[] = [
  { id: 'neonate', ar: 'حديث الولادة (أقل من شهر)', en: 'Neonate (under 1 month)', fromMonths: 0, toMonths: 1 },
  { id: 'infant', ar: 'رضيع (1–12 شهراً)', en: 'Infant (1–12 months)', fromMonths: 1, toMonths: 12 },
  { id: 'toddler', ar: 'طفل صغير (1–2 سنة)', en: 'Toddler (1–2 years)', fromMonths: 12, toMonths: 36 },
  { id: 'preschool', ar: 'ما قبل المدرسة (3–5 سنوات)', en: 'Preschool (3–5 years)', fromMonths: 36, toMonths: 72 },
  { id: 'school', ar: 'سن المدرسة (6–11 سنة)', en: 'School age (6–11 years)', fromMonths: 72, toMonths: 144 },
  { id: 'adolescent', ar: 'مراهق (12–17 سنة)', en: 'Adolescent (12–17 years)', fromMonths: 144, toMonths: 216 },
];

const HR: Record<AgeBand['id'], [number, number]> = {
  neonate: [100, 205],
  infant: [100, 180],
  toddler: [98, 140],
  preschool: [80, 120],
  school: [75, 118],
  adolescent: [60, 100],
};

const RR: Record<AgeBand['id'], [number, number]> = {
  neonate: [30, 53],
  infant: [30, 53],
  toddler: [22, 37],
  preschool: [20, 28],
  school: [18, 25],
  adolescent: [12, 20],
};

export function ageBand(ageMonths: number): AgeBand | null {
  if (!Number.isFinite(ageMonths) || ageMonths < 0) return null;
  return AGE_BANDS.find((b) => ageMonths >= b.fromMonths && ageMonths < b.toMonths) ?? null;
}

/** PALS: below this systolic pressure is hypotension. */
export function systolicFloor(ageMonths: number): number {
  if (ageMonths < 1) return 60;
  if (ageMonths < 12) return 70;
  if (ageMonths < 132) return 70 + 2 * Math.floor(ageMonths / 12); // 1 to 10 years
  return 90;
}

export interface VitalRange {
  key: keyof MeasuredVitals;
  ar: string;
  en: string;
  low?: number;
  high?: number;
  unit: string;
  source: string;
}

/** The reference ranges for one age, for display. Null when the age is unknown or 18 or over. */
export function rangesForAge(ageMonths: number): { band: AgeBand; ranges: VitalRange[]; version: string } | null {
  const band = ageBand(ageMonths);
  if (!band) return null;
  const [hrLo, hrHi] = HR[band.id];
  const [rrLo, rrHi] = RR[band.id];
  return {
    band,
    version: VITAL_RANGES_VERSION,
    ranges: [
      { key: 'hr', ar: 'النبض', en: 'Heart rate', low: hrLo, high: hrHi, unit: '/min', source: PALS },
      { key: 'rr', ar: 'التنفس', en: 'Breathing rate', low: rrLo, high: rrHi, unit: '/min', source: PALS },
      { key: 'systolic', ar: 'الضغط الانقباضي (الحد الأدنى)', en: 'Systolic BP (lower limit)', low: systolicFloor(ageMonths), unit: 'mmHg', source: PALS_BP },
      { key: 'temp', ar: 'الحرارة', en: 'Temperature', low: 36, high: 37.9, unit: '°C', source: `${NICE_FEVER}; lower limit: ${LOGOS_DEFAULT}` },
      { key: 'spo2', ar: 'تشبع الأوكسجين', en: 'SpO₂', low: 92, unit: '%', source: NICE_SPO2 },
    ],
  };
}

export interface ChildVitalFlag {
  key: keyof MeasuredVitals;
  value: number;
  direction: 'low' | 'high';
  /** critical: fever under 3 months, or hypotension. */
  severity: 'critical' | 'important';
  ar: string;
  en: string;
  rangeText: string;
  source: string;
  version: string;
}

/** Vitals outside the range for this age. Empty for an unknown age or an adult. */
export function childVitalFlags(ageMonths: number | undefined, vitals: MeasuredVitals): ChildVitalFlag[] {
  if (ageMonths === undefined) return [];
  const table = rangesForAge(ageMonths);
  if (!table) return [];
  const flags: ChildVitalFlag[] = [];
  const bandName = table.band.en.split(' (')[0].toLowerCase();
  const bandAr = table.band.ar.split(' (')[0];
  for (const r of table.ranges) {
    const value = vitals[r.key];
    if (value === undefined) continue;
    const rangeText = r.low !== undefined && r.high !== undefined ? `${r.low}–${r.high} ${r.unit}` : r.low !== undefined ? `≥ ${r.low} ${r.unit}` : `≤ ${r.high} ${r.unit}`;
    let direction: 'low' | 'high' | null = null;
    if (r.low !== undefined && value < r.low) direction = 'low';
    else if (r.high !== undefined && value > r.high) direction = 'high';
    if (!direction) continue;
    const feverYoungInfant = r.key === 'temp' && direction === 'high' && value >= 38 && ageMonths < 3;
    const hypotension = r.key === 'systolic' && direction === 'low';
    const severity = feverYoungInfant || hypotension ? 'critical' : 'important';
    const word = direction === 'low' ? ['منخفض', 'low'] : ['مرتفع', 'high'];
    let en = `${r.en} ${word[1]} for a ${bandName}: ${value} ${r.unit} (normal ${rangeText})`;
    let ar = `${r.ar} ${word[0]} لعمر ${bandAr}: ${value} ${r.unit} (الطبيعي ${rangeText})`;
    if (feverYoungInfant) {
      en = `Fever in an infant under 3 months: ${value} °C`;
      ar = `حرارة لدى رضيع أقل من 3 أشهر: ${value} °م`;
    } else if (hypotension) {
      en = `Hypotension for age: systolic ${value} mmHg (below ${r.low})`;
      ar = `هبوط ضغط بالنسبة للعمر: الانقباضي ${value} (أقل من ${r.low})`;
    }
    flags.push({ key: r.key, value, direction, severity, ar, en, rangeText, source: feverYoungInfant ? NICE_FEVER : r.source, version: VITAL_RANGES_VERSION });
  }
  return flags;
}
