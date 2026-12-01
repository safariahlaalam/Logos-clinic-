'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Bell,
  BellOff,
  BookOpen,
  Bot,
  CheckCircle2,
  ChevronLeft,
  FlaskConical,
  Loader2,
  Mic,
  MicOff,
  Minimize2,
  Send,
  ShieldAlert,
  Sparkles,
  Stethoscope,
  Trash2,
  X,
} from 'lucide-react';
import { AiChatMessage, MedicationItem } from '@/types/logos';
import { SpecialtyBlueprint } from '@/config/specialties';

interface DifferentialItem {
  condition: string;
  probability: 'مرتفع' | 'متوسط' | 'يجب استبعاده';
  keySigns: string;
  redFlags?: string;
}

interface DrugAlertItem {
  severity: 'high' | 'moderate';
  title: string;
  mechanism: string;
  alternatives: string[];
}

interface ReactiveInsightCard {
  id: string;
  fingerprint: string;
  type: 'drug-alert' | 'differential' | 'orders-advisor';
  severity: 'high' | 'moderate' | 'info';
  title: string;
  summary: string;
  differentials?: DifferentialItem[];
  drugAlerts?: DrugAlertItem[];
  recommendedLabs?: string[];
  recommendedRadiology?: string[];
  recommendedHistopathology?: string[];
  sources: string[];
}

interface MedicalAiChatbotProps {
  specialty: SpecialtyBlueprint;
  patientName?: string;
  patientAge?: string;
  allergies?: string;
  chiefComplaint?: string;
  examNotes?: string;
  currentDiagnosis?: string;
  currentMedications?: MedicationItem[];
  selectedOrdersCount?: number;
  accentHex?: string;
  onAiUsed?: () => void;
  onQuickAddOrder?: (orderName: string, category: 'lab' | 'radiology' | 'histopathology') => void;
  onSuggestAlternativeMed?: (alternativeText: string) => void;
}

const QUICK_CLINICAL_PROMPTS = [
  'فحص التداخلات الدوائية والبدائل الآمنة للوصفة الحالية',
  'التشخيص التفريقي (Differential Diagnosis) وعلامات الخطورة',
  'الفحوصات المخبرية والأشعة والهيستوباثولوجي المطلوبة',
];

