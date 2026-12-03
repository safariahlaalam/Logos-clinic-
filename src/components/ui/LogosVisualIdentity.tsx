'use client';

import React, { useId } from 'react';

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
  const filterId = useId();

  return (
    <div
      className={`inline-flex flex-col ${
        align === 'center' ? 'items-center text-center' : 'items-start text-start'
      } select-none`}
    >
      {/* الدائرة السوداء مع الحلقة البيضاء المتوهجة ورمز Lambda */}
      <div
        style={{ width: size, height: size }}
        className={`relative flex shrink-0 items-center justify-center rounded-full bg-[#050505] shadow-[0_0_24px_rgba(255,255,255,0.22)] ${className}`}
      >
        <svg
          viewBox="0 0 200 200"
          width={size}
          height={size}
          className="h-full w-full overflow-visible"
          aria-label="logos clinic logo"
        >
          <defs>
            <filter
              id={filterId}
              x="-30%"
              y="-30%"
              width="160%"
              height="160%"
            >
              <feGaussianBlur stdDeviation="3.8" result="glow" />
              <feMerge>
                <feMergeNode in="glow" />
                <feMergeNode in="SourceGraphic" />
              </feMerge>
            </filter>
          </defs>

          <circle cx="100" cy="100" r="96" fill="#050505" />

          <circle
            cx="100"
            cy="100"
            r="78"
            fill="none"
            stroke="#FFFFFF"
            strokeWidth="5.2"
            filter={`url(#${filterId})`}
          />

          <path
            d="M100 54 L67 134 H58 V142 H84 V134 H76 L98 79 L121 134 H112 V142 H142 V134 H133 L100 54 Z"
            fill="#FFFFFF"
            filter={`url(#${filterId})`}
          />
        </svg>
      </div>

      {/* النص المطلوب أسفل الشعار */}
      {showText && (
        <div className="mt-2.5 flex flex-col leading-tight" dir="ltr">
          <span
            className={`font-latin text-base font-extrabold tracking-wider ${
              darkText ? 'text-slate-900 dark:text-white' : 'text-white'
            }`}
          >
            logos clinic
          </span>
          <span
            className={`mt-0.5 font-latin text-[11px] font-medium tracking-wide ${
              darkText
                ? 'text-slate-500 dark:text-slate-400'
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
