// The procedure catalogue. New procedures are records here; the viewer, resolver
// and stage player do not change per procedure.
import type { ProcedureRecord, SpecialtyId, Bilingual } from '../types';
import { APPENDECTOMY, INGUINAL_HERNIA_REPAIR, LAPAROSCOPIC_CHOLECYSTECTOMY } from './general';
import { TOTAL_HIP_REPLACEMENT, TOTAL_KNEE_REPLACEMENT } from './orthopaedic';
import { DENTAL_IMPLANT_PLACEMENT, TOOTH_EXTRACTION } from './dental';
import { CATARACT_SURGERY } from './ophthalmic';

export const PROCEDURES: ProcedureRecord[] = [
  LAPAROSCOPIC_CHOLECYSTECTOMY,
  APPENDECTOMY,
  INGUINAL_HERNIA_REPAIR,
  TOTAL_KNEE_REPLACEMENT,
  TOTAL_HIP_REPLACEMENT,
  DENTAL_IMPLANT_PLACEMENT,
  TOOTH_EXTRACTION,
  CATARACT_SURGERY,
];

export const PROCEDURES_BY_ID = new Map(PROCEDURES.map((p) => [p.id, p]));

export const SPECIALTIES: Record<SpecialtyId, Bilingual> = {
  general_surgery: { en: 'General surgery', ar: 'الجراحة العامة' },
  orthopaedic_surgery: { en: 'Orthopaedic surgery', ar: 'جراحة العظام' },
  dental_maxillofacial: { en: 'Dental and maxillofacial', ar: 'طب الأسنان وجراحة الوجه والفكين' },
  ophthalmology: { en: 'Ophthalmology', ar: 'طب العيون' },
};
