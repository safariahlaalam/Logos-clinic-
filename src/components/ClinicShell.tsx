'use client';

import React, { useEffect } from 'react';
import { applyMedicalColorVariables } from '@/components/LogosSplashAndTheme';

/**
 * Unified top-level shell for LOGOS Clinic.
 * Keeps theme accent variables synchronized across all routes without
 * duplicating the root-level MedicalThemeSync and LogosSplashScreen
 * already mounted in src/app/layout.tsx.
 */
export function ClinicShell({ children }: { children: React.ReactNode }) {
  useEffect(() => {
    const savedColor =
      typeof window !== 'undefined'
        ? localStorage.getItem('logos_theme_color')
        : null;
    if (savedColor) {
      applyMedicalColorVariables(savedColor);
    }
  }, []);

  return (
    <div className="min-h-screen text-[var(--clinic-ink)]">
      {children}
    </div>
  );
}

export default ClinicShell;
