// src/lib/clinical-safety-gate.ts

export type SafetyGateStatus = 'PASS' | 'WARN' | 'BLOCK';

export type SafetyCheckCategory =
  | 'allergy'
  | 'duplicate_therapy'
  | 'drug_interaction'
  | 'dose_limit'
  | 'renal_adjustment'
  | 'hepatic_precaution'
  | 'pregnancy_lactation'
  | 'pediatric_dosing'
  | 'contraindication'
  | 'missing_clinical_data';

export interface SafetyFinding {
  id: string;
  category: SafetyCheckCategory;
  severity: SafetyGateStatus;
  drugName: string;
  interactingDrug?: string;
  titleAr: string;
  titleEn: string;
  detailAr: string;
  detailEn: string;
  recommendationAr: string;
  recommendationEn: string;
  source: string;
}

export interface ClinicalInputSnapshot {
  patientId?: string;
  ageYears?: number;
  ageMonths?: number;
  weightKg?: number;
  sex?: 'male' | 'female';
  allergies?: string[];
  pregnant?: boolean | 'unknown';
  lactating?: boolean | 'unknown';
  egfrMlMin?: number | null;
  creatinineMgDl?: number | null;
  hepaticImpairment?: 'none' | 'mild' | 'moderate' | 'severe' | 'unknown';
  currentMedications?: string[];
  chronicConditions?: string[];
  vitals?: {
    bp?: string;
    hr?: string;
    temp?: string;
    spo2?: string;
    rr?: string;
    rbs?: string;
    weight?: string;
  };
  hx?: string;
  examination?: string;
  diagnosis?: string;
  investigations?: string[];
}

export interface CandidatePrescriptionItem {
  drugName: string;
  genericName?: string;
  strength?: string;
  dose?: string;
  route?: string;
  frequency?: string;
  duration?: string;
  instructions?: string;
}

export interface SafetyGateReport {
  overallStatus: SafetyGateStatus;
  canApproveDirectly: boolean;
  blockedDrugs: string[];
  findings: SafetyFinding[];
  missingCriticalFields: Array<{ key: string; labelAr: string; labelEn: string }>;
  formularyNotes: string[];
  evaluatedAt: string;
}

export interface IraqiFormularyEntry {
  generic: string;
  drugClass: string;
  commonIraqBrands: string[];
  standardStrengths: string[];
  maxDailyDoseMgAdult?: number;
  pediatricMgPerKgDayMax?: number;
  allergyGroups: string[];
  renalBlockBelowEgfr?: number;
  renalWarnBelowEgfr?: number;
  hepaticWarn?: boolean;
  hepaticBlockSevere?: boolean;
  pregnancyRisk: 'safe' | 'caution' | 'block' | 'block_3rd_trimester';
  lactationRisk: 'safe' | 'caution' | 'block';
  availabilityNoteAr: string;
  availabilityNoteEn: string;
}

/**
 * Curated Iraqi market formulary reference.
 * Explicitly scoped to common outpatient clinic drugs in Iraq; international databases
 * (RxNorm / DailyMed / OpenFDA) do not cover local Iraqi trade names or MOH distribution.
 */
