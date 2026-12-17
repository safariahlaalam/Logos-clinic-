// Rules of the interactive simulation, without any 3D: what each instrument does, when a
// step of the composed plan counts as done, which cuts bleed and what stops the bleeding.
// The scene (simScene.ts) turns mouse actions into acts; this module answers with effects.
//
// Bleeding rates and the blood-loss total are illustrative simulation values that make
// the consequences of an action visible; they are not clinical estimates.

import type { Bilingual } from '@/lib/studio/types';
import type { ComposedProcedure, SimStep } from './compose';

export type ToolAction =
  | 'cut' | 'saw' | 'clip' | 'cautery' | 'suture' | 'suction' | 'grasp' | 'retract' | 'port' | 'puncture'
  | 'navigate' | 'scope' | 'device' | 'energy' | 'drain' | 'remove' | 'camera';

const ACTION_OF: Record<string, ToolAction> = {
  scalpel: 'cut', surgical_scissors: 'cut', lap_scissors: 'cut',
  electrosurgery: 'cautery', hook_diathermy: 'cautery', bipolar_forceps: 'cautery', harmonic_scalpel: 'cautery',
  sternal_saw: 'saw', cranial_drill: 'saw', oscillating_saw: 'saw', bone_drill: 'saw',
  clip_applier: 'clip', ligature: 'clip', vascular_clamp: 'clip', embolisation_coil: 'clip', haemostat: 'clip',
  needle_holder: 'suture', lap_needle_driver: 'suture', sutures: 'suture', sternal_wires: 'suture', stapler: 'suture', closure_device: 'suture',
  suction_irrigation: 'suction',
  hand: 'grasp', dissecting_forceps: 'grasp', lap_grasper: 'grasp', maryland_dissector: 'grasp', tissue_forceps: 'grasp',
  hand_retractor: 'retract', self_retractor: 'retract', rib_spreader: 'retract', sternal_retractor: 'retract',
  trocar: 'port', arthroscope: 'port', veress_needle: 'puncture', insufflator: 'puncture',
  access_needle: 'puncture', vascular_sheath: 'puncture', biopsy_needle: 'puncture',
  guidewire: 'navigate', catheter: 'navigate',
  laparoscope: 'scope', thoracoscope: 'scope', endoscope: 'scope', cystoscope: 'scope',
  retrieval_bag: 'remove',
  drain: 'drain',
  ablation_probe: 'energy', ablation_catheter: 'energy', lithotripter: 'energy', mapping_electrode: 'energy',
};

/** What an instrument does in the simulator; implants and catheters place a device. */
export function toolAction(tool: string): ToolAction {
  if (tool === 'camera') return 'camera';
  return ACTION_OF[tool] ?? 'device';
}

/** Instruments whose drag cuts. Energy instruments cut and seal small veins. */
export const CUTTING: ReadonlySet<ToolAction> = new Set(['cut', 'cautery', 'saw']);

export type HitKind = 'wall' | 'artery' | 'vein' | 'heart' | 'nerve' | 'organ' | 'bone' | 'other';
export type HitRole = 'target' | 'supply' | 'protect' | 'other';

export interface SimHit {
  structureId: string;
  name: string;
  kind: HitKind;
  role: HitRole;
  /** Inside an open incision or port. */
  onIncision?: boolean;
  /** Rough calibre in cm (smallest box dimension), for vessels. */
  calibre?: number;
}

export interface Bleed {
  id: number;
  structureId: string;
  name: string;
  kind: 'artery' | 'vein' | 'organ';
  /** Illustrative flow in ml/s at the peak of the beat. */
  rate: number;
  stopped: boolean;
}

/** A vessel or nerve that has been divided, on purpose or not: its downstream consequences follow from it. */
export interface Divided {
  structureId: string;
  name: string;
  kind: 'artery' | 'vein' | 'nerve';
  /** Part of the plan (the step divides it, or it was clipped or sealed first). */
  planned: boolean;
}

export type EventKind = 'step' | 'done' | 'error' | 'warning' | 'info';
export interface SimEvent {
  at: number;
  kind: EventKind;
  text: Bilingual;
}

