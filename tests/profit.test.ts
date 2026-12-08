import { describe, expect, it } from 'vitest';
import type { ClinicInvoice, ClinicInvoiceLine, ClinicPayment } from '@/lib/finance/billing';
import {
  normalizeCommissionRuleInput,
  normalizeServiceInput,
  ruleFor,
  type ClinicService,
  type CommissionRule,
} from '@/lib/finance/price-list';
import {
  addDays,
  allocatePayments,
  breakEven,
  commissions,
  forecast,
  leakage,
  profitStatement,
  profitability,
  simulateTwin,
  splitInteger,
  twinBaseline,
  NO_LEVERS,
  type ProfitInputs,
} from '@/lib/finance/profit';

const L = (id: string, kind: ClinicInvoiceLine['kind'], unit: number, qty = 1, extra: Partial<ClinicInvoiceLine> = {}): ClinicInvoiceLine => ({
  id,
  kind,
  description: `${kind}-${id}`,
  quantity: qty,
  unitPriceIqd: unit,
  ...extra,
});

function invoice(id: string, lines: ClinicInvoiceLine[], discount = 0, extra: Partial<ClinicInvoice> = {}): ClinicInvoice {
  const subtotal = lines.reduce((s, l) => s + l.quantity * l.unitPriceIqd, 0);
  return {
    id,
    number: id.toUpperCase(),
    patientId: 'p1',
    patientName: 'Ali',
    patientCode: 'LG-1',
    date: '2026-12-01',
    lines,
    discountIqd: discount,
    totalIqd: subtotal - discount,
    status: 'issued',
    createdAt: '2026-12-01T09:00:00Z',
    createdBy: 't',
    ...extra,
  };
}

let seq = 0;
function pay(invoiceId: string, amount: number, date: string, kind: 'payment' | 'refund' = 'payment'): ClinicPayment {
  seq += 1;
  return { id: `pay-${seq}`, number: `RCPT-${seq}`, invoiceId, patientId: 'p1', kind, amountIqd: amount, method: 'cash', date, recordedAt: `${date}T10:00:00Z`, recordedBy: 't' };
}

function rule(extra: Partial<CommissionRule>): CommissionRule {
  return { id: `r-${Math.random()}`, practitioner: 'Dr Sara', percent: 30, basis: 'collected', kinds: [], effectiveFrom: '2026-01-01', active: true, updatedAt: '2026-01-01T00:00:00Z', ...extra };
}

const empty = (patch: Partial<ProfitInputs> = {}): ProfitInputs => ({
  invoices: [],
  payments: [],
  expenses: [],
  appointments: [],
  services: [],
  rules: [],
  ...patch,
});

describe('splitInteger', () => {
  it('splits exactly, keeps the sign and never loses a dinar', () => {
    expect(splitInteger(100, [1, 1, 1])).toEqual([34, 33, 33]);
    expect(splitInteger(-100, [1, 1, 1]).reduce((s, v) => s + v, 0)).toBe(-100);
    expect(splitInteger(5, [0, 0])).toEqual([0, 0]);
    const parts = splitInteger(999_999, [3, 7, 11, 13]);
    expect(parts.reduce((s, v) => s + v, 0)).toBe(999_999);
  });
});

describe('price list and commission rules', () => {
  it('validates services and rules', () => {
    expect(normalizeServiceInput({ id: 'svc-000001', name: 'Filling', kind: 'procedure', priceIqd: 50000, directCostIqd: 8000 })).toMatchObject({ active: true, directCostIqd: 8000 });
    expect(() => normalizeServiceInput({ id: 'svc-000001', name: '', kind: 'procedure', priceIqd: 1 })).toThrow(/name/);
    expect(() => normalizeServiceInput({ id: 'svc-000001', name: 'x', kind: 'procedure', priceIqd: 1.5 })).toThrow(/Price/);
    expect(normalizeCommissionRuleInput({ id: 'rule-000001', practitioner: ' Dr  Sara ', percent: 12.5, effectiveFrom: '2026-01-01' })).toMatchObject({ practitioner: 'Dr Sara', basis: 'collected', kinds: [] });
    expect(() => normalizeCommissionRuleInput({ id: 'rule-000001', practitioner: 'x', percent: 101, effectiveFrom: '2026-01-01' })).toThrow(/Percent/);
    expect(() => normalizeCommissionRuleInput({ id: 'rule-000001', practitioner: 'x', percent: 12.55, effectiveFrom: '2026-01-01' })).toThrow(/Percent/);
    expect(() => normalizeCommissionRuleInput({ id: 'rule-000001', practitioner: 'x', percent: 10, kinds: ['spa'], effectiveFrom: '2026-01-01' })).toThrow(/type/);
  });

  it('picks the rule by doctor, date and specificity', () => {
    const rules = [
      rule({ id: 'all-old', percent: 30, effectiveFrom: '2026-01-01' }),
      rule({ id: 'all-new', percent: 35, effectiveFrom: '2026-06-01' }),
      rule({ id: 'proc', percent: 40, kinds: ['procedure'], effectiveFrom: '2026-01-01' }),
      rule({ id: 'off', percent: 90, effectiveFrom: '2026-07-01', active: false }),
    ];
    expect(ruleFor(rules, 'dr sara', 'consultation', '2026-03-01')?.id).toBe('all-old');
    expect(ruleFor(rules, 'Dr Sara', 'consultation', '2026-08-01')?.id).toBe('all-new');
    expect(ruleFor(rules, 'Dr Sara', 'procedure', '2026-08-01')?.id).toBe('proc');
    expect(ruleFor(rules, 'Dr Omar', 'consultation', '2026-08-01')).toBeUndefined();
    expect(ruleFor(rules, undefined, 'consultation', '2026-08-01')).toBeUndefined();
    expect(ruleFor(rules, 'Dr Sara', 'consultation', '2025-12-31')).toBeUndefined();
  });
});

