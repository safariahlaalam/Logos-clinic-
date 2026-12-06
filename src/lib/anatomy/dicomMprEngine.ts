// src/lib/anatomy/dicomMprEngine.ts

export type ClinicalImagingModality = 'CT' | 'MR' | 'CR' | 'DX' | 'OTHER';
export type MprPlane = 'axial' | 'sagittal' | 'coronal';

export type AnatomyDatasetOrigin =
  | 'educational_atlas'
  | 'clinical_dicom_imaging'
  | 'patient_specific_reconstruction';

export interface DicomSliceMetadata {
  modality: ClinicalImagingModality;
  rows: number;
  columns: number;
  bitsAllocated: number;
  pixelRepresentation: 0 | 1; // 0 = unsigned, 1 = signed
  rescaleSlope: number;
  rescaleIntercept: number;
  windowCenter: number;
  windowWidth: number;
  sliceLocation: number;
  instanceNumber: number;
  photometricInterpretation: string;
}

export interface ParsedDicomSlice {
  meta: DicomSliceMetadata;
  /** Calibrated intensity values (HU for CT when rescale tags exist) */
  calibratedPixels: Float32Array;
}

export interface DicomVolume {
  modality: ClinicalImagingModality;
  origin: 'clinical_dicom_imaging';
  width: number;  // X (columns)
  height: number; // Y (rows)
  depth: number;  // Z (number of slices)
  defaultWindowCenter: number;
  defaultWindowWidth: number;
  /** Flattened Z -> Y -> X calibrated values */
  voxels: Float32Array;
  photometricInverted: boolean;
}

export const CT_WINDOW_PRESETS = {
  soft_tissue: { labelAr: 'أنسجة رخوة', labelEn: 'Soft Tissue', wc: 40, ww: 400 },
  lung: { labelAr: 'الرئة', labelEn: 'Lung', wc: -600, ww: 1500 },
  bone: { labelAr: 'العظام', labelEn: 'Bone', wc: 400, ww: 1800 },
  brain: { labelAr: 'الدماغ', labelEn: 'Brain', wc: 40, ww: 80 },
  angiography: { labelAr: 'الأوعية الدموية', labelEn: 'CTA Vessel', wc: 300, ww: 600 },
} as const;

const LONG_VR = new Set(['OB', 'OW', 'OF', 'SQ', 'UT', 'UN', 'UC', 'UR', 'OD', 'OL']);

function readAscii(view: DataView, offset: number, length: number): string {
  let out = '';
  for (let i = 0; i < length && offset + i < view.byteLength; i++) {
    const code = view.getUint8(offset + i);
    if (code === 0) break;
    out += String.fromCharCode(code);
  }
  return out.trim();
}

function parseFirstNumber(raw: string, fallback: number): number {
  const first = raw.split('\\')[0]?.trim();
  const parsed = Number(first);
  return Number.isFinite(parsed) ? parsed : fallback;
}

/**
 * Lightweight DICOM Part 10 Little-Endian uncompressed parser.
 * Supports Explicit & Implicit VR uncompressed pixel data (8/16-bit).
 */
