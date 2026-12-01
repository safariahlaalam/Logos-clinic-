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

export interface SubscriptionPlanConfig {
  id: SubscriptionTier;
  tier: SubscriptionTier;
  name: string;
  nameAr: string;
  monthlyPriceUsd: number;
  yearlyPriceUsd: number;
  monthlyPriceIqd: number;
  voiceMinutes: number;
  aiScribes: number;
  whatsappMessages: number;
  maxDevices: number;
  featuresAr: string[];
}

export const SUBSCRIPTION_PLANS: Record<string, SubscriptionPlanConfig> = {
  STARTER: {
    id: 'STARTER',
    tier: 'STARTER',
    name: 'Starter',
    nameAr: 'الباقة الأساسية (Starter)',
    monthlyPriceUsd: 15,
    yearlyPriceUsd: 150,
    monthlyPriceIqd: 20000,
    voiceMinutes: 120,
    aiScribes: 300,
    whatsappMessages: 600,
    maxDevices: 2,
    featuresAr: ['السجل الطبي الأوفلاين EMR', 'الحاسبات السريرية', '600 رسالة واتساب شهرياً'],
  },
  PRO: {
    id: 'PRO',
    tier: 'PRO',
    name: 'Pro',
    nameAr: 'الباقة الاحترافية (Pro)',
    monthlyPriceUsd: 29,
    yearlyPriceUsd: 290,
    monthlyPriceIqd: 40000,
    voiceMinutes: 400,
    aiScribes: 1200,
    whatsappMessages: 3000,
    maxDevices: 3,
    featuresAr: ['الطابور الديناميكي وبوت واتساب', 'المتابعة وتقييم جوجل', '3000 رسالة واتساب'],
  },
  PRO_AI: {
    id: 'PRO_AI',
    tier: 'PRO_AI',
    name: 'Pro AI',
    nameAr: 'باقة الذكاء الاصطناعي (PRO_AI)',
    monthlyPriceUsd: 49,
    yearlyPriceUsd: 490,
    monthlyPriceIqd: 65000,
    voiceMinutes: 1000,
    aiScribes: 3000,
    whatsappMessages: 6000,
    maxDevices: 5,
    featuresAr: ['1000 دقيقة إملاء صوتي ذكي AI Scribe', 'أتمتة واتساب الكاملة', '5 أجهزة متزامنة'],
  },
  ENTERPRISE: {
    id: 'ENTERPRISE',
    tier: 'ENTERPRISE',
    name: 'Enterprise',
    nameAr: 'باقة المراكز الطبية (Enterprise)',
    monthlyPriceUsd: 99,
    yearlyPriceUsd: 990,
    monthlyPriceIqd: 130000,
    voiceMinutes: 3000,
    aiScribes: 10000,
    whatsappMessages: 20000,
    maxDevices: 15,
    featuresAr: ['تعدد العيادات والأطباء', '15 جهازاً', 'دعم فني مخصص وأولوية قصوى'],
  },
};

export function calculatePlanQuotas(tier: SubscriptionTier = 'PRO'): PlanQuotas {
  const normalized = String(tier || 'PRO').toUpperCase();

  if (normalized === 'ENTERPRISE') {
    return {
      planName: 'Logos Enterprise',
      monthlyAiMinutes: 3000,
      voiceMinutesLimit: 3000,
      monthlyAiScribes: 10000,
      monthlyWhatsAppMessages: 20000,
      whatsappMessagesLimit: 20000,
      maxStaffSeats: 15,
      maxDevices: 15,
    };
  }

  if (normalized === 'PRO_AI') {
    return {
      planName: 'Logos Pro AI',
      monthlyAiMinutes: 1000,
      voiceMinutesLimit: 1000,
      monthlyAiScribes: 3000,
      monthlyWhatsAppMessages: 6000,
      whatsappMessagesLimit: 6000,
      maxStaffSeats: 5,
      maxDevices: 5,
    };
  }

  if (normalized === 'PRO') {
    return {
      planName: 'Logos Clinic Pro',
      monthlyAiMinutes: 400,
      voiceMinutesLimit: 400,
      monthlyAiScribes: 1200,
      monthlyWhatsAppMessages: 3000,
      whatsappMessagesLimit: 3000,
      maxStaffSeats: 5,
      maxDevices: 3,
    };
  }

  return {
    planName: 'Logos Starter',
    monthlyAiMinutes: 120,
    voiceMinutesLimit: 120,
    monthlyAiScribes: 300,
    monthlyWhatsAppMessages: 600,
    whatsappMessagesLimit: 600,
    maxStaffSeats: 2,
    maxDevices: 2,
  };
}

export function calculateSubscriptionPrice(
  tier: SubscriptionTier,
  billingCycle: 'monthly' | 'yearly' | number = 'monthly'
): number {
  const normalized = String(tier || 'PRO').toUpperCase();
  const monthlyUsd =
    normalized === 'ENTERPRISE'
      ? 99
      : normalized === 'PRO_AI'
      ? 49
      : normalized === 'PRO'
      ? 29
      : 15;

  if (billingCycle === 'yearly' || billingCycle === 12) {
    return Math.round(monthlyUsd * 10);
  }
  if (typeof billingCycle === 'number' && billingCycle > 1) {
    return monthlyUsd * billingCycle;
  }
  return monthlyUsd;
}

export interface MedicationItem {
  id: string;
  name: string;
  dosage: string;
  frequency: string;
  duration: string;
  instructions: string;
}

export interface StructuredPrescription {
  patientName: string;
  patientPhone?: string;
  age?: string;
  gender?: 'male' | 'female';
  diagnosis: string;
  chiefComplaint?: string;
  clinicalNotes?: string;
  medications: MedicationItem[];
  labOrders: string[];
  followUpDays: number;
  followUpDateFormatted?: string;
  createdAt: string;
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
