import crypto from 'crypto';
import { cookies } from 'next/headers';
import { PlatformRole } from '@/types/clinic-platform';

export const LAN_SESSION_COOKIE = 'logos_clinic_session';

export interface LanSessionPayload {
  userId: string;
  clinicId: string;
  displayName: string;
  role: PlatformRole;
  issuedAt: number;
  expiresAt: number;
}

const DEFAULT_DEV_SECRET = 'logos-clinic-local-lan-secret-change-in-prod';
const IS_PRODUCTION = process.env.NODE_ENV === 'production';

function getSigningSecret(): string {
  const configured = process.env.LOGOS_SESSION_SECRET?.trim();
  if (configured && configured.length >= 16) return configured;
  if (IS_PRODUCTION) {
    // Never sign production sessions with a publicly known secret.
    throw new Error('LOGOS_SESSION_SECRET must be set (16+ chars) in production.');
  }
  return DEFAULT_DEV_SECRET;
}

/**
 * Single-station mode lets an unauthenticated request act as the local doctor.
 * Enabled by default only in development; production requires explicit opt-in.
 */
function isSingleStationMode(): boolean {
  const flag = process.env.LOGOS_SINGLE_STATION_MODE?.trim().toLowerCase();
  if (flag === 'true') return true;
  if (flag === 'false') return false;
  return !IS_PRODUCTION;
}

function base64UrlEncode(input: string): string {
  return Buffer.from(input, 'utf8').toString('base64url');
}

function base64UrlDecode(input: string): string {
  return Buffer.from(input, 'base64url').toString('utf8');
}

function signData(data: string): string {
  return crypto
    .createHmac('sha256', getSigningSecret())
    .update(data)
    .digest('base64url');
}

export function createSignedSessionToken(payload: LanSessionPayload): string {
  const encodedPayload = base64UrlEncode(JSON.stringify(payload));
  const signature = signData(encodedPayload);
  return `${encodedPayload}.${signature}`;
}

export function verifySignedSessionToken(token?: string | null): LanSessionPayload | null {
  if (!token || !token.includes('.')) return null;
  const [encodedPayload, receivedSignature] = token.split('.');
  if (!encodedPayload || !receivedSignature) return null;

  const expectedSignature = signData(encodedPayload);
  const receivedBuf = Buffer.from(receivedSignature);
  const expectedBuf = Buffer.from(expectedSignature);

  if (
    receivedBuf.length !== expectedBuf.length ||
    !crypto.timingSafeEqual(receivedBuf, expectedBuf)
  ) {
    return null;
  }

  try {
    const parsed = JSON.parse(base64UrlDecode(encodedPayload)) as LanSessionPayload;
    if (!parsed.role || !parsed.clinicId || Date.now() > parsed.expiresAt) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export function verifyRolePin(role: PlatformRole, pin: string): boolean {
  const normalized = pin.trim();
  // Development-only fallback PINs; production requires configured PINs.
  const devPins: Record<PlatformRole, string> = { doctor: '1234', secretary: '0000', admin: '9999' };
  const configuredPins: Record<PlatformRole, string | undefined> = {
    doctor: process.env.LOGOS_DOCTOR_PIN,
    secretary: process.env.LOGOS_SECRETARY_PIN,
    admin: process.env.LOGOS_ADMIN_PIN,
  };

  const expected = configuredPins[role]?.trim() || (IS_PRODUCTION ? '' : devPins[role]);
  if (!expected || !normalized) return false;

  const a = Buffer.from(normalized);
  const b = Buffer.from(expected);
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

const ANONYMOUS_USER_ID = 'anonymous';

/** True when the request carried no valid staff session (outside single-station mode). */
export function isAnonymousSession(session: Pick<LanSessionPayload, 'userId'> | null | undefined): boolean {
  return !session || session.userId === ANONYMOUS_USER_ID;
}

/**
 * Reads active signed session cookie on the server.
 * Falls back to a default doctor local session ONLY when running in single-station
 * local mode and no cookie has been established yet. Otherwise an unauthenticated
 * caller receives the least-privileged role (secretary), which cannot read
 * clinical records, prescribe, or view finances.
 */
export async function getServerLanSession(): Promise<LanSessionPayload> {
  const cookieStore = await cookies();
  const token = cookieStore.get(LAN_SESSION_COOKIE)?.value;
  const verified = verifySignedSessionToken(token);
  if (verified) return verified;
  return signedOutSession();
}

/** The session of a browser with no staff signed in. */
export function signedOutSession(): LanSessionPayload {
  if (!isSingleStationMode()) {
    return {
      userId: ANONYMOUS_USER_ID,
      clinicId: 'clinic-default',
      displayName: 'Unauthenticated',
      role: 'secretary',
      issuedAt: Date.now(),
      expiresAt: Date.now(),
    };
  }

  return {
    userId: 'local-doctor-1',
    clinicId: 'clinic-default',
    displayName: 'Local Doctor',
    role: 'doctor',
    issuedAt: Date.now(),
    expiresAt: Date.now() + 1000 * 60 * 60 * 12,
  };
}

/** Signs the staff member out on this browser (the next request is unauthenticated, or the local doctor in single-station mode). */
export async function clearServerLanSessionCookie(): Promise<void> {
  const cookieStore = await cookies();
  cookieStore.delete(LAN_SESSION_COOKIE);
}

export async function setServerLanSessionCookie(
  payload: Omit<LanSessionPayload, 'issuedAt' | 'expiresAt'>
): Promise<LanSessionPayload> {
  const now = Date.now();
  const fullPayload: LanSessionPayload = {
    ...payload,
    issuedAt: now,
    expiresAt: now + 1000 * 60 * 60 * 12,
  };

  const token = createSignedSessionToken(fullPayload);
  const cookieStore = await cookies();
  cookieStore.set(LAN_SESSION_COOKIE, token, {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    path: '/',
    maxAge: 60 * 60 * 12,
  });

  return fullPayload;
}
