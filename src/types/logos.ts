export type UiLanguage = 'ar' | 'en';

export type PatientGender = 'male' | 'female';

export type CurrencyCode = 'IQD' | 'USD';

export type PaperSize = 'A5' | 'A4';

/**
 * Known clinical specialty identifiers with an open string fallback so custom
 * specialty modules in `src/lib/specialties.ts` remain compatible without
 * introducing circular imports.
 */
export type SpecialtyId =
  | 'internal_medicine'
  | 'cardiology'
  | 'neurology'
  | 'ophthalmology'
  | 'dentistry'
  | 'dermatology'
  | 'pulmonology'
  | 'orthopedics'
  | 'general_surgery'
  | 'ent'
  | 'urology'
  | 'obgyn'
  | 'pediatrics'
  | 'family_medicine'
  | (string & {});

export type MedicalThemeColorId =
  | 'teal'
  | 'emerald'
  | 'green'
  | 'mint'
  | 'cyan'
  | 'sky'
  | 'blue'
  | 'navy'
  | 'indigo'
  | 'violet'
  | 'purple'
  | 'fuchsia'
  | 'pink'
  | 'rose'
  | 'crimson'
  | 'burgundy'
  | 'coral'
  | 'amber'
  | 'gold'
  | 'olive'
  | 'turquoise'
  | 'slate'
  | 'charcoal'
  | 'bronze';

export interface MedicalThemeOption {
  id: MedicalThemeColorId;
  nameAr: string;
  nameEn: string;
  hex: string;
  hoverHex: string;
  softBg: string;
}

export const MEDICAL_THEME_PALETTE: MedicalThemeOption[] = [
  { id: 'teal', nameAr: 'أخضر زمردي طبي', nameEn: 'Medical Teal', hex: '#0d9488', hoverHex: '#0f766e', softBg: 'rgba(13, 148, 136, 0.14)' },
  { id: 'emerald', nameAr: 'زمردي سريري', nameEn: 'Clinical Emerald', hex: '#059669', hoverHex: '#047857', softBg: 'rgba(5, 150, 105, 0.14)' },
  { id: 'green', nameAr: 'أخضر حيوي', nameEn: 'Vital Green', hex: '#16a34a', hoverHex: '#15803d', softBg: 'rgba(22, 163, 74, 0.14)' },
  { id: 'mint', nameAr: 'نعناعي هادئ', nameEn: 'Soft Mint', hex: '#10b981', hoverHex: '#059669', softBg: 'rgba(16, 185, 129, 0.14)' },
  { id: 'turquoise', nameAr: 'فيروزي نقي', nameEn: 'Pure Turquoise', hex: '#06b6d4', hoverHex: '#0891b2', softBg: 'rgba(6, 182, 212, 0.14)' },
  { id: 'cyan', nameAr: 'سماوي تشخيصي', nameEn: 'Diagnostic Cyan', hex: '#0891b2', hoverHex: '#0e7490', softBg: 'rgba(8, 145, 178, 0.14)' },
  { id: 'sky', nameAr: 'أزرق سماوي', nameEn: 'Sky Care', hex: '#0284c7', hoverHex: '#0369a1', softBg: 'rgba(2, 132, 199, 0.14)' },
  { id: 'blue', nameAr: 'أزرق ملكي طبي', nameEn: 'Royal Medical Blue', hex: '#2563eb', hoverHex: '#1d4ed8', softBg: 'rgba(37, 99, 235, 0.14)' },
  { id: 'navy', nameAr: 'كحلي استشاري', nameEn: 'Consultant Navy', hex: '#1e40af', hoverHex: '#1e3a8a', softBg: 'rgba(30, 64, 175, 0.15)' },
  { id: 'indigo', nameAr: 'نيلي عصبي', nameEn: 'Neuro Indigo', hex: '#4f46e5', hoverHex: '#4338ca', softBg: 'rgba(79, 70, 229, 0.14)' },
  { id: 'violet', nameAr: 'بنفسجي تخصصي', nameEn: 'Specialist Violet', hex: '#7c3aed', hoverHex: '#6d28d9', softBg: 'rgba(124, 58, 237, 0.14)' },
  { id: 'purple', nameAr: 'أرجواني متقدم', nameEn: 'Advanced Purple', hex: '#9333ea', hoverHex: '#7e22ce', softBg: 'rgba(147, 51, 234, 0.14)' },
  { id: 'fuchsia', nameAr: 'فوشي حديث', nameEn: 'Modern Fuchsia', hex: '#c026d3', hoverHex: '#a21caf', softBg: 'rgba(192, 38, 211, 0.14)' },
  { id: 'pink', nameAr: 'وردي نسائية وأطفال', nameEn: 'OB/GYN & Peds Pink', hex: '#db2777', hoverHex: '#be185d', softBg: 'rgba(219, 39, 119, 0.14)' },
  { id: 'rose', nameAr: 'وردي قلبي', nameEn: 'Cardiac Rose', hex: '#e11d48', hoverHex: '#be123c', softBg: 'rgba(225, 29, 72, 0.14)' },
  { id: 'crimson', nameAr: 'قرمزي طوارئ', nameEn: 'Emergency Crimson', hex: '#dc2626', hoverHex: '#b91c1c', softBg: 'rgba(220, 38, 38, 0.14)' },
  { id: 'burgundy', nameAr: 'عنابي جراحي', nameEn: 'Surgical Burgundy', hex: '#9f1239', hoverHex: '#881337', softBg: 'rgba(159, 18, 57, 0.15)' },
  { id: 'coral', nameAr: 'مرجاني دافئ', nameEn: 'Warm Coral', hex: '#ea580c', hoverHex: '#c2410c', softBg: 'rgba(234, 88, 12, 0.14)' },
  { id: 'amber', nameAr: 'كهرماني ذهبي', nameEn: 'Golden Amber', hex: '#d97706', hoverHex: '#b45309', softBg: 'rgba(217, 119, 6, 0.14)' },
  { id: 'gold', nameAr: 'ذهبي فاخر', nameEn: 'Prestige Gold', hex: '#b45309', hoverHex: '#92400e', softBg: 'rgba(180, 83, 9, 0.15)' },
  { id: 'olive', nameAr: 'زيتوني هادئ', nameEn: 'Calm Olive', hex: '#4d7c0f', hoverHex: '#3f6212', softBg: 'rgba(77, 124, 15, 0.14)' },
  { id: 'bronze', nameAr: 'برونزي دافئ', nameEn: 'Warm Bronze', hex: '#78350f', hoverHex: '#5c280b', softBg: 'rgba(120, 53, 15, 0.15)' },
  { id: 'slate', nameAr: 'رمادي فولاذي', nameEn: 'Surgical Slate', hex: '#334155', hoverHex: '#1e293b', softBg: 'rgba(51, 65, 85, 0.15)' },
  { id: 'charcoal', nameAr: 'فحمي تنفيذي', nameEn: 'Executive Charcoal', hex: '#18181b', hoverHex: '#09090b', softBg: 'rgba(24, 24, 27, 0.15)' },
];

