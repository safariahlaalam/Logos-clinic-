'use client';

// The doctor's own time: the event form, the Google Calendar panel and the
// reminders shown while LOGOS is open. Reception never reaches these (the API
// refuses).

import React, { useEffect, useState } from 'react';
import { Link2, RefreshCw, Trash2, Unlink, X } from 'lucide-react';
import { expandOccurrences, type EventKind, type PersonalEvent, type RecurrenceFreq } from '@/lib/calendar/calendar';
import { EVENT_KINDS, type EventDraft, type PersonalCalendar } from './usePersonalCalendar';

export function EventForm(props: { isAr: boolean; draft: EventDraft; working: boolean; onChange: (d: EventDraft) => void; onCancel: () => void; onSave: () => void; onDelete: () => void }) {
  const { isAr, draft: d } = props;
  const T = (ar: string, en: string) => (isAr ? ar : en);
  const set = (p: Partial<EventDraft>) => props.onChange({ ...d, ...p });
  const input = 'glass-input mt-1 w-full px-3 py-2 text-sm font-medium';
  const lbl = 'text-xs font-semibold text-[var(--text-soft)]';
  return (
      <form
        className="space-y-3"
        data-testid="event-editor"
        onSubmit={(e) => {
          e.preventDefault();
          props.onSave();
        }}
      >
        {d.source === 'google' && <p className="rounded-xl bg-[var(--clinic-subtle)] p-3 text-xs text-[var(--text-soft)]">{T('مستورد من Google: التعديل هنا لا يغيّر Google، والمزامنة التالية قد تستبدله.', 'Imported from Google: edits here do not change Google, and the next sync may replace them.')}</p>}
        <label className={`block ${lbl}`}>
          {T('العنوان', 'Title')}
          <input className={input} required maxLength={160} value={d.title} onChange={(e) => set({ title: e.target.value })} data-autofocus />
        </label>
        <div className="grid grid-cols-2 gap-2">
          <label className={lbl}>
            {T('النوع', 'Type')}
            <select className={input} value={d.kind} onChange={(e) => set({ kind: e.target.value as EventKind, blocksBookings: e.target.value === 'note' ? false : d.blocksBookings })}>
              {(Object.keys(EVENT_KINDS) as EventKind[]).map((k) => (
                <option key={k} value={k}>
                  {isAr ? EVENT_KINDS[k].ar : EVENT_KINDS[k].en}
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
        <label className="flex items-start gap-2 text-sm">
          <input type="checkbox" checked={d.blocksBookings} disabled={d.kind === 'note'} onChange={(e) => set({ blocksBookings: e.target.checked })} />
          {T('يمنع حجز المرضى في هذا الوقت (يظهر للاستقبال كـ«غير متاح» دون تفاصيل)', 'Keep patient bookings off this time (reception sees only "unavailable", no details)')}
        </label>
        <label className={`block ${lbl}`}>
          {T('ملاحظات', 'Notes')}
          <textarea rows={3} maxLength={2000} className={input} value={d.notes} onChange={(e) => set({ notes: e.target.value })} />
        </label>
        <div className="flex items-center justify-between gap-2">
          {d.id ? (
            <button type="button" disabled={props.working} onClick={props.onDelete} className="inline-flex items-center gap-1 rounded-xl px-2 py-2 text-sm font-semibold text-[var(--status-critical)]">
              <Trash2 className="h-3.5 w-3.5" />
              {T('حذف', 'Delete')}
            </button>
          ) : (
            <span />
          )}
          <div className="flex gap-2">
            <button type="button" onClick={props.onCancel} className="logos-btn-secondary px-4 py-2 text-sm font-semibold">
              {T('إلغاء', 'Cancel')}
            </button>
            <button type="submit" disabled={props.working} className="logos-btn-primary px-4 py-2 text-sm font-semibold">
              {props.working ? T('جاري الحفظ…', 'Saving…') : T('حفظ', 'Save')}
            </button>
          </div>
        </div>
      </form>
  );
}

export function GooglePanel({ isAr, cal }: { isAr: boolean; cal: PersonalCalendar }) {
  const T = (ar: string, en: string) => (isAr ? ar : en);
  const { google, googleConfigured, working } = cal;
  return (
    <div className="space-y-3 text-sm" data-testid="google-calendar-panel">
      {!google.connected ? (
        <>
          <p className="text-[var(--clinic-secondary)]">
            {T('اربط تقويمك لاستيراد أحداثك ومنع الحجز فوقها. تسجّل الدخول في صفحة Google نفسها؛ LOGOS لا يطلب كلمة مرورك ولا يحفظها.', 'Connect your calendar to import your events and keep bookings off them. You sign in on Google’s own page; LOGOS never asks for or stores your password.')}
          </p>
          {googleConfigured ? (
            <a href="/api/calendar/google/connect" className="logos-btn-primary inline-flex items-center gap-1 px-4 py-2 font-semibold">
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
                    onChange={() => cal.setGooglePrefs({ selectedCalendarIds: on ? (google.selectedCalendarIds ?? []).filter((x) => x !== c.id) : [...(google.selectedCalendarIds ?? []), c.id] })}
                  />
                  <span className="truncate">{c.summary}</span>
                </label>
              );
            })}
          </fieldset>
          <label className="flex items-start gap-2">
            <input type="checkbox" className="mt-0.5" checked={Boolean(google.exportAppointments)} disabled={working} onChange={(e) => cal.setGooglePrefs({ exportAppointments: e.target.checked })} />
            <span>{T('إضافة مواعيدي في العيادة إلى تقويم Google', 'Add my clinic appointments to Google Calendar')}</span>
          </label>
          <label className="block font-bold text-[var(--clinic-ink)]">
            {T('ما يظهر في Google', 'What Google shows')}
            <select className="mt-1 w-full rounded-lg border border-[var(--clinic-border)] bg-[var(--clinic-card)] px-2 py-1 font-normal" value={google.privacy ?? 'busy'} disabled={working} onChange={(e) => cal.setGooglePrefs({ privacy: e.target.value })}>
              <option value="busy">{T('«مشغول» فقط (موصى به)', '"Busy" only (recommended)')}</option>
              <option value="details">{T('اسم المريض ونوع الزيارة', 'Patient name and visit kind')}</option>
            </select>
          </label>
          {google.privacy === 'details' && <p className="rounded-xl bg-[var(--alert-warning-soft)] p-3 text-[var(--text-strong)]">{T('سيظهر اسم المريض في Google وعلى أي جهاز مرتبط بحسابك.', 'Patient names will appear in Google and on every device signed in to your account.')}</p>}
          <div className="flex gap-2">
            <button type="button" disabled={working} onClick={() => void cal.sync()} className="logos-btn-primary inline-flex flex-1 items-center justify-center gap-1 py-2 font-semibold">
              <RefreshCw className={`h-3.5 w-3.5 ${working ? 'animate-spin' : ''}`} />
              {T('مزامنة الآن', 'Sync now')}
            </button>
            <button type="button" disabled={working} onClick={() => void cal.disconnect()} className="logos-btn-secondary inline-flex items-center gap-1 px-3 py-2 font-semibold">
              <Unlink className="h-3.5 w-3.5" />
              {T('فصل', 'Disconnect')}
            </button>
          </div>
          {google.lastSyncAt && (
            <p className="text-xs text-[var(--clinic-secondary)]">
              {T('آخر مزامنة', 'Last sync')}: <span dir="ltr">{new Date(google.lastSyncAt).toLocaleString(isAr ? 'ar' : 'en')}</span>
              {google.lastSyncNote ? ` · ${google.lastSyncNote}` : ''}
            </p>
          )}
        </>
      )}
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
    <div className="fixed bottom-4 start-4 z-[70] max-w-xs rounded-2xl bg-[var(--clinic-ink)] px-4 py-3 text-sm text-[var(--clinic-card)] shadow-xl" role="alert" data-testid="personal-reminder">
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
