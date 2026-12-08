// Bulk postponement: choose which bookings move (a day, one shift, a time
// range, or unfinished bookings from earlier days), plan where each one goes,
// and check a plan again on the server before it is applied. Pure functions.
//
// Bookings keep their order. With a schedule each booking takes the next free
// slot; without one they keep their time on the chosen day.

import {
  addDays,
  checkBooking,
  findFreeSlots,
  hasSchedule,
  toAbs,
  type ClinicSchedule,
  type ScheduledItem,
} from '@/lib/scheduling/schedule';

export interface MovableItem extends ScheduledItem {
  queueNumber: number;
  shiftId?: string;
  shiftDate?: string;
}

export type PostponeScope =
  | { kind: 'day'; date: string }
  | { kind: 'shift'; date: string; shiftId: string }
  | { kind: 'range'; date: string; from: string; to: string }
  | { kind: 'stale'; today: string };

export type PostponeTarget =
  /** Next free slots from the start of this date (schedule required). */
  | { mode: 'next_free'; fromDate: string }
  /** Only this date: next free slots that day with a schedule, the same time without one. */
  | { mode: 'day'; date: string };

export interface PlannedMove {
  appointmentId: string;
  from: { date: string; time: string };
  to: { date: string; time: string } | null;
}

export class PostponeError extends Error {
  constructor(public code: 'INVALID_POSTPONE' | 'STALE_PLAN', message: string, public details?: unknown) {
    super(message);
    this.name = 'PostponeError';
  }
}

// Checked by name too: in development a hot reload can leave the store and the
// route holding different copies of the class.
export const isPostponeError = (e: unknown): e is PostponeError =>
  e instanceof PostponeError || (e instanceof Error && e.name === 'PostponeError');

/** Patients not yet seen can be moved; those in the room, done, cancelled or already postponed cannot. */
export const MOVABLE = new Set(['scheduled', 'arrived', 'waiting', 'delayed']);
export const MAX_MOVES = 300;
const TIME_RE = /^([01]\d|2[0-3]):[0-5]\d$/;
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

const businessDay = (a: MovableItem) => a.shiftDate ?? a.appointmentDate;

const order = (a: MovableItem, b: MovableItem) =>
  businessDay(a).localeCompare(businessDay(b)) ||
  (toAbs(a.appointmentDate, a.scheduledTime) ?? 0) - (toAbs(b.appointmentDate, b.scheduledTime) ?? 0) ||
  a.queueNumber - b.queueNumber;

/** Bookings covered by a scope, in the order they will be re-booked. */
export function selectAffected<T extends MovableItem>(items: T[], scope: PostponeScope): T[] {
  const movable = items.filter((a) => MOVABLE.has(a.status));
  let picked: T[];
  switch (scope.kind) {
    case 'day':
      picked = movable.filter((a) => businessDay(a) === scope.date);
      break;
    case 'shift':
      picked = movable.filter((a) => businessDay(a) === scope.date && a.shiftId === scope.shiftId);
      break;
    case 'range': {
      // Times are on the business day; a range like 22:00–01:00 runs past midnight.
      const start = toAbs(scope.date, scope.from);
      let end = toAbs(scope.date, scope.to);
      if (start === null || end === null) return [];
      if (end <= start) end += 1440;
      picked = movable.filter((a) => {
        const t = toAbs(a.appointmentDate, a.scheduledTime);
        return t !== null && t >= start && t < end;
      });
      break;
    }
    case 'stale':
      picked = movable.filter((a) => businessDay(a) < scope.today);
      break;
  }
  return [...picked].sort(order);
}

/**
 * Where each booking would go. Slots are filled in order; the bookings being
 * moved do not block slots (they are leaving), earlier moves in the plan do.
 */
export function planPostponement(
  schedule: ClinicSchedule | undefined,
  items: MovableItem[],
  affected: MovableItem[],
  target: PostponeTarget,
  nowAbs: number
): PlannedMove[] {
  const moving = new Set(affected.map((a) => a.id));
  const occupied: ScheduledItem[] = items.filter((a) => !moving.has(a.id));
  const withSchedule = hasSchedule(schedule);
  const out: PlannedMove[] = [];

  for (const a of affected) {
    const from = { date: a.appointmentDate, time: a.scheduledTime };
    let to: { date: string; time: string } | null = null;

    if (!withSchedule) {
      // No schedule: keep the time on the chosen day (next_free has nothing to search).
      if (target.mode === 'day') {
        const abs = toAbs(target.date, a.scheduledTime);
        if (abs !== null && abs >= nowAbs) to = { date: target.date, time: a.scheduledTime };
      }
    } else {
      const startDate = target.mode === 'day' ? target.date : target.fromDate;
      const startAbs = Math.max(nowAbs, toAbs(startDate, '00:00') ?? nowAbs);
      // Only shifts that start on the chosen date (day) or on/after it (next_free).
      // The search also returns the after-midnight end of the previous night's
      // shift, which may be the very shift being cleared, so those are skipped.
      // 400 covers the most slots one overnight shift can hold (24 h / 5 min).
      const candidates = findFreeSlots(schedule, occupied, startAbs, {
        limit: 400,
        horizonDays: target.mode === 'day' ? 1 : 120,
      });
      const slot = candidates.find((s) => (target.mode === 'day' ? s.shiftDate === startDate : s.shiftDate >= startDate));
      if (slot) to = { date: slot.date, time: slot.time };
    }

    if (to) occupied.push({ id: a.id, appointmentDate: to.date, scheduledTime: to.time, status: 'scheduled' });
    out.push({ appointmentId: a.id, from, to });
  }
  return out;
}

