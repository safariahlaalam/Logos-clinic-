'use client';

// Heart tab of the studio: illustrative heartbeat and coronary flow on the generic
// Z-Anatomy heart, blocking an artery to see what lies downstream, and the usual
// territory on the AHA 17-segment map.

import { Ban, HeartPulse, Pause, Play } from 'lucide-react';
import {
  CORONARY_VESSELS,
  LV_SEGMENTS,
  bullseyeLayout,
  coronaryVessel,
  downstreamOf,
  territoryOf,
  vesselDepth,
  type CoronaryMain,
} from '@/lib/anatomy/coronary';

const MAIN_COLOUR: Record<CoronaryMain, string> = { LAD: '#e0607e', RCA: '#e8a33d', LCx: '#5aa9e6' };

interface Props {
  isAr: boolean;
  inHeart: boolean;
  onOpenHeart: () => void;
  available: ReadonlySet<string>;
  beating: boolean;
  onBeating: (on: boolean) => void;
  bpm: number;
  onBpm: (bpm: number) => void;
  blocked: string | null;
  onBlock: (name: string | null) => void;
  onShowVessel: (name: string) => void;
}

function arc(cx: number, cy: number, r0: number, r1: number, from: number, to: number): string {
  const rad = (d: number) => (d * Math.PI) / 180;
  const pt = (r: number, d: number) => `${(cx + r * Math.cos(rad(d))).toFixed(2)} ${(cy - r * Math.sin(rad(d))).toFixed(2)}`;
  const large = to - from > 180 ? 1 : 0;
  return `M ${pt(r1, from)} A ${r1} ${r1} 0 ${large} 0 ${pt(r1, to)} L ${pt(r0, to)} A ${r0} ${r0} 0 ${large} 1 ${pt(r0, from)} Z`;
}

function Bullseye({ isAr, lost }: { isAr: boolean; lost: Set<number> | null }) {
  const radii: Array<[number, number]> = [
    [62, 88],
    [38, 62],
    [16, 38],
    [0, 16],
  ];
  const label = (n: number, ring: number, from: number, to: number) => {
    const r = ring === 3 ? 0 : (radii[ring][0] + radii[ring][1]) / 2;
    const d = (((from + to) / 2) * Math.PI) / 180;
    return { x: 90 + r * Math.cos(d), y: 90 - r * Math.sin(d) };
  };
  return (
    <svg viewBox="0 0 180 180" className="mx-auto h-44 w-44" role="img" aria-label={isAr ? 'خريطة المقاطع السبعة عشر للبطين الأيسر' : 'Left ventricle 17-segment map'} data-testid="coronary-bullseye">
      {bullseyeLayout().map(({ n, ring, from, to }) => {
        const seg = LV_SEGMENTS[n - 1];
        const off = lost ? !lost.has(n) : false;
        const fill = lost ? (off ? '#2a3442' : '#b3263e') : MAIN_COLOUR[seg.main];
        const p = label(n, ring, from, to);
        return (
          <g key={n}>
            {ring === 3 ? (
              <circle cx={90} cy={90} r={16} fill={fill} stroke="#0b1118" strokeWidth={1.5} />
            ) : (
              <path d={arc(90, 90, radii[ring][0], radii[ring][1], from, to)} fill={fill} stroke="#0b1118" strokeWidth={1.5} />
            )}
            <title>{`${n}. ${isAr ? seg.ar : seg.en} — ${seg.main}`}</title>
            <text x={p.x} y={p.y} textAnchor="middle" dominantBaseline="central" fontSize={9} fontWeight={600} fill={off ? '#7c8896' : '#fff'}>
              {n}
            </text>
          </g>
        );
      })}
    </svg>
  );
}

