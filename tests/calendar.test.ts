import { describe, expect, it } from 'vitest';
import {
  busyBlocks,
  CalendarError,
  expandOccurrences,
  externalEventFor,
  findConflicts,
  mergeImported,
  normalizeEventInput,
  viewRange,
  type ExternalEvent,
  type PersonalEvent,
} from '@/lib/calendar/calendar';
import { toAbs } from '@/lib/scheduling/schedule';
import type { UnifiedAppointment } from '@/types/clinic-platform';

const NOW = '2026-12-09T10:00:00.000Z';
const ev = (raw: Record<string, unknown>, id = 'e1') => normalizeEventInput(raw, NOW, id);

const apt = (p: Partial<UnifiedAppointment>): UnifiedAppointment =>
  ({
    id: 'a1',
    patientId: 'p1',
    patientName: 'Sara Ali',
    patientCode: 'P-1',
    patientPhone: '07700000000',
    appointmentDate: '2026-12-10',
    scheduledTime: '16:00',
    status: 'scheduled',
    visitKind: 'consultation',
    durationMinutes: 30,
    ...p,
  }) as UnifiedAppointment;

describe('personal events: validation', () => {
  it('accepts a full event and defaults blocking on', () => {
    const e = ev({ title: ' Board meeting ', kind: 'meeting', date: '2026-12-10', start: '09:00', durationMinutes: 60, remindMinutes: 10 });
    expect(e).toMatchObject({ title: 'Board meeting', kind: 'meeting', durationMinutes: 60, remindMinutes: 10, blocksBookings: true, source: 'logos' });
  });
  it('notes never block bookings', () => {
    expect(ev({ title: 'n', kind: 'note', date: '2026-12-10', start: '09:00', durationMinutes: 15, blocksBookings: true }).blocksBookings).toBe(false);
  });
  it('rejects bad input', () => {
    expect(() => ev({ title: '', date: '2026-12-10', start: '09:00', durationMinutes: 30 })).toThrow(CalendarError);
    expect(() => ev({ title: 'x', date: '2026-02-30', start: '09:00', durationMinutes: 30 })).toThrow(/date/);
    expect(() => ev({ title: 'x', date: '2026-12-10', start: '25:00', durationMinutes: 30 })).toThrow(/time/);
    expect(() => ev({ title: 'x', date: '2026-12-10', start: '09:00', durationMinutes: 2 })).toThrow(/Duration/);
    expect(() => ev({ title: 'x', date: '2026-12-10', start: '09:00', durationMinutes: 30, recurrence: { freq: 'daily', until: '2026-12-01' } })).toThrow(/repeat/);
  });
  it('all-day events span the whole day', () => {
    expect(ev({ title: 'Leave', date: '2026-12-10', allDay: true })).toMatchObject({ allDay: true, start: '00:00', durationMinutes: 1440 });
  });
});

describe('recurrence', () => {
  it('expands weekly events inside the range and stops at the end date', () => {
    const e = ev({ title: 'Ward round', date: '2026-12-01', start: '08:00', durationMinutes: 60, recurrence: { freq: 'weekly', interval: 1, until: '2026-12-22' } });
    const dates = expandOccurrences([e], '2026-12-05', '2026-12-31').map((o) => o.date);
    expect(dates).toEqual(['2026-12-08', '2026-12-15', '2026-12-22']);
  });
  it('monthly events skip months without the day', () => {
    const e = ev({ title: 'Audit', date: '2026-01-31', start: '10:00', durationMinutes: 30, recurrence: { freq: 'monthly' } });
    const dates = expandOccurrences([e], '2026-01-01', '2026-05-31').map((o) => o.date);
    expect(dates).toEqual(['2026-01-31', '2026-03-31', '2026-05-31']);
  });
});

