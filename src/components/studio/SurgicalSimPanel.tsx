'use client';

// Surgical Studio: the interactive simulation of one composed ICD-10-PCS procedure. Shows
// the generated outline, the instrument tray (the instrument in hand acts on the 3D view),
// the heartbeat, the bleeding and the event log; the simulation controls (play, pause,
// step, undo, speed), the stage's teaching text, learner checkpoints, a plain-language
// patient view, and what content exists for the procedure (and what does not).

import { useState } from 'react';
import { Activity, BookOpenCheck, Droplet, Droplets, Flame, GraduationCap, Grip, Hand, HeartPulse, ListRestart, Move3d, Navigation, Package, Paperclip, Pause, Play, RotateCcw, Scissors, ShieldAlert, SkipBack, SkipForward, Spline, Stethoscope, Syringe, Telescope, Undo2, UserRound, X, type LucideIcon } from 'lucide-react';
import { INSTRUMENTS_BY_ID } from '@/lib/studio/instruments';
import { routeName, type ComposedProcedure } from '@/lib/studio/sim/compose';
import { environmentAnimations, type EnvironmentDef } from '@/lib/studio/environments';
import { CUTTING, toolAction, type Divided, type SimEvent, type ToolAction } from '@/lib/studio/sim/session';

/** The tray, grouped by what each instrument does, so the dock reads by task. */
const TOOL_GROUPS: { id: string; ar: string; en: string; actions: ToolAction[] }[] = [
  { id: 'cut', ar: 'القطع والكي', en: 'Cut and seal', actions: ['cut', 'cautery', 'saw', 'energy'] },
  { id: 'hold', ar: 'الإمساك والفتح', en: 'Hold and open', actions: ['grasp', 'retract'] },
  { id: 'control', ar: 'النزف والإغلاق', en: 'Bleeding and closure', actions: ['clip', 'suture', 'suction'] },
  { id: 'access', ar: 'المدخل والأجهزة', en: 'Access and devices', actions: ['port', 'puncture', 'navigate', 'scope', 'drain', 'remove', 'device'] },
];
const ACTION_ICON: Partial<Record<ToolAction, LucideIcon>> = {
  cut: Scissors, saw: Scissors, cautery: Flame, energy: Flame, grasp: Hand, retract: Grip, clip: Paperclip, suture: Spline,
  suction: Droplets, port: Syringe, puncture: Syringe, navigate: Navigation, scope: Telescope, camera: Move3d,
};
import { CONSEQUENCE_TEXT, type Consequence } from '@/lib/studio/sim/consequences';
import type { TissueStatus } from '@/lib/studio/sim/simScene';
import { ORGAN_BODIES, TISSUE_MATERIALS } from '@/lib/studio/physics/materials';
import type { SimStep } from '@/lib/studio/sim/compose';
import type { Bilingual } from '@/lib/studio/types';

export interface SimView {
  step: number;
  progress: number;
  done: boolean;
  errors: number;
  lost: number;
  arrested: boolean;
  openBleeds: Array<{ id: number; name: string; kind: 'artery' | 'vein' | 'organ' }>;
  events: SimEvent[];
  divided: Divided[];
  /** The simulated soft tissue at the wound, once there is one. */
  tissue: TissueStatus | null;
}

/** Instruments always on the tray for bleeding control and the camera. */
export const ALWAYS_ON_TRAY = ['camera', 'hand', 'suction_irrigation', 'electrosurgery', 'clip_applier', 'needle_holder'];

interface Props {
  isAr: boolean;
  plan: ComposedProcedure;
  view: SimView | null;
  /** Structures to protect, by kind. */
  protect: { arteries: string[]; veins: string[]; nerves: string[] };
  tool: string;
  onTool: (tool: string) => void;
  bpm: number;
  onBpm: (bpm: number) => void;
  onArrest: (arrested: boolean) => void;
  onRestart: () => void;
  onClose: () => void;
  /** Waiting for the region's model. */
  loading: boolean;
  mode: SimMode;
  onMode: (mode: SimMode) => void;
  paused: boolean;
  onPause: (paused: boolean) => void;
  /** Simulation speed: 1 is real time. */
  speed: number;
  onSpeed: (speed: number) => void;
  /** The step each undo point was taken in, oldest first. */
  history: number[];
  /** Undo the last act, go back to the start of this step, or of the previous one. */
  onBack: (to: 'undo' | 'stage' | 'previous') => void;
  /** Whether a demonstration is running. */
  demo: 'idle' | 'step' | 'play';
  /** Demonstrate this step, or play every step left. */
  onDemonstrate: (all: boolean) => void;
  onStopDemo: () => void;
  /** The reviewed LOGOS record that describes this code, if there is one. */
  record: { name: Bilingual; reviewed: boolean; references: number } | null;
  onOpenRecord: () => void;
  /** In the full-screen workspace the panel is split: the course on one side, the instruments and vital signs on the other. */
  /** tools = tray and vitals together; tray and vitals each alone, for their own docks. */
  part?: 'all' | 'course' | 'tools' | 'tray' | 'vitals';
  /** The surgical environment the operation opened, which decides the animations that run. */
  environment: EnvironmentDef;
  /** What lies beyond each divided vessel or nerve. */
  consequences: Consequence[];
  /** Atlas name of a structure. */
  nameOf: (structureId: string) => string;
  /** Lets go of tissue held by hands and instruments. */
  onReleaseHeld: () => void;
}

