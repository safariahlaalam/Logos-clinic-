'use client';

// Surgical Studio: the procedure library in the studio side panel. Shows each
// procedure's draft content and, honestly, which of its parts exist in the app.

import { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { ArrowLeft, ArrowRight, BookOpen, Box, Calculator, ChevronDown, CircleSlash, Eye, EyeOff, ExternalLink, Pause, Play, ShieldAlert, SkipBack, SkipForward } from 'lucide-react';
import { ANATOMY_ASSET_BUNDLES } from '@/lib/anatomy/anatomyCatalog';
import { ANATOMY_REGIONS, ZANATOMY_BUNDLE_ID, regionMembers, type AnatomyRegionId } from '@/lib/anatomy/regions';
import { parseStructureIndex, type StructureIndexEntry } from '@/lib/anatomy/structureIndex';
import { PROCEDURES, PROCEDURES_BY_ID, SPECIALTIES } from '@/lib/studio/procedures';
import { bundlesNeeded, resolveProcedure, type ResolvedAnatomy } from '@/lib/studio/resolve';
import { stageFrame, stageSeconds } from '@/lib/studio/stagePlayer';
import { refMatches, type AnatomyRef, type AnatomyRole, type Bilingual, type ProcedureRecord } from '@/lib/studio/types';
import ClinicalCalculatorsModal from '@/components/ClinicalCalculatorCard';
import { PERIOPERATIVE_CALCULATOR_IDS } from '@/lib/clinical-calculators';
import { SCENARIOS } from '@/lib/studio/scenarios/liverLesion';
import PcsCataloguePanel from '@/components/studio/PcsCataloguePanel';
import CaseAnalysisPanel from '@/components/studio/CaseAnalysisPanel';

const indexCache = new Map<string, Promise<StructureIndexEntry[]>>();

export function loadIndex(bundleId: string): Promise<StructureIndexEntry[]> {
  let p = indexCache.get(bundleId);
  if (!p) {
    const path = ANATOMY_ASSET_BUNDLES.find((b) => b.id === bundleId)?.structureIndexPath;
    p = path
      ? fetch(path)
          .then((r) => (r.ok ? r.json() : null))
          .then(parseStructureIndex)
          .catch(() => {
            indexCache.delete(bundleId);
            return [];
          })
      : Promise.resolve([]);
    indexCache.set(bundleId, p);
  }
  return p;
}

/** The first candidate region that shows a structure, else its whole model. */
export function regionForStructure(
  ref: AnatomyRef,
  ids: string[],
  entries: StructureIndexEntry[],
  candidates: AnatomyRegionId[]
): AnatomyRegionId | null {
  for (const id of candidates) {
    const region = ANATOMY_REGIONS.find((r) => r.id === id);
    if (!region || region.bundleId !== ref.bundleId) continue;
    const m = regionMembers(region, entries);
    if (!m.focus || ids.some((x) => m.focus!.has(x) || m.context.has(x))) return id;
  }
  if (ref.bundleId === ZANATOMY_BUNDLE_ID) return 'whole_body';
  return ANATOMY_REGIONS.find((r) => r.group === 'organ' && r.bundleId === ref.bundleId)?.id ?? null;
}

const ROLE_LABEL: Record<AnatomyRole, Bilingual> = {
  target: { en: 'Operated on', ar: 'موضع العمل' },
  at_risk: { en: 'To protect', ar: 'بُنى يجب حمايتها' },
  landmark: { en: 'Landmarks', ar: 'علامات دالّة' },
  context: { en: 'Surroundings', ar: 'المحيط' },
};
const ROLES: AnatomyRole[] = ['target', 'at_risk', 'landmark', 'context'];

interface Props {
  isAr: boolean;
  regionId: AnatomyRegionId;
  /** Whether the 3D view is showing only the open procedure's anatomy. */
  highlighted: boolean;
  onHighlight: (refs: AnatomyRef[] | null) => void;
  /** frameWith: frame these structures together with it. */
  onShowStructure: (ref: AnatomyRef, regionId: AnatomyRegionId, frameWith?: AnatomyRef[]) => void;
  /** Open this procedure and show its anatomy (from the studio assistant); a new nonce repeats it. */
  request?: { id: string; nonce: number } | null;
  /** Open a staged lesion scenario. */
  onOpenScenario?: (id: string) => void;
  /** Run the interactive simulation composed from a catalogue code. */
  onSimulate?: (code: string) => void;
}

export default function ProceduresPanel({ isAr, regionId, highlighted, onHighlight, onShowStructure, request, onOpenScenario, onSimulate }: Props) {
  const [procId, setProcId] = useState<string | null>(request?.id ?? null);
  useEffect(() => {
    if (request && PROCEDURES_BY_ID.has(request.id)) setProcId(request.id);
  }, [request]);
  const procedure = procId ? PROCEDURES_BY_ID.get(procId) ?? null : null;
  const t = (b: Bilingual) => (isAr ? b.ar : b.en);
  const [riskOpen, setRiskOpen] = useState(false);
  const listRef = useRef<HTMLDivElement>(null);
  // The scores open above the page, or above the studio while it fills the screen (the only layer shown then).
  const [riskHost, setRiskHost] = useState<Element | null>(null);
  useEffect(() => {
    if (!riskOpen) return;
    const pick = () => {
      let host: Element | null = null;
      try {
        host = listRef.current?.closest(':fullscreen, :popover-open') ?? null;
      } catch {
        host = document.fullscreenElement;
      }
      setRiskHost(host ?? document.body);
    };
    pick();
    document.addEventListener('fullscreenchange', pick);
    return () => document.removeEventListener('fullscreenchange', pick);
  }, [riskOpen]);
  const riskModal = (
    <ClinicalCalculatorsModal
      isOpen={riskOpen}
      onClose={() => setRiskOpen(false)}
      specialtyId="perioperative"
      calculatorIds={PERIOPERATIVE_CALCULATOR_IDS}
      lang={isAr ? 'ar' : 'en'}
    />
  );
  const riskScores = riskOpen && riskHost ? createPortal(riskModal, riskHost) : null;

  /** A catalogue code's body part: frame that atlas structure on its own. */
  /** Highlight atlas structures and frame them together, the first in focus. */
  const showAtlasStructures = (list: Array<{ name: string; side?: 'left' | 'right' }>) => {
    loadIndex(ZANATOMY_BUNDLE_ID).then((entries) => {
      const refs: AnatomyRef[] = list.map((s) => ({ bundleId: ZANATOMY_BUNDLE_ID, name: s.name, role: 'target', ...(s.side ? { side: s.side } : {}) }));
      const ref = refs[0];
      if (!ref) return;
      const ids = entries.filter((e) => refMatches(e, ref)).map((e) => e.id);
      if (!ids.length) return;
      const target = regionForStructure(ref, ids, entries, [regionId, ...ANATOMY_REGIONS.filter((r) => !r.group && r.rules).map((r) => r.id)]);
      if (!target) return;
      onHighlight(refs);
      onShowStructure(ref, target, refs);
    });
  };
  const showCatalogueAnatomy = (name: string, side?: 'left' | 'right') => showAtlasStructures([{ name, side }]);

  if (!procedure) {
    const groups = (Object.keys(SPECIALTIES) as Array<keyof typeof SPECIALTIES>)
      .map((s) => ({ s, items: PROCEDURES.filter((p) => p.specialty === s) }))
      .filter((g) => g.items.length);
    return (
      <div ref={listRef} className="flex flex-1 flex-col gap-3 overflow-y-auto text-xs" data-testid="studio-procedures">
        <p className="text-[11px] leading-relaxed text-studio-mute">
          {isAr
            ? 'مكتبة الإجراءات الجراحية. المحتوى مسودة لم يراجعها طبيب بعد، وللتعليم والشرح فقط.'
            : 'Surgical procedure library. The content is a draft, not yet reviewed by a clinician, for teaching and explanation only.'}
        </p>
        <button
          type="button"
          data-testid="perioperative-risk-open"
          onClick={() => setRiskOpen(true)}
          className="flex w-full items-center gap-2 rounded-md border border-studio-line bg-studio-bg2 px-2.5 py-2 text-start text-studio-ink transition hover:border-studio-accent/60"
        >
          <Calculator className="h-3.5 w-3.5 shrink-0 text-studio-accent" />
          <span className="flex-1">
            <span className="block font-semibold">{isAr ? 'تقييم الخطورة قبل الجراحة' : 'Perioperative risk scores'}</span>
            <span className="block text-[11px] text-studio-mute">ASA, RCRI, ARISCAT</span>
          </span>
        </button>
        {groups.map(({ s, items }) => (
          <section key={s} aria-label={t(SPECIALTIES[s])}>
            <h3 className="mb-1 text-[11px] font-semibold text-studio-mute">{t(SPECIALTIES[s])}</h3>
            <ul className="space-y-1">
              {items.map((p) => (
                <li key={p.id}>
                  <button
                    type="button"
                    data-testid={`procedure-${p.id}`}
                    onClick={() => setProcId(p.id)}
                    className="flex w-full items-center justify-between gap-2 rounded-md border border-studio-line bg-studio-bg2 px-2.5 py-2 text-start text-studio-ink transition hover:border-studio-accent/60"
                  >
                    <span className="font-semibold">{t(p.name)}</span>
                    {isAr ? <ArrowLeft className="h-3.5 w-3.5 shrink-0 text-studio-mute" /> : <ArrowRight className="h-3.5 w-3.5 shrink-0 text-studio-mute" />}
                  </button>
                </li>
              ))}
            </ul>
          </section>
        ))}
        {onOpenScenario && (
          <section aria-label={isAr ? 'سيناريوهات تعليمية' : 'Educational scenarios'}>
            <h3 className="mb-1 text-[11px] font-semibold text-studio-mute">{isAr ? 'سيناريوهات تعليمية' : 'Educational scenarios'}</h3>
            <ul className="space-y-1">
              {SCENARIOS.map((sc) => (
                <li key={sc.id}>
                  <button
                    type="button"
                    data-testid={`scenario-${sc.id}`}
                    onClick={() => onOpenScenario(sc.id)}
                    className="flex w-full items-center justify-between gap-2 rounded-md border border-studio-line bg-studio-bg2 px-2.5 py-2 text-start text-studio-ink transition hover:border-studio-accent/60"
                  >
                    <span className="font-semibold">{t(sc.name)}</span>
                    {isAr ? <ArrowLeft className="h-3.5 w-3.5 shrink-0 text-studio-mute" /> : <ArrowRight className="h-3.5 w-3.5 shrink-0 text-studio-mute" />}
                  </button>
                </li>
              ))}
            </ul>
          </section>
        )}
        <CaseAnalysisPanel isAr={isAr} loadEntries={() => loadIndex(ZANATOMY_BUNDLE_ID)} onShow={showAtlasStructures} />
        <PcsCataloguePanel isAr={isAr} onShow={showCatalogueAnatomy} onSimulate={onSimulate} />
        {riskScores}
      </div>
    );
  }

  return (
    <ProcedureDetail
      key={procedure.id}
      procedure={procedure}
      isAr={isAr}
      regionId={regionId}
      highlighted={highlighted}
      onHighlight={onHighlight}
      onBack={() => setProcId(null)}
      onOpen={setProcId}
      onShowStructure={onShowStructure}
      autoShow={request?.id === procedure.id ? request.nonce : undefined}
    />
  );
}

/** Scrolls only the panel that holds the card, never the page around the studio. */
export function revealInPanel(el: HTMLElement) {
  for (let box = el.parentElement; box; box = box.parentElement) {
    if (!/(auto|scroll)/.test(getComputedStyle(box).overflowY) || box.scrollHeight <= box.clientHeight) continue;
    const r = el.getBoundingClientRect();
    const b = box.getBoundingClientRect();
    if (r.top < b.top) box.scrollTop -= b.top - r.top + 8;
    else if (r.bottom > b.bottom) box.scrollTop += Math.min(r.bottom - b.bottom + 8, r.top - b.top - 8);
    return;
  }
}

function ProcedureDetail({
  procedure: p,
  isAr,
  regionId,
  highlighted,
  onHighlight,
  onBack,
  onOpen,
  onShowStructure,
  autoShow,
}: {
  autoShow?: number;
  procedure: ProcedureRecord;
  isAr: boolean;
  regionId: AnatomyRegionId;
  highlighted: boolean;
  onHighlight: Props['onHighlight'];
  onBack: () => void;
  onOpen: (id: string) => void;
  onShowStructure: Props['onShowStructure'];
}) {
  const t = (b: Bilingual) => (isAr ? b.ar : b.en);
  const [indexes, setIndexes] = useState<Record<string, StructureIndexEntry[]> | null>(null);
  const [forPatient, setForPatient] = useState(false);
  const [openStage, setOpenStage] = useState<string | null>(p.stages[0]?.id ?? null);

  useEffect(() => {
    let live = true;
    const ids = bundlesNeeded(p);
    Promise.all(ids.map(loadIndex)).then((lists) => {
      if (live) setIndexes(Object.fromEntries(ids.map((id, i) => [id, lists[i]])));
    });
    return () => {
      live = false;
    };
  }, [p]);

  // Leaving the procedure gives the 3D view back its whole region.
  useEffect(() => () => onHighlight(null), [onHighlight]);

  const resolved = useMemo(() => (indexes ? resolveProcedure(p, indexes) : null), [p, indexes]);
  const byName = useMemo(() => new Map(resolved?.anatomy.map((a) => [a.ref.name, a]) ?? []), [resolved]);

  const show = (a: ResolvedAnatomy, all = false) => {
    if (!indexes || !a.ids.length) return;
    const target = regionForStructure(a.ref, a.ids, indexes[a.ref.bundleId] ?? [], [p.region, regionId, ...ANATOMY_REGIONS.filter((r) => !r.group && r.rules).map((r) => r.id)]);
    if (!target) return;
    const solid = p.anatomy.filter((x) => x.role !== 'context');
    onHighlight(solid);
    onShowStructure(a.ref, target, all ? solid : undefined);
  };
  const firstTarget = resolved?.anatomy.find((a) => a.ref.role === 'target' && a.ids.length) ?? resolved?.anatomy.find((a) => a.ids.length);

  // Stage player: frames each stage's anatomy in turn; the bar times the reading.
  const [current, setCurrent] = useState<number | null>(null);
  const [playing, setPlaying] = useState(false);
  const barRef = useRef<HTMLDivElement>(null);
  const animRef = useRef<Animation | null>(null);
  const stageListRef = useRef<HTMLOListElement>(null);

  const showStage = (i: number) => {
    const s = p.stages[i];
    if (!s || !resolved || !indexes) return;
    setCurrent(i);
    setOpenStage(s.id);
    requestAnimationFrame(() => {
      const card = stageListRef.current?.querySelector<HTMLElement>(`[data-stage="${s.id}"]`);
      if (card) revealInPanel(card);
    });
    const { focus, highlight } = stageFrame(s, resolved);
    // Nothing of this stage is modelled: the view stays where it was and the card says why.
    if (!focus) return;
    const target = regionForStructure(focus.ref, focus.ids, indexes[focus.ref.bundleId] ?? [], [p.region, regionId, ...ANATOMY_REGIONS.filter((r) => !r.group && r.rules).map((r) => r.id)]);
    if (!target) return;
    onHighlight(highlight);
    onShowStructure(focus.ref, target, highlight);
  };

  const togglePlay = () => {
    if (playing) return setPlaying(false);
    if (current === null || current >= p.stages.length - 1) showStage(0);
    setPlaying(true);
  };

  const showStageRef = useRef(showStage);
  showStageRef.current = showStage;
  const playingRef = useRef(playing);
  playingRef.current = playing;
  useEffect(() => {
    const el = barRef.current;
    const s = current === null ? null : p.stages[current];
    if (!el || !s || current === null || typeof el.animate !== 'function') return;
    const ms = stageSeconds(t(forPatient ? s.patient : s.explanation)) * 1000;
    const anim = el.animate([{ transform: 'scaleX(0)' }, { transform: 'scaleX(1)' }], { duration: ms, fill: 'forwards' });
    animRef.current = anim;
    anim.onfinish = () => {
      if (current + 1 < p.stages.length) showStageRef.current(current + 1);
      else setPlaying(false);
    };
    if (!playingRef.current) anim.pause();
    return () => {
      anim.onfinish = null;
      anim.cancel();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [current, forPatient, isAr]);
  useEffect(() => {
    const anim = animRef.current;
    if (!anim) return;
    if (playing) anim.play();
    else anim.pause();
  }, [playing]);

  // Asked for by the studio assistant: show the procedure's anatomy once it is resolved.
  const shownFor = useRef<number | undefined>(undefined);
  useEffect(() => {
    if (autoShow === undefined || shownFor.current === autoShow || !firstTarget) return;
    shownFor.current = autoShow;
    show(firstTarget, true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [autoShow, firstTarget]);

  const chip = (name: string) => {
    const a = byName.get(name);
    if (!a) return null;
    const found = a.ids.length > 0;
    return found ? (
      <button
        key={name}
        type="button"
        onClick={() => show(a)}
        data-testid="procedure-anatomy"
        className="rounded-full border border-studio-accent/40 bg-studio-accent/10 px-2 py-0.5 text-[11px] text-studio-accent hover:bg-studio-accent/20"
      >
        {name}
      </button>
    ) : (
      <span
        key={name}
        title={isAr ? 'غير موجود في النماذج الحالية' : 'Not in the current models'}
        data-testid="procedure-anatomy-missing"
        className="inline-flex items-center gap-1 rounded-full border border-dashed border-studio-line px-2 py-0.5 text-[11px] text-studio-mute"
      >
        <CircleSlash className="h-3 w-3" aria-hidden />
        {name}
      </span>
    );
  };

  const c = resolved?.counts;
  const list = (items: Bilingual[]) => (
    <ul className="list-disc space-y-0.5 ps-4 text-studio-ink/90">
      {items.map((x) => (
        <li key={x.en}>{t(x)}</li>
      ))}
    </ul>
  );

  return (
    <div className="flex flex-1 flex-col gap-3 overflow-y-auto text-xs" data-testid="studio-procedure-detail">
      <button type="button" onClick={onBack} className="inline-flex items-center gap-1 self-start text-[11px] text-studio-mute hover:text-studio-ink">
        {isAr ? <ArrowRight className="h-3.5 w-3.5" /> : <ArrowLeft className="h-3.5 w-3.5" />}
        {isAr ? 'كل الإجراءات' : 'All procedures'}
      </button>

      <header>
        <h2 className="text-sm font-bold text-studio-ink">{t(p.name)}</h2>
        {p.altNames.length > 0 && <p className="mt-0.5 text-[11px] text-studio-mute">{p.altNames.join(', ')}</p>}
      </header>

      <div className="rounded-md border border-amber-500/30 bg-amber-950/25 p-2.5 text-[11px] text-amber-200" data-testid="procedure-draft">
        <div className="flex items-center gap-1.5 font-bold">
          <ShieldAlert className="h-3.5 w-3.5 shrink-0" />
          {isAr ? 'مسودة: لم يراجعها طبيب بعد' : 'Draft: not yet reviewed by a clinician'}
        </div>
        <p className="mt-1 leading-relaxed">
          {isAr
            ? 'للتعليم والشرح العام. ليست تعليمات جراحية ولا خطة لمريض بعينه. التشريح نموذج عام وليس تشريح المريض.'
            : 'For teaching and general explanation. Not surgical instructions or a plan for a particular patient. The anatomy is a generic model, not the patient’s own.'}
        </p>
      </div>

      <dl className="grid grid-cols-3 gap-1 text-center" data-testid="procedure-availability">
        {[
          { label: isAr ? 'التشريح في النموذج' : 'Anatomy in model', value: c ? `${c.anatomyFound}/${c.anatomyTotal}` : '…' },
          { label: isAr ? 'نماذج الأدوات' : 'Instrument models', value: c ? `${c.instrumentModels}/${c.instrumentsTotal}` : '…' },
          { label: isAr ? 'الرسوم المتحركة' : 'Animations', value: c ? `${c.animations}/${c.stages}` : '…' },
        ].map((x) => (
          <div key={x.label} className="rounded-md bg-studio-bg2 px-1 py-1.5">
            <dd className="text-sm font-bold tabular-nums text-studio-ink">{x.value}</dd>
            <dt className="text-[10px] leading-tight text-studio-mute">{x.label}</dt>
          </div>
        ))}
      </dl>

      {firstTarget && (
        <button
          type="button"
          data-testid="procedure-show-3d"
          aria-pressed={highlighted}
          onClick={() => {
            setPlaying(false);
            if (highlighted) onHighlight(null);
            else show(firstTarget, true);
          }}
          className={`inline-flex items-center justify-center gap-1.5 rounded-md px-3 py-2 font-semibold transition ${highlighted ? 'border border-studio-line text-studio-ink hover:border-studio-accent/60' : 'bg-studio-accent text-studio-bg hover:bg-studio-accent/90'}`}
        >
          {highlighted ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
          {highlighted ? (isAr ? 'إظهار كل البُنى' : 'Show all structures') : isAr ? 'عرض تشريح الإجراء' : 'Show the procedure’s anatomy'}
        </button>
      )}

      <section>
        <div className="mb-1 flex items-center justify-between gap-2">
          <h3 className="font-semibold text-studio-ink">{isAr ? 'نظرة عامة' : 'Overview'}</h3>
          <div className="flex rounded-md bg-studio-bg2 p-0.5 text-[10px]" role="group" aria-label={isAr ? 'مستوى الشرح' : 'Explanation level'}>
            {[false, true].map((v) => (
              <button
                key={String(v)}
                type="button"
                aria-pressed={forPatient === v}
                onClick={() => setForPatient(v)}
                className={`rounded px-1.5 py-0.5 ${forPatient === v ? 'bg-studio-raised text-studio-ink' : 'text-studio-mute'}`}
              >
                {v ? (isAr ? 'للمريض' : 'Patient') : isAr ? 'للطبيب' : 'Clinician'}
              </button>
            ))}
          </div>
        </div>
        <p className="leading-relaxed text-studio-ink/90">{t(forPatient ? p.patientSummary : p.overview)}</p>
      </section>

      <section>
        <h3 className="mb-1 font-semibold text-studio-ink">{isAr ? 'دواعي الإجراء' : 'Indications'}</h3>
        {list(p.indications)}
        <h3 className="mb-1 mt-2 font-semibold text-studio-ink">{isAr ? 'موانع الإجراء' : 'Contraindications'}</h3>
        {list(p.contraindications)}
      </section>

      <section>
        <h3 className="mb-1 font-semibold text-studio-ink">{isAr ? 'التشريح' : 'Anatomy'}</h3>
        {!resolved && <p className="text-[11px] text-studio-mute">{isAr ? 'جارٍ التحقق من النماذج…' : 'Checking the models…'}</p>}
        {resolved &&
          ROLES.map((role) => {
            const names = p.anatomy.filter((a) => a.role === role).map((a) => a.name);
            if (!names.length) return null;
            return (
              <div key={role} className="mb-1.5">
                <p className="mb-1 text-[10px] text-studio-mute">{t(ROLE_LABEL[role])}</p>
                <div className="flex flex-wrap gap-1">{names.map(chip)}</div>
              </div>
            );
          })}
        {resolved && c && c.anatomyFound < c.anatomyTotal && (
          <p className="mt-1 text-[10px] leading-relaxed text-studio-mute">
            {isAr
              ? 'البُنى المشطوبة غير موجودة في النماذج التشريحية المفتوحة الحالية، فلا تُعرض.'
              : 'Crossed-out structures are not in the current open anatomy models, so they are not shown.'}
          </p>
        )}
      </section>

      <section data-testid="stage-player">
        <div className="mb-1 flex items-center justify-between gap-2">
          <h3 className="font-semibold text-studio-ink">{isAr ? 'المراحل' : 'Stages'}</h3>
          {resolved && (
            <div className="flex items-center gap-0.5" role="group" aria-label={isAr ? 'تشغيل المراحل' : 'Stage playback'}>
              <button
                type="button"
                data-testid="stage-prev"
                disabled={!current}
                onClick={() => current && showStage(current - 1)}
                aria-label={isAr ? 'المرحلة السابقة' : 'Previous stage'}
                className="rounded-md p-1.5 text-studio-ink hover:bg-studio-line disabled:opacity-35"
              >
                {isAr ? <SkipForward className="h-3.5 w-3.5" /> : <SkipBack className="h-3.5 w-3.5" />}
              </button>
              <button
                type="button"
                data-testid="stage-play"
                aria-pressed={playing}
                onClick={togglePlay}
                className="inline-flex items-center gap-1 rounded-md bg-studio-accent px-2 py-1 font-semibold text-studio-bg hover:bg-studio-accent/90"
              >
                {playing ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
                {playing ? (isAr ? 'إيقاف مؤقت' : 'Pause') : isAr ? 'تشغيل' : 'Play'}
              </button>
              <button
                type="button"
                data-testid="stage-next"
                disabled={current !== null && current >= p.stages.length - 1}
                onClick={() => showStage(current === null ? 0 : current + 1)}
                aria-label={isAr ? 'المرحلة التالية' : 'Next stage'}
                className="rounded-md p-1.5 text-studio-ink hover:bg-studio-line disabled:opacity-35"
              >
                {isAr ? <SkipBack className="h-3.5 w-3.5" /> : <SkipForward className="h-3.5 w-3.5" />}
              </button>
            </div>
          )}
        </div>
        {current !== null && (
          <div className="mb-1.5">
            <p className="mb-1 text-[10px] text-studio-mute" aria-live="polite" data-testid="stage-position">
              {isAr ? `المرحلة ${current + 1} من ${p.stages.length}` : `Stage ${current + 1} of ${p.stages.length}`}
            </p>
            <div className="h-1 overflow-hidden rounded-full bg-studio-bg2">
              <div ref={barRef} className="h-full origin-left bg-studio-accent rtl:origin-right" style={{ transform: 'scaleX(0)' }} />
            </div>
          </div>
        )}
        <ol className="space-y-1" ref={stageListRef}>
          {p.stages.map((s, i) => {
            const open = openStage === s.id;
            const frame = resolved ? stageFrame(s, resolved) : null;
            return (
              <li key={s.id} data-stage={s.id} aria-current={current === i ? 'step' : undefined} className={`rounded-md border bg-studio-bg2 ${current === i ? 'border-studio-accent/70' : 'border-studio-line'}`}>
                <button
                  type="button"
                  aria-expanded={open}
                  onClick={() => setOpenStage(open ? null : s.id)}
                  className="flex w-full items-center gap-2 px-2.5 py-2 text-start"
                >
                  <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-studio-raised text-[10px] font-bold tabular-nums text-studio-accent">{i + 1}</span>
                  <span className="flex-1 font-semibold text-studio-ink">{t(s.title)}</span>
                  <ChevronDown className={`h-3.5 w-3.5 shrink-0 text-studio-mute transition ${open ? 'rotate-180' : ''}`} />
                </button>
                {open && (
                  <div className="space-y-2 border-t border-studio-line px-2.5 pb-2.5 pt-2">
                    <p className="text-studio-mute">{t(s.objective)}</p>
                    <p className="leading-relaxed text-studio-ink/90">{t(forPatient ? s.patient : s.explanation)}</p>
                    {s.anatomy.length > 0 && <div className="flex flex-wrap gap-1">{s.anatomy.map(chip)}</div>}
                    {s.instruments.length > 0 && (
                      <p className="text-[11px] text-studio-mute">
                        <span className="text-studio-ink/80">{isAr ? 'الأدوات: ' : 'Instruments: '}</span>
                        {resolved?.instruments
                          .filter((x) => s.instruments.includes(x.id))
                          .map((x) => (x.record ? t(x.record.name) : x.id))
                          .join(isAr ? '، ' : ', ')}
                      </p>
                    )}
                    {frame && (
                      <button
                        type="button"
                        data-testid={`stage-show-${s.id}`}
                        onClick={() => {
                          setPlaying(false);
                          showStage(i);
                        }}
                        className="inline-flex items-center gap-1 rounded-md border border-studio-line px-2 py-1 text-[11px] font-semibold text-studio-ink hover:border-studio-accent/60"
                      >
                        <Eye className="h-3.5 w-3.5" />
                        {isAr ? 'اعرض هذه المرحلة' : 'Show this stage'}
                      </button>
                    )}
                    {frame && frame.missing.length > 0 && (
                      <p className="flex items-start gap-1 text-[10px] text-studio-mute" data-testid="stage-missing">
                        <CircleSlash className="mt-px h-3 w-3 shrink-0" aria-hidden />
                        {(isAr ? 'غير موجود في النموذج ثلاثي الأبعاد: ' : 'Not in the 3D model: ') + frame.missing.join(isAr ? '، ' : ', ')}
                      </p>
                    )}
                    <p className="inline-flex items-center gap-1 text-[10px] text-studio-mute">
                      <CircleSlash className="h-3 w-3" aria-hidden />
                      {isAr ? 'لا تُعرض الأدوات ولا حركتها ثلاثية الأبعاد بعد' : 'Instruments and their movement are not shown in 3D yet'}
                    </p>
                  </div>
                )}
              </li>
            );
          })}
        </ol>
      </section>

      <section>
        <h3 className="mb-1 font-semibold text-studio-ink">{isAr ? 'الأدوات والمكوّنات' : 'Instruments and implants'}</h3>
        <ul className="space-y-1">
          {resolved?.instruments.map(({ id, record }) =>
            record ? (
              <li key={id} className="flex items-start gap-2 rounded-md bg-studio-bg2 px-2 py-1.5">
                <Box className="mt-0.5 h-3.5 w-3.5 shrink-0 text-studio-mute" aria-hidden />
                <div className="min-w-0">
                  <p className="font-semibold text-studio-ink">{t(record.name)}</p>
                  <p className="text-[11px] text-studio-mute">{t(record.purpose)}</p>
                  {!record.model && <p className="text-[10px] text-studio-mute/80">{isAr ? 'لا يوجد نموذج ثلاثي الأبعاد بعد' : 'No 3D model yet'}</p>}
                </div>
              </li>
            ) : null
          )}
        </ul>
      </section>

      <section>
        <h3 className="mb-1 font-semibold text-studio-ink">{isAr ? 'المضاعفات المحتملة' : 'Possible complications'}</h3>
        {list(p.complications)}
      </section>

      <section>
        <h3 className="mb-1 font-semibold text-studio-ink">{isAr ? 'التعافي' : 'Recovery'}</h3>
        <p className="leading-relaxed text-studio-ink/90">{t(p.recovery)}</p>
      </section>

      {p.related.length > 0 && (
        <section>
          <h3 className="mb-1 font-semibold text-studio-ink">{isAr ? 'إجراءات ذات صلة' : 'Related procedures'}</h3>
          <div className="flex flex-wrap gap-1">
            {p.related.map((id) => {
              const r = PROCEDURES_BY_ID.get(id);
              return r ? (
                <button key={id} type="button" onClick={() => onOpen(id)} className="rounded-md border border-studio-line px-2 py-1 text-[11px] text-studio-ink hover:border-studio-accent/60">
                  {t(r.name)}
                </button>
              ) : null;
            })}
          </div>
        </section>
      )}

      <section>
        <h3 className="mb-1 inline-flex items-center gap-1 font-semibold text-studio-ink">
          <BookOpen className="h-3.5 w-3.5" aria-hidden />
          {isAr ? 'المراجع' : 'References'}
        </h3>
        <ul className="space-y-1.5" dir="ltr">
          {p.references.map((r) => (
            <li key={r.id} className="text-[11px] leading-snug">
              <a href={r.url} target="_blank" rel="noopener noreferrer" className="text-studio-accent2 hover:underline">
                {r.title}
                <ExternalLink className="ms-1 inline h-3 w-3 align-[-2px]" aria-hidden />
              </a>
              <span className="block text-studio-mute">
                {r.source}, {r.year}
                {r.pmid ? `. PMID ${r.pmid}` : ''}
              </span>
            </li>
          ))}
        </ul>
        <p className="mt-2 text-[10px] text-studio-mute">
          {isAr ? `نسخة المحتوى ${p.version}` : `Content version ${p.version}`}
        </p>
      </section>
    </div>
  );
}
