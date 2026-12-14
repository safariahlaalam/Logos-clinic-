import crypto from 'crypto';
import fs from 'fs/promises';
import path from 'path';
import { NextRequest, NextResponse } from 'next/server';
import { getServerLanSession } from '@/lib/lan-auth';
import { hasClinicPermission } from '@/lib/rbac';
import {
  findManagedLicenseByKey,
  getHostedActivation,
  isManagedLicenseUsable,
  setHostedActivation,
} from '@/lib/super-admin-store';
import { isHostedReadOnly } from '@/lib/persistence/hosting';
import { clinicHome } from '@/lib/persistence/home';
import { SubscriptionPlanId, calculateSubscriptionPrice } from '@/types/logos';
import { withStores } from '@/lib/persistence/with-stores';
import { superAdminStore as __adminStore } from '@/lib/super-admin-store';
import { subscriptionStateStore as __subStore } from '@/lib/subscription/usage-store';
import { resolveSubscription } from '@/lib/subscription/entitlements';

/** An active free trial unlocks the app the same way an activated license does. */
function activeTrialResponse() {
  const sub = resolveSubscription();
  if (sub.status !== 'trial') return null;
  return NextResponse.json({
    ok: true,
    activated: true,
    status: 'trial',
    license: { tier: 'trial', clinicName: '', maskedKey: '', activatedAt: sub.trialStartedAt, expiresAt: sub.expiresAt, trialDaysLeft: sub.trialDaysLeft },
  });
}

export const runtime = 'nodejs';

type LicenseTier = 'trial' | SubscriptionPlanId;

interface StoredLicenseRecord {
  keyHash: string;
  maskedKey: string;
  tier: LicenseTier;
  clinicName: string;
  deviceId: string;
  activatedAt: string;
  expiresAt: string;
}

const LICENSE_COOKIE_NAME = 'logos_license_session';
const LICENSE_STORE_PATH = path.join(clinicHome(), 'data', 'license-state.json');

let devEphemeralSecret: string | null = null;

function getSigningSecret(): string | null {
  const configured =
    process.env.LOGOS_LICENSE_SECRET || process.env.LOGOS_SESSION_SECRET;
  if (configured && configured.trim().length >= 16) {
    return configured.trim();
  }
  if (process.env.NODE_ENV === 'production') {
    return null;
  }
  if (!devEphemeralSecret) {
    devEphemeralSecret = crypto.randomBytes(32).toString('hex');
  }
  return devEphemeralSecret;
}

function signToken(payload: string, secret: string): string {
  const sig = crypto
    .createHmac('sha256', secret)
    .update(payload)
    .digest('base64url');
  return `${payload}.${sig}`;
}

function verifyToken(token: string, secret: string): string | null {
  const dotIdx = token.lastIndexOf('.');
  if (dotIdx <= 0) return null;
  const payload = token.slice(0, dotIdx);
  const providedSig = token.slice(dotIdx + 1);
  const expectedSig = crypto
    .createHmac('sha256', secret)
    .update(payload)
    .digest('base64url');

  const a = Buffer.from(providedSig);
  const b = Buffer.from(expectedSig);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
    return null;
  }
  return payload;
}

function hashLicenseKey(key: string): string {
  return crypto.createHash('sha256').update(key.trim().toUpperCase()).digest('hex');
}

function maskLicenseKey(key: string): string {
  const clean = key.trim().toUpperCase();
  if (clean.length <= 8) return '****';
  return `${clean.slice(0, 5)}••••${clean.slice(-4)}`;
}

async function readStoredLicense(): Promise<StoredLicenseRecord | null> {
  try {
    const raw = await fs.readFile(LICENSE_STORE_PATH, 'utf8');
    return JSON.parse(raw) as StoredLicenseRecord;
  } catch {
    return null;
  }
}

async function writeStoredLicense(record: StoredLicenseRecord): Promise<void> {
  try {
    await fs.mkdir(path.dirname(LICENSE_STORE_PATH), { recursive: true });
    await fs.writeFile(LICENSE_STORE_PATH, JSON.stringify(record, null, 2), 'utf8');
  } catch (err) {
    if (!isHostedReadOnly()) throw err;
  }
  // Hosted copy: keep the activation in the owner store so every browser and the
  // plan checks (AI features, quotas) see it.
  if (isHostedReadOnly()) setHostedActivation(record);
}

