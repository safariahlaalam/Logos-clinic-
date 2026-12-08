// The 11-point review shown before a visit is signed. Pure and deterministic:
// the same function runs in the browser (to show it) and on the clinic server
// (to refuse a signature whose critical findings were not acknowledged).
//
// Points: complaint, history, allergies, examination findings, vitals,
// working diagnosis, differential, investigations, plan, prescription safety,
// follow-up. Findings are Critical (must be acknowledged with a reason),
// Important or Optional, each with its source, reference date and certainty.

import { MEDICATION_SAFETY_ENGINE_VERSION, runMedicationSafetyEngine, type MedicationSafetyPatientContext } from '@/lib/medication-safety-engine';
import type { CopilotAlertSeverity, CopilotClinicalAlert, PrescriptionItem } from '@/types/logos';
import { parseVitals, type VisitContent } from '@/lib/clinical/visits';
import type { UnifiedPatient } from '@/types/clinic-platform';
import { childVitalFlags } from '@/lib/pediatrics/vital-ranges';

export type ReviewTier = 'critical' | 'important' | 'optional';
/** definite: a rule matched recorded data. probable: a class-level or review-level rule. insufficient_data: data is missing or the drug is not in the registry. */
export type Certainty = 'definite' | 'probable' | 'insufficient_data';

export type PointKey =
  | 'complaint'
  | 'history'
  | 'allergies'
  | 'findings'
  | 'vitals'
  | 'diagnosis'
  | 'differential'
  | 'investigations'
  | 'plan'
  | 'rx_safety'
  | 'follow_up';

export const POINT_LABEL: Record<PointKey, [string, string]> = {
  complaint: ['الشكوى', 'Complaint'],
  history: ['القصة المرضية', 'History'],
  allergies: ['الحساسية', 'Allergies'],
  findings: ['الفحص السريري', 'Examination findings'],
  vitals: ['العلامات الحيوية', 'Vitals'],
  diagnosis: ['التشخيص المبدئي', 'Working diagnosis'],
  differential: ['التشخيص التفريقي', 'Differential'],
  investigations: ['الفحوصات', 'Investigations'],
  plan: ['الخطة', 'Plan'],
  rx_safety: ['سلامة الوصفة', 'Prescription safety'],
  follow_up: ['المراجعة', 'Follow-up'],
};

export interface ReviewPoint {
  key: PointKey;
  status: 'ok' | 'missing' | 'issues' | 'none';
  ar: string;
  en: string;
}

export interface ReviewFinding {
  id: string;
  point: PointKey;
  tier: ReviewTier;
  certainty: Certainty;
  titleAr: string;
  titleEn: string;
  detailAr: string;
  detailEn: string;
  actionAr?: string;
  actionEn?: string;
  source: string;
  /** YYYY-MM-DD of the data the finding rests on, when known. */
  referenceDate?: string;
}

export interface PreRxReview {
  engineVersion: string;
  points: ReviewPoint[];
  findings: ReviewFinding[];
}

export interface ReviewPatient {
  allergies: string[];
  chronicConditions: string[];
  currentMedications: string[];
  gender?: 'male' | 'female';
  age?: number;
  ageUnit?: 'years' | 'months' | 'days';
  dateOfBirth?: string;
  weightKg?: number;
  pregnancyStatus?: 'not_applicable' | 'pregnant' | 'lactating' | 'unknown';
  renalStatus?: MedicationSafetyPatientContext['renalStatus'];
  hepaticStatus?: 'normal' | 'impaired' | 'unknown';
  /** When the patient record was last changed (ISO). */
  updatedAt?: string;
}

export interface ReviewInput {
  content: VisitContent;
  patient: ReviewPatient;
  today: string;
  followUpDate?: string;
  /** The doctor confirmed with the patient that there are no known drug allergies. */
  noKnownAllergiesConfirmed?: boolean;
}

/** The review's view of a patient record. */
export function reviewPatientOf(p: UnifiedPatient): ReviewPatient {
  return {
    allergies: p.allergies ?? [],
    chronicConditions: p.chronicConditions ?? [],
    currentMedications: p.currentMedications ?? [],
    gender: p.gender === 'male' || p.gender === 'female' ? p.gender : undefined,
    age: p.age,
    ageUnit: p.ageUnit,
    dateOfBirth: p.dateOfBirth,
    weightKg: p.weightKg,
    pregnancyStatus: p.pregnancyStatus,
    renalStatus: p.renalStatus,
    hepaticStatus: p.hepaticStatus,
    updatedAt: p.updatedAt,
  };
}

