'use client';

import React from 'react';
import { LogosMark } from '@/components/brand/LogosMark';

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

  return (
    <div className={`inline-flex items-center gap-2.5 select-none ${className}`}>
      <LogosMark size={size} className="rounded-full shadow-[0_0_14px_rgba(255,255,255,0.14)]" />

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
