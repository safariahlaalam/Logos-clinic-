// src/app/master-control/page.tsx
"use client";

import React, { useState, useCallback, useMemo } from "react";
import {
  SubscriptionTier,
  SUBSCRIPTION_PLANS,
  calculatePlanQuotas,
} from "@/types/logos";
import { SPECIALTIES_CONFIG } from "@/config/specialties";
import { buildWhatsAppLink } from "@/lib/clinical-calculators";

type LicenseStatus = "active" | "read_only" | "expired" | "wiped";

interface BoundDevice {
  deviceId: string;
  fingerprint: string;
  platform: string;
  boundAt: string;
  lastSeenAt: string;
}

interface ServerLicenseRecord {
  licenseKey: string;
  clinicName: string;
  doctorName: string;
  phone: string;
  specialtyId: string;
  tier: SubscriptionTier;
  doctorsCount: number;
  status: LicenseStatus;
  expiresAt: string;
  createdAt: string;
  googleMapsUrl?: string;
  voiceMinutesUsed: number;
  whatsappSentUsed: number;
  boundDevices: BoundDevice[];
}

interface PaymentRequestRecord {
  id: string;
  clinicName: string;
  doctorName: string;
  phone: string;
  specialtyId: string;
  tier: SubscriptionTier;
  doctorsCount: number;
  billingCycle: "monthly" | "yearly";
  amountIqd: number;
  receiptNote: string;
  status: "pending" | "approved" | "rejected";
  generatedLicenseKey?: string;
  createdAt: string;
}

type AdminTab = "requests" | "licenses" | "create" | "supabase_sql";

const SUPABASE_SETUP_SQL = `-- انسخ هذا الكود والصقه في Supabase SQL Editor لتفعيل التخزين السحابي الدائم
create table if not exists public.logos_licenses (
  license_key text primary key,
  clinic_name text not null,
  doctor_name text not null,
  phone text default '',
  specialty_id text default 'internal_general',
  tier text not null default 'pro_ai',
  doctors_count integer not null default 1,
  status text not null default 'active',
  expires_at timestamptz not null,
  google_maps_url text,
  voice_minutes_used integer not null default 0,
  whatsapp_sent_used integer not null default 0,
  bound_devices jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now()
);

create table if not exists public.logos_payment_requests (
  id text primary key,
  clinic_name text not null,
  doctor_name text not null,
  phone text not null,
  specialty_id text default 'internal_general',
  tier text not null default 'pro_ai',
  doctors_count integer not null default 1,
  billing_cycle text not null default 'monthly',
  amount_iqd bigint not null default 0,
  receipt_note text default '',
  status text not null default 'pending',
  generated_license_key text,
  created_at timestamptz not null default now()
);`;

function formatDateSafe(iso: string): string {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString("ar-IQ");
}

function copyToClipboardSafe(text: string): void {
  if (typeof navigator !== "undefined" && navigator.clipboard) {
    navigator.clipboard.writeText(text).catch(() => {});
  }
}

