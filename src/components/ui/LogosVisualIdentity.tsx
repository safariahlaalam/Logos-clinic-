'use client';

import React from 'react';
import { LogosMark } from '@/components/brand/LogosMark';

interface LogosVisualIdentityProps {
  size?: number;
  className?: string;
  showText?: boolean;
  align?: 'center' | 'start';
  darkText?: boolean;
}

export function LogosVisualIdentity({
  size = 44,
  className = '',
  showText = false,
  align = 'center',
  darkText = false,
}: LogosVisualIdentityProps) {
  return (
    <div
      className={`inline-flex flex-col ${
        align === 'center' ? 'items-center text-center' : 'items-start text-start'
      } select-none`}
    >
      <LogosMark size={size} className={`rounded-full shadow-[0_0_24px_rgba(255,255,255,0.18)] ${className}`} />

      {/* النص المطلوب أسفل الشعار */}
      {showText && (
        <div className="mt-2.5 flex flex-col leading-tight" dir="ltr">
          <span
            className={`font-latin text-base font-extrabold tracking-wider ${
              darkText ? 'text-[var(--clinic-ink)]' : 'text-white'
            }`}
          >
            logos clinic
          </span>
          <span
            className={`mt-0.5 font-latin text-[11px] font-medium tracking-wide ${
              darkText
                ? 'text-[var(--clinic-muted)]'
                : 'text-slate-300/85'
            }`}
          >
            From logos software services
          </span>
        </div>
      )}
    </div>
  );
}

export default LogosVisualIdentity;