export function parseDicomPart10(buffer: ArrayBuffer): ParsedDicomSlice {
  const view = new DataView(buffer);
  if (buffer.byteLength < 136 || readAscii(view, 128, 4) !== 'DICM') {
    throw new Error('الملف ليس بصيغة DICOM Part 10 صالحة (ترويسة DICM مفقودة).');
  }

  const meta: DicomSliceMetadata = {
    modality: 'OTHER',
    rows: 0,
    columns: 0,
    bitsAllocated: 16,
    pixelRepresentation: 0,
    rescaleSlope: 1,
    rescaleIntercept: 0,
    windowCenter: 40,
    windowWidth: 400,
    sliceLocation: 0,
    instanceNumber: 0,
    photometricInterpretation: 'MONOCHROME2',
  };

  let offset = 132;
  let pixelDataOffset = -1;
  let pixelDataLength = 0;
  let transferSyntaxUid = '1.2.840.10008.1.2.1';

  while (offset + 8 <= view.byteLength) {
    const group = view.getUint16(offset, true);
    const element = view.getUint16(offset + 2, true);
    offset += 4;

    // Detect Explicit vs Implicit VR
    const isMetaGroup = group === 0x0002;
    const isImplicit = !isMetaGroup && transferSyntaxUid === '1.2.840.10008.1.2';

    let vr = '';
    let valueLength = 0;

    if (isImplicit) {
      valueLength = view.getUint32(offset, true);
      offset += 4;
    } else {
      vr = readAscii(view, offset, 2);
      offset += 2;
      if (LONG_VR.has(vr)) {
        offset += 2; // reserved
        valueLength = view.getUint32(offset, true);
        offset += 4;
      } else {
        valueLength = view.getUint16(offset, true);
        offset += 2;
      }
    }

    if (valueLength === 0xffffffff) {
      if (group === 0x7fe0 && element === 0x0010) {
        throw new Error(
          'هذا الملف مضغوط (Encapsulated Transfer Syntax). يُرجى تصدير السلسلة بصيغة Uncompressed DICOM أو تحويلها عبر 3D Slicer.'
        );
      }
      break;
    }

    if (offset + valueLength > view.byteLength) break;

    if (group === 0x0002 && element === 0x0010) {
      transferSyntaxUid = readAscii(view, offset, valueLength);
    } else if (group === 0x0008 && element === 0x0060) {
      const m = readAscii(view, offset, valueLength).toUpperCase();
      if (m === 'CT' || m === 'MR' || m === 'CR' || m === 'DX') {
        meta.modality = m;
      }
    } else if (group === 0x0028 && element === 0x0004) {
      meta.photometricInterpretation = readAscii(view, offset, valueLength);
    } else if (group === 0x0028 && element === 0x0010) {
      meta.rows = view.getUint16(offset, true);
    } else if (group === 0x0028 && element === 0x0011) {
      meta.columns = view.getUint16(offset, true);
    } else if (group === 0x0028 && element === 0x0100) {
      meta.bitsAllocated = view.getUint16(offset, true);
    } else if (group === 0x0028 && element === 0x0103) {
      meta.pixelRepresentation = view.getUint16(offset, true) === 1 ? 1 : 0;
    } else if (group === 0x0028 && element === 0x1050) {
      meta.windowCenter = parseFirstNumber(readAscii(view, offset, valueLength), 40);
    } else if (group === 0x0028 && element === 0x1051) {
      meta.windowWidth = Math.max(
        1,
        parseFirstNumber(readAscii(view, offset, valueLength), 400)
      );
    } else if (group === 0x0028 && element === 0x1052) {
      meta.rescaleIntercept = parseFirstNumber(readAscii(view, offset, valueLength), 0);
    } else if (group === 0x0028 && element === 0x1053) {
      meta.rescaleSlope = parseFirstNumber(readAscii(view, offset, valueLength), 1);
    } else if (group === 0x0020 && element === 0x0013) {
      meta.instanceNumber = parseFirstNumber(readAscii(view, offset, valueLength), 0);
    } else if (group === 0x0020 && element === 0x1041) {
      meta.sliceLocation = parseFirstNumber(readAscii(view, offset, valueLength), 0);
    } else if (group === 0x7fe0 && element === 0x0010) {
      pixelDataOffset = offset;
      pixelDataLength = valueLength;
      break;
    }

    offset += valueLength;
  }

  if (pixelDataOffset < 0 || meta.rows <= 0 || meta.columns <= 0) {
    throw new Error('تعذر استخراج بيانات البكسل (PixelData) أو أبعاد الصورة من ملف DICOM.');
  }

  const totalPixels = meta.rows * meta.columns;
  const calibrated = new Float32Array(totalPixels);
  const bytesPerPixel = meta.bitsAllocated <= 8 ? 1 : 2;
  const maxReadable = Math.min(totalPixels, Math.floor(pixelDataLength / bytesPerPixel));

  for (let i = 0; i < maxReadable; i++) {
    const pos = pixelDataOffset + i * bytesPerPixel;
    let rawVal = 0;
    if (bytesPerPixel === 1) {
      rawVal = meta.pixelRepresentation === 1 ? view.getInt8(pos) : view.getUint8(pos);
    } else {
      rawVal =
        meta.pixelRepresentation === 1
          ? view.getInt16(pos, true)
          : view.getUint16(pos, true);
    }
    calibrated[i] = rawVal * meta.rescaleSlope + meta.rescaleIntercept;
  }

  return { meta, calibratedPixels: calibrated };
}

