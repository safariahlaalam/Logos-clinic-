// ============================================================================
// LOGOS Clinic — Modular Clinical Terminology, Massive Phrase Templates,
// Specialty Procedures Catalog, Order Sets & Fast Indexed Search Engine
// (Phases 4.3–4.7, 5, 13 + Mandatory Feature A, B, E, F)
// ============================================================================

import {
  AutocompleteItem,
  ClinicalFieldCoverageReportItem,
  ClinicalFieldKey,
  ClinicalPhraseTemplate,
  ExtendedClinicalFieldKey,
  SpecialtyId,
  SpecialtyProcedureCatalogItem,
  TerminologyCatalogMetadata,
} from '@/types/logos';

export const CLINICAL_TERMINOLOGY_VERSION = '2.4.0';
export const CLINICAL_TERMINOLOGY_UPDATED_AT = '2026-12-01';

// ============================================================================
// 1. Arabic & English Text Normalization + Medical Abbreviations & Typo Map
// ============================================================================

const ARABIC_DIACRITICS_REGEX = /[\u0617-\u061A\u064B-\u0652\u0670\u0640]/g;

export function normalizeClinicalText(input: string): string {
  return input
    .toLowerCase()
    .replace(ARABIC_DIACRITICS_REGEX, '')
    .replace(/[أإآ]/g, 'ا')
    .replace(/ة/g, 'ه')
    .replace(/ى/g, 'ي')
    .replace(/ؤ/g, 'و')
    .replace(/ئ/g, 'ي')
    .replace(/[^\p{L}\p{N}\s./+-]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * خريطة الاختصارات الطبية والأخطاء الإملائية الشائعة لتحسين دقة البحث
 */
export const MEDICAL_ABBREVIATION_AND_TYPO_MAP: Record<string, string[]> = {
  cp: ['chest pain', 'الم الصدر', 'ذبحة'],
  sob: ['shortness of breath', 'dyspnea', 'ضيق تنفس', 'ضيق النفس'],
  htn: ['hypertension', 'ضغط الدم', 'ارتفاع الضغط'],
  dm: ['diabetes mellitus', 'سكري', 'السكر'],
  t2dm: ['type 2 diabetes', 'السكري النوع الثاني'],
  cad: ['coronary artery disease', 'ihd', 'الشرايين التاجية'],
  ihd: ['ischemic heart disease', 'نقص التروية', 'ذبحة صدرية'],
  af: ['atrial fibrillation', 'الرجفان الاذيني'],
  afib: ['atrial fibrillation', 'الرجفان الاذيني'],
  chf: ['heart failure', 'قصور القلب'],
  gerd: ['gastroesophageal reflux', 'ارتجاع المريء', 'حموضة'],
  pud: ['peptic ulcer', 'قرحة المعدة'],
  ibs: ['irritable bowel', 'القولون العصبي'],
  uti: ['urinary tract infection', 'التهاب المجاري البولية'],
  urti: ['upper respiratory tract infection', 'التهاب المجاري التنفسية العلوية'],
  lrti: ['lower respiratory tract infection', 'التهاب الصدر'],
  aom: ['acute otitis media', 'التهاب الاذن الوسطى'],
  age: ['acute gastroenteritis', 'نزلة معوية'],
  bph: ['benign prostatic hyperplasia', 'تضخم البروستات'],
  pcos: ['polycystic ovary', 'تكيس المبايض'],
  oa: ['osteoarthritis', 'سوفان', 'خشونة المفاصل'],
  lbp: ['low back pain', 'الم اسفل الظهر', 'انزلاق'],
  tmj: ['temporomandibular joint', 'مفصل الفك'],
  rct: ['root canal treatment', 'حشوة جذر', 'عصب السن'],
  rif: ['right iliac fossa', 'الزائدة الدودية', 'اسفل البطن الايمن'],
  ruq: ['right upper quadrant', 'المرارة', 'اعلى البطن الايمن'],
  nkda: ['no known drug allergies', 'لا توجد حساسية دوائية'],
  gad: ['generalized anxiety disorder', 'القلق العام'],
  mdd: ['major depressive disorder', 'الاكتئاب'],
  bppv: ['benign paroxysmal positional vertigo', 'الدوار الموضعي'],
  copd: ['chronic obstructive pulmonary', 'الانسداد الرئوي'],
  ckd: ['chronic kidney disease', 'قصور الكلى'],
  dvt: ['deep vein thrombosis', 'تخثر وريدي'],
  pe: ['pulmonary embolism', 'انصمام رئوي'],
  mi: ['myocardial infarction', 'جلطة قلبية'],
  cva: ['cerebrovascular accident', 'stroke', 'جلطة دماغية'],
  // أخطاء كتابية شائعة بالعربية والإنجليزية
  diabetis: ['diabetes', 'سكري'],
  diabtes: ['diabetes', 'سكري'],
  hypertention: ['hypertension', 'ضغط'],
  apendicitis: ['appendicitis', 'زائدة'],
  cholecystits: ['cholecystitis', 'مرارة'],
  astma: ['asthma', 'ربو'],
  migrane: ['migraine', 'شقيقة'],
  amoxicilin: ['amoxicillin', 'augmentin'],
  paracetmol: ['paracetamol', 'panadol'],
  ibuprofn: ['ibuprofen', 'brufen'],
  اسهال: ['diarrhea', 'نزلة معوية', 'gastroenteritis'],
  سخونه: ['fever', 'حمى', 'حرارة'],
  كحه: ['cough', 'سعال'],
  زكام: ['rhinorrhea', 'رشح', 'urti'],
  مغص: ['colic', 'abdominal pain', 'الم بطن'],
  صداع: ['headache', 'migraine', 'شقيقة'],
  دوخه: ['dizziness', 'vertigo', 'دوار'],
  ضرس: ['tooth', 'molar', 'pulpitis', 'dental'],
  حساسيه: ['allergy', 'urticaria', 'eczema', 'تحسس'],
};

export function expandQueryTokens(rawQuery: string): string[] {
  const normalized = normalizeClinicalText(rawQuery);
  if (!normalized) return [];
  const baseTokens = normalized.split(' ').filter(Boolean);
  const expanded: string[] = [];

  for (const token of baseTokens) {
    expanded.push(token);
    const mapped = MEDICAL_ABBREVIATION_AND_TYPO_MAP[token];
    if (mapped) {
      for (const synonym of mapped) {
        expanded.push(normalizeClinicalText(synonym));
      }
    }
  }
  return Array.from(new Set(expanded));
}

function damerauLevenshteinDistance(a: string, b: string): number {
  const m = a.length;
  const n = b.length;
  if (Math.abs(m - n) > 2) return 3;
  const dp: number[][] = Array.from({ length: m + 1 }, () => Array(n + 1).fill(0));
  for (let i = 0; i <= m; i++) dp[i][0] = i;
  for (let j = 0; j <= n; j++) dp[0][j] = j;

  for (let i = 1; i <= m; i++) {
    for (let j = 1; j <= n; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      dp[i][j] = Math.min(dp[i - 1][j] + 1, dp[i][j - 1] + 1, dp[i - 1][j - 1] + cost);
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) {
        dp[i][j] = Math.min(dp[i][j], dp[i - 2][j - 2] + cost);
      }
    }
  }
  return dp[m][n];
}

// ============================================================================
// 2. Shared Cross-Specialty Canonical Terminology Layer (Phase 5.1)
// ============================================================================

export interface CanonicalClinicalConcept {
  canonicalId: string;
  fieldType: ExtendedClinicalFieldKey;
  labelAr: string;
  labelEn: string;
  icd10Code?: string;
  genericDrugId?: string;
  category: string;
  specialtyTags: SpecialtyId[];
  synonyms: string[];
  abbreviations?: string[];
  defaultDetail?: string;
}

export const SHARED_CANONICAL_CONCEPTS: CanonicalClinicalConcept[] = [
  // --- Cross-specialty Chief Complaints ---
  {
    canonicalId: 'CC-CHEST-PAIN',
    fieldType: 'chiefComplaint',
    labelAr: 'ألم أو ثقل في الصدر',
    labelEn: 'Chest Pain / Retrosternal Tightness',
    icd10Code: 'R07.9',
    category: 'شكوى مشتركة',
    specialtyTags: ['cardiology', 'pulmonology', 'internal_medicine', 'gastroenterology'],
    synonyms: ['angina', 'pleuritic pain', 'ألم صدري', 'ثقل بالصدر', 'نغزات صدرية'],
    abbreviations: ['CP'],
  },
  {
    canonicalId: 'CC-ABD-PAIN',
    fieldType: 'chiefComplaint',
    labelAr: 'ألم في البطن (حاد أو مزمن)',
    labelEn: 'Abdominal Pain (Acute / Chronic)',
    icd10Code: 'R10.9',
    category: 'شكوى مشتركة',
    specialtyTags: ['general_surgery', 'internal_medicine', 'gastroenterology', 'obgyn', 'urology', 'pediatrics'],
    synonyms: ['مغص بطني', 'ألم معدة', 'stomach ache', 'epigastric pain', 'colicky pain'],
    abbreviations: ['RIF', 'RUQ', 'LIF', 'LUQ'],
  },
  {
    canonicalId: 'CC-HEADACHE',
    fieldType: 'chiefComplaint',
    labelAr: 'صداع حاد أو متكرر',
    labelEn: 'Headache (Primary / Secondary)',
    icd10Code: 'R51.9',
    category: 'شكوى مشتركة',
    specialtyTags: ['neurology', 'neurosurgery', 'ophthalmology', 'ent', 'internal_medicine', 'psychiatry'],
    synonyms: ['شقيقة', 'صداع نصفي', 'migraine', 'cephalalgia', 'ألم رأس'],
    abbreviations: ['HA'],
  },
  {
    canonicalId: 'CC-DIZZINESS',
    fieldType: 'chiefComplaint',
    labelAr: 'دوخة ودوار وعدم توازن',
    labelEn: 'Dizziness / Vertigo / Disequilibrium',
    icd10Code: 'R42',
    category: 'شكوى مشتركة',
    specialtyTags: ['ent', 'neurology', 'cardiology', 'internal_medicine'],
    synonyms: ['دوار دهليزي', 'هبوط', 'lightheadedness', 'presyncope', 'دوخه'],
    abbreviations: ['BPPV'],
  },
  {
    canonicalId: 'CC-JOINT-PAIN',
    fieldType: 'chiefComplaint',
    labelAr: 'ألم وتيبس أو تورم في المفاصل',
    labelEn: 'Arthralgia / Joint Pain & Stiffness',
    icd10Code: 'M25.50',
    category: 'شكوى مشتركة',
    specialtyTags: ['orthopedics', 'internal_medicine', 'pediatrics', 'neurosurgery'],
    synonyms: ['ألم ركبة', 'ألم مفصل', 'سوفان', 'polyarthralgia', 'joint swelling'],
    abbreviations: ['OA', 'RA'],
  },
  {
    canonicalId: 'CC-FEVER',
    fieldType: 'chiefComplaint',
    labelAr: 'ارتفاع درجة الحرارة (حمى)',
    labelEn: 'Fever / Pyrexia',
    icd10Code: 'R50.9',
    category: 'شكوى مشتركة',
    specialtyTags: ['pediatrics', 'internal_medicine', 'general_surgery', 'ent', 'urology', 'pulmonology'],
    synonyms: ['سخونة', 'حرارة عالية', 'قشعريرة', 'chills', 'rigors', 'febrile'],
    abbreviations: ['FUO', 'PUO'],
  },
  {
    canonicalId: 'CC-FATIGUE',
    fieldType: 'chiefComplaint',
    labelAr: 'إعياء عام وخمول وإرهاق مستمر',
    labelEn: 'Generalized Fatigue & Malaise',
    icd10Code: 'R53.83',
    category: 'شكوى مشتركة',
    specialtyTags: ['internal_medicine', 'endocrinology', 'cardiology', 'psychiatry', 'obgyn', 'gastroenterology'],
    synonyms: ['تعب عام', 'وهن', 'خمول', 'lethargy', 'weakness', 'anemia'],
  },
  {
    canonicalId: 'CC-DYSPNEA',
    fieldType: 'chiefComplaint',
    labelAr: 'ضيق في التنفس (جهدي أو ليلي)',
    labelEn: 'Dyspnea / Shortness of Breath',
    icd10Code: 'R06.02',
    category: 'شكوى مشتركة',
    specialtyTags: ['pulmonology', 'cardiology', 'internal_medicine', 'pediatrics', 'ent'],
    synonyms: ['كتمة نفس', 'نهجان', 'orthopnea', 'wheezing', 'breathlessness'],
    abbreviations: ['SOB', 'PND'],
  },

  // --- Shared Past Medical History ---
  {
    canonicalId: 'PMH-HTN',
    fieldType: 'pastMedicalHistory',
    labelAr: 'ارتفاع ضغط الدم المزمن — تحت السيطرة / غير منتظم',
    labelEn: 'Essential Hypertension (HTN)',
    icd10Code: 'I10',
    category: 'سوابق مرضية',
    specialtyTags: ['internal_medicine', 'cardiology', 'neurology', 'ophthalmology', 'urology', 'general_surgery', 'dentistry'],
    synonyms: ['ضغط دم', 'high blood pressure'],
    abbreviations: ['HTN'],
  },
  {
    canonicalId: 'PMH-T2DM',
    fieldType: 'pastMedicalHistory',
    labelAr: 'داء السكري من النوع الثاني (على علاج فموي / إنسولين)',
    labelEn: 'Type 2 Diabetes Mellitus (T2DM)',
    icd10Code: 'E11.9',
    category: 'سوابق مرضية',
    specialtyTags: ['internal_medicine', 'endocrinology', 'cardiology', 'ophthalmology', 'general_surgery', 'dentistry', 'dermatology'],
    synonyms: ['سكر', 'السكري', 'diabetic'],
    abbreviations: ['DM', 'T2DM'],
  },
  {
    canonicalId: 'PMH-IHD',
    fieldType: 'pastMedicalHistory',
    labelAr: 'أمراض الشرايين التاجية / قسطرة سابقة مع دعامات',
    labelEn: 'Ischemic Heart Disease / Prior PCI',
    icd10Code: 'I25.10',
    category: 'سوابق مرضية',
    specialtyTags: ['cardiology', 'internal_medicine', 'general_surgery', 'dentistry', 'orthopedics'],
    synonyms: ['ذبحة', 'شبكات قلب', 'stents', 'coronary disease'],
    abbreviations: ['IHD', 'CAD', 'PCI'],
  },
  {
    canonicalId: 'PMH-ASTHMA',
    fieldType: 'pastMedicalHistory',
    labelAr: 'الربو القصبي / تحسس الصدر',
    labelEn: 'Bronchial Asthma / Reactive Airway Disease',
    icd10Code: 'J45.909',
    category: 'سوابق مرضية',
    specialtyTags: ['pulmonology', 'pediatrics', 'internal_medicine', 'ent', 'dermatology'],
    synonyms: ['ربو', 'حساسية صدر'],
  },
  {
    canonicalId: 'PMH-CKD',
    fieldType: 'pastMedicalHistory',
    labelAr: 'قصور الكلى المزمن (يتطلب تعديل جرعات الأدوية)',
    labelEn: 'Chronic Kidney Disease (CKD)',
    icd10Code: 'N18.9',
    category: 'سوابق مرضية',
    specialtyTags: ['internal_medicine', 'urology', 'cardiology', 'endocrinology', 'general_surgery'],
    synonyms: ['فشل كلوي', 'عجز كلى', 'renal impairment'],
    abbreviations: ['CKD'],
  },
  {
    canonicalId: 'PMH-HYPOTHYROID',
    fieldType: 'pastMedicalHistory',
    labelAr: 'قصور الغدة الدرقية المزمن (على ليفوثيروكسين)',
    labelEn: 'Primary Hypothyroidism on Levothyroxine',
    icd10Code: 'E03.9',
    category: 'سوابق مرضية',
    specialtyTags: ['endocrinology', 'internal_medicine', 'obgyn', 'dermatology', 'psychiatry'],
    synonyms: ['خمول الغدة الدرقية', 'thyroid'],
  },
  {
    canonicalId: 'PMH-NONE',
    fieldType: 'pastMedicalHistory',
    labelAr: 'لا توجد أمراض مزمنة معروفة',
    labelEn: 'No significant past medical history (Medically Fit)',
    category: 'سوابق مرضية',
    specialtyTags: ['internal_medicine', 'dentistry', 'dermatology', 'plastic_surgery', 'general_surgery', 'pediatrics'],
    synonyms: ['سليم', 'لا امراض مزمنة', 'medically fit'],
  },

  // --- Shared Past Surgical History ---
  {
    canonicalId: 'PSH-NONE',
    fieldType: 'pastSurgicalHistory',
    labelAr: 'لا توجد عمليات جراحية سابقة',
    labelEn: 'No prior surgical procedures',
    category: 'سوابق جراحية',
    specialtyTags: ['general_surgery', 'obgyn', 'orthopedics', 'neurosurgery', 'plastic_surgery', 'internal_medicine'],
    synonyms: ['لا عمليات'],
  },
  {
    canonicalId: 'PSH-APPENDECTOMY',
    fieldType: 'pastSurgicalHistory',
    labelAr: 'استئصال الزائدة الدودية سابقاً',
    labelEn: 'Prior Appendectomy',
    category: 'سوابق جراحية',
    specialtyTags: ['general_surgery', 'internal_medicine', 'gastroenterology', 'obgyn'],
    synonyms: ['عملية زائدة'],
  },
  {
    canonicalId: 'PSH-CHOLECYSTECTOMY',
    fieldType: 'pastSurgicalHistory',
    labelAr: 'استئصال المرارة بالمنظار سابقاً',
    labelEn: 'Prior Laparoscopic Cholecystectomy',
    category: 'سوابق جراحية',
    specialtyTags: ['general_surgery', 'gastroenterology', 'internal_medicine'],
    synonyms: ['عملية مرارة'],
  },
  {
    canonicalId: 'PSH-CS',
    fieldType: 'pastSurgicalHistory',
    labelAr: 'عملية قيصرية سابقة (C/S)',
    labelEn: 'Prior Cesarean Section (LSCS)',
    category: 'سوابق جراحية',
    specialtyTags: ['obgyn', 'general_surgery', 'internal_medicine'],
    synonyms: ['قيصرية', 'ولادة قيصرية'],
    abbreviations: ['CS', 'LSCS'],
  },

  // --- Shared Drug Allergies ---
  {
    canonicalId: 'ALG-NKDA',
    fieldType: 'drugAllergies',
    labelAr: 'لا توجد حساسية دوائية معروفة (NKDA)',
    labelEn: 'No Known Drug Allergies (NKDA)',
    category: 'الحساسية الدوائية',
    specialtyTags: ['internal_medicine', 'dentistry', 'pediatrics', 'general_surgery', 'cardiology', 'dermatology'],
    synonyms: ['بدون حساسية', 'no allergy'],
    abbreviations: ['NKDA'],
  },
  {
    canonicalId: 'ALG-PENICILLIN',
    fieldType: 'drugAllergies',
    labelAr: 'حساسية البنسلين / الأموكسيسيلين (طفح جلدي أو صدمة تحسسية)',
    labelEn: 'Penicillin / Beta-Lactam Allergy',
    category: 'الحساسية الدوائية',
    specialtyTags: ['internal_medicine', 'dentistry', 'pediatrics', 'general_surgery', 'ent', 'urology'],
    synonyms: ['حساسية بنسلين', 'اموكسيل', 'augmentin allergy'],
  },
  {
    canonicalId: 'ALG-NSAID',
    fieldType: 'drugAllergies',
    labelAr: 'حساسية المسكنات اللاستيرويدية والأسبرين (NSAIDs / Aspirin)',
    labelEn: 'NSAID / Aspirin Hypersensitivity',
    category: 'الحساسية الدوائية',
    specialtyTags: ['internal_medicine', 'pulmonology', 'cardiology', 'orthopedics', 'dentistry'],
    synonyms: ['حساسية بروفين', 'حساسية اسبرين', 'فولتارين'],
  },
  {
    canonicalId: 'ALG-SULFA',
    fieldType: 'drugAllergies',
    labelAr: 'حساسية مركبات السلفا (Sulfonamides)',
    labelEn: 'Sulfonamide (Sulfa) Drug Allergy',
    category: 'الحساسية الدوائية',
    specialtyTags: ['internal_medicine', 'urology', 'dermatology', 'pediatrics'],
    synonyms: ['حساسية سلفا'],
  },
  {
    canonicalId: 'ALG-CONTRAST',
    fieldType: 'drugAllergies',
    labelAr: 'حساسية الصبغة اليودية للأشعة المقطعية',
    labelEn: 'Iodinated Contrast Media Allergy',
    category: 'الحساسية الدوائية',
    specialtyTags: ['cardiology', 'general_surgery', 'urology', 'neurology', 'neurosurgery'],
    synonyms: ['حساسية صبغة', 'iodine'],
  },
  {
    canonicalId: 'ALG-LOCAL-ANESTHETIC',
    fieldType: 'drugAllergies',
    labelAr: 'تحسس سابق من التخدير الموضعي (ليدوكائين / أرتيكائين)',
    labelEn: 'Local Anesthetic Adverse Reaction (Lidocaine / Articaine)',
    category: 'الحساسية الدوائية',
    specialtyTags: ['dentistry', 'dermatology', 'plastic_surgery', 'general_surgery'],
    synonyms: ['حساسية بنج', 'بنج موضعي'],
  },

  // --- Shared Family & Social History ---
  {
    canonicalId: 'FH-CVD-DM',
    fieldType: 'familyHistory',
    labelAr: 'تاريخ عائلي إيجابي للسكري أو ارتفاع الضغط أو أمراض القلب المبكرة',
    labelEn: 'Positive family history of T2DM, HTN, or premature CAD',
    category: 'التاريخ العائلي',
    specialtyTags: ['cardiology', 'internal_medicine', 'endocrinology'],
    synonyms: ['وراثة قلب', 'وراثة سكري'],
  },
  {
    canonicalId: 'FH-NONE',
    fieldType: 'familyHistory',
    labelAr: 'لا يوجد تاريخ عائلي لأمراض وراثية أو مزمنة ذات صلة',
    labelEn: 'No relevant hereditary or familial conditions reported',
    category: 'التاريخ العائلي',
    specialtyTags: ['internal_medicine', 'pediatrics', 'neurology', 'general_surgery', 'obgyn'],
    synonyms: ['سليم عائلياً'],
  },
  {
    canonicalId: 'SH-SMOKER',
    fieldType: 'socialHistory',
    labelAr: 'مدخن حالي (سجائر / أركيلة) — يُنصح بالإقلاع',
    labelEn: 'Current smoker (Cigarettes / Hookah) — Cessation advised',
    category: 'التاريخ الاجتماعي',
    specialtyTags: ['cardiology', 'pulmonology', 'internal_medicine', 'dentistry', 'plastic_surgery', 'general_surgery'],
    synonyms: ['تدخين', 'اركيلة', 'smoking'],
  },
  {
    canonicalId: 'SH-NON-SMOKER',
    fieldType: 'socialHistory',
    labelAr: 'غير مدخن، لا يتناول الكحول، نمط حياة مستقل',
    labelEn: 'Non-smoker, denies alcohol use, independent ADL',
    category: 'التاريخ الاجتماعي',
    specialtyTags: ['internal_medicine', 'cardiology', 'pulmonology', 'general_surgery', 'obgyn'],
    synonyms: ['غير مدخن'],
  },

  // --- Shared Medication History ---
  {
    canonicalId: 'MEDHX-ANTICOAG',
    fieldType: 'medicationHistory',
    labelAr: 'يتناول مميعات الدم (أسبرين / كلوبيدوغريل / وارفارين / أبيكسابان)',
    labelEn: 'On Antiplatelet or Anticoagulant Therapy (Aspirin/Clopidogrel/Warfarin/DOAC)',
    category: 'الأدوية الحالية',
    specialtyTags: ['cardiology', 'general_surgery', 'dentistry', 'neurosurgery', 'orthopedics', 'urology'],
    synonyms: ['مميع دم', 'اسبرين', 'بلافكس', 'وارفارين'],
  },
  {
    canonicalId: 'MEDHX-STEROIDS',
    fieldType: 'medicationHistory',
    labelAr: 'يتناول كورتيزون فموي أو مثبطات مناعة بشكل مزمن',
    labelEn: 'Chronic Systemic Corticosteroids / Immunosuppressants',
    category: 'الأدوية الحالية',
    specialtyTags: ['internal_medicine', 'dermatology', 'pulmonology', 'orthopedics', 'ophthalmology', 'endocrinology'],
    synonyms: ['كورتيزون', 'بريدنيزولون'],
  },
  {
    canonicalId: 'MEDHX-NONE',
    fieldType: 'medicationHistory',
    labelAr: 'لا يتناول أي أدوية منتظمة حالياً',
    labelEn: 'No regular concurrent medications',
    category: 'الأدوية الحالية',
    specialtyTags: ['internal_medicine', 'pediatrics', 'dentistry', 'dermatology', 'general_surgery'],
    synonyms: ['بدون ادوية'],
  },
];

// ============================================================================
// 3. Massive Structured Phrase & Note Templates (قوالب جاهزة لكل حقل كتابة)
// ============================================================================

export const CLINICAL_PHRASE_TEMPLATES: ClinicalPhraseTemplate[] = [
  // ==================== CHIEF COMPLAINT TEMPLATES ====================
  {
    id: 'tpl-cc-gen-acute',
    fieldType: 'chiefComplaint',
    specialtyIds: ['shared'],
    titleAr: 'قالب شكوى حادة موحدة (المكان + المدة + الشدة)',
    titleEn: 'Structured Acute Chief Complaint',
    category: 'قالب قياسي',
    bodyAr: 'شكوى حادة من [الألم/الأعراض] في [الموضع] منذ [المدة]، بشدة [خفيفة/متوسطة/شديدة] وتزداد مع [المحفز].',
    bodyEn: 'Acute onset of [symptom] localized to [site] for [duration], [mild/moderate/severe] intensity, aggravated by [trigger].',
    tags: ['حاد', 'acute'],
    reviewStatus: 'clinically_reviewed',
  },
  {
    id: 'tpl-cc-gen-followup',
    fieldType: 'chiefComplaint',
    specialtyIds: ['shared'],
    titleAr: 'قالب مراجعة دورية وتقييم نتائج',
    titleEn: 'Routine Follow-Up & Results Review',
    category: 'متابعة',
    bodyAr: 'مراجعة دورية لتقييم الاستجابة للخطة العلاجية ومراجعة نتائج الفحوصات المختبرية والشعاعية.',
    bodyEn: 'Scheduled follow-up visit for treatment response evaluation and review of recent diagnostic investigations.',
    tags: ['متابعة', 'follow-up'],
    reviewStatus: 'clinically_reviewed',
  },
  {
    id: 'tpl-cc-dent-endo',
    fieldType: 'chiefComplaint',
    specialtyIds: ['dentistry'],
    titleAr: 'ألم لبّي نابض ليلي (عصب السن)',
    titleEn: 'Nocturnal Throbbing Endodontic Pain',
    category: 'علاج الجذور',
    bodyAr: 'ألم نابض شديد في السن رقم (#__) منذ __ أيام، يزداد ليلاً ومع المشروبات الحارة والباردة ويمتد للفك والأذن.',
    bodyEn: 'Severe spontaneous nocturnal throbbing pain localized to tooth #__ for __ days, prolonged thermal sensitivity radiating to ipsilateral jaw.',
    tags: ['عصب', 'pulpitis', 'rct'],
    reviewStatus: 'clinically_reviewed',
  },
  {
    id: 'tpl-cc-cardio-angina',
    fieldType: 'chiefComplaint',
    specialtyIds: ['cardiology', 'internal_medicine'],
    titleAr: 'ألم صدري جهدي نموذجي',
    titleEn: 'Typical Exertional Retrosternal Chest Pain',
    category: 'إقفار قلبي',
    bodyAr: 'ثقل وضغط في منتصف الصدر يظهر عند المشي أو صعود الدرج منذ __ أسابيع، يمتد للذراع الأيسر/الفك ويزول بالراحة خلال 5 دقائق.',
    bodyEn: 'Central retrosternal pressure provoked by exertion for __ weeks, radiating to left arm/jaw, relieved within 5 minutes of rest or GTN.',
    tags: ['ذبحة', 'angina', 'chest pain'],
    reviewStatus: 'clinically_reviewed',
  },
  {
    id: 'tpl-cc-peds-fever-age',
    fieldType: 'chiefComplaint',
    specialtyIds: ['pediatrics'],
    titleAr: 'حمى وأعراض هضمية / تنفسية عند طفل',
    titleEn: 'Pediatric Febrile Illness Template',
    category: 'أطفال',
    bodyAr: 'ارتفاع حرارة (تصل إلى __°م) منذ __ أيام مصحوبة بـ [سعال/سيلان أنف/إسهال/قيء]، الرضاعة/الشهية [جيدة/متوسطة/ضعيفة] وإدرار البول [جيد/قليل].',
    bodyEn: 'Fever up to __°C for __ days associated with [cough/rhinorrhea/diarrhea/vomiting]; oral intake [good/reduced], urine output [adequate/decreased].',
    tags: ['حرارة', 'أطفال', 'fever'],
    reviewStatus: 'clinically_reviewed',
  },
  {
    id: 'tpl-cc-surg-acute-abd',
    fieldType: 'chiefComplaint',
    specialtyIds: ['general_surgery', 'gastroenterology', 'internal_medicine'],
    titleAr: 'ألم بطني جراحي (تحديد الموضع والهجرة)',
    titleEn: 'Surgical Abdominal Pain Presentation',
    category: 'بطن حاد',
    bodyAr: 'ألم بطني بدأ حول السرة/أعلى البطن منذ __ ساعة ثم تمركز في [الربع السفلي الأيمن / العلوي الأيمن] مع غثيان وفقدان شهية دون/مع حمى.',
    bodyEn: 'Abdominal pain initially periumbilical/epigastric for __ hours migrating to [RIF/RUQ], associated with nausea and anorexia, +/- low-grade fever.',
    tags: ['بطن', 'زائدة', 'مرارة'],
    reviewStatus: 'clinically_reviewed',
  },
  {
    id: 'tpl-cc-derm-acne-laser',
    fieldType: 'chiefComplaint',
    specialtyIds: ['dermatology', 'plastic_surgery'],
    titleAr: 'شكوى جلدية / استشارة تجميلية وليزر',
    titleEn: 'Dermatology / Aesthetic Consultation',
    category: 'جلدية وتجميل',
    bodyAr: 'مراجعة لتقييم [حب الشباب والندبات / الكلف والتصبغات / تساقط الشعر / جلسة ليزر أو حقن] منذ __ أشهر مع رغبة بخطة علاجية متدرجة.',
    bodyEn: 'Presents for evaluation of [acne & scarring / melasma / hair thinning / laser or injectable aesthetic plan] for __ months.',
    tags: ['بشرة', 'ليزر', 'حب شباب'],
    reviewStatus: 'clinically_reviewed',
  },

  // ==================== HPI (HISTORY OF PRESENT ILLNESS) TEMPLATES ====================
  {
    id: 'tpl-hpi-opqrst',
    fieldType: 'historyOfPresentIllness',
    specialtyIds: ['shared'],
    titleAr: 'قالب القصة المرضية الكامل (OPQRST + Red Flags)',
    titleEn: 'Structured OPQRST HPI Template',
    category: 'SOAP / OPQRST',
    isStructuredSoap: true,
    bodyAr:
      '• البداية والمدة: بدأت الأعراض منذ [__] بشكل [مفاجئ/تدريجي].\n• الوصف والشدة: [__] بشدة (__ / 10).\n• العوامل المفاقمة والمخففة: تزداد بـ [__] وتتحسن بـ [__].\n• الأعراض المرافقة وعلامات الخطر: ينفي وجود حمى شديدة، فقدان وزن غير مبرر، نزيف، أو إغماء.',
    bodyEn:
      '• Onset & Duration: Symptoms began [__] ago, [sudden/gradual] onset.\n• Character & Severity: [__], severity __/10.\n• Aggravating/Relieving Factors: Worse with [__], relieved by [__].\n• Associated Symptoms & Pertinent Negatives: Denies high fever, unintentional weight loss, bleeding, or syncope.',
    tags: ['opqrst', 'soap', 'قصة مرضية'],
    reviewStatus: 'clinically_reviewed',
  },
  {
    id: 'tpl-hpi-dent-complete',
    fieldType: 'historyOfPresentIllness',
    specialtyIds: ['dentistry'],
    titleAr: 'قصة مرضية سنية مفصلة (حساسية + مضغ + علاجات سابقة)',
    titleEn: 'Detailed Dental HPI Template',
    category: 'طب الأسنان',
    bodyAr:
      '• السن المصاب: #__ — ألم منذ __ أيام.\n• التحسس الحراري: يزداد مع البارد/الحار ويستمر بعد زوال المؤثر.\n• الألم عند العض: [موجود/غير موجود] — تورم في الوجه أو اللثة: [نعم/لا].\n• الأدوية المتناولة قبل المراجعة: [مسكنات / مضاد حيوي].',
    bodyEn:
      '• Offending tooth: #__ — pain duration __ days.\n• Thermal response: Prolonged lingering pain to cold/hot.\n• Biting tenderness: [Present/Absent]; extraoral swelling: [None/Localized].\n• Pre-visit self-medication: [Analgesics / Antibiotics].',
    tags: ['اسنان', 'dental hpi'],
    reviewStatus: 'clinically_reviewed',
  },
  {
    id: 'tpl-hpi-cardio-full',
    fieldType: 'historyOfPresentIllness',
    specialtyIds: ['cardiology'],
    titleAr: 'قصة قلبية شاملة (عوامل الخطورة + NYHA)',
    titleEn: 'Comprehensive Cardiac HPI & Risk Factors',
    category: 'أمراض القلب',
    bodyAr:
      '• عوامل الخطورة القلبية: [الضغط / السكري / التدخين / ارتفاع الدهون / التاريخ العائلي].\n• التصنيف الوظيفي (NYHA): الدرجة [I / II / III / IV].\n• الأعراض القلبية: ينفي ألم الراحة، ضيق النفس الليلي المفاجئ (PND)، أو الإغماء.\n• الالتزام بالعلاج: [منتظم / غير منتظم].',
    bodyEn:
      '• CV Risk Factors: [HTN / T2DM / Smoking / Dyslipidemia / Family Hx].\n• Functional Class: NYHA Class [I/II/III/IV].\n• Pertinent Negatives: Denies rest angina, orthopnea, PND, or syncope.\n• Adherence: [Compliant / Non-compliant] with prescribed regimen.',
    tags: ['nyha', 'cardiac', 'قلبية'],
    reviewStatus: 'clinically_reviewed',
  },
  {
    id: 'tpl-hpi-peds-full',
    fieldType: 'historyOfPresentIllness',
    specialtyIds: ['pediatrics'],
    titleAr: 'قصة أطفال متكاملة (الرضاعة + اللقاحات + علامات الخطر)',
    titleEn: 'Pediatric HPI (Feeding, Hydration, Vaccines, Red Flags)',
    category: 'طب الأطفال',
    bodyAr:
      '• التغذية والرضاعة: [رضاعة طبيعية / صناعية / طعام عائلي] — تقبل السوائل [جيد/متوسط/ضعيف].\n• الإخراج: عدد مرات التبول اليوم [طبيعي / أقل من المعتاد]، الخروج [طبيعي / مائي __ مرات].\n• اللقاحات: [مكتملة حسب العمر / متأخرة].\n• علامات الخطر: لا يوجد خمول شديد، تشنجات، زرقة، أو صعوبة تنفس شديدة.',
    bodyEn:
      '• Feeding & Intake: [Breastfed / Formula / Solids], tolerating oral fluids [well/poorly].\n• Output: Wet diapers [adequate/reduced], stools [normal/watery __x/day].\n• Immunization status: [Up-to-date / Delayed].\n• Red Flags: Denies lethargy, seizures, cyanosis, or persistent bilious vomiting.',
    tags: ['أطفال', 'رضاعة', 'pediatric hpi'],
    reviewStatus: 'clinically_reviewed',
  },
  {
    id: 'tpl-hpi-obgyn-antenatal',
    fieldType: 'historyOfPresentIllness',
    specialtyIds: ['obgyn'],
    titleAr: 'قصة متابعة حمل شاملة (G/P + LMP + حركة الجنين)',
    titleEn: 'Antenatal Care HPI Template',
    category: 'متابعة الحمل',
    bodyAr:
      '• التاريخ التوليدي: G__ P__ + __ — عمر الحمل: __ أسبوعاً حسب آخر دورة/السونار المبكر.\n• حركة الجنين: [جيدة ومنتظمة].\n• أعراض الإنذار: تنفي وجود نزيف مهبلي، نزول سائل أمنيوسي، صداع شديد، زغللة بصرية، أو تقلصات منتظمة.',
    bodyEn:
      '• Obstetric Hx: G__ P__+__, gestational age __ weeks by LMP/early US.\n• Fetal movements: Perceived regularly.\n• Warning signs: Denies vaginal bleeding, fluid leakage, severe headache, visual blurring, epigastric pain, or regular contractions.',
    tags: ['حمل', 'antenatal', 'obgyn'],
    reviewStatus: 'clinically_reviewed',
  },
  {
    id: 'tpl-hpi-neuro-headache',
    fieldType: 'historyOfPresentIllness',
    specialtyIds: ['neurology', 'neurosurgery'],
    titleAr: 'قصة صداع وأعراض عصبية بؤرية',
    titleEn: 'Neurological & Headache HPI Template',
    category: 'طب الأعصاب',
    bodyAr:
      '• نمط الصداع: [نابض نصفي / ضاغط ثنائي] يتكرر __ مرات شهرياً ويستمر __ ساعات.\n• الأعراض المرافقة: [تحسس ضوئي/صوتي / غثيان / أورة بصرية].\n• علامات الخطر العصبية: ينفي الصداع الرعدي المفاجئ، ضعف الأطراف، تلعثم الكلام، أو نوبات الصرع.',
    bodyEn:
      '• Pattern: [Unilateral pulsatile / Bilateral band-like], __ episodes/month, lasting __ hours.\n• Associated: [Photophobia/phonophobia/nausea/visual aura].\n• Red flags: Denies thunderclap onset, focal motor weakness, dysarthria, diplopia, or seizures.',
    tags: ['اعصاب', 'صداع', 'شقيقة'],
    reviewStatus: 'clinically_reviewed',
  },

  // ==================== EXAMINATION TEMPLATES ====================
  {
    id: 'tpl-exam-general-normal',
    fieldType: 'examinationFindings',
    specialtyIds: ['shared'],
    titleAr: 'فحص سريري عام طبيعي متكامل',
    titleEn: 'Normal General & Systemic Physical Examination',
    category: 'فحص عام',
    isStructuredSoap: true,
    bodyAr:
      '• الحالة العامة: واعٍ، متجاوب، متوجه للزمان والمكان، لا يوجد ضيق نفس أو شحوب أو يرقان أو زرقة.\n• الصدر والقلب: صوتا القلب S1, S2 طبيعيان دون لغط؛ دخول هواء متساوٍ في الرئتين دون خراخر أو أزيز.\n• البطن: لين، غير متمدد، لا إيلام أو تيبس، أصوات الأمعاء طبيعية.\n• الأطراف: لا وذمة انطباعية، النبضات المحيطية محسوسة ومتناظرة.',
    bodyEn:
      '• General: Alert, oriented x3, comfortable at rest; no pallor, jaundice, cyanosis, or lymphadenopathy.\n• CVS & Chest: S1, S2 normal, no murmurs; bilateral equal air entry, clear lung fields.\n• Abdomen: Soft, non-distended, non-tender, no organomegaly, normoactive bowel sounds.\n• Extremities: No pitting edema, intact symmetric peripheral pulses.',
    tags: ['طبيعي', 'normal exam', 'systemic'],
    reviewStatus: 'clinically_reviewed',
  },
  {
    id: 'tpl-exam-dent-chart',
    fieldType: 'examinationFindings',
    specialtyIds: ['dentistry'],
    titleAr: 'فحص فموي وسني شامل (خارجي + داخلي + حيوية)',
    titleEn: 'Comprehensive Extraoral & Intraoral Dental Exam',
    category: 'فحص الأسنان',
    bodyAr:
      '• الفحص خارج الفم: تناسق الوجه طبيعي، لا تورم أو ضخامة عقد لمفاوية، مفصل الفك (TMJ) سليم دون طقطقة.\n• الفحص داخل الفم: [تسوس عميق / كسر حشوة / التهاب لثة] في السن #__.\n• اختبارات التشخيص: القرع العمودي (+/-)، اختبار البرودة (+/-)، الحركة السنية (Grade 0/I/II)، سبر اللثة (__ مم).',
    bodyEn:
      '• Extraoral: Symmetric face, no swelling or lymphadenopathy, TMJ non-tender with normal excursion.\n• Intraoral: [Deep caries / Defective restoration / Gingival erythema] on tooth #__.\n• Vitality & Percussion: Vertical percussion (+/-), Cold test (+/-), Mobility Grade (0/I/II), Probing depth (__ mm).',
    tags: ['اسنان', 'intraoral', 'percussion'],
    reviewStatus: 'clinically_reviewed',
  },
  {
    id: 'tpl-exam-cardio-detailed',
    fieldType: 'examinationFindings',
    specialtyIds: ['cardiology'],
    titleAr: 'فحص قلبي وعائي تخصصي (JVP + Auscultation + Periphery)',
    titleEn: 'Focused Cardiovascular Examination',
    category: 'فحص القلبية',
    bodyAr:
      '• النبض والضغط: منتظم / غير منتظم، الضغط في الذراعين متقارب.\n• الوريد الوداجي (JVP): غير مرتفع (≤ 3 سم فوق زاوية القص).\n• الإصغاء القلبي: S1, S2 واضحان، [لا لغط / لغط انقباضي درجة __/6 في البؤرة التاجية/الأبهرية].\n• الرئتان والأطراف: قاعدتا الرئتين صافيتان، لا وذمة في الكاحلين.',
    bodyEn:
      '• Pulse & BP: [Regular/Irregular], symmetric radial pulses.\n• JVP: Not elevated; hepatojugular reflux negative.\n• Precordium: Apex beat in 5th ICS MCL; S1/S2 normal, [no murmur / Grade __/6 systolic murmur].\n• Lungs & Periphery: Clear lung bases; no bilateral pedal pitting edema.',
    tags: ['jvp', 'heart sounds', 'cardiac exam'],
    reviewStatus: 'clinically_reviewed',
  },
  {
    id: 'tpl-exam-neuro-focused',
    fieldType: 'examinationFindings',
    specialtyIds: ['neurology', 'neurosurgery'],
    titleAr: 'فحص عصبي متكامل (GCS + الأعصاب القحفية + القوة والمنعكسات)',
    titleEn: 'Focused Neurological Examination',
    category: 'فحص عصبي',
    bodyAr:
      '• الوعي والإدراك: GCS 15/15، الكلام والذاكرة سليمان.\n• الأعصاب القحفية (CN II-XII): الحدقتان متناظرتان ومتفاعلتان للضوء، حركات العين والوجه سليمة.\n• الحركي والمنعكسات: القوة العضلية 5/5 في الأطراف الأربعة، المنعكسات الوترية +2 متناظرة، بابنسكي سلبي.\n• الحسي والتوازن: الإحساس والمشية واختبار رومبرغ طبيعية. اختبار رفع الساق (SLR): [سلبي / إيجابي عند __ درجة].',
    bodyEn:
      '• Mental Status: GCS 15/15, fluent speech, intact cognition.\n• Cranial Nerves II-XII: PERRLA, EOMI, symmetric facial motor/sensation.\n• Motor & Reflexes: Power 5/5 all limbs, normal tone, DTRs 2+ symmetric, plantars flexor.\n• Sensory & Gait: Intact light touch/proprioception; normal gait; SLR [negative / positive at __°].',
    tags: ['gcs', 'slr', 'cranial nerves'],
    reviewStatus: 'clinically_reviewed',
  },
  {
    id: 'tpl-exam-surg-abd',
    fieldType: 'examinationFindings',
    specialtyIds: ['general_surgery', 'gastroenterology', 'internal_medicine'],
    titleAr: 'فحص بطن جراحي دقيق (Murphy / McBurney / Hernial Orifices)',
    titleEn: 'Surgical Abdominal Examination',
    category: 'فحص البطن',
    bodyAr:
      '• التأمل: البطن مسطح/متمدد، يتحرك مع التنفس، لا ندبات جراحية سابقة.\n• الجس: لين/تيبس موضعي في [__]، علامة مورفي (+/-)، نقطة ماكبرني (+/-)، الإيلام الارتدادي (+/-).\n• الفتوق والقرع والإصغاء: فوهات الفتوق الإربية والسريّة سليمة، أصوات الأمعاء [طبيعية/زائدة/خافتة].',
    bodyEn:
      '• Inspection: Flat/distended, moves with respiration, no visible surgical scars.\n• Palpation: Soft / localized guarding at [__]; Murphy’s (+/-), McBurney’s (+/-), rebound (+/-).\n• Hernial Orifices & Auscultation: Intact inguinal/umbilical orifices; bowel sounds [normoactive/hyperactive/absent].',
    tags: ['murphy', 'mcburney', 'abdomen'],
    reviewStatus: 'clinically_reviewed',
  },
  {
    id: 'tpl-exam-ortho-joint',
    fieldType: 'examinationFindings',
    specialtyIds: ['orthopedics'],
    titleAr: 'فحص مفصل عظمي (Look - Feel - Move + Neurovascular)',
    titleEn: 'Orthopedic Look-Feel-Move Examination',
    category: 'فحص المفاصل',
    bodyAr:
      '• التأمل (Look): لا تشوه واضح، [لا تورم / انصباب مفصلي خفيف]، الجلد سليم.\n• الجس (Feel): إيلام موضعي على [الخط المفصلي الأنسي / الوتر]، لا حرارة موضعية زائدة.\n• الحركة (Move): مدى الحركة الفعال والسلبي [كامل / محدد بسبب الألم]، اختبارات الأربطة مستقرة.\n• التروية والأعصاب المحيطية: النبض القاصي والإحساس وحركة الأصابع سليمة 100%.',
    bodyEn:
      '• Look: No gross deformity, [no effusion / mild joint effusion], intact overlying skin.\n• Feel: Localized tenderness over [medial joint line / tendon], normal temperature.\n• Move: Active/passive ROM [full / limited by pain]; ligamentous stability intact.\n• Distal Neurovascular: Intact distal pulses, capillary refill <2s, intact sensation.',
    tags: ['look feel move', 'knee', 'shoulder'],
    reviewStatus: 'clinically_reviewed',
  },
  {
    id: 'tpl-exam-ophth-slitlamp',
    fieldType: 'examinationFindings',
    specialtyIds: ['ophthalmology'],
    titleAr: 'فحص عيون كامل (VA + IOP + Slit Lamp + Fundus)',
    titleEn: 'Complete Ophthalmic Examination',
    category: 'فحص العيون',
    bodyAr:
      '• حدة الإبصار (VA): العين اليمنى OD: 6/__ — العين اليسرى OS: 6/__.\n• ضغط العين (IOP): OD __ mmHg — OS __ mmHg.\n• المصباح الشقي (Slit Lamp): القرنية صافية، الغرفة الأمامية عميقة وهادئة، العدسة [صافية / ساد درجة __].\n• قاع العين (Fundus): القرص البصري واللطخة الصفراء والشبكية [طبيعية / اعتلال سكري].',
    bodyEn:
      '• VA: OD 6/__ | OS 6/__ (BCVA).\n• IOP (Applanation): OD __ mmHg | OS __ mmHg.\n• Anterior Segment (Slit Lamp): Clear cornea, deep/quiet AC, round reactive pupil, lens [clear / NS Grade __].\n• Posterior Segment (Fundus): Flat retina, healthy optic disc (CDR 0.3), normal macula.',
    tags: ['va', 'iop', 'slit lamp', 'fundus'],
    reviewStatus: 'clinically_reviewed',
  },
  {
    id: 'tpl-exam-ent-focused',
    fieldType: 'examinationFindings',
    specialtyIds: ['ent'],
    titleAr: 'فحص الأنف والأذن والحنجرة (تنظير الأذن والأنف والبلعوم)',
    titleEn: 'Focused ENT Examination',
    category: 'فحص ENT',
    bodyAr:
      '• الأذن (Otoscopy): القناة الخارجية نظيفة، غشاء الطبل الأيمن والأيسر [لؤلؤي سليم / محتقن ومنتفخ].\n• الأنف: الحاجز الأنفي [مستقيم / منحرف لجهة __]، القرينات السفلية [طبيعية / متضخمة وشاحبة].\n• الحلق والرقبة: اللوزتان [درجة I-IV، دون/مع نتحة قيحية]، لا ضخامة عقد لمفاوية رقبية.',
    bodyEn:
      '• Otoscopy: Clear EAC; bilateral tympanic membranes [pearly grey intact / erythematous bulging].\n• Rhinoscopy: Septum [central / deviated], inferior turbinates [normal / hypertrophied boggy].\n• Oropharynx & Neck: Tonsils Grade [__/4], no exudates, no cervical lymphadenopathy.',
    tags: ['otoscopy', 'ent', 'sinus'],
    reviewStatus: 'clinically_reviewed',
  },
  {
    id: 'tpl-exam-peds-full',
    fieldType: 'examinationFindings',
    specialtyIds: ['pediatrics'],
    titleAr: 'فحص طفل متكامل (الوعي + الإماهة + الأذن والحلق + الصدر)',
    titleEn: 'Comprehensive Pediatric Examination',
    category: 'فحص الأطفال',
    bodyAr:
      '• النشاط والإماهة: طفل نشط ومتفاعل، الأغشية المخاطية رطبة، عودة الامتلاء الشعري < 2 ثانية، اليافوخ الأمامي [مسطح / مغلق].\n• الأذن والحلق: البلعوم [طبيعي / محتقن قليلاً]، طبلة الأذن سليمة في الجهتين.\n• الصدر والبطن: دخول هواء متساوٍ دون سحب ضلعي أو أزيز؛ البطن لين غير مؤلم؛ لا طفح جلدي.',
    bodyEn:
      '• General & Hydration: Alert, interactive, moist mucous membranes, CRT <2s, anterior fontanelle [soft flat / closed].\n• HEENT: Oropharynx [clear / mildly injected], bilateral TMs clear.\n• Chest & Abdomen: Equal air entry, no retractions or wheezes; soft non-tender abdomen; no rash.',
    tags: ['pediatrics exam', 'hydration', 'fontanelle'],
    reviewStatus: 'clinically_reviewed',
  },
  {
    id: 'tpl-exam-derm-lesion',
    fieldType: 'examinationFindings',
    specialtyIds: ['dermatology', 'plastic_surgery'],
    titleAr: 'وصف آفة جلدية وتقييم فيتزباتريك (Fitzpatrick + Dermoscopy)',
    titleEn: 'Dermatologic Lesion & Fitzpatrick Assessment',
    category: 'فحص جلدي',
    bodyAr:
      '• نوع البشرة (Fitzpatrick): النوع [III / IV].\n• وصف الآفة: [حطاطات/بثور/لويحات/بقع فرط تصبغ] متوزعة في [__] بحواف [واضحة/غير منتظمة].\n• الديرموسكوب (Dermoscopy): [نموذج وعائي/صبغي حميد / يستدعي خزعة للتأكد].',
    bodyEn:
      '• Fitzpatrick Skin Phototype: Type [III / IV].\n• Morphology & Distribution: [Papules/pustules/plaques/hyperpigmented macules] over [__], borders [well/ill-defined].\n• Dermoscopy: [Benign pigment network / vascular pattern — biopsy advised if atypical].',
    tags: ['fitzpatrick', 'dermoscopy', 'skin'],
    reviewStatus: 'clinically_reviewed',
  },

  // ==================== TREATMENT, FOLLOW-UP & REFERRAL TEMPLATES ====================
  {
    id: 'tpl-plan-conservative',
    fieldType: 'clinicalAdvice',
    specialtyIds: ['shared'],
    titleAr: 'خطة علاجية تحفظية ومتابعة واضحة + علامات الخطر',
    titleEn: 'Conservative Care, Red Flags & Follow-Up Plan',
    category: 'خطة متابعة',
    bodyAr:
      '• الالتزام بالجرعات الدوائية الموصوفة وإكمال المدة المحددة.\n• الراحة النسبية، شرب السوائل الكافية، وتجنب المحفزات.\n• المراجعة بعد [__ أيام/أسابيع] مع نتائج الفحوصات.\n• التوجه للطوارئ فوراً عند تفاقم الأعراض، حمى شديدة مستمرة، ضيق نفس، أو ألم غير محتمل.',
    bodyEn:
      '• Adhere strictly to prescribed dosing schedule and complete full course.\n• Adequate hydration, rest, and trigger avoidance.\n• Follow-up in [__ days/weeks] with requested test results.\n• Seek urgent emergency evaluation for worsening symptoms, persistent high fever, dyspnea, or severe pain.',
    tags: ['متابعة', 'red flags', 'advice'],
    reviewStatus: 'clinically_reviewed',
  },
  {
    id: 'tpl-ref-specialist',
    fieldType: 'referralReason',
    specialtyIds: ['shared'],
    titleAr: 'سبب تحويل لتقييم تخصصي متقدم / إجراء تداخلي',
    titleEn: 'Specialist Evaluation & Interventional Management Referral',
    category: 'تحويل طبي',
    bodyAr: 'يُحوَّل المريض لتقييمكم التخصصي الدقيق وإجراء التداخل التشخيصي/العلاجي المناسب ومتابعة الخطة طويلة الأمد.',
    bodyEn: 'Referred for specialist evaluation, advanced diagnostic/interventional assessment, and further management recommendations.',
    tags: ['تحويل', 'referral'],
    reviewStatus: 'clinically_reviewed',
  },
  {
    id: 'tpl-ref-urgent',
    fieldType: 'referralReason',
    specialtyIds: ['shared'],
    titleAr: 'تحويل عاجل لاستبعاد حالة حادة أو جراحية',
    titleEn: 'Urgent Referral — Rule-Out Acute / Surgical Condition',
    category: 'تحويل عاجل',
    bodyAr: 'تحويل عاجل للتقييم الفوري في قسم الطوارئ/الاختصاص لاستبعاد حالة حادة تستدعي تدخلاً سريعاً.',
    bodyEn: 'Urgent referral for immediate specialist/emergency assessment to rule out acute pathology requiring prompt intervention.',
    tags: ['عاجل', 'urgent'],
    reviewStatus: 'clinically_reviewed',
  },
  {
    id: 'tpl-followup-chronic',
    fieldType: 'followUpPlan',
    specialtyIds: ['internal_medicine', 'cardiology', 'endocrinology', 'pulmonology', 'neurology'],
    titleAr: 'جدول متابعة الأمراض المزمنة (تقييم مخبري وسريري)',
    titleEn: 'Chronic Disease Follow-Up Schedule',
    category: 'متابعة مزمنة',
    bodyAr: 'مراجعة دورية بعد 4–8 أسابيع مع جدول قياس الضغط/السكر المنزلي ونتائج التحاليل المطلوبة لتعديل الجرعات.',
    bodyEn: 'Follow-up in 4–8 weeks with home BP/glucose log and updated laboratory panel for dose titration.',
    tags: ['مزمن', 'titration'],
    reviewStatus: 'clinically_reviewed',
  },
];

// ============================================================================
// 4. Specialty-Specific Procedures Catalog — ALL 18 Specialties (Phase 4.7)
//    Dynamic conditional fields per procedure (Never auto-marked performed!)
// ============================================================================

export const SPECIALTY_PROCEDURES_CATALOG: Partial<Record<SpecialtyId, SpecialtyProcedureCatalogItem[]>> = {
  dentistry: [
    {
      id: 'proc-dent-exam',
      specialtyId: 'dentistry',
      nameAr: 'فحص سني شامل وتخطيط علاجي (Dental Examination)',
      nameEn: 'Comprehensive Dental Examination & Charting',
      category: 'dental_procedure',
      defaultFee: 25000,
      relevantFields: ['anatomicalSite', 'findings', 'followUpInstructions'],
      keywords: ['examination', 'checkup', 'فحص اسنان'],
    },
    {
      id: 'proc-dent-scaling',
      specialtyId: 'dentistry',
      nameAr: 'تنظيف وتلميع الأسنان بالموجات (Scaling & Polishing)',
      nameEn: 'Ultrasonic Scaling & Polishing',
      category: 'dental_procedure',
      defaultDeviceOrMaterial: 'Ultrasonic Scaler + AirFlow Prophylaxis',
      defaultParameters: 'Full Mouth Supra/Subgingival',
      defaultFee: 35000,
      defaultFollowUpAr: 'تجنب المشروبات الملونة لمدة 24 ساعة والمواظبة على التفريش والخيط السني.',
      relevantFields: ['anatomicalSite', 'deviceOrMaterial', 'findings', 'followUpInstructions'],
      keywords: ['scaling', 'polishing', 'تنظيف', 'جير'],
    },
    {
      id: 'proc-dent-composite',
      specialtyId: 'dentistry',
      nameAr: 'حشوة ضوئية تجميلية (Composite Restoration)',
      nameEn: 'Light-Cured Composite Restoration',
      category: 'dental_procedure',
      defaultDeviceOrMaterial: '3M Filtek Z350 XT / Universal Adhesive',
      defaultAnesthesia: 'Local Infiltration (Lidocaine 2% + Epinephrine 1:100,000)',
      defaultTechnique: 'Rubber dam isolation, caries excavation, selective etch, incremental layering & occlusal adjustment',
      defaultFee: 50000,
      relevantFields: ['anatomicalSite', 'laterality', 'anesthesia', 'deviceOrMaterial', 'technique', 'findings', 'followUpInstructions'],
      keywords: ['composite', 'filling', 'حشوة ضوئية'],
    },
    {
      id: 'proc-dent-rct',
      specialtyId: 'dentistry',
      nameAr: 'علاج العصب وحشوة الجذر الروتاري (Root Canal Treatment)',
      nameEn: 'Rotary Endodontic Root Canal Treatment (RCT)',
      category: 'dental_procedure',
      defaultDeviceOrMaterial: 'Endo Motor + Protaper Gold + Apex Locator + Bioceramic Sealer',
      defaultAnesthesia: 'IANB / Local Infiltration (Articaine 4%)',
      defaultTechnique: 'Rubber dam isolation, access opening, working length determination, NaOCl 5.25% irrigation, rotary shaping & obturation',
      defaultFee: 125000,
      requiresConsent: true,
      defaultFollowUpAr: 'تجنب المضغ القاسي على السن المعالج لحين تركيب التاج الواقي.',
      relevantFields: ['anatomicalSite', 'laterality', 'anesthesia', 'deviceOrMaterial', 'technique', 'findings', 'complications', 'consentStatus', 'sessionTracker', 'followUpInstructions'],
      keywords: ['rct', 'endodontic', 'حشوة جذر', 'عصب'],
    },
    {
      id: 'proc-dent-extraction',
      specialtyId: 'dentistry',
      nameAr: 'قلع سن بسيط (Simple Dental Extraction)',
      nameEn: 'Simple Non-Surgical Tooth Extraction',
      category: 'dental_procedure',
      defaultAnesthesia: 'Local Infiltration / Nerve Block',
      defaultTechnique: 'Atraumatic elevation, forceps delivery, curettage & sterile gauze hemostasis',
      defaultFee: 40000,
      requiresConsent: true,
      defaultFollowUpAr: 'العض على الشاش 45 دقيقة، عدم المضمضة أو التدخين أو شرب الساخن أول 24 ساعة.',
      relevantFields: ['anatomicalSite', 'laterality', 'anesthesia', 'technique', 'complications', 'consentStatus', 'followUpInstructions'],
      keywords: ['extraction', 'قلع'],
    },
    {
      id: 'proc-dent-surg-ext',
      specialtyId: 'dentistry',
      nameAr: 'قلع جراحي لضرس العقل المطمور (Surgical Extraction)',
      nameEn: 'Surgical Extraction of Impacted Tooth',
      category: 'dental_procedure',
      defaultAnesthesia: 'Inferior Alveolar + Long Buccal Nerve Block',
      defaultTechnique: 'Mucoperiosteal flap, bone guttering, tooth sectioning, saline irrigation & 3-0 silk/vicryl suturing',
      defaultFee: 100000,
      requiresConsent: true,
      defaultFollowUpAr: 'كمادات ثلج أول 6 ساعات، إزالة الخيوط بعد 7 أيام.',
      relevantFields: ['anatomicalSite', 'laterality', 'anesthesia', 'technique', 'deviceOrMaterial', 'findings', 'complications', 'consentStatus', 'followUpInstructions'],
      keywords: ['surgical extraction', 'wisdom tooth', 'ضرس عقل', 'قلع جراحي'],
    },
    {
      id: 'proc-dent-crown',
      specialtyId: 'dentistry',
      nameAr: 'تحضير وتغليف تاج زيركون / إيماكس (Crown Preparation)',
      nameEn: 'Crown / Veneer Preparation & Impression',
      category: 'dental_procedure',
      defaultDeviceOrMaterial: 'CAD/CAM Monolithic Zirconia / IPS e.max',
      defaultAnesthesia: 'Local Infiltration',
      defaultFee: 150000,
      requiresConsent: true,
      relevantFields: ['anatomicalSite', 'anesthesia', 'deviceOrMaterial', 'technique', 'consentStatus', 'sessionTracker', 'followUpInstructions'],
      keywords: ['crown', 'zirconia', 'veneer', 'تغليف', 'فينير'],
    },
    {
      id: 'proc-dent-implant',
      specialtyId: 'dentistry',
      nameAr: 'زراعة الأسنان (Dental Implant Placement)',
      nameEn: 'Endosseous Dental Implant Placement',
      category: 'dental_procedure',
      defaultDeviceOrMaterial: 'Titanium Fixture (Straumann / Osstem / Dentium)',
      defaultAnesthesia: 'Local Infiltration / Block',
      defaultTechnique: 'Sequential osteotomy drilling under copious saline irrigation, fixture placement at 35 Ncm torque',
      defaultFee: 450000,
      requiresConsent: true,
      relevantFields: ['anatomicalSite', 'laterality', 'anesthesia', 'deviceOrMaterial', 'parameters', 'technique', 'findings', 'complications', 'consentStatus', 'followUpInstructions'],
      keywords: ['implant', 'زراعة اسنان'],
    },
    {
      id: 'proc-dent-perio',
      specialtyId: 'dentistry',
      nameAr: 'تجريف لثوي عميق وإجراءات النسج الداعمة (Periodontal Therapy)',
      nameEn: 'Subgingival Curettage / Root Planing (SRP)',
      category: 'dental_procedure',
      defaultAnesthesia: 'Topical / Local Infiltration',
      defaultFee: 75000,
      relevantFields: ['anatomicalSite', 'anesthesia', 'technique', 'findings', 'followUpInstructions'],
      keywords: ['periodontal', 'curettage', 'لثة'],
    },
    {
      id: 'proc-dent-la',
      specialtyId: 'dentistry',
      nameAr: 'تخدير موضعي / إحصار عصبي سني (Local Anesthesia)',
      nameEn: 'Dental Local Anesthesia / Nerve Block',
      category: 'dental_procedure',
      defaultDeviceOrMaterial: 'Lidocaine 2% or Articaine 4% with Epinephrine 1:100,000',
      defaultFee: 0,
      relevantFields: ['anatomicalSite', 'laterality', 'anesthesia', 'complications'],
      keywords: ['anesthesia', 'nerve block', 'تخدير'],
    },
    {
      id: 'proc-dent-xray',
      specialtyId: 'dentistry',
      nameAr: 'تصوير شعاعي سني رقمي (Dental Radiography RVG/OPG)',
      nameEn: 'Digital Intraoral Periapical / Bitewing Radiography',
      category: 'dental_procedure',
      defaultDeviceOrMaterial: 'Digital RVG Sensor',
      defaultFee: 10000,
      relevantFields: ['anatomicalSite', 'findings'],
      keywords: ['rvg', 'radiography', 'اشعة سن'],
    },
  ],

  dermatology: [
    {
      id: 'proc-derm-dermoscopy',
      specialtyId: 'dermatology',
      nameAr: 'فحص الديرموسكوب الرقمي (Dermoscopy)',
      nameEn: 'Polarized Digital Dermoscopy',
      category: 'skin_therapy',
      defaultDeviceOrMaterial: 'DermLite Polarized Dermatoscope',
      defaultFee: 25000,
      relevantFields: ['anatomicalSite', 'laterality', 'findings', 'followUpInstructions'],
      keywords: ['dermoscopy', 'ديرموسكوب'],
    },
    {
      id: 'proc-derm-biopsy',
      specialtyId: 'dermatology',
      nameAr: 'خزعة جلدية تشخيصية (Skin Punch / Shave Biopsy)',
      nameEn: 'Skin Punch / Excisional Biopsy',
      category: 'skin_therapy',
      defaultAnesthesia: 'Lidocaine 1-2% Local Infiltration',
      defaultTechnique: '4mm sterile punch biopsy, 10% neutral buffered formalin fixation, 4-0 nylon closure',
      defaultFee: 75000,
      requiresConsent: true,
      relevantFields: ['anatomicalSite', 'laterality', 'anesthesia', 'technique', 'findings', 'complications', 'consentStatus', 'followUpInstructions'],
      keywords: ['biopsy', 'خزعة جلدية'],
    },
    {
      id: 'proc-derm-cryo',
      specialtyId: 'dermatology',
      nameAr: 'الكوي بالتبريد بالنتروجين السائل (Cryotherapy)',
      nameEn: 'Liquid Nitrogen Cryotherapy',
      category: 'skin_therapy',
      defaultDeviceOrMaterial: 'Liquid Nitrogen (-196°C) Spray',
      defaultParameters: '2 Freeze-Thaw Cycles x 15-20s',
      defaultFee: 40000,
      relevantFields: ['anatomicalSite', 'laterality', 'parameters', 'complications', 'sessionTracker', 'followUpInstructions'],
      keywords: ['cryotherapy', 'تبريد', 'ثآليل'],
    },
    {
      id: 'proc-derm-cautery',
      specialtyId: 'dermatology',
      nameAr: 'الكوي الكهربائي / التردد الراديوي (Electrocautery)',
      nameEn: 'Electrocautery / RF Ablation of Skin Lesions',
      category: 'skin_therapy',
      defaultAnesthesia: 'Topical EMLA / Local Lidocaine',
      defaultFee: 50000,
      requiresConsent: true,
      relevantFields: ['anatomicalSite', 'anesthesia', 'deviceOrMaterial', 'complications', 'consentStatus', 'followUpInstructions'],
      keywords: ['electrocautery', 'كوي كهربائي'],
    },
    {
      id: 'proc-derm-peel',
      specialtyId: 'dermatology',
      nameAr: 'التقشير الكيميائي الطبي (Chemical Peel)',
      nameEn: 'Medical Chemical Peel (Glycolic / Salicylic / TCA / Cosmelan)',
      category: 'skin_therapy',
      defaultDeviceOrMaterial: 'Salicylic 20% / TCA 15% / Cosmelan',
      defaultFee: 100000,
      requiresConsent: true,
      defaultFollowUpAr: 'استخدام مرطب طبي وواقي شمس SPF 50+ وتجنب نزع القشور يدوياً.',
      relevantFields: ['anatomicalSite', 'deviceOrMaterial', 'parameters', 'consentStatus', 'sessionTracker', 'followUpInstructions'],
      keywords: ['peel', 'تقشير كيميائي'],
    },
    {
      id: 'proc-derm-laser',
      specialtyId: 'dermatology',
      nameAr: 'جلسة ليزر طبي (إزالة شعر / فراكشنال CO2 / بيكوشور)',
      nameEn: 'Medical Laser Procedure (GentleMax / Fractional CO2 / Pico)',
      category: 'laser',
      defaultDeviceOrMaterial: 'Candela GentleMax Pro / DEKA SmartXide CO2',
      defaultParameters: 'Spot 18mm, Fluence 14 J/cm², DCD Cooling',
      defaultFee: 125000,
      requiresConsent: true,
      relevantFields: ['anatomicalSite', 'deviceOrMaterial', 'parameters', 'anesthesia', 'complications', 'consentStatus', 'sessionTracker', 'followUpInstructions'],
      keywords: ['laser', 'ليزر', 'فراكشنال'],
    },
    {
      id: 'proc-derm-il-inj',
      specialtyId: 'dermatology',
      nameAr: 'حقن موضعي داخل الآفة (Intralesional Steroid / PRP Injection)',
      nameEn: 'Intralesional Triamcinolone / PRP Injection',
      category: 'injection',
      defaultDeviceOrMaterial: 'Triamcinolone Acetonide 10mg/ml or Activated PRP',
      defaultFee: 60000,
      requiresConsent: true,
      relevantFields: ['anatomicalSite', 'laterality', 'deviceOrMaterial', 'parameters', 'complications', 'consentStatus', 'sessionTracker', 'followUpInstructions'],
      keywords: ['intralesional', 'kenalog', 'prp', 'حقن'],
    },
    {
      id: 'proc-derm-lesion-exc',
      specialtyId: 'dermatology',
      nameAr: 'استئصال آفة جلدية جراحياً (Skin Lesion Removal)',
      nameEn: 'Minor Surgical Skin Lesion Excision',
      category: 'skin_therapy',
      defaultAnesthesia: 'Local Lidocaine 2% + Epinephrine',
      defaultFee: 90000,
      requiresConsent: true,
      relevantFields: ['anatomicalSite', 'laterality', 'anesthesia', 'technique', 'findings', 'complications', 'consentStatus', 'followUpInstructions'],
      keywords: ['excision', 'lesion removal', 'استئصال'],
    },
    {
      id: 'proc-derm-wound',
      specialtyId: 'dermatology',
      nameAr: 'عناية وتضميد الجروح والقرح الجلدية (Wound Care)',
      nameEn: 'Specialized Dermatologic Wound & Ulcer Care',
      category: 'skin_therapy',
      defaultFee: 30000,
      relevantFields: ['anatomicalSite', 'technique', 'findings', 'followUpInstructions'],
      keywords: ['wound care', 'قرحة', 'تضميد'],
    },
  ],

  plastic_surgery: [
    {
      id: 'proc-plast-filler',
      specialtyId: 'plastic_surgery',
      nameAr: 'حقن الفيلر التجميلي (Dermal Hyaluronic Acid Filler)',
      nameEn: 'Hyaluronic Acid Dermal Filler Injection',
      category: 'injection',
      defaultDeviceOrMaterial: 'Juvederm / Restylane / Stylage (1-2 ml)',
      defaultAnesthesia: 'Topical Lidocaine / Infraorbital Block',
      defaultTechnique: '22G blunt cannula / 30G needle with aspiration and vascular safety checks',
      defaultFee: 250000,
      requiresConsent: true,
      relevantFields: ['anatomicalSite', 'laterality', 'anesthesia', 'deviceOrMaterial', 'parameters', 'technique', 'complications', 'consentStatus', 'followUpInstructions'],
      keywords: ['filler', 'فيلر', 'شفاه', 'تكساس'],
    },
    {
      id: 'proc-plast-botox',
      specialtyId: 'plastic_surgery',
      nameAr: 'حقن البوتوكس الطبي والتجميلي (Botulinum Toxin Injection)',
      nameEn: 'Botulinum Toxin Type A Injection',
      category: 'injection',
      defaultDeviceOrMaterial: 'Allergan Botox / Dysport',
      defaultParameters: '40-50 Units across Frontalis, Glabella & Lateral Canthus',
      defaultFee: 200000,
      requiresConsent: true,
      relevantFields: ['anatomicalSite', 'deviceOrMaterial', 'parameters', 'complications', 'consentStatus', 'followUpInstructions'],
      keywords: ['botox', 'بوتوكس'],
    },
    {
      id: 'proc-plast-threads',
      specialtyId: 'plastic_surgery',
      nameAr: 'شد الوجه بالخيوط التجميلية (Thread Lift)',
      nameEn: 'PDO / Aptos Thread Lifting',
      category: 'surgical_aesthetic',
      defaultAnesthesia: 'Local Lidocaine + Epinephrine Entry-Point Anesthesia',
      defaultDeviceOrMaterial: 'Aptos Visage / Mint PDO Cog Threads',
      defaultFee: 500000,
      requiresConsent: true,
      relevantFields: ['anatomicalSite', 'laterality', 'anesthesia', 'deviceOrMaterial', 'parameters', 'technique', 'complications', 'consentStatus', 'followUpInstructions'],
      keywords: ['threads', 'خيوط شد'],
    },
    {
      id: 'proc-plast-rhinoplasty',
      specialtyId: 'plastic_surgery',
      nameAr: 'تجميل الأنف وتعديل الحاجز (Septorhinoplasty)',
      nameEn: 'Open / Closed Septorhinoplasty',
      category: 'surgical_aesthetic',
      defaultAnesthesia: 'General Anesthesia',
      defaultFee: 2500000,
      requiresConsent: true,
      relevantFields: ['anatomicalSite', 'anesthesia', 'technique', 'findings', 'complications', 'consentStatus', 'followUpInstructions'],
      keywords: ['rhinoplasty', 'تجميل انف'],
    },
    {
      id: 'proc-plast-bleph',
      specialtyId: 'plastic_surgery',
      nameAr: 'تجميل الجفون (Upper / Lower Blepharoplasty)',
      nameEn: 'Upper / Lower Eyelid Blepharoplasty',
      category: 'surgical_aesthetic',
      defaultAnesthesia: 'Local Anesthesia with Sedation',
      defaultFee: 750000,
      requiresConsent: true,
      relevantFields: ['anatomicalSite', 'laterality', 'anesthesia', 'technique', 'complications', 'consentStatus', 'followUpInstructions'],
      keywords: ['blepharoplasty', 'جفون'],
    },
    {
      id: 'proc-plast-scar',
      specialtyId: 'plastic_surgery',
      nameAr: 'ترميم الندبات الجراحية والحروق (Scar Revision)',
      nameEn: 'Surgical Scar Revision & Z-Plasty',
      category: 'surgical_aesthetic',
      defaultAnesthesia: 'Local Anesthesia',
      defaultFee: 300000,
      requiresConsent: true,
      relevantFields: ['anatomicalSite', 'anesthesia', 'technique', 'findings', 'complications', 'consentStatus', 'followUpInstructions'],
      keywords: ['scar revision', 'ندبات'],
    },
  ],

  cardiology: [
    {
      id: 'proc-cardio-ecg',
      specialtyId: 'cardiology',
      nameAr: 'تخطيط القلب الكهربائي 12 مسرى (12-Lead ECG)',
      nameEn: '12-Lead Resting Electrocardiogram (ECG)',
      category: 'general_procedure',
      defaultDeviceOrMaterial: '12-Channel Digital ECG (25 mm/s, 10 mm/mV)',
      defaultFee: 15000,
      relevantFields: ['deviceOrMaterial', 'findings', 'followUpInstructions'],
      keywords: ['ecg', 'ekg', 'تخطيط قلب'],
    },
    {
      id: 'proc-cardio-echo',
      specialtyId: 'cardiology',
      nameAr: 'إيكو القلب الملون بالدوبلر (Transthoracic Echocardiography)',
      nameEn: 'Transthoracic Echocardiography (TTE + Color Doppler)',
      category: 'general_procedure',
      defaultDeviceOrMaterial: 'Phased Array Cardiac Probe + Doppler',
      defaultFee: 50000,
      relevantFields: ['deviceOrMaterial', 'findings', 'followUpInstructions'],
      keywords: ['echo', 'echocardiography', 'ايكو قلب'],
    },
    {
      id: 'proc-cardio-holter',
      specialtyId: 'cardiology',
      nameAr: 'مراقبة هولتر لنظم القلب 24–72 ساعة (Holter Monitoring)',
      nameEn: 'Ambulatory 24-72h Holter ECG Monitoring',
      category: 'general_procedure',
      defaultFee: 75000,
      relevantFields: ['deviceOrMaterial', 'parameters', 'findings', 'followUpInstructions'],
      keywords: ['holter', 'هولتر'],
    },
    {
      id: 'proc-cardio-abpm',
      specialtyId: 'cardiology',
      nameAr: 'جهاز مراقبة ضغط الدم المتنقل 24 ساعة (ABPM)',
      nameEn: '24-Hour Ambulatory Blood Pressure Monitoring (ABPM)',
      category: 'general_procedure',
      defaultFee: 50000,
      relevantFields: ['deviceOrMaterial', 'parameters', 'findings', 'followUpInstructions'],
      keywords: ['abpm', 'مراقبة ضغط'],
    },
    {
      id: 'proc-cardio-stress',
      specialtyId: 'cardiology',
      nameAr: 'اختبار الجهد القلبي (Exercise Stress Testing)',
      nameEn: 'Treadmill Exercise Stress Test (Bruce Protocol)',
      category: 'general_procedure',
      defaultParameters: 'Bruce Protocol — Target HR 85% Predicted',
      defaultFee: 60000,
      requiresConsent: true,
      relevantFields: ['parameters', 'findings', 'complications', 'consentStatus', 'followUpInstructions'],
      keywords: ['stress test', 'تريدمل', 'جهد قلبي'],
    },
    {
      id: 'proc-cardio-cardioversion',
      specialtyId: 'cardiology',
      nameAr: 'توثيق تقويم نظم القلب (Cardioversion Documentation)',
      nameEn: 'Synchronized Electrical / Pharmacological Cardioversion Documentation',
      category: 'general_procedure',
      requiresConsent: true,
      relevantFields: ['anesthesia', 'parameters', 'findings', 'complications', 'consentStatus', 'followUpInstructions'],
      keywords: ['cardioversion', 'تقويم نظم'],
    },
  ],

  general_surgery: [
    {
      id: 'proc-surg-wound',
      specialtyId: 'general_surgery',
      nameAr: 'تقييم وعناية الجروح والتنضير (Wound Management & Debridement)',
      nameEn: 'Surgical Wound Management & Debridement',
      category: 'general_procedure',
      defaultAnesthesia: 'Local / Topical',
      defaultFee: 35000,
      relevantFields: ['anatomicalSite', 'laterality', 'anesthesia', 'technique', 'findings', 'complications', 'followUpInstructions'],
      keywords: ['wound', 'debridement', 'جرح', 'تنضير'],
    },
    {
      id: 'proc-surg-suture',
      specialtyId: 'general_surgery',
      nameAr: 'خياطة الجروح وإزالة الخيوط (Suturing / Suture Removal)',
      nameEn: 'Laceration Repair & Surgical Suturing',
      category: 'general_procedure',
      defaultAnesthesia: 'Local Lidocaine 1-2% Infiltration',
      defaultDeviceOrMaterial: '3-0 / 4-0 Nylon or Vicryl',
      defaultFee: 50000,
      requiresConsent: true,
      relevantFields: ['anatomicalSite', 'laterality', 'anesthesia', 'deviceOrMaterial', 'technique', 'complications', 'consentStatus', 'followUpInstructions'],
      keywords: ['suturing', 'خياطة', 'غرز'],
    },
    {
      id: 'proc-surg-dressing',
      specialtyId: 'general_surgery',
      nameAr: 'تضميد جراحي معقم (Sterile Surgical Dressing)',
      nameEn: 'Aseptic Post-Operative Dressing Change',
      category: 'general_procedure',
      defaultFee: 15000,
      relevantFields: ['anatomicalSite', 'findings', 'followUpInstructions'],
      keywords: ['dressing', 'تضميد', 'غيار جرح'],
    },
    {
      id: 'proc-surg-drain',
      specialtyId: 'general_surgery',
      nameAr: 'وضع أو إزالة مفجر جراحي (Drain Insertion / Removal)',
      nameEn: 'Surgical Drain Insertion / Removal',
      category: 'general_procedure',
      defaultAnesthesia: 'Local Anesthesia',
      requiresConsent: true,
      relevantFields: ['anatomicalSite', 'laterality', 'anesthesia', 'technique', 'findings', 'complications', 'consentStatus', 'followUpInstructions'],
      keywords: ['drain', 'مفجر'],
    },
    {
      id: 'proc-surg-abscess',
      specialtyId: 'general_surgery',
      nameAr: 'شق وتفريغ خراج جراحي (Abscess Incision & Drainage)',
      nameEn: 'Abscess Incision & Drainage (I&D)',
      category: 'general_procedure',
      defaultAnesthesia: 'Local Ring Block',
      defaultTechnique: 'Cruciate/linear incision, breaking loculations, saline washout & ribbon gauze packing',
      defaultFee: 75000,
      requiresConsent: true,
      relevantFields: ['anatomicalSite', 'laterality', 'anesthesia', 'technique', 'findings', 'complications', 'consentStatus', 'followUpInstructions'],
      keywords: ['abscess', 'i&d', 'خراج'],
    },
    {
      id: 'proc-surg-minor',
      specialtyId: 'general_surgery',
      nameAr: 'عملية جراحية صغرى (استئصال كيس دهني / ورم شحمي / ظفر ناشب)',
      nameEn: 'Minor Surgical Excision (Sebaceous Cyst / Lipoma / Ingrown Nail)',
      category: 'general_procedure',
      defaultAnesthesia: 'Local Lidocaine 2%',
      defaultFee: 120000,
      requiresConsent: true,
      relevantFields: ['anatomicalSite', 'laterality', 'anesthesia', 'technique', 'findings', 'complications', 'consentStatus', 'followUpInstructions'],
      keywords: ['lipoma', 'cyst', 'minor surgery', 'كيس دهني', 'ظفر'],
    },
    {
      id: 'proc-surg-preop',
      specialtyId: 'general_surgery',
      nameAr: 'تقييم جراحي وتحضير ما قبل العملية (Preoperative Assessment)',
      nameEn: 'Preoperative Surgical Fitness & Risk Assessment',
      category: 'general_procedure',
      defaultFee: 25000,
      requiresConsent: true,
      relevantFields: ['anatomicalSite', 'findings', 'consentStatus', 'followUpInstructions'],
      keywords: ['preop', 'تحضير عملية'],
    },
  ],

  orthopedics: [
    {
      id: 'proc-ortho-joint-exam',
      specialtyId: 'orthopedics',
      nameAr: 'فحص مفصل تخصصي وتقييم وظيفي (Joint & Functional Assessment)',
      nameEn: 'Focused Orthopedic Joint & Functional Assessment',
      category: 'general_procedure',
      defaultFee: 25000,
      relevantFields: ['anatomicalSite', 'laterality', 'findings', 'followUpInstructions'],
      keywords: ['joint exam', 'فحص مفصل'],
    },
    {
      id: 'proc-ortho-injection',
      specialtyId: 'orthopedics',
      nameAr: 'حقن داخل المفصل (هيالورونيك / PRP / كورتيزون موضعي)',
      nameEn: 'Intra-Articular Joint Injection (HA / PRP / Corticosteroid)',
      category: 'injection',
      defaultAnesthesia: 'Aseptic Prep + Local Skin Anesthesia',
      defaultDeviceOrMaterial: 'Hyaluronic Acid / PRP / Triamcinolone 40mg',
      defaultFee: 125000,
      requiresConsent: true,
      relevantFields: ['anatomicalSite', 'laterality', 'anesthesia', 'deviceOrMaterial', 'technique', 'complications', 'consentStatus', 'followUpInstructions'],
      keywords: ['joint injection', 'حقن مفصل', 'زيت الركبة', 'prp'],
    },
    {
      id: 'proc-ortho-splint',
      specialtyId: 'orthopedics',
      nameAr: 'وضع جبيرة طبية ساندة (Splint Application)',
      nameEn: 'Orthopedic Backslab / Splint Application',
      category: 'general_procedure',
      defaultDeviceOrMaterial: 'POP / Thermoplastic Splint + Padding',
      defaultFee: 45000,
      relevantFields: ['anatomicalSite', 'laterality', 'deviceOrMaterial', 'findings', 'complications', 'followUpInstructions'],
      keywords: ['splint', 'جبيرة'],
    },
    {
      id: 'proc-ortho-cast',
      specialtyId: 'orthopedics',
      nameAr: 'تجبير بالجبس الكامل / الفايبركلاس (Cast Application)',
      nameEn: 'Circular Fiberglass / POP Cast Immobilization',
      category: 'general_procedure',
      defaultDeviceOrMaterial: 'Synthetic Fiberglass Cast Roll',
      defaultFee: 75000,
      requiresConsent: true,
      defaultFollowUpAr: 'مراجعة فورية عند حدوث تورم شديد في الأصابع، خدر، زرقة، أو ألم متزايد تحت الجبس.',
      relevantFields: ['anatomicalSite', 'laterality', 'deviceOrMaterial', 'complications', 'consentStatus', 'followUpInstructions'],
      keywords: ['cast', 'جبس'],
    },
    {
      id: 'proc-ortho-reduction',
      specialtyId: 'orthopedics',
      nameAr: 'رد كسر أو خلع مغلق وتوثيق ما بعد الرد (Closed Fracture Reduction)',
      nameEn: 'Closed Fracture / Dislocation Reduction Documentation',
      category: 'general_procedure',
      defaultAnesthesia: 'Hematoma Block / Procedural Sedation',
      requiresConsent: true,
      relevantFields: ['anatomicalSite', 'laterality', 'anesthesia', 'technique', 'findings', 'complications', 'consentStatus', 'followUpInstructions'],
      keywords: ['reduction', 'رد كسر', 'خلع'],
    },
    {
      id: 'proc-ortho-aspiration',
      specialtyId: 'orthopedics',
      nameAr: 'بزل وسحب سائل المفصل (Joint Aspiration / Arthrocentesis)',
      nameEn: 'Diagnostic / Therapeutic Arthrocentesis',
      category: 'general_procedure',
      defaultAnesthesia: 'Aseptic Prep + Local Lidocaine',
      defaultFee: 60000,
      requiresConsent: true,
      relevantFields: ['anatomicalSite', 'laterality', 'anesthesia', 'technique', 'findings', 'complications', 'consentStatus', 'followUpInstructions'],
      keywords: ['aspiration', 'arthrocentesis', 'سحب سائل'],
    },
  ],

  ent: [
    {
      id: 'proc-ent-otoscopy',
      specialtyId: 'ent',
      nameAr: 'تنظير وفحص الأذن المجهري (Microscopic Otoscopy)',
      nameEn: 'Microscopic / Video Otoscopy',
      category: 'general_procedure',
      defaultFee: 20000,
      relevantFields: ['laterality', 'findings', 'followUpInstructions'],
      keywords: ['otoscopy', 'تنظير اذن'],
    },
    {
      id: 'proc-ent-nasal-endo',
      specialtyId: 'ent',
      nameAr: 'تنظير الأنف والجيوب المرن/الصلب (Nasal Endoscopy)',
      nameEn: 'Diagnostic Rigid / Flexible Nasal Endoscopy',
      category: 'general_procedure',
      defaultAnesthesia: 'Topical Xylocaine 4% + Oxymetazoline Nasal Decongestant',
      defaultFee: 40000,
      requiresConsent: true,
      relevantFields: ['laterality', 'anesthesia', 'deviceOrMaterial', 'findings', 'complications', 'consentStatus', 'followUpInstructions'],
      keywords: ['nasal endoscopy', 'تنظير انف'],
    },
    {
      id: 'proc-ent-ear-irrig',
      specialtyId: 'ent',
      nameAr: 'غسل وشفط شمع الأذن (Ear Irrigation / Microsuction)',
      nameEn: 'Microscopic Ear Wax Suction / Irrigation',
      category: 'general_procedure',
      defaultFee: 25000,
      relevantFields: ['laterality', 'technique', 'findings', 'complications', 'followUpInstructions'],
      keywords: ['ear irrigation', 'microsuction', 'غسل اذن', 'شمع'],
    },
    {
      id: 'proc-ent-fb',
      specialtyId: 'ent',
      nameAr: 'استخراج جسم غريب من الأذن أو الأنف أو الحلق (Foreign Body Removal)',
      nameEn: 'ENT Foreign Body Extraction',
      category: 'general_procedure',
      defaultFee: 40000,
      requiresConsent: true,
      relevantFields: ['anatomicalSite', 'laterality', 'anesthesia', 'technique', 'findings', 'complications', 'consentStatus', 'followUpInstructions'],
      keywords: ['foreign body', 'جسم غريب'],
    },
    {
      id: 'proc-ent-audiometry',
      specialtyId: 'ent',
      nameAr: 'تخطيط السمع وضغط الأذن الوسطى (Audiometry & Tympanometry)',
      nameEn: 'Pure Tone Audiometry & Tympanometry',
      category: 'general_procedure',
      defaultFee: 30000,
      relevantFields: ['laterality', 'findings', 'followUpInstructions'],
      keywords: ['audiometry', 'تخطيط سمع'],
    },
    {
      id: 'proc-ent-laryngoscopy',
      specialtyId: 'ent',
      nameAr: 'تنظير الحنجرة والأحبال الصوتية (Fiberoptic Laryngoscopy)',
      nameEn: 'Flexible Fiberoptic Laryngoscopy',
      category: 'general_procedure',
      defaultAnesthesia: 'Topical Lidocaine Nasal/Pharyngeal Spray',
      defaultFee: 45000,
      requiresConsent: true,
      relevantFields: ['anesthesia', 'deviceOrMaterial', 'findings', 'complications', 'consentStatus', 'followUpInstructions'],
      keywords: ['laryngoscopy', 'تنظير حنجرة'],
    },
  ],

  obgyn: [
    {
      id: 'proc-obgyn-speculum',
      specialtyId: 'obgyn',
      nameAr: 'فحص المنظار المهبلي وعنق الرحم (Speculum Examination)',
      nameEn: 'Sterile Speculum & Pelvic Examination',
      category: 'general_procedure',
      defaultFee: 20000,
      requiresConsent: true,
      relevantFields: ['findings', 'consentStatus', 'followUpInstructions'],
      keywords: ['speculum', 'فحص مهبلي'],
    },
    {
      id: 'proc-obgyn-pap',
      specialtyId: 'obgyn',
      nameAr: 'مسحة عنق الرحم للفحص الوقائي (Cervical Screening / Pap Smear)',
      nameEn: 'Liquid-Based Cervical Cytology (Pap Smear)',
      category: 'general_procedure',
      defaultFee: 35000,
      requiresConsent: true,
      relevantFields: ['technique', 'findings', 'consentStatus', 'followUpInstructions'],
      keywords: ['pap smear', 'cervical screening', 'مسحة عنق الرحم'],
    },
    {
      id: 'proc-obgyn-us',
      specialtyId: 'obgyn',
      nameAr: 'سونار الحوض أو متابعة الحمل (Obstetric / Pelvic Ultrasound)',
      nameEn: 'Transabdominal / Transvaginal Obstetric & Pelvic Ultrasound',
      category: 'general_procedure',
      defaultFee: 30000,
      relevantFields: ['deviceOrMaterial', 'technique', 'findings', 'followUpInstructions'],
      keywords: ['ultrasound', 'سونار حمل', 'سونار حوض'],
    },
    {
      id: 'proc-obgyn-antenatal',
      specialtyId: 'obgyn',
      nameAr: 'تقييم متابعة الحمل ونبض الجنين (Antenatal Assessment & CTG)',
      nameEn: 'Structured Antenatal Assessment & Fetal Heart Rate Monitoring',
      category: 'general_procedure',
      defaultFee: 25000,
      relevantFields: ['findings', 'followUpInstructions'],
      keywords: ['antenatal', 'ctg', 'متابعة حمل'],
    },
    {
      id: 'proc-obgyn-iud',
      specialtyId: 'obgyn',
      nameAr: 'تركيب أو إزالة اللولب / وسائل تنظيم الأسرة (Contraceptive Procedure)',
      nameEn: 'IUD Insertion / Removal / Subdermal Implant',
      category: 'general_procedure',
      defaultDeviceOrMaterial: 'Copper T380A / Levonorgestrel IUS',
      defaultFee: 75000,
      requiresConsent: true,
      relevantFields: ['deviceOrMaterial', 'technique', 'findings', 'complications', 'consentStatus', 'followUpInstructions'],
      keywords: ['iud', 'لولب', 'تنظيم اسرة'],
    },
    {
      id: 'proc-obgyn-colposcopy',
      specialtyId: 'obgyn',
      nameAr: 'تنظير عنق الرحم المكبر (Colposcopy Documentation)',
      nameEn: 'Diagnostic Colposcopy (+/- Acetic Acid / Biopsy)',
      category: 'general_procedure',
      defaultFee: 60000,
      requiresConsent: true,
      relevantFields: ['technique', 'findings', 'complications', 'consentStatus', 'followUpInstructions'],
      keywords: ['colposcopy', 'تنظير عنق الرحم'],
    },
  ],

  ophthalmology: [
    {
      id: 'proc-ophth-va',
      specialtyId: 'ophthalmology',
      nameAr: 'قياس حدة الإبصار والانكسار (Visual Acuity & Refraction)',
      nameEn: 'Visual Acuity & Automated / Subjective Refraction',
      category: 'general_procedure',
      defaultFee: 20000,
      relevantFields: ['laterality', 'findings', 'followUpInstructions'],
      keywords: ['visual acuity', 'refraction', 'فحص بصر', 'نظارات'],
    },
    {
      id: 'proc-ophth-tono',
      specialtyId: 'ophthalmology',
      nameAr: 'قياس ضغط العين (Tonometry)',
      nameEn: 'Goldmann Applanation / Air-Puff Tonometry',
      category: 'general_procedure',
      defaultAnesthesia: 'Topical Proparacaine 0.5% Eye Drops (if applanation)',
      defaultFee: 15000,
      relevantFields: ['laterality', 'anesthesia', 'deviceOrMaterial', 'findings', 'followUpInstructions'],
      keywords: ['tonometry', 'iop', 'ضغط العين'],
    },
    {
      id: 'proc-ophth-slit',
      specialtyId: 'ophthalmology',
      nameAr: 'فحص المصباح الشقي للجزء الأمامي (Slit-Lamp Examination)',
      nameEn: 'Slit-Lamp Biomicroscopy',
      category: 'general_procedure',
      defaultFee: 20000,
      relevantFields: ['laterality', 'findings', 'followUpInstructions'],
      keywords: ['slit lamp', 'مصباح شقي'],
    },
    {
      id: 'proc-ophth-fundus',
      specialtyId: 'ophthalmology',
      nameAr: 'فحص قاع العين والشبكية الموسع (Dilated Fundoscopy)',
      nameEn: 'Dilated Fundus Examination (Direct / Indirect)',
      category: 'general_procedure',
      defaultDeviceOrMaterial: 'Tropicamide 1% Mydriatic + 90D Lens',
      defaultFee: 25000,
      relevantFields: ['laterality', 'deviceOrMaterial', 'findings', 'followUpInstructions'],
      keywords: ['fundoscopy', 'قاع العين', 'شبكية'],
    },
    {
      id: 'proc-ophth-oct',
      specialtyId: 'ophthalmology',
      nameAr: 'تصوير الشبكية والعصب البصري (Retinal Imaging / OCT)',
      nameEn: 'Macular & Optic Nerve Head OCT / Fundus Photography',
      category: 'general_procedure',
      defaultDeviceOrMaterial: 'HD-OCT Retinal Scanner',
      defaultFee: 60000,
      relevantFields: ['laterality', 'deviceOrMaterial', 'findings', 'followUpInstructions'],
      keywords: ['oct', 'retinal imaging', 'تصوير شبكية'],
    },
  ],

  urology: [
    {
      id: 'proc-uro-cath',
      specialtyId: 'urology',
      nameAr: 'قسطرة المثانة البولية (Urinary Catheterization)',
      nameEn: 'Aseptic Foley Urinary Catheterization / Exchange',
      category: 'general_procedure',
      defaultAnesthesia: 'Intraurethral Lidocaine 2% Sterile Lubricant Gel',
      defaultDeviceOrMaterial: '16Fr / 18Fr Silicone Foley Catheter',
      defaultFee: 30000,
      requiresConsent: true,
      relevantFields: ['anesthesia', 'deviceOrMaterial', 'findings', 'complications', 'consentStatus', 'followUpInstructions'],
      keywords: ['catheter', 'foley', 'قسطرة بولية'],
    },
    {
      id: 'proc-uro-flow',
      specialtyId: 'urology',
      nameAr: 'تخطيط تدفق البول (Uroflowmetry)',
      nameEn: 'Uroflowmetry & Post-Void Residual (PVR)',
      category: 'general_procedure',
      defaultFee: 35000,
      relevantFields: ['deviceOrMaterial', 'findings', 'followUpInstructions'],
      keywords: ['uroflowmetry', 'تدفق البول'],
    },
    {
      id: 'proc-uro-bladder-us',
      specialtyId: 'urology',
      nameAr: 'تقييم المثانة والبروستات والكلى بالسونار (Bladder & Prostate Assessment)',
      nameEn: 'KUB, Prostate Volume & PVR Ultrasound Assessment',
      category: 'general_procedure',
      defaultFee: 30000,
      relevantFields: ['deviceOrMaterial', 'findings', 'followUpInstructions'],
      keywords: ['bladder', 'prostate', 'سونار كلى'],
    },
    {
      id: 'proc-uro-cysto',
      specialtyId: 'urology',
      nameAr: 'توثيق تنظير المثانة المرن/الصلب (Cystoscopy Documentation)',
      nameEn: 'Flexible / Rigid Diagnostic Cystoscopy Documentation',
      category: 'general_procedure',
      defaultAnesthesia: 'Intraurethral Lidocaine 2% Gel / Sedation',
      defaultFee: 150000,
      requiresConsent: true,
      relevantFields: ['anesthesia', 'deviceOrMaterial', 'technique', 'findings', 'complications', 'consentStatus', 'followUpInstructions'],
      keywords: ['cystoscopy', 'تنظير مثانة'],
    },
  ],

  pediatrics: [
    {
      id: 'proc-peds-growth',
      specialtyId: 'pediatrics',
      nameAr: 'تقييم النمو ومخططات منظمة الصحة العالمية (WHO Growth Assessment)',
      nameEn: 'WHO Anthropometric Growth & Percentile Assessment',
      category: 'general_procedure',
      defaultFee: 0,
      relevantFields: ['findings', 'followUpInstructions'],
      keywords: ['growth', 'who', 'مخطط النمو'],
    },
    {
      id: 'proc-peds-dev',
      specialtyId: 'pediatrics',
      nameAr: 'فحص المعالم التطورية للطفل (Developmental Screening)',
      nameEn: 'Age-Specific Neurodevelopmental Milestone Screening',
      category: 'general_procedure',
      defaultFee: 0,
      relevantFields: ['findings', 'followUpInstructions'],
      keywords: ['developmental', 'milestones', 'معالم التطور'],
    },
    {
      id: 'proc-peds-vaccine',
      specialtyId: 'pediatrics',
      nameAr: 'إعطاء وتوثيق اللقاحات (Vaccination Administration)',
      nameEn: 'Pediatric Immunization Administration & Batch Documentation',
      category: 'injection',
      defaultFee: 20000,
      requiresConsent: true,
      defaultFollowUpAr: 'مراقبة الطفل 15 دقيقة بالعيادة، استخدام كمادات باردة وخافض حرارة عند الحاجة.',
      relevantFields: ['anatomicalSite', 'laterality', 'deviceOrMaterial', 'complications', 'consentStatus', 'followUpInstructions'],
      keywords: ['vaccine', 'immunization', 'لقاح', 'تطعيم'],
    },
    {
      id: 'proc-peds-neb',
      specialtyId: 'pediatrics',
      nameAr: 'جلسة تبخير موسّع قصبات للأطفال (Pediatric Nebulization)',
      nameEn: 'Pediatric Bronchodilator / Hypertonic Saline Nebulization',
      category: 'general_procedure',
      defaultDeviceOrMaterial: 'Salbutamol / Budesonide Nebulizer Solution',
      defaultFee: 10000,
      relevantFields: ['deviceOrMaterial', 'parameters', 'findings', 'followUpInstructions'],
      keywords: ['nebulizer', 'تبخير'],
    },
  ],

  neurology: [
    {
      id: 'proc-neuro-exam',
      specialtyId: 'neurology',
      nameAr: 'فحص عصبي تفصيلي وتقييم القوة والمنعكسات (Neurological Examination)',
      nameEn: 'Comprehensive Structured Neurological Examination',
      category: 'general_procedure',
      defaultFee: 25000,
      relevantFields: ['findings', 'followUpInstructions'],
      keywords: ['neurological exam', 'فحص عصبي'],
    },
    {
      id: 'proc-neuro-cog',
      specialtyId: 'neurology',
      nameAr: 'التقييم المعرفي والذاكرة (Cognitive Assessment — MMSE / MoCA)',
      nameEn: 'Cognitive Screening Assessment (MMSE / MoCA)',
      category: 'general_procedure',
      defaultFee: 25000,
      relevantFields: ['parameters', 'findings', 'followUpInstructions'],
      keywords: ['mmse', 'moca', 'cognitive', 'ذاكرة'],
    },
    {
      id: 'proc-neuro-ncs-emg',
      specialtyId: 'neurology',
      nameAr: 'تخطيط الأعصاب والعضلات (Nerve Conduction Studies & EMG)',
      nameEn: 'Nerve Conduction Studies (NCS) & Electromyography (EMG)',
      category: 'general_procedure',
      defaultFee: 75000,
      requiresConsent: true,
      relevantFields: ['anatomicalSite', 'laterality', 'deviceOrMaterial', 'findings', 'complications', 'consentStatus', 'followUpInstructions'],
      keywords: ['ncs', 'emg', 'تخطيط اعصاب'],
    },
    {
      id: 'proc-neuro-eeg',
      specialtyId: 'neurology',
      nameAr: 'تخطيط الدماغ الكهربائي (Digital EEG)',
      nameEn: 'Digital Scalp Electroencephalography (EEG)',
      category: 'general_procedure',
      defaultFee: 50000,
      relevantFields: ['parameters', 'findings', 'followUpInstructions'],
      keywords: ['eeg', 'تخطيط دماغ'],
    },
  ],

  neurosurgery: [
    {
      id: 'proc-nsurg-spine-assess',
      specialtyId: 'neurosurgery',
      nameAr: 'تقييم جراحي عصبي للعمود الفقري والدماغ (Neurosurgical Assessment)',
      nameEn: 'Focused Neurosurgical Spine & Cranial Assessment',
      category: 'general_procedure',
      defaultFee: 30000,
      relevantFields: ['anatomicalSite', 'laterality', 'findings', 'followUpInstructions'],
      keywords: ['spine', 'neurosurgical', 'عمود فقري'],
    },
    {
      id: 'proc-nsurg-block',
      specialtyId: 'neurosurgery',
      nameAr: 'حقن جذور الأعصاب فوق الجافية (Epidural / Nerve Root Block)',
      nameEn: 'Fluoroscopy-Guided Epidural / Selective Nerve Root Block',
      category: 'injection',
      defaultAnesthesia: 'Local Lidocaine 1%',
      defaultFee: 200000,
      requiresConsent: true,
      relevantFields: ['anatomicalSite', 'laterality', 'anesthesia', 'deviceOrMaterial', 'technique', 'findings', 'complications', 'consentStatus', 'followUpInstructions'],
      keywords: ['epidural', 'nerve block', 'حقن جذور اعصاب'],
    },
    {
      id: 'proc-nsurg-wound',
      specialtyId: 'neurosurgery',
      nameAr: 'فحص ومتابعة جرح جراحة الدماغ/الفقرات وإزالة الخيوط',
      nameEn: 'Post-Craniotomy / Post-Spine Wound Care & Suture Removal',
      category: 'general_procedure',
      defaultFee: 25000,
      relevantFields: ['anatomicalSite', 'findings', 'complications', 'followUpInstructions'],
      keywords: ['wound', 'suture removal', 'جرح فقرات'],
    },
  ],

  internal_medicine: [
    {
      id: 'proc-im-ecg-rbs',
      specialtyId: 'internal_medicine',
      nameAr: 'تخطيط قلب فوري وفحص سكر دم عشوائي (Point-of-Care ECG & RBS)',
      nameEn: 'Point-of-Care 12-Lead ECG & Capillary Blood Glucose',
      category: 'general_procedure',
      defaultFee: 15000,
      relevantFields: ['findings', 'followUpInstructions'],
      keywords: ['ecg', 'rbs', 'سكر عشوائي'],
    },
    {
      id: 'proc-im-foot',
      specialtyId: 'internal_medicine',
      nameAr: 'فحص القدم السكرية (Diabetic Foot Monofilament & Doppler Check)',
      nameEn: 'Diabetic Foot Neuropathy & Vascular Screening',
      category: 'general_procedure',
      defaultFee: 15000,
      relevantFields: ['laterality', 'findings', 'followUpInstructions'],
      keywords: ['diabetic foot', 'قدم سكرية'],
    },
    {
      id: 'proc-im-iv-therapy',
      specialtyId: 'internal_medicine',
      nameAr: 'إعطاء سوائل أو علاج وريدي بالعيادة (In-Clinic IV Infusion)',
      nameEn: 'Monitored In-Clinic Intravenous Infusion / Iron Therapy',
      category: 'injection',
      defaultFee: 25000,
      requiresConsent: true,
      relevantFields: ['deviceOrMaterial', 'parameters', 'complications', 'consentStatus', 'followUpInstructions'],
      keywords: ['iv infusion', 'مغذي', 'حديد وريدي'],
    },
  ],

  gastroenterology: [
    {
      id: 'proc-gi-ogd',
      specialtyId: 'gastroenterology',
      nameAr: 'ناظور المعدة والاثني عشر (Diagnostic OGD Endoscopy)',
      nameEn: 'Upper GI Endoscopy (OGD / EGD) Documentation',
      category: 'general_procedure',
      defaultAnesthesia: 'Topical Pharyngeal Lidocaine +/- Conscious Sedation',
      defaultFee: 250000,
      requiresConsent: true,
      relevantFields: ['anesthesia', 'deviceOrMaterial', 'technique', 'findings', 'complications', 'consentStatus', 'followUpInstructions'],
      keywords: ['ogd', 'egd', 'endoscopy', 'ناظور معدة'],
    },
    {
      id: 'proc-gi-colonoscopy',
      specialtyId: 'gastroenterology',
      nameAr: 'ناظور القولون الكامل (Total Colonoscopy)',
      nameEn: 'Diagnostic / Therapeutic Total Colonoscopy Documentation',
      category: 'general_procedure',
      defaultAnesthesia: 'Conscious Sedation / Propofol',
      defaultFee: 350000,
      requiresConsent: true,
      relevantFields: ['anesthesia', 'deviceOrMaterial', 'technique', 'findings', 'complications', 'consentStatus', 'followUpInstructions'],
      keywords: ['colonoscopy', 'ناظور قولون'],
    },
    {
      id: 'proc-gi-fibroscan',
      specialtyId: 'gastroenterology',
      nameAr: 'فحص تليف وتشحم الكبد (FibroScan / Elastography)',
      nameEn: 'Transient Elastography (FibroScan) Liver Assessment',
      category: 'general_procedure',
      defaultFee: 75000,
      relevantFields: ['parameters', 'findings', 'followUpInstructions'],
      keywords: ['fibroscan', 'elastography', 'تليف كبد'],
    },
  ],

  pulmonology: [
    {
      id: 'proc-pulm-spiro',
      specialtyId: 'pulmonology',
      nameAr: 'فحص وظائف الرئة قبل وبعد الموسع (Spirometry + Bronchodilator)',
      nameEn: 'Spirometry with Pre/Post-Bronchodilator Reversibility',
      category: 'general_procedure',
      defaultFee: 35000,
      relevantFields: ['parameters', 'findings', 'followUpInstructions'],
      keywords: ['spirometry', 'وظائف الرئة'],
    },
    {
      id: 'proc-pulm-neb',
      specialtyId: 'pulmonology',
      nameAr: 'جلسة تبخير موسّعات القصبات وتقييم التشبع الأكسجيني',
      nameEn: 'In-Clinic Bronchodilator Nebulization & Pulse Oximetry',
      category: 'general_procedure',
      defaultFee: 15000,
      relevantFields: ['deviceOrMaterial', 'parameters', 'findings', 'followUpInstructions'],
      keywords: ['nebulization', 'تبخير'],
    },
    {
      id: 'proc-pulm-inhaler-edu',
      specialtyId: 'pulmonology',
      nameAr: 'تقييم وتدريب تقنية البخاخات التنفسية (Inhaler Technique Review)',
      nameEn: 'Inhaler / Spacer Technique Assessment & Education',
      category: 'general_procedure',
      defaultFee: 0,
      relevantFields: ['deviceOrMaterial', 'findings', 'followUpInstructions'],
      keywords: ['inhaler', 'بخاخ'],
    },
  ],

  endocrinology: [
    {
      id: 'proc-endo-thyroid-us',
      specialtyId: 'endocrinology',
      nameAr: 'سونار الغدة الدرقية والرقبة (Thyroid & Neck Ultrasound)',
      nameEn: 'High-Resolution Thyroid & Cervical Lymph Node Ultrasound',
      category: 'general_procedure',
      defaultFee: 30000,
      relevantFields: ['deviceOrMaterial', 'findings', 'followUpInstructions'],
      keywords: ['thyroid ultrasound', 'سونار درقية'],
    },
    {
      id: 'proc-endo-cgm',
      specialtyId: 'endocrinology',
      nameAr: 'تركيب ومراجعة حساس قياس السكر المستمر (CGM Review)',
      nameEn: 'Continuous Glucose Monitoring (CGM) Setup & AGP Review',
      category: 'general_procedure',
      defaultFee: 25000,
      relevantFields: ['deviceOrMaterial', 'parameters', 'findings', 'followUpInstructions'],
      keywords: ['cgm', 'libre', 'حساس سكر'],
    },
    {
      id: 'proc-endo-fnac',
      specialtyId: 'endocrinology',
      nameAr: 'خزعة عقدة الغدة الدرقية بالإبرة الدقيقة (Thyroid FNAC)',
      nameEn: 'Ultrasound-Guided Thyroid Fine Needle Aspiration Cytology',
      category: 'general_procedure',
      defaultAnesthesia: 'Local Skin Anesthesia',
      defaultFee: 90000,
      requiresConsent: true,
      relevantFields: ['anatomicalSite', 'laterality', 'anesthesia', 'technique', 'findings', 'complications', 'consentStatus', 'followUpInstructions'],
      keywords: ['fnac', 'خزعة درقية'],
    },
  ],

  psychiatry: [
    {
      id: 'proc-psych-cbt',
      specialtyId: 'psychiatry',
      nameAr: 'جلسة علاج معرفي سلوكي وتدخل نفسي (CBT Session)',
      nameEn: 'Structured Cognitive Behavioral Therapy (CBT) Session',
      category: 'general_procedure',
      defaultFee: 50000,
      relevantFields: ['technique', 'findings', 'sessionTracker', 'followUpInstructions'],
      keywords: ['cbt', 'علاج معرفي سلوكي'],
    },
    {
      id: 'proc-psych-scales',
      specialtyId: 'psychiatry',
      nameAr: 'تطبيق المقاييس النفسية المعيارية (PHQ-9 / GAD-7 / Y-BOCS)',
      nameEn: 'Standardized Psychometric Rating Scales (PHQ-9 / GAD-7)',
      category: 'general_procedure',
      defaultFee: 20000,
      relevantFields: ['parameters', 'findings', 'followUpInstructions'],
      keywords: ['phq9', 'gad7', 'مقياس نفسي'],
    },
    {
      id: 'proc-psych-risk',
      specialtyId: 'psychiatry',
      nameAr: 'تقييم السلامة والوقاية السريرية (Safety & Risk Assessment)',
      nameEn: 'Structured Psychiatric Safety & Crisis Plan Assessment',
      category: 'general_procedure',
      defaultFee: 0,
      relevantFields: ['findings', 'followUpInstructions'],
      keywords: ['safety plan', 'تقييم سلامة'],
    },
  ],
};

// ============================================================================
// 5. Specialty Investigation Order Sets & Clinical Scoring Systems (Phase 4.5 & 5)
// ============================================================================

export interface InvestigationOrderSet {
  id: string;
  specialtyId: SpecialtyId;
  titleAr: string;
  titleEn: string;
  items: {
    type: 'lab' | 'radiology' | 'pathology';
    extendedCategory?: 'lab' | 'radiology' | 'histopathology' | 'other';
    name: string;
    urgency: 'routine' | 'urgent';
    clinicalIndication?: string;
  }[];
}

export const SPECIALTY_INVESTIGATION_ORDER_SETS: Partial<
  Record<SpecialtyId, InvestigationOrderSet[]>
> = {
  internal_medicine: [
    {
      id: 'os-im-dm-baseline',
      specialtyId: 'internal_medicine',
      titleAr: 'حزمة متابعة السكري الشاملة',
      titleEn: 'Comprehensive Diabetes Follow-Up Panel',
      items: [
        { type: 'lab', name: 'HbA1c & Fasting Blood Sugar (FBS)', urgency: 'routine', clinicalIndication: 'Glycemic control assessment' },
        { type: 'lab', name: 'Renal Function Tests (Urea, Creatinine, eGFR, Electrolytes)', urgency: 'routine', clinicalIndication: 'Diabetic nephropathy screening' },
        { type: 'lab', name: 'Urine Albumin-to-Creatinine Ratio (UACR)', urgency: 'routine', clinicalIndication: 'Microalbuminuria check' },
        { type: 'lab', name: 'Fasting Lipid Profile', urgency: 'routine', clinicalIndication: 'Cardiovascular risk stratification' },
      ],
    },
    {
      id: 'os-im-anemia',
      specialtyId: 'internal_medicine',
      titleAr: 'حزمة تقييم فقر الدم والإعياء',
      titleEn: 'Anemia & Fatigue Workup',
      items: [
        { type: 'lab', name: 'CBC with Peripheral Blood Smear & Reticulocytes', urgency: 'routine' },
        { type: 'lab', name: 'Serum Ferritin, Iron, TIBC', urgency: 'routine' },
        { type: 'lab', name: 'Vitamin B12, Folate & TSH', urgency: 'routine' },
      ],
    },
  ],
  cardiology: [
    {
      id: 'os-cardio-acs',
      specialtyId: 'cardiology',
      titleAr: 'حزمة تقييم ألم الصدر الحاد',
      titleEn: 'Acute Chest Pain / ACS Rule-Out Set',
      items: [
        { type: 'lab', name: 'High-Sensitivity Troponin I (Serial 0h / 2h)', urgency: 'urgent', clinicalIndication: 'Rule out myocardial injury' },
        { type: 'lab', name: 'CBC, RFT, Serum Electrolytes (K+, Mg2+), Lipid Profile', urgency: 'urgent' },
        { type: 'radiology', name: 'Chest X-Ray PA View', urgency: 'urgent' },
        { type: 'radiology', name: 'Transthoracic Echocardiography (TTE)', urgency: 'routine' },
      ],
    },
  ],
  general_surgery: [
    {
      id: 'os-surg-acute-abd',
      specialtyId: 'general_surgery',
      titleAr: 'حزمة تقييم البطن الحاد',
      titleEn: 'Acute Abdomen Surgical Workup',
      items: [
        { type: 'lab', name: 'CBC, Quantitative CRP, Serum Amylase & Lipase', urgency: 'urgent' },
        { type: 'lab', name: 'LFTs, RFTs, Coagulation Profile, Blood Group', urgency: 'urgent' },
        { type: 'radiology', name: 'Abdominal & Pelvic Ultrasound', urgency: 'urgent' },
        { type: 'radiology', name: 'Erect Abdominal X-Ray / Contrast CT Abdomen (if indicated)', urgency: 'urgent' },
      ],
    },
    {
      id: 'os-surg-preop',
      specialtyId: 'general_surgery',
      titleAr: 'حزمة تحاليل ما قبل العمليات الجراحية',
      titleEn: 'Standard Preoperative Clearance Panel',
      items: [
        { type: 'lab', name: 'CBC, PT/PTT/INR, Blood Group & Rh', urgency: 'routine' },
        { type: 'lab', name: 'FBS, RFT, LFT, Viral Screen (HBsAg, Anti-HCV, HIV)', urgency: 'routine' },
      ],
    },
  ],
  dentistry: [
    {
      id: 'os-dent-implant',
      specialtyId: 'dentistry',
      titleAr: 'حزمة التحضير لزراعة الأسنان',
      titleEn: 'Pre-Implant Planning Order Set',
      items: [
        { type: 'radiology', name: 'CBCT 3D Dental Scan (Bone Height & Nerve Mapping)', urgency: 'routine' },
        { type: 'radiology', name: 'OPG Digital Panoramic X-Ray', urgency: 'routine' },
        { type: 'lab', name: 'HbA1c, CBC, PT/INR, Vitamin D3', urgency: 'routine' },
      ],
    },
  ],
  dermatology: [
    {
      id: 'os-derm-isotretinoin',
      specialtyId: 'dermatology',
      titleAr: 'حزمة ما قبل علاج الروكتان (Isotretinoin)',
      titleEn: 'Pre-Isotretinoin Safety Baseline Panel',
      items: [
        { type: 'lab', name: 'Liver Function Tests (ALT, AST, GGT)', urgency: 'routine' },
        { type: 'lab', name: 'Fasting Lipid Profile (Triglycerides & Cholesterol)', urgency: 'routine' },
        { type: 'lab', name: 'Serum Beta-hCG (Females of Childbearing Potential)', urgency: 'routine' },
      ],
    },
    {
      id: 'os-derm-alopecia',
      specialtyId: 'dermatology',
      titleAr: 'حزمة تقييم تساقط الشعر الشاملة',
      titleEn: 'Diffuse Hair Loss / Alopecia Workup',
      items: [
        { type: 'lab', name: 'CBC, Serum Ferritin, Vitamin D3, Vitamin B12, Zinc', urgency: 'routine' },
        { type: 'lab', name: 'Thyroid Function Panel (TSH, Free T4)', urgency: 'routine' },
      ],
    },
  ],
  pediatrics: [
    {
      id: 'os-peds-fever-age',
      specialtyId: 'pediatrics',
      titleAr: 'حزمة تقييم الحمى أو النزلة المعوية عند الأطفال',
      titleEn: 'Pediatric Febrile / GE Evaluation',
      items: [
        { type: 'lab', name: 'CBC & Quantitative CRP', urgency: 'routine' },
        { type: 'lab', name: 'General Urine Examination (GUE)', urgency: 'routine' },
        { type: 'lab', name: 'General Stool Examination (GSE)', urgency: 'routine' },
      ],
    },
  ],
  obgyn: [
    {
      id: 'os-obgyn-booking',
      specialtyId: 'obgyn',
      titleAr: 'حزمة فحوصات بداية الحمل (Booking Visit)',
      titleEn: 'First-Trimester Antenatal Booking Panel',
      items: [
        { type: 'lab', name: 'CBC, Blood Group & Rh, Indirect Coombs (if Rh-)', urgency: 'routine' },
        { type: 'lab', name: 'FBS, TSH, GUE, Viral Hepatitis & Rubella IgG', urgency: 'routine' },
      ],
    },
  ],
  urology: [
    {
      id: 'os-uro-stone',
      specialtyId: 'urology',
      titleAr: 'حزمة تقييم المغص الكلوي والحصى',
      titleEn: 'Renal Colic & Urolithiasis Set',
      items: [
        { type: 'lab', name: 'GUE, RFT (Creatinine/Urea), Serum Uric Acid & Calcium', urgency: 'urgent' },
        { type: 'radiology', name: 'Non-Contrast CT KUB / KUB Ultrasound', urgency: 'urgent' },
      ],
    },
  ],
};

export const SPECIALTY_SCORING_SYSTEMS: Partial<Record<SpecialtyId, string[]>> = {
  cardiology: ['HEART Score', 'CHA2DS2-VASc', 'HAS-BLED', 'NYHA Functional Class', 'Wells DVT/PE'],
  general_surgery: ['Alvarado Score (Appendicitis)', 'Tokyo Guidelines (Cholecystitis)', 'Ranson / BISAP (Pancreatitis)', 'ASA Physical Status'],
  internal_medicine: ['CURB-65', 'qSOFA', 'CKD-EPI eGFR', 'Child-Pugh Score', 'Wells PE Score'],
  neurology: ['Glasgow Coma Scale (GCS)', 'NIHSS Stroke Scale', 'ABCD2 Score', 'House-Brackmann (CN VII)', 'MMSE / MoCA'],
  neurosurgery: ['Glasgow Coma Scale (GCS)', 'ASIA Spinal Cord Classification', 'Oswestry Disability Index (ODI)', 'Hunt & Hess Grade'],
  pediatrics: ['WHO Weight/Height Z-Scores', 'Pediatric Dehydration Scale', 'Wong-Baker / FLACC Pain Scale', 'Westley Croup Score', 'Bhutani Bilirubin Nomogram'],
  pulmonology: ['CURB-65', 'mMRC Dyspnea Scale', 'ACT (Asthma Control Test)', 'CAT (COPD Assessment Test)'],
  gastroenterology: ['Child-Pugh Score', 'MELD-Na Score', 'Glasgow-Blatchford (UGIB)', 'Rome IV Criteria (IBS)'],
  endocrinology: ['FINDRISC / ADA Risk', 'TI-RADS (Thyroid Nodule)', 'FRAX Osteoporosis Risk'],
  orthopedics: ['Ottawa Ankle/Knee Rules', 'WOMAC Osteoarthritis Index', 'Constant-Murley Shoulder Score'],
  dermatology: ['Fitzpatrick Skin Phototype', 'PASI (Psoriasis)', 'EASI (Eczema)', 'GAGS (Acne Grading)', 'ABCDE Melanoma Rule'],
  plastic_surgery: ['Fitzpatrick Phototype', 'Glogau Photoaging Scale', 'Vancouver Scar Scale (VSS)'],
  dentistry: ['DMFT Caries Index', 'Miller Tooth Mobility Index', 'Community Periodontal Index (CPI)', 'Pell & Gregory Impaction Class'],
  ophthalmology: ['Snellen / LogMAR VA', 'ETDRS Diabetic Retinopathy Grading', 'LOCS III Cataract Grading'],
  ent: ['Centor / McIsaac Score (Tonsillitis)', 'SNOT-22 (Sinusitis)', 'Brodsky Tonsil Grade'],
  urology: ['IPSS (Prostate Symptom Score)', 'STONE Score (Ureteral Stone)', 'Bosniak Renal Cyst Classification'],
  obgyn: ['Bishop Score', 'Modified Biophysical Profile', 'Rotterdam PCOS Criteria'],
  psychiatry: ['PHQ-9 (Depression)', 'GAD-7 (Anxiety)', 'Y-BOCS (OCD)', 'Columbia Suicide Severity Scale (C-SSRS)'],
};

// ============================================================================
// 6. Local Customization, Favorites & Recents Storage Layer (Mandatory E)
// ============================================================================

const FAVORITES_STORAGE_KEY = 'logos_clinic_autocomplete_favorites_v1';
const RECENTS_STORAGE_KEY = 'logos_clinic_autocomplete_recents_v1';
const CUSTOM_TERMS_STORAGE_KEY = 'logos_clinic_custom_terminology_v1';

function safeReadStorage<T>(key: string, fallback: T): T {
  if (typeof window === 'undefined') return fallback;
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function safeWriteStorage<T>(key: string, value: T): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // تجاهل أخطاء الحصة دون تعطيل سير العمل السريري
  }
}

