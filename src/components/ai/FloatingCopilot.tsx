'use client';

// The LOGOS assistant floating over every screen: the existing animated robot
// in a small round launcher on the left, three quarters of the way down, and a
// panel that opens above it. What the panel holds depends on the page (the
// clinical copilot in the consultation room, the general assistant elsewhere).

import React, { useEffect, useRef, useState } from 'react';
import { X } from 'lucide-react';
import { LogosRobotMascot3D, type RobotAnimationState } from '@/components/ai/LogosRobotMascot3D';

const RING: Partial<Record<RobotAnimationState, string>> = {
  idle: '#06b6d4',
  listening: '#3b82f6',
  thinking: '#6366f1',
  analyzing: '#4f46e5',
  speaking: '#06b6d4',
  success: '#10b981',
  caution: '#f59e0b',
  critical: '#dc2626',
  error: '#ef4444',
};

export interface FloatingCopilotProps {
  isAr: boolean;
  darkMode: boolean;
  state: RobotAnimationState;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  /** A short state label next to the title (e.g. the clinical copilot's state). */
  badge?: React.ReactNode;
  /** Wider panel for the clinical copilot. */
  wide?: boolean;
  /** When set, the launcher opens an assistant docked in the page instead of its own panel. */
  onLaunch?: () => void;
  children?: React.ReactNode;
}

export function FloatingCopilot({ isAr, darkMode, state, open, onOpenChange, title, badge, wide = false, onLaunch, children }: FloatingCopilotProps) {
  const ring = RING[state] ?? RING.idle!;
  // A click lights the launcher for a moment even when it only hands over to a docked chat.
  const [summoned, setSummoned] = useState(false);
  const summonTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => {
    if (summonTimer.current) clearTimeout(summonTimer.current);
  }, []);
  const summon = () => {
    setSummoned(true);
    if (summonTimer.current) clearTimeout(summonTimer.current);
    summonTimer.current = setTimeout(() => setSummoned(false), 2600);
  };
  // Called: open, working on something, or just clicked.
  const active = open || summoned || state !== 'idle';

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onOpenChange(false);
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onOpenChange]);

  return (
    <>
      {/* Kept mounted while closed so a clinical copilot keeps watching the record. */}
      {!onLaunch && (
      <section
          role="dialog"
          aria-label={title}
          data-testid="floating-copilot-panel"
          hidden={!open}
          className={`fixed left-3 z-50 flex-col overflow-hidden rounded-3xl border border-[var(--clinic-border)] bg-[var(--clinic-card)] shadow-clinical-lg sm:left-4 ${
            wide ? 'w-[min(440px,calc(100vw-1.5rem))]' : 'w-[min(380px,calc(100vw-1.5rem))]'
          } ${open ? 'flex' : 'hidden'}`}
          style={{ bottom: 'calc(25vh + 44px)', height: 'min(620px, calc(75vh - 64px))', animation: open ? 'logos-copilot-pop 220ms cubic-bezier(.2,.9,.3,1.2)' : undefined }}
          dir={isAr ? 'rtl' : 'ltr'}
        >
          <header className="flex items-center gap-2 border-b border-[var(--clinic-border)] px-3 py-2">
            <span className="h-2.5 w-2.5 rounded-full" style={{ background: ring, boxShadow: `0 0 10px ${ring}` }} aria-hidden />
            <h2 className="text-sm font-black text-[var(--clinic-ink)]">{title}</h2>
            {badge}
            <button
              type="button"
              onClick={() => onOpenChange(false)}
              className="ms-auto rounded-lg p-1.5 text-[var(--clinic-secondary)] hover:bg-[var(--clinic-subtle)]"
              aria-label={isAr ? 'إغلاق المساعد' : 'Close the assistant'}
            >
              <X className="h-4 w-4" />
            </button>
          </header>
          <div className="flex min-h-0 flex-1 flex-col">{children}</div>
        </section>
      )}

      <button
        type="button"
        onClick={() => {
          summon();
          if (onLaunch) onLaunch();
          else onOpenChange(!open);
        }}
        aria-expanded={onLaunch ? undefined : open}
        aria-label={open ? (isAr ? 'إغلاق المساعد الذكي' : 'Close the AI assistant') : isAr ? 'فتح المساعد الذكي' : 'Open the AI assistant'}
        title={isAr ? 'مساعد LOGOS الذكي' : 'LOGOS AI assistant'}
        data-testid="floating-copilot"
        data-copilot-robot-state={state}
        data-active={active ? 'true' : 'false'}
        className={`logos-copilot-launcher fixed left-3 z-50 h-[72px] w-[72px] -translate-y-1/2 rounded-full p-0 sm:left-4 ${active ? 'is-active' : ''}`}
        style={{ top: '75vh', ['--copilot-ring' as string]: ring }}
      >
        <span className="logos-copilot-halo" aria-hidden />
        {/* Neon ring and small lights circling the launcher while it is called. */}
        <span className="logos-copilot-neon" aria-hidden />
        <span className="logos-copilot-sparks" aria-hidden>
          <i />
          <i />
          <i />
          <i />
        </span>
        <span className="relative block h-full w-full overflow-hidden rounded-full border-2" style={{ borderColor: ring }}>
          <LogosRobotMascot3D state={state} darkMode={darkMode} paused={false} framing="circle" centered={active} className="!h-full !rounded-full !border-0" />
        </span>
      </button>
    </>
  );
}

/** Maps the chat state to the robot's animation. */
export function robotStateForChat(s: 'idle' | 'thinking' | 'speaking' | 'error'): RobotAnimationState {
  return s === 'thinking' ? 'thinking' : s === 'speaking' ? 'speaking' : s === 'error' ? 'error' : 'idle';
}
