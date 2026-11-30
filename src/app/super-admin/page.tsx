'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  LicenseTier,
  ManagedLicenseRecord,
  SuperAdminAuditLog,
  calculatePlanQuotas,
} from '@/types/logos';
import { buildWhatsAppLink } from '@/lib/clinical-calculators';

const OWNER_SESSION_KEY = 'logos_super_admin_owner_key_v1';

export default function SuperAdminDashboardPage() {
  // مصادقة المالك
  const [ownerKey, setOwnerKey] = useState('');
  const [ownerKeyInput, setOwnerKeyInput] = useState('');
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [darkMode, setDarkMode] = useState(false);

  // البيانات الرئيسية
  const [licenses, setLicenses] = useState<ManagedLicenseRecord[]>([]);
  const [auditLogs, setAuditLogs] = useState<SuperAdminAuditLog[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  // الفلاتر والتبويب الفرعي
  const [activeSection, setActiveSection] = useState<'clinics' | 'audit'>('clinics');
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | ManagedLicenseRecord['status']>('all');
  const [tierFilter, setTierFilter] = useState<'all' | LicenseTier>('all');

  // نافذة توليد مفتاح ترخيص جديد
  const [showIssueModal, setShowIssueModal] = useState(false);
  const [newClinicName, setNewClinicName] = useState('');
  const [newDoctorName, setNewDoctorName] = useState('');
  const [newDoctorPhone, setNewDoctorPhone] = useState('');
  const [newGovernorate, setNewGovernorate] = useState('بغداد');
  const [newTier, setNewTier] = useState<LicenseTier>('pro');
  const [newDurationDays, setNewDurationDays] = useState<number>(365);
  const [newMaxDevices, setNewMaxDevices] = useState<number>(3);
  const [newNotes, setNewNotes] = useState('');
  const [newlyIssuedLicense, setNewlyIssuedLicense] = useState<ManagedLicenseRecord | null>(null);

  // نافذة تأكيد المسح عن بُعد (Remote Wipe)
  const [wipeTarget, setWipeTarget] = useState<ManagedLicenseRecord | null>(null);
  const [wipeReasonInput, setWipeReasonInput] = useState('');
  const [wipeConfirmText, setWipeConfirmText] = useState('');

  // تحميل البيانات من الخادم
  const fetchDashboardData = useCallback(async (keyToUse: string) => {
    setIsLoading(true);
    try {
      const res = await fetch('/api/super-admin', {
        headers: { 'x-owner-key': keyToUse },
      });
      if (!res.ok) {
        setIsAuthenticated(false);
        localStorage.removeItem(OWNER_SESSION_KEY);
        setAuthError('مفتاح المالك غير صالح أو انتهت الجلسة.');
        return;
      }
      const data = await res.json();
      setLicenses(data.licenses || []);
      setAuditLogs(data.auditLogs || []);
      setIsAuthenticated(true);
      setAuthError(null);
    } catch {
      setAuthError('تعذر الاتصال بالخادم.');
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    const saved = localStorage.getItem(OWNER_SESSION_KEY);
    if (saved) {
      setOwnerKey(saved);
      fetchDashboardData(saved);
    }
  }, [fetchDashboardData]);

  const handleOwnerLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = ownerKeyInput.trim();
    if (!trimmed) return;

    const res = await fetch('/api/super-admin', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-owner-key': trimmed,
      },
      body: JSON.stringify({ action: 'verify-login' }),
    });

    if (res.ok) {
      localStorage.setItem(OWNER_SESSION_KEY, trimmed);
      setOwnerKey(trimmed);
      await fetchDashboardData(trimmed);
    } else {
      setAuthError('مفتاح المالك الرئيسي غير صحيح.');
    }
  };

  // إصدار مفتاح ترخيص جديد
  const handleIssueLicense = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newClinicName.trim() || !newDoctorName.trim()) return;

    const res = await fetch('/api/super-admin', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-owner-key': ownerKey,
      },
      body: JSON.stringify({
        action: 'issue',
        clinicName: newClinicName,
        doctorName: newDoctorName,
        doctorPhone: newDoctorPhone,
        governorate: newGovernorate,
        tier: newTier,
        durationDays: newDurationDays,
        maxDevices: newMaxDevices,
        notes: newNotes,
      }),
    });

    const data = await res.json();
    if (data.ok && data.license) {
      setNewlyIssuedLicense(data.license);
      setNewClinicName('');
      setNewDoctorName('');
      setNewDoctorPhone('');
      setNewNotes('');
      await fetchDashboardData(ownerKey);
      setToast(`تم توليد مفتاح الترخيص ${data.license.licenseKey} بنجاح.`);
    }
  };

  // تنفيذ أوامر الإدارة (إيقاف، تفعيل، تمديد، تصفير الحصة، فك الأجهزة، مسح عن بُعد)
  const executeAdminCommand = async (params: {
    licenseKey: string;
    command:
      | 'suspend'
      | 'activate'
      | 'extend'
      | 'reset-quota'
      | 'remote-wipe'
      | 'unbind-devices'
      | 'change-tier';
    extraDays?: number;
    newTier?: LicenseTier;
    wipeReason?: string;
  }) => {
    const res = await fetch('/api/super-admin', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-owner-key': ownerKey,
      },
      body: JSON.stringify({
        action: 'command',
        ...params,
      }),
    });

    const data = await res.json();
    if (data.ok) {
      await fetchDashboardData(ownerKey);
      setToast(`تم تنفيذ الأمر بنجاح على الترخيص ${params.licenseKey}`);
    }
  };

  // المؤشرات الإجمالية للمنصة
  const stats = useMemo(() => {
    const total = licenses.length;
    const active = licenses.filter((l) => l.status === 'active').length;
    const suspendedOrWiped = licenses.filter(
      (l) => l.status === 'suspended' || l.status === 'wiped'
    ).length;
    const totalAiUsed = licenses.reduce((acc, l) => acc + l.usage.aiScribesUsed, 0);
    const totalWaUsed = licenses.reduce((acc, l) => acc + l.usage.whatsappMessagesUsed, 0);
    return { total, active, suspendedOrWiped, totalAiUsed, totalWaUsed };
  }, [licenses]);

  const filteredLicenses = useMemo(() => {
    return licenses.filter((l) => {
      if (statusFilter !== 'all' && l.status !== statusFilter) return false;
      if (tierFilter !== 'all' && l.tier !== tierFilter) return false;
      const q = searchQuery.trim().toLowerCase();
      if (!q) return true;
      return (
        l.clinicName.toLowerCase().includes(q) ||
        l.doctorName.toLowerCase().includes(q) ||
        l.licenseKey.toLowerCase().includes(q) ||
        l.doctorPhone.includes(q)
      );
    });
  }, [licenses, statusFilter, tierFilter, searchQuery]);

  const buildActivationWhatsAppMessage = (lic: ManagedLicenseRecord) => {
    return (
      `السلام عليكم *${lic.doctorName}*،\n` +
      `تم تفعيل اشتراككم في نظام *Logos Clinic لإدارة العيادات الذكية* لـ (${lic.clinicName}).\n\n` +
      `🔑 *مفتاح التفعيل الخاص بكم:*\n` +
      `*${lic.licenseKey}*\n\n` +
      `• الباقة: *${lic.quotas.planName}*\n` +
      `• حصة المدوّن الذكي الشهرية: *${lic.quotas.monthlyAiScribes} وصفة صوتية*\n` +
      `• حصة رسائل واتساب المؤتمتة: *${lic.quotas.monthlyWhatsAppMessages} رسالة*\n` +
      `• صالح لغاية: *${new Date(lic.expiresAt).toLocaleDateString('ar-IQ')}*\n\n` +
      `نتمنى لكم عملاً ميسّراً وعيادة رقمية متكاملة.`
    );
  };

  // شاشة دخول المالك (Super-Admin Gate)
  if (!isAuthenticated) {
    return (
      <div dir="rtl" className={darkMode ? 'dark' : ''}>
        <div className="flex min-h-screen items-center justify-center bg-[#F4F7F5] p-4 dark:bg-[#161B19]">
          <form
            onSubmit={handleOwnerLogin}
            className="w-full max-w-md rounded-3xl border border-slate-200/80 bg-white p-8 shadow-lg dark:border-slate-800 dark:bg-[#1E2422]"
          >
            <div className="mb-6 flex items-center gap-3">
              <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[#236B58] text-lg font-black text-white shadow-sm">
                L
              </div>
              <div>
                <h1 className="text-lg font-extrabold text-slate-900 dark:text-white">
                  لوحة تحكم المالك (Super-Admin)
                </h1>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  إدارة تراخيص Logos Clinic والحصص والأمان المركزي
                </p>
              </div>
            </div>

            {authError && (
              <div className="mb-4 rounded-xl border border-rose-500/30 bg-rose-500/10 p-3 text-xs font-semibold text-rose-700 dark:text-rose-300">
                {authError}
              </div>
            )}

            <label className="mb-1.5 block text-xs font-bold text-slate-700 dark:text-slate-300">
              مفتاح المالك الرئيسي (Master Owner Key)
            </label>
            <input
              type="password"
              dir="ltr"
              required
              value={ownerKeyInput}
              onChange={(e) => setOwnerKeyInput(e.target.value)}
              placeholder="LOGOS-OWNER-2026"
              className="mb-4 w-full rounded-xl border border-slate-200 bg-[#F4F7F5] px-4 py-3 text-left text-sm font-semibold outline-none focus:border-[#236B58] dark:border-slate-700 dark:bg-[#161B19] dark:text-white"
            />

            <button
              type="submit"
              className="w-full rounded-xl bg-[#236B58] py-3 text-sm font-bold text-white shadow-sm transition hover:bg-[#1b5445]"
            >
              دخول إلى مركز القيادة
            </button>
          </form>
        </div>
      </div>
    );
  }

  return (
    <div dir="rtl" className={darkMode ? 'dark' : ''}>
      <div className="min-h-screen bg-[#F4F7F5] text-slate-900 transition-colors dark:bg-[#161B19] dark:text-slate-100">
        {/* الشريط العلوي */}
        <header className="sticky top-0 z-30 border-b border-slate-200/80 bg-white/95 backdrop-blur-md dark:border-slate-800 dark:bg-[#161B19]/95">
          <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-3.5">
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#236B58] font-black text-white shadow-sm">
                L
              </div>
              <div>
                <h1 className="text-base font-extrabold text-slate-900 dark:text-white">
                  مركز إدارة تراخيص Logos Clinic
                </h1>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  لوحة المالك • توليد المفاتيح، مراقبة الحصص، والتحكم الأمني عن بُعد
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  setNewlyIssuedLicense(null);
                  setShowIssueModal(true);
                }}
                className="rounded-xl bg-[#236B58] px-4 py-2 text-xs font-bold text-white shadow-sm transition hover:bg-[#1b5445]"
              >
                + توليد مفتاح ترخيص جديد
              </button>

              <button
                type="button"
                onClick={() => fetchDashboardData(ownerKey)}
                disabled={isLoading}
                className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold hover:bg-slate-50 dark:border-slate-700 dark:bg-[#1E2422]"
              >
                {isLoading ? 'جاري التحديث...' : '🔄 تحديث'}
              </button>

              <button
                type="button"
                onClick={() => setDarkMode((v) => !v)}
                className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold dark:border-slate-700 dark:bg-[#1E2422]"
              >
                {darkMode ? '☀️' : '🌙'}
              </button>

              <button
                type="button"
                onClick={() => {
                  localStorage.removeItem(OWNER_SESSION_KEY);
                  setIsAuthenticated(false);
                }}
                className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-xs font-semibold text-rose-700 dark:text-rose-300"
              >
                خروج
              </button>
            </div>
          </div>
        </header>

        <main className="mx-auto max-w-7xl space-y-6 px-4 py-6">
          {toast && (
            <div className="flex items-center justify-between rounded-xl border border-[#236B58]/30 bg-[#236B58]/10 px-4 py-2.5 text-xs font-bold text-[#236B58] dark:text-emerald-300">
              <span>{toast}</span>
              <button type="button" onClick={() => setToast(null)}>✕</button>
            </div>
          )}

          {/* بطاقات المؤشرات التنفيذية */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-[#1E2422]">
              <p className="text-xs text-slate-500 dark:text-slate-400">إجمالي العيادات المُرخصة</p>
              <p className="mt-1 text-2xl font-black text-slate-900 dark:text-white">{stats.total}</p>
              <p className="mt-1 text-xs font-semibold text-[#236B58] dark:text-emerald-400">
                {stats.active} نشطة حالياً
              </p>
            </div>

            <div className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-[#1E2422]">
              <p className="text-xs text-slate-500 dark:text-slate-400">استهلاك المدوّن الذكي (AI Scribe)</p>
              <p className="mt-1 text-2xl font-black text-[#236B58] dark:text-emerald-400">
                {stats.totalAiUsed.toLocaleString()}
              </p>
              <p className="mt-1 text-xs text-slate-500">وصفة صوتية / نصية هذا الشهر</p>
            </div>

            <div className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-[#1E2422]">
              <p className="text-xs text-slate-500 dark:text-slate-400">رسائل واتساب المؤتمتة</p>
              <p className="mt-1 text-2xl font-black text-sky-600 dark:text-sky-400">
                {stats.totalWaUsed.toLocaleString()}
              </p>
              <p className="mt-1 text-xs text-slate-500">حجز، تذكير، ومتابعة علاجية</p>
            </div>

            <div className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-[#1E2422]">
              <p className="text-xs text-slate-500 dark:text-slate-400">حالات الإيقاف / المسح عن بُعد</p>
              <p className="mt-1 text-2xl font-black text-rose-600 dark:text-rose-400">
                {stats.suspendedOrWiped}
              </p>
              <p className="mt-1 text-xs text-slate-500">حماية ضد الاستخدام غير المصرح</p>
            </div>
          </div>

          {/* شريط التبويب والبحث */}
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200/80 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-[#1E2422]">
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setActiveSection('clinics')}
                className={`rounded-xl px-4 py-2 text-xs font-bold transition ${
                  activeSection === 'clinics'
                    ? 'bg-[#236B58] text-white'
                    : 'bg-[#F4F7F5] text-slate-600 dark:bg-[#161B19] dark:text-slate-300'
                }`}
              >
                🏥 إدارة العيادات والتراخيص ({licenses.length})
              </button>
              <button
                type="button"
                onClick={() => setActiveSection('audit')}
                className={`rounded-xl px-4 py-2 text-xs font-bold transition ${
                  activeSection === 'audit'
                    ? 'bg-[#236B58] text-white'
                    : 'bg-[#F4F7F5] text-slate-600 dark:bg-[#161B19] dark:text-slate-300'
                }`}
              >
                🛡️ سجل العمليات الأمنية ({auditLogs.length})
              </button>
            </div>

            {activeSection === 'clinics' && (
              <div className="flex flex-wrap items-center gap-2">
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="بحث باسم العيادة، الطبيب، أو المفتاح..."
                  className="w-60 rounded-xl border border-slate-200 bg-[#F4F7F5] px-3 py-2 text-xs outline-none focus:border-[#236B58] dark:border-slate-700 dark:bg-[#161B19]"
                />
                <select
                  value={tierFilter}
                  onChange={(e) => setTierFilter(e.target.value as typeof tierFilter)}
                  className="rounded-xl border border-slate-200 bg-[#F4F7F5] px-3 py-2 text-xs font-semibold dark:border-slate-700 dark:bg-[#161B19]"
                >
                  <option value="all">كل الباقات</option>
                  <option value="starter">Starter</option>
                  <option value="pro">Pro</option>
                  <option value="enterprise">Enterprise</option>
                </select>
                <select
                  value={statusFilter}
                  onChange={(e) => setStatusFilter(e.target.value as typeof statusFilter)}
                  className="rounded-xl border border-slate-200 bg-[#F4F7F5] px-3 py-2 text-xs font-semibold dark:border-slate-700 dark:bg-[#161B19]"
                >
                  <option value="all">كل الحالات</option>
                  <option value="active">نشط</option>
                  <option value="suspended">موقوف مؤقتاً</option>
                  <option value="expired">منتهي الصلاحية</option>
                  <option value="wiped">ممسوح عن بُعد</option>
                </select>
              </div>
            )}
          </div>

          {/* قسم بطاقات العيادات ومراقبة الحصص */}
          {activeSection === 'clinics' && (
            <div className="space-y-4">
              {filteredLicenses.map((lic) => {
                const aiPct = Math.min(
                  100,
                  Math.round((lic.usage.aiScribesUsed / Math.max(1, lic.quotas.monthlyAiScribes)) * 100)
                );
                const waPct = Math.min(
                  100,
                  Math.round(
                    (lic.usage.whatsappMessagesUsed / Math.max(1, lic.quotas.monthlyWhatsAppMessages)) *
                      100
                  )
                );

                return (
                  <div
                    key={lic.id}
                    className={`rounded-2xl border bg-white p-5 shadow-sm transition dark:bg-[#1E2422] ${
                      lic.status === 'wiped'
                        ? 'border-rose-500/50 opacity-85'
                        : lic.status === 'suspended'
                        ? 'border-amber-500/40'
                        : 'border-slate-200/80 dark:border-slate-800'
                    }`}
                  >
                    <div className="flex flex-wrap items-start justify-between gap-4">
                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          <h3 className="text-base font-extrabold text-slate-900 dark:text-white">
                            {lic.clinicName}
                          </h3>
                          <span className="rounded-lg bg-[#236B58]/15 px-2.5 py-0.5 text-xs font-bold text-[#236B58] dark:text-emerald-300">
                            {lic.quotas.planName}
                          </span>
                          <span
                            className={`rounded-full px-2.5 py-0.5 text-xs font-bold ${
                              lic.status === 'active'
                                ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                                : lic.status === 'suspended'
                                ? 'bg-amber-500/15 text-amber-700 dark:text-amber-300'
                                : 'bg-rose-500/15 text-rose-700 dark:text-rose-300'
                            }`}
                          >
                            {lic.status === 'active'
                              ? '● نشط'
                              : lic.status === 'suspended'
                              ? '⏸ موقوف مؤقتاً'
                              : lic.status === 'wiped'
                              ? '🚨 ممسوح عن بُعد (Remote Wipe)'
                              : '⌛ منتهي'}
                          </span>
                        </div>

                        <p className="mt-1 text-xs text-slate-600 dark:text-slate-300">
                          الطبيب: <strong>{lic.doctorName}</strong> • {lic.governorate || 'العراق'} •
                          ينتهي في: <strong>{new Date(lic.expiresAt).toLocaleDateString('ar-IQ')}</strong>
                        </p>

                        <div className="mt-2 flex flex-wrap items-center gap-2">
                          <code
                            dir="ltr"
                            className="rounded-lg border border-slate-200 bg-[#F4F7F5] px-3 py-1 text-xs font-extrabold tracking-wider text-slate-800 dark:border-slate-700 dark:bg-[#161B19] dark:text-emerald-300"
                          >
                            {lic.licenseKey}
                          </code>
                          <button
                            type="button"
                            onClick={() => {
                              navigator.clipboard.writeText(lic.licenseKey);
                              setToast(`تم نسخ المفتاح ${lic.licenseKey}`);
                            }}
                            className="rounded-lg bg-slate-100 px-2.5 py-1 text-[11px] font-bold text-slate-700 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300"
                          >
                            نسخ المفتاح
                          </button>
                          {lic.doctorPhone && (
                            <a
                              href={buildWhatsAppLink(
                                lic.doctorPhone,
                                buildActivationWhatsAppMessage(lic)
                              )}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="rounded-lg bg-[#236B58]/10 px-2.5 py-1 text-[11px] font-bold text-[#236B58] hover:bg-[#236B58]/20 dark:text-emerald-300"
                            >
                              إرسال بيانات التفعيل واتساب ↗
                            </a>
                          )}
                        </div>
                      </div>

                      {/* أزرار التحكم الإدارية والأمنية */}
                      <div className="flex flex-wrap items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() =>
                            executeAdminCommand({
                              licenseKey: lic.licenseKey,
                              command: 'extend',
                              extraDays: 30,
                            })
                          }
                          className="rounded-xl border border-slate-200 bg-[#F4F7F5] px-3 py-1.5 text-xs font-bold hover:bg-slate-200/70 dark:border-slate-700 dark:bg-[#161B19]"
                        >
                          +30 يوم
                        </button>

                        <button
                          type="button"
                          onClick={() =>
                            executeAdminCommand({
                              licenseKey: lic.licenseKey,
                              command: 'reset-quota',
                            })
                          }
                          className="rounded-xl border border-slate-200 bg-[#F4F7F5] px-3 py-1.5 text-xs font-bold hover:bg-slate-200/70 dark:border-slate-700 dark:bg-[#161B19]"
                        >
                          تصفير الحصة
                        </button>

                        <button
                          type="button"
                          onClick={() =>
                            executeAdminCommand({
                              licenseKey: lic.licenseKey,
                              command: 'unbind-devices',
                            })
                          }
                          className="rounded-xl border border-slate-200 bg-[#F4F7F5] px-3 py-1.5 text-xs font-bold hover:bg-slate-200/70 dark:border-slate-700 dark:bg-[#161B19]"
                        >
                          فك الأجهزة ({lic.boundDeviceIds.length}/{lic.maxDevices})
                        </button>

                        {lic.status === 'active' ? (
                          <button
                            type="button"
                            onClick={() =>
                              executeAdminCommand({
                                licenseKey: lic.licenseKey,
                                command: 'suspend',
                              })
                            }
                            className="rounded-xl border border-amber-500/40 bg-amber-500/15 px-3 py-1.5 text-xs font-bold text-amber-800 dark:text-amber-300"
                          >
                            إيقاف مؤقت
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() =>
                              executeAdminCommand({
                                licenseKey: lic.licenseKey,
                                command: 'activate',
                              })
                            }
                            className="rounded-xl bg-[#236B58] px-3 py-1.5 text-xs font-bold text-white"
                          >
                            تفعيل الاشتراك
                          </button>
                        )}

                        <button
                          type="button"
                          onClick={() => {
                            setWipeTarget(lic);
                            setWipeReasonInput('');
                            setWipeConfirmText('');
                          }}
                          className="rounded-xl border border-rose-500/40 bg-rose-500/15 px-3 py-1.5 text-xs font-bold text-rose-700 hover:bg-rose-500/25 dark:text-rose-300"
                        >
                          🧨 مسح عن بُعد
                        </button>
                      </div>
                    </div>

                    {/* أشرطة مراقبة استهلاك الحصص الشهرية */}
                    <div className="mt-4 grid grid-cols-1 gap-4 border-t border-slate-100 pt-4 sm:grid-cols-3 dark:border-slate-800">
                      <div>
                        <div className="mb-1 flex justify-between text-xs">
                          <span className="text-slate-500">حصة المدوّن الذكي (AI Scribe)</span>
                          <span className="font-bold">
                            {lic.usage.aiScribesUsed} / {lic.quotas.monthlyAiScribes} ({aiPct}%)
                          </span>
                        </div>
                        <div className="h-2 overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                          <div
                            className={`h-full rounded-full ${
                              aiPct > 90 ? 'bg-rose-500' : 'bg-[#236B58]'
                            }`}
                            style={{ width: `${aiPct}%` }}
                          />
                        </div>
                      </div>

                      <div>
                        <div className="mb-1 flex justify-between text-xs">
                          <span className="text-slate-500">رسائل واتساب المؤتمتة</span>
                          <span className="font-bold">
                            {lic.usage.whatsappMessagesUsed} / {lic.quotas.monthlyWhatsAppMessages} ({waPct}%)
                          </span>
                        </div>
                        <div className="h-2 overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                          <div
                            className={`h-full rounded-full ${
                              waPct > 90 ? 'bg-amber-500' : 'bg-sky-600'
                            }`}
                            style={{ width: `${waPct}%` }}
                          />
                        </div>
                      </div>

                      <div className="flex items-center justify-between rounded-xl bg-[#F4F7F5] px-3 py-2 text-xs dark:bg-[#161B19]">
                        <span className="text-slate-500">آخر اتصال بالخادم:</span>
                        <span className="font-semibold">
                          {lic.lastHeartbeatAt
                            ? new Date(lic.lastHeartbeatAt).toLocaleString('ar-IQ')
                            : 'بانتظار أول تفعيل'}
                        </span>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {/* قسم سجل العمليات الأمنية */}
          {activeSection === 'audit' && (
            <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-[#1E2422]">
              <h3 className="mb-3 text-sm font-bold">سجل تدقيق التراخيص والأوامر الأمنية</h3>
              {auditLogs.length === 0 ? (
                <p className="py-6 text-center text-xs text-slate-500">لا توجد عمليات مسجلة بعد.</p>
              ) : (
                <div className="space-y-2">
                  {auditLogs.map((log) => (
                    <div
                      key={log.id}
                      className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-[#F4F7F5] px-3.5 py-2.5 text-xs dark:bg-[#161B19]"
                    >
                      <div>
                        <span className="ml-2 font-extrabold text-[#236B58] dark:text-emerald-400">
                          [{log.action}]
                        </span>
                        <span className="font-bold">{log.clinicName}</span>
                        <span className="mx-2 text-slate-400">({log.licenseKey})</span>
                        <span className="text-slate-600 dark:text-slate-300">— {log.details}</span>
                      </div>
                      <span className="text-[11px] text-slate-400">
                        {new Date(log.timestamp).toLocaleString('ar-IQ')}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </main>

        {/* نافذة توليد مفتاح ترخيص جديد */}
        {showIssueModal && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-xs">
            <div className="w-full max-w-lg rounded-2xl border border-slate-200 bg-white p-6 shadow-xl dark:border-slate-700 dark:bg-[#1E2422]">
              <div className="mb-4 flex items-center justify-between">
                <h3 className="text-base font-bold">توليد مفتاح ترخيص جديد لعيادة</h3>
                <button
                  type="button"
                  onClick={() => setShowIssueModal(false)}
                  className="text-slate-400 hover:text-slate-600"
                >
                  ✕
                </button>
              </div>

              {newlyIssuedLicense ? (
                <div className="space-y-4">
                  <div className="rounded-2xl border border-[#236B58]/40 bg-[#236B58]/10 p-4 text-center">
                    <p className="text-xs font-semibold text-[#236B58] dark:text-emerald-300">
                      تم إصدار المفتاح بنجاح لـ {newlyIssuedLicense.clinicName}
                    </p>
                    <p
                      dir="ltr"
                      className="mt-2 text-xl font-black tracking-widest text-slate-900 dark:text-white"
                    >
                      {newlyIssuedLicense.licenseKey}
                    </p>
                  </div>

                  <div className="flex flex-wrap justify-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        navigator.clipboard.writeText(newlyIssuedLicense.licenseKey);
                        setToast('تم نسخ المفتاح إلى الحافظة.');
                      }}
                      className="rounded-xl border border-slate-300 px-4 py-2 text-xs font-bold dark:border-slate-600"
                    >
                      📋 نسخ المفتاح
                    </button>

                    {newlyIssuedLicense.doctorPhone && (
                      <a
                        href={buildWhatsAppLink(
                          newlyIssuedLicense.doctorPhone,
                          buildActivationWhatsAppMessage(newlyIssuedLicense)
                        )}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="rounded-xl bg-[#236B58] px-4 py-2 text-xs font-bold text-white"
                      >
                        💬 إرسال رسالة التفعيل للطبيب عبر واتساب ↗
                      </a>
                    )}
                  </div>
                </div>
              ) : (
                <form onSubmit={handleIssueLicense} className="space-y-3">
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <div>
                      <label className="mb-1 block text-xs font-semibold">اسم العيادة / المركز *</label>
                      <input
                        type="text"
                        required
                        value={newClinicName}
                        onChange={(e) => setNewClinicName(e.target.value)}
                        placeholder="عيادة الأمل التخصصية"
                        className="w-full rounded-xl border border-slate-200 bg-[#F4F7F5] px-3 py-2 text-sm dark:border-slate-700 dark:bg-[#161B19]"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-semibold">اسم الطبيب *</label>
                      <input
                        type="text"
                        required
                        value={newDoctorName}
                        onChange={(e) => setNewDoctorName(e.target.value)}
                        placeholder="د. أحمد السعدي"
                        className="w-full rounded-xl border border-slate-200 bg-[#F4F7F5] px-3 py-2 text-sm dark:border-slate-700 dark:bg-[#161B19]"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <div>
                      <label className="mb-1 block text-xs font-semibold">رقم واتساب الطبيب</label>
                      <input
                        type="tel"
                        dir="ltr"
                        value={newDoctorPhone}
                        onChange={(e) => setNewDoctorPhone(e.target.value)}
                        placeholder="0770 000 0000"
                        className="w-full rounded-xl border border-slate-200 bg-[#F4F7F5] px-3 py-2 text-left text-sm dark:border-slate-700 dark:bg-[#161B19]"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-semibold">المحافظة</label>
                      <input
                        type="text"
                        value={newGovernorate}
                        onChange={(e) => setNewGovernorate(e.target.value)}
                        className="w-full rounded-xl border border-slate-200 bg-[#F4F7F5] px-3 py-2 text-sm dark:border-slate-700 dark:bg-[#161B19]"
                      />
                    </div>
                  </div>

                  {/* اختيار الباقة مع عرض الحصص */}
                  <div>
                    <label className="mb-1 block text-xs font-semibold">الباقة وحصص التشغيل</label>
                    <div className="grid grid-cols-3 gap-2">
                      {(['starter', 'pro', 'enterprise'] as LicenseTier[]).map((tier) => {
                        const q = calculatePlanQuotas(tier);
                        return (
                          <button
                            key={tier}
                            type="button"
                            onClick={() => {
                              setNewTier(tier);
                              setNewMaxDevices(tier === 'enterprise' ? 10 : tier === 'pro' ? 3 : 2);
                            }}
                            className={`rounded-xl border p-2.5 text-right transition ${
                              newTier === tier
                                ? 'border-[#236B58] bg-[#236B58]/10'
                                : 'border-slate-200 bg-[#F4F7F5] dark:border-slate-700 dark:bg-[#161B19]'
                            }`}
                          >
                            <p className="text-xs font-extrabold">{q.planName}</p>
                            <p className="mt-1 text-[11px] text-slate-500">
                              {q.monthlyAiScribes} AI • {q.monthlyWhatsAppMessages} WA
                            </p>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="mb-1 block text-xs font-semibold">مدة الاشتراك (بالأيام)</label>
                      <select
                        value={newDurationDays}
                        onChange={(e) => setNewDurationDays(Number(e.target.value))}
                        className="w-full rounded-xl border border-slate-200 bg-[#F4F7F5] px-3 py-2 text-sm dark:border-slate-700 dark:bg-[#161B19]"
                      >
                        <option value={14}>14 يوم (تجريبي)</option>
                        <option value={30}>30 يوم (شهري)</option>
                        <option value={180}>180 يوم (6 أشهر)</option>
                        <option value={365}>365 يوم (سنوي)</option>
                      </select>
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-semibold">الحد الأقصى للأجهزة</label>
                      <input
                        type="number"
                        min={1}
                        max={25}
                        value={newMaxDevices}
                        onChange={(e) => setNewMaxDevices(Number(e.target.value) || 2)}
                        className="w-full rounded-xl border border-slate-200 bg-[#F4F7F5] px-3 py-2 text-sm dark:border-slate-700 dark:bg-[#161B19]"
                      />
                    </div>
                  </div>

                  <div className="mt-4 flex justify-end gap-2 pt-2">
                    <button
                      type="button"
                      onClick={() => setShowIssueModal(false)}
                      className="rounded-xl px-4 py-2 text-xs font-semibold text-slate-500"
                    >
                      إلغاء
                    </button>
                    <button
                      type="submit"
                      className="rounded-xl bg-[#236B58] px-5 py-2.5 text-xs font-bold text-white shadow-sm hover:bg-[#1b5445]"
                    >
                      توليد المفتاح الآن
                    </button>
                  </div>
                </form>
              )}
            </div>
          </div>
        )}

        {/* نافذة تأكيد أمر المسح عن بُعد (Remote Wipe) */}
        {wipeTarget && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs">
            <div className="w-full max-w-md rounded-2xl border border-rose-500/40 bg-white p-6 shadow-2xl dark:border-rose-500/40 dark:bg-[#1E2422]">
              <h3 className="text-base font-extrabold text-rose-600 dark:text-rose-400">
                🚨 تأكيد أمر الإيقاف والمسح عن بُعد (Remote Wipe)
              </h3>
              <p className="mt-2 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                سيؤدي هذا الإجراء إلى إبطال الترخيص <strong>{wipeTarget.licenseKey}</strong> الخاص بـ{' '}
                <strong>{wipeTarget.clinicName}</strong> ومسح الجلسة وبيانات التخزين المحلي فوراً عند اتصال
                العيادة بالإنترنت.
              </p>

              <div className="mt-3 space-y-3">
                <div>
                  <label className="mb-1 block text-xs font-semibold">سبب المسح الأمني</label>
                  <input
                    type="text"
                    value={wipeReasonInput}
                    onChange={(e) => setWipeReasonInput(e.target.value)}
                    placeholder="مثال: تسريب المفتاح أو انتهاء العقد دون سداد"
                    className="w-full rounded-xl border border-slate-200 bg-[#F4F7F5] px-3 py-2 text-xs dark:border-slate-700 dark:bg-[#161B19]"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold">
                    اكتب كلمة <span className="font-black text-rose-600">WIPE</span> للتأكيد:
                  </label>
                  <input
                    type="text"
                    dir="ltr"
                    value={wipeConfirmText}
                    onChange={(e) => setWipeConfirmText(e.target.value)}
                    placeholder="WIPE"
                    className="w-full rounded-xl border border-rose-300 bg-[#F4F7F5] px-3 py-2 text-left text-xs font-bold uppercase dark:border-rose-800 dark:bg-[#161B19]"
                  />
                </div>
              </div>

              <div className="mt-5 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setWipeTarget(null)}
                  className="rounded-xl px-4 py-2 text-xs font-semibold text-slate-500"
                >
                  تراجع
                </button>
                <button
                  type="button"
                  disabled={wipeConfirmText.trim().toUpperCase() !== 'WIPE'}
                  onClick={async () => {
                    await executeAdminCommand({
                      licenseKey: wipeTarget.licenseKey,
                      command: 'remote-wipe',
                      wipeReason: wipeReasonInput,
                    });
                    setWipeTarget(null);
                  }}
                  className="rounded-xl bg-rose-600 px-4 py-2 text-xs font-bold text-white disabled:opacity-40"
                >
                  تنفيذ المسح عن بُعد نهائياً
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
