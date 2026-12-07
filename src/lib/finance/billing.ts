// Clinic billing: invoices, payments, refunds, receivables and collected revenue.
// Pure functions (no I/O) shared by the server store, the API and the UI.
//
// Rules:
// * Amounts are whole IQD. An invoice total = sum(lines) - discount, never < 0.
// * Payments are append-only. A mistake is corrected with a refund entry.
// * A payment can never exceed the invoice's open balance; a refund can never
//   exceed what was actually paid on that invoice.
// * An invoice can be voided only when nothing is left paid on it (refund first).
// * Revenue = money actually collected (payments - refunds) on the day received.
//   Unpaid or partly paid invoices are receivables, never revenue.

export type InvoiceLineKind = 'consultation' | 'follow_up' | 'procedure' | 'lab' | 'radiology' | 'medication' | 'other';
export type PaymentMethod = 'cash' | 'card' | 'zaincash' | 'qicard' | 'bank_transfer' | 'other';

export interface ClinicInvoiceLine {
  id: string;
  kind: InvoiceLineKind;
  description: string;
  quantity: number;
  unitPriceIqd: number;
  /** Price-list service this line came from (optional). */
  serviceId?: string;
  /**
   * Direct cost per unit (materials, lab fees) copied from the price list when
   * the invoice was issued, so later price-list edits never rewrite history.
   * Set by the server only; hidden from roles without view_finances.
   */
  directCostIqd?: number;
}

export interface ClinicInvoice {
  id: string;
  /** Human number, sequential per clinic: INV-000001. */
  number: string;
  patientId: string;
  patientName: string;
  patientCode: string;
  appointmentId?: string;
  /** Doctor/practitioner credited for commission and profitability (optional). */
  practitioner?: string;
  /** Service date, YYYY-MM-DD. */
  date: string;
  lines: ClinicInvoiceLine[];
  discountIqd: number;
  /** Stored at creation: sum(lines) - discount. */
  totalIqd: number;
  status: 'issued' | 'void';
  notes?: string;
  createdAt: string;
  createdBy: string;
  voidedAt?: string;
  voidedBy?: string;
  voidReason?: string;
}

export interface ClinicPayment {
  id: string;
  /** Human number, sequential per clinic: RCPT-000001. */
  number: string;
  invoiceId: string;
  patientId: string;
  kind: 'payment' | 'refund';
  /** Always positive; refunds are subtracted. */
  amountIqd: number;
  method: PaymentMethod;
  /** Day the money changed hands, YYYY-MM-DD. */
  date: string;
  reference?: string;
  note?: string;
  recordedAt: string;
  recordedBy: string;
}

export type InvoicePaymentStatus = 'unpaid' | 'partial' | 'paid' | 'refunded' | 'void';

export interface InvoiceTotals {
  subtotalIqd: number;
  discountIqd: number;
  totalIqd: number;
  paidIqd: number;
  refundedIqd: number;
  /** paid - refunded */
  netPaidIqd: number;
  /** total - netPaid (0 for void invoices) */
  balanceIqd: number;
  status: InvoicePaymentStatus;
}

export class BillingError extends Error {
  constructor(
    readonly code:
      | 'INVALID_INVOICE'
      | 'INVALID_PAYMENT'
      | 'INVOICE_NOT_FOUND'
      | 'INVOICE_VOID'
      | 'OVERPAYMENT'
      | 'REFUND_TOO_LARGE'
      | 'INVOICE_HAS_PAYMENTS'
      | 'PATIENT_NOT_FOUND'
      | 'DUPLICATE_ID',
    message: string
  ) {
    super(message);
    this.name = 'BillingError';
  }
}

/**
 * True for a BillingError even when it was thrown by another bundle's copy of
 * this module (the store singleton is shared across Next.js route bundles, so
 * `instanceof` alone is not reliable).
 */
export function isBillingError(err: unknown): err is BillingError {
  return (
    err instanceof BillingError ||
    (err instanceof Error && err.name === 'BillingError' && typeof (err as { code?: unknown }).code === 'string')
  );
}

export const LINE_KINDS: readonly InvoiceLineKind[] = ['consultation', 'follow_up', 'procedure', 'lab', 'radiology', 'medication', 'other'];
export const PAYMENT_METHODS: readonly PaymentMethod[] = ['cash', 'card', 'zaincash', 'qicard', 'bank_transfer', 'other'];

export const MAX_AMOUNT = 1_000_000_000; // 1 billion IQD per line / payment
const MAX_LINES = 50;
export const ID_RE = /^[A-Za-z0-9_-]{6,80}$/;
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

