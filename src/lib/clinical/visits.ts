// Signed visits, lab results and the patient timeline. Pure: no I/O, shared
// by the clinic store, the route and the screens.
//
// * "Finish visit" turns the working draft into a signed visit. A signed
//   visit is never edited in place: a correction adds a new version with a
//   reason, and every version is kept.
// * Vitals are stored as numbers per visit; lab results are entered as values
//   with their own reference range and flagged against it.
// * Significant changes are found by fixed rules, never by AI.

import type { ClinicalEncounterDraft } from '@/lib/lan-sync-store';
import type { StoredReview } from '@/lib/clinical/pre-rx-review';

export type VisitContent = Omit<ClinicalEncounterDraft, 'patientId' | 'appointmentId' | 'updatedAt' | 'amendsVisitId'>;

export interface MeasuredVitals {
  systolic?: number;
  diastolic?: number;
  hr?: number;
  temp?: number;
  spo2?: number;
  weightKg?: number;
  rbs?: number;
  /** Breathing rate, per minute. */
  rr?: number;
}

export interface VisitVersion {
  version: number;
  signedAt: string;
  signedBy: string;
  /** Why the visit was corrected (every version after the first). */
  reason?: string;
  content: VisitContent;
  vitals: MeasuredVitals;
  /** The patient's allergies and chronic conditions when this version was signed. */
  allergies: string[];
  chronicConditions: string[];
  /** The 11-point review shown at signing and the reasons given for critical findings. */
  review?: StoredReview;
}

export interface SignedVisit {
  id: string;
  patientId: string;
  appointmentId?: string;
  /** YYYY-MM-DD the visit took place (first signature). */
  date: string;
  versions: VisitVersion[];
}

export interface LabResult {
  id: string;
  patientId: string;
  test: string;
  value: number;
  unit: string;
  refLow?: number;
  refHigh?: number;
  /** YYYY-MM-DD the sample was taken or the report dated. */
  date: string;
  enteredAt: string;
  enteredBy: string;
  /** Read from a report file (the file itself is not kept): its name and SHA-256. */
  source?: { fileName: string; sha256: string };
  /** Results are never deleted: a wrong entry is marked with a reason. */
  voided?: { at: string; by: string; reason: string };
}

export type VisitErrorCode = 'INVALID' | 'EMPTY' | 'NOT_FOUND' | 'ALREADY_SIGNED' | 'REASON_REQUIRED' | 'NO_CHANGE' | 'REVIEW_REQUIRED';

export class VisitError extends Error {
  constructor(
    public code: VisitErrorCode,
    message: string
  ) {
    super(message);
    this.name = 'VisitError';
  }
}

export function isVisitError(e: unknown): e is VisitError {
  return e instanceof VisitError || (e instanceof Error && e.name === 'VisitError');
}

function bad(message: string, code: VisitErrorCode = 'INVALID'): never {
  throw new VisitError(code, message);
}

const ID_RE = /^[A-Za-z0-9_.:-]{1,80}$/;
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

function text(v: unknown, max: number): string {
  return typeof v === 'string' ? v.trim().slice(0, max) : '';
}

function list(v: unknown, maxItems: number, maxLen: number): string[] {
  if (!Array.isArray(v)) return [];
  return v.map((x) => text(x, maxLen)).filter(Boolean).slice(0, maxItems);
}

function validDate(v: unknown): string | null {
  if (typeof v !== 'string' || !DATE_RE.test(v)) return null;
  const d = new Date(`${v}T00:00:00Z`);
  return Number.isNaN(d.getTime()) || d.toISOString().slice(0, 10) !== v ? null : v;
}

function daysBetween(a: string, b: string): number {
  return Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / 86_400_000);
}

/* ------------------------------ content ------------------------------ */

