import { describe, expect, it } from 'vitest';
import { normalizeSchedule, toAbs } from '@/lib/scheduling/schedule';
import {
  consultDurations,
  isFrequentNoShow,
  noShowStats,
  outcomeOf,
  overbookingFor,
  typicalMinutes,
  waitEstimates,
  type InsightItem,
} from '@/lib/scheduling/queue-insights';

// Clinic-local wall time as an ISO string (what the store records).
const iso = (date: string, time: string) => new Date(`${date}T${time}:00`).toISOString();
const TODAY = '2026-12-10';

let n = 0;
const item = (extra: Partial<InsightItem>): InsightItem => ({
  id: `a${++n}`,
  patientId: `p${n}`,
  appointmentDate: '2026-11-20',
  scheduledTime: '16:00',
  status: 'completed',
  queueNumber: n,
  visitKind: 'consultation',
  ...extra,
});
const consult = (minutes: number, kind = 'consultation', status = 'completed') =>
  item({
    visitKind: kind,
    status,
    consultStartedAt: iso('2026-11-20', '16:00'),
    consultEndedAt: new Date(new Date(iso('2026-11-20', '16:00')).getTime() + minutes * 60_000).toISOString(),
  });

describe('typical consultation length', () => {
  const history = [10, 12, 14, 16, 40].map((m) => consult(m)).concat(
    [8, 9, 10, 11].map((m) => consult(m, 'follow_up')),
    [consult(200), consult(20, 'consultation', 'cancelled')]
  );
  const stats = consultDurations(history);

  it('uses median and 80th percentile of finished visits, leaving out forgotten ones', () => {
    expect(stats.byKind.consultation).toEqual({ samples: 5, medianMinutes: 14, p80Minutes: 21 });
    expect(stats.all.samples).toBe(9);
  });

  it('says "not enough history" below five visits and falls back in a stated order', () => {
    expect(stats.byKind.follow_up.medianMinutes).toBeNull();
    expect(typicalMinutes(stats, 'follow_up')).toEqual({ minutes: stats.all.medianMinutes, source: 'all_visits' });
    const none = consultDurations([]);
    expect(typicalMinutes(none, 'consultation', 20)).toEqual({ minutes: 20, source: 'slot_length' });
    expect(typicalMinutes(none, 'consultation')).toEqual({ minutes: 15, source: 'default' });
  });
});

describe('live wait estimate', () => {
  const stats = consultDurations([10, 10, 10, 10, 10].map((m) => consult(m)));
  const now = toAbs(TODAY, '16:00')!;
  const day = (extra: Partial<InsightItem>) => item({ appointmentDate: TODAY, status: 'waiting', arrivedAt: iso(TODAY, '15:45'), ...extra });
  const inRoom = day({ status: 'in_consultation', consultStartedAt: iso(TODAY, '15:55'), queueNumber: 1 });
  const walkInA = day({ scheduledTime: '15:50', queueNumber: 2 });
  const bookedEarly = day({ scheduledTime: '16:30', bookedAt: iso('2026-12-08', '10:00'), queueNumber: 3 });
  const walkInC = day({ scheduledTime: '15:58', queueNumber: 4 });
  const notArrived = day({ scheduledTime: '16:15', status: 'scheduled', arrivedAt: undefined, bookedAt: iso('2026-12-08', '10:00'), queueNumber: 5 });

  it('follows "see first" and the order the doctor set', () => {
    const first = { ...walkInC, seeOrder: 0, priority: { channel: 'phone' } };
    expect(waitEstimates([walkInA, bookedEarly, first], now, stats).get(first.id)).toMatchObject({ position: 1, waitMinutes: 0 });
    const ordered = [walkInA, walkInC, bookedEarly].map((a, i) => ({ ...a, seeOrder: [3, 2, 1][i] }));
    const w = waitEstimates(ordered, now, stats);
    expect([bookedEarly, walkInC, walkInA].map((a) => w.get(a.id)!.position)).toEqual([1, 2, 3]);
    expect(w.get(bookedEarly.id)!.waitMinutes).toBe(0);
  });

  it('counts the time left in the room, then each patient in turn, never before a booked slot', () => {
    const w = waitEstimates([inRoom, walkInA, bookedEarly, walkInC, notArrived], now, stats);
    expect(w.get(walkInA.id)).toMatchObject({ position: 1, waitMinutes: 5, expectedTime: '16:05', source: 'visit_type' });
    expect(w.get(walkInC.id)).toMatchObject({ position: 2, waitMinutes: 15, expectedTime: '16:15' });
    expect(w.get(bookedEarly.id)).toMatchObject({ position: 3, waitMinutes: 30, expectedTime: '16:30' });
    expect(w.has(notArrived.id)).toBe(false);
  });
});

