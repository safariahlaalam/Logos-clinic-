// Composes a simulation plan for any ICD-10-PCS medical-surgical code (section 0) from the
// code's own grammar: body system (2nd character), root operation (3rd), body part (4th),
// approach (5th) and the device named in the title. A few dozen reusable blocks give every
// code its access route, steps, instrument tray and interactive goals, so nothing is stored
// per procedure. The catalogue itself is only read, never changed.
//
// What is composed is a generated outline from the code's definition, not a clinician-written
// operation: it is labelled so in the studio.

import type { PcsEntry } from '@/lib/studio/pcsCatalogue';
import type { AnatomyRegionId } from '@/lib/anatomy/regions';
import type { StructureIndexEntry } from '@/lib/anatomy/structureIndex';
import { matchTerm } from '@/lib/studio/caseMapping';
import type { Bilingual } from '@/lib/studio/types';
import { equivalentNames } from './atlasEquivalents';

// ---- The code grammar ----

export type OperationId =
  | 'alteration' | 'bypass' | 'change' | 'control' | 'creation' | 'destruction' | 'detachment' | 'dilation' | 'division'
  | 'drainage' | 'excision' | 'extirpation' | 'extraction' | 'fragmentation' | 'fusion' | 'insertion' | 'inspection' | 'map'
  | 'occlusion' | 'reattachment' | 'release' | 'removal' | 'repair' | 'replacement' | 'reposition' | 'resection'
  | 'supplement' | 'restriction' | 'revision' | 'transfer' | 'transplantation';

/** Root operations of the medical-surgical section, by 3rd character, with their CMS definitions. */
export const OPERATIONS: Record<string, { id: OperationId; name: Bilingual; definition: Bilingual }> = {
  '0': { id: 'alteration', name: { en: 'Alteration', ar: 'تعديل' }, definition: { en: 'Modifying the anatomic structure of a body part without affecting its function.', ar: 'تعديل البنية التشريحية لجزء من الجسم دون التأثير في وظيفته.' } },
  '1': { id: 'bypass', name: { en: 'Bypass', ar: 'مجازة' }, definition: { en: 'Altering the route of passage of the contents of a tubular body part.', ar: 'تغيير مسار محتوى جزء أنبوبي من الجسم.' } },
  '2': { id: 'change', name: { en: 'Change', ar: 'تبديل' }, definition: { en: 'Taking out a device and putting back an identical or similar device without cutting or puncturing.', ar: 'إخراج جهاز وإعادة جهاز مماثل دون قطع أو ثقب.' } },
  '3': { id: 'control', name: { en: 'Control', ar: 'السيطرة على النزف' }, definition: { en: 'Stopping, or attempting to stop, postprocedural or other acute bleeding.', ar: 'إيقاف النزف الحاد أو محاولة إيقافه.' } },
  '4': { id: 'creation', name: { en: 'Creation', ar: 'إنشاء' }, definition: { en: 'Putting in or on biological or synthetic material to form a new body part that replicates the anatomic structure or function of an absent body part.', ar: 'وضع مادة حيوية أو صناعية لتكوين جزء جديد يحاكي جزءاً غائباً.' } },
  '5': { id: 'destruction', name: { en: 'Destruction', ar: 'إتلاف' }, definition: { en: 'Physical eradication of all or a portion of a body part by the direct use of energy, force, or a destructive agent.', ar: 'إزالة الجزء أو بعضه بالطاقة أو القوة أو مادة متلفة.' } },
  '6': { id: 'detachment', name: { en: 'Detachment', ar: 'فصل (بتر)' }, definition: { en: 'Cutting off all or a portion of the upper or lower extremities.', ar: 'قطع الطرف العلوي أو السفلي أو جزء منه.' } },
  '7': { id: 'dilation', name: { en: 'Dilation', ar: 'توسيع' }, definition: { en: 'Expanding an orifice or the lumen of a tubular body part.', ar: 'توسيع فتحة أو تجويف جزء أنبوبي.' } },
  '8': { id: 'division', name: { en: 'Division', ar: 'شطر' }, definition: { en: 'Cutting into a body part, without draining fluids and/or gases from the body part, in order to separate or transect a body part.', ar: 'قطع جزء من الجسم لفصله أو شطره.' } },
  '9': { id: 'drainage', name: { en: 'Drainage', ar: 'تصريف' }, definition: { en: 'Taking or letting out fluids and/or gases from a body part.', ar: 'إخراج السوائل أو الغازات من جزء من الجسم.' } },
  B: { id: 'excision', name: { en: 'Excision', ar: 'استئصال جزئي' }, definition: { en: 'Cutting out or off, without replacement, a portion of a body part.', ar: 'قطع جزء من عضو دون استبداله.' } },
  C: { id: 'extirpation', name: { en: 'Extirpation', ar: 'استخراج مادة' }, definition: { en: 'Taking or cutting out solid matter from a body part.', ar: 'إخراج مادة صلبة من جزء من الجسم (حصاة، خثرة).' } },
  D: { id: 'extraction', name: { en: 'Extraction', ar: 'قلع' }, definition: { en: 'Pulling or stripping out or off all or a portion of a body part by the use of force.', ar: 'نزع الجزء أو بعضه بالقوة.' } },
  F: { id: 'fragmentation', name: { en: 'Fragmentation', ar: 'تفتيت' }, definition: { en: 'Breaking solid matter in a body part into pieces.', ar: 'تفتيت مادة صلبة داخل جزء من الجسم.' } },
  G: { id: 'fusion', name: { en: 'Fusion', ar: 'إيثاق (دمج مفصل)' }, definition: { en: 'Joining together portions of an articular body part rendering the articular body part immobile.', ar: 'دمج أجزاء المفصل وجعله ثابتاً.' } },
  H: { id: 'insertion', name: { en: 'Insertion', ar: 'إدخال جهاز' }, definition: { en: 'Putting in a nonbiological appliance that monitors, assists, performs, or prevents a physiological function but does not physically take the place of a body part.', ar: 'إدخال جهاز غير حيوي يراقب وظيفة أو يساعدها دون أن يحلّ محلّ جزء.' } },
  J: { id: 'inspection', name: { en: 'Inspection', ar: 'فحص' }, definition: { en: 'Visually and/or manually exploring a body part.', ar: 'استكشاف الجزء بالنظر أو باليد.' } },
  K: { id: 'map', name: { en: 'Map', ar: 'تخطيط' }, definition: { en: 'Locating the route of passage of electrical impulses and/or locating functional areas in a body part.', ar: 'تحديد مسار النبضات الكهربائية أو المناطق الوظيفية.' } },
  L: { id: 'occlusion', name: { en: 'Occlusion', ar: 'إغلاق' }, definition: { en: 'Completely closing an orifice or the lumen of a tubular body part.', ar: 'إغلاق فتحة أو تجويف جزء أنبوبي كلياً.' } },
  M: { id: 'reattachment', name: { en: 'Reattachment', ar: 'إعادة وصل' }, definition: { en: 'Putting back in or on all or a portion of a separated body part to its normal location or other suitable location.', ar: 'إعادة جزء منفصل إلى موضعه.' } },
  N: { id: 'release', name: { en: 'Release', ar: 'تحرير' }, definition: { en: 'Freeing a body part from an abnormal physical constraint by cutting or by the use of force.', ar: 'تحرير الجزء من قيد غير طبيعي بالقطع أو بالقوة.' } },
  P: { id: 'removal', name: { en: 'Removal', ar: 'إزالة جهاز' }, definition: { en: 'Taking out or off a device from a body part.', ar: 'إخراج جهاز من جزء من الجسم.' } },
  Q: { id: 'repair', name: { en: 'Repair', ar: 'إصلاح' }, definition: { en: 'Restoring, to the extent possible, a body part to its normal anatomic structure and function.', ar: 'إعادة الجزء قدر الإمكان إلى بنيته ووظيفته الطبيعيتين.' } },
  R: { id: 'replacement', name: { en: 'Replacement', ar: 'استبدال' }, definition: { en: 'Putting in or on biological or synthetic material that physically takes the place and/or function of all or a portion of a body part.', ar: 'وضع مادة حيوية أو صناعية تحلّ محلّ الجزء أو وظيفته.' } },
  S: { id: 'reposition', name: { en: 'Reposition', ar: 'إعادة تموضع' }, definition: { en: 'Moving to its normal location, or other suitable location, all or a portion of a body part.', ar: 'نقل الجزء إلى موضعه الطبيعي أو موضع مناسب.' } },
  T: { id: 'resection', name: { en: 'Resection', ar: 'استئصال كامل' }, definition: { en: 'Cutting out or off, without replacement, all of a body part.', ar: 'قطع الجزء بكامله دون استبدال.' } },
  U: { id: 'supplement', name: { en: 'Supplement', ar: 'تدعيم' }, definition: { en: 'Putting in or on biological or synthetic material that physically reinforces and/or augments the function of a portion of a body part.', ar: 'وضع مادة تدعم الجزء أو تقوّي وظيفته.' } },
  V: { id: 'restriction', name: { en: 'Restriction', ar: 'تضييق' }, definition: { en: 'Partially closing an orifice or the lumen of a tubular body part.', ar: 'إغلاق جزئي لفتحة أو تجويف جزء أنبوبي.' } },
  W: { id: 'revision', name: { en: 'Revision', ar: 'مراجعة جهاز' }, definition: { en: 'Correcting, to the extent possible, a portion of a malfunctioning device or the position of a displaced device.', ar: 'تصحيح جهاز معطّل أو منزاح.' } },
  X: { id: 'transfer', name: { en: 'Transfer', ar: 'نقل' }, definition: { en: 'Moving, without taking out, all or a portion of a body part to another location to take over the function of all or a portion of a body part.', ar: 'نقل جزء دون فصله ليتولى وظيفة جزء آخر.' } },
  Y: { id: 'transplantation', name: { en: 'Transplantation', ar: 'زرع' }, definition: { en: 'Putting in or on all or a portion of a living body part taken from another individual or animal.', ar: 'زرع جزء حيّ مأخوذ من شخص آخر أو حيوان.' } },
};

