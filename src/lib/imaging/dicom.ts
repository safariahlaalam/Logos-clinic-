// A small DICOM reader for a patient's own images, read in the browser and never
// uploaded. It reads uncompressed little-endian files (the common export format
// of CT and MR scanners); compressed files are refused with a clear reason.

export const TS_IMPLICIT_LE = '1.2.840.10008.1.2';
export const TS_EXPLICIT_LE = '1.2.840.10008.1.2.1';
const TS_EXPLICIT_BE = '1.2.840.10008.1.2.2';
const TS_DEFLATE = '1.2.840.10008.1.2.1.99';

export class DicomError extends Error {
  constructor(public code: 'not_dicom' | 'compressed' | 'big_endian' | 'unsupported_pixels' | 'truncated', message: string) {
    super(message);
  }
}

export interface DicomSlice {
  rows: number;
  cols: number;
  /** Stored values after the rescale (Hounsfield units for CT). */
  pixels: Float32Array;
  modality: string;
  seriesUid: string;
  instanceNumber: number;
  /** Row and column spacing, millimetres. */
  pixelSpacing: [number, number] | null;
  sliceThickness: number | null;
  spacingBetweenSlices: number | null;
  position: [number, number, number] | null;
  orientation: [number, number, number, number, number, number] | null;
  windowCenter: number | null;
  windowWidth: number | null;
  /** MONOCHROME1: low values are white. */
  invert: boolean;
}

const LONG_VRS = new Set(['OB', 'OD', 'OF', 'OL', 'OV', 'OW', 'SQ', 'UC', 'UN', 'UR', 'UT', 'SV', 'UV']);

const tagKey = (group: number, element: number) => group * 0x10000 + element;
const T = {
  transferSyntax: tagKey(0x0002, 0x0010),
  modality: tagKey(0x0008, 0x0060),
  sliceThickness: tagKey(0x0018, 0x0050),
  spacingBetween: tagKey(0x0018, 0x0088),
  seriesUid: tagKey(0x0020, 0x000e),
  instanceNumber: tagKey(0x0020, 0x0013),
  position: tagKey(0x0020, 0x0032),
  orientation: tagKey(0x0020, 0x0037),
  samples: tagKey(0x0028, 0x0002),
  photometric: tagKey(0x0028, 0x0004),
  frames: tagKey(0x0028, 0x0008),
  rows: tagKey(0x0028, 0x0010),
  cols: tagKey(0x0028, 0x0011),
  pixelSpacing: tagKey(0x0028, 0x0030),
  bitsAllocated: tagKey(0x0028, 0x0100),
  pixelRepresentation: tagKey(0x0028, 0x0103),
  windowCenter: tagKey(0x0028, 0x1050),
  windowWidth: tagKey(0x0028, 0x1051),
  intercept: tagKey(0x0028, 0x1052),
  slope: tagKey(0x0028, 0x1053),
  pixelData: tagKey(0x7fe0, 0x0010),
};
const US_TAGS = new Set([T.samples, T.rows, T.cols, T.bitsAllocated, T.pixelRepresentation]);
const ITEM = tagKey(0xfffe, 0xe000);
const ITEM_END = tagKey(0xfffe, 0xe00d);
const SEQ_END = tagKey(0xfffe, 0xe0dd);

interface Element {
  offset: number;
  length: number;
}

/** Reads the top-level elements of a data set; nested sequences are skipped. */
function readElements(view: DataView, start: number, explicit: boolean, stopAtGroup2End: boolean): { map: Map<number, Element>; end: number } {
  const map = new Map<number, Element>();
  let p = start;
  const n = view.byteLength;
  while (p + 8 <= n) {
    const group = view.getUint16(p, true);
    if (stopAtGroup2End && group !== 0x0002) break;
    const tag = tagKey(group, view.getUint16(p + 2, true));
    let length: number;
    let vr = '';
    let header: number;
    if (group === 0xfffe) {
      length = view.getUint32(p + 4, true);
      header = 8;
    } else if (explicit || group === 0x0002) {
      vr = String.fromCharCode(view.getUint8(p + 4), view.getUint8(p + 5));
      if (LONG_VRS.has(vr)) {
        if (p + 12 > n) throw new DicomError('truncated', 'The file ends early.');
        length = view.getUint32(p + 8, true);
        header = 12;
      } else {
        length = view.getUint16(p + 6, true);
        header = 8;
      }
    } else {
      length = view.getUint32(p + 4, true);
      header = 8;
    }
    const valueStart = p + header;
    if (length === 0xffffffff) {
      if (tag === T.pixelData) throw new DicomError('compressed', 'The image data is compressed.');
      p = skipUndefined(view, valueStart, explicit);
      continue;
    }
    if (valueStart + length > n) {
      if (tag === T.pixelData) throw new DicomError('truncated', 'The image data is incomplete.');
      break;
    }
    map.set(tag, { offset: valueStart, length });
    p = valueStart + length;
  }
  return { map, end: p };
}