/** Stored with the signed version: what was shown and what the doctor acknowledged. */
export interface StoredReview {
  engineVersion: string;
  points: Array<{ key: PointKey; status: ReviewPoint['status'] }>;
  findings: Array<Pick<ReviewFinding, 'id' | 'tier' | 'certainty' | 'titleAr' | 'titleEn' | 'source'>>;
  acknowledgements: Array<{ findingId: string; reason: string }>;
  noKnownAllergiesConfirmed?: boolean;
}

function ageMonths(p: ReviewPatient, today: string): number | undefined {
  if (p.dateOfBirth && /^\d{4}-\d{2}-\d{2}$/.test(p.dateOfBirth)) {
    const [y, m, d] = p.dateOfBirth.split('-').map(Number);
    const [ty, tm, td] = today.split('-').map(Number);
    return (ty - y) * 12 + (tm - m) - (td < d ? 1 : 0);
  }
  if (typeof p.age !== 'number') return undefined;
  if (p.ageUnit === 'months') return p.age;
  if (p.ageUnit === 'days') return Math.floor(p.age / 30.4);
  return p.age * 12;
}

/** The engine's view of the patient for this visit. Weight from this visit's vitals first. */
export function engineContextFor(p: ReviewPatient, content: VisitContent, today: string): MedicationSafetyPatientContext {
  const months = ageMonths(p, today);
  const visitWeight = parseVitals(content.vitals).vitals.weightKg;
  return {
    ageYears: months === undefined ? undefined : months < 24 ? months : Math.floor(months / 12),
    ageUnit: months !== undefined && months < 24 ? 'months' : 'years',
    gender: p.gender,
    weightKg: visitWeight ?? p.weightKg,
    isPregnant: p.pregnancyStatus === 'pregnant' ? true : p.pregnancyStatus === 'not_applicable' || p.pregnancyStatus === 'lactating' ? false : undefined,
    isBreastfeeding: p.pregnancyStatus === 'lactating' ? true : undefined,
    renalStatus: p.renalStatus,
    hasHepaticImpairment: p.hepaticStatus === 'impaired' ? true : undefined,
    allergies: p.allergies,
    chronicDiseases: p.chronicConditions,
    currentMedications: p.currentMedications,
  };
}

const TIER: Record<CopilotAlertSeverity, ReviewTier> = {
  critical_red: 'critical',
  high_risk: 'critical',
  warning: 'important',
  caution: 'important',
  info: 'optional',
};

function fromAlert(a: CopilotClinicalAlert, input: ReviewInput, usedVisitWeight: boolean): ReviewFinding {
  const patientDate = input.patient.updatedAt?.slice(0, 10);
  const referenceDate =
    a.category === 'allergy_conflict' || a.category === 'pregnancy_lactation_risk' || a.category === 'renal_hepatic_adjustment'
      ? patientDate
      : a.category === 'pediatric_dose_error'
        ? usedVisitWeight
          ? input.today
          : patientDate
        : undefined;
  return {
    id: a.id,
    point: 'rx_safety',
    // A drug the engine does not know is never treated as safe.
    tier: a.category === 'unknown_safety_reference' ? 'important' : TIER[a.severity],
    certainty:
      a.riskClassification === 'unknown_or_insufficient_data'
        ? 'insufficient_data'
        : a.riskClassification === 'potential_interaction_review'
          ? 'probable'
          : 'definite',
    titleAr: a.titleAr,
    titleEn: a.titleEn,
    detailAr: a.messageAr,
    detailEn: a.messageEn,
    actionAr: a.recommendedActionAr,
    actionEn: a.recommendedActionEn,
    source: a.evidenceSource ?? 'LOGOS medication safety engine',
    referenceDate,
  };
}

function gap(point: PointKey, tier: ReviewTier, ar: string, en: string, detailAr: string, detailEn: string): ReviewFinding {
  return {
    id: `point-${point}`,
    point,
    tier,
    certainty: 'insufficient_data',
    titleAr: ar,
    titleEn: en,
    detailAr,
    detailEn,
    source: 'LOGOS 11-point review',
  };
}

