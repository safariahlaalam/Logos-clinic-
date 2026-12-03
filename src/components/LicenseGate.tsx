'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import {
  CheckCircle2,
  KeyRound,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';

const ACTIVE_LICENSE_STORAGE_KEY = 'logos_active_license_v2';
const DEVICE_ID_STORAGE_KEY = 'logos_device_fingerprint_v1';

interface StoredLicenseState {
  key: string;
  clinicName: string;
  doctorName: string;
  tier: string;
  expiresAt: string;
  verifiedAt: string;
}

function getOrCreateDeviceId(): string {
  try {
    const existing = localStorage.getItem(DEVICE_ID_STORAGE_KEY);
    if (existing) return existing;
    const created = `dev-${Math.random().toString(36).slice(2, 10)}-${Date.now().toString(36)}`;
    localStorage.setItem(DEVICE_ID_STORAGE_KEY, created);
    return created;
  } catch {
    return 'browser-device-default';
  }
}

export default function LicenseGate({
  children,
}: {
  children: React.ReactNode;
}) {
  const [checking, setChecking] = useState(true);
  const [activeLicense, setActiveLicense] =
    useState<StoredLicenseState | null>(null);
  const [keyInput, setKeyInput] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  useEffect(() => {
    let cancelled = false;

    const verifySavedLicense = async () => {
      try {
        const raw = localStorage.getItem(ACTIVE_LICENSE_STORAGE_KEY);
        if (!raw) {
          if (!cancelled) setChecking(false);
          return;
        }

        const parsed: StoredLicenseState = JSON.parse(raw);
        const expTime = new Date(parsed.expiresAt).getTime();

        // التحقق المبدئي من تاريخ الانتهاء محلياً
        if (!Number.isNaN(expTime) && expTime < Date.now()) {
          localStorage.removeItem(ACTIVE_LICENSE_STORAGE_KEY);
          if (!cancelled) {
            setErrorMsg('انتهت صلاحية الاشتراك السابق. يرجى إدخال رمز تجديد.');
            setChecking(false);
          }
          return;
        }

        // السماح بالدخول الفوري بناءً على النسخة الموثقة محلياً ثم التحقق الصامت من السيرفر
        if (!cancelled) {
          setActiveLicense(parsed);
          setChecking(false);
        }

        const deviceId = getOrCreateDeviceId();
        const res = await fetch('/api/license', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            action: 'verify',
            key: parsed.key,
            deviceId,
          }),
        });

        if (res.status === 403 || res.status === 404) {
          const data = await res.json();
          localStorage.removeItem(ACTIVE_LICENSE_STORAGE_KEY);
          if (!cancelled) {
            setActiveLicense(null);
            setErrorMsg(data.message || 'تم إيقاف هذا الترخيص من الإدارة.');
          }
        }
      } catch {
        // في حال انقطاع الإنترنت نستمر بالنسخة المحلية الصالحة
        if (!cancelled) setChecking(false);
      }
    };

    verifySavedLicense();
    return () => {
      cancelled = true;
    };
  }, []);

  const handleActivate = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanKey = keyInput.trim().toUpperCase();
    if (!cleanKey) return;

    setSubmitting(true);
    setErrorMsg('');

    try {
      const deviceId = getOrCreateDeviceId();
      const res = await fetch('/api/license', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'activate',
          key: cleanKey,
          deviceId,
        }),
      });

      const data = await res.json();
      if (!res.ok || !data.valid) {
        setErrorMsg(data.message || 'رمز التفعيل غير صالح.');
        setSubmitting(false);
        return;
      }

      const nextState: StoredLicenseState = {
        key: data.license.key,
        clinicName: data.license.clinicName,
        doctorName: data.license.doctorName,
        tier: data.license.tier,
        expiresAt: data.license.expiresAt,
        verifiedAt: new Date().toISOString(),
      };

      localStorage.setItem(
        ACTIVE_LICENSE_STORAGE_KEY,
        JSON.stringify(nextState)
      );
      setActiveLicense(nextState);
    } catch {
      setErrorMsg('تعذر الاتصال بخادم التراخيص. تأكد من تشغيل السيرفر.');
    } finally {
      setSubmitting(false);
    }
  };

  if (checking) {
    return (
      <div
        dir="rtl"
        className="flex min-h-[70vh] items-center justify-center text-xs font-bold text-clinic-secondary"
      >
        جاري التحقق من ترخيص العيادة...
      </div>
    );
  }

  if (activeLicense) {
    return <>{children}</>;
  }

  return (
    <div
      dir="rtl"
      className="flex min-h-[82vh] items-center justify-center p-4"
    >
      <div className="w-full max-w-md space-y-5 rounded-3xl border border-clinic-border bg-clinic-card p-6 shadow-clinical">
        <div className="flex items-center gap-3">
          <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-teal-600 text-white shadow-sm">
            <ShieldCheck className="h-6 w-6" />
          </div>
          <div>
            <h1 className="text-base font-extrabold text-clinic-ink">
              تفعيل نظام LOGOS Clinic
            </h1>
            <p className="text-xs text-clinic-secondary">
              أدخل مفتاح الترخيص الخاص بعيادتك لبدء العمل
            </p>
          </div>
        </div>

        <form onSubmit={handleActivate} className="space-y-3.5">
          <div>
            <label className="mb-1.5 block text-xs font-bold text-clinic-ink">
              مفتاح التفعيل (License Key)
            </label>
            <div className="relative">
              <KeyRound className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-clinic-muted" />
              <input
                type="text"
                dir="ltr"
                value={keyInput}
                onChange={(e) => setKeyInput(e.target.value.toUpperCase())}
                placeholder="LOGOS-XXXX-XXXX-XXXX"
                className="logos-input w-full pr-9 text-center font-mono text-sm font-bold tracking-wider uppercase"
                autoFocus
              />
            </div>
          </div>

          {errorMsg && (
            <div className="flex items-center gap-2 rounded-xl border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-xs font-bold text-rose-600">
              <ShieldAlert className="h-4 w-4 shrink-0" />
              <span>{errorMsg}</span>
            </div>
          )}

          <button
            type="submit"
            disabled={submitting || !keyInput.trim()}
            className="flex w-full items-center justify-center gap-2 rounded-xl bg-teal-600 py-2.5 text-xs font-extrabold text-white shadow-sm transition hover:bg-teal-700 disabled:opacity-50"
          >
            <CheckCircle2 className="h-4 w-4" />
            <span>
              {submitting ? 'جاري التفعيل...' : 'تفعيل النسخة والدخول للعيادة'}
            </span>
          </button>
        </form>

        {/* زر تعبئة المفتاح التجريبي السريع */}
        <div className="rounded-2xl border border-teal-600/25 bg-teal-600/5 p-3 text-xs">
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1 font-bold text-teal-700 dark:text-teal-300">
              <Sparkles className="h-3.5 w-3.5" />
              <span>للتجربة الفورية:</span>
            </span>
            <button
              type="button"
              onClick={() => setKeyInput('LOGOS-DEMO-2026-PRO1')}
              className="rounded-lg bg-teal-600/15 px-2.5 py-1 font-mono text-[11px] font-bold text-teal-700 hover:bg-teal-600/25 dark:text-teal-300"
            >
              LOGOS-DEMO-2026-PRO1
            </button>
          </div>
        </div>

        <div className="border-t border-clinic-border pt-3 text-center">
          <Link
            href="/master-control"
            className="text-[11px] font-bold text-clinic-secondary hover:text-teal-600"
          >
            إصدار مفتاح جديد من لوحة تحكم المالك (Master Control) ←
          </Link>
        </div>
      </div>
    </div>
  );
}
