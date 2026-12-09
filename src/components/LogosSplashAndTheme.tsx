'use client';

import React, { useEffect, useState } from 'react';
import {
  MEDICAL_THEME_PALETTE,
  MedicalThemeColorId,
} from '@/types/logos';
import { findSurfaceTheme, SURFACE_THEME_STORAGE_KEY, THEME_VARIABLE_NAMES, themeVariables } from '@/lib/theme/surfaceThemes';

function hexToRgba(hex: string, alpha: number): string {
  const clean = hex.replace('#', '');
  if (clean.length !== 6) return `rgba(13, 148, 136, ${alpha})`;
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

function darkenHex(hex: string, amount = 0.14): string {
  const clean = hex.replace('#', '');
  if (clean.length !== 6) return '#0f766e';
  const clamp = (v: number) => Math.max(0, Math.min(255, Math.round(v)));
  const r = clamp(parseInt(clean.slice(0, 2), 16) * (1 - amount));
  const g = clamp(parseInt(clean.slice(2, 4), 16) * (1 - amount));
  const b = clamp(parseInt(clean.slice(4, 6), 16) * (1 - amount));
  return `#${r.toString(16).padStart(2, '0')}${g
    .toString(16)
    .padStart(2, '0')}${b.toString(16).padStart(2, '0')}`;
}

/**
 * Applies selected clinical accent color variables to :root safely.
 * Exported so ClinicShell and Settings screens stay synchronized.
 */
export function applyMedicalColorVariables(colorId?: MedicalThemeColorId | string): void {
  if (typeof document === 'undefined') return;
  const match = MEDICAL_THEME_PALETTE.find((item) => item.id === colorId);
  const hex = match?.hex || '#0d9488';
  const root = document.documentElement;

  root.style.setProperty('--clinic-accent', hex);
  root.style.setProperty('--clinic-accent-hover', darkenHex(hex, 0.14));
  root.style.setProperty('--clinic-accent-soft', hexToRgba(hex, 0.14));
  root.style.setProperty('--clinic-accent-ring', hexToRgba(hex, 0.3));
}

/**
 * Applies one of the eye-friendly screen themes (or clears it with null):
 * the whole surface, the text colours and light/dark mode.
 */
export function applySurfaceTheme(id: string | null): void {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;
  for (const name of THEME_VARIABLE_NAMES) root.style.removeProperty(name);
  const theme = findSurfaceTheme(id);
  if (!theme) return;
  for (const [name, value] of Object.entries(themeVariables(theme))) root.style.setProperty(name, value);
  root.classList.toggle('dark', theme.dark);
  root.dataset.surfaceTheme = theme.id;
}

export function MedicalThemeSync() {
  useEffect(() => {
    const syncTheme = () => {
      try {
        const root = document.documentElement;
        // Start clean, then layer: mode, accent, saved palette, screen theme.
        for (const name of THEME_VARIABLE_NAMES) root.style.removeProperty(name);
        delete root.dataset.surfaceTheme;
        const themeMode = localStorage.getItem('logos_theme_mode');
        if (themeMode === 'dark') {
          root.classList.add('dark');
        } else if (themeMode === 'light') {
          root.classList.remove('dark');
        }

        const savedColor = localStorage.getItem('logos_theme_color') as MedicalThemeColorId | null;
        if (savedColor) {
          applyMedicalColorVariables(savedColor);
        }

        const rawPalette = localStorage.getItem('logos_theme_palette_v1');
        if (rawPalette) {
          const palette = JSON.parse(rawPalette) as {
            accent?: string;
            accentHover?: string;
            accentSoft?: string;
            darkMode?: boolean;
          };
          if (palette.accent) root.style.setProperty('--clinic-accent', palette.accent);
          if (palette.accentHover) {
            root.style.setProperty('--clinic-accent-hover', palette.accentHover);
          }
          if (palette.accentSoft) {
            root.style.setProperty('--clinic-accent-soft', palette.accentSoft);
          }
          if (typeof palette.darkMode === 'boolean' && !themeMode) {
            root.classList.toggle('dark', palette.darkMode);
          }
        }

        const surface = localStorage.getItem(SURFACE_THEME_STORAGE_KEY);
        if (surface) applySurfaceTheme(surface);
      } catch {
        // Ignore malformed local storage palette
      }
    };

    syncTheme();
    window.addEventListener('logos:theme-changed', syncTheme);
    window.addEventListener('storage', syncTheme);
    return () => {
      window.removeEventListener('logos:theme-changed', syncTheme);
      window.removeEventListener('storage', syncTheme);
    };
  }, []);

  return null;
}

export function LogosSplashScreen({ language = 'ar' }: { language?: 'ar' | 'en' }) {
  const [phase, setPhase] = useState<'logo' | 'unfold' | 'fadeout' | 'done'>('done');

  useEffect(() => {
    if (typeof window === 'undefined') return;

    // Show startup sequence once per launch session; skip immediately if reduced-motion or already played
    const alreadyPlayed = sessionStorage.getItem('logos_splash_completed') === '1';
    const prefersReducedMotion = window.matchMedia?.(
      '(prefers-reduced-motion: reduce)'
    ).matches;

    if (alreadyPlayed) {
      setPhase('done');
      return;
    }

    if (prefersReducedMotion) {
      sessionStorage.setItem('logos_splash_completed', '1');
      setPhase('done');
      return;
    }

    setPhase('logo');

    // Exact 5-second logo presence before smooth title unfolding
    const unfoldTimer = window.setTimeout(() => setPhase('unfold'), 5000);
    const fadeTimer = window.setTimeout(() => setPhase('fadeout'), 8600);
    const doneTimer = window.setTimeout(() => {
      sessionStorage.setItem('logos_splash_completed', '1');
      setPhase('done');
    }, 9300);

    return () => {
      window.clearTimeout(unfoldTimer);
      window.clearTimeout(fadeTimer);
      window.clearTimeout(doneTimer);
    };
  }, []);

  if (phase === 'done') return null;

  const isUnfolded = phase === 'unfold' || phase === 'fadeout';

  return (
    <div
      dir={language === 'ar' ? 'rtl' : 'ltr'}
      className={`fixed inset-0 z-[100] flex flex-col items-center justify-center bg-[#020608] px-6 text-white transition-opacity duration-700 ${
        phase === 'fadeout' ? 'pointer-events-none opacity-0' : 'opacity-100'
      }`}
    >
      <div className="pointer-events-none absolute h-96 w-96 rounded-full bg-teal-400/15 blur-3xl" />

      <div className="relative flex flex-col items-center">
        <div
          className={`transition-all duration-1000 ease-out ${
            phase === 'logo' ? 'scale-110' : 'scale-100 -translate-y-2'
          }`}
        >
          <img
            src="/icon.svg"
            alt="LOGOS Clinic"
            width={116}
            height={116}
            className="h-[116px] w-[116px] rounded-[28px] shadow-[0_0_45px_rgba(45,212,191,0.32)]"
          />
        </div>

        {/* Smooth title unfolding starting at 5 seconds */}
        <div
          className={`overflow-hidden transition-all duration-1000 ease-out ${
            isUnfolded
              ? 'mt-6 max-h-40 translate-y-0 opacity-100'
              : 'mt-0 max-h-0 translate-y-4 opacity-0'
          }`}
        >
          <h1
            className={`text-center text-3xl font-bold uppercase text-teal-50 drop-shadow-[0_0_14px_rgba(94,234,212,0.4)] transition-all duration-1000 ${
              isUnfolded ? 'tracking-[0.18em]' : 'tracking-[0.4em]'
            }`}
          >
            LOGOS <span className="text-teal-300">CLINIC</span>
          </h1>
          <div className="mt-2.5 space-y-0.5 text-center">
            <p className="text-xs font-semibold tracking-widest text-teal-300/90">
              From LOGOS
            </p>
            <p className="text-[11px] font-medium tracking-wider text-slate-400">
              LOGOS Software Services
            </p>
          </div>
        </div>
      </div>

      {/* Progress Indicator */}
      <div className="mt-10 h-1 w-52 overflow-hidden rounded-full bg-slate-800/90">
        <div
          className="h-full bg-gradient-to-r from-teal-400 to-cyan-300 transition-all ease-linear"
          style={{
            width: phase === 'logo' ? '55%' : phase === 'unfold' ? '94%' : '100%',
            transitionDuration: phase === 'logo' ? '5000ms' : '3600ms',
          }}
        />
      </div>

      <button
        type="button"
        onClick={() => {
          sessionStorage.setItem('logos_splash_completed', '1');
          setPhase('done');
        }}
        className="mt-6 rounded-full border border-teal-400/20 bg-white/5 px-4 py-1.5 text-[11px] font-semibold text-slate-300 transition hover:border-teal-400/50 hover:text-white"
      >
        {language === 'ar' ? 'تخطي' : 'Skip'}
      </button>
    </div>
  );
}
