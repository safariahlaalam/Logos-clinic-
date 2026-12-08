// ============================================================================
// LOGOS Clinic — Independent Deterministic Medication Safety Engine
// (Phase 4.6, Phase 8.1–8.4 + Mandatory Feature D)
// Runs 100% deterministically in-browser (offline-capable, zero LLM dependency)
// Never treats unknown drugs or missing patient parameters as "safe".
// ============================================================================

import {
  CopilotAlertSeverity,
  CopilotClinicalAlert,
  MedicationRiskClassification,
  MedicationSafetyValidationSummary,
  PatientRecord,
  PrescriptionItem,
} from '@/types/logos';
import { lookupDrugSafetySpec } from '@/config/specialties';

export const MEDICATION_SAFETY_ENGINE_VERSION = '2.5.0-deterministic';

export interface MedicationSafetyPatientContext {
  ageYears?: number;
  ageUnit?: 'years' | 'months';
  gender?: 'male' | 'female';
  weightKg?: number;
  isPregnant?: boolean;
  isBreastfeeding?: boolean;
  egfr?: number;
  /** Recorded kidney function when no eGFR value is known. */
  renalStatus?: 'normal' | 'mild_impairment' | 'moderate_impairment' | 'severe_impairment' | 'unknown';
  hasHepaticImpairment?: boolean;
  allergies?: string[];
  chronicDiseases?: string[];
  currentMedications?: string[];
}

interface CanonicalDrugProfile {
  genericId: string;
  canonicalNameEn: string;
  canonicalNameAr: string;
  therapeuticClass: string;
  aliases: string[];
  maxSingleDoseMg?: number;
  maxDailyDoseMg?: number;
  pediatricMgPerKgPerDose?: number;
  pediatricMaxDailyMgPerKg?: number;
  minPediatricAgeMonths?: number;
  pregnancyRisk: 'safe' | 'caution' | 'contraindicated' | 'unknown';
  lactationRisk: 'safe' | 'caution' | 'contraindicated' | 'unknown';
  renalRule?: {
    contraindicatedBelowEgfr?: number;
    cautionBelowEgfr?: number;
    noteAr: string;
    noteEn: string;
  };
  hepaticRule?: {
    contraindicated: boolean;
    maxDailyMgInHepatic?: number;
    noteAr: string;
    noteEn: string;
  };
  allergyGroups: string[];
  source: string;
}

interface DrugInteractionRule {
  id: string;
  drugA: string; // genericId or class:ClassName
  drugB: string;
  severity: CopilotAlertSeverity;
  riskClassification: MedicationRiskClassification;
  titleAr: string;
  titleEn: string;
  messageAr: string;
  messageEn: string;
  recommendedActionAr: string;
  recommendedActionEn: string;
  safeAlternativeAr?: string;
  safeAlternativeEn?: string;
  source: string;
}

// ============================================================================
// 1. Verified Reference Drug Monograph Registry (Deterministic Rules)
// ============================================================================

