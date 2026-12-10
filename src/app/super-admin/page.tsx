'use client';

// Owner room: manage every clinic's license (issue, suspend, extend, wipe).
// Protected by SUPER_ADMIN_MASTER_KEY on the server. The key is kept only in
// this browser tab (sessionStorage) and sent in the x-owner-key header.

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { PricingEditor } from '@/components/super-admin/PricingEditor';
import { WalletControlRoom } from '@/components/super-admin/WalletControlRoom';
import type { PricingConfig } from '@/lib/subscription/catalog';
import type { InstallationRecord } from '@/lib/telemetry/owner-store';
import Link from 'next/link';
import {
  ShieldCheck,
  LogOut,
  RefreshCw,
  Plus,
  Copy,
  Search,
  AlertTriangle,
} from 'lucide-react';
import type {
  LicenseTier,
  ManagedLicenseRecord,
  SuperAdminAuditLog,
} from '@/types/logos';

const KEY_STORAGE = 'logos_owner_key';
/** An installation that has not reported for this long is shown as silent. */
const SILENT_MS = 2 * 86_400_000;
/** The development sample licences seeded outside production. */
const SAMPLE_LICENCE_IDS = ['lic-001', 'lic-002', 'lic-003'];
const installErrors = (i: InstallationRecord) =>
  i.report.errors.ai + i.report.errors.whatsapp + i.report.errors.sync + i.report.errors.cloudBackupFailing + i.report.errors.localCopyFailed;

type Lang = 'ar' | 'en';

const TIERS: { id: LicenseTier; ar: string; en: string }[] = [
  { id: 'starter', ar: 'الأساسية', en: 'Basic' },
  { id: 'pro', ar: 'برو', en: 'Pro' },
  { id: 'pro_ai', ar: 'ألترا', en: 'Ultra' },
  { id: 'enterprise', ar: 'المؤسسات بريميوم', en: 'Enterprise Premium' },
];

const STATUS_STYLE: Record<ManagedLicenseRecord['status'], string> = {
  active: 'border-emerald-500/30 bg-emerald-500/10 text-emerald-300',
  suspended: 'border-amber-500/30 bg-amber-500/10 text-amber-300',
  expired: 'border-slate-500/30 bg-slate-500/10 text-slate-300',
  wiped: 'border-rose-500/30 bg-rose-500/10 text-rose-300',
};

const STATUS_LABEL: Record<ManagedLicenseRecord['status'], { ar: string; en: string }> = {
  active: { ar: 'فعّال', en: 'Active' },
  suspended: { ar: 'موقوف', en: 'Suspended' },
  expired: { ar: 'منتهي', en: 'Expired' },
  wiped: { ar: 'تم المسح', en: 'Wiped' },
};

type Command =
  | 'suspend'
  | 'activate'
  | 'extend'
  | 'reset-quota'
  | 'remote-wipe'
  | 'unbind-devices'
  | 'change-tier';

function formatDate(iso: string | undefined, lang: Lang): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleDateString(lang === 'ar' ? 'ar-IQ' : 'en-GB', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  });
}

function daysLeft(iso: string): number {
  return Math.ceil((new Date(iso).getTime() - Date.now()) / 86_400_000);
}