export type ApproachCode = 'open' | 'percutaneous' | 'percutaneous_endoscopic' | 'natural' | 'natural_endoscopic' | 'natural_assisted' | 'external';

export const APPROACHES: Record<string, { id: ApproachCode; name: Bilingual }> = {
  '0': { id: 'open', name: { en: 'Open', ar: 'مفتوح' } },
  '3': { id: 'percutaneous', name: { en: 'Percutaneous', ar: 'عبر الجلد' } },
  '4': { id: 'percutaneous_endoscopic', name: { en: 'Percutaneous endoscopic', ar: 'منظاري عبر الجلد' } },
  '7': { id: 'natural', name: { en: 'Via natural or artificial opening', ar: 'عبر فتحة طبيعية أو صناعية' } },
  '8': { id: 'natural_endoscopic', name: { en: 'Via natural or artificial opening, endoscopic', ar: 'منظاري عبر فتحة طبيعية أو صناعية' } },
  F: { id: 'natural_assisted', name: { en: 'Via natural opening with percutaneous endoscopic assistance', ar: 'عبر فتحة طبيعية بمساعدة منظار عبر الجلد' } },
  X: { id: 'external', name: { en: 'External', ar: 'خارجي' } },
};

type Cavity = 'cranium' | 'head' | 'neck' | 'thorax' | 'heart' | 'abdomen' | 'pelvis' | 'limb' | 'surface' | 'vessel';

interface BodySystem {
  name: Bilingual;
  region: AnatomyRegionId;
  cavity: Cavity;
  /** Arteries (2–4) or veins (5–6): percutaneous work goes through the vessels. */
  vascular?: 'artery' | 'vein';
  /** Word that helps find the body part in the atlas. */
  context: string;
}

