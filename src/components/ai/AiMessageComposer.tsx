'use client';

// The patient agent's draft, for staff: read it, edit it, then send it through
// the WhatsApp centre. Nothing is sent without the Send click.

import React, { useState } from 'react';
import { AlertTriangle, ExternalLink, Send, Sparkles, X } from 'lucide-react';
import type { MessagePurpose } from '@/lib/ai/tasks';

/** Same as renderPreview in lib/ai/tasks, kept here so the browser bundle stays small. */
const renderPreview = (text: string, vars: Record<string, string>) => text.replace(/\{\{\s*([a-zA-Z0-9_]+)\s*\}\}/g, (_, k: string) => vars[k] ?? '');

interface Draft {
  id: string;
  text: string;
  preview: string;
  unverified: string[];
  language: 'ar' | 'en';
  vars: Record<string, string>;
}

interface Props {
  isAr: boolean;
  patientId: string;
  purpose: MessagePurpose;
  /** manage_whatsapp: may send (drafting needs the appointments permission). */
  canSend: boolean;
  /** Called once the message went out, or when staff open the wa.me link. */
  onSent?: (status: string) => void;
}

export function AiMessageComposer({ isAr, patientId, purpose, canSend, onSent }: Props) {
  const T = (ar: string, en: string) => (isAr ? ar : en);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<{ text: string; link?: string } | null>(null);

  const call = async (body: Record<string, unknown>) => {
    const res = await fetch('/api/ai-tasks', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
    const data = await res.json().catch(() => null);
    if (!res.ok || !data?.ok) throw new Error((isAr ? data?.error : data?.errorEn || data?.error) || T('تعذر تنفيذ الطلب.', 'The request failed.'));
    return data;
  };

  const makeDraft = async () => {
    setBusy(true);
    setError(null);
    setDone(null);
    try {
      const data = await call({ action: 'draft_message', patientId, purpose });
      setDraft(data.draft);
      setText(data.draft.text);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const send = async () => {
    if (!draft) return;
    setBusy(true);
    setError(null);
    try {
      const data = await call({ action: 'send_message', id: draft.id, text });
      if (data.waMeUrl) {
        setDone({ text: T('الإرسال التلقائي غير مفعّل. افتح واتساب لإرسالها بنفسك (تُسجّل كمحاولة عند الفتح):', 'Automatic sending is off. Open WhatsApp to send it yourself (recorded as an attempt when opened):'), link: data.waMeUrl });
      } else if (data.status === 'skipped_no_consent') {
        setError(T('المريض لم يوافق على رسائل واتساب. لم تُرسل الرسالة.', 'The patient has not agreed to WhatsApp messages. Nothing was sent.'));
      } else if (data.status === 'failed') {
        setError(T('تعذر إرسال الرسالة.', 'The message could not be sent.'));
      } else {
        setDone({ text: T('أُرسلت الرسالة.', 'Message sent.') });
        onSent?.(data.status);
      }
      setDraft(null);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  if (done) {
    return (
      <div className="w-full rounded-lg bg-[var(--alert-success-soft)] px-3 py-2 text-[11px] font-bold text-[var(--clinic-ink)]">
        {done.text}{' '}
        {done.link && (
          <a href={done.link} target="_blank" rel="noopener noreferrer" onClick={() => onSent?.('manual')} className="inline-flex items-center gap-1 underline">
            <ExternalLink className="h-3 w-3" /> {T('فتح واتساب', 'Open WhatsApp')}
          </a>
        )}
      </div>
    );
  }

  if (!draft) {
    return (
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          disabled={busy}
          onClick={() => void makeDraft()}
          title={T('يكتب مسودة بلغة المريض دون إرسال اسمه أو رقمه. يستهلك من رصيد الذكاء الاصطناعي.', "Writes a draft in the patient's language without sending their name or number. Uses AI units.")}
          className="inline-flex items-center gap-1 rounded-lg border border-[var(--clinic-border)] px-2.5 py-1.5 text-[11px] font-bold text-[var(--clinic-secondary)] hover:bg-[var(--clinic-subtle)] disabled:opacity-50"
          data-testid="ai-draft-message"
        >
          <Sparkles className="h-3.5 w-3.5" />
          {busy ? T('جارٍ الكتابة…', 'Drafting…') : T('مسودة بالذكاء الاصطناعي', 'Draft with AI')}
        </button>
        {error && <span className="text-[11px] font-bold text-[var(--alert-critical)]">{error}</span>}
      </div>
    );
  }

  const preview = renderPreview(text, draft.vars);
  return (
    <div className="w-full space-y-2 rounded-xl border border-[var(--clinic-border)] bg-[var(--clinic-card)] p-3" data-testid="ai-message-draft">
      <div className="flex items-center justify-between text-[11px] font-black text-[var(--clinic-secondary)]">
        <span className="flex items-center gap-1">
          <Sparkles className="h-3.5 w-3.5" /> {T('مسودة — راجعها قبل الإرسال', 'Draft — check it before sending')}
        </span>
        <button type="button" onClick={() => setDraft(null)} aria-label={T('إلغاء', 'Discard')} className="rounded p-0.5 hover:bg-[var(--clinic-subtle)]">
          <X className="h-3.5 w-3.5" />
        </button>
      </div>
      <textarea
        value={text}
        onChange={(e) => setText(e.target.value)}
        dir={draft.language === 'ar' ? 'rtl' : 'ltr'}
        rows={4}
        maxLength={700}
        className="logos-input w-full text-xs"
        aria-label={T('نص الرسالة', 'Message text')}
      />
      <div className="rounded-lg bg-[var(--clinic-subtle)] p-2 text-xs text-[var(--clinic-ink)]" dir={draft.language === 'ar' ? 'rtl' : 'ltr'}>
        <div className="mb-0.5 text-[10px] font-black text-[var(--clinic-secondary)]">{T('كما سيصل للمريض', 'As the patient will see it')}</div>
        <p className="whitespace-pre-wrap">{preview}</p>
      </div>
      {draft.unverified.length > 0 && (
        <p role="alert" className="flex items-start gap-1 text-[11px] font-bold text-[var(--alert-warning)]">
          <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
          {T(`أرقام ليست من موعد المريض: ${draft.unverified.join('، ')}. تحقّق منها.`, `Numbers that are not from the patient's appointment: ${draft.unverified.join(', ')}. Check them.`)}
        </p>
      )}
      {error && <p className="text-[11px] font-bold text-[var(--alert-critical)]">{error}</p>}
      <div className="flex justify-end">
        {canSend ? (
          <button type="button" disabled={busy || !text.trim()} onClick={() => void send()} className="logos-btn-primary inline-flex items-center gap-1 rounded-lg px-3 py-1.5 text-[11px] font-bold disabled:opacity-50">
            <Send className="h-3.5 w-3.5" />
            {busy ? T('جارٍ الإرسال…', 'Sending…') : T('إرسال عبر واتساب', 'Send via WhatsApp')}
          </button>
        ) : (
          <span className="text-[11px] text-[var(--clinic-secondary)]">{T('الإرسال يحتاج صلاحية واتساب.', 'Sending needs WhatsApp permission.')}</span>
        )}
      </div>
    </div>
  );
}
