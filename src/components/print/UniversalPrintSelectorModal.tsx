'use client';

import React, { useEffect, useMemo, useState } from 'react';
import {
  Printer,
  X,
  FileStack,
  FileText,
  Check,
  SlidersHorizontal,
} from 'lucide-react';
import { ClinicSettings, ClinicalVisit, PatientRecord } from '@/types/logos';

export type PrintTriggerContext =
  | 'prescription'
  | 'lab_request'
  | 'radiology_request'
  | 'histopathology_request'
  | 'procedure_request'
  | 'clinical_report'
  | 'referral';

export interface PrintableOrderItem {
  id: string;
  type: 'lab' | 'radiology' | 'pathology' | 'histopathology' | 'procedure' | 'other';
  name: string;
  urgency?: 'routine' | 'urgent';
  indication?: string;
  instructions?: string;
}

export interface UniversalPrintSelectorModalProps {
  isOpen: boolean;
  onClose: () => void;
  context: PrintTriggerContext;
  focusedOrderId?: string;
  clinicSettings: ClinicSettings;
  patient: PatientRecord;
  visit: ClinicalVisit;
  orders?: PrintableOrderItem[];
  specialNotes?: string;
  lang?: 'ar' | 'en';
}

interface PrintSelectionState {
  // Documents
  docPrescription: boolean;
  docLabRequest: boolean;
  docRadiologyRequest: boolean;
  docHistopathologyRequest: boolean;
  docProcedureRequest: boolean;
  docClinicalReport: boolean;
  docReferral: boolean;

  // Patient Info
  includePatientId: boolean;
  includeDemographics: boolean;
  includePhone: boolean;
  includeAllergies: boolean;
  includeVitals: boolean;

  // Clinical Sections
  includeChiefComplaint: boolean;
  includeHpi: boolean;
  includeExamFindings: boolean;
  includeDiagnosis: boolean;
  includeAdditionalNotes: boolean;

  // Layout
  outputMode: 'combined' | 'separate';
  paperSize: 'A5' | 'A4';
  includeClinicHeader: boolean;
}

function buildContextDefaults(context: PrintTriggerContext): PrintSelectionState {
  const base: PrintSelectionState = {
    docPrescription: false,
    docLabRequest: false,
    docRadiologyRequest: false,
    docHistopathologyRequest: false,
    docProcedureRequest: false,
    docClinicalReport: false,
    docReferral: false,

    includePatientId: true,
    includeDemographics: true,
    includePhone: false,
    includeAllergies: true,
    includeVitals: false,

    includeChiefComplaint: false,
    includeHpi: false,
    includeExamFindings: false,
    includeDiagnosis: true,
    includeAdditionalNotes: false,

    outputMode: 'combined',
    paperSize: 'A5',
    includeClinicHeader: true,
  };

  switch (context) {
    case 'prescription':
      return {
        ...base,
        docPrescription: true,
        includeDiagnosis: true,
        includeAdditionalNotes: true,
        paperSize: 'A5',
      };
    case 'lab_request':
      return {
        ...base,
        docLabRequest: true,
        includeChiefComplaint: true,
        includeDiagnosis: true,
        paperSize: 'A5',
      };
    case 'radiology_request':
      return {
        ...base,
        docRadiologyRequest: true,
        includeChiefComplaint: true,
        includeExamFindings: true,
        includeDiagnosis: true,
        paperSize: 'A5',
      };
    case 'histopathology_request':
      return {
        ...base,
        docHistopathologyRequest: true,
        includeChiefComplaint: true,
        includeHpi: true,
        includeExamFindings: true,
        includeDiagnosis: true,
        paperSize: 'A4',
      };
    case 'procedure_request':
      return {
        ...base,
        docProcedureRequest: true,
        includeChiefComplaint: true,
        includeExamFindings: true,
        includeAdditionalNotes: true,
        paperSize: 'A5',
      };
    case 'referral':
      return {
        ...base,
        docReferral: true,
        includeVitals: true,
        includeChiefComplaint: true,
        includeHpi: true,
        includeExamFindings: true,
        includeDiagnosis: true,
        paperSize: 'A4',
      };
    case 'clinical_report':
    default:
      return {
        ...base,
        docClinicalReport: true,
        docPrescription: true,
        includeVitals: true,
        includeChiefComplaint: true,
        includeHpi: true,
        includeExamFindings: true,
        includeDiagnosis: true,
        includeAdditionalNotes: true,
        paperSize: 'A4',
      };
  }
}

