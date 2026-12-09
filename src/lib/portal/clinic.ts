// Clinic computer side of the patient portal (PP1). While the portal is on,
// every two minutes: collect patients' booking and cancellation requests from
// the LOGOS server and apply them with the same rules as the WhatsApp chat,
// then publish what changed. Switching the portal off deletes everything the
// clinic published. Server-only.

import { lanSyncStore, type ClinicSyncSnapshot } from '@/lib/lan-sync-store';
import { isBookingRejected, localNowAbs } from '@/lib/scheduling/schedule';
import { ownerServerUrl, signedPost } from '@/lib/telemetry/clinic';
import { buildPortalItems, diffItems, phoneHashOf, patientRefOf, portalSlots, type PortalRequest, type PortalState, type RequestOutcome } from '@/lib/portal/items';

const UPSERT_BATCH = 300;
const DELETE_BATCH = 1000;
const ACTIVE = new Set(['scheduled', 'arrived', 'waiting', 'delayed', 'in_consultation']);
const REQUEST_LOG_MAX = 50;

export function localToday(d = new Date()): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

const empty = (): PortalState => ({ enabled: false, changedAt: '', changedBy: '', releases: {}, withdrawn: {} });

async function update(fn: (cur: PortalState) => PortalState): Promise<ClinicSyncSnapshot> {
  return lanSyncStore.transaction(() => lanSyncStore.updatePortal((cur) => fn(cur ?? empty())));
}

/* --------------------------- staff actions --------------------------- */

export async function setPortalEnabled(enabled: boolean, by: string, now = new Date()) {
  const at = now.toISOString();
  // Switching on starts from a clean copy on the server; switching off deletes it.
  await update((cur) => ({ ...cur, enabled, changedAt: at, changedBy: by, resetPending: true }));
  return syncPortal(now);
}

/** Releases (or withdraws) a signed visit's summary. Doctors only; checked by the route. */
export async function setVisitRelease(visitId: string, release: boolean, by: string, now = new Date()) {
  const at = now.toISOString();
  await update((cur) => {
    const releases = { ...cur.releases };
    const withdrawn = { ...cur.withdrawn };
    if (release) {
      releases[visitId] = { at, by };
      delete withdrawn[`summary:${visitId}`];
    } else delete releases[visitId];
    return { ...cur, releases, withdrawn };
  });
}

/** Withdraws one published item (or puts it back). */
export async function setItemWithdrawn(key: string, withdrawn: boolean, by: string, now = new Date()) {
  const at = now.toISOString();
  await update((cur) => {
    const w = { ...cur.withdrawn };
    if (withdrawn) w[key] = { at, by };
    else delete w[key];
    return { ...cur, withdrawn: w };
  });
}

/* --------------------------- patient requests --------------------------- */

/** Applies one request with the WhatsApp chat's rules. Load the clinic store first. */
export async function applyRequest(r: PortalRequest, now = new Date()): Promise<RequestOutcome & { patientId?: string }> {
  const snap = lanSyncStore.getSnapshot();
  const samePhone = snap.patients.filter((p) => phoneHashOf(p.phone) === r.phoneHash);
  if (r.kind === 'cancel') {
    const apt = snap.appointments.find((a) => a.id === r.appointmentId);
    // Only the patient's own active booking, not one already in consultation, as on WhatsApp.
    if (!apt || !samePhone.some((p) => p.id === apt.patientId) || !ACTIVE.has(apt.status) || apt.status === 'in_consultation') {
      return { id: r.id, status: 'rejected', reason: 'NOT_CANCELLABLE' };
    }
    await lanSyncStore.transaction(() => lanSyncStore.updateAppointmentStatus({ appointmentId: apt.id, status: 'cancelled', postponeReason: 'Cancelled by the patient in the portal' }));
    return { id: r.id, status: 'done', patientId: apt.patientId };
  }

  const patient = samePhone.find((p) => patientRefOf(p.id) === r.patientRef);
  if (!patient) return { id: r.id, status: 'rejected', reason: 'UNKNOWN_PATIENT' };
  const today = localToday(now);
  // As on WhatsApp: one upcoming booking at a time.
  if (snap.appointments.some((a) => a.patientId === patient.id && ACTIVE.has(a.status) && (a.shiftDate ?? a.appointmentDate) >= today)) {
    return { id: r.id, status: 'rejected', reason: 'HAS_UPCOMING', patientId: patient.id };
  }
  // Still free, with the chat's lead time, at the moment the request is applied.
  const free = portalSlots(snap, localNowAbs(now), 200);
  if (!free.some((s) => s.date === r.date && s.time === r.time)) return { id: r.id, status: 'rejected', reason: 'SLOT_TAKEN', patientId: patient.id };
  try {
    await lanSyncStore.transaction(() =>
      lanSyncStore.registerPatientAndBook({
        patientId: patient.id,
        fullName: patient.fullName,
        phone: patient.phone,
        appointmentDate: r.date,
        scheduledTime: r.time,
        visitKind: 'consultation',
        feeIqd: 25000,
        notes: 'Booked by the patient in the portal',
      })
    );
    return { id: r.id, status: 'done', patientId: patient.id };
  } catch (err) {
    if (isBookingRejected(err)) return { id: r.id, status: 'rejected', reason: 'SLOT_TAKEN', patientId: patient.id };
    throw err;
  }
}

