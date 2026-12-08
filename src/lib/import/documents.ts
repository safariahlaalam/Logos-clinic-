// Importing old PDF reports and DICOM images: read their metadata in the
// browser (the file itself never leaves the computer), match each file to a
// patient, and record an index entry in the clinic document.
//
// DICOM: Part 10 files (preamble + "DICM") or bare datasets, implicit or
// explicit VR little endian; big endian explicit is also read. Parsing stops
// before pixel data. PDF: header, page count from the page tree, title and
// creation date from the Info dictionary or XMP. Compressed object streams can
// hide these; the file's own date is used as a fallback by the caller.

import { foldText } from './normalize';

export type DocumentKind = 'pdf' | 'dicom';

export interface DicomMetadata {
  patientName?: string;
  patientId?: string;
  birthDate?: string;
  sex?: string;
  studyDate?: string;
  modality?: string;
  studyDescription?: string;
  seriesDescription?: string;
  bodyPart?: string;
  institution?: string;
  referringPhysician?: string;
  studyInstanceUid?: string;
}

export interface PdfMetadata {
  pages?: number;
  title?: string;
  createdDate?: string;
  producer?: string;
}

/** Index entry kept in the clinic document. Clinical data. */
export interface PatientDocument {
  id: string;
  patientId: string;
  kind: DocumentKind;
  fileName: string;
  sizeBytes: number;
  /** Hex SHA-256 of the file, to recognise the same file imported twice. */
  sha256: string;
  /** Original date of the document or study, YYYY-MM-DD. */
  originalDate?: string;
  title?: string;
  pages?: number;
  modality?: string;
  bodyPart?: string;
  institution?: string;
  studyInstanceUid?: string;
  importBatchId: string;
  importedAt: string;
  importedBy: string;
}

export class DocumentParseError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'DocumentParseError';
  }
}

// ---------------------------------------------------------------------------
// DICOM
// ---------------------------------------------------------------------------

const WANTED: Record<string, keyof DicomMetadata> = {
  '00100010': 'patientName',
  '00100020': 'patientId',
  '00100030': 'birthDate',
  '00100040': 'sex',
  '00080020': 'studyDate',
  '00080060': 'modality',
  '00081030': 'studyDescription',
  '0008103e': 'seriesDescription',
  '00180015': 'bodyPart',
  '00080080': 'institution',
  '00080090': 'referringPhysician',
  '0020000d': 'studyInstanceUid',
};
const LONG_VRS = new Set(['OB', 'OD', 'OF', 'OL', 'OV', 'OW', 'SQ', 'SV', 'UC', 'UN', 'UR', 'UT', 'UV']);
const UNDEFINED = 0xffffffff;
const hex4 = (n: number) => n.toString(16).padStart(4, '0');

function dicomDate(v: string): string | undefined {
  const m = /^(\d{4})(\d{2})(\d{2})/.exec(v.replace(/[.-]/g, ''));
  if (!m) return undefined;
  const iso = `${m[1]}-${m[2]}-${m[3]}`;
  const d = new Date(`${iso}T00:00:00Z`);
  return Number.isNaN(d.getTime()) || d.toISOString().slice(0, 10) !== iso ? undefined : iso;
}

function decoderFor(charset: string): TextDecoder {
  const c = charset.toUpperCase();
  const label = c.includes('192') ? 'utf-8' : c.includes('127') ? 'iso-8859-6' : c.includes('100') ? 'iso-8859-1' : 'utf-8';
  try {
    return new TextDecoder(label);
  } catch {
    return new TextDecoder('utf-8');
  }
}

