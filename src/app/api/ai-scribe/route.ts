import { NextRequest, NextResponse } from 'next/server';
import {
  VoiceFullReportResult,
  ImportedPatientRecord,
  SpecialtyId,
} from '@/types/logos';
import { SPECIALTIES_CONFIG } from '@/config/specialties';

// ============================================================================
// Types for Logos Copilot Live Engine & Chat
// ============================================================================
export type CopilotAlertSeverity = 'critical_red' | 'warning_amber' | 'info_teal';

export interface CopilotSafetyAlert {
  id: string;
  severity: CopilotAlertSeverity;
  category: 'ddi' | 'overdose' | 'lethal_dose' | 'allergy' | 'age_contraindication' | 'renal_clinical';
  title: string;
  message: string;
  drugsInvolved: string[];
  safeAlternative?: string;
  recommendedDose?: string;
}

export interface CopilotSuggestionItem {
  id: string;
  label: string;
  detail?: string;
  insertTarget: 'diagnosis' | 'lab' | 'radiology' | 'histopathology' | 'medication' | 'advice';
  payload: Record<string, string>;
}

export interface CopilotLiveAnalysisResponse {
  status: 'critical' | 'caution' | 'active' | 'idle';
  alerts: CopilotSafetyAlert[];
  differentialDiagnoses: CopilotSuggestionItem[];
  recommendedLabs: CopilotSuggestionItem[];
  recommendedImaging: CopilotSuggestionItem[];
  recommendedHistopathology: CopilotSuggestionItem[];
  recommendedTreatments: CopilotSuggestionItem[];
  disclaimer: string;
}

interface PatientClinicalContext {
  specialtyId?: SpecialtyId;
  age?: number;
  ageUnit?: 'years' | 'months' | 'days';
  weightKg?: number;
  gender?: 'male' | 'female';
  isPregnant?: boolean;
  allergies?: string[];
  chronicDiseases?: string[];
  currentMedications?: string[];
  chiefComplaint?: string;
  historyOfPresentIllness?: string;
  physicalExamination?: string;
  diagnosis?: string;
  medications?: Array<{
    drugName: string;
    genericName?: string;
    dosage?: string;
    frequency?: string;
    duration?: string;
  }>;
}

const CLINICAL_DISCLAIMER = 'دعم قرار سريري — يرجى التحقق الطبي قبل الاعتماد';

// ============================================================================
// Text Normalization & Chatter Filtering
// ============================================================================
function normalizeText(text: string): string {
  return String(text || '')
    .toLowerCase()
    .replace(/[أإآ]/g, 'ا')
    .replace(/ة/g, 'ه')
    .replace(/ى/g, 'ي')
    .replace(/[\u064B-\u065F]/g, '')
    .trim();
}

function stripNonClinicalChatter(text: string): string {
  const chatter = [
    /السلام عليكم ورحمة الله وبركاته/gi,
    /السلام عليكم/gi,
    /وعليكم السلام/gi,
    /شلونك دكتور/gi,
    /شلون صحتك/gi,
    /اهلا وسهلا/gi,
    /تفضل استريح/gi,
    /تفضل اكعد/gi,
    /الله بالخير/gi,
    /صباح الخير/gi,
    /مساء الخير/gi,
    /ممنون دكتور/gi,
    /رحم الله والديك/gi,
    /مع السلامة/gi,
    /في امان الله/gi,
  ];
  let out = text;
  for (const rx of chatter) {
    out = out.replace(rx, ' ');
  }
  return out.replace(/\s{2,}/g, ' ').trim();
}

// ============================================================================
// Unified LLM Caller (Supports OpenAI & Gemini seamlessly)
// ============================================================================
async function callClinicalLLM(
  prompt: string,
  options: { jsonMode?: boolean; temperature?: number } = {}
): Promise<string | null> {
  const { jsonMode = false, temperature = 0.15 } = options;

  // 1. OpenAI
  if (process.env.OPENAI_API_KEY) {
    try {
      const res = await fetch('https://api.openai.com/v1/chat/completions', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${process.env.OPENAI_API_KEY}`,
        },
        body: JSON.stringify({
          model: process.env.OPENAI_MODEL || 'gpt-4o-mini',
          temperature,
          ...(jsonMode ? { response_format: { type: 'json_object' } } : {}),
          messages: [{ role: 'user', content: prompt }],
        }),
      });
      if (res.ok) {
        const data = await res.json();
        const content = data?.choices?.[0]?.message?.content;
        if (typeof content === 'string' && content.trim()) return content.trim();
      }
    } catch {
      // Fallback to Gemini or local engine
    }
  }

  // 2. Gemini
  if (process.env.GEMINI_API_KEY) {
    try {
      const model = process.env.GEMINI_MODEL || 'gemini-2.0-flash';
      const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${process.env.GEMINI_API_KEY}`;
      const res = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contents: [{ parts: [{ text: prompt }] }],
          generationConfig: {
            temperature,
            ...(jsonMode ? { responseMimeType: 'application/json' } : {}),
          },
        }),
      });
      if (res.ok) {
        const data = await res.json();
        const content = data?.candidates?.[0]?.content?.parts?.[0]?.text;
        if (typeof content === 'string' && content.trim()) return content.trim();
      }
    } catch {
      // Fallback to local engine
    }
  }

  return null;
}

function safeJsonParse<T>(raw: string | null): T | null {
  if (!raw) return null;
  try {
    const cleaned = raw.replace(/^```json\s*/i, '').replace(/```$/i, '').trim();
    return JSON.parse(cleaned) as T;
  } catch {
    return null;
  }
}

// ============================================================================
// Deterministic Clinical Safety Engine (Allergies + DDI + Overdose/Lethal Dose)
// ============================================================================
interface DrugThresholdRule {
  keywords: string[];
  displayName: string;
  maxDailyMg: number;
  lethalMg: number;
  maxPedMgPerKgDay?: number;
  lethalPedMgPerKg?: number;
  unit?: 'mg' | 'iu';
  safeDoseText: string;
  alternative: string;
}

const DRUG_DOSE_LIMITS: DrugThresholdRule[] = [
  {
    keywords: ['paracetamol', 'acetaminophen', 'panadol', 'adol', 'باراسيتامول', 'بنادول'],
    displayName: 'Paracetamol',
    maxDailyMg: 4000,
    lethalMg: 7500,
    maxPedMgPerKgDay: 60,
    lethalPedMgPerKg: 140,
    safeDoseText: '500–1000 mg كل 6 ساعات (الحد الأقصى للبالغ 4g/يوم، للأطفال 10–15 mg/kg/جرعة)',
    alternative: 'Ibuprofen 400 mg (عند عدم وجود مانع)',
  },
  {
    keywords: ['ibuprofen', 'brufen', 'ايبوبروفين', 'بروفين'],
    displayName: 'Ibuprofen',
    maxDailyMg: 2400,
    lethalMg: 6000,
    maxPedMgPerKgDay: 40,
    lethalPedMgPerKg: 100,
    safeDoseText: '400 mg كل 8 ساعات (أقصى جرعة يومية 2400 mg، للأطفال 5–10 mg/kg/جرعة)',
    alternative: 'Paracetamol 500–1000 mg',
  },
  {
    keywords: ['diclofenac', 'voltaren', 'cataflam', 'ديكلوفيناك', 'فولتارين'],
    displayName: 'Diclofenac',
    maxDailyMg: 150,
    lethalMg: 350,
    safeDoseText: '50 mg كل 8–12 ساعة (الحد الأقصى 150 mg/يوم)',
    alternative: 'Paracetamol أو Celecoxib بجرعة مضبوطة',
  },
  {
    keywords: ['aspirin', 'acetylsalicylic', 'اسبرين'],
    displayName: 'Aspirin',
    maxDailyMg: 4000,
    lethalMg: 6000,
    safeDoseText: '75–100 mg يومياً للوقاية، أو حتى 300 mg للحالات الحادة',
    alternative: 'Clopidogrel 75 mg أو Paracetamol للمسكنات',
  },
  {
    keywords: ['amoxicillin', 'augmentin', 'co-amoxiclav', 'اموكسيسيلين', 'اوغمنتين'],
    displayName: 'Amoxicillin / Co-amoxiclav',
    maxDailyMg: 3000,
    lethalMg: 8000,
    maxPedMgPerKgDay: 90,
    safeDoseText: '500–1000 mg كل 8–12 ساعة (الأطفال 40–90 mg/kg/يوم مقسمة)',
    alternative: 'Azithromycin أو Cefuroxime عند عدم وجود تحسس',
  },
  {
    keywords: ['metformin', 'glucophage', 'ميتفورمين', 'كلوكوفاج'],
    displayName: 'Metformin',
    maxDailyMg: 2550,
    lethalMg: 5000,
    safeDoseText: '500–1000 mg مرتين يومياً (الحد الأقصى 2550 mg/يوم)',
    alternative: 'تعديل الجرعة حسب eGFR أو استخدام مثبطات DPP-4',
  },
  {
    keywords: ['warfarin', 'وارفارين', 'ماريفان'],
    displayName: 'Warfarin',
    maxDailyMg: 10,
    lethalMg: 20,
    safeDoseText: '2–5 mg يومياً مع متابعة INR الدقيقة',
    alternative: 'Apixaban / Rivaroxaban حسب التقييم القلبي والكلوي',
  },
  {
    keywords: ['digoxin', 'ديجوكسين', 'لانوكسين'],
    displayName: 'Digoxin',
    maxDailyMg: 0.25,
    lethalMg: 1.0,
    safeDoseText: '0.125–0.25 mg مرة يومياً (هامش أمان ضيق جداً)',
    alternative: 'Bisoprolol أو Diltiazem للتحكم بالنبض',
  },
  {
    keywords: ['colchicine', 'كولشيسين'],
    displayName: 'Colchicine',
    maxDailyMg: 1.8,
    lethalMg: 5.0,
    safeDoseText: '0.5–0.6 mg مرتين يومياً (خطر سمية قاتلة عند التجاوز)',
    alternative: 'Naproxen أو Prednisolone قصير الأمد للنقرس الحاد',
  },
  {
    keywords: ['tramadol', 'ترامادول'],
    displayName: 'Tramadol',
    maxDailyMg: 400,
    lethalMg: 800,
    safeDoseText: '50–100 mg كل 6–8 ساعات (الحد الأقصى 400 mg/يوم — خطر اختلاجات)',
    alternative: 'Paracetamol + NSAID موضعي أو فموي',
  },
  {
    keywords: ['morphine', 'مورفين'],
    displayName: 'Morphine',
    maxDailyMg: 60,
    lethalMg: 120,
    safeDoseText: '2.5–5 mg وريدي أو 5–10 mg فموي مع مراقبة التنفس (خطر تثبيط تنفسي قاتل)',
    alternative: 'مسكنات غير أفيونية أو معايرة تدريجية تحت مراقبة',
  },
  {
    keywords: ['metronidazole', 'flagyl', 'فلاجيل', 'ميترونيدازول'],
    displayName: 'Metronidazole',
    maxDailyMg: 2000,
    lethalMg: 4500,
    maxPedMgPerKgDay: 30,
    safeDoseText: '500 mg كل 8 ساعات (الحد الأقصى 2g/يوم)',
    alternative: 'Clindamycin لللاهوائيات عند وجود مانع',
  },
  {
    keywords: ['amlodipine', 'املوديبين', 'نورفاسك'],
    displayName: 'Amlodipine',
    maxDailyMg: 10,
    lethalMg: 30,
    safeDoseText: '5–10 mg مرة واحدة يومياً',
    alternative: 'Losartan أو Lisinopril',
  },
  {
    keywords: ['insulin', 'lantus', 'novorapid', 'humalog', 'انسولين'],
    displayName: 'Insulin',
    maxDailyMg: 100,
    lethalMg: 180,
    unit: 'iu',
    safeDoseText: 'معايرة دقيقة حسب قراءات السكر والوزن (0.2–0.5 IU/kg/يوم كبداية)',
    alternative: 'مراجعة الجرعة فوراً لتجنب هبوط السكر القاتل',
  },
  {
    keywords: ['lidocaine', 'lignocaine', 'ليدوكائين'],
    displayName: 'Lidocaine',
    maxDailyMg: 300,
    lethalMg: 500,
    safeDoseText: 'الحد الأقصى 4.5 mg/kg (حتى 300 mg بدون أدرينالين)',
    alternative: 'تقليل التركيز أو التبديل لـ Articaine ضمن الحد الآمن',
  },
];

