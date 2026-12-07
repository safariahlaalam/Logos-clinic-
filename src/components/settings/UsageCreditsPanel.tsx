'use client';

// Clinic "Usage & Credits" (wallet mode, clinic administrators): balances,
// credit packages, top-up requests (pending until LOGOS confirms payment),
// receipts and usage history. LOGOS Units and IQD prices only.

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Check, Clock, FileText, Loader2, Printer, RefreshCw, ShoppingCart, X } from 'lucide-react';
import { UsageWalletCards, type WalletView } from '@/components/settings/UsageWalletCards';
import { FEATURES } from '@/lib/subscription/catalog';

type Kind = 'ai' | 'whatsapp';
type Method = 'zaincash' | 'qicard' | 'bank_transfer' | 'cash';

interface Pkg {
  id: string;
  kind: Kind;
  nameAr: string;
  nameEn: string;
  units: number;
  priceIqd: number;
  validityDays: number | null;
}

interface Purchase {
  id: string;
  kind: Kind;
  packageId: string;
  packageNameAr: string | null;
  packageNameEn: string | null;
  units: number;
  priceIqd: number;
  validityDays: number | null;
  status: 'pending' | 'confirmed' | 'rejected' | 'reversed';
  paymentMethod: Method | null;
  paymentReference: string | null;
  receiptNumber: number | null;
  createdAt: string;
  decidedAt: string | null;
  requestedBy: string;
  expiresAt: string | null;
  decisionNote: string | null;
}

interface History {
  since: string;
  byFeature: Array<{ feature: string; units: number; uses: number }>;
  entries: Array<{ at: string; type: string; units: number; feature?: string | null; receipt?: number | null }>;
}

interface CreditsResponse {
  ok: boolean;
  mode: 'wallet' | 'quota';
  balances?: { ai: WalletView | null; whatsapp: WalletView | null; unavailable: boolean } | null;
  packages?: Pkg[];
  purchases?: Purchase[];
  history?: { ai: History; whatsapp: History } | null;
  creditsUnavailable?: boolean;
  error?: string;
  errorEn?: string;
}

const METHODS: Array<{ id: Method; ar: string; en: string }> = [
  { id: 'zaincash', ar: 'زين كاش', en: 'ZainCash' },
  { id: 'qicard', ar: 'كي كارد', en: 'QiCard' },
  { id: 'bank_transfer', ar: 'حوالة مصرفية', en: 'Bank transfer' },
  { id: 'cash', ar: 'نقداً لممثل LOGOS', en: 'Cash to a LOGOS representative' },
];

const fmt = (n: number) => n.toLocaleString('en-US');
const iqd = (n: number) => `${fmt(Math.round(n))} IQD`;
const day = (iso: string | null | undefined, isAr: boolean) =>
  iso ? new Date(iso).toLocaleDateString(isAr ? 'ar-IQ' : 'en-GB', { year: 'numeric', month: 'short', day: 'numeric' }) : '—';
const dateTime = (iso: string | null | undefined, isAr: boolean) =>
  iso ? new Date(iso).toLocaleString(isAr ? 'ar-IQ' : 'en-GB', { dateStyle: 'medium', timeStyle: 'short' }) : '—';

function newKey() {
  const c = globalThis.crypto;
  return c && 'randomUUID' in c ? c.randomUUID().replace(/-/g, '') : `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 12)}`;
}

function featureName(id: string | null | undefined, isAr: boolean): string {
  if (!id) return isAr ? 'أخرى' : 'Other';
  if (id === 'whatsapp_template') return isAr ? 'رسالة تذكير واتساب' : 'WhatsApp reminder';
  const f = FEATURES.find((x) => x.id === id);
  return f ? (isAr ? f.nameAr : f.nameEn) : isAr ? 'أخرى' : 'Other';
}

const ENTRY_LABEL: Record<string, [string, string]> = {
  usage: ['استخدام', 'Usage'],
  renew_included: ['تجديد الرصيد الشهري', 'Monthly renewal'],
  purchase_credit: ['شحن رصيد', 'Top-up credited'],
  manual_credit: ['رصيد مضاف من LOGOS', 'Credit added by LOGOS'],
  expire_lot: ['انتهاء صلاحية رصيد', 'Credit expired'],
  reverse_lot: ['استرداد رصيد', 'Credit reversed'],
};

