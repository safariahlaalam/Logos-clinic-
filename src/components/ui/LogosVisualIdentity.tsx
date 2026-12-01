'use client';

import React from 'react';

// ============================================================================
// 1. شعار الهوية البصرية المميز (Logos Clinic Brand Mark)
// ============================================================================
interface LogosBrandMarkProps {
  clinicName?: string;
  specialtyName?: string;
  accentHex?: string;
  compact?: boolean;
}

export function LogosBrandMark({
  clinicName = 'Logos Clinic',
  specialtyName,
  accentHex = '#0F766E',
  compact = false,
}: LogosBrandMarkProps) {
  return (
    <div className="flex items-center gap-3 select-none">
      {/* أيقونة الشعار الهندسية: درع طبي + نبضة حيوية دقيقة */}
      <div
        className="relative flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl border border-slate-200/80 bg-white shadow-xs"
        style={{
          boxShadow: `0 4px 12px -2px ${accentHex}22`,
        }}
      >
        <svg
          width="24"
          height="24"
          viewBox="0 0 28 28"
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
        >
          {/* خلفية ناعمة بلون الهوية */}
          <rect
            x="3"
            y="3"
            width="22"
            height="22"
            rx="7"
            fill={accentHex}
            fillOpacity="0.12"
          />
          {/* الصليب الطبي الدقيق */}
          <path
            d="M14 7.5V20.5M7.5 14H20.5"
            stroke={accentHex}
            strokeWidth="2.2"
            strokeLinecap="round"
          />
          {/* خط النبضة الحيوية في المنتصف */}
          <path
            d="M6.5 14H10.5L12.2 10.8L15.4 17.2L17.2 14H21.5"
            stroke="#0F172A"
            strokeWidth="1.75"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      </div>

      {!compact && (
        <div className="min-w-0">
          <div className="flex items-center gap-1.5">
            <span className="truncate text-sm font-black tracking-tight text-slate-900">
              {clinicName}
            </span>
            <span
              className="h-1.5 w-1.5 shrink-0 rounded-full"
              style={{ backgroundColor: accentHex }}
            />
          </div>
          {specialtyName && (
            <p className="truncate text-[11px] font-medium text-slate-500">
              {specialtyName}
            </p>
          )}
        </div>
      )}
    </div>
  );
}

// ============================================================================
// 2. مجموعة الأيقونات المخصصة بأسلوب Minimal Duotone (مميزة وسهلة التذكر)
// ============================================================================
export type ClinicToolIconId =
  | 'consultation'
  | 'anatomy_3d'
  | 'prescription'
  | 'orders_lab'
  | 'gallery_ba'
  | 'calculators'
  | 'templates'
  | 'reports_a4'
  | 'history_emr'
  | 'specialty_switch'
  | 'settings';

interface ClinicGlyphProps {
  id: ClinicToolIconId;
  active?: boolean;
  accentHex?: string;
  size?: number;
}