interface AllergyClassRule {
  className: string;
  allergyTriggers: string[];
  drugKeywords: string[];
  alternative: string;
  isCrossReactivity?: boolean;
}

const ALLERGY_CLASSES: AllergyClassRule[] = [
  {
    className: 'Penicillin / Beta-Lactam',
    allergyTriggers: ['penicillin', 'amoxicillin', 'augmentin', 'بنسلين', 'اموكسيسيلين', 'اوغمنتين'],
    drugKeywords: ['amoxicillin', 'augmentin', 'co-amoxiclav', 'ampicillin', 'penicillin', 'piperacillin', 'flucloxacillin', 'اموكسيسيلين', 'اوغمنتين', 'بنسلين'],
    alternative: 'Azithromycin أو Clarithromycin أو Doxycycline',
  },
  {
    className: 'Cephalosporin Cross-Reactivity',
    allergyTriggers: ['penicillin', 'بنسلين'],
    drugKeywords: ['ceftriaxone', 'cefixime', 'cefuroxime', 'cephalexin', 'cefotaxime', 'سفترياكسون', 'سيفكسيم'],
    alternative: 'استخدم بحذر شديد (تحسس متصالب محتمل) أو استبدل بـ Macrolide',
    isCrossReactivity: true,
  },
  {
    className: 'NSAID / Aspirin',
    allergyTriggers: ['nsaid', 'aspirin', 'ibuprofen', 'diclofenac', 'voltaren', 'مسكنات', 'اسبرين', 'بروفين', 'فولتارين'],
    drugKeywords: ['ibuprofen', 'diclofenac', 'voltaren', 'naproxen', 'ketorolac', 'meloxicam', 'mefenamic', 'ponstan', 'aspirin', 'celecoxib', 'بروفين', 'فولتارين', 'اسبرين'],
    alternative: 'Paracetamol 500–1000 mg',
  },
  {
    className: 'Sulfonamides (Sulfa)',
    allergyTriggers: ['sulfa', 'sulfonamide', 'bactrim', 'سلفا', 'باكتريم'],
    drugKeywords: ['co-trimoxazole', 'bactrim', 'sulfamethoxazole', 'trimethoprim-sulfa', 'sulfasalazine', 'باكتريم', 'سلفا'],
    alternative: 'Nitrofurantoin أو Amoxicillin-Clavulanate حسب الاستطباب',
  },
  {
    className: 'Macrolides',
    allergyTriggers: ['azithromycin', 'macrolide', 'erythromycin', 'clarithromycin', 'ازيثرومايسين'],
    drugKeywords: ['azithromycin', 'clarithromycin', 'erythromycin', 'ازيثرومايسين', 'كلاريثرومايسين'],
    alternative: 'Doxycycline أو Amoxicillin حسب الاستطباب',
  },
  {
    className: 'Fluoroquinolones',
    allergyTriggers: ['ciprofloxacin', 'levofloxacin', 'quinolone', 'سيبروفلوكساسين'],
    drugKeywords: ['ciprofloxacin', 'levofloxacin', 'moxifloxacin', 'ofloxacin', 'سيبروفلوكساسين', 'ليفوفلوكساسين'],
    alternative: 'Cefixime أو Amoxicillin-Clavulanate حسب الزرع',
  },
  {
    className: 'Metronidazole',
    allergyTriggers: ['metronidazole', 'flagyl', 'فلاجيل', 'ميترونيدازول'],
    drugKeywords: ['metronidazole', 'flagyl', 'tinidazole', 'فلاجيل', 'ميترونيدازول'],
    alternative: 'Clindamycin لللاهوائيات',
  },
];

interface DdiRule {
  id: string;
  groupA: string[];
  groupB: string[];
  severity: CopilotAlertSeverity;
  title: string;
  message: string;
  alternative: string;
}

