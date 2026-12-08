/**
 * Adapter between the LAN-synced `ClinicalEncounterDraft` (what the Doctor
 * room saves to the clinic server) and the richer `ClinicalVisit` shape that
 * `ConsultationWorkflowPanel` edits.
 *
 * Round-trip rule: `applyVisitToEncounter(draft, encounterToVisit(draft, ...))`
 * must return an equivalent draft. Fields the panel does not edit (past medical
 * history, ICD-10, differential diagnosis, referral urgency, investigation
 * notes) are always carried over from the previous draft, never dropped.
 */
import type { ClinicalEncounterDraft, ClinicSyncSnapshot } from '@/lib/lan-sync-store';
import type { UnifiedAppointment, UnifiedPatient } from '@/types/clinic-platform';
import {
  ClinicSettings,
  ClinicalVisit,
  DEFAULT_CLINIC_SETTINGS,
  DiagnosticOrderItem,
  PatientRecord,
  SpecialtyId,
} from '@/types/logos';

type OrderType = DiagnosticOrderItem['type'];

const ORDER_BUCKETS: Array<{
  key: 'lab' | 'radiology' | 'histopathology' | 'procedures';
  type: OrderType;
}> = [
  { key: 'lab', type: 'lab' },
  { key: 'radiology', type: 'radiology' },
  { key: 'histopathology', type: 'histopathology' },
  { key: 'procedures', type: 'procedure' },
];

function bucketForOrderType(
  type: OrderType
): 'lab' | 'radiology' | 'histopathology' | 'procedures' {
  switch (type) {
    case 'radiology':
      return 'radiology';
    case 'pathology':
    case 'histopathology':
      return 'histopathology';
    case 'procedure':
      return 'procedures';
    default:
      return 'lab';
  }
}

/**
 * Name-based id so an order keeps its id (and the panel's per-order indication
 * notes) when another order is removed. `occurrence` disambiguates duplicates.
 */
function orderId(type: OrderType, name: string, occurrence: number): string {
  const slug = name.toLowerCase().replace(/\s+/g, '-').slice(0, 40);
  return occurrence > 0 ? `enc-${type}-${slug}-${occurrence}` : `enc-${type}-${slug}`;
}

export function unifiedPatientToRecord(p: UnifiedPatient): PatientRecord {
  return {
    id: p.id,
    fileNumber: p.patientCode,
    fullName: p.fullName,
    age: p.age ?? 0,
    ageUnit: p.ageUnit === 'months' ? 'months' : 'years',
    gender: p.gender ?? 'male',
    phone: p.phone,
    bloodGroup: p.bloodGroup,
    isPregnant: p.pregnancyStatus === 'pregnant',
    isBreastfeeding: p.pregnancyStatus === 'lactating',
    latestWeightKg: p.weightKg,
    hasHepaticImpairment: p.hepaticStatus === 'impaired',
    allergies: p.allergies ?? [],
    chronicDiseases: p.chronicConditions ?? [],
    pastSurgeries: [],
    currentMedications: p.currentMedications ?? [],
    preferredLanguage: p.preferredLanguage,
    createdAt: p.createdAt,
    updatedAt: p.updatedAt,
  };
}

/**
 * Print settings from the shared clinic document. Doctor, phone, address and
 * images come only from the clinic's saved branding; anything not entered stays
 * blank (never placeholder values), so printed documents never show invented details.
 */
export function clinicSettingsFromSnapshot(
  snapshot: Pick<ClinicSyncSnapshot, 'clinicNameAr' | 'clinicNameEn' | 'specialty' | 'branding'>
): ClinicSettings {
  const b = snapshot.branding;
  return {
    ...DEFAULT_CLINIC_SETTINGS,
    clinicName: snapshot.clinicNameAr,
    clinicNameAr: snapshot.clinicNameAr,
    clinicNameEn: snapshot.clinicNameEn,
    specialtyId: snapshot.specialty as SpecialtyId,
    doctorName: b?.doctorNameAr || b?.doctorNameEn || '',
    doctorNameAr: b?.doctorNameAr || '',
    doctorNameEn: b?.doctorNameEn || '',
    doctorTitle: b?.doctorTitleAr || undefined,
    doctorTitleEn: b?.doctorTitleEn || undefined,
    licenseNumber: b?.licenseNumber || undefined,
    phone: b?.phone || '',
    whatsappPhone: b?.whatsappPhone || undefined,
    addressAr: b?.addressAr || '',
    addressEn: b?.addressEn || undefined,
    address: b?.addressAr || b?.addressEn || undefined,
    clinicLogoDataUrl: b?.logoDataUrl || undefined,
    clinicStampDataUrl: b?.stampDataUrl || undefined,
    doctorSignatureDataUrl: b?.signatureDataUrl || undefined,
    brandColor: b?.primaryColor || undefined,
    printFooterNoteAr: b?.footerNoteAr || undefined,
    printFooterNoteEn: b?.footerNoteEn || undefined,
    showHeaderOnPrint: b ? b.showHeaderOnPrint !== false : true,
  };
}

