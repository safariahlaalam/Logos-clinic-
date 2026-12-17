// Mechanical behaviour of each tissue in the soft-tissue simulator. The solver (xpbd.ts)
// works with relative stiffness, not physical units: its compliances only rank tissues and
// set how far each one stretches, recoils and tears. Where the literature gives a measured
// property it is recorded with its source; everything else is an estimate with its basis.
// None of this is validated against experiments, and the simulator never claims it is.

import type { Sourced } from '@/lib/studio/pathology/registry';

export type TissueKind = 'skin' | 'fat' | 'fascia' | 'muscle' | 'tendon' | 'artery' | 'vein' | 'nerve' | 'organ';

export interface Literature {
  citation: string;
  finding: string;
}

export interface TissueMaterial {
  kind: TissueKind;
  nameEn: string;
  nameAr: string;
  /** Solver compliance of a stretched edge (smaller = stiffer), along the stiff direction. */
  stretchAlong: number;
  /** The same across it (isotropic tissue: equal). */
  stretchAcross: number;
  /** Compliance of bending across an edge. */
  bend: number;
  /** Fraction of velocity lost per second (viscous damping). */
  damping: number;
  /** Resting tension: the share an edge would shorten by if freed, along and across the tension axis. Opens a wound. */
  retractAlong: number;
  retractAcross: number;
  /** Seconds for stretch held beyond `yieldStrain` to set in (creep / plastic set); 0 = none. */
  creepSec: number;
  yieldStrain: number;
  /** Strain at which an edge tears. */
  tearStrain: number;
  /** Strain at which its attachment to the layer beneath gives way (a tissue plane opens). */
  planeStrain: number;
  /** Illustrative thickness of the cut face drawn along a wound edge, cm. */
  thicknessCm: number;
  /** Colour of the cut face. */
  cutColor: string;
  /** Where the direction of greatest tension comes from. */
  axis: 'langer' | 'fibres' | 'none';
  provenance: {
    behaviour: Sourced<string>;
    literature: Literature[];
  };
}

const est = (basis: string): Sourced<string> => ({ status: 'estimated', value: 'relative solver parameters', basis });

const AGACHE: Literature = {
  citation: 'Agache PG, Monneur C, Leveque JL, De Rigal J. Mechanical properties and Young’s modulus of human skin in vivo. Arch Dermatol Res. 1980;269(3):221-232.',
  finding: 'In vivo torsion measurements: skin stiffness varies widely between people and rises with age.',
};
const LANGER: Literature = {
  citation: 'Langer K. On the anatomy and physiology of the skin (1861), English translation: Br J Plast Surg. 1978;31(1):3-8.',
  finding: 'Skin is under resting tension along lines that differ by region; round punctures gape into slits along them.',
};