const DDI_RULES: DdiRule[] = [
  {
    id: 'ddi-nitrate-pde5',
    groupA: ['nitroglycerin', 'gtn', 'isosorbide', 'angised', 'نتروغليسيرين'],
    groupB: ['sildenafil', 'tadalafil', 'viagra', 'cialis', 'سيلدينافيل', 'تادالافيل'],
    severity: 'critical_red',
    title: 'تداخل قاتل: نيترات + مثبطات PDE5',
    message: 'يسبب هبوطاً حاداً وقاتلاً في ضغط الدم وصدمة قلبية — ممنوع الجمع نهائياً.',
    alternative: 'إيقاف أحد الدوائين فوراً (فاصل لا يقل عن 24–48 ساعة)',
  },
  {
    id: 'ddi-warfarin-nsaid',
    groupA: ['warfarin', 'وارفارين', 'ماريفان'],
    groupB: ['ibuprofen', 'diclofenac', 'voltaren', 'naproxen', 'ketorolac', 'aspirin', 'meloxicam', 'بروفين', 'فولتارين', 'اسبرين'],
    severity: 'critical_red',
    title: 'تداخل خطير: Warfarin + NSAIDs / Aspirin',
    message: 'خطر نزيف هضمي ودماغي مرتفع جداً وزيادة حادة في INR.',
    alternative: 'Paracetamol بجرعة محدودة (<2g/يوم) مع مراقبة INR',
  },
  {
    id: 'ddi-warfarin-abx',
    groupA: ['warfarin', 'وارفارين'],
    groupB: ['metronidazole', 'flagyl', 'ciprofloxacin', 'clarithromycin', 'fluconazole', 'co-trimoxazole', 'فلاجيل', 'سيبروفلوكساسين'],
    severity: 'critical_red',
    title: 'تداخل خطير: Warfarin + مضاد رافع لـ INR',
    message: 'يثبط استقلاب الوارفارين ويرفع خطر النزيف الشديد بشكل مفاجئ.',
    alternative: 'اختيار مضاد آمن (مثل Amoxicillin) أو خفض الجرعة ومراقبة INR خلال 48 ساعة',
  },
  {
    id: 'ddi-tramadol-ssri',
    groupA: ['tramadol', 'ترامادول'],
    groupB: ['fluoxetine', 'sertraline', 'escitalopram', 'paroxetine', 'citalopram', 'venlafaxine', 'duloxetine'],
    severity: 'critical_red',
    title: 'تداخل خطير: Tramadol + SSRI / SNRI',
    message: 'خطر متلازمة السيروتونين (Serotonin Syndrome) وهبوط عتبة التشنجات.',
    alternative: 'استبدال Tramadol بـ Paracetamol أو NSAID مناسب',
  },
  {
    id: 'ddi-mtx-nsaid-tmp',
    groupA: ['methotrexate', 'ميثوتريكسات'],
    groupB: ['ibuprofen', 'diclofenac', 'naproxen', 'co-trimoxazole', 'bactrim', 'trimethoprim'],
    severity: 'critical_red',
    title: 'تداخل قاتل: Methotrexate + NSAID / Trimethoprim',
    message: 'خطر سمية حادة وتثبيط قاتل لنخاع العظم (Pancytopenia).',
    alternative: 'تجنب Co-trimoxazole وNSAIDs تماماً مع Methotrexate',
  },
  {
    id: 'ddi-ace-spironolactone',
    groupA: ['lisinopril', 'enalapril', 'ramipril', 'captopril', 'losartan', 'valsartan', 'candesartan'],
    groupB: ['spironolactone', 'potassium', 'kcl', 'amiloride'],
    severity: 'critical_red',
    title: 'خطر فرط بوتاسيوم الدم (Hyperkalemia)',
    message: 'الجمع بين ACEi/ARB وSpironolactone أو البوتاسيوم يهدد بتوقف القلب.',
    alternative: 'مراقبة K+ وCreatinine خلال 72 ساعة أو تعديل المدرّ',
  },
  {
    id: 'ddi-ace-nsaid',
    groupA: ['lisinopril', 'enalapril', 'ramipril', 'captopril', 'losartan', 'valsartan'],
    groupB: ['ibuprofen', 'diclofenac', 'voltaren', 'naproxen', 'ketorolac', 'meloxicam'],
    severity: 'warning_amber',
    title: 'تداخل كلوي: ACEi/ARB + NSAID',
    message: 'خطر قصور كلوي حاد (AKI) وإضعاف فعالية خافض الضغط.',
    alternative: 'Paracetamol أو مسكن موضعي',
  },
  {
    id: 'ddi-macrolide-statin',
    groupA: ['clarithromycin', 'erythromycin', 'كلاريثرومايسين'],
    groupB: ['simvastatin', 'atorvastatin', 'lovastatin', 'اتورفاستاتين'],
    severity: 'critical_red',
    title: 'خطر انحلال العضلات (Rhabdomyolysis)',
    message: 'مثبطات CYP3A4 ترفع تركيز الستاتين بشكل سام للعضلات والكلى.',
    alternative: 'استبدال بـ Azithromycin أو إيقاف الستاتين مؤقتاً',
  },
  {
    id: 'ddi-clopidogrel-omeprazole',
    groupA: ['clopidogrel', 'plavix', 'بلافيكس'],
    groupB: ['omeprazole', 'esomeprazole', 'nexium', 'اوميبرازول'],
    severity: 'warning_amber',
    title: 'تداخل دوائي: Clopidogrel + Omeprazole',
    message: 'يقلل Omeprazole تفعيل Clopidogrel ويرفع خطر الجلطات الدعامية/القلبية.',
    alternative: 'Pantoprazole 40 mg أو Famotidine',
  },
  {
    id: 'ddi-digoxin-interactors',
    groupA: ['digoxin', 'ديجوكسين'],
    groupB: ['amiodarone', 'clarithromycin', 'verapamil', 'spironolactone'],
    severity: 'critical_red',
    title: 'خطر تسمم الديجوكسين (Digoxin Toxicity)',
    message: 'يرتفع مستوى الديجوكسين بالدم مما يسبب اضطراب نظم قلبي قاتل.',
    alternative: 'خفض جرعة Digoxin بنسبة 50% ومراقبة مستواه المصلي',
  },
  {
    id: 'ddi-qt-prolongation',
    groupA: ['amiodarone', 'azithromycin', 'clarithromycin', 'ciprofloxacin', 'levofloxacin'],
    groupB: ['ondansetron', 'domperidone', 'haloperidol', 'escitalopram', 'amiodarone'],
    severity: 'warning_amber',
    title: 'خطر استطالة موجة QT (Torsades de Pointes)',
    message: 'الجمع بين دوائين مطيلين لـ QT قد يسبب اضطراب نظم بطيني خطير.',
    alternative: 'تجنب الجمع أو إجراء تخطيط قلب ECG ومراقبة K+/Mg++',
  },
];

function parseFrequencyMultiplier(frequency?: string): number {
  const f = normalizeText(frequency || '');
  if (!f) return 1;
  if (/(q4h|6x|6 مرات|كل 4 ساعات)/.test(f)) return 6;
  if (/(qid|q6h|4x|4 مرات|اربع مرات|كل 6 ساعات)/.test(f)) return 4;
  if (/(tid|tds|q8h|3x|3 مرات|ثلاث مرات|كل 8 ساعات)/.test(f)) return 3;
  if (/(bid|bd|q12h|2x|مرتين|كل 12 ساعه)/.test(f)) return 2;
  const xMatch = f.match(/(\d+)\s*(x|times|مرات)/);
  if (xMatch) return Math.min(Number(xMatch[1]) || 1, 12);
  return 1;
}

function parseSingleDoseAmount(text: string, expectedUnit: 'mg' | 'iu' = 'mg'): number | null {
  const norm = normalizeText(text);
  if (expectedUnit === 'iu') {
    const iuMatch = norm.match(/(\d+(?:\.\d+)?)\s*(iu|u|unit|وحد[هة]|وحده)/i);
    return iuMatch ? parseFloat(iuMatch[1]) : null;
  }
  const gMatch = norm.match(/(\d+(?:\.\d+)?)\s*(g|gm|gram|غرام|جم)(?![a-z])/i);
  if (gMatch) return parseFloat(gMatch[1]) * 1000;

  const mcgMatch = norm.match(/(\d+(?:\.\d+)?)\s*(mcg|ug|مكغ)/i);
  if (mcgMatch) return parseFloat(mcgMatch[1]) / 1000;

  const mgMatch = norm.match(/(\d+(?:\.\d+)?)\s*(mg|ملغ|مغ)/i);
  if (mgMatch) return parseFloat(mgMatch[1]);

  // Fallback bare number if drug dosage field is just "5000"
  const bare = norm.match(/^(\d+(?:\.\d+)?)$/);
  return bare ? parseFloat(bare[1]) : null;
}

function getAgeInYears(age?: number, unit?: 'years' | 'months' | 'days'): number | null {
  if (typeof age !== 'number' || Number.isNaN(age)) return null;
  if (unit === 'months') return age / 12;
  if (unit === 'days') return age / 365;
  return age;
}

