'use client';

// "Why this works": the antibiotic timeline. A schematic (not patient data) showing
// that symptoms usually ease before the germs are cleared, and what stopping early does.

import React, { useMemo, useState } from 'react';
import { AlertTriangle, CheckCircle2, Pill, ThermometerSun } from 'lucide-react';

interface AntibioticTimelineProps {
  isAr: boolean;
  courseDays: number;
  onCourseDaysChange: (days: number) => void;
  dosesPerDay: number;
  onDosesPerDayChange: (n: number) => void;
}

const W = 620;
const H = 230;
const PAD = { l: 36, r: 16, t: 14, b: 30 };

// Schematic curves (illustration only).
const germs = (d: number) => 100 * Math.exp(-0.45 * d);
const symptoms = (d: number) => 100 / (1 + Math.exp(1.9 * (d - 1.6)));
/** After stopping early, surviving germs can multiply again. */
const germsIfStopped = (d: number, stopDay: number) =>
  d <= stopDay ? germs(d) : Math.min(75, germs(stopDay) * Math.exp(0.3 * (d - stopDay)));
/** Symptoms return gradually, lagging behind the germs (continuous at the stop day). */
const symptomsIfStopped = (d: number, stopDay: number) => {
  if (d <= stopDay) return symptoms(d);
  const lag = 1 - Math.exp(-0.6 * (d - stopDay));
  return symptoms(d) + (germsIfStopped(d, stopDay) * 0.85 - symptoms(d)) * lag;
};

function captionFor(day: number, course: number, isAr: boolean): { title: string; body: string } {
  if (day < 1)
    return isAr
      ? { title: 'اليوم الأول: الدواء بدأ يشتغل', body: 'الحرارة أو الألم قد يستمران 24 إلى 48 ساعة. هذا متوقع ولا يعني أن الدواء لا ينفع.' }
      : { title: 'Day 1: the medicine starts working', body: 'Fever or pain may continue for 24–48 hours. That is expected and does not mean it is not working.' };
  if (day < 3)
    return isAr
      ? { title: 'يوم 2–3: الطفل يتحسن… لكن الجراثيم ما زالت موجودة', body: 'التحسن يأتي قبل أن تختفي الجراثيم. لهذا لا نوقف الدواء عندما يتحسن الطفل.' }
      : { title: 'Days 2–3: your child feels better… but germs are still there', body: 'Feeling better comes before the germs are gone. That is why we do not stop when the child improves.' };
  if (day < course)
    return isAr
      ? { title: 'استمروا: كل جرعة في وقتها', body: 'كل جرعة تُبقي مستوى الدواء كافياً للقضاء على الجراثيم المتبقية.' }
      : { title: 'Keep going: every dose on time', body: 'Each dose keeps enough medicine in the body to clear the remaining germs.' };
  return isAr
    ? { title: 'انتهى العلاج كما وصفه الطبيب', body: 'أكملتم المدة التي اختارها الطبيب. لا تحتفظوا بالباقي ولا تعطوه لطفل آخر.' }
    : { title: 'Course finished as prescribed', body: 'You completed the duration the doctor chose. Do not keep leftovers or give them to another child.' };
}

