import { describe, expect, it } from 'vitest';
import { change, clinicOverview, medianWait, noShowRate, todayVisits, visitsDone } from '@/lib/overview/overview';
import { profitStatement } from '@/lib/finance/profit';
import { profitInputsFrom } from '@/lib/ai/executive-tools';
import type { ClinicSyncSnapshot } from '@/lib/lan-sync-store';
import type { ClinicInvoice, ClinicPayment } from '@/lib/finance/billing';

const TODAY = '2026-12-08';
type Apt = ClinicSyncSnapshot['appointments'][number];

let n = 0;
function apt(date: string, status: string, over: Partial<Apt> = {}): Apt {
  n++;
  return {
    id: `apt-${n}`,
    patientId: `p${n}`,
    patientName: 'Hidden Name',
    patientCode: `LG-${n}`,
    appointmentDate: date,
    scheduledTime: '10:00',
    status,
    queueNumber: n,
    visitKind: 'new',
    feeIqd: 25000,
    ...over,
  } as unknown as Apt;
}
const waited = (date: string, minutes: number) =>
  apt(date, 'completed', { arrivedAt: `${date}T09:00:00.000Z`, consultStartedAt: new Date(Date.parse(`${date}T09:00:00.000Z`) + minutes * 60000).toISOString(), consultEndedAt: `${date}T11:00:00.000Z` });

