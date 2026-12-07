'use client';

// Settings > Subscription & Usage. Administrators see full usage; other roles a short summary.

import React, { useEffect, useMemo, useState } from 'react';
import { CheckCircle2, Crown, Loader2, Lock, RefreshCw, Sparkles } from 'lucide-react';
import {
  FEATURES,
  PLAN_ORDER,
  formatIqd,
  freeMonthsAr,
  planDisplayName,
  quotePrice,
  type EntitlementPlanId,
  type FeatureId,
  type PricingConfig,
} from '@/lib/subscription/catalog';
import type { SubscriptionPlanId } from '@/types/logos';
import { UsageWalletCards, type WalletView } from '@/components/settings/UsageWalletCards';

interface Summary {
  status: 'active' | 'trial' | 'trial_expired' | 'expired' | 'none';
  planId: EntitlementPlanId | null;
  expiresAt?: string;
  trialDaysLeft?: number;
  features: FeatureId[];
  quota?: { monthlyAiRequests: number; monthlyWhatsAppMessages: number };
  month?: string;
  usage: {
    aiRequests?: number;
    aiFailed?: number;
    aiPercent: number;
    whatsappSent?: number;
    whatsappFailed?: number;
    whatsappPercent: number;
  };
  alertPercent: number;
  pricing?: PricingConfig;
  usageMode?: 'wallet' | 'quota';
  wallet?: { mode: 'wallet'; ai: WalletView | null; whatsapp: WalletView | null; error?: string } | null;
}

function Meter({ label, used, limit, percent, alertPercent }: { label: string; used?: number; limit?: number; percent: number; alertPercent: number }) {
  const tone = percent >= 100 ? 'bg-rose-500' : percent >= alertPercent ? 'bg-amber-500' : 'bg-[var(--clinic-accent)]';
  return (
    <div>
      <div className="mb-1 flex items-center justify-between text-xs">
        <span className="font-bold text-[var(--clinic-ink)]">{label}</span>
        <span className="text-[var(--clinic-secondary)]" dir="ltr">
          {used !== undefined && limit !== undefined ? `${used.toLocaleString('en-US')} / ${limit.toLocaleString('en-US')}` : `${percent}%`}
        </span>
      </div>
      <div className="h-2 overflow-hidden rounded-full bg-[var(--clinic-subtle)]">
        <div className={`h-full ${tone}`} style={{ width: `${Math.min(100, percent)}%` }} />
      </div>
    </div>
  );
}