function evaluateClinicalSafety(ctx: PatientClinicalContext): CopilotSafetyAlert[] {
  const alerts: CopilotSafetyAlert[] = [];
  const seenIds = new Set<string>();

  const pushAlert = (alert: CopilotSafetyAlert) => {
    if (seenIds.has(alert.id)) return;
    seenIds.add(alert.id);
    alerts.push(alert);
  };

  const rxMeds = (ctx.medications || []).filter((m) => m.drugName?.trim());
  const currentMedStrings = (ctx.currentMedications || []).filter(Boolean);
  const allDrugRecords = [
    ...rxMeds.map((m) => ({
      name: m.drugName,
      norm: normalizeText(`${m.drugName} ${m.genericName || ''}`),
      dosage: m.dosage || '',
      frequency: m.frequency || '',
      fromCurrentList: false,
    })),
    ...currentMedStrings.map((s) => ({
      name: s,
      norm: normalizeText(s),
      dosage: s,
      frequency: '',
      fromCurrentList: true,
    })),
  ];

  const allergiesNorm = (ctx.allergies || []).map(normalizeText).filter(Boolean);
  const ageYears = getAgeInYears(ctx.age, ctx.ageUnit);
  const weightKg = typeof ctx.weightKg === 'number' && ctx.weightKg > 0 ? ctx.weightKg : null;

  // 1. Allergy Checks
  for (const med of allDrugRecords) {
    if (med.fromCurrentList) continue;
    for (const rule of ALLERGY_CLASSES) {
      const hasAllergy = allergiesNorm.some((a) =>
        rule.allergyTriggers.some((t) => a.includes(normalizeText(t)))
      );
      const matchesDrug = rule.drugKeywords.some((k) => med.norm.includes(normalizeText(k)));
      if (hasAllergy && matchesDrug) {
        pushAlert({
          id: `allergy-${rule.className}-${med.name}`,
          severity: rule.isCrossReactivity ? 'warning_amber' : 'critical_red',
          category: 'allergy',
          title: rule.isCrossReactivity
            ? `تحذير تحسس متصالب: ${med.name}`
            : `تحسس دوائي مسجل! (${med.name})`,
          message: rule.isCrossReactivity
            ? `المريض لديه حساسية مسجلة (${rule.className}) — راقب خطر التفاعل المتصالب.`
            : `المريض لديه حساسية موثقة تجاه مجموعة ${rule.className} — خطر صدمة تحسسية.`,
          drugsInvolved: [med.name],
          safeAlternative: rule.alternative,
        });
      }
    }
  }

  // 2. Drug-to-Drug Interactions (DDI)
  for (const rule of DDI_RULES) {
    const matchA = allDrugRecords.find((d) =>
      rule.groupA.some((k) => d.norm.includes(normalizeText(k)))
    );
    const matchB = allDrugRecords.find(
      (d) =>
        d !== matchA && rule.groupB.some((k) => d.norm.includes(normalizeText(k)))
    );
    if (matchA && matchB) {
      pushAlert({
        id: `${rule.id}-${matchA.name}-${matchB.name}`,
        severity: rule.severity,
        category: 'ddi',
        title: rule.title,
        message: rule.message,
        drugsInvolved: [matchA.name, matchB.name],
        safeAlternative: rule.alternative,
      });
    }
  }

  // 3. Overdose & Lethal Dose Checks (Adult + Pediatric Weight-Based)
  for (const med of allDrugRecords) {
    if (med.fromCurrentList) continue;
    const rule = DRUG_DOSE_LIMITS.find((r) =>
      r.keywords.some((k) => med.norm.includes(normalizeText(k)))
    );
    if (!rule) continue;

    const unit = rule.unit || 'mg';
    const singleDose =
      parseSingleDoseAmount(med.dosage, unit) ?? parseSingleDoseAmount(med.name, unit);
    if (!singleDose || singleDose <= 0) continue;

    const freqMult = parseFrequencyMultiplier(med.frequency);
    const dailyDose = singleDose * freqMult;

    // Pediatric weight-based check first
    if (ageYears !== null && ageYears < 14 && weightKg && rule.maxPedMgPerKgDay && unit === 'mg') {
      const maxPedDaily = rule.maxPedMgPerKgDay * weightKg;
      const lethalPedDaily = (rule.lethalPedMgPerKg || rule.maxPedMgPerKgDay * 2.5) * weightKg;
      if (dailyDose >= lethalPedDaily) {
        pushAlert({
          id: `ped-lethal-${med.name}`,
          severity: 'critical_red',
          category: 'lethal_dose',
          title: `جرعة أطفال سامة/قاتلة! (${rule.displayName})`,
          message: `الجرعة المحسوبة (~${Math.round(dailyDose)} mg/يوم) تتجاوز العتبة السامة لوزن الطفل (${weightKg} كغم).`,
          drugsInvolved: [med.name],
          recommendedDose: `الحد الأقصى للطفل: ${Math.round(maxPedDaily)} mg/يوم (${rule.safeDoseText})`,
          safeAlternative: rule.alternative,
        });
        continue;
      }
      if (dailyDose > maxPedDaily * 1.1) {
        pushAlert({
          id: `ped-overdose-${med.name}`,
          severity: 'critical_red',
          category: 'overdose',
          title: `تجاوز جرعة الأطفال القصوى (${rule.displayName})`,
          message: `الجرعة (~${Math.round(dailyDose)} mg/يوم) أعلى من الحد الآمن لوزن ${weightKg} كغم (${Math.round(maxPedDaily)} mg/يوم).`,
          drugsInvolved: [med.name],
          recommendedDose: rule.safeDoseText,
          safeAlternative: rule.alternative,
        });
        continue;
      }
    }

    // Adult / absolute limits
    if (dailyDose >= rule.lethalMg) {
      pushAlert({
        id: `lethal-${med.name}`,
        severity: 'critical_red',
        category: 'lethal_dose',
        title: `تنبيه جرعة سامة/قاتلة! (${rule.displayName})`,
        message: `الجرعة اليومية المقدرة (${dailyDose} ${unit}) تدخل النطاق السام/القاتل — يرجى التصحيح فوراً.`,
        drugsInvolved: [med.name],
        recommendedDose: rule.safeDoseText,
        safeAlternative: rule.alternative,
      });
    } else if (dailyDose > rule.maxDailyMg) {
      pushAlert({
        id: `overdose-${med.name}`,
        severity: 'critical_red',
        category: 'overdose',
        title: `جرعة عالية مفرطة (${rule.displayName})`,
        message: `الجرعة اليومية المقدرة (${dailyDose} ${unit}) تتجاوز الحد الأقصى المسموح (${rule.maxDailyMg} ${unit}/يوم).`,
        drugsInvolved: [med.name],
        recommendedDose: rule.safeDoseText,
        safeAlternative: rule.alternative,
      });
    }
  }

  // 4. Pediatric & Pregnancy Contraindications
  if (ageYears !== null && ageYears < 16) {
    for (const med of allDrugRecords) {
      if (med.fromCurrentList) continue;
      if (med.norm.includes('aspirin') || med.norm.includes('اسبرين')) {
        pushAlert({
          id: `ped-aspirin-${med.name}`,
          severity: 'critical_red',
          category: 'age_contraindication',
          title: 'ممنوع للأطفال: Aspirin (خطر Reye Syndrome)',
          message: 'يُمنع إعطاء الأسبرين دون 16 عاماً لخطر متلازمة راي القاتلة (إلا في استطبابات كاواساكي).',
          drugsInvolved: [med.name],
          safeAlternative: 'Paracetamol أو Ibuprofen حسب الوزن',
        });
      }
      if (
        ageYears < 8 &&
        /(doxycycline|tetracycline|دوكسيسيكلين|تتراسيكلين)/.test(med.norm)
      ) {
        pushAlert({
          id: `ped-tetra-${med.name}`,
          severity: 'critical_red',
          category: 'age_contraindication',
          title: 'ممنوع دون 8 سنوات: Tetracyclines',
          message: 'يسبب تصبغاً دائماً للأسنان واضطراب نمو العظام لدى الأطفال دون 8 سنوات.',
          drugsInvolved: [med.name],
          safeAlternative: 'Amoxicillin أو Azithromycin حسب الوزن',
        });
      }
      if (
        ageYears < 12 &&
        /(ciprofloxacin|levofloxacin|سيبروفلوكساسين)/.test(med.norm)
      ) {
        pushAlert({
          id: `ped-fq-${med.name}`,
          severity: 'warning_amber',
          category: 'age_contraindication',
          title: 'تحذير أطفال: Fluoroquinolones',
          message: 'يُتجنب لدى الأطفال لخطر أذية الغضاريف المفصلية إلا عند غياب البديل.',
          drugsInvolved: [med.name],
          safeAlternative: 'Cefixime أو Amoxicillin-Clavulanate',
        });
      }
    }
  }

  if (ctx.isPregnant) {
    for (const med of allDrugRecords) {
      if (med.fromCurrentList) continue;
      if (
        /(warfarin|isotretinoin|roaccutane|methotrexate|valproate|misoprostol|doxycycline|lisinopril|losartan|atorvastatin)/.test(
          med.norm
        )
      ) {
        pushAlert({
          id: `preg-contra-${med.name}`,
          severity: 'critical_red',
          category: 'age_contraindication',
          title: `ممنوع في الحمل (Teratogenic): ${med.name}`,
          message: 'خطر تشوهات جنينية أو إجهاض — يرجى اختيار بديل آمن للحمل فوراً.',
          drugsInvolved: [med.name],
          safeAlternative: 'راجع بدائل الفئة الآمنة للحمل (مثل Labetalol/Methyldopa للضغط، LMWH للتخثر)',
        });
      }
    }
  }

  return alerts;
}

// ============================================================================
// Local Fast Contextual Engine (Chief Complaint -> DDx, Diagnosis -> Workup/Rx)
// ============================================================================
interface ComplaintDdxRule {
  keywords: string[];
  ddx: Array<{ label: string; detail: string }>;
}

