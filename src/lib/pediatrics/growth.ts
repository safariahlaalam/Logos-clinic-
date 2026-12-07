// src/lib/pediatrics/growth.ts
// Exact age, WHO Child Growth Standards z-scores/percentiles (0-60 months) and the
// facts behind the growth storyteller. Data: src/lib/pediatrics/who-lms.json
// (built by scripts/growth/build-who-lms.mjs from the official WHO tables).

import whoLms from './who-lms.json';
import type { GrowthMeasurement } from '@/types/clinic-platform';

export type Sex = 'male' | 'female';
export type ChartIndicator = 'weight' | 'lengthHeight' | 'head';

type LmsRow = [ageMonths: number, L: number, M: number, S: number];
const SERIES = whoLms.series as Record<'weight' | 'length' | 'height' | 'head', Record<'boys' | 'girls', LmsRow[]>>;

export const WHO_MAX_MONTHS = 60;
const DAYS_PER_MONTH = 30.4375;

// ---------------------------------------------------------------- age

function parseDate(iso: string): Date {
  return new Date(`${iso}T00:00:00Z`);
}

export function ageInDays(dateOfBirth: string, on: string): number {
  return Math.round((parseDate(on).getTime() - parseDate(dateOfBirth).getTime()) / 86_400_000);
}

export function ageInMonths(dateOfBirth: string, on: string): number {
  return ageInDays(dateOfBirth, on) / DAYS_PER_MONTH;
}

/** Calendar age split into years, months and days. */
export function exactAge(dateOfBirth: string, on: string): { years: number; months: number; days: number } {
  const b = parseDate(dateOfBirth);
  const t = parseDate(on);
  let years = t.getUTCFullYear() - b.getUTCFullYear();
  let months = t.getUTCMonth() - b.getUTCMonth();
  let days = t.getUTCDate() - b.getUTCDate();
  if (days < 0) {
    months -= 1;
    days += new Date(Date.UTC(t.getUTCFullYear(), t.getUTCMonth(), 0)).getUTCDate();
  }
  if (months < 0) {
    years -= 1;
    months += 12;
  }
  return { years, months, days };
}

export function formatExactAge(dateOfBirth: string, on: string, isAr: boolean): string {
  const { years, months, days } = exactAge(dateOfBirth, on);
  if (isAr) {
    const parts = [];
    if (years) parts.push(`${years} سنة`);
    if (months) parts.push(`${months} شهر`);
    parts.push(`${days} يوم`);
    return parts.join(' و');
  }
  const parts = [];
  if (years) parts.push(`${years} y`);
  if (months) parts.push(`${months} m`);
  parts.push(`${days} d`);
  return parts.join(' ');
}

/**
 * Age corrected for prematurity (born before 37 weeks), used for growth and
 * development until 24 months of corrected age.
 */
export function correctedAgeMonths(chronologicalMonths: number, gestationalAgeWeeks?: number): number {
  if (!gestationalAgeWeeks || gestationalAgeWeeks >= 37) return chronologicalMonths;
  const corrected = chronologicalMonths - ((40 - gestationalAgeWeeks) * 7) / DAYS_PER_MONTH;
  return corrected < 24 ? Math.max(0, corrected) : chronologicalMonths;
}

// ---------------------------------------------------------------- LMS

function seriesFor(indicator: ChartIndicator, sex: Sex, ageMonths: number): LmsRow[] {
  const key = sex === 'male' ? 'boys' : 'girls';
  if (indicator === 'weight') return SERIES.weight[key];
  if (indicator === 'head') return SERIES.head[key];
  return ageMonths < 24 ? SERIES.length[key] : SERIES.height[key];
}

