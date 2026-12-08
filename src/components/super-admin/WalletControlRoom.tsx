'use client';

// Owner control room for LOGOS Unit wallets: top-up review, packages (with
// internal cost and margin), unit rates, manual credits, policy, contribution
// report and wallet audit. Every change asks for a reason and is audited.

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Check, Loader2, Plus, RefreshCw, Undo2, X } from 'lucide-react';

type Kind = 'ai' | 'whatsapp';

interface OwnerPackage {
  id: string;
  kind: Kind;
  nameAr: string;
  nameEn: string;
  units: number;
  priceIqd: number;
  validityDays: number | null;
  estimatedCostIqd: number;
  targetMarginPct: number | null;
  marginPct?: number;
  active: boolean;
  sortOrder: number;
}

interface OwnerPurchase {
  id: string;
  clinicId: string;
  kind: Kind;
  packageId: string;
  packageNameAr: string | null;
  packageNameEn: string | null;
  units: number;
  priceIqd: number;
  status: 'pending' | 'confirmed' | 'rejected' | 'reversed';
  paymentMethod: string | null;
  paymentReference: string | null;
  receiptNumber: number | null;
  createdAt: string;
  decidedAt: string | null;
  requestedBy: string;
  estimatedCostIqd: number;
  paymentFeeIqd: number;
  contributionIqd: number | null;
  decisionReason: string | null;
  lotId: string | null;
  unitsRemaining: number | null;
}

interface RateRow {
  kind: Kind;
  task: string;
  unitsPerUse: number;
  per1kTokens: number;
}

interface Policy {
  clinicId: string;
  consumptionOrder: 'included_first' | 'purchased_first';
  rolloverIncluded: boolean;
  reservationTtlSeconds: number;
}

interface Report {
  from: string;
  to: string;
  byPackage: Array<{ packageId: string; kind: Kind; nameAr: string | null; nameEn: string | null; purchases: number; units: number; revenueIqd: number; estimatedCostIqd: number; paymentFeesIqd: number; contributionIqd: number; marginPct: number | null }>;
  totals: { purchases: number; revenueIqd: number; estimatedCostIqd: number; paymentFeesIqd: number; contributionIqd: number };
  reversed: { purchases: number; revenueIqd: number };
  pending: { purchases: number; valueIqd: number };
  unitsUsed: { ai: number; whatsapp: number };
}

interface AuditRow {
  id: number;
  at: string;
  adminId: string;
  action: string;
  clinicId: string | null;
  reason: string;
}

interface Overview {
  ok: boolean;
  configured: boolean;
  walletMode?: boolean;
  message?: string;
  error?: string;
  packages?: OwnerPackage[];
  pending?: OwnerPurchase[];
  recent?: OwnerPurchase[];
  rates?: RateRow[];
  defaultRates?: { ai: Record<string, { base: number; per1kTokens: number }>; whatsapp: Record<string, number> };
  tasks?: { ai: Array<{ id: string; nameAr: string; nameEn: string }>; whatsapp: Array<{ id: string; nameAr: string; nameEn: string }> };
  policies?: Policy[];
  report?: Report;
  audit?: AuditRow[];
}

const inputCls = 'w-full rounded-lg border border-slate-700 bg-slate-900 px-2 py-1.5 text-xs text-slate-100 focus:border-[color-mix(in_srgb,var(--clinic-accent)_60%,transparent)] focus:outline-none';
const btn = 'inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-bold disabled:opacity-50';
const iqd = (n: number | null | undefined) => (n == null ? '—' : `${Math.round(n).toLocaleString('en-US')} IQD`);
const num = (n: number | null | undefined) => (n == null ? '—' : n.toLocaleString('en-US'));
const when = (iso: string | null | undefined) => (iso ? new Date(iso).toLocaleString('en-GB', { dateStyle: 'medium', timeStyle: 'short' }) : '—');

const METHOD: Record<string, { ar: string; en: string }> = {
  zaincash: { ar: 'زين كاش', en: 'ZainCash' },
  qicard: { ar: 'كي كارد', en: 'QiCard' },
  bank_transfer: { ar: 'حوالة مصرفية', en: 'Bank transfer' },
  cash: { ar: 'نقداً', en: 'Cash' },
};

const EMPTY_PACKAGE: OwnerPackage = {
  id: '',
  kind: 'ai',
  nameAr: '',
  nameEn: '',
  units: 500,
  priceIqd: 25000,
  validityDays: 90,
  estimatedCostIqd: 0,
  targetMarginPct: null,
  active: true,
  sortOrder: 0,
};

function Section({ title, children, right }: { title: string; children: React.ReactNode; right?: React.ReactNode }) {
  return (
    <section className="rounded-2xl border border-slate-800 bg-slate-900/50 p-4">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <h3 className="font-bold text-white">{title}</h3>
        {right}
      </div>
      {children}
    </section>
  );
}

