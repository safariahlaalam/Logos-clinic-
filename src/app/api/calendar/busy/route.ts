// When doctors are unavailable, for booking: start, end and whose time it is.
// Never the title, notes or place of a personal event.

import { NextRequest, NextResponse } from 'next/server';
import { getServerLanSession, isAnonymousSession } from '@/lib/lan-auth';
import { lanSyncStore } from '@/lib/lan-sync-store';
import { hasClinicPermission } from '@/lib/rbac';
import { withStores } from '@/lib/persistence/with-stores';
import { clinicBusyBlocks, personalCalendarsDoc } from '@/lib/calendar/personal-store';
import { dayNumber } from '@/lib/scheduling/schedule';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

async function handleGET(req: NextRequest) {
  const session = await getServerLanSession();
  if (!session || isAnonymousSession(session)) return NextResponse.json({ ok: false, error: 'Sign in first.' }, { status: 401 });
  const snap = await lanSyncStore.refresh();
  if (!hasClinicPermission(session.role, 'manage_appointments', snap.accessPolicy)) {
    return NextResponse.json({ ok: false, code: 'FORBIDDEN', error: 'Appointments permission required.' }, { status: 403 });
  }
  const from = req.nextUrl.searchParams.get('from') ?? '';
  const to = req.nextUrl.searchParams.get('to') ?? '';
  const a = dayNumber(from);
  const b = dayNumber(to);
  if (a === null || b === null || b < a || b - a > 62) {
    return NextResponse.json({ ok: false, error: 'from and to must be dates at most 62 days apart.' }, { status: 400 });
  }
  const all = await personalCalendarsDoc.refresh();
  return NextResponse.json({ ok: true, busy: clinicBusyBlocks(all, from, to) });
}

export async function GET(req: NextRequest) {
  return withStores([], () => handleGET(req));
}
