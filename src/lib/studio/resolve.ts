// Assembles a procedure from the libraries (spec §6.6): which of its structures are
// in the models, which instruments have a 3D model, which stages have an animation.
// Nothing missing is ever shown as present.

import type { StructureIndexEntry } from '@/lib/anatomy/structureIndex';
import { INSTRUMENTS_BY_ID } from './instruments';
import type { AnatomyRef, InstrumentRecord, ProcedureRecord, ProcedureStage } from './types';

export interface ResolvedAnatomy {
  ref: AnatomyRef;
  /** Node ids in the model (left and right count as one structure). */
  ids: string[];
}

export interface ResolvedProcedure {
  anatomy: ResolvedAnatomy[];
  instruments: Array<{ id: string; record: InstrumentRecord | null }>;
  stages: Array<{ stage: ProcedureStage; animation: boolean }>;
  counts: { anatomyFound: number; anatomyTotal: number; instrumentModels: number; instrumentsTotal: number; animations: number; stages: number };
}

/** Index files a procedure needs, by bundle id. */
export function bundlesNeeded(p: ProcedureRecord): string[] {
  return [...new Set(p.anatomy.map((a) => a.bundleId))];
}

/** Exact, case-insensitive name match within the structure's own model. */
export function findStructure(ref: AnatomyRef, indexes: Record<string, StructureIndexEntry[] | undefined>): string[] {
  const name = ref.name.toLowerCase();
  return (indexes[ref.bundleId] ?? []).filter((e) => e.nameEn.toLowerCase() === name).map((e) => e.id);
}

export function resolveProcedure(p: ProcedureRecord, indexes: Record<string, StructureIndexEntry[] | undefined>, animations: ReadonlySet<string> = new Set()): ResolvedProcedure {
  const anatomy = p.anatomy.map((ref) => ({ ref, ids: findStructure(ref, indexes) }));
  const instruments = p.instruments.map((id) => ({ id, record: INSTRUMENTS_BY_ID.get(id) ?? null }));
  const stages = p.stages.map((stage) => ({ stage, animation: Boolean(stage.animation && animations.has(stage.animation)) }));
  return {
    anatomy,
    instruments,
    stages,
    counts: {
      anatomyFound: anatomy.filter((a) => a.ids.length).length,
      anatomyTotal: anatomy.length,
      instrumentModels: instruments.filter((i) => i.record?.model).length,
      instrumentsTotal: instruments.length,
      animations: stages.filter((s) => s.animation).length,
      stages: stages.length,
    },
  };
}
