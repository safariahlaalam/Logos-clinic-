'use client';

import React, { useMemo, useState } from 'react';
import {
  CalendarClock,
  CheckCircle2,
  MessageCircle,
  SlidersHorizontal,
  X,
  ArrowUpDown,
  AlertCircle,
  Calendar,
} from 'lucide-react';
import {
  DelayInitiator,
  QueueAppointmentItem,
  QueueDelayRecord,
  applyCustomShiftToQueue,
  buildDelayWhatsAppMessage,
  formatIraqiWhatsAppPhone,
  formatShiftDurationAr,
  getLocalTodayISO,
  shiftDateAndTime,
} from '@/lib/queueDelay';
import { UiLanguage } from '@/types/logos';

interface QueueDelayControlProps<T extends QueueAppointmentItem> {
  appointments: T[];
  onApplyAppointments: (updated: T[], record: QueueDelayRecord) => void;
  initiatedBy: DelayInitiator; // 'doctor' | 'secretary'
  clinicName?: string;
  language?: UiLanguage;
}

const QUICK_PRESETS: Array<{
  labelAr: string;
  days: number;
  hours: number;
  minutes: number;
}> = [
  { labelAr: '15 دقيقة', days: 0, hours: 0, minutes: 15 },
  { labelAr: '30 دقيقة', days: 0, hours: 0, minutes: 30 },
  { labelAr: 'ساعة واحدة', days: 0, hours: 1, minutes: 0 },
  { labelAr: 'يوم واحد', days: 1, hours: 0, minutes: 0 },
  { labelAr: 'يومان', days: 2, hours: 0, minutes: 0 },
  { labelAr: '3 أيام', days: 3, hours: 0, minutes: 0 },
  { labelAr: 'أسبوع (7 أيام)', days: 7, hours: 0, minutes: 0 },
];

const QUICK_REASONS_AR = [
  'سفر أو مؤتمر طبي للطبيب',
  'حالة طارئة في العيادة',
  'تغيير جدول الدوام',
  'إجراء طبي مطوّل لمراجع حالي',
];

