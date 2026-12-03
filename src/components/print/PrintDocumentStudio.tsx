'use client';

import React from 'react';
import { Printer, X } from 'lucide-react';
import { LogosVisualIdentity } from '@/components/LogosVisualIdentity';

export interface PrintableMedicationItem {
  drugName: string;
  dosage: string;
  frequency: string;
  duration: string;
  instructions: string;
}

export interface PrintableDocumentPayload {
  docType: 'prescription' | 'labs' | 'referral' | 'full_report';
  patientName: string;
  visitDate: string;
  diagnosis?: string;
  historySummary?: string;
  examSummary?: string;
  labsList?: string[];
  medications?: PrintableMedicationItem[];
  referralTo?: string;
  referralBody?: string;
}

export interface PrintClinicBranding {
  clinicNameAr: string;
  clinicNameEn: string;
  doctorNameAr: string;
  doctorNameEn: string;
  specialtyAr: string;
  phone: string;
  addressAr: string;
  paperSize: 'A5' | 'A4';
  clinicLogoDataUrl?: string;
  clinicStampDataUrl?: string;
  stampOpacity?: number;
}

interface PrintDocumentStudioProps {
  isOpen: boolean;
  onClose: () => void;
  documentData: PrintableDocumentPayload | null;
  branding: PrintClinicBranding;
}

