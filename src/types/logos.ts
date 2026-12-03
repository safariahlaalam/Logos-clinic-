// ============================================================================
// LOGOS Clinic — Canonical Domain Types & Clinical Contracts (Unified v2.4)
// ============================================================================

export type UiLanguage = 'ar' | 'en';
export type ThemeMode = 'light' | 'dark' | 'system';

export interface BilingualText {
  ar: string;
  en: string;
}

export type MedicalThemeColorId =
  | 'clinical_teal'
  | 'eucalyptus_sage'
  | 'cerulean_calm'
  | 'ocean_scrubs'
  | 'mint_soothe'
  | 'nordic_slate'
  | 'deep_petrol'
  | 'olive_wellness'
  | 'indigo_neuro'
  | 'lavender_mist'
  | 'cobalt_cardio'
  | 'seafoam_clinic'
  | 'forest_pine'
  | 'warm_sandstone'
  | 'terracotta_soft'
  | 'rose_pediatric'
  | 'plum_derma'
  | 'steel_blue'
  | 'aqua_marine'
  | 'moss_botanical'
  | 'twilight_violet'
  | 'amber_eyecare'
  | 'graphite_pro'
  | 'glacier_ice';

export interface MedicalThemePalette {
  id: MedicalThemeColorId;
  nameAr: string;
  nameEn: string;
  primary: string;
  primaryHover: string;
  primarySoft: string;
  accent: string;
  tintLight: string;
  tintDark: string;
}

