// Coronary circulation for the studio's heart view: the branching of the coronary
// arteries and cardiac veins present in the Z-Anatomy model, the AHA 17-segment
// territories, and the timing used to animate an illustrative heartbeat.
// Educational only: generic anatomy, not a patient's heart or a physiological model.

export type CoronaryMain = 'LAD' | 'RCA' | 'LCx';

export interface CoronaryVessel {
  /** Structure name exactly as in the Z-Anatomy index. */
  name: string;
  kind: 'artery' | 'vein';
  abbr: string;
  nameAr: string;
  /** Vessel it comes from (artery) or drains into (vein); null at the aorta / right atrium. */
  parent: string | null;
  /** Main territory it defines on the 17-segment map; branches inherit their parent's. */
  main?: CoronaryMain;
  noteEn?: string;
  noteAr?: string;
}

export const AORTA = 'Ascending aorta';

export const CORONARY_VESSELS: CoronaryVessel[] = [
  { name: 'Left coronary artery', kind: 'artery', abbr: 'LMCA', nameAr: 'الشريان التاجي الأيسر الرئيسي', parent: null },
  { name: 'Anterior interventricular artery', kind: 'artery', abbr: 'LAD', nameAr: 'الشريان الأمامي النازل (LAD)', parent: 'Left coronary artery', main: 'LAD' },
  {
    name: 'Septal branches of anterior interventricular artery',
    kind: 'artery',
    abbr: 'S',
    nameAr: 'الفروع الحاجزية للشريان الأمامي النازل',
    parent: 'Anterior interventricular artery',
    noteEn: 'Supply the anterior part of the interventricular septum, within the LAD territory.',
    noteAr: 'تغذي الجزء الأمامي من الحاجز بين البطينين، ضمن منطقة الشريان الأمامي النازل.',
  },
  { name: 'Circumflex artery of heart', kind: 'artery', abbr: 'LCx', nameAr: 'الشريان المنعطف (LCx)', parent: 'Left coronary artery', main: 'LCx' },
  {
    name: 'Right coronary artery',
    kind: 'artery',
    abbr: 'RCA',
    nameAr: 'الشريان التاجي الأيمن (RCA)',
    parent: null,
    main: 'RCA',
    noteEn: 'Also supplies most of the right ventricle, which the 17-segment map does not include.',
    noteAr: 'يغذي أيضاً معظم البطين الأيمن، وهو غير مشمول في خريطة المقاطع السبعة عشر.',
  },
  {
    name: 'Right inferolateral branch of right coronary artery',
    kind: 'artery',
    abbr: 'RIL',
    nameAr: 'الفرع السفلي الجانبي للشريان التاجي الأيمن',
    parent: 'Right coronary artery',
    noteEn: 'Part of the RCA territory; how far it reaches depends on coronary dominance.',
    noteAr: 'جزء من منطقة الشريان التاجي الأيمن؛ يختلف امتداده حسب السيادة التاجية.',
  },
  { name: 'Great cardiac vein', kind: 'vein', abbr: 'GCV', nameAr: 'الوريد القلبي الكبير', parent: 'Coronary sinus' },
  { name: 'Middle cardiac vein', kind: 'vein', abbr: 'MCV', nameAr: 'الوريد القلبي الأوسط', parent: 'Coronary sinus' },
  { name: 'Inferior vein of left ventricle', kind: 'vein', abbr: 'IVLV', nameAr: 'الوريد السفلي للبطين الأيسر', parent: 'Coronary sinus' },
  { name: "Inferior vein of left ventricle (Posterior '')", kind: 'vein', abbr: 'IVLV', nameAr: 'الوريد السفلي للبطين الأيسر (خلفي)', parent: 'Coronary sinus' },
  { name: 'Coronary sinus', kind: 'vein', abbr: 'CS', nameAr: 'الجيب التاجي', parent: null, noteEn: 'Drains into the right atrium.', noteAr: 'يصب في الأذين الأيمن.' },
];

const BY_NAME = new Map(CORONARY_VESSELS.map((v) => [v.name, v]));

/** Heart parts that move with the beat (great vessels stay still). */
export const BEATING_PARTS = /^(Left|Right) ventricle$|^(Left|Right) atrium$|leaflet|papillary muscle|coronary artery|interventricular artery|Circumflex artery of heart|inferolateral branch of right coronary|cardiac vein|vein of left ventricle|^Coronary sinus$/i;
export const ATRIA = /^(Left|Right) atrium$/i;

/** Steps from the aorta (arteries) or to the right atrium (veins): 1 for the first vessel. */
export function vesselDepth(name: string): number {
  let depth = 0;
  for (let v = BY_NAME.get(name); v; v = v.parent ? BY_NAME.get(v.parent) : undefined) depth += 1;
  return depth;
}

/** The vessel and every artery that branches from it. */
export function downstreamOf(name: string): Set<string> {
  const out = new Set<string>();
  if (!BY_NAME.has(name)) return out;
  const walk = (n: string) => {
    out.add(n);
    for (const v of CORONARY_VESSELS) if (v.kind === 'artery' && v.parent === n) walk(v.name);
  };
  walk(name);
  return out;
}

/**
 * AHA 17-segment model of the left ventricle (Cerqueira et al., Circulation 2002;
 * PMID 11815441). Segment numbers and the usual coronary territory of each.
 */