export interface SimState {
  plan: ComposedProcedure;
  step: number;
  progress: number;
  openings: number;
  closed: number;
  retracted: boolean;
  clipped: Set<string>;
  bleeds: Bleed[];
  /** Vessels and nerves divided so far, in order. */
  divided: Divided[];
  /** Illustrative simulated blood loss, ml. */
  lost: number;
  removed: boolean;
  arrested: boolean;
  events: SimEvent[];
  errors: number;
  done: boolean;
  elapsed: number;
  /** Whether the vessel used for access (femoral or radial) is part of the model on show. */
  accessInView: boolean;
}

export type SimAct =
  | { type: 'stroke'; tool: string; hits: SimHit[]; onWall: boolean; length: number }
  | { type: 'tap'; tool: string; hit: SimHit | null; bleed?: number };

export interface SimEffect {
  incise?: boolean;
  saw?: boolean;
  port?: boolean;
  retract?: boolean;
  close?: boolean;
  removeTarget?: boolean;
  clip?: boolean;
  device?: boolean;
  energy?: boolean;
  suction?: boolean;
  scope?: boolean;
  newBleeds: Bleed[];
  stopped: number[];
  /** The act completed the step (the plan moved on). */
  advanced: boolean;
}

const B = (en: string, ar: string): Bilingual => ({ en, ar });

export function startSession(plan: ComposedProcedure, opts: { accessInView?: boolean } = {}): SimState {
  const s: SimState = {
    plan,
    step: 0,
    progress: 0,
    openings: 0,
    closed: 0,
    retracted: false,
    clipped: new Set(),
    bleeds: [],
    divided: [],
    lost: 0,
    removed: false,
    arrested: false,
    events: [],
    errors: 0,
    done: false,
    elapsed: 0,
    accessInView: opts.accessInView ?? true,
  };
  log(s, 'info', B(`Simulation of ${plan.code}: ${plan.title}`, `محاكاة ${plan.code}: ${plan.title}`));
  skipAutomatic(s);
  return s;
}

/** Tissue torn by traction oozes, once per torn structure until it is controlled; null when it already does. */
export function tearBleed(s: SimState, structureId: string, name: string, heart?: { calibre?: number }): Bleed | null {
  if (s.bleeds.some((b) => b.structureId === structureId && !b.stopped)) return null;
  // A torn heart chamber bleeds as a cut into it does: with the beat, held by a clip or suture, not diathermy.
  const kind = heart ? 'artery' : 'organ';
  const bleed: Bleed = { id: ++bleedSeq, structureId, name, kind, rate: bleedRate({ structureId, name, kind, role: 'other', calibre: heart?.calibre }), stopped: false };
  s.bleeds.push(bleed);
  return bleed;
}

/** Adds an event to the log from outside the rules (the tissue simulation reports tears). */
export function note(s: SimState, kind: EventKind, text: Bilingual) {
  log(s, kind, text);
}

export const currentStep = (s: SimState): SimStep | null => (s.done ? null : s.plan.steps[s.step] ?? null);

function log(s: SimState, kind: EventKind, text: Bilingual) {
  s.events.push({ at: s.elapsed, kind, text });
  if (s.events.length > 200) s.events.splice(0, s.events.length - 200);
  if (kind === 'error') s.errors++;
}

/** Steps with nothing to do with the mouse (positioning) pass by themselves. */
function skipAutomatic(s: SimState) {
  while (!s.done && currentStep(s)?.goal === 'position') advance(s);
}

function advance(s: SimState) {
  const step = currentStep(s);
  if (step) log(s, 'step', B(`Done: ${step.title.en}`, `تمّ: ${step.title.ar}`));
  s.step++;
  s.progress = 0;
  if (s.step >= s.plan.steps.length) {
    s.done = true;
    const active = s.bleeds.filter((b) => !b.stopped).length;
    log(
      s,
      'done',
      B(
        `Procedure finished: ${s.errors} error(s), ${active} bleed(s) still open, simulated blood loss ${Math.round(s.lost)} ml (illustrative).`,
        `انتهى الإجراء: ${s.errors} خطأ، ${active} نزف ما زال مفتوحاً، فقدان دم محاكى ${Math.round(s.lost)} مل (توضيحي).`
      )
    );
  } else skipAutomatic(s);
}

