'use client';

import React, { useState, useEffect } from 'react';
import { Send, Printer, X, CheckCircle2, UserCheck, Building2 } from 'lucide-react';
import {
  ReferralLetterData,
  ClinicalVisit,
  ClinicSettings,
} from '@/types/logos';
import { SPECIALTIES_CONFIG } from '@/config/specialties';

interface ReferralSheetModalProps {
  isOpen: boolean;
  onClose: () => void;
  clinicSettings: ClinicSettings;
  visit: ClinicalVisit;
  initialReferral?: ReferralLetterData;
  onSaveAndPrint: (referral: ReferralLetterData, triggerPrint: boolean) => void;
}

export function ReferralSheetModal({
  isOpen,
  onClose,
  clinicSettings,
  visit,
  initialReferral,
  onSaveAndPrint,
}: ReferralSheetModalProps) {
  const [referredToDoctorName, setReferredToDoctorName] = useState('');
  const [referredToSpecialty, setReferredToSpecialty] = useState('');
  const [referredToHospitalOrClinic, setReferredToHospitalOrClinic] = useState('');
  const [openingGreeting, setOpeningGreeting] = useState('');
  const [clinicalSummary, setClinicalSummary] = useState('');
  const [reasonForReferral, setReasonForReferral] = useState('');

  useEffect(() => {
    if (!isOpen) return;

    if (initialReferral) {
      setReferredToDoctorName(initialReferral.referredToDoctorName || '');
      setReferredToSpecialty(initialReferral.referredToSpecialty || '');
      setReferredToHospitalOrClinic(initialReferral.referredToHospitalOrClinic || '');
      setOpeningGreeting(initialReferral.openingGreeting || '');
      setClinicalSummary(initialReferral.clinicalSummary);
      setReasonForReferral(initialReferral.reasonForReferral);
    } else {
      setReferredToDoctorName('');
      setReferredToSpecialty('');
      setReferredToHospitalOrClinic('');
      setOpeningGreeting(
        'تحية طيبة زميلي العزيز الدكتور المحترم،\nأرجو التفضل باستلام المريض/المريضة المذكور أدناه لإجراء التقييم اللازم:'
      );

      const summaryParts = [
        visit.chiefComplaint ? `الشكوى الرئيسية: ${visit.chiefComplaint}` : '',
        visit.historyOfPresentIllness ? `القصة المرضية: ${visit.historyOfPresentIllness}` : '',
        visit.examinationFindings ? `الفحص السريري: ${visit.examinationFindings}` : '',
        visit.diagnosis ? `التشخيص المبدئي: ${visit.diagnosis}` : '',
      ].filter(Boolean);

      setClinicalSummary(summaryParts.join('\n'));
      setReasonForReferral('');
    }
  }, [isOpen, initialReferral, visit]);

  if (!isOpen) return null;

  const handleDoctorNameChange = (name: string) => {
    setReferredToDoctorName(name);
    if (!initialReferral) {
      const cleanName = name.trim();
      setOpeningGreeting(
        cleanName
          ? `تحية طيبة زميلي العزيز د. ${cleanName} المحترم،\nنحيل إليكم المريض/المريضة (${visit.patientName}) راجين تقييمكم الكريم:`
          : 'تحية طيبة زميلي العزيز الدكتور المحترم،\nأرجو التفضل باستلام المريض/المريضة المذكور أدناه لإجراء التقييم اللازم:'
      );
    }
  };

  const buildReferralObject = (): ReferralLetterData => ({
    id: initialReferral?.id || `ref-${Date.now()}`,
    referredToDoctorName: referredToDoctorName.trim() || 'الطبيب المختص',
    referredToSpecialty: referredToSpecialty.trim() || 'استشارة طبية',
    referredToHospitalOrClinic: referredToHospitalOrClinic.trim() || undefined,
    openingGreeting: openingGreeting.trim(),
    clinicalSummary: clinicalSummary.trim(),
    reasonForReferral: reasonForReferral.trim(),
    attachedDiagnostics: visit.diagnostics?.map((d) => d.name) || [],
    createdAt: initialReferral?.createdAt || new Date().toISOString(),
  });

  const allSpecialtyNames = Object.values(SPECIALTIES_CONFIG).map((s) => s.nameAr);

  return (
    <div className="glass-backdrop fixed inset-0 z-50 flex items-center justify-center p-3">
      <div className="flex max-h-[92vh] w-full max-w-3xl flex-col overflow-hidden rounded-2xl border border-[var(--clinic-border)] bg-[var(--clinic-card)] shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-[var(--clinic-border)] bg-gradient-to-l from-indigo-700 to-indigo-900 px-5 py-3.5 text-white">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-white/15">
              <Send className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-sm font-bold">ورقة التحويل الطبي المنفصلة (Medical Referral Sheet)</h2>
              <p className="text-[11px] text-indigo-100">
                المريض: {visit.patientName} ({visit.patientAge} سنة) • صادر من {clinicSettings.doctorTitle} {clinicSettings.doctorName}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-white/80 hover:bg-white/10 hover:text-white"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Form Body */}
        <div className="flex-1 space-y-4 overflow-y-auto p-5">
          {/* بيانات الطبيب المحوّل إليه */}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div>
              <label className="mb-1 flex items-center gap-1 text-xs font-bold text-[var(--clinic-secondary)]">
                <UserCheck className="h-3.5 w-3.5 text-indigo-600" />
                <span>اسم الطبيب المحوَّل إليه</span>
              </label>
              <input
                type="text"
                value={referredToDoctorName}
                onChange={(e) => handleDoctorNameChange(e.target.value)}
                placeholder="مثلاً: د. أحمد الكبيسي"
                className="w-full rounded-xl border border-[var(--clinic-border)] px-3 py-2 text-xs font-semibold text-[var(--clinic-ink)] focus:border-indigo-600 focus:outline-none"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-bold text-[var(--clinic-secondary)]">
                اختصاص الطبيب المحوَّل إليه
              </label>
              <input
                type="text"
                list="referral-specialties-list"
                value={referredToSpecialty}
                onChange={(e) => setReferredToSpecialty(e.target.value)}
                placeholder="اختر أو اكتب الاختصاص..."
                className="w-full rounded-xl border border-[var(--clinic-border)] px-3 py-2 text-xs text-[var(--clinic-ink)] focus:border-indigo-600 focus:outline-none"
              />
              <datalist id="referral-specialties-list">
                {allSpecialtyNames.map((name) => (
                  <option key={name} value={name} />
                ))}
              </datalist>
            </div>

            <div>
              <label className="mb-1 flex items-center gap-1 text-xs font-bold text-[var(--clinic-secondary)]">
                <Building2 className="h-3.5 w-3.5 text-[var(--clinic-muted)]" />
                <span>المستشفى / العيادة (اختياري)</span>
              </label>
              <input
                type="text"
                value={referredToHospitalOrClinic}
                onChange={(e) => setReferredToHospitalOrClinic(e.target.value)}
                placeholder="مثل: مستشفى بعقوبة التعليمي / مجمع..."
                className="w-full rounded-xl border border-[var(--clinic-border)] px-3 py-2 text-xs text-[var(--clinic-ink)] focus:border-indigo-600 focus:outline-none"
              />
            </div>
          </div>

          {/* التحية الافتتاحية المخصصة */}
          <div>
            <label className="mb-1 block text-xs font-bold text-[var(--clinic-secondary)]">
              التحية الافتتاحية للزميل المحوَّل إليه (قابلة للتعديل الحر)
            </label>
            <textarea
              rows={2}
              value={openingGreeting}
              onChange={(e) => setOpeningGreeting(e.target.value)}
              className="w-full rounded-xl border border-indigo-200 bg-indigo-50/30 p-3 text-xs font-semibold leading-relaxed text-[var(--clinic-ink)] focus:border-indigo-600 focus:outline-none"
            />
          </div>

          {/* تفاصيل الحالة المرضية */}
          <div>
            <label className="mb-1 block text-xs font-bold text-[var(--clinic-secondary)]">
              تفاصيل الحالة المرضية والفحوصات (Clinical Summary)
            </label>
            <textarea
              rows={4}
              value={clinicalSummary}
              onChange={(e) => setClinicalSummary(e.target.value)}
              placeholder="ملخص الشكوى، الفحص السريري، التشخيص، وما تم إجراؤه..."
              className="w-full rounded-xl border border-[var(--clinic-border)] bg-[var(--clinic-card)] p-3 text-xs leading-relaxed text-[var(--clinic-ink)] focus:border-indigo-600 focus:outline-none"
            />
          </div>

          {/* سبب التحويل الذي يكتبه الطبيب بنفسه */}
          <div>
            <label className="mb-1 block text-xs font-bold text-amber-900">
              سبب التحويل المطلوب (Reason for Referral) *
            </label>
            <textarea
              rows={3}
              value={reasonForReferral}
              onChange={(e) => setReasonForReferral(e.target.value)}
              placeholder="اكتب هنا سبب التحويل بوضوح (مثل: لإجراء قسطرة قلبية تشخيصية / للتقييم الجراحي / لإجراء ناظور المعدة...)"
              className="w-full rounded-xl border border-amber-300 bg-amber-50/30 p-3 text-xs font-semibold leading-relaxed text-[var(--clinic-ink)] focus:border-indigo-600 focus:outline-none"
            />
          </div>
        </div>

        {/* Footer Actions */}
        <div className="flex flex-wrap items-center justify-end gap-2 border-t border-[var(--clinic-border)] bg-[var(--clinic-subtle)] px-5 py-3">
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl border border-[var(--clinic-border)] bg-[var(--clinic-card)] px-4 py-2 text-xs font-semibold text-[var(--clinic-secondary)] hover:bg-[var(--clinic-subtle)]"
          >
            إلغاء
          </button>

          <button
            type="button"
            disabled={!reasonForReferral.trim()}
            onClick={() => {
              onSaveAndPrint(buildReferralObject(), false);
              onClose();
            }}
            className="inline-flex items-center gap-1.5 rounded-xl border border-indigo-200 bg-indigo-50 px-4 py-2 text-xs font-bold text-indigo-800 hover:bg-indigo-100 disabled:opacity-40"
          >
            <CheckCircle2 className="h-4 w-4" />
            <span>حفظ ورقة التحويل فقط</span>
          </button>

          <button
            type="button"
            disabled={!reasonForReferral.trim()}
            onClick={() => {
              onSaveAndPrint(buildReferralObject(), true);
              onClose();
            }}
            className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-5 py-2 text-xs font-bold text-white shadow-sm hover:bg-indigo-700 disabled:opacity-40"
          >
            <Printer className="h-4 w-4" />
            <span>حفظ وطباعة ورقة التحويل</span>
          </button>
        </div>
      </div>
    </div>
  );
}
