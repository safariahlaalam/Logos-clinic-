// src/components/onboarding/ClinicOnboardingModal.tsx
'use client';

import React, { useMemo, useState } from 'react';
import {
  Building2,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  KeyRound,
  Monitor,
  Moon,
  ShieldCheck,
  Sparkles,
  Stethoscope,
  Sun,
  UserCog,
  Users,
} from 'lucide-react';
import {
  ClinicSettings,
  DEFAULT_CLINIC_SETTINGS,
  SpecialtyId,
  ThemeMode,
  UiLanguage,
} from '@/types/logos';
import { SPECIALTIES_CONFIG } from '@/config/specialties';
import {
  saveActiveStaffSession,
  generateCryptographicRandomHex,
} from '@/lib/license-guard';

export type WorkspaceRole = 'doctor' | 'receptionist';

export interface ClinicRoleSecurityConfig {
  activeRole: WorkspaceRole;
  enableRoleSeparation: boolean;
  doctorPin?: string;
  receptionistPin?: string;
  receptionistName?: string;
  updatedAt: string;
}

export const CLINIC_ROLES_STORAGE_KEY = 'logos_clinic_roles_v1';

export function getStoredRoleConfig(): ClinicRoleSecurityConfig | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(CLINIC_ROLES_STORAGE_KEY);
    if (!raw) return null;
    return JSON.parse(raw) as ClinicRoleSecurityConfig;
  } catch {
    return null;
  }
}

export function saveStoredRoleConfig(config: ClinicRoleSecurityConfig): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(CLINIC_ROLES_STORAGE_KEY, JSON.stringify(config));
  } catch {
    // تجاهل في وضع التصفح الخاص
  }
}

interface ClinicOnboardingModalProps {
  initialSettings?: Partial<ClinicSettings>;
  isOpen: boolean;
  onComplete: (settings: ClinicSettings) => void;
  onRoleConfigured?: (roleConfig: ClinicRoleSecurityConfig) => void;
}

const IRAQI_CITIES = [
  'بغداد',
  'البصرة',
  'أربيل',
  'النجف الأشرف',
  'كربلاء المقدسة',
  'الموصل',
  'السليمانية',
  'كركوك',
  'الحلة (بابل)',
  'الناصرية',
  'العمارة',
  'بعقوبة',
  'الكوت',
  'الديوانية',
  'الرمادي',
  'تكريت',
  'دهوك',
  'السماوة',
];

const WEEK_DAYS = [
  { id: 6, label: 'السبت' },
  { id: 0, label: 'الأحد' },
  { id: 1, label: 'الاثنين' },
  { id: 2, label: 'الثلاثاء' },
  { id: 3, label: 'الأربعاء' },
  { id: 4, label: 'الخميس' },
  { id: 5, label: 'الجمعة' },
];