export interface PostponeRequest {
  reason: string;
  moves: Array<{ appointmentId: string; date: string; time: string }>;
}

/** Validates the client's request shape (the plan itself is re-checked by validateMoves). */
export function normalizePostponeRequest(raw: unknown): PostponeRequest {
  const bad = (m: string): never => {
    throw new PostponeError('INVALID_POSTPONE', m);
  };
  if (!raw || typeof raw !== 'object') bad('Postponement data is missing.');
  const r = raw as Record<string, unknown>;
  const reason = typeof r.reason === 'string' ? r.reason.replace(/[\u0000-\u001f\u007f]+/g, ' ').trim().slice(0, 200) : '';
  if (reason.length < 3) bad('A reason of at least 3 characters is required.');
  if (!Array.isArray(r.moves) || r.moves.length === 0) bad('Nothing to move.');
  const list = r.moves as unknown[];
  if (list.length > MAX_MOVES) bad(`At most ${MAX_MOVES} bookings at once.`);
  const seen = new Set<string>();
  const moves = list.map((m, i) => {
    const o = (m ?? {}) as Record<string, unknown>;
    const appointmentId = typeof o.appointmentId === 'string' ? o.appointmentId.slice(0, 80) : '';
    const date = typeof o.date === 'string' ? o.date : '';
    const time = typeof o.time === 'string' ? o.time : '';
    if (!appointmentId) bad(`Move ${i + 1}: appointment is missing.`);
    if (seen.has(appointmentId)) bad(`Move ${i + 1}: appointment listed twice.`);
    seen.add(appointmentId);
    if (!DATE_RE.test(date) || !TIME_RE.test(time) || toAbs(date, time) === null) bad(`Move ${i + 1}: invalid date or time.`);
    return { appointmentId, date, time };
  });
  return { reason, moves };
}

/**
 * Server-side check of a plan against the current data: every booking must
 * still be movable, every target must be free and inside the schedule (if
 * any) and not in the past. Returns the problems; empty means safe to apply.
 */
export function validateMoves(
  schedule: ClinicSchedule | undefined,
  items: MovableItem[],
  moves: PostponeRequest['moves'],
  nowAbs: number
): Array<{ appointmentId: string; code: string }> {
  const byId = new Map(items.map((a) => [a.id, a]));
  const moving = new Set(moves.map((m) => m.appointmentId));
  const occupied: ScheduledItem[] = items.filter((a) => !moving.has(a.id));
  const problems: Array<{ appointmentId: string; code: string }> = [];
  const withSchedule = hasSchedule(schedule);

  for (const m of moves) {
    const a = byId.get(m.appointmentId);
    if (!a) {
      problems.push({ appointmentId: m.appointmentId, code: 'NOT_FOUND' });
      continue;
    }
    if (!MOVABLE.has(a.status)) {
      problems.push({ appointmentId: m.appointmentId, code: 'NOT_MOVABLE' });
      continue;
    }
    if (a.appointmentDate === m.date && a.scheduledTime === m.time) {
      problems.push({ appointmentId: m.appointmentId, code: 'SAME_TIME' });
      continue;
    }
    if (withSchedule) {
      const check = checkBooking(schedule, occupied, m.date, m.time, { nowAbs });
      if (!check.ok) {
        problems.push({ appointmentId: m.appointmentId, code: check.code });
        continue;
      }
    } else if ((toAbs(m.date, m.time) ?? 0) < nowAbs) {
      problems.push({ appointmentId: m.appointmentId, code: 'IN_PAST' });
      continue;
    }
    occupied.push({ id: m.appointmentId, appointmentDate: m.date, scheduledTime: m.time, status: 'scheduled' });
  }
  return problems;
}

/** Default start for "next free": the day after the affected period. */
export function defaultFromDate(scope: PostponeScope): string {
  return scope.kind === 'stale' ? scope.today : addDays(scope.date, 1);
}
