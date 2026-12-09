import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import {
  MIN_GROUP_CLINICS,
  benchmarkFor,
  completeMonths,
  governorateOf,
  monthRange,
  monthTotals,
  totalsProblem,
  type MonthTotals,
  benchmarkSyncDue,
} from '@/lib/benchmarks/benchmarks';
import { installationId, licenseKeyHash, signReport } from '@/lib/telemetry/report';
import type { ClinicSyncSnapshot } from '@/lib/lan-sync-store';

type Src = Pick<ClinicSyncSnapshot, 'appointments' | 'invoices' | 'payments'>;

const apt = (i: number, day: string, status: string, extra: Record<string, unknown> = {}) => ({
  id: `a${i}`,
  appointmentDate: day,
  status,
  bookedAt: `${day}T06:00:00.000Z`,
  ...extra,
});
const invoice = (i: number, day: string, lines: Array<[string, number]>) => ({
  id: `inv${i}`,
  number: `INV-${i}`,
  patientId: `p${i}`,
  patientName: `Patient ${i}`,
  patientCode: `C${i}`,
  date: day,
  lines: lines.map(([kind, price], j) => ({ id: `l${i}${j}`, kind, description: 'x', quantity: 1, unitPriceIqd: price })),
  discountIqd: 0,
  totalIqd: lines.reduce((s, [, p]) => s + p, 0),
  status: 'issued',
  createdAt: `${day}T08:00:00Z`,
  createdBy: 'u',
});
const pay = (i: number, invoiceId: string, amount: number, day: string) => ({
  id: `pay${i}`, number: `R-${i}`, invoiceId, patientId: 'p', kind: 'payment', amountIqd: amount, method: 'cash', date: day, recordedAt: `${day}T09:00:00Z`, recordedBy: 'u',
});

describe('months', () => {
  it('lists the last complete months and their ranges', () => {
    expect(completeMonths('2026-12-09')).toEqual(['2026-11', '2026-10', '2026-09']);
    expect(completeMonths('2026-01-15', 2)).toEqual(['2025-12', '2025-11']);
    expect(monthRange('2028-02')).toEqual(['2028-02-01', '2028-02-29']);
  });
});

describe('monthly totals', () => {
  const src = (): Src => {
    const appointments = [
      ...Array.from({ length: 10 }, (_, i) =>
        apt(i, '2026-11-10', 'completed', { arrivedAt: '2026-11-10T08:00:00.000Z', consultStartedAt: `2026-11-10T08:${String(10 + i).padStart(2, '0')}:00.000Z`, consultEndedAt: '2026-11-10T09:00:00.000Z' })
      ),
      apt(20, '2026-11-11', 'no_show'),
      apt(21, '2026-11-11', 'no_show'),
      apt(30, '2026-10-05', 'completed'),
    ];
    const invoices = [
      ...Array.from({ length: 6 }, (_, i) => invoice(i, '2026-11-10', [['consultation', 25000]])),
      invoice(9, '2026-11-12', [['consultation', 25000], ['lab', 40000]]),
    ];
    const payments = invoices.slice(0, 5).map((inv, i) => pay(i, inv.id, inv.totalIqd, '2026-11-10'));
    return { appointments, invoices, payments } as unknown as Src;
  };

  it('computes the shared figures from the existing engines', () => {
    const t = monthTotals(src(), '2026-11', '2026-12-09');
    expect(t.visits).toBe(10);
    expect(t.noShowRatePct).toBe(17); // 2 of 12 settled
    expect(t.medianWaitMinutes).toBe(15);
    // 5 of 7 invoices paid: 125,000 of 215,000
    expect(t.collectionRatePct).toBe(58);
    expect(t.avgInvoiceByKind).toEqual({ consultation: 25000 }); // lab on one invoice only: not shared
    expect(totalsProblem(t)).toBeNull();
  });

  it('shares no money figures with fewer than 5 invoices, and nothing per patient', () => {
    const s = src();
    const t = monthTotals({ ...s, invoices: s.invoices!.slice(0, 4) }, '2026-11', '2026-12-09');
    expect(t.collectionRatePct).toBeNull();
    expect(t.avgInvoiceByKind).toEqual({});
    expect(JSON.stringify(monthTotals(s, '2026-11', '2026-12-09'))).not.toMatch(/Patient|C\d|inv\d/);
  });

  it('refuses extra fields, patient data and impossible values', () => {
    const ok = monthTotals(src(), '2026-11', '2026-12-09');
    expect(totalsProblem({ ...ok, patients: ['Ali'] })).toBe('unexpected fields');
    expect(totalsProblem({ ...ok, noShowRatePct: 140 })).toBe('noShowRatePct');
    expect(totalsProblem({ ...ok, avgInvoiceByKind: { surgery_ali: 5 } })).toBe('avgInvoiceByKind');
    expect(totalsProblem({ ...ok, month: '2026-13' })).toBe('month');
    expect(totalsProblem({ ...ok, visits: 2.5 })).toBe('visits');
  });
});