export function preRxReview(input: ReviewInput): PreRxReview {
  const c = input.content;
  const p = input.patient;
  const hasRx = c.prescriptionItems.length > 0;
  const findings: ReviewFinding[] = [];
  const points: ReviewPoint[] = [];
  const push = (key: PointKey, status: ReviewPoint['status'], ar: string, en: string) => points.push({ key, status, ar, en });

  // 1. Complaint
  if (c.chiefComplaint) push('complaint', 'ok', c.chiefComplaint, c.chiefComplaint);
  else {
    push('complaint', 'missing', 'غير مكتوبة', 'Not written');
    findings.push(gap('complaint', 'important', 'الشكوى الرئيسية غير مكتوبة', 'Chief complaint not written', 'سبب الزيارة غير موثق.', 'The reason for the visit is not documented.'));
  }

  // 2. History
  if (c.historyOfPresentIllness || c.pastMedicalHistory) push('history', 'ok', 'مكتوبة', 'Written');
  else {
    push('history', 'missing', 'غير مكتوبة', 'Not written');
    findings.push(gap('history', 'optional', 'القصة المرضية غير مكتوبة', 'History not written', 'لا توجد قصة مرضية أو سوابق لهذه الزيارة.', 'No history of present illness or past history for this visit.'));
  }

  // 3. Allergies
  if (p.allergies.length > 0) push('allergies', 'ok', p.allergies.join('، '), p.allergies.join(', '));
  else if (input.noKnownAllergiesConfirmed) push('allergies', 'ok', 'لا حساسية معروفة (مؤكد)', 'No known allergies (confirmed)');
  else {
    push('allergies', 'missing', 'غير مسجلة', 'Not recorded');
    findings.push(
      gap(
        'allergies',
        hasRx ? 'critical' : 'important',
        'حالة الحساسية الدوائية غير مسجلة',
        'Drug allergy status not recorded',
        hasRx
          ? 'لا توجد حساسية مسجلة، ولا يُعرف إن كان المريض قد سُئل. أكّد مع المريض أنه لا توجد حساسية معروفة قبل الوصفة.'
          : 'لا توجد حساسية مسجلة، ولا يُعرف إن كان المريض قد سُئل.',
        hasRx
          ? 'No allergy is recorded and it is not known whether the patient was asked. Confirm "no known allergies" with the patient before prescribing.'
          : 'No allergy is recorded and it is not known whether the patient was asked.'
      )
    );
  }

  // 4. Examination findings
  if (c.examinationNotes) push('findings', 'ok', 'مكتوب', 'Written');
  else {
    push('findings', 'missing', 'غير مكتوب', 'Not written');
    findings.push(gap('findings', 'optional', 'نتائج الفحص غير مكتوبة', 'Examination findings not written', 'لا توجد ملاحظات فحص سريري.', 'No examination notes.'));
  }

  // 5. Vitals
  const { vitals, invalid } = parseVitals(c.vitals);
  const vitalCount = Object.keys(vitals).length;
  const childFlags = childVitalFlags(ageMonths(p, input.today), vitals);
  for (const f of childFlags) {
    findings.push({
      id: `vital-${f.key}`,
      point: 'vitals',
      tier: f.severity,
      certainty: 'definite',
      titleAr: f.ar,
      titleEn: f.en,
      detailAr: `خارج المدى الطبيعي لهذا العمر (${f.rangeText}).`,
      detailEn: `Outside the normal range for this age (${f.rangeText}).`,
      source: `${f.source} · LOGOS ranges ${f.version}`,
      referenceDate: input.today,
    });
  }
  if (invalid.length) push('vitals', 'issues', 'قيم غير مقروءة', 'Unreadable values');
  else if (childFlags.length) push('vitals', 'issues', `${childFlags.length} خارج المدى للعمر`, `${childFlags.length} outside the range for age`);
  else if (vitalCount) push('vitals', 'ok', `${vitalCount} قيم`, `${vitalCount} values`);
  else {
    push('vitals', 'missing', 'غير مسجلة', 'Not recorded');
    findings.push(gap('vitals', 'important', 'العلامات الحيوية غير مسجلة', 'Vitals not recorded', 'لم تُسجل أي علامة حيوية في هذه الزيارة.', 'No vital sign was recorded in this visit.'));
  }

  // 6. Working diagnosis
  if (c.diagnosisPrimary) push('diagnosis', 'ok', c.diagnosisPrimary, c.diagnosisPrimary);
  else {
    push('diagnosis', 'missing', 'غير مكتوب', 'Not written');
    findings.push(
      gap(
        'diagnosis',
        'important',
        hasRx ? 'وصفة دون تشخيص' : 'التشخيص غير مكتوب',
        hasRx ? 'Prescription without a diagnosis' : 'Working diagnosis not written',
        hasRx ? 'الأدوية موصوفة دون تشخيص مكتوب يبررها.' : 'لا يوجد تشخيص مبدئي لهذه الزيارة.',
        hasRx ? 'Drugs are prescribed without a written diagnosis to justify them.' : 'There is no working diagnosis for this visit.'
      )
    );
  }

  // 7. Differential (not every visit needs one)
  push('differential', c.differentialDiagnosis ? 'ok' : 'none', c.differentialDiagnosis ? 'مكتوب' : 'لا يوجد', c.differentialDiagnosis ? 'Written' : 'None');

  // 8. Investigations
  const orders = [...c.investigations.lab, ...c.investigations.radiology, ...c.investigations.histopathology, ...c.investigations.procedures];
  push('investigations', orders.length ? 'ok' : 'none', orders.length ? `${orders.length} طلب` : 'لا يوجد', orders.length ? `${orders.length} ordered` : 'None ordered');

  // 9. Plan
  if (hasRx || c.clinicalAdvice || c.referralTo || orders.length) push('plan', 'ok', 'مكتوبة', 'Written');
  else {
    push('plan', 'missing', 'غير مكتوبة', 'Not written');
    findings.push(gap('plan', 'important', 'لا توجد خطة', 'No plan', 'لا وصفة ولا نصائح ولا فحوصات ولا إحالة.', 'No prescription, advice, investigations or referral.'));
  }

  // 10. Prescription safety (the medication safety engine)
  if (hasRx) {
    const ctx = engineContextFor(p, c, input.today);
    const usedVisitWeight = parseVitals(c.vitals).vitals.weightKg !== undefined;
    const items: PrescriptionItem[] = c.prescriptionItems.map((r) => ({
      id: r.id,
      drugName: r.drugName,
      genericName: r.genericName,
      dosage: r.dosage,
      frequency: r.frequency,
      duration: r.duration,
      instructions: r.instructions,
    }));
    const summary = runMedicationSafetyEngine(items, ctx);
    const rx = summary.alerts.map((a) => fromAlert(a, input, usedVisitWeight));
    findings.push(...rx);
    const crit = rx.filter((f) => f.tier === 'critical').length;
    push(
      'rx_safety',
      rx.length ? 'issues' : 'ok',
      rx.length ? `${rx.length} ملاحظة (${crit} حرجة)` : `${c.prescriptionItems.length} دواء، لا ملاحظات`,
      rx.length ? `${rx.length} findings (${crit} critical)` : `${c.prescriptionItems.length} drugs, no findings`
    );
  } else push('rx_safety', 'none', 'لا وصفة', 'No prescription');

  // 11. Follow-up
  if (input.followUpDate) push('follow_up', 'ok', input.followUpDate, input.followUpDate);
  else {
    push('follow_up', 'missing', 'لم يُحدد', 'Not set');
    findings.push(gap('follow_up', 'optional', 'لا موعد مراجعة', 'No follow-up date', 'لم يُحدد موعد مراجعة لهذه الزيارة.', 'No follow-up date was set for this visit.'));
  }

  const order: Record<ReviewTier, number> = { critical: 0, important: 1, optional: 2 };
  findings.sort((a, b) => order[a.tier] - order[b.tier]);
  return { engineVersion: MEDICATION_SAFETY_ENGINE_VERSION, points, findings };
}

