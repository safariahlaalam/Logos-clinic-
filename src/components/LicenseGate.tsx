// src/components/LicenseGate.tsx
'use client';

import React, { useState, useEffect, useMemo, useCallback } from 'react';
import {
  SubscriptionTier,
  SUBSCRIPTION_PLANS,
  calculateSubscriptionPrice,
  calculatePlanQuotas,
} from '@/types/logos';
import { SPECIALTIES } from '@/data/specialties';
import {
  StoredLicenseSession,
  getDeviceInfo,
  isDeviceRemotelyWiped,
  getStoredLicenseSession,
  saveLicenseSession,
  syncLicenseHeartbeat,
  saveActiveStaffSession,
  getActiveStaffSession,
  verifyAndAcceptReceptionInvite,
  generateActivationCredential,
  generateCryptographicRandomHex,
} from '@/lib/license-guard';
import { LogosBrandLogo } from '@/components/LogosSplashAndTheme';

export interface LicenseGateProps {
  children:
    | React.ReactNode
    | ((session: StoredLicenseSession) => React.ReactNode);
}

type GateTab = 'activate' | 'reception' | 'subscribe';

interface PaymentConfirmationState {
  requestId: string;
  amountIqd: number;
  cardNumber: string;
  holderName: string;
  supportWhatsApp: string;
  clinicName: string;
  doctorName: string;
  tierName: string;
  billingCycle: 'monthly' | 'yearly';
}

function formatIqd(amount: number): string {
  if (!Number.isFinite(amount)) return '0';
  return Math.round(amount).toLocaleString('en-US');
}

function buildWhatsAppOrderLink(phone: string, text: string): string {
  const cleanPhone = (phone || '9647700000000').replace(/\D/g, '');
  return `https://wa.me/${cleanPhone}?text=${encodeURIComponent(text)}`;
}