export default function ClinicOnboardingModal({
  initialSettings,
  isOpen,
  onComplete,
  onRoleConfigured,
}: ClinicOnboardingModalProps) {
  const [step, setStep] = useState<1 | 2 | 3 | 4>(1);

  const [clinicName, setClinicName] = useState(initialSettings?.clinicName || '');
  const [clinicNameEn, setClinicNameEn] = useState(initialSettings?.clinicNameEn || '');
  const [doctorName, setDoctorName] = useState(initialSettings?.doctorName || '');
  const [doctorNameEn, setDoctorNameEn] = useState(initialSettings?.doctorNameEn || '');
  const [doctorTitle, setDoctorTitle] = useState(
    initialSettings?.doctorTitle || 'أخصائي'
  );
  const [specialtyId, setSpecialtyId] = useState<SpecialtyId>(
    initialSettings?.specialtyId || 'dentistry'
  );
  const [phone, setPhone] = useState(initialSettings?.phone || '');
  const [whatsappPhone, setWhatsappPhone] = useState(
    initialSettings?.whatsappPhone || initialSettings?.phone || ''
  );
  const [city, setCity] = useState(initialSettings?.city || 'بغداد');
  const [address, setAddress] = useState(initialSettings?.address || '');
  const [currency, setCurrency] = useState<'IQD' | 'USD'>(
    initialSettings?.currency || 'IQD'
  );
  // كشفية موحدة واحدة فقط (بدون تقسيم مراجع جديد/قديم)
  const [consultationFee, setConsultationFee] = useState<number>(
    initialSettings?.consultationFee ?? 25000
  );

  const [workingDays, setWorkingDays] = useState<number[]>(
    initialSettings?.workingDays || [6, 0, 1, 2, 3, 4]
  );
  const [shiftStart, setShiftStart] = useState(initialSettings?.shiftStart || '15:00');
  const [shiftEnd, setShiftEnd] = useState(initialSettings?.shiftEnd || '21:00');
  const [slotDurationMinutes, setSlotDurationMinutes] = useState<number>(
    initialSettings?.slotDurationMinutes || 15
  );
  const [autoAttach3DToReport, setAutoAttach3DToReport] = useState<boolean>(
    initialSettings?.autoAttach3DToReport ?? true
  );
  const [whatsappBookingEnabled, setWhatsappBookingEnabled] = useState<boolean>(
    initialSettings?.whatsappBookingEnabled ?? true
  );
  const [copilotEnabled, setCopilotEnabled] = useState<boolean>(
    initialSettings?.copilotEnabled ?? true
  );
  const [themeMode, setThemeMode] = useState<ThemeMode>(
    initialSettings?.themeMode || 'system'
  );
  const [language, setLanguage] = useState<UiLanguage>(
    initialSettings?.language || 'ar'
  );

  // إعدادات فصل الأدوار (Phase 10)
  const existingRole = useMemo(() => getStoredRoleConfig(), []);
  const [enableRoleSeparation, setEnableRoleSeparation] = useState<boolean>(
    existingRole?.enableRoleSeparation ?? true
  );
  const [activeRole, setActiveRole] = useState<WorkspaceRole>(
    existingRole?.activeRole || 'doctor'
  );
  const [doctorPin, setDoctorPin] = useState<string>(existingRole?.doctorPin || '');
  const [receptionistPin, setReceptionistPin] = useState<string>(
    existingRole?.receptionistPin || ''
  );
  const [receptionistName, setReceptionistName] = useState<string>(
    existingRole?.receptionistName || ''
  );

  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const allSpecialties = useMemo(
    () => Object.values(SPECIALTIES_CONFIG),
    []
  );

  const selectedSpecialty = useMemo(
    () => SPECIALTIES_CONFIG[specialtyId] || allSpecialties[0],
    [specialtyId, allSpecialties]
  );

  if (!isOpen) return null;

  const toggleDay = (dayId: number) => {
    setWorkingDays((prev) =>
      prev.includes(dayId) ? prev.filter((d) => d !== dayId) : [...prev, dayId]
    );
  };

  const validateStep1 = (): boolean => {
    if (!clinicName.trim()) {
      setErrorMsg('يرجى إدخال اسم العيادة.');
      return false;
    }
    if (!doctorName.trim()) {
      setErrorMsg('يرجى إدخال اسم الطبيب.');
      return false;
    }
    if (!phone.trim() || phone.trim().length < 8) {
      setErrorMsg('يرجى إدخال رقم هاتف صحيح للعيادة.');
      return false;
    }
    if (!Number.isFinite(consultationFee) || consultationFee < 0) {
      setErrorMsg('يرجى إدخال قيمة صحيحة للكشفية الموحدة.');
      return false;
    }
    setErrorMsg(null);
    return true;
  };

  const validateStep3 = (): boolean => {
    if (enableRoleSeparation) {
      if (doctorPin && !/^\d{4,6}$/.test(doctorPin.trim())) {
        setErrorMsg('رمز الطبيب (PIN) يجب أن يتكون من 4 إلى 6 أرقام فقط.');
        return false;
      }
      if (receptionistPin && !/^\d{4,6}$/.test(receptionistPin.trim())) {
        setErrorMsg('رمز الاستقبال (PIN) يجب أن يتكون من 4 إلى 6 أرقام فقط.');
        return false;
      }
    }
    setErrorMsg(null);
    return true;
  };

  const handleNext = () => {
    if (step === 1 && !validateStep1()) return;
    if (step === 3 && !validateStep3()) return;
    if (step < 4) {
      setStep((s) => (s + 1) as 1 | 2 | 3 | 4);
    }
  };

  const handleBack = () => {
    setErrorMsg(null);
    if (step > 1) {
      setStep((s) => (s - 1) as 1 | 2 | 3 | 4);
    }
  };

  const handleFinish = () => {
    if (!validateStep1() || !validateStep3()) return;

    const isPediatrics = specialtyId === 'pediatrics';
    const finalSettings: ClinicSettings = {
      ...DEFAULT_CLINIC_SETTINGS,
      ...initialSettings,
      clinicName: clinicName.trim(),
      clinicNameAr: initialSettings?.clinicNameAr || clinicName.trim(),
      clinicNameEn: clinicNameEn.trim() || initialSettings?.clinicNameEn || '',
      doctorName: doctorName.trim(),
      doctorNameEn: doctorNameEn.trim() || initialSettings?.doctorNameEn || '',
      doctorTitle: doctorTitle.trim() || 'طبيب أخصائي',
      specialtyId,
      phone: phone.trim(),
      whatsappPhone: (whatsappPhone || phone).trim(),
      city,
      address: address.trim() || city,
      currency,
      consultationFee: Number(consultationFee) || 0,
      autoAttach3DToReport: isPediatrics ? false : autoAttach3DToReport,
      showHeaderOnPrint: true,
      whatsappBookingEnabled,
      workingDays: workingDays.length > 0 ? workingDays : [6, 0, 1, 2, 3, 4],
      shiftStart,
      shiftEnd,
      slotDurationMinutes,
      language,
      themeMode,
      copilotEnabled,
      copilotAutoSuggest: copilotEnabled,
      enablePediatricVisualEducation: isPediatrics,
    };

    const resolvedRole: WorkspaceRole = enableRoleSeparation ? activeRole : 'doctor';
    const roleConfig: ClinicRoleSecurityConfig = {
      activeRole: resolvedRole,
      enableRoleSeparation,
      doctorPin: enableRoleSeparation && doctorPin.trim() ? doctorPin.trim() : undefined,
      receptionistPin:
        enableRoleSeparation && receptionistPin.trim()
          ? receptionistPin.trim()
          : undefined,
      receptionistName: receptionistName.trim() || undefined,
      updatedAt: new Date().toISOString(),
    };

    saveStoredRoleConfig(roleConfig);
    saveActiveStaffSession({
      staffId:
        resolvedRole === 'doctor'
          ? `DOC-${generateCryptographicRandomHex(4)}`
          : `RCP-${generateCryptographicRandomHex(4)}`,
      staffName:
        resolvedRole === 'doctor'
          ? finalSettings.doctorName
          : roleConfig.receptionistName || 'موظف الاستقبال',
      role: resolvedRole,
      clinicId: `CLN-${generateCryptographicRandomHex(4)}`,
      clinicName: finalSettings.clinicName,
      specialtyId: finalSettings.specialtyId,
      sessionToken: `SES-${generateCryptographicRandomHex(12)}`,
      joinedAt: new Date().toISOString(),
    });

    onRoleConfigured?.(roleConfig);
    onComplete(finalSettings);
  };

  const stepLabels = [
    { num: 1, label: 'هوية العيادة والاختصاص' },
    { num: 2, label: 'الدوام والمساعد السريري' },
    { num: 3, label: 'الأدوار والصلاحيات' },
    { num: 4, label: 'المراجعة والانطلاق' },
  ] as const;

  return (
    <div
      dir="rtl"
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 backdrop-blur-md p-3 sm:p-4 overflow-y-auto"
    >
      <div className="w-full max-w-3xl rounded-2xl border border-border bg-surface text-ink shadow-2xl overflow-hidden my-auto">
        {/* Header */}
        <div className="bg-gradient-to-l from-brand/15 via-surface to-surface border-b border-border p-5 sm:p-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="h-12 w-12 rounded-2xl bg-brand/15 border border-brand/30 flex items-center justify-center text-brand">
                <Stethoscope className="w-6 h-6" />
              </div>
              <div>
                <h2 className="text-lg sm:text-xl font-extrabold text-ink">
                  تجهيز العيادة الذكية — LOGOS Clinic
                </h2>
                <p className="text-xs sm:text-sm text-ink-muted mt-0.5">
                  إعداد مرة واحدة يضبط الاختصاص، الوصفات، فصل الأدوار، والمساعد السريري
                </p>
              </div>
            </div>
            <div className="text-xs font-bold px-3 py-1.5 rounded-full bg-brand/10 border border-brand/25 text-brand">
              الخطوة {step} من 4
            </div>
          </div>

          {/* Stepper Bar */}
          <div className="mt-5 grid grid-cols-4 gap-2">
            {stepLabels.map((item) => {
              const isCompleted = step > item.num;
              const isCurrent = step === item.num;
              return (
                <div key={item.num} className="space-y-1.5">
                  <div
                    className={`h-1.5 rounded-full transition-all ${
                      isCompleted || isCurrent ? 'bg-brand' : 'bg-border'
                    }`}
                  />
                  <div
                    className={`text-[11px] font-semibold truncate ${
                      isCurrent
                        ? 'text-brand'
                        : isCompleted
                        ? 'text-ink'
                        : 'text-ink-muted'
                    }`}
                  >
                    {item.num}. {item.label}
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Body */}
        <div className="p-5 sm:p-6 max-h-[68vh] overflow-y-auto space-y-5 bg-canvas/40">
          {errorMsg && (
            <div className="rounded-xl border border-rose-500/35 bg-rose-500/10 px-4 py-3 text-sm font-semibold text-rose-700 dark:text-rose-300">
              {errorMsg}
            </div>
          )}

          {/* STEP 1: Identity, Specialty & Unified Fee */}
          {step === 1 && (
            <div className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-bold text-ink mb-1.5">
                    اسم العيادة / المركز (بالعربي) *
                  </label>
                  <input
                    type="text"
                    value={clinicName}
                    onChange={(e) => setClinicName(e.target.value)}
                    placeholder="مثال: عيادة الشفاء التخصصية"
                    className="logos-input w-full"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-ink mb-1.5">
                    Clinic Name (English - لترويسة الوصفة)
                  </label>
                  <input
                    type="text"
                    dir="ltr"
                    value={clinicNameEn}
                    onChange={(e) => setClinicNameEn(e.target.value)}
                    placeholder="Al-Shifa Specialty Clinic"
                    className="logos-input w-full"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label className="block text-xs font-bold text-ink mb-1.5">
                    اللقب المهني
                  </label>
                  <input
                    type="text"
                    value={doctorTitle}
                    onChange={(e) => setDoctorTitle(e.target.value)}
                    placeholder="أخصائي / استشاري"
                    className="logos-input w-full"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-ink mb-1.5">
                    اسم الطبيب (بالعربي) *
                  </label>
                  <input
                    type="text"
                    value={doctorName}
                    onChange={(e) => setDoctorName(e.target.value)}
                    placeholder="د. علي الحسيني"
                    className="logos-input w-full"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-ink mb-1.5">
                    Doctor Name (English)
                  </label>
                  <input
                    type="text"
                    dir="ltr"
                    value={doctorNameEn}
                    onChange={(e) => setDoctorNameEn(e.target.value)}
                    placeholder="Dr. Ali Al-Husseini"
                    className="logos-input w-full"
                  />
                </div>
              </div>

              {/* Specialty Picker */}
              <div>
                <label className="block text-xs font-bold text-ink mb-1.5">
                  الاختصاص الطبي الرئيسي * (يضبط القواميس السريرية والمجسمات تلقائياً)
                </label>
                <select
                  value={specialtyId}
                  onChange={(e) => setSpecialtyId(e.target.value as SpecialtyId)}
                  className="logos-input w-full"
                >
                  {allSpecialties.map((spec) => (
                    <option key={spec.id} value={spec.id}>
                      {spec.nameAr} — {spec.nameEn}
                    </option>
                  ))}
                </select>

                {/* Dynamic Specialty Capabilities Preview */}
                {selectedSpecialty && (
                  <div className="mt-2.5 rounded-xl bg-brand/5 border border-brand/20 p-3 flex flex-wrap items-center gap-2 text-xs">
                    <Sparkles className="w-4 h-4 text-brand shrink-0" />
                    <span className="font-bold text-ink">
                      سيُفعّل تلقائياً لاختصاص {selectedSpecialty.nameAr}:
                    </span>
                    {selectedSpecialty.enablePediatricsTools ? (
                      <span className="px-2.5 py-0.5 rounded-full bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 font-semibold">
                        مخططات النمو WHO + حاسبة الجرعات + بطاقات التثقيف البصري للأهل
                      </span>
                    ) : (
                      <span className="px-2.5 py-0.5 rounded-full bg-brand/15 text-brand font-semibold">
                        مجسم تشريحي 3D: {selectedSpecialty.primary3DModel}
                        {selectedSpecialty.secondary3DModel
                          ? ` + ${selectedSpecialty.secondary3DModel}`
                          : ''}
                      </span>
                    )}
                    {selectedSpecialty.enableBeforeAfterGallery && (
                      <span className="px-2.5 py-0.5 rounded-full bg-violet-500/15 text-violet-700 dark:text-violet-300 font-semibold">
                        معرض صور قبل وبعد + الليزر والحقن
                      </span>
                    )}
                  </div>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label className="block text-xs font-bold text-ink mb-1.5">
                    رقم هاتف العيادة *
                  </label>
                  <input
                    type="tel"
                    dir="ltr"
                    value={phone}
                    onChange={(e) => {
                      setPhone(e.target.value);
                      if (!whatsappPhone) setWhatsappPhone(e.target.value);
                    }}
                    placeholder="07701234567"
                    className="logos-input w-full text-right"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-ink mb-1.5">
                    رقم واتساب الحجوزات (QR)
                  </label>
                  <input
                    type="tel"
                    dir="ltr"
                    value={whatsappPhone}
                    onChange={(e) => setWhatsappPhone(e.target.value)}
                    placeholder="07701234567"
                    className="logos-input w-full text-right"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-ink mb-1.5">
                    المحافظة / المدينة
                  </label>
                  <select
                    value={city}
                    onChange={(e) => setCity(e.target.value)}
                    className="logos-input w-full"
                  >
                    {IRAQI_CITIES.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-ink mb-1.5">
                  العنوان التفصيلي (يظهر أسفل الوصفة والتقرير)
                </label>
                <input
                  type="text"
                  value={address}
                  onChange={(e) => setAddress(e.target.value)}
                  placeholder="مثال: الحارثية - شارع الكندي - مجمع الشفاء الطبي الطابق 2"
                  className="logos-input w-full"
                />
              </div>

              {/* Unified Consultation Fee */}
              <div className="rounded-xl border border-border bg-surface p-4">
                <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
                  <div>
                    <h4 className="text-sm font-extrabold text-ink">
                      الكشفية الموحدة للعيادة
                    </h4>
                    <p className="text-xs text-ink-muted">
                      كشفية واحدة موحدة (وزيارات قراءة التحاليل والأشعة لا تُحتسب ككشفية)
                    </p>
                  </div>
                  <div className="flex rounded-lg overflow-hidden border border-border">
                    <button
                      type="button"
                      onClick={() => {
                        setCurrency('IQD');
                        if (consultationFee < 1000) setConsultationFee(25000);
                      }}
                      className={`px-3 py-1.5 text-xs font-bold transition ${
                        currency === 'IQD'
                          ? 'bg-brand text-white'
                          : 'bg-canvas text-ink-muted hover:text-ink'
                      }`}
                    >
                      دينار عراقي (IQD)
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setCurrency('USD');
                        if (consultationFee > 500) setConsultationFee(20);
                      }}
                      className={`px-3 py-1.5 text-xs font-bold transition ${
                        currency === 'USD'
                          ? 'bg-brand text-white'
                          : 'bg-canvas text-ink-muted hover:text-ink'
                      }`}
                    >
                      دولار (USD)
                    </button>
                  </div>
                </div>
                <div className="relative">
                  <input
                    type="number"
                    min={0}
                    step={currency === 'IQD' ? 5000 : 5}
                    value={consultationFee}
                    onChange={(e) => setConsultationFee(Number(e.target.value))}
                    className="logos-input w-full text-base font-extrabold"
                  />
                  <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-xs font-bold text-ink-muted">
                    {currency === 'IQD' ? 'د.ع' : 'USD'}
                  </span>
                </div>
              </div>
            </div>
          )}

          {/* STEP 2: Schedule, Clinical Assistant & Appearance */}
          {step === 2 && (
            <div className="space-y-5">
              <div className="rounded-xl border border-border bg-surface p-4 space-y-4">
                <div>
                  <label className="block text-xs font-bold text-ink mb-2">
                    أيام عمل العيادة الأسبوعية
                  </label>
                  <div className="flex flex-wrap gap-2">
                    {WEEK_DAYS.map((day) => {
                      const active = workingDays.includes(day.id);
                      return (
                        <button
                          key={day.id}
                          type="button"
                          onClick={() => toggleDay(day.id)}
                          className={`px-3.5 py-2 rounded-xl text-xs font-bold border transition ${
                            active
                              ? 'bg-brand text-white border-brand shadow-xs'
                              : 'bg-canvas text-ink-muted border-border hover:border-brand/40'
                          }`}
                        >
                          {day.label}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  <div>
                    <label className="block text-xs font-bold text-ink mb-1.5">
                      <Clock className="w-3.5 h-3.5 inline ml-1 text-brand" />
                      بداية الدوام
                    </label>
                    <input
                      type="time"
                      value={shiftStart}
                      onChange={(e) => setShiftStart(e.target.value)}
                      className="logos-input w-full"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-ink mb-1.5">
                      <Clock className="w-3.5 h-3.5 inline ml-1 text-brand" />
                      نهاية الدوام
                    </label>
                    <input
                      type="time"
                      value={shiftEnd}
                      onChange={(e) => setShiftEnd(e.target.value)}
                      className="logos-input w-full"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-ink mb-1.5">
                      مدة المعاينة (دقيقة)
                    </label>
                    <select
                      value={slotDurationMinutes}
                      onChange={(e) => setSlotDurationMinutes(Number(e.target.value))}
                      className="logos-input w-full"
                    >
                      <option value={10}>10 دقائق</option>
                      <option value={15}>15 دقيقة (الموصى به)</option>
                      <option value={20}>20 دقيقة</option>
                      <option value={30}>30 دقيقة</option>
                      <option value={45}>45 دقيقة</option>
                    </select>
                  </div>
                </div>
              </div>

              {/* Clinical Assistant & Workflow Toggles */}
              <div className="space-y-2.5">
                <label className="flex items-start gap-3 p-3.5 rounded-xl bg-surface border border-border cursor-pointer hover:border-brand/40 transition">
                  <input
                    type="checkbox"
                    checked={copilotEnabled}
                    onChange={(e) => setCopilotEnabled(e.target.checked)}
                    className="mt-1 h-4 w-4 rounded accent-teal-700"
                  />
                  <div>
                    <div className="text-sm font-bold text-ink">
                      تفعيل المساعد السريري التفاعلي (LOGOS Clinical Assistant)
                    </div>
                    <div className="text-xs text-ink-muted mt-0.5">
                      فحص فوري للتداخلات الدوائية، الجرعات القاتلة، الحساسية، واقتراح التشخيص التفريقي والفحوصات.
                    </div>
                  </div>
                </label>

                {!selectedSpecialty?.enablePediatricsTools && (
                  <label className="flex items-start gap-3 p-3.5 rounded-xl bg-surface border border-border cursor-pointer hover:border-brand/40 transition">
                    <input
                      type="checkbox"
                      checked={autoAttach3DToReport}
                      onChange={(e) => setAutoAttach3DToReport(e.target.checked)}
                      className="mt-1 h-4 w-4 rounded accent-teal-700"
                    />
                    <div>
                      <div className="text-sm font-bold text-ink">
                        إرفاق لقطات ونقاط المجسم التشريحي 3D في التقرير الطبي
                      </div>
                      <div className="text-xs text-ink-muted mt-0.5">
                        يُظهر النقاط التشريحية المؤشرة للطبيب وللمريض في التقرير المطبوع (يمكن إخفاؤها من نافذة الطباعة).
                      </div>
                    </div>
                  </label>
                )}

                <label className="flex items-start gap-3 p-3.5 rounded-xl bg-surface border border-border cursor-pointer hover:border-brand/40 transition">
                  <input
                    type="checkbox"
                    checked={whatsappBookingEnabled}
                    onChange={(e) => setWhatsappBookingEnabled(e.target.checked)}
                    className="mt-1 h-4 w-4 rounded accent-teal-700"
                  />
                  <div>
                    <div className="text-sm font-bold text-ink">
                      تفعيل حجز ومتابعة المرضى عبر واتساب ورمز QR
                    </div>
                    <div className="text-xs text-ink-muted mt-0.5">
                      إرسال تأكيد الدور، التذكير بالموعد، ومشاركة الوصفة أو بطاقات التوعية للأهل بنقرة واحدة.
                    </div>
                  </div>
                </label>
              </div>

              {/* Theme & Language Preferences */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="rounded-xl border border-border bg-surface p-3.5">
                  <div className="text-xs font-bold text-ink mb-2">مظهر النظام</div>
                  <div className="grid grid-cols-3 gap-2">
                    {(
                      [
                        { id: 'light', label: 'نهاري', Icon: Sun },
                        { id: 'dark', label: 'ليلي', Icon: Moon },
                        { id: 'system', label: 'تلقائي', Icon: Monitor },
                      ] as const
                    ).map(({ id, label, Icon }) => (
                      <button
                        key={id}
                        type="button"
                        onClick={() => setThemeMode(id)}
                        className={`flex items-center justify-center gap-1.5 py-2 rounded-lg text-xs font-bold border transition ${
                          themeMode === id
                            ? 'bg-brand text-white border-brand'
                            : 'bg-canvas text-ink-muted border-border hover:text-ink'
                        }`}
                      >
                        <Icon className="w-3.5 h-3.5" />
                        {label}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="rounded-xl border border-border bg-surface p-3.5">
                  <div className="text-xs font-bold text-ink mb-2">لغة الواجهة الافتراضية</div>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => setLanguage('ar')}
                      className={`py-2 rounded-lg text-xs font-bold border transition ${
                        language === 'ar'
                          ? 'bg-brand text-white border-brand'
                          : 'bg-canvas text-ink-muted border-border hover:text-ink'
                      }`}
                    >
                      العربية (RTL)
                    </button>
                    <button
                      type="button"
                      onClick={() => setLanguage('en')}
                      className={`py-2 rounded-lg text-xs font-bold border transition ${
                        language === 'en'
                          ? 'bg-brand text-white border-brand'
                          : 'bg-canvas text-ink-muted border-border hover:text-ink'
                      }`}
                    >
                      English (LTR)
                    </button>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* STEP 3: Role Separation (Doctor vs Receptionist - Phase 10) */}
          {step === 3 && (
            <div className="space-y-4">
              <label className="flex items-start gap-3 p-4 rounded-xl bg-surface border border-border cursor-pointer">
                <input
                  type="checkbox"
                  checked={enableRoleSeparation}
                  onChange={(e) => setEnableRoleSeparation(e.target.checked)}
                  className="mt-1 h-4 w-4 rounded accent-teal-700"
                />
                <div>
                  <div className="text-sm font-extrabold text-ink flex items-center gap-2">
                    <UserCog className="w-4 h-4 text-brand" />
                    تفعيل فصل الأدوار بين الطبيب وموظف الاستقبال (Phase 10)
                  </div>
                  <div className="text-xs text-ink-muted mt-1 leading-relaxed">
                    يحمي خصوصية السجل السريري والأرباح الصافية؛ حيث يعمل موظف الاستقبال على الطابور والحجز وتسجيل المرضى فقط، بينما يمتلك الطبيب كامل الصلاحيات السريرية والمالية.
                  </div>
                </div>
              </label>

              {enableRoleSeparation && (
                <>
                  <div>
                    <div className="text-xs font-bold text-ink mb-2">
                      اختر الدور الافتراضي لهذا الجهاز الآن:
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <button
                        type="button"
                        onClick={() => setActiveRole('doctor')}
                        className={`text-right p-4 rounded-xl border-2 transition space-y-2 ${
                          activeRole === 'doctor'
                            ? 'border-brand bg-brand/5'
                            : 'border-border bg-surface hover:border-brand/40'
                        }`}
                      >
                        <div className="flex items-center justify-between">
                          <span className="font-extrabold text-sm text-ink flex items-center gap-2">
                            <Stethoscope className="w-4 h-4 text-brand" />
                            وضع الطبيب (Doctor)
                          </span>
                          {activeRole === 'doctor' && (
                            <CheckCircle2 className="w-4 h-4 text-brand" />
                          )}
                        </div>
                        <p className="text-xs text-ink-muted leading-relaxed">
                          صلاحية كاملة: المعاينة السريرية، الوصفات، المساعد الذكي، الـ 3D / طب الأطفال، التحليلات المالية، والإعدادات.
                        </p>
                      </button>

                      <button
                        type="button"
                        onClick={() => setActiveRole('receptionist')}
                        className={`text-right p-4 rounded-xl border-2 transition space-y-2 ${
                          activeRole === 'receptionist'
                            ? 'border-brand bg-brand/5'
                            : 'border-border bg-surface hover:border-brand/40'
                        }`}
                      >
                        <div className="flex items-center justify-between">
                          <span className="font-extrabold text-sm text-ink flex items-center gap-2">
                            <Users className="w-4 h-4 text-brand" />
                            وضع موظف الاستقبال (Reception)
                          </span>
                          {activeRole === 'receptionist' && (
                            <CheckCircle2 className="w-4 h-4 text-brand" />
                          )}
                        </div>
                        <p className="text-xs text-ink-muted leading-relaxed">
                          صلاحيات محددة: إدارة طابور الانتظار، تسجيل المرضى، تأكيد الحجوزات وواتساب، واستلام الكشفية الموحدة فقط.
                        </p>
                      </button>
                    </div>
                  </div>

                  {/* Optional Quick PINs */}
                  <div className="rounded-xl border border-border bg-surface p-4 space-y-3">
                    <div className="flex items-center gap-2 text-xs font-extrabold text-ink">
                      <KeyRound className="w-4 h-4 text-brand" />
                      رموز التبديل السريع بين الأدوار (اختياري — 4 إلى 6 أرقام)
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                      <div>
                        <label className="block text-[11px] font-bold text-ink-muted mb-1">
                          رمز PIN للطبيب (لحماية الملفات والمالية)
                        </label>
                        <input
                          type="password"
                          inputMode="numeric"
                          maxLength={6}
                          dir="ltr"
                          value={doctorPin}
                          onChange={(e) =>
                            setDoctorPin(e.target.value.replace(/\D/g, ''))
                          }
                          placeholder="مثال: 1234"
                          className="logos-input w-full text-center font-mono tracking-widest"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-bold text-ink-muted mb-1">
                          رمز PIN للاستقبال (اختياري)
                        </label>
                        <input
                          type="password"
                          inputMode="numeric"
                          maxLength={6}
                          dir="ltr"
                          value={receptionistPin}
                          onChange={(e) =>
                            setReceptionistPin(e.target.value.replace(/\D/g, ''))
                          }
                          placeholder="مثال: 0000"
                          className="logos-input w-full text-center font-mono tracking-widest"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-bold text-ink-muted mb-1">
                          اسم موظف الاستقبال (اختياري)
                        </label>
                        <input
                          type="text"
                          value={receptionistName}
                          onChange={(e) => setReceptionistName(e.target.value)}
                          placeholder="مثال: مريم"
                          className="logos-input w-full"
                        />
                      </div>
                    </div>
                  </div>
                </>
              )}
            </div>
          )}

          {/* STEP 4: Final Summary */}
          {step === 4 && (
            <div className="space-y-4">
              <div className="rounded-2xl border border-brand/25 bg-brand/5 p-5">
                <div className="flex items-center gap-3 mb-4">
                  <div className="h-10 w-10 rounded-xl bg-brand/15 text-brand flex items-center justify-center">
                    <Building2 className="w-5 h-5" />
                  </div>
                  <div>
                    <h3 className="text-base font-extrabold text-ink">{clinicName}</h3>
                    <p className="text-xs text-ink-muted">
                      {doctorTitle} {doctorName} — {selectedSpecialty?.nameAr}
                    </p>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                  <div className="rounded-xl bg-surface p-3 border border-border">
                    <span className="text-ink-muted block mb-1">الكشفية الموحدة</span>
                    <span className="text-ink font-extrabold text-sm">
                      {consultationFee.toLocaleString('en-US')}{' '}
                      {currency === 'IQD' ? 'د.ع' : 'USD'}
                    </span>
                  </div>
                  <div className="rounded-xl bg-surface p-3 border border-border">
                    <span className="text-ink-muted block mb-1">أوقات الدوام</span>
                    <span className="text-ink font-extrabold text-sm">
                      {shiftStart} — {shiftEnd} ({slotDurationMinutes} د/مريض)
                    </span>
                  </div>
                  <div className="rounded-xl bg-surface p-3 border border-border">
                    <span className="text-ink-muted block mb-1">الوحدة التخصصية المفعّلة</span>
                    <span className="text-brand font-bold">
                      {selectedSpecialty?.enablePediatricsTools
                        ? 'مخططات WHO + التثقيف البصري للأطفال'
                        : `المجسم التشريحي 3D (${selectedSpecialty?.primary3DModel})`}
                    </span>
                  </div>
                  <div className="rounded-xl bg-surface p-3 border border-border">
                    <span className="text-ink-muted block mb-1">الأدوار والحماية</span>
                    <span className="text-ink font-bold">
                      {enableRoleSeparation
                        ? `مفعّل — الدور الحالي: ${
                            activeRole === 'doctor' ? 'الطبيب' : 'الاستقبال'
                          }`
                        : 'وضع الطبيب المباشر (بدون فصل أدوار)'}
                    </span>
                  </div>
                </div>
              </div>

              <div className="flex items-start gap-2.5 text-xs text-ink-muted bg-surface border border-border rounded-xl p-3.5">
                <ShieldCheck className="w-4 h-4 text-brand shrink-0 mt-0.5" />
                <span>
                  جميع بيانات العيادة والمرضى والصور والوصفات محفوظة محلياً بأمان عالٍ على جهازك (Local-First IndexedDB) ويمكنك تعديل أي إعداد لاحقاً من صفحة الإعدادات.
                </span>
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="flex items-center justify-between border-t border-border bg-surface px-5 sm:px-6 py-4">
          {step > 1 ? (
            <button
              type="button"
              onClick={handleBack}
              className="flex items-center gap-1.5 px-4 py-2.5 rounded-xl text-sm font-bold text-ink bg-canvas border border-border hover:border-brand/40 transition"
            >
              <ChevronRight className="w-4 h-4" />
              السابق
            </button>
          ) : (
            <div />
          )}

          {step < 4 ? (
            <button
              type="button"
              onClick={handleNext}
              className="flex items-center gap-1.5 px-6 py-2.5 rounded-xl text-sm font-extrabold bg-brand hover:opacity-95 text-white shadow-sm transition"
            >
              التالي
              <ChevronLeft className="w-4 h-4" />
            </button>
          ) : (
            <button
              type="button"
              onClick={handleFinish}
              className="flex items-center gap-2 px-7 py-2.5 rounded-xl text-sm font-extrabold bg-brand hover:opacity-95 text-white shadow-sm transition"
            >
              <CheckCircle2 className="w-4 h-4" />
              حفظ الإعدادات وبدء العمل
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