export function getMedicalThemeOption(
  id?: MedicalThemeColorId
): MedicalThemeOption {
  return (
    MEDICAL_THEME_PALETTE.find((item) => item.id === id) ||
    MEDICAL_THEME_PALETTE[0]
  );
}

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

export interface SubscriptionPlanConfig {
  id: SubscriptionPlanId;
  nameAr: string;
  nameEn: string;
  monthlyIqd: number;
  yearlyIqd: number;
  extraDoctorMonthlyIqd: number;
  badgeAr?: string;
  featuresAr: string[];
}

/**
 * Single source of truth for subscription pricing across catalog UI and
 * `calculateSubscriptionPrice`. Monthly: Starter 70,000 / Pro 250,000 /
 * Pro AI 350,000 / Enterprise 600,000 IQD; yearly = 12 months with a 20% discount.
 * Paid AI providers (e.g. Whisper, copilot models) are set in AI settings with
 * the clinic's own keys and are not part of these plans.
 */
export const SUBSCRIPTION_PLANS_CATALOG: SubscriptionPlanConfig[] = [
  {
    id: 'starter',
    nameAr: 'الباقة الأساسية (Starter)',
    nameEn: 'Starter Clinic',
    monthlyIqd: 70000,
    yearlyIqd: 672000,
    extraDoctorMonthlyIqd: 30000,
    featuresAr: [
      'سجل مرضى إلكتروني غير محدود (EMR)',
      'طباعة الوصفات A5 والتقارير A4 مع الشعار والختم',
      'إدارة الطابور والمواعيد اليومية',
    ],
  },
  {
    id: 'pro',
    nameAr: 'الباقة الاحترافية (Pro)',
    nameEn: 'Pro Specialty',
    monthlyIqd: 250000,
    yearlyIqd: 2400000,
    extraDoctorMonthlyIqd: 100000,
    featuresAr: [
      'جميع ميزات الباقة الأساسية',
      'استوديو التشريح 3D فائق الدقة والتقطيع الداخلي',
      'ربط حاسبة الاستقبال والسكرتير المباشر',
    ],
  },
  {
    id: 'pro_ai',
    nameAr: 'الباقة الذكية المتكاملة (Pro AI)',
    nameEn: 'Pro AI Suite',
    monthlyIqd: 350000,
    yearlyIqd: 3360000,
    extraDoctorMonthlyIqd: 140000,
    badgeAr: 'الأكثر اختياراً',
    featuresAr: [
      'الإدخال الصوتي الشامل بالذكاء الاصطناعي (AI Scribe)',
      'مساعد القرار السريري والتنبيهات الدوائية (AI Copilot)',
      'أتمتة رسائل وتذكيرات واتساب للمراجعين',
    ],
  },
  {
    id: 'enterprise',
    nameAr: 'باقة المراكز والمجمعات الطبية (Enterprise)',
    nameEn: 'Medical Center Enterprise',
    monthlyIqd: 600000,
    yearlyIqd: 5760000,
    extraDoctorMonthlyIqd: 120000,
    featuresAr: [
      'تعدد العيادات والاختصاصات والأطباء',
      'التحليل المالي المتقدم وتقارير الأرباح',
      'دعم فني مخصص ونسخ احتياطي سحابي',
    ],
  },
];

export interface SubscriptionPricingResult {
  monthlyIqd: number;
  yearlyIqd: number;
  perExtraDoctorMonthlyIqd: number;
}

