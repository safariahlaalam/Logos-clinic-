// Rules of the clinic calendar board: what each visit is (new, follow-up, see
// first...), the one line of clinical text it may show, the order patients are
// seen in, and the arithmetic of dragging, resizing and repeating. Pure functions.

import { addDays, dayNumber, fromAbs, occurrencesTouching, toAbs, hasSchedule, type ClinicSchedule } from '@/lib/scheduling/schedule';
import type { AppointmentQueueStatus, UnifiedAppointment } from '@/types/clinic-platform';

export type VisitCategory = 'priority' | 'new' | 'follow_up' | 'procedure' | 'lab';
export type BoardCategory = VisitCategory | 'mine' | 'google';

export const CATEGORY_NAMES: Record<BoardCategory, { ar: string; en: string }> = {
  priority: { ar: 'يُرى أولاً', en: 'See first' },
  new: { ar: 'مريض جديد', en: 'New patient' },
  follow_up: { ar: 'مراجعة', en: 'Follow-up' },
  procedure: { ar: 'إجراء', en: 'Procedure' },
  lab: { ar: 'تحاليل وأشعة', en: 'Lab and imaging' },
  mine: { ar: 'وقتي الخاص', en: 'My time' },
  google: { ar: 'Google', en: 'Google' },
};

/** A signed visit, as far as the calendar needs it. */
export interface PastVisit {
  id: string;
  patientId: string;
  appointmentId?: string;
  date: string;
  diagnosis?: string;
  chiefComplaint?: string;
}

export interface PatientHistory {
  /** Signed visits per patient, newest first. */
  visits: Map<string, PastVisit[]>;
  /** Completed or current-day appointments per patient, oldest first. */
  attended: Map<string, UnifiedAppointment[]>;
  /** What the doctor has written but not signed yet, per patient (empty for roles that may not read it). */
  draft: Map<string, { diagnosis: string; complaint: string }>;
}

export function buildHistory(appointments: UnifiedAppointment[], visits: PastVisit[], drafts: Array<{ patientId: string; chiefComplaint?: string; diagnosisPrimary?: string }>): PatientHistory {
  const byPatient = new Map<string, PastVisit[]>();
  for (const v of visits) byPatient.set(v.patientId, [...(byPatient.get(v.patientId) ?? []), v]);
  byPatient.forEach((list) => list.sort((a, b) => b.date.localeCompare(a.date)));
  const attended = new Map<string, UnifiedAppointment[]>();
  for (const a of appointments) if (a.status === 'completed') attended.set(a.patientId, [...(attended.get(a.patientId) ?? []), a]);
  attended.forEach((list) => list.sort((a, b) => a.appointmentDate.localeCompare(b.appointmentDate)));
  return {
    visits: byPatient,
    attended,
    draft: new Map(drafts.map((d) => [d.patientId, { diagnosis: d.diagnosisPrimary?.trim() ?? '', complaint: d.chiefComplaint?.trim() ?? '' }])),
  };
}

/** The visit this one continues: the patient's latest earlier one, if any. */
export function parentVisit(a: UnifiedAppointment, h: PatientHistory): { date: string; visitId?: string } | null {
  const signed = h.visits.get(a.patientId)?.find((v) => v.date < a.appointmentDate && v.appointmentId !== a.id);
  if (signed) return { date: signed.date, visitId: signed.id };
  const earlier = [...(h.attended.get(a.patientId) ?? [])].reverse().find((x) => x.id !== a.id && x.appointmentDate < a.appointmentDate);
  return earlier ? { date: earlier.appointmentDate } : null;
}

/** A newcomer has never been seen here, whatever kind of visit was chosen when booking. */
export const isNewcomer = (a: UnifiedAppointment, h: PatientHistory): boolean => a.visitKind !== 'follow_up' && parentVisit(a, h) === null;

export function categoryOf(a: UnifiedAppointment, h: PatientHistory): VisitCategory {
  if (a.priority) return 'priority';
  if (a.visitKind === 'procedure') return 'procedure';
  if (a.visitKind === 'lab_radiology_only') return 'lab';
  return isNewcomer(a, h) ? 'new' : 'follow_up';
}

