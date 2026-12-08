// Read-only tools for the Executive Consultant. They call the same
// deterministic engines as the profit, forecast, queue, recall and stock
// screens, and return totals only: no patient names, phones or invoice labels.
// Differences and percentages are computed here, so the model never has to
// do arithmetic and every figure it quotes can be checked against these results.

import type { ClinicSyncSnapshot } from '@/lib/lan-sync-store';
import { addDays, breakEven, forecast, leakage, profitStatement, type ProfitInputs, type ProfitStatement } from '@/lib/finance/profit';
import { consultDurations, noShowStats } from '@/lib/scheduling/queue-insights';
import { recallWorkList } from '@/lib/retention/recall';
import type { ToolDef, ToolContext } from '@/lib/ai/tools';

export function profitInputsFrom(s: ClinicSyncSnapshot): ProfitInputs {
  const payroll = (s.staffPayroll ?? []).reduce((sum, p) => sum + (Number(p.baseSalary) || 0) + (Number(p.bonusOrDeduction) || 0), 0);
  return {
    invoices: s.invoices ?? [],
    payments: s.payments ?? [],
    expenses: (s.expenses ?? []).map((e) => ({ id: e.id, title: e.title, category: e.category, amount: e.amount, date: e.date })),
    appointments: s.appointments,
    services: s.services ?? [],
    rules: s.commissionRules ?? [],
    monthlyPayrollIqd: payroll,
  };
}

export type PeriodId = 'this_month' | 'last_month' | 'last_30_days' | 'last_90_days';

/** A period and the period of the same length right before it. */
export function periodWithPrevious(period: PeriodId, today: string): { current: [string, string]; previous: [string, string] } {
  const [y, m] = today.split('-').map(Number);
  const monthStart = (yy: number, mm: number) => `${yy}-${String(mm).padStart(2, '0')}-01`;
  const prevMonth = (yy: number, mm: number): [number, number] => (mm === 1 ? [yy - 1, 12] : [yy, mm - 1]);
  if (period === 'this_month') {
    // Month to date, against the same days of last month.
    const from = monthStart(y, m);
    const day = Number(today.slice(8, 10));
    const [py, pm] = prevMonth(y, m);
    const pFrom = monthStart(py, pm);
    const pDays = new Date(Date.UTC(py, pm, 0)).getUTCDate();
    return { current: [from, today], previous: [pFrom, addDays(pFrom, Math.min(day, pDays) - 1)] };
  }
  if (period === 'last_month') {
    const [py, pm] = prevMonth(y, m);
    const [ppy, ppm] = prevMonth(py, pm);
    const from = monthStart(py, pm);
    const pFrom = monthStart(ppy, ppm);
    return { current: [from, addDays(monthStart(y, m), -1)], previous: [pFrom, addDays(from, -1)] };
  }
  const days = period === 'last_30_days' ? 30 : 90;
  const from = addDays(today, -(days - 1));
  return { current: [from, today], previous: [addDays(from, -days), addDays(from, -1)] };
}

const PERIODS: PeriodId[] = ['this_month', 'last_month', 'last_30_days', 'last_90_days'];

function summary(st: ProfitStatement) {
  return {
    from: st.from,
    to: st.to,
    collectedIqd: st.collectedIqd,
    refundsIqd: st.refundsIqd,
    netRevenueIqd: st.netRevenueIqd,
    directCostIqd: st.directCostIqd,
    commissionIqd: st.commissionIqd,
    grossProfitIqd: st.grossProfitIqd,
    operatingExpensesIqd: st.operatingExpensesIqd,
    payrollAccrualIqd: st.payrollAccrualIqd,
    expensesByCategory: st.expensesByCategory,
    netProfitIqd: st.netProfitIqd,
    marginPct: st.marginPct,
    paidVisits: new Set(st.rows.map((r) => r.invoiceId)).size,
  };
}

const pct = (now: number, before: number) => (before === 0 ? null : Math.round(((now - before) / Math.abs(before)) * 100));

const finance = (ctx: ToolContext) => (ctx.canViewFinances ? null : ({ ok: false, error: 'This user may not see finances.' } as const));

