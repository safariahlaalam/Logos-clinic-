import { createHash } from 'node:crypto';
import { NextRequest, type NextResponse } from 'next/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const KEY = 'LOGOS-TEST-ACTIVATION-KEY-0001';
const managed: Array<{ licenseKey: string; status: string; tier: string; expiresAt: string }> = [];

// A host without a writable file system, as on Vercel.
vi.mock('fs/promises', () => {
  const readOnly = async () => {
    throw Object.assign(new Error('read-only file system'), { code: 'EROFS' });
  };
  const api = { readFile: readOnly, writeFile: readOnly, mkdir: readOnly, unlink: readOnly };
  return { ...api, default: api };
});
vi.mock('@/lib/persistence/with-stores', () => ({ withStores: (_s: unknown, fn: () => unknown) => fn() }));
vi.mock('@/lib/super-admin-store', () => ({
  superAdminStore: {},
  findManagedLicenseByKey: (key: string) => managed.find((l) => l.licenseKey === key) ?? null,
  isManagedLicenseUsable: (hash: string) => {
    const rec = managed.find((l) => createHash('sha256').update(l.licenseKey).digest('hex') === hash);
    return !rec || rec.status === 'active';
  },
  // The owner store is not writable in these tests: activation falls back to the cookie.
  getHostedActivation: () => null,
  setHostedActivation: () => {},
}));
vi.mock('@/lib/subscription/usage-store', () => ({ subscriptionStateStore: {} }));
vi.mock('@/lib/subscription/entitlements', () => ({
  resolveSubscription: () => ({ status: 'none', pricing: { trialDays: 14 } }),
}));

import { GET, POST } from '@/app/api/license/route';

const activate = async () =>
  (await POST(
    new NextRequest('http://localhost/api/license', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'activate', licenseKey: KEY, clinicName: 'عيادة الاختبار' }),
    }),
  )) as NextResponse;

const status = async (cookie?: string) => {
  const res = await GET(
    new NextRequest('http://localhost/api/license', {
      headers: cookie ? { cookie: `logos_license_session=${cookie}` } : {},
    }),
  );
  return res.json();
};

describe('licence activation on a read-only host', () => {
  beforeEach(() => {
    vi.stubEnv('VERCEL', '1');
    vi.stubEnv('LOGOS_LICENSE_SECRET', 'test-license-secret-0123456789');
    managed.length = 0;
    managed.push({ licenseKey: KEY, status: 'active', tier: 'pro', expiresAt: '2099-01-01T00:00:00.000Z' });
  });
  afterEach(() => vi.unstubAllEnvs());

  it('activates and stays activated through the signed cookie', async () => {
    const res = await activate();
    expect(res.status).toBe(200);
    const cookie = res.cookies.get('logos_license_session')?.value;
    expect(cookie).toBeTruthy();
    const body = await status(cookie);
    expect(body.activated).toBe(true);
    expect(body.license.clinicName).toBe('عيادة الاختبار');
  });

  it('is not activated without a cookie or with a tampered one', async () => {
    const cookie = (await activate()).cookies.get('logos_license_session')!.value;
    expect((await status()).activated).toBe(false);
    expect((await status(`x${cookie}`)).activated).toBe(false);
  });

  it('stops honouring a licence the owner revoked', async () => {
    const cookie = (await activate()).cookies.get('logos_license_session')!.value;
    managed[0].status = 'revoked';
    expect((await status(cookie)).activated).toBe(false);
  });

  it('also recognises serverless hosting without the VERCEL variable', async () => {
    vi.stubEnv('VERCEL', '');
    vi.stubEnv('LAMBDA_TASK_ROOT', '/var/task');
    const res = await activate();
    expect(res.status).toBe(200);
    expect((await status(res.cookies.get('logos_license_session')!.value)).activated).toBe(true);
  });

  it('on a clinic computer, a failed save is a JSON error and cookies are not trusted alone', async () => {
    const cookie = (await activate()).cookies.get('logos_license_session')!.value;
    vi.stubEnv('VERCEL', '');
    vi.stubEnv('LAMBDA_TASK_ROOT', '');
    const res = await activate();
    expect(res.status).toBe(500);
    expect((await res.json()).error).toMatch(/تعذر تفعيل الترخيص على الخادم/);
    expect((await status(cookie)).activated).toBe(false);
  });
});
