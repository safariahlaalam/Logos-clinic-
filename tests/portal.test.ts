import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { normalizeSchedule } from '@/lib/scheduling/schedule';
import { buildPortalItems, diffItems, itemProblem, patientRefOf, phoneHashOf, portalPhone, type PortalItem } from '@/lib/portal/items';
import { licenseKeyHash } from '@/lib/telemetry/report';
import type { ClinicSyncSnapshot } from '@/lib/lan-sync-store';

const emptySchedule = normalizeSchedule({ weekly: [], closures: [], extraShifts: [] });

describe('what a clinic publishes', () => {
  const snap = (portal: Record<string, unknown>) =>
    ({
      clinicNameAr: 'عيادة',
      clinicNameEn: 'Clinic',
      schedule: emptySchedule,
      portal: { enabled: true, changedAt: '', changedBy: '', releases: {}, withdrawn: {}, ...portal },
      patients: [
        { id: 'p1', fullName: 'Child One', phone: '07701234567', pediatric: { vaccinations: [{ vaccine: 'BCG', doseLabel: '1', givenOn: '2026-01-02' }] } },
        { id: 'p2', fullName: 'Landline', phone: '015551234' },
      ],
      appointments: [
        { id: 'a1', patientId: 'p1', appointmentDate: '2026-12-20', scheduledTime: '16:00', status: 'scheduled', queueNumber: 1 },
        { id: 'a2', patientId: 'p1', appointmentDate: '2026-08-01', status: 'completed' },
        { id: 'a3', patientId: 'p2', appointmentDate: '2026-12-20', status: 'scheduled' },
      ],
      invoices: [{ id: 'i1', number: 'INV-1', patientId: 'p1', date: '2026-12-01', lines: [{ description: 'Visit', quantity: 1, unitPriceIqd: 25000 }], discountIqd: 0, totalIqd: 25000, status: 'issued' }],
      payments: [{ id: 'r1', number: 'R-1', invoiceId: 'i1', kind: 'payment', amountIqd: 10000, method: 'cash', date: '2026-12-01' }],
      visits: [
        { id: 'v1', patientId: 'p1', date: '2026-12-01', versions: [{ content: { diagnosisPrimary: 'URTI', clinicalAdvice: 'Rest', prescriptionItems: [] } }] },
        { id: 'v2', patientId: 'p1', date: '2026-12-02', versions: [{ content: { diagnosisPrimary: 'Private', clinicalAdvice: '' } }] },
      ],
    }) as unknown as ClinicSyncSnapshot;

  it('publishes nothing while off, and only mobile numbers, recent bookings and released summaries while on', () => {
    expect(buildPortalItems(snap({ enabled: false }), '2026-12-09', 0)).toEqual([]);
    const items = buildPortalItems(snap({ releases: { v1: { at: 'x', by: 'Dr' } } }), '2026-12-09', 0);
    expect(items.map((i) => i.key).sort()).toEqual(['booking:a1', 'clinic', 'invoice:i1', 'summary:v1', 'vaccines:p1']);
    const booking = items.find((i) => i.key === 'booking:a1')!;
    expect(booking).toMatchObject({ phoneHash: phoneHashOf('+964 770 123 4567'), patientRef: patientRefOf('p1'), data: { cancellable: true } });
    expect(items.find((i) => i.key === 'invoice:i1')!.data).toMatchObject({ totalIqd: 25000, paidIqd: 10000, balanceIqd: 15000, receipts: [{ number: 'R-1' }] });
    expect(items.find((i) => i.key === 'clinic')!.data).toMatchObject({ bookingOpen: false, slots: [] });
    for (const i of items) expect(itemProblem(i)).toBeNull();
  });

  it('skips withdrawn items and works out what changed', () => {
    const before = buildPortalItems(snap({}), '2026-12-09', 0);
    const { next } = diffItems(before, {});
    const after = buildPortalItems(snap({ withdrawn: { 'invoice:i1': { at: 'x', by: 'Dr' } } }), '2026-12-09', 0);
    const d = diffItems(after, next);
    expect(d.upserts).toEqual([]);
    expect(d.deletes).toEqual(['invoice:i1']);
  });

  it('accepts only Iraqi mobiles and refuses malformed items', () => {
    expect(portalPhone('0770 123 4567')).toBe('9647701234567');
    expect(portalPhone('015551234')).toBe('');
    const good: PortalItem = { key: 'booking:a1', kind: 'booking', phoneHash: 'a'.repeat(64), patientName: 'x', patientRef: 'b'.repeat(20), date: '2026-12-01', data: {} };
    expect(itemProblem(good)).toBeNull();
    expect(itemProblem({ ...good, kind: 'invoice' })).toBe('kind');
    expect(itemProblem({ ...good, extra: 1 })).toBe('fields');
    expect(itemProblem({ ...good, key: 'booking:../x y' })).toBe('key');
    expect(itemProblem({ ...good, phoneHash: 'nope' })).toBe('phoneHash');
    expect(itemProblem({ ...good, data: { big: 'x'.repeat(25_000) } })).toBe('too large');
  });
});

