// What the 3D view shows for one procedure stage (spec §6.7). Only structures found in
// the models are framed or highlighted; the rest are listed as missing, never faked.

import type { ResolvedAnatomy, ResolvedProcedure } from './resolve';
import type { AnatomyRef, ProcedureStage } from './types';

export interface StageFrame {
  /** Structure the camera frames, or null when none of the stage's anatomy is in the models. */
  focus: ResolvedAnatomy | null;
  /** Structures drawn solid; everything else fades. */
  highlight: AnatomyRef[];
  /** Stage anatomy that is not in the current models. */
  missing: string[];
}

const ROLE_ORDER = { target: 0, at_risk: 1, landmark: 2, context: 3 } as const;

export function stageFrame(stage: ProcedureStage, resolved: ResolvedProcedure): StageFrame {
  const byName = new Map(resolved.anatomy.map((a) => [a.ref.name, a]));
  const listed = stage.anatomy.map((name) => byName.get(name)).filter((a): a is ResolvedAnatomy => Boolean(a));
  const found = listed.filter((a) => a.ids.length);
  const missing = stage.anatomy.filter((name) => !byName.get(name)?.ids.length);
  // Keep the stage's own order within a role, so the author decides which structure leads.
  const focus = [...found].sort((a, b) => ROLE_ORDER[a.ref.role] - ROLE_ORDER[b.ref.role])[0] ?? null;
  return { focus, highlight: found.map((a) => a.ref), missing };
}

/** Time to read a stage before playback moves on: about three words a second, 6–20 s. */
export function stageSeconds(text: string): number {
  const words = text.trim().split(/\s+/).filter(Boolean).length;
  return Math.min(20, Math.max(6, Math.round(words / 3 + 3)));
}
