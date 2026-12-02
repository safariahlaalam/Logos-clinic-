// ============================================================================
// LOGOS Clinic — Core Domain Types & Contracts (Unified v2)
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
  maxDoctors: number;
  maxDevices: number;
  maxDailyBookings: number;
  aiScribeMonthlyLimit: number;
  monthlyAiScribes: number;
  monthlyWhatsAppMessages: number;
  monthlyVoiceMinutes: number;
  whatsappAutoEnabled: boolean;
  anatomy3DEnabled: boolean;
  financeAnalyticsEnabled: boolean;
  customBrandingEnabled: boolean;
}

export function calculatePlanQuotas(tier: LicenseTier | string = 'pro_ai'): PlanQuotaConfig {
  switch (tier) {
    case 'starter':
      return {
        id: 'starter',
        planName: 'Starter',
        nameAr: 'الباقة الأساسية',
        nameEn: 'Starter',
        monthlyPriceUsd: 39,
        maxDoctors: 1,
        maxDevices: 2,
        maxDailyBookings: 35,
        aiScribeMonthlyLimit: 120,
        monthlyAiScribes: 120,
        monthlyWhatsAppMessages: 200,
        monthlyVoiceMinutes: 180,
        whatsappAutoEnabled: false,
        anatomy3DEnabled: true,
        financeAnalyticsEnabled: false,
        customBrandingEnabled: false,
      };
    case 'pro':
      return {
        id: 'pro',
        planName: 'Pro Clinic',
        nameAr: 'الباقة الاحترافية',
        nameEn: 'Pro Clinic',
        monthlyPriceUsd: 79,
        maxDoctors: 3,
        maxDevices: 3,
        maxDailyBookings: 100,
        aiScribeMonthlyLimit: 400,
        monthlyAiScribes: 400,
        monthlyWhatsAppMessages: 1000,
        monthlyVoiceMinutes: 600,
        whatsappAutoEnabled: true,
        anatomy3DEnabled: true,
        financeAnalyticsEnabled: true,
        customBrandingEnabled: true,
      };
    case 'enterprise':
      return {
        id: 'enterprise',
        planName: 'Enterprise Center',
        nameAr: 'باقة المراكز التخصصية',
        nameEn: 'Enterprise Center',
        monthlyPriceUsd: 199,
        maxDoctors: 15,
        maxDevices: 10,
        maxDailyBookings: 500,
        aiScribeMonthlyLimit: 3000,
        monthlyAiScribes: 3000,
        monthlyWhatsAppMessages: 6000,
        monthlyVoiceMinutes: 3600,
        whatsappAutoEnabled: true,
        anatomy3DEnabled: true,
        financeAnalyticsEnabled: true,
        customBrandingEnabled: true,
      };
    case 'pro_ai':
    default:
      return {
        id: 'pro_ai',
        planName: 'Pro AI Clinical',
        nameAr: 'باقة الذكاء السريري المتكاملة',
        nameEn: 'Pro AI Clinical',
        monthlyPriceUsd: 119,
        maxDoctors: 5,
        maxDevices: 5,
        maxDailyBookings: 200,
        aiScribeMonthlyLimit: 1000,
        monthlyAiScribes: 1000,
        monthlyWhatsAppMessages: 2500,
        monthlyVoiceMinutes: 1500,
        whatsappAutoEnabled: true,
        anatomy3DEnabled: true,
        financeAnalyticsEnabled: true,
        customBrandingEnabled: true,
      };
  }
}

export type SpecialtyId =
  | 'dentistry'
  | 'dental_general'
  | 'dermatology'
  | 'plastic_surgery'
  | 'cardiology'
  | 'ophthalmology'
  | 'neurology'
  | 'neurosurgery'
  | 'general_surgery'
  | 'orthopedics'
  | 'pediatrics'
  | 'pediatrics_general'
  | 'internal_medicine'
  | 'internal_general'
  | 'obgyn'
  | 'obgyn_general'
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