export function calculateSubscriptionPrice(
  tier: SubscriptionPlanId,
  doctorsCount = 1
): SubscriptionPricingResult {
  const safeDoctors = Math.max(1, Math.round(doctorsCount || 1));
  const fallbackPlan = SUBSCRIPTION_PLANS_CATALOG[2]; // pro_ai
  const plan =
    SUBSCRIPTION_PLANS_CATALOG.find((item) => item.id === tier) ?? fallbackPlan;

  const extraDoctors = Math.max(0, safeDoctors - 1);
  const monthlyIqd = plan.monthlyIqd + extraDoctors * plan.extraDoctorMonthlyIqd;
  const rawYearly = monthlyIqd * 12 * 0.8;
  const yearlyIqd = Math.round(rawYearly / 1000) * 1000;

  return {
    monthlyIqd,
    yearlyIqd,
    perExtraDoctorMonthlyIqd: plan.extraDoctorMonthlyIqd,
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
  | 'obgyn_pelvic'
  | 'dental_facial'
  | 'cardiac_coronary'
  | 'eye_globe'
  | 'brain_nerves'
  | 'spine_cord'
  | 'general_surgery'
  | 'orthopedic_joints'
  | 'ent_head_neck'
  | 'obgyn_pelvis'
  | 'plastic_facial';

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
  | 'ligament'
  | 'tooth'
  | 'organ'
  | 'vertebra'
  | 'disc'
  | 'ocular'
  | 'tissue'
  | 'other';

export interface AnatomicalPinMark {
  id: string;
  modelType: Anatomy3DModelType;
  structureId: string;
  structureNameAr: string;
  structureNameEn: string;
  category: AnatomicalStructureCategory;
  position?: [number, number, number];
  coordinates3D?: [number, number, number];
  severity?: 'normal' | 'finding' | 'critical' | 'lesion' | 'target';
  note?: string;
  color?: string;
  createdAt: string;
  // Restored optional fields still read by existing screens
  partId?: string;
  partNameEn?: string;
  partNameAr?: string;
  side?: 'left' | 'right' | 'bilateral' | 'midline';
  notes?: string;
  addedToReport?: boolean;
}

export interface AnatomySnapshot {
  id: string;
  modelType: Anatomy3DModelType;
  imageDataUrl: string;
  pins: AnatomicalPinMark[];
  layerVisibility?: Record<string, boolean>;
  createdAt: string;
  // Restored optional fields still read by existing screens
  viewPreset?: string;
  caption?: string;
  mediaAssetId?: string;
  isEducationalModelOnly?: boolean;
  modelTitleAr?: string;
  annotatedCanvasDataUrl?: string;
  summaryNotes?: string;
  attachToReport?: boolean;
}

export interface PrescriptionItem {
  id: string;
  drugName: string;
  dosage: string;
  frequency: string;
  duration: string;
  instructions?: string;
  // Restored optional fields still read by existing screens
  genericName?: string;
  brandName?: string;
  form?: string;
  dosageValue?: number;
  dosageUnit?: string;
  route?: string;
  quantity?: string;
  refills?: number;
  isWeightBased?: boolean;
  concentrationLabel?: string;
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
  patientGender: PatientGender;
  patientPhone: string;
  date: string;
  chiefComplaint: string;
  diagnosis: string;
  clinicalNotes: string;
  followUpDate?: string;
  vitals: VitalSigns;
  prescriptions: PrescriptionItem[];
  feeIqd: number;
  anatomySnapshot?: AnatomySnapshot | null;
}

/**
 * Patient master record. Allergies, chronic diseases and medications are lists so
 * the medication safety engine can match each entry deterministically.
 */
export interface PatientRecord {
  id: string;
  fileNumber: string;
  fullName: string;
  age: number;
  ageUnit?: 'years' | 'months';
  gender: PatientGender;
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
  visitsCount?: number;
  lastVisitDate?: string;
  notes?: string;
  importedFromLegacy?: boolean;
  preferredLanguage?: UiLanguage;
  emergencyContact?: string;
  beforeAfterGallery?: BeforeAfterPhotoPair[];
  sessionTrackers?: SessionTrackerState[];
  schemaVersion?: number;
}

export interface FinancialEntry {
  id: string;
  date: string;
  type: 'income' | 'expense';
  category: string;
  description: string;
  amountIqd: number;
}

export interface DoctorDrugTemplateItem {
  drugName: string;
  dosage: string;
  frequency: string;
  duration: string;
  instructions: string;
}

export interface DoctorDrugTemplate {
  id: string;
  templateNumber: number; // رقم القالب في أرشيف الطبيب (1, 2, 3...)
  title: string;
  items: DoctorDrugTemplateItem[];
  createdAt: string;
}

export interface ClinicSettings {
  clinicName: string;
  clinicNameAr: string;
  clinicNameEn: string;
  doctorName: string;
  doctorNameAr: string;
  doctorNameEn: string;
  specialtyId: SpecialtyId;
  specialtyAr: string;
  specialtyEn: string;
  phone: string;
  addressAr: string;
  consultationFee: number;
  defaultConsultationFeeIqd: number;
  currency: CurrencyCode;
  paperSize: PaperSize;
  themeColorId: MedicalThemeColorId;
  language: UiLanguage;
  googleReviewUrl?: string;
  /** Empty falls back to the default LOGOS Lambda (Λ) emblem. */
  clinicLogoDataUrl?: string;
  /** Clinic stamp image rendered at the bottom of printed prescriptions. */
  clinicStampDataUrl?: string;
  /** Stamp opacity from 0 to 1 (defaults to 0.9). */
  stampOpacity?: number;
  /** Physician's custom manual prescription templates. */
  customDrugTemplates?: DoctorDrugTemplate[];
  /** Quick-access lab shortcuts displayed in the top bar. */
  frequentLabShortcuts?: string[];
  // Restored optional fields still read by existing screens
  doctorTitle?: string;
  doctorTitleEn?: string;
  subSpecialty?: string;
  licenseNumber?: string;
  whatsappPhone?: string;
  address?: string;
  city?: string;
  autoAttach3DToReport?: boolean;
  showHeaderOnPrint?: boolean;
  whatsappBookingEnabled?: boolean;
  workingDays?: number[];
  shiftStart?: string;
  shiftEnd?: string;
  slotDurationMinutes?: number;
  themeMode?: ThemeMode;
  doctorStampDataUrl?: string;
  doctorSignatureDataUrl?: string;
  splashEnabled?: boolean;
  copilotEnabled?: boolean;
  defaultPrintMode?: PrintDocumentMode;
  printDesign?: PrintDocumentDesignConfig;
  reducedMotion?: boolean;
  keyboardShortcutsEnabled?: boolean;
  copilotAutoSuggest?: boolean;
  copilotSeverityThreshold?: CopilotAlertSeverity;
  enablePediatricVisualEducation?: boolean;
  clinicId?: string;
  receptionInviteCode?: string;
  staffMembers?: ClinicStaffMember[];
  licenseRecord?: LicenseActivationRecord;
}

export const DEFAULT_CLINIC_SETTINGS: ClinicSettings = {
  clinicName: 'عيادة لوغوس التخصصية',
  clinicNameAr: 'عيادة لوغوس التخصصية',
  clinicNameEn: 'logos clinic',
  doctorName: 'د. الطبيب الاستشاري',
  doctorNameAr: 'د. الطبيب الاستشاري',
  doctorNameEn: 'Dr. Consultant Physician',
  specialtyId: 'internal_medicine',
  specialtyAr: 'الطب الباطني والتشخيص السريري',
  specialtyEn: 'Internal Medicine & Clinical Diagnostics',
  phone: '0770-000-9922',
  addressAr: 'العراق — مجمع العيادات التخصصية',
  consultationFee: 25000,
  defaultConsultationFeeIqd: 25000,
  currency: 'IQD',
  paperSize: 'A5',
  themeColorId: 'teal',
  language: 'ar',
  stampOpacity: 0.9,
  customDrugTemplates: [],
  frequentLabShortcuts: [],
};

/**
 * Safely hydrates partial or legacy `ClinicSettings` payloads (e.g. from
 * localStorage or older exports) while keeping aliased fields synchronized.
 */
export function normalizeClinicSettings(
  partial?: Partial<ClinicSettings> | null
): ClinicSettings {
  if (!partial) return { ...DEFAULT_CLINIC_SETTINGS };

  const clinicNameAr =
    partial.clinicNameAr ?? partial.clinicName ?? DEFAULT_CLINIC_SETTINGS.clinicNameAr;
  const doctorNameAr =
    partial.doctorNameAr ?? partial.doctorName ?? DEFAULT_CLINIC_SETTINGS.doctorNameAr;
  const resolvedFee =
    typeof partial.consultationFee === 'number' && Number.isFinite(partial.consultationFee)
      ? partial.consultationFee
      : typeof partial.defaultConsultationFeeIqd === 'number' &&
          Number.isFinite(partial.defaultConsultationFeeIqd)
        ? partial.defaultConsultationFeeIqd
        : DEFAULT_CLINIC_SETTINGS.defaultConsultationFeeIqd;

  return {
    ...DEFAULT_CLINIC_SETTINGS,
    ...partial,
    clinicName: partial.clinicName ?? clinicNameAr,
    clinicNameAr,
    doctorName: partial.doctorName ?? doctorNameAr,
    doctorNameAr,
    consultationFee: resolvedFee,
    defaultConsultationFeeIqd: resolvedFee,
    stampOpacity:
      typeof partial.stampOpacity === 'number' && Number.isFinite(partial.stampOpacity)
        ? Math.min(1, Math.max(0, partial.stampOpacity))
        : DEFAULT_CLINIC_SETTINGS.stampOpacity,
    customDrugTemplates: Array.isArray(partial.customDrugTemplates)
      ? partial.customDrugTemplates
      : DEFAULT_CLINIC_SETTINGS.customDrugTemplates,
    frequentLabShortcuts: Array.isArray(partial.frequentLabShortcuts)
      ? partial.frequentLabShortcuts
      : DEFAULT_CLINIC_SETTINGS.frequentLabShortcuts,
  };
}

export interface PediatricDoseResult {
  singleDoseMg: number;
  dailyTotalMg: number;
  singleDoseMl?: number;
}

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

// ==============================================================================
// Restored shared contracts (dropped in 4870323 but still imported across the app)
// ==============================================================================

export type LicenseTier = SubscriptionPlanId;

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
  // Restored optional fields still read by existing screens
  doctorTitle?: string;
  clinicAddress?: string;
  clinicPhone?: string;
  licenseNumber?: string;
  // كشفية موحدة واحدة (مع الإبقاء على الحقلين القديمين متزامنين للتوافق الخلفي)
  consultationFee?: number;
  specialtyId?: string;
  stampImageUrl?: string;
  clinicLogoUrl?: string;
  customAccentHex?: string;
  showAnatomicalWatermark?: boolean;
  // مفتاح اختياري في الإعدادات: هل النقر على المجسم ثلاثي الأبعاد يضيفه تلقائياً للتقرير أم يدوياً فقط
  autoAttach3DToReport?: boolean;
  onboardingCompleted?: boolean;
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
  // Restored optional fields still read by existing screens
  estimatedCallTime?: string;
  reminderSent?: boolean;
  confirmedByPatient?: boolean;
  gender?: 'male' | 'female';
  totalAgreedFee?: number;
  paidAmount?: number;
  remainingAmount?: number;
  paymentStatus?: 'paid' | 'partial' | 'unpaid' | 'exempt';
  hasPriority?: boolean;
  sentDestination?: ExternalDestination;
  completedAt?: string;
  sentToLabsAt?: string;
  vitals?: PatientVitals;
  procedureSummary?: string;
  initialNotes?: string;
  initialPrescription?: StructuredPrescription;
  feeIqd?: number;
  isPaid?: boolean;
  createdAt?: string;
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
  // Restored optional fields still read by existing screens
  pediatricsData?: PediatricsVisitData;
  referralLetter?: ReferralLetterData;
  copilotOverrides?: CopilotOverrideRecord[];
  printHistory?: VisitPrintLogItem[];
  paymentStatus?: 'paid' | 'unpaid' | 'partial' | 'exempt';
  assignedDoctorName?: string;
  structuredHistory?: StructuredHistoryNotes;
  structuredExamination?: StructuredExaminationNotes;
  schemaVersion?: number;
}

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
  | 'advice'
  | 'chiefComplaint'
  | 'historyOfPresentIllness'
  | 'examinationFindings'
  | 'procedures'
  | 'labs'
  | 'pathology'
  | 'medications'
  | 'clinicalAdvice';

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
  // Restored optional fields still read by existing screens
  acknowledgedAt?: string;
  specialtyId?: SpecialtyId;
  summaryAr?: string;
  summaryEn?: string;
  recommendedActionAr?: string;
  recommendedActionEn?: string;
  safeAlternativeAr?: string;
  safeAlternativeEn?: string;
  evidenceSource?: string;
  source?: 'deterministic_rule' | 'medication_safety_engine' | 'ai_clinical_review';
  requiresAcknowledgment?: boolean;
  acknowledgmentNote?: string;
}

