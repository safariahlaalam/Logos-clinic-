// Staged pathology scenarios (spec §5.2, §6.1): each stage animates real changes in the
// 3D scene. A pose is the scene state; a stage moves the pose through its keyframes.

import type { AnatomyRegionId } from '@/lib/anatomy/regions';
import type { Bilingual, ScientificReference } from './types';

export interface ScenarioPose {
  /** Skin, fasciae and muscles of the body wall. */
  wall: number;
  /** Everything else in the region that is not drawn solid. */
  context: number;
  /** Liver parenchyma. */
  liver: number;
  /** 0: the liver's own colour; 1: each segment in its own colour. */
  segments: number;
  /** Segments other than the one holding the lesion. */
  others: number;
  lesion: number;
  /** 0: no cut; 1: the cutting plane passes through the lesion's centre. */
  slice: number;
  /** 0: in place; 1: the specimen (segment and lesion) lifted clear of the liver. */
  specimen: number;
  /** 1: the specimen has been taken away. */
  removed: number;
}

export interface ScenarioKey {
  /** Fraction of the stage, 0–1. */
  at: number;
  pose: Partial<ScenarioPose>;
}

export interface ScenarioStage {
  id: string;
  title: Bilingual;
  explanation: Bilingual;
  /** Plain language, for explaining to a patient. */
  patient: Bilingual;
  /** Structures drawn solid during this stage (names from the atlas). */
  solid: string[];
  /** What the camera frames: the region, the whole liver or the lesion's segment. */
  frame: 'region' | 'liver' | 'host';
  keys: ScenarioKey[];
  seconds: number;
  /** Parts of this stage the studio cannot show yet, said plainly. */
  notShown: Bilingual[];
}

export interface LesionScenario {
  id: string;
  version: number;
  review: { status: 'draft' | 'clinician_reviewed'; reviewedBy?: string; reviewedAt?: string };
  name: Bilingual;
  summary: Bilingual;
  region: AnatomyRegionId;
  /** The whole organ, replaced by its segments while the scenario runs. */
  organ: string;
  /** Segments with their Couinaud numbers, as named in the atlas. */
  segments: Array<{ name: string; couinaud: string; colour: string }>;
  /** Segment that holds the illustrative lesion. */
  host: string;
  stages: ScenarioStage[];
  references: ScientificReference[];
}

export const REST_POSE: ScenarioPose = {
  wall: 1,
  context: 1,
  liver: 1,
  segments: 0,
  others: 1,
  lesion: 0,
  slice: 0,
  specimen: 0,
  removed: 0,
};

const FIELDS = Object.keys(REST_POSE) as Array<keyof ScenarioPose>;
const ease = (t: number) => t * t * (3 - 2 * t);

/** The scene at fraction t of a stage that starts from `start`. */
export function poseAt(start: ScenarioPose, keys: ScenarioKey[], t: number): ScenarioPose {
  const x = Math.min(1, Math.max(0, t));
  let from = { at: 0, pose: start };
  for (const key of [...keys].sort((a, b) => a.at - b.at)) {
    const to = { at: key.at, pose: { ...from.pose, ...key.pose } };
    if (x <= to.at) {
      const span = to.at - from.at;
      const k = span <= 0 ? 1 : ease((x - from.at) / span);
      const out = { ...from.pose };
      for (const f of FIELDS) out[f] = from.pose[f] + (to.pose[f] - from.pose[f]) * k;
      return out;
    }
    from = to;
  }
  return { ...from.pose };
}

/** The scene once stages 0..index-1 have played: where stage `index` starts. */
export function stageStartPose(scenario: LesionScenario, index: number): ScenarioPose {
  let pose = { ...REST_POSE };
  for (const s of scenario.stages.slice(0, Math.max(0, index))) pose = poseAt(pose, s.keys, 1);
  return pose;
}
