// ============================================================================
// Logos Clinic — Core Domain Types & Contracts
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
// 1. Clinic Settings & Onboarding (كشفية موحدة + تحكم اختياري بالـ 3D)
// ============================================================================

export interface ClinicSettings {
  clinicName: string;
  doctorName: string;
  doctorTitle: string;
  specialtyId: SpecialtyId;
  subSpecialty?: string;
  licenseNumber?: string;
  phone: string;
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
}

// ============================================================================
// 2. 3D Anatomy & Dental Jaw Models (تخصيص دقيق لكل اختصاص)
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
  | 'none';               // الاختصاصات غير الجراحية مثل طب الأطفال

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
  imageDataUrl: string;
  pins: AnatomicalPinMark[];
  caption?: string;
  createdAt: string;
}

// ============================================================================
// 3. Procedures, Lasers, Injections & Before/After Gallery (البيئة العراقية)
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
  deviceOrMaterial?: string; // مثل: Candela GentleMax Pro, Juvederm, Botox, Zirconia
  targetArea?: string;       // مثل: Full Face, Upper Lip, Tooth #16
  parameters?: string;       // مثل: Fluence 14 J/cm2, 1.0 ml, 50 Units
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
// 4. Autocomplete / Typeahead Dictionary Item
// ============================================================================

export interface AutocompleteItem {
  id: string;
  value: string;
  labelAr?: string;
  category?: string;
  defaultDoseOrDetail?: string;
  specialtyIds?: SpecialtyId[];
}

// ============================================================================
// 5. Pediatrics Structured Care Tools (بديل الـ 3D لطب الأطفال)
// ============================================================================

export interface PediatricsVisitData {
  ageMonths: number;
  weightKg: number;
  heightCm: number;
  headCircumferenceCm?: number;
  weightPercentile?: string;
  heightPercentile?: string;
  bmiPercentile?: string;
  feedingType?: 'exclusive_breastfeeding' | 'formula' | 'mixed' | 'solid_family';
  vaccinesDueOrGiven: string[];
  developmentalMilestonesStatus: 'on_track' | 'monitor' | 'delayed';
  developmentalNotes?: string;
  redFlagsChecked: string[];
  calculatedDoses: {
    drugName: string;
    doseMgPerKg: string;
    calculatedVolumeOrDose: string;
    frequency: string;
  }[];
}

// ============================================================================
// 6. Medications, Labs/Radiology Unified, Referral & Print Modes
// ============================================================================

export interface PrescriptionItem {
  id: string;
  drugName: string;
  genericName?: string;
  form?: string; // Tab, Cap, Syrup, Vial, Cream, Drops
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
  openingGreeting: string; // تحية افتتاحية يكتبها الطبيب لاسم الطبيب المحوَّل إليه
  clinicalSummary: string; // تفاصيل الحالة المرضية
  reasonForReferral: string; // سبب التحويل الذي يكتبه الطبيب بنفسه
  attachedDiagnostics?: string[];
  createdAt: string;
}

export type PrintDocumentMode =
  | 'prescription_only'         // 1. طباعة الوصفة فقط
  | 'full_report_without_rx'    // 2. طباعة التقرير الطبي الكامل بدون الأدوية
  | 'full_report_with_rx'       // 3. طباعة التقرير الطبي الكامل والوصفة معاً
  | 'referral_letter';          // 4. طباعة ورقة التحويل المنفصلة

// ============================================================================
// 7. Voice-to-Full-Report AI (التقرير الصوتي الكامل بعد الغربلة الذكية)
// ============================================================================

export interface VoiceFullReportResult {
  rawTranscript: string;
  filteredClinicalTranscript: string; // بعد حذف الكلام الجانبي وغير الطبي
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
// 8. Patient Record, Visit & Queue (مع إلغاء صفر التحليل كعائد مراجع)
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

// ============================================================================
// 9. Python Finance Analytics & Legacy AI Importer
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
  totalConsultationsCount: number; // يستثني زيارات التحليل فقط من احتساب الكشفيات الصفرية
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
