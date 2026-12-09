import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { normalizeSchedule, toAbs } from '@/lib/scheduling/schedule';
import { CalendarError, isCalendarError, type BusyBlock } from '@/lib/calendar/calendar';
import { hasClinicPermission } from '@/lib/rbac';
import { monitoringForRole, type ClinicMonitoring } from '@/lib/monitoring/checks';
import { tomorrowList } from '@/lib/ai/tasks';
import type { ClinicSyncSnapshot } from '@/lib/lan-sync-store';

// Wednesday 9 December 2026, 12:00 clinic time.
const NOW = new Date(2026, 11, 9, 12, 0, 0);
const THU = '2026-12-10';

describe('secretary permissions: recall and personal calendars', () => {
  it('reception may not run recall or open doctors’ calendars, but keeps bookings, billing and stock', () => {
    expect(hasClinicPermission('secretary', 'manage_recall')).toBe(false);
    expect(hasClinicPermission('secretary', 'manage_personal_calendar')).toBe(false);
    expect(hasClinicPermission('secretary', 'view_finances')).toBe(false);
    expect(hasClinicPermission('secretary', 'manage_appointments')).toBe(true);
    for (const role of ['doctor', 'admin'] as const) {
      expect(hasClinicPermission(role, 'manage_recall')).toBe(true);
      expect(hasClinicPermission(role, 'manage_personal_calendar')).toBe(true);
    }
  });

  it('recall notifications are hidden from reception; other operations alerts stay', () => {
    const base = { severity: 'warning', titleAr: '', titleEn: '', figures: [], causeAr: '', causeEn: '', actionAr: '', actionEn: '' };
    const m = {
      notifications: [
        { ...base, id: 'r', kind: 'missed_follow_ups', area: 'operations', section: 'recall' },
        { ...base, id: 's', kind: 'low_stock', area: 'operations', section: 'inventory' },
      ],
    } as unknown as ClinicMonitoring;
    expect(monitoringForRole(m, 'secretary')!.notifications.map((n) => n.id)).toEqual(['s']);
    expect(monitoringForRole(m, 'doctor')!.notifications.map((n) => n.id)).toEqual(['r', 's']);
  });
});

