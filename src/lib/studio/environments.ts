// Context-aware surgical environments (master plan §5.4): one shared library of physiological
// animations, and for each surgical environment the animations it switches on. Animations run
// because an environment is open, never merely because a structure is loaded: in general
// anatomy exploration nothing moves. Each animation states what it is a model of, and the
// ones not built yet are listed as such, never shown as present.

import type { Bilingual } from './types';

export type AnimationId =
  | 'cardiac-cycle'
  | 'arterial-pulse'
  | 'venous-flow'
  | 'neural-conduction'
  | 'respiration'
  | 'peristalsis'
  | 'csf-flow'
  | 'urine-flow'
  | 'biliary-flow'
  | 'lymph-flow'
  | 'joint-motion';

export interface AnimationDef {
  id: AnimationId;
  name: Bilingual;
  /** available: runs in the studio; planned: in the plan, not built yet. */
  status: 'available' | 'planned';
  /** What it shows and what it assumes (master plan §15: identify the model and its assumptions). */
  model: Bilingual;
}

export const ANIMATIONS: Record<AnimationId, AnimationDef> = {
  'cardiac-cycle': {
    id: 'cardiac-cycle',
    name: { en: 'Cardiac cycle', ar: 'الدورة القلبية' },
    status: 'available',
    model: {
      en: 'Illustrative heartbeat: atria then ventricles squeeze at the chosen rate. Educational timing, not a haemodynamic model.',
      ar: 'نبض توضيحي: ينقبض الأذينان ثم البطينان بالمعدل المختار. توقيت تعليمي وليس نموذجاً ديناميكياً دموياً.',
    },
  },
  'arterial-pulse': {
    id: 'arterial-pulse',
    name: { en: 'Arterial pulsation', ar: 'نبض الشرايين' },
    status: 'available',
    model: {
      en: 'Arteries of the operative field glow with each heartbeat; they stop when the heart is arrested. Shows timing only, not pressure or flow rate.',
      ar: 'تتوهج شرايين ساحة العملية مع كل نبضة وتتوقف عند إيقاف القلب. يُظهر التوقيت فقط وليس الضغط أو معدل الجريان.',
    },
  },
  'venous-flow': {
    id: 'venous-flow',
    name: { en: 'Venous flow', ar: 'الجريان الوريدي' },
    status: 'available',
    model: {
      en: 'Veins of the operative field show a steady, slowly varying glow: low-pressure, non-pulsatile return. Not a flow measurement.',
      ar: 'تُظهر أوردة ساحة العملية توهجاً ثابتاً بطيء التغير: عودة منخفضة الضغط غير نابضة. ليس قياساً للجريان.',
    },
  },
  'neural-conduction': {
    id: 'neural-conduction',
    name: { en: 'Neural conduction', ar: 'التوصيل العصبي' },
    status: 'available',
    model: {
      en: 'Impulse spread from a stimulated nerve along nerves that touch in the atlas (Signals tab). A path abstraction, not a membrane model.',
      ar: 'انتشار السيالة من عصب منبَّه عبر الأعصاب المتلامسة في الأطلس (تبويب الإشارات). تجريد للمسار وليس نموذجاً للغشاء.',
    },
  },
  respiration: {
    id: 'respiration',
    name: { en: 'Respiration', ar: 'التنفس' },
    status: 'available',
    model: {
      en: 'Illustrative ventilation at 12 breaths a minute: the lung lobes and pleura swell from each apex and the diaphragm descends, then return; inspiration is a third of each breath. Both lungs move: one-lung ventilation, the chest wall and pressures are not modelled.',
      ar: 'تهوية توضيحية بمعدل 12 نفساً في الدقيقة: تتمدد فصوص الرئتين والجنبة من القمة وينزل الحجاب الحاجز ثم تعود؛ الشهيق ثلث كل نفس. تتحرك الرئتان كلتاهما: لا تُمثَّل تهوية الرئة الواحدة ولا جدار الصدر ولا الضغوط.',
    },
  },
  peristalsis: {
    id: 'peristalsis',
    name: { en: 'Peristalsis', ar: 'التمعج' },
    status: 'available',
    model: {
      en: 'The stomach, duodenum and jejunum each squeeze slightly and warm in colour once per slow wave, at textbook slow-wave rates (3, 12 and 11 a minute), each a little after the one before. Organ by organ, not a wave along the wall; the colon and oesophagus are not animated.',
      ar: 'تنقبض المعدة والعفج والصائم قليلاً ويدفأ لونها مرة مع كل موجة بطيئة بمعدلاتها المعروفة في كتب الفسيولوجيا (3 و12 و11 في الدقيقة)، كل منها بعد سابقه بقليل. عضو بعد عضو وليس موجة على طول الجدار؛ لا يتحرك القولون ولا المريء.',
    },
  },
  'csf-flow': {
    id: 'csf-flow',
    name: { en: 'CSF circulation', ar: 'دوران السائل الدماغي الشوكي' },
    status: 'available',
    model: {
      en: 'A glow passes from the choroid plexus through the lateral, third and fourth ventricles in the direction CSF flows. Direction only, not volume or rate; the atlas has no subarachnoid space, so absorption is not shown.',
      ar: 'يمر توهج من الضفيرة المشيمية عبر البطينين الجانبيين والبطين الثالث والمسال والبطين الرابع باتجاه جريان السائل. الاتجاه فقط وليس الحجم أو المعدل؛ الأطلس لا يحوي الحيز تحت العنكبوتي فلا يظهر الامتصاص.',
    },
  },
  'urine-flow': {
    id: 'urine-flow',
    name: { en: 'Urine flow', ar: 'جريان البول' },
    status: 'available',
    model: {
      en: 'A glow passes from the kidney through the renal pelvis, ureter and bladder to the urethra, in the direction urine flows. Direction only, not volume, rate or bladder filling.',
      ar: 'يمر توهج من الكلية عبر الحويضة والحالب والمثانة إلى الإحليل باتجاه جريان البول. الاتجاه فقط وليس الحجم أو المعدل أو امتلاء المثانة.',
    },
  },
  'biliary-flow': {
    id: 'biliary-flow',
    name: { en: 'Biliary and pancreatic drainage', ar: 'التصريف الصفراوي والبنكرياسي' },
    status: 'available',
    model: {
      en: 'A glow passes from the liver and gallbladder down the bile duct, with the pancreatic duct beside it, towards the duodenum. Direction only; the atlas has no separate hepatic or cystic ducts, and storage and release by the gallbladder are not shown.',
      ar: 'يمر توهج من الكبد والمرارة عبر القناة الصفراوية، ومعها القناة البنكرياسية، نحو العفج. الاتجاه فقط؛ لا يحوي الأطلس القناتين الكبدية والمرارية منفصلتين، ولا يظهر تخزين المرارة وإفراغها.',
    },
  },
  'lymph-flow': {
    id: 'lymph-flow',
    name: { en: 'Lymphatic drainage', ar: 'التصريف اللمفي' },
    status: 'planned',
    model: {
      en: 'Lymph through vessels and nodes to the venous system. Not built: the atlas has lymph nodes but no lymph vessels or thoracic duct, so a drainage path would have to be invented.',
      ar: 'جريان اللمف عبر الأوعية والعقد إلى الجهاز الوريدي. لم يُبنَ بعد: في الأطلس عقد لمفية بلا أوعية لمفية ولا قناة صدرية، فرسم مسار التصريف يتطلب اختلاقه.',
    },
  },
  'joint-motion': {
    id: 'joint-motion',
    name: { en: 'Joint and muscle motion', ar: 'حركة المفاصل والعضلات' },
    status: 'planned',
    model: { en: 'Needs a rigged skeleton; the atlas meshes have none yet.', ar: 'يتطلب هيكلاً عظمياً مجهزاً للحركة؛ مجسمات الأطلس لا تملكه بعد.' },
  },
};

