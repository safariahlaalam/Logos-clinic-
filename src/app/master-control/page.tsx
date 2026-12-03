'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import {
  ArrowRight,
  Ban,
  Building2,
  CalendarPlus,
  Check,
  CheckCircle2,
  Copy,
  KeyRound,
  Lock,
  MessageCircle,
  Plus,
  RefreshCw,
  Search,
  Server,
  ShieldCheck,
  Smartphone,
  Sparkles,
  Trash2,
} from 'lucide-react';
import type {
  ClinicLicenseRecord,
  LicenseTier,
} from '@/app/api/license/route';

const LOCAL_MIRROR_KEY = 'logos_master_licenses_mirror_v2';
const SESSION_PIN_KEY = 'logos_master_pin_session';

const TIER_META: Record<
  LicenseTier,
  { labelAr: string; badgeClass: string; featuresAr: string }
> = {
  starter: {
    labelAr: 'Starter — الأساسية',
    badgeClass: 'bg-slate-500/15 text-slate-700 dark:text-slate-300',
    featuresAr: 'العيادة + الطابور + الوصفات A5',
  },
  pro: {
    labelAr: 'Pro — الاحترافية',
    badgeClass: 'bg-sky-500/15 text-sky-700 dark:text-sky-300',
    featuresAr: 'كامل العيادة + التشريح 3D + المحاسبة',
  },
  pro_ai: {
    labelAr: 'Pro AI — الذكية الكاملة',
    badgeClass: 'bg-teal-500/15 text-teal-700 dark:text-teal-300',
    featuresAr: 'جميع الميزات + المساعد الذكي والمدون الصوتي',
  },
  enterprise: {
    labelAr: 'Enterprise — المراكز الطبية',
    badgeClass: 'bg-amber-500/15 text-amber-700 dark:text-amber-300',
    featuresAr: 'أجهزة متعددة + تخصيص كامل + أولوية الدعم',
  },
};