export const MEDICAL_THEME_PALETTES: MedicalThemePalette[] = [
  { id: 'clinical_teal', nameAr: 'التركواز الطبي الكلاسيكي', nameEn: 'Classic Clinical Teal', primary: '#0d9488', primaryHover: '#0f766e', primarySoft: '#ccfbf1', accent: '#0284c7', tintLight: '#f4fbfa', tintDark: '#0b1719' },
  { id: 'eucalyptus_sage', nameAr: 'أخضر الأوكالبتوس الهادئ', nameEn: 'Eucalyptus Sage', primary: '#2f855a', primaryHover: '#276749', primarySoft: '#dcfce7', accent: '#0d9488', tintLight: '#f5fbf7', tintDark: '#0c1813' },
  { id: 'cerulean_calm', nameAr: 'الأزرق السماوي السريري', nameEn: 'Clinical Cerulean', primary: '#0284c7', primaryHover: '#0369a1', primarySoft: '#e0f2fe', accent: '#0d9488', tintLight: '#f4f9fd', tintDark: '#0b151e' },
  { id: 'ocean_scrubs', nameAr: 'أزرق الجراحة العميق', nameEn: 'Surgical Scrubs Blue', primary: '#1d4ed8', primaryHover: '#1e40af', primarySoft: '#dbeafe', accent: '#0284c7', tintLight: '#f4f7fe', tintDark: '#0c1222' },
  { id: 'mint_soothe', nameAr: 'النعناع الطبي المريح للعين', nameEn: 'Soothing Medical Mint', primary: '#059669', primaryHover: '#047857', primarySoft: '#d1fae5', accent: '#10b981', tintLight: '#f3fbf8', tintDark: '#0b1915' },
  { id: 'nordic_slate', nameAr: 'الرمادي الإسكندنافي الطبي', nameEn: 'Nordic Clinical Slate', primary: '#475569', primaryHover: '#334155', primarySoft: '#e2e8f0', accent: '#0284c7', tintLight: '#f8fafc', tintDark: '#0f141c' },
  { id: 'deep_petrol', nameAr: 'البترولي الهادئ', nameEn: 'Calm Petrol Blue', primary: '#0e7490', primaryHover: '#155e75', primarySoft: '#cffafe', accent: '#0d9488', tintLight: '#f3fafc', tintDark: '#0b171b' },
  { id: 'olive_wellness', nameAr: 'الزيتوني العلاجي', nameEn: 'Therapeutic Olive', primary: '#4d7c0f', primaryHover: '#3f6212', primarySoft: '#ecfccb', accent: '#15803d', tintLight: '#f8fbf3', tintDark: '#12180c' },
  { id: 'indigo_neuro', nameAr: 'النيلي العصبي الهادئ', nameEn: 'Calm Neuro Indigo', primary: '#4338ca', primaryHover: '#3730a3', primarySoft: '#e0e7ff', accent: '#6366f1', tintLight: '#f6f7fe', tintDark: '#101022' },
  { id: 'lavender_mist', nameAr: 'اللافندر الطبي الناعم', nameEn: 'Soft Medical Lavender', primary: '#6d28d9', primaryHover: '#5b21b6', primarySoft: '#ede9fe', accent: '#7c3aed', tintLight: '#f9f6fe', tintDark: '#151022' },
  { id: 'cobalt_cardio', nameAr: 'الكوبالت القلبي', nameEn: 'Cardio Cobalt', primary: '#2563eb', primaryHover: '#1d4ed8', primarySoft: '#dbeafe', accent: '#0284c7', tintLight: '#f5f8fe', tintDark: '#0c1424' },
  { id: 'seafoam_clinic', nameAr: 'زبد البحر الهادئ', nameEn: 'Seafoam Clinic', primary: '#14b8a6', primaryHover: '#0d9488', primarySoft: '#ccfbf1', accent: '#06b6d4', tintLight: '#f3fcfa', tintDark: '#0b1918' },
  { id: 'forest_pine', nameAr: 'أخضر الصنوبر العميق', nameEn: 'Deep Pine Green', primary: '#15803d', primaryHover: '#166534', primarySoft: '#dcfce7', accent: '#0d9488', tintLight: '#f4fbf6', tintDark: '#0b1710' },
  { id: 'warm_sandstone', nameAr: 'الرملي الدافئ المريح للعين', nameEn: 'Warm Eye-Care Sandstone', primary: '#b45309', primaryHover: '#92400e', primarySoft: '#fef3c7', accent: '#d97706', tintLight: '#fdfaf3', tintDark: '#1b150c' },
  { id: 'terracotta_soft', nameAr: 'التيراكوتا الترابي الهادئ', nameEn: 'Soft Clay Terracotta', primary: '#c2410c', primaryHover: '#9a3412', primarySoft: '#ffedd5', accent: '#ea580c', tintLight: '#fdf7f4', tintDark: '#1c120d' },
  { id: 'rose_pediatric', nameAr: 'الوردي الهادئ لطب الأطفال', nameEn: 'Gentle Pediatric Rose', primary: '#be185d', primaryHover: '#9d174d', primarySoft: '#fce7f3', accent: '#db2777', tintLight: '#fdf5f9', tintDark: '#1c0f16' },
  { id: 'plum_derma', nameAr: 'البرقوقي التجميلي', nameEn: 'Aesthetic Plum', primary: '#86198f', primaryHover: '#701a75', primarySoft: '#fae8ff', accent: '#a21caf', tintLight: '#fcf6fe', tintDark: '#190f1c' },
  { id: 'steel_blue', nameAr: 'الأزرق الفولاذي المطفأ', nameEn: 'Muted Steel Blue', primary: '#334155', primaryHover: '#1e293b', primarySoft: '#e2e8f0', accent: '#0284c7', tintLight: '#f6f8fa', tintDark: '#0e131a' },
  { id: 'aqua_marine', nameAr: 'الأكوامارين الصافي', nameEn: 'Pure Aquamarine', primary: '#0891b2', primaryHover: '#0e7490', primarySoft: '#cffafe', accent: '#0284c7', tintLight: '#f3fbfd', tintDark: '#0b181d' },
  { id: 'moss_botanical', nameAr: 'الأخضر الطحلبي', nameEn: 'Botanical Moss', primary: '#3f6212', primaryHover: '#365314', primarySoft: '#ecfccb', accent: '#4d7c0f', tintLight: '#f7fbf2', tintDark: '#11170b' },
  { id: 'twilight_violet', nameAr: 'البنفسجي الغسقي الهادئ', nameEn: 'Twilight Violet', primary: '#5b21b6', primaryHover: '#4c1d95', primarySoft: '#ede9fe', accent: '#6d28d9', tintLight: '#f8f5fe', tintDark: '#130f20' },
  { id: 'amber_eyecare', nameAr: 'الكهرماني الليلي المريح', nameEn: 'Night-Comfort Amber', primary: '#a16207', primaryHover: '#854d0e', primarySoft: '#fef9c3', accent: '#ca8a04', tintLight: '#fdfcf3', tintDark: '#19160b' },
  { id: 'graphite_pro', nameAr: 'الجرافيت التنفيذي', nameEn: 'Executive Graphite', primary: '#1e293b', primaryHover: '#0f172a', primarySoft: '#e2e8f0', accent: '#0d9488', tintLight: '#f7f8fa', tintDark: '#0c1017' },
  { id: 'glacier_ice', nameAr: 'الأزرق الجليدي الهادئ', nameEn: 'Glacier Medical Blue', primary: '#0369a1', primaryHover: '#075985', primarySoft: '#e0f2fe', accent: '#0284c7', tintLight: '#f3f9fd', tintDark: '#0a151e' },
];