/** Cleans a draft sent by a browser into the content that gets signed. */
export function normalizeVisitContent(raw: unknown): VisitContent {
  if (!raw || typeof raw !== 'object') bad('Visit content is missing.');
  const r = raw as Record<string, unknown>;
  const v = (r.vitals ?? {}) as Record<string, unknown>;
  const inv = (r.investigations ?? {}) as Record<string, unknown>;
  const urgency = r.referralUrgency === 'urgent' || r.referralUrgency === 'emergency' ? r.referralUrgency : 'routine';
  const rx = Array.isArray(r.prescriptionItems) ? r.prescriptionItems.slice(0, 40) : [];
  const content: VisitContent = {
    chiefComplaint: text(r.chiefComplaint, 2000),
    historyOfPresentIllness: text(r.historyOfPresentIllness, 8000),
    pastMedicalHistory: text(r.pastMedicalHistory, 4000),
    vitals: {
      bp: text(v.bp, 20),
      hr: text(v.hr, 10),
      temp: text(v.temp, 10),
      spo2: text(v.spo2, 10),
      weightKg: text(v.weightKg, 10),
      ...(text(v.rbs, 10) ? { rbs: text(v.rbs, 10) } : {}),
      ...(text(v.rr, 10) ? { rr: text(v.rr, 10) } : {}),
    },
    examinationNotes: text(r.examinationNotes, 8000),
    investigations: {
      lab: list(inv.lab, 60, 120),
      radiology: list(inv.radiology, 30, 120),
      histopathology: list(inv.histopathology, 20, 120),
      procedures: list(inv.procedures, 20, 120),
      notes: text(inv.notes, 2000),
      ...(Array.isArray(inv.urgent) ? { urgent: list(inv.urgent, 60, 120) } : {}),
    },
    diagnosisPrimary: text(r.diagnosisPrimary, 300),
    diagnosisIcd10: text(r.diagnosisIcd10, 20),
    differentialDiagnosis: text(r.differentialDiagnosis, 2000),
    ...(text(r.clinicalAdvice, 4000) ? { clinicalAdvice: text(r.clinicalAdvice, 4000) } : {}),
    prescriptionItems: rx
      .filter((x): x is Record<string, unknown> => Boolean(x) && typeof x === 'object')
      .map((x, i) => ({
        id: text(x.id, 80) || `rx-${i + 1}`,
        drugName: text(x.drugName, 200),
        ...(text(x.genericName, 200) ? { genericName: text(x.genericName, 200) } : {}),
        dosage: text(x.dosage, 200),
        frequency: text(x.frequency, 120),
        duration: text(x.duration, 120),
        instructions: text(x.instructions, 500),
      }))
      .filter((x) => x.drugName),
    referralTo: text(r.referralTo, 200),
    referralUrgency: urgency,
    referralReason: text(r.referralReason, 2000),
    ...(text(r.referralClinicalSummary, 4000) ? { referralClinicalSummary: text(r.referralClinicalSummary, 4000) } : {}),
  };
  return content;
}

/** True when nothing clinical has been written yet. */
export function isEmptyContent(c: VisitContent): boolean {
  return !(
    c.chiefComplaint ||
    c.historyOfPresentIllness ||
    c.examinationNotes ||
    c.diagnosisPrimary ||
    c.prescriptionItems.length ||
    Object.values(c.vitals).some(Boolean)
  );
}

/* ------------------------------ vitals ------------------------------ */

/** Plausible limits: a value outside them is a typing error, not a reading. */
const VITAL_LIMITS: Record<keyof MeasuredVitals, [number, number]> = {
  systolic: [50, 260],
  diastolic: [30, 160],
  hr: [20, 250],
  temp: [30, 45],
  spo2: [50, 100],
  weightKg: [0.3, 350],
  rbs: [20, 1000],
  rr: [4, 120],
};

export const VITAL_LABEL: Record<keyof MeasuredVitals, [string, string, string]> = {
  systolic: ['الضغط الانقباضي', 'Systolic BP', 'mmHg'],
  diastolic: ['الضغط الانبساطي', 'Diastolic BP', 'mmHg'],
  hr: ['النبض', 'Heart rate', 'bpm'],
  temp: ['الحرارة', 'Temperature', '°C'],
  spo2: ['تشبع الأوكسجين', 'SpO₂', '%'],
  weightKg: ['الوزن', 'Weight', 'kg'],
  rbs: ['سكر الدم العشوائي', 'Random blood sugar', 'mg/dL'],
  rr: ['التنفس', 'Breathing rate', '/min'],
};

