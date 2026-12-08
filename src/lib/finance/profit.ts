// True net profit, profitability, commissions, leakage, forecast, break-even
// and the "Digital Twin" what-if model. Pure, deterministic functions over the
// clinic document: same data in, same numbers out. No AI, no I/O.
//
// Basis: cash. Revenue is money collected (payments - refunds) on the payment
// date. Each payment is split across the invoice's lines in proportion to
// their value after discount; direct costs and commissions follow the money,
// so a refund reverses its share of cost and commission too. Operating
// expenses (including salaries, which are recorded as expenses when paid) are
// counted on their own date.

import { invoiceTotals, receivables, type ClinicInvoice, type ClinicPayment, type InvoiceLineKind } from './billing';
import { practitionerKey, ruleFor, type ClinicService, type CommissionRule } from './price-list';

export interface ProfitExpense {
  id: string;
  title: string;
  category: string;
  amount: number;
  date: string;
}

export interface ProfitAppointment {
  id: string;
  patientId: string;
  patientName: string;
  patientCode: string;
  appointmentDate: string;
  status: string;
  visitKind: string;
  feeIqd: number;
}

export interface ProfitInputs {
  invoices: ClinicInvoice[];
  payments: ClinicPayment[];
  expenses: ProfitExpense[];
  appointments: ProfitAppointment[];
  services: ClinicService[];
  rules: CommissionRule[];
  /** Monthly payroll commitment (base + bonus), used only when no salary is recorded as an expense. */
  monthlyPayrollIqd?: number;
}

// ---------------------------------------------------------------------------
// Dates and integer helpers
// ---------------------------------------------------------------------------

const DAY = 86_400_000;
const toMs = (iso: string) => Date.parse(`${iso}T00:00:00Z`);
const fromMs = (ms: number) => new Date(ms).toISOString().slice(0, 10);
export const addDays = (iso: string, days: number) => fromMs(toMs(iso) + days * DAY);
export const daysInclusive = (from: string, to: string) => Math.max(0, Math.round((toMs(to) - toMs(from)) / DAY) + 1);
const weekday = (iso: string) => new Date(toMs(iso)).getUTCDay();

/** Splits an integer total across weights so the parts are integers that add up exactly. */
export function splitInteger(total: number, weights: number[]): number[] {
  const sum = weights.reduce((s, w) => s + w, 0);
  if (sum <= 0 || weights.length === 0) return weights.map(() => 0);
  const sign = total < 0 ? -1 : 1;
  const abs = Math.abs(total);
  const raw = weights.map((w) => (abs * w) / sum);
  const parts = raw.map((r) => Math.floor(r));
  let rest = abs - parts.reduce((s, p) => s + p, 0);
  const order = raw.map((r, i) => ({ i, f: r - Math.floor(r) })).sort((a, b) => b.f - a.f || a.i - b.i);
  for (let k = 0; rest > 0 && k < order.length; k++, rest--) parts[order[k].i] += 1;
  return parts.map((p) => p * sign);
}

// ---------------------------------------------------------------------------
// Allocation: every payment split into line-level revenue, cost, commission
// ---------------------------------------------------------------------------

export interface AllocationRow {
  paymentId: string;
  paymentNumber: string;
  date: string;
  invoiceId: string;
  invoiceNumber: string;
  patientName: string;
  /** Normalised display name, '' when the invoice names no doctor. */
  practitioner: string;
  lineId: string;
  kind: InvoiceLineKind;
  serviceId?: string;
  description: string;
  /** Signed: refunds are negative. */
  revenueIqd: number;
  directCostIqd: number;
  commissionIqd: number;
  commissionPercent: number;
}

function lineNetValues(invoice: ClinicInvoice): number[] {
  const gross = invoice.lines.map((l) => l.quantity * l.unitPriceIqd);
  const discounts = splitInteger(invoice.discountIqd, gross);
  return gross.map((g, i) => g - discounts[i]);
}

