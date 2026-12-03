export type DelayInitiator = 'doctor' | 'secretary';

export interface QueueAppointmentItem {
  id: string;
  patientName: string;
  phone?: string;
  queueNumber?: number;
  status?: string; // 'waiting' | 'checked_in' | 'in_consultation' | 'completed' | 'cancelled'
  appointmentDate?: string; // صيغة YYYY-MM-DD
  date?: string; // بديل محتمل لحقل التاريخ
  scheduledTime?: string; // مثال: "17:30" أو "05:30 PM"
  estimatedTime?: string;
  delayMinutes?: number; // إجمالي الإزاحة بالدقائق (تشمل الأيام والساعات والدقائق)
  delayDays?: number;
  delayReason?: string;
  updatedDateLabel?: string; // مثال: "السبت 2026-12-05"
  [key: string]: unknown;
}

export interface ShiftDurationInput {
  days: number;
  hours: number;
  minutes: number;
}

export interface QueueDelayRecord {
  id: string;
  days: number;
  hours: number;
  minutes: number;
  totalMinutes: number; // موجب للتأجيل، سالب للتقديم
  humanLabelAr: string;
  reason: string;
  initiatedBy: DelayInitiator;
  appliedAt: string;
  affectedCount: number;
}

const ACTIVE_WAITING_STATUSES = new Set([
  'waiting',
  'checked_in',
  'confirmed',
  'pending',
  'scheduled',
]);

const ARABIC_WEEKDAYS = [
  'الأحد',
  'الإثنين',
  'الثلاثاء',
  'الأربعاء',
  'الخميس',
  'الجمعة',
  'السبت',
];

/**
 * الحصول على تاريخ اليوم بصيغة YYYY-MM-DD حسب التوقيت المحلي
 */
