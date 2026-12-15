// src/lib/clinical-calculators.ts

export type CalculatorCategory = 'universal' | 'specialty' | 'dental';

export type ClinicalToolType =
  | 'calculator'
  | 'screening'
  | 'risk_score'
  | 'diagnostic_criteria'
  | 'dosing';

export type CalculatorSeverity = 'normal' | 'info' | 'warning' | 'danger';

export interface LocalizedText {
  ar: string;
  en: string;
}

export interface CalculatorSelectOption {
  value: string | number;
  label: LocalizedText;
}

export type PatientFieldKey =
  | 'age'
  | 'sex'
  | 'weightKg'
  | 'heightCm'
  | 'bmi'
  | 'sbp'
  | 'dbp'
  | 'hr'
  | 'creatinine'
  | 'albumin'
  | 'sodium'
  | 'chloride'
  | 'bicarbonate'
  | 'glucose'
  | 'fastingInsulin'
  | 'hba1c'
  | 'totalCholesterol'
  | 'hdl'
  | 'triglycerides'
  | 'ast'
  | 'alt'
  | 'platelets'
  | 'bilirubin'
  | 'inr'
  | 'psa'
  | 'prostateVolume'
  | 'lmpDate';

export interface CalculatorInputField {
  key: string;
  label: LocalizedText;
  type: 'number' | 'select' | 'boolean' | 'date';
  unit?: string;
  min?: number;
  max?: number;
  step?: number;
  required?: boolean;
  defaultValue?: string | number | boolean;
  options?: CalculatorSelectOption[];
  patientFieldMap?: PatientFieldKey;
}

export interface CalculatorOutput {
  valid: boolean;
  primaryValue: string | number;
  unit?: string;
  secondaryResults?: Array<{ label: LocalizedText; value: string | number; unit?: string }>;
  interpretation: LocalizedText;
  severity: CalculatorSeverity;
  warnings: LocalizedText[];
}

export interface ClinicalCalculatorDefinition {
  id: string;
  name: LocalizedText;
  category: CalculatorCategory;
  subCategory: LocalizedText;
  specialties: string[];
  toolType: ClinicalToolType;
  population: LocalizedText;
  description: LocalizedText;
  formulaVersion: LocalizedText;
  references: string[];
  clinicalSafetyNotes: LocalizedText;
  status: 'ready' | 'coming_soon';
  inputs: CalculatorInputField[];
  calculate: (inputs: Record<string, unknown>) => CalculatorOutput;
}

export interface PatientClinicalContext {
  patientId?: string;
  age?: number;
  sex?: 'male' | 'female';
  weightKg?: number;
  heightCm?: number;
  bmi?: number;
  sbp?: number;
  dbp?: number;
  hr?: number;
  creatinine?: number;
  albumin?: number;
  sodium?: number;
  chloride?: number;
  bicarbonate?: number;
  glucose?: number;
  fastingInsulin?: number;
  hba1c?: number;
  totalCholesterol?: number;
  hdl?: number;
  triglycerides?: number;
  ast?: number;
  alt?: number;
  platelets?: number;
  bilirubin?: number;
  inr?: number;
  psa?: number;
  prostateVolume?: number;
  lmpDate?: string;
  isPregnant?: boolean;
  medications?: string[];
  medicalHistory?: string[];
}

export interface CalculationAuditRecord {
  id: string;
  patientId: string;
  physicianId: string;
  calculatorId: string;
  calculatorName: LocalizedText;
  formulaVersion: LocalizedText;
  inputs: Record<string, unknown>;
  output: CalculatorOutput;
  calculatedAt: string;
}

function safeNum(val: unknown, fallback = 0): number {
  if (typeof val === 'number') return Number.isFinite(val) ? val : fallback;
  if (typeof val === 'string' && val.trim() !== '') {
    const parsed = Number(val);
    return Number.isFinite(parsed) ? parsed : fallback;
  }
  if (typeof val === 'boolean') return val ? 1 : 0;
  return fallback;
}

function safeBool(val: unknown, fallback = false): boolean {
  if (typeof val === 'boolean') return val;
  if (val === 'true' || val === '1' || val === 1) return true;
  if (val === 'false' || val === '0' || val === 0) return false;
  return fallback;
}

function safeRound(val: number, decimals = 1): number {
  if (!Number.isFinite(val)) return 0;
  const factor = Math.pow(10, decimals);
  const rounded = Math.round(val * factor) / factor;
  return Object.is(rounded, -0) ? 0 : rounded;
}

function invalidResult(arMsg: string, enMsg: string): CalculatorOutput {
  return {
    valid: false,
    primaryValue: '—',
    interpretation: { ar: arMsg, en: enMsg },
    severity: 'warning',
    warnings: [{ ar: arMsg, en: enMsg }],
  };
}

function validateRanges(
  fields: CalculatorInputField[],
  rawInputs: Record<string, unknown>
): { ok: boolean; warnings: LocalizedText[] } {
  const warnings: LocalizedText[] = [];
  for (const field of fields) {
    const raw = rawInputs[field.key] ?? field.defaultValue;
    if (field.required && (raw === undefined || raw === null || raw === '')) {
      return {
        ok: false,
        warnings: [
          {
            ar: `يرجى إدخال قيمة صحيحة لحقل: ${field.label.ar}`,
            en: `Please enter a valid value for: ${field.label.en}`,
          },
        ],
      };
    }
    if (field.type === 'number' && raw !== undefined && raw !== null && raw !== '') {
      const n = Number(raw);
      if (!Number.isFinite(n)) {
        return {
          ok: false,
          warnings: [
            {
              ar: `قيمة غير رقمية في حقل: ${field.label.ar}`,
              en: `Non-numeric value in field: ${field.label.en}`,
            },
          ],
        };
      }
      if (field.min !== undefined && n < field.min) {
        return {
          ok: false,
          warnings: [
            {
              ar: `${field.label.ar} يجب ألا يقل عن ${field.min}`,
              en: `${field.label.en} must be at least ${field.min}`,
            },
          ],
        };
      }
      if (field.max !== undefined && n > field.max) {
        return {
          ok: false,
          warnings: [
            {
              ar: `${field.label.ar} يجب ألا يتجاوز ${field.max}`,
              en: `${field.label.en} must not exceed ${field.max}`,
            },
          ],
        };
      }
    }
  }
  return { ok: true, warnings };
}

export function calculatePediatricDose(params: {
  weightKg: number;
  doseMgPerKgPerDay: number;
  concentrationMgPer5Ml: number;
  dosesPerDay: number;
}) {
  const weightKg = safeNum(params?.weightKg);
  const doseMgPerKgPerDay = safeNum(params?.doseMgPerKgPerDay);
  const concentrationMgPer5Ml = safeNum(params?.concentrationMgPer5Ml);
  const dosesPerDay = safeNum(params?.dosesPerDay);

  if (weightKg <= 0 || concentrationMgPer5Ml <= 0 || dosesPerDay <= 0 || doseMgPerKgPerDay < 0) {
    return { singleDoseMl: 0, dailyTotalMg: 0 };
  }
  const dailyTotalMg = weightKg * doseMgPerKgPerDay;
  const singleDoseMg = dailyTotalMg / dosesPerDay;
  const singleDoseMl = (singleDoseMg * 5) / concentrationMgPer5Ml;

  return {
    dailyTotalMg: Math.round(dailyTotalMg),
    singleDoseMl: safeRound(singleDoseMl, 1),
  };
}