describe('allocation and net profit', () => {
  // 50,000 procedure (cost 10,000) + 30,000 consultation, 8,000 discount => total 72,000.
  const inv = invoice('inv-a', [L('l1', 'procedure', 50000, 1, { directCostIqd: 10000, serviceId: 'svc-p' }), L('l2', 'consultation', 30000)], 8000, { practitioner: 'Dr Sara' });
  const rules = [rule({ percent: 20 }), rule({ id: 'p', percent: 50, kinds: ['procedure'], basis: 'collected_after_costs' })];

  it('splits each payment across lines and keeps totals exact', () => {
    const payments = [pay('inv-a', 72000, '2026-12-02')];
    const rows = allocatePayments([inv], payments, rules);
    expect(rows.reduce((s, r) => s + r.revenueIqd, 0)).toBe(72000);
    const proc = rows.find((r) => r.kind === 'procedure')!;
    const cons = rows.find((r) => r.kind === 'consultation')!;
    // discount 8,000 split 5:3 => procedure 45,000, consultation 27,000
    expect(proc.revenueIqd).toBe(45000);
    expect(cons.revenueIqd).toBe(27000);
    expect(proc.directCostIqd).toBe(10000);
    expect(proc.commissionIqd).toBe(Math.round((45000 - 10000) * 0.5));
    expect(cons.commissionIqd).toBe(5400);
  });

  it('a partial payment carries a proportional share of cost; a refund reverses it', () => {
    const half = allocatePayments([inv], [pay('inv-a', 36000, '2026-12-02')], rules);
    expect(half.find((r) => r.kind === 'procedure')!.directCostIqd).toBe(5000);
    const both = allocatePayments([inv], [pay('inv-a', 72000, '2026-12-02'), pay('inv-a', 72000, '2026-12-03', 'refund')], rules);
    const sum = (k: 'revenueIqd' | 'directCostIqd' | 'commissionIqd') => both.reduce((s, r) => s + r[k], 0);
    expect(sum('revenueIqd')).toBe(0);
    expect(sum('directCostIqd')).toBe(0);
    expect(sum('commissionIqd')).toBe(0);
  });

  it('net profit = collected - refunds - direct - commission - expenses, by date', () => {
    const inputs = empty({
      invoices: [inv],
      payments: [pay('inv-a', 72000, '2026-12-02'), pay('inv-a', 2000, '2026-12-20', 'refund')],
      expenses: [
        { id: 'e1', title: 'Rent', category: 'rent', amount: 20000, date: '2026-12-05' },
        { id: 'e2', title: 'Old', category: 'rent', amount: 99999, date: '2026-11-05' },
      ],
      rules,
    });
    const s = profitStatement(inputs, '2026-12-01', '2026-12-31');
    expect(s.collectedIqd).toBe(72000);
    expect(s.refundsIqd).toBe(2000);
    expect(s.netRevenueIqd).toBe(70000);
    expect(s.operatingExpensesIqd).toBe(20000);
    expect(s.netProfitIqd).toBe(s.netRevenueIqd - s.directCostIqd - s.commissionIqd - 20000);
    expect(s.marginPct).toBe(Math.round((s.netProfitIqd / 70000) * 100));
    // Only the first payment falls in the first half of the month.
    expect(profitStatement(inputs, '2026-12-01', '2026-12-10').refundsIqd).toBe(0);
  });

  it('adds payroll only when salaries are not recorded as expenses', () => {
    const base = empty({ monthlyPayrollIqd: 300000 });
    expect(profitStatement(base, '2026-12-01', '2026-12-30').payrollAccrualIqd).toBe(300000);
    const withSalary = empty({ monthlyPayrollIqd: 300000, expenses: [{ id: 's', title: 'Salary', category: 'salaries', amount: 250000, date: '2026-12-28' }] });
    const s = profitStatement(withSalary, '2026-12-01', '2026-12-30');
    expect(s.payrollAccrualIqd).toBe(0);
    expect(s.netProfitIqd).toBe(-250000);
  });

  it('groups profitability and commissions', () => {
    const other = invoice('inv-b', [L('l1', 'consultation', 20000)], 0, { practitioner: 'Dr Omar' });
    const rows = allocatePayments([inv, other], [pay('inv-a', 72000, '2026-12-02'), pay('inv-b', 20000, '2026-12-02')], rules);
    const byDoc = profitability(rows, 'practitioner');
    expect(byDoc.map((r) => r.label).sort()).toEqual(['Dr Omar', 'Dr Sara']);
    const svc: ClinicService[] = [{ id: 'svc-p', name: 'Root canal', kind: 'procedure', priceIqd: 50000, directCostIqd: 10000, active: true, updatedAt: '' }];
    expect(profitability(rows, 'service', svc).find((r) => r.key === 'svc-p')?.label).toBe('Root canal');
    const c = commissions(rows);
    expect(c.find((x) => x.practitioner === 'Dr Omar')?.commissionIqd).toBe(0);
    expect(c.find((x) => x.practitioner === 'Dr Sara')?.commissionIqd).toBe(17500 + 5400);
  });
});

