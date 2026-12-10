// src/lib/terminology/library.ts
// Large offline autotyping libraries (thousands of entries per field), built by
// scripts/terminology/build.mjs into public/terminology/*.json. The service worker
// caches them after the first load, so search keeps working offline.
//
// Search is "nearest match": every typed word may be a prefix, a substring, or a
// small typo of a word in the entry, in English or Arabic, in any order.

import { expandMedicalQueryTerms, normalizeMedicalText } from '@/lib/arabic-normalizer';
import type { TypeaheadField, TypeaheadSuggestion } from '@/lib/medical-typeahead-index';

type RawEntry = [text: string, arabic: string, badge: string];

interface IndexedEntry {
  text: string;
  arabic: string;
  badge: string;
  norm: string; // normalized "text arabic badge"
  tokens: string[];
}

interface FieldIndex {
  entries: IndexedEntry[];
  buckets: Map<string, number[]>; // first 2 chars of a token → entry indexes
}

const FIELD_FILE: Partial<Record<TypeaheadField, string>> = {
  hx: 'hx',
  examination: 'examination',
  special: 'examination',
  lab_request: 'lab_request',
  radiology_request: 'radiology_request',
  histopathology_request: 'histopathology_request',
  procedure_request: 'procedure_request',
  diagnosis: 'diagnosis',
  medication: 'medication',
  dosage: 'dosage',
  frequency: 'frequency',
  route: 'route',
  duration: 'duration',
  referral_specialty: 'referral_specialty',
  referral_reason: 'referral_reason',
  report: 'report',
};

const indexes = new Map<string, FieldIndex>();
const loading = new Map<string, Promise<FieldIndex | null>>();

// Arabic definite article and attached prepositions: "البطن", "بالبطن", "والبطن", "للبطن" → "بطن"
const ARABIC_PREFIX = /^(?:وال|بال|كال|فال|لل|ال)(?=\p{L}{2,})/u;

function tokenize(norm: string): string[] {
  return norm
    .split(/[^\p{L}\p{N}.+]+/u)
    .filter((t) => t.length > 0)
    .map((t) => (t.length >= 4 ? t.replace(ARABIC_PREFIX, '') : t));
}

function buildIndex(raw: RawEntry[]): FieldIndex {
  const entries: IndexedEntry[] = new Array(raw.length);
  const buckets = new Map<string, number[]>();
  for (let i = 0; i < raw.length; i++) {
    const [text, arabic, badge] = raw[i];
    const norm = normalizeMedicalText(`${text} ${arabic} ${badge}`);
    const tokens = Array.from(new Set(tokenize(norm)));
    entries[i] = { text, arabic, badge, norm, tokens };
    for (const t of tokens) {
      const key = t.slice(0, 2);
      let list = buckets.get(key);
      if (!list) buckets.set(key, (list = []));
      if (list[list.length - 1] !== i) list.push(i);
    }
  }
  return { entries, buckets };
}

export function hasTerminologyLibrary(field: TypeaheadField): boolean {
  return Boolean(FIELD_FILE[field]);
}

/** Loads (once) and indexes the library for a field. Resolves null when unavailable. */
export function loadTerminologyLibrary(field: TypeaheadField): Promise<FieldIndex | null> {
  const file = FIELD_FILE[field];
  if (!file || typeof window === 'undefined') return Promise.resolve(null);
  const ready = indexes.get(file);
  if (ready) return Promise.resolve(ready);
  let pending = loading.get(file);
  if (!pending) {
    pending = fetch(`/terminology/${file}.json`)
      .then((r) => (r.ok ? r.json() : null))
      .then((body: { entries?: RawEntry[] } | null) => {
        if (!body?.entries) return null;
        const idx = buildIndex(body.entries);
        indexes.set(file, idx);
        return idx;
      })
      .catch(() => null)
      .finally(() => loading.delete(file));
    loading.set(file, pending);
  }
  return pending;
}

/** Damerau-Levenshtein distance with an early exit above `max`. */
function editDistance(a: string, b: string, max: number): number {
  if (Math.abs(a.length - b.length) > max) return max + 1;
  const prev2: number[] = new Array(b.length + 1).fill(0);
  let prev: number[] = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    const cur: number[] = [i];
    let rowMin = i;
    for (let j = 1; j <= b.length; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      let v = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + cost);
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) v = Math.min(v, prev2[j - 2] + 1);
      cur[j] = v;
      if (v < rowMin) rowMin = v;
    }
    if (rowMin > max) return max + 1;
    for (let j = 0; j <= b.length; j++) prev2[j] = prev[j];
    prev = cur;
  }
  return prev[b.length];
}