export interface DiagnosticOrderItem {
  id: string;
  type: 'lab' | 'radiology' | 'pathology' | 'histopathology' | 'procedure' | 'other';
  name: string;
  code?: string;
  urgency: 'routine' | 'urgent';
  notes?: string;
  resultSummary?: string;
  isAbnormal?: boolean;
  // Restored optional fields still read by existing screens
  extendedCategory?: 'lab' | 'radiology' | 'histopathology' | 'other';
  clinicalIndication?: string;
  priority?: 'routine' | 'urgent' | 'stat';
  status?: DiagnosticOrderStatus;
  orderSetName?: string;
  attachmentAssetIds?: string[];
  orderedAt?: string;
  completedAt?: string;
}

export type QueueStatus =
  | 'waiting'
  | 'in_consultation'
  | 'awaiting_diagnostics'
  | 'completed'
  | 'cancelled'
  | 'no_show';

export type VisitKind =
  | 'consultation'
  | 'follow_up'
  | 'procedure'
  | 'lab_radiology_only';

export type QueueVisitType = 'new' | 'follow-up' | 'lab-return' | 'waitlist'
  | 'emergency'
  | 'radiology-return'
  | 'med-explanation';

export interface ClinicExpenseRecord {
  id: string;
  title: string;
  category: 'rent' | 'salaries' | 'consumables' | 'devices' | 'utilities' | 'other';
  amount: number;
  date: string;
  // Restored optional fields still read by existing screens
  amountIqd?: number;
  notes?: string;
}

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

