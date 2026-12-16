// Pathology registry (master plan §8): one catalogue for the whole body, so a new condition is
// a new row, not a new implementation. Each condition names its category, the surgical
// environment it opens, the kind of model it needs, and atlas terms for its usual organs
// (matched by name, like case analysis). The lesion parameters keep, for every value, where it
// came from: measured in a report or scan, estimated, or missing. Nothing is filled in by
// default; a missing value stays missing (master plan §15).

import type { Bilingual } from '../types';
import type { EnvironmentId } from '../environments';

export type PathologyCategory =
  | 'neoplastic'
  | 'vascular'
  | 'congenital'
  | 'inflammatory'
  | 'traumatic'
  | 'degenerative'
  | 'obstructive'
  | 'other';

export const PATHOLOGY_CATEGORIES: Record<PathologyCategory, Bilingual> = {
  neoplastic: { en: 'Neoplastic', ar: 'ورمية' },
  vascular: { en: 'Vascular', ar: 'وعائية' },
  congenital: { en: 'Congenital', ar: 'خلقية' },
  inflammatory: { en: 'Inflammatory and infectious', ar: 'التهابية وإنتانية' },
  traumatic: { en: 'Traumatic', ar: 'رضّية' },
  degenerative: { en: 'Degenerative', ar: 'تنكسية' },
  obstructive: { en: 'Obstructive', ar: 'انسدادية' },
  other: { en: 'Other abnormalities', ar: 'تشوهات أخرى' },
};

/** The kind of 3D model a condition needs; each kind is one generator, shared by every condition of that kind. */
export type PathologyModelKind =
  | 'mass' // solid, cystic or mixed lesion inside or on an organ
  | 'vascular-lesion' // aneurysm, malformation, stenosis or occlusion on a parent vessel
  | 'collection' // abscess, haematoma, effusion
  | 'obstruction' // a blocked duct, lumen or vessel and what dilates behind it
  | 'injury' // fracture, laceration, rupture, tear
  | 'degeneration' // diffuse change of a tissue
  | 'malformation'; // abnormal anatomy

export interface PathologyDef {
  id: string;
  name: Bilingual;
  category: PathologyCategory;
  environment: EnvironmentId;
  model: PathologyModelKind;
  /** English atlas terms for the organs it usually involves, for name matching. */
  organs: string[];
}

const P = (id: string, en: string, ar: string, category: PathologyCategory, environment: EnvironmentId, model: PathologyModelKind, organs: string[]): PathologyDef => ({
  id,
  name: { en, ar },
  category,
  environment,
  model,
  organs,
});