export function parseDicom(bytes: Uint8Array): DicomMetadata {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const n = bytes.byteLength;
  let off = 0;
  let explicit = false;
  let little = true;
  let datasetExplicit = false;
  let datasetLittle = true;
  const isPart10 = n > 132 && bytes[128] === 0x44 && bytes[129] === 0x49 && bytes[130] === 0x43 && bytes[131] === 0x4d;
  if (isPart10) {
    off = 132;
    explicit = true; // file meta group is always explicit VR little endian
  } else {
    // Bare dataset: guess from the first element (a VR made of two capital letters means explicit).
    if (n < 8) throw new DocumentParseError('Not a DICOM file.');
    explicit = bytes[4] >= 0x41 && bytes[4] <= 0x5a && bytes[5] >= 0x41 && bytes[5] <= 0x5a;
    datasetExplicit = explicit;
    const g = view.getUint16(0, true);
    if (g !== 0x0008 && g !== 0x0002 && g !== 0x0010) throw new DocumentParseError('Not a DICOM file.');
  }

  const meta: DicomMetadata = {};
  let charset = '';
  let steps = 0;

  const u16 = (o: number, le: boolean) => view.getUint16(o, le);
  const u32 = (o: number, le: boolean) => view.getUint32(o, le);

  type Head = { group: number; element: number; vr: string; len: number; valueOff: number };
  const readHead = (o: number, ex: boolean, le: boolean): Head | null => {
    if (o + 8 > n) return null;
    const group = u16(o, le);
    const element = u16(o + 2, le);
    if (group === 0xfffe) return { group, element, vr: '', len: u32(o + 4, le), valueOff: o + 8 };
    if (ex) {
      const vr = String.fromCharCode(bytes[o + 4], bytes[o + 5]);
      if (LONG_VRS.has(vr)) {
        if (o + 12 > n) return null;
        return { group, element, vr, len: u32(o + 8, le), valueOff: o + 12 };
      }
      return { group, element, vr, len: u16(o + 6, le), valueOff: o + 8 };
    }
    return { group, element, vr: '', len: u32(o + 4, le), valueOff: o + 8 };
  };

  // Skips a sequence or item of undefined length; returns the offset after its delimiter.
  const skipUndefinedSequence = (o: number, ex: boolean, le: boolean, depth: number): number => {
    if (depth > 16) throw new DocumentParseError('DICOM nesting too deep.');
    while (o + 8 <= n && steps++ < 200_000) {
      const h = readHead(o, false, le);
      if (!h) break;
      if (h.group === 0xfffe && h.element === 0xe0dd) return o + 8;
      if (h.group === 0xfffe && h.element === 0xe000) {
        o = h.len === UNDEFINED ? skipUndefinedItem(o + 8, ex, le, depth + 1) : o + 8 + h.len;
        continue;
      }
      throw new DocumentParseError('Damaged DICOM sequence.');
    }
    return n;
  };
  const skipUndefinedItem = (o: number, ex: boolean, le: boolean, depth: number): number => {
    while (o + 8 <= n && steps++ < 200_000) {
      const h = readHead(o, ex, le);
      if (!h) break;
      if (h.group === 0xfffe && h.element === 0xe00d) return o + 8;
      o = h.len === UNDEFINED ? skipUndefinedSequence(h.valueOff, ex, le, depth + 1) : h.valueOff + h.len;
    }
    return n;
  };

  let inMeta = isPart10;
  while (off + 8 <= n && steps++ < 200_000) {
    if (inMeta && u16(off, true) !== 0x0002) {
      inMeta = false;
      explicit = datasetExplicit;
      little = datasetLittle;
    }
    const h = readHead(off, explicit, little);
    if (!h) break;
    const tag = `${hex4(h.group)}${hex4(h.element)}`;
    if (h.group === 0x7fe0) break; // pixel data: everything we need comes before it
    if (h.len === UNDEFINED) {
      off = skipUndefinedSequence(h.valueOff, explicit, little, 0);
      continue;
    }
    if (h.valueOff + h.len > n) break;
    if (inMeta && tag === '00020010') {
      const ts = new TextDecoder('ascii').decode(bytes.subarray(h.valueOff, h.valueOff + h.len)).replace(/[\0\s]+$/g, '');
      if (ts === '1.2.840.10008.1.2') {
        datasetExplicit = false;
        datasetLittle = true;
      } else if (ts === '1.2.840.10008.1.2.2') {
        datasetExplicit = true;
        datasetLittle = false;
      } else if (ts === '1.2.840.10008.1.2.1.99') {
        throw new DocumentParseError('Compressed (deflated) DICOM headers are not supported.');
      } else {
        datasetExplicit = true;
        datasetLittle = true;
      }
    } else if (tag === '00080005') {
      charset = new TextDecoder('ascii').decode(bytes.subarray(h.valueOff, h.valueOff + h.len));
    } else if (WANTED[tag] && h.len > 0 && h.len < 1024) {
      let v = decoderFor(charset)
        .decode(bytes.subarray(h.valueOff, h.valueOff + h.len))
        .replace(/[\0]+/g, '')
        .trim();
      const key = WANTED[tag];
      if (key === 'patientName' || key === 'referringPhysician') v = v.split('=')[0].replace(/\^+/g, ' ').replace(/\s+/g, ' ').trim();
      if (key === 'studyDate' || key === 'birthDate') {
        const d = dicomDate(v);
        if (d) meta[key] = d;
      } else if (v) {
        meta[key] = v.slice(0, 200);
      }
    }
    off = h.valueOff + h.len;
  }
  if (!meta.patientName && !meta.patientId && !meta.studyDate && !meta.modality) {
    throw new DocumentParseError('No DICOM patient or study information found.');
  }
  return meta;
}

