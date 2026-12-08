'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  History,
  Stethoscope,
  FlaskConical,
  ClipboardList,
  Pill,
  Share2,
  Printer,
  Mic,
  Plus,
  Trash2,
  Scan,
  Microscope,
  Syringe,
  FileText,
  Bookmark,
  BookmarkPlus,
  User,
  AlertTriangle,
} from 'lucide-react';
import {
  ClinicSettings,
  ClinicalVisit,
  PatientRecord,
  UiLanguage,
} from '@/types/logos';
import { SmartAutocompleteInput } from '@/components/ui/SmartAutocompleteInput';
import {
  PrintableOrderItem,
  PrintTriggerContext,
  UniversalPrintSelectorModal,
} from '@/components/print/UniversalPrintSelectorModal';
import {
  AiScribeTargetSections,
  VoiceFullReportModal,
} from '@/components/VoiceFullReportModal';
import {
  SmartMedicalTemplate,
  clearLocalCustomTemplates,
  getTemplatesForSpecialty,
  loadCustomTemplates,
  saveCustomTemplate,
} from '@/lib/smart-templates';
import type { StructuredScribePayload } from '@/app/api/ai-scribe/route';

export type ConsultationStageId =
  | 'hx'
  | 'examination'
  | 'investigations'
  | 'diagnosis'
  | 'prescription'
  | 'referral';

type SpecialOrderTab = 'lab' | 'radiology' | 'histopathology' | 'procedure';

export interface ConsultationWorkflowPanelProps {
  clinicSettings: ClinicSettings;
  patient: PatientRecord;
  visit: ClinicalVisit;
  onChangeVisit: (nextVisit: ClinicalVisit) => void;
  onActiveFieldChange?: (stage: ConsultationStageId, fieldName: string) => void;
  lang?: UiLanguage;
  /** Hide the built-in patient strip when the host screen already shows one. */
  showPatientHeader?: boolean;
  /** Clinic-wide templates from the server. When given, templates are shared by every station. */
  clinicTemplates?: SmartMedicalTemplate[];
  onSaveTemplate?: (template: SmartMedicalTemplate) => Promise<{ ok: boolean; error?: string }>;
  onDeleteTemplate?: (id: string) => Promise<{ ok: boolean; error?: string }>;
}

const STAGE_ITEMS: Array<{
  id: ConsultationStageId;
  /** Short labels are shown in the step bar; full labels go in tooltip + aria. */
  shortLabel: string;
  shortLabelAr: string;
  labelAr: string;
  labelEn: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { id: 'hx', shortLabel: 'HX', shortLabelAr: 'التاريخ', labelAr: 'التاريخ المرضي', labelEn: 'Patient History (HX)', icon: History },
  { id: 'examination', shortLabel: 'Exam', shortLabelAr: 'الفحص', labelAr: 'الفحص السريري', labelEn: 'Clinical Examination', icon: Stethoscope },
  { id: 'investigations', shortLabel: 'Investigations', shortLabelAr: 'الفحوصات', labelAr: 'الفحوصات والطلبات الخاصة', labelEn: 'Investigations & Special', icon: FlaskConical },
  { id: 'diagnosis', shortLabel: 'Diagnosis', shortLabelAr: 'التشخيص', labelAr: 'التشخيص', labelEn: 'Diagnosis', icon: ClipboardList },
  { id: 'prescription', shortLabel: 'Prescription', shortLabelAr: 'الوصفة', labelAr: 'الوصفة والعلاج', labelEn: 'Prescription & Treatment', icon: Pill },
  { id: 'referral', shortLabel: 'Referral', shortLabelAr: 'الإحالة', labelAr: 'الإحالة', labelEn: 'Referral', icon: Share2 },
];

