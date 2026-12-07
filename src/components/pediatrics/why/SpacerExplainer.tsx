'use client';

// "Why this works": inhaler with vs without a spacer. A schematic side view showing where
// the medicine goes. Proportions are approximate and for explanation only.

import React, { useEffect, useState } from 'react';
import { CheckCircle2, Wind, XCircle } from 'lucide-react';

interface SpacerExplainerProps {
  isAr: boolean;
}

type Dest = 'lung' | 'mouth' | 'spacer';

// 10 particles each. Without spacer: ~2 reach lungs, ~8 stick in mouth/throat.
// With spacer: ~4 reach lungs, ~1 in mouth, the rest stay on the spacer walls.
const WITHOUT: Dest[] = ['lung', 'mouth', 'mouth', 'lung', 'mouth', 'mouth', 'mouth', 'mouth', 'mouth', 'mouth'];
const WITH: Dest[] = ['lung', 'spacer', 'lung', 'spacer', 'lung', 'mouth', 'spacer', 'lung', 'spacer', 'spacer'];

function usePrefersReducedMotion() {
  const [reduced, setReduced] = useState(false);
  useEffect(() => {
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    setReduced(mq.matches);
    const on = () => setReduced(mq.matches);
    mq.addEventListener('change', on);
    return () => mq.removeEventListener('change', on);
  }, []);
  return reduced;
}