const STATUS: Record<Purchase['status'], { ar: string; en: string; cls: string }> = {
  pending: { ar: 'بانتظار تأكيد الدفع', en: 'Waiting for payment confirmation', cls: 'bg-amber-500/10 text-amber-700 dark:text-amber-300' },
  confirmed: { ar: 'تمت الإضافة', en: 'Credited', cls: 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-300' },
  rejected: { ar: 'مرفوض', en: 'Rejected', cls: 'bg-rose-500/10 text-rose-700 dark:text-rose-300' },
  reversed: { ar: 'مسترد', en: 'Reversed', cls: 'bg-slate-500/10 text-[var(--clinic-secondary)]' },
};

export function UsageCreditsPanel({
  isAr,
  fallback,
}: {
  isAr: boolean;
  fallback: { ai: WalletView | null; whatsapp: WalletView | null; unavailable: boolean };
}) {
  const [data, setData] = useState<CreditsResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState<'buy' | 'requests' | 'history'>('buy');
  const [receipt, setReceipt] = useState<Purchase | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch('/api/wallet', { cache: 'no-store' });
      setData((await res.json()) as CreditsResponse);
    } catch {
      setData(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const balances = data?.balances ?? fallback;
  const pendingCount = (data?.purchases ?? []).filter((p) => p.status === 'pending').length;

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
    <div className="space-y-3">
      <div className="flex items-center justify-between gap-2">
        <div className="text-xs font-black text-[var(--clinic-secondary)]">{isAr ? 'الرصيد والاستخدام (بوحدات LOGOS)' : 'Usage & credits (LOGOS Units)'}</div>
        <button type="button" onClick={() => void load()} className="flex items-center gap-1 text-[11px] font-bold text-[var(--clinic-secondary)] hover:text-[var(--clinic-ink)]">
          <RefreshCw className={`h-3 w-3 ${loading ? 'animate-spin' : ''}`} /> {isAr ? 'تحديث' : 'Refresh'}
        </button>
      </div>
      <UsageWalletCards ai={balances.ai} whatsapp={balances.whatsapp} unavailable={balances.unavailable} isAr={isAr} />

      {data?.mode === 'wallet' && (
        <div className="space-y-3 rounded-2xl border border-[var(--clinic-border)] bg-[var(--clinic-card)] p-3">
          <div className="flex flex-wrap gap-1">
            {tabBtn('buy', isAr ? 'شراء رصيد' : 'Buy credits')}
            {tabBtn('requests', isAr ? 'طلباتي والإيصالات' : 'My top-ups & receipts', pendingCount)}
            {tabBtn('history', isAr ? 'سجل الاستخدام' : 'Usage history')}
          </div>
          {data.creditsUnavailable && (
            <p className="rounded-lg bg-amber-500/10 px-3 py-2 text-xs font-bold text-amber-700 dark:text-amber-300">
              {isAr ? 'تعذر تحميل الباقات والطلبات الآن. حاول لاحقاً.' : 'Packages and requests could not be loaded right now. Try again later.'}
            </p>
          )}
          {tab === 'buy' && <BuyCredits isAr={isAr} packages={data.packages ?? []} onDone={() => { void load(); setTab('requests'); }} />}
          {tab === 'requests' && <MyRequests isAr={isAr} purchases={data.purchases ?? []} onChanged={() => void load()} onReceipt={setReceipt} />}
          {tab === 'history' && <UsageHistoryView isAr={isAr} history={data.history ?? null} />}
        </div>
      )}
      {receipt && <ReceiptModal isAr={isAr} p={receipt} onClose={() => setReceipt(null)} />}
    </div>
  );
}

function BuyCredits({ isAr, packages, onDone }: { isAr: boolean; packages: Pkg[]; onDone: () => void }) {
  const [kind, setKind] = useState<Kind>('ai');
  const [selected, setSelected] = useState<string | null>(null);
  const [method, setMethod] = useState<Method | null>(null);
  const [key, setKey] = useState(newKey);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const list = useMemo(() => packages.filter((p) => p.kind === kind), [packages, kind]);
  const pkg = list.find((p) => p.id === selected) ?? null;

  const submit = async () => {
    if (!pkg || !method) return;
    setBusy(true);
    setErr(null);
    try {
      const res = await fetch('/api/wallet', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'request-purchase', packageId: pkg.id, paymentMethod: method, idempotencyKey: key }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok || !json.ok) {
        setErr((isAr ? json.error : json.errorEn) || json.error || (isAr ? 'تعذر إرسال الطلب.' : 'Could not send the request.'));
        return;
      }
      setSelected(null);
      setMethod(null);
      setKey(newKey());
      onDone();
    } catch {
      setErr(isAr ? 'لا يوجد اتصال. حاول مرة أخرى.' : 'No connection. Try again.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-3">
      <div className="flex gap-1">
        {(['ai', 'whatsapp'] as Kind[]).map((k) => (
          <button
            key={k}
            type="button"
            onClick={() => {
              setKind(k);
              setSelected(null);
            }}
            className={`rounded-full border px-3 py-1 text-[11px] font-bold ${kind === k ? 'border-[var(--clinic-accent)] text-[var(--clinic-accent)]' : 'border-[var(--clinic-border)] text-[var(--clinic-secondary)]'}`}
          >
            {k === 'ai' ? (isAr ? 'رصيد الذكاء الاصطناعي' : 'AI credits') : isAr ? 'رصيد واتساب' : 'WhatsApp credits'}
          </button>
        ))}
      </div>

      {list.length === 0 ? (
        <p className="text-xs text-[var(--clinic-secondary)]">{isAr ? 'لا توجد باقات متاحة حالياً.' : 'No packages available right now.'}</p>
      ) : (
        <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
          {list.map((p) => (
            <button
              key={p.id}
              type="button"
              onClick={() => setSelected(p.id)}
              className={`rounded-xl border p-3 text-start transition ${selected === p.id ? 'border-[var(--clinic-accent)] bg-[var(--clinic-accent-soft)]' : 'border-[var(--clinic-border)] hover:border-[var(--clinic-accent)]'}`}
            >
              <div className="text-sm font-black text-[var(--clinic-ink)]">{isAr ? p.nameAr : p.nameEn}</div>
              <div className="mt-1 text-lg font-black text-[var(--clinic-accent)]" dir="ltr">{iqd(p.priceIqd)}</div>
              <div className="text-[11px] text-[var(--clinic-secondary)]">
                <span dir="ltr">{fmt(p.units)}</span> {isAr ? 'وحدة LOGOS' : 'LOGOS Units'} ·{' '}
                {p.validityDays ? (isAr ? `صالحة ${p.validityDays} يوماً` : `valid ${p.validityDays} days`) : isAr ? 'بلا انتهاء' : 'no expiry'}
              </div>
            </button>
          ))}
        </div>
      )}

      {pkg && (
        <div className="space-y-2 rounded-xl border border-[var(--clinic-border)] bg-[var(--clinic-subtle)] p-3">
          <div className="text-xs font-bold text-[var(--clinic-ink)]">{isAr ? 'طريقة الدفع' : 'Payment method'}</div>
          <div className="flex flex-wrap gap-2">
            {METHODS.map((m) => (
              <label key={m.id} className={`flex cursor-pointer items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs ${method === m.id ? 'border-[var(--clinic-accent)] text-[var(--clinic-ink)]' : 'border-[var(--clinic-border)] text-[var(--clinic-secondary)]'}`}>
                <input type="radio" name="logos-pay-method" checked={method === m.id} onChange={() => setMethod(m.id)} />
                {isAr ? m.ar : m.en}
              </label>
            ))}
          </div>
          <p className="text-[11px] leading-relaxed text-[var(--clinic-secondary)]">
            {isAr
              ? 'يُسجّل الطلب بانتظار الدفع، ولا تُضاف الوحدات إلا بعد أن يؤكد فريق LOGOS استلام المبلغ. بعد الدفع أضف رقم الحوالة في «طلباتي» لتسريع التأكيد. يصدر إيصال عند التأكيد.'
              : 'The request waits for payment. Units are added only after the LOGOS team confirms the money arrived. After paying, add the transfer reference under "My top-ups" to speed this up. A receipt is issued on confirmation.'}
          </p>
          {err && <p className="text-xs font-bold text-rose-600">{err}</p>}
          <button
            type="button"
            disabled={!method || busy}
            onClick={() => void submit()}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--clinic-accent)] px-3 py-2 text-xs font-bold text-white disabled:opacity-50"
          >
            {busy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <ShoppingCart className="h-3.5 w-3.5" />}
            {isAr ? `طلب شحن ${fmt(pkg.units)} وحدة مقابل ${iqd(pkg.priceIqd)}` : `Request ${fmt(pkg.units)} units for ${iqd(pkg.priceIqd)}`}
          </button>
        </div>
      )}
    </div>
  );
}