export function getLocalTodayISO(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

/**
 * تحويل مدة (أيام + ساعات + دقائق) إلى نص عربي واضح
 */
export function formatShiftDurationAr(
  days: number,
  hours: number,
  minutes: number
): string {
  const d = Math.abs(Math.trunc(days));
  const h = Math.abs(Math.trunc(hours));
  const m = Math.abs(Math.trunc(minutes));

  const parts: string[] = [];
  if (d > 0) {
    parts.push(d === 1 ? 'يوم واحد' : d === 2 ? 'يومين' : `${d} أيام`);
  }
  if (h > 0) {
    parts.push(h === 1 ? 'ساعة واحدة' : h === 2 ? 'ساعتين' : `${h} ساعات`);
  }
  if (m > 0) {
    parts.push(m === 1 ? 'دقيقة واحدة' : m === 2 ? 'دقيقتين' : `${m} دقيقة`);
  }

  return parts.length > 0 ? parts.join(' و ') : '0 دقيقة';
}

/**
 * تحليل التاريخ والوقت وإضافة/طرح الأيام والساعات والدقائق بدقة دون مشاكل المناطق الزمنية
 */
export function shiftDateAndTime(params: {
  dateStr?: string;
  timeStr?: string;
  deltaMinutes: number;
}): {
  newDateISO: string;
  newTimeStr: string;
  arabicDayName: string;
  fullFormattedAr: string;
} {
  const { dateStr, timeStr, deltaMinutes } = params;

  // 1. تحليل التاريخ الأساسي (أو تاريخ اليوم كافتراضي)
  const cleanDate = (dateStr || '').trim().slice(0, 10);
  const dateMatch = cleanDate.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  const baseNow = new Date();

  const year = dateMatch ? parseInt(dateMatch[1], 10) : baseNow.getFullYear();
  const month = dateMatch ? parseInt(dateMatch[2], 10) - 1 : baseNow.getMonth();
  const day = dateMatch ? parseInt(dateMatch[3], 10) : baseNow.getDate();

  // 2. تحليل الوقت الأساسي وحفظ نوع التنسيق (12 ساعة أم 24 ساعة)
  const cleanTime = (timeStr || '').trim();
  let hours = 16; // افتراضي 4:00 عصراً إذا لم يُحدد وقت
  let mins = 0;
  let use12Hour = false;
  let hasExplicitTime = false;

  const match12 = cleanTime.match(/^(\d{1,2}):(\d{2})\s*(AM|PM|ص|م)$/i);
  const match24 = cleanTime.match(/^(\d{1,2}):(\d{2})(?::\d{2})?$/);

  if (match12) {
    hasExplicitTime = true;
    use12Hour = true;
    hours = parseInt(match12[1], 10);
    mins = parseInt(match12[2], 10);
    const period = match12[3].toUpperCase();
    const isPM = period === 'PM' || period === 'م';
    if (hours === 12) hours = isPM ? 12 : 0;
    else if (isPM) hours += 12;
  } else if (match24) {
    hasExplicitTime = true;
    hours = parseInt(match24[1], 10);
    mins = parseInt(match24[2], 10);
  }

  // 3. بناء كائن التاريخ المحلي وإضافة الإزاحة الكلية بالدقائق
  const dt = new Date(year, month, day, hours, mins, 0, 0);
  dt.setMinutes(dt.getMinutes() + deltaMinutes);

  const newY = dt.getFullYear();
  const newM = String(dt.getMonth() + 1).padStart(2, '0');
  const newD = String(dt.getDate()).padStart(2, '0');
  const newDateISO = `${newY}-${newM}-${newD}`;
  const arabicDayName = ARABIC_WEEKDAYS[dt.getDay()] || '';

  let newTimeStr = '';
  if (hasExplicitTime) {
    const outH24 = dt.getHours();
    const outM = String(dt.getMinutes()).padStart(2, '0');
    if (use12Hour) {
      const period = outH24 >= 12 ? 'PM' : 'AM';
      const outH12 = outH24 % 12 === 0 ? 12 : outH24 % 12;
      newTimeStr = `${String(outH12).padStart(2, '0')}:${outM} ${period}`;
    } else {
      newTimeStr = `${String(outH24).padStart(2, '0')}:${outM}`;
    }
  }

  const fullFormattedAr = newTimeStr
    ? `${arabicDayName} ${newDateISO} • ${newTimeStr}`
    : `${arabicDayName} ${newDateISO}`;

  return {
    newDateISO,
    newTimeStr,
    arabicDayName,
    fullFormattedAr,
  };
}

/**
 * تطبيق الإزاحة (أيام + ساعات + دقائق) على جميع المواعيد المنتظرة أو مواعيد يوم محدد
 */
export function applyCustomShiftToQueue<T extends QueueAppointmentItem>(
  appointments: T[],
  options: {
    days: number;
    hours: number;
    minutes: number;
    direction: 'delay' | 'advance';
    reason?: string;
    initiatedBy: DelayInitiator;
    targetDateFilter?: string; // 'all' أو تاريخ محدد YYYY-MM-DD
  }
): {
  updatedAppointments: T[];
  record: QueueDelayRecord;
} {
  const absDays = Math.max(0, Math.round(options.days || 0));
  const absHours = Math.max(0, Math.round(options.hours || 0));
  const absMinutes = Math.max(0, Math.round(options.minutes || 0));

  const magnitudeMinutes = absDays * 1440 + absHours * 60 + absMinutes;
  const signedTotalMinutes =
    options.direction === 'delay' ? magnitudeMinutes : -magnitudeMinutes;

  const sign = options.direction === 'delay' ? 1 : -1;
  const reasonText = (options.reason || '').trim();
  const filterDate =
    options.targetDateFilter && options.targetDateFilter !== 'all'
      ? options.targetDateFilter
      : null;

  let affectedCount = 0;

  const updatedAppointments = appointments.map((item) => {
    const status = (item.status || 'waiting').toLowerCase();
    const isEligibleStatus = ACTIVE_WAITING_STATUSES.has(status);
    const currentItemDate =
      (item.appointmentDate || item.date || '').trim() || getLocalTodayISO();

    const matchesDateFilter = !filterDate || currentItemDate === filterDate;

    if (!isEligibleStatus || !matchesDateFilter || signedTotalMinutes === 0) {
      return item;
    }

    affectedCount += 1;

    const baseTime = item.estimatedTime || item.scheduledTime;
    const shifted = shiftDateAndTime({
      dateStr: currentItemDate,
      timeStr: baseTime,
      deltaMinutes: signedTotalMinutes,
    });

    const shiftedScheduled = item.scheduledTime
      ? shiftDateAndTime({
          dateStr: currentItemDate,
          timeStr: item.scheduledTime,
          deltaMinutes: signedTotalMinutes,
        }).newTimeStr
      : item.scheduledTime;

    return {
      ...item,
      appointmentDate: shifted.newDateISO,
      date: item.date !== undefined ? shifted.newDateISO : item.date,
      estimatedTime: shifted.newTimeStr || item.estimatedTime,
      scheduledTime: shiftedScheduled,
      updatedDateLabel: `${shifted.arabicDayName} ${shifted.newDateISO}`,
      delayMinutes: (Number(item.delayMinutes) || 0) + signedTotalMinutes,
      delayDays: (Number(item.delayDays) || 0) + sign * absDays,
      delayReason: reasonText || item.delayReason,
    };
  });

  const humanLabelAr = formatShiftDurationAr(absDays, absHours, absMinutes);

  const record: QueueDelayRecord = {
    id: `SHIFT-${Date.now()}`,
    days: sign * absDays,
    hours: sign * absHours,
    minutes: sign * absMinutes,
    totalMinutes: signedTotalMinutes,
    humanLabelAr,
    reason: reasonText,
    initiatedBy: options.initiatedBy,
    appliedAt: new Date().toISOString(),
    affectedCount,
  };

  // بث التحديث فورياً بين شاشة الطبيب وشاشة السكرتير
  if (typeof window !== 'undefined') {
    try {
      window.dispatchEvent(
        new CustomEvent('logos:queue-delayed', {
          detail: { record, updatedAppointments },
        })
      );
      if ('BroadcastChannel' in window) {
        const channel = new BroadcastChannel('logos_clinic_queue_sync');
        channel.postMessage({
          type: 'QUEUE_DELAYED',
          record,
          updatedAppointments,
        });
        channel.close();
      }
    } catch {
      // تجاهل في حال عدم دعم BroadcastChannel
    }
  }

  return { updatedAppointments, record };
}

/**
 * تنسيق رقم الهاتف العراقي لرابط واتساب
 */
export function formatIraqiWhatsAppPhone(rawPhone?: string): string {
  if (!rawPhone) return '';
  const digits = rawPhone.replace(/\D/g, '');
  if (!digits) return '';
  if (digits.startsWith('964')) return digits;
  if (digits.startsWith('07')) return `964${digits.slice(1)}`;
  if (digits.startsWith('7')) return `964${digits}`;
  return digits;
}

/**
 * إنشاء رسالة واتساب جاهزة تتضمن اليوم والتاريخ والوقت المحدّث
 */
export function buildDelayWhatsAppMessage(params: {
  patientName: string;
  clinicName?: string;
  totalMinutes: number;
  humanLabelAr: string;
  newDateLabel?: string;
  newTime?: string;
  reason?: string;
}): string {
  const clinic = params.clinicName || 'العيادة';
  const actionText =
    params.totalMinutes >= 0
      ? `تأجيل موعدكم بمقدار ${params.humanLabelAr}`
      : `تقديم موعدكم بمقدار ${params.humanLabelAr}`;

  const lines = [
    `مرحباً ${params.patientName}،`,
    `نود إعلامكم من ${clinic} بأنه تم ${actionText}.`,
  ];

  if (params.newDateLabel && params.newTime) {
    lines.push(`الموعد المحدّث: ${params.newDateLabel} — الساعة ${params.newTime}`);
  } else if (params.newDateLabel) {
    lines.push(`التاريخ المحدّث للموعد: ${params.newDateLabel}`);
  } else if (params.newTime) {
    lines.push(`الوقت المحدّث المتوقع: ${params.newTime}`);
  }

  if (params.reason) {
    lines.push(`السبب: ${params.reason}`);
  }
  lines.push('شكراً لتفهمكم.');

  return lines.join('\n');
}