/** Clinician: the full simulation. Learner: adds knowledge checkpoints. Patient: plain language, no instruments or counters. */
export type SimMode = 'clinician' | 'learner' | 'patient';

const SPEEDS = [0.25, 0.5, 1];

/** Up to three instruments for "which instrument fits this step": one that fits, the others do something else. */
export function checkpointOptions(step: SimStep, tray: string[], seed: number): { options: string[]; right: Set<string> } {
  const right = new Set(step.tools.filter((t) => t !== 'camera'));
  const acts = new Set([...right].map(toolAction));
  const wrong = tray.filter((t) => t !== 'camera' && t !== 'hand' && !right.has(t) && !acts.has(toolAction(t)));
  const pick = <T,>(xs: T[], k: number) => xs.slice(k % Math.max(1, xs.length)).concat(xs.slice(0, k % Math.max(1, xs.length)));
  const options = [...pick([...right], seed).slice(0, 1), ...pick(wrong, seed * 7).slice(0, 2)];
  // Shuffle deterministically so the answer is not always first.
  return { options: pick(options, seed), right };
}

const EVENT_STYLE: Record<SimEvent['kind'], string> = {
  error: 'border-red-500/40 bg-red-500/10 text-red-200',
  warning: 'border-amber-500/40 bg-amber-500/10 text-amber-100',
  step: 'border-emerald-500/40 bg-emerald-500/10 text-emerald-100',
  done: 'border-studio-accent/50 bg-studio-accent/10 text-studio-ink',
  info: 'border-studio-line bg-studio-bg2 text-studio-mute',
};

