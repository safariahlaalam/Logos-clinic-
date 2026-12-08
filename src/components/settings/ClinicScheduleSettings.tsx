'use client';

// Clinic hours editor: weekly shifts (several per day, a shift may end after
// midnight), closures and one-off extra shifts. The server validates and
// rejects overlaps with a readable message; existing bookings are never moved.

import React, { useEffect, useState } from 'react';
import { CalendarOff, CalendarPlus, Clock, Loader2, Moon, Plus, Save, Trash2 } from 'lucide-react';
import { timeToMinutes, type ClinicSchedule, type ScheduleClosure, type ScheduleExtraShift, type ScheduleShift, type Weekday } from '@/lib/scheduling/schedule';
import { StatusPill } from '@/components/ui/primitives';

type Draft<T> = Omit<T, 'slotMinutes' | 'capacity'> & { slotMinutes: string; capacity: string };

const newId = (p: string) => `${p}-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
// Iraqi week: Saturday first.
const WEEK_ORDER: Weekday[] = [6, 0, 1, 2, 3, 4, 5];
const DAY_NAMES: Record<Weekday, [string, string]> = {
  0: ['الأحد', 'Sunday'],
  1: ['الاثنين', 'Monday'],
  2: ['الثلاثاء', 'Tuesday'],
  3: ['الأربعاء', 'Wednesday'],
  4: ['الخميس', 'Thursday'],
  5: ['الجمعة', 'Friday'],
  6: ['السبت', 'Saturday'],
};

const toDraft = <T extends { slotMinutes: number; capacity?: number }>(s: T) =>
  ({ ...s, slotMinutes: String(s.slotMinutes), capacity: s.capacity === undefined ? '' : String(s.capacity) }) as unknown as Draft<T>;

const fromDraft = <T,>(d: Draft<T>) => ({
  ...d,
  slotMinutes: Number(d.slotMinutes),
  ...(d.capacity.trim() === '' ? { capacity: undefined } : { capacity: Number(d.capacity) }),
});

const overnight = (start: string, end: string) => {
  const s = timeToMinutes(start);
  const e = timeToMinutes(end);
  return s !== null && e !== null && e <= s && e !== s;
};

export function ClinicScheduleSettings({
  schedule,
  isAr,
  canEdit,
  onSave,
}: {
  schedule?: ClinicSchedule;
  isAr: boolean;
  canEdit: boolean;
  onSave: (s: unknown) => Promise<{ ok: boolean; error?: string; result?: { orphanedIds: string[] } }>;
}) {
  const T = (ar: string, en: string) => (isAr ? ar : en);
  const [weekly, setWeekly] = useState<Draft<ScheduleShift>[]>([]);
  const [extra, setExtra] = useState<Draft<ScheduleExtraShift>[]>([]);
  const [closures, setClosures] = useState<ScheduleClosure[]>([]);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [dirty, setDirty] = useState(false);

  // Load from the server copy unless the user is in the middle of editing.
  useEffect(() => {
    if (dirty) return;
    setWeekly((schedule?.weekly ?? []).map(toDraft));
    setExtra((schedule?.extraShifts ?? []).map(toDraft));
    setClosures(schedule?.closures ?? []);
  }, [schedule, dirty]);

  const touch = () => {
    setDirty(true);
    setMsg(null);
  };

  const save = async () => {
    setBusy(true);
    setMsg(null);
    const res = await onSave({
      weekly: weekly.map(fromDraft),
      extraShifts: extra.map(fromDraft),
      closures: closures.map((c) => ({ ...c, to: c.to || c.from })),
    });
    setBusy(false);
    if (!res.ok) {
      setMsg({ ok: false, text: res.error || T('تعذر الحفظ.', 'Could not save.') });
      return;
    }
    setDirty(false);
    const orphaned = res.result?.orphanedIds.length ?? 0;
    setMsg({
      ok: orphaned === 0,
      text:
        orphaned === 0
          ? T('تم حفظ جدول الدوام.', 'Schedule saved.')
          : T(
              `تم الحفظ. ${orphaned} موعد قادم أصبح خارج الدوام الجديد ولم يُنقل؛ أجّله من قائمة المواعيد.`,
              `Saved. ${orphaned} upcoming booking(s) now fall outside the new hours and were not moved; postpone them from the appointment list.`
            ),
    });
  };

  const input = 'logos-input text-xs';
  const shiftRow = <S extends Draft<ScheduleShift> | Draft<ScheduleExtraShift>>(
    s: S,
    update: (patch: Partial<S>) => void,
    remove: () => void,
    lead?: React.ReactNode
  ) => (
    <div key={s.id} className="flex flex-wrap items-end gap-2 rounded-lg bg-[var(--clinic-card)] p-2">
      {lead}
      <label className="text-[10px] font-bold text-[var(--clinic-secondary)]">
        {T('من', 'From')}
        <input type="time" disabled={!canEdit} value={s.start} onChange={(e) => update({ start: e.target.value } as Partial<S>)} className={`${input} mt-0.5 block w-28`} />
      </label>
      <label className="text-[10px] font-bold text-[var(--clinic-secondary)]">
        {T('إلى', 'To')}
        <input type="time" disabled={!canEdit} value={s.end} onChange={(e) => update({ end: e.target.value } as Partial<S>)} className={`${input} mt-0.5 block w-28`} />
      </label>
      <label className="text-[10px] font-bold text-[var(--clinic-secondary)]">
        {T('مدة الموعد (دقيقة)', 'Slot (min)')}
        <input type="number" min={5} max={240} step={5} disabled={!canEdit} value={s.slotMinutes} onChange={(e) => update({ slotMinutes: e.target.value } as Partial<S>)} className={`${input} mt-0.5 block w-24`} />
      </label>
      <label className="text-[10px] font-bold text-[var(--clinic-secondary)]">
        {T('أقصى عدد مرضى', 'Max patients')}
        <input
          type="number"
          min={1}
          disabled={!canEdit}
          value={s.capacity}
          placeholder={T('كل المواعيد', 'All slots')}
          onChange={(e) => update({ capacity: e.target.value } as Partial<S>)}
          className={`${input} mt-0.5 block w-28`}
        />
      </label>
      <label className="text-[10px] font-bold text-[var(--clinic-secondary)]">
        {T('اسم الفترة', 'Label')}
        <input
          type="text"
          maxLength={40}
          disabled={!canEdit}
          value={s.label ?? ''}
          placeholder={T('مثلاً: مسائي', 'e.g. Evening')}
          onChange={(e) => update({ label: e.target.value } as Partial<S>)}
          className={`${input} mt-0.5 block w-32`}
        />
      </label>
      {overnight(s.start, s.end) && (
        <span className="mb-1.5 inline-flex items-center gap-1 text-[10px] font-bold text-[var(--alert-info)]">
          <Moon className="h-3 w-3" /> {T('ينتهي في اليوم التالي', 'Ends next day')}
        </span>
      )}
      {canEdit && (
        <button type="button" onClick={remove} title={T('حذف', 'Remove')} className="mb-1 ms-auto rounded-lg p-1.5 text-[var(--clinic-muted)] hover:bg-[var(--alert-danger-soft)] hover:text-[var(--alert-critical)]">
          <Trash2 className="h-3.5 w-3.5" />
        </button>
      )}
    </div>
  );

  return (
    <div className="logos-card space-y-4 p-4" dir={isAr ? 'rtl' : 'ltr'}>
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h3 className="flex items-center gap-2 text-sm font-black text-[var(--clinic-ink)]">
            <Clock className="h-4 w-4 text-[var(--clinic-accent)]" /> {T('أوقات الدوام والمواعيد', 'Clinic hours and slots')}
          </h3>
          <p className="mt-0.5 text-[11px] text-[var(--clinic-secondary)]">
            {T(
              'عدة فترات في اليوم، ويمكن أن تمتد الفترة بعد منتصف الليل. الاستقبال يرى أقرب المواعيد المتاحة ولا يمكنه الحجز خارجها. بدون جدول يبقى الحجز كما هو الآن.',
              'Several shifts a day; a shift may run past midnight. Reception sees the next free slots and cannot book outside them. Without a schedule, booking works as it does today.'
            )}
          </p>
        </div>
        {canEdit && (
          <button type="button" onClick={save} disabled={busy || !dirty} className="logos-btn-primary inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold disabled:opacity-50">
            {busy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Save className="h-3.5 w-3.5" />} {T('حفظ الجدول', 'Save schedule')}
          </button>
        )}
      </div>

      {msg && <StatusPill tone={msg.ok ? 'good' : 'warning'}>{msg.text}</StatusPill>}

      <div className="space-y-2">
        {WEEK_ORDER.map((wd) => {
          const day = weekly.filter((s) => s.weekday === wd);
          return (
            <div key={wd} className="rounded-xl border border-[var(--clinic-border)] bg-[var(--clinic-subtle)] p-2.5">
              <div className="mb-1.5 flex items-center justify-between">
                <span className="text-xs font-black text-[var(--clinic-ink)]">{DAY_NAMES[wd][isAr ? 0 : 1]}</span>
                {day.length === 0 && <span className="text-[10px] text-[var(--clinic-muted)]">{T('عطلة', 'Closed')}</span>}
                {canEdit && (
                  <button
                    type="button"
                    onClick={() => {
                      touch();
                      setWeekly((w) => [...w, { id: newId('sh'), weekday: wd, start: '16:00', end: '20:00', slotMinutes: '15', capacity: '' }]);
                    }}
                    className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[10px] font-bold text-[var(--clinic-accent)] hover:bg-[var(--clinic-card)]"
                  >
                    <Plus className="h-3 w-3" /> {T('إضافة فترة', 'Add shift')}
                  </button>
                )}
              </div>
              <div className="space-y-1.5">
                {day.map((s) =>
                  shiftRow(
                    s,
                    (patch) => {
                      touch();
                      setWeekly((w) => w.map((x) => (x.id === s.id ? { ...x, ...patch } : x)));
                    },
                    () => {
                      touch();
                      setWeekly((w) => w.filter((x) => x.id !== s.id));
                    }
                  )
                )}
              </div>
            </div>
          );
        })}
      </div>

      <div className="grid gap-3 lg:grid-cols-2">
        <div className="rounded-xl border border-[var(--clinic-border)] p-3">
          <div className="mb-2 flex items-center justify-between">
            <span className="inline-flex items-center gap-1.5 text-xs font-black text-[var(--clinic-ink)]">
              <CalendarOff className="h-3.5 w-3.5 text-[var(--alert-warning)]" /> {T('أيام الإغلاق (عطل، سفر)', 'Closures (holidays, travel)')}
            </span>
            {canEdit && (
              <button
                type="button"
                onClick={() => {
                  touch();
                  setClosures((c) => [...c, { id: newId('cl'), from: '', to: '', reason: '' }]);
                }}
                className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[10px] font-bold text-[var(--clinic-accent)] hover:bg-[var(--clinic-subtle)]"
              >
                <Plus className="h-3 w-3" /> {T('إضافة', 'Add')}
              </button>
            )}
          </div>
          {closures.length === 0 && <p className="text-[11px] text-[var(--clinic-muted)]">{T('لا توجد أيام إغلاق.', 'No closures.')}</p>}
          <div className="space-y-1.5">
            {closures.map((c) => {
              const set = (patch: Partial<ScheduleClosure>) => {
                touch();
                setClosures((list) => list.map((x) => (x.id === c.id ? { ...x, ...patch } : x)));
              };
              return (
                <div key={c.id} className="flex flex-wrap items-end gap-2 rounded-lg bg-[var(--clinic-subtle)] p-2">
                  <label className="text-[10px] font-bold text-[var(--clinic-secondary)]">
                    {T('من', 'From')}
                    <input type="date" disabled={!canEdit} value={c.from} onChange={(e) => set({ from: e.target.value })} className={`${input} mt-0.5 block`} />
                  </label>
                  <label className="text-[10px] font-bold text-[var(--clinic-secondary)]">
                    {T('إلى', 'To')}
                    <input type="date" disabled={!canEdit} value={c.to} min={c.from} onChange={(e) => set({ to: e.target.value })} className={`${input} mt-0.5 block`} />
                  </label>
                  <label className="min-w-[8rem] flex-1 text-[10px] font-bold text-[var(--clinic-secondary)]">
                    {T('السبب', 'Reason')}
                    <input type="text" maxLength={120} disabled={!canEdit} value={c.reason ?? ''} onChange={(e) => set({ reason: e.target.value })} className={`${input} mt-0.5 block w-full`} />
                  </label>
                  {canEdit && (
                    <button
                      type="button"
                      title={T('حذف', 'Remove')}
                      onClick={() => {
                        touch();
                        setClosures((list) => list.filter((x) => x.id !== c.id));
                      }}
                      className="mb-1 rounded-lg p-1.5 text-[var(--clinic-muted)] hover:bg-[var(--alert-danger-soft)] hover:text-[var(--alert-critical)]"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        </div>

        <div className="rounded-xl border border-[var(--clinic-border)] p-3">
          <div className="mb-2 flex items-center justify-between">
            <span className="inline-flex items-center gap-1.5 text-xs font-black text-[var(--clinic-ink)]">
              <CalendarPlus className="h-3.5 w-3.5 text-[var(--clinic-accent)]" /> {T('فترات إضافية ليوم محدد', 'Extra shifts on a date')}
            </span>
            {canEdit && (
              <button
                type="button"
                onClick={() => {
                  touch();
                  setExtra((x) => [...x, { id: newId('ex'), date: '', start: '10:00', end: '13:00', slotMinutes: '15', capacity: '' }]);
                }}
                className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[10px] font-bold text-[var(--clinic-accent)] hover:bg-[var(--clinic-subtle)]"
              >
                <Plus className="h-3 w-3" /> {T('إضافة', 'Add')}
              </button>
            )}
          </div>
          {extra.length === 0 && <p className="text-[11px] text-[var(--clinic-muted)]">{T('لا توجد فترات إضافية.', 'No extra shifts.')}</p>}
          <div className="space-y-1.5">
            {extra.map((s) =>
              shiftRow(
                s,
                (patch) => {
                  touch();
                  setExtra((list) => list.map((x) => (x.id === s.id ? { ...x, ...patch } : x)));
                },
                () => {
                  touch();
                  setExtra((list) => list.filter((x) => x.id !== s.id));
                },
                <label className="text-[10px] font-bold text-[var(--clinic-secondary)]">
                  {T('التاريخ', 'Date')}
                  <input
                    type="date"
                    disabled={!canEdit}
                    value={s.date}
                    onChange={(e) => {
                      touch();
                      setExtra((list) => list.map((x) => (x.id === s.id ? { ...x, date: e.target.value } : x)));
                    }}
                    className={`${input} mt-0.5 block`}
                  />
                </label>
              )
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
