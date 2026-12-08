// Clinic schedule: weekly shifts (a shift may run past midnight), closures,
// one-off extra shifts, slot length and capacity. Pure functions only: callers
// pass "now" and the appointments, so every rule is testable without a clock.
//
// Times are clinic-local wall-clock times. Internally a moment is an absolute
// minute count: days since 1970-01-01 * 1440 + minutes into the day. An
// appointment keeps its real calendar date and time, so a 01:00 visit in a
// shift that started at 20:00 the evening before is stored on the next date.

export type Weekday = 0 | 1 | 2 | 3 | 4 | 5 | 6; // 0 = Sunday

export interface ScheduleShift {
  id: string;
  weekday: Weekday;
  /** HH:mm. When end <= start the shift ends on the next day. */
  start: string;
  end: string;
  slotMinutes: number;
  /** Most patients in one occurrence of the shift. Defaults to the number of slots. */
  capacity?: number;
  label?: string;
}

export interface ScheduleExtraShift {
  id: string;
  /** Day the shift starts, YYYY-MM-DD. */
  date: string;
  start: string;
  end: string;
  slotMinutes: number;
  capacity?: number;
  label?: string;
}

export interface ScheduleClosure {
  id: string;
  /** Inclusive range of shift start dates that are closed. */
  from: string;
  to: string;
  reason?: string;
}

export interface ClinicSchedule {
  weekly: ScheduleShift[];
  closures: ScheduleClosure[];
  extraShifts: ScheduleExtraShift[];
  updatedAt?: string;
}

/** One real occurrence of a shift on a given start date. */
export interface ShiftOccurrence {
  shiftId: string;
  /** Start date of the occurrence (YYYY-MM-DD). */
  date: string;
  start: string;
  end: string;
  startAbs: number;
  endAbs: number;
  slotMinutes: number;
  capacity: number;
  label?: string;
  extra: boolean;
  overnight: boolean;
}

/** Only these fields are needed from an appointment. */
export interface ScheduledItem {
  id: string;
  appointmentDate: string;
  scheduledTime: string;
  status: string;
  arrivedAt?: string;
}

export type BookingCheck =
  | { ok: true; occurrence: ShiftOccurrence; slotIndex: number }
  | {
      ok: false;
      code: 'INVALID_TIME' | 'CLOSED' | 'OUTSIDE_SHIFT' | 'OFF_GRID' | 'SLOT_TAKEN' | 'SHIFT_FULL' | 'IN_PAST';
      closure?: ScheduleClosure;
      occurrence?: ShiftOccurrence;
    };

export interface FreeSlot {
  date: string;
  time: string;
  shiftId: string;
  shiftDate: string;
  label?: string;
}

export class ScheduleError extends Error {
  constructor(public code: 'INVALID_SCHEDULE', message: string) {
    super(message);
    this.name = 'ScheduleError';
  }
}

export const isScheduleError = (e: unknown): e is ScheduleError => e instanceof ScheduleError;

const DAY = 1440;
const TIME_RE = /^([01]\d|2[0-3]):([0-5]\d)$/;
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const ID_RE = /^[A-Za-z0-9_-]{1,60}$/;
/** Statuses that no longer hold a place in the shift. */
const RELEASED = new Set(['postponed', 'cancelled', 'no_show']);
/** Statuses of a booking whose patient has not come in yet. */
const NOT_ARRIVED = new Set(['scheduled', 'delayed']);
export const MAX_SHIFTS = 42;
export const MAX_CLOSURES = 200;
export const MAX_EXTRA = 200;

export const emptySchedule = (): ClinicSchedule => ({ weekly: [], closures: [], extraShifts: [] });

export const hasSchedule = (s: ClinicSchedule | undefined | null): s is ClinicSchedule =>
  !!s && (s.weekly.length > 0 || s.extraShifts.length > 0);

export function timeToMinutes(t: string): number | null {
  const m = TIME_RE.exec(t);
  return m ? Number(m[1]) * 60 + Number(m[2]) : null;
}

export function minutesToTime(min: number): string {
  const m = ((min % DAY) + DAY) % DAY;
  return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
}

