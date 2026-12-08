'use client';

import { useState } from 'react';
import { AlertOctagon, AlertTriangle, CheckCircle2, ChevronDown, ChevronUp, Info, MinusCircle } from 'lucide-react';
import { POINT_LABEL, type Certainty, type PreRxReview, type ReviewFinding, type ReviewTier } from '@/lib/clinical/pre-rx-review';

interface Props {
  isAr: boolean;
  review: PreRxReview;
  acks: Record<string, string>;
  onAck: (findingId: string, reason: string) => void;
  showAllergyConfirm: boolean;
  noKnownAllergies: boolean;
  onNoKnownAllergies: (v: boolean) => void;
}

const TIER_TEXT: Record<ReviewTier, [string, string, string, string]> = {
  critical: ['حرجة', 'Critical', 'اكتب سبب المتابعة لكل ملاحظة حرجة قبل التوقيع.', 'Write a reason to continue for each critical finding before signing.'],
  important: ['مهمة', 'Important', 'راجعها قبل التوقيع.', 'Review before signing.'],
  optional: ['اختيارية', 'Optional', 'للاكتمال فقط.', 'For completeness only.'],
};

const CERTAINTY: Record<Certainty, [string, string]> = {
  definite: ['مؤكدة: قاعدة طابقت بيانات مسجلة', 'Definite: a rule matched recorded data'],
  probable: ['محتملة: قاعدة على مستوى المجموعة', 'Probable: a class-level rule'],
  insufficient_data: ['بيانات ناقصة: لم يمكن التحقق', 'Insufficient data: could not be verified'],
};

function TierIcon({ tier }: { tier: ReviewTier }) {
  if (tier === 'critical') return <AlertOctagon className="mt-0.5 h-4 w-4 shrink-0 text-[var(--alert-critical)]" />;
  if (tier === 'important') return <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-[var(--alert-warning)]" />;
  return <Info className="mt-0.5 h-4 w-4 shrink-0 text-[var(--clinic-muted)]" />;
}

function FindingCard({ f, isAr, ack, onAck }: { f: ReviewFinding; isAr: boolean; ack?: string; onAck?: (r: string) => void }) {
  const tone =
    f.tier === 'critical'
      ? 'border-[color-mix(in_srgb,var(--alert-critical)_40%,transparent)] bg-[var(--alert-danger-soft)]'
      : f.tier === 'important'
        ? 'border-[color-mix(in_srgb,var(--alert-warning)_35%,transparent)] bg-[var(--alert-warning-soft)]'
        : 'border-[var(--clinic-border)] bg-[var(--clinic-subtle)]';
  return (
    <li className={`space-y-1.5 rounded-xl border p-2.5 text-xs ${tone}`}>
      <div className="flex items-start gap-2">
        <TierIcon tier={f.tier} />
        <div className="min-w-0 space-y-1">
          <p className="font-bold text-[var(--clinic-ink)]">
            <span className="me-1">{TIER_TEXT[f.tier][isAr ? 0 : 1]} ·</span>
            {isAr ? f.titleAr : f.titleEn}
          </p>
          <p className="text-[var(--clinic-secondary)]">{isAr ? f.detailAr : f.detailEn}</p>
          {(isAr ? f.actionAr : f.actionEn) && (
            <p className="text-[var(--clinic-ink)]">
              <span className="font-bold">{isAr ? 'الإجراء المقترح: ' : 'Suggested action: '}</span>
              {isAr ? f.actionAr : f.actionEn}
            </p>
          )}
          <p className="text-[10px] text-[var(--clinic-muted)]">
            {isAr ? 'المصدر: ' : 'Source: '}
            {f.source}
            {f.referenceDate && (
              <>
                {' · '}
                {isAr ? 'تاريخ البيانات: ' : 'Data from: '}
                {f.referenceDate}
              </>
            )}
            {' · '}
            {CERTAINTY[f.certainty][isAr ? 0 : 1]}
          </p>
        </div>
      </div>
      {onAck && (
        <label className="block">
          <span className="sr-only">{isAr ? 'سبب المتابعة' : 'Reason to continue'}</span>
          <input
            type="text"
            value={ack ?? ''}
            maxLength={500}
            onChange={(e) => onAck(e.target.value)}
            placeholder={isAr ? 'سبب المتابعة رغم هذه الملاحظة (إلزامي)' : 'Reason to continue despite this finding (required)'}
            className="logos-input w-full text-xs"
          />
        </label>
      )}
    </li>
  );
}