export type ThemeMode = 'light' | 'dark' | 'system';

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
  // Restored optional fields still read by existing screens
  notes?: string;
}

export interface PediatricMilestoneCheck {
  id: string;
  domain: 'gross_motor' | 'fine_motor' | 'language' | 'social';
  ageMonths: number;
  labelAr: string;
  labelEn: string;
  achieved: boolean;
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
  // Restored optional fields still read by existing screens
  growthPercentileNote?: string;
  counselingNotes?: string;
  growth?: PediatricsGrowthMeasurement;
  vaccines?: PediatricsVaccineStatusItem[];
  selectedAgeStageMonths?: number;
  milestoneNotes?: string;
  feedingPlanNotes?: string;
  includeRedFlagsCardInPrint?: boolean;
  calculatedSyrupDoses?: Array<{
    drugName: string;
    concentration: string;
    doseMl: number;
    frequencyAr: string;
  }>;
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
  // Restored optional fields still read by existing screens
  showPatientBarcode?: boolean;
  marginPreset?: PrintMarginPreset;
  qrCodeValue?: string;
  qrCodeLabel?: string;
  clinicLogoAssetId?: string;
  doctorSignatureAssetId?: string;
  doctorStampAssetId?: string;
  clinicLogoDataUrl?: string;
  doctorSignatureDataUrl?: string;
  doctorStampDataUrl?: string;
}

export type PrintDocumentMode =
  | 'prescription_only'
  | 'full_report_without_rx'
  | 'full_report_with_rx'
  | 'referral_letter'
  | 'full_report_no_rx'
  | 'combined_report_and_rx'
  | 'orders_sheet'
  | 'pre_op'
  | 'post_op'
  | 'pediatrics_care_card';

