import zlib from 'node:zlib';
import { describe, expect, it } from 'vitest';
import { COPILOT_STATE_META, deriveCopilotState } from '@/lib/clinical/copilot-state';
import { extractPdfText, parseCMap } from '@/lib/reports/pdf-text';
import { fileFingerprint, parseLabLine, parseLabText } from '@/lib/reports/lab-parse';
import { normalizeLabInput } from '@/lib/clinical/visits';
import type { PreRxReview } from '@/lib/clinical/pre-rx-review';
import type { SignificantChange } from '@/lib/clinical/visits';

const finding = (tier: 'critical' | 'important' | 'info', titleEn: string) => ({ tier, titleEn, titleAr: titleEn }) as unknown as PreRxReview['findings'][number];
const review = (...f: ReturnType<typeof finding>[]) => ({ findings: f }) as unknown as PreRxReview;
const change = (severity: 'important' | 'info', en: string) => ({ severity, en, ar: en }) as unknown as SignificantChange;

describe('copilot states', () => {
  it('has the six states, each with a label, a severity and a distinct rank', () => {
    expect(Object.keys(COPILOT_STATE_META).sort()).toEqual(['confirmation', 'important_warning', 'insight', 'neutral', 'safety_alert', 'suggestion']);
    expect(new Set(Object.values(COPILOT_STATE_META).map((m) => m.rank)).size).toBe(6);
  });

  it('nothing to say: neutral', () => {
    expect(deriveCopilotState({})).toEqual({ state: 'neutral', reasons: [] });
  });

  it('a critical review finding is a safety alert, ahead of anything the AI says', () => {
    const s = deriveCopilotState({ review: review(finding('critical', 'Allergy: penicillin'), finding('important', 'Duplicate')), aiSuggestions: 4, hasContent: true });
    expect(s.state).toBe('safety_alert');
    expect(s.reasons.map((r) => r.state)).toEqual(['safety_alert', 'important_warning', 'suggestion']);
    expect(s.reasons[0].source).toBe('rules');
    expect(s.reasons.some((r) => r.state === 'confirmation')).toBe(false); // never "ready" while something blocks
  });

  it('documentation gaps stay in the finish review unless they are a safety matter', () => {
    const gap = (tier: 'critical' | 'important', titleEn: string) => ({ ...finding(tier, titleEn), id: `point-${titleEn}` }) as ReturnType<typeof finding>;
    expect(deriveCopilotState({ review: review(gap('important', 'complaint')), hasContent: true }).state).toBe('confirmation');
    expect(deriveCopilotState({ review: review(gap('critical', 'allergies')) }).state).toBe('safety_alert');
  });

  it('important changes warn; informational changes are insights; info review findings are ignored', () => {
    expect(deriveCopilotState({ changes: [change('important', 'BP rose')] }).state).toBe('important_warning');
    expect(deriveCopilotState({ changes: [change('info', 'Weight 2 kg down')], review: review(finding('info', 'x')) }).state).toBe('insight');
  });

  it('AI suggestions only, then a clean draft ready for confirmation', () => {
    const ai = deriveCopilotState({ aiSuggestions: 2 });
    expect(ai.state).toBe('suggestion');
    expect(ai.reasons[0]).toMatchObject({ source: 'ai', en: '2 copilot suggestions waiting for you' });
    expect(deriveCopilotState({ hasContent: true }).state).toBe('confirmation');
    expect(deriveCopilotState({ hasContent: true, aiSuggestions: 1 }).state).toBe('suggestion');
  });
});

describe('reading lab lines', () => {
  it('reads name, value, unit, range and flag', () => {
    expect(parseLabLine('Hemoglobin 10.2 L g/dL 12.0 - 16.0')).toMatchObject({ test: 'Hemoglobin', value: '10.2', unit: 'g/dL', refLow: '12.0', refHigh: '16.0', flagged: true });
    expect(parseLabLine('Glucose (fasting): 105 mg/dL (70-100)')).toMatchObject({ test: 'Glucose (fasting)', value: '105', unit: 'mg/dL', refLow: '70', refHigh: '100' });
    expect(parseLabLine('Potassium 4,1 mmol/L 3,5-5,1')).toMatchObject({ value: '4.1', unit: 'mmol/L', refLow: '3.5', refHigh: '5.1', flagged: false });
    expect(parseLabLine('LDL Cholesterol 162 H mg/dL < 130')).toMatchObject({ value: '162', refLow: '', refHigh: '130', flagged: true });
    expect(parseLabLine('WBC 11.4 10^9/L 4.0-10.0')).toMatchObject({ unit: '10^9/L', refHigh: '10.0' });
    expect(parseLabLine('TSH 2.1 3.5 - 5.0 mIU/L')).toMatchObject({ unit: 'mIU/L', refLow: '3.5' });
    expect(parseLabLine('هيموغلوبين 13.5 g/dL')).toMatchObject({ test: 'هيموغلوبين', value: '13.5' });
  });

  it('skips headers, dates and lines without a value', () => {
    expect(parseLabLine('Patient Ahmed 34')).toBeNull();
    expect(parseLabLine('Date 2026 12 01')).toBeNull();
    expect(parseLabLine('COMPLETE BLOOD COUNT')).toBeNull();
    expect(parseLabLine('12.0 - 16.0')).toBeNull();
    const all = parseLabText('LOGOS Lab\nPatient Test\nHemoglobin 13 g/dL 12-16\n\nPlatelets 250 10^9/L 150-400\n');
    expect(all.map((c) => c.test)).toEqual(['Hemoglobin', 'Platelets']);
    expect(new Set(all.map((c) => c.key)).size).toBe(2);
  });

  it('fingerprints the file without keeping it', async () => {
    const fp = await fileFingerprint(new TextEncoder().encode('abc').buffer as ArrayBuffer);
    expect(fp).toBe('ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad');
  });

  it('a confirmed value may carry the report it came from; a bad fingerprint is refused', () => {
    const base = { id: 'lab1', patientId: 'p1', test: 'Hb', value: 13, unit: 'g/dL', date: '2026-12-01' };
    const ok = normalizeLabInput({ ...base, source: { fileName: 'cbc.pdf', sha256: 'A'.repeat(64) } }, '2026-12-08');
    expect(ok.source).toEqual({ fileName: 'cbc.pdf', sha256: 'a'.repeat(64) });
    expect(normalizeLabInput(base, '2026-12-08').source).toBeUndefined();
    expect(() => normalizeLabInput({ ...base, source: { fileName: 'x', sha256: 'nope' } }, '2026-12-08')).toThrow();
  });
});

