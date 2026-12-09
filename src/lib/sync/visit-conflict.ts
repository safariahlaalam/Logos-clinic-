// Visit notes have their own version: the time the station last saved them.
// A save says which version it started from. If the notes changed on another
// device since (or the visit was signed and the draft closed), the save is
// refused and the doctor sees both versions and chooses; nothing is
// overwritten silently. Pure, shared by the route, the workspace and tests.

import type { ClinicalEncounterDraft } from '@/lib/lan-sync-store';

/**
 * True when saving would overwrite notes the doctor has not seen.
 * base: updatedAt of the station's notes the editor started from; null when
 * the editor started from empty notes; undefined from older clients (not checked).
 */
export function visitSaveConflict(current: ClinicalEncounterDraft | undefined, base: string | null | undefined, force = false): boolean {
  if (force || base === undefined) return false;
  if (base === null) return Boolean(current);
  return !current || current.updatedAt !== base;
}

export function validBase(v: unknown): string | null | undefined {
  if (v === null) return null;
  if (typeof v === 'string' && v.length <= 40 && !Number.isNaN(Date.parse(v))) return v;
  return undefined;
}

interface Field {
  key: string;
  ar: string;
  en: string;
  get: (d: ClinicalEncounterDraft) => string;
}

const list = (a?: string[]) => (a ?? []).join('، ');

export const VISIT_FIELDS: Field[] = [
  { key: 'chiefComplaint', ar: 'الشكوى الرئيسية', en: 'Chief complaint', get: (d) => d.chiefComplaint },
  { key: 'historyOfPresentIllness', ar: 'القصة المرضية', en: 'History of present illness', get: (d) => d.historyOfPresentIllness },
  { key: 'pastMedicalHistory', ar: 'السوابق المرضية', en: 'Past medical history', get: (d) => d.pastMedicalHistory },
  {
    key: 'vitals',
    ar: 'العلامات الحيوية',
    en: 'Vital signs',
    get: (d) =>
      [
        d.vitals?.bp && `BP ${d.vitals.bp}`,
        d.vitals?.hr && `HR ${d.vitals.hr}`,
        d.vitals?.rr && `RR ${d.vitals.rr}`,
        d.vitals?.temp && `T ${d.vitals.temp}`,
        d.vitals?.spo2 && `SpO2 ${d.vitals.spo2}`,
        d.vitals?.weightKg && `${d.vitals.weightKg} kg`,
        d.vitals?.rbs && `RBS ${d.vitals.rbs}`,
      ]
        .filter(Boolean)
        .join(' · '),
  },
  { key: 'examinationNotes', ar: 'الفحص السريري', en: 'Examination', get: (d) => d.examinationNotes },
  {
    key: 'investigations',
    ar: 'الفحوصات والطلبات',
    en: 'Investigations and orders',
    get: (d) =>
      [list(d.investigations?.lab), list(d.investigations?.radiology), list(d.investigations?.histopathology), list(d.investigations?.procedures), d.investigations?.notes]
        .filter(Boolean)
        .join(' · '),
  },
  { key: 'diagnosis', ar: 'التشخيص', en: 'Diagnosis', get: (d) => [d.diagnosisPrimary, d.diagnosisIcd10, d.differentialDiagnosis].filter(Boolean).join(' · ') },
  { key: 'clinicalAdvice', ar: 'النصائح', en: 'Advice', get: (d) => d.clinicalAdvice ?? '' },
  {
    key: 'prescription',
    ar: 'الوصفة',
    en: 'Prescription',
    get: (d) => (d.prescriptionItems ?? []).map((p) => [p.drugName, p.dosage, p.frequency, p.duration].filter(Boolean).join(' ')).join('؛ '),
  },
  { key: 'referral', ar: 'الإحالة', en: 'Referral', get: (d) => (d.referralTo ? [d.referralTo, d.referralUrgency, d.referralReason].filter(Boolean).join(' · ') : '') },
];

export interface VisitDifference {
  key: string;
  ar: string;
  en: string;
  mine: string;
  theirs: string;
}

/** The parts of the notes that differ between the doctor's version and the station's. */
export function visitDifferences(mine: ClinicalEncounterDraft, theirs: ClinicalEncounterDraft | null): VisitDifference[] {
  const out: VisitDifference[] = [];
  for (const f of VISIT_FIELDS) {
    const a = (f.get(mine) ?? '').trim();
    const b = theirs ? (f.get(theirs) ?? '').trim() : '';
    if (a !== b) out.push({ key: f.key, ar: f.ar, en: f.en, mine: a, theirs: b });
  }
  return out;
}
