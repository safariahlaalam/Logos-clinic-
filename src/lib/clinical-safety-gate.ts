// src/lib/clinical-safety-gate.ts
//
// The copilot's PASS / WARN / BLOCK view of a prescription. It has no drug
// rules of its own: every check runs in the single medication safety engine
// (medication-safety-engine.ts) and is only translated here. AI output must
// never override a BLOCK.

import {
  MEDICATION_SAFETY_ENGINE_VERSION,
  runMedicationSafetyEngine,
  type MedicationSafetyPatientContext,
} from '@/lib/medication-safety-engine';
import type { CopilotClinicalAlert, PrescriptionItem } from '@/types/logos';

export type SafetyGateStatus = 'PASS' | 'WARN' | 'BLOCK';

export type SafetyCheckCategory =
  | 'allergy'
  | 'duplicate_therapy'
  | 'drug_interaction'
  | 'dose_limit'
  | 'renal_adjustment'
  | 'hepatic_precaution'
  | 'pregnancy_lactation'
  | 'pediatric_dosing'
  | 'contraindication'
  | 'missing_clinical_data';

export interface SafetyFinding {
  id: string;
  category: SafetyCheckCategory;
  severity: SafetyGateStatus;
  drugName: string;
  interactingDrug?: string;
  titleAr: string;
  titleEn: string;
  detailAr: string;
  detailEn: string;
  recommendationAr: string;
  recommendationEn: string;
  source: string;
}

export interface ClinicalInputSnapshot {
  patientId?: string;
  ageYears?: number;
  ageMonths?: number;
  weightKg?: number;
  sex?: 'male' | 'female';
  allergies?: string[];
  pregnant?: boolean | 'unknown';
  lactating?: boolean | 'unknown';
  egfrMlMin?: number | null;
  creatinineMgDl?: number | null;
  hepaticImpairment?: 'none' | 'mild' | 'moderate' | 'severe' | 'unknown';
  currentMedications?: string[];
  chronicConditions?: string[];
  vitals?: {
    bp?: string;
    hr?: string;
    temp?: string;
    spo2?: string;
    rr?: string;
    rbs?: string;
    weight?: string;
  };
  hx?: string;
  examination?: string;
  diagnosis?: string;
  investigations?: string[];
}

export interface CandidatePrescriptionItem {
  drugName: string;
  genericName?: string;
  strength?: string;
  dose?: string;
  route?: string;
  frequency?: string;
  duration?: string;
  instructions?: string;
}

export interface SafetyGateReport {
  overallStatus: SafetyGateStatus;
  canApproveDirectly: boolean;
  blockedDrugs: string[];
  findings: SafetyFinding[];
  missingCriticalFields: Array<{ key: string; labelAr: string; labelEn: string }>;
  /** Engine version the findings came from. */
  engineVersion: string;
  evaluatedAt: string;
}

function ageInYears(s: ClinicalInputSnapshot): number | undefined {
  if (typeof s.ageYears === 'number' && !Number.isNaN(s.ageYears)) return s.ageYears;
  if (typeof s.ageMonths === 'number' && !Number.isNaN(s.ageMonths)) return s.ageMonths / 12;
  return undefined;
}

function engineContext(s: ClinicalInputSnapshot): MedicationSafetyPatientContext {
  const weight = s.weightKg ?? (s.vitals?.weight ? Number(s.vitals.weight) || undefined : undefined);
  const byMonths = typeof s.ageYears !== 'number' && typeof s.ageMonths === 'number';
  return {
    ageYears: byMonths ? s.ageMonths : s.ageYears,
    ageUnit: byMonths ? 'months' : 'years',
    gender: s.sex,
    weightKg: weight,
    isPregnant: s.pregnant === true ? true : s.pregnant === false ? false : undefined,
    isBreastfeeding: s.lactating === true ? true : s.lactating === false ? false : undefined,
    egfr: typeof s.egfrMlMin === 'number' ? s.egfrMlMin : undefined,
    hasHepaticImpairment: s.hepaticImpairment === 'mild' || s.hepaticImpairment === 'moderate' || s.hepaticImpairment === 'severe' ? true : undefined,
    allergies: s.allergies ?? [],
    chronicDiseases: s.chronicConditions ?? [],
    currentMedications: s.currentMedications ?? [],
  };
}