// Thursday 2026-12-10, 09:00 local. Shift: Thursdays 16:00-17:00, 30-minute slots.
describe('portal end to end (real stores, temporary data folder, owner server stubbed in-process)', () => {
  const originalCwd = process.cwd();
  let tmp: string;
  let admin: typeof import('@/lib/super-admin-store');
  let telemetry: typeof import('@/lib/telemetry/owner-store');
  let store: typeof import('@/lib/lan-sync-store');
  let hosted: typeof import('@/lib/portal/hosted');
  let clinic: typeof import('@/lib/portal/clinic');
  let repo: import('@/lib/portal/repo').FilePortalRepo;
  const sent: Array<{ phone: string; text: string }> = [];
  const sendCode = async (phone: string, text: string) => {
    sent.push({ phone, text });
    return true;
  };
  const lastCode = () => sent[sent.length - 1].text.match(/\d{6}/)![0];
  const PHONE = '07701111111';
  const phoneHash = phoneHashOf(PHONE);
  const S = () => store.lanSyncStore;

  beforeAll(async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date(2026, 11, 10, 9, 0, 0));
    tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'logos-portal-'));
    process.chdir(tmp);
    delete process.env.SUPABASE_URL;
    delete process.env.LOGOS_STORAGE;
    admin = await import('@/lib/super-admin-store');
    telemetry = await import('@/lib/telemetry/owner-store');
    store = await import('@/lib/lan-sync-store');
    hosted = await import('@/lib/portal/hosted');
    clinic = await import('@/lib/portal/clinic');
    const { FilePortalRepo } = await import('@/lib/portal/repo');
    repo = new FilePortalRepo(path.join(tmp, 'portal-hosted.json'));
    await Promise.all([admin.superAdminStore.refresh(), telemetry.ownerTelemetryStore.refresh(), S().refresh()]);
    const key = admin.issueNewManagedLicense({ clinicName: 'C', doctorName: 'D', doctorPhone: '', tier: 'pro', durationDays: 30 }).licenseKey;
    fs.mkdirSync(path.join(tmp, 'data'), { recursive: true });
    fs.writeFileSync(path.join(tmp, 'data', 'license-state.json'), JSON.stringify({ keyHash: licenseKeyHash(key), tier: 'pro', expiresAt: '2027-12-01T00:00:00Z' }));
    process.env.LOGOS_OWNER_SERVER_URL = 'http://localhost:3999';
    vi.stubGlobal('fetch', async (u: URL, init: RequestInit) => {
      const h = init.headers as Record<string, string>;
      const headers = { install: h['x-logos-install'], time: h['x-logos-time'], nonce: h['x-logos-nonce'], signature: h['x-logos-signature'] };
      const body = String(init.body);
      const r = u.pathname === '/api/portal/publish' ? await hosted.receivePublish(repo, headers, body) : await hosted.clinicRequests(repo, headers, body);
      return new Response(JSON.stringify(r.body), { status: r.status });
    });
    await S().transaction(() =>
      S().updateSchedule(normalizeSchedule({ weekly: [{ id: 'thu', weekday: 4, start: '16:00', end: '17:00', slotMinutes: 30 }], closures: [], extraShifts: [] }))
    );
    await S().transaction(() => S().registerPatientAndBook({ fullName: 'Sara Ali', phone: PHONE, feeIqd: 0 }));
    await S().transaction(() => S().registerPatientAndBook({ fullName: 'Sara Brother', phone: '+9647701111111', feeIqd: 0 }));
  });

  afterAll(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
    delete process.env.LOGOS_OWNER_SERVER_URL;
    process.chdir(originalCwd);
    fs.rmSync(tmp, { recursive: true, force: true });
  });

  it('switching on publishes the clinic item and the patients’ bookings', async () => {
    expect(await clinic.setPortalEnabled(true, 'Dr Test')).toMatchObject({ ok: true, reset: true });
    const items = await repo.itemsForPhone(phoneHash);
    expect(items.filter((i) => i.kind === 'booking')).toHaveLength(2);
    const [c] = await repo.clinicItems([items[0].clinic]);
    expect(c.data).toMatchObject({ bookingOpen: true });
    expect((c.data.slots as unknown[]).slice(0, 3)).toEqual([{ date: '2026-12-10', time: '16:00' }, { date: '2026-12-10', time: '16:30' }, { date: '2026-12-17', time: '16:00' }]);
    expect(c.data.slots).toHaveLength(6);
    // Nothing changed: the next run sends nothing.
    expect(await clinic.syncPortal()).toMatchObject({ ok: true, upserted: 0, deleted: 0 });
  });

  it('a WhatsApp code signs the patient in; unknown numbers get the same answer and no message', async () => {
    expect((await hosted.requestCode(repo, '07709999999', sendCode, 'ar')).body).toEqual({ ok: true, sent: true });
    expect(sent).toHaveLength(0);
    expect((await hosted.requestCode(repo, PHONE, sendCode, 'en')).status).toBe(200);
    expect(sent[0].phone).toBe('9647701111111');
    expect((await hosted.verifyCode(repo, PHONE, lastCode() === '000000' ? '111111' : '000000')).body).toMatchObject({ code: 'WRONG_CODE', attemptsLeft: 4 });
    const v = await hosted.verifyCode(repo, PHONE, lastCode());
    expect(v.token).toBeTruthy();
    expect(await hosted.sessionPhone(repo, v.token)).toBe(phoneHash);
    // A used code does not work twice.
    expect((await hosted.verifyCode(repo, PHONE, lastCode())).body).toMatchObject({ code: 'EXPIRED' });
  });

  it('limits codes per number and attempts per code', async () => {
    const other = '07703333333';
    await S().transaction(() => S().registerPatientAndBook({ fullName: 'Limit Test', phone: other, feeIqd: 0 }));
    await clinic.syncPortal();
    for (let i = 0; i < 3; i++) expect((await hosted.requestCode(repo, other, sendCode, 'ar')).status).toBe(200);
    expect((await hosted.requestCode(repo, other, sendCode, 'ar')).body).toMatchObject({ code: 'TOO_MANY_CODES' });
    for (let i = 0; i < 5; i++) await hosted.verifyCode(repo, other, '999999' === lastCode() ? '999998' : '999999');
    expect((await hosted.verifyCode(repo, other, lastCode())).body).toMatchObject({ code: 'TOO_MANY_ATTEMPTS' });
  });

  it('shows nothing until the notice is accepted, then only this phone’s items without the phone hash', async () => {
    expect((await hosted.patientView(repo, phoneHash)).body).toMatchObject({ needsNotice: true });
    expect((await hosted.acceptNotice(repo, phoneHash, 'old')).body).toMatchObject({ code: 'NOTICE_CHANGED' });
    expect((await hosted.acceptNotice(repo, phoneHash, '2026-12-09')).status).toBe(200);
    const v = (await hosted.patientView(repo, phoneHash)).body as { items: Array<Record<string, unknown>> };
    expect(v.items.map((i) => i.patientName).sort()).toEqual(['Sara Ali', 'Sara Brother']);
    expect(v.items.every((i) => !('phoneHash' in i))).toBe(true);
  });

  it('booking requests are checked on the server, then applied by the clinic with the chat’s rules', async () => {
    const items = await repo.itemsForPhone(phoneHash);
    const clinicId = items[0].clinic;
    const sara = S().getSnapshot().patients.find((p) => p.fullName === 'Sara Ali')!;
    const brother = S().getSnapshot().patients.find((p) => p.fullName === 'Sara Brother')!;
    const book = (patientRef: string, date: string, time: string) => hosted.createRequest(repo, phoneHash, { action: 'book', clinic: clinicId, patientRef, date, time });

    expect((await book(patientRefOf(sara.id), '2026-12-10', '16:15')).body).toMatchObject({ code: 'SLOT_NOT_OFFERED' });
    expect((await book('0'.repeat(20), '2026-12-10', '16:00')).body).toMatchObject({ code: 'NOT_FOUND' });
    // Sara still has today's walk-in: the clinic refuses, as the chat would.
    expect((await book(patientRefOf(sara.id), '2026-12-10', '16:00')).status).toBe(200);
    expect((await book(patientRefOf(sara.id), '2026-12-17', '16:00')).body).toMatchObject({ code: 'ALREADY_REQUESTED' });
    // Her brother's walk-in is cancelled, so his booking goes through.
    const walkIn = S().getSnapshot().appointments.find((a) => a.patientId === brother.id)!;
    await S().transaction(() => S().updateAppointmentStatus({ appointmentId: walkIn.id, status: 'cancelled' }));
    expect((await book(patientRefOf(brother.id), '2026-12-10', '16:30')).status).toBe(200);

    expect(await clinic.syncPortal()).toMatchObject({ ok: true, requests: 2 });
    const snap = S().getSnapshot();
    expect(snap.appointments.find((a) => a.patientId === brother.id && a.status === 'scheduled')).toMatchObject({ appointmentDate: '2026-12-10', scheduledTime: '16:30' });
    expect(snap.appointments.filter((a) => a.patientId === sara.id)).toHaveLength(1);
    expect(snap.portal!.requestLog!.map((r) => [r.status, r.reason ?? ''])).toEqual(
      expect.arrayContaining([
        ['rejected', 'HAS_UPCOMING'],
        ['done', ''],
      ])
    );
    const reqs = await repo.requestsForPhone(phoneHash, 20);
    expect(reqs.every((r) => r.status !== 'pending')).toBe(true);
    // The new booking is published, and 16:30 is no longer offered.
    const [c] = await repo.clinicItems([clinicId]);
    expect((c.data.slots as Array<{ time: string; date: string }>).some((s) => s.date === '2026-12-10' && s.time === '16:30')).toBe(false);
  });

  it('a cancellation request cancels the patient’s own booking', async () => {
    const brother = S().getSnapshot().patients.find((p) => p.fullName === 'Sara Brother')!;
    const apt = S().getSnapshot().appointments.find((a) => a.patientId === brother.id && a.status === 'scheduled')!;
    const clinicId = (await repo.itemsForPhone(phoneHash))[0].clinic;
    expect((await hosted.createRequest(repo, phoneHash, { action: 'cancel', clinic: clinicId, appointmentId: 'nope' })).body).toMatchObject({ code: 'NOT_CANCELLABLE' });
    expect((await hosted.createRequest(repo, phoneHash, { action: 'cancel', clinic: clinicId, appointmentId: apt.id })).status).toBe(200);
    await clinic.syncPortal();
    expect(S().getSnapshot().appointments.find((a) => a.id === apt.id)!.status).toBe('cancelled');
    const published = (await repo.itemsForPhone(phoneHash)).find((i) => i.key === `booking:${apt.id}`)!;
    expect(published.data).toMatchObject({ status: 'cancelled', cancellable: false });
  });

  it('withdrawing an item deletes it; a forged publish is refused; switching off deletes everything', async () => {
    const key = (await repo.itemsForPhone(phoneHash)).find((i) => i.kind === 'booking')!.key;
    await clinic.setItemWithdrawn(key, true, 'Dr Test');
    expect(await clinic.syncPortal()).toMatchObject({ ok: true, deleted: 1 });
    expect((await repo.itemsForPhone(phoneHash)).some((i) => i.key === key)).toBe(false);

    const body = JSON.stringify({ upserts: [], deletes: [], reset: true });
    const forged = await hosted.receivePublish(repo, { install: 'a'.repeat(32), time: String(Date.now()), nonce: 'b'.repeat(32), signature: 'c'.repeat(64) }, body);
    expect(forged.status).toBeGreaterThanOrEqual(400);
    expect((await repo.itemsForPhone(phoneHash)).length).toBeGreaterThan(0);

    expect(await clinic.setPortalEnabled(false, 'Dr Test')).toMatchObject({ ok: true, reset: true });
    expect(await repo.itemsForPhone(phoneHash)).toEqual([]);
    expect(S().getSnapshot().portal).toMatchObject({ enabled: false, resetPending: false, published: {} });
  });

  it('the snapshot sent to browsers never carries what was published', () => {
    const lan = { ...S().getSnapshot(), portal: { ...S().getSnapshot().portal!, published: { 'booking:x': 'secret-hash' } } };
    for (const role of ['doctor', 'secretary'] as const) expect(JSON.stringify(store.sanitizeSnapshotForRole(role, lan))).not.toContain('secret-hash');
  });
});