export default function MasterControlPage() {
  const [adminSecret, setAdminSecret] = useState("");
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  const [activeTab, setActiveTab] = useState<AdminTab>("requests");
  const [licenses, setLicenses] = useState<ServerLicenseRecord[]>([]);
  const [paymentRequests, setPaymentRequests] = useState<PaymentRequestRecord[]>([]);
  const [searchTerm, setSearchTerm] = useState("");
  const [toast, setToast] = useState<string | null>(null);

  // تأكيد مزدوج لزر الإيقاف والمسح الفوري (Remote Wipe) لمنع الضغط بالخطأ على الآيفون
  const [wipeConfirmKey, setWipeConfirmKey] = useState<string | null>(null);

  // نموذج توليد رمز مباشر
  const [newClinicName, setNewClinicName] = useState("");
  const [newDoctorName, setNewDoctorName] = useState("");
  const [newPhone, setNewPhone] = useState("");
  const [newSpecialtyId, setNewSpecialtyId] = useState("internal_general");
  const [newTier, setNewTier] = useState<SubscriptionTier>("pro_ai");
  const [newDoctorsCount, setNewDoctorsCount] = useState(1);
  const [newDurationDays, setNewDurationDays] = useState(30);
  const [newGoogleMapsUrl, setNewGoogleMapsUrl] = useState("");

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    setTimeout(() => {
      setToast((prev) => (prev === msg ? null : prev));
    }, 3200);
  }, []);

  // جلب بيانات التراخيص وطلبات الدفع
  const fetchDashboardData = useCallback(
    async (secretToUse: string) => {
      setIsLoading(true);
      setAuthError(null);
      try {
        const res = await fetch("/api/license", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            action: "admin_list",
            adminSecret: secretToUse,
          }),
        });

        const data = await res.json().catch(() => null);
        if (!res.ok || !data?.ok) {
          setAuthError(data?.error || "فشل التحقق من رمز الدخول السري.");
          setIsAuthenticated(false);
          return;
        }

        setLicenses(Array.isArray(data.licenses) ? data.licenses : []);
        setPaymentRequests(
          Array.isArray(data.paymentRequests) ? data.paymentRequests : []
        );
        setIsAuthenticated(true);
      } catch {
        setAuthError("تعذر الاتصال بالخادم حالياً.");
      } finally {
        setIsLoading(false);
      }
    },
    []
  );

  const handleLogin = (e: React.FormEvent) => {
    e.preventDefault();
    if (!adminSecret.trim()) {
      setAuthError("أدخل الرمز السري لغرفة التحكم.");
      return;
    }
    void fetchDashboardData(adminSecret.trim());
  };

  // قبول طلب دفع Qi Card وتوليد الرمز تلقائياً
  const handleApprovePaymentRequest = async (requestId: string) => {
    setIsLoading(true);
    try {
      const res = await fetch("/api/license", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "admin_approve_request",
          adminSecret,
          requestId,
        }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok || !data?.ok) {
        showToast(data?.error || "تعذر قبول الطلب.");
        return;
      }

      copyToClipboardSafe(data.license?.licenseKey || "");
      showToast(`✓ تم التفعيل وتوليد الرمز: ${data.license?.licenseKey} (نُسخ للحافظة)`);
      await fetchDashboardData(adminSecret);
    } finally {
      setIsLoading(false);
    }
  };

  // توليد ترخيص جديد يدوياً
  const handleCreateManualLicense = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newClinicName.trim() || !newDoctorName.trim()) {
      showToast("يرجى إدخال اسم العيادة واسم الطبيب.");
      return;
    }

    setIsLoading(true);
    try {
      const res = await fetch("/api/license", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "admin_create_license",
          adminSecret,
          clinicName: newClinicName.trim(),
          doctorName: newDoctorName.trim(),
          phone: newPhone.trim(),
          specialtyId: newSpecialtyId,
          tier: newTier,
          doctorsCount: newTier === "polyclinic" ? Math.max(3, newDoctorsCount) : 1,
          durationDays: newDurationDays,
          googleMapsUrl: newGoogleMapsUrl.trim(),
        }),
      });

      const data = await res.json().catch(() => null);
      if (!res.ok || !data?.ok) {
        showToast(data?.error || "تعذر إنشاء الرمز.");
        return;
      }

      const generatedKey = data.license?.licenseKey || "";
      copyToClipboardSafe(generatedKey);
      showToast(`✓ تم إنشاء الرمز ${generatedKey} ونسخه للحافظة`);

      setNewClinicName("");
      setNewDoctorName("");
      setNewPhone("");
      setNewGoogleMapsUrl("");
      setActiveTab("licenses");
      await fetchDashboardData(adminSecret);
    } finally {
      setIsLoading(false);
    }
  };

  // تحديث حالة الترخيص (تفعيل / تمديد / تجميد read_only / مسح عن بُعد wiped)
  const handleUpdateLicenseStatus = async (
    licenseKey: string,
    status: LicenseStatus,
    extendDays = 0
  ) => {
    setIsLoading(true);
    setWipeConfirmKey(null);
    try {
      const res = await fetch("/api/license", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "admin_update_status",
          adminSecret,
          licenseKey,
          status,
          extendDays,
        }),
      });

      const data = await res.json().catch(() => null);
      if (!res.ok || !data?.ok) {
        showToast(data?.error || "تعذر تحديث حالة الترخيص.");
        return;
      }

      const msg =
        status === "wiped"
          ? `🚨 تم إرسال أمر الإيقاف والمسح الفوري للرمز ${licenseKey}`
          : status === "read_only"
          ? `❄️ تم تجميد العيادة (وضع القراءة فقط)`
          : extendDays > 0
          ? `✓ تم تمديد الاشتراك لمدة ${extendDays} يوماً`
          : `✓ تم تفعيل الترخيص بنجاح`;

      showToast(msg);
      await fetchDashboardData(adminSecret);
    } finally {
      setIsLoading(false);
    }
  };

  // تحرير الأجهزة المقيدة (عند تغيير الطبيب لهاتفه أو حاسبته)
  const handleUnbindDevices = async (licenseKey: string) => {
    setIsLoading(true);
    try {
      const res = await fetch("/api/license", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "admin_unbind_devices",
          adminSecret,
          licenseKey,
        }),
      });
      const data = await res.json().catch(() => null);
      if (res.ok && data?.ok) {
        showToast(`✓ تم تصفير الأجهزة المرتبطة بالرمز ${licenseKey}`);
        await fetchDashboardData(adminSecret);
      }
    } finally {
      setIsLoading(false);
    }
  };

  const pendingRequestsCount = useMemo(
    () => paymentRequests.filter((r) => r.status === "pending").length,
    [paymentRequests]
  );

  const filteredLicenses = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    if (!q) return licenses;
    return licenses.filter((l) =>
      [l.clinicName, l.doctorName, l.licenseKey, l.phone]
        .join(" ")
        .toLowerCase()
        .includes(q)
    );
  }, [licenses, searchTerm]);

  // شاشة تسجيل الدخول السرية للمطور
  if (!isAuthenticated) {
    return (
      <div
        dir="rtl"
        className="min-h-screen bg-[#161B19] text-white flex items-center justify-center p-5"
      >
        <form
          onSubmit={handleLogin}
          className="max-w-sm w-full bg-[#1E2623] border border-[#2E3A35] rounded-3xl p-6 space-y-5 shadow-2xl"
        >
          <div className="text-center space-y-1.5">
            <div className="w-12 h-12 rounded-2xl bg-[#236B58] text-white font-extrabold text-xl mx-auto flex items-center justify-center">
              🛡️
            </div>
            <h1 className="text-lg font-extrabold">Logos Master Control</h1>
            <p className="text-xs text-slate-400">
              غرفة التحكم المركزية — إدارة التراخيص والحماية
            </p>
          </div>

          <div className="space-y-1.5">
            <label className="block text-xs font-bold text-slate-300">
              رمز الدخول السري (Master Secret)
            </label>
            <input
              type="password"
              dir="ltr"
              value={adminSecret}
              onChange={(e) => setAdminSecret(e.target.value)}
              placeholder="••••••••••••"
              className="w-full rounded-2xl border border-[#35443E] bg-[#161B19] px-4 py-3 text-center font-mono text-base focus:outline-none focus:border-[#236B58]"
            />
          </div>

          {authError && (
            <div className="rounded-xl bg-rose-500/15 border border-rose-500/40 p-2.5 text-xs text-rose-300 text-center font-bold">
              {authError}
            </div>
          )}

          <button
            type="submit"
            disabled={isLoading}
            className="w-full py-3.5 rounded-2xl bg-[#236B58] hover:bg-[#1B5445] disabled:opacity-60 font-extrabold text-sm transition"
          >
            {isLoading ? "جاري الدخول..." : "فتح غرفة التحكم"}
          </button>
        </form>
      </div>
    );
  }

  return (
    <div dir="rtl" className="min-h-screen bg-[#161B19] text-[#E8EFEA] pb-16">
      {toast && (
        <div className="fixed bottom-5 left-1/2 -translate-x-1/2 z-50 bg-[#236B58] text-white px-5 py-2.5 rounded-2xl shadow-xl text-xs font-extrabold">
          {toast}
        </div>
      )}

      {/* الشريط العلوي المتوافق مع الآيفون */}
      <header className="bg-[#1E2623] border-b border-[#2E3A35] sticky top-0 z-30 px-4 py-3">
        <div className="max-w-3xl mx-auto flex items-center justify-between gap-2">
          <div>
            <h1 className="font-extrabold text-base text-white flex items-center gap-2">
              <span>🛡️ غرفة تحكم Logos</span>
              <span className="text-[10px] bg-[#236B58] px-2 py-0.5 rounded-full">
                iPhone Ready
              </span>
            </h1>
            <p className="text-[11px] text-slate-400">
              العيادات النشطة:{" "}
              {licenses.filter((l) => l.status === "active").length} /{" "}
              {licenses.length}
            </p>
          </div>

          <button
            type="button"
            onClick={() => void fetchDashboardData(adminSecret)}
            disabled={isLoading}
            className="px-3.5 py-2 rounded-xl bg-[#236B58] text-white text-xs font-extrabold active:scale-95 transition"
          >
            {isLoading ? "⏳" : "🔄 تحديث"}
          </button>
        </div>

        {/* التبويبات السريعة */}
        <div className="max-w-3xl mx-auto mt-3 grid grid-cols-4 gap-1.5">
          {(
            [
              {
                id: "requests",
                label: `💳 كي كارد (${pendingRequestsCount})`,
              },
              {
                id: "licenses",
                label: `🔑 العيادات (${licenses.length})`,
              },
              {
                id: "create",
                label: "➕ رمز جديد",
              },
              {
                id: "supabase_sql",
                label: "🗄️ SQL",
              },
            ] as Array<{ id: AdminTab; label: string }>
          ).map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setActiveTab(t.id)}
              className={`py-2 px-2 rounded-xl text-xs font-extrabold transition ${
                activeTab === t.id
                  ? "bg-[#236B58] text-white"
                  : "bg-[#161B19] text-slate-300 border border-[#2E3A35]"
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
      </header>

      <main className="max-w-3xl mx-auto px-4 pt-4 space-y-4">
        {/* ================================================================== */}
        {/* 1. طلبات الدفع عبر كي كارد (Qi Card / SuperQi)                     */}
        {/* ================================================================== */}
        {activeTab === "requests" && (
          <div className="space-y-3">
            {paymentRequests.length === 0 ? (
              <div className="bg-[#1E2623] border border-[#2E3A35] rounded-2xl p-8 text-center text-xs text-slate-400">
                لا توجد طلبات دفع مسجلة حتى الآن.
              </div>
            ) : (
              paymentRequests.map((req) => (
                <div
                  key={req.id}
                  className="bg-[#1E2623] border border-[#2E3A35] rounded-2xl p-4 space-y-3"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="font-extrabold text-sm text-white">
                          {req.clinicName}
                        </span>
                        <span
                          className={`text-[10px] px-2 py-0.5 rounded-full font-bold ${
                            req.status === "approved"
                              ? "bg-emerald-500/20 text-emerald-300"
                              : "bg-amber-500/20 text-amber-300"
                          }`}
                        >
                          {req.status === "approved" ? "مفعّل ✓" : "بانتظار الموافقة"}
                        </span>
                      </div>
                      <p className="text-xs text-slate-300 mt-0.5">
                        {req.doctorName} •{" "}
                        <span dir="ltr" className="font-mono">
                          {req.phone}
                        </span>
                      </p>
                      <p className="text-xs text-emerald-300 font-bold mt-1">
                        {SUBSCRIPTION_PLANS[req.tier]?.codeName} ({req.doctorsCount}{" "}
                        طبيب • {req.billingCycle === "yearly" ? "سنوي" : "شهري"}) —{" "}
                        {req.amountIqd.toLocaleString("en-US")} د.ع
                      </p>
                      {req.receiptNote && (
                        <p className="text-[11px] text-slate-400 mt-1">
                          ملاحظة: {req.receiptNote}
                        </p>
                      )}
                    </div>
                  </div>

                  {req.status === "pending" ? (
                    <button
                      type="button"
                      onClick={() => void handleApprovePaymentRequest(req.id)}
                      className="w-full py-2.5 rounded-xl bg-[#236B58] hover:bg-[#1B5445] text-white font-extrabold text-xs transition"
                    >
                      ✅ تأكيد استلام مبلغ كي كارد وتوليد الرمز فوراً
                    </button>
                  ) : (
                    req.generatedLicenseKey && (
                      <div className="flex flex-wrap items-center justify-between gap-2 bg-[#161B19] p-2.5 rounded-xl border border-[#2E3A35]">
                        <span
                          dir="ltr"
                          className="font-mono font-extrabold text-sm text-emerald-300"
                        >
                          {req.generatedLicenseKey}
                        </span>
                        <a
                          href={buildWhatsAppLink(
                            req.phone,
                            `مرحباً د. ${req.doctorName} 🌿\nتم تفعيل اشتراك (${req.clinicName}) في نظام Logos Clinic بنجاح.\n\n🔑 رمز التفعيل الخاص بكم:\n${req.generatedLicenseKey}\n\nيرجى إدخال الرمز في شاشة البداية لبدء العمل فوراً.`
                          )}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="px-3.5 py-1.5 rounded-lg bg-[#25D366] text-white font-extrabold text-xs"
                        >
                          📲 إرسال الرمز واتساب
                        </a>
                      </div>
                    )
                  )}
                </div>
              ))
            )}
          </div>
        )}

        {/* ================================================================== */}
        {/* 2. إدارة العيادات المفعلة وزر الإيقاف والمسح الفوري Remote Wipe     */}
        {/* ================================================================== */}
        {activeTab === "licenses" && (
          <div className="space-y-3">
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="ابحث باسم العيادة، الطبيب، أو الرمز..."
              className="w-full rounded-2xl border border-[#2E3A35] bg-[#1E2623] px-4 py-2.5 text-xs sm:text-sm focus:outline-none focus:border-[#236B58]"
            />

            {filteredLicenses.map((lic) => {
              const quotas = calculatePlanQuotas(lic.tier, lic.doctorsCount);
              const isWiped = lic.status === "wiped";
              const isFrozen =
                lic.status === "read_only" || lic.status === "expired";

              return (
                <div
                  key={lic.licenseKey}
                  className={`bg-[#1E2623] border rounded-2xl p-4 space-y-3 ${
                    isWiped
                      ? "border-rose-500/60 opacity-80"
                      : isFrozen
                      ? "border-amber-500/50"
                      : "border-[#2E3A35]"
                  }`}
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-extrabold text-sm text-white">
                          {lic.clinicName}
                        </span>
                        <span
                          className={`text-[10px] px-2 py-0.5 rounded-full font-extrabold ${
                            isWiped
                              ? "bg-rose-600 text-white"
                              : isFrozen
                              ? "bg-amber-500/20 text-amber-300"
                              : "bg-emerald-500/20 text-emerald-300"
                          }`}
                        >
                          {lic.status.toUpperCase()}
                        </span>
                      </div>
                      <p className="text-xs text-slate-300 mt-0.5">
                        {lic.doctorName} •{" "}
                        {SPECIALTIES_CONFIG[lic.specialtyId]?.nameAr ||
                          lic.specialtyId}
                      </p>
                      <p className="text-[11px] text-slate-400 mt-1">
                        الباقة: {SUBSCRIPTION_PLANS[lic.tier]?.codeName} (
                        {lic.doctorsCount} طبيب) • ينتهي:{" "}
                        {formatDateSafe(lic.expiresAt)}
                      </p>
                      <p className="text-[11px] text-slate-400">
                        الأجهزة المقيدة: {lic.boundDevices.length} /{" "}
                        {quotas.maxDevices} • الصوت: {lic.voiceMinutesUsed}/
                        {quotas.voiceMinutesLimit} د
                      </p>
                    </div>

                    <button
                      type="button"
                      onClick={() => {
                        copyToClipboardSafe(lic.licenseKey);
                        showToast(`تم نسخ ${lic.licenseKey}`);
                      }}
                      dir="ltr"
                      className="font-mono text-xs font-extrabold bg-[#161B19] border border-[#2E3A35] px-3 py-1.5 rounded-xl text-emerald-300"
                    >
                      {lic.licenseKey} 📋
                    </button>
                  </div>

                  {/* أزرار التحكم السريع من الآيفون */}
                  <div className="flex flex-wrap gap-1.5 pt-2 border-t border-[#2E3A35]">
                    {lic.phone && (
                      <a
                        href={buildWhatsAppLink(
                          lic.phone,
                          `مرحباً د. ${lic.doctorName} 🌿\nرمز تفعيل عيادة (${lic.clinicName}) في Logos Clinic:\n${lic.licenseKey}`
                        )}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="px-3 py-1.5 rounded-xl bg-[#25D366] text-white text-[11px] font-extrabold"
                      >
                        📲 واتساب
                      </a>
                    )}

                    <button
                      type="button"
                      onClick={() =>
                        void handleUpdateLicenseStatus(lic.licenseKey, "active", 30)
                      }
                      className="px-3 py-1.5 rounded-xl bg-emerald-600/20 text-emerald-300 border border-emerald-500/30 text-[11px] font-bold"
                    >
                      +30 يوم
                    </button>

                    <button
                      type="button"
                      onClick={() =>
                        void handleUpdateLicenseStatus(
                          lic.licenseKey,
                          isFrozen ? "active" : "read_only"
                        )
                      }
                      className="px-3 py-1.5 rounded-xl bg-amber-500/20 text-amber-300 border border-amber-500/30 text-[11px] font-bold"
                    >
                      {isFrozen ? "🔓 فك التجميد" : "❄️ تجميد مؤقت"}
                    </button>

                    <button
                      type="button"
                      onClick={() => void handleUnbindDevices(lic.licenseKey)}
                      className="px-3 py-1.5 rounded-xl bg-sky-500/20 text-sky-300 border border-sky-500/30 text-[11px] font-bold"
                    >
                      📱 تصفير الأجهزة
                    </button>

                    {!isWiped && (
                      <>
                        {wipeConfirmKey === lic.licenseKey ? (
                          <button
                            type="button"
                            onClick={() =>
                              void handleUpdateLicenseStatus(lic.licenseKey, "wiped")
                            }
                            className="px-3 py-1.5 rounded-xl bg-rose-600 text-white text-[11px] font-extrabold animate-pulse"
                          >
                            ⚠️ تأكيد المسح النهائي الآن!
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setWipeConfirmKey(lic.licenseKey)}
                            className="px-3 py-1.5 rounded-xl bg-rose-500/15 text-rose-300 border border-rose-500/30 text-[11px] font-bold"
                          >
                            💣 إيقاف ومسح عن بُعد
                          </button>
                        )}
                      </>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {/* ================================================================== */}
        {/* 3. توليد ترخيص مباشر جديد                                          */}
        {/* ================================================================== */}
        {activeTab === "create" && (
          <form
            onSubmit={handleCreateManualLicense}
            className="bg-[#1E2623] border border-[#2E3A35] rounded-2xl p-4 space-y-3.5"
          >
            <h2 className="font-extrabold text-sm text-white">
              ➕ إصدار رمز تفعيل مباشر لعيادة
            </h2>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs text-slate-300 mb-1">
                  اسم العيادة *
                </label>
                <input
                  type="text"
                  required
                  value={newClinicName}
                  onChange={(e) => setNewClinicName(e.target.value)}
                  className="w-full rounded-xl border border-[#35443E] bg-[#161B19] px-3 py-2 text-sm"
                />
              </div>

              <div>
                <label className="block text-xs text-slate-300 mb-1">
                  اسم الطبيب *
                </label>
                <input
                  type="text"
                  required
                  value={newDoctorName}
                  onChange={(e) => setNewDoctorName(e.target.value)}
                  className="w-full rounded-xl border border-[#35443E] bg-[#161B19] px-3 py-2 text-sm"
                />
              </div>

              <div>
                <label className="block text-xs text-slate-300 mb-1">
                  رقم واتساب الطبيب
                </label>
                <input
                  type="tel"
                  dir="ltr"
                  value={newPhone}
                  onChange={(e) => setNewPhone(e.target.value)}
                  placeholder="0770XXXXXXX"
                  className="w-full rounded-xl border border-[#35443E] bg-[#161B19] px-3 py-2 text-sm text-right"
                />
              </div>

              <div>
                <label className="block text-xs text-slate-300 mb-1">
                  الاختصاص الطبي
                </label>
                <select
                  value={newSpecialtyId}
                  onChange={(e) => setNewSpecialtyId(e.target.value)}
                  className="w-full rounded-xl border border-[#35443E] bg-[#161B19] px-3 py-2 text-sm"
                >
                  {Object.values(SPECIALTIES_CONFIG).map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.nameAr}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs text-slate-300 mb-1">الباقة</label>
                <select
                  value={newTier}
                  onChange={(e) =>
                    setNewTier(e.target.value as SubscriptionTier)
                  }
                  className="w-full rounded-xl border border-[#35443E] bg-[#161B19] px-3 py-2 text-sm"
                >
                  <option value="starter">Logos Core (79,000 د.ع)</option>
                  <option value="pro_ai">Logos Intelligence (199,000 د.ع)</option>
                  <option value="polyclinic">Logos Enterprise (مجمعات)</option>
                </select>
              </div>

              <div>
                <label className="block text-xs text-slate-300 mb-1">
                  مدة الاشتراك (أيام)
                </label>
                <select
                  value={newDurationDays}
                  onChange={(e) => setNewDurationDays(Number(e.target.value))}
                  className="w-full rounded-xl border border-[#35443E] bg-[#161B19] px-3 py-2 text-sm"
                >
                  <option value={7}>7 أيام (تجريبي)</option>
                  <option value={30}>30 يوماً (شهري)</option>
                  <option value={365}>365 يوماً (سنوي)</option>
                </select>
              </div>

              {newTier === "polyclinic" && (
                <div>
                  <label className="block text-xs text-slate-300 mb-1">
                    عدد أطباء المجمع
                  </label>
                  <input
                    type="number"
                    min={3}
                    max={30}
                    value={newDoctorsCount}
                    onChange={(e) => setNewDoctorsCount(Number(e.target.value) || 3)}
                    className="w-full rounded-xl border border-[#35443E] bg-[#161B19] px-3 py-2 text-sm"
                  />
                </div>
              )}

              <div className="sm:col-span-2">
                <label className="block text-xs text-slate-300 mb-1">
                  رابط خرائط جوجل للعيادة (اختياري)
                </label>
                <input
                  type="url"
                  dir="ltr"
                  value={newGoogleMapsUrl}
                  onChange={(e) => setNewGoogleMapsUrl(e.target.value)}
                  placeholder="https://g.page/r/..."
                  className="w-full rounded-xl border border-[#35443E] bg-[#161B19] px-3 py-2 text-sm"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={isLoading}
              className="w-full py-3 rounded-2xl bg-[#236B58] hover:bg-[#1B5445] font-extrabold text-sm text-white transition"
            >
              توليد الرمز ونسخه للحافظة
            </button>
          </form>
        )}

        {/* ================================================================== */}
        {/* 4. كود إنشاء جداول Supabase Free Tier                             */}
        {/* ================================================================== */}
        {activeTab === "supabase_sql" && (
          <div className="bg-[#1E2623] border border-[#2E3A35] rounded-2xl p-4 space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="font-extrabold text-sm text-white">
                🗄️ جداول قاعدة البيانات السحابية (Supabase)
              </h2>
              <button
                type="button"
                onClick={() => {
                  copyToClipboardSafe(SUPABASE_SETUP_SQL);
                  showToast("✓ تم نسخ كود SQL للحافظة");
                }}
                className="px-3 py-1.5 rounded-xl bg-[#236B58] text-white text-xs font-extrabold"
              >
                📋 نسخ SQL
              </button>
            </div>
            <pre
              dir="ltr"
              className="bg-[#161B19] border border-[#2E3A35] rounded-xl p-3 text-[11px] font-mono text-emerald-200 overflow-x-auto leading-relaxed"
            >
              {SUPABASE_SETUP_SQL}
            </pre>
          </div>
        )}
      </main>
    </div>
  );
}
