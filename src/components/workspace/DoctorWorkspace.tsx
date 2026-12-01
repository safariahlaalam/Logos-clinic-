'use client';

import React, { useState, useEffect } from 'react';
import {
  Stethoscope,
  FlaskConical,
  Pill,
  Mic,
  Send,
  Printer,
  FileText,
  FileCheck2,
  CheckCircle2,
  Plus,
  Trash2,
  ArrowRight,
  Save,
  Sparkles,
} from 'lucide-react';
import {
  ClinicSettings,
  ClinicalVisit,
  PatientRecord,
  PrescriptionItem,
  DiagnosticOrderItem,
  PrintDocumentMode,
  VoiceFullReportResult,
  ReferralLetterData,
  AnatomicalPinMark,
  AnatomySnapshot,
  BeforeAfterPhotoPair,
  SessionTrackerState,
} from '@/types/logos';
import {
  SPECIALTIES_CONFIG,
  isBeforeAfterAllowedForSpecialty,
} from '@/config/specialties';
import { SmartAutocompleteInput } from '@/components/ui/SmartAutocompleteInput';
import { DentalJaw3D } from '@/components/specialty/DentalJaw3D';
import { PediatricsCareTools } from '@/components/specialty/PediatricsCareTools';
import { AestheticBeforeAfterPanel } from '@/components/specialty/AestheticBeforeAfterPanel';
import { VoiceFullReportModal } from '@/components/ai/VoiceFullReportModal';
import { ReferralSheetModal } from '@/components/workspace/ReferralSheetModal';
import { PrescriptionPreviewModal } from '@/components/PrescriptionPreviewModal';

interface DoctorWorkspaceProps {
  clinicSettings: ClinicSettings;
  visit: ClinicalVisit;
  patient?: PatientRecord;
  onSaveVisit: (
    updatedVisit: ClinicalVisit,
    updatedPatientPatch?: Partial<PatientRecord>
  ) => void;
  onBackToQueue: () => void;
}

type ConsultationStep = 1 | 2 | 3;

