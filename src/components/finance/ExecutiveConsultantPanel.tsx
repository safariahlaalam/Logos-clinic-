'use client';

// The Executive Consultant: questions about profit, forecast, break-even,
// queue, recall and stock, answered in eight parts from the clinic's own
// engines. Read-only: it changes nothing.

import React, { useState } from 'react';
import { AlertTriangle, Briefcase, Send } from 'lucide-react';
import type { ExecutiveReport } from '@/lib/ai/orchestrator';
import type { ToolSource } from '@/lib/ai/tools';

interface Result {
  answer: string;
  report: ExecutiveReport | null;
  confidence: 'high' | 'medium' | 'low';
  sources: ToolSource[];
  unverifiedFigures: number[];
}

const SUGGESTED: Array<[string, string]> = [
  ['لماذا انخفض صافي الربح هذا الشهر؟', 'Why did net profit drop this month?'],
  ['متى نصل إلى نقطة التعادل هذا الشهر؟', 'When do we reach break-even this month?'],
  ['أين نخسر إيرادات؟', 'Where are we losing revenue?'],
  ['كيف نقلل عدم الحضور؟', 'How can we reduce no-shows?'],
];

const CONFIDENCE: Record<Result['confidence'], [string, string, string]> = {
  high: ['ثقة عالية', 'High confidence', 'var(--alert-success)'],
  medium: ['ثقة متوسطة', 'Medium confidence', 'var(--alert-warning)'],
  low: ['ثقة منخفضة', 'Low confidence', 'var(--alert-critical)'],
};

