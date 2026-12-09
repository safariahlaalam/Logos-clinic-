import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import {
  MAX_CLOCK_SKEW_MS,
  MAX_REPORTS_PER_DAY,
  buildHealthReport,
  installationId,
  licenseKeyHash,
  reportProblem,
  signReport,
  signatureMatches,
  type HealthReport,
  type ReportInput,
  dailyReportDue,
} from '@/lib/telemetry/report';

const NOW = new Date('2026-12-09T10:00:00.000Z');
const input = (over: Partial<ReportInput> = {}): ReportInput => ({
  reason: 'daily',
  now: NOW,
  appVersion: '1.0.0',
  plan: 'pro',
  subscription: 'active',
  storageMode: 'local',
  devices: 3,
  lastSyncAt: '2026-12-09T09:00:00Z',
  lastLocalCopy: { date: '2026-12-09', ok: true },
  cloudBackupFailing: false,
  month: { aiFailed: 2, whatsappSent: 40, whatsappFailed: 1, aiByFeature: { ai_scribe: { requests: 12 }, ai_chatbot: { requests: 0 } } },
  syncErrors: 0,
  ...over,
});

describe('health report content', () => {
  it('builds a report that passes the strict check', () => {
    const r = buildHealthReport(input());
    expect(reportProblem(r)).toBeNull();
    expect(r.featureUse).toEqual({ ai_scribe: 12 });
    expect(r.errors).toEqual({ ai: 2, whatsapp: 1, sync: 0, cloudBackupFailing: 0, localCopyFailed: 0 });
    expect(r.period).toBe('2026-12');
    expect(r.lastSyncAt).toBe('2026-12-09T09:00:00.000Z');
  });

  it('drops anything that does not fit the patterns instead of sending it', () => {
    const r = buildHealthReport(
      input({
        appVersion: 'Dr Ahmed clinic',
        plan: 'أحمد',
        devices: -4,
        lastLocalCopy: { date: '2026-12-09', ok: false },
        month: { aiFailed: 0, whatsappSent: 0, whatsappFailed: 0, aiByFeature: { 'Patient Ali': { requests: 3 }, ok_feature: { requests: 1 } } },
      })
    );
    expect(r.appVersion).toBe('unknown');
    expect(r.plan).toBe('unknown');
    expect(r.devices).toBe(0);
    expect(r.lastLocalCopy).toBeNull();
    expect(r.errors.localCopyFailed).toBe(1);
    expect(r.featureUse).toEqual({ ok_feature: 1 });
    expect(reportProblem(r)).toBeNull();
  });

  it('refuses extra fields, names, text in counts and money-like values', () => {
    const ok = buildHealthReport(input());
    expect(reportProblem({ ...ok, patientName: 'Ali' })).toBe('unexpected fields');
    expect(reportProblem({ ...ok, devices: '3' })).toBe('devices');
    expect(reportProblem({ ...ok, appVersion: 'Ali Hassan 0770' })).toBe('appVersion');
    expect(reportProblem({ ...ok, featureUse: { 'ali hassan': 1 } })).toBe('featureUse');
    expect(reportProblem({ ...ok, errors: { ...ok.errors, revenueIqd: 50000 } })).toBe('errors');
    expect(reportProblem({ ...ok, lastSyncAt: 'yesterday' })).toBe('lastSyncAt');
    expect(reportProblem({ ...ok, whatsappSent: 1.5 })).toBe('whatsappSent');
    expect(reportProblem(null)).toBe('not an object');
  });
});

describe('signing', () => {
  const hash = licenseKeyHash('logos-pro-7k9m-24xq ');
  it('derives the hash from the key as the clinic stores it, and an id that reveals neither', () => {
    expect(hash).toBe(licenseKeyHash('LOGOS-PRO-7K9M-24XQ'));
    const id = installationId(hash);
    expect(id).toMatch(/^[0-9a-f]{32}$/);
    expect(hash.includes(id)).toBe(false);
  });

  it('accepts the right signature and refuses a changed body, time or key', () => {
    const body = JSON.stringify(buildHealthReport(input()));
    const sig = signReport(hash, 1000, 'a'.repeat(32), body);
    expect(signatureMatches(hash, 1000, 'a'.repeat(32), body, sig)).toBe(true);
    expect(signatureMatches(hash, 1000, 'a'.repeat(32), body.replace('"devices":3', '"devices":4'), sig)).toBe(false);
    expect(signatureMatches(hash, 1001, 'a'.repeat(32), body, sig)).toBe(false);
    expect(signatureMatches(licenseKeyHash('LOGOS-ENT-9P3L-88VD'), 1000, 'a'.repeat(32), body, sig)).toBe(false);
    expect(signatureMatches(hash, 1000, 'a'.repeat(32), body, 'not-hex')).toBe(false);
  });
});

