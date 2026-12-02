// ============================================================================
// LOGOS Clinic — Core Domain Types & Contracts (100% Backwards Compatible)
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

export interface PlanQuotaConfig {
  id: SubscriptionPlanId;
  nameAr: string;
  nameEn: string;
  monthlyPriceUsd: number;
  maxDoctors: number;
  maxDailyBookings: number;
  aiScribeMonthlyLimit: number;
  whatsappAutoEnabled: boolean;
  anatomy3DEnabled: boolean;
  financeAnalyticsEnabled: boolean;
  customBrandingEnabled: boolean;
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
  | 'psychiatry';

// ============================================================================
// 1. Print Document & Prescription Designer Settings (Phase 11)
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
  prescriptionPaperSize: PrintPaperSize; // الافتراضي A5 للوصفة
  reportPaperSize: PrintPaperSize; // الافتراضي A4 للتقرير والتحويل
  headerLayout: 'split_bilingual' | 'centered_emblem' | 'minimal_bar';
  showLogo: boolean;
  showWatermark: boolean;
  watermarkOpacity?: number; // 0.03 - 0.14
  showDoctorSignature: boolean;
  showDoctorStamp: boolean;
  showQrCode: boolean;
  showPatientBarcode?: boolean;
  showClinicalSafetyBar?: boolean;
  includeAnatomySnapshotOnReport?: boolean;
  bilingualHeaders?: boolean;
  marginPreset?: PrintMarginPreset;
  qrCodeValue?: string; // رقم الهاتف أو رابط واتساب الحجز
  qrCodeLabel?: string;
  footerAddressLine?: string;
  footerPhoneLine?: string;
  footerDisclaimerAr?: string;
  footerDisclaimerEn?: string;
  /** معرفات الصور المخزنة في IndexedDB لمنع امتلاء localStorage */
  clinicLogoAssetId?: string;
  doctorSignatureAssetId?: string;
  doctorStampAssetId?: string;
  /** حقول اختيارية مؤقتة للمعاينة السريعة أو التوافق العكسي */
  clinicLogoDataUrl?: string;
  doctorSignatureDataUrl?: string;
  doctorStampDataUrl?: string;
}

// ============================================================================
// 2. Clinic Settings & Onboarding (كشفية موحدة + تصميم الوصفة + كوبايلوت)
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
  /** كشفية موحدة واحدة فقط (بدون تقسيم مراجع جديد/قديم) */
  consultationFee: number;
  /** إضافة لقطات/نقاط المجسم ثلاثي الأبعاد إلى التقرير الطبي اختيارياً */
  autoAttach3DToReport: boolean;
  /** إظهار اسم العيادة والطبيب في ترويسة الوصفة والتقرير */
  showHeaderOnPrint: boolean;
  /** السماح بالحجز الذاتي عبر واتساب */
  whatsappBookingEnabled: boolean;
  workingDays: number[]; // 0 = Sun ... 6 = Sat
  shiftStart: string; // "15:00"
  shiftEnd: string; // "21:00"
  slotDurationMinutes: number;
  /** إعدادات الواجهة والمساعد الطبي السريري (LOGOS Clinical Assistant) */
  language?: UiLanguage;
  themeMode?: ThemeMode;
  reducedMotion?: boolean;
  keyboardShortcutsEnabled?: boolean;
  copilotEnabled?: boolean;
  copilotAutoSuggest?: boolean;
  copilotSeverityThreshold?: CopilotAlertSeverity;
  enablePediatricVisualEducation?: boolean;
  defaultPrintMode?: PrintDocumentMode;
  /** قالب تصميم الوصفات والتقارير والتحويلات المحفوظ */
  printDesign?: PrintDocumentDesignConfig;
}

// ============================================================================
// 3. 3D Anatomy & Dental Jaw Models (تخصيص دقيق لكل اختصاص)
// ============================================================================

export type Anatomy3DModelType =
  | 'dental_jaw' // طب الأسنان فقط (الفكين والأسنان)
  | 'facial_anatomy' // تشريح الوجه لأطباء الأسنان والتجميل (عضلات + العصب الخامس والسابع + أوعية)
  | 'cardiac_heart' // القلبية (حجرات، صمامات، شرايين تاجية)
  | 'ocular_eye' // العيون (القرنية، العدسة، الشبكية، العصب البصري)
  | 'neuro_brain_spine' // الجراحة العصبية وطب الأعصاب (الدماغ، الفصوص، العمود الفقري، المسارات)
  | 'surgical_visceral' // الجراحة العامة والباطنية المتخصصة (الأعضاء الداخلية والأوعية)
  | 'orthopedic_msk' // العظام والمفاصل (المفاصل، الأربطة، العمود الفقري)
  | 'ent_airway' // الأنف والأذن والحنجرة (الجيوب، الأذن، الحنجرة)
  | 'urology_renal' // البولية (الكلى، الحالب، المثانة، البروستات)
  | 'obgyn_pelvic' // النسائية والتوليد (الرحم، المبايض، الحوض)
  | 'none'; // الاختصاصات غير الجراحية مثل طب الأطفال (تُستبدل بمخططات وأدوات طب الأطفال)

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
  fdiNumber: string; // e.g., "11", "26", "48"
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
  position: [number, number, number];
  severity?: 'normal' | 'finding' | 'lesion' | 'target';
  note?: string;
  color: string;
  createdAt: string;
}

