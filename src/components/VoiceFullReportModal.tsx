'use client';

import React, { useEffect, useRef, useState } from 'react';
import {
  CheckCircle2,
  Mic,
  MicOff,
  Sparkles,
  Wand2,
  X,
} from 'lucide-react';
import { SpecialtyId, UiLanguage } from '@/types/logos';

export interface VoiceFullReportResult {
  chiefComplaint?: string;
  historyOfPresentIllness?: string;
  examinationFindings?: string;
  diagnosis?: string;
  clinicalAdvice?: string;
  vitalSigns?: {
    bp?: string;
    hr?: string;
    temp?: string;
    spo2?: string;
    rr?: string;
    rbs?: string;
    weight?: string;
    height?: string;
  };
  prescriptions?: Array<{
    drugName: string;
    genericName?: string;
    dosage: string;
    frequency: string;
    duration: string;
    instructions?: string;
  }>;
  diagnostics?: Array<{
    type: 'lab' | 'imaging' | string;
    name: string;
    urgency?: 'routine' | 'urgent' | string;
  }>;
}

interface VoiceFullReportModalProps {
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
    ageUnit?: string;
    gender: string;
    allergies?: string[];
    chronicDiseases?: string[];
    currentMedications?: string[];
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

/**
 * محلل سريري محلي احتياطي (Offline Clinical Parser)
 * يستخرج العلامات الحيوية والأقسام السريرية من النص الصوتي حتى عند انقطاع الإنترنت
 */
function parseTranscriptLocally(rawText: string): VoiceFullReportResult {
  const text = rawText.trim();
  const result: VoiceFullReportResult = {
    vitalSigns: {},
    prescriptions: [],
    diagnostics: [],
  };

  // استخراج ضغط الدم BP (مثل 130/85)
  const bpMatch = text.match(/\b(\d{2,3}\s*\/\s*\d{2,3})\b/);
  if (bpMatch && result.vitalSigns) {
    result.vitalSigns.bp = bpMatch[1].replace(/\s+/g, '');
  }

  // استخراج النبض HR
  const hrMatch = text.match(/(?:نبض|pulse|hr)\s*[:\-]?\s*(\d{2,3})/i);
  if (hrMatch && result.vitalSigns) {
    result.vitalSigns.hr = hrMatch[1];
  }

  // استخراج الأكسجين SpO2
  const spo2Match = text.match(/(?:أكسجين|اوكسجين|spo2|o2)\s*[:\-]?\s*(\d{2,3})/i);
  if (spo2Match && result.vitalSigns) {
    result.vitalSigns.spo2 = spo2Match[1];
  }

  // استخراج الحرارة Temp
  const tempMatch = text.match(/(?:حرارة|temp)\s*[:\-]?\s*(\d{2}(?:\.\d)?)/i);
  if (tempMatch && result.vitalSigns) {
    result.vitalSigns.temp = tempMatch[1];
  }

  // تقسيم الجمل لتوزيعها منطقياً على الشكوى، الفحص، والتشخيص
  const sentences = text
    .split(/[.،\n]+/)
    .map((s) => s.trim())
    .filter(Boolean);

  if (sentences.length > 0) {
    result.chiefComplaint = sentences[0];
  }
  if (sentences.length > 1) {
    result.historyOfPresentIllness = sentences.slice(0, 3).join('. ');
  }

  const examSentence = sentences.find((s) =>
    /(?:فحص|examination|exam|طبيعي|سليم|normal|clear)/i.test(s)
  );
  if (examSentence) {
    result.examinationFindings = examSentence;
  }

  const diagSentence = sentences.find((s) =>
    /(?:تشخيص|diagnosis|يعاني من|التهاب|شقيقة|migraine|hypertension|diabetes)/i.test(
      s
    )
  );
  if (diagSentence) {
    result.diagnosis = diagSentence.replace(/^(?:التشخيص|diagnosis)\s*[:\-]?\s*/i, '');
  }

  return result;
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
  const [isRecording, setIsRecording] = useState(false);
  const [speechSupported, setSpeechSupported] = useState(true);
  const [transcript, setTranscript] = useState('');
  const [analyzing, setAnalyzing] = useState(false);
  const [parsedPreview, setParsedPreview] =
    useState<VoiceFullReportResult | null>(null);

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const recognitionRef = useRef<any>(null);
  const isAr = lang === 'ar';

  useEffect(() => {
    if (typeof window === 'undefined') return;
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const win = window as any;
    const SpeechRec =
      win.SpeechRecognition || win.webkitSpeechRecognition;

    if (!SpeechRec) {
      setSpeechSupported(false);
      return;
    }

    const recognition = new SpeechRec();
    recognition.continuous = true;
    recognition.interimResults = true;
    recognition.lang = isAr ? 'ar-IQ' : 'en-US';

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    recognition.onresult = (event: any) => {
      let finalChunk = '';
      for (let i = event.resultIndex; i < event.results.length; i++) {
        if (event.results[i].isFinal) {
          finalChunk += `${event.results[i][0].transcript} `;
        }
      }
      if (finalChunk) {
        setTranscript((prev) => `${prev} ${finalChunk}`.trim());
      }
    };

    recognition.onerror = () => {
      setIsRecording(false);
    };

    recognition.onend = () => {
      setIsRecording(false);
    };

    recognitionRef.current = recognition;

    return () => {
      try {
        recognition.stop();
      } catch {
        // ignore
      }
    };
  }, [isAr]);

  if (!isOpen) return null;

  const toggleRecording = () => {
    if (!recognitionRef.current) return;
    if (isRecording) {
      recognitionRef.current.stop();
      setIsRecording(false);
    } else {
      try {
        recognitionRef.current.start();
        setIsRecording(true);
      } catch {
        setIsRecording(false);
      }
    }
  };

  const handleAnalyzeTranscript = async () => {
    if (!transcript.trim()) return;
    setAnalyzing(true);
    try {
      // محاولة التحليل عبر مسار الذكاء الاصطناعي في السيرفر إن وجد
      const res = await fetch('/api/ai-copilot', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          mode: 'voice_scribe',
          transcript,
          specialtyId,
          specialtyName: isAr ? specialtyNameAr : specialtyNameEn,
          patient,
          currentVitals,
          lang,
        }),
      });

