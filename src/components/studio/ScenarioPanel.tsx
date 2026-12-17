'use client';

// Staged lesion scenario: the panel times the stages; the 3D view animates each one.

import { useEffect, useRef, useState } from 'react';
import { ArrowLeft, ArrowRight, BookOpen, ChevronDown, CircleSlash, ExternalLink, Eye, Pause, Play, ShieldAlert, SkipBack, SkipForward } from 'lucide-react';
import type { LesionScenario } from '@/lib/studio/scenario';
import { stageSeconds } from '@/lib/studio/stagePlayer';
import type { Bilingual } from '@/lib/studio/types';
import { revealInPanel } from './ProceduresPanel';

export interface ScenarioRunUpdate {
  stage: number;
  paused: boolean;
  /** Changes whenever a stage starts again from its beginning. */
  nonce: number;
}

interface Props {
  isAr: boolean;
  scenario: LesionScenario;
  onRun: (run: ScenarioRunUpdate) => void;
  onClose: () => void;
}

export default function ScenarioPanel({ isAr, scenario: s, onRun, onClose }: Props) {
  const t = (b: Bilingual) => (isAr ? b.ar : b.en);
  const [forPatient, setForPatient] = useState(false);
  const [current, setCurrent] = useState<number | null>(null);
  const [playing, setPlaying] = useState(false);
  const [openStage, setOpenStage] = useState<string | null>(s.stages[0]?.id ?? null);
  const nonce = useRef(0);
  const barRef = useRef<HTMLDivElement>(null);
  const animRef = useRef<Animation | null>(null);
  const listRef = useRef<HTMLOListElement>(null);
  const playingRef = useRef(playing);
  playingRef.current = playing;

  const showStage = (i: number) => {
    const stage = s.stages[i];
    if (!stage) return;
    nonce.current += 1;
    setCurrent(i);
    setOpenStage(stage.id);
    // A shown stage always plays its 3D change; only auto-advance depends on playing.
    onRun({ stage: i, paused: false, nonce: nonce.current });
    requestAnimationFrame(() => {
      const card = listRef.current?.querySelector<HTMLElement>(`[data-stage="${stage.id}"]`);
      if (card) revealInPanel(card);
    });
  };
  const showStageRef = useRef(showStage);
  showStageRef.current = showStage;

  const togglePlay = () => {
    if (playing) {
      setPlaying(false);
      if (current !== null) onRun({ stage: current, paused: true, nonce: nonce.current });
      return;
    }
    setPlaying(true);
    if (current === null || current >= s.stages.length - 1) showStage(0);
    else onRun({ stage: current, paused: false, nonce: nonce.current });
  };

  // The bar gives each stage at least its 3D time and enough time to read it.
  useEffect(() => {
    const el = barRef.current;
    const stage = current === null ? null : s.stages[current];
    if (!el || !stage || current === null || typeof el.animate !== 'function') return;
    const ms = Math.max(stage.seconds, stageSeconds(t(forPatient ? stage.patient : stage.explanation))) * 1000;
    const anim = el.animate([{ transform: 'scaleX(0)' }, { transform: 'scaleX(1)' }], { duration: ms, fill: 'forwards' });
    animRef.current = anim;
    anim.onfinish = () => {
      if (current + 1 < s.stages.length) showStageRef.current(current + 1);
      else setPlaying(false);
    };
    if (!playingRef.current) anim.pause();
    return () => {
      anim.onfinish = null;
      anim.cancel();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [current, forPatient, isAr]);
  useEffect(() => {
    const anim = animRef.current;
    if (!anim) return;
    if (playing) anim.play();
    else anim.pause();
  }, [playing]);

  return (
    <div className="flex flex-1 flex-col gap-3 overflow-y-auto text-xs" data-testid="scenario-panel">
      <button type="button" onClick={onClose} className="inline-flex items-center gap-1 self-start text-[11px] text-studio-mute hover:text-studio-ink">
        {isAr ? <ArrowRight className="h-3.5 w-3.5" /> : <ArrowLeft className="h-3.5 w-3.5" />}
        {isAr ? 'كل الإجراءات' : 'All procedures'}
      </button>

      <header>
        <h2 className="text-sm font-bold text-studio-ink">{t(s.name)}</h2>
        <p className="mt-1 leading-relaxed text-studio-ink/90">{t(s.summary)}</p>
      </header>

      <div className="rounded-md border border-amber-500/30 bg-amber-950/25 p-2.5 text-[11px] text-amber-200" data-testid="scenario-draft">
        <div className="flex items-center gap-1.5 font-bold">
          <ShieldAlert className="h-3.5 w-3.5 shrink-0" />
          {isAr ? 'مسودة: لم يراجعها طبيب بعد' : 'Draft: not yet reviewed by a clinician'}
        </div>
        <p className="mt-1 leading-relaxed">
          {isAr
            ? 'الآفة كائن تعليمي مصطنع داخل نموذج تشريحي عام. لا تمثّل ورماً حقيقياً ولا حوافه أو انتشاره، وليست خطة جراحية.'
            : 'The lesion is a made-up teaching object inside a generic anatomy model. It does not represent a real tumour, its margins or its spread, and it is not a surgical plan.'}
        </p>
      </div>

      <section aria-label={isAr ? 'مفتاح الألوان' : 'Colour key'}>
        <ul className="grid grid-cols-2 gap-x-2 gap-y-1 text-[11px] text-studio-ink/90">
          <li className="col-span-2 flex items-center gap-1.5">
            <span className="h-3 w-3 shrink-0 rounded-full" style={{ background: '#efe0b0' }} aria-hidden />
            {isAr ? 'آفة توضيحية (ليست موجودة لدى مريض)' : 'Illustrative lesion (not a patient finding)'}
          </li>
          {s.segments.map((seg) => (
            <li key={seg.name} className="flex items-center gap-1.5">
              <span className="h-3 w-3 shrink-0 rounded-sm" style={{ background: seg.colour }} aria-hidden />
              {isAr ? `القطعة ${seg.couinaud}` : `Segment ${seg.couinaud}`}
              {seg.name === s.host && <span className="text-studio-mute">{isAr ? '(الآفة)' : '(lesion)'}</span>}
            </li>
          ))}
        </ul>
      </section>

      <section data-testid="scenario-player">
        <div className="mb-1 flex items-center justify-between gap-2">
          <h3 className="font-semibold text-studio-ink">{isAr ? 'المراحل' : 'Stages'}</h3>
          <div className="flex items-center gap-0.5" role="group" aria-label={isAr ? 'تشغيل المراحل' : 'Stage playback'}>
            <button
              type="button"
              data-testid="scenario-prev"
              disabled={!current}
              onClick={() => current && showStage(current - 1)}
              aria-label={isAr ? 'المرحلة السابقة' : 'Previous stage'}
              className="rounded-md p-1.5 text-studio-ink hover:bg-studio-line disabled:opacity-35"
            >
              {isAr ? <SkipForward className="h-3.5 w-3.5" /> : <SkipBack className="h-3.5 w-3.5" />}
            </button>
            <button
              type="button"
              data-testid="scenario-play"
              aria-pressed={playing}
              onClick={togglePlay}
              className="inline-flex items-center gap-1 rounded-md bg-studio-accent px-2 py-1 font-semibold text-studio-bg hover:bg-studio-accent/90"
            >
              {playing ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
              {playing ? (isAr ? 'إيقاف مؤقت' : 'Pause') : isAr ? 'تشغيل' : 'Play'}
            </button>
            <button
              type="button"
              data-testid="scenario-next"
              disabled={current !== null && current >= s.stages.length - 1}
              onClick={() => showStage(current === null ? 0 : current + 1)}
              aria-label={isAr ? 'المرحلة التالية' : 'Next stage'}
              className="rounded-md p-1.5 text-studio-ink hover:bg-studio-line disabled:opacity-35"
            >
              {isAr ? <SkipBack className="h-3.5 w-3.5" /> : <SkipForward className="h-3.5 w-3.5" />}
            </button>
          </div>
        </div>
        <div className="mb-1.5 flex items-center justify-between gap-2">
          <p className="text-[10px] text-studio-mute" aria-live="polite" data-testid="scenario-position">
            {current === null
              ? isAr
                ? `${s.stages.length} مراحل`
                : `${s.stages.length} stages`
              : isAr
                ? `المرحلة ${current + 1} من ${s.stages.length}`
                : `Stage ${current + 1} of ${s.stages.length}`}
          </p>
          <div className="flex rounded-md bg-studio-bg2 p-0.5 text-[10px]" role="group" aria-label={isAr ? 'مستوى الشرح' : 'Explanation level'}>
            {[false, true].map((v) => (
              <button
                key={String(v)}
                type="button"
                aria-pressed={forPatient === v}
                onClick={() => setForPatient(v)}
                className={`rounded px-1.5 py-0.5 ${forPatient === v ? 'bg-studio-raised text-studio-ink' : 'text-studio-mute'}`}
              >
                {v ? (isAr ? 'للمريض' : 'Patient') : isAr ? 'للطبيب' : 'Clinician'}
              </button>
            ))}
          </div>
        </div>
        {current !== null && (
          <div className="mb-1.5 h-1 overflow-hidden rounded-full bg-studio-bg2">
            <div ref={barRef} className="h-full origin-left bg-studio-accent rtl:origin-right" style={{ transform: 'scaleX(0)' }} />
          </div>
        )}
        <ol className="space-y-1" ref={listRef}>
          {s.stages.map((stage, i) => {
            const open = openStage === stage.id;
            return (
              <li
                key={stage.id}
                data-stage={stage.id}
                aria-current={current === i ? 'step' : undefined}
                className={`rounded-md border bg-studio-bg2 ${current === i ? 'border-studio-accent/70' : 'border-studio-line'}`}
              >
                <button
                  type="button"
                  aria-expanded={open}
                  onClick={() => setOpenStage(open ? null : stage.id)}
                  className="flex w-full items-center gap-2 px-2.5 py-2 text-start"
                >
                  <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-studio-raised text-[10px] font-bold tabular-nums text-studio-accent">{i + 1}</span>
                  <span className="flex-1 font-semibold text-studio-ink">{t(stage.title)}</span>
                  <ChevronDown className={`h-3.5 w-3.5 shrink-0 text-studio-mute transition ${open ? 'rotate-180' : ''}`} />
                </button>
                {open && (
                  <div className="space-y-2 border-t border-studio-line px-2.5 pb-2.5 pt-2">
                    <p className="leading-relaxed text-studio-ink/90">{t(forPatient ? stage.patient : stage.explanation)}</p>
                    <button
                      type="button"
                      data-testid={`scenario-show-${stage.id}`}
                      onClick={() => {
                        setPlaying(false);
                        showStage(i);
                      }}
                      className="inline-flex items-center gap-1 rounded-md border border-studio-line px-2 py-1 text-[11px] font-semibold text-studio-ink hover:border-studio-accent/60"
                    >
                      <Eye className="h-3.5 w-3.5" />
                      {isAr ? 'اعرض هذه المرحلة' : 'Show this stage'}
                    </button>
                    {stage.notShown.map((n) => (
                      <p key={n.en} className="flex items-start gap-1 text-[10px] text-studio-mute" data-testid="scenario-not-shown">
                        <CircleSlash className="mt-px h-3 w-3 shrink-0" aria-hidden />
                        {t(n)}
                      </p>
                    ))}
                  </div>
                )}
              </li>
            );
          })}
        </ol>
      </section>

      <section>
        <h3 className="mb-1 flex items-center gap-1.5 font-semibold text-studio-ink">
          <BookOpen className="h-3.5 w-3.5" aria-hidden />
          {isAr ? 'المراجع' : 'References'}
        </h3>
        <ul className="space-y-1">
          {s.references.map((r) => (
            <li key={r.id}>
              <a href={r.url} target="_blank" rel="noreferrer" className="inline-flex items-start gap-1 text-[11px] text-studio-accent hover:underline">
                <ExternalLink className="mt-0.5 h-3 w-3 shrink-0" aria-hidden />
                <span>
                  {r.title}. {r.source}, {r.year}
                  {r.pmid ? `. PMID ${r.pmid}` : ''}
                </span>
              </a>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