/** Medical-surgical body systems, by 2nd character. */
export const BODY_SYSTEMS: Record<string, BodySystem> = {
  '0': { name: { en: 'Central nervous system and cranial nerves', ar: 'الجهاز العصبي المركزي والأعصاب القحفية' }, region: 'head', cavity: 'cranium', context: 'brain' },
  '1': { name: { en: 'Peripheral nervous system', ar: 'الجهاز العصبي المحيطي' }, region: 'whole_body', cavity: 'limb', context: 'nerve' },
  '2': { name: { en: 'Heart and great vessels', ar: 'القلب والأوعية الكبرى' }, region: 'heart', cavity: 'heart', vascular: 'artery', context: 'heart' },
  '3': { name: { en: 'Upper arteries', ar: 'الشرايين العلوية' }, region: 'vascular', cavity: 'vessel', vascular: 'artery', context: 'artery' },
  '4': { name: { en: 'Lower arteries', ar: 'الشرايين السفلية' }, region: 'vascular', cavity: 'vessel', vascular: 'artery', context: 'artery' },
  '5': { name: { en: 'Upper veins', ar: 'الأوردة العلوية' }, region: 'vascular', cavity: 'vessel', vascular: 'vein', context: 'vein' },
  '6': { name: { en: 'Lower veins', ar: 'الأوردة السفلية' }, region: 'vascular', cavity: 'vessel', vascular: 'vein', context: 'vein' },
  '7': { name: { en: 'Lymphatic and hemic systems', ar: 'الجهازان اللمفي والدموي' }, region: 'whole_body', cavity: 'surface', context: 'lymph' },
  '8': { name: { en: 'Eye', ar: 'العين' }, region: 'head', cavity: 'head', context: 'eye' },
  '9': { name: { en: 'Ear, nose, sinus', ar: 'الأذن والأنف والجيوب' }, region: 'head', cavity: 'head', context: 'nose' },
  B: { name: { en: 'Respiratory system', ar: 'الجهاز التنفسي' }, region: 'lungs', cavity: 'thorax', context: 'lung' },
  C: { name: { en: 'Mouth and throat', ar: 'الفم والحلق' }, region: 'head', cavity: 'head', context: 'mouth' },
  D: { name: { en: 'Gastrointestinal system', ar: 'الجهاز الهضمي' }, region: 'digestive', cavity: 'abdomen', context: 'intestine' },
  F: { name: { en: 'Hepatobiliary system and pancreas', ar: 'الكبد والقنوات الصفراوية والبنكرياس' }, region: 'abdomen', cavity: 'abdomen', context: 'liver' },
  G: { name: { en: 'Endocrine system', ar: 'جهاز الغدد الصماء' }, region: 'whole_body', cavity: 'neck', context: 'gland' },
  H: { name: { en: 'Skin and breast', ar: 'الجلد والثدي' }, region: 'whole_body', cavity: 'surface', context: 'skin' },
  J: { name: { en: 'Subcutaneous tissue and fascia', ar: 'النسيج تحت الجلد واللفافة' }, region: 'whole_body', cavity: 'surface', context: 'fascia' },
  K: { name: { en: 'Muscles', ar: 'العضلات' }, region: 'whole_body', cavity: 'limb', context: 'muscle' },
  L: { name: { en: 'Tendons', ar: 'الأوتار' }, region: 'whole_body', cavity: 'limb', context: 'tendon' },
  M: { name: { en: 'Bursae and ligaments', ar: 'الأجربة والأربطة' }, region: 'whole_body', cavity: 'limb', context: 'ligament' },
  N: { name: { en: 'Head and facial bones', ar: 'عظام الرأس والوجه' }, region: 'head', cavity: 'head', context: 'bone' },
  P: { name: { en: 'Upper bones', ar: 'العظام العلوية' }, region: 'upper_limb', cavity: 'limb', context: 'bone' },
  Q: { name: { en: 'Lower bones', ar: 'العظام السفلية' }, region: 'lower_limb', cavity: 'limb', context: 'bone' },
  R: { name: { en: 'Upper joints', ar: 'المفاصل العلوية' }, region: 'upper_limb', cavity: 'limb', context: 'joint' },
  S: { name: { en: 'Lower joints', ar: 'المفاصل السفلية' }, region: 'lower_limb', cavity: 'limb', context: 'joint' },
  T: { name: { en: 'Urinary system', ar: 'الجهاز البولي' }, region: 'abdomen', cavity: 'abdomen', context: 'kidney' },
  U: { name: { en: 'Female reproductive system', ar: 'الجهاز التناسلي الأنثوي' }, region: 'pelvis', cavity: 'pelvis', context: 'uterus' },
  V: { name: { en: 'Male reproductive system', ar: 'الجهاز التناسلي الذكري' }, region: 'pelvis', cavity: 'pelvis', context: 'testis' },
  W: { name: { en: 'Anatomical regions, general', ar: 'مناطق تشريحية عامة' }, region: 'whole_body', cavity: 'abdomen', context: 'cavity' },
  X: { name: { en: 'Anatomical regions, upper extremities', ar: 'مناطق الطرف العلوي' }, region: 'upper_limb', cavity: 'limb', context: 'arm' },
  Y: { name: { en: 'Anatomical regions, lower extremities', ar: 'مناطق الطرف السفلي' }, region: 'lower_limb', cavity: 'limb', context: 'leg' },
};

// ---- Plan ----

/** What the surgeon has to do with the mouse for a step to count as done. */
export type SimGoal =
  | 'position' // camera on the operative field
  | 'incise' // draw an incision on the body wall over the target
  | 'retract' // open the incision
  | 'port' // place access ports on the body wall
  | 'puncture' // needle into the access vessel or towards the target
  | 'navigate' // guidewire and catheter to the target
  | 'scope' // pass the endoscope through the natural opening
  | 'dissect' // free the target from its surroundings
  | 'clip' // clip or ligate the target's vessels
  | 'divide' // cut what was clipped, or the target itself
  | 'remove' // take the specimen out
  | 'energy' // destroy or seal with energy
  | 'drain' // let fluid out
  | 'device' // place, adjust or take out a device
  | 'suture' // repair or anastomose
  | 'inspect' // look at the target
  | 'close'; // close the wound or ports

/** Which structure a goal acts on. */
export type SimOn = 'field' | 'wall' | 'incision' | 'access' | 'target' | 'supply';

export interface SimStep {
  id: string;
  title: Bilingual;
  goal: SimGoal;
  on: SimOn;
  /** Instruments that do it (registry ids); the first is the default. */
  tools: string[];
  /** What the step is for, for clinicians and students. */
  objective: Bilingual;
  /** The general principle behind the step (not instructions for a particular patient). */
  explain: Bilingual;
  /** Plain language, for explaining to a patient. */
  patient: Bilingual;
}

export type TargetMatch = 'exact' | 'approximate' | 'none';

export interface ComposedProcedure {
  code: string;
  title: string;
  operation: { id: OperationId; name: Bilingual; definition: Bilingual };
  approach: { id: ApproachCode; name: Bilingual };
  system: { code: string; name: Bilingual };
  route: AccessRoute;
  /** Device named in the title ("with Drug-eluting Intraluminal Device"), if any. */
  device: string | null;
  target: {
    label: string;
    side: 'left' | 'right' | '';
    match: TargetMatch;
    /** Atlas structures that stand for the body part. */
    structures: StructureIndexEntry[];
  };
  region: AnatomyRegionId;
  steps: SimStep[];
  /** Every instrument the steps use, in order of first use. */
  tray: string[];
}

export type AccessRoute =
  | 'laparotomy' | 'sternotomy' | 'thoracotomy' | 'craniotomy' | 'open_incision'
  | 'endovascular' | 'needle'
  | 'laparoscopic' | 'thoracoscopic' | 'arthroscopic' | 'endoscopic_ports'
  | 'oral' | 'anal' | 'urethral' | 'vaginal' | 'nasal' | 'ear'
  | 'external';