export interface SpecialtyConfig {
  id: SpecialtyId;
  category: SpecialtyCategoryId;
  nameAr: string;
  nameEn: string;
  iconName?: string;
  anatomyModel: Anatomy3DModelType;
  supportsProcedures?: boolean;
  supportsBeforeAfter?: boolean;
  supportsSessionTracker?: boolean;
  defaultProcedures?: {
    name: string;
    nameEn?: string;
    category: AestheticProcedureCategory;
    defaultFee?: number;
  }[];
  quickTemplates?: {
    chiefComplaints?: string[];
    diagnoses?: string[];
    labs?: string[];
    radiology?: string[];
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

export type PrintMarginPreset = 'compact' | 'standard' | 'spacious';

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
  showPatientBarcode?: boolean;
  showClinicalSafetyBar?: boolean;
  includeAnatomySnapshotOnReport?: boolean;
  bilingualHeaders?: boolean;
  marginPreset?: PrintMarginPreset;
  qrCodeValue?: string;
  qrCodeLabel?: string;
  footerAddressLine?: string;
  footerPhoneLine?: string;
  footerDisclaimerAr?: string;
  footerDisclaimerEn?: string;
  clinicLogoAssetId?: string;
  doctorSignatureAssetId?: string;
  doctorStampAssetId?: string;
  clinicLogoDataUrl?: string;
  doctorSignatureDataUrl?: string;
  doctorStampDataUrl?: string;
}

// ============================================================================
// 2. Clinic Settings & Onboarding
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
  reducedMotion?: boolean;
  keyboardShortcutsEnabled?: boolean;
  copilotEnabled?: boolean;
  copilotAutoSuggest?: boolean;
  copilotSeverityThreshold?: CopilotAlertSeverity;
  enablePediatricVisualEducation?: boolean;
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
  mediaAssetId?: string;
  pins: AnatomicalPinMark[];
  layerVisibility?: Record<string, boolean>;
  viewPreset?: string;
  caption?: string;
  createdAt: string;
}

// ============================================================================
// 4. Procedures, Lasers, Injections & Before/After Gallery
// ============================================================================

export type AestheticProcedureCategory =
  | 'laser'
  | 'injection'
  | 'surgical_aesthetic'
  | 'dental_procedure'
  | 'skin_therapy'
  | 'general_procedure';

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

export interface BeforeAfterPhotoPair {
  id: string;
  patientId: string;
  visitId: string;
  procedureTitle: string;
  beforeImageUrl: string;
  afterImageUrl: string;
  beforeAssetId?: string;
  afterAssetId?: string;
  dateBefore: string;
  dateAfter: string;
  notes?: string;
}

export interface SessionTrackerState {
  packageName: string;
  currentSession: number;
  totalSessions: number;
  nextRecommendedDate?: string;
  completedDates: string[];
}

// ============================================================================
// 5. Smart Autocomplete / Typeahead Dictionary
// ============================================================================

export type ClinicalFieldKey =
  | 'chiefComplaint'
  | 'historyOfPresentIllness'
  | 'examinationFindings'
  | 'diagnosis'
  | 'procedures'
  | 'labs'
  | 'radiology'
  | 'pathology'
  | 'medications'
  | 'clinicalAdvice';

export interface AutocompleteItem {
  id: string;
  value: string;
  labelAr?: string;
  labelEn?: string;
  category?: string;
  fieldType?: ClinicalFieldKey;
  defaultDoseOrDetail?: string;
  icdCode?: string;
  keywords?: string[];
  specialtyIds?: SpecialtyId[];
  crossSpecialtyIds?: SpecialtyId[];
  priority?: number;
  maxSingleDoseMg?: number;
  maxDailyDoseMg?: number;
  lethalDoseMg?: number;
  pediatricMgPerKg?: number;
  pregnancyRisk?: 'safe' | 'caution' | 'contraindicated';
  renalAdjustmentRequired?: boolean;
}

// ============================================================================
// 6. LOGOS Clinical Safety Engine & Companion Copilot Contracts
// ============================================================================

export type ClinicalSignalSeverity = 'info' | 'caution' | 'high' | 'critical';

export type ClinicalSignalDomain =
  | 'allergy'
  | 'medication_dose'
  | 'drug_interaction'
  | 'renal_hepatic'
  | 'pregnancy_lactation'
  | 'vital_red_flag'
  | 'ddx_workup';