export function calculatePregnancyDates(lmpDateStr: string) {
  if (!lmpDateStr || typeof lmpDateStr !== 'string') return null;
  const lmp = new Date(lmpDateStr);
  if (Number.isNaN(lmp.getTime())) return null;

  const today = new Date();
  const diffMs = today.getTime() - lmp.getTime();
  const totalDays = Math.max(0, Math.floor(diffMs / (1000 * 60 * 60 * 24)));
  const weeks = Math.floor(totalDays / 7);
  const days = totalDays % 7;

  const edd = new Date(lmp);
  edd.setDate(edd.getDate() + 280);

  const trimester =
    weeks < 13 ? 'الثلث الأول' : weeks < 27 ? 'الثلث الثاني' : 'الثلث الثالث';

  return {
    weeks,
    days,
    trimester,
    eddFormatted: Number.isNaN(edd.getTime()) ? '' : edd.toISOString().split('T')[0],
  };
}

export function calculateEGFR(params: {
  creatinineMgDl: number;
  age: number;
  isFemale: boolean;
}) {
  const creatinineMgDl = safeNum(params?.creatinineMgDl);
  const age = safeNum(params?.age);
  const isFemale = safeBool(params?.isFemale);

  if (creatinineMgDl <= 0 || age <= 0) return 0;

  const kappa = isFemale ? 0.7 : 0.9;
  const alpha = isFemale ? -0.241 : -0.302;
  const ratio = creatinineMgDl / kappa;

  let egfr =
    142 *
    Math.pow(Math.min(ratio, 1), alpha) *
    Math.pow(Math.max(ratio, 1), -1.2) *
    Math.pow(0.9938, age);

  if (isFemale) egfr *= 1.012;

  return Math.round(egfr);
}

export type DentalAnestheticType =
  | 'lidocaine_2'
  | 'articaine_4'
  | 'mepivacaine_3'
  | 'bupivacaine_0_5'
  | 'prilocaine_4';

export function calculateDentalAnesthesia(params: {
  weightKg: number;
  anesthetic: DentalAnestheticType;
}) {
  const weightKg = safeNum(params?.weightKg);
  const anesthetic = params?.anesthetic || 'lidocaine_2';
  if (weightKg <= 0) return { maxMg: 0, maxCartridges: 0 };

  const specs: Record<
    DentalAnestheticType,
    { maxMgPerKg: number; absoluteMaxMg: number; mgPerCartridge: number }
  > = {
    lidocaine_2: { maxMgPerKg: 7.0, absoluteMaxMg: 500, mgPerCartridge: 36 },
    articaine_4: { maxMgPerKg: 7.0, absoluteMaxMg: 500, mgPerCartridge: 72 },
    mepivacaine_3: { maxMgPerKg: 6.6, absoluteMaxMg: 400, mgPerCartridge: 54 },
    bupivacaine_0_5: { maxMgPerKg: 2.0, absoluteMaxMg: 90, mgPerCartridge: 9 },
    prilocaine_4: { maxMgPerKg: 8.0, absoluteMaxMg: 600, mgPerCartridge: 72 },
  };

  const selected = specs[anesthetic] ?? specs.lidocaine_2;
  const calculatedMaxMg = Math.min(weightKg * selected.maxMgPerKg, selected.absoluteMaxMg);
  const maxCartridges = calculatedMaxMg / selected.mgPerCartridge;

  return {
    maxMg: Math.round(calculatedMaxMg),
    maxCartridges: safeRound(maxCartridges, 1),
  };
}

