'use client';

// Loads and saves the signed-in doctor's own events and Google connection.
// Does nothing for roles without a personal calendar.

import { useCallback, useEffect, useState } from 'react';
import type { EventKind, PersonalEvent, RecurrenceFreq } from '@/lib/calendar/calendar';

export interface GoogleState {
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


export const EVENT_KINDS: Record<EventKind, { ar: string; en: string }> = {
  event: { ar: 'حدث', en: 'Event' },
  meeting: { ar: 'اجتماع', en: 'Meeting' },
  reminder: { ar: 'تذكير', en: 'Reminder' },
  note: { ar: 'ملاحظة', en: 'Note' },
};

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


export interface EventDraft {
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


export const draftOf = (e: PersonalEvent): EventDraft => ({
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

export type PersonalCalendar = ReturnType<typeof usePersonalCalendar>;

export function usePersonalCalendar({ isAr, enabled, initialResult, onMessage }: { isAr: boolean; enabled: boolean; initialResult?: string | null; onMessage: (text: string) => void }) {
  const T = (ar: string, en: string) => (isAr ? ar : en);
  const [events, setEvents] = useState<PersonalEvent[]>([]);
  const [google, setGoogle] = useState<GoogleState>({ connected: false });
  const [googleConfigured, setGoogleConfigured] = useState(false);
  const [loading, setLoading] = useState(enabled);
  const [error, setError] = useState<string | null>(null);
  const [working, setWorking] = useState(false);
  const setMessage = onMessage;

  // The answer after returning from Google's own page, said once.
  useEffect(() => {
    const r = initialResult ? RESULT_TEXT[initialResult] : undefined;
    if (r) onMessage(isAr ? r[0] : r[1]);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialResult]);

  const apply = (r: { events?: PersonalEvent[]; google?: GoogleState; googleConfigured?: boolean }) => {
    if (Array.isArray(r.events)) setEvents(r.events);
    if (r.google) setGoogle(r.google);
    if (typeof r.googleConfigured === 'boolean') setGoogleConfigured(r.googleConfigured);
  };

  const load = useCallback(async () => {
    if (!enabled) return;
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
  }, [isAr, enabled]);
  useEffect(() => {
    void load();
  }, [load]);


  const post = async (url: string, body: Record<string, unknown>, ok?: string) => {
    setWorking(true);
    try {
      const res = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }).catch(() => null);
      const r = await res?.json().catch(() => null);
      if (!res?.ok || !r?.ok) {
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

  const save = (d: EventDraft) => post('/api/calendar/personal', { action: 'upsert_event', id: d.id, event: toEvent(d) }, T('حُفظ.', 'Saved.'));

  const remove = async (d: EventDraft) => {
    if (!d.id) return false;
    const note = d.source === 'google' ? T(' (سيعود عند المزامنة التالية إن بقي في Google)', ' (it returns on the next sync if it is still in Google)') : '';
    if (!window.confirm(T(`حذف «${d.title}»؟`, `Delete "${d.title}"?`) + note)) return false;
    return post('/api/calendar/personal', { action: 'delete_event', id: d.id }, T('حُذف.', 'Deleted.'));
  };

  /** Moves or stretches one event that does not repeat. */
  const move = (e: PersonalEvent, to: { date: string; start: string; durationMinutes: number }) => post('/api/calendar/personal', { action: 'upsert_event', id: e.id, event: { ...e, ...to } });

  const setGooglePrefs = (p: Record<string, unknown>) => void post('/api/calendar/personal', { action: 'set_google_preferences', ...p }, T('حُفظت الإعدادات.', 'Settings saved.'));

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

  return { events, google, googleConfigured, loading, error, working, save, remove, move, setGooglePrefs, sync, disconnect };
}