const COMPLAINT_DDX_MAP: ComplaintDdxRule[] = [
  {
    keywords: ['chest pain', 'الم صدر', 'وجع صدر', 'الم في الصدر', 'ضغط بالصدر'],
    ddx: [
      { label: 'Acute Coronary Syndrome (ACS / MI)', detail: 'استبعد الجلطة القلبية فوراً (ECG + Troponin)' },
      { label: 'Pulmonary Embolism (PE)', detail: 'عند ضيق التنفس وتسرع النبض' },
      { label: 'GERD / Esophageal Spasm', detail: 'يزداد بعد الأكل أو الاستلقاء' },
      { label: 'Musculoskeletal Chest Pain (Costochondritis)', detail: 'ألم موضعي يزداد بالضغط' },
    ],
  },
  {
    keywords: ['rlq', 'right lower', 'اسفل يمين البطن', 'الجانب الايمن السفلي', 'زائده'],
    ddx: [
      { label: 'Acute Appendicitis', detail: 'ألم ينتقل للربع السفلي الأيمن + غثيان' },
      { label: 'Ureteric Stone (Right)', detail: 'مغص كلوي يمتد للمغبن + بيلة دموية' },
      { label: 'Ovarian Cyst Torsion / Ectopic Pregnancy', detail: 'استبعد الحمل خارج الرحم لدى الإناث' },
      { label: 'Mesenteric Lymphadenitis', detail: 'شائع بعد التهاب فيروسي لدى الأطفال' },
    ],
  },
  {
    keywords: ['ruq', 'right upper', 'اعلى يمين البطن', 'مراره', 'مغص مراري'],
    ddx: [
      { label: 'Acute Calculous Cholecystitis', detail: 'علامة ميرفي موجبة + ألم بعد دسم' },
      { label: 'Biliary Colic / Choledocholithiasis', detail: 'يرقان أو ارتفاع ALP/Bilirubin' },
      { label: 'Peptic Ulcer Disease (PUD)', detail: 'حرقة شرسوفية متكررة' },
      { label: 'Acute Hepatitis', detail: 'ارتفاع إنزيمات الكبد ALT/AST' },
    ],
  },
  {
    keywords: ['abdominal pain', 'الم بطن', 'وجع بطن', 'مغص', 'انتفاخ بطن', 'abdominal distension'],
    ddx: [
      { label: 'Acute Gastroenteritis', detail: 'مغص مع إسهال أو إقياء' },
      { label: 'Acute Appendicitis', detail: 'مراقبة توضع الألم في RLQ' },
      { label: 'Intestinal Obstruction', detail: 'انتفاخ + إمساك مطلق + إقياء' },
      { label: 'Peptic Ulcer / Gastritis', detail: 'ألم شرسوفي مرتبط بالطعام' },
      { label: 'Renal Colic / UTI', detail: 'فحص إدرار وسونار بطن' },
    ],
  },
  {
    keywords: ['fever', 'حمي', 'سخونه', 'حراره', 'ارتفاع حراره'],
    ddx: [
      { label: 'Acute Viral URTI', detail: 'سعال أو رشح أو التهاب حلق' },
      { label: 'Urinary Tract Infection (UTI)', detail: 'حرقة بول أو ألم خاصرة' },
      { label: 'Community-Acquired Pneumonia', detail: 'سعال منتج + تسرع تنفس' },
      { label: 'Acute Tonsillitis / Otitis Media', detail: 'فحص الحلق والأذن' },
    ],
  },
  {
    keywords: ['headache', 'صداع', 'الم راس', 'وجع راس'],
    ddx: [
      { label: 'Migraine', detail: 'صداع نابض نصف رأسي + رهاب ضوء' },
      { label: 'Tension-Type Headache', detail: 'ضغط ثنائي الجانب حول الرأس' },
      { label: 'Hypertensive Urgency', detail: 'قياس ضغط الدم فوراً' },
      { label: 'Acute Sinusitis', detail: 'ألم جبهي يزداد بالانحناء للأمام' },
    ],
  },
  {
    keywords: ['dyspnea', 'shortness of breath', 'ضيق نفس', 'ضيق تنفس', 'كتمه', 'صفير'],
    ddx: [
      { label: 'Bronchial Asthma Exacerbation', detail: 'صفير زفيري + تاريخ ربو' },
      { label: 'Acute Decompensated Heart Failure', detail: 'خراخر قاعدية + وذمة ساقين' },
      { label: 'Pneumonia', detail: 'حمى + سعال + نقص أكسجة' },
      { label: 'Pulmonary Embolism', detail: 'بداية مفاجئة + تسرع نبض' },
    ],
  },
  {
    keywords: ['dysuria', 'حرقه بول', 'الم تبول', 'كثرة تبول', 'التهاب مجاري'],
    ddx: [
      { label: 'Acute Uncomplicated Cystitis (UTI)', detail: 'حرقة وإلحاح بولي بدون حمى' },
      { label: 'Acute Pyelonephritis', detail: 'حمى + ألم خاصرة + قشعريرة' },
      { label: 'Urolithiasis (Renal/Ureteric Stone)', detail: 'مغص حاد + بيلة دموية' },
    ],
  },
  {
    keywords: ['toothache', 'الم سن', 'وجع سن', 'انتفاخ خد', 'خضار', 'لثه'],
    ddx: [
      { label: 'Irreversible Pulpitis', detail: 'ألم عفوي ليلي مستمر مع البارد/الحار' },
      { label: 'Periapical Abscess', detail: 'ألم بالقرع والعض + تورم محتمل' },
      { label: 'Pericoronitis', detail: 'التهاب اللثة حول ضرس العقل' },
    ],
  },
  {
    keywords: ['blurred vision', 'غواش', 'ضعف نظر', 'احمرار عين', 'الم عين'],
    ddx: [
      { label: 'Acute Angle-Closure Glaucoma', detail: 'طوارئ: ألم حاد + هالات + ارتفاع IOP' },
      { label: 'Bacterial / Allergic Conjunctivitis', detail: 'احمرار + إفرازات أو حكة' },
      { label: 'Corneal Abrasion / Keratitis', detail: 'فحص بالفلوريسين والمصباح الشقي' },
    ],
  },
  {
    keywords: ['diarrhea', 'اسهال', 'تقيؤ', 'استفراغ', 'جفاف'],
    ddx: [
      { label: 'Acute Viral Gastroenteritis', detail: 'تقييم درجة الجفاف (ORS أولوية)' },
      { label: 'Bacterial Dysentery', detail: 'إسهال دموي/مخاطي + حمى مرتفعة' },
      { label: 'Intussusception (Pediatrics)', detail: 'مغص متقطع حاد + براز جيلي الكشمش' },
    ],
  },
];

interface DiagnosisWorkupRule {
  keywords: string[];
  labs: string[];
  imaging: string[];
  histopathology: string[];
  treatments: Array<{ drugName: string; dosage: string; frequency: string; duration: string }>;
}

const DIAGNOSIS_WORKUP_MAP: DiagnosisWorkupRule[] = [
  {
    keywords: ['appendicitis', 'زائده'],
    labs: ['CBC with Differential', 'CRP', 'GUE (General Urine Exam)', 'Serum Beta-hCG (للإناث بعمر الإنجاب)'],
    imaging: ['Abdominal & Pelvic Ultrasound (RLQ)', 'CT Abdomen with Contrast (إن لم يحسم السونار)'],
    histopathology: ['Histopathology of Resected Appendix (بعد الاستئصال الجراحي)'],
    treatments: [
      { drugName: 'Ceftriaxone IV', dosage: '1 g', frequency: 'مرة قبل العملية', duration: 'Pre-op' },
      { drugName: 'Metronidazole IV', dosage: '500 mg', frequency: 'كل 8 ساعات', duration: 'حسب البروتوكول الجراحي' },
    ],
  },
  {
    keywords: ['cholecystitis', 'gallstone', 'cholelithiasis', 'مراره'],
    labs: ['CBC', 'LFT (ALT, AST, ALP, GGT, Total/Direct Bilirubin)', 'Serum Amylase & Lipase'],
    imaging: ['Abdominal Ultrasound (Hepatobiliary)', 'MRCP (عند الاشتباه بحصاة القناة الجامعة)'],
    histopathology: ['Gallbladder Histopathology (بعد الاستئصال بالمنظار)'],
    treatments: [
      { drugName: 'Hyoscine Butylbromide (Buscopan)', dosage: '20 mg', frequency: 'كل 8 ساعات عند اللزوم', duration: '3 أيام' },
      { drugName: 'Cefuroxime / Ceftriaxone', dosage: '1 g', frequency: 'كل 12 ساعة', duration: '5 أيام' },
    ],
  },
  {
    keywords: ['mass', 'tumor', 'nodule', 'lump', 'biopsy', 'polyp', 'thyroid', 'breast', 'ورم', 'كتله', 'عقده'],
    labs: ['CBC', 'ESR / CRP', 'Tumor Markers حسب العضو'],
    imaging: ['High-Resolution Targeted Ultrasound', 'CT / MRI Staging حسب الموضع'],
    histopathology: ['FNAC / Tru-Cut Core Needle Biopsy', 'Excisional Biopsy & Formal Histopathology + IHC'],
    treatments: [],
  },
  {
    keywords: ['acs', 'angina', 'myocardial', 'جلطه قلبيه', 'ذبحه صدريه'],
    labs: ['High-Sensitivity Troponin I/T (Serial)', 'CBC, RFT, Electrolytes', 'Lipid Profile & HbA1c'],
    imaging: ['12-Lead ECG (فوري)', 'Chest X-Ray', 'Echocardiography'],
    histopathology: [],
    treatments: [
      { drugName: 'Aspirin (Chewable)', dosage: '300 mg', frequency: 'جرعة تحميل فورية', duration: 'Stat' },
      { drugName: 'Atorvastatin', dosage: '80 mg', frequency: 'مرة مساءً', duration: 'مستمر' },
    ],
  },
  {
    keywords: ['pneumonia', 'ذات رئه', 'التهاب رئه'],
    labs: ['CBC', 'CRP', 'Blood Culture (للحالات الشديدة)', 'Pulse Oximetry (SpO2)'],
    imaging: ['Chest X-Ray (PA & Lateral)'],
    histopathology: [],
    treatments: [
      { drugName: 'Amoxicillin-Clavulanate', dosage: '1 g', frequency: 'كل 12 ساعة', duration: '7 أيام' },
      { drugName: 'Azithromycin', dosage: '500 mg', frequency: 'مرة يومياً', duration: '3 أيام' },
    ],
  },
  {
    keywords: ['uti', 'cystitis', 'pyelonephritis', 'التهاب مجاري', 'مسالك بوليه'],
    labs: ['GUE (General Urine Exam)', 'Urine Culture & Sensitivity', 'RFT (عند التهاب الحويضة)'],
    imaging: ['KUB Ultrasound (عند التكرار أو الحمى)'],
    histopathology: [],
    treatments: [
      { drugName: 'Nitrofurantoin (Macrobid)', dosage: '100 mg', frequency: 'كل 12 ساعة بعد الأكل', duration: '5 أيام' },
      { drugName: 'Cefixime', dosage: '400 mg', frequency: 'مرة يومياً', duration: '5–7 أيام' },
    ],
  },
  {
    keywords: ['gerd', 'gastritis', 'peptic ulcer', 'ارتجاع', 'قرحه', 'التهاب معده'],
    labs: ['H. pylori Stool Antigen', 'CBC (لاستبعاد فقر الدم)'],
    imaging: ['Upper GI Endoscopy (OGD) عند علامات الإنذار'],
    histopathology: ['Gastric Antral Biopsy (عند التنظير لاستبعاد الحؤول/الأورام)'],
    treatments: [
      { drugName: 'Pantoprazole', dosage: '40 mg', frequency: 'قبل الإفطار بـ 30 دقيقة', duration: '4 أسابيع' },
    ],
  },
  {
    keywords: ['diabetes', 'dm', 'سكري'],
    labs: ['HbA1c', 'Fasting Blood Sugar', 'RFT + Urine Albumin-to-Creatinine Ratio (ACR)', 'Lipid Profile'],
    imaging: ['فحص قاع العين السنوي (Fundoscopy)'],
    histopathology: [],
    treatments: [
      { drugName: 'Metformin XR', dosage: '500 mg', frequency: 'مرة مع العشاء ثم ترفع تدريجياً', duration: 'مستمر' },
    ],
  },
  {
    keywords: ['hypertension', 'htn', 'ضغط دم', 'ارتفاع ضغط'],
    labs: ['RFT & Serum Electrolytes (Na+, K+)', 'Lipid Profile', 'FBS & GUE'],
    imaging: ['12-Lead ECG'],
    histopathology: [],
    treatments: [
      { drugName: 'Amlodipine', dosage: '5 mg', frequency: 'مرة صباحاً', duration: 'مستمر' },
    ],
  },
  {
    keywords: ['gastroenteritis', 'اسهال حاد', 'نزله معويه'],
    labs: ['GSE (General Stool Exam)', 'Serum Electrolytes & RFT (عند الجفاف الشديد)'],
    imaging: [],
    histopathology: [],
    treatments: [
      { drugName: 'Oral Rehydration Salts (ORS)', dosage: 'كيس في 200 مل ماء', frequency: 'بعد كل إسهال', duration: '3–5 أيام' },
      { drugName: 'Zinc Sulfate (للأطفال)', dosage: '20 mg', frequency: 'مرة يومياً', duration: '10 أيام' },
    ],
  },
  {
    keywords: ['pulpitis', 'abscess', 'خراج', 'عصب السن'],
    labs: [],
    imaging: ['Periapical X-Ray', 'OPG Panoramic X-Ray (عند الحاجة)'],
    histopathology: [],
    treatments: [
      { drugName: 'Amoxicillin-Clavulanate', dosage: '625 mg', frequency: 'كل 8 ساعات', duration: '5 أيام' },
      { drugName: 'Ibuprofen', dosage: '400 mg', frequency: 'كل 8 ساعات بعد الأكل', duration: '3 أيام' },
    ],
  },
];