export type EnvironmentId =
  | 'neurosurgery'
  | 'cardiac'
  | 'thoracic'
  | 'abdominal'
  | 'vascular'
  | 'orthopaedic'
  | 'urology'
  | 'gynaecology'
  | 'ent'
  | 'ophthalmic'
  | 'general';

export interface EnvironmentDef {
  id: EnvironmentId;
  name: Bilingual;
  /** The animations this environment switches on (master plan §5.4), available or not. */
  animations: AnimationId[];
}

export const ENVIRONMENTS: Record<EnvironmentId, EnvironmentDef> = {
  neurosurgery: { id: 'neurosurgery', name: { en: 'Neurosurgery', ar: 'جراحة الأعصاب' }, animations: ['arterial-pulse', 'venous-flow', 'neural-conduction', 'csf-flow'] },
  cardiac: { id: 'cardiac', name: { en: 'Cardiac surgery', ar: 'جراحة القلب' }, animations: ['cardiac-cycle', 'arterial-pulse', 'venous-flow'] },
  thoracic: { id: 'thoracic', name: { en: 'Thoracic surgery', ar: 'جراحة الصدر' }, animations: ['respiration', 'arterial-pulse', 'venous-flow'] },
  abdominal: { id: 'abdominal', name: { en: 'Abdominal surgery', ar: 'جراحة البطن' }, animations: ['peristalsis', 'arterial-pulse', 'venous-flow', 'biliary-flow'] },
  vascular: { id: 'vascular', name: { en: 'Vascular surgery', ar: 'جراحة الأوعية' }, animations: ['arterial-pulse', 'venous-flow'] },
  orthopaedic: { id: 'orthopaedic', name: { en: 'Orthopaedic surgery', ar: 'جراحة العظام' }, animations: ['joint-motion', 'arterial-pulse', 'venous-flow'] },
  urology: { id: 'urology', name: { en: 'Urology', ar: 'جراحة المسالك البولية' }, animations: ['urine-flow', 'arterial-pulse', 'venous-flow'] },
  gynaecology: { id: 'gynaecology', name: { en: 'Gynaecology', ar: 'الجراحة النسائية' }, animations: ['arterial-pulse', 'venous-flow'] },
  ent: { id: 'ent', name: { en: 'Ear, nose and throat, head and neck', ar: 'الأنف والأذن والحنجرة والرأس والعنق' }, animations: ['arterial-pulse', 'venous-flow'] },
  ophthalmic: { id: 'ophthalmic', name: { en: 'Ophthalmic surgery', ar: 'جراحة العيون' }, animations: ['arterial-pulse', 'venous-flow'] },
  general: { id: 'general', name: { en: 'General surgery', ar: 'الجراحة العامة' }, animations: ['arterial-pulse', 'venous-flow', 'lymph-flow'] },
};

