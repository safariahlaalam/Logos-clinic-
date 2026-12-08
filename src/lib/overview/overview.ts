// The executive overview: one screen of figures, each taken from the engine
// that already computes it for its own screen (profit, forecast, break-even,
// receivables, queue, recall, stock, monitoring). Nothing is stored and nothing
// is estimated here: a figure without enough history is null and the screen
// says so.
//
// Money is computed only for roles that may see finances; for everyone else
// the money part is absent, not zero.

import type { ClinicSyncSnapshot } from '@/lib/lan-sync-store';
import { breakEven, forecast, profitStatement } from '@/lib/finance/profit';
import { receivables, unbilledVisits } from '@/lib/finance/billing';
import { outcomeOf } from '@/lib/scheduling/queue-insights';
import { recallWorkList } from '@/lib/retention/recall';
import { inventoryAlerts } from '@/lib/inventory/inventory';
import { MONITOR } from '@/lib/monitoring/checks';
import { periodWithPrevious, profitInputsFrom } from '@/lib/ai/executive-tools';

/** Fewer waits than this in a period and the median is not shown. */
export const MIN_WAIT_SAMPLES = 5;
/** Fewer settled bookings than this and the no-show rate is not shown. */
export const MIN_NOSHOW_SETTLED = 10;

export interface Change {
  now: number | null;
  before: number | null;
  /** Whole percent; null when either side is missing or the base is 0. */
  pct: number | null;
}

export const change = (now: number | null, before: number | null): Change => ({
  now,
  before,
  pct: now === null || before === null || before === 0 ? null : Math.round(((now - before) / Math.abs(before)) * 100),
});

export interface OverviewToday {
  booked: number;
  waiting: number;
  inConsultation: number;
  completed: number;
  noShows: number;
  cancelled: number;
}

export interface OverviewMoney {
  collected: Change;
  netProfit: Change;
  marginPct: number | null;
  receivables: { totalIqd: number; count: number; buckets: Record<'0-30' | '31-60' | '61-90' | '90+', number> };
  unbilledVisits: number;
  /** Next 30 days; null until the forecast has enough history. */
  forecast30: { revenueIqd: number; lowIqd: number; highIqd: number; netProfitIqd: number; confidence: 'low' | 'medium' | 'high' } | null;
  /** True when no expenses or salaries are recorded, so break-even cannot be computed. */
  noFixedCosts: boolean;
  /** null until there is enough history to know the monthly fixed costs per visit. */
  breakEven: { revenueNeededIqd: number; netRevenueIqd: number; reached: boolean; projectedDay: number | null } | null;
}

export interface Overview {
  today: string;
  period: { current: [string, string]; previous: [string, string] };
  todayVisits: OverviewToday;
  visits: Change;
  noShowRatePct: Change;
  medianWaitMinutes: Change;
  followUpsDue: { due: number; overdue30: number };
  stock: { expired: number; outOfStock: number; expiring: number; low: number; shortfall: number };
  alerts: { open: number; critical: number };
  money?: OverviewMoney;
}

type Appointment = ClinicSyncSnapshot['appointments'][number];
const businessDay = (a: Appointment) => a.shiftDate ?? a.appointmentDate;
const within = (d: string, [from, to]: [string, string]) => d >= from && d <= to;

const absMinutes = (iso: string | undefined): number | null => {
  if (!iso) return null;
  const t = Date.parse(iso);
  return Number.isFinite(t) ? t / 60000 : null;
};

/** Median minutes from arrival to the start of the consultation, or null with too few waits. */
export function medianWait(appointments: Appointment[], range: [string, string]): number | null {
  const waits: number[] = [];
  for (const a of appointments) {
    if (!within(businessDay(a), range)) continue;
    const arrived = absMinutes(a.arrivedAt);
    const started = absMinutes(a.consultStartedAt);
    if (arrived === null || started === null) continue;
    const m = started - arrived;
    if (m < 0 || m > MONITOR.waitMaxMinutes) continue;
    waits.push(m);
  }
  if (waits.length < MIN_WAIT_SAMPLES) return null;
  waits.sort((x, y) => x - y);
  return Math.round((waits[Math.floor((waits.length - 1) / 2)] + waits[Math.ceil((waits.length - 1) / 2)]) / 2);
}

/** Finished visits in a range (by the visit's business day). */
export function visitsDone(appointments: Appointment[], range: [string, string]): number {
  return appointments.filter((a) => within(businessDay(a), range) && (a.status === 'completed' || Boolean(a.consultEndedAt))).length;
}

