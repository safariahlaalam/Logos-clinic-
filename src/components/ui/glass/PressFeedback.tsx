'use client';

// Press feedback for every tappable thing: it eases in slightly smaller while
// held and eases back on release, with a light haptic where the device has one.
// Uses the Web Animations API on the independent `scale` property, so it never
// fights an element's own transform or CSS transitions, and a new press
// retargets from wherever the previous one was.

import { useEffect } from 'react';
import { MOTION, prefersReducedMotion, springEasing } from '@/lib/ui/motion';

const TAPPABLE = 'button, [role="button"], [role="tab"], a[href], summary, label.glass-chip, [data-press]';
const SKIP = 'canvas, [data-no-press], input, textarea, select';

export function PressFeedback() {
  useEffect(() => {
    const release = springEasing(MOTION.spring.release);
    const supportsLinear = typeof CSS !== 'undefined' && CSS.supports('transition-timing-function', 'linear(0, 1)');
    const releaseEasing = supportsLinear ? release.easing : MOTION.ease.out;
    const held = new Map<Element, Animation>();

    const targetOf = (e: Event): HTMLElement | null => {
      const t = e.target as Element | null;
      if (!t || t.closest(SKIP)) return null;
      const el = t.closest(TAPPABLE) as HTMLElement | null;
      if (!el || el.matches(':disabled, [aria-disabled="true"]')) return null;
      return el;
    };

    const currentScale = (el: HTMLElement) => {
      const s = getComputedStyle(el).scale;
      const n = parseFloat(s);
      return Number.isFinite(n) ? n : 1;
    };

    const onDown = (e: PointerEvent) => {
      if (e.button !== 0) return;
      const el = targetOf(e);
      if (!el) return;
      if (e.pointerType === 'touch' && 'vibrate' in navigator) {
        try {
          navigator.vibrate(6);
        } catch {
          // some browsers refuse vibrate without user activation
        }
      }
      if (prefersReducedMotion()) return;
      const from = currentScale(el);
      held.get(el)?.cancel();
      const a = el.animate([{ scale: String(from) }, { scale: String(MOTION.scale.press) }], {
        duration: MOTION.duration.press,
        easing: MOTION.ease.press,
        fill: 'forwards',
      });
      held.set(el, a);
    };

    const onUp = () => {
      for (const [el, a] of held) {
        const from = currentScale(el as HTMLElement);
        a.cancel();
        const back = (el as HTMLElement).animate([{ scale: String(from) }, { scale: '1' }], {
          duration: release.duration,
          easing: releaseEasing,
        });
        back.onfinish = () => back.cancel();
      }
      held.clear();
    };

    document.addEventListener('pointerdown', onDown, { passive: true });
    document.addEventListener('pointerup', onUp, { passive: true });
    document.addEventListener('pointercancel', onUp, { passive: true });
    window.addEventListener('blur', onUp);
    return () => {
      document.removeEventListener('pointerdown', onDown);
      document.removeEventListener('pointerup', onUp);
      document.removeEventListener('pointercancel', onUp);
      window.removeEventListener('blur', onUp);
    };
  }, []);
  return null;
}