export function WalletControlRoom({ ownerKey, t }: { ownerKey: string; t: (ar: string, en: string) => string }) {
  const [data, setData] = useState<Overview | null>(null);
  const [loading, setLoading] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  const call = useCallback(
    async (body?: Record<string, unknown>) => {
      const res = await fetch('/api/super-admin/wallet', {
        method: body ? 'POST' : 'GET',
        cache: 'no-store',
        headers: { 'x-owner-key': ownerKey, ...(body ? { 'Content-Type': 'application/json' } : {}) },
        body: body ? JSON.stringify(body) : undefined,
      });
      const json = await res.json().catch(() => ({}));
      return { ok: res.ok && json.ok !== false, data: json };
    },
    [ownerKey]
  );

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const r = await call();
      setData(r.data as Overview);
    } finally {
      setLoading(false);
    }
  }, [call]);

  useEffect(() => {
    void load();
  }, [load]);

  /** Runs one change; returns true on success. */
  const act = useCallback(
    async (id: string, body: Record<string, unknown>, done: string) => {
      setBusy(id);
      setMsg(null);
      try {
        const r = await call(body);
        if (!r.ok) {
          setMsg({ ok: false, text: String(r.data.error || r.data.code || t('تعذر التنفيذ', 'Failed')) });
          return false;
        }
        setMsg({ ok: true, text: done });
        await load();
        return true;
      } finally {
        setBusy(null);
      }
    },
    [call, load, t]
  );

  if (!data) {
    return (
      <Section title={t('الأرصدة وشحن الوحدات', 'Wallets & credit top-ups')}>
        <p className="flex items-center gap-2 text-sm text-slate-400">
          <Loader2 className="h-4 w-4 animate-spin" /> {t('جاري التحميل…', 'Loading…')}
        </p>
      </Section>
    );
  }
  if (!data.configured || !data.ok) {
    return (
      <Section title={t('الأرصدة وشحن الوحدات', 'Wallets & credit top-ups')} right={<RefreshButton onClick={load} loading={loading} t={t} />}>
        <p className="text-sm text-amber-300">
          {data.error ||
            t(
              'Supabase غير مهيأ على هذا الخادم: الأرصدة والباقات وطلبات الشحن غير متاحة هنا.',
              data.message || 'Supabase is not configured on this server.'
            )}
        </p>
      </Section>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-lg font-black text-white">{t('الأرصدة وشحن الوحدات', 'Wallets & credit top-ups')}</h2>
        <div className="flex items-center gap-2">
          <span className={`rounded-full border px-2.5 py-0.5 text-[11px] font-bold ${data.walletMode ? 'border-[color-mix(in_srgb,var(--alert-success)_30%,transparent)] bg-[var(--alert-success-soft)] text-emerald-300' : 'border-[color-mix(in_srgb,var(--alert-warning)_30%,transparent)] bg-[var(--alert-warning-soft)] text-amber-300'}`}>
            {data.walletMode ? t('وضع المحفظة مفعّل على هذا الخادم', 'Wallet mode on for this server') : t('وضع المحفظة غير مفعّل هنا (LOGOS_WALLET)', 'Wallet mode off here (LOGOS_WALLET)')}
          </span>
          <RefreshButton onClick={load} loading={loading} t={t} />
        </div>
      </div>
      {msg && (
        <p className={`rounded-lg px-3 py-2 text-xs font-bold ${msg.ok ? 'bg-[var(--alert-success-soft)] text-emerald-300' : 'bg-[var(--alert-danger-soft)] text-rose-300'}`}>{msg.text}</p>
      )}

      <PendingTopUps items={data.pending ?? []} busy={busy} act={act} t={t} />
      {data.report && <ReportView initial={data.report} call={call} t={t} />}
      <PackagesEditor packages={data.packages ?? []} busy={busy} act={act} t={t} />
      <RatesEditor data={data} busy={busy} act={act} t={t} />
      <ManualCredit busy={busy} act={act} t={t} />
      <RecentPurchases items={data.recent ?? []} busy={busy} act={act} t={t} />
      <PolicyEditor policies={data.policies ?? []} busy={busy} act={act} t={t} />
      <AuditList rows={data.audit ?? []} t={t} />
    </div>
  );
}

type Act = (id: string, body: Record<string, unknown>, done: string) => Promise<boolean>;
type T = (ar: string, en: string) => string;

function RefreshButton({ onClick, loading, t }: { onClick: () => void; loading: boolean; t: T }) {
  return (
    <button type="button" onClick={onClick} className="rounded-lg border border-slate-700 p-1.5 text-slate-200 hover:bg-slate-800" title={t('تحديث', 'Refresh')}>
      <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
    </button>
  );
}

