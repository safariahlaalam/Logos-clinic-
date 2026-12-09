// Google sends the doctor back here after consent. The code is exchanged for
// tokens on the server; only the encrypted refresh token is kept.

import crypto from 'node:crypto';
import { NextRequest, NextResponse } from 'next/server';
import { getServerLanSession, isAnonymousSession } from '@/lib/lan-auth';
import { lanSyncStore } from '@/lib/lan-sync-store';
import { hasClinicPermission } from '@/lib/rbac';
import { withStores } from '@/lib/persistence/with-stores';
import { encryptApiKey } from '@/lib/ai-provider-router';
import { exchangeCode, googleConfig, listCalendars, revokeToken } from '@/lib/calendar/google';
import { emptyCalendar, personalCalendarsDoc } from '@/lib/calendar/personal-store';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const STATE_COOKIE = 'logos_gcal_state';

async function handle(req: NextRequest) {
  const back = (result: string) => {
    const res = NextResponse.redirect(new URL(`/?calendar=${result}`, req.nextUrl.origin));
    res.cookies.set(STATE_COOKIE, '', { path: '/api/calendar/google', maxAge: 0 });
    return res;
  };
  const session = await getServerLanSession();
  if (!session || isAnonymousSession(session)) return back('signin_required');
  const snap = await lanSyncStore.refresh();
  if (!hasClinicPermission(session.role, 'manage_personal_calendar', snap.accessPolicy)) return back('forbidden');

  const q = req.nextUrl.searchParams;
  if (q.get('error')) return back('google_declined');
  const [state, stateUser] = (req.cookies.get(STATE_COOKIE)?.value ?? '').split('.');
  const given = q.get('state') ?? '';
  const sameState =
    Boolean(state) && given.length === state.length && crypto.timingSafeEqual(Buffer.from(given), Buffer.from(state));
  if (!sameState || stateUser !== session.userId) return back('google_state_mismatch');
  const cfg = googleConfig(req.nextUrl.origin);
  if (!cfg) return back('google_not_configured');
  const code = q.get('code');
  if (!code) return back('google_failed');

  try {
    const tokens = await exchangeCode(cfg, code);
    if (!tokens.refreshToken) {
      // Google gives a refresh token only with fresh consent; without it sync cannot run later.
      await revokeToken(tokens.accessToken);
      return back('google_no_offline_access');
    }
    const calendars = await listCalendars(tokens.accessToken);
    const primary = calendars.find((c) => c.primary);
    const now = new Date().toISOString();
    await personalCalendarsDoc.mutate((all) => {
      const mine = all[session.userId] ?? emptyCalendar(session.userId, session.displayName);
      return {
        next: {
          ...all,
          [session.userId]: {
            ...mine,
            ownerName: session.displayName,
            google: {
              connectedAt: now,
              // The primary calendar's id is the account address; shown only to its owner.
              email: primary?.id,
              refreshTokenEnc: encryptApiKey(tokens.refreshToken!),
              calendars,
              selectedCalendarIds: primary ? [primary.id] : [],
              exportAppointments: false,
              privacy: 'busy',
              exported: mine.google?.exported ?? {},
            },
            updatedAt: now,
          },
        },
        result: null,
      };
    });
    return back('google_connected');
  } catch {
    return back('google_failed');
  }
}

export async function GET(req: NextRequest) {
  return withStores([], () => handle(req));
}
