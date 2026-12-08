import { describe, expect, it } from 'vitest';
import { normalizeSchedule, toAbs } from '@/lib/scheduling/schedule';
import {
  defaultFromDate,
  normalizePostponeRequest,
  planPostponement,
  selectAffected,
  validateMoves,
  type MovableItem,
} from '@/lib/scheduling/postpone';

// 2026-12-10 Thursday, 2026-12-11 Friday, 2026-12-12 Saturday.
const THU = '2026-12-10';
const FRI = '2026-12-11';
const SAT = '2026-12-12';
const NOW = toAbs('2026-12-09', '12:00')!;

const schedule = normalizeSchedule({
  weekly: [
    { id: 'thu-eve', weekday: 4, start: '16:00', end: '17:00', slotMinutes: 15 },
    { id: 'thu-night', weekday: 4, start: '22:00', end: '01:00', slotMinutes: 30 },
    { id: 'sat-eve', weekday: 6, start: '16:00', end: '17:00', slotMinutes: 15 },
  ],
});

let q = 0;
const apt = (id: string, date: string, time: string, extra: Partial<MovableItem> = {}): MovableItem => ({
  id,
  appointmentDate: date,
  scheduledTime: time,
  status: 'scheduled',
  queueNumber: ++q,
  ...extra,
});

describe('selectAffected', () => {
  const items = [
    apt('a', THU, '16:30', { shiftId: 'thu-eve' }),
    apt('b', THU, '16:00', { shiftId: 'thu-eve' }),
    apt('n', FRI, '00:30', { shiftId: 'thu-night', shiftDate: THU }),
    apt('room', THU, '16:15', { status: 'in_consultation', shiftId: 'thu-eve' }),
    apt('done', THU, '16:45', { status: 'completed', shiftId: 'thu-eve' }),
    apt('w', THU, '16:50', { status: 'waiting' }),
    apt('old', '2026-12-01', '10:00', { status: 'delayed' }),
  ];

  it('takes a whole business day in time order, including after-midnight bookings, and skips patients already seen', () => {
    expect(selectAffected(items, { kind: 'day', date: THU }).map((a) => a.id)).toEqual(['b', 'a', 'w', 'n']);
  });

  it('takes one shift', () => {
    expect(selectAffected(items, { kind: 'shift', date: THU, shiftId: 'thu-night' }).map((a) => a.id)).toEqual(['n']);
  });

  it('takes a time range, including one that runs past midnight', () => {
    expect(selectAffected(items, { kind: 'range', date: THU, from: '16:20', to: '17:00' }).map((a) => a.id)).toEqual(['a', 'w']);
    expect(selectAffected(items, { kind: 'range', date: THU, from: '23:00', to: '01:00' }).map((a) => a.id)).toEqual(['n']);
  });

  it('takes unfinished bookings from earlier days', () => {
    expect(selectAffected(items, { kind: 'stale', today: '2026-12-09' }).map((a) => a.id)).toEqual(['old']);
  });
});