export function getFavoriteTermValues(fieldKey: string): string[] {
  const map = safeReadStorage<Record<string, string[]>>(FAVORITES_STORAGE_KEY, {});
  return map[fieldKey] || [];
}

export function toggleFavoriteTermValue(fieldKey: string, value: string): string[] {
  const map = safeReadStorage<Record<string, string[]>>(FAVORITES_STORAGE_KEY, {});
  const current = map[fieldKey] || [];
  const exists = current.includes(value);
  const next = exists ? current.filter((v) => v !== value) : [value, ...current].slice(0, 30);
  map[fieldKey] = next;
  safeWriteStorage(FAVORITES_STORAGE_KEY, map);
  return next;
}

export function getRecentTermValues(fieldKey: string): string[] {
  const map = safeReadStorage<Record<string, string[]>>(RECENTS_STORAGE_KEY, {});
  return map[fieldKey] || [];
}

export function recordRecentTermValue(fieldKey: string, value: string): void {
  const clean = value.trim();
  if (!clean) return;
  const map = safeReadStorage<Record<string, string[]>>(RECENTS_STORAGE_KEY, {});
  const current = map[fieldKey] || [];
  map[fieldKey] = [clean, ...current.filter((v) => v !== clean)].slice(0, 20);
  safeWriteStorage(RECENTS_STORAGE_KEY, map);
}

