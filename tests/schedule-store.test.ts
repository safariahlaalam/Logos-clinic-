import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { BookingRejectedError, normalizeSchedule } from '@/lib/scheduling/schedule';

// Thursday 10 December 2026, 15:00 clinic time.
const NOW = new Date(2026, 11, 10, 15, 0, 0);
const THU = '2026-12-10';

describe('booking against the clinic schedule (real store, temporary data folder)', () => {
  const originalCwd = process.cwd();
  let tmp: string;
  let mod: typeof import('@/lib/lan-sync-store');
  const store = () => mod.lanSyncStore;

  beforeAll(async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(NOW);
    tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'logos-schedule-'));
    process.chdir(tmp);
    delete process.env.SUPABASE_URL;
    delete process.env.LOGOS_STORAGE;
    mod = await import('@/lib/lan-sync-store');
    await store().refresh();
  });

  afterAll(() => {
    vi.useRealTimers();
    process.chdir(originalCwd);
    fs.rmSync(tmp, { recursive: true, force: true });
  });

  const book = (name: string, phone: string, extra: Record<string, unknown> = {}) =>
    store().transaction(() => store().registerPatientAndBook({ fullName: name, phone, feeIqd: 0, ...extra }));

  it('keeps walk-in booking unchanged while no schedule exists', async () => {
    const r = await book('Walk In', '07700000101', { appointmentDate: THU, scheduledTime: '03:00' });
    expect(r.appointment).toMatchObject({ status: 'waiting', scheduledTime: '03:00' });
    expect(r.appointment.arrivedAt).toBeTruthy();
    expect(r.appointment.shiftId).toBeUndefined();
  });

  it('saves a schedule and books slots as scheduled, tagged with the shift', async () => {
    const schedule = normalizeSchedule({
      weekly: [{ id: 'thu-eve', weekday: 4, start: '16:00', end: '18:00', slotMinutes: 15 }],
      closures: [{ id: 'eid', from: '2026-12-17', to: '2026-12-17', reason: 'Holiday' }],
    });
    const saved = await store().transaction(() => store().updateSchedule(schedule));
    expect(saved.snapshot.schedule?.weekly).toHaveLength(1);
    expect(saved.orphanedIds).toEqual([]); // the 03:00 walk-in is in the past

    const r = await book('Slot Patient', '07700000102', { appointmentDate: THU, scheduledTime: '16:00' });
    expect(r.appointment).toMatchObject({ status: 'scheduled', shiftId: 'thu-eve', shiftDate: THU });
    expect(r.appointment.arrivedAt).toBeUndefined();
  });

  it('refuses a taken slot without creating the patient', async () => {
    const before = store().getSnapshot().patients.length;
    await expect(book('Second', '07700000103', { appointmentDate: THU, scheduledTime: '16:00' })).rejects.toMatchObject({
      name: 'BookingRejectedError',
      code: 'SLOT_TAKEN',
    });
    expect(store().getSnapshot().patients.length).toBe(before);
  });

  it('refuses closed days with the reason, times outside shifts, and the past', async () => {
    const closed = book('Closed', '07700000104', { appointmentDate: '2026-12-17', scheduledTime: '16:00' });
    await expect(closed).rejects.toBeInstanceOf(BookingRejectedError);
    await expect(closed).rejects.toMatchObject({ code: 'CLOSED', closureReason: 'Holiday' });
    await expect(book('Outside', '07700000105', { appointmentDate: THU, scheduledTime: '19:00' })).rejects.toMatchObject({ code: 'OUTSIDE_SHIFT' });
    await expect(book('Past', '07700000106', { appointmentDate: '2026-12-03', scheduledTime: '16:00' })).rejects.toMatchObject({ code: 'IN_PAST' });
  });

  it('still accepts a walk-in with no chosen time when a schedule exists', async () => {
    const r = await book('Walk In 2', '07700000107', { appointmentDate: THU });
    expect(r.appointment.status).toBe('waiting');
    expect(r.appointment.shiftId).toBeUndefined(); // 15:00 is outside the 16:00 shift
  });

  it('reports future bookings a new schedule would strand, without moving them', async () => {
    const next = normalizeSchedule({ weekly: [{ id: 'thu-late', weekday: 4, start: '18:00', end: '20:00', slotMinutes: 15 }] });
    const r = await store().transaction(() => store().updateSchedule(next));
    const slot = r.snapshot.appointments.find((a) => a.patientName === 'Slot Patient')!;
    expect(r.orphanedIds).toEqual([slot.id]);
    expect(slot.scheduledTime).toBe('16:00');
  });

  it('continues the queue numbering of the evening for the after-midnight part of a shift', async () => {
    await store().transaction(() =>
      store().updateSchedule(normalizeSchedule({ weekly: [{ id: 'thu-night', weekday: 4, start: '20:00', end: '02:00', slotMinutes: 30 }] }))
    );
    const evening = await book('Evening', '07700000108', { appointmentDate: THU, scheduledTime: '20:00' });
    const late = await book('After Midnight', '07700000109', { appointmentDate: '2026-12-11', scheduledTime: '01:00' });
    expect(late.appointment).toMatchObject({ appointmentDate: '2026-12-11', shiftDate: THU, queueNumber: evening.appointment.queueNumber + 1 });
  });
});