export const IRAQI_FORMULARY: IraqiFormularyEntry[] = [
  {
    generic: 'amoxicillin',
    drugClass: 'penicillin',
    commonIraqBrands: ['amoxil', 'moxipen', 'hiconcil', 'amoxidal', 'اموكسيل'],
    standardStrengths: ['250 mg', '500 mg', '125 mg/5mL', '250 mg/5mL'],
    maxDailyDoseMgAdult: 3000,
    pediatricMgPerKgDayMax: 90,
    allergyGroups: ['penicillin', 'beta-lactam', 'amoxicillin'],
    renalWarnBelowEgfr: 30,
    pregnancyRisk: 'safe',
    lactationRisk: 'safe',
    availabilityNoteAr: 'متوفر واسعاً في الصيدليات العراقية (شراب وكبسول).',
    availabilityNoteEn: 'Widely available across Iraqi pharmacies (capsules & suspension).',
  },
  {
    generic: 'amoxicillin/clavulanate',
    drugClass: 'penicillin',
    commonIraqBrands: ['augmentin', 'amoclan', 'klavox', 'megamox', 'curam', 'اوغمنتين', 'اوكمنتين'],
    standardStrengths: ['625 mg', '1 g', '457 mg/5mL', '228 mg/5mL'],
    maxDailyDoseMgAdult: 3000,
    pediatricMgPerKgDayMax: 90,
    allergyGroups: ['penicillin', 'beta-lactam', 'amoxicillin', 'augmentin'],
    renalWarnBelowEgfr: 30,
    hepaticWarn: true,
    pregnancyRisk: 'safe',
    lactationRisk: 'safe',
    availabilityNoteAr: 'متوفر بأسماء Augmentin / Megamox / Curam في السوق العراقي.',
    availabilityNoteEn: 'Available in Iraq as Augmentin, Megamox, Curam, Amoclan.',
  },
  {
    generic: 'azithromycin',
    drugClass: 'macrolide',
    commonIraqBrands: ['zithromax', 'azomax', 'zitromax', 'ازيثرومايسين', 'زثروماكس'],
    standardStrengths: ['250 mg', '500 mg', '200 mg/5mL'],
    maxDailyDoseMgAdult: 500,
    pediatricMgPerKgDayMax: 12,
    allergyGroups: ['macrolide', 'azithromycin'],
    hepaticWarn: true,
    pregnancyRisk: 'safe',
    lactationRisk: 'safe',
    availabilityNoteAr: 'متوفر بكثرة كأقراص 500 ملغ وشراب أطفال 200 ملغ/5 مل.',
    availabilityNoteEn: 'Widely stocked as 500 mg tablets and 200 mg/5mL pediatric suspension.',
  },
  {
    generic: 'clarithromycin',
    drugClass: 'macrolide',
    commonIraqBrands: ['klacid', 'clarithro', 'كلاسيد'],
    standardStrengths: ['250 mg', '500 mg', '125 mg/5mL'],
    maxDailyDoseMgAdult: 1000,
    pediatricMgPerKgDayMax: 15,
    allergyGroups: ['macrolide', 'clarithromycin'],
    renalWarnBelowEgfr: 30,
    hepaticWarn: true,
    pregnancyRisk: 'caution',
    lactationRisk: 'caution',
    availabilityNoteAr: 'متوفر في العراق (Klacid 500mg) — انتبه لتداخلات CYP3A4 مع الستاتينات.',
    availabilityNoteEn: 'Available in Iraq (Klacid); strong CYP3A4 inhibitor (statin/warfarin caution).',
  },
  {
    generic: 'ciprofloxacin',
    drugClass: 'fluoroquinolone',
    commonIraqBrands: ['ciprobay', 'ciprodar', 'ciproxen', 'سيبروفلوكساسين', 'سبرو'],
    standardStrengths: ['250 mg', '500 mg', '750 mg'],
    maxDailyDoseMgAdult: 1500,
    allergyGroups: ['fluoroquinolone', 'quinolone', 'ciprofloxacin'],
    renalWarnBelowEgfr: 30,
    pregnancyRisk: 'block',
    lactationRisk: 'caution',
    availabilityNoteAr: 'متوفر في العراق (Ciprodar / Ciprobay) — يُتجنب في الحمل والأطفال إلا للضرورة القصوى.',
    availabilityNoteEn: 'Available in Iraq; avoid in pregnancy and routine pediatric use.',
  },
  {
    generic: 'metronidazole',
    drugClass: 'nitroimidazole',
    commonIraqBrands: ['flagyl', 'nidazole', 'فلاجيل'],
    standardStrengths: ['250 mg', '500 mg', '125 mg/5mL'],
    maxDailyDoseMgAdult: 2000,
    pediatricMgPerKgDayMax: 35,
    allergyGroups: ['metronidazole', 'nitroimidazole'],
    hepaticWarn: true,
    pregnancyRisk: 'caution',
    lactationRisk: 'caution',
    availabilityNoteAr: 'متوفر (Flagyl 500mg / شراب) — انتبه لتداخله الشديد مع الوارفارين.',
    availabilityNoteEn: 'Widely stocked as Flagyl; major warfarin interaction.',
  },
  {
    generic: 'doxycycline',
    drugClass: 'tetracycline',
    commonIraqBrands: ['vibramycin', 'doxydar', 'دوكسيسيكلين'],
    standardStrengths: ['100 mg'],
    maxDailyDoseMgAdult: 200,
    allergyGroups: ['tetracycline', 'doxycycline'],
    pregnancyRisk: 'block',
    lactationRisk: 'caution',
    availabilityNoteAr: 'يُمنع في الحمل والأطفال دون سن 8 سنوات.',
    availabilityNoteEn: 'Contraindicated in pregnancy and children < 8 years.',
  },
  {
    generic: 'nitrofurantoin',
    drugClass: 'urinary_antiseptic',
    commonIraqBrands: ['macrobid', 'uvamin', 'يوفامين'],
    standardStrengths: ['100 mg'],
    maxDailyDoseMgAdult: 400,
    allergyGroups: ['nitrofurantoin'],
    renalBlockBelowEgfr: 30,
    renalWarnBelowEgfr: 45,
    pregnancyRisk: 'block_3rd_trimester',
    lactationRisk: 'caution',
    availabilityNoteAr: 'متوفر (Uvamin Retard 100mg) — يُمنع إذا كان eGFR أقل من 30.',
    availabilityNoteEn: 'Available as Uvamin Retard; contraindicated if eGFR < 30 mL/min.',
  },
  {
    generic: 'paracetamol',
    drugClass: 'analgesic_antipyretic',
    commonIraqBrands: ['panadol', 'adol', 'tylenol', 'acetaminophen', 'بنادول', 'باراسيتامول', 'ادول'],
    standardStrengths: ['500 mg', '1000 mg', '120 mg/5mL', '250 mg/5mL'],
    maxDailyDoseMgAdult: 4000,
    pediatricMgPerKgDayMax: 75,
    allergyGroups: ['paracetamol', 'acetaminophen'],
    hepaticWarn: true,
    hepaticBlockSevere: false,
    pregnancyRisk: 'safe',
    lactationRisk: 'safe',
    availabilityNoteAr: 'متوفر بتركيزات متعددة — يجب عدم تجاوز 4 غم/يوم للبالغ (و2 غم عند أمراض الكبد).',
    availabilityNoteEn: 'Widely available; cap adult dose at 4 g/day (2 g/day in hepatic impairment).',
  },
  {
    generic: 'ibuprofen',
    drugClass: 'nsaid',
    commonIraqBrands: ['brufen', 'advil', 'nurofen', 'بروفين', 'ايبوبروفين'],
    standardStrengths: ['200 mg', '400 mg', '600 mg', '100 mg/5mL'],
    maxDailyDoseMgAdult: 2400,
    pediatricMgPerKgDayMax: 40,
    allergyGroups: ['nsaid', 'ibuprofen', 'aspirin'],
    renalBlockBelowEgfr: 30,
    renalWarnBelowEgfr: 60,
    hepaticWarn: true,
    pregnancyRisk: 'block_3rd_trimester',
    lactationRisk: 'safe',
    availabilityNoteAr: 'مضاد التهاب غير ستيرويدي (NSAID) — يُتجنب في القصور الكلوي أو القرحة الهضمية أو الثلث الثالث للحمل.',
    availabilityNoteEn: 'NSAID; avoid in renal impairment, active peptic ulcer, or 3rd trimester pregnancy.',
  },
  {
    generic: 'diclofenac',
    drugClass: 'nsaid',
    commonIraqBrands: ['voltaren', 'olfen', 'cataflam', 'فولتارين', 'اولفن', 'كتافلام'],
    standardStrengths: ['25 mg', '50 mg', '75 mg', '100 mg'],
    maxDailyDoseMgAdult: 150,
    allergyGroups: ['nsaid', 'diclofenac', 'aspirin'],
    renalBlockBelowEgfr: 30,
    renalWarnBelowEgfr: 60,
    hepaticWarn: true,
    pregnancyRisk: 'block_3rd_trimester',
    lactationRisk: 'safe',
    availabilityNoteAr: 'متوفر (Voltaren / Olfen) — الحد الأقصى اليومي 150 ملغ.',
    availabilityNoteEn: 'Available as Voltaren/Olfen; max daily dose 150 mg.',
  },
  {
    generic: 'aspirin',
    drugClass: 'antiplatelet_nsaid',
    commonIraqBrands: ['aspegic', 'aspicot', 'cardiprin', 'اسبرين', 'اسبيكوت'],
    standardStrengths: ['75 mg', '81 mg', '100 mg', '300 mg'],
    maxDailyDoseMgAdult: 4000,
    allergyGroups: ['nsaid', 'aspirin', 'salicylate'],
    renalWarnBelowEgfr: 30,
    pregnancyRisk: 'caution',
    lactationRisk: 'caution',
    availabilityNoteAr: 'يُمنع للأطفال تحت 16 سنة (خطر متلازمة Reye) إلا باستطباب تخصصي مثل كاواساكي.',
    availabilityNoteEn: 'Avoid in pediatric viral illness (<16y, Reye syndrome risk).',
  },
  {
    generic: 'metformin',
    drugClass: 'biguanide',
    commonIraqBrands: ['glucophage', 'dialon', 'كلوكوفاج', 'ميتفورمين'],
    standardStrengths: ['500 mg', '850 mg', '1000 mg'],
    maxDailyDoseMgAdult: 2550,
    allergyGroups: ['metformin'],
    renalBlockBelowEgfr: 30,
    renalWarnBelowEgfr: 45,
    hepaticBlockSevere: true,
    pregnancyRisk: 'safe',
    lactationRisk: 'safe',
    availabilityNoteAr: 'يُمنع تماماً عند eGFR < 30 mL/min بسبب خطر الحماض اللاكتيكي.',
    availabilityNoteEn: 'Contraindicated if eGFR < 30 mL/min (lactic acidosis risk).',
  },
  {
    generic: 'warfarin',
    drugClass: 'anticoagulant',
    commonIraqBrands: ['coumadin', 'marevan', 'وارفارين'],
    standardStrengths: ['1 mg', '3 mg', '5 mg'],
    allergyGroups: ['warfarin'],
    hepaticWarn: true,
    pregnancyRisk: 'block',
    lactationRisk: 'safe',
    availabilityNoteAr: 'مضاد تخثر عالي الخطورة — يُمنع في الحمل وتجب مراقبة INR والتداخلات.',
    availabilityNoteEn: 'High-alert anticoagulant; teratogenic in pregnancy; strict INR & DDI checks required.',
  },
  {
    generic: 'lisinopril',
    drugClass: 'ace_inhibitor',
    commonIraqBrands: ['zestril', 'lisinopril', 'زيستريل'],
    standardStrengths: ['5 mg', '10 mg', '20 mg'],
    maxDailyDoseMgAdult: 40,
    allergyGroups: ['ace_inhibitor', 'lisinopril'],
    renalWarnBelowEgfr: 30,
    pregnancyRisk: 'block',
    lactationRisk: 'caution',
    availabilityNoteAr: 'مثبط ACE — يُمنع قطعاً أثناء الحمل (تسمم جنيني).',
    availabilityNoteEn: 'ACE inhibitor; strictly contraindicated in pregnancy.',
  },
  {
    generic: 'valsartan',
    drugClass: 'arb',
    commonIraqBrands: ['diovan', 'exforge', 'tareg', 'ديوفان', 'اكسفورج'],
    standardStrengths: ['80 mg', '160 mg', '320 mg'],
    maxDailyDoseMgAdult: 320,
    allergyGroups: ['arb', 'valsartan'],
    renalWarnBelowEgfr: 30,
    pregnancyRisk: 'block',
    lactationRisk: 'caution',
    availabilityNoteAr: 'حاصر مستقبلات الأنجيوتنسين (ARB) — يُمنع قطعاً أثناء الحمل.',
    availabilityNoteEn: 'ARB; strictly contraindicated in pregnancy.',
  },
  {
    generic: 'spironolactone',
    drugClass: 'potassium_sparing_diuretic',
    commonIraqBrands: ['aldactone', 'الداكتون'],
    standardStrengths: ['25 mg', '50 mg', '100 mg'],
    maxDailyDoseMgAdult: 400,
    allergyGroups: ['spironolactone'],
    renalBlockBelowEgfr: 30,
    renalWarnBelowEgfr: 45,
    pregnancyRisk: 'block',
    lactationRisk: 'caution',
    availabilityNoteAr: 'يسبب ارتفاع البوتاسيوم خاصة مع مثبطات ACE/ARB أو القصور الكلوي.',
    availabilityNoteEn: 'Hyperkalemia risk with ACEi/ARBs or CKD.',
  },
  {
    generic: 'atorvastatin',
    drugClass: 'statin',
    commonIraqBrands: ['lipitor', 'atorva', 'تورفاست', 'ليبيتور'],
    standardStrengths: ['10 mg', '20 mg', '40 mg', '80 mg'],
    maxDailyDoseMgAdult: 80,
    allergyGroups: ['statin', 'atorvastatin'],
    hepaticBlockSevere: true,
    hepaticWarn: true,
    pregnancyRisk: 'block',
    lactationRisk: 'block',
    availabilityNoteAr: 'يُمنع في الحمل وأمراض الكبد النشطة.',
    availabilityNoteEn: 'Contraindicated in pregnancy, lactation, and active liver disease.',
  },
  {
    generic: 'sildenafil',
    drugClass: 'pde5_inhibitor',
    commonIraqBrands: ['viagra', 'silden', 'فياغرا'],
    standardStrengths: ['25 mg', '50 mg', '100 mg'],
    maxDailyDoseMgAdult: 100,
    allergyGroups: ['sildenafil'],
    pregnancyRisk: 'caution',
    lactationRisk: 'caution',
    availabilityNoteAr: 'يُمنع تماماً مع مركبات النترات (خطر هبوط ضغط مميت).',
    availabilityNoteEn: 'Absolute contraindication with nitrates (life-threatening hypotension).',
  },
  {
    generic: 'isosorbide dinitrate',
    drugClass: 'nitrate',
    commonIraqBrands: ['isordil', 'angised', 'nitroglycerin', 'نتروغليسيرين', 'ايزورديل'],
    standardStrengths: ['5 mg', '10 mg', '20 mg'],
    allergyGroups: ['nitrate'],
    pregnancyRisk: 'caution',
    lactationRisk: 'caution',
    availabilityNoteAr: 'موسع أوعية تاجية — يُمنع تزامنه مع Sildenafil / Tadalafil.',
    availabilityNoteEn: 'Coronary vasodilator; strictly contraindicated with PDE5 inhibitors.',
  },
  {
    generic: 'isotretinoin',
    drugClass: 'retinoid',
    commonIraqBrands: ['roaccutane', 'curacne', 'روأكوتان'],
    standardStrengths: ['10 mg', '20 mg'],
    allergyGroups: ['retinoid', 'isotretinoin'],
    hepaticBlockSevere: true,
    pregnancyRisk: 'block',
    lactationRisk: 'block',
    availabilityNoteAr: 'مشوّه جنيني شديد — يُمنع قطعاً في الحمل والرضاعة ومع التتراسيكلين.',
    availabilityNoteEn: 'High teratogenic risk; strictly contraindicated in pregnancy, lactation, and with tetracyclines.',
  },
  {
    generic: 'methotrexate',
    drugClass: 'dmard_antimetabolite',
    commonIraqBrands: ['trexall', 'ebetrexat', 'ميثوتريكسات'],
    standardStrengths: ['2.5 mg', '10 mg'],
    allergyGroups: ['methotrexate'],
    renalBlockBelowEgfr: 30,
    hepaticBlockSevere: true,
    pregnancyRisk: 'block',
    lactationRisk: 'block',
    availabilityNoteAr: 'يُعطى أسبوعياً وليس يومياً في الأمراض المناعية — يُمنع في الحمل.',
    availabilityNoteEn: 'Weekly dosing for autoimmune indications; strictly contraindicated in pregnancy.',
  },
  {
    generic: 'omeprazole',
    drugClass: 'ppi',
    commonIraqBrands: ['losec', 'gasec', 'omepral', 'اوميبرازول'],
    standardStrengths: ['20 mg', '40 mg'],
    maxDailyDoseMgAdult: 80,
    allergyGroups: ['ppi', 'omeprazole'],
    pregnancyRisk: 'safe',
    lactationRisk: 'safe',
    availabilityNoteAr: 'يقلل فعالية Clopidogrel (يُفضل Pantoprazole عند وجود Plavix).',
    availabilityNoteEn: 'Reduces Clopidogrel activation; prefer Pantoprazole with Plavix.',
  },
  {
    generic: 'clopidogrel',
    drugClass: 'antiplatelet',
    commonIraqBrands: ['plavix', 'clopex', 'بلافكس'],
    standardStrengths: ['75 mg'],
    maxDailyDoseMgAdult: 300,
    allergyGroups: ['clopidogrel'],
    pregnancyRisk: 'caution',
    lactationRisk: 'caution',
    availabilityNoteAr: 'مضاد صفائح — تجنب جمعه مع Omeprazole.',
    availabilityNoteEn: 'Antiplatelet; avoid co-administration with Omeprazole.',
  },
  {
    generic: 'tramadol',
    drugClass: 'opioid_analgesic',
    commonIraqBrands: ['tramal', 'ترامال', 'ترامادول'],
    standardStrengths: ['50 mg', '100 mg'],
    maxDailyDoseMgAdult: 400,
    allergyGroups: ['opioid', 'tramadol'],
    renalWarnBelowEgfr: 30,
    hepaticWarn: true,
    pregnancyRisk: 'caution',
    lactationRisk: 'block',
    availabilityNoteAr: 'مسكن مركزي — خطر متلازمة السيروتونين مع SSRIs ويُتجنب في الرضاعة والأطفال <12 سنة.',
    availabilityNoteEn: 'Central analgesic; serotonin syndrome risk with SSRIs; avoid in lactation and children <12y.',
  },
  {
    generic: 'fluoxetine',
    drugClass: 'ssri',
    commonIraqBrands: ['prozac', 'بروزاك', 'فلوكستين', 'sertraline', 'escitalopram', 'cipralex'],
    standardStrengths: ['10 mg', '20 mg'],
    maxDailyDoseMgAdult: 80,
    allergyGroups: ['ssri'],
    pregnancyRisk: 'caution',
    lactationRisk: 'caution',
    availabilityNoteAr: 'مضاد اكتئاب SSRI — راقب التداخل مع Tramadol وNSAIDs.',
    availabilityNoteEn: 'SSRI antidepressant; monitor serotonin & bleeding interactions.',
  },
];

