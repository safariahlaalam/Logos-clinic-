"use client";

import React from "react";

interface LogosVisualIdentityProps {
  size?: number;
  className?: string;
}

export function LogosVisualIdentity({
  size = 48,
  className = "",
}: LogosVisualIdentityProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 200 200"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-label="LOGOS"
      className={`shrink-0 select-none ${className}`}
    >
      <circle
        cx="100"
        cy="100"
        r="92"
        fill="#000000"
        stroke="#FFFFFF"
        strokeWidth="6"
      />
      <path
        d="M 95.5 57 L 104.5 57 L 128.8 132.2 C 129.5 134.3 131.2 135.2 136.5 135.4 L 136.5 138 L 111.5 138 L 111.5 135.4 C 116.5 135.2 118.2 134.3 117.5 132.2 L 98.3 71.5 L 79.5 132.2 C 78.8 134.3 80.5 135.2 86.5 135.4 L 86.5 138 L 63.5 138 L 63.5 135.4 C 68.8 135.2 70.5 134.3 71.2 132.2 Z"
        fill="#FFFFFF"
      />
    </svg>
  );
}

export default LogosVisualIdentity;
