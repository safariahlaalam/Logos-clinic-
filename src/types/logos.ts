export type RecoveryStatus = 'pending' | 'reminded' | 'improved' | 'slight' | 'same' | 'reviewed';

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
  | 'waiting'               // في الطابور الديناميكي
  | 'awaiting-confirmation' // أُرسل له تذكير التثبيت (بانتظار رد 1 أو 2)
  | 'confirmed'             // مؤكد الحضور عبر واتساب
  | 'in-progress'           // داخل غرفة الفحص حالياً
  | 'awaiting-labs'         // أُرسل للمختبر/الأشعة (عودة بدون كشفية ثانية)
  | 'waitlist'              // قائمة الانتظار السريعة للشواغر
  | 'latecomer'             // قائمة المتأخرين المرنة
  | 'completed'             // أتمّ الزيارة
  | 'cancelled';            // ملغى

export interface QueueItem {
  id: string;
  clinicId?: string;
  ticketNumber: number;           // الرقم الأساسي الثابت في الصف (مثلاً #12)
  patientName: string;            // الاسم الثلاثي
  patientPhone: string;           // رقم واتساب الموحد (96477...)
  age?: string;
  gender?: 'male' | 'female';
  visitType: QueueVisitType;
  status: QueueSlotStatus;
  feeAmount: number;
  isFreeReentry?: boolean;        // true عند العودة بنتائج التحاليل بدون كشفية ثانية
  bookedAt: string;               // ISO timestamp
  expectedStartTime: string;      // صيغة 24 ساعة مثل "18:30"
  expectedTimeFormatted: string;  // صيغة عربية مثل "6:30 مساءً"
  estimatedWaitMinutes: number;   // الدقائق المتبقية للدخول
  source: 'reception' | 'whatsapp-bot' | 'waitlist-promoted';
  reminderSentAt?: string;
  confirmationDeadline?: string;
  confirmedAt?: string;
  sentToLabsAt?: string;
  labOrderSummary?: string;       // التحاليل المطلوبة قبل العودة
  initialNotes?: string;          // ملاحظات الطبيب والأدوية اللحظية قبل التحاليل
  initialPrescription?: StructuredPrescription;
  notes?: string;
}

export interface ClinicBookingSettings {
  clinicId: string;
  clinicName: string;
  doctorName: string;
  whatsappNumber: string;         // رقم واتساب العيادة
  phoneNumberId: string;          // Meta Phone Number ID لتوجيه الرسائل للعيادة الصحيحة
  googleReviewUrl: string;
  workStartTime: string;          // وقت بدء العيادة مثلاً "16:00"
  avgConsultMinutes: number;      // متوسط مدة الفحص (مثلاً 10 دقائق)
  reminderLeadMinutes: 120 | 180 | 240; // ساعتان / 3 ساعات [افتراضي] / 4 ساعات
  confirmationGraceMinutes: number;     // مهلة التثبيت قبل الاستبدال التلقائي (مثلاً 40 دقيقة)
  delayOffsetMinutes: number;     // إزاحة تأخير طارئة (0 افتراضياً)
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

export interface PlanQuotas {
  planName: string;
  monthlyAiScribes: number;
  monthlyWhatsAppMessages: number;
  maxStaffSeats: number;
}

export function calculatePlanQuotas(tier: 'starter' | 'pro' | 'enterprise'): PlanQuotas {
  if (tier === 'enterprise') {
    return { planName: 'Logos Enterprise', monthlyAiScribes: 5000, monthlyWhatsAppMessages: 10000, maxStaffSeats: 15 };
  }
  if (tier === 'pro') {
    return { planName: 'Logos Clinic Pro', monthlyAiScribes: 1200, monthlyWhatsAppMessages: 3000, maxStaffSeats: 5 };
  }
  return { planName: 'Logos Starter', monthlyAiScribes: 300, monthlyWhatsAppMessages: 600, maxStaffSeats: 2 };
}