/** How many actions a step needs. */
function needed(step: SimStep, s: SimState): number {
  if (step.goal === 'port') return s.plan.route === 'arthroscopic' ? 2 : 3;
  if (step.goal === 'dissect') return 3;
  if (step.goal === 'clip' && step.on === 'supply') return 2;
  return 1;
}

const toolFits = (step: SimStep, tool: string) =>
  step.tools.length === 0 || step.tools.includes(tool) || step.tools.some((t) => toolAction(t) === toolAction(tool));

/** Illustrative flow for a cut structure. */
function bleedRate(hit: SimHit): number {
  if (hit.kind === 'organ') return 0.6;
  const d = Math.max(0.1, hit.calibre ?? 0.3);
  const r = Math.min(25, Math.max(0.5, d * 4));
  return hit.kind === 'vein' ? r * 0.5 : r;
}

let bleedSeq = 0;

/** Records a divided vessel or nerve once. */
function divide(s: SimState, hit: SimHit, planned: boolean) {
  const kind = hit.kind === 'nerve' ? 'nerve' : hit.kind === 'artery' ? 'artery' : hit.kind === 'vein' ? 'vein' : null;
  if (!kind || s.divided.some((d) => d.structureId === hit.structureId)) return;
  s.divided.push({ structureId: hit.structureId, name: hit.name, kind, planned });
}

function cutStructure(s: SimState, hit: SimHit, action: ToolAction, step: SimStep | null, fx: SimEffect) {
  const isTargetStep = step && (step.goal === 'divide' || step.goal === 'dissect') && hit.role === 'target';
  if (hit.kind === 'nerve') {
    if (isTargetStep && step!.goal === 'divide') {
      divide(s, hit, true);
      return;
    }
    divide(s, hit, false);
    log(s, 'error', B(`Nerve cut: ${hit.name}. Nerves near the field must be identified and protected.`, `قطع عصب: ${hit.name}. يجب تحديد الأعصاب القريبة وحمايتها.`));
    return;
  }
  const vessel = hit.kind === 'artery' || hit.kind === 'vein';
  if (vessel || hit.kind === 'organ' || hit.kind === 'heart') {
    if (s.clipped.has(hit.structureId)) {
      divide(s, hit, true);
      log(s, 'info', B(`${hit.name} divided between clips: no bleeding.`, `قُطع ${hit.name} بين المشابك: لا نزف.`));
      return;
    }
    if (hit.kind === 'vein' && action === 'cautery' && (hit.calibre ?? 0.3) < 0.6) {
      divide(s, hit, true);
      log(s, 'info', B(`${hit.name}: small vein sealed by diathermy.`, `${hit.name}: وريد صغير خُتم بالكيّ.`));
      return;
    }
    if (s.bleeds.some((b) => b.structureId === hit.structureId && !b.stopped)) return;
    const kind = hit.kind === 'artery' || hit.kind === 'heart' ? 'artery' : hit.kind === 'vein' ? 'vein' : 'organ';
    const bleed: Bleed = { id: ++bleedSeq, structureId: hit.structureId, name: hit.name, kind, rate: bleedRate({ ...hit, kind: hit.kind === 'heart' ? 'artery' : hit.kind }), stopped: false };
    s.bleeds.push(bleed);
    fx.newBleeds.push(bleed);
    divide(s, hit, Boolean(isTargetStep));
    const expected = isTargetStep && hit.kind === 'organ';
    if (expected) {
      const supplyClipped = s.clipped.size > 0 || !s.plan.steps.some((x) => x.goal === 'clip');
      if (!supplyClipped) log(s, 'warning', B(`${hit.name} divided before its vessels were controlled: it bleeds.`, `قُطع ${hit.name} قبل السيطرة على أوعيته: إنه ينزف.`));
      return;
    }
    if (kind === 'artery')
      log(s, 'error', B(`Artery cut: ${hit.name}. It bleeds with every heartbeat: clip or suture it.`, `قطع شريان: ${hit.name}. ينزف مع كل نبضة: ضع مشبكاً أو خِطه.`));
    else if (kind === 'vein') log(s, 'error', B(`Vein cut: ${hit.name}. Steady dark bleeding: clip, suture or coagulate it.`, `قطع وريد: ${hit.name}. نزف داكن مستمر: مشبك أو خياطة أو كيّ.`));
    else log(s, 'error', B(`Injury to ${hit.name}, which is not part of this step.`, `إصابة ${hit.name}، وهو ليس جزءاً من هذه الخطوة.`));
  }
}

