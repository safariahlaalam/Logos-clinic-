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
// أنواع البيانات التخصصية (Dentistry 3D, Surgery, Next Session, Themes)
// ============================================================================

export type DentalProcedureType =
  | 'filling'
  | 'root_canal'
  | 'extraction'
  | 'crown'
  | 'cleaning'
  | 'implant'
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
  clinicalNotes?: string;
  medications: MedicationItem[];
  labs?: string[];
  labOrders?: string[];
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
  isFreeReentry?: boolean;
  hasPriority?: boolean;
  sentDestination?: ExternalDestination;
  bookedAt: string;
  expectedStartTime: string;
  expectedTimeFormatted: string;
  estimatedWaitMinutes: number;
  source: 'reception' | 'whatsapp-bot' | 'waitlist-promoted';
  reminderSentAt?: string;
  confirmationDeadline?: string;
  confirmedAt?: string;
  sentToLabsAt?: string;
  labOrderSummary?: string;
  initialNotes?: string;
  initialPrescription?: StructuredPrescription;
  notes?: string;
}

export interface ClinicBookingSettings {
  clinicId: string;
  clinicName: string;
  doctorName: string;
  whatsappNumber: string;
  phoneNumberId: string;
  googleReviewUrl: string;
  workStartTime: string;
  avgConsultMinutes: number;
  reminderLeadMinutes: 120 | 180 | 240;
  confirmationGraceMinutes: number;
  delayOffsetMinutes: number;
  autoReplacementEnabled: boolean;
  newVisitFee: number;
  followUpFee: number;
  specialtyId?: string;
  stampImageUrl?: string;
  clinicLogoUrl?: string;
  customAccentHex?: string;
  showAnatomicalWatermark?: boolean;
  onboardingCompleted?: boolean;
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