function PendingTopUps({ items, busy, act, t }: { items: OwnerPurchase[]; busy: string | null; act: Act; t: T }) {
  const [form, setForm] = useState<Record<string, { reason: string; ref: string; fee: string }>>({});
  const f = (id: string) => form[id] ?? { reason: '', ref: '', fee: '' };
  const set = (id: string, patch: Partial<{ reason: string; ref: string; fee: string }>) => setForm((s) => ({ ...s, [id]: { ...f(id), ...patch } }));
  return (
    <Section title={`${t('طلبات شحن بانتظار التأكيد', 'Top-ups waiting for confirmation')} (${items.length})`}>
      {items.length === 0 ? (
        <p className="text-sm text-slate-400">{t('لا توجد طلبات معلقة.', 'Nothing pending.')}</p>
      ) : (
        <div className="space-y-3">
          {items.map((p) => (
            <article key={p.id} className="rounded-xl border border-slate-700 bg-slate-950/40 p-3 text-xs text-slate-200">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <div className="font-bold text-white">
                  {p.clinicId} · {t(p.packageNameAr || p.packageId, p.packageNameEn || p.packageId)} · {num(p.units)} {p.kind === 'ai' ? t('وحدة ذكاء', 'AI units') : t('وحدة واتساب', 'WhatsApp units')}
                </div>
                <div className="font-black text-teal-300">{iqd(p.priceIqd)}</div>
              </div>
              <div className="mt-1 text-slate-400">
                {t('الطريقة', 'Method')}: {p.paymentMethod ? t(METHOD[p.paymentMethod]?.ar ?? p.paymentMethod, METHOD[p.paymentMethod]?.en ?? p.paymentMethod) : '—'} · {t('مرجع العيادة', 'Clinic reference')}:{' '}
                <span dir="ltr" className="font-mono text-slate-200">{p.paymentReference || '—'}</span> · {t('طلبه', 'Requested by')} {p.requestedBy} · {when(p.createdAt)}
              </div>
              <div className="mt-2 grid gap-2 sm:grid-cols-4">
                <input className={inputCls} placeholder={t('السبب (إلزامي)', 'Reason (required)')} value={f(p.id).reason} onChange={(e) => set(p.id, { reason: e.target.value })} />
                <input className={inputCls} dir="ltr" placeholder={t('مرجع الدفع المؤكد (اختياري)', 'Confirmed payment ref (optional)')} value={f(p.id).ref} onChange={(e) => set(p.id, { ref: e.target.value })} />
                <input className={inputCls} dir="ltr" type="number" min={0} placeholder={t('رسوم الدفع IQD', 'Payment fee IQD')} value={f(p.id).fee} onChange={(e) => set(p.id, { fee: e.target.value })} />
                <div className="flex gap-2">
                  <button
                    type="button"
                    disabled={busy !== null || f(p.id).reason.trim().length < 3}
                    onClick={() =>
                      void act(
                        `c-${p.id}`,
                        { action: 'confirm-purchase', purchaseId: p.id, reason: f(p.id).reason, paymentReference: f(p.id).ref, paymentFeeIqd: Number(f(p.id).fee || 0) },
                        t('تم التأكيد وأضيفت الوحدات وصدر الإيصال', 'Confirmed: units credited and receipt issued')
                      )
                    }
                    className={`${btn} bg-emerald-600 text-white hover:bg-emerald-500`}
                  >
                    {busy === `c-${p.id}` ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Check className="h-3.5 w-3.5" />} {t('تأكيد الدفع', 'Confirm payment')}
                  </button>
                  <button
                    type="button"
                    disabled={busy !== null || f(p.id).reason.trim().length < 3}
                    onClick={() => void act(`r-${p.id}`, { action: 'reject-purchase', purchaseId: p.id, reason: f(p.id).reason }, t('تم رفض الطلب', 'Request rejected'))}
                    className={`${btn} border border-[color-mix(in_srgb,var(--alert-critical)_40%,transparent)] text-rose-300 hover:bg-[var(--alert-danger-soft)]`}
                  >
                    <X className="h-3.5 w-3.5" /> {t('رفض', 'Reject')}
                  </button>
                </div>
              </div>
              <p className="mt-1 text-[10px] text-slate-500">{t('السبب يظهر للعيادة عند الرفض.', 'The reason is shown to the clinic when rejected.')}</p>
            </article>
          ))}
        </div>
      )}
    </Section>
  );
}