export function allocatePayments(
  invoices: ClinicInvoice[],
  payments: ClinicPayment[],
  rules: CommissionRule[],
  from?: string,
  to?: string
): AllocationRow[] {
  const byId = new Map(invoices.map((i) => [i.id, i]));
  const rows: AllocationRow[] = [];
  for (const p of payments) {
    if ((from && p.date < from) || (to && p.date > to)) continue;
    const inv = byId.get(p.invoiceId);
    if (!inv || inv.lines.length === 0) continue;
    const net = lineNetValues(inv);
    const signed = p.kind === 'refund' ? -p.amountIqd : p.amountIqd;
    const shares = splitInteger(signed, net);
    inv.lines.forEach((line, i) => {
      const share = shares[i];
      if (share === 0) return;
      const lineCost = line.quantity * (line.directCostIqd ?? 0);
      const cost = net[i] > 0 ? Math.round((lineCost * share) / net[i]) : 0;
      const rule = ruleFor(rules, inv.practitioner, line.kind, p.date);
      const base = rule?.basis === 'collected_after_costs' ? share - cost : share;
      const commission = rule ? Math.round((base * rule.percent) / 100) : 0;
      rows.push({
        paymentId: p.id,
        paymentNumber: p.number,
        date: p.date,
        invoiceId: inv.id,
        invoiceNumber: inv.number,
        patientName: inv.patientName,
        practitioner: (inv.practitioner ?? '').trim().replace(/\s+/g, ' '),
        lineId: line.id,
        kind: line.kind,
        serviceId: line.serviceId,
        description: line.description,
        revenueIqd: share,
        directCostIqd: cost,
        commissionIqd: commission,
        commissionPercent: rule?.percent ?? 0,
      });
    });
  }
  return rows;
}

// ---------------------------------------------------------------------------
// Net profit statement
// ---------------------------------------------------------------------------

export interface ProfitStatement {
  from: string;
  to: string;
  collectedIqd: number;
  refundsIqd: number;
  netRevenueIqd: number;
  directCostIqd: number;
  commissionIqd: number;
  /** netRevenue - direct costs - commissions */
  grossProfitIqd: number;
  expensesByCategory: Record<string, number>;
  operatingExpensesIqd: number;
  /** Payroll commitment added because no salary was recorded as an expense in the period. */
  payrollAccrualIqd: number;
  netProfitIqd: number;
  /** Whole percent of net revenue; null when there is no revenue. */
  marginPct: number | null;
  rows: AllocationRow[];
  expenseRows: ProfitExpense[];
}

export function profitStatement(inputs: ProfitInputs, from: string, to: string): ProfitStatement {
  const rows = allocatePayments(inputs.invoices, inputs.payments, inputs.rules, from, to);
  let collected = 0;
  let refunds = 0;
  for (const p of inputs.payments) {
    if (p.date < from || p.date > to) continue;
    if (p.kind === 'refund') refunds += p.amountIqd;
    else collected += p.amountIqd;
  }
  const netRevenue = collected - refunds;
  const direct = rows.reduce((s, r) => s + r.directCostIqd, 0);
  const commission = rows.reduce((s, r) => s + r.commissionIqd, 0);
  const expenseRows = inputs.expenses.filter((e) => e.date >= from && e.date <= to);
  const expensesByCategory: Record<string, number> = {};
  for (const e of expenseRows) expensesByCategory[e.category] = (expensesByCategory[e.category] ?? 0) + (Number(e.amount) || 0);
  const operating = expenseRows.reduce((s, e) => s + (Number(e.amount) || 0), 0);
  const hasSalary = expenseRows.some((e) => e.category === 'salaries');
  const payrollAccrual =
    !hasSalary && inputs.monthlyPayrollIqd ? Math.round((inputs.monthlyPayrollIqd * daysInclusive(from, to)) / 30) : 0;
  const gross = netRevenue - direct - commission;
  const netProfit = gross - operating - payrollAccrual;
  return {
    from,
    to,
    collectedIqd: collected,
    refundsIqd: refunds,
    netRevenueIqd: netRevenue,
    directCostIqd: direct,
    commissionIqd: commission,
    grossProfitIqd: gross,
    expensesByCategory,
    operatingExpensesIqd: operating,
    payrollAccrualIqd: payrollAccrual,
    netProfitIqd: netProfit,
    marginPct: netRevenue > 0 ? Math.round((netProfit / netRevenue) * 100) : null,
    rows,
    expenseRows,
  };
}

// ---------------------------------------------------------------------------
// Profitability by service type, price-list service or doctor
// ---------------------------------------------------------------------------

export interface ProfitabilityRow {
  key: string;
  label: string;
  revenueIqd: number;
  directCostIqd: number;
  commissionIqd: number;
  /** revenue - direct cost - commission */
  contributionIqd: number;
  marginPct: number | null;
  invoices: number;
}

