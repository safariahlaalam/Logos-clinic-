// ============================================================================
// LOGOS Clinic — Canonical Domain Types & Clinical Contracts (Unified v2)
// ============================================================================

export type UiLanguage = 'ar' | 'en';
export type ThemeMode = 'light' | 'dark' | 'system';

export interface BilingualText {
  ar: string;
  en: string;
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

export type SubscriptionPlanId = 'starter' | 'pro' | 'pro_ai' | 'enterprise';
export type LicenseTier = SubscriptionPlanId;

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
    monthlyPriceIqd: 50000,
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
    monthlyPriceIqd: 100000,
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
    monthlyPriceIqd: 150000,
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
    monthlyPriceIqd: 250000,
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

export function calculatePlanQuotas(tier: LicenseTier | string = 'pro_ai'): PlanQuotaConfig {
  return (
    SUBSCRIPTION_PLANS.find((plan) => plan.id === tier) ||
    SUBSCRIPTION_PLANS.find((plan) => plan.id === 'pro_ai')!
  );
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

export interface SpecialtyDefaultProcedure {
  name: string;
  nameEn?: string;
  category: AestheticProcedureCategory;
  defaultFee?: number;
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
  quickTemplates?: {
    chiefComplaints?: string[];
    diagnoses?: string[];
    labs?: string[];
    radiology?: string[];
    medications?: {
      drugName: string;
      dosage: string;
      frequency: string;
      duration: string;
      instructions?: string;
    }[];
  };
}

// ============================================================================
// 1. Print Document & Prescription Designer Settings
// ============================================================================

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

// ============================================================================
// 2. Clinic Settings
// ============================================================================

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
  copilotEnabled?: boolean;
  defaultPrintMode?: PrintDocumentMode;
  printDesign?: PrintDocumentDesignConfig;
}

// ============================================================================
// 3. 3D Anatomy & Dental Jaw Models
// ============================================================================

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
  | 'filled'
  | 'crown'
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

// ============================================================================
// 4. Procedures & Clinical Safety Copilot
// ============================================================================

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

// ============================================================================
// 5. Medications, Diagnostics & Clinical Visits
// ============================================================================

export interface PrescriptionItem {
  id: string;
  drugName: string;
  genericName?: string;
  form?: string;
  dosage: string;
  frequency: string;
  duration: string;
  instructions?: string;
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
  diagnosis: string;
  icdCode?: string;
  procedures: ProcedureEntry[];
  diagnostics: DiagnosticOrderItem[];
  prescriptions: PrescriptionItem[];
  clinicalAdvice: string;
  nextFollowUpDate?: string;
  anatomyPins?: AnatomicalPinMark[];
  anatomySnapshots?: AnatomySnapshot[];
  dentalChart?: DentalToothRecord[];
  createdAt: string;
  updatedAt: string;
}

// ============================================================================
// 6. Finance & Super Admin License Management
// ============================================================================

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