export function getMedicalThemePalette(id?: MedicalThemeColorId): MedicalThemePalette {
  return (
    MEDICAL_THEME_PALETTES.find((item) => item.id === id) ||
    MEDICAL_THEME_PALETTES[0]
  );
}

export type WorkspaceSectionId =
  | 'queue'
  | 'consultation'
  | 'patients'
  | 'anatomy_or_pediatrics'
  | 'print_studio'
  | 'finance'
  | 'import_legacy'
  | 'settings';

export type ConsultationStepId =
  | 'hx_exam'
  | 'preliminary_dx'
  | 'diagnostics'
  | 'final_dx_rx';

export type SubscriptionPlanId = 'starter' | 'pro' | 'pro_ai' | 'enterprise';
export type LicenseTier = SubscriptionPlanId;
export type SubscriptionTier = SubscriptionPlanId | 'polyclinic';

export interface PlanQuotaConfig {
  id: SubscriptionPlanId;
  planName: string;
  nameAr: string;
  nameEn: string;
  monthlyPriceUsd: number;
  monthlyPriceIqd: number;
  maxDoctors: number;
  maxDevices: number;
  maxDailyBookings: number;
  aiScribeMonthlyLimit: number;
  monthlyWhatsAppMessages: number;
  monthlyVoiceMinutes: number;
  whatsappAutoEnabled: boolean;
  anatomy3DEnabled: boolean;
  financeAnalyticsEnabled: boolean;
  customBrandingEnabled: boolean;
}

export const SUBSCRIPTION_PLANS: PlanQuotaConfig[] = [
  {
    id: 'starter',
    planName: 'Starter Clinic',
    nameAr: 'الباقة الأساسية للعيادات',
    nameEn: 'Starter Clinic',
    monthlyPriceUsd: 39,
    monthlyPriceIqd: 25000,
    maxDoctors: 1,
    maxDevices: 2,
    maxDailyBookings: 35,
    aiScribeMonthlyLimit: 150,
    monthlyWhatsAppMessages: 300,
    monthlyVoiceMinutes: 180,
    whatsappAutoEnabled: false,
    anatomy3DEnabled: true,
    financeAnalyticsEnabled: false,
    customBrandingEnabled: false,
  },
  {
    id: 'pro',
    planName: 'Pro Clinic',
    nameAr: 'الباقة الاحترافية',
    nameEn: 'Pro Clinic',
    monthlyPriceUsd: 79,
    monthlyPriceIqd: 50000,
    maxDoctors: 3,
    maxDevices: 3,
    maxDailyBookings: 100,
    aiScribeMonthlyLimit: 400,
    monthlyWhatsAppMessages: 1000,
    monthlyVoiceMinutes: 600,
    whatsappAutoEnabled: true,
    anatomy3DEnabled: true,
    financeAnalyticsEnabled: true,
    customBrandingEnabled: true,
  },
  {
    id: 'pro_ai',
    planName: 'Pro AI Clinical',
    nameAr: 'باقة الذكاء السريري المتكاملة',
    nameEn: 'Pro AI Clinical',
    monthlyPriceUsd: 119,
    monthlyPriceIqd: 75000,
    maxDoctors: 5,
    maxDevices: 5,
    maxDailyBookings: 200,
    aiScribeMonthlyLimit: 1000,
    monthlyWhatsAppMessages: 2500,
    monthlyVoiceMinutes: 1500,
    whatsappAutoEnabled: true,
    anatomy3DEnabled: true,
    financeAnalyticsEnabled: true,
    customBrandingEnabled: true,
  },
  {
    id: 'enterprise',
    planName: 'Enterprise Center',
    nameAr: 'باقة المراكز الطبية التخصصية',
    nameEn: 'Enterprise Center',
    monthlyPriceUsd: 199,
    monthlyPriceIqd: 135000,
    maxDoctors: 15,
    maxDevices: 10,
    maxDailyBookings: 500,
    aiScribeMonthlyLimit: 3000,
    monthlyWhatsAppMessages: 6000,
    monthlyVoiceMinutes: 3600,
    whatsappAutoEnabled: true,
    anatomy3DEnabled: true,
    financeAnalyticsEnabled: true,
    customBrandingEnabled: true,
  },
];