export type PrintPaperSize = 'A5' | 'A4';

export type PrintTemplateStyle =
  | 'executive_teal'
  | 'modern_minimal'
  | 'classic_medical'
  | 'royal_slate';

export type AestheticProcedureCategory =
  | 'laser'
  | 'injection'
  | 'surgical_aesthetic'
  | 'dental_procedure'
  | 'skin_therapy'
  | 'general_procedure'
  | 'injectable'
  | 'skin_booster'
  | 'threads'
  | 'energy_device'
  | 'peeling_facial'
  | 'dental_cosmetic'
  | 'dental_laser'
  | 'surgical_minor'
  | 'other';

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
  // Restored optional fields still read by existing screens
  catalogItemId?: string;
  procedureCode?: string;
  status?: ProcedureStatus;
  indication?: string;
  anatomicalSite?: string;
  laterality?: ProcedureLaterality;
  technique?: string;
  anesthesia?: string;
  findings?: string;
  complications?: string;
  consentStatus?: ProcedureConsentStatus;
  operatorName?: string;
  performedAt?: string;
  followUpInstructions?: string;
  includeInReport?: boolean;
  includeInBilling?: boolean;
  nameAr?: string;
  deviceOrBrand?: string;
  anatomicalArea?: string;
  parametersOrUnits?: string; // e.g., Fluence 14 J/cm2, 50 Units, 1 ml
  lotOrBatch?: string;
  feeIqd?: number;
}

export interface SessionTrackerState {
  packageName: string;
  currentSession: number;
  totalSessions: number;
  nextRecommendedDate?: string;
  completedDates: string[];
}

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
  // Restored optional fields still read by existing screens
  specialtyId?: string;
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
    | 'backup_restored'
    | 'legacy_import_dry_run'
    | 'legacy_import_committed'
    | 'legacy_import_rolled_back'
    | 'role_access_denied';
  actorName: string;
  targetLabel: string;
  details?: string;
  createdAt: string;
  // Restored optional fields still read by existing screens
  actorRole?: UserRole;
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

export interface ReferralLetterData {
  id?: string;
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
  // Restored optional fields still read by existing screens
  referredTo?: string;
  targetSpecialty?: string;
  referralDate?: string;
  language?: UiLanguage | 'bilingual';
  additionalComments?: string;
  detachedFromVisitRecord?: boolean;
  recipientDoctorName?: string;
  recipientSpecialty?: string;
  recipientInstitution?: string;
  greetingLine?: string;
  patientHistorySummary?: string;
  examinationFindings?: string;
  investigationsSummary?: string;
  currentTreatment?: string;
  referralReason?: string;
}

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
  // Restored optional fields still read by existing screens
  fieldType?: ClinicalFieldKey;
  keywords?: string[];
  specialtyIds?: SpecialtyId[];
  crossSpecialtyIds?: SpecialtyId[];
  maxSingleDoseMg?: number;
  maxDailyDoseMg?: number;
  lethalDoseMg?: number;
  pediatricMgPerKg?: number;
  pregnancyRisk?: 'safe' | 'caution' | 'contraindicated';
  renalAdjustmentRequired?: boolean;
  lactationRisk?: 'safe' | 'caution' | 'contraindicated' | 'unknown';
  safetyReferenceStatus?: 'verified' | 'partial' | 'unknown';
  doseLimitSource?: string;
  extendedFieldType?: ExtendedClinicalFieldKey;
  canonicalId?: string;
  snomedCode?: string;
  genericDrugId?: string;
  synonyms?: string[];
  abbreviations?: string[];
  isTemplate?: boolean;
  templateBody?: string;
  sourceAttribution?: string;
  reviewStatus?: ClinicalReviewStatus;
  renalAdjustmentNote?: string;
  hepaticAdjustmentRequired?: boolean;
  hepaticAdjustmentNote?: string;
}

