'use client';

import React, { useMemo, useState } from 'react';
import {
  Activity,
  AlertCircle,
  Calendar,
  ChevronLeft,
  FileText,
  FlaskConical,
  History,
  Phone,
  Pill,
  RefreshCw,
  ScanLine,
  User,
  UserCheck,
  X,
  Zap,
} from 'lucide-react';
import { EmrPatientProfile, EmrVisitRecord } from '@/lib/emr-db';
import { MedicationItem, QueueItem } from '@/types/logos';

export interface ActivePatientDetails {
  fullName: string;
  phone: string;
  age: string;
  sex: 'male' | 'female';
  weightKg: string;
  heightCm: string;
  bloodType: string;
  allergies: string;
  chronicConditions: string;
}

interface PatientContextDrawerProps {
  patient: ActivePatientDetails;
  onChangePatient: (updated: ActivePatientDetails) => void;
  activeQueueItem: QueueItem | null;
  emrProfile?: EmrPatientProfile | null;
  pastVisits: EmrVisitRecord[];
  accentHex?: string;
  onRepeatMedications?: (meds: MedicationItem[]) => void;
}

export default function PatientContextDrawer({
  patient,
  onChangePatient,
  activeQueueItem,
  emrProfile,
  pastVisits,
  accentHex = '#236B58',
  onRepeatMedications,
}: PatientContextDrawerProps) {
  const [isDrawerOpen, setIsDrawerOpen] = useState(false);
  const [isEditingNameInline, setIsEditingNameInline] = useState(false);

  // حساب BMI تلقائياً فقط عند توفر الوزن والطول دون عرض حقول فارغة
  const calculatedBmi = useMemo(() => {
    const w = parseFloat(patient.weightKg || String(emrProfile?.weightKg || ''));
    const hCm = parseFloat(patient.heightCm || String(emrProfile?.heightCm || ''));
    if (!Number.isFinite(w) || !Number.isFinite(hCm) || w <= 0 || hCm <= 40) {
      return null;
    }
    const hM = hCm / 100;
    const bmi = w / (hM * hM);
    let category = 'طبيعي';
    if (bmi < 18.5) category = 'نقص وزن';
    else if (bmi >= 30) category = 'سمنة';
    else if (bmi >= 25) category = 'زيادة وزن';
    return { value: bmi.toFixed(1), category };
  }, [patient.weightKg, patient.heightCm, emrProfile]);

  const hasAllergyAlert = Boolean(
    (patient.allergies || emrProfile?.allergies || '').trim()
  );

  // تحديد شارة العودة التوضيحية للطبيب
  const returnBannerInfo = useMemo(() => {
    if (!activeQueueItem) return null;

    if (
      activeQueueItem.visitType === 'med-explanation' ||
      activeQueueItem.sentDestination === 'pharmacy'
    ) {
      return {
        label: 'عائد من الصيدلية — لتفسير طريقة أخذ الأدوية',
        icon: <Pill className="h-3.5 w-3.5" />,
        className:
          'border-[color-mix(in_srgb,var(--alert-success)_35%,transparent)] bg-[var(--alert-success-soft)] text-[var(--alert-success)] dark:border-[color-mix(in_srgb,var(--alert-success)_50%,transparent)] dark:text-[var(--alert-success)]',
      };
    }

    if (
      activeQueueItem.visitType === 'radiology-return' ||
      activeQueueItem.sentDestination === 'radiology'
    ) {
      return {
        label: 'عائد من مختبر الأشعة — لتفسير الأشعة / السونار',
        icon: <ScanLine className="h-3.5 w-3.5" />,
        className:
          'border-indigo-200 bg-indigo-50 text-indigo-800 dark:border-indigo-900/50 dark:bg-indigo-950/40 dark:text-indigo-300',
      };
    }

    if (
      activeQueueItem.visitType === 'lab-return' ||
      activeQueueItem.sentDestination === 'lab' ||
      activeQueueItem.isFreeReentry
    ) {
      return {
        label: 'عائد من المختبر — لتفسير التحاليل',
        icon: <FlaskConical className="h-3.5 w-3.5" />,
        className:
          'border-[color-mix(in_srgb,var(--alert-warning)_35%,transparent)] bg-[var(--alert-warning-soft)] text-[var(--alert-warning)] dark:border-[color-mix(in_srgb,var(--alert-warning)_50%,transparent)] dark:text-[var(--alert-warning)]',
      };
    }

    return null;
  }, [activeQueueItem]);

  const handleFieldChange = (field: keyof ActivePatientDetails, value: string) => {
    onChangePatient({
      ...patient,
      [field]: value,
    });
  };

  return (
    <>
      {/* ===================================================================== */}
      {/* 1. الشريط العلوي المختصر: يعرض اسم المريض وشارة عودته إن وجدت        */}
      {/* ===================================================================== */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[var(--clinic-border)] bg-white/95 px-4 py-3 shadow-xs backdrop-blur-xs dark:bg-zinc-900/95">
        <div className="flex flex-wrap items-center gap-3">
          {/* شارة رقم الدور إن كان المريض قادماً من الاستقبال */}
          {activeQueueItem && (
            <span
              className="inline-flex items-center rounded-lg px-2.5 py-1 text-xs font-extrabold text-white"
              style={{ backgroundColor: accentHex }}
            >
              #{activeQueueItem.ticketNumber}
            </span>
          )}

          {/* اسم المريض التفاعلي: الضغط عليه يفتح الملف الكامل عند الحاجة */}
          {patient.fullName.trim() && !isEditingNameInline ? (
            <button
              type="button"
              onClick={() => setIsDrawerOpen(true)}
              className="group flex items-center gap-2 rounded-xl px-2 py-1 text-right transition hover:bg-[var(--clinic-subtle)] dark:hover:bg-zinc-800"
              title="اضغط لعرض معلومات المريض وسجله المرضي الكامل"
            >
              <div
                className="flex h-8 w-8 items-center justify-center rounded-lg border border-[var(--clinic-border)] bg-[var(--clinic-subtle)]"
                style={{ color: accentHex }}
              >
                <UserCheck className="h-4 w-4" />
              </div>
              <div>
                <div className="flex items-center gap-1.5">
                  <span className="text-sm font-extrabold text-[var(--clinic-ink)] group-hover:underline">
                    {patient.fullName}
                  </span>
                  <ChevronLeft className="h-3.5 w-3.5 text-[var(--clinic-muted)] transition-transform group-hover:-translate-x-0.5" />
                </div>
                <span className="block text-[11px] text-[var(--clinic-muted)]">
                  اضغط على الاسم لفتح الملف والمعلومات الكاملة
                </span>
              </div>
            </button>
          ) : (
            <div className="flex items-center gap-2">
              <div className="flex h-8 w-8 items-center justify-center rounded-lg border border-[var(--clinic-border)] bg-[var(--clinic-subtle)] text-[var(--clinic-muted)]">
                <User className="h-4 w-4" />
              </div>
              <input
                type="text"
                value={patient.fullName}
                onChange={(e) => handleFieldChange('fullName', e.target.value)}
                onBlur={() => {
                  if (patient.fullName.trim()) setIsEditingNameInline(false);
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && patient.fullName.trim()) {
                    setIsEditingNameInline(false);
                  }
                }}
                placeholder="اكتب اسم المريض أو استدعه من الاستقبال..."
                className="w-64 rounded-lg border border-[var(--clinic-border)] bg-[var(--clinic-subtle)] px-3 py-1.5 text-sm font-bold text-[var(--clinic-ink)] outline-none transition focus:border-zinc-900 focus:bg-[var(--clinic-card)] sm:w-80"
              />
            </div>
          )}

          {/* تنبيه تحسس دوائي مختصر جداً فقط في حال وجود حساسية مسجلة */}
          {hasAllergyAlert && (
            <button
              type="button"
              onClick={() => setIsDrawerOpen(true)}
              className="inline-flex items-center gap-1 rounded-full border border-[color-mix(in_srgb,var(--alert-critical)_35%,transparent)] bg-[var(--alert-danger-soft)] px-2.5 py-0.5 text-[11px] font-bold text-[var(--alert-critical)] dark:border-[color-mix(in_srgb,var(--alert-critical)_50%,transparent)] dark:text-[var(--alert-critical)]"
            >
              <AlertCircle className="h-3 w-3" />
              <span>حساسية مسجلة</span>
            </button>
          )}

          {/* شارة توضح للطبيب أن المراجع الذاهب للمختبر / الأشعة / الصيدلية قد عاد */}
          {returnBannerInfo && (
            <span
              className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-[11px] font-extrabold ${returnBannerInfo.className}`}
            >
              {returnBannerInfo.icon}
              <span>{returnBannerInfo.label}</span>
            </span>
          )}

          {/* شارة الأولوية في حال فعّلها السكرتير */}
          {activeQueueItem?.hasPriority && (
            <span className="inline-flex items-center gap-1 rounded-full border border-[color-mix(in_srgb,var(--alert-warning)_35%,transparent)] bg-[var(--alert-warning-soft)] px-2.5 py-0.5 text-[11px] font-extrabold text-[var(--alert-warning)]">
              <Zap className="h-3 w-3" />
              <span>أولوية</span>
            </span>
          )}
        </div>

        {/* أزرار سريعة على يسار الشريط */}
        <div className="flex items-center gap-2">
          {patient.fullName.trim() && !isEditingNameInline && (
            <button
              type="button"
              onClick={() => setIsEditingNameInline(true)}
              className="rounded-lg border border-[var(--clinic-border)] px-2.5 py-1.5 text-[11px] font-semibold text-[var(--clinic-secondary)] transition hover:bg-[var(--clinic-subtle)] dark:hover:bg-zinc-800"
            >
              تعديل الاسم
            </button>
          )}

          <button
            type="button"
            onClick={() => setIsDrawerOpen(true)}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--clinic-border)] bg-[var(--clinic-subtle)] px-3 py-1.5 text-xs font-bold text-[var(--clinic-ink)] transition hover:bg-[var(--clinic-subtle)] dark:hover:bg-zinc-700"
          >
            <FileText className="h-3.5 w-3.5" style={{ color: accentHex }} />
            <span>ملف المريض</span>
            {pastVisits.length > 0 && (
              <span
                className="rounded-full px-1.5 py-0.2 text-[10px] font-extrabold text-white"
                style={{ backgroundColor: accentHex }}
              >
                {pastVisits.length}
              </span>
            )}
          </button>
        </div>
      </div>

      {/* ===================================================================== */}
      {/* 2. اللوحة الجانبية الكاملة عند الضغط على اسم المريض (Side Drawer)      */}
      {/* ===================================================================== */}
      {isDrawerOpen && (
        <div
          dir="rtl"
          className="glass-backdrop fixed inset-0 z-50 flex justify-end"
          onClick={() => setIsDrawerOpen(false)}
        >
          <aside
            className="flex h-full w-full max-w-lg flex-col border-r border-[var(--clinic-border)] bg-[var(--clinic-card)] shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            {/* ترويسة اللوحة الجانبية */}
            <div className="flex items-center justify-between border-b border-[var(--clinic-border)] px-6 py-4">
              <div className="flex items-center gap-2.5">
                <div
                  className="flex h-9 w-9 items-center justify-center rounded-xl text-white"
                  style={{ backgroundColor: accentHex }}
                >
                  <User className="h-4 w-4" />
                </div>
                <div>
                  <h3 className="text-sm font-extrabold text-[var(--clinic-ink)]">
                    {patient.fullName || 'بيانات المريض'}
                  </h3>
                  <p className="text-[11px] text-[var(--clinic-muted)]">
                    البيانات الديموغرافية، القياسات الحيوية، والسجل المرضي
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={() => setIsDrawerOpen(false)}
                className="rounded-lg p-1.5 text-[var(--clinic-muted)] transition hover:bg-[var(--clinic-subtle)] hover:text-[var(--clinic-secondary)] dark:hover:bg-zinc-900"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {/* محتوى اللوحة الجانبية القابل للتمرير */}
            <div className="flex-1 space-y-6 overflow-y-auto p-6">
              <section className="space-y-3">
                <h4 className="text-xs font-bold uppercase tracking-wider text-[var(--clinic-muted)]">
                  المعلومات الشخصية والقياسات (اختياري)
                </h4>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div className="sm:col-span-2">
                    <label className="mb-1 block text-xs font-semibold text-[var(--clinic-secondary)]">
                      الاسم الثلاثي
                    </label>
                    <input
                      type="text"
                      value={patient.fullName}
                      onChange={(e) => handleFieldChange('fullName', e.target.value)}
                      placeholder="الاسم الكامل للمريض"
                      className="w-full rounded-xl border border-[var(--clinic-border)] bg-[var(--clinic-subtle)] px-3 py-2 text-sm font-semibold outline-none focus:border-zinc-900 focus:bg-[var(--clinic-card)]"
                    />
                  </div>

                  <div>
                    <label className="mb-1 flex items-center gap-1 text-xs font-semibold text-[var(--clinic-secondary)]">
                      <Phone className="h-3 w-3" />
                      <span>رقم واتساب</span>
                    </label>
                    <input
                      type="tel"
                      dir="ltr"
                      value={patient.phone}
                      onChange={(e) => handleFieldChange('phone', e.target.value)}
                      placeholder="0770 000 0000"
                      className="w-full rounded-xl border border-[var(--clinic-border)] bg-[var(--clinic-subtle)] px-3 py-2 text-left text-sm outline-none focus:border-zinc-900 focus:bg-[var(--clinic-card)]"
                    />
                  </div>

                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="mb-1 block text-xs font-semibold text-[var(--clinic-secondary)]">
                        العمر
                      </label>
                      <input
                        type="text"
                        value={patient.age}
                        onChange={(e) => handleFieldChange('age', e.target.value)}
                        placeholder="سنة"
                        className="w-full rounded-xl border border-[var(--clinic-border)] bg-[var(--clinic-subtle)] px-3 py-2 text-sm outline-none focus:border-zinc-900 focus:bg-[var(--clinic-card)]"
                      />
                    </div>

                    <div>
                      <label className="mb-1 block text-xs font-semibold text-[var(--clinic-secondary)]">
                        الجنس
                      </label>
                      <select
                        value={patient.sex}
                        onChange={(e) =>
                          handleFieldChange('sex', e.target.value as 'male' | 'female')
                        }
                        className="w-full rounded-xl border border-[var(--clinic-border)] bg-[var(--clinic-subtle)] px-2.5 py-2 text-sm outline-none focus:border-zinc-900"
                      >
                        <option value="male">ذكر</option>
                        <option value="female">أنثى</option>
                      </select>
                    </div>
                  </div>

                  <div>
                    <label className="mb-1 block text-xs font-semibold text-[var(--clinic-secondary)]">
                      الوزن (kg)
                    </label>
                    <input
                      type="number"
                      dir="ltr"
                      value={patient.weightKg}
                      onChange={(e) => handleFieldChange('weightKg', e.target.value)}
                      placeholder="—"
                      className="w-full rounded-xl border border-[var(--clinic-border)] bg-[var(--clinic-subtle)] px-3 py-2 text-left text-sm outline-none focus:border-zinc-900 focus:bg-[var(--clinic-card)]"
                    />
                  </div>

                  <div>
                    <label className="mb-1 block text-xs font-semibold text-[var(--clinic-secondary)]">
                      الطول (cm)
                    </label>
                    <input
                      type="number"
                      dir="ltr"
                      value={patient.heightCm}
                      onChange={(e) => handleFieldChange('heightCm', e.target.value)}
                      placeholder="—"
                      className="w-full rounded-xl border border-[var(--clinic-border)] bg-[var(--clinic-subtle)] px-3 py-2 text-left text-sm outline-none focus:border-zinc-900 focus:bg-[var(--clinic-card)]"
                    />
                  </div>
                </div>

                {calculatedBmi && (
                  <div className="flex items-center justify-between rounded-xl border border-[var(--clinic-border)] bg-[var(--clinic-subtle)] px-3.5 py-2.5 text-xs">
                    <span className="flex items-center gap-1.5 font-semibold text-[var(--clinic-secondary)]">
                      <Activity className="h-3.5 w-3.5" style={{ color: accentHex }} />
                      <span>مؤشر كتلة الجسم (BMI)</span>
                    </span>
                    <span className="font-extrabold text-[var(--clinic-ink)]">
                      {calculatedBmi.value} kg/m² ({calculatedBmi.category})
                    </span>
                  </div>
                )}
              </section>

              <section className="space-y-3 border-t border-[var(--clinic-border)] pt-5">
                <h4 className="text-xs font-bold uppercase tracking-wider text-[var(--clinic-muted)]">
                  التاريخ المرضي والحساسية
                </h4>

                <div>
                  <label className="mb-1 block text-xs font-semibold text-[var(--alert-critical)]">
                    الحساسية الدوائية أو الغذائية
                  </label>
                  <input
                    type="text"
                    value={patient.allergies}
                    onChange={(e) => handleFieldChange('allergies', e.target.value)}
                    placeholder="لا يوجد / مثال: حساسية البنسلين..."
                    className="w-full rounded-xl border border-[var(--clinic-border)] bg-[var(--clinic-subtle)] px-3 py-2 text-sm outline-none focus:border-[color-mix(in_srgb,var(--alert-critical)_60%,transparent)] focus:bg-[var(--clinic-card)]"
                  />
                </div>

                <div>
                  <label className="mb-1 block text-xs font-semibold text-[var(--clinic-secondary)]">
                    الأمراض المزمنة والعمليات السابقة
                  </label>
                  <textarea
                    rows={2}
                    value={patient.chronicConditions}
                    onChange={(e) => handleFieldChange('chronicConditions', e.target.value)}
                    placeholder="ضغط، سكري، ربو، عمليات سابقة..."
                    className="w-full rounded-xl border border-[var(--clinic-border)] bg-[var(--clinic-subtle)] px-3 py-2 text-sm outline-none focus:border-zinc-900 focus:bg-[var(--clinic-card)]"
                  />
                </div>
              </section>

              <section className="space-y-3 border-t border-[var(--clinic-border)] pt-5">
                <div className="flex items-center justify-between">
                  <h4 className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-[var(--clinic-muted)]">
                    <History className="h-3.5 w-3.5" />
                    <span>سجل الزيارات السابقة ({pastVisits.length})</span>
                  </h4>
                </div>

                {pastVisits.length === 0 ? (
                  <div className="rounded-xl border border-dashed border-[var(--clinic-border)] p-5 text-center text-xs text-[var(--clinic-muted)]">
                    لا توجد زيارات سابقة مسجلة لهذا المريض في السجل المحلي.
                  </div>
                ) : (
                  <div className="space-y-3">
                    {pastVisits.map((visit) => (
                      <div
                        key={visit.id}
                        className="rounded-xl border border-[var(--clinic-border)] bg-[var(--clinic-subtle)] p-3.5 text-xs"
                      >
                        <div className="flex items-center justify-between">
                          <span className="font-bold text-[var(--clinic-ink)]">
                            {visit.prescription?.diagnosis || 'متابعة سريرية'}
                          </span>
                          <span className="flex items-center gap-1 text-[11px] text-[var(--clinic-muted)]">
                            <Calendar className="h-3 w-3" />
                            <span>{new Date(visit.createdAt).toLocaleDateString('ar-IQ')}</span>
                          </span>
                        </div>

                        {visit.prescription?.clinicalNotes && (
                          <p className="mt-1.5 text-[var(--clinic-secondary)]">
                            {visit.prescription.clinicalNotes}
                          </p>
                        )}

                        {visit.prescription?.medications?.length > 0 && (
                          <div className="mt-2.5 border-t border-[var(--clinic-border)] pt-2">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <span className="flex items-center gap-1 font-semibold text-[var(--clinic-secondary)]">
                                <Pill className="h-3 w-3" style={{ color: accentHex }} />
                                <span>
                                  {visit.prescription.medications.map((m) => m.drugName).join('، ')}
                                </span>
                              </span>

                              {onRepeatMedications && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    onRepeatMedications(
                                      visit.prescription.medications.map((m) => ({
                                        id: m.id,
                                        name: m.drugName,
                                        drugName: m.drugName,
                                        genericName: m.genericName,
                                        dosage: m.dosage,
                                        frequency: m.frequency,
                                        duration: m.duration,
                                        route: m.route,
                                        instructions: m.instructions,
                                      }))
                                    );
                                    setIsDrawerOpen(false);
                                  }}
                                  className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-bold text-white transition hover:opacity-90"
                                  style={{ backgroundColor: accentHex }}
                                >
                                  <RefreshCw className="h-3 w-3" />
                                  <span>تكرار الوصفة</span>
                                </button>
                              )}
                            </div>
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </section>
            </div>

            <div className="border-t border-[var(--clinic-border)] px-6 py-3.5">
              <button
                type="button"
                onClick={() => setIsDrawerOpen(false)}
                style={{ backgroundColor: accentHex }}
                className="w-full rounded-xl py-2.5 text-xs font-bold text-white transition hover:opacity-95"
              >
                تم — العودة إلى الكشف
              </button>
            </div>
          </aside>
        </div>
      )}
    </>
  );
}