const CANONICAL_DRUG_PROFILES: CanonicalDrugProfile[] = [
  {
    genericId: 'paracetamol',
    canonicalNameEn: 'Paracetamol (Acetaminophen)',
    canonicalNameAr: 'باراسيتامول',
    therapeuticClass: 'Analgesic_Antipyretic',
    aliases: ['paracetamol', 'acetaminophen', 'panadol', 'adol', 'tylenol', 'perfalgan', 'بنادول', 'باراسيتامول'],
    maxSingleDoseMg: 1000,
    maxDailyDoseMg: 4000,
    pediatricMgPerKgPerDose: 15,
    pediatricMaxDailyMgPerKg: 60,
    pregnancyRisk: 'safe',
    lactationRisk: 'safe',
    hepaticRule: {
      contraindicated: false,
      maxDailyMgInHepatic: 2000,
      noteAr: 'في القصور الكبدي يجب ألا تتجاوز الجرعة اليومية 2000 ملغ (2 غرام) لتجنب السمية الكبدية.',
      noteEn: 'Limit maximum daily paracetamol dose to 2000 mg/day in hepatic impairment.',
    },
    allergyGroups: ['paracetamol'],
    source: 'BNF / WHO Essential Medicines Monograph',
  },
  {
    genericId: 'ibuprofen',
    canonicalNameEn: 'Ibuprofen',
    canonicalNameAr: 'إيبوبروفين',
    therapeuticClass: 'NSAID',
    aliases: ['ibuprofen', 'brufen', 'advil', 'nurofen', 'بروفين', 'ايبوبروفين'],
    maxSingleDoseMg: 800,
    maxDailyDoseMg: 2400,
    pediatricMgPerKgPerDose: 10,
    pediatricMaxDailyMgPerKg: 40,
    minPediatricAgeMonths: 6,
    pregnancyRisk: 'contraindicated',
    lactationRisk: 'safe',
    renalRule: {
      contraindicatedBelowEgfr: 30,
      cautionBelowEgfr: 60,
      noteAr: 'مضادات الالتهاب اللاستيرويدية (NSAIDs) تسبب تدهور وظائف الكلى؛ تُتجنب إذا كان eGFR < 30 أو في الجفاف.',
      noteEn: 'Avoid NSAIDs in severe CKD (eGFR < 30 mL/min) or volume depletion.',
    },
    allergyGroups: ['nsaid', 'aspirin'],
    source: 'BNF / FDA NSAID Monograph',
  },
  {
    genericId: 'diclofenac',
    canonicalNameEn: 'Diclofenac',
    canonicalNameAr: 'ديكلوفيناك',
    therapeuticClass: 'NSAID',
    aliases: ['diclofenac', 'cataflam', 'voltaren', 'olifen', 'فولتارين', 'كتافلام', 'ديكلوفيناك'],
    maxSingleDoseMg: 75,
    maxDailyDoseMg: 150,
    pregnancyRisk: 'contraindicated',
    lactationRisk: 'caution',
    renalRule: {
      contraindicatedBelowEgfr: 30,
      cautionBelowEgfr: 60,
      noteAr: 'الديكلوفيناك يزيد خطر القصور الكلوي الحاد والمخاطر القلبية الوعائية.',
      noteEn: 'Avoid diclofenac in moderate-to-severe renal impairment or established CVD.',
    },
    allergyGroups: ['nsaid', 'aspirin'],
    source: 'BNF / EMA Diclofenac Monograph',
  },
  {
    genericId: 'celecoxib',
    canonicalNameEn: 'Celecoxib',
    canonicalNameAr: 'سيليكوكسيب',
    therapeuticClass: 'NSAID',
    aliases: ['celecoxib', 'celebrex', 'سيليبريكس'],
    maxSingleDoseMg: 200,
    maxDailyDoseMg: 400,
    pregnancyRisk: 'contraindicated',
    lactationRisk: 'caution',
    renalRule: {
      contraindicatedBelowEgfr: 30,
      noteAr: 'يُمنع السيليكوكسيب في القصور الكلوي الشديد (eGFR < 30).',
      noteEn: 'Contraindicated if CrCl/eGFR < 30 mL/min.',
    },
    allergyGroups: ['nsaid', 'sulfa', 'sulfonamide'],
    source: 'FDA / BNF Celecoxib Monograph',
  },
  {
    genericId: 'etoricoxib',
    canonicalNameEn: 'Etoricoxib',
    canonicalNameAr: 'إيتوريكوكسيب',
    therapeuticClass: 'NSAID',
    aliases: ['etoricoxib', 'arcoxia', 'اركوكسيا'],
    maxSingleDoseMg: 120,
    maxDailyDoseMg: 120,
    pregnancyRisk: 'contraindicated',
    lactationRisk: 'contraindicated',
    renalRule: {
      contraindicatedBelowEgfr: 30,
      noteAr: 'يُمنع في القصور الكلوي الشديد (eGFR < 30) وارتفاع الضغط غير المسيطر عليه.',
      noteEn: 'Contraindicated in eGFR < 30 mL/min or uncontrolled hypertension.',
    },
    allergyGroups: ['nsaid'],
    source: 'EMA / BNF Etoricoxib Monograph',
  },
  {
    genericId: 'aspirin',
    canonicalNameEn: 'Acetylsalicylic Acid (Aspirin)',
    canonicalNameAr: 'أسبرين',
    therapeuticClass: 'Antiplatelet',
    aliases: ['aspirin', 'acetylsalicylic', 'aspicot', 'اسبرين'],
    maxSingleDoseMg: 1000,
    maxDailyDoseMg: 4000,
    pregnancyRisk: 'caution',
    lactationRisk: 'caution',
    allergyGroups: ['aspirin', 'nsaid'],
    source: 'ESC / BNF Antiplatelet Monograph',
  },
  {
    genericId: 'clopidogrel',
    canonicalNameEn: 'Clopidogrel',
    canonicalNameAr: 'كلوبيدوغريل',
    therapeuticClass: 'Antiplatelet',
    aliases: ['clopidogrel', 'plavix', 'بلافكس'],
    maxSingleDoseMg: 600,
    maxDailyDoseMg: 600,
    pregnancyRisk: 'caution',
    lactationRisk: 'caution',
    allergyGroups: ['clopidogrel'],
    source: 'ESC / ACC Antiplatelet Guidelines',
  },
  {
    genericId: 'apixaban',
    canonicalNameEn: 'Apixaban',
    canonicalNameAr: 'أبيكسابان',
    therapeuticClass: 'Anticoagulant_DOAC',
    aliases: ['apixaban', 'eliquis', 'اليكويس'],
    maxSingleDoseMg: 10,
    maxDailyDoseMg: 20,
    pregnancyRisk: 'contraindicated',
    lactationRisk: 'contraindicated',
    renalRule: {
      contraindicatedBelowEgfr: 15,
      cautionBelowEgfr: 30,
      noteAr: 'تُخفض الجرعة إلى 2.5 ملغ مرتين يومياً إذا توفرت صفتان من: العمر ≥ 80، الوزن ≤ 60 كغم، الكرياتينين ≥ 1.5.',
      noteEn: 'Reduce to 2.5 mg BID if >=2 of: age >=80y, weight <=60kg, serum Cr >=1.5 mg/dL.',
    },
    allergyGroups: ['apixaban'],
    source: 'ESC AFib / FDA Apixaban Monograph',
  },
  {
    genericId: 'rivaroxaban',
    canonicalNameEn: 'Rivaroxaban',
    canonicalNameAr: 'ريفاروكسابان',
    therapeuticClass: 'Anticoagulant_DOAC',
    aliases: ['rivaroxaban', 'xarelto', 'زارلتو'],
    maxSingleDoseMg: 20,
    maxDailyDoseMg: 30,
    pregnancyRisk: 'contraindicated',
    lactationRisk: 'contraindicated',
    renalRule: {
      contraindicatedBelowEgfr: 15,
      cautionBelowEgfr: 50,
      noteAr: 'تُخفض الجرعة إلى 15 ملغ يومياً في الرجفان الأذيني إذا كان eGFR بين 15-49.',
      noteEn: 'Reduce AFib dose to 15 mg OD if CrCl 15-49 mL/min; avoid if <15.',
    },
    allergyGroups: ['rivaroxaban'],
    source: 'ESC / FDA Rivaroxaban Monograph',
  },
  {
    genericId: 'warfarin',
    canonicalNameEn: 'Warfarin',
    canonicalNameAr: 'وارفارين',
    therapeuticClass: 'Anticoagulant_VKA',
    aliases: ['warfarin', 'coumadin', 'marevan', 'وارفارين'],
    maxSingleDoseMg: 15,
    maxDailyDoseMg: 15,
    pregnancyRisk: 'contraindicated',
    lactationRisk: 'safe',
    allergyGroups: ['warfarin'],
    source: 'BNF / ACC Anticoagulation Guidelines',
  },
  {
    genericId: 'amoxicillin_clavulanate',
    canonicalNameEn: 'Amoxicillin / Clavulanic Acid',
    canonicalNameAr: 'أموكسيسيلين + كلافولانيك أسيد',
    therapeuticClass: 'Penicillin_Antibiotic',
    aliases: ['augmentin', 'amoclan', 'clavulanate', 'clavulanic', 'اوغمنتين'],
    maxSingleDoseMg: 1000,
    maxDailyDoseMg: 3000,
    pediatricMgPerKgPerDose: 22.5,
    pediatricMaxDailyMgPerKg: 90,
    pregnancyRisk: 'safe',
    lactationRisk: 'safe',
    renalRule: {
      cautionBelowEgfr: 30,
      noteAr: 'يُتجنب قرص 875/125 ملغ وتُباعد الجرعات إذا كان eGFR < 30 mL/min.',
      noteEn: 'Avoid 875/125 mg tablet and extend dosing interval if eGFR < 30 mL/min.',
    },
    allergyGroups: ['penicillin', 'amoxicillin', 'beta-lactam', 'بنسلين'],
    source: 'BNF / WHO Antimicrobial Monograph',
  },
  {
    genericId: 'metronidazole',
    canonicalNameEn: 'Metronidazole',
    canonicalNameAr: 'ميترونيدازول',
    therapeuticClass: 'Nitroimidazole_Antibiotic',
    aliases: ['metronidazole', 'flagyl', 'فلاجيل', 'ميترونيدازول'],
    maxSingleDoseMg: 500,
    maxDailyDoseMg: 2000,
    pediatricMgPerKgPerDose: 7.5,
    pediatricMaxDailyMgPerKg: 30,
    pregnancyRisk: 'caution',
    lactationRisk: 'caution',
    hepaticRule: {
      contraindicated: false,
      maxDailyMgInHepatic: 1000,
      noteAr: 'تُخفض الجرعة اليومية إلى 50% في القصور الكبدي الشديد.',
      noteEn: 'Reduce daily dose by 50% in severe hepatic impairment.',
    },
    allergyGroups: ['metronidazole'],
    source: 'BNF / WHO Essential Medicines Monograph',
  },
  {
    genericId: 'ciprofloxacin',
    canonicalNameEn: 'Ciprofloxacin',
    canonicalNameAr: 'سيبروفلوكساسين',
    therapeuticClass: 'Fluoroquinolone',
    aliases: ['ciprofloxacin', 'ciproxin', 'ciprodar', 'سيبروفلوكساسين'],
    maxSingleDoseMg: 750,
    maxDailyDoseMg: 1500,
    pregnancyRisk: 'contraindicated',
    lactationRisk: 'caution',
    renalRule: {
      cautionBelowEgfr: 30,
      noteAr: 'تُخفض الجرعة إلى 250-500 ملغ كل 12 ساعة إذا كان eGFR < 30.',
      noteEn: 'Reduce dose to 250-500 mg q12h when CrCl < 30 mL/min.',
    },
    allergyGroups: ['fluoroquinolone', 'ciprofloxacin'],
    source: 'FDA / BNF Fluoroquinolone Monograph',
  },
  {
    genericId: 'levofloxacin',
    canonicalNameEn: 'Levofloxacin',
    canonicalNameAr: 'ليفوفلوكساسين',
    therapeuticClass: 'Fluoroquinolone',
    aliases: ['levofloxacin', 'tavanic', 'تافانيك'],
    maxSingleDoseMg: 750,
    maxDailyDoseMg: 750,
    pregnancyRisk: 'contraindicated',
    lactationRisk: 'contraindicated',
    renalRule: {
      cautionBelowEgfr: 50,
      noteAr: 'يتطلب تعديل الجرعة الأولية وجرعة الصيانة عند انخفاض eGFR < 50.',
      noteEn: 'Requires renal dose adjustment when CrCl < 50 mL/min.',
    },
    allergyGroups: ['fluoroquinolone', 'levofloxacin'],
    source: 'FDA / BNF Levofloxacin Monograph',
  },
  {
    genericId: 'azithromycin',
    canonicalNameEn: 'Azithromycin',
    canonicalNameAr: 'أزيثروميسين',
    therapeuticClass: 'Macrolide',
    aliases: ['azithromycin', 'zithromax', 'ازيثروميسين'],
    maxSingleDoseMg: 500,
    maxDailyDoseMg: 500,
    pediatricMgPerKgPerDose: 10,
    pediatricMaxDailyMgPerKg: 10,
    pregnancyRisk: 'safe',
    lactationRisk: 'safe',
    allergyGroups: ['macrolide', 'azithromycin'],
    source: 'BNF / IDSA Macrolide Monograph',
  },
  {
    genericId: 'doxycycline',
    canonicalNameEn: 'Doxycycline',
    canonicalNameAr: 'دوكسيسيكلين',
    therapeuticClass: 'Tetracycline',
    aliases: ['doxycycline', 'vibramycin', 'doxydar', 'دوكسيسيكلين'],
    maxSingleDoseMg: 200,
    maxDailyDoseMg: 200,
    pregnancyRisk: 'contraindicated',
    lactationRisk: 'caution',
    allergyGroups: ['tetracycline', 'doxycycline'],
    source: 'BNF / FDA Tetracycline Monograph',
  },
  {
    genericId: 'isotretinoin',
    canonicalNameEn: 'Isotretinoin',
    canonicalNameAr: 'إيزوتريتينوين (روكتان)',
    therapeuticClass: 'Systemic_Retinoid',
    aliases: ['isotretinoin', 'roaccutane', 'curacne', 'روكتان', 'ايزوتريتينوين'],
    maxSingleDoseMg: 40,
    maxDailyDoseMg: 80,
    pregnancyRisk: 'contraindicated',
    lactationRisk: 'contraindicated',
    hepaticRule: {
      contraindicated: true,
      noteAr: 'يُمنع الإيزوتريتينوين في القصور الكبدي وارتفاع الدهون الثلاثية الشديد.',
      noteEn: 'Contraindicated in hepatic insufficiency and severe hyperlipidemia.',
    },
    allergyGroups: ['isotretinoin', 'retinoid'],
    source: 'AAD / FDA iPLEDGE Retinoid Safety Standards',
  },
  {
    genericId: 'metformin',
    canonicalNameEn: 'Metformin',
    canonicalNameAr: 'ميتفورمين (كلوكوفاج)',
    therapeuticClass: 'Biguanide',
    aliases: ['metformin', 'glucophage', 'كلوكوفاج', 'ميتفورمين'],
    maxSingleDoseMg: 1000,
    maxDailyDoseMg: 2550,
    pregnancyRisk: 'safe',
    lactationRisk: 'safe',
    renalRule: {
      contraindicatedBelowEgfr: 30,
      cautionBelowEgfr: 45,
      noteAr: 'يُمنع الميتفورمين تماماً إذا كان eGFR < 30 mL/min (خطر الحماض اللاكتيكي)، ويُخفض إلى 1000 ملغ/يوم بين 30-45.',
      noteEn: 'Contraindicated if eGFR < 30 mL/min (lactic acidosis risk); max 1000 mg/day if eGFR 30-45.',
    },
    allergyGroups: ['metformin'],
    source: 'ADA Standards of Care / FDA Monograph',
  },
  {
    genericId: 'empagliflozin',
    canonicalNameEn: 'Empagliflozin',
    canonicalNameAr: 'إمباغليفلوزين (جارديانس)',
    therapeuticClass: 'SGLT2_Inhibitor',
    aliases: ['empagliflozin', 'jardiance', 'جارديانس'],
    maxSingleDoseMg: 25,
    maxDailyDoseMg: 25,
    pregnancyRisk: 'contraindicated',
    lactationRisk: 'contraindicated',
    renalRule: {
      contraindicatedBelowEgfr: 20,
      cautionBelowEgfr: 45,
      noteAr: 'يُوقف مؤقتاً أثناء الجفاف أو المرض الحاد أو قبل الجراحة لتجنب الحماض الكيتوني السكري.',
      noteEn: 'Hold during acute illness, dehydration, or perioperatively (euglycemic DKA risk).',
    },
    allergyGroups: ['empagliflozin'],
    source: 'ADA / ESC SGLT2 Inhibitor Guidelines',
  },
  {
    genericId: 'amlodipine_valsartan',
    canonicalNameEn: 'Amlodipine / Valsartan',
    canonicalNameAr: 'أملوديبين + فالسارتان',
    therapeuticClass: 'ARB_CCB',
    aliases: ['exforge', 'amlodipine/valsartan', 'amlodipine valsartan', 'اكسفورج'],
    maxSingleDoseMg: 330,
    maxDailyDoseMg: 330,
    pregnancyRisk: 'contraindicated',
    lactationRisk: 'contraindicated',
    renalRule: {
      cautionBelowEgfr: 30,
      noteAr: 'مراقبة البوتاسيوم والكرياتينين؛ يُمنع تماماً في الحمل (تأثير ماسخ على الجنين).',
      noteEn: 'Monitor serum K+ and Cr; strictly contraindicated in pregnancy (teratogenic ARB).',
    },
    allergyGroups: ['valsartan', 'arb'],
    source: 'ESC Hypertension Guidelines',
  },
  {
    genericId: 'sacubitril_valsartan',
    canonicalNameEn: 'Sacubitril / Valsartan',
    canonicalNameAr: 'ساكوبيتريل + فالسارتان (إنتريستو)',
    therapeuticClass: 'ARNI',
    aliases: ['sacubitril', 'entresto', 'انتريستو'],
    maxSingleDoseMg: 200,
    maxDailyDoseMg: 400,
    pregnancyRisk: 'contraindicated',
    lactationRisk: 'contraindicated',
    renalRule: {
      cautionBelowEgfr: 30,
      noteAr: 'يُبدأ بجرعة مخفضة (24/26 ملغ مرتين) إذا كان eGFR < 30 mL/min.',
      noteEn: 'Initiate at 24/26 mg BID if eGFR < 30 mL/min and monitor serum potassium.',
    },
    allergyGroups: ['valsartan', 'sacubitril', 'angioedema'],
    source: 'ESC Heart Failure Guidelines',
  },
  {
    genericId: 'bisoprolol',
    canonicalNameEn: 'Bisoprolol',
    canonicalNameAr: 'بيسوبرولول (كونكور)',
    therapeuticClass: 'Beta_Blocker',
    aliases: ['bisoprolol', 'concor', 'كونكور'],
    maxSingleDoseMg: 10,
    maxDailyDoseMg: 10,
    pregnancyRisk: 'caution',
    lactationRisk: 'caution',
    renalRule: {
      cautionBelowEgfr: 20,
      noteAr: 'الحد الأقصى 10 ملغ يومياً في القصور الكلوي أو الكبدي الشديد.',
      noteEn: 'Maximum 10 mg/day in severe renal or hepatic impairment.',
    },
    allergyGroups: ['bisoprolol'],
    source: 'ESC / BNF Beta-Blocker Monograph',
  },
  {
    genericId: 'rosuvastatin',
    canonicalNameEn: 'Rosuvastatin',
    canonicalNameAr: 'روسوفاستاتين (كريستور)',
    therapeuticClass: 'Statin',
    aliases: ['rosuvastatin', 'crestor', 'كريستور'],
    maxSingleDoseMg: 40,
    maxDailyDoseMg: 40,
    pregnancyRisk: 'contraindicated',
    lactationRisk: 'contraindicated',
    renalRule: {
      cautionBelowEgfr: 30,
      noteAr: 'الحد الأقصى 10 ملغ يومياً إذا كان eGFR < 30 mL/min.',
      noteEn: 'Maximum 10 mg/day when CrCl < 30 mL/min.',
    },
    hepaticRule: {
      contraindicated: true,
      noteAr: 'يُمنع في أمراض الكبد النشطة أو الارتفاع المستمر غير المفسر في إنزيمات الكبد.',
      noteEn: 'Contraindicated in active liver disease or unexplained persistent transaminase elevation.',
    },
    allergyGroups: ['statin', 'rosuvastatin'],
    source: 'ESC / ACC Lipid Management Guidelines',
  },
  {
    genericId: 'esomeprazole',
    canonicalNameEn: 'Esomeprazole',
    canonicalNameAr: 'إيزوميبرازول (نيكسيوم)',
    therapeuticClass: 'PPI',
    aliases: ['esomeprazole', 'nexium', 'نيكسيوم'],
    maxSingleDoseMg: 40,
    maxDailyDoseMg: 80,
    pregnancyRisk: 'safe',
    lactationRisk: 'caution',
    allergyGroups: ['ppi', 'esomeprazole'],
    source: 'BNF PPI Monograph',
  },
  {
    genericId: 'pantoprazole',
    canonicalNameEn: 'Pantoprazole',
    canonicalNameAr: 'بانتوبرازول (كونترولوك)',
    therapeuticClass: 'PPI',
    aliases: ['pantoprazole', 'controloc', 'كونترولوك'],
    maxSingleDoseMg: 80,
    maxDailyDoseMg: 80,
    pregnancyRisk: 'safe',
    lactationRisk: 'caution',
    allergyGroups: ['ppi', 'pantoprazole'],
    source: 'BNF PPI Monograph',
  },
  {
    genericId: 'pregabalin',
    canonicalNameEn: 'Pregabalin',
    canonicalNameAr: 'بريغابالين (ليريكا)',
    therapeuticClass: 'Gabapentinoid',
    aliases: ['pregabalin', 'lyrica', 'ليريكا'],
    maxSingleDoseMg: 300,
    maxDailyDoseMg: 600,
    pregnancyRisk: 'caution',
    lactationRisk: 'caution',
    renalRule: {
      cautionBelowEgfr: 60,
      noteAr: 'يُطرح كلوياً بالكامل تقريباً؛ يتطلب تخفيض الجرعة إذا كان eGFR < 60.',
      noteEn: 'Renally excreted unchanged; reduce dose when CrCl < 60 mL/min.',
    },
    allergyGroups: ['pregabalin'],
    source: 'BNF / FDA Pregabalin Monograph',
  },
  {
    genericId: 'gabapentin',
    canonicalNameEn: 'Gabapentin',
    canonicalNameAr: 'غابابنتين',
    therapeuticClass: 'Gabapentinoid',
    aliases: ['gabapentin', 'neurontin', 'غابابنتين'],
    maxSingleDoseMg: 1200,
    maxDailyDoseMg: 3600,
    pregnancyRisk: 'caution',
    lactationRisk: 'caution',
    renalRule: {
      cautionBelowEgfr: 60,
      noteAr: 'يجب تعديل الجرعة اليومية حسب eGFR عند انخفاضه عن 60 mL/min.',
      noteEn: 'Mandatory renal dose adjustment when CrCl < 60 mL/min.',
    },
    allergyGroups: ['gabapentin'],
    source: 'BNF / FDA Gabapentin Monograph',
  },
  {
    genericId: 'escitalopram',
    canonicalNameEn: 'Escitalopram',
    canonicalNameAr: 'إسيتالوبرام (سيبرالكس)',
    therapeuticClass: 'SSRI',
    aliases: ['escitalopram', 'cipralex', 'سيبرالكس'],
    maxSingleDoseMg: 20,
    maxDailyDoseMg: 20,
    pregnancyRisk: 'caution',
    lactationRisk: 'caution',
    hepaticRule: {
      contraindicated: false,
      maxDailyMgInHepatic: 10,
      noteAr: 'الحد الأقصى 10 ملغ يومياً في القصور الكبدي أو كبار السن (> 65 سنة).',
      noteEn: 'Maximum 10 mg/day in hepatic impairment or elderly patients (>65y).',
    },
    allergyGroups: ['escitalopram', 'ssri'],
    source: 'FDA / BNF Escitalopram Monograph',
  },
  {
    genericId: 'tizanidine',
    canonicalNameEn: 'Tizanidine',
    canonicalNameAr: 'تيزانيدين (سيردالود)',
    therapeuticClass: 'Muscle_Relaxant',
    aliases: ['tizanidine', 'sirdalud', 'سيردالود'],
    maxSingleDoseMg: 8,
    maxDailyDoseMg: 36,
    pregnancyRisk: 'caution',
    lactationRisk: 'caution',
    hepaticRule: {
      contraindicated: true,
      noteAr: 'يُمنع التيزانيدين في القصور الكبدي الواضح أو بالتزامن مع سيبروفلوكساسين.',
      noteEn: 'Contraindicated in significant hepatic impairment or with CYP1A2 inhibitors.',
    },
    allergyGroups: ['tizanidine'],
    source: 'FDA Tizanidine Monograph',
  },
  {
    genericId: 'sumatriptan',
    canonicalNameEn: 'Sumatriptan',
    canonicalNameAr: 'سوماتريبتان (إيميغران)',
    therapeuticClass: 'Triptan',
    aliases: ['sumatriptan', 'imigran', 'ايميغران'],
    maxSingleDoseMg: 100,
    maxDailyDoseMg: 200,
    pregnancyRisk: 'caution',
    lactationRisk: 'safe',
    allergyGroups: ['sumatriptan', 'triptan'],
    source: 'AHS / BNF Sumatriptan Monograph',
  },
  {
    genericId: 'levothyroxine',
    canonicalNameEn: 'Levothyroxine',
    canonicalNameAr: 'ليفوثيروكسين (يوثيروكس)',
    therapeuticClass: 'Thyroid_Hormone',
    aliases: ['levothyroxine', 'euthyrox', 'eltroxin', 'يوثيروكس'],
    maxSingleDoseMg: 0.3,
    maxDailyDoseMg: 0.3,
    pregnancyRisk: 'safe',
    lactationRisk: 'safe',
    allergyGroups: ['levothyroxine'],
    source: 'ATA Hypothyroidism Guidelines',
  },
  // Merged from the former clinic formulary (clinical-safety-gate), December 2026.
  {
    genericId: 'amoxicillin',
    canonicalNameEn: 'Amoxicillin',
    canonicalNameAr: 'أموكسيسيلين',
    therapeuticClass: 'Penicillin_Antibiotic',
    aliases: ['amoxicillin', 'amoxil', 'moxipen', 'hiconcil', 'amoxidal', 'اموكسيل', 'اموكسيسيلين', 'اموكسل'],
    maxDailyDoseMg: 3000,
    pediatricMaxDailyMgPerKg: 90,
    pregnancyRisk: 'safe',
    lactationRisk: 'safe',
    renalRule: {
      cautionBelowEgfr: 30,
      noteAr: 'في القصور الكلوي الشديد (eGFR أقل من 30) تُباعد الجرعات.',
      noteEn: 'Extend the dosing interval when eGFR is below 30.',
    },
    allergyGroups: ['penicillin', 'beta-lactam', 'amoxicillin'],
    source: 'LOGOS Iraqi formulary reference',
  },
  {
    genericId: 'clarithromycin',
    canonicalNameEn: 'Clarithromycin',
    canonicalNameAr: 'كلاريثرومايسين',
    therapeuticClass: 'Macrolide',
    aliases: ['clarithromycin', 'klacid', 'clarithro', 'كلاسيد'],
    maxDailyDoseMg: 1000,
    pediatricMaxDailyMgPerKg: 15,
    pregnancyRisk: 'caution',
    lactationRisk: 'caution',
    renalRule: {
      cautionBelowEgfr: 30,
      noteAr: 'تُخفض الجرعة إلى النصف إذا كان eGFR أقل من 30.',
      noteEn: 'Halve the dose when eGFR is below 30.',
    },
    hepaticRule: {
      contraindicated: false,
      noteAr: 'يُستخدم بحذر في القصور الكبدي.',
      noteEn: 'Use with caution in hepatic impairment.',
    },
    allergyGroups: ['macrolide', 'clarithromycin'],
    source: 'LOGOS Iraqi formulary reference',
  },
  {
    genericId: 'nitrofurantoin',
    canonicalNameEn: 'Nitrofurantoin',
    canonicalNameAr: 'نيتروفورانتوين',
    therapeuticClass: 'Urinary_Antiseptic',
    aliases: ['nitrofurantoin', 'macrobid', 'uvamin', 'يوفامين'],
    maxDailyDoseMg: 400,
    pregnancyRisk: 'caution',
    lactationRisk: 'caution',
    renalRule: {
      contraindicatedBelowEgfr: 30,
      cautionBelowEgfr: 45,
      noteAr: 'يُمنع إذا كان eGFR أقل من 30 (فعالية ضعيفة وسمية).',
      noteEn: 'Avoid when eGFR is below 30 (ineffective and toxic).',
    },
    allergyGroups: ['nitrofurantoin'],
    source: 'LOGOS Iraqi formulary reference',
  },
  {
    genericId: 'lisinopril',
    canonicalNameEn: 'Lisinopril',
    canonicalNameAr: 'ليزينوبريل',
    therapeuticClass: 'ACE_Inhibitor',
    aliases: ['lisinopril', 'zestril', 'زيستريل'],
    maxDailyDoseMg: 40,
    pregnancyRisk: 'contraindicated',
    lactationRisk: 'caution',
    renalRule: {
      cautionBelowEgfr: 30,
      noteAr: 'ابدأ بجرعة منخفضة وراقب الكرياتينين والبوتاسيوم.',
      noteEn: 'Start low and monitor creatinine and potassium.',
    },
    allergyGroups: ['ace_inhibitor', 'lisinopril'],
    source: 'LOGOS Iraqi formulary reference',
  },
  {
    genericId: 'valsartan',
    canonicalNameEn: 'Valsartan',
    canonicalNameAr: 'فالسارتان',
    therapeuticClass: 'ARB',
    aliases: ['valsartan', 'diovan', 'tareg', 'ديوفان', 'فالسارتان'],
    maxDailyDoseMg: 320,
    pregnancyRisk: 'contraindicated',
    lactationRisk: 'caution',
    renalRule: {
      cautionBelowEgfr: 30,
      noteAr: 'راقب الكرياتينين والبوتاسيوم.',
      noteEn: 'Monitor creatinine and potassium.',
    },
    allergyGroups: ['arb', 'valsartan'],
    source: 'LOGOS Iraqi formulary reference',
  },
  {
    genericId: 'spironolactone',
    canonicalNameEn: 'Spironolactone',
    canonicalNameAr: 'سبيرونولاكتون',
    therapeuticClass: 'Potassium_Sparing_Diuretic',
    aliases: ['spironolactone', 'aldactone', 'الداكتون'],
    maxDailyDoseMg: 400,
    pregnancyRisk: 'contraindicated',
    lactationRisk: 'caution',
    renalRule: {
      contraindicatedBelowEgfr: 30,
      cautionBelowEgfr: 45,
      noteAr: 'خطر فرط البوتاسيوم؛ يُتجنب إذا كان eGFR أقل من 30.',
      noteEn: 'Hyperkalaemia risk; avoid when eGFR is below 30.',
    },
    allergyGroups: ['spironolactone'],
    source: 'LOGOS Iraqi formulary reference',
  },
  {
    genericId: 'atorvastatin',
    canonicalNameEn: 'Atorvastatin',
    canonicalNameAr: 'أتورفاستاتين',
    therapeuticClass: 'Statin',
    aliases: ['atorvastatin', 'lipitor', 'atorva', 'ليبيتور', 'تورفاست'],
    maxDailyDoseMg: 80,
    pregnancyRisk: 'contraindicated',
    lactationRisk: 'contraindicated',
    hepaticRule: {
      contraindicated: true,
      noteAr: 'يُمنع في أمراض الكبد النشطة.',
      noteEn: 'Contraindicated in active liver disease.',
    },
    allergyGroups: ['statin', 'atorvastatin'],
    source: 'LOGOS Iraqi formulary reference',
  },
  {
    genericId: 'sildenafil',
    canonicalNameEn: 'Sildenafil',
    canonicalNameAr: 'سيلدينافيل',
    therapeuticClass: 'PDE5_Inhibitor',
    aliases: ['sildenafil', 'viagra', 'silden', 'فياغرا'],
    maxDailyDoseMg: 100,
    pregnancyRisk: 'caution',
    lactationRisk: 'caution',
    allergyGroups: ['sildenafil'],
    source: 'LOGOS Iraqi formulary reference',
  },
  {
    genericId: 'isosorbide_dinitrate',
    canonicalNameEn: 'Isosorbide dinitrate / nitrates',
    canonicalNameAr: 'النترات (أيزوسوربيد)',
    therapeuticClass: 'Nitrate',
    aliases: ['isosorbide', 'isordil', 'angised', 'nitroglycerin', 'glyceryl trinitrate', 'نتروغليسيرين', 'ايزورديل'],
    pregnancyRisk: 'caution',
    lactationRisk: 'caution',
    allergyGroups: ['nitrate'],
    source: 'LOGOS Iraqi formulary reference',
  },
  {
    genericId: 'methotrexate',
    canonicalNameEn: 'Methotrexate',
    canonicalNameAr: 'ميثوتريكسات',
    therapeuticClass: 'Antimetabolite_DMARD',
    aliases: ['methotrexate', 'trexall', 'ebetrexat', 'ميثوتريكسات'],
    pregnancyRisk: 'contraindicated',
    lactationRisk: 'contraindicated',
    renalRule: {
      contraindicatedBelowEgfr: 30,
      noteAr: 'يُمنع إذا كان eGFR أقل من 30.',
      noteEn: 'Contraindicated when eGFR is below 30.',
    },
    hepaticRule: {
      contraindicated: true,
      noteAr: 'يُمنع في القصور الكبدي.',
      noteEn: 'Contraindicated in hepatic impairment.',
    },
    allergyGroups: ['methotrexate'],
    source: 'LOGOS Iraqi formulary reference',
  },
  {
    genericId: 'omeprazole',
    canonicalNameEn: 'Omeprazole',
    canonicalNameAr: 'أوميبرازول',
    therapeuticClass: 'PPI',
    aliases: ['omeprazole', 'losec', 'gasec', 'omepral', 'اوميبرازول'],
    maxDailyDoseMg: 80,
    pregnancyRisk: 'safe',
    lactationRisk: 'safe',
    allergyGroups: ['ppi', 'omeprazole'],
    source: 'LOGOS Iraqi formulary reference',
  },
  {
    genericId: 'tramadol',
    canonicalNameEn: 'Tramadol',
    canonicalNameAr: 'ترامادول',
    therapeuticClass: 'Opioid_Analgesic',
    aliases: ['tramadol', 'tramal', 'ترامال', 'ترامادول'],
    maxDailyDoseMg: 400,
    pregnancyRisk: 'caution',
    lactationRisk: 'contraindicated',
    renalRule: {
      cautionBelowEgfr: 30,
      noteAr: 'إذا كان eGFR أقل من 30 تُباعد الجرعات (كل 12 ساعة) وبحد أقصى 200 ملغ يومياً.',
      noteEn: 'When eGFR is below 30, dose every 12 hours, maximum 200 mg/day.',
    },
    hepaticRule: {
      contraindicated: false,
      noteAr: 'تُخفض الجرعة في القصور الكبدي.',
      noteEn: 'Reduce the dose in hepatic impairment.',
    },
    allergyGroups: ['opioid', 'tramadol'],
    source: 'LOGOS Iraqi formulary reference',
  },
  {
    genericId: 'fluoxetine',
    canonicalNameEn: 'Fluoxetine',
    canonicalNameAr: 'فلوكستين',
    therapeuticClass: 'SSRI',
    aliases: ['fluoxetine', 'prozac', 'بروزاك', 'فلوكستين'],
    maxDailyDoseMg: 80,
    pregnancyRisk: 'caution',
    lactationRisk: 'caution',
    allergyGroups: ['ssri'],
    source: 'LOGOS Iraqi formulary reference',
  },
];

