'use client';

import React, { useEffect, useMemo, useState } from 'react';
import {
  Check,
  CheckCircle2,
  Copy,
  CreditCard,
  KeyRound,
  MessageCircle,
  ShieldCheck,
  Smartphone,
  Sparkles,
  Users,
  Wallet,
  Building2,
  ArrowLeft,
} from 'lucide-react';
import {
  SubscriptionPlanId,
  calculateSubscriptionPrice,
  SUBSCRIPTION_PLANS_CATALOG,
} from '@/types/logos';
import { DEFAULT_PRICING, freeMonthsAr, normalizePricingConfig, type PricingConfig } from '@/lib/subscription/catalog';
import { SPECIALTIES } from '@/data/specialties';
import { LogosVisualIdentity } from '@/components/ui/LogosVisualIdentity';
import { usePathname } from 'next/navigation';

/** Pre-server-validation builds kept the raw key here; it is now cleared on load. */
const LEGACY_LICENSE_SESSION_KEY = 'logos_license_session_v2';

type PaymentMethodId = 'qicard' | 'zaincash' | 'direct';

const PLAN_DESCRIPTIONS_AR: Record<SubscriptionPlanId, string> = {
  starter: 'إدارة العيادة الأساسية بدون ذكاء اصطناعي',
  pro: 'الكتابة التلقائية والمحادثة بالذكاء الاصطناعي',
  pro_ai: 'المنظومة السريرية الذكية الكاملة لعيادة واحدة',
  enterprise: 'للمراكز متعددة الأطباء مع المستشار المالي الذكي',
};

const PLANS_UI = SUBSCRIPTION_PLANS_CATALOG.map((p) => ({
  id: p.id,
  nameAr: p.nameAr,
  badgeAr: p.badgeAr,
  descAr: PLAN_DESCRIPTIONS_AR[p.id],
  featuresAr: p.featuresAr,
}));