export function dayNumber(date: string): number | null {
  if (!DATE_RE.test(date)) return null;
  const t = Date.UTC(Number(date.slice(0, 4)), Number(date.slice(5, 7)) - 1, Number(date.slice(8, 10)));
  const back = new Date(t).toISOString().slice(0, 10);
  return back === date ? Math.round(t / 86_400_000) : null;
}

export function dateFromDayNumber(n: number): string {
  return new Date(n * 86_400_000).toISOString().slice(0, 10);
}

export function addDays(date: string, days: number): string {
  const n = dayNumber(date);
  if (n === null) throw new ScheduleError('INVALID_SCHEDULE', `Invalid date ${date}`);
  return dateFromDayNumber(n + days);
}

export function weekdayOf(date: string): Weekday {
  const n = dayNumber(date);
  if (n === null) throw new ScheduleError('INVALID_SCHEDULE', `Invalid date ${date}`);
  // 1970-01-01 was a Thursday (4).
  return (((n + 4) % 7) + 7) % 7 as Weekday;
}

export function toAbs(date: string, time: string): number | null {
  const d = dayNumber(date);
  const t = timeToMinutes(time);
  return d === null || t === null ? null : d * DAY + t;
}

export function fromAbs(abs: number): { date: string; time: string } {
  return { date: dateFromDayNumber(Math.floor(abs / DAY)), time: minutesToTime(abs) };
}

const span = (start: number, end: number) => (end > start ? end - start : end + DAY - start);
const slotCount = (len: number, slot: number) => Math.floor(len / slot);

function occurrence(
  src: { id: string; start: string; end: string; slotMinutes: number; capacity?: number; label?: string },
  date: string,
  extra: boolean
): ShiftOccurrence {
  const s = timeToMinutes(src.start)!;
  const e = timeToMinutes(src.end)!;
  const len = span(s, e);
  const startAbs = dayNumber(date)! * DAY + s;
  const slots = slotCount(len, src.slotMinutes);
  return {
    shiftId: src.id,
    date,
    start: src.start,
    end: src.end,
    startAbs,
    endAbs: startAbs + len,
    slotMinutes: src.slotMinutes,
    capacity: Math.min(slots, src.capacity ?? slots),
    label: src.label,
    extra,
    overnight: e <= s,
  };
}

export function closureOn(schedule: ClinicSchedule, date: string): ScheduleClosure | undefined {
  return schedule.closures.find((c) => c.from <= date && date <= c.to);
}

/** Shifts that start on this date (closed days give none). */
export function occurrencesStartingOn(schedule: ClinicSchedule, date: string): ShiftOccurrence[] {
  if (closureOn(schedule, date)) return [];
  const wd = weekdayOf(date);
  return [
    ...schedule.weekly.filter((s) => s.weekday === wd).map((s) => occurrence(s, date, false)),
    ...schedule.extraShifts.filter((x) => x.date === date).map((x) => occurrence(x, date, true)),
  ].sort((a, b) => a.startAbs - b.startAbs);
}

/** Every occurrence that covers part of this calendar date, including an overnight shift from the day before. */
export function occurrencesTouching(schedule: ClinicSchedule, date: string): ShiftOccurrence[] {
  const dayStart = dayNumber(date)! * DAY;
  const prev = occurrencesStartingOn(schedule, addDays(date, -1)).filter((o) => o.endAbs > dayStart);
  return [...prev, ...occurrencesStartingOn(schedule, date)];
}

/** The occurrence a moment falls in (start inclusive, end exclusive). */
export function occurrenceAt(schedule: ClinicSchedule, abs: number): ShiftOccurrence | undefined {
  return occurrencesTouching(schedule, dateFromDayNumber(Math.floor(abs / DAY))).find(
    (o) => abs >= o.startAbs && abs < o.endAbs
  );
}

function itemAbs(item: ScheduledItem): number | null {
  return toAbs(item.appointmentDate, item.scheduledTime);
}