export function calculatePlanQuotas(
  tier: SubscriptionTier | string = 'pro_ai',
  doctorsCount = 1
): PlanQuotaConfig {
  const normalizedId: SubscriptionPlanId =
    tier === 'polyclinic'
      ? 'enterprise'
      : (tier as SubscriptionPlanId);

  const basePlan =
    SUBSCRIPTION_PLANS.find((plan) => plan.id === normalizedId) ||
    SUBSCRIPTION_PLANS.find((plan) => plan.id === 'pro_ai')!;

  const effectiveDoctors = Math.max(1, doctorsCount);
  if (effectiveDoctors <= basePlan.maxDoctors) {
    return basePlan;
  }

  const extraDoctors = effectiveDoctors - basePlan.maxDoctors;
  return {
    ...basePlan,
    maxDoctors: effectiveDoctors,
    maxDevices: basePlan.maxDevices + extraDoctors * 2,
    maxDailyBookings: basePlan.maxDailyBookings + extraDoctors * 40,
    aiScribeMonthlyLimit: basePlan.aiScribeMonthlyLimit + extraDoctors * 250,
    monthlyWhatsAppMessages: basePlan.monthlyWhatsAppMessages + extraDoctors * 600,
    monthlyVoiceMinutes: basePlan.monthlyVoiceMinutes + extraDoctors * 300,
  };
}

export function calculateSubscriptionPrice(
  tier: SubscriptionTier | string = 'pro_ai',
  doctorsCount = 1
) {
  const normalizedId: SubscriptionPlanId =
    tier === 'polyclinic'
      ? 'enterprise'
      : (tier as SubscriptionPlanId);

  const plan = calculatePlanQuotas(normalizedId, doctorsCount);
  const effectiveDoctors =
    tier === 'polyclinic' || normalizedId === 'enterprise'
      ? Math.max(3, doctorsCount)
      : Math.max(1, doctorsCount);

  const baseMonthlyIqd =
    normalizedId === 'starter'
      ? 25000
      : normalizedId === 'pro'
      ? 50000
      : normalizedId === 'pro_ai'
      ? 75000
      : 45000 * effectiveDoctors;

  const yearlyIqd = baseMonthlyIqd * 10;
  const linearMonthlyIqd = 75000 * effectiveDoctors;
  const savedVsLinearIqd =
    effectiveDoctors >= 3 ? Math.max(0, linearMonthlyIqd - baseMonthlyIqd) : 0;

  return {
    plan,
    effectiveDoctors,
    monthlyIqd: baseMonthlyIqd,
    yearlyIqd,
    savedVsLinearIqd,
  };
}

export type SpecialtyId =
  | 'dentistry'
  | 'dermatology'
  | 'plastic_surgery'
  | 'cardiology'
  | 'ophthalmology'
  | 'neurology'
  | 'neurosurgery'
  | 'general_surgery'
  | 'orthopedics'
  | 'pediatrics'
  | 'internal_medicine'
  | 'obgyn'
  | 'ent'
  | 'urology'
  | 'gastroenterology'
  | 'pulmonology'
  | 'endocrinology'
  | 'psychiatry'
  | 'family_medicine'
  | 'nephrology'
  | 'rheumatology'
  | (string & {});

