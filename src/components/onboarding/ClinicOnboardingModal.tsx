'use client';

import React, { useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  Building2,
  Check,
  Eye,
  EyeOff,
  ImagePlus,
  Palette,
  Stamp,
  Stethoscope,
  Trash2,
  X,
} from 'lucide-react';
import {
  SPECIALTIES_CONFIG,
  SPECIALTY_CATEGORIES,
  SpecialtyBlueprint,
  SpecialtyCategory,
} from '@/config/specialties';
import { ClinicBookingSettings } from '@/types/logos';

interface ClinicOnboardingModalProps {
  isOpen: boolean;
  initialSettings: ClinicBookingSettings;
  onSave: (updatedSettings: ClinicBookingSettings) => void;
  onClose?: () => void;
  isMandatory?: boolean;
}

const CALM_ACCENT_PRESETS = [
  { label: 'أخضر طبي هادئ', hex: '#236B58' },
  { label: 'أزرق قلبي عميق', hex: '#2C5282' },
  { label: 'أزرق فولاذي', hex: '#2B6CB0' },
  { label: 'تركواز سريري', hex: '#285E61' },
  { label: 'رمادي أردوازي', hex: '#334155' },
  { label: 'بنفسجي هادئ', hex: '#553C6E' },
];

const SPECIALTIES_LIST: SpecialtyBlueprint[] = Object.values(SPECIALTIES_CONFIG);

/**
 * تفريغ الخلفية البيضاء/الرمادية من صورة الختم وتحسين وضوح الحبر عبر Canvas
 */
function processStampImage(file: File, removeBg: boolean): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const maxDim = 520;
        let width = img.width;
        let height = img.height;

        if (width > maxDim || height > maxDim) {
          if (width > height) {
            height = Math.round((height * maxDim) / width);
            width = maxDim;
          } else {
            width = Math.round((width * maxDim) / height);
            height = maxDim;
          }
        }

        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(String(reader.result));
          return;
        }

        ctx.drawImage(img, 0, 0, width, height);

        if (removeBg) {
          const imageData = ctx.getImageData(0, 0, width, height);
          const data = imageData.data;

          for (let i = 0; i < data.length; i += 4) {
            const r = data[i];
            const g = data[i + 1];
            const b = data[i + 2];
            const luminance = 0.299 * r + 0.587 * g + 0.114 * b;

            if (luminance > 205) {
              // إزالة الخلفية الفاتحة بالكامل
              data[i + 3] = 0;
            } else if (luminance > 170) {
              // تنعيم الحواف حول حبر الختم
              const alphaRatio = (205 - luminance) / 35;
              data[i + 3] = Math.round(data[i + 3] * alphaRatio);
            } else {
              // تعزيز تباين حبر الختم ليظهر بوضوح عند الطباعة
              data[i] = Math.max(0, Math.round(r * 0.85));
              data[i + 1] = Math.max(0, Math.round(g * 0.85));
              data[i + 2] = Math.max(0, Math.round(b * 0.85));
            }
          }

          ctx.putImageData(imageData, 0, 0);
        }

        resolve(canvas.toDataURL('image/png'));
      };
      img.onerror = () => reject(new Error('تعذر قراءة صورة الختم'));
      img.src = String(reader.result);
    };
    reader.onerror = () => reject(new Error('فشل تحميل الملف'));
    reader.readAsDataURL(file);
  });
}

/**
 * تصغير شعار العيادة بهدوء للحفاظ على سرعة التخزين المحلي
 */
function resizeClinicLogo(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const maxDim = 360;
        let width = img.width;
        let height = img.height;

        if (width > maxDim || height > maxDim) {
          if (width > height) {
            height = Math.round((height * maxDim) / width);
            width = maxDim;
          } else {
            width = Math.round((width * maxDim) / height);
            height = maxDim;
          }
        }

        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(String(reader.result));
          return;
        }
        ctx.drawImage(img, 0, 0, width, height);
        resolve(canvas.toDataURL('image/png'));
      };
      img.onerror = () => reject(new Error('تعذر قراءة صورة الشعار'));
      img.src = String(reader.result);
    };
    reader.onerror = () => reject(new Error('فشل تحميل الملف'));
    reader.readAsDataURL(file);
  });
}