/** Iraqi trade names for drugs already in the registry (from the former clinic formulary). */
const IRAQI_TRADE_NAMES: Record<string, string[]> = {
  'azithromycin': [
    'azomax',
    'zitromax',
    'زثروماكس',
    'ازيثرومايسين'
  ],
  'ciprofloxacin': [
    'ciprodar',
    'ciproxen'
  ],
  'metronidazole': [
    'nidazole'
  ],
  'doxycycline': [
    'vibramycin',
    'doxydar'
  ],
  'aspirin': [
    'aspegic',
    'aspicot',
    'cardiprin',
    'اسبيكوت'
  ],
  'metformin': [
    'dialon',
    'كلوكوفاج'
  ],
  'warfarin': [
    'marevan'
  ],
  'clopidogrel': [
    'clopex'
  ],
  'isotretinoin': [
    'curacne'
  ],
  'amoxicillin_clavulanate': [
    'co-amoxiclav',
    'klavox',
    'megamox',
    'curam',
    'اوكمنتين'
  ],
  'diclofenac': [
    'olfen',
    'اولفن'
  ]
};

/**
 * Class allergies that must be caught even for drugs not in the registry
 * (from the former chatbot safety rules).
 */
const ALLERGY_CLASS_RULES: Array<{ id: string; allergyTokens: string[]; drugTokens: string[]; classAr: string; classEn: string }> = [
  {
    id: 'penicillin',
    allergyTokens: ['penicillin', 'بنسلين', 'amoxicillin', 'اموكسيسيلين', 'augmentin', 'اوغمنتين', 'beta-lactam'],
    drugTokens: ['amoxicillin', 'augmentin', 'co-amoxiclav', 'clavulanate', 'ampicillin', 'penicillin', 'piperacillin', 'tazocin', 'flucloxacillin', 'cloxacillin', 'اوغمنتين', 'اموكسيسيلين', 'بنسلين', 'اموكسيل'],
    classAr: 'البنسلينات',
    classEn: 'penicillins',
  },
  {
    id: 'nsaid',
    allergyTokens: ['nsaid', 'ibuprofen', 'بروفين', 'diclofenac', 'فولتارين', 'aspirin', 'اسبرين', 'مضادات الالتهاب'],
    drugTokens: ['ibuprofen', 'brufen', 'diclofenac', 'voltaren', 'cataflam', 'ketoprofen', 'naproxen', 'mefenamic', 'ponstan', 'meloxicam', 'celecoxib', 'etoricoxib', 'arcoxia', 'ketorolac', 'aspirin', 'بروفين', 'فولتارين', 'كتافلام'],
    classAr: 'مضادات الالتهاب غير الستيرويدية',
    classEn: 'NSAIDs',
  },
  {
    id: 'sulfa',
    allergyTokens: ['sulfa', 'sulfonamide', 'سلفا', 'bactrim', 'septrin'],
    drugTokens: ['sulfamethoxazole', 'co-trimoxazole', 'bactrim', 'septrin', 'sulfasalazine'],
    classAr: 'السلفوناميدات',
    classEn: 'sulfonamides',
  },
  {
    id: 'macrolide',
    allergyTokens: ['macrolide', 'azithromycin', 'erythromycin', 'clarithromycin', 'ازيثرومايسين'],
    drugTokens: ['azithromycin', 'zithromax', 'clarithromycin', 'klacid', 'erythromycin'],
    classAr: 'الماكروليدات',
    classEn: 'macrolides',
  },
  {
    id: 'fluoroquinolone',
    allergyTokens: ['quinolone', 'fluoroquinolone', 'ciprofloxacin', 'levofloxacin', 'سيبروفلوكساسين'],
    drugTokens: ['ciprofloxacin', 'ciprobay', 'levofloxacin', 'tavanic', 'moxifloxacin', 'ofloxacin'],
    classAr: 'الفلوروكينولونات',
    classEn: 'fluoroquinolones',
  },
];