export function encounterToVisit(
  draft: ClinicalEncounterDraft,
  patient: UnifiedPatient,
  specialtyId: SpecialtyId,
  appointment?: UnifiedAppointment | null
): ClinicalVisit {
  const urgent = new Set((draft.investigations.urgent ?? []).map((n) => n.toLowerCase()));

  const seen = new Map<string, number>();
  const diagnostics: DiagnosticOrderItem[] = ORDER_BUCKETS.flatMap(({ key, type }) =>
    draft.investigations[key].map((name) => {
      const seenKey = `${type}:${name.toLowerCase()}`;
      const occurrence = seen.get(seenKey) ?? 0;
      seen.set(seenKey, occurrence + 1);
      return {
        id: orderId(type, name, occurrence),
      type,
      name,
        urgency: urgent.has(name.toLowerCase()) ? ('urgent' as const) : ('routine' as const),
      };
    })
  );

  const hasReferral =
    draft.referralTo || draft.referralReason || draft.referralClinicalSummary;

  return {
    id: draft.appointmentId ?? `enc-${draft.patientId}`,
    patientId: draft.patientId,
    patientName: patient.fullName,
    patientAge: patient.age ?? 0,
    patientGender: patient.gender === 'female' ? 'female' : 'male',
    patientPhone: patient.phone,
    specialtyId,
    visitKind: 'consultation',
    queueNumber: appointment?.queueNumber ?? 0,
    status: 'in_consultation',
    visitDate: appointment?.appointmentDate ?? draft.updatedAt.slice(0, 10),
    chiefComplaint: draft.chiefComplaint,
    historyOfPresentIllness: draft.historyOfPresentIllness,
    vitalSigns: {
      bp: draft.vitals.bp,
      hr: draft.vitals.hr,
      temp: draft.vitals.temp,
      spo2: draft.vitals.spo2,
      weight: draft.vitals.weightKg,
      rbs: draft.vitals.rbs ?? '',
      rr: draft.vitals.rr ?? '',
    },
    examinationFindings: draft.examinationNotes,
    diagnosis: draft.diagnosisPrimary,
    icdCode: draft.diagnosisIcd10 || undefined,
    procedures: [],
    diagnostics,
    prescriptions: draft.prescriptionItems.map((rx) => ({
      id: rx.id,
      drugName: rx.drugName,
      genericName: rx.genericName,
      dosage: rx.dosage,
      frequency: rx.frequency,
      duration: rx.duration,
      instructions: rx.instructions || undefined,
    })),
    clinicalAdvice: draft.clinicalAdvice ?? '',
    referralLetter: hasReferral
      ? {
          referredTo: draft.referralTo,
          reasonForReferral: draft.referralReason,
          clinicalSummary: draft.referralClinicalSummary ?? '',
          urgency: draft.referralUrgency,
        }
      : undefined,
    createdAt: draft.updatedAt,
    updatedAt: draft.updatedAt,
  };
}

export function applyVisitToEncounter(
  prev: ClinicalEncounterDraft,
  visit: ClinicalVisit
): ClinicalEncounterDraft {
  const buckets = { lab: [] as string[], radiology: [] as string[], histopathology: [] as string[], procedures: [] as string[] };
  const urgent: string[] = [];
  for (const order of visit.diagnostics ?? []) {
    buckets[bucketForOrderType(order.type)].push(order.name);
    if (order.urgency === 'urgent') urgent.push(order.name);
  }

  const vitals = visit.vitalSigns ?? {};

  return {
    ...prev,
    chiefComplaint: visit.chiefComplaint ?? '',
    historyOfPresentIllness: visit.historyOfPresentIllness ?? '',
    vitals: {
      ...prev.vitals,
      bp: vitals.bp ?? '',
      hr: vitals.hr ?? '',
      temp: vitals.temp ?? '',
      spo2: vitals.spo2 ?? '',
      weightKg: vitals.weight ?? '',
      rbs: vitals.rbs ?? '',
      rr: vitals.rr ?? '',
    },
    examinationNotes: visit.examinationFindings ?? '',
    investigations: {
      ...prev.investigations,
      ...buckets,
      urgent,
    },
    diagnosisPrimary: visit.diagnosis ?? '',
    clinicalAdvice: visit.clinicalAdvice ?? '',
    prescriptionItems: (visit.prescriptions ?? []).map((rx) => ({
      id: rx.id,
      drugName: rx.drugName,
      genericName: rx.genericName,
      dosage: rx.dosage,
      frequency: rx.frequency,
      duration: rx.duration,
      instructions: rx.instructions ?? '',
    })),
    referralTo: visit.referralLetter?.referredTo ?? '',
    referralReason: visit.referralLetter?.reasonForReferral ?? '',
    referralClinicalSummary: visit.referralLetter?.clinicalSummary ?? '',
  };
}