export function ClinicGlyph({
  id,
  active = false,
  accentHex = '#0F766E',
  size = 20,
}: ClinicGlyphProps) {
  const strokeColor = active ? accentHex : '#334155';
  const fillOpacity = active ? 0.18 : 0.08;

  switch (id) {
    case 'consultation':
      return (
        <svg width={size} height={size} viewBox="0 0 24 24" fill="none">
          <rect
            x="3"
            y="4"
            width="18"
            height="16"
            rx="4"
            fill={accentHex}
            fillOpacity={fillOpacity}
            stroke={strokeColor}
            strokeWidth="1.75"
          />
          <path
            d="M8 9.5H16M8 13.5H13"
            stroke={strokeColor}
            strokeWidth="1.75"
            strokeLinecap="round"
          />
          <circle cx="16.5" cy="14.5" r="1.5" fill={accentHex} />
        </svg>
      );

    case 'anatomy_3d':
      return (
        <svg width={size} height={size} viewBox="0 0 24 24" fill="none">
          <path
            d="M12 3L19.5 7.3V16.7L12 21L4.5 16.7V7.3L12 3Z"
            fill={accentHex}
            fillOpacity={fillOpacity}
            stroke={strokeColor}
            strokeWidth="1.75"
            strokeLinejoin="round"
          />
          <path
            d="M12 12L19.5 7.5M12 12V21M12 12L4.5 7.5"
            stroke={strokeColor}
            strokeWidth="1.6"
            strokeLinecap="round"
          />
        </svg>
      );

    case 'prescription':
      return (
        <svg width={size} height={size} viewBox="0 0 24 24" fill="none">
          <rect
            x="4"
            y="3"
            width="16"
            height="18"
            rx="4"
            fill={accentHex}
            fillOpacity={fillOpacity}
            stroke={strokeColor}
            strokeWidth="1.75"
          />
          <path
            d="M8.5 13V7.5H11.5C12.6 7.5 13.5 8.3 13.5 9.4C13.5 10.5 12.6 11.3 11.5 11.3H8.5M11.5 11.3L15.5 16.5M15.5 12.5L11.8 16.5"
            stroke={strokeColor}
            strokeWidth="1.7"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      );

    case 'orders_lab':
      return (
        <svg width={size} height={size} viewBox="0 0 24 24" fill="none">
          <path
            d="M9 3H15M10 3V8.5L5.5 17.2C4.8 18.5 5.8 20 7.3 20H16.7C18.2 20 19.2 18.5 18.5 17.2L14 8.5V3"
            fill={accentHex}
            fillOpacity={fillOpacity}
            stroke={strokeColor}
            strokeWidth="1.75"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <path
            d="M7.5 14.5H16.5"
            stroke={accentHex}
            strokeWidth="1.75"
            strokeLinecap="round"
          />
        </svg>
      );

    case 'gallery_ba':
      return (
        <svg width={size} height={size} viewBox="0 0 24 24" fill="none">
          <rect
            x="3"
            y="4"
            width="18"
            height="16"
            rx="4"
            fill={accentHex}
            fillOpacity={fillOpacity}
            stroke={strokeColor}
            strokeWidth="1.75"
          />
          <path
            d="M12 4V20"
            stroke={accentHex}
            strokeWidth="1.75"
            strokeDasharray="2 2"
          />
          <circle cx="8" cy="10" r="1.4" fill={strokeColor} />
          <circle cx="16" cy="10" r="1.4" fill={accentHex} />
        </svg>
      );

    case 'calculators':
      return (
        <svg width={size} height={size} viewBox="0 0 24 24" fill="none">
          <rect
            x="4"
            y="3"
            width="16"
            height="18"
            rx="4"
            fill={accentHex}
            fillOpacity={fillOpacity}
            stroke={strokeColor}
            strokeWidth="1.75"
          />
          <rect
            x="7.5"
            y="6.5"
            width="9"
            height="3.5"
            rx="1.2"
            stroke={strokeColor}
            strokeWidth="1.5"
          />
          <circle cx="8.5" cy="13.5" r="1" fill={strokeColor} />
          <circle cx="12" cy="13.5" r="1" fill={strokeColor} />
          <circle cx="15.5" cy="13.5" r="1" fill={accentHex} />
          <circle cx="8.5" cy="17" r="1" fill={strokeColor} />
          <circle cx="12" cy="17" r="1" fill={strokeColor} />
          <circle cx="15.5" cy="17" r="1" fill={accentHex} />
        </svg>
      );

    case 'templates':
      return (
        <svg width={size} height={size} viewBox="0 0 24 24" fill="none">
          <rect
            x="3.5"
            y="4"
            width="7"
            height="7"
            rx="2"
            fill={accentHex}
            fillOpacity={fillOpacity}
            stroke={strokeColor}
            strokeWidth="1.75"
          />
          <rect
            x="13.5"
            y="4"
            width="7"
            height="7"
            rx="2"
            stroke={strokeColor}
            strokeWidth="1.75"
          />
          <rect
            x="3.5"
            y="13.5"
            width="7"
            height="7"
            rx="2"
            stroke={strokeColor}
            strokeWidth="1.75"
          />
          <rect
            x="13.5"
            y="13.5"
            width="7"
            height="7"
            rx="2"
            fill={accentHex}
            fillOpacity={fillOpacity}
            stroke={accentHex}
            strokeWidth="1.75"
          />
        </svg>
      );

    case 'reports_a4':
      return (
        <svg width={size} height={size} viewBox="0 0 24 24" fill="none">
          <path
            d="M7 3H14L18.5 7.5V19C18.5 20.1 17.6 21 16.5 21H7C5.9 21 5 20.1 5 19V5C5 3.9 5.9 3 7 3Z"
            fill={accentHex}
            fillOpacity={fillOpacity}
            stroke={strokeColor}
            strokeWidth="1.75"
            strokeLinejoin="round"
          />
          <path
            d="M8.5 12H15M8.5 15.5H13"
            stroke={strokeColor}
            strokeWidth="1.75"
            strokeLinecap="round"
          />
        </svg>
      );

    case 'history_emr':
      return (
        <svg width={size} height={size} viewBox="0 0 24 24" fill="none">
          <circle
            cx="12"
            cy="12"
            r="8.5"
            fill={accentHex}
            fillOpacity={fillOpacity}
            stroke={strokeColor}
            strokeWidth="1.75"
          />
          <path
            d="M12 7.5V12L15 14"
            stroke={strokeColor}
            strokeWidth="1.75"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      );

    case 'specialty_switch':
      return (
        <svg width={size} height={size} viewBox="0 0 24 24" fill="none">
          <circle
            cx="12"
            cy="12"
            r="8.5"
            fill={accentHex}
            fillOpacity={fillOpacity}
            stroke={strokeColor}
            strokeWidth="1.75"
          />
          <path
            d="M12 8.5V15.5M8.5 12H15.5"
            stroke={accentHex}
            strokeWidth="1.9"
            strokeLinecap="round"
          />
        </svg>
      );

    case 'settings':
    default:
      return (
        <svg width={size} height={size} viewBox="0 0 24 24" fill="none">
          <circle
            cx="12"
            cy="12"
            r="3"
            fill={accentHex}
            fillOpacity={fillOpacity}
            stroke={strokeColor}
            strokeWidth="1.75"
          />
          <path
            d="M12 3.5V5.5M12 18.5V20.5M3.5 12H5.5M18.5 12H20.5M6 6L7.4 7.4M16.6 16.6L18 18M18 6L16.6 7.4M7.4 16.6L6 18"
            stroke={strokeColor}
            strokeWidth="1.75"
            strokeLinecap="round"
          />
        </svg>
      );
  }
}