describe('conflicts', () => {
  const busy = busyBlocks([ev({ title: 'Private', date: '2026-12-10', start: '16:15', durationMinutes: 30 })], 'Dr Omar', '2026-12-10', '2026-12-10');

  it('busy blocks carry the owner and never the title', () => {
    expect(busy).toHaveLength(1);
    expect(Object.keys(busy[0]).sort()).toEqual(['endAbs', 'owner', 'startAbs']);
    expect(JSON.stringify(busy)).not.toContain('Private');
  });
  it('finds overlapping appointments and personal time of the same doctor', () => {
    const c = findConflicts({ appointments: [apt({ practitioner: 'Dr Omar' })], busy, date: '2026-12-10', time: '16:20', durationMinutes: 15, practitioner: 'Dr Omar' });
    expect(c.map((x) => x.kind).sort()).toEqual(['appointment', 'doctor_busy']);
  });
  it('ignores other doctors, cancelled visits, the appointment itself and back-to-back times', () => {
    const appts = [apt({ practitioner: 'Dr Huda' }), apt({ id: 'a2', status: 'cancelled' }), apt({ id: 'a3', scheduledTime: '15:30' })];
    expect(findConflicts({ appointments: appts, busy, date: '2026-12-10', time: '16:00', durationMinutes: 15, practitioner: 'Dr Huda' }).filter((c) => c.kind === 'doctor_busy')).toEqual([]);
    expect(findConflicts({ appointments: [apt({})], busy: [], date: '2026-12-10', time: '16:00', durationMinutes: 30, excludeId: 'a1' })).toEqual([]);
    expect(findConflicts({ appointments: [apt({})], busy: [], date: '2026-12-10', time: '16:30', durationMinutes: 15 })).toEqual([]);
  });
});

describe('views', () => {
  it('the week runs Saturday to Friday and contains the anchor', () => {
    const r = viewRange('week', '2026-12-09');
    expect(r.days).toHaveLength(7);
    expect(r.from).toBe('2026-12-05');
    expect(new Date(`${r.from}T00:00:00Z`).getUTCDay()).toBe(6);
    expect(r.days).toContain('2026-12-09');
  });
  it('the month covers whole weeks around the month', () => {
    const r = viewRange('month', '2026-12-09');
    expect(r.days.length % 7).toBe(0);
    expect(r.days).toContain('2026-12-01');
    expect(r.days).toContain('2026-12-31');
  });
});

describe('Google Calendar', () => {
  it('exports only "Busy" by default; details only when chosen', () => {
    const a = apt({ notes: 'chest pain' });
    const busy = externalEventFor(a, 'busy', 30, 'LOGOS');
    expect(busy.summary).toBe('Busy');
    expect(JSON.stringify(busy)).not.toMatch(/Sara|chest|0770/);
    expect(busy.logosAppointmentId).toBe('a1');
    expect(externalEventFor(a, 'details', 30, 'LOGOS').summary).toContain('Sara Ali');
  });

  const g = (p: Partial<ExternalEvent>): ExternalEvent => ({
    id: 'g1',
    calendarId: 'primary',
    summary: 'Conference',
    start: { dateTime: '2026-12-10T09:00:00+03:00' },
    end: { dateTime: '2026-12-10T10:30:00+03:00' },
    ...p,
  });

  it('imports in clinic time and updates in place on the next sync (no duplicates)', () => {
    const first = mergeImported([], [g({})], ['primary'], 180, NOW);
    expect(first).toMatchObject({ added: 1, updated: 0 });
    expect(first.events[0]).toMatchObject({ date: '2026-12-10', start: '09:00', durationMinutes: 90, source: 'google', blocksBookings: true });
    const second = mergeImported(first.events, [g({ summary: 'Conference (moved)', start: { dateTime: '2026-12-10T11:00:00+03:00' }, end: { dateTime: '2026-12-10T12:00:00+03:00' } })], ['primary'], 180, NOW);
    expect(second).toMatchObject({ added: 0, updated: 1 });
    expect(second.events).toHaveLength(1);
    expect(second.events[0]).toMatchObject({ id: first.events[0].id, start: '11:00', title: 'Conference (moved)' });
  });

  it('skips events LOGOS wrote, cancelled ones, and removes events gone from Google', () => {
    const mine: PersonalEvent = ev({ title: 'Mine', date: '2026-12-10', start: '08:00', durationMinutes: 30 }, 'own');
    const first = mergeImported([mine], [g({}), g({ id: 'g2', logosAppointmentId: 'a1' }), g({ id: 'g3', status: 'cancelled' })], ['primary'], 180, NOW);
    expect(first.events.map((e) => e.title).sort()).toEqual(['Conference', 'Mine']);
    const gone = mergeImported(first.events, [], ['primary'], 180, NOW);
    expect(gone.removed).toBe(1);
    expect(gone.events.map((e) => e.id)).toEqual(['own']);
  });

  it('"free" Google events do not block bookings', () => {
    expect(mergeImported([], [g({ transparency: 'transparent' })], ['primary'], 180, NOW).events[0].blocksBookings).toBe(false);
  });

  it('busy times are absolute minutes in clinic time', () => {
    const e = mergeImported([], [g({})], ['primary'], 180, NOW).events;
    expect(busyBlocks(e, 'Dr Omar', '2026-12-10', '2026-12-10')[0].startAbs).toBe(toAbs('2026-12-10', '09:00'));
  });
});