export type SpecialtyCategoryId =
  | 'internal_medical'
  | 'surgical'
  | 'dental'
  | 'pediatrics_women'
  | 'diagnostics_support';

export type AestheticProcedureCategory =
  | 'laser'
  | 'injection'
  | 'surgical_aesthetic'
  | 'dental_procedure'
  | 'skin_therapy'
  | 'general_procedure';

export type ClinicalFieldKey =
  | 'complaint'
  | 'history'
  | 'examination'
  | 'preliminary_diagnosis'
  | 'diagnosis'
  | 'medication'
  | 'lab'
  | 'radiology'
  | 'diagnostic'
  | 'procedure'
  | 'advice';

export interface AutocompleteItem {
  id: string;
  value: string;
  labelAr?: string;
  labelEn?: string;
  icdCode?: string;
  category?: string;
  defaultDoseOrDetail?: string;
  dosage?: string;
  frequency?: string;
  duration?: string;
  instructions?: string;
  diagnosticType?: 'lab' | 'radiology' | 'pathology';
  procedureCategory?: AestheticProcedureCategory;
  defaultFee?: number;
  priority?: number;
  source?: 'template' | 'catalog' | 'ai';
  isAiSuggested?: boolean;
}

export interface SpecialtyDefaultProcedure {
  name: string;
  nameEn?: string;
  category: AestheticProcedureCategory;
  defaultFee?: number;
}

export interface SpecialtyMedicationPreset {
  drugName: string;
  genericName?: string;
  dosage: string;
  frequency: string;
  duration: string;
  instructions?: string;
  route?: string;
}

export interface SpecialtyDiagnosticPreset {
  type: 'lab' | 'radiology' | 'procedure' | 'other';
  name: string;
  urgency?: 'routine' | 'urgent';
}

export interface SpecialtyRedFlagRule {
  keywords: string[];
  alertAr: string;
  alertEn: string;
  actionAr: string;
  actionEn: string;
}

export interface SpecialtyConfig {
  id: SpecialtyId;
  category: SpecialtyCategoryId;
  nameAr: string;
  nameEn: string;
  anatomyModel: Anatomy3DModelType;
  supportsProcedures?: boolean;
  supportsBeforeAfter?: boolean;
  supportsSessionTracker?: boolean;
  defaultProcedures?: SpecialtyDefaultProcedure[];
  examinationTemplates?: string[];
  diagnosesTemplates?: string[];
  commonMedications?: SpecialtyMedicationPreset[];
  commonDiagnostics?: SpecialtyDiagnosticPreset[];
  redFlags?: SpecialtyRedFlagRule[];
  quickTemplates?: {
    chiefComplaints?: string[];
    examinations?: string[];
    diagnoses?: string[];
    labs?: string[];
    radiology?: string[];
    medications?: SpecialtyMedicationPreset[];
    advice?: string[];
  };
}

export type PrintTemplateStyle =
  | 'executive_teal'
  | 'modern_minimal'
  | 'classic_medical'
  | 'royal_slate';

export type PrintPaperSize = 'A5' | 'A4';

export type PrintDocumentMode =
  | 'prescription_only'
  | 'full_report_without_rx'
  | 'full_report_with_rx'
  | 'referral_letter';

export interface PrintDocumentDesignConfig {
  templateStyle: PrintTemplateStyle;
  primaryColor: string;
  accentColor: string;
  arabicFont: 'IBM Plex Sans Arabic' | 'Cairo' | 'Tajawal';
  englishFont: 'Inter' | 'Plus Jakarta Sans' | 'Georgia';
  prescriptionPaperSize: PrintPaperSize;
  reportPaperSize: PrintPaperSize;
  headerLayout: 'split_bilingual' | 'centered_emblem' | 'minimal_bar';
  showLogo: boolean;
  showWatermark: boolean;
  watermarkOpacity?: number;
  showDoctorSignature: boolean;
  showDoctorStamp: boolean;
  showQrCode: boolean;
  showClinicalSafetyBar?: boolean;
  includeAnatomySnapshotOnReport?: boolean;
  bilingualHeaders?: boolean;
  footerAddressLine?: string;
  footerPhoneLine?: string;
  footerDisclaimerAr?: string;
  footerDisclaimerEn?: string;
}