export default function OwnerRoomPage() {
  const [lang, setLang] = useState<Lang>('ar');
  const t = useCallback((ar: string, en: string) => (lang === 'ar' ? ar : en), [lang]);

  const [ownerKey, setOwnerKey] = useState<string | null>(null);
  const [keyInput, setKeyInput] = useState('');
  const [signingIn, setSigningIn] = useState(false);
  const [signInError, setSignInError] = useState<string | null>(null);

  const [licenses, setLicenses] = useState<ManagedLicenseRecord[]>([]);
  const [auditLogs, setAuditLogs] = useState<SuperAdminAuditLog[]>([]);
  const [pricing, setPricing] = useState<PricingConfig | null>(null);
  const [installations, setInstallations] = useState<Record<string, InstallationRecord>>({});
  const [benchmarkGroups, setBenchmarkGroups] = useState<Array<{ specialty: string; governorate: string; clinics: number }>>([]);
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState<{ kind: 'ok' | 'error'; text: string } | null>(null);
  const [query, setQuery] = useState('');
  const [busyKey, setBusyKey] = useState<string | null>(null);

  const [showIssue, setShowIssue] = useState(false);
  const [issueForm, setIssueForm] = useState({
    clinicName: '',
    doctorName: '',
    doctorPhone: '',
    governorate: '',
    tier: 'pro' as LicenseTier,
    durationDays: 365,
    maxDevices: '',
    notes: '',
  });
  const [newKey, setNewKey] = useState<string | null>(null);

  // Per-license inputs
  const [extendDays, setExtendDays] = useState<Record<string, string>>({});
  const [tierChoice, setTierChoice] = useState<Record<string, LicenseTier>>({});
  const [wipeTarget, setWipeTarget] = useState<ManagedLicenseRecord | null>(null);
  const [wipeConfirm, setWipeConfirm] = useState('');
  const [wipeReason, setWipeReason] = useState('');

  const signOut = useCallback(() => {
    try {
      sessionStorage.removeItem(KEY_STORAGE);
    } catch {
      // ignore
    }
    setOwnerKey(null);
    setLicenses([]);
    setAuditLogs([]);
  }, []);

  const api = useCallback(
    async (key: string, init?: { method?: 'GET' | 'POST'; body?: unknown }) => {
      const res = await fetch('/api/super-admin', {
        method: init?.method || 'GET',
        cache: 'no-store',
        headers: {
          'x-owner-key': key,
          ...(init?.body ? { 'Content-Type': 'application/json' } : {}),
        },
        body: init?.body ? JSON.stringify(init.body) : undefined,
      });
      const data = await res.json().catch(() => ({}));
      return { status: res.status, ok: res.ok && data.ok !== false, data };
    },
    []
  );

  const load = useCallback(
    async (key: string) => {
      setLoading(true);
      try {
        const r = await api(key);
        if (r.status === 401) {
          signOut();
          setSignInError(t('انتهت الجلسة أو المفتاح غير صحيح', 'Session ended or key is wrong'));
          return;
        }
        if (!r.ok) {
          setMessage({ kind: 'error', text: r.data.error || t('تعذر التحميل', 'Could not load') });
          return;
        }
        setLicenses(r.data.licenses || []);
        setAuditLogs(r.data.auditLogs || []);
        setInstallations((r.data.installations as Record<string, InstallationRecord>) || {});
        setBenchmarkGroups(r.data.benchmarkGroups || []);
        if (r.data.pricing) setPricing(r.data.pricing as PricingConfig);
      } catch {
        setMessage({ kind: 'error', text: t('لا يوجد اتصال بالخادم', 'Cannot reach the server') });
      } finally {
        setLoading(false);
      }
    },
    [api, signOut, t]
  );

  useEffect(() => {
    try {
      const saved = sessionStorage.getItem(KEY_STORAGE);
      if (saved) {
        setOwnerKey(saved);
        void load(saved);
      }
    } catch {
      // ignore
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function signIn(e: React.FormEvent) {
    e.preventDefault();
    // Owner keys never contain spaces; a key copied from a wrapped terminal line often does.
    const key = keyInput.replace(/\s+/g, '');
    if (!key) return;
    setSigningIn(true);
    setSignInError(null);
    try {
      const r = await api(key, { method: 'POST', body: { action: 'verify-login' } });
      if (!r.ok) {
        setSignInError(
          r.status === 401
            ? t('مفتاح المالك غير صحيح', 'Owner key is incorrect')
            : r.data.error || t('تعذر تسجيل الدخول', 'Sign-in failed')
        );
        return;
      }
      try {
        sessionStorage.setItem(KEY_STORAGE, key);
      } catch {
        // ignore
      }
      setOwnerKey(key);
      setKeyInput('');
      await load(key);
    } catch {
      setSignInError(t('لا يوجد اتصال بالخادم', 'Cannot reach the server'));
    } finally {
      setSigningIn(false);
    }
  }

  async function runCommand(
    rec: ManagedLicenseRecord,
    command: Command,
    extra: Record<string, unknown> = {}
  ): Promise<boolean> {
    if (!ownerKey) return false;
    setBusyKey(rec.licenseKey);
    setMessage(null);
    try {
      const r = await api(ownerKey, {
        method: 'POST',
        body: { action: 'command', licenseKey: rec.licenseKey, command, ...extra },
      });
      if (r.status === 401) {
        signOut();
        return false;
      }
      if (!r.ok) {
        setMessage({ kind: 'error', text: r.data.error || t('فشل الإجراء', 'Action failed') });
        return false;
      }
      setMessage({ kind: 'ok', text: t(`تم تنفيذ الإجراء على ${rec.clinicName}`, `Done for ${rec.clinicName}`) });
      await load(ownerKey);
      return true;
    } catch {
      setMessage({ kind: 'error', text: t('لا يوجد اتصال بالخادم', 'Cannot reach the server') });
      return false;
    } finally {
      setBusyKey(null);
    }
  }

  async function issueLicense(e: React.FormEvent) {
    e.preventDefault();
    if (!ownerKey) return;
    setMessage(null);
    setNewKey(null);
    const f = issueForm;
    if (!f.clinicName.trim() || !f.doctorName.trim()) {
      setMessage({ kind: 'error', text: t('اسم العيادة واسم الطبيب مطلوبان', 'Clinic and doctor names are required') });
      return;
    }
    setBusyKey('__issue__');
    try {
      const r = await api(ownerKey, {
        method: 'POST',
        body: {
          action: 'issue',
          clinicName: f.clinicName.trim(),
          doctorName: f.doctorName.trim(),
          doctorPhone: f.doctorPhone.trim(),
          governorate: f.governorate.trim() || undefined,
          tier: f.tier,
          durationDays: Number(f.durationDays) || 365,
          maxDevices: f.maxDevices ? Number(f.maxDevices) : undefined,
          notes: f.notes.trim() || undefined,
        },
      });
      if (r.status === 401) {
        signOut();
        return;
      }
      if (!r.ok) {
        setMessage({ kind: 'error', text: r.data.error || t('تعذر إصدار الترخيص', 'Could not issue license') });
        return;
      }
      setNewKey(r.data.license?.licenseKey || null);
      setIssueForm({
        clinicName: '',
        doctorName: '',
        doctorPhone: '',
        governorate: '',
        tier: 'pro',
        durationDays: 365,
        maxDevices: '',
        notes: '',
      });
      await load(ownerKey);
    } catch {
      setMessage({ kind: 'error', text: t('لا يوجد اتصال بالخادم', 'Cannot reach the server') });
    } finally {
      setBusyKey(null);
    }
  }

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return licenses;
    return licenses.filter((l) =>
      [l.clinicName, l.doctorName, l.doctorPhone, l.licenseKey, l.governorate || '']
        .join(' ')
        .toLowerCase()
        .includes(q)
    );
  }, [licenses, query]);

  const counts = useMemo(() => {
    const c = { active: 0, suspended: 0, expired: 0, wiped: 0 };
    for (const l of licenses) c[l.status] += 1;
    return c;
  }, [licenses]);

  const inputCls =
    'w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-sm text-slate-100 placeholder:text-slate-500 focus:border-teal-500 focus:outline-none';
  const btnCls =
    'rounded-lg border border-slate-700 px-2.5 py-1 text-xs font-semibold text-slate-200 hover:bg-slate-800 disabled:opacity-40';

  const langToggle = (
    <button
      type="button"
      onClick={() => setLang(lang === 'ar' ? 'en' : 'ar')}
      className="rounded-lg border border-slate-700 px-3 py-1.5 text-sm text-slate-200 hover:bg-slate-800"
    >
      {lang === 'ar' ? 'English' : 'العربية'}
    </button>
  );

  // ---------- Sign-in ----------
  if (!ownerKey) {
    return (
      <main dir={lang === 'ar' ? 'rtl' : 'ltr'} className="flex min-h-screen items-center justify-center bg-[#0B1120] p-4 text-slate-100">
        <form onSubmit={signIn} className="w-full max-w-sm space-y-4 rounded-2xl border border-slate-800 bg-slate-900/60 p-6">
          <div className="flex items-center justify-between">
            <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-teal-600/15 text-teal-400">
              <ShieldCheck className="h-6 w-6" />
            </div>
            {langToggle}
          </div>
          <div>
            <h1 className="text-lg font-bold text-white">{t('غرفة المالك', 'Owner room')}</h1>
            <p className="mt-1 text-xs text-slate-400">
              {t(
                'إدارة تراخيص جميع العيادات. أدخل مفتاح المالك (SUPER_ADMIN_MASTER_KEY).',
                'Manage every clinic license. Enter the owner key (SUPER_ADMIN_MASTER_KEY).'
              )}
            </p>
          </div>
          <input
            type="password"
            autoComplete="current-password"
            value={keyInput}
            onChange={(e) => setKeyInput(e.target.value)}
            placeholder={t('مفتاح المالك', 'Owner key')}
            className={inputCls}
            dir="ltr"
          />
          {signInError && <p className="text-xs font-semibold text-rose-400">{signInError}</p>}
          <button
            type="submit"
            disabled={signingIn || !keyInput.trim()}
            className="w-full rounded-lg bg-teal-600 py-2 text-sm font-bold text-white hover:bg-teal-500 disabled:opacity-50"
          >
            {signingIn ? t('جاري التحقق...', 'Checking...') : t('دخول', 'Sign in')}
          </button>
          <p className="text-[11px] text-slate-500">
            {t(
              'يُحفظ المفتاح في هذه النافذة فقط ويُمسح عند إغلاقها.',
              'The key is kept in this tab only and cleared when it closes.'
            )}
          </p>
          <Link href="/master-control" className="block text-center text-xs text-slate-400 hover:text-slate-200">
            {t('تفعيل ترخيص هذه العيادة', "Activate this clinic's license")}
          </Link>
        </form>
      </main>
    );
  }

  // ---------- Owner room ----------
  return (
    <main dir={lang === 'ar' ? 'rtl' : 'ltr'} className="min-h-screen bg-[#0B1120] p-4 text-slate-100 md:p-8">
      <div className="mx-auto max-w-6xl space-y-5">
        <header className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800 pb-4">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-teal-600/15 text-teal-400">
              <ShieldCheck className="h-5 w-5" />
            </div>
            <div>
              <h1 className="text-xl font-bold text-white">{t('غرفة المالك', 'Owner room')}</h1>
              <p className="text-xs text-slate-400">
                {t(
                  `${licenses.length} ترخيص · ${counts.active} فعّال · ${counts.suspended} موقوف · ${counts.expired} منتهي`,
                  `${licenses.length} licenses · ${counts.active} active · ${counts.suspended} suspended · ${counts.expired} expired`
                )}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            {langToggle}
            <button type="button" onClick={() => ownerKey && void load(ownerKey)} className="rounded-lg border border-slate-700 p-2 text-slate-200 hover:bg-slate-800" title={t('تحديث', 'Refresh')}>
              <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
            </button>
            <Link href="/" className="rounded-lg border border-slate-700 px-3 py-1.5 text-sm text-slate-200 hover:bg-slate-800">
              {t('مساحة العيادة', 'Clinic workspace')}
            </Link>
            <button type="button" onClick={signOut} className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 px-3 py-1.5 text-sm text-slate-200 hover:bg-slate-800">
              <LogOut className="h-4 w-4" />
              {t('خروج', 'Sign out')}
            </button>
          </div>
        </header>

        {message && (
          <div
            className={`rounded-lg border px-4 py-2 text-sm font-semibold ${
              message.kind === 'ok'
                ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-300'
                : 'border-rose-500/30 bg-rose-500/10 text-rose-300'
            }`}
          >
            {message.text}
          </div>
        )}

        {/* Issue a new license */}
        <section className="rounded-2xl border border-slate-800 bg-slate-900/50 p-4">
          <div className="flex items-center justify-between">
            <h2 className="font-bold text-white">{t('إصدار ترخيص جديد', 'Issue a new license')}</h2>
            <button type="button" onClick={() => setShowIssue((v) => !v)} className="inline-flex items-center gap-1.5 rounded-lg bg-teal-600 px-3 py-1.5 text-sm font-bold text-white hover:bg-teal-500">
              <Plus className="h-4 w-4" />
              {showIssue ? t('إخفاء', 'Hide') : t('ترخيص جديد', 'New license')}
            </button>
          </div>

          {newKey && (
            <div className="mt-3 flex flex-wrap items-center gap-2 rounded-lg border border-emerald-500/30 bg-emerald-500/10 p-3 text-sm">
              <span className="text-emerald-300">{t('المفتاح الجديد:', 'New key:')}</span>
              <code dir="ltr" className="rounded bg-slate-950 px-2 py-1 font-mono text-white">{newKey}</code>
              <button type="button" className={btnCls} onClick={() => void navigator.clipboard?.writeText(newKey)}>
                <Copy className="inline h-3.5 w-3.5" /> {t('نسخ', 'Copy')}
              </button>
            </div>
          )}

          {showIssue && (
            <form onSubmit={issueLicense} className="mt-4 grid gap-3 md:grid-cols-2">
              <input className={inputCls} placeholder={t('اسم العيادة *', 'Clinic name *')} value={issueForm.clinicName} onChange={(e) => setIssueForm({ ...issueForm, clinicName: e.target.value })} />
              <input className={inputCls} placeholder={t('اسم الطبيب *', 'Doctor name *')} value={issueForm.doctorName} onChange={(e) => setIssueForm({ ...issueForm, doctorName: e.target.value })} />
              <input className={inputCls} dir="ltr" placeholder={t('هاتف الطبيب', 'Doctor phone')} value={issueForm.doctorPhone} onChange={(e) => setIssueForm({ ...issueForm, doctorPhone: e.target.value })} />
              <input className={inputCls} placeholder={t('المحافظة', 'Governorate')} value={issueForm.governorate} onChange={(e) => setIssueForm({ ...issueForm, governorate: e.target.value })} />
              <label className="text-xs text-slate-400">
                {t('الباقة', 'Plan')}
                <select className={`${inputCls} mt-1`} value={issueForm.tier} onChange={(e) => setIssueForm({ ...issueForm, tier: e.target.value as LicenseTier })}>
                  {TIERS.map((tier) => (
                    <option key={tier.id} value={tier.id}>{t(tier.ar, tier.en)}</option>
                  ))}
                </select>
              </label>
              <label className="text-xs text-slate-400">
                {t('المدة (أيام)', 'Duration (days)')}
                <input type="number" min={1} className={`${inputCls} mt-1`} value={issueForm.durationDays} onChange={(e) => setIssueForm({ ...issueForm, durationDays: Number(e.target.value) })} />
              </label>
              <label className="text-xs text-slate-400">
                {t('أقصى عدد أجهزة (اختياري، حسب الباقة إن تُرك فارغاً)', 'Max devices (optional, plan default if empty)')}
                <input type="number" min={1} className={`${inputCls} mt-1`} value={issueForm.maxDevices} onChange={(e) => setIssueForm({ ...issueForm, maxDevices: e.target.value })} />
              </label>
              <input className={`${inputCls} self-end`} placeholder={t('ملاحظات', 'Notes')} value={issueForm.notes} onChange={(e) => setIssueForm({ ...issueForm, notes: e.target.value })} />
              <div className="md:col-span-2">
                <button type="submit" disabled={busyKey === '__issue__'} className="rounded-lg bg-teal-600 px-4 py-2 text-sm font-bold text-white hover:bg-teal-500 disabled:opacity-50">
                  {busyKey === '__issue__' ? t('جاري الإصدار...', 'Issuing...') : t('إصدار الترخيص', 'Issue license')}
                </button>
              </div>
            </form>
          )}
        </section>

        {/* Licenses */}
        <section className="space-y-3">
          <div className="relative">
            <Search className="pointer-events-none absolute top-2.5 h-4 w-4 text-slate-500 ltr:left-3 rtl:right-3" />
            <input className={`${inputCls} ltr:pl-9 rtl:pr-9`} placeholder={t('بحث بالعيادة أو الطبيب أو الهاتف أو المفتاح', 'Search clinic, doctor, phone or key')} value={query} onChange={(e) => setQuery(e.target.value)} />
          </div>

          {filtered.length === 0 && (
            <p className="rounded-xl border border-dashed border-slate-800 p-6 text-center text-sm text-slate-400">
              {loading ? t('جاري التحميل...', 'Loading...') : licenses.length === 0 ? t('لا توجد تراخيص بعد. أصدر أول ترخيص من الأعلى.', 'No licenses yet. Issue the first one above.') : t('لا نتائج مطابقة', 'No matches')}
            </p>
          )}

          {licenses.length > 0 && (() => {
            const reports = Object.values(installations);
            const silent = reports.filter((i) => Date.now() - Date.parse(i.lastSeenAt) > SILENT_MS).length;
            const withErrors = reports.filter((i) => installErrors(i) > 0).length;
            return (
              <p className="text-xs text-slate-400" data-testid="installations-summary">
                {t(
                  `تقارير من ${reports.length} تثبيت · صامت أكثر من يومين: ${silent} · مع أخطاء: ${withErrors}`,
                  `Reports from ${reports.length} installation(s) · silent over 2 days: ${silent} · with errors: ${withErrors}`
                )}
                {' · '}
                {t(
                  `مقارنات السوق: ${benchmarkGroups.reduce((n, g) => n + g.clinics, 0)} عيادة تشارك في ${benchmarkGroups.length} مجموعة، منها ${benchmarkGroups.filter((g) => g.clinics >= 5).length} مجموعة تكفي للمقارنة`,
                  `Benchmarks: ${benchmarkGroups.reduce((n, g) => n + g.clinics, 0)} clinic(s) share in ${benchmarkGroups.length} group(s), ${benchmarkGroups.filter((g) => g.clinics >= 5).length} with enough clinics`
                )}
              </p>
            );
          })()}

          {filtered.map((l) => {
            const busy = busyKey === l.licenseKey;
            const inst = installations[l.licenseKey];
            const left = daysLeft(l.expiresAt);
            const wiped = l.status === 'wiped';
            return (
              <article key={l.licenseKey} className="rounded-2xl border border-slate-800 bg-slate-900/50 p-4">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="font-bold text-white">{l.clinicName}</h3>
                      <span className={`rounded-full border px-2 py-0.5 text-[11px] font-bold ${STATUS_STYLE[l.status]}`}>
                        {t(STATUS_LABEL[l.status].ar, STATUS_LABEL[l.status].en)}
                      </span>
                      <span className="rounded-full border border-slate-700 px-2 py-0.5 text-[11px] text-slate-300">
                        {t(TIERS.find((x) => x.id === l.tier)?.ar || l.tier, TIERS.find((x) => x.id === l.tier)?.en || l.tier)}
                      </span>
                    </div>
                    <p className="mt-1 text-xs text-slate-400">
                      {l.doctorName}
                      {l.doctorPhone && <span dir="ltr"> · {l.doctorPhone}</span>}
                      {l.governorate && <> · {l.governorate}</>}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <code dir="ltr" className="rounded bg-slate-950 px-2 py-1 font-mono text-xs text-slate-200">{l.licenseKey}</code>
                    <button type="button" className={btnCls} title={t('نسخ المفتاح', 'Copy key')} onClick={() => void navigator.clipboard?.writeText(l.licenseKey)}>
                      <Copy className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>

                <dl className="mt-3 grid grid-cols-2 gap-2 text-xs md:grid-cols-5">
                  <div>
                    <dt className="text-slate-500">{t('ينتهي', 'Expires')}</dt>
                    <dd className={left < 14 && l.status === 'active' ? 'font-bold text-amber-300' : 'text-slate-200'}>
                      {formatDate(l.expiresAt, lang)}
                      {l.status === 'active' && <> ({t(`${left} يوم`, `${left} d`)})</>}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-slate-500">{t('الأجهزة', 'Devices')}</dt>
                    <dd className="text-slate-200">{l.boundDeviceIds.length} / {l.maxDevices}</dd>
                  </div>
                  <div>
                    <dt className="text-slate-500">{t('ملخصات الذكاء', 'AI scribes')}</dt>
                    <dd className="text-slate-200">{l.usage.aiScribesUsed} / {l.quotas.aiScribeMonthlyLimit}</dd>
                  </div>
                  <div>
                    <dt className="text-slate-500">{t('رسائل واتساب', 'WhatsApp')}</dt>
                    <dd className="text-slate-200">{l.usage.whatsappMessagesUsed} / {l.quotas.monthlyWhatsAppMessages}</dd>
                  </div>
                  <div>
                    <dt className="text-slate-500">{t('آخر تقرير', 'Last report')}</dt>
                    <dd className={inst && Date.now() - Date.parse(inst.lastSeenAt) > SILENT_MS ? 'font-bold text-amber-300' : 'text-slate-200'}>
                      {inst ? formatDate(inst.lastSeenAt, lang) : t('لم يرسل تقريراً', 'Never reported')}
                    </dd>
                  </div>
                </dl>

                {SAMPLE_LICENCE_IDS.includes(l.id) && (
                  <p className="mt-2 text-[11px] text-slate-500">{t('ترخيص تجريبي لبيئة التطوير فقط؛ أرقامه ليست من عيادة حقيقية.', 'Development sample licence; its figures are not from a real clinic.')}</p>
                )}

                {inst && (
                  <div className="mt-2 grid grid-cols-2 gap-2 rounded-xl border border-slate-800 bg-slate-950/50 p-2 text-[11px] md:grid-cols-6" data-testid="installation-health">
                    <div><span className="text-slate-500">{t('الإصدار', 'Version')}</span> <span dir="ltr" className="text-slate-200">{inst.report.appVersion}</span></div>
                    <div><span className="text-slate-500">{t('الباقة', 'Plan')}</span> <span className="text-slate-200">{inst.report.plan} · {inst.report.subscription}</span></div>
                    <div><span className="text-slate-500">{t('التخزين', 'Storage')}</span> <span className="text-slate-200">{inst.report.storageMode}</span></div>
                    <div><span className="text-slate-500">{t('أجهزة (24 س)', 'Devices (24 h)')}</span> <span className="text-slate-200">{inst.report.devices}</span></div>
                    <div><span className="text-slate-500">{t('آخر مزامنة سحابية', 'Last cloud sync')}</span> <span className="text-slate-200">{inst.report.lastSyncAt ? formatDate(inst.report.lastSyncAt, lang) : '—'}</span></div>
                    <div>
                      <span className="text-slate-500">{t('الأخطاء', 'Errors')}</span>{' '}
                      <span className={installErrors(inst) > 0 ? 'font-bold text-amber-300' : 'text-slate-200'} title={`AI ${inst.report.errors.ai} · WhatsApp ${inst.report.errors.whatsapp} · sync ${inst.report.errors.sync} · cloud backup ${inst.report.errors.cloudBackupFailing} · daily copy ${inst.report.errors.localCopyFailed}`}>
                        {installErrors(inst)}
                      </span>
                    </div>
                  </div>
                )}

                {l.notes && <p className="mt-2 text-xs text-slate-400">{l.notes}</p>}

                {!wiped && (
                  <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-slate-800 pt-3">
                    {l.status === 'active' ? (
                      <button type="button" disabled={busy} className={btnCls} onClick={() => void runCommand(l, 'suspend')}>{t('إيقاف', 'Suspend')}</button>
                    ) : (
                      <button type="button" disabled={busy} className={btnCls} onClick={() => void runCommand(l, 'activate')}>{t('تفعيل', 'Activate')}</button>
                    )}
                    <span className="inline-flex items-center gap-1">
                      <input type="number" min={1} className="w-20 rounded-lg border border-slate-700 bg-slate-900 px-2 py-1 text-xs" placeholder={t('أيام', 'days')} value={extendDays[l.licenseKey] || ''} onChange={(e) => setExtendDays({ ...extendDays, [l.licenseKey]: e.target.value })} />
                      <button
                        type="button"
                        disabled={busy || !(Number(extendDays[l.licenseKey]) > 0)}
                        className={btnCls}
                        onClick={async () => {
                          if (await runCommand(l, 'extend', { extraDays: Number(extendDays[l.licenseKey]) })) {
                            setExtendDays({ ...extendDays, [l.licenseKey]: '' });
                          }
                        }}
                      >
                        {t('تمديد', 'Extend')}
                      </button>
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <select className="rounded-lg border border-slate-700 bg-slate-900 px-2 py-1 text-xs" value={tierChoice[l.licenseKey] || l.tier} onChange={(e) => setTierChoice({ ...tierChoice, [l.licenseKey]: e.target.value as LicenseTier })}>
                        {TIERS.map((tier) => (
                          <option key={tier.id} value={tier.id}>{t(tier.ar, tier.en)}</option>
                        ))}
                      </select>
                      <button type="button" disabled={busy || !tierChoice[l.licenseKey] || tierChoice[l.licenseKey] === l.tier} className={btnCls} onClick={() => void runCommand(l, 'change-tier', { newTier: tierChoice[l.licenseKey] })}>
                        {t('تغيير الباقة', 'Change plan')}
                      </button>
                    </span>
                    <button type="button" disabled={busy} className={btnCls} onClick={() => void runCommand(l, 'reset-quota')}>{t('تصفير الاستهلاك', 'Reset usage')}</button>
                    <button type="button" disabled={busy || l.boundDeviceIds.length === 0} className={btnCls} onClick={() => void runCommand(l, 'unbind-devices')}>{t('فك ربط الأجهزة', 'Unbind devices')}</button>
                    <button
                      type="button"
                      disabled={busy}
                      className="rounded-lg border border-rose-500/40 px-2.5 py-1 text-xs font-semibold text-rose-300 hover:bg-rose-500/10 disabled:opacity-40 ltr:ml-auto rtl:mr-auto"
                      onClick={() => {
                        setWipeTarget(l);
                        setWipeConfirm('');
                        setWipeReason('');
                      }}
                    >
                      {t('مسح عن بُعد', 'Remote wipe')}
                    </button>
                  </div>
                )}
                {wiped && (
                  <p className="mt-3 border-t border-slate-800 pt-3 text-xs text-rose-300">
                    {t('تم المسح عن بُعد في', 'Remotely wiped on')} {formatDate(l.remoteWipeTriggeredAt, lang)}
                    {l.wipeReason && <> · {l.wipeReason}</>}
                  </p>
                )}
              </article>
            );
          })}
        </section>

        {pricing && ownerKey && (
          <PricingEditor
            pricing={pricing}
            t={t}
            onSave={async (next) => {
              const r = await api(ownerKey, { method: 'POST', body: { action: 'set-pricing', pricing: next } });
              if (!r.ok) return r.data.error || t('تعذر الحفظ', 'Could not save');
              setPricing(r.data.pricing as PricingConfig);
              void load(ownerKey);
              return null;
            }}
          />
        )}

        {ownerKey && <WalletControlRoom ownerKey={ownerKey} t={t} />}

        {/* Audit log */}
        <section className="rounded-2xl border border-slate-800 bg-slate-900/50 p-4">
          <h2 className="mb-3 font-bold text-white">{t('سجل العمليات', 'Activity log')}</h2>
          {auditLogs.length === 0 ? (
            <p className="text-sm text-slate-400">{t('لا توجد عمليات بعد', 'Nothing yet')}</p>
          ) : (
            <ul className="max-h-80 space-y-1.5 overflow-y-auto text-xs">
              {auditLogs.map((log) => (
                <li key={log.id} className="flex flex-wrap gap-x-3 border-b border-slate-800/60 pb-1.5 text-slate-300">
                  <span className="text-slate-500">{new Date(log.timestamp).toLocaleString(lang === 'ar' ? 'ar-IQ' : 'en-GB')}</span>
                  <span className="font-mono text-teal-300">{log.action}</span>
                  <span>{log.clinicName}</span>
                  <span className="text-slate-400">{log.details}</span>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>

      {/* Remote wipe confirmation */}
      {wipeTarget && (
        <div className="glass-backdrop fixed inset-0 z-50 flex items-center justify-center p-4" role="dialog" aria-modal="true">
          <div className="w-full max-w-md space-y-3 rounded-2xl border border-rose-500/40 bg-slate-950 p-5">
            <div className="flex items-center gap-2 text-rose-300">
              <AlertTriangle className="h-5 w-5" />
              <h2 className="font-bold">{t('مسح عن بُعد', 'Remote wipe')}: {wipeTarget.clinicName}</h2>
            </div>
            <p className="text-xs text-slate-300">
              {t(
                'سيتوقف الترخيص نهائياً وستُرسَل أوامر المسح لأجهزة العيادة عند اتصالها التالي. لا يمكن التراجع من هنا.',
                "The license stops permanently and the clinic's devices receive the wipe command on their next check-in. This cannot be undone here."
              )}
            </p>
            <input className={inputCls} placeholder={t('السبب', 'Reason')} value={wipeReason} onChange={(e) => setWipeReason(e.target.value)} />
            <label className="block text-xs text-slate-400">
              {t('اكتب مفتاح الترخيص للتأكيد:', 'Type the license key to confirm:')}
              <code dir="ltr" className="mx-1 text-slate-200">{wipeTarget.licenseKey}</code>
              <input dir="ltr" className={`${inputCls} mt-1`} value={wipeConfirm} onChange={(e) => setWipeConfirm(e.target.value)} />
            </label>
            <div className="flex justify-end gap-2">
              <button type="button" className={btnCls} onClick={() => setWipeTarget(null)}>{t('إلغاء', 'Cancel')}</button>
              <button
                type="button"
                disabled={wipeConfirm.trim().toUpperCase() !== wipeTarget.licenseKey.toUpperCase() || !wipeReason.trim() || busyKey === wipeTarget.licenseKey}
                className="rounded-lg bg-rose-600 px-3 py-1.5 text-xs font-bold text-white hover:bg-rose-500 disabled:opacity-40"
                onClick={async () => {
                  if (await runCommand(wipeTarget, 'remote-wipe', { wipeReason: wipeReason.trim() })) {
                    setWipeTarget(null);
                  }
                }}
              >
                {t('تأكيد المسح', 'Confirm wipe')}
              </button>
            </div>
          </div>
        </div>
      )}
    </main>
  );
}
