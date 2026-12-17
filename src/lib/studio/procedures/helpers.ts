import type { AnatomyRef, AnatomyRole, Bilingual, ProcedureStage } from '../types';

export const ZA = 'adult-whole-body-zanatomy';

export const b = (en: string, ar: string): Bilingual => ({ en, ar });

export const at = (bundleId: string, role: AnatomyRole, ...names: string[]): AnatomyRef[] => names.map((name) => ({ bundleId, name, role }));

export function stage(
  id: string,
  title: Bilingual,
  objective: Bilingual,
  explanation: Bilingual,
  patient: Bilingual,
  anatomy: string[],
  instruments: string[]
): ProcedureStage {
  return { id, title, objective, explanation, patient, anatomy, instruments, animation: null };
}