/** Skips a sequence (or item) of undefined length; returns the offset after its delimiter. */
function skipUndefined(view: DataView, start: number, explicit: boolean): number {
  let p = start;
  const n = view.byteLength;
  while (p + 8 <= n) {
    const tag = tagKey(view.getUint16(p, true), view.getUint16(p + 2, true));
    if (tag === SEQ_END || tag === ITEM_END) return p + 8;
    if (tag === ITEM) {
      const len = view.getUint32(p + 4, true);
      p = len === 0xffffffff ? skipUndefined(view, p + 8, explicit) : p + 8 + len;
      continue;
    }
    // An element inside an item.
    let length: number;
    let header = 8;
    if (explicit) {
      const vr = String.fromCharCode(view.getUint8(p + 4), view.getUint8(p + 5));
      if (LONG_VRS.has(vr)) {
        length = view.getUint32(p + 8, true);
        header = 12;
      } else length = view.getUint16(p + 6, true);
    } else length = view.getUint32(p + 4, true);
    p = length === 0xffffffff ? skipUndefined(view, p + header, explicit) : p + header + length;
  }
  throw new DicomError('truncated', 'A sequence in the file is not closed.');
}

function text(view: DataView, el?: Element): string {
  if (!el) return '';
  let s = '';
  for (let i = 0; i < el.length; i++) {
    const c = view.getUint8(el.offset + i);
    if (c === 0) break;
    s += String.fromCharCode(c);
  }
  return s.trim();
}
function numbers(view: DataView, el?: Element): number[] {
  return text(view, el)
    .split('\\')
    .map((x) => Number(x.trim()))
    .filter((x) => Number.isFinite(x));
}
function num(view: DataView, map: Map<number, Element>, tag: number): number | null {
  const el = map.get(tag);
  if (!el) return null;
  if (US_TAGS.has(tag)) return el.length >= 2 ? view.getUint16(el.offset, true) : null;
  const v = numbers(view, el);
  return v.length ? v[0] : null;
}