/** Appointments that still hold a place in this occurrence. */
export function bookedIn(occ: ShiftOccurrence, items: ScheduledItem[], excludeId?: string): number[] {
  const out: number[] = [];
  for (const it of items) {
    if (it.id === excludeId || RELEASED.has(it.status)) continue;
    const a = itemAbs(it);
    if (a !== null && a >= occ.startAbs && a < occ.endAbs) out.push(a);
  }
  return out;
}

const slotIndexOf = (occ: ShiftOccurrence, abs: number) => Math.floor((abs - occ.startAbs) / occ.slotMinutes);

/**
 * Can a patient be booked at this date and time? Off-grid times (a walk-in at
 * 16:07) occupy the slot they fall in and count towards capacity.
 */
export function checkBooking(
  schedule: ClinicSchedule,
  items: ScheduledItem[],
  date: string,
  time: string,
  opts: { excludeId?: string; nowAbs?: number; allowOffGrid?: boolean } = {}
): BookingCheck {
  const abs = toAbs(date, time);
  if (abs === null) return { ok: false, code: 'INVALID_TIME' };
  if (opts.nowAbs !== undefined && abs < opts.nowAbs) return { ok: false, code: 'IN_PAST' };
  const occ = occurrenceAt(schedule, abs);
  if (!occ) {
    // Closed if a closure covers the day this moment would have belonged to.
    const closure = closureOn(schedule, date) ?? closureOn(schedule, addDays(date, -1));
    if (closure) {
      const open = occurrencesTouching({ ...schedule, closures: [] }, date).some((o) => abs >= o.startAbs && abs < o.endAbs);
      if (open) return { ok: false, code: 'CLOSED', closure };
    }
    return { ok: false, code: 'OUTSIDE_SHIFT' };
  }
  const idx = slotIndexOf(occ, abs);
  if (idx >= slotCount(occ.endAbs - occ.startAbs, occ.slotMinutes)) return { ok: false, code: 'OUTSIDE_SHIFT', occurrence: occ };
  if (!opts.allowOffGrid && (abs - occ.startAbs) % occ.slotMinutes !== 0) return { ok: false, code: 'OFF_GRID', occurrence: occ };
  const booked = bookedIn(occ, items, opts.excludeId);
  if (booked.some((b) => slotIndexOf(occ, b) === idx)) return { ok: false, code: 'SLOT_TAKEN', occurrence: occ };
  if (booked.length >= occ.capacity) return { ok: false, code: 'SHIFT_FULL', occurrence: occ };
  return { ok: true, occurrence: occ, slotIndex: idx };
}

/** Next free slots from a moment onwards, in time order. */
export function findFreeSlots(
  schedule: ClinicSchedule,
  items: ScheduledItem[],
  afterAbs: number,
  opts: { limit?: number; horizonDays?: number; excludeId?: string } = {}
): FreeSlot[] {
  const limit = Math.max(1, Math.min(200, opts.limit ?? 8));
  const horizon = Math.max(1, Math.min(366, opts.horizonDays ?? 60));
  const out: FreeSlot[] = [];
  const firstDay = Math.floor(afterAbs / DAY) - 1; // include an overnight shift from the day before
  for (let d = firstDay; d <= firstDay + horizon && out.length < limit; d++) {
    for (const occ of occurrencesStartingOn(schedule, dateFromDayNumber(d))) {
      if (occ.endAbs <= afterAbs) continue;
      const booked = bookedIn(occ, items, opts.excludeId);
      let free = occ.capacity - booked.length;
      if (free <= 0) continue;
      const taken = new Set(booked.map((b) => slotIndexOf(occ, b)));
      const n = slotCount(occ.endAbs - occ.startAbs, occ.slotMinutes);
      for (let i = 0; i < n && free > 0 && out.length < limit; i++) {
        const abs = occ.startAbs + i * occ.slotMinutes;
        if (abs < afterAbs || taken.has(i)) continue;
        const { date, time } = fromAbs(abs);
        out.push({ date, time, shiftId: occ.shiftId, shiftDate: occ.date, label: occ.label });
        free--;
      }
    }
  }
  return out;
}

