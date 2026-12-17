import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { normalizeForQuote, validateCaseExtraction, caseCounts } from '@/lib/studio/caseExtraction';
import { mapCaseToAtlas, matchTerm, splitSide } from '@/lib/studio/caseMapping';
import { parseStructureIndex } from '@/lib/anatomy/structureIndex';

const entries = parseStructureIndex(JSON.parse(readFileSync(join(__dirname, '../public/models/anatomy/zanatomy-index.json'), 'utf8')));

const REPORT = `CT abdomen with contrast.
There is a 3.2 x 2.8 cm hypodense lesion in segment VI of the liver, abutting the right posterior branch of the portal vein.
No vascular invasion. The right kidney shows a simple cyst. No lymphadenopathy.
Impression: findings suspicious for hepatocellular carcinoma.`;

const MODEL_OUTPUT = {
  diagnoses: [
    { text: 'Hepatocellular carcinoma', status: 'suspected', side: '', quote: 'suspicious for hepatocellular carcinoma' },
    { text: 'Metastatic disease', status: 'confirmed', side: '', quote: 'multiple metastases' }, // not in the report
  ],
  organs: [{ text: 'Liver', side: '', quote: 'segment VI of the liver' }],
  locations: [{ text: 'Segment VI of liver', side: 'right', quote: 'segment VI of the liver' }],
  lesions: [
    {
      text: 'Hypodense hepatic lesion',
      side: '',
      sizes: [
        { value: '3.2', unit: 'cm' },
        { value: '2.8', unit: 'cm' },
        { value: '4.1', unit: 'cm' }, // not written in the quote
      ],
      quote: 'a 3.2 x 2.8 cm hypodense lesion',
    },
  ],
  vessels: [{ structure: 'Portal vein', relation: 'abutting', side: 'right', quote: 'abutting the right posterior branch of the portal vein' }],
  nerves: [],
  adjacent: [{ structure: 'Right kidney', relation: 'simple cyst', side: 'right', quote: 'The right kidney shows a simple cyst' }],
  histopathology: [],
  imaging: [{ text: 'No vascular invasion', side: '', quote: 'No vascular invasion.' }],
  labs: [{ test: 'AFP', value: '850', unit: 'ng/mL', flag: 'high', quote: 'AFP 850' }], // not in the report
  missing: ['Distance to the hepatic veins not stated'],
};

describe('case extraction checks', () => {
  const c = validateCaseExtraction(MODEL_OUTPUT, REPORT, 'ct');

  it('keeps only what the report says', () => {
    expect(c.diagnoses.map((d) => d.text)).toEqual(['Hepatocellular carcinoma']);
    expect(c.diagnoses[0].status).toBe('suspected');
    expect(c.labs).toEqual([]);
    expect(c.dropped).toBe(2);
    expect(c.imaging).toHaveLength(1);
  });

  it('keeps only sizes written in the quote, in millimetres', () => {
    expect(c.lesions[0].sizesMm).toEqual([32, 28]);
  });

  it('lists what the 3D view would need and the report leaves out', () => {
    expect(c.gaps).toEqual([]);
    const bare = validateCaseExtraction({ lesions: [{ text: 'Mass', quote: 'hypodense lesion', sizes: [] }], organs: [{ text: 'Right kidney', quote: 'right kidney', side: '' }] }, REPORT, 'ct');
    expect(bare.gaps).toEqual(expect.arrayContaining(['no_size', 'no_side', 'no_relations']));
    expect(validateCaseExtraction({}, REPORT, 'ct').gaps).toContain('no_location');
  });

  it('copes with junk from the model', () => {
    expect(validateCaseExtraction(null, REPORT, 'ct').organs).toEqual([]);
    expect(validateCaseExtraction({ organs: 'liver', lesions: [null, 3] }, REPORT, 'ct').lesions).toEqual([]);
  });

  it('matches quotes despite spacing, case and Arabic diacritics', () => {
    expect(normalizeForQuote('Segment  VI\nof the LIVER')).toBe('segment vi of the liver');
    expect(normalizeForQuote('كُتلة')).toBe('كتلة');
    const ar = validateCaseExtraction({ organs: [{ text: 'Liver', quote: 'كتلة في الكبد' }] }, 'توجد كُتلة في الكبد بحجم ٣ سم', 'ct');
    expect(ar.organs).toHaveLength(1);
  });

  it('audits counts only, never report text', () => {
    expect(caseCounts(c)).not.toMatch(/liver|carcinoma/i);
  });
});

describe('mapping a case to the atlas', () => {
  it('finds structures by their atlas names and sides', () => {
    expect(splitSide('Right kidney')).toEqual({ base: 'kidney', side: 'right' });
    expect(matchTerm('Right kidney', '', entries).map((e) => [e.nameEn, e.side])).toEqual([['Kidney', 'right']]);
    expect(matchTerm('segment 6', '', entries, 'Liver')[0].nameEn).toBe('Anterior lateral segment of liver (VI)');
    expect(matchTerm('Segment VI of liver', '', entries)[0].nameEn).toBe('Anterior lateral segment of liver (VI)');
    expect(matchTerm('Portal vein', '', entries)[0].nameEn).toBe('Hepatic portal vein');
    expect(matchTerm('right lower lobe of lung', '', entries)[0].nameEn).toBe('Inferior lobe of right lung');
    expect(matchTerm('SMA', '', entries)[0].nameEn).toBe('Superior mesenteric artery');
  });

  it('does not match vague or unknown terms', () => {
    expect(matchTerm('artery', '', entries)).toEqual([]);
    expect(matchTerm('Hepatocellular carcinoma', '', entries)).toEqual([]);
  });

  it('puts the focus on the most precise location and finds what lies next to it', () => {
    const map = mapCaseToAtlas(validateCaseExtraction(MODEL_OUTPUT, REPORT, 'ct'), entries);
    expect(map.focus.map((e) => e.nameEn)).toEqual(['Anterior lateral segment of liver (VI)']);
    expect(map.matched.find((t) => t.kind === 'vessel')?.entries[0].nameEn).toBe('Hepatic portal vein');
    expect(map.unmatched).toEqual([]);
    const near = [...map.nearby.arteries, ...map.nearby.veins, ...map.nearby.organs].map((e) => e.nameEn);
    expect(near.length).toBeGreaterThan(0);
    // The named structures are not repeated as "nearby".
    expect(near).not.toContain('Hepatic portal vein');
  });
});