export interface ClinicSettings {
  clinicName: string;
  clinicNameEn?: string;
  doctorName: string;
  doctorNameEn?: string;
  doctorTitle: string;
  doctorTitleEn?: string;
  specialtyId: SpecialtyId;
  subSpecialty?: string;
  licenseNumber?: string;
  phone: string;
  whatsappPhone?: string;
  address: string;
  city: string;
  currency: 'IQD' | 'USD';
  consultationFee: number;
  autoAttach3DToReport: boolean;
  showHeaderOnPrint: boolean;
  whatsappBookingEnabled: boolean;
  workingDays: number[];
  shiftStart: string;
  shiftEnd: string;
  slotDurationMinutes: number;
  language?: UiLanguage;
  themeMode?: ThemeMode;
  themeColorId?: MedicalThemeColorId;
  clinicLogoDataUrl?: string;
  doctorStampDataUrl?: string;
  doctorSignatureDataUrl?: string;
  splashEnabled?: boolean;
  copilotEnabled?: boolean;
  defaultPrintMode?: PrintDocumentMode;
  printDesign?: PrintDocumentDesignConfig;
}

export type Anatomy3DModelType =
  | 'dental_jaw'
  | 'facial_anatomy'
  | 'cardiac_heart'
  | 'ocular_eye'
  | 'neuro_brain_spine'
  | 'surgical_visceral'
  | 'orthopedic_msk'
  | 'ent_airway'
  | 'pulmonary_lungs'
  | 'urology_renal'
  | 'obgyn_pelvic'
  | 'none';

export type AnatomicalStructureCategory =
  | 'artery'
  | 'vein'
  | 'nerve'
  | 'muscle'
  | 'bone'
  | 'chamber'
  | 'valve'
  | 'lobe'
  | 'organ_part'
  | 'tooth'
  | 'ligament';

export type DentalToothCondition =
  | 'healthy'
  | 'caries'
  | 'filling'
  | 'filled'
  | 'crown'
  | 'root_canal'
  | 'rct'
  | 'implant'
  | 'missing'
  | 'extraction_planned'
  | 'fracture';

export interface DentalToothRecord {
  fdiNumber: string;
  condition: DentalToothCondition;
  surfaces?: ('M' | 'O' | 'D' | 'B' | 'L' | 'I')[];
  note?: string;
  updatedAt?: string;
}

export interface AnatomicalPinMark {
  id: string;
  modelType: Anatomy3DModelType;
  structureId: string;
  structureNameAr: string;
  structureNameEn: string;
  category: AnatomicalStructureCategory;
  position?: [number, number, number];
  coordinates3D?: [number, number, number];
  severity?: 'normal' | 'finding' | 'lesion' | 'target';
  note?: string;
  color: string;
  createdAt?: string;
}

export interface AnatomySnapshot {
  id: string;
  modelType: Anatomy3DModelType;
  imageDataUrl: string;
  pins: AnatomicalPinMark[];
  layerVisibility?: Record<string, boolean>;
  viewPreset?: string;
  caption?: string;
  createdAt: string;
}

export interface ProcedureEntry {
  id: string;
  name: string;
  nameEn?: string;
  category: AestheticProcedureCategory;
  deviceOrMaterial?: string;
  targetArea?: string;
  parameters?: string;
  sessionNumber?: number;
  totalSessions?: number;
  fee?: number;
  notes?: string;
}

export type CopilotAlertSeverity =
  | 'info'
  | 'caution'
  | 'warning'
  | 'high_risk'
  | 'critical_red';

export type CopilotAlertCategory =
  | 'drug_interaction'
  | 'overdose'
  | 'allergy_conflict'
  | 'pediatric_dose_error'
  | 'clinical_red_flag'
  | 'pregnancy_lactation_risk'
  | 'duplicate_therapy';

export interface CopilotClinicalAlert {
  id: string;
  category: CopilotAlertCategory;
  severity: CopilotAlertSeverity;
  titleAr: string;
  titleEn: string;
  messageAr: string;
  messageEn: string;
  offendingItems: string[];
  safeAlternativeAr?: string;
  safeAlternativeEn?: string;
}