export function profitability(
  rows: AllocationRow[],
  by: 'kind' | 'service' | 'practitioner',
  services: ClinicService[] = []
): ProfitabilityRow[] {
  const names = new Map(services.map((s) => [s.id, s.name]));
  const groups = new Map<string, ProfitabilityRow & { ids: Set<string> }>();
  for (const r of rows) {
    const key =
      by === 'kind' ? r.kind : by === 'service' ? r.serviceId ?? `desc:${r.description.toLowerCase()}` : practitionerKey(r.practitioner);
    const label =
      by === 'kind' ? r.kind : by === 'service' ? (r.serviceId && names.get(r.serviceId)) || r.description : r.practitioner;
    let g = groups.get(key);
    if (!g) {
      g = { key, label, revenueIqd: 0, directCostIqd: 0, commissionIqd: 0, contributionIqd: 0, marginPct: null, invoices: 0, ids: new Set() };
      groups.set(key, g);
    }
    g.revenueIqd += r.revenueIqd;
    g.directCostIqd += r.directCostIqd;
    g.commissionIqd += r.commissionIqd;
    g.ids.add(r.invoiceId);
  }
  return Array.from(groups.values())
    .map(({ ids, ...g }) => {
      const contribution = g.revenueIqd - g.directCostIqd - g.commissionIqd;
      return {
        ...g,
        contributionIqd: contribution,
        marginPct: g.revenueIqd > 0 ? Math.round((contribution / g.revenueIqd) * 100) : null,
        invoices: ids.size,
      };
    })
    .sort((a, b) => b.contributionIqd - a.contributionIqd);
}

// ---------------------------------------------------------------------------
// Commissions
// ---------------------------------------------------------------------------

export interface CommissionSummary {
  practitioner: string;
  /** Revenue collected on this doctor's invoices in the period. */
  revenueIqd: number;
  commissionIqd: number;
  rows: AllocationRow[];
}

export function commissions(rows: AllocationRow[]): CommissionSummary[] {
  const map = new Map<string, CommissionSummary>();
  for (const r of rows) {
    if (!r.practitioner) continue;
    const key = practitionerKey(r.practitioner);
    let s = map.get(key);
    if (!s) {
      s = { practitioner: r.practitioner, revenueIqd: 0, commissionIqd: 0, rows: [] };
      map.set(key, s);
    }
    s.revenueIqd += r.revenueIqd;
    s.commissionIqd += r.commissionIqd;
    s.rows.push(r);
  }
  return Array.from(map.values()).sort((a, b) => b.commissionIqd - a.commissionIqd);
}

// ---------------------------------------------------------------------------
// Leakage: money the clinic probably should have collected
// ---------------------------------------------------------------------------

export type LeakageKind =
  | 'unbilled_visits'
  | 'below_cost'
  | 'billed_below_booking'
  | 'below_list_price'
  | 'high_discount'
  | 'old_receivables'
  | 'refunds'
  | 'voided_invoices';

export interface LeakageItem {
  ref: 'invoice' | 'appointment' | 'payment';
  id: string;
  label: string;
  date: string;
  valueIqd: number;
}

export interface LeakageFlag {
  kind: LeakageKind;
  severity: 'high' | 'medium' | 'low';
  count: number;
  valueIqd: number;
  items: LeakageItem[];
}

/** Discounts at or above this share of the subtotal are flagged. */
export const HIGH_DISCOUNT_SHARE = 0.2;
/** Open balances older than this are flagged. */
export const OLD_RECEIVABLE_DAYS = 60;

const CLOSED_STATUSES = new Set(['cancelled', 'no_show', 'postponed']);

