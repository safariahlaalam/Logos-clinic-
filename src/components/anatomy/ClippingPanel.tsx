'use client';

// Clipping planes for the 3D studio: up to six at once, each axial, sagittal or
// coronal, tilted to make it oblique, flipped, or switched off.

import { FlipVertical2, Plus, Trash2 } from 'lucide-react';
import { MAX_CLIP_PLANES, newClipPlane, type ClipAxis, type ClipPlaneSpec } from '@/lib/anatomy/workspaceTools';

const AXES: Record<ClipAxis, [string, string]> = {
  axial: ['محوري', 'Axial'],
  sagittal: ['سهمي', 'Sagittal'],
  coronal: ['إكليلي', 'Coronal'],
};

interface Props {
  planes: ClipPlaneSpec[];
  onChange: (planes: ClipPlaneSpec[]) => void;
  showOutlines: boolean;
  onShowOutlines: (on: boolean) => void;
  isAr: boolean;
  disabled?: boolean;
}

export function ClippingPanel({ planes, onChange, showOutlines, onShowOutlines, isAr, disabled }: Props) {
  const update = (id: string, patch: Partial<ClipPlaneSpec>) => onChange(planes.map((p) => (p.id === id ? { ...p, ...patch } : p)));
  const label = (axis: ClipAxis) => AXES[axis][isAr ? 0 : 1];

  const slider = (p: ClipPlaneSpec, key: 'tiltA' | 'tiltB', ar: string, en: string) => (
    <label className="flex items-center gap-2 text-[10px] text-studio-mute">
      <span className="w-12 shrink-0">{isAr ? ar : en}</span>
      <input
        type="range"
        min={-60}
        max={60}
        step={1}
        value={p[key]}
        disabled={disabled || !p.enabled}
        onChange={(e) => update(p.id, { [key]: Number(e.target.value) })}
        onDoubleClick={() => update(p.id, { [key]: 0 })}
        className="min-w-0 flex-1 accent-studio-accent2 disabled:opacity-40"
        aria-label={`${label(p.axis)} ${isAr ? ar : en}`}
      />
      <span className="w-8 text-end font-mono tabular-nums">{p[key]}°</span>
    </label>
  );

  return (
    <div className="space-y-2" data-testid="clipping-panel">
      <div className="flex flex-wrap items-center gap-1.5">
        {(Object.keys(AXES) as ClipAxis[]).map((axis) => (
          <button
            key={axis}
            type="button"
            disabled={disabled || planes.length >= MAX_CLIP_PLANES}
            onClick={() => onChange([...planes, newClipPlane(axis, `${axis}-${Date.now().toString(36)}`)])}
            className="inline-flex items-center gap-1 rounded-lg bg-studio-raised px-2 py-1 text-[11px] font-semibold text-studio-ink hover:bg-studio-line disabled:opacity-40"
            data-testid={`clip-add-${axis}`}
          >
            <Plus className="h-3 w-3" />
            {label(axis)}
          </button>
        ))}
        <label className="ms-auto inline-flex items-center gap-1.5 text-[11px] text-studio-ink/80">
          <input type="checkbox" checked={showOutlines} onChange={(e) => onShowOutlines(e.target.checked)} className="accent-studio-accent" />
          {isAr ? 'إظهار حدود المستويات' : 'Show plane outlines'}
        </label>
      </div>

      {planes.length === 0 && (
        <p className="text-[11px] text-studio-mute">{isAr ? 'أضف مستوى قص من الأزرار أعلاه.' : 'Add a cutting plane with the buttons above.'}</p>
      )}

      <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
        {planes.map((p) => {
          const oblique = p.tiltA !== 0 || p.tiltB !== 0;
          return (
            <div key={p.id} className={`rounded-lg border p-2 ${p.enabled ? 'border-studio-line bg-studio-bg2/70' : 'border-dashed border-studio-line'}`} data-testid="clip-plane">
              <div className="mb-1 flex items-center gap-1.5">
                <input
                  type="checkbox"
                  checked={p.enabled}
                  disabled={disabled}
                  onChange={(e) => update(p.id, { enabled: e.target.checked })}
                  className="accent-studio-accent"
                  aria-label={`${label(p.axis)} ${isAr ? 'مفعّل' : 'on'}`}
                />
                <span className="text-[11px] font-semibold text-studio-ink">{label(p.axis)}</span>
                {oblique && <span className="rounded bg-studio-accent2/15 px-1 text-[10px] text-studio-accent2">{isAr ? 'مائل' : 'Oblique'}</span>}
                <button
                  type="button"
                  disabled={disabled || !p.enabled}
                  aria-pressed={p.flip}
                  onClick={() => update(p.id, { flip: !p.flip })}
                  title={isAr ? 'إبقاء الجهة الأخرى' : 'Keep the other side'}
                  className={`ms-auto rounded p-1 disabled:opacity-40 ${p.flip ? 'text-studio-accent' : 'text-studio-mute hover:text-studio-ink'}`}
                  aria-label={isAr ? 'عكس جهة القص' : 'Flip the cut'}
                >
                  <FlipVertical2 className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  disabled={disabled}
                  onClick={() => onChange(planes.filter((x) => x.id !== p.id))}
                  className="rounded p-1 text-studio-mute hover:text-red-300 disabled:opacity-40"
                  aria-label={isAr ? 'حذف المستوى' : 'Remove plane'}
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
              <label className="flex items-center gap-2 text-[10px] text-studio-mute">
                <span className="w-12 shrink-0">{isAr ? 'الموضع' : 'Position'}</span>
                <input
                  type="range"
                  min={0}
                  max={1}
                  step={0.005}
                  value={p.t}
                  disabled={disabled || !p.enabled}
                  onChange={(e) => update(p.id, { t: Number(e.target.value) })}
                  className="min-w-0 flex-1 accent-studio-accent disabled:opacity-40"
                  aria-label={`${label(p.axis)} ${isAr ? 'الموضع' : 'position'}`}
                  data-testid="clip-position"
                />
                <span className="w-8 text-end font-mono tabular-nums">{Math.round(p.t * 100)}%</span>
              </label>
              {slider(p, 'tiltA', 'ميل ١', 'Tilt 1')}
              {slider(p, 'tiltB', 'ميل ٢', 'Tilt 2')}
            </div>
          );
        })}
      </div>
    </div>
  );
}