export function PrintDocumentStudio({
  isOpen,
  onClose,
  documentData,
  branding,
}: PrintDocumentStudioProps) {
  if (!isOpen || !documentData) return null;

  const isA5 = branding.paperSize === 'A5' && documentData.docType === 'prescription';
  const safeMeds = Array.isArray(documentData.medications) ? documentData.medications : [];
  const safeLabs = Array.isArray(documentData.labsList) ? documentData.labsList : [];

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-slate-950/75 p-4 backdrop-blur-sm print:static print:bg-white print:p-0">
      <style>{`
        @media print {
          body * { visibility: hidden; }
          #logos-printable-sheet, #logos-printable-sheet * { visibility: visible; }
          #logos-printable-sheet {
            position: fixed;
            inset: 0;
            margin: 0 auto;
            box-shadow: none !important;
            border: none !important;
          }
        }
      `}</style>

      <div className="w-full max-w-3xl space-y-3 print:max-w-none print:space-y-0">
        {/* شريط التحكم العلوي (يختفي عند الطباعة) */}
        <div className="flex items-center justify-between rounded-2xl bg-slate-900 px-4 py-3 text-white shadow-xl print:hidden">
          <div className="text-xs font-extrabold">
            معاينة الطباعة ({isA5 ? 'مقاس A5 وصفة طبية' : 'مقاس A4 تقرير / وصفة'})
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 rounded-xl bg-teal-600 px-4 py-2 text-xs font-extrabold text-white hover:bg-teal-500"
            >
              <Printer className="h-4 w-4" />
              <span>طباعة الآن</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl bg-slate-800 p-2 text-slate-300 hover:text-white"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* ورقة الطباعة الرسمية */}
        <div
          id="logos-printable-sheet"
          className={`mx-auto flex flex-col justify-between rounded-2xl border border-slate-300 bg-white p-6 text-slate-900 shadow-2xl ${
            isA5 ? 'min-h-[210mm] w-[148mm]' : 'min-h-[275mm] w-full max-w-[210mm]'
          }`}
        >
          {/* ترويسة العيادة + الشعار المرفوع أو شعار لوغوس الافتراضي */}
          <div>
            <div className="flex items-center justify-between border-b-2 border-teal-700 pb-4">
              <div className="space-y-0.5 text-right">
                <div className="text-base font-black text-teal-900">
                  {branding.clinicNameAr || 'عيادة لوغوس التخصصية'}
                </div>
                <div className="text-xs font-extrabold text-slate-800">
                  {branding.doctorNameAr || 'د. الطبيب المختص'}
                </div>
                <div className="text-[11px] font-bold text-teal-700">
                  {branding.specialtyAr}
                </div>
              </div>

              {/* الشعار: إما شعار العيادة المرفوع أو شعار لوغوس (Λ) الافتراضي */}
              <div className="flex flex-col items-center justify-center">
                {branding.clinicLogoDataUrl ? (
                  <img
                    src={branding.clinicLogoDataUrl}
                    alt="شعار العيادة"
                    className="h-14 w-14 object-contain"
                  />
                ) : (
                  <LogosVisualIdentity size={54} />
                )}
              </div>

              <div dir="ltr" className="space-y-0.5 text-left">
                <div className="text-sm font-black text-teal-900">
                  {branding.clinicNameEn || 'LOGOS SPECIALTY CLINIC'}
                </div>
                <div className="text-xs font-bold text-slate-800">
                  {branding.doctorNameEn || 'Consultant Physician'}
                </div>
                <div className="text-[11px] text-slate-600">{branding.phone}</div>
              </div>
            </div>

            {/* بيانات المريض والتاريخ */}
            <div className="mt-3 flex items-center justify-between rounded-xl bg-slate-100 px-3.5 py-2 text-xs font-bold">
              <div>
                <span className="text-slate-500">اسم المريض: </span>
                <span className="font-black text-slate-900">{documentData.patientName}</span>
              </div>
              <div>
                <span className="text-slate-500">التاريخ: </span>
                <span dir="ltr" className="font-mono font-bold">
                  {documentData.visitDate}
                </span>
              </div>
            </div>

            {/* محتوى الوصفة أو التقرير */}
            <div className="mt-4 space-y-4">
              {documentData.diagnosis && (
                <div className="rounded-xl border border-slate-200 px-3 py-2 text-xs">
                  <span className="font-extrabold text-teal-800">التشخيص (Diagnosis): </span>
                  <span dir="ltr" className="font-bold text-slate-900">
                    {documentData.diagnosis}
                  </span>
                </div>
              )}

              {documentData.docType === 'referral' ? (
                <div className="space-y-3 rounded-2xl border border-slate-200 p-4 text-xs leading-relaxed">
                  <div className="text-sm font-black text-teal-900">
                    رسالة تحويل طبية (Medical Referral Letter)
                  </div>
                  {documentData.referralTo && (
                    <div className="font-extrabold text-slate-800">
                      إلى الزميل المحترم: {documentData.referralTo}
                    </div>
                  )}
                  <div className="whitespace-pre-line text-slate-800">
                    {documentData.referralBody}
                  </div>
                </div>
              ) : (
                <>
                  {safeMeds.length > 0 && (
                    <div>
                      <div className="mb-2 flex items-center gap-2 border-b border-slate-200 pb-1">
                        <span className="font-serif text-2xl font-black italic text-teal-700">
                          Rx
                        </span>
                        <span className="text-xs font-extrabold text-slate-600">
                          العلاج الموصوف (Medications)
                        </span>
                      </div>

                      <div className="divide-y divide-slate-200">
                        {safeMeds.map((med, idx) => (
                          <div key={`${med.drugName}_${idx}`} className="py-2.5 text-xs">
                            <div dir="ltr" className="flex items-center justify-between font-black text-slate-900">
                              <span>
                                {idx + 1}. {med.drugName} {med.dosage ? `(${med.dosage})` : ''}
                              </span>
                              <span className="text-teal-800">
                                {med.frequency} {med.duration ? `• ${med.duration}` : ''}
                              </span>
                            </div>
                            {med.instructions && (
                              <div className="mt-0.5 text-[11px] font-semibold text-slate-600">
                                {med.instructions}
                              </div>
                            )}
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {safeLabs.length > 0 && (
                    <div className="rounded-xl border border-slate-200 p-3">
                      <div className="mb-1.5 text-xs font-extrabold text-teal-900">
                        التحاليل والفحوصات المطلوبة (Investigations):
                      </div>
                      <ul dir="ltr" className="grid grid-cols-2 gap-1 text-xs font-bold text-slate-800">
                        {safeLabs.map((lab, i) => (
                          <li key={`${lab}_${i}`}>• {lab}</li>
                        ))}
                      </ul>
                    </div>
                  )}
                </>
              )}
            </div>
          </div>

          {/* تذييل الوصفة + ختم العيادة المرفوع */}
          <div className="mt-8 border-t border-slate-300 pt-3">
            <div className="flex items-end justify-between gap-4">
              <div className="text-[11px] font-semibold text-slate-600">
                <div>{branding.addressAr}</div>
                <div>{branding.phone}</div>
              </div>

              {/* منطقة التوقيع وختم العيادة */}
              <div className="relative flex min-w-[170px] flex-col items-center text-center">
                {branding.clinicStampDataUrl && (
                  <img
                    src={branding.clinicStampDataUrl}
                    alt="ختم العيادة"
                    style={{ opacity: branding.stampOpacity ?? 0.9 }}
                    className="pointer-events-none -mb-3 h-20 w-28 object-contain mix-blend-multiply"
                  />
                )}
                <div className="w-full border-t border-dashed border-slate-400 pt-1 text-[11px] font-extrabold text-slate-800">
                  توقيع وختم الطبيب
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
