// Clinic memory: short clinic-level facts the AI may use (specialty focus,
// preferences, pricing habits, working patterns). Never patient records:
// patient details are read live from the clinic document for each question.
//
// Kept in the clinic document for now, behind `MemoryIndex`, with simple
// word matching. Plan decision P5 (pgvector in Supabase + embeddings) can
// replace the index without changing callers.

import { normalizeMedicalText } from '@/lib/arabic-normalizer';

export type MemoryKind = 'specialty' | 'preference' | 'pricing' | 'pattern';
export const MEMORY_KINDS: readonly MemoryKind[] = ['specialty', 'preference', 'pricing', 'pattern'];
export const MAX_MEMORY_ENTRIES = 200;
export const MAX_MEMORY_TEXT = 300;

export const MEMORY_KIND_LABEL: Record<MemoryKind, [string, string]> = {
  specialty: ['التخصص', 'Specialty'],
  preference: ['تفضيل', 'Preference'],
  pricing: ['الأسعار', 'Pricing'],
  pattern: ['نمط العمل', 'Working pattern'],
};

export interface ClinicMemoryEntry {
  id: string;
  kind: MemoryKind;
  text: string;
  createdAt: string;
  createdBy: string;
  /** 'staff' when typed by a person, 'ai' when an AI proposal was confirmed. */
  origin: 'staff' | 'ai';
}

export function isMemoryError(e: unknown): e is MemoryError {
  return e instanceof MemoryError || (e instanceof Error && e.name === 'MemoryError');
}

export class MemoryError extends Error {
  constructor(public code: 'INVALID' | 'PATIENT_DATA' | 'FULL' | 'NOT_FOUND', message: string) {
    super(message);
    this.name = 'MemoryError';
  }
}

const ID_RE = /^[A-Za-z0-9_-]{6,80}$/;

/**
 * Refuses text that looks like patient data: phone or ID-like numbers, email
 * addresses, or the name of a registered patient.
 */
export function patientDataIn(text: string, patientNames: string[]): string | null {
  if (/(?:\+?\d[\s-]?){7,}/.test(text)) return 'a phone or ID number';
  if (/[^\s@]+@[^\s@]+\.[^\s@]+/.test(text)) return 'an email address';
  const t = ` ${normalizeMedicalText(text).replace(/\s+/g, ' ')} `;
  for (const name of patientNames) {
    const n = normalizeMedicalText(name).replace(/\s+/g, ' ').trim();
    // Two-word or longer names only: a single common word is not identifying.
    if (n.split(' ').length >= 2 && t.includes(` ${n} `)) return 'a patient name';
  }
  return null;
}

export function normalizeMemoryInput(raw: unknown, patientNames: string[]): Pick<ClinicMemoryEntry, 'id' | 'kind' | 'text'> {
  if (!raw || typeof raw !== 'object') throw new MemoryError('INVALID', 'Memory entry is missing.');
  const r = raw as Record<string, unknown>;
  const id = typeof r.id === 'string' ? r.id.trim() : '';
  if (!ID_RE.test(id)) throw new MemoryError('INVALID', 'Memory entry id is invalid.');
  const kind = MEMORY_KINDS.includes(r.kind as MemoryKind) ? (r.kind as MemoryKind) : null;
  if (!kind) throw new MemoryError('INVALID', 'Choose what kind of fact this is.');
  const text = typeof r.text === 'string' ? r.text.replace(/\s+/g, ' ').trim() : '';
  if (text.length < 3) throw new MemoryError('INVALID', 'Write the fact to remember.');
  if (text.length > MAX_MEMORY_TEXT) throw new MemoryError('INVALID', `Keep it under ${MAX_MEMORY_TEXT} characters.`);
  const found = patientDataIn(text, patientNames);
  if (found) throw new MemoryError('PATIENT_DATA', `Clinic memory cannot hold patient data (it contains ${found}).`);
  return { id, kind, text };
}

export function addMemory(list: ClinicMemoryEntry[], input: Pick<ClinicMemoryEntry, 'id' | 'kind' | 'text'>, by: string, at: string, origin: ClinicMemoryEntry['origin']): ClinicMemoryEntry[] {
  if (list.some((m) => m.id === input.id)) return list; // a retried request
  if (list.length >= MAX_MEMORY_ENTRIES) throw new MemoryError('FULL', `Clinic memory is full (${MAX_MEMORY_ENTRIES} facts). Remove old ones first.`);
  return [...list, { ...input, createdAt: at, createdBy: by, origin }];
}

export function removeMemory(list: ClinicMemoryEntry[], id: string): ClinicMemoryEntry[] {
  if (!list.some((m) => m.id === id)) throw new MemoryError('NOT_FOUND', 'Memory entry not found.');
  return list.filter((m) => m.id !== id);
}

/** Retrieval behind one interface, so a vector index can replace word matching (P5). */
export interface MemoryIndex {
  search(query: string, limit: number): ClinicMemoryEntry[];
}

const STOP = new Set(
  'the a an are is was be of to in on at for and or what how why when do does did we our us you your it its this that with from by any هل ما ماذا كيف لماذا متى في من على عن الى مع هذا هذه ذلك نحن هو هي كان او ثم'.split(' ').map((w) => normalizeMedicalText(w))
);
const words = (s: string) => new Set(normalizeMedicalText(s).split(/[^\p{L}\p{N}]+/u).filter((w) => w.length > 1 && !STOP.has(w)));

export function wordMatchIndex(entries: ClinicMemoryEntry[]): MemoryIndex {
  return {
    search(query, limit) {
      const q = words(query);
      if (!q.size) return entries.slice(-limit).reverse();
      return entries
        .map((e) => {
          const w = words(`${e.text} ${MEMORY_KIND_LABEL[e.kind].join(' ')}`);
          let score = 0;
          for (const x of q) if (w.has(x)) score++;
          return { e, score };
        })
        .filter((x) => x.score > 0)
        .sort((a, b) => b.score - a.score || b.e.createdAt.localeCompare(a.e.createdAt))
        .slice(0, limit)
        .map((x) => x.e);
    },
  };
}
