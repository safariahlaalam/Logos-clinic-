// src/lib/clinical-calculators.ts

export type CalculatorCategory = "universal" | "specialty" | "dental";

export type ClinicalToolType =
  | "calculator"
  | "screening"
  | "risk_score"
  | "diagnostic_criteria"
  | "dosing";

export type CalculatorSeverity = "normal" | "info" | "warning" | "danger";

export interface LocalizedText {
  ar: string;
  en: string;
}

export interface CalculatorSelectOption {
  value: string | number;
  label: LocalizedText;
}

export type PatientFieldKey =
  | "age"
  | "sex"
  | "weightKg"
  | "heightCm"
  | "bmi"
  | "sbp"
  | "dbp"
  | "hr"
  | "creatinine"
  | "albumin"
  | "sodium"
  | "chloride"
  | "bicarbonate"
  | "glucose"
  | "fastingInsulin"
  | "hba1c"
  | "totalCholesterol"
  | "hdl"
  | "triglycerides"
  | "ast"
  | "alt"
  | "platelets"
  | "bilirubin"
  | "inr"
  | "psa"
  | "prostateVolume"
  | "lmpDate";

export interface CalculatorInputField {
  key: string;
  label: LocalizedText;
  type: "number" | "select" | "boolean" | "date";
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
  specialties: string[]; // 'all' or SpecialtyId from src/config/specialties.ts
  toolType: ClinicalToolType;
  population: LocalizedText;
  description: LocalizedText;
  formulaVersion: LocalizedText;
  references: string[];
  clinicalSafetyNotes: LocalizedText;
  status: "ready" | "coming_soon";
  inputs: CalculatorInputField[];
  calculate: (inputs: Record<string, unknown>) => CalculatorOutput;
}