export const MEDICAL_CALCULATORS_REGISTRY: ClinicalCalculatorDefinition[] = [
  {
    id: 'bmi',
    name: { ar: 'حاسبة مؤشر كتلة الجسم (BMI)', en: 'Body Mass Index (BMI)' },
    category: 'universal',
    subCategory: { ar: 'القياسات الجسمية', en: 'Anthropometrics' },
    specialties: ['all'],
    toolType: 'calculator',
    population: { ar: 'البالغون (≥ 18 سنة)', en: 'Adults (≥ 18 years)' },
    description: {
      ar: 'تقييم الوزن بالنسبة للطول وتصنيف السمنة وفق معايير منظمة الصحة العالمية.',
      en: 'Evaluates weight relative to height using WHO adult BMI categories.',
    },
    formulaVersion: { ar: 'معادلة Quetelet — WHO 2000', en: 'Quetelet Formula — WHO 2000' },
    references: ['World Health Organization (WHO) Consultation on Obesity, 2000'],
    clinicalSafetyNotes: {
      ar: 'للأطفال والمراهقين (2-18 سنة) يجب استخدام مخططات النمو العمرية بدلاً من حدود البالغين.',
      en: 'For ages 2–18 years, use age- and sex-specific growth percentiles rather than adult cutoffs.',
    },
    status: 'ready',
    inputs: [
      { key: 'weightKg', label: { ar: 'الوزن', en: 'Weight' }, type: 'number', unit: 'kg', min: 10, max: 400, step: 0.1, required: true, patientFieldMap: 'weightKg' },
      { key: 'heightCm', label: { ar: 'الطول', en: 'Height' }, type: 'number', unit: 'cm', min: 80, max: 250, step: 0.5, required: true, patientFieldMap: 'heightCm' },
    ],
    calculate(raw) {
      const check = validateRanges(this.inputs, raw);
      if (!check.ok) return invalidResult(check.warnings[0].ar, check.warnings[0].en);
      const w = safeNum(raw.weightKg);
      const hM = safeNum(raw.heightCm) / 100;
      if (w <= 0 || hM <= 0) return invalidResult('بيانات غير صالحة', 'Invalid inputs');

      const bmi = safeRound(w / (hM * hM), 1);
      let interp: LocalizedText = { ar: 'وزن طبيعي (18.5 - 24.9)', en: 'Normal weight (18.5–24.9)' };
      let severity: CalculatorSeverity = 'normal';

      if (bmi < 18.5) {
        interp = { ar: 'نقص في الوزن (< 18.5)', en: 'Underweight (< 18.5)' };
        severity = 'warning';
      } else if (bmi < 25) {
        interp = { ar: 'وزن طبيعي (18.5 - 24.9)', en: 'Normal weight (18.5–24.9)' };
        severity = 'normal';
      } else if (bmi < 30) {
        interp = { ar: 'زيادة في الوزن (25.0 - 29.9)', en: 'Overweight (25.0–29.9)' };
        severity = 'warning';
      } else if (bmi < 35) {
        interp = { ar: 'سمنة درجة أولى (30.0 - 34.9)', en: 'Obesity Class I (30.0–34.9)' };
        severity = 'danger';
      } else if (bmi < 40) {
        interp = { ar: 'سمنة درجة ثانية (35.0 - 39.9)', en: 'Obesity Class II (35.0–39.9)' };
        severity = 'danger';
      } else {
        interp = { ar: 'سمنة مفرطة درجة ثالثة (≥ 40)', en: 'Obesity Class III (≥ 40)' };
        severity = 'danger';
      }

      const idealMin = safeRound(18.5 * hM * hM, 1);
      const idealMax = safeRound(24.9 * hM * hM, 1);

      return {
        valid: true,
        primaryValue: bmi,
        unit: 'kg/m²',
        secondaryResults: [
          {
            label: { ar: 'نطاق الوزن الصحي المقترح', en: 'Healthy Weight Range' },
            value: `${idealMin} – ${idealMax}`,
            unit: 'kg',
          },
        ],
        interpretation: interp,
        severity,
        warnings: [],
      };
    },
  },

  {
    id: 'bsa',
    name: { ar: 'حاسبة مساحة سطح الجسم (BSA)', en: 'Body Surface Area (BSA)' },
    category: 'universal',
    subCategory: { ar: 'القياسات الجسمية', en: 'Anthropometrics' },
    specialties: ['all'],
    toolType: 'calculator',
    population: { ar: 'جميع الأعمار', en: 'All ages' },
    description: {
      ar: 'حساب مساحة سطح الجسم بالمتر المربع لمعايرة الجرعات الدوائية والوظائف الحيوية.',
      en: 'Calculates body surface area in m² for medication dosing and physiological indexing.',
    },
    formulaVersion: { ar: 'معادلة Mosteller (1987)', en: 'Mosteller Formula (1987)' },
    references: ['Mosteller RD. N Engl J Med. 1987;317(17):1098.'],
    clinicalSafetyNotes: {
      ar: 'تُستخدم للتحقق من الجرعات المعتمدة على المساحة السطحية مع مراعاة وظائف الكلى والكبد.',
      en: 'Used for BSA-indexed dosing; verify renal and hepatic adjustments independently.',
    },
    status: 'ready',
    inputs: [
      { key: 'weightKg', label: { ar: 'الوزن', en: 'Weight' }, type: 'number', unit: 'kg', min: 1, max: 400, step: 0.1, required: true, patientFieldMap: 'weightKg' },
      { key: 'heightCm', label: { ar: 'الطول', en: 'Height' }, type: 'number', unit: 'cm', min: 30, max: 250, step: 0.5, required: true, patientFieldMap: 'heightCm' },
    ],
    calculate(raw) {
      const check = validateRanges(this.inputs, raw);
      if (!check.ok) return invalidResult(check.warnings[0].ar, check.warnings[0].en);
      const w = safeNum(raw.weightKg);
      const h = safeNum(raw.heightCm);
      const bsa = safeRound(Math.sqrt((h * w) / 3600), 2);
      return {
        valid: true,
        primaryValue: bsa,
        unit: 'm²',
        interpretation: {
          ar: `مساحة سطح الجسم المحسوبة تساوي ${bsa} م²`,
          en: `Calculated Body Surface Area is ${bsa} m²`,
        },
        severity: 'info',
        warnings: [],
      };
    },
  },

  {
    id: 'egfr_ckd_epi',
    name: { ar: 'حاسبة كفاءة ترشيح الكلى (eGFR — CKD-EPI 2021)', en: 'eGFR (CKD-EPI 2021 Race-Free)' },
    category: 'universal',
    subCategory: { ar: 'وظائف الكلى', en: 'Renal Function' },
    specialties: ['all', 'nephrology', 'internal_medicine', 'internal_general', 'cardiology', 'endocrinology'],
    toolType: 'calculator',
    population: { ar: 'البالغون (≥ 18 سنة)', en: 'Adults (≥ 18 years)' },
    description: {
      ar: 'تقدير معدل الترشيح الكبيبي وفق معادلة CKD-EPI 2021 المعتمدة من NKF/ASN وتصنيف مراحل الكلى.',
      en: 'Estimates GFR using the 2021 CKD-EPI race-free creatinine equation with KDIGO staging.',
    },
    formulaVersion: { ar: 'CKD-EPI Creatinine (2021)', en: 'CKD-EPI Creatinine (2021)' },
    references: ['Inker LA et al. N Engl J Med. 2021;385(19):1737-1749.', 'KDIGO 2024 CKD Guideline.'],
    clinicalSafetyNotes: {
      ar: 'غير صالحة في حالات القصور الكلوي الحاد غير المستقر أو الحمل أو الكتلة العضلية غير الاعتيادية.',
      en: 'Not valid in unstable acute kidney injury (AKI), pregnancy, or extremes of muscle mass.',
    },
    status: 'ready',
    inputs: [
      { key: 'creatinine', label: { ar: 'كرياتينين المصل', en: 'Serum Creatinine' }, type: 'number', unit: 'mg/dL', min: 0.1, max: 30, step: 0.01, required: true, patientFieldMap: 'creatinine' },
      { key: 'age', label: { ar: 'العمر', en: 'Age' }, type: 'number', unit: 'yr', min: 18, max: 120, required: true, patientFieldMap: 'age' },
      {
        key: 'sex',
        label: { ar: 'الجنس', en: 'Sex' },
        type: 'select',
        required: true,
        defaultValue: 'male',
        patientFieldMap: 'sex',
        options: [
          { value: 'male', label: { ar: 'ذكر', en: 'Male' } },
          { value: 'female', label: { ar: 'أنثى', en: 'Female' } },
        ],
      },
    ],
    calculate(raw) {
      const check = validateRanges(this.inputs, raw);
      if (!check.ok) return invalidResult(check.warnings[0].ar, check.warnings[0].en);
      const egfr = calculateEGFR({
        creatinineMgDl: safeNum(raw.creatinine),
        age: safeNum(raw.age),
        isFemale: raw.sex === 'female',
      });

      let stage = 'G1 (≥90 — طبيعي)';
      let stageEn = 'G1 (≥90 — Normal/High)';
      let severity: CalculatorSeverity = 'normal';

      if (egfr < 15) {
        stage = 'G5 (<15 — فشل كلوي متقدم)';
        stageEn = 'G5 (<15 — Kidney Failure)';
        severity = 'danger';
      } else if (egfr < 30) {
        stage = 'G4 (15–29 — انخفاض شديد)';
        stageEn = 'G4 (15–29 — Severely Decreased)';
        severity = 'danger';
      } else if (egfr < 45) {
        stage = 'G3b (30–44 — انخفاض متوسط إلى شديد)';
        stageEn = 'G3b (30–44 — Moderately to Severely Decreased)';
        severity = 'warning';
      } else if (egfr < 60) {
        stage = 'G3a (45–59 — انخفاض خفيف إلى متوسط)';
        stageEn = 'G3a (45–59 — Mildly to Moderately Decreased)';
        severity = 'warning';
      } else if (egfr < 90) {
        stage = 'G2 (60–89 — انخفاض طفيف)';
        stageEn = 'G2 (60–89 — Mildly Decreased)';
        severity = 'info';
      }

      return {
        valid: true,
        primaryValue: egfr,
        unit: 'mL/min/1.73m²',
        interpretation: { ar: `التصنيف الكلوي (KDIGO): ${stage}`, en: `KDIGO Stage: ${stageEn}` },
        severity,
        warnings:
          egfr < 60
            ? [
                {
                  ar: 'يرجى مراجعة الجرعات الدوائية التي تُطرح عبر الكلى (مثل الميتفورمين والمضادات الحيوية).',
                  en: 'Review renally cleared medications (e.g., metformin, renally dosed antibiotics).',
                },
              ]
            : [],
      };
    },
  },

  {
    id: 'hba1c_to_eag',
    name: { ar: 'تحويل السكر التراكمي إلى معدل السكر (HbA1c → eAG)', en: 'HbA1c to Estimated Average Glucose' },
    category: 'universal',
    subCategory: { ar: 'السكري والغدد', en: 'Diabetes & Endocrinology' },
    specialties: ['all', 'endocrinology', 'family_medicine', 'internal_medicine', 'internal_general'],
    toolType: 'calculator',
    population: { ar: 'مرضى السكري والبالغون', en: 'Patients with Diabetes & Adults' },
    description: {
      ar: 'ترجمة نسبة HbA1c إلى متوسط جلوكوز الدم اليومي بالوحدات التقليدية (mg/dL) والدولية (mmol/L).',
      en: 'Converts HbA1c percentage into estimated average glucose (eAG) via the ADAG formula.',
    },
    formulaVersion: { ar: 'معادلة ADAG — Nathan et al. (2008)', en: 'ADAG Equation (2008)' },
    references: ['Nathan DM et al. Diabetes Care. 2008;31(8):1473-1478.'],
    clinicalSafetyNotes: {
      ar: 'تتأثر دقة HbA1c باعتلالات الهيموغلوبين أو فقر الدم الانحلالي أو النقل الدموي الحديث.',
      en: 'HbA1c accuracy may be affected by hemoglobinopathies, hemolysis, or recent transfusion.',
    },
    status: 'ready',
    inputs: [
      { key: 'hba1c', label: { ar: 'السكر التراكمي (HbA1c)', en: 'HbA1c' }, type: 'number', unit: '%', min: 3.5, max: 20, step: 0.1, required: true, patientFieldMap: 'hba1c' },
    ],
    calculate(raw) {
      const check = validateRanges(this.inputs, raw);
      if (!check.ok) return invalidResult(check.warnings[0].ar, check.warnings[0].en);
      const a1c = safeNum(raw.hba1c);
      const eagMgDl = Math.round(28.7 * a1c - 46.7);
      const eagMmol = safeRound(eagMgDl / 18.018, 1);
      return {
        valid: true,
        primaryValue: eagMgDl,
        unit: 'mg/dL',
        secondaryResults: [
          { label: { ar: 'بالوحدة الدولية', en: 'SI Units' }, value: eagMmol, unit: 'mmol/L' },
        ],
        interpretation: {
          ar: a1c < 5.7 ? 'طبيعي (< 5.7%)' : a1c < 6.5 ? 'مرحلة ما قبل السكري (5.7–6.4%)' : a1c <= 7.0 ? 'سكري مسيطر عليه جيداً (≤ 7.0%)' : 'سكري يحتاج مراجعة الخطة العلاجية (> 7.0%)',
          en: a1c < 5.7 ? 'Normal (< 5.7%)' : a1c < 6.5 ? 'Prediabetes (5.7–6.4%)' : a1c <= 7.0 ? 'Well-controlled Diabetes (≤ 7.0%)' : 'Suboptimal Glycemic Control (> 7.0%)',
        },
        severity: a1c >= 6.5 ? (a1c > 8 ? 'danger' : 'warning') : 'normal',
        warnings: [],
      };
    },
  },

  {
    id: 'pediatric_drug_dose',
    name: { ar: 'حاسبة جرعات الأدوية للأطفال (الشراب والمعلق)', en: 'Pediatric Weight-Based Drug Dosing' },
    category: 'universal',
    subCategory: { ar: 'معايرة الجرعات', en: 'Medication Dosing' },
    specialties: ['all', 'pediatrics', 'pediatrics_general', 'neonatology', 'ent', 'pediatric_dentistry'],
    toolType: 'dosing',
    population: { ar: 'الأطفال والرضع', en: 'Infants & Children' },
    description: {
      ar: 'تحويل الجرعة اليومية المعتمدة على الوزن (mg/kg/day) إلى جرعة مفردة بالمليلتر (mL) مع سقف أمان البالغين.',
      en: 'Converts weight-based mg/kg/day dosing into single liquid dose (mL) with adult max-dose capping.',
    },
    formulaVersion: { ar: 'Weight-Based Pediatric Suspension Dosing', en: 'Standard Pediatric mg/kg Dosing' },
    references: ['BNF for Children (BNFC)', 'Lexicomp Pediatric & Neonatal Dosage Handbook'],
    clinicalSafetyNotes: {
      ar: 'تحقق دائماً من الحد الأقصى اليومي للبالغين، ووظائف الكلى، وتاريخ التحسس الدوائي قبل وصف الدواء.',
      en: 'Always verify adult maximum daily dose ceiling, renal function, and drug allergies prior to prescribing.',
    },
    status: 'ready',
    inputs: [
      { key: 'weightKg', label: { ar: 'وزن الطفل', en: 'Child Weight' }, type: 'number', unit: 'kg', min: 1, max: 120, step: 0.1, required: true, patientFieldMap: 'weightKg' },
      { key: 'doseMgPerKgPerDay', label: { ar: 'الجرعة اليومية', en: 'Daily Dose' }, type: 'number', unit: 'mg/kg/day', min: 0.1, max: 300, step: 0.5, required: true },
      { key: 'concentrationMgPer5Ml', label: { ar: 'تركيز الشراب (ملغم لكل 5 مل)', en: 'Concentration (mg per 5 mL)' }, type: 'number', unit: 'mg/5mL', min: 1, max: 2000, required: true, defaultValue: 250 },
      {
        key: 'dosesPerDay',
        label: { ar: 'عدد الجرعات باليوم', en: 'Doses per Day' },
        type: 'select',
        required: true,
        defaultValue: '3',
        options: [
          { value: '1', label: { ar: 'مرة واحدة يومياً (OD)', en: 'Once daily (1x)' } },
          { value: '2', label: { ar: 'مرتان يومياً (BID)', en: 'Twice daily (2x)' } },
          { value: '3', label: { ar: '3 مرات يومياً (TID)', en: 'Three times daily (3x)' } },
          { value: '4', label: { ar: '4 مرات يومياً (QID)', en: 'Four times daily (4x)' } },
        ],
      },
      { key: 'maxDailyAdultMg', label: { ar: 'الحد الأقصى اليومي (اختياري)', en: 'Max Daily Cap (Optional)' }, type: 'number', unit: 'mg/day', min: 1, max: 10000 },
    ],
    calculate(raw) {
      const check = validateRanges(this.inputs, raw);
      if (!check.ok) return invalidResult(check.warnings[0].ar, check.warnings[0].en);
      const res = calculatePediatricDose({
        weightKg: safeNum(raw.weightKg),
        doseMgPerKgPerDay: safeNum(raw.doseMgPerKgPerDay),
        concentrationMgPer5Ml: safeNum(raw.concentrationMgPer5Ml),
        dosesPerDay: safeNum(raw.dosesPerDay, 3),
      });
      const maxCap = safeNum(raw.maxDailyAdultMg, 0);
      const warnings: LocalizedText[] = [];
      if (maxCap > 0 && res.dailyTotalMg > maxCap) {
        warnings.push({
          ar: `تنبيه: الجرعة اليومية المحسوبة (${res.dailyTotalMg} mg) تتجاوز الحد الأقصى المحدد (${maxCap} mg)!`,
          en: `Warning: Calculated daily dose (${res.dailyTotalMg} mg) exceeds max cap (${maxCap} mg)!`,
        });
      }
      return {
        valid: true,
        primaryValue: res.singleDoseMl,
        unit: 'mL / جرعة',
        secondaryResults: [
          { label: { ar: 'إجمالي الجرعة اليومية', en: 'Total Daily Dose' }, value: res.dailyTotalMg, unit: 'mg/day' },
        ],
        interpretation: {
          ar: `يُعطى ${res.singleDoseMl} مل لكل جرعة (${safeNum(raw.dosesPerDay, 3)} مرات يومياً).`,
          en: `Administer ${res.singleDoseMl} mL per dose (${safeNum(raw.dosesPerDay, 3)}x daily).`,
        },
        severity: warnings.length > 0 ? 'danger' : 'normal',
        warnings,
      };
    },
  },

  {
    id: 'pregnancy_edd_ga',
    name: { ar: 'حاسبة العمر الحملي وموعد الولادة (EDD & GA)', en: 'Pregnancy Due Date & Gestational Age' },
    category: 'universal',
    subCategory: { ar: 'النسائية والتوليد', en: 'Obstetrics' },
    specialties: ['all', 'obgyn', 'obgyn_general', 'maternal_fetal', 'family_medicine'],
    toolType: 'calculator',
    population: { ar: 'الحوامل', en: 'Pregnant Patients' },
    description: {
      ar: 'حساب عمر الحمل الحالي بالأسابيع والأيام والثلث الحملي وموعد الولادة المتوقع (قاعدة Naegele).',
      en: "Calculates current gestational age, trimester, and Estimated Due Date via Naegele's Rule.",
    },
    formulaVersion: { ar: 'قاعدة Naegele (LMP + 280 يوماً)', en: "Naegele's Rule (ACOG)" },
    references: ['ACOG Committee Opinion No. 700: Methods for Estimating the Due Date.'],
    clinicalSafetyNotes: {
      ar: 'يُعتمد سونار الثلث الأول (CRL) لتعديل الموعد إذا تجاوز الفرق 5–7 أيام.',
      en: 'First-trimester ultrasound (CRL) supersedes LMP dating if discrepancy exceeds 5–7 days.',
    },
    status: 'ready',
    inputs: [
      { key: 'lmpDate', label: { ar: 'تاريخ أول يوم في آخر دورة (LMP)', en: 'Last Menstrual Period (LMP)' }, type: 'date', required: true, patientFieldMap: 'lmpDate' },
      { key: 'cycleDays', label: { ar: 'طول الدورة الشهرية (أيام)', en: 'Cycle Length (days)' }, type: 'number', unit: 'days', min: 21, max: 45, defaultValue: 28 },
    ],
    calculate(raw) {
      const lmpStr = String(raw.lmpDate || '');
      const base = calculatePregnancyDates(lmpStr);
      if (!base) {
        return invalidResult('يرجى إدخال تاريخ صحيح لآخر دورة شهرية.', 'Please enter a valid LMP date.');
      }
      const cycleAdjust = safeNum(raw.cycleDays, 28) - 28;
      const adjustedLmp = new Date(lmpStr);
      adjustedLmp.setDate(adjustedLmp.getDate() + cycleAdjust);
      const adjusted = calculatePregnancyDates(adjustedLmp.toISOString().split('T')[0]) ?? base;

      return {
        valid: true,
        primaryValue: `${adjusted.weeks}w + ${adjusted.days}d`,
        unit: adjusted.trimester,
        secondaryResults: [
          { label: { ar: 'موعد الولادة المتوقع (EDD)', en: 'Estimated Due Date' }, value: adjusted.eddFormatted },
        ],
        interpretation: {
          ar: `العمر الحملي: ${adjusted.weeks} أسبوع و ${adjusted.days} يوم (${adjusted.trimester}) — الولادة المتوقعة: ${adjusted.eddFormatted}`,
          en: `Gestational Age: ${adjusted.weeks}w ${adjusted.days}d — EDD: ${adjusted.eddFormatted}`,
        },
        severity: adjusted.weeks >= 41 ? 'warning' : 'normal',
        warnings: [],
      };
    },
  },

  {
    id: 'cha2ds2_vasc',
    name: { ar: 'مقياس خطورة الجلطة للرجفان الأذيني (CHA₂DS₂-VASc)', en: 'CHA₂DS₂-VASc Stroke Risk Score' },
    category: 'specialty',
    subCategory: { ar: 'أمراض القلب والشرايين', en: 'Cardiology' },
    specialties: ['cardiology', 'internal_medicine', 'internal_general', 'neurology'],
    toolType: 'risk_score',
    population: { ar: 'مرضى الرجفان الأذيني غير الصمامي', en: 'Non-valvular Atrial Fibrillation' },
    description: {
      ar: 'تقدير الخطورة السنوية للسكتة الدماغية وتحديد الحاجة لمضادات التخثر الفموية (ESC/AHA).',
      en: 'Estimates annual thromboembolic stroke risk in AF to guide oral anticoagulation.',
    },
    formulaVersion: { ar: 'Lip et al. (2010) / ESC AF Guidelines', en: 'Lip et al. (2010) / ESC Guidelines' },
    references: ['Lip GY et al. Chest. 2010;137(2):263-272.'],
    clinicalSafetyNotes: {
      ar: 'مؤشر تقييم خطورة وليس تشخيصاً؛ يوازن مع مقياس النزف HAS-BLED.',
      en: 'Risk stratification score; balance anticoagulation benefit against HAS-BLED bleeding risk.',
    },
    status: 'ready',
    inputs: [
      { key: 'chf', label: { ar: 'قصور القلب الاحتقاني (CHF)', en: 'Congestive Heart Failure' }, type: 'boolean', defaultValue: false },
      { key: 'htn', label: { ar: 'ارتفاع ضغط الدم', en: 'Hypertension' }, type: 'boolean', defaultValue: false },
      { key: 'age', label: { ar: 'العمر', en: 'Age' }, type: 'number', unit: 'yr', min: 18, max: 120, required: true, patientFieldMap: 'age' },
      { key: 'diabetes', label: { ar: 'داء السكري', en: 'Diabetes Mellitus' }, type: 'boolean', defaultValue: false },
      { key: 'strokeTia', label: { ar: 'سكتة دماغية أو TIA سابقة (+2)', en: 'Prior Stroke / TIA (+2)' }, type: 'boolean', defaultValue: false },
      { key: 'vascular', label: { ar: 'مرض وعائي / احتشاء سابق', en: 'Vascular Disease (MI/PAD)' }, type: 'boolean', defaultValue: false },
      {
        key: 'sex',
        label: { ar: 'الجنس', en: 'Sex' },
        type: 'select',
        defaultValue: 'male',
        patientFieldMap: 'sex',
        options: [
          { value: 'male', label: { ar: 'ذكر (0)', en: 'Male (0)' } },
          { value: 'female', label: { ar: 'أنثى (+1)', en: 'Female (+1)' } },
        ],
      },
    ],
    calculate(raw) {
      const age = safeNum(raw.age, 50);
      let score = 0;
      if (safeBool(raw.chf)) score += 1;
      if (safeBool(raw.htn)) score += 1;
      if (age >= 75) score += 2;
      else if (age >= 65) score += 1;
      if (safeBool(raw.diabetes)) score += 1;
      if (safeBool(raw.strokeTia)) score += 2;
      if (safeBool(raw.vascular)) score += 1;
      if (raw.sex === 'female') score += 1;

      const isFemale = raw.sex === 'female';
      const anticoagIndicated = (!isFemale && score >= 2) || (isFemale && score >= 3);
      return {
        valid: true,
        primaryValue: score,
        unit: '/ 9 نقاط',
        interpretation: {
          ar: anticoagIndicated ? 'خطورة مرتفعة — يُوصى بمضاد تخثر فموي (OAC)' : 'خطورة منخفضة / حدّية — يُقيّم سريرياً',
          en: anticoagIndicated ? 'High Stroke Risk — Oral Anticoagulation Recommended' : 'Low/Borderline Risk — Individualize',
        },
        severity: anticoagIndicated ? 'danger' : 'normal',
        warnings: [],
      };
    },
  },

  {
    id: 'dental_local_anesthetic',
    name: { ar: 'حاسبة البنج الموضعي والأدرينالين لطب الأسنان', en: 'Dental Local Anesthetic & Epinephrine Max Dose' },
    category: 'dental',
    subCategory: { ar: 'جراحة الفم وطب الأسنان العام', en: 'Oral Surgery & General Dentistry' },
    specialties: [
      'dentistry',
      'dental_general',
      'oral_maxillofacial',
      'endodontics',
      'periodontics',
      'pediatric_dentistry',
      'prosthodontics',
      'cosmetic_dentistry',
    ],
    toolType: 'dosing',
    population: { ar: 'البالغون والأطفال في عيادة الأسنان', en: 'Adult & Pediatric Dental Patients' },
    description: {
      ar: 'حساب الحد الأقصى الآمن للمخدر الموضعي بالملغم وعدد الكاربولات (1.8 مل) مع سقف الأدرينالين لمرضى القلب.',
      en: 'Calculates maximum safe local anesthetic dose (mg & 1.8 mL cartridges) plus cardiac epinephrine limits.',
    },
    formulaVersion: { ar: 'Malamed Handbook of Local Anesthesia (7th Ed.) & AAPD', en: 'Malamed (7th Ed.) & AAPD Guidelines' },
    references: ['Malamed SF. Handbook of Local Anesthesia. 7th ed. Elsevier; 2019.', 'AAPD Guideline on Use of Local Anesthesia.'],
    clinicalSafetyNotes: {
      ar: 'للمرضى ذوي الخطورة القلبية (ASA III/IV) يُقصر الأدرينالين على 0.04 mg (كاربولتان 1:100,000 كحد أقصى).',
      en: 'For cardiac-compromised patients (ASA III/IV), limit epinephrine to 0.04 mg (max 2 cartridges of 1:100,000).',
    },
    status: 'ready',
    inputs: [
      { key: 'weightKg', label: { ar: 'وزن المريض', en: 'Patient Weight' }, type: 'number', unit: 'kg', min: 8, max: 250, step: 0.5, required: true, patientFieldMap: 'weightKg' },
      {
        key: 'anesthetic',
        label: { ar: 'نوع المخدر الموضعي', en: 'Anesthetic Agent' },
        type: 'select',
        required: true,
        defaultValue: 'lidocaine_2',
        options: [
          { value: 'lidocaine_2', label: { ar: 'Lidocaine 2% (36 mg/cartridge — 7.0 mg/kg)', en: 'Lidocaine 2% (36 mg/cartridge)' } },
          { value: 'articaine_4', label: { ar: 'Articaine 4% (72 mg/cartridge — 7.0 mg/kg)', en: 'Articaine 4% (72 mg/cartridge)' } },
          { value: 'mepivacaine_3', label: { ar: 'Mepivacaine 3% Plain (54 mg/cartridge — 6.6 mg/kg)', en: 'Mepivacaine 3% Plain (54 mg/cartridge)' } },
          { value: 'prilocaine_4', label: { ar: 'Prilocaine 4% (72 mg/cartridge — 8.0 mg/kg)', en: 'Prilocaine 4% (72 mg/cartridge)' } },
          { value: 'bupivacaine_0_5', label: { ar: 'Bupivacaine 0.5% (9 mg/cartridge — 2.0 mg/kg)', en: 'Bupivacaine 0.5% (9 mg/cartridge)' } },
        ],
      },
      { key: 'cardiacRisk', label: { ar: 'مريض قلب / ضغط غير مستقر (تقييد الأدرينالين 0.04 mg)', en: 'Cardiac Risk (Limit Epinephrine to 0.04 mg)' }, type: 'boolean', defaultValue: false },
    ],
    calculate(raw) {
      const check = validateRanges(this.inputs, raw);
      if (!check.ok) return invalidResult(check.warnings[0].ar, check.warnings[0].en);
      const agent = (raw.anesthetic as DentalAnestheticType) || 'lidocaine_2';
      const base = calculateDentalAnesthesia({ weightKg: safeNum(raw.weightKg), anesthetic: agent });
      const isCardiac = safeBool(raw.cardiacRisk);
      const hasEpi = agent !== 'mepivacaine_3';

      let effectiveCartridges = base.maxCartridges;
      const warnings: LocalizedText[] = [];
      if (isCardiac && hasEpi && effectiveCartridges > 2.2) {
        effectiveCartridges = 2.2;
        warnings.push({
          ar: 'تم تقييد العدد الأقصى إلى 2.2 كاربولة (1:100,000) لعدم تجاوز 0.04 mg أدرينالين لمرضى القلب.',
          en: 'Capped at 2.2 cartridges (1:100,000) to respect the 0.04 mg cardiac epinephrine ceiling.',
        });
      }

      return {
        valid: true,
        primaryValue: effectiveCartridges,
        unit: 'كاربولة (1.8 mL)',
        secondaryResults: [
          { label: { ar: 'الحد الأقصى بالمليغرام', en: 'Max Anesthetic Dose' }, value: base.maxMg, unit: 'mg' },
          {
            label: { ar: 'سقف الأدرينالين المسموح', en: 'Epinephrine Ceiling' },
            value: !hasEpi ? 'بدون أدرينالين' : isCardiac ? '0.04 mg (2.2 كاربولة)' : '0.20 mg (11 كاربولة)',
          },
        ],
        interpretation: {
          ar: `الحد الأقصى الآمن: ${effectiveCartridges} كاربولة (${base.maxMg} mg).`,
          en: `Maximum safe limit: ${effectiveCartridges} cartridges (${base.maxMg} mg).`,
        },
        severity: isCardiac ? 'warning' : 'normal',
        warnings,
      };
    },
  },

  {
    id: 'asa_physical_status',
    name: { ar: 'تصنيف الحالة الجسدية للجمعية الأمريكية لأطباء التخدير (ASA)', en: 'ASA Physical Status Classification' },
    category: 'specialty',
    subCategory: { ar: 'التقييم قبل الجراحة', en: 'Perioperative Assessment' },
    specialties: ['general_surgery', 'orthopedics', 'urology', 'ent', 'obgyn', 'anesthesiology', 'perioperative'],
    toolType: 'diagnostic_criteria',
    population: { ar: 'المرضى المقبلون على التخدير', en: 'Patients scheduled for anaesthesia care' },
    description: {
      ar: 'يصف الأمراض المصاحبة قبل التخدير ويساعد في تواصل الفريق؛ يُستخدم مع عوامل أخرى (نوع الجراحة، الوهن، ضعف اللياقة) لتقدير الخطورة.',
      en: 'Describes pre-anaesthesia comorbidity for communication; used with other factors (type of surgery, frailty, deconditioning) to estimate perioperative risk.',
    },
    formulaVersion: { ar: 'بيان ASA المعتمد 2025، المنشور 2026', en: 'ASA statement (approved 2025, published 2026)' },
    references: [
      'American Society of Anesthesiologists. Statement on ASA Physical Status Classification System. Anesthesiology Open. 2026;1(1):e0002. doi:10.1097/ao9.0000000000000002',
    ],
    clinicalSafetyNotes: {
      ar: 'التصنيف قرار سريري؛ يحدده طبيب التخدير نهائياً يوم التخدير بعد تقييم المريض. ليس مقياس خطورة مستقلاً.',
      en: 'A clinical decision: the final class is assigned by the anaesthesiologist on the day of anaesthesia care after evaluating the patient. Not a standalone risk score.',
    },
    status: 'ready',
    inputs: [
      {
        key: 'asaClass',
        label: { ar: 'الفئة', en: 'Class' },
        type: 'select',
        required: true,
        defaultValue: '1',
        options: [
          { value: '1', label: { ar: 'ASA I — مريض سليم طبيعي', en: 'ASA I — A normal healthy patient' } },
          { value: '2', label: { ar: 'ASA II — مريض بمرض جهازي خفيف', en: 'ASA II — A patient with mild systemic disease' } },
          { value: '3', label: { ar: 'ASA III — مريض بمرض جهازي شديد', en: 'ASA III — A patient with severe systemic disease' } },
          { value: '4', label: { ar: 'ASA IV — مرض جهازي شديد يهدد الحياة باستمرار', en: 'ASA IV — Severe systemic disease that is a constant threat to life' } },
          { value: '5', label: { ar: 'ASA V — مريض مُحتضر لا يُتوقع بقاؤه دون العملية', en: 'ASA V — A moribund patient not expected to survive without the operation' } },
          { value: '6', label: { ar: 'ASA VI — متوفى دماغياً تُستأصل أعضاؤه للتبرع', en: 'ASA VI — A declared brain-dead patient whose organs are being removed for donation' } },
        ],
      },
      {
        key: 'emergency',
        label: { ar: 'جراحة طارئة (E): تأخير العلاج يزيد كثيراً تهديد الحياة أو جزء من الجسم', en: 'Emergency (E): delay would significantly increase the threat to life or body part' },
        type: 'boolean',
        defaultValue: false,
      },
    ],
    calculate(raw) {
      const cls = Math.round(safeNum(raw.asaClass, 0));
      if (cls < 1 || cls > 6) return invalidResult('اختر فئة ASA.', 'Choose an ASA class.');
      const roman = ['I', 'II', 'III', 'IV', 'V', 'VI'][cls - 1];
      const emergency = safeBool(raw.emergency);
      const defs: LocalizedText[] = [
        { ar: 'مريض سليم طبيعي', en: 'A normal healthy patient' },
        { ar: 'مريض بمرض جهازي خفيف', en: 'A patient with mild systemic disease' },
        { ar: 'مريض بمرض جهازي شديد', en: 'A patient with severe systemic disease' },
        { ar: 'مريض بمرض جهازي شديد يشكل تهديداً مستمراً للحياة', en: 'A patient with severe systemic disease that is a constant threat to life' },
        { ar: 'مريض مُحتضر لا يُتوقع بقاؤه دون العملية', en: 'A moribund patient who is not expected to survive without the operation' },
        { ar: 'مريض متوفى دماغياً تُستأصل أعضاؤه لغرض التبرع', en: 'A declared brain-dead patient whose organs are being removed for donor purposes' },
      ];
      const def = defs[cls - 1];
      return {
        valid: true,
        primaryValue: 'ASA ' + roman + (emergency ? '-E' : ''),
        interpretation: {
          ar: def.ar + (emergency ? ' — جراحة طارئة' : ''),
          en: def.en + (emergency ? ' — emergency surgery' : ''),
        },
        severity: cls <= 2 ? 'normal' : cls === 3 ? 'warning' : cls <= 5 ? 'danger' : 'info',
        warnings: [],
      };
    },
  },

  {
    id: 'rcri',
    name: { ar: 'مؤشر الخطورة القلبية المعدّل (RCRI / Lee)', en: 'Revised Cardiac Risk Index (RCRI / Lee)' },
    category: 'specialty',
    subCategory: { ar: 'التقييم قبل الجراحة', en: 'Perioperative Assessment' },
    specialties: ['general_surgery', 'orthopedics', 'urology', 'ent', 'obgyn', 'anesthesiology', 'cardiology', 'internal_medicine', 'perioperative'],
    toolType: 'risk_score',
    population: {
      ar: 'مرضى بعمر 50 سنة فأكثر، مستقرون، لجراحة كبرى غير قلبية وغير طارئة',
      en: 'Stable patients aged 50 or older having nonurgent major noncardiac surgery',
    },
    description: {
      ar: 'ستة عوامل مستقلة تتنبأ بالمضاعفات القلبية الكبرى بعد الجراحة غير القلبية؛ نقطة لكل عامل.',
      en: 'Six independent predictors of major cardiac complications after noncardiac surgery; one point each.',
    },
    formulaVersion: { ar: 'Lee وآخرون (1999)', en: 'Lee et al. (1999)' },
    references: ['Lee TH et al. Circulation. 1999;100(10):1043-1049. PMID 10477528.'],
    clinicalSafetyNotes: {
      ar: 'النسب من مجموعة التحقق في الدراسة الأصلية (مستشفى واحد، 1999) وقد تختلف في مرضاك؛ يُستخدم مع الإرشادات الحالية والحكم السريري.',
      en: 'Rates are from the original validation cohort (one hospital, 1999) and may differ in your population; use with current guidelines and clinical judgement.',
    },
    status: 'ready',
    inputs: [
      { key: 'highRiskSurgery', label: { ar: 'جراحة عالية الخطورة (داخل الصفاق، داخل الصدر، أو وعائية فوق الأربية)', en: 'High-risk surgery (intraperitoneal, intrathoracic or suprainguinal vascular)' }, type: 'boolean', defaultValue: false },
      { key: 'ischemicHeart', label: { ar: 'تاريخ مرض قلبي إقفاري', en: 'History of ischaemic heart disease' }, type: 'boolean', defaultValue: false },
      { key: 'chf', label: { ar: 'تاريخ قصور قلب احتقاني', en: 'History of congestive heart failure' }, type: 'boolean', defaultValue: false },
      { key: 'cerebrovascular', label: { ar: 'تاريخ مرض وعائي دماغي', en: 'History of cerebrovascular disease' }, type: 'boolean', defaultValue: false },
      { key: 'insulin', label: { ar: 'علاج بالإنسولين قبل الجراحة', en: 'Preoperative treatment with insulin' }, type: 'boolean', defaultValue: false },
      { key: 'creatinine', label: { ar: 'كرياتينين المصل قبل الجراحة > 2.0 ملغ/دل (177 ميكرومول/ل)', en: 'Preoperative serum creatinine > 2.0 mg/dL (177 µmol/L)' }, type: 'boolean', defaultValue: false },
    ],
    calculate(raw) {
      const keys = ['highRiskSurgery', 'ischemicHeart', 'chf', 'cerebrovascular', 'insulin', 'creatinine'];
      const score = keys.filter((k) => safeBool(raw[k])).length;
      const rate = score === 0 ? '0.4%' : score === 1 ? '0.9%' : score === 2 ? '7%' : '11%';
      return {
        valid: true,
        primaryValue: score,
        unit: '/ 6',
        secondaryResults: [
          {
            label: { ar: 'مضاعفات قلبية كبرى في مجموعة التحقق', en: 'Major cardiac complications, validation cohort' },
            value: rate,
          },
        ],
        interpretation: {
          ar: score >= 3 ? 'خطورة قلبية مرتفعة (3 عوامل أو أكثر)' : score === 2 ? 'خطورة قلبية متوسطة' : 'خطورة قلبية منخفضة',
          en: score >= 3 ? 'Elevated cardiac risk (3 or more factors)' : score === 2 ? 'Intermediate cardiac risk' : 'Low cardiac risk',
        },
        severity: score >= 3 ? 'danger' : score === 2 ? 'warning' : 'normal',
        warnings: [],
      };
    },
  },

  {
    id: 'ariscat',
    name: { ar: 'مقياس ARISCAT لمضاعفات الرئة بعد الجراحة', en: 'ARISCAT Postoperative Pulmonary Complications Score' },
    category: 'specialty',
    subCategory: { ar: 'التقييم قبل الجراحة', en: 'Perioperative Assessment' },
    specialties: ['general_surgery', 'orthopedics', 'urology', 'ent', 'obgyn', 'anesthesiology', 'pulmonology', 'perioperative'],
    toolType: 'risk_score',
    population: {
      ar: 'بالغون لجراحة بتخدير عام أو عصبي محوري أو موضعي ناحي',
      en: 'Adults having surgery under general, neuraxial or regional anaesthesia',
    },
    description: {
      ar: 'سبعة عوامل موضوعية تقدّر خطر المضاعفات الرئوية بعد الجراحة (عدوى، فشل تنفسي، تشنج قصبي، انخماص، انصباب، استرواح، استنشاق).',
      en: 'Seven objective factors estimating the risk of postoperative pulmonary complications (infection, respiratory failure, bronchospasm, atelectasis, effusion, pneumothorax, aspiration).',
    },
    formulaVersion: { ar: 'Canet وآخرون (2010)', en: 'Canet et al. (2010)' },
    references: ['Canet J et al. Anesthesiology. 2010;113(6):1338-1350. PMID 21045639.'],
    clinicalSafetyNotes: {
      ar: 'يقيّم الخطر الرئوي فقط وليس تقييماً شاملاً قبل الجراحة. SpO2 يُقاس بهواء الغرفة والمريض مستلقٍ.',
      en: 'Addresses pulmonary risk only; not a complete preoperative assessment. SpO2 is measured on room air, supine.',
    },
    status: 'ready',
    inputs: [
      { key: 'age', label: { ar: 'العمر', en: 'Age' }, type: 'number', unit: 'yr', min: 18, max: 120, required: true, patientFieldMap: 'age' },
      {
        key: 'spo2',
        label: { ar: 'SpO2 قبل الجراحة (هواء الغرفة)', en: 'Preoperative SpO2 (room air)' },
        type: 'select',
        defaultValue: 'ge96',
        options: [
          { value: 'ge96', label: { ar: '96% فأكثر (0)', en: '≥ 96% (0)' } },
          { value: '91to95', label: { ar: '91–95% (+8)', en: '91–95% (+8)' } },
          { value: 'le90', label: { ar: '90% أو أقل (+24)', en: '≤ 90% (+24)' } },
        ],
      },
      { key: 'respInfection', label: { ar: 'عدوى تنفسية خلال الشهر السابق (+17)', en: 'Respiratory infection in the last month (+17)' }, type: 'boolean', defaultValue: false },
      { key: 'anemia', label: { ar: 'فقر دم قبل الجراحة: Hb ≤ 10 غ/دل (+11)', en: 'Preoperative anaemia: Hb ≤ 10 g/dL (+11)' }, type: 'boolean', defaultValue: false },
      {
        key: 'incision',
        label: { ar: 'موضع الشق الجراحي', en: 'Surgical incision' },
        type: 'select',
        defaultValue: 'peripheral',
        options: [
          { value: 'peripheral', label: { ar: 'طرفي (0)', en: 'Peripheral (0)' } },
          { value: 'upperAbdominal', label: { ar: 'أعلى البطن (+15)', en: 'Upper abdominal (+15)' } },
          { value: 'intrathoracic', label: { ar: 'داخل الصدر (+24)', en: 'Intrathoracic (+24)' } },
        ],
      },
      {
        key: 'duration',
        label: { ar: 'مدة الجراحة', en: 'Duration of surgery' },
        type: 'select',
        defaultValue: 'le2',
        options: [
          { value: 'le2', label: { ar: 'ساعتان أو أقل (0)', en: '≤ 2 h (0)' } },
          { value: '2to3', label: { ar: 'أكثر من 2 حتى 3 ساعات (+16)', en: '> 2 to 3 h (+16)' } },
          { value: 'gt3', label: { ar: 'أكثر من 3 ساعات (+23)', en: '> 3 h (+23)' } },
        ],
      },
      { key: 'emergency', label: { ar: 'إجراء طارئ (+8)', en: 'Emergency procedure (+8)' }, type: 'boolean', defaultValue: false },
    ],
    calculate(raw) {
      const check = validateRanges(this.inputs, raw);
      if (!check.ok) return { ...invalidResult(check.warnings[0].ar, check.warnings[0].en), warnings: check.warnings };
      const age = safeNum(raw.age);
      let score = age > 80 ? 16 : age > 50 ? 3 : 0;
      const spo2 = String(raw.spo2 ?? 'ge96');
      score += spo2 === 'le90' ? 24 : spo2 === '91to95' ? 8 : 0;
      if (safeBool(raw.respInfection)) score += 17;
      if (safeBool(raw.anemia)) score += 11;
      const incision = String(raw.incision ?? 'peripheral');
      score += incision === 'intrathoracic' ? 24 : incision === 'upperAbdominal' ? 15 : 0;
      const duration = String(raw.duration ?? 'le2');
      score += duration === 'gt3' ? 23 : duration === '2to3' ? 16 : 0;
      if (safeBool(raw.emergency)) score += 8;
      const band = score >= 45 ? 'high' : score >= 26 ? 'intermediate' : 'low';
      return {
        valid: true,
        primaryValue: score,
        unit: '/ 123',
        interpretation: {
          ar: band === 'high' ? 'خطورة مرتفعة (45 فأكثر)' : band === 'intermediate' ? 'خطورة متوسطة (26–44)' : 'خطورة منخفضة (أقل من 26)',
          en: band === 'high' ? 'High risk (≥ 45)' : band === 'intermediate' ? 'Intermediate risk (26–44)' : 'Low risk (< 26)',
        },
        severity: band === 'high' ? 'danger' : band === 'intermediate' ? 'warning' : 'normal',
        warnings: [],
      };
    },
  },
];

