// Clinic computer: the patient portal switch, visit summary releases, item
// withdrawals and the state of publishing. Doctor or admin; releasing a visit
// summary is for doctors only.

import { NextRequest, NextResponse } from 'next/server';
import { getServerLanSession, isAnonymousSession } from '@/lib/lan-auth';
import { hasClinicPermission } from '@/lib/rbac';
import { lanSyncStore } from '@/lib/lan-sync-store';
import { ownerServerUrl } from '@/lib/telemetry/clinic';
import { buildPortalItems, patientRefOf, portalPhone } from '@/lib/portal/items';
import { localToday, setItemWithdrawn, setPortalEnabled, setVisitRelease, syncPortal } from '@/lib/portal/clinic';
import { localNowAbs } from '@/lib/scheduling/schedule';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

async function who() {
  const s = await getServerLanSession();
  if (!s || isAnonymousSession(s) || (s.role !== 'doctor' && s.role !== 'admin')) return null;
  const snap = await lanSyncStore.refresh();
  return { s, snap, clinical: hasClinicPermission(s.role, 'read_clinical_records', snap.accessPolicy) };
}
const forbidden = () => NextResponse.json({ ok: false, error: 'Only a doctor or admin can manage the patient portal.' }, { status: 403 });

function view(w: NonNullable<Awaited<ReturnType<typeof who>>>, patientId: string | null) {
  const snap = lanSyncStore.getSnapshot();
  const state = snap.portal;
  const names = new Map(snap.patients.map((p) => [p.id, p.fullName]));
  // Everything that would be published if nothing were withdrawn, to list per patient.
  const all = state?.enabled ? buildPortalItems({ ...snap, portal: { ...state, withdrawn: {} } }, localToday(), localNowAbs()) : [];
  const counts: Record<string, number> = {};
  for (const i of all) if (!state?.withdrawn[i.key] && i.kind !== 'clinic') counts[i.kind] = (counts[i.kind] ?? 0) + 1;
  const visits = w.clinical
    ? (snap.visits ?? [])
        .slice()
        .sort((a, b) => b.date.localeCompare(a.date))
        .slice(0, 30)
        .map((v) => ({
          id: v.id,
          date: v.date,
          patientName: names.get(v.patientId) ?? '',
          diagnosis: v.versions[v.versions.length - 1]?.content.diagnosisPrimary ?? '',
          hasPhone: Boolean(portalPhone(snap.patients.find((p) => p.id === v.patientId)?.phone ?? '')),
          released: Boolean(state?.releases[v.id]),
        }))
    : [];
  const patient = patientId ? snap.patients.find((p) => p.id === patientId) : null;
  const patientItems = patient
    ? all
        .filter((i) => i.patientRef === patientRefOf(patient.id))
        .map((i) => ({ key: i.key, kind: i.kind, date: i.date, withdrawn: Boolean(state?.withdrawn[i.key]) }))
    : [];
  return {
    ok: true,
    configured: Boolean(ownerServerUrl()),
    state: state
      ? { enabled: state.enabled, changedAt: state.changedAt, changedBy: state.changedBy, lastSyncAt: state.lastSyncAt, lastError: state.lastError, lastErrorAt: state.lastErrorAt, resetPending: state.resetPending, requestLog: (state.requestLog ?? []).map((r) => ({ ...r, patientName: r.patientId ? names.get(r.patientId) ?? '' : '' })) }
      : null,
    counts,
    visits,
    patientItems,
    canRelease: w.s.role === 'doctor' && hasClinicPermission(w.s.role, 'write_clinical_records', snap.accessPolicy),
  };
}

export async function GET(req: NextRequest) {
  const w = await who();
  if (!w) return forbidden();
  return NextResponse.json(view(w, req.nextUrl.searchParams.get('patient')));
}

export async function POST(req: NextRequest) {
  const w = await who();
  if (!w) return forbidden();
  const body = (await req.json().catch(() => null)) as Record<string, unknown> | null;
  const by = (w.s.displayName || w.s.userId || w.s.role).slice(0, 80);
  const action = body?.action;
  let outcome: unknown = null;
  if (action === 'enable' || action === 'disable') {
    outcome = await setPortalEnabled(action === 'enable', by);
  } else if (action === 'release' || action === 'unrelease') {
    if (w.s.role !== 'doctor' || !hasClinicPermission(w.s.role, 'write_clinical_records', w.snap.accessPolicy)) {
      return NextResponse.json({ ok: false, error: 'Only a doctor can release a visit summary.' }, { status: 403 });
    }
    const visitId = String(body?.visitId ?? '');
    if (!(w.snap.visits ?? []).some((v) => v.id === visitId)) return NextResponse.json({ ok: false, error: 'Visit not found.' }, { status: 404 });
    await setVisitRelease(visitId, action === 'release', by);
    outcome = await syncPortal();
  } else if (action === 'withdraw' || action === 'restore') {
    const key = String(body?.key ?? '');
    if (!/^(booking|invoice|vaccines|summary):[A-Za-z0-9_.:-]{1,100}$/.test(key)) return NextResponse.json({ ok: false, error: 'Unknown item.' }, { status: 400 });
    await setItemWithdrawn(key, action === 'withdraw', by);
    outcome = await syncPortal();
  } else if (action === 'sync') {
    outcome = await syncPortal();
  } else {
    return NextResponse.json({ ok: false, error: 'Unknown action.' }, { status: 400 });
  }
  return NextResponse.json({ ...view(w, typeof body?.patient === 'string' ? body.patient : null), outcome });
}
