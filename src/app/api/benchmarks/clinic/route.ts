// Clinic computer: the benchmark sharing switch (doctor or admin with finance
// access), exactly what would be shared, and the last benchmarks.

import { NextRequest, NextResponse } from 'next/server';
import { getServerLanSession, isAnonymousSession } from '@/lib/lan-auth';
import { hasClinicPermission } from '@/lib/rbac';
import { lanSyncStore, sanitizeSnapshotForRole } from '@/lib/lan-sync-store';
import { localToday, setSharing, sharePayload, syncBenchmarks } from '@/lib/benchmarks/clinic';
import { ownerServerUrl } from '@/lib/telemetry/clinic';
import { MIN_GROUP_CLINICS } from '@/lib/benchmarks/benchmarks';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

async function who() {
  const s = await getServerLanSession();
  if (!s || isAnonymousSession(s) || (s.role !== 'doctor' && s.role !== 'admin')) return null;
  const snap = await lanSyncStore.refresh();
  return hasClinicPermission(s.role, 'view_finances', snap.accessPolicy) ? { s, snap } : null;
}
const forbidden = () => NextResponse.json({ ok: false, error: 'Only a doctor or admin with finance access can manage benchmarks.' }, { status: 403 });

export async function GET() {
  const w = await who();
  if (!w) return forbidden();
  return NextResponse.json({
    ok: true,
    configured: Boolean(ownerServerUrl()),
    minClinics: MIN_GROUP_CLINICS,
    sharing: w.snap.benchmarkSharing ?? null,
    preview: sharePayload(w.snap, localToday()),
  });
}

const g = globalThis as typeof globalThis & { __logosBenchmarkManualAt?: number };

export async function POST(req: NextRequest) {
  const w = await who();
  if (!w) return forbidden();
  const body = (await req.json().catch(() => null)) as { action?: string } | null;
  const action = body?.action;
  if (action !== 'enable' && action !== 'disable' && action !== 'refresh') {
    return NextResponse.json({ ok: false, error: 'Unknown action.' }, { status: 400 });
  }
  if (action === 'refresh' && Date.now() - (g.__logosBenchmarkManualAt ?? 0) < 60_000) {
    return NextResponse.json({ ok: false, code: 'WAIT', error: 'Updated less than a minute ago.' }, { status: 429 });
  }
  g.__logosBenchmarkManualAt = Date.now();
  const by = (w.s.displayName || w.s.userId || w.s.role).slice(0, 80);
  const outcome = action === 'refresh' ? await syncBenchmarks() : await setSharing(action === 'enable', by);
  const snap = sanitizeSnapshotForRole(w.s.role, lanSyncStore.getSnapshot());
  return NextResponse.json({ ok: true, outcome, sharing: snap.benchmarkSharing ?? null, snapshot: snap });
}