/** Stop a bleed with a clip, suture or diathermy. */
function control(s: SimState, bleed: Bleed, action: ToolAction, fx: SimEffect): boolean {
  if (bleed.stopped) return false;
  if (action === 'cautery' && bleed.kind === 'artery') {
    log(s, 'warning', B(`${bleed.name} is an arterial bleed: diathermy will not hold it. Clip or suture it.`, `${bleed.name} نزف شرياني: الكيّ لن يوقفه. ضع مشبكاً أو خِطه.`));
    return false;
  }
  bleed.stopped = true;
  fx.stopped.push(bleed.id);
  if (action === 'clip') s.clipped.add(bleed.structureId);
  const how = action === 'clip' ? B('clipped', 'بمشبك') : action === 'suture' ? B('sutured', 'بالخياطة') : B('coagulated', 'بالكيّ');
  log(s, 'info', B(`Bleeding from ${bleed.name} stopped (${how.en}).`, `توقف النزف من ${bleed.name} (${how.ar}).`));
  return true;
}

export function act(s: SimState, a: SimAct): SimEffect {
  const fx: SimEffect = { newBleeds: [], stopped: [], advanced: false };
  if (s.done && a.type === 'stroke') return fx;
  const action = toolAction(a.tool);
  const step = currentStep(s);
  const before = s.step;
  const done = () => {
    s.progress++;
    if (step && s.progress >= needed(step, s)) advance(s);
  };

  if (a.type === 'stroke') {
    if (!CUTTING.has(action)) return fx;
    const onTarget = a.hits.some((h) => h.role === 'target');
    for (const hit of a.hits) if (hit.kind !== 'wall' && hit.kind !== 'bone' && hit.kind !== 'other') cutStructure(s, hit, action, step, fx);
    if (a.onWall && action !== 'saw' && a.length >= 1) fx.incise = true;
    if (action === 'saw' && (a.onWall || a.hits.some((h) => h.kind === 'bone'))) fx.saw = true;
    if (!step) return fx;
    const fits = toolFits(step, a.tool);
    if (step.goal === 'incise' && fits && a.onWall && a.length >= 3) done();
    else if (step.goal === 'divide' && step.on === 'wall' && action === 'saw' && fx.saw) done();
    else if (step.goal === 'divide' && step.on === 'target' && onTarget) done();
    else if (step.goal === 'divide' && step.on === 'supply' && a.hits.some((h) => h.role !== 'target' && h.kind !== 'artery' && h.kind !== 'vein' && h.kind !== 'nerve')) done();
    else if (step.goal === 'dissect' && action === 'cautery' && a.hits.some((h) => h.role === 'target' || h.role === 'supply')) done();
    else if (step.goal === 'port' && fits && a.onWall) {
      fx.port = true;
      s.openings++;
      done();
    }
    if (fx.incise) s.openings = Math.max(s.openings, 1);
    fx.advanced = s.step !== before;
    return fx;
  }

  // Taps
  const hit = a.hit;
  const bleed = a.bleed != null ? s.bleeds.find((b) => b.id === a.bleed && !b.stopped) : hit ? s.bleeds.find((b) => b.structureId === hit.structureId && !b.stopped) : undefined;
  if (bleed && (action === 'clip' || action === 'suture' || action === 'cautery')) {
    control(s, bleed, action, fx);
    fx.clip = action === 'clip';
    fx.advanced = s.step !== before;
    // Stopping a bleed is also the "control" step of a bleeding-control procedure.
    if (step && step.id === 'stop') done();
    fx.advanced = s.step !== before;
    return fx;
  }
  if (action === 'suction') {
    fx.suction = true;
    if (step && step.goal === 'drain' && hit?.role === 'target') done();
    else if (step && step.id === 'find') done();
    fx.advanced = s.step !== before;
    return fx;
  }
  if (!step) return fx;
  const fits = toolFits(step, a.tool);
  const onTarget = hit?.role === 'target';
  switch (step.goal) {
    case 'retract':
      if ((action === 'retract' || action === 'grasp') && hit?.onIncision) {
        fx.retract = true;
        s.retracted = true;
        done();
      }
      break;
    case 'port':
      if (fits && hit && (hit.kind === 'wall' || hit.onIncision)) {
        fx.port = true;
        s.openings++;
        done();
      }
      break;
    case 'puncture':
      if (!fits) break;
      if (step.on === 'access' && !s.accessInView) {
        // The access vessel is not in the model on show: the puncture happens off view.
        s.openings++;
        log(s, 'info', B('Access is made at the groin, outside this view.', 'يتم الدخول من أعلى الفخذ، خارج هذا العرض.'));
        done();
      } else if (!hit) break;
      else if (step.on === 'wall' && hit.kind === 'wall') {
        fx.port = action === 'port';
        done();
      } else if (step.on === 'access' && (hit.kind === 'artery' || hit.kind === 'vein')) {
        s.openings++;
        done();
      } else if (step.on === 'target' && onTarget) done();
      break;
    case 'navigate':
    case 'scope':
      if (fits && onTarget) {
        fx.scope = step.goal === 'scope';
        fx.device = step.goal === 'navigate';
        done();
      }
      break;
    case 'dissect':
      if ((action === 'grasp' || action === 'cautery') && (onTarget || hit?.role === 'supply')) done();
      break;
    case 'clip':
      if (action !== 'clip' && !(fits && action === 'device')) break;
      if (hit && ((step.on === 'supply' && (hit.role === 'supply' || hit.kind === 'artery' || hit.kind === 'vein') && hit.role !== 'other') || (step.on === 'target' && onTarget))) {
        s.clipped.add(hit.structureId);
        fx.clip = true;
        log(s, 'info', B(`${hit.name} clipped.`, `وُضع مشبك على ${hit.name}.`));
        done();
      } else if (hit && step.on === 'supply' && (hit.kind === 'artery' || hit.kind === 'vein')) {
        s.clipped.add(hit.structureId);
        fx.clip = true;
        log(s, 'warning', B(`${hit.name} clipped, but it is not one of the target's own vessels.`, `وُضع مشبك على ${hit.name}، لكنه ليس من أوعية العضو المستهدف.`));
      }
      break;
    case 'remove':
      if ((action === 'remove' || action === 'grasp') && onTarget) {
        fx.removeTarget = true;
        s.removed = true;
        done();
      }
      break;
    case 'energy':
      if ((action === 'energy' || action === 'cautery' || fits) && onTarget) {
        fx.energy = true;
        done();
      }
      break;
    case 'drain':
      if ((action === 'drain' || fits) && onTarget) {
        fx.device = true;
        done();
      }
      break;
    case 'device':
      if (fits && onTarget) {
        fx.device = true;
        done();
      }
      break;
    case 'suture':
      if (action === 'suture' && onTarget) {
        fx.device = true;
        done();
      }
      break;
    case 'inspect':
      if (onTarget) done();
      break;
    case 'close':
      if (action !== 'suture' && !fits) break;
      if (step.on === 'access' || (hit && (hit.onIncision || hit.kind === 'wall'))) {
        fx.close = true;
        s.closed++;
        const open = s.bleeds.filter((b) => !b.stopped);
        if (open.length) log(s, 'error', B(`Closed with ${open.length} bleed(s) still open.`, `أُغلق الجرح مع ${open.length} نزف ما زال مفتوحاً.`));
        done();
      }
      break;
    default:
      break;
  }
  if (!fx.advanced && s.step === before && hit && fits && !onTarget && step.on === 'target' && step.goal !== 'dissect')
    log(s, 'warning', B(`That is ${hit.name}; this step works on ${s.plan.target.structures[0]?.nameEn ?? s.plan.target.label}.`, `هذا ${hit.name}؛ هذه الخطوة على ${s.plan.target.structures[0]?.nameEn ?? s.plan.target.label}.`));
  fx.advanced = s.step !== before;
  return fx;
}