// ============================================================================
// 2. Deterministic Drug-Drug Interaction Matrix
// ============================================================================

const DRUG_INTERACTION_RULES: DrugInteractionRule[] = [
  {
    id: 'ddi-isotretinoin-tetracycline',
    drugA: 'isotretinoin',
    drugB: 'class:Tetracycline',
    severity: 'critical_red',
    riskClassification: 'known_contraindication',
    titleAr: 'تداخل عالي الخطورة: إيزوتريتينوين + تتراسيكلين/دوكسيسيكلين',
    titleEn: 'Contraindicated Combination: Isotretinoin + Tetracycline',
    messageAr: 'الجمع بين الإيزوتريتينوين والدوكسيسيكلين يسبب خطر ارتفاع ضغط الدم داخل القحف الحميد (Pseudotumor Cerebri) وفقدان البصر الدائم.',
    messageEn: 'Co-administration increases risk of benign intracranial hypertension (pseudotumor cerebri) and papilledema.',
    recommendedActionAr: 'إيقاف أحد الدواءين فوراً وترك فترة فاصلة لا تقل عن 7 أيام.',
    recommendedActionEn: 'Discontinue one agent immediately; maintain at least a 7-day washout period.',
    safeAlternativeAr: 'استخدام علاجات موضعية (Benzoyl Peroxide / Adapalene) أو أزيثروميسين عند الحاجة.',
    safeAlternativeEn: 'Consider topical benzoyl peroxide/adapalene or azithromycin if systemic antibacterial is required.',
    source: 'AAD Acne Guidelines / FDA Boxed Precaution',
  },
  {
    id: 'ddi-tizanidine-ciprofloxacin',
    drugA: 'tizanidine',
    drugB: 'ciprofloxacin',
    severity: 'critical_red',
    riskClassification: 'known_contraindication',
    titleAr: 'تداخل ممنوع: تيزانيدين (Sirdalud) + سيبروفلوكساسين',
    titleEn: 'Contraindicated Combination: Tizanidine + Ciprofloxacin',
    messageAr: 'السيبروفلوكساسين يثبط استقلاب التيزانيدين بشدة مما يرفع مستواه في الدم 10 أضعاف ويسبب هبوط ضغط حاد وتهدئة خطيرة.',
    messageEn: 'Ciprofloxacin strongly inhibits CYP1A2, raising tizanidine AUC ~10-fold and causing severe hypotension and sedation.',
    recommendedActionAr: 'منع الجمع بين الدواءين واستبدال المرخي العضلي أو المضاد الحيوي.',
    recommendedActionEn: 'Avoid co-administration; select an alternative antibiotic or muscle relaxant.',
    source: 'FDA Contraindicated Drug Interaction',
  },
  {
    id: 'ddi-nsaid-anticoagulant',
    drugA: 'class:NSAID',
    drugB: 'class:Anticoagulant_DOAC',
    severity: 'high_risk',
    riskClassification: 'major_interaction',
    titleAr: 'خطر نزيف هضمي وجهازي: مسكن NSAID + مضاد تخثر DOAC',
    titleEn: 'Major Bleeding Risk: NSAID + Direct Oral Anticoagulant',
    messageAr: 'الجمع بين مضادات الالتهاب اللاستيرويدية ومميعات الدم (Apixaban / Rivaroxaban) يضاعف خطر النزيف الهضمي الشديد.',
    messageEn: 'Concurrent NSAID and DOAC therapy significantly increases major gastrointestinal and systemic hemorrhage risk.',
    recommendedActionAr: 'تجنب مسكنات NSAIDs واستخدام باراسيتامول كبديل آمن للألم، أو إضافة حماية للمعدة (PPI) للضرورة القصوى.',
    recommendedActionEn: 'Avoid systemic NSAIDs; substitute paracetamol or add gastroprotection (PPI) if clinically unavoidable.',
    safeAlternativeAr: 'Paracetamol 500-1000 mg عند الحاجة (ضمن الحد اليومي).',
    safeAlternativeEn: 'Paracetamol 500-1000 mg PRN within daily limits.',
    source: 'ESC Anticoagulation Guidelines / BNF',
  },
  {
    id: 'ddi-nsaid-warfarin',
    drugA: 'class:NSAID',
    drugB: 'warfarin',
    severity: 'critical_red',
    riskClassification: 'major_interaction',
    titleAr: 'خطر نزيف حاد: مسكن NSAID + وارفارين',
    titleEn: 'Critical Bleeding Risk: NSAID + Warfarin',
    messageAr: 'الجمع بين NSAIDs والوارفارين يسبب تقرح الغشاء المخاطي للمعدة وتثبيط الصفائح وزيادة خطر النزيف المهدد للحياة.',
    messageEn: 'Concurrent NSAID and warfarin substantially elevates risk of life-threatening gastrointestinal bleeding.',
    recommendedActionAr: 'استبدال المسكن بالباراسيتامول ومراقبة INR في حال اضطرار الاستخدام.',
    recommendedActionEn: 'Replace NSAID with paracetamol and monitor INR closely.',
    safeAlternativeAr: 'Paracetamol (مع مراقبة الجرعة الكلية).',
    safeAlternativeEn: 'Paracetamol within safe daily limits.',
    source: 'BNF / ACC Anticoagulation Guidelines',
  },
  {
    id: 'ddi-nsaid-antiplatelet',
    drugA: 'class:NSAID',
    drugB: 'class:Antiplatelet',
    severity: 'warning',
    riskClassification: 'potential_interaction_review',
    titleAr: 'تنبيه تداخل: مسكن NSAID + مميع صفائح (أسبرين / كلوبيدوغريل)',
    titleEn: 'Bleeding & Gastropathy Risk: NSAID + Antiplatelet',
    messageAr: 'يزداد خطر قرحة ونزيف الجهاز الهضمي، كما أن الإيبوبروفين قد يقلل فعالية الأسبرين الوقائية للقلب إذا أُخذ قبله.',
    messageEn: 'Increased GI bleeding risk; ibuprofen may also antagonize aspirin’s irreversible platelet inhibition.',
    recommendedActionAr: 'وصف مثبط مضخة البروتون (PPI) لحماية المعدة أو استخدام بديل غير NSAID.',
    recommendedActionEn: 'Co-prescribe a proton pump inhibitor (PPI) or use a non-NSAID analgesic.',
    source: 'ESC / BNF',
  },
  {
    id: 'ddi-clopidogrel-esomeprazole',
    drugA: 'clopidogrel',
    drugB: 'esomeprazole',
    severity: 'warning',
    riskClassification: 'potential_interaction_review',
    titleAr: 'تداخل دوائي: كلوبيدوغريل (Plavix) + إيزوميبرازول (Nexium)',
    titleEn: 'Reduced Antiplatelet Efficacy: Clopidogrel + Esomeprazole',
    messageAr: 'الإيزوميبرازول يثبط إنزيم CYP2C19 مما قد يقلل تحول الكلوبيدوغريل إلى شكله الفعال ويضعف الحماية من الجلطات.',
    messageEn: 'Esomeprazole inhibits CYP2C19 bioactivation of clopidogrel, potentially reducing antiplatelet efficacy.',
    recommendedActionAr: 'يُفضل استبدال إيزوميبرازول بـ بانتوبرازول (Pantoprazole / Controloc) لتجنب تثبيط CYP2C19.',
    recommendedActionEn: 'Switch PPI to Pantoprazole (Controloc), which has minimal CYP2C19 inhibition.',
    safeAlternativeAr: 'Pantoprazole (Controloc 40mg)',
    safeAlternativeEn: 'Pantoprazole 40 mg',
    source: 'FDA / ESC Dual Antiplatelet Guidelines',
  },
  {
    id: 'ddi-arb-nsaid',
    drugA: 'class:ARB_CCB',
    drugB: 'class:NSAID',
    severity: 'warning',
    riskClassification: 'potential_interaction_review',
    titleAr: 'تداخل كلوي وضغط الدم: ARB + مسكن NSAID',
    titleEn: 'Renal & Antihypertensive Interaction: ARB + NSAID',
    messageAr: 'مسكنات NSAIDs تقلل الفعالية الخافضة للضغط للفالسارتان وتزيد خطر القصور الكلوي الحاد وارتفاع البوتاسيوم.',
    messageEn: 'NSAIDs attenuate ARB antihypertensive effect and increase risk of acute kidney injury and hyperkalemia.',
    recommendedActionAr: 'مراقبة ضغط الدم ووظائف الكلى أو استخدام الباراسيتامول لتسكين الألم.',
    recommendedActionEn: 'Monitor BP and renal function; prefer paracetamol for analgesia.',
    source: 'ESC Hypertension Guidelines / BNF',
  },
  {
    id: 'ddi-ssri-nsaid',
    drugA: 'class:SSRI',
    drugB: 'class:NSAID',
    severity: 'warning',
    riskClassification: 'potential_interaction_review',
    titleAr: 'زيادة خطر النزيف الهضمي: SSRI (سيبرالكس) + NSAID',
    titleEn: 'Upper GI Bleeding Risk: SSRI + NSAID',
    messageAr: 'الجمع بين مثبطات استرداد السيروتونين (Escitalopram) ومسكنات NSAIDs يرفع خطر النزيف الهضمي العلوي.',
    messageEn: 'Combined SSRI and NSAID use synergistically elevates upper gastrointestinal bleeding risk.',
    recommendedActionAr: 'إضافة حماية للمعدة (PPI) أو استبدال المسكن بباراسيتامول.',
    recommendedActionEn: 'Add gastroprotection (PPI) or substitute paracetamol.',
    source: 'BNF / NICE Guidelines',
  },
  {
    id: 'ddi-fluoroquinolone-steroid-or-qt',
    drugA: 'class:Fluoroquinolone',
    drugB: 'class:Macrolide',
    severity: 'high_risk',
    riskClassification: 'major_interaction',
    titleAr: 'خطر تطاول فترة QT واضطراب نظم القلب: Fluoroquinolone + Macrolide',
    titleEn: 'Additive QT Prolongation Risk: Fluoroquinolone + Macrolide',
    messageAr: 'الجمع بين الفلوروكينولونات والماكروليد يزيد خطر تطاول موجة QT واضطراب النظم البطيني (Torsades de Pointes).',
    messageEn: 'Additive QTc prolongation increases risk of ventricular arrhythmias.',
    recommendedActionAr: 'تجنب الجمع إلا عند الضرورة القصوى مع تخطيط قلب (ECG) ومراقبة الشوارد.',
    recommendedActionEn: 'Avoid combination unless clinically essential; perform baseline ECG and electrolyte check.',
    source: 'CredibleMeds / BNF',
  },
  // Merged from the former clinic formulary (clinical-safety-gate), December 2026.
  {
    id: 'ddi-nitrate-pde5',
    drugA: 'class:Nitrate',
    drugB: 'class:PDE5_Inhibitor',
    severity: 'critical_red',
    riskClassification: 'known_contraindication',
    titleAr: 'تداخل ممنوع: نترات + مثبطات PDE5 (سيلدينافيل)',
    titleEn: 'Contraindicated: Nitrate + PDE5 inhibitor',
    messageAr: 'الجمع بين النترات ومثبطات PDE5 يسبب هبوط ضغط دم حاد قد يكون مميتاً.',
    messageEn: 'Nitrates with PDE5 inhibitors cause severe, potentially fatal hypotension.',
    recommendedActionAr: 'لا يُصرف الدواءان معاً.',
    recommendedActionEn: 'Do not co-prescribe.',
    source: 'DDInter / OpenFDA label',
  },
  {
    id: 'ddi-warfarin-antibiotic',
    drugA: 'warfarin',
    drugB: 'metronidazole|ciprofloxacin|levofloxacin|clarithromycin',
    severity: 'high_risk',
    riskClassification: 'major_interaction',
    titleAr: 'تداخل هام مع الوارفارين (ارتفاع INR)',
    titleEn: 'Warfarin interaction (raised INR)',
    messageAr: 'هذا المضاد الحيوي يثبط استقلاب الوارفارين وقد يرفع INR بشكل خطير.',
    messageEn: 'This antibiotic inhibits warfarin metabolism and can raise INR dangerously.',
    recommendedActionAr: 'اختر بديلاً أقل تداخلاً أو افحص INR خلال 3 إلى 5 أيام.',
    recommendedActionEn: 'Prefer another antibiotic or check INR within 3 to 5 days.',
    source: 'DDInter / RxNorm',
  },
  {
    id: 'ddi-raas-spironolactone',
    drugA: 'class:ACE_Inhibitor|class:ARB|class:ARB_CCB|class:ARNI',
    drugB: 'class:Potassium_Sparing_Diuretic',
    severity: 'warning',
    riskClassification: 'major_interaction',
    titleAr: 'خطر فرط البوتاسيوم: ACE/ARB + سبيرونولاكتون',
    titleEn: 'Hyperkalaemia risk: ACE inhibitor/ARB + spironolactone',
    messageAr: 'الجمع يرفع خطر فرط البوتاسيوم وأذية الكلى.',
    messageEn: 'The combination raises the risk of hyperkalaemia and kidney injury.',
    recommendedActionAr: 'راقب البوتاسيوم والكرياتينين خلال أسبوعين وتجنب مكملات البوتاسيوم.',
    recommendedActionEn: 'Check potassium and creatinine within two weeks; avoid potassium supplements.',
    source: 'KDIGO / DDInter',
  },
  {
    id: 'ddi-acei-arb-nsaid',
    drugA: 'class:ACE_Inhibitor|class:ARB|class:ARNI',
    drugB: 'class:NSAID',
    severity: 'warning',
    riskClassification: 'potential_interaction_review',
    titleAr: 'تداخل كلوي وضغط: ACE/ARB + مضاد التهاب',
    titleEn: 'Kidney and BP interaction: ACE inhibitor/ARB + NSAID',
    messageAr: 'يقلل فعالية خافض الضغط ويرفع خطر أذية الكلى الحادة.',
    messageEn: 'Blunts the blood-pressure effect and raises the risk of acute kidney injury.',
    recommendedActionAr: 'أقل جرعة لأقصر مدة أو مسكن غير NSAID.',
    recommendedActionEn: 'Lowest dose for the shortest time, or a non-NSAID analgesic.',
    source: 'KDIGO / OpenFDA',
  },
  {
    id: 'ddi-clarithromycin-statin',
    drugA: 'clarithromycin',
    drugB: 'class:Statin',
    severity: 'high_risk',
    riskClassification: 'major_interaction',
    titleAr: 'خطر انحلال العضلات: كلاريثرومايسين + ستاتين',
    titleEn: 'Myopathy risk: clarithromycin + statin',
    messageAr: 'يثبط كلاريثرومايسين إنزيم CYP3A4 فيرتفع تركيز الستاتين.',
    messageEn: 'Strong CYP3A4 inhibition raises statin exposure and myopathy risk.',
    recommendedActionAr: 'استبدله بأزيثرومايسين أو أوقف الستاتين مؤقتاً أثناء المضاد.',
    recommendedActionEn: 'Use azithromycin instead or hold the statin during the course.',
    source: 'OpenFDA / DDInter',
  },
  {
    id: 'ddi-clopidogrel-omeprazole',
    drugA: 'clopidogrel',
    drugB: 'omeprazole',
    severity: 'warning',
    riskClassification: 'major_interaction',
    titleAr: 'انخفاض فعالية كلوبيدوقرل مع أوميبرازول',
    titleEn: 'Reduced clopidogrel effect with omeprazole',
    messageAr: 'يثبط أوميبرازول إنزيم CYP2C19 اللازم لتنشيط كلوبيدوقرل.',
    messageEn: 'Omeprazole inhibits the CYP2C19 activation of clopidogrel.',
    recommendedActionAr: 'استبدل أوميبرازول بـ بانتوبرازول.',
    recommendedActionEn: 'Switch to pantoprazole.',
    source: 'FDA label / ACC-AHA',
  },
  {
    id: 'ddi-ssri-tramadol',
    drugA: 'class:SSRI',
    drugB: 'tramadol',
    severity: 'high_risk',
    riskClassification: 'major_interaction',
    titleAr: 'خطر متلازمة السيروتونين والتشنجات: SSRI + ترامادول',
    titleEn: 'Serotonin syndrome and seizure risk: SSRI + tramadol',
    messageAr: 'الجمع يرفع خطر متلازمة السيروتونين ويخفض عتبة التشنج.',
    messageEn: 'The combination raises serotonin toxicity risk and lowers the seizure threshold.',
    recommendedActionAr: 'اختر مسكناً بديلاً أو راقب المريض بحذر.',
    recommendedActionEn: 'Prefer a non-serotonergic analgesic or monitor closely.',
    source: 'OpenFDA / DDInter',
  },
  {
    id: 'ddi-methotrexate-nsaid',
    drugA: 'methotrexate',
    drugB: 'class:NSAID|aspirin',
    severity: 'critical_red',
    riskClassification: 'known_contraindication',
    titleAr: 'تسمم خطير: ميثوتريكسات + مضاد التهاب',
    titleEn: 'Severe toxicity: methotrexate + NSAID',
    messageAr: 'تقلل مضادات الالتهاب إطراح الميثوتريكسات فيحدث تثبيط نخاع العظم.',
    messageEn: 'NSAIDs reduce methotrexate clearance and can cause severe bone-marrow suppression.',
    recommendedActionAr: 'تجنب الجمع إلا بإشراف اختصاصي مع مراقبة الدم ووظائف الكلى.',
    recommendedActionEn: 'Avoid unless supervised by a specialist with blood and kidney monitoring.',
    source: 'DailyMed / DDInter',
  },
];