export function ConsultationWorkflowPanel({
  clinicSettings,
  patient,
  visit,
  onChangeVisit,
  onActiveFieldChange,
  lang = 'ar',
  showPatientHeader = true,
  clinicTemplates,
  onSaveTemplate,
  onDeleteTemplate,
}: ConsultationWorkflowPanelProps) {
  const isAr = lang === 'ar';
  const [activeStage, setActiveStage] = useState<ConsultationStageId>('hx');
  const [specialTab, setSpecialTab] = useState<SpecialOrderTab>('lab');

  // Extended orders state synced with visit.diagnostics + procedures
  const [orderName, setOrderName] = useState('');
  const [orderIndication, setOrderIndication] = useState('');
  const [orderInstructions, setOrderInstructions] = useState('');
  const [orderUrgency, setOrderUrgency] = useState<'routine' | 'urgent'>('routine');
  const [specialNotes, setSpecialNotes] = useState('');
  const [orderMetaMap, setOrderMetaMap] = useState<
    Record<string, { indication?: string; instructions?: string }>
  >({});

  // Prescription composer state
  const [rxDrug, setRxDrug] = useState('');
  const [rxGeneric, setRxGeneric] = useState('');
  const [rxDosage, setRxDosage] = useState('');
  const [rxRoute, setRxRoute] = useState('PO (Oral — عن طريق الفم)');
  const [rxFrequency, setRxFrequency] = useState('');
  const [rxDuration, setRxDuration] = useState('');
  const [rxInstructions, setRxInstructions] = useState('');

  // Modals
  const [voiceModalOpen, setVoiceModalOpen] = useState(false);
  const [templatesOpen, setTemplatesOpen] = useState(false);
  const [customTplTitle, setCustomTplTitle] = useState('');
  const [customTplVersion, setCustomTplVersion] = useState(0);

  // Universal Contextual Print Selector State
  const [printState, setPrintState] = useState<{
    open: boolean;
    context: PrintTriggerContext;
    focusedOrderId?: string;
  }>({ open: false, context: 'prescription' });

  const openPrint = (context: PrintTriggerContext, focusedOrderId?: string) => {
    setPrintState({ open: true, context, focusedOrderId });
  };

  const serverTemplates = Boolean(onSaveTemplate) && clinicTemplates !== undefined;
  const [tplError, setTplError] = useState<string | null>(null);
  const templates = useMemo(
    () => getTemplatesForSpecialty(clinicSettings.specialtyId, undefined, serverTemplates ? clinicTemplates : undefined),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [clinicSettings.specialtyId, customTplVersion, serverTemplates, clinicTemplates]
  );

  // One-time move of templates this browser kept locally to the shared clinic list.
  const migratedRef = useRef(false);
  useEffect(() => {
    if (!serverTemplates || !onSaveTemplate || migratedRef.current) return;
    migratedRef.current = true;
    const local = loadCustomTemplates();
    if (!local.length) return;
    const known = new Set((clinicTemplates ?? []).map((t) => t.id));
    void (async () => {
      const moved: string[] = [];
      for (const t of local) {
        if (known.has(t.id)) {
          moved.push(t.id);
          continue;
        }
        const r = await onSaveTemplate({ ...t, isCustom: true });
        // Invalid or empty local templates cannot be moved; drop them too so this does not repeat.
        if (r.ok || (r.error && !/offline|network|fetch/i.test(r.error))) moved.push(t.id);
      }
      clearLocalCustomTemplates(moved);
    })();
  }, [serverTemplates, onSaveTemplate, clinicTemplates]);

  // De-identified clinical context for field-aware typeahead
  const clinicalContext = useMemo(
    () => ({
      age: patient.age,
      gender: patient.gender,
      allergies: patient.allergies,
      chiefComplaint: visit.chiefComplaint,
      diagnosis: visit.diagnosis,
      vitals: visit.vitalSigns,
    }),
    [patient.age, patient.gender, patient.allergies, visit.chiefComplaint, visit.diagnosis, visit.vitalSigns]
  );

  const printableOrders: PrintableOrderItem[] = useMemo(
    () =>
      (visit.diagnostics || []).map((d) => ({
        id: d.id,
        type: d.type,
        name: d.name,
        urgency: d.urgency,
        indication: orderMetaMap[d.id]?.indication,
        instructions: orderMetaMap[d.id]?.instructions,
      })),
    [visit.diagnostics, orderMetaMap]
  );

  const handleStageSelect = (stage: ConsultationStageId) => {
    setActiveStage(stage);
    onActiveFieldChange?.(stage, stage);
  };

  const handleAddOrder = (e: React.FormEvent) => {
    e.preventDefault();
    if (!orderName.trim()) return;

    const id = `ord-${Date.now()}`;
    const nextDiagnostics = [
      ...(visit.diagnostics || []),
      {
        id,
        type: specialTab,
        name: orderName.trim(),
        urgency: orderUrgency,
      },
    ];

    setOrderMetaMap((prev) => ({
      ...prev,
      [id]: {
        indication: orderIndication.trim() || undefined,
        instructions: orderInstructions.trim() || undefined,
      },
    }));

    onChangeVisit({
      ...visit,
      diagnostics: nextDiagnostics,
      updatedAt: new Date().toISOString(),
    });

    setOrderName('');
    setOrderIndication('');
    setOrderInstructions('');
    setOrderUrgency('routine');
  };

  const handleDeleteOrder = (orderId: string) => {
    onChangeVisit({
      ...visit,
      diagnostics: (visit.diagnostics || []).filter((d) => d.id !== orderId),
      updatedAt: new Date().toISOString(),
    });
  };

  const handleAddMedication = (e: React.FormEvent) => {
    e.preventDefault();
    if (!rxDrug.trim()) return;

    const routeNote = rxRoute ? `[${rxRoute}]` : '';
    const mergedInstructions = [routeNote, rxInstructions.trim()]
      .filter(Boolean)
      .join(' ');

    onChangeVisit({
      ...visit,
      prescriptions: [
        ...(visit.prescriptions || []),
        {
          id: `rx-${Date.now()}`,
          drugName: rxDrug.trim(),
          genericName: rxGeneric.trim() || undefined,
          dosage: rxDosage.trim() || 'As directed',
          frequency: rxFrequency.trim() || 'OD',
          duration: rxDuration.trim() || '7 days',
          instructions: mergedInstructions || undefined,
        },
      ],
      updatedAt: new Date().toISOString(),
    });

    setRxDrug('');
    setRxGeneric('');
    setRxDosage('');
    setRxFrequency('');
    setRxDuration('');
    setRxInstructions('');
  };

  const handleRemoveMedication = (rxId: string) => {
    onChangeVisit({
      ...visit,
      prescriptions: (visit.prescriptions || []).filter((m) => m.id !== rxId),
      updatedAt: new Date().toISOString(),
    });
  };

  const handleApplyTemplate = (tpl: SmartMedicalTemplate) => {
    const p = tpl.payload;
    const nextOrders = [...(visit.diagnostics || [])];
    const nextMeta = { ...orderMetaMap };

    (p.orders || []).forEach((o, idx) => {
      if (!nextOrders.some((ex) => ex.name.toLowerCase() === o.name.toLowerCase())) {
        const id = `ord-tpl-${Date.now()}-${idx}`;
        nextOrders.push({
          id,
          type: o.type,
          name: o.name,
          urgency: o.urgency || 'routine',
        });
        if (o.indication) nextMeta[id] = { indication: o.indication };
      }
    });
    setOrderMetaMap(nextMeta);

    const nextMeds = [...(visit.prescriptions || [])];
    (p.medications || []).forEach((m, idx) => {
      nextMeds.push({
        id: `rx-tpl-${Date.now()}-${idx}`,
        drugName: m.drugName,
        genericName: m.genericName,
        dosage: m.dosage,
        frequency: m.frequency,
        duration: m.duration,
        instructions: [m.route ? `[${m.route}]` : '', m.instructions]
          .filter(Boolean)
          .join(' '),
      });
    });

    onChangeVisit({
      ...visit,
      chiefComplaint: p.chiefComplaint || visit.chiefComplaint,
      historyOfPresentIllness: p.historyText
        ? [visit.historyOfPresentIllness, p.historyText].filter(Boolean).join('\n')
        : visit.historyOfPresentIllness,
      examinationFindings: p.examText
        ? [visit.examinationFindings, p.examText].filter(Boolean).join('\n')
        : visit.examinationFindings,
      diagnosis: p.diagnosisText || visit.diagnosis,
      clinicalAdvice: p.clinicalAdvice || visit.clinicalAdvice,
      diagnostics: nextOrders,
      prescriptions: nextMeds,
      referralLetter:
        p.referralSpecialty || p.referralReason
          ? {
              ...(visit.referralLetter || {
                referredTo: '',
                reasonForReferral: '',
                clinicalSummary: '',
              }),
              referredTo: p.referralSpecialty || visit.referralLetter?.referredTo || '',
              reasonForReferral:
                p.referralReason || visit.referralLetter?.reasonForReferral || '',
            }
          : visit.referralLetter,
      updatedAt: new Date().toISOString(),
    });

    if (p.reportNotes) {
      setSpecialNotes((prev) => [prev, p.reportNotes].filter(Boolean).join('\n'));
    }
    setTemplatesOpen(false);
  };

  const handleSaveCurrentAsTemplate = async () => {
    if (!customTplTitle.trim()) return;
    setTplError(null);
    const medications = (visit.prescriptions || [])
      .filter((m) => m.drugName?.trim())
      .map((m) => ({
        drugName: m.drugName,
        genericName: m.genericName,
        dosage: m.dosage || '',
        route: m.route || '',
        frequency: m.frequency || '',
        duration: m.duration || '',
        instructions: m.instructions,
      }));
    const orders = (visit.diagnostics || []).flatMap((d) => {
      const type = d.type === 'pathology' ? 'histopathology' : d.type;
      if (type !== 'lab' && type !== 'radiology' && type !== 'histopathology' && type !== 'procedure') return [];
      return [{ type, name: d.name, urgency: d.urgency, indication: orderMetaMap[d.id]?.indication }];
    });
    const template: SmartMedicalTemplate = {
      id: `custom-${Date.now()}`,
      nameAr: customTplTitle.trim(),
      nameEn: customTplTitle.trim(),
      // A template with medicines is a prescription template (the usual reason to save one).
      category: medications.length ? 'prescription' : 'hx',
      specialties: [clinicSettings.specialtyId],
      language: 'bilingual',
      payload: {
        chiefComplaint: visit.chiefComplaint,
        historyText: visit.historyOfPresentIllness,
        examText: visit.examinationFindings,
        diagnosisText: visit.diagnosis,
        clinicalAdvice: visit.clinicalAdvice,
        ...(medications.length ? { medications } : {}),
        ...(orders.length ? { orders } : {}),
      },
    };
    if (serverTemplates && onSaveTemplate) {
      const r = await onSaveTemplate(template);
      if (!r.ok) {
        setTplError(isAr ? `تعذر حفظ القالب: ${r.error ?? ''}` : r.error || 'Could not save the template.');
        return;
      }
    } else {
      saveCustomTemplate(template);
    }
    setCustomTplTitle('');
    setCustomTplVersion((v) => v + 1);
  };

  const handleDeleteTemplate = async (tpl: SmartMedicalTemplate) => {
    if (!onDeleteTemplate) return;
    if (!window.confirm(isAr ? `حذف القالب "${tpl.nameAr}" من كل أجهزة العيادة؟` : `Delete template "${tpl.nameEn}" for every station?`)) return;
    const r = await onDeleteTemplate(tpl.id);
    if (!r.ok) setTplError(isAr ? `تعذر حذف القالب: ${r.error ?? ''}` : r.error || 'Could not delete the template.');
  };

  const handleApplyVoiceScribe = (
    data: StructuredScribePayload,
    selected: AiScribeTargetSections
  ) => {
    const nextDiagnostics = [...(visit.diagnostics || [])];
    if (selected.diagnostics || selected.specialProcedures) {
      (data.diagnostics || []).forEach((d, idx) => {
        nextDiagnostics.push({
          id: `voice-ord-${Date.now()}-${idx}`,
          type: d.type,
          name: d.name,
          urgency: d.urgency || 'routine',
        });
      });
    }

    const nextMeds = [...(visit.prescriptions || [])];
    if (selected.medications) {
      (data.prescriptions || []).forEach((m, idx) => {
        nextMeds.push({
          id: `voice-rx-${Date.now()}-${idx}`,
          drugName: m.drugName,
          genericName: m.genericName,
          dosage: m.dosage,
          frequency: m.frequency,
          duration: m.duration,
          instructions: [m.route ? `[${m.route}]` : '', m.instructions]
            .filter(Boolean)
            .join(' '),
        });
      });
    }

    onChangeVisit({
      ...visit,
      chiefComplaint:
        selected.history && data.chiefComplaint
          ? data.chiefComplaint
          : visit.chiefComplaint,
      historyOfPresentIllness:
        selected.history && data.historyOfPresentIllness
          ? data.historyOfPresentIllness
          : visit.historyOfPresentIllness,
      examinationFindings:
        selected.examination && data.examinationFindings
          ? data.examinationFindings
          : visit.examinationFindings,
      diagnosis:
        selected.diagnosis && data.diagnosis ? data.diagnosis : visit.diagnosis,
      clinicalAdvice: data.clinicalAdvice || visit.clinicalAdvice,
      vitalSigns: {
        ...(visit.vitalSigns || {}),
        ...(data.vitalSigns || {}),
      },
      diagnostics: nextDiagnostics,
      prescriptions: nextMeds,
      referralLetter:
        selected.referralLetter && data.referralLetter?.referredToSpecialty
          ? {
              referredTo: data.referralLetter.referredToSpecialty || '',
              reasonForReferral: data.referralLetter.reasonForReferral || '',
              clinicalSummary: data.referralLetter.clinicalSummary || '',
            }
          : visit.referralLetter,
      updatedAt: new Date().toISOString(),
    });

    if (selected.specialClinicalExams && data.specialClinicalNotes) {
      setSpecialNotes((prev) =>
        [prev, data.specialClinicalNotes].filter(Boolean).join('\n')
      );
    }
  };

  const specialOrderFieldMap: Record<
    SpecialOrderTab,
    {
      typeahead: 'lab_request' | 'radiology_request' | 'histopathology_request' | 'procedure_request';
      printCtx: PrintTriggerContext;
      labelAr: string;
      labelEn: string;
      icon: React.ComponentType<{ className?: string }>;
    }
  > = {
    lab: {
      typeahead: 'lab_request',
      printCtx: 'lab_request',
      labelAr: 'المختبر (Lab)',
      labelEn: 'Laboratory',
      icon: FlaskConical,
    },
    radiology: {
      typeahead: 'radiology_request',
      printCtx: 'radiology_request',
      labelAr: 'الأشعة (Radiology)',
      labelEn: 'Radiology',
      icon: Scan,
    },
    histopathology: {
      typeahead: 'histopathology_request',
      printCtx: 'histopathology_request',
      labelAr: 'النسيج المرضي (Histopathology)',
      labelEn: 'Histopathology',
      icon: Microscope,
    },
    procedure: {
      typeahead: 'procedure_request',
      printCtx: 'procedure_request',
      labelAr: 'الإجراءات (Procedures)',
      labelEn: 'Procedures',
      icon: Syringe,
    },
  };

  return (
    <div dir={isAr ? 'rtl' : 'ltr'} className="space-y-4">
      {/* Persistent Patient Header Strip with Patient ID clearly beside Name */}
      <div
        className={`logos-card flex flex-wrap items-center gap-3 px-4 py-3 ${
          showPatientHeader ? 'justify-between' : 'justify-end'
        }`}
      >
        {showPatientHeader && (
        <div className="flex flex-wrap items-center gap-2.5">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-clinic-accentSoft text-clinic-accent">
            <User className="h-5 w-5" />
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-sm font-black text-clinic-ink">
                {patient.fullName}
              </h2>
              <span className="rounded-lg border border-clinic-accent/30 bg-clinic-accentSoft px-2 py-0.5 font-mono text-[11px] font-extrabold text-clinic-accent">
                ID: {patient.fileNumber || patient.id}
              </span>
              <span className="text-xs font-semibold text-clinic-secondary">
                {patient.age} {isAr ? 'سنة' : 'y'} •{' '}
                {patient.gender === 'female'
                  ? isAr
                    ? 'أنثى'
                    : 'Female'
                  : isAr
                    ? 'ذكر'
                    : 'Male'}
              </span>
            </div>
            {patient.allergies.length > 0 && (
              <div className="mt-1 inline-flex items-center gap-1 text-[11px] font-bold text-[var(--alert-critical)]">
                <AlertTriangle className="h-3 w-3" />
                <span>
                  {isAr ? 'حساسية مسجلة: ' : 'Allergies: '}
                  {patient.allergies.join(', ')}
                </span>
              </div>
            )}
          </div>
        </div>
        )}

        {/* Contextual Action Bar (Voice Scribe, Templates, Contextual Print) */}
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setVoiceModalOpen(true)}
            className="inline-flex items-center gap-1.5 rounded-xl border border-clinic-border bg-clinic-subtle px-3 py-2 text-xs font-bold text-clinic-ink transition hover:border-clinic-accent"
          >
            <Mic className="h-3.5 w-3.5 text-clinic-accent" />
            <span>{isAr ? 'إملاء صوتي ذكي' : 'Voice Scribe'}</span>
          </button>

          <button
            type="button"
            onClick={() => setTemplatesOpen((prev) => !prev)}
            className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-bold transition ${
              templatesOpen
                ? 'border-clinic-accent bg-clinic-accentSoft text-clinic-accent'
                : 'border-clinic-border bg-clinic-subtle text-clinic-ink hover:border-clinic-accent'
            }`}
          >
            <Bookmark className="h-3.5 w-3.5" />
            <span>{isAr ? 'قوالب ذكية' : 'Templates'}</span>
          </button>

          <button
            type="button"
            onClick={() =>
              openPrint(
                activeStage === 'prescription'
                  ? 'prescription'
                  : activeStage === 'referral'
                    ? 'referral'
                    : activeStage === 'investigations'
                      ? specialOrderFieldMap[specialTab].printCtx
                      : 'clinical_report'
              )
            }
            className="logos-btn-primary inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-extrabold"
          >
            <Printer className="h-3.5 w-3.5" />
            <span>{isAr ? 'طباعة سياقية' : 'Contextual Print'}</span>
          </button>
        </div>
      </div>

      {/* Collapsible Smart Medical Templates Drawer */}
      {templatesOpen && (
        <div className="logos-card space-y-3 p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-extrabold text-clinic-ink">
              {isAr
                ? 'القوالب السريرية الذكية (تعبئة اختيارية دون فرض حقول غير ضرورية)'
                : 'Smart Medical Templates (Optional & Editable)'}
            </span>
            <div className="flex items-center gap-1.5">
              <input
                type="text"
                value={customTplTitle}
                onChange={(e) => setCustomTplTitle(e.target.value)}
                placeholder={
                  isAr ? 'احفظ الزيارة الحالية كقالب...' : 'Save current as template...'
                }
                className="logos-input w-48 py-1.5 text-xs"
              />
              <button
                type="button"
                disabled={!customTplTitle.trim()}
                onClick={() => void handleSaveCurrentAsTemplate()}
                className="inline-flex items-center gap-1 rounded-xl bg-clinic-accent px-3 py-1.5 text-xs font-bold text-white disabled:opacity-40"
              >
                <BookmarkPlus className="h-3.5 w-3.5" />
                <span>{isAr ? 'حفظ' : 'Save'}</span>
              </button>
            </div>
          </div>

          {tplError && <p className="mb-2 text-xs font-semibold text-[var(--alert-critical)]">{tplError}</p>}
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
            {templates.map((tpl) => (
              <div key={tpl.id} className="relative">
                <button
                  type="button"
                  onClick={() => handleApplyTemplate(tpl)}
                  className="flex w-full flex-col items-start rounded-xl border border-clinic-border bg-clinic-subtle/50 p-3 text-start transition hover:border-clinic-accent hover:bg-clinic-accentSoft/40"
                >
                  <div className="flex w-full items-center justify-between gap-2 pe-5">
                    <span className="truncate text-xs font-extrabold text-clinic-ink">
                      {isAr ? tpl.nameAr : tpl.nameEn}
                    </span>
                    {tpl.isCustom && (
                      <span className="rounded bg-clinic-accentSoft px-1.5 py-0.5 text-[10px] font-bold text-clinic-accent">
                        {isAr ? 'العيادة' : 'Clinic'}
                      </span>
                    )}
                  </div>
                  <span className="mt-1 text-[10px] font-semibold uppercase text-clinic-muted">
                    {tpl.category}
                    {tpl.payload.medications?.length ? ` • ${tpl.payload.medications.length} Rx` : ''}
                  </span>
                </button>
                {tpl.isCustom && serverTemplates && onDeleteTemplate && (
                  <button
                    type="button"
                    onClick={() => void handleDeleteTemplate(tpl)}
                    aria-label={isAr ? 'حذف القالب' : 'Delete template'}
                    className="absolute end-2 top-2 rounded p-0.5 text-clinic-muted hover:text-[var(--alert-critical)]"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Single-Row Horizontal 6-Step Clinical Icon Navigation */}
      <nav
        aria-label="Clinical Consultation Stages"
        className="logos-card flex items-center gap-1.5 overflow-x-auto p-1.5"
      >
        {STAGE_ITEMS.map((stage, idx) => {
          const Icon = stage.icon;
          const active = activeStage === stage.id;
          const badgeCount =
            stage.id === 'investigations'
              ? visit.diagnostics.length
              : stage.id === 'prescription'
                ? visit.prescriptions.length
                : 0;

          return (
            <button
              key={stage.id}
              type="button"
              title={`${idx + 1}. ${isAr ? stage.labelAr : stage.labelEn}`}
              aria-label={isAr ? stage.labelAr : stage.labelEn}
              onClick={() => handleStageSelect(stage.id)}
              // Never shrinks below its label: when space runs out the row
              // scrolls horizontally instead of cutting text off. On smaller
              // screens the icon stacks above the label to stay compact.
              className={`group relative flex flex-1 shrink-0 flex-col items-center justify-center gap-1 rounded-xl px-2 py-2 text-[11px] font-extrabold transition xl:flex-row xl:gap-1.5 xl:px-2.5 xl:py-2.5 xl:text-xs ${
                active
                  ? 'logos-btn-primary shadow-sm'
                  : 'text-clinic-secondary hover:bg-clinic-subtle hover:text-clinic-ink'
              }`}
            >
              <Icon className="h-4 w-4 shrink-0" />
              <span className="whitespace-nowrap leading-tight">
                {isAr ? stage.shortLabelAr : stage.shortLabel}
              </span>
              {badgeCount > 0 && (
                <span
                  className={`absolute end-1 top-1 rounded-full px-1.5 py-0.5 font-mono text-[10px] font-black leading-none xl:static ${
                    active
                      ? 'bg-white/20 text-white'
                      : 'bg-clinic-accentSoft text-clinic-accent'
                  }`}
                >
                  {badgeCount}
                </span>
              )}
            </button>
          );
        })}
      </nav>

      {/* Active Stage Workspace */}
      <div className="logos-card p-5">
        {/* 1. PATIENT HISTORY (HX) */}
        {activeStage === 'hx' && (
          <div className="space-y-4">
            <div className="flex items-center justify-between border-b border-clinic-border pb-3">
              <h3 className="text-sm font-extrabold text-clinic-ink">
                {isAr ? '1. التاريخ المرضي والشكوى (HX)' : '1. Patient History (HX)'}
              </h3>
              <button
                type="button"
                onClick={() => openPrint('clinical_report')}
                className="inline-flex items-center gap-1 rounded-lg border border-clinic-border px-2.5 py-1.5 text-[11px] font-bold text-clinic-secondary hover:border-clinic-accent hover:text-clinic-ink"
              >
                <Printer className="h-3.5 w-3.5" />
                <span>{isAr ? 'طباعة HX / تقرير' : 'Print HX / Report'}</span>
              </button>
            </div>

            <SmartAutocompleteInput
              field="hx"
              label={isAr ? 'الشكوى الرئيسية (Chief Complaint)' : 'Chief Complaint'}
              value={visit.chiefComplaint}
              onChange={(val) => {
                onActiveFieldChange?.('hx', 'chiefComplaint');
                onChangeVisit({ ...visit, chiefComplaint: val });
              }}
              specialtyId={clinicSettings.specialtyId}
              clinicalContext={clinicalContext}
              placeholder={
                isAr
                  ? 'اكتب الشكوى بالعربية أو الإنكليزية (Tab لإكمال النص)...'
                  : 'Type chief complaint in Arabic or English (Tab to accept)...'
              }
            />

            <SmartAutocompleteInput
              field="hx"
              multiline
              appendMode
              rows={5}
              label={
                isAr
                  ? 'تاريخ المرض الحالي وملاحظات التقرير الطبي (HPI & Clinical Notes)'
                  : 'History of Present Illness & Report Notes'
              }
              value={visit.historyOfPresentIllness}
              onChange={(val) => {
                onActiveFieldChange?.('hx', 'historyOfPresentIllness');
                onChangeVisit({ ...visit, historyOfPresentIllness: val });
              }}
              specialtyId={clinicSettings.specialtyId}
              clinicalContext={clinicalContext}
              placeholder={
                isAr
                  ? 'المدة، بداية الأعراض، الأعراض المصاحبة، السوابق المرضية...'
                  : 'Onset, duration, associated symptoms, pertinent negatives...'
              }
            />
          </div>
        )}

        {/* 2. CLINICAL EXAMINATION */}
        {activeStage === 'examination' && (
          <div className="space-y-4">
            <div className="flex items-center justify-between border-b border-clinic-border pb-3">
              <h3 className="text-sm font-extrabold text-clinic-ink">
                {isAr
                  ? '2. العلامات الحيوية والفحص السريري'
                  : '2. Vitals & Clinical Examination'}
              </h3>
              <button
                type="button"
                onClick={() => openPrint('clinical_report')}
                className="inline-flex items-center gap-1 rounded-lg border border-clinic-border px-2.5 py-1.5 text-[11px] font-bold text-clinic-secondary hover:border-clinic-accent hover:text-clinic-ink"
              >
                <Printer className="h-3.5 w-3.5" />
                <span>{isAr ? 'طباعة الفحص' : 'Print Exam'}</span>
              </button>
            </div>

            {/* Compact Vitals Grid */}
            <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-7">
              {(
                [
                  ['bp', 'BP (mmHg)', '120/80'],
                  ['hr', 'HR (bpm)', '78'],
                  ['rr', 'RR (/min)', '16'],
                  ['temp', 'Temp (°C)', '37.0'],
                  ['spo2', 'SpO2 (%)', '98'],
                  ['rbs', 'RBS (mg/dL)', '105'],
                  ['weight', 'Weight (kg)', '72'],
                ] as const
              ).map(([key, lbl, ph]) => (
                <div key={key}>
                  <label className="mb-1 block font-mono text-[10px] font-bold text-clinic-secondary">
                    {lbl}
                  </label>
                  <input
                    type="text"
                    dir="ltr"
                    value={visit.vitalSigns?.[key] || ''}
                    placeholder={ph}
                    onChange={(e) =>
                      onChangeVisit({
                        ...visit,
                        vitalSigns: {
                          ...(visit.vitalSigns || {}),
                          [key]: e.target.value,
                        },
                      })
                    }
                    className="logos-input w-full font-mono text-xs"
                  />
                </div>
              ))}
            </div>

            <SmartAutocompleteInput
              field="examination"
              multiline
              appendMode
              rows={5}
              label={
                isAr
                  ? 'نتائج الفحص السريري (Physical Examination Findings)'
                  : 'Physical Examination Findings'
              }
              value={visit.examinationFindings}
              onChange={(val) => {
                onActiveFieldChange?.('examination', 'examinationFindings');
                onChangeVisit({ ...visit, examinationFindings: val });
              }}
              specialtyId={clinicSettings.specialtyId}
              clinicalContext={clinicalContext}
              placeholder={
                isAr
                  ? 'الفحص العام، الصدر، القلب، البطن، العصبية...'
                  : 'General appearance, CVS, Chest, Abdomen, Neuro...'
              }
            />
          </div>
        )}

        {/* 3. INVESTIGATIONS & SPECIAL (Lab, Radiology, Histopathology, Procedures, Special Notes) */}
        {activeStage === 'investigations' && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-clinic-border pb-3">
              <h3 className="text-sm font-extrabold text-clinic-ink">
                {isAr
                  ? '3. الفحوصات والطلبات الخاصة (Lab / Radiology / Histopathology / Procedures)'
                  : '3. Investigations & Special Requests'}
              </h3>
              <button
                type="button"
                onClick={() => openPrint(specialOrderFieldMap[specialTab].printCtx)}
                className="inline-flex items-center gap-1 rounded-lg border border-clinic-border px-2.5 py-1.5 text-[11px] font-bold text-clinic-secondary hover:border-clinic-accent hover:text-clinic-ink"
              >
                <Printer className="h-3.5 w-3.5" />
                <span>
                  {isAr
                    ? `طباعة طلبات ${specialOrderFieldMap[specialTab].labelAr}`
                    : `Print ${specialOrderFieldMap[specialTab].labelEn} Request`}
                </span>
              </button>
            </div>

            {/* Sub-tabs for Special Order Types */}
            <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-4">
              {(['lab', 'radiology', 'histopathology', 'procedure'] as SpecialOrderTab[]).map(
                (tabId) => {
                  const cfg = specialOrderFieldMap[tabId];
                  const Icon = cfg.icon;
                  const count = visit.diagnostics.filter((d) => d.type === tabId).length;
                  return (
                    <button
                      key={tabId}
                      type="button"
                      onClick={() => setSpecialTab(tabId)}
                      className={`flex items-center justify-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-bold transition ${
                        specialTab === tabId
                          ? 'border-clinic-accent bg-clinic-accentSoft text-clinic-accent'
                          : 'border-clinic-border bg-clinic-subtle/50 text-clinic-secondary hover:text-clinic-ink'
                      }`}
                    >
                      <Icon className="h-3.5 w-3.5" />
                      <span className="truncate">{isAr ? cfg.labelAr : cfg.labelEn}</span>
                      {count > 0 && (
                        <span className="rounded-full bg-clinic-card px-1.5 font-mono text-[10px]">
                          {count}
                        </span>
                      )}
                    </button>
                  );
                }
              )}
            </div>

            {/* Order Composer */}
            <form
              onSubmit={handleAddOrder}
              className="space-y-3 rounded-2xl border border-clinic-border bg-clinic-subtle/40 p-3.5"
            >
              <div className="grid grid-cols-1 gap-2.5 md:grid-cols-12">
                <div className="md:col-span-6">
                  <SmartAutocompleteInput
                    field={specialOrderFieldMap[specialTab].typeahead}
                    label={
                      isAr
                        ? `اسم الطلب (${specialOrderFieldMap[specialTab].labelAr})`
                        : `${specialOrderFieldMap[specialTab].labelEn} Order Name`
                    }
                    value={orderName}
                    onChange={setOrderName}
                    specialtyId={clinicSettings.specialtyId}
                    clinicalContext={clinicalContext}
                    placeholder={
                      isAr ? 'ابدأ بالكتابة للإكمال التلقائي...' : 'Type test or procedure...'
                    }
                  />
                </div>
                <div className="md:col-span-4">
                  <SmartAutocompleteInput
                    field="special"
                    label={isAr ? 'الاستطباب السريري / التعليمات' : 'Clinical Indication'}
                    value={orderIndication}
                    onChange={setOrderIndication}
                    specialtyId={clinicSettings.specialtyId}
                    placeholder={isAr ? 'مثال: صيام 8 ساعات / نفي التهاب...' : 'Clinical indication...'}
                  />
                </div>
                <div className="flex flex-col justify-end md:col-span-2">
                  <select
                    value={orderUrgency}
                    onChange={(e) =>
                      setOrderUrgency(e.target.value as 'routine' | 'urgent')
                    }
                    className="logos-input mb-2 text-xs font-bold"
                  >
                    <option value="routine">{isAr ? 'اعتيادي' : 'Routine'}</option>
                    <option value="urgent">{isAr ? 'عاجل (STAT)' : 'Urgent'}</option>
                  </select>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2">
                <input
                  type="text"
                  value={orderInstructions}
                  onChange={(e) => setOrderInstructions(e.target.value)}
                  placeholder={
                    isAr
                      ? 'تعليمات إضافية للمختبر أو قسم الأشعة (اختياري)...'
                      : 'Additional preparation / lab instructions (optional)...'
                  }
                  className="logos-input flex-1 text-xs"
                />
                <button
                  type="submit"
                  className="logos-btn-primary inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-extrabold"
                >
                  <Plus className="h-4 w-4" />
                  <span>{isAr ? 'إضافة الطلب' : 'Add Request'}</span>
                </button>
              </div>
            </form>

            {/* Ordered items (printed together per category with the button above) */}
            <div className="space-y-2">
              {printableOrders.length === 0 ? (
                <div className="rounded-xl border border-dashed border-clinic-border p-5 text-center text-xs text-clinic-muted">
                  {isAr
                    ? 'لم تتم إضافة طلبات فحوصات أو إجراءات في هذه الزيارة بعد.'
                    : 'No investigation or procedure requests added yet.'}
                </div>
              ) : (
                printableOrders.map((ord) => (
                  <div
                    key={ord.id}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-clinic-border bg-clinic-subtle/50 px-3.5 py-2.5 text-xs"
                  >
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="rounded bg-clinic-accentSoft px-1.5 py-0.5 font-mono text-[10px] font-bold uppercase text-clinic-accent">
                          {ord.type}
                        </span>
                        <strong className="text-clinic-ink">{ord.name}</strong>
                        {ord.urgency === 'urgent' && (
                          <span className="rounded bg-[var(--alert-danger-soft)] px-1.5 py-0.5 text-[10px] font-bold text-[var(--alert-critical)]">
                            URGENT
                          </span>
                        )}
                      </div>
                      {(ord.indication || ord.instructions) && (
                        <div className="mt-0.5 text-[11px] text-clinic-secondary">
                          {[ord.indication, ord.instructions].filter(Boolean).join(' • ')}
                        </div>
                      )}
                    </div>

                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => handleDeleteOrder(ord.id)}
                        className="rounded-lg p-1.5 text-clinic-muted hover:bg-[var(--alert-danger-soft)] hover:text-[var(--alert-critical)]"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>

            {/* Additional Special Clinical / Report Notes */}
            <SmartAutocompleteInput
              field="report"
              multiline
              rows={2}
              label={
                isAr
                  ? 'ملاحظات سريرية إضافية / ملاحظات التقرير الخارجي'
                  : 'Additional Clinical & External Service Notes'
              }
              value={specialNotes}
              onChange={setSpecialNotes}
              specialtyId={clinicSettings.specialtyId}
            />
          </div>
        )}

        {/* 4. DIAGNOSIS */}
        {activeStage === 'diagnosis' && (
          <div className="space-y-4">
            <div className="flex items-center justify-between border-b border-clinic-border pb-3">
              <h3 className="text-sm font-extrabold text-clinic-ink">
                {isAr ? '4. التشخيص السريري (Diagnosis)' : '4. Clinical Diagnosis'}
              </h3>
              <button
                type="button"
                onClick={() => openPrint('clinical_report')}
                className="inline-flex items-center gap-1 rounded-lg border border-clinic-border px-2.5 py-1.5 text-[11px] font-bold text-clinic-secondary hover:border-clinic-accent hover:text-clinic-ink"
              >
                <FileText className="h-3.5 w-3.5" />
                <span>{isAr ? 'طباعة التقرير الطبي' : 'Print Medical Report'}</span>
              </button>
            </div>

            <SmartAutocompleteInput
              field="diagnosis"
              label={
                isAr
                  ? 'التشخيص الرئيسي / التفريقي (ICD-10)'
                  : 'Primary / Working Diagnosis (ICD-10)'
              }
              value={visit.diagnosis}
              onChange={(val) => {
                onActiveFieldChange?.('diagnosis', 'diagnosis');
                onChangeVisit({ ...visit, diagnosis: val });
              }}
              specialtyId={clinicSettings.specialtyId}
              clinicalContext={clinicalContext}
              placeholder={
                isAr
                  ? 'ابحث بالتشخيص الطبي (عربي أو إنكليزي)...'
                  : 'Search standardized diagnosis...'
              }
            />

            <SmartAutocompleteInput
              field="report"
              multiline
              rows={3}
              label={
                isAr
                  ? 'إرشادات المتابعة والتوصيات للمريض'
                  : 'Clinical Advice & Follow-up Plan'
              }
              value={visit.clinicalAdvice}
              onChange={(val) => onChangeVisit({ ...visit, clinicalAdvice: val })}
              specialtyId={clinicSettings.specialtyId}
            />
          </div>
        )}

        {/* 5. PRESCRIPTION & TREATMENT */}
        {activeStage === 'prescription' && (
          <div className="space-y-4">
            <div className="flex items-center justify-between border-b border-clinic-border pb-3">
              <h3 className="text-sm font-extrabold text-clinic-ink">
                {isAr
                  ? '5. الوصفة العلاجية والأدوية (Prescription & Treatment)'
                  : '5. Prescription & Treatment'}
              </h3>
              <button
                type="button"
                onClick={() => openPrint('prescription')}
                className="logos-btn-primary inline-flex items-center gap-1.5 rounded-xl px-3.5 py-1.5 text-xs font-extrabold"
              >
                <Printer className="h-3.5 w-3.5" />
                <span>{isAr ? 'طباعة الوصفة (مع اختيار الأقسام)' : 'Print Rx'}</span>
              </button>
            </div>

            <form
              onSubmit={handleAddMedication}
              className="space-y-3 rounded-2xl border border-clinic-border bg-clinic-subtle/40 p-3.5"
            >
              <div className="grid grid-cols-1 gap-2.5 md:grid-cols-12">
                <div className="md:col-span-5">
                  <SmartAutocompleteInput
                    field="medication"
                    label={isAr ? 'اسم الدواء والتركيز *' : 'Medication & Strength *'}
                    value={rxDrug}
                    onChange={(val) => {
                      onActiveFieldChange?.('prescription', 'medication');
                      setRxDrug(val);
                    }}
                    onSelectSuggestion={(s) => {
                      if (s.metadata?.genericName) setRxGeneric(s.metadata.genericName);
                      if (s.metadata?.defaultDosage) setRxDosage(s.metadata.defaultDosage);
                      if (s.metadata?.defaultRoute) setRxRoute(s.metadata.defaultRoute);
                      if (s.metadata?.defaultFrequency) setRxFrequency(s.metadata.defaultFrequency);
                      if (s.metadata?.defaultDuration) setRxDuration(s.metadata.defaultDuration);
                    }}
                    specialtyId={clinicSettings.specialtyId}
                    clinicalContext={clinicalContext}
                    placeholder="Augmentin / Panadol / أموكسيل..."
                  />
                </div>
                <div className="md:col-span-3">
                  <SmartAutocompleteInput
                    field="dosage"
                    label={isAr ? 'الجرعة (Dosage)' : 'Dosage'}
                    value={rxDosage}
                    onChange={setRxDosage}
                    enableServerAi={false}
                    placeholder="1 Tab (500mg)"
                  />
                </div>
                <div className="md:col-span-4">
                  <SmartAutocompleteInput
                    field="route"
                    label={isAr ? 'طريقة الإعطاء (Route)' : 'Route'}
                    value={rxRoute}
                    onChange={setRxRoute}
                    enableServerAi={false}
                    placeholder="PO / IV / IM"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 gap-2.5 md:grid-cols-12">
                <div className="md:col-span-4">
                  <SmartAutocompleteInput
                    field="frequency"
                    label={isAr ? 'التكرار (Frequency)' : 'Frequency'}
                    value={rxFrequency}
                    onChange={setRxFrequency}
                    enableServerAi={false}
                    placeholder="BID / TID / OD"
                  />
                </div>
                <div className="md:col-span-3">
                  <SmartAutocompleteInput
                    field="duration"
                    label={isAr ? 'المدة (Duration)' : 'Duration'}
                    value={rxDuration}
                    onChange={setRxDuration}
                    enableServerAi={false}
                    placeholder="7 days"
                  />
                </div>
                <div className="md:col-span-3">
                  <label className="mb-1.5 block text-xs font-bold text-clinic-secondary">
                    {isAr ? 'تعليمات للمريض' : 'Patient Instructions'}
                  </label>
                  <input
                    type="text"
                    value={rxInstructions}
                    onChange={(e) => setRxInstructions(e.target.value)}
                    placeholder={isAr ? 'بعد الأكل / قبل النوم' : 'After meals'}
                    className="logos-input w-full text-xs"
                  />
                </div>
                <div className="flex items-end md:col-span-2">
                  <button
                    type="submit"
                    className="logos-btn-primary flex w-full items-center justify-center gap-1 rounded-xl py-2.5 text-xs font-extrabold"
                  >
                    <Plus className="h-4 w-4" />
                    <span>{isAr ? 'إضافة' : 'Add'}</span>
                  </button>
                </div>
              </div>
            </form>

            {/* Current Prescription List */}
            <div className="space-y-2">
              {visit.prescriptions.length === 0 ? (
                <div className="rounded-xl border border-dashed border-clinic-border p-5 text-center text-xs text-clinic-muted">
                  {isAr
                    ? 'لم تتم إضافة أدوية للوصفة بعد.'
                    : 'No medications added to this prescription yet.'}
                </div>
              ) : (
                visit.prescriptions.map((med, idx) => (
                  <div
                    key={med.id}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-clinic-border bg-clinic-subtle/50 px-3.5 py-2.5 text-xs"
                  >
                    <div>
                      <div dir="ltr" className="font-mono font-bold text-clinic-ink">
                        {idx + 1}. {med.drugName}{' '}
                        <span className="text-clinic-accent">({med.dosage})</span>
                      </div>
                      <div className="mt-0.5 text-[11px] text-clinic-secondary">
                        {med.frequency} • {med.duration}
                        {med.instructions ? ` — ${med.instructions}` : ''}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleRemoveMedication(med.id)}
                      className="rounded-lg p-1.5 text-clinic-muted hover:bg-[var(--alert-danger-soft)] hover:text-[var(--alert-critical)]"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ))
              )}
            </div>
          </div>
        )}

        {/* 6. REFERRAL */}
        {activeStage === 'referral' && (
          <div className="space-y-4">
            <div className="flex items-center justify-between border-b border-clinic-border pb-3">
              <h3 className="text-sm font-extrabold text-clinic-ink">
                {isAr ? '6. كتاب الإحالة الطبية (Referral)' : '6. Medical Referral'}
              </h3>
              <button
                type="button"
                onClick={() => openPrint('referral')}
                className="logos-btn-primary inline-flex items-center gap-1.5 rounded-xl px-3.5 py-1.5 text-xs font-extrabold"
              >
                <Printer className="h-3.5 w-3.5" />
                <span>{isAr ? 'طباعة كتاب الإحالة' : 'Print Referral'}</span>
              </button>
            </div>

            <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
              <SmartAutocompleteInput
                field="referral_specialty"
                label={isAr ? 'التخصص / الجهة المحال إليها' : 'Referred Specialty / Consultant'}
                value={visit.referralLetter?.referredTo || ''}
                onChange={(val) =>
                  onChangeVisit({
                    ...visit,
                    referralLetter: {
                      referredTo: val,
                      reasonForReferral: visit.referralLetter?.reasonForReferral || '',
                      clinicalSummary: visit.referralLetter?.clinicalSummary || '',
                    },
                  })
                }
                enableServerAi={false}
                placeholder="Cardiology / General Surgery..."
              />

              <SmartAutocompleteInput
                field="referral_reason"
                label={isAr ? 'سبب الإحالة' : 'Reason for Referral'}
                value={visit.referralLetter?.reasonForReferral || ''}
                onChange={(val) =>
                  onChangeVisit({
                    ...visit,
                    referralLetter: {
                      referredTo: visit.referralLetter?.referredTo || '',
                      reasonForReferral: val,
                      clinicalSummary: visit.referralLetter?.clinicalSummary || '',
                    },
                  })
                }
                specialtyId={clinicSettings.specialtyId}
                clinicalContext={clinicalContext}
                placeholder={isAr ? 'سبب الإحالة السريرية...' : 'Reason for referral...'}
              />
            </div>

            <SmartAutocompleteInput
              field="report"
              multiline
              rows={4}
              label={isAr ? 'الملخص السريري للإحالة' : 'Clinical Summary for Consultant'}
              value={visit.referralLetter?.clinicalSummary || ''}
              onChange={(val) =>
                onChangeVisit({
                  ...visit,
                  referralLetter: {
                    referredTo: visit.referralLetter?.referredTo || '',
                    reasonForReferral: visit.referralLetter?.reasonForReferral || '',
                    clinicalSummary: val,
                  },
                })
              }
              specialtyId={clinicSettings.specialtyId}
              placeholder={
                isAr
                  ? 'ملخص التاريخ المرضي، الفحص، والنتائج الأولية...'
                  : 'Summary of history, exam findings, and initial workup...'
              }
            />
          </div>
        )}
      </div>

      {/* Voice Scribe Modal */}
      <VoiceFullReportModal
        isOpen={voiceModalOpen}
        onClose={() => setVoiceModalOpen(false)}
        specialtyId={clinicSettings.specialtyId}
        patientName={patient.fullName}
        onApplyStructuredData={handleApplyVoiceScribe}
      />

      {/* Universal Contextual Print Selector Modal */}
      <UniversalPrintSelectorModal
        isOpen={printState.open}
        onClose={() => setPrintState((p) => ({ ...p, open: false }))}
        context={printState.context}
        focusedOrderId={printState.focusedOrderId}
        clinicSettings={clinicSettings}
        patient={patient}
        visit={visit}
        orders={printableOrders}
        specialNotes={specialNotes}
        lang={lang}
      />
    </div>
  );
}

export default ConsultationWorkflowPanel;
