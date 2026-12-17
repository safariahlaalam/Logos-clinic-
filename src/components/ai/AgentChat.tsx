'use client';

// A chat with one LOGOS agent (/api/ai-agent). The server checks the role, the
// plan and the clinic permissions; this only shows the conversation. Turns are
// kept for the browser session so the chat survives moving between pages.

import React, { useEffect, useRef, useState } from 'react';
import { AlertTriangle, Send, Trash2 } from 'lucide-react';
import type { AssistantPage } from '@/lib/ai/orchestrator';
import { getLiveSimulation } from '@/lib/studio/sim/liveContext';

export type AgentChatState = 'idle' | 'thinking' | 'speaking' | 'error';

interface Turn {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  confidence?: 'high' | 'medium' | 'low';
  sources?: string[];
  unverified?: number[];
  error?: boolean;
}

export interface AgentChatProps {
  agent: 'workspace_assistant' | 'finance_chat' | 'anatomy_studio';
  isAr: boolean;
  context?: { page?: AssistantPage; patientId?: string };
  suggestions: Array<[string, string]>;
  /** sessionStorage key for the conversation. */
  storageKey: string;
  placeholder: [string, string];
  onStateChange?: (s: AgentChatState) => void;
  className?: string;
}

const CONF: Record<'high' | 'medium' | 'low', [string, string, string]> = {
  high: ['ثقة عالية', 'High confidence', 'var(--alert-success)'],
  medium: ['ثقة متوسطة', 'Medium confidence', 'var(--alert-warning)'],
  low: ['ثقة منخفضة', 'Low confidence', 'var(--alert-critical)'],
};

const MAX_TURNS = 40;