export function text(value: unknown, max: number): string {
  return String(value ?? '')
    .replace(/[\u0000-\u001f]+/g, ' ')
    .trim()
    .slice(0, max);
}

export function wholeIqd(value: unknown, max = MAX_AMOUNT): number | null {
  const n = Number(value);
  if (!Number.isFinite(n) || n < 0 || n > max || Math.round(n) !== n) return null;
  return n;
}

export function validDate(value: unknown): string | null {
  const s = String(value ?? '').slice(0, 10);
  if (!DATE_RE.test(s)) return null;
  const d = new Date(`${s}T00:00:00Z`);
  return Number.isNaN(d.getTime()) || d.toISOString().slice(0, 10) !== s ? null : s;
}

export function formatDocNumber(prefix: 'INV' | 'RCPT', n: number): string {
  return `${prefix}-${String(n).padStart(6, '0')}`;
}

export interface InvoiceInput {
  id: string;
  patientId: string;
  appointmentId?: string;
  practitioner?: string;
  date: string;
  lines: ClinicInvoiceLine[];
  discountIqd: number;
  notes?: string;
}

/** Validates an invoice request from a client. Throws BillingError('INVALID_INVOICE'). */
export function normalizeInvoiceInput(raw: unknown): InvoiceInput {
  const bad = (msg: string): never => {
    throw new BillingError('INVALID_INVOICE', msg);
  };
  if (!raw || typeof raw !== 'object') bad('Invoice data is missing.');
  const r = raw as Record<string, unknown>;
  const id = text(r.id, 80);
  if (!ID_RE.test(id)) bad('Invoice id is invalid.');
  const patientId = text(r.patientId, 80);
  if (!patientId) bad('Choose a patient.');
  const date = validDate(r.date) ?? bad('Invoice date is invalid.');
  if (!Array.isArray(r.lines) || r.lines.length === 0) bad('Add at least one line.');
  const rawLines = r.lines as unknown[];
  if (rawLines.length > MAX_LINES) bad(`At most ${MAX_LINES} lines.`);
  const lines: ClinicInvoiceLine[] = rawLines.map((l, i) => {
    const o = (l ?? {}) as Record<string, unknown>;
    const kind = String(o.kind ?? 'other') as InvoiceLineKind;
    const description = text(o.description, 160);
    const quantity = Number(o.quantity ?? 1);
    const unit = wholeIqd(o.unitPriceIqd);
    if (!LINE_KINDS.includes(kind)) bad(`Line ${i + 1}: unknown type.`);
    if (!description) bad(`Line ${i + 1}: description is required.`);
    if (!Number.isInteger(quantity) || quantity < 1 || quantity > 1000) bad(`Line ${i + 1}: quantity must be 1-1000.`);
    if (unit === null) bad(`Line ${i + 1}: price must be a whole, non-negative IQD amount.`);
    const serviceId = text(o.serviceId, 80) || undefined;
    // directCostIqd is never taken from the client: the server fills it from the price list.
    return { id: text(o.id, 40) || `ln-${i + 1}`, kind, description, quantity, unitPriceIqd: unit as number, ...(serviceId ? { serviceId } : {}) };
  });
  const subtotal = lines.reduce((s, l) => s + l.quantity * l.unitPriceIqd, 0);
  if (subtotal > MAX_AMOUNT) bad('Invoice total is too large.');
  const discount = wholeIqd(r.discountIqd ?? 0) ?? bad('Discount must be a whole, non-negative IQD amount.');
  if (discount > subtotal) bad('Discount cannot be more than the invoice subtotal.');
  const appointmentId = text(r.appointmentId, 80) || undefined;
  const practitioner = text(r.practitioner, 60) || undefined;
  return { id, patientId, appointmentId, practitioner, date, lines, discountIqd: discount, notes: text(r.notes, 500) || undefined };
}

export interface PaymentInput {
  id: string;
  invoiceId: string;
  kind: 'payment' | 'refund';
  amountIqd: number;
  method: PaymentMethod;
  date: string;
  reference?: string;
  note?: string;
}