export default function SurgicalSimPanel(props: Props) {
  const { isAr, plan, view, protect, tool, onTool, bpm, onBpm, onArrest, onRestart, onClose, loading } = props;
  const { mode, onMode, paused, onPause, speed, onSpeed, history, onBack, demo, onDemonstrate, onStopDemo, record, onOpenRecord } = props;
  const patient = mode === 'patient';
  const part = props.part ?? 'all';
  const showCourse = part === 'all' || part === 'course';
  const showTray = part === 'all' || part === 'tools' || part === 'tray';
  const showVitals = part === 'all' || part === 'tools' || part === 'vitals';
  const [answer, setAnswer] = useState<{ step: number; tool: string } | null>(null);
  const t = (b: Bilingual) => (isAr ? b.ar : b.en);
  const T = (ar: string, en: string) => (isAr ? ar : en);
  const step = view && !view.done ? plan.steps[view.step] : null;
  const tray = [...new Set([...ALWAYS_ON_TRAY.slice(0, 1), ...plan.tray, ...ALWAYS_ON_TRAY.slice(1)])];
  const cardiac = plan.system.code === '2';
  const name = (id: string) => (id === 'camera' ? T('الكاميرا (تدوير المنظر)', 'Camera (turn the view)') : id === 'hand' ? T('اليد (إمساك النسيج وسحبه)', 'Hand (hold and pull tissue)') : INSTRUMENTS_BY_ID.get(id) ? t(INSTRUMENTS_BY_ID.get(id)!.name) : id);
  const howTo = (id: string) => {
    const a = toolAction(id);
    if (id === 'camera') return T('اسحب لتدوير المنظر', 'Drag to turn the view');
    if (a === 'grasp' || a === 'retract')
      return T('اسحب النسيج المفتوح لإمساكه وشدّه؛ مع Shift يبقى ممسوكاً', 'Drag opened tissue to hold and pull it; with Shift it stays held');
    if (CUTTING.has(a)) return T('اسحب على السطح للقطع', 'Drag across a surface to cut');
    if (a === 'suction') return T('اسحب فوق الدم لشفطه', 'Drag over blood to suction it');
    return T('انقر على البنية', 'Click on a structure');
  };

  return (
    <section className="flex min-h-0 flex-1 flex-col gap-2 overflow-y-auto pr-1 text-xs" data-testid={showCourse ? 'surgical-sim' : `surgical-sim-${part}`} aria-label={showCourse ? T('المحاكاة الجراحية', 'Surgical simulation') : part === 'tray' ? T('صينية الأدوات', 'Instrument tray') : part === 'vitals' ? T('العلامات الحيوية', 'Vital signs') : T('أدوات العملية والعلامات الحيوية', 'Operation instruments and vital signs')}>
      {showCourse && (
        <>
      <div className="flex items-start gap-2">
        <div className="min-w-0 flex-1">
          <p className="font-mono text-[11px] text-studio-accent" dir="ltr">
            {plan.code}
          </p>
          <h3 className="text-sm font-semibold leading-snug text-studio-ink" dir="ltr">
            {plan.title}
          </h3>
        </div>
        <button type="button" onClick={onRestart} title={T('إعادة البدء', 'Start again')} data-testid="sim-restart" className="rounded-md p-1.5 text-studio-mute hover:bg-studio-bg2 hover:text-studio-ink">
          <RotateCcw className="h-4 w-4" />
        </button>
        <button type="button" onClick={onClose} title={T('إغلاق المحاكاة', 'Close the simulation')} data-testid="sim-close" className="rounded-md p-1.5 text-studio-mute hover:bg-studio-bg2 hover:text-studio-ink">
          <X className="h-4 w-4" />
        </button>
      </div>

      <div className="grid grid-cols-3 gap-1" role="radiogroup" aria-label={T('طريقة العرض', 'View for')} data-testid="sim-mode">
        {(
          [
            ['clinician', Stethoscope, T('الجرّاح', 'Clinician')],
            ['learner', GraduationCap, T('المتعلّم', 'Learner')],
            ['patient', UserRound, T('المريض', 'Patient')],
          ] as const
        ).map(([id, Icon, label]) => (
          <button
            key={id}
            type="button"
            role="radio"
            aria-checked={mode === id}
            data-testid={`sim-mode-${id}`}
            onClick={() => onMode(id)}
            className={`flex items-center justify-center gap-1 rounded-md border px-1.5 py-1 ${mode === id ? 'border-studio-accent bg-studio-accent/15 text-studio-ink' : 'border-studio-line bg-studio-bg2 text-studio-mute hover:text-studio-ink'}`}
          >
            <Icon className="h-3.5 w-3.5" />
            {label}
          </button>
        ))}
      </div>

      <div className="flex flex-wrap items-center gap-1 rounded-md border border-studio-line bg-studio-bg2 px-1.5 py-1" role="toolbar" aria-label={T('التحكم بالمحاكاة', 'Simulation controls')} data-testid="sim-controls">
        {(() => {
          const btn = 'rounded-md p-1.5 text-studio-ink hover:bg-studio-bg disabled:cursor-not-allowed disabled:opacity-35';
          const finished = Boolean(view?.done);
          const stageStart = history.some((h) => h === view?.step);
          const hasPrevious = history.some((h) => h < (view?.step ?? 0));
          return (
            <>
              {demo === 'play' ? (
                <button type="button" className={btn} onClick={onStopDemo} title={T('إيقاف العرض', 'Stop the demonstration')} data-testid="sim-play">
                  <Pause className="h-4 w-4" />
                </button>
              ) : (
                <button type="button" className={btn} disabled={finished || loading} onClick={() => onDemonstrate(true)} title={T('عرض كل الخطوات المتبقية', 'Play: demonstrate every step left')} data-testid="sim-play">
                  <Play className="h-4 w-4" />
                </button>
              )}
              <button type="button" className={btn} disabled={!hasPrevious} onClick={() => onBack('previous')} title={T('الخطوة السابقة', 'Step back')} data-testid="sim-step-back">
                <SkipBack className="h-4 w-4" />
              </button>
              <button type="button" className={btn} disabled={finished || loading || demo !== 'idle'} onClick={() => onDemonstrate(false)} title={T('اعرض هذه الخطوة', 'Step forward: demonstrate this step')} data-testid="sim-step-forward">
                <SkipForward className="h-4 w-4" />
              </button>
              <button type="button" className={btn} disabled={!history.length} onClick={() => onBack('undo')} title={T('تراجع عن آخر حركة', 'Undo the last move')} data-testid="sim-undo">
                <Undo2 className="h-4 w-4" />
              </button>
              <button type="button" className={btn} disabled={!stageStart} onClick={() => onBack('stage')} title={T('أعد هذه الخطوة من بدايتها', 'Restart this step')} data-testid="sim-restart-stage">
                <ListRestart className="h-4 w-4" />
              </button>
              <button
                type="button"
                className={`${btn} ${paused ? 'bg-amber-500/20 text-amber-100' : ''}`}
                aria-pressed={paused}
                onClick={() => onPause(!paused)}
                title={paused ? T('استئناف', 'Resume') : T('إيقاف مؤقت (يجمّد الدم والنبض)', 'Pause (freezes the blood and the beat)')}
                data-testid="sim-pause"
              >
                {paused ? <Play className="h-4 w-4" /> : <Pause className="h-4 w-4" />}
              </button>
              <label className="ms-auto flex items-center gap-1 text-[11px] text-studio-mute">
                {T('السرعة', 'Speed')}
                <select value={speed} onChange={(e) => onSpeed(Number(e.target.value))} data-testid="sim-speed" className="rounded border border-studio-line bg-studio-bg px-1 py-0.5 text-studio-ink">
                  {SPEEDS.map((v) => (
                    <option key={v} value={v}>
                      {v === 1 ? '1×' : `${v}×`}
                    </option>
                  ))}
                </select>
              </label>
            </>
          );
        })()}
      </div>
      {paused && <p className="text-[11px] text-amber-200" role="status">{T('المحاكاة متوقفة مؤقتاً: يمكنك تدوير المنظر، والأدوات لا تعمل حتى الاستئناف.', 'Paused: you can turn the view; instruments do nothing until you resume.')}</p>}
      {demo !== 'idle' && <p className="text-[11px] text-studio-accent" role="status">{T('عرض توضيحي: كل حركة صحيحة لهذه الخطوة. أي حركة منك توقفه.', 'Demonstration: the correct moves for the step. Any move of yours stops it.')}</p>}

      {patient ? (
        <p className="rounded-md border border-studio-line bg-studio-bg2 px-2 py-1.5 text-studio-mute" data-testid="sim-draft">
          {T('هذا شرح عام لخطوات العملية على نموذج تشريحي عام، وليس جسمك. سيشرح لك طبيبك ما يخصك.', 'This is a general explanation of the steps on a generic anatomical model, not your body. Your doctor will explain what applies to you.')}
        </p>
      ) : (
      <p className="flex gap-1.5 rounded-md border border-amber-500/40 bg-amber-500/10 px-2 py-1.5 text-amber-100" data-testid="sim-draft">
        <ShieldAlert className="mt-0.5 h-3.5 w-3.5 shrink-0" />
        {T(
          'مخطط مولَّد آلياً من تعريف رمز ICD-10-PCS، لم يراجعه طبيب. التشريح عام وليس جسم مريض؛ النماذج صلبة إلا طبقات الجدار حول الجرح فهي نسيج محاكى تقريبي، والدم جسيمات توضيحية وكمية النزف توضيحية وليست تقديراً سريرياً.',
          'Outline generated from the ICD-10-PCS code definition, not reviewed by a clinician. Generic anatomy, not a patient; rigid models except the wall layers around the wound, which are approximate simulated tissue; particle blood, and an illustrative blood-loss figure that is not a clinical estimate.'
        )}
      </p>
      )}

      {!patient && (
      <div className="rounded-md border border-studio-line bg-studio-bg2 px-2.5 py-2">
        <p className="text-studio-ink">
          <span className="font-semibold">{t(plan.operation.name)}</span> · {t(plan.approach.name)} · {t(routeName(plan.route))}
        </p>
        <p className="mt-0.5 text-studio-mute">{t(plan.operation.definition)}</p>
        {plan.device && (
          <p className="mt-0.5 text-studio-mute" dir="ltr">
            {T('الجهاز: ', 'Device: ')}
            {plan.device}
          </p>
        )}
        <p className="mt-1 text-studio-ink" data-testid="sim-target">
          {plan.target.structures.length
            ? `${T('الموضع: ', 'Target: ')}${[...new Set(plan.target.structures.map((e) => e.nameEn))].slice(0, 4).join('، ')}`
            : T(`«${plan.target.label}» غير موجود في الأطلس ثلاثي الأبعاد: المحاكاة على المنطقة فقط.`, `"${plan.target.label}" is not modelled in the 3D atlas: the simulation uses the region only.`)}
          {plan.target.match === 'approximate' && <span className="text-studio-mute">{T(' (أقرب بُنى بالاسم)', ' (closest structures by name)')}</span>}
        </p>
        {(protect.arteries.length > 0 || protect.veins.length > 0 || protect.nerves.length > 0) && (
          <p className="mt-1 text-studio-mute" data-testid="sim-protect">
            {T('احمِ: ', 'Protect: ')}
            {[...protect.arteries, ...protect.veins, ...protect.nerves].slice(0, 8).join('، ')}
          </p>
        )}
      </div>
      )}

      {!patient &&
        (() => {
          const { active, planned } = environmentAnimations(props.environment);
          return (
            <div className="rounded-md border border-studio-line bg-studio-bg2 px-2.5 py-2" data-testid="sim-environment">
              <p className="text-studio-ink">
                {T('بيئة العملية: ', 'Environment: ')}
                <span className="font-semibold">{t(props.environment.name)}</span>
              </p>
              {active.length > 0 && (
                <ul className="mt-1 space-y-0.5" data-testid="sim-environment-active">
                  {active.map((a) => (
                    <li key={a.id} className="text-studio-mute">
                      <span className="text-studio-ink">{t(a.name)}</span>: {t(a.model)}
                    </li>
                  ))}
                </ul>
              )}
              {planned.length > 0 && (
                <p className="mt-1 text-studio-mute" data-testid="sim-environment-planned">
                  {T('لم تُبنَ بعد: ', 'Not built yet: ')}
                  {planned.map((a) => t(a.name)).join('، ')}
                </p>
              )}
            </div>
          );
        })()}

      {loading && <p className="text-studio-mute">{T('جارٍ تحميل نموذج المنطقة…', 'Loading the region’s model…')}</p>}

      <ol className="space-y-1" data-testid="sim-steps">
        {plan.steps.map((s, i) => {
          const state = !view ? 'pending' : view.done || i < view.step ? 'done' : i === view.step ? 'current' : 'pending';
          return (
            <li
              key={`${s.id}-${i}`}
              aria-current={state === 'current' ? 'step' : undefined}
              className={`rounded-md border px-2 py-1 ${
                state === 'current' ? 'border-studio-accent/60 bg-studio-accent/10 text-studio-ink' : state === 'done' ? 'border-emerald-500/30 text-emerald-200/90' : 'border-studio-line text-studio-mute'
              }`}
            >
              <span className="font-mono">{i + 1}.</span> {patient ? t(s.patient) : t(s.title)}
              {state === 'current' && !patient && s.tools.length > 0 && (
                <span className="mt-1 flex flex-wrap gap-1">
                  {s.tools.map((id) => (
                    <button key={id} type="button" onClick={() => onTool(id)} className="rounded border border-studio-accent/50 px-1.5 py-0.5 text-[11px] text-studio-accent hover:bg-studio-accent/15">
                      {name(id)}
                    </button>
                  ))}
                </span>
              )}
            </li>
          );
        })}
      </ol>

      {step && view && (
        <div className="rounded-md border border-studio-accent/40 bg-studio-bg2 px-2.5 py-2" data-testid="sim-stage">
          {patient ? (
            <p className="text-studio-ink">{t(step.patient)}</p>
          ) : (
            <>
              <p className="font-semibold text-studio-ink">{t(step.objective)}</p>
              <p className="mt-0.5 text-studio-mute">{t(step.explain)}</p>
              <p className="mt-1 text-studio-mute">
                {T('التشريح المعني: ', 'Relevant anatomy: ')}
                <span className="text-studio-ink" dir="ltr">
                  {(step.on === 'supply' || step.goal === 'clip'
                    ? [T(`أوعية ${plan.target.structures[0]?.nameEn ?? plan.target.label} (غير ممثَّلة منفصلة في الأطلس)`, `Vessels of the ${plan.target.structures[0]?.nameEn ?? plan.target.label} (not modelled separately in the atlas)`)].concat(
                        protect.arteries.length ? [T(`احمِ: ${protect.arteries.slice(0, 2).join('، ')}`, `protect: ${protect.arteries.slice(0, 2).join(', ')}`)] : []
                      )
                    : step.on === 'wall' || step.on === 'incision' || step.goal === 'close'
                      ? [T('جدار الجسم: الجلد، الدهن، اللفافة، العضل', 'Body wall: skin, fat, fascia, muscle')]
                      : step.on === 'access'
                        ? [T('وعاء الدخول', 'The access vessel')]
                        : [...new Set(plan.target.structures.map((e) => e.nameEn))].slice(0, 3).concat(plan.target.structures.length ? [] : [plan.target.label])
                  ).join('، ')}
                </span>
              </p>
              <p className="mt-1 text-studio-mute">
                {T('الأدوات: ', 'Instruments: ')}
                <span className="text-studio-ink">{step.tools.length ? step.tools.map(name).join('، ') : name('needle_holder')}</span>
              </p>
              <p className="mt-1 text-[10px] text-studio-mute">{T('نص تعليمي عام مولَّد، غير مراجَع.', 'General teaching text, generated and not reviewed.')}</p>
            </>
          )}
          {mode === 'learner' &&
            (() => {
              const { options, right } = checkpointOptions(step, tray, view.step + plan.code.length);
              if (options.length < 2) return null;
              const mine = answer?.step === view.step ? answer.tool : null;
              return (
                <div className="mt-2 border-t border-studio-line pt-2" data-testid="sim-checkpoint">
                  <p className="flex items-center gap-1 font-semibold text-studio-ink">
                    <BookOpenCheck className="h-3.5 w-3.5" />
                    {T('أيّ أداة تناسب هذه الخطوة؟', 'Which instrument fits this step?')}
                  </p>
                  <div className="mt-1 flex flex-wrap gap-1">
                    {options.map((id) => {
                      const chosen = mine === id;
                      const ok = right.has(id);
                      return (
                        <button
                          key={id}
                          type="button"
                          disabled={mine !== null}
                          onClick={() => setAnswer({ step: view.step, tool: id })}
                          data-testid={`sim-checkpoint-${id}`}
                          className={`rounded border px-1.5 py-0.5 text-[11px] ${chosen ? (ok ? 'border-emerald-500 bg-emerald-500/15 text-emerald-100' : 'border-red-500 bg-red-500/15 text-red-100') : mine && ok ? 'border-emerald-500/60 text-emerald-200' : 'border-studio-line text-studio-ink hover:bg-studio-bg'}`}
                        >
                          {name(id)}
                        </button>
                      );
                    })}
                  </div>
                  {mine && (
                    <p className={`mt-1 ${right.has(mine) ? 'text-emerald-200' : 'text-red-200'}`} role="status">
                      {right.has(mine) ? T('صحيح. استخدمها الآن على النموذج.', 'Right. Now use it on the model.') : T('ليست الأنسب لهذه الخطوة. الأداة المناسبة مظلّلة بالأخضر.', 'Not the best fit for this step. The right one is marked in green.')}
                    </p>
                  )}
                </div>
              );
            })()}
        </div>
      )}
        </>
      )}

      {showTray && !patient && (
        <div data-testid="sim-tray-dock">
          <div className="mb-1.5 flex items-center justify-between gap-2">
            <h4 className="text-[11px] font-semibold text-studio-mute">{T('صينية الأدوات', 'Instrument tray')}</h4>
            <button
              type="button"
              role="radio"
              aria-checked={tool === 'camera'}
              data-testid="sim-tool-camera"
              onClick={() => onTool('camera')}
              title={`${name('camera')}: ${howTo('camera')}`}
              aria-label={name('camera')}
              className={`rounded-md border p-1 ${tool === 'camera' ? 'border-studio-accent bg-studio-accent/15 text-studio-ink' : 'border-studio-line text-studio-mute hover:text-studio-ink'}`}
            >
              <Move3d className="h-3.5 w-3.5" />
            </button>
          </div>
          <div className="space-y-2" role="radiogroup" aria-label={T('الأداة في اليد', 'Instrument in hand')} data-testid="sim-tray">
            {TOOL_GROUPS.map((g) => {
              const ids = tray.filter((id) => id !== 'camera' && g.actions.includes(toolAction(id)));
              if (!ids.length) return null;
              return (
                <div key={g.id} data-testid={`sim-tray-group-${g.id}`}>
                  <p className="mb-0.5 text-[10px] text-studio-mute/80">{T(g.ar, g.en)}</p>
                  <div className="space-y-0.5">
                    {ids.map((id) => {
                      const Icon = ACTION_ICON[toolAction(id)] ?? Package;
                      const on = tool === id;
                      return (
                        <button
                          key={id}
                          type="button"
                          role="radio"
                          aria-checked={on}
                          data-testid={`sim-tool-${id}`}
                          onClick={() => onTool(id)}
                          title={`${name(id)}: ${howTo(id)}`}
                          className={`flex w-full items-center gap-1.5 rounded-md px-1.5 py-1 text-start leading-tight ${on ? 'bg-studio-accent/15 text-studio-ink ring-1 ring-studio-accent' : 'text-studio-mute hover:bg-studio-bg hover:text-studio-ink'}`}
                        >
                          <Icon className="h-3.5 w-3.5 shrink-0 opacity-80" />
                          <span className="min-w-0 flex-1 truncate">{name(id)}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>
          <p className="mt-2 border-t border-studio-line/60 pt-1.5 text-[11px] text-studio-mute" data-testid="sim-howto">
            {howTo(tool)}
            {tool !== 'camera' && T('. للتدوير اختر الكاميرا أو اسحب بالزر الأيمن.', '. To turn the view choose the camera, or drag with the right button.')}
          </p>
        </div>
      )}

      {showVitals && (
        <div className="space-y-1" data-testid="sim-vitals">
          <div className="flex items-center gap-2">
            <HeartPulse className={`h-3.5 w-3.5 shrink-0 ${view?.arrested ? 'text-studio-mute' : 'text-rose-400'}`} />
            <span className="shrink-0 tabular-nums text-studio-ink" title={view?.arrested ? T('القلب متوقف (على المجازة)', 'Heart arrested (on bypass)') : T('معدل النبض', 'Heart rate')}>
              {view?.arrested ? T('متوقف', 'Arrested') : T(`${bpm}/د`, `${bpm}/min`)}
            </span>
            <input
              type="range"
              min={40}
              max={150}
              value={bpm}
              disabled={view?.arrested}
              onChange={(e) => onBpm(Number(e.target.value))}
              aria-label={T('معدل النبض', 'Heart rate')}
              data-testid="sim-bpm"
              className="min-w-0 flex-1 accent-[var(--studio-accent,#38bdf8)]"
            />
          </div>
          {!patient && (
            <div className="flex items-center gap-3 text-studio-mute">
              <span className="flex items-center gap-1" title={T('فقدان دم محاكى (توضيحي)', 'Simulated blood loss (illustrative)')}>
                <Droplet className="h-3.5 w-3.5 text-red-400" />
                <span className="font-semibold tabular-nums text-studio-ink" data-testid="sim-lost">
                  {view ? Math.round(view.lost) : 0} {T('مل', 'ml')}
                </span>
              </span>
              <span className="flex items-center gap-1" title={T('الأخطاء', 'Errors')}>
                <Activity className="h-3.5 w-3.5" />
                <span className="tabular-nums text-studio-ink">{view?.errors ?? 0}</span>
              </span>
              <span className="ms-auto text-[10px]">{T('توضيحي', 'Illustrative')}</span>
            </div>
          )}
          {cardiac && (
            <button type="button" onClick={() => onArrest(!view?.arrested)} data-testid="sim-arrest" className="w-full rounded border border-studio-line px-1 py-0.5 text-[11px] text-studio-ink hover:bg-studio-bg">
              {view?.arrested ? T('أعد تشغيل القلب', 'Restart the heart') : T('أوقف القلب (جهاز القلب والرئة)', 'Arrest the heart (bypass machine)')}
            </button>
          )}
        </div>
      )}

      {showCourse && (
        <>
      {!patient && props.consequences.some((c) => c.affectedIds.length > 0) && (
        <div className="rounded-md border border-violet-400/40 bg-violet-500/10 px-2 py-1.5" data-testid="sim-consequences" role="status">
          {props.consequences
            .filter((c) => c.affectedIds.length > 0)
            .map((c) => (
              <div key={c.cause.structureId} className="mb-1 last:mb-0">
                <p className="font-semibold text-violet-100">
                  {t(CONSEQUENCE_TEXT[c.kind].title)}: {c.cause.name}
                  {c.cause.planned && <span className="font-normal text-studio-mute">{T(' (ضمن الخطة)', ' (planned)')}</span>}
                </p>
                <p className="text-studio-ink">
                  {[...new Set(c.affectedIds.map(props.nameOf))].slice(0, 6).join('، ')}
                  {c.affectedIds.length > 6 && T(` و${c.affectedIds.length - 6} غيرها`, ` and ${c.affectedIds.length - 6} more`)}
                </p>
                <p className="text-[10px] text-studio-mute">{t(CONSEQUENCE_TEXT[c.kind].model)}</p>
              </div>
            ))}
        </div>
      )}

      {view?.tissue && !patient && (
        <div className="rounded-md border border-studio-line bg-studio-bg2 px-2 py-1.5" data-testid="sim-tissue" role="status">
          <p className="font-semibold text-studio-ink">{T('النسيج المحاكى في الجرح', 'Simulated tissue at the wound')}</p>
          <p className="text-studio-mute">{[...new Set(view.tissue.layers.map((l) => (l.kind === 'muscle' || l.kind === 'tendon' ? l.nameEn : T(TISSUE_MATERIALS[l.kind].nameAr, TISSUE_MATERIALS[l.kind].nameEn))))].join(' · ')}</p>
          <p className="text-studio-ink">
            {T('ممسوك', 'Held')}: {view.tissue.held} · {T('مستويات انفصلت', 'Planes opened')}: {view.tissue.planes} · {T('تمزقات', 'Tears')}: {view.tissue.torn}
            {view.tissue.sutures > 0 && <> · {T('غرز', 'Stitches')}: {view.tissue.sutures}</>}
          </p>
          {view.tissue.maxStrain > 0.15 && <p className="text-amber-200">{T('النسيج مشدود بقوة', 'Tissue under heavy tension')}</p>}
          {view.tissue.organs.length > 0 && (
            <p className="text-studio-mute" data-testid="sim-organs">
              {T('أعضاء ليّنة', 'Soft organs')}: {view.tissue.organs.map((o) => T(ORGAN_BODIES[o.key].nameAr, ORGAN_BODIES[o.key].nameEn)).join(' · ')}
              {view.tissue.organs.map((o) => (
                <span key={o.key} className="block text-[10px]">
                  {T(ORGAN_BODIES[o.key].nameAr, ORGAN_BODIES[o.key].nameEn)}: {T(ORGAN_BODIES[o.key].heldBy.ar, ORGAN_BODIES[o.key].heldBy.en)}
                </span>
              ))}
              <span className="block text-[10px]">{T('الأربطة والمساريقا نفسها غير ممثَّلة في الأطلس.', 'The ligaments and mesentery themselves are not in the atlas.')}</span>
            </p>
          )}
          {view.tissue.organs.filter((o) => o.strain >= ORGAN_BODIES[o.key].injury.deformStrain && !o.torn).map((o) => (
            <p key={`s${o.key}`} className="text-amber-200">
              {T(`${ORGAN_BODIES[o.key].nameAr} يتمطّط بشدّة`, `${ORGAN_BODIES[o.key].nameEn} stretched hard`)}
            </p>
          ))}
          {view.tissue.organs.filter((o) => o.damaged || o.torn || o.attachmentsTorn).map((o) => (
            <p key={`h${o.key}`} className="text-red-300" data-testid="sim-organ-harm">
              {T(
                `${ORGAN_BODIES[o.key].nameAr}: ${[o.damaged && 'كدمة', o.torn && 'تمزّق الجدار', o.attachmentsTorn && 'تمزّق الارتباط'].filter(Boolean).join('، ')}`,
                `${ORGAN_BODIES[o.key].nameEn}: ${[o.damaged && 'bruised', o.torn && 'wall torn', o.attachmentsTorn && 'attachment torn'].filter(Boolean).join(', ')}`,
              )}
            </p>
          ))}
          {view.tissue.organs.filter((o) => o.tension >= 0.8).map((o) => (
            <p key={o.key} className="text-amber-200">
              {T(`${ORGAN_BODIES[o.key].nameAr} مشدود إلى حدّ ارتباطاته`, `${ORGAN_BODIES[o.key].nameEn} drawn to the limit of its attachments`)}
            </p>
          ))}
          {view.tissue.held > 0 && (
            <button type="button" className="mt-1 rounded border border-studio-line px-2 py-0.5 text-studio-ink hover:bg-studio-bg" onClick={props.onReleaseHeld} data-testid="sim-release-held">
              {T('أفلت النسيج الممسوك', 'Let go of held tissue')}
            </button>
          )}
          <p className="mt-0.5 text-[10px] text-studio-mute">
            {T('نموذج تقريبي: صلابة نسبية من مصادر نوعية، ليس محاكاة مُتحقَّقاً منها سريرياً.', 'Approximate model: relative stiffness from qualitative sources, not a clinically validated simulation.')}
          </p>
        </div>
      )}

      {view && !patient && view.openBleeds.length > 0 && (
        <div className="rounded-md border border-red-500/40 bg-red-500/10 px-2 py-1.5 text-red-100" data-testid="sim-bleeds" role="status">
          <p className="font-semibold">{T('نزف مفتوح', 'Open bleeding')}</p>
          <ul className="mt-0.5 space-y-0.5">
            {view.openBleeds.map((b) => (
              <li key={b.id} dir="ltr">
                {b.name} · {b.kind === 'artery' ? T('شرياني نابض', 'arterial, pulsatile') : b.kind === 'vein' ? T('وريدي', 'venous') : T('نزّ من النسيج', 'tissue ooze')}
              </li>
            ))}
          </ul>
          <p className="mt-0.5 text-[11px] text-red-200/90">{T('أوقفه بالمشبك أو الخياطة؛ الكيّ يوقف الأوردة الصغيرة ونزّ النسيج فقط.', 'Stop it with a clip or a suture; diathermy holds only small veins and tissue ooze.')}</p>
        </div>
      )}

      {step && !patient && (
        <p className="rounded-md border border-studio-accent/40 px-2 py-1.5 text-studio-ink" data-testid="sim-current">
          {T('الخطوة الحالية: ', 'Now: ')}
          {t(step.title)}
        </p>
      )}

      {!patient && (
      <div>
        <h4 className="mb-1 text-[11px] font-semibold text-studio-mute">{T('سجل الأحداث', 'Event log')}</h4>
        <ul className="space-y-1" data-testid="sim-events" aria-live="polite">
          {(view?.events ?? [])
            .slice(-30)
            .reverse()
            .map((e, i) => (
              <li key={`${e.at}-${i}`} className={`rounded border px-2 py-1 ${EVENT_STYLE[e.kind]}`}>
                <span className="font-mono text-[10px] opacity-70">{Math.floor(e.at / 60)}:{String(Math.floor(e.at % 60)).padStart(2, '0')}</span> {t(e.text)}
              </li>
            ))}
        </ul>
      </div>
      )}

      <details className="rounded-md border border-studio-line bg-studio-bg2 px-2.5 py-1.5" data-testid="sim-availability">
        <summary className="cursor-pointer font-semibold text-studio-ink">{T('المحتوى المتوفر لهذا الإجراء', 'Content available for this procedure')}</summary>
        <dl className="mt-1 grid grid-cols-[auto_1fr] gap-x-2 gap-y-0.5 text-studio-mute">
          <dt>{T('التشريح ثلاثي الأبعاد', '3D anatomy')}</dt>
          <dd className="text-studio-ink">
            {plan.target.match === 'exact'
              ? T('الموضع موجود في أطلس Z-Anatomy (تشريح عام)', 'Target modelled in the Z-Anatomy atlas (generic anatomy)')
              : plan.target.match === 'approximate'
                ? T('أقرب بُنى بالاسم فقط', 'Closest structures by name only')
                : T('الموضع غير ممثَّل؛ المنطقة فقط', 'Target not modelled; region only')}
          </dd>
          <dt>{T('المراحل', 'Stages')}</dt>
          <dd className="text-studio-ink">{T(`عدد المراحل ${plan.steps.length}، مولَّدة من تعريف الرمز، مسودة غير مراجَعة`, `${plan.steps.length} stages generated from the code definition; draft, not reviewed`)}</dd>
          <dt>{T('الأدوات', 'Instruments')}</dt>
          <dd className="text-studio-ink">{T(`${plan.tray.length} من سجل الأدوات؛ أشكالها رسوم LOGOS، لا نماذج ثلاثية الأبعاد مراجَعة`, `${plan.tray.length} from the instrument registry; LOGOS illustrations, no reviewed 3D models`)}</dd>
          <dt>{T('الحركة', 'Animation')}</dt>
          <dd className="text-studio-ink">{T('محاكاة تفاعلية وعرض توضيحي حيّ؛ لا رسوم متحركة مسجّلة', 'Interactive simulation and live demonstration; no prerecorded animation')}</dd>
          <dt>{T('المراجع', 'References')}</dt>
          <dd className="text-studio-ink">
            {record
              ? T(`${record.references} في سجل LOGOS المرتبط`, `${record.references} in the linked LOGOS record`)
              : T('لا مراجع مرفقة؛ التعريف من CMS ICD-10-PCS', 'None attached; the definition is from CMS ICD-10-PCS')}
          </dd>
        </dl>
        {record && (
          <p className="mt-1.5 text-studio-mute" data-testid="sim-record">
            {T('سجل LOGOS مكتوب يصف هذا الإجراء: ', 'A written LOGOS record describes this procedure: ')}
            <span className="text-studio-ink">{t(record.name)}</span> ({record.reviewed ? T('راجعه طبيب', 'clinician reviewed') : T('مسودة', 'draft')}){' '}
            <button type="button" onClick={onOpenRecord} className="text-studio-accent underline-offset-2 hover:underline" data-testid="sim-open-record">
              {T('افتح السجل', 'Open the record')}
            </button>
          </p>
        )}
      </details>
        </>
      )}
      {showTray && !patient && <p className="text-[10px] text-studio-mute">{T('أشكال الأدوات رسوم توضيحية من LOGOS وليست منتجات حقيقية.', 'Instrument shapes are LOGOS illustrations, not real products.')}</p>}
    </section>
  );
}
