'use client';

import React from 'react';

export interface LogosVisualIdentityProps {
  size?: number;
  className?: string;
  customLogoUrl?: string;
  primaryColor?: string;
  accentColor?: string;
}

/**
 * الشعار الرسمي لمنظومة LOGOS Clinic — حرف لامدا (Λ) الهندسي الطبي
 * يدعم عرض الصورة المخصصة المرفوعة من الطبيب أو الشعار المتجهي عالي الدقة
 */
export function LogosVisualIdentity({
  size = 40,
  className = '',
  customLogoUrl,
  primaryColor = '#0d9488',
  accentColor = '#0284c7',
}: LogosVisualIdentityProps) {
  if (customLogoUrl) {
    return (
      <img
        src={customLogoUrl}
        alt="LOGOS Clinic Logo"
        width={size}
        height={size}
        style={{ width: size, height: size }}
        className={`shrink-0 object-cover ${className}`}
      />
    );
  }

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 120 120"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-label="LOGOS Lambda Emblem"
      className={`shrink-0 ${className}`}
    >
      <defs>
        <linearGradient
          id="logosLambdaBg"
          x1="10"
          y1="10"
          x2="110"
          y2="110"
          gradientUnits="userSpaceOnUse"
        >
          <stop offset="0%" stopColor={primaryColor} />
          <stop offset="100%" stopColor={accentColor} />
        </linearGradient>
        <linearGradient
          id="logosLambdaStroke"
          x1="30"
          y1="24"
          x2="90"
          y2="96"
          gradientUnits="userSpaceOnUse"
        >
          <stop offset="0%" stopColor="#ffffff" />
          <stop offset="100%" stopColor="#ccfbf1" />
        </linearGradient>
      </defs>

      {/* الإطار الدائري الطبي */}
      <circle cx="60" cy="60" r="56" fill="url(#logosLambdaBg)" />
      <circle
        cx="60"
        cy="60"
        r="50"
        stroke="#ffffff"
        strokeOpacity="0.22"
        strokeWidth="1.5"
      />

      {/* حرف لامدا الكبير (Λ) بتصميم هندسي دقيق */}
      <path
        d="M32 90L56.5 29C57.8 25.8 62.2 25.8 63.5 29L88 90H74.5L60 52.5L45.5 90H32Z"
        fill="url(#logosLambdaStroke)"
      />

      {/* نبضة سريرية دقيقة أسفل قوس اللامدا */}
      <path
        d="M46 77H54L57.5 69L62.5 83L66 75H74"
        stroke="#5eead4"
        strokeWidth="3.2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export default LogosVisualIdentity;