export function getLocalCustomTerms(
  specialtyId: SpecialtyId,
  fieldKey: ExtendedClinicalFieldKey
): AutocompleteItem[] {
  const all = safeReadStorage<AutocompleteItem[]>(CUSTOM_TERMS_STORAGE_KEY, []);
  return all.filter(
    (item) =>
      (item.extendedFieldType === fieldKey || item.fieldType === fieldKey) &&
      (!item.specialtyIds || item.specialtyIds.includes(specialtyId))
  );
}

export function saveLocalCustomTerm(item: Omit<AutocompleteItem, 'id' | 'reviewStatus'>): AutocompleteItem {
  const all = safeReadStorage<AutocompleteItem[]>(CUSTOM_TERMS_STORAGE_KEY, []);
  const created: AutocompleteItem = {
    ...item,
    id: `custom-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    reviewStatus: 'local_clinic_custom',
    sourceAttribution: 'Local Clinic Custom Library',
    priority: 115,
  };
  safeWriteStorage(CUSTOM_TERMS_STORAGE_KEY, [created, ...all].slice(0, 500));
  return created;
}

// ============================================================================
// 7. Helper Queries: Phrase Templates, Shared Terms, Procedures & Coverage
// ============================================================================

export function getPhraseTemplatesForField(
  specialtyId: SpecialtyId,
  fieldKey: ExtendedClinicalFieldKey,
  query = ''
): ClinicalPhraseTemplate[] {
  const qNorm = normalizeClinicalText(query);
  const matched = CLINICAL_PHRASE_TEMPLATES.filter((tpl) => {
    if (tpl.fieldType !== fieldKey) return false;
    const isSpecMatch =
      tpl.specialtyIds.includes(specialtyId) || tpl.specialtyIds.includes('shared');
    if (!isSpecMatch) return false;
    if (!qNorm) return true;
    const hay = normalizeClinicalText(
      `${tpl.titleAr} ${tpl.titleEn} ${tpl.category} ${tpl.bodyAr} ${tpl.bodyEn} ${(tpl.tags || []).join(' ')}`
    );
    return hay.includes(qNorm);
  });

  // القوالب المخصصة للاختصاص أولاً ثم المشتركة
  return matched.sort((a, b) => {
    const aSpec = a.specialtyIds.includes(specialtyId) ? 1 : 0;
    const bSpec = b.specialtyIds.includes(specialtyId) ? 1 : 0;
    return bSpec - aSpec;
  });
}

export function getSharedCanonicalItemsForField(
  specialtyId: SpecialtyId,
  fieldKey: ExtendedClinicalFieldKey
): AutocompleteItem[] {
  return SHARED_CANONICAL_CONCEPTS.filter((c) => c.fieldType === fieldKey).map((c) => {
    const isCurrentSpecialty = c.specialtyTags.includes(specialtyId);
    return {
      id: `canon-${c.canonicalId}`,
      canonicalId: c.canonicalId,
      value: `${c.labelAr} — ${c.labelEn}${c.icd10Code ? ` (${c.icd10Code})` : ''}`,
      labelAr: c.labelAr,
      labelEn: c.labelEn,
      icdCode: c.icd10Code,
      genericDrugId: c.genericDrugId,
      category: isCurrentSpecialty ? c.category : 'مصطلح عابر للاختصاصات',
      extendedFieldType: c.fieldType,
      synonyms: c.synonyms,
      abbreviations: c.abbreviations,
      specialtyIds: c.specialtyTags,
      crossSpecialtyIds: c.specialtyTags,
      defaultDoseOrDetail: c.defaultDetail,
      priority: isCurrentSpecialty ? 94 : 68,
      sourceAttribution: 'LOGOS Shared Clinical Terminology (ICD-10 aligned)',
      reviewStatus: 'clinically_reviewed',
    };
  });
}

export function getSpecialtyProcedureCatalog(
  specialtyId: SpecialtyId
): SpecialtyProcedureCatalogItem[] {
  return SPECIALTY_PROCEDURES_CATALOG[specialtyId] || SPECIALTY_PROCEDURES_CATALOG.internal_medicine || [];
}

export function getSpecialtyOrderSets(specialtyId: SpecialtyId): InvestigationOrderSet[] {
  return SPECIALTY_INVESTIGATION_ORDER_SETS[specialtyId] || [];
}

/**
 * محرك الترتيب الذكي (Exact -> Prefix -> Specialty -> Favorites/Recents -> Fuzzy Typo Tolerance)
 */
export function rankClinicalAutocompleteItems(
  pool: AutocompleteItem[],
  specialtyId: SpecialtyId,
  rawQuery: string,
  options?: {
    favorites?: string[];
    recents?: string[];
    limit?: number;
    includeCrossSpecialty?: boolean;
  }
): AutocompleteItem[] {
  const limit = options?.limit ?? 16;
  const favSet = new Set((options?.favorites || []).map((v) => v.trim().toLowerCase()));
  const recSet = new Set((options?.recents || []).map((v) => v.trim().toLowerCase()));
  const qNorm = normalizeClinicalText(rawQuery);

  if (!qNorm) {
    return [...pool]
      .sort((a, b) => {
        const aFav = favSet.has(a.value.trim().toLowerCase()) ? 40 : 0;
        const bFav = favSet.has(b.value.trim().toLowerCase()) ? 40 : 0;
        const aRec = recSet.has(a.value.trim().toLowerCase()) ? 25 : 0;
        const bRec = recSet.has(b.value.trim().toLowerCase()) ? 25 : 0;
        const aSpec = a.specialtyIds?.includes(specialtyId) ? 20 : 0;
        const bSpec = b.specialtyIds?.includes(specialtyId) ? 20 : 0;
        return bFav + bRec + bSpec + (b.priority || 50) - (aFav + aRec + aSpec + (a.priority || 50));
      })
      .slice(0, limit);
  }

  const baseTokens = qNorm.split(' ').filter(Boolean);
  const expandedTokens = expandQueryTokens(rawQuery);
  const scored: { item: AutocompleteItem; score: number }[] = [];

  for (const item of pool) {
    const valNorm = normalizeClinicalText(item.value);
    const haystack = normalizeClinicalText(
      [
        item.value,
        item.labelAr || '',
        item.labelEn || '',
        item.icdCode || '',
        item.defaultDoseOrDetail || '',
        ...(item.keywords || []),
        ...(item.synonyms || []),
        ...(item.abbreviations || []),
      ].join(' ')
    );

    const exactHit = valNorm === qNorm;
    const prefixHit = valNorm.startsWith(qNorm);
    const directAllTokens = baseTokens.every((t) => haystack.includes(t));
    const expandedHit =
      !directAllTokens &&
      expandedTokens.some((et) => et.length >= 2 && haystack.includes(et));

    // دعم الأخطاء الإملائية الطفيفة (Edit distance <= 1 لكلمات ≥ 4 حروف)
    let fuzzyHit = false;
    if (!directAllTokens && !expandedHit && qNorm.length >= 4) {
      const words = haystack.split(' ');
      fuzzyHit = baseTokens.every((bt) =>
        words.some((w) => w.length >= 4 && damerauLevenshteinDistance(bt, w) <= 1)
      );
    }

    if (!exactHit && !prefixHit && !directAllTokens && !expandedHit && !fuzzyHit) {
      continue;
    }

    let score = item.priority || 50;
    if (exactHit) score += 120;
    else if (prefixHit) score += 75;
    else if (directAllTokens) score += 50;
    else if (expandedHit) score += 35;
    else if (fuzzyHit) score += 18;

    if (item.specialtyIds?.includes(specialtyId)) score += 30;
    else if (options?.includeCrossSpecialty === false) continue;

    if (favSet.has(item.value.trim().toLowerCase())) score += 28;
    if (recSet.has(item.value.trim().toLowerCase())) score += 18;

    scored.push({ item, score });
  }

  scored.sort((a, b) => b.score - a.score);
  return scored.slice(0, limit).map((s) => s.item);
}

export function getCatalogMetadataSummary(): TerminologyCatalogMetadata[] {
  const specialties = Object.keys(SPECIALTY_PROCEDURES_CATALOG) as SpecialtyId[];
  return [
    {
      catalogId: 'logos-shared-canonical-v2',
      specialtyId: 'shared',
      version: CLINICAL_TERMINOLOGY_VERSION,
      sourceAttribution: 'LOGOS Clinical Terminology Layer (ICD-10 aligned; SNOMED CT requires external license)',
      licenseInfo: 'Proprietary LOGOS Clinic Content — WHO ICD-10 Public Reference Codes',
      lastUpdated: CLINICAL_TERMINOLOGY_UPDATED_AT,
      reviewStatus: 'clinically_reviewed',
      entryCount: SHARED_CANONICAL_CONCEPTS.length + CLINICAL_PHRASE_TEMPLATES.length,
    },
    ...specialties.map((specId) => ({
      catalogId: `logos-procedures-${specId}-v2`,
      specialtyId: specId,
      version: CLINICAL_TERMINOLOGY_VERSION,
      sourceAttribution: 'LOGOS Specialty Clinical Catalog',
      licenseInfo: 'Proprietary LOGOS Clinic Content',
      lastUpdated: CLINICAL_TERMINOLOGY_UPDATED_AT,
      reviewStatus: 'clinically_reviewed' as const,
      entryCount: (SPECIALTY_PROCEDURES_CATALOG[specId] || []).length,
    })),
  ];
}

/**
 * مولّد تقرير التغطية الفعلي (Mandatory Feature F)
 * يحسب الأحجام الحقيقية بدون مبالغة أو ادعاء تغطية غير موجودة
 */
export function buildHonestCoverageReport(
  specialtyId: SpecialtyId,
  poolCounter: (specId: SpecialtyId, field: ExtendedClinicalFieldKey) => number
): ClinicalFieldCoverageReportItem[] {
  const auditedFields: ExtendedClinicalFieldKey[] = [
    'chiefComplaint',
    'historyOfPresentIllness',
    'pastMedicalHistory',
    'pastSurgicalHistory',
    'medicationHistory',
    'drugAllergies',
    'familyHistory',
    'socialHistory',
    'examinationFindings',
    'diagnosis',
    'labs',
    'radiology',
    'pathology',
    'medications',
    'procedures',
    'clinicalAdvice',
    'followUpPlan',
    'referralReason',
  ];

  return auditedFields.map((fieldKey) => {
    const autocompleteCount = poolCounter(specialtyId, fieldKey);
    const templateCount = getPhraseTemplatesForField(specialtyId, fieldKey).length;
    const hasAutocomplete = autocompleteCount > 0;
    const hasPhraseTemplates = templateCount > 0;
    const hasMedicationSafetyEngine = fieldKey === 'medications';
    const hasContextualAiValidation = [
      'chiefComplaint',
      'historyOfPresentIllness',
      'examinationFindings',
      'diagnosis',
      'labs',
      'radiology',
      'pathology',
      'medications',
      'procedures',
    ].includes(fieldKey);

    let status: 'covered' | 'partial' | 'missing' = 'missing';
    if (hasAutocomplete && (hasPhraseTemplates || autocompleteCount >= 15)) {
      status = 'covered';
    } else if (hasAutocomplete || hasPhraseTemplates) {
      status = 'partial';
    }

    return {
      specialtyId,
      fieldKey,
      autocompleteCount,
      templateCount,
      hasAutocomplete,
      hasPhraseTemplates,
      hasContextualAiValidation,
      hasMedicationSafetyEngine,
      status,
    };
  });
}
