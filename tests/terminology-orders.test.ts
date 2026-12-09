import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { loadTerminologyLibrary, searchTerminologyLibrary } from '@/lib/terminology/library';
import type { TypeaheadField } from '@/lib/medical-typeahead-index';

const DIR = join(process.cwd(), 'public', 'terminology');
const ORDER_FIELDS = {
  lab_request: 1000,
  radiology_request: 1000,
  histopathology_request: 700,
  procedure_request: 400,
} as const;

function entriesOf(field: string): Array<[string, string, string]> {
  return JSON.parse(readFileSync(join(DIR, `${field}.json`), 'utf8')).entries;
}

describe('order autotyping libraries', () => {
  for (const [field, min] of Object.entries(ORDER_FIELDS)) {
    it(`${field} has at least ${min} unique, bilingual entries`, () => {
      const entries = entriesOf(field);
      expect(entries.length).toBeGreaterThanOrEqual(min);
      const keys = entries.map(([en]) => en.toLowerCase());
      expect(new Set(keys).size).toBe(keys.length);
      for (const [en, ar, badge] of entries) {
        expect(en.trim()).toBe(en);
        expect(en.length).toBeGreaterThan(1);
        // Arabic text, or the same abbreviation used as-is in Arabic reports (e.g. "CA 125").
        if (ar !== en) expect(ar).toMatch(/[؀-ۿ]/);
        expect(ar).not.toMatch(/undefined/);
        expect(badge.length).toBeGreaterThan(0);
      }
    });
  }

  it('manifest counts match the files', () => {
    const manifest = JSON.parse(readFileSync(join(DIR, 'manifest.json'), 'utf8'));
    for (const field of Object.keys(ORDER_FIELDS)) {
      expect(manifest.files[field].count).toBe(entriesOf(field).length);
    }
  });
});

describe('order library search', () => {
  const hadWindow = 'window' in globalThis;

  beforeAll(async () => {
    if (!hadWindow) (globalThis as Record<string, unknown>).window = globalThis;
    vi.stubGlobal('fetch', async (url: string) => {
      const file = String(url).replace(/^\/terminology\//, '');
      const body = readFileSync(join(DIR, file), 'utf8');
      return { ok: true, json: async () => JSON.parse(body) };
    });
    for (const field of Object.keys(ORDER_FIELDS)) {
      expect(await loadTerminologyLibrary(field as TypeaheadField)).not.toBeNull();
    }
  });

  afterAll(() => {
    vi.unstubAllGlobals();
    if (!hadWindow) delete (globalThis as Record<string, unknown>).window;
  });

  const cases: Array<[TypeaheadField, string, RegExp]> = [
    ['lab_request', 'specific ige peanut', /Specific IgE: Peanut/],
    ['lab_request', 'brucella igm', /Brucella IgM/],
    ['lab_request', 'anti jo', /Anti-Jo-1/],
    ['lab_request', 'tacrolimus', /Tacrolimus level/],
    ['lab_request', 'chlamydia pcr urine', /Chlamydia trachomatis PCR — first-void urine/],
    ['radiology_request', 'mri left knee', /MRI left knee/],
    ['radiology_request', 'x-ray right wrist', /X-ray right wrist/],
    ['radiology_request', 'سونار الثدي', /Ultrasound .*breast/],
    ['radiology_request', 'ct guided biopsy lung', /CT-guided biopsy of lung nodule/],
    ['histopathology_request', 'ihc ttf', /TTF-1/],
    ['histopathology_request', 'cholecystectomy', /Cholecystectomy specimen/],
    ['procedure_request', 'excision lipoma back', /Excision of lipoma — back/],
    ['procedure_request', 'iud insertion', /IUD insertion/],
  ];

  for (const [field, query, expected] of cases) {
    it(`${field}: "${query}" finds ${expected}`, () => {
      const results = searchTerminologyLibrary({ field, query, limit: 8 });
      expect(results.map((r) => r.text).some((t) => expected.test(t))).toBe(true);
    });
  }

  it('stays fast on the larger libraries', () => {
    const queries = ['cbc', 'ultra', 'mri kne', 'specific ig', 'biopsy', 'رنين', 'تحليل', 'x-ray lef', 'culture', 'excision'];
    const fields = Object.keys(ORDER_FIELDS) as TypeaheadField[];
    const start = performance.now();
    let runs = 0;
    for (const field of fields) for (const q of queries) { searchTerminologyLibrary({ field, query: q }); runs++; }
    const perQuery = (performance.now() - start) / runs;
    expect(perQuery).toBeLessThan(25);
  });
});