describe('leakage', () => {
  it('finds unbilled visits, below-cost and below-list lines, big discounts, old balances, refunds and voids', () => {
    const svc: ClinicService[] = [{ id: 'svc-x', name: 'X-ray', kind: 'radiology', priceIqd: 30000, directCostIqd: 12000, active: true, updatedAt: '' }];
    const invoices = [
      invoice('inv-cheap', [L('l1', 'radiology', 10000, 1, { serviceId: 'svc-x', directCostIqd: 12000 })], 0, { date: '2026-12-03' }),
      invoice('inv-disc', [L('l1', 'consultation', 50000)], 15000, { date: '2026-12-04', appointmentId: 'apt-2' }),
      invoice('inv-old', [L('l1', 'consultation', 40000)], 0, { date: '2026-09-01' }),
      invoice('inv-void', [L('l1', 'consultation', 5000)], 0, { date: '2026-12-05', status: 'void', voidReason: 'typo' }),
    ];
    const appointments = [
      { id: 'apt-1', patientId: 'p1', patientName: 'Ali', patientCode: 'LG-1', appointmentDate: '2026-12-02', status: 'completed', visitKind: 'consultation', feeIqd: 25000 },
      { id: 'apt-2', patientId: 'p1', patientName: 'Ali', patientCode: 'LG-1', appointmentDate: '2026-12-04', status: 'completed', visitKind: 'consultation', feeIqd: 50000 },
      { id: 'apt-3', patientId: 'p1', patientName: 'Ali', patientCode: 'LG-1', appointmentDate: '2026-12-04', status: 'cancelled', visitKind: 'consultation', feeIqd: 50000 },
    ];
    const payments = [pay('inv-disc', 35000, '2026-12-04'), pay('inv-disc', 5000, '2026-12-06', 'refund')];
    const flags = leakage(empty({ invoices, payments, appointments, services: svc }), '2026-12-01', '2026-12-31', '2026-12-07');
    const by = Object.fromEntries(flags.map((f) => [f.kind, f]));
    expect(by.unbilled_visits.valueIqd).toBe(25000);
    expect(by.below_cost.valueIqd).toBe(2000);
    expect(by.below_list_price.valueIqd).toBe(20000);
    expect(by.high_discount.valueIqd).toBe(15000);
    expect(by.billed_below_booking.valueIqd).toBe(15000);
    expect(by.old_receivables.valueIqd).toBe(40000);
    expect(by.refunds.valueIqd).toBe(5000);
    expect(by.voided_invoices.count).toBe(1);
    expect(flags[0].severity).toBe('high');
  });
});

