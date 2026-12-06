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
 * `calculateSubscriptionPrice`. Enterprise is standardized at 150,000 IQD/mo
 * (1,440,000 IQD/yr with the 20% annual discount).
 */
export const SUBSCRIPTION_PLANS_CATALOG: SubscriptionPlanConfig[] = [
  {
    id: 'starter',
    nameAr: 'الباقة الأساسية (Starter)',
    nameEn: 'Starter Clinic',
    monthlyIqd: 35000,
    yearlyIqd: 336000,
    extraDoctorMonthlyIqd: 15000,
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
    monthlyIqd: 60000,
    yearlyIqd: 576000,
    extraDoctorMonthlyIqd: 25000,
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
    monthlyIqd: 85000,
    yearlyIqd: 816000,
    extraDoctorMonthlyIqd: 35000,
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
    monthlyIqd: 150000,
    yearlyIqd: 1440000,
    extraDoctorMonthlyIqd: 30000,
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

export interface PatientRecord {
  id: string;
  fullName: string;
  age: string;
  gender: PatientGender;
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
