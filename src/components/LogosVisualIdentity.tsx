'use client';

import React, { useId } from 'react';

export interface LogosVisualIdentityProps {
  size?: number;
  showText?: boolean;
  subtitle?: string;
  compact?: boolean;
  className?: string;
}

export function LogosVisualIdentity({
  size = 44,
  showText = false,
  subtitle = 'From LOGOS • LOGOS Software Services',
  compact = false,
  className = '',
}: LogosVisualIdentityProps) {
  const gradId = useId();

  return (
    <div className={`inline-flex items-center gap-2.5 select-none ${className}`}>
      <svg
        width={size}
        height={size}
        viewBox="0 0 64 64"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        aria-label="LOGOS Clinic Emblem"
        className="shrink-0 drop-shadow-sm"
      >
        <defs>
          <linearGradient
            id={gradId}
            x1="6"
            y1="6"
            x2="58"
            y2="58"
            gradientUnits="userSpaceOnUse"
          >
            <stop offset="0%" stopColor="#14B8A6" />
            <stop offset="55%" stopColor="#0D9488" />
            <stop offset="100%" stopColor="#0369A1" />
          </linearGradient>
        </defs>
        <rect x="4" y="4" width="56" height="56" rx="16" fill={`url(#${gradId})`} />
        <rect
          x="6.5"
          y="6.5"
          width="51"
          height="51"
          rx="13.5"
          stroke="white"
          strokeOpacity="0.24"
          strokeWidth="1.5"
        />
        <path
          d="M20 47L32 17L44 47"
          stroke="white"
          strokeWidth="4.6"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <path
          d="M23.5 36.5H28.5L30.8 31.8L33.6 40.2L36 36.5H40.5"
          stroke="#A7F3D0"
          strokeWidth="2.4"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>

      {showText && (
        <div className="min-w-0 leading-tight">
          <div
            className={`truncate font-black tracking-tight text-clinic-ink ${
              compact ? 'text-xs' : 'text-sm'
            }`}
          >
            LOGOS <span className="text-clinic-accent">Clinic</span>
          </div>
          {subtitle && (
            <div className="truncate text-[10px] font-semibold text-clinic-secondary">
              {subtitle}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

export default LogosVisualIdentity;