function MyRequests({ isAr, purchases, onChanged, onReceipt }: { isAr: boolean; purchases: Purchase[]; onChanged: () => void; onReceipt: (p: Purchase) => void }) {
  const [refs, setRefs] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);

  const saveRef = async (p: Purchase) => {
    setBusy(p.id);
    setErr(null);
    try {
      const res = await fetch('/api/wallet', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'attach-reference', purchaseId: p.id, reference: refs[p.id] ?? '' }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok || !json.ok) setErr((isAr ? json.error : json.errorEn) || json.error || 'Error');
      else {
        setRefs((r) => ({ ...r, [p.id]: '' }));
        onChanged();
      }
    } finally {
      setBusy(null);
    }
  };

  if (purchases.length === 0) {
    return <p className="text-xs text-[var(--clinic-secondary)]">{isAr ? 'لا توجد طلبات شحن بعد.' : 'No top-up requests yet.'}</p>;
  }
  return (
    <div className="space-y-2">
      {err && <p className="text-xs font-bold text-rose-600">{err}</p>}
      {purchases.map((p) => (
        <div key={p.id} className="rounded-xl border border-[var(--clinic-border)] p-3 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="font-bold text-[var(--clinic-ink)]">
              {isAr ? p.packageNameAr || p.packageId : p.packageNameEn || p.packageId} · <span dir="ltr">{fmt(p.units)}</span> {isAr ? 'وحدة' : 'units'} ·{' '}
              <span dir="ltr">{iqd(p.priceIqd)}</span>
            </div>
            <span className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${STATUS[p.status].cls}`}>{isAr ? STATUS[p.status].ar : STATUS[p.status].en}</span>
          </div>
          <div className="mt-1 text-[11px] text-[var(--clinic-secondary)]">
            {dateTime(p.createdAt, isAr)}
            {p.paymentMethod && <> · {isAr ? METHODS.find((m) => m.id === p.paymentMethod)?.ar : METHODS.find((m) => m.id === p.paymentMethod)?.en}</>}
            {p.paymentReference && (
              <>
                {' '}· {isAr ? 'رقم الحوالة' : 'Reference'}: <span dir="ltr" className="font-mono">{p.paymentReference}</span>
              </>
            )}
          </div>
          {p.status === 'rejected' && p.decisionNote && (
            <div className="mt-1 text-[11px] text-rose-600">{isAr ? 'سبب الرفض' : 'Reason'}: {p.decisionNote}</div>
          )}
          {p.status === 'pending' && (
            <div className="mt-2 flex flex-wrap items-center gap-2">
              <Clock className="h-3.5 w-3.5 text-amber-600" />
              <input
                value={refs[p.id] ?? ''}
                onChange={(e) => setRefs((r) => ({ ...r, [p.id]: e.target.value }))}
                placeholder={isAr ? 'رقم الحوالة / المعاملة' : 'Transfer / transaction reference'}
                dir="ltr"
                maxLength={120}
                className="min-w-[200px] flex-1 rounded-lg border border-[var(--clinic-border)] bg-[var(--clinic-card)] px-2 py-1.5 text-xs text-[var(--clinic-ink)]"
              />
              <button
                type="button"
                disabled={(refs[p.id] ?? '').trim().length < 3 || busy !== null}
                onClick={() => void saveRef(p)}
                className="inline-flex items-center gap-1 rounded-lg bg-[var(--clinic-accent)] px-2.5 py-1.5 text-xs font-bold text-white disabled:opacity-50"
              >
                {busy === p.id ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Check className="h-3.5 w-3.5" />} {isAr ? 'حفظ الرقم' : 'Save reference'}
              </button>
            </div>
          )}
          {p.status === 'confirmed' && (
            <div className="mt-2 flex flex-wrap items-center gap-3 text-[11px] text-[var(--clinic-secondary)]">
              <span>{isAr ? 'أضيفت في' : 'Credited on'} {day(p.decidedAt, isAr)}</span>
              {p.expiresAt && <span>{isAr ? 'تنتهي في' : 'Expires'} {day(p.expiresAt, isAr)}</span>}
              <button type="button" onClick={() => onReceipt(p)} className="inline-flex items-center gap-1 font-bold text-[var(--clinic-accent)] hover:underline">
                <FileText className="h-3.5 w-3.5" /> {isAr ? `الإيصال رقم ${p.receiptNumber}` : `Receipt #${p.receiptNumber}`}
              </button>
            </div>
          )}
        </div>
      ))}
    </div>
  );
}

