'use client';

// The patient's opened scan beside the 3D atlas: the three planes through one point,
// linked by a crosshair. Shown only once a scan is open; it is not aligned to the atlas.

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Expand, X } from 'lucide-react';
import { extractPlane, windowToGrey, type Plane } from '@/lib/imaging/dicom';
import { centreVoxel, stepVoxel, voxelFromPlane, voxelInPlane, type Voxel } from '@/lib/imaging/crosshair';
import { PLANE_NAMES, type LoadedScan } from '@/components/anatomy/ClinicalImagingMprViewer';

interface ScanPlanesPanelProps {
  scan: LoadedScan;
  isAr: boolean;
  onOpenFull: () => void;
  onClose: () => void;
}

interface Win {
  center: number;
  width: number;
}

function PlaneView({
  scan,
  plane,
  point,
  win,
  label,
  onPoint,
  onWindow,
}: {
  scan: LoadedScan;
  plane: Plane;
  point: Voxel;
  win: Win;
  label: string;
  onPoint: (next: (v: Voxel) => Voxel) => void;
  onWindow: (w: Win) => void;
}) {
  const vol = scan.volume;
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const drag = useRef<{ x: number; y: number; w: Win; moved: boolean } | null>(null);
  const at = voxelInPlane(vol, plane, point);
  const image = useMemo(() => extractPlane(vol, plane, at.index), [vol, plane, at.index]);

  useEffect(() => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return;
    canvas.width = image.width;
    canvas.height = image.height;
    const img = ctx.createImageData(image.width, image.height);
    windowToGrey(image.values, win.center, win.width, vol.invert, img.data);
    ctx.putImageData(img, 0, 0);
    // Crosshair through the shared point.
    ctx.strokeStyle = 'rgba(55, 214, 192, 0.75)';
    ctx.lineWidth = Math.max(1, image.width / 320);
    ctx.beginPath();
    ctx.moveTo(at.px + 0.5, 0);
    ctx.lineTo(at.px + 0.5, image.height);
    ctx.moveTo(0, at.py + 0.5);
    ctx.lineTo(image.width, at.py + 0.5);
    ctx.stroke();
  }, [image, win, vol.invert, at.px, at.py]);

  // The wheel moves through this plane's slices without scrolling the page.
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      const step = e.deltaY > 0 ? 1 : -1;
      onPoint((v) => stepVoxel(vol, plane, v, step));
    };
    canvas.addEventListener('wheel', onWheel, { passive: false });
    return () => canvas.removeEventListener('wheel', onWheel);
  }, [vol, plane, onPoint]);

  const toPixel = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    return [((e.clientX - r.left) / r.width) * image.width, ((e.clientY - r.top) / r.height) * image.height] as const;
  };

  return (
    <figure className="relative overflow-hidden rounded-md border border-studio-line bg-black" data-testid={`scan-plane-${plane}`}>
      <canvas
        ref={canvasRef}
        aria-label={label}
        className="block w-full cursor-crosshair touch-none"
        style={{ aspectRatio: `${image.width * image.pixelAspect} / ${image.height}` }}
        onPointerDown={(e) => {
          try {
            e.currentTarget.setPointerCapture(e.pointerId);
          } catch {
            // Capture is a convenience; the click still works without it.
          }
          drag.current = { x: e.clientX, y: e.clientY, w: win, moved: false };
        }}
        onPointerMove={(e) => {
          const d = drag.current;
          if (!d) return;
          if (Math.hypot(e.clientX - d.x, e.clientY - d.y) > 4) d.moved = true;
          if (!d.moved) return;
          const k = Math.max(1, vol.max - vol.min) / 400;
          onWindow({ width: Math.max(1, d.w.width + (e.clientX - d.x) * k), center: d.w.center + (e.clientY - d.y) * k });
        }}
        onPointerUp={(e) => {
          const d = drag.current;
          drag.current = null;
          if (d && !d.moved) {
            const [px, py] = toPixel(e);
            onPoint((v) => voxelFromPlane(vol, plane, v, px, py));
          }
        }}
        onPointerCancel={() => (drag.current = null)}
      />
      <figcaption className="pointer-events-none absolute inset-x-0 top-0 flex justify-between px-2 py-1 text-[10px] font-semibold text-studio-ink/90" dir="ltr">
        <span>{label}</span>
        <span className="font-mono text-studio-mute">
          {at.index + 1}/{plane === 'acquired' ? vol.depth : plane === 'reformat_rows' ? vol.rows : vol.cols}
        </span>
      </figcaption>
    </figure>
  );
}

