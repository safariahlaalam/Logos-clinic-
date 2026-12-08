import { describe, expect, it } from 'vitest';
import {
  checkBooking,
  dayLoad,
  findFreeSlots,
  normalizeSchedule,
  occurrenceAt,
  orphanedBy,
  toAbs,
  weekdayOf,
  type ClinicSchedule,
  type ScheduledItem,
} from '@/lib/scheduling/schedule';

// 2026-12-10 is a Thursday, 2026-12-11 a Friday.
const THU = '2026-12-10';
const FRI = '2026-12-11';

const schedule = (over: Partial<ClinicSchedule> = {}): ClinicSchedule =>
  normalizeSchedule({
    weekly: [
      { id: 'thu-eve', weekday: 4, start: '16:00', end: '18:00', slotMinutes: 15 },
      // Overnight: Thursday 20:00 until Friday 02:00.
      { id: 'thu-night', weekday: 4, start: '20:00', end: '02:00', slotMinutes: 30, capacity: 4, label: 'Night' },
    ],
    closures: [],
    extraShifts: [],
    ...over,
  });

const apt = (id: string, date: string, time: string, status = 'scheduled'): ScheduledItem => ({ id, appointmentDate: date, scheduledTime: time, status });

describe('calendar helpers', () => {
  it('knows the weekday', () => {
    expect(weekdayOf('2026-12-08')).toBe(2); // Tuesday
    expect(weekdayOf(THU)).toBe(4);
  });
});

describe('overnight shifts', () => {
  it('places an after-midnight visit in the shift that started the evening before', () => {
    const s = schedule();
    const occ = occurrenceAt(s, toAbs(FRI, '01:00')!);
    expect(occ?.shiftId).toBe('thu-night');
    expect(occ?.date).toBe(THU);
    expect(occ?.overnight).toBe(true);
    expect(checkBooking(s, [], FRI, '01:30').ok).toBe(true);
  });

  it('treats the shift end as exclusive', () => {
    const r = checkBooking(schedule(), [], FRI, '02:00');
    expect(r).toMatchObject({ ok: false, code: 'OUTSIDE_SHIFT' });
  });
});

describe('checkBooking', () => {
  it('rejects times outside every shift', () => {
    expect(checkBooking(schedule(), [], THU, '19:00')).toMatchObject({ ok: false, code: 'OUTSIDE_SHIFT' });
    expect(checkBooking(schedule(), [], '2026-12-09', '16:00')).toMatchObject({ ok: false, code: 'OUTSIDE_SHIFT' });
  });

  it('reports a closure with its reason, including the overnight part', () => {
    const s = schedule({ closures: [{ id: 'eid', from: THU, to: THU, reason: 'Holiday' }] as never });
    expect(checkBooking(s, [], THU, '16:00')).toMatchObject({ ok: false, code: 'CLOSED', closure: { reason: 'Holiday' } });
    expect(checkBooking(s, [], FRI, '01:00')).toMatchObject({ ok: false, code: 'CLOSED' });
  });

  it('requires slot-aligned times unless off-grid is allowed', () => {
    expect(checkBooking(schedule(), [], THU, '16:07')).toMatchObject({ ok: false, code: 'OFF_GRID' });
    expect(checkBooking(schedule(), [], THU, '16:07', { allowOffGrid: true }).ok).toBe(true);
  });

  it('blocks a taken slot, but not one released by postponement or cancellation', () => {
    const items = [apt('a', THU, '16:15')];
    expect(checkBooking(schedule(), items, THU, '16:15')).toMatchObject({ ok: false, code: 'SLOT_TAKEN' });
    expect(checkBooking(schedule(), [apt('a', THU, '16:15', 'postponed')], THU, '16:15').ok).toBe(true);
    expect(checkBooking(schedule(), [apt('a', THU, '16:15', 'cancelled')], THU, '16:15').ok).toBe(true);
    // Moving the same appointment within its own slot is allowed.
    expect(checkBooking(schedule(), items, THU, '16:15', { excludeId: 'a' }).ok).toBe(true);
  });

  it('counts an off-grid walk-in against its slot', () => {
    expect(checkBooking(schedule(), [apt('w', THU, '16:20')], THU, '16:15')).toMatchObject({ ok: false, code: 'SLOT_TAKEN' });
  });

  it('enforces shift capacity below the slot count', () => {
    // Night shift: 12 slots of 30 minutes, capacity 4.
    const items = ['20:00', '20:30', '21:00', '21:30'].map((t, i) => apt(`n${i}`, THU, t));
    expect(checkBooking(schedule(), items, FRI, '00:00')).toMatchObject({ ok: false, code: 'SHIFT_FULL' });
  });

  it('refuses the past when now is given', () => {
    const now = toAbs(THU, '17:00')!;
    expect(checkBooking(schedule(), [], THU, '16:30', { nowAbs: now })).toMatchObject({ ok: false, code: 'IN_PAST' });
    expect(checkBooking(schedule(), [], THU, '17:00', { nowAbs: now }).ok).toBe(true);
  });

  it('rejects malformed input', () => {
    expect(checkBooking(schedule(), [], '2026-02-30', '16:00')).toMatchObject({ ok: false, code: 'INVALID_TIME' });
    expect(checkBooking(schedule(), [], THU, '25:00')).toMatchObject({ ok: false, code: 'INVALID_TIME' });
  });
});