/** Arterial flow follows the beat; an arrested heart (on bypass) leaves only a little ooze. */
export function bleedFlow(b: Bleed, pulse: number, arrested: boolean): number {
  if (b.stopped) return 0;
  if (b.kind === 'artery') return b.rate * (arrested ? 0.08 : 0.25 + 0.75 * pulse);
  return b.rate;
}

export function tick(s: SimState, dtSec: number, pulse: number) {
  s.elapsed += dtSec;
  for (const b of s.bleeds) s.lost += bleedFlow(b, pulse, s.arrested) * dtSec;
}

export function setArrested(s: SimState, arrested: boolean) {
  if (s.arrested === arrested) return;
  s.arrested = arrested;
  log(
    s,
    'info',
    arrested
      ? B('Heart arrested; circulation on the bypass machine.', 'أُوقف القلب؛ الدوران على جهاز القلب والرئة.')
      : B('Heart beating again.', 'عاد القلب إلى النبض.')
  );
}

// ---- Undo ----

/** Everything an act can change, for stepping back. */
export type SimSnapshot = Omit<SimState, 'plan'>;

export function snapshot(s: SimState): SimSnapshot {
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  const { plan, ...rest } = s;
  return structuredClone(rest);
}

/** Puts the state back as it was; bleeds become new objects (the scene relinks to them). */
export function restore(s: SimState, snap: SimSnapshot) {
  Object.assign(s, structuredClone(snap));
}