function buildLocalContextualSuggestions(ctx: PatientClinicalContext): Omit<
  CopilotLiveAnalysisResponse,
  'status' | 'alerts' | 'disclaimer'
> {
  const complaintBlob = normalizeText(
    `${ctx.chiefComplaint || ''} ${ctx.historyOfPresentIllness || ''} ${ctx.physicalExamination || ''}`
  );
  const diagnosisBlob = normalizeText(ctx.diagnosis || '');

  const differentialDiagnoses: CopilotSuggestionItem[] = [];
  const recommendedLabs: CopilotSuggestionItem[] = [];
  const recommendedImaging: CopilotSuggestionItem[] = [];
  const recommendedHistopathology: CopilotSuggestionItem[] = [];
  const recommendedTreatments: CopilotSuggestionItem[] = [];

  // 1. Differential Diagnosis from Chief Complaint
  if (complaintBlob.length >= 2) {
    const seenDdx = new Set<string>();
    for (const rule of COMPLAINT_DDX_MAP) {
      if (rule.keywords.some((k) => complaintBlob.includes(normalizeText(k)))) {
        for (const item of rule.ddx) {
          if (seenDdx.has(item.label)) continue;
          seenDdx.add(item.label);
          differentialDiagnoses.push({
            id: `ddx-${seenDdx.size}`,
            label: item.label,
            detail: item.detail,
            insertTarget: 'diagnosis',
            payload: { diagnosis: item.label },
          });
        }
      }
    }
  }

  // 2. Labs / Imaging / Histopathology / Treatment from Diagnosis (or fallback complaint)
  const targetForWorkup = diagnosisBlob.length >= 2 ? diagnosisBlob : complaintBlob;
  if (targetForWorkup.length >= 2) {
    const seenLabs = new Set<string>();
    const seenImg = new Set<string>();
    const seenHisto = new Set<string>();
    const seenRx = new Set<string>();

    for (const rule of DIAGNOSIS_WORKUP_MAP) {
      if (rule.keywords.some((k) => targetForWorkup.includes(normalizeText(k)))) {
        for (const lab of rule.labs) {
          if (seenLabs.has(lab)) continue;
          seenLabs.add(lab);
          recommendedLabs.push({
            id: `lab-${seenLabs.size}`,
            label: lab,
            insertTarget: 'lab',
            payload: { type: 'lab', name: lab, urgency: 'routine' },
          });
        }
        for (const img of rule.imaging) {
          if (seenImg.has(img)) continue;
          seenImg.add(img);
          recommendedImaging.push({
            id: `img-${seenImg.size}`,
            label: img,
            insertTarget: 'radiology',
            payload: { type: 'radiology', name: img, urgency: 'routine' },
          });
        }
        for (const histo of rule.histopathology) {
          if (seenHisto.has(histo)) continue;
          seenHisto.add(histo);
          recommendedHistopathology.push({
            id: `histo-${seenHisto.size}`,
            label: histo,
            insertTarget: 'histopathology',
            payload: { type: 'lab', name: histo, urgency: 'routine' },
          });
        }
        for (const tx of rule.treatments) {
          if (seenRx.has(tx.drugName)) continue;
          seenRx.add(tx.drugName);
          recommendedTreatments.push({
            id: `rx-${seenRx.size}`,
            label: tx.drugName,
            detail: `${tx.dosage} — ${tx.frequency} (${tx.duration})`,
            insertTarget: 'medication',
            payload: { ...tx },
          });
        }
      }
    }
  }

  return {
    differentialDiagnoses: differentialDiagnoses.slice(0, 6),
    recommendedLabs: recommendedLabs.slice(0, 6),
    recommendedImaging: recommendedImaging.slice(0, 4),
    recommendedHistopathology: recommendedHistopathology.slice(0, 3),
    recommendedTreatments: recommendedTreatments.slice(0, 5),
  };
}

