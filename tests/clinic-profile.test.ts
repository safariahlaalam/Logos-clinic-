import { describe, expect, it } from 'vitest';
import {
  aiUseAllowed,
  DEFAULT_AI_PREFERENCES,
  normalizeAiPreferences,
  normalizeBrandingUpdate,
  normalizeClinicNames,
  normalizeTemplateInput,
  validImageDataUrl,
} from '@/lib/clinic-profile';
import { detectKind, matchPatient, normalizeDocumentInput, parseDicom, parsePdf } from '@/lib/import/documents';

// ---------------------------------------------------------------------------
// Synthetic DICOM builder (little endian)
// ---------------------------------------------------------------------------

const LONG = new Set(['OB', 'OW', 'SQ', 'UN', 'UT']);
function pad(s: string): Uint8Array {
  const b = new TextEncoder().encode(s);
  return b.length % 2 ? Uint8Array.from([...b, 0x20]) : b;
}
function el(group: number, element: number, vr: string, value: Uint8Array, explicit: boolean, undefinedLength = false): Uint8Array {
  const out: number[] = [];
  const u16 = (n: number) => out.push(n & 0xff, (n >> 8) & 0xff);
  const u32 = (n: number) => out.push(n & 0xff, (n >>> 8) & 0xff, (n >>> 16) & 0xff, (n >>> 24) & 0xff);
  u16(group);
  u16(element);
  const len = undefinedLength ? 0xffffffff : value.length;
  if (explicit) {
    out.push(vr.charCodeAt(0), vr.charCodeAt(1));
    if (LONG.has(vr)) {
      u16(0);
      u32(len);
    } else u16(len);
  } else u32(len);
  return Uint8Array.from([...out, ...value]);
}
const cat = (...parts: Uint8Array[]) => Uint8Array.from(parts.flatMap((p) => [...p]));
const raw = (...n: number[]) => Uint8Array.from(n);
const u32le = (n: number) => raw(n & 0xff, (n >>> 8) & 0xff, (n >>> 16) & 0xff, (n >>> 24) & 0xff);

function part10(transferSyntax: string, dataset: Uint8Array): Uint8Array {
  const tsEl = el(0x0002, 0x0010, 'UI', pad(transferSyntax + '\0'), true);
  const groupLen = el(0x0002, 0x0000, 'UL', u32le(tsEl.length), true);
  return cat(new Uint8Array(128), new TextEncoder().encode('DICM'), groupLen, tsEl, dataset);
}

function dataset(explicit: boolean): Uint8Array {
  // An undefined-length sequence with a nested undefined-length item sits before the patient tags.
  const innerItem = cat(raw(0xfe, 0xff, 0x00, 0xe0), u32le(0xffffffff), el(0x0008, 0x0100, 'SH', pad('CODE1'), explicit), raw(0xfe, 0xff, 0x0d, 0xe0, 0, 0, 0, 0));
  const seq = cat(el(0x0008, 0x1110, 'SQ', new Uint8Array(0), explicit, true), innerItem, raw(0xfe, 0xff, 0xdd, 0xe0, 0, 0, 0, 0));
  return cat(
    el(0x0008, 0x0020, 'DA', pad('20230514'), explicit),
    el(0x0008, 0x0060, 'CS', pad('CR'), explicit),
    el(0x0008, 0x0080, 'LO', pad('Baghdad Imaging'), explicit),
    seq,
    el(0x0008, 0x1030, 'LO', pad('CHEST PA'), explicit),
    el(0x0010, 0x0010, 'PN', pad('JASIM^AHMED KARIM'), explicit),
    el(0x0010, 0x0020, 'LO', pad('LG-10452'), explicit),
    el(0x0010, 0x0030, 'DA', pad('19820301'), explicit),
    el(0x0018, 0x0015, 'CS', pad('CHEST'), explicit),
    el(0x7fe0, 0x0010, 'OW', new Uint8Array(16), explicit)
  );
}

