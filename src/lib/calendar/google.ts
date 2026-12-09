// Google Calendar over OAuth 2.0 (server only). LOGOS never sees or stores a
// Google password: the doctor signs in on Google's own page and LOGOS keeps an
// encrypted refresh token. Set GOOGLE_CALENDAR_CLIENT_ID and
// GOOGLE_CALENDAR_CLIENT_SECRET (and optionally GOOGLE_CALENDAR_REDIRECT_URI).

import type { ExternalEvent } from './calendar';

const AUTH_URL = 'https://accounts.google.com/o/oauth2/v2/auth';
const TOKEN_URL = 'https://oauth2.googleapis.com/token';
const REVOKE_URL = 'https://oauth2.googleapis.com/revoke';
const API = 'https://www.googleapis.com/calendar/v3';
/** Events in any calendar (read and write), and the list of calendars. */
export const GOOGLE_SCOPES = [
  'https://www.googleapis.com/auth/calendar.events',
  'https://www.googleapis.com/auth/calendar.calendarlist.readonly',
];
const TIMEOUT_MS = 15_000;

export class GoogleCalendarError extends Error {
  constructor(public code: 'NOT_CONFIGURED' | 'AUTH' | 'API', message: string, public status?: number) {
    super(message);
  }
}

export function googleConfig(origin?: string): { clientId: string; clientSecret: string; redirectUri: string } | null {
  const clientId = process.env.GOOGLE_CALENDAR_CLIENT_ID?.trim();
  const clientSecret = process.env.GOOGLE_CALENDAR_CLIENT_SECRET?.trim();
  if (!clientId || !clientSecret) return null;
  const redirectUri = process.env.GOOGLE_CALENDAR_REDIRECT_URI?.trim() || `${origin ?? 'http://localhost:3000'}/api/calendar/google/callback`;
  return { clientId, clientSecret, redirectUri };
}

export function authorizationUrl(cfg: NonNullable<ReturnType<typeof googleConfig>>, state: string): string {
  const q = new URLSearchParams({
    client_id: cfg.clientId,
    redirect_uri: cfg.redirectUri,
    response_type: 'code',
    scope: GOOGLE_SCOPES.join(' '),
    access_type: 'offline',
    prompt: 'consent',
    include_granted_scopes: 'true',
    state,
  });
  return `${AUTH_URL}?${q}`;
}

async function call<T>(url: string, init: RequestInit): Promise<T> {
  let res: Response;
  try {
    res = await fetch(url, { ...init, signal: AbortSignal.timeout(TIMEOUT_MS), cache: 'no-store' });
  } catch {
    throw new GoogleCalendarError('API', 'Google Calendar did not answer.');
  }
  if (res.status === 204) return undefined as T;
  const body = (await res.json().catch(() => null)) as Record<string, unknown> | null;
  if (!res.ok) {
    const auth = res.status === 401 || (res.status === 400 && body?.error === 'invalid_grant');
    // Google's error text may name the account; keep only the status.
    throw new GoogleCalendarError(auth ? 'AUTH' : 'API', auth ? 'Google access was withdrawn or expired.' : `Google Calendar error (${res.status}).`, res.status);
  }
  return body as T;
}

export async function exchangeCode(cfg: NonNullable<ReturnType<typeof googleConfig>>, code: string) {
  const r = await call<{ access_token: string; refresh_token?: string; expires_in: number }>(TOKEN_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ code, client_id: cfg.clientId, client_secret: cfg.clientSecret, redirect_uri: cfg.redirectUri, grant_type: 'authorization_code' }),
  });
  return { accessToken: r.access_token, refreshToken: r.refresh_token };
}

export async function accessTokenFrom(cfg: NonNullable<ReturnType<typeof googleConfig>>, refreshToken: string): Promise<string> {
  const r = await call<{ access_token: string }>(TOKEN_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ refresh_token: refreshToken, client_id: cfg.clientId, client_secret: cfg.clientSecret, grant_type: 'refresh_token' }),
  });
  return r.access_token;
}

export async function revokeToken(token: string): Promise<void> {
  await call(REVOKE_URL, { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams({ token }) }).catch(() => undefined);
}

