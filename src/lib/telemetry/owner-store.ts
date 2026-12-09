// Owner side of telemetry (T1): the hosted LOGOS server checks each signed
// health report and keeps the latest one per installation, with a short
// history, for the owner's control room. It lives in the owner's own document
// (like the licence list), so no Supabase key is needed on clinic computers.

import { DOCUMENTS, PersistentDocument } from '@/lib/persistence/document-store';
import { getAllManagedLicenses } from '@/lib/super-admin-store';
import {
  INSTALL_ID_RE,
  MAX_CLOCK_SKEW_MS,
  MAX_REPORTS_PER_DAY,
  NONCE_RE,
  installationId,
  licenseKeyHash,
  reportErrorTotal,
  reportProblem,
  signatureMatches,
  type HealthReport,
} from '@/lib/telemetry/report';
import type { ManagedLicenseRecord } from '@/types/logos';

export interface InstallationHistoryEntry {
  at: string;
  appVersion: string;
  errors: number;
}

export interface InstallationRecord {
  licenseKey: string;
  installId: string;
  firstSeenAt: string;
  lastSeenAt: string;
  report: HealthReport;
  /** Reports received per day ("YYYY-MM-DD" UTC), last 7 days. */
  perDay: Record<string, number>;
  /** One entry per day (the last report of that day), last 30 days. */
  history: InstallationHistoryEntry[];
}

interface TelemetryDoc {
  installations: Record<string, InstallationRecord>;
  /** Recently used nonces with their time, to refuse a replayed report. */
  nonces: Record<string, number>;
}

const g = globalThis as unknown as { __logosOwnerTelemetryDoc?: PersistentDocument<TelemetryDoc> };

const doc: PersistentDocument<TelemetryDoc> =
  g.__logosOwnerTelemetryDoc ??
  (g.__logosOwnerTelemetryDoc = new PersistentDocument<TelemetryDoc>({
    ref: DOCUMENTS.ownerTelemetry,
    initial: () => ({ installations: {}, nonces: {} }),
    normalize: (raw) => {
      const r = raw as Partial<TelemetryDoc> | null;
      if (!r || typeof r !== 'object') return null;
      return {
        installations: r.installations && typeof r.installations === 'object' ? r.installations : {},
        nonces: r.nonces && typeof r.nonces === 'object' ? r.nonces : {},
      };
    },
  }));

/** Load before and save after each request (see withStores). */
export const ownerTelemetryStore = {
  refresh: () => doc.refresh(),
  flush: () => doc.flush(),
};

export type IntakeCode = 'OK' | 'BAD_REQUEST' | 'STALE' | 'REPLAY' | 'UNKNOWN_INSTALLATION' | 'BAD_SIGNATURE' | 'BAD_REPORT' | 'TOO_MANY';

export interface IntakeResult {
  ok: boolean;
  status: number;
  code: IntakeCode;
  licenceStatus?: ManagedLicenseRecord['status'];
  problem?: string;
}

const day = (ms: number) => new Date(ms).toISOString().slice(0, 10);

function findLicence(installId: string): ManagedLicenseRecord | null {
  for (const l of getAllManagedLicenses().licenses) {
    if (installationId(licenseKeyHash(l.licenseKey)) === installId) return l;
  }
  return null;
}

export type SignedHeaders = { install: string | null; time: string | null; nonce: string | null; signature: string | null };

const fail = (status: number, code: IntakeCode, problem?: string): IntakeResult => ({ ok: false, status, code, ...(problem ? { problem } : {}) });

/**
 * Checks a request signed by an installation (time, signature, single-use
 * nonce) and returns its licence. The nonce is spent only when `spend` is true
 * or later with spendNonce. Shared by telemetry and benchmarks.
 */
export function verifySigned(headers: SignedHeaders, body: string, now = Date.now(), maxBody = 8192): { ok: true; licence: ManagedLicenseRecord; nonceKey: string } | IntakeResult {
  const { install, nonce, signature } = headers;
  const time = Number(headers.time);
  if (!install || !INSTALL_ID_RE.test(install) || !nonce || !NONCE_RE.test(nonce) || !signature || !Number.isFinite(time) || body.length > maxBody) {
    return fail(400, 'BAD_REQUEST');
  }
  if (Math.abs(now - time) > MAX_CLOCK_SKEW_MS) return fail(401, 'STALE');
  const licence = findLicence(install);
  if (!licence) return fail(401, 'UNKNOWN_INSTALLATION');
  if (!signatureMatches(licenseKeyHash(licence.licenseKey), time, nonce, body, signature)) return fail(401, 'BAD_SIGNATURE');
  const s = doc.get();
  for (const [n, t] of Object.entries(s.nonces)) if (now - t > 2 * MAX_CLOCK_SKEW_MS) delete s.nonces[n];
  const nonceKey = `${install}:${nonce}`;
  if (s.nonces[nonceKey]) return fail(409, 'REPLAY');
  return { ok: true, licence, nonceKey };
}

/** Marks a verified request's nonce as used. */
export function spendNonce(nonceKey: string, now = Date.now()): void {
  doc.get().nonces[nonceKey] = now;
  doc.markDirty();
}

/** Checks one signed report and records it. Load the licence and telemetry stores first. */
export function receiveReport(headers: SignedHeaders, body: string, now = Date.now()): IntakeResult {
  const v = verifySigned(headers, body, now);
  if (!('licence' in v)) return v;
  const { licence, nonceKey } = v;
  const s = doc.get();

  let report: unknown;
  try {
    report = JSON.parse(body);
  } catch {
    return fail(400, 'BAD_REPORT', 'not JSON');
  }
  const problem = reportProblem(report);
  if (problem) return fail(422, 'BAD_REPORT', problem);
  const r = report as HealthReport;

  const existing = s.installations[licence.licenseKey];
  const today = day(now);
  if ((existing?.perDay[today] ?? 0) >= MAX_REPORTS_PER_DAY) return fail(429, 'TOO_MANY');

  s.nonces[nonceKey] = now;
  const at = new Date(now).toISOString();
  const perDay: Record<string, number> = {};
  for (const [d, n] of Object.entries(existing?.perDay ?? {})) if (now - Date.parse(d) < 7 * 86_400_000) perDay[d] = n;
  perDay[today] = (perDay[today] ?? 0) + 1;
  const history = (existing?.history ?? []).filter((h) => h.at.slice(0, 10) !== today);
  history.unshift({ at, appVersion: r.appVersion, errors: reportErrorTotal(r) });

  s.installations[licence.licenseKey] = {
    licenseKey: licence.licenseKey,
    installId: headers.install as string,
    firstSeenAt: existing?.firstSeenAt ?? at,
    lastSeenAt: at,
    report: r,
    perDay,
    history: history.slice(0, 30),
  };
  doc.markDirty();
  return { ok: true, status: 200, code: 'OK', licenceStatus: licence.status };
}

/** Installations that have reported, keyed by licence key. */
export function listInstallations(): Record<string, InstallationRecord> {
  return doc.get().installations;
}
