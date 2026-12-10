// The doctor-screen libraries beyond orders: complaints, examination, drugs,
// prescription parts, referral reasons and report lines.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { loadTerminologyLibrary, searchTerminologyLibrary } from '@/lib/terminology/library';
import type { TypeaheadField } from '@/lib/medical-typeahead-index';

const DIR = join(process.cwd(), 'public', 'terminology');
const FIELDS: Partial<Record<TypeaheadField, number>> = {
  hx: 20000,
  examination: 2500,
  medication: 2400,
  lab_request: 1600,
  procedure_request: 800,
  referral_reason: 350,
  report: 150,
  dosage: 120,
  frequency: 100,
  route: 20,
  duration: 50,
};

function entriesOf(field: string): Array<[string, string, string]> {
  return JSON.parse(readFileSync(join(DIR, `${field}.json`), 'utf8')).entries;
}

describe('expanded autotyping libraries', () => {
  for (const [field, min] of Object.entries(FIELDS)) {
    it(`${field} has at least ${min} unique, bilingual entries`, () => {
      const entries = entriesOf(field);
      expect(entries.length).toBeGreaterThanOrEqual(min!);
      const keys = entries.map(([en]) => en.toLowerCase());
      expect(new Set(keys).size).toBe(keys.length);
      for (const [en, ar, badge] of entries) {
        expect(en.trim()).toBe(en);
        if (ar !== en) expect(ar).toMatch(/[؀-ۿ]/);
        expect(ar).not.toMatch(/undefined|NaN|لـال/);
        expect(en).not.toMatch(/undefined|NaN/);
        expect(badge.length).toBeGreaterThan(0);
      }
    });
  }

  it('manifest counts match the files', () => {
    const manifest = JSON.parse(readFileSync(join(DIR, 'manifest.json'), 'utf8'));
    for (const field of Object.keys(FIELDS)) expect(manifest.files[field].count).toBe(entriesOf(field).length);
  });
});

describe('expanded library search', () => {
  const hadWindow = 'window' in globalThis;

  beforeAll(async () => {
    if (!hadWindow) (globalThis as Record<string, unknown>).window = globalThis;
    vi.stubGlobal('fetch', async (url: string) => {
      const file = String(url).replace(/^\/terminology\//, '');
      return { ok: true, json: async () => JSON.parse(readFileSync(join(DIR, file), 'utf8')) };
    });
    for (const field of Object.keys(FIELDS)) {
      expect(await loadTerminologyLibrary(field as TypeaheadField)).not.toBeNull();
    }
  });

  afterAll(() => {
    vi.unstubAllGlobals();
    if (!hadWindow) delete (globalThis as Record<string, unknown>).window;
  });

  const cases: Array<[TypeaheadField, string, RegExp]> = [
    ['hx', 'fever for 3 days', /^Fever for 3 days$/],
    ['hx', 'headache at night', /^Headache, at night$/],
    ['examination', 'bp 140/90', /Blood pressure 140\/90 mmHg/],
    ['examination', 'temperature 38.5', /Temperature 38\.5 °C/],
    ['examination', 'limited range left knee', /Limited range of motion of the left knee/],
    ['medication', 'panadol 500', /Panadol 500 mg tablet \(Paracetamol\)/],
    ['lab_request', 'culture sputum', /Culture and sensitivity — sputum/],
    ['procedure_request', 'suturing finger', /Suturing of laceration — finger/],
    ['frequency', 'every 8 hours', /^Every 8 hours$/],
    ['duration', '10 days', /^10 days$/],
    ['report', 'sick leave 3', /Sick leave granted for 3 days/],
  ];
  for (const [field, query, expected] of cases) {
    it(`${field}: "${query}" finds ${expected}`, () => {
      const results = searchTerminologyLibrary({ field, query, limit: 10 });
      expect(results.map((r) => r.text).some((t) => expected.test(t))).toBe(true);
    });
  }

  it('stays fast on the complaint library', () => {
    const queries = ['fev', 'fever for', 'pain in the left', 'cough at night', 'صداع', 'ألم في', 'vomit', 'headache for 2'];
    for (const q of queries) searchTerminologyLibrary({ field: 'hx', query: q }); // warm up
    const start = performance.now();
    for (const q of queries) searchTerminologyLibrary({ field: 'hx', query: q });
    expect((performance.now() - start) / queries.length).toBeLessThan(40);
  });
});