/** L, M, S at an exact age in months (linear interpolation between monthly rows). */
export function lmsAt(indicator: ChartIndicator, sex: Sex, ageMonths: number): { L: number; M: number; S: number } | null {
  if (ageMonths < 0 || ageMonths > WHO_MAX_MONTHS) return null;
  const rows = seriesFor(indicator, sex, ageMonths);
  const first = rows[0][0];
  const idx = Math.min(rows.length - 2, Math.max(0, Math.floor(ageMonths - first)));
  const [a0, L0, M0, S0] = rows[idx];
  const [a1, L1, M1, S1] = rows[idx + 1];
  const t = Math.min(1, Math.max(0, (ageMonths - a0) / (a1 - a0)));
  return { L: L0 + (L1 - L0) * t, M: M0 + (M1 - M0) * t, S: S0 + (S1 - S0) * t };
}

function valueAtZ({ L, M, S }: { L: number; M: number; S: number }, z: number): number {
  return L === 0 ? M * Math.exp(S * z) : M * Math.pow(1 + L * S * z, 1 / L);
}

/**
 * WHO z-score. For weight and head circumference WHO restricts the LMS curve
 * beyond +/-3 SD (fixed SD distance between the 2 and 3 SD curves).
 */
export function zScore(indicator: ChartIndicator, sex: Sex, ageMonths: number, value: number): number | null {
  const lms = lmsAt(indicator, sex, ageMonths);
  if (!lms || !(value > 0)) return null;
  const { L, M, S } = lms;
  const z = L === 0 ? Math.log(value / M) / S : (Math.pow(value / M, L) - 1) / (L * S);
  if (indicator === 'lengthHeight' || Math.abs(z) <= 3) return z;
  if (z > 3) {
    const sd3 = valueAtZ(lms, 3);
    return 3 + (value - sd3) / (sd3 - valueAtZ(lms, 2));
  }
  const sd3n = valueAtZ(lms, -3);
  return -3 + (value - sd3n) / (valueAtZ(lms, -2) - sd3n);
}

/** Standard normal CDF (Abramowitz-Stegun 7.1.26), as a percentile 0-100. */
export function zToPercentile(z: number): number {
  const t = 1 / (1 + 0.3275911 * Math.abs(z) / Math.SQRT2);
  const erf = 1 - (((((1.061405429 * t - 1.453152027) * t) + 1.421413741) * t - 0.284496736) * t + 0.254829592) * t * Math.exp(-(z * z) / 2);
  const p = z >= 0 ? (1 + erf) / 2 : (1 - erf) / 2;
  return Math.min(99.99, Math.max(0.01, p * 100));
}

/** Centile lines drawn on the chart (WHO: 3rd, 15th, 50th, 85th, 97th). */
export const CENTILE_LINES = [
  { label: '3', z: -1.881 },
  { label: '15', z: -1.036 },
  { label: '50', z: 0 },
  { label: '85', z: 1.036 },
  { label: '97', z: 1.881 },
];

export function centileCurve(indicator: ChartIndicator, sex: Sex, z: number, fromMonths: number, toMonths: number, step = 0.5): Array<[number, number]> {
  const pts: Array<[number, number]> = [];
  for (let a = Math.max(0, fromMonths); a <= Math.min(WHO_MAX_MONTHS, toMonths) + 1e-9; a += step) {
    const lms = lmsAt(indicator, sex, a);
    if (lms) pts.push([a, valueAtZ(lms, z)]);
  }
  return pts;
}

export function measurementValue(m: GrowthMeasurement, indicator: ChartIndicator): number | undefined {
  if (indicator === 'weight') return m.weightKg;
  if (indicator === 'head') return m.headCircumferenceCm;
  return m.lengthOrHeightCm;
}

/**
 * WHO: length (lying) under 24 months, height (standing) from 24 months. Standing
 * height is on average 0.7 cm less than lying length; adjust when the method used
 * does not match the age.
 */
export function adjustedLengthHeight(m: GrowthMeasurement, ageMonths: number): number | undefined {
  const v = m.lengthOrHeightCm;
  if (v === undefined || !m.lengthOrHeightMethod) return v;
  if (ageMonths < 24 && m.lengthOrHeightMethod === 'height') return v + 0.7;
  if (ageMonths >= 24 && m.lengthOrHeightMethod === 'length') return v - 0.7;
  return v;
}