/**
 * Hosted copy only: the activation held in this browser's signed cookie.
 * A licence the owner has since suspended or revoked is not honoured.
 */
function readCookieLicense(request: NextRequest, secret: string): StoredLicenseRecord | null {
  if (!isHostedReadOnly()) return null;
  const token = request.cookies.get(LICENSE_COOKIE_NAME)?.value;
  const payload = token ? verifyToken(token, secret) : null;
  if (!payload) return null;
  try {
    const record = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8')) as StoredLicenseRecord;
    if (!record.keyHash || !record.tier || !record.expiresAt) return null;
    return isManagedLicenseUsable(record.keyHash) ? record : null;
  } catch {
    return null;
  }
}

async function clearStoredLicense(): Promise<void> {
  if (isHostedReadOnly()) setHostedActivation(null);
  try {
    await fs.unlink(LICENSE_STORE_PATH);
  } catch {
    // Ignore if already absent
  }
}

interface ParsedLicenseValidation {
  valid: boolean;
  tier: LicenseTier;
  expiresAt: string;
  reason?: string;
}

/**
 * Validates a license key against either:
 * 1) Explicit env allowlist: LOGOS_VALID_LICENSE_KEYS (comma-separated) or LOGOS_MASTER_LICENSE_KEY
 * 2) Cryptographically signed key format: LOGOS-<TIER>-<YYYYMMDD>-<12_HEX_HMAC>
 */
function validateLicenseKey(rawKey: string, secret: string): ParsedLicenseValidation {
  const key = rawKey.trim().toUpperCase();
  if (!key || key.length < 10) {
    return { valid: false, tier: 'trial', expiresAt: '', reason: 'Invalid license key format.' };
  }

  // 1. Check server-configured allowlist
  const allowListRaw = [
    process.env.LOGOS_VALID_LICENSE_KEYS || '',
    process.env.LOGOS_MASTER_LICENSE_KEY || '',
  ]
    .join(',')
    .split(',')
    .map((k) => k.trim().toUpperCase())
    .filter(Boolean);

  for (const allowed of allowListRaw) {
    const a = Buffer.from(key);
    const b = Buffer.from(allowed);
    if (a.length === b.length && crypto.timingSafeEqual(a, b)) {
      const oneYearFromNow = new Date(Date.now() + 365 * 86_400_000).toISOString();
      return { valid: true, tier: 'enterprise', expiresAt: oneYearFromNow };
    }
  }

  // 2. Keys issued from the owner panel (super-admin registry)
  const managed = findManagedLicenseByKey(key);
  if (managed) {
    if (managed.status !== 'active') {
      return {
        valid: false,
        tier: managed.tier,
        expiresAt: managed.expiresAt,
        reason: `License is ${managed.status}.`,
      };
    }
    return { valid: true, tier: managed.tier, expiresAt: managed.expiresAt };
  }

  // 3. Check signed key format: LOGOS-<TIER>-<YYYYMMDD>-<HMAC12>
  const match = key.match(/^LOGOS-(TRIAL|STARTER|PRO_AI|PRO|ENTERPRISE)-(\d{8})-([A-F0-9]{12})$/);
  if (!match) {
    return {
      valid: false,
      tier: 'trial',
      expiresAt: '',
      reason: 'License key was not recognized by the server.',
    };
  }

  const tier = match[1].toLowerCase() as LicenseTier;
  const expiryDigits = match[2];
  const providedHmac = match[3];
  const signingInput = `LOGOS-${match[1]}-${expiryDigits}`;
  const expectedHmac = crypto
    .createHmac('sha256', secret)
    .update(signingInput)
    .digest('hex')
    .slice(0, 12)
    .toUpperCase();

  const a = Buffer.from(providedHmac);
  const b = Buffer.from(expectedHmac);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
    return {
      valid: false,
      tier: 'trial',
      expiresAt: '',
      reason: 'License key signature verification failed.',
    };
  }

  const expiryIso = `${expiryDigits.slice(0, 4)}-${expiryDigits.slice(4, 6)}-${expiryDigits.slice(6, 8)}T23:59:59.000Z`;
  if (Number.isNaN(Date.parse(expiryIso)) || Date.parse(expiryIso) < Date.now()) {
    return {
      valid: false,
      tier,
      expiresAt: expiryIso,
      reason: 'License key has expired.',
    };
  }

  return { valid: true, tier, expiresAt: expiryIso };
}