const totals = (month: string, visits: number, extra: Partial<MonthTotals> = {}): MonthTotals => ({
  month, visits, noShowRatePct: null, medianWaitMinutes: null, collectionRatePct: null, avgInvoiceByKind: {}, ...extra,
});

describe('benchmarks', () => {
  const meta = { month: '2026-11', specialty: 'pediatrics', governorate: 'بغداد' };
  it(`needs ${MIN_GROUP_CLINICS} clinics with a value before showing a figure`, () => {
    const four = [100, 200, 300, 400].map((v) => totals('2026-11', v));
    const r4 = benchmarkFor(four, four[0], meta).metrics.find((m) => m.metric === 'visits')!;
    expect(r4).toMatchObject({ status: 'insufficient', clinics: 4, mine: 100 });
    const five = [100, 200, 300, 400, 500].map((v) => totals('2026-11', v));
    const r5 = benchmarkFor(five, five[0], meta).metrics.find((m) => m.metric === 'visits')!;
    expect(r5).toMatchObject({ status: 'ok', clinics: 5, median: 300, p25: 200, p75: 400, mine: 100, position: 'below' });
  });

  it('counts only clinics that have the figure', () => {
    const group = [1, 2, 3, 4, 5].map((v, i) => totals('2026-11', v, { collectionRatePct: i < 4 ? 90 : null }));
    const r = benchmarkFor(group, group[0], meta).metrics.find((m) => m.metric === 'collectionRatePct')!;
    expect(r).toMatchObject({ status: 'insufficient', clinics: 4 });
  });

  it('reads the governorate from the licence', () => {
    expect(governorateOf('ديالى — بعقوبة')).toBe('ديالى');
    expect(governorateOf('البصرة')).toBe('البصرة');
    expect(governorateOf(undefined)).toBe('unknown');
  });
});

describe('sync schedule', () => {
  const now = Date.parse('2026-12-09T10:00:00Z');
  it('sends when a new month completed, retries hourly, and retries a pending deletion', () => {
    const base = { enabled: true, changedAt: '', changedBy: 'd' };
    expect(benchmarkSyncDue(undefined, '2026-12-09', now)).toBe(false);
    expect(benchmarkSyncDue({ ...base, lastSubmittedMonth: '2026-10' }, '2026-12-09', now)).toBe(true);
    expect(benchmarkSyncDue({ ...base, lastSubmittedMonth: '2026-11' }, '2026-12-09', now)).toBe(false);
    expect(benchmarkSyncDue({ ...base, lastSubmittedMonth: '2026-10', lastErrorAt: new Date(now - 600_000).toISOString() }, '2026-12-09', now)).toBe(false);
    expect(benchmarkSyncDue({ ...base, enabled: false, withdrawPending: true }, '2026-12-09', now)).toBe(true);
    expect(benchmarkSyncDue({ ...base, enabled: false }, '2026-12-09', now)).toBe(false);
  });
});