export function SubscriptionUsagePanel({ isAr }: { isAr: boolean }) {
  const [data, setData] = useState<Summary | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [doctors, setDoctors] = useState(5);

  const load = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch('/api/subscription', { cache: 'no-store' });
      const json = await res.json();
      if (!res.ok || !json.ok) throw new Error(json.error || 'error');
      setData(json as Summary);
    } catch {
      setError(isAr ? 'تعذر تحميل بيانات الاشتراك من خادم العيادة.' : 'Could not load subscription data from the clinic server.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const isAdmin = Boolean(data?.pricing);
  const pricing = data?.pricing;
  const statusLabel = useMemo(() => {
    if (!data) return '';
    switch (data.status) {
      case 'active': return isAr ? 'فعّال' : 'Active';
      case 'trial': return isAr ? `تجربة مجانية: متبقٍ ${data.trialDaysLeft} يوم` : `Free trial: ${data.trialDaysLeft} days left`;
      case 'trial_expired': return isAr ? 'انتهت التجربة المجانية' : 'Trial ended';
      case 'expired': return isAr ? 'منتهي' : 'Expired';
      default: return isAr ? 'غير مفعّل' : 'Not activated';
    }
  }, [data, isAr]);

  if (loading) {
    return (
      <div className="logos-card flex items-center gap-2 p-5 text-xs text-[var(--clinic-secondary)]">
        <Loader2 className="h-4 w-4 animate-spin" /> {isAr ? 'جاري تحميل الاشتراك…' : 'Loading subscription…'}
      </div>
    );
  }
  if (error || !data) {
    return (
      <div className="logos-card flex items-center justify-between gap-3 p-5 text-xs text-rose-600">
        <span>{error}</span>
        <button type="button" onClick={() => void load()} className="flex items-center gap-1 font-bold text-[var(--clinic-accent)]">
          <RefreshCw className="h-3.5 w-3.5" /> {isAr ? 'إعادة المحاولة' : 'Retry'}
        </button>
      </div>
    );
  }

  const enterpriseQuote = pricing ? quotePrice('enterprise', doctors, pricing) : null;

  return (
    <div className="logos-card space-y-5 p-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <Crown className="h-5 w-5 text-[var(--clinic-accent)]" />
          <h2 className="text-base font-black text-[var(--clinic-ink)]">{isAr ? 'الاشتراك والاستهلاك' : 'Subscription & Usage'}</h2>
        </div>
        <button type="button" onClick={() => void load()} className="flex items-center gap-1 text-xs font-bold text-[var(--clinic-secondary)] hover:text-[var(--clinic-ink)]">
          <RefreshCw className="h-3.5 w-3.5" /> {isAr ? 'تحديث' : 'Refresh'}
        </button>
      </div>

      <div className="grid gap-3 sm:grid-cols-3">
        <div className="rounded-xl border border-[var(--clinic-border)] bg-[var(--clinic-subtle)] p-3">
          <div className="text-[11px] text-[var(--clinic-secondary)]">{isAr ? 'الباقة الحالية' : 'Current plan'}</div>
          <div className="text-sm font-black text-[var(--clinic-ink)]">{data.planId ? planDisplayName(data.planId, isAr, pricing) : '—'}</div>
        </div>
        <div className="rounded-xl border border-[var(--clinic-border)] bg-[var(--clinic-subtle)] p-3">
          <div className="text-[11px] text-[var(--clinic-secondary)]">{isAr ? 'الحالة' : 'Status'}</div>
          <div className="text-sm font-black text-[var(--clinic-ink)]">{statusLabel}</div>
        </div>
        <div className="rounded-xl border border-[var(--clinic-border)] bg-[var(--clinic-subtle)] p-3">
          <div className="text-[11px] text-[var(--clinic-secondary)]">{isAr ? 'التجديد / الانتهاء' : 'Renews / ends'}</div>
          <div className="text-sm font-black text-[var(--clinic-ink)]" dir="ltr">{data.expiresAt ? data.expiresAt.slice(0, 10) : '—'}</div>
        </div>
      </div>

      {data.usageMode === 'wallet' && isAdmin ? (
        <div className="space-y-2">
          <div className="text-xs font-black text-[var(--clinic-secondary)]">{isAr ? 'الرصيد والاستخدام (بوحدات LOGOS)' : 'Usage & credits (LOGOS Units)'}</div>
          <UsageWalletCards ai={data.wallet?.ai ?? null} whatsapp={data.wallet?.whatsapp ?? null} unavailable={Boolean(data.wallet?.error)} isAr={isAr} />
        </div>
      ) : (
      <div className="space-y-3">
        <div className="text-xs font-black text-[var(--clinic-secondary)]">{isAr ? `استهلاك هذا الشهر ${data.month ?? ''}` : `This month's usage ${data.month ?? ''}`}</div>
        <Meter label={isAr ? 'طلبات الذكاء الاصطناعي' : 'AI requests'} used={data.usage.aiRequests} limit={data.quota?.monthlyAiRequests} percent={data.usage.aiPercent} alertPercent={data.alertPercent} />
        <Meter label={isAr ? 'رسائل واتساب' : 'WhatsApp messages'} used={data.usage.whatsappSent} limit={data.quota?.monthlyWhatsAppMessages} percent={data.usage.whatsappPercent} alertPercent={data.alertPercent} />
        {isAdmin && (
          <div className="flex flex-wrap gap-4 text-[11px] text-[var(--clinic-secondary)]" dir="ltr">
            <span>{isAr ? 'طلبات فاشلة' : 'Failed requests'}: {data.usage.aiFailed ?? 0}</span>
          </div>
        )}
        {(data.usage.aiPercent >= data.alertPercent || data.usage.whatsappPercent >= data.alertPercent) && (
          <p className="rounded-lg border border-amber-500/40 bg-amber-500/10 px-3 py-2 text-xs font-bold text-amber-700 dark:text-amber-300">
            {isAr ? 'اقترب الاستهلاك من حد الباقة لهذا الشهر.' : 'Usage is approaching this month’s plan limit.'}
          </p>
        )}
      </div>
      )}

      <div>
        <div className="mb-2 text-xs font-black text-[var(--clinic-secondary)]">{isAr ? 'الميزات المشمولة' : 'Included features'}</div>
        <ul className="grid gap-1.5 sm:grid-cols-2">
          {FEATURES.map((f) => {
            const on = data.features.includes(f.id);
            return (
              <li key={f.id} className={`flex items-start gap-2 text-xs ${on ? 'text-[var(--clinic-ink)]' : 'text-[var(--clinic-secondary)] opacity-60'}`}>
                {on ? <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-600" /> : <Lock className="mt-0.5 h-3.5 w-3.5 shrink-0" />}
                {isAr ? f.nameAr : f.nameEn}
              </li>
            );
          })}
        </ul>
      </div>

      {isAdmin && pricing && (
        <div className="space-y-3">
          <div className="flex items-center gap-2 text-xs font-black text-[var(--clinic-secondary)]">
            <Sparkles className="h-4 w-4 text-[var(--clinic-accent)]" />
            {isAr ? `مقارنة الباقات · الدفع السنوي: ${freeMonthsAr(pricing.annualFreeMonths)}` : `Compare plans · annual billing: ${pricing.annualFreeMonths} months free`}
          </div>
          <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-4">
            {PLAN_ORDER.filter((id) => pricing.plans[id].enabled).map((id: SubscriptionPlanId) => {
              const q = id === 'enterprise' && enterpriseQuote ? enterpriseQuote : quotePrice(id, 1, pricing);
              const current = data.planId === id;
              const p = pricing.plans[id];
              return (
                <div key={id} className={`rounded-xl border p-3 ${current ? 'border-[var(--clinic-accent)] bg-[var(--clinic-accent-soft)]' : 'border-[var(--clinic-border)]'}`}>
                  <div className="flex items-center justify-between">
                    <div className="text-sm font-black text-[var(--clinic-ink)]">{isAr ? p.nameAr : p.nameEn}</div>
                    {current && <span className="rounded-full bg-[var(--clinic-accent)] px-2 py-0.5 text-[10px] font-bold text-white">{isAr ? 'باقتك' : 'Yours'}</span>}
                  </div>
                  <div className="mt-2 text-base font-black text-[var(--clinic-ink)]" dir="ltr">{formatIqd(q.monthlyIqd)}<span className="text-[11px] font-bold text-[var(--clinic-secondary)]"> / {isAr ? 'شهر' : 'mo'}</span></div>
                  <div className="text-[11px] text-[var(--clinic-secondary)]" dir="ltr">
                    {isAr ? 'سنوياً' : 'Annual'}: {formatIqd(q.annualIqd)} · {isAr ? 'توفير' : 'save'} {formatIqd(q.annualSavingsIqd)}
                  </div>
                  <div className="text-[11px] text-[var(--clinic-secondary)]" dir="ltr">≈ {formatIqd(q.annualMonthlyEquivalentIqd)} / {isAr ? 'شهر' : 'mo'}</div>
                  {id === 'enterprise' && (
                    <label className="mt-2 block text-[11px] font-bold text-[var(--clinic-secondary)]">
                      {isAr ? `عدد الأطباء (${p.includedDoctors} ضمن الاشتراك، +${formatIqd(p.extraDoctorMonthlyIqd ?? 0)} لكل طبيب إضافي)` : `Doctors (${p.includedDoctors} included, +${formatIqd(p.extraDoctorMonthlyIqd ?? 0)} each extra)`}
                      <input type="number" min={p.includedDoctors} max={500} value={doctors} onChange={(e) => setDoctors(Math.max(p.includedDoctors, Number(e.target.value) || p.includedDoctors))} className="logos-input mt-1 w-full text-xs" />
                    </label>
                  )}
                  <div className="mt-2 text-[11px] text-[var(--clinic-secondary)]" dir="ltr">
                    AI: {p.monthlyAiRequests.toLocaleString('en-US')} · WhatsApp: {p.monthlyWhatsAppMessages.toLocaleString('en-US')} / {isAr ? 'شهر' : 'mo'}
                  </div>
                </div>
              );
            })}
          </div>
          <p className="text-[11px] text-[var(--clinic-secondary)]">
            {isAr ? 'للترقية أو تغيير عدد الأطباء تواصل مع إدارة LOGOS؛ يُطبَّق التغيير بمفتاح ترخيص جديد.' : 'To upgrade or change doctor count, contact LOGOS; changes apply with a new license key.'}
          </p>
        </div>
      )}
    </div>
  );
}