const CATEGORY: Partial<Record<CopilotClinicalAlert['category'], SafetyCheckCategory>> = {
  allergy_conflict: 'allergy',
  overdose: 'dose_limit',
  pediatric_dose_error: 'pediatric_dosing',
  pregnancy_lactation_risk: 'pregnancy_lactation',
  renal_hepatic_adjustment: 'renal_adjustment',
  drug_interaction: 'drug_interaction',
  duplicate_therapy: 'duplicate_therapy',
  missing_clinical_data: 'missing_clinical_data',
  unknown_safety_reference: 'missing_clinical_data',
};

function toFinding(a: CopilotClinicalAlert): SafetyFinding {
  const category = a.id.includes('hepatic') ? 'hepatic_precaution' : CATEGORY[a.category] ?? 'contraindication';
  return {
    id: a.id,
    category,
    severity: a.severity === 'critical_red' ? 'BLOCK' : 'WARN',
    drugName: a.offendingItems[0] ?? '',
    interactingDrug: a.category === 'drug_interaction' || a.category === 'duplicate_therapy' ? a.offendingItems[1] : undefined,
    titleAr: a.titleAr,
    titleEn: a.titleEn,
    detailAr: a.messageAr,
    detailEn: a.messageEn,
    recommendationAr: a.recommendedActionAr ?? '',
    recommendationEn: a.recommendedActionEn ?? '',
    source: a.evidenceSource ?? `LOGOS medication safety engine ${MEDICATION_SAFETY_ENGINE_VERSION}`,
  };
}

export function evaluatePrescriptionSafetyGate(snapshot: ClinicalInputSnapshot, candidates: CandidatePrescriptionItem[]): SafetyGateReport {
  const ageYears = ageInYears(snapshot);
  const ctx = engineContext(snapshot);
  const missingCriticalFields: SafetyGateReport['missingCriticalFields'] = [];
  if (!snapshot.allergies) {
    missingCriticalFields.push({ key: 'allergies', labelAr: 'حالة الحساسية الدوائية غير موثقة', labelEn: 'Drug allergy status not documented' });
  }
  if (typeof ageYears === 'number' && ageYears < 18 && !ctx.weightKg) {
    missingCriticalFields.push({ key: 'weightKg', labelAr: 'وزن الطفل غير مسجل للتحقق من الجرعة', labelEn: 'Paediatric weight (kg) missing for dose verification' });
  }
  if (snapshot.sex === 'female' && typeof ageYears === 'number' && ageYears >= 12 && ageYears <= 52 && (snapshot.pregnant === undefined || snapshot.pregnant === 'unknown')) {
    missingCriticalFields.push({ key: 'pregnancy', labelAr: 'حالة الحمل / الرضاعة غير محددة', labelEn: 'Pregnancy / lactation status not specified' });
  }

  const items: PrescriptionItem[] = candidates.map((c, i) => ({
    id: `cand-${i}`,
    drugName: c.drugName || c.genericName || '',
    genericName: c.genericName,
    dosage: [c.strength, c.dose].filter(Boolean).join(' '),
    frequency: c.frequency ?? '',
    duration: c.duration ?? '',
    route: c.route,
    instructions: c.instructions,
  }));
  const summary = runMedicationSafetyEngine(items, ctx);
  const findings = summary.alerts.map(toFinding);
  const hasBlock = findings.some((f) => f.severity === 'BLOCK');
  const hasWarn = findings.some((f) => f.severity === 'WARN') || missingCriticalFields.length > 0;
  const overallStatus: SafetyGateStatus = hasBlock ? 'BLOCK' : hasWarn ? 'WARN' : 'PASS';
  return {
    overallStatus,
    canApproveDirectly: overallStatus !== 'BLOCK',
    blockedDrugs: Array.from(new Set(findings.filter((f) => f.severity === 'BLOCK').map((f) => f.drugName))),
    findings,
    missingCriticalFields,
    engineVersion: summary.engineVersion,
    evaluatedAt: summary.checkedAt,
  };
}