export function SpacerExplainer({ isAr }: SpacerExplainerProps) {
  const [withSpacer, setWithSpacer] = useState(true);
  const [run, setRun] = useState(0);
  const reduced = usePrefersReducedMotion();
  const particles = withSpacer ? WITH : WITHOUT;
  const lungCount = particles.filter((p) => p === 'lung').length;
  const mouthCount = particles.filter((p) => p === 'mouth').length;
  const spacerCount = particles.filter((p) => p === 'spacer').length;

  // Geometry (viewBox 0 0 480 320). Face looks left; inhaler on the left.
  const inhalerX = withSpacer ? 50 : 172;
  const mouth = { x: 214, y: 160 };
  const endPoint = (d: Dest, i: number): { x: number; y: number } => {
    if (d === 'lung') return { x: 258 + (i % 3) * 24, y: 262 + (i % 2) * 14 };
    if (d === 'mouth') return { x: 222 + (i % 4) * 8, y: 158 + (i % 3) * 5 };
    return { x: 92 + (i % 5) * 24, y: i % 2 ? 140 : 180 };
  };
  const pathFor = (d: Dest, i: number) => {
    const start = { x: inhalerX + 24, y: 160 };
    const e = endPoint(d, i);
    if (d === 'spacer') return `M${start.x},${start.y} Q${(start.x + e.x) / 2},160 ${e.x},${e.y}`;
    if (d === 'mouth') return `M${start.x},${start.y} L${mouth.x},${mouth.y} L${e.x},${e.y}`;
    return `M${start.x},${start.y} L${mouth.x},${mouth.y} Q262,160 286,200 L293,238 L${e.x},${e.y}`;
  };
  const colorFor = (d: Dest) => (d === 'lung' ? '#10b981' : d === 'mouth' ? '#f59e0b' : '#94a3b8');

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <div className="inline-flex rounded-xl border border-[var(--clinic-border)] bg-[var(--clinic-subtle)] p-1 text-xs font-bold">
          <button type="button" onClick={() => { setWithSpacer(false); setRun((r) => r + 1); }} className={`rounded-lg px-3 py-1.5 ${!withSpacer ? 'bg-[var(--clinic-card)] text-[var(--clinic-ink)] shadow' : 'text-[var(--clinic-secondary)]'}`}>
            {isAr ? 'بدون فاصل (سبيسر)' : 'Without spacer'}
          </button>
          <button type="button" onClick={() => { setWithSpacer(true); setRun((r) => r + 1); }} className={`rounded-lg px-3 py-1.5 ${withSpacer ? 'bg-[var(--clinic-card)] text-[var(--clinic-ink)] shadow' : 'text-[var(--clinic-secondary)]'}`}>
            {isAr ? 'مع الفاصل (سبيسر)' : 'With spacer'}
          </button>
        </div>
        {!reduced && (
          <button type="button" onClick={() => setRun((r) => r + 1)} className="flex items-center gap-1.5 rounded-lg border border-[var(--clinic-border)] px-3 py-1.5 text-xs font-bold text-[var(--clinic-ink)] hover:bg-[var(--clinic-subtle)]">
            <Wind className="h-3.5 w-3.5" /> {isAr ? 'بخّة أخرى' : 'Puff again'}
          </button>
        )}
      </div>

      <div className="rounded-2xl border border-[var(--clinic-border)] bg-[var(--clinic-card)] p-3">
        <svg key={`${withSpacer}-${run}`} viewBox="0 0 480 320" className="mx-auto h-auto w-full max-w-xl" style={{ direction: 'ltr' }} role="img" aria-label={isAr ? 'رسم توضيحي لمسار دواء البخاخ' : 'Inhaler medicine path illustration'}>
          {/* head profile (facing left) */}
          <path d="M300,28 C360,28 370,90 362,130 C356,160 340,175 330,185 L330,215 L262,215 L262,195 C248,195 232,188 226,180 L224,170 L218,166 L214,160 L220,154 L214,146 L206,136 L214,128 C214,70 245,28 300,28 Z" fill="var(--clinic-subtle)" stroke="var(--clinic-secondary)" strokeOpacity="0.5" strokeWidth="2" />
          {/* airway */}
          <path d="M214,160 Q262,160 286,200 L293,238" fill="none" stroke="var(--clinic-secondary)" strokeOpacity="0.35" strokeWidth="12" strokeLinecap="round" />
          {/* lungs */}
          <ellipse cx="270" cy="272" rx="30" ry="32" fill="#10b98122" stroke="#10b981" strokeWidth="1.5" />
          <ellipse cx="316" cy="272" rx="30" ry="32" fill="#10b98122" stroke="#10b981" strokeWidth="1.5" />
          <text x="293" y="317" textAnchor="middle" fontSize="11" fill="var(--clinic-secondary)">{isAr ? 'الرئتان' : 'Lungs'}</text>
          <line x1="244" y1="164" x2="292" y2="104" stroke="var(--clinic-secondary)" strokeOpacity="0.5" strokeWidth="1" />
          <text x="300" y="100" fontSize="11" fill="var(--clinic-secondary)">{isAr ? 'الفم والبلعوم' : 'Mouth & throat'}</text>
          {/* spacer chamber */}
          {withSpacer && (
            <g>
              <rect x="74" y="134" width="136" height="52" rx="24" fill="#94a3b81a" stroke="#94a3b8" strokeWidth="2" />
              <text x="142" y="206" textAnchor="middle" fontSize="11" fill="var(--clinic-secondary)">{isAr ? 'الفاصل (سبيسر)' : 'Spacer'}</text>
            </g>
          )}
          {/* inhaler */}
          <g>
            <rect x={inhalerX} y="106" width="22" height="46" rx="5" fill="var(--clinic-accent)" opacity="0.85" />
            <rect x={inhalerX - 4} y="150" width="34" height="20" rx="4" fill="var(--clinic-accent)" />
          </g>
          {/* particles */}
          {particles.map((d, i) => {
            const e = endPoint(d, i);
            const p = pathFor(d, i);
            return reduced ? (
              <circle key={i} cx={e.x} cy={e.y} r="5" fill={colorFor(d)} />
            ) : (
              <circle key={i} r="5" fill={colorFor(d)} cx="0" cy="0">
                <animateMotion dur={withSpacer ? '2.6s' : '1.1s'} begin={`${(withSpacer ? i * 0.12 : i * 0.04).toFixed(2)}s`} fill="freeze" path={p} />
              </circle>
            );
          })}
        </svg>

        <div className="mt-2 grid grid-cols-3 gap-2 text-center text-xs">
          <div className="rounded-lg bg-emerald-500/10 p-2">
            <div className="text-lg font-black text-emerald-700 dark:text-emerald-300" dir="ltr">~{lungCount}/10</div>
            <div className="text-[var(--clinic-secondary)]">{isAr ? 'يصل للرئتين' : 'reach the lungs'}</div>
          </div>
          <div className="rounded-lg bg-amber-500/10 p-2">
            <div className="text-lg font-black text-amber-700 dark:text-amber-300" dir="ltr">~{mouthCount}/10</div>
            <div className="text-[var(--clinic-secondary)]">{isAr ? 'يبقى في الفم والبلعوم' : 'stay in mouth/throat'}</div>
          </div>
          <div className="rounded-lg bg-slate-500/10 p-2">
            <div className="text-lg font-black text-slate-700 dark:text-slate-300" dir="ltr">{withSpacer ? `~${spacerCount}/10` : '—'}</div>
            <div className="text-[var(--clinic-secondary)]">{isAr ? 'يبقى على جدار الفاصل' : 'stay on spacer walls'}</div>
          </div>
        </div>
        <p className="mt-2 text-[11px] italic text-[var(--clinic-secondary)]">
          {isAr ? 'أرقام تقريبية للتوضيح فقط، وتختلف حسب الجهاز وطريقة الاستعمال.' : 'Approximate numbers for explanation only; they vary by device and technique.'}
        </p>
      </div>

      <div className={`flex items-start gap-3 rounded-xl border p-4 ${withSpacer ? 'border-emerald-500/40 bg-emerald-500/10' : 'border-amber-500/40 bg-amber-500/10'}`} aria-live="polite">
        {withSpacer ? <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-emerald-600" /> : <XCircle className="mt-0.5 h-5 w-5 shrink-0 text-amber-600" />}
        <p className="text-sm leading-relaxed text-[var(--clinic-ink)]">
          {withSpacer
            ? isAr
              ? 'الفاصل يُبطئ الرذاذ ويحفظه لثوانٍ، فيتنفسه الطفل بهدوء بعدة أنفاس. يصل دواء أكثر للرئتين ويبقى أقل في الفم، فتقل البحة وفطريات الفم مع البخاخ الستيرويدي.'
              : 'The spacer slows the spray and holds it for a few seconds, so the child breathes it in calmly over several breaths. More reaches the lungs and less stays in the mouth, which means less hoarseness and thrush with steroid inhalers.'
            : isAr
              ? 'بدون فاصل يخرج الرذاذ بسرعة كبيرة ويصطدم بالفم والحلق. والطفل يجب أن يضغط ويستنشق في نفس اللحظة بالضبط، وهذا صعب جداً على الأطفال.'
              : 'Without a spacer the spray comes out very fast and hits the mouth and throat. The child must press and breathe in at exactly the same moment, which is very hard for children.'}
        </p>
      </div>

      <ol className="grid gap-2 text-xs sm:grid-cols-2">
        {(isAr
          ? [
              'رجّ البخاخ جيداً وركّبه في الفاصل.',
              'تحت عمر 4 سنوات تقريباً: استعملوا الفاصل مع قناع يغطي الفم والأنف بإحكام.',
              'بخّة واحدة فقط في كل مرة، ثم 5–6 أنفاس هادئة (أو 10 ثوانٍ حبس نفس للأكبر سناً).',
              'إذا وُصفت بخّة ثانية: انتظروا نحو دقيقة ثم كرروا.',
              'بعد بخاخ الستيرويد (الوقائي): اغسلوا الفم أو اشربوا ماء.',
              'اغسلوا الفاصل بالماء والصابون أسبوعياً واتركوه يجف بالهواء دون تجفيف بالمنشفة.',
            ]
          : [
              'Shake the inhaler well and fit it into the spacer.',
              'Under about 4 years: use the spacer with a mask sealed over mouth and nose.',
              'One puff at a time, then 5–6 calm breaths (or a 10-second breath-hold for older children).',
              'If a second puff is prescribed: wait about a minute, then repeat.',
              'After a steroid (preventer) inhaler: rinse the mouth or drink water.',
              'Wash the spacer weekly with soapy water and let it air-dry, without towel drying.',
            ]
        ).map((t, i) => (
          <li key={t} className="flex gap-2 rounded-lg border border-[var(--clinic-border)] bg-[var(--clinic-card)] px-3 py-2 text-[var(--clinic-ink)]">
            <span className="font-black text-[var(--clinic-accent)]">{i + 1}.</span>
            <span>{t}</span>
          </li>
        ))}
      </ol>
    </div>
  );
}

export function spacerShareText(isAr: boolean): string {
  return isAr
    ? 'لماذا نستعمل الفاصل (سبيسر) مع البخاخ؟\nبدون الفاصل يبقى معظم الدواء في الفم والحلق. مع الفاصل يصل دواء أكثر للرئتين.\nبخّة واحدة في كل مرة ثم 5–6 أنفاس هادئة، وانتظروا دقيقة بين البخّات.\nتحت 4 سنوات تقريباً استعملوا القناع.\nبعد البخاخ الوقائي اغسلوا الفم.'
    : 'Why use a spacer with the inhaler?\nWithout it, most of the medicine stays in the mouth and throat. With it, more reaches the lungs.\nOne puff at a time, then 5–6 calm breaths; wait a minute between puffs.\nUnder about 4 years, use the mask.\nRinse the mouth after a preventer inhaler.';
}
