'use client';

import React, { useState } from 'react';
import {
  ClipboardList,
  Stethoscope,
  Box,
  FileCheck2,
  FlaskConical,
  Pill,
  Send,
  Mic,
} from 'lucide-react';
import { SpecialtyId } from '@/types/logos';

export type ConsultationStageId =
  | 'history'
  | 'examination'
  | 'anatomy_3d'
  | 'diagnosis'
  | 'diagnostics'
  | 'prescription'
  | 'referral';

interface ConsultationStageDockProps {
  activeStage: ConsultationStageId;
  onSelectStage: (stage: ConsultationStageId) => void;
  specialtyId: SpecialtyId;
  onOpenAiVoiceModal: () => void;
}

export function ConsultationStageDock({
  activeStage,
  onSelectStage,
  specialtyId,
  onOpenAiVoiceModal,
}: ConsultationStageDockProps) {
  const [hoveredId, setHoveredId] = useState<string | null>(null);
  const isPediatrics = specialtyId === 'pediatrics';

  const stages: Array<{
    id: ConsultationStageId;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
  }> = [
    { id: 'history', label: 'History', icon: ClipboardList },
    { id: 'examination', label: 'Examination', icon: Stethoscope },
    {
      id: 'anatomy_3d',
      label: isPediatrics
        ? '3D Anatomy / أشكال توضيحية للأطفال'
        : '3D Anatomy',
      icon: Box,
    },
    { id: 'diagnosis', label: 'Diagnosis', icon: FileCheck2 },
    { id: 'diagnostics', label: 'Labs & Imaging', icon: FlaskConical },
    { id: 'prescription', label: 'Prescription (Rx)', icon: Pill },
    { id: 'referral', label: 'Referral (تحويل)', icon: Send },
  ];

  return (
    <div className="flex flex-wrap items-center justify-center gap-3 rounded-2xl border border-clinic-border bg-clinic-card/95 px-4 py-3 shadow-clinical backdrop-blur-md">
      <div className="flex items-end gap-2 sm:gap-3">
        {stages.map((item) => {
          const Icon = item.icon;
          const isActive = activeStage === item.id;
          const isHovered = hoveredId === item.id;

          return (
            <button
              key={item.id}
              type="button"
              onMouseEnter={() => setHoveredId(item.id)}
              onMouseLeave={() => setHoveredId(null)}
              onClick={() => onSelectStage(item.id)}
              className={`group relative flex flex-col items-center justify-center rounded-2xl border px-3 py-2.5 transition-all duration-200 ease-out ${
                isHovered ? 'z-20 -translate-y-1.5 scale-125 shadow-xl' : 'scale-100'
              } ${
                isActive
                  ? 'logos-btn-primary border-transparent shadow-md'
                  : 'border-clinic-border bg-clinic-subtle/70 text-clinic-secondary hover:border-teal-500/50 hover:text-clinic-ink'
              }`}
            >
              <Icon className="h-5 w-5" />
              <span
                className={`mt-1 whitespace-nowrap text-[10px] font-extrabold transition-all duration-150 ${
                  isHovered || isActive
                    ? 'max-w-[220px] opacity-100'
                    : 'max-w-0 overflow-hidden opacity-0 sm:max-w-[90px] sm:opacity-80'
                }`}
              >
                {item.label}
              </span>
            </button>
          );
        })}
      </div>

      {/* أيقونة الإدخال الصوتي المتكامل بالـ AI */}
      <div className="h-7 w-px bg-clinic-border" />
      <button
        type="button"
        onMouseEnter={() => setHoveredId('ai_voice')}
        onMouseLeave={() => setHoveredId(null)}
        onClick={onOpenAiVoiceModal}
        className={`flex flex-col items-center justify-center rounded-2xl border border-emerald-500/40 bg-emerald-500/10 px-3.5 py-2.5 text-emerald-700 transition-all duration-200 dark:text-emerald-300 ${
          hoveredId === 'ai_voice'
            ? '-translate-y-1.5 scale-125 bg-emerald-600 text-white shadow-xl'
            : ''
        }`}
      >
        <Mic className="h-5 w-5" />
        <span className="mt-1 whitespace-nowrap text-[10px] font-extrabold">
          AI Scribe الشامل
        </span>
      </button>
    </div>
  );
}
