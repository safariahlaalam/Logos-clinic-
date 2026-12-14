'use client';

// The category colours of the live theme as CSS variables (--cat-new-bg ...).

import { useEffect, useState } from 'react';
import { categoryColours } from '@/lib/theme/categoryColours';
import { luminance } from '@/lib/theme/surfaceThemes';
import { MOTION } from '@/lib/ui/motion';

const hex = (v: string, fallback: string): string => {
  const s = v.trim();
  if (/^#[0-9a-f]{6}$/i.test(s)) return s;
  if (/^#[0-9a-f]{3}$/i.test(s)) return `#${s.slice(1).replace(/./g, '$&$&')}`;
  const m = s.match(/^rgba?\(\s*([\d.]+)[,\s]+([\d.]+)[,\s]+([\d.]+)/);
  return m ? `#${m.slice(1, 4).map((n) => Math.round(Number(n)).toString(16).padStart(2, '0')).join('')}` : fallback;
};

function read(): Record<string, string> {
  const cs = getComputedStyle(document.documentElement);
  const card = hex(cs.getPropertyValue('--clinic-card'), '#ffffff');
  const accent = hex(cs.getPropertyValue('--clinic-accent'), '#0d9488');
  const out: Record<string, string> = {};
  for (const [name, c] of Object.entries(categoryColours({ accent, card, dark: luminance(card) < 0.2 }))) {
    out[`--cat-${name}-bg`] = c.bg;
    out[`--cat-${name}-ink`] = c.ink;
    out[`--cat-${name}-mark`] = c.mark;
  }
  return out;
}

export function useCategoryVars(): React.CSSProperties {
  const [vars, setVars] = useState<Record<string, string>>({});
  useEffect(() => {
    let timer = 0;
    const refresh = () =>
      setVars((prev) => {
        const next = read();
        return Object.keys(next).every((k) => next[k] === prev[k]) ? prev : next;
      });
    refresh();
    // Theme colours cross-fade, so they are read again once they have settled.
    const watch = new MutationObserver(() => {
      window.clearTimeout(timer);
      timer = window.setTimeout(refresh, MOTION.duration.theme + 80);
    });
    // A fade still running when the calendar opened (or paused in a hidden tab) changes nothing the observer sees.
    const again = window.setInterval(refresh, 2000);
    watch.observe(document.documentElement, { attributes: true, attributeFilter: ['style', 'class'] });
    return () => {
      watch.disconnect();
      window.clearTimeout(timer);
      window.clearInterval(again);
    };
  }, []);
  return vars as React.CSSProperties;
}