/** Parses one DICOM file into its slices (several for a multi-frame file). */
export function parseDicom(buffer: ArrayBuffer): DicomSlice[] {
  const view = new DataView(buffer);
  const hasPreamble = buffer.byteLength > 132 && text(view, { offset: 128, length: 4 }) === 'DICM';
  let explicit = false;
  let bodyStart = 0;
  if (hasPreamble) {
    const meta = readElements(view, 132, true, true);
    const ts = text(view, meta.map.get(T.transferSyntax));
    if (ts === TS_EXPLICIT_BE) throw new DicomError('big_endian', 'Big-endian DICOM is not supported.');
    if (ts && ts !== TS_IMPLICIT_LE && ts !== TS_EXPLICIT_LE) {
      throw new DicomError('compressed', ts === TS_DEFLATE ? 'The file is deflate-compressed.' : 'The image data is compressed.');
    }
    explicit = ts !== TS_IMPLICIT_LE;
    bodyStart = meta.end;
  } else {
    // Old files without the header: implicit little endian starting with group 0008.
    if (buffer.byteLength < 8 || view.getUint16(0, true) !== 0x0008) throw new DicomError('not_dicom', 'Not a DICOM file.');
  }
  const { map } = readElements(view, bodyStart, explicit, false);

  const rows = num(view, map, T.rows);
  const cols = num(view, map, T.cols);
  const pixelEl = map.get(T.pixelData);
  if (!rows || !cols || !pixelEl) throw new DicomError('not_dicom', 'The file has no image.');
  const samples = num(view, map, T.samples) ?? 1;
  const photometric = text(view, map.get(T.photometric)) || 'MONOCHROME2';
  if (samples !== 1 || !photometric.startsWith('MONOCHROME')) {
    throw new DicomError('unsupported_pixels', 'Only greyscale images are supported.');
  }
  const bits = num(view, map, T.bitsAllocated) ?? 16;
  if (bits !== 8 && bits !== 16) throw new DicomError('unsupported_pixels', `Images with ${bits}-bit pixels are not supported.`);
  const signed = (num(view, map, T.pixelRepresentation) ?? 0) === 1;
  const slope = num(view, map, T.slope) ?? 1;
  const intercept = num(view, map, T.intercept) ?? 0;
  const frames = Math.max(1, Math.round(num(view, map, T.frames) ?? 1));
  const perFrame = rows * cols;
  const bytes = bits / 8;
  if (pixelEl.length < perFrame * frames * bytes) throw new DicomError('truncated', 'The image data is incomplete.');

  const spacing = numbers(view, map.get(T.pixelSpacing));
  const pos = numbers(view, map.get(T.position));
  const ori = numbers(view, map.get(T.orientation));
  const wc = num(view, map, T.windowCenter);
  const ww = num(view, map, T.windowWidth);
  const base = {
    rows,
    cols,
    modality: text(view, map.get(T.modality)).toUpperCase(),
    seriesUid: text(view, map.get(T.seriesUid)),
    instanceNumber: num(view, map, T.instanceNumber) ?? 0,
    pixelSpacing: spacing.length >= 2 ? ([spacing[0], spacing[1]] as [number, number]) : null,
    sliceThickness: num(view, map, T.sliceThickness),
    spacingBetweenSlices: num(view, map, T.spacingBetween),
    orientation: ori.length >= 6 ? (ori.slice(0, 6) as DicomSlice['orientation']) : null,
    windowCenter: wc,
    windowWidth: ww && ww > 0 ? ww : null,
    invert: photometric === 'MONOCHROME1',
  };

  const out: DicomSlice[] = [];
  for (let f = 0; f < frames; f++) {
    const pixels = new Float32Array(perFrame);
    const start = pixelEl.offset + f * perFrame * bytes;
    for (let i = 0; i < perFrame; i++) {
      const o = start + i * bytes;
      const raw = bits === 8 ? (signed ? view.getInt8(o) : view.getUint8(o)) : signed ? view.getInt16(o, true) : view.getUint16(o, true);
      pixels[i] = raw * slope + intercept;
    }
    out.push({
      ...base,
      pixels,
      // Frames of one file share its position; they are stacked in order.
      position: pos.length >= 3 && frames === 1 ? [pos[0], pos[1], pos[2]] : null,
      instanceNumber: frames > 1 ? f + 1 : base.instanceNumber,
    });
  }
  return out;
}

export interface Volume {
  cols: number;
  rows: number;
  depth: number;
  /** Voxel values, slice by slice: index = z * rows * cols + y * cols + x. */
  data: Float32Array;
  /** Millimetres between columns, rows and slices (null when unknown). */
  spacing: [number, number, number] | null;
  /** Which way the stack was acquired, from the image orientation. */
  acquired: 'axial' | 'coronal' | 'sagittal' | 'unknown';
  modality: string;
  windowCenter: number | null;
  windowWidth: number | null;
  invert: boolean;
  min: number;
  max: number;
  /** Slices left out because they did not match the series. */
  skipped: number;
}

const MAX_VOXELS = 60_000_000;

/** Stacks slices of the largest series into a volume, ordered along the slice normal. */
export function buildVolume(slices: DicomSlice[]): Volume {
  if (!slices.length) throw new DicomError('not_dicom', 'No images.');
  const groups = new Map<string, DicomSlice[]>();
  for (const s of slices) {
    const key = `${s.seriesUid}|${s.rows}x${s.cols}`;
    groups.set(key, [...(groups.get(key) ?? []), s]);
  }
  const stack = [...groups.values()].sort((a, b) => b.length - a.length)[0];
  const first = stack[0];
  if (first.rows * first.cols * stack.length > MAX_VOXELS) {
    throw new DicomError('unsupported_pixels', `The series is too large to open here (${stack.length} images).`);
  }

  const o = first.orientation;
  const normal = o ? [o[1] * o[5] - o[2] * o[4], o[2] * o[3] - o[0] * o[5], o[0] * o[4] - o[1] * o[3]] : null;
  const along = (s: DicomSlice) => (normal && s.position ? s.position[0] * normal[0] + s.position[1] * normal[1] + s.position[2] * normal[2] : null);
  const allPlaced = Boolean(normal) && stack.every((s) => s.position);
  const ordered = [...stack].sort((a, b) => (allPlaced ? along(a)! - along(b)! : a.instanceNumber - b.instanceNumber));

  let sliceGap: number | null = null;
  if (allPlaced && ordered.length > 1) {
    const gaps = ordered.slice(1).map((s, i) => Math.abs(along(s)! - along(ordered[i])!)).sort((a, b) => a - b);
    sliceGap = gaps[Math.floor(gaps.length / 2)] || null;
  }
  sliceGap = sliceGap ?? first.spacingBetweenSlices ?? first.sliceThickness ?? null;

  let acquired: Volume['acquired'] = 'unknown';
  if (normal) {
    const a = normal.map(Math.abs);
    acquired = a[2] >= a[0] && a[2] >= a[1] ? 'axial' : a[1] >= a[0] ? 'coronal' : 'sagittal';
  }

  const per = first.rows * first.cols;
  const data = new Float32Array(per * ordered.length);
  let min = Infinity;
  let max = -Infinity;
  ordered.forEach((s, z) => {
    data.set(s.pixels, z * per);
    for (let i = 0; i < per; i += 7) {
      const v = s.pixels[i];
      if (v < min) min = v;
      if (v > max) max = v;
    }
  });

  return {
    cols: first.cols,
    rows: first.rows,
    depth: ordered.length,
    data,
    spacing: first.pixelSpacing && sliceGap ? [first.pixelSpacing[1], first.pixelSpacing[0], sliceGap] : null,
    acquired,
    modality: first.modality,
    windowCenter: first.windowCenter,
    windowWidth: first.windowWidth,
    invert: first.invert,
    min,
    max,
    skipped: slices.length - stack.length,
  };
}