export function QueueDelayControl<T extends QueueAppointmentItem>({
  appointments,
  onApplyAppointments,
  initiatedBy,
  clinicName,
  language = 'ar',
}: QueueDelayControlProps<T>) {
  const isArabic = language === 'ar';
  const [open, setOpen] = useState(false);
  const [direction, setDirection] = useState<'delay' | 'advance'>('delay');

  // حقول اختيارية للأيام والساعات والدقائق
  const [daysInput, setDaysInput] = useState<string>('0');
  const [hoursInput, setHoursInput] = useState<string>('0');
  const [minutesInput, setMinutesInput] = useState<string>('20');

  const [targetDateFilter, setTargetDateFilter] = useState<string>('all');
  const [reason, setReason] = useState<string>('');
  const [lastRecord, setLastRecord] = useState<QueueDelayRecord | null>(null);

  const parsedDays = useMemo(() => {
    const v = parseInt(daysInput, 10);
    return Number.isNaN(v) || v < 0 ? 0 : Math.min(v, 365);
  }, [daysInput]);

  const parsedHours = useMemo(() => {
    const v = parseInt(hoursInput, 10);
    return Number.isNaN(v) || v < 0 ? 0 : Math.min(v, 23);
  }, [hoursInput]);

  const parsedMinutes = useMemo(() => {
    const v = parseInt(minutesInput, 10);
    return Number.isNaN(v) || v < 0 ? 0 : Math.min(v, 59);
  }, [minutesInput]);

  const totalMagnitudeMinutes =
    parsedDays * 1440 + parsedHours * 60 + parsedMinutes;

  // استخراج التواريخ المتاحة في القائمة إن وجدت أكثر من يوم
  const availableDates = useMemo(() => {
    const set = new Set<string>();
    appointments.forEach((a) => {
      const d = (a.appointmentDate || a.date || '').trim();
      if (d) set.add(d);
    });
    return Array.from(set).sort();
  }, [appointments]);

  // المواعيد المنتظرة التي ستتأثر بالتعديل
  const eligiblePatients = useMemo(() => {
    return appointments.filter((a) => {
      const st = (a.status || 'waiting').toLowerCase();
      const isWaiting =
        st === 'waiting' ||
        st === 'checked_in' ||
        st === 'confirmed' ||
        st === 'pending' ||
        st === 'scheduled';
      if (!isWaiting) return false;

      if (targetDateFilter !== 'all') {
        const d =
          (a.appointmentDate || a.date || '').trim() || getLocalTodayISO();
        return d === targetDateFilter;
      }
      return true;
    });
  }, [appointments, targetDateFilter]);

  // معاينة حية لأول موعد منتظر ليرى الطبيب/السكرتير التاريخ والوقت الجديدين قبل التأكيد
  const livePreview = useMemo(() => {
    if (eligiblePatients.length === 0 || totalMagnitudeMinutes <= 0) {
      return null;
    }
    const sample = eligiblePatients[0];
    const baseDate =
      (sample.appointmentDate || sample.date || '').trim() || getLocalTodayISO();
    const baseTime = sample.estimatedTime || sample.scheduledTime;
    const signedDelta =
      direction === 'delay' ? totalMagnitudeMinutes : -totalMagnitudeMinutes;

    const before = shiftDateAndTime({
      dateStr: baseDate,
      timeStr: baseTime,
      deltaMinutes: 0,
    });
    const after = shiftDateAndTime({
      dateStr: baseDate,
      timeStr: baseTime,
      deltaMinutes: signedDelta,
    });

    return {
      patientName: sample.patientName,
      beforeText: before.fullFormattedAr,
      afterText: after.fullFormattedAr,
    };
  }, [eligiblePatients, totalMagnitudeMinutes, direction]);

  const applyPreset = (d: number, h: number, m: number) => {
    setDaysInput(String(d));
    setHoursInput(String(h));
    setMinutesInput(String(m));
  };

  const handleConfirmShift = (e: React.FormEvent) => {
    e.preventDefault();
    if (totalMagnitudeMinutes <= 0) return;

    const { updatedAppointments, record } = applyCustomShiftToQueue(
      appointments,
      {
        days: parsedDays,
        hours: parsedHours,
        minutes: parsedMinutes,
        direction,
        reason,
        initiatedBy,
        targetDateFilter,
      }
    );

    onApplyAppointments(updatedAppointments, record);
    setLastRecord(record);
  };

  return (
    <>
      {/* زر الفتح في شريط الطابور للطبيب أو السكرتير */}
      <button
        type="button"
        onClick={() => {
          setLastRecord(null);
          setOpen(true);
        }}
        className="inline-flex items-center gap-2 rounded-xl border border-amber-500/40 bg-amber-500/10 px-3.5 py-2 text-xs font-extrabold text-amber-700 transition hover:bg-amber-500/20 dark:text-amber-300"
      >
        <CalendarClock className="h-4 w-4 text-amber-500" />
        <span>
          {isArabic
            ? 'تأجيل / تعديل المواعيد (دقائق أو أيام)'
            : 'Shift / Delay Appointments (Mins or Days)'}
        </span>
        {eligiblePatients.length > 0 && (
          <span className="rounded-full bg-amber-500/20 px-2 py-0.5 font-mono text-[11px]">
            {eligiblePatients.length}
          </span>
        )}
      </button>

      {/* نافذة التحكم المرنة */}
      {open && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs">
          <div
            dir={isArabic ? 'rtl' : 'ltr'}
            className="w-full max-w-xl overflow-hidden rounded-3xl border border-clinic-border bg-clinic-card shadow-2xl"
          >
            {/* الرأس */}
            <div className="flex items-center justify-between border-b border-clinic-border bg-clinic-subtle/60 px-5 py-4">
              <div className="flex items-center gap-2.5">
                <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-amber-500/15 text-amber-600 dark:text-amber-400">
                  <SlidersHorizontal className="h-4 w-4" />
                </div>
                <div>
                  <h3 className="text-sm font-extrabold text-clinic-ink">
                    {isArabic
                      ? 'تعديل مواعيد العيادة (أيام / ساعات / دقائق)'
                      : 'Reschedule Clinic Queue (Days / Hours / Minutes)'}
                  </h3>
                  <p className="text-[11px] text-clinic-secondary">
                    {initiatedBy === 'doctor'
                      ? 'بواسطة: الطبيب • يتزامن فوراً مع شاشة السكرتير'
                      : 'بواسطة: السكرتير • يتزامن فوراً مع شاشة الطبيب'}
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={() => setOpen(false)}
                className="rounded-xl p-1.5 text-clinic-secondary hover:bg-clinic-subtle hover:text-clinic-ink"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="max-h-[84vh] overflow-y-auto p-5">
              {lastRecord ? (
                <div className="space-y-4">
                  <div className="flex items-start gap-3 rounded-2xl border border-emerald-500/35 bg-emerald-500/10 p-4">
                    <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-emerald-500" />
                    <div className="text-xs">
                      <div className="font-extrabold text-clinic-ink">
                        {lastRecord.totalMinutes >= 0
                          ? `تم تأجيل المواعيد بمقدار ${lastRecord.humanLabelAr}`
                          : `تم تقديم المواعيد بمقدار ${lastRecord.humanLabelAr}`}
                      </div>
                      <p className="mt-1 text-clinic-secondary">
                        عدد المراجعين المحدّثة مواعيدهم:{' '}
                        <strong>{lastRecord.affectedCount}</strong> مراجع.
                      </p>
                    </div>
                  </div>

                  {/* إشعار المراجعين عبر واتساب بالتاريخ واليوم الجديدين */}
                  {eligiblePatients.length > 0 && (
                    <div className="space-y-2">
                      <div className="text-xs font-extrabold text-clinic-ink">
                        إبلاغ المراجعين بالمواعيد الجديدة عبر واتساب:
                      </div>
                      <div className="max-h-56 space-y-1.5 overflow-y-auto rounded-2xl border border-clinic-border bg-clinic-subtle/40 p-2.5">
                        {eligiblePatients.map((patient) => {
                          const waPhone = formatIraqiWhatsAppPhone(
                            patient.phone
                          );
                          const updatedTime =
                            patient.estimatedTime || patient.scheduledTime;
                          const msg = buildDelayWhatsAppMessage({
                            patientName: patient.patientName,
                            clinicName,
                            totalMinutes: lastRecord.totalMinutes,
                            humanLabelAr: lastRecord.humanLabelAr,
                            newDateLabel: patient.updatedDateLabel,
                            newTime: updatedTime,
                            reason: lastRecord.reason,
                          });

                          return (
                            <div
                              key={patient.id}
                              className="flex items-center justify-between gap-2 rounded-xl border border-clinic-border bg-clinic-card px-3 py-2 text-xs"
                            >
                              <div className="min-w-0">
                                <div className="truncate font-bold text-clinic-ink">
                                  {patient.patientName}
                                </div>
                                <div className="text-[11px] text-clinic-secondary">
                                  {patient.updatedDateLabel && (
                                    <span className="font-semibold text-teal-600 dark:text-teal-400">
                                      {patient.updatedDateLabel}
                                    </span>
                                  )}
                                  {updatedTime && (
                                    <span className="font-mono">
                                      {' '}
                                      • {updatedTime}
                                    </span>
                                  )}
                                </div>
                              </div>

                              {waPhone ? (
                                <a
                                  href={`https://wa.me/${waPhone}?text=${encodeURIComponent(
                                    msg
                                  )}`}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-emerald-600 px-2.5 py-1.5 text-[11px] font-bold text-white hover:bg-emerald-500"
                                >
                                  <MessageCircle className="h-3.5 w-3.5" />
                                  <span>إرسال واتساب</span>
                                </a>
                              ) : (
                                <span className="text-[11px] text-clinic-muted">
                                  بدون رقم هاتف
                                </span>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  <div className="flex justify-end gap-2 pt-2">
                    <button
                      type="button"
                      onClick={() => setLastRecord(null)}
                      className="rounded-xl border border-clinic-border px-4 py-2 text-xs font-bold text-clinic-secondary hover:text-clinic-ink"
                    >
                      تعديل آخر
                    </button>
                    <button
                      type="button"
                      onClick={() => setOpen(false)}
                      className="rounded-xl bg-teal-600 px-5 py-2 text-xs font-extrabold text-white hover:bg-teal-500"
                    >
                      إغلاق
                    </button>
                  </div>
                </div>
              ) : (
                <form onSubmit={handleConfirmShift} className="space-y-4">
                  {/* اختيار الاتجاه: تأجيل أو تقديم */}
                  <div className="grid grid-cols-2 gap-2 rounded-2xl border border-clinic-border bg-clinic-subtle p-1">
                    <button
                      type="button"
                      onClick={() => setDirection('delay')}
                      className={`flex items-center justify-center gap-1.5 rounded-xl py-2 text-xs font-extrabold transition ${
                        direction === 'delay'
                          ? 'bg-amber-500 text-slate-950 shadow-xs'
                          : 'text-clinic-secondary hover:text-clinic-ink'
                      }`}
                    >
                      <CalendarClock className="h-3.5 w-3.5" />
                      <span>تأجيل المواعيد (+)</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setDirection('advance')}
                      className={`flex items-center justify-center gap-1.5 rounded-xl py-2 text-xs font-extrabold transition ${
                        direction === 'advance'
                          ? 'bg-teal-600 text-white shadow-xs'
                          : 'text-clinic-secondary hover:text-clinic-ink'
                      }`}
                    >
                      <ArrowUpDown className="h-3.5 w-3.5" />
                      <span>تقديم المواعيد (-)</span>
                    </button>
                  </div>

                  {/* اختصارات سريعة تشمل الدقائق والساعات والأيام */}
                  <div>
                    <label className="mb-1.5 block text-xs font-extrabold text-clinic-ink">
                      اختصارات سريعة:
                    </label>
                    <div className="flex flex-wrap gap-1.5">
                      {QUICK_PRESETS.map((preset) => {
                        const isSelected =
                          parsedDays === preset.days &&
                          parsedHours === preset.hours &&
                          parsedMinutes === preset.minutes;
                        return (
                          <button
                            key={preset.labelAr}
                            type="button"
                            onClick={() =>
                              applyPreset(
                                preset.days,
                                preset.hours,
                                preset.minutes
                              )
                            }
                            className={`rounded-xl border px-3 py-1.5 text-xs font-bold transition ${
                              isSelected
                                ? 'border-teal-600 bg-teal-600 text-white'
                                : 'border-clinic-border bg-clinic-subtle text-clinic-ink hover:border-teal-600/50'
                            }`}
                          >
                            {preset.labelAr}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* إدخال مخصص: أيام + ساعات + دقائق */}
                  <div>
                    <label className="mb-1.5 block text-xs font-extrabold text-clinic-ink">
                      أو أدخل المدة يدوياً (أيام / ساعات / دقائق):
                    </label>
                    <div className="grid grid-cols-3 gap-2.5">
                      <div className="rounded-2xl border border-clinic-border bg-clinic-subtle/50 p-2.5">
                        <label className="mb-1 block text-center text-[11px] font-bold text-clinic-secondary">
                          أيام (Days)
                        </label>
                        <input
                          type="number"
                          min={0}
                          max={365}
                          value={daysInput}
                          onChange={(e) => setDaysInput(e.target.value)}
                          className="logos-input w-full text-center font-mono text-base font-extrabold"
                        />
                      </div>

                      <div className="rounded-2xl border border-clinic-border bg-clinic-subtle/50 p-2.5">
                        <label className="mb-1 block text-center text-[11px] font-bold text-clinic-secondary">
                          ساعات (Hours)
                        </label>
                        <input
                          type="number"
                          min={0}
                          max={23}
                          value={hoursInput}
                          onChange={(e) => setHoursInput(e.target.value)}
                          className="logos-input w-full text-center font-mono text-base font-extrabold"
                        />
                      </div>

                      <div className="rounded-2xl border border-clinic-border bg-clinic-subtle/50 p-2.5">
                        <label className="mb-1 block text-center text-[11px] font-bold text-clinic-secondary">
                          دقائق (Mins)
                        </label>
                        <input
                          type="number"
                          min={0}
                          max={59}
                          value={minutesInput}
                          onChange={(e) => setMinutesInput(e.target.value)}
                          className="logos-input w-full text-center font-mono text-base font-extrabold"
                        />
                      </div>
                    </div>
                  </div>

                  {/* تصفية حسب يوم محدد إذا كان هناك أكثر من تاريخ */}
                  {availableDates.length > 1 && (
                    <div>
                      <label className="mb-1 flex items-center gap-1.5 text-xs font-bold text-clinic-ink">
                        <Calendar className="h-3.5 w-3.5 text-teal-600" />
                        <span>نطاق التطبيق:</span>
                      </label>
                      <select
                        value={targetDateFilter}
                        onChange={(e) => setTargetDateFilter(e.target.value)}
                        className="logos-input w-full text-xs font-bold"
                      >
                        <option value="all">
                          جميع المواعيد المنتظرة في القائمة
                        </option>
                        {availableDates.map((d) => (
                          <option key={d} value={d}>
                            مواعيد تاريخ {d} فقط
                          </option>
                        ))}
                      </select>
                    </div>
                  )}

                  {/* سبب التعديل (اختياري) */}
                  <div>
                    <label className="mb-1.5 block text-xs font-bold text-clinic-ink">
                      سبب التعديل (اختياري — يظهر في إشعار المراجع):
                    </label>
                    <div className="mb-2 flex flex-wrap gap-1.5">
                      {QUICK_REASONS_AR.map((r) => (
                        <button
                          key={r}
                          type="button"
                          onClick={() => setReason(r)}
                          className="rounded-lg border border-clinic-border bg-clinic-subtle/70 px-2.5 py-1 text-[11px] font-semibold text-clinic-secondary hover:border-teal-600/40 hover:text-clinic-ink"
                        >
                          {r}
                        </button>
                      ))}
                    </div>
                    <input
                      type="text"
                      value={reason}
                      onChange={(e) => setReason(e.target.value)}
                      placeholder="اكتب سبباً مخصصاً أو اتركه فارغاً..."
                      className="logos-input w-full text-xs"
                    />
                  </div>

                  {/* معاينة حية للتاريخ والوقت الجديد قبل التأكيد */}
                  {livePreview && (
                    <div className="rounded-2xl border border-teal-600/30 bg-teal-600/10 p-3 text-xs">
                      <div className="font-extrabold text-teal-800 dark:text-teal-300">
                        معاينة التغيير (مثال: {livePreview.patientName}):
                      </div>
                      <div className="mt-1 flex flex-wrap items-center gap-2 text-[11px]">
                        <span className="text-clinic-secondary line-through">
                          {livePreview.beforeText}
                        </span>
                        <span className="font-bold text-clinic-ink">←</span>
                        <span className="font-extrabold text-teal-700 dark:text-teal-300">
                          {livePreview.afterText}
                        </span>
                      </div>
                    </div>
                  )}

                  {/* ملخص التأكيد */}
                  <div className="flex items-center gap-2 rounded-xl border border-clinic-border bg-clinic-subtle/60 px-3.5 py-2.5 text-xs text-clinic-secondary">
                    <AlertCircle className="h-4 w-4 shrink-0 text-amber-500" />
                    <span>
                      سيتم{' '}
                      <strong className="text-clinic-ink">
                        {direction === 'delay' ? 'تأجيل' : 'تقديم'}
                      </strong>{' '}
                      مواعيد{' '}
                      <strong className="text-clinic-ink">
                        {eligiblePatients.length}
                      </strong>{' '}
                      مراجع بمقدار{' '}
                      <strong className="text-clinic-ink">
                        {formatShiftDurationAr(
                          parsedDays,
                          parsedHours,
                          parsedMinutes
                        )}
                      </strong>
                      .
                    </span>
                  </div>

                  <div className="flex items-center justify-end gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => setOpen(false)}
                      className="rounded-xl border border-clinic-border px-4 py-2.5 text-xs font-bold text-clinic-secondary hover:text-clinic-ink"
                    >
                      إلغاء
                    </button>
                    <button
                      type="submit"
                      disabled={
                        totalMagnitudeMinutes <= 0 ||
                        eligiblePatients.length === 0
                      }
                      className="rounded-xl bg-teal-600 px-5 py-2.5 text-xs font-extrabold text-white shadow-md transition hover:bg-teal-500 disabled:opacity-50"
                    >
                      تأكيد وتحديث جميع المواعيد
                    </button>
                  </div>
                </form>
              )}
            </div>
          </div>
        </div>
      )}
    </>
  );
}

export default QueueDelayControl;
