// Screen-level motion helpers built on the browser's View Transitions API.
// Browsers without it simply apply the change; the styles for each kind of
// transition live in src/styles/glass-ui.css and read timings from motion.ts.

import { flushSync } from 'react-dom';

interface ViewTransitionHandle {
  ready: Promise<void>;
  finished: Promise<void>;
  updateCallbackDone: Promise<void>;
}
type StartViewTransition = (cb: () => void) => ViewTransitionHandle;

/** A skipped transition (hidden tab, a newer one) rejects its promises: that is not an error. */
function quiet(t: ViewTransitionHandle): ViewTransitionHandle {
  for (const p of [t.ready, t.finished, t.updateCallbackDone]) p.catch(() => undefined);
  return t;
}

// True while a transition's update runs, so a state change it triggers (for
// example the section change behind a dive-in) does not start a second one.
let updating = false;
const run = (update: () => void) => {
  updating = true;
  try {
    flushSync(update);
  } finally {
    updating = false;
  }
};

function starter(): StartViewTransition | null {
  if (updating) return null;
  if (typeof document === 'undefined' || document.visibilityState !== 'visible') return null;
  const start = (document as Document & { startViewTransition?: StartViewTransition }).startViewTransition;
  return typeof start === 'function' ? start.bind(document) : null;
}

/** Content cross-fade: the old view blurs out while the new one sharpens in. */
export function crossFade(update: () => void): void {
  const start = starter();
  if (!start) return update();
  quiet(start(() => run(update)));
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
  const t = quiet(start(() => {
    from.style.viewTransitionName = '';
    run(update);
    document.querySelector<HTMLElement>('[data-dive-target]')?.style.setProperty('view-transition-name', 'logos-dive');
  }));
  void t.finished.catch(() => undefined).finally(() => {
    root.classList.remove('is-diving');
    document.querySelector<HTMLElement>('[data-dive-target]')?.style.removeProperty('view-transition-name');
  });
}