/** How well one typed word matches the best word of an entry (0 = no match). */
function wordScore(q: string, tokens: string[], allowTypos = true): number {
  let best = 0;
  const typoBudget = !allowTypos ? 0 : q.length >= 7 ? 2 : q.length >= 4 ? 1 : 0;
  for (const t of tokens) {
    if (t === q) return 1;
    if (t.startsWith(q)) { best = Math.max(best, 0.92); continue; }
    if (q.length >= 3 && t.includes(q)) { best = Math.max(best, 0.6); continue; }
    if (typoBudget && best < 0.7) {
      // typo against the whole word, or against its prefix of the same length (typo while still typing)
      const whole = editDistance(q, t, typoBudget);
      const prefix = t.length > q.length ? editDistance(q, t.slice(0, q.length), typoBudget) : whole;
      const d = Math.min(whole, prefix);
      if (d <= typoBudget) best = Math.max(best, d === 1 ? 0.72 : 0.55);
    }
  }
  return best;
}

function candidateKeys(q: string): string[] {
  const keys = [q.slice(0, 2)];
  if (q.length >= 4) {
    keys.push(q[1] + q[0]); // swapped first letters ("hcest")
  }
  return keys;
}

export function searchTerminologyLibrary(params: {
  field: TypeaheadField;
  query: string;
  limit?: number;
  usage?: Record<string, number>;
}): TypeaheadSuggestion[] {
  const { field, query, limit = 8, usage = {} } = params;
  const file = FIELD_FILE[field];
  const idx = file ? indexes.get(file) : undefined;
  const norm = normalizeMedicalText(query);
  if (!idx || norm.length < 2) return [];

  // The typed phrase plus alias variants where one typed word is swapped for its alias
  // (e.g. "اوكمنتين" → "augmentin", "سونار بطن" → "ultrasound بطن"). Each variant is scored as
  // a complete query; variants score slightly lower so an exact match always wins.
  const typedWords = tokenize(norm);
  if (!typedWords.length) return [];
  const phrases: Array<{ phrase: string; words: string[]; weight: number }> = [
    { phrase: norm, words: typedWords, weight: 1 },
  ];
  typedWords.forEach((w, wi) => {
    if (w.length < 2) return;
    for (const alias of expandMedicalQueryTerms(w)) {
      const aliasWords = tokenize(alias);
      if (!aliasWords.length || alias === w) continue;
      const words = [...typedWords.slice(0, wi), ...aliasWords, ...typedWords.slice(wi + 1)];
      phrases.push({ phrase: words.join(' '), words, weight: 0.9 });
      if (phrases.length > 12) return;
    }
  });

  // Candidates: entries whose words share a 2-letter start with enough of the typed words.
  const candidates = new Set<number>();
  for (const { words } of phrases) {
    const minWords = words.length >= 3 ? words.length - 1 : words.length;
    const hits = new Map<number, number>();
    for (const w of words) {
      const seenForWord = new Set<number>();
      const keys = candidateKeys(w);
      // A typo in the first two letters of a longer word: widen to its first letter.
      const widen = w.length >= 5 && keys.every((k) => (idx.buckets.get(k)?.length ?? 0) < 3);
      for (const [key, list] of widen ? idx.buckets : keys.map((k) => [k, idx.buckets.get(k) ?? []] as const)) {
        if (widen && key[0] !== w[0]) continue;
        for (const i of list) {
          if (seenForWord.has(i)) continue;
          seenForWord.add(i);
          hits.set(i, (hits.get(i) ?? 0) + 1);
        }
      }
    }
    for (const [i, n] of hits) if (n >= minWords) candidates.add(i);
  }

  // Exact, prefix and substring matches first; the typo pass (edit distance per word) only runs
  // when those leave the list short, which keeps large libraries fast while typing.
  const scored: Array<{ i: number; score: number }> = [];
  const unmatched: number[] = [];
  const scoreEntry = (i: number, allowTypos: boolean) => {
    const e = idx.entries[i];
    let best = 0;
    for (const { phrase, words, weight } of phrases) {
      const minWords = words.length >= 3 ? words.length - 1 : words.length;
      let total = 0;
      let matched = 0;
      for (const w of words) {
        const s = wordScore(w, e.tokens, allowTypos);
        if (s > 0) { total += s; matched++; }
      }
      if (matched < minWords) continue;
      let score = (total / words.length) * 100;
      if (e.norm.startsWith(phrase)) score += 12; // whole phrase at the start
      else if (e.norm.includes(phrase)) score += 6;
      score *= weight;
      if (score > best) best = score;
    }
    if (best <= 0) return false;
    best -= Math.min(10, e.text.length / 20); // prefer shorter, more general entries
    best += Math.min(25, (usage[`${field}::${e.text}`] || 0) * 5);
    scored.push({ i, score: best });
    return true;
  };
  for (const i of candidates) if (!scoreEntry(i, false)) unmatched.push(i);
  if (scored.length < Math.max(40, limit * 4)) for (const i of unmatched) scoreEntry(i, true);

  scored.sort((a, b) => b.score - a.score);
  return scored.slice(0, limit).map(({ i, score }) => {
    const e = idx.entries[i];
    const isCode = field === 'diagnosis' && /^[A-Z]\d/.test(e.badge);
    return {
      id: `lib-${field}-${i}`,
      text: e.text,
      secondaryText: e.arabic || undefined,
      badge: e.badge || undefined,
      field,
      source: 'local' as const,
      score,
      metadata: isCode ? { icd10: e.badge } : undefined,
    };
  });
}
