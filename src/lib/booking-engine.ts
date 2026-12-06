import {
  buildDelayWhatsAppMessage,
  formatIraqiWhatsAppPhone,
  getLocalTodayISO,
  QueueAppointmentItem,
  shiftDateAndTime,
} from './queueDelay';

export interface ClinicBookingSettings {
  clinicId?: string;
  clinicName: string;
  doctorName: string;
  slotDurationMinutes: number;
  bufferMinutes: number;
  workingHoursStart: string;
  workingHoursEnd: string;
  /** 0 = Sunday ... 6 = Saturday */
  workingDays: number[];
  maxDailyBookings: number;
  autoConfirmBookings: boolean;
  reminderBeforeMinutes: number;
  noShowGraceMinutes: number;
  whatsappAutoReply: boolean;
  timezone: string;
  defaultLang: 'ar' | 'en';
}

export interface OutboundWhatsAppAction {
  id: string;
  to: string;
  phone: string;
  patientName?: string;
  appointmentId?: string;
  type: 'reply' | 'confirmation' | 'reminder' | 'delay_notice' | 'postponement' | 'cancellation';
  message: string;
  createdAt: string;
}

export type WhatsAppBookingStep =
  | 'idle'
  | 'awaiting_name'
  | 'awaiting_date'
  | 'awaiting_time'
  | 'awaiting_confirmation'
  | 'completed';

export interface WhatsAppConversationSession {
  phone: string;
  step: WhatsAppBookingStep;
  patientName?: string;
  requestedDate?: string;
  requestedTime?: string;
  notes?: string;
  lang: 'ar' | 'en';
  updatedAt: string;
}

export interface DynamicQueueItem extends QueueAppointmentItem {
  priority?: 'emergency' | 'urgent' | 'normal';
  estimatedWaitMinutes?: number;
  remindedAt?: string;
}

export interface IncomingWhatsAppMessageInput {
  from: string;
  body: string;
  session?: WhatsAppConversationSession | null;
  settings?: Partial<ClinicBookingSettings>;
  existingAppointments?: DynamicQueueItem[];
  now?: Date;
}

export interface IncomingWhatsAppBookingResult {
  session: WhatsAppConversationSession;
  replyText: string;
  outboundActions: OutboundWhatsAppAction[];
  action: 'none' | 'create_booking' | 'cancel_booking' | 'status_inquiry';
  createdBooking?: DynamicQueueItem;
  cancelledBookingId?: string;
}

export interface BookingAutomationSweepResult {
  updatedItems: DynamicQueueItem[];
  outboundActions: OutboundWhatsAppAction[];
  remindedIds: string[];
  overdueIds: string[];
  ranAt: string;
}

export const DEFAULT_CLINIC_SETTINGS: ClinicBookingSettings = {
  clinicName: 'LOGOS Clinic',
  doctorName: '',
  slotDurationMinutes: 15,
  bufferMinutes: 5,
  workingHoursStart: '09:00',
  workingHoursEnd: '21:00',
  workingDays: [0, 1, 2, 3, 4, 6],
  maxDailyBookings: 40,
  autoConfirmBookings: true,
  reminderBeforeMinutes: 60,
  noShowGraceMinutes: 25,
  whatsappAutoReply: true,
  timezone: 'Asia/Baghdad',
  defaultLang: 'ar',
};

const TERMINAL_STATUSES = new Set([
  'completed',
  'done',
  'cancelled',
  'canceled',
  'no_show',
  'no-show',
]);

function makeActionId(prefix: string): string {
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
}

function parseTimeToMinutes(timeHHMM: string): number {
  const match = (timeHHMM || '09:00').match(/^(\d{1,2}):(\d{2})/);
  if (!match) return 9 * 60;
  return Number(match[1]) * 60 + Number(match[2]);
}

