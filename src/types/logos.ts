export type RecoveryStatus = 'pending' | 'reminded' | 'improved' | 'slight' | 'same' | 'reviewed';

export type SubscriptionTier =
  | 'starter'
  | 'pro'
  | 'pro_ai'
  | 'enterprise'
  | 'STARTER'
  | 'PRO'
  | 'PRO_AI'
  | 'ENTERPRISE'
  | string;

export type LicenseTier = 'starter' | 'pro' | 'enterprise';

export type ManagedLicenseStatus = 'active' | 'suspended' | 'expired' | 'wiped';

export interface PlanQuotas {
  planName: string;
  monthlyAiMinutes: number;
  voiceMinutesLimit: number;
  monthlyAiScribes: number;
  monthlyWhatsAppMessages: number;
  whatsappMessagesLimit: number;
  maxStaffSeats: number;
  maxDevices: number;
}

export interface SubscriptionPriceQuote {
  monthlyUsd: number;
  yearlyUsd: number;
  monthlyIqd: number;
  yearlyIqd: number;
  totalUsd: number;
  totalIqd: number;
  discountPercent: number;
  savingsUsd: number;
  savingsIqd: number;
  valueOf(): number;
  toString(): string;
}

export interface SubscriptionPlanConfig {
  id: SubscriptionTier;
  tier: SubscriptionTier;
  name: string;
  nameAr: string;
  monthlyPriceUsd: number;
  priceMonthlyUsd: number;
  monthlyUsd: number;
  yearlyPriceUsd: number;
  yearlyUsd: number;
  monthlyPriceIqd: number;
  monthlyIqd: number;
  yearlyPriceIqd: number;
  yearlyIqd: number;
  voiceMinutes: number;
  voiceMinutesLimit: number;
  aiScribes: number;
  whatsappMessages: number;
  whatsappMessagesLimit: number;
  maxDevices: number;
  doctorsIncluded: number;
  popular?: boolean;
  features: string[];
  featuresAr: string[];
}

const STARTER_PLAN: SubscriptionPlanConfig = {
  id: 'starter',
  tier: 'starter',
  name: 'Starter',
  nameAr: 'الباقة الأساسية (Starter)',
  monthlyPriceUsd: 15,
  priceMonthlyUsd: 15,
  monthlyUsd: 15,
  yearlyPriceUsd: 150,
  yearlyUsd: 150,
  monthlyPriceIqd: 20000,
  monthlyIqd: 20000,
  yearlyPriceIqd: 200000,
  yearlyIqd: 200000,
  voiceMinutes: 0,
  voiceMinutesLimit: 0,
  aiScribes: 300,
  whatsappMessages: 600,
  whatsappMessagesLimit: 600,
  maxDevices: 2,
  doctorsIncluded: 1,
  popular: false,
  features: ['السجل الطبي الأوفلاين EMR', 'الحاسبات السريرية', '600 رسالة واتساب شهرياً'],
  featuresAr: ['السجل الطبي الأوفلاين EMR', 'الحاسبات السريرية', '600 رسالة واتساب شهرياً'],
};

const PRO_PLAN: SubscriptionPlanConfig = {
  id: 'pro',
  tier: 'pro',
  name: 'Pro',
  nameAr: 'الباقة الاحترافية (Pro)',
  monthlyPriceUsd: 29,
  priceMonthlyUsd: 29,
  monthlyUsd: 29,
  yearlyPriceUsd: 290,
  yearlyUsd: 290,
  monthlyPriceIqd: 40000,
  monthlyIqd: 40000,
  yearlyPriceIqd: 400000,
  yearlyIqd: 400000,
  voiceMinutes: 400,
  voiceMinutesLimit: 400,
  aiScribes: 1200,
  whatsappMessages: 3000,
  whatsappMessagesLimit: 3000,
  maxDevices: 3,
  doctorsIncluded: 1,
  popular: false,
  features: ['الطابور الديناميكي وبوت واتساب', 'المتابعة وتقييم جوجل', '3000 رسالة واتساب'],
  featuresAr: ['الطابور الديناميكي وبوت واتساب', 'المتابعة وتقييم جوجل', '3000 رسالة واتساب'],
};

