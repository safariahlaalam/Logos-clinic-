'use client';

import React, { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  Bot,
  Check,
  CheckCircle2,
  Copy,
  FileText,
  FlaskConical,
  Loader2,
  Mic,
  MicOff,
  Pill,
  Plus,
  Sparkles,
  Stethoscope,
  Trash2,
  X,
} from 'lucide-react';
import { SpecialtyId, UiLanguage } from '@/types/logos';

export interface VoiceFullReportResult {
  chiefComplaint: string;
  historyOfPresentIllness: string;
  examinationFindings: string;
  diagnosis: string;
  clinicalAdvice: string;
  vitalSigns?: {
    bp?: string;
    hr?: string;
    temp?: string;
    spo2?: string;
    rr?: string;
    rbs?: string;
    weight?: string;
  };
  prescriptions?: {
    drugName: string;
    genericName?: string;
    dosage: string;
    frequency: string;
    duration: string;
    instructions?: string;
  }[];
  diagnostics?: {
    type: 'lab' | 'imaging' | 'other';
    name: string;
    urgency?: 'routine' | 'urgent' | 'stat';
  }[];
}

export interface VoiceFullReportModalProps {
  isOpen: boolean;
  onClose: () => void;
  lang: UiLanguage;
  specialtyId: SpecialtyId;
  specialtyNameAr: string;
  specialtyNameEn: string;
  clinicName: string;
  doctorName: string;
  patient: {
    id: string;
    fullName: string;
    age: number;
    ageUnit: 'years' | 'months';
    gender: 'male' | 'female';
    isPregnant?: boolean;
    isBreastfeeding?: boolean;
    allergies: string[];
    chronicDiseases: string[];
    currentMedications: string[];
    latestWeightKg?: number;
    latestEgfr?: number;
  };
  currentVitals: {
    bp: string;
    hr: string;
    temp: string;
    spo2: string;
    rr: string;
    rbs: string;
    weight: string;
    height: string;
  };
  onApplyFullReport: (report: VoiceFullReportResult) => void;
}