function minutesToHHMM(totalMinutes: number): string {
  const clamped = ((Math.round(totalMinutes) % 1440) + 1440) % 1440;
  const h = Math.floor(clamped / 60);
  const m = clamped % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

function normalizeArabicDigits(text: string): string {
  return text.replace(/[٠-٩۰-۹]/g, (ch) => {
    const code = ch.charCodeAt(0);
    if (code >= 0x0660 && code <= 0x0669) return String(code - 0x0660);
    if (code >= 0x06f0 && code <= 0x06f9) return String(code - 0x06f0);
    return ch;
  });
}

function detectLanguage(text: string, fallback: 'ar' | 'en' = 'ar'): 'ar' | 'en' {
  if (/[\u0600-\u06FF]/.test(text)) return 'ar';
  if (/[A-Za-z]/.test(text)) return 'en';
  return fallback;
}

function priorityRank(priority?: string): number {
  if (priority === 'emergency') return 0;
  if (priority === 'urgent') return 1;
  return 2;
}

/**
 * Recalculates queue numbers, estimated start times, and wait times for active appointments.
 */
export function recalculateDynamicQueue<T extends DynamicQueueItem>(
  items: T[],
  settings: Partial<ClinicBookingSettings> = {},
  options: { currentDelayMinutes?: number; startTimeOverride?: string } = {},
): T[] {
  const merged = { ...DEFAULT_CLINIC_SETTINGS, ...settings };
  const slotStep = Math.max(5, merged.slotDurationMinutes + merged.bufferMinutes);
  const baseStartMins = parseTimeToMinutes(
    options.startTimeOverride || merged.workingHoursStart,
  );
  const globalDelay = Math.round(options.currentDelayMinutes ?? 0);

  const active: T[] = [];
  const terminal: T[] = [];

  for (const item of items) {
    const status = String(item.status ?? 'waiting').toLowerCase();
    if (TERMINAL_STATUSES.has(status)) {
      terminal.push(item);
    } else {
      active.push(item);
    }
  }

  active.sort((a, b) => {
    const pDiff = priorityRank(a.priority) - priorityRank(b.priority);
    if (pDiff !== 0) return pDiff;
    const tDiff =
      parseTimeToMinutes(a.scheduledTime) - parseTimeToMinutes(b.scheduledTime);
    if (tDiff !== 0) return tDiff;
    return (a.queueNumber ?? Number.MAX_SAFE_INTEGER) - (b.queueNumber ?? Number.MAX_SAFE_INTEGER);
  });

  let cursorMins = baseStartMins + globalDelay;

  const recalculatedActive = active.map((item, idx) => {
    const scheduledMins = parseTimeToMinutes(item.scheduledTime) + globalDelay;
    const estimatedMins = idx === 0 ? Math.max(cursorMins, scheduledMins) : Math.max(cursorMins, scheduledMins);
    cursorMins = estimatedMins + slotStep;

    const waitMinutes = Math.max(0, estimatedMins - parseTimeToMinutes(item.scheduledTime));

    return {
      ...item,
      queueNumber: idx + 1,
      estimatedTime: minutesToHHMM(estimatedMins),
      estimatedWaitMinutes: waitMinutes,
    };
  });

  return [...recalculatedActive, ...terminal];
}

/**
 * Deterministic Arabic/English conversational booking state machine for WhatsApp webhooks.
 */
export function processIncomingWhatsAppBookingMessage(
  input: IncomingWhatsAppMessageInput,
): IncomingWhatsAppBookingResult {
  const now = input.now ?? new Date();
  const nowIso = now.toISOString();
  const settings = { ...DEFAULT_CLINIC_SETTINGS, ...(input.settings ?? {}) };
  const normalizedPhone = formatIraqiWhatsAppPhone(input.from);
  const text = normalizeArabicDigits(input.body || '').trim();
  const lower = text.toLowerCase();
  const lang = detectLanguage(text, input.session?.lang ?? settings.defaultLang);

  const baseSession: WhatsAppConversationSession = input.session ?? {
    phone: normalizedPhone,
    step: 'idle',
    lang,
    updatedAt: nowIso,
  };

  const makeReply = (
    replyText: string,
    nextSession: WhatsAppConversationSession,
    extra: Partial<IncomingWhatsAppBookingResult> = {},
  ): IncomingWhatsAppBookingResult => {
    const outbound: OutboundWhatsAppAction = {
      id: makeActionId('wa_reply'),
      to: normalizedPhone,
      phone: normalizedPhone,
      patientName: nextSession.patientName,
      appointmentId: extra.createdBooking?.id ?? extra.cancelledBookingId,
      type: extra.action === 'create_booking' ? 'confirmation' : extra.action === 'cancel_booking' ? 'cancellation' : 'reply',
      message: replyText,
      createdAt: nowIso,
    };

    return {
      session: { ...nextSession, lang, updatedAt: nowIso },
      replyText,
      outboundActions: [outbound],
      action: extra.action ?? 'none',
      createdBooking: extra.createdBooking,
      cancelledBookingId: extra.cancelledBookingId,
    };
  };

  // Global cancel command
  if (/^(الغاء|إلغاء|cancel|stop|reset)$/i.test(lower)) {
    const existing = (input.existingAppointments ?? []).find(
      (a) =>
        formatIraqiWhatsAppPhone(a.whatsappPhone || a.phone || '') === normalizedPhone &&
        !TERMINAL_STATUSES.has(String(a.status ?? '').toLowerCase()),
    );

    const resetSession: WhatsAppConversationSession = {
      phone: normalizedPhone,
      step: 'idle',
      lang,
      updatedAt: nowIso,
    };

    if (existing) {
      return makeReply(
        lang === 'ar'
          ? `تم إلغاء موعدكم (${existing.appointmentDate || getLocalTodayISO(now)} الساعة ${existing.scheduledTime}). للحجز مجدداً أرسل كلمة "حجز".`
          : `Your appointment (${existing.appointmentDate || getLocalTodayISO(now)} at ${existing.scheduledTime}) has been cancelled. Reply "book" to schedule again.`,
        resetSession,
        { action: 'cancel_booking', cancelledBookingId: existing.id },
      );
    }

    return makeReply(
      lang === 'ar'
        ? 'تم إلغاء العملية الحالية. أرسل كلمة "حجز" للبدء من جديد.'
        : 'Current booking flow cancelled. Send "book" to start over.',
      resetSession,
    );
  }

  // Step 1: Idle -> start booking
  if (baseSession.step === 'idle' || baseSession.step === 'completed') {
    if (/(حجز|موعد|احجز|book|appointment|schedule)/i.test(lower)) {
      return makeReply(
        lang === 'ar'
          ? `أهلاً بكم في ${settings.clinicName}. يرجى إرسال الاسم الكامل للمريض لإتمام الحجز:`
          : `Welcome to ${settings.clinicName}. Please reply with the patient's full name:`,
        { ...baseSession, step: 'awaiting_name' },
      );
    }

    return makeReply(
      lang === 'ar'
        ? `مرحباً بكم في ${settings.clinicName}. لحجز موعد جديد أرسل "حجز"، ولإلغاء موعد أرسل "إلغاء".`
        : `Welcome to ${settings.clinicName}. Send "book" to schedule an appointment, or "cancel" to cancel an existing one.`,
      { ...baseSession, step: 'idle' },
    );
  }

  // Step 2: Capture patient name
  if (baseSession.step === 'awaiting_name') {
    if (text.length < 2) {
      return makeReply(
        lang === 'ar'
          ? 'يرجى كتابة الاسم الكامل بشكل واضح.'
          : 'Please enter a valid full name.',
        baseSession,
      );
    }

    return makeReply(
      lang === 'ar'
        ? `شكراً ${text}. يرجى اختيار التاريخ المطلوب (مثال: ${getLocalTodayISO(now)} أو اكتب "اليوم" أو "غداً"):`
        : `Thank you, ${text}. Please provide the preferred date (e.g., ${getLocalTodayISO(now)}, "today", or "tomorrow"):`,
      { ...baseSession, patientName: text, step: 'awaiting_date' },
    );
  }

  // Step 3: Capture date
  if (baseSession.step === 'awaiting_date') {
    let resolvedDate: string | null = null;
    if (/^(اليوم|today)$/i.test(lower)) {
      resolvedDate = getLocalTodayISO(now);
    } else if (/^(غدا|غداً|باجر|بكرة|tomorrow)$/i.test(lower)) {
      const tomorrow = new Date(now.getTime() + 86_400_000);
      resolvedDate = getLocalTodayISO(tomorrow);
    } else {
      const isoMatch = text.match(/(\d{4}-\d{2}-\d{2})/);
      if (isoMatch) resolvedDate = isoMatch[1];
    }

    if (!resolvedDate) {
      return makeReply(
        lang === 'ar'
          ? `لم يتم التعرف على التاريخ. يرجى إرساله بصيغة YYYY-MM-DD (مثال ${getLocalTodayISO(now)}) أو كتابة "اليوم" / "غداً".`
          : `Could not recognize the date. Please send YYYY-MM-DD (e.g. ${getLocalTodayISO(now)}) or "today" / "tomorrow".`,
        baseSession,
      );
    }

    return makeReply(
      lang === 'ar'
        ? `ممتاز (${resolvedDate}). يرجى إرسال الوقت المناسب بين ${settings.workingHoursStart} و ${settings.workingHoursEnd} (مثال: 10:30 أو 17:00):`
        : `Great (${resolvedDate}). Please send your preferred time between ${settings.workingHoursStart} and ${settings.workingHoursEnd} (e.g., 10:30 or 17:00):`,
      { ...baseSession, requestedDate: resolvedDate, step: 'awaiting_time' },
    );
  }

  // Step 4: Capture time
  if (baseSession.step === 'awaiting_time') {
    const timeMatch = text.match(/(\d{1,2}):(\d{2})/);
    const hourOnlyMatch = !timeMatch ? text.match(/\b(\d{1,2})\b/) : null;

    let resolvedTime: string | null = null;
    if (timeMatch) {
      const h = Number(timeMatch[1]);
      const m = Number(timeMatch[2]);
      if (h >= 0 && h <= 23 && m >= 0 && m <= 59) {
        resolvedTime = `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
      }
    } else if (hourOnlyMatch) {
      const h = Number(hourOnlyMatch[1]);
      if (h >= 0 && h <= 23) {
        resolvedTime = `${String(h).padStart(2, '0')}:00`;
      }
    }

    if (!resolvedTime) {
      return makeReply(
        lang === 'ar'
          ? 'يرجى إرسال الوقت بصيغة HH:MM مثل 11:00 أو 16:30.'
          : 'Please send the time in HH:MM format, e.g. 11:00 or 16:30.',
        baseSession,
      );
    }

    return makeReply(
      lang === 'ar'
        ? `تأكيد تفاصيل الحجز:\n• الاسم: ${baseSession.patientName}\n• التاريخ: ${baseSession.requestedDate}\n• الوقت: ${resolvedTime}\nأرسل "تأكيد" للحفظ أو "إلغاء" للتراجع.`
        : `Please confirm your booking:\n• Name: ${baseSession.patientName}\n• Date: ${baseSession.requestedDate}\n• Time: ${resolvedTime}\nReply "confirm" to save or "cancel" to abort.`,
      { ...baseSession, requestedTime: resolvedTime, step: 'awaiting_confirmation' },
    );
  }

  // Step 5: Confirmation
  if (baseSession.step === 'awaiting_confirmation') {
    if (/^(نعم|تأكيد|تاكيد|موافق|yes|confirm|ok|y)$/i.test(lower)) {
      const createdBooking: DynamicQueueItem = {
        id: makeActionId('bk'),
        patientName: baseSession.patientName || 'مريض واتساب',
        phone: normalizedPhone,
        whatsappPhone: normalizedPhone,
        appointmentDate: baseSession.requestedDate || getLocalTodayISO(now),
        scheduledDate: baseSession.requestedDate || getLocalTodayISO(now),
        scheduledTime: baseSession.requestedTime || settings.workingHoursStart,
        estimatedTime: baseSession.requestedTime || settings.workingHoursStart,
        status: settings.autoConfirmBookings ? 'confirmed' : 'pending',
        delayMinutes: 0,
        visitKind: 'whatsapp_booking',
      };

      return makeReply(
        lang === 'ar'
          ? `تم تثبيت حجزكم في ${settings.clinicName} بتاريخ ${createdBooking.appointmentDate} الساعة ${createdBooking.scheduledTime}. ننتظر زيارتكم.`
          : `Your booking at ${settings.clinicName} is confirmed for ${createdBooking.appointmentDate} at ${createdBooking.scheduledTime}. We look forward to seeing you.`,
        { ...baseSession, step: 'completed' },
        { action: 'create_booking', createdBooking },
      );
    }

    return makeReply(
      lang === 'ar'
        ? 'يرجى إرسال "تأكيد" لإتمام الحجز أو "إلغاء" لإلغائه.'
        : 'Please reply "confirm" to finalize or "cancel" to abort.',
      baseSession,
    );
  }

  return makeReply(
    lang === 'ar'
      ? 'أرسل كلمة "حجز" لبدء حجز جديد.'
      : 'Send "book" to start a new booking.',
    { ...baseSession, step: 'idle' },
  );
}

/**
 * Scans appointments to trigger automated WhatsApp reminders and detect overdue no-shows.
 */
export function runBookingAutomationSweep(
  items: DynamicQueueItem[],
  settings: Partial<ClinicBookingSettings> = {},
  now: Date = new Date(),
): BookingAutomationSweepResult {
  const merged = { ...DEFAULT_CLINIC_SETTINGS, ...settings };
  const todayIso = getLocalTodayISO(now);
  const nowMinutes = now.getHours() * 60 + now.getMinutes();
  const nowIso = now.toISOString();

  const outboundActions: OutboundWhatsAppAction[] = [];
  const remindedIds: string[] = [];
  const overdueIds: string[] = [];

  const updatedItems = items.map((item) => {
    const status = String(item.status ?? 'waiting').toLowerCase();
    if (TERMINAL_STATUSES.has(status) || status === 'in_consultation') {
      return item;
    }

    const itemDate = item.appointmentDate || item.scheduledDate || todayIso;
    if (itemDate !== todayIso) return item;

    const targetMins = parseTimeToMinutes(item.estimatedTime || item.scheduledTime);
    const minutesUntil = targetMins - nowMinutes;
    const phone = formatIraqiWhatsAppPhone(item.whatsappPhone || item.phone || '');

    let nextItem = item;

    if (
      !item.remindedAt &&
      phone &&
      minutesUntil > 0 &&
      minutesUntil <= merged.reminderBeforeMinutes
    ) {
      remindedIds.push(item.id);
      const message =
        merged.defaultLang === 'en'
          ? `Reminder from ${merged.clinicName}: Hello ${item.patientName}, your appointment is today at ${item.estimatedTime || item.scheduledTime}.`
          : `تذكير من ${merged.clinicName}: مرحباً ${item.patientName}، موعدكم اليوم الساعة ${item.estimatedTime || item.scheduledTime}.`;

      outboundActions.push({
        id: makeActionId('wa_rem'),
        to: phone,
        phone,
        patientName: item.patientName,
        appointmentId: item.id,
        type: 'reminder',
        message,
        createdAt: nowIso,
      });

      nextItem = { ...nextItem, remindedAt: nowIso };
    }

    if (minutesUntil < -merged.noShowGraceMinutes && status !== 'checked_in') {
      overdueIds.push(item.id);
    }

    return nextItem;
  });

  return {
    updatedItems,
    outboundActions,
    remindedIds,
    overdueIds,
    ranAt: nowIso,
  };
}

/**
 * Generates outbound WhatsApp delay notifications for all affected active appointments.
 */
export function buildDelayShiftMessages(
  items: QueueAppointmentItem[],
  shiftMinutes: number,
  settings: Partial<ClinicBookingSettings> = {},
  reason?: string,
): OutboundWhatsAppAction[] {
  const merged = { ...DEFAULT_CLINIC_SETTINGS, ...settings };
  const nowIso = new Date().toISOString();
  const actions: OutboundWhatsAppAction[] = [];

  for (const item of items) {
    const status = String(item.status ?? 'waiting').toLowerCase();
    if (TERMINAL_STATUSES.has(status)) continue;

    const phone = formatIraqiWhatsAppPhone(item.whatsappPhone || item.phone || '');
    if (!phone) continue;

    const message = buildDelayWhatsAppMessage(item, shiftMinutes, {
      clinicName: merged.clinicName,
      doctorName: merged.doctorName || undefined,
      reason,
      lang: merged.defaultLang,
    });

    actions.push({
      id: makeActionId('wa_delay'),
      to: phone,
      phone,
      patientName: item.patientName,
      appointmentId: item.id,
      type: 'delay_notice',
      message,
      createdAt: nowIso,
    });
  }

  return actions;
}

/**
 * Generates outbound WhatsApp messages when postponing an entire clinic day to a new date.
 */
export function buildBulkPostponementMessages(
  items: QueueAppointmentItem[],
  newDateISO: string,
  settings: Partial<ClinicBookingSettings> = {},
  options: { reason?: string; timeShiftMinutes?: number } = {},
): OutboundWhatsAppAction[] {
  const merged = { ...DEFAULT_CLINIC_SETTINGS, ...settings };
  const nowIso = new Date().toISOString();
  const actions: OutboundWhatsAppAction[] = [];
  const timeShift = Math.round(options.timeShiftMinutes ?? 0);

  for (const item of items) {
    const status = String(item.status ?? 'waiting').toLowerCase();
    if (TERMINAL_STATUSES.has(status)) continue;

    const phone = formatIraqiWhatsAppPhone(item.whatsappPhone || item.phone || '');
    if (!phone) continue;

    const shifted = shiftDateAndTime(
      newDateISO,
      item.estimatedTime || item.scheduledTime || merged.workingHoursStart,
      timeShift,
    );

    const message =
      merged.defaultLang === 'en'
        ? [
            `Hello ${item.patientName},`,
            `Your appointment at ${merged.clinicName} has been rescheduled to ${shifted.date} at ${shifted.time}.`,
            options.reason ? `Reason: ${options.reason}` : null,
            'Please reply if you prefer a different time.',
          ]
            .filter(Boolean)
            .join('\n')
        : [
            `مرحباً ${item.patientName}،`,
            `نود إبلاغكم بأنه تم تأجيل موعدكم في ${merged.clinicName} إلى تاريخ ${shifted.date} الساعة ${shifted.time}.`,
            options.reason ? `السبب: ${options.reason}` : null,
            'يرجى الرد في حال رغبتم بتعديل الموعد.',
          ]
            .filter(Boolean)
            .join('\n');

    actions.push({
      id: makeActionId('wa_postpone'),
      to: phone,
      phone,
      patientName: item.patientName,
      appointmentId: item.id,
      type: 'postponement',
      message,
      createdAt: nowIso,
    });
  }

  return actions;
}
