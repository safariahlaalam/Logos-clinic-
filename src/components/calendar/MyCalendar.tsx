'use client';

// My Calendar: the signed-in doctor's own events, reminders, meetings and
// notes, with their clinic appointments shown read-only alongside, and the
// Google Calendar connection. Reception never reaches this (the API refuses).

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { CalendarPlus, RefreshCw, Trash2, X, Link2, Unlink } from 'lucide-react';
import {
  appointmentMinutes,
  appointmentStyle,
  expandOccurrences,
  viewRange,
  type CalendarView,
  type EventKind,
  type PersonalEvent,
  type RecurrenceFreq,
} from '@/lib/calendar/calendar';
import { fromAbs, type ClinicSchedule } from '@/lib/scheduling/schedule';
import type { UnifiedAppointment } from '@/types/clinic-platform';
import { AgendaList, CalendarToolbar, dayLabel, MonthGrid, minToTime, TimeGrid, timeToMin, type GridItem } from './CalendarViews';

interface GoogleState {
  connected: boolean;
  email?: string;
  calendars?: Array<{ id: string; summary: string; primary?: boolean }>;
  selectedCalendarIds?: string[];
  exportAppointments?: boolean;
  privacy?: 'busy' | 'details';
  lastSyncAt?: string;
  lastSyncNote?: string;
  exportedCount?: number;
}

const KIND_STYLE: Record<EventKind, { ar: string; en: string; bg: string; ink: string }> = {
  event: { ar: 'حدث', en: 'Event', bg: '#e0e7ff', ink: '#3730a3' },
  meeting: { ar: 'اجتماع', en: 'Meeting', bg: '#fae8ff', ink: '#86198f' },
  reminder: { ar: 'تذكير', en: 'Reminder', bg: '#fef3c7', ink: '#92400e' },
  note: { ar: 'ملاحظة', en: 'Note', bg: '#f1f5f9', ink: '#334155' },
};
const GOOGLE_STYLE = { bg: '#dbeafe', ink: '#1e40af' };

const RESULT_TEXT: Record<string, [string, string]> = {
  google_connected: ['تم ربط تقويم Google.', 'Google Calendar connected.'],
  google_declined: ['لم تُمنح الموافقة في Google.', 'Access was not granted in Google.'],
  google_failed: ['تعذّر ربط تقويم Google.', 'Could not connect Google Calendar.'],
  google_state_mismatch: ['انتهت صلاحية طلب الربط، حاول مجدداً.', 'The connect request expired; try again.'],
  google_not_configured: ['ربط Google غير مُعدّ على هذا الخادم.', 'Google Calendar is not set up on this server.'],
  google_no_offline_access: ['لم يمنح Google وصولاً دائماً؛ أزل وصول LOGOS من حساب Google ثم أعد الربط.', 'Google did not grant lasting access; remove LOGOS from your Google account access, then connect again.'],
  forbidden: ['التقويم الشخصي للأطباء فقط.', 'The personal calendar is for doctors only.'],
  signin_required: ['سجّل الدخول أولاً.', 'Sign in first.'],
};

interface EventDraft {
  id?: string;
  source: 'logos' | 'google';
  title: string;
  kind: EventKind;
  date: string;
  start: string;
  durationMinutes: number;
  allDay: boolean;
  freq: RecurrenceFreq;
  interval: number;
  until: string;
  remindMinutes: string;
  blocksBookings: boolean;
  notes: string;
  location: string;
}

export interface MyCalendarProps {
  isAr: boolean;
  today: string;
  displayName: string;
  appointments: UnifiedAppointment[];
  schedule?: ClinicSchedule;
  /** `?calendar=` result after returning from Google. */
  initialResult?: string | null;
  onOpenAppointment?: (id: string) => void;
}

