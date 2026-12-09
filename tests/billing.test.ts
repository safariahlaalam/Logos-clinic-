import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  BillingError,
  isBillingError,
  collections,
  invoiceTotals,
  normalizeInvoiceInput,
  normalizePaymentInput,
  receivables,
  unbilledVisits,
  type ClinicInvoice,
  type ClinicPayment,
} from '@/lib/finance/billing';

const line = (unitPriceIqd: number, quantity = 1) => ({ kind: 'consultation', description: 'Consultation', quantity, unitPriceIqd });

describe('input validation', () => {
  it('accepts a valid invoice and computes nothing it should not', () => {
    const inv = normalizeInvoiceInput({ id: 'inv-000001', patientId: 'p1', date: '2026-12-07', lines: [line(25000), { kind: 'lab', description: 'CBC', quantity: 2, unitPriceIqd: 5000 }], discountIqd: 5000 });
    expect(inv.lines).toHaveLength(2);
    expect(inv.discountIqd).toBe(5000);
  });

  it.each([
    [{ lines: [] }, /at least one line/],
    [{ lines: [line(-1)] }, /price/],
    [{ lines: [line(1000.5)] }, /price/],
    [{ lines: [line(1000, 0)] }, /quantity/],
    [{ lines: [{ ...line(1000), description: ' ' }] }, /description/],
    [{ lines: [{ ...line(1000), kind: 'spa' }] }, /unknown type/],
    [{ discountIqd: 30000 }, /Discount cannot be more/],
    [{ date: '2026-02-30' }, /date/],
    [{ id: 'x' }, /id/],
  ])('rejects %j', (patch, msg) => {
    const base = { id: 'inv-000001', patientId: 'p1', date: '2026-12-07', lines: [line(25000)], discountIqd: 0 };
    expect(() => normalizeInvoiceInput({ ...base, ...patch })).toThrow(msg as RegExp);
  });

  it('validates payments', () => {
    const p = normalizePaymentInput({ id: 'pay-000001', invoiceId: 'inv-1', amountIqd: 10000, method: 'cash', date: '2026-12-07' });
    expect(p.kind).toBe('payment');
    expect(() => normalizePaymentInput({ id: 'pay-000001', invoiceId: 'inv-1', amountIqd: 0, method: 'cash', date: '2026-12-07' })).toThrow(/above zero/);
    expect(() => normalizePaymentInput({ id: 'pay-000001', invoiceId: 'inv-1', amountIqd: 100, method: 'bitcoin', date: '2026-12-07' })).toThrow(/method/);
    expect(() => normalizePaymentInput({ id: 'pay-000001', invoiceId: 'inv-1', amountIqd: 100, method: 'cash', date: '2026-12-07', kind: 'gift' })).toThrow(/type/);
  });
});

function inv(id: string, total: number, date = '2026-12-01', extra: Partial<ClinicInvoice> = {}): ClinicInvoice {
  return {
    id,
    number: id.toUpperCase(),
    patientId: extra.patientId ?? 'p1',
    patientName: 'Ali',
    patientCode: 'LG-1',
    date,
    lines: [{ id: 'l1', kind: 'consultation', description: 'x', quantity: 1, unitPriceIqd: total }],
    discountIqd: 0,
    totalIqd: total,
    status: 'issued',
    createdAt: `${date}T09:00:00Z`,
    createdBy: 't',
    ...extra,
  };
}
function pay(invoiceId: string, amountIqd: number, date: string, kind: 'payment' | 'refund' = 'payment', method: ClinicPayment['method'] = 'cash'): ClinicPayment {
  return { id: `${invoiceId}-${kind}-${amountIqd}-${date}`, number: 'R', invoiceId, patientId: 'p1', kind, amountIqd, method, date, recordedAt: `${date}T10:00:00Z`, recordedBy: 't' };
}

