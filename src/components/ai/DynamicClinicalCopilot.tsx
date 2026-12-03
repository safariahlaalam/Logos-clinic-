'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Bot,
  Sparkles,
  X,
  Send,
  AlertTriangle,
  ShieldCheck,
  Lightbulb,
  PlusCircle,
  Activity,
} from 'lucide-react';
import {
  ClinicalVisit,
  PatientRecord,
  SpecialtyId,
  UiLanguage,
} from '@/types/logos';
import { getSpecialtyConfig } from '@/data/specialties';

export interface DynamicClinicalCopilotProps {
  lang: UiLanguage;
  specialtyId: SpecialtyId;
  patient: PatientRecord;
  visit: ClinicalVisit;
  onAddSuggestedDiagnostic?: (
    type: 'lab' | 'radiology' | 'histopathology',
    name: string
  ) => void;
  onInsertClinicalText?: (target: 'exam' | 'diagnosis' | 'advice', text: string) => void;
}

interface ChatMessage {
  id: string;
  role: 'assistant' | 'user';
  text: string;
  timestamp: string;
}

export function DynamicClinicalCopilot({
  lang,
  specialtyId,
  patient,
  visit,
  onAddSuggestedDiagnostic,
  onInsertClinicalText,
}: DynamicClinicalCopilotProps) {
  const isAr = lang === 'ar';
  const specialty = useMemo(() => getSpecialtyConfig(specialtyId), [specialtyId]);

  const [isOpen, setIsOpen] = useState(false);
  const [isTypingReacting, setIsTypingReacting] = useState(false);
  const [livePulseBadge, setLivePulseBadge] = useState<string | null>(null);
  const [inputMessage, setInputMessage] = useState('');
  const [messages, setMessages] = useState<ChatMessage[]>([
    {
      id: 'welcome-1',
      role: 'assistant',
      text: isAr
        ? `مرحباً دكتور! أنا مساعد LOGOS السريري النشط (${specialty.nameAr}). أتابع كتابتك لحظياً لفحص الأمان الدوائي واقتراح الفحوصات والتشخيص التفريقي.`
        : `Hello Doctor! LOGOS Live Clinical Copilot (${specialty.nameEn}) is active and monitoring your notes in real time.`,
      timestamp: new Date().toLocaleTimeString([], {
        hour: '2-digit',
        minute: '2-digit',
      }),
    },
  ]);

  const typingTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // مراقبة الكتابة الحية للطبيب في جميع حقول الزيارة
  const combinedLiveText = useMemo(() => {
    const medsText = (visit.prescriptions || [])
      .map((m) => `${m.drugName} ${m.dosage}`)
      .join(' ');
    return `${visit.chiefComplaint || ''} ${visit.historyOfPresentIllness || ''} ${
      visit.examinationFindings || ''
    } ${visit.diagnosis || ''} ${medsText}`.trim();
  }, [visit]);

  // فحص التنبيهات السريرية والدوائية الحية
  const liveInsights = useMemo(() => {
    const alerts: { severity: 'danger' | 'warning' | 'info'; text: string }[] = [];
    const lowerText = combinedLiveText.toLowerCase();
    const allergies = (patient.allergies || []).map((a) => a.toLowerCase());

    // 1. فحص تعارض الأدوية مع حساسية المريض
    (visit.prescriptions || []).forEach((rx) => {
      const drugLower = rx.drugName.toLowerCase();
      allergies.forEach((allergy) => {
        if (
          allergy &&
          (drugLower.includes(allergy) ||
            (allergy.includes('penicillin') &&
              (drugLower.includes('amox') ||
                drugLower.includes('augmentin') ||
                drugLower.includes('ampicillin'))))
        ) {
          alerts.push({
            severity: 'danger',
            text: isAr
              ? `تحذير حرج: الدواء (${rx.drugName}) يتعارض مع حساسية المريض المسجلة (${allergy})!`
              : `CRITICAL: (${rx.drugName}) conflicts with documented allergy (${allergy})!`,
          });
        }
      });
    });

    // 2. فحص ارتفاع ضغط الدم الحاد من العلامات الحيوية
    const bpStr = visit.vitalSigns?.bp || '';
    const bpMatch = bpStr.match(/^(\d{2,3})\s*\/\s*(\d{2,3})$/);
    if (bpMatch) {
      const sbp = Number(bpMatch[1]);
      const dbp = Number(bpMatch[2]);
      if (sbp >= 180 || dbp >= 120) {
        alerts.push({
          severity: 'danger',
          text: isAr
            ? `تنبيه ضغط الدم (${bpStr} mmHg): ارتفاع حاد (Hypertensive Urgency/Emergency) — يُنصح بتقييم تضرر الأعضاء الهدف.`
            : `Severe Hypertension (${bpStr} mmHg): Evaluate for target-organ damage.`,
        });
      }
    }

    // 3. اقتراحات ذكية حسب الكلمات المكتوبة
    if (
      lowerText.includes('صداع') ||
      lowerText.includes('headache') ||
      lowerText.includes('mening') ||
      lowerText.includes('تصلب الرقبة')
    ) {
      alerts.push({
        severity: 'info',
        text: isAr
          ? 'تم رصد أعراض عصبية: يمكنك طلب Brain MRI / CT أو إجراء Lumbar Puncture من قسم الإجراءات الخاصة.'
          : 'Neurological symptoms detected: Consider Brain MRI/CT or Lumbar Puncture in Special Procedures.',
      });
    }

    if (
      lowerText.includes('ألم صدر') ||
      lowerText.includes('chest pain') ||
      lowerText.includes('ضيق نفس')
    ) {
      alerts.push({
        severity: 'warning',
        text: isAr
          ? 'ألم صدري: يُوصى بطلب ECG 12-Lead + Troponin I + Chest X-Ray فوراً.'
          : 'Chest pain detected: Recommend stat 12-Lead ECG + Troponin I + Chest X-Ray.',
      });
    }

    return alerts;
  }, [combinedLiveText, patient.allergies, visit.prescriptions, visit.vitalSigns, isAr]);

  // تفاعل حركي فوري أثناء كتابة الطبيب
  useEffect(() => {
    if (!combinedLiveText) return;
    setIsTypingReacting(true);

    const lastWords = combinedLiveText.split(/\s+/).slice(-3).join(' ');
    setLivePulseBadge(
      isAr ? `يحلل: "${lastWords}..."` : `Analyzing: "${lastWords}..."`
    );

    if (typingTimerRef.current) clearTimeout(typingTimerRef.current);
    typingTimerRef.current = setTimeout(() => {
      setIsTypingReacting(false);
    }, 1100);

    return () => {
      if (typingTimerRef.current) clearTimeout(typingTimerRef.current);
    };
  }, [combinedLiveText, isAr]);

  const hasCriticalAlert = liveInsights.some((a) => a.severity === 'danger');

  const handleSendMessage = (e: React.FormEvent) => {
    e.preventDefault();
    const q = inputMessage.trim();
    if (!q) return;

    const nowTime = new Date().toLocaleTimeString([], {
      hour: '2-digit',
      minute: '2-digit',
    });

    const userMsg: ChatMessage = {
      id: `u-${Date.now()}`,
      role: 'user',
      text: q,
      timestamp: nowTime,
    };

    // توليد رد سريري ذكي مرتبط بحالة المريض الحالية
    const replyLines: string[] = [];
    if (liveInsights.length > 0) {
      replyLines.push(liveInsights.map((i) => `• ${i.text}`).join('\n'));
    }
    replyLines.push(
      isAr
        ? `بناءً على ملف المريض (${patient.fullName}، ${patient.age} سنة) واختصاص ${specialty.nameAr}: يُنصح بتأكيد التشخيص التفريقي، ومطابقة الجرعات مع وظائف الكلى والحساسية (${
            patient.allergies.join(', ') || 'لا توجد حساسية مسجلة'
          }).`
        : `Based on ${patient.fullName} (${patient.age}y) in ${specialty.nameEn}: Verify differential diagnosis and check renal/allergy safety (${
            patient.allergies.join(', ') || 'NKDA'
          }).`
    );

    const aiMsg: ChatMessage = {
      id: `a-${Date.now() + 1}`,
      role: 'assistant',
      text: replyLines.join('\n\n'),
      timestamp: nowTime,
    };

    setMessages((prev) => [...prev, userMsg, aiMsg]);
    setInputMessage('');
  };

  return (
    <div
      dir={isAr ? 'rtl' : 'ltr'}
      className="no-print fixed bottom-5 end-5 z-50 flex flex-col items-end gap-3"
    >
      {/* نافذة الدردشة السريرية المنبثقة */}
      {isOpen && (
        <div className="animate-fade-slide-up flex h-[470px] w-[350px] max-w-[92vw] flex-col overflow-hidden rounded-3xl border border-clinic-border bg-clinic-card shadow-2xl">
          {/* رأس المساعد الذكي */}
          <div className="flex items-center justify-between bg-gradient-to-l from-teal-700 to-slate-900 px-4 py-3.5 text-white">
            <div className="flex items-center gap-2.5">
              <div className="flex h-9 w-9 animate-copilot-wave items-center justify-center rounded-xl bg-white/15">
                <Bot className="h-5 w-5 text-teal-200" />
              </div>
              <div>
                <div className="flex items-center gap-1.5 text-xs font-extrabold">
                  <span>LOGOS AI Copilot</span>
                  <span className="h-2 w-2 animate-ping rounded-full bg-emerald-400" />
                </div>
                <p className="text-[10px] text-teal-100/85">
                  {isAr
                    ? 'متفاعل حياً مع كتابتك السريرية'
                    : 'Live-synced with your clinical typing'}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setIsOpen(false)}
              className="rounded-lg p-1.5 text-white/80 hover:bg-white/15 hover:text-white"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          {/* شريط التنبيهات الحية المستخرجة من الكتابة */}
          <div className="max-h-36 space-y-1.5 overflow-y-auto border-b border-clinic-border bg-clinic-subtle/70 p-2.5">
            {liveInsights.length === 0 ? (
              <div className="flex items-center gap-2 rounded-xl bg-emerald-500/10 px-3 py-2 text-[11px] font-semibold text-emerald-700 dark:text-emerald-300">
                <ShieldCheck className="h-4 w-4 shrink-0" />
                <span>
                  {isAr
                    ? 'لا توجد تعارضات دوائية أو علامات خطر حرجة حالياً.'
                    : 'No drug conflicts or critical red flags detected.'}
                </span>
              </div>
            ) : (
              liveInsights.map((alert, i) => (
                <div
                  key={i}
                  className={`flex items-start gap-2 rounded-xl border px-2.5 py-2 text-[11px] font-bold ${
                    alert.severity === 'danger'
                      ? 'border-rose-500/40 bg-rose-500/15 text-rose-700 dark:text-rose-200'
                      : alert.severity === 'warning'
                      ? 'border-amber-500/40 bg-amber-500/15 text-amber-800 dark:text-amber-200'
                      : 'border-teal-500/35 bg-teal-500/10 text-teal-800 dark:text-teal-200'
                  }`}
                >
                  {alert.severity === 'danger' ? (
                    <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-rose-600" />
                  ) : (
                    <Lightbulb className="mt-0.5 h-3.5 w-3.5 shrink-0 text-teal-600" />
                  )}
                  <span>{alert.text}</span>
                </div>
              ))
            )}
          </div>

          {/* سجل المحادثة */}
          <div className="flex-1 space-y-2.5 overflow-y-auto p-3 text-xs">
            {messages.map((m) => (
              <div
                key={m.id}
                className={`flex flex-col ${
                  m.role === 'user' ? 'items-start' : 'items-end'
                }`}
              >
                <div
                  className={`max-w-[88%] whitespace-pre-line rounded-2xl px-3.5 py-2.5 leading-relaxed ${
                    m.role === 'user'
                      ? 'bg-teal-600 text-white'
                      : 'border border-clinic-border bg-clinic-subtle text-clinic-ink'
                  }`}
                >
                  {m.text}
                </div>
                <span className="mt-0.5 px-1 text-[9px] text-clinic-muted">
                  {m.timestamp}
                </span>
              </div>
            ))}
          </div>

          {/* أزرار إدراج سريعة */}
          {(onAddSuggestedDiagnostic || onInsertClinicalText) && (
            <div className="flex items-center gap-1.5 overflow-x-auto border-t border-clinic-border bg-clinic-subtle/50 px-3 py-1.5">
              {onAddSuggestedDiagnostic && (
                <button
                  type="button"
                  onClick={() =>
                    onAddSuggestedDiagnostic('lab', 'CBC + CRP + ESR + RFT')
                  }
                  className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-teal-600/15 px-2.5 py-1 text-[10px] font-bold text-teal-700 hover:bg-teal-600/25 dark:text-teal-300"
                >
                  <PlusCircle className="h-3 w-3" />
                  <span>{isAr ? '+ تحاليل أساسية' : '+ Core Labs'}</span>
                </button>
              )}
              {onInsertClinicalText && (
                <button
                  type="button"
                  onClick={() =>
                    onInsertClinicalText(
                      'advice',
                      'الالتزام بالجرعات المحددة، الإكثار من السوائل، ومراجعة العيادة فوراً عند ظهور أي أعراض طارئة.'
                    )
                  }
                  className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-sky-600/15 px-2.5 py-1 text-[10px] font-bold text-sky-700 hover:bg-sky-600/25 dark:text-sky-300"
                >
                  <PlusCircle className="h-3 w-3" />
                  <span>{isAr ? '+ إدراج نصائح' : '+ Insert Advice'}</span>
                </button>
              )}
            </div>
          )}

          {/* حقل إرسال سؤال للمساعد الذكي */}
          <form
            onSubmit={handleSendMessage}
            className="flex items-center gap-2 border-t border-clinic-border bg-clinic-card p-2.5"
          >
            <input
              type="text"
              value={inputMessage}
              onChange={(e) => setInputMessage(e.target.value)}
              placeholder={
                isAr
                  ? 'اسأل المساعد عن جرعة، تداخل، أو تشخيص...'
                  : 'Ask about dose, interaction, or DDx...'
              }
              className="logos-input flex-1 text-xs"
            />
            <button
              type="submit"
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-teal-600 text-white transition hover:bg-teal-700"
            >
              <Send className="h-4 w-4" />
            </button>
          </form>
        </div>
      )}

      {/* الزر العائم المتحرك الدائم (Always-Visible Animated Orb) */}
      <div className="flex items-center gap-2.5">
        {/* فقاعة التفاعل الحي أثناء الكتابة */}
        {!isOpen && (isTypingReacting || hasCriticalAlert || livePulseBadge) && (
          <button
            type="button"
            onClick={() => setIsOpen(true)}
            className={`animate-fade-slide-up flex items-center gap-2 rounded-2xl border px-3.5 py-2 text-xs font-bold shadow-lg backdrop-blur-md transition ${
              hasCriticalAlert
                ? 'border-rose-500 bg-rose-600 text-white'
                : isTypingReacting
                ? 'border-teal-500 bg-slate-900/95 text-teal-200'
                : 'border-clinic-border bg-clinic-card/95 text-clinic-ink'
            }`}
          >
            {hasCriticalAlert ? (
              <>
                <AlertTriangle className="h-4 w-4 animate-bounce" />
                <span>
                  {isAr ? 'تنبيه أمان دوائي! انقر للمراجعة' : 'Drug Alert! Review'}
                </span>
              </>
            ) : isTypingReacting ? (
              <>
                <Activity className="h-4 w-4 animate-pulse text-teal-400" />
                <span>{livePulseBadge}</span>
              </>
            ) : (
              <>
                <Sparkles className="h-3.5 w-3.5 text-teal-600" />
                <span>
                  {isAr
                    ? `AI Copilot جاهز (${liveInsights.length} ملاحظات)`
                    : `AI Copilot (${liveInsights.length} insights)`}
                </span>
              </>
            )}
          </button>
        )}

        <button
          type="button"
          onClick={() => setIsOpen((prev) => !prev)}
          aria-label="Toggle LOGOS AI Copilot"
          className={`group relative flex h-14 w-14 items-center justify-center rounded-full text-white transition-transform hover:scale-105 ${
            hasCriticalAlert
              ? 'animate-copilot-danger-pulse bg-rose-600 shadow-copilot-danger'
              : 'animate-copilot-breathe bg-gradient-to-tr from-teal-700 via-teal-600 to-sky-500 shadow-copilot-orb'
          }`}
        >
          {/* حلقة نبض خارجية */}
          <span
            className={`pointer-events-none absolute inset-0 rounded-full opacity-40 ${
              isTypingReacting
                ? 'animate-ping bg-teal-300'
                : 'border-2 border-white/30'
            }`}
          />
          <Bot className="h-7 w-7 transition-transform group-hover:rotate-12" />
          {liveInsights.length > 0 && (
            <span className="absolute -top-1 -start-1 flex h-5 min-w-[20px] items-center justify-center rounded-full bg-amber-400 px-1 text-[10px] font-black text-slate-950 shadow">
              {liveInsights.length}
            </span>
          )}
        </button>
      </div>
    </div>
  );
}

export default DynamicClinicalCopilot;