export default function ClinicOnboardingModal({
  isOpen,
  initialSettings,
  onSave,
  onClose,
  isMandatory = false,
}: ClinicOnboardingModalProps) {
  const [specialtyId, setSpecialtyId] = useState<string>(
    initialSettings.specialtyId || SPECIALTIES_LIST[0]?.id || 'internal_general'
  );
  const [clinicName, setClinicName] = useState<string>(initialSettings.clinicName || '');
  const [doctorName, setDoctorName] = useState<string>(initialSettings.doctorName || '');
  const [stampImageUrl, setStampImageUrl] = useState<string | undefined>(
    initialSettings.stampImageUrl
  );
  const [clinicLogoUrl, setClinicLogoUrl] = useState<string | undefined>(
    initialSettings.clinicLogoUrl
  );
  const [customAccentHex, setCustomAccentHex] = useState<string | undefined>(
    initialSettings.customAccentHex
  );
  const [showWatermark, setShowWatermark] = useState<boolean>(
    initialSettings.showAnatomicalWatermark !== false
  );
  const [autoCleanStampBg, setAutoCleanStampBg] = useState<boolean>(true);
  const [isProcessingImage, setIsProcessingImage] = useState<boolean>(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const stampInputRef = useRef<HTMLInputElement | null>(null);
  const logoInputRef = useRef<HTMLInputElement | null>(null);

  const selectedSpecialty = useMemo(
    () => SPECIALTIES_CONFIG[specialtyId] || SPECIALTIES_LIST[0],
    [specialtyId]
  );

  const activeAccentHex = customAccentHex || selectedSpecialty?.accentHex || '#236B58';

  if (!isOpen) return null;

  const handleSpecialtySelect = (nextId: string) => {
    setSpecialtyId(nextId);
    // إعادة اللون إلى اللون الافتراضي الهادئ للاختصاص الجديد ما لم يثبّت الطبيب لوناً مخصصاً
    setCustomAccentHex(undefined);
  };

  const handleStampFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setIsProcessingImage(true);
    setErrorMsg(null);
    try {
      const processed = await processStampImage(file, autoCleanStampBg);
      setStampImageUrl(processed);
    } catch {
      setErrorMsg('تعذر معالجة صورة الختم. يرجى اختيار صورة واضحة بصيغة PNG أو JPG.');
    } finally {
      setIsProcessingImage(false);
      e.target.value = '';
    }
  };

  const handleLogoFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setIsProcessingImage(true);
    setErrorMsg(null);
    try {
      const resized = await resizeClinicLogo(file);
      setClinicLogoUrl(resized);
    } catch {
      setErrorMsg('تعذر تحميل شعار العيادة. يرجى المحاولة بصورة أخرى.');
    } finally {
      setIsProcessingImage(false);
      e.target.value = '';
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!clinicName.trim()) {
      setErrorMsg('يرجى إدخال اسم العيادة للمتابعة.');
      return;
    }

    onSave({
      ...initialSettings,
      specialtyId,
      clinicName: clinicName.trim(),
      doctorName: doctorName.trim() || initialSettings.doctorName,
      stampImageUrl,
      clinicLogoUrl,
      customAccentHex,
      showAnatomicalWatermark: showWatermark,
      onboardingCompleted: true,
    });
  };

  return (
    <div
      dir="rtl"
      className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-zinc-950/60 p-4 backdrop-blur-sm"
    >
      <div className="my-auto w-full max-w-2xl overflow-hidden rounded-2xl border border-zinc-200 bg-white shadow-2xl dark:border-zinc-800 dark:bg-zinc-950">
        {/* شريط علوي هادئ بأسلوب Vercel */}
        <div className="flex items-center justify-between border-b border-zinc-200 px-6 py-4 dark:border-zinc-800">
          <div className="flex items-center gap-3">
            <div
              className="flex h-9 w-9 items-center justify-center rounded-xl text-white transition-colors"
              style={{ backgroundColor: activeAccentHex }}
            >
              <Stethoscope className="h-4 w-4" />
            </div>
            <div>
              <h2 className="text-base font-bold text-zinc-900 dark:text-zinc-50">
                تهيئة هوية العيادة والاختصاص
              </h2>
              <p className="text-xs text-zinc-500 dark:text-zinc-400">
                تُستخدم هذه البيانات لتخصيص واجهة العمل وترويسة الوصفات الطبية
              </p>
            </div>
          </div>

          {!isMandatory && onClose && (
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg p-1.5 text-zinc-400 transition hover:bg-zinc-100 hover:text-zinc-700 dark:hover:bg-zinc-900 dark:hover:text-zinc-200"
              aria-label="إغلاق"
            >
              <X className="h-4 w-4" />
            </button>
          )}
        </div>

        <form onSubmit={handleSubmit} className="space-y-5 p-6">
          {/* 1. اختيار الاختصاص الطبي */}
          <div className="space-y-1.5">
            <label className="flex items-center gap-1.5 text-xs font-semibold text-zinc-700 dark:text-zinc-300">
              <Stethoscope className="h-3.5 w-3.5 text-zinc-400" />
              <span>الاختصاص الطبي الرئيسي (يُفعّل الأدوات والثيم المناسب تلقائياً)</span>
            </label>
            <select
              value={specialtyId}
              onChange={(e) => handleSpecialtySelect(e.target.value)}
              className="w-full rounded-xl border border-zinc-200 bg-zinc-50/70 px-3.5 py-2.5 text-sm font-medium text-zinc-900 outline-none transition focus:border-zinc-900 focus:bg-white dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-100 dark:focus:border-zinc-600"
            >
              {(Object.entries(SPECIALTY_CATEGORIES) as Array<[SpecialtyCategory, string]>).map(
                ([catKey, catLabel]) => (
                  <optgroup key={catKey} label={catLabel}>
                    {SPECIALTIES_LIST.filter((s) => s.category === catKey).map((spec) => (
                      <option key={spec.id} value={spec.id}>
                        {spec.nameAr}
                      </option>
                    ))}
                  </optgroup>
                )
              )}
            </select>
          </div>

          {/* 2. اسم العيادة واسم الطبيب */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <label className="flex items-center gap-1.5 text-xs font-semibold text-zinc-700 dark:text-zinc-300">
                <Building2 className="h-3.5 w-3.5 text-zinc-400" />
                <span>اسم العيادة أو المركز *</span>
              </label>
              <input
                type="text"
                required
                value={clinicName}
                onChange={(e) => setClinicName(e.target.value)}
                placeholder="مثال: عيادة النور التخصصية"
                className="w-full rounded-xl border border-zinc-200 bg-zinc-50/70 px-3.5 py-2.5 text-sm text-zinc-900 outline-none transition focus:border-zinc-900 focus:bg-white dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-100"
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-zinc-700 dark:text-zinc-300">
                اسم الطبيب (كما يظهر في الوصفة)
              </label>
              <input
                type="text"
                value={doctorName}
                onChange={(e) => setDoctorName(e.target.value)}
                placeholder="مثال: د. أحمد الكاظمي"
                className="w-full rounded-xl border border-zinc-200 bg-zinc-50/70 px-3.5 py-2.5 text-sm text-zinc-900 outline-none transition focus:border-zinc-900 focus:bg-white dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-100"
              />
            </div>
          </div>

          {/* 3. ختم الطبيب وشعار العيادة الاختياري */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            {/* مربع رفع ختم الطبيب */}
            <div className="flex flex-col justify-between rounded-xl border border-zinc-200 bg-zinc-50/50 p-4 dark:border-zinc-800 dark:bg-zinc-900/50">
              <div>
                <div className="flex items-center justify-between">
                  <span className="flex items-center gap-1.5 text-xs font-bold text-zinc-800 dark:text-zinc-200">
                    <Stamp className="h-3.5 w-3.5" style={{ color: activeAccentHex }} />
                    <span>ختم الطبيب (Stamp)</span>
                  </span>
                  {stampImageUrl && (
                    <button
                      type="button"
                      onClick={() => setStampImageUrl(undefined)}
                      className="text-zinc-400 transition hover:text-rose-600"
                      title="إزالة الختم"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
                <p className="mt-1 text-[11px] text-zinc-500">
                  ارفع صورة الختم على ورقة بيضاء ليتم تفريغ خلفيتها تلقائياً للطباعة
                </p>
              </div>

              <div className="mt-3">
                {stampImageUrl ? (
                  <div className="flex items-center justify-between rounded-lg border border-zinc-200 bg-white p-2.5 dark:border-zinc-700">
                    <img
                      src={stampImageUrl}
                      alt="معاينة ختم الطبيب"
                      className="h-14 max-w-[140px] object-contain"
                    />
                    <button
                      type="button"
                      onClick={() => stampInputRef.current?.click()}
                      className="rounded-lg border border-zinc-200 px-2.5 py-1.5 text-[11px] font-semibold text-zinc-700 hover:bg-zinc-50"
                    >
                      تغيير الصورة
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    disabled={isProcessingImage}
                    onClick={() => stampInputRef.current?.click()}
                    className="flex w-full items-center justify-center gap-2 rounded-xl border border-dashed border-zinc-300 bg-white py-4 text-xs font-semibold text-zinc-700 transition hover:border-zinc-900 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-300"
                  >
                    <Stamp className="h-4 w-4 text-zinc-400" />
                    <span>اختيار صورة الختم من الجهاز</span>
                  </button>
                )}

                <label className="mt-2 flex cursor-pointer items-center gap-2 text-[11px] text-zinc-500">
                  <input
                    type="checkbox"
                    checked={autoCleanStampBg}
                    onChange={(e) => setAutoCleanStampBg(e.target.checked)}
                    className="h-3.5 w-3.5 rounded accent-zinc-900"
                  />
                  <span>تفريغ الخلفية البيضاء تلقائياً عند الرفع</span>
                </label>

                <input
                  ref={stampInputRef}
                  type="file"
                  accept="image/*"
                  onChange={handleStampFileChange}
                  className="hidden"
                />
              </div>
            </div>

            {/* مربع رفع شعار العيادة (اختياري) */}
            <div className="flex flex-col justify-between rounded-xl border border-zinc-200 bg-zinc-50/50 p-4 dark:border-zinc-800 dark:bg-zinc-900/50">
              <div>
                <div className="flex items-center justify-between">
                  <span className="flex items-center gap-1.5 text-xs font-bold text-zinc-800 dark:text-zinc-200">
                    <ImagePlus className="h-3.5 w-3.5" style={{ color: activeAccentHex }} />
                    <span>شعار العيادة (اختياري)</span>
                  </span>
                  {clinicLogoUrl && (
                    <button
                      type="button"
                      onClick={() => setClinicLogoUrl(undefined)}
                      className="text-zinc-400 transition hover:text-rose-600"
                      title="إزالة الشعار"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
                <p className="mt-1 text-[11px] text-zinc-500">
                  اختر شعاراً من الاستوديو أو اتركه فارغاً في حال عدم توفر شعار
                </p>
              </div>

              <div className="mt-3">
                {clinicLogoUrl ? (
                  <div className="flex items-center justify-between rounded-lg border border-zinc-200 bg-white p-2.5 dark:border-zinc-700 dark:bg-zinc-950">
                    <img
                      src={clinicLogoUrl}
                      alt="شعار العيادة"
                      className="h-14 max-w-[140px] object-contain"
                    />
                    <button
                      type="button"
                      onClick={() => logoInputRef.current?.click()}
                      className="rounded-lg border border-zinc-200 px-2.5 py-1.5 text-[11px] font-semibold text-zinc-700 hover:bg-zinc-50 dark:border-zinc-700 dark:text-zinc-300"
                    >
                      تغيير الشعار
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    disabled={isProcessingImage}
                    onClick={() => logoInputRef.current?.click()}
                    className="flex w-full items-center justify-center gap-2 rounded-xl border border-dashed border-zinc-300 bg-white py-4 text-xs font-semibold text-zinc-700 transition hover:border-zinc-900 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-300"
                  >
                    <ImagePlus className="h-4 w-4 text-zinc-400" />
                    <span>اختيار شعار من الاستوديو (تخطي إن لم يوجد)</span>
                  </button>
                )}

                <div className="mt-2 text-[11px] text-zinc-400">
                  يظهر في أعلى الوصفة الطبية المطبوعة
                </div>

                <input
                  ref={logoInputRef}
                  type="file"
                  accept="image/*"
                  onChange={handleLogoFileChange}
                  className="hidden"
                />
              </div>
            </div>
          </div>

          {/* 4. تخصيص اللون المريح للعين والخلفية التشريحية */}
          <div className="rounded-xl border border-zinc-200 bg-zinc-50/50 p-4 dark:border-zinc-800 dark:bg-zinc-900/50">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <Palette className="h-4 w-4 text-zinc-500" />
                <span className="text-xs font-bold text-zinc-800 dark:text-zinc-200">
                  لون الواجهة المريح للعين والخلفية التشريحية
                </span>
              </div>

              <button
                type="button"
                onClick={() => setShowWatermark((v) => !v)}
                className="flex items-center gap-1.5 rounded-lg border border-zinc-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-zinc-700 transition hover:bg-zinc-50 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-300"
              >
                {showWatermark ? (
                  <>
                    <Eye className="h-3.5 w-3.5" style={{ color: activeAccentHex }} />
                    <span>الخلفية التشريحية مفعّلة</span>
                  </>
                ) : (
                  <>
                    <EyeOff className="h-3.5 w-3.5 text-zinc-400" />
                    <span>الخلفية التشريحية مخفية</span>
                  </>
                )}
              </button>
            </div>

            <div className="mt-3 flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setCustomAccentHex(undefined)}
                className={`flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-[11px] font-semibold transition ${
                  !customAccentHex
                    ? 'border-zinc-900 bg-zinc-900 text-white dark:border-zinc-100 dark:bg-zinc-100 dark:text-zinc-900'
                    : 'border-zinc-200 bg-white text-zinc-600 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-300'
                }`}
              >
                <span
                  className="h-2.5 w-2.5 rounded-full"
                  style={{ backgroundColor: selectedSpecialty?.accentHex || '#236B58' }}
                />
                <span>افتراضي الاختصاص</span>
              </button>

              {CALM_ACCENT_PRESETS.map((preset) => {
                const isActive = customAccentHex === preset.hex;
                return (
                  <button
                    key={preset.hex}
                    type="button"
                    onClick={() => setCustomAccentHex(preset.hex)}
                    title={preset.label}
                    className={`flex h-7 w-7 items-center justify-center rounded-lg border transition ${
                      isActive
                        ? 'scale-105 border-zinc-900 ring-2 ring-zinc-900/20 dark:border-white'
                        : 'border-transparent opacity-85 hover:opacity-100'
                    }`}
                    style={{ backgroundColor: preset.hex }}
                  >
                    {isActive && <Check className="h-3.5 w-3.5 text-white" />}
                  </button>
                );
              })}
            </div>
          </div>

          {errorMsg && (
            <div className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-semibold text-rose-700 dark:border-rose-900/50 dark:bg-rose-950/40 dark:text-rose-300">
              {errorMsg}
            </div>
          )}

          {/* زر الحفظ والدخول */}
          <div className="flex items-center justify-end gap-2.5 border-t border-zinc-200 pt-4 dark:border-zinc-800">
            {!isMandatory && onClose && (
              <button
                type="button"
                onClick={onClose}
                className="rounded-xl px-4 py-2.5 text-xs font-semibold text-zinc-500 hover:bg-zinc-100 dark:hover:bg-zinc-900"
              >
                إلغاء
              </button>
            )}
            <button
              type="submit"
              style={{ backgroundColor: activeAccentHex }}
              className="flex items-center gap-2 rounded-xl px-5 py-2.5 text-xs font-bold text-white shadow-sm transition hover:opacity-95"
            >
              <span>حفظ الإعدادات والدخول لمساحة العمل</span>
              <ArrowLeft className="h-4 w-4" />
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
