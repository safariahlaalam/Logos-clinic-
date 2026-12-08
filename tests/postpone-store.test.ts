import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { localNowAbs, normalizeSchedule } from '@/lib/scheduling/schedule';
import { planPostponement, selectAffected } from '@/lib/scheduling/postpone';

// Wednesday 9 December 2026, 12:00 clinic time.
const NOW = new Date(2026, 11, 9, 12, 0, 0);
const THU = '2026-12-10';
const SAT = '2026-12-12';

describe('bulk postponement in the store (real store, temporary data folder)', () => {
  const originalCwd = process.cwd();
  let tmp: string;
  let mod: typeof import('@/lib/lan-sync-store');
  const store = () => mod.lanSyncStore;
  const apts = () => store().getSnapshot().appointments;
  const find = (name: string) => apts().find((a) => a.patientName === name)!;

  beforeAll(async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(NOW);
    tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'logos-postpone-'));
    process.chdir(tmp);
    delete process.env.SUPABASE_URL;
    delete process.env.LOGOS_STORAGE;
    mod = await import('@/lib/lan-sync-store');
    await store().refresh();
    await store().transaction(() =>
      store().updateSchedule(
        normalizeSchedule({
          weekly: [
            { id: 'thu', weekday: 4, start: '16:00', end: '17:00', slotMinutes: 15 },
            { id: 'sat', weekday: 6, start: '16:00', end: '17:00', slotMinutes: 15 },
          ],
        })
      )
    );
    for (const [name, phone, time] of [
      ['Patient A', '07700000201', '16:00'],
      ['Patient B', '07700000202', '16:15'],
    ])
      await store().transaction(() => store().registerPatientAndBook({ fullName: name, phone, feeIqd: 0, appointmentDate: THU, scheduledTime: time }));
  });

  afterAll(() => {
    vi.useRealTimers();
    process.chdir(originalCwd);
    fs.rmSync(tmp, { recursive: true, force: true });
  });

  const planDay = () => {
    const snap = store().getSnapshot();
    const affected = selectAffected(snap.appointments, { kind: 'day', date: THU });
    return planPostponement(snap.schedule, snap.appointments, affected, { mode: 'next_free', fromDate: '2026-12-11' }, localNowAbs()).map((m) => ({
      appointmentId: m.appointmentId,
      ...m.to!,
    }));
  };

  let batchId = '';

  it('moves the day in order into the next free slots, as scheduled bookings with new queue numbers', async () => {
    const moves = planDay();
    const r = await store().transaction(() => store().applyPostponement({ reason: 'Doctor travelling', moves }, 'Reception'));
    batchId = r.batch.id;
    expect(find('Patient A')).toMatchObject({ appointmentDate: SAT, scheduledTime: '16:00', status: 'scheduled', shiftId: 'sat', shiftDate: SAT, queueNumber: 1, postponeReason: 'Doctor travelling' });
    expect(find('Patient B')).toMatchObject({ appointmentDate: SAT, scheduledTime: '16:15', queueNumber: 2 });
    expect(find('Patient A').rescheduledFrom).toEqual({ date: THU, time: '16:00', batchId });
    expect(store().getSnapshot().postponeBatches?.[0]).toMatchObject({ id: batchId, by: 'Reception', reason: 'Doctor travelling' });
  });

  it('refuses a stale plan without moving anything', async () => {
    const version = store().getSnapshot().version;
    const stale = [{ appointmentId: find('Patient A').id, date: SAT, time: '16:15' }]; // B holds 16:15 now
    await expect(store().transaction(() => store().applyPostponement({ reason: 'Again', moves: stale }, 'Reception'))).rejects.toMatchObject({
      name: 'PostponeError',
      code: 'STALE_PLAN',
      details: [{ appointmentId: find('Patient A').id, code: 'SLOT_TAKEN' }],
    });
    expect(store().getSnapshot().version).toBe(version);
  });

  it('undoes the batch exactly, once', async () => {
    const r = await store().transaction(() => store().undoPostponement(batchId));
    expect(r.restored).toHaveLength(2);
    expect(find('Patient A')).toMatchObject({ appointmentDate: THU, scheduledTime: '16:00', shiftDate: THU, status: 'scheduled' });
    expect(find('Patient A').rescheduledFrom).toBeUndefined();
    expect(find('Patient A').postponeReason).toBeUndefined();
    await expect(store().transaction(() => store().undoPostponement(batchId))).rejects.toThrow(/already undone/);
  });

  it('leaves a booking where it is on undo if it was checked in or its old slot was taken', async () => {
    const r1 = await store().transaction(() => store().applyPostponement({ reason: 'Power cut', moves: planDay() }, 'Reception'));
    // B arrives at the new time; someone new books A's old slot.
    await store().transaction(() => store().updateAppointmentStatus({ appointmentId: find('Patient B').id, status: 'waiting' }));
    await store().transaction(() => store().registerPatientAndBook({ fullName: 'Newcomer', phone: '07700000203', feeIqd: 0, appointmentDate: THU, scheduledTime: '16:00' }));
    const r = await store().transaction(() => store().undoPostponement(r1.batch.id));
    expect(r.restored).toEqual([]);
    expect(r.skipped).toHaveLength(2);
    expect(find('Patient A').appointmentDate).toBe(SAT);
    expect(find('Patient B')).toMatchObject({ appointmentDate: SAT, status: 'waiting' });
  });
});