describe('forecast, break-even and digital twin', () => {
  // 8 weeks of history: 100,000 collected every weekday except Friday (0).
  const asOf = '2026-12-07';
  const invoices: ClinicInvoice[] = [];
  const payments: ClinicPayment[] = [];
  for (let d = 55; d >= 0; d--) {
    const date = addDays(asOf, -d);
    if (new Date(`${date}T00:00:00Z`).getUTCDay() === 5) continue;
    const id = `inv-${date}`;
    invoices.push(invoice(id, [L('l1', 'consultation', 100000, 1, { directCostIqd: 10000 })], 0, { date }));
    payments.push(pay(id, 100000, date));
  }
  const expenses = [
    { id: 'rent1', title: 'Rent', category: 'rent', amount: 1_000_000, date: addDays(asOf, -50) },
    { id: 'rent2', title: 'Rent', category: 'rent', amount: 1_000_000, date: addDays(asOf, -20) },
  ];
  const inputs = empty({ invoices, payments, expenses });

  it('projects from weekday averages with a range and confidence', () => {
    const f = forecast(inputs, asOf);
    expect(f.weekdayAverageIqd[5]).toBe(0);
    expect(f.weekdayAverageIqd[1]).toBe(100000);
    const h30 = f.horizons[0];
    // 30 days ahead contain 4 or 5 Fridays.
    expect([2500000, 2600000]).toContain(h30.revenueIqd);
    expect(h30.lowIqd).toBeLessThanOrEqual(h30.revenueIqd);
    expect(h30.highIqd).toBeGreaterThanOrEqual(h30.revenueIqd);
    expect(h30.variableCostIqd).toBe(Math.round(h30.revenueIqd * 0.1));
    expect(f.horizons.map((h) => h.days)).toEqual([30, 60, 90]);
    expect(['medium', 'high']).toContain(f.confidence);
  });

  it('gives a weekly series that joins actual weeks to the projection', () => {
    const f = forecast(inputs, asOf);
    const past = f.weekly.filter((w) => w.actualIqd !== null);
    const future = f.weekly.filter((w) => w.actualIqd === null);
    expect(future).toHaveLength(13);
    // Six paying days a week at 100,000 (Fridays closed).
    expect(past.slice(1).every((w) => w.actualIqd === 600000)).toBe(true);
    expect(future.every((w) => w.forecastIqd === 600000)).toBe(true);
    expect(future.every((w) => (w.lowIqd ?? 0) <= 600000 && (w.highIqd ?? 0) >= 600000)).toBe(true);
    // The last actual week starts the projection line so the two connect.
    expect(past[past.length - 1].forecastIqd).toBe(past[past.length - 1].actualIqd);
    expect(future[0].start).toBe(addDays(asOf, 1));
    expect(forecast(empty(), asOf).weekly.filter((w) => w.actualIqd !== null)).toHaveLength(0);
  });

  it('says when there is not enough history', () => {
    expect(forecast(empty(), asOf).confidence).toBe('insufficient');
    expect(forecast(empty(), asOf).horizons[0].revenueIqd).toBe(0);
  });

  it('computes break-even visits and revenue', () => {
    const b = breakEven(inputs, asOf);
    expect(b.revenuePerVisitIqd).toBe(100000);
    expect(b.contributionPerVisitIqd).toBe(90000);
    expect(b.fixedMonthlyIqd).toBe(Math.round((2_000_000 / 56) * 30));
    expect(b.visitsNeededPerMonth).toBe(Math.ceil(b.fixedMonthlyIqd / 90000));
    expect(b.revenueNeededPerMonthIqd).toBe(Math.ceil(b.fixedMonthlyIqd / 0.9));
    expect(b.thisMonth.paidVisits).toBeGreaterThan(0);
  });

  it('twin: no levers = no change; drivers add up to the total change', () => {
    const base = twinBaseline(inputs, asOf);
    expect(simulateTwin(base, NO_LEVERS).deltaIqd).toBe(0);
    const r = simulateTwin(base, { ...NO_LEVERS, pricePct: 10, visitsPct: 20, fixedDeltaIqd: 500000 });
    expect(r.drivers.reduce((s, d) => s + d.deltaIqd, 0)).toBe(r.deltaIqd);
    expect(r.drivers.find((d) => d.lever === 'fixedDeltaIqd')?.deltaIqd).toBe(-500000);
    expect(r.scenario.revenueIqd).toBeGreaterThan(r.baseline.revenueIqd);
  });
});

describe('short history', () => {
  it('never stretches one monthly bill into 30x and refuses to forecast from a few days', () => {
    const asOf = '2026-12-07';
    const inputs = empty({
      invoices: [invoice('inv-1', [L('l1', 'consultation', 120000)], 0, { date: asOf })],
      payments: [pay('inv-1', 120000, asOf)],
      expenses: [{ id: 'rent', title: 'Rent', category: 'rent', amount: 50000, date: asOf }],
    });
    expect(breakEven(inputs, asOf).fixedMonthlyIqd).toBe(50000);
    expect(twinBaseline(inputs, asOf).fixedMonthlyIqd).toBe(50000);
    const f = forecast(inputs, asOf);
    expect(f.confidence).toBe('insufficient');
    expect(f.horizons[0].expensesIqd).toBe(50000);
  });
});