/** The surgical environment of an ICD-10-PCS medical-surgical body system (the code's 2nd character). */
const BY_SYSTEM: Record<string, EnvironmentId> = {
  '0': 'neurosurgery',
  '1': 'neurosurgery',
  '2': 'cardiac',
  '3': 'vascular',
  '4': 'vascular',
  '5': 'vascular',
  '6': 'vascular',
  '7': 'general',
  '8': 'ophthalmic',
  '9': 'ent',
  B: 'thoracic',
  C: 'ent',
  D: 'abdominal',
  F: 'abdominal',
  G: 'ent',
  H: 'general',
  J: 'general',
  K: 'orthopaedic',
  L: 'orthopaedic',
  M: 'orthopaedic',
  N: 'orthopaedic',
  P: 'orthopaedic',
  Q: 'orthopaedic',
  R: 'orthopaedic',
  S: 'orthopaedic',
  T: 'urology',
  U: 'gynaecology',
  V: 'urology',
  W: 'general',
  X: 'orthopaedic',
  Y: 'orthopaedic',
};

export function environmentForSystem(code: string): EnvironmentDef {
  return ENVIRONMENTS[BY_SYSTEM[code] ?? 'general'];
}

/** What an open environment runs now, and what it will run once built. */
export function environmentAnimations(env: EnvironmentDef): { active: AnimationDef[]; planned: AnimationDef[] } {
  const defs = env.animations.map((id) => ANIMATIONS[id]);
  return { active: defs.filter((a) => a.status === 'available'), planned: defs.filter((a) => a.status === 'planned') };
}

/** Whether an environment runs an animation now. Nothing runs outside an environment. */
export function runs(env: EnvironmentDef | null, id: AnimationId): boolean {
  return Boolean(env && env.animations.includes(id) && ANIMATIONS[id].status === 'available');
}