interface InteractionRule {
  id: string;
  groupA: string[];
  groupB: string[];
  severity: 'BLOCK' | 'WARN';
  titleAr: string;
  titleEn: string;
  detailAr: string;
  detailEn: string;
  recommendationAr: string;
  recommendationEn: string;
  source: string;
}

const DETERMINISTIC_DDI_RULES: InteractionRule[] = [
  {
    id: 'ddi-nitrate-pde5',
    groupA: ['nitrate', 'isosorbide dinitrate'],
    groupB: ['pde5_inhibitor', 'sildenafil'],
    severity: 'BLOCK',
    titleAr: 'تداخل دوائي حرج: نترات + Sildenafil',
    titleEn: 'Critical DDI: Nitrate + PDE5 Inhibitor',
    detailAr: 'الجمع بين النترات ومثبطات PDE5 يسبب هبوط ضغط دم حاد قد يكون مميتاً.',
    detailEn: 'Concurrent nitrates and PDE5 inhibitors cause severe, potentially fatal hypotension.',
    recommendationAr: 'يُمنع صرف الدواءين معاً قطعاً (يجب فصل 24–48 ساعة على الأقل).',
    recommendationEn: 'Do not co-prescribe. Strictly contraindicated.',
    source: 'DDInter / OpenFDA Label',
  },
  {
    id: 'ddi-isotretinoin-tetracycline',
    groupA: ['isotretinoin', 'retinoid'],
    groupB: ['doxycycline', 'tetracycline'],
    severity: 'BLOCK',
    titleAr: 'تداخل دوائي حرج: Isotretinoin + Tetracycline',
    titleEn: 'Critical DDI: Isotretinoin + Tetracycline',
    detailAr: 'خطر مرتفع لارتفاع الضغط داخل الجمجمة الحميد (Pseudotumor cerebri).',
    detailEn: 'High risk of benign intracranial hypertension (pseudotumor cerebri).',
    recommendationAr: 'أوقف التتراسيكلين/دوكسيسيكلين تماماً قبل بدء Isotretinoin.',
    recommendationEn: 'Discontinue tetracycline before initiating isotretinoin.',
    source: 'DailyMed / DDInter',
  },
  {
    id: 'ddi-warfarin-nsaid',
    groupA: ['warfarin'],
    groupB: ['nsaid', 'ibuprofen', 'diclofenac', 'aspirin'],
    severity: 'BLOCK',
    titleAr: 'خطر نزيف شديد: Warfarin + NSAID / Aspirin',
    titleEn: 'Major Bleeding Risk: Warfarin + NSAID/Aspirin',
    detailAr: 'يرفع بشكل حاد خطر النزيف الهضمي والجهازي واضطراب INR.',
    detailEn: 'Substantially increases risk of major gastrointestinal and systemic hemorrhage.',
    recommendationAr: 'تجنب مضادات الالتهاب غير الستيرويدية واستبدلها بـ Paracetamol بجرعة منضبطة إن أمكن.',
    recommendationEn: 'Avoid NSAIDs; consider dose-capped acetaminophen if analgesia is needed.',
    source: 'DDInter / Clinical Anticoagulation Guidelines',
  },
  {
    id: 'ddi-warfarin-antibiotic',
    groupA: ['warfarin'],
    groupB: ['metronidazole', 'ciprofloxacin', 'clarithromycin'],
    severity: 'WARN',
    titleAr: 'تداخل هام مع الوارفارين (ارتفاع INR)',
    titleEn: 'Significant Warfarin Interaction (Elevated INR)',
    detailAr: 'هذا المضاد الحيوي يثبط استقلاب الوارفارين وقد يرفع INR بشكل خطير.',
    detailEn: 'Inhibits warfarin metabolism, significantly elevating INR and bleeding risk.',
    recommendationAr: 'اختر بديلاً أقل تداخلاً أو افحص INR خلال 3–5 أيام وخفض جرعة الوارفارين بإشراف الطبيب.',
    recommendationEn: 'Prefer an alternative antibiotic or monitor INR closely within 3–5 days.',
    source: 'DDInter / RxNorm',
  },
  {
    id: 'ddi-ace-spironolactone',
    groupA: ['ace_inhibitor', 'arb', 'lisinopril', 'valsartan'],
    groupB: ['spironolactone', 'potassium_sparing_diuretic'],
    severity: 'WARN',
    titleAr: 'تحذير فرط بوتاسيوم الدم (Hyperkalemia)',
    titleEn: 'Hyperkalemia Warning (RAAS + Spironolactone)',
    detailAr: 'الجمع بين مثبطات ACE/ARB وSpironolactone يرفع خطر فرط البوتاسيوم والقصور الكلوي.',
    detailEn: 'Co-administration increases risk of life-threatening hyperkalemia and AKI.',
    recommendationAr: 'راقب مستوى البوتاسيوم والكرياتينين خلال أسبوعين وتجنب مكملات البوتاسيوم.',
    recommendationEn: 'Monitor serum K+ and creatinine closely; avoid potassium supplements.',
    source: 'KDIGO / DDInter',
  },
  {
    id: 'ddi-ace-nsaid',
    groupA: ['ace_inhibitor', 'arb', 'lisinopril', 'valsartan'],
    groupB: ['nsaid', 'ibuprofen', 'diclofenac'],
    severity: 'WARN',
    titleAr: 'تداخل كلوي وضغط دم: ACEi/ARB + NSAID',
    titleEn: 'Renal & BP Interaction: ACEi/ARB + NSAID',
    detailAr: 'يقلل فعالية خافض الضغط ويرفع خطر أذية الكلى الحادة (خاصة مع المدرات).',
    detailEn: 'Blunts antihypertensive efficacy and increases risk of acute kidney injury.',
    recommendationAr: 'استخدم أقل جرعة لأقصر مدة أو اختر مسكناً غير NSAID.',
    recommendationEn: 'Use lowest dose for shortest duration or select non-NSAID alternative.',
    source: 'KDIGO / OpenFDA',
  },
  {
    id: 'ddi-clarithromycin-statin',
    groupA: ['clarithromycin'],
    groupB: ['statin', 'atorvastatin'],
    severity: 'WARN',
    titleAr: 'خطر انحلال الربيدات: Clarithromycin + Statin',
    titleEn: 'Myopathy / Rhabdomyolysis Risk: Clarithromycin + Statin',
    detailAr: 'يثبط Clarithromycin إنزيم CYP3A4 مما يرفع تركيز الستاتين في الدم.',
    detailEn: 'Strong CYP3A4 inhibition increases statin exposure and myopathy risk.',
    recommendationAr: 'استبدل Clarithromycin بـ Azithromycin أو أوقف الستاتين مؤقتاً أثناء فترة المضاد.',
    recommendationEn: 'Substitute Azithromycin or temporarily hold statin during macrolide course.',
    source: 'OpenFDA / DDInter',
  },
  {
    id: 'ddi-clopidogrel-omeprazole',
    groupA: ['clopidogrel'],
    groupB: ['omeprazole'],
    severity: 'WARN',
    titleAr: 'انخفاض فعالية Plavix مع Omeprazole',
    titleEn: 'Reduced Clopidogrel Efficacy with Omeprazole',
    detailAr: 'يثبط Omeprazole إنزيم CYP2C19 الضروري لتنشيط Clopidogrel.',
    detailEn: 'Omeprazole inhibits CYP2C19-mediated conversion of clopidogrel to its active metabolite.',
    recommendationAr: 'استبدل Omeprazole بـ Pantoprazole لحماية المعدة.',
    recommendationEn: 'Switch PPI to Pantoprazole.',
    source: 'FDA Boxed Precaution / ACC-AHA',
  },
  {
    id: 'ddi-ssri-tramadol',
    groupA: ['ssri', 'fluoxetine'],
    groupB: ['tramadol'],
    severity: 'WARN',
    titleAr: 'خطر متلازمة السيروتونين والتشنجات: SSRI + Tramadol',
    titleEn: 'Serotonin Syndrome & Seizure Risk: SSRI + Tramadol',
    detailAr: 'تزامن Tramadol مع SSRI يرفع خطر متلازمة السيروتونين ويخفض عتبة التشنج.',
    detailEn: 'Concurrent use increases risk of serotonin toxicity and seizures.',
    recommendationAr: 'اختر مسكناً بديلاً أو راقب المريض بحذر شديد.',
    recommendationEn: 'Prefer a non-serotonergic analgesic or monitor closely.',
    source: 'OpenFDA / DDInter',
  },
  {
    id: 'ddi-methotrexate-nsaid',
    groupA: ['methotrexate'],
    groupB: ['nsaid', 'ibuprofen', 'diclofenac', 'aspirin'],
    severity: 'BLOCK',
    titleAr: 'تسمم خطير: Methotrexate + NSAID',
    titleEn: 'Severe Toxicity Risk: Methotrexate + NSAID',
    detailAr: 'تقلل مضادات الالتهاب غير الستيرويدية إطراح Methotrexate مما يسبب تثبيط نخاع العظم.',
    detailEn: 'NSAIDs decrease renal clearance of methotrexate, risking severe myelosuppression.',
    recommendationAr: 'تجنب الجمع بينهما دون إشراف اختصاصي روماتيزم ومراقبة CBC/الكلى.',
    recommendationEn: 'Avoid co-administration unless specifically supervised with close lab monitoring.',
    source: 'DailyMed / DDInter',
  },
];

