'use client';

// Nerve impulses, arterial flow and venous return over the atlas, with injury or occlusion.

import { Activity, Ban, Droplets, Play, Square, Zap } from 'lucide-react';
import { nerveKind, vesselKind, type SignalMode } from '@/lib/anatomy/conduction';

export interface SignalSettings {
  mode: SignalMode;
  stimulusId: string | null;
  blockId: string | null;
  speed: number;
}

export interface SignalStats {
  reached: number;
  cutOffIds: string[];
  /** The model has no structures of this kind loaded, or the start point is missing. */
  empty: boolean;
}

interface Props {
  isAr: boolean;
  mode: SignalMode;
  onMode: (mode: SignalMode) => void;
  signal: SignalSettings | null;
  stats: SignalStats | null;
  busy: boolean;
  selected: { id: string; nameEn: string; system: string } | null;
  nameOf: (id: string) => string;
  onChange: (next: SignalSettings | null) => void;
  onGoTo: (id: string) => void;
}

const MODES: Array<{ id: SignalMode; Icon: typeof Zap; en: string; ar: string }> = [
  { id: 'nerve', Icon: Zap, en: 'Nerve impulse', ar: 'السيال العصبي' },
  { id: 'artery', Icon: Activity, en: 'Arterial flow', ar: 'الجريان الشرياني' },
  { id: 'vein', Icon: Droplets, en: 'Venous return', ar: 'العود الوريدي' },
];

export function kindMatches(mode: SignalMode, s: { nameEn: string; system: string } | null): boolean {
  if (!s) return false;
  return mode === 'nerve' ? nerveKind(s.nameEn, s.system) === 'peripheral' : vesselKind(s.nameEn, s.system) === mode;
}