export interface SpecialtyConfig {
  id: SpecialtyId;
  category: SpecialtyCategoryId;
  nameAr: string;
  nameEn: string;
  anatomyModel: Anatomy3DModelType;
  /** Legacy per-specialty 3D model hints (fall back to anatomyModel). */
  primary3DModel?: Anatomy3DModelType;
  secondary3DModel?: Anatomy3DModelType;
  enablePediatricsTools?: boolean;
  enableBeforeAfterGallery?: boolean;
  /** Accent color used by the specialty's anatomical watermark. */
  accentColor?: string;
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
  // Restored optional fields still read by existing screens
  iconName?: string;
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

export interface ClinicalFieldCoverageReportItem {
  specialtyId: SpecialtyId;
  fieldKey: ExtendedClinicalFieldKey;
  autocompleteCount: number;
  templateCount: number;
  hasAutocomplete: boolean;
  hasPhraseTemplates: boolean;
  hasContextualAiValidation: boolean;
  hasMedicationSafetyEngine: boolean;
  status: 'covered' | 'partial' | 'missing';
}

export interface ClinicalPhraseTemplate {
  id: string;
  fieldType: ExtendedClinicalFieldKey;
  specialtyIds: (SpecialtyId | 'shared')[];
  titleAr: string;
  titleEn: string;
  category: string;
  bodyAr: string;
  bodyEn: string;
  tags?: string[];
  keywords?: string[];
  isStructuredSoap?: boolean;
  sourceAttribution?: string;
  reviewStatus?: ClinicalReviewStatus;
}

export type ExtendedClinicalFieldKey =
  | ClinicalFieldKey
  | 'pastMedicalHistory'
  | 'pastSurgicalHistory'
  | 'medicationHistory'
  | 'drugAllergies'
  | 'familyHistory'
  | 'socialHistory'
  | 'specialtyHistory'
  | 'differentialDiagnosis'
  | 'otherInvestigations'
  | 'treatmentPlan'
  | 'followUpPlan'
  | 'referralReason'
  | 'procedureNotes';

export interface SpecialtyProcedureCatalogItem {
  id: string;
  specialtyId: SpecialtyId;
  subSpecialtyTag?: string;
  nameAr: string;
  nameEn: string;
  category: AestheticProcedureCategory;
  procedureCode?: string;
  defaultDeviceOrMaterial?: string;
  defaultTargetArea?: string;
  defaultParameters?: string;
  defaultAnesthesia?: string;
  defaultTechnique?: string;
  defaultFollowUpAr?: string;
  defaultFollowUpEn?: string;
  defaultFee?: number;
  requiresConsent?: boolean;
  relevantFields: ProcedureConditionalFieldKey[];
  keywords?: string[];
}

export interface TerminologyCatalogMetadata {
  catalogId: string;
  specialtyId: SpecialtyId | 'shared';
  version: string;
  sourceAttribution: string;
  licenseInfo: string;
  lastUpdated: string;
  reviewStatus: ClinicalReviewStatus;
  entryCount: number;
}

export interface ClinicalDraftSnapshot {
  draftKey: string; // visitId أو patientId
  visitId: string;
  patientId: string;
  payload: Partial<ClinicalVisit>;
  savedAt: string;
}

export type MediaAssetKind =
  | 'clinic_logo'
  | 'doctor_signature'
  | 'doctor_stamp'
  | 'before_after'
  | 'anatomy_snapshot'
  | 'attachment'
  | 'imported_source_file';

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
  // Restored optional fields still read by existing screens
  patientName?: string;
  patientPhone?: string;
  age?: string;
  gender?: 'male' | 'female';
  physicalExam?: string;
  clinicalNotes?: string;
  allergies?: string[];
  vitals?: PatientVitals;
  labs?: string[];
  labOrders?: string[];
  radiologyOrders?: string[];
  histopathologyOrders?: string[];
  beforeAfterPhotos?: BeforeAfterPhotoPair[];
  sessionTracker?: SessionTrackerState;
  anatomySnapshots?: AnatomySnapshot[];
  anatomicalPins?: AnatomicalPinMark[];
  referralLetter?: ReferralLetterData;
  pediatricsData?: PediatricsVisitData;
  voiceFilteredTranscript?: string;
  patientInstructions?: string;
  suggestedFollowUpDays?: number;
  followUpDays?: number;
  followUpAdvice?: string;
  followUpDateFormatted?: string;
  redFlags?: string[];
  createdAt?: string;
  dentalChart?: DentalToothRecord[];
  nextSessionPlan?: NextSessionPlan;
  surgicalMarks?: SurgicalSiteMark[];
  specialtyNotes?: Record<string, string>;
}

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

export type SubscriptionTier = SubscriptionPlanId | 'polyclinic';

export type CopilotAlertSeverity =
  | 'info'
  | 'caution'
  | 'warning'
  | 'high_risk'
  | 'critical_red';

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
  // Restored optional fields still read by existing screens
  evidenceSource?: string;
  requiresOverride?: boolean;
  acknowledgedBy?: string;
  acknowledgedAt?: string;
  overrideReason?: string;
  riskClassification?: MedicationRiskClassification;
  recommendedActionAr?: string;
  recommendedActionEn?: string;
  ruleId?: string;
  isDeterministicRule?: boolean;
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

export type RecoveryStatus =
  | 'pending'
  | 'improved'
  | 'slight'
  | 'same'
  | 'no_response';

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

export type ConsultationStepId =
  | 'hx_exam'
  | 'preliminary_dx'
  | 'diagnostics'
  | 'final_dx_rx';

