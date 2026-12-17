// Anatomical regions and pathways over the named structures of the atlas.
// A region is a set of rules on the structure index (system, layer, name and
// position in the model, in cm); it picks real structures of the model, never
// stand-in shapes. Pure: no three.js, no network.

import { BRAIN_VESSELS_BUNDLE, FEMALE_BUNDLE_ID, HRA_ORGAN_BUNDLES, type AnatomicalLayerId, type AnatomicalPathway } from './anatomyCatalog';
import type { StructureIndexEntry } from './structureIndex';

export type AnatomyRegionId =
  | 'whole_body'
  | 'head'
  | 'neck'
  | 'thorax'
  | 'heart'
  | 'lungs'
  | 'upper_limb'
  | 'lower_limb'
  | 'pelvis'
  | 'abdomen'
  | 'digestive'
  | 'sciatic_nerve'
  | 'brachial_plexus'
  | 'vascular'
  | 'female_reproductive'
  | 'male_reproductive'
  /** A detailed organ model: the id of its bundle. */
  | `hra-${string}`
  | 'brain-vessels';

interface Range {
  min?: number;
  max?: number;
}

export interface RegionRule {
  systems?: string[];
  layers?: AnatomicalLayerId[];
  names?: RegExp;
  exclude?: RegExp;
  /** Distance from the midline (|x|), height (y) and depth (z) of the structure's centre, in cm. */
  absX?: Range;
  y?: Range;
}

export interface AnatomyRegion {
  id: AnatomyRegionId;
  nameAr: string;
  nameEn: string;
  /** The model it is shown on. */
  bundleId: string;
  /** No rules: the whole model. */
  rules?: RegionRule[];
  /** Shown faintly around the region (e.g. the bones a nerve runs along). */
  context?: RegionRule[];
  /** 'organ': a detailed organ model of its own, listed in its own group. */
  group?: 'organ';
}

export const ZANATOMY_BUNDLE_ID = 'adult-whole-body-zanatomy';
export { FEMALE_BUNDLE_ID };

const BODY: AnatomicalLayerId[] = ['skeleton', 'muscles', 'organs', 'vascular', 'nervous', 'white_matter', 'lymphatic'];
const ABDOMINAL_ORGANS =
  /liver|stomach|gallbladder|pancrea|spleen|colon|colic|duodenum|jejunum|kidney|suprarenal|omentum|mesocolon|appendix|taenia|renal|ureter|bile duct|gastric|hepatic|splenic|mesenteric|epigastric|lumbar|Vertebra L[1-5]/i;
/** The front abdominal wall, whose long muscles and fasciae reach down over the pelvis from centres above it. */
const ANTERIOR_ABDOMINAL_WALL =
  /^(Rectus abdominis muscle|Linea alba|Pyramidalis muscle|External abdominal oblique muscle|Internal abdominal oblique muscle|Transversus abdominis muscle|Transversalis fascia|Investing abdominal fascia|Inguinal ligament)$/;
const THORACIC_ORGANS = /lung|bronch|pleura|trachea|^(left|right) (atrium|ventricle)$|leaflet|papillary/i;

const HEART =
  /^(Left|Right) (atrium|ventricle)$|leaflet|papillary muscle|coronary (artery|sinus)|interventricular artery|Circumflex artery of heart|inferolateral branch of right coronary|cardiac vein|vein of left ventricle|^Ascending aorta$|^Aortic arch$|^Pulmonary trunk$|Bifurcation of pulmonary trunk|^Superior vena cava$|Inferior vena cava \(thoracic part\)/i;
const LUNG_VESSELS = /of (left|right) lung|^Pulmonary trunk$|Bifurcation of pulmonary trunk/i;
const DIGESTIVE =
  /pharynx|palate|uvula|tongue|gingiva|parotid|submandibular|sublingual|oesophagus|stomach|duodenum|jejunum|ileum|caecum|cecum|colon|appendix|taenia|liver|bile duct|gallbladder|pancrea|rectum|anal canal|mesocolon|omentum|meso-appendix/i;
const SCIATIC = /sciatic nerve|tibial nerve|fibular nerve|plantar nerve|plantar digital|sural|fibular nerve/i;
const BRACHIAL =
  /brachial plexus|(^|\s)axillary nerve|radial nerve|median nerve|ulnar nerve|musculocutaneous|suprascapular nerve|long thoracic nerve|thoracodorsal nerve|pectoral nerve|dorsal scapular nerve|subscapular nerve/i;
const MALE = /penis|ductus deferens|testis|epididymis|ejaculatory duct|seminal gland|prostate|urethra/i;
const MALE_VESSELS = /testicular|of penis/i;

