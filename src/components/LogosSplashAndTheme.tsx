'use client';

import React, { useEffect, useState } from 'react';
import { LogosMark } from '@/components/brand/LogosMark';
import {
  MEDICAL_THEME_PALETTE,
  MedicalThemeColorId,
} from '@/types/logos';
import { applyInterfaceStyle, INTERFACE_STYLE_STORAGE_KEY } from '@/lib/theme/interfaceStyles';
import { findSurfaceTheme, seedDefaultTheme, SURFACE_THEME_STORAGE_KEY, THEME_VARIABLE_NAMES, themeVariables } from '@/lib/theme/surfaceThemes';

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
        applyInterfaceStyle(root, localStorage.getItem(INTERFACE_STYLE_STORAGE_KEY));
      } catch {
        // Ignore malformed local storage palette
      }
    };

    try {
      seedDefaultTheme(localStorage);
    } catch {
      // Storage unavailable: the standard colours are used.
    }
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
      data-phase={phase}
      className="logos-splash fixed inset-0 z-[100] flex flex-col items-center justify-center bg-[#030303] px-6 text-white"
    >
      <div className="logos-splash__halo pointer-events-none absolute h-[28rem] w-[28rem] rounded-full" />

      <div className="logos-splash__stage relative flex flex-col items-center">
        <LogosMark size={148} animated className="logos-splash__mark" />

        <div className={`logos-splash__title ${isUnfolded ? 'is-open' : ''}`}>
          <h1 className="text-center text-[26px] font-medium uppercase tracking-[0.32em] text-white">
            LOGOS <span className="text-white/60">CLINIC</span>
          </h1>
          <p className="mt-2 text-center text-[11px] font-medium tracking-[0.24em] text-white/45">
            LOGOS SOFTWARE SERVICES
          </p>
        </div>
      </div>

      <div className="mt-12 h-px w-44 overflow-hidden rounded-full bg-white/10">
        <div
          className="h-full bg-white/80 transition-[width] ease-linear"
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
        className="mt-6 rounded-full border border-white/15 bg-white/5 px-4 py-1.5 text-[11px] font-medium text-white/60 transition hover:border-white/40 hover:text-white"
      >
        {language === 'ar' ? 'تخطي' : 'Skip'}
      </button>
    </div>
  );
}
