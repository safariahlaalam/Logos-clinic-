'use client';

import React, { useId } from 'react';

/** Serif capital lambda (Λ): thin left stroke, heavy right stroke, bracket feet. viewBox 0 0 200 200. */
export const LOGOS_LAMBDA_PATH =
  'M97 66 L104 66 L125 128 L137 128 L137 133 L108 133 L108 128 L114 128 L97.1 78.1 L77 128 L84 128 L84 133 L63 133 L63 128 L72 128 Z';

export interface LogosMarkProps {
  size?: number;
  className?: string;
  /** Plays the opening: the ring draws itself, then the lambda resolves out of a soft blur. */
  animated?: boolean;
  title?: string;
}

/**
 * The one LOGOS mark: a black disc, a glowing white ring and a serif Λ.
 * Pure SVG so it renders the same on screen, in print and as the app icon (public/icon.svg).
 */
export function LogosMark({ size = 44, className = '', animated = false, title = 'LOGOS Clinic' }: LogosMarkProps) {
  const glowId = useId();
  return (
    <svg
      viewBox="0 0 200 200"
      width={size}
      height={size}
      role="img"
      aria-label={title}
      className={`logos-mark shrink-0 overflow-visible ${animated ? 'logos-mark--animated' : ''} ${className}`}
    >
      <defs>
        <filter id={glowId} x="-30%" y="-30%" width="160%" height="160%">
          <feGaussianBlur stdDeviation="4" result="glow" />
          <feMerge>
            <feMergeNode in="glow" />
            <feMergeNode in="SourceGraphic" />
          </feMerge>
        </filter>
      </defs>
      <circle cx="100" cy="100" r="98" fill="#030303" />
      <circle
        className="logos-mark__ring"
        cx="100"
        cy="100"
        r="78"
        fill="none"
        stroke="#fff"
        strokeWidth="5.5"
        pathLength={1}
        transform="rotate(-90 100 100)"
        filter={`url(#${glowId})`}
      />
      <path className="logos-mark__lambda" d={LOGOS_LAMBDA_PATH} fill="#fff" />
    </svg>
  );
}

export default LogosMark;
