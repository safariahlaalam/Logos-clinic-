// Surgical Studio content records (spec §6.5). A procedure names the components it
// needs; resolve.ts checks which of them really exist in the app.

import type { AnatomyRegionId } from '@/lib/anatomy/regions';

export interface Bilingual {
  en: string;
  ar: string;
}

export type SpecialtyId = 'general_surgery' | 'orthopaedic_surgery' | 'dental_maxillofacial' | 'ophthalmology';

export type ApproachId = 'open' | 'laparoscopic' | 'endoscopic' | 'microsurgical' | 'intraoral';

/** Role of a structure in the procedure. */
export type AnatomyRole = 'target' | 'landmark' | 'at_risk' | 'context';

/** A structure, named exactly as in a model's structure index. */
export interface AnatomyRef {
  bundleId: string;
  name: string;
  role: AnatomyRole;
  /** Only this side of a paired structure (absent = every structure of that name). */
  side?: 'left' | 'right';
}

/** Whether an atlas structure is the one a reference names. */
export function refMatches(e: { nameEn: string; side?: string }, r: AnatomyRef): boolean {
  return e.nameEn.toLowerCase() === r.name.toLowerCase() && (!r.side || !e.side || e.side === r.side);
}

export interface ProcedureStage {
  id: string;
  title: Bilingual;
  objective: Bilingual;
  /** For clinicians and students. */
  explanation: Bilingual;
  /** Plain language, for explaining to a patient. */
  patient: Bilingual;
  /** Names from the procedure's anatomy list. */
  anatomy: string[];
  /** Ids from the instrument registry. */
  instruments: string[];
  /** Id in the animation registry; null until one exists. */
  animation: string | null;
}

export interface ScientificReference {
  id: string;
  title: string;
  source: string;
  year: number;
  /** Checked against PubMed when the record was written. */
  pmid?: string;
  doi?: string;
  url: string;
}

export interface ProcedureRecord {
  id: string;
  /** Content version: bump on every change of meaning. */
  version: number;
  review: { status: 'draft' | 'clinician_reviewed'; reviewedBy?: string; reviewedAt?: string };
  name: Bilingual;
  altNames: string[];
  specialty: SpecialtyId;
  /** Viewer region opened to show the procedure's anatomy. */
  region: AnatomyRegionId;
  approaches: ApproachId[];
  urgency: Array<'elective' | 'emergency'>;
  overview: Bilingual;
  patientSummary: Bilingual;
  indications: Bilingual[];
  contraindications: Bilingual[];
  anatomy: AnatomyRef[];
  instruments: string[];
  stages: ProcedureStage[];
  complications: Bilingual[];
  /** Typical course only, never a promise for one person. */
  recovery: Bilingual;
  related: string[];
  references: ScientificReference[];
}

export type InstrumentCategory = 'general' | 'laparoscopic' | 'orthopaedic' | 'dental' | 'ophthalmic' | 'implant' | 'vascular' | 'endoscopic' | 'cardiothoracic' | 'neurosurgical';

export interface InstrumentRecord {
  id: string;
  name: Bilingual;
  category: InstrumentCategory;
  purpose: Bilingual;
  /** GLB path once a reviewed model exists; null means no 3D model yet. */
  model: null | { path: string; license: string; source: string; illustration: boolean };
}
