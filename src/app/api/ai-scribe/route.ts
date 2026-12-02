import { NextRequest, NextResponse } from 'next/server';
import {
  VoiceFullReportResult,
  ImportedPatientRecord,
  SpecialtyId,
  ClinicalSignal,
  ClinicalSignalSeverity,
} from '@/types/logos';
import { SPECIALTIES_CONFIG } from '@/config/specialties';

// ============================================================================
// Types for LOGOS Clinical Assistant Engine & Chat
// ============================================================================
export type CopilotAlertSeverity = 'critical_red' | 'warning_amber' | 'info_teal';

export interface CopilotSafetyAlert {
  id: string;
  severity: CopilotAlertSeverity;
  category:
    | 'ddi'
    | 'overdose'
    | 'lethal_dose'
    | 'allergy'
    | 'age_contraindication'
    | 'renal_clinical'
    | 'vital_signs'
    | 'specialty_red_flag'
    | 'duplicate_therapy';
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
  signals: ClinicalSignal[];
  differentialDiagnoses: CopilotSuggestionItem[];
  recommendedLabs: CopilotSuggestionItem[];
  recommendedImaging: CopilotSuggestionItem[];
  recommendedHistopathology: CopilotSuggestionItem[];
  recommendedTreatments: CopilotSuggestionItem[];
  disclaimer: string;
}

interface PatientClinicalContext {
  specialtyId?: SpecialtyId;
  patientName?: string;
  age?: number | string;
  ageUnit?: 'years' | 'months' | 'days';
  weightKg?: number;
  egfr?: number;
  gender?: 'male' | 'female';
  isPregnant?: boolean;
  isBreastfeeding?: boolean;
  allergies?: string[] | string;
  chronicDiseases?: string[];
  currentMedications?: string[];
  chiefComplaint?: string;
  historyOfPresentIllness?: string;
  physicalExamination?: string;
  examNotes?: string;
  diagnosis?: string;
  vitalSigns?: {
    bp?: string;
    hr?: string;
    temp?: string;
    rr?: string;
    spo2?: string;
    weight?: string;
    height?: string;
    rbs?: string;
  };
  medications?: Array<
    | string
    | {
        drugName?: string;
        name?: string;
        genericName?: string;
        dosage?: string;
        frequency?: string;
        duration?: string;
      }
  >;
}

const CLINICAL_DISCLAIMER_AR = 'دعم قرار سريري — يرجى التحقق الطبي قبل الاعتماد';
const CLINICAL_DISCLAIMER_EN = 'Clinical decision support — verify before use';

// ============================================================================
// Text & Input Normalization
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

function normalizeContext(raw: PatientClinicalContext = {}): {
  specialtyId: SpecialtyId;
  ageYears: number | null;
  weightKg: number | null;
  egfr: number | null;
  gender?: 'male' | 'female';
  isPregnant: boolean;
  isBreastfeeding: boolean;
  allergies: string[];
  chronicDiseases: string[];
  currentMedications: string[];
  chiefComplaint: string;
  historyOfPresentIllness: string;
  physicalExamination: string;
  diagnosis: string;
  vitalSigns: NonNullable<PatientClinicalContext['vitalSigns']>;
  medications: Array<{
    drugName: string;
    genericName?: string;
    dosage?: string;
    frequency?: string;
    duration?: string;
  }>;
} {
  let parsedAge: number | null = null;
  if (typeof raw.age === 'number' && !Number.isNaN(raw.age)) {
    parsedAge =
      raw.ageUnit === 'months'
        ? raw.age / 12
        : raw.ageUnit === 'days'
          ? raw.age / 365
          : raw.age;
  } else if (typeof raw.age === 'string' && raw.age.trim()) {
    const num = parseFloat(raw.age.replace(/[^\d.]/g, ''));
    if (!Number.isNaN(num)) {
      parsedAge =
        raw.age.includes('شهر') || raw.age.toLowerCase().includes('m') ? num / 12 : num;
    }
  }

  const parsedWeight =
    typeof raw.weightKg === 'number' && raw.weightKg > 0
      ? raw.weightKg
      : raw.vitalSigns?.weight
        ? parseFloat(String(raw.vitalSigns.weight).replace(/[^\d.]/g, '')) || null
        : null;

  const allergiesList = Array.isArray(raw.allergies)
    ? raw.allergies.filter(Boolean)
    : typeof raw.allergies === 'string' && raw.allergies.trim()
      ? raw.allergies
          .split(/[,،;]+/)
          .map((s) => s.trim())
          .filter(Boolean)
      : [];

  const medsList = Array.isArray(raw.medications)
    ? raw.medications
        .map((m) => {
          if (typeof m === 'string') {
            return { drugName: m.trim(), dosage: m.trim() };
          }
          return {
            drugName: String(m.drugName || m.name || '').trim(),
            genericName: m.genericName,
            dosage: m.dosage || '',
            frequency: m.frequency || '',
            duration: m.duration || '',
          };
        })
        .filter((m) => m.drugName.length > 0)
    : [];

  return {
    specialtyId: raw.specialtyId || 'general_surgery',
    ageYears: parsedAge,
    weightKg: parsedWeight,
    egfr: typeof raw.egfr === 'number' ? raw.egfr : null,
    gender: raw.gender,
    isPregnant: Boolean(raw.isPregnant),
    isBreastfeeding: Boolean(raw.isBreastfeeding),
    allergies: allergiesList,
    chronicDiseases: Array.isArray(raw.chronicDiseases) ? raw.chronicDiseases : [],
    currentMedications: Array.isArray(raw.currentMedications) ? raw.currentMedications : [],
    chiefComplaint: String(raw.chiefComplaint || '').trim(),
    historyOfPresentIllness: String(raw.historyOfPresentIllness || '').trim(),
    physicalExamination: String(raw.physicalExamination || raw.examNotes || '').trim(),
    diagnosis: String(raw.diagnosis || '').trim(),
    vitalSigns: raw.vitalSigns || {},
    medications: medsList,
  };
}