// ---- Demonstration ----

/** Where a demonstrated move acts; the viewer finds the matching point in the model. */
export type DemoWhere = 'wall' | 'incision' | 'target' | 'supply' | 'tissue' | 'access' | 'bleed';

export interface DemoMove {
  tool: string;
  type: 'stroke' | 'tap';
  where: DemoWhere;
  /** The bleed a control move stops. */
  bleed?: number;
}

const DEMO_ACTIONS: Partial<Record<SimStep['goal'], ToolAction[]>> = {
  incise: ['cut', 'cautery'],
  dissect: ['grasp', 'cautery'],
  clip: ['clip', 'device'],
  remove: ['remove', 'grasp'],
  retract: ['retract', 'grasp'],
  port: ['port'],
  suture: ['suture'],
  close: ['suture'],
};
const DEMO_FALLBACK: Partial<Record<ToolAction, string>> = {
  cut: 'scalpel', saw: 'oscillating_saw', grasp: 'dissecting_forceps', clip: 'clip_applier', suture: 'needle_holder', retract: 'self_retractor', port: 'trocar', remove: 'retrieval_bag',
};

function demoTool(step: SimStep): string {
  const want: ToolAction[] | undefined = step.goal === 'divide' ? (step.on === 'wall' ? ['saw'] : ['cut', 'cautery']) : DEMO_ACTIONS[step.goal];
  if (!want) return step.tools[0] ?? 'needle_holder';
  return step.tools.find((t) => want.includes(toolAction(t))) ?? DEMO_FALLBACK[want[0]] ?? step.tools[0] ?? 'needle_holder';
}

/**
 * The next move that performs the current step correctly (an open bleed is controlled
 * first, as a surgeon would), for demonstrations and for patients. Null when finished.
 */
export function demoMove(s: SimState): DemoMove | null {
  if (s.done) return null;
  const open = s.bleeds.find((b) => !b.stopped);
  if (open) return { tool: open.kind === 'organ' ? 'electrosurgery' : 'clip_applier', type: 'tap', where: 'bleed', bleed: open.id };
  const step = currentStep(s);
  if (!step) return null;
  const tool = demoTool(step);
  switch (step.goal) {
    case 'incise':
      return { tool, type: 'stroke', where: 'wall' };
    case 'divide':
      return { tool, type: 'stroke', where: step.on === 'wall' ? 'wall' : step.on === 'supply' ? 'tissue' : 'target' };
    case 'retract':
    case 'close':
      return { tool, type: 'tap', where: step.on === 'access' ? 'access' : 'incision' };
    case 'port':
      return { tool, type: 'tap', where: 'wall' };
    case 'puncture':
      return { tool, type: 'tap', where: step.on === 'wall' ? 'wall' : step.on === 'access' ? 'access' : 'target' };
    case 'clip':
      return { tool, type: 'tap', where: step.on === 'supply' ? 'supply' : 'target' };
    default:
      return { tool, type: 'tap', where: 'target' };
  }
}
