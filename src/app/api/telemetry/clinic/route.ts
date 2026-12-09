// Clinic computer: shows the exact health report this installation sends to the
// owner's server, the result of the last send, and lets a doctor or admin send
// one now. Read-only for everything else.

import { NextResponse } from 'next/server';
import { getServerLanSession, isAnonymousSession } from '@/lib/lan-auth';
import { withStores } from '@/lib/persistence/with-stores';
import { subscriptionStateStore } from '@/lib/subscription/usage-store';
import { superAdminStore } from '@/lib/super-admin-store';
import { currentReport, sendHealthReport, telemetryStatus } from '@/lib/telemetry/clinic';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const g = globalThis as typeof globalThis & { __logosTelemetryManualAt?: number };

async function allowed(): Promise<boolean> {
  const s = await getServerLanSession();
  return Boolean(s && !isAnonymousSession(s) && (s.role === 'doctor' || s.role === 'admin'));
}
const forbidden = () => NextResponse.json({ ok: false, error: 'Only a doctor or admin can view the health report.' }, { status: 403 });

export async function GET() {
  return withStores([subscriptionStateStore, superAdminStore], async () => {
    if (!(await allowed())) return forbidden();
    return NextResponse.json({ ok: true, ...telemetryStatus(), preview: currentReport('manual') });
  });
}

export async function POST() {
  if (!(await allowed())) return forbidden();
  const last = g.__logosTelemetryManualAt ?? 0;
  if (Date.now() - last < 60_000) {
    return NextResponse.json({ ok: false, code: 'WAIT', error: 'A report was sent less than a minute ago.' }, { status: 429 });
  }
  g.__logosTelemetryManualAt = Date.now();
  const result = await sendHealthReport('manual');
  return NextResponse.json({ ok: true, result, ...telemetryStatus() });
}