function UsageHistoryView({ isAr, history }: { isAr: boolean; history: { ai: History; whatsapp: History } | null }) {
  const [kind, setKind] = useState<Kind>('ai');
  if (!history) return <p className="text-xs text-[var(--clinic-secondary)]">{isAr ? 'السجل غير متاح الآن.' : 'History is not available right now.'}</p>;
  const h = history[kind];
  const total = h.byFeature.reduce((n, f) => n + f.units, 0);
  return (
    <div className="space-y-3">
      <div className="flex gap-1">
        {(['ai', 'whatsapp'] as Kind[]).map((k) => (
          <button
            key={k}
            type="button"
            onClick={() => setKind(k)}
            className={`rounded-full border px-3 py-1 text-[11px] font-bold ${kind === k ? 'border-[var(--clinic-accent)] text-[var(--clinic-accent)]' : 'border-[var(--clinic-border)] text-[var(--clinic-secondary)]'}`}
          >
            {k === 'ai' ? (isAr ? 'الذكاء الاصطناعي' : 'AI') : isAr ? 'واتساب' : 'WhatsApp'}
          </button>
        ))}
      </div>
      <div>
        <div className="mb-1 text-[11px] font-bold text-[var(--clinic-secondary)]">
          {isAr ? `الاستهلاك منذ ${day(h.since, isAr)}` : `Used since ${day(h.since, isAr)}`}: <span dir="ltr">{fmt(total)}</span> {isAr ? 'وحدة' : 'units'}
        </div>
        {h.byFeature.length === 0 ? (
          <p className="text-xs text-[var(--clinic-secondary)]">{isAr ? 'لا استهلاك بعد في هذه الفترة.' : 'No usage in this period yet.'}</p>
        ) : (
          <div className="space-y-1">
            {h.byFeature.map((f) => (
              <div key={f.feature} className="flex items-center gap-2 text-xs">
                <div className="w-48 shrink-0 truncate text-[var(--clinic-ink)]">{featureName(f.feature, isAr)}</div>
                <div className="h-2 flex-1 overflow-hidden rounded-full bg-[var(--clinic-subtle)]">
                  <div className="h-full rounded-full bg-[var(--clinic-accent)]" style={{ width: `${total ? Math.max(2, Math.round((f.units / total) * 100)) : 0}%` }} />
                </div>
                <div className="w-28 shrink-0 text-end text-[var(--clinic-secondary)]" dir="ltr">
                  {fmt(f.units)} · {fmt(f.uses)}×
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
      <div>
        <div className="mb-1 text-[11px] font-bold text-[var(--clinic-secondary)]">{isAr ? 'آخر الحركات' : 'Latest activity'}</div>
        {h.entries.length === 0 ? (
          <p className="text-xs text-[var(--clinic-secondary)]">{isAr ? 'لا حركات بعد.' : 'No activity yet.'}</p>
        ) : (
          <ul className="max-h-64 divide-y divide-[var(--clinic-border)] overflow-y-auto text-xs">
            {h.entries.map((e, i) => (
              <li key={`${e.at}-${i}`} className="flex items-center justify-between gap-2 py-1.5">
                <span className="text-[var(--clinic-ink)]">
                  {e.type === 'usage' ? featureName(e.feature, isAr) : isAr ? ENTRY_LABEL[e.type]?.[0] ?? e.type : ENTRY_LABEL[e.type]?.[1] ?? e.type}
                  {e.receipt ? <span className="text-[var(--clinic-secondary)]"> · #{e.receipt}</span> : null}
                </span>
                <span className="flex items-center gap-3">
                  <span className="text-[10px] text-[var(--clinic-secondary)]">{dateTime(e.at, isAr)}</span>
                  <span className={`w-16 text-end font-bold ${e.units < 0 ? 'text-[var(--clinic-ink)]' : 'text-emerald-600'}`} dir="ltr">
                    {e.units > 0 ? `+${fmt(e.units)}` : fmt(e.units)}
                  </span>
                </span>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c] as string);

function ReceiptModal({ isAr, p, onClose }: { isAr: boolean; p: Purchase; onClose: () => void }) {
  const rows: Array<[string, string]> = [
    [isAr ? 'رقم الإيصال' : 'Receipt number', String(p.receiptNumber ?? '—')],
    [isAr ? 'تاريخ التأكيد' : 'Confirmed on', dateTime(p.decidedAt, isAr)],
    [isAr ? 'تاريخ الطلب' : 'Requested on', dateTime(p.createdAt, isAr)],
    [isAr ? 'الباقة' : 'Package', (isAr ? p.packageNameAr : p.packageNameEn) || p.packageId],
    [isAr ? 'الرصيد' : 'Credit', `${fmt(p.units)} ${isAr ? 'وحدة LOGOS' : 'LOGOS Units'} (${p.kind === 'ai' ? (isAr ? 'ذكاء اصطناعي' : 'AI') : isAr ? 'واتساب' : 'WhatsApp'})`],
    [isAr ? 'المبلغ' : 'Amount', iqd(p.priceIqd)],
    [isAr ? 'طريقة الدفع' : 'Payment method', p.paymentMethod ? (isAr ? METHODS.find((m) => m.id === p.paymentMethod)?.ar : METHODS.find((m) => m.id === p.paymentMethod)?.en) ?? p.paymentMethod : '—'],
    [isAr ? 'مرجع الدفع' : 'Payment reference', p.paymentReference || '—'],
    [isAr ? 'الصلاحية' : 'Valid until', p.expiresAt ? day(p.expiresAt, isAr) : isAr ? 'بلا انتهاء' : 'No expiry'],
    [isAr ? 'طلبه' : 'Requested by', p.requestedBy],
  ];
  const title = isAr ? 'إيصال شحن رصيد — LOGOS Clinic' : 'Credit top-up receipt — LOGOS Clinic';
  const note = isAr ? 'صدر هذا الإيصال بعد أن أكد فريق LOGOS استلام الدفع.' : 'Issued after the LOGOS team confirmed the payment was received.';

  const print = () => {
    const w = window.open('', '_blank', 'width=640,height=800');
    if (!w) return;
    const body = rows.map(([k, v]) => `<tr><th>${esc(k)}</th><td>${esc(v)}</td></tr>`).join('');
    w.document.write(
      `<!DOCTYPE html><html dir="${isAr ? 'rtl' : 'ltr'}" lang="${isAr ? 'ar' : 'en'}"><head><meta charset="utf-8"><title>${esc(title)}</title>` +
        `<style>body{font-family:system-ui,Tahoma,sans-serif;padding:32px;color:#0f172a}h1{font-size:18px}table{width:100%;border-collapse:collapse;margin-top:16px}th,td{border-bottom:1px solid #e2e8f0;padding:8px;text-align:start;font-size:13px}th{color:#475569;width:40%}p{font-size:12px;color:#475569}</style>` +
        `</head><body><h1>${esc(title)}</h1><table>${body}</table><p>${esc(note)}</p><script>window.onload=function(){window.print()}</script></body></html>`
    );
    w.document.close();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4" role="dialog" aria-modal="true" onClick={onClose}>
      <div className="w-full max-w-md rounded-2xl bg-[var(--clinic-card)] p-5 shadow-xl" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-black text-[var(--clinic-ink)]">{title}</h3>
          <button type="button" onClick={onClose} aria-label={isAr ? 'إغلاق' : 'Close'} className="rounded p-1 hover:bg-[var(--clinic-subtle)]">
            <X className="h-4 w-4" />
          </button>
        </div>
        <dl className="mt-3 grid grid-cols-2 gap-x-3 gap-y-2 text-xs">
          {rows.map(([k, v]) => (
            <React.Fragment key={k}>
              <dt className="text-[var(--clinic-secondary)]">{k}</dt>
              <dd className="font-bold text-[var(--clinic-ink)]">{v}</dd>
            </React.Fragment>
          ))}
        </dl>
        <p className="mt-3 text-[11px] text-[var(--clinic-secondary)]">{note}</p>
        <button type="button" onClick={print} className="mt-3 inline-flex items-center gap-1.5 rounded-lg bg-[var(--clinic-accent)] px-3 py-2 text-xs font-bold text-white">
          <Printer className="h-3.5 w-3.5" /> {isAr ? 'طباعة / حفظ PDF' : 'Print / save as PDF'}
        </button>
      </div>
    </div>
  );
}