function num(s: string | undefined): number | null {
  if (!s) return null;
  const t = s.replace(/[٠-٩]/g, (d) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d))).replace(',', '.').trim();
  if (!/^\d+(\.\d+)?$/.test(t)) return NaN;
  return Number(t);
}

/**
 * Reads the typed vitals into numbers. Returns the fields that could not be
 * read or are outside plausible limits, so signing can stop and name them.
 */
export function parseVitals(v: ClinicalEncounterDraft['vitals']): { vitals: MeasuredVitals; invalid: Array<keyof MeasuredVitals> } {
  const out: MeasuredVitals = {};
  const invalid: Array<keyof MeasuredVitals> = [];
  const put = (key: keyof MeasuredVitals, value: number | null) => {
    if (value === null) return;
    const [lo, hi] = VITAL_LIMITS[key];
    if (Number.isNaN(value) || value < lo || value > hi) invalid.push(key);
    else out[key] = value;
  };
  const bp = (v.bp || '').trim();
  if (bp) {
    const m = bp.replace(/[٠-٩]/g, (d) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d))).match(/^(\d{2,3})\s*[/\\-]\s*(\d{2,3})$/);
    if (!m) invalid.push('systolic', 'diastolic');
    else {
      put('systolic', Number(m[1]));
      put('diastolic', Number(m[2]));
      if (out.systolic !== undefined && out.diastolic !== undefined && out.diastolic >= out.systolic) {
        delete out.systolic;
        delete out.diastolic;
        invalid.push('systolic', 'diastolic');
      }
    }
  }
  put('hr', num(v.hr));
  put('temp', num(v.temp));
  put('spo2', num(v.spo2));
  put('weightKg', num(v.weightKg));
  put('rbs', num(v.rbs));
  put('rr', num(v.rr));
  return { vitals: out, invalid: Array.from(new Set(invalid)) };
}

/* ------------------------------ visits ------------------------------ */

export function latestVersion(v: SignedVisit): VisitVersion {
  return v.versions[v.versions.length - 1];
}

/** A patient's signed visits, newest first. */
export function patientVisits(visits: SignedVisit[], patientId: string): SignedVisit[] {
  return visits
    .filter((v) => v.patientId === patientId)
    .sort((a, b) => (a.date === b.date ? latestVersion(b).signedAt.localeCompare(latestVersion(a).signedAt) : b.date.localeCompare(a.date)));
}

interface PatientFacts {
  allergies: string[];
  chronicConditions: string[];
}

function makeVersion(version: number, content: VisitContent, patient: PatientFacts, by: string, now: string, reason?: string, review?: StoredReview): VisitVersion {
  const { vitals, invalid } = parseVitals(content.vitals);
  if (invalid.length) bad(`Check these vitals: ${invalid.join(', ')}.`);
  return {
    version,
    signedAt: now,
    signedBy: by,
    ...(reason ? { reason } : {}),
    content,
    vitals,
    allergies: [...patient.allergies],
    chronicConditions: [...patient.chronicConditions],
    ...(review ? { review } : {}),
  };
}

export interface SignInput {
  id: string;
  patientId: string;
  appointmentId?: string;
  content: VisitContent;
  patient: PatientFacts;
  date: string;
  review?: StoredReview;
}