export function AgentChat({ agent, isAr, context, suggestions, storageKey, placeholder, onStateChange, className = '' }: AgentChatProps) {
  const T = (ar: string, en: string) => (isAr ? ar : en);
  const [turns, setTurns] = useState<Turn[]>([]);
  const [draft, setDraft] = useState('');
  const [busy, setBusy] = useState(false);
  const listRef = useRef<HTMLDivElement | null>(null);
  const stateRef = useRef(onStateChange);
  stateRef.current = onStateChange;

  useEffect(() => {
    try {
      const raw = sessionStorage.getItem(storageKey);
      if (raw) setTurns((JSON.parse(raw) as Turn[]).slice(-MAX_TURNS));
    } catch {
      // unreadable history: start empty
    }
  }, [storageKey]);

  useEffect(() => {
    try {
      sessionStorage.setItem(storageKey, JSON.stringify(turns.slice(-MAX_TURNS)));
    } catch {
      // storage blocked: the chat still works for this page
    }
    listRef.current?.scrollTo({ top: listRef.current.scrollHeight, behavior: 'smooth' });
  }, [turns, storageKey]);

  const ask = async (q: string) => {
    const text = q.trim();
    if (!text || busy) return;
    const history: Array<{ q: string; a: string }> = [];
    for (let i = 0; i + 1 < turns.length; i++) {
      if (turns[i].role === 'user' && turns[i + 1].role === 'assistant' && !turns[i + 1].error) history.push({ q: turns[i].text, a: turns[i + 1].text });
    }
    setTurns((t) => [...t, { id: `u-${Date.now()}`, role: 'user', text }]);
    setDraft('');
    setBusy(true);
    stateRef.current?.('thinking');
    try {
      const res = await fetch('/api/ai-agent', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          agent,
          question: text,
          language: isAr ? 'ar' : 'en',
          // The studio assistant also hears where the surgical simulation on screen is.
          context: agent === 'anatomy_studio' ? { ...context, simulation: getLiveSimulation() ?? undefined } : context,
          history: history.slice(-4),
        }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok || !data?.ok) {
        const msg = (isAr ? data?.error : data?.errorEn || data?.error) || T('تعذر الحصول على إجابة.', 'Could not get an answer.');
        setTurns((t) => [...t, { id: `e-${Date.now()}`, role: 'assistant', text: msg, error: true }]);
        stateRef.current?.('error');
        return;
      }
      setTurns((t) => [
        ...t,
        {
          id: `a-${Date.now()}`,
          role: 'assistant',
          text: String(data.answer ?? ''),
          confidence: data.confidence,
          sources: (data.sources ?? []).map((s: { ar: string; en: string }) => (isAr ? s.ar : s.en)),
          unverified: data.unverifiedFigures ?? [],
        },
      ]);
      // Studio assistant: hand what to show to the 3D studio on this screen.
      if (Array.isArray(data.viewActions) && data.viewActions.length) {
        window.dispatchEvent(new CustomEvent('logos:studio-actions', { detail: data.viewActions }));
      }
      stateRef.current?.('speaking');
      window.setTimeout(() => stateRef.current?.('idle'), 2500);
    } catch {
      setTurns((t) => [...t, { id: `e-${Date.now()}`, role: 'assistant', text: T('تعذر الاتصال بالخادم.', 'Could not reach the server.'), error: true }]);
      stateRef.current?.('error');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className={`flex min-h-0 flex-col ${className}`} data-testid={`agent-chat-${agent}`}>
      <div ref={listRef} className="min-h-0 flex-1 space-y-2 overflow-y-auto p-3" aria-live="polite">
        {turns.length === 0 && (
          <div className="space-y-2">
            <p className="text-xs text-[var(--clinic-secondary)]">{T('اسأل بكلماتك، أو اختر سؤالاً:', 'Ask in your own words, or pick a question:')}</p>
            <div className="flex flex-wrap gap-1.5">
              {suggestions.map(([ar, en]) => (
                <button
                  key={en}
                  type="button"
                  disabled={busy}
                  onClick={() => void ask(isAr ? ar : en)}
                  className="rounded-full border border-[var(--clinic-border)] bg-[var(--clinic-card)] px-2.5 py-1 text-[11px] font-bold text-[var(--clinic-secondary)] hover:bg-[var(--clinic-subtle)] disabled:opacity-50"
                >
                  {isAr ? ar : en}
                </button>
              ))}
            </div>
          </div>
        )}
        {turns.map((t) =>
          t.role === 'user' ? (
            <div key={t.id} className="flex justify-end">
              <div className="max-w-[85%] whitespace-pre-wrap rounded-2xl rounded-ee-md bg-[var(--clinic-accent)] px-3 py-2 text-sm text-white">{t.text}</div>
            </div>
          ) : (
            <div key={t.id} className="flex justify-start">
              <div
                className={`max-w-[90%] space-y-1.5 rounded-2xl rounded-es-md border px-3 py-2 text-sm ${
                  t.error
                    ? 'border-[var(--alert-critical)] bg-[var(--alert-danger-soft)] text-[var(--alert-critical)]'
                    : 'border-[var(--clinic-border)] bg-[var(--clinic-subtle)] text-[var(--clinic-ink)]'
                }`}
              >
                <p className="whitespace-pre-wrap leading-relaxed">{t.text}</p>
                {!!t.unverified?.length && (
                  <p role="alert" className="flex items-start gap-1 text-[11px] font-bold text-[var(--alert-warning)]">
                    <AlertTriangle className="mt-0.5 h-3 w-3 shrink-0" />
                    {T(`أرقام لم نجدها في بيانات العيادة: ${t.unverified.join('، ')}`, `Figures not found in the clinic data: ${t.unverified.join(', ')}`)}
                  </p>
                )}
                {t.confidence && (
                  <p className="text-[10px] text-[var(--clinic-secondary)]">
                    <span className="font-bold" style={{ color: CONF[t.confidence][2] }}>
                      {CONF[t.confidence][isAr ? 0 : 1]}
                    </span>
                    {t.sources?.length ? ` · ${t.sources.join(' · ')}` : ` · ${T('لا مصدر من بيانات العيادة', 'no source in the clinic data')}`}
                  </p>
                )}
              </div>
            </div>
          )
        )}
        {busy && (
          <div className="flex justify-start" role="status">
            <div className="flex items-center gap-1 rounded-2xl border border-[var(--clinic-border)] bg-[var(--clinic-subtle)] px-3 py-2.5" aria-label={T('يكتب…', 'Typing…')}>
              {[0, 1, 2].map((i) => (
                <span key={i} className="h-1.5 w-1.5 animate-bounce rounded-full bg-[var(--clinic-accent)]" style={{ animationDelay: `${i * 120}ms` }} />
              ))}
            </div>
          </div>
        )}
      </div>
      <form
        className="flex items-center gap-2 border-t border-[var(--clinic-border)] p-2"
        onSubmit={(e) => {
          e.preventDefault();
          void ask(draft);
        }}
      >
        {turns.length > 0 && (
          <button
            type="button"
            onClick={() => setTurns([])}
            title={T('محادثة جديدة', 'New conversation')}
            aria-label={T('محادثة جديدة', 'New conversation')}
            className="rounded-lg p-2 text-[var(--clinic-secondary)] hover:bg-[var(--clinic-subtle)]"
          >
            <Trash2 className="h-4 w-4" />
          </button>
        )}
        <input
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          maxLength={1000}
          placeholder={isAr ? placeholder[0] : placeholder[1]}
          aria-label={isAr ? placeholder[0] : placeholder[1]}
          className="logos-input min-w-0 flex-1 text-sm"
        />
        <button type="submit" disabled={busy || !draft.trim()} className="logos-btn-primary inline-flex items-center gap-1 rounded-lg px-3 py-2 text-xs font-bold disabled:opacity-50">
          <Send className="h-3.5 w-3.5" />
          {T('إرسال', 'Send')}
        </button>
      </form>
    </div>
  );
}
