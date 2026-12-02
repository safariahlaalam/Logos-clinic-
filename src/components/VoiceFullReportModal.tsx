'use client';

import React, { useEffect, useRef, useState } from 'react';
import {
  Mic,
  MicOff,
  Sparkles,
  X,
  Copy,
  Check,
  FileText,
  Pill,
  FlaskConical,
  Stethoscope,
  Loader2,
  AlertCircle,
  CheckCircle2,
} from 'lucide-react';
import { getSpecialtyConfig, SpecialtyKey } from '@/config/specialties';
import type { VoiceFullReportResult } from '@/app/api/ai-scribe/route';

export interface VoiceFullReportModalProps {
  isOpen: boolean;
  onClose: () => void;
  specialty?: SpecialtyKey | string;
  patientInfo?: {
    name?: string;
    age?: string | number;
    gender?: string;
  };
  onApplyReport?: (report: VoiceFullReportResult) => void;
}

export function VoiceFullReportModal({
  isOpen,
  onClose,
  specialty = 'general',
  patientInfo,
  onApplyReport,
}: VoiceFullReportModalProps) {
  const activeSpecialty = getSpecialtyConfig(specialty);

  const [transcript, setTranscript] = useState('');
  const [isRecording, setIsRecording] = useState(false);
  const [isGenerating, setIsGenerating] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [report, setReport] = useState<VoiceFullReportResult null |>(null);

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
    const SpeechRecognitionAPI =
      (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;

    if (!SpeechRecognitionAPI) {
      setError('المتصفح الحالي لا يدعم التسجيل الصوتي المباشر. يمكنك لصق أو كتابة النص يدوياً أدناه.');
      return;
    }

    const recognition = new SpeechRecognitionAPI();
    recognition.lang = 'ar-IQ';
    recognition.continuous = true;
    recognition.interimResults = true;

    let finalChunk = transcript ? `${transcript.trim()} ` : '';

    recognition.onresult = (event: any) => {
      let interim = '';
      for (let i = event.resultIndex; i < event.results.length; i++) {
        const piece = event.results[i][0].transcript;
        if (event.results[i].isFinal) {
          finalChunk += `${piece} `;
        } else {
          interim += piece;
        }
      }
      setTranscript(`${finalChunk}${interim}`.trim());
    };

    recognition.onerror = (event: any) => {
      setIsRecording(false);
      setError(`تعذر إكمال التسجيل الصوتي (${event.error || 'خطأ غير معروف'}).`);
    };

    recognition.onend = () => {
      setIsRecording(false);
    };

    recognitionRef.current = recognition;
    recognition.start();
    setIsRecording(true);
  };

  const handleGenerateReport = async () => {
    if (!transcript.trim()) {
      setError('يرجى تسجيل الصوت أو كتابة ملخص الحالة أولاً.');
      return;
    }

    if (isRecording) {
      recognitionRef.current?.stop?.();
      setIsRecording(false);
    }

    setIsGenerating(true);
    setError(null);

    try {
      const response = await fetch('/api/ai-scribe', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          mode: 'voice_full_report',
          transcript: transcript.trim(),
          specialty: activeSpecialty.id,
          patientInfo,
        }),
      });

      const payload = await response.json();

      if (!response.ok || !payload?.report) {
        throw new Error(payload?.error || 'فشل توليد التقرير الطبي الشامل.');
      }

      setReport(payload.report as VoiceFullReportResult);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'حدث خطأ أثناء الاتصال بالمساعد الذكي.';
      setError(msg);
    } finally {
      setIsGenerating(false);
    }
  };

  const handleCopyFullText = async () => {
    if (!report) return;
    const formatted = [
      `التخصص: ${activeSpecialty.nameAr} (${activeSpecialty.nameEn})`,
      patientInfo?.name ? `المريض: ${patientInfo.name}` : '',
      `\n[الشكوى الرئيسية - Chief Complaint]\n${report.chiefComplaint}`,
      `\n[تاريخ المرض الحالي - HPI]\n${report.historyOfPresentIllness}`,
      `\n[الفحص السريري - Physical Exam]\n${report.physicalExam}`,
      `\n[التشخيص الأولي - Diagnosis]\n${report.primaryDiagnosis}`,
      `\n[خطة العلاج - Treatment Plan]\n${report.treatmentPlan}`,
      report.prescriptions?.length
        ? `\n[الوصفة العلاجية - Prescriptions]\n` +
          report.prescriptions
            .map((m, idx) => `${idx + 1}. ${m.name} - ${m.dosage} (${m.frequency}) لمدة ${m.duration}`)
            .join('\n')
        : '',
      report.labOrders?.length ? `\n[الفحوصات المطلوبة - Labs/Imaging]\n- ${report.labOrders.join('\n- ')}` : '',
      report.followUp ? `\n[المتابعة - Follow-up]\n${report.followUp}` : '',
    ]
      .filter(Boolean)
      .join('\n');

    await navigator.clipboard.writeText(formatted);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const handleApplyAndClose = () => {
    if (!report) return;
    onApplyReport?.(report);
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/75 backdrop-blur-sm p-3 sm:p-5 overflow-y-auto"
      dir="rtl"
    >
      <div className="w-full max-w-4xl max-h-[92vh] flex flex-col rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 bg-gradient-to-l from-indigo-900 via-slate-900 to-slate-900 text-white shrink-0">
          <div className="flex items-center gap-3">
            <div className="p-2 rounded-xl bg-indigo-500/20 border border-indigo-400/30">
              <Sparkles className="w-5 h-5 text-indigo-300"/>
            </div>
            <div>
              <h2 className="text-base sm:text-lg font-bold">التقرير السريري الصوتي الشامل (AI Full Report)</h2>
              <p className="text-xs text-slate-300">
                التخصص النشط: {activeSpecialty.nameAr} ({activeSpecialty.nameEn})
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-xl text-slate-300 hover:text-white hover:bg-white/10 transition"
            aria-label="إغلاق"
          >
            <X className="w-5 h-5"/>
          </button>
        </div>

        {/* Scrollable Content */}
        <div className="flex-1 overflow-y-auto p-6 space-y-6">
          {/* Top Section: Voice Recorder + Transcript Input */}
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <label className="text-sm font-semibold text-slate-800 dark:text-slate-200">
                1. التسجيل الصوتي أو تفريغ المقابلة السريرية
              </label>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={toggleRecording}
                  className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-semibold transition ${
                    isRecording
                      ? 'bg-red-600 hover:bg-red-700 text-white animate-pulse'
                      : 'bg-indigo-600 hover:bg-indigo-700 text-white'
                  }`}
                >
                  {isRecording ? (
                    <>
                      <MicOff className="w-4 h-4"/>
                      إيقاف التسجيل
                    </>
                  ) : (
                    <>
                      <Mic className="w-4 h-4"/>
                      بدء التسجيل الصوتي
                    </>
                  )}
                </button>

                {transcript && (
                  <button
                    type="button"
                    onClick={() => {
                      setTranscript('');
                      setReport(null);
                    }}
                    className="px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 text-xs text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
                  >
                    مسح النص
                  </button>
                )}
              </div>
            </div>

            <textarea
              rows={4}
              value={transcript}
              onChange={(e) => setTranscript(e.target.value)}
              placeholder="تحدث بحرية باللهجة العراقية أو العربية مع المصطلحات الطبية الإنجليزية (مثال: مريض عمره 45 سنة يشكو من ألم صدري ضاغط منذ ساعتين، الضغط 150/95، نطلب تخطيط قلب ECG وإنزيمات قلبية ونبدأ بـ Aspirin 300mg)..."
              className="w-full p-3.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/70 text-slate-900 dark:text-white text-sm leading-relaxed focus:ring-2 focus:ring-indigo-500 outline-none"
            />

            <div className="flex justify-end">
              <button
                type="button"
                disabled={isGenerating || !transcript.trim()}
                onClick={handleGenerateReport}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white text-sm font-semibold shadow-sm transition"
              >
                {isGenerating ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin"/>
                    جاري تحليل البيانات وبناء التقرير...
                  </>
                ) : (
                  <>
                    <Sparkles className="w-4 h-4"/>
                    توليد التقرير الطبي المتكامل
                  </>
                )}
              </button>
            </div>
          </div>

          {error && (
            <div className="flex items-center gap-2.5 p-3.5 rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-800 text-red-700 dark:text-red-300 text-sm">
              <AlertCircle className="w-5 h-5 shrink-0"/>
              <span>{error}</span>
            </div>
          )}

          {/* Bottom Section: Structured Editable Report Output */}
          {report && (
            <div className="space-y-5 pt-4 border-t border-slate-200 dark:border-slate-800">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-emerald-600 dark:text-emerald-400 font-bold text-sm">
                  <CheckCircle2 className="w-5 h-5"/>
                  <span>التقرير السريري المستخرج (قابل للتعديل قبل الاعتماد)</span>
                </div>

                <button
                  type="button"
                  onClick={handleCopyFullText}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
                >
                  {copied ? <Check className="w-3.5 h-3.5 text-emerald-500"/> : <Copy className="w-3.5 h-3.5"/>}
                  {copied ? 'تم نسخ التقرير' : 'نسخ التقرير النصي'}
                </button>
              </div>

              {/* Clinical Grid */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700">
                  <label className="flex items-center gap-1.5 text-xs font-bold text-indigo-600 dark:text-indigo-400 mb-1.5">
                    <FileText className="w-3.5 h-3.5"/>
                    الشكوى الرئيسية (Chief Complaint)
                  </label>
                  <input
                    type="text"
                    value={report.chiefComplaint || ''}
                    onChange={(e) => setReport({ ...report, chiefComplaint: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm text-slate-900 dark:text-white"
                  />
                </div>

                <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700">
                  <label className="flex items-center gap-1.5 text-xs font-bold text-emerald-600 dark:text-emerald-400 mb-1.5">
                    <Stethoscope className="w-3.5 h-3.5"/>
                    التشخيص الأولي (Primary Diagnosis)
                  </label>
                  <input
                    type="text"
                    value={report.primaryDiagnosis || ''}
                    onChange={(e) => setReport({ ...report, primaryDiagnosis: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm text-slate-900 dark:text-white"
                  />
                </div>

                <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700">
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                    تاريخ المرض الحالي (History of Present Illness)
                  </label>
                  <textarea
                    rows={3}
                    value={report.historyOfPresentIllness || ''}
                    onChange={(e) => setReport({ ...report, historyOfPresentIllness: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm text-slate-900 dark:text-white"
                  />
                </div>

                <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700">
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                    الفحص السريري والعلامات الحيوية (Physical Exam & Vitals)
                  </label>
                  <textarea
                    rows={3}
                    value={report.physicalExam || ''}
                    onChange={(e) => setReport({ ...report, physicalExam: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm text-slate-900 dark:text-white"
                  />
                </div>
              </div>

              {/* Prescriptions & Labs */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700">
                  <div className="flex items-center gap-1.5 text-xs font-bold text-amber-600 dark:text-amber-400 mb-2">
                    <Pill className="w-3.5 h-3.5"/>
                    <span>العلاجات المقترحة ({report.prescriptions?.length || 0})</span>
                  </div>
                  {report.prescriptions?.length ? (
                    <ul className="space-y-1.5 text-xs text-slate-800 dark:text-slate-200" dir="ltr">
                      {report.prescriptions.map((med, i) => (
                        <li
                          key={i}
                          className="p-2 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700"
                        >
                          <span className="font-bold">{med.name}</span> — {med.dosage} | {med.frequency} ({med.duration})
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <p className="text-xs text-slate-500">لم تُذكر أدوية محددة في التسجيل.</p>
                  )}
                </div>

                <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700">
                  <div className="flex items-center gap-1.5 text-xs font-bold text-cyan-600 dark:text-cyan-400 mb-2">
                    <FlaskConical className="w-3.5 h-3.5"/>
                    <span>التحاليل والأشعة المطلوبة ({report.labOrders?.length || 0})</span>
                  </div>
                  {report.labOrders?.length ? (
                    <div className="flex flex-wrap gap-1.5" dir="ltr">
                      {report.labOrders.map((lab, i) => (
                        <span
                          key={i}
                          className="px-2.5 py-1 rounded-md bg-cyan-50 dark:bg-cyan-950/50 border border-cyan-200 dark:border-cyan-800 text-xs font-medium text-cyan-800 dark:text-cyan-200"
                        >
                          {lab}
                        </span>
                      ))}
                    </div>
                  ) : (
                    <p className="text-xs text-slate-500">لا توجد فحوصات مخبرية مطلوبة.</p>
                  )}
                </div>
              </div>

              {/* Treatment Plan & Follow Up */}
              <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700 space-y-2">
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300">
                  خطة العلاج والمتابعة (Treatment Plan & Follow-up)
                </label>
                <textarea
                  rows={2}
                  value={report.treatmentPlan || ''}
                  onChange={(e) => setReport({ ...report, treatmentPlan: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm text-slate-900 dark:text-white"
                />
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="flex items-center justify-between px-6 py-4 bg-slate-50 dark:bg-slate-950 border-t border-slate-200 dark:border-slate-800 shrink-0">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-xl border border-slate-300 dark:border-slate-700 text-sm font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            إلغاء
          </button>

          <button
            type="button"
            disabled={!report}
            onClick={handleApplyAndClose}
            className="inline-flex items-center gap-2 px-6 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:opacity-40 text-white text-sm font-bold shadow transition"
          >
            <CheckCircle2 className="w-4 h-4"/>
            اعتماد التقرير في سجل الفحص
          </button>
        </div>
      </div>
    </div>
  );
}

export default VoiceFullReportModal;