function invoice(id: string, date: string, total: number): ClinicInvoice {
  return {
    id,
    number: `INV-${id}`,
    patientId: 'p1',
    patientName: 'Hidden Name',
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

function snapshot(over: Partial<ClinicSyncSnapshot> = {}): ClinicSyncSnapshot {
  return {
    invoices: [invoice('a1', '2026-11-03', 50000), invoice('b1', '2026-12-03', 80000), invoice('b2', '2026-12-04', 40000)],
    payments: [pay('r1', 'a1', '2026-11-03', 50000), pay('r2', 'b1', '2026-12-03', 80000)],
    expenses: [{ id: 'e1', title: 'Rent', category: 'rent', amount: 30000, date: '2026-12-01' }],
    staffPayroll: [],
    appointments: [],
    services: [],
    commissionRules: [],
    patients: [],
    ...over,
  } as unknown as ClinicSyncSnapshot;
}

describe('change between two periods', () => {
  it('gives a whole percent only when both sides exist and the base is not 0', () => {
    expect(change(120, 100).pct).toBe(20);
    expect(change(50, 100).pct).toBe(-50);
    expect(change(10, 0).pct).toBeNull();
    expect(change(null, 100).pct).toBeNull();
    expect(change(-50, -100).pct).toBe(50);
  });
});

describe('visits, waits and no-shows', () => {
  it('needs at least 5 waits for a median, and ignores impossible waits', () => {
    const four = [10, 20, 30, 40].map((m) => waited('2026-12-02', m));
    expect(medianWait(four, ['2026-12-01', TODAY])).toBeNull();
    const five = [...four, waited('2026-12-03', 50), waited('2026-12-03', -5), waited('2026-12-03', 400)];
    expect(medianWait(five, ['2026-12-01', TODAY])).toBe(30);
    // Outside the range: not counted.
    expect(medianWait(five, ['2026-11-01', '2026-11-30'])).toBeNull();
  });

  it('counts finished visits by business day and the no-show rate from settled bookings only', () => {
    const list = [
      apt('2026-12-02', 'completed'),
      apt('2026-12-02', 'completed', { shiftDate: '2026-11-30' }), // overnight shift belongs to November 30
      apt('2026-12-03', 'cancelled'),
    ];
    expect(visitsDone(list, ['2026-12-01', TODAY])).toBe(1);
    expect(visitsDone(list, ['2026-11-01', '2026-11-30'])).toBe(1);

    const booked = (status: string, date = '2026-12-02', extra: Partial<Apt> = {}) => apt(date, status, { bookedAt: '2026-11-20T09:00:00Z', ...extra });
    const nine = [...Array.from({ length: 7 }, () => booked('completed', '2026-12-02', { arrivedAt: '2026-12-02T09:00:00Z' })), booked('no_show'), booked('scheduled')];
    // 9 settled (the old unmarked booking counts as missed): below 10, no rate.
    expect(noShowRate(nine, ['2026-12-01', TODAY], TODAY)).toBeNull();
    const ten = [...nine, booked('no_show'), booked('scheduled', '2026-12-20')]; // the future booking is not settled
    expect(noShowRate(ten, ['2026-12-01', '2026-12-31'], TODAY)).toBe(30);
  });

  it("counts today's list without cancelled or postponed bookings", () => {
    const t = todayVisits(
      [
        apt(TODAY, 'scheduled'),
        apt(TODAY, 'waiting', { arrivedAt: `${TODAY}T08:00:00Z` }),
        apt(TODAY, 'in_consultation'),
        apt(TODAY, 'completed'),
        apt(TODAY, 'no_show'),
        apt(TODAY, 'cancelled'),
        apt(TODAY, 'postponed'),
        apt('2026-12-09', 'scheduled'),
      ],
      TODAY
    );
    expect(t).toEqual({ booked: 5, waiting: 1, inConsultation: 1, completed: 1, noShows: 1, cancelled: 2 });
  });
});

describe('clinic overview', () => {
  it('has no money part at all for roles that may not see finances', () => {
    const o = clinicOverview(snapshot(), TODAY, { canViewFinances: false });
    expect(o.money).toBeUndefined();
    expect(JSON.stringify(o)).not.toMatch(/Iqd/);
  });

  it('takes collected cash and net profit from the profit engine, month to date against the same days of last month', () => {
    const s = snapshot();
    const o = clinicOverview(s, TODAY, { canViewFinances: true });
    const inputs = profitInputsFrom(s);
    expect(o.period).toEqual({ current: ['2026-12-01', TODAY], previous: ['2026-11-01', TODAY.replace('-12-', '-11-')] });
    expect(o.money!.collected).toEqual({ now: 80000, before: 50000, pct: 60 });
    expect(o.money!.netProfit.now).toBe(profitStatement(inputs, '2026-12-01', TODAY).netProfitIqd);
    // The unpaid December invoice is a receivable, never collected cash.
    expect(o.money!.receivables.totalIqd).toBe(40000);
    expect(o.money!.receivables.count).toBe(1);
  });

  it('shows no forecast or break-even with under 14 days of history, rather than a guess', () => {
    const o = clinicOverview(snapshot({ invoices: [invoice('x', '2026-12-07', 1000)], payments: [pay('y', 'x', '2026-12-07', 1000)] }), TODAY, { canViewFinances: true });
    expect(o.money!.forecast30).toBeNull();
    expect(o.money!.breakEven).toBeNull();
  });

  it('shows no break-even when no expenses or salaries are recorded, instead of "reached at 0"', () => {
    const many = Array.from({ length: 30 }, (_, i) => {
      const d = `2026-11-${String(i + 1).padStart(2, '0')}`;
      return { inv: invoice(`m${i}`, d, 10000), pay: pay(`q${i}`, `m${i}`, d, 10000) };
    });
    const o = clinicOverview(snapshot({ invoices: many.map((x) => x.inv), payments: many.map((x) => x.pay), expenses: [] }), TODAY, { canViewFinances: true });
    expect(o.money!.noFixedCosts).toBe(true);
    expect(o.money!.breakEven).toBeNull();
    const withRent = clinicOverview(snapshot({ invoices: many.map((x) => x.inv), payments: many.map((x) => x.pay) }), TODAY, { canViewFinances: true });
    expect(withRent.money!.noFixedCosts).toBe(false);
    expect(withRent.money!.breakEven).not.toBeNull();
  });

  it('counts open monitoring alerts, critical ones apart, and completed visits without an invoice', () => {
    const notif = (id: string, status: string, severity: string) => ({ id, status, severity, readBy: [] });
    const o = clinicOverview(
      snapshot({
        monitoring: { notifications: [notif('a', 'open', 'critical'), notif('b', 'open', 'warning'), notif('c', 'dismissed', 'critical'), notif('d', 'resolved', 'warning')] },
        appointments: [apt('2026-12-02', 'completed')],
      } as unknown as Partial<ClinicSyncSnapshot>),
      TODAY,
      { canViewFinances: true }
    );
    expect(o.alerts).toEqual({ open: 2, critical: 1 });
    expect(o.money!.unbilledVisits).toBe(1);
  });

  it('never carries patient names or codes', () => {
    const o = clinicOverview(snapshot({ appointments: [apt(TODAY, 'waiting'), apt('2026-12-02', 'completed')] }), TODAY, { canViewFinances: true });
    expect(JSON.stringify(o)).not.toMatch(/Hidden Name|LG-/);
  });
});
