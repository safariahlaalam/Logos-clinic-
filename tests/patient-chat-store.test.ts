import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { normalizeSchedule } from '@/lib/scheduling/schedule';

// Thursday 2026-12-10, 09:00 local. Shift: Thursday 16:00-17:00, 30-minute slots (2 slots).
describe('WhatsApp chat books on the clinic schedule (real store, temporary data folder)', () => {
  const originalCwd = process.cwd();
  let tmp: string;
  let mod: typeof import('@/lib/lan-sync-store');
  let chat: typeof import('@/lib/whatsapp/chat-runner');
  const store = () => mod.lanSyncStore;
  const send = (phone: string, text: string) => chat.runPatientChat({ phone, text });

  beforeAll(async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date(2026, 11, 10, 9, 0, 0));
    tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'logos-chat-'));
    process.chdir(tmp);
    delete process.env.SUPABASE_URL;
    delete process.env.LOGOS_STORAGE;
    mod = await import('@/lib/lan-sync-store');
    chat = await import('@/lib/whatsapp/chat-runner');
    await store().refresh();
    await store().transaction(() =>
      store().updateSchedule(
        normalizeSchedule({ weekly: [{ id: 'thu', weekday: 4, start: '16:00', end: '17:00', slotMinutes: 30 }], closures: [], extraShifts: [] })
      )
    );
  });

  afterAll(() => {
    vi.useRealTimers();
    process.chdir(originalCwd);
    fs.rmSync(tmp, { recursive: true, force: true });
  });

  it('a new number gives a name, picks a slot and becomes a clinic booking', async () => {
    expect((await send('9647701111111', 'حجز'))[0]).toContain('اسم المريض الثلاثي');
    expect((await send('9647701111111', 'سارة علي حسن'))[0]).toContain('16:00');
    const done = await send('9647701111111', '1');
    expect(done[0]).toContain('تم حجز موعدك');
    const snap = store().getSnapshot();
    const p = snap.patients.find((x) => x.fullName === 'سارة علي حسن')!;
    expect(p).toMatchObject({ phone: '07701111111', whatsappConsent: true });
    expect(snap.appointments.find((a) => a.patientId === p.id)).toMatchObject({ appointmentDate: '2026-12-10', scheduledTime: '16:00', status: 'scheduled' });
    // The same number later is recognised and sees the booking.
    expect((await send('+964 770 111 1111', 'موعدي'))[0]).toContain('16:00');
  });

  it('a slot taken meanwhile is refused and the free ones are offered again', async () => {
    await store().transaction(() => store().registerPatientAndBook({ fullName: 'Ali Kareem', phone: '07702222222', feeIqd: 0 }));
    const ali = store().getSnapshot().patients.find((p) => p.fullName === 'Ali Kareem')!;
    // Ali's walk-in today is not an upcoming booking for the chat (it has no slot), so cancel it first.
    const walkIn = store().getSnapshot().appointments.find((a) => a.patientId === ali.id)!;
    await store().transaction(() => store().updateAppointmentStatus({ appointmentId: walkIn.id, status: 'cancelled' }));

    expect((await send('07702222222', 'book'))[0]).toContain('16:30');
    // Reception takes 16:30 before Ali answers.
    await store().transaction(() =>
      store().registerPatientAndBook({ fullName: 'Walk In', phone: '07703333333', appointmentDate: '2026-12-10', scheduledTime: '16:30', feeIqd: 0 })
    );
    const reply = await send('07702222222', '1');
    expect(reply[0]).toContain('just taken');
    expect(reply[0]).toContain('2026-12-17'); // today is full now; next Thursday is offered
    expect(store().getSnapshot().appointments.filter((a) => a.patientId === ali.id && a.status === 'scheduled')).toHaveLength(0);
  });

  it('cancels only after confirmation', async () => {
    expect((await send('9647701111111', 'إلغاء'))[0]).toContain('هل تريد إلغاءه');
    expect((await send('9647701111111', '1'))[0]).toContain('تم إلغاء موعدك');
    const p = store().getSnapshot().patients.find((x) => x.fullName === 'سارة علي حسن')!;
    expect(store().getSnapshot().appointments.find((a) => a.patientId === p.id)!.status).toBe('cancelled');
  });
});