/** The starting catalogue (master plan §8.5); it grows by adding rows. */
export const PATHOLOGIES: PathologyDef[] = [
  // Neurosurgery
  P('glioma', 'Glioma', 'ورم دبقي', 'neoplastic', 'neurosurgery', 'mass', ['cerebral hemisphere', 'frontal lobe', 'temporal lobe', 'parietal lobe']),
  P('meningioma', 'Meningioma', 'ورم سحائي', 'neoplastic', 'neurosurgery', 'mass', ['dura mater', 'falx cerebri']),
  P('pituitary-adenoma', 'Pituitary adenoma', 'ورم غدي نخامي', 'neoplastic', 'neurosurgery', 'mass', ['pituitary gland', 'sella turcica']),
  P('vestibular-schwannoma', 'Vestibular schwannoma', 'ورم شفاني دهليزي', 'neoplastic', 'neurosurgery', 'mass', ['vestibulocochlear nerve']),
  P('brain-metastasis', 'Brain metastasis', 'نقيلة دماغية', 'neoplastic', 'neurosurgery', 'mass', ['cerebral hemisphere', 'cerebellum']),
  P('skull-base-tumour', 'Skull base tumour', 'ورم قاعدة الجمجمة', 'neoplastic', 'neurosurgery', 'mass', ['sphenoid bone', 'occipital bone', 'temporal bone']),
  P('spinal-tumour', 'Spinal tumour', 'ورم شوكي', 'neoplastic', 'neurosurgery', 'mass', ['spinal cord', 'vertebra']),
  P('intracranial-aneurysm', 'Intracranial aneurysm', 'أم دم داخل القحف', 'vascular', 'neurosurgery', 'vascular-lesion', ['internal carotid artery', 'middle cerebral artery', 'anterior communicating artery', 'basilar artery']),
  P('cerebral-avm', 'Arteriovenous malformation', 'تشوه شرياني وريدي', 'vascular', 'neurosurgery', 'vascular-lesion', ['cerebral hemisphere']),
  P('cavernous-malformation', 'Cavernous malformation', 'تشوه كهفي', 'vascular', 'neurosurgery', 'vascular-lesion', ['cerebral hemisphere', 'pons']),
  P('cerebral-occlusion', 'Cerebral arterial occlusion', 'انسداد شريان دماغي', 'vascular', 'neurosurgery', 'obstruction', ['middle cerebral artery', 'internal carotid artery']),
  P('hydrocephalus', 'Hydrocephalus', 'استسقاء الرأس', 'obstructive', 'neurosurgery', 'obstruction', ['lateral ventricle', 'third ventricle', 'cerebral aqueduct']),
  P('intracranial-haematoma', 'Intracranial haematoma', 'ورم دموي داخل القحف', 'traumatic', 'neurosurgery', 'collection', ['dura mater', 'cerebral hemisphere']),
  P('neural-tube-defect', 'Neural tube defect', 'عيب الأنبوب العصبي', 'congenital', 'neurosurgery', 'malformation', ['spinal cord', 'vertebra']),
  P('disc-herniation', 'Disc herniation', 'انفتاق القرص بين الفقرات', 'degenerative', 'neurosurgery', 'injury', ['intervertebral disc', 'spinal nerve']),
  P('spinal-stenosis', 'Spinal stenosis', 'تضيق القناة الشوكية', 'degenerative', 'neurosurgery', 'degeneration', ['vertebra', 'spinal cord']),
  // Cardiothoracic
  P('coronary-artery-disease', 'Coronary artery disease', 'داء الشرايين التاجية', 'vascular', 'cardiac', 'vascular-lesion', ['coronary artery', 'anterior interventricular branch']),
  P('aortic-aneurysm', 'Aortic aneurysm', 'أم دم أبهرية', 'vascular', 'vascular', 'vascular-lesion', ['aorta', 'abdominal aorta', 'thoracic aorta']),
  P('aortic-dissection', 'Aortic dissection', 'تسلخ الأبهر', 'vascular', 'cardiac', 'vascular-lesion', ['ascending aorta', 'arch of aorta', 'thoracic aorta']),
  P('valvular-disease', 'Valvular heart disease', 'مرض صمامي قلبي', 'degenerative', 'cardiac', 'degeneration', ['aortic valve', 'mitral valve', 'tricuspid valve', 'pulmonary valve']),
  P('congenital-heart-defect', 'Congenital heart defect', 'عيب قلبي خلقي', 'congenital', 'cardiac', 'malformation', ['interventricular septum', 'interatrial septum']),
  P('lung-tumour', 'Lung tumour', 'ورم رئوي', 'neoplastic', 'thoracic', 'mass', ['lung', 'bronchus']),
  P('pleural-disease', 'Pleural disease', 'مرض الجنبة', 'inflammatory', 'thoracic', 'collection', ['pleura']),
  P('pneumothorax', 'Pneumothorax', 'استرواح الصدر', 'traumatic', 'thoracic', 'collection', ['pleura', 'lung']),
  P('mediastinal-mass', 'Mediastinal mass', 'كتلة منصفية', 'neoplastic', 'thoracic', 'mass', ['thymus', 'mediastinum']),
  // General surgery
  P('appendicitis', 'Appendicitis', 'التهاب الزائدة الدودية', 'inflammatory', 'abdominal', 'collection', ['vermiform appendix', 'caecum']),
  P('cholecystitis', 'Cholecystitis', 'التهاب المرارة', 'inflammatory', 'abdominal', 'degeneration', ['gallbladder']),
  P('gallstones', 'Gallstones', 'حصيات المرارة', 'obstructive', 'abdominal', 'obstruction', ['gallbladder', 'cystic duct', 'common bile duct']),
  P('bowel-obstruction', 'Bowel obstruction', 'انسداد الأمعاء', 'obstructive', 'abdominal', 'obstruction', ['small intestine', 'colon']),
  P('bowel-perforation', 'Bowel perforation', 'انثقاب الأمعاء', 'traumatic', 'abdominal', 'injury', ['small intestine', 'colon', 'stomach']),
  P('colorectal-tumour', 'Colorectal tumour', 'ورم القولون والمستقيم', 'neoplastic', 'abdominal', 'mass', ['colon', 'rectum']),
  P('gastric-tumour', 'Gastric tumour', 'ورم المعدة', 'neoplastic', 'abdominal', 'mass', ['stomach']),
  P('liver-tumour', 'Liver tumour', 'ورم الكبد', 'neoplastic', 'abdominal', 'mass', ['liver']),
  P('pancreatic-tumour', 'Pancreatic tumour', 'ورم البنكرياس', 'neoplastic', 'abdominal', 'mass', ['pancreas', 'pancreatic duct']),
  P('pancreatic-cyst', 'Pancreatic cyst', 'كيسة البنكرياس', 'other', 'abdominal', 'mass', ['pancreas']),
  P('splenic-lesion', 'Splenic lesion', 'آفة الطحال', 'other', 'abdominal', 'mass', ['spleen']),
  P('hernia', 'Hernia', 'فتق', 'other', 'general', 'malformation', ['inguinal canal', 'abdominal wall']),
  P('intra-abdominal-abscess', 'Intra-abdominal abscess', 'خراج داخل البطن', 'inflammatory', 'abdominal', 'collection', ['peritoneum']),
  // Urology
  P('renal-mass', 'Renal mass', 'كتلة كلوية', 'neoplastic', 'urology', 'mass', ['kidney']),
  P('renal-cyst', 'Renal cyst', 'كيسة كلوية', 'other', 'urology', 'mass', ['kidney']),
  P('hydronephrosis', 'Hydronephrosis', 'استسقاء الكلية', 'obstructive', 'urology', 'obstruction', ['kidney', 'renal pelvis', 'ureter']),
  P('ureteral-stone', 'Ureteral stone', 'حصاة الحالب', 'obstructive', 'urology', 'obstruction', ['ureter']),
  P('bladder-tumour', 'Bladder tumour', 'ورم المثانة', 'neoplastic', 'urology', 'mass', ['urinary bladder']),
  P('prostate-enlargement', 'Prostate enlargement', 'تضخم البروستاتا', 'other', 'urology', 'degeneration', ['prostate']),
  P('prostate-tumour', 'Prostate tumour', 'ورم البروستاتا', 'neoplastic', 'urology', 'mass', ['prostate']),
  P('testicular-tumour', 'Testicular tumour', 'ورم الخصية', 'neoplastic', 'urology', 'mass', ['testis']),
  // Orthopaedics
  P('fracture', 'Fracture', 'كسر', 'traumatic', 'orthopaedic', 'injury', ['femur', 'tibia', 'humerus', 'radius']),
  P('osteoarthritis', 'Osteoarthritis', 'الفصال العظمي', 'degenerative', 'orthopaedic', 'degeneration', ['knee joint', 'hip joint', 'articular cartilage']),
  P('bone-tumour', 'Bone tumour', 'ورم عظمي', 'neoplastic', 'orthopaedic', 'mass', ['femur', 'tibia', 'humerus']),
  P('soft-tissue-tumour', 'Soft tissue tumour', 'ورم الأنسجة الرخوة', 'neoplastic', 'orthopaedic', 'mass', ['muscle']),
  P('ligament-tear', 'Ligament tear', 'تمزق الرباط', 'traumatic', 'orthopaedic', 'injury', ['cruciate ligament', 'collateral ligament']),
  P('tendon-rupture', 'Tendon rupture', 'تمزق الوتر', 'traumatic', 'orthopaedic', 'injury', ['calcaneal tendon', 'tendon']),
  // Vascular surgery
  P('peripheral-arterial-disease', 'Peripheral arterial disease', 'داء الشرايين المحيطية', 'vascular', 'vascular', 'obstruction', ['femoral artery', 'popliteal artery', 'iliac artery']),
  P('arterial-stenosis', 'Arterial stenosis', 'تضيق شرياني', 'vascular', 'vascular', 'vascular-lesion', ['carotid artery', 'renal artery', 'femoral artery']),
  P('venous-thrombosis', 'Venous thrombosis', 'خثار وريدي', 'vascular', 'vascular', 'obstruction', ['femoral vein', 'popliteal vein', 'iliac vein']),
  P('venous-insufficiency', 'Venous insufficiency', 'قصور وريدي', 'vascular', 'vascular', 'degeneration', ['great saphenous vein', 'small saphenous vein']),
  P('vascular-malformation', 'Vascular malformation', 'تشوه وعائي', 'congenital', 'vascular', 'vascular-lesion', ['artery', 'vein']),
  P('vascular-trauma', 'Vascular trauma', 'إصابة وعائية', 'traumatic', 'vascular', 'injury', ['artery', 'vein']),
  // Gynaecology
  P('uterine-fibroid', 'Uterine fibroid', 'ورم ليفي رحمي', 'neoplastic', 'gynaecology', 'mass', ['uterus']),
  P('ovarian-cyst', 'Ovarian cyst', 'كيسة المبيض', 'other', 'gynaecology', 'mass', ['ovary']),
  P('ovarian-tumour', 'Ovarian tumour', 'ورم المبيض', 'neoplastic', 'gynaecology', 'mass', ['ovary']),
  P('endometriosis', 'Endometriosis', 'الانتباذ البطاني الرحمي', 'inflammatory', 'gynaecology', 'degeneration', ['ovary', 'uterus', 'peritoneum']),
  P('ectopic-pregnancy', 'Ectopic pregnancy', 'حمل خارج الرحم', 'other', 'gynaecology', 'mass', ['uterine tube']),
  P('uterine-anomaly', 'Uterine anomaly', 'تشوه رحمي', 'congenital', 'gynaecology', 'malformation', ['uterus']),
  P('pelvic-mass', 'Pelvic mass', 'كتلة حوضية', 'neoplastic', 'gynaecology', 'mass', ['ovary', 'uterus']),
  // ENT and ophthalmology
  P('sinus-disease', 'Sinus disease', 'مرض الجيوب الأنفية', 'inflammatory', 'ent', 'degeneration', ['maxillary sinus', 'ethmoidal cells', 'frontal sinus']),
  P('nasal-polyps', 'Nasal polyps', 'سلائل أنفية', 'inflammatory', 'ent', 'mass', ['nasal cavity']),
  P('thyroid-mass', 'Thyroid mass', 'كتلة درقية', 'neoplastic', 'ent', 'mass', ['thyroid gland']),
  P('head-neck-tumour', 'Head and neck tumour', 'ورم الرأس والعنق', 'neoplastic', 'ent', 'mass', ['larynx', 'pharynx', 'tongue']),
  P('orbital-mass', 'Orbital mass', 'كتلة محجرية', 'neoplastic', 'ophthalmic', 'mass', ['orbit', 'eyeball']),
  P('retinal-disorder', 'Retinal disorder', 'اضطراب الشبكية', 'degenerative', 'ophthalmic', 'degeneration', ['retina']),
  P('cataract', 'Cataract', 'الساد', 'degenerative', 'ophthalmic', 'degeneration', ['lens']),
];