/** Critical findings that still lack a written reason (at least 3 characters). */
export function unacknowledged(review: PreRxReview, acks: Record<string, string>): ReviewFinding[] {
  return review.findings.filter((f) => f.tier === 'critical' && (acks[f.id] ?? '').trim().length < 3);
}

/** What is kept with the signed version. */
export function toStoredReview(review: PreRxReview, acks: Record<string, string>, noKnownAllergiesConfirmed?: boolean): StoredReview {
  return {
    engineVersion: review.engineVersion,
    points: review.points.map(({ key, status }) => ({ key, status })),
    findings: review.findings.map(({ id, tier, certainty, titleAr, titleEn, source }) => ({ id, tier, certainty, titleAr, titleEn, source })),
    acknowledgements: review.findings
      .filter((f) => f.tier === 'critical')
      .map((f) => ({ findingId: f.id, reason: (acks[f.id] ?? '').trim().slice(0, 500) })),
    ...(noKnownAllergiesConfirmed ? { noKnownAllergiesConfirmed: true } : {}),
  };
}

/** Cleans acknowledgements sent by a browser. */
export function normalizeAcks(raw: unknown): Record<string, string> {
  const out: Record<string, string> = {};
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return out;
  for (const [k, v] of Object.entries(raw as Record<string, unknown>).slice(0, 100)) {
    if (typeof v === 'string' && /^[A-Za-z0-9_.:-]{1,160}$/.test(k)) out[k] = v.trim().slice(0, 500);
  }
  return out;
}
