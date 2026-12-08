'use client';

// The header bell: proactive monitoring notifications for this user's areas.
// The rules run on the clinic computer; this component only shows them,
// marks them read, dismisses them and asks for an optional AI explanation.

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AlertOctagon, AlertTriangle, Bell, Lock, RefreshCw, Sparkles, X } from 'lucide-react';
import type { ClinicMonitoring, MonitorFigure, MonitorFinding, MonitorNotification, RecordIssue } from '@/lib/monitoring/checks';

type Section = NonNullable<MonitorFinding['section']>;

interface Props {
  isAr: boolean;
  role: string;
  /** Live copy from the clinic sync (already filtered for this role). */
  monitoring?: ClinicMonitoring;
  onNavigate: (section: Section) => void;
}

const POLL_MS = 5 * 60_000;

const ISSUE: Record<RecordIssue, [string, string]> = {
  no_vitals: ['دون علامات حيوية', 'no vital signs'],
  no_plan: ['تشخيص دون خطة', 'diagnosis without a plan'],
  child_rx_no_weight: ['وصفة طفل دون وزن', "child's prescription without weight"],
};

function formatFigure(f: MonitorFigure, isAr: boolean): string {
  const n = f.value.toLocaleString(isAr ? 'ar-IQ' : 'en-US');
  switch (f.unit) {
    case 'iqd':
      return isAr ? `${n} د.ع` : `${n} IQD`;
    case 'pct':
      return isAr ? `${n}٪` : `${n}%`;
    case 'minutes':
      return isAr ? `${n} دقيقة` : `${n} min`;
    case 'days':
      return isAr ? `${n} يوم` : `${n} days`;
    default:
      return n;
  }
}

