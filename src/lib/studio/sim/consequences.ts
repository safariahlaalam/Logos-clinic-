// Physiological consequences of a divided vessel or nerve (master plan §5.6): what lies beyond
// the cut, found by the same surface-connection trace the Signals tab uses. An artery: the
// arteries the traced flow from the heart reaches only through it. A vein: the veins whose
// traced return passes only through it. A nerve: its branches away from the brain and spinal
// cord. Educational: the atlas has no collateral circulation and no muscle or skin territories,
// so the result is what the model's connections imply, not a prediction for a patient.

import type { SignalMode, SignalResult } from '@/lib/anatomy/signalCore';
import type { Bilingual } from '../types';
import type { Divided } from './session';

export type ConsequenceKind = 'perfusion' | 'drainage' | 'conduction';

export interface Consequence {
  cause: Divided;
  kind: ConsequenceKind;
  /** Structures beyond the cut. */
  affectedIds: string[];
}

export const CONSEQUENCE_TEXT: Record<ConsequenceKind, { title: Bilingual; model: Bilingual }> = {
  perfusion: {
    title: { en: 'Blood supply interrupted beyond the cut', ar: 'انقطاع التروية بعد موضع القطع' },
    model: {
      en: 'Arteries that flow traced from the heart reaches only through the divided artery. Collateral vessels, which the atlas does not model, may still supply them.',
      ar: 'الشرايين التي لا يصلها الجريان المتتبَّع من القلب إلا عبر الشريان المقطوع. قد تغذيها أوعية جانبية لا يمثلها الأطلس.',
    },
  },
  drainage: {
    title: { en: 'Venous drainage interrupted', ar: 'انقطاع التصريف الوريدي' },
    model: {
      en: 'Veins whose traced return to the heart passes only through the divided vein. Other venous routes may still drain them.',
      ar: 'الأوردة التي لا تمر عودتها المتتبَّعة إلى القلب إلا عبر الوريد المقطوع. قد تصرّفها طرق وريدية أخرى.',
    },
  },
  conduction: {
    title: { en: 'Conduction interrupted beyond the cut', ar: 'انقطاع التوصيل بعد موضع القطع' },
    model: {
      en: 'Branches of the divided nerve away from the brain and spinal cord. The muscles and skin they supply are not mapped in the atlas yet; a repaired nerve recovers over months, which is not simulated.',
      ar: 'فروع العصب المقطوع بعيداً عن الدماغ والحبل الشوكي. لم تُربط بعد بالعضلات والجلد التي تغذيها؛ والعصب المُصلَح يتعافى خلال أشهر، وهذا غير محاكى.',
    },
  },
};

export function consequenceKind(d: Divided): ConsequenceKind {
  return d.kind === 'artery' ? 'perfusion' : d.kind === 'vein' ? 'drainage' : 'conduction';
}

/** The trace that finds what lies beyond a divided structure. */
export function traceRequest(d: Divided): { mode: SignalMode; stimulusId?: string; blockId?: string } {
  return d.kind === 'nerve' ? { mode: 'nerve', stimulusId: d.structureId } : { mode: d.kind, blockId: d.structureId };
}

/** Reads the structures beyond the cut from the trace's result. */
export function affectedFrom(d: Divided, r: SignalResult | null): string[] {
  if (!r) return [];
  const ids = d.kind === 'nerve' ? (r.distalIds ?? []) : r.cutOffIds;
  return ids.filter((id) => id !== d.structureId);
}

/** Every affected structure and the kind of change it shows; the first cause wins. */
export function affectedMap(consequences: Consequence[]): Map<string, ConsequenceKind> {
  const out = new Map<string, ConsequenceKind>();
  for (const c of consequences) for (const id of c.affectedIds) if (!out.has(id)) out.set(id, c.kind);
  return out;
}