export function leakage(inputs: ProfitInputs, from: string, to: string, asOf: string): LeakageFlag[] {
  const flags: LeakageFlag[] = [];
  const push = (kind: LeakageKind, severity: LeakageFlag['severity'], items: LeakageItem[]) => {
    if (items.length === 0) return;
    flags.push({ kind, severity, count: items.length, valueIqd: items.reduce((s, i) => s + i.valueIqd, 0), items: items.sort((a, b) => b.valueIqd - a.valueIqd) });
  };
  const issued = inputs.invoices.filter((i) => i.status === 'issued');
  const inPeriod = issued.filter((i) => i.date >= from && i.date <= to);
  const invLabel = (i: ClinicInvoice) => `${i.number} · ${i.patientName}`;

  // 1. Completed visits with no invoice.
  const billedApts = new Set(issued.filter((i) => i.appointmentId).map((i) => i.appointmentId as string));
  push(
    'unbilled_visits',
    'high',
    inputs.appointments
      .filter((a) => a.status === 'completed' && a.appointmentDate >= from && a.appointmentDate <= to && !billedApts.has(a.id))
      .map((a) => ({ ref: 'appointment' as const, id: a.id, label: `${a.patientName} (${a.patientCode})`, date: a.appointmentDate, valueIqd: Number(a.feeIqd) || 0 }))
  );

  // 2. Lines sold below their direct cost.
  const belowCost: LeakageItem[] = [];
  const belowList: LeakageItem[] = [];
  const services = new Map(inputs.services.map((s) => [s.id, s]));
  for (const inv of inPeriod) {
    const net = lineNetValues(inv);
    inv.lines.forEach((l, i) => {
      const cost = l.quantity * (l.directCostIqd ?? 0);
      if (cost > 0 && net[i] < cost) {
        belowCost.push({ ref: 'invoice', id: inv.id, label: `${invLabel(inv)} · ${l.description}`, date: inv.date, valueIqd: cost - net[i] });
      }
      const svc = l.serviceId ? services.get(l.serviceId) : undefined;
      if (svc && l.unitPriceIqd < svc.priceIqd) {
        belowList.push({ ref: 'invoice', id: inv.id, label: `${invLabel(inv)} · ${l.description}`, date: inv.date, valueIqd: (svc.priceIqd - l.unitPriceIqd) * l.quantity });
      }
    });
  }
  push('below_cost', 'high', belowCost);

  // 3. Visit billed for less than the fee recorded at booking.
  const apts = new Map(inputs.appointments.map((a) => [a.id, a]));
  push(
    'billed_below_booking',
    'medium',
    inPeriod
      .filter((i) => i.appointmentId && (apts.get(i.appointmentId)?.feeIqd ?? 0) > i.totalIqd)
      .map((i) => ({ ref: 'invoice' as const, id: i.id, label: invLabel(i), date: i.date, valueIqd: (apts.get(i.appointmentId as string)?.feeIqd ?? 0) - i.totalIqd }))
  );

  push('below_list_price', 'medium', belowList);

  // 4. Large discounts.
  push(
    'high_discount',
    'medium',
    inPeriod
      .filter((i) => {
        const subtotal = i.totalIqd + i.discountIqd;
        return i.discountIqd > 0 && subtotal > 0 && i.discountIqd / subtotal >= HIGH_DISCOUNT_SHARE;
      })
      .map((i) => ({ ref: 'invoice' as const, id: i.id, label: invLabel(i), date: i.date, valueIqd: i.discountIqd }))
  );

  // 5. Old unpaid balances (as of today, whatever the period).
  push(
    'old_receivables',
    'medium',
    receivables(inputs.invoices, inputs.payments, asOf)
      .rows.filter((r) => r.ageDays > OLD_RECEIVABLE_DAYS)
      .map((r) => ({ ref: 'invoice' as const, id: r.invoiceId, label: `${r.number} · ${r.patientName}`, date: r.date, valueIqd: r.balanceIqd }))
  );

  // 6. Refunds and voids: legitimate, but worth a look.
  const invById = new Map(inputs.invoices.map((i) => [i.id, i]));
  push(
    'refunds',
    'low',
    inputs.payments
      .filter((p) => p.kind === 'refund' && p.date >= from && p.date <= to)
      .map((p) => {
        const inv = invById.get(p.invoiceId);
        return { ref: 'payment' as const, id: p.id, label: `${p.number} · ${inv ? invLabel(inv) : ''}${p.note ? ` · ${p.note}` : ''}`, date: p.date, valueIqd: p.amountIqd };
      })
  );
  push(
    'voided_invoices',
    'low',
    inputs.invoices
      .filter((i) => i.status === 'void' && i.date >= from && i.date <= to)
      .map((i) => ({ ref: 'invoice' as const, id: i.id, label: `${invLabel(i)}${i.voidReason ? ` · ${i.voidReason}` : ''}`, date: i.date, valueIqd: i.totalIqd }))
  );

  const rank = { high: 0, medium: 1, low: 2 } as const;
  return flags.sort((a, b) => rank[a.severity] - rank[b.severity] || b.valueIqd - a.valueIqd);
}