export function MonitoringBell({ isAr, role, monitoring, onNavigate }: Props) {
  const T = (ar: string, en: string) => (isAr ? ar : en);
  const [open, setOpen] = useState(false);
  const [me, setMe] = useState<string | null>(null);
  const [fetched, setFetched] = useState<MonitorNotification[] | null>(null);
  const [gated, setGated] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [showClosed, setShowClosed] = useState(false);
  const box = useRef<HTMLDivElement>(null);

  const apply = (data: { ok?: boolean; me?: string; notifications?: MonitorNotification[]; error?: string; errorEn?: string; code?: string } | null, status: number) => {
    if (data?.ok) {
      setGated(null);
      if (data.me) setMe(data.me);
      setFetched(data.notifications ?? []);
      return true;
    }
    if (status === 403 || data?.code === 'NO_SUBSCRIPTION') setGated((isAr ? data?.error : data?.errorEn) || T('غير مشمول في باقتك.', 'Not included in your plan.'));
    return false;
  };

  const load = useCallback(async () => {
    const res = await fetch('/api/monitoring', { cache: 'no-store' }).catch(() => null);
    if (!res) return;
    apply(await res.json().catch(() => null), res.status);
  }, [isAr]);

  useEffect(() => {
    void load();
    const t = setInterval(() => void load(), POLL_MS);
    return () => clearInterval(t);
  }, [load]);

  // Close on an outside click.
  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (box.current && !box.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener('mousedown', onDown);
    return () => document.removeEventListener('mousedown', onDown);
  }, [open]);

  const all = monitoring?.notifications ?? fetched ?? [];
  const openList = useMemo(() => all.filter((n) => n.status === 'open').sort((a, b) => Number(b.severity === 'critical') - Number(a.severity === 'critical')), [all]);
  const closed = useMemo(() => all.filter((n) => n.status !== 'open').slice(0, 10), [all]);
  const unread = me ? openList.filter((n) => !n.readBy.includes(me)) : [];
  const criticalUnread = unread.some((n) => n.severity === 'critical');

  const post = async (body: Record<string, unknown>, key: string) => {
    setBusy(key);
    setError(null);
    try {
      const res = await fetch('/api/monitoring', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
      const data = await res.json().catch(() => null);
      if (!apply(data, res.status)) setError((isAr ? data?.error : data?.errorEn || data?.error) || T('تعذر تنفيذ الطلب.', 'The request failed.'));
    } catch {
      setError(T('تعذر الاتصال بالخادم.', 'Could not reach the server.'));
    } finally {
      setBusy(null);
    }
  };

  const toggle = () => {
    const next = !open;
    setOpen(next);
    if (next && unread.length) void post({ action: 'mark_read', ids: unread.map((n) => n.id) }, 'read');
  };

  const card = (n: MonitorNotification) => {
    const critical = n.severity === 'critical';
    const tone = critical ? 'var(--alert-critical)' : 'var(--alert-warning)';
    const Icon = critical ? AlertOctagon : AlertTriangle;
    const isOpen = n.status === 'open';
    return (
      <li key={n.id} className="rounded-xl border border-[var(--clinic-border)] bg-[var(--clinic-card)] p-3" data-testid="monitor-notification">
        <div className="flex items-start gap-2">
          <Icon className="mt-0.5 h-4 w-4 shrink-0" style={{ color: tone }} aria-hidden />
          <div className="min-w-0 flex-1">
            <div className="text-[10px] font-black uppercase tracking-wide" style={{ color: tone }}>
              {critical ? T('عاجل', 'Critical') : T('تنبيه', 'Warning')}
              {!isOpen && <span className="ms-2 text-[var(--clinic-secondary)]">{n.status === 'resolved' ? T('انتهى', 'Resolved') : T('أُغلق', 'Dismissed')}</span>}
            </div>
            <div className="text-sm font-black text-[var(--clinic-ink)]">{isAr ? n.titleAr : n.titleEn}</div>
          </div>
        </div>
        <dl className="mt-2 grid grid-cols-2 gap-x-3 gap-y-1">
          {n.figures.map((f) => (
            <div key={f.key} className="flex items-baseline justify-between gap-2 text-[11px]">
              <dt className="text-[var(--clinic-secondary)]">{isAr ? f.labelAr : f.labelEn}</dt>
              <dd className="font-bold tabular-nums text-[var(--clinic-ink)]">{formatFigure(f, isAr)}</dd>
            </div>
          ))}
        </dl>
        <p className="mt-2 text-xs text-[var(--clinic-ink)]">
          <span className="font-bold">{T('السبب المرجّح: ', 'Likely cause: ')}</span>
          {isAr ? n.causeAr : n.causeEn}
        </p>
        <p className="mt-1 text-xs text-[var(--clinic-ink)]">
          <span className="font-bold">{T('الإجراء المقترح: ', 'Suggested action: ')}</span>
          {isAr ? n.actionAr : n.actionEn}
        </p>
        {n.refs && n.refs.length > 0 && (
          <ul className="mt-2 max-h-28 space-y-0.5 overflow-y-auto rounded-lg bg-[var(--clinic-subtle)] p-2 text-[11px]">
            {n.refs.map((r) => (
              <li key={r.visitId} className="flex justify-between gap-2">
                <span className="font-bold">{r.patientCode || '—'}</span>
                <span className="text-[var(--clinic-secondary)]">{r.date}</span>
                <span>{r.issues.map((i) => ISSUE[i][isAr ? 0 : 1]).join('، ')}</span>
              </li>
            ))}
          </ul>
        )}
        {n.explanation && (
          <div className="mt-2 rounded-lg bg-[var(--clinic-subtle)] p-2 text-xs text-[var(--clinic-ink)]">
            <div className="mb-0.5 flex items-center gap-1 text-[10px] font-black text-[var(--clinic-secondary)]">
              <Sparkles className="h-3 w-3" /> {T('شرح بالذكاء الاصطناعي', 'AI explanation')}
            </div>
            <p className="whitespace-pre-wrap">{n.explanation.text}</p>
            {n.explanation.unverifiedFigures.length > 0 && (
              <p role="alert" className="mt-1 font-bold text-[var(--alert-warning)]">
                {T(
                  `أرقام غير موجودة في التنبيه: ${n.explanation.unverifiedFigures.join('، ')}. لا تعتمد عليها.`,
                  `Figures not in the alert: ${n.explanation.unverifiedFigures.join(', ')}. Do not rely on them.`
                )}
              </p>
            )}
          </div>
        )}
        {isOpen && (
          <div className="mt-2 flex flex-wrap gap-1.5">
            {n.section && (
              <button
                type="button"
                onClick={() => {
                  onNavigate(n.section!);
                  setOpen(false);
                }}
                className="logos-btn-primary rounded-lg px-2.5 py-1 text-[11px] font-bold"
              >
                {T('فتح', 'Open')}
              </button>
            )}
            {!n.explanation && (
              <button
                type="button"
                disabled={busy !== null}
                onClick={() => void post({ action: 'explain', id: n.id, language: isAr ? 'ar' : 'en' }, `explain:${n.id}`)}
                title={T('يستهلك من رصيد الذكاء الاصطناعي', 'Uses AI units')}
                className="inline-flex items-center gap-1 rounded-lg border border-[var(--clinic-border)] px-2.5 py-1 text-[11px] font-bold text-[var(--clinic-secondary)] hover:bg-[var(--clinic-subtle)] disabled:opacity-50"
              >
                <Sparkles className="h-3 w-3" />
                {busy === `explain:${n.id}` ? T('جارٍ الشرح…', 'Explaining…') : T('اشرح بالذكاء الاصطناعي (مدفوع)', 'Explain with AI (charged)')}
              </button>
            )}
            <button
              type="button"
              disabled={busy !== null}
              onClick={() => void post({ action: 'dismiss', id: n.id }, `dismiss:${n.id}`)}
              className="rounded-lg border border-[var(--clinic-border)] px-2.5 py-1 text-[11px] font-bold text-[var(--clinic-secondary)] hover:bg-[var(--clinic-subtle)] disabled:opacity-50"
            >
              {T('إغلاق لهذا الأسبوع', 'Dismiss for this week')}
            </button>
          </div>
        )}
      </li>
    );
  };

  return (
    <div className="relative" ref={box}>
      <button
        type="button"
        onClick={toggle}
        aria-expanded={open}
        aria-label={T(`التنبيهات${unread.length ? `: ${unread.length} غير مقروءة` : ''}`, `Notifications${unread.length ? `: ${unread.length} unread` : ''}`)}
        title={gated ? T('المراقبة الاستباقية: الباقات المميزة', 'Proactive monitoring: premium plans') : T('التنبيهات', 'Notifications')}
        className="relative rounded-lg border border-[var(--clinic-border)] bg-[var(--clinic-subtle)] p-1.5 text-[var(--clinic-secondary)] hover:text-[var(--clinic-accent)]"
        data-testid="monitoring-bell"
      >
        {gated ? <Lock className="h-3.5 w-3.5" /> : <Bell className="h-3.5 w-3.5" />}
        {!gated && unread.length > 0 && (
          <span
            className="absolute -end-1.5 -top-1.5 min-w-[16px] rounded-full px-1 text-center text-[9px] font-black leading-4 text-white"
            style={{ background: criticalUnread ? 'var(--alert-critical)' : 'var(--alert-warning)' }}
          >
            {unread.length}
          </span>
        )}
      </button>

      {open && (
        <div className="absolute end-0 top-full z-40 mt-2 w-[min(400px,calc(100vw-2rem))] rounded-2xl border border-[var(--clinic-border)] bg-[var(--clinic-elevated)] p-3 shadow-xl" role="dialog" aria-label={T('التنبيهات', 'Notifications')}>
          <div className="mb-2 flex items-center justify-between gap-2">
            <h3 className="text-sm font-black text-[var(--clinic-ink)]">{T('المراقبة الاستباقية', 'Proactive monitoring')}</h3>
            <div className="flex items-center gap-1">
              {!gated && (role === 'doctor' || role === 'admin') && (
                <button
                  type="button"
                  disabled={busy !== null}
                  onClick={() => void post({ action: 'run_now' }, 'run')}
                  className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-bold text-[var(--clinic-secondary)] hover:bg-[var(--clinic-subtle)] disabled:opacity-50"
                >
                  <RefreshCw className={`h-3 w-3 ${busy === 'run' ? 'animate-spin' : ''}`} />
                  {T('افحص الآن', 'Check now')}
                </button>
              )}
              <button type="button" onClick={() => setOpen(false)} aria-label={T('إغلاق', 'Close')} className="rounded-lg p-1 text-[var(--clinic-secondary)] hover:bg-[var(--clinic-subtle)]">
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>

          {gated ? (
            <p className="rounded-lg bg-[var(--clinic-subtle)] p-3 text-xs text-[var(--clinic-secondary)]">
              {T('المراقبة الاستباقية وفحوص الجودة والسلامة مشمولة في الباقات المميزة.', 'Proactive monitoring and the quality and safety checks are included in the premium plans.')}{' '}
              {gated}
            </p>
          ) : (
            <>
              {error && <p className="mb-2 rounded-lg bg-[var(--alert-danger-soft)] px-3 py-2 text-xs font-bold text-[var(--alert-critical)]">{error}</p>}
              <p className="mb-2 text-[11px] text-[var(--clinic-secondary)]">
                {T('فحوص بقواعد ثابتة على بيانات العيادة، كل 15 دقيقة على جهاز العيادة. الشرح بالذكاء الاصطناعي اختياري ومدفوع.', 'Fixed-rule checks on the clinic data, every 15 minutes on the clinic computer. The AI explanation is optional and charged.')}
              </p>
              <div className="max-h-[65vh] overflow-y-auto">
                {openList.length === 0 ? (
                  <p className="rounded-lg bg-[var(--clinic-subtle)] p-3 text-center text-xs text-[var(--clinic-secondary)]">{T('لا توجد تنبيهات مفتوحة.', 'No open alerts.')}</p>
                ) : (
                  <ul className="space-y-2">{openList.map(card)}</ul>
                )}
                {closed.length > 0 && (
                  <div className="mt-3">
                    <button type="button" onClick={() => setShowClosed((v) => !v)} className="text-[11px] font-bold text-[var(--clinic-secondary)] underline">
                      {showClosed ? T('إخفاء المغلقة', 'Hide closed') : T(`عرض المغلقة (${closed.length})`, `Show closed (${closed.length})`)}
                    </button>
                    {showClosed && <ul className="mt-2 space-y-2 opacity-70">{closed.map(card)}</ul>}
                  </div>
                )}
              </div>
            </>
          )}
        </div>
      )}
    </div>
  );
}