/** The 11-point review before signing: what is written, what is missing, and the prescription safety findings by tier. */
export function PreRxReviewPanel({ isAr, review, acks, onAck, showAllergyConfirm, noKnownAllergies, onNoKnownAllergies }: Props) {
  const [showOptional, setShowOptional] = useState(false);
  const byTier = (t: ReviewTier) => review.findings.filter((f) => f.tier === t);
  const critical = byTier('critical');
  const important = byTier('important');
  const optional = byTier('optional');

  return (
    <div className="space-y-3">
      <div>
        <h5 className="mb-1.5 text-xs font-black text-[var(--clinic-secondary)]">
          {isAr ? 'مراجعة النقاط الإحدى عشرة' : '11-point review'}
        </h5>
        <ul className="grid gap-1.5 sm:grid-cols-2 lg:grid-cols-3">
          {review.points.map((p, i) => (
            <li key={p.key} className="flex items-start gap-1.5 rounded-lg bg-[var(--clinic-subtle)] px-2 py-1.5 text-[11px]">
              {p.status === 'ok' ? (
                <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[var(--clinic-accent)]" />
              ) : p.status === 'none' ? (
                <MinusCircle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[var(--clinic-muted)]" />
              ) : (
                <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[var(--alert-warning)]" />
              )}
              <span className="min-w-0">
                <span className="font-bold text-[var(--clinic-ink)]">
                  {i + 1}. {POINT_LABEL[p.key][isAr ? 0 : 1]}
                </span>
                <span className="block truncate text-[var(--clinic-secondary)]">{isAr ? p.ar : p.en}</span>
              </span>
            </li>
          ))}
        </ul>
      </div>

      {showAllergyConfirm && (
        <label className="flex items-start gap-2 rounded-xl border border-[var(--clinic-border)] p-2.5 text-xs font-bold text-[var(--clinic-ink)]">
          <input type="checkbox" checked={noKnownAllergies} onChange={(e) => onNoKnownAllergies(e.target.checked)} className="mt-0.5" />
          {isAr ? 'سألتُ المريض: لا توجد حساسية دوائية معروفة.' : 'I asked the patient: no known drug allergies.'}
        </label>
      )}

      {critical.length > 0 && (
        <div className="space-y-1.5">
          <p className="text-xs font-black text-[var(--alert-critical)]">
            {TIER_TEXT.critical[isAr ? 0 : 1]} ({critical.length}) · {TIER_TEXT.critical[isAr ? 2 : 3]}
          </p>
          <ul className="space-y-1.5">
            {critical.map((f) => (
              <FindingCard key={f.id} f={f} isAr={isAr} ack={acks[f.id]} onAck={(r) => onAck(f.id, r)} />
            ))}
          </ul>
        </div>
      )}

      {important.length > 0 && (
        <div className="space-y-1.5">
          <p className="text-xs font-black text-[var(--alert-warning)]">
            {TIER_TEXT.important[isAr ? 0 : 1]} ({important.length}) · {TIER_TEXT.important[isAr ? 2 : 3]}
          </p>
          <ul className="space-y-1.5">
            {important.map((f) => (
              <FindingCard key={f.id} f={f} isAr={isAr} />
            ))}
          </ul>
        </div>
      )}

      {optional.length > 0 && (
        <div className="space-y-1.5">
          <button
            type="button"
            onClick={() => setShowOptional((s) => !s)}
            className="inline-flex items-center gap-1 text-xs font-bold text-[var(--clinic-secondary)]"
            aria-expanded={showOptional}
          >
            {showOptional ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
            {TIER_TEXT.optional[isAr ? 0 : 1]} ({optional.length}) · {TIER_TEXT.optional[isAr ? 2 : 3]}
          </button>
          {showOptional && (
            <ul className="space-y-1.5">
              {optional.map((f) => (
                <FindingCard key={f.id} f={f} isAr={isAr} />
              ))}
            </ul>
          )}
        </div>
      )}

      {review.findings.length === 0 && (
        <p className="text-xs font-bold text-[var(--clinic-secondary)]">{isAr ? 'لا ملاحظات.' : 'No findings.'}</p>
      )}
      <p className="text-[10px] text-[var(--clinic-muted)]">
        {isAr
          ? `فحص الوصفة بقواعد ثابتة (محرك السلامة الدوائية ${review.engineVersion})، بلا ذكاء اصطناعي. الدواء غير المعروف للمحرك لا يُعدّ آمناً.`
          : `Prescription checked by fixed rules (medication safety engine ${review.engineVersion}), no AI. A drug the engine does not know is not treated as safe.`}
      </p>
    </div>
  );
}