export const TISSUE_MATERIALS: Record<TissueKind, TissueMaterial> = {
  skin: {
    kind: 'skin', nameEn: 'Skin', nameAr: 'الجلد',
    stretchAlong: 2e-6, stretchAcross: 5e-6, bend: 4e-3, damping: 6,
    retractAlong: 0.12, retractAcross: 0.04, creepSec: 40, yieldStrain: 0.25, tearStrain: 0.9, planeStrain: 0.35,
    thicknessCm: 0.25, cutColor: '#d9a08f', axis: 'langer',
    provenance: { behaviour: est('Skin recoils most across Langer’s lines, so wounds gape; stiffer than fat, weaker than fascia in tension.'), literature: [AGACHE, LANGER] },
  },
  fat: {
    kind: 'fat', nameEn: 'Subcutaneous tissue', nameAr: 'النسيج تحت الجلد',
    stretchAlong: 6e-5, stretchAcross: 6e-5, bend: 6e-2, damping: 10,
    retractAlong: 0.02, retractAcross: 0.02, creepSec: 8, yieldStrain: 0.15, tearStrain: 0.6, planeStrain: 0.2,
    thicknessCm: 0.8, cutColor: '#e8c65a', axis: 'none',
    provenance: { behaviour: est('Fat is the softest wall layer and separates easily along its planes.'), literature: [] },
  },
  fascia: {
    kind: 'fascia', nameEn: 'Fascia', nameAr: 'اللفافة',
    stretchAlong: 3e-7, stretchAcross: 2e-6, bend: 1e-3, damping: 5,
    retractAlong: 0.05, retractAcross: 0.02, creepSec: 90, yieldStrain: 0.08, tearStrain: 0.3, planeStrain: 0.3,
    thicknessCm: 0.1, cutColor: '#f1f1ea', axis: 'fibres',
    provenance: { behaviour: est('Fascia resists tension strongly along its fibres and stretches little before it tears.'), literature: [] },
  },
  muscle: {
    kind: 'muscle', nameEn: 'Skeletal muscle', nameAr: 'العضلة الهيكلية',
    stretchAlong: 4e-6, stretchAcross: 3e-5, bend: 1e-2, damping: 8,
    retractAlong: 0.1, retractAcross: 0.02, creepSec: 25, yieldStrain: 0.3, tearStrain: 0.7, planeStrain: 0.4,
    thicknessCm: 0.6, cutColor: '#9b2f2f', axis: 'fibres',
    provenance: { behaviour: est('Divided muscle retracts along its fibres; across them it splits more easily than it tears.'), literature: [] },
  },
  tendon: {
    kind: 'tendon', nameEn: 'Tendon or ligament', nameAr: 'وتر أو رباط',
    stretchAlong: 1e-7, stretchAcross: 2e-6, bend: 1e-3, damping: 5,
    retractAlong: 0.04, retractAcross: 0.01, creepSec: 120, yieldStrain: 0.06, tearStrain: 0.15, planeStrain: 0.4,
    thicknessCm: 0.3, cutColor: '#f4efe2', axis: 'fibres',
    provenance: { behaviour: est('Very stiff along the fibres; little stretch before failure.'), literature: [] },
  },
  artery: {
    kind: 'artery', nameEn: 'Artery', nameAr: 'شريان',
    stretchAlong: 2e-6, stretchAcross: 2e-6, bend: 2e-3, damping: 6,
    retractAlong: 0.15, retractAcross: 0.03, creepSec: 0, yieldStrain: 0.3, tearStrain: 0.6, planeStrain: 0.5,
    thicknessCm: 0.1, cutColor: '#c9605a', axis: 'fibres',
    provenance: { behaviour: est('Elastic wall; a divided artery retracts its ends.'), literature: [] },
  },
  vein: {
    kind: 'vein', nameEn: 'Vein', nameAr: 'وريد',
    stretchAlong: 1e-5, stretchAcross: 1e-5, bend: 4e-2, damping: 9,
    retractAlong: 0.05, retractAcross: 0.02, creepSec: 0, yieldStrain: 0.3, tearStrain: 0.5, planeStrain: 0.5,
    thicknessCm: 0.05, cutColor: '#6b3550', axis: 'fibres',
    provenance: { behaviour: est('More compliant wall than an artery; collapses under pressure.'), literature: [] },
  },
  nerve: {
    kind: 'nerve', nameEn: 'Nerve', nameAr: 'عصب',
    stretchAlong: 3e-6, stretchAcross: 1e-5, bend: 1e-2, damping: 8,
    retractAlong: 0.05, retractAcross: 0.01, creepSec: 0, yieldStrain: 0.08, tearStrain: 0.2, planeStrain: 0.5,
    thicknessCm: 0.2, cutColor: '#f3e7b6', axis: 'fibres',
    provenance: { behaviour: est('Tolerates little stretch; protected by its connective tissue coverings.'), literature: [] },
  },
  organ: {
    kind: 'organ', nameEn: 'Solid organ', nameAr: 'عضو مصمت',
    stretchAlong: 4e-5, stretchAcross: 4e-5, bend: 3e-2, damping: 10,
    retractAlong: 0.01, retractAcross: 0.01, creepSec: 10, yieldStrain: 0.15, tearStrain: 0.35, planeStrain: 0.5,
    thicknessCm: 0.5, cutColor: '#7a2a22', axis: 'none',
    provenance: { behaviour: est('Soft parenchyma that deforms easily and tears at low strain under traction.'), literature: [] },
  },
};

const ORGAN_RE = /liver|spleen|kidney|pancrea|lung|stomach|intestin|colon|bowel|caecum|cecum|appendix|gallbladder|bladder|uterus|ovar|prostat|thyroid|brain/i;

/** The tissue a structure of the atlas is simulated as, from its layer and name. */
export function tissueFor(layer: string, nameEn: string, vessel?: 'artery' | 'vein' | null, nerve?: boolean): TissueKind {
  if (vessel) return vessel;
  if (nerve) return 'nerve';
  if (layer === 'skin') return 'skin';
  if (layer === 'superficial_fascia') return /fascia/i.test(nameEn) && !/superficial/i.test(nameEn) ? 'fascia' : 'fat';
  if (layer === 'deep_fascia') return 'fascia';
  if (/tendon|ligament|aponeuros|retinacul|linea alba/i.test(nameEn)) return 'tendon';
  if (layer === 'muscles') return 'muscle';
  if (ORGAN_RE.test(nameEn)) return 'organ';
  return 'organ';
}

/**
 * Organs simulated as whole soft bodies (organBody.ts): how firmly each keeps its shape, how far
 * it may be pulled from where its attachments hold it, and how its attachments are found in the
 * atlas (which has no ligament meshes: an organ is taken as held where it touches the structures
 * named here). Relative solver values, all estimated; none validated.
 */
/**
 * What a torn organ does: bleeds (an ooze, stopped by diathermy or a suture), bleeds with the beat as a
 * heart chamber does when cut (held only by a suture or clip), or leaks bile, bowel content, pancreatic juice, air or urine.
 */
export type OrganTearResult = 'bleeding' | 'cardiac' | 'bile' | 'gastric' | 'enteric' | 'pancreatic' | 'air' | 'urine';

export type OrganBodyKey =
  | 'liver' | 'gallbladder' | 'jejunum' | 'greaterOmentum' | 'stomach' | 'transverseColon' | 'sigmoidColon'
  | 'spleen' | 'rightKidney' | 'leftKidney' | 'pancreas' | 'rightLung' | 'leftLung' | 'heart'
  | 'duodenum' | 'ascendingColon' | 'descendingColon' | 'appendix' | 'urinaryBladder' | 'rightAdrenal' | 'leftAdrenal' | 'thyroid';