export interface ClinicalSignal {
  id: string;
  domain:
    | 'allergy'
    | 'allergy_conflict'
    | 'ddx_workup'
    | 'diagnostic_gap'
    | 'drug_interaction'
    | 'medication_dose'
    | 'pregnancy_lactation'
    | 'renal_hepatic'
    | 'vital_red_flag'
    | 'general';
  severity: 'info' | 'caution' | 'high' | 'critical';
  titleAr: string;
  titleEn: string;
  detailAr: string;
  detailEn: string;
  involvedItems?: string[];
  safeAlternative?: string;
  suggestedOrders?: Array<{
    name: string;
    category: 'lab' | 'radiology' | 'histopathology';
  }>;
}

export interface PrescriptionItem {
  id: string;
  drugName: string;
  genericName?: string;
  brandName?: string;
  form?: string;
  dosage: string;
  dosageValue?: number;
  dosageUnit?: string;
  frequency: string;
  duration: string;
  instructions?: string;
  route?: string;
}

export interface DiagnosticOrderItem {
  id: string;
  type: 'lab' | 'radiology' | 'pathology';
  name: string;
  code?: string;
  urgency: 'routine' | 'urgent';
  notes?: string;
  resultSummary?: string;
  isAbnormal?: boolean;
}

export interface ReferralLetterRecord {
  targetSpecialtyOrHospital: string;
  reasonForReferral: string;
  clinicalSummary: string;
  urgency: 'routine' | 'urgent' | 'emergency';
  createdAt: string;
}

export type VisitKind =
  | 'consultation'
  | 'follow_up'
  | 'procedure'
  | 'lab_radiology_only';

export type QueueStatus =
  | 'waiting'
  | 'in_consultation'
  | 'awaiting_diagnostics'
  | 'completed'
  | 'cancelled'
  | 'no_show';

export interface PatientRecord {
  id: string;
  fileNumber: string;
  fullName: string;
  age: number;
  ageUnit?: 'years' | 'months';
  gender: 'male' | 'female';
  phone: string;
  address?: string;
  bloodGroup?: string;
  isPregnant?: boolean;
  isBreastfeeding?: boolean;
  latestWeightKg?: number;
  latestEgfr?: number;
  hasHepaticImpairment?: boolean;
  allergies: string[];
  chronicDiseases: string[];
  pastSurgeries: string[];
  currentMedications: string[];
  createdAt: string;
  updatedAt: string;
  importedFromLegacy?: boolean;
}

export interface ClinicalVisit {
  id: string;
  patientId: string;
  patientName: string;
  patientAge: number;
  patientGender: 'male' | 'female';
  patientPhone: string;
  specialtyId: SpecialtyId;
  visitKind: VisitKind;
  queueNumber: number;
  status: QueueStatus;
  visitDate: string;
  feeCharged?: number;
  consultationStep?: ConsultationStepId;
  chiefComplaint: string;
  historyOfPresentIllness: string;
  vitalSigns?: {
    bp?: string;
    hr?: string;
    temp?: string;
    rr?: string;
    spo2?: string;
    weight?: string;
    height?: string;
    rbs?: string;
  };
  examinationFindings: string;
  preliminaryDiagnosis?: string;
  differentialDiagnoses?: string[];
  diagnosis: string;
  icdCode?: string;
  procedures: ProcedureEntry[];
  diagnostics: DiagnosticOrderItem[];
  prescriptions: PrescriptionItem[];
  clinicalAdvice: string;
  nextFollowUpDate?: string;
  referralNote?: ReferralLetterRecord;
  anatomyPins?: AnatomicalPinMark[];
  anatomySnapshots?: AnatomySnapshot[];
  dentalChart?: DentalToothRecord[];
  createdAt: string;
  updatedAt: string;
}

export interface ClinicExpenseRecord {
  id: string;
  title: string;
  category: 'rent' | 'salaries' | 'consumables' | 'devices' | 'utilities' | 'other';
  amount: number;
  date: string;
}

