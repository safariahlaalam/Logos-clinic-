import { describe, expect, it } from 'vitest';
import { EXECUTIVE_TOOLS, periodWithPrevious } from '@/lib/ai/executive-tools';
import { figuresFromData, figuresIn, unsupportedFigures } from '@/lib/ai/figures';
import { AGENTS, runAgent, type ModelCall } from '@/lib/ai/orchestrator';
import type { ToolContext } from '@/lib/ai/tools';
import type { ClinicSyncSnapshot } from '@/lib/lan-sync-store';
import type { ClinicInvoice, ClinicPayment } from '@/lib/finance/billing';

const TODAY = '2026-12-08';

function invoice(id: string, date: string, total: number, patientName = 'Secret Patient'): ClinicInvoice {
  return {
    id,
    number: `INV-${id}`,
    patientId: 'p1',
    patientName,
    patientCode: 'LG-1',
    date,
    lines: [{ id: `${id}-l`, kind: 'consultation', description: 'Consultation', quantity: 1, unitPriceIqd: total, directCostIqd: 0 }],
    discountIqd: 0,
    totalIqd: total,
    status: 'issued',
    createdAt: `${date}T09:00:00Z`,
    createdBy: 'Reception',
  };
}
const pay = (id: string, invoiceId: string, date: string, amount: number): ClinicPayment => ({
  id,
  number: `RCPT-${id}`,
  invoiceId,
  patientId: 'p1',
  kind: 'payment',
  amountIqd: amount,
  method: 'cash',
  date,
  recordedAt: `${date}T09:00:00Z`,
  recordedBy: 'Reception',
});

function ctx(over: Partial<ToolContext> = {}): ToolContext {
  const snapshot = {
    // November: 3 visits of 50,000; December so far: 1 visit of 50,000, rent 300,000 in December.
    invoices: [invoice('a1', '2026-11-02', 50000), invoice('a2', '2026-11-04', 50000), invoice('a3', '2026-11-06', 50000), invoice('b1', '2026-12-03', 50000)],
    payments: [pay('r1', 'a1', '2026-11-02', 50000), pay('r2', 'a2', '2026-11-04', 50000), pay('r3', 'a3', '2026-11-06', 50000), pay('r4', 'b1', '2026-12-03', 50000)],
    expenses: [{ id: 'e1', title: 'Rent', category: 'rent', amount: 300000, date: '2026-12-01' }],
    staffPayroll: [],
    appointments: [],
    services: [],
    commissionRules: [],
    patients: [],
  } as unknown as ClinicSyncSnapshot;
  return { snapshot, role: 'doctor', canViewFinances: true, canManageFinances: true, today: TODAY, newId: () => 'mem-x00001', ...over };
}

describe('periods for comparison', () => {
  it('month to date against the same days of last month; full last month; rolling windows', () => {
    expect(periodWithPrevious('this_month', TODAY)).toEqual({ current: ['2026-12-01', '2026-12-08'], previous: ['2026-11-01', '2026-11-08'] });
    expect(periodWithPrevious('last_month', TODAY)).toEqual({ current: ['2026-11-01', '2026-11-30'], previous: ['2026-10-01', '2026-10-31'] });
    expect(periodWithPrevious('this_month', '2026-03-31').previous).toEqual(['2026-02-01', '2026-02-28']);
    expect(periodWithPrevious('last_month', '2026-01-15')).toEqual({ current: ['2025-12-01', '2025-12-31'], previous: ['2025-11-01', '2025-11-30'] });
    expect(periodWithPrevious('last_30_days', TODAY)).toEqual({ current: ['2026-11-09', '2026-12-08'], previous: ['2026-10-10', '2026-11-08'] });
  });
});

describe('executive tools read the engines and return totals only', () => {
  it('profit_compare gives both periods and precomputed changes, without patient names', () => {
    const r = EXECUTIVE_TOOLS.profit_compare.run(ctx(), { period: 'this_month' });
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    const d = r.data as { current: Record<string, number>; previous: Record<string, number>; change: Record<string, { difference: number; percent: number | null }> };
    expect(d.current.netRevenueIqd).toBe(50000);
    expect(d.previous.netRevenueIqd).toBe(150000);
    expect(d.change.netRevenueIqd).toEqual({ difference: -100000, percent: -67 });
    expect(d.current.netProfitIqd).toBe(50000 - 300000);
    expect(JSON.stringify(r.data)).not.toContain('Secret Patient');
  });

  it('finance tools refuse users without finance rights; the market comparison never invents data', () => {
    expect(EXECUTIVE_TOOLS.profit_compare.run(ctx({ canViewFinances: false }), {})).toEqual({ ok: false, error: 'This user may not see finances.' });
    const m = EXECUTIVE_TOOLS.market_comparison.run(ctx(), { topic: 'consultation price' });
    expect(m.ok && (m.data as { available: boolean }).available).toBe(false);
  });

  it('forecast, break-even, leaks, queue and recall tools run on empty or sparse data', () => {
    for (const name of ['profit_forecast', 'break_even', 'revenue_leaks', 'queue_stats', 'recall_summary']) {
      const r = EXECUTIVE_TOOLS[name].run(ctx(), {});
      expect(r.ok, name).toBe(true);
      expect(JSON.stringify(r.ok ? r.data : null), name).not.toContain('Secret Patient');
    }
  });
});

