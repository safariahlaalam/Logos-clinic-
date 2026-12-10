import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';

const originalCwd = process.cwd();
const hashOf = (key: string) => crypto.createHash('sha256').update(key.trim().toUpperCase()).digest('hex');

describe('plan checks on the hosted copy', () => {
  let tmp: string;
  let admin: typeof import('@/lib/super-admin-store');
  let ent: typeof import('@/lib/subscription/entitlements');

  beforeAll(async () => {
    tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'logos-hosted-ent-'));
    process.chdir(tmp);
    delete process.env.SUPABASE_URL;
    delete process.env.LOGOS_STORAGE;
    admin = await import('@/lib/super-admin-store');
    const usage = await import('@/lib/subscription/usage-store');
    ent = await import('@/lib/subscription/entitlements');
    await admin.superAdminStore.refresh();
    await usage.subscriptionStateStore.refresh();
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    admin.setHostedActivation(null);
  });

  afterAll(() => {
    process.chdir(originalCwd);
    fs.rmSync(tmp, { recursive: true, force: true });
  });

  const activation = (keyHash: string) => ({
    keyHash,
    maskedKey: 'LOGOS••••0001',
    tier: 'pro_ai',
    clinicName: 'Clinic',
    deviceId: 'dev',
    activatedAt: new Date().toISOString(),
    expiresAt: new Date(Date.now() + 30 * 86_400_000).toISOString(),
  });

  it('unlocks the activated plan on the hosted copy', () => {
    vi.stubEnv('LAMBDA_TASK_ROOT', '/var/task');
    expect(ent.resolveSubscription().planId).toBeNull();
    admin.setHostedActivation(activation(hashOf('ALLOWLIST-KEY-0001')));
    const sub = ent.resolveSubscription();
    expect(sub.status).toBe('active');
    expect(sub.planId).toBe('pro_ai');
  });

  it('ignores the hosted record on a clinic computer', () => {
    vi.stubEnv('VERCEL', '');
    vi.stubEnv('LAMBDA_TASK_ROOT', '');
    admin.setHostedActivation(activation(hashOf('ALLOWLIST-KEY-0001')));
    expect(ent.resolveSubscription().planId).toBeNull();
  });

  it('stops the plan when the owner suspends the licence', () => {
    vi.stubEnv('LAMBDA_TASK_ROOT', '/var/task');
    const lic = admin.issueNewManagedLicense({ clinicName: 'C', doctorName: 'D', doctorPhone: '', tier: 'pro_ai', durationDays: 30 });
    admin.setHostedActivation(activation(hashOf(lic.licenseKey)));
    expect(ent.resolveSubscription().planId).toBe('pro_ai');
    admin.performLicenseAdminAction({ licenseKey: lic.licenseKey, command: 'suspend' });
    expect(ent.resolveSubscription().planId).toBeNull();
  });

  it('keeps each clinic id separate', () => {
    vi.stubEnv('LAMBDA_TASK_ROOT', '/var/task');
    vi.stubEnv('LOGOS_CLINIC_ID', 'clinic-a');
    admin.setHostedActivation(activation(hashOf('ALLOWLIST-KEY-0001')));
    vi.stubEnv('LOGOS_CLINIC_ID', 'clinic-b');
    expect(admin.getHostedActivation()).toBeNull();
    vi.stubEnv('LOGOS_CLINIC_ID', 'clinic-a');
    expect(admin.getHostedActivation()?.tier).toBe('pro_ai');
    admin.setHostedActivation(null);
  });
});
