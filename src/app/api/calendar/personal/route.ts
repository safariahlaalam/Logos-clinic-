// A doctor's own calendar: events, reminders, meetings, notes and the Google
// link preferences. Only the signed-in owner reads or changes it; reception has
// no access at all.

import { NextRequest, NextResponse } from 'next/server';
import { getServerLanSession, isAnonymousSession } from '@/lib/lan-auth';
import { lanSyncStore } from '@/lib/lan-sync-store';
import { hasClinicPermission } from '@/lib/rbac';
import { withStores } from '@/lib/persistence/with-stores';
import { CalendarError, isCalendarError, MAX_EVENTS, normalizeEventInput, type ExternalPrivacy } from '@/lib/calendar/calendar';
import { emptyCalendar, googleView, personalCalendarsDoc } from '@/lib/calendar/personal-store';
import { googleConfig } from '@/lib/calendar/google';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

async function owner() {
  const session = await getServerLanSession();
  if (!session || isAnonymousSession(session)) {
    return { error: NextResponse.json({ ok: false, error: 'Sign in first.' }, { status: 401 }) };
  }
  const snap = await lanSyncStore.refresh();
  if (!hasClinicPermission(session.role, 'manage_personal_calendar', snap.accessPolicy)) {
    return { error: NextResponse.json({ ok: false, code: 'FORBIDDEN', error: 'The personal calendar is for doctors only.' }, { status: 403 }) };
  }
  return { session };
}

async function handleGET() {
  const o = await owner();
  if (o.error) return o.error;
  const all = await personalCalendarsDoc.refresh();
  const mine = all[o.session.userId] ?? emptyCalendar(o.session.userId, o.session.displayName);
  return NextResponse.json({
    ok: true,
    events: mine.events,
    google: googleView(mine.google),
    googleConfigured: Boolean(googleConfig()),
  });
}

async function handlePOST(req: NextRequest) {
  const o = await owner();
  if (o.error) return o.error;
  const { userId, displayName } = o.session;
  const body = ((await req.json().catch(() => null)) ?? {}) as Record<string, unknown>;
  const now = new Date().toISOString();
  try {
    const { result } = await personalCalendarsDoc.mutate((all) => {
      const mine = { ...(all[userId] ?? emptyCalendar(userId, displayName)), ownerName: displayName };
      let events = mine.events;
      let google = mine.google;
      if (body.action === 'upsert_event') {
        const id = typeof body.id === 'string' && body.id ? body.id : `pev-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
        const prev = events.find((e) => e.id === id);
        if (body.id && !prev) throw new CalendarError('NOT_FOUND', 'Event not found.');
        const next = normalizeEventInput(body.event, now, id);
        // An event imported from Google keeps its link; LOGOS changes only how it is used here.
        const merged = prev?.source === 'google' ? { ...next, source: 'google' as const, googleId: prev.googleId, googleCalendarId: prev.googleCalendarId } : next;
        if (!prev && events.length >= MAX_EVENTS) throw new CalendarError('INVALID', 'The calendar is full.');
        events = prev ? events.map((e) => (e.id === id ? merged : e)) : [...events, merged];
      } else if (body.action === 'delete_event') {
        if (!events.some((e) => e.id === body.id)) throw new CalendarError('NOT_FOUND', 'Event not found.');
        events = events.filter((e) => e.id !== body.id);
      } else if (body.action === 'set_google_preferences') {
        if (!google) throw new CalendarError('INVALID', 'Google Calendar is not connected.');
        const ids = new Set(google.calendars.map((c) => c.id));
        const selected = Array.isArray(body.selectedCalendarIds) ? body.selectedCalendarIds.filter((x): x is string => typeof x === 'string' && ids.has(x)) : google.selectedCalendarIds;
        const privacy: ExternalPrivacy = body.privacy === 'details' ? 'details' : body.privacy === 'busy' ? 'busy' : google.privacy;
        google = {
          ...google,
          selectedCalendarIds: selected,
          exportAppointments: typeof body.exportAppointments === 'boolean' ? body.exportAppointments : google.exportAppointments,
          privacy,
        };
        // Imported events of calendars no longer chosen are removed.
        events = events.filter((e) => e.source !== 'google' || selected.includes(e.googleCalendarId ?? ''));
      } else {
        throw new CalendarError('INVALID', 'Unknown action.');
      }
      const updated = { ...mine, events, google, updatedAt: now };
      return { next: { ...all, [userId]: updated }, result: updated };
    });
    return NextResponse.json({ ok: true, events: result.events, google: googleView(result.google) });
  } catch (err) {
    if (isCalendarError(err)) {
      return NextResponse.json({ ok: false, code: err.code, error: err.message }, { status: err.code === 'NOT_FOUND' ? 404 : 400 });
    }
    throw err;
  }
}

export async function GET() {
  return withStores([], () => handleGET());
}
export async function POST(req: NextRequest) {
  return withStores([], () => handlePOST(req));
}
