// Owner side of market intelligence (M1): the hosted LOGOS server keeps the
// monthly totals of clinics that chose to share, and answers each sharing
// clinic with the benchmarks of its group (same specialty and governorate).
// Requests are signed with the installation's licence (see telemetry).
// A clinic that stops sharing is deleted with all its past totals.

import { DOCUMENTS, PersistentDocument } from '@/lib/persistence/document-store';
import { spendNonce, verifySigned, type SignedHeaders } from '@/lib/telemetry/owner-store';
import { SPECIALTY_RE, benchmarkFor, governorateOf, totalsProblem, type BenchmarkResult, type MonthTotals } from '@/lib/benchmarks/benchmarks';

/** Months kept per clinic. */
export const MONTHS_KEPT = 12;
const MAX_REQUESTS_PER_DAY = 24;
const MAX_MONTHS_PER_SUBMIT = 6;

export interface ClinicContribution {
  specialty: string;
  governorate: string;
  joinedAt: string;
  updatedAt: string;
  months: Record<string, MonthTotals>;
  perDay: Record<string, number>;
}

interface BenchmarkDoc {
  /** Keyed by licence key. */
  clinics: Record<string, ClinicContribution>;
}

const g = globalThis as unknown as { __logosOwnerBenchmarksDoc?: PersistentDocument<BenchmarkDoc> };

const doc: PersistentDocument<BenchmarkDoc> =
  g.__logosOwnerBenchmarksDoc ??
  (g.__logosOwnerBenchmarksDoc = new PersistentDocument<BenchmarkDoc>({
    ref: DOCUMENTS.ownerBenchmarks,
    initial: () => ({ clinics: {} }),
    normalize: (raw) => {
      const r = raw as Partial<BenchmarkDoc> | null;
      if (!r || typeof r !== 'object') return null;
      return { clinics: r.clinics && typeof r.clinics === 'object' ? r.clinics : {} };
    },
  }));

export const ownerBenchmarksStore = {
  refresh: () => doc.refresh(),
  flush: () => doc.flush(),
};

export interface BenchmarkResponse {
  status: number;
  body: { ok: true; sharing: boolean; result?: BenchmarkResult | null; deleted?: boolean } | { ok: false; code: string; problem?: string };
}

const refuse = (status: number, code: string, problem?: string): BenchmarkResponse => ({ status, body: { ok: false, code, ...(problem ? { problem } : {}) } });

/** Benchmarks for one clinic for a month, from its group's shared totals. */
export function resultFor(licenseKey: string, month?: string): BenchmarkResult | null {
  const me = doc.get().clinics[licenseKey];
  if (!me) return null;
  const peers = Object.values(doc.get().clinics).filter((c) => c.specialty === me.specialty && c.governorate === me.governorate);
  // The requested month, else the clinic's newest, else (a sharing clinic with no activity yet) the group's newest.
  const groupMonths = [...new Set(peers.flatMap((c) => Object.keys(c.months)))].sort().reverse();
  const m = month && groupMonths.includes(month) ? month : Object.keys(me.months).sort().reverse()[0] ?? groupMonths[0];
  if (!m) return null;
  const group = peers.filter((c) => c.months[m]).map((c) => c.months[m]);
  return benchmarkFor(group, me.months[m] ?? null, { month: m, specialty: me.specialty, governorate: me.governorate });
}

/** Handles one signed request: submit totals, read results, or withdraw. Load the licence, telemetry and benchmark stores first. */
export function handleBenchmarkRequest(headers: SignedHeaders, body: string, now = Date.now()): BenchmarkResponse {
  const v = verifySigned(headers, body, now, 32_768);
  if (!('licence' in v)) return refuse(v.status, v.code, v.problem);
  const { licence, nonceKey } = v;

  let req: Record<string, unknown>;
  try {
    req = JSON.parse(body) as Record<string, unknown>;
  } catch {
    return refuse(400, 'BAD_REQUEST', 'not JSON');
  }
  if (!req || typeof req !== 'object') return refuse(400, 'BAD_REQUEST');

  const s = doc.get();
  const key = licence.licenseKey;
  const existing = s.clinics[key];

  if (req.action === 'withdraw') {
    spendNonce(nonceKey, now);
    const had = Boolean(existing);
    delete s.clinics[key];
    doc.markDirty();
    return { status: 200, body: { ok: true, sharing: false, deleted: had } };
  }

  if (licence.status !== 'active') return refuse(403, 'LICENCE_INACTIVE');
  const today = new Date(now).toISOString().slice(0, 10);
  if ((existing?.perDay[today] ?? 0) >= MAX_REQUESTS_PER_DAY) return refuse(429, 'TOO_MANY');

  if (req.action === 'results') {
    if (!existing) return refuse(403, 'NOT_SHARING');
    spendNonce(nonceKey, now);
    existing.perDay = { [today]: (existing.perDay[today] ?? 0) + 1 };
    doc.markDirty();
    return { status: 200, body: { ok: true, sharing: true, result: resultFor(key, typeof req.month === 'string' ? req.month : undefined) } };
  }

  if (req.action !== 'submit') return refuse(400, 'BAD_REQUEST', 'action');
  const keys = Object.keys(req);
  if (keys.length !== 3 || !['action', 'specialty', 'months'].every((k) => keys.includes(k))) return refuse(422, 'BAD_TOTALS', 'unexpected fields');
  if (typeof req.specialty !== 'string' || !SPECIALTY_RE.test(req.specialty)) return refuse(422, 'BAD_TOTALS', 'specialty');
  if (!Array.isArray(req.months) || req.months.length > MAX_MONTHS_PER_SUBMIT) return refuse(422, 'BAD_TOTALS', 'months');
  for (const t of req.months) {
    const problem = totalsProblem(t);
    if (problem) return refuse(422, 'BAD_TOTALS', problem);
  }
  const currentMonth = today.slice(0, 7);
  const months = req.months as MonthTotals[];
  if (months.some((t) => t.month >= currentMonth)) return refuse(422, 'BAD_TOTALS', 'month not complete');

  spendNonce(nonceKey, now);
  const at = new Date(now).toISOString();
  const merged: Record<string, MonthTotals> = { ...(existing?.months ?? {}) };
  for (const t of months) merged[t.month] = t;
  const kept = Object.keys(merged).sort().reverse().slice(0, MONTHS_KEPT);
  s.clinics[key] = {
    specialty: req.specialty,
    governorate: governorateOf(licence.governorate),
    joinedAt: existing?.joinedAt ?? at,
    updatedAt: at,
    months: Object.fromEntries(kept.map((m) => [m, merged[m]])),
    perDay: { [today]: (existing?.perDay[today] ?? 0) + 1 },
  };
  doc.markDirty();
  return { status: 200, body: { ok: true, sharing: true, result: resultFor(key) } };
}

/** Owner view: how many clinics share, per group. No clinic's figures. */
export function sharingSummary(): Array<{ specialty: string; governorate: string; clinics: number }> {
  const groups = new Map<string, { specialty: string; governorate: string; clinics: number }>();
  for (const c of Object.values(doc.get().clinics)) {
    const k = `${c.specialty}|${c.governorate}`;
    const gr = groups.get(k) ?? { specialty: c.specialty, governorate: c.governorate, clinics: 0 };
    gr.clinics++;
    groups.set(k, gr);
  }
  return [...groups.values()].sort((a, b) => b.clinics - a.clinics);
}
