// Market intelligence (M1): monthly totals a clinic may choose to share, and
// the benchmarks built from them. Pure: no storage, no network.
//
// What is shared is fixed here and checked on both sides: per complete month,
// finished visits, no-show rate, median wait, collection rate and the average
// invoice amount per service category. Nothing per patient. A figure based on
// too few cases is not shared at all (null), so a single patient's bill can
// never be read back from an average.
//
// A benchmark for a figure appears only when at least MIN_GROUP_CLINICS
// sharing clinics of the same specialty and governorate have a value for it;
// otherwise "insufficient data". Only the median and the middle half (25th to
// 75th percentile) are shown, never another clinic's own value.

import type { BenchmarkSharing, ClinicSyncSnapshot } from '@/lib/lan-sync-store';
import { LINE_KINDS, invoiceTotals, type InvoiceLineKind } from '@/lib/finance/billing';
import { medianWait, noShowRate, visitsDone } from '@/lib/overview/overview';

export const MIN_GROUP_CLINICS = 5;
/** Fewer issued invoices than this in a month and the money figures are not shared. */
export const MIN_INVOICES = 5;
/** Complete months sent each time (the clinic's recent history). */
export const MONTHS_SHARED = 3;

export interface MonthTotals {
  month: string;
  visits: number;
  noShowRatePct: number | null;
  medianWaitMinutes: number | null;
  collectionRatePct: number | null;
  /** Average amount per invoice that has this kind of line (IQD), per kind with enough invoices. */
  avgInvoiceByKind: Partial<Record<InvoiceLineKind, number>>;
}

export type MetricId = 'visits' | 'noShowRatePct' | 'medianWaitMinutes' | 'collectionRatePct' | `avgInvoice_${InvoiceLineKind}`;

export const METRICS: readonly MetricId[] = ['visits', 'noShowRatePct', 'medianWaitMinutes', 'collectionRatePct', ...LINE_KINDS.map((k) => `avgInvoice_${k}` as const)];

export function metricValue(t: MonthTotals, m: MetricId): number | null {
  if (m.startsWith('avgInvoice_')) return t.avgInvoiceByKind[m.slice('avgInvoice_'.length) as InvoiceLineKind] ?? null;
  return (t as unknown as Record<string, number | null>)[m] ?? null;
}

/* ------------------------------ months ------------------------------ */

const MONTH_RE = /^\d{4}-(0[1-9]|1[0-2])$/;

export function monthRange(month: string): [string, string] {
  const [y, m] = month.split('-').map(Number);
  const last = new Date(Date.UTC(y, m, 0)).getUTCDate();
  return [`${month}-01`, `${month}-${String(last).padStart(2, '0')}`];
}

/** The last `count` complete months before the month of `today` (newest first). */
export function completeMonths(today: string, count = MONTHS_SHARED): string[] {
  let y = Number(today.slice(0, 4));
  let m = Number(today.slice(5, 7));
  const out: string[] = [];
  for (let i = 0; i < count; i++) {
    m--;
    if (m === 0) {
      m = 12;
      y--;
    }
    out.push(`${y}-${String(m).padStart(2, '0')}`);
  }
  return out;
}

/* ------------------------------ totals ------------------------------ */

type Source = Pick<ClinicSyncSnapshot, 'appointments' | 'invoices' | 'payments'>;

export function monthTotals(s: Source, month: string, today: string): MonthTotals {
  const range = monthRange(month);
  const apts = s.appointments ?? [];
  const payments = s.payments ?? [];
  const invoices = (s.invoices ?? []).filter((i) => i.status === 'issued' && i.date >= range[0] && i.date <= range[1]);

  let collectionRatePct: number | null = null;
  const avgInvoiceByKind: MonthTotals['avgInvoiceByKind'] = {};
  if (invoices.length >= MIN_INVOICES) {
    let billed = 0;
    let paid = 0;
    for (const inv of invoices) {
      const t = invoiceTotals(inv, payments);
      billed += t.totalIqd;
      paid += Math.min(Math.max(t.netPaidIqd, 0), t.totalIqd);
    }
    collectionRatePct = billed > 0 ? Math.round((paid / billed) * 100) : null;
    for (const kind of LINE_KINDS) {
      const amounts = invoices
        .map((inv) => inv.lines.filter((l) => l.kind === kind).reduce((s, l) => s + l.quantity * l.unitPriceIqd, 0))
        .filter((a) => a > 0);
      if (amounts.length >= MIN_INVOICES) avgInvoiceByKind[kind] = Math.round(amounts.reduce((a, b) => a + b, 0) / amounts.length);
    }
  }

  return {
    month,
    visits: visitsDone(apts, range),
    noShowRatePct: noShowRate(apts, range, today),
    medianWaitMinutes: medianWait(apts, range),
    collectionRatePct,
    avgInvoiceByKind,
  };
}