/** Capacity and bookings for each shift that starts on a date (for the reception overview). */
export function dayLoad(schedule: ClinicSchedule, items: ScheduledItem[], date: string) {
  return occurrencesStartingOn(schedule, date).map((occ) => ({
    occurrence: occ,
    booked: bookedIn(occ, items).length,
    capacity: occ.capacity,
  }));
}

/* ------------------------------ validation ------------------------------ */

function text(v: unknown, max: number): string {
  return typeof v === 'string' ? v.replace(/[\u0000-\u001f\u007f]+/g, ' ').trim().slice(0, max) : '';
}

function shiftFields(raw: Record<string, unknown>, where: string) {
  const bad = (m: string): never => {
    throw new ScheduleError('INVALID_SCHEDULE', `${where}: ${m}`);
  };
  const id = text(raw.id, 60);
  if (!ID_RE.test(id)) bad('invalid id');
  const start = text(raw.start, 5);
  const end = text(raw.end, 5);
  const s = timeToMinutes(start);
  const e = timeToMinutes(end);
  if (s === null || e === null) bad('times must be HH:mm');
  if (s === e) bad('start and end cannot be the same time');
  const slotMinutes = Number(raw.slotMinutes);
  if (!Number.isInteger(slotMinutes) || slotMinutes < 5 || slotMinutes > 240) bad('slot length must be 5–240 minutes');
  const len = span(s as number, e as number);
  const slots = slotCount(len, slotMinutes);
  if (slots < 1) bad('shift is shorter than one slot');
  let capacity: number | undefined;
  if (raw.capacity !== undefined && raw.capacity !== null && raw.capacity !== '') {
    capacity = Number(raw.capacity);
    if (!Number.isInteger(capacity) || capacity < 1) bad('capacity must be a whole number of at least 1');
    if ((capacity as number) > slots) bad(`capacity cannot exceed the ${slots} slots in the shift`);
  }
  const label = text(raw.label, 40) || undefined;
  return { id, start, end, slotMinutes, ...(capacity !== undefined ? { capacity } : {}), ...(label ? { label } : {}) };
}

function overlaps(a: ShiftOccurrence, b: ShiftOccurrence) {
  return a.startAbs < b.endAbs && b.startAbs < a.endAbs;
}

