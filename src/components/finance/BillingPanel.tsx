'use client';

// Billing at the clinic: invoices, payments and refunds, unbilled visits,
// receivables (who owes what, how long) and the day's collections.
// The server validates everything (balances, permissions, numbering);
// payments are append-only and corrected with refunds.

import React, { useMemo, useState } from 'react';
import { AlertTriangle, Ban, CheckCircle2, FileText, Loader2, Plus, Printer, Receipt, Search, Trash2, Undo2, X } from 'lucide-react';
import {
  LINE_KINDS,
  PAYMENT_METHODS,
  collections,
  invoiceTotals,
  receivables,
  unbilledVisits,
  type ClinicInvoice,
  type ClinicPayment,
  type InvoiceLineKind,
  type InvoicePaymentStatus,
  type PaymentMethod,
} from '@/lib/finance/billing';
import type { UnifiedAppointment, UnifiedPatient } from '@/types/clinic-platform';
import type { ClinicService } from '@/lib/finance/price-list';
import { StatCard } from '@/components/ui/primitives';

type Result = { ok: boolean; error?: string; code?: string; result?: { number?: string; invoiceId?: string } };

/** Arabic text for server billing refusals; English keeps the server's message. */
const BILLING_ERROR_AR: Record<string, string> = {
  INVALID_INVOICE: 'بيانات الفاتورة غير صحيحة أو الزيارة مفوترة مسبقاً.',
  INVALID_PAYMENT: 'بيانات الدفعة غير صحيحة.',
  INVOICE_NOT_FOUND: 'الفاتورة غير موجودة.',
  INVOICE_VOID: 'الفاتورة ملغاة.',
  OVERPAYMENT: 'المبلغ أكبر من المتبقي على الفاتورة.',
  REFUND_TOO_LARGE: 'مبلغ الاسترداد أكبر من المدفوع.',
  INVOICE_HAS_PAYMENTS: 'يجب استرداد المدفوعات قبل إلغاء الفاتورة.',
  PATIENT_NOT_FOUND: 'المريض غير موجود.',
  DUPLICATE_ID: 'تم تسجيل هذه العملية مسبقاً ببيانات مختلفة.',
};

function failureText(r: Result, isAr: boolean, offlineAr: string, offlineEn: string, fallbackAr: string, fallbackEn: string): string {
  if (r.error === 'Offline') return isAr ? offlineAr : offlineEn;
  if (isAr && r.code && BILLING_ERROR_AR[r.code]) return BILLING_ERROR_AR[r.code];
  return r.error || (isAr ? fallbackAr : fallbackEn);
}

export interface BillingPanelProps {
  isAr: boolean;
  clinicName: string;
  patients: UnifiedPatient[];
  appointments: UnifiedAppointment[];
  invoices: ClinicInvoice[];
  payments: ClinicPayment[];
  /** Refunds and voids (doctor / administrator). */
  canFinance: boolean;
  /** Price list (direct costs are not sent to reception). */
  services?: ClinicService[];
  /** Doctor names to suggest on invoices (from commission rules and past invoices). */
  practitioners?: string[];
  createInvoice: (p: {
    id: string;
    patientId: string;
    appointmentId?: string;
    practitioner?: string;
    date: string;
    lines: Array<{ id?: string; kind: string; description: string; quantity: number; unitPriceIqd: number; serviceId?: string }>;
    discountIqd: number;
    notes?: string;
  }) => Promise<Result>;
  recordPayment: (p: { id: string; invoiceId: string; kind: 'payment' | 'refund'; amountIqd: number; method: string; date: string; reference?: string; note?: string }) => Promise<Result>;
  voidInvoice: (invoiceId: string, reason: string) => Promise<Result>;
}

const fmt = (n: number) => `${Math.round(n).toLocaleString('en-US')} IQD`;
const today = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};
const newId = (prefix: string) => {
  const c = globalThis.crypto;
  const r = c && 'randomUUID' in c ? c.randomUUID().replace(/-/g, '').slice(0, 20) : `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 10)}`;
  return `${prefix}-${r}`;
};

const KIND_LABEL: Record<InvoiceLineKind, [string, string]> = {
  consultation: ['كشفية', 'Consultation'],
  follow_up: ['مراجعة', 'Follow-up'],
  procedure: ['إجراء', 'Procedure'],
  lab: ['تحليل', 'Lab test'],
  radiology: ['أشعة', 'Imaging'],
  medication: ['دواء / مستلزم', 'Medication / supply'],
  other: ['أخرى', 'Other'],
};
export const METHOD_LABEL: Record<PaymentMethod, [string, string]> = {
  cash: ['نقداً', 'Cash'],
  card: ['بطاقة', 'Card'],
  zaincash: ['زين كاش', 'ZainCash'],
  qicard: ['كي كارد', 'QiCard'],
  bank_transfer: ['حوالة مصرفية', 'Bank transfer'],
  other: ['أخرى', 'Other'],
};
const STATUS_STYLE: Record<InvoicePaymentStatus, { ar: string; en: string; cls: string }> = {
  unpaid: { ar: 'غير مدفوعة', en: 'Unpaid', cls: 'bg-[var(--alert-danger-soft)] text-[var(--alert-critical)]' },
  partial: { ar: 'مدفوعة جزئياً', en: 'Partly paid', cls: 'bg-[var(--alert-warning-soft)] text-[var(--alert-warning)]' },
  paid: { ar: 'مدفوعة', en: 'Paid', cls: 'bg-[var(--alert-success-soft)] text-[var(--alert-success)]' },
  refunded: { ar: 'مستردة', en: 'Refunded', cls: 'bg-slate-500/10 text-[var(--clinic-secondary)]' },
  void: { ar: 'ملغاة', en: 'Void', cls: 'bg-slate-500/10 text-[var(--clinic-secondary)] line-through' },
};
const VISIT_KIND: Record<string, InvoiceLineKind> = { consultation: 'consultation', follow_up: 'follow_up', procedure: 'procedure', lab_radiology_only: 'lab' };

const inputCls = 'w-full rounded-lg border border-[var(--clinic-border)] bg-[var(--clinic-card)] px-2 py-1.5 text-xs text-[var(--clinic-ink)] focus:border-[var(--clinic-accent)] focus:outline-none';
const btnPrimary = 'inline-flex items-center justify-center gap-1.5 rounded-lg bg-[var(--clinic-accent)] px-3 py-2 text-xs font-bold text-white disabled:opacity-50';
const btnGhost = 'inline-flex items-center justify-center gap-1.5 rounded-lg border border-[var(--clinic-border)] px-3 py-2 text-xs font-bold text-[var(--clinic-ink)] hover:bg-[var(--clinic-subtle)] disabled:opacity-50';

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c] as string);

