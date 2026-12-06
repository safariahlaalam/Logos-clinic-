export type DelayInitiator =
  | 'doctor'
  | 'secretary'
  | 'reception'
  | 'clinic'
  | 'emergency'
  | 'system';

export interface QueueAppointmentItem {
  id: string;
  patientId?: string;
  patientName: string;
  phone?: string;
  whatsappPhone?: string;
  appointmentDate?: string;
  scheduledDate?: string;
  scheduledTime: string;
  originalTime?: string;
  estimatedTime?: string;
  queueNumber?: number;
  status?: string;
  delayMinutes?: number;
  visitKind?: string;
  notes?: string;
  [key: string]: unknown;
}

export interface QueueDelayRecord {
  id: string;
  clinicId?: string;
  initiator: DelayInitiator;
  shiftMinutes: number;
  shiftDays?: number;
  reason?: string;
  targetDate?: string;
  affectedCount: number;
  notifiedCount?: number;
  createdAt: string;
  appliedAt?: string;
}

export interface ShiftedDateTime {
  date: string;
  time: string;
  crossedMidnight: boolean;
}

export interface ApplyShiftOptions {
  shiftDays?: number;
  targetDate?: string;
  includeStatuses?: string[];
}

export interface DelayMessageOptions {
  clinicName?: string;
  doctorName?: string;
  reason?: string;
  newDate?: string;
  newTime?: string;
  lang?: 'ar' | 'en';
}

const ARABIC_INDIC_DIGITS: Record<string, string> = {
  '٠': '0',
  '١': '1',
  '٢': '2',
  '٣': '3',
  '٤': '4',
  '٥': '5',
  '٦': '6',
  '٧': '7',
  '٨': '8',
  '٩': '9',
  '۰': '0',
  '۱': '1',
  '۲': '2',
  '۳': '3',
  '۴': '4',
  '۵': '5',
  '۶': '6',
  '۷': '7',
  '۸': '8',
  '۹': '9',
};

const TERMINAL_STATUSES = new Set([
  'completed',
  'done',
  'cancelled',
  'canceled',
  'no_show',
  'no-show',
]);

function normalizeDigits(input: string): string {
  return input.replace(/[٠-٩۰-۹]/g, (d) => ARABIC_INDIC_DIGITS[d] ?? d);
}

function pad2(n: number): string {
  return String(Math.trunc(n)).padStart(2, '0');
}

/**
 * Returns local calendar date as YYYY-MM-DD.
 */
export function getLocalTodayISO(date: Date = new Date()): string {
  const year = date.getFullYear();
  const month = pad2(date.getMonth() + 1);
  const day = pad2(date.getDate());
  return `${year}-${month}-${day}`;
}

/**
 * Normalizes Iraqi phone numbers to international WhatsApp digit format (9647XXXXXXXXX).
 */
export function formatIraqiWhatsAppPhone(rawPhone: string): string {
  if (!rawPhone) return '';
  const digits = normalizeDigits(rawPhone).replace(/\D/g, '');
  if (!digits) return '';

  if (digits.startsWith('00964')) {
    return digits.slice(2);
  }
  if (digits.startsWith('9640') && digits.length === 14) {
    return `964${digits.slice(4)}`;
  }
  if (digits.startsWith('964')) {
    return digits;
  }
  if (digits.startsWith('07') && digits.length === 11) {
    return `964${digits.slice(1)}`;
  }
  if (digits.startsWith('7') && digits.length === 10) {
    return `964${digits}`;
  }
  return digits;
}

/**
 * Formats signed minute offsets in Arabic (e.g. "+15 دقيقة", "-10 دقائق", "في الموعد").
 */
export function formatSignedMinutesAr(minutes: number): string {
  const rounded = Math.round(minutes);
  if (rounded === 0) return 'في الموعد';
  const sign = rounded > 0 ? '+' : '-';
  const abs = Math.abs(rounded);
  const unit = abs >= 3 && abs <= 10 ? 'دقائق' : 'دقيقة';
  return `${sign}${abs} ${unit}`;
}

/**
 * Formats a shift duration (minutes and optional days) into readable Arabic.
 */
export function formatShiftDurationAr(minutes: number, days = 0): string {
  const totalMinutes = Math.abs(Math.round(days * 1440 + minutes));
  if (totalMinutes === 0) return 'بدون تغيير';

  const wholeDays = Math.floor(totalMinutes / 1440);
  const remAfterDays = totalMinutes % 1440;
  const hours = Math.floor(remAfterDays / 60);
  const mins = remAfterDays % 60;

  const parts: string[] = [];

  if (wholeDays > 0) {
    if (wholeDays === 1) parts.push('يوم واحد');
    else if (wholeDays === 2) parts.push('يومان');
    else if (wholeDays <= 10) parts.push(`${wholeDays} أيام`);
    else parts.push(`${wholeDays} يوماً`);
  }

  if (hours > 0) {
    if (hours === 1) parts.push('ساعة');
    else if (hours === 2) parts.push('ساعتان');
    else if (hours <= 10) parts.push(`${hours} ساعات`);
    else parts.push(`${hours} ساعة`);
  }

  if (mins > 0) {
    if (mins === 1) parts.push('دقيقة');
    else if (mins === 2) parts.push('دقيقتان');
    else if (mins <= 10) parts.push(`${mins} دقائق`);
    else parts.push(`${mins} دقيقة`);
  }

  return parts.join(' و');
}

