// The health report an installation sends to the owner's hosted server (T1),
// and how it is signed and checked. Pure: no storage, no network.
//
// What a report may contain is fixed here and checked on both sides: counts,
// dates, the app version, the plan and the storage mode. Every string must
// match a narrow pattern and unknown fields are refused, so a report cannot
// carry a patient's details, a name or a money amount even by mistake.
//
// Signing: the installation holds only the SHA-256 of its licence key (the
// key itself is never stored on the clinic computer). That hash is the shared
// secret: the report is signed with HMAC-SHA256 over "time.nonce.body", and
// sent with an installation id derived from the hash, so the key and the hash
// never travel. The owner server knows every licence key and derives both.

import crypto from 'node:crypto';

export const REPORT_SCHEMA = 1;
/** A report older or newer than this is refused (clock skew and replays). */
export const MAX_CLOCK_SKEW_MS = 10 * 60_000;
/** Reports accepted per installation per day (start-ups, retries, manual sends). */
export const MAX_REPORTS_PER_DAY = 48;

export type ReportReason = 'start' | 'daily' | 'manual';
export type ReportSubscription = 'active' | 'trial' | 'expired' | 'none';

export interface ReportErrors {
  /** AI requests that failed this month. */
  ai: number;
  /** WhatsApp messages that failed this month. */
  whatsapp: number;
  /** Clinic saves that failed on the server since the last report. */
  sync: number;
  /** 1 while copies to the cloud backup are failing. */
  cloudBackupFailing: 0 | 1;
  /** 1 when the last daily copy on this computer failed its check. */
  localCopyFailed: 0 | 1;
}

export interface HealthReport {
  schema: typeof REPORT_SCHEMA;
  reason: ReportReason;
  sentAt: string;
  appVersion: string;
  plan: string;
  subscription: ReportSubscription;
  storageMode: 'local' | 'cloud' | 'cloud-readonly' | 'unconfigured';
  /** Browsers (stations) that opened the live connection in the last 24 hours. */
  devices: number;
  /** Last successful copy to the cloud backup; null without one. */
  lastSyncAt: string | null;
  /** Date of the last good daily copy on this computer; null without one. */
  lastLocalCopy: string | null;
  /** Month the counts below refer to ("YYYY-MM"). */
  period: string;
  errors: ReportErrors;
  /** Requests per feature this month (feature id → count). */
  featureUse: Record<string, number>;
  whatsappSent: number;
}

/* ------------------------------ building ------------------------------ */

const int = (n: unknown, max = 10_000_000) => {
  const v = Math.floor(Number(n));
  return Number.isFinite(v) && v > 0 ? Math.min(v, max) : 0;
};

export interface ReportInput {
  reason: ReportReason;
  now: Date;
  appVersion: string;
  plan: string;
  subscription: ReportSubscription;
  storageMode: HealthReport['storageMode'];
  devices: number;
  lastSyncAt: string | null;
  lastLocalCopy: { date: string; ok: boolean } | null;
  cloudBackupFailing: boolean;
  month: {
    aiFailed: number;
    whatsappSent: number;
    whatsappFailed: number;
    aiByFeature: Record<string, { requests?: number } | undefined>;
  };
  syncErrors: number;
}

const FEATURE_RE = /^[a-z][a-z0-9_]{0,39}$/;
const VERSION_RE = /^[0-9A-Za-z.+-]{1,24}$/;
const PLAN_RE = /^[a-z][a-z0-9_]{0,23}$/;
const DAY_RE = /^\d{4}-\d{2}-\d{2}$/;
const MONTH_RE = /^\d{4}-\d{2}$/;
const ISO_RE = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d{1,3})?Z$/;

const iso = (s: string | null | undefined): string | null => {
  if (!s) return null;
  const t = Date.parse(s);
  return Number.isNaN(t) ? null : new Date(t).toISOString();
};

export function buildHealthReport(i: ReportInput): HealthReport {
  const featureUse: Record<string, number> = {};
  for (const [id, c] of Object.entries(i.month.aiByFeature).slice(0, 40)) {
    const n = int(c?.requests);
    if (FEATURE_RE.test(id) && n > 0) featureUse[id] = n;
  }
  return {
    schema: REPORT_SCHEMA,
    reason: i.reason,
    sentAt: i.now.toISOString(),
    appVersion: VERSION_RE.test(i.appVersion) ? i.appVersion : 'unknown',
    plan: PLAN_RE.test(i.plan) ? i.plan : 'unknown',
    subscription: i.subscription,
    storageMode: i.storageMode,
    devices: int(i.devices, 1000),
    lastSyncAt: iso(i.lastSyncAt),
    lastLocalCopy: i.lastLocalCopy?.ok && DAY_RE.test(i.lastLocalCopy.date) ? i.lastLocalCopy.date : null,
    period: i.now.toISOString().slice(0, 7),
    errors: {
      ai: int(i.month.aiFailed),
      whatsapp: int(i.month.whatsappFailed),
      sync: int(i.syncErrors),
      cloudBackupFailing: i.cloudBackupFailing ? 1 : 0,
      localCopyFailed: i.lastLocalCopy && !i.lastLocalCopy.ok ? 1 : 0,
    },
    featureUse,
    whatsappSent: int(i.month.whatsappSent),
  };
}

