'use client';

// Reception: what the clinic's own history says about the queue. Typical
// consultation length, no-show rates and a cautious overbooking suggestion per
// shift; each figure says how it was worked out, or that history is too thin.

import React, { useEffect, useMemo, useState } from 'react';
import { ChevronDown, Gauge } from 'lucide-react';
import { addDays, hasSchedule, localNowAbs, occurrenceAt, occurrencesStartingOn, type ClinicSchedule } from '@/lib/scheduling/schedule';
import {
  consultDurations,
  LEAD_BUCKETS,
  MIN_DURATION_SAMPLES,
  MIN_NOSHOW_HISTORY,
  noShowStats,
  overbookingFor,
  typicalMinutes,
  waitEstimates,
  type DurationSource,
  type InsightItem,
  type LeadBucket,
} from '@/lib/scheduling/queue-insights';

const VISIT_KINDS: Array<[string, string, string]> = [
  ['consultation', 'كشف', 'Consultation'],
  ['follow_up', 'مراجعة', 'Follow-up'],
  ['procedure', 'إجراء', 'Procedure'],
  ['lab_radiology_only', 'تحاليل أو أشعة فقط', 'Lab or imaging only'],
];
const LEAD_LABELS: Record<LeadBucket, [string, string]> = {
  same_day: ['حُجز في نفس اليوم', 'Booked the same day'],
  d1_3: ['قبل 1–3 أيام', '1–3 days ahead'],
  d4_14: ['قبل 4–14 يوماً', '4–14 days ahead'],
  d15_plus: ['قبل أكثر من أسبوعين', 'More than 2 weeks ahead'],
};

export function sourceText(source: DurationSource, isAr: boolean): string {
  const m: Record<DurationSource, [string, string]> = {
    visit_type: ['حسب المدة المعتادة لهذا النوع من الزيارات', 'from the usual length of this visit type'],
    all_visits: ['حسب المدة المعتادة لكل الزيارات', 'from the usual length of all visits'],
    slot_length: ['حسب طول الموعد في الجدول (لا يوجد سجل كافٍ بعد)', 'from the slot length (not enough history yet)'],
    default: ['تقدير افتراضي 15 دقيقة (لا يوجد سجل كافٍ بعد)', 'a default of 15 minutes (not enough history yet)'],
  };
  return m[source][isAr ? 0 : 1];
}

const pct = (r: number) => `${Math.round(r * 100)}%`;

/** Statistics shared by the panel and the queue rows; wait estimates refresh every minute. */
export function useQueueInsights(appointments: InsightItem[], schedule: ClinicSchedule | undefined, today: string) {
  const [tick, setTick] = useState(0);
  useEffect(() => {
    const t = setInterval(() => setTick((n) => n + 1), 60_000);
    return () => clearInterval(t);
  }, []);
  const durations = useMemo(() => consultDurations(appointments), [appointments]);
  const noShow = useMemo(() => noShowStats(appointments, today), [appointments, today]);
  const waits = useMemo(() => {
    void tick;
    const now = localNowAbs();
    const slot = hasSchedule(schedule)
      ? (occurrenceAt(schedule, now) ?? occurrencesStartingOn(schedule, today)[0])?.slotMinutes
      : undefined;
    const day = appointments.filter((a) => (a.shiftDate ?? a.appointmentDate) === today || a.appointmentDate === today);
    return waitEstimates(day, now, durations, slot);
  }, [appointments, schedule, today, durations, tick]);
  return { durations, noShow, waits };
}

