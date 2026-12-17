import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { linkedCount, parsePcsCatalogue, searchPcs } from '@/lib/studio/pcsCatalogue';

const sample = {
  version: '2027',
  source: 'test',
  bodyParts: [
    ['Femoral Artery, Right', 'Body Part', 'right', ['Femoral artery']],
    ['Gallbladder', 'Body Part', '', ['Gallbladder']],
    ['Cerebral Ventricle', 'Body Part', '', []],
  ],
  codes: [
    '041K09H\tBypass Right Femoral Artery to Right Femoral Artery with Autologous Venous Tissue, Open Approach\t0',
    '0FT44ZZ\tResection of Gallbladder, Percutaneous Endoscopic Approach\t1',
    '0016070\tBypass Cerebral Ventricle to Nasopharynx with Autologous Tissue Substitute, Open Approach\t2',
    'broken line',
  ].join('\n'),
};

describe('ICD-10-PCS catalogue', () => {
  const cat = parsePcsCatalogue(sample)!;

  it('parses codes and skips malformed lines', () => {
    expect(cat.codes).toEqual(['041K09H', '0FT44ZZ', '0016070']);
    expect(linkedCount(cat)).toBe(2);
    expect(parsePcsCatalogue({ codes: 1 })).toBeNull();
  });

  it('finds titles holding every word, in order', () => {
    const r = searchPcs(cat, 'bypass open');
    expect(r.results.map((x) => x.code)).toEqual(['041K09H', '0016070']);
    expect(searchPcs(cat, 'resection gallbladder').results[0].bodyPart?.atlas).toEqual(['Gallbladder']);
  });

  it('searches by code prefix and can keep only codes with anatomy', () => {
    expect(searchPcs(cat, '0ft4').results.map((x) => x.code)).toEqual(['0FT44ZZ']);
    expect(searchPcs(cat, 'bypass', { withAnatomy: true }).results.map((x) => x.code)).toEqual(['041K09H']);
    expect(searchPcs(cat, 'b').total).toBe(0);
  });

  it('limits results but counts all matches', () => {
    const r = searchPcs(cat, 'approach', { limit: 1 });
    expect(r.total).toBe(3);
    expect(r.results).toHaveLength(1);
  });

  it('the shipped catalogue links only to structures that exist in the atlas', () => {
    const root = join(__dirname, '..');
    const shipped = parsePcsCatalogue(JSON.parse(readFileSync(join(root, 'public/terminology/procedures-icd10pcs.json'), 'utf8')))!;
    const names = new Set(
      (JSON.parse(readFileSync(join(root, 'public/models/anatomy/zanatomy-index.json'), 'utf8')).structures as unknown[][]).map((s) => s[1])
    );
    expect(shipped.codes.length).toBeGreaterThan(70000);
    for (const p of shipped.bodyParts) for (const n of p.atlas) expect(names.has(n)).toBe(true);
  });
});
