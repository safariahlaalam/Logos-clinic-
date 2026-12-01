// src/components/LicenseGate.tsx
"use client";

import React, { useState, useEffect, useMemo, useCallback } from "react";
import {
  SubscriptionTier,
  SUBSCRIPTION_PLANS,
  calculateSubscriptionPrice,
  calculatePlanQuotas,
} from "@/types/logos";
import {
  SPECIALTIES_CONFIG as RAW_SPECIALTIES_CONFIG,
  SPECIALTY_CATEGORIES as RAW_SPECIALTY_CATEGORIES,
} from "@/config/specialties";
import {
  StoredLicenseSession,
  getDeviceInfo,
  isDeviceRemotelyWiped,
  getStoredLicenseSession,
  saveLicenseSession,
  syncLicenseHeartbeat,
} from "@/lib/license-guard";
import { buildWhatsAppLink } from "@/lib/clinical-calculators";

export interface LicenseGateProps {
  children: React.ReactNode | ((session: StoredLicenseSession) => React.ReactNode);
}

type GateTab = "activate" | "subscribe";

interface PaymentConfirmationState {
  requestId: string;
  amountIqd: number;
  cardNumber: string;
  holderName: string;
  supportWhatsApp: string;
  clinicName: string;
  doctorName: string;
  tierName: string;
  billingCycle: "monthly" | "yearly";
}

const FALLBACK_PLAN_META: Record<
  string,
  { codeName: string; nameAr: string; taglineAr: string; monthlyIqd: number; yearlyIqd: number }
> = {
  starter: {
    codeName: "STARTER",
    nameAr: "الباقة الأساسية (Starter)",
    taglineAr: "السجل الطبي الأوفلاين EMR والحاسبات السريرية",
    monthlyIqd: 20000,
    yearlyIqd: 200000,
  },
  pro_ai: {
    codeName: "PRO AI",
    nameAr: "باقة الذكاء الاصطناعي (Pro AI)",
    taglineAr: "المدوّن الصوتي الذكي AI Scribe وأتمتة واتساب",
    monthlyIqd: 65000,
    yearlyIqd: 650000,
  },
  polyclinic: {
    codeName: "ENTERPRISE",
    nameAr: "باقة المجمعات والمراكز الطبية",
    taglineAr: "تعدد الأطباء والأجهزة مع خصم حجمي متزايد",
    monthlyIqd: 130000,
    yearlyIqd: 1300000,
  },
};

function getSafePlanDisplay(tierKey: string) {
  const plansObj = SUBSCRIPTION_PLANS as Record<string, any>;
  const raw =
    plansObj?.[tierKey] ||
    (tierKey === "polyclinic" ? plansObj?.enterprise : undefined) ||
    FALLBACK_PLAN_META[tierKey] ||
    FALLBACK_PLAN_META.pro_ai;
  const fallback = FALLBACK_PLAN_META[tierKey] || FALLBACK_PLAN_META.pro_ai;

  return {
    codeName: raw.codeName || String(tierKey).toUpperCase(),
    nameAr: raw.nameAr || fallback.nameAr,
    taglineAr: raw.taglineAr || fallback.taglineAr,
    monthlyIqd: Number(raw.monthlyIqd ?? raw.monthlyPriceIqd ?? fallback.monthlyIqd),
    yearlyIqd: Number(raw.yearlyIqd ?? raw.yearlyPriceIqd ?? fallback.yearlyIqd),
  };
}

function getSafePricing(tierKey: string, doctorsCount: number) {
  const mappedTier = tierKey === "polyclinic" ? "enterprise" : tierKey;
  const raw = calculateSubscriptionPrice(mappedTier as SubscriptionTier, doctorsCount) as any;
  const basePlan = getSafePlanDisplay(tierKey);

  const effectiveDoctors = tierKey === "polyclinic" ? Math.max(3, doctorsCount) : 1;
  const unitMonthly = tierKey === "polyclinic" ? 45000 : basePlan.monthlyIqd;
  const computedMonthly =
    typeof raw?.monthlyIqd === "number" && raw.monthlyIqd > 0
      ? tierKey === "polyclinic"
        ? Math.round(effectiveDoctors * 45000)
        : raw.monthlyIqd
      : basePlan.monthlyIqd * effectiveDoctors;

  const computedYearly =
    typeof raw?.yearlyIqd === "number" && raw.yearlyIqd > 0 && tierKey !== "polyclinic"
      ? raw.yearlyIqd
      : computedMonthly * 10;

  const linearMonthly = 65000 * effectiveDoctors;
  const savedVsLinearIqd =
    typeof raw?.savedVsLinearIqd === "number"
      ? raw.savedVsLinearIqd
      : tierKey === "polyclinic"
      ? Math.max(0, linearMonthly - unitMonthly * effectiveDoctors)
      : 0;

  return {
    monthlyIqd: computedMonthly,
    yearlyIqd: computedYearly,
    savedVsLinearIqd,
    effectiveDoctors,
  };
}