      if (res.ok) {
        const data = await res.json();
        if (data?.structuredReport) {
          setParsedPreview(data.structuredReport);
          setAnalyzing(false);
          return;
        }
      }
    } catch {
      // الانتقال التلقائي للمحلل السريري المحلي عند انقطاع الشبكة
    }

    const fallbackReport = parseTranscriptLocally(transcript);
    setParsedPreview(fallbackReport);
    setAnalyzing(false);
  };

  const handleConfirmApply = () => {
    if (!parsedPreview) return;
    onApplyFullReport(parsedPreview);
    setTranscript('');
    setParsedPreview(null);
    onClose();
  };

  return (
    <div
      dir={isAr ? 'rtl' : 'ltr'}
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 p-3 backdrop-blur-sm"
    >
      <div className="flex max-h-[90vh] w-full max-w-2xl flex-col overflow-hidden rounded-3xl border border-clinic-border bg-clinic-card shadow-2xl">
        {/* الرأس */}
        <div className="flex items-center justify-between border-b border-clinic-border bg-clinic-subtle/70 px-5 py-3.5">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-teal-600 text-white">
              <Sparkles className="h-4 w-4" />
            </div>
            <div>
              <h3 className="text-sm font-extrabold text-clinic-ink">
                {isAr
                  ? 'المدوّن الصوتي السريري الذكي (AI Voice Scribe)'
                  : 'Clinical AI Voice Scribe'}
              </h3>
              <p className="text-[11px] text-clinic-secondary">
                {isAr
                  ? `المراجع: ${patient.fullName} — تحدث أو اكتب ملخص الزيارة لتوزيعه تلقائياً`
                  : `Patient: ${patient.fullName} — Dictate or paste clinical notes`}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="rounded-xl border border-clinic-border bg-clinic-card p-2 text-clinic-secondary hover:text-rose-600"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* المحتوى */}
        <div className="flex-1 space-y-4 overflow-y-auto p-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            {speechSupported ? (
              <button
                type="button"
                onClick={toggleRecording}
                className={`inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-xs font-extrabold text-white shadow-sm transition ${
                  isRecording
                    ? 'animate-pulse bg-rose-600 hover:bg-rose-700'
                    : 'bg-teal-600 hover:bg-teal-700'
                }`}
              >
                {isRecording ? (
                  <>
                    <MicOff className="h-4 w-4" />
                    <span>
                      {isAr ? 'إيقاف التسجيل الصوتي' : 'Stop Recording'}
                    </span>
                  </>
                ) : (
                  <>
                    <Mic className="h-4 w-4" />
                    <span>
                      {isAr ? 'بدء الإملاء الصوتي المباشر' : 'Start Live Dictation'}
                    </span>
                  </>
                )}
              </button>
            ) : (
              <span className="rounded-xl bg-amber-500/15 px-3 py-1.5 text-xs font-bold text-amber-700 dark:text-amber-300">
                {isAr
                  ? 'المتصفح الحالي لا يدعم الميكروفون المباشر — يمكنك الكتابة أو اللصق أدناه'
                  : 'Browser Speech API unavailable — type or paste notes below'}
              </span>
            )}

            <button
              type="button"
              disabled={!transcript.trim() || analyzing}
              onClick={handleAnalyzeTranscript}
              className="inline-flex items-center gap-1.5 rounded-xl border border-teal-600/40 bg-teal-600/10 px-4 py-2 text-xs font-extrabold text-teal-700 hover:bg-teal-600/20 disabled:opacity-50 dark:text-teal-300"
            >
              <Wand2 className="h-3.5 w-3.5" />
              <span>
                {analyzing
                  ? isAr
                    ? 'جاري استخراج الحقول...'
                    : 'Extracting...'
                  : isAr
                  ? 'تحليل وتنظيم التقرير'
                  : 'Structure Clinical Note'}
              </span>
            </button>
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-bold text-clinic-ink">
              {isAr
                ? 'النص الصوتي المفرّغ (يمكنك تعديله يدوياً قبل التحليل):'
                : 'Dictated / Entered Clinical Narrative:'}
            </label>
            <textarea
              rows={4}
              value={transcript}
              onChange={(e) => setTranscript(e.target.value)}
              placeholder={
                isAr
                  ? 'مثال: المراجع يعاني من صداع نصفي منذ ثلاثة أيام، الضغط 130/85، النبض 78، الفحص العصبي سليم، التشخيص شقيقة بدون أورة...'
                  : 'e.g. Patient presents with 3-day throbbing headache, BP 130/85, HR 78, neurological exam intact...'
              }
              className="logos-input w-full text-xs leading-relaxed"
            />
          </div>

          {parsedPreview && (
            <div className="space-y-2.5 rounded-2xl border border-teal-600/30 bg-teal-600/5 p-4 text-xs">
              <div className="flex items-center gap-1.5 font-extrabold text-teal-700 dark:text-teal-300">
                <CheckCircle2 className="h-4 w-4" />
                <span>
                  {isAr
                    ? 'معاينة الحقول المستخرجة الجاهزة للإدراج:'
                    : 'Extracted Fields Ready to Apply:'}
                </span>
              </div>

              {parsedPreview.chiefComplaint && (
                <div>
                  <strong>{isAr ? 'الشكوى الرئيسية:' : 'CC:'}</strong>{' '}
                  {parsedPreview.chiefComplaint}
                </div>
              )}
              {parsedPreview.examinationFindings && (
                <div>
                  <strong>{isAr ? 'الفحص السريري:' : 'Exam:'}</strong>{' '}
                  {parsedPreview.examinationFindings}
                </div>
              )}
              {parsedPreview.diagnosis && (
                <div>
                  <strong>{isAr ? 'التشخيص:' : 'Diagnosis:'}</strong>{' '}
                  {parsedPreview.diagnosis}
                </div>
              )}
              {parsedPreview.vitalSigns &&
                Object.values(parsedPreview.vitalSigns).some(Boolean) && (
                  <div className="font-mono text-[11px] text-clinic-secondary">
                    Vitals: {JSON.stringify(parsedPreview.vitalSigns)}
                  </div>
                )}
            </div>
          )}
        </div>

        {/* التذييل */}
        <div className="flex items-center justify-end gap-2 border-t border-clinic-border bg-clinic-subtle/50 px-5 py-3">
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl border border-clinic-border bg-clinic-card px-4 py-2 text-xs font-bold text-clinic-secondary hover:text-clinic-ink"
          >
            {isAr ? 'إلغاء' : 'Cancel'}
          </button>
          <button
            type="button"
            disabled={!parsedPreview}
            onClick={handleConfirmApply}
            className="inline-flex items-center gap-1.5 rounded-xl bg-teal-600 px-5 py-2 text-xs font-extrabold text-white shadow-sm hover:bg-teal-700 disabled:opacity-50"
          >
            <CheckCircle2 className="h-4 w-4" />
            <span>
              {isAr
                ? 'إدراج التقرير في سجل الزيارة'
                : 'Insert into Visit Record'}
            </span>
          </button>
        </div>
      </div>
    </div>
  );
}