const auth = (token: string) => ({ Authorization: `Bearer ${token}` });

export async function listCalendars(token: string): Promise<Array<{ id: string; summary: string; primary?: boolean }>> {
  const r = await call<{ items?: Array<{ id: string; summary?: string; primary?: boolean; accessRole?: string }> }>(
    `${API}/users/me/calendarList?minAccessRole=reader&maxResults=100`,
    { headers: auth(token) }
  );
  return (r.items ?? []).map((c) => ({ id: c.id, summary: (c.summary ?? c.id).slice(0, 120), ...(c.primary ? { primary: true } : {}) }));
}

export async function listEvents(token: string, calendarId: string, timeMin: string, timeMax: string): Promise<ExternalEvent[]> {
  const out: ExternalEvent[] = [];
  let pageToken: string | undefined;
  for (let page = 0; page < 10; page++) {
    const q = new URLSearchParams({ timeMin, timeMax, singleEvents: 'true', orderBy: 'startTime', maxResults: '250', showDeleted: 'false' });
    if (pageToken) q.set('pageToken', pageToken);
    const r = await call<{
      items?: Array<{
        id: string;
        status?: string;
        summary?: string;
        description?: string;
        location?: string;
        transparency?: string;
        start?: { date?: string; dateTime?: string };
        end?: { date?: string; dateTime?: string };
        extendedProperties?: { private?: Record<string, string> };
      }>;
      nextPageToken?: string;
    }>(`${API}/calendars/${encodeURIComponent(calendarId)}/events?${q}`, { headers: auth(token) });
    for (const e of r.items ?? []) {
      if (!e.start || !e.end) continue;
      out.push({
        id: e.id,
        calendarId,
        summary: e.summary,
        description: e.description,
        location: e.location,
        status: e.status,
        transparency: e.transparency,
        start: e.start,
        end: e.end,
        logosAppointmentId: e.extendedProperties?.private?.logosAppointmentId,
      });
    }
    pageToken = r.nextPageToken;
    if (!pageToken) break;
  }
  return out;
}

export interface OutgoingEvent {
  summary: string;
  description: string;
  start: { date: string; time: string };
  end: { date: string; time: string };
  logosAppointmentId: string;
}

function toGoogle(e: OutgoingEvent, timeZone: string) {
  return {
    summary: e.summary,
    description: e.description,
    start: { dateTime: `${e.start.date}T${e.start.time}:00`, timeZone },
    end: { dateTime: `${e.end.date}T${e.end.time}:00`, timeZone },
    visibility: 'private',
    transparency: 'opaque',
    extendedProperties: { private: { logosAppointmentId: e.logosAppointmentId } },
  };
}

/** Writes an appointment to the calendar: updates the event written before, or creates one. Returns its id. */
export async function upsertEvent(token: string, calendarId: string, existingId: string | undefined, e: OutgoingEvent, timeZone: string): Promise<string> {
  const body = JSON.stringify(toGoogle(e, timeZone));
  const base = `${API}/calendars/${encodeURIComponent(calendarId)}/events`;
  if (existingId) {
    try {
      const r = await call<{ id: string }>(`${base}/${encodeURIComponent(existingId)}`, { method: 'PUT', headers: { ...auth(token), 'Content-Type': 'application/json' }, body });
      return r.id;
    } catch (err) {
      // Deleted in Google meanwhile: write it again.
      if (!(err instanceof GoogleCalendarError) || (err.status !== 404 && err.status !== 410)) throw err;
    }
  }
  const r = await call<{ id: string }>(base, { method: 'POST', headers: { ...auth(token), 'Content-Type': 'application/json' }, body });
  return r.id;
}

export async function deleteEvent(token: string, calendarId: string, eventId: string): Promise<void> {
  try {
    await call(`${API}/calendars/${encodeURIComponent(calendarId)}/events/${encodeURIComponent(eventId)}`, { method: 'DELETE', headers: auth(token) });
  } catch (err) {
    if (!(err instanceof GoogleCalendarError) || (err.status !== 404 && err.status !== 410)) throw err;
  }
}