describe('invoice status, receivables and collections', () => {
  it('derives unpaid / partial / paid / refunded / void', () => {
    const i = inv('a', 30000);
    expect(invoiceTotals(i, []).status).toBe('unpaid');
    expect(invoiceTotals(i, [pay('a', 10000, '2026-12-01')])).toMatchObject({ status: 'partial', balanceIqd: 20000 });
    expect(invoiceTotals(i, [pay('a', 30000, '2026-12-01')]).status).toBe('paid');
    expect(invoiceTotals(i, [pay('a', 30000, '2026-12-01'), pay('a', 30000, '2026-12-02', 'refund')]).status).toBe('refunded');
    expect(invoiceTotals({ ...i, status: 'void' }, []).balanceIqd).toBe(0);
  });

  it('ages open balances and leaves paid and void invoices out', () => {
    const invoices = [inv('a', 30000, '2026-12-01'), inv('b', 50000, '2026-10-01', { patientId: 'p2' }), inv('c', 10000, '2026-08-01'), inv('d', 9000, '2026-12-01'), inv('e', 7000, '2026-12-01', { status: 'void' })];
    const payments = [pay('a', 10000, '2026-12-02'), pay('d', 9000, '2026-12-01')];
    const r = receivables(invoices, payments, '2026-12-07');
    expect(r.totalIqd).toBe(20000 + 50000 + 10000);
    expect(r.buckets).toEqual({ '0-30': 20000, '31-60': 0, '61-90': 50000, '90+': 10000 });
    expect(r.byPatient[0]).toMatchObject({ patientId: 'p2', balanceIqd: 50000 });
    expect(r.byPatient.find((p) => p.patientId === 'p1')).toMatchObject({ balanceIqd: 30000, invoices: 2, oldestDays: 128 });
  });

  it('revenue is cash received in the period, net of refunds, by the day it was received', () => {
    const payments = [
      pay('a', 10000, '2026-11-30'),
      pay('a', 20000, '2026-12-01', 'payment', 'zaincash'),
      pay('b', 50000, '2026-12-05', 'payment', 'card'),
      pay('b', 5000, '2026-12-06', 'refund', 'card'),
    ];
    const c = collections(payments, '2026-12-01', '2026-12-31');
    expect(c).toMatchObject({ collectedIqd: 70000, refundedIqd: 5000, netIqd: 65000 });
    expect(c.byMethod.card).toBe(45000);
    expect(c.byMethod.zaincash).toBe(20000);
    expect(c.byDay.map((d) => d.date)).toEqual(['2026-12-01', '2026-12-05', '2026-12-06']);
  });

  it('lists completed visits with no invoice', () => {
    const apts = [
      { id: 'v1', patientId: 'p1', patientName: 'Ali', patientCode: 'LG-1', appointmentDate: '2026-12-01', status: 'completed', visitKind: 'consultation', feeIqd: 25000 },
      { id: 'v2', patientId: 'p1', patientName: 'Ali', patientCode: 'LG-1', appointmentDate: '2026-12-02', status: 'completed', visitKind: 'follow_up', feeIqd: 15000 },
      { id: 'v3', patientId: 'p1', patientName: 'Ali', patientCode: 'LG-1', appointmentDate: '2026-12-03', status: 'waiting', visitKind: 'consultation', feeIqd: 25000 },
      { id: 'v4', patientId: 'p1', patientName: 'Ali', patientCode: 'LG-1', appointmentDate: '2026-12-04', status: 'completed', visitKind: 'consultation', feeIqd: 25000 },
    ];
    const invoices = [inv('a', 25000, '2026-12-01', { appointmentId: 'v1' }), inv('b', 25000, '2026-12-04', { appointmentId: 'v4', status: 'void' })];
    expect(unbilledVisits(apts, invoices).map((u) => u.appointmentId)).toEqual(['v4', 'v2']);
  });
});

// ---------------------------------------------------------------- server store

