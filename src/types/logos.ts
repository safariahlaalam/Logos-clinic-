// ============================================================================
// Logos Clinic — Core Domain Types & Contracts (Phase 1 Upgraded)
// ============================================================================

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
// 1. Print Document & Prescription Designer Settings
// ============================================================================

export type PrintTemplateStyle =
  | 'executive_teal'
  | 'modern_minimal'
  | 'classic_medical'
  | 'royal_slate';

export type PrintPaperSize = 'A5' | 'A4';

export interface PrintDocumentDesignConfig {
  templateStyle: PrintTemplateStyle;
  primaryColor: string;
  accentColor: string;
  arabicFont: 'IBM Plex Sans Arabic' | 'Cairo' | 'Tajawal';
  englishFont: 'Inter' | 'Plus Jakarta Sans' | 'Georgia';
  prescriptionPaperSize: PrintPaperSize; // الافتراضي A5 للوصفة
  reportPaperSize: PrintPaperSize;       // الافتراضي A4 للتقرير والتحويل
  headerLayout: 'split_bilingual' | 'centered_emblem' | 'minimal_bar';
  showLogo: boolean;
  showWatermark: boolean;
  showDoctorSignature: boolean;
  showDoctorStamp: boolean;
  showQrCode: boolean;
  qrCodeValue?: string;                  // رقم الهاتف أو رابط واتساب الحجز
  qrCodeLabel?: string;
  footerAddressLine?: string;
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
  shiftEnd: string;   // "21:00"
  slotDurationMinutes: number;
  /** إعدادات الواجهة والمساعد الذكي (لوغوس كوبايلوت) */
  language?: 'ar' | 'en';
  themeMode?: 'light' | 'dark' | 'system';
  copilotEnabled?: boolean;
  copilotAutoSuggest?: boolean;
  /** قالب تصميم الوصفات والتقارير والتحويلات المحفوظ */
  printDesign?: PrintDocumentDesignConfig;
}

// ============================================================================
// 3. 3D Anatomy & Dental Jaw Models (تخصيص دقيق لكل اختصاص)
// ============================================================================

export type Anatomy3DModelType =
  | 'dental_jaw'          // طب الأسنان فقط (الفكين والأسنان)
  | 'facial_anatomy'      // تشريح الوجه لأطباء الأسنان والتجميل (عضلات + العصب الخامس والسابع + أوعية)
  | 'cardiac_heart'       // القلبية (حجرات، صمامات، شرايين تاجية)
  | 'ocular_eye'          // العيون (القرنية، العدسة، الشبكية، العصب البصري)
  | 'neuro_brain_spine'   // الجراحة العصبية وطب الأعصاب (الدماغ، الفصوص، العمود الفقري، المسارات)
  | 'surgical_visceral'   // الجراحة العامة والباطنية المتخصصة (الأعضاء الداخلية والأوعية)
  | 'orthopedic_msk'      // العظام والمفاصل (المفاصل، الأربطة، العمود الفقري)
  | 'ent_airway'          // الأنف والأذن والحنجرة (الجيوب، الأذن، الحنجرة)
  | 'urology_renal'       // البولية (الكلى، الحالب، المثانة، البروستات)
  | 'obgyn_pelvic'        // النسائية والتوليد (الرحم، المبايض، الحوض)
  | 'none';               // الاختصاصات غير الجراحية مثل طب الأطفال (تُستبدل بمخططات وأدوات طب الأطفال)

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

export interface AnatomicalPinMark {
  id: string;
  modelType: Anatomy3DModelType;
  structureId: string;
  structureNameAr: string;
  structureNameEn: string;
  category: AnatomicalStructureCategory;
  position: [number, number, number];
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
  /** بيانات أمان دوائي مدمجة للتحقق الفوري بواسطة لوغوس كوبايلوت */
  maxSingleDoseMg?: number;
  maxDailyDoseMg?: number;
  lethalDoseMg?: number;
}

// ============================================================================
// 6. Logos Copilot (لوغوس كوبايلوت — المساعد الطبي التفاعلي والتنبيهات الحمراء)
// ============================================================================

export type CopilotAlertSeverity = 'info' | 'warning' | 'critical_red';

export type CopilotAlertCategory =
  | 'drug_interaction'
  | 'overdose'
  | 'lethal_dose'
  | 'allergy_conflict'
  | 'pediatric_dose_error'
  | 'clinical_red_flag';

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
  requiresOverride?: boolean;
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
  status: 'idle' | 'analyzing' | 'ready' | 'alert_red';
  differentialDiagnoses: CopilotQuickSuggestion[];
  suggestedLabs: CopilotQuickSuggestion[];
  suggestedImaging: CopilotQuickSuggestion[];
  suggestedPathology: CopilotQuickSuggestion[];
  suggestedTreatments: CopilotQuickSuggestion[];
  alerts: CopilotClinicalAlert[];
  clinicalNoteAr?: string;
  updatedAt: string;
}

// ============================================================================
// 7. Pediatrics Visual & Clinical Charts Suite (بديل الـ 3D لطب الأطفال)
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
  form?: string; // Tab, Cap, Syrup, Vial, Cream, Drops, Inhaler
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
  | 'prescription_only'         // 1. طباعة الوصفة الطبية فقط (A5)
  | 'full_report_without_rx'    // 2. طباعة ورقة المعاينة/الفحص الطبي فقط (A4)
  | 'full_report_with_rx'       // 3. طباعة ورقة المعاينة + الوصفة الطبية معاً (A4)
  | 'referral_letter';          // 4. طباعة ورقة التحويل التلقائي بالختم والتوقيع (A4)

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
  pediatricsData?: PediatricsVisitData;
  referralLetter?: ReferralLetterData;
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
    | 'prescription_printed'
    | 'report_printed'
    | 'referral_created'
    | 'patient_created'
    | 'settings_updated'
    | 'copilot_alert_acknowledged'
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
