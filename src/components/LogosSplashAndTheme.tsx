'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { UiLanguage } from '@/types/logos';

/**
 * لوحات الألوان الطبية المعتمدة في منظومة LOGOS Clinic
 */
export interface MedicalThemePalette {
  id: string;
  nameAr: string;
  nameEn: string;
  primary: string;
  accent: string;
  primaryRgb: string;
}

export const MEDICAL_THEME_PALETTES: MedicalThemePalette[] = [
  {
    id: 'teal_emerald',
    nameAr: 'الأخضر الطبي (الافتراضي)',
    nameEn: 'Clinical Teal (Default)',
    primary: '#0d9488',
    accent: '#0284c7',
    primaryRgb: '13 148 136',
  },
  {
    id: 'cobalt_blue',
    nameAr: 'الأزرق السريري',
    nameEn: 'Medical Cobalt Blue',
    primary: '#0284c7',
    accent: '#2563eb',
    primaryRgb: '2 132 199',
  },
  {
    id: 'royal_indigo',
    nameAr: 'النيلي العصبي',
    nameEn: 'Neuro Royal Indigo',
    primary: '#4f46e5',
    accent: '#0ea5e9',
    primaryRgb: '79 70 229',
  },
  {
    id: 'crimson_cardiac',
    nameAr: 'الأحمر القلبي',
    nameEn: 'Cardiac Crimson',
    primary: '#be123c',
    accent: '#e11d48',
    primaryRgb: '190 18 60',
  },
  {
    id: 'slate_graphite',
    nameAr: 'الرمادي الجراحي',
    nameEn: 'Surgical Graphite',
    primary: '#334155',
    accent: '#0d9488',
    primaryRgb: '51 65 85',
  },
];

export function getMedicalPalette(themeColorId?: string): MedicalThemePalette {
  return (
    MEDICAL_THEME_PALETTES.find((p) => p.id === themeColorId) ||
    MEDICAL_THEME_PALETTES[0]
  );
}

// ============================================================================
// 1. الشعار الرسمي بحرف لامدا (Λ) — LogosBrandLogo
// ============================================================================
export interface LogosBrandLogoProps {
  size?: number;
  primaryColor?: string;
  accentColor?: string;
  customLogoUrl?: string;
  className?: string;
}