/** Builds a small PDF: one page, Flate-compressed content, a ToUnicode font for Arabic. */
function buildPdf(opts: { encrypt?: boolean } = {}): Uint8Array {
  const content = [
    'BT /F1 12 Tf 50 750 Td (CBC Report) Tj',
    '0 -20 Td (Hemoglobin 10.2 L g/dL 12.0 - 16.0) Tj',
    '0 -20 Td [(Platelets) -300 (250 10^9/L 150-400)] TJ',
    'ET',
    'BT /F2 12 Tf 1 0 0 1 50 690 Tm <00010002> Tj ET',
  ].join('\n');
  const flate = zlib.deflateSync(Buffer.from(content, 'latin1'));
  const cmap = 'begincmap\n1 begincodespacerange <0000> <FFFF> endcodespacerange\n2 beginbfchar\n<0001> <0646>\n<0002> <0639>\nendbfchar\nendcmap';
  const parts: Array<string | Buffer> = ['%PDF-1.4\n'];
  parts.push('1 0 obj << /Type /Catalog /Pages 2 0 R >> endobj\n');
  parts.push('2 0 obj << /Type /Pages /Kids [3 0 R] /Count 1 /Resources << /Font << /F1 5 0 R /F2 6 0 R >> >> >> endobj\n');
  parts.push('3 0 obj << /Type /Page /Parent 2 0 R /Contents 4 0 R >> endobj\n');
  parts.push(`4 0 obj << /Length ${flate.length} /Filter /FlateDecode >> stream\n`, flate, '\nendstream endobj\n');
  parts.push('5 0 obj << /Type /Font /Subtype /Type1 /BaseFont /Helvetica >> endobj\n');
  parts.push('6 0 obj << /Type /Font /Subtype /Type0 /ToUnicode 7 0 R >> endobj\n');
  parts.push(`7 0 obj << /Length ${cmap.length} >> stream\n${cmap}\nendstream endobj\n`);
  parts.push(`trailer << /Root 1 0 R ${opts.encrypt ? '/Encrypt 8 0 R ' : ''}>>\n%%EOF`);
  return new Uint8Array(Buffer.concat(parts.map((p) => (typeof p === 'string' ? Buffer.from(p, 'latin1') : p))));
}

describe('PDF text layer, read on the clinic computer', () => {
  it('reads compressed text and Arabic through the font map, line by line', async () => {
    const r = await extractPdfText(buildPdf());
    expect(r.encrypted).toBe(false);
    expect(r.pages).toBe(1);
    expect(r.text.split('\n')).toEqual(['CBC Report', 'Hemoglobin 10.2 L g/dL 12.0 - 16.0', 'Platelets 250 10^9/L 150-400', 'نع']);
    expect(parseLabText(r.text).map((c) => [c.test, c.value])).toEqual([
      ['Hemoglobin', '10.2'],
      ['Platelets', '250'],
    ]);
  });

  it('refuses encrypted files and non-PDFs', async () => {
    expect(await extractPdfText(buildPdf({ encrypt: true }))).toEqual({ text: '', pages: 0, encrypted: true });
    await expect(extractPdfText(new TextEncoder().encode('hello'))).rejects.toThrow('Not a PDF');
  });

  it('font maps cover single codes and ranges', () => {
    const m = parseCMap('1 begincodespacerange <00> <FF> endcodespacerange 1 beginbfrange <41> <43> <0061> endbfrange');
    expect(m.bytes).toBe(1);
    expect([m.map.get(0x41), m.map.get(0x43)]).toEqual(['a', 'c']);
  });
});
