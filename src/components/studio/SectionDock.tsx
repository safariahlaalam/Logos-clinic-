'use client';

// Surgical Studio: three live sections (axial, coronal, sagittal) cut from the 3D model on
// show, beside it, so the surgeon never leaves the model to look at a section. A click on one
// section moves the other two through that point, as on an imaging workstation. The images are
// the atlas meshes cut by a plane (generic anatomy), not the patient's scan.

import { useCallback, useEffect, useRef, useState } from 'react';
import { ChevronDown, ChevronUp, Crosshair } from 'lucide-react';

export type SectionAxis = 'axial' | 'coronal' | 'sagittal';
/** Where the three planes cross, as fractions (0–1) of the model's bounds along x, y, z. */
export type SectionPoint = { x: number; y: number; z: number };

/** Where the model's bounds sit in a section image, as fractions of its width and height. */
export type SectionFrame = { x0: number; y0: number; w: number; h: number };
/** Draws one section into the canvas; null when nothing is on show. */
export type SectionRenderer = (axis: SectionAxis, at: SectionPoint, canvas: HTMLCanvasElement) => SectionFrame | null;

interface Props {
  isAr: boolean;
  render: SectionRenderer;
  /** Changes whenever the model on show changes (structures, cuts, blood), to redraw. */
  stamp: number;
  /** Where the planes start, e.g. the operative target. */
  focus: SectionPoint | null;
  /** Something in the scene moves on its own (an operation, the heartbeat): redraw now and then. */
  live: boolean;
}

const AXES: Array<{ id: SectionAxis; ar: string; en: string; hint: { ar: string; en: string } }> = [
  { id: 'axial', ar: 'محوري', en: 'Axial', hint: { ar: 'من جهة القدمين؛ يمين المريض على يسار الصورة', en: 'From the feet; patient’s right on the image left' } },
  { id: 'coronal', ar: 'إكليلي', en: 'Coronal', hint: { ar: 'من الأمام؛ يمين المريض على يسار الصورة', en: 'From the front; patient’s right on the image left' } },
  { id: 'sagittal', ar: 'سهمي', en: 'Sagittal', hint: { ar: 'من الجهة اليسرى؛ الأمام على يسار الصورة', en: 'From the left side; anterior on the image left' } },
];

/** Which point coordinate each section's slider moves, and which two its image spans (u across, v down). */
const AXIS_OF: Record<SectionAxis, { along: keyof SectionPoint; u: keyof SectionPoint; v: keyof SectionPoint; flipU: boolean; flipV: boolean }> = {
  axial: { along: 'y', u: 'x', v: 'z', flipU: false, flipV: true },
  coronal: { along: 'z', u: 'x', v: 'y', flipU: false, flipV: true },
  sagittal: { along: 'x', u: 'z', v: 'y', flipU: true, flipV: true },
};