describe('planPostponement', () => {
  it('moves a day to the next free slots in order, skipping taken ones', () => {
    const items = [apt('x', THU, '16:00'), apt('y', THU, '16:15'), apt('taken', SAT, '16:00')];
    const affected = selectAffected(items, { kind: 'day', date: THU });
    const plan = planPostponement(schedule, items, affected, { mode: 'next_free', fromDate: FRI }, NOW);
    expect(plan.map((m) => [m.appointmentId, m.to])).toEqual([
      ['x', { date: SAT, time: '16:15' }],
      ['y', { date: SAT, time: '16:30' }],
    ]);
  });

  it('lets moved bookings free their own slots when moving within the same day', () => {
    const items = [apt('x', THU, '16:30'), apt('y', THU, '16:45')];
    const affected = selectAffected(items, { kind: 'range', date: THU, from: '16:30', to: '17:00' });
    const plan = planPostponement(schedule, items, affected, { mode: 'day', date: THU }, NOW);
    expect(plan.map((m) => m.to?.time)).toEqual(['16:00', '16:15']);
  });

  it('in day mode, only uses shifts that start that day and reports what does not fit', () => {
    // Saturday has 4 slots; the previous night's shift (Thursday) must not be used for Friday.
    const items = [1, 2, 3, 4, 5].map((i) => apt(`p${i}`, THU, `16:${String((i - 1) * 10).padStart(2, '0')}`, { status: 'delayed' }));
    const friday = planPostponement(schedule, items, items, { mode: 'day', date: FRI }, toAbs(THU, '12:00')!);
    expect(friday.every((m) => m.to === null)).toBe(true);
    const saturday = planPostponement(schedule, items, items, { mode: 'day', date: SAT }, NOW);
    expect(saturday.map((m) => m.to?.time ?? null)).toEqual(['16:00', '16:15', '16:30', '16:45', null]);
  });

  it('keeps the time on the chosen day when there is no schedule', () => {
    const none = normalizeSchedule({});
    const items = [apt('x', THU, '09:30'), apt('y', THU, '11:00')];
    const plan = planPostponement(none, items, items, { mode: 'day', date: SAT }, NOW);
    expect(plan.map((m) => m.to)).toEqual([
      { date: SAT, time: '09:30' },
      { date: SAT, time: '11:00' },
    ]);
    // next_free needs a schedule.
    expect(planPostponement(none, items, items, { mode: 'next_free', fromDate: SAT }, NOW).every((m) => m.to === null)).toBe(true);
  });

  it('never plans into the past', () => {
    const items = [apt('x', THU, '16:00')];
    const plan = planPostponement(schedule, items, items, { mode: 'day', date: THU }, toAbs(THU, '16:40')!);
    expect(plan[0].to).toEqual({ date: THU, time: '16:45' });
  });

  it('starts next_free the day after the affected period by default', () => {
    expect(defaultFromDate({ kind: 'day', date: THU })).toBe(FRI);
    expect(defaultFromDate({ kind: 'stale', today: THU })).toBe(THU);
  });
});

describe('validateMoves (server re-check)', () => {
  it('accepts a fresh plan and rejects it once a slot has been taken meanwhile', () => {
    const items = [apt('x', THU, '16:00')];
    const plan = planPostponement(schedule, items, items, { mode: 'next_free', fromDate: FRI }, NOW);
    const moves = plan.map((m) => ({ appointmentId: m.appointmentId, ...m.to! }));
    expect(validateMoves(schedule, items, moves, NOW)).toEqual([]);
    const later = [...items, apt('intruder', SAT, '16:00')];
    expect(validateMoves(schedule, later, moves, NOW)).toEqual([{ appointmentId: 'x', code: 'SLOT_TAKEN' }]);
  });

  it('rejects two moves into the same slot, unknown or finished bookings, and no-op moves', () => {
    const items = [apt('x', THU, '16:00'), apt('y', THU, '16:15'), apt('done', THU, '16:30', { status: 'completed' })];
    const problems = validateMoves(
      schedule,
      items,
      [
        { appointmentId: 'x', date: SAT, time: '16:00' },
        { appointmentId: 'y', date: SAT, time: '16:00' },
        { appointmentId: 'done', date: SAT, time: '16:30' },
        { appointmentId: 'ghost', date: SAT, time: '16:45' },
      ],
      NOW
    );
    expect(problems).toEqual([
      { appointmentId: 'y', code: 'SLOT_TAKEN' },
      { appointmentId: 'done', code: 'NOT_MOVABLE' },
      { appointmentId: 'ghost', code: 'NOT_FOUND' },
    ]);
    expect(validateMoves(schedule, items, [{ appointmentId: 'x', date: THU, time: '16:00' }], NOW)).toEqual([{ appointmentId: 'x', code: 'SAME_TIME' }]);
  });
});

describe('normalizePostponeRequest', () => {
  it('requires a reason and well-formed, unique moves', () => {
    expect(() => normalizePostponeRequest({ reason: 'x', moves: [{ appointmentId: 'a', date: SAT, time: '16:00' }] })).toThrow(/reason/);
    expect(() => normalizePostponeRequest({ reason: 'Doctor ill', moves: [] })).toThrow(/Nothing/);
    expect(() => normalizePostponeRequest({ reason: 'Doctor ill', moves: [{ appointmentId: 'a', date: '2026-02-30', time: '16:00' }] })).toThrow(/invalid/);
    expect(() =>
      normalizePostponeRequest({
        reason: 'Doctor ill',
        moves: [
          { appointmentId: 'a', date: SAT, time: '16:00' },
          { appointmentId: 'a', date: SAT, time: '16:15' },
        ],
      })
    ).toThrow(/twice/);
    expect(normalizePostponeRequest({ reason: '  Doctor ill\n', moves: [{ appointmentId: 'a', date: SAT, time: '16:00' }] }).reason).toBe('Doctor ill');
  });
});