export interface OrganBodyMaterial {
  nameEn: string;
  nameAr: string;
  /** What holds it, as shown to the user. */
  heldBy: { ar: string; en: string };
  /**
   * A hollow organ lying in loops: its shape, its grips and its drawn surface follow its own wall,
   * so a loop moves apart from the loop lying against it (otherwise points are grouped by distance).
   */
  surface?: boolean;
  /** Share of the way each cluster of points is drawn back to its own shape per iteration (0–1). */
  shape: number;
  /** Fraction of velocity lost per second. */
  damping: number;
  /**
   * Share of the way each point not held is drawn back to where it lay, per iteration: stands in for
   * the weight of the organ on its bed and on the loops beneath (the solver has no gravity or contact),
   * so pulling one part does not carry the far parts along. 0 = none.
   */
  settle?: number;
  /** Whether it settles while held too (false: only once let go, for a light sheet lifted as a whole). */
  settleWhileHeld?: boolean;
  /** Atlas structures the organ is held to where it touches them, and how close counts as touching (cm).
   * An organ found held by nothing (no anchor and no join) is left rigid rather than left free to drift.
   */
  anchors: Array<{ name: RegExp; reachCm: number }>;
  /** Held all along by a mesentery: every part may move this far from where it lay before it holds (cm). */
  mesenteryCm?: number;
  /**
   * Other simulated organs it is joined to where they touch (it moves with them). Where one of them is
   * not simulated with it, it is held where it touches that organ in the atlas instead.
   */
  joinedTo?: Array<{ organ: OrganBodyKey; reachCm: number }>;
  /** How far an attachment may be drawn beyond where it holds before a grip stops pulling (cm). */
  slackCm: number;
  /**
   * Harm from handling. Strain is how far a part's points are stretched away from its centre beyond
   * where they lay (bending and folding do not count), as a share of its size (about 2.6 cm across). Held beyond damageStrain for sec seconds the part is bruised, beyond
   * tearStrain it tears; pulled on at the limit of its attachments for overloadSec, an attachment tears.
   * What follows a tear of the wall and of an attachment. Values of this solver, not measured tissue
   * strengths: set from the stretch measured on the atlas organs so that the handling the simulator
   * expects (retracting the liver 3–4 cm, grasping the gallbladder 2–3 cm, lifting a loop 4 cm, turning
   * up the omentum) does no harm, while pulling an organ to the limit of its attachments does.
   */
  injury: {
    deformStrain: number;
    damageStrain: number;
    tearStrain: number;
    sec: number;
    overloadSec: number;
    wall: OrganTearResult;
    attachment: OrganTearResult;
  };
  provenance: { behaviour: Sourced<string>; attachments: Sourced<string> };
}