describe('clinic store billing (real store, temporary data folder)', () => {
  const originalCwd = process.cwd();
  let tmp: string;
  let store: typeof import('@/lib/lan-sync-store')['lanSyncStore'];
  let patientId: string;
  let appointmentId: string;

  beforeAll(async () => {
    tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'logos-billing-'));
    process.chdir(tmp);
    delete process.env.SUPABASE_URL;
    delete process.env.LOGOS_STORAGE;
    ({ lanSyncStore: store } = await import('@/lib/lan-sync-store'));
    await store.refresh();
    const booked = await store.transaction(() =>
      store.registerPatientAndBook({ fullName: 'Test Patient', phone: '07700000001', feeIqd: 30000, appointmentDate: '2026-12-07' })
    );
    patientId = booked.patient.id;
    appointmentId = booked.appointment.id;
  });

  afterAll(() => {
    process.chdir(originalCwd);
    fs.rmSync(tmp, { recursive: true, force: true });
  });

  const invoiceInput = (id: string, extra: Record<string, unknown> = {}) =>
    normalizeInvoiceInput({ id, patientId, date: '2026-12-07', lines: [line(30000)], discountIqd: 0, ...extra });
  const paymentInput = (id: string, invoiceId: string, amountIqd: number, kind: 'payment' | 'refund' = 'payment') =>
    normalizePaymentInput({ id, invoiceId, amountIqd, kind, method: 'cash', date: '2026-12-07' });

  it('numbers invoices and receipts sequentially and is idempotent by id', async () => {
    const a = await store.transaction(() => store.createInvoice(invoiceInput('inv-test-1', { appointmentId }), 'reception'));
    expect(a.invoice.number).toBe('INV-000001');
    expect(a.invoice.patientName).toBe('Test Patient');
    const again = await store.transaction(() => store.createInvoice(invoiceInput('inv-test-1', { appointmentId }), 'reception'));
    expect(again.replayed).toBe(true);
    expect(store.getSnapshot().invoices).toHaveLength(1);

    const p = await store.transaction(() => store.recordPayment(paymentInput('pay-test-1', 'inv-test-1', 10000), 'reception'));
    expect(p.payment.number).toBe('RCPT-000001');
    const replay = await store.transaction(() => store.recordPayment(paymentInput('pay-test-1', 'inv-test-1', 10000), 'reception'));
    expect(replay.replayed).toBe(true);
    expect(store.getSnapshot().payments).toHaveLength(1);
    await expect(store.transaction(() => store.recordPayment(paymentInput('pay-test-1', 'inv-test-1', 999), 'x'))).rejects.toMatchObject({ code: 'DUPLICATE_ID' });
  });

  it('refuses to bill the same visit twice', async () => {
    await expect(store.transaction(() => store.createInvoice(invoiceInput('inv-test-2', { appointmentId }), 'x'))).rejects.toThrow(/already has an invoice/);
  });

  it('never accepts more than the open balance, nor refunds more than was paid', async () => {
    await expect(store.transaction(() => store.recordPayment(paymentInput('pay-test-2', 'inv-test-1', 20001), 'x'))).rejects.toMatchObject({ code: 'OVERPAYMENT' });
    await expect(store.transaction(() => store.recordPayment(paymentInput('ref-test-1', 'inv-test-1', 10001, 'refund'), 'x'))).rejects.toMatchObject({ code: 'REFUND_TOO_LARGE' });
    await store.transaction(() => store.recordPayment(paymentInput('pay-test-2', 'inv-test-1', 20000), 'x'));
    const i = store.getSnapshot().invoices!.find((x) => x.id === 'inv-test-1')!;
    expect(invoiceTotals(i, store.getSnapshot().payments!)).toMatchObject({ status: 'paid', balanceIqd: 0 });
  });

  it('voids only after refunds bring the paid amount to zero; payments stay on record', async () => {
    await expect(store.transaction(() => store.voidInvoice({ invoiceId: 'inv-test-1', reason: 'entered twice' }, 'dr'))).rejects.toMatchObject({ code: 'INVOICE_HAS_PAYMENTS' });
    await store.transaction(() => store.recordPayment(paymentInput('ref-test-2', 'inv-test-1', 30000, 'refund'), 'dr'));
    await store.transaction(() => store.voidInvoice({ invoiceId: 'inv-test-1', reason: 'entered twice' }, 'dr'));
    const snap = store.getSnapshot();
    expect(snap.invoices![0]).toMatchObject({ status: 'void', voidReason: 'entered twice', voidedBy: 'dr' });
    expect(snap.payments).toHaveLength(3);
    expect(collections(snap.payments!, '2026-12-01', '2026-12-31').netIqd).toBe(0);
    await expect(store.transaction(() => store.recordPayment(paymentInput('pay-test-3', 'inv-test-1', 100), 'x'))).rejects.toMatchObject({ code: 'INVOICE_VOID' });
    // the visit can be billed again once its invoice is void
    const re = await store.transaction(() => store.createInvoice(invoiceInput('inv-test-3', { appointmentId }), 'reception'));
    expect(re.invoice.number).toBe('INV-000002');
  });

  it('checks the patient and the visit', async () => {
    await expect(store.transaction(() => store.createInvoice(normalizeInvoiceInput({ id: 'inv-test-4', patientId: 'nobody', date: '2026-12-07', lines: [line(1)], discountIqd: 0 }), 'x'))).rejects.toBeInstanceOf(BillingError);
    await expect(store.transaction(() => store.createInvoice(invoiceInput('inv-test-5', { appointmentId: 'apt-of-someone-else' }), 'x'))).rejects.toThrow(/does not belong/);
  });

  it('reception sees invoices and payments but not expenses or payroll', async () => {
    const { sanitizeSnapshotForRole } = await import('@/lib/lan-sync-store');
    const snap = store.getSnapshot();
    expect(sanitizeSnapshotForRole('secretary', snap).invoices?.length).toBeGreaterThan(0);
    expect(sanitizeSnapshotForRole('secretary', snap).expenses).toEqual([]);
    expect(sanitizeSnapshotForRole('secretary', snap).payments?.length).toBeGreaterThan(0);
    expect(sanitizeSnapshotForRole('doctor', snap).invoices).toEqual(snap.invoices);
    // An older stored policy that let reception see finances no longer does.
    const old = { ...snap, accessPolicy: { ...snap.accessPolicy!, secretaryCanViewFinances: true } };
    expect(sanitizeSnapshotForRole('secretary', old).expenses).toEqual([]);
    expect(sanitizeSnapshotForRole('secretary', old).invoices?.length).toBeGreaterThan(0);
  });

  it('keeps billing data across a reload from disk', async () => {
    const before = store.getSnapshot();
    await store.refresh();
    const after = store.getSnapshot();
    expect(after.invoices).toEqual(before.invoices);
    expect(after.payments).toEqual(before.payments);
    expect(after.invoiceCounter).toBe(2);
    expect(after.paymentCounter).toBe(3);
  });

  it('copies direct cost from the price list (never from the client) and hides it from reception', async () => {
    const { sanitizeSnapshotForRole } = await import('@/lib/lan-sync-store');
    await store.transaction(() =>
      store.upsertService({ id: 'svc-test-1', name: 'Root canal', kind: 'procedure', priceIqd: 90000, directCostIqd: 15000, active: true })
    );
    await store.transaction(() =>
      store.upsertCommissionRule({ id: 'rule-test-1', practitioner: 'Dr Sara', percent: 30, basis: 'collected', kinds: [], effectiveFrom: '2026-01-01', active: true })
    );
    const raw = {
      id: 'inv-test-svc',
      patientId,
      practitioner: 'Dr Sara',
      date: '2026-12-07',
      lines: [{ kind: 'procedure', description: 'Root canal', quantity: 2, unitPriceIqd: 90000, serviceId: 'svc-test-1', directCostIqd: 1 }],
      discountIqd: 0,
    };
    const r = await store.transaction(() => store.createInvoice(normalizeInvoiceInput(raw), 'x'));
    expect(r.invoice.lines[0].directCostIqd).toBe(15000);
    expect(r.invoice.practitioner).toBe('Dr Sara');
    // Editing the price list later does not rewrite the issued invoice.
    await store.transaction(() =>
      store.upsertService({ id: 'svc-test-1', name: 'Root canal', kind: 'procedure', priceIqd: 95000, directCostIqd: 20000, active: true })
    );
    const stored = store.getSnapshot().invoices!.find((i) => i.id === 'inv-test-svc')!;
    expect(stored.lines[0].directCostIqd).toBe(15000);

    const sec = sanitizeSnapshotForRole('secretary', store.getSnapshot());
    expect(sec.services?.[0]).not.toHaveProperty('directCostIqd');
    expect(sec.services?.[0].priceIqd).toBe(95000);
    expect(sec.invoices!.find((i) => i.id === 'inv-test-svc')!.lines[0]).not.toHaveProperty('directCostIqd');
    expect(sec.commissionRules).toEqual([]);
    const doc = sanitizeSnapshotForRole('doctor', store.getSnapshot());
    expect(doc.commissionRules).toHaveLength(1);
    expect(doc.services?.[0].directCostIqd).toBe(20000);

    await expect(
      store.transaction(() => store.createInvoice(normalizeInvoiceInput({ ...raw, id: 'inv-test-bad', lines: [{ ...raw.lines[0], serviceId: 'svc-missing' }] }), 'x'))
    ).rejects.toThrow(/price list/);
    await expect(
      store.transaction(() => store.upsertService({ id: 'svc-test-2', name: 'root canal', kind: 'procedure', priceIqd: 1, directCostIqd: 0, active: true }))
    ).rejects.toThrow(/same name|already has this name/);
  });
});

describe('isBillingError', () => {
  it('recognises errors from another copy of the module', () => {
    expect(isBillingError(new BillingError('OVERPAYMENT', 'x'))).toBe(true);
    // Simulates a BillingError thrown by a different bundle's class.
    const foreign = Object.assign(new Error('x'), { name: 'BillingError', code: 'INVOICE_HAS_PAYMENTS' });
    expect(isBillingError(foreign)).toBe(true);
    expect(isBillingError(new Error('x'))).toBe(false);
    expect(isBillingError({ name: 'BillingError', code: 'X' })).toBe(false);
  });
});