// ---------------------------------------------------------------- story

export interface GrowthStoryPoint {
  measurement: GrowthMeasurement;
  ageMonths: number; // corrected when applicable
  value: number;
  z: number | null;
  percentile: number | null;
}

export type StoryTone = 'steady' | 'rising' | 'falling' | 'alert' | 'info';

export interface StoryChapter {
  point: GrowthStoryPoint;
  tone: StoryTone;
  textEn: string;
  textAr: string;
}

const INDICATOR_WORDS: Record<ChartIndicator, { en: string; ar: string; unit: string; unitAr: string }> = {
  weight: { en: 'weight', ar: 'الوزن', unit: 'kg', unitAr: 'كغ' },
  lengthHeight: { en: 'length/height', ar: 'الطول', unit: 'cm', unitAr: 'سم' },
  head: { en: 'head circumference', ar: 'محيط الرأس', unit: 'cm', unitAr: 'سم' },
};

function ageWords(months: number, isAr: boolean): string {
  if (months < 1) {
    const d = Math.round(months * DAYS_PER_MONTH);
    return isAr ? `${d} يوم` : `${d} days`;
  }
  if (months < 24) {
    const m = Math.round(months * 10) / 10;
    return isAr ? `${m} شهر` : `${m} months`;
  }
  const y = Math.floor(months / 12);
  const m = Math.round(months - y * 12);
  return isAr ? `${y} سنة${m ? ` و${m} شهر` : ''}` : `${y} y${m ? ` ${m} m` : ''}`;
}

function pctWords(p: number, isAr: boolean): string {
  const n = Math.round(p);
  const r = p < 1 ? '<1' : p > 99 ? '>99' : String(n);
  if (isAr) return `المئين ${r}`;
  if (p < 1 || p > 99) return `the ${r} percentile`;
  const suffix = n % 100 >= 11 && n % 100 <= 13 ? 'th' : ['th', 'st', 'nd', 'rd'][n % 10] || 'th';
  return `the ${r}${suffix} percentile`;
}

