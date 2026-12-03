'use client';

import React from 'react';

interface LogosVisualIdentityProps {
  size?: number;
  showText?: boolean;
  subtitle?: string;
}

export function LogosVisualIdentity({
  size = 44,
  showText = false,
  subtitle = 'LOGOS CLINIC OS',
}: LogosVisualIdentityProps) {
  return (
    <div className="inline-flex items-center gap-2.5 select-none">
      <svg
        width={size}
        height={size}
        viewBox="0 0 64 64"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        aria-label="LOGOS Medical Emblem"
        className="shrink-0"
      >
        <defs>
          <linearGradient id="logosLambdaGrad" x1="8" y1="6" x2="56" y2="58" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#0D9488" />
            <stop offset="55%" stopColor="#0284C7" />
            <stop offset="100%" stopColor="#0F766E" />
          </linearGradient>
        </defs>
        <rect x="4" y="4" width="56" height="56" rx="16" fill="url(#logosLambdaGrad)" />
        <rect x="6.5" y="6.5" width="51" height="51" rx="13.5" stroke="white" strokeOpacity="0.22" strokeWidth="1.5" />
        {/* رمز لامدا الطبي (Λ) مع نبضة سريرية دقيقة */}
        <path
          d="M20 47L32 17L44 47"
          stroke="white"
          strokeWidth="4.6"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <path
          d="M23.5 36.5H28.5L30.8 32L33.5 40L36 36.5H40.5"
          stroke="#A7F3D0"
          strokeWidth="2.4"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>

      {showText && (
        <div className="leading-tight">
          <div className="text-sm font-black tracking-tight text-slate-900 dark:text-white">
            لوغوس <span className="text-teal-600">LOGOS</span>
          </div>
          <div className="text-[10px] font-bold tracking-wider text-slate-500 dark:text-slate-400">
            {subtitle}
          </div>
        </div>
      )}
    </div>
  );
}
