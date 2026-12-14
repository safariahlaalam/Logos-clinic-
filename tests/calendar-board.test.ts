import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import {
  buildHistory,
  categoryOf,
  clinicalLine,
  closedSpans,
  dayQueue,
  movedSpan,
  moveInList,
  repeatDates,
  resizedSpan,
  shieldedName,
  shownHours,
  zoneLabel,
} from '@/lib/calendar/board';
import { categoryColours, categoryHues } from '@/lib/theme/categoryColours';
import { contrast, fittedAccent, SURFACE_THEMES } from '@/lib/theme/surfaceThemes';
import { normalizeSchedule } from '@/lib/scheduling/schedule';
import type { UnifiedAppointment } from '@/types/clinic-platform';

const visit = (over: Partial<UnifiedAppointment>): UnifiedAppointment =>
  ({
    id: 'a', clinicId: 'c', patientId: 'p', patientCode: 'LG-1', patientName: 'Maryam Ali Hasan', patientPhone: '077', queueNumber: 1,
    appointmentDate: '2026-12-10', scheduledTime: '16:00', estimatedTime: '16:00', status: 'scheduled', delayMinutes: 0, visitKind: 'consultation', feeIqd: 0, updatedAt: '', ...over,
  }) as UnifiedAppointment;

describe('what a card shows', () => {
  const past = { id: 'v1', patientId: 'p', date: '2026-11-01', diagnosis: 'Asthma', chiefComplaint: 'Wheeze' };

  it('a newcomer shows no clinical line, even when a complaint was already typed', () => {
    const h = buildHistory([], [], [{ patientId: 'p', chiefComplaint: 'Cough' }]);
    expect(categoryOf(visit({}), h)).toBe('new');
    expect(clinicalLine(visit({}), h)).toBeNull();
  });

  it('an existing patient shows the diagnosis, or the complaint when there is none', () => {
    expect(clinicalLine(visit({}), buildHistory([], [past], []))).toEqual({ label: 'Dx', text: 'Asthma' });
    const undiagnosed = buildHistory([], [{ ...past, diagnosis: '' }], [{ patientId: 'p', chiefComplaint: 'Cough' }]);
    expect(clinicalLine(visit({}), undiagnosed)).toEqual({ label: 'CC', text: 'Cough' });
    expect(categoryOf(visit({}), undiagnosed)).toBe('follow_up');
    const unsigned = buildHistory([], [{ ...past, diagnosis: '' }], [{ patientId: 'p', chiefComplaint: 'Cough', diagnosisPrimary: 'Bronchitis' }]);
    expect(clinicalLine(visit({}), unsigned)).toEqual({ label: 'Dx', text: 'Bronchitis' });
  });

  it('without access to the records (reception) there is no clinical line, and an attended visit still counts as history', () => {
    const before = visit({ id: 'old', appointmentDate: '2026-10-01', status: 'completed' });
    const h = buildHistory([before], [], []);
    expect(categoryOf(visit({}), h)).toBe('follow_up');
    expect(clinicalLine(visit({}), h)).toBeNull();
  });

  it('never shows a diagnosis made after the visit', () => {
    const h = buildHistory([visit({ id: 'old', appointmentDate: '2026-10-01', status: 'completed' })], [{ ...past, date: '2026-12-20' }], []);
    expect(clinicalLine(visit({}), h)?.label).not.toBe('Dx');
  });

  it('"see first" wins over every other kind; the shield leaves only initials', () => {
    const h = buildHistory([], [past], []);
    expect(categoryOf(visit({ visitKind: 'procedure', priority: { channel: 'phone', at: '' } }), h)).toBe('priority');
    expect(shieldedName('مريم علي حسن')).toBe('م. ع.');
  });
});