/** The patient portal is for patients, not the clinic: it has its own sign-in and needs no clinic licence. */
export function LicenseGate({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  if (pathname === '/portal' || pathname?.startsWith('/portal/')) return <>{children}</>;
  return <ClinicLicenseGate>{children}</ClinicLicenseGate>;
}

function ClinicLicenseGate({ children }: { children: React.ReactNode }) {
  const [unlocked, setUnlocked] = useState(false);
  const [checking, setChecking] = useState(true);
  const [tab, setTab] = useState<'activate' | 'checkout'>('activate');

  // حالة التفعيل بالرمز
  const [licenseInput, setLicenseInput] = useState('');
  const [activateLoading, setActivateLoading] = useState(false);
  const [activateError, setActivateError] = useState<string | null>(null);

  // حالة نموذج الدفع والاشتراك الجديد
  const [selectedTier, setSelectedTier] = useState<SubscriptionPlanId>('pro_ai');
  const [billingCycle, setBillingCycle] = useState<'monthly' | 'yearly'>('yearly');
  const [doctorsCount, setDoctorsCount] = useState<number>(1);
  const [pricingConfig, setPricingConfig] = useState<PricingConfig>(DEFAULT_PRICING);
  const [trialAvailable, setTrialAvailable] = useState(false);
  const [trialLoading, setTrialLoading] = useState(false);
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethodId>('qicard');

  const [clinicName, setClinicName] = useState('');
  const [doctorName, setDoctorName] = useState('');
  const [phone, setPhone] = useState('');
  const [specialtyId, setSpecialtyId] = useState('internal_medicine');
  const [receiptNote, setReceiptNote] = useState('');

  const [copiedField, setCopiedField] = useState<string | null>(null);
  const [submittingPayment, setSubmittingPayment] = useState(false);
  const [paymentError, setPaymentError] = useState<string | null>(null);
  const [submittedReceipt, setSubmittedReceipt] = useState<{
    requestId: string;
    amountIqd: number;
    supportWhatsApp: string;
  } | null>(null);

  const paymentAccounts = {
    qicard: {
      title: 'ماستر كارد الرافدين / كي كارد (QiCard)',
      number: '7114-8820-4419-9021',
      holder: 'LOGOS SOFTWARE SERVICES',
      note: 'حوّل المبلغ عبر تطبيق Qi أو أقرب منفذ ثم أدخل رقم العملية أدناه',
    },
    zaincash: {
      title: 'محفظة زين كاش (ZainCash)',
      number: '0780-000-9922',
      holder: 'LOGOS Clinic Iraq',
      note: 'حوّل المبلغ إلى المحفظة ثم أدخل رقم إشعار التحويل أو آخر 4 أرقام من هاتفك',
    },
    direct: {
      title: 'تفعيل مباشر عبر مندوب الشركة / واتساب',
      number: '0770-000-9922',
      holder: 'فريق مبيعات LOGOS',
      note: 'أرسل طلب الاشتراك وسيتم التواصل معك فوراً لتسليم مفتاح التفعيل',
    },
  };

  useEffect(() => {
    // Activation is validated and persisted server-side (/api/license + httpOnly cookie),
    // so the client never trusts or stores the raw license key.
    let cancelled = false;
    (async () => {
      try {
        localStorage.removeItem(LEGACY_LICENSE_SESSION_KEY);
      } catch {
        // storage unavailable
      }
      try {
        void fetch('/api/subscription?mode=public', { cache: 'no-store' })
          .then((r) => r.json())
          .then((p) => {
            if (cancelled || !p?.ok) return;
            setPricingConfig(normalizePricingConfig(p.pricing));
            setTrialAvailable(Boolean(p.trialAvailable));
          })
          .catch(() => {});
        const res = await fetch('/api/license', { cache: 'no-store' });
        const data = await res.json();
        if (cancelled) return;
        if (data?.activated) {
          setUnlocked(true);
        } else if (data?.status === 'trial_expired') {
          setActivateError('انتهت فترة التجربة المجانية. فعّل اشتراكاً للمتابعة؛ بياناتك محفوظة.');
        } else if (data?.status === 'expired') {
          setActivateError('انتهت صلاحية ترخيص العيادة. يرجى تجديد الاشتراك أو إدخال رمز جديد.');
        }
      } catch {
        if (!cancelled) {
          setActivateError('تعذر التحقق من الترخيص لدى الخادم. تحقق من الاتصال وحاول مرة أخرى.');
        }
      } finally {
        if (!cancelled) setChecking(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const pricing = useMemo(
    () => calculateSubscriptionPrice(selectedTier, doctorsCount, pricingConfig),
    [selectedTier, doctorsCount, pricingConfig]
  );

  const activeAmountIqd =
    billingCycle === 'yearly' ? pricing.yearlyIqd : pricing.monthlyIqd;

  const copyText = (key: string, text: string) => {
    navigator.clipboard?.writeText(text).catch(() => {});
    setCopiedField(key);
    setTimeout(() => setCopiedField(null), 2000);
  };

  const handleActivateSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanKey = licenseInput.trim().toUpperCase();
    if (!cleanKey) return;

    setActivateLoading(true);
    setActivateError(null);

    try {
      const deviceId =
        localStorage.getItem('logos_device_id') ||
        `DEV-${Math.random().toString(36).slice(2, 10).toUpperCase()}`;
      localStorage.setItem('logos_device_id', deviceId);

      const res = await fetch('/api/license', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'activate',
          licenseKey: cleanKey,
          device: {
            deviceId,
            fingerprint: navigator.userAgent.slice(0, 24),
            platform: navigator.platform || 'web',
          },
        }),
      });

      const data = await res.json().catch(() => null);
      if (!data) {
        setActivateError(`ردّ خادم التراخيص بشكل غير متوقع (HTTP ${res.status}). حاول مرة أخرى أو تواصل مع الدعم.`);
        return;
      }
      if (!res.ok || !data?.activated) {
        setActivateError(
          data?.error || 'رمز التفعيل غير صالح. تأكد من الرمز وحاول مرة أخرى.'
        );
        return;
      }

      setUnlocked(true);
    } catch {
      setActivateError('تعذر الاتصال بخادم التراخيص. تحقق من اتصال الإنترنت.');
    } finally {
      setActivateLoading(false);
    }
  };

  const handlePaymentRequestSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!clinicName.trim() || !doctorName.trim() || !phone.trim()) {
      setPaymentError('يرجى إدخال اسم العيادة واسم الطبيب ورقم الهاتف.');
      return;
    }

    setSubmittingPayment(true);
    setPaymentError(null);

    try {
      const res = await fetch('/api/license', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'request_payment',
          clinicName: clinicName.trim(),
          doctorName: doctorName.trim(),
          phone: phone.trim(),
          specialtyId,
          tier: selectedTier,
          doctorsCount,
          billingCycle,
          paymentMethod,
          receiptNote: `[${paymentMethod.toUpperCase()}] ${receiptNote.trim()}`,
        }),
      });

      const data = await res.json();
      if (!data?.ok || !data?.request) {
        setPaymentError(data?.error || 'تعذر تسجيل طلب الدفع حالياً.');
        return;
      }

      setSubmittedReceipt({
        requestId: data.request.id,
        amountIqd: data.request.amountIqd,
        supportWhatsApp:
          data.developerQiCard?.supportWhatsApp || '9647700000000',
      });
    } catch {
      setPaymentError('حدث خطأ في الاتصال بالخادم أثناء إرسال طلب الدفع.');
    } finally {
      setSubmittingPayment(false);
    }
  };

  const startTrial = async () => {
    setTrialLoading(true);
    setActivateError(null);
    try {
      const res = await fetch('/api/subscription', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'start_trial' }),
      });
      const data = await res.json();
      if (!res.ok || !data?.ok) throw new Error(data?.error || 'تعذر بدء التجربة المجانية.');
      setUnlocked(true);
    } catch (err) {
      setActivateError(err instanceof Error ? err.message : 'تعذر بدء التجربة المجانية.');
      setTrialAvailable(false);
    } finally {
      setTrialLoading(false);
    }
  };

  if (checking) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#070B12] text-xs font-bold text-slate-400">
        جاري التحقق من ترخيص العيادة...
      </div>
    );
  }

  if (unlocked) {
    return <>{children}</>;
  }

  return (
    <div
      dir="rtl"
      className="min-h-screen bg-[#060911] px-4 py-8 text-slate-100 sm:px-6"
    >
      <div className="mx-auto max-w-5xl space-y-6">
        {/* رأس الصفحة بالشعار المحدث والعنوان المطلوب */}
        <div className="flex flex-col items-center justify-center rounded-3xl border border-white/10 bg-gradient-to-b from-[#0D1320] to-[#080C15] px-6 py-7 text-center shadow-2xl">
          <LogosVisualIdentity size={88} showText={true} />

          <div className="mt-5 inline-flex rounded-2xl border border-white/10 bg-black/50 p-1">
            <button
              type="button"
              onClick={() => setTab('activate')}
              className={`inline-flex items-center gap-2 rounded-xl px-5 py-2.5 text-xs font-extrabold transition ${
                tab === 'activate'
                  ? 'bg-teal-600 text-white shadow-md'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              <KeyRound className="h-4 w-4" />
              <span>لدي رمز تفعيل</span>
            </button>

            <button
              type="button"
              onClick={() => setTab('checkout')}
              className={`inline-flex items-center gap-2 rounded-xl px-5 py-2.5 text-xs font-extrabold transition ${
                tab === 'checkout'
                  ? 'bg-teal-600 text-white shadow-md'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              <CreditCard className="h-4 w-4" />
              <span>اشتراك جديد والدفع الإلكتروني</span>
            </button>
          </div>
        </div>

        {/* التبويب الأول: تفعيل الترخيص */}
        {tab === 'activate' && (
          <div className="mx-auto max-w-md rounded-3xl border border-white/10 bg-[#0D1320] p-6 shadow-2xl">
            <div className="mb-4 flex items-center gap-2.5">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[color-mix(in_srgb,var(--clinic-accent)_12%,transparent)] text-[var(--clinic-accent)]">
                <ShieldCheck className="h-5 w-5" />
              </div>
              <div>
                <h2 className="text-base font-extrabold text-white">
                  تفعيل نسخة العيادة
                </h2>
                <p className="text-xs text-slate-400">
                  أدخل مفتاح الترخيص الخاص بعيادتك للبدء فوراً
                </p>
              </div>
            </div>

            {trialAvailable && (
              <div className="mb-5 rounded-2xl border border-[color-mix(in_srgb,var(--alert-warning)_30%,transparent)] bg-[var(--alert-warning-soft)] p-4">
                <div className="text-sm font-extrabold text-amber-200">
                  {`جرّب LOGOS مجاناً لمدة ${pricingConfig.trialDays} يوماً`}
                </div>
                <p className="mt-1 text-[11px] leading-relaxed text-slate-300">
                  بدون مفتاح ترخيص وبدون دفع. تشمل ميزات باقة ألترا مع حصة تجريبية من الذكاء الاصطناعي. التجربة مرة واحدة لكل جهاز، وبياناتك تبقى محفوظة عند الاشتراك.
                </p>
                <button
                  type="button"
                  disabled={trialLoading}
                  onClick={() => void startTrial()}
                  className="mt-3 w-full rounded-xl bg-amber-400 px-4 py-2.5 text-xs font-extrabold text-slate-950 hover:bg-amber-300 disabled:opacity-60"
                >
                  {trialLoading ? 'جاري التفعيل...' : 'ابدأ التجربة المجانية'}
                </button>
              </div>
            )}

            <form onSubmit={handleActivateSubmit} className="space-y-4">
              <div>
                <label className="mb-1.5 block text-xs font-bold text-slate-300">
                  مفتاح الترخيص (License Key)
                </label>
                <input
                  type="text"
                  dir="ltr"
                  required
                  value={licenseInput}
                  onChange={(e) => setLicenseInput(e.target.value)}
                  placeholder="LOGOS-PRO-2026"
                  className="w-full rounded-xl border border-white/15 bg-black/50 px-4 py-3 text-center font-mono text-sm font-bold uppercase tracking-widest text-white outline-none focus:border-[color-mix(in_srgb,var(--clinic-accent)_60%,transparent)]"
                />
              </div>

              {activateError && (
                <div className="rounded-xl border border-[color-mix(in_srgb,var(--alert-critical)_35%,transparent)] bg-[var(--alert-danger-soft)] px-3.5 py-2.5 text-xs font-semibold text-rose-300">
                  {activateError}
                </div>
              )}

              <button
                type="submit"
                disabled={activateLoading}
                className="flex w-full items-center justify-center gap-2 rounded-xl bg-teal-600 py-3 text-xs font-extrabold text-white shadow-lg transition hover:bg-teal-500 disabled:opacity-50"
              >
                <span>
                  {activateLoading ? 'جاري التحقق...' : 'تفعيل والدخول للعيادة'}
                </span>
                <ArrowLeft className="h-4 w-4" />
              </button>
            </form>

            <div className="mt-5 border-t border-white/10 pt-4 text-center">
              <p className="text-xs text-slate-400">
                لا تملك مفتاح تفعيل بعد؟{' '}
                <button
                  type="button"
                  onClick={() => setTab('checkout')}
                  className="font-bold text-[var(--clinic-accent)] underline hover:text-teal-300"
                >
                  اختر باقتك وأكمل الدفع هنا
                </button>
              </p>
            </div>
          </div>
        )}

        {/* التبويب الثاني: واجهة الدفع والاشتراك المطورة */}
        {tab === 'checkout' && (
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
            {/* القسم الأيمن: اختيار الباقة وطريقة الدفع */}
            <div className="space-y-5 rounded-3xl border border-white/10 bg-[#0D1320] p-6 shadow-xl lg:col-span-7">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 pb-4">
                <div>
                  <h2 className="text-base font-extrabold text-white">
                    1. اختر الباقة وفترة الاشتراك
                  </h2>
                  <p className="text-xs text-slate-400">
                    {`أسعار بالدينار العراقي · الاشتراك السنوي: ${freeMonthsAr(pricingConfig.annualFreeMonths)}`}
                  </p>
                </div>

                {/* زر التبديل بين شهري وسنوي */}
                <div className="inline-flex rounded-xl border border-white/10 bg-black/50 p-1 text-xs">
                  <button
                    type="button"
                    onClick={() => setBillingCycle('monthly')}
                    className={`rounded-lg px-3 py-1.5 font-bold transition ${
                      billingCycle === 'monthly'
                        ? 'bg-teal-600 text-white'
                        : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    شهري
                  </button>
                  <button
                    type="button"
                    onClick={() => setBillingCycle('yearly')}
                    className={`rounded-lg px-3 py-1.5 font-bold transition ${
                      billingCycle === 'yearly'
                        ? 'bg-teal-600 text-white'
                        : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    {`سنوي (${freeMonthsAr(pricingConfig.annualFreeMonths)})`}
                  </button>
                </div>
              </div>

              {/* شبكة الباقات */}
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                {PLANS_UI.map((plan) => {
                  const selected = selectedTier === plan.id;
                  const planPrice = calculateSubscriptionPrice(
                    plan.id,
                    doctorsCount,
                    pricingConfig
                  );
                  const displayPrice =
                    billingCycle === 'yearly'
                      ? planPrice.yearlyIqd
                      : planPrice.monthlyIqd;

                  return (
                    <button
                      key={plan.id}
                      type="button"
                      onClick={() => setSelectedTier(plan.id)}
                      className={`relative flex flex-col justify-between rounded-2xl border p-4 text-start transition ${
                        selected
                          ? 'border-[color-mix(in_srgb,var(--clinic-accent)_60%,transparent)] bg-[color-mix(in_srgb,var(--clinic-accent)_12%,transparent)] ring-1 ring-[color-mix(in_srgb,var(--clinic-accent)_40%,transparent)]'
                          : 'border-white/10 bg-black/30 hover:border-white/25'
                      }`}
                    >
                      {plan.badgeAr && (
                        <span className="absolute left-3 top-3 rounded-full bg-amber-500 px-2.5 py-0.5 text-[10px] font-extrabold text-slate-950">
                          {plan.badgeAr}
                        </span>
                      )}

                      <div>
                        <div className="text-xs font-extrabold text-white">
                          {plan.nameAr}
                        </div>
                        <p className="mt-1 text-[11px] text-slate-400">
                          {plan.descAr}
                        </p>

                        <ul className="mt-3 space-y-1.5">
                          {plan.featuresAr.map((feat, i) => (
                            <li
                              key={i}
                              className="flex items-center gap-1.5 text-[11px] text-slate-300"
                            >
                              <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-[var(--clinic-accent)]" />
                              <span>{feat}</span>
                            </li>
                          ))}
                        </ul>
                      </div>

                      <div className="mt-4 border-t border-white/10 pt-3">
                        <span className="font-mono text-base font-extrabold text-[var(--clinic-accent)]">
                          {displayPrice.toLocaleString()} د.ع
                        </span>
                        <span className="text-[11px] text-slate-400">
                          {' '}
                          / {billingCycle === 'yearly' ? 'سنوياً' : 'شهرياً'}
                        </span>
                      </div>
                    </button>
                  );
                })}
              </div>

              {/* اختيار عدد الأطباء */}
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-white/10 bg-black/40 p-3.5">
                <div className="flex items-center gap-2 text-xs font-bold text-slate-200">
                  <Users className="h-4 w-4 text-[var(--clinic-accent)]" />
                  <span>عدد الأطباء / الحسابات في العيادة:</span>
                </div>
                <p className="w-full text-[11px] text-slate-400">
                  {`باقة المؤسسات تشمل ${pricingConfig.plans.enterprise.includedDoctors} أطباء، وكل طبيب إضافي ${(pricingConfig.plans.enterprise.extraDoctorMonthlyIqd ?? 0).toLocaleString('en-US')} د.ع شهرياً. الباقات الأخرى لطبيب واحد.`}
                </p>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setDoctorsCount((c) => Math.max(1, c - 1))}
                    className="flex h-8 w-8 items-center justify-center rounded-lg border border-white/15 bg-white/5 font-bold hover:bg-white/15"
                  >
                    -
                  </button>
                  <span className="w-8 text-center font-mono text-sm font-extrabold text-white">
                    {doctorsCount}
                  </span>
                  <button
                    type="button"
                    onClick={() => setDoctorsCount((c) => Math.min(20, c + 1))}
                    className="flex h-8 w-8 items-center justify-center rounded-lg border border-white/15 bg-white/5 font-bold hover:bg-white/15"
                  >
                    +
                  </button>
                </div>
              </div>

              {/* اختيار وسيلة الدفع */}
              <div className="space-y-3 pt-1">
                <h3 className="text-xs font-extrabold text-white">
                  2. اختر وسيلة الدفع المناسبة
                </h3>

                <div className="grid grid-cols-3 gap-2">
                  <button
                    type="button"
                    onClick={() => setPaymentMethod('qicard')}
                    className={`flex flex-col items-center gap-1.5 rounded-xl border p-3 text-xs font-bold transition ${
                      paymentMethod === 'qicard'
                        ? 'border-[color-mix(in_srgb,var(--clinic-accent)_60%,transparent)] bg-[color-mix(in_srgb,var(--clinic-accent)_12%,transparent)] text-white'
                        : 'border-white/10 bg-black/30 text-slate-400 hover:text-white'
                    }`}
                  >
                    <CreditCard className="h-4 w-4 text-[var(--clinic-accent)]" />
                    <span>QiCard / Master</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setPaymentMethod('zaincash')}
                    className={`flex flex-col items-center gap-1.5 rounded-xl border p-3 text-xs font-bold transition ${
                      paymentMethod === 'zaincash'
                        ? 'border-[color-mix(in_srgb,var(--clinic-accent)_60%,transparent)] bg-[color-mix(in_srgb,var(--clinic-accent)_12%,transparent)] text-white'
                        : 'border-white/10 bg-black/30 text-slate-400 hover:text-white'
                    }`}
                  >
                    <Wallet className="h-4 w-4 text-[var(--alert-warning)]" />
                    <span>ZainCash</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setPaymentMethod('direct')}
                    className={`flex flex-col items-center gap-1.5 rounded-xl border p-3 text-xs font-bold transition ${
                      paymentMethod === 'direct'
                        ? 'border-[color-mix(in_srgb,var(--clinic-accent)_60%,transparent)] bg-[color-mix(in_srgb,var(--clinic-accent)_12%,transparent)] text-white'
                        : 'border-white/10 bg-black/30 text-slate-400 hover:text-white'
                    }`}
                  >
                    <Smartphone className="h-4 w-4 text-[var(--alert-info)]" />
                    <span>تفعيل مباشر</span>
                  </button>
                </div>

                {/* بطاقة عرض تفاصيل الدفع مع زر النسخ */}
                <div className="rounded-2xl border border-[color-mix(in_srgb,var(--clinic-accent)_30%,transparent)] bg-gradient-to-br from-teal-950/60 via-slate-900 to-black p-4">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-teal-300">
                      {paymentAccounts[paymentMethod].title}
                    </span>
                    <Sparkles className="h-4 w-4 text-[var(--clinic-accent)]" />
                  </div>

                  <div className="mt-3 flex items-center justify-between gap-2 rounded-xl border border-white/10 bg-black/60 px-3.5 py-2.5">
                    <span
                      dir="ltr"
                      className="font-mono text-sm font-extrabold tracking-wider text-white"
                    >
                      {paymentAccounts[paymentMethod].number}
                    </span>

                    <button
                      type="button"
                      onClick={() =>
                        copyText(
                          paymentMethod,
                          paymentAccounts[paymentMethod].number
                        )
                      }
                      className="inline-flex items-center gap-1 rounded-lg bg-teal-600 px-2.5 py-1 text-[11px] font-bold text-white hover:bg-teal-500"
                    >
                      {copiedField === paymentMethod ? (
                        <>
                          <Check className="h-3.5 w-3.5" />
                          <span>تم النسخ</span>
                        </>
                      ) : (
                        <>
                          <Copy className="h-3.5 w-3.5" />
                          <span>نسخ الرقم</span>
                        </>
                      )}
                    </button>
                  </div>

                  <div className="mt-2 flex items-center justify-between text-[11px] text-slate-400">
                    <span>
                      المستفيد: {paymentAccounts[paymentMethod].holder}
                    </span>
                    <span className="font-mono font-bold text-[var(--alert-success)]">
                      المبلغ: {activeAmountIqd.toLocaleString()} د.ع
                    </span>
                  </div>
                  <p className="mt-2 text-[11px] text-slate-300">
                    {paymentAccounts[paymentMethod].note}
                  </p>
                </div>
              </div>
            </div>

            {/* القسم الأيسر: بيانات العيادة وتأكيد إرسال الدفع */}
            <div className="flex flex-col justify-between rounded-3xl border border-white/10 bg-[#0D1320] p-6 shadow-xl lg:col-span-5">
              {submittedReceipt ? (
                <div className="flex h-full flex-col items-center justify-center space-y-4 text-center">
                  <div className="flex h-14 w-14 items-center justify-center rounded-full bg-[var(--alert-success-soft)] text-[var(--alert-success)]">
                    <CheckCircle2 className="h-8 w-8" />
                  </div>
                  <h3 className="text-base font-extrabold text-white">
                    تم استلام طلب الاشتراك بنجاح!
                  </h3>
                  <p className="text-xs leading-relaxed text-slate-300">
                    رقم الطلب المرجعي:{' '}
                    <span className="font-mono font-bold text-[var(--clinic-accent)]">
                      {submittedReceipt.requestId}
                    </span>
                    <br />
                    المبلغ الإجمالي:{' '}
                    <strong className="text-white">
                      {submittedReceipt.amountIqd.toLocaleString()} د.ع
                    </strong>
                  </p>

                  <a
                    href={`https://wa.me/${submittedReceipt.supportWhatsApp}?text=${encodeURIComponent(
                      `مرحباً فريق LOGOS، أرجو تفعيل اشتراك العيادة:\nرقم الطلب: ${submittedReceipt.requestId}\nالعيادة: ${clinicName}\nالطبيب: ${doctorName}\nالمبلغ: ${submittedReceipt.amountIqd.toLocaleString()} د.ع\nرقم الإشعار: ${receiptNote}`
                    )}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-600 py-3 text-xs font-extrabold text-white shadow-lg hover:bg-emerald-500"
                  >
                    <MessageCircle className="h-4 w-4" />
                    <span>إرسال صورة الوصل عبر واتساب للتفعيل الفوري</span>
                  </a>

                  <button
                    type="button"
                    onClick={() => {
                      setSubmittedReceipt(null);
                      setTab('activate');
                    }}
                    className="text-xs font-bold text-slate-400 underline hover:text-white"
                  >
                    العودة لإدخال رمز التفعيل المستلم
                  </button>
                </div>
              ) : (
                <form
                  onSubmit={handlePaymentRequestSubmit}
                  className="space-y-4"
                >
                  <div className="flex items-center gap-2 border-b border-white/10 pb-3">
                    <Building2 className="h-4 w-4 text-[var(--clinic-accent)]" />
                    <h3 className="text-sm font-extrabold text-white">
                      3. بيانات إصدار الترخيص وتأكيد الدفع
                    </h3>
                  </div>

                  <div>
                    <label className="mb-1 block text-xs font-bold text-slate-300">
                      اسم العيادة أو المركز الطبي *
                    </label>
                    <input
                      type="text"
                      required
                      value={clinicName}
                      onChange={(e) => setClinicName(e.target.value)}
                      placeholder="مثال: عيادة النور التخصصية"
                      className="w-full rounded-xl border border-white/15 bg-black/50 px-3.5 py-2.5 text-xs text-white outline-none focus:border-[color-mix(in_srgb,var(--clinic-accent)_60%,transparent)]"
                    />
                  </div>

                  <div>
                    <label className="mb-1 block text-xs font-bold text-slate-300">
                      اسم الطبيب المسؤول *
                    </label>
                    <input
                      type="text"
                      required
                      value={doctorName}
                      onChange={(e) => setDoctorName(e.target.value)}
                      placeholder="د. ..."
                      className="w-full rounded-xl border border-white/15 bg-black/50 px-3.5 py-2.5 text-xs text-white outline-none focus:border-[color-mix(in_srgb,var(--clinic-accent)_60%,transparent)]"
                    />
                  </div>

                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <div>
                      <label className="mb-1 block text-xs font-bold text-slate-300">
                        رقم الواتساب للتفعيل *
                      </label>
                      <input
                        type="tel"
                        dir="ltr"
                        required
                        value={phone}
                        onChange={(e) => setPhone(e.target.value)}
                        placeholder="0770..."
                        className="w-full rounded-xl border border-white/15 bg-black/50 px-3.5 py-2.5 text-left font-mono text-xs text-white outline-none focus:border-[color-mix(in_srgb,var(--clinic-accent)_60%,transparent)]"
                      />
                    </div>

                    <div>
                      <label className="mb-1 block text-xs font-bold text-slate-300">
                        الاختصاص الطبي
                      </label>
                      <select
                        value={specialtyId}
                        onChange={(e) => setSpecialtyId(e.target.value)}
                        className="w-full rounded-xl border border-white/15 bg-black/50 px-3 py-2.5 text-xs text-white outline-none focus:border-[color-mix(in_srgb,var(--clinic-accent)_60%,transparent)]"
                      >
                        {SPECIALTIES.map((sp) => (
                          <option key={sp.id} value={sp.id}>
                            {sp.nameAr}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  <div>
                    <label className="mb-1 block text-xs font-bold text-slate-300">
                      رقم إشعار التحويل / آخر 4 أرقام من البطاقة
                    </label>
                    <input
                      type="text"
                      value={receiptNote}
                      onChange={(e) => setReceiptNote(e.target.value)}
                      placeholder="مثال: رقم العملية 849201 أو الدفع عند الاستلام"
                      className="w-full rounded-xl border border-white/15 bg-black/50 px-3.5 py-2.5 text-xs text-white outline-none focus:border-[color-mix(in_srgb,var(--clinic-accent)_60%,transparent)]"
                    />
                  </div>

                  {/* ملخص الفاتورة */}
                  <div className="rounded-2xl border border-white/10 bg-black/50 p-3.5 text-xs">
                    <div className="flex justify-between text-slate-400">
                      <span>الباقة المختارة:</span>
                      <span className="font-bold text-white">
                        {PLANS_UI.find((p) => p.id === selectedTier)?.nameAr}
                      </span>
                    </div>
                    <div className="mt-1.5 flex justify-between text-slate-400">
                      <span>مدة الاشتراك:</span>
                      <span className="font-bold text-white">
                        {billingCycle === 'yearly'
                          ? 'سنة كاملة (12 شهر)'
                          : 'شهر واحد'}
                      </span>
                    </div>
                    <div className="mt-2.5 flex items-baseline justify-between border-t border-white/10 pt-2.5">
                      <span className="font-bold text-slate-200">
                        المبلغ الإجمالي المستحق:
                      </span>
                      <span className="font-mono text-lg font-extrabold text-[var(--clinic-accent)]">
                        {activeAmountIqd.toLocaleString()} د.ع
                      </span>
                    </div>
                  </div>

                  {paymentError && (
                    <div className="rounded-xl border border-[color-mix(in_srgb,var(--alert-critical)_35%,transparent)] bg-[var(--alert-danger-soft)] px-3 py-2 text-xs text-rose-300">
                      {paymentError}
                    </div>
                  )}

                  <button
                    type="submit"
                    disabled={submittingPayment}
                    className="flex w-full items-center justify-center gap-2 rounded-xl bg-teal-600 py-3.5 text-xs font-extrabold text-white shadow-lg transition hover:bg-teal-500 disabled:opacity-50"
                  >
                    <CreditCard className="h-4 w-4" />
                    <span>
                      {submittingPayment
                        ? 'جاري إرسال طلب الدفع...'
                        : 'تأكيد طلب الاشتراك والدفع'}
                    </span>
                  </button>
                </form>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

export default LicenseGate;