/**
 * The single clinical line of a card: the diagnosis when there is one, else the
 * complaint. Newcomers have none. The history passed in already holds only what
 * the signed-in role may read, so reception gets no line unless the doctor allows it.
 */
export function clinicalLine(a: UnifiedAppointment, h: PatientHistory): { label: 'Dx' | 'CC'; text: string } | null {
  if (isNewcomer(a, h)) return null;
  const visits = h.visits.get(a.patientId) ?? [];
  const own = visits.find((v) => v.appointmentId === a.id);
  const dx = own?.diagnosis?.trim() || visits.find((v) => v.date <= a.appointmentDate && v.diagnosis?.trim())?.diagnosis?.trim() || h.draft.get(a.patientId)?.diagnosis;
  if (dx) return { label: 'Dx', text: dx };
  const cc = own?.chiefComplaint?.trim() || h.draft.get(a.patientId)?.complaint || visits.find((v) => v.chiefComplaint?.trim())?.chiefComplaint?.trim();
  return cc ? { label: 'CC', text: cc } : null;
}

/** A name nobody across the desk can read: the first letter of each of the first two names. */
export const shieldedName = (name: string): string =>
  name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((w) => `${Array.from(w)[0] ?? ''}.`)
    .join(' ');

/* ------------------------------ who is seen next ------------------------------ */

const OUT: AppointmentQueueStatus[] = ['cancelled', 'no_show', 'postponed'];
const dayOf = (a: Pick<UnifiedAppointment, 'shiftDate' | 'appointmentDate'>) => a.shiftDate ?? a.appointmentDate;

/** Calling order. The number handed to the patient (queueNumber) never changes; seeOrder moves them within the day. */
type Placed = Pick<UnifiedAppointment, 'queueNumber' | 'seeOrder'>;
export const bySeeOrder = (a: Placed, b: Placed): number =>
  (a.seeOrder ?? a.queueNumber) - (b.seeOrder ?? b.queueNumber) || a.queueNumber - b.queueNumber;

/** The day's patients in the order they will be seen. */
export function dayQueue(appointments: UnifiedAppointment[], day: string): UnifiedAppointment[] {
  return appointments.filter((a) => dayOf(a) === day && !OUT.includes(a.status)).sort(bySeeOrder);
}

/** Positions (1, 2, 3...) of the day's patients, as shown on the cards. */
export function queuePositions(appointments: UnifiedAppointment[], day: string): Map<string, number> {
  return new Map(dayQueue(appointments, day).map((a, i) => [a.id, i + 1]));
}

export function moveInList(ids: string[], id: string, to: number): string[] {
  const rest = ids.filter((x) => x !== id);
  if (rest.length === ids.length) return ids;
  rest.splice(Math.max(0, Math.min(rest.length, to)), 0, id);
  return rest;
}

/* ------------------------------ drag, resize, repeat ------------------------------ */

export const snapTo = (minute: number, step: number): number => Math.round(minute / step) * step;

export interface Span {
  date: string;
  startMin: number;
  endMin: number;
}

/** Where a card lands: snapped, the same length, and inside the day. */
export function movedSpan(from: Span, date: string, rawStart: number, step: number): Span {
  const length = from.endMin - from.startMin;
  const startMin = Math.max(0, Math.min(1440 - Math.min(length, 1440), snapTo(rawStart, step)));
  return { date, startMin, endMin: startMin + length };
}

/** A card pulled by its lower edge: snapped, at least one step (and 5 minutes) long, at most 8 hours. */
export function resizedSpan(from: Span, rawEnd: number, step: number): Span {
  const least = Math.max(5, step);
  const endMin = Math.max(from.startMin + least, Math.min(1440, from.startMin + 480, snapTo(rawEnd, step)));
  return { ...from, endMin };
}

export type RepeatFreq = 'weekly' | 'monthly' | 'days';
export const MAX_REPEATS = 26;

