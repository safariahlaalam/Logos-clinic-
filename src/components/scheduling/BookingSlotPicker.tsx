'use client';

// Date and time for a reception booking. With a clinic schedule it offers the
// next free slots and checks the choice before it is sent; the server checks
// again inside its transaction. Without a schedule it is a plain date + time.

import React, { useMemo } from 'react';
import { CalendarClock, Footprints } from 'lucide-react';
import {
  checkBooking,
  dayLoad,
  dayNumber,
  findFreeSlots,
  hasSchedule,
  localNowAbs,
  PAST_GRACE_MINUTES,
  type ClinicSchedule,
  type ScheduledItem,
} from '@/lib/scheduling/schedule';

export type BookingRejectCode = 'INVALID_TIME' | 'CLOSED' | 'OUTSIDE_SHIFT' | 'OFF_GRID' | 'SLOT_TAKEN' | 'SHIFT_FULL' | 'IN_PAST';

export function bookingRejectMessage(code: string | undefined, isAr: boolean): string {
  const m: Record<string, [string, string]> = {
    INVALID_TIME: ['التاريخ أو الوقت غير صحيح.', 'The date or time is not valid.'],
    CLOSED: ['العيادة مغلقة في هذا اليوم.', 'The clinic is closed on that day.'],
    OUTSIDE_SHIFT: ['هذا الوقت خارج أوقات الدوام.', 'That time is outside the clinic hours.'],
    OFF_GRID: ['اختر وقتاً يبدأ مع أحد المواعيد المتاحة.', 'Choose a time that starts on one of the slots.'],
    SLOT_TAKEN: ['هذا الموعد محجوز. اختر موعداً آخر.', 'That slot is already booked. Choose another.'],
    SHIFT_FULL: ['هذه الفترة ممتلئة.', 'That shift is full.'],
    IN_PAST: ['هذا الوقت مضى.', 'That time has already passed.'],
  };
  const pair = code ? m[code] : undefined;
  return pair ? pair[isAr ? 0 : 1] : isAr ? 'تعذر الحجز.' : 'The booking could not be made.';
}

export function localToday(now: Date = new Date()): string {
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
}

export function BookingSlotPicker({
  schedule,
  appointments,
  date,
  time,
  onChange,
  isAr,
}: {
  schedule?: ClinicSchedule;
  appointments: ScheduledItem[];
  date: string;
  time: string;
  onChange: (next: { date: string; time: string }) => void;
  isAr: boolean;
}) {
  const T = (ar: string, en: string) => (isAr ? ar : en);
  const today = localToday();
  const active = hasSchedule(schedule);

  const slots = useMemo(() => {
    if (!active) return [];
    const nowAbs = localNowAbs();
    const dayStart = (dayNumber(date) ?? 0) * 1440;
    return findFreeSlots(schedule, appointments, Math.max(nowAbs, dayStart), { limit: 6 });
  }, [active, schedule, appointments, date]);

  const load = useMemo(() => (active ? dayLoad(schedule, appointments, date) : []), [active, schedule, appointments, date]);

  const check = useMemo(() => {
    if (!active || !time) return null;
    return checkBooking(schedule, appointments, date, time, { nowAbs: localNowAbs() - PAST_GRACE_MINUTES });
  }, [active, schedule, appointments, date, time]);

  const dayLabel = (d: string) =>
    d === today
      ? T('اليوم', 'Today')
      : new Date(`${d}T00:00:00`).toLocaleDateString(isAr ? 'ar-IQ' : 'en-GB', { weekday: 'short', day: 'numeric', month: 'short' });

  return (
    <div className="space-y-2 rounded-xl border border-[var(--clinic-border)] bg-[var(--clinic-subtle)] p-2.5">
      <div className="grid grid-cols-2 gap-2">
        <label className="text-[10px] font-bold text-[var(--clinic-secondary)]">
          {T('تاريخ الموعد', 'Date')}
          <input
            type="date"
            value={date}
            min={today}
            onChange={(e) => onChange({ date: e.target.value || today, time: '' })}
            className="logos-input mt-0.5 w-full text-xs"
          />
        </label>
        <label className="text-[10px] font-bold text-[var(--clinic-secondary)]">
          {T('الوقت', 'Time')}
          <input
            type="time"
            value={time}
            step={300}
            onChange={(e) => onChange({ date, time: e.target.value })}
            className="logos-input mt-0.5 w-full text-xs"
          />
        </label>
      </div>

      {active && (
        <>
          {load.length > 0 ? (
            <div className="flex flex-wrap gap-1.5 text-[10px]">
              {load.map((l) => (
                <span key={l.occurrence.shiftId} className="rounded-full bg-[var(--clinic-card)] px-2 py-0.5 font-semibold text-[var(--clinic-secondary)]">
                  {l.occurrence.label || `${l.occurrence.start}–${l.occurrence.end}`}:{' '}
                  <span dir="ltr" className="font-bold text-[var(--clinic-ink)]">
                    {l.booked}/{l.capacity}
                  </span>
                </span>
              ))}
            </div>
          ) : (
            <p className="text-[10px] text-[var(--clinic-muted)]">{T('لا دوام في هذا اليوم.', 'No clinic hours on this day.')}</p>
          )}

          <div>
            <div className="mb-1 flex items-center gap-1 text-[10px] font-bold text-[var(--clinic-secondary)]">
              <CalendarClock className="h-3 w-3" /> {T('أقرب المواعيد المتاحة', 'Next free slots')}
            </div>
            {slots.length === 0 ? (
              <p className="text-[10px] text-[var(--clinic-muted)]">{T('لا توجد مواعيد متاحة خلال الشهرين القادمين.', 'No free slots in the next two months.')}</p>
            ) : (
              <div className="flex flex-wrap gap-1.5">
                {slots.map((s) => {
                  const selected = s.date === date && s.time === time;
                  return (
                    <button
                      key={`${s.date}-${s.time}`}
                      type="button"
                      aria-pressed={selected}
                      onClick={() => onChange({ date: s.date, time: s.time })}
                      className={`rounded-lg border px-2 py-1 text-[10px] font-bold transition ${
                        selected
                          ? 'border-[var(--clinic-accent)] bg-[var(--clinic-accent)] text-white'
                          : 'border-[var(--clinic-border)] bg-[var(--clinic-card)] text-[var(--clinic-ink)] hover:border-[var(--clinic-accent)]'
                      }`}
                    >
                      {s.date !== date ? `${dayLabel(s.date)} ` : ''}
                      <span dir="ltr">{s.time}</span>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        </>
      )}

      <div className="flex flex-wrap items-center justify-between gap-2 text-[10px]">
        <button
          type="button"
          onClick={() => onChange({ date: today, time: '' })}
          className={`inline-flex items-center gap-1 rounded-lg px-2 py-1 font-bold ${
            !time && date === today ? 'bg-[var(--clinic-accent-soft)] text-[var(--clinic-accent)]' : 'text-[var(--clinic-secondary)] hover:bg-[var(--clinic-card)]'
          }`}
        >
          <Footprints className="h-3 w-3" /> {T('حضور الآن (بدون موعد)', 'Walk-in now (no slot)')}
        </button>
        {check && !check.ok && <span className="font-bold text-[var(--alert-critical)]">{bookingRejectMessage(check.code, isAr)}</span>}
        {check?.ok && <span className="font-bold text-[var(--alert-success)]">{T('الموعد متاح', 'Slot available')}</span>}
      </div>
    </div>
  );
}