export function LogosBrandLogo({
  size = 76,
  primaryColor = '#0d9488',
  accentColor = '#0284c7',
  customLogoUrl,
  className = '',
}: LogosBrandLogoProps) {
  if (customLogoUrl) {
    return (
      <img
        src={customLogoUrl}
        alt="LOGOS Clinic Emblem"
        width={size}
        height={size}
        style={{ width: size, height: size }}
        className={`shrink-0 rounded-full object-cover shadow-lg ring-2 ring-white/25 ${className}`}
      />
    );
  }

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 120 120"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-label="LOGOS Lambda Medical System Emblem"
      className={`shrink-0 ${className}`}
    >
      <defs>
        <linearGradient
          id="logosSplashLambdaGrad"
          x1="12"
          y1="12"
          x2="108"
          y2="108"
          gradientUnits="userSpaceOnUse"
        >
          <stop offset="0%" stopColor={primaryColor} />
          <stop offset="100%" stopColor={accentColor} />
        </linearGradient>
        <linearGradient
          id="logosSplashLambdaLetter"
          x1="32"
          y1="26"
          x2="88"
          y2="90"
          gradientUnits="userSpaceOnUse"
        >
          <stop offset="0%" stopColor="#ffffff" />
          <stop offset="100%" stopColor="#ccfbf1" />
        </linearGradient>
      </defs>

      {/* الخلفية الدائرية الطبية */}
      <circle cx="60" cy="60" r="56" fill="url(#logosSplashLambdaGrad)" />
      <circle
        cx="60"
        cy="60"
        r="50"
        stroke="#ffffff"
        strokeOpacity="0.24"
        strokeWidth="2"
      />

      {/* حرف لامدا الكبير (Λ) */}
      <path
        d="M32 90L56.5 29C57.8 25.8 62.2 25.8 63.5 29L88 90H74.5L60 52.5L45.5 90H32Z"
        fill="url(#logosSplashLambdaLetter)"
      />

      {/* نبضة سريرية أسفل قوس اللامدا */}
      <path
        d="M46 77H54L57.5 69L62.5 83L66 75H74"
        stroke="#99f6e4"
        strokeWidth="3.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

// ============================================================================
// 2. مزامن الثيم الطبي التلقائي — MedicalThemeSync
// ============================================================================
export interface MedicalThemeSyncProps {
  themeColorId?: string;
}

export function MedicalThemeSync({ themeColorId }: MedicalThemeSyncProps) {
  useEffect(() => {
    const palette = getMedicalPalette(themeColorId);
    const root = document.documentElement;
    root.style.setProperty('--clinic-primary', palette.primary);
    root.style.setProperty('--clinic-accent', palette.accent);
    root.style.setProperty('--clinic-primary-rgb', palette.primaryRgb);
    root.dataset.clinicTheme = palette.id;
  }, [themeColorId]);

  return null;
}

// ============================================================================
// 3. شاشة الإقلاع الترحيبية لمنصة LOGOS Clinic — LogosSplashScreen
// ============================================================================
export interface LogosSplashScreenProps {
  language?: UiLanguage;
  themeColorId?: string;
  customLogoUrl?: string;
  clinicName?: string;
  /** مدة بقاء شاشة البداية بالملي ثانية (الافتراضي 1400ms) */
  durationMs?: number;
  /** إجبار ظهور الشاشة حتى لو عُرضت مسبقاً في نفس الجلسة */
  forceShow?: boolean;
}

const SPLASH_SESSION_KEY = 'logos_clinic_splash_seen_v2';

export function LogosSplashScreen({
  language = 'ar',
  themeColorId,
  customLogoUrl,
  clinicName,
  durationMs = 1400,
  forceShow = false,
}: LogosSplashScreenProps) {
  const [visible, setVisible] = useState(false);
  const [fadingOut, setFadingOut] = useState(false);

  const isAr = language === 'ar';
  const palette = useMemo(
    () => getMedicalPalette(themeColorId),
    [themeColorId]
  );

  useEffect(() => {
    try {
      const alreadyShown = sessionStorage.getItem(SPLASH_SESSION_KEY) === '1';
      if (alreadyShown && !forceShow) {
        return;
      }
      sessionStorage.setItem(SPLASH_SESSION_KEY, '1');
    } catch {
      // في حال حظر sessionStorage في المتصفح نكمل العرض بشكل طبيعي
    }

    setVisible(true);

    const fadeTimer = setTimeout(() => {
      setFadingOut(true);
    }, durationMs);

    const unmountTimer = setTimeout(() => {
      setVisible(false);
    }, durationMs + 420);

    return () => {
      clearTimeout(fadeTimer);
      clearTimeout(unmountTimer);
    };
  }, [durationMs, forceShow]);

  const handleDismissNow = () => {
    setFadingOut(true);
    setTimeout(() => setVisible(false), 260);
  };

  if (!visible) return null;

  return (
    <div
      dir={isAr ? 'rtl' : 'ltr'}
      role="status"
      aria-live="polite"
      className={`fixed inset-0 z-[9999] flex flex-col items-center justify-center bg-slate-950/95 px-6 text-white backdrop-blur-xl transition-opacity duration-400 ${
        fadingOut ? 'pointer-events-none opacity-0' : 'opacity-100'
      }`}
    >
      {/* هالة ضوئية خلفية متناغمة مع لون العيادة */}
      <div
        className="pointer-events-none absolute h-72 w-72 rounded-full opacity-25 blur-3xl"
        style={{ backgroundColor: palette.primary }}
      />

      <div className="relative flex flex-col items-center text-center">
        {/* شعار لامدا (Λ) مع حلقة نبض */}
        <div className="relative mb-5">
          <span
            className="absolute -inset-2 animate-ping rounded-full opacity-20"
            style={{ backgroundColor: palette.primary }}
          />
          <LogosBrandLogo
            size={88}
            primaryColor={palette.primary}
            accentColor={palette.accent}
            customLogoUrl={customLogoUrl}
          />
        </div>

        {/* اسم المنصة والعيادة */}
        <h1 className="text-2xl font-black tracking-tight text-white sm:text-3xl">
          LOGOS <span className="text-teal-400">Clinic</span>
        </h1>

        <p className="mt-1.5 text-xs font-bold text-slate-300 sm:text-sm">
          {clinicName
            ? clinicName
            : isAr
            ? 'منظومة السجل الطبي الإلكتروني والتشريح الذكي'
            : 'Intelligent EMR, Clinical Copilot & 3D Anatomy Suite'}
        </p>

        {/* شريط تحميل متحرك */}
        <div className="mt-6 h-1.5 w-52 overflow-hidden rounded-full bg-white/10">
          <div
            className="h-full w-full origin-left animate-pulse rounded-full"
            style={{
              background: `linear-gradient(90deg, ${palette.primary}, ${palette.accent})`,
            }}
          />
        </div>

        {/* زر تخطي فوري */}
        <button
          type="button"
          onClick={handleDismissNow}
          className="mt-5 rounded-full border border-white/15 bg-white/5 px-4 py-1 text-[11px] font-semibold text-slate-300 transition hover:bg-white/15 hover:text-white"
        >
          {isAr ? 'دخول مباشر ←' : 'Enter Workspace →'}
        </button>
      </div>
    </div>
  );
}

export default LogosSplashScreen;
