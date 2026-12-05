import crypto from 'node:crypto';
import { NextRequest } from 'next/server';
import { ClinicUserRole } from '@/lib/lan-sync-store';

export const LAN_SESSION_COOKIE = 'logos_lan_session';
const SESSION_TTL_MS = 12 * 60 * 60 * 1000; // 12 hours

function getSigningSecret(): string {
  return (
    process.env.LAN_SESSION_SECRET ||
    process.env.LICENSE_SECRET ||
    'logos-clinic-local-lan-secret-change-in-env'
  );
}

export function createLanSessionToken(role: ClinicUserRole): string {
  const payload = Buffer.from(
    JSON.stringify({ role, exp: Date.now() + SESSION_TTL_MS }),
    'utf8'
  ).toString('base64url');

  const sig = crypto
    .createHmac('sha256', getSigningSecret())
    .update(payload)
    .digest('base64url');

  return `${payload}.${sig}`;
}

export function verifyLanSessionToken(token?: string | null): ClinicUserRole | null {
  if (!token) return null;
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [payload, sig] = parts;

  const expectedSig = crypto
    .createHmac('sha256', getSigningSecret())
    .update(payload)
    .digest('base64url');

  const sigBuf = Buffer.from(sig);
  const expBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
    return null;
  }

  try {
    const parsed = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8')) as {
      role?: ClinicUserRole;
      exp?: number;
    };

    if (!parsed.exp || parsed.exp < Date.now()) return null;
    if (parsed.role === 'doctor' || parsed.role === 'secretary') {
      return parsed.role;
    }
    return null;
  } catch {
    return null;
  }
}

export function getAuthenticatedRole(req: NextRequest): ClinicUserRole {
  const cookieToken = req.cookies.get(LAN_SESSION_COOKIE)?.value;
  return verifyLanSessionToken(cookieToken) ?? 'secretary';
}
