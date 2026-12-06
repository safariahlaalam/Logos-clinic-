'use client';

import React, { useEffect } from 'react';
import {
  LogosSplashScreen,
  MedicalThemeSync,
  applyMedicalColorVariables,
} from '@/components/LogosSplashAndTheme';

/**
 * Unified top-level shell for LOGOS Clinic.
 * Keeps theme variables and startup splash synchronized across all routes
 * without rendering a conflicting duplicate sidebar or top bar.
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
    <div className="min-h-screen bg-[var(--clinic-bg)] text-[var(--clinic-ink)] transition-colors duration-200">
      <MedicalThemeSync />
      <LogosSplashScreen language="ar" />
      {children}
    </div>
  );
}

export default ClinicShell;