/** Signs a new visit. One signed visit per appointment; later changes are corrections. */
export function signVisit(visits: SignedVisit[], input: SignInput, by: string, now: string): SignedVisit[] {
  if (!ID_RE.test(input.id) || !ID_RE.test(input.patientId)) bad('Visit ids are invalid.');
  if (input.appointmentId && !ID_RE.test(input.appointmentId)) bad('Appointment id is invalid.');
  if (!validDate(input.date)) bad('Visit date is invalid.');
  if (isEmptyContent(input.content)) bad('Nothing has been written for this visit yet.', 'EMPTY');
  if (input.appointmentId && visits.some((v) => v.appointmentId === input.appointmentId)) {
    bad('This appointment already has a signed visit. Use a correction instead.', 'ALREADY_SIGNED');
  }
  const visit: SignedVisit = {
    id: input.id,
    patientId: input.patientId,
    ...(input.appointmentId ? { appointmentId: input.appointmentId } : {}),
    date: input.date,
    versions: [makeVersion(1, input.content, input.patient, by, now, undefined, input.review)],
  };
  return [...visits, visit];
}

/** Adds a corrected version with its reason. Earlier versions stay as they were. */
export function amendVisit(
  visits: SignedVisit[],
  input: { visitId: string; content: VisitContent; reason: string; patient: PatientFacts; review?: StoredReview },
  by: string,
  now: string
): SignedVisit[] {
  const i = visits.findIndex((v) => v.id === input.visitId);
  if (i < 0) bad('Visit not found.', 'NOT_FOUND');
  const reason = input.reason.trim().slice(0, 500);
  if (reason.length < 3) bad('Write why the visit is being corrected.', 'REASON_REQUIRED');
  const visit = visits[i];
  if (JSON.stringify(latestVersion(visit).content) === JSON.stringify(input.content)) bad('Nothing was changed.', 'NO_CHANGE');
  if (isEmptyContent(input.content)) bad('A correction cannot empty the visit.', 'EMPTY');
  const next: SignedVisit = {
    ...visit,
    versions: [...visit.versions, makeVersion(visit.versions.length + 1, input.content, input.patient, by, now, reason, input.review)],
  };
  return visits.map((v, j) => (j === i ? next : v));
}

/* ------------------------------ labs ------------------------------ */

export type LabFlag = 'high' | 'low' | 'normal' | 'no_range';

export function labFlag(r: Pick<LabResult, 'value' | 'refLow' | 'refHigh'>): LabFlag {
  if (r.refLow === undefined && r.refHigh === undefined) return 'no_range';
  if (r.refHigh !== undefined && r.value > r.refHigh) return 'high';
  if (r.refLow !== undefined && r.value < r.refLow) return 'low';
  return 'normal';
}

/** Same test, however it was typed ("HbA1c", "hba1c ", "HBA1C"). */
export function labKey(test: string): string {
  return test.trim().toLowerCase().replace(/\s+/g, ' ');
}

export type LabInput = Omit<LabResult, 'enteredAt' | 'enteredBy' | 'voided'>;

function optNumber(v: unknown): number | undefined {
  if (v === undefined || v === null || v === '') return undefined;
  const n = typeof v === 'number' ? v : Number(String(v).replace(',', '.'));
  return Number.isFinite(n) ? n : NaN;
}

export function normalizeLabInput(raw: unknown, today: string): LabInput {
  if (!raw || typeof raw !== 'object') bad('Lab result is missing.');
  const r = raw as Record<string, unknown>;
  const id = text(r.id, 80);
  const patientId = text(r.patientId, 80);
  if (!ID_RE.test(id) || !ID_RE.test(patientId)) bad('Lab result ids are invalid.');
  const test = text(r.test, 80);
  if (!test) bad('Write the test name.');
  const value = optNumber(r.value);
  if (value === undefined || Number.isNaN(value)) bad('The result must be a number.');
  const refLow = optNumber(r.refLow);
  const refHigh = optNumber(r.refHigh);
  if (Number.isNaN(refLow) || Number.isNaN(refHigh)) bad('The reference range must be numbers.');
  if (refLow !== undefined && refHigh !== undefined && refLow >= refHigh) bad('The lower limit must be below the upper limit.');
  const date = validDate(r.date) ?? bad('Result date is invalid.');
  if (date > today) bad('Result date is in the future.');
  if (daysBetween(date, today) > 365 * 50) bad('Result date is too far in the past.');
  let source: LabResult['source'];
  if (r.source && typeof r.source === 'object') {
    const s = r.source as Record<string, unknown>;
    const sha256 = text(s.sha256, 64).toLowerCase();
    if (!/^[0-9a-f]{64}$/.test(sha256)) bad('The report fingerprint is invalid.');
    source = { fileName: text(s.fileName, 120) || 'report', sha256 };
  }
  return {
    id,
    patientId,
    test,
    value: value as number,
    unit: text(r.unit, 20),
    ...(refLow !== undefined ? { refLow } : {}),
    ...(refHigh !== undefined ? { refHigh } : {}),
    date,
    ...(source ? { source } : {}),
  };
}

