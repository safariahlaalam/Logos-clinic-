'use client';

// The clinic assistant, the changes it proposed (confirm, dismiss, undo),
// the clinic memory it may use, and a log of every AI step. Doctor and
// clinic admin only; the server enforces the same.

import React, { useState } from 'react';
import { Bot, Brain, Check, History, Plus, Send, Trash2, Undo2, X } from 'lucide-react';
import { describeProposal, type AiAction, type AiAuditEntry } from '@/lib/ai/actions';
import { MEMORY_KIND_LABEL, MEMORY_KINDS, type ClinicMemoryEntry, type MemoryKind } from '@/lib/ai/clinic-memory';
import type { ToolSource } from '@/lib/ai/tools';

type MutationResult = { ok: boolean; error?: string };

interface Props {
  isAr: boolean;
  memory: ClinicMemoryEntry[];
  actions: AiAction[];
  audit: AiAuditEntry[];
  onAddMemory: (payload: { id: string; kind: MemoryKind; text: string }) => Promise<MutationResult>;
  onRemoveMemory: (id: string) => Promise<MutationResult>;
  onDecide: (id: string, decision: 'confirm' | 'undo' | 'dismiss') => Promise<MutationResult>;
}

interface AnswerView {
  answer: string;
  confidence: 'high' | 'medium' | 'low';
  sources: ToolSource[];
  toolsUsed: { tool: string; ok: boolean }[];
}

const CONFIDENCE_LABEL: Record<AnswerView['confidence'], [string, string, string]> = {
  high: ['ثقة عالية', 'High confidence', 'var(--alert-success)'],
  medium: ['ثقة متوسطة', 'Medium confidence', 'var(--alert-warning)'],
  low: ['ثقة منخفضة', 'Low confidence', 'var(--alert-critical)'],
};

const STATUS_LABEL: Record<AiAction['status'], [string, string]> = {
  proposed: ['بانتظار تأكيدك', 'Waiting for you'],
  applied: ['مُطبَّق', 'Applied'],
  undone: ['تم التراجع', 'Undone'],
  dismissed: ['مرفوض', 'Dismissed'],
};