describe('appointments calendar in the store (real store, temporary data folder)', () => {
  const originalCwd = process.cwd();
  let tmp: string;
  let mod: typeof import('@/lib/lan-sync-store');
  const store = () => mod.lanSyncStore;
  const find = (name: string) => store().getSnapshot().appointments.find((a) => a.patientName === name)!;
  const edit = (input: Parameters<typeof mod.lanSyncStore.editAppointment>[0], busy: BusyBlock[] = []) =>
    store().transaction(() => store().editAppointment(input, busy));

  beforeAll(async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(NOW);
    tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'logos-calendar-'));
    process.chdir(tmp);
    delete process.env.SUPABASE_URL;
    delete process.env.LOGOS_STORAGE;
    mod = await import('@/lib/lan-sync-store');
    await store().refresh();
    await store().transaction(() =>
      store().updateSchedule(normalizeSchedule({ weekly: [{ id: 'thu', weekday: 4, start: '16:00', end: '18:00', slotMinutes: 15 }] }))
    );
    for (const [name, phone, time, practitioner] of [
      ['Patient A', '07700000301', '16:00', 'Dr Omar'],
      ['Patient B', '07700000302', '16:30', 'Dr Omar'],
      ['Patient C', '07700000303', '16:45', 'Dr Huda'],
    ])
      await store().transaction(() =>
        store().registerPatientAndBook({ fullName: name, phone, feeIqd: 0, appointmentDate: THU, scheduledTime: time, durationMinutes: 30, practitioner })
      );
  });

  afterAll(() => {
    vi.useRealTimers();
    process.chdir(originalCwd);
    fs.rmSync(tmp, { recursive: true, force: true });
  });

  it('keeps the duration and doctor given at booking', () => {
    expect(find('Patient A')).toMatchObject({ durationMinutes: 30, practitioner: 'Dr Omar' });
  });

  it('refuses a move onto the same doctor’s visit until the clash is accepted', async () => {
    const id = find('Patient A').id;
    const err = await edit({ appointmentId: id, time: '16:15' }).catch((e) => e);
    expect(err).toBeInstanceOf(CalendarError);
    expect(err.code).toBe('CONFLICT');
    expect(err.conflicts[0]).toMatchObject({ kind: 'appointment', appointmentId: find('Patient B').id });
    expect(find('Patient A').scheduledTime).toBe('16:00');

    await edit({ appointmentId: id, time: '16:15', acceptConflicts: true });
    expect(find('Patient A').scheduledTime).toBe('16:15');
  });

  it('another doctor’s visit at the same time is not a clash', async () => {
    const res = await edit({ appointmentId: find('Patient C').id, time: '16:30' });
    expect(find('Patient C').scheduledTime).toBe('16:30');
    expect(res.conflicts).toEqual([]);
  });

  it('a doctor’s personal time blocks only that doctor', async () => {
    const busy: BusyBlock[] = [{ owner: 'Dr Huda', startAbs: toAbs(THU, '17:00')!, endAbs: toAbs(THU, '18:00')! }];
    const err = await edit({ appointmentId: find('Patient C').id, time: '17:15' }, busy).catch((e) => e);
    expect(err.code).toBe('CONFLICT');
    expect(err.conflicts).toEqual([expect.objectContaining({ kind: 'doctor_busy', owner: 'Dr Huda' })]);
    const ok = await edit({ appointmentId: find('Patient B').id, time: '17:15' }, busy);
    expect(ok.conflicts).toEqual([]);
  });

  it('confirming is a flag, cleared when the visit moves', async () => {
    const id = find('Patient B').id;
    await edit({ appointmentId: id, confirmed: true });
    expect(find('Patient B').confirmedAt).toBeTruthy();
    expect(find('Patient B').status).toBe('scheduled');
    await edit({ appointmentId: id, time: '17:30' });
    expect(find('Patient B').confirmedAt).toBeUndefined();
  });

  it('a checked-in visit moved to another day leaves the queue; within the day it stays', async () => {
    const id = find('Patient A').id;
    await store().transaction(() => store().updateAppointmentStatus({ appointmentId: id, status: 'arrived' }));
    await edit({ appointmentId: id, time: '16:00' });
    expect(find('Patient A').status).toBe('arrived');
    await edit({ appointmentId: id, date: '2026-12-17', time: '16:00' });
    expect(find('Patient A')).toMatchObject({ status: 'scheduled', appointmentDate: '2026-12-17' });
  });

  it('a visit is never moved into the past', async () => {
    const before = find('Patient A').appointmentDate;
    const err = await edit({ appointmentId: find('Patient A').id, date: '2026-12-08', time: '16:00', acceptConflicts: true }).catch((e) => e);
    expect(err).toMatchObject({ name: 'BookingRejectedError', code: 'IN_PAST' });
    expect(find('Patient A').appointmentDate).toBe(before);
  });

  it('calendar errors are recognised by name across module copies', () => {
    const copy = Object.assign(new Error('x'), { name: 'CalendarError' });
    expect(isCalendarError(copy)).toBe(true);
    expect(isCalendarError(new Error('x'))).toBe(false);
  });

  it('a completed or cancelled visit cannot be moved', async () => {
    const id = find('Patient C').id;
    await store().transaction(() => store().updateAppointmentStatus({ appointmentId: id, status: 'cancelled' }));
    const err = await edit({ appointmentId: id, time: '17:45' }).catch((e) => e);
    expect(err.code).toBe('INVALID');
  });

  it('reception’s snapshot carries no recall data; the doctor’s does', () => {
    const snap = { ...store().getSnapshot(), recall: { rules: {}, followUps: [{ patientId: 'x', dueDate: THU, note: 'n' }], contacts: [], optOuts: [] } } as unknown as ClinicSyncSnapshot;
    expect(mod.sanitizeSnapshotForRole('secretary', snap).recall).toBeUndefined();
    expect(mod.sanitizeSnapshotForRole('doctor', snap).recall).toBeDefined();
  });

  it('the AI’s tomorrow list flags recall only for those allowed to see it', () => {
    const s = store().getSnapshot();
    const rows = (canSeeRecall: boolean) => tomorrowList(s, THU, '2026-12-09', { canViewFinances: false, canSeeRecall });
    expect(rows(false).every((r) => !r.flags.includes('recall_due'))).toBe(true);
    expect(rows(true).length).toBe(rows(false).length);
  });
});