describe('dragging and repeating', () => {
  const span = { date: '2026-12-10', startMin: 960, endMin: 990 };
  it('moves in steps, keeps the length and stays inside the day', () => {
    expect(movedSpan(span, '2026-12-11', 1003, 5)).toEqual({ date: '2026-12-11', startMin: 1005, endMin: 1035 });
    expect(movedSpan(span, span.date, -50, 10).startMin).toBe(0);
    expect(movedSpan(span, span.date, 1500, 10).endMin).toBe(1440);
  });
  it('resizes to at least one step and at most 8 hours', () => {
    expect(resizedSpan(span, 1012, 10).endMin).toBe(1010);
    expect(resizedSpan(span, 900, 10).endMin).toBe(970);
    expect(resizedSpan({ ...span, startMin: 0, endMin: 30 }, 1400, 10).endMin).toBe(480);
  });
  it('repeats by weeks, days and months', () => {
    expect(repeatDates('2026-12-10', 'weekly', 2, 2)).toEqual(['2026-12-24', '2027-01-07']);
    expect(repeatDates('2026-12-10', 'days', 10, 1)).toEqual(['2026-12-20']);
    expect(repeatDates('2027-01-31', 'monthly', 1, 2)).toEqual(['2027-02-28', '2027-03-31']);
    expect(repeatDates('2026-12-10', 'weekly', 1, 500)).toHaveLength(26);
  });
  it('reorders a list', () => {
    expect(moveInList(['a', 'b', 'c'], 'c', 0)).toEqual(['c', 'a', 'b']);
    expect(moveInList(['a', 'b'], 'x', 0)).toEqual(['a', 'b']);
  });
});

describe('working hours', () => {
  const s = normalizeSchedule({ weekly: [{ id: 'thu', weekday: 4, start: '16:00', end: '01:00', slotMinutes: 15 }] });
  it('shades the time outside shifts, including the part after midnight', () => {
    expect(closedSpans(s, '2026-12-10')).toEqual([[0, 960]]);
    expect(closedSpans(s, '2026-12-11')).toEqual([[60, 1440]]);
    expect(closedSpans(undefined, '2026-12-10')).toEqual([]);
  });
  it('shows the shift and anything booked outside it', () => {
    expect(shownHours(s, ['2026-12-10'], [])).toEqual({ from: 15, to: 24 });
    expect(shownHours(s, ['2026-12-10'], [{ date: '2026-12-10', startMin: 600, endMin: 630 }]).from).toBe(10);
    expect(zoneLabel(180)).toBe('GMT+3');
    expect(zoneLabel(-210)).toBe('GMT−3:30');
  });
});

describe('category colours follow the theme', () => {
  it('reads clearly on every theme, and "see first" never looks like the theme colour’s follow-ups', () => {
    for (const t of SURFACE_THEMES) {
      const accent = fittedAccent(t);
      const c = categoryColours({ accent, card: t.card, dark: t.dark });
      for (const [name, v] of Object.entries(c)) {
        expect(contrast(v.ink, v.bg), `${t.id} ${name} text`).toBeGreaterThanOrEqual(4.5);
        expect(contrast(v.mark, t.card), `${t.id} ${name} mark`).toBeGreaterThanOrEqual(2.9);
      }
      const h = categoryHues(accent);
      const gap = Math.abs(((h.follow_up - h.priority + 540) % 360) - 180);
      expect(gap).toBeGreaterThan(25);
    }
  });
});