export function ScanPlanesPanel({ scan, isAr, onOpenFull, onClose }: ScanPlanesPanelProps) {
  const vol = scan.volume;
  const [point, setPoint] = useState<Voxel>(() => centreVoxel(vol));
  const [win, setWin] = useState<Win>(() =>
    vol.windowCenter !== null && vol.windowWidth !== null
      ? { center: vol.windowCenter, width: vol.windowWidth }
      : { center: (vol.min + vol.max) / 2, width: Math.max(1, vol.max - vol.min) }
  );
  useEffect(() => setPoint(centreVoxel(vol)), [vol]);

  // Reformats need real slice geometry (DICOM with more than one slice).
  const planes: Plane[] = scan.kind === 'dicom' && vol.depth > 1 ? ['acquired', 'reformat_rows', 'reformat_cols'] : ['acquired'];
  const names = PLANE_NAMES[vol.acquired];

  return (
    <aside className="flex min-h-0 flex-col gap-2 rounded-lg border border-studio-line bg-studio-panel p-2" data-testid="scan-planes" aria-label={isAr ? 'صور المريض' : 'Patient scan'}>
      <div className="flex items-center justify-between gap-2 px-1">
        <div className="min-w-0">
          <div className="truncate text-xs font-semibold text-studio-ink">{isAr ? 'صور المريض' : 'Patient scan'}</div>
          <div className="truncate text-[10px] text-studio-mute" dir="ltr">
            {vol.modality || '—'} · {vol.cols}×{vol.rows}×{vol.depth}
          </div>
        </div>
        <div className="flex shrink-0 gap-0.5">
          <button type="button" onClick={onOpenFull} title={isAr ? 'فتح بالحجم الكامل' : 'Open full size'} aria-label={isAr ? 'فتح بالحجم الكامل' : 'Open full size'} className="flex h-7 w-7 items-center justify-center rounded text-studio-mute hover:bg-studio-raised hover:text-studio-ink">
            <Expand className="h-3.5 w-3.5" />
          </button>
          <button type="button" onClick={onClose} title={isAr ? 'إخفاء' : 'Hide'} aria-label={isAr ? 'إخفاء' : 'Hide'} className="flex h-7 w-7 items-center justify-center rounded text-studio-mute hover:bg-studio-raised hover:text-studio-ink">
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>
      <div className={`grid min-h-0 gap-2 xl:flex xl:flex-col xl:overflow-y-auto ${planes.length === 3 ? 'grid-cols-3' : 'grid-cols-1 max-xl:mx-auto max-xl:w-1/2'}`}>
        {planes.map((p) => (
          <PlaneView key={p} scan={scan} plane={p} point={point} win={win} label={isAr ? names[p][0] : names[p][1]} onPoint={setPoint} onWindow={setWin} />
        ))}
      </div>
      <p className="px-1 text-[10px] leading-snug text-studio-mute">
        {isAr
          ? 'صور المريض الحقيقية، غير مطابَقة مع الأطلس ثلاثي الأبعاد. انقر لتحديد نقطة، اسحب لضبط النافذة، العجلة للشرائح.'
          : 'The patient’s real images, not aligned with the 3D atlas. Click to set the point, drag for the window, wheel for slices.'}
      </p>
    </aside>
  );
}
