'use client';

// Patient Appointments: the clinic's booking calendar (week by default; day,
// month and agenda too). Create, move (drag or edit), confirm, check in,
// cancel; clashes with other visits or a doctor's personal time are shown and
// need an explicit "book anyway". Doctors' personal events appear only as
// anonymous "unavailable" blocks.

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { CalendarPlus, X, AlertTriangle, Pencil } from 'lucide-react';
import {
  appointmentMinutes,
  appointmentStyle,
  CONFIRMED_STYLE,
  STATUS_STYLE,
  viewRange,
  type BusyBlock,
  type CalendarView,
  type Conflict,
} from '@/lib/calendar/calendar';
import { fromAbs, toAbs, type ClinicSchedule } from '@/lib/scheduling/schedule';
import type { AppointmentQueueStatus, UnifiedAppointment, UnifiedPatient } from '@/types/clinic-platform';
import { AgendaList, CalendarToolbar, dayLabel, MonthGrid, minToTime, TimeGrid, timeToMin, type GridItem } from './CalendarViews';

type MutationResult = { ok: boolean; error?: string; code?: string; conflicts?: unknown };
type VisitKind = UnifiedAppointment['visitKind'];

export interface PatientAppointmentsCalendarProps {
  isAr: boolean;
  today: string;
  appointments: UnifiedAppointment[];
  patients: UnifiedPatient[];
  schedule?: ClinicSchedule;
  canManage: boolean;
  registerAndBook: (p: {
    patientId?: string;
    fullName: string;
    phone: string;
    appointmentDate: string;
    scheduledTime: string;
    durationMinutes?: number;
    practitioner?: string;
    visitKind?: VisitKind;
    notes?: string;
  }) => Promise<MutationResult>;
  editAppointment: (p: {
    appointmentId: string;
    date?: string;
    time?: string;
    durationMinutes?: number;
    practitioner?: string;
    visitKind?: VisitKind;
    notes?: string;
    confirmed?: boolean;
    acceptConflicts?: boolean;
  }) => Promise<MutationResult>;
  updateStatus: (p: { appointmentId: string; status: AppointmentQueueStatus }) => Promise<MutationResult>;
}

const KINDS: Array<[VisitKind, string, string]> = [
  ['consultation', 'استشارة', 'Consultation'],
  ['follow_up', 'مراجعة', 'Follow-up'],
  ['procedure', 'إجراء', 'Procedure'],
  ['lab_radiology_only', 'تحاليل/أشعة فقط', 'Lab/imaging only'],
];

const BOOKING_REASONS: Record<string, [string, string]> = {
  SLOT_TAKEN: ['هذا الموعد محجوز', 'That slot is taken'],
  SHIFT_FULL: ['المناوبة ممتلئة', 'The shift is full'],
  OUTSIDE_SHIFT: ['خارج أوقات الدوام', 'Outside working hours'],
  OFF_GRID: ['الوقت لا يطابق فترات الحجز', 'The time does not match the booking slots'],
  CLOSED: ['العيادة مغلقة في هذا اليوم', 'The clinic is closed that day'],
  IN_PAST: ['الوقت في الماضي', 'That time has passed'],
  INVALID_TIME: ['وقت غير صالح', 'Invalid time'],
};

interface Draft {
  appointmentId?: string;
  patientId?: string;
  query: string;
  fullName: string;
  phone: string;
  date: string;
  time: string;
  duration: number;
  practitioner: string;
  visitKind: VisitKind;
  notes: string;
}

