// Screen-level motion helpers built on the browser's View Transitions API.
// Browsers without it simply apply the change; the styles for each kind of
// transition live in src/styles/glass-ui.css and read timings from motion.ts.

import { flushSync } from 'react-dom';

type StartViewTransition = (cb: () => void) => { finished: Promise<void> };

function starter(): StartViewTransition | null {
  if (typeof document === 'undefined') return null;
  const start = (document as Document & { startViewTransition?: StartViewTransition }).startViewTransition;
  return typeof start === 'function' ? start.bind(document) : null;
}

/** Content cross-fade: the old view blurs out while the new one sharpens in. */
export function crossFade(update: () => void): void {
  const start = starter();
  if (!start) return update();
  start(() => flushSync(update));
}

/**
 * Dive-in: the tapped element grows into the view that replaces it, the rest
 * makes way. Call with the same element-name on the way back to reverse it.
 */
export function diveIn(from: HTMLElement | null, update: () => void): void {
  const start = starter();
  if (!start || !from) return update();
  const root = document.documentElement;
  from.style.viewTransitionName = 'logos-dive';
  root.classList.add('is-diving');
  const t = start(() => {
    from.style.viewTransitionName = '';
    flushSync(update);
    document.querySelector<HTMLElement>('[data-dive-target]')?.style.setProperty('view-transition-name', 'logos-dive');
  });
  t.finished.finally(() => {
    root.classList.remove('is-diving');
    document.querySelector<HTMLElement>('[data-dive-target]')?.style.removeProperty('view-transition-name');
  });
}