/** Perioperative scores shown together in the Surgical Studio. */
export const PERIOPERATIVE_CALCULATOR_IDS = ['asa_physical_status', 'rcri', 'ariscat'] as const;

export function getCalculatorById(id: string): ClinicalCalculatorDefinition | undefined {
  return MEDICAL_CALCULATORS_REGISTRY.find((c) => c.id === id);
}

export function getCalculatorsBySpecialty(specialtyId: string): ClinicalCalculatorDefinition[] {
  if (!specialtyId || specialtyId === 'all') return MEDICAL_CALCULATORS_REGISTRY;
  return MEDICAL_CALCULATORS_REGISTRY.filter(
    (c) => c.specialties.includes('all') || c.specialties.includes(specialtyId)
  );
}

export function autoPopulateCalculatorInputs(
  calculatorId: string,
  patient?: PatientClinicalContext | null
): Record<string, unknown> {
  const calc = getCalculatorById(calculatorId);
  if (!calc) return {};

  const populated: Record<string, unknown> = {};
  for (const field of calc.inputs) {
    if (field.defaultValue !== undefined) {
      populated[field.key] = field.defaultValue;
    }
    if (patient && field.patientFieldMap) {
      const val = patient[field.patientFieldMap];
      if (val !== undefined && val !== null && val !== '') {
        populated[field.key] = val;
      }
    }
  }
  return populated;
}

