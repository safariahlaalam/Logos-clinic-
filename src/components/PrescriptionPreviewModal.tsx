'use client';

import React from 'react';
import {
  Calendar,
  CheckCircle2,
  FileText,
  FlaskConical,
  MessageCircle,
  Printer,
  User,
  X,
} from 'lucide-react';
import {
  ClinicBookingSettings,
  DentalToothRecord,
  MedicationItem,
  NextSessionPlan,
  SurgicalSiteMark,
} from '@/types/logos';

interface PrescriptionPreviewModalProps {
  isOpen: boolean;
  onClose: () => void;
  clinicSettings: ClinicBookingSettings;
  specialtyNameAr: string;
  accentHex?: string;
  patientName: string;
  patientAge?: string;
  patientSex?: 'male' | 'female';
  patientPhone?: string;
  diagnosis: string;
  clinicalNotes: string;
  medications: MedicationItem[];
  requestedLabs?: string[];
  dentalRecords?: DentalToothRecord[];
  surgicalMarks?: SurgicalSiteMark[];
  nextSession?: NextSessionPlan;
  followUpDays?: number;
  onConfirmAndSave?: () => void;
}

export default function PrescriptionPreviewModal({
  isOpen,
  onClose,
  clinicSettings,
  specialtyNameAr,
  accentHex = '#236B58',
  patientName,
  patientAge,
  patientSex,
  patientPhone,
  diagnosis,
  clinicalNotes,
  medications,
  requestedLabs = [],
  dentalRecords = [],
  surgicalMarks = [],
  nextSession,
  followUpDays,
  onConfirmAndSave,
}: PrescriptionPreviewModalProps) {
  if (!isOpen) return null;

  const todayFormatted = new Date().toLocaleDateString('ar-IQ', {
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  });

  const handlePrint = () => {
    window.print();
  };

  const handleShareWhatsApp = () => {
    const lines: string[] = [];
    lines.push(`*${clinicSettings.clinicName || 'العيادة التخصصية'}*`);
    if (clinicSettings.doctorName) {
      lines.push(`${clinicSettings.doctorName} — ${specialtyNameAr}`);
    }
    lines.push(`التاريخ: ${todayFormatted}`);
    lines.push(`المراجع: *${patientName || 'مراجع'}*`);
    lines.push('------------------------');

    if (diagnosis.trim()) {
      lines.push(`*التشخيص:* ${diagnosis.trim()}`);
    }

    if (dentalRecords.length > 0) {
      lines.push('*إجراءات الأسنان:*');
      dentalRecords.forEach((rec) => {
        lines.push(`• السن #${rec.fdiNumber}: ${rec.procedureLabelAr}`);
      });
    }

    if (medications.length > 0) {
      lines.push('*العلاج الموصوف (Rx):*');
      medications.forEach((med, idx) => {
        lines.push(
          `${idx + 1}. ${med.name} (${med.dosage}) — ${med.frequency} لمدة ${med.duration}`
        );
      });
    }

    if (requestedLabs.length > 0) {
      lines.push(`*الفحوصات المطلوبة:* ${requestedLabs.join('، ')}`);
    }

    if (nextSession?.procedureSummary?.trim()) {
      lines.push(`*الجلسة القادمة:* ${nextSession.procedureSummary.trim()}`);
    } else if (followUpDays && followUpDays > 0) {
      lines.push(`*موعد المراجعة:* بعد ${followUpDays} أيام`);
    }

    const encodedText = encodeURIComponent(lines.join('\n'));
    const cleanPhone = (patientPhone || '').replace(/\D/g, '');
    const waUrl = cleanPhone
      ? `https://wa.me/${cleanPhone.startsWith('0') ? `964${cleanPhone.slice(1)}` : cleanPhone}?text=${encodedText}`
      : `https://api.whatsapp.com/send?text=${encodedText}`;

    window.open(waUrl, '_blank', 'noopener,noreferrer');
  };

  return (
    <div
      dir="rtl"
      className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-zinc-950/65 p-4 backdrop-blur-xs print:static print:bg-white print:p-0"
      onClick={onClose}
    >
      <div
        className="my-auto flex w-full max-w-3xl flex-col overflow-hidden rounded-2xl border border-zinc-200 bg-white shadow-2xl dark:border-zinc-800 dark:bg-zinc-950 print:max-w-none print:rounded-none print:border-none print:shadow-none"
        onClick={(e) => e.stopPropagation()}
      >
        {/* شريط الأدوات العلوي (يُخفى تلقائياً عند الطباعة) */}
        <div className="no-print flex flex-wrap items-center justify-between gap-3 border-b border-zinc-200 bg-zinc-50 px-6 py-3.5 dark:border-zinc-800 dark:bg-zinc-900">
          <div className="flex items-center gap-2">
            <FileText className="h-4 w-4" style={{ color: accentHex }} />
            <span className="text-xs font-extrabold text-zinc-900 dark:text-zinc-50">
              معاينة الوصفة الطبية والطباعة
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {onConfirmAndSave && (
              <button
                type="button"
                onClick={onConfirmAndSave}
                className="inline-flex items-center gap-1.5 rounded-xl border border-zinc-200 bg-white px-3 py-2 text-xs font-bold text-zinc-800 transition hover:bg-zinc-100 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-100"
              >
                <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
                <span>حفظ في السجل وإنهاء الزيارة</span>
              </button>
            )}

            <button
              type="button"
              onClick={handleShareWhatsApp}
              className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2 text-xs font-bold text-emerald-800 transition hover:bg-emerald-100"
            >
              <MessageCircle className="h-3.5 w-3.5" />
              <span>إرسال واتساب</span>
            </button>

            <button
              type="button"
              onClick={handlePrint}
              style={{ backgroundColor: accentHex }}
              className="inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-bold text-white shadow-xs transition hover:opacity-95"
            >
              <Printer className="h-3.5 w-3.5" />
              <span>طباعة الوصفة</span>
            </button>

            <button
              type="button"
              onClick={onClose}
              className="rounded-xl p-2 text-zinc-400 transition hover:bg-zinc-200/70 hover:text-zinc-700 dark:hover:bg-zinc-800"
              aria-label="إغلاق"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* ================================================================= */}
        {/* جسم الوصفة الطبية القابل للطباعة (Clean Medical Prescription Sheet) */}
        {/* ================================================================= */}
        <div className="print-only-container bg-white p-8 text-zinc-900 sm:p-10">
          {/* شريط لوني علوي دقيق يعبر عن هوية الاختصاص */}
          <div
            className="mb-6 h-1.5 w-full rounded-full"
            style={{ backgroundColor: accentHex }}
          />

          {/* ترويسة العيادة والطبيب مع الشعار الاختياري */}
          <header className="flex items-start justify-between gap-4 border-b border-zinc-200 pb-5">
            <div className="space-y-1">
              <h1 className="text-xl font-black tracking-tight text-zinc-950">
                {clinicSettings.clinicName || 'العيادة التخصصية'}
              </h1>
              {clinicSettings.doctorName && (
                <p className="text-sm font-bold text-zinc-800">
                  {clinicSettings.doctorName}
                </p>
              )}
              <p
                className="inline-block rounded-md px-2 py-0.5 text-xs font-bold"
                style={{
                  backgroundColor: `${accentHex}14`,
                  color: accentHex,
                }}
              >
                {specialtyNameAr}
              </p>
            </div>

            {/* شعار العيادة الاختياري (يظهر فقط إذا قام الطبيب برفعه) */}
            {clinicSettings.clinicLogoUrl && (
              <div className="shrink-0">
                <img
                  src={clinicSettings.clinicLogoUrl}
                  alt={clinicSettings.clinicName || 'شعار العيادة'}
                  className="h-16 max-w-[150px] object-contain"
                />
              </div>
            )}
          </header>

          {/* شريط معلومات المريض والتاريخ */}
          <section className="mt-5 grid grid-cols-2 gap-3 rounded-xl border border-zinc-200 bg-zinc-50/70 px-4 py-3 text-xs sm:grid-cols-4">
            <div className="col-span-2 flex items-center gap-2">
              <User className="h-3.5 w-3.5 text-zinc-400" />
              <span className="text-zinc-500">اسم المريض:</span>
              <span className="font-extrabold text-zinc-950">
                {patientName || '—'}
              </span>
            </div>

            <div className="flex items-center gap-1.5">
              <span className="text-zinc-500">العمر / الجنس:</span>
              <span className="font-bold text-zinc-900">
                {patientAge ? `${patientAge} سنة` : '—'}
                {patientSex ? ` (${patientSex === 'male' ? 'ذكر' : 'أنثى'})` : ''}
              </span>
            </div>

            <div className="flex items-center justify-end gap-1.5">
              <Calendar className="h-3.5 w-3.5 text-zinc-400" />
              <span className="font-bold text-zinc-800">{todayFormatted}</span>
            </div>
          </section>

          {/* التشخيص والملاحظات السريرية */}
          {(diagnosis.trim() || clinicalNotes.trim()) && (
            <section className="mt-5 space-y-2 border-b border-zinc-100 pb-4 text-xs">
              {diagnosis.trim() && (
                <div>
                  <span className="font-extrabold text-zinc-700">التشخيص: </span>
                  <span className="font-bold text-zinc-950">{diagnosis}</span>
                </div>
              )}
              {clinicalNotes.trim() && (
                <p className="leading-relaxed text-zinc-700">{clinicalNotes}</p>
              )}
            </section>
          )}

          {/* ملخص إجراءات الأسنان (إن وجدت) */}
          {dentalRecords.length > 0 && (
            <section className="mt-4 rounded-xl border border-zinc-200 p-3.5 text-xs">
              <h3 className="mb-2 font-extrabold text-zinc-800">
                خطة وإجراءات الأسنان (FDI):
              </h3>
              <div className="flex flex-wrap gap-2">
                {dentalRecords.map((rec) => (
                  <span
                    key={rec.fdiNumber}
                    className="rounded-lg border border-zinc-200 bg-zinc-50 px-2.5 py-1 font-bold text-zinc-900"
                  >
                    السن #{rec.fdiNumber}: {rec.procedureLabelAr}
                    {rec.notes ? ` (${rec.notes})` : ''}
                  </span>
                ))}
              </div>
            </section>
          )}

          {/* ملخص المواقع الجراحية (إن وجدت) */}
          {surgicalMarks.length > 0 && (
            <section className="mt-4 rounded-xl border border-zinc-200 p-3.5 text-xs">
              <h3 className="mb-1.5 font-extrabold text-zinc-800">
                مواضع الإجراء الجراحي:
              </h3>
              <p className="font-semibold text-zinc-700">
                {surgicalMarks.map((m) => m.label).join(' • ')}
              </p>
            </section>
          )}

          {/* جدول الأدوية الموصوفة (Rx) */}
          <section className="mt-6">
            <div className="mb-3 flex items-center gap-2">
              <span
                className="font-serif text-2xl font-black italic"
                style={{ color: accentHex }}
              >
                Rx
              </span>
              <span className="text-xs font-extrabold text-zinc-500">
                العلاج الدوائي والتعليمات
              </span>
            </div>

            {medications.length === 0 ? (
              <div className="rounded-xl border border-dashed border-zinc-200 py-6 text-center text-xs text-zinc-400">
                لم يتم إدراج أدوية في هذه الوصفة
              </div>
            ) : (
              <div className="divide-y divide-zinc-200 rounded-xl border border-zinc-200">
                {medications.map((med, index) => (
                  <div
                    key={med.id || index}
                    className="flex flex-col justify-between gap-1.5 px-4 py-3 sm:flex-row sm:items-center"
                  >
                    <div dir="ltr" className="text-left">
                      <span className="text-sm font-black text-zinc-950">
                        {index + 1}. {med.name}
                      </span>
                      {med.dosage && (
                        <span className="ml-2 rounded-md bg-zinc-100 px-2 py-0.5 text-xs font-bold text-zinc-800">
                          {med.dosage}
                        </span>
                      )}
                    </div>

                    <div className="text-xs font-semibold text-zinc-700 sm:text-left">
                      <span>{med.frequency}</span>
                      {med.duration && (
                        <span className="mr-2 font-bold text-zinc-950">
                          ({med.duration})
                        </span>
                      )}
                      {med.notes && (
                        <span className="block text-[11px] text-zinc-500">
                          {med.notes}
                        </span>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* الفحوصات المختبرية والشعاعية المطلوبة */}
          {requestedLabs.length > 0 && (
            <section className="mt-5 rounded-xl border border-zinc-200 bg-zinc-50/60 p-3.5 text-xs">
              <div className="mb-2 flex items-center gap-1.5 font-extrabold text-zinc-800">
                <FlaskConical className="h-3.5 w-3.5" style={{ color: accentHex }} />
                <span>الفحوصات والتحاليل المطلوبة:</span>
              </div>
              <div dir="ltr" className="flex flex-wrap gap-1.5 text-left">
                {requestedLabs.map((lab) => (
                  <span
                    key={lab}
                    className="rounded-lg border border-zinc-200 bg-white px-2.5 py-1 text-xs font-bold text-zinc-900"
                  >
                    {lab}
                  </span>
                ))}
              </div>
            </section>
          )}

          {/* خطة الجلسة القادمة وختم الطبيب */}
          <footer className="mt-8 flex flex-wrap items-end justify-between gap-6 border-t border-zinc-200 pt-5">
            <div className="space-y-1 text-xs">
              {nextSession?.procedureSummary?.trim() ? (
                <>
                  <p className="font-extrabold text-zinc-800">
                    خطة الجلسة القادمة:
                  </p>
                  <p className="text-zinc-700">{nextSession.procedureSummary}</p>
                  <p className="text-[11px] font-semibold text-zinc-500">
                    {nextSession.needsMedication
                      ? `تحتاج أدوية: ${nextSession.medicationNotes || 'حسب التقييم'}`
                      : 'الجلسة القادمة لا تحتاج أدوية إضافية'}
                  </p>
                </>
              ) : followUpDays && followUpDays > 0 ? (
                <p className="font-bold text-zinc-700">
                  موعد المراجعة القادمة: بعد {followUpDays} أيام
                </p>
              ) : (
                <p className="text-zinc-500">نتمنى لكم دوام الصحة والعافية</p>
              )}
            </div>

            {/* منطقة توقيع وختم الطبيب المفرغ الخلفية */}
            <div className="flex flex-col items-center text-center">
              {clinicSettings.stampImageUrl ? (
                <img
                  src={clinicSettings.stampImageUrl}
                  alt="ختم الطبيب"
                  className="mb-1 h-20 max-w-[170px] object-contain mix-blend-multiply"
                />
              ) : (
                <div className="mb-2 h-12 w-36 border-b border-dashed border-zinc-300" />
              )}
              <span className="text-[11px] font-bold text-zinc-600">
                توقيع وختم الطبيب
              </span>
            </div>
          </footer>
        </div>
      </div>
    </div>
  );
}