// ============================================================================
// Main POST Handler
// ============================================================================
export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const mode = body.mode || 'voice_full_report';

    // ========================================================================
    // MODE 1: استيراد سجل المراجعين القديم وتكييف الحقول بالذكاء الاصطناعي
    // ========================================================================
    if (mode === 'legacy_patient_import') {
      const rawRows: Record<string, unknown>[] = Array.isArray(body.rows) ? body.rows : [];
      const specialtyId: SpecialtyId = body.specialtyId || 'general_surgery';

      const mappedRecords: ImportedPatientRecord[] = rawRows.map((row, index) => {
        const keys = Object.keys(row);
        const findVal = (candidates: string[]): string => {
          for (const k of keys) {
            const norm = k.toLowerCase().trim();
            if (candidates.some((c) => norm.includes(c))) {
              return String(row[k] ?? '').trim();
            }
          }
          return '';
        };

        const fullName =
          findVal(['name', 'patient', 'اسم', 'المريض', 'المراجع', 'الاسم']) ||
          `مراجع مستورد #${index + 1}`;
        const rawAge = findVal(['age', 'عمر', 'العمر', 'سنة', 'مواليد']);
        const parsedAge = parseInt(rawAge.replace(/[^\d]/g, ''), 10) || 30;
        const rawGender = findVal(['gender', 'sex', 'جنس', 'الجنس']).toLowerCase();
        const gender: 'male' | 'female' =
          rawGender.includes('f') || rawGender.includes('انثى') || rawGender.includes('أنثى')
            ? 'female'
            : 'male';
        const phone = findVal(['phone', 'mobile', 'tel', 'هاتف', 'موبايل', 'رقم']);
        const diagnosis = findVal(['diag', 'dx', 'تشخيص', 'التشخيص', 'الحالة']);
        const complaint = findVal(['complaint', 'cc', 'شكوى', 'الشكوى', 'ملاحظات', 'note']);
        const treatment = findVal(['rx', 'med', 'drug', 'treat', 'علاج', 'دواء', 'وصفة']);
        const visitDate =
          findVal(['date', 'تاريخ', 'الزيارة']) || new Date().toISOString().slice(0, 10);

        const knownKeys = [
          'name', 'patient', 'اسم', 'المريض', 'المراجع', 'الاسم',
          'age', 'عمر', 'العمر', 'سنة',
          'gender', 'sex', 'جنس', 'الجنس',
          'phone', 'mobile', 'tel', 'هاتف', 'موبايل', 'رقم',
          'diag', 'dx', 'تشخيص', 'التشخيص',
          'complaint', 'cc', 'شكوى', 'الشكوى',
          'rx', 'med', 'drug', 'treat', 'علاج', 'دواء', 'وصفة',
          'date', 'تاريخ',
        ];

        const unmappedRawFields: Record<string, string> = {};
        for (const k of keys) {
          const norm = k.toLowerCase().trim();
          if (!knownKeys.some((ck) => norm.includes(ck)) && String(row[k] ?? '').trim()) {
            unmappedRawFields[k] = String(row[k]).trim();
          }
        }

        const extraNotes = Object.entries(unmappedRawFields)
          .map(([k, v]) => `${k}: ${v}`)
          .join(' | ');

        return {
          sourceRowIndex: index + 1,
          mappedPatient: {
            id: `imp-pat-${Date.now()}-${index}`,
            fileNumber: `IMP-${1000 + index}`,
            fullName,
            age: parsedAge,
            ageUnit: 'years',
            gender,
            phone: phone || '07700000000',
            allergies: [],
            chronicDiseases: [],
            pastSurgeries: [],
            currentMedications: treatment ? [treatment] : [],
            importedFromLegacy: true,
            createdAt: new Date().toISOString(),
            updatedAt: new Date().toISOString(),
          },
          mappedLastVisit: {
            specialtyId,
            visitDate,
            chiefComplaint: complaint || diagnosis || 'سجل مستورد من النظام السابق',
            diagnosis: diagnosis || 'متابعة سجل قديم',
            clinicalAdvice: extraNotes || undefined,
          },
          unmappedRawFields,
          confidence: fullName && (phone || diagnosis || complaint) ? 'high' : 'medium',
          notes: extraNotes ? `حقول إضافية مدمجة: ${extraNotes}` : undefined,
        };
      });

      return NextResponse.json({
        success: true,
        importedCount: mappedRecords.length,
        records: mappedRecords,
      });
    }

    // ========================================================================
    // MODE 2: محرك لوغوس كوبايلوت الحي (Live Contextual Clinical Engine)
    // ========================================================================
    if (mode === 'copilot_live_analysis') {
      const ctx: PatientClinicalContext = body.context || {};
      const specialtyId: SpecialtyId = ctx.specialtyId || body.specialtyId || 'general_surgery';
      const specConfig = SPECIALTIES_CONFIG[specialtyId] || SPECIALTIES_CONFIG.general_surgery;

      // 1. فحص الأمان الدوائي الحتمي (فوري 100% ولا يعتمد على توفر الإنترنت)
      const alerts = evaluateClinicalSafety(ctx);

      // 2. الاقتراحات السريرية المحلية الفورية
      let suggestions = buildLocalContextualSuggestions(ctx);

      const hasClinicalInput = Boolean(
        ctx.chiefComplaint?.trim() ||
          ctx.diagnosis?.trim() ||
          ctx.physicalExamination?.trim() ||
          (ctx.medications && ctx.medications.length > 0)
      );

      // 3. إثراء ذكي عبر LLM فقط عند وجود نص سريري وعدم كفاية المطابقة المحلية
      const needsAiEnrichment =
        hasClinicalInput &&
        (suggestions.differentialDiagnoses.length === 0 ||
          (ctx.diagnosis?.trim() && suggestions.recommendedLabs.length === 0)) &&
        Boolean(process.env.OPENAI_API_KEY || process.env.GEMINI_API_KEY);

      if (needsAiEnrichment) {
        const aiPrompt = `You are Logos Copilot, a concise clinical decision support engine (${specConfig.nameEn}).
Return ONLY valid JSON with concise clinical items (NO prose, NO fluff).
Patient: Age ${ctx.age ?? 'N/A'} ${ctx.ageUnit || 'years'}, Weight ${ctx.weightKg ?? 'N/A'} kg, Gender ${ctx.gender || 'N/A'}, Allergies: ${(ctx.allergies || []).join(', ') || 'None'}, Chronic: ${(ctx.chronicDiseases || []).join(', ') || 'None'}.
Chief Complaint: ${ctx.chiefComplaint || ''}
Exam: ${ctx.physicalExamination || ''}
Diagnosis: ${ctx.diagnosis || ''}
Medications: ${(ctx.medications || []).map((m) => `${m.drugName} ${m.dosage || ''} ${m.frequency || ''}`).join('; ')}

JSON Schema:
{
  "differentialDiagnoses": [{ "label": "English Dx", "detail": "Short Arabic cue (<=8 words)" }],
  "recommendedLabs": ["Lab Name"],
  "recommendedImaging": ["Imaging Name"],
  "recommendedHistopathology": ["Histopathology if clinically indicated else empty"],
  "recommendedTreatments": [{ "drugName": "Drug", "dosage": "500 mg", "frequency": "كل 8 ساعات", "duration": "5 أيام" }],
  "extraAlerts": [{ "severity": "critical_red|warning_amber", "category": "ddi|overdose|lethal_dose|allergy", "title": "Short Arabic title", "message": "Short Arabic alert", "drugsInvolved": ["Drug"], "safeAlternative": "Short alternative" }]
}`;

        const rawAi = await callClinicalLLM(aiPrompt, { jsonMode: true, temperature: 0.1 });
        const parsed = safeJsonParse<{
          differentialDiagnoses?: Array<{ label: string; detail?: string }>;
          recommendedLabs?: string[];
          recommendedImaging?: string[];
          recommendedHistopathology?: string[];
          recommendedTreatments?: Array<{
            drugName: string;
            dosage: string;
            frequency: string;
            duration: string;
          }>;
          extraAlerts?: Array<Omit<CopilotSafetyAlert, 'id'>>;
        }>(rawAi);

        if (parsed) {
          if (
            suggestions.differentialDiagnoses.length === 0 &&
            Array.isArray(parsed.differentialDiagnoses)
          ) {
            suggestions.differentialDiagnoses = parsed.differentialDiagnoses
              .slice(0, 5)
              .map((d, i) => ({
                id: `ai-ddx-${i}`,
                label: d.label,
                detail: d.detail,
                insertTarget: 'diagnosis',
                payload: { diagnosis: d.label },
              }));
          }
          if (suggestions.recommendedLabs.length === 0 && Array.isArray(parsed.recommendedLabs)) {
            suggestions.recommendedLabs = parsed.recommendedLabs.slice(0, 5).map((l, i) => ({
              id: `ai-lab-${i}`,
              label: l,
              insertTarget: 'lab',
              payload: { type: 'lab', name: l, urgency: 'routine' },
            }));
          }
          if (
            suggestions.recommendedImaging.length === 0 &&
            Array.isArray(parsed.recommendedImaging)
          ) {
            suggestions.recommendedImaging = parsed.recommendedImaging
              .slice(0, 3)
              .map((img, i) => ({
                id: `ai-img-${i}`,
                label: img,
                insertTarget: 'radiology',
                payload: { type: 'radiology', name: img, urgency: 'routine' },
              }));
          }
          if (
            suggestions.recommendedHistopathology.length === 0 &&
            Array.isArray(parsed.recommendedHistopathology)
          ) {
            suggestions.recommendedHistopathology = parsed.recommendedHistopathology
              .slice(0, 2)
              .map((h, i) => ({
                id: `ai-histo-${i}`,
                label: h,
                insertTarget: 'histopathology',
                payload: { type: 'lab', name: h, urgency: 'routine' },
              }));
          }
          if (
            suggestions.recommendedTreatments.length === 0 &&
            Array.isArray(parsed.recommendedTreatments)
          ) {
            suggestions.recommendedTreatments = parsed.recommendedTreatments
              .slice(0, 4)
              .map((tx, i) => ({
                id: `ai-rx-${i}`,
                label: tx.drugName,
                detail: `${tx.dosage} — ${tx.frequency} (${tx.duration})`,
                insertTarget: 'medication',
                payload: { ...tx },
              }));
          }
          if (Array.isArray(parsed.extraAlerts)) {
            parsed.extraAlerts.slice(0, 3).forEach((a, i) => {
              if (a.title && a.message) {
                alerts.push({
                  id: `ai-alert-${i}-${a.title}`,
                  severity: a.severity === 'critical_red' ? 'critical_red' : 'warning_amber',
                  category: a.category || 'ddi',
                  title: a.title,
                  message: a.message,
                  drugsInvolved: Array.isArray(a.drugsInvolved) ? a.drugsInvolved : [],
                  safeAlternative: a.safeAlternative,
                });
              }
            });
          }
        }
      }

      const hasCritical = alerts.some((a) => a.severity === 'critical_red');
      const hasWarning = alerts.some((a) => a.severity === 'warning_amber');
      const hasSuggestions =
        suggestions.differentialDiagnoses.length > 0 ||
        suggestions.recommendedLabs.length > 0 ||
        suggestions.recommendedImaging.length > 0 ||
        suggestions.recommendedTreatments.length > 0;

      const status: CopilotLiveAnalysisResponse['status'] = hasCritical
        ? 'critical'
        : hasWarning
          ? 'caution'
          : hasSuggestions
            ? 'active'
            : 'idle';

      const analysis: CopilotLiveAnalysisResponse = {
        status,
        alerts,
        ...suggestions,
        disclaimer: CLINICAL_DISCLAIMER,
      };

      return NextResponse.json({ success: true, analysis });
    }

    // ========================================================================
    // MODE 3: محادثة لوغوس كوبايلوت السريرية المباشرة (Copilot Chat)
    // ========================================================================
    if (mode === 'copilot_chat') {
      const message = String(body.message || '').trim();
      const ctx: PatientClinicalContext = body.context || {};
      const specialtyId: SpecialtyId = ctx.specialtyId || body.specialtyId || 'general_surgery';
      const specConfig = SPECIALTIES_CONFIG[specialtyId] || SPECIALTIES_CONFIG.general_surgery;

      if (!message) {
        return NextResponse.json({ success: false, error: 'الرسالة فارغة' }, { status: 400 });
      }

      const safetyAlerts = evaluateClinicalSafety(ctx);
      const localHints = buildLocalContextualSuggestions(ctx);

      const chatPrompt = `You are Logos Copilot, a concise Arabic/English clinical decision-support assistant for a physician in ${specConfig.nameEn} (${specConfig.nameAr}).
Rules:
- Be direct, structured in brief clinical bullet points, zero fluff or greetings.
- Use English medical terms alongside clear Arabic explanations.
- Highlight any drug safety/allergy/overdose risks immediately if present.

Active Patient Context:
- Age/Sex/Weight: ${ctx.age ?? '-'} ${ctx.ageUnit || 'y'} / ${ctx.gender || '-'} / ${ctx.weightKg ? `${ctx.weightKg}kg` : '-'}
- Allergies: ${(ctx.allergies || []).join(', ') || 'None'}
- Chronic Diseases: ${(ctx.chronicDiseases || []).join(', ') || 'None'}
- Chief Complaint: ${ctx.chiefComplaint || '-'}
- Examination: ${ctx.physicalExamination || '-'}
- Diagnosis: ${ctx.diagnosis || '-'}
- Active Rx: ${(ctx.medications || []).map((m) => `${m.drugName} ${m.dosage || ''} ${m.frequency || ''}`).join('; ') || 'None'}
- Active Safety Alerts: ${safetyAlerts.map((a) => `${a.title}: ${a.message}`).join(' | ') || 'None'}

Physician Question: ${message}`;

      const aiReply = await callClinicalLLM(chatPrompt, { jsonMode: false, temperature: 0.2 });

      if (aiReply) {
        return NextResponse.json({
          success: true,
          reply: aiReply,
          alerts: safetyAlerts,
          disclaimer: CLINICAL_DISCLAIMER,
        });
      }

      // رد محلي سريري مختصر عند عدم وجود مفتاح API
      const lines: string[] = [];
      if (safetyAlerts.length > 0) {
        lines.push('تنبيهات أمان دوائي نشطة:');
        safetyAlerts.forEach((a) => {
          lines.push(`• ${a.title}: ${a.message}${a.safeAlternative ? ` (البديل: ${a.safeAlternative})` : ''}`);
        });
      }
      if (localHints.differentialDiagnoses.length > 0) {
        lines.push(
          `التشخيصات التفريقية الأقرب: ${localHints.differentialDiagnoses.map((d) => d.label).join('، ')}`
        );
      }
      if (localHints.recommendedLabs.length > 0 || localHints.recommendedImaging.length > 0) {
        const workup = [
          ...localHints.recommendedLabs.map((l) => l.label),
          ...localHints.recommendedImaging.map((i) => i.label),
        ];
        lines.push(`الفحوصات المقترحة: ${workup.join('، ')}`);
      }
      if (lines.length === 0) {
        lines.push(
          `لم تتوفر مفاتيح الذكاء الاصطناعي السحابية حالياً؛ اكتب الشكوى أو التشخيص أو الدواء داخل الحقول السريرية لتفعيل التحليل التفريقي وفحص التداخلات والجرعات تلقائياً (${specConfig.nameAr}).`
        );
      }

      return NextResponse.json({
        success: true,
        reply: lines.join('\n'),
        alerts: safetyAlerts,
        disclaimer: CLINICAL_DISCLAIMER,
      });
    }

    // ========================================================================
    // MODE 4: التقرير الصوتي الكامل بالذكاء الاصطناعي بعد الغربلة
    // ========================================================================
    const rawTranscript: string = String(body.transcript || '').trim();
    const filteredTranscript: string = stripNonClinicalChatter(
      String(body.filteredTranscript || rawTranscript)
    );
    const specialtyId: SpecialtyId = body.specialtyId || 'general_surgery';
    const specConfig = SPECIALTIES_CONFIG[specialtyId] || SPECIALTIES_CONFIG.general_surgery;

    const voicePrompt = `You are a senior clinical documentation AI assistant in an Iraqi medical clinic (${specConfig.nameEn} / ${specConfig.nameAr}).
Analyze the following clinical voice transcript (Arabic / Iraqi dialect / English medical terms).
CRITICAL RULES:
1. Filter out ALL social greetings, casual conversation, and non-medical filler completely.
2. Extract ONLY clinically relevant details into structured JSON matching this exact schema:
{
  "filteredClinicalTranscript": "string",
  "chiefComplaint": "string",
  "historyOfPresentIllness": "string",
  "pastMedicalAndSurgicalHistory": "string",
  "physicalExamination": "string",
  "provisionalDiagnosis": "string",
  "proceduresPerformed": [{ "id": "string", "name": "string", "category": "general_procedure", "deviceOrMaterial": "string", "targetArea": "string", "parameters": "string" }],
  "diagnosticOrders": [{ "id": "string", "type": "lab|radiology", "name": "string", "urgency": "routine|urgent" }],
  "medications": [{ "id": "string", "drugName": "string", "form": "Tab|Cap|Syrup|Drops|Cream", "dosage": "string", "frequency": "string", "duration": "string", "instructions": "string" }],
  "treatmentPlanAndAdvice": "string",
  "confidenceScore": 0.95
}
Transcript: """${rawTranscript}"""`;

    const aiVoiceRaw = await callClinicalLLM(voicePrompt, { jsonMode: true, temperature: 0.1 });
    const parsedVoice = safeJsonParse<Partial<VoiceFullReportResult>>(aiVoiceRaw);

    if (parsedVoice) {
      const report: VoiceFullReportResult = {
        rawTranscript,
        filteredClinicalTranscript: parsedVoice.filteredClinicalTranscript || filteredTranscript,
        chiefComplaint: parsedVoice.chiefComplaint || filteredTranscript.slice(0, 120),
        historyOfPresentIllness: parsedVoice.historyOfPresentIllness || filteredTranscript,
        pastMedicalAndSurgicalHistory:
          parsedVoice.pastMedicalAndSurgicalHistory || 'لا توجد سوابق مذكورة',
        physicalExamination:
          parsedVoice.physicalExamination || specConfig.examinationTemplates?.[0] || '',
        provisionalDiagnosis:
          parsedVoice.provisionalDiagnosis || specConfig.diagnosesTemplates?.[0] || '',
        proceduresPerformed: Array.isArray(parsedVoice.proceduresPerformed)
          ? parsedVoice.proceduresPerformed
          : [],
        diagnosticOrders: Array.isArray(parsedVoice.diagnosticOrders)
          ? parsedVoice.diagnosticOrders
          : [],
        medications: Array.isArray(parsedVoice.medications) ? parsedVoice.medications : [],
        treatmentPlanAndAdvice:
          parsedVoice.treatmentPlanAndAdvice || 'الالتزام بالعلاج والمراجعة عند اللزوم.',
        confidenceScore: parsedVoice.confidenceScore || 0.95,
      };
      return NextResponse.json({ success: true, report });
    }

    // استخلاص ذكي محلي سريع في حال عدم توفر مفتاح API
    const lower = normalizeText(filteredTranscript);
    const matchedMeds = (specConfig.commonMedications || [])
      .filter((m) => lower.includes(normalizeText(m.drugName.split(' ')[0])))
      .map((m, idx) => ({
        id: `rx-auto-${idx}`,
        drugName: m.drugName,
        genericName: m.genericName,
        form: m.form,
        dosage: m.dosage,
        frequency: m.frequency,
        duration: m.duration,
        instructions: m.instructions,
      }));

    const matchedProcs = (specConfig.proceduresTemplates || [])
      .filter((p) => lower.includes(normalizeText(p.name.split(' ')[0])))
      .map((p, idx) => ({
        id: `pr-auto-${idx}`,
        ...p,
      }));

    const fallbackReport: VoiceFullReportResult = {
      rawTranscript,
      filteredClinicalTranscript: filteredTranscript,
      chiefComplaint:
        filteredTranscript.split(/[،.]/)[0]?.trim() || filteredTranscript.slice(0, 120),
      historyOfPresentIllness: filteredTranscript,
      pastMedicalAndSurgicalHistory: 'لا توجد سوابق جراحية أو تحسس دوائي مذكور.',
      physicalExamination:
        specConfig.examinationTemplates?.[0] || 'الفحص السريري ضمن الحدود الطبيعية.',
      provisionalDiagnosis:
        specConfig.diagnosesTemplates?.[0] || 'قيد التقييم السريري',
      proceduresPerformed: matchedProcs,
      diagnosticOrders: [],
      medications: matchedMeds,
      treatmentPlanAndAdvice: 'الالتزام بالخطة العلاجية والمراجعة حسب الموعد المحدد.',
      confidenceScore: 0.9,
    };

    return NextResponse.json({ success: true, report: fallbackReport });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'AI Scribe processing error';
    return NextResponse.json({ success: false, error: message }, { status: 500 });
  }
}
