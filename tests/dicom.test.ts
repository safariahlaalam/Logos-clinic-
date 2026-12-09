import { describe, expect, it } from 'vitest';
import { buildVolume, DicomError, extractPlane, parseDicom, planeLength, TS_EXPLICIT_LE, TS_IMPLICIT_LE, windowToGrey } from '@/lib/imaging/dicom';

// Builds a small DICOM file byte by byte.
type El = { g: number; e: number; vr: string; value: Uint8Array };
const str = (s: string) => {
  const b = new TextEncoder().encode(s.length % 2 ? s + ' ' : s);
  return b;
};
const uid = (s: string) => {
  const b = new Uint8Array(s.length % 2 ? s.length + 1 : s.length);
  b.set(new TextEncoder().encode(s));
  return b;
};
const us = (n: number) => new Uint8Array(new Uint16Array([n]).buffer);
const LONG = new Set(['OB', 'OW', 'SQ', 'UN', 'UT']);

function encode(elements: El[], explicit: boolean): Uint8Array {
  const parts: Uint8Array[] = [];
  for (const el of elements) {
    const useExplicit = explicit || el.g === 0x0002;
    const h = new DataView(new ArrayBuffer(useExplicit && LONG.has(el.vr) ? 12 : 8));
    h.setUint16(0, el.g, true);
    h.setUint16(2, el.e, true);
    if (useExplicit) {
      h.setUint8(4, el.vr.charCodeAt(0));
      h.setUint8(5, el.vr.charCodeAt(1));
      if (LONG.has(el.vr)) h.setUint32(8, el.value.length, true);
      else h.setUint16(6, el.value.length, true);
    } else h.setUint32(4, el.value.length, true);
    parts.push(new Uint8Array(h.buffer), el.value);
  }
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let o = 0;
  for (const p of parts) {
    out.set(p, o);
    o += p.length;
  }
  return out;
}

function makeFile(opts: { ts?: string; z: number; instance: number; values: number[]; rows?: number; cols?: number; slope?: number; intercept?: number; mono1?: boolean; sequence?: boolean }): ArrayBuffer {
  const rows = opts.rows ?? 2;
  const cols = opts.cols ?? 3;
  const ts = opts.ts ?? TS_EXPLICIT_LE;
  const explicit = ts !== TS_IMPLICIT_LE;
  const meta = encode([{ g: 0x0002, e: 0x0010, vr: 'UI', value: uid(ts) }], true);
  const body: El[] = [
    { g: 0x0008, e: 0x0060, vr: 'CS', value: str('CT') },
  ];
  if (opts.sequence) {
    // A sequence of undefined length the reader must skip.
    const item = encode([{ g: 0x0008, e: 0x0100, vr: 'SH', value: str('X1') }], explicit);
    const seq = new Uint8Array(8 + item.length + 8 + 8);
    const dv = new DataView(seq.buffer);
    dv.setUint16(0, 0xfffe, true);
    dv.setUint16(2, 0xe000, true);
    dv.setUint32(4, 0xffffffff, true);
    seq.set(item, 8);
    let p = 8 + item.length;
    dv.setUint16(p, 0xfffe, true);
    dv.setUint16(p + 2, 0xe00d, true);
    p += 8;
    dv.setUint16(p, 0xfffe, true);
    dv.setUint16(p + 2, 0xe0dd, true);
    const head = new DataView(new ArrayBuffer(explicit ? 12 : 8));
    head.setUint16(0, 0x0008, true);
    head.setUint16(2, 0x1115, true);
    if (explicit) {
      head.setUint8(4, 'S'.charCodeAt(0));
      head.setUint8(5, 'Q'.charCodeAt(0));
      head.setUint32(8, 0xffffffff, true);
    } else head.setUint32(4, 0xffffffff, true);
    body.push({ g: -1, e: 0, vr: '', value: new Uint8Array([...new Uint8Array(head.buffer), ...seq]) });
  }
  body.push(
    { g: 0x0018, e: 0x0050, vr: 'DS', value: str('2') },
    { g: 0x0020, e: 0x000e, vr: 'UI', value: uid('1.2.3') },
    { g: 0x0020, e: 0x0013, vr: 'IS', value: str(String(opts.instance)) },
    { g: 0x0020, e: 0x0032, vr: 'DS', value: str(`0\\0\\${opts.z}`) },
    { g: 0x0020, e: 0x0037, vr: 'DS', value: str('1\\0\\0\\0\\1\\0') },
    { g: 0x0028, e: 0x0002, vr: 'US', value: us(1) },
    { g: 0x0028, e: 0x0004, vr: 'CS', value: str(opts.mono1 ? 'MONOCHROME1' : 'MONOCHROME2') },
    { g: 0x0028, e: 0x0010, vr: 'US', value: us(rows) },
    { g: 0x0028, e: 0x0011, vr: 'US', value: us(cols) },
    { g: 0x0028, e: 0x0030, vr: 'DS', value: str('0.5\\0.5') },
    { g: 0x0028, e: 0x0100, vr: 'US', value: us(16) },
    { g: 0x0028, e: 0x0103, vr: 'US', value: us(1) },
    { g: 0x0028, e: 0x1050, vr: 'DS', value: str('40') },
    { g: 0x0028, e: 0x1051, vr: 'DS', value: str('400') },
    { g: 0x0028, e: 0x1052, vr: 'DS', value: str(String(opts.intercept ?? -1024)) },
    { g: 0x0028, e: 0x1053, vr: 'DS', value: str(String(opts.slope ?? 1)) },
    { g: 0x7fe0, e: 0x0010, vr: 'OW', value: new Uint8Array(new Int16Array(opts.values).buffer) }
  );
  const bodyBytes = body.map((el) => (el.g === -1 ? el.value : encode([el], explicit)));
  const total = 132 + meta.length + bodyBytes.reduce((n, b) => n + b.length, 0);
  const file = new Uint8Array(total);
  file.set(new TextEncoder().encode('DICM'), 128);
  file.set(meta, 132);
  let o = 132 + meta.length;
  for (const b of bodyBytes) {
    file.set(b, o);
    o += b.length;
  }
  return file.buffer;
}