export function PatientAppointmentsCalendar(props: PatientAppointmentsCalendarProps) {
  const { isAr, today, appointments, patients, schedule, canManage } = props;
  const T = (ar: string, en: string) => (isAr ? ar : en);
  const [view, setView] = useState<CalendarView>('week');
  const [anchor, setAnchor] = useState(today);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [doctor, setDoctor] = useState('');
  const [hidden, setHidden] = useState<Set<AppointmentQueueStatus>>(new Set(['cancelled']));
  const [busy, setBusy] = useState<BusyBlock[]>([]);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [pending, setPending] = useState<{ conflicts: Conflict[]; retry: () => Promise<void> } | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [working, setWorking] = useState(false);
  const [nowMin, setNowMin] = useState(() => new Date().getHours() * 60 + new Date().getMinutes());

  useEffect(() => {
    const t = setInterval(() => setNowMin(new Date().getHours() * 60 + new Date().getMinutes()), 60_000);
    return () => clearInterval(t);
  }, []);

  const range = useMemo(() => viewRange(view, anchor), [view, anchor]);

  const loadBusy = useCallback(async () => {
    const r = await fetch(`/api/calendar/busy?from=${range.from}&to=${range.to}`).then((x) => (x.ok ? x.json() : null)).catch(() => null);
    setBusy(Array.isArray(r?.busy) ? r.busy : []);
  }, [range.from, range.to]);
  useEffect(() => {
    void loadBusy();
  }, [loadBusy]);

  const practitioners = useMemo(
    () => [...new Set([...appointments.map((a) => a.practitioner).filter(Boolean), ...busy.map((b) => b.owner)] as string[])].sort(),
    [appointments, busy]
  );
  const byId = useMemo(() => new Map(appointments.map((a) => [a.id, a])), [appointments]);
  const selected = selectedId ? byId.get(selectedId) ?? null : null;

  const items: GridItem[] = useMemo(() => {
    const out: GridItem[] = [];
    for (const a of appointments) {
      if (a.appointmentDate < range.from || a.appointmentDate > range.to || hidden.has(a.status)) continue;
      if (doctor && (a.practitioner ?? '') !== doctor) continue;
      const s = timeToMin(a.scheduledTime);
      const st = appointmentStyle(a);
      out.push({
        id: a.id,
        date: a.appointmentDate,
        startMin: s,
        endMin: s + appointmentMinutes(a, schedule),
        title: a.patientName,
        sub: a.practitioner,
        bg: st.bg,
        ink: st.ink,
        draggable: canManage && !['completed', 'cancelled', 'no_show', 'in_consultation'].includes(a.status),
        dashed: a.status === 'cancelled' || a.status === 'no_show',
      });
    }
    busy.forEach((b, i) => {
      if (doctor && b.owner !== doctor) return;
      const s = fromAbs(b.startAbs);
      const e = fromAbs(b.endAbs);
      out.push({
        id: `busy-${i}`,
        date: s.date,
        startMin: timeToMin(s.time),
        endMin: e.date === s.date ? timeToMin(e.time) : 1440,
        title: T(`غير متاح: ${b.owner}`, `Unavailable: ${b.owner}`),
        bg: '#94a3b855',
        ink: '#475569',
        background: true,
      });
    });
    return out;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [appointments, busy, range.from, range.to, hidden, doctor, schedule, canManage, isAr]);

  const describe = (c: Conflict) => {
    const s = fromAbs(c.startAbs);
    const e = fromAbs(c.endAbs);
    if (c.kind === 'doctor_busy') return T(`${c.owner} غير متاح ${s.time}–${e.time}`, `${c.owner} is unavailable ${s.time}–${e.time}`);
    const other = c.appointmentId ? byId.get(c.appointmentId) : undefined;
    return T(`موعد آخر: ${other?.patientName ?? ''} ${s.time}–${e.time}`, `Another visit: ${other?.patientName ?? ''} ${s.time}–${e.time}`);
  };

  const explain = (r: MutationResult) => {
    const reason = r.code ? BOOKING_REASONS[r.code] : undefined;
    return reason ? T(reason[0], reason[1]) : r.error || T('تعذّر الحفظ.', 'Could not save.');
  };

  const move = async (id: string, date: string, time: string, accept = false) => {
    const a = byId.get(id);
    if (!a || (a.appointmentDate === date && a.scheduledTime === time)) return;
    setWorking(true);
    const r = await props.editAppointment({ appointmentId: id, date, time, acceptConflicts: accept });
    setWorking(false);
    if (r.ok) {
      setMessage(T(`نُقل موعد ${a.patientName} إلى ${date} ${time}.`, `Moved ${a.patientName} to ${date} ${time}.`));
      setPending(null);
    } else if (r.code === 'CONFLICT' && Array.isArray(r.conflicts)) {
      setPending({ conflicts: r.conflicts as Conflict[], retry: () => move(id, date, time, true) });
    } else setMessage(explain(r));
  };

  const openNew = (date: string, time: string) => {
    if (!canManage) return;
    const abs = toAbs(date, time);
    setSelectedId(null);
    setDraft({
      query: '',
      fullName: '',
      phone: '',
      date,
      time,
      duration: abs !== null ? appointmentMinutes({ appointmentDate: date, scheduledTime: time }, schedule) : 15,
      practitioner: doctor,
      visitKind: 'consultation',
      notes: '',
    });
  };

  const openEdit = (a: UnifiedAppointment) =>
    setDraft({
      appointmentId: a.id,
      patientId: a.patientId,
      query: '',
      fullName: a.patientName,
      phone: a.patientPhone,
      date: a.appointmentDate,
      time: a.scheduledTime,
      duration: appointmentMinutes(a, schedule),
      practitioner: a.practitioner ?? '',
      visitKind: a.visitKind,
      notes: a.notes ?? '',
    });

  const save = async (d: Draft, accept = false) => {
    setWorking(true);
    try {
      if (d.appointmentId) {
        const r = await props.editAppointment({
          appointmentId: d.appointmentId,
          date: d.date,
          time: d.time,
          durationMinutes: d.duration,
          practitioner: d.practitioner,
          visitKind: d.visitKind,
          notes: d.notes,
          acceptConflicts: accept,
        });
        if (r.ok) {
          setDraft(null);
          setPending(null);
          setMessage(T('حُفظ الموعد.', 'Appointment saved.'));
        } else if (r.code === 'CONFLICT' && Array.isArray(r.conflicts)) setPending({ conflicts: r.conflicts as Conflict[], retry: () => save(d, true) });
        else setMessage(explain(r));
        return;
      }
      if (!d.fullName.trim() || !d.phone.trim()) {
        setMessage(T('اختر مريضاً أو أدخل الاسم والهاتف.', 'Choose a patient or enter a name and phone.'));
        return;
      }
      if (!accept) {
        const c = await fetch('/api/local-sync', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ action: 'check_appointment_conflicts', payload: { date: d.date, time: d.time, durationMinutes: d.duration, practitioner: d.practitioner } }),
        })
          .then((x) => x.json())
          .catch(() => null);
        if (Array.isArray(c?.conflicts) && c.conflicts.length) {
          setPending({ conflicts: c.conflicts, retry: () => save(d, true) });
          return;
        }
      }
      const r = await props.registerAndBook({
        patientId: d.patientId,
        fullName: d.fullName.trim(),
        phone: d.phone.trim(),
        appointmentDate: d.date,
        scheduledTime: d.time,
        durationMinutes: d.duration,
        practitioner: d.practitioner || undefined,
        visitKind: d.visitKind,
        notes: d.notes || undefined,
      });
      if (r.ok) {
        setDraft(null);
        setPending(null);
        setMessage(T('حُجز الموعد.', 'Appointment booked.'));
      } else setMessage(explain(r));
    } finally {
      setWorking(false);
    }
  };

  const setStatus = async (a: UnifiedAppointment, status: AppointmentQueueStatus) => {
    if (status === 'cancelled' && !window.confirm(T(`إلغاء موعد ${a.patientName}؟`, `Cancel ${a.patientName}'s appointment?`))) return;
    setWorking(true);
    const r = await props.updateStatus({ appointmentId: a.id, status });
    setWorking(false);
    setMessage(r.ok ? T('حُدّثت الحالة.', 'Status updated.') : explain(r));
  };

  const title =
    view === 'month'
      ? dayLabel(`${anchor.slice(0, 7)}-01`, isAr, { month: 'long', year: 'numeric' })
      : view === 'day'
        ? dayLabel(anchor, isAr, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })
        : `${dayLabel(range.from, isAr, { day: 'numeric', month: 'short' })} – ${dayLabel(range.to, isAr, { day: 'numeric', month: 'short', year: 'numeric' })}`;

  const legend: Array<[string, { ar: string; en: string; bg: string; ink: string }]> = [
    ['scheduled', STATUS_STYLE.scheduled],
    ['confirmed', CONFIRMED_STYLE],
    ['arrived', STATUS_STYLE.arrived],
    ['in_consultation', STATUS_STYLE.in_consultation],
    ['completed', STATUS_STYLE.completed],
    ['cancelled', STATUS_STYLE.cancelled],
    ['no_show', STATUS_STYLE.no_show],
  ];

  return (
    <div className="space-y-3" data-testid="patient-appointments-calendar">
      <div className="logos-card space-y-3 p-3">
        <CalendarToolbar isAr={isAr} view={view} views={['day', 'week', 'month', 'agenda']} anchor={anchor} today={today} title={title} onView={setView} onAnchor={setAnchor}>
          {practitioners.length > 0 && (
            <select value={doctor} onChange={(e) => setDoctor(e.target.value)} className="rounded-lg border border-[var(--clinic-border)] bg-[var(--clinic-card)] px-2 py-1 text-xs" aria-label={T('الطبيب', 'Doctor')}>
              <option value="">{T('كل الأطباء', 'All doctors')}</option>
              {practitioners.map((p) => (
                <option key={p} value={p}>
                  {p}
                </option>
              ))}
            </select>
          )}
          {canManage && (
            <button type="button" onClick={() => openNew(anchor, minToTime(Math.ceil(nowMin / 15) * 15))} className="logos-btn-primary inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-bold">
              <CalendarPlus className="h-3.5 w-3.5" />
              {T('موعد جديد', 'New appointment')}
            </button>
          )}
        </CalendarToolbar>
        <div className="flex flex-wrap gap-1.5">
          {legend.map(([id, st]) => {
            const status = id as AppointmentQueueStatus;
            const toggles = id !== 'confirmed';
            const off = toggles && hidden.has(status);
            return (
              <button
                key={id}
                type="button"
                disabled={!toggles}
                aria-pressed={toggles ? !off : undefined}
                onClick={() =>
                  setHidden((prev) => {
                    const n = new Set(prev);
                    if (n.has(status)) n.delete(status);
                    else n.add(status);
                    return n;
                  })
                }
                className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-bold ${off ? 'opacity-40 line-through' : ''}`}
                style={{ background: st.bg, color: st.ink }}
              >
                {isAr ? st.ar : st.en}
              </button>
            );
          })}
          <span className="inline-flex items-center rounded-full px-2 py-0.5 text-[10px] font-bold text-[var(--clinic-secondary)]" style={{ background: 'repeating-linear-gradient(135deg,#94a3b855 0,#94a3b855 4px,transparent 4px,transparent 8px)' }}>
            {T('الطبيب غير متاح', 'Doctor unavailable')}
          </span>
        </div>
        {message && (
          <div className="flex items-center justify-between rounded-xl bg-[var(--clinic-subtle)] px-3 py-1.5 text-xs text-[var(--clinic-ink)]" role="status">
            <span>{message}</span>
            <button type="button" onClick={() => setMessage(null)} aria-label={T('إغلاق', 'Close')}>
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        )}
      </div>

      <div className={`grid gap-3 ${selected ? 'xl:grid-cols-[1fr_300px]' : ''}`}>
        <div className="min-w-0">
          {view === 'month' ? (
            <MonthGrid isAr={isAr} days={range.days} month={anchor.slice(0, 7)} today={today} items={items} onDay={(d) => { setAnchor(d); setView('day'); }} onItem={setSelectedId} />
          ) : view === 'agenda' ? (
            <AgendaList isAr={isAr} days={range.days} items={items} today={today} onItem={setSelectedId} empty={T('لا مواعيد في هذه الفترة.', 'No appointments in this period.')} />
          ) : (
            <TimeGrid
              isAr={isAr}
              days={range.days}
              items={items}
              today={today}
              nowMin={nowMin}
              selectedId={selectedId}
              onSlot={canManage ? openNew : undefined}
              onItem={(id) => !id.startsWith('busy-') && setSelectedId(id)}
              onMove={canManage ? (id, d, t) => void move(id, d, t) : undefined}
            />
          )}
        </div>

        {selected && (
          <aside className="logos-card h-fit space-y-3 p-4 text-xs" data-testid="appointment-details">
            <div className="flex items-start justify-between gap-2">
              <div>
                <h3 className="text-sm font-black text-[var(--clinic-ink)]">{selected.patientName}</h3>
                <p className="text-[11px] text-[var(--clinic-secondary)]" dir="ltr">
                  {selected.patientCode} · {selected.patientPhone}
                </p>
              </div>
              <button type="button" onClick={() => setSelectedId(null)} aria-label={T('إغلاق', 'Close')}>
                <X className="h-4 w-4" />
              </button>
            </div>
            <span className="inline-block rounded-full px-2 py-0.5 text-[11px] font-bold" style={{ background: appointmentStyle(selected).bg, color: appointmentStyle(selected).ink }}>
              {isAr ? appointmentStyle(selected).ar : appointmentStyle(selected).en}
            </span>
            <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1">
              <dt className="text-[var(--clinic-secondary)]">{T('الموعد', 'When')}</dt>
              <dd dir="ltr" className="text-end font-semibold">
                {selected.appointmentDate} {selected.scheduledTime}
              </dd>
              <dt className="text-[var(--clinic-secondary)]">{T('المدة', 'Duration')}</dt>
              <dd className="text-end font-semibold">{appointmentMinutes(selected, schedule)} {T('دقيقة', 'min')}</dd>
              <dt className="text-[var(--clinic-secondary)]">{T('الطبيب', 'Doctor')}</dt>
              <dd className="text-end font-semibold">{selected.practitioner || '—'}</dd>
              <dt className="text-[var(--clinic-secondary)]">{T('النوع', 'Kind')}</dt>
              <dd className="text-end font-semibold">{(() => { const k = KINDS.find((x) => x[0] === selected.visitKind); return k ? T(k[1], k[2]) : selected.visitKind; })()}</dd>
            </dl>
            {selected.notes && <p className="rounded-lg bg-[var(--clinic-subtle)] p-2">{selected.notes}</p>}
            {canManage && (
              <div className="grid grid-cols-2 gap-1.5">
                <button type="button" disabled={working} onClick={() => openEdit(selected)} className="logos-btn-secondary inline-flex items-center justify-center gap-1 rounded-lg py-1.5 font-bold">
                  <Pencil className="h-3 w-3" />
                  {T('تعديل / نقل', 'Edit / move')}
                </button>
                {selected.status === 'scheduled' && (
                  <button type="button" disabled={working} onClick={() => void props.editAppointment({ appointmentId: selected.id, confirmed: !selected.confirmedAt }).then((r) => setMessage(r.ok ? T('حُفظ.', 'Saved.') : explain(r)))} className="logos-btn-secondary rounded-lg py-1.5 font-bold">
                    {selected.confirmedAt ? T('إلغاء التأكيد', 'Unconfirm') : T('تأكيد الحضور', 'Mark confirmed')}
                  </button>
                )}
                {(['arrived', 'in_consultation', 'completed', 'no_show', 'cancelled'] as AppointmentQueueStatus[])
                  .filter((s) => s !== selected.status)
                  .map((s) => (
                    <button key={s} type="button" disabled={working} onClick={() => void setStatus(selected, s)} className="rounded-lg py-1.5 font-bold" style={{ background: STATUS_STYLE[s].bg, color: STATUS_STYLE[s].ink }}>
                      {isAr ? STATUS_STYLE[s].ar : STATUS_STYLE[s].en}
                    </button>
                  ))}
              </div>
            )}
          </aside>
        )}
      </div>

      {draft && (
        <AppointmentEditor
          isAr={isAr}
          draft={draft}
          patients={patients}
          practitioners={practitioners}
          working={working}
          onChange={setDraft}
          onCancel={() => setDraft(null)}
          onSave={() => void save(draft)}
        />
      )}

      {pending && (
        <div className="glass-backdrop fixed inset-0 z-[60] flex items-center justify-center p-4" role="dialog" aria-modal="true" data-testid="calendar-conflicts">
          <div className="logos-card w-full max-w-md space-y-3 p-4">
            <h3 className="flex items-center gap-2 text-sm font-black text-amber-600">
              <AlertTriangle className="h-4 w-4" />
              {T('هذا الوقت يتعارض مع:', 'This time clashes with:')}
            </h3>
            <ul className="list-disc space-y-1 ps-5 text-xs text-[var(--clinic-ink)]">
              {pending.conflicts.map((c, i) => (
                <li key={i}>{describe(c)}</li>
              ))}
            </ul>
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setPending(null)} className="logos-btn-secondary rounded-lg px-3 py-1.5 text-xs font-bold">
                {T('اختيار وقت آخر', 'Pick another time')}
              </button>
              <button type="button" disabled={working} onClick={() => void pending.retry()} className="rounded-lg bg-amber-600 px-3 py-1.5 text-xs font-bold text-white">
                {T('الحجز رغم التعارض', 'Book anyway')}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function AppointmentEditor(props: {
  isAr: boolean;
  draft: Draft;
  patients: UnifiedPatient[];
  practitioners: string[];
  working: boolean;
  onChange: (d: Draft) => void;
  onCancel: () => void;
  onSave: () => void;
}) {
  const { isAr, draft: d } = props;
  const T = (ar: string, en: string) => (isAr ? ar : en);
  const set = (p: Partial<Draft>) => props.onChange({ ...d, ...p });
  const matches = useMemo(() => {
    const q = d.query.trim().toLowerCase();
    if (!q) return [];
    return props.patients
      .filter((p) => p.fullName.toLowerCase().includes(q) || p.phone.replace(/\s+/g, '').includes(q.replace(/\s+/g, '')) || p.patientCode.toLowerCase().includes(q))
      .slice(0, 8);
  }, [d.query, props.patients]);
  const input = 'w-full rounded-lg border border-[var(--clinic-border)] bg-[var(--clinic-card)] px-2.5 py-1.5 text-xs';
  return (
    <div className="glass-backdrop fixed inset-0 z-[60] flex items-center justify-center p-4" role="dialog" aria-modal="true" data-testid="appointment-editor">
      <form
        className="logos-card max-h-[90vh] w-full max-w-lg space-y-3 overflow-y-auto p-4"
        onSubmit={(e) => {
          e.preventDefault();
          props.onSave();
        }}
      >
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-black text-[var(--clinic-ink)]">{d.appointmentId ? T('تعديل الموعد', 'Edit appointment') : T('موعد جديد', 'New appointment')}</h3>
          <button type="button" onClick={props.onCancel} aria-label={T('إغلاق', 'Close')}>
            <X className="h-4 w-4" />
          </button>
        </div>

        {d.appointmentId ? (
          <p className="text-xs font-bold text-[var(--clinic-ink)]">{d.fullName}</p>
        ) : d.patientId ? (
          <div className="flex items-center justify-between rounded-lg bg-[var(--clinic-subtle)] px-2.5 py-1.5 text-xs">
            <span className="font-bold">
              {d.fullName} <span className="font-normal text-[var(--clinic-secondary)]" dir="ltr">{d.phone}</span>
            </span>
            <button type="button" className="text-[var(--clinic-accent)]" onClick={() => set({ patientId: undefined, fullName: '', phone: '' })}>
              {T('تغيير', 'Change')}
            </button>
          </div>
        ) : (
          <div className="space-y-2">
            <label className="block text-[11px] font-bold text-[var(--clinic-secondary)]">
              {T('ابحث عن مريض (الاسم، الهاتف، الرمز)', 'Find a patient (name, phone, code)')}
              <input className={input} value={d.query} onChange={(e) => set({ query: e.target.value })} autoFocus />
            </label>
            {matches.length > 0 && (
              <ul className="max-h-40 overflow-y-auto rounded-lg border border-[var(--clinic-border)]">
                {matches.map((p) => (
                  <li key={p.id}>
                    <button type="button" className="flex w-full justify-between px-2.5 py-1.5 text-start text-xs hover:bg-[var(--clinic-subtle)]" onClick={() => set({ patientId: p.id, fullName: p.fullName, phone: p.phone, query: '' })}>
                      <span className="font-bold">{p.fullName}</span>
                      <span className="text-[var(--clinic-secondary)]" dir="ltr">
                        {p.patientCode} · {p.phone}
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
            <p className="text-[11px] text-[var(--clinic-secondary)]">{T('أو مريض جديد:', 'Or a new patient:')}</p>
            <div className="grid grid-cols-2 gap-2">
              <input className={input} placeholder={T('الاسم الكامل', 'Full name')} value={d.fullName} onChange={(e) => set({ fullName: e.target.value })} />
              <input className={input} placeholder={T('الهاتف', 'Phone')} value={d.phone} onChange={(e) => set({ phone: e.target.value })} dir="ltr" />
            </div>
          </div>
        )}

        <div className="grid grid-cols-3 gap-2">
          <label className="text-[11px] font-bold text-[var(--clinic-secondary)]">
            {T('التاريخ', 'Date')}
            <input type="date" required className={input} value={d.date} onChange={(e) => set({ date: e.target.value })} />
          </label>
          <label className="text-[11px] font-bold text-[var(--clinic-secondary)]">
            {T('الوقت', 'Time')}
            <input type="time" required step={300} className={input} value={d.time} onChange={(e) => set({ time: e.target.value })} />
          </label>
          <label className="text-[11px] font-bold text-[var(--clinic-secondary)]">
            {T('المدة (دقيقة)', 'Minutes')}
            <input type="number" min={5} max={480} step={5} required className={input} value={d.duration} onChange={(e) => set({ duration: Number(e.target.value) })} />
          </label>
        </div>
        <div className="grid grid-cols-2 gap-2">
          <label className="text-[11px] font-bold text-[var(--clinic-secondary)]">
            {T('الطبيب', 'Doctor')}
            <input className={input} list="logos-practitioners" value={d.practitioner} onChange={(e) => set({ practitioner: e.target.value })} placeholder={T('اختياري', 'Optional')} />
            <datalist id="logos-practitioners">
              {props.practitioners.map((p) => (
                <option key={p} value={p} />
              ))}
            </datalist>
          </label>
          <label className="text-[11px] font-bold text-[var(--clinic-secondary)]">
            {T('نوع الزيارة', 'Visit kind')}
            <select className={input} value={d.visitKind} onChange={(e) => set({ visitKind: e.target.value as VisitKind })}>
              {KINDS.map(([id, ar, en]) => (
                <option key={id} value={id}>
                  {T(ar, en)}
                </option>
              ))}
            </select>
          </label>
        </div>
        <label className="block text-[11px] font-bold text-[var(--clinic-secondary)]">
          {T('ملاحظات', 'Notes')}
          <textarea rows={2} className={input} value={d.notes} onChange={(e) => set({ notes: e.target.value })} />
        </label>
        <div className="flex justify-end gap-2">
          <button type="button" onClick={props.onCancel} className="logos-btn-secondary rounded-lg px-3 py-1.5 text-xs font-bold">
            {T('إلغاء', 'Cancel')}
          </button>
          <button type="submit" disabled={props.working} className="logos-btn-primary rounded-lg px-3 py-1.5 text-xs font-bold">
            {props.working ? T('جاري الحفظ…', 'Saving…') : T('حفظ', 'Save')}
          </button>
        </div>
      </form>
    </div>
  );
}