export interface PatientClinicalContext {
  patientId?: string;
  age?: number;
  sex?: "male" | "female";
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

// ============================================================================
// 1. دوال الحماية الرياضية ومنع الانهيارات (Crash-Proof Helpers)
// ============================================================================

function safeNum(val: unknown, fallback = 0): number {
  if (typeof val === "number") return Number.isFinite(val) ? val : fallback;
  if (typeof val === "string" && val.trim() !== "") {
    const parsed = Number(val);
    return Number.isFinite(parsed) ? parsed : fallback;
  }
  if (typeof val === "boolean") return val ? 1 : 0;
  return fallback;
}

function safeBool(val: unknown, fallback = false): boolean {
  if (typeof val === "boolean") return val;
  if (val === "true" || val === "1" || val === 1) return true;
  if (val === "false" || val === "0" || val === 0) return false;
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
    primaryValue: "—",
    interpretation: { ar: arMsg, en: enMsg },
    severity: "warning",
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
    if (field.required && (raw === undefined || raw === null || raw === "")) {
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
    if (field.type === "number" && raw !== undefined && raw !== null && raw !== "") {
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

// ============================================================================
// 2. الدوال المباشرة المتوافقة عكسياً مع بقية خطوات المشروع (Legacy Exports)
// ============================================================================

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
  if (!lmpDateStr || typeof lmpDateStr !== "string") return null;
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
    weeks < 13 ? "الثلث الأول" : weeks < 27 ? "الثلث الثاني" : "الثلث الثالث";

  return {
    weeks,
    days,
    trimester,
    eddFormatted: Number.isNaN(edd.getTime()) ? "" : edd.toISOString().split("T")[0],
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

  // CKD-EPI 2021 Race-Free Creatinine Equation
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
  | "lidocaine_2"
  | "articaine_4"
  | "mepivacaine_3"
  | "bupivacaine_0_5"
  | "prilocaine_4";

export function calculateDentalAnesthesia(params: {
  weightKg: number;
  anesthetic: DentalAnestheticType;
}) {
  const weightKg = safeNum(params?.weightKg);
  const anesthetic = params?.anesthetic || "lidocaine_2";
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

// ============================================================================
// 3. السجل المركزي للحاسبات الطبية والسريرية وطب الأسنان
// ============================================================================

export const MEDICAL_CALCULATORS_REGISTRY: ClinicalCalculatorDefinition[] = [
  // --------------------------------------------------------------------------
  // الفئة الأولى: الحاسبات الطبية العامة (Universal Medical Calculators)
  // --------------------------------------------------------------------------
  {
    id: "bmi",
    name: { ar: "حاسبة مؤشر كتلة الجسم (BMI)", en: "Body Mass Index (BMI)" },
    category: "universal",
    subCategory: { ar: "القياسات الجسمية", en: "Anthropometrics" },
    specialties: ["all"],
    toolType: "calculator",
    population: { ar: "البالغون (≥ 18 سنة)", en: "Adults (≥ 18 years)" },
    description: {
      ar: "تقييم الوزن بالنسبة للطول وتصنيف السمنة وفق معايير منظمة الصحة العالمية.",
      en: "Evaluates weight relative to height using WHO adult BMI categories.",
    },
    formulaVersion: { ar: "معادلة Quetelet — WHO 2000", en: "Quetelet Formula — WHO 2000" },
    references: ["World Health Organization (WHO) Consultation on Obesity, 2000"],
    clinicalSafetyNotes: {
      ar: "للأطفال والمراهقين (2-18 سنة) يجب استخدام مخططات النمو العمرية بدلاً من حدود البالغين.",
      en: "For ages 2–18 years, use age- and sex-specific growth percentiles rather than adult cutoffs.",
    },
    status: "ready",
    inputs: [
      {
        key: "weightKg",
        label: { ar: "الوزن", en: "Weight" },
        type: "number",
        unit: "kg",
        min: 10,
        max: 400,
        step: 0.1,
        required: true,
        patientFieldMap: "weightKg",
      },
      {
        key: "heightCm",
        label: { ar: "الطول", en: "Height" },
        type: "number",
        unit: "cm",
        min: 80,
        max: 250,
        step: 0.5,
        required: true,
        patientFieldMap: "heightCm",
      },
    ],
    calculate(raw) {
      const check = validateRanges(this.inputs, raw);
      if (!check.ok) return invalidResult(check.warnings[0].ar, check.warnings[0].en);
      const w = safeNum(raw.weightKg);
      const hM = safeNum(raw.heightCm) / 100;
      if (w <= 0 || hM <= 0) return invalidResult("بيانات غير صالحة", "Invalid inputs");

      const bmi = safeRound(w / (hM * hM), 1);
      let interp: LocalizedText = { ar: "وزن طبيعي (18.5 - 24.9)", en: "Normal weight (18.5–24.9)" };
      let severity: CalculatorSeverity = "normal";

      if (bmi < 18.5) {
        interp = { ar: "نقص في الوزن (< 18.5)", en: "Underweight (< 18.5)" };
        severity = "warning";
      } else if (bmi < 25) {
        interp = { ar: "وزن طبيعي (18.5 - 24.9)", en: "Normal weight (18.5–24.9)" };
        severity = "normal";
      } else if (bmi < 30) {
        interp = { ar: "زيادة في الوزن (25.0 - 29.9)", en: "Overweight (25.0–29.9)" };
        severity = "warning";
      } else if (bmi < 35) {
        interp = { ar: "سمنة درجة أولى (30.0 - 34.9)", en: "Obesity Class I (30.0–34.9)" };
        severity = "danger";
      } else if (bmi < 40) {
        interp = { ar: "سمنة درجة ثانية (35.0 - 39.9)", en: "Obesity Class II (35.0–39.9)" };
        severity = "danger";
      } else {
        interp = { ar: "سمنة مفرطة درجة ثالثة (≥ 40)", en: "Obesity Class III (≥ 40)" };
        severity = "danger";
      }

      const idealMin = safeRound(18.5 * hM * hM, 1);
      const idealMax = safeRound(24.9 * hM * hM, 1);

      return {
        valid: true,
        primaryValue: bmi,
        unit: "kg/m²",
        secondaryResults: [
          {
            label: { ar: "نطاق الوزن الصحي المقترح", en: "Healthy Weight Range" },
            value: `${idealMin} – ${idealMax}`,
            unit: "kg",
          },
        ],
        interpretation: interp,
        severity,
        warnings: [],
      };
    },
  },

  {
    id: "bsa",
    name: { ar: "حاسبة مساحة سطح الجسم (BSA)", en: "Body Surface Area (BSA)" },
    category: "universal",
    subCategory: { ar: "القياسات الجسمية", en: "Anthropometrics" },
    specialties: ["all"],
    toolType: "calculator",
    population: { ar: "جميع الأعمار", en: "All ages" },
    description: {
      ar: "حساب مساحة سطح الجسم بالمتر المربع لمعايرة الجرعات الدوائية والوظائف الحيوية.",
      en: "Calculates body surface area in m² for medication dosing and physiological indexing.",
    },
    formulaVersion: { ar: "معادلة Mosteller (1987)", en: "Mosteller Formula (1987)" },
    references: ["Mosteller RD. N Engl J Med. 1987;317(17):1098."],
    clinicalSafetyNotes: {
      ar: "تُستخدم للتحقق من الجرعات المعتمدة على المساحة السطحية مع مراعاة وظائف الكلى والكبد.",
      en: "Used for BSA-indexed dosing; verify renal and hepatic adjustments independently.",
    },
    status: "ready",
    inputs: [
      { key: "weightKg", label: { ar: "الوزن", en: "Weight" }, type: "number", unit: "kg", min: 1, max: 400, step: 0.1, required: true, patientFieldMap: "weightKg" },
      { key: "heightCm", label: { ar: "الطول", en: "Height" }, type: "number", unit: "cm", min: 30, max: 250, step: 0.5, required: true, patientFieldMap: "heightCm" },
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
        unit: "m²",
        interpretation: {
          ar: `مساحة سطح الجسم المحسوبة تساوي ${bsa} م²`,
          en: `Calculated Body Surface Area is ${bsa} m²`,
        },
        severity: "info",
        warnings: [],
      };
    },
  },

  {
    id: "ibw_abw",
    name: { ar: "الوزن المثالي والمعدّل (IBW & Adjusted BW)", en: "Ideal & Adjusted Body Weight" },
    category: "universal",
    subCategory: { ar: "القياسات الجسمية", en: "Anthropometrics" },
    specialties: ["all"],
    toolType: "calculator",
    population: { ar: "البالغون (الطول ≥ 152 سم)", en: "Adults (Height ≥ 152 cm)" },
    description: {
      ar: "حساب الوزن المثالي (Devine) والوزن المعدل لحساب جرعات الأدوية لدى مرضى السمنة.",
      en: "Calculates Ideal Body Weight (Devine) and Adjusted Body Weight for dosing in obesity.",
    },
    formulaVersion: { ar: "معادلة Devine (1974)", en: "Devine Formula (1974)" },
    references: ["Devine BJ. Drug Intell Clin Pharm. 1974;8:650-655."],
    clinicalSafetyNotes: {
      ar: "يُستخدم الوزن المعدل عندما يتجاوز الوزن الفعلي 120% من الوزن المثالي.",
      en: "Adjusted BW is recommended when actual body weight exceeds 120% of IBW.",
    },
    status: "ready",
    inputs: [
      {
        key: "sex",
        label: { ar: "الجنس", en: "Sex" },
        type: "select",
        required: true,
        defaultValue: "male",
        patientFieldMap: "sex",
        options: [
          { value: "male", label: { ar: "ذكر", en: "Male" } },
          { value: "female", label: { ar: "أنثى", en: "Female" } },
        ],
      },
      { key: "heightCm", label: { ar: "الطول", en: "Height" }, type: "number", unit: "cm", min: 130, max: 240, step: 0.5, required: true, patientFieldMap: "heightCm" },
      { key: "actualWeightKg", label: { ar: "الوزن الفعلي", en: "Actual Weight" }, type: "number", unit: "kg", min: 25, max: 400, step: 0.1, required: true, patientFieldMap: "weightKg" },
    ],
    calculate(raw) {
      const check = validateRanges(this.inputs, raw);
      if (!check.ok) return invalidResult(check.warnings[0].ar, check.warnings[0].en);
      const isFemale = raw.sex === "female";
      const hCm = safeNum(raw.heightCm);
      const actualW = safeNum(raw.actualWeightKg);
      const heightIn = hCm / 2.54;
      const base = isFemale ? 45.5 : 50.0;
      const ibw = Math.max(30, base + 2.3 * (heightIn - 60));
      const abw = ibw + 0.4 * (actualW - ibw);
      const warnings: LocalizedText[] = [];
      if (hCm < 152.4) {
        warnings.push({
          ar: "دقة معادلة Devine أقل للأطوال دون 152 سم.",
          en: "Devine formula is less validated for heights under 152 cm.",
        });
      }
      return {
        valid: true,
        primaryValue: safeRound(ibw, 1),
        unit: "kg (IBW)",
        secondaryResults: [
          { label: { ar: "الوزن المعدل (Adjusted BW)", en: "Adjusted Body Weight" }, value: safeRound(abw, 1), unit: "kg" },
        ],
        interpretation: {
          ar: `الوزن المثالي: ${safeRound(ibw, 1)} كغم | الوزن المعدل للجرعات: ${safeRound(abw, 1)} كغم`,
          en: `IBW: ${safeRound(ibw, 1)} kg | Adjusted BW: ${safeRound(abw, 1)} kg`,
        },
        severity: "info",
        warnings,
      };
    },
  },

  {
    id: "bmr_tdee",
    name: { ar: "حاسبة معدل الأيض الأساسي (BMR & TDEE)", en: "Basal Metabolic Rate (BMR)" },
    category: "universal",
    subCategory: { ar: "التغذية والأيض", en: "Nutrition & Metabolism" },
    specialties: ["all", "endocrinology", "bariatric_surgery", "family_medicine"],
    toolType: "calculator",
    population: { ar: "البالغون", en: "Adults" },
    description: {
      ar: "تقدير السعرات الحرارية الأساسية اليومية باستخدام معادلة Mifflin-St Jeor المعتمدة.",
      en: "Estimates daily resting energy expenditure using the validated Mifflin-St Jeor equation.",
    },
    formulaVersion: { ar: "معادلة Mifflin-St Jeor (1990)", en: "Mifflin-St Jeor (1990)" },
    references: ["Mifflin MD et al. Am J Clin Nutr. 1990;51(2):241-247."],
    clinicalSafetyNotes: {
      ar: "تقدير إرشادي للتخطيط الغذائي السريري؛ يُعدّل حسب الحمل أو الأمراض الحادة.",
      en: "Clinical nutrition baseline estimate; adjust for pregnancy or catabolic states.",
    },
    status: "ready",
    inputs: [
      {
        key: "sex",
        label: { ar: "الجنس", en: "Sex" },
        type: "select",
        required: true,
        defaultValue: "male",
        patientFieldMap: "sex",
        options: [
          { value: "male", label: { ar: "ذكر", en: "Male" } },
          { value: "female", label: { ar: "أنثى", en: "Female" } },
        ],
      },
      { key: "age", label: { ar: "العمر", en: "Age" }, type: "number", unit: "yr", min: 15, max: 110, required: true, patientFieldMap: "age" },
      { key: "weightKg", label: { ar: "الوزن", en: "Weight" }, type: "number", unit: "kg", min: 25, max: 400, step: 0.1, required: true, patientFieldMap: "weightKg" },
      { key: "heightCm", label: { ar: "الطول", en: "Height" }, type: "number", unit: "cm", min: 100, max: 240, required: true, patientFieldMap: "heightCm" },
      {
        key: "activityFactor",
        label: { ar: "مستوى النشاط", en: "Activity Level" },
        type: "select",
        defaultValue: "1.2",
        options: [
          { value: "1.2", label: { ar: "خامل / مكتبي (1.2)", en: "Sedentary (1.2)" } },
          { value: "1.375", label: { ar: "نشاط خفيف (1.375)", en: "Lightly active (1.375)" } },
          { value: "1.55", label: { ar: "نشاط متوسط (1.55)", en: "Moderately active (1.55)" } },
          { value: "1.725", label: { ar: "نشاط عالٍ (1.725)", en: "Very active (1.725)" } },
        ],
      },
    ],
    calculate(raw) {
      const check = validateRanges(this.inputs, raw);
      if (!check.ok) return invalidResult(check.warnings[0].ar, check.warnings[0].en);
      const isFemale = raw.sex === "female";
      const w = safeNum(raw.weightKg);
      const h = safeNum(raw.heightCm);
      const age = safeNum(raw.age);
      const mult = safeNum(raw.activityFactor, 1.2);
      const bmr = Math.round(10 * w + 6.25 * h - 5 * age + (isFemale ? -161 : 5));
      const tdee = Math.round(bmr * mult);
      return {
        valid: true,
        primaryValue: bmr,
        unit: "kcal/day (BMR)",
        secondaryResults: [
          { label: { ar: "الاحتياج اليومي الكلي (TDEE)", en: "Total Daily Expenditure" }, value: tdee, unit: "kcal/day" },
        ],
        interpretation: {
          ar: `الأيض الأساسي ${bmr} سعرة/يوم، والاحتياج مع النشاط ${tdee} سعرة/يوم.`,
          en: `BMR is ${bmr} kcal/day; total daily need is ${tdee} kcal/day.`,
        },
        severity: "info",
        warnings: [],
      };
    },
  },

  {
    id: "body_fat_navy",
    name: { ar: "تقدير نسبة دهون الجسم (U.S. Navy)", en: "Body Fat Percentage Estimation" },
    category: "universal",
    subCategory: { ar: "القياسات الجسمية", en: "Anthropometrics" },
    specialties: ["all", "endocrinology", "bariatric_surgery"],
    toolType: "calculator",
    population: { ar: "البالغون", en: "Adults" },
    description: {
      ar: "تقدير نسبة الدهون في الجسم اعتماداً على محيط الخصر والرقبة والحوض والطول.",
      en: "Estimates body fat percentage from neck, waist, hip circumferences, and height.",
    },
    formulaVersion: { ar: "معادلة Hodgdon & Beckett (U.S. Navy)", en: "U.S. Navy Circumference Method" },
    references: ["Hodgdon JA, Beckett MB. Naval Health Research Center Report 84-11."],
    clinicalSafetyNotes: {
      ar: "يجب أن يكون محيط الخصر أكبر من محيط الرقبة لصحة الحساب اللوغاريتمي.",
      en: "Waist circumference must exceed neck circumference for valid logarithmic calculation.",
    },
    status: "ready",
    inputs: [
      {
        key: "sex",
        label: { ar: "الجنس", en: "Sex" },
        type: "select",
        required: true,
        defaultValue: "male",
        patientFieldMap: "sex",
        options: [
          { value: "male", label: { ar: "ذكر", en: "Male" } },
          { value: "female", label: { ar: "أنثى", en: "Female" } },
        ],
      },
      { key: "heightCm", label: { ar: "الطول", en: "Height" }, type: "number", unit: "cm", min: 120, max: 240, required: true, patientFieldMap: "heightCm" },
      { key: "neckCm", label: { ar: "محيط الرقبة", en: "Neck Circumference" }, type: "number", unit: "cm", min: 20, max: 70, required: true },
      { key: "waistCm", label: { ar: "محيط الخصر", en: "Waist Circumference" }, type: "number", unit: "cm", min: 45, max: 220, required: true },
      { key: "hipCm", label: { ar: "محيط الحوض (للإناث)", en: "Hip (Females)" }, type: "number", unit: "cm", min: 50, max: 220, defaultValue: 95 },
    ],
    calculate(raw) {
      const check = validateRanges(this.inputs, raw);
      if (!check.ok) return invalidResult(check.warnings[0].ar, check.warnings[0].en);
      const isFemale = raw.sex === "female";
      const h = safeNum(raw.heightCm);
      const neck = safeNum(raw.neckCm);
      const waist = safeNum(raw.waistCm);
      const hip = safeNum(raw.hipCm, 95);

      let bf = 0;
      if (!isFemale) {
        if (waist <= neck) {
          return invalidResult("محيط الخصر يجب أن يكون أكبر من محيط الرقبة.", "Waist must exceed neck circumference.");
        }
        bf = 495 / (1.0324 - 0.19077 * Math.log10(waist - neck) + 0.15456 * Math.log10(h)) - 450;
      } else {
        if (waist + hip <= neck) {
          return invalidResult("مجموع الخصر والحوض يجب أن يتجاوز الرقبة.", "Waist + hip must exceed neck.");
        }
        bf = 495 / (1.29579 - 0.35004 * Math.log10(waist + hip - neck) + 0.221 * Math.log10(h)) - 450;
      }

      const clamped = safeRound(Math.max(2, Math.min(70, bf)), 1);
      const highThreshold = isFemale ? 32 : 25;
      return {
        valid: true,
        primaryValue: clamped,
        unit: "%",
        interpretation: {
          ar: clamped >= highThreshold ? "نسبة دهون مرتفعة" : "نسبة دهون ضمن النطاق المقبول",
          en: clamped >= highThreshold ? "Elevated body fat percentage" : "Acceptable body fat range",
        },
        severity: clamped >= highThreshold ? "warning" : "normal",
        warnings: [],
      };
    },
  },

  {
    id: "egfr_ckd_epi",
    name: { ar: "حاسبة كفاءة ترشيح الكلى (eGFR — CKD-EPI 2021)", en: "eGFR (CKD-EPI 2021 Race-Free)" },
    category: "universal",
    subCategory: { ar: "وظائف الكلى", en: "Renal Function" },
    specialties: ["all", "nephrology", "internal_general", "cardiology", "endocrinology"],
    toolType: "calculator",
    population: { ar: "البالغون (≥ 18 سنة)", en: "Adults (≥ 18 years)" },
    description: {
      ar: "تقدير معدل الترشيح الكبيبي وفق معادلة CKD-EPI 2021 المعتمدة من NKF/ASN وتصنيف مراحل الكلى.",
      en: "Estimates GFR using the 2021 CKD-EPI race-free creatinine equation with KDIGO staging.",
    },
    formulaVersion: { ar: "CKD-EPI Creatinine (2021)", en: "CKD-EPI Creatinine (2021)" },
    references: ["Inker LA et al. N Engl J Med. 2021;385(19):1737-1749.", "KDIGO 2024 CKD Guideline."],
    clinicalSafetyNotes: {
      ar: "غير صالحة في حالات القصور الكلوي الحاد غير المستقر أو الحمل أو الكتلة العضلية غير الاعتيادية.",
      en: "Not valid in unstable acute kidney injury (AKI), pregnancy, or extremes of muscle mass.",
    },
    status: "ready",
    inputs: [
      { key: "creatinine", label: { ar: "كرياتينين المصل", en: "Serum Creatinine" }, type: "number", unit: "mg/dL", min: 0.1, max: 30, step: 0.01, required: true, patientFieldMap: "creatinine" },
      { key: "age", label: { ar: "العمر", en: "Age" }, type: "number", unit: "yr", min: 18, max: 120, required: true, patientFieldMap: "age" },
      {
        key: "sex",
        label: { ar: "الجنس", en: "Sex" },
        type: "select",
        required: true,
        defaultValue: "male",
        patientFieldMap: "sex",
        options: [
          { value: "male", label: { ar: "ذكر", en: "Male" } },
          { value: "female", label: { ar: "أنثى", en: "Female" } },
        ],
      },
    ],
    calculate(raw) {
      const check = validateRanges(this.inputs, raw);
      if (!check.ok) return invalidResult(check.warnings[0].ar, check.warnings[0].en);
      const egfr = calculateEGFR({
        creatinineMgDl: safeNum(raw.creatinine),
        age: safeNum(raw.age),
        isFemale: raw.sex === "female",
      });

      let stage = "G1 (≥90 — طبيعي)";
      let stageEn = "G1 (≥90 — Normal/High)";
      let severity: CalculatorSeverity = "normal";

      if (egfr < 15) {
        stage = "G5 (<15 — فشل كلوي متقدم)";
        stageEn = "G5 (<15 — Kidney Failure)";
        severity = "danger";
      } else if (egfr < 30) {
        stage = "G4 (15–29 — انخفاض شديد)";
        stageEn = "G4 (15–29 — Severely Decreased)";
        severity = "danger";
      } else if (egfr < 45) {
        stage = "G3b (30–44 — انخفاض متوسط إلى شديد)";
        stageEn = "G3b (30–44 — Moderately to Severely Decreased)";
        severity = "warning";
      } else if (egfr < 60) {
        stage = "G3a (45–59 — انخفاض خفيف إلى متوسط)";
        stageEn = "G3a (45–59 — Mildly to Moderately Decreased)";
        severity = "warning";
      } else if (egfr < 90) {
        stage = "G2 (60–89 — انخفاض طفيف)";
        stageEn = "G2 (60–89 — Mildly Decreased)";
        severity = "info";
      }

      return {
        valid: true,
        primaryValue: egfr,
        unit: "mL/min/1.73m²",
        interpretation: { ar: `التصنيف الكلوي (KDIGO): ${stage}`, en: `KDIGO Stage: ${stageEn}` },
        severity,
        warnings:
          egfr < 60
            ? [
                {
                  ar: "يرجى مراجعة الجرعات الدوائية التي تُطرح عبر الكلى (مثل الميتفورمين والمضادات الحيوية).",
                  en: "Review renally cleared medications (e.g., metformin, renally dosed antibiotics).",
                },
              ]
            : [],
      };
    },
  },

  {
    id: "cockcroft_gault",
    name: { ar: "تصفية الكرياتينين (Cockcroft-Gault)", en: "Creatinine Clearance (Cockcroft-Gault)" },
    category: "universal",
    subCategory: { ar: "وظائف الكلى ومعايرة الأدوية", en: "Renal Dosing" },
    specialties: ["all", "nephrology", "infectious_diseases", "hematology_oncology"],
    toolType: "calculator",
    population: { ar: "البالغون (≥ 18 سنة)", en: "Adults (≥ 18 years)" },
    description: {
      ar: "حساب تصفية الكرياتينين (CrCl) المعتمدة في نشرات معايرة جرعات الأدوية.",
      en: "Calculates Creatinine Clearance (mL/min) used in FDA/EMA drug dosing labels.",
    },
    formulaVersion: { ar: "Cockcroft & Gault (1976)", en: "Cockcroft-Gault (1976)" },
    references: ["Cockcroft DW, Gault MH. Nephron. 1976;16(1):31-41."],
    clinicalSafetyNotes: {
      ar: "في حالات السمنة يُنصح باستخدام الوزن المعدل (Adjusted BW).",
      en: "In obesity, consider using Adjusted Body Weight for dosing calculations.",
    },
    status: "ready",
    inputs: [
      { key: "age", label: { ar: "العمر", en: "Age" }, type: "number", unit: "yr", min: 18, max: 120, required: true, patientFieldMap: "age" },
      { key: "weightKg", label: { ar: "الوزن", en: "Weight" }, type: "number", unit: "kg", min: 25, max: 350, step: 0.1, required: true, patientFieldMap: "weightKg" },
      { key: "creatinine", label: { ar: "الكرياتينين", en: "Serum Creatinine" }, type: "number", unit: "mg/dL", min: 0.1, max: 30, step: 0.01, required: true, patientFieldMap: "creatinine" },
      {
        key: "sex",
        label: { ar: "الجنس", en: "Sex" },
        type: "select",
        required: true,
        defaultValue: "male",
        patientFieldMap: "sex",
        options: [
          { value: "male", label: { ar: "ذكر", en: "Male" } },
          { value: "female", label: { ar: "أنثى", en: "Female" } },
        ],
      },
    ],
    calculate(raw) {
      const check = validateRanges(this.inputs, raw);
      if (!check.ok) return invalidResult(check.warnings[0].ar, check.warnings[0].en);
      const age = safeNum(raw.age);
      const weight = safeNum(raw.weightKg);
      const cr = safeNum(raw.creatinine);
      const isFemale = raw.sex === "female";
      let crcl = ((140 - age) * weight) / (72 * cr);
      if (isFemale) crcl *= 0.85;
      const val = safeRound(crcl, 1);
      return {
        valid: true,
        primaryValue: val,
        unit: "mL/min",
        interpretation: {
          ar: `تصفية الكرياتينين التقديرية: ${val} مل/دقيقة`,
          en: `Estimated Creatinine Clearance: ${val} mL/min`,
        },
        severity: val < 50 ? "warning" : "normal",
        warnings: [],
      };
    },
  },

  {
    id: "corrected_calcium",
    name: { ar: "تصحيح الكالسيوم حسب الألبومين", en: "Albumin-Corrected Calcium" },
    category: "universal",
    subCategory: { ar: "الشوارد والمختبر", en: "Electrolytes & Lab" },
    specialties: ["all", "endocrinology", "nephrology", "hematology_oncology"],
    toolType: "calculator",
    population: { ar: "البالغون", en: "Adults" },
    description: {
      ar: "تعديل قيمة الكالسيوم الكلي في المصل عند انخفاض أو ارتفاع الألبومين (معادلة Payne).",
      en: "Adjusts total serum calcium for abnormal serum albumin using the Payne formula.",
    },
    formulaVersion: { ar: "معادلة Payne (1973)", en: "Payne Formula (1973)" },
    references: ["Payne RB et al. Br Med J. 1973;4(5893):643-646."],
    clinicalSafetyNotes: {
      ar: "الكالسيوم المتأين (Ionized Ca) يبقى الأدق عند اضطراب الحموضة الشديد.",
      en: "Ionized calcium remains the gold standard in severe acid-base disturbances.",
    },
    status: "ready",
    inputs: [
      { key: "calcium", label: { ar: "الكالسيوم المقاس", en: "Measured Calcium" }, type: "number", unit: "mg/dL", min: 3, max: 20, step: 0.1, required: true },
      { key: "albumin", label: { ar: "ألبومين المصل", en: "Serum Albumin" }, type: "number", unit: "g/dL", min: 0.5, max: 6.5, step: 0.1, required: true, defaultValue: 4.0, patientFieldMap: "albumin" },
    ],
    calculate(raw) {
      const check = validateRanges(this.inputs, raw);
      if (!check.ok) return invalidResult(check.warnings[0].ar, check.warnings[0].en);
      const ca = safeNum(raw.calcium);
      const alb = safeNum(raw.albumin, 4.0);
      const corrCa = safeRound(ca + 0.8 * (4.0 - alb), 2);
      const isAbnormal = corrCa < 8.5 || corrCa > 10.5;
      return {
        valid: true,
        primaryValue: corrCa,
        unit: "mg/dL",
        interpretation: {
          ar: corrCa < 8.5 ? "نقص كالسيوم مصحح (< 8.5)" : corrCa > 10.5 ? "فرط كالسيوم مصحح (> 10.5)" : "كالسيوم مصحح ضمن الطبيعي (8.5–10.5)",
          en: corrCa < 8.5 ? "Corrected Hypocalcemia (< 8.5)" : corrCa > 10.5 ? "Corrected Hypercalcemia (> 10.5)" : "Normal Corrected Calcium (8.5–10.5)",
        },
        severity: isAbnormal ? "warning" : "normal",
        warnings: [],
      };
    },
  },

  {
    id: "corrected_sodium",
    name: { ar: "تصحيح الصوديوم لفرط سكر الدم", en: "Glucose-Corrected Sodium" },
    category: "universal",
    subCategory: { ar: "الشوارد والمختبر", en: "Electrolytes & Lab" },
    specialties: ["all", "endocrinology", "internal_general"],
    toolType: "calculator",
    population: { ar: "مرضى ارتفاع سكر الدم", en: "Hyperglycemic patients" },
    description: {
      ar: "حساب الصوديوم الفعلي في حالات ارتفاع الجلوكوز باستخدام معامل Katz (1.6) و Hillier (2.4).",
      en: "Calculates corrected serum sodium in hyperglycemia using Katz (1.6) and Hillier (2.4) factors.",
    },
    formulaVersion: { ar: "Katz (1973) & Hillier (1999)", en: "Katz (1973) & Hillier (1999)" },
    references: ["Katz MA. N Engl J Med. 1973;289:843-844.", "Hillier TA et al. Am J Med. 1999;106:399-403."],
    clinicalSafetyNotes: {
      ar: "عند ارتفاع الجلوكوز > 400 ملغم/ديسيلتر يُنصح باعتماد معامل 2.4 (Hillier).",
      en: "For glucose > 400 mg/dL, Hillier's 2.4 correction factor is more accurate.",
    },
    status: "ready",
    inputs: [
      { key: "sodium", label: { ar: "الصوديوم المقاس", en: "Measured Sodium" }, type: "number", unit: "mEq/L", min: 90, max: 190, step: 1, required: true, patientFieldMap: "sodium" },
      { key: "glucose", label: { ar: "سكر الدم", en: "Serum Glucose" }, type: "number", unit: "mg/dL", min: 40, max: 2000, step: 1, required: true, patientFieldMap: "glucose" },
    ],
    calculate(raw) {
      const check = validateRanges(this.inputs, raw);
      if (!check.ok) return invalidResult(check.warnings[0].ar, check.warnings[0].en);
      const na = safeNum(raw.sodium);
      const glu = safeNum(raw.glucose);
      const delta = Math.max(0, (glu - 100) / 100);
      const katz = safeRound(na + 1.6 * delta, 1);
      const hillier = safeRound(na + 2.4 * delta, 1);
      const primary = glu > 400 ? hillier : katz;
      return {
        valid: true,
        primaryValue: primary,
        unit: "mEq/L",
        secondaryResults: [
          { label: { ar: "معادلة Katz (1.6)", en: "Katz Factor (1.6)" }, value: katz, unit: "mEq/L" },
          { label: { ar: "معادلة Hillier (2.4)", en: "Hillier Factor (2.4)" }, value: hillier, unit: "mEq/L" },
        ],
        interpretation: {
          ar: `الصوديوم المصحح الموصى به: ${primary} mEq/L`,
          en: `Recommended Corrected Sodium: ${primary} mEq/L`,
        },
        severity: primary < 135 || primary > 145 ? "warning" : "normal",
        warnings: [],
      };
    },
  },

  {
    id: "anion_gap",
    name: { ar: "حاسبة الفجوة الأنيونية (Anion Gap)", en: "Serum Anion Gap" },
    category: "universal",
    subCategory: { ar: "الشوارد والمختبر", en: "Electrolytes & Lab" },
    specialties: ["all", "internal_general", "nephrology", "endocrinology"],
    toolType: "calculator",
    population: { ar: "البالغون والأطفال", en: "Adults & Pediatrics" },
    description: {
      ar: "تقييم الحماض الأيضي وتصحيح الفجوة الأنيونية حسب مستوى الألبومين (معادلة Figge).",
      en: "Evaluates metabolic acidosis and albumin-corrected anion gap (Figge equation).",
    },
    formulaVersion: { ar: "Na - (Cl + HCO3) + Figge Albumin Correction", en: "Standard & Figge Corrected AG" },
    references: ["Figge J et al. Crit Care Med. 1998;26(11):1807-1810."],
    clinicalSafetyNotes: {
      ar: "النطاق الطبيعي المرجعي التقليدي 8–12 mEq/L (قد يختلف حسب جهاز المختبر).",
      en: "Traditional reference range is 8–12 mEq/L (verify lab-specific ISE analyzer ranges).",
    },
    status: "ready",
    inputs: [
      { key: "sodium", label: { ar: "الصوديوم (Na)", en: "Sodium (Na)" }, type: "number", unit: "mEq/L", min: 90, max: 190, required: true, patientFieldMap: "sodium" },
      { key: "chloride", label: { ar: "الكلوريد (Cl)", en: "Chloride (Cl)" }, type: "number", unit: "mEq/L", min: 60, max: 150, required: true, patientFieldMap: "chloride" },
      { key: "bicarbonate", label: { ar: "البيكربونات (HCO3)", en: "Bicarbonate (HCO3)" }, type: "number", unit: "mEq/L", min: 2, max: 60, required: true, patientFieldMap: "bicarbonate" },
      { key: "albumin", label: { ar: "الألبومين (اختياري)", en: "Albumin (Optional)" }, type: "number", unit: "g/dL", min: 0.5, max: 6.5, step: 0.1, defaultValue: 4.0, patientFieldMap: "albumin" },
    ],
    calculate(raw) {
      const check = validateRanges(this.inputs, raw);
      if (!check.ok) return invalidResult(check.warnings[0].ar, check.warnings[0].en);
      const na = safeNum(raw.sodium);
      const cl = safeNum(raw.chloride);
      const hco3 = safeNum(raw.bicarbonate);
      const alb = safeNum(raw.albumin, 4.0);
      const ag = safeRound(na - (cl + hco3), 1);
      const corrAg = safeRound(ag + 2.5 * (4.0 - alb), 1);
      return {
        valid: true,
        primaryValue: ag,
        unit: "mEq/L",
        secondaryResults: [
          { label: { ar: "الفجوة المصححة للألبومين", en: "Albumin-Corrected AG" }, value: corrAg, unit: "mEq/L" },
        ],
        interpretation: {
          ar: corrAg > 12 ? "فجوة أنيونية مرتفعة (> 12 mEq/L)" : "فجوة أنيونية ضمن الطبيعي (≤ 12 mEq/L)",
          en: corrAg > 12 ? "Elevated Anion Gap (> 12 mEq/L)" : "Normal Anion Gap (≤ 12 mEq/L)",
        },
        severity: corrAg > 12 ? "danger" : "normal",
        warnings: [],
      };
    },
  },

  {
    id: "hba1c_to_eag",
    name: { ar: "تحويل السكر التراكمي إلى معدل السكر (HbA1c → eAG)", en: "HbA1c to Estimated Average Glucose" },
    category: "universal",
    subCategory: { ar: "السكري والغدد", en: "Diabetes & Endocrinology" },
    specialties: ["all", "endocrinology", "family_medicine", "internal_general"],
    toolType: "calculator",
    population: { ar: "مرضى السكري والبالغون", en: "Patients with Diabetes & Adults" },
    description: {
      ar: "ترجمة نسبة HbA1c إلى متوسط جلوكوز الدم اليومي بالوحدات التقليدية (mg/dL) والدولية (mmol/L).",
      en: "Converts HbA1c percentage into estimated average glucose (eAG) via the ADAG formula.",
    },
    formulaVersion: { ar: "معادلة ADAG — Nathan et al. (2008)", en: "ADAG Equation (2008)" },
    references: ["Nathan DM et al. Diabetes Care. 2008;31(8):1473-1478."],
    clinicalSafetyNotes: {
      ar: "تتأثر دقة HbA1c باعتلالات الهيموغلوبين أو فقر الدم الانحلالي أو النقل الدموي الحديث.",
      en: "HbA1c accuracy may be affected by hemoglobinopathies, hemolysis, or recent transfusion.",
    },
    status: "ready",
    inputs: [
      { key: "hba1c", label: { ar: "السكر التراكمي (HbA1c)", en: "HbA1c" }, type: "number", unit: "%", min: 3.5, max: 20, step: 0.1, required: true, patientFieldMap: "hba1c" },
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
        unit: "mg/dL",
        secondaryResults: [
          { label: { ar: "بالوحدة الدولية", en: "SI Units" }, value: eagMmol, unit: "mmol/L" },
        ],
        interpretation: {
          ar: a1c < 5.7 ? "طبيعي (< 5.7%)" : a1c < 6.5 ? "مرحلة ما قبل السكري (5.7–6.4%)" : a1c <= 7.0 ? "سكري مسيطر عليه جيداً (≤ 7.0%)" : "سكري يحتاج مراجعة الخطة العلاجية (> 7.0%)",
          en: a1c < 5.7 ? "Normal (< 5.7%)" : a1c < 6.5 ? "Prediabetes (5.7–6.4%)" : a1c <= 7.0 ? "Well-controlled Diabetes (≤ 7.0%)" : "Suboptimal Glycemic Control (> 7.0%)",
        },
        severity: a1c >= 6.5 ? (a1c > 8 ? "danger" : "warning") : "normal",
        warnings: [],
      };
    },
  },

  {
    id: "ldl_calculator",
    name: { ar: "حاسبة الكوليسترول الضار (LDL — Friedewald)", en: "LDL Cholesterol Calculator (Friedewald)" },
    category: "universal",
    subCategory: { ar: "الدهون والقلبية", en: "Lipids & Cardiology" },
    specialties: ["all", "cardiology", "endocrinology", "internal_general", "family_medicine"],
    toolType: "calculator",
    population: { ar: "البالغون (الدهون الثلاثية < 400 mg/dL)", en: "Adults (Triglycerides < 400 mg/dL)" },
    description: {
      ar: "حساب LDL-C والكوليسترول غير الحميد (Non-HDL-C) من فحص الدهون.",
      en: "Calculates LDL-C and Non-HDL-C from standard fasting/non-fasting lipid panel.",
    },
    formulaVersion: { ar: "معادلة Friedewald (1972)", en: "Friedewald Equation (1972)" },
    references: ["Friedewald WT et al. Clin Chem. 1972;18(6):499-502."],
    clinicalSafetyNotes: {
      ar: "لا تصلح معادلة Friedewald عندما تكون الدهون الثلاثية ≥ 400 ملغم/ديسيلتر؛ يُطلب قياس LDL المباشر.",
      en: "Invalid when Triglycerides ≥ 400 mg/dL; order direct LDL assay instead.",
    },
    status: "ready",
    inputs: [
      { key: "totalCholesterol", label: { ar: "الكوليسترول الكلي (TC)", en: "Total Cholesterol" }, type: "number", unit: "mg/dL", min: 50, max: 1000, required: true, patientFieldMap: "totalCholesterol" },
      { key: "hdl", label: { ar: "الكوليسترول الحميد (HDL)", en: "HDL Cholesterol" }, type: "number", unit: "mg/dL", min: 5, max: 200, required: true, patientFieldMap: "hdl" },
      { key: "triglycerides", label: { ar: "الدهون الثلاثية (TG)", en: "Triglycerides" }, type: "number", unit: "mg/dL", min: 10, max: 3000, required: true, patientFieldMap: "triglycerides" },
    ],
    calculate(raw) {
      const check = validateRanges(this.inputs, raw);
      if (!check.ok) return invalidResult(check.warnings[0].ar, check.warnings[0].en);
      const tc = safeNum(raw.totalCholesterol);
      const hdl = safeNum(raw.hdl);
      const tg = safeNum(raw.triglycerides);
      const nonHdl = Math.round(tc - hdl);

      if (tg >= 400) {
        return {
          valid: false,
          primaryValue: "غير صالح (TG ≥ 400)",
          secondaryResults: [
            { label: { ar: "Non-HDL Cholesterol", en: "Non-HDL Cholesterol" }, value: nonHdl, unit: "mg/dL" },
          ],
          interpretation: {
            ar: "الدهون الثلاثية ≥ 400 mg/dL — معادلة Friedewald غير دقيقة، يرجى اعتماد Non-HDL أو القياس المباشر.",
            en: "Triglycerides ≥ 400 mg/dL — Friedewald formula invalid; use Non-HDL or direct LDL.",
          },
          severity: "warning",
          warnings: [{ ar: "تجاوزت الدهون الثلاثية 400 mg/dL.", en: "Triglycerides exceed 400 mg/dL." }],
        };
      }

      const ldl = Math.max(0, Math.round(tc - hdl - tg / 5));
      return {
        valid: true,
        primaryValue: ldl,
        unit: "mg/dL",
        secondaryResults: [
          { label: { ar: "الكوليسترول غير الحميد (Non-HDL)", en: "Non-HDL-C" }, value: nonHdl, unit: "mg/dL" },
        ],
        interpretation: {
          ar: ldl < 100 ? "مستوى مثالي (< 100 mg/dL)" : ldl < 130 ? "فوق المثالي (100–129 mg/dL)" : ldl < 160 ? "حدّي مرتفع (130–159 mg/dL)" : "مرتفع (≥ 160 mg/dL)",
          en: ldl < 100 ? "Optimal (< 100 mg/dL)" : ldl < 130 ? "Near Optimal (100–129 mg/dL)" : ldl < 160 ? "Borderline High (130–159 mg/dL)" : "High (≥ 160 mg/dL)",
        },
        severity: ldl >= 160 ? "danger" : ldl >= 130 ? "warning" : "normal",
        warnings: [],
      };
    },
  },

  {
    id: "map_pulse_pressure",
    name: { ar: "الضغط الشرياني الوسطي وضغط النبض (MAP & PP)", en: "Mean Arterial Pressure & Pulse Pressure" },
    category: "universal",
    subCategory: { ar: "العلامات الحيوية", en: "Vital Signs" },
    specialties: ["all", "cardiology", "nephrology", "internal_general"],
    toolType: "calculator",
    population: { ar: "البالغون والأطفال", en: "Adults & Pediatrics" },
    description: {
      ar: "حساب متوسط الضغط الشرياني (MAP) وضغط النبض (Pulse Pressure) من قراءة ضغط الدم.",
      en: "Calculates Mean Arterial Pressure (MAP) and Pulse Pressure (SBP - DBP).",
    },
    formulaVersion: { ar: "MAP = DBP + 1/3(SBP - DBP)", en: "Standard Hemodynamic Formula" },
    references: ["ACC/AHA High Blood Pressure Clinical Practice Guideline."],
    clinicalSafetyNotes: {
      ar: "القيمة الطبيعية لـ MAP تتراوح بين 70 و 100 mmHg.",
      en: "Normal adult MAP range is approximately 70–100 mmHg.",
    },
    status: "ready",
    inputs: [
      { key: "sbp", label: { ar: "الضغط الانقباضي (SBP)", en: "Systolic BP" }, type: "number", unit: "mmHg", min: 50, max: 300, required: true, patientFieldMap: "sbp" },
      { key: "dbp", label: { ar: "الضغط الانبساطي (DBP)", en: "Diastolic BP" }, type: "number", unit: "mmHg", min: 25, max: 200, required: true, patientFieldMap: "dbp" },
    ],
    calculate(raw) {
      const check = validateRanges(this.inputs, raw);
      if (!check.ok) return invalidResult(check.warnings[0].ar, check.warnings[0].en);
      const sbp = safeNum(raw.sbp);
      const dbp = safeNum(raw.dbp);
      if (sbp <= dbp) {
        return invalidResult("الضغط الانقباضي يجب أن يكون أكبر من الانبساطي.", "Systolic BP must exceed Diastolic BP.");
      }
      const pp = Math.round(sbp - dbp);
      const map = Math.round(dbp + pp / 3);
      return {
        valid: true,
        primaryValue: map,
        unit: "mmHg (MAP)",
        secondaryResults: [
          { label: { ar: "ضغط النبض (Pulse Pressure)", en: "Pulse Pressure" }, value: pp, unit: "mmHg" },
        ],
        interpretation: {
          ar: `MAP = ${map} mmHg | ضغط النبض = ${pp} mmHg ${pp > 60 ? "(ضغط نبض متسع)" : ""}`,
          en: `MAP = ${map} mmHg | Pulse Pressure = ${pp} mmHg ${pp > 60 ? "(Wide pulse pressure)" : ""}`,
        },
        severity: map < 65 || map > 110 ? "warning" : "normal",
        warnings: [],
      };
    },
  },

  {
    id: "smoking_pack_years",
    name: { ar: "حاسبة مؤشر التدخين (Pack-Years)", en: "Smoking Pack-Year Calculator" },
    category: "universal",
    subCategory: { ar: "الصحة الوقائية", en: "Preventive Medicine" },
    specialties: ["all", "pulmonology", "cardiology", "family_medicine"],
    toolType: "calculator",
    population: { ar: "المدخنون الحاليون والسابقون", en: "Current & Former Smokers" },
    description: {
      ar: "حساب العبء التراكمي للتدخين وتحديد الأهلية لفحص الكشف المبكر عن سرطان الرئة (LDCT).",
      en: "Quantifies cumulative tobacco exposure and checks USPSTF lung cancer screening eligibility.",
    },
    formulaVersion: { ar: "(Cigarettes/day ÷ 20) × Years", en: "Standard Pack-Year Formula" },
    references: ["USPSTF Lung Cancer Screening Recommendation Statement (2021)."],
    clinicalSafetyNotes: {
      ar: "توصي USPSTF بفحص LDCT السنوي للبالغين بعمر 50–80 سنة ممن لديهم ≥ 20 Pack-Years.",
      en: "USPSTF recommends annual LDCT screening for adults aged 50–80 with ≥ 20 pack-years.",
    },
    status: "ready",
    inputs: [
      { key: "cigsPerDay", label: { ar: "عدد السجائر يومياً", en: "Cigarettes per Day" }, type: "number", unit: "cig/day", min: 1, max: 120, required: true },
      { key: "yearsSmoked", label: { ar: "عدد سنوات التدخين", en: "Years Smoked" }, type: "number", unit: "years", min: 0.5, max: 80, step: 0.5, required: true },
    ],
    calculate(raw) {
      const check = validateRanges(this.inputs, raw);
      if (!check.ok) return invalidResult(check.warnings[0].ar, check.warnings[0].en);
      const packYears = safeRound((safeNum(raw.cigsPerDay) / 20) * safeNum(raw.yearsSmoked), 1);
      return {
        valid: true,
        primaryValue: packYears,
        unit: "pack-years",
        interpretation: {
          ar: packYears >= 20 ? "عبء تدخين مرتفع (≥ 20 pack-years) — مؤهل لتقييم فحص LDCT إذا كان العمر 50–80." : "أقل من عتبة 20 pack-years.",
          en: packYears >= 20 ? "High exposure (≥ 20 pack-years) — evaluate for LDCT screening if aged 50–80." : "Below 20 pack-year threshold.",
        },
        severity: packYears >= 20 ? "warning" : "info",
        warnings: [],
      };
    },
  },

  {
    id: "pediatric_drug_dose",
    name: { ar: "حاسبة جرعات الأدوية للأطفال (الشراب والمعلق)", en: "Pediatric Weight-Based Drug Dosing" },
    category: "universal",
    subCategory: { ar: "معايرة الجرعات", en: "Medication Dosing" },
    specialties: ["all", "pediatrics_general", "neonatology", "ent", "pediatric_dentistry"],
    toolType: "dosing",
    population: { ar: "الأطفال والرضع", en: "Infants & Children" },
    description: {
      ar: "تحويل الجرعة اليومية المعتمدة على الوزن (mg/kg/day) إلى جرعة مفردة بالمليلتر (mL) مع سقف أمان البالغين.",
      en: "Converts weight-based mg/kg/day dosing into single liquid dose (mL) with adult max-dose capping.",
    },
    formulaVersion: { ar: "Weight-Based Pediatric Suspension Dosing", en: "Standard Pediatric mg/kg Dosing" },
    references: ["BNF for Children (BNFC)", "Lexicomp Pediatric & Neonatal Dosage Handbook"],
    clinicalSafetyNotes: {
      ar: "تحقق دائماً من الحد الأقصى اليومي للبالغين، ووظائف الكلى، وتاريخ التحسس الدوائي قبل وصف الدواء.",
      en: "Always verify adult maximum daily dose ceiling, renal function, and drug allergies prior to prescribing.",
    },
    status: "ready",
    inputs: [
      { key: "weightKg", label: { ar: "وزن الطفل", en: "Child Weight" }, type: "number", unit: "kg", min: 1, max: 120, step: 0.1, required: true, patientFieldMap: "weightKg" },
      { key: "doseMgPerKgPerDay", label: { ar: "الجرعة اليومية", en: "Daily Dose" }, type: "number", unit: "mg/kg/day", min: 0.1, max: 300, step: 0.5, required: true },
      { key: "concentrationMgPer5Ml", label: { ar: "تركيز الشراب (ملغم لكل 5 مل)", en: "Concentration (mg per 5 mL)" }, type: "number", unit: "mg/5mL", min: 1, max: 2000, required: true, defaultValue: 250 },
      {
        key: "dosesPerDay",
        label: { ar: "عدد الجرعات باليوم", en: "Doses per Day" },
        type: "select",
        required: true,
        defaultValue: "3",
        options: [
          { value: "1", label: { ar: "مرة واحدة يومياً (OD)", en: "Once daily (1x)" } },
          { value: "2", label: { ar: "مرتان يومياً (BID)", en: "Twice daily (2x)" } },
          { value: "3", label: { ar: "3 مرات يومياً (TID)", en: "Three times daily (3x)" } },
          { value: "4", label: { ar: "4 مرات يومياً (QID)", en: "Four times daily (4x)" } },
        ],
      },
      { key: "maxDailyAdultMg", label: { ar: "الحد الأقصى اليومي (اختياري)", en: "Max Daily Cap (Optional)" }, type: "number", unit: "mg/day", min: 1, max: 10000 },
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
        unit: "mL / جرعة",
        secondaryResults: [
          { label: { ar: "إجمالي الجرعة اليومية", en: "Total Daily Dose" }, value: res.dailyTotalMg, unit: "mg/day" },
        ],
        interpretation: {
          ar: `يُعطى ${res.singleDoseMl} مل لكل جرعة (${safeNum(raw.dosesPerDay, 3)} مرات يومياً).`,
          en: `Administer ${res.singleDoseMl} mL per dose (${safeNum(raw.dosesPerDay, 3)}x daily).`,
        },
        severity: warnings.length > 0 ? "danger" : "normal",
        warnings,
      };
    },
  },

  {
    id: "unit_converter",
    name: { ar: "محوّل الوحدات الطبية والمختبرية", en: "Clinical Laboratory Unit Converter" },
    category: "universal",
    subCategory: { ar: "أدوات مساعدة", en: "Clinical Utilities" },
    specialties: ["all"],
    toolType: "calculator",
    population: { ar: "جميع المرضى", en: "All patients" },
    description: {
      ar: "تحويل فوري ودقيق بين الوحدات التقليدية (US) والوحدات الدولية (SI) للتحاليل الشائعة.",
      en: "Converts common laboratory values between Conventional (US) and SI units.",
    },
    formulaVersion: { ar: "AMA / IFCC Standard Conversion Factors", en: "AMA / IFCC Conversion Factors" },
    references: ["AMA Manual of Style: SI Conversion Table."],
    clinicalSafetyNotes: {
      ar: "تأكد دائماً من وحدة القياس المطبوعة في ورقة المختبر قبل التحويل.",
      en: "Always verify the unit printed on the patient's lab report prior to conversion.",
    },
    status: "ready",
    inputs: [
      {
        key: "analyte",
        label: { ar: "التحليل / القياس", en: "Analyte / Measurement" },
        type: "select",
        required: true,
        defaultValue: "glucose_mg_to_mmol",
        options: [
          { value: "glucose_mg_to_mmol", label: { ar: "الجلوكوز: mg/dL → mmol/L", en: "Glucose: mg/dL → mmol/L" } },
          { value: "glucose_mmol_to_mg", label: { ar: "الجلوكوز: mmol/L → mg/dL", en: "Glucose: mmol/L → mg/dL" } },
          { value: "creatinine_mg_to_umol", label: { ar: "الكرياتينين: mg/dL → µmol/L", en: "Creatinine: mg/dL → µmol/L" } },
          { value: "creatinine_umol_to_mg", label: { ar: "الكرياتينين: µmol/L → mg/dL", en: "Creatinine: µmol/L → mg/dL" } },
          { value: "chol_mg_to_mmol", label: { ar: "الكوليسترول: mg/dL → mmol/L", en: "Cholesterol: mg/dL → mmol/L" } },
          { value: "tg_mg_to_mmol", label: { ar: "الدهون الثلاثية: mg/dL → mmol/L", en: "Triglycerides: mg/dL → mmol/L" } },
          { value: "hba1c_pct_to_ifcc", label: { ar: "HbA1c: % (NGSP) → mmol/mol (IFCC)", en: "HbA1c: % → mmol/mol (IFCC)" } },
        ],
      },
      { key: "value", label: { ar: "القيمة", en: "Value" }, type: "number", min: 0.01, max: 10000, step: 0.01, required: true },
    ],
    calculate(raw) {
      const check = validateRanges(this.inputs, raw);
      if (!check.ok) return invalidResult(check.warnings[0].ar, check.warnings[0].en);
      const v = safeNum(raw.value);
      const type = String(raw.analyte || "glucose_mg_to_mmol");
      let out = 0;
      let unit = "";

      switch (type) {
        case "glucose_mg_to_mmol":
          out = safeRound(v * 0.0555, 2);
          unit = "mmol/L";
          break;
        case "glucose_mmol_to_mg":
          out = Math.round(v * 18.018);
          unit = "mg/dL";
          break;
        case "creatinine_mg_to_umol":
          out = safeRound(v * 88.4, 1);
          unit = "µmol/L";
          break;
        case "creatinine_umol_to_mg":
          out = safeRound(v / 88.4, 2);
          unit = "mg/dL";
          break;
        case "chol_mg_to_mmol":
          out = safeRound(v * 0.02586, 2);
          unit = "mmol/L";
          break;
        case "tg_mg_to_mmol":
          out = safeRound(v * 0.01129, 2);
          unit = "mmol/L";
          break;
        case "hba1c_pct_to_ifcc":
          out = Math.round((v - 2.15) * 10.929);
          unit = "mmol/mol";
          break;
        default:
          out = v;
      }

      return {
        valid: true,
        primaryValue: out,
        unit,
        interpretation: { ar: `القيمة المحولة: ${out} ${unit}`, en: `Converted value: ${out} ${unit}` },
        severity: "info",
        warnings: [],
      };
    },
  },

  {
    id: "pregnancy_edd_ga",
    name: { ar: "حاسبة العمر الحملي وموعد الولادة (EDD & GA)", en: "Pregnancy Due Date & Gestational Age" },
    category: "universal",
    subCategory: { ar: "النسائية والتوليد", en: "Obstetrics" },
    specialties: ["all", "obgyn_general", "maternal_fetal", "family_medicine"],
    toolType: "calculator",
    population: { ar: "الحوامل", en: "Pregnant Patients" },
    description: {
      ar: "حساب عمر الحمل الحالي بالأسابيع والأيام والثلث الحملي وموعد الولادة المتوقع (قاعدة Naegele).",
      en: "Calculates current gestational age, trimester, and Estimated Due Date via Naegele's Rule.",
    },
    formulaVersion: { ar: "قاعدة Naegele (LMP + 280 يوماً)", en: "Naegele's Rule (ACOG)" },
    references: ["ACOG Committee Opinion No. 700: Methods for Estimating the Due Date."],
    clinicalSafetyNotes: {
      ar: "يُعتمد سونار الثلث الأول (CRL) لتعديل الموعد إذا تجاوز الفرق 5–7 أيام.",
      en: "First-trimester ultrasound (CRL) supersedes LMP dating if discrepancy exceeds 5–7 days.",
    },
    status: "ready",
    inputs: [
      { key: "lmpDate", label: { ar: "تاريخ أول يوم في آخر دورة (LMP)", en: "Last Menstrual Period (LMP)" }, type: "date", required: true, patientFieldMap: "lmpDate" },
      { key: "cycleDays", label: { ar: "طول الدورة الشهرية (أيام)", en: "Cycle Length (days)" }, type: "number", unit: "days", min: 21, max: 45, defaultValue: 28 },
    ],
    calculate(raw) {
      const lmpStr = String(raw.lmpDate || "");
      const base = calculatePregnancyDates(lmpStr);
      if (!base) {
        return invalidResult("يرجى إدخال تاريخ صحيح لآخر دورة شهرية.", "Please enter a valid LMP date.");
      }
      const cycleAdjust = safeNum(raw.cycleDays, 28) - 28;
      const adjustedLmp = new Date(lmpStr);
      adjustedLmp.setDate(adjustedLmp.getDate() + cycleAdjust);
      const adjusted = calculatePregnancyDates(adjustedLmp.toISOString().split("T")[0]) ?? base;

      return {
        valid: true,
        primaryValue: `${adjusted.weeks}w + ${adjusted.days}d`,
        unit: adjusted.trimester,
        secondaryResults: [
          { label: { ar: "موعد الولادة المتوقع (EDD)", en: "Estimated Due Date" }, value: adjusted.eddFormatted },
        ],
        interpretation: {
          ar: `العمر الحملي: ${adjusted.weeks} أسبوع و ${adjusted.days} يوم (${adjusted.trimester}) — الولادة المتوقعة: ${adjusted.eddFormatted}`,
          en: `Gestational Age: ${adjusted.weeks}w ${adjusted.days}d — EDD: ${adjusted.eddFormatted}`,
        },
        severity: adjusted.weeks >= 41 ? "warning" : "normal",
        warnings: [],
      };
    },
  },

  {
    id: "water_requirements",
    name: { ar: "حاسبة الاحتياج اليومي للسوائل (Holliday-Segar & Adult)", en: "Daily Fluid & Water Requirements" },
    category: "universal",
    subCategory: { ar: "التوازن السوائلي", en: "Fluid Balance" },
    specialties: ["all", "pediatrics_general", "internal_general", "nephrology"],
    toolType: "calculator",
    population: { ar: "الأطفال والبالغون", en: "Pediatrics & Adults" },
    description: {
      ar: "حساب السوائل اليومية الصيانية للأطفال (قاعدة Holliday-Segar 100/50/20) وللبالغين (30–35 مل/كغم).",
      en: "Calculates daily maintenance fluids via Holliday-Segar (pediatrics) and 30–35 mL/kg (adults).",
    },
    formulaVersion: { ar: "Holliday-Segar (1957)", en: "Holliday-Segar Formula (1957)" },
    references: ["Holliday MA, Segar WE. Pediatrics. 1957;19(5):823-832."],
    clinicalSafetyNotes: {
      ar: "تُقلّل السوائل في حالات قصور القلب أو الفشل الكلوي المتقدم.",
      en: "Restrict fluids in decompensated heart failure or oliguric renal failure.",
    },
    status: "ready",
    inputs: [
      { key: "weightKg", label: { ar: "الوزن", en: "Weight" }, type: "number", unit: "kg", min: 2, max: 250, step: 0.5, required: true, patientFieldMap: "weightKg" },
      { key: "age", label: { ar: "العمر (سنوات)", en: "Age (years)" }, type: "number", unit: "yr", min: 0, max: 110, defaultValue: 30, patientFieldMap: "age" },
    ],
    calculate(raw) {
      const check = validateRanges(this.inputs, raw);
      if (!check.ok) return invalidResult(check.warnings[0].ar, check.warnings[0].en);
      const w = safeNum(raw.weightKg);
      const age = safeNum(raw.age, 30);

      let dailyMl = 0;
      if (age < 18) {
        if (w <= 10) dailyMl = w * 100;
        else if (w <= 20) dailyMl = 1000 + (w - 10) * 50;
        else dailyMl = 1500 + (w - 20) * 20;
      } else {
        dailyMl = w * 32.5;
      }

      const roundedMl = Math.round(dailyMl);
      const hourlyMl = Math.round(dailyMl / 24);
      return {
        valid: true,
        primaryValue: roundedMl,
        unit: "mL/day",
        secondaryResults: [
          { label: { ar: "المعدل بالساعة", en: "Hourly Rate" }, value: hourlyMl, unit: "mL/hr" },
          { label: { ar: "باللتر يومياً", en: "Liters/day" }, value: safeRound(dailyMl / 1000, 2), unit: "L" },
        ],
        interpretation: {
          ar: `الاحتياج اليومي المقدر: ${roundedMl} مل/يوم (${safeRound(dailyMl / 1000, 2)} لتر).`,
          en: `Estimated daily requirement: ${roundedMl} mL/day (${safeRound(dailyMl / 1000, 2)} L).`,
        },
        severity: "info",
        warnings: [],
      };
    },
  },

  // --------------------------------------------------------------------------
  // الفئة الثانية: حاسبات الاختصاصات الطبية (Specialty-Specific Calculators)
  // --------------------------------------------------------------------------
  {
    id: "cha2ds2_vasc",
    name: { ar: "مقياس خطورة الجلطة للرجفان الأذيني (CHA₂DS₂-VASc)", en: "CHA₂DS₂-VASc Stroke Risk Score" },
    category: "specialty",
    subCategory: { ar: "أمراض القلب والشرايين", en: "Cardiology" },
    specialties: ["cardiology", "internal_general", "neurology"],
    toolType: "risk_score",
    population: { ar: "مرضى الرجفان الأذيني غير الصمامي", en: "Non-valvular Atrial Fibrillation" },
    description: {
      ar: "تقدير الخطورة السنوية للسكتة الدماغية وتحديد الحاجة لمضادات التخثر الفموية (ESC/AHA).",
      en: "Estimates annual thromboembolic stroke risk in AF to guide oral anticoagulation.",
    },
    formulaVersion: { ar: "Lip et al. (2010) / ESC AF Guidelines", en: "Lip et al. (2010) / ESC Guidelines" },
    references: ["Lip GY et al. Chest. 2010;137(2):263-272."],
    clinicalSafetyNotes: {
      ar: "مؤشر تقييم خطورة وليس تشخيصاً؛ يوازن مع مقياس النزف HAS-BLED.",
      en: "Risk stratification score; balance anticoagulation benefit against HAS-BLED bleeding risk.",
    },
    status: "ready",
    inputs: [
      { key: "chf", label: { ar: "قصور القلب الاحتقاني (CHF)", en: "Congestive Heart Failure" }, type: "boolean", defaultValue: false },
      { key: "htn", label: { ar: "ارتفاع ضغط الدم", en: "Hypertension" }, type: "boolean", defaultValue: false },
      { key: "age", label: { ar: "العمر", en: "Age" }, type: "number", unit: "yr", min: 18, max: 120, required: true, patientFieldMap: "age" },
      { key: "diabetes", label: { ar: "داء السكري", en: "Diabetes Mellitus" }, type: "boolean", defaultValue: false },
      { key: "strokeTia", label: { ar: "سكتة دماغية أو TIA سابقة (+2)", en: "Prior Stroke / TIA (+2)" }, type: "boolean", defaultValue: false },
      { key: "vascular", label: { ar: "مرض وعائي / احتشاء سابق", en: "Vascular Disease (MI/PAD)" }, type: "boolean", defaultValue: false },
      {
        key: "sex",
        label: { ar: "الجنس", en: "Sex" },
        type: "select",
        defaultValue: "male",
        patientFieldMap: "sex",
        options: [
          { value: "male", label: { ar: "ذكر (0)", en: "Male (0)" } },
          { value: "female", label: { ar: "أنثى (+1)", en: "Female (+1)" } },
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
      if (raw.sex === "female") score += 1;

      const isFemale = raw.sex === "female";
      const anticoagIndicated = (!isFemale && score >= 2) || (isFemale && score >= 3);
      return {
        valid: true,
        primaryValue: score,
        unit: "/ 9 نقاط",
        interpretation: {
          ar: anticoagIndicated ? "خطورة مرتفعة — يُوصى بمضاد تخثر فموي (OAC)" : "خطورة منخفضة / حدّية — يُقيّم سريرياً",
          en: anticoagIndicated ? "High Stroke Risk — Oral Anticoagulation Recommended" : "Low/Borderline Risk — Individualize",
        },
        severity: anticoagIndicated ? "danger" : "normal",
        warnings: [],
      };
    },
  },

  {
    id: "has_bled",
    name: { ar: "مقياس خطورة النزف (HAS-BLED)", en: "HAS-BLED Bleeding Risk Score" },
    category: "specialty",
    subCategory: { ar: "أمراض القلب والشرايين", en: "Cardiology" },
    specialties: ["cardiology", "internal_general"],
    toolType: "risk_score",
    population: { ar: "المرضى المرشحون لمضادات التخثر", en: "Patients on Oral Anticoagulation" },
    description: {
      ar: "تحديد عوامل خطورة النزف القابلة للتعديل عند وصف مميعات الدم.",
      en: "Identifies modifiable bleeding risk factors in patients starting or taking anticoagulants.",
    },
    formulaVersion: { ar: "Pisters et al. (2010)", en: "Pisters et al. (2010)" },
    references: ["Pisters R et al. Chest. 2010;138(5):1093-1100."],
    clinicalSafetyNotes: {
      ar: "الدرجة ≥ 3 تعني متابعة أدق وتصحيح عوامل النزف، ولا تمنع مضاد التخثر بحد ذاتها.",
      en: "Score ≥ 3 flags need for closer follow-up and risk-factor modification, not automatic OAC withholding.",
    },
    status: "ready",
    inputs: [
      { key: "htnUncontrolled", label: { ar: "ضغط غير مسيطر عليه (SBP > 160)", en: "Uncontrolled HTN (SBP > 160)" }, type: "boolean", defaultValue: false },
      { key: "abnormalRenal", label: { ar: "قصور كلوي مزمن", en: "Abnormal Renal Function" }, type: "boolean", defaultValue: false },
      { key: "abnormalLiver", label: { ar: "قصور كبدي مزمن", en: "Abnormal Liver Function" }, type: "boolean", defaultValue: false },
      { key: "stroke", label: { ar: "سكتة دماغية سابقة", en: "Prior Stroke" }, type: "boolean", defaultValue: false },
      { key: "bleeding", label: { ar: "تاريخ نزف سابق", en: "Prior Bleeding History" }, type: "boolean", defaultValue: false },
      { key: "labileInr", label: { ar: "تذبذب INR (لمستخدمي الوارفارين)", en: "Labile INR" }, type: "boolean", defaultValue: false },
      { key: "elderly", label: { ar: "العمر > 65 سنة", en: "Age > 65 years" }, type: "boolean", defaultValue: false },
      { key: "drugs", label: { ar: "أدوية مساعدة (NSAIDs / أسبرين)", en: "Antiplatelets / NSAIDs" }, type: "boolean", defaultValue: false },
      { key: "alcohol", label: { ar: "تعاطي الكحول", en: "Alcohol Use" }, type: "boolean", defaultValue: false },
    ],
    calculate(raw) {
      const keys = ["htnUncontrolled", "abnormalRenal", "abnormalLiver", "stroke", "bleeding", "labileInr", "elderly", "drugs", "alcohol"];
      const score = keys.reduce((acc, k) => acc + (safeBool(raw[k]) ? 1 : 0), 0);
      return {
        valid: true,
        primaryValue: score,
        unit: "/ 9 نقاط",
        interpretation: {
          ar: score >= 3 ? "خطورة نزف مرتفعة (≥ 3) — عالج العوامل القابلة للتعديل وراقب المريض." : "خطورة نزف منخفضة إلى متوسطة (< 3).",
          en: score >= 3 ? "High Bleeding Risk (≥ 3) — Address modifiable risk factors." : "Low-to-Moderate Bleeding Risk (< 3).",
        },
        severity: score >= 3 ? "warning" : "normal",
        warnings: [],
      };
    },
  },

  {
    id: "qtc_calculator",
    name: { ar: "حاسبة فترة QT المصححة (QTc — Bazett & Fridericia)", en: "Corrected QT Interval (QTc)" },
    category: "specialty",
    subCategory: { ar: "أمراض القلب والشرايين", en: "Cardiology" },
    specialties: ["cardiology", "psychiatry", "internal_general"],
    toolType: "calculator",
    population: { ar: "البالغون والأطفال (تخطيط القلب ECG)", en: "Adults & Pediatrics (ECG)" },
    description: {
      ar: "تصحيح فترة QT حسب معدل ضربات القلب لتقييم أمان الأدوية المطيلة لـ QT.",
      en: "Corrects ECG QT interval for heart rate via Bazett and Fridericia formulas.",
    },
    formulaVersion: { ar: "Bazett (1920) & Fridericia (1920)", en: "Bazett & Fridericia Formulas" },
    references: ["AHA/ACCF/HRS Recommendations for the Standardization and Interpretation of the ECG."],
    clinicalSafetyNotes: {
      ar: "تُفضّل معادلة Fridericia عند تسرّع أو تباطؤ القلب (HR > 100 أو < 60).",
      en: "Fridericia formula is preferred when HR > 100 bpm or < 60 bpm.",
    },
    status: "ready",
    inputs: [
      { key: "qtMs", label: { ar: "فترة QT المقاسة", en: "Measured QT" }, type: "number", unit: "ms", min: 200, max: 800, required: true },
      { key: "hr", label: { ar: "معدل النبض (HR)", en: "Heart Rate" }, type: "number", unit: "bpm", min: 30, max: 220, required: true, patientFieldMap: "hr" },
    ],
    calculate(raw) {
      const check = validateRanges(this.inputs, raw);
      if (!check.ok) return invalidResult(check.warnings[0].ar, check.warnings[0].en);
      const qt = safeNum(raw.qtMs);
      const hr = safeNum(raw.hr);
      const rr = 60 / hr;
      const bazett = Math.round(qt / Math.sqrt(rr));
      const fridericia = Math.round(qt / Math.cbrt(rr));
      const primary = hr > 100 || hr < 60 ? fridericia : bazett;
      return {
        valid: true,
        primaryValue: primary,
        unit: "ms",
        secondaryResults: [
          { label: { ar: "معادلة Bazett", en: "Bazett QTc" }, value: bazett, unit: "ms" },
          { label: { ar: "معادلة Fridericia", en: "Fridericia QTc" }, value: fridericia, unit: "ms" },
        ],
        interpretation: {
          ar: primary >= 500 ? "استطالة خطيرة في QTc (≥ 500 ms)" : primary >= 460 ? "استطالة حدّية في QTc (460–499 ms)" : "QTc ضمن الطبيعي (< 460 ms)",
          en: primary >= 500 ? "Marked QTc Prolongation (≥ 500 ms)" : primary >= 460 ? "Borderline QTc Prolongation (460–499 ms)" : "Normal QTc (< 460 ms)",
        },
        severity: primary >= 500 ? "danger" : primary >= 460 ? "warning" : "normal",
        warnings: [],
      };
    },
  },

  {
    id: "homa_ir_b",
    name: { ar: "مؤشر مقاومة الإنسولين ووظيفة بيتا (HOMA-IR & HOMA-B)", en: "HOMA-IR & HOMA-B Calculator" },
    category: "specialty",
    subCategory: { ar: "الغدد الصماء والسكري", en: "Endocrinology & Diabetes" },
    specialties: ["endocrinology", "internal_general", "family_medicine", "ivf_infertility"],
    toolType: "calculator",
    population: { ar: "البالغون (صيام 8–12 ساعة)", en: "Adults (8–12h fasting)" },
    description: {
      ar: "تقييم مقاومة الإنسولين وكفاءة إفراز خلايا بيتا البنكرياسية من السكر والإنسولين الصائمين.",
      en: "Assesses insulin resistance and beta-cell function from fasting glucose and insulin.",
    },
    formulaVersion: { ar: "Matthews et al. (1985)", en: "Matthews et al. (1985)" },
    references: ["Matthews DR et al. Diabetologia. 1985;28(7):412-419."],
    clinicalSafetyNotes: {
      ar: "يتطلب عينة صيام تام؛ غير دقيق في حال استخدام الإنسولين الخارجي.",
      en: "Requires strict fasting sample; invalid in patients receiving exogenous insulin.",
    },
    status: "ready",
    inputs: [
      { key: "glucose", label: { ar: "السكر الصائم (FBS)", en: "Fasting Glucose" }, type: "number", unit: "mg/dL", min: 40, max: 600, required: true, patientFieldMap: "glucose" },
      { key: "fastingInsulin", label: { ar: "الإنسولين الصائم", en: "Fasting Insulin" }, type: "number", unit: "µU/mL", min: 0.5, max: 300, step: 0.1, required: true, patientFieldMap: "fastingInsulin" },
    ],
    calculate(raw) {
      const check = validateRanges(this.inputs, raw);
      if (!check.ok) return invalidResult(check.warnings[0].ar, check.warnings[0].en);
      const glu = safeNum(raw.glucose);
      const ins = safeNum(raw.fastingInsulin);
      const homaIr = safeRound((glu * ins) / 405, 2);
      const homaB = glu > 63 ? safeRound((360 * ins) / (glu - 63), 1) : 0;
      return {
        valid: true,
        primaryValue: homaIr,
        unit: "HOMA-IR",
        secondaryResults: [
          { label: { ar: "وظيفة خلايا بيتا (HOMA-B)", en: "Beta-Cell Function (HOMA-B)" }, value: `${homaB}%` },
        ],
        interpretation: {
          ar: homaIr >= 2.5 ? "مؤشر مقاومة إنسولين مرتفع (≥ 2.5)" : "حساسية إنسولين طبيعية (< 2.5)",
          en: homaIr >= 2.5 ? "Elevated Insulin Resistance (≥ 2.5)" : "Normal Insulin Sensitivity (< 2.5)",
        },
        severity: homaIr >= 2.5 ? "warning" : "normal",
        warnings: [],
      };
    },
  },

  {
    id: "insulin_tdd",
    name: { ar: "حاسبة جرعات الإنسولين اليومية (TDD & Basal-Bolus)", en: "Insulin Total Daily Dose & Sensitivity" },
    category: "specialty",
    subCategory: { ar: "الغدد الصماء والسكري", en: "Endocrinology & Diabetes" },
    specialties: ["endocrinology", "internal_general"],
    toolType: "dosing",
    population: { ar: "مرضى السكري المعتمدين على الإنسولين", en: "Insulin-treated Diabetes Patients" },
    description: {
      ar: "تقدير الجرعة اليومية الكلية وتوزيع القاعدي/السريع ومعامل التصحيح (1800) والكربوهيدرات (500).",
      en: "Calculates Total Daily Dose (TDD), 50/50 Basal-Bolus split, ISF (1800 Rule), and ICR (500 Rule).",
    },
    formulaVersion: { ar: "ADA Standards of Care — Basal-Bolus Dosing", en: "ADA Basal-Bolus Protocol" },
    references: ["American Diabetes Association (ADA) Standards of Care in Diabetes."],
    clinicalSafetyNotes: {
      ar: "جرعة ابتدائية إرشادية؛ تُعاير تدريجياً حسب قراءات السكر المنزلية ووظائف الكلى.",
      en: "Starting clinical estimate; titrate based on SMBG/CGM and renal function.",
    },
    status: "ready",
    inputs: [
      { key: "weightKg", label: { ar: "الوزن", en: "Weight" }, type: "number", unit: "kg", min: 15, max: 300, step: 0.5, required: true, patientFieldMap: "weightKg" },
      {
        key: "factor",
        label: { ar: "معامل الاحتياج (وحدة/كغم)", en: "Weight Factor (units/kg)" },
        type: "select",
        defaultValue: "0.5",
        options: [
          { value: "0.3", label: { ar: "0.3 (حساسية عالية / قصور كلوي)", en: "0.3 (High sensitivity / CKD)" } },
          { value: "0.5", label: { ar: "0.5 (جرعة ابتدائية قياسية)", en: "0.5 (Standard starting dose)" } },
          { value: "0.7", label: { ar: "0.7 (مقاومة إنسولين متوسطة)", en: "0.7 (Moderate insulin resistance)" } },
          { value: "1.0", label: { ar: "1.0 (مقاومة إنسولين عالية)", en: "1.0 (High insulin resistance)" } },
        ],
      },
    ],
    calculate(raw) {
      const check = validateRanges(this.inputs, raw);
      if (!check.ok) return invalidResult(check.warnings[0].ar, check.warnings[0].en);
      const w = safeNum(raw.weightKg);
      const f = safeNum(raw.factor, 0.5);
      const tdd = Math.max(4, Math.round(w * f));
      const basal = Math.round(tdd * 0.5);
      const bolusPerMeal = Math.round((tdd * 0.5) / 3);
      const isf = Math.round(1800 / tdd);
      const icr = Math.round(500 / tdd);

      return {
        valid: true,
        primaryValue: tdd,
        unit: "units/day (TDD)",
        secondaryResults: [
          { label: { ar: "القاعدي (Basal 50%)", en: "Basal (50%)" }, value: basal, unit: "units" },
          { label: { ar: "السريع لكل وجبة (3x)", en: "Meal Bolus (3x)" }, value: bolusPerMeal, unit: "units" },
          { label: { ar: "معامل التصحيح (ISF)", en: "Correction Factor" }, value: `1u : ${isf} mg/dL` },
          { label: { ar: "معامل الكربوهيدرات (ICR)", en: "Carb Ratio" }, value: `1u : ${icr} g` },
        ],
        interpretation: {
          ar: `الجرعة الكلية ${tdd} وحدة/يوم (${basal} قاعدي + ${bolusPerMeal} × 3 وجبات).`,
          en: `TDD ${tdd} units/day (${basal} basal + ${bolusPerMeal} × 3 meals).`,
        },
        severity: "info",
        warnings: [],
      };
    },
  },

  {
    id: "phq9",
    name: { ar: "مقياس الاكتئاب (PHQ-9)", en: "PHQ-9 Depression Screening" },
    category: "specialty",
    subCategory: { ar: "الطب النفسي وطب الأسرة", en: "Psychiatry & Family Medicine" },
    specialties: ["psychiatry", "family_medicine", "internal_general", "neurology"],
    toolType: "screening",
    population: { ar: "البالغون والمراهقون", en: "Adults & Adolescents" },
    description: {
      ar: "أداة فحص ومتابعة شدة أعراض الاكتئاب خلال الأسبوعين الماضيين.",
      en: "Validated 9-item screening and severity monitoring tool for depression.",
    },
    formulaVersion: { ar: "Kroenke et al. (2001)", en: "Kroenke et al. (2001)" },
    references: ["Kroenke K, Spitzer RL, Williams JB. J Gen Intern Med. 2001;16(9):606-613."],
    clinicalSafetyNotes: {
      ar: "أداة فحص ومتابعة وليست بديلاً عن التقييم السريري المباشر؛ أي إيجابية في البند 9 تتطلب تقييم أمان فوري.",
      en: "Screening tool, not a standalone diagnosis; any positive Item 9 requires immediate safety assessment.",
    },
    status: "ready",
    inputs: [
      { key: "totalScore", label: { ar: "مجموع نقاط البنود التسعة (0–27)", en: "Total 9-Item Score (0–27)" }, type: "number", min: 0, max: 27, required: true },
      { key: "item9Positive", label: { ar: "إيجابية البند 9 (أفكار إيذاء النفس)", en: "Item 9 Positive (Self-harm thoughts)" }, type: "boolean", defaultValue: false },
    ],
    calculate(raw) {
      const check = validateRanges(this.inputs, raw);
      if (!check.ok) return invalidResult(check.warnings[0].ar, check.warnings[0].en);
      const s = safeNum(raw.totalScore);
      const item9 = safeBool(raw.item9Positive);
      let labelAr = "لا يوجد اكتئاب يُذكر (0–4)";
      let labelEn = "Minimal/None (0–4)";
      let sev: CalculatorSeverity = "normal";

      if (s >= 20) {
        labelAr = "اكتئاب شديد (20–27)";
        labelEn = "Severe Depression (20–27)";
        sev = "danger";
      } else if (s >= 15) {
        labelAr = "اكتئاب متوسط إلى شديد (15–19)";
        labelEn = "Moderately Severe Depression (15–19)";
        sev = "danger";
      } else if (s >= 10) {
        labelAr = "اكتئاب متوسط (10–14)";
        labelEn = "Moderate Depression (10–14)";
        sev = "warning";
      } else if (s >= 5) {
        labelAr = "اكتئاب خفيف (5–9)";
        labelEn = "Mild Depression (5–9)";
        sev = "info";
      }

      return {
        valid: true,
        primaryValue: s,
        unit: "/ 27",
        interpretation: { ar: labelAr, en: labelEn },
        severity: item9 ? "danger" : sev,
        warnings: item9
          ? [{ ar: "تنبيه عاجل: البند 9 إيجابي — يجب إجراء تقييم فوري لخطورة إيذاء النفس.", en: "URGENT: Positive Item 9 — Immediate suicide/self-harm risk assessment required." }]
          : [],
      };
    },
  },

  {
    id: "gad7",
    name: { ar: "مقياس القلق العام (GAD-7)", en: "GAD-7 Anxiety Severity Score" },
    category: "specialty",
    subCategory: { ar: "الطب النفسي وطب الأسرة", en: "Psychiatry & Family Medicine" },
    specialties: ["psychiatry", "family_medicine", "internal_general"],
    toolType: "screening",
    population: { ar: "البالغون", en: "Adults" },
    description: {
      ar: "تقييم شدة اضطراب القلق العام ومتابعة الاستجابة للعلاج.",
      en: "Screens for and measures severity of Generalized Anxiety Disorder.",
    },
    formulaVersion: { ar: "Spitzer et al. (2006)", en: "Spitzer et al. (2006)" },
    references: ["Spitzer RL et al. Arch Intern Med. 2006;166(10):1092-1097."],
    clinicalSafetyNotes: {
      ar: "النتيجة ≥ 10 تشير لاحتمالية عالية لاضطراب القلق وتستدعي التقييم التخصصي.",
      en: "Score ≥ 10 indicates probable GAD warranting diagnostic clinical evaluation.",
    },
    status: "ready",
    inputs: [
      { key: "score", label: { ar: "مجموع نقاط GAD-7 (0–21)", en: "Total GAD-7 Score (0–21)" }, type: "number", min: 0, max: 21, required: true },
    ],
    calculate(raw) {
      const check = validateRanges(this.inputs, raw);
      if (!check.ok) return invalidResult(check.warnings[0].ar, check.warnings[0].en);
      const s = safeNum(raw.score);
      const sev: CalculatorSeverity = s >= 15 ? "danger" : s >= 10 ? "warning" : s >= 5 ? "info" : "normal";
      return {
        valid: true,
        primaryValue: s,
        unit: "/ 21",
        interpretation: {
          ar: s >= 15 ? "قلق شديد (15–21)" : s >= 10 ? "قلق متوسط (10–14)" : s >= 5 ? "قلق خفيف (5–9)" : "قلق طفيف / طبيعي (0–4)",
          en: s >= 15 ? "Severe Anxiety (15–21)" : s >= 10 ? "Moderate Anxiety (10–14)" : s >= 5 ? "Mild Anxiety (5–9)" : "Minimal Anxiety (0–4)",
        },
        severity: sev,
        warnings: [],
      };
    },
  },

  {
    id: "stop_bang",
    name: { ar: "مقياس انقطاع النفس النومي (STOP-BANG)", en: "STOP-BANG Sleep Apnea Screen" },
    category: "specialty",
    subCategory: { ar: "طب الأسرة والصدرية والأنف والأذن", en: "Family Medicine, Pulmonology & ENT" },
    specialties: ["family_medicine", "pulmonology", "ent", "internal_general", "bariatric_surgery"],
    toolType: "screening",
    population: { ar: "البالغون", en: "Adults" },
    description: {
      ar: "تقييم احتمالية انقطاع النفس الانسدادي النومي (OSA) قبل الجراحة أو في العيادة.",
      en: "Screens for Obstructive Sleep Apnea (OSA) in outpatient and preoperative clinics.",
    },
    formulaVersion: { ar: "Chung et al. (2008 / 2016)", en: "Chung et al. (2008 / 2016)" },
    references: ["Chung F et al. Anesthesiology. 2008;108(5):812-821."],
    clinicalSafetyNotes: {
      ar: "أداة فرز سريري لتوجيه المريض لدراسة النوم (Polysomnography).",
      en: "Screening tool to prioritize diagnostic sleep study referral.",
    },
    status: "ready",
    inputs: [
      { key: "snoring", label: { ar: "شخير عالٍ (Snoring)", en: "Loud Snoring" }, type: "boolean", defaultValue: false },
      { key: "tired", label: { ar: "تعب ونعاس نهاري (Tired)", en: "Daytime Tiredness" }, type: "boolean", defaultValue: false },
      { key: "observed", label: { ar: "توقف تنفس ملحوظ أثناء النوم (Observed)", en: "Observed Apnea" }, type: "boolean", defaultValue: false },
      { key: "pressure", label: { ar: "ارتفاع ضغط الدم (Pressure)", en: "High Blood Pressure" }, type: "boolean", defaultValue: false },
      { key: "bmiOver35", label: { ar: "مؤشر كتلة الجسم > 35 (BMI > 35)", en: "BMI > 35 kg/m²" }, type: "boolean", defaultValue: false },
      { key: "ageOver50", label: { ar: "العمر > 50 سنة (Age > 50)", en: "Age > 50 years" }, type: "boolean", defaultValue: false },
      { key: "neckOver40", label: { ar: "محيط الرقبة > 40 سم (Neck > 40cm)", en: "Neck > 40 cm" }, type: "boolean", defaultValue: false },
      { key: "maleGender", label: { ar: "الجنس ذكر (Gender: Male)", en: "Male Gender" }, type: "boolean", defaultValue: false },
    ],
    calculate(raw) {
      const keys = ["snoring", "tired", "observed", "pressure", "bmiOver35", "ageOver50", "neckOver40", "maleGender"];
      const score = keys.reduce((acc, k) => acc + (safeBool(raw[k]) ? 1 : 0), 0);
      return {
        valid: true,
        primaryValue: score,
        unit: "/ 8 نقاط",
        interpretation: {
          ar: score >= 5 ? "خطورة عالية لانقطاع النفس النومي (5–8)" : score >= 3 ? "خطورة متوسطة (3–4)" : "خطورة منخفضة (0–2)",
          en: score >= 5 ? "High Risk for OSA (5–8)" : score >= 3 ? "Intermediate Risk for OSA (3–4)" : "Low Risk for OSA (0–2)",
        },
        severity: score >= 5 ? "danger" : score >= 3 ? "warning" : "normal",
        warnings: [],
      };
    },
  },

  {
    id: "findrisc",
    name: { ar: "مقياس خطورة السكري الفنلندي (FINDRISC)", en: "FINDRISC Type 2 Diabetes Risk Score" },
    category: "specialty",
    subCategory: { ar: "طب الأسرة والغدد الصماء", en: "Family Medicine & Endocrinology" },
    specialties: ["family_medicine", "endocrinology", "internal_general"],
    toolType: "risk_score",
    population: { ar: "البالغون غير المصابين بالسكري", en: "Adults without known diabetes" },
    description: {
      ar: "تقدير خطورة الإصابة بالسكري من النوع الثاني خلال 10 سنوات دون الحاجة لتحاليل مختبرية.",
      en: "Estimates 10-year risk of developing Type 2 Diabetes using non-invasive clinical parameters.",
    },
    formulaVersion: { ar: "Lindström & Tuomilehto (2003)", en: "Lindström & Tuomilehto (2003)" },
    references: ["Lindström J, Tuomilehto J. Diabetes Care. 2003;26(3):725-731."],
    clinicalSafetyNotes: {
      ar: "النتيجة ≥ 15 تستدعي إجراء فحص HbA1c أو OGTT وتدخل نمط الحياة.",
      en: "Score ≥ 15 warrants HbA1c/OGTT diagnostic testing and structured lifestyle intervention.",
    },
    status: "ready",
    inputs: [
      { key: "score", label: { ar: "مجموع نقاط FINDRISC (0–26)", en: "Total FINDRISC Score (0–26)" }, type: "number", min: 0, max: 26, required: true },
    ],
    calculate(raw) {
      const check = validateRanges(this.inputs, raw);
      if (!check.ok) return invalidResult(check.warnings[0].ar, check.warnings[0].en);
      const s = safeNum(raw.score);
      const sev: CalculatorSeverity = s >= 15 ? "danger" : s >= 12 ? "warning" : "normal";
      return {
        valid: true,
        primaryValue: s,
        unit: "/ 26",
        interpretation: {
          ar: s > 20 ? "خطورة عالية جداً (~50% خلال 10 سنوات)" : s >= 15 ? "خطورة عالية (~33% خلال 10 سنوات)" : s >= 12 ? "خطورة متوسطة (~17%)" : s >= 7 ? "خطورة مرتفعة قليلاً (~4%)" : "خطورة منخفضة (~1%)",
          en: s > 20 ? "Very High Risk (~50% 10-yr risk)" : s >= 15 ? "High Risk (~33% 10-yr risk)" : s >= 12 ? "Moderate Risk (~17%)" : s >= 7 ? "Slightly Elevated (~4%)" : "Low Risk (~1%)",
        },
        severity: sev,
        warnings: [],
      };
    },
  },

  {
    id: "bishop_score",
    name: { ar: "مقياس بيشوب لنضج عنق الرحم (Bishop Score)", en: "Bishop Score for Cervical Ripening" },
    category: "specialty",
    subCategory: { ar: "النسائية والتوليد", en: "Obstetrics & Gynecology" },
    specialties: ["obgyn_general", "maternal_fetal"],
    toolType: "diagnostic_criteria",
    population: { ar: "الحوامل عند تمام الحمل قبل تحريض الولادة", en: "Term pregnant women prior to induction" },
    description: {
      ar: "تقييم جاهزية عنق الرحم لنجاح تحريض الولادة الطبيعية.",
      en: "Assesses cervical favorability for successful induction of labor.",
    },
    formulaVersion: { ar: "Bishop EH (1964) — Modified 0–13", en: "Bishop Score (0–13)" },
    references: ["Bishop EH. Obstet Gynecol. 1964;24:266-268."],
    clinicalSafetyNotes: {
      ar: "النتيجة ≤ 6 تشير لعنق رحم غير ناضج وقد تتطلب تليين عنق الرحم قبل الأوكسيتوسين.",
      en: "Score ≤ 6 suggests an unfavorable cervix requiring cervical ripening prior to oxytocin.",
    },
    status: "ready",
    inputs: [
      { key: "dilation", label: { ar: "التوسع (0–3)", en: "Dilation (0–3)" }, type: "number", min: 0, max: 3, required: true },
      { key: "effacement", label: { ar: "الإمحاء (0–3)", en: "Effacement (0–3)" }, type: "number", min: 0, max: 3, required: true },
      { key: "station", label: { ar: "نزول الرأس Station (0–3)", en: "Fetal Station (0–3)" }, type: "number", min: 0, max: 3, required: true },
      { key: "consistency", label: { ar: "القوام (0–2)", en: "Consistency (0–2)" }, type: "number", min: 0, max: 2, required: true },
      { key: "position", label: { ar: "وضعية عنق الرحم (0–2)", en: "Position (0–2)" }, type: "number", min: 0, max: 2, required: true },
    ],
    calculate(raw) {
      const check = validateRanges(this.inputs, raw);
      if (!check.ok) return invalidResult(check.warnings[0].ar, check.warnings[0].en);
      const total =
        safeNum(raw.dilation) +
        safeNum(raw.effacement) +
        safeNum(raw.station) +
        safeNum(raw.consistency) +
        safeNum(raw.position);
      return {
        valid: true,
        primaryValue: total,
        unit: "/ 13",
        interpretation: {
          ar: total >= 8 ? "عنق رحم ناضج وملائم للتحريض (≥ 8)" : total >= 7 ? "ملائم بدرجة متوسطة (7)" : "عنق رحم غير ناضج (≤ 6)",
          en: total >= 8 ? "Favorable Cervix (≥ 8)" : total >= 7 ? "Moderately Favorable (7)" : "Unfavorable Cervix (≤ 6)",
        },
        severity: total <= 6 ? "warning" : "normal",
        warnings: [],
      };
    },
  },

  {
    id: "das28_esr",
    name: { ar: "مؤشر نشاط التهاب المفاصل الروماتويدي (DAS28-ESR)", en: "DAS28-ESR Rheumatoid Arthritis Activity" },
    category: "specialty",
    subCategory: { ar: "المفاصل والروماتيزم", en: "Rheumatology" },
    specialties: ["rheumatology", "orthopedics"],
    toolType: "calculator",
    population: { ar: "مرضى التهاب المفاصل الروماتويدي (RA)", en: "Rheumatoid Arthritis Patients" },
    description: {
      ar: "حساب نشاط المرض من عدد المفاصل المؤلمة والمتورمة وسرعة الترسيب (ESR) وتقييم المريض.",
      en: "Calculates RA disease activity from 28-joint counts, ESR, and patient global assessment.",
    },
    formulaVersion: { ar: "Prevoo et al. (1995) — DAS28-ESR", en: "DAS28-ESR (Prevoo 1995)" },
    references: ["Prevoo ML et al. Arthritis Rheum. 1995;38(1):44-48."],
    clinicalSafetyNotes: {
      ar: "الهدأة السريرية (Remission) تُعرّف بـ DAS28 < 2.6.",
      en: "Clinical remission is defined as DAS28 < 2.6.",
    },
    status: "ready",
    inputs: [
      { key: "tjc28", label: { ar: "عدد المفاصل المؤلمة (0–28)", en: "Tender Joint Count (0–28)" }, type: "number", min: 0, max: 28, required: true },
      { key: "sjc28", label: { ar: "عدد المفاصل المتورمة (0–28)", en: "Swollen Joint Count (0–28)" }, type: "number", min: 0, max: 28, required: true },
      { key: "esr", label: { ar: "سرعة الترسيب (ESR)", en: "ESR" }, type: "number", unit: "mm/hr", min: 1, max: 200, required: true },
      { key: "gh", label: { ar: "تقييم المريض العام (0–100 mm)", en: "Patient Global VAS (0–100)" }, type: "number", unit: "mm", min: 0, max: 100, required: true },
    ],
    calculate(raw) {
      const check = validateRanges(this.inputs, raw);
      if (!check.ok) return invalidResult(check.warnings[0].ar, check.warnings[0].en);
      const tjc = safeNum(raw.tjc28);
      const sjc = safeNum(raw.sjc28);
      const esr = Math.max(1, safeNum(raw.esr, 1));
      const gh = safeNum(raw.gh);
      const das = safeRound(
        0.56 * Math.sqrt(tjc) + 0.28 * Math.sqrt(sjc) + 0.7 * Math.log(esr) + 0.014 * gh,
        2
      );
      return {
        valid: true,
        primaryValue: das,
        unit: "DAS28",
        interpretation: {
          ar: das < 2.6 ? "هدأة سريرية (Remission < 2.6)" : das <= 3.2 ? "نشاط مرضي منخفض (2.6–3.2)" : das <= 5.1 ? "نشاط مرضي متوسط (3.2–5.1)" : "نشاط مرضي مرتفع (> 5.1)",
          en: das < 2.6 ? "Remission (< 2.6)" : das <= 3.2 ? "Low Disease Activity (2.6–3.2)" : das <= 5.1 ? "Moderate Disease Activity (3.2–5.1)" : "High Disease Activity (> 5.1)",
        },
        severity: das > 5.1 ? "danger" : das > 3.2 ? "warning" : "normal",
        warnings: [],
      };
    },
  },

  {
    id: "ipss",
    name: { ar: "مقياس أعراض البروستات الدولي (IPSS)", en: "International Prostate Symptom Score (IPSS)" },
    category: "specialty",
    subCategory: { ar: "جراحة المجاري البولية", en: "Urology" },
    specialties: ["urology", "family_medicine"],
    toolType: "screening",
    population: { ar: "الرجال المصابون بأعراض المسالك البولية السفلية (LUTS)", en: "Men with LUTS / BPH" },
    description: {
      ar: "تقييم شدة أعراض تضخم البروستات الحميد وتأثيرها على جودة الحياة.",
      en: "Quantifies lower urinary tract symptom severity and quality of life impact.",
    },
    formulaVersion: { ar: "AUA / WHO IPSS (0–35)", en: "AUA / WHO IPSS" },
    references: ["Barry MJ et al. J Urol. 1992;148(5):1549-1557."],
    clinicalSafetyNotes: {
      ar: "الدرجة ≥ 20 تشير لأعراض شديدة تستدعي تقييماً بولياً شاملاً.",
      en: "Score ≥ 20 indicates severe symptoms warranting comprehensive urological evaluation.",
    },
    status: "ready",
    inputs: [
      { key: "totalIpss", label: { ar: "مجموع نقاط الأسئلة السبعة (0–35)", en: "Total 7-Item Score (0–35)" }, type: "number", min: 0, max: 35, required: true },
      { key: "qol", label: { ar: "تأثير جودة الحياة (0–6)", en: "Quality of Life Score (0–6)" }, type: "number", min: 0, max: 6, defaultValue: 2 },
    ],
    calculate(raw) {
      const check = validateRanges(this.inputs, raw);
      if (!check.ok) return invalidResult(check.warnings[0].ar, check.warnings[0].en);
      const s = safeNum(raw.totalIpss);
      return {
        valid: true,
        primaryValue: s,
        unit: "/ 35",
        interpretation: {
          ar: s >= 20 ? "أعراض شديدة (20–35)" : s >= 8 ? "أعراض متوسطة (8–19)" : "أعراض خفيفة (0–7)",
          en: s >= 20 ? "Severe Symptoms (20–35)" : s >= 8 ? "Moderate Symptoms (8–19)" : "Mild Symptoms (0–7)",
        },
        severity: s >= 20 ? "danger" : s >= 8 ? "warning" : "normal",
        warnings: [],
      };
    },
  },

  {
    id: "prostate_volume_psad",
    name: { ar: "حجم البروستات وكثافة المستضد البروستاتي (PSA Density)", en: "Prostate Volume & PSA Density (PSAD)" },
    category: "specialty",
    subCategory: { ar: "جراحة المجاري البولية", en: "Urology" },
    specialties: ["urology", "radiology_diagnostics"],
    toolType: "calculator",
    population: { ar: "الرجال الخاضعون لفحص سونار البروستات و PSA", en: "Men undergoing prostate ultrasound & PSA" },
    description: {
      ar: "حساب حجم البروستات بالمعادلة الإهليلجية (L × W × H × 0.52) وكثافة PSA.",
      en: "Calculates ellipsoid prostate volume (L × W × H × 0.52) and PSA Density (ng/mL/cc).",
    },
    formulaVersion: { ar: "Ellipsoid Formula (0.52) & PSAD", en: "Ellipsoid Volume & PSAD" },
    references: ["Benson MC et al. J Urol. 1992;147(3 Pt 2):815-816."],
    clinicalSafetyNotes: {
      ar: "كثافة PSA ≥ 0.15 ng/mL/cc تزيد من الاشتباه السريري وتساعد في قرار الخزعة.",
      en: "PSAD ≥ 0.15 ng/mL/cc raises clinical suspicion and aids MRI/biopsy decision-making.",
    },
    status: "ready",
    inputs: [
      { key: "lengthCm", label: { ar: "الطول (L)", en: "Length" }, type: "number", unit: "cm", min: 1, max: 15, step: 0.1, required: true },
      { key: "widthCm", label: { ar: "العرض (W)", en: "Width" }, type: "number", unit: "cm", min: 1, max: 15, step: 0.1, required: true },
      { key: "heightCm", label: { ar: "الارتفاع (H)", en: "Height" }, type: "number", unit: "cm", min: 1, max: 15, step: 0.1, required: true },
      { key: "psa", label: { ar: "مستوى PSA الكلي", en: "Total PSA" }, type: "number", unit: "ng/mL", min: 0.01, max: 500, step: 0.01, required: true, patientFieldMap: "psa" },
    ],
    calculate(raw) {
      const check = validateRanges(this.inputs, raw);
      if (!check.ok) return invalidResult(check.warnings[0].ar, check.warnings[0].en);
      const vol = safeRound(safeNum(raw.lengthCm) * safeNum(raw.widthCm) * safeNum(raw.heightCm) * 0.52, 1);
      const psa = safeNum(raw.psa);
      const psad = vol > 0 ? safeRound(psa / vol, 3) : 0;
      return {
        valid: true,
        primaryValue: psad,
        unit: "ng/mL/cc",
        secondaryResults: [
          { label: { ar: "حجم البروستات", en: "Prostate Volume" }, value: vol, unit: "cc (mL)" },
        ],
        interpretation: {
          ar: psad >= 0.15 ? "كثافة PSA مرتفعة (≥ 0.15) — يُنصح بتقييم تخصصي دقيق." : "كثافة PSA ضمن النطاق المعتاد (< 0.15).",
          en: psad >= 0.15 ? "Elevated PSAD (≥ 0.15) — Further urological evaluation warranted." : "PSAD within usual range (< 0.15).",
        },
        severity: psad >= 0.15 ? "warning" : "normal",
        warnings: [],
      };
    },
  },

  {
    id: "fib4_apri",
    name: { ar: "مؤشر تليف الكبد غير الباضع (FIB-4 & APRI)", en: "FIB-4 & APRI Liver Fibrosis Scores" },
    category: "specialty",
    subCategory: { ar: "الجهاز الهضمي والكبد", en: "Gastroenterology & Hepatology" },
    specialties: ["gastroenterology", "internal_general", "infectious_diseases"],
    toolType: "risk_score",
    population: { ar: "مرضى الكبد الدهني (MASLD) والتهاب الكبد الفيروسي", en: "MASLD / NAFLD & Viral Hepatitis Patients" },
    description: {
      ar: "تقييم احتمالية التليف الكبدي المتقدم باستخدام العمر وإنزيمات الكبد والصفائح الدموية.",
      en: "Non-invasive screening for advanced liver fibrosis using Age, AST, ALT, and Platelets.",
    },
    formulaVersion: { ar: "Sterling et al. (2006) — FIB-4 & Wai (2003) — APRI", en: "FIB-4 (2006) & APRI (2003)" },
    references: ["Sterling RK et al. Hepatology. 2006;43(6):1317-1325."],
    clinicalSafetyNotes: {
      ar: "للمرضى بعمر ≥ 65 سنة ترتفع عتبة الاستبعاد إلى FIB-4 < 2.0.",
      en: "For patients aged ≥ 65 years, the low-risk exclusion cutoff rises to FIB-4 < 2.0.",
    },
    status: "ready",
    inputs: [
      { key: "age", label: { ar: "العمر", en: "Age" }, type: "number", unit: "yr", min: 18, max: 110, required: true, patientFieldMap: "age" },
      { key: "ast", label: { ar: "إنزيم AST", en: "AST" }, type: "number", unit: "U/L", min: 1, max: 5000, required: true, patientFieldMap: "ast" },
      { key: "alt", label: { ar: "إنزيم ALT", en: "ALT" }, type: "number", unit: "U/L", min: 1, max: 5000, required: true, patientFieldMap: "alt" },
      { key: "platelets", label: { ar: "الصفائح الدموية (10⁹/L)", en: "Platelets (×10⁹/L)" }, type: "number", unit: "10⁹/L", min: 5, max: 1500, required: true, patientFieldMap: "platelets" },
      { key: "astUln", label: { ar: "الحد الأعلى الطبيعي لـ AST", en: "AST Upper Limit of Normal" }, type: "number", unit: "U/L", min: 10, max: 100, defaultValue: 40 },
    ],
    calculate(raw) {
      const check = validateRanges(this.inputs, raw);
      if (!check.ok) return invalidResult(check.warnings[0].ar, check.warnings[0].en);
      const age = safeNum(raw.age);
      const ast = safeNum(raw.ast);
      const alt = Math.max(1, safeNum(raw.alt, 1));
      const plt = Math.max(1, safeNum(raw.platelets, 1));
      const uln = Math.max(1, safeNum(raw.astUln, 40));

      const fib4 = safeRound((age * ast) / (plt * Math.sqrt(alt)), 2);
      const apri = safeRound(((ast / uln) * 100) / plt, 2);
      const lowCutoff = age >= 65 ? 2.0 : 1.3;

      return {
        valid: true,
        primaryValue: fib4,
        unit: "FIB-4",
        secondaryResults: [
          { label: { ar: "مؤشر APRI", en: "APRI Score" }, value: apri },
        ],
        interpretation: {
          ar: fib4 > 2.67 ? "احتمالية عالية لتليف كبدي متقدم (> 2.67)" : fib4 < lowCutoff ? `احتمالية منخفضة للتليف المتقدم (< ${lowCutoff})` : "منطقة رمادية — يُنصح بفحص FibroScan.",
          en: fib4 > 2.67 ? "High probability of advanced fibrosis (> 2.67)" : fib4 < lowCutoff ? `Low probability of advanced fibrosis (< ${lowCutoff})` : "Indeterminate — Consider elastography (FibroScan).",
        },
        severity: fib4 > 2.67 ? "danger" : fib4 >= lowCutoff ? "warning" : "normal",
        warnings: [],
      };
    },
  },

  {
    id: "spherical_equivalent_vertex",
    name: { ar: "المكافئ الكروي وتصحيح مسافة القمة (Ophthalmology)", en: "Spherical Equivalent & Vertex Distance" },
    category: "specialty",
    subCategory: { ar: "طب وجراحة العيون", en: "Ophthalmology" },
    specialties: ["ophthalmology"],
    toolType: "calculator",
    population: { ar: "مرضى انكسار العين والعدسات اللاصقة", en: "Refraction & Contact Lens Patients" },
    description: {
      ar: "حساب المكافئ الكروي (SE) وتحويل قوة عدسة النظارة إلى مستوى القرنية للعدسات اللاصقة.",
      en: "Calculates Spherical Equivalent (SE) and corneal-plane vertex distance power conversion.",
    },
    formulaVersion: { ar: "SE = Sphere + Cyl/2 | Fc = Fs / (1 - d·Fs)", en: "Standard Optical Formulas" },
    references: ["American Academy of Ophthalmology (AAO) Clinical Optics."],
    clinicalSafetyNotes: {
      ar: "تصحيح مسافة القمة ضروري سريرياً عندما تتجاوز قوة العدسة ±4.00 ديوبتر.",
      en: "Vertex distance compensation is clinically significant when lens power exceeds ±4.00 D.",
    },
    status: "ready",
    inputs: [
      { key: "sphere", label: { ar: "القوة الكروية (Sphere)", en: "Sphere (D)" }, type: "number", unit: "D", min: -30, max: 30, step: 0.25, required: true },
      { key: "cylinder", label: { ar: "الأسطوانة (Cylinder)", en: "Cylinder (D)" }, type: "number", unit: "D", min: -15, max: 15, step: 0.25, defaultValue: 0 },
      { key: "vertexMm", label: { ar: "مسافة القمة (mm)", en: "Vertex Distance (mm)" }, type: "number", unit: "mm", min: 5, max: 25, defaultValue: 12 },
    ],
    calculate(raw) {
      const check = validateRanges(this.inputs, raw);
      if (!check.ok) return invalidResult(check.warnings[0].ar, check.warnings[0].en);
      const sph = safeNum(raw.sphere);
      const cyl = safeNum(raw.cylinder);
      const dMeters = safeNum(raw.vertexMm, 12) / 1000;
      const se = safeRound(sph + cyl / 2, 2);
      const denom = 1 - dMeters * se;
      const cornealPower = Math.abs(denom) > 0.05 ? safeRound(se / denom, 2) : se;

      return {
        valid: true,
        primaryValue: se,
        unit: "D (SE)",
        secondaryResults: [
          { label: { ar: "القوة عند القرنية (Contact Lens)", en: "Corneal Plane Power" }, value: cornealPower, unit: "D" },
        ],
        interpretation: {
          ar: `المكافئ الكروي: ${se > 0 ? `+${se}` : se} D | قوة العدسة اللاصقة: ${cornealPower > 0 ? `+${cornealPower}` : cornealPower} D`,
          en: `SE: ${se > 0 ? `+${se}` : se} D | Corneal Power: ${cornealPower > 0 ? `+${cornealPower}` : cornealPower} D`,
        },
        severity: "info",
        warnings: [],
      };
    },
  },

  {
    id: "pasi_dermatology",
    name: { ar: "مؤشر شدة الصدفية (PASI)", en: "Psoriasis Area and Severity Index (PASI)" },
    category: "specialty",
    subCategory: { ar: "الأمراض الجلدية", en: "Dermatology" },
    specialties: ["dermatology"],
    toolType: "calculator",
    population: { ar: "مرضى الصدفية اللويحية", en: "Plaque Psoriasis Patients" },
    description: {
      ar: "حساب مؤشر شدة وانتشار الصدفية (0–72) لتقييم الاستجابة للعلاج البيولوجي والموضعي.",
      en: "Calculates PASI score (0–72) across body regions to monitor treatment response.",
    },
    formulaVersion: { ar: "Fredriksson & Pettersson (1978)", en: "Fredriksson & Pettersson (1978)" },
    references: ["Fredriksson T, Pettersson U. Dermatologica. 1978;157(4):238-244."],
    clinicalSafetyNotes: {
      ar: "النتيجة > 10 تُصنف عادة كصدفية متوسطة إلى شديدة.",
      en: "PASI > 10 generally defines moderate-to-severe psoriasis.",
    },
    status: "ready",
    inputs: [
      { key: "headScore", label: { ar: "الرأس (مجموع الشدة 0-12 × المساحة 0-6) × 0.1", en: "Head Subscore (0–7.2)" }, type: "number", min: 0, max: 7.2, step: 0.1, defaultValue: 0 },
      { key: "upperScore", label: { ar: "الأطراف العلوية (0–14.4)", en: "Upper Limbs Subscore (0–14.4)" }, type: "number", min: 0, max: 14.4, step: 0.1, defaultValue: 0 },
      { key: "trunkScore", label: { ar: "الجذع (0–21.6)", en: "Trunk Subscore (0–21.6)" }, type: "number", min: 0, max: 21.6, step: 0.1, defaultValue: 0 },
      { key: "lowerScore", label: { ar: "الأطراف السفلية (0–28.8)", en: "Lower Limbs Subscore (0–28.8)" }, type: "number", min: 0, max: 28.8, step: 0.1, defaultValue: 0 },
    ],
    calculate(raw) {
      const check = validateRanges(this.inputs, raw);
      if (!check.ok) return invalidResult(check.warnings[0].ar, check.warnings[0].en);
      const total = safeRound(
        safeNum(raw.headScore) + safeNum(raw.upperScore) + safeNum(raw.trunkScore) + safeNum(raw.lowerScore),
        1
      );
      return {
        valid: true,
        primaryValue: total,
        unit: "/ 72",
        interpretation: {
          ar: total > 10 ? "صدفية متوسطة إلى شديدة (> 10)" : total > 0 ? "صدفية خفيفة (≤ 10)" : "خلو تام من الآفات (0)",
          en: total > 10 ? "Moderate-to-Severe Psoriasis (> 10)" : total > 0 ? "Mild Psoriasis (≤ 10)" : "Clear Skin (0)",
        },
        severity: total > 10 ? "warning" : "normal",
        warnings: [],
      };
    },
  },

  {
    id: "who_cdc_growth_charts",
    name: { ar: "مخططات النمو التفصيلية (WHO / CDC LMS Percentiles)", en: "WHO / CDC Growth Chart Percentiles" },
    category: "specialty",
    subCategory: { ar: "طب الأطفال", en: "Pediatrics" },
    specialties: ["pediatrics_general", "neonatology", "pediatric_gastro_endo"],
    toolType: "screening",
    population: { ar: "الأطفال من الولادة حتى 18 سنة", en: "Children 0–18 years" },
    description: {
      ar: "حساب Z-Score والمئينات العمرية للوزن والطول ومحيط الرأس وفق جداول WHO و CDC الكاملة.",
      en: "Exact LMS Z-scores and percentiles for Weight-for-Age, Height-for-Age, and Head Circumference.",
    },
    formulaVersion: { ar: "WHO Child Growth Standards (2006) & CDC (2000)", en: "WHO (2006) & CDC (2000) LMS" },
    references: ["WHO Multicentre Growth Reference Study Group, 2006."],
    clinicalSafetyNotes: {
      ar: "قيد الربط مع جداول LMS الكاملة لكل شهر عمري لضمان الدقة المئينية المطلقة.",
      en: "Being linked to full monthly LMS lookup tables to ensure exact percentile accuracy.",
    },
    status: "coming_soon",
    inputs: [],
    calculate() {
      return invalidResult("هذه الأداة قيد المعايرة العلمية بجداول WHO/CDC الكاملة وستتوفر قريباً.", "Coming soon with validated WHO/CDC LMS lookup tables.");
    },
  },

  // --------------------------------------------------------------------------
  // الفئة الثالثة: حاسبات طب الأسنان (Dental Calculators)
  // --------------------------------------------------------------------------
  {
    id: "dental_local_anesthetic",
    name: { ar: "حاسبة البنج الموضعي والأدرينالين لطب الأسنان", en: "Dental Local Anesthetic & Epinephrine Max Dose" },
    category: "dental",
    subCategory: { ar: "جراحة الفم وطب الأسنان العام", en: "Oral Surgery & General Dentistry" },
    specialties: [
      "dental_general",
      "oral_maxillofacial",
      "endodontics",
      "periodontics",
      "pediatric_dentistry",
      "prosthodontics",
      "cosmetic_dentistry",
    ],
    toolType: "dosing",
    population: { ar: "البالغون والأطفال في عيادة الأسنان", en: "Adult & Pediatric Dental Patients" },
    description: {
      ar: "حساب الحد الأقصى الآمن للمخدر الموضعي بالملغم وعدد الكاربولات (1.8 مل) مع سقف الأدرينالين لمرضى القلب.",
      en: "Calculates maximum safe local anesthetic dose (mg & 1.8 mL cartridges) plus cardiac epinephrine limits.",
    },
    formulaVersion: { ar: "Malamed Handbook of Local Anesthesia (7th Ed.) & AAPD", en: "Malamed (7th Ed.) & AAPD Guidelines" },
    references: ["Malamed SF. Handbook of Local Anesthesia. 7th ed. Elsevier; 2019.", "AAPD Guideline on Use of Local Anesthesia."],
    clinicalSafetyNotes: {
      ar: "للمرضى ذوي الخطورة القلبية (ASA III/IV) يُقصر الأدرينالين على 0.04 mg (كاربولتان 1:100,000 كحد أقصى).",
      en: "For cardiac-compromised patients (ASA III/IV), limit epinephrine to 0.04 mg (max 2 cartridges of 1:100,000).",
    },
    status: "ready",
    inputs: [
      { key: "weightKg", label: { ar: "وزن المريض", en: "Patient Weight" }, type: "number", unit: "kg", min: 8, max: 250, step: 0.5, required: true, patientFieldMap: "weightKg" },
      {
        key: "anesthetic",
        label: { ar: "نوع المخدر الموضعي", en: "Anesthetic Agent" },
        type: "select",
        required: true,
        defaultValue: "lidocaine_2",
        options: [
          { value: "lidocaine_2", label: { ar: "Lidocaine 2% (36 mg/cartridge — 7.0 mg/kg)", en: "Lidocaine 2% (36 mg/cartridge)" } },
          { value: "articaine_4", label: { ar: "Articaine 4% (72 mg/cartridge — 7.0 mg/kg)", en: "Articaine 4% (72 mg/cartridge)" } },
          { value: "mepivacaine_3", label: { ar: "Mepivacaine 3% Plain (54 mg/cartridge — 6.6 mg/kg)", en: "Mepivacaine 3% Plain (54 mg/cartridge)" } },
          { value: "prilocaine_4", label: { ar: "Prilocaine 4% (72 mg/cartridge — 8.0 mg/kg)", en: "Prilocaine 4% (72 mg/cartridge)" } },
          { value: "bupivacaine_0_5", label: { ar: "Bupivacaine 0.5% (9 mg/cartridge — 2.0 mg/kg)", en: "Bupivacaine 0.5% (9 mg/cartridge)" } },
        ],
      },
      { key: "cardiacRisk", label: { ar: "مريض قلب / ضغط غير مستقر (تقييد الأدرينالين 0.04 mg)", en: "Cardiac Risk (Limit Epinephrine to 0.04 mg)" }, type: "boolean", defaultValue: false },
    ],
    calculate(raw) {
      const check = validateRanges(this.inputs, raw);
      if (!check.ok) return invalidResult(check.warnings[0].ar, check.warnings[0].en);
      const agent = (raw.anesthetic as DentalAnestheticType) || "lidocaine_2";
      const base = calculateDentalAnesthesia({ weightKg: safeNum(raw.weightKg), anesthetic: agent });
      const isCardiac = safeBool(raw.cardiacRisk);
      const hasEpi = agent !== "mepivacaine_3";

      let effectiveCartridges = base.maxCartridges;
      const warnings: LocalizedText[] = [];
      if (isCardiac && hasEpi && effectiveCartridges > 2.2) {
        effectiveCartridges = 2.2;
        warnings.push({
          ar: "تم تقييد العدد الأقصى إلى 2.2 كاربولة (1:100,000) لعدم تجاوز 0.04 mg أدرينالين لمرضى القلب.",
          en: "Capped at 2.2 cartridges (1:100,000) to respect the 0.04 mg cardiac epinephrine ceiling.",
        });
      }

      return {
        valid: true,
        primaryValue: effectiveCartridges,
        unit: "كاربولة (1.8 mL)",
        secondaryResults: [
          { label: { ar: "الحد الأقصى بالمليغرام", en: "Max Anesthetic Dose" }, value: base.maxMg, unit: "mg" },
          {
            label: { ar: "سقف الأدرينالين المسموح", en: "Epinephrine Ceiling" },
            value: !hasEpi ? "بدون أدرينالين" : isCardiac ? "0.04 mg (2.2 كاربولة)" : "0.20 mg (11 كاربولة)",
          },
        ],
        interpretation: {
          ar: `الحد الأقصى الآمن: ${effectiveCartridges} كاربولة (${base.maxMg} mg).`,
          en: `Maximum safe limit: ${effectiveCartridges} cartridges (${base.maxMg} mg).`,
        },
        severity: isCardiac ? "warning" : "normal",
        warnings,
      };
    },
  },

  {
    id: "dental_dmft_dmfs",
    name: { ar: "مؤشر تسوس الأسنان (DMFT & DMFS)", en: "DMFT & DMFS Caries Experience Index" },
    category: "dental",
    subCategory: { ar: "طب الأسنان العام والوقائي", en: "General & Preventive Dentistry" },
    specialties: ["dental_general", "pediatric_dentistry"],
    toolType: "calculator",
    population: { ar: "المرضى ذوو الأسنان الدائمة (28 أو 32 سناً)", en: "Patients with Permanent Dentition" },
    description: {
      ar: "حساب مؤشر الأسنان والأسطح المسوسة والمفقودة والمحشوة وفق معايير منظمة الصحة العالمية.",
      en: "Calculates Decayed, Missing, and Filled Teeth (DMFT) and Surfaces (DMFS) per WHO criteria.",
    },
    formulaVersion: { ar: "WHO Oral Health Surveys Basic Methods (5th Ed.)", en: "WHO Oral Health Criteria" },
    references: ["World Health Organization. Oral Health Surveys: Basic Methods. 5th ed."],
    clinicalSafetyNotes: {
      ar: "يُحسب على أساس 28 سناً (باستثناء أضراس العقل) أو 32 سناً حسب البروتوكول السريري.",
      en: "Evaluated out of 28 teeth (excluding third molars) or 32 teeth per clinical protocol.",
    },
    status: "ready",
    inputs: [
      { key: "decayed", label: { ar: "الأسنان المسوسة (D)", en: "Decayed Teeth (D)" }, type: "number", min: 0, max: 32, required: true },
      { key: "missing", label: { ar: "الأسنان المفقودة بسبب التسوس (M)", en: "Missing Teeth (M)" }, type: "number", min: 0, max: 32, required: true },
      { key: "filled", label: { ar: "الأسنان المحشوة (F)", en: "Filled Teeth (F)" }, type: "number", min: 0, max: 32, required: true },
      { key: "decayedSurfaces", label: { ar: "الأسطح المسوسة/المحشوة (اختياري لـ DMFS)", en: "Affected Surfaces (Optional DMFS)" }, type: "number", min: 0, max: 148, defaultValue: 0 },
    ],
    calculate(raw) {
      const check = validateRanges(this.inputs, raw);
      if (!check.ok) return invalidResult(check.warnings[0].ar, check.warnings[0].en);
      const d = safeNum(raw.decayed);
      const m = safeNum(raw.missing);
      const f = safeNum(raw.filled);
      const dmft = Math.min(32, Math.round(d + m + f));
      const dmfs = Math.round(safeNum(raw.decayedSurfaces));
      return {
        valid: true,
        primaryValue: dmft,
        unit: "DMFT",
        secondaryResults: dmfs > 0 ? [{ label: { ar: "مؤشر الأسطح (DMFS)", en: "DMFS Index" }, value: dmfs }] : [],
        interpretation: {
          ar: dmft >= 14 ? "معدل تسوس مرتفع جداً (≥ 14)" : dmft >= 9 ? "معدل تسوس مرتفع (9–13.9)" : dmft >= 5 ? "معدل تسوس متوسط (5–8.9)" : "معدل تسوس منخفض (< 5)",
          en: dmft >= 14 ? "Very High Caries Experience (≥ 14)" : dmft >= 9 ? "High Caries Experience (9–13.9)" : dmft >= 5 ? "Moderate Caries Experience (5–8.9)" : "Low Caries Experience (< 5)",
        },
        severity: dmft >= 9 ? "warning" : "normal",
        warnings: [],
      };
    },
  },

  {
    id: "ortho_bolton_ald",
    name: { ar: "تحليل بولتون وتراكم الأسنان التقويمي (Bolton & ALD)", en: "Orthodontic Bolton & Arch Length Discrepancy" },
    category: "dental",
    subCategory: { ar: "تقويم الأسنان والفكين", en: "Orthodontics" },
    specialties: ["orthodontics"],
    toolType: "calculator",
    population: { ar: "مرضى تقويم الأسنان (الأسنان الدائمة)", en: "Orthodontic Patients (Permanent Dentition)" },
    description: {
      ar: "حساب نسبة بولتون الأمامية (77.2%) والكلية (91.3%) ومقدار الزيادة أو النقص بالمليمتر.",
      en: "Calculates Anterior (77.2%) and Overall (91.3%) Bolton tooth-size ratios and mm discrepancy.",
    },
    formulaVersion: { ar: "Bolton WA (1958)", en: "Bolton Analysis (1958)" },
    references: ["Bolton WA. Angle Orthod. 1958;28(3):113-130."],
    clinicalSafetyNotes: {
      ar: "الانحراف > ±2 SD (أكثر من 1.5–2.0 mm) يؤثر على تراكب العضة وإغلاق المسافات.",
      en: "Discrepancies > 1.5–2.0 mm significantly affect overjet/overbite and space closure.",
    },
    status: "ready",
    inputs: [
      { key: "max6", label: { ar: "مجموع عرض الأسنان الأمامية العلوية 6 (mm)", en: "Maxillary Anterior 6 Sum (mm)" }, type: "number", unit: "mm", min: 25, max: 70, step: 0.1, required: true },
      { key: "mand6", label: { ar: "مجموع عرض الأسنان الأمامية السفلية 6 (mm)", en: "Mandibular Anterior 6 Sum (mm)" }, type: "number", unit: "mm", min: 20, max: 60, step: 0.1, required: true },
      { key: "max12", label: { ar: "مجموع العلوية الكلي 12 (اختياري)", en: "Maxillary Overall 12 Sum (Optional)" }, type: "number", unit: "mm", min: 60, max: 130, step: 0.1 },
      { key: "mand12", label: { ar: "مجموع السفلية الكلي 12 (اختياري)", en: "Mandibular Overall 12 Sum (Optional)" }, type: "number", unit: "mm", min: 55, max: 120, step: 0.1 },
    ],
    calculate(raw) {
      const check = validateRanges(this.inputs, raw);
      if (!check.ok) return invalidResult(check.warnings[0].ar, check.warnings[0].en);
      const max6 = safeNum(raw.max6);
      const mand6 = safeNum(raw.mand6);
      const antRatio = safeRound((mand6 / max6) * 100, 1);

      let excessDescAr = "تناسق أمامي طبيعي (77.2% ± 1.65%)";
      let excessDescEn = "Normal Anterior Ratio (77.2% ± 1.65%)";
      if (antRatio > 78.85) {
        const mandExcess = safeRound(mand6 - max6 * 0.772, 1);
        excessDescAr = `زيادة سفلية أمامية بمقدار +${mandExcess} mm`;
        excessDescEn = `Mandibular Anterior Excess: +${mandExcess} mm`;
      } else if (antRatio < 75.55) {
        const maxExcess = safeRound(max6 - mand6 / 0.772, 1);
        excessDescAr = `زيادة علوية أمامية بمقدار +${maxExcess} mm`;
        excessDescEn = `Maxillary Anterior Excess: +${maxExcess} mm`;
      }

      const secondary: Array<{ label: LocalizedText; value: string | number; unit?: string }> = [];
      const max12 = safeNum(raw.max12);
      const mand12 = safeNum(raw.mand12);
      if (max12 > 0 && mand12 > 0) {
        const overallRatio = safeRound((mand12 / max12) * 100, 1);
        secondary.push({
          label: { ar: "نسبة بولتون الكلية (الطبيعي 91.3%)", en: "Overall Bolton Ratio (Norm 91.3%)" },
          value: `${overallRatio}%`,
        });
      }

      return {
        valid: true,
        primaryValue: antRatio,
        unit: "% (Anterior)",
        secondaryResults: secondary,
        interpretation: { ar: excessDescAr, en: excessDescEn },
        severity: Math.abs(antRatio - 77.2) > 2 ? "warning" : "normal",
        warnings: [],
      };
    },
  },

  {
    id: "endo_working_length",
    name: { ar: "حاسبة طول العمل وقطر المبرد اللبي (Endodontics)", en: "Endodontic Working Length & Taper Diameter" },
    category: "dental",
    subCategory: { ar: "علاج الجذور وحشوات العصب", en: "Endodontics" },
    specialties: ["endodontics", "dental_general"],
    toolType: "calculator",
    population: { ar: "الأسنان الخاضعة لعلاج الجذور", en: "Teeth undergoing Root Canal Therapy" },
    description: {
      ar: "حساب طول العمل النهائي من القراءة الشعاعية وحساب قطر المبرد (D_x) عند أي مستوى من الجذر.",
      en: "Calculates final working length and ISO file diameter at distance L from tip (D0 + Taper × L).",
    },
    formulaVersion: { ar: "ISO 3630-1 File Taper Formula", en: "ISO 3630-1 Taper Geometry" },
    references: ["Ingle's Endodontics, 7th Ed.", "ISO 3630-1 Root Canal Instruments."],
    clinicalSafetyNotes: {
      ar: "يُؤكد طول العمل دائماً بجهاز تحديد الذروة الإلكتروني (Electronic Apex Locator).",
      en: "Always confirm working length with an Electronic Apex Locator.",
    },
    status: "ready",
    inputs: [
      { key: "radiographicLengthMm", label: { ar: "الطول الشعاعي المبدئي (mm)", en: "Radiographic Length (mm)" }, type: "number", unit: "mm", min: 10, max: 35, step: 0.5, required: true },
      { key: "safetyOffsetMm", label: { ar: "مسافة الأمان قبل الذروة (mm)", en: "Apical Safety Offset (mm)" }, type: "number", unit: "mm", min: 0, max: 3, step: 0.5, defaultValue: 1.0 },
      { key: "isoTipSize", label: { ar: "قياس رأس المبرد (ISO D0 مثال: 25 = 0.25mm)", en: "ISO Tip Size (e.g. 25)" }, type: "number", min: 6, max: 140, defaultValue: 25 },
      { key: "taperPercent", label: { ar: "نسبة التناقص Taper (%)", en: "File Taper (%)" }, type: "number", unit: "%", min: 2, max: 12, step: 2, defaultValue: 4 },
    ],
    calculate(raw) {
      const check = validateRanges(this.inputs, raw);
      if (!check.ok) return invalidResult(check.warnings[0].ar, check.warnings[0].en);
      const wl = safeRound(safeNum(raw.radiographicLengthMm) - safeNum(raw.safetyOffsetMm, 1.0), 1);
      const d0 = safeNum(raw.isoTipSize, 25) / 100;
      const taper = safeNum(raw.taperPercent, 4) / 100;
      const dCoronal16 = safeRound(d0 + taper * 16, 2);

      return {
        valid: true,
        primaryValue: wl,
        unit: "mm (WL)",
        secondaryResults: [
          { label: { ar: "قطر الذروة (D0)", en: "Tip Diameter (D0)" }, value: safeRound(d0, 2), unit: "mm" },
          { label: { ar: "قطر المبرد عند 16 ملم (D16)", en: "Diameter at 16mm (D16)" }, value: dCoronal16, unit: "mm" },
        ],
        interpretation: {
          ar: `طول العمل المعتمد: ${wl} mm | قطر المبرد عند D16 يساوي ${dCoronal16} mm.`,
          en: `Working Length: ${wl} mm | File diameter at D16 is ${dCoronal16} mm.`,
        },
        severity: "normal",
        warnings: [],
      };
    },
  },

  {
    id: "perio_cal",
    name: { ar: "حاسبة فقدان الارتباط اللثوي (Clinical Attachment Loss — CAL)", en: "Clinical Attachment Loss (CAL)" },
    category: "dental",
    subCategory: { ar: "أمراض وجراحة اللثة", en: "Periodontics" },
    specialties: ["periodontics", "dental_general"],
    toolType: "diagnostic_criteria",
    population: { ar: "مرضى أمراض اللثة والأنسجة الداعمة", en: "Periodontal Patients" },
    description: {
      ar: "حساب فقدان الارتباط السريري (CAL) من عمق السبر اللثوي وانحسار أو تضخم اللثة وتصنيف المرحلة.",
      en: "Calculates CAL from Probing Depth and Gingival Margin position relative to CEJ.",
    },
    formulaVersion: { ar: "AAP / EFP 2017 World Workshop Classification", en: "AAP/EFP 2017 Periodontal Staging" },
    references: ["Tonetti MS et al. J Periodontol. 2018;89(Suppl 1):S159-S172."],
    clinicalSafetyNotes: {
      ar: "أدخل قيمة موجبة للانحسار اللثوي (Apical to CEJ) وقيمة سالبة للتضخم اللثوي (Coronal to CEJ).",
      en: "Enter positive value for gingival recession (apical to CEJ) and negative for overgrowth (coronal to CEJ).",
    },
    status: "ready",
    inputs: [
      { key: "probingDepthMm", label: { ar: "عمق الجيب اللثوي (PD)", en: "Probing Depth (PD)" }, type: "number", unit: "mm", min: 1, max: 18, step: 0.5, required: true },
      { key: "recessionMm", label: { ar: "انحسار اللثة (+ انحسار / - تضخم)", en: "Gingival Margin (+ Recession / - Overgrowth)" }, type: "number", unit: "mm", min: -8, max: 15, step: 0.5, defaultValue: 0 },
    ],
    calculate(raw) {
      const check = validateRanges(this.inputs, raw);
      if (!check.ok) return invalidResult(check.warnings[0].ar, check.warnings[0].en);
      const pd = safeNum(raw.probingDepthMm);
      const rec = safeNum(raw.recessionMm);
      const cal = Math.max(0, safeRound(pd + rec, 1));
      return {
        valid: true,
        primaryValue: cal,
        unit: "mm (CAL)",
        interpretation: {
          ar: cal >= 5 ? "فقدان ارتباط شديد (≥ 5 mm — Stage III/IV)" : cal >= 3 ? "فقدان ارتباط متوسط (3–4 mm — Stage II)" : cal >= 1 ? "فقدان ارتباط طفيف (1–2 mm — Stage I)" : "ارتباط لثوي سليم (0 mm)",
          en: cal >= 5 ? "Severe Attachment Loss (≥ 5 mm — Stage III/IV)" : cal >= 3 ? "Moderate Attachment Loss (3–4 mm — Stage II)" : cal >= 1 ? "Initial Attachment Loss (1–2 mm — Stage I)" : "Healthy Attachment (0 mm)",
        },
        severity: cal >= 5 ? "danger" : cal >= 3 ? "warning" : "normal",
        warnings: [],
      };
    },
  },

  {
    id: "implant_crown_ratio",
    name: { ar: "حاسبة أبعاد الزرعات السنية ونسبة التاج (Implantology & Prostho)", en: "Implant Bone Dimensions & Crown-to-Implant Ratio" },
    category: "dental",
    subCategory: { ar: "زراعة وتركيبات الأسنان", en: "Implantology & Prosthodontics" },
    specialties: ["oral_maxillofacial", "prosthodontics", "dental_general"],
    toolType: "calculator",
    population: { ar: "المرشحون لزراعة الأسنان والتركيبات", en: "Dental Implant & Prosthodontic Patients" },
    description: {
      ar: "حساب الطول والقطر الآمن للزرعة بناءً على قياسات CBCT (مع هوامش الأمان 2 mm و 1.5 mm) ونسبة التاج.",
      en: "Determines safe implant length & diameter from CBCT bone dimensions and evaluates Crown-to-Implant ratio.",
    },
    formulaVersion: { ar: "Misch Contemporary Implant Dentistry Safety Margins", en: "Misch Implant Safety Margins" },
    references: ["Misch CE. Contemporary Implant Dentistry. 4th ed. Elsevier."],
    clinicalSafetyNotes: {
      ar: "يُطرح 2 mm أماناً فوق العصب السنخي السفلي أو قاع الجيب الفكي، و 1.5 mm من كل صفيحة عظمية دهليزية ولسانية.",
      en: "Subtracts 2 mm safety zone above IAN/sinus floor and 1.5 mm buccal + 1.5 mm lingual bone plates.",
    },
    status: "ready",
    inputs: [
      { key: "boneHeightMm", label: { ar: "ارتفاع العظم المتاح في CBCT (mm)", en: "CBCT Available Bone Height (mm)" }, type: "number", unit: "mm", min: 4, max: 30, step: 0.5, required: true },
      { key: "boneWidthMm", label: { ar: "عرض العظم الدهليزي اللساني (mm)", en: "CBCT Bone Width (mm)" }, type: "number", unit: "mm", min: 3, max: 20, step: 0.5, required: true },
      { key: "crownHeightMm", label: { ar: "ارتفاع التاج التعويضي المتوقع (mm)", en: "Restorative Crown Height (mm)" }, type: "number", unit: "mm", min: 4, max: 25, step: 0.5, defaultValue: 10 },
    ],
    calculate(raw) {
      const check = validateRanges(this.inputs, raw);
      if (!check.ok) return invalidResult(check.warnings[0].ar, check.warnings[0].en);
      const safeLength = Math.max(0, safeRound(safeNum(raw.boneHeightMm) - 2.0, 1));
      const safeDiameter = Math.max(0, safeRound(safeNum(raw.boneWidthMm) - 3.0, 1));
      const crownH = safeNum(raw.crownHeightMm, 10);
      const ratio = safeLength > 0 ? safeRound(crownH / safeLength, 2) : 0;

      const warnings: LocalizedText[] = [];
      if (safeDiameter < 3.0 || safeLength < 6.0) {
        warnings.push({
          ar: "الأبعاد العظمية المتاحة محدودة — قد يتطلب الإجراء تطعيماً عظمياً (Bone Grafting) أو رفع جيب.",
          en: "Limited residual bone dimensions — evaluate for bone grafting or sinus augmentation.",
        });
      }

      return {
        valid: true,
        primaryValue: `${safeDiameter} × ${safeLength}`,
        unit: "mm (Ø × L)",
        secondaryResults: [
          { label: { ar: "نسبة التاج إلى الزرعة (C/I Ratio)", en: "Crown-to-Implant Ratio" }, value: `${ratio} : 1` },
        ],
        interpretation: {
          ar: `الحد الأقصى المقترح للزرعة: قطر ${safeDiameter} mm × طول ${safeLength} mm | نسبة التاج ${ratio}:1.`,
          en: `Max safe implant envelope: Ø ${safeDiameter} mm × L ${safeLength} mm | C/I ratio ${ratio}:1.`,
        },
        severity: ratio > 1.5 || warnings.length > 0 ? "warning" : "normal",
        warnings,
      };
    },
  },

  {
    id: "pediatric_fluoride_safety",
    name: { ar: "حاسبة أمان الفلورايد للأطفال (PTD & Supplementation)", en: "Pediatric Fluoride Toxicity & Supplement Calculator" },
    category: "dental",
    subCategory: { ar: "طب أسنان الأطفال", en: "Pediatric Dentistry" },
    specialties: ["pediatric_dentistry", "pediatrics_general"],
    toolType: "dosing",
    population: { ar: "الأطفال (6 أشهر – 16 سنة)", en: "Children (6 months – 16 years)" },
    description: {
      ar: "حساب الجرعة اليومية الوقائية من الفلورايد (AAPD/ADA) والحد السمي المحتمل (PTD = 5 mg/kg).",
      en: "Calculates AAPD/ADA daily fluoride supplementation and Probably Toxic Dose (PTD = 5 mg/kg).",
    },
    formulaVersion: { ar: "AAPD / ADA Fluoride Therapy Guidelines", en: "AAPD / ADA Guidelines" },
    references: ["American Academy of Pediatric Dentistry (AAPD) Fluoride Therapy Guideline."],
    clinicalSafetyNotes: {
      ar: "الجرعة السمية المحتملة (PTD) هي 5 mg/kg من أيون الفلورايد وتستدعي التدخل الفوري.",
      en: "Probably Toxic Dose (PTD) is 5 mg/kg fluoride ion and requires immediate emergency management.",
    },
    status: "ready",
    inputs: [
      { key: "weightKg", label: { ar: "وزن الطفل", en: "Child Weight" }, type: "number", unit: "kg", min: 4, max: 90, step: 0.5, required: true, patientFieldMap: "weightKg" },
      { key: "ageYears", label: { ar: "العمر (سنوات)", en: "Age (years)" }, type: "number", unit: "yr", min: 0.5, max: 16, step: 0.5, required: true, patientFieldMap: "age" },
      {
        key: "waterPpm",
        label: { ar: "تركيز الفلورايد في مياه الشرب", en: "Drinking Water Fluoride" },
        type: "select",
        defaultValue: "low",
        options: [
          { value: "low", label: { ar: "< 0.3 ppm (مياه منخفضة الفلورايد)", en: "< 0.3 ppm" } },
          { value: "mid", label: { ar: "0.3 – 0.6 ppm", en: "0.3 – 0.6 ppm" } },
          { value: "high", label: { ar: "> 0.6 ppm (كافٍ في المياه)", en: "> 0.6 ppm" } },
        ],
      },
    ],
    calculate(raw) {
      const check = validateRanges(this.inputs, raw);
      if (!check.ok) return invalidResult(check.warnings[0].ar, check.warnings[0].en);
      const w = safeNum(raw.weightKg);
      const age = safeNum(raw.ageYears);
      const water = String(raw.waterPpm || "low");
      const ptdMg = safeRound(w * 5, 1);

      let dailySuppMg = 0;
      if (water === "low") {
        if (age >= 0.5 && age < 3) dailySuppMg = 0.25;
        else if (age >= 3 && age < 6) dailySuppMg = 0.5;
        else if (age >= 6 && age <= 16) dailySuppMg = 1.0;
      } else if (water === "mid") {
        if (age >= 3 && age < 6) dailySuppMg = 0.25;
        else if (age >= 6 && age <= 16) dailySuppMg = 0.5;
      }

      return {
        valid: true,
        primaryValue: dailySuppMg,
        unit: "mg/day (Supplement)",
        secondaryResults: [
          { label: { ar: "الحد السمي المحتمل (PTD — 5 mg/kg)", en: "Probably Toxic Dose (PTD)" }, value: ptdMg, unit: "mg" },
        ],
        interpretation: {
          ar: `المكمل اليومي الموصى به: ${dailySuppMg} mg/day | الحد السمي المحتمل: ${ptdMg} mg.`,
          en: `Recommended daily supplement: ${dailySuppMg} mg/day | PTD threshold: ${ptdMg} mg.`,
        },
        severity: "info",
        warnings: [],
      };
    },
  },
];

// ============================================================================
// 4. محرك البحث والتصفية والتكامل الذكي مع سجل المريض (Smart Patient Integration)
// ============================================================================

export function getCalculatorById(id: string): ClinicalCalculatorDefinition | undefined {
  return MEDICAL_CALCULATORS_REGISTRY.find((c) => c.id === id);
}

export function getCalculatorsBySpecialty(specialtyId: string): ClinicalCalculatorDefinition[] {
  if (!specialtyId || specialtyId === "all") return MEDICAL_CALCULATORS_REGISTRY;
  return MEDICAL_CALCULATORS_REGISTRY.filter(
    (c) => c.specialties.includes("all") || c.specialties.includes(specialtyId)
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
      if (val !== undefined && val !== null && val !== "") {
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
    return invalidResult("الحاسبة المطلوبة غير موجودة.", "Requested calculator not found.");
  }
  if (calc.status === "coming_soon") {
    return invalidResult(
      "هذه الأداة قيد التحقق العلمي وستتوفر قريباً.",
      "This calculator is undergoing scientific validation and will be available soon."
    );
  }
  try {
    return calc.calculate(inputs || {});
  } catch {
    return invalidResult(
      "تعذر إتمام الحساب، يرجى التحقق من القيم المدخلة.",
      "Unable to complete calculation; please verify entered values."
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

// ============================================================================
// 5. روابط واتساب المجانية وتقييم خرائط جوجل (الميزة القاتلة)
// ============================================================================

export function buildWhatsAppLink(phone: string, message: string): string {
  const safePhone = typeof phone === "string" ? phone : "";
  const safeMsg = typeof message === "string" ? message : "";
  let clean = safePhone.replace(/\D/g, "");
  if (clean.startsWith("07")) {
    clean = "964" + clean.substring(1);
  } else if (clean.startsWith("7")) {
    clean = "964" + clean;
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