export function buildGrowthStory(params: {
  measurements: GrowthMeasurement[];
  dateOfBirth: string;
  sex: Sex;
  indicator: ChartIndicator;
  gestationalAgeWeeks?: number;
  childName?: string;
}): { points: GrowthStoryPoint[]; chapters: StoryChapter[] } {
  const { measurements, dateOfBirth, sex, indicator, gestationalAgeWeeks } = params;
  const name = params.childName?.split(' ')[0] || '';
  const w = INDICATOR_WORDS[indicator];

  const points: GrowthStoryPoint[] = [];
  for (const m of [...measurements].sort((a, b) => a.measuredOn.localeCompare(b.measuredOn))) {
    const chrono = ageInMonths(dateOfBirth, m.measuredOn);
    if (chrono < 0) continue;
    const age = correctedAgeMonths(chrono, gestationalAgeWeeks);
    const raw = indicator === 'lengthHeight' ? adjustedLengthHeight(m, age) : measurementValue(m, indicator);
    if (raw === undefined) continue;
    const z = zScore(indicator, sex, age, raw);
    points.push({ measurement: m, ageMonths: age, value: raw, z, percentile: z === null ? null : zToPercentile(z) });
  }

  const chapters: StoryChapter[] = points.map((pt, i) => {
    const ageEn = ageWords(pt.ageMonths, false);
    const ageAr = ageWords(pt.ageMonths, true);
    const valEn = `${pt.value} ${w.unit}`;
    const valAr = `${pt.value} ${w.unitAr}`;
    const who = pt.percentile === null
      ? { en: ' (beyond the WHO 0-5 year standard, so no percentile)', ar: ' (خارج معيار منظمة الصحة العالمية 0-5 سنوات، لذا لا يُحسب مئين)' }
      : { en: `, around ${pctWords(pt.percentile, false)} (z ${pt.z!.toFixed(1)})`, ar: `، حول ${pctWords(pt.percentile, true)} (z ${pt.z!.toFixed(1)})` };

    let tone: StoryTone = 'info';
    let extraEn = '';
    let extraAr = '';
    if (pt.z !== null && Math.abs(pt.z) > 2) {
      tone = 'alert';
      extraEn = pt.z > 2 ? ' This is above +2 SD of the WHO standard.' : ' This is below -2 SD of the WHO standard.';
      extraAr = pt.z > 2 ? ' هذا أعلى من +2 انحراف معياري لمعيار منظمة الصحة العالمية.' : ' هذا أقل من -2 انحراف معياري لمعيار منظمة الصحة العالمية.';
    }

    const prev = points[i - 1];
    if (!prev) {
      return {
        point: pt,
        tone,
        textEn: `${name ? `${name}'s` : 'The'} story starts at ${ageEn}: ${w.en} ${valEn}${who.en}.${extraEn}`,
        textAr: `تبدأ قصة ${name || 'الطفل'} بعمر ${ageAr}: ${w.ar} ${valAr}${who.ar}.${extraAr}`,
      };
    }

    const delta = Math.round((pt.value - prev.value) * 100) / 100;
    const span = pt.ageMonths - prev.ageMonths;
    const deltaEn = `${delta >= 0 ? '+' : ''}${delta} ${w.unit} in ${ageWords(span, false)}`;
    const deltaAr = `${delta >= 0 ? '+' : ''}${delta} ${w.unitAr} خلال ${ageWords(span, true)}`;

    let trendEn = '';
    let trendAr = '';
    if (pt.z !== null && prev.z !== null) {
      const dz = pt.z - prev.z;
      // Crossing two major centile lines is about 1.34 SD (e.g. 50th to below 15th and 3rd).
      if (dz <= -1.34) {
        tone = 'alert';
        trendEn = ' The curve dropped across two major centile lines since the last visit; worth reviewing feeding, illness and measurement technique.';
        trendAr = ' انخفض المنحنى عبر خطين مئويين رئيسيين منذ الزيارة السابقة؛ يُستحسن مراجعة التغذية والأمراض ودقة القياس.';
      } else if (dz >= 1.34) {
        tone = tone === 'alert' ? 'alert' : 'rising';
        trendEn = ' The curve rose across two major centile lines since the last visit.';
        trendAr = ' ارتفع المنحنى عبر خطين مئويين رئيسيين منذ الزيارة السابقة.';
      } else if (dz <= -0.67) {
        tone = tone === 'alert' ? 'alert' : 'falling';
        trendEn = ' It moved down about one centile band; keep an eye on the next visit.';
        trendAr = ' نزل بمقدار شريحة مئوية واحدة تقريباً؛ تُتابع في الزيارة القادمة.';
      } else if (dz >= 0.67) {
        tone = tone === 'alert' ? 'alert' : 'rising';
        trendEn = ' It moved up about one centile band.';
        trendAr = ' صعد بمقدار شريحة مئوية واحدة تقريباً.';
      } else {
        tone = tone === 'alert' ? 'alert' : 'steady';
        trendEn = ' Still following the same curve.';
        trendAr = ' ما زال يسير على المنحنى نفسه.';
      }
    }
    if (indicator === 'weight' && delta < 0) {
      tone = 'alert';
      trendEn += ' Weight went down between visits.';
      trendAr += ' نقص الوزن بين الزيارتين.';
    }

    return {
      point: pt,
      tone,
      textEn: `At ${ageEn}: ${valEn} (${deltaEn})${who.en}.${trendEn}${extraEn}`,
      textAr: `بعمر ${ageAr}: ${valAr} (${deltaAr})${who.ar}.${trendAr}${extraAr}`,
    };
  });

  return { points, chapters };
}