const PRO_AI_PLAN: SubscriptionPlanConfig = {
  id: 'pro_ai',
  tier: 'pro_ai',
  name: 'Pro AI',
  nameAr: 'باقة الذكاء الاصطناعي (PRO_AI)',
  monthlyPriceUsd: 49,
  priceMonthlyUsd: 49,
  monthlyUsd: 49,
  yearlyPriceUsd: 490,
  yearlyUsd: 490,
  monthlyPriceIqd: 65000,
  monthlyIqd: 65000,
  yearlyPriceIqd: 650000,
  yearlyIqd: 650000,
  voiceMinutes: 1000,
  voiceMinutesLimit: 1000,
  aiScribes: 3000,
  whatsappMessages: 6000,
  whatsappMessagesLimit: 6000,
  maxDevices: 5,
  doctorsIncluded: 1,
  popular: true,
  features: ['1000 دقيقة إملاء صوتي ذكي AI Scribe', 'أتمتة واتساب الكاملة', '5 أجهزة متزامنة'],
  featuresAr: ['1000 دقيقة إملاء صوتي ذكي AI Scribe', 'أتمتة واتساب الكاملة', '5 أجهزة متزامنة'],
};

const ENTERPRISE_PLAN: SubscriptionPlanConfig = {
  id: 'enterprise',
  tier: 'enterprise',
  name: 'Enterprise',
  nameAr: 'باقة المراكز الطبية (Enterprise)',
  monthlyPriceUsd: 99,
  priceMonthlyUsd: 99,
  monthlyUsd: 99,
  yearlyPriceUsd: 990,
  yearlyUsd: 990,
  monthlyPriceIqd: 130000,
  monthlyIqd: 130000,
  yearlyPriceIqd: 1300000,
  yearlyIqd: 1300000,
  voiceMinutes: 3000,
  voiceMinutesLimit: 3000,
  aiScribes: 10000,
  whatsappMessages: 20000,
  whatsappMessagesLimit: 20000,
  maxDevices: 15,
  doctorsIncluded: 3,
  popular: false,
  features: ['تعدد العيادات والأطباء', '15 جهازاً', 'دعم فني مخصص وأولوية قصوى'],
  featuresAr: ['تعدد العيادات والأطباء', '15 جهازاً', 'دعم فني مخصص وأولوية قصوى'],
};

export type SubscriptionPlansCollection = SubscriptionPlanConfig[] & {
  starter: SubscriptionPlanConfig;
  pro: SubscriptionPlanConfig;
  pro_ai: SubscriptionPlanConfig;
  enterprise: SubscriptionPlanConfig;
  STARTER: SubscriptionPlanConfig;
  PRO: SubscriptionPlanConfig;
  PRO_AI: SubscriptionPlanConfig;
  ENTERPRISE: SubscriptionPlanConfig;
  [key: string]: SubscriptionPlanConfig | unknown;
};

const PLAN_LIST: SubscriptionPlanConfig[] = [
  STARTER_PLAN,
  PRO_PLAN,
  PRO_AI_PLAN,
  ENTERPRISE_PLAN,
];

Object.defineProperties(PLAN_LIST, {
  starter: { value: STARTER_PLAN, enumerable: false },
  pro: { value: PRO_PLAN, enumerable: false },
  pro_ai: { value: PRO_AI_PLAN, enumerable: false },
  'pro-ai': { value: PRO_AI_PLAN, enumerable: false },
  enterprise: { value: ENTERPRISE_PLAN, enumerable: false },
  STARTER: { value: STARTER_PLAN, enumerable: false },
  PRO: { value: PRO_PLAN, enumerable: false },
  PRO_AI: { value: PRO_AI_PLAN, enumerable: false },
  'PRO-AI': { value: PRO_AI_PLAN, enumerable: false },
  ENTERPRISE: { value: ENTERPRISE_PLAN, enumerable: false },
});

export const SUBSCRIPTION_PLANS = PLAN_LIST as SubscriptionPlansCollection;