describe('DICOM metadata', () => {
  it('reads explicit VR little endian Part 10 files and skips nested sequences', () => {
    const meta = parseDicom(part10('1.2.840.10008.1.2.1', dataset(true)));
    expect(meta).toMatchObject({
      patientName: 'JASIM AHMED KARIM',
      patientId: 'LG-10452',
      birthDate: '1982-03-01',
      studyDate: '2023-05-14',
      modality: 'CR',
      studyDescription: 'CHEST PA',
      bodyPart: 'CHEST',
      institution: 'Baghdad Imaging',
    });
  });

  it('reads implicit VR datasets (Part 10 and bare)', () => {
    expect(parseDicom(part10('1.2.840.10008.1.2', dataset(false))).patientId).toBe('LG-10452');
    expect(parseDicom(dataset(false)).studyDate).toBe('2023-05-14');
    expect(detectKind('scan.dcm', part10('1.2.840.10008.1.2', dataset(false)))).toBe('dicom');
  });

  it('rejects files that are not DICOM and stops cleanly at a cut-off file', () => {
    expect(() => parseDicom(new TextEncoder().encode('hello world, this is not dicom'))).toThrow(/DICOM/);
    const truncated = part10('1.2.840.10008.1.2.1', dataset(true)).subarray(0, 200);
    const partial = parseDicom(truncated);
    expect(partial.studyDate).toBe('2023-05-14');
    expect(partial.patientId).toBeUndefined();
  });
});

describe('PDF metadata', () => {
  const pdf = (body: string) => new TextEncoder().encode(`%PDF-1.4\n${body}\n%%EOF`);
  it('reads page count, title and creation date', () => {
    const m = parsePdf(
      pdf('1 0 obj << /Type /Catalog /Pages 2 0 R >> endobj\n2 0 obj << /Type /Pages /Kids [3 0 R 4 0 R] /Count 2 >> endobj\n9 0 obj << /Title (Lab report \\(CBC\\)) /CreationDate (D:20210817093000+03\'00\') >> endobj')
    );
    expect(m).toEqual({ pages: 2, title: 'Lab report (CBC)', createdDate: '2021-08-17' });
  });
  it('reads UTF-16 hex titles and XMP dates', () => {
    const m = parsePdf(pdf('<< /Title <FEFF062A0642063106CC0631> >>\n<xmp:CreateDate>2019-02-03T10:00:00Z</xmp:CreateDate>'));
    expect(m.title).toBe('تقریر');
    expect(m.createdDate).toBe('2019-02-03');
  });
  it('rejects non-PDF bytes', () => {
    expect(() => parsePdf(new TextEncoder().encode('not a pdf'))).toThrow(/PDF/);
  });
});

describe('matching documents to patients', () => {
  const patients = [
    { id: 'p1', fullName: 'أحمد كريم جاسم', patientCode: 'LG-10452', legacyId: '771' },
    { id: 'p2', fullName: 'Ahmed Karim Jasim', patientCode: 'LG-10460', dateOfBirth: '1982-03-01' },
    { id: 'p3', fullName: 'Ahmed Karim Jasim', patientCode: 'LG-10461', dateOfBirth: '1990-01-01' },
  ];
  it('prefers the patient code, then the old file number', () => {
    expect(matchPatient(patients, { identifier: 'lg-10452' })).toEqual({ patientId: 'p1', reason: 'code' });
    expect(matchPatient(patients, { identifier: '771' })).toEqual({ patientId: 'p1', reason: 'legacy_id' });
    expect(matchPatient(patients, { fileName: 'report LG-10460 2021.pdf' })).toEqual({ patientId: 'p2', reason: 'code' });
  });
  it('matches names in any order but refuses ambiguous names unless birth date decides', () => {
    expect(matchPatient(patients, { name: 'JASIM AHMED KARIM' })).toBeNull();
    expect(matchPatient(patients, { name: 'JASIM AHMED KARIM', birthDate: '1982-03-01' })).toEqual({ patientId: 'p2', reason: 'name_birth' });
    expect(matchPatient(patients, { name: 'جاسم أحمد كريم' })).toEqual({ patientId: 'p1', reason: 'name' });
  });
  it('validates index entries on the server', () => {
    const ok = normalizeDocumentInput({ id: 'doc-abcdef12', patientId: 'p1', kind: 'dicom', fileName: 'x.dcm', sizeBytes: 1000, sha256: 'a'.repeat(64), originalDate: '2023-05-14', modality: 'CR' });
    expect(ok).toMatchObject({ originalDate: '2023-05-14', modality: 'CR' });
    expect(() => normalizeDocumentInput({ ...ok, kind: 'exe' })).toThrow(/PDF and DICOM/);
    expect(() => normalizeDocumentInput({ ...ok, sha256: 'nothex' })).toThrow(/fingerprint/);
    expect(normalizeDocumentInput({ ...ok, originalDate: '2999-01-01' }).originalDate).toBeUndefined();
  });
});

