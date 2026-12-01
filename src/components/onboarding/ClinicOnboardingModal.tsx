'use client';

import React, { useState } from 'react';
import {
  Building2,
  Stethoscope,
  CheckCircle2,
  Sparkles,
  Phone,
  MapPin,
  Wallet,
} from 'lucide-react';
import { ClinicSettings, SpecialtyId } from '@/types/logos';
import { SPECIALTIES_CONFIG } from '@/config/specialties';

interface ClinicOnboardingModalProps {
  isOpen: boolean;
  initialSettings?: ClinicSettings;
  onComplete: (settings: ClinicSettings) => void;
}

export function ClinicOnboardingModal({
  isOpen,
  initialSettings,
  onComplete,
}: ClinicOnboardingModalProps) {
  const [clinicName, setClinicName] = useState(
    initialSettings?.clinicName || 'عيادة لوغوس التخصصية'
  );
  const [doctorTitle, setDoctorTitle] = useState(
    initialSettings?.doctorTitle || 'الدكتور'
  );
  const [doctorName, setDoctorName] = useState(initialSettings?.doctorName || '');
  const [specialtyId, setSpecialtyId] = useState<SpecialtyId>(
    initialSettings?.specialtyId || 'dentistry'
  );
  const [subSpecialty, setSubSpecialty] = useState(
    initialSettings?.subSpecialty || ''
  );
  const [phone, setPhone] = useState(initialSettings?.phone || '');
  const [city, setCity] = useState(initialSettings?.city || 'بغداد');
  const [address, setAddress] = useState(initialSettings?.address || '');
  const [currency, setCurrency] = useState<'IQD' | 'USD'>(
    initialSettings?.currency || 'IQD'
  );
  const [consultationFee, setConsultationFee] = useState<number>(
    initialSettings?.consultationFee ?? 25000
  );
  const [autoAttach3DToReport, setAutoAttach3DToReport] = useState<boolean>(
    initialSettings?.autoAttach3DToReport ?? false
  );

  if (!isOpen) return null;

  const selectedSpec = SPECIALTIES_CONFIG[specialtyId];

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!doctorName.trim()) return;

    const finalSettings: ClinicSettings = {
      clinicName: clinicName.trim() || 'عيادة لوغوس التخصصية',
      doctorName: doctorName.trim(),
      doctorTitle: doctorTitle.trim() || 'الدكتور',
      specialtyId,
      subSpecialty: subSpecialty.trim() || undefined,
      phone: phone.trim() || '07700000000',
      address: address.trim(),
      city: city.trim() || 'العراق',
      currency,
      consultationFee: Math.max(0, Number(consultationFee) || 0),
      autoAttach3DToReport,
      showHeaderOnPrint: initialSettings?.showHeaderOnPrint ?? true,
      whatsappBookingEnabled: initialSettings?.whatsappBookingEnabled ?? true,
      workingDays: initialSettings?.workingDays || [0, 1, 2, 3, 4, 6],
      shiftStart: initialSettings?.shiftStart || '15:00',
      shiftEnd: initialSettings?.shiftEnd || '21:00',
      slotDurationMinutes: initialSettings?.slotDurationMinutes || 15,
    };

    onComplete(finalSettings);
  };

  return (
    <div
      dir="rtl"
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 p-3 backdrop-blur-sm"
    >
      <div className="flex max-h-[93vh] w-full max-w-2xl flex-col overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-2xl">
        {/* Header */}
        <div className="bg-gradient-to-l from-teal-700 via-teal-800 to-slate-900 px-6 py-5 text-white">
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-white/15 text-lg font-black">
              L
            </div>
            <div>
              <h2 className="text-base font-extrabold">
                إعداد وتخصيص عيادتك في نظام Logos Clinic
              </h2>
              <p className="text-xs text-teal-100">
                سيتم ضبط القوالب الطبية، الإكمال التلقائي، والمجسمات التشريحية تلقائياً حسب اختصاصك
              </p>
            </div>
          </div>
        </div>

        {/* Form Body */}
        <form onSubmit={handleSubmit} className="flex-1 space-y-4 overflow-y-auto p-6">
          <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
            <div>
              <label className="mb-1 flex items-center gap-1.5 text-xs font-bold text-slate-700">
                <Building2 className="h-3.5 w-3.5 text-teal-600" />
                <span>اسم العيادة / المركز الطبي *</span>
              </label>
              <input
                type="text"
                required
                value={clinicName}
                onChange={(e) => setClinicName(e.target.value)}
                placeholder="مثلاً: عيادة النور التخصصية"
                className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-xs font-semibold text-slate-900 focus:border-teal-600 focus:outline-none"
              />
            </div>

            <div className="grid grid-cols-3 gap-2">
              <div>
                <label className="mb-1 block text-xs font-bold text-slate-700">اللقب</label>
                <select
                  value={doctorTitle}
                  onChange={(e) => setDoctorTitle(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 bg-white px-2 py-2.5 text-xs font-semibold"
                >
                  <option value="الدكتور">الدكتور</option>
                  <option value="الدكتورة">الدكتورة</option>
                  <option value="أ.د.">أ.د.</option>
                  <option value="أ.م.د.">أ.م.د.</option>
                </select>
              </div>
              <div className="col-span-2">
                <label className="mb-1 block text-xs font-bold text-slate-700">
                  اسم الطبيب الكامل *
                </label>
                <input
                  type="text"
                  required
                  value={doctorName}
                  onChange={(e) => setDoctorName(e.target.value)}
                  placeholder="اكتب اسمك الكامل..."
                  className="w-full rounded-xl border border-slate-200 px-3 py-2.5 text-xs font-semibold text-slate-900 focus:border-teal-600 focus:outline-none"
                />
              </div>
            </div>
          </div>

          {/* اختيار الاختصاص الطبي */}
          <div className="rounded-2xl border border-teal-200 bg-teal-50/40 p-4 space-y-2.5">
            <label className="flex items-center gap-1.5 text-xs font-bold text-teal-950">
              <Stethoscope className="h-4 w-4 text-teal-600" />
              <span>الاختصاص الطبي الدقيق *</span>
            </label>
            <select
              value={specialtyId}
              onChange={(e) => setSpecialtyId(e.target.value as SpecialtyId)}
              className="w-full rounded-xl border border-teal-300 bg-white px-3.5 py-2.5 text-xs font-bold text-slate-900 focus:border-teal-600 focus:outline-none"
            >
              {Object.values(SPECIALTIES_CONFIG).map((sp) => (
                <option key={sp.id} value={sp.id}>
                  {sp.nameAr} — {sp.nameEn}
                </option>
              ))}
            </select>

            {selectedSpec && (
              <div className="flex flex-wrap items-center gap-2 pt-1 text-[11px] text-teal-900">
                <Sparkles className="h-3.5 w-3.5 text-teal-600" />
                <span>المزايا المفعّلة تلقائياً:</span>
                {selectedSpec.primary3DModel !== 'none' && (
                  <span className="rounded-md bg-white px-2 py-0.5 font-semibold shadow-2xs">
                    مجسم تشريحي 3D مخصص
                  </span>
                )}
                {selectedSpec.enableBeforeAfterGallery && (
                  <span className="rounded-md bg-purple-100 px-2 py-0.5 font-semibold text-purple-900">
                    معرض صور (قبل وبعد) + الليزر والحقن
                  </span>
                )}
                {selectedSpec.enablePediatricsTools && (
                  <span className="rounded-md bg-emerald-100 px-2 py-0.5 font-semibold text-emerald-900">
                    حاسبة الجرعات بالوزن + مخطط النمو واللقاحات
                  </span>
                )}
              </div>
            )}
          </div>

          {/* الكشفية الموحدة الواحدة فقط والعملة */}
          <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-3">
            <div>
              <label className="mb-1 flex items-center gap-1 text-xs font-bold text-slate-700">
                <Wallet className="h-3.5 w-3.5 text-teal-600" />
                <span>مبلغ الكشفية الموحدة</span>
              </label>
              <input
                type="number"
                min={0}
                step={1000}
                value={consultationFee}
                onChange={(e) => setConsultationFee(Math.max(0, Number(e.target.value)))}
                className="w-full rounded-xl border border-slate-200 px-3 py-2.5 text-xs font-black text-teal-800"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-bold text-slate-700">العملة</label>
              <select
                value={currency}
                onChange={(e) => setCurrency(e.target.value as 'IQD' | 'USD')}
                className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-xs font-semibold"
              >
                <option value="IQD">دينار عراقي (IQD)</option>
                <option value="USD">دولار أمريكي (USD)</option>
              </select>
            </div>

            <div>
              <label className="mb-1 flex items-center gap-1 text-xs font-bold text-slate-700">
                <Phone className="h-3.5 w-3.5 text-slate-400" />
                <span>هاتف العيادة</span>
              </label>
              <input
                type="text"
                dir="ltr"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="0770..."
                className="w-full rounded-xl border border-slate-200 px-3 py-2.5 text-xs"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-bold text-slate-700">المحافظة</label>
              <input
                type="text"
                value={city}
                onChange={(e) => setCity(e.target.value)}
                placeholder="بغداد، ديالى، أربيل، البصرة..."
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
              />
            </div>

            <div>
              <label className="mb-1 flex items-center gap-1 text-xs font-bold text-slate-700">
                <MapPin className="h-3.5 w-3.5 text-slate-400" />
                <span>العنوان الدقيق للعيادة</span>
              </label>
              <input
                type="text"
                value={address}
                onChange={(e) => setAddress(e.target.value)}
                placeholder="الشارع / المجمع الطبي..."
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
              />
            </div>
          </div>

          {/* خيار الإرفاق التلقائي للـ 3D بالتقرير */}
          <label className="flex cursor-pointer items-center justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50 p-3">
            <div>
              <div className="text-xs font-bold text-slate-800">
                إضافة نقاط ولقطات المجسم ثلاثي الأبعاد (3D) إلى التقرير الطبي تلقائياً
              </div>
              <p className="text-[11px] text-slate-500">
                يمكنك تغيير هذا الخيار لاحقاً من الإعدادات في أي وقت
              </p>
            </div>
            <input
              type="checkbox"
              checked={autoAttach3DToReport}
              onChange={(e) => setAutoAttach3DToReport(e.target.checked)}
              className="h-4 w-4 accent-teal-600"
            />
          </label>

          <button
            type="submit"
            className="flex w-full items-center justify-center gap-2 rounded-2xl bg-teal-600 py-3 text-xs font-extrabold text-white shadow-md transition hover:bg-teal-700"
          >
            <CheckCircle2 className="h-4 w-4" />
            <span>حفظ البيانات والدخول إلى العيادة</span>
          </button>
        </form>
      </div>
    </div>
  );
}