function normalizeToken(value: string): string {
  return value
    .toLowerCase()
    .replace(/[أإآ]/g, 'ا')
    .replace(/ة/g, 'ه')
    .replace(/ى/g, 'ي')
    .trim();
}

export function resolveFormularyEntry(rawName: string): IraqiFormularyEntry | null {
  const clean = normalizeToken(rawName);
  if (!clean) return null;

  for (const entry of IRAQI_FORMULARY) {
    if (clean.includes(normalizeToken(entry.generic))) return entry;
    if (entry.commonIraqBrands.some((b) => clean.includes(normalizeToken(b)))) {
      return entry;
    }
  }
  return null;
}

function extractDoseMg(doseText?: string, strengthText?: string): number | null {
  const combined = `${doseText || ''} ${strengthText || ''}`.toLowerCase();
  const gramMatch = combined.match(/(\d+(?:\.\d+)?)\s*(?:g|gm|gram)\b/);
  if (gramMatch) return Number(gramMatch[1]) * 1000;
  const mgMatch = combined.match(/(\d+(?:\.\d+)?)\s*mg\b/);
  if (mgMatch) return Number(mgMatch[1]);
  return null;
}

function extractDosesPerDay(frequencyText?: string): number {
  const f = normalizeToken(frequencyText || '');
  if (!f) return 1;
  if (/(qid|q6h|4\s*times|اربع مرات|كل 6 ساعات|1x4|4x1)/.test(f)) return 4;
  if (/(tid|q8h|3\s*times|ثلاث مرات|كل 8 ساعات|1x3|3x1)/.test(f)) return 3;
  if (/(bid|q12h|twice|2\s*times|مرتين|كل 12 ساعه|1x2|2x1)/.test(f)) return 2;
  if (/(od|qd|once|q24h|مره واحده|يوميا|1x1)/.test(f)) return 1;
  return 1;
}

