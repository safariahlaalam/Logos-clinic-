// Starts "Connect Google Calendar": sends the doctor to Google's own sign-in
// and consent page. LOGOS never asks for the Google password.

import crypto from 'node:crypto';
import { NextRequest, NextResponse } from 'next/server';
import { getServerLanSession, isAnonymousSession } from '@/lib/lan-auth';
import { lanSyncStore } from '@/lib/lan-sync-store';
import { hasClinicPermission } from '@/lib/rbac';
import { authorizationUrl, googleConfig } from '@/lib/calendar/google';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const STATE_COOKIE = 'logos_gcal_state';

export async function GET(req: NextRequest) {
  const back = (result: string) => NextResponse.redirect(new URL(`/?calendar=${result}`, req.nextUrl.origin));
  const session = await getServerLanSession();
  if (!session || isAnonymousSession(session)) return back('signin_required');
  const snap = await lanSyncStore.refresh();
  if (!hasClinicPermission(session.role, 'manage_personal_calendar', snap.accessPolicy)) return back('forbidden');
  const cfg = googleConfig(req.nextUrl.origin);
  if (!cfg) return back('google_not_configured');

  const state = crypto.randomBytes(24).toString('hex');
  const res = NextResponse.redirect(authorizationUrl(cfg, state));
  // Ties Google's answer to this browser and this doctor (checked in the callback).
  res.cookies.set(STATE_COOKIE, `${state}.${session.userId}`, {
    httpOnly: true,
    sameSite: 'lax',
    secure: req.nextUrl.protocol === 'https:',
    path: '/api/calendar/google',
    maxAge: 600,
  });
  return res;
}