function ReportView({ initial, call, t }: { initial: Report; call: (b?: Record<string, unknown>) => Promise<{ ok: boolean; data: Record<string, unknown> }>; t: T }) {
  const [report, setReport] = useState(initial);
  const [from, setFrom] = useState(initial.from.slice(0, 10));
  const [to, setTo] = useState(initial.to.slice(0, 10));
  const [err, setErr] = useState<string | null>(null);
  useEffect(() => setReport(initial), [initial]);
  const run = async () => {
    setErr(null);
    const r = await call({ action: 'report', from: `${from}T00:00:00Z`, to: `${to}T00:00:00Z` });
    if (r.ok) setReport(r.data.report as Report);
    else setErr(String(r.data.error || 'Failed'));
  };
  const tot = report.totals;
  return (
    <Section
      title={t('تقرير المساهمة (داخلي)', 'Contribution report (internal)')}
      right={
        <div className="flex items-center gap-1 text-xs">
          <input type="date" value={from} onChange={(e) => setFrom(e.target.value)} className={`${inputCls} w-36`} />
          <span className="text-slate-500">→</span>
          <input type="date" value={to} onChange={(e) => setTo(e.target.value)} className={`${inputCls} w-36`} />
          <button type="button" onClick={() => void run()} className={`${btn} bg-teal-600 text-white`}>
            {t('عرض', 'Show')}
          </button>
        </div>
      }
    >
      {err && <p className="mb-2 text-xs text-rose-300">{err}</p>}
      <div className="grid gap-2 text-xs sm:grid-cols-5">
        {[
          [t('الإيراد', 'Revenue'), iqd(tot.revenueIqd)],
          [t('الكلفة التقديرية', 'Estimated cost'), iqd(tot.estimatedCostIqd)],
          [t('رسوم الدفع', 'Payment fees'), iqd(tot.paymentFeesIqd)],
          [t('المساهمة', 'Contribution'), iqd(tot.contributionIqd)],
          [t('معلّق', 'Pending'), `${report.pending.purchases} · ${iqd(report.pending.valueIqd)}`],
        ].map(([k, v]) => (
          <div key={k} className="rounded-xl border border-slate-700 bg-slate-950/40 p-2">
            <div className="text-slate-400">{k}</div>
            <div className="font-black text-white" dir="ltr">{v}</div>
          </div>
        ))}
      </div>
      <p className="mt-2 text-[11px] text-slate-400">
        {t('الوحدات المستهلكة في الفترة', 'Units used in the period')}: AI {num(report.unitsUsed.ai)} · WhatsApp {num(report.unitsUsed.whatsapp)} · {t('مستردة', 'Reversed')}: {report.reversed.purchases} ({iqd(report.reversed.revenueIqd)})
      </p>
      {report.byPackage.length > 0 && (
        <div className="mt-3 overflow-x-auto">
          <table className="w-full text-xs text-slate-200">
            <thead className="text-slate-400">
              <tr>
                <th className="p-1 text-start">{t('الباقة', 'Package')}</th>
                <th className="p-1 text-end">{t('عدد', 'Count')}</th>
                <th className="p-1 text-end">{t('الإيراد', 'Revenue')}</th>
                <th className="p-1 text-end">{t('الكلفة', 'Cost')}</th>
                <th className="p-1 text-end">{t('الرسوم', 'Fees')}</th>
                <th className="p-1 text-end">{t('المساهمة', 'Contribution')}</th>
                <th className="p-1 text-end">%</th>
              </tr>
            </thead>
            <tbody>
              {report.byPackage.map((p) => (
                <tr key={p.packageId} className="border-t border-slate-800">
                  <td className="p-1">{t(p.nameAr || p.packageId, p.nameEn || p.packageId)}</td>
                  <td className="p-1 text-end">{p.purchases}</td>
                  <td className="p-1 text-end" dir="ltr">{iqd(p.revenueIqd)}</td>
                  <td className="p-1 text-end" dir="ltr">{iqd(p.estimatedCostIqd)}</td>
                  <td className="p-1 text-end" dir="ltr">{iqd(p.paymentFeesIqd)}</td>
                  <td className={`p-1 text-end font-bold ${p.contributionIqd < 0 ? 'text-rose-300' : 'text-emerald-300'}`} dir="ltr">{iqd(p.contributionIqd)}</td>
                  <td className="p-1 text-end">{p.marginPct ?? '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <p className="mt-2 text-[10px] text-slate-500">
        {t(
          'المساهمة = سعر الباقة − الكلفة التقديرية المسجلة في الباقة − رسوم الدفع. الربح الحقيقي من الكلفة الفعلية للمزوّد يأتي في مرحلة لاحقة.',
          'Contribution = package price − the estimated cost recorded on the package − payment fees. True profit from actual provider cost comes in a later slice.'
        )}
      </p>
    </Section>
  );
}

function PackagesEditor({ packages, busy, act, t }: { packages: OwnerPackage[]; busy: string | null; act: Act; t: T }) {
  const [drafts, setDrafts] = useState<Record<string, OwnerPackage>>({});
  const [adding, setAdding] = useState<OwnerPackage | null>(null);
  const [reason, setReason] = useState('');
  useEffect(() => setDrafts(Object.fromEntries(packages.map((p) => [p.id, { ...p }]))), [packages]);
  const rows = useMemo(() => [...Object.values(drafts), ...(adding ? [adding] : [])], [drafts, adding]);

  const update = (p: OwnerPackage, patch: Partial<OwnerPackage>) => {
    if (adding && p === adding) setAdding({ ...adding, ...patch });
    else setDrafts((d) => ({ ...d, [p.id]: { ...d[p.id], ...patch } }));
  };
  const save = async (p: OwnerPackage) => {
    const ok = await act(`p-${p.id || 'new'}`, { action: 'upsert-package', reason, package: p }, t('تم حفظ الباقة', 'Package saved'));
    if (ok && adding && p === adding) setAdding(null);
  };
  const margin = (p: OwnerPackage) => (p.priceIqd > 0 ? Math.round(((p.priceIqd - p.estimatedCostIqd) / p.priceIqd) * 1000) / 10 : null);
  const cell = 'p-1 align-top';
  const n = (v: string) => (v.trim() === '' ? 0 : Number(v));

  return (
    <Section
      title={t('باقات الشحن', 'Credit packages')}
      right={
        <button type="button" onClick={() => setAdding({ ...EMPTY_PACKAGE })} disabled={Boolean(adding)} className={`${btn} border border-slate-700 text-slate-200 hover:bg-slate-800`}>
          <Plus className="h-3.5 w-3.5" /> {t('باقة جديدة', 'New package')}
        </button>
      }
    >
      <label className="mb-2 block text-[11px] text-slate-400">
        {t('سبب التغيير (يُسجّل مع كل حفظ)', 'Reason for the change (recorded with each save)')}
        <input className={`${inputCls} mt-1`} value={reason} onChange={(e) => setReason(e.target.value)} placeholder={t('مثال: تعديل الأسعار لشهر كانون الثاني', 'e.g. January price update')} />
      </label>
      {rows.length === 0 ? (
        <p className="text-sm text-slate-400">{t('لا توجد باقات بعد. أضف باقة ليتمكن العملاء من الشحن.', 'No packages yet. Add one so clinics can top up.')}</p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[980px] text-xs text-slate-200">
            <thead className="text-slate-400">
              <tr>
                <th className="p-1 text-start">ID</th>
                <th className="p-1 text-start">{t('النوع', 'Kind')}</th>
                <th className="p-1 text-start">{t('الاسم عربي', 'Name (AR)')}</th>
                <th className="p-1 text-start">{t('الاسم إنكليزي', 'Name (EN)')}</th>
                <th className="p-1 text-start">{t('الوحدات', 'Units')}</th>
                <th className="p-1 text-start">{t('السعر IQD', 'Price IQD')}</th>
                <th className="p-1 text-start">{t('الصلاحية (يوم)', 'Valid (days)')}</th>
                <th className="p-1 text-start">{t('الكلفة التقديرية', 'Est. cost')}</th>
                <th className="p-1 text-start">{t('الهامش المستهدف %', 'Target margin %')}</th>
                <th className="p-1 text-start">{t('الهامش', 'Margin')}</th>
                <th className="p-1 text-start">{t('فعّالة', 'Active')}</th>
                <th className="p-1" />
              </tr>
            </thead>
            <tbody>
              {rows.map((p) => {
                const isNew = adding !== null && p === adding;
                const m = margin(p);
                const below = m !== null && p.targetMarginPct != null && m < p.targetMarginPct;
                return (
                  <tr key={isNew ? '__new' : p.id} className="border-t border-slate-800">
                    <td className={cell}>
                      {isNew ? <input className={inputCls} dir="ltr" value={p.id} onChange={(e) => update(p, { id: e.target.value })} placeholder="ai-500" /> : <span className="font-mono">{p.id}</span>}
                    </td>
                    <td className={cell}>
                      <select className={inputCls} value={p.kind} onChange={(e) => update(p, { kind: e.target.value as Kind })}>
                        <option value="ai">AI</option>
                        <option value="whatsapp">WhatsApp</option>
                      </select>
                    </td>
                    <td className={cell}><input className={inputCls} value={p.nameAr} onChange={(e) => update(p, { nameAr: e.target.value })} /></td>
                    <td className={cell}><input className={inputCls} dir="ltr" value={p.nameEn} onChange={(e) => update(p, { nameEn: e.target.value })} /></td>
                    <td className={cell}><input className={inputCls} dir="ltr" type="number" min={1} value={p.units} onChange={(e) => update(p, { units: n(e.target.value) })} /></td>
                    <td className={cell}><input className={inputCls} dir="ltr" type="number" min={1} value={p.priceIqd} onChange={(e) => update(p, { priceIqd: n(e.target.value) })} /></td>
                    <td className={cell}>
                      <input className={inputCls} dir="ltr" type="number" min={1} value={p.validityDays ?? ''} placeholder={t('بلا انتهاء', 'No expiry')} onChange={(e) => update(p, { validityDays: e.target.value.trim() === '' ? null : n(e.target.value) })} />
                    </td>
                    <td className={cell}><input className={inputCls} dir="ltr" type="number" min={0} value={p.estimatedCostIqd} onChange={(e) => update(p, { estimatedCostIqd: n(e.target.value) })} /></td>
                    <td className={cell}>
                      <input className={inputCls} dir="ltr" type="number" min={0} max={100} value={p.targetMarginPct ?? ''} onChange={(e) => update(p, { targetMarginPct: e.target.value.trim() === '' ? null : n(e.target.value) })} />
                    </td>
                    <td className={`${cell} font-bold ${below ? 'text-rose-300' : 'text-emerald-300'}`} title={below ? t('أقل من الهامش المستهدف', 'Below target margin') : undefined}>
                      {m === null ? '—' : `${m}%`}
                    </td>
                    <td className={cell}><input type="checkbox" checked={p.active} onChange={(e) => update(p, { active: e.target.checked })} /></td>
                    <td className={`${cell} whitespace-nowrap`}>
                      <button
                        type="button"
                        disabled={busy !== null || reason.trim().length < 3}
                        onClick={() => void save(p)}
                        className={`${btn} bg-teal-600 text-white hover:bg-teal-500`}
                        title={reason.trim().length < 3 ? t('اكتب سبب التغيير أولاً', 'Write a reason first') : undefined}
                      >
                        {busy === `p-${p.id || 'new'}` ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Check className="h-3.5 w-3.5" />} {t('حفظ', 'Save')}
                      </button>
                      {isNew && (
                        <button type="button" onClick={() => setAdding(null)} className={`${btn} text-slate-400`}>
                          <X className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
      <p className="mt-2 text-[10px] text-slate-500">
        {t('الكلفة والهامش داخليان ولا يظهران للعيادات أبداً. إيقاف الباقة يخفيها عن العيادات دون المساس بالمشتريات السابقة.', 'Cost and margin are internal and never shown to clinics. Turning a package off hides it from clinics without touching past purchases.')}
      </p>
    </Section>
  );
}

function RatesEditor({ data, busy, act, t }: { data: Overview; busy: string | null; act: Act; t: T }) {
  const [reason, setReason] = useState('');
  const [draft, setDraft] = useState<Record<string, { unitsPerUse: string; per1kTokens: string }>>({});
  const rows = useMemo(() => {
    const saved = new Map((data.rates ?? []).map((r) => [`${r.kind}:${r.task}`, r]));
    const out: Array<{ key: string; kind: Kind; task: string; name: [string, string]; unitsPerUse: number; per1kTokens: number; custom: boolean }> = [];
    for (const task of data.tasks?.ai ?? []) {
      const s = saved.get(`ai:${task.id}`);
      const d = data.defaultRates?.ai[task.id] ?? data.defaultRates?.ai.default ?? { base: 0, per1kTokens: 0 };
      out.push({ key: `ai:${task.id}`, kind: 'ai', task: task.id, name: [task.nameAr, task.nameEn], unitsPerUse: s ? s.unitsPerUse : d.base, per1kTokens: s ? s.per1kTokens : d.per1kTokens, custom: Boolean(s) });
    }
    for (const task of data.tasks?.whatsapp ?? []) {
      const s = saved.get(`whatsapp:${task.id}`);
      out.push({ key: `whatsapp:${task.id}`, kind: 'whatsapp', task: task.id, name: [task.nameAr, task.nameEn], unitsPerUse: s ? s.unitsPerUse : data.defaultRates?.whatsapp[task.id] ?? 1, per1kTokens: 0, custom: Boolean(s) });
    }
    return out;
  }, [data]);
  const v = (r: (typeof rows)[number]) => draft[r.key] ?? { unitsPerUse: String(r.unitsPerUse), per1kTokens: String(r.per1kTokens) };

  return (
    <Section title={t('أسعار الوحدات (داخلي)', 'Unit rates (internal)')}>
      <p className="mb-2 text-[11px] text-slate-400">
        {t(
          'الذكاء الاصطناعي: الكلفة = ⌈الأساس + الرموز ÷ 1000 × المعدل⌉ وحدة. واتساب: وحدات لكل رسالة قالب. الرسائل الحرة داخل نافذة الـ24 ساعة مجانية. تسري خلال 5 دقائق.',
          'AI: charge = ⌈base + tokens ÷ 1000 × rate⌉ units. WhatsApp: units per template message. Free-form replies inside the 24-hour window are free. Takes effect within 5 minutes.'
        )}
      </p>
      <label className="mb-2 block text-[11px] text-slate-400">
        {t('سبب التغيير', 'Reason for the change')}
        <input className={`${inputCls} mt-1`} value={reason} onChange={(e) => setReason(e.target.value)} />
      </label>
      <div className="overflow-x-auto">
        <table className="w-full min-w-[640px] text-xs text-slate-200">
          <thead className="text-slate-400">
            <tr>
              <th className="p-1 text-start">{t('الاستخدام', 'Use')}</th>
              <th className="p-1 text-start">{t('وحدات أساس / رسالة', 'Base units / message')}</th>
              <th className="p-1 text-start">{t('وحدات لكل 1000 رمز', 'Units per 1k tokens')}</th>
              <th className="p-1" />
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.key} className="border-t border-slate-800">
                <td className="p-1">
                  <span className="me-1 rounded bg-slate-800 px-1 text-[10px]">{r.kind === 'ai' ? 'AI' : 'WA'}</span>
                  {t(r.name[0], r.name[1])}
                  {!r.custom && <span className="ms-1 text-[10px] text-slate-500">({t('افتراضي', 'default')})</span>}
                </td>
                <td className="p-1"><input className={`${inputCls} w-28`} dir="ltr" type="number" min={0} step="0.1" value={v(r).unitsPerUse} onChange={(e) => setDraft((d) => ({ ...d, [r.key]: { ...v(r), unitsPerUse: e.target.value } }))} /></td>
                <td className="p-1">
                  {r.kind === 'ai' ? (
                    <input className={`${inputCls} w-28`} dir="ltr" type="number" min={0} step="0.1" value={v(r).per1kTokens} onChange={(e) => setDraft((d) => ({ ...d, [r.key]: { ...v(r), per1kTokens: e.target.value } }))} />
                  ) : (
                    <span className="text-slate-500">—</span>
                  )}
                </td>
                <td className="p-1">
                  <button
                    type="button"
                    disabled={busy !== null || reason.trim().length < 3}
                    onClick={() =>
                      void act(`rate-${r.key}`, { action: 'set-rate', kind: r.kind, task: r.task, unitsPerUse: Number(v(r).unitsPerUse), per1kTokens: Number(v(r).per1kTokens || 0), reason }, t('تم حفظ السعر', 'Rate saved'))
                    }
                    className={`${btn} bg-teal-600 text-white hover:bg-teal-500`}
                  >
                    <Check className="h-3.5 w-3.5" /> {t('حفظ', 'Save')}
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Section>
  );
}

function ManualCredit({ busy, act, t }: { busy: string | null; act: Act; t: T }) {
  const [f, setF] = useState({ clinicId: '', kind: 'ai' as Kind, units: '', validityDays: '', reason: '' });
  const [key, setKey] = useState(() => `manual-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`);
  const ok = f.clinicId.trim() && Number(f.units) > 0 && f.reason.trim().length >= 3;
  return (
    <Section title={t('إضافة وحدات يدوياً', 'Manual credit')}>
      <div className="grid gap-2 sm:grid-cols-6">
        <input className={inputCls} dir="ltr" placeholder={t('معرّف العيادة', 'Clinic id')} value={f.clinicId} onChange={(e) => setF({ ...f, clinicId: e.target.value })} />
        <select className={inputCls} value={f.kind} onChange={(e) => setF({ ...f, kind: e.target.value as Kind })}>
          <option value="ai">AI</option>
          <option value="whatsapp">WhatsApp</option>
        </select>
        <input className={inputCls} dir="ltr" type="number" min={1} placeholder={t('الوحدات', 'Units')} value={f.units} onChange={(e) => setF({ ...f, units: e.target.value })} />
        <input className={inputCls} dir="ltr" type="number" min={1} placeholder={t('الصلاحية بالأيام (اختياري)', 'Valid days (optional)')} value={f.validityDays} onChange={(e) => setF({ ...f, validityDays: e.target.value })} />
        <input className={inputCls} placeholder={t('السبب (إلزامي)', 'Reason (required)')} value={f.reason} onChange={(e) => setF({ ...f, reason: e.target.value })} />
        <button
          type="button"
          disabled={!ok || busy !== null}
          onClick={async () => {
            const done = await act('manual', { action: 'manual-credit', ...f, units: Number(f.units), idempotencyKey: key }, t('أضيفت الوحدات', 'Units credited'));
            if (done) {
              setF({ clinicId: '', kind: 'ai', units: '', validityDays: '', reason: '' });
              setKey(`manual-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`);
            }
          }}
          className={`${btn} justify-center bg-teal-600 text-white hover:bg-teal-500`}
        >
          {busy === 'manual' ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Plus className="h-3.5 w-3.5" />} {t('إضافة', 'Credit')}
        </button>
      </div>
      <p className="mt-2 text-[10px] text-slate-500">{t('للتعويض أو التصحيح. يُسجّل مع السبب ولا يُكرر عند إعادة الضغط.', 'For goodwill or corrections. Recorded with the reason; a double click credits once.')}</p>
    </Section>
  );
}

function RecentPurchases({ items, busy, act, t }: { items: OwnerPurchase[]; busy: string | null; act: Act; t: T }) {
  const [reverse, setReverse] = useState<{ id: string; reason: string } | null>(null);
  const status: Record<OwnerPurchase['status'], [string, string, string]> = {
    pending: ['قيد المراجعة', 'Pending', 'text-amber-300'],
    confirmed: ['مؤكد', 'Confirmed', 'text-emerald-300'],
    rejected: ['مرفوض', 'Rejected', 'text-rose-300'],
    reversed: ['مسترد', 'Reversed', 'text-slate-400'],
  };
  return (
    <Section title={t('آخر عمليات الشحن', 'Recent top-ups')}>
      {items.length === 0 ? (
        <p className="text-sm text-slate-400">{t('لا شيء بعد.', 'Nothing yet.')}</p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[900px] text-xs text-slate-200">
            <thead className="text-slate-400">
              <tr>
                <th className="p-1 text-start">{t('التاريخ', 'Date')}</th>
                <th className="p-1 text-start">{t('العيادة', 'Clinic')}</th>
                <th className="p-1 text-start">{t('الباقة', 'Package')}</th>
                <th className="p-1 text-end">{t('السعر', 'Price')}</th>
                <th className="p-1 text-end">{t('المساهمة', 'Contribution')}</th>
                <th className="p-1 text-start">{t('الحالة', 'Status')}</th>
                <th className="p-1 text-start">{t('إيصال', 'Receipt')}</th>
                <th className="p-1" />
              </tr>
            </thead>
            <tbody>
              {items.map((p) => (
                <tr key={p.id} className="border-t border-slate-800 align-top">
                  <td className="p-1">{when(p.createdAt)}</td>
                  <td className="p-1 font-mono">{p.clinicId}</td>
                  <td className="p-1">{t(p.packageNameAr || p.packageId, p.packageNameEn || p.packageId)} · {num(p.units)}</td>
                  <td className="p-1 text-end" dir="ltr">{iqd(p.priceIqd)}</td>
                  <td className="p-1 text-end" dir="ltr">{iqd(p.contributionIqd)}</td>
                  <td className={`p-1 font-bold ${status[p.status][2]}`} title={p.decisionReason ?? undefined}>{t(status[p.status][0], status[p.status][1])}</td>
                  <td className="p-1 font-mono">{p.receiptNumber ?? '—'}</td>
                  <td className="p-1">
                    {p.status === 'confirmed' && p.lotId && (reverse?.id === p.id ? (
                      <div className="flex gap-1">
                        <input className={`${inputCls} w-40`} placeholder={t('سبب الاسترداد', 'Reversal reason')} value={reverse.reason} onChange={(e) => setReverse({ id: p.id, reason: e.target.value })} />
                        <button
                          type="button"
                          disabled={busy !== null || reverse.reason.trim().length < 3}
                          onClick={async () => {
                            if (await act(`rev-${p.id}`, { action: 'reverse-lot', lotId: p.lotId, reason: reverse.reason }, t('تم الاسترداد: أزيلت الوحدات غير المستخدمة', 'Reversed: unused units removed'))) setReverse(null);
                          }}
                          className={`${btn} bg-rose-600 text-white`}
                        >
                          {t('تأكيد', 'Confirm')}
                        </button>
                        <button type="button" onClick={() => setReverse(null)} className={`${btn} text-slate-400`}>
                          <X className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    ) : (
                      <button type="button" onClick={() => setReverse({ id: p.id, reason: '' })} className={`${btn} border border-slate-700 text-slate-300 hover:bg-slate-800`} title={t(`المتبقي: ${num(p.unitsRemaining)}`, `Remaining: ${num(p.unitsRemaining)}`)}>
                        <Undo2 className="h-3.5 w-3.5" /> {t('استرداد', 'Reverse')}
                      </button>
                    ))}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <p className="mt-2 text-[10px] text-slate-500">{t('الاسترداد يزيل الوحدات غير المستخدمة فقط؛ إرجاع المال يتم خارج النظام.', 'Reversal removes only unused units; refunding money happens outside the system.')}</p>
    </Section>
  );
}

function PolicyEditor({ policies, busy, act, t }: { policies: Policy[]; busy: string | null; act: Act; t: T }) {
  const base = policies.find((p) => p.clinicId === '*') ?? { clinicId: '*', consumptionOrder: 'included_first' as const, rolloverIncluded: false, reservationTtlSeconds: 900 };
  const [f, setF] = useState<Policy>(base);
  const [reason, setReason] = useState('');
  useEffect(() => setF(policies.find((p) => p.clinicId === '*') ?? base), [policies]); // eslint-disable-line react-hooks/exhaustive-deps
  const overrides = policies.filter((p) => p.clinicId !== '*');
  return (
    <Section title={t('سياسة الأرصدة', 'Wallet policy')}>
      <div className="grid gap-2 text-xs sm:grid-cols-5">
        <input className={inputCls} dir="ltr" value={f.clinicId} onChange={(e) => setF({ ...f, clinicId: e.target.value })} title={t('* = كل العيادات', '* = all clinics')} />
        <select className={inputCls} value={f.consumptionOrder} onChange={(e) => setF({ ...f, consumptionOrder: e.target.value as Policy['consumptionOrder'] })}>
          <option value="included_first">{t('المشمول أولاً ثم المشترى', 'Included first, then purchased')}</option>
          <option value="purchased_first">{t('المشترى أولاً', 'Purchased first')}</option>
        </select>
        <label className="flex items-center gap-2 text-slate-300">
          <input type="checkbox" checked={f.rolloverIncluded} onChange={(e) => setF({ ...f, rolloverIncluded: e.target.checked })} /> {t('ترحيل المشمول غير المستخدم', 'Roll over unused included')}
        </label>
        <input className={inputCls} placeholder={t('السبب', 'Reason')} value={reason} onChange={(e) => setReason(e.target.value)} />
        <button
          type="button"
          disabled={busy !== null || reason.trim().length < 3}
          onClick={() => void act('policy', { action: 'set-policy', ...f, reason }, t('تم حفظ السياسة', 'Policy saved'))}
          className={`${btn} justify-center bg-teal-600 text-white`}
        >
          <Check className="h-3.5 w-3.5" /> {t('حفظ', 'Save')}
        </button>
      </div>
      {overrides.length > 0 && (
        <ul className="mt-2 space-y-1 text-[11px] text-slate-400">
          {overrides.map((p) => (
            <li key={p.clinicId}>
              <button type="button" className="font-mono text-teal-300 hover:underline" onClick={() => setF(p)}>{p.clinicId}</button>: {p.consumptionOrder} · rollover {String(p.rolloverIncluded)}
            </li>
          ))}
        </ul>
      )}
    </Section>
  );
}

function AuditList({ rows, t }: { rows: AuditRow[]; t: T }) {
  return (
    <Section title={t('سجل عمليات الأرصدة', 'Wallet audit log')}>
      {rows.length === 0 ? (
        <p className="text-sm text-slate-400">{t('لا شيء بعد.', 'Nothing yet.')}</p>
      ) : (
        <ul className="max-h-72 space-y-1 overflow-y-auto text-[11px] text-slate-300">
          {rows.map((a) => (
            <li key={a.id} className="border-b border-slate-800 pb-1">
              <span className="text-slate-500">{when(a.at)}</span> · <span className="font-bold">{a.action}</span>
              {a.clinicId && <span className="font-mono"> · {a.clinicId}</span>} · {a.reason}
            </li>
          ))}
        </ul>
      )}
    </Section>
  );
}