const ROUTES: Record<AccessRoute, Bilingual> = {
  laparotomy: { en: 'Laparotomy', ar: 'فتح البطن' },
  sternotomy: { en: 'Median sternotomy', ar: 'شق القص الناصف' },
  thoracotomy: { en: 'Thoracotomy', ar: 'فتح الصدر' },
  craniotomy: { en: 'Craniotomy', ar: 'فتح الجمجمة' },
  open_incision: { en: 'Incision over the target', ar: 'شق فوق الموضع' },
  endovascular: { en: 'Endovascular, through a puncture of the femoral vessel', ar: 'داخل الأوعية عبر ثقب الوعاء الفخذي' },
  needle: { en: 'Needle through the skin under imaging', ar: 'إبرة عبر الجلد بتوجيه التصوير' },
  laparoscopic: { en: 'Laparoscopic ports', ar: 'منافذ تنظير البطن' },
  thoracoscopic: { en: 'Thoracoscopic ports', ar: 'منافذ تنظير الصدر' },
  arthroscopic: { en: 'Arthroscopic portals', ar: 'مداخل تنظير المفصل' },
  endoscopic_ports: { en: 'Endoscopic ports', ar: 'منافذ منظارية' },
  oral: { en: 'Endoscope through the mouth', ar: 'منظار عبر الفم' },
  anal: { en: 'Endoscope through the anus', ar: 'منظار عبر الشرج' },
  urethral: { en: 'Endoscope through the urethra', ar: 'منظار عبر الإحليل' },
  vaginal: { en: 'Through the vagina', ar: 'عبر المهبل' },
  nasal: { en: 'Endoscope through the nose', ar: 'منظار عبر الأنف' },
  ear: { en: 'Through the ear canal', ar: 'عبر قناة الأذن' },
  external: { en: 'On the body surface', ar: 'على سطح الجسم' },
};
export const routeName = (r: AccessRoute): Bilingual => ROUTES[r];

const UPPER_GI = /esophag|stomach|duoden|jejun|pylor|cardia/i;

function accessRoute(approach: ApproachCode, sysCode: string, sys: BodySystem, label: string): AccessRoute {
  const natural = approach === 'natural' || approach === 'natural_endoscopic' || approach === 'natural_assisted';
  if (approach === 'external') return 'external';
  if (natural) {
    if (sysCode === 'D') return UPPER_GI.test(label) ? 'oral' : 'anal';
    if (sysCode === 'T' || sysCode === 'V') return 'urethral';
    if (sysCode === 'U') return 'vaginal';
    if (sysCode === '9') return /ear|tympan|ossicle|cochlea|vestib/i.test(label) ? 'ear' : 'nasal';
    return 'oral';
  }
  if (approach === 'percutaneous') return sys.vascular ? 'endovascular' : 'needle';
  if (approach === 'percutaneous_endoscopic') {
    if (sys.cavity === 'abdomen' || sys.cavity === 'pelvis') return 'laparoscopic';
    if (sys.cavity === 'thorax' || sys.cavity === 'heart') return 'thoracoscopic';
    if (sysCode === 'R' || sysCode === 'S') return 'arthroscopic';
    return 'endoscopic_ports';
  }
  // Open
  if (sys.cavity === 'abdomen' || sys.cavity === 'pelvis') return 'laparotomy';
  if (sys.cavity === 'heart') return 'sternotomy';
  if (sys.cavity === 'thorax') return 'thoracotomy';
  if (sys.cavity === 'cranium') return 'craniotomy';
  return 'open_incision';
}

type StepCore = Omit<SimStep, 'objective' | 'explain' | 'patient'>;
const S = (id: string, en: string, ar: string, goal: SimGoal, on: SimOn, tools: string[]): StepCore => ({ id, title: { en, ar }, goal, on, tools: [...new Set(tools)] });

type Teach = [objective: Bilingual, explain: Bilingual, patient: Bilingual];
const L = (en: string, ar: string): Bilingual => ({ en, ar });

