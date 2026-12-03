'use client';

import React, { useState } from 'react';
import { Mic, Square, Sparkles, X, CheckSquare } from 'lucide-react';
import { SpecialtyId } from '@/types/logos';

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

interface VoiceFullReportModalProps {
  isOpen: boolean;
  onClose: () => void;
  specialtyId: SpecialtyId;
  patientName: string;
  onApplyStructuredData: (
    data: Record<string, unknown>,
    selectedSections: AiScribeTargetSections
  ) => void;
}

export function VoiceFullReportModal({
  isOpen,
  onClose,
  specialtyId,
  patientName,
  onApplyStructuredData,
}: VoiceFullReportModalProps) {
  const [sections, setSections] =
    useState<AiScribeTargetSections>(DEFAULT_SECTIONS);
  const [transcript, setTranscript] = useState('');
  const [recording, setRecording] = useState(false);
  const [loading, setLoading] = useState(false);

  if (!isOpen) return null;

  const toggleSection = (key: keyof AiScribeTargetSections) => {
    setSections((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const selectOnlyReferral = () => {
    setSections({
      history: false,
      examination: false,
      specialClinicalExams: false,
      specialProcedures: false,
      diagnostics: false,
      medications: false,
      diagnosis: false,
      referralLetter: true,
    });
  };

  const selectAllSections = () => setSections(DEFAULT_SECTIONS);

  const handleStartVoiceRecognition = () => {
    const SpeechRec =
      (window as unknown as Record<string, unknown>).SpeechRecognition ||
      (window as unknown as Record<string, unknown>).webkitSpeechRecognition;

    if (!SpeechRec) {
      alert('المتصفح لا يدعم الإملاء الصوتي المباشر، يمكنك الكتابة في المربع أدناه.');
      return;
    }

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const recognition = new (SpeechRec as any)();
    recognition.lang = 'ar-IQ';
    recognition.continuous = true;
    recognition.interimResults = true;

    recognition.onstart = () => setRecording(true);
    recognition.onend = () => setRecording(false);
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    recognition.onresult = (event: any) => {
      let text = '';
      for (let i = 0; i < event.results.length; i++) {
        text += event.results[i][0].transcript + ' ';
      }
      setTranscript(text.trim());
    };
    recognition.start();
  };

  const handleGenerate = async () => {
    if (!transcript.trim()) return;
    setLoading(true);
    try {
      const res = await fetch('/api/ai-scribe', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          transcript,
          specialtyId,
          patient: { fullName: patientName },
          requestedSections: sections,
        }),
      });
      const json = await res.json();
      if (json?.ok && json?.report) {
        onApplyStructuredData(json.report, sections);
        onClose();
      }
    } finally {
      setLoading(false);
    }
  };

  const SECTION_ITEMS: Array<{ key: keyof AiScribeTargetSections; label: string }> = [
    { key: 'history', label: 'التاريخ المرضي (History)' },
    { key: 'examination', label: 'الفحص السريري العام (Examination)' },
    { key: 'specialClinicalExams', label: 'الفحوصات السريرية الخاصة' },
    { key: 'specialProcedures', label: 'البروسيجرات الخاصة' },
    { key: 'diagnosis', label: 'التشخيص (Diagnosis)' },
    { key: 'diagnostics', label: 'التحاليل والأشعة (Labs & Imaging)' },
    { key: 'medications', label: 'الأدوية والوصفة (Medications)' },
    { key: 'referralLetter', label: 'رسالة التحويل الطبية (Referral)' },
  ];

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/65 p-4 backdrop-blur-sm">
      <div className="w-full max-w-2xl rounded-3xl border border-clinic-border bg-clinic-card p-6 shadow-2xl">
        <div className="flex items-center justify-between border-b border-clinic-border pb-3">
          <div className="flex items-center gap-2">
            <Sparkles className="h-5 w-5 text-teal-600" />
            <h3 className="text-base font-extrabold text-clinic-ink">
              الإدخال الصوتي والذكي المتكامل (AI Scribe)
            </h3>
          </div>
          <button type="button" onClick={onClose} className="p-1 text-clinic-secondary">
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* تحديد الأقسام المطلوب تعبئتها */}
        <div className="mt-4 space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className="font-bold text-clinic-ink">
              الأقسام المراد توليدها (الافتراضي: الكل متكامل):
            </span>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={selectAllSections}
                className="rounded-lg bg-teal-600/15 px-2.5 py-1 text-[11px] font-bold text-teal-700 dark:text-teal-300"
              >
                تحديد الكل (متكامل)
              </button>
              <button
                type="button"
                onClick={selectOnlyReferral}
                className="rounded-lg bg-amber-500/15 px-2.5 py-1 text-[11px] font-bold text-amber-700 dark:text-amber-300"
              >
                رسالة التحويل فقط
              </button>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            {SECTION_ITEMS.map((item) => {
              const checked = sections[item.key];
              return (
                <button
                  key={item.key}
                  type="button"
                  onClick={() => toggleSection(item.key)}
                  className={`flex items-center gap-1.5 rounded-xl border px-2.5 py-2 text-start text-[11px] font-bold transition ${
                    checked
                      ? 'border-teal-600 bg-teal-600/10 text-clinic-ink'
                      : 'border-clinic-border bg-clinic-subtle/50 text-clinic-muted line-through'
                  }`}
                >
                  <CheckSquare className="h-3.5 w-3.5 shrink-0 text-teal-600" />
                  <span className="truncate">{item.label}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* التسجيل الصوتي أو النص */}
        <div className="mt-4 space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-clinic-secondary">
              تحدث أو اكتب ملاحظات الحالة (بالعربية أو الإنكليزية):
            </span>
            <button
              type="button"
              onClick={handleStartVoiceRecognition}
              className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-1.5 text-xs font-extrabold text-white ${
                recording ? 'bg-rose-600 animate-pulse' : 'bg-teal-600 hover:bg-teal-700'
              }`}
            >
              {recording ? <Square className="h-3.5 w-3.5" /> : <Mic className="h-3.5 w-3.5" />}
              <span>{recording ? 'جاري الاستماع...' : 'بدء الإدخال الصوتي'}</span>
            </button>
          </div>

          <textarea
            rows={5}
            value={transcript}
            onChange={(e) => setTranscript(e.target.value)}
            placeholder="مثال: مريض عمره 45 سنة يشكو من ألم في الربع العلوي الأيمن للبطن، الفحص أظهر علامة مورفي إيجابية، نحتاج سونار بطن وتحليل وظائف كبد، وإعداد رسالة تحويل إلى استشاري الجراحة العامة..."
            className="logos-input w-full text-xs leading-relaxed"
          />
        </div>

        <div className="mt-4 flex justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl border border-clinic-border px-4 py-2 text-xs font-bold text-clinic-secondary"
          >
            إلغاء
          </button>
          <button
            type="button"
            disabled={loading || !transcript.trim()}
            onClick={handleGenerate}
            className="logos-btn-primary rounded-xl px-5 py-2.5 text-xs font-extrabold disabled:opacity-50"
          >
            {loading ? 'جاري التحليل والتوزيع...' : 'توزيع البيانات على الأقسام المحددة'}
          </button>
        </div>
      </div>
    </div>
  );
}