/** Validates a payment or refund request. Throws BillingError('INVALID_PAYMENT'). */
export function normalizePaymentInput(raw: unknown): PaymentInput {
  const bad = (msg: string): never => {
    throw new BillingError('INVALID_PAYMENT', msg);
  };
  if (!raw || typeof raw !== 'object') bad('Payment data is missing.');
  const r = raw as Record<string, unknown>;
  const id = text(r.id, 80);
  if (!ID_RE.test(id)) bad('Payment id is invalid.');
  const invoiceId = text(r.invoiceId, 80);
  if (!invoiceId) bad('Invoice is required.');
  const kind = r.kind === 'refund' ? 'refund' : r.kind === 'payment' || r.kind === undefined ? 'payment' : bad('Unknown payment type.');
  const amount = wholeIqd(r.amountIqd);
  if (amount === null || amount <= 0) bad('Amount must be a whole IQD amount above zero.');
  const method = String(r.method ?? '') as PaymentMethod;
  if (!PAYMENT_METHODS.includes(method)) bad('Choose a payment method.');
  const date = validDate(r.date) ?? bad('Payment date is invalid.');
  return {
    id,
    invoiceId,
    kind,
    amountIqd: amount as number,
    method,
    date,
    reference: text(r.reference, 120) || undefined,
    note: text(r.note, 300) || undefined,
  };
}

export function invoiceSubtotal(lines: ClinicInvoiceLine[]): number {
  return lines.reduce((s, l) => s + l.quantity * l.unitPriceIqd, 0);
}

export function invoiceTotals(invoice: ClinicInvoice, payments: ClinicPayment[]): InvoiceTotals {
  const mine = payments.filter((p) => p.invoiceId === invoice.id);
  const paid = mine.filter((p) => p.kind === 'payment').reduce((s, p) => s + p.amountIqd, 0);
  const refunded = mine.filter((p) => p.kind === 'refund').reduce((s, p) => s + p.amountIqd, 0);
  const netPaid = paid - refunded;
  const subtotal = invoiceSubtotal(invoice.lines);
  const total = invoice.totalIqd;
  const isVoid = invoice.status === 'void';
  const balance = isVoid ? 0 : Math.max(0, total - netPaid);
  let status: InvoicePaymentStatus;
  if (isVoid) status = 'void';
  else if (netPaid <= 0 && refunded > 0) status = 'refunded';
  else if (netPaid <= 0) status = total === 0 ? 'paid' : 'unpaid';
  else if (netPaid >= total) status = 'paid';
  else status = 'partial';
  return { subtotalIqd: subtotal, discountIqd: invoice.discountIqd, totalIqd: total, paidIqd: paid, refundedIqd: refunded, netPaidIqd: netPaid, balanceIqd: balance, status };
}

/** Checks a payment/refund against the invoice as it stands now. Throws BillingError. */
export function assertPaymentAllowed(input: PaymentInput, invoice: ClinicInvoice | undefined, payments: ClinicPayment[]): void {
  if (!invoice) throw new BillingError('INVOICE_NOT_FOUND', 'Invoice not found.');
  if (invoice.status === 'void') throw new BillingError('INVOICE_VOID', 'This invoice is void.');
  const t = invoiceTotals(invoice, payments);
  if (input.kind === 'payment' && input.amountIqd > t.balanceIqd) {
    throw new BillingError('OVERPAYMENT', `The open balance is ${t.balanceIqd} IQD; the payment cannot be more.`);
  }
  if (input.kind === 'refund' && input.amountIqd > t.netPaidIqd) {
    throw new BillingError('REFUND_TOO_LARGE', `Only ${t.netPaidIqd} IQD was paid on this invoice; the refund cannot be more.`);
  }
}

// ------------------------------------------------------------------ reports

export interface ReceivableRow {
  invoiceId: string;
  number: string;
  patientId: string;
  patientName: string;
  patientCode: string;
  date: string;
  totalIqd: number;
  netPaidIqd: number;
  balanceIqd: number;
  ageDays: number;
  bucket: '0-30' | '31-60' | '61-90' | '90+';
}

export interface ReceivablesSummary {
  totalIqd: number;
  count: number;
  buckets: Record<ReceivableRow['bucket'], number>;
  byPatient: Array<{ patientId: string; patientName: string; patientCode: string; balanceIqd: number; invoices: number; oldestDays: number }>;
  rows: ReceivableRow[];
}

function daysBetween(fromIso: string, toIso: string): number {
  const a = Date.parse(`${fromIso}T00:00:00Z`);
  const b = Date.parse(`${toIso}T00:00:00Z`);
  return Math.max(0, Math.floor((b - a) / 86_400_000));
}

