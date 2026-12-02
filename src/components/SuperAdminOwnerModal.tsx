'use client';

import React, { useState } from 'react';
import { ShieldCheck, KeyRound, Lock, Unlock, X, ExternalLink, AlertCircle, CheckCircle2 } from 'lucide-react';
import { SPECIALTIES_LIST, SpecialtyKey } from '@/config/specialties';

export interface SuperAdminOwnerModalProps {
  isOpen: boolean;
  onClose: () => void;
  currentLicenseKey?: string;
  currentSpecialty?: SpecialtyKey;
  onUpdateLicense?: (payload: {
    licenseKey: string;
    clinicName: string;
    specialty: SpecialtyKey;
    isActive: boolean;
  }) => void;
}

const OWNER_MASTER_PIN = process.env.NEXT_PUBLIC_OWNER_PIN || '202600';

export function SuperAdminOwnerModal({
  isOpen,
  onClose,
  currentLicenseKey = '',
  currentSpecialty = 'general',
  onUpdateLicense,
}: SuperAdminOwnerModalProps) {
  const [pinInput, setPinInput] = useState('');
  const [isUnlocked, setIsUnlocked] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const [clinicName, setClinicName] = useState('LOGOS Clinic');
  const [licenseKey, setLicenseKey] = useState(currentLicenseKey || 'LOGOS-PRO-2026-IQ');
  const [selectedSpecialty, setSelectedSpecialty] = useState<SpecialtyKey>(currentSpecialty);
  const [isActive, setIsActive] = useState(true);

  if (!isOpen) return null;

  const handleUnlock = (e: React.FormEvent) => {
    e.preventDefault();
    if (pinInput.trim() === OWNER_MASTER_PIN) {
      setIsUnlocked(true);
      setError(null);
    } else {
      setError('رمز التحقق غير صحيح. يرجى إدخال رمز المالك المعتمد.');
    }
  };

  const handleSave = () => {
    const cleanKey = licenseKey.trim();
    if (!cleanKey) {
      setError('يرجى إدخال مفتاح الترخيص.');
      return;
    }

    if (typeof window !== 'undefined') {
      localStorage.setItem(
        'logos_clinic_license',
        JSON.stringify({
          licenseKey: cleanKey,
          clinicName: clinicName.trim() || 'LOGOS Clinic',
          specialty: selectedSpecialty,
          isActive,
          updatedAt: new Date().toISOString(),
        })
      );
    }

    onUpdateLicense?.({
      licenseKey: cleanKey,
      clinicName: clinicName.trim() || 'LOGOS Clinic',
      specialty: selectedSpecialty,
      isActive,
    });

    setError(null);
    setSuccessMsg('تم تحديث إعدادات الترخيص والتخصص بنجاح.');
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 backdrop-blur-sm p-4"
      dir="rtl"
    >
      <div className="w-full max-w-lg rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 bg-slate-900 text-white">
          <div className="flex items-center gap-2.5">
            <ShieldCheck className="w-5 h-5 text-emerald-400" />
            <h2 className="text-base font-bold">لوحة تحكم المالك (Super Admin)</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition"
            aria-label="إغلاق"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <div className="p-6">
          {!isUnlocked ? (
            <form onSubmit={handleUnlock} className="space-y-4">
              <div className="flex items-center gap-3 p-3.5 rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800/50 text-amber-800 dark:text-amber-300 text-sm">
                <Lock className="w-5 h-5 shrink-0" />
                <span>هذه المنطقة محمية ومخصصة لمالك النظام لإدارة التراخيص والتخصصات.</span>
              </div>

              <div>
                <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                  رمز الدخول السري (Owner PIN)
                </label>
                <div className="relative">
                  <KeyRound className="w-4 h-4 text-slate-400 absolute right-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="password"
                    value={pinInput}
                    onChange={(e) => setPinInput(e.target.value)}
                    placeholder="أدخل رمز المالك..."
                    className="w-full pr-10 pl-4 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white focus:ring-2 focus:ring-emerald-500 outline-none"
                    autoFocus
                  />
                </div>
              </div>

              {error && (
                <div className="flex items-center gap-2 text-sm text-red-600 dark:text-red-400">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>{error}</span>
                </div>
              )}

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={onClose}
                  className="px-4 py-2 rounded-xl border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300 text-sm hover:bg-slate-50 dark:hover:bg-slate-800"
                >
                  إلغاء
                </button>
                <button
                  type="submit"
                  className="flex items-center gap-2 px-5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-semibold transition"
                >
                  <Unlock className="w-4 h-4" />
                  فتح الصلاحيات
                </button>
              </div>
            </form>
          ) : (
            <div className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">
                  اسم العيادة / المركز الطبي
                </label>
                <input
                  type="text"
                  value={clinicName}
                  onChange={(e) => setClinicName(e.target.value)}
                  className="w-full px-3.5 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white text-sm"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">
                  مفتاح الترخيص (License Key)
                </label>
                <input
                  type="text"
                  value={licenseKey}
                  onChange={(e) => setLicenseKey(e.target.value)}
                  dir="ltr"
                  className="w-full px-3.5 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white font-mono text-sm"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">
                  التخصص الافتراضي للعيادة
                </label>
                <select
                  value={selectedSpecialty}
                  onChange={(e) => setSelectedSpecialty(e.target.value as SpecialtyKey)}
                  className="w-full px-3.5 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white text-sm"
                >
                  {SPECIALTIES_LIST.map((sp) => (
                    <option key={sp.id} value={sp.id}>
                      {sp.nameAr} — {sp.nameEn}
                    </option>
                  ))}
                </select>
              </div>

              <label className="flex items-center justify-between p-3 rounded-xl border border-slate-200 dark:border-slate-800 cursor-pointer">
                <span className="text-sm font-medium text-slate-700 dark:text-slate-300">
                  حالة تفعيل الاشتراك
                </span>
                <input
                  type="checkbox"
                  checked={isActive}
                  onChange={(e) => setIsActive(e.target.checked)}
                  className="w-4 h-4 accent-emerald-600"
                />
              </label>

              {error && (
                <div className="flex items-center gap-2 text-sm text-red-600 dark:text-red-400">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>{error}</span>
                </div>
              )}

              {successMsg && (
                <div className="flex items-center gap-2 text-sm text-emerald-600 dark:text-emerald-400">
                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                  <span>{successMsg}</span>
                </div>
              )}

              <div className="flex items-center justify-between pt-3 border-t border-slate-200 dark:border-slate-800">
                <a
                  href="/super-admin"
                  className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 dark:text-slate-400 hover:text-emerald-600"
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                  فتح صفحة الإدارة الكاملة
                </a>

                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={onClose}
                    className="px-4 py-2 rounded-xl border border-slate-300 dark:border-slate-700 text-sm text-slate-700 dark:text-slate-300"
                  >
                    إغلاق
                  </button>
                  <button
                    type="button"
                    onClick={handleSave}
                    className="px-5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-semibold transition"
                  >
                    حفظ التغييرات
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

export default SuperAdminOwnerModal;