export function runClinicalCalculator(
  calculatorId: string,
  inputs: Record<string, unknown>
): CalculatorOutput {
  const calc = getCalculatorById(calculatorId);
  if (!calc) {
    return invalidResult('الحاسبة المطلوبة غير موجودة.', 'Requested calculator not found.');
  }
  if (calc.status === 'coming_soon') {
    return invalidResult(
      'هذه الأداة قيد التحقق العلمي وستتوفر قريباً.',
      'This calculator is undergoing scientific validation and will be available soon.'
    );
  }
  try {
    return calc.calculate(inputs || {});
  } catch {
    return invalidResult(
      'تعذر إتمام الحساب، يرجى التحقق من القيم المدخلة.',
      'Unable to complete calculation; please verify entered values.'
    );
  }
}

export function createCalculationAuditRecord(params: {
  patientId: string;
  physicianId: string;
  calculatorId: string;
  inputs: Record<string, unknown>;
  output: CalculatorOutput;
}): CalculationAuditRecord | null {
  const calc = getCalculatorById(params.calculatorId);
  if (!calc || !params.output.valid) return null;

  return {
    id: `calc_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
    patientId: params.patientId,
    physicianId: params.physicianId,
    calculatorId: calc.id,
    calculatorName: calc.name,
    formulaVersion: calc.formulaVersion,
    inputs: { ...params.inputs },
    output: params.output,
    calculatedAt: new Date().toISOString(),
  };
}

export function buildWhatsAppLink(phone: string, message: string): string {
  const safePhone = typeof phone === 'string' ? phone : '';
  const safeMsg = typeof message === 'string' ? message : '';
  let clean = safePhone.replace(/\D/g, '');
  if (clean.startsWith('07')) {
    clean = '964' + clean.substring(1);
  } else if (clean.startsWith('7')) {
    clean = '964' + clean;
  }
  return `https://wa.me/${clean}?text=${encodeURIComponent(safeMsg)}`;
}

export function buildRecoveryFollowUpMessage(params: {
  clinicName: string;
  patientName: string;
  diagnosis: string;
}) {
  return `مساء الخير ${params.patientName}، معك ${params.clinicName}. نطمئن على صحتك بعد علاج (${params.diagnosis}).\nيرجى الرد برقم حالتك اليوم:\n1️⃣ الحمد لله تحسنت كثيراً\n2️⃣ تحسن بسيط\n3️⃣ نفس الحالة / لدي استفسار`;
}

export function buildGoogleReviewRewardMessage(params: {
  clinicName: string;
  patientName: string;
  googleMapsUrl: string;
}) {
  return `الحمد لله على سلامتك ${params.patientName} 🌿 يسعدنا جداً تحسن صحتك.\nنرجو دعم عيادتنا بتقييم تجربتك في ثوانٍ عبر الرابط التالي:\n${params.googleMapsUrl}`;
}
