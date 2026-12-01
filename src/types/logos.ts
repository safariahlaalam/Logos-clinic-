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
  discountPercent: number;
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
  yearlyPriceUsd: number;
  monthlyPriceIqd: number;
  yearlyPriceIqd: number;
  voiceMinutes: number;
  voiceMinutesLimit: number;
  aiScribes: number;
  whatsappMessages: number;
  whatsappMessagesLimit: number;
  maxDevices: number;
  doctorsIncluded: number;
  features: string[];
  featuresAr: string[];
}

const BASE_PLANS: Record<string, SubscriptionPlanConfig> = {
  starter: {
    id: 'starter',
    tier: 'starter',
    name: 'Starter',
    nameAr: 'الباقة الأساسية (Starter)',
    monthlyPriceUsd: 15,
    priceMonthlyUsd: 15,
    yearlyPriceUsd: 150,
    monthlyPriceIqd: 20000,
    yearlyPriceIqd: 200000,
    voiceMinutes: 0,
    voiceMinutesLimit: 0,
    aiScribes: 300,
    whatsappMessages: 600,
    whatsappMessagesLimit: 600,
    maxDevices: 2,
    doctorsIncluded: 1,
    features: ['السجل الطبي الأوفلاين EMR', 'الحاسبات السريرية', '600 رسالة واتساب شهرياً'],
    featuresAr: ['السجل الطبي الأوفلاين EMR', 'الحاسبات السريرية', '600 رسالة واتساب شهرياً'],
  },
  pro: {
    id: 'pro',
    tier: 'pro',
    name: 'Pro',
    nameAr: 'الباقة الاحترافية (Pro)',
    monthlyPriceUsd: 29,
    priceMonthlyUsd: 29,
    yearlyPriceUsd: 290,
    monthlyPriceIqd: 40000,
    yearlyPriceIqd: 400000,
    voiceMinutes: 400,
    voiceMinutesLimit: 400,
    aiScribes: 1200,
    whatsappMessages: 3000,
    whatsappMessagesLimit: 3000,
    maxDevices: 3,
    doctorsIncluded: 1,
    features: ['الطابور الديناميكي وبوت واتساب', 'المتابعة وتقييم جوجل', '3000 رسالة واتساب'],
    featuresAr: ['الطابور الديناميكي وبوت واتساب', 'المتابعة وتقييم جوجل', '3000 رسالة واتساب'],
  },
  pro_ai: {
    id: 'pro_ai',
    tier: 'pro_ai',
    name: 'Pro AI',
    nameAr: 'باقة الذكاء الاصطناعي (PRO_AI)',
    monthlyPriceUsd: 49,
    priceMonthlyUsd: 49,
    yearlyPriceUsd: 490,
    monthlyPriceIqd: 65000,
    yearlyPriceIqd: 650000,
    voiceMinutes: 1000,
    voiceMinutesLimit: 1000,
    aiScribes: 3000,
    whatsappMessages: 6000,
    whatsappMessagesLimit: 6000,
    maxDevices: 5,
    doctorsIncluded: 1,
    features: ['1000 دقيقة إملاء صوتي ذكي AI Scribe', 'أتمتة واتساب الكاملة', '5 أجهزة متزامنة'],
    featuresAr: ['1000 دقيقة إملاء صوتي ذكي AI Scribe', 'أتمتة واتساب الكاملة', '5 أجهزة متزامنة'],
  },
  enterprise: {
    id: 'enterprise',
    tier: 'enterprise',
    name: 'Enterprise',
    nameAr: 'باقة المراكز الطبية (Enterprise)',
    monthlyPriceUsd: 99,
    priceMonthlyUsd: 99,
    yearlyPriceUsd: 990,
    monthlyPriceIqd: 130000,
    yearlyPriceIqd: 1300000,
    voiceMinutes: 3000,
    voiceMinutesLimit: 3000,
    aiScribes: 10000,
    whatsappMessages: 20000,
    whatsappMessagesLimit: 20000,
    maxDevices: 15,
    doctorsIncluded: 3,
    features: ['تعدد العيادات والأطباء', '15 جهازاً', 'دعم فني مخصص وأولوية قصوى'],
    featuresAr: ['تعدد العيادات والأطباء', '15 جهازاً', 'دعم فني مخصص وأولوية قصوى'],
  },
};

Object.defineProperties(BASE_PLANS, {
  STARTER: { get: () => BASE_PLANS.starter, enumerable: false },
  PRO: { get: () => BASE_PLANS.pro, enumerable: false },
  PRO_AI: { get: () => BASE_PLANS.pro_ai, enumerable: false },
  ENTERPRISE: { get: () => BASE_PLANS.enterprise, enumerable: false },
});

export const SUBSCRIPTION_PLANS: Record<string, SubscriptionPlanConfig> = BASE_PLANS;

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

  if (normalized === 'pro_ai') {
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
      : normalized === 'pro_ai'
      ? 49
      : normalized === 'pro'
      ? 29
      : 15;
  const monthlyIqdUnit =
    normalized === 'enterprise'
      ? 130000
      : normalized === 'pro_ai'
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

  const numericTotal =
    cycle === 'yearly' || cycle === 'annual' || cycle === 12
      ? yearlyUsd
      : typeof cycle === 'number' && cycle > 1
      ? monthlyUsd * cycle
      : monthlyUsd;

  return Object.assign(new Number(numericTotal), {
    monthlyUsd,
    yearlyUsd,
    monthlyIqd,
    yearlyIqd,
    discountPercent: 17,
  }) as unknown as SubscriptionPriceQuote;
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

export type QueueVisitType = 'new' | 'follow-up' | 'lab-return' | 'waitlist' | 'emergency';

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
