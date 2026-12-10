// The one place where LOGOS motion is tuned. Every duration, spring and blur
// used by the glass UI comes from here, as CSS variables (--dur-*, --ease-*,
// --blur-*) injected once in the root layout, or read directly by the few
// helpers that animate from script (press feedback, count-up, view
// transitions).
//
// Target feel: soft, fluid, physical, unhurried. Things glide and settle;
// nothing snaps. Springs are close to critically damped, so they land with
// a long gentle tail and at most a hair of overshoot.

export interface Spring {
  /** Higher = faster pull towards the target. */
  stiffness: number;
  /** Higher = less bounce. Critical damping is 2 * sqrt(stiffness * mass). */
  damping: number;
  mass?: number;
}

export const MOTION = {
  duration: {
    press: 140, // ease in while held
    release: 460, // ease back on release
    fade: 420, // plain opacity fades (also the reduced-motion replacement)
    crossfade: 520, // section content: blurred to sharp
    rise: 640, // islands rising into place
    theme: 750, // theme colour change
    countUp: 950, // numbers counting to a new value
    draw: 1150, // gauge arcs and bars drawing on first display
    stagger: 45, // delay between siblings that appear together
  },
  spring: {
    glide: { stiffness: 190, damping: 26 } as Spring, // sidebar / tab pill
    settle: { stiffness: 140, damping: 24 } as Spring, // islands, chips, sheets
    dive: { stiffness: 120, damping: 22 } as Spring, // dive-in zoom
    release: { stiffness: 260, damping: 27 } as Spring, // press release
  },
  ease: {
    out: 'cubic-bezier(0.22, 1, 0.36, 1)', // long gentle landing
    inOut: 'cubic-bezier(0.65, 0, 0.35, 1)',
    press: 'cubic-bezier(0.3, 0, 0.2, 1)',
  },
  blur: {
    crossfade: 6, // px, content swap
    dive: 8, // px, peak motion blur during dive-in
    backdrop: 18, // px, glass islands
    sheet: 10, // px, backdrop behind dialogs and sheets
  },
  scale: {
    press: 0.965,
  },
} as const;

/**
 * Step response of a damped spring from 0 to 1, as a CSS linear() easing and
 * the time it takes to settle within 0.1% of the target.
 */
export function springEasing(spring: Spring, points = 48): { easing: string; duration: number } {
  const m = spring.mass ?? 1;
  const k = spring.stiffness;
  const c = spring.damping;
  const w0 = Math.sqrt(k / m);
  const zeta = c / (2 * Math.sqrt(k * m));
  const x = (t: number) => {
    if (zeta < 1) {
      const wd = w0 * Math.sqrt(1 - zeta * zeta);
      return 1 - Math.exp(-zeta * w0 * t) * (Math.cos(wd * t) + ((zeta * w0) / wd) * Math.sin(wd * t));
    }
    if (zeta === 1) return 1 - Math.exp(-w0 * t) * (1 + w0 * t);
    const r1 = -w0 * (zeta - Math.sqrt(zeta * zeta - 1));
    const r2 = -w0 * (zeta + Math.sqrt(zeta * zeta - 1));
    return 1 - (r2 * Math.exp(r1 * t) - r1 * Math.exp(r2 * t)) / (r2 - r1);
  };
  // Settle time: last moment the curve is outside the 0.1% band.
  let settle = 0;
  for (let t = 0; t < 4; t += 0.002) if (Math.abs(1 - x(t)) > 0.001) settle = t;
  settle = Math.max(settle, 0.05);
  const values: string[] = [];
  for (let i = 0; i <= points; i++) values.push((Math.round(x((settle * i) / points) * 1000) / 1000).toString());
  values[values.length - 1] = '1';
  return { easing: `linear(${values.join(', ')})`, duration: Math.round(settle * 1000) };
}

/** The CSS custom properties for the root element. */
export function motionCssText(): string {
  const d = MOTION.duration;
  const base: Record<string, string> = {
    '--dur-press': `${d.press}ms`,
    '--dur-release': `${d.release}ms`,
    '--dur-fade': `${d.fade}ms`,
    '--dur-crossfade': `${d.crossfade}ms`,
    '--dur-rise': `${d.rise}ms`,
    '--dur-theme': `${d.theme}ms`,
    '--dur-count': `${d.countUp}ms`,
    '--dur-draw': `${d.draw}ms`,
    '--dur-stagger': `${d.stagger}ms`,
    '--ease-out': MOTION.ease.out,
    '--ease-in-out': MOTION.ease.inOut,
    '--ease-press': MOTION.ease.press,
    '--blur-crossfade': `${MOTION.blur.crossfade}px`,
    '--blur-dive': `${MOTION.blur.dive}px`,
    '--blur-glass': `${MOTION.blur.backdrop}px`,
    '--blur-sheet': `${MOTION.blur.sheet}px`,
    '--scale-press': String(MOTION.scale.press),
  };
  const springs: Record<string, string> = {};
  for (const [name, spring] of Object.entries(MOTION.spring)) {
    const s = springEasing(spring);
    // Without linear() support the ease-out curve with the same duration is used.
    base[`--ease-${name}`] = MOTION.ease.out;
    base[`--dur-${name}`] = `${s.duration}ms`;
    springs[`--ease-${name}`] = s.easing;
  }
  const decl = (o: Record<string, string>) => Object.entries(o).map(([k, v]) => `${k}:${v}`).join(';');
  return `:root{${decl(base)}}@supports (transition-timing-function: linear(0, 1)){:root{${decl(springs)}}}`;
}

/** True when the user asked the system for less motion. */
export function prefersReducedMotion(): boolean {
  return typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}