export type Plane = 'acquired' | 'reformat_cols' | 'reformat_rows';

/**
 * One 2D image from the volume: the acquired slice at an index, or a
 * reformat through every slice at a fixed row or column. Reformats put the
 * last slice at the top. Returns the image and its pixel aspect (width/height
 * of one pixel).
 */
export function extractPlane(vol: Volume, plane: Plane, index: number): { width: number; height: number; values: Float32Array; pixelAspect: number } {
  const { cols, rows, depth, data } = vol;
  const sp = vol.spacing ?? [1, 1, 1];
  if (plane === 'acquired') {
    const z = clampIndex(index, depth);
    return { width: cols, height: rows, values: data.subarray(z * rows * cols, (z + 1) * rows * cols), pixelAspect: sp[0] / sp[1] };
  }
  if (plane === 'reformat_rows') {
    // Fixed row: columns across, slices down.
    const y = clampIndex(index, rows);
    const values = new Float32Array(cols * depth);
    for (let z = 0; z < depth; z++) {
      const src = z * rows * cols + y * cols;
      values.set(data.subarray(src, src + cols), (depth - 1 - z) * cols);
    }
    return { width: cols, height: depth, values, pixelAspect: sp[0] / sp[2] };
  }
  // Fixed column: rows across, slices down.
  const x = clampIndex(index, cols);
  const values = new Float32Array(rows * depth);
  for (let z = 0; z < depth; z++) {
    for (let y = 0; y < rows; y++) values[(depth - 1 - z) * rows + y] = data[z * rows * cols + y * cols + x];
  }
  return { width: rows, height: depth, values, pixelAspect: sp[1] / sp[2] };
}

export function planeLength(vol: Volume, plane: Plane): number {
  return plane === 'acquired' ? vol.depth : plane === 'reformat_rows' ? vol.rows : vol.cols;
}

function clampIndex(i: number, n: number): number {
  return Math.min(n - 1, Math.max(0, Math.round(i)));
}

/** Maps values to 0..255 grey with a window (centre/width), as on a viewing station. */
export function windowToGrey(values: Float32Array, center: number, width: number, invert: boolean, out: Uint8ClampedArray): void {
  const w = Math.max(1, width);
  const lo = center - w / 2;
  for (let i = 0; i < values.length; i++) {
    let g = ((values[i] - lo) / w) * 255;
    g = g < 0 ? 0 : g > 255 ? 255 : g;
    if (invert) g = 255 - g;
    const o = i * 4;
    out[o] = out[o + 1] = out[o + 2] = g;
    out[o + 3] = 255;
  }
}

/** Standard CT windows, in Hounsfield units. */
export const CT_WINDOWS = [
  { id: 'soft', ar: 'أنسجة رخوة', en: 'Soft tissue', center: 40, width: 400 },
  { id: 'bone', ar: 'عظم', en: 'Bone', center: 400, width: 1800 },
  { id: 'lung', ar: 'رئة', en: 'Lung', center: -600, width: 1500 },
  { id: 'brain', ar: 'دماغ', en: 'Brain', center: 40, width: 80 },
] as const;
