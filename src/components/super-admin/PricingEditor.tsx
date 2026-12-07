'use client';

// Owner-only editor for plan prices, Enterprise doctor pricing, annual offer, trial and quotas.
// Saved server-side (audited); takes effect for clinics without code changes.

import React, { useEffect, useState } from 'react';
import { PLAN_ORDER, formatIqd, quotePrice, type PlanPricing, type PricingConfig } from '@/lib/subscription/catalog';

interface PricingEditorProps {
  pricing: PricingConfig;
  t: (ar: string, en: string) => string;
  onSave: (next: PricingConfig) => Promise<string | null>;
}

const inputCls = 'w-full rounded-lg border border-slate-700 bg-slate-900 px-2 py-1.5 text-sm text-slate-100 focus:border-teal-500 focus:outline-none';

export function PricingEditor({ pricing, t, onSave }: PricingEditorProps) {
  const [draft, setDraft] = useState<PricingConfig>(pricing);
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  useEffect(() => setDraft(pricing), [pricing]);

  const setPlan = (id: PlanPricing['id'], patch: Partial<PlanPricing>) =>
    setDraft((d) => ({ ...d, plans: { ...d.plans, [id]: { ...d.plans[id], ...patch } } }));
  const num = (v: string) => (v.trim() === '' ? 0 : Number(v));

  const save = async () => {
    setSaving(true);
    setMsg(null);
    const err = await onSave(draft);
    setMsg(err ? { ok: false, text: err } : { ok: true, text: t('تم الحفظ وتسجيله في سجل العمليات', 'Saved and recorded in the activity log') });
    setSaving(false);
  };

  const field = (label: string, value: number, onChange: (v: string) => void, min = 0) => (
    <label className="block text-[11px] font-semibold text-slate-400">
      {label}
      <input type="number" min={min} value={value} onChange={(e) => onChange(e.target.value)} className={`${inputCls} mt-1`} dir="ltr" />
    </label>
  );

  const ent = draft.plans.enterprise;
  return (
    <section className="space-y-4 rounded-2xl border border-slate-800 bg-slate-900/50 p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="font-bold text-white">{t('الأسعار والحصص', 'Pricing & quotas')}</h2>
        {draft.updatedAt && <span className="text-[11px] text-slate-500" dir="ltr">{t('آخر تعديل', 'Last change')}: {draft.updatedAt.slice(0, 16).replace('T', ' ')}</span>}
      </div>

      <div className="grid gap-3 lg:grid-cols-4">
        {PLAN_ORDER.map((id) => {
          const p = draft.plans[id];
          const q = quotePrice(id, p.includedDoctors, draft);
          return (
            <div key={id} className="space-y-2 rounded-xl border border-slate-800 bg-slate-950/40 p-3">
              <div className="flex items-center justify-between">
                <span className="text-sm font-bold text-white">{p.nameEn}</span>
                <label className="flex items-center gap-1 text-[11px] text-slate-400">
                  <input type="checkbox" checked={p.enabled} onChange={(e) => setPlan(id, { enabled: e.target.checked })} />
                  {t('معروضة', 'Offered')}
                </label>
              </div>
              {field(t('السعر الشهري (د.ع)', 'Monthly price (IQD)'), p.monthlyIqd, (v) => setPlan(id, { monthlyIqd: num(v) }))}
              {field(t('طلبات ذكاء اصطناعي / شهر', 'AI requests / month'), p.monthlyAiRequests, (v) => setPlan(id, { monthlyAiRequests: num(v) }))}
              {field(t('حد الرموز / شهر (0 = بلا حد)', 'Token cap / month (0 = none)'), p.monthlyAiTokens, (v) => setPlan(id, { monthlyAiTokens: num(v) }))}
              {field(t('رسائل واتساب / شهر', 'WhatsApp messages / month'), p.monthlyWhatsAppMessages, (v) => setPlan(id, { monthlyWhatsAppMessages: num(v) }))}
              <div className="text-[11px] text-slate-400" dir="ltr">{t('سنوياً', 'Annual')}: {formatIqd(q.annualIqd)}</div>
            </div>
          );
        })}
      </div>

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {field(t('أطباء ضمن باقة المؤسسات', 'Doctors included in Enterprise'), ent.includedDoctors, (v) => setPlan('enterprise', { includedDoctors: Math.max(1, num(v)) }), 1)}
        {field(t('سعر الطبيب الإضافي / شهر (د.ع)', 'Extra doctor / month (IQD)'), ent.extraDoctorMonthlyIqd ?? 0, (v) => setPlan('enterprise', { extraDoctorMonthlyIqd: num(v) }))}
        {field(t('أشهر مجانية في الاشتراك السنوي', 'Free months on annual billing'), draft.annualFreeMonths, (v) => setDraft({ ...draft, annualFreeMonths: num(v) }))}
        {field(t('خصم سنوي إضافي % (افتراضياً 0)', 'Extra annual discount % (default 0)'), draft.annualExtraDiscountPercent, (v) => setDraft({ ...draft, annualExtraDiscountPercent: num(v) }))}
        {field(t('مدة التجربة المجانية (يوم)', 'Free trial length (days)'), draft.trialDays, (v) => setDraft({ ...draft, trialDays: num(v) }))}
        {field(t('طلبات ذكاء اصطناعي في التجربة', 'Trial AI requests'), draft.trialMonthlyAiRequests, (v) => setDraft({ ...draft, trialMonthlyAiRequests: num(v) }))}
        {field(t('رسائل واتساب في التجربة', 'Trial WhatsApp messages'), draft.trialMonthlyWhatsAppMessages, (v) => setDraft({ ...draft, trialMonthlyWhatsAppMessages: num(v) }))}
        {field(t('نسبة تنبيه الاستهلاك %', 'Usage alert at %'), draft.usageAlertPercent, (v) => setDraft({ ...draft, usageAlertPercent: num(v) }), 1)}
      </div>

      <div className="text-[11px] text-slate-400" dir="ltr">
        {t('مثال المؤسسات', 'Enterprise example')}:{' '}
        {[ent.includedDoctors, ent.includedDoctors + 1, ent.includedDoctors + 5].map((d) => `${d} → ${formatIqd(quotePrice('enterprise', d, draft).monthlyIqd)}`).join(' · ')}
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <button type="button" disabled={saving} onClick={() => void save()} className="rounded-lg bg-teal-600 px-4 py-2 text-sm font-bold text-white hover:bg-teal-500 disabled:opacity-50">
          {saving ? t('جاري الحفظ…', 'Saving…') : t('حفظ الأسعار والحصص', 'Save pricing & quotas')}
        </button>
        <button type="button" disabled={saving} onClick={() => setDraft(pricing)} className="rounded-lg border border-slate-700 px-4 py-2 text-sm font-semibold text-slate-200 hover:bg-slate-800">
          {t('تراجع عن التعديلات', 'Discard changes')}
        </button>
        {msg && <span className={`text-xs font-semibold ${msg.ok ? 'text-emerald-300' : 'text-rose-300'}`}>{msg.text}</span>}
      </div>
    </section>
  );
}