export const ANATOMY_REGIONS: AnatomyRegion[] = [
  { id: 'whole_body', nameAr: 'الجسم كاملاً', nameEn: 'Whole body', bundleId: ZANATOMY_BUNDLE_ID },
  { id: 'head', nameAr: 'الرأس', nameEn: 'Head', bundleId: ZANATOMY_BUNDLE_ID, rules: [{ layers: BODY, y: { min: 150 } }] },
  { id: 'neck', nameAr: 'العنق', nameEn: 'Neck', bundleId: ZANATOMY_BUNDLE_ID, rules: [{ layers: BODY, y: { min: 136, max: 149 }, absX: { max: 10 } }] },
  {
    id: 'thorax',
    nameAr: 'الصدر',
    nameEn: 'Thorax / chest',
    bundleId: ZANATOMY_BUNDLE_ID,
    rules: [{ layers: BODY, y: { min: 108, max: 143 }, absX: { max: 16 }, exclude: ABDOMINAL_ORGANS }],
  },
  {
    id: 'heart',
    nameAr: 'القلب',
    nameEn: 'Heart',
    bundleId: ZANATOMY_BUNDLE_ID,
    rules: [{ systems: ['cardiovascular'], names: HEART }],
  },
  {
    id: 'lungs',
    nameAr: 'الرئتان',
    nameEn: 'Lungs',
    bundleId: ZANATOMY_BUNDLE_ID,
    rules: [
      { systems: ['visceral'], names: /lobe of (left|right) lung|bronch|^Trachea$/i },
      { systems: ['cardiovascular'], names: LUNG_VESSELS },
    ],
    context: [{ layers: ['skeleton'], y: { min: 104, max: 143 }, absX: { max: 16 } }],
  },
  {
    id: 'upper_limb',
    nameAr: 'الطرف العلوي',
    nameEn: 'Upper limb',
    bundleId: ZANATOMY_BUNDLE_ID,
    rules: [
      { layers: BODY, absX: { min: 16 }, y: { min: 60, max: 150 } },
      { layers: ['skeleton'], names: /^(Scapula|Clavicle)$/i },
    ],
  },
  {
    id: 'lower_limb',
    nameAr: 'الطرف السفلي',
    nameEn: 'Lower limb',
    bundleId: ZANATOMY_BUNDLE_ID,
    rules: [
      { layers: BODY, y: { max: 82 }, absX: { max: 16 }, exclude: MALE },
      { layers: ['skeleton', 'muscles'], names: /gluteus|piriformis|gemellus|quadratus femoris|obturator (internus|externus)|^Hip bone$/i },
    ],
  },
  {
    id: 'pelvis',
    nameAr: 'الحوض',
    nameEn: 'Pelvis',
    bundleId: ZANATOMY_BUNDLE_ID,
    // The wall layers too, and the front abdominal wall over it, so a pelvic operation goes through skin, fascia and muscle.
    rules: [
      { layers: [...BODY, 'skin', 'superficial_fascia', 'deep_fascia'], y: { min: 72, max: 98 }, absX: { max: 17 } },
      { names: ANTERIOR_ABDOMINAL_WALL },
    ],
  },
  {
    id: 'abdomen',
    nameAr: 'البطن',
    nameEn: 'Abdomen',
    bundleId: ZANATOMY_BUNDLE_ID,
    // The wall layers too (hidden unless switched on), so an abdominal operation goes through skin and fascia.
    rules: [{ layers: [...BODY, 'skin', 'superficial_fascia', 'deep_fascia'], y: { min: 88, max: 122 }, absX: { max: 16 }, exclude: THORACIC_ORGANS }],
  },
  {
    id: 'digestive',
    nameAr: 'الأمعاء والجهاز الهضمي',
    nameEn: 'Intestines & digestive system',
    bundleId: ZANATOMY_BUNDLE_ID,
    rules: [{ systems: ['visceral'], names: DIGESTIVE }],
  },
  {
    id: 'sciatic_nerve',
    nameAr: 'العصب الوركي',
    nameEn: 'Sciatic nerve',
    bundleId: ZANATOMY_BUNDLE_ID,
    rules: [{ systems: ['nervous'], names: SCIATIC }],
    context: [{ layers: ['skeleton'], y: { max: 100 }, absX: { max: 20 } }],
  },
  {
    id: 'brachial_plexus',
    nameAr: 'الضفيرة العضدية',
    nameEn: 'Brachial plexus',
    bundleId: ZANATOMY_BUNDLE_ID,
    rules: [{ systems: ['nervous'], names: BRACHIAL }],
    context: [
      { layers: ['skeleton'], y: { min: 90 }, absX: { min: 12 } },
      { layers: ['skeleton'], y: { min: 128 } },
    ],
  },
  { id: 'vascular', nameAr: 'الجهاز الوعائي', nameEn: 'Vascular system', bundleId: ZANATOMY_BUNDLE_ID, rules: [{ layers: ['vascular'] }] },
  { id: 'female_reproductive', nameAr: 'الجهاز التناسلي الأنثوي', nameEn: 'Female reproductive system', bundleId: FEMALE_BUNDLE_ID },
  {
    id: 'male_reproductive',
    nameAr: 'الجهاز التناسلي الذكري',
    nameEn: 'Male reproductive system',
    bundleId: ZANATOMY_BUNDLE_ID,
    rules: [
      { systems: ['visceral'], names: MALE },
      { systems: ['cardiovascular'], names: MALE_VESSELS },
    ],
    context: [{ layers: ['skeleton'], y: { min: 72, max: 100 }, absX: { max: 17 } }],
  },
  // Detailed organs, each its own model (the female organs are the region above).
  ...HRA_ORGAN_BUNDLES.filter((b) => b.id !== FEMALE_BUNDLE_ID).map(
    (b): AnatomyRegion => ({
      id: b.id as `hra-${string}`,
      nameAr: b.titleAr.split(':')[0],
      nameEn: b.titleEn.split(':')[0],
      bundleId: b.id,
      group: 'organ',
    })
  ),
  { id: 'brain-vessels', nameAr: 'أوعية الدماغ (من التصوير)', nameEn: 'Brain vessels (from imaging)', bundleId: BRAIN_VESSELS_BUNDLE.id, group: 'organ' },
];