function parseRequests(raw: unknown): PortalRequest[] {
  if (!Array.isArray(raw)) return [];
  const out: PortalRequest[] = [];
  for (const x of raw.slice(0, 50)) {
    const r = x as Record<string, unknown>;
    if (typeof r?.id !== 'string' || typeof r.phoneHash !== 'string') continue;
    if (r.kind === 'cancel' && typeof r.appointmentId === 'string') out.push({ id: r.id, kind: 'cancel', phoneHash: r.phoneHash, appointmentId: r.appointmentId });
    else if (r.kind === 'book' && typeof r.patientRef === 'string' && typeof r.date === 'string' && typeof r.time === 'string') {
      out.push({ id: r.id, kind: 'book', phoneHash: r.phoneHash, patientRef: r.patientRef, date: r.date, time: r.time });
    }
  }
  return out;
}

/* ------------------------------ sync ------------------------------ */

export type PortalSyncResult = { ok: true; requests: number; upserted: number; deleted: number; reset: boolean } | { ok: false; code: string };

async function post(path: string, body: unknown): Promise<{ ok: true; data: Record<string, unknown> } | { ok: false; code: string }> {
  const out = await signedPost(path, JSON.stringify(body));
  if (out.code !== 'RESPONSE') return { ok: false, code: out.code };
  if (out.status !== 200 || out.data?.ok !== true) return { ok: false, code: typeof out.data?.code === 'string' ? out.data.code.slice(0, 40) : String(out.status) };
  return { ok: true, data: out.data };
}

const g = globalThis as typeof globalThis & { __logosPortalSyncing?: Promise<PortalSyncResult> };

/** Collects and applies requests, then publishes changes. One run at a time. Load the clinic store first. */
export function syncPortal(now = new Date()): Promise<PortalSyncResult> {
  if (!g.__logosPortalSyncing) g.__logosPortalSyncing = runSync(now).finally(() => (g.__logosPortalSyncing = undefined));
  return g.__logosPortalSyncing;
}

async function runSync(now: Date): Promise<PortalSyncResult> {
  const fail = async (code: string): Promise<PortalSyncResult> => {
    await update((cur) => ({ ...cur, lastError: code, lastErrorAt: new Date().toISOString() }));
    return { ok: false, code };
  };
  let state = lanSyncStore.getSnapshot().portal;
  if (!state || (!state.enabled && !state.resetPending && !Object.keys(state.published ?? {}).length)) return { ok: true, requests: 0, upserted: 0, deleted: 0, reset: false };

  // 1. Patients' requests (only while the portal is on).
  let handled = 0;
  if (state.enabled && !state.resetPending) {
    const pulled = await post('/api/portal/requests', { action: 'pull' });
    if (!pulled.ok) return fail(pulled.code);
    const requests = parseRequests(pulled.data.requests);
    const outcomes: Array<RequestOutcome & { patientId?: string }> = [];
    for (const r of requests) outcomes.push(await applyRequest(r, now));
    if (outcomes.length) {
      const decided = await post('/api/portal/requests', { action: 'decide', outcomes: outcomes.map(({ patientId: _p, ...o }) => o) });
      if (!decided.ok) return fail(decided.code);
      const at = new Date().toISOString();
      await update((cur) => ({
        ...cur,
        requestLog: [
          ...outcomes.map((o) => ({ id: o.id, kind: requests.find((r) => r.id === o.id)!.kind, at, status: o.status, reason: o.reason, patientId: o.patientId })),
          ...(cur.requestLog ?? []),
        ].slice(0, REQUEST_LOG_MAX),
      }));
      handled = outcomes.length;
    }
  }

  // 2. Publish what changed (or reset and publish everything).
  state = lanSyncStore.getSnapshot().portal!;
  const reset = Boolean(state.resetPending);
  const items = buildPortalItems(lanSyncStore.getSnapshot(), localToday(now), localNowAbs(now));
  const { upserts, deletes, next } = diffItems(items, reset ? {} : state.published ?? {});
  let published = reset ? {} : { ...(state.published ?? {}) };
  let first = true;
  const send = async (body: Record<string, unknown>) => {
    const r = await post('/api/portal/publish', first && reset ? { ...body, reset: true } : body);
    first = false;
    return r;
  };
  if (reset && !upserts.length) {
    const r = await send({ upserts: [], deletes: [] });
    if (!r.ok) return fail(r.code);
  }
  for (let i = 0; i < deletes.length; i += DELETE_BATCH) {
    const batch = deletes.slice(i, i + DELETE_BATCH);
    const r = await send({ upserts: [], deletes: batch });
    if (!r.ok) return fail(r.code);
    for (const k of batch) delete published[k];
  }
  for (let i = 0; i < upserts.length; i += UPSERT_BATCH) {
    const batch = upserts.slice(i, i + UPSERT_BATCH);
    const r = await send({ upserts: batch, deletes: [] });
    if (!r.ok) {
      await update((cur) => ({ ...cur, published, resetPending: false }));
      return fail(r.code);
    }
    for (const it of batch) published[it.key] = next[it.key];
  }
  published = Object.fromEntries(Object.entries(published).filter(([k]) => k in next));
  const at = new Date().toISOString();
  await update((cur) => ({ ...cur, published, resetPending: false, lastSyncAt: at, lastError: undefined, lastErrorAt: undefined }));
  return { ok: true, requests: handled, upserted: upserts.length, deleted: deletes.length, reset };
}

/* ------------------------------ schedule ------------------------------ */

const gt = globalThis as typeof globalThis & { __logosPortalTimer?: ReturnType<typeof setInterval> };
export const PORTAL_SYNC_MS = 2 * 60_000;

export function startPortalSchedule(): void {
  if (gt.__logosPortalTimer || !ownerServerUrl()) return;
  gt.__logosPortalTimer = setInterval(() => {
    void lanSyncStore
      .refresh()
      .then(() => syncPortal())
      .catch((err) => console.warn('[LOGOS portal]', err instanceof Error ? err.message : err));
  }, PORTAL_SYNC_MS);
}
