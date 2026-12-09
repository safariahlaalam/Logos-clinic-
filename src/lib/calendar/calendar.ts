// Calendars: a doctor's personal events and the clinic's patient appointments,
// on one time line. Pure functions; times are clinic-local wall-clock times,
// handled as absolute minutes like the clinic schedule.

import { addDays, dayNumber, fromAbs, toAbs, weekdayOf, type ClinicSchedule, occurrenceAt } from '@/lib/scheduling/schedule';
import type { AppointmentQueueStatus, UnifiedAppointment } from '@/types/clinic-platform';

export type EventKind = 'event' | 'reminder' | 'meeting' | 'note';
export type RecurrenceFreq = 'none' | 'daily' | 'weekly' | 'monthly';

export interface PersonalEvent {
  id: string;
  title: string;
  kind: EventKind;
  /** YYYY-MM-DD of the first occurrence. */
  date: string;
  /** HH:mm; ignored for all-day events. */
  start: string;
  durationMinutes: number;
  allDay: boolean;
  notes?: string;
  location?: string;
  recurrence: { freq: RecurrenceFreq; interval: number; until?: string };
  /** Minutes before the start to notify; null for none. */
  remindMinutes: number | null;
  /** Shown to the clinic's booking as "doctor unavailable" (never the title). */
  blocksBookings: boolean;
  source: 'logos' | 'google';
  /** For events imported from Google Calendar. */
  googleId?: string;
  googleCalendarId?: string;
  updatedAt: string;
}

/** One concrete occurrence of an event, or a busy block. */
export interface Occurrence {
  eventId: string;
  date: string;
  startAbs: number;
  endAbs: number;
}

export class CalendarError extends Error {
  constructor(public code: 'INVALID' | 'NOT_FOUND' | 'FORBIDDEN' | 'CONFLICT', message: string) {
    super(message);
    this.name = 'CalendarError';
  }
}

// Checked by name too: in development the shared store and a route can hold
// different copies of the class.
export const isCalendarError = (e: unknown): e is CalendarError =>
  e instanceof CalendarError || (e instanceof Error && e.name === 'CalendarError');

export const MAX_EVENTS = 2000;
const MAX_OCCURRENCES = 1500;
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const TIME_RE = /^([01]\d|2[0-3]):[0-5]\d$/;
const KINDS: EventKind[] = ['event', 'reminder', 'meeting', 'note'];
const FREQS: RecurrenceFreq[] = ['none', 'daily', 'weekly', 'monthly'];

const clean = (v: unknown, max: number) => (typeof v === 'string' ? v.replace(/[\u0000-\u001f]/g, ' ').trim().slice(0, max) : '');

/** Validates an event sent by a client. Throws CalendarError('INVALID'). */
export function normalizeEventInput(raw: unknown, now: string, id: string): PersonalEvent {
  const r = (raw ?? {}) as Record<string, unknown>;
  const title = clean(r.title, 160);
  if (!title) throw new CalendarError('INVALID', 'A title is required.');
  const date = typeof r.date === 'string' && DATE_RE.test(r.date) && dayNumber(r.date) !== null ? r.date : '';
  if (!date) throw new CalendarError('INVALID', 'A valid date is required.');
  const allDay = r.allDay === true;
  const start = typeof r.start === 'string' && TIME_RE.test(r.start) ? r.start : allDay ? '00:00' : '';
  if (!start) throw new CalendarError('INVALID', 'A valid start time is required.');
  const duration = allDay ? 1440 : Math.round(Number(r.durationMinutes));
  if (!Number.isFinite(duration) || duration < 5 || duration > 1440) throw new CalendarError('INVALID', 'Duration must be 5 minutes to 24 hours.');
  const rec = (r.recurrence ?? {}) as Record<string, unknown>;
  const freq = FREQS.includes(rec.freq as RecurrenceFreq) ? (rec.freq as RecurrenceFreq) : 'none';
  const interval = Math.min(30, Math.max(1, Math.round(Number(rec.interval) || 1)));
  const until = typeof rec.until === 'string' && DATE_RE.test(rec.until) ? rec.until : undefined;
  if (until && until < date) throw new CalendarError('INVALID', 'The repeat end date is before the first date.');
  const remind = r.remindMinutes === null || r.remindMinutes === undefined || r.remindMinutes === '' ? null : Math.round(Number(r.remindMinutes));
  if (remind !== null && (!Number.isFinite(remind) || remind < 0 || remind > 10080)) throw new CalendarError('INVALID', 'Reminder must be 0 to 7 days before.');
  const kind = KINDS.includes(r.kind as EventKind) ? (r.kind as EventKind) : 'event';
  return {
    id,
    title,
    kind,
    date,
    start,
    durationMinutes: duration,
    allDay,
    notes: clean(r.notes, 2000) || undefined,
    location: clean(r.location, 200) || undefined,
    recurrence: { freq, interval, ...(until ? { until } : {}) },
    remindMinutes: remind,
    // Notes block nothing; everything else blocks bookings unless turned off.
    blocksBookings: kind === 'note' ? false : r.blocksBookings !== false,
    source: 'logos',
    updatedAt: now,
  };
}