export default function LicenseGate({ children }: LicenseGateProps) {
  const [isInitializing, setIsInitializing] = useState(true);
  const [session, setSession] = useState<StoredLicenseSession | null>(null);
  const [wiped, setWiped] = useState(false);
  const [offlineMode, setOfflineMode] = useState(false);
  const [deviceId, setDeviceId] = useState('...');

  const [activeTab, setActiveTab] = useState<GateTab>('activate');

  // Doctor Activation
  const [licenseKeyInput, setLicenseKeyInput] = useState('');
  const [isActivating, setIsActivating] = useState(false);
  const [activateError, setActivateError] = useState<string | null>(null);

  // Receptionist Invite Login
  const [receptionName, setReceptionName] = useState('');
  const [receptionInviteCode, setReceptionInviteCode] = useState('');
  const [receptionError, setReceptionError] = useState<string | null>(null);

  // New Subscription & Qi Card
  const [selectedTier, setSelectedTier] = useState<SubscriptionTier>('pro_ai');
  const [billingCycle, setBillingCycle] = useState<'monthly' | 'yearly'>(
    'monthly'
  );
  const [doctorsCount, setDoctorsCount] = useState<number>(3);
  const [clinicName, setClinicName] = useState('');
  const [doctorName, setDoctorName] = useState('');
  const [phone, setPhone] = useState('');
  const [specialtyId, setSpecialtyId] = useState(
    SPECIALTIES[0]?.id || 'internal_medicine'
  );
  const [receiptNote, setReceiptNote] = useState('');

  const [isSubmittingRequest, setIsSubmittingRequest] = useState(false);
  const [requestError, setRequestError] = useState<string | null>(null);
  const [paymentConfirmation, setPaymentConfirmation] =
    useState<PaymentConfirmationState | null>(null);
  const [copiedCard, setCopiedCard] = useState(false);

  useEffect(() => {
    let isMounted = true;

    async function bootstrapLicense() {
      try {
        const dev = getDeviceInfo();
        if (isMounted) setDeviceId(dev.deviceId);

        if (isDeviceRemotelyWiped()) {
          if (isMounted) {
            setWiped(true);
            setSession(null);
            setIsInitializing(false);
          }
          return;
        }

        const cached = getStoredLicenseSession();
        if (cached && isMounted) {
          if (!getActiveStaffSession()) {
            saveActiveStaffSession({
              staffId: `DOC-${generateCryptographicRandomHex(4)}`,
              staffName: cached.doctorName || 'الطبيب',
              role: 'doctor',
              clinicId:
                cached.clinicId || `CLN-${cached.licenseKey.slice(-6)}`,
              clinicName: cached.clinicName || 'العيادة التخصصية',
              specialtyId: cached.specialtyId,
              sessionToken: `SES-${generateCryptographicRandomHex(12)}`,
              joinedAt: cached.activatedAt || new Date().toISOString(),
            });
          }
          setSession(cached);
          setIsInitializing(false);
        }

        if (cached?.licenseKey && !cached.isMockSimulated) {
          const syncRes = await syncLicenseHeartbeat(cached);
          if (!isMounted) return;

          if (syncRes.remoteWipe) {
            setWiped(true);
            setSession(null);
          } else if (syncRes.session) {
            setSession(syncRes.session);
            setOfflineMode(false);
          } else if (!syncRes.valid && syncRes.reason) {
            setOfflineMode(true);
          }
        }
      } catch {
        // Keep local session intact
      } finally {
        if (isMounted) setIsInitializing(false);
      }
    }

    void bootstrapLicense();

    return () => {
      isMounted = false;
    };
  }, []);

  const pricingDetails = useMemo(() => {
    const count =
      selectedTier === 'polyclinic' || selectedTier === 'enterprise'
        ? doctorsCount
        : 1;
    return calculateSubscriptionPrice(selectedTier, count);
  }, [selectedTier, doctorsCount]);

  const quotaDetails = useMemo(() => {
    const count =
      selectedTier === 'polyclinic' || selectedTier === 'enterprise'
        ? doctorsCount
        : 1;
    return calculatePlanQuotas(selectedTier, count);
  }, [selectedTier, doctorsCount]);

  const handleActivateLicense = useCallback(
    async (e: React.FormEvent) => {
      e.preventDefault();
      const cleanedKey = licenseKeyInput.trim().toUpperCase();
      if (!cleanedKey) {
        setActivateError('يرجى إدخال رمز التفعيل أولاً.');
        return;
      }

      setIsActivating(true);
      setActivateError(null);

      try {
        const device = getDeviceInfo();
        const res = await fetch('/api/license', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            action: 'activate',
            licenseKey: cleanedKey,
            device,
          }),
        });

        const data = await res.json().catch(() => null);

        if (data?.status === 'wiped') {
          setWiped(true);
          setSession(null);
          return;
        }

        if (!res.ok || !data?.valid || !data?.license) {
          setActivateError(
            data?.error ||
              'تعذر تفعيل الرمز. تأكد من صحة الرمز واتصالك بالإنترنت.'
          );
          return;
        }

        const lic = data.license;
        const tierValue = (lic.tier as SubscriptionTier) || 'pro_ai';
        const doctorsNum = Number(lic.doctorsCount) || 1;
        const clinicId = `CLN-${generateCryptographicRandomHex(4)}`;
        const cred = generateActivationCredential({
          clinicId,
          planId: tierValue === 'polyclinic' ? 'enterprise' : tierValue,
          isMockSimulated: Boolean(lic.isMockSimulated),
        });

        const newSession: StoredLicenseSession = {
          licenseKey: String(lic.licenseKey || cleanedKey),
          clinicId,
          clinicName: String(lic.clinicName || 'عيادة طبية'),
          doctorName: String(lic.doctorName || 'الطبيب'),
          specialtyId: String(lic.specialtyId || 'internal_medicine'),
          tier: tierValue,
          status: lic.status || 'active',
          deviceId: device.deviceId,
          activatedAt: cred.issuedAt,
          expiresAt: String(lic.expiresAt || cred.expiresAt),
          quotas: calculatePlanQuotas(tierValue, doctorsNum),
          voiceMinutesUsed: Number(lic.voiceMinutesUsed) || 0,
          aiScribesUsed: Number(lic.aiScribesUsed) || 0,
          whatsappMessagesUsed:
            Number(lic.whatsappSentUsed ?? lic.whatsappMessagesUsed) || 0,
          lastSyncedAt: new Date().toISOString(),
          isMockSimulated: Boolean(lic.isMockSimulated),
        };

        saveLicenseSession(newSession);
        saveActiveStaffSession({
          staffId: `DOC-${generateCryptographicRandomHex(4)}`,
          staffName: newSession.doctorName,
          role: 'doctor',
          clinicId,
          clinicName: newSession.clinicName,
          specialtyId: newSession.specialtyId,
          sessionToken: `SES-${generateCryptographicRandomHex(12)}`,
          joinedAt: cred.issuedAt,
        });
        setSession(newSession);
      } catch {
        setActivateError(
          'تعذر الاتصال بالخادم حالياً. يرجى المحاولة مرة أخرى.'
        );
      } finally {
        setIsActivating(false);
      }
    },
    [licenseKeyInput]
  );

  const handleReceptionJoin = useCallback(
    (e: React.FormEvent) => {
      e.preventDefault();
      setReceptionError(null);
      if (!receptionName.trim()) {
        setReceptionError('يرجى إدخال اسم موظف الاستقبال.');
        return;
      }
      const verification = verifyAndAcceptReceptionInvite({
        inviteCode: receptionInviteCode,
        receptionistName: receptionName,
      });
      if (!verification.valid || !verification.session) {
        setReceptionError(verification.reason || 'رمز الدعوة غير صالح.');
        return;
      }

      const device = getDeviceInfo();
      const receptionLicenseSession: StoredLicenseSession = {
        licenseKey: receptionInviteCode.trim().toUpperCase(),
        clinicId: verification.session.clinicId,
        clinicName: verification.session.clinicName,
        doctorName: verification.session.invitedByDoctor || 'الطبيب المسؤول',
        tier: 'starter',
        status: 'active',
        deviceId: device.deviceId,
        activatedAt: verification.session.joinedAt,
        expiresAt: new Date(
          Date.now() + 365 * 24 * 60 * 60 * 1000
        ).toISOString(),
        quotas: calculatePlanQuotas('starter', 1),
        voiceMinutesUsed: 0,
        aiScribesUsed: 0,
        whatsappMessagesUsed: 0,
        isMockSimulated: true,
      };

      saveLicenseSession(receptionLicenseSession);
      setSession(receptionLicenseSession);
    },
    [receptionInviteCode, receptionName]
  );

  const handleSubmitPaymentRequest = useCallback(
    async (e: React.FormEvent) => {
      e.preventDefault();
      if (!clinicName.trim() || !doctorName.trim() || !phone.trim()) {
        setRequestError('يرجى إدخال اسم العيادة واسم الطبيب ورقم الهاتف.');
        return;
      }

      setIsSubmittingRequest(true);
      setRequestError(null);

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
            doctorsCount:
              selectedTier === 'polyclinic' || selectedTier === 'enterprise'
                ? doctorsCount
                : 1,
            billingCycle,
            receiptNote: receiptNote.trim(),
          }),
        });

        const data = await res.json().catch(() => null);

        if (!res.ok || !data?.ok || !data?.request) {
          setRequestError(data?.error || 'حدث خطأ أثناء تسجيل طلب الاشتراك.');
          return;
        }

        const matchedPlan =
          SUBSCRIPTION_PLANS.find((p) => p.id === selectedTier) ||
          SUBSCRIPTION_PLANS[2];

        setPaymentConfirmation({
          requestId: data.request.id,
          amountIqd: data.request.amountIqd,
          cardNumber:
            data.developerQiCard?.cardNumber || '7114-XXXX-XXXX-9021',
          holderName: data.developerQiCard?.holderName || 'LOGOS Clinic Iraq',
          supportWhatsApp:
            data.developerQiCard?.supportWhatsApp || '9647700000000',
          clinicName: clinicName.trim(),
          doctorName: doctorName.trim(),
          tierName: matchedPlan.nameAr,
          billingCycle,
        });
      } catch {
        setRequestError('تعذر إرسال الطلب حالياً. تحقق من اتصال الإنترنت.');
      } finally {
        setIsSubmittingRequest(false);
      }
    },
    [
      clinicName,
      doctorName,
      phone,
      specialtyId,
      selectedTier,
      doctorsCount,
      billingCycle,
      receiptNote,
    ]
  );

  const handleCopyCard = (cardNumber: string) => {
    if (typeof navigator !== 'undefined' && navigator.clipboard) {
      navigator.clipboard.writeText(cardNumber).catch(() => {});
    }
    setCopiedCard(true);
    setTimeout(() => setCopiedCard(false), 2500);
  };

  if (wiped) {
    return (
      <div
        dir="rtl"
        className="flex min-h-screen items-center justify-center bg-slate-950 p-6 text-white"
      >
        <div className="w-full max-w-md space-y-4 rounded-2xl border border-rose-500/40 bg-slate-900 p-7 text-center shadow-2xl">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-rose-500/15 text-2xl font-bold text-rose-400">
            🛡️
          </div>
          <h1 className="text-lg font-extrabold text-rose-300">
            تم إيقاف الترخيص ومسح البيانات محلياً
          </h1>
          <p className="text-sm leading-relaxed text-slate-300">
            تم تنفيذ أمر الحماية المركزية والمسح الفوري عن بُعد (Remote Wipe)
            لهذا الجهاز. جميع البيانات المؤقتة أُزيلت لحماية خصوصية العيادة.
          </p>
          <div className="rounded-xl bg-black/30 px-3 py-2 font-mono text-xs text-slate-400">
            Device ID: {deviceId}
          </div>
        </div>
      </div>
    );
  }

  if (isInitializing) {
    return (
      <div
        dir="rtl"
        className="flex min-h-screen items-center justify-center bg-clinic-canvas p-6"
      >
        <div className="space-y-3 text-center">
          <div className="mx-auto flex justify-center animate-pulse">
            <LogosBrandLogo size={56} />
          </div>
          <p className="text-sm font-bold text-clinic-ink">
            جاري تهيئة LOGOS Clinic والتحقق من الصلاحيات...
          </p>
        </div>
      </div>
    );
  }

  if (session) {
    const isFrozen =
      (session.status as string) === 'read_only' || session.status === 'expired';
    return (
      <>
        {isFrozen && (
          <div
            dir="rtl"
            className="flex flex-wrap items-center justify-between gap-2 bg-amber-600 px-4 py-2 text-xs font-bold text-white sm:text-sm"
          >
            <span>
              ⚠️ الاشتراك في وضع القراءة فقط (Read-Only) — يمكنك استعراض
              السجلات، ويرجى التجديد لإضافة زيارات جديدة.
            </span>
            <button
              type="button"
              onClick={() => {
                setSession(null);
                setActiveTab('subscribe');
              }}
              className="rounded-lg bg-white px-3 py-1 text-xs font-extrabold text-amber-900 hover:bg-amber-50"
            >
              تجديد الاشتراك الآن
            </button>
          </div>
        )}
        {offlineMode && !isFrozen && (
          <div
            dir="rtl"
            className="border-b border-clinic-border bg-clinic-card px-4 py-1 text-center text-[11px] font-semibold text-teal-600"
          >
            وضع العمل المحلي (Local-First) نشط — جميع السجلات محفوظة محلياً
            بأمان.
          </div>
        )}
        {typeof children === 'function' ? children(session) : children}
      </>
    );
  }

  const displayPlans: Array<{
    tierKey: SubscriptionTier;
    codeName: string;
    nameAr: string;
    taglineAr: string;
    badge?: string;
  }> = [
    {
      tierKey: 'starter',
      codeName: 'STARTER',
      nameAr: 'الباقة الأساسية للعيادات',
      taglineAr: 'السجل الطبي الأوفلاين EMR، الوصفات الذكية، والحاسبات السريرية',
    },
    {
      tierKey: 'pro_ai',
      codeName: 'PRO AI',
      nameAr: 'باقة الذكاء السريري المتكاملة',
      taglineAr: 'المدوّن الذكي، أتمتة حجوزات واتساب، والتشريح ثلاثي الأبعاد 3D',
      badge: 'الأكثر طلباً',
    },
    {
      tierKey: 'polyclinic',
      codeName: 'POLYCLINIC',
      nameAr: 'باقة المجمعات والمراكز الطبية',
      taglineAr: 'تعدد الأطباء وأجهزة الاستقبال مع خصم حجمي متزايد',
    },
  ];

  return (
    <div
      dir="rtl"
      className="flex min-h-screen flex-col items-center justify-center bg-clinic-canvas px-4 py-8 text-clinic-ink sm:px-6"
    >
      <div className="w-full max-w-4xl space-y-6">
        <div className="space-y-2 text-center">
          <div className="mx-auto flex justify-center">
            <LogosBrandLogo size={64} />
          </div>
          <div className="inline-flex items-center gap-2 rounded-full border border-teal-600/25 bg-teal-600/10 px-4 py-1 text-xs font-extrabold text-teal-700 dark:text-teal-300">
            <span>LOGOS Clinic</span>
            <span>•</span>
            <span>منصة إدارة العيادات والذكاء السريري</span>
          </div>
          <h1 className="text-2xl font-extrabold tracking-tight text-clinic-ink sm:text-3xl">
            مرحباً بك في منظومة LOGOS الطبية
          </h1>
          <p className="mx-auto max-w-xl text-sm text-clinic-secondary">
            اختر صفة الدخول للعيادة (طبيب أو موظف استقبال) أو فعّل اشتراك عيادتك
            للبدء فوراً.
          </p>
        </div>

        <div className="overflow-hidden rounded-2xl border border-clinic-border bg-clinic-card shadow-xl">
          <div className="grid grid-cols-3 border-b border-clinic-border bg-clinic-subtle/50">
            <button
              type="button"
              onClick={() => setActiveTab('activate')}
              className={`px-3 py-3.5 text-xs font-extrabold transition sm:text-sm ${
                activeTab === 'activate'
                  ? 'border-b-2 border-teal-600 bg-clinic-card text-teal-600'
                  : 'text-clinic-secondary hover:text-clinic-ink'
              }`}
            >
              🩺 دخول الطبيب (رمز التفعيل)
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('reception')}
              className={`px-3 py-3.5 text-xs font-extrabold transition sm:text-sm ${
                activeTab === 'reception'
                  ? 'border-b-2 border-teal-600 bg-clinic-card text-teal-600'
                  : 'text-clinic-secondary hover:text-clinic-ink'
              }`}
            >
              🎧 دخول السكرتير (رمز دعوة)
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('subscribe')}
              className={`px-3 py-3.5 text-xs font-extrabold transition sm:text-sm ${
                activeTab === 'subscribe'
                  ? 'border-b-2 border-teal-600 bg-clinic-card text-teal-600'
                  : 'text-clinic-secondary hover:text-clinic-ink'
              }`}
            >
              💳 اشتراك جديد (Qi Card)
            </button>
          </div>

          {activeTab === 'activate' && (
            <form
              onSubmit={handleActivateLicense}
              className="mx-auto max-w-lg space-y-5 p-6 sm:p-8"
            >
              <div className="space-y-1.5">
                <label className="block text-center text-xs font-bold text-clinic-ink">
                  أدخل رمز تفعيل العيادة الخاص بالطبيب
                </label>
                <input
                  type="text"
                  dir="ltr"
                  value={licenseKeyInput}
                  onChange={(e) =>
                    setLicenseKeyInput(e.target.value.toUpperCase())
                  }
                  placeholder="LOGOS-XXXX-XXXX"
                  className="logos-input w-full py-3 text-center font-mono text-base uppercase tracking-widest"
                />
                <p className="text-center text-xs text-clinic-secondary">
                  للتجربة الفورية يمكنك النقر على الرمز التجريبي:{' '}
                  <button
                    type="button"
                    onClick={() => setLicenseKeyInput('LOGOS-PRO-2026')}
                    className="font-mono font-bold text-teal-600 underline"
                  >
                    LOGOS-PRO-2026
                  </button>
                </p>
              </div>

              {activateError && (
                <div className="rounded-xl border border-rose-500/35 bg-rose-500/10 p-3 text-center text-xs font-semibold text-rose-700 dark:text-rose-300">
                  {activateError}
                </div>
              )}

              <button
                type="submit"
                disabled={isActivating}
                className="w-full rounded-xl bg-teal-600 py-3 text-sm font-extrabold text-white shadow-sm transition hover:bg-teal-700 disabled:opacity-60"
              >
                {isActivating
                  ? 'جاري التحقق وتفعيل الجهاز...'
                  : 'تفعيل والدخول لمساحة الطبيب'}
              </button>

              <div className="text-center font-mono text-[11px] text-clinic-muted">
                معرّف هذا الجهاز المحمي: {deviceId}
              </div>
            </form>
          )}

          {activeTab === 'reception' && (
            <form
              onSubmit={handleReceptionJoin}
              className="mx-auto max-w-lg space-y-4 p-6 sm:p-8"
            >
              <div className="rounded-xl border border-teal-600/20 bg-teal-600/5 p-3.5 text-xs leading-relaxed text-clinic-ink">
                <strong>بوابة الاستقبال والسكرتارية:</strong> تتيح إدارة المواعيد
                وطابور المراجعين وتسجيل المرضى الجدد وحجوزات واتساب فقط، مع عزل
                تام عن السجلات السريرية والوصفات.
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-bold text-clinic-ink">
                  اسم السكرتير / موظف الاستقبال *
                </label>
                <input
                  type="text"
                  required
                  value={receptionName}
                  onChange={(e) => setReceptionName(e.target.value)}
                  placeholder="مثال: سارة أحمد"
                  className="logos-input w-full"
                />
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-bold text-clinic-ink">
                  رمز دعوة العيادة المُصدر من الطبيب *
                </label>
                <input
                  type="text"
                  dir="ltr"
                  required
                  value={receptionInviteCode}
                  onChange={(e) =>
                    setReceptionInviteCode(e.target.value.toUpperCase())
                  }
                  placeholder="RCP-XXXXXX-XXXXXX"
                  className="logos-input w-full text-center font-mono uppercase tracking-wider"
                />
                <p className="mt-1 text-[11px] text-clinic-muted">
                  يُصدر الطبيب هذا الرمز من إعدادات العيادة أو واجهة الاستقبال.
                </p>
              </div>

              {receptionError && (
                <div className="rounded-xl border border-rose-500/35 bg-rose-500/10 p-3 text-center text-xs font-semibold text-rose-700 dark:text-rose-300">
                  {receptionError}
                </div>
              )}

              <button
                type="submit"
                className="w-full rounded-xl bg-teal-600 py-3 text-sm font-extrabold text-white shadow-sm transition hover:bg-teal-700"
              >
                الدخول إلى مكتب الاستقبال
              </button>
            </form>
          )}

          {activeTab === 'subscribe' && (
            <div className="space-y-6 p-5 sm:p-7">
              {paymentConfirmation ? (
                <div className="mx-auto max-w-xl space-y-4 rounded-2xl border border-clinic-border bg-clinic-subtle/50 p-6 text-center">
                  <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-xl bg-teal-600 text-lg font-bold text-white">
                    ✓
                  </div>
                  <h2 className="text-base font-extrabold text-clinic-ink">
                    تم تسجيل طلب الاشتراك بنجاح ({paymentConfirmation.requestId})
                  </h2>
                  <p className="text-xs text-clinic-secondary sm:text-sm">
                    يرجى تحويل مبلغ{' '}
                    <strong className="text-base text-teal-600">
                      {formatIqd(paymentConfirmation.amountIqd)} د.ع
                    </strong>{' '}
                    عبر تطبيق <strong>SuperQi / Qi Card</strong> إلى البطاقة
                    التالية:
                  </p>

                  <div className="space-y-2 rounded-xl border border-clinic-border bg-clinic-card p-4">
                    <div className="text-xs text-clinic-secondary">
                      {paymentConfirmation.holderName}
                    </div>
                    <div
                      dir="ltr"
                      className="font-mono text-lg font-extrabold tracking-wider text-clinic-ink"
                    >
                      {paymentConfirmation.cardNumber}
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        handleCopyCard(paymentConfirmation.cardNumber)
                      }
                      className="rounded-lg bg-teal-600/10 px-3.5 py-1.5 text-xs font-bold text-teal-700 transition hover:bg-teal-600/20 dark:text-teal-300"
                    >
                      {copiedCard
                        ? '✓ تم نسخ رقم البطاقة'
                        : '📋 نسخ رقم بطاقة كي كارد'}
                    </button>
                  </div>

                  <div className="flex flex-col justify-center gap-2.5 pt-2 sm:flex-row">
                    <a
                      href={buildWhatsAppOrderLink(
                        paymentConfirmation.supportWhatsApp,
                        `مرحباً إدارة LOGOS Clinic، أتممت تحويل الاشتراك عبر كي كارد:\nرقم الطلب: ${paymentConfirmation.requestId}\nالعيادة: ${paymentConfirmation.clinicName}\nالطبيب: ${paymentConfirmation.doctorName}\nالباقة: ${paymentConfirmation.tierName}\nالمبلغ: ${formatIqd(paymentConfirmation.amountIqd)} د.ع\n(مرفق صورة إيصال التحويل)`
                      )}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="rounded-xl bg-emerald-600 px-5 py-2.5 text-sm font-bold text-white transition hover:bg-emerald-700"
                    >
                      📲 إرسال صورة الإيصال عبر واتساب للتفعيل الفوري
                    </a>

                    <button
                      type="button"
                      onClick={() => {
                        setPaymentConfirmation(null);
                        setActiveTab('activate');
                      }}
                      className="rounded-xl border border-clinic-border bg-clinic-card px-4 py-2.5 text-xs font-bold text-clinic-ink"
                    >
                      لدي الرمز بالفعل — إدخال الرمز
                    </button>
                  </div>
                </div>
              ) : (
                <>
                  <div className="flex items-center justify-center gap-2">
                    <button
                      type="button"
                      onClick={() => setBillingCycle('monthly')}
                      className={`rounded-xl px-4 py-2 text-xs font-bold transition sm:text-sm ${
                        billingCycle === 'monthly'
                          ? 'bg-teal-600 text-white'
                          : 'border border-clinic-border bg-clinic-subtle text-clinic-secondary'
                      }`}
                    >
                      اشتراك شهري
                    </button>
                    <button
                      type="button"
                      onClick={() => setBillingCycle('yearly')}
                      className={`rounded-xl px-4 py-2 text-xs font-bold transition sm:text-sm ${
                        billingCycle === 'yearly'
                          ? 'bg-teal-600 text-white'
                          : 'border border-clinic-border bg-clinic-subtle text-clinic-secondary'
                      }`}
                    >
                      اشتراك سنوي (شهران مجاناً)
                    </button>
                  </div>

                  <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
                    {displayPlans.map((planItem) => {
                      const isSelected = selectedTier === planItem.tierKey;
                      const previewPrice = calculateSubscriptionPrice(
                        planItem.tierKey,
                        planItem.tierKey === 'polyclinic' ? doctorsCount : 1
                      );
                      const displayPrice =
                        billingCycle === 'yearly'
                          ? previewPrice.yearlyIqd
                          : previewPrice.monthlyIqd;

                      return (
                        <div
                          key={planItem.tierKey}
                          onClick={() => setSelectedTier(planItem.tierKey)}
                          role="button"
                          tabIndex={0}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter' || e.key === ' ')
                              setSelectedTier(planItem.tierKey);
                          }}
                          className={`flex cursor-pointer flex-col justify-between space-y-3 rounded-2xl border-2 p-4 transition ${
                            isSelected
                              ? 'border-teal-600 bg-teal-600/5 shadow-sm'
                              : 'border-clinic-border bg-clinic-card hover:border-teal-600/40'
                          }`}
                        >
                          <div className="space-y-1.5">
                            <div className="flex items-center justify-between">
                              <span className="text-xs font-extrabold text-teal-600">
                                {planItem.codeName}
                              </span>
                              {planItem.badge && (
                                <span className="rounded-full bg-teal-600/15 px-2 py-0.5 text-[10px] font-bold text-teal-700 dark:text-teal-300">
                                  {planItem.badge}
                                </span>
                              )}
                            </div>
                            <h3 className="text-sm font-extrabold text-clinic-ink">
                              {planItem.nameAr}
                            </h3>
                            <p className="text-xs text-clinic-secondary">
                              {planItem.taglineAr}
                            </p>
                          </div>

                          <div className="border-t border-clinic-border pt-2">
                            <div className="text-lg font-extrabold text-clinic-ink">
                              {formatIqd(displayPrice)}{' '}
                              <span className="text-xs font-normal text-clinic-secondary">
                                د.ع /{' '}
                                {billingCycle === 'yearly' ? 'سنوياً' : 'شهرياً'}
                              </span>
                            </div>
                            {planItem.tierKey === 'polyclinic' &&
                              previewPrice.savedVsLinearIqd > 0 && (
                                <div className="mt-0.5 text-[11px] font-bold text-emerald-600 dark:text-emerald-400">
                                  توفير{' '}
                                  {formatIqd(previewPrice.savedVsLinearIqd)} د.ع
                                  شهرياً لـ {previewPrice.effectiveDoctors} أطباء
                                </div>
                              )}
                          </div>
                        </div>
                      );
                    })}
                  </div>

                  {selectedTier === 'polyclinic' && (
                    <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-clinic-border bg-clinic-subtle/50 p-4">
                      <div>
                        <div className="text-sm font-bold text-clinic-ink">
                          عدد أطباء المجمع الطبي (خصم حجمي متزايد)
                        </div>
                        <div className="text-xs text-clinic-secondary">
                          يشمل {quotaDetails.maxDevices} أجهزة مرخصة +{' '}
                          {formatIqd(quotaDetails.monthlyVoiceMinutes)} دقيقة
                          صوتية +{' '}
                          {formatIqd(quotaDetails.monthlyWhatsAppMessages)} رسالة
                          واتساب
                        </div>
                      </div>

                      <div className="flex items-center gap-3">
                        <button
                          type="button"
                          onClick={() =>
                            setDoctorsCount((prev) => Math.max(3, prev - 1))
                          }
                          className="h-8 w-8 rounded-lg border border-clinic-border bg-clinic-card text-base font-bold"
                        >
                          -
                        </button>
                        <span className="min-w-[4.5rem] text-center text-sm font-extrabold">
                          {doctorsCount} أطباء
                        </span>
                        <button
                          type="button"
                          onClick={() =>
                            setDoctorsCount((prev) => Math.min(25, prev + 1))
                          }
                          className="h-8 w-8 rounded-lg border border-clinic-border bg-clinic-card text-base font-bold"
                        >
                          +
                        </button>
                      </div>
                    </div>
                  )}

                  <form
                    onSubmit={handleSubmitPaymentRequest}
                    className="grid grid-cols-1 gap-3.5 border-t border-clinic-border pt-3 sm:grid-cols-2"
                  >
                    <div>
                      <label className="mb-1.5 block text-xs font-bold text-clinic-ink">
                        اسم العيادة أو المجمع الطبي *
                      </label>
                      <input
                        type="text"
                        required
                        value={clinicName}
                        onChange={(e) => setClinicName(e.target.value)}
                        placeholder="مثال: عيادة الشفاء التخصصية"
                        className="logos-input w-full"
                      />
                    </div>

                    <div>
                      <label className="mb-1.5 block text-xs font-bold text-clinic-ink">
                        اسم الطبيب المسؤول *
                      </label>
                      <input
                        type="text"
                        required
                        value={doctorName}
                        onChange={(e) => setDoctorName(e.target.value)}
                        placeholder="مثال: د. علي الحسيني"
                        className="logos-input w-full"
                      />
                    </div>

                    <div>
                      <label className="mb-1.5 block text-xs font-bold text-clinic-ink">
                        رقم الهاتف (واتساب) *
                      </label>
                      <input
                        type="tel"
                        dir="ltr"
                        required
                        value={phone}
                        onChange={(e) => setPhone(e.target.value)}
                        placeholder="0770XXXXXXX"
                        className="logos-input w-full text-right"
                      />
                    </div>

                    <div>
                      <label className="mb-1.5 block text-xs font-bold text-clinic-ink">
                        الاختصاص الطبي الرئيسي
                      </label>
                      <select
                        value={specialtyId}
                        onChange={(e) => setSpecialtyId(e.target.value)}
                        className="logos-input w-full"
                      >
                        {SPECIALTIES.map((spec) => (
                          <option key={spec.id} value={spec.id}>
                            {spec.nameAr}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div className="sm:col-span-2">
                      <label className="mb-1.5 block text-xs font-bold text-clinic-ink">
                        ملاحظة التحويل أو رقم وصل Qi Card (اختياري)
                      </label>
                      <input
                        type="text"
                        value={receiptNote}
                        onChange={(e) => setReceiptNote(e.target.value)}
                        placeholder="يمكنك تركه فارغاً وإرسال صورة الإيصال عبر واتساب في الخطوة التالية"
                        className="logos-input w-full"
                      />
                    </div>

                    {requestError && (
                      <div className="rounded-xl border border-rose-500/35 bg-rose-500/10 p-3 text-xs font-semibold text-rose-700 dark:text-rose-300 sm:col-span-2">
                        {requestError}
                      </div>
                    )}

                    <div className="flex flex-wrap items-center justify-between gap-3 pt-2 sm:col-span-2">
                      <div className="text-xs text-clinic-secondary">
                        المبلغ المستحق:{' '}
                        <strong className="text-base text-teal-600">
                          {formatIqd(
                            billingCycle === 'yearly'
                              ? pricingDetails.yearlyIqd
                              : pricingDetails.monthlyIqd
                          )}{' '}
                          د.ع
                        </strong>
                      </div>

                      <button
                        type="submit"
                        disabled={isSubmittingRequest}
                        className="rounded-xl bg-teal-600 px-6 py-2.5 text-sm font-extrabold text-white shadow-sm transition hover:bg-teal-700 disabled:opacity-60"
                      >
                        {isSubmittingRequest
                          ? 'جاري تسجيل الطلب...'
                          : 'متابعة وإظهار رقم بطاقة Qi Card'}
                      </button>
                    </div>
                  </form>
                </>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