function getEffectiveAgeYears(snapshot: ClinicalInputSnapshot): number | undefined {
  if (typeof snapshot.ageYears === 'number' && !Number.isNaN(snapshot.ageYears)) {
    return snapshot.ageYears;
  }
  if (typeof snapshot.ageMonths === 'number' && !Number.isNaN(snapshot.ageMonths)) {
    return snapshot.ageMonths / 12;
  }
  return undefined;
}

/**
 * Deterministic Safety Gate — executes strictly via programmatic clinical rules.
 * AI responses must NEVER override a BLOCK status returned by this engine.
 */
export function evaluatePrescriptionSafetyGate(
  snapshot: ClinicalInputSnapshot,
  candidates: CandidatePrescriptionItem[]
): SafetyGateReport {
  const findings: SafetyFinding[] = [];
  const formularyNotes: string[] = [];
  const missingCriticalFields: Array<{ key: string; labelAr: string; labelEn: string }> = [];

  const ageYears = getEffectiveAgeYears(snapshot);
  const isPediatric = typeof ageYears === 'number' && ageYears < 16;
  const weightKg =
    snapshot.weightKg ??
    (snapshot.vitals?.weight ? Number(snapshot.vitals.weight) || undefined : undefined);

  // 1. Identify missing clinical safety parameters (never silently assume)
  if (!snapshot.allergies) {
    missingCriticalFields.push({
      key: 'allergies',
      labelAr: 'حالة الحساسية الدوائية غير موثقة',
      labelEn: 'Drug allergy status not documented',
    });
  }
  if (isPediatric && !weightKg) {
    missingCriticalFields.push({
      key: 'weightKg',
      labelAr: 'وزن الطفل (كغم) غير مدخل للتحقق من الجرعة',
      labelEn: 'Pediatric weight (kg) missing for weight-based dose verification',
    });
  }
  if (
    snapshot.sex === 'female' &&
    typeof ageYears === 'number' &&
    ageYears >= 12 &&
    ageYears <= 52 &&
    (snapshot.pregnant === undefined || snapshot.pregnant === 'unknown')
  ) {
    missingCriticalFields.push({
      key: 'pregnancy',
      labelAr: 'حالة الحمل / الإرضاع غير محددة',
      labelEn: 'Pregnancy / lactation status not specified',
    });
  }

  const normalizedAllergies = (snapshot.allergies || []).map(normalizeToken);
  const currentMedEntries = (snapshot.currentMedications || []).map((name) => ({
    raw: name,
    entry: resolveFormularyEntry(name),
  }));

  const resolvedCandidates = candidates.map((item) => {
    const entry = resolveFormularyEntry(
      `${item.genericName || ''} ${item.drugName || ''}`
    );
    return { item, entry };
  });

  // Track duplicates across candidate list + existing medications
  const seenGenerics = new Map<string, string>();
  for (const cm of currentMedEntries) {
    const key = cm.entry?.generic || normalizeToken(cm.raw);
    if (key) seenGenerics.set(key, cm.raw);
  }

  for (let i = 0; i < resolvedCandidates.length; i++) {
    const { item, entry } = resolvedCandidates[i];
    const displayDrug = item.drugName || item.genericName || 'Unknown Drug';

    if (entry) {
      formularyNotes.push(`${entry.generic}: ${entry.availabilityNoteAr}`);
    }

    // A. Allergy & Cross-Reactivity Check
    const candidateGroups = entry
      ? entry.allergyGroups
      : [normalizeToken(displayDrug)];

    for (const allergy of normalizedAllergies) {
      if (!allergy || allergy === 'none' || allergy === 'nkda' || allergy === 'لا يوجد') {
        continue;
      }
      const directMatch =
        candidateGroups.some((g) => allergy.includes(g) || g.includes(allergy)) ||
        normalizeToken(displayDrug).includes(allergy);

      if (directMatch) {
        findings.push({
          id: `allergy-${i}-${allergy}`,
          category: 'allergy',
          severity: 'BLOCK',
          drugName: displayDrug,
          titleAr: `حساسية دوائية موثقة: ${displayDrug}`,
          titleEn: `Documented Drug Allergy: ${displayDrug}`,
          detailAr: `المريض لديه حساسية مسجلة تجاه (${allergy}) وهذا الدواء ينتمي لنفس المجموعة.`,
          detailEn: `Patient has a documented allergy to "${allergy}", matching this medication class.`,
          recommendationAr: 'أوقف اختيار هذا الدواء فوراً واختر بديلاً من مجموعة دوائية آمنة.',
          recommendationEn: 'Do not prescribe. Select an alternative from a non-cross-reacting class.',
          source: 'LOGOS Deterministic Allergy Gate',
        });
      }
    }

    // B. Duplicate Therapy Check
    const genericKey = entry?.generic || normalizeToken(displayDrug);
    if (genericKey && seenGenerics.has(genericKey)) {
      findings.push({
        id: `dup-${i}-${genericKey}`,
        category: 'duplicate_therapy',
        severity: 'WARN',
        drugName: displayDrug,
        interactingDrug: seenGenerics.get(genericKey),
        titleAr: `تكرار دوائي محتمل: ${displayDrug}`,
        titleEn: `Duplicate Therapy Detected: ${displayDrug}`,
        detailAr: `نفس المادة الفعالة (${genericKey}) موجودة مسبقاً ضمن الأدوية الحالية أو الوصفة (${seenGenerics.get(genericKey)}).`,
        detailEn: `Active ingredient (${genericKey}) duplicates "${seenGenerics.get(genericKey)}".`,
        recommendationAr: 'تحقق من عدم تكرار الصرف لتفادي الجرعة الزائدة.',
        recommendationEn: 'Review active regimen to prevent therapeutic duplication.',
        source: 'LOGOS Duplicate Therapy Guard',
      });
    } else if (genericKey) {
      seenGenerics.set(genericKey, displayDrug);
    }

    // C. Dose Limit & Pediatric Weight-Based Safety
    const singleDoseMg = extractDoseMg(item.dose, item.strength);
    const freqPerDay = extractDosesPerDay(item.frequency);
    const totalDailyMg = singleDoseMg ? singleDoseMg * freqPerDay : null;

    if (entry && totalDailyMg) {
      if (!isPediatric && entry.maxDailyDoseMgAdult && totalDailyMg > entry.maxDailyDoseMgAdult) {
        findings.push({
          id: `dose-adult-${i}`,
          category: 'dose_limit',
          severity: 'BLOCK',
          drugName: displayDrug,
          titleAr: `تجاوز الحد الأقصى للجرعة اليومية: ${displayDrug}`,
          titleEn: `Exceeds Maximum Daily Dose: ${displayDrug}`,
          detailAr: `الجرعة اليومية المحسوبة (${totalDailyMg} mg/day) تتجاوز الحد الأقصى المسموح للبالغ (${entry.maxDailyDoseMgAdult} mg/day).`,
          detailEn: `Calculated daily dose (${totalDailyMg} mg/day) exceeds adult max (${entry.maxDailyDoseMgAdult} mg/day).`,
          recommendationAr: 'خفّض الجرعة أو عدد المرات إلى ضمن الحد الآمن.',
          recommendationEn: 'Reduce dose or frequency within approved maximum daily limit.',
          source: 'DailyMed / BNF Dose Limits',
        });
      }

      if (isPediatric && weightKg && entry.pediatricMgPerKgDayMax) {
        const maxPedDaily = Math.round(weightKg * entry.pediatricMgPerKgDayMax);
        if (totalDailyMg > maxPedDaily * 1.05) {
          findings.push({
            id: `dose-ped-${i}`,
            category: 'pediatric_dosing',
            severity: 'BLOCK',
            drugName: displayDrug,
            titleAr: `جرعة أطفال تتجاوز الحد حسب الوزن: ${displayDrug}`,
            titleEn: `Pediatric Weight-Based Dose Exceeded: ${displayDrug}`,
            detailAr: `الجرعة (${totalDailyMg} mg/day) تتجاوز الحد الأقصى لطفل وزنه ${weightKg} كغم (${maxPedDaily} mg/day).`,
            detailEn: `Calculated dose (${totalDailyMg} mg/day) exceeds max for ${weightKg} kg child (${maxPedDaily} mg/day).`,
            recommendationAr: 'أعد حساب الجرعة بدقة وفق الوزن (mg/kg/day).',
            recommendationEn: 'Recalculate pediatric dose strictly by body weight (mg/kg/day).',
            source: 'BNF for Children / WHO Pediatric Dosing',
          });
        }
      }
    }

    // Pediatric age-specific contraindications
    if (isPediatric && entry) {
      if (entry.generic === 'aspirin') {
        findings.push({
          id: `ped-aspirin-${i}`,
          category: 'pediatric_dosing',
          severity: 'BLOCK',
          drugName: displayDrug,
          titleAr: 'ممنوع للأطفال: Aspirin (خطر متلازمة Reye)',
          titleEn: 'Pediatric Contraindication: Aspirin (Reye Syndrome)',
          detailAr: 'استخدام الأسبرين للأطفال دون 16 عاماً مرتبط بمتلازمة Reye القاتلة.',
          detailEn: 'Aspirin in patients <16 years carries risk of Reye syndrome.',
          recommendationAr: 'استخدم Paracetamol أو Ibuprofen (إذا كان العمر > 6 أشهر).',
          recommendationEn: 'Use acetaminophen or ibuprofen (if >6 months) instead.',
          source: 'WHO / AAP Guidelines',
        });
      }
      if (entry.generic === 'doxycycline' && typeof ageYears === 'number' && ageYears < 8) {
        findings.push({
          id: `ped-doxy-${i}`,
          category: 'pediatric_dosing',
          severity: 'BLOCK',
          drugName: displayDrug,
          titleAr: 'تجنب Doxycycline دون عمر 8 سنوات',
          titleEn: 'Avoid Doxycycline Under Age 8',
          detailAr: 'قد يسبب تصبغ الأسنان الدائم ونقص تنسج المينا لدى الأطفال الصغار.',
          detailEn: 'Risk of permanent dental discoloration and enamel hypoplasia in children <8y.',
          recommendationAr: 'اختر مضاداً حيوياً مناسباً لعمر الطفل.',
          recommendationEn: 'Select an age-appropriate pediatric antibiotic.',
          source: 'AAP / BNFc',
        });
      }
      if (entry.generic === 'ciprofloxacin') {
        findings.push({
          id: `ped-cipro-${i}`,
          category: 'pediatric_dosing',
          severity: 'WARN',
          drugName: displayDrug,
          titleAr: 'تحذير أطفال: الفلوروكينولونات (Ciprofloxacin)',
          titleEn: 'Pediatric Caution: Fluoroquinolone',
          detailAr: 'لا تُستخدم الفلوروكينولونات روتينياً في الأطفال لاحتمال أذية الغضاريف والمفاصل.',
          detailEn: 'Avoid routine pediatric fluoroquinolone use due to arthropathy risk.',
          recommendationAr: 'استخدم بديلاً آمناً للأطفال ما لم تكن هناك ضرورة ميكروبيولوجية مؤكدة.',
          recommendationEn: 'Use a safer pediatric alternative unless specifically indicated.',
          source: 'AAP / Infectious Disease Guidelines',
        });
      }
      if (entry.generic === 'tramadol' && typeof ageYears === 'number' && ageYears < 12) {
        findings.push({
          id: `ped-tramadol-${i}`,
          category: 'pediatric_dosing',
          severity: 'BLOCK',
          drugName: displayDrug,
          titleAr: 'ممنوع للأطفال دون 12 سنة: Tramadol',
          titleEn: 'Contraindicated <12 Years: Tramadol',
          detailAr: 'خطر تثبيط التنفس القاتل لدى الأطفال دون 12 عاماً.',
          detailEn: 'FDA boxed contraindication due to ultra-rapid metabolism & respiratory depression.',
          recommendationAr: 'يُمنع صرف Tramadol للأطفال دون 12 سنة.',
          recommendationEn: 'Do not prescribe tramadol in children under 12 years.',
          source: 'OpenFDA Boxed Warning',
        });
      }
    }

    // D. Renal Adjustment Check
    if (entry && typeof snapshot.egfrMlMin === 'number') {
      if (entry.renalBlockBelowEgfr && snapshot.egfrMlMin < entry.renalBlockBelowEgfr) {
        findings.push({
          id: `renal-block-${i}`,
          category: 'renal_adjustment',
          severity: 'BLOCK',
          drugName: displayDrug,
          titleAr: `ممنوع كلوياً (eGFR = ${snapshot.egfrMlMin}): ${displayDrug}`,
          titleEn: `Renal Contraindication (eGFR ${snapshot.egfrMlMin}): ${displayDrug}`,
          detailAr: `هذا الدواء ممنوع عندما يكون eGFR أقل من ${entry.renalBlockBelowEgfr} mL/min.`,
          detailEn: `Contraindicated below eGFR ${entry.renalBlockBelowEgfr} mL/min.`,
          recommendationAr: 'اختر بديلاً آمناً للقصور الكلوي.',
          recommendationEn: 'Select a renally safe alternative.',
          source: 'KDIGO Renal Dosing Rules',
        });
      } else if (entry.renalWarnBelowEgfr && snapshot.egfrMlMin < entry.renalWarnBelowEgfr) {
        findings.push({
          id: `renal-warn-${i}`,
          category: 'renal_adjustment',
          severity: 'WARN',
          drugName: displayDrug,
          titleAr: `تعديل الجرعة الكلوي مطلوب (eGFR = ${snapshot.egfrMlMin})`,
          titleEn: `Renal Dose Adjustment Required (eGFR ${snapshot.egfrMlMin})`,
          detailAr: `يحتاج ${displayDrug} إلى تعديل الجرعة أو إطالة الفاصل الزمني عند eGFR < ${entry.renalWarnBelowEgfr}.`,
          detailEn: `${displayDrug} requires dose/interval adjustment below eGFR ${entry.renalWarnBelowEgfr} mL/min.`,
          recommendationAr: 'اضبط الجرعة وفق وظيفة الكلى وراقب الكرياتينين.',
          recommendationEn: 'Adjust dose/interval and monitor serum creatinine.',
          source: 'KDIGO / Renal Drug Handbook',
        });
      }
    }

    // E. Hepatic Precautions
    if (entry && snapshot.hepaticImpairment && snapshot.hepaticImpairment !== 'none' && snapshot.hepaticImpairment !== 'unknown') {
      if (snapshot.hepaticImpairment === 'severe' && entry.hepaticBlockSevere) {
        findings.push({
          id: `hepatic-block-${i}`,
          category: 'hepatic_precaution',
          severity: 'BLOCK',
          drugName: displayDrug,
          titleAr: `ممنوع في القصور الكبدي الشديد: ${displayDrug}`,
          titleEn: `Contraindicated in Severe Hepatic Impairment: ${displayDrug}`,
          detailAr: 'خطر تسمم كبدي شديد أو تراكم دوائي خطير.',
          detailEn: 'High risk of hepatotoxicity or dangerous systemic accumulation.',
          recommendationAr: 'اختر بديلاً آمناً كبدياً.',
          recommendationEn: 'Choose a hepatically safe alternative.',
          source: 'LiverTox / DailyMed',
        });
      } else if (entry.hepaticWarn) {
        const extraParacetamol =
          entry.generic === 'paracetamol' && totalDailyMg && totalDailyMg > 2000;
        findings.push({
          id: `hepatic-warn-${i}`,
          category: 'hepatic_precaution',
          severity: extraParacetamol ? 'BLOCK' : 'WARN',
          drugName: displayDrug,
          titleAr: extraParacetamol
            ? 'تجاوز حد الباراسيتامول الكبدي (2 غم/يوم)'
            : `احتياط كبدي: ${displayDrug}`,
          titleEn: extraParacetamol
            ? 'Exceeds Hepatic Acetaminophen Cap (2 g/day)'
            : `Hepatic Precaution: ${displayDrug}`,
          detailAr: extraParacetamol
            ? 'الجرعة اليومية للباراسيتامول تتجاوز 2000 ملغ لمريض لديه اعتلال كبدي.'
            : `يتطلب ${displayDrug} حذراً وتقليلاً للجرعة مع مراقبة إنزيمات الكبد.`,
          detailEn: extraParacetamol
            ? 'Daily paracetamol exceeds 2000 mg cap in documented hepatic impairment.'
            : `${displayDrug} requires caution and LFT monitoring in hepatic impairment.`,
          recommendationAr: 'قلّل الجرعة أو استبدل الدواء وراقب وظائف الكبد.',
          recommendationEn: 'Reduce dose or substitute and monitor liver enzymes.',
          source: 'LiverTox / Clinical Guidelines',
        });
      }
    }

    // F. Pregnancy & Lactation Check
    if (entry && snapshot.pregnant === true) {
      if (entry.pregnancyRisk === 'block' || entry.pregnancyRisk === 'block_3rd_trimester') {
        findings.push({
          id: `preg-block-${i}`,
          category: 'pregnancy_lactation',
          severity: 'BLOCK',
          drugName: displayDrug,
          titleAr: `ممنوع أثناء الحمل: ${displayDrug}`,
          titleEn: `Contraindicated in Pregnancy: ${displayDrug}`,
          detailAr:
            entry.pregnancyRisk === 'block_3rd_trimester'
              ? 'خطر انغلاق القناة الشريانية المبكر وقلة السائل الأمنيوسي (خاصة بعد الأسبوع 20).'
              : 'دواء ذو خطورة عالية على الجنين ويُمنع صرفه أثناء الحمل.',
          detailEn:
            entry.pregnancyRisk === 'block_3rd_trimester'
              ? 'Risk of premature ductus arteriosus closure and fetal renal injury.'
              : 'High fetal/teratogenic risk; contraindicated in pregnancy.',
          recommendationAr: 'استبدل الدواء ببديل مثبت الأمان للحوامل.',
          recommendationEn: 'Replace with a pregnancy-safe alternative.',
          source: 'FDA PLLR / ACOG',
        });
      } else if (entry.pregnancyRisk === 'caution') {
        findings.push({
          id: `preg-warn-${i}`,
          category: 'pregnancy_lactation',
          severity: 'WARN',
          drugName: displayDrug,
          titleAr: `احتياط أثناء الحمل: ${displayDrug}`,
          titleEn: `Pregnancy Precaution: ${displayDrug}`,
          detailAr: 'يُستخدم فقط إذا فاقت الفائدة السريرية المخاطر المحتملة على الجنين.',
          detailEn: 'Use only when clinical benefit outweighs potential fetal risk.',
          recommendationAr: 'راجع البدائل الأكثر أماناً خلال الحمل.',
          recommendationEn: 'Review safer first-line pregnancy options.',
          source: 'FDA PLLR / ACOG',
        });
      }
    }

    if (entry && snapshot.lactating === true) {
      if (entry.lactationRisk === 'block') {
        findings.push({
          id: `lact-block-${i}`,
          category: 'pregnancy_lactation',
          severity: 'BLOCK',
          drugName: displayDrug,
          titleAr: `ممنوع أثناء الرضاعة الطبيعية: ${displayDrug}`,
          titleEn: `Contraindicated in Lactation: ${displayDrug}`,
          detailAr: 'يُفرز في حليب الأم وقد يسبب أذية خطيرة للرضيع.',
          detailEn: 'Excreted in breast milk with serious risk to the nursing infant.',
          recommendationAr: 'اختر بديلاً آمناً للمرضع.',
          recommendationEn: 'Select a lactation-compatible alternative.',
          source: 'LactMed / NIH',
        });
      } else if (entry.lactationRisk === 'caution') {
        findings.push({
          id: `lact-warn-${i}`,
          category: 'pregnancy_lactation',
          severity: 'WARN',
          drugName: displayDrug,
          titleAr: `احتياط أثناء الرضاعة: ${displayDrug}`,
          titleEn: `Lactation Caution: ${displayDrug}`,
          detailAr: 'راقب الرضيع أو اختر بديلاً ذا بيانات أمان أقوى للرضاعة.',
          detailEn: 'Monitor infant or prefer an agent with stronger LactMed safety data.',
          recommendationAr: 'راجع بدائل الرضاعة الآمنة.',
          recommendationEn: 'Consider preferred lactation-safe alternative.',
          source: 'LactMed / NIH',
        });
      }
    }
  }

  // G. Pairwise Drug–Drug Interactions (Candidate vs Candidate AND Candidate vs Current Meds)
  const allActiveTokens: Array<{ label: string; tags: string[] }> = [
    ...currentMedEntries.map((m) => ({
      label: m.raw,
      tags: m.entry ? [m.entry.generic, m.entry.drugClass] : [normalizeToken(m.raw)],
    })),
    ...resolvedCandidates.map(({ item, entry }) => ({
      label: item.drugName || item.genericName || 'Medication',
      tags: entry ? [entry.generic, entry.drugClass] : [normalizeToken(item.drugName)],
    })),
  ];

  const triggeredDdiPairs = new Set<string>();
  for (let a = 0; a < allActiveTokens.length; a++) {
    for (let b = a + 1; b < allActiveTokens.length; b++) {
      for (const rule of DETERMINISTIC_DDI_RULES) {
        const aIn1 = allActiveTokens[a].tags.some((t) => rule.groupA.includes(t));
        const bIn2 = allActiveTokens[b].tags.some((t) => rule.groupB.includes(t));
        const aIn2 = allActiveTokens[a].tags.some((t) => rule.groupB.includes(t));
        const bIn1 = allActiveTokens[b].tags.some((t) => rule.groupA.includes(t));

        if ((aIn1 && bIn2) || (aIn2 && bIn1)) {
          const pairKey = `${rule.id}:${[allActiveTokens[a].label, allActiveTokens[b].label].sort().join('|')}`;
          if (triggeredDdiPairs.has(pairKey)) continue;
          triggeredDdiPairs.add(pairKey);

          findings.push({
            id: pairKey,
            category: 'drug_interaction',
            severity: rule.severity,
            drugName: allActiveTokens[a].label,
            interactingDrug: allActiveTokens[b].label,
            titleAr: rule.titleAr,
            titleEn: rule.titleEn,
            detailAr: rule.detailAr,
            detailEn: rule.detailEn,
            recommendationAr: rule.recommendationAr,
            recommendationEn: rule.recommendationEn,
            source: rule.source,
          });
        }
      }
    }
  }

  const hasBlock = findings.some((f) => f.severity === 'BLOCK');
  const hasWarn =
    findings.some((f) => f.severity === 'WARN') || missingCriticalFields.length > 0;

  const overallStatus: SafetyGateStatus = hasBlock
    ? 'BLOCK'
    : hasWarn
      ? 'WARN'
      : 'PASS';

  const blockedDrugs = Array.from(
    new Set(findings.filter((f) => f.severity === 'BLOCK').map((f) => f.drugName))
  );

  return {
    overallStatus,
    canApproveDirectly: overallStatus !== 'BLOCK',
    blockedDrugs,
    findings,
    missingCriticalFields,
    formularyNotes: Array.from(new Set(formularyNotes)),
    evaluatedAt: new Date().toISOString(),
  };
}
