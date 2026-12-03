export type UiLanguage = 'ar' | 'en';

export type MedicalThemeColorId =
  | 'teal'
  | 'blue'
  | 'emerald'
  | 'indigo'
  | 'rose'
  | 'amber';

export type WorkspaceSectionId =
  | 'consultation'
  | 'queue'
  | 'anatomy_or_pediatrics'
  | 'patients'
  | 'print_studio'
  | 'finance'
  | 'import_legacy'
  | 'settings';

export type SubscriptionPlanId = 'starter' | 'pro' | 'pro_ai' | 'enterprise';

export interface SubscriptionPricingResult {
  monthlyIqd: number;
  yearlyIqd: number;
  perExtraDoctorMonthlyIqd: number;
}

const PLAN_BASE_PRICES_IQD: Record<
  SubscriptionPlanId,
  { monthly: number; extraDoctorMonthly: number }
> = {
  starter: { monthly: 35000, extraDoctorMonthly: 15000 },
  pro: { monthly: 60000, extraDoctorMonthly: 25000 },
  pro_ai: { monthly: 85000, extraDoctorMonthly: 35000 },
  enterprise: { monthly: 140000, extraDoctorMonthly: 30000 },
};

/**
 * حساب تكلفة الاشتراك الشهري والسنوي بالدينار العراقي حسب الباقة وعدد الأطباء
 */
export function calculateSubscriptionPrice(
  tier: SubscriptionPlanId,
  doctorsCount = 1
): SubscriptionPricingResult {
  const safeDoctors = Math.max(1, Math.round(doctorsCount || 1));
  const plan = PLAN_BASE_PRICES_IQD[tier] || PLAN_BASE_PRICES_IQD.pro_ai;

  const extraDoctors = Math.max(0, safeDoctors - 1);
  const monthlyIqd = plan.monthly + extraDoctors * plan.extraDoctorMonthly;

  // خصم 20% للاشتراك السنوي مقرباً لأقرب 1000 دينار
  const rawYearly = monthlyIqd * 12 * 0.8;
  const yearlyIqd = Math.round(rawYearly / 1000) * 1000;

  return {
    monthlyIqd,
    yearlyIqd,
    perExtraDoctorMonthlyIqd: plan.extraDoctorMonthly,
  };
}

export type Anatomy3DModelType =
  | 'none'
  | 'cardiac_heart'
  | 'neuro_brain_spine'
  | 'ocular_eye'
  | 'dental_jaw'
  | 'facial_anatomy'
  | 'pulmonary_lungs'
  | 'orthopedic_msk'
  | 'surgical_visceral'
  | 'ent_airway'
  | 'urology_renal'
  | 'obgyn_pelvic';

export type AnatomicalStructureCategory =
  | 'muscle'
  | 'chamber'
  | 'valve'
  | 'artery'
  | 'vein'
  | 'lobe'
  | 'organ_part'
  | 'nerve'
  | 'bone'
  | 'ligament';

export interface AnatomicalPinMark {
  id: string;
  modelType: Exclude<Anatomy3DModelType, 'none'>;
  structureId: string;
  structureNameAr: string;
  structureNameEn: string;
  category: AnatomicalStructureCategory;
  position: [number, number, number];
  coordinates3D?: [number, number, number];
  severity?: 'normal' | 'finding' | 'critical';
  note?: string;
  color?: string;
  createdAt: string;
}

export interface AnatomySnapshot {
  id: string;
  modelType: Exclude<Anatomy3DModelType, 'none'>;
  imageDataUrl: string;
  pins: AnatomicalPinMark[];
  layerVisibility: Record<string, boolean>;
  createdAt: string;
}

export interface PrescriptionItem {
  id: string;
  drugName: string;
  dosage: string;
  frequency: string;
  duration: string;
  instructions: string;
}

export interface VitalSigns {
  bp: string;
  hr: string;
  temp: string;
  spo2: string;
  weightKg: string;
}

export interface ConsultationRecord {
  id: string;
  patientId: string;
  patientName: string;
  patientAge: string;
  patientGender: 'male' | 'female';
  patientPhone: string;
  date: string;
  chiefComplaint: string;
  diagnosis: string;
  clinicalNotes: string;
  vitals: VitalSigns;
  prescriptions: PrescriptionItem[];
  feeIqd: number;
  anatomySnapshot?: AnatomySnapshot | null;
}

export interface PatientRecord {
  id: string;
  fullName: string;
  age: string;
  gender: 'male' | 'female';
  phone: string;
  bloodGroup?: string;
  allergies: string;
  chronicConditions: string;
  visitsCount: number;
  lastVisitDate: string;
  notes?: string;
}

export interface FinancialEntry {
  id: string;
  date: string;
  type: 'income' | 'expense';
  category: string;
  description: string;
  amountIqd: number;
}

export interface ClinicSettings {
  clinicNameAr: string;
  clinicNameEn: string;
  doctorNameAr: string;
  doctorNameEn: string;
  specialtyAr: string;
  specialtyEn: string;
  phone: string;
  addressAr: string;
  defaultConsultationFeeIqd: number;
  themeColorId: MedicalThemeColorId;
  paperSize: 'A5' | 'A4';
}

export const DEFAULT_CLINIC_SETTINGS: ClinicSettings = {
  clinicNameAr: 'عيادة لوغوس التخصصية',
  clinicNameEn: 'logos clinic',
  doctorNameAr: 'د. الطبيب الاستشاري',
  doctorNameEn: 'Dr. Consultant Physician',
  specialtyAr: 'الطب الباطني والتشخيص السريري',
  specialtyEn: 'Internal Medicine & Clinical Diagnostics',
  phone: '0770-000-9922',
  addressAr: 'العراق — مجمع العيادات التخصصية',
  defaultConsultationFeeIqd: 25000,
  themeColorId: 'teal',
  paperSize: 'A5',
};

export interface PediatricDoseResult {
  singleDoseMg: number;
  dailyTotalMg: number;
  singleDoseMl?: number;
}

/**
 * حاسبة جرعات الأطفال الدقيقة حسب الوزن (mg/kg/day)
 */
export function calculatePediatricDose(params: {
  weightKg: number;
  mgPerKgPerDay: number;
  dosesPerDay: number;
  concentrationMgPer5Ml?: number;
}): PediatricDoseResult {
  const weight = Math.max(0, params.weightKg || 0);
  const mgKgDay = Math.max(0, params.mgPerKgPerDay || 0);
  const frequency = Math.max(1, Math.round(params.dosesPerDay || 1));

  const dailyTotalMg = Math.round(weight * mgKgDay * 10) / 10;
  const singleDoseMg = Math.round((dailyTotalMg / frequency) * 10) / 10;

  let singleDoseMl: number | undefined;
  if (params.concentrationMgPer5Ml && params.concentrationMgPer5Ml > 0) {
    const mgPerMl = params.concentrationMgPer5Ml / 5;
    singleDoseMl = Math.round((singleDoseMg / mgPerMl) * 10) / 10;
  }

  return {
    singleDoseMg,
    dailyTotalMg,
    singleDoseMl,
  };
}
