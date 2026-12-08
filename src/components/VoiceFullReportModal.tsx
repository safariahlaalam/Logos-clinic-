'use client';

import React, { useEffect, useRef, useState } from 'react';
import {
  Mic,
  Square,
  Sparkles,
  X,
  CheckSquare,
  AlertTriangle,
  ShieldAlert,
  CheckCircle2,
  RotateCcw,
} from 'lucide-react';
import { SpecialtyId } from '@/types/logos';
import type { StructuredScribePayload } from '@/app/api/ai-scribe/route';
import { useVoiceInput } from '@/components/voice/DictationButton';
import { SCRIBE_PART_LABEL, acceptedReport, scribeParts, type ScribePart } from '@/lib/voice/scribe-apply';

export interface AiScribeTargetSections {
  history: boolean;
  examination: boolean;
  specialClinicalExams: boolean;
  specialProcedures: boolean;
  diagnostics: boolean;
  medications: boolean;
  diagnosis: boolean;
  referralLetter: boolean;
}

const DEFAULT_SECTIONS: AiScribeTargetSections = {
  history: true,
  examination: true,
  specialClinicalExams: true,
  specialProcedures: true,
  diagnostics: true,
  medications: true,
  diagnosis: true,
  referralLetter: true,
};

/** Replaceable Speech-to-Text adapter interface (Web Speech API default; swappable for Whisper/Groq) */
interface SpeechRecognitionInstance {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onstart: (() => void) | null;
  onend: (() => void) | null;
  onerror: ((ev: { error: string }) => void) | null;
  onresult: ((ev: { results: ArrayLike<{ 0: { transcript: string } }> }) => void) | null;
  start: () => void;
  stop: () => void;
}

interface VoiceFullReportModalProps {
  isOpen: boolean;
  onClose: () => void;
  specialtyId: SpecialtyId;
  patientName: string;
  patientId: string;
  onApplyStructuredData: (
    data: StructuredScribePayload,
    selectedSections: AiScribeTargetSections
  ) => void;
}

