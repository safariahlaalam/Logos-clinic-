'use client';

// The patient's own images, opened in the browser (nothing is uploaded).
// DICOM series are stacked into a volume and shown in the acquired plane and in
// two reformats with real proportions; PNG/JPEG images are shown as a stack.

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Upload, ShieldAlert, RotateCcw, Contrast } from 'lucide-react';
import {
  buildVolume,
  CT_WINDOWS,
  DicomError,
  extractPlane,
  parseDicom,
  planeLength,
  windowToGrey,
  type DicomSlice,
  type Plane,
  type Volume,
} from '@/lib/imaging/dicom';

interface ClinicalImagingMprViewerProps {
  language?: 'ar' | 'en';
  /** When given, the opened scan is kept by the caller (it outlives this view). */
  scan?: LoadedScan | null;
  onScanChange?: (scan: LoadedScan | null) => void;
}

export interface LoadedScan {
  volume: Volume;
  /** DICOM with known geometry: reformats are true to scale. */
  kind: 'dicom' | 'pictures';
  files: number;
  refused: string[];
}

type Loaded = LoadedScan;

export const PLANE_NAMES: Record<Volume['acquired'], Record<Plane, [string, string]>> = {
  axial: { acquired: ['محوري', 'Axial'], reformat_rows: ['إكليلي', 'Coronal'], reformat_cols: ['سهمي', 'Sagittal'] },
  coronal: { acquired: ['إكليلي', 'Coronal'], reformat_rows: ['محوري', 'Axial'], reformat_cols: ['سهمي', 'Sagittal'] },
  sagittal: { acquired: ['سهمي', 'Sagittal'], reformat_rows: ['محوري', 'Axial'], reformat_cols: ['إكليلي', 'Coronal'] },
  unknown: { acquired: ['المستوى الأصلي', 'Acquired plane'], reformat_rows: ['إعادة بناء 1', 'Reformat 1'], reformat_cols: ['إعادة بناء 2', 'Reformat 2'] },
};

const DICOM_REASONS: Record<DicomError['code'], [string, string]> = {
  compressed: ['مضغوط (JPEG/JPEG 2000/RLE) — صدّره من جهاز الأشعة دون ضغط', 'compressed (JPEG/JPEG 2000/RLE) — export it uncompressed from the scanner or PACS'],
  big_endian: ['بترتيب Big-endian غير مدعوم', 'big-endian, not supported'],
  unsupported_pixels: ['نوع البكسل غير مدعوم', 'pixel format not supported'],
  truncated: ['الملف ناقص', 'the file is incomplete'],
  not_dicom: ['ليس ملف DICOM', 'not a DICOM file'],
};

async function readPictures(files: File[]): Promise<{ volume: Volume; refused: string[] }> {
  const slices: DicomSlice[] = [];
  const refused: string[] = [];
  const sorted = [...files].sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }));
  for (const file of sorted) {
    try {
      const bmp = await createImageBitmap(file);
      const canvas = document.createElement('canvas');
      canvas.width = bmp.width;
      canvas.height = bmp.height;
      const ctx = canvas.getContext('2d');
      if (!ctx) throw new Error('no canvas');
      ctx.drawImage(bmp, 0, 0);
      bmp.close();
      const rgba = ctx.getImageData(0, 0, canvas.width, canvas.height).data;
      const pixels = new Float32Array(canvas.width * canvas.height);
      for (let i = 0; i < pixels.length; i++) pixels[i] = 0.299 * rgba[i * 4] + 0.587 * rgba[i * 4 + 1] + 0.114 * rgba[i * 4 + 2];
      slices.push({
        rows: canvas.height,
        cols: canvas.width,
        pixels,
        modality: 'OT',
        seriesUid: 'pictures',
        instanceNumber: slices.length,
        pixelSpacing: null,
        sliceThickness: null,
        spacingBetweenSlices: null,
        position: null,
        orientation: null,
        windowCenter: 128,
        windowWidth: 256,
        invert: false,
      });
    } catch {
      refused.push(file.name);
    }
  }
  return { volume: buildVolume(slices), refused };
}