describe('findFreeSlots', () => {
  it('lists free slots in order, skipping taken ones and the past', () => {
    const items = [apt('a', THU, '17:00'), apt('b', THU, '17:15')];
    const slots = findFreeSlots(schedule(), items, toAbs(THU, '16:50')!, { limit: 4 });
    expect(slots.map((s) => `${s.date} ${s.time}`)).toEqual([`${THU} 17:30`, `${THU} 17:45`, `${THU} 20:00`, `${THU} 20:30`]);
  });

  it('continues into the overnight part and stops at capacity', () => {
    const items = ['20:00', '20:30', '21:00'].map((t, i) => apt(`n${i}`, THU, t));
    const slots = findFreeSlots(schedule(), items, toAbs(THU, '19:00')!, { limit: 5 });
    // Capacity 4 with 3 booked: exactly one place left in the night shift, then next Thursday.
    expect(slots[0]).toMatchObject({ date: THU, time: '21:30', shiftId: 'thu-night', shiftDate: THU });
    expect(slots[1]).toMatchObject({ date: '2026-12-17', time: '16:00' });
  });

  it('finds the rest of an overnight shift when searching after midnight', () => {
    const slots = findFreeSlots(schedule(), [], toAbs(FRI, '01:10')!, { limit: 1 });
    expect(slots[0]).toMatchObject({ date: FRI, time: '01:30', shiftDate: THU });
  });

  it('skips closed days and uses extra shifts', () => {
    const s = schedule({
      closures: [{ id: 'c1', from: THU, to: THU }] as never,
      extraShifts: [{ id: 'sat', date: '2026-12-12', start: '10:00', end: '11:00', slotMinutes: 20 }] as never,
    });
    const slots = findFreeSlots(s, [], toAbs(THU, '00:00')!, { limit: 2 });
    expect(slots.map((x) => `${x.date} ${x.time}`)).toEqual(['2026-12-12 10:00', '2026-12-12 10:20']);
  });

  it('returns nothing when there is no schedule', () => {
    expect(findFreeSlots(normalizeSchedule({}), [], toAbs(THU, '00:00')!)).toEqual([]);
  });
});