const inRange = (v: number, r?: Range) => !r || ((r.min === undefined || v >= r.min) && (r.max === undefined || v < r.max));

export function ruleMatches(rule: RegionRule, e: StructureIndexEntry): boolean {
  if (rule.systems && !rule.systems.includes(e.system)) return false;
  if (rule.layers && !rule.layers.includes(e.layer)) return false;
  if (rule.names && !rule.names.test(e.nameEn)) return false;
  if (rule.exclude && rule.exclude.test(e.nameEn)) return false;
  if (rule.absX || rule.y) {
    if (!e.box) return false;
    if (!inRange(Math.abs(e.box[0]), rule.absX) || !inRange(e.box[1], rule.y)) return false;
  }
  return true;
}

export interface RegionMembers {
  /** null: the whole model, no filtering. */
  focus: Set<string> | null;
  context: Set<string>;
  /** Layers the region needs shown (and whose files must be loaded). */
  layers: Set<AnatomicalLayerId>;
}

export function regionMembers(region: AnatomyRegion, entries: StructureIndexEntry[]): RegionMembers {
  if (!region.rules) return { focus: null, context: new Set(), layers: new Set() };
  const focus = new Set<string>();
  const context = new Set<string>();
  const layers = new Set<AnatomicalLayerId>();
  for (const e of entries) {
    if (region.rules.some((r) => ruleMatches(r, e))) {
      focus.add(e.id);
      layers.add(e.layer);
    } else if (region.context?.some((r) => ruleMatches(r, e))) {
      context.add(e.id);
      layers.add(e.layer);
    }
  }
  return { focus, context, layers };
}

/** The largest structures of a set, for labels (by the volume of their box). */
export function largestStructures(entries: StructureIndexEntry[], ids: Set<string> | null, limit: number): StructureIndexEntry[] {
  const pool = entries.filter((e) => e.box && (!ids || ids.has(e.id)));
  return pool
    .map((e) => ({ e, v: e.box![3] * e.box![4] * e.box![5] }))
    .sort((a, b) => b.v - a.v)
    .slice(0, limit)
    .map((x) => x.e);
}

// ---- Pathways, traced through named structures of the model ----

interface PathwayDef {
  id: string;
  nameAr: string;
  nameEn: string;
  descriptionAr: string;
  descriptionEn: string;
  category: AnatomicalPathway['category'];
  /** [English name, side] in order from origin; the first is the origin. */
  nodes: Array<[string, '' | 'left' | 'right']>;
  /** Terminal branches (indexes into nodes). */
  branches: number[];
}