export function addLabResult(labs: LabResult[], input: LabInput, by: string, now: string): LabResult[] {
  if (labs.some((l) => l.id === input.id)) return labs; // a retried request
  return [...labs, { ...input, enteredAt: now, enteredBy: by }];
}

export function voidLabResult(labs: LabResult[], id: string, reason: string, by: string, now: string): LabResult[] {
  const r = reason.trim().slice(0, 300);
  if (r.length < 3) bad('Write why this result is wrong.', 'REASON_REQUIRED');
  const i = labs.findIndex((l) => l.id === id);
  if (i < 0) bad('Lab result not found.', 'NOT_FOUND');
  if (labs[i].voided) return labs;
  return labs.map((l, j) => (j === i ? { ...l, voided: { at: now, by, reason: r } } : l));
}

/** Active (not voided) results of one patient, oldest first. */
export function patientLabs(labs: LabResult[], patientId: string): LabResult[] {
  return labs
    .filter((l) => l.patientId === patientId && !l.voided)
    .sort((a, b) => (a.date === b.date ? a.enteredAt.localeCompare(b.enteredAt) : a.date.localeCompare(b.date)));
}

/* ------------------------------ trends ------------------------------ */

export interface TrendPoint {
  date: string;
  value: number;
  refLow?: number;
  refHigh?: number;
  /** The visit or lab result it came from. */
  sourceId: string;
}

export function vitalSeries(visits: SignedVisit[], patientId: string, key: keyof MeasuredVitals): TrendPoint[] {
  return patientVisits(visits, patientId)
    .reverse()
    .flatMap((v) => {
      const value = latestVersion(v).vitals[key];
      return value === undefined ? [] : [{ date: v.date, value, sourceId: v.id }];
    });
}

export function labSeries(labs: LabResult[], patientId: string, test: string): TrendPoint[] {
  const k = labKey(test);
  return patientLabs(labs, patientId)
    .filter((l) => labKey(l.test) === k)
    .map((l) => ({ date: l.date, value: l.value, refLow: l.refLow, refHigh: l.refHigh, sourceId: l.id }));
}

/* ------------------------------ significant changes ------------------------------ */

export type ChangeKind =
  | 'new_allergy'
  | 'new_condition'
  | 'weight_change'
  | 'vital_out_of_range'
  | 'lab_out_of_range'
  | 'lab_back_in_range'
  | 'repeated_diagnosis';

export interface SignificantChange {
  kind: ChangeKind;
  /** important: the doctor should look; info: worth knowing. */
  severity: 'important' | 'info';
  date: string;
  sourceId: string;
  ar: string;
  en: string;
}

/**
 * Adult thresholds used to flag a vital sign (age 18 and over only; children
 * get age-specific ranges in the paediatric workflow). Each is a commonly used
 * clinical cut-off, named so the doctor can judge it.
 */
