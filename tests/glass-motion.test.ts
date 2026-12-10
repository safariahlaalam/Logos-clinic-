import { describe, expect, it } from 'vitest';
import { MOTION, motionCssText, springEasing } from '@/lib/ui/motion';

describe('glass motion config', () => {
  it('turns every spring into a soft curve that lands on 1 with little overshoot', () => {
    for (const spring of Object.values(MOTION.spring)) {
      const { easing, duration } = springEasing(spring);
      const values = easing.slice('linear('.length, -1).split(',').map(Number);
      expect(values[0]).toBe(0);
      expect(values[values.length - 1]).toBe(1);
      expect(Math.max(...values)).toBeLessThanOrEqual(1.03);
      expect(duration).toBeGreaterThan(300);
      expect(duration).toBeLessThan(1200);
    }
  });

  it('exposes the timings as CSS variables with a fallback for older browsers', () => {
    const css = motionCssText();
    for (const name of ['--dur-press', '--dur-crossfade', '--dur-theme', '--ease-glide', '--dur-glide', '--blur-glass']) {
      expect(css).toContain(`${name}:`);
    }
    expect(css).toContain('@supports (transition-timing-function: linear(0, 1))');
  });
});