// ============================================================================
// 3. Parsing & Identification Helpers
// ============================================================================

/** Lower case, Arabic letter variants folded (أ/إ/آ → ا, ة → ه, ى → ي). */
export function normalizeDrugText(value: string): string {
  return value.toLowerCase().replace(/[أإآ]/g, 'ا').replace(/ة/g, 'ه').replace(/ى/g, 'ي').replace(/\s+/g, ' ').trim();
}

function aliasesOf(profile: CanonicalDrugProfile): string[] {
  return [...profile.aliases, ...(IRAQI_TRADE_NAMES[profile.genericId] ?? [])];
}

/**
 * The registry entry a prescribed name refers to. The longest matching name
 * wins, so "esomeprazole" is not read as "omeprazole" and a combination
 * product is not read as one of its parts.
 */
function resolveCanonicalDrug(item: Pick<PrescriptionItem, 'drugName' | 'genericName' | 'brandName'>): CanonicalDrugProfile | null {
  const tokens = normalizeDrugText([item.drugName, item.genericName, item.brandName].filter(Boolean).join(' '));
  if (!tokens) return null;
  let best: CanonicalDrugProfile | null = null;
  let bestLen = 0;
  for (const profile of CANONICAL_DRUG_PROFILES) {
    for (const alias of aliasesOf(profile)) {
      const a = normalizeDrugText(alias);
      if (a.length > bestLen && tokens.includes(a)) {
        best = profile;
        bestLen = a.length;
      }
    }
  }
  return best;
}

