import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { normalizeSchedule } from '@/lib/scheduling/schedule';

// Thursday 10 December 2026, 15:00 clinic time.
const THU = '2026-12-10';

describe('the store records what queue statistics need (real store, temporary data folder)', () => {
  const originalCwd = process.cwd();
  let tmp: string;
  let mod: typeof import('@/lib/lan-sync-store');
  const store = () => mod.lanSyncStore;
  const find = (name: string) => store().getSnapshot().appointments.find((a) => a.patientName === name)!;
  const setStatus = (name: string, status: 'in_consultation' | 'completed' | 'no_show') =>
    store().transaction(() => store().updateAppointmentStatus({ appointmentId: find(name).id, status }));
  const book = (name: string, phone: string, time?: string) =>
    store().transaction(() => store().registerPatientAndBook({ fullName: name, phone, feeIqd: 0, appointmentDate: THU, scheduledTime: time }));

  beforeAll(async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date(2026, 11, 10, 15, 0, 0));
    tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'logos-insights-'));
    process.chdir(tmp);
    delete process.env.SUPABASE_URL;
    delete process.env.LOGOS_STORAGE;
    mod = await import('@/lib/lan-sync-store');
    await store().refresh();
    await store().transaction(() =>
      store().updateSchedule(normalizeSchedule({ weekly: [{ id: 'thu', weekday: 4, start: '16:00', end: '18:00', slotMinutes: 15 }] }))
    );
  });

  afterAll(() => {
    vi.useRealTimers();
    process.chdir(originalCwd);
    fs.rmSync(tmp, { recursive: true, force: true });
  });

  it('stamps when a slot was booked, but not a walk-in', async () => {
    await book('Booked', '07700000301', '16:00');
    await book('Walk In', '07700000302');
    expect(find('Booked').bookedAt).toBe(new Date(2026, 11, 10, 15, 0).toISOString());
    expect(find('Walk In').bookedAt).toBeUndefined();
  });

  it('records consultation start and finish, including when the next patient is called in', async () => {
    vi.setSystemTime(new Date(2026, 11, 10, 16, 0));
    await setStatus('Walk In', 'in_consultation');
    vi.setSystemTime(new Date(2026, 11, 10, 16, 12));
    await setStatus('Booked', 'in_consultation'); // the walk-in is finished automatically
    expect(find('Walk In')).toMatchObject({
      status: 'completed',
      consultStartedAt: new Date(2026, 11, 10, 16, 0).toISOString(),
      consultEndedAt: new Date(2026, 11, 10, 16, 12).toISOString(),
    });
    vi.setSystemTime(new Date(2026, 11, 10, 16, 30));
    await setStatus('Booked', 'completed');
    expect(find('Booked').consultEndedAt).toBe(new Date(2026, 11, 10, 16, 30).toISOString());
  });

  it('marks a no-show and frees the slot', async () => {
    vi.setSystemTime(new Date(2026, 11, 10, 15, 0));
    await book('Absent', '07700000303', '17:00');
    await setStatus('Absent', 'no_show');
    expect(find('Absent').status).toBe('no_show');
    await expect(book('Takes Slot', '07700000304', '17:00')).resolves.toBeTruthy();
  });
});