export interface ClinicalSignal {
  id: string;
  domain: ClinicalSignalDomain;
  severity: ClinicalSignalSeverity;
  titleAr: string;
  titleEn: string;
  detailAr: string;
  detailEn: string;
  involvedItems?: string[];
  safeAlternative?: string;
  suggestedOrders?: {
    name: string;
    category: 'lab' | 'radiology' | 'histopathology';
  }[];
  acknowledgedAt?: string;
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
  | 'lethal_dose'
  | 'allergy_conflict'
  | 'pediatric_dose_error'
  | 'clinical_red_flag'
  | 'pregnancy_lactation_risk'
  | 'renal_hepatic_adjustment'
  | 'duplicate_therapy'
  | 'guideline_gap';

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
  evidenceSource?: string;
  requiresOverride?: boolean;
  acknowledgedBy?: string;
  acknowledgedAt?: string;
  overrideReason?: string;
}

export interface CopilotOverrideRecord {
  alertId: string;
  category: CopilotAlertCategory;
  severity: CopilotAlertSeverity;
  offendingItems: string[];
  reason: string;
  doctorName: string;
  overriddenAt: string;
}

export interface CopilotQuickSuggestion {
  id: string;
  targetField: ClinicalFieldKey;
  label: string;
  labelAr?: string;
  detail?: string;
  confidence?: number;
  diagnosticType?: 'lab' | 'radiology' | 'pathology';
  medicationDraft?: Partial<PrescriptionItem>;
}

export interface CopilotLiveInsight {
  status: 'idle' | 'listening' | 'analyzing' | 'ready' | 'caution' | 'alert_red';
  differentialDiagnoses: CopilotQuickSuggestion[];
  suggestedLabs: CopilotQuickSuggestion[];
  suggestedImaging: CopilotQuickSuggestion[];
  suggestedPathology: CopilotQuickSuggestion[];
  suggestedTreatments: CopilotQuickSuggestion[];
  alerts: CopilotClinicalAlert[];
  clinicalNoteAr?: string;
  clinicalNoteEn?: string;
  redFlagsDetected?: string[];
  updatedAt: string;
}

// ============================================================================
// 7. Pediatrics Visual Education & Clinical Charts Suite
// ============================================================================

export interface PediatricGrowthPoint {
  date: string;
  ageMonths: number;
  weightKg: number;
  heightCm: number;
  headCircumferenceCm?: number;
  bmi?: number;
  weightPercentile?: number;
  weightZScore?: number;
  heightPercentile?: number;
  heightZScore?: number;
  headPercentile?: number;
  bmiPercentile?: number;
}

export interface PediatricVaccineRecord {
  id: string;
  name: string;
  nameAr: string;
  recommendedAgeMonths: number;
  status: 'given' | 'due_now' | 'upcoming' | 'overdue';
  dateGiven?: string;
  batchNumber?: string;
}

export interface PediatricMilestoneCheck {
  id: string;
  domain: 'gross_motor' | 'fine_motor' | 'language' | 'social';
  ageMonths: number;
  labelAr: string;
  labelEn: string;
  achieved: boolean;
}

export interface PediatricCalculatedDose {
  drugName: string;
  doseMgPerKg: string;
  concentrationLabel?: string;
  calculatedMgPerDose?: number;
  calculatedMlPerDose?: number;
  calculatedVolumeOrDose: string;
  frequency: string;
  maxDailyLimitExceeded?: boolean;
}

export type PediatricVisualTopicCategory =
  | 'fever_care'
  | 'ors_hydration'
  | 'inhaler_spacer'
  | 'ear_eye_drops'
  | 'danger_signs'
  | 'nutrition_feeding'
  | 'vaccination_aftercare';

export interface PediatricVisualEducationCard {
  id: string;
  category: PediatricVisualTopicCategory;
  titleAr: string;
  titleEn: string;
  keyStepsAr: string[];
  keyStepsEn?: string[];
  includedInPrint?: boolean;
  sharedViaWhatsapp?: boolean;
}

export interface PediatricVitalCentiles {
  hrStatus?: 'low' | 'normal' | 'high';
  rrStatus?: 'low' | 'normal' | 'high';
  bpStatus?: 'normal' | 'elevated' | 'hypertensive';
}