function buildCookieValue(record: StoredLicenseRecord, secret: string): string {
  const payload = Buffer.from(
    JSON.stringify({
      keyHash: record.keyHash,
      tier: record.tier,
      expiresAt: record.expiresAt,
      deviceId: record.deviceId,
      maskedKey: record.maskedKey,
      clinicName: record.clinicName.slice(0, 120),
      activatedAt: record.activatedAt,
    }),
    'utf8',
  ).toString('base64url');
  return signToken(payload, secret);
}

async function handleGET(request: NextRequest) {
  const secret = getSigningSecret();
  if (!secret) {
    return NextResponse.json(
      { ok: false, activated: false, error: 'Server license signing secret is not configured.' },
      { status: 503 },
    );
  }

  const hosted = isHostedReadOnly() ? (getHostedActivation() as StoredLicenseRecord | null) : null;
  const stored = (await readStoredLicense()) ?? hosted ?? readCookieLicense(request, secret);
  if (!stored) {
    const trial = activeTrialResponse();
    if (trial) return trial;
    const sub = resolveSubscription();
    return NextResponse.json({
      ok: true,
      activated: false,
      status: sub.status === 'trial_expired' ? 'trial_expired' : 'unactivated',
      trialAvailable: sub.status === 'none',
      trialDays: sub.pricing.trialDays,
      license: null,
    });
  }

  const isExpired = Date.parse(stored.expiresAt) < Date.now();
  if (isExpired) {
    const trial = activeTrialResponse();
    if (trial) return trial;
    return NextResponse.json({
      ok: true,
      activated: false,
      status: 'expired',
      license: {
        tier: stored.tier,
        clinicName: stored.clinicName,
        maskedKey: stored.maskedKey,
        activatedAt: stored.activatedAt,
        expiresAt: stored.expiresAt,
      },
    });
  }

  // Refresh httpOnly cookie if server-side license is valid and cookie is absent/stale
  const cookieToken = request.cookies.get(LICENSE_COOKIE_NAME)?.value;
  const cookieValid = cookieToken ? verifyToken(cookieToken, secret) !== null : false;

  const response = NextResponse.json({
    ok: true,
    activated: true,
    status: 'active',
    license: {
      tier: stored.tier,
      clinicName: stored.clinicName,
      maskedKey: stored.maskedKey,
      activatedAt: stored.activatedAt,
      expiresAt: stored.expiresAt,
    },
  });

  if (!cookieValid) {
    response.cookies.set(LICENSE_COOKIE_NAME, buildCookieValue(stored, secret), {
      httpOnly: true,
      sameSite: 'lax',
      secure: process.env.NODE_ENV === 'production',
      path: '/',
      expires: new Date(stored.expiresAt),
    });
  }

  return response;
}