export function assembleDicomVolume(slices: ParsedDicomSlice[]): DicomVolume {
  if (slices.length === 0) {
    throw new Error('لا توجد شرائح DICOM صالحة لبناء الحجم.');
  }

  const sorted = [...slices].sort((a, b) => {
    if (a.meta.sliceLocation !== b.meta.sliceLocation) {
      return a.meta.sliceLocation - b.meta.sliceLocation;
    }
    return a.meta.instanceNumber - b.meta.instanceNumber;
  });

  const first = sorted[0];
  const width = first.meta.columns;
  const height = first.meta.rows;
  const depth = sorted.length;
  const sliceSize = width * height;
  const voxels = new Float32Array(sliceSize * depth);

  for (let z = 0; z < depth; z++) {
    const s = sorted[z];
    if (s.meta.columns !== width || s.meta.rows !== height) {
      throw new Error('اختلاف أبعاد الشرائح داخل سلسلة الـ DICOM يمنع إعادة بناء MPR.');
    }
    voxels.set(s.calibratedPixels, z * sliceSize);
  }

  return {
    modality: first.meta.modality,
    origin: 'clinical_dicom_imaging',
    width,
    height,
    depth,
    defaultWindowCenter: first.meta.windowCenter,
    defaultWindowWidth: first.meta.windowWidth,
    voxels,
    photometricInverted:
      first.meta.photometricInterpretation.toUpperCase() === 'MONOCHROME1',
  };
}

/**
 * Renders an authentic Axial, Sagittal, or Coronal MPR slice with real Window/Level.
 */
export function renderMprSliceToImageData(
  volume: DicomVolume,
  plane: MprPlane,
  sliceIndex: number,
  windowCenter: number,
  windowWidth: number
): ImageData {
  const { width, height, depth, voxels, photometricInverted } = volume;
  const safeWidth = Math.max(1, windowWidth);
  const low = windowCenter - safeWidth / 2;
  const invWidth = 255 / safeWidth;

  let outW = width;
  let outH = height;

  if (plane === 'axial') {
    outW = width;
    outH = height;
  } else if (plane === 'coronal') {
    outW = width;
    outH = depth;
  } else {
    outW = height;
    outH = depth;
  }

  const rgba = new Uint8ClampedArray(outW * outH * 4);
  const clampedIdx =
    plane === 'axial'
      ? Math.max(0, Math.min(depth - 1, sliceIndex))
      : plane === 'coronal'
        ? Math.max(0, Math.min(height - 1, sliceIndex))
        : Math.max(0, Math.min(width - 1, sliceIndex));

  for (let row = 0; row < outH; row++) {
    for (let col = 0; col < outW; col++) {
      let x = 0;
      let y = 0;
      let z = 0;

      if (plane === 'axial') {
        x = col;
        y = row;
        z = clampedIdx;
      } else if (plane === 'coronal') {
        x = col;
        y = clampedIdx;
        z = depth - 1 - row;
      } else {
        x = clampedIdx;
        y = col;
        z = depth - 1 - row;
      }

      const val = voxels[z * width * height + y * width + x];
      let gray = Math.max(0, Math.min(255, Math.round((val - low) * invWidth)));
      if (photometricInverted) gray = 255 - gray;

      const p = (row * outW + col) * 4;
      rgba[p] = gray;
      rgba[p + 1] = gray;
      rgba[p + 2] = gray;
      rgba[p + 3] = 255;
    }
  }

  return new ImageData(rgba, outW, outH);
}