/** Registry lookup by a free-text drug name (null when the drug is not in the registry). */
export function lookupDrugProfile(name: string): { genericId: string; nameEn: string; nameAr: string; therapeuticClass: string; source: string } | null {
  const p = resolveCanonicalDrug({ drugName: name });
  return p ? { genericId: p.genericId, nameEn: p.canonicalNameEn, nameAr: p.canonicalNameAr, therapeuticClass: p.therapeuticClass, source: p.source } : null;
}

function parseSingleDoseMg(item: PrescriptionItem): number | null {
  if (typeof item.dosageValue === 'number' && item.dosageValue > 0) {
    if (item.dosageUnit === 'g') return item.dosageValue * 1000;
    if (item.dosageUnit === 'mcg') return item.dosageValue / 1000;
    if (item.dosageUnit === 'mg') return item.dosageValue;
  }

  const combined = `${item.dosage || ''} ${item.drugName || ''}`.toLowerCase();

  // تطابق ميكروغرام مثل 50mcg أو 50 mcg
  const mcgMatch = combined.match(/(\d+(?:\.\d+)?)\s*(?:mcg|µg|ميكروغرام)/i);
  if (mcgMatch) {
    return parseFloat(mcgMatch[1]) / 1000;
  }

  // تطابق غرام مثل 1g أو 1 g (مع استبعاد 1g/5ml)
  const gramMatch = combined.match(/(\d+(?:\.\d+)?)\s*(?:g|gm|غرام)(?!\s*\/)/i);
  if (gramMatch) {
    return parseFloat(gramMatch[1]) * 1000;
  }

  // تطابق مليغرام مثل 500mg أو 1000 mg (مع استبعاد التركيز مثل 120mg/5ml)
  const mgMatch = combined.match(/(\d+(?:\.\d+)?)\s*(?:mg|ملغ|مجم)(?!\s*\/)/i);
  if (mgMatch) {
    return parseFloat(mgMatch[1]);
  }

  return null;
}

function parseDailyDosesCount(frequencyText: string): number {
  const f = (frequencyText || '').toLowerCase().trim();
  if (!f) return 1;

  if (/(4\s*مرات|اربع مرات|أربع مرات|كل\s*6\s*ساعات|qid|q6h)/i.test(f)) return 4;
  if (/(3\s*مرات|ثلاث مرات|كل\s*8\s*ساعات|tid|tds|q8h)/i.test(f)) return 3;
  if (/(مرتين|2\s*مرات|كل\s*12\s*ساعة|bid|bd|q12h)/i.test(f)) return 2;
  if (/(مرة واحدة|مرة يومياً|يومياً|صباحاً|مساءً|ليلاً|od|once|q24h|hs)/i.test(f)) return 1;
  if (/(اسبوعياً|أسبوعياً|weekly|once a week)/i.test(f)) return 1 / 7;

  return 1;
}

function getEffectiveAgeYears(patient?: MedicationSafetyPatientContext): number | undefined {
  if (!patient || typeof patient.ageYears !== 'number') return undefined;
  return patient.ageUnit === 'months' ? patient.ageYears / 12 : patient.ageYears;
}

function getEffectiveAgeMonths(patient?: MedicationSafetyPatientContext): number | undefined {
  if (!patient || typeof patient.ageYears !== 'number') return undefined;
  return patient.ageUnit === 'months' ? patient.ageYears : patient.ageYears * 12;
}

/** An endpoint is a generic id or class:Name; several may be joined with "|". */
function matchesRuleEndpoint(profile: CanonicalDrugProfile, endpoint: string): boolean {
  return endpoint.split('|').some((e) =>
    e.startsWith('class:') ? profile.therapeuticClass === e.slice('class:'.length) : profile.genericId === e
  );
}

// ============================================================================
// 4. Main Deterministic Validation Engine
// ============================================================================