// ---------------------------------------------------------------------------
// History window shared by forecast, break-even and the Digital Twin
// ---------------------------------------------------------------------------

export interface HistoryWindow {
  from: string;
  to: string;
  days: number;
  /** Net collections per day, oldest first. */
  daily: number[];
  daysWithPayments: number;
  netRevenueIqd: number;
  directCostIqd: number;
  commissionIqd: number;
  expensesIqd: number;
  payrollAccrualIqd: number;
  /** Invoices that received money in the window (a proxy for paid visits). */
  paidVisits: number;
}

/** Forecast, break-even and the Digital Twin need at least this much history. */
export const MIN_HISTORY_DAYS = 14;

/**
 * Expenses per day over a history window. Monthly bills (rent, salaries) are
 * usually recorded once a month, so a window shorter than a month is treated
 * as one month: one rent payment never becomes 30x rent.
 */
function expensePerDay(h: { days: number; expensesIqd: number; payrollAccrualIqd: number }): number {
  return h.days > 0 ? (h.expensesIqd + h.payrollAccrualIqd) / Math.max(h.days, 30) : 0;
}

/**
 * The last `maxDays` days up to asOf, trimmed to start at the clinic's first
 * recorded payment or expense so a new clinic is not averaged with empty days.
 */
export function historyWindow(inputs: ProfitInputs, asOf: string, maxDays = 84): HistoryWindow {
  let from = addDays(asOf, -(maxDays - 1));
  const firstActivity = [...inputs.payments.map((p) => p.date), ...inputs.expenses.map((e) => e.date)]
    .filter((d) => d <= asOf)
    .sort()[0];
  if (firstActivity && firstActivity > from) from = firstActivity;
  const days = firstActivity ? daysInclusive(from, asOf) : 0;
  const daily = new Array(days).fill(0) as number[];
  const payDays = new Set<string>();
  for (const p of inputs.payments) {
    if (p.date < from || p.date > asOf) continue;
    const idx = daysInclusive(from, p.date) - 1;
    daily[idx] += p.kind === 'refund' ? -p.amountIqd : p.amountIqd;
    payDays.add(p.date);
  }
  const stmt = profitStatement(inputs, from, asOf);
  const visitIds = new Set<string>();
  const perInvoice = new Map<string, number>();
  for (const r of stmt.rows) perInvoice.set(r.invoiceId, (perInvoice.get(r.invoiceId) ?? 0) + r.revenueIqd);
  for (const [id, v] of perInvoice) if (v > 0) visitIds.add(id);
  return {
    from,
    to: asOf,
    days,
    daily,
    daysWithPayments: payDays.size,
    netRevenueIqd: stmt.netRevenueIqd,
    directCostIqd: stmt.directCostIqd,
    commissionIqd: stmt.commissionIqd,
    expensesIqd: stmt.operatingExpensesIqd,
    payrollAccrualIqd: stmt.payrollAccrualIqd,
    paidVisits: visitIds.size,
  };
}

// ---------------------------------------------------------------------------
// Forecast
// ---------------------------------------------------------------------------

export interface ForecastHorizon {
  days: number;
  revenueIqd: number;
  /** ~80% range around the revenue projection. */
  lowIqd: number;
  highIqd: number;
  variableCostIqd: number;
  expensesIqd: number;
  netProfitIqd: number;
  bookedVisits: number;
  bookedFeesIqd: number;
}

export interface Forecast {
  asOf: string;
  history: { from: string; days: number; daysWithPayments: number };
  confidence: 'insufficient' | 'low' | 'medium' | 'high';
  /** Average net collections per weekday (0 = Sunday). */
  weekdayAverageIqd: number[];
  horizons: ForecastHorizon[];
  /** Open balances weighted by how likely each age bucket is to be paid. */
  expectedFromReceivablesIqd: number;
  /**
   * Week-by-week view for the trend chart: past weeks carry actual net
   * collections, future weeks the weekday-average projection with an ~80% range.
   * The last past week also carries the projection value so the two lines join.
   */
  weekly: ForecastWeek[];
}

export interface ForecastWeek {
  /** First day of the 7-day bucket (YYYY-MM-DD). */
  start: string;
  actualIqd: number | null;
  forecastIqd: number | null;
  lowIqd: number | null;
  highIqd: number | null;
}