// ============================================================================
// Unified LLM Caller (Supports OpenAI & Gemini seamlessly)
// ============================================================================
async function callClinicalLLM(
  prompt: string,
  options: { jsonMode?: boolean; temperature?: number } = {}
): Promise<string | null> {
  const { jsonMode = false, temperature = 0.15 } = options;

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
      // Fallback to Gemini or local deterministic engine
    }
  }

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
      // Fallback to local deterministic engine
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
// 1. Vital Signs & Critical Parameters Safety Rules (Deterministic)
// ============================================================================
function evaluateVitalSignsSignals(
  vitals: NonNullable<PatientClinicalContext['vitalSigns']>,
  ageYears: number | null
): ClinicalSignal[] {
  const signals: ClinicalSignal[] = [];

  // Blood Pressure
  if (vitals.bp) {
    const bpMatch = String(vitals.bp).match(/(\d{2,3})\s*[/\\-]\s*(\d{2,3})/);
    if (bpMatch) {
      const sbp = parseInt(bpMatch[1], 10);
      const dbp = parseInt(bpMatch[2], 10);
      if (sbp >= 180 || dbp >= 120) {
        signals.push({
          id: `vital-bp-crisis-${sbp}-${dbp}`,
          severity: 'critical',
          domain: 'vital_signs',
          titleAr: `أزمة ارتفاع ضغط دم حاد (${sbp}/${dbp} mmHg)`,
          titleEn: `Hypertensive Crisis (${sbp}/${dbp} mmHg)`,
          summaryAr: 'قراءة ضغط الدم مرتفعة بشكل حرج وتستدعي تقييم أذية الأعضاء الانتهائية فوراً.',
          summaryEn: 'Critically elevated blood pressure requiring immediate end-organ evaluation.',
          involvedItems: [`BP: ${sbp}/${dbp} mmHg`],
          recommendedActionAr: 'أعد القياس بعد 5 دقائق، افحص علامات أذية القلب/الدماغ/الكلى، وابدأ بروتوكول الطوارئ.',
          recommendedActionEn: 'Repeat reading in 5 min, assess for end-organ damage, initiate urgent management.',
          source: 'deterministic_rule',
          requiresAcknowledgment: true,
        });
      } else if (sbp < 90 || dbp < 55) {
        signals.push({
          id: `vital-bp-low-${sbp}-${dbp}`,
          severity: 'critical',
          domain: 'vital_signs',
          titleAr: `هبوط حاد في ضغط الدم (${sbp}/${dbp} mmHg)`,
          titleEn: `Severe Hypotension (${sbp}/${dbp} mmHg)`,
          summaryAr: 'خطر صدمة دورانية أو نقص تروية للأعضاء الحيوية.',
          summaryEn: 'Risk of circulatory shock and vital organ hypoperfusion.',
          involvedItems: [`BP: ${sbp}/${dbp} mmHg`],
          recommendedActionAr: 'قيّم علامات الصدمة والنزف والإنتان فوراً وأمّن مدخلاً وريدياً.',
          recommendedActionEn: 'Evaluate immediately for shock, hemorrhage, or sepsis and secure IV access.',
          source: 'deterministic_rule',
          requiresAcknowledgment: true,
        });
      } else if (sbp >= 145 || dbp >= 95) {
        signals.push({
          id: `vital-bp-elevated-${sbp}-${dbp}`,
          severity: 'caution',
          domain: 'vital_signs',
          titleAr: `ارتفاع ضغط الدم (${sbp}/${dbp} mmHg)`,
          titleEn: `Elevated Blood Pressure (${sbp}/${dbp} mmHg)`,
          summaryAr: 'ضغط الدم أعلى من النطاق الطبيعي؛ يُنصح بتأكيده ومراعاته عند وصف الأدوية رافعة الضغط.',
          summaryEn: 'Blood pressure is above normal range; confirm reading and avoid pressor medications.',
          involvedItems: [`BP: ${sbp}/${dbp} mmHg`],
          recommendedActionAr: 'تجنب مضادات الاحتقان الفموية وراجع الخطة الخافضة للضغط.',
          recommendedActionEn: 'Avoid systemic decongestants and review antihypertensive plan.',
          source: 'deterministic_rule',
          requiresAcknowledgment: false,
        });
      }
    }
  }

  // Oxygen Saturation (SpO2)
  if (vitals.spo2) {
    const spo2 = parseFloat(String(vitals.spo2).replace(/[^\d.]/g, ''));
    if (!Number.isNaN(spo2) && spo2 > 0 && spo2 <= 100) {
      if (spo2 < 90) {
        signals.push({
          id: `vital-spo2-crit-${spo2}`,
          severity: 'critical',
          domain: 'vital_signs',
          titleAr: `نقص أكسجة دموي حاد (SpO₂ ${spo2}%)`,
          titleEn: `Severe Hypoxemia (SpO₂ ${spo2}%)`,
          summaryAr: 'تشبع الأكسجين دون 90% يمثل حالة طوارئ تنفسية تستوجب تدخلاً فورياً.',
          summaryEn: 'Oxygen saturation below 90% is a respiratory emergency requiring immediate intervention.',
          involvedItems: [`SpO₂: ${spo2}%`],
          recommendedActionAr: 'ابدأ الأكسجين العلاجي فوراً، افحص مجرى الهواء والرئتين، وقيّم الحاجة للإحالة الطارئة.',
          recommendedActionEn: 'Administer supplemental oxygen immediately, assess airway/lungs, and consider urgent transfer.',
          source: 'deterministic_rule',
          requiresAcknowledgment: true,
        });
      } else if (spo2 <= 93) {
        signals.push({
          id: `vital-spo2-warn-${spo2}`,
          severity: 'caution',
          domain: 'vital_signs',
          titleAr: `انخفاض تشبع الأكسجين (SpO₂ ${spo2}%)`,
          titleEn: `Borderline Low Oxygen Saturation (SpO₂ ${spo2}%)`,
          summaryAr: 'تشبع الأكسجين منخفض نسبياً ويتطلب تقييم الجهاز التنفسي.',
          summaryEn: 'Oxygen saturation is borderline low and warrants respiratory assessment.',
          involvedItems: [`SpO₂: ${spo2}%`],
          recommendedActionAr: 'تحقق من وضعية المجس وافحص الأصوات التنفسية ومعدل التنفس.',
          recommendedActionEn: 'Verify probe placement and auscultate lungs / check respiratory rate.',
          source: 'deterministic_rule',
          requiresAcknowledgment: false,
        });
      }
    }
  }

  // Heart Rate (HR)
  if (vitals.hr) {
    const hr = parseFloat(String(vitals.hr).replace(/[^\d.]/g, ''));
    const isChild = ageYears !== null && ageYears < 12;
    if (!Number.isNaN(hr) && hr > 0) {
      if ((!isChild && (hr > 130 || hr < 45)) || (isChild && (hr > 170 || hr < 60))) {
        signals.push({
          id: `vital-hr-crit-${hr}`,
          severity: 'critical',
          domain: 'vital_signs',
          titleAr: `اضطراب حاد في معدل النبض (${hr} نبضة/دقيقة)`,
          titleEn: `Critical Heart Rate (${hr} bpm)`,
          summaryAr: 'معدل النبض خارج الحدود الآمنة ويستوجب تخطيط قلب ECG وتقييم الاستقرار الهيموديناميكي.',
          summaryEn: 'Heart rate is critically abnormal; perform 12-lead ECG and assess hemodynamic stability.',
          involvedItems: [`HR: ${hr} bpm`],
          recommendedActionAr: 'أجرِ تخطيط قلب فوري وراجع الأدوية المؤثرة على النظم القلبي.',
          recommendedActionEn: 'Obtain immediate 12-lead ECG and review rate/rhythm-altering medications.',
          source: 'deterministic_rule',
          requiresAcknowledgment: true,
        });
      } else if (!isChild && (hr > 105 || hr < 55)) {
        signals.push({
          id: `vital-hr-warn-${hr}`,
          severity: 'caution',
          domain: 'vital_signs',
          titleAr: `تغير ملحوظ في النبض (${hr} نبضة/دقيقة)`,
          titleEn: `Abnormal Heart Rate (${hr} bpm)`,
          summaryAr: hr > 105 ? 'تسرع نبض يتطلب استبعاد الحمى، الجفاف، الألم، أو فرط الدرقية.' : 'بطء نبض يتطلب مراجعة حاصرات بيتا.',
          summaryEn: hr > 105 ? 'Tachycardia noted; evaluate for fever, dehydration, pain, or thyrotoxicosis.' : 'Bradycardia noted; review beta-blockers or conduction disease.',
          involvedItems: [`HR: ${hr} bpm`],
          recommendedActionAr: 'اربط النبض ببقية العلامات الحيوية والأدوية الحالية.',
          recommendedActionEn: 'Correlate with blood pressure, temperature, and current medications.',
          source: 'deterministic_rule',
          requiresAcknowledgment: false,
        });
      }
    }
  }

  // Temperature
  if (vitals.temp) {
    const temp = parseFloat(String(vitals.temp).replace(/[^\d.]/g, ''));
    if (!Number.isNaN(temp) && temp > 25 && temp < 45) {
      if (temp >= 40.0 || temp < 35.0 || (ageYears !== null && ageYears < 0.25 && temp >= 38.0)) {
        signals.push({
          id: `vital-temp-crit-${temp}`,
          severity: 'critical',
          domain: 'vital_signs',
          titleAr:
            ageYears !== null && ageYears < 0.25 && temp >= 38.0
              ? `حمى حرجة لدى رضيع دون 3 أشهر (${temp}°C)`
              : `اضطراب حاد في درجة الحرارة (${temp}°C)`,
          titleEn: `Critical Temperature (${temp}°C)`,
          summaryAr: 'درجة الحرارة تستدعي تقييماً عاجلاً لاستبعاد الإنتان أو ضربة الحرارة أو انخفاض الحرارة الشديد.',
          summaryEn: 'Temperature requires urgent evaluation for sepsis, hyperpyrexia, or hypothermia.',
          involvedItems: [`Temp: ${temp}°C`],
          recommendedActionAr: 'ابدأ إجراءات التبريد/التدفئة المناسبة واستقصِ بؤرة الإنتان فوراً.',
          recommendedActionEn: 'Initiate temperature stabilization and urgent sepsis/infection workup.',
          source: 'deterministic_rule',
          requiresAcknowledgment: true,
        });
      } else if (temp >= 38.5) {
        signals.push({
          id: `vital-temp-warn-${temp}`,
          severity: 'caution',
          domain: 'vital_signs',
          titleAr: `حمى مرتفعة (${temp}°C)`,
          titleEn: `High Fever (${temp}°C)`,
          summaryAr: 'ارتفاع حرارة يستدعي تعويض السوائل وتحديد المصدر الالتهابي.',
          summaryEn: 'High fever requiring hydration and identification of infectious source.',
          involvedItems: [`Temp: ${temp}°C`],
          recommendedActionAr: 'احسب جرعة خافض الحرارة بدقة (خصوصاً حسب الوزن لدى الأطفال).',
          recommendedActionEn: 'Verify accurate antipyretic dosing (weight-based for pediatrics).',
          source: 'deterministic_rule',
          requiresAcknowledgment: false,
        });
      }
    }
  }

  // Respiratory Rate (RR)
  if (vitals.rr) {
    const rr = parseFloat(String(vitals.rr).replace(/[^\d.]/g, ''));
    if (!Number.isNaN(rr) && rr > 0 && (rr > 30 || rr < 8)) {
      signals.push({
        id: `vital-rr-crit-${rr}`,
        severity: 'critical',
        domain: 'vital_signs',
        titleAr: `اضطراب حاد في معدل التنفس (${rr} نفس/دقيقة)`,
        titleEn: `Critical Respiratory Rate (${rr} breaths/min)`,
        summaryAr: 'معدل التنفس يدل على ضائقة تنفسية حادة أو تثبيط تنفسي.',
        summaryEn: 'Respiratory rate indicates severe respiratory distress or depression.',
        involvedItems: [`RR: ${rr}/min`],
        recommendedActionAr: 'افحص تشبع الأكسجين ومجرى الهواء فوراً.',
        recommendedActionEn: 'Assess SpO2 and airway patency immediately.',
        source: 'deterministic_rule',
        requiresAcknowledgment: true,
      });
    }
  }

  // Blood Glucose (RBS)
  if (vitals.rbs) {
    const rbs = parseFloat(String(vitals.rbs).replace(/[^\d.]/g, ''));
    if (!Number.isNaN(rbs) && rbs > 0) {
      if (rbs < 65) {
        signals.push({
          id: `vital-rbs-low-${rbs}`,
          severity: 'critical',
          domain: 'vital_signs',
          titleAr: `هبوط سكر الدم الحاد (${rbs} mg/dL)`,
          titleEn: `Severe Hypoglycemia (${rbs} mg/dL)`,
          summaryAr: 'خطر غيبوبة نقص السكر وأذية عصبية — يتطلب تصحيحاً فورياً.',
          summaryEn: 'Risk of hypoglycemic coma and neuroglycopenia — immediate glucose correction required.',
          involvedItems: [`RBS: ${rbs} mg/dL`],
          recommendedActionAr: 'أعطِ كربوهيدرات سريعة الامتصاص أو Dextrose وريدي فوراً وأعد القياس خلال 15 دقيقة.',
          recommendedActionEn: 'Administer fast-acting glucose or IV Dextrose immediately and recheck in 15 min.',
          source: 'deterministic_rule',
          requiresAcknowledgment: true,
        });
      } else if (rbs >= 300) {
        signals.push({
          id: `vital-rbs-high-${rbs}`,
          severity: 'critical',
          domain: 'vital_signs',
          titleAr: `ارتفاع سكر الدم الشديد (${rbs} mg/dL)`,
          titleEn: `Severe Hyperglycemia (${rbs} mg/dL)`,
          summaryAr: 'يستوجب استبعاد الحماض الكيتوني السكري (DKA) أو فرط الأسمولية (HHS).',
          summaryEn: 'Must rule out Diabetic Ketoacidosis (DKA) or Hyperosmolar Hyperglycemic State (HHS).',
          involvedItems: [`RBS: ${rbs} mg/dL`],
          recommendedActionAr: 'افحص كيتونات البول/الدم والشوارد وغازات الدم عند وجود أعراض.',
          recommendedActionEn: 'Check urine/blood ketones, electrolytes, and venous blood gas if symptomatic.',
          source: 'deterministic_rule',
          requiresAcknowledgment: true,
        });
      }
    }
  }

  return signals;
}

