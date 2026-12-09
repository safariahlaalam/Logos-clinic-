// Clinic side of market intelligence (M1). Off until a doctor or admin
// switches it on. While on, the clinic sends its monthly totals for the last
// complete months to the LOGOS server (signed with the licence) once each new
// month completes, and keeps the benchmarks it gets back. Switching it off
// asks the server to delete every month the clinic shared, retrying until the
// server confirms.
//
// Server-only.

import { lanSyncStore, type BenchmarkSharing, type ClinicSyncSnapshot } from '@/lib/lan-sync-store';
import { ownerServerUrl, signedPost } from '@/lib/telemetry/clinic';
import { benchmarkSyncDue, completeMonths, sharedTotals, type BenchmarkResult } from '@/lib/benchmarks/benchmarks';

export function localToday(d = new Date()): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

/** Exactly what is sent when the clinic shares (shown to the clinic before it agrees). */
export function sharePayload(s: Pick<ClinicSyncSnapshot, 'specialty' | 'appointments' | 'invoices' | 'payments'>, today: string) {
  return { action: 'submit' as const, specialty: s.specialty, months: sharedTotals(s, today) };
}

export type SyncOutcome = { ok: true; result?: BenchmarkResult | null; deleted?: boolean } | { ok: false; code: string };

async function post(body: unknown): Promise<{ ok: true; data: Record<string, unknown> } | { ok: false; code: string }> {
  const out = await signedPost('/api/benchmarks', JSON.stringify(body));
  if (out.code !== 'RESPONSE') return { ok: false, code: out.code };
  if (out.status !== 200 || out.data?.ok !== true) return { ok: false, code: typeof out.data?.code === 'string' ? out.data.code.slice(0, 40) : String(out.status) };
  return { ok: true, data: out.data };
}

async function save(fn: (cur: BenchmarkSharing | undefined) => BenchmarkSharing): Promise<ClinicSyncSnapshot> {
  return lanSyncStore.transaction(() => lanSyncStore.updateBenchmarkSharing(fn(lanSyncStore.getSnapshot().benchmarkSharing)));
}

/** Sends the totals (when sharing) or the deletion request (when withdrawn). Load the clinic store first. */
export async function syncBenchmarks(now = new Date()): Promise<SyncOutcome> {
  const snap = lanSyncStore.getSnapshot();
  const state = snap.benchmarkSharing;
  const at = now.toISOString();
  if (!state) return { ok: false, code: 'NOT_SHARING' };

  if (!state.enabled) {
    if (!state.withdrawPending) return { ok: false, code: 'NOT_SHARING' };
    const r = await post({ action: 'withdraw' });
    if (!r.ok) {
      await save((cur) => ({ ...(cur ?? state), lastError: r.code, lastErrorAt: at }));
      return r;
    }
    await save((cur) => ({ ...(cur ?? state), withdrawPending: false, result: undefined, lastError: undefined, lastErrorAt: undefined }));
    return { ok: true, deleted: r.data.deleted === true };
  }

  const payload = sharePayload(snap, localToday(now));
  const r = await post(payload);
  if (!r.ok) {
    await save((cur) => ({ ...(cur ?? state), lastError: r.code, lastErrorAt: at }));
    return r;
  }
  const result = (r.data.result ?? null) as BenchmarkResult | null;
  await save((cur) => ({
    ...(cur ?? state),
    lastSubmittedAt: at,
    lastSubmittedMonth: payload.months[0]?.month ?? completeMonths(localToday(now))[0],
    result,
    lastError: undefined,
    lastErrorAt: undefined,
  }));
  return { ok: true, result };
}

/** Switches sharing on or off (doctor or admin), then talks to the server at once. */
export async function setSharing(enabled: boolean, by: string, now = new Date()): Promise<SyncOutcome> {
  const at = now.toISOString();
  await save((cur) =>
    enabled
      ? { ...(cur ?? {}), enabled: true, changedAt: at, changedBy: by, withdrawPending: false }
      : { enabled: false, changedAt: at, changedBy: by, withdrawPending: Boolean(cur?.enabled || cur?.withdrawPending || cur?.lastSubmittedAt), result: undefined }
  );
  return syncBenchmarks(now);
}

export async function runBenchmarkSyncIfDue(now = new Date()): Promise<void> {
  const snap = await lanSyncStore.refresh();
  if (benchmarkSyncDue(snap.benchmarkSharing, localToday(now), now.getTime())) await syncBenchmarks(now);
}

const gt = globalThis as typeof globalThis & { __logosBenchmarkTimer?: ReturnType<typeof setInterval> };

/** Hourly on the clinic computer, only when the LOGOS server address is set. */
export function startBenchmarkSchedule(): void {
  if (gt.__logosBenchmarkTimer || !ownerServerUrl()) return;
  const tick = () => void runBenchmarkSyncIfDue().catch((err) => console.warn('[LOGOS benchmarks]', err instanceof Error ? err.message : err));
  setTimeout(tick, 120_000);
  gt.__logosBenchmarkTimer = setInterval(tick, 3600_000);
}