// ============================================================================
// 3. شريط الأدوات الجانبي غير المكدس (Minimal Command Rail)
// ============================================================================
export interface CommandRailItem {
  id: string;
  icon: ClinicToolIconId;
  label: string;
  badge?: string | number;
  onClick: () => void;
  active?: boolean;
}

interface MinimalCommandRailProps {
  primaryItems: CommandRailItem[];
  utilityItems: CommandRailItem[];
  accentHex?: string;
}

export function MinimalCommandRail({
  primaryItems,
  utilityItems,
  accentHex = '#0F766E',
}: MinimalCommandRailProps) {
  return (
    <aside
      dir="rtl"
      className="no-print flex flex-row items-center justify-between gap-2 rounded-2xl border border-slate-200/85 bg-white/95 p-2 shadow-xs backdrop-blur-xs lg:w-16 lg:flex-col lg:py-3"
    >
      {/* مجموعة الأدوات السريرية الأساسية */}
      <div className="flex flex-row items-center gap-1.5 overflow-x-auto lg:flex-col">
        {primaryItems.map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={item.onClick}
            title={item.label}
            className={`group relative flex h-11 w-11 shrink-0 items-center justify-center rounded-xl transition-all ${
              item.active
                ? 'bg-slate-900/5 shadow-2xs ring-1 ring-slate-200'
                : 'hover:bg-slate-100/80'
            }`}
          >
            {/* مؤشر النشاط الجانبي الدقيق */}
            {item.active && (
              <span
                className="absolute right-0 hidden h-5 w-1 rounded-l-full lg:block"
                style={{ backgroundColor: accentHex }}
              />
            )}

            <ClinicGlyph
              id={item.icon}
              active={item.active}
              accentHex={accentHex}
              size={20}
            />

            {item.badge !== undefined && Number(item.badge) > 0 && (
              <span
                className="absolute -top-1 -left-1 flex h-4 min-w-4 items-center justify-center rounded-full px-1 text-[9px] font-extrabold text-white"
                style={{ backgroundColor: accentHex }}
              >
                {item.badge}
              </span>
            )}

            {/* تلميح عائم نظيف عند التمرير */}
            <span className="pointer-events-none absolute right-14 z-50 hidden whitespace-nowrap rounded-lg bg-slate-900 px-2.5 py-1 text-[11px] font-bold text-white opacity-0 shadow-md transition-opacity group-hover:opacity-100 lg:block">
              {item.label}
            </span>
          </button>
        ))}
      </div>

      {/* فاصل شعري */}
      <div className="hidden h-px w-7 bg-slate-200/80 lg:block" />

      {/* مجموعة الأدوات المساعدة (السجل، الاختصاص، الإعدادات) */}
      <div className="flex flex-row items-center gap-1.5 lg:flex-col">
        {utilityItems.map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={item.onClick}
            title={item.label}
            className={`group relative flex h-10 w-10 shrink-0 items-center justify-center rounded-xl transition-all ${
              item.active
                ? 'bg-slate-100 ring-1 ring-slate-200'
                : 'hover:bg-slate-100/80'
            }`}
          >
            <ClinicGlyph
              id={item.icon}
              active={item.active}
              accentHex={accentHex}
              size={19}
            />

            <span className="pointer-events-none absolute right-14 z-50 hidden whitespace-nowrap rounded-lg bg-slate-900 px-2.5 py-1 text-[11px] font-bold text-white opacity-0 shadow-md transition-opacity group-hover:opacity-100 lg:block">
              {item.label}
            </span>
          </button>
        ))}
      </div>
    </aside>
  );
}