/** General teaching text for a step, by what it does; `en`/`ar` name the target. */
function teach(step: StepCore, en: string, ar: string): Teach {
  const { goal, on } = step;
  switch (goal) {
    case 'position':
      return [L('Position the patient and prepare the field', 'وضع المريض وتجهيز منطقة العمل'), L('Position, skin preparation and draping give access and keep the field clean.', 'الوضعية وتطهير الجلد والتغطية تتيح الوصول وتحفظ المنطقة نظيفة.'), L('You are positioned comfortably and the skin is cleaned.', 'توضع في وضعية مناسبة ويُنظَّف الجلد.')];
    case 'incise':
      return [L(`Open the wall over the ${en}`, `فتح الجدار فوق ${ar}`), L('The incision is placed over the target and carried through skin, fat, fascia and muscle; its line and length depend on the approach.', 'يوضع الشق فوق الموضع ويمر عبر الجلد والدهن واللفافة والعضل؛ يتحدد اتجاهه وطوله حسب المدخل.'), L(`The surgeon makes a cut in the skin to reach the ${en}.`, `يُجري الجرّاح شقاً في الجلد للوصول إلى ${ar}.`)];
    case 'retract':
      return [L('Hold the wound open', 'إبقاء الجرح مفتوحاً'), L('Retractors hold the wound edges apart; good exposure is what makes the next steps safe.', 'تُبعد المباعدات حواف الجرح؛ الرؤية الجيدة هي ما يجعل الخطوات التالية آمنة.'), L('The edges of the cut are held open so the surgeon can see.', 'تُمسَك حواف الشق مفتوحة ليرى الجرّاح.')];
    case 'port':
      return [L('Place the camera port and working ports', 'وضع منفذ الكاميرا ومنافذ العمل'), L('The camera port goes first and the working ports are placed under vision, away from the vessels of the wall.', 'يوضع منفذ الكاميرا أولاً ثم منافذ العمل تحت الرؤية بعيداً عن أوعية الجدار.'), L('Small tubes go through tiny cuts; a camera and thin instruments pass through them.', 'تُدخَل أنابيب صغيرة عبر شقوق صغيرة جداً، وتمر منها كاميرا وأدوات رفيعة.')];
    case 'puncture':
      if (on === 'access')
        return [L('Enter the access vessel', 'الدخول إلى الوعاء'), L('A needle enters the access vessel and a sheath keeps the entry open for wires and catheters.', 'تدخل إبرة إلى الوعاء ويُبقي الغمد المدخل مفتوحاً للأسلاك والقثاطر.'), L('A thin tube is placed in a blood vessel, usually at the groin or the wrist.', 'يوضع أنبوب رفيع في وعاء دموي، عادة في أعلى الفخذ أو الرسغ.')];
      if (on === 'wall')
        return [L('Make room to work', 'تهيئة مساحة للعمل'), L('Gas passed through a needle lifts the wall away from the organs and makes the working space.', 'يرفع الغاز المار عبر الإبرة الجدار بعيداً عن الأعضاء فتتكوّن مساحة العمل.'), L('The belly is gently filled with gas so there is room to work.', 'يُملأ البطن بالغاز بلطف لتتوفر مساحة للعمل.')];
      return [L(`Guide the needle to the ${en}`, `توجيه الإبرة إلى ${ar}`), L('The needle tip is guided to the target, usually under imaging.', 'تُوجَّه الإبرة إلى الموضع، عادة بمساعدة التصوير.'), L(`A thin needle is guided to the ${en}.`, `تُوجَّه إبرة رفيعة إلى ${ar}.`)];
    case 'navigate':
      return [L(`Bring the wire and catheter to the ${en}`, `إيصال السلك والقثطار إلى ${ar}`), L('A soft guidewire leads and the catheter follows over it, under X-ray guidance.', 'يتقدم سلك موجّه لين ويتبعه القثطار فوقه، بمساعدة الأشعة.'), L(`A thin wire and tube are steered inside the blood vessels to the ${en}.`, `يُوجَّه سلك وأنبوب رفيعان داخل الأوعية حتى ${ar}.`)];
    case 'scope':
      return [L(`Reach the ${en} with the scope`, `الوصول إلى ${ar} بالمنظار`), L('The endoscope passes through a natural opening and the target is seen on the screen.', 'يمر المنظار عبر فتحة طبيعية ويُرى الموضع على الشاشة.'), L('A thin camera goes in through a natural opening, with no cut in the skin.', 'تدخل كاميرا رفيعة عبر فتحة طبيعية دون شق في الجلد.')];
    case 'dissect':
      return [L(`Expose the ${en} and free it`, `كشف ${ar} وتحريره`), L('Dissection follows tissue planes; the structures to protect are identified before anything is divided.', 'يتبع التسليخ المستويات النسيجية؛ تُحدَّد البنى الواجب حمايتها قبل قطع أي شيء.'), L(`The surgeon gently frees the ${en} from the tissue around it.`, `يحرر الجرّاح ${ar} برفق من النسيج المحيط.`)];
    case 'clip':
      return on === 'supply'
        ? [L(`Control the vessels of the ${en}`, `السيطرة على أوعية ${ar}`), L('Vessels are clipped or tied before they are divided, so that dividing them does not bleed.', 'تُغلق الأوعية بالمشابك أو الربط قبل قطعها كي لا تنزف.'), L('Small blood vessels are closed off so that there is little bleeding.', 'تُغلق الأوعية الصغيرة كي يكون النزف قليلاً.')]
        : [L(`Close the ${en}`, `إغلاق ${ar}`), L('Clips, ties or a device narrow or close the structure.', 'تُضيّق البنية أو تُغلق بالمشابك أو الربط أو بجهاز.'), L(`The ${en} is closed off.`, `يُغلق ${ar}.`)];
    case 'divide':
      if (on === 'wall') return [L('Divide the bone to open the cavity', 'شق العظم لفتح التجويف'), L('The bone is divided with a saw along its line, protecting what lies beneath.', 'يُشق العظم بالمنشار على امتداده مع حماية ما تحته.'), L('The bone is opened carefully so the surgeon can reach inside.', 'يُفتح العظم بعناية ليصل الجرّاح إلى الداخل.')];
      if (on === 'supply') return [L(`Release the ${en}`, `تحرير ${ar}`), L('The tissue that constrains the structure is divided and the structure itself is kept intact.', 'يُقطع النسيج الضاغط مع الحفاظ على البنية نفسها سليمة.'), L(`Tight tissue pressing on the ${en} is cut to release it.`, `يُقطع النسيج المشدود الضاغط على ${ar} لتحريره.`)];
      return [L(`Divide the ${en}`, `قطع ${ar}`), L('Division comes after control of the vessels; the cut edges are then checked for bleeding.', 'يأتي القطع بعد السيطرة على الأوعية، ثم تُفحص الحواف بحثاً عن نزف.'), L(`The surgeon cuts the ${en} where planned.`, `يقطع الجرّاح ${ar} حيث خُطّط.`)];
    case 'remove':
      return [L('Take the specimen out', 'إخراج العيّنة'), L('The specimen comes out whole, often in a retrieval bag, and may be sent for examination.', 'تخرج العيّنة كاملة، غالباً في كيس استخراج، وقد تُرسل للفحص.'), L('The removed part is taken out of the body.', 'يُخرج الجزء المستأصل من الجسم.')];
    case 'energy':
      return [L(`Treat the ${en} with energy`, `معالجة ${ar} بالطاقة`), L('Heat, cold or another form of energy destroys or seals tissue in a controlled zone.', 'تُتلف الحرارة أو البرودة أو طاقة أخرى النسيج أو تختمه في منطقة محددة.'), L(`Energy is used to treat the ${en} without cutting it out.`, `تُستخدم الطاقة لمعالجة ${ar} دون استئصاله.`)];
    case 'drain':
      return [L(`Drain the ${en}`, `تصريف ${ar}`), L('Fluid is let out, and a drain may be left so it does not collect again.', 'يُصرَّف السائل وقد يُترك أنبوب تصريف كي لا يتجمع ثانية.'), L('Fluid is let out through a small tube.', 'يُصرَّف السائل عبر أنبوب صغير.')];
    case 'device':
      return [L(step.title.en, step.title.ar), L('The device is positioned and its position is checked before going on.', 'يوضع الجهاز ويُتحقق من موضعه قبل المتابعة.'), L(`A medical device is placed or adjusted in the ${en}.`, `يوضع جهاز طبي أو يُعدَّل في ${ar}.`)];
    case 'suture':
      return [L(`Repair the ${en}`, `إصلاح ${ar}`), L('Stitches bring the tissue edges together without tension so that they heal.', 'تقرّب الغرز حواف النسيج دون شد لتلتئم.'), L(`The ${en} is stitched.`, `يُخاط ${ar}.`)];
    case 'inspect':
      return [L(`Examine the ${en}`, `فحص ${ar}`), L('The target is examined and findings or samples are recorded.', 'يُفحص الموضع وتُسجَّل الموجودات أو العيّنات.'), L(`The surgeon looks carefully at the ${en}.`, `ينظر الجرّاح بعناية إلى ${ar}.`)];
    case 'close':
      return on === 'access'
        ? [L('Close the access point', 'إغلاق موضع الدخول'), L('The sheath or needle comes out and the entry is closed or pressed until it stops bleeding.', 'يُسحب الغمد أو الإبرة ويُغلق المدخل أو يُضغط عليه حتى يتوقف النزف.'), L('The tube comes out and the small entry point is pressed so it does not bleed.', 'يُسحب الأنبوب ويُضغط على موضع الدخول الصغير كي لا ينزف.')]
        : [L('Close the wound layer by layer', 'إغلاق الجرح طبقة طبقة'), L('Bleeding is checked first; then the wall is closed layer by layer.', 'يُتحقق من عدم وجود نزف أولاً ثم يُغلق الجدار طبقة طبقة.'), L('The cut is closed with stitches or clips.', 'يُغلق الشق بالغرز أو المشابك.')];
  }
}