// ---------------------------------------------------------------------------
// PDF
// ---------------------------------------------------------------------------

function pdfDate(v: string): string | undefined {
  const m = /(?:D:)?(\d{4})(\d{2})?(\d{2})?/.exec(v);
  if (!m) return undefined;
  const iso = `${m[1]}-${m[2] ?? '01'}-${m[3] ?? '01'}`;
  const d = new Date(`${iso}T00:00:00Z`);
  return Number.isNaN(d.getTime()) || d.toISOString().slice(0, 10) !== iso ? undefined : iso;
}

function pdfString(raw: string): string {
  if (raw.startsWith('<')) {
    const hex = raw.slice(1, -1).replace(/\s+/g, '');
    const bytes = hex.match(/.{1,2}/g)?.map((h) => parseInt(h.padEnd(2, '0'), 16)) ?? [];
    if (bytes[0] === 0xfe && bytes[1] === 0xff) {
      let s = '';
      for (let i = 2; i + 1 < bytes.length; i += 2) s += String.fromCharCode((bytes[i] << 8) | bytes[i + 1]);
      return s;
    }
    return String.fromCharCode(...bytes);
  }
  const body = raw
    .slice(1, -1)
    .replace(/\\([nrtbf()\\]|[0-7]{1,3})/g, (_m, e: string) =>
      /^[0-7]/.test(e) ? String.fromCharCode(parseInt(e, 8)) : ({ n: '\n', r: '\r', t: '\t', b: '\b', f: '\f' } as Record<string, string>)[e] ?? e
    );
  if (body.charCodeAt(0) === 0xfe && body.charCodeAt(1) === 0xff) {
    let s = '';
    for (let i = 2; i + 1 < body.length; i += 2) s += String.fromCharCode((body.charCodeAt(i) << 8) | body.charCodeAt(i + 1));
    return s;
  }
  return body;
}

const PDF_STRING = String.raw`(\((?:\\.|[^\\)])*\)|<[0-9A-Fa-f\s]*>)`;

