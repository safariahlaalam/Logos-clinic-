'use client';

// AI and WhatsApp balances in LOGOS Units (wallet mode). Units only: no tokens,
// models or provider prices are ever shown to clinics.

import React from 'react';
import { MessageCircle, Sparkles } from 'lucide-react';

export interface WalletView {
  kind: 'ai' | 'whatsapp';
  included: number;
  includedAllowance: number;
  purchased: number;
  available: number;
  held: number;
  renewsAt: string | null;
  nextPurchasedExpiry: string | null;
  alertLevel: 0 | 80 | 90 | 100;
}

const fmt = (n: number) => n.toLocaleString('en-US');
const day = (iso: string | null, isAr: boolean) =>
  iso ? new Date(iso).toLocaleDateString(isAr ? 'ar-IQ' : 'en-GB', { year: 'numeric', month: 'short', day: 'numeric' }) : '—';

function WalletCard({ w, isAr }: { w: WalletView; isAr: boolean }) {
  const isAi = w.kind === 'ai';
  const usedPct = w.includedAllowance > 0 ? Math.min(100, Math.max(0, Math.round((1 - w.included / w.includedAllowance) * 100))) : w.available > 0 ? 0 : 100;
  const tone = w.alertLevel === 100 ? 'bg-rose-500' : w.alertLevel >= 80 ? 'bg-amber-500' : 'bg-[var(--clinic-accent)]';
  const Icon = isAi ? Sparkles : MessageCircle;
  return (
    <div className="rounded-2xl border border-[var(--clinic-border)] bg-[var(--clinic-card)] p-4">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-[var(--clinic-accent-soft)] text-[var(--clinic-accent)]">
            <Icon className="h-4 w-4" />
          </span>
          <h3 className="text-sm font-black text-[var(--clinic-ink)]">
            {isAi ? (isAr ? 'رصيد الذكاء الاصطناعي' : 'AI Balance') : isAr ? 'رصيد واتساب' : 'WhatsApp Balance'}
          </h3>
        </div>
        {w.alertLevel > 0 && (
          <span
            className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold ${
              w.alertLevel === 100 ? 'bg-rose-500/10 text-rose-700 dark:text-rose-300' : 'bg-amber-500/10 text-amber-700 dark:text-amber-300'
            }`}
          >
            {w.alertLevel === 100 ? (isAr ? 'نفد الرصيد' : 'Exhausted') : isAr ? `استُهلك ${w.alertLevel}%` : `${w.alertLevel}% used`}
          </span>
        )}
      </div>

      <div className="mt-3 text-2xl font-black text-[var(--clinic-ink)]" dir="ltr">
        {fmt(w.available)} <span className="text-xs font-bold text-[var(--clinic-secondary)]">{isAr ? 'وحدة LOGOS متاحة' : 'LOGOS Units available'}</span>
      </div>

      <div className="mt-2 h-2 overflow-hidden rounded-full bg-[var(--clinic-subtle)]" title={isAr ? 'استهلاك الرصيد الشهري المشمول' : 'Monthly included balance used'}>
        <div className={`h-full rounded-full ${tone}`} style={{ width: `${usedPct}%` }} />
      </div>

      <dl className="mt-3 grid grid-cols-2 gap-x-3 gap-y-1.5 text-[11px]">
        <dt className="text-[var(--clinic-secondary)]">{isAr ? 'المشمول شهرياً (المتبقي)' : 'Monthly included (left)'}</dt>
        <dd className="text-end font-bold text-[var(--clinic-ink)]" dir="ltr">{fmt(w.included)} / {fmt(w.includedAllowance)}</dd>
        <dt className="text-[var(--clinic-secondary)]">{isAr ? 'الرصيد المشترى' : 'Purchased balance'}</dt>
        <dd className="text-end font-bold text-[var(--clinic-ink)]" dir="ltr">{fmt(w.purchased)}</dd>
        {w.held > 0 && (
          <>
            <dt className="text-[var(--clinic-secondary)]">{isAr ? 'محجوز لعمليات جارية' : 'Held for running tasks'}</dt>
            <dd className="text-end font-bold text-[var(--clinic-ink)]" dir="ltr">{fmt(w.held)}</dd>
          </>
        )}
        <dt className="text-[var(--clinic-secondary)]">{isAr ? 'التجديد الشهري' : 'Monthly renewal'}</dt>
        <dd className="text-end font-bold text-[var(--clinic-ink)]">{day(w.renewsAt, isAr)}</dd>
        {w.nextPurchasedExpiry && (
          <>
            <dt className="text-[var(--clinic-secondary)]">{isAr ? 'أقرب انتهاء لرصيد مشترى' : 'Next purchased expiry'}</dt>
            <dd className="text-end font-bold text-[var(--clinic-ink)]">{day(w.nextPurchasedExpiry, isAr)}</dd>
          </>
        )}
      </dl>

      {w.alertLevel === 100 && (
        <p className="mt-3 rounded-lg bg-rose-500/10 px-3 py-2 text-[11px] font-bold leading-relaxed text-rose-700 dark:text-rose-300">
          {isAi
            ? isAr
              ? 'نفد رصيد الذكاء الاصطناعي: توقفت خدمات الذكاء الاصطناعي حتى التجديد الشهري أو شراء رصيد إضافي. السجلات والمواعيد والوصفات وبقية النظام تعمل بشكل طبيعي.'
              : 'AI balance exhausted: AI services are paused until the monthly renewal or a credit purchase. Records, appointments, prescriptions and everything else keep working.'
            : isAr
            ? 'نفد رصيد واتساب: توقفت رسائل التذكير الآلية. سجل الرسائل محفوظ، والإرسال اليدوي عبر واتساب ما زال متاحاً.'
            : 'WhatsApp balance exhausted: automatic reminders are paused. Message history is kept and manual WhatsApp sending still works.'}
        </p>
      )}
    </div>
  );
}

export function UsageWalletCards({ ai, whatsapp, unavailable, isAr }: { ai: WalletView | null; whatsapp: WalletView | null; unavailable?: boolean; isAr: boolean }) {
  if (unavailable || (!ai && !whatsapp)) {
    return (
      <p className="rounded-lg border border-amber-500/40 bg-amber-500/10 px-3 py-2 text-xs font-bold text-amber-700 dark:text-amber-300">
        {unavailable
          ? isAr
            ? 'تعذر الوصول إلى رصيد الاستخدام الآن؛ الخدمات المدفوعة متوقفة مؤقتاً وبقية النظام يعمل.'
            : 'The usage balance cannot be reached right now; paid services are paused and everything else works.'
          : isAr
          ? 'لا يوجد اشتراك فعّال، فلا يوجد رصيد استخدام.'
          : 'No active subscription, so there is no usage balance.'}
      </p>
    );
  }
  return (
    <div className="grid gap-3 md:grid-cols-2">
      {ai && <WalletCard w={ai} isAr={isAr} />}
      {whatsapp && <WalletCard w={whatsapp} isAr={isAr} />}
    </div>
  );
}
