// Clinic side of owner telemetry (T1): builds this installation's health
// report and sends it, signed with the licence, to the owner's hosted server
// (LOGOS_OWNER_SERVER_URL). Once on start and then once a day. Nothing is sent
// without an activated licence or without that address; the clinic can see the
// exact report in Settings before and after it is sent.
//
// Server-only. The Supabase key never needs to be on this computer for it.

import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { getStorageStatus } from '@/lib/persistence/document-store';
import { resolveSubscription } from '@/lib/subscription/entitlements';
import { getMonthUsage, subscriptionStateStore } from '@/lib/subscription/usage-store';
import { superAdminStore } from '@/lib/super-admin-store';
import {
  TELEMETRY_HEADERS,
  buildHealthReport,
  installationId,
  dailyReportDue,
  signReport,
  type HealthReport,
  type ReportReason,
  type ReportSubscription,
} from '@/lib/telemetry/report';
import { clinicHome } from '@/lib/persistence/home';

const LICENSE_STORE_PATH = path.join(clinicHome(), 'data', 'license-state.json');
const STATION_WINDOW_MS = 24 * 3600_000;
const SEND_TIMEOUT_MS = 15_000;

export type TelemetryCode = 'SENT' | 'NOT_CONFIGURED' | 'NO_LICENCE' | 'REFUSED' | 'UNREACHABLE';

export interface TelemetrySendResult {
  ok: boolean;
  code: TelemetryCode;
  at: string;
  /** HTTP status or a short reason from the owner server. */
  detail?: string;
  /** Licence status the owner server reported back. */
  licenceStatus?: string;
}

interface TelemetryState {
  stations: Map<string, number>;
  syncErrors: number;
  lastReport?: HealthReport;
  lastResult?: TelemetrySendResult;
  lastSuccessAt?: number;
  lastAttemptAt?: number;
  sending?: Promise<TelemetrySendResult>;
  timer?: ReturnType<typeof setInterval>;
}

const g = globalThis as typeof globalThis & { __logosTelemetry?: TelemetryState };
const state: TelemetryState = g.__logosTelemetry ?? (g.__logosTelemetry = { stations: new Map(), syncErrors: 0 });

/* --------------------------- what is counted --------------------------- */

/**
 * Notes a browser that opened the live connection. Only a one-way hash of the
 * address and browser is kept, in memory, for 24 hours; the report sends the count.
 */
export function noteStation(address: string, userAgent: string, now = Date.now()): void {
  const id = crypto.createHash('sha256').update(`${address}|${userAgent}`).digest('hex').slice(0, 16);
  state.stations.set(id, now);
  if (state.stations.size > 500) {
    for (const [k, t] of state.stations) if (now - t > STATION_WINDOW_MS) state.stations.delete(k);
  }
}

export function stationCount(now = Date.now()): number {
  let n = 0;
  for (const t of state.stations.values()) if (now - t <= STATION_WINDOW_MS) n++;
  return n;
}

/** A clinic save that failed on the server (counted until the next report). */
export function noteSyncError(): void {
  state.syncErrors++;
}

/* ------------------------------ the report ----------------------------- */

function readLicenceHash(): string | null {
  try {
    const raw = JSON.parse(fs.readFileSync(LICENSE_STORE_PATH, 'utf8')) as { keyHash?: unknown };
    return typeof raw.keyHash === 'string' && /^[0-9a-f]{64}$/.test(raw.keyHash) ? raw.keyHash : null;
  } catch {
    return null;
  }
}

let appVersionCache: string | null = null;
function appVersion(): string {
  if (appVersionCache) return appVersionCache;
  try {
    const pkg = JSON.parse(fs.readFileSync(path.join(process.cwd(), 'package.json'), 'utf8')) as { version?: string };
    appVersionCache = pkg.version || 'unknown';
  } catch {
    appVersionCache = 'unknown';
  }
  return appVersionCache;
}

const SUBSCRIPTION: Record<string, ReportSubscription> = { active: 'active', trial: 'trial', expired: 'expired', trial_expired: 'expired', none: 'none' };

/** Builds the report from this computer's state. Load the subscription and licence stores first. */
export function currentReport(reason: ReportReason, now = new Date()): HealthReport {
  const sub = resolveSubscription(now.getTime());
  const storage = getStorageStatus();
  const month = getMonthUsage(now.toISOString().slice(0, 7));
  return buildHealthReport({
    reason,
    now,
    appVersion: appVersion(),
    plan: sub.planId ?? 'none',
    subscription: SUBSCRIPTION[sub.status] ?? 'none',
    storageMode: storage.mode,
    devices: stationCount(now.getTime()),
    lastSyncAt: storage.backup?.lastSuccessAt ?? null,
    lastLocalCopy: storage.localBackup ? { date: storage.localBackup.date, ok: storage.localBackup.ok } : null,
    cloudBackupFailing: Boolean(storage.backup?.failing),
    month: {
      aiFailed: month.ai.failed,
      whatsappSent: month.whatsappSent,
      whatsappFailed: month.whatsappFailed,
      aiByFeature: month.aiByFeature as Record<string, { requests?: number }>,
    },
    syncErrors: state.syncErrors,
  });
}