export function parsePdf(bytes: Uint8Array): PdfMetadata {
  const head = String.fromCharCode(...bytes.subarray(0, 1024));
  if (!head.includes('%PDF-')) throw new DocumentParseError('Not a PDF file.');
  // latin1 keeps every byte; good enough for dictionary keys and ASCII metadata.
  let text = '';
  const CHUNK = 8_192;
  for (let i = 0; i < bytes.length; i += CHUNK) text += String.fromCharCode(...bytes.subarray(i, i + CHUNK));
  const out: PdfMetadata = {};

  let maxCount = 0;
  for (const m of text.matchAll(/\/Type\s*\/Pages\b[^>]*?\/Count\s+(\d+)|\/Count\s+(\d+)[^>]*?\/Type\s*\/Pages\b/g)) {
    maxCount = Math.max(maxCount, Number(m[1] ?? m[2]));
  }
  if (maxCount > 0 && maxCount < 100_000) out.pages = maxCount;

  const title = new RegExp(String.raw`/Title\s*` + PDF_STRING).exec(text);
  if (title) {
    const t = pdfString(title[1]).replace(/[\0-\x1f]+/g, ' ').trim();
    if (t) out.title = t.slice(0, 200);
  }
  const created = new RegExp(String.raw`/CreationDate\s*` + PDF_STRING).exec(text);
  if (created) out.createdDate = pdfDate(pdfString(created[1]));
  if (!out.createdDate) {
    const xmp = /<xmp:CreateDate>\s*(\d{4}-\d{2}-\d{2})/.exec(text) ?? /xmp:CreateDate="(\d{4}-\d{2}-\d{2})/.exec(text);
    if (xmp) out.createdDate = pdfDate(xmp[1].replace(/-/g, ''));
  }
  if (!out.title) {
    const xt = /<dc:title>[\s\S]*?<rdf:li[^>]*>([^<]{1,200})<\/rdf:li>/.exec(text);
    if (xt) out.title = xt[1].trim();
  }
  const producer = new RegExp(String.raw`/Producer\s*` + PDF_STRING).exec(text);
  if (producer) {
    const p = pdfString(producer[1]).replace(/[\0-\x1f]+/g, ' ').trim();
    if (p) out.producer = p.slice(0, 120);
  }
  return out;
}

export function detectKind(fileName: string, bytes: Uint8Array): DocumentKind | null {
  if (bytes.length >= 5 && String.fromCharCode(...bytes.subarray(0, 5)) === '%PDF-') return 'pdf';
  if (bytes.length > 132 && String.fromCharCode(...bytes.subarray(128, 132)) === 'DICM') return 'dicom';
  if (/\.(dcm|dicom)$/i.test(fileName)) return 'dicom';
  if (/\.pdf$/i.test(fileName)) return 'pdf';
  return null;
}

// ---------------------------------------------------------------------------
// Matching a file to a patient
// ---------------------------------------------------------------------------

export interface MatchablePatient {
  id: string;
  fullName: string;
  patientCode: string;
  legacyId?: string;
  dateOfBirth?: string;
}

export interface PatientMatch {
  patientId: string;
  reason: 'code' | 'legacy_id' | 'name_birth' | 'name';
}

const tokens = (s: string) => new Set(foldText(s).split(' ').filter((t) => t.length > 1));

function sameName(a: string, b: string): boolean {
  const ta = tokens(a);
  const tb = tokens(b);
  if (ta.size < 2 || tb.size < 2) return false;
  // DICOM names are often "FAMILY GIVEN"; compare as sets so order does not matter.
  const small = ta.size <= tb.size ? ta : tb;
  const big = small === ta ? tb : ta;
  for (const t of small) if (!big.has(t)) return false;
  return true;
}

/**
 * Finds the patient a document belongs to. Only unambiguous matches are
 * returned: two candidate patients mean "ask the user".
 */