export const EXECUTIVE_TOOLS: Record<string, ToolDef> = {
  profit_compare: {
    name: 'profit_compare',
    kind: 'read',
    description: `Net profit statement (cash basis) for a period and the previous period of the same length, with the change of every line (IQD and %). Args: {"period": one of ${PERIODS.join(', ')}}.`,
    run(ctx, args) {
      const denied = finance(ctx);
      if (denied) return denied;
      const period = PERIODS.includes(args.period as PeriodId) ? (args.period as PeriodId) : 'this_month';
      const { current, previous } = periodWithPrevious(period, ctx.today);
      const inputs = profitInputsFrom(ctx.snapshot);
      const a = summary(profitStatement(inputs, current[0], current[1]));
      const b = summary(profitStatement(inputs, previous[0], previous[1]));
      const lines = ['netRevenueIqd', 'directCostIqd', 'commissionIqd', 'grossProfitIqd', 'operatingExpensesIqd', 'payrollAccrualIqd', 'netProfitIqd', 'paidVisits'] as const;
      const change = Object.fromEntries(lines.map((k) => [k, { difference: a[k] - b[k], percent: pct(a[k], b[k]) }]));
      const cats = new Set([...Object.keys(a.expensesByCategory), ...Object.keys(b.expensesByCategory)]);
      const expenseChange = Object.fromEntries(
        Array.from(cats).map((c) => {
          const x = a.expensesByCategory[c] ?? 0;
          const y = b.expensesByCategory[c] ?? 0;
          return [c, { current: x, previous: y, difference: x - y, percent: pct(x, y) }];
        })
      );
      return {
        ok: true,
        data: { period, current: a, previous: b, change, expenseChange },
        sources: [{ id: `profit:${current[0]}..${current[1]}`, ar: `صافي الربح ${current[0]} → ${current[1]} مقارنة بالفترة السابقة`, en: `Net profit ${current[0]} → ${current[1]} vs the previous period` }],
      };
    },
  },
  profit_forecast: {
    name: 'profit_forecast',
    kind: 'read',
    description: 'Forecast of collections and net profit for the next 30, 60 and 90 days, with an ~80% range and its confidence, from up to 12 weeks of history. Args: {}.',
    run(ctx) {
      const denied = finance(ctx);
      if (denied) return denied;
      const f = forecast(profitInputsFrom(ctx.snapshot), ctx.today);
      return {
        ok: true,
        data: { confidence: f.confidence, historyDays: f.history.days, daysWithPayments: f.history.daysWithPayments, horizons: f.horizons, expectedFromReceivablesIqd: f.expectedFromReceivablesIqd },
        sources: [{ id: 'forecast', ar: 'توقعات 30/60/90 يوماً', en: '30/60/90-day forecast' }],
      };
    },
  },
  break_even: {
    name: 'break_even',
    kind: 'read',
    description: 'Monthly break-even: fixed costs, contribution per visit, visits and revenue needed per month, and progress this month. Args: {}.',
    run(ctx) {
      const denied = finance(ctx);
      if (denied) return denied;
      const b = breakEven(profitInputsFrom(ctx.snapshot), ctx.today);
      return { ok: true, data: { ...b, contributionRatioPct: Math.round(b.contributionRatio * 100) }, sources: [{ id: 'break-even', ar: 'نقطة التعادل', en: 'Break-even' }] };
    },
  },
  revenue_leaks: {
    name: 'revenue_leaks',
    kind: 'read',
    description: 'Possible revenue leaks in a period (unbilled visits, prices below cost or list, high discounts, old receivables, refunds, voided invoices): kind, severity, count and IQD value. Args: {"period": same choices as profit_compare}.',
    run(ctx, args) {
      const denied = finance(ctx);
      if (denied) return denied;
      const period = PERIODS.includes(args.period as PeriodId) ? (args.period as PeriodId) : 'this_month';
      const { current } = periodWithPrevious(period, ctx.today);
      const flags = leakage(profitInputsFrom(ctx.snapshot), current[0], current[1], ctx.today);
      return {
        ok: true,
        data: { period, from: current[0], to: current[1], flags: flags.map((f) => ({ kind: f.kind, severity: f.severity, count: f.count, valueIqd: f.valueIqd })) },
        sources: [{ id: `leaks:${current[0]}..${current[1]}`, ar: `تسرب الإيرادات ${current[0]} → ${current[1]}`, en: `Revenue leaks ${current[0]} → ${current[1]}` }],
      };
    },
  },
  queue_stats: {
    name: 'queue_stats',
    kind: 'read',
    description: 'Queue and attendance: no-show rate overall and by how far ahead the booking was made, unmarked past bookings, and typical consultation minutes by visit kind. Args: {}.',
    run(ctx) {
      const items = ctx.snapshot.appointments;
      const ns = noShowStats(items, ctx.today);
      const d = consultDurations(items);
      const ratePct = (r: { rate: number | null }) => (r.rate === null ? null : Math.round(r.rate * 100));
      return {
        ok: true,
        data: {
          noShow: { settled: ns.overall.settled, noShows: ns.overall.noShows, ratePct: ratePct(ns.overall), unmarked: ns.unmarked },
          noShowByLead: Object.fromEntries(Object.entries(ns.byLead).map(([k, v]) => [k, { settled: v.settled, noShows: v.noShows, ratePct: ratePct(v) }])),
          consultMinutes: { all: d.all, byKind: d.byKind },
        },
        sources: [{ id: 'queue', ar: 'إحصاءات الطابور والحضور', en: 'Queue and attendance statistics' }],
      };
    },
  },
  recall_summary: {
    name: 'recall_summary',
    kind: 'read',
    description: 'Patients due for recall today, counted by kind (follow-up, chronic, lapsed) and how overdue; no names. Args: {}.',
    run(ctx) {
      const recall = ctx.snapshot.recall;
      if (!recall) return { ok: true, data: { due: 0, byKind: {} }, sources: [{ id: 'recall', ar: 'قائمة الاستدعاء', en: 'Recall list' }] };
      const list = recallWorkList(recall, ctx.snapshot.patients, ctx.snapshot.appointments, ctx.today);
      const byKind: Record<string, { due: number; overdue30Plus: number }> = {};
      for (const r of list) {
        const k = (byKind[r.kind] ??= { due: 0, overdue30Plus: 0 });
        if (r.overdueDays >= 0) k.due++;
        if (r.overdueDays >= 30) k.overdue30Plus++;
      }
      return {
        ok: true,
        data: { due: list.filter((r) => r.overdueDays >= 0).length, byKind, optedOut: recall.optedOut.length },
        sources: [{ id: 'recall', ar: 'قائمة الاستدعاء', en: 'Recall list' }],
      };
    },
  },
  market_comparison: {
    name: 'market_comparison',
    kind: 'read',
    description: 'Comparison with other clinics (prices, profit, attendance). Args: {"topic": "..."}.',
    run() {
      // Plan decision D5: benchmarks only from real clinics that opted in; there are none yet.
      return {
        ok: true,
        data: { available: false, reason: 'Not enough data: no opted-in clinics to compare with yet. Do not estimate market figures.' },
        sources: [],
      };
    },
  },
};