export default function SectionDock({ isAr, render, stamp, focus, live }: Props) {
  const T = (ar: string, en: string) => (isAr ? ar : en);
  const [open, setOpen] = useState(true);
  const [at, setAt] = useState<SectionPoint>(focus ?? { x: 0.5, y: 0.5, z: 0.5 });
  const canvases = useRef(new Map<SectionAxis, HTMLCanvasElement>());
  const [lines, setLines] = useState<Partial<Record<SectionAxis, SectionFrame | null>>>({});

  const focusKey = focus ? `${focus.x.toFixed(3)},${focus.y.toFixed(3)},${focus.z.toFixed(3)}` : '';
  useEffect(() => {
    if (focus) setAt(focus);
    // Only a new focus moves the planes, not every render of the same one.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [focusKey]);

  const draw = useCallback(() => {
    const next: typeof lines = {};
    for (const a of AXES) {
      const c = canvases.current.get(a.id);
      if (c && c.clientWidth > 0) next[a.id] = render(a.id, at, c);
    }
    setLines(next);
  }, [render, at]);

  // Redraw when the planes move or the model changes; a light timer catches blood and motion.
  useEffect(() => {
    if (!open) return;
    const id = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(id);
  }, [open, draw, stamp]);
  useEffect(() => {
    if (!open || !live) return;
    const id = window.setInterval(() => {
      if (!document.hidden) draw();
    }, 1200);
    return () => window.clearInterval(id);
  }, [open, live, draw]);

  const pick = (axis: SectionAxis, e: React.MouseEvent<HTMLCanvasElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    const map = AXIS_OF[axis];
    const l = lines[axis];
    if (!l) return;
    const toPoint = (f: number, flip: boolean) => Math.min(1, Math.max(0, flip ? 1 - f : f));
    const fu = toPoint(((e.clientX - r.left) / r.width - l.x0) / l.w, map.flipU);
    const fv = toPoint(((e.clientY - r.top) / r.height - l.y0) / l.h, map.flipV);
    setAt((p) => ({ ...p, [map.u]: fu, [map.v]: fv }));
  };

  return (
    <div className="rounded-xl border border-studio-line bg-studio-panel/90 text-xs backdrop-blur" data-testid="section-dock">
      <div className="flex items-center gap-2 px-2.5 py-1.5">
        <Crosshair className="h-3.5 w-3.5 text-studio-accent" />
        <span className="font-semibold text-studio-ink">{T('المقاطع من النموذج', 'Sections of the model')}</span>
        <span className="text-[10px] text-studio-mute">{T('تشريح عام مقطوع بمستوى، وليس صور المريض. انقر على مقطع لنقل المستويين الآخرين.', 'Generic anatomy cut by a plane, not the patient’s scan. Click a section to move the other two.')}</span>
        <button
          type="button"
          onClick={() => setOpen((v) => !v)}
          aria-expanded={open}
          title={open ? T('إخفاء المقاطع', 'Hide the sections') : T('إظهار المقاطع', 'Show the sections')}
          data-testid="section-dock-toggle"
          className="ms-auto rounded-md p-1 text-studio-mute hover:bg-studio-bg2 hover:text-studio-ink"
        >
          {open ? <ChevronDown className="h-4 w-4" /> : <ChevronUp className="h-4 w-4" />}
        </button>
      </div>
      {open && (
        <div className="grid grid-cols-3 gap-2 px-2.5 pb-2.5" dir="ltr">
          {AXES.map((a) => {
            const map = AXIS_OF[a.id];
            const value = at[map.along];
            return (
              <figure key={a.id} className="min-w-0" data-testid={`section-${a.id}`}>
                <div className="relative h-[clamp(6.5rem,17vh,11rem)] overflow-hidden rounded-md border border-studio-line bg-black">
                  <canvas
                    ref={(el) => {
                      if (el) canvases.current.set(a.id, el);
                      else canvases.current.delete(a.id);
                    }}
                    onClick={(e) => pick(a.id, e)}
                    className="h-full w-full cursor-crosshair"
                    aria-label={T(`مقطع ${a.ar}`, `${a.en} section`)}
                    role="img"
                  />
                  {(() => {
                    const l = lines[a.id];
                    if (!l) return null;
                    const fu = map.flipU ? 1 - at[map.u] : at[map.u];
                    const fv = map.flipV ? 1 - at[map.v] : at[map.v];
                    return (
                      <>
                        <span className="pointer-events-none absolute inset-y-0 w-px bg-studio-accent/70" style={{ left: `${(l.x0 + fu * l.w) * 100}%` }} />
                        <span className="pointer-events-none absolute inset-x-0 h-px bg-studio-accent/70" style={{ top: `${(l.y0 + fv * l.h) * 100}%` }} />
                      </>
                    );
                  })()}
                  {lines[a.id] === null && <p className="absolute inset-0 grid place-items-center text-[11px] text-studio-mute">{T('لا شيء معروض', 'Nothing on show')}</p>}
                  <span className="absolute start-1.5 top-1 text-[11px] font-semibold text-studio-ink drop-shadow" dir={isAr ? 'rtl' : 'ltr'}>
                    {T(a.ar, a.en)}
                  </span>
                </div>
                <figcaption className="mt-1 flex items-center gap-1.5" dir={isAr ? 'rtl' : 'ltr'}>
                  <input
                    type="range"
                    min={0}
                    max={1000}
                    value={Math.round(value * 1000)}
                    onChange={(e) => setAt((p) => ({ ...p, [map.along]: Number(e.target.value) / 1000 }))}
                    aria-label={T(`موضع المقطع ${a.ar}`, `${a.en} section position`)}
                    data-testid={`section-${a.id}-slider`}
                    className="min-w-0 flex-1 accent-studio-accent"
                  />
                </figcaption>
                <p className="text-[10px] leading-tight text-studio-mute">{T(a.hint.ar, a.hint.en)}</p>
              </figure>
            );
          })}
        </div>
      )}
    </div>
  );
}
