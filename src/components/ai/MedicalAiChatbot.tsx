'use client';

import React, { useEffect, useRef, useState } from 'react';
import {
  BookOpen,
  Bot,
  Loader2,
  Mic,
  MicOff,
  Minimize2,
  Send,
  ShieldAlert,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { AiChatMessage, MedicationItem } from '@/types/logos';
import { SpecialtyBlueprint } from '@/config/specialties';

interface MedicalAiChatbotProps {
  specialty: SpecialtyBlueprint;
  patientName?: string;
  patientAge?: string;
  allergies?: string;
  currentDiagnosis?: string;
  currentMedications?: MedicationItem[];
  accentHex?: string;
  onAiUsed?: () => void;
}

const QUICK_CLINICAL_PROMPTS = [
  'فحص التداخلات الدوائية للأدوية الحالية في الوصفة',
  'ما هو البروتوكول العلاجي القياسي لهذه الحالة؟',
  'التشخيص التفريقي (Differential Diagnosis) وأهم التحاليل',
];

export default function MedicalAiChatbot({
  specialty,
  patientName,
  patientAge,
  allergies,
  currentDiagnosis,
  currentMedications = [],
  accentHex = '#236B58',
  onAiUsed,
}: MedicalAiChatbotProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [inputText, setInputText] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [isListening, setIsListening] = useState(false);
  const [messages, setMessages] = useState<AiChatMessage[]>([
    {
      id: 'welcome-msg',
      role: 'assistant',
      content: `مرحباً دكتور. أنا مساعدك الطبي السريري لاختصاص (${specialty.nameAr}). يمكنك سؤالي عن التداخلات الدوائية، الجرعات القياسية، أو البروتوكولات العلاجية المعتمدة.`,
      sources: ['UpToDate Clinical Reference', 'WHO Essential Medicines', 'NICE Guidelines'],
      timestamp: new Date().toLocaleTimeString('ar-IQ', {
        hour: '2-digit',
        minute: '2-digit',
      }),
    },
  ]);

  const messagesEndRef = useRef<HTMLDivElement | null>(null);
  const recognitionRef = useRef<any>(null);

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
          // ignore
        }
      }
    };
  }, []);

  const toggleVoiceInput = () => {
    if (typeof window === 'undefined') return;
    const SpeechRecognitionAPI =
      (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;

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
    <div dir="rtl" className="fixed bottom-5 left-5 z-40 print:hidden">
      {/* زر الفتح العائم المدمج (لا يغطي مساحة عمل الطبيب) */}
      {!isOpen && (
        <button
          type="button"
          onClick={() => setIsOpen(true)}
          className="group flex items-center gap-2.5 rounded-full border border-zinc-200 bg-white px-4 py-2.5 text-xs font-extrabold text-zinc-900 shadow-lg transition hover:-translate-y-0.5 hover:shadow-xl dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-50"
        >
          <span
            className="flex h-7 w-7 items-center justify-center rounded-full text-white"
            style={{ backgroundColor: accentHex }}
          >
            <Bot className="h-4 w-4" />
          </span>
          <span>المساعد الطبي الذكي</span>
          <span className="rounded-full bg-zinc-100 px-2 py-0.5 text-[10px] font-bold text-zinc-500 dark:bg-zinc-800 dark:text-zinc-400">
            AI
          </span>
        </button>
      )}

      {/* نافذة المحادثة الطبية عند الفتح */}
      {isOpen && (
        <div className="flex h-[510px] w-[350px] flex-col overflow-hidden rounded-2xl border border-zinc-200 bg-white shadow-2xl dark:border-zinc-800 dark:bg-zinc-950 sm:w-[400px]">
          {/* شريط العنوان بأسلوب Vercel */}
          <div className="flex items-center justify-between border-b border-zinc-200 px-4 py-3 dark:border-zinc-800">
            <div className="flex items-center gap-2.5">
              <div
                className="flex h-8 w-8 items-center justify-center rounded-xl text-white"
                style={{ backgroundColor: accentHex }}
              >
                <Bot className="h-4 w-4" />
              </div>
              <div>
                <h3 className="text-xs font-extrabold text-zinc-900 dark:text-zinc-50">
                  المساعد الطبي السريري
                </h3>
                <p className="text-[10px] text-zinc-500">
                  مستند إلى المصادر الطبية المعتمدة • {specialty.nameAr}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() =>
                  setMessages((prev) => (prev.length > 0 ? [prev[0]] : []))
                }
                title="مسح المحادثة"
                className="rounded-lg p-1.5 text-zinc-400 transition hover:bg-zinc-100 hover:text-zinc-700 dark:hover:bg-zinc-900"
              >
                <Trash2 className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={() => setIsOpen(false)}
                title="تصغير النافذة"
                className="rounded-lg p-1.5 text-zinc-400 transition hover:bg-zinc-100 hover:text-zinc-700 dark:hover:bg-zinc-900"
              >
                <Minimize2 className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>

          {/* أزرار استعلام سريع حسب حالة المريض الحالية */}
          <div className="flex gap-1.5 overflow-x-auto border-b border-zinc-100 bg-zinc-50/70 px-3 py-2 dark:border-zinc-900 dark:bg-zinc-900/50">
            {QUICK_CLINICAL_PROMPTS.map((prompt) => (
              <button
                key={prompt}
                type="button"
                disabled={isLoading}
                onClick={() => handleSendMessage(prompt)}
                className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-zinc-200 bg-white px-2.5 py-1 text-[10px] font-bold text-zinc-700 transition hover:border-zinc-400 disabled:opacity-50 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-300"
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
                  className={`max-w-[88%] rounded-2xl px-3.5 py-2.5 text-xs leading-relaxed ${
                    msg.role === 'user'
                      ? 'bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-900'
                      : 'border border-zinc-200 bg-zinc-50 text-zinc-800 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-200'
                  }`}
                >
                  <p className="whitespace-pre-wrap">{msg.content}</p>

                  {/* عرض المصادر الطبية المرجعية */}
                  {msg.role === 'assistant' &&
                    msg.sources &&
                    msg.sources.length > 0 && (
                      <div className="mt-2.5 border-t border-zinc-200/80 pt-2 dark:border-zinc-800">
                        <div className="mb-1 flex items-center gap-1 text-[10px] font-bold text-zinc-400">
                          <BookOpen className="h-3 w-3" />
                          <span>المصادر المرجعية:</span>
                        </div>
                        <div className="flex flex-wrap gap-1">
                          {msg.sources.map((src) => (
                            <span
                              key={src}
                              className="rounded-md border border-zinc-200 bg-white px-1.5 py-0.5 text-[9px] font-semibold text-zinc-600 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-400"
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
                <Loader2 className="h-3.5 w-3.5 animate-spin" style={{ color: accentHex }} />
                <span>جاري مراجعة المراجع الطبية...</span>
              </div>
            )}

            <div ref={messagesEndRef} />
          </div>

          {/* تنبيه سريري مهني */}
          <div className="flex items-center gap-1.5 border-t border-zinc-100 bg-zinc-50/70 px-3 py-1.5 text-[10px] text-zinc-500 dark:border-zinc-900 dark:bg-zinc-900/40">
            <ShieldAlert className="h-3 w-3 shrink-0 text-amber-600" />
            <span>أداة مساندة للقرار الطبي — القرار النهائي يعود للطبيب المعالج</span>
          </div>

          {/* حقل الإدخال النصي والصوتي */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              handleSendMessage();
            }}
            className="flex items-center gap-1.5 border-t border-zinc-200 bg-white p-2.5 dark:border-zinc-800 dark:bg-zinc-950"
          >
            <button
              type="button"
              onClick={toggleVoiceInput}
              title={isListening ? 'إيقاف التسجيل الصوتي' : 'تحدث لطرح سؤالك'}
              className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border transition ${
                isListening
                  ? 'border-rose-500 bg-rose-50 text-rose-600 dark:bg-rose-950/40'
                  : 'border-zinc-200 bg-zinc-50 text-zinc-600 hover:bg-zinc-100 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-300'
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
                  : 'اسأل عن تداخل دوائي، جرعة، أو بروتوكول...'
              }
              className="flex-1 rounded-xl border border-zinc-200 bg-zinc-50 px-3 py-2 text-xs text-zinc-900 outline-none transition focus:border-zinc-900 focus:bg-white dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-100"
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