/** Share of each receivable age bucket that clinics typically still collect. */
export const RECEIVABLE_RECOVERY = { '0-30': 0.85, '31-60': 0.6, '61-90': 0.35, '90+': 0.1 } as const;

export function forecast(inputs: ProfitInputs, asOf: string, horizons: number[] = [30, 60, 90]): Forecast {
  const h = historyWindow(inputs, asOf);
  const sums = new Array(7).fill(0) as number[];
  const counts = new Array(7).fill(0) as number[];
  h.daily.forEach((v, i) => {
    const wd = weekday(addDays(h.from, i));
    sums[wd] += v;
    counts[wd] += 1;
  });
  const overall = h.days > 0 ? h.daily.reduce((s, v) => s + v, 0) / h.days : 0;
  // A weekday seen fewer than twice falls back to the overall daily average.
  const wdAvg = sums.map((s, i) => (counts[i] >= 2 ? s / counts[i] : overall));
  const mean = overall;
  const variance = h.days > 1 ? h.daily.reduce((s, v) => s + (v - mean) ** 2, 0) / (h.days - 1) : 0;
  const sd = Math.sqrt(variance);
  const variableRatio = h.netRevenueIqd > 0 ? (h.directCostIqd + h.commissionIqd) / h.netRevenueIqd : 0;
  const expensesDaily = expensePerDay(h);

  const out: ForecastHorizon[] = horizons.map((days) => {
    let revenue = 0;
    for (let d = 1; d <= days; d++) revenue += wdAvg[weekday(addDays(asOf, d))];
    const spread = 1.28 * sd * Math.sqrt(days);
    const end = addDays(asOf, days);
    const booked = inputs.appointments.filter(
      (a) => a.appointmentDate > asOf && a.appointmentDate <= end && !CLOSED_STATUSES.has(a.status) && a.status !== 'completed'
    );
    const rev = Math.round(revenue);
    const variable = Math.round(rev * variableRatio);
    const expenses = Math.round(expensesDaily * days);
    return {
      days,
      revenueIqd: rev,
      lowIqd: Math.max(0, Math.round(revenue - spread)),
      highIqd: Math.round(revenue + spread),
      variableCostIqd: variable,
      expensesIqd: expenses,
      netProfitIqd: rev - variable - expenses,
      bookedVisits: booked.length,
      bookedFeesIqd: booked.reduce((s, a) => s + (Number(a.feeIqd) || 0), 0),
    };
  });

  // Weekly buckets: complete 7-day weeks ending on asOf, then 13 projected weeks.
  const weekly: ForecastWeek[] = [];
  const pastWeeks = Math.floor(h.days / 7);
  for (let w = pastWeeks; w >= 1; w--) {
    const startIdx = h.days - w * 7;
    const actual = h.daily.slice(startIdx, startIdx + 7).reduce((sum, v) => sum + v, 0);
    weekly.push({ start: addDays(h.from, startIdx), actualIqd: Math.round(actual), forecastIqd: null, lowIqd: null, highIqd: null });
  }
  if (weekly.length) {
    const last = weekly[weekly.length - 1];
    last.forecastIqd = last.actualIqd;
    last.lowIqd = last.actualIqd;
    last.highIqd = last.actualIqd;
  }
  const weekSpread = 1.28 * sd * Math.sqrt(7);
  for (let w = 0; w < 13; w++) {
    let rev = 0;
    for (let d = 1; d <= 7; d++) rev += wdAvg[weekday(addDays(asOf, w * 7 + d))];
    weekly.push({
      start: addDays(asOf, w * 7 + 1),
      actualIqd: null,
      forecastIqd: Math.round(rev),
      lowIqd: Math.max(0, Math.round(rev - weekSpread)),
      highIqd: Math.round(rev + weekSpread),
    });
  }

  const rec = receivables(inputs.invoices, inputs.payments, asOf);
  const expected = Math.round(
    (Object.keys(RECEIVABLE_RECOVERY) as Array<keyof typeof RECEIVABLE_RECOVERY>).reduce((s, b) => s + rec.buckets[b] * RECEIVABLE_RECOVERY[b], 0)
  );
  const confidence: Forecast['confidence'] =
    h.days < MIN_HISTORY_DAYS || h.daysWithPayments < 3 ? 'insufficient' : h.days >= 56 && h.daysWithPayments >= 20 ? 'high' : h.days >= 21 ? 'medium' : 'low';
  return {
    asOf,
    history: { from: h.from, days: h.days, daysWithPayments: h.daysWithPayments },
    confidence,
    weekdayAverageIqd: wdAvg.map((v) => Math.round(v)),
    horizons: out,
    expectedFromReceivablesIqd: expected,
    weekly,
  };
}