function printDocument(title: string, isAr: boolean, bodyHtml: string) {
  const w = window.open('', '_blank', 'width=720,height=900');
  if (!w) {
    window.alert(isAr ? 'المتصفح منع نافذة الطباعة. اسمح بالنوافذ المنبثقة لهذا الموقع ثم أعد المحاولة.' : 'The browser blocked the print window. Allow pop-ups for this site and try again.');
    return;
  }
  w.document.write(
    `<!DOCTYPE html><html dir="${isAr ? 'rtl' : 'ltr'}" lang="${isAr ? 'ar' : 'en'}"><head><meta charset="utf-8"><title>${esc(title)}</title>` +
      `<style>body{font-family:system-ui,Tahoma,sans-serif;padding:28px;color:#0f172a}h1{font-size:18px;margin:0}h2{font-size:14px;color:#475569;margin:4px 0 16px}table{width:100%;border-collapse:collapse;margin-top:12px}th,td{border-bottom:1px solid #e2e8f0;padding:6px 8px;text-align:start;font-size:12px}th{color:#475569}.r{text-align:end}.tot td{font-weight:700}p{font-size:11px;color:#475569}</style>` +
      `</head><body>${bodyHtml}<script>window.onload=function(){window.print()}</script></body></html>`
  );
  w.document.close();
}

export function BillingPanel(props: BillingPanelProps) {
  const { isAr, invoices, payments, appointments, canFinance } = props;
  const T = (ar: string, en: string) => (isAr ? ar : en);
  const [tab, setTab] = useState<'invoices' | 'unbilled' | 'receivables' | 'payments'>('invoices');
  const [openInvoiceId, setOpenInvoiceId] = useState<string | null>(null);
  const [draft, setDraft] = useState<DraftSeed | null>(null);
  const d = today();

  const unbilled = useMemo(() => unbilledVisits(appointments, invoices), [appointments, invoices]);
  const recv = useMemo(() => receivables(invoices, payments, d), [invoices, payments, d]);
  const todayCash = useMemo(() => collections(payments, d, d), [payments, d]);
  const openInvoice = invoices.find((i) => i.id === openInvoiceId) ?? null;

  const tabBtn = (id: typeof tab, label: string, badge?: number) => (
    <button
      type="button"
      onClick={() => setTab(id)}
      className={`rounded-lg px-3 py-1.5 text-xs font-bold ${tab === id ? 'bg-[var(--clinic-accent)] text-white' : 'text-[var(--clinic-secondary)] hover:bg-[var(--clinic-subtle)]'}`}
    >
      {label}
      {badge ? <span className="ms-1 rounded-full bg-amber-500 px-1.5 text-[10px] text-white">{badge}</span> : null}
    </button>
  );

  return (
    <div className="logos-card space-y-4 p-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <Receipt className="h-5 w-5 text-[var(--clinic-accent)]" />
          <h2 className="text-base font-black text-[var(--clinic-ink)]">{T('الفواتير والمدفوعات', 'Billing & payments')}</h2>
        </div>
        <button type="button" className={btnPrimary} onClick={() => setDraft({})}>
          <Plus className="h-3.5 w-3.5" /> {T('فاتورة جديدة', 'New invoice')}
        </button>
      </div>

      <div className="grid gap-3 sm:grid-cols-3">
        <Stat label={T('المحصّل اليوم (صافي)', 'Collected today (net)')} value={fmt(todayCash.netIqd)} tone="good" />
        <Stat label={T('ذمم مستحقة على المرضى', 'Owed by patients')} value={fmt(recv.totalIqd)} sub={T(`${recv.count} فاتورة مفتوحة`, `${recv.count} open invoices`)} tone={recv.totalIqd > 0 ? 'warn' : undefined} />
        <Stat
          label={T('زيارات مكتملة بلا فاتورة', 'Completed visits not billed')}
          value={String(unbilled.length)}
          sub={unbilled.length ? T(`أجور مسجلة ${fmt(unbilled.reduce((s, u) => s + u.feeIqd, 0))}`, `booked fees ${fmt(unbilled.reduce((s, u) => s + u.feeIqd, 0))}`) : undefined}
          tone={unbilled.length ? 'warn' : undefined}
        />
      </div>

      <div className="flex flex-wrap gap-1">
        {tabBtn('invoices', T('الفواتير', 'Invoices'))}
        {tabBtn('unbilled', T('زيارات بلا فاتورة', 'Unbilled visits'), unbilled.length)}
        {tabBtn('receivables', T('الذمم المستحقة', 'Receivables'))}
        {tabBtn('payments', T('المقبوضات اليومية', 'Daily collections'))}
      </div>

      {tab === 'invoices' && <InvoiceList {...props} onOpen={setOpenInvoiceId} />}
      {tab === 'unbilled' && (
        <UnbilledList
          isAr={isAr}
          rows={unbilled}
          onBill={(u) => setDraft({ patientId: u.patientId, appointmentId: u.appointmentId, date: u.date, kind: VISIT_KIND[u.visitKind] ?? 'consultation', price: u.feeIqd })}
        />
      )}
      {tab === 'receivables' && <ReceivablesView isAr={isAr} data={recv} onOpen={setOpenInvoiceId} />}
      {tab === 'payments' && <CollectionsView {...props} />}

      {draft && (
        <InvoiceEditor
          {...props}
          seed={draft}
          onClose={() => setDraft(null)}
          onCreated={(id) => {
            setDraft(null);
            setOpenInvoiceId(id);
          }}
        />
      )}
      {openInvoice && <InvoiceDetail {...props} invoice={openInvoice} onClose={() => setOpenInvoiceId(null)} canFinance={canFinance} />}
    </div>
  );
}

// Billing figures use the shared stat card: value in ink, state on the hint with an icon.
function Stat({ label, value, sub, tone }: { label: string; value: string; sub?: string; tone?: 'good' | 'warn' }) {
  return <StatCard label={label} value={value} hint={sub} tone={tone === 'warn' ? 'warning' : tone === 'good' ? 'good' : 'neutral'} />;
}