export function VoiceFullReportModal({
  isOpen,
  onClose,
  specialtyId,
  patientName,
  patientId,
  onApplyStructuredData,
}: VoiceFullReportModalProps) {
  const voice = useVoiceInput();
  const [consent, setConsent] = useState(false);
  const [accepted, setAccepted] = useState<Set<ScribePart>>(new Set());
  const [sections, setSections] =
    useState<AiScribeTargetSections>(DEFAULT_SECTIONS);
  const [dictationLang, setDictationLang] = useState<'ar-IQ' | 'en-US'>('ar-IQ');
  const [outputLanguage, setOutputLanguage] = useState<'mixed' | 'ar' | 'en'>('mixed');
  const [transcript, setTranscript] = useState('');
  const [recording, setRecording] = useState(false);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Mandatory Physician Review Draft (never auto-applies silently!)
  const [reviewDraft, setReviewDraft] = useState<StructuredScribePayload | null>(null);
  const [rxVerified, setRxVerified] = useState<Record<number, boolean>>({});
  const [providerUsed, setProviderUsed] = useState<string>('');
  const [aiNotice, setAiNotice] = useState<string | null>(null);

  const recognitionRef = useRef<SpeechRecognitionInstance | null>(null);

  useEffect(() => {
    return () => {
      recognitionRef.current?.stop();
    };
  }, []);

  if (!isOpen) return null;

  const toggleSection = (key: keyof AiScribeTargetSections) => {
    setSections((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const handleToggleRecording = () => {
    if (recording && recognitionRef.current) {
      recognitionRef.current.stop();
      setRecording(false);
      return;
    }
    if (!consent) {
      setErrorMsg('سجّل موافقة المريض على تسجيل المعاينة أولاً.');
      return;
    }
    if (!voice.enabled) {
      setErrorMsg('الإملاء الصوتي موقوف في إعدادات الذكاء الاصطناعي للعيادة. يمكنك كتابة أو لصق النص أدناه.');
      return;
    }

    const win = window as unknown as {
      SpeechRecognition?: new () => SpeechRecognitionInstance;
      webkitSpeechRecognition?: new () => SpeechRecognitionInstance;
    };
    const SpeechRec = win.SpeechRecognition || win.webkitSpeechRecognition;

    if (!SpeechRec) {
      setErrorMsg(
        'المتصفح لا يدعم الإملاء الصوتي المباشر (Web Speech API). يمكنك كتابة أو لصق النص أدناه.'
      );
      return;
    }

    setErrorMsg(null);
    const recognition = new SpeechRec();
    recognition.lang = dictationLang;
    recognition.continuous = true;
    recognition.interimResults = true;

    recognition.onstart = () => setRecording(true);
    recognition.onend = () => setRecording(false);
    recognition.onerror = (ev) => {
      setRecording(false);
      setErrorMsg(`تنبيه الميكروفون: ${ev.error}`);
    };
    recognition.onresult = (event) => {
      let text = '';
      for (let i = 0; i < event.results.length; i++) {
        text += `${event.results[i][0].transcript} `;
      }
      setTranscript(text.trim());
    };

    recognitionRef.current = recognition;
    recognition.start();
  };

  const handleAnalyzeToReview = async () => {
    if (!transcript.trim()) return;
    if (recording && recognitionRef.current) {
      recognitionRef.current.stop();
      setRecording(false);
    }

    setLoading(true);
    setErrorMsg(null);

    try {
      const res = await fetch('/api/ai-scribe', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          transcript,
          patientId,
          consent,
          specialtyId,
          outputLanguage,
          requestedSections: sections,
        }),
      });
      const json = await res.json();
      if (!json?.ok || !json?.report) {
        setErrorMsg(json?.error || 'تعذر تحليل الإملاء الصوتي.');
        return;
      }
      setProviderUsed(json.providerUsed || (json.mode === 'offline_safe' ? 'وضع محلي بدون ذكاء اصطناعي' : ''));
      setAiNotice(json.aiUnavailable?.message ?? null);
      setReviewDraft(json.report as StructuredScribePayload);
      setRxVerified({});
      setAccepted(new Set());
    } catch {
      setErrorMsg('تعذر الاتصال بخدمة التحليل الصوتي.');
    } finally {
      setLoading(false);
    }
  };

  const handleConfirmAndApply = () => {
    if (!reviewDraft) return;
    // Only accepted parts, and only medicines the doctor ticked one by one.
    const verified = new Set(Object.keys(rxVerified).filter((k) => rxVerified[Number(k)]).map(Number));
    const parts = new Set(accepted);
    if (verified.size) parts.add('medications');
    onApplyStructuredData(acceptedReport(reviewDraft, parts, verified), sections);
    setReviewDraft(null);
    onClose();
  };

  const SECTION_ITEMS: Array<{ key: keyof AiScribeTargetSections; label: string }> = [
    { key: 'history', label: 'التاريخ المرضي (HX)' },
    { key: 'examination', label: 'الفحص السريري (Exam)' },
    { key: 'specialClinicalExams', label: 'ملاحظات خاصة (Special)' },
    { key: 'specialProcedures', label: 'الإجراءات (Procedures)' },
    { key: 'diagnostics', label: 'التحاليل والأشعة والأنسجة' },
    { key: 'diagnosis', label: 'التشخيص (Diagnosis)' },
    { key: 'medications', label: 'الأدوية (Rx)' },
    { key: 'referralLetter', label: 'الإحالة (Referral)' },
  ];

  const anythingAccepted = accepted.size > 0 || Object.values(rxVerified).some(Boolean);
  const hasUnverifiedMeds =
    (reviewDraft?.prescriptions?.length || 0) > 0 &&
    reviewDraft!.prescriptions.some((_, idx) => !rxVerified[idx]);

  return (
    <div
      dir="rtl"
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 p-4 backdrop-blur-sm"
    >
      <div className="flex max-h-[92vh] w-full max-w-3xl flex-col overflow-hidden rounded-3xl border border-clinic-border bg-clinic-card shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-clinic-border bg-clinic-subtle/70 px-5 py-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-clinic-accent text-white">
              <Sparkles className="h-4 w-4" />
            </div>
            <div>
              <h3 className="text-sm font-extrabold text-clinic-ink">
                التوثيق الصوتي الطبي الذكي (Iraqi Arabic AI Scribe)
              </h3>
              <p className="text-[11px] text-clinic-secondary">
                المراجع: {patientName} • يفهم اللهجة العراقية ويحولها إلى مصطلحات سريرية مع مراجعة إلزامية قبل الاعتماد
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl p-1.5 text-clinic-secondary hover:bg-clinic-card hover:text-clinic-ink"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 space-y-4 overflow-y-auto p-5">
          {!reviewDraft ? (
            <>
              {/* Target Sections */}
              <div className="space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                  <span className="font-bold text-clinic-ink">الأقسام المستهدفة:</span>
                  <div className="flex items-center gap-2">
                    <select
                      value={dictationLang}
                      onChange={(e) => setDictationLang(e.target.value as 'ar-IQ' | 'en-US')}
                      className="logos-input py-1 text-[11px] font-bold"
                    >
                      <option value="ar-IQ">إملاء: عربي عراقي (ar-IQ)</option>
                      <option value="en-US">Dictation: English (en-US)</option>
                    </select>
                    <select
                      value={outputLanguage}
                      onChange={(e) =>
                        setOutputLanguage(e.target.value as 'mixed' | 'ar' | 'en')
                      }
                      className="logos-input py-1 text-[11px] font-bold"
                    >
                      <option value="mixed">الإخراج: طبي مهني (مزدوج)</option>
                      <option value="en">Output: Medical English</option>
                      <option value="ar">الإخراج: عربي طبي فصيح</option>
                    </select>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-4">
                  {SECTION_ITEMS.map((item) => (
                    <button
                      key={item.key}
                      type="button"
                      onClick={() => toggleSection(item.key)}
                      className={`flex items-center gap-1.5 rounded-xl border px-2.5 py-2 text-start text-[11px] font-bold transition ${
                        sections[item.key]
                          ? 'border-clinic-accent bg-clinic-accentSoft text-clinic-ink'
                          : 'border-clinic-border bg-clinic-subtle/40 text-clinic-muted line-through'
                      }`}
                    >
                      <CheckSquare className="h-3.5 w-3.5 shrink-0 text-clinic-accent" />
                      <span className="truncate">{item.label}</span>
                    </button>
                  ))}
                </div>
              </div>

              <label className="flex items-start gap-2 rounded-2xl border border-clinic-border bg-clinic-subtle/40 p-3 text-xs font-bold text-clinic-ink">
                <input type="checkbox" checked={consent} onChange={(e) => setConsent(e.target.checked)} className="mt-0.5 h-4 w-4 accent-teal-600" />
                <span>
                  وافق المريض (أو وليّ أمره) على تسجيل هذه المعاينة وتحويلها إلى مسودة ملاحظة. تُسجَّل الموافقة باسمك ووقتها.
                  <span className="mt-1 block text-[10px] font-normal text-clinic-secondary">
                    لا يُحفظ أي تسجيل صوتي. يُحذف اسم المريض ورقم هاتفه من النص قبل إرساله للتحليل. لا يُضاف شيء إلى الملف قبل أن تقبل كل جزء.
                    {!voice.enabled && ' الميكروفون موقوف في إعدادات العيادة؛ يمكن كتابة النص أو لصقه.'}
                  </span>
                </span>
              </label>

              {/* Dictation Area */}
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-clinic-secondary">
                    النص المُملى (يُشغّل الميكروفون فقط بأمر صريح منك):
                  </span>
                  <button
                    type="button"
                    onClick={handleToggleRecording}
                    className={`inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-extrabold text-white transition ${
                      recording
                        ? 'animate-pulse bg-rose-600 hover:bg-rose-700'
                        : 'bg-teal-600 hover:bg-teal-700'
                    }`}
                  >
                    {recording ? (
                      <>
                        <Square className="h-3.5 w-3.5" />
                        <span>إيقاف التسجيل</span>
                      </>
                    ) : (
                      <>
                        <Mic className="h-3.5 w-3.5" />
                        <span>بدء التسجيل الصوتي</span>
                      </>
                    )}
                  </button>
                </div>

                <textarea
                  rows={6}
                  value={transcript}
                  onChange={(e) => setTranscript(e.target.value)}
                  placeholder="مثال باللهجة العراقية: مريض عمره 42 سنة عنده لعبان نفس ومغص قوي بالجهة اليمنى العليا من بطنه صارله يومين ويا سخونة خفيفة، الفحص أظهر علامة مورفي موجبة، نحتاج سونار بطن ووظائف كبد وCBC..."
                  className="logos-input w-full text-xs leading-relaxed"
                />
              </div>

              {errorMsg && (
                <div className="rounded-xl border border-rose-500/35 bg-rose-500/10 px-3.5 py-2.5 text-xs font-bold text-rose-600 dark:text-rose-300">
                  {errorMsg}
                </div>
              )}
            </>
          ) : (
            /* Step 2: Mandatory Physician Review & Verification */
            <div className="space-y-4">
              {aiNotice && (
                <p role="status" className="rounded-2xl border border-rose-500/35 bg-rose-500/10 px-4 py-2.5 text-xs font-bold leading-relaxed text-rose-700 dark:text-rose-300">
                  {aiNotice} تم تجهيز مسودة أولية من النص المُملى دون ذكاء اصطناعي؛ راجعها وأكملها يدوياً.
                </p>
              )}
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-clinic-accent/30 bg-clinic-accentSoft px-4 py-2.5 text-xs">
                <div className="flex items-center gap-2 font-bold text-clinic-ink">
                  <CheckCircle2 className="h-4 w-4 text-clinic-accent" />
                  <span>
                    مراجعة الطبيب الإلزامية قبل الحفظ في السجل السريري{' '}
                    {providerUsed ? `(${providerUsed})` : ''}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => setReviewDraft(null)}
                  className="inline-flex items-center gap-1 rounded-lg bg-clinic-card px-2.5 py-1 text-[11px] font-bold text-clinic-secondary hover:text-clinic-ink"
                >
                  <RotateCcw className="h-3 w-3" />
                  <span>العودة للإملاء</span>
                </button>
              </div>

              {/* Highlighted Uncertain Transcriptions */}
              {reviewDraft.uncertainTermsToReview.length > 0 && (
                <div className="space-y-1.5 rounded-2xl border border-amber-500/40 bg-amber-500/10 p-3.5 text-xs">
                  <div className="flex items-center gap-1.5 font-extrabold text-amber-800 dark:text-amber-300">
                    <AlertTriangle className="h-4 w-4 shrink-0" />
                    <span>عبارات غير مؤكدة تتطلب مراجعة الطبيب (لم يتم التخمين):</span>
                  </div>
                  {reviewDraft.uncertainTermsToReview.map((item, idx) => (
                    <div
                      key={idx}
                      className="rounded-lg bg-clinic-card/80 px-3 py-1.5 text-[11px]"
                    >
                      <strong className="text-amber-700 dark:text-amber-300">
                        “{item.spokenPhrase}”
                      </strong>{' '}
                      <span className="text-clinic-secondary">
                        ({item.section}) — {item.reason}
                      </span>
                    </div>
                  ))}
                </div>
              )}

              {/* Accept each part separately */}
              <div className="space-y-1.5 rounded-2xl border border-clinic-border bg-clinic-card p-3.5 text-xs">
                <div className="font-extrabold text-clinic-ink">اختر ما يُضاف إلى ملف المريض (لا شيء يُضاف دون قبولك):</div>
                <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
                  {scribeParts(reviewDraft).filter((p) => p !== 'medications').map((p) => (
                    <label key={p} className="flex items-center gap-2 rounded-lg bg-clinic-subtle/50 px-2.5 py-1.5 font-bold text-clinic-ink">
                      <input
                        type="checkbox"
                        checked={accepted.has(p)}
                        onChange={(e) =>
                          setAccepted((prev) => {
                            const next = new Set(prev);
                            if (e.target.checked) next.add(p);
                            else next.delete(p);
                            return next;
                          })
                        }
                        className="h-4 w-4 accent-teal-600"
                      />
                      <span>قبول: {SCRIBE_PART_LABEL[p][0]}</span>
                    </label>
                  ))}
                </div>
                {reviewDraft.prescriptions.length > 0 && (
                  <p className="text-[11px] text-clinic-secondary">الأدوية تُقبل كلٌّ على حدة في الجدول أدناه، ثم تمر بمراجعة النقاط الـ11 قبل التوقيع.</p>
                )}
              </div>

              {/* Editable Structured Clinical Fields */}
              <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-bold text-clinic-secondary">
                    الشكوى الرئيسية (Chief Complaint)
                  </label>
                  <input
                    type="text"
                    value={reviewDraft.chiefComplaint}
                    onChange={(e) =>
                      setReviewDraft({ ...reviewDraft, chiefComplaint: e.target.value })
                    }
                    className="logos-input w-full text-xs"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-bold text-clinic-secondary">
                    التشخيص المقترح (Diagnosis)
                  </label>
                  <input
                    type="text"
                    value={reviewDraft.diagnosis}
                    onChange={(e) =>
                      setReviewDraft({ ...reviewDraft, diagnosis: e.target.value })
                    }
                    className="logos-input w-full text-xs"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-bold text-clinic-secondary">
                    تاريخ المرض (HX)
                  </label>
                  <textarea
                    rows={3}
                    value={reviewDraft.historyOfPresentIllness}
                    onChange={(e) =>
                      setReviewDraft({
                        ...reviewDraft,
                        historyOfPresentIllness: e.target.value,
                      })
                    }
                    className="logos-input w-full text-xs"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-bold text-clinic-secondary">
                    الفحص السريري (Examination)
                  </label>
                  <textarea
                    rows={3}
                    value={reviewDraft.examinationFindings}
                    onChange={(e) =>
                      setReviewDraft({
                        ...reviewDraft,
                        examinationFindings: e.target.value,
                      })
                    }
                    className="logos-input w-full text-xs"
                  />
                </div>
              </div>

              {/* Mandatory Medication Verification Table */}
              {reviewDraft.prescriptions.length > 0 && (
                <div className="space-y-2 rounded-2xl border border-rose-500/30 bg-rose-500/5 p-3.5">
                  <div className="flex items-center gap-2 text-xs font-extrabold text-rose-700 dark:text-rose-300">
                    <ShieldAlert className="h-4 w-4 shrink-0" />
                    <span>
                      تأكيد الأدوية والجرعات (لا يُضاف أي دواء دون تأشير واعتماد الطبيب صراحةً):
                    </span>
                  </div>
                  <div className="space-y-2">
                    {reviewDraft.prescriptions.map((med, idx) => (
                      <div
                        key={idx}
                        className="grid grid-cols-1 gap-2 rounded-xl border border-clinic-border bg-clinic-card p-2.5 text-xs sm:grid-cols-12"
                      >
                        <label className="flex items-center gap-1.5 font-bold text-clinic-ink sm:col-span-2">
                          <input
                            type="checkbox"
                            checked={Boolean(rxVerified[idx])}
                            onChange={(e) =>
                              setRxVerified((prev) => ({
                                ...prev,
                                [idx]: e.target.checked,
                              }))
                            }
                            className="h-4 w-4 accent-teal-600"
                          />
                          <span>اعتماد</span>
                        </label>
                        <input
                          type="text"
                          value={med.drugName}
                          onChange={(e) => {
                            const next = [...reviewDraft.prescriptions];
                            next[idx] = { ...next[idx], drugName: e.target.value };
                            setReviewDraft({ ...reviewDraft, prescriptions: next });
                          }}
                          placeholder="Drug name"
                          className="logos-input sm:col-span-4"
                        />
                        <input
                          type="text"
                          value={med.dosage}
                          onChange={(e) => {
                            const next = [...reviewDraft.prescriptions];
                            next[idx] = { ...next[idx], dosage: e.target.value };
                            setReviewDraft({ ...reviewDraft, prescriptions: next });
                          }}
                          placeholder="Dose"
                          className="logos-input sm:col-span-2"
                        />
                        <input
                          type="text"
                          value={med.route}
                          onChange={(e) => {
                            const next = [...reviewDraft.prescriptions];
                            next[idx] = { ...next[idx], route: e.target.value };
                            setReviewDraft({ ...reviewDraft, prescriptions: next });
                          }}
                          placeholder="Route"
                          className="logos-input sm:col-span-2"
                        />
                        <input
                          type="text"
                          value={med.frequency}
                          onChange={(e) => {
                            const next = [...reviewDraft.prescriptions];
                            next[idx] = { ...next[idx], frequency: e.target.value };
                            setReviewDraft({ ...reviewDraft, prescriptions: next });
                          }}
                          placeholder="Frequency"
                          className="logos-input sm:col-span-2"
                        />
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Footer Actions */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-clinic-border bg-clinic-subtle/50 px-5 py-3.5">
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl border border-clinic-border bg-clinic-card px-4 py-2 text-xs font-bold text-clinic-secondary hover:text-clinic-ink"
          >
            إلغاء
          </button>

          {!reviewDraft ? (
            <button
              type="button"
              disabled={loading || !transcript.trim() || !consent}
              onClick={handleAnalyzeToReview}
              className="logos-btn-primary rounded-xl px-5 py-2.5 text-xs font-extrabold disabled:opacity-50"
            >
              {loading ? 'جاري التحليل والهيكلة...' : 'تحليل ومراجعة قبل الإدراج'}
            </button>
          ) : (
            <button
              type="button"
              onClick={handleConfirmAndApply}
              disabled={!anythingAccepted}
              className="logos-btn-primary inline-flex items-center gap-1.5 rounded-xl px-5 py-2.5 text-xs font-extrabold disabled:opacity-50"
            >
              <CheckCircle2 className="h-4 w-4" />
              <span>
                {hasUnverifiedMeds
                  ? 'إضافة الأجزاء المقبولة (دون الأدوية غير المؤشرة)'
                  : 'إضافة الأجزاء المقبولة إلى ملف المريض'}
              </span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
