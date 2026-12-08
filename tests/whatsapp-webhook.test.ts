import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { NextRequest } from 'next/server';
import { normalizeSchedule } from '@/lib/scheduling/schedule';

// Thursday 2026-12-10, 09:00 local. No WhatsApp token: replies are not sent anywhere.
describe('WhatsApp webhook (real route and stores, temporary data folder)', () => {
  const originalCwd = process.cwd();
  let tmp: string;
  let lan: typeof import('@/lib/lan-sync-store');
  let wa: typeof import('@/lib/whatsapp-reminder-engine');
  let route: typeof import('@/app/api/whatsapp-webhook/route');
  const store = () => lan.lanSyncStore;

  const inbound = (from: string, text: string) =>
    route.POST(
      new NextRequest('http://localhost/api/whatsapp-webhook', {
        method: 'POST',
        body: JSON.stringify({
          entry: [{ changes: [{ value: { metadata: { phone_number_id: 'test' }, messages: [{ from, type: 'text', text: { body: text } }] } }] }],
        }),
      })
    );
  const status = (wamid: string, s: string) =>
    route.POST(
      new NextRequest('http://localhost/api/whatsapp-webhook', {
        method: 'POST',
        body: JSON.stringify({ entry: [{ changes: [{ value: { statuses: [{ id: wamid, status: s }] } }] }] }),
      })
    );

  beforeAll(async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date(2026, 11, 10, 9, 0, 0));
    tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'logos-webhook-'));
    process.chdir(tmp);
    delete process.env.SUPABASE_URL;
    delete process.env.LOGOS_STORAGE;
    delete process.env.WHATSAPP_ACCESS_TOKEN;
    delete process.env.WHATSAPP_APP_SECRET;
    lan = await import('@/lib/lan-sync-store');
    wa = await import('@/lib/whatsapp-reminder-engine');
    route = await import('@/app/api/whatsapp-webhook/route');
    await store().refresh();
    await store().transaction(() =>
      store().updateSchedule(normalizeSchedule({ weekly: [{ id: 'thu', weekday: 4, start: '16:00', end: '18:00', slotMinutes: 30 }], closures: [], extraShifts: [] }))
    );
    await store().transaction(() => store().registerPatientAndBook({ fullName: 'Zainab Hussein', phone: '07704444444', feeIqd: 0, whatsappConsent: true }));
  });

  afterAll(() => {
    vi.useRealTimers();
    process.chdir(originalCwd);
    fs.rmSync(tmp, { recursive: true, force: true });
  });

  it('a WhatsApp booking lands in the clinic appointments', async () => {
    expect((await inbound('9647705555555', 'حجز')).status).toBe(200);
    await inbound('9647705555555', 'حسن كريم علي');
    await inbound('9647705555555', '1');
    const snap = store().getSnapshot();
    const p = snap.patients.find((x) => x.fullName === 'حسن كريم علي');
    expect(p?.phone).toBe('07705555555');
    expect(snap.appointments.find((a) => a.patientId === p!.id)).toMatchObject({ scheduledTime: '16:00', status: 'scheduled', notes: 'Booked by the patient on WhatsApp' });
  });

  it('STOP turns consent off in the patient file and blocks every message type', async () => {
    await inbound('9647704444444', 'إيقاف');
    const z = store().getSnapshot().patients.find((x) => x.fullName === 'Zainab Hussein')!;
    expect(z.whatsappConsent).toBe(false);
    for (const trigger of ['appointment_postponed', 'manual_individual'] as const) {
      const r = await wa.whatsappReminderStore.dispatchNotification({
        patientId: z.id,
        patientName: z.fullName,
        patientPhone: z.phone,
        appointmentDate: '2026-12-10',
        appointmentTime: '16:30',
        trigger,
        bypassDuplicateCheck: true,
      });
      expect(r.record.status).toBe('skipped_no_consent');
    }
    await inbound('9647704444444', 'START');
    expect(store().getSnapshot().patients.find((x) => x.id === z.id)!.whatsappConsent).toBe(true);
  });

  it('delivery statuses never move backwards', async () => {
    const z = store().getSnapshot().patients.find((x) => x.fullName === 'Zainab Hussein')!;
    const r = await wa.whatsappReminderStore.dispatchNotification({
      patientId: z.id,
      patientName: z.fullName,
      patientPhone: z.phone,
      appointmentDate: '2026-12-10',
      appointmentTime: '17:00',
      trigger: 'manual_individual',
      bypassDuplicateCheck: true,
    });
    // Pretend the provider accepted it.
    wa.whatsappReminderStore.recordExternalDelivery({ ...r.record, id: 'wa-test', wamid: 'wamid.T1', status: 'sent' });
    await status('wamid.T1', 'read');
    await status('wamid.T1', 'delivered');
    const rec = wa.whatsappReminderStore.getSnapshot().deliveries.find((d: { wamid?: string }) => d.wamid === 'wamid.T1');
    expect(rec?.status).toBe('read');
  });
});