export interface PediatricsVisitData {
  sex?: 'male' | 'female';
  ageMonths?: number;
  weightKg?: number;
  heightCm?: number;
  headCircumferenceCm?: number;
  weightPercentile?: string;
  heightPercentile?: string;
  headPercentile?: string;
  bmiPercentile?: string;
  weightZScore?: number;
  heightZScore?: number;
  growthPercentileNote?: string;
  counselingNotes?: string;
  feedingType?: 'exclusive_breastfeeding' | 'formula' | 'mixed' | 'solid_family';
  vaccinesDueOrGiven?: string[];
  vaccineRecords?: PediatricVaccineRecord[];
  developmentalMilestonesStatus?: 'on_track' | 'monitor' | 'delayed';
  developmentalNotes?: string;
  milestoneChecks?: PediatricMilestoneCheck[];
  redFlagsChecked?: string[];
  calculatedDoses?: PediatricCalculatedDose[];
  growthHistory?: PediatricGrowthPoint[];
  vitalCentiles?: PediatricVitalCentiles;
  visualEducationShared?: PediatricVisualEducationCard[];
  dehydrationAssessment?: {
    level: 'none' | 'mild_moderate' | 'severe';
    score: number;
    signs: string[];
  };
  painAssessment?: {
    scale: 'wong_baker' | 'flacc';
    score: number;
    interpretation: string;
  };
  bilirubinAssessment?: {
    ageHours: number;
    totalBilirubinMgDl: number;
    gestationalAgeWeeks?: number;
    riskZone: 'low' | 'low_intermediate' | 'high_intermediate' | 'high';
    phototherapyIndicated: boolean;
  };
  midParentalHeight?: {
    fatherHeightCm: number;
    motherHeightCm: number;
    targetHeightCm: number;
    rangeMinCm: number;
    rangeMaxCm: number;
  };
}

// ============================================================================
// 8. Medications, Labs/Radiology/Pathology, Referral & Print Modes
// ============================================================================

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
  route?:
    | 'oral'
    | 'iv'
    | 'im'
    | 'sc'
    | 'topical'
    | 'inhalation'
    | 'ophthalmic'
    | 'otic'
    | 'rectal';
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

export interface ReferralLetterData {
  id?: string;
  referredTo?: string;
  targetSpecialty?: string;
  referralDate?: string;
  referredToDoctorName?: string;
  referredToSpecialty?: string;
  referredToHospitalOrClinic?: string;
  urgency?: 'routine' | 'urgent' | 'emergency';
  openingGreeting?: string;
  clinicalSummary: string;
  reasonForReferral: string;
  attachedDiagnostics?: string[];
  includeDoctorSignature?: boolean;
  includeDoctorStamp?: boolean;
  createdAt?: string;
}

export type PrintDocumentMode =
  | 'prescription_only'
  | 'full_report_without_rx'
  | 'full_report_with_rx'
  | 'referral_letter';

export interface StructuredPrescription {
  chiefComplaint?: string;
  historyOfPresentIllness?: string;
  examinationFindings?: string;
  diagnosis?: string;
  medications: PrescriptionItem[];
  diagnostics?: DiagnosticOrderItem[];
  procedures?: ProcedureEntry[];
  clinicalAdvice?: string;
  followUpDate?: string;
}

// ============================================================================
// 9. Voice-to-Full-Report AI
// ============================================================================

export interface VoiceFullReportResult {
  rawTranscript: string;
  filteredClinicalTranscript: string;
  chiefComplaint: string;
  historyOfPresentIllness: string;
  pastMedicalAndSurgicalHistory: string;
  physicalExamination: string;
  provisionalDiagnosis: string;
  proceduresPerformed: ProcedureEntry[];
  diagnosticOrders: DiagnosticOrderItem[];
  medications: PrescriptionItem[];
  treatmentPlanAndAdvice: string;
  followUpDate?: string;
  confidenceScore: number;
}

// ============================================================================
// 10. Patient Record, Visit, Queue, Media Assets & Audit Logs
// ============================================================================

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
  preferredLanguage?: UiLanguage;
  isPregnant?: boolean;
  isBreastfeeding?: boolean;
  latestWeightKg?: number;
  latestEgfr?: number;
  hasHepaticImpairment?: boolean;
  emergencyContact?: string;
  allergies: string[];
  chronicDiseases: string[];
  chronicConditions?: string[];
  pastSurgeries: string[];
  currentMedications: string[];
  beforeAfterGallery?: BeforeAfterPhotoPair[];
  sessionTrackers?: SessionTrackerState[];
  createdAt: string;
  updatedAt: string;
  importedFromLegacy?: boolean;
}