/**
 * Pure date+time shifter using UTC arithmetic to prevent DST drift.
 */
export function shiftDateAndTime(
  dateISO: string,
  timeHHMM: string,
  deltaMinutes: number,
  deltaDays = 0,
): ShiftedDateTime {
  const safeDate = /^\d{4}-\d{2}-\d{2}$/.test(dateISO)
    ? dateISO
    : getLocalTodayISO();
  const [yStr, mStr, dStr] = safeDate.split('-');

  const cleanTime = normalizeDigits(timeHHMM || '09:00').trim();
  const timeMatch = cleanTime.match(/^(\d{1,2}):(\d{2})/);
  const hours = timeMatch ? Math.min(23, Math.max(0, Number(timeMatch[1]))) : 9;
  const mins = timeMatch ? Math.min(59, Math.max(0, Number(timeMatch[2]))) : 0;

  const baseUtcMs = Date.UTC(
    Number(yStr),
    Number(mStr) - 1,
    Number(dStr),
    hours,
    mins,
    0,
    0,
  );
  const totalDeltaMs = (Math.round(deltaDays) * 1440 + Math.round(deltaMinutes)) * 60_000;
  const shifted = new Date(baseUtcMs + totalDeltaMs);

  const nextDate = `${shifted.getUTCFullYear()}-${pad2(shifted.getUTCMonth() + 1)}-${pad2(shifted.getUTCDate())}`;
  const nextTime = `${pad2(shifted.getUTCHours())}:${pad2(shifted.getUTCMinutes())}`;

  return {
    date: nextDate,
    time: nextTime,
    crossedMidnight: nextDate !== safeDate,
  };
}

/**
 * Applies a time/day shift to all active queue items (optionally filtered by date or status).
 */
export function applyCustomShiftToQueue<T extends QueueAppointmentItem>(
  items: T[],
  shiftMinutes: number,
  options: ApplyShiftOptions = {},
): T[] {
  const { shiftDays = 0, targetDate, includeStatuses } = options;
  const allowedStatuses = includeStatuses
    ? new Set(includeStatuses.map((s) => s.toLowerCase()))
    : null;

  return items.map((item) => {
    const status = String(item.status ?? 'waiting').toLowerCase();
    if (allowedStatuses) {
      if (!allowedStatuses.has(status)) return item;
    } else if (TERMINAL_STATUSES.has(status)) {
      return item;
    }

    const itemDate = item.appointmentDate || item.scheduledDate || getLocalTodayISO();
    if (targetDate && itemDate !== targetDate) {
      return item;
    }

    const currentTime = item.estimatedTime || item.scheduledTime || '09:00';
    const shifted = shiftDateAndTime(itemDate, currentTime, shiftMinutes, shiftDays);
    const totalAddedMinutes = Math.round(shiftDays * 1440 + shiftMinutes);

    return {
      ...item,
      originalTime: item.originalTime ?? item.scheduledTime,
      appointmentDate: shifted.date,
      scheduledDate: shifted.date,
      scheduledTime: shifted.time,
      estimatedTime: shifted.time,
      delayMinutes: (item.delayMinutes ?? 0) + totalAddedMinutes,
    };
  });
}

/**
 * Builds a polite WhatsApp delay/reschedule notification for a single patient.
 */
export function buildDelayWhatsAppMessage(
  item: QueueAppointmentItem,
  shiftMinutes: number,
  options: DelayMessageOptions = {},
): string {
  const {
    clinicName = 'عيادة LOGOS',
    doctorName,
    reason,
    newDate,
    newTime,
    lang = 'ar',
  } = options;

  const baseDate = item.appointmentDate || item.scheduledDate || getLocalTodayISO();
  const baseTime = item.estimatedTime || item.scheduledTime || '09:00';
  const computed = shiftDateAndTime(baseDate, baseTime, shiftMinutes);
  const resolvedDate = newDate || computed.date;
  const resolvedTime = newTime || computed.time;

  if (lang === 'en') {
    const direction = shiftMinutes >= 0 ? 'delayed' : 'moved earlier';
    const absMins = Math.abs(Math.round(shiftMinutes));
    const lines = [
      `Hello ${item.patientName},`,
      `Your appointment at ${clinicName}${doctorName ? ` (${doctorName})` : ''} has been ${direction} by ${absMins} minutes.`,
      `Updated schedule: ${resolvedDate} at ${resolvedTime}.`,
    ];
    if (reason) lines.push(`Reason: ${reason}`);
    lines.push('Thank you for your patience.');
    return lines.join('\n');
  }

  const directionAr = shiftMinutes >= 0 ? 'تأجيل' : 'تقديم';
  const durationAr = formatShiftDurationAr(shiftMinutes);
  const lines = [
    `مرحباً ${item.patientName}،`,
    `نود إبلاغكم بأنه تم ${directionAr} موعدكم في ${clinicName}${doctorName ? ` (${doctorName})` : ''} بمقدار ${durationAr}.`,
    `الموعد المحدّث: ${resolvedDate} الساعة ${resolvedTime}.`,
  ];
  if (reason) {
    lines.push(`السبب: ${reason}`);
  }
  lines.push('نعتذر عن أي إزعاج ونشكركم على تفهمكم.');
  return lines.join('\n');
}
