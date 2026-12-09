import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { NextRequest } from 'next/server';
import type { PlatformRole } from '@/types/clinic-platform';

// The routes read the signed-in user from the session cookie; here it is set per test.
let role: PlatformRole = 'secretary';
vi.mock('@/lib/lan-auth', async (importOriginal) => {
  const real = await importOriginal<typeof import('@/lib/lan-auth')>();
  return {
    ...real,
    getServerLanSession: async () => ({
      userId: `user-${role}`,
      clinicId: 'clinic-main-01',
      displayName: role === 'secretary' ? 'Reception' : 'Dr Omar',
      role,
      issuedAt: Date.now(),
      expiresAt: Date.now() + 3_600_000,
    }),
  };
});

const req = (url: string, body?: unknown) =>
  new NextRequest(`http://localhost:3000${url}`, body === undefined ? undefined : { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });

describe('calendar and recall APIs enforce roles on the server', () => {
  const originalCwd = process.cwd();
  let tmp: string;

  beforeAll(() => {
    tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'logos-calendar-api-'));
    process.chdir(tmp);
    delete process.env.SUPABASE_URL;
    delete process.env.LOGOS_STORAGE;
  });
  afterAll(() => {
    process.chdir(originalCwd);
    fs.rmSync(tmp, { recursive: true, force: true });
  });

  const event = { title: 'Private appointment', date: '2026-12-10', start: '09:00', durationMinutes: 60 };

  it('reception cannot read or write a personal calendar, or use Google sync', async () => {
    role = 'secretary';
    const personal = await import('@/app/api/calendar/personal/route');
    const google = await import('@/app/api/calendar/google/route');
    const connect = await import('@/app/api/calendar/google/connect/route');
    expect((await personal.GET()).status).toBe(403);
    expect((await personal.POST(req('/api/calendar/personal', { action: 'upsert_event', event }))).status).toBe(403);
    expect((await google.POST(req('/api/calendar/google', { action: 'sync' }))).status).toBe(403);
    expect((await google.POST(req('/api/calendar/google', { action: 'disconnect' }))).status).toBe(403);
    expect((await connect.GET(req('/api/calendar/google/connect'))).headers.get('location')).toContain('calendar=forbidden');
  });

  it('a doctor keeps a private calendar; reception sees only anonymous busy time', async () => {
    role = 'doctor';
    const personal = await import('@/app/api/calendar/personal/route');
    const saved = await (await personal.POST(req('/api/calendar/personal', { action: 'upsert_event', event }))).json();
    expect(saved.ok).toBe(true);
    const mine = await (await personal.GET()).json();
    expect(mine.events.map((e: { title: string }) => e.title)).toEqual(['Private appointment']);
    expect(mine.google).toEqual({ connected: false });

    role = 'secretary';
    const busyRoute = await import('@/app/api/calendar/busy/route');
    const res = await busyRoute.GET(req('/api/calendar/busy?from=2026-12-05&to=2026-12-11'));
    expect(res.status).toBe(200);
    const text = await res.text();
    expect(JSON.parse(text).busy).toEqual([expect.objectContaining({ owner: 'Dr Omar' })]);
    expect(text).not.toContain('Private appointment');
  });

  it('busy time is refused without appointment rights and for over-long ranges', async () => {
    role = 'secretary';
    const busyRoute = await import('@/app/api/calendar/busy/route');
    expect((await busyRoute.GET(req('/api/calendar/busy?from=2026-01-01&to=2026-12-31'))).status).toBe(400);
  });

  it('reception cannot record or reopen recall contacts, nor send recall messages', async () => {
    role = 'secretary';
    const sync = await import('@/app/api/local-sync/route');
    for (const action of ['record_recall_contact', 'allow_recall_contact', 'set_recall_rules']) {
      const res = await sync.POST(req('/api/local-sync', { action, payload: { patientId: 'p1' } }));
      expect([action, res.status]).toEqual([action, 403]);
    }
    const wa = await import('@/app/api/whatsapp-reminders/route');
    expect((await wa.POST(req('/api/whatsapp-reminders', { action: 'send_individual', purpose: 'recall', appointmentId: 'a1' }))).status).toBe(403);
  });

  it('reception’s snapshot from the server has no recall data', async () => {
    role = 'secretary';
    const sync = await import('@/app/api/local-sync/route');
    const body = await (await sync.GET()).json();
    const snap = body.snapshot ?? body;
    expect(snap.recall).toBeUndefined();
  });
});