describe('DICOM reader', () => {
  it('reads explicit little endian with rescale, geometry and window', () => {
    const [s] = parseDicom(makeFile({ z: 10, instance: 1, values: [0, 1024, 2048, 24, 1064, 3024] }));
    expect(s).toMatchObject({ rows: 2, cols: 3, modality: 'CT', pixelSpacing: [0.5, 0.5], position: [0, 0, 10], windowCenter: 40, windowWidth: 400, invert: false });
    expect(Array.from(s.pixels)).toEqual([-1024, 0, 1024, -1000, 40, 2000]);
  });

  it('reads implicit little endian, skips sequences of undefined length, honours slope and MONOCHROME1', () => {
    const [s] = parseDicom(makeFile({ ts: TS_IMPLICIT_LE, z: 0, instance: 1, values: [1, 2, 3, 4, 5, 6], slope: 2, intercept: 0, mono1: true, sequence: true }));
    expect(Array.from(s.pixels)).toEqual([2, 4, 6, 8, 10, 12]);
    expect(s.invert).toBe(true);
  });

  it('refuses compressed files and non-DICOM data with a reason', () => {
    expect(() => parseDicom(makeFile({ ts: '1.2.840.10008.1.2.4.50', z: 0, instance: 1, values: [0, 0, 0, 0, 0, 0] }))).toThrowError(DicomError);
    try {
      parseDicom(makeFile({ ts: '1.2.840.10008.1.2.4.90', z: 0, instance: 1, values: [0, 0, 0, 0, 0, 0] }));
    } catch (e) {
      expect((e as DicomError).code).toBe('compressed');
    }
    try {
      parseDicom(new TextEncoder().encode('hello world, not an image').buffer);
    } catch (e) {
      expect((e as DicomError).code).toBe('not_dicom');
    }
  });

  it('stacks slices by position (not file order), measures spacing and reformats', () => {
    const files = [
      makeFile({ z: 4, instance: 3, values: [30, 31, 32, 33, 34, 35], intercept: 0 }),
      makeFile({ z: 0, instance: 1, values: [10, 11, 12, 13, 14, 15], intercept: 0 }),
      makeFile({ z: 2, instance: 2, values: [20, 21, 22, 23, 24, 25], intercept: 0 }),
    ];
    const vol = buildVolume(files.flatMap((f) => parseDicom(f)));
    expect(vol).toMatchObject({ cols: 3, rows: 2, depth: 3, acquired: 'axial', spacing: [0.5, 0.5, 2] });
    expect(Array.from(extractPlane(vol, 'acquired', 0).values)).toEqual([10, 11, 12, 13, 14, 15]);
    // Fixed row 0: columns across, the last slice on top.
    const coronal = extractPlane(vol, 'reformat_rows', 0);
    expect(coronal).toMatchObject({ width: 3, height: 3, pixelAspect: 0.25 });
    expect(Array.from(coronal.values)).toEqual([30, 31, 32, 20, 21, 22, 10, 11, 12]);
    // Fixed column 2: rows across.
    const sagittal = extractPlane(vol, 'reformat_cols', 2);
    expect(Array.from(sagittal.values)).toEqual([32, 35, 22, 25, 12, 15]);
    expect(planeLength(vol, 'reformat_cols')).toBe(3);
  });

  it('windows values to grey like a viewing station', () => {
    const out = new Uint8ClampedArray(12);
    windowToGrey(new Float32Array([-200, 40, 400]), 40, 400, false, out);
    expect([out[0], out[4], out[8]]).toEqual([0, 128, 255]);
    windowToGrey(new Float32Array([-200, 40, 400]), 40, 400, true, out);
    expect([out[0], out[8]]).toEqual([255, 0]);
  });
});
