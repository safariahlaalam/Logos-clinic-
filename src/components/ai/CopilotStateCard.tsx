'use client';

import React from 'react';
import { AlertTriangle, CheckCircle2, Circle, Info, Lightbulb, ShieldAlert, type LucideIcon } from 'lucide-react';
import { COPILOT_STATE_META, type CopilotState, type CopilotStatus, type CopilotTone } from '@/lib/clinical/copilot-state';

export const COPILOT_TONE_STYLE: Record<CopilotTone, { ink: string; soft: string; icon: LucideIcon }> = {
  critical: { ink: 'var(--alert-critical)', soft: 'var(--alert-danger-soft)', icon: ShieldAlert },
  warning: { ink: 'var(--alert-warning)', soft: 'var(--alert-warning-soft)', icon: AlertTriangle },
  info: { ink: 'var(--alert-info)', soft: 'var(--alert-info-soft)', icon: Info },
  accent: { ink: 'var(--clinic-accent)', soft: 'var(--clinic-accent-soft)', icon: Lightbulb },
  success: { ink: 'var(--alert-success)', soft: 'var(--alert-success-soft)', icon: CheckCircle2 },
  neutral: { ink: 'var(--clinic-secondary)', soft: 'var(--clinic-subtle)', icon: Circle },
};

export function copilotStateStyle(state: CopilotState) {
  const meta = COPILOT_STATE_META[state];
  return { meta, ...COPILOT_TONE_STYLE[meta.tone] };
}

/** The copilot's current state: colour, icon, text and severity, with the reasons behind it. */
export function CopilotStateCard({ status, isAr, maxReasons = 3, compact = false }: { status: CopilotStatus; isAr: boolean; maxReasons?: number; compact?: boolean }) {
  const { meta, ink, soft, icon: Icon } = copilotStateStyle(status.state);
  const shown = status.reasons.slice(0, maxReasons);
  const more = status.reasons.length - shown.length;
  return (
    <div
      role={status.state === 'safety_alert' ? 'alert' : 'status'}
      aria-live="polite"
      data-copilot-state={status.state}
      className="rounded-xl border px-2.5 py-2"
      style={{ borderColor: ink, background: soft }}
    >
      <div className="flex items-center gap-1.5">
        <Icon className="h-4 w-4 shrink-0" style={{ color: ink }} aria-hidden />
        <span className="text-xs font-black" style={{ color: ink }}>
          {isAr ? meta.ar : meta.en}
        </span>
        <span className="ms-auto rounded-full border px-1.5 py-px text-[9px] font-extrabold" style={{ borderColor: ink, color: ink }}>
          {isAr ? meta.severityAr : meta.severityEn}
        </span>
      </div>
      {!compact && shown.length > 0 && (
        <ul className="mt-1.5 space-y-1">
          {shown.map((r, i) => (
            <li key={`${r.state}-${i}`} className="flex items-start gap-1.5 text-[11px] leading-snug text-[var(--clinic-ink)]">
              <span className="mt-1 h-1.5 w-1.5 shrink-0 rounded-full" style={{ background: COPILOT_TONE_STYLE[COPILOT_STATE_META[r.state].tone].ink }} aria-hidden />
              <span className="min-w-0 flex-1">{isAr ? r.ar : r.en}</span>
              <span className="shrink-0 rounded bg-[var(--clinic-card)] px-1 text-[9px] font-bold text-[var(--clinic-secondary)]">
                {r.source === 'rules' ? (isAr ? 'قواعد' : 'Rules') : isAr ? 'ذكاء' : 'AI'}
              </span>
            </li>
          ))}
          {more > 0 && <li className="text-[10px] font-bold text-[var(--clinic-secondary)]">{isAr ? `و${more} أخرى` : `and ${more} more`}</li>}
        </ul>
      )}
      {!compact && shown.length === 0 && (
        <p className="mt-1 text-[11px] text-[var(--clinic-secondary)]">{isAr ? 'لا شيء يستدعي انتباهك الآن.' : 'Nothing needs your attention right now.'}</p>
      )}
    </div>
  );
}