function accessSteps(route: AccessRoute, t: string): StepCore[] {
  switch (route) {
    case 'laparotomy':
      return [S('incise', 'Midline or targeted abdominal incision', 'شق في جدار البطن', 'incise', 'wall', ['scalpel', 'electrosurgery']), S('retract', 'Open the abdomen and place retractors', 'فتح البطن ووضع المباعدات', 'retract', 'incision', ['self_retractor', 'hand_retractor'])];
    case 'sternotomy':
      return [S('incise', 'Skin incision over the sternum', 'شق الجلد فوق القص', 'incise', 'wall', ['scalpel', 'electrosurgery']), S('saw', 'Divide the sternum', 'شق عظم القص', 'divide', 'wall', ['sternal_saw']), S('retract', 'Spread the sternum and open the pericardium', 'إبعاد القص وفتح التامور', 'retract', 'incision', ['sternal_retractor'])];
    case 'thoracotomy':
      return [S('incise', 'Incision along the rib space', 'شق على امتداد المسافة الضلعية', 'incise', 'wall', ['scalpel', 'electrosurgery']), S('retract', 'Spread the ribs', 'إبعاد الأضلاع', 'retract', 'incision', ['rib_spreader'])];
    case 'craniotomy':
      return [S('incise', 'Scalp incision', 'شق فروة الرأس', 'incise', 'wall', ['scalpel']), S('bone', 'Burr holes and bone flap', 'ثقوب الجمجمة ورفع الشريحة العظمية', 'divide', 'wall', ['cranial_drill']), S('retract', 'Open the dura', 'فتح الأم الجافية', 'retract', 'incision', ['dissecting_forceps', 'surgical_scissors'])];
    case 'open_incision':
      return [S('incise', `Incision over the ${t}`, `شق فوق ${t}`, 'incise', 'wall', ['scalpel', 'electrosurgery']), S('retract', 'Retract the wound edges', 'إبعاد حواف الجرح', 'retract', 'incision', ['hand_retractor'])];
    case 'endovascular':
      return [S('puncture', 'Puncture the femoral vessel and place a sheath', 'ثقب الوعاء الفخذي ووضع الغمد', 'puncture', 'access', ['access_needle', 'vascular_sheath']), S('navigate', `Guidewire and catheter to the ${t}`, `السلك الموجه والقثطار حتى ${t}`, 'navigate', 'target', ['guidewire', 'catheter'])];
    case 'needle':
      return [S('puncture', `Needle through the skin to the ${t}`, `إبرة عبر الجلد حتى ${t}`, 'puncture', 'target', ['biopsy_needle'])];
    case 'laparoscopic':
      return [S('insufflate', 'Insufflate the abdomen', 'نفخ البطن', 'puncture', 'wall', ['veress_needle', 'insufflator']), S('ports', 'Place the camera port and working ports', 'وضع منفذ الكاميرا ومنافذ العمل', 'port', 'wall', ['trocar', 'laparoscope'])];
    case 'thoracoscopic':
      return [S('ports', 'Place thoracoscopic ports between the ribs', 'وضع منافذ تنظير الصدر بين الأضلاع', 'port', 'wall', ['trocar', 'thoracoscope'])];
    case 'arthroscopic':
      return [S('ports', 'Make the arthroscopic portals', 'إحداث مداخل تنظير المفصل', 'port', 'wall', ['scalpel', 'arthroscope'])];
    case 'endoscopic_ports':
      return [S('ports', 'Place the endoscopic ports', 'وضع المنافذ المنظارية', 'port', 'wall', ['trocar', 'endoscope'])];
    case 'oral':
    case 'anal':
    case 'urethral':
    case 'vaginal':
    case 'nasal':
    case 'ear':
      return [S('scope', `Pass the scope to the ${t}`, `إدخال المنظار حتى ${t}`, 'scope', 'target', [route === 'urethral' ? 'cystoscope' : 'endoscope'])];
    case 'external':
      return [S('position', `Expose the ${t}`, `كشف ${t}`, 'position', 'field', [])];
  }
}

/** Tools that act inside the field, by route: open, minimal-access or endoluminal. */
function kit(route: AccessRoute) {
  const lap = route === 'laparoscopic' || route === 'thoracoscopic' || route === 'endoscopic_ports' || route === 'arthroscopic';
  const lumen = route === 'endovascular' || ['oral', 'anal', 'urethral', 'vaginal', 'nasal', 'ear'].includes(route);
  return {
    lap,
    lumen,
    grasp: lap ? 'lap_grasper' : 'dissecting_forceps',
    dissect: lap ? 'maryland_dissector' : 'dissecting_forceps',
    energy: lap ? 'hook_diathermy' : 'electrosurgery',
    clip: lap ? 'clip_applier' : 'ligature',
    cut: lap ? 'lap_scissors' : 'surgical_scissors',
    suture: lap ? 'lap_needle_driver' : 'needle_holder',
    remove: lap ? 'retrieval_bag' : 'dissecting_forceps',
  };
}