export const ORGAN_BODIES: Record<OrganBodyKey, OrganBodyMaterial> = {
  liver: {
    nameEn: 'Liver', nameAr: 'الكبد',
    heldBy: { ar: 'مثبّت حيث يلامس الحجاب الحاجز والوريد الأجوف السفلي', en: 'held where it touches the diaphragm and inferior vena cava' },
    shape: 0.35, damping: 8,
    anchors: [{ name: /^Diaphragm$/, reachCm: 0.6 }, { name: /^Inferior vena cava/, reachCm: 0.6 }],
    slackCm: 3.5,
    injury: { deformStrain: 0.4, damageStrain: 0.55, tearStrain: 0.9, sec: 0.3, overloadSec: 1.5, wall: 'bleeding', attachment: 'bleeding' },
    provenance: {
      behaviour: est('Firm parenchyma in a capsule: keeps its shape as a whole, while its thin inferior edge can be lifted and folded back by a retractor, as when the gallbladder is exposed.'),
      attachments: est('Held where it lies against the diaphragm and the inferior vena cava (the bare area, its ligaments and the hepatic veins), taken from contact in the atlas; the ligaments themselves are not modelled.'),
    },
  },
  gallbladder: {
    nameEn: 'Gallbladder', nameAr: 'المرارة',
    heldBy: { ar: 'متصلة بالكبد حيث تستقر في سريرها', en: 'joined to the liver where it lies in its fossa' },
    shape: 0.15, damping: 6,
    anchors: [],
    joinedTo: [{ organ: 'liver', reachCm: 0.6 }],
    slackCm: 2.5,
    injury: { deformStrain: 0.4, damageStrain: 0.6, tearStrain: 1, sec: 0.3, overloadSec: 1.5, wall: 'bile', attachment: 'bleeding' },
    provenance: {
      behaviour: est('Thin-walled distensible sac: deforms readily under a grasper and is drawn out of its fossa by traction on the fundus.'),
      attachments: est('Held to the liver where it lies in its fossa, taken from contact in the atlas.'),
    },
  },
  // The atlas's single "Jejunum" structure: its loops are handled as one hollow organ.
  jejunum: {
    nameEn: 'Jejunum', nameAr: 'الصائم',
    heldBy: { ar: 'مربوط بمساريقاه على طوله (حتى 8 سم تقديراً) ومثبّت عند الاثني عشر', en: 'tethered by its mesentery all along (up to an estimated 8 cm) and fixed at the duodenum' },
    surface: true,
    shape: 0.12, damping: 7, settle: 0.03,
    anchors: [{ name: /^Duodenum$/, reachCm: 0.6 }],
    mesenteryCm: 8,
    slackCm: 3,
    injury: { deformStrain: 0.85, damageStrain: 1, tearStrain: 1.3, sec: 0.3, overloadSec: 1.5, wall: 'enteric', attachment: 'bleeding' },
    provenance: {
      behaviour: est('Soft, thin-walled loops that are lifted and drawn aside by hand or with forceps; each loop moves on its own, and the rest stay lying where they were.'),
      attachments: est('Fixed where it meets the duodenum (the duodenojejunal flexure), and held all along by its mesentery, which the atlas does not have: each part of the wall may be drawn up to 8 cm from where it lay before the mesentery tightens, an estimate.'),
    },
  },
  // The apron over the bowel: lifted up first to reach the loops beneath.
  greaterOmentum: {
    nameEn: 'Greater omentum', nameAr: 'الثرب الكبير',
    heldBy: { ar: 'متصل بالمعدة والقولون المستعرض حيث يلامسهما، ويتحرك معهما', en: 'joined to the stomach and transverse colon where it touches them, and moves with them' },
    // Settles only once let go: light and free below, its edge turned up lifts the apron instead of stretching it.
    shape: 0.1, damping: 7, settle: 0.03, settleWhileHeld: false,
    anchors: [],
    joinedTo: [{ organ: 'stomach', reachCm: 0.6 }, { organ: 'transverseColon', reachCm: 0.6 }],
    slackCm: 3,
    injury: { deformStrain: 0.45, damageStrain: 0.55, tearStrain: 0.75, sec: 0.3, overloadSec: 1.5, wall: 'bleeding', attachment: 'bleeding' },
    provenance: {
      behaviour: est('A thin, pliable apron of fat hanging over the bowel: lifted and turned up by hand or with forceps to reach the loops beneath.'),
      attachments: est('Joined to the greater curvature of the stomach and to the transverse colon where it touches them in the atlas (its attachments), so it moves with them; its two layers are treated as one sheet.'),
    },
  },
  stomach: {
    nameEn: 'Stomach', nameAr: 'المعدة',
    heldBy: { ar: 'مثبّتة عند المريء والاثني عشر', en: 'fixed at the oesophagus and the duodenum' },
    shape: 0.2, damping: 7, settle: 0.02,
    anchors: [{ name: /^Oesophagus$/, reachCm: 0.6 }, { name: /^Duodenum$/, reachCm: 0.6 }],
    slackCm: 3,
    injury: { deformStrain: 0.75, damageStrain: 0.9, tearStrain: 1.2, sec: 0.3, overloadSec: 1.5, wall: 'gastric', attachment: 'bleeding' },
    provenance: {
      behaviour: est('A muscular bag that keeps its form but gives under the hand: its body and greater curvature are drawn down or aside to expose what lies behind; the rest settles where it lay.'),
      attachments: est('Fixed where it meets the oesophagus (cardia) and the duodenum (pylorus) in the atlas; its ligaments to the liver, spleen and colon are not modelled apart from the greater omentum.'),
    },
  },
  transverseColon: {
    nameEn: 'Transverse colon', nameAr: 'القولون المستعرض',
    heldBy: { ar: 'مربوط بمساريقاه (حتى 6 سم تقديراً) ومثبّت عند الثنيتين بالقولون الصاعد والنازل', en: 'tethered by its mesocolon (up to an estimated 6 cm) and fixed at the flexures to the ascending and descending colon' },
    shape: 0.15, damping: 7, settle: 0.03,
    anchors: [{ name: /^Ascending colon$/, reachCm: 0.6 }, { name: /^Descending colon$/, reachCm: 0.6 }],
    mesenteryCm: 6,
    slackCm: 3,
    injury: { deformStrain: 0.75, damageStrain: 0.9, tearStrain: 1.2, sec: 0.3, overloadSec: 1.5, wall: 'enteric', attachment: 'bleeding' },
    provenance: {
      behaviour: est('A wide, soft-walled tube hanging on its mesocolon: lifted up out of the wound with the omentum to reach the small bowel beneath.'),
      attachments: est('Fixed where it meets the ascending and descending colon (the hepatic and splenic flexures, which are bound to the posterior wall), and held all along by the transverse mesocolon: each part may be drawn up to 6 cm from where it lay before it holds, an estimate (the mesocolon in the atlas is not used as a soft body).'),
    },
  },
  sigmoidColon: {
    nameEn: 'Sigmoid colon', nameAr: 'القولون السيني',
    heldBy: { ar: 'مربوط بمساريقاه (حتى 6 سم تقديراً) ومثبّت عند القولون النازل', en: 'tethered by its mesocolon (up to an estimated 6 cm) and fixed at the descending colon' },
    shape: 0.15, damping: 7, settle: 0.03,
    anchors: [{ name: /^Descending colon$/, reachCm: 0.6 }],
    mesenteryCm: 6,
    slackCm: 3,
    injury: { deformStrain: 0.75, damageStrain: 0.9, tearStrain: 1.2, sec: 0.3, overloadSec: 1.5, wall: 'enteric', attachment: 'bleeding' },
    provenance: {
      behaviour: est('A mobile loop of colon on its mesocolon: lifted and drawn out of the pelvis to the midline.'),
      attachments: est('Fixed where it meets the descending colon in the atlas and held all along by the sigmoid mesocolon, which the atlas does not have: each part may be drawn up to 6 cm before it holds, an estimate. The rectum, where it ends, is not in the atlas.'),
    },
  },
  // Its attachments give way after a shorter pull than the other organs' (overloadSec).
  spleen: {
    nameEn: 'Spleen', nameAr: 'الطحال',
    heldBy: { ar: 'مثبّت عند سرّته (الشريان والوريد الطحاليان) وحيث يلامس الحجاب الحاجز', en: 'held at its hilum (splenic artery and vein) and where it touches the diaphragm' },
    shape: 0.35, damping: 8,
    anchors: [{ name: /^Splenic (artery|vein)$/, reachCm: 0.6 }, { name: /^Diaphragm$/, reachCm: 0.6 }],
    slackCm: 2,
    injury: { deformStrain: 0.5, damageStrain: 0.6, tearStrain: 0.85, sec: 0.3, overloadSec: 1, wall: 'bleeding', attachment: 'bleeding' },
    provenance: {
      behaviour: est('Soft, very vascular pulp in a thin capsule: it is rotated forward and medially to reach its hilum, and its capsule tears under traction, bleeding.'),
      attachments: est('Held where it meets its splenic artery and vein (the hilum) and where it lies against the diaphragm, taken from contact in the atlas; its ligaments to the stomach, kidney, colon and diaphragm are not modelled.'),
    },
  },
  // Fixed behind the peritoneum: it moves little, and a tear of its substance leaks pancreatic juice.
  pancreas: {
    nameEn: 'Pancreas', nameAr: 'البنكرياس',
    heldBy: { ar: 'مثبّت خلف الصفاق في انحناءة الاثني عشر وعلى الأوعية المساريقية العلوية والطحالية', en: 'fixed behind the peritoneum in the curve of the duodenum and on the superior mesenteric and splenic vessels' },
    shape: 0.4, damping: 8,
    anchors: [
      { name: /^Duodenum$/, reachCm: 0.6 },
      { name: /^Superior mesenteric (artery|vein)$/, reachCm: 0.6 },
      { name: /^Splenic (artery|vein)$/, reachCm: 0.6 },
      { name: /^Hepatic portal vein$/, reachCm: 0.6 },
    ],
    slackCm: 1.5,
    injury: { deformStrain: 0.4, damageStrain: 0.55, tearStrain: 0.8, sec: 0.3, overloadSec: 1.5, wall: 'pancreatic', attachment: 'bleeding' },
    provenance: {
      behaviour: est('Soft, lobulated gland without a firm capsule: it is handled little and gently, and a tear of its substance leaks pancreatic juice.'),
      attachments: est('Held where it lies in the curve of the duodenum and on the superior mesenteric, splenic and portal vessels, taken from contact in the atlas; its retroperitoneal attachments are not modelled.'),
    },
  },
  // Built from the atlas's three lobes of the right lung, handled as one organ.
  rightLung: {
    nameEn: 'Right lung', nameAr: 'الرئة اليمنى',
    heldBy: { ar: 'مثبّتة عند سرّتها (القصبة الرئيسية والشريان والأوردة الرئوية)', en: 'held at its hilum (main bronchus, pulmonary artery and pulmonary veins)' },
    shape: 0.2, damping: 8,
    anchors: [
      { name: /^Right main bronchus$/, reachCm: 0.6 },
      { name: /^Right pulmonary artery$/, reachCm: 0.6 },
      { name: /^Right (superior|inferior) pulmonary vein$/, reachCm: 0.6 },
    ],
    slackCm: 3,
    injury: { deformStrain: 0.35, damageStrain: 0.5, tearStrain: 0.75, sec: 0.3, overloadSec: 1.5, wall: 'air', attachment: 'bleeding' },
    provenance: {
      behaviour: est('Light, spongy lobes in their pleura: they give readily under a hand or a sponge holder and are drawn aside to reach the hilum; a tear of the surface leaks air.'),
      attachments: est('Held where it meets its main bronchus, pulmonary artery and pulmonary veins (the hilum), taken from contact in the atlas; the pulmonary ligament and pleural reflections are not modelled.'),
    },
  },
  // Built from the atlas's two lobes of the left lung, handled as one organ.
  leftLung: {
    nameEn: 'Left lung', nameAr: 'الرئة اليسرى',
    heldBy: { ar: 'مثبّتة عند سرّتها (القصبة الرئيسية والشريان والأوردة الرئوية)', en: 'held at its hilum (main bronchus, pulmonary artery and pulmonary veins)' },
    shape: 0.2, damping: 8,
    anchors: [
      { name: /^Left main bronchus$/, reachCm: 0.6 },
      { name: /^Left pulmonary artery$/, reachCm: 0.6 },
      { name: /^Left (superior|inferior) pulmonary vein$/, reachCm: 0.6 },
    ],
    slackCm: 3,
    injury: { deformStrain: 0.35, damageStrain: 0.5, tearStrain: 0.75, sec: 0.3, overloadSec: 1.5, wall: 'air', attachment: 'bleeding' },
    provenance: {
      behaviour: est('Light, spongy lobes in their pleura: they give readily under a hand or a sponge holder and are drawn aside to reach the hilum; a tear of the surface leaks air.'),
      attachments: est('Held where it meets its main bronchus, pulmonary artery and pulmonary veins (the hilum), taken from contact in the atlas; the pulmonary ligament and pleural reflections are not modelled.'),
    },
  },
  // The four chambers of the atlas, handled as one organ; valves, papillary muscles and coronary vessels move with them.
  heart: {
    nameEn: 'Heart', nameAr: 'القلب',
    heldBy: { ar: 'مثبّت عند الأوعية الكبرى (الأبهر والجذع الرئوي والوريدين الأجوفين والأوردة الرئوية)', en: 'held at the great vessels (aorta, pulmonary trunk, venae cavae and pulmonary veins)' },
    shape: 0.5, damping: 9,
    anchors: [
      { name: /^Ascending aorta$/, reachCm: 0.6 },
      { name: /^Pulmonary trunk$/, reachCm: 0.6 },
      { name: /^Superior vena cava$/, reachCm: 0.6 },
      { name: /^Inferior vena cava \(thoracic part\)$/, reachCm: 0.6 },
      { name: /^(Right|Left) (superior|inferior) pulmonary vein$/, reachCm: 0.6 },
    ],
    slackCm: 2,
    injury: { deformStrain: 0.35, damageStrain: 0.5, tearStrain: 0.8, sec: 0.3, overloadSec: 1, wall: 'cardiac', attachment: 'cardiac' },
    provenance: {
      behaviour: est('Muscular chambers that keep their shape: the heart is lifted and turned only a little and gently, to reach its back; a torn chamber or great vessel bleeds with every beat and is closed with a suture.'),
      attachments: est('Held where it meets its great vessels (the aorta, pulmonary trunk, venae cavae and pulmonary veins), taken from contact in the atlas; the pericardium and its reflections are not modelled.'),
    },
  },
  // Its first part is mobile; the rest lies fixed behind the peritoneum around the head of the pancreas.
  duodenum: {
    nameEn: 'Duodenum', nameAr: 'الاثنا عشر',
    heldBy: { ar: 'مثبّت خلف الصفاق حول رأس البنكرياس وعلى الوريد الأجوف السفلي والكلية اليمنى', en: 'fixed behind the peritoneum around the head of the pancreas and on the inferior vena cava and right kidney' },
    shape: 0.2, damping: 7,
    anchors: [
      { name: /^Pancreas$/, reachCm: 0.6 },
      { name: /^Inferior vena cava/, reachCm: 0.6 },
      { name: /^Kidney$/, reachCm: 0.6 },
    ],
    slackCm: 1.5,
    injury: { deformStrain: 0.75, damageStrain: 0.9, tearStrain: 1.2, sec: 0.3, overloadSec: 1.5, wall: 'enteric', attachment: 'bleeding' },
    provenance: {
      behaviour: est('Fixed loop of bowel around the head of the pancreas: it is moved only after it is mobilised (Kocher manoeuvre), and spills bowel content and bile when its wall tears.'),
      attachments: est('Held where it lies on the pancreas, the inferior vena cava and the right kidney, taken from contact in the atlas; the peritoneum that fixes it is not modelled.'),
    },
  },
  // Behind the peritoneum: it moves little until it is mobilised along its lateral border.
  ascendingColon: {
    nameEn: 'Ascending colon', nameAr: 'القولون الصاعد',
    heldBy: { ar: 'مثبّت خلف الصفاق على عضلات الجدار الخلفي وعلى الكلية', en: 'fixed behind the peritoneum on the posterior wall muscles and the kidney' },
    shape: 0.2, damping: 7, settle: 0.03,
    anchors: [
      { name: /^Iliacus muscle$/, reachCm: 0.6 },
      { name: /^Quadratus lumborum muscle$/, reachCm: 0.6 },
      { name: /^Psoas major$/, reachCm: 0.6 },
      { name: /^Kidney$/, reachCm: 0.6 },
    ],
    slackCm: 2,
    injury: { deformStrain: 0.75, damageStrain: 0.9, tearStrain: 1.2, sec: 0.3, overloadSec: 1.5, wall: 'enteric', attachment: 'bleeding' },
    provenance: {
      behaviour: est('Colon fixed behind the peritoneum: it is drawn medially only a little until it is freed along its lateral border (the white line), and spills bowel content when its wall tears.'),
      attachments: est('Held where it lies on the iliacus, quadratus lumborum and psoas and on the right kidney, taken from contact in the atlas; the peritoneum that fixes it is not modelled.'),
    },
  },
  // Behind the peritoneum: it moves little until it is mobilised along its lateral border.
  descendingColon: {
    nameEn: 'Descending colon', nameAr: 'القولون النازل',
    heldBy: { ar: 'مثبّت خلف الصفاق على عضلات الجدار الخلفي وعلى الكلية', en: 'fixed behind the peritoneum on the posterior wall muscles and the kidney' },
    shape: 0.2, damping: 7, settle: 0.03,
    anchors: [
      { name: /^Iliacus muscle$/, reachCm: 0.6 },
      { name: /^Quadratus lumborum muscle$/, reachCm: 0.6 },
      { name: /^Psoas major$/, reachCm: 0.6 },
      { name: /^Kidney$/, reachCm: 0.6 },
    ],
    slackCm: 2,
    injury: { deformStrain: 0.75, damageStrain: 0.9, tearStrain: 1.2, sec: 0.3, overloadSec: 1.5, wall: 'enteric', attachment: 'bleeding' },
    provenance: {
      behaviour: est('Colon fixed behind the peritoneum: it is drawn medially only a little until it is freed along its lateral border (the white line), and spills bowel content when its wall tears.'),
      attachments: est('Held where it lies on the iliacus, quadratus lumborum and psoas and on the left kidney, taken from contact in the atlas; the peritoneum that fixes it is not modelled.'),
    },
  },
  // The atlas has no caecum: the appendix is joined to the ascending colon where it starts.
  appendix: {
    nameEn: 'Vermiform appendix', nameAr: 'الزائدة الدودية',
    heldBy: { ar: 'متصلة بالقولون عند قاعدتها ومربوطة بمساريقاها (حتى 3 سم تقديراً)', en: 'joined to the colon at its base and tethered by its mesentery (up to an estimated 3 cm)' },
    shape: 0.15, damping: 6,
    anchors: [],
    joinedTo: [{ organ: 'ascendingColon', reachCm: 0.8 }],
    mesenteryCm: 3,
    slackCm: 2,
    injury: { deformStrain: 0.75, damageStrain: 0.9, tearStrain: 1.2, sec: 0.3, overloadSec: 1.5, wall: 'enteric', attachment: 'bleeding' },
    provenance: {
      behaviour: est('A narrow, mobile tube: grasped at its tip and lifted to show its base and its mesentery; it spills bowel content when its wall tears.'),
      attachments: est('Joined to the colon where its base touches it in the atlas (the caecum is not in the atlas), and held along its length by the meso-appendix, which moves with it: each part may be drawn up to 3 cm, an estimate.'),
    },
  },
  urinaryBladder: {
    nameEn: 'Urinary bladder', nameAr: 'المثانة البولية',
    heldBy: { ar: 'مثبّتة عند عنقها (البروستاتا والإحليل) وبالحالبين وخلف عظم العانة', en: 'held at its neck (prostate and urethra), by the ureters and behind the pubic symphysis' },
    shape: 0.15, damping: 6,
    anchors: [
      { name: /^Prostate$/, reachCm: 0.6 },
      { name: /^Urethra$/, reachCm: 0.6 },
      { name: /^Ureter$/, reachCm: 0.6 },
      { name: /^Pubic symphysis$/, reachCm: 0.6 },
    ],
    slackCm: 2.5,
    injury: { deformStrain: 0.75, damageStrain: 0.9, tearStrain: 1.2, sec: 0.3, overloadSec: 1.5, wall: 'urine', attachment: 'bleeding' },
    provenance: {
      behaviour: est('A distensible muscular sac: its dome is drawn up and aside readily, while its neck stays fixed; urine leaks when its wall tears.'),
      attachments: est('Held where it meets the prostate and urethra (its neck), the ureters and the pubic symphysis, taken from contact in the atlas; the pubovesical ligaments and the peritoneum over its dome are not modelled.'),
    },
  },
  rightAdrenal: {
    nameEn: 'Right suprarenal gland', nameAr: 'الغدة الكظرية اليمنى',
    heldBy: { ar: 'مثبّتة في الدهن فوق الكلية وعلى الحجاب الحاجز والوريد الأجوف السفلي', en: 'held in the fat above the kidney and on the diaphragm and inferior vena cava' },
    shape: 0.4, damping: 8,
    anchors: [
      { name: /^Kidney$/, reachCm: 0.6 },
      { name: /^Diaphragm$/, reachCm: 0.6 },
      { name: /^Inferior vena cava/, reachCm: 0.6 },
    ],
    slackCm: 1.5,
    injury: { deformStrain: 0.4, damageStrain: 0.55, tearStrain: 0.85, sec: 0.3, overloadSec: 1.5, wall: 'bleeding', attachment: 'bleeding' },
    provenance: {
      behaviour: est('Small, friable gland: handled as little as possible, it bleeds readily when torn.'),
      attachments: est('Held where it touches the kidney, the diaphragm and the inferior vena cava, taken from contact in the atlas; the perirenal fat and its many small vessels are not modelled.'),
    },
  },
  leftAdrenal: {
    nameEn: 'Left suprarenal gland', nameAr: 'الغدة الكظرية اليسرى',
    heldBy: { ar: 'مثبّتة في الدهن فوق الكلية وعلى الحجاب الحاجز', en: 'held in the fat above the kidney and on the diaphragm' },
    shape: 0.4, damping: 8,
    anchors: [
      { name: /^Kidney$/, reachCm: 0.6 },
      { name: /^Diaphragm$/, reachCm: 0.6 },
      { name: /^Inferior vena cava/, reachCm: 0.6 },
    ],
    slackCm: 1.5,
    injury: { deformStrain: 0.4, damageStrain: 0.55, tearStrain: 0.85, sec: 0.3, overloadSec: 1.5, wall: 'bleeding', attachment: 'bleeding' },
    provenance: {
      behaviour: est('Small, friable gland: handled as little as possible, it bleeds readily when torn.'),
      attachments: est('Held where it touches the kidney, the diaphragm and the inferior vena cava, taken from contact in the atlas; the perirenal fat and its many small vessels are not modelled.'),
    },
  },
  // The thyroid of the neck: two lobes and the isthmus as one gland.
  thyroid: {
    nameEn: 'Thyroid gland', nameAr: 'الغدة الدرقية',
    heldBy: { ar: 'مثبّتة على الرغامى والغضروفين الحلقي والدرقي وبأوعيتها الدرقية', en: 'held on the trachea and the cricoid and thyroid cartilages, and by its thyroid vessels' },
    shape: 0.35, damping: 8,
    anchors: [
      { name: /^Trachea$/, reachCm: 0.6 },
      { name: /^(Cricoid|Thyroid) cartilage$/, reachCm: 0.6 },
      { name: /^Inferior thyroid artery$/, reachCm: 0.6 },
      { name: /^Superior thyroid vein$/, reachCm: 0.6 },
    ],
    slackCm: 1.5,
    injury: { deformStrain: 0.4, damageStrain: 0.55, tearStrain: 0.85, sec: 0.3, overloadSec: 1.5, wall: 'bleeding', attachment: 'bleeding' },
    provenance: {
      behaviour: est('A soft, very vascular gland in its capsule: each lobe is turned forward and medially to find the recurrent laryngeal nerve and parathyroid glands behind it, and it bleeds when torn.'),
      attachments: est('Held where it lies on the trachea and the cricoid and thyroid cartilages (the suspensory ligament) and where its thyroid vessels reach it, taken from contact in the atlas; the pretracheal fascia is not modelled.'),
    },
  },
  rightKidney: {
    nameEn: 'Right kidney', nameAr: 'الكلية اليمنى',
    heldBy: { ar: 'مثبّتة في لفافتها عند عنقها (الشريان والوريد الكلويان والحالب) وعلى عضلات الجدار الخلفي', en: 'held in its fascia at the hilum (renal artery, vein and ureter) and against the posterior wall muscles' },
    shape: 0.5, damping: 8,
    anchors: [
      { name: /^Right renal (artery|vein)$/, reachCm: 0.6 },
      { name: /^Ureter$/, reachCm: 0.6 },
      { name: /^Psoas major$/, reachCm: 0.6 },
      { name: /^Quadratus lumborum muscle$/, reachCm: 0.6 },
    ],
    slackCm: 2,
    injury: { deformStrain: 0.35, damageStrain: 0.5, tearStrain: 0.8, sec: 0.3, overloadSec: 1.5, wall: 'bleeding', attachment: 'bleeding' },
    provenance: {
      behaviour: est('Firm organ in its capsule and perirenal fat: it gives little under the hand until it is freed from its fascia, and bleeds when its capsule or hilum tears.'),
      attachments: est('Held where it meets its renal artery and vein and the ureter (the hilum), and where it lies on the psoas and quadratus lumborum, taken from contact in the atlas; the renal fascia and perirenal fat are not modelled.'),
    },
  },
  leftKidney: {
    nameEn: 'Left kidney', nameAr: 'الكلية اليسرى',
    heldBy: { ar: 'مثبّتة في لفافتها عند عنقها (الشريان والوريد الكلويان والحالب) وعلى عضلات الجدار الخلفي', en: 'held in its fascia at the hilum (renal artery, vein and ureter) and against the posterior wall muscles' },
    shape: 0.5, damping: 8,
    anchors: [
      { name: /^Left renal (artery|vein)$/, reachCm: 0.6 },
      { name: /^Ureter$/, reachCm: 0.6 },
      { name: /^Psoas major$/, reachCm: 0.6 },
      { name: /^Quadratus lumborum muscle$/, reachCm: 0.6 },
    ],
    slackCm: 2,
    injury: { deformStrain: 0.35, damageStrain: 0.5, tearStrain: 0.8, sec: 0.3, overloadSec: 1.5, wall: 'bleeding', attachment: 'bleeding' },
    provenance: {
      behaviour: est('Firm organ in its capsule and perirenal fat: it gives little under the hand until it is freed from its fascia, and bleeds when its capsule or hilum tears.'),
      attachments: est('Held where it meets its renal artery and vein and the ureter (the hilum), and where it lies on the psoas and quadratus lumborum, taken from contact in the atlas; the renal fascia and perirenal fat are not modelled.'),
    },
  },
};