export function CoronaryPanel({ isAr, inHeart, onOpenHeart, available, beating, onBeating, bpm, onBpm, blocked, onBlock, onShowVessel }: Props) {
  const downstream = blocked ? downstreamOf(blocked) : null;
  const lostSegments = blocked ? territoryOf(blocked) : null;
  const blockedVessel = blocked ? coronaryVessel(blocked) : undefined;
  const arteries = CORONARY_VESSELS.filter((v) => v.kind === 'artery');
  const veins = CORONARY_VESSELS.filter((v) => v.kind === 'vein');

  if (!inHeart) {
    return (
      <div className="space-y-3 text-xs" data-testid="coronary-panel">
        <p className="text-studio-ink/80">
          {isAr
            ? 'نبض القلب وجريان الدم في الشرايين التاجية يعملان على نموذج القلب في منطقة «القلب».'
            : 'The heartbeat and coronary flow run on the heart model in the Heart region.'}
        </p>
        <button type="button" onClick={onOpenHeart} data-testid="coronary-open-heart" className="inline-flex items-center gap-1.5 rounded-lg bg-studio-accent px-3 py-1.5 font-semibold text-studio-bg">
          <HeartPulse className="h-3.5 w-3.5" />
          {isAr ? 'افتح القلب' : 'Open the heart'}
        </button>
      </div>
    );
  }

  const row = (name: string) => {
    const v = coronaryVessel(name)!;
    const has = available.has(name);
    const isDown = Boolean(downstream?.has(name));
    const indent = v.kind === 'artery' ? vesselDepth(name) - 1 : vesselDepth(name) === 1 ? 0 : 1;
    return (
      <li key={name} className="flex items-center gap-1.5" style={{ paddingInlineStart: `${indent * 14}px` }}>
        <button
          type="button"
          disabled={!has}
          onClick={() => onShowVessel(name)}
          className={`min-w-0 flex-1 truncate rounded px-1.5 py-1 text-start ${isDown ? 'text-studio-mute line-through' : 'text-studio-ink hover:bg-studio-raised'} disabled:opacity-40`}
          title={has ? name : isAr ? 'غير موجود في هذا النموذج' : 'Not in this model'}
        >
          <span className="me-1 font-mono text-[10px] text-studio-accent">{v.abbr}</span>
          {isAr ? v.nameAr : name}
        </button>
        {v.kind === 'artery' && (
          <button
            type="button"
            disabled={!has}
            aria-pressed={blocked === name}
            data-testid={`coronary-block-${v.abbr}`}
            onClick={() => onBlock(blocked === name ? null : name)}
            className={`inline-flex items-center gap-1 rounded px-1.5 py-1 text-[10px] font-semibold disabled:opacity-40 ${blocked === name ? 'bg-red-500/20 text-red-300' : 'text-studio-mute hover:bg-studio-raised hover:text-studio-ink'}`}
          >
            <Ban className="h-3 w-3" />
            {blocked === name ? (isAr ? 'مسدود' : 'Blocked') : isAr ? 'سدّ' : 'Block'}
          </button>
        )}
      </li>
    );
  };

  return (
    <div className="space-y-3 text-xs" data-testid="coronary-panel">
      <div className="rounded-xl border border-studio-line bg-studio-bg2/70 p-2.5">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => onBeating(!beating)}
            aria-pressed={beating}
            data-testid="coronary-beat"
            className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 font-semibold ${beating ? 'bg-red-500/20 text-red-200' : 'bg-studio-accent text-studio-bg'}`}
          >
            {beating ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
            {beating ? (isAr ? 'إيقاف النبض' : 'Stop the beat') : isAr ? 'شغّل النبض والجريان' : 'Start beat and flow'}
          </button>
          <span className="ms-auto font-mono tabular-nums text-studio-ink" data-testid="coronary-bpm">
            {bpm} {isAr ? 'نبضة/د' : 'bpm'}
          </span>
        </div>
        <input
          type="range"
          min={40}
          max={150}
          step={1}
          value={bpm}
          onChange={(e) => onBpm(Number(e.target.value))}
          aria-label={isAr ? 'معدل النبض' : 'Heart rate'}
          className="mt-2 w-full accent-studio-accent"
        />
        <p className="mt-1 text-[10px] text-studio-mute">
          {isAr
            ? 'توهج أحمر: الدم الشرياني يتقدم في الانبساط، حين يجري معظم دم الشريان التاجي الأيسر. توهج أزرق: العودة الوريدية إلى الجيب التاجي في الانقباض.'
            : 'Red glow: arterial blood moving out in diastole, when most left coronary flow happens. Blue glow: venous return to the coronary sinus in systole.'}
        </p>
      </div>

      <div>
        <p className="mb-1 font-semibold text-studio-ink">{isAr ? 'الشرايين التاجية (من الأبهر)' : 'Coronary arteries (from the aorta)'}</p>
        <ul className="space-y-0.5" data-testid="coronary-arteries">
          {arteries.map((v) => row(v.name))}
        </ul>
        <p className="mb-1 mt-2 font-semibold text-studio-ink">{isAr ? 'الأوردة القلبية (إلى الأذين الأيمن)' : 'Cardiac veins (to the right atrium)'}</p>
        <ul className="space-y-0.5">{[...veins].sort((a, b) => vesselDepth(a.name) - vesselDepth(b.name)).map((v) => row(v.name))}</ul>
      </div>

      <div className="rounded-xl border border-studio-line bg-studio-bg2/70 p-2.5">
        <p className="mb-1 font-semibold text-studio-ink">
          {blockedVessel
            ? isAr
              ? `منطقة التروية المعتادة لـ ${blockedVessel.nameAr}`
              : `Usual territory of the ${blockedVessel.name.toLowerCase()}`
            : isAr
              ? 'مناطق التروية المعتادة للبطين الأيسر'
              : 'Usual left ventricle territories'}
        </p>
        <Bullseye isAr={isAr} lost={lostSegments && lostSegments.length ? new Set(lostSegments) : null} />
        {!blocked && (
          <div className="mt-1 flex justify-center gap-3 text-[10px] text-studio-ink/80">
            {(Object.keys(MAIN_COLOUR) as CoronaryMain[]).map((m) => (
              <span key={m} className="inline-flex items-center gap-1">
                <span className="h-2.5 w-2.5 rounded-sm" style={{ background: MAIN_COLOUR[m] }} />
                {m}
              </span>
            ))}
          </div>
        )}
        {blocked && lostSegments && (
          <p className="mt-1 text-[11px] text-studio-ink" data-testid="coronary-territory">
            {lostSegments.length
              ? isAr
                ? `المقاطع ${lostSegments.join('، ')} (${lostSegments.length} من 17).`
                : `Segments ${lostSegments.join(', ')} (${lostSegments.length} of 17).`
              : isAr
                ? 'لا منطقة مستقلة لهذا الفرع في خريطة المقاطع.'
                : 'This branch has no territory of its own on the segment map.'}
          </p>
        )}
        {blockedVessel?.noteEn && <p className="mt-1 text-[11px] text-studio-ink/80">{isAr ? blockedVessel.noteAr : blockedVessel.noteEn}</p>}
        {blocked && (
          <button type="button" onClick={() => onBlock(null)} className="mt-2 rounded-lg bg-studio-raised px-2.5 py-1 text-[11px] text-studio-ink hover:bg-studio-line">
            {isAr ? 'إزالة الانسداد' : 'Clear the block'}
          </button>
        )}
        <p className="mt-2 text-[10px] text-studio-mute">
          {isAr
            ? 'نموذج المقاطع السبعة عشر لجمعية القلب الأمريكية (Cerqueira وآخرون، Circulation 2002؛ PMID 11815441). يختلف توزيع الشرايين كثيراً بين الأشخاص.'
            : 'AHA 17-segment model (Cerqueira et al., Circulation 2002; PMID 11815441). Coronary anatomy varies considerably between people.'}
        </p>
      </div>

      <p className="rounded-lg border border-amber-400/30 bg-amber-400/10 p-2 text-[10px] text-amber-100">
        {isAr
          ? 'للتعليم فقط: الحركة والتوقيت والانسداد توضيحية على قلب تشريحي عام، وليست محاكاة فسيولوجية ولا تمثل قلب مريض.'
          : 'For teaching only: motion, timing and blockage are illustrative on a generic anatomical heart, not a physiological simulation or any patient’s heart.'}
      </p>
    </div>
  );
}