describe('queue order, "see first" and series in the store', () => {
  const originalCwd = process.cwd();
  let tmp: string;
  let mod: typeof import('@/lib/lan-sync-store');
  const store = () => mod.lanSyncStore;
  const DAY = '2026-12-10';
  const find = (name: string) => store().getSnapshot().appointments.find((a) => a.patientName === name)!;
  const names = (day: string) => dayQueue(store().getSnapshot().appointments, day).map((a) => a.patientName);
  const series = () => store().getSnapshot().appointments.filter((a) => a.patientName === 'A').map((a) => `${a.appointmentDate} ${a.scheduledTime}`).sort();

  beforeAll(async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date(2026, 11, 9, 12, 0, 0));
    tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'logos-board-'));
    process.chdir(tmp);
    delete process.env.SUPABASE_URL;
    delete process.env.LOGOS_STORAGE;
    mod = await import('@/lib/lan-sync-store');
    await store().refresh();
    for (const [name, phone, time] of [['A', '0771', '16:00'], ['B', '0772', '16:30'], ['C', '0773', '17:00']])
      await store().transaction(() => store().registerPatientAndBook({ fullName: name, phone, feeIqd: 0, appointmentDate: DAY, scheduledTime: time, durationMinutes: 20 }));
  });
  afterAll(() => {
    vi.useRealTimers();
    process.chdir(originalCwd);
    fs.rmSync(tmp, { recursive: true, force: true });
  });

  it('a future booking is not in the waiting room when no working hours are set', () => {
    expect(find('A')).toMatchObject({ status: 'scheduled' });
    expect(find('A').arrivedAt).toBeUndefined();
  });

  it('the doctor’s order changes who is seen next, never the number the patient was given', async () => {
    expect(names(DAY)).toEqual(['A', 'B', 'C']);
    const ids = dayQueue(store().getSnapshot().appointments, DAY).map((a) => a.id);
    await store().transaction(() => store().reorderQueue(DAY, moveInList(ids, find('C').id, 0)));
    expect(names(DAY)).toEqual(['C', 'A', 'B']);
    expect(find('C').queueNumber).toBe(3);
    await expect(store().transaction(() => store().reorderQueue(DAY, ['nobody']))).rejects.toThrow();
  });

  it('"see first" goes to the head of the day and back when taken off', async () => {
    await store().transaction(() => store().editAppointment({ appointmentId: find('B').id, priority: { channel: 'whatsapp', note: ' chest pain ' } }, []));
    expect(names(DAY)[0]).toBe('B');
    expect(find('B').priority).toMatchObject({ channel: 'whatsapp', note: 'chest pain' });
    await store().transaction(() => store().editAppointment({ appointmentId: find('B').id, priority: null }, []));
    expect(find('B').priority).toBeUndefined();
    expect(find('B').seeOrder).toBeUndefined();
  });

  it('a visit moved to another day and back (undo) gets its own number again', async () => {
    const id = find('B').id;
    const edit = (date: string) => store().transaction(() => store().editAppointment({ appointmentId: id, date }, []));
    await edit('2026-12-12');
    expect(find('B').queueNumber).toBe(1);
    await edit(DAY);
    expect(find('B').queueNumber).toBe(2);
  });

  it('books a series, leaves out taken dates and moves it as asked', async () => {
    await store().transaction(() => store().registerPatientAndBook({ fullName: 'D', phone: '0774', feeIqd: 0, appointmentDate: '2026-12-24', scheduledTime: '16:00', durationMinutes: 20 }));
    const r = await store().transaction(() => store().repeatAppointment({ appointmentId: find('A').id, freq: 'weekly', interval: 1, count: 3 }, []));
    expect(r.booked).toEqual(['2026-12-17', '2026-12-31']);
    expect(r.skipped).toEqual([{ date: '2026-12-24', code: 'SLOT_TAKEN' }]);

    const second = store().getSnapshot().appointments.find((a) => a.patientName === 'A' && a.appointmentDate === '2026-12-17')!;
    expect(second).toMatchObject({ visitKind: 'follow_up', status: 'scheduled' });
    await store().transaction(() => store().editSeries({ appointmentId: second.id, date: '2026-12-18', time: '18:00' }, 'following', []));
    expect(series()).toEqual(['2026-12-10 16:00', '2026-12-18 18:00', '2027-01-01 18:00']);
    await store().transaction(() => store().editSeries({ appointmentId: second.id, time: '19:00' }, 'one', []));
    expect(series()).toEqual(['2026-12-10 16:00', '2026-12-18 19:00', '2027-01-01 18:00']);
  });

  it('a series that would clash moves entirely or not at all', async () => {
    const before = series();
    const err = await store()
      .transaction(() => store().editSeries({ appointmentId: find('A').id, time: '16:30' }, 'all', []))
      .catch((e) => e);
    expect(err.code).toBe('CONFLICT');
    expect(series()).toEqual(before);
  });
});