export function calculatePlanQuotas(
  tier: SubscriptionTier = 'pro',
  doctorsCount: number = 1
): PlanQuotas {
  const normalized = String(tier || 'pro').toLowerCase();
  const multiplier = Math.max(1, Number(doctorsCount) || 1);

  if (normalized === 'enterprise') {
    return {
      planName: 'Logos Enterprise',
      monthlyAiMinutes: 3000 * multiplier,
      voiceMinutesLimit: 3000 * multiplier,
      monthlyAiScribes: 10000 * multiplier,
      monthlyWhatsAppMessages: 20000 * multiplier,
      whatsappMessagesLimit: 20000 * multiplier,
      maxStaffSeats: 15 * multiplier,
      maxDevices: 15 * multiplier,
    };
  }

  if (normalized === 'pro_ai' || normalized === 'pro-ai') {
    return {
      planName: 'Logos Pro AI',
      monthlyAiMinutes: 1000 * multiplier,
      voiceMinutesLimit: 1000 * multiplier,
      monthlyAiScribes: 3000 * multiplier,
      monthlyWhatsAppMessages: 6000 * multiplier,
      whatsappMessagesLimit: 6000 * multiplier,
      maxStaffSeats: 5 * multiplier,
      maxDevices: 5 * multiplier,
    };
  }

  if (normalized === 'pro') {
    return {
      planName: 'Logos Clinic Pro',
      monthlyAiMinutes: 400 * multiplier,
      voiceMinutesLimit: 400 * multiplier,
      monthlyAiScribes: 1200 * multiplier,
      monthlyWhatsAppMessages: 3000 * multiplier,
      whatsappMessagesLimit: 3000 * multiplier,
      maxStaffSeats: 5 * multiplier,
      maxDevices: 3 * multiplier,
    };
  }

  return {
    planName: 'Logos Starter',
    monthlyAiMinutes: 0,
    voiceMinutesLimit: 0,
    monthlyAiScribes: 300 * multiplier,
    monthlyWhatsAppMessages: 600 * multiplier,
    whatsappMessagesLimit: 600 * multiplier,
    maxStaffSeats: 2 * multiplier,
    maxDevices: 2 * multiplier,
  };
}

export function calculateSubscriptionPrice(
  tier: SubscriptionTier,
  doctorsOrCycle: number | 'monthly' | 'yearly' | 'annual' = 1,
  billingCycle: 'monthly' | 'yearly' | 'annual' | number = 'monthly'
): SubscriptionPriceQuote {
  const normalized = String(tier || 'pro').toLowerCase();
  const monthlyUsdUnit =
    normalized === 'enterprise'
      ? 99
      : normalized === 'pro_ai' || normalized === 'pro-ai'
      ? 49
      : normalized === 'pro'
      ? 29
      : 15;
  const monthlyIqdUnit =
    normalized === 'enterprise'
      ? 130000
      : normalized === 'pro_ai' || normalized === 'pro-ai'
      ? 65000
      : normalized === 'pro'
      ? 40000
      : 20000;

  const doctors = typeof doctorsOrCycle === 'number' ? Math.max(1, doctorsOrCycle) : 1;
  const cycle = typeof doctorsOrCycle === 'string' ? doctorsOrCycle : billingCycle;

  const monthlyUsd = monthlyUsdUnit * doctors;
  const yearlyUsd = Math.round(monthlyUsd * 10);
  const monthlyIqd = monthlyIqdUnit * doctors;
  const yearlyIqd = Math.round(monthlyIqd * 10);

  const isYearly = cycle === 'yearly' || cycle === 'annual' || cycle === 12;
  const totalUsd = isYearly
    ? yearlyUsd
    : typeof cycle === 'number' && cycle > 1
    ? monthlyUsd * cycle
    : monthlyUsd;
  const totalIqd = isYearly
    ? yearlyIqd
    : typeof cycle === 'number' && cycle > 1
    ? monthlyIqd * cycle
    : monthlyIqd;

  return {
    monthlyUsd,
    yearlyUsd,
    monthlyIqd,
    yearlyIqd,
    totalUsd,
    totalIqd,
    discountPercent: 17,
    savingsUsd: monthlyUsd * 12 - yearlyUsd,
    savingsIqd: monthlyIqd * 12 - yearlyIqd,
    valueOf() {
      return totalUsd;
    },
    toString() {
      return String(totalUsd);
    },
  };
}

// ============================================================================
// أنواع البيانات التخصصية (3D Anatomy, Dentistry, Procedures, Pediatrics, Referrals)
// ============================================================================

