'use client';

import React, { useState, useRef } from 'react';
import { Mic, Square, Sparkles, CheckCircle2, X, FileText, Pill } from 'lucide-react';

export interface StructuredVoiceReport {
  chiefComplaint: string;
  historyOfPresentIllness: string;
  pastAndDrugHistory: string;
  clinicalExamination: string;
  diagnosis: string;
  treatmentPlan: string;
  medications: { name: string; dose: string; frequency: string; duration: string }[];
  investigations: string[];
}

export default function VoiceFullReportModal({
  isOpen,
  onClose,
  specialtyName,
  onApplyReport,
}: {
  isOpen: boolean;
  onClose: () => void;
  specialtyName: string;
  onApplyReport: (report: StructuredVoiceReport) => void;
}) {
  const [isRecording, setIsRecording] = useState(false);
  const [transcript, setTranscript] = useState('');
  const [isProcessing, setIsProcessing] = useState(false);
  const [parsedReport, setParsedReport] = useState<StructuredVoiceReport | null>(null);
  const recognitionRef = useRef<any>(null);

  if (!isOpen) return null;

  const startRecording = () => {
    const SpeechRecognition =
      (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    if (!SpeechRecognition) {
      alert('متصفحك لا يدعم التعرف الصوتي المباشر، يمكنك كتابة أو لصق النص وسينظمه الذكاء الاصطناعي.');
      return;
    }
    const recognition = new SpeechRecognition();
    recognition.lang = 'ar-IQ';
    recognition.continuous = true;
    recognition.interimResults = true;

    recognition.onresult = (event: any) => {
      let fullText = '';
      for (let i = 0; i < event.results.length; i++) {
        fullText += event.results[i][0].transcript + ' ';
      }
      setTranscript(fullText.trim());
    };

    recognition.onerror = () => setIsRecording(false);
    recognition.start();
    recognitionRef.current = recognition;
    setIsRecording(true);
  };

  const stopRecording = () => {
    recognitionRef.current?.stop();
    setIsRecording(false);
  };

  const generateFullReport = async () => {
    if (!transcript.trim()) return;
    setIsProcessing(true);
    try {
      const res = await fetch('/api/ai-scribe', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          mode: 'voice-full-report',
          specialty: specialtyName,
          transcript,
        }),
      });
      const data = await res.json();
      setParsedReport(data.report);
    } catch {
      alert('حدث خطأ أثناء تحليل النص الصوتي، يرجى المحاولة مجدداً.');
    } finally {
      setIsProcessing(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="bg-white rounded-3xl max-w-2xl w-full max-h-[90vh] overflow-y-auto p-6 shadow-2xl border border-slate-200">
        <div className="flex items-center justify-between pb-4 border-b border-slate-100">
          <div className="flex items-center gap-2.5">
            <div className="w-10 h-10 rounded-2xl bg-teal-50 text-teal-700 flex items-center justify-center">
              <Mic className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base font-bold text-slate-900">
                الإملاء الصوتي الذكي للتقرير الكامل والهستري (AI Scribe)
              </h2>
              <p className="text-xs text-slate-500">
                تحدث عن القصة المرضية، الفحص، التشخيص، والعلاجات وسيتم بناء التقرير والوصفة تلقائياً
              </p>
            </div>
          </div>
          <button onClick={onClose} className="p-2 rounded-xl hover:bg-slate-100">
            <X className="w-5 h-5 text-slate-500" />
          </button>
        </div>

        {/* أزرار التسجيل الصوتي */}
        <div className="my-5 flex flex-col items-center gap-3 p-5 rounded-2xl bg-slate-50 border border-slate-200/80">
          {!isRecording ? (
            <button
              type="button"
              onClick={startRecording}
              className="flex items-center gap-2 px-6 py-3 rounded-2xl bg-teal-700 hover:bg-teal-800 text-white font-bold text-sm shadow-md transition"
            >
              <Mic className="w-5 h-5" />
              بدء التحدث وتسجيل الهستري والعلاجات
            </button>
          ) : (
            <button
              type="button"
              onClick={stopRecording}
              className="flex items-center gap-2 px-6 py-3 rounded-2xl bg-rose-600 text-white font-bold text-sm animate-pulse shadow-md"
            >
              <Square className="w-4 h-4" />
              إيقاف التسجيل الصوتي
            </button>
          )}

          <textarea
            rows={4}
            value={transcript}
            onChange={(e) => setTranscript(e.target.value)}
            placeholder="سيظهر الكلام المنطوق هنا مباشرة... (مثال: المريض يعاني من ألم في المعدة منذ 3 أيام مع حموضة، لديه تحسس من البنسلين، التشخيص التهاب معدة حاد، اكتب له نيكسيوم 40 صباحاً قبل الأكل لمدة شهر وتحليل جرثومة المعدة...)"
            className="w-full text-sm bg-white"
          />

          <button
            type="button"
            disabled={!transcript.trim() || isProcessing}
            onClick={generateFullReport}
            className="w-full py-3 rounded-xl bg-slate-900 text-white font-bold text-sm flex items-center justify-center gap-2 disabled:opacity-40"
          >
            <Sparkles className="w-4 h-4 text-amber-400" />
            {isProcessing ? 'جاري تنظيم التقرير واستخراج العلاجات بالذكاء الاصطناعي...' : 'تحويل الصوت إلى تقرير طبي كامل + وصفة'}
          </button>
        </div>

        {/* معاينة التقرير المهيكل قبل الاعتماد */}
        {parsedReport && (
          <div className="space-y-3 border-t border-slate-100 pt-4">
            <h3 className="text-sm font-bold text-teal-800 flex items-center gap-1.5">
              <FileText className="w-4 h-4" />
              معاينة التقرير المستخرج:
            </h3>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
              <div className="p-3 rounded-xl bg-slate-50">
                <span className="font-bold block text-slate-700 mb-1">الشكوى الرئيسية:</span>
                {parsedReport.chiefComplaint}
              </div>
              <div className="p-3 rounded-xl bg-slate-50">
                <span className="font-bold block text-slate-700 mb-1">التشخيص:</span>
                {parsedReport.diagnosis}
              </div>
              <div className="p-3 rounded-xl bg-slate-50 md:col-span-2">
                <span className="font-bold block text-slate-700 mb-1">الهستري والفحص السريري:</span>
                {parsedReport.historyOfPresentIllness} — {parsedReport.clinicalExamination}
              </div>
            </div>

            {parsedReport.medications?.length > 0 && (
              <div className="p-3 rounded-xl bg-teal-50/60 border border-teal-100 text-xs">
                <span className="font-bold flex items-center gap-1 text-teal-900 mb-1.5">
                  <Pill className="w-3.5 h-3.5" /> الأدوية المستخرجة للوصفة:
                </span>
                <ul className="space-y-1">
                  {parsedReport.medications.map((m, i) => (
                    <li key={i}>
                      • <strong>{m.name}</strong> ({m.dose}) — {m.frequency} ({m.duration})
                    </li>
                  ))}
                </ul>
              </div>
            )}

            <button
              type="button"
              onClick={() => {
                onApplyReport(parsedReport);
                onClose();
              }}
              className="w-full py-3 rounded-xl bg-teal-700 hover:bg-teal-800 text-white font-bold text-sm flex items-center justify-center gap-2"
            >
              <CheckCircle2 className="w-4 h-4" />
              اعتماد وإدراج التقرير الكامل في ملف المراجع
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