export const ADULT_VITAL_RULES: Array<{
  key: keyof MeasuredVitals;
  test: (n: number) => boolean;
  ar: string;
  en: string;
}> = [
  { key: 'systolic', test: (n) => n >= 140, ar: 'ضغط انقباضي 140 أو أكثر', en: 'systolic 140 or higher' },
  { key: 'systolic', test: (n) => n < 90, ar: 'ضغط انقباضي أقل من 90', en: 'systolic below 90' },
  { key: 'diastolic', test: (n) => n >= 90, ar: 'ضغط انبساطي 90 أو أكثر', en: 'diastolic 90 or higher' },
  { key: 'hr', test: (n) => n > 100, ar: 'نبض أكثر من 100', en: 'heart rate above 100' },
  { key: 'hr', test: (n) => n < 50, ar: 'نبض أقل من 50', en: 'heart rate below 50' },
  { key: 'temp', test: (n) => n >= 38, ar: 'حرارة 38 أو أكثر', en: 'temperature 38 or higher' },
  { key: 'spo2', test: (n) => n < 94, ar: 'تشبع أوكسجين أقل من 94', en: 'SpO₂ below 94' },
];

/** Weight change between visits worth pointing out (fraction of the earlier weight). */
export const WEIGHT_CHANGE_THRESHOLD = 0.05;
/** How far back a repeated diagnosis counts, and how many earlier visits make it "repeated". */
export const REPEAT_WINDOW_DAYS = 365;
export const REPEAT_MIN_EARLIER = 2;

function norm(s: string): string {
  return s.trim().toLowerCase().replace(/\s+/g, ' ');
}

function newItems(now: string[], before: string[]): string[] {
  const seen = new Set(before.map(norm));
  return now.filter((x) => !seen.has(norm(x)));
}

/**
 * Rule-based changes across a patient's visits and lab results, newest first.
 * `isAdult` turns on the adult vital-sign thresholds.
 */