export interface AnatomySnapshot {
  id: string;
  modelType: Anatomy3DModelType;
  /** قد يُخزن الرابط المضغوط أو معرف IndexedDB */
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
// 5. Smart Autocomplete / Typeahead Dictionary (+200 خيار لكل حقل واختصاص)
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
  /** للتداخل السريري الذكي بين الاختصاصات (مثل الباطنية والجراحة العامة) */
  crossSpecialtyIds?: SpecialtyId[];
  priority?: number;
  /** بيانات أمان دوائي مدمجة للتحقق الفوري بواسطة LOGOS Clinical Assistant */
  maxSingleDoseMg?: number;
  maxDailyDoseMg?: number;
  lethalDoseMg?: number;
  pediatricMgPerKg?: number;
  pregnancyRisk?: 'safe' | 'caution' | 'contraindicated' | 'unknown';
  lactationRisk?: 'safe' | 'caution' | 'contraindicated' | 'unknown';
  renalAdjustmentRequired?: boolean;
  safetyReferenceStatus?: 'verified' | 'partial' | 'unknown';
  doseLimitSource?: string;
}

// ============================================================================
// 6. LOGOS Clinical Assistant, Deterministic Medication Safety & Orb-Bot
// ============================================================================

export type OrbBotMood =
  | 'idle'
  | 'thinking'
  | 'streaming'
  | 'insight'
  | 'notice'
  | 'caution'
  | 'critical';

export type ClinicalSignalSeverity =
  | 'note'
  | 'info'
  | 'caution'
  | 'high'
  | 'critical';

export type ClinicalSignalDomain =
  | 'medication_dose'
  | 'drug_interaction'
  | 'allergy'
  | 'duplicate_therapy'
  | 'vital_signs'
  | 'red_flag_symptom'
  | 'specialty_red_flag'
  | 'lab_critical'
  | 'clinical_contradiction'
  | 'documentation_reminder'
  | 'clinical_note';

export interface ClinicalSignal {
  id: string;
  severity: ClinicalSignalSeverity;
  domain: ClinicalSignalDomain;
  specialtyId?: SpecialtyId;
  titleAr: string;
  titleEn: string;
  summaryAr: string;
  summaryEn: string;
  involvedItems?: string[];
  recommendedActionAr: string;
  recommendedActionEn: string;
  safeAlternativeAr?: string;
  safeAlternativeEn?: string;
  evidenceSource?: string;
  source: 'deterministic_rule' | 'medication_safety_engine' | 'ai_clinical_review';
  requiresAcknowledgment: boolean;
  acknowledgedAt?: string;
  acknowledgmentNote?: string;
}

export interface AiChatMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  sources?: string[];
  timestamp: string;
  signals?: ClinicalSignal[];
  isSafetyCard?: boolean;
}

export interface MedicationItem {
  id?: string;
  name: string;
  drugName?: string;
  genericName?: string;
  brandName?: string;
  dosage: string;
  dosageValue?: number;
  dosageUnit?: 'mg' | 'g' | 'mcg' | 'iu' | 'ml' | string;
  frequency?: string;
  duration?: string;
  route?: string;
  instructions?: string;
}

/**
 * تصنيف المخاطر الدوائية الحتمية (Medication Safety Engine v2.4+)
 */
export type MedicationRiskClassification =
  | 'known_contraindication'
  | 'major_interaction'
  | 'potential_interaction_review'
  | 'allergy_match'
  | 'dose_related_toxicity'
  | 'duplicate_active_ingredient'
  | 'unknown_or_insufficient_data';

/**
 * مستويات الخطورة السريرية المتوافقة مع Phase 8.3:
 * - info: معلومة سريرية / اقتراح مساند
 * - caution / warning: تنبيه متوسط يتطلب مراجعة
 * - high_risk: خطورة عالية (تعديل جرعة، تداخل مهم، حمل/كلى)
 * - critical_red: خطر حرج / جرعة سامة / حساسية قاطعة (يتطلب تأكيد تجاوز)
 */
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
  | 'guideline_gap'
  | 'unknown_safety_reference'
  | 'missing_clinical_data';