export type DentalProcedureType =
  | 'filling'
  | 'root_canal'
  | 'extraction'
  | 'crown'
  | 'cleaning'
  | 'implant'
  | 'veneer'
  | 'laser_gingivectomy'
  | 'whitening'
  | 'follow_up';

export interface DentalToothRecord {
  fdiNumber: number;
  procedure: DentalProcedureType;
  procedureLabelAr: string;
  notes?: string;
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

export type Anatomy3DModelType =
  | 'dental_jaw'
  | 'dental_facial'
  | 'cardiac_coronary'
  | 'eye_globe'
  | 'brain_nerves'
  | 'spine_cord'
  | 'general_surgery'
  | 'orthopedic_joints'
  | 'ent_head_neck'
  | 'urology_renal'
  | 'obgyn_pelvis'
  | 'plastic_facial';

export type AnatomicalStructureCategory =
  | 'artery'
  | 'vein'
  | 'nerve'
  | 'muscle'
  | 'bone'
  | 'organ'
  | 'chamber'
  | 'valve'
  | 'lobe'
  | 'vertebra'
  | 'disc'
  | 'tooth'
  | 'ocular'
  | 'ligament'
  | 'tissue'
  | 'other';

export interface AnatomicalPinMark {
  id: string;
  modelType: Anatomy3DModelType;
  partId: string;
  partNameEn: string;
  partNameAr: string;
  category: AnatomicalStructureCategory;
  side?: 'left' | 'right' | 'bilateral' | 'midline';
  notes?: string;
  color?: string;
  position?: [number, number, number];
  addedToReport?: boolean;
  createdAt: string;
}

export interface AnatomySnapshot {
  id: string;
  modelType: Anatomy3DModelType;
  modelTitleAr: string;
  imageDataUrl?: string;
  annotatedCanvasDataUrl?: string;
  pins: AnatomicalPinMark[];
  summaryNotes?: string;
  attachToReport: boolean;
  createdAt: string;
}

// الإجراءات التجميلية والليزر والحقن وإجراءات الأسنان (للجلدية، التجميل، الأسنان)
export type AestheticProcedureCategory =
  | 'laser'
  | 'injectable'
  | 'skin_booster'
  | 'threads'
  | 'energy_device'
  | 'peeling_facial'
  | 'dental_cosmetic'
  | 'dental_laser'
  | 'surgical_minor'
  | 'other';

export interface ProcedureEntry {
  id: string;
  category: AestheticProcedureCategory;
  name: string;
  nameAr?: string;
  deviceOrBrand?: string;
  anatomicalArea?: string;
  parametersOrUnits?: string; // e.g., Fluence 14 J/cm2, 50 Units, 1 ml
  lotOrBatch?: string;
  sessionNumber?: number;
  totalSessions?: number;
  notes?: string;
  feeIqd?: number;
  performedAt: string;
}

export interface BeforeAfterPhotoPair {
  id: string;
  title: string;
  procedureName?: string;
  beforeDataUrl?: string;
  afterDataUrl?: string;
  beforeDate?: string;
  afterDate?: string;
  notes?: string;
  createdAt: string;
}

export interface SessionTrackerState {
  procedureName: string;
  completedSessions: number;
  totalSessions: number;
  nextSessionDate?: string;
  intervalDays?: number;
  notes?: string;
}

// ورقة التحويل الطبية المنفصلة
export interface ReferralLetterData {
  id?: string;
  recipientDoctorName: string;
  recipientSpecialty?: string;
  recipientInstitution?: string;
  greetingLine: string;
  patientHistorySummary: string;
  examinationFindings?: string;
  investigationsSummary?: string;
  currentTreatment?: string;
  referralReason: string;
  urgency: 'routine' | 'urgent' | 'emergency';
  createdAt?: string;
}

export type PrintDocumentMode =
  | 'prescription_only'
  | 'full_report_no_rx'
  | 'combined_report_and_rx'
  | 'referral_letter'
  | 'orders_sheet'
  | 'pre_op'
  | 'post_op'
  | 'pediatrics_care_card';

// بيانات لوحة طب الأطفال والرضع (بديل الـ 3D)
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

export interface PediatricsVisitData {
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

// العلامات الحيوية والفرز الأولي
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

// التقرير الصوتي الكامل المدعم بالـ AI (بعد غربلة الحديث الجانبي)
export interface VoiceFullReportResult {
  rawTranscript: string;
  filteredClinicalTranscript: string;
  removedNoiseSummary?: string;
  chiefComplaint: string;
  historyOfPresentIllness: string;
  pastMedicalHistory?: string;
  allergies?: string[];
  physicalExam?: string;
  diagnosis: string;
  differentialDiagnosis?: string[];
  procedures?: Array<{
    name: string;
    category?: AestheticProcedureCategory;
    area?: string;
    parametersOrUnits?: string;
    notes?: string;
  }>;
  labs?: string[];
  radiology?: string[];
  histopathology?: string[];
  medications: MedicationItem[];
  patientInstructions?: string;
  followUpAdvice?: string;
  suggestedFollowUpDays?: number;
  redFlags?: string[];
}

export interface AiChatMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  sources?: string[];
  timestamp: string;
}

export interface MedicationItem {
  id?: string;
  name: string;
  dosage: string;
  frequency?: string;
  duration: string;
  instructions?: string;
  notes?: string;
}

export interface StructuredPrescription {
  patientName?: string;
  patientPhone?: string;
  age?: string;
  gender?: 'male' | 'female';
  diagnosis: string;
  chiefComplaint?: string;
  historyOfPresentIllness?: string;
  physicalExam?: string;
  clinicalNotes?: string;
  allergies?: string[];
  vitals?: PatientVitals;
  medications: MedicationItem[];
  labs?: string[];
  labOrders?: string[];
  radiologyOrders?: string[];
  histopathologyOrders?: string[];
  procedures?: ProcedureEntry[];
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
  [key: string]: unknown;
}

export interface VisitRecoveryRecord {
  id: string;
  clinicId?: string;
  patientName: string;
  patientPhone: string;
  diagnosis: string;
  visitDate: string;
  followUpDueDate: string;
  status: RecoveryStatus;
  patientReplyRaw?: string;
  reviewLinkSent?: boolean;
  doctorAlerted?: boolean;
  updatedAt: string;
}

export type ExternalDestination = 'lab' | 'radiology' | 'pharmacy';

export type QueueVisitType =
  | 'new'
  | 'follow-up'
  | 'lab-return'
  | 'radiology-return'
  | 'med-explanation'
  | 'waitlist'
  | 'emergency';

export type QueueSlotStatus =
  | 'waiting'
  | 'awaiting-confirmation'
  | 'confirmed'
  | 'in-progress'
  | 'awaiting-labs'
  | 'waitlist'
  | 'latecomer'
  | 'completed'
  | 'cancelled';

export interface QueueItem {
  id: string;
  clinicId?: string;
  ticketNumber: number;
  patientName: string;
  patientPhone: string;
  age?: string;
  gender?: 'male' | 'female';
  visitType: QueueVisitType;
  status: QueueSlotStatus;
  feeAmount: number;
  totalAgreedFee?: number;
  paidAmount?: number;
  remainingAmount?: number;
  paymentStatus?: 'paid' | 'partial' | 'unpaid' | 'exempt';
  isFreeReentry?: boolean;
  hasPriority?: boolean;
  sentDestination?: ExternalDestination;
  bookedAt: string;
  completedAt?: string;
  expectedStartTime: string;
  expectedTimeFormatted: string;
  estimatedWaitMinutes: number;
  source: 'reception' | 'whatsapp-bot' | 'waitlist-promoted';
  reminderSentAt?: string;
  confirmationDeadline?: string;
  confirmedAt?: string;
  sentToLabsAt?: string;
  labOrderSummary?: string;
  vitals?: PatientVitals;
  procedureSummary?: string;
  initialNotes?: string;
  initialPrescription?: StructuredPrescription;
  notes?: string;
}

export interface ClinicBookingSettings {
  clinicId: string;
  clinicName: string;
  doctorName: string;
  doctorTitle?: string;
  clinicAddress?: string;
  clinicPhone?: string;
  licenseNumber?: string;
  whatsappNumber: string;
  phoneNumberId: string;
  googleReviewUrl: string;
  workStartTime: string;
  avgConsultMinutes: number;
  reminderLeadMinutes: 120 | 180 | 240;
  confirmationGraceMinutes: number;
  delayOffsetMinutes: number;
  autoReplacementEnabled: boolean;
  // كشفية موحدة واحدة (مع الإبقاء على الحقلين القديمين متزامنين للتوافق الخلفي)
  consultationFee?: number;
  newVisitFee: number;
  followUpFee: number;
  specialtyId?: string;
  stampImageUrl?: string;
  clinicLogoUrl?: string;
  customAccentHex?: string;
  showAnatomicalWatermark?: boolean;
  // مفتاح اختياري في الإعدادات: هل النقر على المجسم ثلاثي الأبعاد يضيفه تلقائياً للتقرير أم يدوياً فقط
  autoAttach3DToReport?: boolean;
  onboardingCompleted?: boolean;
}

// ============================================================================
// التحليلات المالية للعيادة (مدمجة مع محرك بايثون)
// ============================================================================

export type FinanceTimeframe = '30d' | '90d' | '6m' | '1y' | 'custom';

export interface ClinicExpenseRecord {
  id: string;
  title: string;
  category: 'rent' | 'staff' | 'supplies' | 'equipment' | 'utilities' | 'marketing' | 'other';
  amountIqd: number;
  date: string; // YYYY-MM-DD
  notes?: string;
}

export interface FinanceSeriesPoint {
  periodKey: string;
  label: string;
  revenueIqd: number;
  collectedIqd: number;
  expensesIqd: number;
  netProfitIqd: number;
  visitsCount: number;
  uniquePatients: number;
}

export interface ClinicFinanceAnalyticsResult {
  timeframe: FinanceTimeframe;
  startDate: string;
  endDate: string;
  totalRevenueIqd: number;
  totalCollectedIqd: number;
  totalOutstandingIqd: number;
  totalExpensesIqd: number;
  netProfitIqd: number;
  profitMarginPercent: number;
  totalVisits: number;
  uniquePatients: number;
  avgRevenuePerVisitIqd: number;
  revenueGrowthPercent: number;
  peakDayLabel?: string;
  peakDayRevenueIqd?: number;
  series: FinanceSeriesPoint[];
  breakdownByCategory: Array<{
    key: string;
    labelAr: string;
    count: number;
    amountIqd: number;
    percentage: number;
  }>;
  engineSource: 'python_pyodide' | 'ts_fallback';
  computedAt: string;
}

// ============================================================================
// استيراد سجل المراجعين القديم بالذكاء الاصطناعي
// ============================================================================

export interface ImportedPatientRecord {
  id: string;
  patientName: string;
  patientPhone: string;
  age?: string;
  gender?: 'male' | 'female';
  lastVisitDate?: string;
  diagnosis?: string;
  chiefComplaint?: string;
  medications?: string[];
  allergies?: string;
  chronicConditions?: string;
  notes?: string;
  rawSourceRow?: string;
  confidence?: number;
}

export type BookingConversationState =
  | 'IDLE'
  | 'BOOKING_AWAITING_NAME'
  | 'BOOKING_AWAITING_TYPE'
  | 'AWAITING_ARRIVAL_CONFIRM'
  | 'WAITLIST_OFFER_SENT';

export interface WhatsAppConversationSession {
  phone: string;
  clinicId: string;
  state: BookingConversationState;
  tempPatientName?: string;
  activeQueueItemId?: string;
  offeredSlotTime?: string;
  offeredTicketNumber?: number;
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
    | 'moved-to-latecomers'
    | 'waitlist-offer'
    | 'bulk-postponement'
    | 'delay-shift'
    | 'status-check';
}

export interface ManagedLicenseRecord {
  id: string;
  licenseKey: string;
  clinicName: string;
  doctorName: string;
  doctorPhone: string;
  governorate?: string;
  specialtyId?: string;
  tier: LicenseTier;
  status: ManagedLicenseStatus;
  quotas: PlanQuotas;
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
    | 'EXTEND_LICENSE'
    | 'RESET_QUOTA'
    | 'SUSPEND_LICENSE'
    | 'ACTIVATE_LICENSE'
    | 'REMOTE_WIPE'
    | 'UNBIND_DEVICES';
  licenseKey: string;
  clinicName: string;
  details: string;
}