export default function MedicalAiChatbot({
  specialty,
  patientName,
  patientAge,
  allergies,
  chiefComplaint,
  examNotes,
  currentDiagnosis,
  currentMedications = [],
  selectedOrdersCount = 0,
  accentHex = '#0F766E',
  onAiUsed,
  onQuickAddOrder,
  onSuggestAlternativeMed,
}: MedicalAiChatbotProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [proactiveEnabled, setProactiveEnabled] = useState(true);
  const [activeToast, setActiveToast] = useState<ReactiveInsightCard | null>(null);
  const [isAnalyzingBackground, setIsAnalyzingBackground] = useState(false);

  const [inputText, setInputText] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [isListening, setIsListening] = useState(false);
  const [messages, setMessages] = useState<AiChatMessage[]>([
    {
      id: 'welcome-msg',
      role: 'assistant',
      content: `مرحباً دكتور. أنا مساعدك السريري التفاعلي لاختصاص (${specialty.nameAr}). سأراقب تلقائياً الشكوى الرئيسية، التداخلات الدوائية وبدائلها، واستقصاءات التشخيص والهيستوباثولوجي أثناء الجلسة.`,
      sources: ['UpToDate Clinical Reference', 'Lexicomp', 'NICE Guidelines'],
      timestamp: new Date().toLocaleTimeString('ar-IQ', {
        hour: '2-digit',
        minute: '2-digit',
      }),
    },
  ]);

  const messagesEndRef = useRef<HTMLDivElement | null>(null);
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const recognitionRef = useRef<any>(null);

  // مراجع لمنع تكرار نفس الاستعلام أو إعادة إظهار تنبيه قام الطبيب بإغلاقه
  const dismissedFingerprintsRef = useRef<Set<string>>(new Set());
  const lastDrugFingerprintRef = useRef<string>('');
  const lastDiffFingerprintRef = useRef<string>('');
  const lastOrdersFingerprintRef = useRef<string>('');

  const medsSignature = useMemo(
    () =>
      currentMedications
        .map((m) => `${m.name.trim()}:${m.dosage.trim()}`)
        .filter(Boolean)
        .join('|'),
    [currentMedications]
  );

  useEffect(() => {
    if (isOpen) {
      messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [messages, isOpen]);

  useEffect(() => {
    return () => {
      if (recognitionRef.current) {
        try {
          recognitionRef.current.stop();
        } catch {
          // تجاهل خطأ الإيقاف عند إلغاء التحميل
        }
      }
    };
  }, []);

  const dismissCurrentToast = useCallback(() => {
    if (activeToast) {
      dismissedFingerprintsRef.current.add(activeToast.fingerprint);
    }
    setActiveToast(null);
  }, [activeToast]);

  // تحويل البطاقة التفاعلية المنبثقة إلى محادثة مفصلة داخل نافذة المساعد
  const expandInsightIntoChat = (insight: ReactiveInsightCard) => {
    let detailedText = `${insight.title}\n${insight.summary}\n`;

    if (insight.drugAlerts && insight.drugAlerts.length > 0) {
      detailedText +=
        '\n' +
        insight.drugAlerts
          .map(
            (a) =>
              `• ${a.title}\n  الآلية: ${a.mechanism}\n  البدائل العلاجية المقترحة:\n  - ${a.alternatives.join('\n  - ')}`
          )
          .join('\n\n');
    }

    if (insight.differentials && insight.differentials.length > 0) {
      detailedText +=
        '\n' +
        insight.differentials
          .map(
            (d) =>
              `• ${d.condition} [${d.probability}]\n  العلامات الدالة: ${d.keySigns}${
                d.redFlags ? `\n  ⚠️ علامات خطورة: ${d.redFlags}` : ''
              }`
          )
          .join('\n\n');
    }

    if (
      (insight.recommendedLabs && insight.recommendedLabs.length > 0) ||
      (insight.recommendedRadiology && insight.recommendedRadiology.length > 0) ||
      (insight.recommendedHistopathology && insight.recommendedHistopathology.length > 0)
    ) {
      if (insight.recommendedLabs?.length) {
        detailedText += `\n• التحاليل المخبرية: ${insight.recommendedLabs.join('، ')}`;
      }
      if (insight.recommendedRadiology?.length) {
        detailedText += `\n• الأشعة والتصوير: ${insight.recommendedRadiology.join('، ')}`;
      }
      if (insight.recommendedHistopathology?.length) {
        detailedText += `\n• الفحص النسيجي (Histopathology): ${insight.recommendedHistopathology.join('، ')}`;
      }
    }

    setMessages((prev) => [
      ...prev,
      {
        id: `insight-chat-${Date.now()}`,
        role: 'assistant',
        content: detailedText.trim(),
        sources: insight.sources,
        timestamp: new Date().toLocaleTimeString('ar-IQ', {
          hour: '2-digit',
          minute: '2-digit',
        }),
      },
    ]);

    dismissCurrentToast();
    setIsOpen(true);
  };

  // ============================================================================
  // 1. المراقب التفاعلي للتداخلات الدوائية والتحسس + البدائل العلاجية
  // ============================================================================
  useEffect(() => {
    if (!proactiveEnabled) return;
    if (currentMedications.length === 0) return;

    const fingerprint = `drugs::${medsSignature}::${(allergies || '').trim().toLowerCase()}`;
    if (
      fingerprint === lastDrugFingerprintRef.current ||
      dismissedFingerprintsRef.current.has(fingerprint)
    ) {
      return;
    }

    const timer = setTimeout(async () => {
      lastDrugFingerprintRef.current = fingerprint;
      setIsAnalyzingBackground(true);
      try {
        const res = await fetch('/api/ai-scribe', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            mode: 'drug-alternatives',
            specialtyId: specialty.id,
            specialtyNameAr: specialty.nameAr,
            patientContext: {
              patientName,
              age: patientAge,
              allergies,
              diagnosis: currentDiagnosis,
              medications: currentMedications.map((m) => `${m.name} ${m.dosage}`.trim()),
            },
          }),
        });
        if (!res.ok) return;
        const data = await res.json();
        if (data?.hasAlert && Array.isArray(data.alerts) && data.alerts.length > 0) {
          const primaryAlert: DrugAlertItem = data.alerts[0];
          setActiveToast({
            id: `toast-drug-${Date.now()}`,
            fingerprint,
            type: 'drug-alert',
            severity: data.severity === 'high' ? 'high' : 'moderate',
            title: primaryAlert.title,
            summary: primaryAlert.mechanism,
            drugAlerts: data.alerts,
            sources: Array.isArray(data.sources) ? data.sources : ['Lexicomp', 'BNF'],
          });
        }
      } catch {
        // فشل صامت في الخلفية لعدم إزعاج الطبيب
      } finally {
        setIsAnalyzingBackground(false);
      }
    }, 750);

    return () => clearTimeout(timer);
  }, [
    proactiveEnabled,
    medsSignature,
    allergies,
    currentMedications,
    specialty.id,
    specialty.nameAr,
    patientName,
    patientAge,
    currentDiagnosis,
  ]);

  // ============================================================================
  // 2. المراقب التفاعلي للشكوى الرئيسية -> التشخيص التفريقي (Differential)
  // ============================================================================
  useEffect(() => {
    if (!proactiveEnabled) return;
    const complaint = (chiefComplaint || '').trim();
    if (complaint.length < 5) return;

    const fingerprint = `diff::${specialty.id}::${complaint.toLowerCase()}`;
    if (
      fingerprint === lastDiffFingerprintRef.current ||
      dismissedFingerprintsRef.current.has(fingerprint)
    ) {
      return;
    }

    const timer = setTimeout(async () => {
      lastDiffFingerprintRef.current = fingerprint;
      setIsAnalyzingBackground(true);
      try {
        const res = await fetch('/api/ai-scribe', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            mode: 'differential',
            specialtyId: specialty.id,
            specialtyNameAr: specialty.nameAr,
            patientContext: {
              patientName,
              age: patientAge,
              chiefComplaint: complaint,
              examNotes,
              allergies,
            },
          }),
        });
        if (!res.ok) return;
        const data = await res.json();
        if (Array.isArray(data?.differentials) && data.differentials.length > 0) {
          // عدم استبدال تنبيه دوائي عالي الخطورة إن كان معروضاً حالياً
          setActiveToast((prev) => {
            if (prev && prev.type === 'drug-alert' && prev.severity === 'high') {
              return prev;
            }
            return {
              id: `toast-diff-${Date.now()}`,
              fingerprint,
              type: 'differential',
              severity: 'info',
              title: 'التشخيص التفريقي المقترح (Differential Diagnosis)',
              summary: data.summary || `تحليل أولي للشكوى: ${complaint}`,
              differentials: data.differentials,
              sources: Array.isArray(data.sources) ? data.sources : ['UpToDate', 'NICE'],
            };
          });
        }
      } catch {
        // تجاهل أخطاء الشبكة في الخلفية
      } finally {
        setIsAnalyzingBackground(false);
      }
    }, 1450);

    return () => clearTimeout(timer);
  }, [
    proactiveEnabled,
    chiefComplaint,
    examNotes,
    specialty.id,
    specialty.nameAr,
    patientName,
    patientAge,
    allergies,
  ]);

  // ============================================================================
  // 3. مستشار التحاليل والأشعة والهيستوباثولوجي عند كتابة التشخيص أو اختيار فحص
  // ============================================================================
  useEffect(() => {
    if (!proactiveEnabled) return;
    const diag = (currentDiagnosis || '').trim();
    if (diag.length < 4 && selectedOrdersCount === 0) return;

    const fingerprint = `orders::${specialty.id}::${diag.toLowerCase()}::${selectedOrdersCount}`;
    if (
      fingerprint === lastOrdersFingerprintRef.current ||
      dismissedFingerprintsRef.current.has(fingerprint)
    ) {
      return;
    }

    const timer = setTimeout(async () => {
      lastOrdersFingerprintRef.current = fingerprint;
      setIsAnalyzingBackground(true);
      try {
        const res = await fetch('/api/ai-scribe', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            mode: 'orders-advisor',
            specialtyId: specialty.id,
            specialtyNameAr: specialty.nameAr,
            patientContext: {
              patientName,
              age: patientAge,
              diagnosis: diag,
              chiefComplaint,
            },
          }),
        });
        if (!res.ok) return;
        const data = await res.json();
        if (
          (Array.isArray(data?.labs) && data.labs.length > 0) ||
          (Array.isArray(data?.histopathology) && data.histopathology.length > 0)
        ) {
          setActiveToast((prev) => {
            if (prev && prev.type === 'drug-alert' && prev.severity === 'high') {
              return prev;
            }
            return {
              id: `toast-orders-${Date.now()}`,
              fingerprint,
              type: 'orders-advisor',
              severity: 'info',
              title: 'مستشار الفحوصات والهيستوباثولوجي',
              summary: data.rationale || 'الاستقصاءات الموصى بها لتأكيد التشخيص:',
              recommendedLabs: data.labs || [],
              recommendedRadiology: data.radiology || [],
              recommendedHistopathology: data.histopathology || [],
              sources: Array.isArray(data.sources) ? data.sources : ['CAP Protocols', 'UpToDate'],
            };
          });
        }
      } catch {
        // تجاهل أخطاء الخلفية
      } finally {
        setIsAnalyzingBackground(false);
      }
    }, 1600);

    return () => clearTimeout(timer);
  }, [
    proactiveEnabled,
    currentDiagnosis,
    selectedOrdersCount,
    chiefComplaint,
    specialty.id,
    specialty.nameAr,
    patientName,
    patientAge,
  ]);

  const toggleVoiceInput = () => {
    if (typeof window === 'undefined') return;
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const win = window as any;
    const SpeechRecognitionAPI = win.SpeechRecognition || win.webkitSpeechRecognition;

    if (!SpeechRecognitionAPI) {
      setMessages((prev) => [
        ...prev,
        {
          id: `sys-${Date.now()}`,
          role: 'assistant',
          content:
            'المتصفح الحالي لا يدعم الإدخال الصوتي المباشر. يرجى استخدام متصفح Chrome أو Edge.',
          timestamp: new Date().toLocaleTimeString('ar-IQ', {
            hour: '2-digit',
            minute: '2-digit',
          }),
        },
      ]);
      return;
    }

    if (isListening && recognitionRef.current) {
      recognitionRef.current.stop();
      setIsListening(false);
      return;
    }

    const recognition = new SpeechRecognitionAPI();
    recognition.lang = 'ar-IQ';
    recognition.continuous = false;
    recognition.interimResults = false;

    recognition.onstart = () => setIsListening(true);
    recognition.onend = () => setIsListening(false);
    recognition.onerror = () => setIsListening(false);
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    recognition.onresult = (event: any) => {
      const transcript = event.results?.[0]?.[0]?.transcript || '';
      if (transcript.trim()) {
        setInputText((prev) => (prev ? `${prev} ${transcript}` : transcript));
      }
    };

    recognitionRef.current = recognition;
    recognition.start();
  };

  const handleSendMessage = async (customPrompt?: string) => {
    const query = (customPrompt ?? inputText).trim();
    if (!query || isLoading) return;

    const userMsg: AiChatMessage = {
      id: `user-${Date.now()}`,
      role: 'user',
      content: query,
      timestamp: new Date().toLocaleTimeString('ar-IQ', {
        hour: '2-digit',
        minute: '2-digit',
      }),
    };

    setMessages((prev) => [...prev, userMsg]);
    if (!customPrompt) setInputText('');
    setIsLoading(true);

    try {
      const res = await fetch('/api/ai-scribe', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          mode: 'clinical-chat',
          question: query,
          specialtyId: specialty.id,
          specialtyNameAr: specialty.nameAr,
          patientContext: {
            patientName,
            age: patientAge,
            allergies,
            chiefComplaint,
            examNotes,
            diagnosis: currentDiagnosis,
            medications: currentMedications.map((m) => `${m.name} (${m.dosage})`),
          },
        }),
      });

      const data = await res.json();

      const replyContent =
        data?.answer ||
        data?.reply ||
        'تعذر الحصول على استجابة سريرية حالياً. يرجى المحاولة مرة أخرى.';

      const replySources: string[] = Array.isArray(data?.sources)
        ? data.sources
        : ['UpToDate Clinical Reference', 'Lexicomp Drug Interactions'];

      setMessages((prev) => [
        ...prev,
        {
          id: `ai-${Date.now()}`,
          role: 'assistant',
          content: replyContent,
          sources: replySources,
          timestamp: new Date().toLocaleTimeString('ar-IQ', {
            hour: '2-digit',
            minute: '2-digit',
          }),
        },
      ]);

      if (onAiUsed) onAiUsed();
    } catch {
      setMessages((prev) => [
        ...prev,
        {
          id: `err-${Date.now()}`,
          role: 'assistant',
          content:
            'حدث انقطاع في الاتصال بالمساعد الطبي. تأكد من اتصال الإنترنت ثم أعد المحاولة.',
          timestamp: new Date().toLocaleTimeString('ar-IQ', {
            hour: '2-digit',
            minute: '2-digit',
          }),
        },
      ]);
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div dir="rtl" className="fixed bottom-5 left-5 z-40 flex flex-col items-start gap-2.5 print:hidden">
      {/* ===================================================================== */}
      {/* 1. بطاقة الإشعار الذكي المنبثقة القابلة للإخفاء (Reactive Co-Pilot)    */}
      {/* ===================================================================== */}
      {activeToast && !isOpen && (
        <div
          className={`animate-ai-toast w-[330px] overflow-hidden rounded-2xl border bg-white shadow-2xl sm:w-[375px] ${
            activeToast.severity === 'high'
              ? 'border-rose-300 ring-2 ring-rose-500/20'
              : activeToast.severity === 'moderate'
              ? 'border-amber-300 ring-2 ring-amber-500/15'
              : 'border-zinc-200'
          }`}
        >
          {/* رأس البطاقة المنبثقة */}
          <div
            className={`flex items-center justify-between px-3.5 py-2.5 ${
              activeToast.severity === 'high'
                ? 'bg-rose-50 text-rose-950'
                : activeToast.severity === 'moderate'
                ? 'bg-amber-50 text-amber-950'
                : 'bg-slate-50 text-zinc-900'
            }`}
          >
            <div className="flex items-center gap-2">
              {activeToast.type === 'drug-alert' ? (
                <AlertTriangle
                  className={`h-4 w-4 shrink-0 ${
                    activeToast.severity === 'high' ? 'text-rose-600' : 'text-amber-600'
                  }`}
                />
              ) : activeToast.type === 'differential' ? (
                <Stethoscope className="h-4 w-4 shrink-0" style={{ color: accentHex }} />
              ) : (
                <FlaskConical className="h-4 w-4 shrink-0" style={{ color: accentHex }} />
              )}
              <span className="text-[11px] font-extrabold">{activeToast.title}</span>
            </div>

            <button
              type="button"
              onClick={dismissCurrentToast}
              title="إخفاء هذا الإشعار"
              className="rounded-lg p-1 text-zinc-400 transition hover:bg-white/80 hover:text-zinc-700"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>

          {/* محتوى البطاقة التفاعلي */}
          <div className="space-y-2.5 p-3.5 text-xs">
            <p className="leading-relaxed text-zinc-600">{activeToast.summary}</p>

            {/* عرض البدائل الدوائية القابلة للاختيار */}
            {activeToast.type === 'drug-alert' &&
              activeToast.drugAlerts?.[0]?.alternatives && (
                <div className="space-y-1.5 rounded-xl border border-emerald-200/80 bg-emerald-50/50 p-2.5">
                  <div className="text-[10px] font-extrabold text-emerald-900">
                    البدائل العلاجية الآمنة المقترحة:
                  </div>
                  <div className="flex flex-wrap gap-1">
                    {activeToast.drugAlerts[0].alternatives.map((alt) => (
                      <button
                        key={alt}
                        type="button"
                        onClick={() => {
                          if (onSuggestAlternativeMed) {
                            onSuggestAlternativeMed(alt);
                          }
                          expandInsightIntoChat(activeToast);
                        }}
                        className="inline-flex items-center gap-1 rounded-lg border border-emerald-300 bg-white px-2 py-1 text-[10px] font-bold text-emerald-900 transition hover:bg-emerald-100"
                      >
                        <CheckCircle2 className="h-3 w-3 text-emerald-600" />
                        <span>{alt}</span>
                      </button>
                    ))}
                  </div>
                </div>
              )}

            {/* عرض التشخيص التفريقي السريع */}
            {activeToast.type === 'differential' && activeToast.differentials && (
              <div className="space-y-1.5">
                {activeToast.differentials.slice(0, 3).map((diff) => (
                  <div
                    key={diff.condition}
                    className="rounded-xl border border-zinc-200/80 bg-zinc-50/80 px-2.5 py-1.5"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11px] font-extrabold text-zinc-900">
                        {diff.condition}
                      </span>
                      <span
                        className={`shrink-0 rounded-md px-1.5 py-0.5 text-[9px] font-extrabold ${
                          diff.probability === 'يجب استبعاده'
                            ? 'bg-rose-100 text-rose-800'
                            : diff.probability === 'مرتفع'
                            ? 'bg-emerald-100 text-emerald-800'
                            : 'bg-amber-100 text-amber-800'
                        }`}
                      >
                        {diff.probability}
                      </span>
                    </div>
                    <p className="mt-0.5 text-[10px] text-zinc-500">{diff.keySigns}</p>
                  </div>
                ))}
              </div>
            )}

            {/* عرض مقترحات التحاليل والأشعة والهيستوباثولوجي */}
            {activeToast.type === 'orders-advisor' && (
              <div className="space-y-1.5">
                {activeToast.recommendedLabs && activeToast.recommendedLabs.length > 0 && (
                  <div className="flex flex-wrap gap-1">
                    {activeToast.recommendedLabs.slice(0, 4).map((lab) => (
                      <button
                        key={lab}
                        type="button"
                        onClick={() => onQuickAddOrder?.(lab, 'lab')}
                        className="rounded-md border border-zinc-200 bg-zinc-50 px-2 py-0.5 text-[10px] font-bold text-zinc-700 hover:border-zinc-400"
                      >
                        + {lab}
                      </button>
                    ))}
                  </div>
                )}
                {activeToast.recommendedHistopathology &&
                  activeToast.recommendedHistopathology.length > 0 && (
                    <div className="rounded-lg border border-purple-200 bg-purple-50/60 px-2.5 py-1.5 text-[10px] font-semibold text-purple-950">
                      <span className="font-extrabold">Histopathology: </span>
                      {activeToast.recommendedHistopathology[0]}
                    </div>
                  )}
              </div>
            )}

            {/* شريط إجراءات أسفل الإشعار */}
            <div className="flex items-center justify-between border-t border-zinc-100 pt-2">
              <button
                type="button"
                onClick={() => expandInsightIntoChat(activeToast)}
                className="inline-flex items-center gap-1 text-[11px] font-extrabold transition hover:opacity-80"
                style={{ color: accentHex }}
              >
                <span>مناقشة التفاصيل مع المساعد</span>
                <ChevronLeft className="h-3.5 w-3.5" />
              </button>

              <button
                type="button"
                onClick={dismissCurrentToast}
                className="text-[10px] font-semibold text-zinc-400 hover:text-zinc-600"
              >
                تجاهل
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ===================================================================== */}
      {/* 2. زر الفتح العائم المتحرك                                            */}
      {/* ===================================================================== */}
      {!isOpen && (
        <button
          type="button"
          onClick={() => setIsOpen(true)}
          className={`group flex items-center gap-2.5 rounded-full border border-zinc-200 bg-white px-4 py-2.5 text-xs font-extrabold text-zinc-900 shadow-lg transition hover:-translate-y-0.5 hover:shadow-xl ${
            activeToast || isAnalyzingBackground ? 'animate-ai-glow' : ''
          }`}
        >
          <span
            className="relative flex h-7 w-7 items-center justify-center rounded-full text-white"
            style={{ backgroundColor: accentHex }}
          >
            <Bot className="h-4 w-4" />
            {isAnalyzingBackground && (
              <span className="absolute -top-0.5 -right-0.5 h-2.5 w-2.5 rounded-full border-2 border-white bg-amber-400" />
            )}
          </span>

          <span>المساعد الطبي الذكي</span>

          {isAnalyzingBackground ? (
            <span className="flex items-end gap-0.5 px-1" title="جاري التحليل السريري">
              <span
                className="animate-ai-wave h-2.5 w-0.5 rounded-full"
                style={{ backgroundColor: accentHex, animationDelay: '0ms' }}
              />
              <span
                className="animate-ai-wave h-3 w-0.5 rounded-full"
                style={{ backgroundColor: accentHex, animationDelay: '180ms' }}
              />
              <span
                className="animate-ai-wave h-2 w-0.5 rounded-full"
                style={{ backgroundColor: accentHex, animationDelay: '340ms' }}
              />
            </span>
          ) : (
            <span className="rounded-full bg-zinc-100 px-2 py-0.5 text-[10px] font-bold text-zinc-600">
              Co-Pilot
            </span>
          )}
        </button>
      )}

      {/* ===================================================================== */}
      {/* 3. نافذة المحادثة الطبية الكاملة عند الفتح                            */}
      {/* ===================================================================== */}
      {isOpen && (
        <div className="flex h-[520px] w-[350px] flex-col overflow-hidden rounded-2xl border border-zinc-200 bg-white shadow-2xl sm:w-[410px]">
          {/* شريط العنوان */}
          <div className="flex items-center justify-between border-b border-zinc-200 px-4 py-3">
            <div className="flex items-center gap-2.5">
              <div
                className="flex h-8 w-8 items-center justify-center rounded-xl text-white"
                style={{ backgroundColor: accentHex }}
              >
                <Bot className="h-4 w-4" />
              </div>
              <div>
                <h3 className="text-xs font-extrabold text-zinc-900">
                  المساعد الطبي السريري (Co-Pilot)
                </h3>
                <p className="text-[10px] text-zinc-500">
                  مستند للمراجع الطبية • {specialty.nameAr}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => setProactiveEnabled((v) => !v)}
                title={
                  proactiveEnabled
                    ? 'التنبيهات التلقائية مفعّلة (انقر للإيقاف)'
                    : 'التنبيهات التلقائية متوقفة (انقر للتفعيل)'
                }
                className={`rounded-lg p-1.5 transition ${
                  proactiveEnabled
                    ? 'bg-emerald-50 text-emerald-700 hover:bg-emerald-100'
                    : 'text-zinc-400 hover:bg-zinc-100 hover:text-zinc-700'
                }`}
              >
                {proactiveEnabled ? (
                  <Bell className="h-3.5 w-3.5" />
                ) : (
                  <BellOff className="h-3.5 w-3.5" />
                )}
              </button>

              <button
                type="button"
                onClick={() =>
                  setMessages((prev) => (prev.length > 0 ? [prev[0]] : []))
                }
                title="مسح المحادثة"
                className="rounded-lg p-1.5 text-zinc-400 transition hover:bg-zinc-100 hover:text-zinc-700"
              >
                <Trash2 className="h-3.5 w-3.5" />
              </button>

              <button
                type="button"
                onClick={() => setIsOpen(false)}
                title="تصغير النافذة"
                className="rounded-lg p-1.5 text-zinc-400 transition hover:bg-zinc-100 hover:text-zinc-700"
              >
                <Minimize2 className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>

          {/* أزرار استعلام سريع حسب حالة المريض الحالية */}
          <div className="flex gap-1.5 overflow-x-auto border-b border-zinc-100 bg-zinc-50/70 px-3 py-2">
            {QUICK_CLINICAL_PROMPTS.map((prompt) => (
              <button
                key={prompt}
                type="button"
                disabled={isLoading}
                onClick={() => handleSendMessage(prompt)}
                className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-zinc-200 bg-white px-2.5 py-1 text-[10px] font-bold text-zinc-700 transition hover:border-zinc-400 disabled:opacity-50"
              >
                <Sparkles className="h-2.5 w-2.5" style={{ color: accentHex }} />
                <span>{prompt}</span>
              </button>
            ))}
          </div>

          {/* منطقة الرسائل */}
          <div className="flex-1 space-y-3 overflow-y-auto p-4">
            {messages.map((msg) => (
              <div
                key={msg.id}
                className={`flex flex-col ${
                  msg.role === 'user' ? 'items-start' : 'items-end'
                }`}
              >
                <div
                  className={`max-w-[90%] rounded-2xl px-3.5 py-2.5 text-xs leading-relaxed ${
                    msg.role === 'user'
                      ? 'bg-zinc-900 text-white'
                      : 'border border-zinc-200 bg-zinc-50 text-zinc-800'
                  }`}
                >
                  <p className="whitespace-pre-wrap">{msg.content}</p>

                  {msg.role === 'assistant' &&
                    msg.sources &&
                    msg.sources.length > 0 && (
                      <div className="mt-2.5 border-t border-zinc-200/80 pt-2">
                        <div className="mb-1 flex items-center gap-1 text-[10px] font-bold text-zinc-400">
                          <BookOpen className="h-3 w-3" />
                          <span>المصادر المرجعية:</span>
                        </div>
                        <div className="flex flex-wrap gap-1">
                          {msg.sources.map((src) => (
                            <span
                              key={src}
                              className="rounded-md border border-zinc-200 bg-white px-1.5 py-0.5 text-[9px] font-semibold text-zinc-600"
                            >
                              {src}
                            </span>
                          ))}
                        </div>
                      </div>
                    )}
                </div>

                <span className="mt-1 px-1 text-[9px] text-zinc-400">
                  {msg.timestamp}
                </span>
              </div>
            ))}

            {isLoading && (
              <div className="flex items-center justify-end gap-2 text-xs text-zinc-500">
                <Loader2
                  className="h-3.5 w-3.5 animate-spin"
                  style={{ color: accentHex }}
                />
                <span>جاري مراجعة المراجع الطبية...</span>
              </div>
            )}

            <div ref={messagesEndRef} />
          </div>

          {/* تنبيه سريري مهني */}
          <div className="flex items-center gap-1.5 border-t border-zinc-100 bg-zinc-50/70 px-3 py-1.5 text-[10px] text-zinc-500">
            <ShieldAlert className="h-3 w-3 shrink-0 text-amber-600" />
            <span>أداة مساندة للقرار الطبي — القرار النهائي يعود للطبيب المعالج</span>
          </div>

          {/* حقل الإدخال النصي والصوتي */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              handleSendMessage();
            }}
            className="flex items-center gap-1.5 border-t border-zinc-200 bg-white p-2.5"
          >
            <button
              type="button"
              onClick={toggleVoiceInput}
              title={isListening ? 'إيقاف التسجيل الصوتي' : 'تحدث لطرح سؤالك'}
              className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border transition ${
                isListening
                  ? 'border-rose-500 bg-rose-50 text-rose-600'
                  : 'border-zinc-200 bg-zinc-50 text-zinc-600 hover:bg-zinc-100'
              }`}
            >
              {isListening ? (
                <MicOff className="h-4 w-4" />
              ) : (
                <Mic className="h-4 w-4" />
              )}
            </button>

            <input
              type="text"
              value={inputText}
              onChange={(e) => setInputText(e.target.value)}
              placeholder={
                isListening
                  ? 'جاري الاستماع لصوتك...'
                  : 'اسأل عن تداخل دوائي، بديل علاجي، أو جرعة...'
              }
              className="flex-1 rounded-xl border border-zinc-200 px-3 py-2 text-xs text-zinc-900"
            />

            <button
              type="submit"
              disabled={!inputText.trim() || isLoading}
              style={{ backgroundColor: accentHex }}
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-white transition hover:opacity-90 disabled:opacity-40"
              aria-label="إرسال"
            >
              <Send className="h-4 w-4 rotate-180" />
            </button>
          </form>
        </div>
      )}
    </div>
  );
}