function formatIqd(amount: number): string {
  if (!Number.isFinite(amount)) return "0";
  return Math.round(amount).toLocaleString("en-US");
}

const NORMALIZED_SPECIALTIES: Array<{ id: string; nameAr: string; category: string }> =
  Array.isArray(RAW_SPECIALTIES_CONFIG)
    ? RAW_SPECIALTIES_CONFIG
    : Object.entries((RAW_SPECIALTIES_CONFIG as Record<string, any>) || {})
        .filter(([, val]) => val && typeof val === "object")
        .map(([key, val]) => ({
          id: val.id || key,
          nameAr: val.nameAr || val.name || key,
          category: val.category || "التخصصات الطبية",
        }));

const NORMALIZED_CATEGORIES: Array<[string, string]> = Array.isArray(RAW_SPECIALTY_CATEGORIES)
  ? RAW_SPECIALTY_CATEGORIES.map((c) => [String(c), String(c)])
  : Object.entries((RAW_SPECIALTY_CATEGORIES as Record<string, string>) || {});

export default function LicenseGate({ children }: LicenseGateProps) {
  const [isInitializing, setIsInitializing] = useState(true);
  const [session, setSession] = useState<StoredLicenseSession | null>(null);
  const [wiped, setWiped] = useState(false);
  const [offlineMode, setOfflineMode] = useState(false);
  const [deviceId, setDeviceId] = useState("...");

  // حالة التبويبات في شاشة البداية
  const [activeTab, setActiveTab] = useState<GateTab>("activate");

  // حقول تفعيل رمز موجود
  const [licenseKeyInput, setLicenseKeyInput] = useState("");
  const [isActivating, setIsActivating] = useState(false);
  const [activateError, setActivateError] = useState<string | null>(null);

  // حقول طلب اشتراك جديد والدفع عبر Qi Card
  const [selectedTier, setSelectedTier] = useState<SubscriptionTier>("pro_ai");
  const [billingCycle, setBillingCycle] = useState<"monthly" | "yearly">("monthly");
  const [doctorsCount, setDoctorsCount] = useState<number>(3);
  const [clinicName, setClinicName] = useState("");
  const [doctorName, setDoctorName] = useState("");
  const [phone, setPhone] = useState("");
  const [specialtyId, setSpecialtyId] = useState(
    NORMALIZED_SPECIALTIES[0]?.id || "internal-medicine"
  );
  const [receiptNote, setReceiptNote] = useState("");

  const [isSubmittingRequest, setIsSubmittingRequest] = useState(false);
  const [requestError, setRequestError] = useState<string | null>(null);
  const [paymentConfirmation, setPaymentConfirmation] =
    useState<PaymentConfirmationState | null>(null);
  const [copiedCard, setCopiedCard] = useState(false);

  // الفحص الأولي عند فتح التطبيق + المزامنة الصامتة في الخلفية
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
          setSession(cached);
          setIsInitializing(false);
        }

        if (cached?.licenseKey) {
          const syncRes = await syncLicenseHeartbeat(cached);
          if (!isMounted) return;

          if (syncRes.remoteWipe || (syncRes as any).status === "wiped") {
            setWiped(true);
            setSession(null);
          } else if (syncRes.session) {
            setSession(syncRes.session);
            setOfflineMode(Boolean((syncRes as any).offlineFallback));
          }
        }
      } catch {
        // الحفاظ على الجلسة المحلية دون انهيار
      } finally {
        if (isMounted) setIsInitializing(false);
      }
    }

    void bootstrapLicense();

    return () => {
      isMounted = false;
    };
  }, []);

  // حساب التسعير والحصص التفاعلية للباقة المختارة
  const pricingDetails = useMemo(() => {
    const count = selectedTier === "polyclinic" ? doctorsCount : 1;
    return getSafePricing(String(selectedTier), count);
  }, [selectedTier, doctorsCount]);

  const quotaDetails = useMemo(() => {
    const count = selectedTier === "polyclinic" ? doctorsCount : 1;
    const mappedTier = selectedTier === "polyclinic" ? "enterprise" : selectedTier;
    const q = calculatePlanQuotas(mappedTier, count) as any;
    return {
      maxDevices: q?.maxDevices ?? 5,
      voiceMinutesLimit: q?.voiceMinutesLimit ?? q?.monthlyAiMinutes ?? 1000,
      whatsappAutoLimit: q?.whatsappAutoLimit ?? q?.monthlyWhatsAppMessages ?? 6000,
    };
  }, [selectedTier, doctorsCount]);

  // 1. تفعيل رمز الاشتراك
  const handleActivateLicense = useCallback(
    async (e: React.FormEvent) => {
      e.preventDefault();
      const cleanedKey = licenseKeyInput.trim().toUpperCase();
      if (!cleanedKey) {
        setActivateError("يرجى إدخال رمز التفعيل أولاً.");
        return;
      }

      setIsActivating(true);
      setActivateError(null);

      try {
        const device = getDeviceInfo();
        const res = await fetch("/api/license", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            action: "activate",
            licenseKey: cleanedKey,
            device,
          }),
        });

        const data = await res.json().catch(() => null);

        if (data?.status === "wiped") {
          setWiped(true);
          setSession(null);
          return;
        }

        if (!res.ok || !data?.valid || !data?.license) {
          setActivateError(
            data?.error || "تعذر تفعيل الرمز. تأكد من صحة الرمز واتصالك بالإنترنت."
          );
          return;
        }

        const lic = data.license;
        const tierValue = (lic.tier as SubscriptionTier) || "pro_ai";
        const doctorsNum = Number(lic.doctorsCount) || 1;
        const newSession: StoredLicenseSession = {
          licenseKey: String(lic.licenseKey || cleanedKey),
          clinicName: String(lic.clinicName || "عيادة طبية"),
          doctorName: String(lic.doctorName || "الطبيب"),
          specialtyId: String(lic.specialtyId || "internal-medicine"),
          tier: tierValue,
          status: lic.status || "active",
          deviceId: device.deviceId,
          activatedAt: new Date().toISOString(),
          expiresAt: String(lic.expiresAt || ""),
          quotas: calculatePlanQuotas(tierValue, doctorsNum),
          voiceMinutesUsed: Number(lic.voiceMinutesUsed) || 0,
          aiScribesUsed: Number(lic.aiScribesUsed) || 0,
          whatsappMessagesUsed: Number(lic.whatsappSentUsed ?? lic.whatsappMessagesUsed) || 0,
          lastSyncedAt: new Date().toISOString(),
        };

        saveLicenseSession(newSession);
        setSession(newSession);
      } catch {
        setActivateError("تعذر الاتصال بالخادم حالياً. يرجى المحاولة مرة أخرى.");
      } finally {
        setIsActivating(false);
      }
    },
    [licenseKeyInput]
  );

  // 2. إرسال طلب اشتراك جديد والدفع عبر Qi Card
  const handleSubmitPaymentRequest = useCallback(
    async (e: React.FormEvent) => {
      e.preventDefault();
      if (!clinicName.trim() || !doctorName.trim() || !phone.trim()) {
        setRequestError("يرجى إدخال اسم العيادة واسم الطبيب ورقم الهاتف.");
        return;
      }

      setIsSubmittingRequest(true);
      setRequestError(null);

      try {
        const res = await fetch("/api/license", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            action: "request_payment",
            clinicName: clinicName.trim(),
            doctorName: doctorName.trim(),
            phone: phone.trim(),
            specialtyId,
            tier: selectedTier,
            doctorsCount: selectedTier === "polyclinic" ? doctorsCount : 1,
            billingCycle,
            receiptNote: receiptNote.trim(),
          }),
        });

        const data = await res.json().catch(() => null);

        if (!res.ok || !data?.ok || !data?.request) {
          setRequestError(data?.error || "حدث خطأ أثناء تسجيل طلب الاشتراك.");
          return;
        }

        const planInfo = getSafePlanDisplay(String(selectedTier));

        setPaymentConfirmation({
          requestId: data.request.id,
          amountIqd: data.request.amountIqd,
          cardNumber: data.developerQiCard?.cardNumber || "7114-XXXX-XXXX-9021",
          holderName: data.developerQiCard?.holderName || "Logos Clinic Iraq",
          supportWhatsApp: data.developerQiCard?.supportWhatsApp || "9647700000000",
          clinicName: clinicName.trim(),
          doctorName: doctorName.trim(),
          tierName: planInfo.nameAr,
          billingCycle,
        });
      } catch {
        setRequestError("تعذر إرسال الطلب حالياً. تحقق من اتصال الإنترنت.");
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
    if (typeof navigator !== "undefined" && navigator.clipboard) {
      navigator.clipboard.writeText(cardNumber).catch(() => {});
    }
    setCopiedCard(true);
    setTimeout(() => setCopiedCard(false), 2500);
  };

  // شاشة القفل النهائي عند تنفيذ Remote Wipe
  if (wiped) {
    return (
      <div
        dir="rtl"
        className="min-h-screen bg-[#161B19] text-white flex items-center justify-center p-6"
      >
        <div className="max-w-md w-full bg-[#1E2623] border border-rose-500/40 rounded-3xl p-7 text-center space-y-4 shadow-2xl">
          <div className="w-16 h-16 rounded-2xl bg-rose-500/15 text-rose-400 mx-auto flex items-center justify-center text-3xl font-bold">
            🛡️
          </div>
          <h1 className="text-xl font-extrabold text-rose-300">
            تم إيقاف الترخيص ومسح البيانات محلياً
          </h1>
          <p className="text-sm text-slate-300 leading-relaxed">
            تم تنفيذ أمر الحماية المركزية والمسح الفوري عن بُعد (Remote Wipe) لهذا
            الجهاز. جميع البيانات المؤقتة أُزيلت لحماية خصوصية العيادة.
          </p>
          <div className="text-xs font-mono text-slate-400 bg-black/30 py-2 px-3 rounded-xl">
            Device ID: {deviceId}
          </div>
        </div>
      </div>
    );
  }

  // شاشة التحميل السريعة
  if (isInitializing) {
    return (
      <div
        dir="rtl"
        className="min-h-screen bg-[#F4F7F5] flex items-center justify-center p-6"
      >
        <div className="text-center space-y-3">
          <div className="w-12 h-12 rounded-2xl bg-[#236B58] text-white font-extrabold text-xl mx-auto flex items-center justify-center animate-pulse">
            L
          </div>
          <p className="text-sm font-bold text-[#1E2925]">
            جاري تهيئة Logos Clinic والتحقق من الترخيص...
          </p>
        </div>
      </div>
    );
  }

  // إذا كان الترخيص مفعّلاً: عرض واجهة الطبيب سواء كانت JSX أو Render Prop
  if (session) {
    const isFrozen =
      (session.status as string) === "read_only" || session.status === "expired";
    return (
      <>
        {isFrozen && (
          <div
            dir="rtl"
            className="bg-amber-600 text-white px-4 py-2 text-xs sm:text-sm font-bold flex flex-wrap items-center justify-between gap-2"
          >
            <span>
              ⚠️ الاشتراك في وضع القراءة فقط (Read-Only) — يمكنك استعراض السجلات،
              ويرجى التجديد لإضافة زيارات جديدة.
            </span>
            <button
              type="button"
              onClick={() => {
                setSession(null);
                setActiveTab("subscribe");
              }}
              className="bg-white text-amber-900 px-3 py-1 rounded-lg text-xs font-extrabold hover:bg-amber-50"
            >
              تجديد الاشتراك الآن
            </button>
          </div>
        )}
        {offlineMode && !isFrozen && (
          <div
            dir="rtl"
            className="bg-[#1E2925] text-emerald-200 px-4 py-1 text-[11px] text-center"
          >
            وضع العمل أوفلاين (Local-First) نشط — جميع البيانات محفوظة محلياً بأمان.
          </div>
        )}
        {typeof children === "function" ? children(session) : children}
      </>
    );
  }

  // شاشة البداية: تفعيل رمز أو اختيار باقة والدفع عبر Qi Card
  return (
    <div
      dir="rtl"
      className="min-h-screen bg-[#F4F7F5] text-[#1E2925] py-8 px-4 sm:px-6 flex flex-col items-center justify-center"
    >
      <div className="max-w-4xl w-full space-y-6">
        {/* الترويسة */}
        <div className="text-center space-y-2">
          <div className="inline-flex items-center gap-2 bg-[#236B58]/10 text-[#236B58] px-4 py-1.5 rounded-full text-xs font-extrabold">
            <span>Logos Clinic — Medical AI Assistant</span>
            <span>•</span>
            <span>نظام العيادات الذكي</span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-[#1E2925]">
            مرحباً بك في الجيل الجديد لإدارة العيادات الطبية
          </h1>
          <p className="text-sm text-slate-600 max-w-2xl mx-auto">
            يدعم 43 تخصصاً طبياً وسنياً، الحاسبات السريرية أوفلاين، المساعد الصوتي
            الذكي للوصفات، ومحرك المتابعة وتقييم خرائط جوجل.
          </p>
        </div>

        {/* التبويبات الرئيسية */}
        <div className="bg-white rounded-3xl border border-[#D8E2DD] shadow-sm overflow-hidden">
          <div className="grid grid-cols-2 border-b border-[#E5ECE8] bg-[#FAFDFB]">
            <button
              type="button"
              onClick={() => setActiveTab("activate")}
              className={`py-4 px-4 text-sm sm:text-base font-extrabold transition ${
                activeTab === "activate"
                  ? "bg-white text-[#236B58] border-b-2 border-[#236B58]"
                  : "text-slate-500 hover:text-[#1E2925]"
              }`}
            >
              🔑 لدي رمز تفعيل (Activation Key)
            </button>
            <button
              type="button"
              onClick={() => setActiveTab("subscribe")}
              className={`py-4 px-4 text-sm sm:text-base font-extrabold transition ${
                activeTab === "subscribe"
                  ? "bg-white text-[#236B58] border-b-2 border-[#236B58]"
                  : "text-slate-500 hover:text-[#1E2925]"
              }`}
            >
              💳 اشتراك جديد والدفع عبر Qi Card
            </button>
          </div>

          {/* محتوى التبويب 1: تفعيل الرمز */}
          {activeTab === "activate" && (
            <form
              onSubmit={handleActivateLicense}
              className="p-6 sm:p-8 max-w-lg mx-auto space-y-5"
            >
              <div className="space-y-1.5">
                <label className="block text-sm font-bold text-[#1E2925]">
                  أدخل رمز التفعيل الخاص بعيادتك
                </label>
                <input
                  type="text"
                  dir="ltr"
                  value={licenseKeyInput}
                  onChange={(e) => setLicenseKeyInput(e.target.value.toUpperCase())}
                  placeholder="LOGOS-XXXX-XXXX"
                  className="w-full text-center font-mono text-lg tracking-widest uppercase rounded-2xl border-2 border-[#CBD5D0] bg-[#F9FBFA] px-4 py-3.5 focus:outline-none focus:border-[#236B58]"
                />
                <p className="text-xs text-slate-500 text-center">
                  للتجربة الفورية يمكنك استخدام:{" "}
                  <button
                    type="button"
                    onClick={() => setLicenseKeyInput("LOGOS-PRO-2026")}
                    className="font-mono font-bold text-[#236B58] underline"
                  >
                    LOGOS-PRO-2026
                  </button>
                </p>
              </div>

              {activateError && (
                <div className="rounded-xl bg-rose-50 border border-rose-200 p-3 text-xs font-bold text-rose-800 text-center">
                  {activateError}
                </div>
              )}

              <button
                type="submit"
                disabled={isActivating}
                className="w-full py-3.5 rounded-2xl bg-[#236B58] hover:bg-[#1B5445] disabled:opacity-60 text-white font-extrabold text-base shadow-sm transition"
              >
                {isActivating ? "جاري التحقق وتفعيل الجهاز..." : "تفعيل والدخول للعيادة"}
              </button>

              <div className="text-center text-[11px] text-slate-400 font-mono">
                معرّف هذا الجهاز المحمي: {deviceId}
              </div>
            </form>
          )}

          {/* محتوى التبويب 2: الباقات والدفع عبر Qi Card */}
          {activeTab === "subscribe" && (
            <div className="p-5 sm:p-7 space-y-6">
              {paymentConfirmation ? (
                <div className="max-w-xl mx-auto bg-[#F4F7F5] border border-[#236B58]/30 rounded-2xl p-6 space-y-4 text-center">
                  <div className="w-12 h-12 rounded-2xl bg-[#236B58] text-white mx-auto flex items-center justify-center text-xl font-bold">
                    ✓
                  </div>
                  <h2 className="text-lg font-extrabold text-[#1E2925]">
                    تم تسجيل طلب الاشتراك بنجاح ({paymentConfirmation.requestId})
                  </h2>
                  <p className="text-xs sm:text-sm text-slate-600">
                    يرجى تحويل مبلغ{" "}
                    <strong className="text-[#236B58] text-base">
                      {formatIqd(paymentConfirmation.amountIqd)} د.ع
                    </strong>{" "}
                    عبر تطبيق <strong>SuperQi / Qi Card</strong> إلى البطاقة التالية:
                  </p>

                  <div className="bg-white border border-[#D8E2DD] rounded-2xl p-4 space-y-2">
                    <div className="text-xs text-slate-500">
                      {paymentConfirmation.holderName}
                    </div>
                    <div
                      dir="ltr"
                      className="font-mono text-xl font-extrabold tracking-wider text-[#1E2925]"
                    >
                      {paymentConfirmation.cardNumber}
                    </div>
                    <button
                      type="button"
                      onClick={() => handleCopyCard(paymentConfirmation.cardNumber)}
                      className="px-4 py-1.5 rounded-xl bg-[#236B58]/10 text-[#236B58] text-xs font-bold hover:bg-[#236B58]/20 transition"
                    >
                      {copiedCard ? "✓ تم نسخ رقم البطاقة" : "📋 نسخ رقم بطاقة كي كارد"}
                    </button>
                  </div>

                  <div className="flex flex-col sm:flex-row gap-2.5 justify-center pt-2">
                    <a
                      href={buildWhatsAppLink(
                        paymentConfirmation.supportWhatsApp,
                        `مرحباً إدارة Logos Clinic، أتممت تحويل الاشتراك عبر كي كارد:\nرقم الطلب: ${paymentConfirmation.requestId}\nالعيادة: ${paymentConfirmation.clinicName}\nالطبيب: ${paymentConfirmation.doctorName}\nالباقة: ${paymentConfirmation.tierName}\nالمبلغ: ${formatIqd(paymentConfirmation.amountIqd)} د.ع\n(مرفق صورة إيصال التحويل)`
                      )}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="px-5 py-3 rounded-xl bg-[#25D366] hover:bg-[#1EBE5D] text-white font-extrabold text-sm shadow-xs transition"
                    >
                      📲 إرسال صورة الإيصال عبر واتساب للتفعيل الفوري
                    </a>

                    <button
                      type="button"
                      onClick={() => {
                        setPaymentConfirmation(null);
                        setActiveTab("activate");
                      }}
                      className="px-4 py-3 rounded-xl bg-white border border-[#CBD5D0] text-xs font-bold text-[#1E2925]"
                    >
                      لدي الرمز بالفعل — إدخال الرمز
                    </button>
                  </div>
                </div>
              ) : (
                <>
                  {/* مفتاح التبديل شهري / سنوي */}
                  <div className="flex items-center justify-center gap-2">
                    <button
                      type="button"
                      onClick={() => setBillingCycle("monthly")}
                      className={`px-4 py-2 rounded-xl text-xs sm:text-sm font-bold transition ${
                        billingCycle === "monthly"
                          ? "bg-[#236B58] text-white"
                          : "bg-[#F4F7F5] text-slate-600"
                      }`}
                    >
                      اشتراك شهري
                    </button>
                    <button
                      type="button"
                      onClick={() => setBillingCycle("yearly")}
                      className={`px-4 py-2 rounded-xl text-xs sm:text-sm font-bold transition ${
                        billingCycle === "yearly"
                          ? "bg-[#236B58] text-white"
                          : "bg-[#F4F7F5] text-slate-600"
                      }`}
                    >
                      اشتراك سنوي (شهران مجاناً 🎁)
                    </button>
                  </div>

                  {/* بطاقات الباقات الثلاث */}
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                    {(["starter", "pro_ai", "polyclinic"] as SubscriptionTier[]).map(
                      (tierKey) => {
                        const plan = getSafePlanDisplay(String(tierKey));
                        const isSelected = selectedTier === tierKey;
                        const previewPrice = getSafePricing(
                          String(tierKey),
                          tierKey === "polyclinic" ? doctorsCount : 1
                        );
                        const displayPrice =
                          billingCycle === "yearly"
                            ? previewPrice.yearlyIqd
                            : previewPrice.monthlyIqd;

                        return (
                          <div
                            key={tierKey}
                            onClick={() => setSelectedTier(tierKey)}
                            role="button"
                            tabIndex={0}
                            onKeyDown={(e) => {
                              if (e.key === "Enter" || e.key === " ")
                                setSelectedTier(tierKey);
                            }}
                            className={`rounded-2xl p-4 border-2 cursor-pointer transition flex flex-col justify-between space-y-3 ${
                              isSelected
                                ? "border-[#236B58] bg-[#236B58]/5 shadow-sm"
                                : "border-[#E0E8E4] bg-white hover:border-[#236B58]/40"
                            }`}
                          >
                            <div className="space-y-1.5">
                              <div className="flex items-center justify-between">
                                <span className="text-xs font-extrabold text-[#236B58]">
                                  {plan.codeName}
                                </span>
                                {tierKey === "pro_ai" && (
                                  <span className="text-[10px] bg-amber-100 text-amber-900 px-2 py-0.5 rounded-full font-bold">
                                    الأكثر طلباً
                                  </span>
                                )}
                              </div>
                              <h3 className="font-extrabold text-base text-[#1E2925]">
                                {plan.nameAr}
                              </h3>
                              <p className="text-xs text-slate-500">{plan.taglineAr}</p>
                            </div>

                            <div className="pt-2 border-t border-[#E5ECE8]">
                              <div className="text-xl font-extrabold text-[#1E2925]">
                                {formatIqd(displayPrice)}{" "}
                                <span className="text-xs font-normal text-slate-500">
                                  د.ع / {billingCycle === "yearly" ? "سنوياً" : "شهرياً"}
                                </span>
                              </div>
                              {tierKey === "polyclinic" &&
                                previewPrice.savedVsLinearIqd > 0 && (
                                  <div className="text-[11px] font-bold text-emerald-700 mt-0.5">
                                    توفير {formatIqd(previewPrice.savedVsLinearIqd)} د.ع
                                    شهرياً لـ {previewPrice.effectiveDoctors} أطباء
                                  </div>
                                )}
                            </div>
                          </div>
                        );
                      }
                    )}
                  </div>

                  {/* عداد الأطباء لباقة المجمعات */}
                  {selectedTier === "polyclinic" && (
                    <div className="rounded-2xl bg-[#F4F7F5] border border-[#D8E2DD] p-4 flex flex-wrap items-center justify-between gap-3">
                      <div>
                        <div className="font-bold text-sm text-[#1E2925]">
                          عدد أطباء المجمع الطبي (خصم حجمي متزايد)
                        </div>
                        <div className="text-xs text-slate-600">
                          يشمل {quotaDetails.maxDevices} أجهزة مرخصة +{" "}
                          {formatIqd(quotaDetails.voiceMinutesLimit)} دقيقة صوتية +{" "}
                          {formatIqd(quotaDetails.whatsappAutoLimit)} رسالة متابعة
                        </div>
                      </div>

                      <div className="flex items-center gap-3">
                        <button
                          type="button"
                          onClick={() =>
                            setDoctorsCount((prev) => Math.max(3, prev - 1))
                          }
                          className="w-9 h-9 rounded-xl bg-white border border-[#CBD5D0] font-extrabold text-lg"
                        >
                          -
                        </button>
                        <span className="font-extrabold text-base min-w-[4.5rem] text-center">
                          {doctorsCount} أطباء
                        </span>
                        <button
                          type="button"
                          onClick={() =>
                            setDoctorsCount((prev) => Math.min(25, prev + 1))
                          }
                          className="w-9 h-9 rounded-xl bg-white border border-[#CBD5D0] font-extrabold text-lg"
                        >
                          +
                        </button>
                      </div>
                    </div>
                  )}

                  {/* نموذج بيانات العيادة وطلب الدفع */}
                  <form
                    onSubmit={handleSubmitPaymentRequest}
                    className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 pt-2 border-t border-[#E5ECE8]"
                  >
                    <div>
                      <label className="block text-xs font-bold mb-1">
                        اسم العيادة أو المجمع الطبي *
                      </label>
                      <input
                        type="text"
                        required
                        value={clinicName}
                        onChange={(e) => setClinicName(e.target.value)}
                        placeholder="مثال: عيادة الشفاء التخصصية"
                        className="w-full rounded-xl border border-[#CBD5D0] px-3.5 py-2.5 text-sm focus:outline-none focus:border-[#236B58]"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-bold mb-1">
                        اسم الطبيب المسؤول *
                      </label>
                      <input
                        type="text"
                        required
                        value={doctorName}
                        onChange={(e) => setDoctorName(e.target.value)}
                        placeholder="مثال: د. علي الحسيني"
                        className="w-full rounded-xl border border-[#CBD5D0] px-3.5 py-2.5 text-sm focus:outline-none focus:border-[#236B58]"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-bold mb-1">
                        رقم الهاتف (واتساب) *
                      </label>
                      <input
                        type="tel"
                        dir="ltr"
                        required
                        value={phone}
                        onChange={(e) => setPhone(e.target.value)}
                        placeholder="0770XXXXXXX"
                        className="w-full rounded-xl border border-[#CBD5D0] px-3.5 py-2.5 text-sm text-right focus:outline-none focus:border-[#236B58]"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-bold mb-1">
                        الاختصاص الطبي الرئيسي
                      </label>
                      <select
                        value={specialtyId}
                        onChange={(e) => setSpecialtyId(e.target.value)}
                        className="w-full rounded-xl border border-[#CBD5D0] bg-white px-3 py-2.5 text-sm focus:outline-none focus:border-[#236B58]"
                      >
                        {NORMALIZED_CATEGORIES.length > 0 ? (
                          NORMALIZED_CATEGORIES.map(([catKey, catLabel]) => (
                            <optgroup key={catKey} label={catLabel}>
                              {NORMALIZED_SPECIALTIES.filter(
                                (s) => s.category === catKey || s.category === catLabel
                              ).map((spec) => (
                                <option key={spec.id} value={spec.id}>
                                  {spec.nameAr}
                                </option>
                              ))}
                            </optgroup>
                          ))
                        ) : (
                          NORMALIZED_SPECIALTIES.map((spec) => (
                            <option key={spec.id} value={spec.id}>
                              {spec.nameAr}
                            </option>
                          ))
                        )}
                      </select>
                    </div>

                    <div className="sm:col-span-2">
                      <label className="block text-xs font-bold mb-1">
                        ملاحظة التحويل أو رقم وصل Qi Card (اختياري)
                      </label>
                      <input
                        type="text"
                        value={receiptNote}
                        onChange={(e) => setReceiptNote(e.target.value)}
                        placeholder="يمكنك تركه فارغاً وإرسال صورة الإيصال عبر واتساب في الخطوة التالية"
                        className="w-full rounded-xl border border-[#CBD5D0] px-3.5 py-2.5 text-sm focus:outline-none focus:border-[#236B58]"
                      />
                    </div>

                    {requestError && (
                      <div className="sm:col-span-2 rounded-xl bg-rose-50 border border-rose-200 p-3 text-xs font-bold text-rose-800">
                        {requestError}
                      </div>
                    )}

                    <div className="sm:col-span-2 flex flex-wrap items-center justify-between gap-3 pt-2">
                      <div className="text-xs text-slate-600">
                        المبلغ المستحق:{" "}
                        <strong className="text-base text-[#236B58]">
                          {formatIqd(
                            billingCycle === "yearly"
                              ? pricingDetails.yearlyIqd
                              : pricingDetails.monthlyIqd
                          )}{" "}
                          د.ع
                        </strong>
                      </div>

                      <button
                        type="submit"
                        disabled={isSubmittingRequest}
                        className="px-6 py-3 rounded-2xl bg-[#236B58] hover:bg-[#1B5445] disabled:opacity-60 text-white font-extrabold text-sm shadow-sm transition"
                      >
                        {isSubmittingRequest
                          ? "جاري تسجيل الطلب..."
                          : "متابعة وإظهار رقم بطاقة Qi Card"}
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