export interface VisitPrintLogItem {
  mode: PrintDocumentMode;
  paperSize: PrintPaperSize;
  printedAt: string;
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
  pediatricsData?: PediatricsVisitData;
  referralLetter?: ReferralLetterData;
  copilotOverrides?: CopilotOverrideRecord[];
  printHistory?: VisitPrintLogItem[];
  createdAt: string;
  updatedAt: string;
}

export type MediaAssetKind =
  | 'clinic_logo'
  | 'doctor_signature'
  | 'doctor_stamp'
  | 'before_after'
  | 'anatomy_snapshot'
  | 'attachment';

export interface MediaAssetRecord {
  id: string;
  kind: MediaAssetKind;
  ownerId: string;
  mimeType: string;
  dataUrl: string;
  sizeBytes: number;
  label?: string;
  createdAt: string;
  updatedAt: string;
}

export interface ClinicalDraftSnapshot {
  draftKey: string;
  visitId: string;
  patientId: string;
  payload: Partial<ClinicalVisit>;
  savedAt: string;
}

export interface AuditLogEntry {
  id: string;
  action:
    | 'visit_saved'
    | 'visit_deleted'
    | 'prescription_printed'
    | 'report_printed'
    | 'pediatric_handout_printed'
    | 'referral_created'
    | 'patient_created'
    | 'settings_updated'
    | 'copilot_alert_acknowledged'
    | 'copilot_alert_overridden'
    | 'backup_exported'
    | 'backup_restored';
  actorName: string;
  targetLabel: string;
  details?: string;
  createdAt: string;
}

// ============================================================================
// 11. Python Finance Analytics & Legacy AI Importer
// ============================================================================

export type FinancePeriodPreset = '30d' | '90d' | '6m' | '1y' | 'custom';

export interface ClinicExpenseRecord {
  id: string;
  title: string;
  category: 'rent' | 'salaries' | 'consumables' | 'devices' | 'utilities' | 'other';
  amount: number;
  date: string;
}

export interface ClinicFinanceDataPoint {
  dateLabel: string;
  revenue: number;
  expenses: number;
  netProfit: number;
  patientsCount: number;
}

export interface ClinicFinanceAnalyticsResult {
  periodLabel: string;
  totalRevenue: number;
  totalExpenses: number;
  netProfit: number;
  profitMarginPercent: number;
  totalConsultationsCount: number;
  totalProceduresCount: number;
  averageRevenuePerPatient: number;
  series: ClinicFinanceDataPoint[];
  topProcedures: { name: string; count: number; revenue: number }[];
  generatedByEngine: 'python_pyodide' | 'ts_fallback';
}

export interface ImportedPatientRecord {
  sourceRowIndex: number;
  mappedPatient: Partial<PatientRecord>;
  mappedLastVisit?: Partial<ClinicalVisit>;
  unmappedRawFields: Record<string, string>;
  confidence: 'high' | 'medium' | 'low';
  notes?: string;
}

// ============================================================================
// 12. Smart WhatsApp Booking Engine, Queue & Recovery Types
// ============================================================================

export type QueueVisitType =
  | 'new'
  | 'follow-up'
  | 'lab-return'
  | 'waitlist'
  | 'emergency';

export type DynamicQueueItemStatus =
  | 'waiting'
  | 'awaiting-confirmation'
  | 'confirmed'
  | 'in-progress'
  | 'completed'
  | 'waitlist'
  | 'latecomer'
  | 'cancelled'
  | 'no-show';

export interface QueueItem {
  id: string;
  clinicId?: string;
  ticketNumber: number;
  patientName: string;
  patientPhone: string;
  visitType: QueueVisitType;
  status: DynamicQueueItemStatus;
  feeAmount?: number;
  bookedAt: string;
  expectedStartTime: string;
  expectedTimeFormatted: string;
  estimatedWaitMinutes: number;
  source?: 'reception' | 'whatsapp-bot' | 'waitlist-promoted' | 'online';
  reminderSentAt?: string;
  confirmationDeadline?: string;
  confirmedAt?: string;
  notes?: string;
}

export interface ClinicBookingSettings {
  clinicId: string;
  clinicName: string;
  doctorName: string;
  whatsappNumber: string;
  phoneNumberId?: string;
  googleReviewUrl: string;
  workStartTime: string;
  avgConsultMinutes: number;
  reminderLeadMinutes: number;
  confirmationGraceMinutes: number;
  delayOffsetMinutes: number;
  autoReplacementEnabled: boolean;
  newVisitFee: number;
  followUpFee: number;
}