export interface CopilotClinicalAlert {
  id: string;
  category: CopilotAlertCategory;
  severity: CopilotAlertSeverity;
  riskClassification?: MedicationRiskClassification;
  titleAr: string;
  titleEn: string;
  messageAr: string;
  messageEn: string;
  offendingItems: string[];
  recommendedActionAr?: string;
  recommendedActionEn?: string;
  safeAlternativeAr?: string;
  safeAlternativeEn?: string;
  evidenceSource?: string;
  ruleId?: string;
  isDeterministicRule?: boolean;
  requiresOverride?: boolean;
  acknowledgedBy?: string;
  acknowledgedAt?: string;
  overrideReason?: string;
}

export interface MedicationSafetyValidationSummary {
  checkedAt: string;
  engineVersion: string;
  hasCriticalAlerts: boolean;
  hasHighRiskAlerts: boolean;
  hasUnknownReferences: boolean;
  alerts: CopilotClinicalAlert[];
  checkedDrugCount: number;
  unknownDrugs: string[];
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
  signals?: ClinicalSignal[];
  safetySummary?: MedicationSafetyValidationSummary;
  clinicalNoteAr?: string;
  clinicalNoteEn?: string;
  redFlagsDetected?: string[];
  updatedAt: string;
}

// ============================================================================
// 7. Pediatrics Visual Education & Clinical Charts Suite (بديل الـ 3D لطب الأطفال)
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
  concentrationLabel?: string; // مثل: 120 mg / 5 mL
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
  ageMonths: number;
  weightKg: number;
  heightCm: number;
  headCircumferenceCm?: number;
  weightPercentile?: string;
  heightPercentile?: string;
  headPercentile?: string;
  bmiPercentile?: string;
  weightZScore?: number;
  heightZScore?: number;
  feedingType?: 'exclusive_breastfeeding' | 'formula' | 'mixed' | 'solid_family';
  vaccinesDueOrGiven: string[];
  vaccineRecords?: PediatricVaccineRecord[];
  developmentalMilestonesStatus: 'on_track' | 'monitor' | 'delayed';
  developmentalNotes?: string;
  milestoneChecks?: PediatricMilestoneCheck[];
  redFlagsChecked: string[];
  calculatedDoses: PediatricCalculatedDose[];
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
    score: number; // 0-10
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
  form?: string; // Tab, Cap, Syrup, Vial, Cream, Drops, Inhaler
  dosage: string;
  dosageValue?: number;
  dosageUnit?: 'mg' | 'g' | 'mcg' | 'iu' | 'ml' | string;
  frequency: string;
  duration: string;
  instructions?: string;
  route?: 'oral' | 'iv' | 'im' | 'sc' | 'topical' | 'inhalation' | 'ophthalmic' | 'otic' | 'rectal';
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
  id: string;
  referredToDoctorName: string;
  referredToSpecialty: string;
  referredToHospitalOrClinic?: string;
  urgency?: 'routine' | 'urgent' | 'emergency';
  openingGreeting: string;
  clinicalSummary: string;
  reasonForReferral: string;
  attachedDiagnostics?: string[];
  includeDoctorSignature?: boolean;
  includeDoctorStamp?: boolean;
  createdAt: string;
}

export type PrintDocumentMode =
  | 'prescription_only' // 1. طباعة الوصفة الطبية فقط (A5)
  | 'full_report_without_rx' // 2. طباعة ورقة المعاينة/الفحص الطبي فقط (A4)
  | 'full_report_with_rx' // 3. طباعة ورقة المعاينة + الوصفة الطبية معاً (A4)
  | 'referral_letter'; // 4. طباعة ورقة التحويل التلقائي بالختم والتوقيع (A4)

/** نوع متوافق عكسياً مع سجل EMR القديم في src/lib/emr-db.ts */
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
// 9. Voice-to-Full-Report AI (التقرير الصوتي الكامل بعد الغربلة الذكية)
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

export type VisitKind = 'consultation' | 'follow_up' | 'procedure' | 'lab_radiology_only';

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
  /** مؤشرات سلامة دوائية فورية لـ LOGOS Clinical Assistant */
  isPregnant?: boolean;
  isBreastfeeding?: boolean;
  latestWeightKg?: number;
  latestEgfr?: number;
  hasHepaticImpairment?: boolean;
  emergencyContact?: string;
  allergies: string[];
  chronicDiseases: string[];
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
  /** مبلغ الكشفية أو الإجراء (لا يُعرض 0 دينار لزيارات التحليل فقط) */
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
  ownerId: string; // clinic | patientId | visitId
  mimeType: string;
  dataUrl: string;
  sizeBytes: number;
  label?: string;
  createdAt: string;
  updatedAt: string;
}

export interface ClinicalDraftSnapshot {
  draftKey: string; // visitId أو patientId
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