export const PATHOLOGIES_BY_ID = new Map(PATHOLOGIES.map((p) => [p.id, p]));

// ---- Lesion parameters (master plan §8.2 C) ----

/** Where a value came from. Histopathology describes tissue, not 3D geometry (master plan §8.3). */
export type ParameterSource = 'radiology' | 'imaging' | 'histopathology' | 'operative';

/** A value as the clinical sources give it: measured, estimated (and from what), or missing. */
export type Sourced<T> =
  | { status: 'measured'; value: T; source: ParameterSource; quote?: string }
  | { status: 'estimated'; value: T; basis: string }
  | { status: 'missing' };

export interface LesionParameters {
  pathologyId: string;
  /** Atlas structure the lesion lies in or arises from. */
  location: Sourced<string>;
  side: Sourced<'left' | 'right' | 'midline' | 'bilateral'>;
  /** Three dimensions in centimetres, in the order the report gives them. */
  dimensionsCm: Sourced<[number, number, number]>;
  shape: Sourced<'round' | 'oval' | 'lobulated' | 'irregular'>;
  margins: Sourced<'well-defined' | 'ill-defined' | 'infiltrative'>;
  composition: Sourced<'solid' | 'cystic' | 'mixed'>;
  necrosis: Sourced<boolean>;
  calcification: Sourced<boolean>;
  haemorrhage: Sourced<boolean>;
  capsule: Sourced<boolean>;
  oedema: Sourced<boolean>;
  enhancement: Sourced<string>;
  vascularity: Sourced<string>;
  /** Structures the report says are compressed, displaced or involved. */
  involves: Sourced<string[]>;
}

/** New parameters for a condition: everything missing until a report or scan supplies it. */
export function emptyLesion(pathologyId: string): LesionParameters {
  const m = { status: 'missing' } as const;
  return {
    pathologyId,
    location: m,
    side: m,
    dimensionsCm: m,
    shape: m,
    margins: m,
    composition: m,
    necrosis: m,
    calcification: m,
    haemorrhage: m,
    capsule: m,
    oedema: m,
    enhancement: m,
    vascularity: m,
    involves: m,
  };
}

/** The parameters still missing, to show the clinician before a model is built from them. */
export function missingParameters(p: LesionParameters): Array<Exclude<keyof LesionParameters, 'pathologyId'>> {
  return (Object.keys(p) as Array<keyof LesionParameters>).filter(
    (k): k is Exclude<keyof LesionParameters, 'pathologyId'> => k !== 'pathologyId' && (p[k] as Sourced<unknown>).status === 'missing',
  );
}
