'use client';

// A number that counts to its new value instead of jumping. Tabular figures
// keep the width steady while it moves; a new value mid-count retargets from
// wherever the count is. Reduced motion shows the value straight away.

import React, { useEffect, useRef, useState } from 'react';
import { MOTION, prefersReducedMotion } from '@/lib/ui/motion';

const easeOut = (t: number) => 1 - Math.pow(1 - t, 4);

export function useCountUp(target: number, duration: number = MOTION.duration.countUp): number {
  const [shown, setShown] = useState(target);
  const shownRef = useRef(target);
  const first = useRef(true);

  useEffect(() => {
    if (!Number.isFinite(target)) return;
    // First display counts up from zero; later changes count from the current value.
    const from = first.current ? 0 : shownRef.current;
    first.current = false;
    if (prefersReducedMotion() || from === target) {
      shownRef.current = target;
      setShown(target);
      return;
    }
    let raf = 0;
    const start = performance.now();
    const tick = (now: number) => {
      const p = Math.min(1, (now - start) / duration);
      const v = from + (target - from) * easeOut(p);
      shownRef.current = v;
      setShown(v);
      if (p < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [target, duration]);

  return shown;
}

export function CountUp({
  value,
  format = (n) => Math.round(n).toLocaleString('en-US'),
  className = '',
}: {
  value: number;
  format?: (n: number) => string;
  className?: string;
}) {
  const shown = useCountUp(value);
  return (
    <span className={`num ${className}`} dir="ltr">
      {format(shown)}
    </span>
  );
}

/**
 * Animates the leading number inside a display string such as "1,250 IQD",
 * "12%" or "3 / 8". Strings without a number are returned unchanged.
 */
export function CountUpText({ text }: { text: string }) {
  const m = /^(\D*?)(-?\d[\d,]*(?:\.\d+)?)([\s\S]*)$/.exec(text);
  const target = m ? Number(m[2].replace(/,/g, '')) : NaN;
  const decimals = m && m[2].includes('.') ? m[2].split('.')[1].length : 0;
  const shown = useCountUp(Number.isFinite(target) ? target : 0);
  if (!m || !Number.isFinite(target)) return <>{text}</>;
  const body = shown.toLocaleString('en-US', { minimumFractionDigits: decimals, maximumFractionDigits: decimals });
  return (
    <>
      {m[1]}
      {m[2].includes(',') || Math.abs(target) >= 1000 ? body : body.replace(/,/g, '')}
      {m[3]}
    </>
  );
}
