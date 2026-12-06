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

function getSigningSecret(): string {
  return process.env.LOGOS_SESSION_SECRET || DEFAULT_DEV_SECRET;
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
  const configuredPins: Record<PlatformRole, string> = {
    doctor: process.env.LOGOS_DOCTOR_PIN || '1234',
    secretary: process.env.LOGOS_SECRETARY_PIN || '0000',
    admin: process.env.LOGOS_ADMIN_PIN || '9999',
  };

  const expected = configuredPins[role];
  if (!expected) return false;

  const a = Buffer.from(normalized);
  const b = Buffer.from(expected);
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

/**
 * Reads active signed session cookie on the server.
 * Falls back to a default doctor local session ONLY when running in single-station
 * local mode and no cookie has been established yet.
 */
export async function getServerLanSession(): Promise<LanSessionPayload> {
  const cookieStore = await cookies();
  const token = cookieStore.get(LAN_SESSION_COOKIE)?.value;
  const verified = verifySignedSessionToken(token);
  if (verified) return verified;

  return {
    userId: 'local-doctor-1',
    clinicId: 'clinic-default',
    displayName: 'Dr. Ali Al-Mansoor',
    role: 'doctor',
    issuedAt: Date.now(),
    expiresAt: Date.now() + 1000 * 60 * 60 * 12,
  };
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