export function ClinicAiPanel({ isAr, memory, actions, audit, onAddMemory, onRemoveMemory, onDecide }: Props) {
  const [question, setQuestion] = useState('');
  const [asking, setAsking] = useState(false);
  const [answer, setAnswer] = useState<AnswerView | null>(null);
  const [askError, setAskError] = useState<string | null>(null);
  const [memKind, setMemKind] = useState<MemoryKind>('preference');
  const [memText, setMemText] = useState('');
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [showLog, setShowLog] = useState(false);

  const now = new Date().toISOString();
  const recent = [...actions].reverse().slice(0, 15);

  const ask = async () => {
    const q = question.trim();
    if (!q) return;
    setAsking(true);
    setAskError(null);
    setAnswer(null);
    try {
      const res = await fetch('/api/ai-agent', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ agent: 'clinic_assistant', question: q, language: isAr ? 'ar' : 'en' }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok || !data?.ok) {
        setAskError((isAr ? data?.error : data?.errorEn || data?.error) || (isAr ? 'تعذر الحصول على إجابة.' : 'Could not get an answer.'));
        return;
      }
      setAnswer({ answer: data.answer, confidence: data.confidence, sources: data.sources ?? [], toolsUsed: data.toolsUsed ?? [] });
    } catch {
      setAskError(isAr ? 'تعذر الاتصال بالخادم.' : 'Could not reach the server.');
    } finally {
      setAsking(false);
    }
  };

  const run = async (key: string, fn: () => Promise<MutationResult>) => {
    setBusy(key);
    setError(null);
    const r = await fn();
    setBusy(null);
    if (!r.ok) setError(r.error || (isAr ? 'تعذر الحفظ.' : 'Could not save.'));
    return r.ok;
  };

  const addMem = async () => {
    const ok = await run('mem-add', () => onAddMemory({ id: `mem-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`, kind: memKind, text: memText }));
    if (ok) setMemText('');
  };

  return (
    <div className="logos-card space-y-5 p-5" data-testid="clinic-ai-panel">
      <div>
        <h2 className="flex items-center gap-2 text-base font-black text-[var(--clinic-ink)]">
          <Bot className="h-5 w-5 text-[var(--clinic-accent)]" />
          {isAr ? 'مساعد العيادة وذاكرتها' : 'Clinic assistant and memory'}
        </h2>
        <p className="mt-1 text-xs text-[var(--clinic-secondary)]">
          {isAr
            ? 'يقرأ المساعد بيانات العيادة (المواعيد، الأسعار، المخزون، ذاكرة العيادة) دون أسماء المرضى أو أرقامهم. لا يغيّر شيئاً بنفسه: كل تغيير يقترحه ينتظر تأكيدك، ويمكن التراجع عنه.'
            : 'The assistant reads clinic data (appointments, prices, stock, clinic memory) without patient names or numbers. It changes nothing itself: every change it proposes waits for your confirmation and can be undone.'}
        </p>
      </div>

      {/* Ask */}
      <div className="space-y-2">
        <div className="flex gap-2">
          <input
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !asking) void ask();
            }}
            maxLength={1000}
            placeholder={isAr ? 'مثال: كم مريضاً اليوم؟ ما الأصناف التي قاربت على النفاد؟' : 'e.g. How many patients today? Which items are running out?'}
            className="logos-input flex-1 text-sm"
            aria-label={isAr ? 'سؤال لمساعد العيادة' : 'Question for the clinic assistant'}
          />
          <button type="button" onClick={() => void ask()} disabled={asking || !question.trim()} className="logos-btn-primary inline-flex items-center gap-1.5 rounded-lg px-3 py-2 text-xs font-bold disabled:opacity-50">
            <Send className="h-3.5 w-3.5" />
            {asking ? (isAr ? 'جارٍ…' : 'Asking…') : isAr ? 'اسأل' : 'Ask'}
          </button>
        </div>
        {askError && <p className="rounded-lg bg-[var(--alert-danger-soft)] px-3 py-2 text-xs font-bold text-[var(--alert-critical)]">{askError}</p>}
        {answer && (
          <div className="space-y-2 rounded-xl border border-[var(--clinic-border)] bg-[var(--clinic-subtle)] p-3">
            <p className="whitespace-pre-wrap text-sm text-[var(--clinic-ink)]">{answer.answer}</p>
            <div className="flex flex-wrap items-center gap-1.5 text-[10px]">
              <span className="rounded-full border px-2 py-px font-bold" style={{ borderColor: CONFIDENCE_LABEL[answer.confidence][2], color: CONFIDENCE_LABEL[answer.confidence][2] }}>
                {CONFIDENCE_LABEL[answer.confidence][isAr ? 0 : 1]}
              </span>
              {answer.sources.map((s) => (
                <span key={s.id} className="rounded-full bg-[var(--clinic-card)] px-2 py-px font-bold text-[var(--clinic-secondary)]">
                  {isAr ? s.ar : s.en}
                </span>
              ))}
              {answer.sources.length === 0 && <span className="text-[var(--clinic-muted)]">{isAr ? 'بلا مصدر من بيانات العيادة' : 'No source from clinic data'}</span>}
            </div>
          </div>
        )}
      </div>

      {error && <p className="rounded-lg bg-[var(--alert-danger-soft)] px-3 py-2 text-xs font-bold text-[var(--alert-critical)]">{error}</p>}

      {/* Proposals */}
      {recent.length > 0 && (
        <div className="space-y-2">
          <h3 className="text-sm font-black text-[var(--clinic-ink)]">{isAr ? 'تغييرات اقترحها المساعد' : 'Changes the assistant proposed'}</h3>
          <ul className="space-y-1.5">
            {recent.map((a) => {
              const [ar, en] = describeProposal(a.payload);
              const expired = a.status === 'proposed' && now > a.expiresAt;
              return (
                <li key={a.id} className="flex flex-wrap items-center gap-2 rounded-lg border border-[var(--clinic-border)] px-3 py-2 text-xs" data-ai-action={a.status}>
                  <span className="min-w-0 flex-1">
                    <span className="font-bold text-[var(--clinic-ink)]">{isAr ? ar : en}</span>
                    {a.reason && <span className="block text-[10px] text-[var(--clinic-secondary)]">{a.reason}</span>}
                    {a.payload.kind === 'patient_message' && <span className="block whitespace-pre-wrap text-[11px] text-[var(--clinic-ink)]">{a.payload.text}</span>}
                    {a.result && <span className="block text-[10px] text-[var(--clinic-secondary)]">{isAr ? 'النتيجة' : 'Result'}: {a.result}</span>}
                  </span>
                  <span className="rounded-full bg-[var(--clinic-subtle)] px-2 py-px text-[10px] font-bold text-[var(--clinic-secondary)]">
                    {expired ? (isAr ? 'انتهت صلاحيته' : 'Expired') : STATUS_LABEL[a.status][isAr ? 0 : 1]}
                  </span>
                  {a.status === 'proposed' && !expired && a.payload.kind === 'patient_message' && (
                    <span className="text-[10px] text-[var(--clinic-secondary)]">{isAr ? 'تُرسل من حيث كُتبت (قائمة الاستدعاء أو قائمة الغد)' : 'Sent from where it was drafted (recall or tomorrow’s list)'}</span>
                  )}
                  {a.status === 'proposed' && !expired && a.payload.kind !== 'patient_message' && (
                    <>
                      <button type="button" disabled={busy !== null} onClick={() => void run(a.id, () => onDecide(a.id, 'dismiss'))} className="inline-flex items-center gap-1 rounded px-2 py-1 font-bold text-[var(--clinic-secondary)] hover:bg-[var(--clinic-subtle)] disabled:opacity-50">
                        <X className="h-3.5 w-3.5" />
                        {isAr ? 'رفض' : 'Dismiss'}
                      </button>
                      <button type="button" disabled={busy !== null} onClick={() => void run(a.id, () => onDecide(a.id, 'confirm'))} className="logos-btn-primary inline-flex items-center gap-1 rounded-lg px-2.5 py-1 font-bold disabled:opacity-50">
                        <Check className="h-3.5 w-3.5" />
                        {isAr ? 'تأكيد' : 'Confirm'}
                      </button>
                    </>
                  )}
                  {a.status === 'applied' && a.payload.kind !== 'patient_message' && (
                    <button type="button" disabled={busy !== null} onClick={() => void run(a.id, () => onDecide(a.id, 'undo'))} className="inline-flex items-center gap-1 rounded border border-[var(--clinic-border)] px-2 py-1 font-bold text-[var(--clinic-ink)] hover:bg-[var(--clinic-subtle)] disabled:opacity-50">
                      <Undo2 className="h-3.5 w-3.5" />
                      {isAr ? 'تراجع' : 'Undo'}
                    </button>
                  )}
                </li>
              );
            })}
          </ul>
        </div>
      )}

      {/* Memory */}
      <div className="space-y-2">
        <h3 className="flex items-center gap-1.5 text-sm font-black text-[var(--clinic-ink)]">
          <Brain className="h-4 w-4 text-[var(--clinic-accent)]" />
          {isAr ? 'ذاكرة العيادة' : 'Clinic memory'}
        </h3>
        <p className="text-[11px] text-[var(--clinic-secondary)]">
          {isAr
            ? 'حقائق على مستوى العيادة يستعملها المساعد (التخصص، التفضيلات، الأسعار، أنماط العمل). لا تُقبل بيانات المرضى: الأسماء والأرقام تُرفض.'
            : 'Clinic-level facts the assistant uses (specialty, preferences, pricing, working patterns). Patient data is refused: names and numbers are rejected.'}
        </p>
        <div className="flex flex-wrap gap-2">
          <select value={memKind} onChange={(e) => setMemKind(e.target.value as MemoryKind)} className="logos-input text-xs" aria-label={isAr ? 'نوع الحقيقة' : 'Kind of fact'}>
            {MEMORY_KINDS.map((k) => (
              <option key={k} value={k}>
                {MEMORY_KIND_LABEL[k][isAr ? 0 : 1]}
              </option>
            ))}
          </select>
          <input value={memText} onChange={(e) => setMemText(e.target.value)} maxLength={300} placeholder={isAr ? 'مثال: المراجعة خلال 14 يوماً مجانية' : 'e.g. Follow-ups within 14 days are free'} className="logos-input min-w-[200px] flex-1 text-xs" aria-label={isAr ? 'الحقيقة' : 'Fact'} />
          <button type="button" onClick={() => void addMem()} disabled={busy !== null || memText.trim().length < 3} className="logos-btn-primary inline-flex items-center gap-1 rounded-lg px-3 py-1.5 text-xs font-bold disabled:opacity-50">
            <Plus className="h-3.5 w-3.5" />
            {isAr ? 'حفظ' : 'Save'}
          </button>
        </div>
        {memory.length === 0 ? (
          <p className="text-[11px] text-[var(--clinic-muted)]">{isAr ? 'لا شيء محفوظ بعد.' : 'Nothing saved yet.'}</p>
        ) : (
          <ul className="space-y-1">
            {[...memory].reverse().map((m) => (
              <li key={m.id} className="flex items-center gap-2 rounded-lg bg-[var(--clinic-subtle)] px-3 py-1.5 text-xs">
                <span className="rounded bg-[var(--clinic-card)] px-1.5 text-[10px] font-bold text-[var(--clinic-secondary)]">{MEMORY_KIND_LABEL[m.kind][isAr ? 0 : 1]}</span>
                <span className="min-w-0 flex-1 text-[var(--clinic-ink)]">{m.text}</span>
                <span className="text-[10px] text-[var(--clinic-muted)]">{m.origin === 'ai' ? (isAr ? 'من المساعد' : 'from assistant') : m.createdBy}</span>
                <button type="button" disabled={busy !== null} onClick={() => void run(m.id, () => onRemoveMemory(m.id))} className="rounded p-1 text-[var(--clinic-secondary)] hover:text-[var(--alert-critical)] disabled:opacity-50" aria-label={isAr ? 'حذف' : 'Remove'}>
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>

      {/* Audit */}
      <div>
        <button type="button" onClick={() => setShowLog((s) => !s)} className="inline-flex items-center gap-1.5 text-xs font-bold text-[var(--clinic-secondary)] hover:text-[var(--clinic-ink)]">
          <History className="h-3.5 w-3.5" />
          {isAr ? `سجل نشاط الذكاء الاصطناعي (${audit.length})` : `AI activity log (${audit.length})`}
        </button>
        {showLog && (
          <table className="mt-2 w-full text-[11px]">
            <tbody>
              {[...audit].reverse().slice(0, 40).map((e) => (
                <tr key={e.id} className="border-t border-[var(--clinic-border)]">
                  <td className="py-1 font-mono text-[10px] text-[var(--clinic-muted)]" dir="ltr">{e.at.slice(0, 16).replace('T', ' ')}</td>
                  <td className="py-1 text-[var(--clinic-ink)]">{e.by}</td>
                  <td className="py-1 font-mono text-[var(--clinic-secondary)]" dir="ltr">{e.kind}: {e.name}</td>
                  <td className="py-1 font-bold" style={{ color: e.ok ? 'var(--alert-success)' : 'var(--alert-critical)' }}>{e.ok ? (isAr ? 'تم' : 'ok') : (isAr ? 'فشل' : 'failed')}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}