function actionSteps(op: OperationId, route: AccessRoute, t: string, device: string | null): StepCore[] {
  const k = kit(route);
  const dev = device ?? 'device';
  const deviceTool = device ? deviceInstrument(device) : 'implant_generic';
  if (k.lumen && route === 'endovascular') {
    switch (op) {
      case 'dilation':
        return [S('balloon', `Inflate the balloon across the narrowing in the ${t}`, `نفخ البالون عبر التضيق في ${t}`, 'device', 'target', ['balloon_catheter']), ...(device ? [S('stent', `Deploy the ${dev}`, `نشر ${dev}`, 'device', 'target', ['stent'])] : [])];
      case 'occlusion':
      case 'restriction':
        return [S('embolise', `Close the ${t} from inside`, `إغلاق ${t} من الداخل`, 'device', 'target', ['embolisation_coil'])];
      case 'extirpation':
      case 'fragmentation':
        return [S('clear', `Remove the clot or matter from the ${t}`, `إزالة الخثرة من ${t}`, 'device', 'target', ['thrombectomy_catheter'])];
      case 'destruction':
        return [S('ablate', `Ablate the ${t}`, `كيّ ${t} من الداخل`, 'energy', 'target', ['ablation_catheter'])];
      case 'inspection':
      case 'map':
        return [S('image', `Image and record the ${t}`, `تصوير ${t} وتسجيله`, 'inspect', 'target', ['catheter'])];
      default:
        return [S('device', `Place the ${dev} in the ${t}`, `وضع ${dev} في ${t}`, 'device', 'target', [device ? deviceTool : 'catheter'])];
    }
  }
  const expose = S('dissect', `Expose and free the ${t}`, `كشف ${t} وتحريره`, 'dissect', 'target', [k.dissect, k.energy, k.grasp]);
  switch (op) {
    case 'resection':
    case 'excision':
    case 'detachment':
    case 'transplantation':
      return [
        expose,
        S('clip', `Control the vessels of the ${t}`, `السيطرة على أوعية ${t}`, 'clip', 'supply', [k.clip]),
        S('divide', `Divide and free the ${op === 'excision' ? `part of the ${t}` : t}`, `قطع ${t} وتحريره`, 'divide', 'target', [k.cut, k.energy]),
        S('remove', op === 'transplantation' ? `Place the donor ${t} and join its vessels` : 'Take the specimen out', op === 'transplantation' ? `وضع ${t} المتبرَّع به ووصل أوعيته` : 'إخراج العيّنة', op === 'transplantation' ? 'suture' : 'remove', 'target', op === 'transplantation' ? [k.suture] : [k.remove]),
      ];
    case 'bypass':
      return [expose, S('conduit', 'Prepare the conduit', 'تحضير المجرى البديل', 'device', 'target', [device ? deviceTool : 'vascular_clamp']), S('anastomose', `Join the conduit to the ${t}`, `وصل المجرى البديل بـ${t}`, 'suture', 'target', [k.suture])];
    case 'dilation':
      return [expose, S('dilate', `Dilate the ${t}`, `توسيع ${t}`, 'device', 'target', [device ? deviceTool : 'dilator'])];
    case 'occlusion':
    case 'restriction':
      return [expose, S('occlude', `${op === 'occlusion' ? 'Close' : 'Narrow'} the ${t}`, `${op === 'occlusion' ? 'إغلاق' : 'تضييق'} ${t}`, 'clip', 'target', [device ? deviceTool : k.clip])];
    case 'release':
      return [expose, S('release', `Divide the tissue that constrains the ${t}, keeping the ${t} intact`, `قطع النسيج الضاغط على ${t} مع الحفاظ عليه`, 'divide', 'supply', [k.cut])];
    case 'division':
      return [expose, S('divide', `Divide the ${t}`, `شطر ${t}`, 'divide', 'target', [k.cut, k.energy])];
    case 'drainage':
      return [S('drain', `Drain the ${t}`, `تصريف ${t}`, 'drain', 'target', ['drain', 'suction_irrigation'])];
    case 'extirpation':
      return [expose, S('extract', `Take the solid matter out of the ${t}`, `إخراج المادة الصلبة من ${t}`, 'remove', 'target', [k.grasp])];
    case 'fragmentation':
      return [S('fragment', `Break up the stone or matter in the ${t}`, `تفتيت الحصاة داخل ${t}`, 'energy', 'target', ['lithotripter'])];
    case 'destruction':
      return [expose, S('ablate', `Destroy the ${t} tissue with energy`, `إتلاف نسيج ${t} بالطاقة`, 'energy', 'target', ['ablation_probe', k.energy])];
    case 'extraction':
      return [expose, S('extract', `Pull out the ${t}`, `نزع ${t}`, 'remove', 'target', [k.grasp])];
    case 'insertion':
    case 'change':
      return [expose, S('device', `Place the ${dev} in the ${t}`, `وضع ${dev} في ${t}`, 'device', 'target', [deviceTool])];
    case 'removal':
      return [expose, S('device', `Take the ${dev} out of the ${t}`, `إخراج ${dev} من ${t}`, 'device', 'target', [k.grasp])];
    case 'revision':
      return [expose, S('device', `Correct the ${dev} in the ${t}`, `تصحيح ${dev} في ${t}`, 'device', 'target', [k.grasp])];
    case 'replacement':
      return [expose, S('remove', `Remove the diseased ${t}`, `إزالة ${t} المصاب`, 'divide', 'target', [k.cut, 'oscillating_saw']), S('device', `Fit the ${dev}`, `تركيب ${dev}`, 'device', 'target', [deviceTool])];
    case 'supplement':
      return [expose, S('device', `Reinforce the ${t} with the ${dev}`, `تدعيم ${t} بـ${dev}`, 'device', 'target', [deviceTool]), S('suture', 'Fix it in place', 'تثبيته في مكانه', 'suture', 'target', [k.suture])];
    case 'repair':
    case 'reattachment':
    case 'creation':
    case 'alteration':
      return [expose, S('suture', `${op === 'reattachment' ? 'Reattach' : 'Repair'} the ${t}`, `${op === 'reattachment' ? 'إعادة وصل' : 'إصلاح'} ${t}`, 'suture', 'target', [k.suture])];
    case 'reposition':
    case 'transfer':
      return [expose, S('move', `Move the ${t} to its new place`, `نقل ${t} إلى موضعه`, 'device', 'target', [k.grasp]), S('fix', 'Fix it in place', 'تثبيته', 'suture', 'target', [device ? deviceTool : k.suture])];
    case 'fusion':
      return [expose, S('prepare', 'Prepare the joint surfaces', 'تحضير سطوح المفصل', 'divide', 'target', ['bone_drill']), S('fix', `Fix the joint with the ${dev}`, `تثبيت المفصل بـ${dev}`, 'device', 'target', [device ? deviceTool : 'screws_plates'])];
    case 'control':
      return [S('find', 'Find the bleeding point', 'تحديد موضع النزف', 'inspect', 'target', ['suction_irrigation']), S('stop', 'Stop the bleeding', 'إيقاف النزف', 'clip', 'target', [k.energy, k.clip, k.suture])];
    case 'inspection':
    case 'map':
      return [S('inspect', `${op === 'map' ? 'Map' : 'Inspect'} the ${t}`, `${op === 'map' ? 'تخطيط' : 'فحص'} ${t}`, 'inspect', 'target', op === 'map' ? ['mapping_electrode'] : [])];
  }
}

function closeSteps(route: AccessRoute): StepCore[] {
  switch (route) {
    case 'laparotomy':
    case 'sternotomy':
    case 'thoracotomy':
    case 'craniotomy':
    case 'open_incision':
      return [S('close', 'Close the wound in layers', 'إغلاق الجرح طبقة طبقة', 'close', 'incision', ['needle_holder', route === 'sternotomy' ? 'sternal_wires' : 'sutures'])];
    case 'laparoscopic':
    case 'thoracoscopic':
    case 'arthroscopic':
    case 'endoscopic_ports':
      return [S('close', 'Remove the ports and close them', 'إزالة المنافذ وإغلاقها', 'close', 'incision', ['needle_holder', 'sutures'])];
    case 'endovascular':
      return [S('close', 'Remove the sheath and press on the puncture', 'إزالة الغمد والضغط على موضع الثقب', 'close', 'access', ['closure_device'])];
    case 'needle':
      return [S('close', 'Withdraw the needle', 'سحب الإبرة', 'close', 'access', [])];
    default:
      return [];
  }
}