describe('owner server and clinic', () => {
  const originalCwd = process.cwd();
  let tmp: string;
  let admin: typeof import('@/lib/super-admin-store');
  let owner: typeof import('@/lib/benchmarks/owner-store');
  let telemetry: typeof import('@/lib/telemetry/owner-store');
  let clinic: typeof import('@/lib/benchmarks/clinic');
  let store: typeof import('@/lib/lan-sync-store');
  const keys: string[] = [];

  const signed = (key: string, body: string) => {
    const h = licenseKeyHash(key);
    const time = Date.now();
    const nonce = Math.random().toString(16).slice(2).padEnd(20, '7');
    return { install: installationId(h), time: String(time), nonce, signature: signReport(h, time, nonce, body) };
  };
  const call = (key: string, req: unknown) => {
    const body = JSON.stringify(req);
    return owner.handleBenchmarkRequest(signed(key, body), body);
  };
  const submit = (key: string, visits: number, month = '2026-11') => call(key, { action: 'submit', specialty: 'pediatrics', months: [totals(month, visits)] });

  beforeAll(async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-12-09T10:00:00Z'));
    tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'logos-bench-'));
    process.chdir(tmp);
    delete process.env.SUPABASE_URL;
    delete process.env.LOGOS_STORAGE;
    admin = await import('@/lib/super-admin-store');
    telemetry = await import('@/lib/telemetry/owner-store');
    owner = await import('@/lib/benchmarks/owner-store');
    store = await import('@/lib/lan-sync-store');
    clinic = await import('@/lib/benchmarks/clinic');
    await Promise.all([admin.superAdminStore.refresh(), telemetry.ownerTelemetryStore.refresh(), owner.ownerBenchmarksStore.refresh(), store.lanSyncStore.refresh()]);
    for (let i = 0; i < 6; i++) {
      keys.push(admin.issueNewManagedLicense({ clinicName: `C${i}`, doctorName: 'D', doctorPhone: '', governorate: i < 5 ? 'بغداد — الكرخ' : 'البصرة', tier: 'pro', durationDays: 30 }).licenseKey);
    }
  });

  afterAll(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
    delete process.env.LOGOS_OWNER_SERVER_URL;
    process.chdir(originalCwd);
    fs.rmSync(tmp, { recursive: true, force: true });
  });

  it('shows "insufficient" until 5 clinics of the same specialty and governorate share', () => {
    for (let i = 0; i < 4; i++) expect(submit(keys[i], 100 * (i + 1)).status).toBe(200);
    const r4 = submit(keys[5], 999); // Basra: another group
    expect(r4.body.ok && r4.body.result?.governorate).toBe('البصرة');
    const four = call(keys[0], { action: 'results' });
    expect(four.body.ok && four.body.result?.metrics.find((m) => m.metric === 'visits')?.status).toBe('insufficient');
    const fifth = submit(keys[4], 500);
    const visits = fifth.body.ok ? fifth.body.result?.metrics.find((m) => m.metric === 'visits') : null;
    expect(visits).toMatchObject({ status: 'ok', clinics: 5, median: 300, mine: 500, position: 'above' });
    expect(owner.sharingSummary()).toEqual([
      { specialty: 'pediatrics', governorate: 'بغداد', clinics: 5 },
      { specialty: 'pediatrics', governorate: 'البصرة', clinics: 1 },
    ]);
  });

  it('refuses a clinic that does not share, the current month, extra fields and inactive licences', () => {
    const notSharing = admin.issueNewManagedLicense({ clinicName: 'N', doctorName: 'D', doctorPhone: '', tier: 'pro', durationDays: 30 }).licenseKey;
    expect(call(notSharing, { action: 'results' }).body).toMatchObject({ ok: false, code: 'NOT_SHARING' });
    expect(submit(keys[0], 1, '2026-12').body).toMatchObject({ ok: false, code: 'BAD_TOTALS', problem: 'month not complete' });
    expect(call(keys[0], { action: 'submit', specialty: 'pediatrics', months: [], clinicName: 'x' }).body).toMatchObject({ code: 'BAD_TOTALS' });
    admin.performLicenseAdminAction({ licenseKey: notSharing, command: 'suspend' });
    expect(submit(notSharing, 5).body).toMatchObject({ ok: false, code: 'LICENCE_INACTIVE' });
    const body = JSON.stringify({ action: 'results' });
    expect(owner.handleBenchmarkRequest({ ...signed(keys[0], body), signature: '0'.repeat(64) }, body).body).toMatchObject({ code: 'BAD_SIGNATURE' });
  });

  it('withdrawing deletes every month the clinic shared, and the group drops below 5', () => {
    const r = call(keys[4], { action: 'withdraw' });
    expect(r.body).toMatchObject({ ok: true, sharing: false, deleted: true });
    expect(call(keys[4], { action: 'results' }).body).toMatchObject({ code: 'NOT_SHARING' });
    const after = call(keys[0], { action: 'results' });
    expect(after.body.ok && after.body.result?.metrics.find((m) => m.metric === 'visits')?.status).toBe('insufficient');
  });

  it('the clinic switches sharing on, receives its benchmarks, and a failed withdrawal stays pending until confirmed', async () => {
    const key = keys[4];
    fs.mkdirSync(path.join(tmp, 'data'), { recursive: true });
    fs.writeFileSync(path.join(tmp, 'data', 'license-state.json'), JSON.stringify({ keyHash: licenseKeyHash(key), tier: 'pro', expiresAt: '2027-12-01T00:00:00Z' }));
    process.env.LOGOS_OWNER_SERVER_URL = 'http://localhost:3999';
    let sent = '';
    const viaOwner = async (_u: URL, init: RequestInit) => {
      const h = init.headers as Record<string, string>;
      sent = String(init.body);
      const r = owner.handleBenchmarkRequest({ install: h['x-logos-install'], time: h['x-logos-time'], nonce: h['x-logos-nonce'], signature: h['x-logos-signature'] }, sent);
      return new Response(JSON.stringify(r.body), { status: r.status });
    };
    vi.stubGlobal('fetch', viaOwner);
    // Give the clinic some November visits so a month is shared.
    await store.lanSyncStore.transaction(() => store.lanSyncStore.registerPatientAndBook({ fullName: 'Bench Patient', phone: '07700000999', feeIqd: 0 }));

    const on = await clinic.setSharing(true, 'Dr Test');
    expect(on.ok).toBe(true);
    const state = store.lanSyncStore.getSnapshot().benchmarkSharing!;
    expect(state).toMatchObject({ enabled: true, changedBy: 'Dr Test', lastSubmittedMonth: '2026-11' });
    expect(sent).not.toContain('Bench Patient');
    expect(sent).not.toContain('07700000999');
    expect(JSON.parse(sent)).toMatchObject({ action: 'submit', specialty: store.lanSyncStore.getSnapshot().specialty });

    vi.stubGlobal('fetch', async () => {
      throw new TypeError('fetch failed');
    });
    const off = await clinic.setSharing(false, 'Dr Test');
    expect(off).toEqual({ ok: false, code: 'UNREACHABLE' });
    expect(store.lanSyncStore.getSnapshot().benchmarkSharing).toMatchObject({ enabled: false, withdrawPending: true, lastError: 'UNREACHABLE' });
    expect(owner.sharingSummary().filter((g) => g.governorate === 'بغداد').reduce((n, g) => n + g.clinics, 0)).toBe(5); // still on the server

    vi.stubGlobal('fetch', viaOwner);
    const retry = await clinic.syncBenchmarks();
    expect(retry).toEqual({ ok: true, deleted: true });
    expect(store.lanSyncStore.getSnapshot().benchmarkSharing).toMatchObject({ enabled: false, withdrawPending: false });
    expect(owner.sharingSummary().filter((g) => g.governorate === 'بغداد').reduce((n, g) => n + g.clinics, 0)).toBe(4);
    expect(owner.resultFor(key)).toBeNull();
  });
});