// ---------------------------------------------------------------------------
// Break-even
// ---------------------------------------------------------------------------

export interface BreakEven {
  /** Monthly fixed costs: operating expenses (+ payroll if not recorded as expenses). */
  fixedMonthlyIqd: number;
  revenuePerVisitIqd: number;
  contributionPerVisitIqd: number;
  /** Contribution / revenue, 0..1. */
  contributionRatio: number;
  /** null when each visit does not cover its own variable costs. */
  visitsNeededPerMonth: number | null;
  revenueNeededPerMonthIqd: number | null;
  thisMonth: {
    from: string;
    daysElapsed: number;
    daysInMonth: number;
    netRevenueIqd: number;
    contributionIqd: number;
    paidVisits: number;
    reached: boolean;
    /** Day of the month the run-rate reaches break-even, null if not this month. */
    projectedBreakEvenDay: number | null;
  };
  basedOnDays: number;
}

export function breakEven(inputs: ProfitInputs, asOf: string): BreakEven {
  const h = historyWindow(inputs, asOf, 90);
  const fixedMonthly = Math.round(expensePerDay(h) * 30);
  const contribution = h.netRevenueIqd - h.directCostIqd - h.commissionIqd;
  const revenuePerVisit = h.paidVisits > 0 ? h.netRevenueIqd / h.paidVisits : 0;
  const contributionPerVisit = h.paidVisits > 0 ? contribution / h.paidVisits : 0;
  const ratio = h.netRevenueIqd > 0 ? contribution / h.netRevenueIqd : 0;

  const monthStart = `${asOf.slice(0, 7)}-01`;
  const [y, m] = asOf.split('-').map(Number);
  const daysInMonth = new Date(Date.UTC(y, m, 0)).getUTCDate();
  const daysElapsed = daysInclusive(monthStart, asOf);
  const month = profitStatement(inputs, monthStart, asOf);
  const monthContribution = month.netRevenueIqd - month.directCostIqd - month.commissionIqd;
  const monthVisits = new Set(month.rows.filter((r) => r.revenueIqd > 0).map((r) => r.invoiceId)).size;
  const reached = fixedMonthly > 0 ? monthContribution >= fixedMonthly : monthContribution > 0;
  const dailyContribution = daysElapsed > 0 ? monthContribution / daysElapsed : 0;
  const projectedDay =
    reached ? null : dailyContribution > 0 ? Math.ceil(fixedMonthly / dailyContribution) : null;

  return {
    fixedMonthlyIqd: fixedMonthly,
    revenuePerVisitIqd: Math.round(revenuePerVisit),
    contributionPerVisitIqd: Math.round(contributionPerVisit),
    contributionRatio: Math.round(ratio * 1000) / 1000,
    visitsNeededPerMonth: contributionPerVisit > 0 ? Math.ceil(fixedMonthly / contributionPerVisit) : null,
    revenueNeededPerMonthIqd: ratio > 0 ? Math.ceil(fixedMonthly / ratio) : null,
    thisMonth: {
      from: monthStart,
      daysElapsed,
      daysInMonth,
      netRevenueIqd: month.netRevenueIqd,
      contributionIqd: monthContribution,
      paidVisits: monthVisits,
      reached,
      projectedBreakEvenDay: projectedDay !== null && projectedDay <= daysInMonth ? projectedDay : null,
    },
    basedOnDays: h.days,
  };
}

// ---------------------------------------------------------------------------
// Digital Twin: a monthly model of the clinic built from its own history,
// with levers to test decisions before making them.
// ---------------------------------------------------------------------------

export interface TwinBaseline {
  visitsPerMonth: number;
  revenuePerVisitIqd: number;
  directCostPerVisitIqd: number;
  /** Commission as a share of revenue, 0..1. */
  commissionRate: number;
  fixedMonthlyIqd: number;
  basedOnDays: number;
}

export interface TwinLevers {
  /** % change in prices (e.g. 10 = +10%). */
  pricePct: number;
  /** % change in paid visits per month. */
  visitsPct: number;
  /** % change in direct cost per visit. */
  directCostPct: number;
  /** Percentage points added to the commission rate (e.g. 5 = +5 points). */
  commissionPts: number;
  /** IQD per month added to fixed costs (new staff, rent...). Negative saves. */
  fixedDeltaIqd: number;
}