/** Validates a schedule from a client. Throws ScheduleError with a readable message. */
export function normalizeSchedule(raw: unknown): ClinicSchedule {
  const bad = (m: string): never => {
    throw new ScheduleError('INVALID_SCHEDULE', m);
  };
  if (!raw || typeof raw !== 'object') bad('Schedule data is missing.');
  const r = raw as Record<string, unknown>;
  const weeklyRaw = Array.isArray(r.weekly) ? r.weekly : [];
  const closuresRaw = Array.isArray(r.closures) ? r.closures : [];
  const extraRaw = Array.isArray(r.extraShifts) ? r.extraShifts : [];
  if (weeklyRaw.length > MAX_SHIFTS) bad(`At most ${MAX_SHIFTS} weekly shifts.`);
  if (closuresRaw.length > MAX_CLOSURES) bad(`At most ${MAX_CLOSURES} closures.`);
  if (extraRaw.length > MAX_EXTRA) bad(`At most ${MAX_EXTRA} extra shifts.`);

  const ids = new Set<string>();
  const unique = (id: string) => {
    if (ids.has(id)) bad(`Duplicate id ${id}.`);
    ids.add(id);
  };

  const weekly: ScheduleShift[] = weeklyRaw.map((x, i) => {
    const o = (x ?? {}) as Record<string, unknown>;
    const weekday = Number(o.weekday);
    if (!Number.isInteger(weekday) || weekday < 0 || weekday > 6) bad(`Weekly shift ${i + 1}: weekday must be 0–6.`);
    const f = shiftFields(o, `Weekly shift ${i + 1}`);
    unique(f.id);
    return { ...f, weekday: weekday as Weekday };
  });

  const extraShifts: ScheduleExtraShift[] = extraRaw.map((x, i) => {
    const o = (x ?? {}) as Record<string, unknown>;
    const date = text(o.date, 10);
    if (dayNumber(date) === null) bad(`Extra shift ${i + 1}: invalid date.`);
    const f = shiftFields(o, `Extra shift ${i + 1}`);
    unique(f.id);
    return { ...f, date };
  });

  const closures: ScheduleClosure[] = closuresRaw.map((x, i) => {
    const o = (x ?? {}) as Record<string, unknown>;
    const id = text(o.id, 60);
    if (!ID_RE.test(id)) bad(`Closure ${i + 1}: invalid id.`);
    unique(id);
    const from = text(o.from, 10);
    const to = text(o.to, 10) || from;
    if (dayNumber(from) === null || dayNumber(to) === null) bad(`Closure ${i + 1}: invalid date.`);
    if (to < from) bad(`Closure ${i + 1}: end date is before start date.`);
    if ((dayNumber(to) as number) - (dayNumber(from) as number) > 366) bad(`Closure ${i + 1}: at most one year.`);
    const reason = text(o.reason, 120) || undefined;
    return { id, from, to, ...(reason ? { reason } : {}) };
  });

  const schedule: ClinicSchedule = { weekly, closures, extraShifts };
  const base = { ...schedule, closures: [] };

  // Weekly shifts must not overlap, including an overnight shift running into the next day.
  // 2023-01-01 was a Sunday: check one reference week plus the spill into the following Sunday.
  const refStart = '2023-01-01';
  const ref: ShiftOccurrence[] = [];
  for (let d = 0; d < 8; d++) ref.push(...occurrencesStartingOn({ ...base, extraShifts: [] }, addDays(refStart, d)));
  for (let i = 0; i < ref.length; i++)
    for (let j = i + 1; j < ref.length; j++)
      if (ref[i].shiftId !== ref[j].shiftId && overlaps(ref[i], ref[j])) bad(`Shifts overlap: ${describe(ref[i])} and ${describe(ref[j])}.`);

  // Extra shifts must not overlap each other or the weekly shifts around their date.
  for (const x of extraShifts) {
    const occ = occurrence(x, x.date, true);
    const around = [addDays(x.date, -1), x.date, addDays(x.date, 1)].flatMap((d) => occurrencesStartingOn(base, d));
    for (const o of around) if (o.shiftId !== x.id && overlaps(occ, o)) bad(`Extra shift on ${x.date} overlaps ${describe(o)}.`);
  }
  return schedule;
}

const WD = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
function describe(o: ShiftOccurrence) {
  return `${o.extra ? o.date : WD[weekdayOf(o.date)]} ${o.start}–${o.end}`;
}

/**
 * Future bookings that the new schedule would leave outside any shift or on a
 * closed day. Patients already at the clinic (arrived, waiting, in the room)
 * are not included. Saving is allowed; the list lets the clinic postpone them
 * deliberately.
 */
export function orphanedBy(schedule: ClinicSchedule, items: ScheduledItem[], nowAbs: number): ScheduledItem[] {
  return items.filter((it) => {
    if (RELEASED.has(it.status) || it.arrivedAt || !NOT_ARRIVED.has(it.status)) return false;
    const a = itemAbs(it);
    return a !== null && a >= nowAbs && !occurrenceAt(schedule, a);
  });
}

/** Thrown by the store when a booking breaks the schedule (mapped to HTTP 409). */
export class BookingRejectedError extends Error {
  constructor(public code: Exclude<BookingCheck, { ok: true }>['code'], public closureReason?: string) {
    super(`Booking rejected: ${code}`);
    this.name = 'BookingRejectedError';
  }
}

// Checked by name too: in development a hot reload can leave the store and the
// route holding different copies of the class.
export const isBookingRejected = (e: unknown): e is BookingRejectedError =>
  e instanceof BookingRejectedError || (e instanceof Error && e.name === 'BookingRejectedError');

/** Clinic-local "now" as an absolute minute (server or browser clock). */
export function localNowAbs(now: Date = new Date()): number {
  const date = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
  return dayNumber(date)! * DAY + now.getHours() * 60 + now.getMinutes();
}

/**
 * A booking may still take the slot that started a little while ago (the
 * patient is at the desk); anything earlier is in the past.
 */
export const PAST_GRACE_MINUTES = 15;
