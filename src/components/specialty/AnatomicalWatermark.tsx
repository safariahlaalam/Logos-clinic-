'use client';

import React from 'react';
import { SpecialtyId } from '@/types/logos';
import { SPECIALTIES_CONFIG } from '@/config/specialties';

interface AnatomicalWatermarkProps {
  specialtyId: SpecialtyId;
  opacity?: number;
  className?: string;
}

export function AnatomicalWatermark({
  specialtyId,
  opacity = 0.055,
  className = '',
}: AnatomicalWatermarkProps) {
  const spec = SPECIALTIES_CONFIG[specialtyId] || SPECIALTIES_CONFIG.general_surgery;
  const strokeColor = spec.accentColor || '#0D9488';

  const renderSpecialtyArtwork = () => {
    switch (specialtyId) {
      case 'cardiology':
      case 'cardiothoracic_surgery':
        // رسم قلب تشريحي مع نبضة ECG
        return (
          <g stroke={strokeColor} strokeWidth="2.5" fill="none" strokeLinecap="round" strokeLinejoin="round">
            <path d="M120 205 C120 205 45 155 45 95 C45 65 68 45 92 45 C108 45 116 55 120 65 C124 55 132 45 148 45 C172 45 195 65 195 95 C195 155 120 205 120 205 Z" />
            <path d="M98 45 L98 24 M112 48 L112 20 C112 14 132 14 132 24 L132 46" />
            <polyline points="55,115 88,115 98,92 110,142 122,82 134,126 144,115 185,115" />
          </g>
        );

      case 'dentistry':
        // رسم سن تشريحي بجذوره
        return (
          <g stroke={strokeColor} strokeWidth="2.5" fill="none" strokeLinecap="round" strokeLinejoin="round">
            <path d="M72 52 C55 52 46 72 52 102 C58 132 68 192 84 195 C96 197 104 148 120 148 C136 148 144 197 156 195 C172 192 182 132 188 102 C194 72 185 52 168 52 C152 52 138 62 120 62 C102 62 88 52 72 52 Z" />
            <path d="M84 74 C98 84 142 84 156 74" />
          </g>
        );

      case 'ophthalmology':
        // رسم عين تشريحية بالقزحية والعدسة
        return (
          <g stroke={strokeColor} strokeWidth="2.5" fill="none" strokeLinecap="round" strokeLinejoin="round">
            <path d="M28 120 C58 68 182 68 212 120 C182 172 58 172 28 120 Z" />
            <circle cx="120" cy="120" r="36" />
            <circle cx="120" cy="120" r="14" />
            <path d="M45 92 L35 80 M120 74 L120 58 M195 92 L205 80" />
          </g>
        );

      case 'neurology':
      case 'neurosurgery':
        // رسم دماغ وعمود فقري
        return (
          <g stroke={strokeColor} strokeWidth="2.5" fill="none" strokeLinecap="round" strokeLinejoin="round">
            <path d="M118 42 C82 42 56 68 58 102 C50 112 52 132 66 142 C72 162 94 170 118 166 Z" />
            <path d="M122 42 C158 42 184 68 182 102 C190 112 188 132 174 142 C168 162 146 170 122 166 Z" />
            <path d="M78 88 C92 84 102 94 96 108 M162 88 C148 84 138 94 144 108 M82 126 C96 122 108 132 104 144 M158 126 C144 122 132 132 136 144" />
            <line x1="120" y1="168" x2="120" y2="212" />
          </g>
        );

      case 'pediatrics':
        // رمز رعاية الطفل والنمو
        return (
          <g stroke={strokeColor} strokeWidth="2.5" fill="none" strokeLinecap="round" strokeLinejoin="round">
            <circle cx="120" cy="76" r="28" />
            <path d="M76 178 C76 136 164 136 164 178" />
            <path d="M120 34 C126 42 114 48 120 54" />
            <path d="M92 196 L148 196" />
          </g>
        );

      case 'dermatology':
      case 'plastic_surgery':
        // ملامح الوجه التجميلية وطبقات البشرة
        return (
          <g stroke={strokeColor} strokeWidth="2.5" fill="none" strokeLinecap="round" strokeLinejoin="round">
            <path d="M74 44 C64 84 68 134 92 170 C104 188 114 196 120 196 C126 196 136 188 148 170 C172 134 176 84 166 44" />
            <path d="M88 104 Q102 96 112 104 M128 104 Q138 96 152 104" />
            <path d="M120 106 L116 134 L125 136" />
            <path d="M102 158 Q120 168 138 158" />
          </g>
        );

      case 'orthopedics':
      case 'rheumatology':
        // مفصل وعظام
        return (
          <g stroke={strokeColor} strokeWidth="2.5" fill="none" strokeLinecap="round" strokeLinejoin="round">
            <path d="M104 34 L104 88 C90 92 86 108 102 114 L138 114 C154 108 150 92 136 88 L136 34" />
            <path d="M104 206 L104 152 C90 148 86 132 102 126 L138 126 C154 132 150 148 136 152 L136 206" />
            <line x1="94" y1="120" x2="146" y2="120" strokeDasharray="5 5" />
          </g>
        );

      case 'ent':
        // الأنف والأذن والحنجرة
        return (
          <g stroke={strokeColor} strokeWidth="2.5" fill="none" strokeLinecap="round" strokeLinejoin="round">
            <path d="M148 64 C172 64 186 86 182 116 C178 142 162 164 148 164 C138 164 136 150 144 140" />
            <path d="M96 54 L84 128 L108 134" />
            <path d="M102 152 L102 198" />
          </g>
        );

      case 'urology':
      case 'nephrology':
        // الكليتان والحالبان
        return (
          <g stroke={strokeColor} strokeWidth="2.5" fill="none" strokeLinecap="round" strokeLinejoin="round">
            <path d="M88 64 C56 64 46 116 74 142 C88 154 102 138 94 118 C88 106 88 94 94 82 C102 68 96 64 88 64 Z" />
            <path d="M152 64 C184 64 194 116 166 142 C152 154 138 138 146 118 C152 106 152 94 146 82 C138 68 144 64 152 64 Z" />
            <path d="M94 112 L106 196 M146 112 L134 196" />
          </g>
        );

      case 'obstetrics_gynecology':
        // الرحم والمبيضان
        return (
          <g stroke={strokeColor} strokeWidth="2.5" fill="none" strokeLinecap="round" strokeLinejoin="round">
            <path d="M88 86 C88 68 152 68 152 86 L138 148 C134 164 106 164 102 148 Z" />
            <path d="M88 82 C66 74 52 84 48 98 M152 82 C174 74 188 84 192 98" />
            <circle cx="52" cy="112" r="12" />
            <circle cx="188" cy="112" r="12" />
            <line x1="120" y1="160" x2="120" y2="196" />
          </g>
        );

      case 'pulmonology':
        // الرئتان والقصبة الهوائية
        return (
          <g stroke={strokeColor} strokeWidth="2.5" fill="none" strokeLinecap="round" strokeLinejoin="round">
            <line x1="120" y1="42" x2="120" y2="104" />
            <path d="M120 96 L94 118 M120 96 L146 118" />
            <path d="M108 74 C76 74 54 118 54 166 C54 184 74 188 108 178 Z" />
            <path d="M132 74 C164 74 186 118 186 166 C186 184 166 188 132 178 Z" />
          </g>
        );

      case 'gastroenterology':
      case 'general_surgery':
      case 'internal_medicine':
      case 'endocrinology':
      case 'psychiatry':
      default:
        // الصليب الطبي والصولجان التشريحي
        return (
          <g stroke={strokeColor} strokeWidth="2.5" fill="none" strokeLinecap="round" strokeLinejoin="round">
            <path d="M102 44 H138 V102 H196 V138 H138 V196 H102 V138 H44 V102 H102 Z" />
            <circle cx="120" cy="120" r="22" />
          </g>
        );
    }
  };

  return (
    <div
      aria-hidden="true"
      className={`pointer-events-none select-none overflow-hidden flex items-center justify-center ${className}`}
    >
      <svg
        viewBox="0 0 240 240"
        style={{ opacity }}
        className="h-[340px] w-[340px] sm:h-[420px] sm:w-[420px] transition-all duration-500"
      >
        {renderSpecialtyArtwork()}
      </svg>
    </div>
  );
}