export const LV_SEGMENTS: Array<{ n: number; en: string; ar: string; main: CoronaryMain }> = [
  { n: 1, en: 'Basal anterior', ar: 'قاعدي أمامي', main: 'LAD' },
  { n: 2, en: 'Basal anteroseptal', ar: 'قاعدي أمامي حاجزي', main: 'LAD' },
  { n: 3, en: 'Basal inferoseptal', ar: 'قاعدي سفلي حاجزي', main: 'RCA' },
  { n: 4, en: 'Basal inferior', ar: 'قاعدي سفلي', main: 'RCA' },
  { n: 5, en: 'Basal inferolateral', ar: 'قاعدي سفلي جانبي', main: 'LCx' },
  { n: 6, en: 'Basal anterolateral', ar: 'قاعدي أمامي جانبي', main: 'LCx' },
  { n: 7, en: 'Mid anterior', ar: 'متوسط أمامي', main: 'LAD' },
  { n: 8, en: 'Mid anteroseptal', ar: 'متوسط أمامي حاجزي', main: 'LAD' },
  { n: 9, en: 'Mid inferoseptal', ar: 'متوسط سفلي حاجزي', main: 'RCA' },
  { n: 10, en: 'Mid inferior', ar: 'متوسط سفلي', main: 'RCA' },
  { n: 11, en: 'Mid inferolateral', ar: 'متوسط سفلي جانبي', main: 'LCx' },
  { n: 12, en: 'Mid anterolateral', ar: 'متوسط أمامي جانبي', main: 'LCx' },
  { n: 13, en: 'Apical anterior', ar: 'قمّي أمامي', main: 'LAD' },
  { n: 14, en: 'Apical septal', ar: 'قمّي حاجزي', main: 'LAD' },
  { n: 15, en: 'Apical inferior', ar: 'قمّي سفلي', main: 'RCA' },
  { n: 16, en: 'Apical lateral', ar: 'قمّي جانبي', main: 'LCx' },
  { n: 17, en: 'Apex', ar: 'القمة', main: 'LAD' },
];

/**
 * Segments that lose supply when this artery is blocked: the main territories it or its
 * branches define. Small branches without their own territory return [] (see their note).
 */
export function territoryOf(name: string): number[] {
  const mains = new Set<CoronaryMain>();
  for (const n of downstreamOf(name)) {
    const m = BY_NAME.get(n)?.main;
    if (m) mains.add(m);
  }
  const own = BY_NAME.get(name);
  // A branch below a main artery (septal, inferolateral) does not take its parent's whole territory.
  if (own && !own.main && own.parent && BY_NAME.get(own.parent)?.main) return [];
  return LV_SEGMENTS.filter((s) => mains.has(s.main)).map((s) => s.n);
}

/** Bull's-eye layout: rings from outside in (basal, mid, apical, apex), angles in degrees, anticlockwise from 3 o'clock. */
export function bullseyeLayout(): Array<{ n: number; ring: 0 | 1 | 2 | 3; from: number; to: number }> {
  const out: Array<{ n: number; ring: 0 | 1 | 2 | 3; from: number; to: number }> = [];
  // Segment 1 / 7 sit at the top (anterior); numbering runs anticlockwise through the septum.
  for (let i = 0; i < 6; i++) {
    const from = 60 + i * 60;
    out.push({ n: 1 + i, ring: 0, from, to: from + 60 });
    out.push({ n: 7 + i, ring: 1, from, to: from + 60 });
  }
  for (let i = 0; i < 4; i++) {
    const from = 45 + i * 90;
    out.push({ n: 13 + i, ring: 2, from, to: from + 90 });
  }
  out.push({ n: 17, ring: 3, from: 0, to: 360 });
  return out;
}

/** Share of each beat spent in ventricular systole in this animation (illustrative timing). */
export const SYSTOLE_SHARE = 1 / 3;

export interface BeatState {
  /** 0..1 through the beat, starting at the onset of ventricular systole. */
  phase: number;
  systole: boolean;
  /** 0..1 ventricular squeeze. */
  ventricles: number;
  /** 0..1 atrial squeeze (end of diastole). */
  atria: number;
}

export function beatAt(ms: number, bpm: number): BeatState {
  const cycle = 60000 / Math.min(220, Math.max(20, bpm));
  const phase = (((ms % cycle) + cycle) % cycle) / cycle;
  const systole = phase < SYSTOLE_SHARE;
  const ventricles = systole ? Math.sin((Math.PI * phase) / SYSTOLE_SHARE) : 0;
  const atrialStart = 0.85;
  const atria = phase >= atrialStart ? Math.sin((Math.PI * (phase - atrialStart)) / (1 - atrialStart)) : 0;
  return { phase, systole, ventricles, atria };
}

/**
 * Glow of a vessel at this point of the beat: a wave moving away from the aorta in
 * diastole for the arteries (most left coronary flow is diastolic) and towards the
 * coronary sinus in systole for the veins. Depth 0 is the aorta, which glows in systole.
 */
export function flowGlow(kind: 'artery' | 'vein' | 'aorta', depth: number, b: BeatState): number {
  const pulse = (start: number, length: number, delay: number) => {
    if (b.phase < start || b.phase >= start + length) return 0;
    const w = (b.phase - start) / length;
    const x = (w - (0.15 + delay)) / 0.18;
    return Math.exp(-x * x);
  };
  if (kind === 'aorta') return pulse(0, SYSTOLE_SHARE, 0.25);
  if (kind === 'artery') return pulse(SYSTOLE_SHARE, 1 - SYSTOLE_SHARE, Math.min(0.6, (depth - 1) * 0.18));
  // Veins: farthest tributaries first, the coronary sinus last.
  return pulse(0, SYSTOLE_SHARE + 0.1, Math.max(0, 0.36 - (depth - 1) * 0.18));
}

export function coronaryVessel(name: string): CoronaryVessel | undefined {
  return BY_NAME.get(name);
}