export function QueueInsightsPanel({
  isAr,
  today,
  schedule,
  appointments,
  insights,
}: {
  isAr: boolean;
  today: string;
  schedule?: ClinicSchedule;
  appointments: InsightItem[];
  insights: ReturnType<typeof useQueueInsights>;
}) {
  const T = (ar: string, en: string) => (isAr ? ar : en);
  const [open, setOpen] = useState(false);
  const { durations, noShow } = insights;
  const typical = typicalMinutes(durations, 'consultation');

  const week = useMemo(() => {
    if (!open || !hasSchedule(schedule)) return [];
    return Array.from({ length: 7 }, (_, i) => addDays(today, i))
      .map((date) => ({ date, shifts: overbookingFor(schedule, appointments, date, noShow) }))
      .filter((d) => d.shifts.length > 0);
  }, [open, schedule, appointments, today, noShow]);

  const th = 'px-3 py-2 text-start font-bold';
  const td = 'px-3 py-1.5';

  return (
    <section className="logos-card p-0" aria-labelledby="queue-insights-title">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        className="flex w-full flex-wrap items-center justify-between gap-3 px-4 py-3 text-start"
      >
        <span id="queue-insights-title" className="inline-flex items-center gap-2 text-sm font-black text-[var(--clinic-ink)]">
          <Gauge className="h-4 w-4 text-[var(--clinic-accent)]" />
          {T('مؤشرات الطابور', 'Queue insights')}
        </span>
        <span className="flex flex-wrap items-center gap-2 text-[11px] font-bold text-[var(--clinic-secondary)]">
          <span className="rounded-lg bg-[var(--clinic-subtle)] px-2 py-1">
            {typical.source === 'visit_type' || typical.source === 'all_visits'
              ? T(`المعاينة المعتادة: ${typical.minutes} د`, `Usual visit: ${typical.minutes} min`)
              : T(`مدة المعاينة: تحتاج ${MIN_DURATION_SAMPLES} معاينات مسجلة (${durations.all.samples})`, `Visit length: needs ${MIN_DURATION_SAMPLES} recorded visits (${durations.all.samples})`)}
          </span>
          <span className="rounded-lg bg-[var(--clinic-subtle)] px-2 py-1">
            {noShow.overall.rate !== null
              ? T(`نسبة الغياب: ${pct(noShow.overall.rate)}`, `No-show rate: ${pct(noShow.overall.rate)}`)
              : T(`نسبة الغياب: تحتاج ${MIN_NOSHOW_HISTORY} حجزاً منتهياً (${noShow.overall.settled})`, `No-shows: needs ${MIN_NOSHOW_HISTORY} settled bookings (${noShow.overall.settled})`)}
          </span>
          <ChevronDown className={`h-4 w-4 transition ${open ? 'rotate-180' : ''}`} aria-hidden />
        </span>
      </button>

      {open && (
        <div className="grid gap-4 border-t border-[var(--clinic-border)] p-4 lg:grid-cols-2">
          {/* Consultation length */}
          <div>
            <h3 className="text-xs font-black text-[var(--clinic-ink)]">{T('مدة المعاينة المعتادة', 'Usual consultation length')}</h3>
            <p className="mt-1 text-[11px] text-[var(--clinic-secondary)]">
              {T(
                'من وقت "إدخال للمعاينة" إلى "إنهاء المعاينة" لآخر 200 زيارة من كل نوع. الوسيط هو المدة المعتادة؛ 8 من كل 10 زيارات تنتهي قبل الرقم الثاني.',
                'From "Start" to "Finish Visit" over the last 200 visits of each type. The median is the usual length; 8 in 10 visits finish within the second figure.'
              )}
            </p>
            <table className="mt-2 w-full text-xs">
              <thead className="text-[var(--clinic-secondary)]">
                <tr>
                  <th scope="col" className={th}>{T('نوع الزيارة', 'Visit type')}</th>
                  <th scope="col" className={th}>{T('المعتاد', 'Usual')}</th>
                  <th scope="col" className={th}>{T('8 من 10 خلال', '8 in 10 within')}</th>
                </tr>
              </thead>
              <tbody>
                {VISIT_KINDS.map(([k, ar, en]) => {
                  const s = durations.byKind[k];
                  return (
                    <tr key={k} className="border-t border-[var(--clinic-border)]">
                      <th scope="row" className={`${td} text-start font-bold text-[var(--clinic-ink)]`}>{isAr ? ar : en}</th>
                      {s?.medianMinutes ? (
                        <>
                          <td className={td}>{T(`${s.medianMinutes} د`, `${s.medianMinutes} min`)}</td>
                          <td className={td}>{T(`${s.p80Minutes} د`, `${s.p80Minutes} min`)}</td>
                        </>
                      ) : (
                        <td colSpan={2} className={`${td} text-[var(--clinic-muted)]`}>
                          {T(`سجل غير كافٍ (${s?.samples ?? 0} من ${MIN_DURATION_SAMPLES})`, `Not enough history (${s?.samples ?? 0} of ${MIN_DURATION_SAMPLES})`)}
                        </td>
                      )}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {/* No-shows */}
          <div>
            <h3 className="text-xs font-black text-[var(--clinic-ink)]">{T('الغياب عن المواعيد المحجوزة', 'Missed booked appointments')}</h3>
            <p className="mt-1 text-[11px] text-[var(--clinic-secondary)]">
              {T(
                'تُحسب المواعيد المحجوزة مسبقاً فقط (لا المراجعين بدون موعد)، بعد انتهاء يومها. يظهر الرقم عند توفر سجل كافٍ.',
                'Only booked slots count (not walk-ins), once their day is over. A figure appears once there is enough history.'
              )}
            </p>
            <table className="mt-2 w-full text-xs">
              <tbody>
                <tr className="border-t border-[var(--clinic-border)]">
                  <th scope="row" className={`${td} text-start font-bold text-[var(--clinic-ink)]`}>{T('كل المواعيد', 'All bookings')}</th>
                  <td className={td}>{noShow.overall.rate !== null ? pct(noShow.overall.rate) : '—'}</td>
                  <td className={`${td} text-[var(--clinic-muted)]`}>{T(`${noShow.overall.noShows} من ${noShow.overall.settled}`, `${noShow.overall.noShows} of ${noShow.overall.settled}`)}</td>
                </tr>
                {LEAD_BUCKETS.map((b) => {
                  const s = noShow.byLead[b];
                  return (
                    <tr key={b} className="border-t border-[var(--clinic-border)]">
                      <th scope="row" className={`${td} text-start font-bold text-[var(--clinic-ink)]`}>{LEAD_LABELS[b][isAr ? 0 : 1]}</th>
                      <td className={td}>{s.rate !== null ? pct(s.rate) : '—'}</td>
                      <td className={`${td} text-[var(--clinic-muted)]`}>{T(`${s.noShows} من ${s.settled}`, `${s.noShows} of ${s.settled}`)}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
            {noShow.unmarked > 0 && (
              <p className="mt-2 rounded-lg bg-[var(--alert-warning-soft)] px-3 py-2 text-[11px] font-bold text-[var(--alert-warning)]">
                {T(
                  `${noShow.unmarked} موعد من أيام سابقة لم يُسجَّل حضوره ولا غيابه، فاحتُسب غياباً. سجّل "لم يحضر" أو انقله من القائمة.`,
                  `${noShow.unmarked} booking(s) from earlier days were never checked in or marked, so they count as missed. Mark "No-show" or move them from the list.`
                )}
              </p>
            )}
          </div>

          {/* Overbooking */}
          <div className="lg:col-span-2">
            <h3 className="text-xs font-black text-[var(--clinic-ink)]">{T('اقتراح حجز إضافي للأيام السبعة القادمة', 'Extra bookings, next 7 days')}</h3>
            <p className="mt-1 text-[11px] text-[var(--clinic-secondary)]">
              {T(
                'لكل فترة: عدد الغائبين المتوقع من المواعيد المفتوحة (حسب سجل المريض نفسه إن وُجد، وإلا حسب مدة الحجز المسبق، وإلا نسبة العيادة). الاقتراح مقرّب للأسفل ولا يتجاوز عُشر سعة الفترة. هو اقتراح فقط؛ قواعد الحجز لا تتغير.',
                "Per shift: expected no-shows among open bookings (the patient's own history if any, else how far ahead it was booked, else the clinic rate). Rounded down and at most a tenth of the shift. A suggestion only; booking rules do not change."
              )}
            </p>
            {!hasSchedule(schedule) ? (
              <p className="mt-2 text-[11px] text-[var(--clinic-muted)]">{T('حدّد أوقات الدوام في الإعدادات أولاً.', 'Set the clinic hours in Settings first.')}</p>
            ) : week.length === 0 ? (
              <p className="mt-2 text-[11px] text-[var(--clinic-muted)]">{T('لا يوجد دوام في الأيام السبعة القادمة.', 'No shifts in the next 7 days.')}</p>
            ) : (
              <table className="mt-2 w-full text-xs">
                <thead className="text-[var(--clinic-secondary)]">
                  <tr>
                    <th scope="col" className={th}>{T('الفترة', 'Shift')}</th>
                    <th scope="col" className={th}>{T('محجوز', 'Booked')}</th>
                    <th scope="col" className={th}>{T('غياب متوقع', 'Expected no-shows')}</th>
                    <th scope="col" className={th}>{T('حجز إضافي مقترح', 'Suggested extra')}</th>
                  </tr>
                </thead>
                <tbody>
                  {week.flatMap(({ date, shifts }) =>
                    shifts.map((s) => (
                      <tr key={`${date}-${s.shiftId}`} className="border-t border-[var(--clinic-border)]">
                        <th scope="row" className={`${td} text-start font-bold text-[var(--clinic-ink)]`}>
                          <span dir="ltr">{date}</span> {s.label ? `${s.label} ` : ''}
                          <span dir="ltr">{s.start}–{s.end}</span>
                        </th>
                        <td className={td}>{s.booked} / {s.capacity}</td>
                        <td className={td}>{s.expectedNoShows ?? '—'}</td>
                        <td className={`${td} font-bold`}>
                          {s.suggestedExtra === null
                            ? <span className="font-normal text-[var(--clinic-muted)]">{T('سجل غير كافٍ', 'Not enough history')}</span>
                            : s.booked < s.capacity
                              ? <span className="font-normal text-[var(--clinic-muted)]">{T('ما زالت فيها أماكن', 'Still has room')}</span>
                              : s.suggestedExtra}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            )}
          </div>
        </div>
      )}
    </section>
  );
}