/** Open balances (issued, not fully paid) as of a date, with aging. */
export function receivables(invoices: ClinicInvoice[], payments: ClinicPayment[], asOf: string): ReceivablesSummary {
  const rows: ReceivableRow[] = [];
  for (const inv of invoices) {
    if (inv.status === 'void' || inv.date > asOf) continue;
    const t = invoiceTotals(inv, payments);
    if (t.balanceIqd <= 0) continue;
    const age = daysBetween(inv.date, asOf);
    rows.push({
      invoiceId: inv.id,
      number: inv.number,
      patientId: inv.patientId,
      patientName: inv.patientName,
      patientCode: inv.patientCode,
      date: inv.date,
      totalIqd: t.totalIqd,
      netPaidIqd: t.netPaidIqd,
      balanceIqd: t.balanceIqd,
      ageDays: age,
      bucket: age <= 30 ? '0-30' : age <= 60 ? '31-60' : age <= 90 ? '61-90' : '90+',
    });
  }
  rows.sort((a, b) => b.ageDays - a.ageDays || b.balanceIqd - a.balanceIqd);
  const buckets = { '0-30': 0, '31-60': 0, '61-90': 0, '90+': 0 };
  const byPatient = new Map<string, ReceivablesSummary['byPatient'][number]>();
  for (const r of rows) {
    buckets[r.bucket] += r.balanceIqd;
    const p = byPatient.get(r.patientId) ?? { patientId: r.patientId, patientName: r.patientName, patientCode: r.patientCode, balanceIqd: 0, invoices: 0, oldestDays: 0 };
    p.balanceIqd += r.balanceIqd;
    p.invoices += 1;
    p.oldestDays = Math.max(p.oldestDays, r.ageDays);
    byPatient.set(r.patientId, p);
  }
  return {
    totalIqd: rows.reduce((s, r) => s + r.balanceIqd, 0),
    count: rows.length,
    buckets,
    byPatient: [...byPatient.values()].sort((a, b) => b.balanceIqd - a.balanceIqd),
    rows,
  };
}

export interface CollectionsSummary {
  collectedIqd: number;
  refundedIqd: number;
  /** collected - refunded: the clinic's cash revenue for the period. */
  netIqd: number;
  byMethod: Record<PaymentMethod, number>;
  byDay: Array<{ date: string; netIqd: number }>;
}

/** Money actually received in [from, to] (inclusive dates), net of refunds. */
export function collections(payments: ClinicPayment[], from: string, to: string): CollectionsSummary {
  const byMethod = Object.fromEntries(PAYMENT_METHODS.map((m) => [m, 0])) as Record<PaymentMethod, number>;
  const byDay = new Map<string, number>();
  let collected = 0;
  let refunded = 0;
  for (const p of payments) {
    if (p.date < from || p.date > to) continue;
    const signed = p.kind === 'refund' ? -p.amountIqd : p.amountIqd;
    if (p.kind === 'refund') refunded += p.amountIqd;
    else collected += p.amountIqd;
    byMethod[p.method] = (byMethod[p.method] ?? 0) + signed;
    byDay.set(p.date, (byDay.get(p.date) ?? 0) + signed);
  }
  return {
    collectedIqd: collected,
    refundedIqd: refunded,
    netIqd: collected - refunded,
    byMethod,
    byDay: [...byDay.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([date, netIqd]) => ({ date, netIqd })),
  };
}

/** Net cash collected per calendar month (YYYY-MM). */
export function collectionsByMonth(payments: ClinicPayment[]): Map<string, number> {
  const out = new Map<string, number>();
  for (const p of payments) {
    const key = p.date.slice(0, 7);
    out.set(key, (out.get(key) ?? 0) + (p.kind === 'refund' ? -p.amountIqd : p.amountIqd));
  }
  return out;
}

/** Invoiced (issued, not void) totals in [from, to] by service date. */
export function invoicedTotal(invoices: ClinicInvoice[], from: string, to: string): number {
  return invoices.filter((i) => i.status === 'issued' && i.date >= from && i.date <= to).reduce((s, i) => s + i.totalIqd, 0);
}

export interface UnbilledVisit {
  appointmentId: string;
  patientId: string;
  patientName: string;
  patientCode: string;
  date: string;
  visitKind: string;
  feeIqd: number;
}

/** Completed visits with no (non-void) invoice linked: possible lost revenue. */
export function unbilledVisits(
  appointments: Array<{ id: string; patientId: string; patientName: string; patientCode: string; appointmentDate: string; status: string; visitKind: string; feeIqd: number }>,
  invoices: ClinicInvoice[]
): UnbilledVisit[] {
  const billed = new Set(invoices.filter((i) => i.status === 'issued' && i.appointmentId).map((i) => i.appointmentId as string));
  return appointments
    .filter((a) => a.status === 'completed' && !billed.has(a.id))
    .map((a) => ({
      appointmentId: a.id,
      patientId: a.patientId,
      patientName: a.patientName,
      patientCode: a.patientCode,
      date: a.appointmentDate,
      visitKind: a.visitKind,
      feeIqd: Number(a.feeIqd) || 0,
    }))
    .sort((a, b) => b.date.localeCompare(a.date));
}
