'use client';

import React, { useEffect, useState } from 'react';
import {
  MedicalThemeColorId,
  UiLanguage,
  getMedicalThemePalette,
} from '@/types/logos';

export function LogosBrandLogo({
  size = 76,
  primaryColor = '#0d9488',
  accentColor = '#0284c7',
}: {
  size?: number;
  primaryColor?: string;
  accentColor?: string;
}) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 120 120"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-label="LOGOS Medical System Emblem"
    >
      <defs>
        <linearGradient id="logosGradMain" x1="12" y1="12" x2="108" y2="108" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor={primaryColor} />
          <stop offset="100%" stopColor={accentColor} />
        </linearGradient>
        <linearGradient id="logosGradGlow" x1="25" y1="20" x2="95" y2="100" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#ffffff" stopOpacity="0.32" />
          <stop offset="100%" stopColor="#ffffff" stopOpacity="0.04" />
        </linearGradient>
      </defs>

      {/* Outer Hexagonal Medical Shield */}
      <path
        d="M60 8L104 33.5V86.5L60 112L16 86.5V33.5L60 8Z"
        fill="url(#logosGradMain)"
      />
      <path
        d="M60 13L99.5 36V84L60 107L20.5 84V36L60 13Z"
        stroke="url(#logosGradGlow)"
        strokeWidth="2"
      />

      {/* Precision Medical Cross + Neural Pulse Wave */}
      <rect x="51" y="30" width="18" height="60" rx="6" fill="#ffffff" />
      <rect x="30" y="51" width="60" height="18" rx="6" fill="#ffffff" />

      {/* Central Diagnostic Pulse Line */}
      <path
        d="M36 60H47L52 48L59 72L65 54L69 60H84"
        stroke={primaryColor}
        strokeWidth="3.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function MedicalThemeSync({
  themeColorId,
}: {
  themeColorId?: MedicalThemeColorId;
}) {
  useEffect(() => {
    const palette = getMedicalThemePalette(themeColorId);
    const root = document.documentElement;

    root.style.setProperty('--logos-primary', palette.primary);
    root.style.setProperty('--logos-primary-hover', palette.primaryHover);
    root.style.setProperty('--logos-primary-soft', palette.primarySoft);
    root.style.setProperty('--logos-accent', palette.accent);
    root.style.setProperty('--logos-tint-light', palette.tintLight);
    root.style.setProperty('--logos-tint-dark', palette.tintDark);

    let styleEl = document.getElementById('logos-dynamic-theme-overrides');
    if (!styleEl) {
      styleEl = document.createElement('style');
      styleEl.id = 'logos-dynamic-theme-overrides';
      document.head.appendChild(styleEl);
    }

    if (palette.id === 'clinical_teal') {
      styleEl.textContent = '';
      return;
    }

    styleEl.textContent = `
      .bg-teal-600 { background-color: ${palette.primary} !important; }
      .hover\\:bg-teal-700:hover { background-color: ${palette.primaryHover} !important; }
      .text-teal-600, .text-teal-700, .text-teal-800 { color: ${palette.primary} !important; }
      .dark .text-teal-300 { color: ${palette.primarySoft} !important; }
      .border-teal-600, .border-teal-700 { border-color: ${palette.primary} !important; }
      .bg-teal-600\\/10 { background-color: ${palette.primary}1a !important; }
      .bg-teal-600\\/15 { background-color: ${palette.primary}26 !important; }
      .bg-teal-600\\/5 { background-color: ${palette.primary}0d !important; }
      .border-teal-600\\/25 { border-color: ${palette.primary}40 !important; }
      .border-teal-600\\/40 { border-color: ${palette.primary}66 !important; }
      .hover\\:border-teal-600:hover, .hover\\:border-teal-600\\/50:hover { border-color: ${palette.primary} !important; }
      body { background-color: ${palette.tintLight}; }
      .dark body { background-color: ${palette.tintDark}; }
    `;
  }, [themeColorId]);

  return null;
}

export function LogosSplashScreen({
  language = 'ar',
  themeColorId = 'clinical_teal',
  forceShow = false,
  onFinished,
}: {
  language?: UiLanguage;
  themeColorId?: MedicalThemeColorId;
  forceShow?: boolean;
  onFinished?: () => void;
}) {
  const [visible, setVisible] = useState(false);
  const [progress, setProgress] = useState(0);

  useEffect(() => {
    const alreadyShown =
      typeof window !== 'undefined' &&
      sessionStorage.getItem('logos_splash_shown_v1') === '1';

    if (!forceShow && alreadyShown) {
      return;
    }

    setVisible(true);
    setProgress(0);
    if (typeof window !== 'undefined') {
      sessionStorage.setItem('logos_splash_shown_v1', '1');
    }

    const durationMs = 3000;
    const startTime = performance.now();
    let rafId = 0;

    const tick = (now: number) => {
      const elapsed = now - startTime;
      const pct = Math.min(100, (elapsed / durationMs) * 100);
      setProgress(pct);
      if (elapsed < durationMs) {
        rafId = requestAnimationFrame(tick);
      } else {
        setVisible(false);
        onFinished?.();
      }
    };

    rafId = requestAnimationFrame(tick);

    return () => {
      cancelAnimationFrame(rafId);
    };
  }, [forceShow, onFinished]);

  if (!visible) return null;

  const palette = getMedicalThemePalette(themeColorId);
  const isArabic = language === 'ar';

  return (
    <div
      className="fixed inset-0 z-[9999] flex flex-col items-center justify-center bg-slate-950/95 px-6 text-white backdrop-blur-md transition-opacity duration-300"
      role="dialog"
      aria-label="LOGOS Splash Screen"
    >
      <div
        className="pointer-events-none absolute h-72 w-72 rounded-full opacity-25 blur-3xl"
        style={{ backgroundColor: palette.primary }}
      />

      <div className="relative flex flex-col items-center text-center">
        <div className="mb-5 animate-pulse drop-shadow-2xl">
          <LogosBrandLogo
            size={96}
            primaryColor={palette.primary}
            accentColor={palette.accent}
          />
        </div>

        <h1 className="font-mono text-3xl font-black tracking-[0.28em] text-white sm:text-4xl">
          LOGOS
        </h1>
        <p className="mt-2 text-xs font-semibold tracking-wider text-slate-300 sm:text-sm">
          {isArabic
            ? 'منظومة إدارة العيادات والذكاء السريري المتكاملة'
            : 'Intelligent Clinical Operating System'}
        </p>

        {/* 3-Second Smooth Progress Bar */}
        <div className="mt-7 h-1.5 w-60 overflow-hidden rounded-full bg-slate-800">
          <div
            className="h-full rounded-full transition-all duration-75"
            style={{
              width: `${progress}%`,
              backgroundColor: palette.primary,
            }}
          />
        </div>

        <span className="mt-2.5 text-[11px] text-slate-400">
          {isArabic
            ? 'جاري تهيئة البيئة السريرية والقاموس الطبي...'
            : 'Initializing clinical workspace & formulary...'}
        </span>
      </div>
    </div>
  );
}