export default function VoiceFullReportModal({
  isOpen,
  onClose,
  lang,
  specialtyId,
  specialtyNameAr,
  specialtyNameEn,
  patient,
  currentVitals,
  onApplyFullReport,
}: VoiceFullReportModalProps) {
  const isAr = lang === 'ar';

  const [transcript, setTranscript] = useState('');
  const [speechLang, setSpeechLang] = useState<'ar-IQ' | 'en-US'>('ar-IQ');
  const [isRecording, setIsRecording] = useState(false);
  const [isGenerating, setIsGenerating] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [report, setReport] = useState<VoiceFullReportResult | null>(null);

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const recognitionRef = useRef<any>(null);

  useEffect(() => {
    if (!isOpen && isRecording) {
      recognitionRef.current?.stop?.();
      setIsRecording(false);
    }
  }, [isOpen, isRecording]);

  if (!isOpen) return null;

  const toggleRecording = () => {
    setError(null);

    if (isRecording) {
      recognitionRef.current?.stop?.();
      setIsRecording(false);
      return;
    }

    if (typeof window === 'undefined') return;
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const w = window as any;
    const SpeechRec = w.SpeechRecognition || w.webkitSpeechRecognition;

    if (!SpeechRec) {
      setError(
        isAr
          ? 'المتصفح الحالي لا يدعم التسجيل الصوتي المباشر. يمكنك كتابة أو لصق النص أدناه.'
          : 'Live speech recognition is not supported in this browser. Type or paste text below.'
      );
      return;
    }

    const recognition = new SpeechRec();
    recognition.lang = speechLang;
    recognition.continuous = true;
    recognition.interimResults = true;

    let committed = transcript ? `${transcript.trim()} ` : '';

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    recognition.onresult = (event: any) => {
      let interim = '';
      for (let i = event.resultIndex; i < event.results.length; i++) {
        const piece = event.results[i][0].transcript;
        if (event.results[i].isFinal) {
          committed += `${piece} `;
        } else {
          interim += piece;
        }
      }
      setTranscript(`${committed}${interim}`.trim());
    };

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    recognition.onerror = (event: any) => {
      setIsRecording(false);
      if (event.error !== 'aborted') {
        setError(
          isAr
            ? `تعذر إكمال التسجيل الصوتي (${event.error || 'خطأ'}).`
            : `Speech recognition error (${event.error || 'unknown'}).`
        );
      }
    };

    recognition.onend = () => {
      setIsRecording(false);
    };

    recognitionRef.current = recognition;
    recognition.start();
    setIsRecording(true);
  };

  const handleGenerate = async () => {
    if (!transcript.trim()) {
      setError(
        isAr
          ? 'يرجى تسجيل الصوت أو كتابة ملخص المقابلة السريرية أولاً.'
          : 'Please record or enter the clinical summary first.'
      );
      return;
    }

    if (isRecording) {
      recognitionRef.current?.stop?.();
      setIsRecording(false);
    }

    setIsGenerating(true);
    setError(null);

    try {
      const res = await fetch('/api/ai-scribe', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          mode: 'voice_full_report',
          transcript: transcript.trim(),
          specialtyId,
          patient,
          currentVitals,
        }),
      });

      const json = await res.json();
      if (!res.ok || !json?.report) {
        throw new Error(
          json?.error ||
            (isAr ? 'فشل توليد التقرير الطبي الشامل.' : 'Failed to generate full report.')
        );
      }

      setReport(json.report as VoiceFullReportResult);
    } catch (err: unknown) {
      setError(
        err instanceof Error
          ? err.message
          : isAr
          ? 'حدث خطأ أثناء الاتصال بالمساعد الذكي.'
          : 'Error connecting to AI Scribe.'
      );
    } finally {
      setIsGenerating(false);
    }
  };

  const handleCopyText = async () => {
    if (!report) return;
    const lines = [
      `المريض: ${patient.fullName} (${patient.age} ${patient.ageUnit === 'months' ? 'شهر' : 'سنة'})`,
      `التخصص: ${isAr ? specialtyNameAr : specialtyNameEn}`,
      `\n[الشكوى الرئيسية - Chief Complaint]\n${report.chiefComplaint}`,
      `\n[القصة المرضية - HPI]\n${report.historyOfPresentIllness}`,
      `\n[الفحص السريري - Examination]\n${report.examinationFindings}`,
      `\n[التشخيص - Diagnosis]\n${report.diagnosis}`,
      report.prescriptions?.length
        ? `\n[الوصفة العلاجية - Rx]\n` +
          report.prescriptions
            .map(
              (m, idx) =>
                `${idx + 1}. ${m.drugName} — ${m.dosage} | ${m.frequency} (${m.duration})`
            )
            .join('\n')
        : '',
      report.diagnostics?.length
        ? `\n[التحاليل والأشعة - Diagnostics]\n` +
          report.diagnostics.map((d) => `- ${d.name}`).join('\n')
        : '',
      report.clinicalAdvice ? `\n[التوصيات والمتابعة]\n${report.clinicalAdvice}` : '',
    ]
      .filter(Boolean)
      .join('\n');

    await navigator.clipboard.writeText(lines);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const handleConfirmApply = () => {
    if (!report) return;
    onApplyFullReport(report);
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/75 p-3 backdrop-blur-sm sm:p-5"
      dir={isAr ? 'rtl' : 'ltr'}
    >
      <div className="flex max-h-[92vh] w-full max-w-4xl flex-col overflow-hidden rounded-3xl border border-clinic-border bg-clinic-card shadow-2xl">
        {/* Top Header */}
        <div className="flex shrink-0 items-center justify-between bg-gradient-to-l from-teal-800 to-teal-700 px-6 py-4 text-white">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-white/15 backdrop-blur">
              <Bot className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-sm font-extrabold sm:text-base">
                {isAr
                  ? 'استوديو التقرير الصوتي السريري الشامل (AI Voice Scribe)'
                  : 'AI Clinical Voice-to-Full-Report Studio'}
              </h2>
              <p className="text-[11px] text-teal-100">
                {patient.fullName} • {isAr ? specialtyNameAr : specialtyNameEn}
                {patient.allergies.length > 0 && ` • حساسية: ${patient.allergies.join(', ')}`}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="rounded-xl p-2 text-teal-100 transition hover:bg-white/15 hover:text-white"
            aria-label="Close"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Scrollable Body */}
        <div className="flex-1 space-y-5 overflow-y-auto p-6">
          {/* Step 1: Recording & Transcript Box */}
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label className="text-xs font-extrabold text-clinic-ink">
                {isAr
                  ? '1. الإملاء الصوتي المباشر أو النص السريري للمقابلة'
                  : '1. Live Voice Dictation or Clinical Transcript'}
              </label>

              <div className="flex flex-wrap items-center gap-2">
                <select
                  value={speechLang}
                  onChange={(e) => setSpeechLang(e.target.value as 'ar-IQ' | 'en-US')}
                  className="rounded-xl border border-clinic-border bg-clinic-subtle px-2.5 py-1.5 text-xs font-bold text-clinic-ink outline-none"
                >
                  <option value="ar-IQ">العربية (العراق)</option>
                  <option value="en-US">English (Medical)</option>
                </select>

                <button
                  type="button"
                  onClick={toggleRecording}
                  className={`inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-extrabold text-white shadow-sm transition ${
                    isRecording
                      ? 'animate-pulse bg-rose-600 hover:bg-rose-700'
                      : 'bg-slate-800 hover:bg-slate-700'
                  }`}
                >
                  {isRecording ? (
                    <>
                      <MicOff className="h-4 w-4" />
                      <span>{isAr ? 'إيقاف التسجيل' : 'Stop Recording'}</span>
                    </>
                  ) : (
                    <>
                      <Mic className="h-4 w-4" />
                      <span>{isAr ? 'بدء التسجيل الصوتي' : 'Start Recording'}</span>
                    </>
                  )}
                </button>

                {transcript && (
                  <button
                    type="button"
                    onClick={() => {
                      setTranscript('');
                      setReport(null);
                      setError(null);
                    }}
                    className="rounded-xl border border-clinic-border bg-clinic-subtle px-3 py-2 text-xs font-semibold text-clinic-secondary hover:text-clinic-ink"
                  >
                    {isAr ? 'مسح' : 'Clear'}
                  </button>
                )}
              </div>
            </div>

            <textarea
              rows={4}
              value={transcript}
              onChange={(e) => setTranscript(e.target.value)}
              placeholder={
                isAr
                  ? 'تحدث بحرية باللهجة العراقية أو العربية مع المصطلحات الطبية (مثال: مريض يشكو من ألم حاد في رأس المعدة منذ 3 أيام مع حموضة وغثيان، الضغط 125/80، التشخيص التهاب معدة حاد، نكتب له Omeprazole 20mg مرتين قبل الأكل و Gaviscon ونطلب فحص جرثومة المعدة H. pylori)...'
                  : 'Speak or type clinical findings freely to generate structured report, labs & Rx...'
              }
              className="w-full rounded-2xl border border-clinic-border bg-clinic-subtle p-3.5 text-xs leading-relaxed text-clinic-ink outline-none focus:border-teal-600"
            />

            <div className="flex flex-wrap items-center justify-between gap-2">
              <button
                type="button"
                onClick={() =>
                  setTranscript(
                    'مريض يشكو من ألم وحرقة في رأس المعدة منذ 3 أيام تزداد بعد الطعام مع غثيان خفيف، الضغط 125/80، النبض 76، الفحص البطني يظهر إيلام خفيف في المنطقة الشرسوفية دون صلابة. التشخيص التهاب معدة حاد. العلاج Omeprazole 20mg كبسولة مرتين يومياً قبل الطعام لمدة 14 يوم، و Gaviscon شراب ملعقة بعد الأكل، ونطلب تحليل H. pylori Stool Antigen ومراجعة بعد أسبوعين.'
                  )
                }
                className="text-[11px] font-semibold text-teal-600 hover:underline dark:text-teal-400"
              >
                {isAr ? '+ إدراج مثال سريري للتجربة السريعة' : '+ Insert sample clinical note'}
              </button>

              <button
                type="button"
                disabled={isGenerating || !transcript.trim()}
                onClick={handleGenerate}
                className="inline-flex items-center gap-2 rounded-xl bg-teal-600 px-5 py-2.5 text-xs font-extrabold text-white shadow-sm transition hover:bg-teal-700 disabled:opacity-50"
              >
                {isGenerating ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    <span>
                      {isAr ? 'جاري تحليل الصوت وبناء التقرير...' : 'Structuring Clinical Report...'}
                    </span>
                  </>
                ) : (
                  <>
                    <Sparkles className="h-4 w-4" />
                    <span>
                      {isAr ? 'توليد التقرير الطبي والوصفة آلياً' : 'Generate Full Report & Rx'}
                    </span>
                  </>
                )}
              </button>
            </div>
          </div>

          {error && (
            <div className="flex items-center gap-2 rounded-2xl border border-rose-500/30 bg-rose-500/10 p-3.5 text-xs font-semibold text-rose-700 dark:text-rose-300">
              <AlertCircle className="h-4 w-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {/* Step 2: Editable Structured Preview */}
          {report && (
            <div className="space-y-4 border-t border-clinic-border pt-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-xs font-extrabold text-emerald-700 dark:text-emerald-300">
                  <CheckCircle2 className="h-4 w-4" />
                  <span>
                    {isAr
                      ? '2. معاينة وتعديل التقرير المستخرج قبل اعتماده في غرفة الفحص'
                      : '2. Review & Edit Extracted Report Before Applying'}
                  </span>
                </div>

                <button
                  type="button"
                  onClick={handleCopyText}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-clinic-border bg-clinic-subtle px-3 py-1.5 text-xs font-bold text-clinic-ink hover:bg-clinic-card"
                >
                  {copied ? (
                    <Check className="h-3.5 w-3.5 text-emerald-600" />
                  ) : (
                    <Copy className="h-3.5 w-3.5" />
                  )}
                  <span>{copied ? (isAr ? 'تم النسخ' : 'Copied') : isAr ? 'نسخ النص' : 'Copy'}</span>
                </button>
              </div>

              {/* Chief Complaint & Diagnosis */}
              <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                <div className="rounded-2xl border border-clinic-border bg-clinic-subtle/50 p-3.5">
                  <label className="mb-1.5 flex items-center gap-1.5 text-xs font-bold text-teal-700 dark:text-teal-300">
                    <FileText className="h-3.5 w-3.5" />
                    <span>{isAr ? 'الشكوى الرئيسية (Chief Complaint)' : 'Chief Complaint'}</span>
                  </label>
                  <input
                    type="text"
                    value={report.chiefComplaint || ''}
                    onChange={(e) =>
                      setReport({ ...report, chiefComplaint: e.target.value })
                    }
                    className="w-full rounded-xl border border-clinic-border bg-clinic-card px-3 py-2 text-xs text-clinic-ink outline-none focus:border-teal-600"
                  />
                </div>

                <div className="rounded-2xl border border-clinic-border bg-clinic-subtle/50 p-3.5">
                  <label className="mb-1.5 flex items-center gap-1.5 text-xs font-bold text-teal-700 dark:text-teal-300">
                    <Stethoscope className="h-3.5 w-3.5" />
                    <span>{isAr ? 'التشخيص السريري (Diagnosis)' : 'Diagnosis'}</span>
                  </label>
                  <input
                    type="text"
                    value={report.diagnosis || ''}
                    onChange={(e) =>
                      setReport({ ...report, diagnosis: e.target.value })
                    }
                    className="w-full rounded-xl border border-clinic-border bg-clinic-card px-3 py-2 text-xs font-bold text-clinic-ink outline-none focus:border-teal-600"
                  />
                </div>
              </div>

              {/* HPI & Examination */}
              <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                <div className="rounded-2xl border border-clinic-border bg-clinic-subtle/50 p-3.5">
                  <label className="mb-1.5 block text-xs font-bold text-clinic-ink">
                    {isAr ? 'القصة المرضية (HPI)' : 'History of Present Illness'}
                  </label>
                  <textarea
                    rows={3}
                    value={report.historyOfPresentIllness || ''}
                    onChange={(e) =>
                      setReport({ ...report, historyOfPresentIllness: e.target.value })
                    }
                    className="w-full rounded-xl border border-clinic-border bg-clinic-card px-3 py-2 text-xs text-clinic-ink outline-none focus:border-teal-600"
                  />
                </div>

                <div className="rounded-2xl border border-clinic-border bg-clinic-subtle/50 p-3.5">
                  <label className="mb-1.5 block text-xs font-bold text-clinic-ink">
                    {isAr ? 'نتائج الفحص السريري (Examination)' : 'Examination Findings'}
                  </label>
                  <textarea
                    rows={3}
                    value={report.examinationFindings || ''}
                    onChange={(e) =>
                      setReport({ ...report, examinationFindings: e.target.value })
                    }
                    className="w-full rounded-xl border border-clinic-border bg-clinic-card px-3 py-2 text-xs text-clinic-ink outline-none focus:border-teal-600"
                  />
                </div>
              </div>

              {/* Prescriptions Editable List */}
              <div className="rounded-2xl border border-clinic-border bg-clinic-subtle/50 p-3.5">
                <div className="mb-2.5 flex items-center justify-between">
                  <div className="flex items-center gap-1.5 text-xs font-bold text-teal-700 dark:text-teal-300">
                    <Pill className="h-3.5 w-3.5" />
                    <span>
                      {isAr
                        ? `الأدوية المستخرجة للوصفة (${report.prescriptions?.length || 0})`
                        : `Extracted Prescriptions (${report.prescriptions?.length || 0})`}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      setReport({
                        ...report,
                        prescriptions: [
                          ...(report.prescriptions || []),
                          {
                            drugName: '',
                            dosage: '',
                            frequency: '',
                            duration: '',
                            instructions: '',
                          },
                        ],
                      })
                    }
                    className="inline-flex items-center gap-1 rounded-lg bg-teal-600 px-2.5 py-1 text-[11px] font-bold text-white"
                  >
                    <Plus className="h-3 w-3" />
                    <span>{isAr ? 'إضافة دواء' : 'Add Drug'}</span>
                  </button>
                </div>

                {report.prescriptions && report.prescriptions.length > 0 ? (
                  <div className="space-y-2">
                    {report.prescriptions.map((med, idx) => (
                      <div
                        key={idx}
                        className="grid grid-cols-1 gap-2 rounded-xl border border-clinic-border bg-clinic-card p-2.5 sm:grid-cols-12"
                      >
                        <input
                          type="text"
                          value={med.drugName}
                          placeholder="Drug Name"
                          onChange={(e) => {
                            const updated = [...(report.prescriptions || [])];
                            updated[idx] = { ...med, drugName: e.target.value };
                            setReport({ ...report, prescriptions: updated });
                          }}
                          className="rounded-lg border border-clinic-border bg-clinic-subtle px-2 py-1 font-mono text-xs font-bold text-clinic-ink sm:col-span-4"
                        />
                        <input
                          type="text"
                          value={med.dosage}
                          placeholder="Dosage"
                          onChange={(e) => {
                            const updated = [...(report.prescriptions || [])];
                            updated[idx] = { ...med, dosage: e.target.value };
                            setReport({ ...report, prescriptions: updated });
                          }}
                          className="rounded-lg border border-clinic-border bg-clinic-subtle px-2 py-1 text-xs text-clinic-ink sm:col-span-2"
                        />
                        <input
                          type="text"
                          value={med.frequency}
                          placeholder="Frequency"
                          onChange={(e) => {
                            const updated = [...(report.prescriptions || [])];
                            updated[idx] = { ...med, frequency: e.target.value };
                            setReport({ ...report, prescriptions: updated });
                          }}
                          className="rounded-lg border border-clinic-border bg-clinic-subtle px-2 py-1 text-xs text-clinic-ink sm:col-span-3"
                        />
                        <input
                          type="text"
                          value={med.duration}
                          placeholder="Duration"
                          onChange={(e) => {
                            const updated = [...(report.prescriptions || [])];
                            updated[idx] = { ...med, duration: e.target.value };
                            setReport({ ...report, prescriptions: updated });
                          }}
                          className="rounded-lg border border-clinic-border bg-clinic-subtle px-2 py-1 text-xs text-clinic-ink sm:col-span-2"
                        />
                        <button
                          type="button"
                          onClick={() => {
                            const updated = (report.prescriptions || []).filter(
                              (_, i) => i !== idx
                            );
                            setReport({ ...report, prescriptions: updated });
                          }}
                          className="flex items-center justify-center rounded-lg text-rose-500 hover:bg-rose-500/10 sm:col-span-1"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="text-xs text-clinic-secondary">
                    {isAr ? 'لا توجد أدوية مستخرجة.' : 'No medications extracted.'}
                  </p>
                )}
              </div>

              {/* Diagnostics & Clinical Advice */}
              <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                <div className="rounded-2xl border border-clinic-border bg-clinic-subtle/50 p-3.5">
                  <div className="mb-2 flex items-center gap-1.5 text-xs font-bold text-sky-700 dark:text-sky-300">
                    <FlaskConical className="h-3.5 w-3.5" />
                    <span>
                      {isAr
                        ? `التحاليل والأشعة (${report.diagnostics?.length || 0})`
                        : `Diagnostics (${report.diagnostics?.length || 0})`}
                    </span>
                  </div>
                  {report.diagnostics && report.diagnostics.length > 0 ? (
                    <div className="flex flex-wrap gap-1.5">
                      {report.diagnostics.map((d, idx) => (
                        <span
                          key={idx}
                          className="inline-flex items-center gap-1.5 rounded-lg border border-sky-500/30 bg-sky-500/10 px-2.5 py-1 text-xs font-semibold text-sky-800 dark:text-sky-200"
                        >
                          <span>{d.name}</span>
                          <button
                            type="button"
                            onClick={() =>
                              setReport({
                                ...report,
                                diagnostics: (report.diagnostics || []).filter(
                                  (_, i) => i !== idx
                                ),
                              })
                            }
                            className="text-rose-500 hover:text-rose-700"
                          >
                            ×
                          </button>
                        </span>
                      ))}
                    </div>
                  ) : (
                    <p className="text-xs text-clinic-secondary">
                      {isAr ? 'لا توجد فحوصات مطلوبة.' : 'No diagnostics ordered.'}
                    </p>
                  )}
                </div>

                <div className="rounded-2xl border border-clinic-border bg-clinic-subtle/50 p-3.5">
                  <label className="mb-1.5 block text-xs font-bold text-clinic-ink">
                    {isAr ? 'التوصيات والمتابعة (Clinical Advice)' : 'Clinical Advice'}
                  </label>
                  <textarea
                    rows={2}
                    value={report.clinicalAdvice || ''}
                    onChange={(e) =>
                      setReport({ ...report, clinicalAdvice: e.target.value })
                    }
                    className="w-full rounded-xl border border-clinic-border bg-clinic-card px-3 py-2 text-xs text-clinic-ink outline-none focus:border-teal-600"
                  />
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Footer Actions */}
        <div className="flex shrink-0 items-center justify-between border-t border-clinic-border bg-clinic-subtle/60 px-6 py-4">
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl border border-clinic-border bg-clinic-card px-4 py-2 text-xs font-bold text-clinic-ink hover:bg-clinic-subtle"
          >
            {isAr ? 'إلغاء' : 'Cancel'}
          </button>

          <button
            type="button"
            disabled={!report}
            onClick={handleConfirmApply}
            className="inline-flex items-center gap-2 rounded-xl bg-teal-600 px-6 py-2.5 text-xs font-extrabold text-white shadow-md transition hover:bg-teal-700 disabled:opacity-40"
          >
            <CheckCircle2 className="h-4 w-4" />
            <span>
              {isAr
                ? 'اعتماد وتعبئة البيانات في غرفة الفحص'
                : 'Apply & Populate Consultation Fields'}
            </span>
          </button>
        </div>
      </div>
    </div>
  );
}