/** The owner server's base address, or null when telemetry is not set up. */
export function ownerServerUrl(): URL | null {
  const raw = process.env.LOGOS_OWNER_SERVER_URL?.trim();
  if (!raw) return null;
  try {
    const u = new URL(raw);
    const local = ['localhost', '127.0.0.1', '[::1]'].includes(u.hostname);
    // Reports carry the licence signature: plain http only to this computer.
    if (u.protocol !== 'https:' && !(u.protocol === 'http:' && local)) return null;
    return u;
  } catch {
    return null;
  }
}

export function telemetryStatus() {
  const url = ownerServerUrl();
  return {
    configured: Boolean(url),
    server: url ? url.host : null,
    licensed: Boolean(readLicenceHash()),
    lastResult: state.lastResult ?? null,
    lastReport: state.lastReport ?? null,
    lastSuccessAt: state.lastSuccessAt ? new Date(state.lastSuccessAt).toISOString() : null,
  };
}

/* ------------------------------ sending ------------------------------ */

export type SignedPostOutcome =
  | { code: 'NOT_CONFIGURED' }
  | { code: 'NO_LICENCE' }
  | { code: 'UNREACHABLE'; detail?: string }
  | { code: 'RESPONSE'; status: number; data: Record<string, unknown> | null };

/** Sends a body to the owner server, signed with this installation's licence. Shared by telemetry and benchmarks. */
export async function signedPost(pathname: string, body: string): Promise<SignedPostOutcome> {
  const url = ownerServerUrl();
  if (!url) return { code: 'NOT_CONFIGURED' };
  const keyHash = readLicenceHash();
  if (!keyHash) return { code: 'NO_LICENCE' };
  const time = Date.now();
  const nonce = crypto.randomBytes(16).toString('hex');
  try {
    const res = await fetch(new URL(pathname, url), {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        [TELEMETRY_HEADERS.install]: installationId(keyHash),
        [TELEMETRY_HEADERS.time]: String(time),
        [TELEMETRY_HEADERS.nonce]: nonce,
        [TELEMETRY_HEADERS.signature]: signReport(keyHash, time, nonce, body),
      },
      body,
      signal: AbortSignal.timeout(SEND_TIMEOUT_MS),
      cache: 'no-store',
    });
    const data = (await res.json().catch(() => null)) as Record<string, unknown> | null;
    return { code: 'RESPONSE', status: res.status, data };
  } catch (err) {
    return { code: 'UNREACHABLE', detail: err instanceof Error ? err.name : undefined };
  }
}

async function send(reason: ReportReason): Promise<TelemetrySendResult> {
  const at = new Date();
  const done = (r: Omit<TelemetrySendResult, 'at'>): TelemetrySendResult => {
    const result = { ...r, at: at.toISOString() };
    state.lastResult = result;
    state.lastAttemptAt = at.getTime();
    if (r.ok) state.lastSuccessAt = at.getTime();
    return result;
  };
  if (!ownerServerUrl()) return done({ ok: false, code: 'NOT_CONFIGURED' });
  if (!readLicenceHash()) return done({ ok: false, code: 'NO_LICENCE' });

  await Promise.all([subscriptionStateStore.refresh(), superAdminStore.refresh()]);
  const report = currentReport(reason, at);
  const syncErrorsSent = state.syncErrors;
  const out = await signedPost('/api/telemetry', JSON.stringify(report));
  if (out.code === 'NOT_CONFIGURED' || out.code === 'NO_LICENCE') return done({ ok: false, code: out.code });
  state.lastReport = report;
  if (out.code !== 'RESPONSE') return done({ ok: false, code: 'UNREACHABLE', detail: out.detail });
  const data = out.data;
  if (out.status !== 200 || data?.ok !== true) return done({ ok: false, code: 'REFUSED', detail: typeof data?.code === 'string' ? data.code : String(out.status) });
  state.syncErrors = Math.max(0, state.syncErrors - syncErrorsSent);
  return done({ ok: true, code: 'SENT', licenceStatus: typeof data.licenceStatus === 'string' ? data.licenceStatus.slice(0, 20) : undefined });
}

/** Sends one report; concurrent calls share the same send. */
export function sendHealthReport(reason: ReportReason): Promise<TelemetrySendResult> {
  if (!state.sending) state.sending = send(reason).finally(() => (state.sending = undefined));
  return state.sending;
}

/** On start (after 90 s) and then checked every hour. Clinic computer only. */
export function startTelemetrySchedule(): void {
  if (state.timer || !ownerServerUrl()) return;
  const log = (r: TelemetrySendResult) => {
    if (!r.ok && r.code !== 'NO_LICENCE') console.warn('[LOGOS telemetry]', r.code, r.detail ?? '');
  };
  setTimeout(() => void sendHealthReport('start').then(log), 90_000);
  state.timer = setInterval(() => {
    if (dailyReportDue(Date.now(), state.lastSuccessAt, state.lastAttemptAt)) void sendHealthReport('daily').then(log);
  }, 3600_000);
}
