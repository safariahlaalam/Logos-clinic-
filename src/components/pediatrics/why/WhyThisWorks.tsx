'use client';

// "لماذا ينفع هذا؟": visual explainers the doctor shows the parent during the visit.
// Sharing only opens WhatsApp with a prefilled text; the doctor presses send themselves.

import React, { useState } from 'react';
import { Lightbulb, MessageCircle, Pill, Wind } from 'lucide-react';
import type { UnifiedPatient } from '@/types/clinic-platform';
import { buildWhatsAppLink } from '@/lib/clinical-calculators';
import { AntibioticTimeline, antibioticShareText } from './AntibioticTimeline';
import { SpacerExplainer, spacerShareText } from './SpacerExplainer';

type Topic = 'antibiotic' | 'spacer';

interface WhyThisWorksProps {
  isAr: boolean;
  patient: UnifiedPatient;
}

export function WhyThisWorks({ isAr, patient }: WhyThisWorksProps) {
  const [topic, setTopic] = useState<Topic>('antibiotic');
  const [courseDays, setCourseDays] = useState(7);
  const [dosesPerDay, setDosesPerDay] = useState(2);

  const topics: Array<[Topic, typeof Pill, string, string]> = [
    ['antibiotic', Pill, isAr ? 'لماذا نكمل المضاد الحيوي؟' : 'Why finish the antibiotic?', isAr ? 'الطفل يتحسن قبل أن تختفي الجراثيم' : 'Feeling better comes before germs are gone'],
    ['spacer', Wind, isAr ? 'لماذا الفاصل مع البخاخ؟' : 'Why a spacer with the inhaler?', isAr ? 'أين يذهب الدواء مع الفاصل وبدونه' : 'Where the medicine goes, with and without'],
  ];

  const shareText = topic === 'antibiotic' ? antibioticShareText(isAr, courseDays, dosesPerDay) : spacerShareText(isAr);
  const canShare = patient.whatsappConsent && Boolean(patient.phone?.trim());
  const shareHref = canShare ? buildWhatsAppLink(patient.phone, shareText) : '';

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-2">
        <Lightbulb className="h-5 w-5 text-[var(--clinic-accent)]" />
        <h3 className="text-base font-black text-[var(--clinic-ink)]">{isAr ? 'لماذا ينفع هذا؟' : 'Why this works'}</h3>
        <span className="text-xs text-[var(--clinic-secondary)]">{isAr ? '· اشرحه للأهل بالصورة' : '· explain it to the family visually'}</span>
      </div>

      <div className="grid gap-2 sm:grid-cols-2">
        {topics.map(([id, Icon, title, sub]) => (
          <button
            key={id}
            type="button"
            onClick={() => setTopic(id)}
            aria-pressed={topic === id}
            className={`flex items-start gap-3 rounded-xl border p-3 text-start transition ${
              topic === id ? 'border-[var(--clinic-accent)] bg-[var(--clinic-accent-soft)]' : 'border-[var(--clinic-border)] bg-[var(--clinic-card)] hover:bg-[var(--clinic-subtle)]'
            }`}
          >
            <Icon className="mt-0.5 h-5 w-5 shrink-0 text-[var(--clinic-accent)]" />
            <span>
              <span className="block text-sm font-black text-[var(--clinic-ink)]">{title}</span>
              <span className="block text-xs text-[var(--clinic-secondary)]">{sub}</span>
            </span>
          </button>
        ))}
      </div>

      <div className="rounded-2xl border border-[var(--clinic-border)] bg-[var(--clinic-subtle)]/40 p-4">
        {topic === 'antibiotic' ? (
          <AntibioticTimeline isAr={isAr} courseDays={courseDays} onCourseDaysChange={setCourseDays} dosesPerDay={dosesPerDay} onDosesPerDayChange={setDosesPerDay} />
        ) : (
          <SpacerExplainer isAr={isAr} />
        )}
      </div>

      <div className="flex flex-wrap items-center gap-3 rounded-xl border border-[var(--clinic-border)] bg-[var(--clinic-card)] p-3">
        {canShare ? (
          <a
            href={shareHref}
            target="_blank"
            rel="noopener noreferrer"
            className="flex items-center gap-2 rounded-xl bg-emerald-600 px-4 py-2 text-sm font-bold text-white hover:bg-emerald-700"
          >
            <MessageCircle className="h-4 w-4" />
            {isAr ? 'أرسل الملخص للأهل عبر واتساب' : 'Send summary to parent on WhatsApp'}
          </a>
        ) : (
          <span className="text-xs text-[var(--clinic-secondary)]">
            {!patient.whatsappConsent
              ? isAr ? 'الإرسال عبر واتساب متاح بعد تسجيل موافقة الأهل في ملف المريض.' : 'WhatsApp sharing is available once parent consent is recorded on the patient file.'
              : isAr ? 'لا يوجد رقم هاتف في ملف المريض.' : 'No phone number on the patient file.'}
          </span>
        )}
        <span className="text-[11px] text-[var(--clinic-secondary)]">
          {isAr ? 'يفتح واتساب بنص جاهز، وأنت من يضغط إرسال.' : 'Opens WhatsApp with the text ready; you press send.'}
        </span>
      </div>
    </div>
  );
}