/** Totals for the recent complete months that had any activity. */
export function sharedTotals(s: Source, today: string): MonthTotals[] {
  return completeMonths(today)
    .map((m) => monthTotals(s, m, today))
    .filter((t) => t.visits > 0 || t.collectionRatePct !== null || t.noShowRatePct !== null);
}

/* ------------------------------ checking ------------------------------ */

const isObj = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);
const isCount = (v: unknown, max: number) => typeof v === 'number' && Number.isInteger(v) && v >= 0 && v <= max;
const nullOr = (v: unknown, max: number) => v === null || isCount(v, max);
const TOTALS_KEYS = ['month', 'visits', 'noShowRatePct', 'medianWaitMinutes', 'collectionRatePct', 'avgInvoiceByKind'];

/** Strict check of received totals. Returns the reason they are refused, or null. */
export function totalsProblem(t: unknown): string | null {
  if (!isObj(t)) return 'not an object';
  const keys = Object.keys(t);
  if (keys.length !== TOTALS_KEYS.length || !TOTALS_KEYS.every((k) => keys.includes(k))) return 'unexpected fields';
  if (typeof t.month !== 'string' || !MONTH_RE.test(t.month)) return 'month';
  if (!isCount(t.visits, 100_000)) return 'visits';
  if (!nullOr(t.noShowRatePct, 100)) return 'noShowRatePct';
  if (!nullOr(t.medianWaitMinutes, 1440)) return 'medianWaitMinutes';
  if (!nullOr(t.collectionRatePct, 100)) return 'collectionRatePct';
  if (!isObj(t.avgInvoiceByKind)) return 'avgInvoiceByKind';
  for (const [k, v] of Object.entries(t.avgInvoiceByKind)) {
    if (!LINE_KINDS.includes(k as InvoiceLineKind) || !isCount(v, 1_000_000_000)) return 'avgInvoiceByKind';
  }
  return null;
}

export const SPECIALTY_RE = /^[a-z][a-z_]{1,39}$/;

/** Governorate as the owner recorded it on the licence ("ديالى — بعقوبة" → "ديالى"). */
export const governorateOf = (raw: string | undefined) => (raw ?? '').split(/[—–-]/)[0].trim().slice(0, 60) || 'unknown';

/* ------------------------------ benchmarks ------------------------------ */

export type Position = 'below' | 'within' | 'above';

export type MetricBenchmark =
  | { metric: MetricId; status: 'insufficient'; clinics: number; mine: number | null }
  | { metric: MetricId; status: 'ok'; clinics: number; median: number; p25: number; p75: number; mine: number | null; position: Position | null };

export interface BenchmarkResult {
  month: string;
  specialty: string;
  governorate: string;
  minClinics: number;
  metrics: MetricBenchmark[];
}

/** Linear-interpolated percentile of sorted values. */
export function percentile(sorted: number[], p: number): number {
  if (sorted.length === 1) return sorted[0];
  const i = (sorted.length - 1) * p;
  const lo = Math.floor(i);
  const hi = Math.ceil(i);
  return sorted[lo] + (sorted[hi] - sorted[lo]) * (i - lo);
}

const round1 = (n: number) => Math.round(n * 10) / 10;

/** Benchmarks for one clinic from its group's totals for a month (the clinic's own totals included). */
export function benchmarkFor(group: MonthTotals[], mine: MonthTotals | null, meta: { month: string; specialty: string; governorate: string }): BenchmarkResult {
  const metrics = METRICS.map((metric): MetricBenchmark => {
    const values = group.map((t) => metricValue(t, metric)).filter((v): v is number => v !== null).sort((a, b) => a - b);
    const own = mine ? metricValue(mine, metric) : null;
    if (values.length < MIN_GROUP_CLINICS) return { metric, status: 'insufficient', clinics: values.length, mine: own };
    const p25 = round1(percentile(values, 0.25));
    const p75 = round1(percentile(values, 0.75));
    return {
      metric,
      status: 'ok',
      clinics: values.length,
      median: round1(percentile(values, 0.5)),
      p25,
      p75,
      mine: own,
      position: own === null ? null : own < p25 ? 'below' : own > p75 ? 'above' : 'within',
    };
  });
  return { ...meta, minClinics: MIN_GROUP_CLINICS, metrics };
}

/* ------------------------------ schedule ------------------------------ */

/** Hourly check: send when a new month has completed, retry a failed send or a pending deletion. */
export function benchmarkSyncDue(state: BenchmarkSharing | undefined, today: string, nowMs: number): boolean {
  if (!state) return false;
  const retryOk = !state.lastErrorAt || nowMs - Date.parse(state.lastErrorAt) >= 3600_000;
  if (!state.enabled) return Boolean(state.withdrawPending) && retryOk;
  return (state.lastSubmittedMonth ?? '') < completeMonths(today)[0] && retryOk;
}