/* ------------------------------ checking ------------------------------ */

const REPORT_KEYS = ['schema', 'reason', 'sentAt', 'appVersion', 'plan', 'subscription', 'storageMode', 'devices', 'lastSyncAt', 'lastLocalCopy', 'period', 'errors', 'featureUse', 'whatsappSent'];
const ERROR_KEYS = ['ai', 'whatsapp', 'sync', 'cloudBackupFailing', 'localCopyFailed'];

const isCount = (v: unknown, max = 10_000_000) => typeof v === 'number' && Number.isInteger(v) && v >= 0 && v <= max;
const sameKeys = (o: Record<string, unknown>, keys: string[]) => {
  const k = Object.keys(o);
  return k.length === keys.length && keys.every((x) => k.includes(x));
};
const isObj = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);

/** Strict check of a received report. Returns the reason it is refused, or null. */
export function reportProblem(r: unknown): string | null {
  if (!isObj(r)) return 'not an object';
  if (!sameKeys(r, REPORT_KEYS)) return 'unexpected fields';
  if (r.schema !== REPORT_SCHEMA) return 'schema';
  if (!['start', 'daily', 'manual'].includes(r.reason as string)) return 'reason';
  if (typeof r.sentAt !== 'string' || !ISO_RE.test(r.sentAt)) return 'sentAt';
  if (typeof r.appVersion !== 'string' || !(VERSION_RE.test(r.appVersion) || r.appVersion === 'unknown')) return 'appVersion';
  if (typeof r.plan !== 'string' || !PLAN_RE.test(r.plan)) return 'plan';
  if (!['active', 'trial', 'expired', 'none'].includes(r.subscription as string)) return 'subscription';
  if (!['local', 'cloud', 'cloud-readonly', 'unconfigured'].includes(r.storageMode as string)) return 'storageMode';
  if (!isCount(r.devices, 1000)) return 'devices';
  if (r.lastSyncAt !== null && (typeof r.lastSyncAt !== 'string' || !ISO_RE.test(r.lastSyncAt))) return 'lastSyncAt';
  if (r.lastLocalCopy !== null && (typeof r.lastLocalCopy !== 'string' || !DAY_RE.test(r.lastLocalCopy))) return 'lastLocalCopy';
  if (typeof r.period !== 'string' || !MONTH_RE.test(r.period)) return 'period';
  const e = r.errors;
  if (!isObj(e) || !sameKeys(e, ERROR_KEYS)) return 'errors';
  if (!isCount(e.ai) || !isCount(e.whatsapp) || !isCount(e.sync)) return 'errors';
  if (![0, 1].includes(e.cloudBackupFailing as number) || ![0, 1].includes(e.localCopyFailed as number)) return 'errors';
  const f = r.featureUse;
  if (!isObj(f) || Object.keys(f).length > 40) return 'featureUse';
  for (const [k, v] of Object.entries(f)) if (!FEATURE_RE.test(k) || !isCount(v)) return 'featureUse';
  if (!isCount(r.whatsappSent)) return 'whatsappSent';
  return null;
}

export const reportErrorTotal = (r: HealthReport) =>
  r.errors.ai + r.errors.whatsapp + r.errors.sync + r.errors.cloudBackupFailing + r.errors.localCopyFailed;

/* ------------------------------ schedule ------------------------------ */

const DAY_MS = 24 * 3600_000;
const RETRY_MS = 3600_000;

/** True when a daily report is due: none sent today, and the last attempt was not in the past hour. */
export function dailyReportDue(now: number, lastSuccessAt?: number, lastAttemptAt?: number): boolean {
  if (lastSuccessAt && now - lastSuccessAt < DAY_MS) return false;
  return !lastAttemptAt || now - lastAttemptAt >= RETRY_MS;
}

/* ------------------------------ signing ------------------------------ */

/** SHA-256 of a licence key, as the clinic computer stores it. */
export const licenseKeyHash = (key: string) => crypto.createHash('sha256').update(key.trim().toUpperCase()).digest('hex');

/** Public installation id derived from the key hash (reveals neither the key nor the hash). */
export const installationId = (keyHash: string) => crypto.createHash('sha256').update(`logos-install:${keyHash}`).digest('hex').slice(0, 32);

export const signReport = (keyHash: string, time: number, nonce: string, body: string) =>
  crypto.createHmac('sha256', keyHash).update(`${time}.${nonce}.${body}`).digest('hex');

export function signatureMatches(keyHash: string, time: number, nonce: string, body: string, signature: string): boolean {
  const expected = Buffer.from(signReport(keyHash, time, nonce, body), 'hex');
  const given = /^[0-9a-f]{64}$/.test(signature) ? Buffer.from(signature, 'hex') : Buffer.alloc(0);
  return given.length === expected.length && crypto.timingSafeEqual(given, expected);
}

export const NONCE_RE = /^[0-9a-f]{16,64}$/;
export const INSTALL_ID_RE = /^[0-9a-f]{32}$/;

/** Headers a signed report travels with. */
export const TELEMETRY_HEADERS = {
  install: 'x-logos-install',
  time: 'x-logos-time',
  nonce: 'x-logos-nonce',
  signature: 'x-logos-signature',
} as const;