export function ClinicalImagingMprViewer({ language = 'ar', scan, onScanChange }: ClinicalImagingMprViewerProps) {
  const isAr = language === 'ar';
  const T = (ar: string, en: string) => (isAr ? ar : en);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [ownScan, setOwnScan] = useState<Loaded | null>(null);
  const loaded = scan !== undefined ? scan : ownScan;
  const setLoaded = (next: Loaded | null) => (onScanChange ? onScanChange(next) : setOwnScan(next));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [plane, setPlane] = useState<Plane>('acquired');
  const [indexByPlane, setIndexByPlane] = useState<Record<Plane, number>>({ acquired: 0, reformat_rows: 0, reformat_cols: 0 });
  const [center, setCenter] = useState(40);
  const [width, setWidth] = useState(400);
  const [invert, setInvert] = useState(false);
  const dragRef = useRef<{ x: number; y: number; c: number; w: number } | null>(null);

  const vol = loaded?.volume ?? null;
  const length = vol ? planeLength(vol, plane) : 0;
  const index = Math.min(indexByPlane[plane], Math.max(0, length - 1));
  const canReformat = Boolean(vol && loaded?.kind === 'dicom' && vol.depth > 1);
  const isCt = vol?.modality === 'CT';
  const names = PLANE_NAMES[vol?.acquired ?? 'unknown'];

  const resetWindow = (v: Volume) => {
    if (v.windowCenter !== null && v.windowWidth !== null) {
      setCenter(v.windowCenter);
      setWidth(v.windowWidth);
    } else {
      setCenter((v.min + v.max) / 2);
      setWidth(Math.max(1, v.max - v.min));
    }
    setInvert(v.invert);
  };

  const image = useMemo(() => (vol ? extractPlane(vol, plane, index) : null), [vol, plane, index]);

  // Reopened on a scan kept by the caller: start mid-volume with the file's window.
  useEffect(() => {
    if (!loaded) return;
    const v = loaded.volume;
    setIndexByPlane({ acquired: Math.floor(v.depth / 2), reformat_rows: Math.floor(v.rows / 2), reformat_cols: Math.floor(v.cols / 2) });
    resetWindow(v);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !image) return;
    canvas.width = image.width;
    canvas.height = image.height;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const img = ctx.createImageData(image.width, image.height);
    windowToGrey(image.values, center, width, invert, img.data);
    ctx.putImageData(img, 0, 0);
  }, [image, center, width, invert]);

  // Mouse wheel moves through the slices (the page must not scroll meanwhile).
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const onWheel = (e: WheelEvent) => {
      if (!length) return;
      e.preventDefault();
      const step = e.deltaY > 0 ? 1 : -1;
      setIndexByPlane((prev) => ({ ...prev, [plane]: Math.min(length - 1, Math.max(0, Math.min(prev[plane], length - 1) + step)) }));
    };
    canvas.addEventListener('wheel', onWheel, { passive: false });
    return () => canvas.removeEventListener('wheel', onWheel);
  }, [plane, length, loaded]);

  const handleFiles = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(event.target.files ?? []);
    event.target.value = '';
    if (!files.length) return;
    setBusy(true);
    setError(null);
    try {
      const pictures = files.filter((f) => /^image\/(png|jpeg|webp)$/.test(f.type));
      const others = files.filter((f) => !pictures.includes(f));
      let next: Loaded;
      if (others.length) {
        const slices: DicomSlice[] = [];
        const refused: string[] = [];
        let lastReason: DicomError['code'] | null = null;
        for (const f of others) {
          try {
            slices.push(...parseDicom(await f.arrayBuffer()));
          } catch (err) {
            refused.push(f.name);
            if (err instanceof DicomError) lastReason = err.code;
          }
        }
        if (!slices.length) {
          const reason = lastReason ? DICOM_REASONS[lastReason] : DICOM_REASONS.not_dicom;
          throw new Error(T(`تعذّر فتح الملفات: ${reason[0]}.`, `Could not open the files: ${reason[1]}.`));
        }
        next = { volume: buildVolume(slices), kind: 'dicom', files: others.length, refused };
      } else {
        const { volume, refused } = await readPictures(pictures);
        next = { volume, kind: 'pictures', files: pictures.length, refused };
      }
      setLoaded(next);
      setPlane('acquired');
      setIndexByPlane({
        acquired: Math.floor(next.volume.depth / 2),
        reformat_rows: Math.floor(next.volume.rows / 2),
        reformat_cols: Math.floor(next.volume.cols / 2),
      });
      resetWindow(next.volume);
    } catch (err) {
      if (err instanceof DicomError) {
        const reason = DICOM_REASONS[err.code];
        setError(T(`تعذّر فتح الصور: ${reason[0]}.`, `Could not open the images: ${reason[1]}.`));
      } else {
        setError(err instanceof Error ? err.message : T('تعذّر فتح الصور.', 'Could not open the images.'));
      }
    } finally {
      setBusy(false);
    }
  };

  const onPointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    dragRef.current = { x: e.clientX, y: e.clientY, c: center, w: width };
  };
  const onPointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const d = dragRef.current;
    if (!d || !vol) return;
    const k = Math.max(1, vol.max - vol.min) / 400;
    setWidth(Math.max(1, d.w + (e.clientX - d.x) * k));
    setCenter(d.c + (e.clientY - d.y) * k);
  };
  const onPointerUp = () => {
    dragRef.current = null;
  };
  const onKeyDown = (e: React.KeyboardEvent) => {
    if (!length) return;
    const step = e.key === 'ArrowUp' || e.key === 'ArrowRight' ? 1 : e.key === 'ArrowDown' || e.key === 'ArrowLeft' ? -1 : 0;
    if (!step) return;
    e.preventDefault();
    setIndexByPlane((prev) => ({ ...prev, [plane]: Math.min(length - 1, Math.max(0, index + step)) }));
  };

  const range = vol ? Math.max(1, vol.max - vol.min) : 1;

  return (
    <div className="flex h-full min-h-[520px] flex-col rounded-2xl border border-studio-line/70 bg-studio-bg p-4 text-studio-ink" data-testid="patient-imaging">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-studio-accent/30 bg-studio-accent/15 px-3 py-2 text-xs">
        <div className="flex items-center gap-2 font-semibold text-studio-accent">
          <ShieldAlert className="h-4 w-4 shrink-0 text-studio-accent" />
          <span>
            {T(
              'صور المريض الحقيقية — تُفتح على هذا الجهاز فقط ولا تُرفع. للعرض والمراجعة، وليست بديلاً عن محطة القراءة المعتمدة.',
              'The patient’s real images — opened on this device only, never uploaded. For viewing and review, not a replacement for a certified reading station.'
            )}
          </span>
        </div>
        <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg bg-studio-accent px-3 py-1.5 text-xs font-bold text-studio-bg transition hover:bg-studio-accent/85">
          <Upload className="h-3.5 w-3.5" />
          <span>{busy ? T('جاري القراءة…', 'Reading…') : T('فتح سلسلة DICOM أو صور', 'Open a DICOM series or images')}</span>
          <input type="file" multiple accept=".dcm,application/dicom,image/png,image/jpeg,image/webp,*/*" onChange={handleFiles} className="hidden" disabled={busy} />
        </label>
      </div>

      {error && <div className="mb-3 rounded-xl border border-red-500/40 bg-red-950/40 px-3 py-2 text-xs text-red-200" role="alert">{error}</div>}

      {!vol ? (
        <div className="flex flex-1 items-center justify-center rounded-xl border border-studio-line bg-black p-6 text-center">
          <div className="max-w-md space-y-2 text-xs text-studio-mute">
            <p className="text-sm font-bold text-studio-ink">{T('لم تُفتح صور بعد', 'No images open yet')}</p>
            <p>
              {T(
                'اختر كل ملفات السلسلة (CT أو MRI) دفعة واحدة لعرضها بالمستوى الأصلي وإعادة بنائها بالمستويين الآخرين. يُدعم DICOM غير المضغوط؛ صور PNG/JPEG تُعرض كشرائح فقط.',
                'Select all the files of a series (CT or MRI) at once to view the acquired plane and the two reformatted planes. Uncompressed DICOM is supported; PNG/JPEG images are shown as slices only.'
              )}
            </p>
          </div>
        </div>
      ) : (
        <div className="grid flex-1 grid-cols-1 gap-3 lg:grid-cols-12">
          <div className="flex min-h-[420px] items-center justify-center overflow-hidden rounded-xl border border-studio-line bg-black lg:col-span-8">
            <canvas
              ref={canvasRef}
              tabIndex={0}
              onKeyDown={onKeyDown}
              onPointerDown={onPointerDown}
              onPointerMove={onPointerMove}
              onPointerUp={onPointerUp}
              onPointerCancel={onPointerUp}
              aria-label={T('الصورة — اسحب لضبط النافذة، العجلة أو الأسهم للتنقل بين الشرائح', 'Image — drag to adjust the window; wheel or arrow keys move through slices')}
              className="max-h-[560px] max-w-full cursor-crosshair outline-none"
              style={image ? { aspectRatio: `${image.width * image.pixelAspect} / ${image.height}`, width: '100%', height: 'auto', imageRendering: 'auto' } : undefined}
            />
          </div>

          <div className="space-y-3 text-xs lg:col-span-4">
            <div className="rounded-xl border border-studio-line bg-studio-panel/80 p-3">
              <div className="mb-2 font-bold text-studio-ink">{T('المستوى', 'Plane')}</div>
              <div className="flex gap-1">
                {(['acquired', 'reformat_rows', 'reformat_cols'] as Plane[]).map((p) => {
                  const disabled = p !== 'acquired' && !canReformat;
                  return (
                    <button
                      key={p}
                      type="button"
                      disabled={disabled}
                      aria-pressed={plane === p}
                      onClick={() => setPlane(p)}
                      className={`flex-1 rounded-lg px-2 py-1.5 font-semibold disabled:opacity-40 ${plane === p ? 'bg-studio-accent/15 text-studio-accent ring-1 ring-inset ring-studio-accent/40' : 'bg-studio-raised text-studio-ink/80'}`}
                    >
                      {isAr ? names[p][0] : names[p][1]}
                    </button>
                  );
                })}
              </div>
              {!canReformat && (
                <p className="mt-2 text-[11px] text-studio-mute">
                  {loaded?.kind === 'pictures'
                    ? T('إعادة البناء تحتاج ملفات DICOM: الصور العادية لا تحمل المسافات بين الشرائح.', 'Reformats need DICOM files: ordinary pictures carry no slice spacing.')
                    : T('إعادة البناء تحتاج أكثر من شريحة.', 'Reformats need more than one slice.')}
                </p>
              )}
              {canReformat && !vol.spacing && (
                <p className="mt-2 text-[11px] text-amber-300">{T('المسافات غير مذكورة في الملفات: النِّسب تقريبية.', 'Spacing is missing from the files: proportions are approximate.')}</p>
              )}
              <div className="mt-3 flex justify-between text-[11px] text-studio-ink/80">
                <span>{T('الشريحة', 'Slice')}</span>
                <span className="font-mono">
                  {index + 1} / {length}
                </span>
              </div>
              <input
                type="range"
                min={0}
                max={Math.max(0, length - 1)}
                value={index}
                onChange={(e) => setIndexByPlane((prev) => ({ ...prev, [plane]: Number(e.target.value) }))}
                className="w-full accent-studio-accent"
                aria-label={T('الشريحة', 'Slice')}
              />
            </div>

            <div className="rounded-xl border border-studio-line bg-studio-panel/80 p-3">
              <div className="mb-2 flex items-center gap-1.5 font-bold text-studio-ink">
                <Contrast className="h-3.5 w-3.5" />
                {T('النافذة', 'Window')}
                {isCt && <span className="font-normal text-studio-mute">(HU)</span>}
              </div>
              {isCt && (
                <div className="mb-2 grid grid-cols-2 gap-1">
                  {CT_WINDOWS.map((w) => (
                    <button
                      key={w.id}
                      type="button"
                      onClick={() => {
                        setCenter(w.center);
                        setWidth(w.width);
                      }}
                      className={`rounded-lg px-2 py-1 font-semibold ${center === w.center && width === w.width ? 'bg-studio-accent/15 text-studio-accent ring-1 ring-inset ring-studio-accent/40' : 'bg-studio-raised text-studio-ink/80'}`}
                    >
                      {isAr ? w.ar : w.en}
                    </button>
                  ))}
                </div>
              )}
              <div className="flex justify-between text-[11px] text-studio-ink/80">
                <span>{T('المركز', 'Centre')}</span>
                <span className="font-mono">{Math.round(center)}</span>
              </div>
              <input type="range" min={vol.min} max={vol.max} step={range / 500} value={center} onChange={(e) => setCenter(Number(e.target.value))} className="w-full accent-studio-accent" aria-label={T('مركز النافذة', 'Window centre')} />
              <div className="flex justify-between text-[11px] text-studio-ink/80">
                <span>{T('العرض', 'Width')}</span>
                <span className="font-mono">{Math.round(width)}</span>
              </div>
              <input type="range" min={1} max={range * 1.5} step={range / 500} value={width} onChange={(e) => setWidth(Number(e.target.value))} className="w-full accent-studio-accent" aria-label={T('عرض النافذة', 'Window width')} />
              <div className="mt-2 flex gap-1">
                <button type="button" onClick={() => setInvert((v) => !v)} aria-pressed={invert} className={`flex-1 rounded-lg px-2 py-1 font-semibold ${invert ? 'bg-studio-accent/15 text-studio-accent ring-1 ring-inset ring-studio-accent/40' : 'bg-studio-raised text-studio-ink/80'}`}>
                  {T('عكس', 'Invert')}
                </button>
                <button type="button" onClick={() => resetWindow(vol)} className="inline-flex flex-1 items-center justify-center gap-1 rounded-lg bg-studio-raised px-2 py-1 font-semibold text-studio-ink/80">
                  <RotateCcw className="h-3 w-3" />
                  {T('من الملف', 'From file')}
                </button>
              </div>
            </div>

            <div className="space-y-1 rounded-xl border border-studio-line bg-studio-panel/80 p-3 text-[11px] text-studio-mute" dir="ltr">
              <div>
                {vol.modality || '—'} · {vol.cols}×{vol.rows} · {vol.depth} {T('شريحة', 'slices')}
              </div>
              {vol.spacing && (
                <div>
                  {vol.spacing[0].toFixed(2)} × {vol.spacing[1].toFixed(2)} × {vol.spacing[2].toFixed(2)} mm
                </div>
              )}
              {(vol.skipped > 0 || (loaded?.refused.length ?? 0) > 0) && (
                <div className="text-amber-300">
                  {T(
                    `لم يُعرض ${vol.skipped + (loaded?.refused.length ?? 0)} ملف (سلسلة أخرى أو صيغة غير مدعومة).`,
                    `${vol.skipped + (loaded?.refused.length ?? 0)} file(s) not shown (another series or unsupported format).`
                  )}
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