function StatusChip({ s, isAr }: { s: InvoicePaymentStatus; isAr: boolean }) {
  return <span className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${STATUS_STYLE[s].cls}`}>{isAr ? STATUS_STYLE[s].ar : STATUS_STYLE[s].en}</span>;
}

function InvoiceList({ isAr, invoices, payments, onOpen }: BillingPanelProps & { onOpen: (id: string) => void }) {
  const T = (ar: string, en: string) => (isAr ? ar : en);
  const [q, setQ] = useState('');
  const [status, setStatus] = useState<'all' | 'open' | InvoicePaymentStatus>('all');
  const rows = useMemo(() => {
    const term = q.trim().toLowerCase();
    return invoices
      .map((i) => ({ i, t: invoiceTotals(i, payments) }))
      .filter(({ i, t }) => {
        if (status === 'open' && !(t.status === 'unpaid' || t.status === 'partial')) return false;
        if (status !== 'all' && status !== 'open' && t.status !== status) return false;
        if (!term) return true;
        return `${i.number} ${i.patientName} ${i.patientCode}`.toLowerCase().includes(term);
      })
      .slice(0, 300);
  }, [invoices, payments, q, status]);

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap gap-2">
        <label className="relative min-w-[220px] flex-1">
          <Search className="pointer-events-none absolute start-2 top-2 h-3.5 w-3.5 text-[var(--clinic-secondary)]" />
          <input className={`${inputCls} ps-7`} placeholder={T('بحث بالاسم أو الرمز أو رقم الفاتورة', 'Search name, code or invoice number')} value={q} onChange={(e) => setQ(e.target.value)} />
        </label>
        <select className={`${inputCls} w-auto`} value={status} onChange={(e) => setStatus(e.target.value as typeof status)}>
          <option value="all">{T('كل الفواتير', 'All invoices')}</option>
          <option value="open">{T('غير مسددة بالكامل', 'Not fully paid')}</option>
          {(['unpaid', 'partial', 'paid', 'refunded', 'void'] as InvoicePaymentStatus[]).map((s) => (
            <option key={s} value={s}>{isAr ? STATUS_STYLE[s].ar : STATUS_STYLE[s].en}</option>
          ))}
        </select>
      </div>
      {rows.length === 0 ? (
        <p className="py-4 text-center text-xs text-[var(--clinic-secondary)]">{invoices.length === 0 ? T('لا توجد فواتير بعد.', 'No invoices yet.') : T('لا نتائج.', 'No results.')}</p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[640px] text-xs">
            <thead className="text-[var(--clinic-secondary)]">
              <tr>
                <th className="p-1.5 text-start">{T('الرقم', 'Number')}</th>
                <th className="p-1.5 text-start">{T('التاريخ', 'Date')}</th>
                <th className="p-1.5 text-start">{T('المريض', 'Patient')}</th>
                <th className="p-1.5 text-end">{T('الإجمالي', 'Total')}</th>
                <th className="p-1.5 text-end">{T('المتبقي', 'Balance')}</th>
                <th className="p-1.5 text-start">{T('الحالة', 'Status')}</th>
              </tr>
            </thead>
            <tbody>
              {rows.map(({ i, t }) => (
                <tr key={i.id} className="cursor-pointer border-t border-[var(--clinic-border)] hover:bg-[var(--clinic-subtle)]" onClick={() => onOpen(i.id)}>
                  <td className="p-1.5 font-mono font-bold text-[var(--clinic-accent)]">{i.number}</td>
                  <td className="p-1.5 text-[var(--clinic-secondary)]">{i.date}</td>
                  <td className="p-1.5 text-[var(--clinic-ink)]">{i.patientName} <span className="text-[10px] text-[var(--clinic-secondary)]">{i.patientCode}</span></td>
                  <td className="p-1.5 text-end" dir="ltr">{fmt(t.totalIqd)}</td>
                  <td className={`p-1.5 text-end font-bold ${t.balanceIqd > 0 ? 'text-[var(--alert-critical)]' : 'text-[var(--clinic-secondary)]'}`} dir="ltr">{fmt(t.balanceIqd)}</td>
                  <td className="p-1.5"><StatusChip s={t.status} isAr={isAr} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

function UnbilledList({ isAr, rows, onBill }: { isAr: boolean; rows: ReturnType<typeof unbilledVisits>; onBill: (u: ReturnType<typeof unbilledVisits>[number]) => void }) {
  const T = (ar: string, en: string) => (isAr ? ar : en);
  if (rows.length === 0) return <p className="py-4 text-center text-xs text-[var(--clinic-secondary)]">{T('كل الزيارات المكتملة لها فواتير.', 'Every completed visit has an invoice.')}</p>;
  return (
    <div className="space-y-2">
      <p className="flex items-start gap-1.5 rounded-lg bg-[var(--alert-warning-soft)] px-3 py-2 text-[11px] font-bold text-[var(--alert-warning)]">
        <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
        {T('هذه الزيارات اكتملت دون فاتورة، فلا تُحسب إيراداً. أصدر فاتورة لكل زيارة تم تقاضي أجرها.', 'These visits were completed without an invoice, so they are not counted as revenue. Bill each visit that was charged.')}
      </p>
      <ul className="divide-y divide-[var(--clinic-border)] text-xs">
        {rows.slice(0, 200).map((u) => (
          <li key={u.appointmentId} className="flex flex-wrap items-center justify-between gap-2 py-2">
            <span className="text-[var(--clinic-ink)]">
              {u.date} · <b>{u.patientName}</b> <span className="text-[10px] text-[var(--clinic-secondary)]">{u.patientCode}</span> · {T(KIND_LABEL[VISIT_KIND[u.visitKind] ?? 'consultation'][0], KIND_LABEL[VISIT_KIND[u.visitKind] ?? 'consultation'][1])}
              {u.feeIqd > 0 && <span className="text-[var(--clinic-secondary)]" dir="ltr"> · {fmt(u.feeIqd)}</span>}
            </span>
            <button type="button" className={btnGhost} onClick={() => onBill(u)}>
              <FileText className="h-3.5 w-3.5" /> {T('إصدار فاتورة', 'Bill visit')}
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}

function ReceivablesView({ isAr, data, onOpen }: { isAr: boolean; data: ReturnType<typeof receivables>; onOpen: (id: string) => void }) {
  const T = (ar: string, en: string) => (isAr ? ar : en);
  if (data.count === 0) return <p className="py-4 text-center text-xs text-[var(--clinic-secondary)]">{T('لا توجد ذمم مستحقة.', 'Nobody owes anything.')}</p>;
  const labels: Record<string, string> = { '0-30': T('حتى 30 يوماً', 'Up to 30 days'), '31-60': T('31–60 يوماً', '31–60 days'), '61-90': T('61–90 يوماً', '61–90 days'), '90+': T('أكثر من 90 يوماً', 'Over 90 days') };
  return (
    <div className="space-y-3">
      <div className="grid gap-2 sm:grid-cols-4">
        {(Object.keys(data.buckets) as Array<keyof typeof data.buckets>).map((b) => (
          <div key={b} className={`rounded-xl border p-2 text-xs ${b === '90+' && data.buckets[b] > 0 ? 'border-[color-mix(in_srgb,var(--alert-critical)_40%,transparent)] bg-[var(--alert-danger-soft)]' : 'border-[var(--clinic-border)]'}`}>
            <div className="text-[var(--clinic-secondary)]">{labels[b]}</div>
            <div className="font-black text-[var(--clinic-ink)]" dir="ltr">{fmt(data.buckets[b])}</div>
          </div>
        ))}
      </div>
      <div className="overflow-x-auto">
        <table className="w-full min-w-[560px] text-xs">
          <thead className="text-[var(--clinic-secondary)]">
            <tr>
              <th className="p-1.5 text-start">{T('المريض', 'Patient')}</th>
              <th className="p-1.5 text-end">{T('المستحق', 'Owed')}</th>
              <th className="p-1.5 text-end">{T('فواتير', 'Invoices')}</th>
              <th className="p-1.5 text-end">{T('أقدم فاتورة (يوم)', 'Oldest (days)')}</th>
            </tr>
          </thead>
          <tbody>
            {data.byPatient.map((p) => (
              <tr key={p.patientId} className="border-t border-[var(--clinic-border)]">
                <td className="p-1.5 text-[var(--clinic-ink)]">{p.patientName} <span className="text-[10px] text-[var(--clinic-secondary)]">{p.patientCode}</span></td>
                <td className="p-1.5 text-end font-bold text-[var(--alert-critical)]" dir="ltr">{fmt(p.balanceIqd)}</td>
                <td className="p-1.5 text-end">{p.invoices}</td>
                <td className="p-1.5 text-end">{p.oldestDays}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <details className="text-xs">
        <summary className="cursor-pointer font-bold text-[var(--clinic-secondary)]">{T('كل الفواتير المفتوحة', 'All open invoices')}</summary>
        <ul className="mt-2 divide-y divide-[var(--clinic-border)]">
          {data.rows.map((r) => (
            <li key={r.invoiceId} className="flex cursor-pointer justify-between gap-2 py-1.5 hover:bg-[var(--clinic-subtle)]" onClick={() => onOpen(r.invoiceId)}>
              <span><span className="font-mono text-[var(--clinic-accent)]">{r.number}</span> · {r.date} · {r.patientName}</span>
              <span dir="ltr" className="font-bold">{fmt(r.balanceIqd)} · {r.ageDays}d</span>
            </li>
          ))}
        </ul>
      </details>
    </div>
  );
}

function CollectionsView({ isAr, payments, invoices, clinicName }: BillingPanelProps) {
  const T = (ar: string, en: string) => (isAr ? ar : en);
  const [day, setDay] = useState(today());
  const summary = useMemo(() => collections(payments, day, day), [payments, day]);
  const rows = useMemo(() => payments.filter((p) => p.date === day).sort((a, b) => a.recordedAt.localeCompare(b.recordedAt)), [payments, day]);
  const invById = useMemo(() => new Map(invoices.map((i) => [i.id, i])), [invoices]);

  const print = () => {
    const body =
      `<h1>${esc(clinicName)}</h1><h2>${esc(T('المقبوضات اليومية', 'Daily collections'))} — ${esc(day)}</h2>` +
      `<table><tr><th>${esc(T('الإيصال', 'Receipt'))}</th><th>${esc(T('الفاتورة', 'Invoice'))}</th><th>${esc(T('المريض', 'Patient'))}</th><th>${esc(T('الطريقة', 'Method'))}</th><th class="r">${esc(T('المبلغ', 'Amount'))}</th></tr>` +
      rows
        .map((p) => {
          const inv = invById.get(p.invoiceId);
          const amt = p.kind === 'refund' ? -p.amountIqd : p.amountIqd;
          return `<tr><td>${esc(p.number)}</td><td>${esc(inv?.number ?? '')}</td><td>${esc(inv?.patientName ?? '')}</td><td>${esc(T(METHOD_LABEL[p.method][0], METHOD_LABEL[p.method][1]))}${p.kind === 'refund' ? ` (${esc(T('استرداد', 'refund'))})` : ''}</td><td class="r">${esc(fmt(amt))}</td></tr>`;
        })
        .join('') +
      PAYMENT_METHODS.filter((m) => summary.byMethod[m] !== 0)
        .map((m) => `<tr class="tot"><td colspan="4">${esc(T(METHOD_LABEL[m][0], METHOD_LABEL[m][1]))}</td><td class="r">${esc(fmt(summary.byMethod[m]))}</td></tr>`)
        .join('') +
      `<tr class="tot"><td colspan="4">${esc(T('الصافي', 'Net'))}</td><td class="r">${esc(fmt(summary.netIqd))}</td></tr></table>`;
    printDocument(T('المقبوضات اليومية', 'Daily collections'), isAr, body);
  };

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <input type="date" className={`${inputCls} w-auto`} value={day} onChange={(e) => setDay(e.target.value || today())} />
        <button type="button" className={btnGhost} onClick={print} disabled={rows.length === 0}>
          <Printer className="h-3.5 w-3.5" /> {T('طباعة كشف اليوم', 'Print day sheet')}
        </button>
      </div>
      <div className="grid gap-2 sm:grid-cols-4">
        <Stat label={T('المقبوض', 'Received')} value={fmt(summary.collectedIqd)} />
        <Stat label={T('المسترد', 'Refunded')} value={fmt(summary.refundedIqd)} />
        <Stat label={T('الصافي', 'Net')} value={fmt(summary.netIqd)} tone="good" />
        <div className="rounded-xl border border-[var(--clinic-border)] p-2 text-[11px]">
          {PAYMENT_METHODS.filter((m) => summary.byMethod[m] !== 0).map((m) => (
            <div key={m} className="flex justify-between">
              <span className="text-[var(--clinic-secondary)]">{T(METHOD_LABEL[m][0], METHOD_LABEL[m][1])}</span>
              <span dir="ltr" className="font-bold">{fmt(summary.byMethod[m])}</span>
            </div>
          ))}
          {PAYMENT_METHODS.every((m) => summary.byMethod[m] === 0) && <span className="text-[var(--clinic-secondary)]">—</span>}
        </div>
      </div>
      {rows.length === 0 ? (
        <p className="py-3 text-center text-xs text-[var(--clinic-secondary)]">{T('لا مقبوضات في هذا اليوم.', 'Nothing received on this day.')}</p>
      ) : (
        <ul className="divide-y divide-[var(--clinic-border)] text-xs">
          {rows.map((p) => {
            const inv = invById.get(p.invoiceId);
            return (
              <li key={p.id} className="flex flex-wrap justify-between gap-2 py-1.5">
                <span>
                  <span className="font-mono text-[var(--clinic-secondary)]">{p.number}</span> · {inv?.number} · {inv?.patientName} · {T(METHOD_LABEL[p.method][0], METHOD_LABEL[p.method][1])}
                  {p.reference && <span className="text-[var(--clinic-secondary)]"> · {p.reference}</span>}
                  <span className="text-[10px] text-[var(--clinic-secondary)]"> · {p.recordedBy}</span>
                </span>
                <span dir="ltr" className={`font-bold ${p.kind === 'refund' ? 'text-[var(--alert-critical)]' : 'text-[var(--alert-success)]'}`}>{p.kind === 'refund' ? '-' : '+'}{fmt(p.amountIqd)}</span>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

interface DraftSeed {
  patientId?: string;
  appointmentId?: string;
  date?: string;
  kind?: InvoiceLineKind;
  price?: number;
}

interface DraftLine {
  key: string;
  serviceId?: string;
  kind: InvoiceLineKind;
  description: string;
  quantity: string;
  unitPriceIqd: string;
}

function InvoiceEditor({ isAr, patients, appointments, invoices, services = [], practitioners = [], createInvoice, seed, onClose, onCreated }: BillingPanelProps & { seed: DraftSeed; onClose: () => void; onCreated: (id: string) => void }) {
  const T = (ar: string, en: string) => (isAr ? ar : en);
  const [id] = useState(() => newId('inv'));
  const [patientId, setPatientId] = useState(seed.patientId ?? '');
  const [search, setSearch] = useState('');
  const [appointmentId, setAppointmentId] = useState(seed.appointmentId ?? '');
  const [date, setDate] = useState(seed.date ?? today());
  const defaultKind = seed.kind ?? 'consultation';
  const [lines, setLines] = useState<DraftLine[]>([
    { key: 'l1', kind: defaultKind, description: T(KIND_LABEL[defaultKind][0], KIND_LABEL[defaultKind][1]), quantity: '1', unitPriceIqd: seed.price ? String(seed.price) : '' },
  ]);
  const [discount, setDiscount] = useState('');
  const [notes, setNotes] = useState('');
  const [practitioner, setPractitioner] = useState('');
  const activeServices = useMemo(() => services.filter((s) => s.active).sort((a, b) => a.name.localeCompare(b.name)), [services]);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  const patient = patients.find((p) => p.id === patientId) ?? null;
  const matches = useMemo(() => {
    const term = search.trim().toLowerCase();
    if (!term || patient) return [];
    return patients.filter((p) => `${p.fullName} ${p.patientCode} ${p.phone}`.toLowerCase().includes(term)).slice(0, 8);
  }, [patients, search, patient]);
  const billed = useMemo(() => new Set(invoices.filter((i) => i.status === 'issued' && i.appointmentId).map((i) => i.appointmentId)), [invoices]);
  const visits = useMemo(
    () => appointments.filter((a) => a.patientId === patientId && a.status !== 'cancelled' && (!billed.has(a.id) || a.id === appointmentId)).sort((a, b) => b.appointmentDate.localeCompare(a.appointmentDate)).slice(0, 20),
    [appointments, patientId, billed, appointmentId]
  );

  const num = (v: string) => (v.trim() === '' ? NaN : Number(v));
  const subtotal = lines.reduce((s, l) => s + (Number.isFinite(num(l.quantity)) && Number.isFinite(num(l.unitPriceIqd)) ? num(l.quantity) * num(l.unitPriceIqd) : 0), 0);
  const disc = discount.trim() === '' ? 0 : Number(discount);
  const total = Math.max(0, subtotal - (Number.isFinite(disc) ? disc : 0));

  const setLine = (key: string, patch: Partial<DraftLine>) => setLines((ls) => ls.map((l) => (l.key === key ? { ...l, ...patch } : l)));

  const submit = async () => {
    setErr(null);
    if (!patient) return setErr(T('اختر المريض.', 'Choose the patient.'));
    setBusy(true);
    try {
      const r = await createInvoice({
        id,
        patientId: patient.id,
        appointmentId: appointmentId || undefined,
        practitioner: practitioner.trim() || undefined,
        date,
        lines: lines.map((l, i) => ({
          id: `ln-${i + 1}`,
          kind: l.kind,
          description: l.description,
          quantity: Number(l.quantity),
          unitPriceIqd: Number(l.unitPriceIqd),
          ...(l.serviceId ? { serviceId: l.serviceId } : {}),
        })),
        discountIqd: Number.isFinite(disc) ? disc : -1,
        notes: notes || undefined,
      });
      if (!r.ok) setErr(failureText(r, isAr, 'لا يوجد اتصال بخادم العيادة. لم تُحفظ الفاتورة.', 'No connection to the clinic server. The invoice was not saved.', 'تعذر الحفظ.', 'Could not save.'));
      else onCreated(id);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal title={T('فاتورة جديدة', 'New invoice')} onClose={onClose}>
      <div className="space-y-3 text-xs">
        <div>
          <div className="mb-1 font-bold text-[var(--clinic-ink)]">{T('المريض', 'Patient')}</div>
          {patient ? (
            <div className="flex items-center justify-between rounded-lg border border-[var(--clinic-border)] px-2 py-1.5">
              <span className="font-bold text-[var(--clinic-ink)]">{patient.fullName} <span className="text-[10px] text-[var(--clinic-secondary)]">{patient.patientCode} · {patient.phone}</span></span>
              {!seed.patientId && (
                <button type="button" onClick={() => { setPatientId(''); setAppointmentId(''); }} className="text-[var(--clinic-secondary)]"><X className="h-3.5 w-3.5" /></button>
              )}
            </div>
          ) : (
            <>
              <input className={inputCls} autoFocus placeholder={T('ابحث بالاسم أو الرمز أو الهاتف', 'Search name, code or phone')} value={search} onChange={(e) => setSearch(e.target.value)} />
              {matches.length > 0 && (
                <ul className="mt-1 divide-y divide-[var(--clinic-border)] rounded-lg border border-[var(--clinic-border)]">
                  {matches.map((p) => (
                    <li key={p.id}>
                      <button type="button" className="w-full px-2 py-1.5 text-start hover:bg-[var(--clinic-subtle)]" onClick={() => setPatientId(p.id)}>
                        {p.fullName} <span className="text-[10px] text-[var(--clinic-secondary)]">{p.patientCode} · {p.phone}</span>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </>
          )}
        </div>

        {patient && (
          <div className="grid gap-2 sm:grid-cols-2">
            <label className="block">
              <span className="font-bold text-[var(--clinic-ink)]">{T('الزيارة (اختياري)', 'Visit (optional)')}</span>
              <select
                className={`${inputCls} mt-1`}
                value={appointmentId}
                onChange={(e) => {
                  setAppointmentId(e.target.value);
                  const a = appointments.find((x) => x.id === e.target.value);
                  if (a) setDate(a.appointmentDate);
                }}
              >
                <option value="">{T('بدون ربط بزيارة', 'Not linked to a visit')}</option>
                {visits.map((a) => (
                  <option key={a.id} value={a.id}>{a.appointmentDate} {a.scheduledTime} · {T(KIND_LABEL[VISIT_KIND[a.visitKind] ?? 'consultation'][0], KIND_LABEL[VISIT_KIND[a.visitKind] ?? 'consultation'][1])}</option>
                ))}
              </select>
            </label>
            <label className="block">
              <span className="font-bold text-[var(--clinic-ink)]">{T('تاريخ الخدمة', 'Service date')}</span>
              <input type="date" className={`${inputCls} mt-1`} value={date} onChange={(e) => setDate(e.target.value)} />
            </label>
          </div>
        )}

        <div>
          <div className="mb-1 font-bold text-[var(--clinic-ink)]">{T('البنود', 'Lines')}</div>
          <div className="space-y-1.5">
            {lines.map((l) => (
              <div key={l.key} className="grid grid-cols-12 gap-1.5">
                <select
                  className={`${inputCls} col-span-3`}
                  value={l.serviceId ? `svc:${l.serviceId}` : `kind:${l.kind}`}
                  onChange={(e) => {
                    const v = e.target.value;
                    if (v.startsWith('svc:')) {
                      const svc = services.find((x) => x.id === v.slice(4));
                      if (svc) setLine(l.key, { serviceId: svc.id, kind: svc.kind, description: svc.name, unitPriceIqd: String(svc.priceIqd) });
                    } else {
                      setLine(l.key, { serviceId: undefined, kind: v.slice(5) as InvoiceLineKind });
                    }
                  }}
                >
                  {activeServices.length > 0 && (
                    <optgroup label={T('قائمة الأسعار', 'Price list')}>
                      {activeServices.map((svc) => <option key={svc.id} value={`svc:${svc.id}`}>{svc.name}</option>)}
                    </optgroup>
                  )}
                  <optgroup label={T('بند حر', 'Free line')}>
                    {LINE_KINDS.map((k) => <option key={k} value={`kind:${k}`}>{T(KIND_LABEL[k][0], KIND_LABEL[k][1])}</option>)}
                  </optgroup>
                </select>
                <input className={`${inputCls} col-span-4`} placeholder={T('الوصف', 'Description')} value={l.description} onChange={(e) => setLine(l.key, { description: e.target.value })} />
                <input className={`${inputCls} col-span-1`} dir="ltr" type="number" min={1} value={l.quantity} onChange={(e) => setLine(l.key, { quantity: e.target.value })} title={T('الكمية', 'Quantity')} />
                <input className={`${inputCls} col-span-3`} dir="ltr" type="number" min={0} step={250} placeholder={T('السعر IQD', 'Price IQD')} value={l.unitPriceIqd} onChange={(e) => setLine(l.key, { unitPriceIqd: e.target.value })} />
                <button type="button" disabled={lines.length === 1} onClick={() => setLines((ls) => ls.filter((x) => x.key !== l.key))} className="col-span-1 text-[var(--clinic-secondary)] disabled:opacity-30" aria-label={T('حذف البند', 'Remove line')}>
                  <Trash2 className="mx-auto h-3.5 w-3.5" />
                </button>
              </div>
            ))}
          </div>
          <button type="button" className="mt-1.5 inline-flex items-center gap-1 text-[11px] font-bold text-[var(--clinic-accent)]" onClick={() => setLines((ls) => [...ls, { key: `l${Date.now()}`, kind: 'procedure', description: '', quantity: '1', unitPriceIqd: '' }])}>
            <Plus className="h-3 w-3" /> {T('إضافة بند', 'Add line')}
          </button>
        </div>

        <div className="grid gap-2 sm:grid-cols-3">
          <label className="block">
            <span className="font-bold text-[var(--clinic-ink)]">{T('الطبيب (اختياري)', 'Doctor (optional)')}</span>
            <input className={`${inputCls} mt-1`} list="logos-practitioners" maxLength={60} value={practitioner} onChange={(e) => setPractitioner(e.target.value)} />
            <datalist id="logos-practitioners">
              {practitioners.map((p) => <option key={p} value={p} />)}
            </datalist>
          </label>
          <label className="block">
            <span className="font-bold text-[var(--clinic-ink)]">{T('خصم IQD', 'Discount IQD')}</span>
            <input className={`${inputCls} mt-1`} dir="ltr" type="number" min={0} value={discount} onChange={(e) => setDiscount(e.target.value)} />
          </label>
          <label className="block">
            <span className="font-bold text-[var(--clinic-ink)]">{T('ملاحظة', 'Note')}</span>
            <input className={`${inputCls} mt-1`} value={notes} maxLength={500} onChange={(e) => setNotes(e.target.value)} />
          </label>
        </div>

        <div className="flex items-center justify-between rounded-lg bg-[var(--clinic-subtle)] px-3 py-2">
          <span className="font-bold text-[var(--clinic-secondary)]">{T('الإجمالي', 'Total')}</span>
          <span className="text-base font-black text-[var(--clinic-ink)]" dir="ltr">{fmt(total)}</span>
        </div>
        {err && <p className="font-bold text-[var(--alert-critical)]">{err}</p>}
        <div className="flex justify-end gap-2">
          <button type="button" className={btnGhost} onClick={onClose}>{T('إلغاء', 'Cancel')}</button>
          <button type="button" className={btnPrimary} disabled={busy || !patient} onClick={() => void submit()}>
            {busy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <CheckCircle2 className="h-3.5 w-3.5" />} {T('إصدار الفاتورة', 'Issue invoice')}
          </button>
        </div>
      </div>
    </Modal>
  );
}

function InvoiceDetail({ isAr, clinicName, invoice, payments, canFinance, recordPayment, voidInvoice, onClose }: BillingPanelProps & { invoice: ClinicInvoice; onClose: () => void }) {
  const T = (ar: string, en: string) => (isAr ? ar : en);
  const t = invoiceTotals(invoice, payments);
  const mine = payments.filter((p) => p.invoiceId === invoice.id).sort((a, b) => a.recordedAt.localeCompare(b.recordedAt));
  const [mode, setMode] = useState<'pay' | 'refund' | 'void' | null>(t.balanceIqd > 0 ? 'pay' : null);
  const [payId, setPayId] = useState(() => newId('pay'));
  const [amount, setAmount] = useState(String(t.balanceIqd || ''));
  const [method, setMethod] = useState<PaymentMethod>('cash');
  const [reference, setReference] = useState('');
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  const offline = (r: Result) => failureText(r, isAr, 'لا يوجد اتصال بخادم العيادة. لم يُسجّل شيء.', 'No connection to the clinic server. Nothing was recorded.', 'تعذر التنفيذ.', 'Failed.');

  const submitMoney = async (kind: 'payment' | 'refund') => {
    setBusy(true);
    setMsg(null);
    try {
      const r = await recordPayment({ id: payId, invoiceId: invoice.id, kind, amountIqd: Number(amount), method, date: today(), reference: reference || undefined, note: kind === 'refund' ? reason || undefined : undefined });
      if (!r.ok) setMsg({ ok: false, text: offline(r) });
      else {
        setMsg({ ok: true, text: kind === 'refund' ? T(`سُجّل الاسترداد (${r.result?.number ?? ''})`, `Refund recorded (${r.result?.number ?? ''})`) : T(`سُجّل المبلغ — إيصال ${r.result?.number ?? ''}`, `Payment recorded — receipt ${r.result?.number ?? ''}`) });
        setPayId(newId('pay'));
        setReference('');
        setReason('');
        setMode(null);
      }
    } finally {
      setBusy(false);
    }
  };

  const submitVoid = async () => {
    setBusy(true);
    setMsg(null);
    try {
      const r = await voidInvoice(invoice.id, reason);
      if (!r.ok) setMsg({ ok: false, text: offline(r) });
      else {
        setMsg({ ok: true, text: T('أُلغيت الفاتورة.', 'Invoice voided.') });
        setMode(null);
      }
    } finally {
      setBusy(false);
    }
  };

  const print = () => {
    const rows = invoice.lines
      .map((l) => `<tr><td>${esc(l.description)}</td><td class="r">${l.quantity}</td><td class="r">${esc(fmt(l.unitPriceIqd))}</td><td class="r">${esc(fmt(l.quantity * l.unitPriceIqd))}</td></tr>`)
      .join('');
    const pays = mine
      .map((p) => `<tr><td>${esc(p.number)}</td><td>${esc(p.date)}</td><td>${esc(T(METHOD_LABEL[p.method][0], METHOD_LABEL[p.method][1]))}${p.kind === 'refund' ? ` (${esc(T('استرداد', 'refund'))})` : ''}</td><td class="r">${esc(fmt(p.kind === 'refund' ? -p.amountIqd : p.amountIqd))}</td></tr>`)
      .join('');
    const body =
      `<h1>${esc(clinicName)}</h1><h2>${esc(T('فاتورة', 'Invoice'))} ${esc(invoice.number)} — ${esc(invoice.date)}${invoice.status === 'void' ? ` — ${esc(T('ملغاة', 'VOID'))}` : ''}</h2>` +
      `<p>${esc(T('المريض', 'Patient'))}: <b>${esc(invoice.patientName)}</b> (${esc(invoice.patientCode)})</p>` +
      `<table><tr><th>${esc(T('البند', 'Item'))}</th><th class="r">${esc(T('الكمية', 'Qty'))}</th><th class="r">${esc(T('السعر', 'Price'))}</th><th class="r">${esc(T('المجموع', 'Amount'))}</th></tr>${rows}` +
      (invoice.discountIqd ? `<tr><td colspan="3">${esc(T('خصم', 'Discount'))}</td><td class="r">-${esc(fmt(invoice.discountIqd))}</td></tr>` : '') +
      `<tr class="tot"><td colspan="3">${esc(T('الإجمالي', 'Total'))}</td><td class="r">${esc(fmt(t.totalIqd))}</td></tr>` +
      `<tr class="tot"><td colspan="3">${esc(T('المدفوع', 'Paid'))}</td><td class="r">${esc(fmt(t.netPaidIqd))}</td></tr>` +
      `<tr class="tot"><td colspan="3">${esc(T('المتبقي', 'Balance'))}</td><td class="r">${esc(fmt(t.balanceIqd))}</td></tr></table>` +
      (mine.length ? `<table><tr><th>${esc(T('الإيصال', 'Receipt'))}</th><th>${esc(T('التاريخ', 'Date'))}</th><th>${esc(T('الطريقة', 'Method'))}</th><th class="r">${esc(T('المبلغ', 'Amount'))}</th></tr>${pays}</table>` : '');
    printDocument(`${T('فاتورة', 'Invoice')} ${invoice.number}`, isAr, body);
  };

  return (
    <Modal title={`${T('فاتورة', 'Invoice')} ${invoice.number}`} onClose={onClose} wide>
      <div className="space-y-3 text-xs">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <div className="font-bold text-[var(--clinic-ink)]">{invoice.patientName} <span className="text-[10px] text-[var(--clinic-secondary)]">{invoice.patientCode}</span></div>
            <div className="text-[11px] text-[var(--clinic-secondary)]">{invoice.date} · {T('أصدرها', 'Issued by')} {invoice.createdBy}{invoice.practitioner ? ` · ${T('الطبيب', 'Doctor')}: ${invoice.practitioner}` : ''}</div>
          </div>
          <div className="flex items-center gap-2">
            <StatusChip s={t.status} isAr={isAr} />
            <button type="button" className={btnGhost} onClick={print}><Printer className="h-3.5 w-3.5" /> {T('طباعة', 'Print')}</button>
          </div>
        </div>
        {invoice.status === 'void' && (
          <p className="rounded-lg bg-slate-500/10 px-3 py-2 text-[11px] text-[var(--clinic-secondary)]">{T('ملغاة', 'Voided')} · {invoice.voidedBy} · {invoice.voidReason}</p>
        )}

        <table className="w-full">
          <tbody>
            {invoice.lines.map((l) => (
              <tr key={l.id} className="border-b border-[var(--clinic-border)]">
                <td className="py-1.5 text-[var(--clinic-ink)]">{l.description} <span className="text-[10px] text-[var(--clinic-secondary)]">{T(KIND_LABEL[l.kind][0], KIND_LABEL[l.kind][1])}</span></td>
                <td className="py-1.5 text-end text-[var(--clinic-secondary)]" dir="ltr">{l.quantity} × {fmt(l.unitPriceIqd)}</td>
                <td className="py-1.5 text-end font-bold" dir="ltr">{fmt(l.quantity * l.unitPriceIqd)}</td>
              </tr>
            ))}
            {invoice.discountIqd > 0 && (
              <tr><td className="py-1 text-[var(--clinic-secondary)]" colSpan={2}>{T('خصم', 'Discount')}</td><td className="py-1 text-end" dir="ltr">-{fmt(invoice.discountIqd)}</td></tr>
            )}
          </tbody>
        </table>
        <div className="grid grid-cols-3 gap-2">
          <Stat label={T('الإجمالي', 'Total')} value={fmt(t.totalIqd)} />
          <Stat label={T('المدفوع', 'Paid')} value={fmt(t.netPaidIqd)} tone="good" />
          <Stat label={T('المتبقي', 'Balance')} value={fmt(t.balanceIqd)} tone={t.balanceIqd > 0 ? 'warn' : undefined} />
        </div>

        {mine.length > 0 && (
          <ul className="divide-y divide-[var(--clinic-border)] rounded-lg border border-[var(--clinic-border)] px-2">
            {mine.map((p) => (
              <li key={p.id} className="flex justify-between gap-2 py-1.5">
                <span>
                  <span className="font-mono text-[var(--clinic-secondary)]">{p.number}</span> · {p.date} · {T(METHOD_LABEL[p.method][0], METHOD_LABEL[p.method][1])}
                  {p.reference && ` · ${p.reference}`} · <span className="text-[10px] text-[var(--clinic-secondary)]">{p.recordedBy}</span>
                  {p.note && <span className="text-[10px] text-[var(--clinic-secondary)]"> · {p.note}</span>}
                </span>
                <span dir="ltr" className={`font-bold ${p.kind === 'refund' ? 'text-[var(--alert-critical)]' : 'text-[var(--alert-success)]'}`}>{p.kind === 'refund' ? '-' : '+'}{fmt(p.amountIqd)}</span>
              </li>
            ))}
          </ul>
        )}

        {msg && <p className={`rounded-lg px-3 py-2 font-bold ${msg.ok ? 'bg-[var(--alert-success-soft)] text-[var(--alert-success)]' : 'bg-[var(--alert-danger-soft)] text-[var(--alert-critical)]'}`}>{msg.text}</p>}

        {invoice.status === 'issued' && (
          <div className="flex flex-wrap gap-2">
            {t.balanceIqd > 0 && mode !== 'pay' && (
              <button type="button" className={btnPrimary} onClick={() => { setMode('pay'); setAmount(String(t.balanceIqd)); }}><Receipt className="h-3.5 w-3.5" /> {T('تسجيل دفعة', 'Record payment')}</button>
            )}
            {canFinance && t.netPaidIqd > 0 && mode !== 'refund' && (
              <button type="button" className={btnGhost} onClick={() => { setMode('refund'); setAmount(String(t.netPaidIqd)); }}><Undo2 className="h-3.5 w-3.5" /> {T('استرداد', 'Refund')}</button>
            )}
            {canFinance && t.netPaidIqd === 0 && mode !== 'void' && (
              <button type="button" className={btnGhost} onClick={() => setMode('void')}><Ban className="h-3.5 w-3.5" /> {T('إلغاء الفاتورة', 'Void invoice')}</button>
            )}
          </div>
        )}

        {invoice.status === 'issued' && (mode === 'pay' || mode === 'refund') && (
          <div className="space-y-2 rounded-xl border border-[var(--clinic-border)] bg-[var(--clinic-subtle)] p-3">
            <div className="font-bold text-[var(--clinic-ink)]">{mode === 'pay' ? T('تسجيل دفعة', 'Record payment') : T('استرداد مبلغ للمريض', 'Refund to patient')}</div>
            <div className="grid gap-2 sm:grid-cols-3">
              <input className={inputCls} dir="ltr" type="number" min={1} value={amount} onChange={(e) => setAmount(e.target.value)} placeholder="IQD" />
              <select className={inputCls} value={method} onChange={(e) => setMethod(e.target.value as PaymentMethod)}>
                {PAYMENT_METHODS.map((m) => <option key={m} value={m}>{T(METHOD_LABEL[m][0], METHOD_LABEL[m][1])}</option>)}
              </select>
              <input className={inputCls} dir="ltr" maxLength={120} placeholder={T('رقم المعاملة (اختياري)', 'Reference (optional)')} value={reference} onChange={(e) => setReference(e.target.value)} />
            </div>
            {mode === 'refund' && <input className={inputCls} maxLength={300} placeholder={T('سبب الاسترداد', 'Reason for the refund')} value={reason} onChange={(e) => setReason(e.target.value)} />}
            <div className="flex justify-end gap-2">
              <button type="button" className={btnGhost} onClick={() => setMode(null)}>{T('إلغاء', 'Cancel')}</button>
              <button
                type="button"
                className={btnPrimary}
                disabled={busy || !(Number(amount) > 0) || (mode === 'refund' && reason.trim().length < 3)}
                onClick={() => void submitMoney(mode === 'pay' ? 'payment' : 'refund')}
              >
                {busy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <CheckCircle2 className="h-3.5 w-3.5" />}
                {mode === 'pay' ? T(`استلام ${fmt(Number(amount) || 0)}`, `Receive ${fmt(Number(amount) || 0)}`) : T(`استرداد ${fmt(Number(amount) || 0)}`, `Refund ${fmt(Number(amount) || 0)}`)}
              </button>
            </div>
          </div>
        )}

        {invoice.status === 'issued' && mode === 'void' && (
          <div className="space-y-2 rounded-xl border border-[color-mix(in_srgb,var(--alert-critical)_30%,transparent)] bg-[var(--alert-danger-soft)] p-3">
            <div className="font-bold text-[var(--alert-critical)]">{T('إلغاء الفاتورة', 'Void invoice')}</div>
            <p className="text-[11px] text-[var(--clinic-secondary)]">{T('تبقى الفاتورة في السجل بعلامة «ملغاة» ولا تُحسب في الذمم.', 'The invoice stays on record marked void and no longer counts as owed.')}</p>
            <input className={inputCls} maxLength={300} placeholder={T('السبب (إلزامي)', 'Reason (required)')} value={reason} onChange={(e) => setReason(e.target.value)} />
            <div className="flex justify-end gap-2">
              <button type="button" className={btnGhost} onClick={() => setMode(null)}>{T('تراجع', 'Back')}</button>
              <button type="button" className="inline-flex items-center gap-1.5 rounded-lg bg-rose-600 px-3 py-2 text-xs font-bold text-white disabled:opacity-50" disabled={busy || reason.trim().length < 3} onClick={() => void submitVoid()}>
                <Ban className="h-3.5 w-3.5" /> {T('تأكيد الإلغاء', 'Confirm void')}
              </button>
            </div>
          </div>
        )}
      </div>
    </Modal>
  );
}

function Modal({ title, children, onClose, wide }: { title: string; children: React.ReactNode; onClose: () => void; wide?: boolean }) {
  return (
    <div className="glass-backdrop fixed inset-0 z-50 flex items-start justify-center overflow-y-auto p-4" role="dialog" aria-modal="true" onClick={onClose}>
      <div className={`my-8 w-full ${wide ? 'max-w-2xl' : 'max-w-xl'} rounded-2xl bg-[var(--clinic-card)] p-5 shadow-xl`} onClick={(e) => e.stopPropagation()}>
        <div className="mb-3 flex items-center justify-between">
          <h3 className="text-sm font-black text-[var(--clinic-ink)]">{title}</h3>
          <button type="button" onClick={onClose} className="rounded p-1 hover:bg-[var(--clinic-subtle)]" aria-label="Close">
            <X className="h-4 w-4" />
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}