export function AntibioticTimeline({ isAr, courseDays, onCourseDaysChange, dosesPerDay, onDosesPerDayChange }: AntibioticTimelineProps) {
  const [day, setDay] = useState(2);
  const [stopEarly, setStopEarly] = useState(false);
  const stopDay = Math.min(3, Math.max(1, courseDays - 2));
  const maxDay = courseDays + 4;

  const x = (d: number) => PAD.l + (d / maxDay) * (W - PAD.l - PAD.r);
  const y = (v: number) => H - PAD.b - (v / 100) * (H - PAD.t - PAD.b);
  const curve = (fn: (d: number) => number) => {
    const pts: string[] = [];
    for (let d = 0; d <= maxDay + 1e-9; d += 0.1) pts.push(`${pts.length ? 'L' : 'M'}${x(d).toFixed(1)},${y(fn(d)).toFixed(1)}`);
    return pts.join(' ');
  };

  const germFn = useMemo(() => (stopEarly ? (d: number) => germsIfStopped(d, stopDay) : (d: number) => (d <= courseDays ? germs(d) : germs(courseDays) * Math.exp(-2 * (d - courseDays)))), [stopEarly, stopDay, courseDays]);
  const sympFn = useMemo(() => (stopEarly ? (d: number) => symptomsIfStopped(d, stopDay) : symptoms), [stopEarly, stopDay]);
  const caption = stopEarly && day > stopDay
    ? isAr
      ? { title: 'ماذا لو أوقفنا الدواء مبكراً؟', body: 'الجراثيم القليلة الباقية تتكاثر من جديد، وقد ترجع الأعراض وتصبح الجراثيم أصعب علاجاً.' }
      : { title: 'What if we stop early?', body: 'The few germs left can multiply again; symptoms may return and the germs can become harder to treat.' }
    : captionFor(day, courseDays, isAr);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-3 text-xs">
        <label className="flex items-center gap-2 font-bold text-[var(--clinic-secondary)]">
          {isAr ? 'مدة العلاج التي وصفها الطبيب' : 'Course length prescribed'}
          <select value={courseDays} onChange={(e) => { onCourseDaysChange(Number(e.target.value)); setDay(2); }} className="rounded-lg border border-[var(--clinic-border)] bg-[var(--clinic-subtle)] px-2 py-1 text-[var(--clinic-ink)]">
            {[3, 5, 7, 10, 14].map((d) => <option key={d} value={d}>{d} {isAr ? 'أيام' : 'days'}</option>)}
          </select>
        </label>
        <label className="flex items-center gap-2 font-bold text-[var(--clinic-secondary)]">
          {isAr ? 'عدد الجرعات يومياً' : 'Doses per day'}
          <select value={dosesPerDay} onChange={(e) => onDosesPerDayChange(Number(e.target.value))} className="rounded-lg border border-[var(--clinic-border)] bg-[var(--clinic-subtle)] px-2 py-1 text-[var(--clinic-ink)]">
            {[1, 2, 3, 4].map((n) => <option key={n} value={n}>{n}</option>)}
          </select>
        </label>
        <label className="ms-auto flex items-center gap-2 font-bold text-amber-700 dark:text-amber-300">
          <input type="checkbox" checked={stopEarly} onChange={(e) => setStopEarly(e.target.checked)} />
          {isAr ? `أرني ماذا يحدث لو أوقفناه في اليوم ${stopDay}` : `Show what happens if stopped on day ${stopDay}`}
        </label>
      </div>

      <div className="rounded-2xl border border-[var(--clinic-border)] bg-[var(--clinic-card)] p-3">
        <svg viewBox={`0 0 ${W} ${H}`} className="h-auto w-full" style={{ direction: 'ltr' }} role="img" aria-label={isAr ? 'مخطط توضيحي لمدة المضاد الحيوي' : 'Antibiotic course illustration'}>
          {/* course shading */}
          <rect x={x(0)} y={PAD.t} width={x(stopEarly ? stopDay : courseDays) - x(0)} height={H - PAD.t - PAD.b} fill="var(--clinic-accent)" opacity="0.08" />
          {Array.from({ length: maxDay + 1 }, (_, d) => (
            <g key={d}>
              <line x1={x(d)} x2={x(d)} y1={PAD.t} y2={H - PAD.b} stroke="var(--clinic-border)" strokeWidth="0.5" />
              <text x={x(d)} y={H - PAD.b + 13} textAnchor="middle" fontSize="9" fill="var(--clinic-secondary)">{d}</text>
            </g>
          ))}
          <text x={(W + PAD.l) / 2} y={H - 3} textAnchor="middle" fontSize="9" fill="var(--clinic-secondary)">{isAr ? 'الأيام' : 'Days'}</text>
          {/* doses */}
          {Array.from({ length: (stopEarly ? stopDay : courseDays) * dosesPerDay }, (_, i) => {
            const d = i / dosesPerDay + 0.5 / dosesPerDay;
            return <circle key={i} cx={x(d)} cy={H - PAD.b - 5} r="2.6" fill="var(--clinic-accent)" opacity={d <= day ? 1 : 0.35} />;
          })}
          <path d={curve(germFn)} fill="none" stroke="#e11d48" strokeWidth="2.4" />
          <path d={curve(sympFn)} fill="none" stroke="#f59e0b" strokeWidth="2.4" strokeDasharray="6 4" />
          <line x1={x(day)} x2={x(day)} y1={PAD.t} y2={H - PAD.b} stroke="var(--clinic-ink)" strokeWidth="1.2" />
          <circle cx={x(day)} cy={y(germFn(day))} r="5" fill="#e11d48" />
          <circle cx={x(day)} cy={y(sympFn(day))} r="5" fill="#f59e0b" />
        </svg>
        <div className="mt-1 flex flex-wrap gap-4 text-[11px] text-[var(--clinic-secondary)]">
          <span className="flex items-center gap-1.5"><span className="inline-block h-0.5 w-5 bg-rose-600" /> {isAr ? 'الجراثيم في الجسم' : 'Germs in the body'}</span>
          <span className="flex items-center gap-1.5"><span className="inline-block h-0.5 w-5 border-t-2 border-dashed border-amber-500" /> {isAr ? 'الأعراض (حرارة، ألم)' : 'Symptoms (fever, pain)'}</span>
          <span className="flex items-center gap-1.5"><Pill className="h-3 w-3 text-[var(--clinic-accent)]" /> {isAr ? 'الجرعات' : 'Doses'}</span>
          <span className="ms-auto italic">{isAr ? 'رسم توضيحي وليس قياساً لطفلكم' : 'Illustration, not your child’s data'}</span>
        </div>
        <input
          type="range"
          min={0}
          max={maxDay}
          step={0.25}
          value={day}
          onChange={(e) => setDay(Number(e.target.value))}
          className="mt-3 w-full accent-[var(--clinic-accent)]"
          dir="ltr"
          aria-label={isAr ? 'اسحب عبر أيام العلاج' : 'Drag through the days'}
        />
      </div>

      <div className={`flex items-start gap-3 rounded-xl border p-4 ${stopEarly && day > stopDay ? 'border-amber-500/40 bg-amber-500/10' : 'border-[var(--clinic-border)] bg-[var(--clinic-subtle)]'}`} aria-live="polite">
        {stopEarly && day > stopDay ? <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-amber-600" /> : day >= courseDays ? <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-emerald-600" /> : <ThermometerSun className="mt-0.5 h-5 w-5 shrink-0 text-[var(--clinic-accent)]" />}
        <div>
          <div className="text-sm font-black text-[var(--clinic-ink)]">
            {isAr ? `اليوم ${Math.max(1, Math.ceil(day))}` : `Day ${Math.max(1, Math.ceil(day))}`} · {caption.title}
          </div>
          <p className="mt-1 text-sm leading-relaxed text-[var(--clinic-ink)]">{caption.body}</p>
        </div>
      </div>

      <ul className="grid gap-2 text-xs sm:grid-cols-2">
        {(isAr
          ? [
              'أعطوا الدواء بالمدة والجرعات التي حددها الطبيب، لا أقل ولا أكثر.',
              'إذا نُسيت جرعة: أعطوها عند التذكر، إلا إذا اقترب موعد الجرعة التالية.',
              'المضاد الحيوي لا يعالج الزكام والإنفلونزا لأنها فيروسات.',
              'راجعوا الطبيب إذا لم يتحسن الطفل بعد 48–72 ساعة، أو ساءت حالته في أي وقت.',
            ]
          : [
              'Give it for the days and doses the doctor set, no fewer and no more.',
              'Missed a dose: give it when remembered, unless the next dose is almost due.',
              'Antibiotics do not treat colds or flu, because those are viruses.',
              'Come back if your child is not better after 48–72 hours, or worse at any time.',
            ]
        ).map((t) => (
          <li key={t} className="rounded-lg border border-[var(--clinic-border)] bg-[var(--clinic-card)] px-3 py-2 text-[var(--clinic-ink)]">{t}</li>
        ))}
      </ul>
    </div>
  );
}

export function antibioticShareText(isAr: boolean, courseDays: number, dosesPerDay: number): string {
  return isAr
    ? `لماذا نكمل المضاد الحيوي؟\nالطفل يتحسن عادة خلال 2–3 أيام، لكن الجراثيم تبقى أياماً أخرى. أعطوا الدواء ${dosesPerDay} مرات يومياً لمدة ${courseDays} أيام كما وصف الطبيب، ولا توقفوه عند التحسن.\nالمضاد الحيوي لا يعالج الزكام.\nراجعونا إذا لم يتحسن الطفل بعد 48–72 ساعة أو ساءت حالته.`
    : `Why finish the antibiotic?\nChildren usually feel better in 2–3 days, but germs remain for longer. Give it ${dosesPerDay} times a day for ${courseDays} days as prescribed, and do not stop when your child improves.\nAntibiotics do not treat colds.\nCome back if there is no improvement after 48–72 hours or if your child gets worse.`;
}