describe('dayLoad and orphanedBy', () => {
  it('reports bookings against capacity per shift', () => {
    const load = dayLoad(schedule(), [apt('a', THU, '16:00'), apt('b', FRI, '01:00')], THU);
    expect(load.map((l) => [l.occurrence.shiftId, l.booked, l.capacity])).toEqual([
      ['thu-eve', 1, 8],
      ['thu-night', 1, 4],
    ]);
  });

  it('lists future active appointments a new schedule would strand', () => {
    const items = [apt('keep', THU, '16:00'), apt('lost', THU, '19:00'), apt('past', THU, '18:30'), apt('gone', THU, '19:30', 'cancelled')];
    const out = orphanedBy(schedule(), items, toAbs(THU, '18:45')!);
    expect(out.map((i) => i.id)).toEqual(['lost']);
  });
});

describe('normalizeSchedule', () => {
  const shift = (o: object) => ({ id: 's1', weekday: 0, start: '09:00', end: '12:00', slotMinutes: 15, ...o });

  it('accepts an empty schedule', () => {
    expect(normalizeSchedule({ weekly: [], closures: [], extraShifts: [] })).toEqual({ weekly: [], closures: [], extraShifts: [] });
  });

  it('rejects overlapping shifts on the same day', () => {
    expect(() => normalizeSchedule({ weekly: [shift({}), shift({ id: 's2', start: '11:00', end: '13:00' })] })).toThrow(/overlap/);
  });

  it('rejects an overnight shift that runs into the next morning shift', () => {
    expect(() =>
      normalizeSchedule({ weekly: [shift({ weekday: 6, start: '22:00', end: '10:00' }), shift({ id: 's2', weekday: 0 })] })
    ).toThrow(/overlap/);
    // Saturday night into Sunday morning wraps around the week as well.
    expect(() =>
      normalizeSchedule({ weekly: [shift({ weekday: 6, start: '22:00', end: '09:30' }), shift({ id: 's2', weekday: 0, start: '09:00' })] })
    ).toThrow(/overlap/);
  });

  it('allows back-to-back shifts', () => {
    expect(() => normalizeSchedule({ weekly: [shift({}), shift({ id: 's2', start: '12:00', end: '14:00' })] })).not.toThrow();
  });

  it('rejects an extra shift that overlaps a weekly one', () => {
    expect(() =>
      normalizeSchedule({ weekly: [shift({})], extraShifts: [{ id: 'x', date: '2026-12-13', start: '11:00', end: '13:00', slotMinutes: 15 }] })
    ).toThrow(/overlaps/);
  });

  it('checks times, slot length, capacity, ids and closures', () => {
    expect(() => normalizeSchedule({ weekly: [shift({ end: '09:00' })] })).toThrow(/same time/);
    expect(() => normalizeSchedule({ weekly: [shift({ start: '9:00' })] })).toThrow(/HH:mm/);
    expect(() => normalizeSchedule({ weekly: [shift({ slotMinutes: 3 })] })).toThrow(/slot length/);
    expect(() => normalizeSchedule({ weekly: [shift({ slotMinutes: 240, end: '10:00' })] })).toThrow(/shorter than one slot/);
    expect(() => normalizeSchedule({ weekly: [shift({ capacity: 13 })] })).toThrow(/cannot exceed the 12 slots/);
    expect(() => normalizeSchedule({ weekly: [shift({ weekday: 7 })] })).toThrow(/weekday/);
    expect(() => normalizeSchedule({ weekly: [shift({}), shift({ weekday: 1 })] })).toThrow(/Duplicate id/);
    expect(() => normalizeSchedule({ closures: [{ id: 'c', from: '2026-12-10', to: '2026-12-01' }] })).toThrow(/before start/);
  });

  it('strips control characters from labels and reasons', () => {
    const s = normalizeSchedule({ weekly: [shift({ label: 'Morning\u0000\u0007' })], closures: [{ id: 'c', from: THU, reason: 'Eid\n' }] });
    expect(s.weekly[0].label).toBe('Morning');
    expect(s.closures[0]).toEqual({ id: 'c', from: THU, to: THU, reason: 'Eid' });
  });
});