export interface ManagedLicenseRecord {
  id: string;
  licenseKey: string;
  clinicName: string;
  doctorName: string;
  doctorPhone: string;
  governorate?: string;
  tier: LicenseTier;
  status: 'active' | 'suspended' | 'expired' | 'wiped';
  quotas: PlanQuotaConfig;
  usage: {
    aiScribesUsed: number;
    whatsappMessagesUsed: number;
    activeStaffSeats: number;
  };
  maxDevices: number;
  boundDeviceIds: string[];
  issuedAt: string;
  expiresAt: string;
  remoteWipeTriggeredAt?: string;
  wipeReason?: string;
  notes?: string;
}

export interface SuperAdminAuditLog {
  id: string;
  timestamp: string;
  action:
    | 'ISSUE_LICENSE'
    | 'SUSPEND_LICENSE'
    | 'ACTIVATE_LICENSE'
    | 'EXTEND_LICENSE'
    | 'RESET_QUOTA'
    | 'REMOTE_WIPE'
    | 'UNBIND_DEVICES';
  licenseKey: string;
  clinicName: string;
  details: string;
}

// ============================================================================
// Dynamic Smart Queue & WhatsApp Booking Contracts (Unified with booking-engine)
// ============================================================================

export type QueueVisitType = 'new' | 'follow-up' | 'lab-return' | 'waitlist';

export type QueueItemStatus =
  | 'waiting'
  | 'awaiting-confirmation'
  | 'confirmed'
  | 'in-progress'
  | 'in_consultation'
  | 'awaiting-labs'
  | 'completed'
  | 'cancelled'
  | 'waitlist'
  | 'latecomer';

export interface ClinicBookingSettings {
  clinicId: string;
  clinicName: string;
  doctorName: string;
  whatsappNumber: string;
  phoneNumberId: string;
  googleReviewUrl?: string;
  workStartTime: string;
  avgConsultMinutes: number;
  reminderLeadMinutes: number;
  confirmationGraceMinutes: number;
  delayOffsetMinutes: number;
  autoReplacementEnabled: boolean;
  newVisitFee: number;
  followUpFee: number;
  whatsappEnabled?: boolean;
  autoReminderHoursBefore?: number;
  autoReplaceNoShowMinutes?: number;
  slotDurationMinutes?: number;
  shiftStart?: string;
  shiftEnd?: string;
  locationMapUrl?: string;
}

export interface QueueItem {
  id: string;
  clinicId: string;
  ticketNumber: number;
  queueNumber?: number;
  patientId?: string;
  patientName: string;
  patientPhone: string;
  age?: string;
  patientAge?: number;
  patientGender?: 'male' | 'female';
  visitType: QueueVisitType;
  visitKind?: VisitKind;
  status: QueueItemStatus;
  feeAmount: number;
  isFreeReentry?: boolean;
  bookedAt: string;
  scheduledTime?: string;
  expectedStartTime: string;
  expectedTimeFormatted: string;
  estimatedWaitMinutes: number;
  source:
    | 'reception'
    | 'whatsapp-bot'
    | 'waitlist-promoted'
    | 'doctor-lab-return';
  confirmedAt?: string;
  reminderSentAt?: string;
  confirmationDeadline?: string;
  labOrderSummary?: string;
  notes?: string;
}

export interface OutboundWhatsAppAction {
  toPhone: string;
  patientName: string;
  text: string;
  messageText?: string;
  waMeUrl: string;
  reason:
    | 'booking-prompt'
    | 'booking-confirmed'
    | 'status-check'
    | 'arrival-reminder'
    | 'waitlist-offer'
    | 'moved-to-latecomers'
    | 'delay-shift'
    | 'bulk-postponement';
}

export interface WhatsAppConversationSession {
  phone: string;
  clinicId: string;
  state:
    | 'IDLE'
    | 'BOOKING_AWAITING_NAME'
    | 'BOOKING_AWAITING_TYPE'
    | 'AWAITING_ARRIVAL_CONFIRM'
    | 'WAITLIST_OFFER_SENT'
    | 'CONFIRMED';
  activeQueueItemId?: string;
  tempPatientName?: string;
  offeredTicketNumber?: number;
  updatedAt: string;
}

export type PatientBookingSession = WhatsAppConversationSession;