function addMonths(date: string, months: number): string | null {
  const [y, m, d] = date.split('-').map(Number);
  const total = y * 12 + (m - 1) + months;
  const ny = Math.floor(total / 12);
  const nm = (total % 12) + 1;
  const last = new Date(Date.UTC(ny, nm, 0)).getUTCDate();
  // A monthly event on the 31st skips months without one.
  if (d > last) return null;
  return `${String(ny).padStart(4, '0')}-${String(nm).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
}

/** Occurrences of the events that overlap [fromDate, toDate] (inclusive dates). */
export function expandOccurrences(events: PersonalEvent[], fromDate: string, toDate: string): Occurrence[] {
  const fromAbs = toAbs(fromDate, '00:00');
  const toAbsEnd = toAbs(addDays(toDate, 1), '00:00');
  if (fromAbs === null || toAbsEnd === null) return [];
  const out: Occurrence[] = [];
  for (const e of events) {
    const push = (date: string) => {
      const s = toAbs(date, e.allDay ? '00:00' : e.start);
      if (s === null) return;
      const end = s + (e.allDay ? 1440 : e.durationMinutes);
      if (end > fromAbs && s < toAbsEnd) out.push({ eventId: e.id, date, startAbs: s, endAbs: end });
    };
    const { freq, interval, until } = e.recurrence;
    if (freq === 'none') {
      push(e.date);
      continue;
    }
    const last = until && until < toDate ? until : toDate;
    if (freq === 'monthly') {
      for (let i = 0; i < 600 && out.length < MAX_OCCURRENCES; i += interval) {
        const d = addMonths(e.date, i);
        if (d === null) continue;
        if (d > last) break;
        if (addDays(d, 1) >= fromDate) push(d);
      }
      continue;
    }
    const step = freq === 'daily' ? interval : 7 * interval;
    // Jump close to the window instead of walking from the first date.
    const firstDay = dayNumber(e.date)!;
    const fromDay = dayNumber(fromDate)! - 1;
    const skip = fromDay > firstDay ? Math.floor((fromDay - firstDay) / step) : 0;
    for (let d = addDays(e.date, skip * step); d <= last && out.length < MAX_OCCURRENCES; d = addDays(d, step)) push(d);
  }
  return out.sort((a, b) => a.startAbs - b.startAbs);
}

/* ------------------------------ appointments ------------------------------ */

export const DEFAULT_APPOINTMENT_MINUTES = 15;
const INACTIVE: AppointmentQueueStatus[] = ['cancelled', 'no_show', 'postponed'];

/** How long an appointment lasts: its own duration, else the schedule slot, else 15 minutes. */
export function appointmentMinutes(a: Pick<UnifiedAppointment, 'appointmentDate' | 'scheduledTime' | 'durationMinutes'>, schedule?: ClinicSchedule): number {
  if (a.durationMinutes && a.durationMinutes > 0) return a.durationMinutes;
  const abs = toAbs(a.appointmentDate, a.scheduledTime);
  const occ = schedule && abs !== null ? occurrenceAt(schedule, abs) : undefined;
  return occ?.slotMinutes ?? DEFAULT_APPOINTMENT_MINUTES;
}

export function appointmentInterval(a: UnifiedAppointment, schedule?: ClinicSchedule): { startAbs: number; endAbs: number } | null {
  const s = toAbs(a.appointmentDate, a.scheduledTime);
  if (s === null) return null;
  return { startAbs: s, endAbs: s + appointmentMinutes(a, schedule) };
}

export interface BusyBlock {
  startAbs: number;
  endAbs: number;
  /** Whose calendar it comes from (a display name); never the event's title. */
  owner: string;
}

export interface Conflict {
  kind: 'appointment' | 'doctor_busy';
  /** The other appointment, for 'appointment'. */
  appointmentId?: string;
  owner?: string;
  startAbs: number;
  endAbs: number;
}

/**
 * What a booking from start to end would clash with: other active
 * appointments of the same practitioner (or any, when either has none), and
 * blocks of personal time.
 */
export function findConflicts(input: {
  appointments: UnifiedAppointment[];
  busy: BusyBlock[];
  date: string;
  time: string;
  durationMinutes: number;
  practitioner?: string;
  excludeId?: string;
  schedule?: ClinicSchedule;
}): Conflict[] {
  const s = toAbs(input.date, input.time);
  if (s === null) return [];
  const e = s + input.durationMinutes;
  const mine = (input.practitioner ?? '').trim().toLowerCase();
  const out: Conflict[] = [];
  for (const a of input.appointments) {
    if (a.id === input.excludeId || INACTIVE.includes(a.status)) continue;
    const theirs = (a.practitioner ?? '').trim().toLowerCase();
    if (mine && theirs && mine !== theirs) continue;
    const iv = appointmentInterval(a, input.schedule);
    if (iv && iv.startAbs < e && s < iv.endAbs) out.push({ kind: 'appointment', appointmentId: a.id, ...iv });
  }
  for (const b of input.busy) {
    // Personal time of another practitioner does not block this one.
    if (mine && b.owner.trim().toLowerCase() !== mine) continue;
    if (b.startAbs < e && s < b.endAbs) out.push({ kind: 'doctor_busy', owner: b.owner, startAbs: b.startAbs, endAbs: b.endAbs });
  }
  return out;
}

/** Busy blocks from personal events that block bookings (titles left out). */
export function busyBlocks(events: PersonalEvent[], owner: string, fromDate: string, toDate: string): BusyBlock[] {
  return expandOccurrences(
    events.filter((e) => e.blocksBookings && e.kind !== 'note'),
    fromDate,
    toDate
  ).map((o) => ({ startAbs: o.startAbs, endAbs: o.endAbs, owner }));
}

/* ------------------------------ views ------------------------------ */

export type CalendarView = 'day' | 'week' | 'month' | 'agenda';

/** The dates a view shows around an anchor date. Weeks start on Saturday (as in Iraq) unless told otherwise. */
export function viewRange(view: CalendarView, anchor: string, weekStartsOn = 6): { from: string; to: string; days: string[] } {
  if (view === 'day') return { from: anchor, to: anchor, days: [anchor] };
  const startOfWeek = (d: string) => addDays(d, -((weekdayOf(d) - weekStartsOn + 7) % 7));
  if (view === 'week') {
    const from = startOfWeek(anchor);
    const days = Array.from({ length: 7 }, (_, i) => addDays(from, i));
    return { from, to: days[6], days };
  }
  if (view === 'agenda') {
    const days = Array.from({ length: 14 }, (_, i) => addDays(anchor, i));
    return { from: anchor, to: days[13], days };
  }
  const first = `${anchor.slice(0, 7)}-01`;
  const from = startOfWeek(first);
  const days = Array.from({ length: 42 }, (_, i) => addDays(from, i));
  return { from, to: days[41], days };
}

export function shiftAnchor(view: CalendarView, anchor: string, dir: 1 | -1): string {
  if (view === 'day') return addDays(anchor, dir);
  if (view === 'week') return addDays(anchor, 7 * dir);
  if (view === 'agenda') return addDays(anchor, 14 * dir);
  return addMonths(`${anchor.slice(0, 7)}-01`, dir) ?? anchor;
}

export const absToTime = (abs: number) => fromAbs(abs).time;

/** Status colours, shared by the calendar and its legend. */
export const STATUS_STYLE: Record<AppointmentQueueStatus, { ar: string; en: string; bg: string; ink: string }> = {
  scheduled: { ar: 'مجدول', en: 'Scheduled', bg: '#dbeafe', ink: '#1d4ed8' },
  arrived: { ar: 'سُجّل الحضور', en: 'Checked in', bg: '#cffafe', ink: '#0e7490' },
  waiting: { ar: 'في الانتظار', en: 'Waiting', bg: '#e0e7ff', ink: '#4338ca' },
  in_consultation: { ar: 'في المعاينة', en: 'In consultation', bg: '#ede9fe', ink: '#6d28d9' },
  delayed: { ar: 'متأخر', en: 'Delayed', bg: '#fef3c7', ink: '#b45309' },
  postponed: { ar: 'مؤجل', en: 'Postponed', bg: '#f1f5f9', ink: '#475569' },
  completed: { ar: 'مكتمل', en: 'Completed', bg: '#dcfce7', ink: '#15803d' },
  cancelled: { ar: 'ملغى', en: 'Cancelled', bg: '#fee2e2', ink: '#b91c1c' },
  no_show: { ar: 'لم يحضر', en: 'No-show', bg: '#ffe4e6', ink: '#be123c' },
};

/** A scheduled visit the patient confirmed has its own colour. */
export const CONFIRMED_STYLE = { ar: 'مؤكد', en: 'Confirmed', bg: '#ccfbf1', ink: '#0f766e' };

export function appointmentStyle(a: Pick<UnifiedAppointment, 'status' | 'confirmedAt'>) {
  return a.status === 'scheduled' && a.confirmedAt ? CONFIRMED_STYLE : STATUS_STYLE[a.status];
}

/* ------------------------------ Google Calendar ------------------------------ */

export type ExternalPrivacy = 'busy' | 'details';

/**
 * What a clinic appointment looks like in an external calendar. By default
 * only "Busy": no patient name, phone or reason leaves the clinic.
 */
export function externalEventFor(a: UnifiedAppointment, privacy: ExternalPrivacy, minutes: number, clinicName: string) {
  const end = fromAbs(toAbs(a.appointmentDate, a.scheduledTime)! + minutes);
  return {
    summary: privacy === 'details' ? `${a.patientName} — ${clinicName}` : 'Busy',
    description: privacy === 'details' ? `${a.visitKind}${a.notes ? `\n${a.notes}` : ''}` : '',
    start: { date: a.appointmentDate, time: a.scheduledTime },
    end,
    visibility: 'private' as const,
    transparency: 'opaque' as const,
    logosAppointmentId: a.id,
  };
}

/** A Google event, as the sync reads it. */
export interface ExternalEvent {
  id: string;
  calendarId: string;
  summary?: string;
  description?: string;
  location?: string;
  status?: string;
  start: { date?: string; dateTime?: string };
  end: { date?: string; dateTime?: string };
  /** Set on events LOGOS wrote itself. */
  logosAppointmentId?: string;
  transparency?: string;
}

/**
 * Merges imported Google events into the personal events: one record per
 * Google event (updated in place), events LOGOS exported are skipped so an
 * appointment never comes back as a duplicate, and imported events deleted in
 * Google are removed. Times are read in the clinic's offset (minutes east of UTC).
 */
export function mergeImported(
  existing: PersonalEvent[],
  incoming: ExternalEvent[],
  calendarIds: string[],
  offsetMinutes: number,
  now: string
): { events: PersonalEvent[]; added: number; updated: number; removed: number } {
  const keep = existing.filter((e) => e.source !== 'google' || !calendarIds.includes(e.googleCalendarId ?? ''));
  const old = new Map(existing.filter((e) => e.source === 'google').map((e) => [`${e.googleCalendarId}|${e.googleId}`, e]));
  let added = 0;
  let updated = 0;
  const imported: PersonalEvent[] = [];
  for (const g of incoming) {
    if (g.logosAppointmentId || g.status === 'cancelled') continue;
    const s = readGoogleTime(g.start, offsetMinutes);
    const e = readGoogleTime(g.end, offsetMinutes);
    if (!s || !e) continue;
    const allDay = Boolean(g.start.date);
    const startAbs = toAbs(s.date, s.time)!;
    const endAbs = toAbs(e.date, e.time)!;
    const duration = Math.min(1440, Math.max(5, endAbs - startAbs));
    const key = `${g.calendarId}|${g.id}`;
    const prev = old.get(key);
    const ev: PersonalEvent = {
      id: prev?.id ?? `gev-${hash(key)}`,
      title: clean(g.summary, 160) || 'Busy',
      kind: 'event',
      date: s.date,
      start: allDay ? '00:00' : s.time,
      durationMinutes: allDay ? 1440 : duration,
      allDay,
      notes: clean(g.description, 2000) || undefined,
      location: clean(g.location, 200) || undefined,
      recurrence: { freq: 'none', interval: 1 },
      remindMinutes: prev?.remindMinutes ?? null,
      // "Free" events in Google do not block clinic bookings.
      blocksBookings: prev?.blocksBookings ?? g.transparency !== 'transparent',
      source: 'google',
      googleId: g.id,
      googleCalendarId: g.calendarId,
      updatedAt: now,
    };
    if (prev) updated++;
    else added++;
    imported.push(ev);
  }
  const seen = new Set(imported.map((e) => `${e.googleCalendarId}|${e.googleId}`));
  const removed = [...old.keys()].filter((k) => calendarIds.includes(k.split('|')[0]) && !seen.has(k)).length;
  return { events: [...keep, ...imported].slice(0, MAX_EVENTS), added, updated, removed };
}

function readGoogleTime(t: { date?: string; dateTime?: string }, offsetMinutes: number): { date: string; time: string } | null {
  if (t.date && DATE_RE.test(t.date)) return { date: t.date, time: '00:00' };
  if (!t.dateTime) return null;
  const ms = Date.parse(t.dateTime);
  if (!Number.isFinite(ms)) return null;
  const local = new Date(ms + offsetMinutes * 60_000).toISOString();
  return { date: local.slice(0, 10), time: local.slice(11, 16) };
}

function hash(s: string): string {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return (h >>> 0).toString(36);
}