export function UniversalPrintSelectorModal({
  isOpen,
  onClose,
  context,
  focusedOrderId,
  clinicSettings,
  patient,
  visit,
  orders,
  specialNotes = '',
  lang = 'ar',
}: UniversalPrintSelectorModalProps) {
  const isAr = lang === 'ar';
  // Clinics printing on pre-printed letterhead paper switch the header off in branding.
  const headerDefault = clinicSettings.showHeaderOnPrint !== false;
  const [sel, setSel] = useState<PrintSelectionState>(() => ({
    ...buildContextDefaults(context),
    includeClinicHeader: headerDefault,
  }));

  useEffect(() => {
    if (isOpen) {
      setSel({ ...buildContextDefaults(context), includeClinicHeader: headerDefault });
    }
  }, [isOpen, context, focusedOrderId, headerDefault]);

  const brand = /^#[0-9a-fA-F]{6}$/.test(clinicSettings.brandColor ?? '') ? clinicSettings.brandColor! : '#0f766e';
  const doctorLine = isAr
    ? clinicSettings.doctorNameAr || clinicSettings.doctorName
    : clinicSettings.doctorNameEn || clinicSettings.doctorName;
  const titleLine = isAr ? clinicSettings.doctorTitle : clinicSettings.doctorTitleEn || clinicSettings.doctorTitle;
  const addressLine = isAr
    ? clinicSettings.addressAr || clinicSettings.address
    : clinicSettings.addressEn || clinicSettings.address || clinicSettings.addressAr;
  const footerNote = isAr ? clinicSettings.printFooterNoteAr : clinicSettings.printFooterNoteEn || clinicSettings.printFooterNoteAr;

  const resolvedOrders: PrintableOrderItem[] = useMemo(() => {
    if (orders && orders.length > 0) return orders;
    return (visit.diagnostics || []).map((d) => ({
      id: d.id,
      type: d.type,
      name: d.name,
      urgency: d.urgency,
    }));
  }, [orders, visit.diagnostics]);

  const filterOrdersByType = (type: PrintableOrderItem['type']) => {
    const byType = resolvedOrders.filter((o) => o.type === type);
    if (focusedOrderId && byType.some((o) => o.id === focusedOrderId)) {
      return byType.filter((o) => o.id === focusedOrderId);
    }
    return byType;
  };

  if (!isOpen) return null;

  const toggle = (key: keyof PrintSelectionState) => {
    setSel((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const selectedDocuments = [
    sel.docPrescription && { id: 'rx', titleAr: 'الوصفة العلاجية (Rx)', titleEn: 'Prescription (Rx)' },
    sel.docLabRequest && { id: 'lab', titleAr: 'طلب فحوصات مختبرية', titleEn: 'Laboratory Request' },
    sel.docRadiologyRequest && { id: 'rad', titleAr: 'طلب تصوير شعاعي', titleEn: 'Radiology Request' },
    sel.docHistopathologyRequest && { id: 'histo', titleAr: 'طلب فحص نسيجي (Histopathology)', titleEn: 'Histopathology Request' },
    sel.docProcedureRequest && { id: 'proc', titleAr: 'طلب إجراء طبي (Procedure)', titleEn: 'Procedure Request' },
    sel.docClinicalReport && { id: 'report', titleAr: 'التقرير السريري الطبي', titleEn: 'Clinical Medical Report' },
    sel.docReferral && { id: 'referral', titleAr: 'كتاب الإحالة الطبية', titleEn: 'Medical Referral Letter' },
  ].filter(Boolean) as Array<{ id: string; titleAr: string; titleEn: string }>;

  const renderClinicHeader = (docTitleAr: string, docTitleEn: string) => {
    if (!sel.includeClinicHeader) return <div className="h-16" />;
    return (
      <header className="mb-4 flex items-start justify-between border-b-2 pb-3" style={{ borderColor: brand }}>
        <div className="flex items-start gap-3">
          {clinicSettings.clinicLogoDataUrl && (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={clinicSettings.clinicLogoDataUrl} alt="" className="h-14 w-14 shrink-0 object-contain" />
          )}
          <div>
            <h1 className="text-base font-black" style={{ color: brand }}>
              {isAr ? clinicSettings.clinicNameAr || clinicSettings.clinicName : clinicSettings.clinicNameEn || clinicSettings.clinicName}
            </h1>
            {doctorLine && <p className="text-xs font-bold text-slate-800">{doctorLine}</p>}
            {(titleLine || clinicSettings.licenseNumber) && (
              <p className="text-[10px] text-slate-600">
                {[titleLine, clinicSettings.licenseNumber ? `${isAr ? 'رقم الإجازة' : 'Licence'}: ${clinicSettings.licenseNumber}` : '']
                  .filter(Boolean)
                  .join(' • ')}
              </p>
            )}
            {(addressLine || clinicSettings.phone) && (
              <p className="text-[10px] text-slate-500">
                {[addressLine, clinicSettings.phone].filter(Boolean).join(' • ')}
              </p>
            )}
          </div>
        </div>
        <div className="text-end">
          <div className="rounded-md px-2.5 py-1 text-xs font-extrabold" style={{ color: brand, backgroundColor: `${brand}14` }}>
            {isAr ? docTitleAr : docTitleEn}
          </div>
          <div className="mt-1 font-mono text-[10px] text-slate-500">
            Date: {visit.visitDate}
          </div>
        </div>
      </header>
    );
  };

  const renderPatientStrip = () => {
    const hasAny =
      sel.includePatientId ||
      sel.includeDemographics ||
      sel.includePhone ||
      sel.includeAllergies;
    if (!hasAny) return null;

    return (
      <section className="mb-3 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-[11px]">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <strong className="text-slate-900">{patient.fullName}</strong>
            {sel.includePatientId && (
              <span className="rounded bg-slate-200 px-1.5 py-0.5 font-mono text-[10px] font-bold text-slate-800">
                ID: {patient.fileNumber || patient.id}
              </span>
            )}
          </div>
          {sel.includeDemographics && (
            <span className="text-slate-700">
              {patient.age} {isAr ? 'سنة' : 'y'} •{' '}
              {patient.gender === 'female'
                ? isAr
                  ? 'أنثى'
                  : 'Female'
                : isAr
                  ? 'ذكر'
                  : 'Male'}
            </span>
          )}
          {sel.includePhone && patient.phone && (
            <span dir="ltr" className="font-mono text-slate-600">
              {patient.phone}
            </span>
          )}
        </div>
        {sel.includeAllergies && patient.allergies.length > 0 && (
          <div className="mt-1 font-bold text-rose-700">
            {isAr ? 'الحساسية الدوائية: ' : 'Allergies: '}
            {patient.allergies.join(', ')}
          </div>
        )}
      </section>
    );
  };

  const renderSelectedClinicalContext = () => (
    <div className="space-y-2 text-[11px] leading-relaxed text-slate-800">
      {sel.includeVitals && visit.vitalSigns && (
        <div dir="ltr" className="flex flex-wrap gap-3 rounded border border-slate-200 px-2.5 py-1 font-mono text-[10px]">
          {visit.vitalSigns.bp && <span>BP: {visit.vitalSigns.bp}</span>}
          {visit.vitalSigns.hr && <span>HR: {visit.vitalSigns.hr}</span>}
          {visit.vitalSigns.temp && <span>Temp: {visit.vitalSigns.temp}°C</span>}
          {visit.vitalSigns.spo2 && <span>SpO2: {visit.vitalSigns.spo2}%</span>}
          {visit.vitalSigns.rbs && <span>RBS: {visit.vitalSigns.rbs}</span>}
          {visit.vitalSigns.weight && <span>Wt: {visit.vitalSigns.weight}kg</span>}
        </div>
      )}
      {sel.includeChiefComplaint && visit.chiefComplaint && (
        <div>
          <strong className="text-teal-800">Chief Complaint: </strong>
          <span>{visit.chiefComplaint}</span>
        </div>
      )}
      {sel.includeHpi && visit.historyOfPresentIllness && (
        <div>
          <strong className="text-teal-800">History (HX): </strong>
          <span className="whitespace-pre-line">{visit.historyOfPresentIllness}</span>
        </div>
      )}
      {sel.includeExamFindings && visit.examinationFindings && (
        <div>
          <strong className="text-teal-800">Clinical Examination: </strong>
          <span className="whitespace-pre-line">{visit.examinationFindings}</span>
        </div>
      )}
      {sel.includeDiagnosis && visit.diagnosis && (
        <div className="rounded bg-slate-100 px-2.5 py-1.5">
          <strong className="text-teal-800">Diagnosis: </strong>
          <span className="font-bold">{visit.diagnosis}</span>
        </div>
      )}
    </div>
  );

  const renderDocumentBody = (docId: string) => {
    if (docId === 'rx') {
      return (
        <div className="mt-3">
          <div dir="ltr" className="mb-1.5 font-serif text-lg font-black italic text-teal-800">
            ℞ Prescription
          </div>
          {visit.prescriptions.length === 0 ? (
            <p className="text-xs italic text-slate-400">No medications added.</p>
          ) : (
            <div className="divide-y divide-slate-200 border-y border-slate-300">
              {visit.prescriptions.map((m, idx) => (
                <div key={m.id} className="flex flex-wrap justify-between gap-2 py-2 text-xs">
                  <div dir="ltr" className="font-mono font-bold text-slate-900">
                    {idx + 1}. {m.drugName} {m.dosage ? `(${m.dosage})` : ''}
                  </div>
                  <div className="text-slate-700">
                    {m.frequency} {m.duration ? `• ${m.duration}` : ''}
                    {m.instructions ? ` — ${m.instructions}` : ''}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      );
    }

    if (docId === 'lab' || docId === 'rad' || docId === 'histo' || docId === 'proc') {
      const mapType: Record<string, PrintableOrderItem['type']> = {
        lab: 'lab',
        rad: 'radiology',
        histo: 'histopathology',
        proc: 'procedure',
      };
      const items = filterOrdersByType(mapType[docId]);
      return (
        <div className="mt-3 space-y-2">
          <div className="text-xs font-extrabold text-teal-800">
            Requested Orders ({items.length}):
          </div>
          {items.length === 0 ? (
            <p className="text-xs italic text-slate-400">
              No items selected for this request category.
            </p>
          ) : (
            <ul className="space-y-1.5 rounded-lg border border-slate-200 p-3 text-xs">
              {items.map((item, i) => (
                <li key={item.id} className="flex flex-col gap-0.5">
                  <div className="flex items-center justify-between">
                    <strong className="text-slate-900">
                      {i + 1}. {item.name}
                    </strong>
                    {item.urgency === 'urgent' && (
                      <span className="rounded bg-rose-100 px-1.5 py-0.5 text-[10px] font-bold text-rose-700">
                        URGENT / STAT
                      </span>
                    )}
                  </div>
                  {item.indication && (
                    <span className="text-[11px] text-slate-600">
                      Indication: {item.indication}
                    </span>
                  )}
                  {item.instructions && (
                    <span className="text-[11px] text-slate-600">
                      Instructions: {item.instructions}
                    </span>
                  )}
                </li>
              ))}
            </ul>
          )}
        </div>
      );
    }

    if (docId === 'referral') {
      return (
        <div className="mt-3 space-y-2 rounded-lg border border-slate-200 p-3 text-xs">
          <div>
            <strong>Referred To: </strong>
            {visit.referralLetter?.referredTo || 'Specialist Colleague'}
          </div>
          <div>
            <strong>Reason for Referral: </strong>
            {visit.referralLetter?.reasonForReferral || 'Specialist clinical evaluation.'}
          </div>
          {visit.referralLetter?.clinicalSummary && (
            <div>
              <strong>Clinical Summary: </strong>
              <p className="mt-1 whitespace-pre-line">{visit.referralLetter.clinicalSummary}</p>
            </div>
          )}
        </div>
      );
    }

    return null;
  };

  const renderFooter = () => (
    <footer className="mt-8 flex items-end justify-between border-t border-slate-200 pt-3 text-[10px] text-slate-500">
      <div>
        {sel.includeAdditionalNotes && (visit.clinicalAdvice || specialNotes) && (
          <div className="mb-1 max-w-sm text-[11px] text-slate-700">
            <strong>Notes / Instructions: </strong>
            {[visit.clinicalAdvice, specialNotes].filter(Boolean).join(' — ')}
          </div>
        )}
        {footerNote && <div className="mb-0.5 text-slate-600">{footerNote}</div>}
        <div>LOGOS Clinic</div>
      </div>
      <div className="relative text-center font-bold text-slate-800">
        <div>{isAr ? 'الطبيب المعالج' : 'Ordering Physician'}</div>
        <div className="relative flex h-14 items-end justify-center">
          {clinicSettings.clinicStampDataUrl && (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={clinicSettings.clinicStampDataUrl} alt="" className="absolute bottom-0 left-1/2 h-14 w-14 -translate-x-1/2 object-contain opacity-80" />
          )}
          {clinicSettings.doctorSignatureDataUrl && (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={clinicSettings.doctorSignatureDataUrl} alt="" className="relative h-10 max-w-[9rem] object-contain" />
          )}
        </div>
        <div className="border-t border-slate-400 px-6 pt-1">
          {doctorLine}
        </div>
      </div>
    </footer>
  );

  return (
    <div
      dir={isAr ? 'rtl' : 'ltr'}
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/75 p-3 backdrop-blur-sm print:static print:bg-white print:p-0"
    >
      <div className="flex max-h-[94vh] w-full max-w-6xl flex-col overflow-hidden rounded-3xl border border-clinic-border bg-clinic-card shadow-2xl print:max-h-none print:max-w-none print:rounded-none print:border-0 print:shadow-none">
        {/* Top Bar (hidden on print) */}
        <div className="no-print flex flex-wrap items-center justify-between gap-3 border-b border-clinic-border bg-clinic-subtle/70 px-5 py-3.5">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-clinic-accent text-white">
              <Printer className="h-4 w-4" />
            </div>
            <div>
              <h3 className="text-sm font-extrabold text-clinic-ink">
                {isAr
                  ? 'مُحدد الطباعة السياقي الشامل (Universal Print Selector)'
                  : 'Universal Contextual Print Selector'}
              </h3>
              <p className="text-[11px] text-clinic-secondary">
                {isAr
                  ? 'يُطبع فقط ما تحدده بدقة — مستند واحد مدمج أو مستندات منفصلة'
                  : 'Prints ONLY explicitly selected sections — combined or separate documents'}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={selectedDocuments.length === 0}
              onClick={() => window.print()}
              className="logos-btn-primary inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-extrabold disabled:opacity-40"
            >
              <Printer className="h-4 w-4" />
              <span>
                {isAr
                  ? `طباعة المحدد (${selectedDocuments.length})`
                  : `Print Selected (${selectedDocuments.length})`}
              </span>
            </button>
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl border border-clinic-border bg-clinic-card p-2 text-clinic-secondary hover:text-rose-600"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        <div className="grid flex-1 grid-cols-1 overflow-hidden lg:grid-cols-12 print:block">
          {/* Left Granular Selector Panel */}
          <div className="no-print space-y-4 overflow-y-auto border-e border-clinic-border bg-clinic-card p-4 text-xs lg:col-span-4">
            {/* Output Mode & Paper Size */}
            <div className="space-y-2 rounded-2xl border border-clinic-border bg-clinic-subtle/60 p-3">
              <div className="flex items-center gap-1.5 font-extrabold text-clinic-ink">
                <SlidersHorizontal className="h-3.5 w-3.5 text-clinic-accent" />
                <span>{isAr ? 'تنسيق الإخراج وحجم الورق' : 'Output Mode & Paper'}</span>
              </div>
              <div className="grid grid-cols-2 gap-1.5">
                <button
                  type="button"
                  onClick={() => setSel((p) => ({ ...p, outputMode: 'combined' }))}
                  className={`flex items-center justify-center gap-1.5 rounded-xl border py-2 font-bold ${
                    sel.outputMode === 'combined'
                      ? 'border-clinic-accent bg-clinic-accentSoft text-clinic-accent'
                      : 'border-clinic-border bg-clinic-card text-clinic-secondary'
                  }`}
                >
                  <FileText className="h-3.5 w-3.5" />
                  <span>{isAr ? 'مستند واحد مدمج' : 'Combined'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setSel((p) => ({ ...p, outputMode: 'separate' }))}
                  className={`flex items-center justify-center gap-1.5 rounded-xl border py-2 font-bold ${
                    sel.outputMode === 'separate'
                      ? 'border-clinic-accent bg-clinic-accentSoft text-clinic-accent'
                      : 'border-clinic-border bg-clinic-card text-clinic-secondary'
                  }`}
                >
                  <FileStack className="h-3.5 w-3.5" />
                  <span>{isAr ? 'مستندات منفصلة' : 'Separate'}</span>
                </button>
              </div>
              <div className="grid grid-cols-2 gap-1.5 pt-1">
                {(['A5', 'A4'] as const).map((sz) => (
                  <button
                    key={sz}
                    type="button"
                    onClick={() => setSel((p) => ({ ...p, paperSize: sz }))}
                    className={`rounded-lg border py-1.5 font-mono font-bold ${
                      sel.paperSize === sz
                        ? 'border-clinic-accent bg-clinic-accent text-white'
                        : 'border-clinic-border bg-clinic-card text-clinic-secondary'
                    }`}
                  >
                    {sz}
                  </button>
                ))}
              </div>
            </div>

            {/* 1. Documents */}
            <div className="space-y-1.5">
              <div className="font-extrabold text-clinic-ink">
                {isAr ? '1. المستندات المطلوب طباعتها' : '1. Documents to Print'}
              </div>
              {(
                [
                  ['docPrescription', 'الوصفة العلاجية (Rx)', 'Prescription (Rx)'],
                  ['docLabRequest', 'طلب تحاليل مختبرية', 'Laboratory Request'],
                  ['docRadiologyRequest', 'طلب أشعة وتصوير', 'Radiology Request'],
                  ['docHistopathologyRequest', 'طلب فحص نسيجي', 'Histopathology Request'],
                  ['docProcedureRequest', 'طلب إجراء طبي', 'Procedure Request'],
                  ['docClinicalReport', 'التقرير السريري', 'Clinical Report'],
                  ['docReferral', 'كتاب الإحالة الطبية', 'Referral Letter'],
                ] as const
              ).map(([key, ar, en]) => (
                <label
                  key={key}
                  className="flex cursor-pointer items-center justify-between rounded-xl border border-clinic-border bg-clinic-subtle/40 px-3 py-2"
                >
                  <span className="font-semibold text-clinic-ink">{isAr ? ar : en}</span>
                  <input
                    type="checkbox"
                    checked={Boolean(sel[key])}
                    onChange={() => toggle(key)}
                    className="h-4 w-4 accent-teal-600"
                  />
                </label>
              ))}
            </div>

            {/* 2. Patient Info */}
            <div className="space-y-1.5">
              <div className="font-extrabold text-clinic-ink">
                {isAr ? '2. معلومات المريض' : '2. Patient Information'}
              </div>
              <div className="grid grid-cols-2 gap-1.5">
                {(
                  [
                    ['includePatientId', 'معرّف المريض (ID)', 'Patient ID'],
                    ['includeDemographics', 'العمر والجنس', 'Age & Sex'],
                    ['includePhone', 'رقم الهاتف', 'Phone'],
                    ['includeAllergies', 'الحساسية', 'Allergies'],
                    ['includeVitals', 'العلامات الحيوية', 'Vitals'],
                    ['includeClinicHeader', 'ترويسة العيادة', 'Clinic Header'],
                  ] as const
                ).map(([key, ar, en]) => (
                  <button
                    key={key}
                    type="button"
                    onClick={() => toggle(key)}
                    className={`flex items-center gap-1.5 rounded-xl border px-2.5 py-2 text-start text-[11px] font-bold ${
                      sel[key]
                        ? 'border-clinic-accent bg-clinic-accentSoft text-clinic-ink'
                        : 'border-clinic-border bg-clinic-subtle/40 text-clinic-muted'
                    }`}
                  >
                    <Check className={`h-3 w-3 ${sel[key] ? 'opacity-100 text-clinic-accent' : 'opacity-20'}`} />
                    <span className="truncate">{isAr ? ar : en}</span>
                  </button>
                ))}
              </div>
            </div>

            {/* 3. Clinical Sections */}
            <div className="space-y-1.5">
              <div className="font-extrabold text-clinic-ink">
                {isAr ? '3. الأقسام السريرية المضمنة' : '3. Included Clinical Sections'}
              </div>
              {(
                [
                  ['includeChiefComplaint', 'الشكوى الرئيسية (Chief Complaint)', 'Chief Complaint'],
                  ['includeHpi', 'تاريخ المرض الحالي (HX)', 'Patient History (HX)'],
                  ['includeExamFindings', 'نتائج الفحص السريري', 'Examination Findings'],
                  ['includeDiagnosis', 'التشخيص السريري', 'Diagnosis'],
                  ['includeAdditionalNotes', 'الإرشادات والملاحظات الإضافية', 'Additional Notes & Advice'],
                ] as const
              ).map(([key, ar, en]) => (
                <label
                  key={key}
                  className="flex cursor-pointer items-center justify-between rounded-xl border border-clinic-border bg-clinic-subtle/40 px-3 py-2"
                >
                  <span className="font-semibold text-clinic-ink">{isAr ? ar : en}</span>
                  <input
                    type="checkbox"
                    checked={Boolean(sel[key])}
                    onChange={() => toggle(key)}
                    className="h-4 w-4 accent-teal-600"
                  />
                </label>
              ))}
            </div>
          </div>

          {/* Right Live Print Preview */}
          <div className="overflow-y-auto bg-slate-200/80 p-4 dark:bg-slate-950/70 lg:col-span-8 print:overflow-visible print:bg-white print:p-0">
            {selectedDocuments.length === 0 ? (
              <div className="flex h-full items-center justify-center text-xs font-bold text-slate-500">
                {isAr
                  ? 'اختر مستنداً واحداً على الأقل من القائمة للمعاينة والطباعة.'
                  : 'Select at least one document to preview and print.'}
              </div>
            ) : sel.outputMode === 'combined' ? (
              <div
                className={`logos-printable-document mx-auto bg-white p-6 text-slate-900 shadow-lg print:shadow-none ${
                  sel.paperSize === 'A5' ? 'max-w-[148mm]' : 'max-w-[210mm]'
                }`}
              >
                {renderClinicHeader(
                  selectedDocuments.map((d) => d.titleAr).join(' + '),
                  selectedDocuments.map((d) => d.titleEn).join(' + ')
                )}
                {renderPatientStrip()}
                {renderSelectedClinicalContext()}
                {selectedDocuments.map((doc) => (
                  <div key={doc.id}>{renderDocumentBody(doc.id)}</div>
                ))}
                {renderFooter()}
              </div>
            ) : (
              <div className="space-y-6 print:space-y-0">
                {selectedDocuments.map((doc, idx) => (
                  <div
                    key={doc.id}
                    className={`logos-printable-document mx-auto bg-white p-6 text-slate-900 shadow-lg print:shadow-none ${
                      sel.paperSize === 'A5' ? 'max-w-[148mm]' : 'max-w-[210mm]'
                    } ${idx < selectedDocuments.length - 1 ? 'print:break-after-page' : ''}`}
                  >
                    {renderClinicHeader(doc.titleAr, doc.titleEn)}
                    {renderPatientStrip()}
                    {renderSelectedClinicalContext()}
                    {renderDocumentBody(doc.id)}
                    {renderFooter()}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

export default UniversalPrintSelectorModal;
