// Google Calendar sync and disconnect for the signed-in doctor.
// Sync imports the chosen calendars (one record per Google event, updated in
// place) and, when turned on, writes this doctor's clinic appointments to the
// primary calendar as "Busy" by default; each appointment maps to one Google
// event, so nothing is duplicated either way.

import { NextRequest, NextResponse } from 'next/server';
import { getServerLanSession, isAnonymousSession } from '@/lib/lan-auth';
import { lanSyncStore } from '@/lib/lan-sync-store';
import { hasClinicPermission } from '@/lib/rbac';
import { withStores } from '@/lib/persistence/with-stores';
import { decryptApiKey } from '@/lib/ai-provider-router';
import { appointmentMinutes, externalEventFor, mergeImported, type ExternalEvent } from '@/lib/calendar/calendar';
import { accessTokenFrom, deleteEvent, GoogleCalendarError, googleConfig, listEvents, revokeToken, upsertEvent } from '@/lib/calendar/google';
import { googleView, personalCalendarsDoc } from '@/lib/calendar/personal-store';
import { addDays } from '@/lib/scheduling/schedule';
import type { AppointmentQueueStatus } from '@/types/clinic-platform';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const PAST_DAYS = 30;
const FUTURE_DAYS = 180;
const MAX_WRITES = 300;
const INACTIVE: AppointmentQueueStatus[] = ['cancelled', 'no_show', 'postponed'];

function localDate(d = new Date()): string {
  const t = new Date(d.getTime() - d.getTimezoneOffset() * 60_000);
  return t.toISOString().slice(0, 10);
}

async function handlePOST(req: NextRequest) {
  const session = await getServerLanSession();
  if (!session || isAnonymousSession(session)) return NextResponse.json({ ok: false, error: 'Sign in first.' }, { status: 401 });
  const snap = await lanSyncStore.refresh();
  if (!hasClinicPermission(session.role, 'manage_personal_calendar', snap.accessPolicy)) {
    return NextResponse.json({ ok: false, code: 'FORBIDDEN', error: 'The personal calendar is for doctors only.' }, { status: 403 });
  }
  const body = ((await req.json().catch(() => null)) ?? {}) as Record<string, unknown>;
  const all = await personalCalendarsDoc.refresh();
  const mine = all[session.userId];
  const link = mine?.google;
  if (!mine || !link) return NextResponse.json({ ok: false, error: 'Google Calendar is not connected.' }, { status: 400 });
  const cfg = googleConfig(req.nextUrl.origin);
  const refreshToken = decryptApiKey(link.refreshTokenEnc);

  if (body.action === 'disconnect') {
    // Revoke access at Google, then forget the token and the imported events.
    if (refreshToken) await revokeToken(refreshToken);
    const { result } = await personalCalendarsDoc.mutate((cur) => {
      const c = cur[session.userId];
      if (!c) return { next: cur, result: null };
      const { google: _g, ...rest } = c;
      const updated = { ...rest, events: c.events.filter((e) => e.source !== 'google'), updatedAt: new Date().toISOString() };
      return { next: { ...cur, [session.userId]: updated }, result: updated };
    });
    return NextResponse.json({ ok: true, events: result?.events ?? [], google: googleView(undefined) });
  }

  if (body.action !== 'sync') return NextResponse.json({ ok: false, error: 'Unknown action.' }, { status: 400 });
  if (!cfg) return NextResponse.json({ ok: false, code: 'NOT_CONFIGURED', error: 'Google Calendar is not set up on this server.' }, { status: 503 });

  const now = new Date();
  const today = localDate(now);
  const offset = -now.getTimezoneOffset();
  const timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
  const note = (s: string) =>
    personalCalendarsDoc.mutate((cur) => {
      const c = cur[session.userId];
      if (!c?.google) return { next: cur, result: null };
      return { next: { ...cur, [session.userId]: { ...c, google: { ...c.google, lastSyncNote: s } } }, result: null };
    });

  try {
    const token = await accessTokenFrom(cfg, refreshToken);
    // 1. Import the chosen calendars.
    const timeMin = new Date(now.getTime() - PAST_DAYS * 86_400_000).toISOString();
    const timeMax = new Date(now.getTime() + FUTURE_DAYS * 86_400_000).toISOString();
    const incoming: ExternalEvent[] = [];
    for (const id of link.selectedCalendarIds) incoming.push(...(await listEvents(token, id, timeMin, timeMax)));

    // 2. Write this doctor's appointments (unassigned ones count as theirs).
    const exported = { ...link.exported };
    let written = 0;
    let removed = 0;
    if (link.exportAppointments) {
      const from = addDays(today, -PAST_DAYS);
      const to = addDays(today, FUTURE_DAYS);
      const me = session.displayName.trim().toLowerCase();
      const clinicName = snap.clinicNameEn || snap.clinicNameAr || 'Clinic';
      for (const a of snap.appointments) {
        if (written >= MAX_WRITES) break;
        const ours = !a.practitioner || a.practitioner.trim().toLowerCase() === me;
        if (!ours || a.appointmentDate < from || a.appointmentDate > to) continue;
        if (INACTIVE.includes(a.status)) {
          if (exported[a.id]) {
            await deleteEvent(token, 'primary', exported[a.id]);
            delete exported[a.id];
            removed++;
          }
          continue;
        }
        const ev = externalEventFor(a, link.privacy, appointmentMinutes(a, snap.schedule), clinicName);
        exported[a.id] = await upsertEvent(token, 'primary', exported[a.id], ev, timeZone);
        written++;
      }
      // Appointments deleted from the clinic: remove their Google events.
      const ids = new Set(snap.appointments.map((a) => a.id));
      for (const [aptId, evId] of Object.entries(exported)) {
        if (!ids.has(aptId)) {
          await deleteEvent(token, 'primary', evId);
          delete exported[aptId];
          removed++;
        }
      }
    }

    const stamp = now.toISOString();
    const { result } = await personalCalendarsDoc.mutate((cur) => {
      const c = cur[session.userId];
      if (!c?.google) return { next: cur, result: null };
      const merged = mergeImported(c.events, incoming, c.google.selectedCalendarIds, offset, stamp);
      const lastSyncNote = `imported ${merged.added} new, ${merged.updated} updated, ${merged.removed} removed; appointments written ${written}, removed ${removed}`;
      const updated = { ...c, events: merged.events, google: { ...c.google, exported, lastSyncAt: stamp, lastSyncNote }, updatedAt: stamp };
      return { next: { ...cur, [session.userId]: updated }, result: { updated, merged } };
    });
    if (!result) return NextResponse.json({ ok: false, error: 'Google Calendar was disconnected meanwhile.' }, { status: 409 });
    return NextResponse.json({
      ok: true,
      events: result.updated.events,
      google: googleView(result.updated.google),
      imported: { added: result.merged.added, updated: result.merged.updated, removed: result.merged.removed },
      appointments: { written, removed },
    });
  } catch (err) {
    if (err instanceof GoogleCalendarError) {
      await note(err.code === 'AUTH' ? 'access withdrawn: connect again' : err.message);
      return NextResponse.json({ ok: false, code: err.code, error: err.message }, { status: err.code === 'AUTH' ? 401 : 502 });
    }
    throw err;
  }
}

export async function POST(req: NextRequest) {
  return withStores([], () => handlePOST(req));
}