export default function MasterControlPage() {
  const [pinInput, setPinInput] = useState('');
  const [activePin, setActivePin] = useState<string | null>(null);
  const [authError, setAuthError] = useState('');
  const [loading, setLoading] = useState(false);

  const [licenses, setLicenses] = useState<ClinicLicenseRecord[]>([]);
  const [serverPersistent, setServerPersistent] = useState<boolean>(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'active' | 'suspended' | 'expired'>('all');

  // نموذج إصدار ترخيص جديد
  const [clinicName, setClinicName] = useState('');
  const [doctorName, setDoctorName] = useState('');
  const [phone, setPhone] = useState('');
  const [tier, setTier] = useState<LicenseTier>('pro_ai');
  const [durationDays, setDurationDays] = useState<number>(365);
  const [maxDevices, setMaxDevices] = useState<number>(2);
  const [notes, setNotes] = useState('');

  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [toastMessage, setToastMessage] = useState('');

  const showToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(''), 3000);
  };

  const fetchLicensesFromServer = useCallback(async (pin: string) => {
    setLoading(true);
    setAuthError('');
    try {
      const res = await fetch('/api/license', {
        headers: { 'x-master-pin': pin },
        cache: 'no-store',
      });
      const data = await res.json();
      if (!res.ok || !data.ok) {
        setAuthError(data.message || 'رمز PIN غير صحيح.');
        setActivePin(null);
        sessionStorage.removeItem(SESSION_PIN_KEY);
        setLoading(false);
        return false;
      }
      setLicenses(data.licenses || []);
      setServerPersistent(Boolean(data.persistent));
      setActivePin(pin);
      sessionStorage.setItem(SESSION_PIN_KEY, pin);
      try {
        localStorage.setItem(
          LOCAL_MIRROR_KEY,
          JSON.stringify(data.licenses || [])
        );
      } catch {
        // ignore storage quota
      }
      setLoading(false);
      return true;
    } catch {
      // استرجاع النسخة المحلية الاحتياطية في حال انقطاع الشبكة
      try {
        const cached = localStorage.getItem(LOCAL_MIRROR_KEY);
        if (cached) setLicenses(JSON.parse(cached));
      } catch {
        // ignore
      }
      setServerPersistent(false);
      setActivePin(pin);
      setLoading(false);
      return true;
    }
  }, []);

  useEffect(() => {
    const savedPin = sessionStorage.getItem(SESSION_PIN_KEY);
    if (savedPin) {
      fetchLicensesFromServer(savedPin);
    }
  }, [fetchLicensesFromServer]);

  const handleUnlock = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!pinInput.trim()) return;
    await fetchLicensesFromServer(pinInput.trim());
  };

  const runServerAction = async (payload: Record<string, unknown>) => {
    if (!activePin) return;
    setLoading(true);
    try {
      const res = await fetch('/api/license', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-master-pin': activePin,
        },
        body: JSON.stringify({ ...payload, pin: activePin }),
      });
      const data = await res.json();
      if (res.ok && data.ok) {
        if (Array.isArray(data.licenses)) {
          setLicenses(data.licenses);
          try {
            localStorage.setItem(
              LOCAL_MIRROR_KEY,
              JSON.stringify(data.licenses)
            );
          } catch {
            // ignore
          }
        }
        setServerPersistent(Boolean(data.persistent));
        return data;
      } else {
        showToast(data.message || 'تعذر تنفيذ العملية.');
      }
    } catch {
      showToast('تعذر الاتصال بالخادم.');
    } finally {
      setLoading(false);
    }
    return null;
  };

  const handleCreateLicense = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!clinicName.trim() || !doctorName.trim()) return;
    const res = await runServerAction({
      action: 'create',
      clinicName,
      doctorName,
      phone,
      tier,
      durationDays,
      maxDevices,
      notes,
    });
    if (res?.ok) {
      setClinicName('');
      setDoctorName('');
      setPhone('');
      setNotes('');
      showToast(`تم إصدار الترخيص بنجاح: ${res.license?.key}`);
    }
  };

  const handleCopyKey = (lic: ClinicLicenseRecord) => {
    navigator.clipboard.writeText(lic.key);
    setCopiedId(lic.id);
    showToast('تم نسخ رمز التفعيل');
    setTimeout(() => setCopiedId(null), 2000);
  };

  const handleSendWhatsApp = (lic: ClinicLicenseRecord) => {
    const cleanPhone = lic.phone.replace(/[^\d]/g, '');
    const intlPhone = cleanPhone.startsWith('07')
      ? `964${cleanPhone.slice(1)}`
      : cleanPhone;
    const expDate = new Date(lic.expiresAt).toLocaleDateString('ar-IQ');
    const text = encodeURIComponent(
      `مرحباً د. ${lic.doctorName}،\nتم تفعيل اشتراك (${lic.clinicName}) في نظام LOGOS Clinic.\n\n🔑 رمز التفعيل:\n${lic.key}\n\n📦 الباقة: ${TIER_META[lic.tier].labelAr}\n📅 صالح لغاية: ${expDate}\n💻 عدد الأجهزة المسموحة: ${lic.maxDevices}`
    );
    const url = intlPhone
      ? `https://wa.me/${intlPhone}?text=${text}`
      : `https://wa.me/?text=${text}`;
    window.open(url, '_blank', 'noopener,noreferrer');
  };

  const filteredLicenses = useMemo(() => {
    const q = searchQuery.toLowerCase().trim();
    return licenses.filter((l) => {
      if (statusFilter !== 'all' && l.status !== statusFilter) return false;
      if (!q) return true;
      return (
        l.clinicName.toLowerCase().includes(q) ||
        l.doctorName.toLowerCase().includes(q) ||
        l.key.toLowerCase().includes(q) ||
        l.phone.includes(q)
      );
    });
  }, [licenses, searchQuery, statusFilter]);

  const stats = useMemo(() => {
    return {
      total: licenses.length,
      active: licenses.filter((l) => l.status === 'active').length,
      suspended: licenses.filter((l) => l.status === 'suspended').length,
      expired: licenses.filter((l) => l.status === 'expired').length,
    };
  }, [licenses]);

  // شاشة قفل المالك (PIN Gate)
  if (!activePin) {
    return (
      <div
        dir="rtl"
        className="flex min-h-[80vh] items-center justify-center p-4"
      >
        <div className="w-full max-w-md space-y-5 rounded-3xl border border-clinic-border bg-clinic-card p-6 shadow-clinical">
          <div className="flex items-center gap-3">
            <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-teal-600/15 text-teal-600">
              <ShieldCheck className="h-6 w-6" />
            </div>
            <div>
              <h1 className="text-base font-extrabold text-clinic-ink">
                لوحة التحكم المركزية للمالك (Master Control)
              </h1>
              <p className="text-xs text-clinic-secondary">
                إدارة التراخيص والعيادات المشتركة وربط الأجهزة
              </p>
            </div>
          </div>

          <form onSubmit={handleUnlock} className="space-y-3">
            <div>
              <label className="mb-1 block text-xs font-bold text-clinic-ink">
                رمز المرور الإداري (Master PIN)
              </label>
              <div className="relative">
                <Lock className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-clinic-muted" />
                <input
                  type="password"
                  dir="ltr"
                  value={pinInput}
                  onChange={(e) => setPinInput(e.target.value)}
                  placeholder="••••"
                  className="logos-input w-full pr-9 text-center font-mono text-base tracking-widest"
                  autoFocus
                />
              </div>
              <p className="mt-1.5 text-[11px] text-clinic-muted">
                الرمز الافتراضي للتشغيل الأول: <span className="font-mono font-bold text-teal-600">2026</span> (يمكن تغييره عبر متغير البيئة <span className="font-mono">MASTER_CONTROL_PIN</span>)
              </p>
            </div>

            {authError && (
              <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-xs font-bold text-rose-600">
                {authError}
              </div>
            )}

            <button
              type="submit"
              disabled={loading}
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-teal-600 py-2.5 text-xs font-extrabold text-white shadow-sm transition hover:bg-teal-700 disabled:opacity-60"
            >
              <KeyRound className="h-4 w-4" />
              <span>
                {loading ? 'جاري التحقق...' : 'دخول لوحة إدارة التراخيص'}
              </span>
            </button>
          </form>

          <div className="border-t border-clinic-border pt-3 text-center">
            <Link
              href="/"
              className="inline-flex items-center gap-1.5 text-xs font-bold text-clinic-secondary hover:text-teal-600"
            >
              <ArrowRight className="h-3.5 w-3.5" />
              <span>العودة إلى مساحة عمل العيادة</span>
            </Link>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div dir="rtl" className="mx-auto max-w-7xl space-y-5 pb-16">
      {/* الشريط العلوي */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-clinic-border bg-clinic-card p-4 shadow-clinical">
        <div className="flex items-center gap-3">
          <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-teal-600 text-white shadow-sm">
            <ShieldCheck className="h-6 w-6" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-base font-extrabold text-clinic-ink">
                إدارة التراخيص والاشتراكات المركزية — LOGOS Clinic
              </h1>
              <span
                className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[10px] font-bold ${
                  serverPersistent
                    ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                    : 'bg-amber-500/15 text-amber-700 dark:text-amber-300'
                }`}
              >
                <Server className="h-3 w-3" />
                {serverPersistent
                  ? 'متصل بقاعدة بيانات السيرفر'
                  : 'وضع الذاكرة السحابية'}
              </span>
            </div>
            <p className="text-xs text-clinic-secondary">
              توليد رموز التفعيل للعيادات، التحكم بالباقات، تمديد الصلاحية، وإدارة الأجهزة
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => activePin && fetchLicensesFromServer(activePin)}
            className="inline-flex items-center gap-1.5 rounded-xl border border-clinic-border bg-clinic-subtle px-3 py-2 text-xs font-bold text-clinic-ink hover:border-teal-600"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>تحديث</span>
          </button>

          <Link
            href="/"
            className="inline-flex items-center gap-1.5 rounded-xl bg-teal-600 px-3.5 py-2 text-xs font-extrabold text-white hover:bg-teal-700"
          >
            <ArrowRight className="h-3.5 w-3.5" />
            <span>العودة للعيادة</span>
          </Link>
        </div>
      </div>

      {toastMessage && (
        <div className="rounded-xl border border-teal-600/35 bg-teal-600/10 px-4 py-2.5 text-xs font-extrabold text-teal-700 dark:text-teal-300">
          {toastMessage}
        </div>
      )}

      {/* بطاقات الإحصائيات */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <div className="rounded-2xl border border-clinic-border bg-clinic-card p-4 shadow-clinical">
          <div className="text-xs text-clinic-secondary">إجمالي التراخيص</div>
          <div className="mt-1 font-mono text-2xl font-extrabold text-clinic-ink">
            {stats.total}
          </div>
        </div>
        <div className="rounded-2xl border border-clinic-border bg-clinic-card p-4 shadow-clinical">
          <div className="text-xs text-clinic-secondary">تراخيص فعّالة</div>
          <div className="mt-1 font-mono text-2xl font-extrabold text-emerald-600">
            {stats.active}
          </div>
        </div>
        <div className="rounded-2xl border border-clinic-border bg-clinic-card p-4 shadow-clinical">
          <div className="text-xs text-clinic-secondary">موقوفة مؤقتاً</div>
          <div className="mt-1 font-mono text-2xl font-extrabold text-amber-600">
            {stats.suspended}
          </div>
        </div>
        <div className="rounded-2xl border border-clinic-border bg-clinic-card p-4 shadow-clinical">
          <div className="text-xs text-clinic-secondary">منتهية الصلاحية</div>
          <div className="mt-1 font-mono text-2xl font-extrabold text-rose-600">
            {stats.expired}
          </div>
        </div>
      </div>

      {/* نموذج إصدار ترخيص جديد */}
      <div className="rounded-2xl border border-clinic-border bg-clinic-card p-5 shadow-clinical">
        <div className="mb-4 flex items-center gap-2 text-sm font-extrabold text-clinic-ink">
          <Sparkles className="h-4 w-4 text-teal-600" />
          <span>إصدار مفتاح تفعيل جديد لعيادة</span>
        </div>

        <form
          onSubmit={handleCreateLicense}
          className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-6"
        >
          <input
            type="text"
            required
            value={clinicName}
            onChange={(e) => setClinicName(e.target.value)}
            placeholder="اسم العيادة / المركز الطبي *"
            className="logos-input text-xs"
          />
          <input
            type="text"
            required
            value={doctorName}
            onChange={(e) => setDoctorName(e.target.value)}
            placeholder="اسم الطبيب المسؤول *"
            className="logos-input text-xs"
          />
          <input
            type="text"
            dir="ltr"
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            placeholder="رقم الهاتف (077...)"
            className="logos-input font-mono text-xs"
          />
          <select
            value={tier}
            onChange={(e) => setTier(e.target.value as LicenseTier)}
            className="logos-input text-xs font-bold"
          >
            <option value="starter">Starter — الأساسية</option>
            <option value="pro">Pro — الاحترافية</option>
            <option value="pro_ai">Pro AI — الذكية الكاملة</option>
            <option value="enterprise">Enterprise — المراكز</option>
          </select>
          <div className="grid grid-cols-2 gap-2">
            <select
              value={durationDays}
              onChange={(e) => setDurationDays(Number(e.target.value))}
              className="logos-input text-xs"
              title="مدة الاشتراك"
            >
              <option value={30}>30 يوم</option>
              <option value={90}>3 أشهر</option>
              <option value={180}>6 أشهر</option>
              <option value={365}>سنة كاملة</option>
              <option value={3650}>10 سنوات</option>
            </select>
            <input
              type="number"
              min={1}
              max={50}
              value={maxDevices}
              onChange={(e) => setMaxDevices(Number(e.target.value) || 1)}
              title="عدد الأجهزة المسموحة"
              className="logos-input font-mono text-xs"
            />
          </div>
          <button
            type="submit"
            disabled={loading}
            className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-teal-600 px-4 py-2.5 text-xs font-extrabold text-white shadow-sm hover:bg-teal-700 disabled:opacity-60"
          >
            <Plus className="h-4 w-4" />
            <span>توليد المفتاح</span>
          </button>
        </form>
      </div>

      {/* شريط البحث والتصفية + جدول التراخيص */}
      <div className="space-y-4 rounded-2xl border border-clinic-border bg-clinic-card p-5 shadow-clinical">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="relative min-w-[260px] flex-1">
            <Search className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-clinic-muted" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="بحث باسم العيادة، الطبيب، الهاتف، أو رمز التفعيل..."
              className="logos-input w-full pr-9 text-xs"
            />
          </div>

          <div className="flex flex-wrap gap-1.5">
            {(
              [
                { id: 'all', label: 'الكل' },
                { id: 'active', label: 'الفعّالة' },
                { id: 'suspended', label: 'الموقوفة' },
                { id: 'expired', label: 'المنتهية' },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setStatusFilter(tab.id)}
                className={`rounded-xl px-3 py-1.5 text-xs font-bold transition ${
                  statusFilter === tab.id
                    ? 'bg-teal-600 text-white'
                    : 'bg-clinic-subtle text-clinic-secondary hover:text-clinic-ink'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-right text-xs">
            <thead>
              <tr className="border-b border-clinic-border text-[11px] font-extrabold text-clinic-secondary">
                <th className="pb-3 pr-2">العيادة والطبيب</th>
                <th className="pb-3">رمز التفعيل</th>
                <th className="pb-3">الباقة</th>
                <th className="pb-3">الأجهزة</th>
                <th className="pb-3">تاريخ الانتهاء</th>
                <th className="pb-3">الحالة</th>
                <th className="pb-3 pl-2 text-left">إجراءات الإدارة</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-clinic-border">
              {filteredLicenses.length === 0 ? (
                <tr>
                  <td
                    colSpan={7}
                    className="py-8 text-center text-xs text-clinic-muted"
                  >
                    لا توجد تراخيص مطابقة لنتائج البحث.
                  </td>
                </tr>
              ) : (
                filteredLicenses.map((lic) => {
                  const tierInfo = TIER_META[lic.tier] || TIER_META.pro_ai;
                  return (
                    <tr
                      key={lic.id}
                      className="transition hover:bg-clinic-subtle/40"
                    >
                      <td className="py-3.5 pr-2">
                        <div className="flex items-center gap-2">
                          <Building2 className="h-4 w-4 shrink-0 text-teal-600" />
                          <div>
                            <div className="font-extrabold text-clinic-ink">
                              {lic.clinicName}
                            </div>
                            <div className="text-[11px] text-clinic-secondary">
                              {lic.doctorName} {lic.phone ? `• ${lic.phone}` : ''}
                            </div>
                          </div>
                        </div>
                      </td>

                      <td className="py-3.5">
                        <div className="inline-flex items-center gap-1.5 rounded-lg border border-clinic-border bg-clinic-subtle px-2.5 py-1 font-mono text-xs font-bold text-clinic-ink">
                          <span dir="ltr">{lic.key}</span>
                          <button
                            type="button"
                            onClick={() => handleCopyKey(lic)}
                            className="text-teal-600 hover:text-teal-700"
                            title="نسخ الرمز"
                          >
                            {copiedId === lic.id ? (
                              <Check className="h-3.5 w-3.5 text-emerald-500" />
                            ) : (
                              <Copy className="h-3.5 w-3.5" />
                            )}
                          </button>
                        </div>
                      </td>

                      <td className="py-3.5">
                        <span
                          className={`inline-block rounded-full px-2.5 py-0.5 text-[11px] font-bold ${tierInfo.badgeClass}`}
                        >
                          {tierInfo.labelAr}
                        </span>
                      </td>

                      <td className="py-3.5 font-mono">
                        <span className="inline-flex items-center gap-1 font-bold text-clinic-ink">
                          <Smartphone className="h-3.5 w-3.5 text-clinic-muted" />
                          {lic.boundDevices.length} / {lic.maxDevices}
                        </span>
                      </td>

                      <td className="py-3.5 font-mono text-clinic-secondary">
                        {new Date(lic.expiresAt).toLocaleDateString('ar-IQ')}
                      </td>

                      <td className="py-3.5">
                        {lic.status === 'active' && (
                          <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/15 px-2.5 py-0.5 text-[11px] font-bold text-emerald-700 dark:text-emerald-300">
                            <CheckCircle2 className="h-3 w-3" />
                            فعّال
                          </span>
                        )}
                        {lic.status === 'suspended' && (
                          <span className="inline-flex items-center gap-1 rounded-full bg-amber-500/15 px-2.5 py-0.5 text-[11px] font-bold text-amber-700 dark:text-amber-300">
                            <Ban className="h-3 w-3" />
                            موقوف
                          </span>
                        )}
                        {lic.status === 'expired' && (
                          <span className="inline-flex items-center gap-1 rounded-full bg-rose-500/15 px-2.5 py-0.5 text-[11px] font-bold text-rose-700 dark:text-rose-300">
                            منتهي
                          </span>
                        )}
                      </td>

                      <td className="py-3.5 pl-2">
                        <div className="flex items-center justify-end gap-1.5">
                          <button
                            type="button"
                            onClick={() => handleSendWhatsApp(lic)}
                            className="rounded-lg bg-emerald-600/15 p-1.5 text-emerald-700 hover:bg-emerald-600/25 dark:text-emerald-300"
                            title="إرسال بيانات التفعيل عبر واتساب"
                          >
                            <MessageCircle className="h-3.5 w-3.5" />
                          </button>

                          <button
                            type="button"
                            onClick={() =>
                              runServerAction({
                                action: 'extend',
                                id: lic.id,
                                days: 365,
                              })
                            }
                            className="rounded-lg bg-teal-600/15 p-1.5 text-teal-700 hover:bg-teal-600/25 dark:text-teal-300"
                            title="تمديد الاشتراك سنة كاملة (+365 يوم)"
                          >
                            <CalendarPlus className="h-3.5 w-3.5" />
                          </button>

                          <button
                            type="button"
                            onClick={() =>
                              runServerAction({
                                action: 'reset_device',
                                id: lic.id,
                              })
                            }
                            className="rounded-lg bg-sky-600/15 p-1.5 text-sky-700 hover:bg-sky-600/25 dark:text-sky-300"
                            title="تصفير الأجهزة المرتبطة"
                          >
                            <Smartphone className="h-3.5 w-3.5" />
                          </button>

                          <button
                            type="button"
                            onClick={() =>
                              runServerAction({
                                action: 'toggle_status',
                                id: lic.id,
                              })
                            }
                            className="rounded-lg bg-amber-600/15 p-1.5 text-amber-700 hover:bg-amber-600/25 dark:text-amber-300"
                            title={
                              lic.status === 'suspended'
                                ? 'إعادة تفعيل الاشتراك'
                                : 'إيقاف الاشتراك مؤقتاً'
                            }
                          >
                            <Ban className="h-3.5 w-3.5" />
                          </button>

                          <button
                            type="button"
                            onClick={() =>
                              runServerAction({
                                action: 'delete',
                                id: lic.id,
                              })
                            }
                            className="rounded-lg bg-rose-600/15 p-1.5 text-rose-600 hover:bg-rose-600/25"
                            title="حذف الترخيص"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