describe('branding', () => {
  const png = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';
  it('accepts real PNG/JPEG/WebP only', () => {
    expect(validImageDataUrl(png)).toBe(png);
    expect(() => validImageDataUrl('data:image/svg+xml;base64,PHN2Zz48L3N2Zz4=')).toThrow(/PNG, JPEG or WebP/);
    expect(() => validImageDataUrl('data:image/png;base64,/9j/4AAQSkZJRgABAQ==')).toThrow(/not what its type says/);
    expect(() => validImageDataUrl(`data:image/png;base64,${'A'.repeat(300_000)}`)).toThrow(/too large/);
  });
  it('updates only the fields sent, clears with empty values, validates phone and colour', () => {
    const a = normalizeBrandingUpdate({ doctorNameAr: ' د. سارة ', phone: '+964 770 123 4567', logoDataUrl: png, primaryColor: '#1d4ed8' });
    expect(a).toMatchObject({ doctorNameAr: 'د. سارة', phone: '+964 770 123 4567', primaryColor: '#1d4ed8', showHeaderOnPrint: true });
    const b = normalizeBrandingUpdate({ logoDataUrl: null, doctorTitleAr: 'اختصاص باطنية' }, a);
    expect(b.logoDataUrl).toBeUndefined();
    expect(b.doctorNameAr).toBe('د. سارة');
    expect(() => normalizeBrandingUpdate({ phone: 'call me' })).toThrow(/Phone/);
    expect(() => normalizeBrandingUpdate({ primaryColor: 'red' })).toThrow(/Colour/);
    expect(() => normalizeClinicNames({ clinicNameAr: '  ' })).toThrow(/empty/);
  });
});

describe('AI preferences', () => {
  it('lets the clinic switch features off and keeps clinical AI away from reception', () => {
    expect(aiUseAllowed(undefined, 'doctor', 'ai_clinical_copilot').ok).toBe(true);
    expect(aiUseAllowed(undefined, 'secretary', 'ai_autotyping').ok).toBe(true);
    expect(aiUseAllowed(undefined, 'secretary', 'ai_clinical_copilot')).toMatchObject({ ok: false, code: 'AI_ROLE_OFF' });
    const off = normalizeAiPreferences({ enabled: { ai_voice_documentation: false }, secretaryCanUseAi: false });
    expect(off.enabled.ai_clinical_copilot).toBe(true);
    expect(aiUseAllowed(off, 'doctor', 'ai_voice_documentation')).toMatchObject({ ok: false, code: 'AI_FEATURE_OFF' });
    expect(aiUseAllowed(off, 'secretary', 'ai_autotyping')).toMatchObject({ ok: false, code: 'AI_ROLE_OFF' });
    expect(normalizeAiPreferences({ enabled: { ai_unknown: false } }).enabled).toEqual(DEFAULT_AI_PREFERENCES.enabled);
  });
});

describe('clinical templates', () => {
  it('keeps valid content, bounds sizes and rejects empty templates', () => {
    const t = normalizeTemplateInput({
      id: 'tpl-custom-1',
      nameAr: 'التهاب البلعوم',
      category: 'prescription',
      specialties: ['ent'],
      payload: {
        medications: [{ drugName: 'Amoxicillin 500mg', dosage: '1 cap', route: 'PO', frequency: 'TDS', duration: '7 days' }, { drugName: '' }],
        orders: [{ type: 'lab', name: 'CBC' }, { type: 'spa', name: 'x' }],
      },
    });
    expect(t.nameEn).toBe('التهاب البلعوم');
    expect(t.payload.medications).toHaveLength(1);
    expect(t.payload.orders).toEqual([{ type: 'lab', name: 'CBC', urgency: 'routine' }]);
    expect(t.isCustom).toBe(true);
    expect(() => normalizeTemplateInput({ id: 'tpl-custom-2', nameAr: 'x', category: 'prescription', payload: {} })).toThrow(/empty/);
    expect(() => normalizeTemplateInput({ id: 'tpl-custom-2', nameAr: 'x', category: 'magic', payload: { examText: 'a' } })).toThrow(/category/);
  });
});
