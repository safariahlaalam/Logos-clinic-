// What the scribe drafted, split into parts the doctor accepts one by one.
// Pure: nothing reaches the visit unless its part was accepted, and a drafted
// medicine is added only when the doctor ticked that medicine as well. Accepted
// medicines still go through the 11-point review before the visit is signed.

import type { StructuredScribePayload } from '@/app/api/ai-scribe/route';
import type { ClinicalVisit } from '@/types/logos';

export type ScribePart =
  | 'complaint'
  | 'history'
  | 'examination'
  | 'vitals'
  | 'diagnosis'
  | 'advice'
  | 'orders'
  | 'medications'
  | 'special_notes'
  | 'referral';

export const SCRIBE_PART_LABEL: Record<ScribePart, [string, string]> = {
  complaint: ['الشكوى الرئيسية', 'Chief complaint'],
  history: ['القصة المرضية', 'History'],
  examination: ['الفحص السريري', 'Examination'],
  vitals: ['العلامات الحيوية', 'Vital signs'],
  diagnosis: ['التشخيص', 'Diagnosis'],
  advice: ['النصائح والخطة', 'Advice and plan'],
  orders: ['الفحوصات والإجراءات', 'Investigations and procedures'],
  medications: ['الأدوية', 'Medicines'],
  special_notes: ['ملاحظات خاصة', 'Special notes'],
  referral: ['الإحالة', 'Referral'],
};

/** The parts that have content in this draft, in display order. */
export function scribeParts(r: StructuredScribePayload): ScribePart[] {
  const has: Record<ScribePart, boolean> = {
    complaint: Boolean(r.chiefComplaint?.trim()),
    history: Boolean(r.historyOfPresentIllness?.trim()),
    examination: Boolean(r.examinationFindings?.trim()),
    vitals: Object.values(r.vitalSigns ?? {}).some((v) => typeof v === 'string' && v.trim() !== ''),
    diagnosis: Boolean(r.diagnosis?.trim()),
    advice: Boolean(r.clinicalAdvice?.trim()),
    orders: (r.diagnostics ?? []).length > 0,
    medications: (r.prescriptions ?? []).length > 0,
    special_notes: Boolean(r.specialClinicalNotes?.trim()),
    referral: Boolean(r.referralLetter?.referredToSpecialty?.trim()),
  };
  return (Object.keys(SCRIBE_PART_LABEL) as ScribePart[]).filter((k) => has[k]);
}

/**
 * Only what was accepted: every other part is emptied, and only the ticked
 * medicines (by index) are kept.
 */
export function acceptedReport(r: StructuredScribePayload, accepted: ReadonlySet<ScribePart>, verifiedRx: ReadonlySet<number>): StructuredScribePayload {
  const keep = (p: ScribePart) => accepted.has(p);
  return {
    chiefComplaint: keep('complaint') ? r.chiefComplaint : '',
    historyOfPresentIllness: keep('history') ? r.historyOfPresentIllness : '',
    examinationFindings: keep('examination') ? r.examinationFindings : '',
    specialClinicalNotes: keep('special_notes') ? r.specialClinicalNotes : '',
    diagnosis: keep('diagnosis') ? r.diagnosis : '',
    clinicalAdvice: keep('advice') ? r.clinicalAdvice : '',
    allergiesMentioned: r.allergiesMentioned ?? [],
    uncertainTermsToReview: r.uncertainTermsToReview ?? [],
    vitalSigns: keep('vitals') ? { ...(r.vitalSigns ?? {}) } : {},
    prescriptions: keep('medications') ? (r.prescriptions ?? []).filter((_, i) => verifiedRx.has(i)) : [],
    diagnostics: keep('orders') ? [...(r.diagnostics ?? [])] : [],
    referralLetter: keep('referral') ? r.referralLetter : undefined,
  };
}

/** Applies an accepted report to the visit. Empty parts leave the visit as it was. */
export function applyScribeReport(
  visit: ClinicalVisit,
  r: StructuredScribePayload,
  stamp: number = Date.now()
): { visit: ClinicalVisit; specialNotes: string } {
  const diagnostics = [
    ...(visit.diagnostics || []),
    ...(r.diagnostics ?? []).map((d, i) => ({ id: `voice-ord-${stamp}-${i}`, type: d.type, name: d.name, urgency: d.urgency || 'routine' })),
  ] as ClinicalVisit['diagnostics'];
  const prescriptions = [
    ...(visit.prescriptions || []),
    ...(r.prescriptions ?? []).map((m, i) => ({
      id: `voice-rx-${stamp}-${i}`,
      drugName: m.drugName,
      genericName: m.genericName,
      dosage: m.dosage,
      frequency: m.frequency,
      duration: m.duration,
      instructions: [m.route ? `[${m.route}]` : '', m.instructions].filter(Boolean).join(' '),
    })),
  ];
  const vitals = Object.fromEntries(Object.entries(r.vitalSigns ?? {}).filter(([, v]) => typeof v === 'string' && v.trim() !== ''));
  const ref = r.referralLetter;
  return {
    visit: {
      ...visit,
      chiefComplaint: r.chiefComplaint || visit.chiefComplaint,
      historyOfPresentIllness: r.historyOfPresentIllness || visit.historyOfPresentIllness,
      examinationFindings: r.examinationFindings || visit.examinationFindings,
      diagnosis: r.diagnosis || visit.diagnosis,
      clinicalAdvice: r.clinicalAdvice || visit.clinicalAdvice,
      vitalSigns: { ...(visit.vitalSigns || {}), ...vitals },
      diagnostics,
      prescriptions,
      referralLetter: ref?.referredToSpecialty
        ? { referredTo: ref.referredToSpecialty, reasonForReferral: ref.reasonForReferral || '', clinicalSummary: ref.clinicalSummary || '' }
        : visit.referralLetter,
      updatedAt: new Date(stamp).toISOString(),
    },
    specialNotes: r.specialClinicalNotes || '',
  };
}