async function handlePOST(request: NextRequest) {
  const secret = getSigningSecret();
  if (!secret) {
    return NextResponse.json(
      { ok: false, activated: false, error: 'Server license signing secret is not configured.' },
      { status: 503 },
    );
  }

  let body: Record<string, unknown>;
  try {
    body = (await request.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json(
      { ok: false, activated: false, error: 'Invalid JSON request body.' },
      { status: 400 },
    );
  }

  if (body.action === 'request_payment') {
    return handlePaymentRequest(body);
  }

  const rawKey = String(body.licenseKey ?? body.key ?? body.code ?? '').trim();
  const managed = rawKey ? findManagedLicenseByKey(rawKey) : null;
  const clinicName =
    String(body.clinicName ?? managed?.clinicName ?? 'LOGOS Clinic').trim() || 'LOGOS Clinic';
  const bodyDevice = (body.device ?? {}) as Record<string, unknown>;
  const deviceId =
    String(body.deviceId ?? bodyDevice.deviceId ?? 'clinic-server').trim() || 'clinic-server';

  if (!rawKey) {
    return NextResponse.json(
      { ok: false, valid: false, activated: false, error: 'License key is required.' },
      { status: 400 },
    );
  }

  const check = validateLicenseKey(rawKey, secret);
  if (!check.valid) {
    return NextResponse.json(
      { ok: false, valid: false, activated: false, error: check.reason || 'Invalid license key.' },
      { status: 403 },
    );
  }

  const record: StoredLicenseRecord = {
    keyHash: hashLicenseKey(rawKey),
    maskedKey: maskLicenseKey(rawKey),
    tier: check.tier,
    clinicName,
    deviceId,
    activatedAt: new Date().toISOString(),
    expiresAt: check.expiresAt,
  };

  await writeStoredLicense(record);

  const response = NextResponse.json({
    ok: true,
    valid: true,
    activated: true,
    status: 'active',
    license: {
      tier: record.tier,
      clinicName: record.clinicName,
      doctorName: managed?.doctorName,
      maskedKey: record.maskedKey,
      activatedAt: record.activatedAt,
      expiresAt: record.expiresAt,
    },
  });

  response.cookies.set(LICENSE_COOKIE_NAME, buildCookieValue(record, secret), {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    path: '/',
    expires: new Date(record.expiresAt),
  });

  return response;
}

/**
 * Records a subscription/payment request. No money is moved here: the clinic pays
 * through its own channel and the developer issues a key from the owner panel.
 */
function handlePaymentRequest(body: Record<string, unknown>) {
  const clinicName = String(body.clinicName ?? '').trim().slice(0, 200);
  const doctorName = String(body.doctorName ?? '').trim().slice(0, 200);
  const phone = String(body.phone ?? '').trim().slice(0, 40);
  const allowedTiers: SubscriptionPlanId[] = ['starter', 'pro', 'pro_ai', 'enterprise'];
  const tier = allowedTiers.includes(body.tier as SubscriptionPlanId)
    ? (body.tier as SubscriptionPlanId)
    : 'pro_ai';
  const doctorsCount = Math.min(100, Math.max(1, Math.round(Number(body.doctorsCount) || 1)));
  const billingCycle = body.billingCycle === 'monthly' ? 'monthly' : 'yearly';

  if (!clinicName || !doctorName || !phone) {
    return NextResponse.json(
      { ok: false, error: 'بيانات العيادة والطبيب ورقم الهاتف مطلوبة لإصدار الطلب.' },
      { status: 400 },
    );
  }

  const pricing = calculateSubscriptionPrice(tier, doctorsCount);
  const amountIqd = billingCycle === 'yearly' ? pricing.yearlyIqd : pricing.monthlyIqd;

  return NextResponse.json({
    ok: true,
    request: {
      id: `REQ-${Date.now().toString(36).toUpperCase()}-${crypto.randomBytes(2).toString('hex').toUpperCase()}`,
      clinicName,
      doctorName,
      phone,
      tier,
      doctorsCount,
      billingCycle,
      amountIqd,
      createdAt: new Date().toISOString(),
    },
    developerQiCard: {
      supportWhatsApp: process.env.DEVELOPER_WHATSAPP || '',
    },
  });
}

async function handleDELETE() {
  // Deactivation locks the whole clinic out, so only clinic administrators may do it.
  const session = await getServerLanSession();
  if (!hasClinicPermission(session.role, 'manage_users_permissions')) {
    return NextResponse.json(
      { ok: false, error: 'Only clinic administrators can deactivate the license.' },
      { status: 403 },
    );
  }

  await clearStoredLicense();
  const response = NextResponse.json({
    ok: true,
    activated: false,
    status: 'unactivated',
  });
  response.cookies.set(LICENSE_COOKIE_NAME, '', {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    path: '/',
    maxAge: 0,
  });
  return response;
}

// Load stores before each request and save them before responding (Vercel-safe).
export async function GET(request: NextRequest) {
  return withStores([__adminStore, __subStore], () => handleGET(request));
}
export async function POST(request: NextRequest) {
  try {
    return await withStores([__adminStore, __subStore], () => handlePOST(request));
  } catch (err) {
    // Always answer in JSON so the activation screen can show the real reason.
    console.error('[LOGOS] Licence activation failed:', err);
    const reason = err instanceof Error ? err.message : 'Unknown error';
    return NextResponse.json(
      { ok: false, activated: false, error: `تعذر تفعيل الترخيص على الخادم: ${reason}` },
      { status: 500 },
    );
  }
}
export async function DELETE() {
  return withStores([__adminStore, __subStore], () => handleDELETE());
}