export function runMedicationSafetyEngine(
  prescriptions: PrescriptionItem[],
  patientContext?: MedicationSafetyPatientContext
): MedicationSafetyValidationSummary {
  const alerts: CopilotClinicalAlert[] = [];
  const unknownDrugs: string[] = [];
  const seenAlertIds = new Set<string>();

  const pushAlert = (alert: CopilotClinicalAlert) => {
    if (seenAlertIds.has(alert.id)) return;
    seenAlertIds.add(alert.id);
    alerts.push(alert);
  };

  const activeItems = prescriptions.filter((p) => p.drugName && p.drugName.trim().length > 0);
  const ageYears = getEffectiveAgeYears(patientContext);
  const ageMonths = getEffectiveAgeMonths(patientContext);
  const isPediatric = typeof ageYears === 'number' && ageYears < 18;
  const allergiesLower = (patientContext?.allergies || []).map((a) => a.toLowerCase().trim());

  const resolvedList: {
    item: PrescriptionItem;
    profile: CanonicalDrugProfile | null;
  }[] = [];

  for (const item of activeItems) {
    const profile = resolveCanonicalDrug(item);
    const fallbackSpec = !profile ? lookupDrugSafetySpec(item.drugName) : null;
    resolvedList.push({ item, profile });

    // A0. Class allergy (also for drugs not in the registry).
    if (allergiesLower.length > 0) {
      const drugText = normalizeDrugText([item.drugName, item.genericName, item.brandName].filter(Boolean).join(' '));
      for (const rule of ALLERGY_CLASS_RULES) {
        const allergy = allergiesLower.find((alg) => rule.allergyTokens.some((t) => normalizeDrugText(alg).includes(normalizeDrugText(t))));
        // The drug belongs to the class by name, or by its registry allergy groups (catches trade names).
        const inClass = rule.drugTokens.some((t) => drugText.includes(normalizeDrugText(t))) || Boolean(profile?.allergyGroups.includes(rule.id));
        if (!allergy || !inClass) continue;
        pushAlert({
          id: `med-allergy-${item.id}`,
          category: 'allergy_conflict',
          severity: 'critical_red',
          riskClassification: 'allergy_match',
          titleAr: `تعارض حساسية دوائية خطير: ${item.drugName}`,
          titleEn: `Critical Drug Allergy Conflict: ${item.drugName}`,
          messageAr: `المريض لديه حساسية مسجلة تجاه (${allergy})، و"${item.drugName}" من مجموعة ${rule.classAr}.`,
          messageEn: `Patient has a documented allergy to "${allergy}" and "${item.drugName}" belongs to the ${rule.classEn}.`,
          offendingItems: [item.drugName, allergy],
          recommendedActionAr: 'إيقاف الدواء واختيار بديل من مجموعة مختلفة.',
          recommendedActionEn: 'Stop it and choose a drug from an unrelated class.',
          evidenceSource: 'Patient Allergy Record + Class Cross-Reactivity Rules',
          isDeterministicRule: true,
          requiresOverride: true,
        });
        break;
      }
    }

    // A. Unknown / Unverified Medication Reference Check (Never assume safe!)
    if (!profile && (!fallbackSpec || fallbackSpec.safetyReferenceStatus === 'unknown')) {
      unknownDrugs.push(item.drugName);
      pushAlert({
        id: `med-unknown-${item.id}`,
        category: 'unknown_safety_reference',
        severity: 'info',
        riskClassification: 'unknown_or_insufficient_data',
        titleAr: `مرجع سلامة غير متوفر محلياً: ${item.drugName}`,
        titleEn: `Unverified Local Monograph: ${item.drugName}`,
        messageAr: `الدواء "${item.drugName}" غير مدرج في قاعدة الجرعات والتداخلات المحلية المعتمدة؛ لم يتم التحقق من حده الأقصى أو تداخلاته تلقائياً.`,
        messageEn: `"${item.drugName}" is not in the local deterministic monograph registry; dose ceiling and interaction checks could not be automatically verified.`,
        offendingItems: [item.drugName],
        recommendedActionAr: 'يرجى مراجعة الجرعة والتداخلات يدوياً وفق الدليل الدوائي المعتمد.',
        recommendedActionEn: 'Verify dosing, contraindications, and interactions manually against an approved formulary.',
        evidenceSource: 'LOGOS Safety Engine — Honest Unknown Policy',
        isDeterministicRule: true,
      });
      continue;
    }

    const effectiveMaxSingle = profile?.maxSingleDoseMg ?? fallbackSpec?.maxSingleDoseMg;
    const effectiveMaxDaily = profile?.maxDailyDoseMg ?? fallbackSpec?.maxDailyDoseMg;
    const effectivePedMgKg = profile?.pediatricMgPerKgPerDose ?? fallbackSpec?.pediatricMgPerKg;
    const effectivePregnancyRisk = profile?.pregnancyRisk ?? fallbackSpec?.pregnancyRisk ?? 'unknown';
    const effectiveLactationRisk = profile?.lactationRisk ?? fallbackSpec?.lactationRisk ?? 'unknown';
    const doseSource = profile?.source ?? fallbackSpec?.doseLimitSource ?? 'Clinical Monograph';

    // B. Allergy Cross-Reactivity Check
    if (allergiesLower.length > 0) {
      const allergyTokens = [
        item.drugName.toLowerCase(),
        ...(profile?.aliases || []),
        ...(profile?.allergyGroups || []),
      ];

      const matchedAllergy = allergiesLower.find(
        (alg) =>
          alg.length >= 3 &&
          !alg.includes('nkda') &&
          !alg.includes('لا توجد') &&
          allergyTokens.some((tok) => tok.includes(alg) || alg.includes(tok))
      );

      if (matchedAllergy) {
        pushAlert({
          id: `med-allergy-${item.id}`,
          category: 'allergy_conflict',
          severity: 'critical_red',
          riskClassification: 'allergy_match',
          titleAr: `تعارض حساسية دوائية خطير: ${item.drugName}`,
          titleEn: `Critical Drug Allergy Conflict: ${item.drugName}`,
          messageAr: `المريض لديه حساسية مسجلة تجاه (${matchedAllergy})، والدواء الموصوف "${item.drugName}" ينتمي لنفس المجموعة الدوائية.`,
          messageEn: `Patient has documented allergy to "${matchedAllergy}", which cross-reacts with "${item.drugName}".`,
          offendingItems: [item.drugName, matchedAllergy],
          recommendedActionAr: 'إيقاف الدواء فوراً واختيار بديل من مجموعة كيميائية مختلفة تماماً.',
          recommendedActionEn: 'Discontinue immediately and select a structurally unrelated alternative.',
          evidenceSource: 'Patient Allergy Record + Cross-Reactivity Rules',
          isDeterministicRule: true,
          requiresOverride: true,
        });
      }
    }

    // C. Single Dose & Daily Dose Ceiling Check
    const singleMg = parseSingleDoseMg(item);
    const dailyTimes = parseDailyDosesCount(item.frequency);

    if (singleMg !== null && effectiveMaxSingle && singleMg > effectiveMaxSingle) {
      pushAlert({
        id: `med-single-overdose-${item.id}`,
        category: 'overdose',
        severity: 'critical_red',
        riskClassification: 'dose_related_toxicity',
        titleAr: `تجاوز الجرعة المفردة القصوى: ${item.drugName}`,
        titleEn: `Single Dose Exceeds Maximum Limit: ${item.drugName}`,
        messageAr: `الجرعة المفردة المدخلة (${singleMg} mg) تتجاوز الحد الأقصى المسموح للجرعة الواحدة (${effectiveMaxSingle} mg).`,
        messageEn: `Entered single dose (${singleMg} mg) exceeds the standard maximum single dose (${effectiveMaxSingle} mg).`,
        offendingItems: [item.drugName],
        recommendedActionAr: `تخفيض الجرعة المفردة إلى ≤ ${effectiveMaxSingle} mg.`,
        recommendedActionEn: `Reduce single dose to <= ${effectiveMaxSingle} mg.`,
        evidenceSource: doseSource,
        isDeterministicRule: true,
        requiresOverride: true,
      });
    }

    if (singleMg !== null && effectiveMaxDaily && dailyTimes >= 1) {
      const calculatedDailyMg = Math.round(singleMg * dailyTimes * 100) / 100;
      if (calculatedDailyMg > effectiveMaxDaily) {
        pushAlert({
          id: `med-daily-overdose-${item.id}`,
          category: 'overdose',
          severity: 'critical_red',
          riskClassification: 'dose_related_toxicity',
          titleAr: `تجاوز الجرعة اليومية القصوى: ${item.drugName}`,
          titleEn: `Daily Dose Exceeds Maximum Ceiling: ${item.drugName}`,
          messageAr: `إجمالي الجرعة اليومية المحسوبة (${calculatedDailyMg} mg/day) يتجاوز الحد اليومي الآمن (${effectiveMaxDaily} mg/day).`,
          messageEn: `Calculated daily dose (${calculatedDailyMg} mg/day) exceeds the maximum daily limit (${effectiveMaxDaily} mg/day).`,
          offendingItems: [item.drugName],
          recommendedActionAr: `تعديل الجرعة أو عدد المرات بحيث لا يتجاوز المجموع ${effectiveMaxDaily} mg يومياً.`,
          recommendedActionEn: `Adjust dose or frequency so total daily intake stays <= ${effectiveMaxDaily} mg/day.`,
          evidenceSource: doseSource,
          isDeterministicRule: true,
          requiresOverride: true,
        });
      }
    }

    // D. Pediatric Weight-Based & Age Safety Check
    if (isPediatric) {
      if (
        profile?.minPediatricAgeMonths &&
        typeof ageMonths === 'number' &&
        ageMonths < profile.minPediatricAgeMonths
      ) {
        pushAlert({
          id: `med-peds-age-${item.id}`,
          category: 'pediatric_dose_error',
          severity: 'high_risk',
          riskClassification: 'known_contraindication',
          titleAr: `تحذير عمر الطفل: ${item.drugName}`,
          titleEn: `Pediatric Age Restriction: ${item.drugName}`,
          messageAr: `الدواء "${item.drugName}" غير موصى به للأطفال دون عمر ${profile.minPediatricAgeMonths} أشهر.`,
          messageEn: `"${item.drugName}" is generally contraindicated/not recommended under ${profile.minPediatricAgeMonths} months of age.`,
          offendingItems: [item.drugName],
          recommendedActionAr: 'استخدام بديل مناسب لعمر الرضيع (مثل باراسيتامول عند اللزوم).',
          recommendedActionEn: 'Select an age-appropriate pediatric alternative.',
          evidenceSource: doseSource,
          isDeterministicRule: true,
        });
      }

      if (!patientContext?.weightKg || patientContext.weightKg <= 0) {
        pushAlert({
          id: `med-peds-missing-weight-${item.id}`,
          category: 'missing_clinical_data',
          severity: 'warning',
          riskClassification: 'unknown_or_insufficient_data',
          titleAr: 'وزن الطفل غير مسجل لحساب الجرعة بدقة',
          titleEn: 'Missing Pediatric Weight for Dose Verification',
          messageAr: `المريض طفل (${ageYears < 1 ? `${Math.round(ageMonths || 0)} شهر` : `${ageYears} سنة`}) ولم يتم إدخال الوزن بالكيلوغرام للتحقق من جرعة "${item.drugName}".`,
          messageEn: `Patient is pediatric and body weight (kg) is missing; weight-based dosing for "${item.drugName}" cannot be verified.`,
          offendingItems: [item.drugName],
          recommendedActionAr: 'إدخال وزن الطفل في العلامات الحيوية أو أدوات الأطفال للتحقق التلقائي.',
          recommendedActionEn: 'Enter patient weight in kg to enable automated mg/kg safety validation.',
          evidenceSource: 'Pediatric Medication Safety Standard',
          isDeterministicRule: true,
        });
      } else if (singleMg !== null && effectivePedMgKg) {
        const expectedMaxSingle = Math.round(patientContext.weightKg * effectivePedMgKg * 1.15);
        if (singleMg > expectedMaxSingle) {
          pushAlert({
            id: `med-peds-overdose-${item.id}`,
            category: 'pediatric_dose_error',
            severity: 'critical_red',
            riskClassification: 'dose_related_toxicity',
            titleAr: `جرعة زائدة حسب وزن الطفل (${patientContext.weightKg} كغم): ${item.drugName}`,
            titleEn: `Pediatric Weight-Based Overdose (${patientContext.weightKg} kg): ${item.drugName}`,
            messageAr: `الجرعة المفردة (${singleMg} mg) أعلى من الجرعة القياسية المحسوبة لوزن الطفل (~${Math.round(patientContext.weightKg * effectivePedMgKg)} mg بناءً على ${effectivePedMgKg} mg/kg).`,
            messageEn: `Single dose (${singleMg} mg) exceeds weight-adjusted target (~${Math.round(patientContext.weightKg * effectivePedMgKg)} mg at ${effectivePedMgKg} mg/kg).`,
            offendingItems: [item.drugName],
            recommendedActionAr: `تعديل الجرعة المفردة إلى ~${Math.round(patientContext.weightKg * effectivePedMgKg)} mg.`,
            recommendedActionEn: `Adjust single dose to ~${Math.round(patientContext.weightKg * effectivePedMgKg)} mg.`,
            evidenceSource: doseSource,
            isDeterministicRule: true,
            requiresOverride: true,
          });
        }
      }
    }

    // D2. Paediatric total daily dose per kg.
    if (
      isPediatric &&
      profile?.pediatricMaxDailyMgPerKg &&
      patientContext?.weightKg &&
      patientContext.weightKg > 0 &&
      singleMg !== null &&
      dailyTimes >= 1
    ) {
      const dailyMg = Math.round(singleMg * dailyTimes * 100) / 100;
      const limit = Math.round(patientContext.weightKg * profile.pediatricMaxDailyMgPerKg);
      if (dailyMg > limit) {
        pushAlert({
          id: `med-peds-daily-overdose-${item.id}`,
          category: 'pediatric_dose_error',
          severity: 'critical_red',
          riskClassification: 'dose_related_toxicity',
          titleAr: `الجرعة اليومية أعلى من الحد لوزن الطفل: ${item.drugName}`,
          titleEn: `Daily dose above the weight-based limit: ${item.drugName}`,
          messageAr: `الجرعة اليومية (${dailyMg} ملغ) أعلى من ${limit} ملغ (${profile.pediatricMaxDailyMgPerKg} ملغ/كغ/يوم لوزن ${patientContext.weightKg} كغ).`,
          messageEn: `Daily dose (${dailyMg} mg) is above ${limit} mg (${profile.pediatricMaxDailyMgPerKg} mg/kg/day for ${patientContext.weightKg} kg).`,
          offendingItems: [item.drugName],
          recommendedActionAr: `خفض الجرعة اليومية إلى ${limit} ملغ أو أقل.`,
          recommendedActionEn: `Reduce the daily total to ${limit} mg or less.`,
          evidenceSource: doseSource,
          isDeterministicRule: true,
          requiresOverride: true,
        });
      }
    }

    // E. Pregnancy & Lactation Safety Check
    if (patientContext?.isPregnant) {
      if (effectivePregnancyRisk === 'contraindicated') {
        pushAlert({
          id: `med-preg-contra-${item.id}`,
          category: 'pregnancy_lactation_risk',
          severity: 'critical_red',
          riskClassification: 'known_contraindication',
          titleAr: `ممنوع تماماً أثناء الحمل: ${item.drugName}`,
          titleEn: `Contraindicated in Pregnancy: ${item.drugName}`,
          messageAr: `الدواء "${item.drugName}" مصنف كممنوع أثناء الحمل وقد يسبب تشوهات خلقية أو أذى خطيراً للجنين.`,
          messageEn: `"${item.drugName}" is contraindicated during pregnancy due to known teratogenic or fetal risk.`,
          offendingItems: [item.drugName],
          recommendedActionAr: 'إيقاف الدواء فوراً واختيار بديل آمن للحامل.',
          recommendedActionEn: 'Discontinue immediately and substitute a pregnancy-safe alternative.',
          evidenceSource: doseSource,
          isDeterministicRule: true,
          requiresOverride: true,
        });
      } else if (effectivePregnancyRisk === 'caution') {
        pushAlert({
          id: `med-preg-caution-${item.id}`,
          category: 'pregnancy_lactation_risk',
          severity: 'warning',
          riskClassification: 'potential_interaction_review',
          titleAr: `يُستخدم بحذر أثناء الحمل: ${item.drugName}`,
          titleEn: `Use With Caution in Pregnancy: ${item.drugName}`,
          messageAr: `يتطلب "${item.drugName}" تقييم الفائدة مقابل المخاطر حسب ثلث الحمل.`,
          messageEn: `"${item.drugName}" requires risk-benefit evaluation depending on trimester.`,
          offendingItems: [item.drugName],
          evidenceSource: doseSource,
          isDeterministicRule: true,
        });
      }
    } else if (
      patientContext?.gender === 'female' &&
      typeof ageYears === 'number' &&
      ageYears >= 14 &&
      ageYears <= 50 &&
      patientContext.isPregnant === undefined &&
      effectivePregnancyRisk === 'contraindicated'
    ) {
      // Missing pregnancy status for high-teratogenicity drugs (e.g., Isotretinoin, ARB, Statin)
      pushAlert({
        id: `med-preg-unknown-${item.id}`,
        category: 'missing_clinical_data',
        severity: 'high_risk',
        riskClassification: 'unknown_or_insufficient_data',
        titleAr: `التحقق من حالة الحمل مطلوب قبل وصف: ${item.drugName}`,
        titleEn: `Pregnancy Status Verification Required: ${item.drugName}`,
        messageAr: `المريضة في سن الإنجاب والدواء "${item.drugName}" ممنوع أثناء الحمل؛ حالة الحمل غير محددة في الملف.`,
        messageEn: `Patient is of childbearing potential and "${item.drugName}" is contraindicated in pregnancy; pregnancy status is unrecorded.`,
        offendingItems: [item.drugName],
        recommendedActionAr: 'التأكد من نفي الحمل وتوثيقه في ملف المريضة قبل صرف الدواء.',
        recommendedActionEn: 'Exclude and document pregnancy status prior to prescribing.',
        evidenceSource: doseSource,
        isDeterministicRule: true,
      });
    }

    if (patientContext?.isBreastfeeding && effectiveLactationRisk === 'contraindicated') {
      pushAlert({
        id: `med-lactation-${item.id}`,
        category: 'pregnancy_lactation_risk',
        severity: 'high_risk',
        riskClassification: 'known_contraindication',
        titleAr: `ممنوع أثناء الرضاعة الطبيعية: ${item.drugName}`,
        titleEn: `Contraindicated During Breastfeeding: ${item.drugName}`,
        messageAr: `الدواء "${item.drugName}" يُفرز في حليب الأم وقد يضر بالرضيع.`,
        messageEn: `"${item.drugName}" is contraindicated during lactation due to infant exposure risk.`,
        offendingItems: [item.drugName],
        evidenceSource: doseSource,
        isDeterministicRule: true,
      });
    }

    // F0. Kidney impairment recorded but no eGFR value: the dose cannot be checked.
    if (
      profile?.renalRule &&
      typeof patientContext?.egfr !== 'number' &&
      (patientContext?.renalStatus === 'moderate_impairment' || patientContext?.renalStatus === 'severe_impairment')
    ) {
      pushAlert({
        id: `med-renal-unquantified-${item.id}`,
        category: 'renal_hepatic_adjustment',
        severity: 'high_risk',
        riskClassification: 'unknown_or_insufficient_data',
        titleAr: `قصور كلوي مسجل دون قيمة eGFR: ${item.drugName}`,
        titleEn: `Kidney impairment recorded without an eGFR value: ${item.drugName}`,
        messageAr: `الملف يذكر قصوراً كلوياً و"${item.drugName}" يحتاج تعديلاً حسب eGFR. ${profile.renalRule.noteAr}`,
        messageEn: `The record notes kidney impairment and "${item.drugName}" needs eGFR-based adjustment. ${profile.renalRule.noteEn}`,
        offendingItems: [item.drugName],
        recommendedActionAr: 'تحقق من eGFR قبل تثبيت الجرعة.',
        recommendedActionEn: 'Check eGFR before settling the dose.',
        evidenceSource: profile.source,
        isDeterministicRule: true,
      });
    }

    // F. Renal (eGFR) & Hepatic Impairment Check
    if (profile?.renalRule && typeof patientContext?.egfr === 'number') {
      const egfr = patientContext.egfr;
      if (
        profile.renalRule.contraindicatedBelowEgfr &&
        egfr < profile.renalRule.contraindicatedBelowEgfr
      ) {
        pushAlert({
          id: `med-renal-contra-${item.id}`,
          category: 'renal_hepatic_adjustment',
          severity: 'critical_red',
          riskClassification: 'known_contraindication',
          titleAr: `ممنوع بسبب قصور الكلى (eGFR ${egfr}): ${item.drugName}`,
          titleEn: `Renal Contraindication (eGFR ${egfr}): ${item.drugName}`,
          messageAr: profile.renalRule.noteAr,
          messageEn: profile.renalRule.noteEn,
          offendingItems: [item.drugName],
          recommendedActionAr: 'إيقاف الدواء أو استبداله بخيار آمن كلوياً.',
          recommendedActionEn: 'Discontinue or replace with a renally safe alternative.',
          evidenceSource: profile.source,
          isDeterministicRule: true,
          requiresOverride: true,
        });
      } else if (
        profile.renalRule.cautionBelowEgfr &&
        egfr < profile.renalRule.cautionBelowEgfr
      ) {
        pushAlert({
          id: `med-renal-caution-${item.id}`,
          category: 'renal_hepatic_adjustment',
          severity: 'warning',
          riskClassification: 'dose_related_toxicity',
          titleAr: `تعديل جرعة مطلوب لوظائف الكلى (eGFR ${egfr}): ${item.drugName}`,
          titleEn: `Renal Dose Adjustment Needed (eGFR ${egfr}): ${item.drugName}`,
          messageAr: profile.renalRule.noteAr,
          messageEn: profile.renalRule.noteEn,
          offendingItems: [item.drugName],
          evidenceSource: profile.source,
          isDeterministicRule: true,
        });
      }
    }

    if (profile?.hepaticRule && patientContext?.hasHepaticImpairment) {
      if (profile.hepaticRule.contraindicated) {
        pushAlert({
          id: `med-hepatic-contra-${item.id}`,
          category: 'renal_hepatic_adjustment',
          severity: 'critical_red',
          riskClassification: 'known_contraindication',
          titleAr: `ممنوع في القصور الكبدي: ${item.drugName}`,
          titleEn: `Contraindicated in Hepatic Impairment: ${item.drugName}`,
          messageAr: profile.hepaticRule.noteAr,
          messageEn: profile.hepaticRule.noteEn,
          offendingItems: [item.drugName],
          evidenceSource: profile.source,
          isDeterministicRule: true,
          requiresOverride: true,
        });
      } else {
        pushAlert({
          id: `med-hepatic-caution-${item.id}`,
          category: 'renal_hepatic_adjustment',
          severity: 'warning',
          riskClassification: 'dose_related_toxicity',
          titleAr: `تعديل جرعة مطلوب للقصور الكبدي: ${item.drugName}`,
          titleEn: `Hepatic Dose Limit Caution: ${item.drugName}`,
          messageAr: profile.hepaticRule.noteAr,
          messageEn: profile.hepaticRule.noteEn,
          offendingItems: [item.drugName],
          evidenceSource: profile.source,
          isDeterministicRule: true,
        });
      }
    }
  }

  // G. Pairwise Drug-Drug Interactions & Duplicate Therapy Checks
  for (let i = 0; i < resolvedList.length; i++) {
    for (let j = i + 1; j < resolvedList.length; j++) {
      const a = resolvedList[i];
      const b = resolvedList[j];
      if (!a.profile || !b.profile) continue;

      // 1. Duplicate Active Ingredient
      if (a.profile.genericId === b.profile.genericId) {
        pushAlert({
          id: `med-dup-ingredient-${a.item.id}-${b.item.id}`,
          category: 'duplicate_therapy',
          severity: 'high_risk',
          riskClassification: 'duplicate_active_ingredient',
          titleAr: `تكرار المادة الفعالة (${a.profile.canonicalNameAr})`,
          titleEn: `Duplicate Active Ingredient (${a.profile.canonicalNameEn})`,
          messageAr: `تم وصف "${a.item.drugName}" و "${b.item.drugName}" وكلاهما يحتوي على نفس المادة الفعالة (${a.profile.canonicalNameEn}) مما يرفع خطر الجرعة الزائدة.`,
          messageEn: `"${a.item.drugName}" and "${b.item.drugName}" contain the same active ingredient (${a.profile.canonicalNameEn}).`,
          offendingItems: [a.item.drugName, b.item.drugName],
          recommendedActionAr: 'حذف أحد الصنفين لتجنب تضاعف الجرعة.',
          recommendedActionEn: 'Remove one duplicate product to prevent cumulative toxicity.',
          evidenceSource: 'Duplicate Ingredient Guard',
          isDeterministicRule: true,
        });
        continue;
      }

      // 2. Duplicate Therapeutic Class (e.g., Two NSAIDs or Two PPIs)
      if (
        a.profile.therapeuticClass === b.profile.therapeuticClass &&
        ['NSAID', 'PPI', 'SSRI', 'Anticoagulant_DOAC', 'Fluoroquinolone'].includes(
          a.profile.therapeuticClass
        )
      ) {
        pushAlert({
          id: `med-dup-class-${a.item.id}-${b.item.id}`,
          category: 'duplicate_therapy',
          severity: 'high_risk',
          riskClassification: 'major_interaction',
          titleAr: `تكرار المجموعة العلاجية (${a.profile.therapeuticClass})`,
          titleEn: `Duplicate Therapeutic Class (${a.profile.therapeuticClass})`,
          messageAr: `تم وصف دواءين من نفس المجموعة العلاجية: "${a.item.drugName}" و "${b.item.drugName}" دون فائدة إضافية ومع زيادة الآثار الجانبية.`,
          messageEn: `Two agents from the same class (${a.profile.therapeuticClass}) were co-prescribed: "${a.item.drugName}" and "${b.item.drugName}".`,
          offendingItems: [a.item.drugName, b.item.drugName],
          recommendedActionAr: 'الاكتفاء بدواء واحد فقط من هذه المجموعة.',
          recommendedActionEn: 'Retain a single agent from this therapeutic class.',
          evidenceSource: 'Therapeutic Duplication Standard',
          isDeterministicRule: true,
        });
      }

      // 3. Specific DDI Rules
      for (const rule of DRUG_INTERACTION_RULES) {
        const directMatch =
          matchesRuleEndpoint(a.profile, rule.drugA) &&
          matchesRuleEndpoint(b.profile, rule.drugB);
        const reverseMatch =
          matchesRuleEndpoint(a.profile, rule.drugB) &&
          matchesRuleEndpoint(b.profile, rule.drugA);

        if (directMatch || reverseMatch) {
          pushAlert({
            id: `${rule.id}-${a.item.id}-${b.item.id}`,
            category: 'drug_interaction',
            severity: rule.severity,
            riskClassification: rule.riskClassification,
            titleAr: rule.titleAr,
            titleEn: rule.titleEn,
            messageAr: rule.messageAr,
            messageEn: rule.messageEn,
            offendingItems: [a.item.drugName, b.item.drugName],
            recommendedActionAr: rule.recommendedActionAr,
            recommendedActionEn: rule.recommendedActionEn,
            safeAlternativeAr: rule.safeAlternativeAr,
            safeAlternativeEn: rule.safeAlternativeEn,
            evidenceSource: rule.source,
            ruleId: rule.id,
            isDeterministicRule: true,
            requiresOverride: rule.severity === 'critical_red',
          });
        }
      }
    }
  }

  // H. Also check interactions against Patient's Chronic Home Medications!
  if (patientContext?.currentMedications && patientContext.currentMedications.length > 0) {
    const homeProfiles: { rawName: string; profile: CanonicalDrugProfile }[] = [];
    for (const rawMed of patientContext.currentMedications) {
      const p = resolveCanonicalDrug({ drugName: rawMed });
      if (p) homeProfiles.push({ rawName: rawMed, profile: p });
    }

    for (const prescribed of resolvedList) {
      if (!prescribed.profile) continue;
      for (const home of homeProfiles) {
        for (const rule of DRUG_INTERACTION_RULES) {
          const match =
            (matchesRuleEndpoint(prescribed.profile, rule.drugA) &&
              matchesRuleEndpoint(home.profile, rule.drugB)) ||
            (matchesRuleEndpoint(prescribed.profile, rule.drugB) &&
              matchesRuleEndpoint(home.profile, rule.drugA));

          if (match) {
            pushAlert({
              id: `home-${rule.id}-${prescribed.item.id}-${home.profile.genericId}`,
              category: 'drug_interaction',
              severity: rule.severity,
              riskClassification: rule.riskClassification,
              titleAr: `${rule.titleAr} (مع علاج المريض المزمن: ${home.rawName})`,
              titleEn: `${rule.titleEn} (with chronic medication: ${home.rawName})`,
              messageAr: rule.messageAr,
              messageEn: rule.messageEn,
              offendingItems: [prescribed.item.drugName, home.rawName],
              recommendedActionAr: rule.recommendedActionAr,
              recommendedActionEn: rule.recommendedActionEn,
              safeAlternativeAr: rule.safeAlternativeAr,
              safeAlternativeEn: rule.safeAlternativeEn,
              evidenceSource: `${rule.source} + Home Medication Reconciliation`,
              ruleId: rule.id,
              isDeterministicRule: true,
              requiresOverride: rule.severity === 'critical_red',
            });
          }
        }
      }
    }
  }

  // Sort alerts by severity: critical_red -> high_risk -> warning -> caution -> info
  const severityRank: Record<CopilotAlertSeverity, number> = {
    critical_red: 5,
    high_risk: 4,
    warning: 3,
    caution: 2,
    info: 1,
  };
  alerts.sort((a, b) => severityRank[b.severity] - severityRank[a.severity]);

  return {
    checkedAt: new Date().toISOString(),
    engineVersion: MEDICATION_SAFETY_ENGINE_VERSION,
    hasCriticalAlerts: alerts.some((a) => a.severity === 'critical_red'),
    hasHighRiskAlerts: alerts.some(
      (a) => a.severity === 'critical_red' || a.severity === 'high_risk'
    ),
    hasUnknownReferences: unknownDrugs.length > 0,
    alerts,
    checkedDrugCount: activeItems.length,
    unknownDrugs,
  };
}

export function buildSafetyContextFromPatientRecord(
  patient?: Partial<PatientRecord> | null,
  fallbackAge?: number,
  fallbackGender?: 'male' | 'female',
  vitalWeightKg?: number
): MedicationSafetyPatientContext {
  return {
    ageYears: patient?.age ?? fallbackAge,
    ageUnit: patient?.ageUnit ?? 'years',
    gender: patient?.gender ?? fallbackGender,
    weightKg: vitalWeightKg ?? patient?.latestWeightKg,
    isPregnant: patient?.isPregnant,
    isBreastfeeding: patient?.isBreastfeeding,
    egfr: patient?.latestEgfr,
    hasHepaticImpairment: patient?.hasHepaticImpairment,
    allergies: patient?.allergies ?? [],
    chronicDiseases: patient?.chronicDiseases ?? [],
    currentMedications: patient?.currentMedications ?? [],
  };
}