export interface ReferralLetterRecord {
  targetSpecialtyOrHospital: string;
  reasonForReferral: string;
  clinicalSummary: string;
  urgency: 'routine' | 'urgent' | 'emergency';
  createdAt: string;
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

export interface PediatricVitalCentiles {
  hrStatus?: 'low' | 'normal' | 'high';
  rrStatus?: 'low' | 'normal' | 'high';
  bpStatus?: 'normal' | 'elevated' | 'hypertensive';
}

export type PediatricVisualTopicCategory =
  | 'fever_care'
  | 'ors_hydration'
  | 'inhaler_spacer'
  | 'ear_eye_drops'
  | 'danger_signs'
  | 'nutrition_feeding'
  | 'vaccination_aftercare';

/** Quota limits per plan. IQD prices mirror SUBSCRIPTION_PLANS_CATALOG (the pricing source of truth). */
export const SUBSCRIPTION_PLANS: PlanQuotaConfig[] = [
  {
    id: 'starter',
    planName: 'Starter Clinic',
    nameAr: 'الباقة الأساسية للعيادات',
    nameEn: 'Starter Clinic',
    monthlyPriceUsd: 53,
    monthlyPriceIqd: 70000,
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
    monthlyPriceUsd: 191,
    monthlyPriceIqd: 250000,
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
    monthlyPriceUsd: 267,
    monthlyPriceIqd: 350000,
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
    monthlyPriceUsd: 458,
    monthlyPriceIqd: 600000,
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

export type CopilotAlertCategory =
  | 'drug_interaction'
  | 'overdose'
  | 'allergy_conflict'
  | 'pediatric_dose_error'
  | 'clinical_red_flag'
  | 'pregnancy_lactation_risk'
  | 'duplicate_therapy'
  | 'lethal_dose'
  | 'renal_hepatic_adjustment'
  | 'guideline_gap'
  | 'unknown_safety_reference'
  | 'missing_clinical_data'
  | 'clinical_contradiction'
  | 'duplicate_investigation'
  | 'concentration_mismatch';

export type SpecialtyCategoryId =
  | 'internal_medical'
  | 'surgical'
  | 'dental'
  | 'pediatrics_women'
  | 'diagnostics_support';

export interface SpecialtyDefaultProcedure {
  name: string;
  nameEn?: string;
  category: AestheticProcedureCategory;
  defaultFee?: number;
}

export interface SpecialtyDiagnosticPreset {
  type: 'lab' | 'radiology' | 'procedure' | 'other';
  name: string;
  urgency?: 'routine' | 'urgent';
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

export interface SpecialtyRedFlagRule {
  keywords: string[];
  alertAr: string;
  alertEn: string;
  actionAr: string;
  actionEn: string;
}

export type ClinicalReviewStatus =
  | 'clinically_reviewed'
  | 'draft_reference'
  | 'local_clinic_custom';

export type ProcedureConditionalFieldKey =
  | 'anatomicalSite'
  | 'laterality'
  | 'technique'
  | 'anesthesia'
  | 'deviceOrMaterial'
  | 'parameters'
  | 'findings'
  | 'complications'
  | 'consentStatus'
  | 'sessionTracker'
  | 'followUpInstructions';

// Supporting types for restored optional fields

export interface ClinicStaffMember {
  id: string;
  fullName: string;
  role: UserRole;
  specialtyId?: SpecialtyId;
  subSpecialty?: string;
  phone?: string;
  email?: string;
  isActive: boolean;
  invitationCode?: string;
  invitedAt?: string;
  joinedAt?: string;
}

export interface LicenseActivationRecord {
  licenseId: string;
  clinicId: string;
  planId: SubscriptionPlanId;
  status: 'active' | 'expired' | 'revoked' | 'trial' | 'mock_dev';
  issuedAt: string;
  expiresAt: string;
  maxAuthorizedUsers: number;
  activeDevicesCount?: number;
  signatureVerifiedServerSide: boolean;
  isMockCredential: boolean;
  credentialFingerprint: string;
  renewalUrl?: string;
}

export type ExternalDestination = 'lab' | 'radiology' | 'pharmacy';

export interface PatientVitals {
  bp?: string;
  hr?: string;
  temp?: string;
  spo2?: string;
  weightKg?: string;
  heightCm?: string;
  bloodSugar?: string;
  notes?: string;
  recordedAt?: string;
}

export interface VisitPrintLogItem {
  mode: PrintDocumentMode;
  paperSize: PrintPaperSize;
  printedAt: string;
}

export interface StructuredHistoryNotes {
  pastMedicalHistory?: string;
  pastSurgicalHistory?: string;
  medicationHistory?: string;
  drugAllergiesNotes?: string;
  familyHistory?: string;
  socialHistory?: string;
  specialtySpecificHistory?: string;
}

export interface StructuredExaminationNotes {
  generalExamination?: string;
  systemSpecificExamination?: string;
  specialtySpecificExamination?: string;
  scoringResults?: ClinicalScoringEntry[];
}

export interface NextSessionPlan {
  procedureSummary: string;
  needsMedication: boolean;
  medicationNotes?: string;
  suggestedDays?: number;
}

export interface SurgicalSiteMark {
  id: string;
  label: string;
  xPercent: number;
  yPercent: number;
  anesthesiaType?: 'local' | 'regional' | 'general';
  notes?: string;
}

export type UserRole = 'doctor' | 'receptionist' | 'clinic_admin';

export interface ClinicalScoringEntry {
  id: string;
  scaleName: string;
  scoreValue: string | number;
  interpretation: string;
  recordedAt: string;
}

// Supporting types for restored clinical fields

export type DiagnosticOrderStatus = 'requested' | 'in_progress' | 'completed' | 'cancelled';

export interface PediatricsGrowthMeasurement {
  sex: 'male' | 'female';
  ageMonths: number;
  weightKg?: number;
  heightCm?: number;
  headCircumferenceCm?: number;
  weightPercentile?: number;
  heightPercentile?: number;
  headPercentile?: number;
  weightZScore?: number;
  heightZScore?: number;
  interpretationAr?: string;
  recordedAt: string;
}

export interface PediatricsVaccineStatusItem {
  vaccineId: string;
  ageStageAr: string;
  nameEn: string;
  nameAr: string;
  completed: boolean;
  givenDate?: string;
  notes?: string;
}

export type PrintMarginPreset = 'compact' | 'standard' | 'spacious';

export type ProcedureStatus = 'planned' | 'performed' | 'cancelled';

export type ProcedureLaterality =
  | 'left'
  | 'right'
  | 'bilateral'
  | 'midline'
  | 'not_applicable';

export type ProcedureConsentStatus =
  | 'obtained'
  | 'pending'
  | 'waived'
  | 'not_required';