export const NO_LEVERS: TwinLevers = { pricePct: 0, visitsPct: 0, directCostPct: 0, commissionPts: 0, fixedDeltaIqd: 0 };

export interface TwinMonth {
  visits: number;
  revenueIqd: number;
  directCostIqd: number;
  commissionIqd: number;
  contributionIqd: number;
  fixedIqd: number;
  netProfitIqd: number;
}

export interface TwinResult {
  baseline: TwinMonth;
  scenario: TwinMonth;
  deltaIqd: number;
  /** Each lever's effect alone; "combined" makes the parts add up to the total delta. */
  drivers: Array<{ lever: keyof TwinLevers | 'combined'; deltaIqd: number }>;
}

export function twinBaseline(inputs: ProfitInputs, asOf: string): TwinBaseline {
  const h = historyWindow(inputs, asOf, 90);
  const perMonth = (v: number) => (h.days > 0 ? (v / h.days) * 30 : 0);
  return {
    visitsPerMonth: Math.round(perMonth(h.paidVisits) * 10) / 10,
    revenuePerVisitIqd: h.paidVisits > 0 ? Math.round(h.netRevenueIqd / h.paidVisits) : 0,
    directCostPerVisitIqd: h.paidVisits > 0 ? Math.round(h.directCostIqd / h.paidVisits) : 0,
    commissionRate: h.netRevenueIqd > 0 ? Math.round((h.commissionIqd / h.netRevenueIqd) * 1000) / 1000 : 0,
    fixedMonthlyIqd: Math.round(expensePerDay(h) * 30),
    basedOnDays: h.days,
  };
}

function twinMonth(b: TwinBaseline, l: TwinLevers): TwinMonth {
  const visits = Math.max(0, b.visitsPerMonth * (1 + l.visitsPct / 100));
  const revenue = visits * b.revenuePerVisitIqd * (1 + l.pricePct / 100);
  const direct = visits * b.directCostPerVisitIqd * (1 + l.directCostPct / 100);
  const rate = Math.min(1, Math.max(0, b.commissionRate + l.commissionPts / 100));
  const commission = revenue * rate;
  const fixed = Math.max(0, b.fixedMonthlyIqd + l.fixedDeltaIqd);
  const r = (v: number) => Math.round(v);
  return {
    visits: Math.round(visits * 10) / 10,
    revenueIqd: r(revenue),
    directCostIqd: r(direct),
    commissionIqd: r(commission),
    contributionIqd: r(revenue - direct - commission),
    fixedIqd: r(fixed),
    netProfitIqd: r(revenue - direct - commission - fixed),
  };
}

export function simulateTwin(b: TwinBaseline, levers: TwinLevers): TwinResult {
  const baseline = twinMonth(b, NO_LEVERS);
  const scenario = twinMonth(b, levers);
  const delta = scenario.netProfitIqd - baseline.netProfitIqd;
  const keys = Object.keys(NO_LEVERS) as Array<keyof TwinLevers>;
  const drivers: TwinResult['drivers'] = keys
    .filter((k) => levers[k] !== 0)
    .map((k) => ({ lever: k, deltaIqd: twinMonth(b, { ...NO_LEVERS, [k]: levers[k] }).netProfitIqd - baseline.netProfitIqd }));
  const parts = drivers.reduce((s, d) => s + d.deltaIqd, 0);
  if (parts !== delta) drivers.push({ lever: 'combined', deltaIqd: delta - parts });
  return { baseline, scenario, deltaIqd: delta, drivers };
}

/** Invoice totals by status for the period: billed vs collected. */
export function billedVsCollected(invoices: ClinicInvoice[], payments: ClinicPayment[], from: string, to: string) {
  let billed = 0;
  let collectedOnThese = 0;
  for (const inv of invoices) {
    if (inv.status !== 'issued' || inv.date < from || inv.date > to) continue;
    billed += inv.totalIqd;
    collectedOnThese += invoiceTotals(inv, payments).netPaidIqd;
  }
  return { billedIqd: billed, collectedIqd: collectedOnThese, collectionRate: billed > 0 ? Math.round((collectedOnThese / billed) * 1000) / 1000 : null };
}