/** The dates after the first one. A monthly visit on the 31st uses the last day of shorter months. */
export function repeatDates(first: string, freq: RepeatFreq, interval: number, count: number): string[] {
  const n = Math.max(0, Math.min(MAX_REPEATS, Math.round(count)));
  const every = Math.max(1, Math.min(365, Math.round(interval)));
  if (dayNumber(first) === null) return [];
  return Array.from({ length: n }, (_, i) => {
    const k = (i + 1) * every;
    if (freq !== 'monthly') return addDays(first, freq === 'weekly' ? 7 * k : k);
    const [y, m, d] = first.split('-').map(Number);
    const last = new Date(Date.UTC(y, m - 1 + k + 1, 0));
    const day = Math.min(d, last.getUTCDate());
    return `${last.toISOString().slice(0, 8)}${String(day).padStart(2, '0')}`;
  });
}

export type SeriesScope = 'one' | 'following' | 'all';
const FIXED: AppointmentQueueStatus[] = ['completed', 'cancelled', 'no_show', 'in_consultation'];

/** The visits of a series that a change reaches. Visits already held or cancelled never move. */
export function seriesMembers(appointments: UnifiedAppointment[], target: UnifiedAppointment, scope: SeriesScope): UnifiedAppointment[] {
  if (scope === 'one' || !target.seriesId) return [target];
  const at = toAbs(target.appointmentDate, target.scheduledTime) ?? 0;
  return appointments
    .filter(
      (a) =>
        a.seriesId === target.seriesId &&
        (a.id === target.id || !FIXED.includes(a.status)) &&
        (scope === 'all' || (toAbs(a.appointmentDate, a.scheduledTime) ?? 0) >= at)
    )
    .sort((a, b) => (toAbs(a.appointmentDate, a.scheduledTime) ?? 0) - (toAbs(b.appointmentDate, b.scheduledTime) ?? 0));
}

/* ------------------------------ working hours ------------------------------ */

/** Minutes of a day outside every shift, for shading. Empty when the clinic has not set its hours. */
export function closedSpans(schedule: ClinicSchedule | undefined, date: string): Array<[number, number]> {
  if (!hasSchedule(schedule)) return [];
  const start = toAbs(date, '00:00')!;
  const open = occurrencesTouching(schedule, date)
    .map((o): [number, number] => [Math.max(0, o.startAbs - start), Math.min(1440, o.endAbs - start)])
    .filter(([s, e]) => e > s)
    .sort((a, b) => a[0] - b[0]);
  const out: Array<[number, number]> = [];
  let at = 0;
  for (const [s, e] of open) {
    if (s > at) out.push([at, s]);
    at = Math.max(at, e);
  }
  if (at < 1440) out.push([at, 1440]);
  return out;
}

/** Hours worth showing: the shifts of these days and everything booked on them. */
export function shownHours(schedule: ClinicSchedule | undefined, days: string[], spans: Span[]): { from: number; to: number } {
  let from = 7 * 60;
  let to = 22 * 60;
  if (hasSchedule(schedule)) {
    const opens = days.flatMap((d) => {
      const base = toAbs(d, '00:00')!;
      return occurrencesTouching(schedule, d).map((o) => [Math.max(0, o.startAbs - base), Math.min(1440, o.endAbs - base)]);
    });
    if (opens.length) {
      from = Math.min(...opens.map((o) => o[0])) - 60;
      to = Math.max(...opens.map((o) => o[1])) + 60;
    }
  }
  for (const s of spans) {
    from = Math.min(from, s.startMin);
    to = Math.max(to, s.endMin);
  }
  return { from: Math.max(0, Math.floor(from / 60)), to: Math.min(24, Math.ceil(to / 60)) };
}

/** "GMT+3" for the clock this device shows, which is also the clinic's. */
export function zoneLabel(offsetMinutes: number): string {
  const sign = offsetMinutes < 0 ? '−' : '+';
  const abs = Math.abs(offsetMinutes);
  return `GMT${sign}${Math.floor(abs / 60)}${abs % 60 ? `:${String(abs % 60).padStart(2, '0')}` : ''}`;
}

export const addMinutes = (date: string, minute: number): { date: string; time: string } => fromAbs(toAbs(date, '00:00')! + minute);