export function MyCalendar(props: MyCalendarProps) {
  const { isAr, today, displayName, appointments, schedule } = props;
  const T = (ar: string, en: string) => (isAr ? ar : en);
  const [view, setView] = useState<CalendarView>('week');
  const [anchor, setAnchor] = useState(today);
  const [events, setEvents] = useState<PersonalEvent[]>([]);
  const [google, setGoogle] = useState<GoogleState>({ connected: false });
  const [googleConfigured, setGoogleConfigured] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(() => {
    const r = props.initialResult ? RESULT_TEXT[props.initialResult] : undefined;
    return r ? (isAr ? r[0] : r[1]) : null;
  });
  const [draft, setDraft] = useState<EventDraft | null>(null);
  const [showAppointments, setShowAppointments] = useState(true);
  const [working, setWorking] = useState(false);
  const [nowMin, setNowMin] = useState(() => new Date().getHours() * 60 + new Date().getMinutes());

  useEffect(() => {
    const t = setInterval(() => setNowMin(new Date().getHours() * 60 + new Date().getMinutes()), 60_000);
    return () => clearInterval(t);
  }, []);

  const apply = (r: { events?: PersonalEvent[]; google?: GoogleState; googleConfigured?: boolean }) => {
    if (Array.isArray(r.events)) setEvents(r.events);
    if (r.google) setGoogle(r.google);
    if (typeof r.googleConfigured === 'boolean') setGoogleConfigured(r.googleConfigured);
  };

  const load = useCallback(async () => {
    try {
      const res = await fetch('/api/calendar/personal', { cache: 'no-store' });
      const r = await res.json().catch(() => null);
      if (!res.ok || !r?.ok) throw new Error(r?.error || 'load');
      apply(r);
      setError(null);
    } catch {
      setError(isAr ? 'تعذّر تحميل التقويم.' : 'Could not load the calendar.');
    } finally {
      setLoading(false);
    }
  }, [isAr]);
  useEffect(() => {
    void load();
  }, [load]);

  const post = async (url: string, body: Record<string, unknown>, ok?: string) => {
    setWorking(true);
    try {
      const res = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
      const r = await res.json().catch(() => null);
      if (!res.ok || !r?.ok) {
        setMessage(r?.error || T('تعذّر الحفظ.', 'Could not save.'));
        return false;
      }
      apply(r);
      if (ok) setMessage(ok);
      return true;
    } finally {
      setWorking(false);
    }
  };

  const range = useMemo(() => viewRange(view, anchor), [view, anchor]);
  const byId = useMemo(() => new Map(events.map((e) => [e.id, e])), [events]);
  const me = displayName.trim().toLowerCase();

  const items: GridItem[] = useMemo(() => {
    const out: GridItem[] = [];
    for (const o of expandOccurrences(events, range.from, range.to)) {
      const e = byId.get(o.eventId);
      if (!e) continue;
      const s = fromAbs(o.startAbs);
      const end = fromAbs(o.endAbs);
      const st = e.source === 'google' ? GOOGLE_STYLE : KIND_STYLE[e.kind];
      out.push({
        id: `${e.id}@${o.date}`,
        date: o.date,
        startMin: e.allDay ? 0 : timeToMin(s.time),
        endMin: e.allDay ? 1440 : end.date === s.date ? timeToMin(end.time) : 1440,
        allDay: e.allDay,
        title: e.title,
        sub: e.location,
        bg: st.bg,
        ink: st.ink,
        draggable: e.source === 'logos' && e.recurrence.freq === 'none' && !e.allDay,
        dashed: !e.blocksBookings,
      });
    }
    if (showAppointments) {
      for (const a of appointments) {
        if (a.appointmentDate < range.from || a.appointmentDate > range.to) continue;
        if (a.status === 'cancelled' || a.status === 'no_show') continue;
        if (a.practitioner && a.practitioner.trim().toLowerCase() !== me) continue;
        const s = timeToMin(a.scheduledTime);
        const st = appointmentStyle(a);
        out.push({
          id: `apt:${a.id}`,
          date: a.appointmentDate,
          startMin: s,
          endMin: s + appointmentMinutes(a, schedule),
          title: a.patientName,
          sub: isAr ? st.ar : st.en,
          bg: st.bg,
          ink: st.ink,
        });
      }
    }
    return out;
  }, [events, byId, range.from, range.to, showAppointments, appointments, me, schedule, isAr]);

  const openNew = (date: string, time = minToTime(Math.ceil(nowMin / 30) * 30)) =>
    setDraft({ source: 'logos', title: '', kind: 'event', date, start: time, durationMinutes: 30, allDay: false, freq: 'none', interval: 1, until: '', remindMinutes: '10', blocksBookings: true, notes: '', location: '' });

  const openItem = (itemId: string) => {
    if (itemId.startsWith('apt:')) {
      props.onOpenAppointment?.(itemId.slice(4));
      return;
    }
    const e = byId.get(itemId.split('@')[0]);
    if (!e) return;
    setDraft({
      id: e.id,
      source: e.source,
      title: e.title,
      kind: e.kind,
      date: e.date,
      start: e.start,
      durationMinutes: e.durationMinutes,
      allDay: e.allDay,
      freq: e.recurrence.freq,
      interval: e.recurrence.interval,
      until: e.recurrence.until ?? '',
      remindMinutes: e.remindMinutes === null ? '' : String(e.remindMinutes),
      blocksBookings: e.blocksBookings,
      notes: e.notes ?? '',
      location: e.location ?? '',
    });
  };

  const toEvent = (d: EventDraft) => ({
    title: d.title,
    kind: d.kind,
    date: d.date,
    start: d.start,
    durationMinutes: d.durationMinutes,
    allDay: d.allDay,
    recurrence: { freq: d.freq, interval: d.interval, until: d.until || undefined },
    remindMinutes: d.remindMinutes === '' ? null : Number(d.remindMinutes),
    blocksBookings: d.blocksBookings,
    notes: d.notes,
    location: d.location,
  });

  const saveDraft = async (d: EventDraft) => {
    if (await post('/api/calendar/personal', { action: 'upsert_event', id: d.id, event: toEvent(d) }, T('حُفظ.', 'Saved.'))) setDraft(null);
  };

  const removeDraft = async (d: EventDraft) => {
    if (!d.id) return;
    const note = d.source === 'google' ? T(' (سيعود عند المزامنة التالية إن بقي في Google)', ' (it returns on the next sync if it is still in Google)') : '';
    if (!window.confirm(T(`حذف «${d.title}»؟`, `Delete "${d.title}"?`) + note)) return;
    if (await post('/api/calendar/personal', { action: 'delete_event', id: d.id }, T('حُذف.', 'Deleted.'))) setDraft(null);
  };

  const moveEvent = (itemId: string, date: string, time: string) => {
    const e = byId.get(itemId.split('@')[0]);
    if (!e || e.source !== 'logos' || e.recurrence.freq !== 'none') return;
    void post('/api/calendar/personal', {
      action: 'upsert_event',
      id: e.id,
      event: { ...e, date, start: time, recurrence: e.recurrence },
    });
  };

  const setPrefs = (p: Record<string, unknown>) => void post('/api/calendar/personal', { action: 'set_google_preferences', ...p }, T('حُفظت الإعدادات.', 'Settings saved.'));

  const sync = async () => {
    setWorking(true);
    try {
      const res = await fetch('/api/calendar/google', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'sync' }) });
      const r = await res.json().catch(() => null);
      if (!res.ok || !r?.ok) {
        setMessage(r?.code === 'AUTH' ? T('سُحب الوصول من Google؛ أعد الربط.', 'Google access was withdrawn; connect again.') : r?.error || T('تعذّرت المزامنة.', 'Sync failed.'));
        void load();
        return;
      }
      apply(r);
      setMessage(
        T(
          `تمت المزامنة: ${r.imported.added} جديد، ${r.imported.updated} محدّث، ${r.imported.removed} محذوف؛ مواعيد مكتوبة ${r.appointments.written}.`,
          `Synced: ${r.imported.added} new, ${r.imported.updated} updated, ${r.imported.removed} removed; ${r.appointments.written} appointments written.`
        )
      );
    } finally {
      setWorking(false);
    }
  };

  const disconnect = async () => {
    if (!window.confirm(T('فصل تقويم Google؟ تُحذف الأحداث المستوردة من LOGOS (لا شيء يُحذف من Google).', 'Disconnect Google Calendar? Imported events are removed from LOGOS (nothing is deleted in Google).'))) return;
    await post('/api/calendar/google', { action: 'disconnect' }, T('فُصل تقويم Google.', 'Google Calendar disconnected.'));
  };

  const title =
    view === 'month'
      ? dayLabel(`${anchor.slice(0, 7)}-01`, isAr, { month: 'long', year: 'numeric' })
      : view === 'day'
        ? dayLabel(anchor, isAr, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })
        : `${dayLabel(range.from, isAr, { day: 'numeric', month: 'short' })} – ${dayLabel(range.to, isAr, { day: 'numeric', month: 'short', year: 'numeric' })}`;

  return (
    <div className="space-y-3" data-testid="my-calendar">
      <div className="logos-card space-y-3 p-3">
        <CalendarToolbar isAr={isAr} view={view} views={['day', 'week', 'month', 'agenda']} anchor={anchor} today={today} title={title} onView={setView} onAnchor={setAnchor}>
          <label className="inline-flex items-center gap-1 text-xs text-[var(--clinic-secondary)]">
            <input type="checkbox" checked={showAppointments} onChange={(e) => setShowAppointments(e.target.checked)} />
            {T('مواعيدي في العيادة', 'My clinic appointments')}
          </label>
          <button type="button" onClick={() => openNew(anchor)} className="logos-btn-primary inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-bold">
            <CalendarPlus className="h-3.5 w-3.5" />
            {T('حدث جديد', 'New event')}
          </button>
        </CalendarToolbar>
        <div className="flex flex-wrap gap-1.5 text-[10px] font-bold">
          {(Object.keys(KIND_STYLE) as EventKind[]).map((k) => (
            <span key={k} className="rounded-full px-2 py-0.5" style={{ background: KIND_STYLE[k].bg, color: KIND_STYLE[k].ink }}>
              {isAr ? KIND_STYLE[k].ar : KIND_STYLE[k].en}
            </span>
          ))}
          <span className="rounded-full px-2 py-0.5" style={{ background: GOOGLE_STYLE.bg, color: GOOGLE_STYLE.ink }}>
            Google
          </span>
          <span className="rounded-full border border-dashed border-slate-400 px-2 py-0.5 text-[var(--clinic-muted)]">{T('لا يمنع الحجز', 'Does not block bookings')}</span>
        </div>
        {(message || error) && (
          <div className={`flex items-center justify-between rounded-xl px-3 py-1.5 text-xs ${error ? 'bg-red-50 text-red-700' : 'bg-[var(--clinic-subtle)] text-[var(--clinic-ink)]'}`} role="status">
            <span>{error ?? message}</span>
            {!error && (
              <button type="button" onClick={() => setMessage(null)} aria-label={T('إغلاق', 'Close')}>
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
        )}
      </div>

      <div className="grid gap-3 xl:grid-cols-[1fr_280px]">
        <div className="min-w-0">
          {loading ? (
            <div className="logos-card p-6 text-center text-xs text-[var(--clinic-secondary)]">{T('جاري التحميل…', 'Loading…')}</div>
          ) : view === 'month' ? (
            <MonthGrid isAr={isAr} days={range.days} month={anchor.slice(0, 7)} today={today} items={items} onDay={(d) => { setAnchor(d); setView('day'); }} onItem={openItem} />
          ) : view === 'agenda' ? (
            <AgendaList isAr={isAr} days={range.days} items={items} today={today} onItem={openItem} empty={T('لا شيء في هذه الفترة.', 'Nothing in this period.')} />
          ) : (
            <TimeGrid isAr={isAr} days={range.days} items={items} today={today} nowMin={nowMin} onSlot={(d, t) => openNew(d, t)} onItem={openItem} onMove={moveEvent} />
          )}
        </div>

        <aside className="logos-card h-fit space-y-3 p-4 text-xs" data-testid="google-calendar-panel">
          <h3 className="text-sm font-black text-[var(--clinic-ink)]">{T('تقويم Google', 'Google Calendar')}</h3>
          {!google.connected ? (
            <>
              <p className="text-[var(--clinic-secondary)]">
                {T('اربط تقويمك لاستيراد أحداثك ومنع الحجز فوقها. تسجّل الدخول في صفحة Google نفسها؛ LOGOS لا يطلب كلمة مرورك ولا يحفظها.', 'Connect your calendar to import your events and keep bookings off them. You sign in on Google’s own page; LOGOS never asks for or stores your password.')}
              </p>
              {googleConfigured ? (
                <a href="/api/calendar/google/connect" className="logos-btn-primary inline-flex items-center gap-1 rounded-lg px-3 py-1.5 font-bold">
                  <Link2 className="h-3.5 w-3.5" />
                  {T('ربط تقويم Google', 'Connect Google Calendar')}
                </a>
              ) : (
                <p className="rounded-lg bg-[var(--clinic-subtle)] p-2 text-[var(--clinic-secondary)]">{T('لم يُعدّ مدير النظام ربط Google بعد.', 'Your administrator has not set up Google Calendar yet.')}</p>
              )}
            </>
          ) : (
            <>
              <p className="text-[var(--clinic-secondary)]">
                {T('مرتبط', 'Connected')}
                {google.email ? <span dir="ltr"> · {google.email}</span> : null}
              </p>
              <fieldset className="space-y-1">
                <legend className="mb-1 font-bold text-[var(--clinic-ink)]">{T('استيراد من التقاويم', 'Import from calendars')}</legend>
                {(google.calendars ?? []).map((c) => {
                  const on = (google.selectedCalendarIds ?? []).includes(c.id);
                  return (
                    <label key={c.id} className="flex items-center gap-2">
                      <input
                        type="checkbox"
                        checked={on}
                        disabled={working}
                        onChange={() => setPrefs({ selectedCalendarIds: on ? (google.selectedCalendarIds ?? []).filter((x) => x !== c.id) : [...(google.selectedCalendarIds ?? []), c.id] })}
                      />
                      <span className="truncate">{c.summary}</span>
                    </label>
                  );
                })}
              </fieldset>
              <label className="flex items-start gap-2">
                <input type="checkbox" className="mt-0.5" checked={Boolean(google.exportAppointments)} disabled={working} onChange={(e) => setPrefs({ exportAppointments: e.target.checked })} />
                <span>{T('إضافة مواعيدي في العيادة إلى تقويم Google', 'Add my clinic appointments to Google Calendar')}</span>
              </label>
              <label className="block font-bold text-[var(--clinic-ink)]">
                {T('ما يظهر في Google', 'What Google shows')}
                <select className="mt-1 w-full rounded-lg border border-[var(--clinic-border)] bg-[var(--clinic-card)] px-2 py-1 font-normal" value={google.privacy ?? 'busy'} disabled={working} onChange={(e) => setPrefs({ privacy: e.target.value })}>
                  <option value="busy">{T('«مشغول» فقط (موصى به)', '"Busy" only (recommended)')}</option>
                  <option value="details">{T('اسم المريض ونوع الزيارة', 'Patient name and visit kind')}</option>
                </select>
              </label>
              {google.privacy === 'details' && <p className="rounded-lg bg-amber-50 p-2 text-amber-800">{T('سيظهر اسم المريض في Google وعلى أي جهاز مرتبط بحسابك.', 'Patient names will appear in Google and on every device signed in to your account.')}</p>}
              <div className="flex gap-2">
                <button type="button" disabled={working} onClick={() => void sync()} className="logos-btn-primary inline-flex flex-1 items-center justify-center gap-1 rounded-lg py-1.5 font-bold">
                  <RefreshCw className={`h-3.5 w-3.5 ${working ? 'animate-spin' : ''}`} />
                  {T('مزامنة الآن', 'Sync now')}
                </button>
                <button type="button" disabled={working} onClick={() => void disconnect()} className="logos-btn-secondary inline-flex items-center gap-1 rounded-lg px-2 py-1.5 font-bold">
                  <Unlink className="h-3.5 w-3.5" />
                  {T('فصل', 'Disconnect')}
                </button>
              </div>
              {google.lastSyncAt && (
                <p className="text-[10px] text-[var(--clinic-secondary)]">
                  {T('آخر مزامنة', 'Last sync')}: <span dir="ltr">{new Date(google.lastSyncAt).toLocaleString(isAr ? 'ar' : 'en')}</span>
                  {google.lastSyncNote ? ` · ${google.lastSyncNote}` : ''}
                </p>
              )}
            </>
          )}
        </aside>
      </div>

      {draft && (
        <EventEditor isAr={isAr} draft={draft} working={working} onChange={setDraft} onCancel={() => setDraft(null)} onSave={() => void saveDraft(draft)} onDelete={() => void removeDraft(draft)} />
      )}
    </div>
  );
}

function EventEditor(props: { isAr: boolean; draft: EventDraft; working: boolean; onChange: (d: EventDraft) => void; onCancel: () => void; onSave: () => void; onDelete: () => void }) {
  const { isAr, draft: d } = props;
  const T = (ar: string, en: string) => (isAr ? ar : en);
  const set = (p: Partial<EventDraft>) => props.onChange({ ...d, ...p });
  const input = 'w-full rounded-lg border border-[var(--clinic-border)] bg-[var(--clinic-card)] px-2.5 py-1.5 text-xs font-normal';
  const lbl = 'text-[11px] font-bold text-[var(--clinic-secondary)]';
  return (
    <div className="glass-backdrop fixed inset-0 z-[60] flex items-center justify-center p-4" role="dialog" aria-modal="true" data-testid="event-editor">
      <form
        className="logos-card max-h-[90vh] w-full max-w-lg space-y-3 overflow-y-auto p-4"
        onSubmit={(e) => {
          e.preventDefault();
          props.onSave();
        }}
      >
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-black text-[var(--clinic-ink)]">{d.id ? T('تعديل', 'Edit') : T('حدث جديد', 'New event')}</h3>
          <button type="button" onClick={props.onCancel} aria-label={T('إغلاق', 'Close')}>
            <X className="h-4 w-4" />
          </button>
        </div>
        {d.source === 'google' && <p className="rounded-lg bg-blue-50 p-2 text-[11px] text-blue-800">{T('مستورد من Google: التعديل هنا لا يغيّر Google، والمزامنة التالية قد تستبدله.', 'Imported from Google: edits here do not change Google, and the next sync may replace them.')}</p>}
        <label className={`block ${lbl}`}>
          {T('العنوان', 'Title')}
          <input className={input} required maxLength={160} value={d.title} onChange={(e) => set({ title: e.target.value })} autoFocus />
        </label>
        <div className="grid grid-cols-2 gap-2">
          <label className={lbl}>
            {T('النوع', 'Type')}
            <select className={input} value={d.kind} onChange={(e) => set({ kind: e.target.value as EventKind, blocksBookings: e.target.value === 'note' ? false : d.blocksBookings })}>
              {(Object.keys(KIND_STYLE) as EventKind[]).map((k) => (
                <option key={k} value={k}>
                  {isAr ? KIND_STYLE[k].ar : KIND_STYLE[k].en}
                </option>
              ))}
            </select>
          </label>
          <label className={`${lbl} flex items-end gap-2 pb-1.5`}>
            <input type="checkbox" checked={d.allDay} onChange={(e) => set({ allDay: e.target.checked })} />
            {T('طوال اليوم', 'All day')}
          </label>
        </div>
        <div className="grid grid-cols-3 gap-2">
          <label className={lbl}>
            {T('التاريخ', 'Date')}
            <input type="date" required className={input} value={d.date} onChange={(e) => set({ date: e.target.value })} />
          </label>
          {!d.allDay && (
            <>
              <label className={lbl}>
                {T('البداية', 'Start')}
                <input type="time" required className={input} value={d.start} onChange={(e) => set({ start: e.target.value })} />
              </label>
              <label className={lbl}>
                {T('المدة (دقيقة)', 'Minutes')}
                <input type="number" min={5} max={1440} step={5} required className={input} value={d.durationMinutes} onChange={(e) => set({ durationMinutes: Number(e.target.value) })} />
              </label>
            </>
          )}
        </div>
        <div className="grid grid-cols-3 gap-2">
          <label className={lbl}>
            {T('التكرار', 'Repeat')}
            <select className={input} value={d.freq} onChange={(e) => set({ freq: e.target.value as RecurrenceFreq })}>
              <option value="none">{T('لا يتكرر', 'Does not repeat')}</option>
              <option value="daily">{T('يومياً', 'Daily')}</option>
              <option value="weekly">{T('أسبوعياً', 'Weekly')}</option>
              <option value="monthly">{T('شهرياً', 'Monthly')}</option>
            </select>
          </label>
          {d.freq !== 'none' && (
            <>
              <label className={lbl}>
                {T('كل', 'Every')}
                <input type="number" min={1} max={30} className={input} value={d.interval} onChange={(e) => set({ interval: Number(e.target.value) || 1 })} />
              </label>
              <label className={lbl}>
                {T('حتى', 'Until')}
                <input type="date" className={input} value={d.until} min={d.date} onChange={(e) => set({ until: e.target.value })} />
              </label>
            </>
          )}
        </div>
        <div className="grid grid-cols-2 gap-2">
          <label className={lbl}>
            {T('التنبيه', 'Notify')}
            <select className={input} value={d.remindMinutes} onChange={(e) => set({ remindMinutes: e.target.value })}>
              <option value="">{T('بدون', 'None')}</option>
              <option value="0">{T('عند البدء', 'At start')}</option>
              <option value="5">{T('قبل 5 دقائق', '5 min before')}</option>
              <option value="10">{T('قبل 10 دقائق', '10 min before')}</option>
              <option value="30">{T('قبل 30 دقيقة', '30 min before')}</option>
              <option value="60">{T('قبل ساعة', '1 hour before')}</option>
              <option value="1440">{T('قبل يوم', '1 day before')}</option>
            </select>
          </label>
          <label className={lbl}>
            {T('المكان', 'Location')}
            <input className={input} maxLength={200} value={d.location} onChange={(e) => set({ location: e.target.value })} />
          </label>
        </div>
        <label className="flex items-center gap-2 text-xs">
          <input type="checkbox" checked={d.blocksBookings} disabled={d.kind === 'note'} onChange={(e) => set({ blocksBookings: e.target.checked })} />
          {T('يمنع حجز المرضى في هذا الوقت (يظهر للاستقبال كـ«غير متاح» دون تفاصيل)', 'Keep patient bookings off this time (reception sees only "unavailable", no details)')}
        </label>
        <label className={`block ${lbl}`}>
          {T('ملاحظات', 'Notes')}
          <textarea rows={3} maxLength={2000} className={input} value={d.notes} onChange={(e) => set({ notes: e.target.value })} />
        </label>
        <div className="flex items-center justify-between gap-2">
          {d.id ? (
            <button type="button" disabled={props.working} onClick={props.onDelete} className="inline-flex items-center gap-1 rounded-lg px-2 py-1.5 text-xs font-bold text-red-600 hover:bg-red-50">
              <Trash2 className="h-3.5 w-3.5" />
              {T('حذف', 'Delete')}
            </button>
          ) : (
            <span />
          )}
          <div className="flex gap-2">
            <button type="button" onClick={props.onCancel} className="logos-btn-secondary rounded-lg px-3 py-1.5 text-xs font-bold">
              {T('إلغاء', 'Cancel')}
            </button>
            <button type="submit" disabled={props.working} className="logos-btn-primary rounded-lg px-3 py-1.5 text-xs font-bold">
              {props.working ? T('جاري الحفظ…', 'Saving…') : T('حفظ', 'Save')}
            </button>
          </div>
        </div>
      </form>
    </div>
  );
}

/**
 * Notifies the doctor of their own events at the chosen reminder time, while
 * LOGOS is open. Each occurrence is announced once per browser session.
 */
export function PersonalReminders({ isAr }: { isAr: boolean }) {
  const [toast, setToast] = useState<string | null>(null);
  useEffect(() => {
    let events: PersonalEvent[] = [];
    let stopped = false;
    const load = async () => {
      const r = await fetch('/api/calendar/personal', { cache: 'no-store' }).then((x) => (x.ok ? x.json() : null)).catch(() => null);
      if (Array.isArray(r?.events)) events = r.events;
    };
    const local = (d: Date) => new Date(d.getTime() - d.getTimezoneOffset() * 60_000).toISOString();
    const check = () => {
      if (stopped || !events.length) return;
      const now = new Date();
      const iso = local(now);
      const today = iso.slice(0, 10);
      const tomorrow = local(new Date(now.getTime() + 86_400_000)).slice(0, 10);
      const nowAbs = Math.floor(now.getTime() / 60_000) - now.getTimezoneOffset();
      const byId = new Map(events.map((e) => [e.id, e]));
      for (const o of expandOccurrences(events, today, tomorrow)) {
        const e = byId.get(o.eventId);
        if (!e || e.remindMinutes === null) continue;
        const at = o.startAbs - e.remindMinutes;
        // Fire within 5 minutes after the reminder time, never for past starts.
        if (nowAbs < at || nowAbs > at + 5 || nowAbs > o.startAbs) continue;
        const key = `logos-reminded:${e.id}@${o.date}:${e.remindMinutes}`;
        try {
          if (sessionStorage.getItem(key)) continue;
          sessionStorage.setItem(key, '1');
        } catch {
          /* storage unavailable: still show it */
        }
        const time = e.allDay ? '' : ` · ${e.start}`;
        const text = `${e.title}${time}`;
        setToast(text);
        if (typeof Notification !== 'undefined' && Notification.permission === 'granted') {
          try {
            new Notification(isAr ? 'تذكير LOGOS' : 'LOGOS reminder', { body: text, tag: key });
          } catch {
            /* some browsers allow notifications only from a service worker */
          }
        }
      }
    };
    void load().then(check);
    const poll = setInterval(() => void load(), 5 * 60_000);
    const tick = setInterval(check, 30_000);
    return () => {
      stopped = true;
      clearInterval(poll);
      clearInterval(tick);
    };
  }, [isAr]);

  if (!toast) return null;
  return (
    <div className="fixed bottom-4 start-4 z-[70] max-w-xs rounded-2xl bg-[var(--clinic-ink)] px-4 py-3 text-xs text-white shadow-xl" role="alert" data-testid="personal-reminder">
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="font-black">{isAr ? 'تذكير' : 'Reminder'}</p>
          <p className="mt-0.5">{toast}</p>
        </div>
        <button type="button" onClick={() => setToast(null)} aria-label={isAr ? 'إغلاق' : 'Close'}>
          <X className="h-3.5 w-3.5" />
        </button>
      </div>
    </div>
  );
}