/** Instrument for a device named in a code title. */
export function deviceInstrument(device: string): string {
  const d = device.toLowerCase();
  if (/intraluminal|stent/.test(d)) return 'stent';
  if (/autologous (arterial|venous)|tissue substitute|graft/.test(d)) return 'vascular_graft';
  if (/synthetic substitute|prosthe|joint/.test(d)) return 'prosthesis';
  if (/pacemaker|defibrillator|cardiac lead|lead/.test(d)) return 'cardiac_lead';
  if (/neurostimulator|stimulator/.test(d)) return 'neurostimulator';
  if (/monitoring|infusion|vascular access|catheter/.test(d)) return 'catheter';
  if (/internal fixation|external fixation|plate|screw|rod|spacer/.test(d)) return 'screws_plates';
  if (/drainage device/.test(d)) return 'drain';
  if (/extraluminal|clip|band/.test(d)) return 'clip_applier';
  if (/radioactive/.test(d)) return 'implant_generic';
  return 'implant_generic';
}

// ---- Target ----

const SIDE_WORD = /\b(left|right|bilateral)\b/gi;
const COUNT_QUALIFIER = /^(one|two|three|four or more)\b.*$/i;

/** Ways to say a body part as the atlas does: "Kidney Pelvis, Left" → "renal pelvis". */
export function targetTerms(label: string): string[] {
  const parts = label.split(',').map((s) => s.replace(SIDE_WORD, '').trim()).filter((s) => s && !COUNT_QUALIFIER.test(s));
  const head = parts[0] ?? '';
  const terms = new Set<string>();
  if (parts.length > 1) terms.add(`${parts.slice(1).join(' ')} ${head}`.trim());
  terms.add(head);
  const syn: Array<[RegExp, string]> = [
    [/^kidney pelvis$/i, 'renal pelvis'],
    [/^kidneys?$/i, 'kidney'],
    [/^large intestine$/i, 'colon'],
    [/^small intestine$/i, 'jejunum'],
    [/^esophagus$/i, 'oesophagus'],
    [/^thoracic aorta$/i, 'thoracic aorta'],
    [/^abdominal aorta$/i, 'abdominal aorta'],
    [/^coronary artery$/i, 'coronary artery'],
    [/^internal mammary artery$/i, 'internal thoracic artery'],
    [/^ventricle$/i, 'ventricle'],
    [/^bladder$/i, 'urinary bladder'],
    [/^breast$/i, 'mammary gland'],
    [/^fallopian tube$/i, 'uterine tube'],
    [/^tonsils$/i, 'palatine tonsil'],
  ];
  for (const t of [...terms]) for (const [re, to] of syn) if (re.test(t)) terms.add(to);
  return [...terms].filter((t) => t.length > 2);
}

/** Atlas structures for the body part: the catalogue's exact link, else a name match. */
export function findTarget(
  label: string,
  side: string,
  exact: string[],
  entries: StructureIndexEntry[],
  context: string
): { match: TargetMatch; structures: StructureIndexEntry[] } {
  const want = side === 'left' || side === 'right' ? side : '';
  if (exact.length) {
    const names = new Set(exact);
    const hit = entries.filter((e) => names.has(e.nameEn) && (!want || !e.side || e.side === want));
    if (hit.length) return { match: 'exact', structures: hit };
  }
  const head = label.split(',')[0].replace(SIDE_WORD, '').replace(/\s+/g, ' ').trim();
  const eq = new Set(equivalentNames(head, new Set(entries.map((e) => e.nameEn))));
  if (eq.size) {
    const hit = entries.filter((e) => eq.has(e.nameEn) && (!want || !e.side || e.side === want));
    if (hit.length) return { match: 'approximate', structures: hit };
  }
  for (const term of targetTerms(label)) {
    const hit = matchTerm(term, want, entries, context).filter((e) => e.layer !== 'white_matter');
    if (hit.length) return { match: 'approximate', structures: hit };
  }
  // "Coronary Artery" names no single structure: every structure that contains the phrase.
  const words = targetTerms(label)[0]?.toLowerCase();
  if (words && words.split(' ').length >= 2) {
    const hit = entries.filter((e) => e.nameEn.toLowerCase().includes(words) && (!want || !e.side || e.side === want)).slice(0, 8);
    if (hit.length) return { match: 'approximate', structures: hit };
  }
  return { match: 'none', structures: [] };
}

// ---- Compose ----

const DEVICE_IN_TITLE = /\bwith ([^,]+?)(?:,|$)/i;

/** Medical-surgical codes the composer understands: section 0 with a known operation and approach. */
export function composable(code: string): boolean {
  return code.length === 7 && code[0] === '0' && Boolean(OPERATIONS[code[2]]) && Boolean(APPROACHES[code[4]]) && Boolean(BODY_SYSTEMS[code[1]]);
}

/** Target lookups by body part: a catalogue has about 1,400 body parts for 68,000 codes. */
const targetCache = new WeakMap<StructureIndexEntry[], Map<string, { match: TargetMatch; structures: StructureIndexEntry[] }>>();

export function composeProcedure(entry: PcsEntry, entries: StructureIndexEntry[], regionOf?: (s: StructureIndexEntry) => AnatomyRegionId | null): ComposedProcedure | null {
  const { code } = entry;
  if (!composable(code)) return null;
  const operation = OPERATIONS[code[2]];
  const approach = APPROACHES[code[4]];
  const sys = BODY_SYSTEMS[code[1]];
  const label = entry.bodyPart?.label || entry.title;
  const side = (entry.bodyPart?.side === 'left' || entry.bodyPart?.side === 'right' ? entry.bodyPart.side : '') as 'left' | 'right' | '';
  const deviceMatch = entry.title.match(DEVICE_IN_TITLE);
  const device = deviceMatch && !/approach/i.test(deviceMatch[1]) ? deviceMatch[1].trim() : null;
  let cache = targetCache.get(entries);
  if (!cache) targetCache.set(entries, (cache = new Map()));
  const key = `${code[1]}|${label}|${side}|${(entry.bodyPart?.atlas ?? []).join(';')}`;
  let found = cache.get(key);
  if (!found) cache.set(key, (found = findTarget(label, side, entry.bodyPart?.atlas ?? [], entries, sys.context)));
  const route = accessRoute(approach.id, code[1], sys, label);
  const name = found.structures[0]?.nameEn ?? label;
  const t = name.toLowerCase();
  // English sentences use the name in lower case; Arabic keeps it as the atlas's proper name
  // (there is no reviewed Arabic list of atlas structure names to translate it with).
  const steps: SimStep[] = [...accessSteps(route, t), ...actionSteps(operation.id, route, t, device), ...closeSteps(route)].map((core) => {
    const s = core.title.ar.includes(t) ? { ...core, title: { ...core.title, ar: core.title.ar.split(t).join(name) } } : core;
    const [objective, explain, patient] = teach(s, t, name);
    return { ...s, objective, explain, patient };
  });
  const tray = [...new Set(steps.flatMap((s) => s.tools))];
  const region = (found.structures[0] && regionOf?.(found.structures[0])) || sys.region;
  return {
    code,
    title: entry.title,
    operation,
    approach,
    system: { code: code[1], name: sys.name },
    route,
    device,
    target: { label, side, match: found.match, structures: found.structures },
    region,
    steps,
    tray,
  };
}