export function ExecutiveConsultantPanel({ isAr }: { isAr: boolean }) {
  const [question, setQuestion] = useState('');
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<Result | null>(null);
  const [error, setError] = useState<string | null>(null);
  const T = (ar: string, en: string) => (isAr ? ar : en);

  const ask = async (q: string) => {
    const text = q.trim();
    if (!text) return;
    setQuestion(text);
    setBusy(true);
    setError(null);
    setResult(null);
    try {
      const res = await fetch('/api/ai-agent', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ agent: 'executive_consultant', question: text, language: isAr ? 'ar' : 'en' }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok || !data?.ok) {
        setError((isAr ? data?.error : data?.errorEn || data?.error) || T('تعذر الحصول على إجابة.', 'Could not get an answer.'));
        return;
      }
      setResult({ answer: data.answer, report: data.report ?? null, confidence: data.confidence, sources: data.sources ?? [], unverifiedFigures: data.unverifiedFigures ?? [] });
    } catch {
      setError(T('تعذر الاتصال بالخادم.', 'Could not reach the server.'));
    } finally {
      setBusy(false);
    }
  };

  const part = (label: string, body: React.ReactNode) => (
    <div className="rounded-lg bg-[var(--clinic-subtle)] p-2.5">
      <div className="text-[10px] font-black uppercase tracking-wide text-[var(--clinic-secondary)]">{label}</div>
      <div className="mt-0.5 text-sm text-[var(--clinic-ink)]">{body}</div>
    </div>
  );

  const r = result?.report;
  return (
    <div className="logos-card space-y-3 p-4" data-testid="executive-consultant">
      <div>
        <h2 className="flex items-center gap-2 text-base font-black text-[var(--clinic-ink)]">
          <Briefcase className="h-5 w-5 text-[var(--clinic-accent)]" />
          {T('المستشار التنفيذي', 'Executive Consultant')}
        </h2>
        <p className="mt-1 text-xs text-[var(--clinic-secondary)]">
          {T(
            'يجيب من محركات العيادة نفسها (الربح، التوقعات، التعادل، الطابور، الاستدعاء، المخزون) ولا يغيّر شيئاً. كل رقم في الإجابة يُطابَق مع بيانات العيادة.',
            'Answers from the clinic’s own engines (profit, forecast, break-even, queue, recall, stock) and changes nothing. Every figure in an answer is matched against the clinic data.'
          )}
        </p>
      </div>
      <div className="flex gap-2">
        <input
          value={question}
          onChange={(e) => setQuestion(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !busy) void ask(question);
          }}
          maxLength={1000}
          placeholder={T('اسأل عن الربح، المصاريف، الحضور…', 'Ask about profit, costs, attendance…')}
          className="logos-input flex-1 text-sm"
          aria-label={T('سؤال للمستشار التنفيذي', 'Question for the Executive Consultant')}
        />
        <button type="button" onClick={() => void ask(question)} disabled={busy || !question.trim()} className="logos-btn-primary inline-flex items-center gap-1.5 rounded-lg px-3 py-2 text-xs font-bold disabled:opacity-50">
          <Send className="h-3.5 w-3.5" />
          {busy ? T('جارٍ التحليل…', 'Analysing…') : T('اسأل', 'Ask')}
        </button>
      </div>
      <div className="flex flex-wrap gap-1.5">
        {SUGGESTED.map(([ar, en]) => (
          <button key={en} type="button" disabled={busy} onClick={() => void ask(isAr ? ar : en)} className="rounded-full border border-[var(--clinic-border)] px-2.5 py-1 text-[11px] font-bold text-[var(--clinic-secondary)] hover:bg-[var(--clinic-subtle)] disabled:opacity-50">
            {isAr ? ar : en}
          </button>
        ))}
      </div>

      {error && <p className="rounded-lg bg-[var(--alert-danger-soft)] px-3 py-2 text-xs font-bold text-[var(--alert-critical)]">{error}</p>}

      {result && (
        <div className="space-y-2">
          {result.unverifiedFigures.length > 0 && (
            <p role="alert" className="flex items-start gap-1.5 rounded-lg bg-[var(--alert-warning-soft)] px-3 py-2 text-xs font-bold text-[var(--alert-warning)]">
              <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
              {T(
                `أرقام لم نجدها في بيانات العيادة: ${result.unverifiedFigures.join('، ')}. تحقّق منها قبل الاعتماد عليها.`,
                `Figures not found in the clinic data: ${result.unverifiedFigures.join(', ')}. Check them before relying on them.`
              )}
            </p>
          )}
          {r ? (
            <div className="grid gap-2 md:grid-cols-2">
              {part(T('1. المشكلة', '1. Problem'), r.problem)}
              {part(
                T('2. البيانات الداعمة', '2. Supporting data'),
                r.supportingData.length ? (
                  <ul className="list-disc space-y-0.5 ps-4">
                    {r.supportingData.map((d, i) => (
                      <li key={i}>{d}</li>
                    ))}
                  </ul>
                ) : (
                  T('لا شيء', 'None')
                )
              )}
              {part(T('3. التفسير', '3. Explanation'), r.explanation)}
              {part(T('4. الإجراء المقترح', '4. Recommended action'), r.recommendedAction)}
              {part(T('5. الأثر المتوقع', '5. Expected impact'), r.expectedImpact || T('غير محدد', 'Not stated'))}
              {part(
                T('6. مستوى الثقة', '6. Confidence'),
                <span className="font-bold" style={{ color: CONFIDENCE[result.confidence][2] }}>
                  {CONFIDENCE[result.confidence][isAr ? 0 : 1]}
                </span>
              )}
              {part(
                T('7. المصادر', '7. Sources'),
                result.sources.length ? result.sources.map((s) => (isAr ? s.ar : s.en)).join(' · ') : T('لا مصدر من بيانات العيادة', 'No source from clinic data')
              )}
              {part(T('8. الافتراضات والحدود', '8. Assumptions and limits'), r.assumptions || T('غير محدد', 'Not stated'))}
            </div>
          ) : (
            <p className="whitespace-pre-wrap rounded-lg bg-[var(--clinic-subtle)] p-3 text-sm text-[var(--clinic-ink)]">{result.answer}</p>
          )}
        </div>
      )}
    </div>
  );
}