const PATHWAYS: PathwayDef[] = [
  {
    id: 'za_left_coronary',
    nameAr: 'الشريان التاجي الأيسر وفرعاه',
    nameEn: 'Left coronary artery and its branches',
    descriptionAr: 'من الأبهر الصاعد إلى الشريان التاجي الأيسر، ثم النازل الأمامي (LAD) والمنعطف (LCx).',
    descriptionEn: 'From the ascending aorta to the left coronary artery, then the anterior interventricular (LAD) and circumflex (LCx) arteries.',
    category: 'arterial',
    nodes: [
      ['Ascending aorta', ''],
      ['Left coronary artery', ''],
      ['Anterior interventricular artery', ''],
      ['Circumflex artery of heart', ''],
    ],
    branches: [2, 3],
  },
  {
    id: 'za_right_coronary',
    nameAr: 'الشريان التاجي الأيمن',
    nameEn: 'Right coronary artery',
    descriptionAr: 'من الأبهر الصاعد إلى الشريان التاجي الأيمن وفرعه السفلي الجانبي.',
    descriptionEn: 'From the ascending aorta to the right coronary artery and its inferolateral branch.',
    category: 'arterial',
    nodes: [
      ['Ascending aorta', ''],
      ['Right coronary artery', ''],
      ['Right inferolateral branch of right coronary artery', ''],
    ],
    branches: [2],
  },
  {
    id: 'za_aorta',
    nameAr: 'الأبهر من القلب إلى البطن',
    nameEn: 'Aorta from the heart to the abdomen',
    descriptionAr: 'الأبهر الصاعد، قوس الأبهر والجذع العضدي الرأسي، الأبهر الصدري ثم البطني والجذع البطني.',
    descriptionEn: 'Ascending aorta, aortic arch with the brachiocephalic trunk, thoracic then abdominal aorta and the coeliac trunk.',
    category: 'arterial',
    nodes: [
      ['Ascending aorta', ''],
      ['Aortic arch', ''],
      ['Brachiocephalic trunk', ''],
      ['Thoracic aorta', ''],
      ['Abdominal aorta', ''],
      ['Coeliac trunk', ''],
    ],
    branches: [2, 5],
  },
  {
    id: 'za_sciatic',
    nameAr: 'مسار العصب الوركي الأيسر وتفرعاته',
    nameEn: 'Left sciatic nerve and its branches',
    descriptionAr: 'يهبط خلف الفخذ ثم يتفرع إلى الظنبوبي (إلى الأخمص) والشظوي المشترك (السطحي والعميق).',
    descriptionEn: 'Descends behind the thigh, then divides into the tibial (to the sole) and common fibular (superficial and deep) nerves.',
    category: 'nervous',
    nodes: [
      ['Sciatic nerve', 'left'],
      ['Tibial nerve', 'left'],
      ['Medial plantar nerve', 'left'],
      ['Lateral plantar nerve', 'left'],
      ['Common fibular nerve', 'left'],
      ['Superficial fibular nerve', 'left'],
      ['Deep fibular nerve', 'left'],
    ],
    branches: [2, 3, 5, 6],
  },
  {
    id: 'za_brachial',
    nameAr: 'الضفيرة العضدية اليمنى',
    nameEn: 'Right brachial plexus',
    descriptionAr: 'الجذور ثم الجذوع العلوي والأوسط والسفلي ثم الحبل الخلفي، وصولاً إلى الأعصاب الإبطي والكعبري والمتوسط والزندي والعضلي الجلدي.',
    descriptionEn: 'Roots, then superior, middle and inferior trunks and the posterior cord, ending in the axillary, radial, median, ulnar and musculocutaneous nerves.',
    category: 'nervous',
    nodes: [
      ['Roots of brachial plexus', 'right'],
      ['Superior trunk of brachial plexus', 'right'],
      ['Middle trunk of brachial plexus', 'right'],
      ['Inferior trunk of brachial plexus', 'right'],
      ['Posterior cord of brachial plexus', 'right'],
      ['Axillary nerve', 'right'],
      ['Radial nerve', 'right'],
      ['Median nerve', 'right'],
      ['Ulnar nerve', 'right'],
      ['Musculocutaneous nerve', 'right'],
    ],
    branches: [5, 6, 7, 8, 9],
  },
];

/** Pathways whose structures all exist in the index, with node ids resolved. */
export function resolvePathways(entries: StructureIndexEntry[]): AnatomicalPathway[] {
  const byName = new Map<string, string>();
  for (const e of entries) {
    const key = `${e.nameEn.toLowerCase()}|${e.side}`;
    if (!byName.has(key)) byName.set(key, e.id);
  }
  const out: AnatomicalPathway[] = [];
  for (const p of PATHWAYS) {
    const ids = p.nodes.map(([n, side]) => byName.get(`${n.toLowerCase()}|${side}`));
    if (ids.some((id) => !id)) continue;
    const nodeIds = ids as string[];
    out.push({
      id: p.id,
      nameEn: p.nameEn,
      nameLa: '',
      nameAr: p.nameAr,
      category: p.category,
      originStructureId: nodeIds[0],
      orderedNodeIds: nodeIds,
      branchIds: p.branches.map((i) => nodeIds[i]),
      relatedStructureIds: [],
      descriptionEn: p.descriptionEn,
      descriptionAr: p.descriptionAr,
      sourceReference: 'Z-Anatomy',
    });
  }
  return out;
}