export function significantChanges(visits: SignedVisit[], labs: LabResult[], patientId: string, isAdult: boolean): SignificantChange[] {
  const out: SignificantChange[] = [];
  const chron = patientVisits(visits, patientId).reverse();

  chron.forEach((visit, i) => {
    const cur = latestVersion(visit);
    const prev = i > 0 ? latestVersion(chron[i - 1]) : null;
    const prevVisit = i > 0 ? chron[i - 1] : null;
    if (prev) {
      for (const a of newItems(cur.allergies, prev.allergies)) {
        out.push({ kind: 'new_allergy', severity: 'important', date: visit.date, sourceId: visit.id, ar: `حساسية جديدة: ${a}`, en: `New allergy: ${a}` });
      }
      for (const c of newItems(cur.chronicConditions, prev.chronicConditions)) {
        out.push({ kind: 'new_condition', severity: 'info', date: visit.date, sourceId: visit.id, ar: `مرض مزمن جديد: ${c}`, en: `New chronic condition: ${c}` });
      }
    }
    // Weight: against the most recent earlier visit that has a weight, within a year.
    const w = cur.vitals.weightKg;
    if (w !== undefined) {
      for (let j = i - 1; j >= 0; j--) {
        const pw = latestVersion(chron[j]).vitals.weightKg;
        if (pw === undefined) continue;
        if (daysBetween(chron[j].date, visit.date) <= 365 && Math.abs(w - pw) / pw >= WEIGHT_CHANGE_THRESHOLD) {
          const d = ((w - pw) / pw) * 100;
          const pct = Math.sign(d) * Math.round(Math.abs(d));
          out.push({
            kind: 'weight_change',
            severity: 'important',
            date: visit.date,
            sourceId: visit.id,
            ar: `تغير الوزن ${pct > 0 ? '+' : ''}${pct}% (${pw} ← ${w} كغ منذ ${chron[j].date})`,
            en: `Weight changed ${pct > 0 ? '+' : ''}${pct}% (${pw} → ${w} kg since ${chron[j].date})`,
          });
        }
        break;
      }
    }
    if (isAdult) {
      for (const rule of ADULT_VITAL_RULES) {
        const n = cur.vitals[rule.key];
        if (n === undefined || !rule.test(n)) continue;
        const p = prev?.vitals[rule.key];
        const still = p !== undefined && rule.test(p);
        const [lAr, lEn, unit] = VITAL_LABEL[rule.key];
        out.push({
          kind: 'vital_out_of_range',
          severity: still ? 'info' : 'important',
          date: visit.date,
          sourceId: visit.id,
          ar: `${still ? 'ما زال' : 'خارج الحد'}: ${lAr} ${n} ${unit} (${rule.ar})`,
          en: `${still ? 'Still' : 'Out of range'}: ${lEn} ${n} ${unit} (${rule.en})`,
        });
      }
    }
    const dx = norm(cur.content.diagnosisPrimary);
    if (dx && prevVisit) {
      const earlier = chron
        .slice(0, i)
        .filter((v) => norm(latestVersion(v).content.diagnosisPrimary) === dx && daysBetween(v.date, visit.date) <= REPEAT_WINDOW_DAYS);
      if (earlier.length >= REPEAT_MIN_EARLIER) {
        out.push({
          kind: 'repeated_diagnosis',
          severity: 'info',
          date: visit.date,
          sourceId: visit.id,
          ar: `التشخيص نفسه للمرة ${earlier.length + 1} خلال سنة: ${cur.content.diagnosisPrimary}`,
          en: `Same diagnosis for the ${earlier.length + 1}${ordinal(earlier.length + 1)} time within a year: ${cur.content.diagnosisPrimary}`,
        });
      }
    }
  });

  const byTest = new Map<string, LabResult[]>();
  for (const l of patientLabs(labs, patientId)) {
    const k = labKey(l.test);
    byTest.set(k, [...(byTest.get(k) ?? []), l]);
  }
  for (const results of byTest.values()) {
    results.forEach((r, i) => {
      const flag = labFlag(r);
      if (flag === 'no_range') return;
      const prevFlag = i > 0 ? labFlag(results[i - 1]) : null;
      const range = `${r.refLow ?? '…'}–${r.refHigh ?? '…'}`;
      const val = `${r.test} ${r.value}${r.unit ? ` ${r.unit}` : ''}`;
      if (flag === 'normal') {
        if (prevFlag === 'high' || prevFlag === 'low') {
          out.push({ kind: 'lab_back_in_range', severity: 'info', date: r.date, sourceId: r.id, ar: `عاد ضمن المدى: ${val} (${range})`, en: `Back in range: ${val} (${range})` });
        }
        return;
      }
      const still = prevFlag === flag;
      const dirAr = flag === 'high' ? 'مرتفع' : 'منخفض';
      const dirEn = flag === 'high' ? 'High' : 'Low';
      out.push({
        kind: 'lab_out_of_range',
        severity: still ? 'info' : 'important',
        date: r.date,
        sourceId: r.id,
        ar: `${still ? 'ما زال ' : ''}${dirAr}: ${val} (المدى ${range})`,
        en: `${still ? 'Still ' : ''}${dirEn}: ${val} (range ${range})`,
      });
    });
  }

  return out.sort((a, b) => b.date.localeCompare(a.date) || (a.severity === b.severity ? 0 : a.severity === 'important' ? -1 : 1));
}

function ordinal(n: number): string {
  const s = n % 100;
  if (s >= 11 && s <= 13) return 'th';
  return ['th', 'st', 'nd', 'rd'][n % 10] ?? 'th';
}

/** Age in whole years from the date of birth, or the recorded age. Undefined when unknown. */
export function ageYears(p: { dateOfBirth?: string; age?: number; ageUnit?: 'years' | 'months' | 'days' }, today: string): number | undefined {
  if (p.dateOfBirth && validDate(p.dateOfBirth)) {
    const [y, m, d] = p.dateOfBirth.split('-').map(Number);
    const [ty, tm, td] = today.split('-').map(Number);
    return ty - y - (tm < m || (tm === m && td < d) ? 1 : 0);
  }
  if (typeof p.age !== 'number') return undefined;
  if (p.ageUnit === 'months') return Math.floor(p.age / 12);
  if (p.ageUnit === 'days') return Math.floor(p.age / 365);
  return p.age;
}