// ============================================================================
// 2. Deterministic Medication Safety Engine (Allergies + DDI + Overdose/Lethal)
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

  const bare = norm.match(/^(\d+(?:\.\d+)?)$/);
  return bare ? parseFloat(bare[1]) : null;
}

function evaluateClinicalSafety(
  ctx: ReturnType<typeof normalizeContext>
): CopilotSafetyAlert[] {
  const alerts: CopilotSafetyAlert[] = [];
  const seenIds = new Set<string>();

  const pushAlert = (alert: CopilotSafetyAlert) => {
    if (seenIds.has(alert.id)) return;
    seenIds.add(alert.id);
    alerts.push(alert);
  };

  const allDrugRecords = [
    ...ctx.medications.map((m) => ({
      name: m.drugName,
      norm: normalizeText(`${m.drugName} ${m.genericName || ''}`),
      dosage: m.dosage || '',
      frequency: m.frequency || '',
      fromCurrentList: false,
    })),
    ...ctx.currentMedications.map((s) => ({
      name: s,
      norm: normalizeText(s),
      dosage: s,
      frequency: '',
      fromCurrentList: true,
    })),
  ];

  const allergiesNorm = ctx.allergies.map(normalizeText).filter(Boolean);
  const { ageYears, weightKg } = ctx;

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

  // 2. Duplicate NSAID / Paracetamol Therapy Check
  const nsaidMeds = allDrugRecords.filter(
    (d) =>
      !d.fromCurrentList &&
      /(ibuprofen|diclofenac|voltaren|naproxen|ketorolac|meloxicam|celecoxib|mefenamic|بروفين|فولتارين)/.test(
        d.norm
      )
  );
  if (nsaidMeds.length >= 2) {
    pushAlert({
      id: `dup-nsaid-${nsaidMeds.map((m) => m.name).join('-')}`,
      severity: 'critical_red',
      category: 'duplicate_therapy',
      title: 'تكرار علاجي خطير: الجمع بين مسكنين من فئة NSAIDs',
      message: 'الجمع بين أكثر من مضاد التهاب غير ستيرويدي يضاعف خطر القرحة الهضمية النازفة والقصور الكلوي دون فائدة إضافية.',
      drugsInvolved: nsaidMeds.map((m) => m.name),
      safeAlternative: 'الاكتفاء بمسكن NSAID واحد أو دمجه مع Paracetamol',
    });
  }

  // 3. Drug-to-Drug Interactions (DDI)
  for (const rule of DDI_RULES) {
    const matchA = allDrugRecords.find((d) =>
      rule.groupA.some((k) => d.norm.includes(normalizeText(k)))
    );
    const matchB = allDrugRecords.find(
      (d) => d !== matchA && rule.groupB.some((k) => d.norm.includes(normalizeText(k)))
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

  // 4. Overdose & Lethal Dose Checks (Adult + Pediatric Weight-Based)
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

  // 5. Pediatric & Pregnancy Contraindications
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
// 3. Specialty-Specific Red-Flag & Clinical Notes Engine (Phase 8.2.D & E)
// ============================================================================
function evaluateSpecialtyRedFlagsAndNotes(
  ctx: ReturnType<typeof normalizeContext>
): ClinicalSignal[] {
  const signals: ClinicalSignal[] = [];
  const textBlob = normalizeText(
    `${ctx.chiefComplaint} ${ctx.historyOfPresentIllness} ${ctx.physicalExamination} ${ctx.diagnosis}`
  );
  const medsBlob = normalizeText(ctx.medications.map((m) => m.drugName).join(' '));

  // Pediatric weight check before prescribing
  if (
    (ctx.specialtyId === 'pediatrics' || (ctx.ageYears !== null && ctx.ageYears < 14)) &&
    ctx.medications.length > 0 &&
    !ctx.weightKg
  ) {
    signals.push({
      id: 'ped-missing-weight-rx',
      severity: 'caution',
      domain: 'documentation_reminder',
      specialtyId: ctx.specialtyId,
      titleAr: 'وزن الطفل غير مسجل للتحقق من الجرعات',
      titleEn: 'Pediatric Weight Missing for Dose Verification',
      summaryAr: 'تم إدخال أدوية لطفل دون توثيق الوزن بالكيلوغرام، مما يمنع التحقق الدقيق من سقف الجرعة (mg/kg/day).',
      summaryEn: 'Medications entered for a pediatric patient without documented weight in kg.',
      recommendedActionAr: 'أدخل وزن الطفل في العلامات الحيوية لتفعيل حساب الجرعة الآمنة تلقائياً.',
      recommendedActionEn: 'Enter patient weight in vital signs to enable automated mg/kg safety verification.',
      source: 'deterministic_rule',
      requiresAcknowledgment: false,
    });
  }

  // Specialty-specific red flag detectors
  if (textBlob.length >= 3) {
    // Cardiology / Acute Chest Pain
    if (
      /(chest pain|الم صدر|وجع صدر|ضغط بالصدر|ذبحة)/.test(textBlob) &&
      /(sweating|diaphoresis|تعرق|ضيق نفس|dyspnea|radiation|كتف|فك|hypotension)/.test(textBlob)
    ) {
      signals.push({
        id: 'redflag-acs',
        severity: 'critical',
        domain: 'specialty_red_flag',
        specialtyId: ctx.specialtyId,
        titleAr: 'علامة خطر قلبية: اشتباه متلازمة الشريان التاجي الحادة (ACS)',
        titleEn: 'Cardiac Red Flag: Suspected Acute Coronary Syndrome (ACS)',
        summaryAr: 'ألم صدري مترافق مع أعراض جهازية/تنفسية يستوجب تخطيط قلب فوري خلال 10 دقائق وقياس Troponin.',
        summaryEn: 'Chest pain with autonomic/respiratory features requires immediate 12-lead ECG (<10 min) and Troponin.',
        recommendedActionAr: 'أجرِ ECG فوري، قيّم العلامات الحيوية، واستبعد احتشاء عضلة القلب قبل أي إجراء آخر.',
        recommendedActionEn: 'Perform immediate 12-lead ECG, check vitals, and rule out MI.',
        source: 'deterministic_rule',
        requiresAcknowledgment: true,
      });
    }

    // Dentistry red flags
    if (ctx.specialtyId === 'dentistry') {
      if (/(trismus|dysphagia|صعوبة بلع|تورم تحت اللسان|ludwig|انتفاخ رقبه|حراره)/.test(textBlob)) {
        signals.push({
          id: 'redflag-dental-ludwig',
          severity: 'critical',
          domain: 'specialty_red_flag',
          specialtyId: 'dentistry',
          titleAr: 'إنذار طوارئ أسنان: انتشار التهاب مسافات الرقبة العميقة / Ludwig Angina',
          titleEn: 'Dental Emergency: Deep Neck Space Infection / Airway Risk',
          summaryAr: 'وجود ضزز (Trismus) أو صعوبة بلع أو تورم قاع الفم يهدد مجرى الهواء ويستدعي إحالة جراحية عاجلة.',
          summaryEn: 'Trismus, dysphagia, or floor-of-mouth swelling threatens the airway and requires urgent maxillofacial/hospital transfer.',
          recommendedActionAr: 'قيّم مجرى الهواء فوراً ولا تكتفِ بالمضادات الفموية وحدها.',
          recommendedActionEn: 'Assess airway patency immediately and arrange urgent surgical drainage.',
          source: 'deterministic_rule',
          requiresAcknowledgment: true,
        });
      }
      if (
        /(extraction|خلع|جراحه|surgical)/.test(textBlob) &&
        (ctx.currentMedications.some((m) => /(warfarin|clopidogrel|apixaban|rivaroxaban|aspirin)/i.test(m)) ||
          /(warfarin|clopidogrel|apixaban|rivaroxaban)/.test(medsBlob))
      ) {
        signals.push({
          id: 'caution-dental-anticoag',
          severity: 'high',
          domain: 'specialty_red_flag',
          specialtyId: 'dentistry',
          titleAr: 'تنبيه نزف جراحي: مريض يتناول مميعات دم',
          titleEn: 'Bleeding Risk Alert: Patient on Anticoagulant / Antiplatelet Therapy',
          summaryAr: 'الإجراء السني الجراحي يتطلب فحص INR الحديث وتجهيز وسائل الإرقاء الموضعي (Surgicel / Tranexamic acid).',
          summaryEn: 'Surgical dental extraction requires recent INR check and local hemostatic measures.',
          recommendedActionAr: 'تحقق من INR قبل الخلع وجهّز خياطة وإرقاءً موضعياً.',
          recommendedActionEn: 'Verify recent INR prior to extraction and prepare local hemostasis.',
          source: 'deterministic_rule',
          requiresAcknowledgment: false,
        });
      }
    }

    // OB/GYN red flags
    if (ctx.specialtyId === 'obgyn' || ctx.isPregnant) {
      if (
        /(bleeding|نزف|نزيف)/.test(textBlob) &&
        /(abdominal pain|الم بطن|مغص شديد|دوخه|syncope)/.test(textBlob)
      ) {
        signals.push({
          id: 'redflag-obgyn-ectopic',
          severity: 'critical',
          domain: 'specialty_red_flag',
          specialtyId: 'obgyn',
          titleAr: 'إنذار نسائية حرج: استبعاد الحمل خارج الرحم أو انفصال المشيمة',
          titleEn: 'OB/GYN Critical Red Flag: Rule Out Ectopic Pregnancy / Abruption',
          summaryAr: 'ترافق الألم البطني مع النزف المهبلي يستدعي فحص سونار عاجل وتقييم العلامات الحيوية.',
          summaryEn: 'Abdominal pain with vaginal bleeding requires urgent ultrasound and hemodynamic evaluation.',
          recommendedActionAr: 'أجرِ سونار حوضي فوري واختبار حمل كمي β-hCG وفحص زمرة الدم.',
          recommendedActionEn: 'Perform urgent pelvic ultrasound, quantitative β-hCG, and blood typing.',
          source: 'deterministic_rule',
          requiresAcknowledgment: true,
        });
      }
    }

    // Neurology / Neurosurgery red flags
    if (/(weakness|ضعف نصفي|facial droop|انحراف فم|aphasia|ثقل لسان|thunderclap|صداع مفاجئ عنيف)/.test(textBlob)) {
      signals.push({
        id: 'redflag-neuro-stroke',
        severity: 'critical',
        domain: 'specialty_red_flag',
        specialtyId: ctx.specialtyId,
        titleAr: 'علامة خطر عصبية حادة: اشتباه جلطة دماغية (Stroke) أو نزف تحت العنكبوتية',
        titleEn: 'Neurological Red Flag: Acute Stroke / Subarachnoid Hemorrhage Alert',
        summaryAr: 'الأعراض العصبية البؤرية المفاجئة أو الصداع الصاعق تتطلب تصوير CT دماغ طارئ ضمن النافذة الذهبية.',
        summaryEn: 'Sudden focal neurological deficit or thunderclap headache requires emergent non-contrast head CT.',
        recommendedActionAr: 'وثّق وقت بداية الأعراض بدقة وأحِل المريض فوراً للتصوير المقطعي الطارئ.',
        recommendedActionEn: 'Document exact symptom onset time and arrange immediate emergent head CT.',
        source: 'deterministic_rule',
        requiresAcknowledgment: true,
      });
    }

    // Ophthalmology red flags
    if (ctx.specialtyId === 'ophthalmology' && /(sudden vision loss|فقدان بصر مفاجئ|halos|هالات|painful red eye|الم عين شديد)/.test(textBlob)) {
      signals.push({
        id: 'redflag-ophth-glaucoma',
        severity: 'critical',
        domain: 'specialty_red_flag',
        specialtyId: 'ophthalmology',
        titleAr: 'طوارئ عيون: اشتباه زرق حاد مغلق الزاوية أو انسداد شرياني شبكي',
        titleEn: 'Ophthalmology Emergency: Acute Angle-Closure Glaucoma / Retinal Ischemia',
        summaryAr: 'ألم العين الحاد مع الهالات أو فقدان البصر المفاجئ يهدد العصب البصري خلال ساعات.',
        summaryEn: 'Acute painful eye with halos or sudden vision loss threatens permanent vision within hours.',
        recommendedActionAr: 'قِس ضغط العين (IOP) فوراً وافحص الحدقة وقاع العين.',
        recommendedActionEn: 'Measure intraocular pressure (IOP) immediately and examine pupil/fundus.',
        source: 'deterministic_rule',
        requiresAcknowledgment: true,
      });
    }

    // Urology red flags
    if (ctx.specialtyId === 'urology' && /(scrotal pain|الم خصيه|تورم خصيه|testicular)/.test(textBlob)) {
      signals.push({
        id: 'redflag-uro-torsion',
        severity: 'critical',
        domain: 'specialty_red_flag',
        specialtyId: 'urology',
        titleAr: 'طوارئ مسالك بولية: استبعاد انفتال الخصية (Testicular Torsion)',
        titleEn: 'Urology Emergency: Rule Out Testicular Torsion (<6h Window)',
        summaryAr: 'الألم الصفني الحاد وحيد الجانب يتطلب استبعاد الانفتال جراحياً أو بالدوبلر فوراً.',
        summaryEn: 'Acute unilateral scrotal pain requires immediate Doppler / surgical evaluation to salvage testis.',
        recommendedActionAr: 'لا تؤخر التقييم الجراحي بانتظار التحاليل الروتينية.',
        recommendedActionEn: 'Do not delay urgent surgical/Doppler evaluation.',
        source: 'deterministic_rule',
        requiresAcknowledgment: true,
      });
    }
  }

  // Standard clinical reminder / note (Info / Note)
  if (ctx.medications.length > 0 && ctx.allergies.length === 0) {
    signals.push({
      id: 'note-undocumented-allergies',
      severity: 'info',
      domain: 'documentation_reminder',
      specialtyId: ctx.specialtyId,
      titleAr: 'تذكير توثيقي: حالة التحسس الدوائي غير محددة',
      titleEn: 'Documentation Reminder: Drug Allergy Status Not Recorded',
      summaryAr: 'لا توجد حساسية دوائية مسجلة في ملف المريض؛ يُستحسن تأكيد عدم وجود تحسس (NKDA) قبل اعتماد الوصفة.',
      summaryEn: 'No allergies documented in patient profile; confirm NKDA before finalizing prescription.',
      recommendedActionAr: 'اسأل المريض عن التحسس الدوائي أو ثبّت (لا يوجد تحسس معروف).',
      recommendedActionEn: 'Confirm drug allergy history or record NKDA.',
      source: 'deterministic_rule',
      requiresAcknowledgment: false,
    });
  }

  // Honest safety reference check for unrecognized medications
  for (const med of ctx.medications) {
    const norm = normalizeText(`${med.drugName} ${med.genericName || ''}`);
    const isKnownInDoseDb = DRUG_DOSE_LIMITS.some((r) =>
      r.keywords.some((k) => norm.includes(normalizeText(k)))
    );
    const isKnownInAllergyDb = ALLERGY_CLASSES.some((c) =>
      c.drugKeywords.some((k) => norm.includes(normalizeText(k)))
    );
    const isKnownInDdiDb = DDI_RULES.some(
      (d) =>
        d.groupA.some((k) => norm.includes(normalizeText(k))) ||
        d.groupB.some((k) => norm.includes(normalizeText(k)))
    );
    if (!isKnownInDoseDb && !isKnownInAllergyDb && !isKnownInDdiDb && med.drugName.length >= 3) {
      signals.push({
        id: `note-unknown-ref-${med.drugName}`,
        severity: 'note',
        domain: 'clinical_note',
        specialtyId: ctx.specialtyId,
        titleAr: `ملاحظة مرجعية: ${med.drugName}`,
        titleEn: `Reference Note: ${med.drugName}`,
        summaryAr: 'بيانات السقف الجرعي المرجعية غير مكتملة لهذا المستحضر في القاعدة المحلية — يُرجى التحقق من الجرعة يدوياً.',
        summaryEn: 'Insufficient local dose-ceiling reference data for this agent — verify dosing manually.',
        involvedItems: [med.drugName],
        recommendedActionAr: 'راجع النشرة الدوائية المعتمدة أو BNF/Lexicomp للجرعة الدقيقة.',
        recommendedActionEn: 'Verify exact dosing against BNF / Lexicomp reference.',
        source: 'deterministic_rule',
        requiresAcknowledgment: false,
      });
    }
  }

  return signals;
}

function mapAlertsToClinicalSignals(
  alerts: CopilotSafetyAlert[],
  specialtyId: SpecialtyId
): ClinicalSignal[] {
  return alerts.map((a) => {
    const severity: ClinicalSignalSeverity =
      a.severity === 'critical_red'
        ? 'critical'
        : a.severity === 'warning_amber'
          ? 'caution'
          : 'info';
    const domain =
      a.category === 'allergy'
        ? 'allergy'
        : a.category === 'ddi'
          ? 'drug_interaction'
          : a.category === 'duplicate_therapy'
            ? 'duplicate_therapy'
            : 'medication_dose';

    return {
      id: a.id,
      severity,
      domain,
      specialtyId,
      titleAr: a.title,
      titleEn: a.title,
      summaryAr: a.message,
      summaryEn: a.message,
      involvedItems: a.drugsInvolved,
      recommendedActionAr:
        a.recommendedDose || a.safeAlternative || 'راجع الجرعة والتداخل الدوائي قبل الاعتماد.',
      recommendedActionEn:
        a.recommendedDose || a.safeAlternative || 'Review dosage and interaction before prescribing.',
      safeAlternativeAr: a.safeAlternative,
      safeAlternativeEn: a.safeAlternative,
      source: 'medication_safety_engine',
      requiresAcknowledgment: severity === 'critical',
    };
  });
}

// ============================================================================
// 4. Local Fast Contextual Engine (Chief Complaint -> DDx, Diagnosis -> Workup)
// ============================================================================
interface ComplaintDdxRule {
  keywords: string[];
  ddx: Array<{ label: string; detail: string; probability?: 'مرتفع' | 'متوسط' | 'يجب استبعاده'; redFlags?: string }>;
}

const COMPLAINT_DDX_MAP: ComplaintDdxRule[] = [
  {
    keywords: ['chest pain', 'الم صدر', 'وجع صدر', 'الم في الصدر', 'ضغط بالصدر'],
    ddx: [
      { label: 'Acute Coronary Syndrome (ACS / MI)', detail: 'استبعد الجلطة القلبية فوراً (ECG + Troponin)', probability: 'يجب استبعاده', redFlags: 'تعرق بارد، ضيق نفس، انتشار للذراع الأيسر أو الفك' },
      { label: 'Pulmonary Embolism (PE)', detail: 'عند ضيق التنفس وتسرع النبض', probability: 'يجب استبعاده', redFlags: 'انخفاض SpO2، نفث دموي، جراحة حديثة' },
      { label: 'GERD / Esophageal Spasm', detail: 'يزداد بعد الأكل أو الاستلقاء', probability: 'متوسط' },
      { label: 'Musculoskeletal Chest Pain (Costochondritis)', detail: 'ألم موضعي يزداد بالضغط', probability: 'متوسط' },
    ],
  },
  {
    keywords: ['rlq', 'right lower', 'اسفل يمين البطن', 'الجانب الايمن السفلي', 'زائده'],
    ddx: [
      { label: 'Acute Appendicitis', detail: 'ألم ينتقل للربع السفلي الأيمن + غثيان', probability: 'مرتفع', redFlags: 'صلابة جدار البطن أو ارتداد ألم حاد (Peritonitis)' },
      { label: 'Ureteric Stone (Right)', detail: 'مغص كلوي يمتد للمغبن + بيلة دموية', probability: 'متوسط' },
      { label: 'Ovarian Cyst Torsion / Ectopic Pregnancy', detail: 'استبعد الحمل خارج الرحم لدى الإناث', probability: 'يجب استبعاده', redFlags: 'نزف مهبلي أو هبوط ضغط' },
      { label: 'Mesenteric Lymphadenitis', detail: 'شائع بعد التهاب فيروسي لدى الأطفال', probability: 'متوسط' },
    ],
  },
  {
    keywords: ['ruq', 'right upper', 'اعلى يمين البطن', 'مراره', 'مغص مراري'],
    ddx: [
      { label: 'Acute Calculous Cholecystitis', detail: 'علامة ميرفي موجبة + ألم بعد دسم', probability: 'مرتفع' },
      { label: 'Biliary Colic / Choledocholithiasis', detail: 'يرقان أو ارتفاع ALP/Bilirubin', probability: 'متوسط', redFlags: 'ثلاثي شاركو: حمى + يرقان + ألم (Cholangitis)' },
      { label: 'Peptic Ulcer Disease (PUD)', detail: 'حرقة شرسوفية متكررة', probability: 'متوسط' },
      { label: 'Acute Hepatitis', detail: 'ارتفاع إنزيمات الكبد ALT/AST', probability: 'متوسط' },
    ],
  },
  {
    keywords: ['abdominal pain', 'الم بطن', 'وجع بطن', 'مغص', 'انتفاخ بطن', 'abdominal distension'],
    ddx: [
      { label: 'Acute Gastroenteritis', detail: 'مغص مع إسهال أو إقياء', probability: 'مرتفع' },
      { label: 'Acute Appendicitis', detail: 'مراقبة توضع الألم في RLQ', probability: 'يجب استبعاده' },
      { label: 'Intestinal Obstruction', detail: 'انتفاخ + إمساك مطلق + إقياء', probability: 'يجب استبعاده' },
      { label: 'Peptic Ulcer / Gastritis', detail: 'ألم شرسوفي مرتبط بالطعام', probability: 'متوسط' },
    ],
  },
  {
    keywords: ['fever', 'حمي', 'سخونه', 'حراره', 'ارتفاع حراره'],
    ddx: [
      { label: 'Acute Viral URTI', detail: 'سعال أو رشح أو التهاب حلق', probability: 'مرتفع' },
      { label: 'Urinary Tract Infection (UTI)', detail: 'حرقة بول أو ألم خاصرة', probability: 'متوسط' },
      { label: 'Community-Acquired Pneumonia', detail: 'سعال منتج + تسرع تنفس', probability: 'متوسط' },
      { label: 'Acute Tonsillitis / Otitis Media', detail: 'فحص الحلق والأذن', probability: 'متوسط' },
    ],
  },
  {
    keywords: ['headache', 'صداع', 'الم راس', 'وجع راس'],
    ddx: [
      { label: 'Migraine', detail: 'صداع نابض نصف رأسي + رهاب ضوء', probability: 'مرتفع' },
      { label: 'Tension-Type Headache', detail: 'ضغط ثنائي الجانب حول الرأس', probability: 'مرتفع' },
      { label: 'Hypertensive Urgency', detail: 'قياس ضغط الدم فوراً', probability: 'يجب استبعاده' },
      { label: 'Acute Sinusitis', detail: 'ألم جبهي يزداد بالانحناء للأمام', probability: 'متوسط' },
    ],
  },
  {
    keywords: ['dyspnea', 'shortness of breath', 'ضيق نفس', 'ضيق تنفس', 'كتمه', 'صفير'],
    ddx: [
      { label: 'Bronchial Asthma Exacerbation', detail: 'صفير زفيري + تاريخ ربو', probability: 'مرتفع' },
      { label: 'Acute Decompensated Heart Failure', detail: 'خراخر قاعدية + وذمة ساقين', probability: 'يجب استبعاده' },
      { label: 'Pneumonia', detail: 'حمى + سعال + نقص أكسجة', probability: 'متوسط' },
      { label: 'Pulmonary Embolism', detail: 'بداية مفاجئة + تسرع نبض', probability: 'يجب استبعاده' },
    ],
  },
  {
    keywords: ['dysuria', 'حرقه بول', 'الم تبول', 'كثرة تبول', 'التهاب مجاري'],
    ddx: [
      { label: 'Acute Uncomplicated Cystitis (UTI)', detail: 'حرقة وإلحاح بولي بدون حمى', probability: 'مرتفع' },
      { label: 'Acute Pyelonephritis', detail: 'حمى + ألم خاصرة + قشعريرة', probability: 'يجب استبعاده' },
      { label: 'Urolithiasis (Renal/Ureteric Stone)', detail: 'مغص حاد + بيلة دموية', probability: 'متوسط' },
    ],
  },
  {
    keywords: ['toothache', 'الم سن', 'وجع سن', 'انتفاخ خد', 'لثه'],
    ddx: [
      { label: 'Irreversible Pulpitis', detail: 'ألم عفوي ليلي مستمر مع البارد/الحار', probability: 'مرتفع' },
      { label: 'Periapical Abscess', detail: 'ألم بالقرع والعض + تورم محتمل', probability: 'متوسط' },
      { label: 'Pericoronitis', detail: 'التهاب اللثة حول ضرس العقل', probability: 'متوسط' },
    ],
  },
  {
    keywords: ['blurred vision', 'غواش', 'ضعف نظر', 'احمرار عين', 'الم عين'],
    ddx: [
      { label: 'Acute Angle-Closure Glaucoma', detail: 'طوارئ: ألم حاد + هالات + ارتفاع IOP', probability: 'يجب استبعاده' },
      { label: 'Bacterial / Allergic Conjunctivitis', detail: 'احمرار + إفرازات أو حكة', probability: 'مرتفع' },
      { label: 'Corneal Abrasion / Keratitis', detail: 'فحص بالفلوريسين والمصباح الشقي', probability: 'متوسط' },
    ],
  },
  {
    keywords: ['diarrhea', 'اسهال', 'تقيؤ', 'استفراغ', 'جفاف'],
    ddx: [
      { label: 'Acute Viral Gastroenteritis', detail: 'تقييم درجة الجفاف (ORS أولوية)', probability: 'مرتفع' },
      { label: 'Bacterial Dysentery', detail: 'إسهال دموي/مخاطي + حمى مرتفعة', probability: 'متوسط' },
      { label: 'Intussusception (Pediatrics)', detail: 'مغص متقطع حاد + براز جيلي الكشمش', probability: 'يجب استبعاده' },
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

function buildLocalContextualSuggestions(ctx: ReturnType<typeof normalizeContext>) {
  const complaintBlob = normalizeText(
    `${ctx.chiefComplaint} ${ctx.historyOfPresentIllness} ${ctx.physicalExamination}`
  );
  const diagnosisBlob = normalizeText(ctx.diagnosis);

  const differentialDiagnoses: CopilotSuggestionItem[] = [];
  const rawDifferentials: Array<{
    condition: string;
    probability: 'مرتفع' | 'متوسط' | 'يجب استبعاده';
    keySigns: string;
    redFlags?: string;
  }> = [];
  const recommendedLabs: CopilotSuggestionItem[] = [];
  const recommendedImaging: CopilotSuggestionItem[] = [];
  const recommendedHistopathology: CopilotSuggestionItem[] = [];
  const recommendedTreatments: CopilotSuggestionItem[] = [];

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
          rawDifferentials.push({
            condition: item.label,
            probability: item.probability || 'متوسط',
            keySigns: item.detail,
            redFlags: item.redFlags,
          });
        }
      }
    }
  }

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
            payload: { type: 'pathology', name: histo, urgency: 'routine' },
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
    rawDifferentials: rawDifferentials.slice(0, 5),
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
      const customMapping: Record<string, string> =
        body.columnMapping && typeof body.columnMapping === 'object' ? body.columnMapping : {};

      const mappedRecords: ImportedPatientRecord[] = rawRows.map((row, index) => {
        const keys = Object.keys(row);
        const findMappedOrFuzzy = (targetField: string, candidates: string[]): string => {
          const explicitCol = Object.entries(customMapping).find(
            ([, mappedTarget]) => mappedTarget === targetField
          )?.[0];
          if (explicitCol && row[explicitCol] !== undefined) {
            return String(row[explicitCol] ?? '').trim();
          }
          for (const k of keys) {
            const norm = k.toLowerCase().trim();
            if (candidates.some((c) => norm.includes(c))) {
              return String(row[k] ?? '').trim();
            }
          }
          return '';
        };

        const fullName =
          findMappedOrFuzzy('fullName', ['name', 'patient', 'اسم', 'المريض', 'المراجع', 'الاسم']) ||
          `مراجع مستورد #${index + 1}`;
        const rawAge = findMappedOrFuzzy('age', ['age', 'عمر', 'العمر', 'سنة', 'مواليد']);
        const parsedAge = parseInt(rawAge.replace(/[^\d]/g, ''), 10) || 30;
        const rawGender = findMappedOrFuzzy('gender', ['gender', 'sex', 'جنس', 'الجنس']).toLowerCase();
        const gender: 'male' | 'female' =
          rawGender.includes('f') || rawGender.includes('انثى') || rawGender.includes('أنثى')
            ? 'female'
            : 'male';
        const phone = findMappedOrFuzzy('phone', ['phone', 'mobile', 'tel', 'هاتف', 'موبايل', 'رقم']);
        const diagnosis = findMappedOrFuzzy('diagnosis', ['diag', 'dx', 'تشخيص', 'التشخيص', 'الحالة']);
        const complaint = findMappedOrFuzzy('chiefComplaint', ['complaint', 'cc', 'شكوى', 'الشكوى', 'ملاحظات', 'note']);
        const treatment = findMappedOrFuzzy('medications', ['rx', 'med', 'drug', 'treat', 'علاج', 'دواء', 'وصفة']);
        const allergiesRaw = findMappedOrFuzzy('allergies', ['allerg', 'تحسس', 'حساسية']);
        const visitDate =
          findMappedOrFuzzy('visitDate', ['date', 'تاريخ', 'الزيارة']) ||
          new Date().toISOString().slice(0, 10);

        const knownKeys = [
          'name', 'patient', 'اسم', 'المريض', 'المراجع', 'الاسم',
          'age', 'عمر', 'العمر', 'سنة',
          'gender', 'sex', 'جنس', 'الجنس',
          'phone', 'mobile', 'tel', 'هاتف', 'موبايل', 'رقم',
          'diag', 'dx', 'تشخيص', 'التشخيص',
          'complaint', 'cc', 'شكوى', 'الشكوى',
          'rx', 'med', 'drug', 'treat', 'علاج', 'دواء', 'وصفة',
          'allerg', 'تحسس', 'حساسية',
          'date', 'تاريخ',
        ];

        const unmappedRawFields: Record<string, string> = {};
        for (const k of keys) {
          if (customMapping[k] && customMapping[k] !== 'ignore') continue;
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
            allergies: allergiesRaw
              ? allergiesRaw.split(/[,،;]+/).map((s) => s.trim()).filter(Boolean)
              : [],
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
    // MODE 2: محرك LOGOS Clinical Assistant الحي (يدعم كافة الأنماط)
    // ========================================================================
    if (
      mode === 'copilot_live_analysis' ||
      mode === 'drug-alternatives' ||
      mode === 'differential' ||
      mode === 'orders-advisor'
    ) {
      const rawCtx: PatientClinicalContext = {
        ...(body.patientContext || {}),
        ...(body.context || {}),
        specialtyId:
          body.context?.specialtyId ||
          body.patientContext?.specialtyId ||
          body.specialtyId ||
          'general_surgery',
      };
      const ctx = normalizeContext(rawCtx);
      const specConfig =
        SPECIALTIES_CONFIG[ctx.specialtyId] || SPECIALTIES_CONFIG.general_surgery;

      // 1. فحص الأمان الدوائي والعلامات الحيوية وحالات الخطر التخصصية حتمياً
      const medAlerts = evaluateClinicalSafety(ctx);
      const vitalSignals = evaluateVitalSignsSignals(ctx.vitalSigns, ctx.ageYears);
      const specialtyAndNoteSignals = evaluateSpecialtyRedFlagsAndNotes(ctx);
      const medSignals = mapAlertsToClinicalSignals(medAlerts, ctx.specialtyId);

      const allSignals: ClinicalSignal[] = [
        ...medSignals,
        ...vitalSignals,
        ...specialtyAndNoteSignals,
      ];

      // 2. الاقتراحات السريرية المحلية الفورية
      const suggestions = buildLocalContextualSuggestions(ctx);

      const hasClinicalInput = Boolean(
        ctx.chiefComplaint ||
          ctx.diagnosis ||
          ctx.physicalExamination ||
          ctx.medications.length > 0
      );

      // 3. إثراء ذكي عبر LLM فقط عند وجود نص سريري وعدم كفاية المطابقة المحلية
      const needsAiEnrichment =
        hasClinicalInput &&
        (suggestions.differentialDiagnoses.length === 0 ||
          (ctx.diagnosis && suggestions.recommendedLabs.length === 0)) &&
        Boolean(process.env.OPENAI_API_KEY || process.env.GEMINI_API_KEY);

      if (needsAiEnrichment) {
        const aiPrompt = `You are LOGOS Clinical Assistant, a concise clinical decision support engine (${specConfig.nameEn}).
Return ONLY valid JSON with concise clinical items (NO prose, NO fluff).
Patient: Age ${ctx.ageYears ?? 'N/A'} years, Weight ${ctx.weightKg ?? 'N/A'} kg, Gender ${ctx.gender || 'N/A'}, Allergies: ${ctx.allergies.join(', ') || 'None'}, Chronic: ${ctx.chronicDiseases.join(', ') || 'None'}.
Chief Complaint: ${ctx.chiefComplaint}
Exam: ${ctx.physicalExamination}
Diagnosis: ${ctx.diagnosis}
Medications: ${ctx.medications.map((m) => `${m.drugName} ${m.dosage || ''} ${m.frequency || ''}`).join('; ')}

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
            suggestions.rawDifferentials = parsed.differentialDiagnoses.slice(0, 4).map((d) => ({
              condition: d.label,
              probability: 'متوسط',
              keySigns: d.detail || '',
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
                payload: { type: 'pathology', name: h, urgency: 'routine' },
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
                const newAlert: CopilotSafetyAlert = {
                  id: `ai-alert-${i}-${a.title}`,
                  severity: a.severity === 'critical_red' ? 'critical_red' : 'warning_amber',
                  category: a.category || 'ddi',
                  title: a.title,
                  message: a.message,
                  drugsInvolved: Array.isArray(a.drugsInvolved) ? a.drugsInvolved : [],
                  safeAlternative: a.safeAlternative,
                };
                medAlerts.push(newAlert);
                allSignals.push({
                  id: newAlert.id,
                  severity: newAlert.severity === 'critical_red' ? 'critical' : 'caution',
                  domain: 'drug_interaction',
                  specialtyId: ctx.specialtyId,
                  titleAr: newAlert.title,
                  titleEn: newAlert.title,
                  summaryAr: newAlert.message,
                  summaryEn: newAlert.message,
                  involvedItems: newAlert.drugsInvolved,
                  recommendedActionAr:
                    newAlert.safeAlternative || 'تحقق سريرياً قبل الاعتماد.',
                  recommendedActionEn:
                    newAlert.safeAlternative || 'Verify clinically before prescribing.',
                  safeAlternativeAr: newAlert.safeAlternative,
                  source: 'ai_clinical_review',
                  requiresAcknowledgment: newAlert.severity === 'critical_red',
                });
              }
            });
          }
        }
      }

      const hasCritical = allSignals.some((s) => s.severity === 'critical');
      const hasWarning = allSignals.some(
        (s) => s.severity === 'high' || s.severity === 'caution'
      );
      const hasSuggestions =
        suggestions.differentialDiagnoses.length > 0 ||
        suggestions.recommendedLabs.length > 0 ||
        suggestions.recommendedImaging.length > 0 ||
        suggestions.recommendedTreatments.length > 0 ||
        allSignals.length > 0;

      const status: CopilotLiveAnalysisResponse['status'] = hasCritical
        ? 'critical'
        : hasWarning
          ? 'caution'
          : hasSuggestions
            ? 'active'
            : 'idle';

      const analysis: CopilotLiveAnalysisResponse = {
        status,
        alerts: medAlerts,
        signals: allSignals,
        differentialDiagnoses: suggestions.differentialDiagnoses,
        recommendedLabs: suggestions.recommendedLabs,
        recommendedImaging: suggestions.recommendedImaging,
        recommendedHistopathology: suggestions.recommendedHistopathology,
        recommendedTreatments: suggestions.recommendedTreatments,
        disclaimer: `${CLINICAL_DISCLAIMER_AR} | ${CLINICAL_DISCLAIMER_EN}`,
      };

      // حقول التوافق العكسي مع الاستدعاءات القديمة لـ MedicalAiChatbot
      return NextResponse.json({
        success: true,
        analysis,
        signals: allSignals,
        hasAlert: medAlerts.length > 0 || hasCritical || hasWarning,
        severity: hasCritical ? 'high' : hasWarning ? 'moderate' : 'info',
        alerts: medAlerts.map((a) => ({
          severity: a.severity === 'critical_red' ? 'high' : 'moderate',
          title: a.title,
          mechanism: a.message,
          alternatives: a.safeAlternative ? [a.safeAlternative] : [],
        })),
        differentials: suggestions.rawDifferentials,
        summary: ctx.chiefComplaint
          ? `تحليل أولي للشكوى: ${ctx.chiefComplaint}`
          : 'التشخيص التفريقي المقترح',
        labs: suggestions.recommendedLabs.map((l) => l.label),
        radiology: suggestions.recommendedImaging.map((i) => i.label),
        histopathology: suggestions.recommendedHistopathology.map((h) => h.label),
        rationale: 'الاستقصاءات الموصى بها بناءً على المعطيات السريرية:',
        sources: ['LOGOS Deterministic Safety Rules', 'UpToDate Clinical Reference', 'BNF / Lexicomp'],
        disclaimer: CLINICAL_DISCLAIMER_AR,
      });
    }

    // ========================================================================
    // MODE 3: محادثة LOGOS Clinical Assistant المباشرة
    // ========================================================================
    if (mode === 'copilot_chat' || mode === 'clinical-chat') {
      const message = String(body.message || body.question || '').trim();
      const rawCtx: PatientClinicalContext = {
        ...(body.patientContext || {}),
        ...(body.context || {}),
        specialtyId:
          body.context?.specialtyId ||
          body.patientContext?.specialtyId ||
          body.specialtyId ||
          'general_surgery',
      };
      const ctx = normalizeContext(rawCtx);
      const specConfig =
        SPECIALTIES_CONFIG[ctx.specialtyId] || SPECIALTIES_CONFIG.general_surgery;

      if (!message) {
        return NextResponse.json({ success: false, error: 'الرسالة فارغة' }, { status: 400 });
      }

      const safetyAlerts = evaluateClinicalSafety(ctx);
      const vitalSignals = evaluateVitalSignsSignals(ctx.vitalSigns, ctx.ageYears);
      const specialtySignals = evaluateSpecialtyRedFlagsAndNotes(ctx);
      const allSignals: ClinicalSignal[] = [
        ...mapAlertsToClinicalSignals(safetyAlerts, ctx.specialtyId),
        ...vitalSignals,
        ...specialtySignals,
      ];
      const localHints = buildLocalContextualSuggestions(ctx);

      const chatPrompt = `You are LOGOS Clinical Assistant, a concise Arabic/English clinical decision-support assistant for a physician in ${specConfig.nameEn} (${specConfig.nameAr}).
Rules:
- Be direct, structured in brief clinical bullet points, zero fluff or greetings.
- Use English medical terms alongside clear Arabic explanations.
- Highlight any drug safety/allergy/overdose/vital-sign/red-flag risks immediately if present.
- Never fabricate lethal dose thresholds; state if reference data is incomplete.

Active Patient Context:
- Age/Sex/Weight: ${ctx.ageYears ?? '-'} y / ${ctx.gender || '-'} / ${ctx.weightKg ? `${ctx.weightKg}kg` : '-'}
- Allergies: ${ctx.allergies.join(', ') || 'None'}
- Chronic Diseases: ${ctx.chronicDiseases.join(', ') || 'None'}
- Vitals: BP ${ctx.vitalSigns.bp || '-'}, HR ${ctx.vitalSigns.hr || '-'}, Temp ${ctx.vitalSigns.temp || '-'}, SpO2 ${ctx.vitalSigns.spo2 || '-'}, RBS ${ctx.vitalSigns.rbs || '-'}
- Chief Complaint: ${ctx.chiefComplaint || '-'}
- Examination: ${ctx.physicalExamination || '-'}
- Diagnosis: ${ctx.diagnosis || '-'}
- Active Rx: ${ctx.medications.map((m) => `${m.drugName} ${m.dosage || ''} ${m.frequency || ''}`).join('; ') || 'None'}
- Active Clinical Signals: ${allSignals.map((s) => `[${s.severity.toUpperCase()}] ${s.titleAr}: ${s.summaryAr}`).join(' | ') || 'None'}

Physician Question: ${message}`;

      const aiReply = await callClinicalLLM(chatPrompt, { jsonMode: false, temperature: 0.2 });

      if (aiReply) {
        return NextResponse.json({
          success: true,
          reply: aiReply,
          answer: aiReply,
          alerts: safetyAlerts,
          signals: allSignals,
          sources: ['LOGOS Clinical Knowledge Base', 'UpToDate Reference', 'BNF / Lexicomp'],
          disclaimer: CLINICAL_DISCLAIMER_AR,
        });
      }

      // رد محلي سريري مختصر عند عدم وجود مفتاح API
      const lines: string[] = [];
      const criticalAndWarn = allSignals.filter((s) =>
        ['critical', 'high', 'caution'].includes(s.severity)
      );
      if (criticalAndWarn.length > 0) {
        lines.push('⚠️ تنبيهات الأمان السريري النشطة:');
        criticalAndWarn.forEach((s) => {
          lines.push(
            `• ${s.titleAr}: ${s.summaryAr} — الإجراء المقترح: ${s.recommendedActionAr}`
          );
        });
      }
      if (localHints.differentialDiagnoses.length > 0) {
        lines.push(
          `• التشخيصات التفريقية الأقرب: ${localHints.differentialDiagnoses.map((d) => d.label).join('، ')}`
        );
      }
      if (localHints.recommendedLabs.length > 0 || localHints.recommendedImaging.length > 0) {
        const workup = [
          ...localHints.recommendedLabs.map((l) => l.label),
          ...localHints.recommendedImaging.map((i) => i.label),
        ];
        lines.push(`• الفحوصات المقترحة: ${workup.join('، ')}`);
      }
      if (lines.length === 0) {
        lines.push(
          `لم تتوفر مفاتيح الذكاء الاصطناعي السحابية حالياً؛ اكتب الشكوى أو العلامات الحيوية أو التشخيص أو الدواء داخل الحقول السريرية لتفعيل الفحص الحتمي الفوري للتداخلات والجرعات وعلامات الخطر (${specConfig.nameAr}).`
        );
      }

      const fallbackReply = lines.join('\n');
      return NextResponse.json({
        success: true,
        reply: fallbackReply,
        answer: fallbackReply,
        alerts: safetyAlerts,
        signals: allSignals,
        sources: ['LOGOS Deterministic Safety Engine', 'NICE / UpToDate Protocols'],
        disclaimer: CLINICAL_DISCLAIMER_AR,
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