export default function SignalPanel({ isAr, mode, onMode, signal, stats, busy, selected, nameOf, onChange, onGoTo }: Props) {
  const running = signal?.mode === mode ? signal : null;
  const fits = kindMatches(mode, selected);
  const canStart = mode === 'nerve' ? fits : true;
  const canBlock = Boolean(running && fits && selected && selected.id !== running.stimulusId);

  const hint =
    mode === 'nerve'
      ? isAr
        ? 'اختر عصباً محيطياً في العرض ثلاثي الأبعاد (مثل العصب المتوسط) ثم حفّزه.'
        : 'Select a peripheral nerve in the 3D view (for example the median nerve), then stimulate it.'
      : isAr
        ? 'يبدأ الجريان من الأوعية الكبيرة عند القلب. لإحداث انسداد اختر وعاءً ثم اضغط «انسداد».'
        : 'Flow starts at the great vessels of the heart. To occlude a vessel, select it, then press Occlude.';

  return (
    <section className="space-y-2 rounded-xl border border-studio-line bg-studio-bg2/60 p-3" data-testid="signal-panel" aria-label={isAr ? 'محاكاة الإشارة والجريان' : 'Signal and flow simulation'}>
      <div className="flex rounded-md bg-studio-bg p-0.5 text-[11px]" role="group" aria-label={isAr ? 'نوع المحاكاة' : 'Simulation type'}>
        {MODES.map(({ id, Icon, en, ar }) => (
          <button
            key={id}
            type="button"
            aria-pressed={mode === id}
            data-testid={`signal-mode-${id}`}
            onClick={() => onMode(id)}
            className={`flex flex-1 items-center justify-center gap-1 rounded px-1.5 py-1 ${mode === id ? 'bg-studio-raised text-studio-ink' : 'text-studio-mute hover:text-studio-ink'}`}
          >
            <Icon className="h-3.5 w-3.5" aria-hidden />
            {isAr ? ar : en}
          </button>
        ))}
      </div>

      <p className="text-[11px] leading-relaxed text-studio-mute">{hint}</p>
      {selected && (
        <p className="text-[11px] text-studio-ink" dir="ltr">
          {selected.nameEn}
          {!fits && <span className="text-studio-mute"> — {isAr ? 'ليس من هذا النوع' : 'not this kind'}</span>}
        </p>
      )}

      <div className="flex flex-wrap gap-1.5">
        <button
          type="button"
          data-testid="signal-start"
          disabled={!canStart || busy}
          onClick={() => onChange({ mode, stimulusId: mode === 'nerve' ? selected!.id : null, blockId: null, speed: signal?.speed ?? 1 })}
          className="inline-flex items-center gap-1 rounded-md bg-studio-accent px-2 py-1 text-[11px] font-semibold text-studio-bg hover:bg-studio-accent/90 disabled:opacity-40"
        >
          <Play className="h-3.5 w-3.5" aria-hidden />
          {mode === 'nerve' ? (isAr ? 'حفّز العصب المحدد' : 'Stimulate selected nerve') : isAr ? 'ابدأ الجريان' : 'Start flow'}
        </button>
        {running && (
          <>
            <button
              type="button"
              data-testid="signal-block"
              disabled={!canBlock || busy}
              onClick={() => onChange({ ...running, blockId: selected!.id })}
              className="inline-flex items-center gap-1 rounded-md border border-studio-line px-2 py-1 text-[11px] font-semibold text-studio-ink hover:border-red-400/60 disabled:opacity-40"
            >
              <Ban className="h-3.5 w-3.5" aria-hidden />
              {mode === 'nerve' ? (isAr ? 'أصب المحدد' : 'Injure selected') : isAr ? 'انسداد المحدد' : 'Occlude selected'}
            </button>
            {running.blockId && (
              <button
                type="button"
                onClick={() => onChange({ ...running, blockId: null })}
                className="rounded-md border border-studio-line px-2 py-1 text-[11px] text-studio-ink hover:bg-studio-line"
              >
                {mode === 'nerve' ? (isAr ? 'أزل الإصابة' : 'Remove injury') : isAr ? 'أزل الانسداد' : 'Remove occlusion'}
              </button>
            )}
            <button
              type="button"
              data-testid="signal-stop"
              onClick={() => onChange(null)}
              className="inline-flex items-center gap-1 rounded-md border border-studio-line px-2 py-1 text-[11px] text-studio-ink hover:bg-studio-line"
            >
              <Square className="h-3 w-3" aria-hidden />
              {isAr ? 'إيقاف' : 'Stop'}
            </button>
          </>
        )}
      </div>

      {running && (
        <label className="flex items-center gap-2 text-[11px] text-studio-mute">
          {isAr ? 'سرعة العرض' : 'Viewing speed'}
          <input
            type="range"
            min={0.25}
            max={2}
            step={0.25}
            value={running.speed}
            onChange={(e) => onChange({ ...running, speed: Number(e.target.value) })}
            className="flex-1 accent-[var(--studio-accent,#2dd4bf)]"
          />
          <span className="w-8 tabular-nums text-studio-ink">{running.speed}×</span>
        </label>
      )}

      {busy && <p className="text-[11px] text-studio-mute">{isAr ? 'جارٍ تتبّع الاتصالات…' : 'Tracing connections…'}</p>}
      {running && stats && !busy && (
        <div className="space-y-1 text-[11px]" data-testid="signal-stats" aria-live="polite">
          {stats.empty ? (
            <p className="text-amber-300">
              {isAr ? 'لا توجد بنى من هذا النوع متصلة في النموذج المحمّل لهذه المنطقة.' : 'No connected structures of this kind in the model loaded for this region.'}
            </p>
          ) : (
            <p className="text-studio-ink">
              {isAr ? `تصل الإشارة إلى ${stats.reached} بنية` : `Reaches ${stats.reached} structures`}
              {running.blockId && (isAr ? ` · متوقفة عند ${nameOf(running.blockId)}` : `, stopped at ${nameOf(running.blockId)}`)}
            </p>
          )}
          {stats.cutOffIds.length > 0 && (
            <div>
              <p className="font-semibold text-red-300">
                {mode === 'nerve'
                  ? isAr
                    ? `فقدت التوصيل (${stats.cutOffIds.length}):`
                    : `Conduction lost (${stats.cutOffIds.length}):`
                  : isAr
                    ? `بلا جريان (${stats.cutOffIds.length}):`
                    : `No flow (${stats.cutOffIds.length}):`}
              </p>
              <div className="mt-1 flex flex-wrap gap-1">
                {stats.cutOffIds.slice(0, 40).map((id) => (
                  <button key={id} type="button" dir="ltr" onClick={() => onGoTo(id)} className="rounded bg-studio-raised px-1.5 py-0.5 text-[10px] text-studio-ink hover:bg-studio-accent/25">
                    {nameOf(id)}
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      <p className="text-[10px] leading-relaxed text-studio-mute">
        {mode === 'nerve'
          ? isAr
            ? 'توضيحي: تنتشر الإشارة من نقطة التحفيز إلى كل الفروع البعيدة، وإلى الخلف على مسار العصب نفسه حتى الحبل الشوكي أو الدماغ فقط. البنى متصلة حيث تتلامس في النموذج، والألياف المفردة والعضلات المعصّبة غير ممثلة. السرعة مبطّأة كثيراً للعرض.'
            : 'Illustrative: the impulse runs from the stimulus point into every distal branch, and back along the nerve’s own path only as far as the spinal cord or brain. Structures connect where they touch in the model; single fibres and the muscles supplied are not modelled. Speed is slowed far down for viewing.'
          : isAr
            ? 'توضيحي: الجريان من القلب في الشرايين وإليه في الأوردة، عبر الأوعية المتلامسة في النموذج. لا ضغط ولا دوران جانبي ولا معدّل جريان حقيقي. السرعة مبطّأة للعرض.'
            : 'Illustrative: flow away from the heart in arteries and back to it in veins, through vessels that touch in the model. No pressure, collateral circulation or real flow rate. Speed is slowed for viewing.'}
      </p>
    </section>
  );
}