export function matchPatient(
  patients: MatchablePatient[],
  hint: { identifier?: string; name?: string; birthDate?: string; fileName?: string }
): PatientMatch | null {
  const id = foldText(hint.identifier ?? '').replace(/\s+/g, '');
  if (id) {
    const byCode = patients.filter((p) => foldText(p.patientCode).replace(/\s+/g, '') === id);
    if (byCode.length === 1) return { patientId: byCode[0].id, reason: 'code' };
    const byLegacy = patients.filter((p) => p.legacyId && foldText(p.legacyId).replace(/\s+/g, '') === id);
    if (byLegacy.length === 1) return { patientId: byLegacy[0].id, reason: 'legacy_id' };
  }
  if (hint.fileName) {
    const folded = ` ${foldText(hint.fileName.replace(/\.[a-z0-9]+$/i, ''))} `;
    const byCodeInName = patients.filter((p) => folded.includes(` ${foldText(p.patientCode)} `));
    if (byCodeInName.length === 1) return { patientId: byCodeInName[0].id, reason: 'code' };
  }
  const name = hint.name || (hint.fileName ? hint.fileName.replace(/\.[a-z0-9]+$/i, '') : '');
  if (name) {
    const byName = patients.filter((p) => sameName(p.fullName, name));
    if (hint.birthDate) {
      const withBirth = byName.filter((p) => p.dateOfBirth === hint.birthDate);
      if (withBirth.length === 1) return { patientId: withBirth[0].id, reason: 'name_birth' };
    }
    if (byName.length === 1) return { patientId: byName[0].id, reason: 'name' };
  }
  return null;
}

// ---------------------------------------------------------------------------
// Server-side validation of an index entry sent by the browser
// ---------------------------------------------------------------------------

const cleanText = (v: unknown, max: number) =>
  String(v ?? '')
    .replace(/[\u0000-\u001f\u007f]+/g, ' ')
    .trim()
    .slice(0, max);
const isoDate = (v: unknown) => {
  const s = String(v ?? '');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) return undefined;
  const d = new Date(`${s}T00:00:00Z`);
  return Number.isNaN(d.getTime()) || d.toISOString().slice(0, 10) !== s ? undefined : s;
};

export type DocumentInput = Omit<PatientDocument, 'importBatchId' | 'importedAt' | 'importedBy'>;

export function normalizeDocumentInput(raw: unknown): DocumentInput {
  if (!raw || typeof raw !== 'object') throw new DocumentParseError('Document entry is missing.');
  const r = raw as Record<string, unknown>;
  const id = cleanText(r.id, 80);
  if (!/^doc-[A-Za-z0-9_-]{6,76}$/.test(id)) throw new DocumentParseError('Document id is invalid.');
  const patientId = cleanText(r.patientId, 120);
  if (!patientId) throw new DocumentParseError('Choose the patient for every file.');
  const kind = r.kind === 'pdf' || r.kind === 'dicom' ? r.kind : null;
  if (!kind) throw new DocumentParseError('Only PDF and DICOM files are supported.');
  const sha256 = String(r.sha256 ?? '').toLowerCase();
  if (!/^[0-9a-f]{64}$/.test(sha256)) throw new DocumentParseError('File fingerprint is invalid.');
  const size = Number(r.sizeBytes);
  if (!Number.isInteger(size) || size <= 0 || size > 2_000_000_000) throw new DocumentParseError('File size is invalid.');
  const fileName = cleanText(r.fileName, 200);
  if (!fileName) throw new DocumentParseError('File name is missing.');
  const doc: DocumentInput = { id, patientId, kind, fileName, sizeBytes: size, sha256 };
  const originalDate = isoDate(r.originalDate);
  if (originalDate && originalDate <= new Date().toISOString().slice(0, 10)) doc.originalDate = originalDate;
  const strings: Array<[keyof DocumentInput, number]> = [
    ['title', 200],
    ['modality', 16],
    ['bodyPart', 64],
    ['institution', 120],
    ['studyInstanceUid', 64],
  ];
  for (const [k, max] of strings) {
    const v = cleanText(r[k], max);
    if (v) (doc as unknown as Record<string, unknown>)[k] = v;
  }
  const pages = Number(r.pages);
  if (Number.isInteger(pages) && pages > 0 && pages < 100_000) doc.pages = pages;
  return doc;
}