describe('daily schedule', () => {
  const H = 3600_000;
  it('sends when nothing was sent in 24 hours, retrying at most hourly', () => {
    const now = NOW.getTime();
    expect(dailyReportDue(now)).toBe(true);
    expect(dailyReportDue(now, now - 2 * H, now - 2 * H)).toBe(false);
    expect(dailyReportDue(now, now - 25 * H, now - 25 * H)).toBe(true);
    expect(dailyReportDue(now, now - 25 * H, now - 30 * 60_000)).toBe(false);
    expect(dailyReportDue(now, undefined, now - 2 * H)).toBe(true);
  });
});

describe('owner server intake and clinic sender', () => {
  const originalCwd = process.cwd();
  const KEY = 'LOGOS-PRO-7K9M-24XQ'; // development sample licence (seeded outside production)
  const hash = licenseKeyHash(KEY);
  let tmp: string;
  let owner: typeof import('@/lib/telemetry/owner-store');
  let admin: typeof import('@/lib/super-admin-store');
  let clinic: typeof import('@/lib/telemetry/clinic');

  const signed = (body: string, opts: { time?: number; nonce?: string; key?: string } = {}) => {
    const time = opts.time ?? Date.now();
    const nonce = opts.nonce ?? Math.random().toString(16).slice(2).padEnd(16, '0') + 'abcd';
    const h = opts.key ? licenseKeyHash(opts.key) : hash;
    return { install: installationId(h), time: String(time), nonce, signature: signReport(h, time, nonce, body) };
  };
  const report = (over: Partial<ReportInput> = {}) => JSON.stringify(buildHealthReport(input({ now: new Date(), ...over })));

  beforeAll(async () => {
    tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'logos-telemetry-'));
    process.chdir(tmp);
    delete process.env.SUPABASE_URL;
    delete process.env.LOGOS_STORAGE;
    admin = await import('@/lib/super-admin-store');
    owner = await import('@/lib/telemetry/owner-store');
    clinic = await import('@/lib/telemetry/clinic');
    await admin.superAdminStore.refresh();
    await owner.ownerTelemetryStore.refresh();
  });

  afterAll(() => {
    vi.unstubAllGlobals();
    delete process.env.LOGOS_OWNER_SERVER_URL;
    process.chdir(originalCwd);
    fs.rmSync(tmp, { recursive: true, force: true });
  });

  it('records a signed report against its licence', () => {
    const body = report();
    const r = owner.receiveReport(signed(body), body);
    expect(r).toMatchObject({ ok: true, status: 200, licenceStatus: 'active' });
    const inst = owner.listInstallations()[KEY];
    expect(inst.report.devices).toBe(3);
    expect(inst.history).toHaveLength(1);
    expect(Object.values(inst.perDay)).toEqual([1]);
  });

  it('refuses a replayed nonce, an old time, a wrong signature and an unknown installation', () => {
    const body = report();
    const h = signed(body);
    expect(owner.receiveReport(h, body).ok).toBe(true);
    expect(owner.receiveReport(h, body).code).toBe('REPLAY');
    expect(owner.receiveReport(signed(body, { time: Date.now() - MAX_CLOCK_SKEW_MS - 1000 }), body).code).toBe('STALE');
    expect(owner.receiveReport({ ...signed(body), signature: 'f'.repeat(64) }, body).code).toBe('BAD_SIGNATURE');
    expect(owner.receiveReport(signed(body, { key: 'LOGOS-PRO-NOPE-NOPE' }), body).code).toBe('UNKNOWN_INSTALLATION');
    expect(owner.receiveReport({ install: null, time: null, nonce: null, signature: null }, body).code).toBe('BAD_REQUEST');
  });

  it('refuses a correctly signed report that carries anything extra', () => {
    const body = JSON.stringify({ ...JSON.parse(report()), patients: ['Ali Hassan'] });
    const r = owner.receiveReport(signed(body), body);
    expect(r).toMatchObject({ ok: false, status: 422, code: 'BAD_REPORT' });
    expect(JSON.stringify(owner.listInstallations())).not.toContain('Ali Hassan');
  });

  it('limits reports per installation per day', () => {
    const inst = owner.listInstallations()[KEY];
    inst.perDay[new Date().toISOString().slice(0, 10)] = MAX_REPORTS_PER_DAY;
    const body = report();
    expect(owner.receiveReport(signed(body), body).code).toBe('TOO_MANY');
    inst.perDay = {};
  });

  it('the clinic sends nothing without the server address or an activated licence', async () => {
    delete process.env.LOGOS_OWNER_SERVER_URL;
    expect((await clinic.sendHealthReport('manual')).code).toBe('NOT_CONFIGURED');
    process.env.LOGOS_OWNER_SERVER_URL = 'http://example.com';
    expect(clinic.ownerServerUrl()).toBeNull(); // plain http only to this computer
    process.env.LOGOS_OWNER_SERVER_URL = 'http://localhost:3999';
    expect((await clinic.sendHealthReport('manual')).code).toBe('NO_LICENCE');
  });

  it('the clinic signs its report so the owner server accepts it, and keeps what it sent', async () => {
    fs.mkdirSync(path.join(tmp, 'data'), { recursive: true });
    fs.writeFileSync(path.join(tmp, 'data', 'license-state.json'), JSON.stringify({ keyHash: hash, tier: 'pro', expiresAt: '2027-12-01T00:00:00Z' }));
    clinic.noteStation('192.168.1.20', 'browser A');
    clinic.noteStation('192.168.1.21', 'browser B');
    clinic.noteSyncError();
    let seenHeaders: Record<string, string> = {};
    vi.stubGlobal('fetch', async (_url: URL, init: RequestInit) => {
      seenHeaders = init.headers as Record<string, string>;
      const body = String(init.body);
      const r = owner.receiveReport(
        { install: seenHeaders['x-logos-install'], time: seenHeaders['x-logos-time'], nonce: seenHeaders['x-logos-nonce'], signature: seenHeaders['x-logos-signature'] },
        body
      );
      return new Response(JSON.stringify(r.ok ? { ok: true, licenceStatus: r.licenceStatus } : { ok: false, code: r.code }), { status: r.status });
    });
    const result = await clinic.sendHealthReport('manual');
    expect(result).toMatchObject({ ok: true, code: 'SENT', licenceStatus: 'active' });
    const status = clinic.telemetryStatus();
    expect(status.lastReport?.devices).toBe(2);
    expect(status.lastReport?.errors.sync).toBe(1);
    expect(status.lastReport?.subscription).toBe('active');
    expect(owner.listInstallations()[KEY].report.reason).toBe('manual');
    // Neither the licence key nor its hash travels.
    expect(JSON.stringify(seenHeaders) + JSON.stringify(status.lastReport)).not.toContain(hash);
    expect(JSON.stringify(seenHeaders)).not.toContain(KEY);
    // The failed save was reported, so the counter starts again.
    expect(clinic.currentReport('daily').errors.sync).toBe(0);
  });

  it('a refused send is reported as refused, not sent', async () => {
    vi.stubGlobal('fetch', async () => new Response(JSON.stringify({ ok: false, code: 'BAD_SIGNATURE' }), { status: 401 }));
    const r = await clinic.sendHealthReport('manual');
    expect(r).toMatchObject({ ok: false, code: 'REFUSED', detail: 'BAD_SIGNATURE' });
    vi.stubGlobal('fetch', async () => {
      throw new TypeError('fetch failed');
    });
    expect((await clinic.sendHealthReport('manual')).code).toBe('UNREACHABLE');
  });
});

export type { HealthReport };