/** No-show rate (whole %) of bookings settled in a range, or null with too few. */
export function noShowRate(appointments: Appointment[], range: [string, string], today: string): number | null {
  let settled = 0;
  let missed = 0;
  for (const a of appointments) {
    if (!within(businessDay(a), range)) continue;
    const o = outcomeOf(a, today);
    if (o === null) continue;
    settled++;
    if (o !== 'came') missed++;
  }
  return settled < MIN_NOSHOW_SETTLED ? null : Math.round((missed / settled) * 100);
}

export function todayVisits(appointments: Appointment[], today: string): OverviewToday {
  const t: OverviewToday = { booked: 0, waiting: 0, inConsultation: 0, completed: 0, noShows: 0, cancelled: 0 };
  for (const a of appointments) {
    if (businessDay(a) !== today) continue;
    if (a.status === 'cancelled' || a.status === 'postponed') {
      t.cancelled++;
      continue;
    }
    t.booked++;
    if (a.status === 'completed') t.completed++;
    else if (a.status === 'in_consultation') t.inConsultation++;
    else if (a.status === 'no_show') t.noShows++;
    else if (a.status === 'arrived' || a.status === 'waiting' || (a.arrivedAt && a.status !== 'scheduled')) t.waiting++;
  }
  return t;
}

export function clinicOverview(s: ClinicSyncSnapshot, today: string, opts: { canViewFinances: boolean }): Overview {
  const period = periodWithPrevious('this_month', today);
  const apts = s.appointments ?? [];

  const recall = s.recall ? recallWorkList(s.recall, s.patients ?? [], apts, today) : [];
  const stock = { expired: 0, outOfStock: 0, expiring: 0, low: 0, shortfall: 0 };
  if (s.inventory) {
    for (const a of inventoryAlerts(s.inventory, today)) {
      if (a.kind === 'expired') stock.expired++;
      else if (a.kind === 'out_of_stock') stock.outOfStock++;
      else if (a.kind === 'expiring') stock.expiring++;
      else if (a.kind === 'low_stock') stock.low++;
      else stock.shortfall++;
    }
  }
  const openAlerts = (s.monitoring?.notifications ?? []).filter((n) => n.status === 'open');

  const overview: Overview = {
    today,
    period,
    todayVisits: todayVisits(apts, today),
    visits: change(visitsDone(apts, period.current), visitsDone(apts, period.previous)),
    noShowRatePct: change(noShowRate(apts, period.current, today), noShowRate(apts, period.previous, today)),
    medianWaitMinutes: change(medianWait(apts, period.current), medianWait(apts, period.previous)),
    followUpsDue: { due: recall.filter((r) => r.overdueDays >= 0).length, overdue30: recall.filter((r) => r.overdueDays >= 30).length },
    stock,
    alerts: { open: openAlerts.length, critical: openAlerts.filter((n) => n.severity === 'critical').length },
  };

  if (!opts.canViewFinances) return overview;

  const inputs = profitInputsFrom(s);
  const now = profitStatement(inputs, period.current[0], period.current[1]);
  const before = profitStatement(inputs, period.previous[0], period.previous[1]);
  const rec = receivables(s.invoices ?? [], s.payments ?? [], today);
  const f = forecast(inputs, today, [30]);
  const h30 = f.horizons[0];
  const be = breakEven(inputs, today);
  overview.money = {
    collected: change(now.netRevenueIqd, before.netRevenueIqd),
    netProfit: change(now.netProfitIqd, before.netProfitIqd),
    marginPct: now.marginPct,
    receivables: { totalIqd: rec.totalIqd, count: rec.count, buckets: rec.buckets },
    unbilledVisits: unbilledVisits(apts, s.invoices ?? []).length,
    forecast30:
      f.confidence === 'insufficient' || !h30
        ? null
        : { revenueIqd: h30.revenueIqd, lowIqd: h30.lowIqd, highIqd: h30.highIqd, netProfitIqd: h30.netProfitIqd, confidence: f.confidence },
    noFixedCosts: be.fixedMonthlyIqd <= 0,
    breakEven:
      be.fixedMonthlyIqd <= 0 || be.revenueNeededPerMonthIqd === null || be.basedOnDays === 0 || f.confidence === 'insufficient'
        ? null
        : { revenueNeededIqd: be.revenueNeededPerMonthIqd, netRevenueIqd: be.thisMonth.netRevenueIqd, reached: be.thisMonth.reached, projectedDay: be.thisMonth.projectedBreakEvenDay },
  };
  return overview;
}