export type WhatsAppConversationState =
  | 'IDLE'
  | 'AWAITING_ARRIVAL_CONFIRM'
  | 'WAITLIST_OFFER_SENT'
  | 'BOOKING_AWAITING_NAME'
  | 'BOOKING_AWAITING_TYPE';

export interface WhatsAppConversationSession {
  phone: string;
  clinicId: string;
  state: WhatsAppConversationState;
  activeQueueItemId?: string;
  offeredTicketNumber?: number;
  tempPatientName?: string;
  updatedAt: string;
}

export interface OutboundWhatsAppAction {
  toPhone: string;
  patientName: string;
  text: string;
  waMeUrl: string;
  reason:
    | 'booking-prompt'
    | 'booking-confirmed'
    | 'arrival-reminder'
    | 'waitlist-offer'
    | 'moved-to-latecomers'
    | 'status-check'
    | 'bulk-postponement'
    | 'delay-shift'
    | 'recovery-followup'
    | 'google-review';
}

export type RecoveryStatus =
  | 'pending'
  | 'improved'
  | 'slight'
  | 'same'
  | 'no_response';

// ============================================================================
// 13. Super Admin License Management Types
// ============================================================================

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
  lastHeartbeatAt?: string;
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
export interface SubscriptionPlanConfig {
  id: string;
  tier: 'starter' | 'pro' | 'enterprise';
  name: string;
  nameAr: string;
  nameEn: string;
  priceMonthlyIqd: number;
  priceMonthlyUsd: number;
  maxDevices: number;
  voiceMinutesLimit: number;
  aiScribesLimit: number;
  whatsappMessagesLimit: number;
  featuresAr: string[];
  featuresEn: string[];
}

export const SUBSCRIPTION_PLANS: SubscriptionPlanConfig[] = [
  {
    id: 'plan-starter',
    tier: 'starter',
    name: 'Starter Clinic',
    nameAr: 'الباقة الأساسية للعيادات',
    nameEn: 'Starter Clinic',
    priceMonthlyIqd: 50000,
    priceMonthlyUsd: 35,
    maxDevices: 2,
    voiceMinutesLimit: 120,
    aiScribesLimit: 150,
    whatsappMessagesLimit: 300,
    featuresAr: ['إدارة الطابور والمرضى', 'الوصفة الإلكترونية والطباعة', 'حساب طبيب + استقبال'],
    featuresEn: ['Queue & EMR Management', 'Electronic Rx & Printing', 'Doctor + Reception RBAC'],
  },
  {
    id: 'plan-pro',
    tier: 'pro',
    name: 'Pro AI Clinical',
    nameAr: 'الباقة الاحترافية بالذكاء السريري',
    nameEn: 'Pro AI Clinical',
    priceMonthlyIqd: 100000,
    priceMonthlyUsd: 70,
    maxDevices: 4,
    voiceMinutesLimit: 600,
    aiScribesLimit: 1000,
    whatsappMessagesLimit: 1500,
    featuresAr: ['المدوّن الصوتي AI الكامل', 'محرك الأمان الدوائي اللحظي', 'التشريح 3D وأتمتة واتساب'],
    featuresEn: ['Full AI Voice Scribe', 'Real-Time Safety Copilot', '3D Anatomy & WhatsApp Bot'],
  },
  {
    id: 'plan-enterprise',
    tier: 'enterprise',
    name: 'Medical Center Enterprise',
    nameAr: 'باقة المراكز الطبية التخصصية',
    nameEn: 'Medical Center Enterprise',
    priceMonthlyIqd: 200000,
    priceMonthlyUsd: 140,
    maxDevices: 10,
    voiceMinutesLimit: 2500,
    aiScribesLimit: 5000,
    whatsappMessagesLimit: 5000,
    featuresAr: ['أجهزة غير محدودة للطاقم', 'دعم جميع التخصصات والعيادات', 'نسخ احتياطي وتقارير مالية متقدمة'],
    featuresEn: ['Multi-Device Clinic Staff', 'All Specialties Enabled', 'Advanced Finance & Backups'],
  },
];