export function DoctorWorkspace({
  clinicSettings,
  visit,
  patient,
  onSaveVisit,
  onBackToQueue,
}: DoctorWorkspaceProps) {
  const [step, setStep] = useState<ConsultationStep>(1);
  const [draftVisit, setDraftVisit] = useState<ClinicalVisit>(visit);

  // Patient aesthetic gallery & session trackers
  const [beforeAfterGallery, setBeforeAfterGallery] = useState<BeforeAfterPhotoPair[]>(
    patient?.beforeAfterGallery || []
  );
  const [sessionTrackers, setSessionTrackers] = useState<SessionTrackerState[]>(
    patient?.sessionTrackers || []
  );

  // Unified Labs & Radiology input state
  const [diagType, setDiagType] = useState<'lab' | 'radiology'>('lab');
  const [diagName, setDiagName] = useState('');
  const [diagUrgency, setDiagUrgency] = useState<'routine' | 'urgent'>('routine');
  const [diagNotes, setDiagNotes] = useState('');

  // Prescription input state
  const [drugName, setDrugName] = useState('');
  const [genericName, setGenericName] = useState('');
  const [dosage, setDosage] = useState('');
  const [frequency, setFrequency] = useState('مرتين يومياً');
  const [duration, setDuration] = useState('5 أيام');
  const [instructions, setInstructions] = useState('بعد الطعام');

  // Modals state
  const [isVoiceModalOpen, setIsVoiceModalOpen] = useState(false);
  const [isReferralModalOpen, setIsReferralModalOpen] = useState(false);
  const [printModalState, setPrintModalState] = useState<{
    open: boolean;
    mode: PrintDocumentMode;
  }>({ open: false, mode: 'full_report_with_rx' });

  const [savedFeedback, setSavedFeedback] = useState(false);

  useEffect(() => {
    setDraftVisit(visit);
  }, [visit]);

  useEffect(() => {
    if (patient) {
      setBeforeAfterGallery(patient.beforeAfterGallery || []);
      setSessionTrackers(patient.sessionTrackers || []);
    }
  }, [patient]);

  const specConfig =
    SPECIALTIES_CONFIG[clinicSettings.specialtyId] || SPECIALTIES_CONFIG.general_surgery;

  // ==========================================================================
  // Handlers: 3D Anatomy Pins & Optional Snapshot Attachment
  // ==========================================================================
  const handleAddAnatomyPin = (pin: AnatomicalPinMark) => {
    const nextPins = [...(draftVisit.anatomyPins || []), pin];
    let nextSnapshots = draftVisit.anatomySnapshots || [];

    // إرفاق تلقائي بالتقرير فقط إذا فعّله الطبيب من الإعدادات
    if (clinicSettings.autoAttach3DToReport) {
      const autoSnap: AnatomySnapshot = {
        id: `auto-snap-${Date.now()}`,
        modelType: pin.modelType,
        imageDataUrl: '',
        pins: nextPins,
        caption: 'تأشير تشريحي تلقائي',
        createdAt: new Date().toISOString(),
      };
      nextSnapshots = [autoSnap];
    }

    setDraftVisit({
      ...draftVisit,
      anatomyPins: nextPins,
      anatomySnapshots: nextSnapshots,
    });
  };

  const handleRemoveAnatomyPin = (pinId: string) => {
    const nextPins = (draftVisit.anatomyPins || []).filter((p) => p.id !== pinId);
    setDraftVisit({
      ...draftVisit,
      anatomyPins: nextPins,
    });
  };

  const handleCaptureAnatomySnapshot = (snapshot: AnatomySnapshot) => {
    setDraftVisit({
      ...draftVisit,
      anatomySnapshots: [...(draftVisit.anatomySnapshots || []), snapshot],
    });
  };

  // ==========================================================================
  // Handlers: Unified Labs & Radiology
  // ==========================================================================
  const handleAddDiagnostic = () => {
    if (!diagName.trim()) return;
    const item: DiagnosticOrderItem = {
      id: `dg-${Date.now()}`,
      type: diagType,
      name: diagName.trim(),
      urgency: diagUrgency,
      notes: diagNotes.trim() || undefined,
    };
    setDraftVisit({
      ...draftVisit,
      diagnostics: [...(draftVisit.diagnostics || []), item],
    });
    setDiagName('');
    setDiagNotes('');
  };

  const handleRemoveDiagnostic = (id: string) => {
    setDraftVisit({
      ...draftVisit,
      diagnostics: (draftVisit.diagnostics || []).filter((d) => d.id !== id),
    });
  };

  // ==========================================================================
  // Handlers: Medications / Prescription
  // ==========================================================================
  const handleAddPrescription = () => {
    if (!drugName.trim()) return;
    const rx: PrescriptionItem = {
      id: `rx-${Date.now()}`,
      drugName: drugName.trim(),
      genericName: genericName.trim() || undefined,
      dosage: dosage.trim() || '1 حبة',
      frequency: frequency.trim() || 'مرتين يومياً',
      duration: duration.trim() || '5 أيام',
      instructions: instructions.trim() || undefined,
    };
    setDraftVisit({
      ...draftVisit,
      prescriptions: [...(draftVisit.prescriptions || []), rx],
    });
    setDrugName('');
    setGenericName('');
    setDosage('');
  };

  const handleRemovePrescription = (id: string) => {
    setDraftVisit({
      ...draftVisit,
      prescriptions: (draftVisit.prescriptions || []).filter((r) => r.id !== id),
    });
  };

  // ==========================================================================
  // Handler: Apply Voice-to-Full-Report AI Result
  // ==========================================================================
  const handleApplyVoiceFullReport = (res: VoiceFullReportResult) => {
    setDraftVisit((prev) => ({
      ...prev,
      chiefComplaint: res.chiefComplaint || prev.chiefComplaint,
      historyOfPresentIllness: res.historyOfPresentIllness || prev.historyOfPresentIllness,
      examinationFindings: res.physicalExamination || prev.examinationFindings,
      diagnosis: res.provisionalDiagnosis || prev.diagnosis,
      procedures:
        res.proceduresPerformed.length > 0
          ? [...(prev.procedures || []), ...res.proceduresPerformed]
          : prev.procedures,
      diagnostics:
        res.diagnosticOrders.length > 0
          ? [...(prev.diagnostics || []), ...res.diagnosticOrders]
          : prev.diagnostics,
      prescriptions:
        res.medications.length > 0
          ? [...(prev.prescriptions || []), ...res.medications]
          : prev.prescriptions,
      clinicalAdvice: res.treatmentPlanAndAdvice || prev.clinicalAdvice,
    }));
  };

  // ==========================================================================
  // Handler: Save Visit & Trigger Print
  // ==========================================================================
  const persistCurrentVisit = (markCompleted = false) => {
    const updated: ClinicalVisit = {
      ...draftVisit,
      status: markCompleted ? 'completed' : draftVisit.status,
      updatedAt: new Date().toISOString(),
    };
    setDraftVisit(updated);
    onSaveVisit(updated, {
      beforeAfterGallery,
      sessionTrackers,
      updatedAt: new Date().toISOString(),
    });
    setSavedFeedback(true);
    setTimeout(() => setSavedFeedback(false), 2500);
  };

  const handleOpenPrintMode = (mode: PrintDocumentMode) => {
    persistCurrentVisit(true);
    setPrintModalState({ open: true, mode });
  };

  const handleSaveReferral = (refData: ReferralLetterData, triggerPrint: boolean) => {
    const updated: ClinicalVisit = {
      ...draftVisit,
      referralLetter: refData,
      updatedAt: new Date().toISOString(),
    };
    setDraftVisit(updated);
    onSaveVisit(updated);
    if (triggerPrint) {
      setPrintModalState({ open: true, mode: 'referral_letter' });
    }
  };

  return (
    <div className="space-y-4">
      {/* Top Patient Bar & Hover-Expand Action Icons */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white px-4 py-3 shadow-xs">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={onBackToQueue}
            className="group inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-bold text-slate-700 transition-all hover:scale-105 hover:bg-slate-100"
            title="العودة لقائمة الانتظار"
          >
            <ArrowRight className="h-4 w-4" />
            <span>القائمة</span>
          </button>

          <div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="rounded-lg bg-teal-600 px-2 py-0.5 text-xs font-black text-white">
                #{draftVisit.queueNumber}
              </span>
              <h2 className="text-sm font-extrabold text-slate-900">
                {draftVisit.patientName}
              </h2>
              <span className="text-xs text-slate-500">
                ({draftVisit.patientAge} سنة •{' '}
                {draftVisit.patientGender === 'male' ? 'ذكر' : 'أنثى'})
              </span>
            </div>
            <p className="text-[11px] text-slate-500">
              الاختصاص: <strong style={{ color: specConfig.accentColor }}>{specConfig.nameAr}</strong>
            </p>
          </div>
        </div>

        {/* Hover-Expand Specialty Tools: Voice Full Report + Referral Sheet + Save */}
        <div className="flex flex-wrap items-center gap-2">
          {/* 1. التقرير الصوتي الكامل بالذكاء الاصطناعي */}
          <button
            type="button"
            onClick={() => setIsVoiceModalOpen(true)}
            className="group inline-flex items-center gap-2 rounded-xl bg-gradient-to-l from-teal-600 to-teal-700 px-3.5 py-2.5 text-xs font-bold text-white shadow-sm transition-all duration-200 hover:scale-105 hover:shadow-md"
          >
            <Mic className="h-4 w-4 transition-transform group-hover:scale-125" />
            <span>التقرير الصوتي الكامل AI</span>
          </button>

          {/* 2. ورقة التحويل المنفصلة */}
          <button
            type="button"
            onClick={() => setIsReferralModalOpen(true)}
            className="group inline-flex items-center gap-2 rounded-xl border border-indigo-200 bg-indigo-50 px-3.5 py-2.5 text-xs font-bold text-indigo-800 transition-all duration-200 hover:scale-105 hover:bg-indigo-100"
          >
            <Send className="h-4 w-4 transition-transform group-hover:scale-125" />
            <span>ورقة تحويل طبي</span>
          </button>

          {/* 3. حفظ الزيارة */}
          <button
            type="button"
            onClick={() => persistCurrentVisit(false)}
            className="group inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-xs font-bold text-slate-800 transition-all duration-200 hover:scale-105 hover:bg-slate-50"
          >
            <Save className="h-4 w-4 text-teal-600 transition-transform group-hover:scale-125" />
            <span>{savedFeedback ? 'تم الحفظ ✓' : 'حفظ'}</span>
          </button>
        </div>
      </div>

      {/* ====================================================================
          3-STEP WORKFLOW BAR (تكبير الأيقونة وإظهار اسم العملية بوضوح عند التمرير)
         ==================================================================== */}
      <div className="grid grid-cols-3 gap-2.5 rounded-2xl border border-slate-200 bg-white p-2 shadow-xs">
        {[
          {
            id: 1 as ConsultationStep,
            title: '1. الفحص والتشخيص والإجراءات',
            shortTitle: 'الفحص والتشخيص',
            icon: Stethoscope,
          },
          {
            id: 2 as ConsultationStep,
            title: '2. التحاليل المختبرية والأشعة',
            shortTitle: 'التحاليل والأشعة',
            icon: FlaskConical,
          },
          {
            id: 3 as ConsultationStep,
            title: '3. العلاج والوصفة وخيارات الطباعة',
            shortTitle: 'الأدوية والطباعة',
            icon: Pill,
          },
        ].map((item) => {
          const Icon = item.icon;
          const active = step === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setStep(item.id)}
              className={`group flex items-center justify-center gap-2.5 rounded-xl px-3 py-3 text-xs font-bold transition-all duration-200 hover:scale-[1.02] ${
                active
                  ? 'bg-teal-600 text-white shadow-sm'
                  : 'bg-slate-50 text-slate-700 hover:bg-teal-50 hover:text-teal-900'
              }`}
            >
              <Icon
                className={`h-5 w-5 shrink-0 transition-transform duration-200 group-hover:scale-125 ${
                  active ? 'text-white' : 'text-teal-600'
                }`}
              />
              <span className="hidden sm:inline">{item.title}</span>
              <span className="sm:hidden">{item.shortTitle}</span>
            </button>
          );
        })}
      </div>

      {/* ====================================================================
          STEP 1: الفحص السريري، التشخيص، المجسم 3D، وأدوات الاختصاص
         ==================================================================== */}
      {step === 1 && (
        <div className="space-y-4">
          {/* الشكوى والقصة والفحص والتشخيص مع إكمال تلقائي فوري في كل حقل */}
          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs space-y-4">
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              <SmartAutocompleteInput
                label="الشكوى الرئيسية والقصة المرضية (Chief Complaint & History)"
                value={draftVisit.chiefComplaint}
                onChange={(val) => setDraftVisit({ ...draftVisit, chiefComplaint: val })}
                fieldType="complaint"
                specialtyId={clinicSettings.specialtyId}
                multiline
                rows={3}
                placeholder="اكتب أول حرفين لاختيار الشكوى أو القصة المرضية..."
              />

              <SmartAutocompleteInput
                label="نتائج الفحص السريري (Clinical Examination)"
                value={draftVisit.examinationFindings}
                onChange={(val) =>
                  setDraftVisit({ ...draftVisit, examinationFindings: val })
                }
                fieldType="examination"
                specialtyId={clinicSettings.specialtyId}
                multiline
                rows={3}
                placeholder="اكتب أول حرفين لإدراج قوالب الفحص السريري..."
              />
            </div>

            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              <SmartAutocompleteInput
                label="التشخيص الطبي (Diagnosis)"
                value={draftVisit.diagnosis}
                onChange={(val) => setDraftVisit({ ...draftVisit, diagnosis: val })}
                fieldType="diagnosis"
                specialtyId={clinicSettings.specialtyId}
                placeholder="اكتب أول حرفين من التشخيص..."
              />

              <div>
                <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                  ملاحظات إضافية أو موعد المراجعة القادمة
                </label>
                <div className="grid grid-cols-2 gap-2">
                  <input
                    type="text"
                    value={draftVisit.clinicalAdvice}
                    onChange={(e) =>
                      setDraftVisit({ ...draftVisit, clinicalAdvice: e.target.value })
                    }
                    placeholder="إرشادات عامة..."
                    className="rounded-xl border border-slate-200 px-3 py-2 text-xs"
                  />
                  <input
                    type="date"
                    value={draftVisit.nextFollowUpDate || ''}
                    onChange={(e) =>
                      setDraftVisit({ ...draftVisit, nextFollowUpDate: e.target.value })
                    }
                    className="rounded-xl border border-slate-200 px-3 py-2 text-xs"
                  />
                </div>
              </div>
            </div>
          </div>

          {/* 1. لوحة طب الأطفال التفاعلية (بديل الـ 3D لطب الأطفال) */}
          {specConfig.enablePediatricsTools && (
            <PediatricsCareTools
              patientAgeYears={draftVisit.patientAge}
              value={draftVisit.pediatricsData}
              onChange={(pedData) =>
                setDraftVisit({ ...draftVisit, pediatricsData: pedData })
              }
              onAddCalculatedDrugToPrescription={(rx) =>
                setDraftVisit((prev) => ({
                  ...prev,
                  prescriptions: [...(prev.prescriptions || []), rx],
                }))
              }
            />
          )}

          {/* 2. المجسم ثلاثي الأبعاد المخصص للاختصاص (لا يظهر في طب الأطفال) */}
          {!specConfig.enablePediatricsTools && specConfig.primary3DModel !== 'none' && (
            <DentalJaw3D
              specialtyId={clinicSettings.specialtyId}
              primaryModel={specConfig.primary3DModel}
              secondaryModel={specConfig.secondary3DModel}
              pins={draftVisit.anatomyPins || []}
              onAddPin={handleAddAnatomyPin}
              onRemovePin={handleRemoveAnatomyPin}
              onCaptureSnapshot={handleCaptureAnatomySnapshot}
              autoAttachToReport={clinicSettings.autoAttach3DToReport}
            />
          )}

          {/* 3. معرض قبل وبعد وقسم الليزر والحقن (محصور بالتجميل والأسنان والجلدية فقط) */}
          {isBeforeAfterAllowedForSpecialty(clinicSettings.specialtyId) && (
            <AestheticBeforeAfterPanel
              specialtyId={clinicSettings.specialtyId}
              patientId={draftVisit.patientId}
              visitId={draftVisit.id}
              procedures={draftVisit.procedures || []}
              onChangeProcedures={(procs) =>
                setDraftVisit({ ...draftVisit, procedures: procs })
              }
              beforeAfterGallery={beforeAfterGallery}
              onChangeGallery={setBeforeAfterGallery}
              sessionTrackers={sessionTrackers}
              onChangeSessionTrackers={setSessionTrackers}
            />
          )}

          {/* 4. إجراءات سريعة لبقية الاختصاصات غير التجميلية */}
          {!isBeforeAfterAllowedForSpecialty(clinicSettings.specialtyId) &&
            specConfig.proceduresTemplates.length > 0 && (
              <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
                <h3 className="mb-2.5 text-xs font-bold text-slate-800">
                  الإجراءات السريرية والتشخيصية السريعة ({specConfig.nameAr})
                </h3>
                <div className="flex flex-wrap gap-2">
                  {specConfig.proceduresTemplates.map((pt, idx) => {
                    const exists = (draftVisit.procedures || []).some(
                      (p) => p.name === pt.name
                    );
                    return (
                      <button
                        key={idx}
                        type="button"
                        onClick={() => {
                          if (exists) {
                            setDraftVisit({
                              ...draftVisit,
                              procedures: (draftVisit.procedures || []).filter(
                                (p) => p.name !== pt.name
                              ),
                            });
                          } else {
                            setDraftVisit({
                              ...draftVisit,
                              procedures: [
                                ...(draftVisit.procedures || []),
                                { id: `proc-${Date.now()}-${idx}`, ...pt },
                              ],
                            });
                          }
                        }}
                        className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-semibold transition ${
                          exists
                            ? 'bg-teal-600 text-white'
                            : 'border border-slate-200 bg-slate-50 text-slate-700 hover:bg-teal-50'
                        }`}
                      >
                        {exists ? <CheckCircle2 className="h-3.5 w-3.5" /> : <Plus className="h-3.5 w-3.5" />}
                        <span>{pt.name}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

          <div className="flex justify-end">
            <button
              type="button"
              onClick={() => setStep(2)}
              className="rounded-xl bg-teal-600 px-6 py-2.5 text-xs font-bold text-white shadow-sm hover:bg-teal-700"
            >
              التالي: التحاليل والأشعة ←
            </button>
          </div>
        </div>
      )}

      {/* ====================================================================
          STEP 2: خانة موحدة للتحاليل المختبرية والفحوصات الشعاعية (Labs & Radiology)
         ==================================================================== */}
      {step === 2 && (
        <div className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
            <div className="flex items-center gap-2">
              <FlaskConical className="h-5 w-5 text-sky-600" />
              <div>
                <h3 className="text-sm font-bold text-slate-900">
                  التحاليل المختبرية والفحوصات الشعاعية (مساحة موحدة)
                </h3>
                <p className="text-xs text-slate-500">
                  أضف التحاليل والأشعة المطلوبة للمريض مع إكمال تلقائي فوري حسب اختصاصك
                </p>
              </div>
            </div>

            <div className="flex rounded-xl border border-slate-200 bg-slate-50 p-1 text-xs">
              <button
                type="button"
                onClick={() => setDiagType('lab')}
                className={`rounded-lg px-3 py-1 font-bold transition ${
                  diagType === 'lab' ? 'bg-sky-600 text-white' : 'text-slate-600'
                }`}
              >
                تحليل مختبري (Lab)
              </button>
              <button
                type="button"
                onClick={() => setDiagType('radiology')}
                className={`rounded-lg px-3 py-1 font-bold transition ${
                  diagType === 'radiology' ? 'bg-indigo-600 text-white' : 'text-slate-600'
                }`}
              >
                أشعة / سونار / رنين (Radiology)
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 md:grid-cols-12">
            <div className="md:col-span-6">
              <SmartAutocompleteInput
                label="اسم التحليل أو الفحص الشعاعي"
                value={diagName}
                onChange={setDiagName}
                fieldType="diagnostic"
                specialtyId={clinicSettings.specialtyId}
                placeholder="اكتب أول حرفين: CBC, HbA1c, MRI, Ultrasound, OPG..."
              />
            </div>

            <div className="md:col-span-2">
              <label className="mb-1.5 block text-xs font-semibold text-slate-700">الأولوية</label>
              <select
                value={diagUrgency}
                onChange={(e) => setDiagUrgency(e.target.value as 'routine' | 'urgent')}
                className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-xs font-semibold"
              >
                <option value="routine">اعتيادي (Routine)</option>
                <option value="urgent">مستعجل (Urgent)</option>
              </select>
            </div>

            <div className="md:col-span-2">
              <label className="mb-1.5 block text-xs font-semibold text-slate-700">ملاحظة</label>
              <input
                type="text"
                value={diagNotes}
                onChange={(e) => setDiagNotes(e.target.value)}
                placeholder="صائم / مع صبغة..."
                className="w-full rounded-xl border border-slate-200 px-3 py-2.5 text-xs"
              />
            </div>

            <div className="flex items-end md:col-span-2">
              <button
                type="button"
                onClick={handleAddDiagnostic}
                className="flex w-full items-center justify-center gap-1 rounded-xl bg-sky-600 py-2.5 text-xs font-bold text-white hover:bg-sky-700"
              >
                <Plus className="h-4 w-4" />
                <span>إضافة</span>
              </button>
            </div>
          </div>

          {/* Quick One-Click Specialty Diagnostics */}
          <div className="flex flex-wrap gap-1.5 pt-1">
            {specConfig.commonDiagnostics.map((cd, i) => (
              <button
                key={i}
                type="button"
                onClick={() =>
                  setDraftVisit({
                    ...draftVisit,
                    diagnostics: [
                      ...(draftVisit.diagnostics || []),
                      {
                        id: `dg-q-${Date.now()}-${i}`,
                        type: cd.type === 'radiology' ? 'radiology' : 'lab',
                        name: cd.name,
                        urgency: cd.urgency || 'routine',
                      },
                    ],
                  })
                }
                className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-[11px] font-medium text-slate-700 hover:border-sky-300 hover:bg-sky-50"
              >
                <Sparkles className="h-3 w-3 text-sky-600" />
                <span>+ {cd.name}</span>
              </button>
            ))}
          </div>

          {/* Added Diagnostics List */}
          {(draftVisit.diagnostics || []).length > 0 && (
            <div className="space-y-2 border-t border-slate-100 pt-3">
              {(draftVisit.diagnostics || []).map((dg) => (
                <div
                  key={dg.id}
                  className="flex items-center justify-between rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-xs"
                >
                  <div className="flex items-center gap-2">
                    <span
                      className={`rounded px-2 py-0.5 text-[10px] font-bold text-white ${
                        dg.type === 'radiology' ? 'bg-indigo-600' : 'bg-sky-600'
                      }`}
                    >
                      {dg.type === 'radiology' ? 'أشعة' : 'تحليل'}
                    </span>
                    <span className="font-bold text-slate-900">{dg.name}</span>
                    {dg.urgency === 'urgent' && (
                      <span className="rounded bg-rose-100 px-1.5 py-0.5 text-[10px] font-bold text-rose-700">
                        مستعجل
                      </span>
                    )}
                    {dg.notes && <span className="text-slate-500">({dg.notes})</span>}
                  </div>
                  <button
                    type="button"
                    onClick={() => handleRemoveDiagnostic(dg.id)}
                    className="text-rose-500 hover:text-rose-700"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              ))}
            </div>
          )}

          <div className="flex items-center justify-between pt-2">
            <button
              type="button"
              onClick={() => setStep(1)}
              className="rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-bold text-slate-700"
            >
              → السابق: الفحص والتشخيص
            </button>
            <button
              type="button"
              onClick={() => setStep(3)}
              className="rounded-xl bg-teal-600 px-6 py-2.5 text-xs font-bold text-white shadow-sm hover:bg-teal-700"
            >
              التالي: الأدوية والطباعة ←
            </button>
          </div>
        </div>
      )}

      {/* ====================================================================
          STEP 3: الأدوية والوصفة العلاجية + خيارات الطباعة الثلاثة الواضحة
         ==================================================================== */}
      {step === 3 && (
        <div className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
          <div className="flex items-center justify-between border-b border-slate-100 pb-3">
            <div className="flex items-center gap-2">
              <Pill className="h-5 w-5 text-teal-600" />
              <div>
                <h3 className="text-sm font-bold text-slate-900">
                  الوصفة العلاجية (Medications) وخيارات الطباعة
                </h3>
                <p className="text-xs text-slate-500">
                  اختر الدواء بالإكمال التلقائي الفوري ثم اختر نمط الطباعة المناسب
                </p>
              </div>
            </div>
          </div>

          {/* Add Medication Form */}
          <div className="grid grid-cols-1 gap-3 md:grid-cols-12">
            <div className="md:col-span-4">
              <SmartAutocompleteInput
                label="اسم الدواء (إكمال تلقائي فوري)"
                value={drugName}
                onChange={setDrugName}
                onSelectSuggestion={(item) => {
                  const matched = specConfig.commonMedications.find(
                    (m) => m.drugName === item.value
                  );
                  if (matched) {
                    setGenericName(matched.genericName || '');
                    setDosage(matched.dosage);
                    setFrequency(matched.frequency);
                    setDuration(matched.duration);
                    setInstructions(matched.instructions || 'بعد الطعام');
                  }
                }}
                fieldType="medication"
                specialtyId={clinicSettings.specialtyId}
                dir="ltr"
                placeholder="Augmentin, Panadol, Concor..."
              />
            </div>

            <div className="md:col-span-2">
              <label className="mb-1.5 block text-xs font-semibold text-slate-700">الجرعة</label>
              <input
                type="text"
                value={dosage}
                onChange={(e) => setDosage(e.target.value)}
                placeholder="1 حبة / 5 مل"
                className="w-full rounded-xl border border-slate-200 px-3 py-2.5 text-xs"
              />
            </div>

            <div className="md:col-span-2">
              <label className="mb-1.5 block text-xs font-semibold text-slate-700">التكرار</label>
              <input
                type="text"
                value={frequency}
                onChange={(e) => setFrequency(e.target.value)}
                placeholder="مرتين يومياً"
                className="w-full rounded-xl border border-slate-200 px-3 py-2.5 text-xs"
              />
            </div>

            <div className="md:col-span-2">
              <label className="mb-1.5 block text-xs font-semibold text-slate-700">المدة</label>
              <input
                type="text"
                value={duration}
                onChange={(e) => setDuration(e.target.value)}
                placeholder="5 أيام"
                className="w-full rounded-xl border border-slate-200 px-3 py-2.5 text-xs"
              />
            </div>

            <div className="flex items-end md:col-span-2">
              <button
                type="button"
                onClick={handleAddPrescription}
                className="flex w-full items-center justify-center gap-1 rounded-xl bg-teal-600 py-2.5 text-xs font-bold text-white hover:bg-teal-700"
              >
                <Plus className="h-4 w-4" />
                <span>إضافة دواء</span>
              </button>
            </div>
          </div>

          {/* Current Prescription Items */}
          {(draftVisit.prescriptions || []).length > 0 && (
            <div className="space-y-2 border-t border-slate-100 pt-3">
              {(draftVisit.prescriptions || []).map((rx, idx) => (
                <div
                  key={rx.id}
                  className="flex items-center justify-between rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-xs"
                >
                  <div>
                    <span className="ml-2 font-black text-teal-700">{idx + 1}.</span>
                    <strong className="text-slate-900" dir="ltr">
                      {rx.drugName}
                    </strong>
                    <span className="mr-2 text-slate-600">
                      — {rx.dosage} • {rx.frequency} • {rx.duration}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleRemovePrescription(rx.id)}
                    className="text-rose-500 hover:text-rose-700"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              ))}
            </div>
          )}

          {/* ================================================================
              خيارات الطباعة الثلاثة المطلوبة عند الوصول للأدوية
             ================================================================ */}
          <div className="mt-4 rounded-2xl border border-teal-200 bg-teal-50/40 p-4">
            <h4 className="mb-3 flex items-center gap-1.5 text-xs font-bold text-teal-950">
              <Printer className="h-4 w-4 text-teal-600" />
              <span>خيارات الطباعة المعتمدة للزيارة:</span>
            </h4>

            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
              <button
                type="button"
                onClick={() => handleOpenPrintMode('prescription_only')}
                className="flex items-center justify-center gap-2 rounded-xl border border-teal-300 bg-white px-4 py-3 text-xs font-bold text-teal-900 shadow-xs transition hover:bg-teal-600 hover:text-white"
              >
                <Pill className="h-4 w-4" />
                <span>1. طباعة الوصفة فقط</span>
              </button>

              <button
                type="button"
                onClick={() => handleOpenPrintMode('full_report_without_rx')}
                className="flex items-center justify-center gap-2 rounded-xl border border-slate-300 bg-white px-4 py-3 text-xs font-bold text-slate-800 shadow-xs transition hover:bg-slate-800 hover:text-white"
              >
                <FileText className="h-4 w-4" />
                <span>2. طباعة التقرير الطبي بدون الأدوية</span>
              </button>

              <button
                type="button"
                onClick={() => handleOpenPrintMode('full_report_with_rx')}
                className="flex items-center justify-center gap-2 rounded-xl bg-teal-600 px-4 py-3 text-xs font-bold text-white shadow-sm transition hover:bg-teal-700"
              >
                <FileCheck2 className="h-4 w-4" />
                <span>3. طباعة التقرير الكامل والوصفة معاً</span>
              </button>
            </div>
          </div>

          <div className="flex justify-start pt-1">
            <button
              type="button"
              onClick={() => setStep(2)}
              className="rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-bold text-slate-700"
            >
              → السابق: التحاليل والأشعة
            </button>
          </div>
        </div>
      )}

      {/* Modals */}
      <VoiceFullReportModal
        isOpen={isVoiceModalOpen}
        onClose={() => setIsVoiceModalOpen(false)}
        specialtyId={clinicSettings.specialtyId}
        patientName={draftVisit.patientName}
        patientAge={draftVisit.patientAge}
        patientGender={draftVisit.patientGender}
        onApplyReport={handleApplyVoiceFullReport}
      />

      <ReferralSheetModal
        isOpen={isReferralModalOpen}
        onClose={() => setIsReferralModalOpen(false)}
        clinicSettings={clinicSettings}
        visit={draftVisit}
        initialReferral={draftVisit.referralLetter}
        onSaveAndPrint={handleSaveReferral}
      />

      <PrescriptionPreviewModal
        isOpen={printModalState.open}
        onClose={() => setPrintModalState({ ...printModalState, open: false })}
        clinicSettings={clinicSettings}
        visit={draftVisit}
        initialMode={printModalState.mode}
        referralData={draftVisit.referralLetter}
      />
    </div>
  );
}
