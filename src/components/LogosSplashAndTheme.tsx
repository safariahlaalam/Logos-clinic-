'use client';

import React, { useEffect, useState } from 'react';
import { LogosVisualIdentity } from '@/components/LogosVisualIdentity';

export function MedicalThemeSync() {
  useEffect(() => {
    try {
      const raw = localStorage.getItem('logos_theme_palette_v1');
      if (!raw) return;
      const palette = JSON.parse(raw) as {
        accent?: string;
        accentHover?: string;
        accentSoft?: string;
        darkMode?: boolean;
      };
      const root = document.documentElement;
      if (palette.accent) root.style.setProperty('--clinic-accent', palette.accent);
      if (palette.accentHover) root.style.setProperty('--clinic-accent-hover', palette.accentHover);
      if (palette.accentSoft) root.style.setProperty('--clinic-accent-soft', palette.accentSoft);
      if (palette.darkMode) root.classList.add('dark');
      else root.classList.remove('dark');
    } catch {
      // ignore corrupted palette
    }
  }, []);
  return null;
}

export function LogosSplashScreen({ language = 'ar' }: { language?: 'ar' | 'en' }) {
  const [phase, setPhase] = useState<'logo' | 'reveal' | 'fadeout' | 'done'>('logo');

  useEffect(() => {
    // Only play full startup sequence once per app launch session
    if (sessionStorage.getItem('logos_splash_completed') === '1') {
      setPhase('done');
      return;
    }

    const revealTimer = setTimeout(() => setPhase('reveal'), 5000);   // 5s: unfold title
    const fadeTimer = setTimeout(() => setPhase('fadeout'), 12200);   // 12.2s: smooth exit
    const doneTimer = setTimeout(() => {
      sessionStorage.setItem('logos_splash_completed', '1');
      setPhase('done');
    }, 13000); // 13s total

    return () => {
      clearTimeout(revealTimer);
      clearTimeout(fadeTimer);
      clearTimeout(doneTimer);
    };
  }, []);

  if (phase === 'done') return null;

  return (
    <div
      dir={language === 'ar' ? 'rtl' : 'ltr'}
      className={`fixed inset-0 z-[100] flex flex-col items-center justify-center bg-slate-950 text-white transition-opacity duration-700 ${
        phase === 'fadeout' ? 'opacity-0 pointer-events-none' : 'opacity-100'
      }`}
    >
      {/* Subtle radial glow */}
      <div className="pointer-events-none absolute h-80 w-80 rounded-full bg-teal-500/15 blur-3xl" />

      {/* Stage 1 (0–5s): LOGOS Logo */}
      <div className="relative flex flex-col items-center">
        <div
          className={`transition-all duration-1000 ease-out ${
            phase === 'logo' ? 'scale-110' : 'scale-100 -translate-y-2'
          }`}
        >
          <LogosVisualIdentity size="{96}"/>
        </div>

        {/* Stage 2 (5–13s): Unfolding "LOGOS Clinic" Title */}
        <div
          className={`overflow-hidden transition-all duration-1000 ease-out ${
            phase === 'reveal' || phase === 'fadeout'
              ? 'mt-6 max-h-32 opacity-100 translate-y-0'
              : 'mt-0 max-h-0 opacity-0 translate-y-4'
          }`}
        >
          <h1 className="text-center text-3xl font-black tracking-wide text-white">
            LOGOS Clinic
          </h1>
          <p className="mt-2 text-center text-xs font-medium tracking-widest text-teal-300/90">
            From LOGOS • LOGOS Software Services
          </p>
        </div>
      </div>

      {/* Subtle progress bar (13s) */}
      <div className="mt-12 h-1 w-48 overflow-hidden rounded-full bg-slate-800">
        <div
          className="h-full bg-teal-400 transition-all ease-linear"
          style={{
            width: phase === 'logo' ? '38%' : phase === 'reveal' ? '92%' : '100%',
            transitionDuration: phase === 'logo' ? '5000ms' : '7200ms',
          }}
        />
      </div>
    </div>
  );
}