describe('no-shows and overbooking', () => {
  const booked = (patientId: string, leadDays: number, outcome: 'came' | 'missed' | 'unmarked') => {
    const d = new Date('2026-11-20T10:00:00');
    d.setDate(d.getDate() - leadDays);
    return item({
      patientId,
      bookedAt: d.toISOString(),
      status: outcome === 'came' ? 'completed' : outcome === 'missed' ? 'no_show' : 'scheduled',
      arrivedAt: outcome === 'came' ? iso('2026-11-20', '15:50') : undefined,
    });
  };
  // 30 settled bookings: patient x missed 2 of 3 (booked a week ahead); 27 others
  // booked the same day, 4 of them missed (2 never marked).
  const history = [
    booked('x', 7, 'missed'),
    booked('x', 7, 'missed'),
    booked('x', 7, 'came'),
    ...Array.from({ length: 27 }, (_, i) => booked(`o${i}`, 0, i < 2 ? 'missed' : i < 4 ? 'unmarked' : 'came')),
  ];
  const stats = noShowStats(history, TODAY);

  it('settles each booking as came or missed, ignoring walk-ins and open, moved or cancelled ones', () => {
    expect(outcomeOf(item({ arrivedAt: iso('2026-11-20', '16:00') }), TODAY)).toBeNull(); // walk-in
    expect(outcomeOf(item({ bookedAt: iso('2026-11-01', '10:00'), status: 'cancelled' }), TODAY)).toBeNull();
    expect(outcomeOf(item({ bookedAt: iso('2026-11-01', '10:00'), status: 'scheduled', appointmentDate: TODAY }), TODAY)).toBeNull();
    expect(outcomeOf(item({ bookedAt: iso('2026-11-01', '10:00'), status: 'in_consultation' }), TODAY)).toBe('came');
    expect(outcomeOf(item({ bookedAt: iso('2026-11-01', '10:00'), status: 'scheduled' }), TODAY)).toBe('unmarked');
  });

  it('gives rates only with enough history: clinic, lead time and patient', () => {
    expect(stats.overall).toEqual({ settled: 30, noShows: 6, rate: 0.2 });
    expect(stats.unmarked).toBe(2);
    expect(stats.byLead.same_day).toEqual({ settled: 27, noShows: 4, rate: 4 / 27 });
    expect(stats.byLead.d4_14.rate).toBeNull(); // only 3
    expect(isFrequentNoShow(stats, 'x')).toBe(true);
    expect(isFrequentNoShow(stats, 'o0')).toBe(false); // one booking is not a pattern
    expect(noShowStats(history.slice(0, 20), TODAY).overall.rate).toBeNull();
  });

  it('suggests a cautious number of extra bookings per shift', () => {
    const schedule = normalizeSchedule({ weekly: [{ id: 'thu', weekday: 4, start: '16:00', end: '18:00', slotMinutes: 15 }] });
    const THU = '2026-12-17';
    const upcoming = ['x', 'n1', 'n2', 'n3', 'n4', 'n5', 'n6', 'n7'].map((p, i) =>
      item({
        patientId: p,
        appointmentDate: THU,
        scheduledTime: `${16 + Math.floor(i / 4)}:${String((i % 4) * 15).padStart(2, '0')}`,
        status: 'scheduled',
        bookedAt: iso(TODAY, '10:00'),
      })
    );
    const [shift] = overbookingFor(schedule, upcoming, THU, stats);
    // x: own rate 2/3; seven new patients booked a week ahead: clinic rate 0.2 (their group is too small).
    expect(shift).toMatchObject({ capacity: 8, booked: 8, open: 8, expectedNoShows: 2.1, suggestedExtra: 1 });
    const [thin] = overbookingFor(schedule, upcoming, THU, noShowStats([], TODAY));
    expect(thin).toMatchObject({ expectedNoShows: null, suggestedExtra: null });
  });
});