describe('every figure in an answer must appear in the tool results', () => {
  it('reads figures in English and Arabic digits, ignoring dates and small counts', () => {
    expect(figuresIn('Revenue fell by 100,000 IQD (-67%) since 2026-11-01 over 3 weeks')).toEqual([100000, -67]);
    expect(figuresIn('انخفض الإيراد ١٠٠٬٠٠٠ دينار')).toEqual([100000]);
    expect(figuresIn('margin 12.5%')).toEqual([12.5]);
  });

  it('flags figures the data does not contain; differences may be stated without their sign', () => {
    const data = figuresFromData([{ change: { difference: -100000, percent: -67 }, note: 'rent 300000' }]);
    expect(unsupportedFigures('Down 100,000 (67%), rent 300,000', data)).toEqual([]);
    expect(unsupportedFigures('Down 120,000, about 1.2 million a year', data)).toEqual([120000, 1.2]);
  });
});

const scripted = (...replies: string[]): ModelCall & { prompts: string[] } => {
  const prompts: string[] = [];
  const fn = (async (_s: string, u: string) => {
    prompts.push(u);
    return replies.shift() ?? '{}';
  }) as ModelCall & { prompts: string[] };
  fn.prompts = prompts;
  return fn;
};

const report = (problem: string, data: string[], impact = 'Recovering part of the drop.') =>
  JSON.stringify({
    answer: problem,
    report: { problem, supportingData: data, explanation: 'Fewer paid visits while rent was paid this month.', recommendedAction: 'Fill empty slots via the recall list.', expectedImpact: impact, assumptions: 'Only 8 days of this month.' },
    confidence: 'medium',
    sources: ['profit:2026-12-01..2026-12-08'],
  });

describe('Executive Consultant', () => {
  const agent = AGENTS.executive_consultant;

  it('answers in eight parts from the profit engine', async () => {
    const run = await runAgent({
      agent,
      question: 'Why did net profit drop?',
      language: 'en',
      ctx: ctx(),
      callModel: scripted('{"tool":"profit_compare","args":{"period":"this_month"}}', report('Net profit is -250,000 IQD so far this month.', ['Net revenue 50,000 vs 150,000 (-67%)', 'Rent 300,000'])),
    });
    expect(run.unverifiedFigures).toEqual([]);
    expect(run.confidence).toBe('medium');
    expect(run.report).toMatchObject({ problem: 'Net profit is -250,000 IQD so far this month.', recommendedAction: 'Fill empty slots via the recall list.' });
    expect(run.sources.map((s) => s.id)).toEqual(['profit:2026-12-01..2026-12-08']);
  });

  it('a figure not in the tool results is sent back once; if it stays, the answer is low confidence and flagged', async () => {
    const fixed = await runAgent({
      agent,
      question: 'Why?',
      language: 'en',
      ctx: ctx(),
      callModel: scripted(
        '{"tool":"profit_compare","args":{"period":"this_month"}}',
        report('Net profit is -250,000 IQD.', ['Net revenue 50,000'], 'About 1,200,000 more per year.'),
        report('Net profit is -250,000 IQD.', ['Net revenue 50,000'], 'Recovering part of the 100,000 drop.')
      ),
    });
    expect(fixed.unverifiedFigures).toEqual([]);
    expect(fixed.confidence).toBe('medium');

    const model = scripted(
      '{"tool":"profit_compare","args":{"period":"this_month"}}',
      report('Net profit is -250,000 IQD.', ['Net revenue 50,000'], 'About 1,200,000 more per year.'),
      report('Net profit is -250,000 IQD.', ['Net revenue 50,000'], 'About 1,200,000 more per year.')
    );
    const stuck = await runAgent({ agent, question: 'Why?', language: 'en', ctx: ctx(), callModel: model });
    expect(model.prompts[2]).toContain('These figures are not in any tool result: 1200000');
    expect(stuck.unverifiedFigures).toEqual([1200000]);
    expect(stuck.confidence).toBe('low');
  });

  it('needs the finance permission and the Enterprise feature; has no tool that changes anything', () => {
    expect(agent.permission).toBe('view_finances');
    expect(agent.feature).toBe('ai_financial_consultant');
    expect(agent.tools.some((t) => t.startsWith('propose_'))).toBe(false);
  });
});
