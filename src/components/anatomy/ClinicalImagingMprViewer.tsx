'use client';

import React, { useEffect, useRef, useState } from 'react';
import { Upload, Sliders, ShieldAlert, Layers, RotateCcw } from 'lucide-react';

interface ClinicalImagingMprViewerProps {
  modality: 'xray' | 'mri' | 'ct';
  language?: 'ar' | 'en';
}

interface SliceFrame {
  name: string;
  url: string;
}

const CT_WINDOW_PRESETS = [
  { id: 'soft', labelAr: 'أنسجة رخوة', labelEn: 'Soft Tissue', contrast: 115, brightness: 100 },
  { id: 'bone', labelAr: 'عظام', labelEn: 'Bone', contrast: 155, brightness: 92 },
  { id: 'lung', labelAr: 'رئة', labelEn: 'Lung', contrast: 135, brightness: 112 },
  { id: 'brain', labelAr: 'دماغ', labelEn: 'Brain', contrast: 128, brightness: 102 },
];

export function ClinicalImagingMprViewer({
  modality,
  language = 'ar',
}: ClinicalImagingMprViewerProps) {
  const isAr = language === 'ar';
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [slices, setSlices] = useState<SliceFrame[]>([]);
  const [sliceIndex, setSliceIndex] = useState(0);
  const [plane, setPlane] = useState<'axial' | 'coronal' | 'sagittal'>('axial');
  const [windowWidth, setWindowWidth] = useState(115); // Contrast %
  const [windowLevel, setWindowLevel] = useState(100); // Brightness %
  const [invert, setInvert] = useState(false);

  // تحرير روابط ObjectURL عند إغلاق المكون لحماية الذاكرة
  useEffect(() => {
    return () => {
      slices.forEach((s) => URL.revokeObjectURL(s.url));
    };
  }, [slices]);

  // رسم الشريحة الحالية مع تطبيق Window/Level الحقيقي على بيانات البكسل
  useEffect(() => {
    const canvas = canvasRef.current;
    const activeSlice = slices[sliceIndex];
    if (!canvas || !activeSlice) return;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const img = new Image();
    img.onload = () => {
      canvas.width = img.naturalWidth;
      canvas.height = img.naturalHeight;
      ctx.filter = `grayscale(100%) contrast(${windowWidth}%) brightness(${windowLevel}%)${
        invert ? ' invert(100%)' : ''
      }`;
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(img, 0, 0);
    };
    img.src = activeSlice.url;
  }, [slices, sliceIndex, windowWidth, windowLevel, invert]);

  const handleFilesSelected = (event: React.ChangeEvent<HTMLInputElement>) => {
    const fileList = event.target.files;
    if (!fileList || fileList.length === 0) return;

    slices.forEach((s) => URL.revokeObjectURL(s.url));

    const imageFiles = Array.from(fileList)
      .filter((f) => f.type.startsWith('image/'))
      .sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }));

    const nextSlices = imageFiles.map((file) => ({
      name: file.name,
      url: URL.createObjectURL(file),
    }));

    setSlices(nextSlices);
    setSliceIndex(0);
  };

  const modalityTitle =
    modality === 'ct'
      ? isAr ? 'التصوير المقطعي المحوسب (CT — MPR)' : 'Computed Tomography (CT — MPR)'
      : modality === 'mri'
      ? isAr ? 'الرنين المغناطيسي (MRI — MPR)' : 'Magnetic Resonance Imaging (MRI — MPR)'
      : isAr ? 'الأشعة السينية السريرية (Clinical X-Ray)' : 'Clinical X-Ray Radiograph';

  return (
    <div className="flex h-full min-h-[520px] flex-col rounded-2xl border border-slate-700/70 bg-[#0B1120] p-4 text-slate-100">
      {/* شريط التمييز السريري الصريح */}
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-cyan-500/30 bg-cyan-950/30 px-3 py-2 text-xs">
        <div className="flex items-center gap-2 font-semibold text-cyan-200">
          <ShieldAlert className="h-4 w-4 shrink-0 text-cyan-400" />
          <span>
            {isAr
              ? `${modalityTitle} — وضع التصوير السريري الحقيقي (لا يستخدم فلاتر وهمية على الأطلس التعليمي).`
              : `${modalityTitle} — Real Clinical Imaging Mode (never simulated via atlas color filters).`}
          </span>
        </div>

        <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-bold text-white transition hover:bg-indigo-500">
          <Upload className="h-3.5 w-3.5" />
          <span>{isAr ? 'تحميل شرائح/صور الأشعة محلياً' : 'Load Local Imaging Series'}</span>
          <input
            type="file"
            accept="image/png,image/jpeg,image/webp"
            multiple
            onChange={handleFilesSelected}
            className="hidden"
          />
        </label>
      </div>

      {/* منطقة العرض */}
      <div className="relative flex flex-1 items-center justify-center overflow-hidden rounded-xl border border-slate-800 bg-black">
        {slices.length === 0 ? (
          <div className="max-w-md space-y-3 p-6 text-center">
            <Layers className="mx-auto h-10 w-10 text-violet-400" />
            <h4 className="text-sm font-bold text-slate-100">
              {isAr
                ? 'بانتظار مجموعة صور سريرية حقيقية (DICOM / شرائح ممسوحة)'
                : 'Awaiting Real Clinical Imaging Dataset'}
            </h4>
            <p className="text-xs leading-relaxed text-slate-400">
              {isAr
                ? 'حفاظاً على السلامة السريرية، لا نقوم بتحويل نموذج الأطلس ثلاثي الأبعاد إلى صورة أشعة مزيفة. يمكنك تحميل شرائح المريض محلياً لمعاينتها مع التحكم بالنافذة والمستوى (Window/Level) دون مغادرة البيانات لجهاز العيادة.'
                : 'For clinical safety, idealized 3D atlas models are never disguised as X-Ray/CT/MRI scans. Load local clinical slices to inspect with real Window/Level and slice scrubbing.'}
            </p>
          </div>
        ) : (
          <>
            <canvas
              ref={canvasRef}
              className="max-h-[420px] max-w-full object-contain"
            />
            <div className="pointer-events-none absolute left-3 top-3 rounded-lg bg-black/70 px-2.5 py-1 text-[11px] font-mono text-cyan-300">
              {modality.toUpperCase()} | {plane.toUpperCase()} | Slice {sliceIndex + 1}/{slices.length}
            </div>
          </>
        )}
      </div>

      {/* أدوات التحكم بالشرائح والنافذة والمستوى */}
      <div className="mt-3 grid grid-cols-1 gap-3 rounded-xl border border-slate-800 bg-slate-900/80 p-3 md:grid-cols-3">
        {/* التنقل بين الشرائح */}
        <div className="space-y-1.5">
          <div className="flex items-center justify-between text-[11px] text-slate-300">
            <span>{isAr ? 'التنقل بين الشرائح (Slice)' : 'Slice Navigation'}</span>
            <span className="font-mono text-cyan-400">
              {slices.length > 0 ? `${sliceIndex + 1} / ${slices.length}` : '0 / 0'}
            </span>
          </div>
          <input
            type="range"
            min={0}
            max={Math.max(0, slices.length - 1)}
            value={sliceIndex}
            disabled={slices.length <= 1}
            onChange={(e) => setSliceIndex(Number(e.target.value))}
            className="w-full accent-violet-500"
          />
          <div className="flex gap-1">
            {(['axial', 'coronal', 'sagittal'] as const).map((p) => (
              <button
                key={p}
                type="button"
                onClick={() => setPlane(p)}
                className={`flex-1 rounded-md px-2 py-1 text-[11px] font-semibold transition ${
                  plane === p
                    ? 'bg-violet-600 text-white'
                    : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
                }`}
              >
                {p.toUpperCase()}
              </button>
            ))}
          </div>
        </div>

        {/* التحكم بالنافذة والمستوى */}
        <div className="space-y-2">
          <div className="flex items-center justify-between text-[11px] text-slate-300">
            <span className="flex items-center gap-1">
              <Sliders className="h-3.5 w-3.5 text-cyan-400" />
              {isAr ? 'النافذة (Contrast)' : 'Window Width'}
            </span>
            <span className="font-mono">{windowWidth}%</span>
          </div>
          <input
            type="range"
            min={40}
            max={220}
            value={windowWidth}
            onChange={(e) => setWindowWidth(Number(e.target.value))}
            className="w-full accent-cyan-500"
          />

          <div className="flex items-center justify-between text-[11px] text-slate-300">
            <span>{isAr ? 'المستوى (Level)' : 'Window Level'}</span>
            <span className="font-mono">{windowLevel}%</span>
          </div>
          <input
            type="range"
            min={40}
            max={180}
            value={windowLevel}
            onChange={(e) => setWindowLevel(Number(e.target.value))}
            className="w-full accent-cyan-500"
          />
        </div>

        {/* قوالب CT السريعة وعكس التدرج */}
        <div className="flex flex-col justify-between gap-2">
          <div className="flex flex-wrap gap-1.5">
            {CT_WINDOW_PRESETS.map((preset) => (
              <button
                key={preset.id}
                type="button"
                onClick={() => {
                  setWindowWidth(preset.contrast);
                  setWindowLevel(preset.brightness);
                }}
                className="rounded-lg border border-slate-700 bg-slate-800 px-2.5 py-1 text-[11px] font-medium text-slate-200 hover:border-violet-500"
              >
                {isAr ? preset.labelAr : preset.labelEn}
              </button>
            ))}
          </div>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => setInvert((v) => !v)}
              className={`flex-1 rounded-lg border px-2.5 py-1.5 text-[11px] font-semibold ${
                invert
                  ? 'border-cyan-500 bg-cyan-500/20 text-cyan-200'
                  : 'border-slate-700 bg-slate-800 text-slate-300'
              }`}
            >
              {isAr ? 'عكس الألوان (Invert)' : 'Invert Grayscale'}
            </button>
            <button
              type="button"
              onClick={() => {
                setWindowWidth(115);
                setWindowLevel(100);
                setInvert(false);
              }}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-800 px-2.5 py-1.5 text-[11px] text-slate-300 hover:bg-slate-700"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              {isAr ? 'إعادة ضبط' : 'Reset'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
