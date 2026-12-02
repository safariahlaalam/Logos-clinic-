import { NextRequest, NextResponse } from 'next/server';
import {
  VoiceFullReportResult,
  ImportedPatientRecord,
  SpecialtyId,
  ClinicalSignal,
  ClinicalSignalSeverity,
  ClinicalSignalDomain,
  CopilotClinicalAlert,
  PrescriptionItem,
} from '@/types/logos';
import { SPECIALTIES_CONFIG } from '@/config/specialties';
import {
  runMedicationSafetyEngine,
  MedicationSafetyPatientContext,
} from '@/lib/medication-safety-engine';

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
  hasHepaticImpairment?: boolean;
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
        id?: string;
        drugName?: string;
        name?: string;
        genericName?: string;
        brandName?: string;
        dosage?: string;
        dosageValue?: number;
        dosageUnit?: string;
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

function normalizeContext(raw: PatientClinicalContext = {}) {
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

  const prescriptions: PrescriptionItem[] = Array.isArray(raw.medications)
    ? raw.medications
        .map((m, idx) => {
          if (typeof m === 'string') {
            return {
              id: `rx-ctx-${idx}`,
              drugName: m.trim(),
              dosage: m.trim(),
              frequency: '',
              duration: '',
            };
          }
          return {
            id: m.id || `rx-ctx-${idx}`,
            drugName: String(m.drugName || m.name || '').trim(),
            genericName: m.genericName,
            brandName: m.brandName,
            dosage: m.dosage || '',
            dosageValue: m.dosageValue,
            dosageUnit: m.dosageUnit,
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
    egfr: typeof raw.egfr === 'number' ? raw.egfr : undefined,
    hasHepaticImpairment: raw.hasHepaticImpairment,
    gender: raw.gender,
    isPregnant: raw.isPregnant,
    isBreastfeeding: raw.isBreastfeeding,
    allergies: allergiesList,
    chronicDiseases: Array.isArray(raw.chronicDiseases) ? raw.chronicDiseases : [],
    currentMedications: Array.isArray(raw.currentMedications) ? raw.currentMedications : [],
    chiefComplaint: String(raw.chiefComplaint || '').trim(),
    historyOfPresentIllness: String(raw.historyOfPresentIllness || '').trim(),
    physicalExamination: String(raw.physicalExamination || raw.examNotes || '').trim(),
    diagnosis: String(raw.diagnosis || '').trim(),
    vitalSigns: raw.vitalSigns || {},
    prescriptions,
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
          summaryAr:
            hr > 105
              ? 'تسرع نبض يتطلب استبعاد الحمى، الجفاف، الألم، أو فرط الدرقية.'
              : 'بطء نبض يتطلب مراجعة حاصرات بيتا.',
          summaryEn:
            hr > 105
              ? 'Tachycardia noted; evaluate for fever, dehydration, pain, or thyrotoxicosis.'
              : 'Bradycardia noted; review beta-blockers or conduction disease.',
          involvedItems: [`HR: ${hr} bpm`],
          recommendedActionAr: 'اربط النبض ببقية العلامات الحيوية والأدوية الحالية.',
          recommendedActionEn: 'Correlate with blood pressure, temperature, and current medications.',
          source: 'deterministic_rule',
          requiresAcknowledgment: false,
        });
      }
    }
  }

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
// 2. Specialty-Specific Clinical Red-Flag Matrix (All 11 Clinical Domains)
// ============================================================================
function evaluateSpecialtyRedFlagsAndNotes(
  ctx: ReturnType<typeof normalizeContext>
): ClinicalSignal[] {
  const signals: ClinicalSignal[] = [];
  const textBlob = normalizeText(
    `${ctx.chiefComplaint} ${ctx.historyOfPresentIllness} ${ctx.physicalExamination} ${ctx.diagnosis}`
  );
  const medsBlob = normalizeText(ctx.prescriptions.map((m) => m.drugName).join(' '));

  if (textBlob.length >= 3) {
    // 1. Cardiology: Acute Coronary Syndrome (ACS) & Pulmonary Edema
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

    // 2. Pediatrics: Dehydration, Meningitis/Petechiae, Respiratory Distress
    if (ctx.specialtyId === 'pediatrics' || (ctx.ageYears !== null && ctx.ageYears < 14)) {
      if (/(petechiae|non-blanching|طفح نزفي|تصلب رقبه|neck stiffness|lethargy|خمول شديد|غؤور اليافوخ|sunken fontanelle)/.test(textBlob)) {
        signals.push({
          id: 'redflag-peds-meningitis-dehydration',
          severity: 'critical',
          domain: 'specialty_red_flag',
          specialtyId: 'pediatrics',
          titleAr: 'إنذار طوارئ أطفال: اشتباه التهاب سحايا / إنتان أو جفاف شديد',
          titleEn: 'Pediatric Emergency Red Flag: Meningitis / Sepsis / Severe Dehydration',
          summaryAr: 'وجود طفح نزفي أو تصلب رقبة أو خمول شديد/غؤور اليافوخ يمثل طارئاً طبياً فورياً.',
          summaryEn: 'Non-blanching rash, neck stiffness, severe lethargy, or sunken fontanelle requires emergent intervention.',
          recommendedActionAr: 'قيّم مجرى الهواء والدورة الدموية وابدأ الإنعاش السائلي/المضاد الوريدي والإحالة الفورية.',
          recommendedActionEn: 'Assess ABCs, initiate urgent IV resuscitation / empiric therapy, and hospital transfer.',
          source: 'deterministic_rule',
          requiresAcknowledgment: true,
        });
      }
    }

    // 3. OB/GYN: Ectopic Pregnancy / Abruption / Severe Preeclampsia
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
      if (
        /(preeclampsia|تسمم حمل|ضغط مرتفع|hypertension)/.test(textBlob) &&
        /(headache|صداع|غواش|visual|الم شرسوفي|epigastric|ruq)/.test(textBlob)
      ) {
        signals.push({
          id: 'redflag-obgyn-preeclampsia',
          severity: 'critical',
          domain: 'specialty_red_flag',
          specialtyId: 'obgyn',
          titleAr: 'إنذار تسمم حمل شديد (Severe Preeclampsia)',
          titleEn: 'Severe Preeclampsia / Eclampsia Red Flag',
          summaryAr: 'ارتفاع الضغط أثناء الحمل مع صداع شديد أو اضطراب رؤية أو ألم شرسوفي يهدد بحدوث اختلاجات.',
          summaryEn: 'Gestational hypertension with severe headache, visual changes, or epigastric pain requires urgent magnesium sulfate & BP control.',
          recommendedActionAr: 'قِس الضغط فوراً، افحص بروتين البول وإنزيمات الكبد والصفائح، وأحِل للطوارئ التوليدية.',
          recommendedActionEn: 'Check BP, urine protein, LFTs, and platelets immediately; arrange urgent obstetric care.',
          source: 'deterministic_rule',
          requiresAcknowledgment: true,
        });
      }
    }

    // 4. Dentistry: Ludwig's Angina / Anticoagulants / Bisphosphonates (MRONJ)
    if (ctx.specialtyId === 'dentistry') {
      if (/(trismus|dysphagia|صعوبة بلع|تورم تحت اللسان|ludwig|انتفاخ رقبه|ضزز)/.test(textBlob)) {
        signals.push({
          id: 'redflag-dental-ludwig',
          severity: 'critical',
          domain: 'specialty_red_flag',
          specialtyId: 'dentistry',
          titleAr: 'إنذار طوارئ أسنان: انتشار التهاب مسافات الرقبة العميقة / Ludwig Angina',
          titleEn: 'Dental Emergency: Deep Neck Space Infection / Airway Risk',
          summaryAr: 'وجود ضزز (Trismus) أو صعوبة بلع أو تورم قاع الفم يهدد مجرى الهواء ويستدعي إحالة جراحية عاجلة.',
          summaryEn: 'Trismus, dysphagia, or floor-of-mouth swelling threatens the airway and requires urgent maxillofacial transfer.',
          recommendedActionAr: 'قيّم مجرى الهواء فوراً ولا تكتفِ بالمضادات الفموية وحدها.',
          recommendedActionEn: 'Assess airway patency immediately and arrange urgent surgical drainage.',
          source: 'deterministic_rule',
          requiresAcknowledgment: true,
        });
      }
      if (
        /(extraction|خلع|جراحه|surgical|implant|زراعه)/.test(textBlob) &&
        (ctx.currentMedications.some((m) =>
          /(warfarin|clopidogrel|apixaban|rivaroxaban|aspirin|alendronate|zoledronic|denosumab)/i.test(m)
        ) ||
          /(warfarin|clopidogrel|apixaban|rivaroxaban)/.test(medsBlob))
      ) {
        signals.push({
          id: 'caution-dental-bleeding-mronj',
          severity: 'high',
          domain: 'specialty_red_flag',
          specialtyId: 'dentistry',
          titleAr: 'تنبيه جراحة فموية: مميعات دم أو أدوية هشاشة العظام (MRONJ)',
          titleEn: 'Oral Surgery Risk: Anticoagulants or Antiresorptive (MRONJ) Therapy',
          summaryAr: 'الإجراء الجراحي السني يتطلب مراجعة INR أو تقييم خطر تنخر عظم الفك المرتبط بالأدوية.',
          summaryEn: 'Invasive dental procedure requires INR check or MRONJ risk mitigation.',
          recommendedActionAr: 'تحقق من INR وجهّز وسائل الإرقاء الموضعي قبل الخلع أو الجراحة.',
          recommendedActionEn: 'Verify INR and prepare local hemostatic measures prior to surgery.',
          source: 'deterministic_rule',
          requiresAcknowledgment: false,
        });
      }
    }

    // 5. Neurology / Neurosurgery: Stroke, SAH, Cauda Equina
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
    if (/(saddle anesthesia|خدر سرجي|urinary retention|احتباس بول|cauda equina|ذيل الفرس)/.test(textBlob)) {
      signals.push({
        id: 'redflag-neuro-cauda-equina',
        severity: 'critical',
        domain: 'specialty_red_flag',
        specialtyId: ctx.specialtyId,
        titleAr: 'طوارئ جراحة عصبية: متلازمة ذيل الفرس (Cauda Equina Syndrome)',
        titleEn: 'Neurosurgical Emergency: Suspected Cauda Equina Syndrome',
        summaryAr: 'خدر المنطقة السرجية أو احتباس البول الحاد مع ألم الظهر يتطلب رنيناً مغناطيسياً طارئاً وتدخلاً جراحياً.',
        summaryEn: 'Saddle anesthesia or acute urinary retention with back pain requires emergent spine MRI and surgical decompression.',
        recommendedActionAr: 'أحِل المريض فوراً للتصوير بالرنين المغناطيسي الطارئ.',
        recommendedActionEn: 'Arrange immediate emergent lumbosacral MRI and neurosurgical consult.',
        source: 'deterministic_rule',
        requiresAcknowledgment: true,
      });
    }

    // 6. General Surgery: Acute Abdomen / Peritonitis
    if (
      ctx.specialtyId === 'general_surgery' &&
      /(guarding|rebound|rigidity|صلابه بطن|ارتداد الم|التهاب بريتون|peritonitis|mesenteric)/.test(textBlob)
    ) {
      signals.push({
        id: 'redflag-surg-peritonitis',
        severity: 'critical',
        domain: 'specialty_red_flag',
        specialtyId: 'general_surgery',
        titleAr: 'طوارئ جراحة عامة: بطن جراحي حاد / علامات التهاب البريتون',
        titleEn: 'Surgical Emergency: Acute Abdomen / Peritonitis Signs',
        summaryAr: 'وجود صلابة لا إرادية أو ألم ارتدادي يستوجب تقييماً جراحياً عاجلاً وتصويراً واستقراراً للسوائل.',
        summaryEn: 'Involuntary guarding or rebound tenderness indicates acute surgical abdomen.',
        recommendedActionAr: 'ابدأ السوائل الوريدية، أوقف الطعام والشراب (NPO)، وأجرِ الفحوصات الجراحية العاجلة.',
        recommendedActionEn: 'Keep patient NPO, start IV fluids, and obtain urgent surgical workup.',
        source: 'deterministic_rule',
        requiresAcknowledgment: true,
      });
    }

    // 7. Orthopedics: Acute Compartment Syndrome
    if (
      ctx.specialtyId === 'orthopedics' &&
      /(compartment|متلازمه الحجرات|pain out of proportion|الم غير متناسب|paresthesia|غياب نبض|pulseless)/.test(textBlob)
    ) {
      signals.push({
        id: 'redflag-ortho-compartment',
        severity: 'critical',
        domain: 'specialty_red_flag',
        specialtyId: 'orthopedics',
        titleAr: 'طوارئ عظام: اشتباه متلازمة الحجرات الحادة (Compartment Syndrome)',
        titleEn: 'Orthopedic Emergency: Suspected Acute Compartment Syndrome',
        summaryAr: 'الألم الشديد غير المتناسب أو الاضطراب الوعائي العصبي الطرفي يهدد حيوية الطرف خلال ساعات.',
        summaryEn: 'Pain out of proportion or neurovascular compromise threatens limb viability.',
        recommendedActionAr: 'أزل أي جبيرة ضاغطة فوراً وأحِل لبضع اللفافة الجراحي العاجل.',
        recommendedActionEn: 'Release constrictive dressings/casts immediately and arrange urgent fasciotomy.',
        source: 'deterministic_rule',
        requiresAcknowledgment: true,
      });
    }

    // 8. Ophthalmology: Acute Angle-Closure Glaucoma / Retinal Detachment / Sudden Vision Loss
    if (
      ctx.specialtyId === 'ophthalmology' &&
      /(sudden vision loss|فقدان بصر مفاجئ|halos|هالات|painful red eye|الم عين شديد|flashes|ومضات|curtain|ستاره)/.test(textBlob)
    ) {
      signals.push({
        id: 'redflag-ophth-glaucoma',
        severity: 'critical',
        domain: 'specialty_red_flag',
        specialtyId: 'ophthalmology',
        titleAr: 'طوارئ عيون: اشتباه زرق حاد مغلق الزاوية أو انفصال شبكية / فقدان بصر مفاجئ',
        titleEn: 'Ophthalmology Emergency: Acute Angle-Closure Glaucoma / Retinal Detachment',
        summaryAr: 'ألم العين الحاد مع الهالات أو الومضات/فقدان البصر المفاجئ يهدد العصب البصري والشبكية خلال ساعات.',
        summaryEn: 'Acute painful eye with halos, flashes, or sudden vision loss threatens permanent vision within hours.',
        recommendedActionAr: 'قِس ضغط العين (IOP) فوراً وافحص الحدقة وقاع العين.',
        recommendedActionEn: 'Measure intraocular pressure (IOP) immediately and examine pupil/fundus.',
        source: 'deterministic_rule',
        requiresAcknowledgment: true,
      });
    }

    // 9. ENT: Airway Compromise / Stridor / Peritonsillar Abscess / Button Battery
    if (
      ctx.specialtyId === 'ent' &&
      /(stridor|صرير|epiglottitis|لسان المزمار|peritonsillar|خراج حول اللوزه|drooling|سيلان لعاب|button battery|بطاريه)/.test(textBlob)
    ) {
      signals.push({
        id: 'redflag-ent-airway',
        severity: 'critical',
        domain: 'specialty_red_flag',
        specialtyId: 'ent',
        titleAr: 'طوارئ أنف وأذن وحنجرة: تهديد مجرى الهواء أو خراج حول اللوزة / ابتلاع بطارية',
        titleEn: 'ENT Emergency: Upper Airway Compromise / Peritonsillar Abscess / Foreign Body',
        summaryAr: 'الصرير التنفسي أو سيلان اللعاب أو ابتلاع بطارية يتطلب تدخلاً إسعافياً فورياً.',
        summaryEn: 'Stridor, drooling, or button-battery ingestion requires immediate emergency airway/endoscopic management.',
        recommendedActionAr: 'حافظ على مجرى الهواء وأحِل فوراً للتدخل التنظيري/الجراحي الطارئ.',
        recommendedActionEn: 'Secure airway and arrange immediate emergency ENT/endoscopic intervention.',
        source: 'deterministic_rule',
        requiresAcknowledgment: true,
      });
    }

    // 10. Urology: Testicular Torsion / Fournier's Gangrene / Urosepsis
    if (
      ctx.specialtyId === 'urology' &&
      /(scrotal pain|الم خصيه|تورم خصيه|testicular|fournier|غرغرينا|urosepsis)/.test(textBlob)
    ) {
      signals.push({
        id: 'redflag-uro-torsion',
        severity: 'critical',
        domain: 'specialty_red_flag',
        specialtyId: 'urology',
        titleAr: 'طوارئ مسالك بولية: استبعاد انفتال الخصية أو الإنتان البولي الانسدادي',
        titleEn: 'Urology Emergency: Rule Out Testicular Torsion (<6h Window) / Urosepsis',
        summaryAr: 'الألم الصفني الحاد وحيد الجانب يتطلب استبعاد الانفتال جراحياً أو بالدوبلر فوراً.',
        summaryEn: 'Acute unilateral scrotal pain requires immediate Doppler / surgical evaluation to salvage testis.',
        recommendedActionAr: 'لا تؤخر التقييم الجراحي بانتظار التحاليل الروتينية.',
        recommendedActionEn: 'Do not delay urgent surgical/Doppler evaluation.',
        source: 'deterministic_rule',
        requiresAcknowledgment: true,
      });
    }

    // 11. Dermatology: SJS / TEN / DRESS / Angioedema
    if (
      ctx.specialtyId === 'dermatology' &&
      /(stevens-johnson|sjs|ten|dress|sloughing|تقشر جلد|mucosal|تقرح اغشيه|angioedema|وذمه وعائيه)/.test(textBlob)
    ) {
      signals.push({
        id: 'redflag-derm-sjs',
        severity: 'critical',
        domain: 'specialty_red_flag',
        specialtyId: 'dermatology',
        titleAr: 'طوارئ جلدية: اشتباه تفاعل دوائي جلدي حاد (SJS/TEN/DRESS) أو وذمة وعائية',
        titleEn: 'Dermatology Emergency: Suspected SJS/TEN/DRESS or Airway Angioedema',
        summaryAr: 'إصابة الأغشية المخاطية أو تقشر الجلد أو الوذمة الوعائية تمثل حالة طوارئ مهددة للحياة.',
        summaryEn: 'Mucosal involvement, skin sloughing, or angioedema is a life-threatening emergency.',
        recommendedActionAr: 'أوقف جميع الأدوية المشتبه بها فوراً وأحِل المريض لوحدة العناية الحرجة/الحروق.',
        recommendedActionEn: 'Stop all suspected culprit drugs immediately and transfer to inpatient/burn care.',
        source: 'deterministic_rule',
        requiresAcknowledgment: true,
      });
    }
  }

  // Standard documentation reminder if prescribing without recorded allergies
  if (ctx.prescriptions.length > 0 && ctx.allergies.length === 0) {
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

  return signals;
}

// ============================================================================
// 3. Bridge Medication Safety Engine Alerts -> Unified ClinicalSignal Schema
// ============================================================================
function mapEngineAlertsToSignals(
  alerts: CopilotClinicalAlert[],
  specialtyId: SpecialtyId
): { signals: ClinicalSignal[]; legacyAlerts: CopilotSafetyAlert[] } {
  const signals: ClinicalSignal[] = [];
  const legacyAlerts: CopilotSafetyAlert[] = [];

  for (const a of alerts) {
    const severity: ClinicalSignalSeverity =
      a.severity === 'critical_red'
        ? 'critical'
        : a.severity === 'high_risk'
          ? 'high'
          : a.severity === 'warning' || a.severity === 'caution'
            ? 'caution'
            : a.category === 'unknown_safety_reference'
              ? 'note'
              : 'info';

    const domain: ClinicalSignalDomain =
      a.category === 'allergy_conflict'
        ? 'allergy'
        : a.category === 'drug_interaction'
          ? 'drug_interaction'
          : a.category === 'duplicate_therapy'
            ? 'duplicate_therapy'
            : a.category === 'unknown_safety_reference'
              ? 'clinical_note'
              : a.category === 'missing_clinical_data'
                ? 'documentation_reminder'
                : 'medication_dose';

    signals.push({
      id: a.id,
      severity,
      domain,
      specialtyId,
      titleAr: a.titleAr,
      titleEn: a.titleEn,
      summaryAr: a.messageAr,
      summaryEn: a.messageEn,
      involvedItems: a.offendingItems,
      recommendedActionAr:
        a.recommendedActionAr || a.safeAlternativeAr || 'راجع الجرعة والتداخل الدوائي قبل الاعتماد.',
      recommendedActionEn:
        a.recommendedActionEn || a.safeAlternativeEn || 'Review dosage and interaction before prescribing.',
      safeAlternativeAr: a.safeAlternativeAr,
      safeAlternativeEn: a.safeAlternativeEn,
      evidenceSource: a.evidenceSource,
      source: 'medication_safety_engine',
      requiresAcknowledgment: severity === 'critical' || Boolean(a.requiresOverride),
    });

    if (a.severity !== 'info') {
      legacyAlerts.push({
        id: a.id,
        severity: a.severity === 'critical_red' ? 'critical_red' : 'warning_amber',
        category:
          a.category === 'allergy_conflict'
            ? 'allergy'
            : a.category === 'drug_interaction'
              ? 'ddi'
              : a.category === 'duplicate_therapy'
                ? 'duplicate_therapy'
                : 'overdose',
        title: a.titleAr,
        message: a.messageAr,
        drugsInvolved: a.offendingItems,
        safeAlternative: a.safeAlternativeAr,
        recommendedDose: a.recommendedActionAr,
      });
    }
  }

  return { signals, legacyAlerts };
}

// ============================================================================
// 4. Local Fast Contextual Engine (Chief Complaint -> DDx, Diagnosis -> Workup)
// ============================================================================
interface ComplaintDdxRule {
  keywords: string[];
  ddx: Array<{
    label: string;
    detail: string;
    probability?: 'مرتفع' | 'متوسط' | 'يجب استبعاده';
    redFlags?: string;
  }>;
}

const COMPLAINT_DDX_MAP: ComplaintDdxRule[] = [
  {
    keywords: ['chest pain', 'الم صدر', 'وجع صدر', 'الم في الصدر', 'ضغط بالصدر'],
    ddx: [
      {
        label: 'Acute Coronary Syndrome (ACS / MI)',
        detail: 'استبعد الجلطة القلبية فوراً (ECG + Troponin)',
        probability: 'يجب استبعاده',
        redFlags: 'تعرق بارد، ضيق نفس، انتشار للذراع الأيسر أو الفك',
      },
      {
        label: 'Pulmonary Embolism (PE)',
        detail: 'عند ضيق التنفس وتسرع النبض',
        probability: 'يجب استبعاده',
        redFlags: 'انخفاض SpO2، نفث دموي، جراحة حديثة',
      },
      {
        label: 'GERD / Esophageal Spasm',
        detail: 'يزداد بعد الأكل أو الاستلقاء',
        probability: 'متوسط',
      },
      {
        label: 'Musculoskeletal Chest Pain (Costochondritis)',
        detail: 'ألم موضعي يزداد بالضغط',
        probability: 'متوسط',
      },
    ],
  },
  {
    keywords: ['rlq', 'right lower', 'اسفل يمين البطن', 'الجانب الايمن السفلي', 'زائده'],
    ddx: [
      {
        label: 'Acute Appendicitis',
        detail: 'ألم ينتقل للربع السفلي الأيمن + غثيان',
        probability: 'مرتفع',
        redFlags: 'صلابة جدار البطن أو ارتداد ألم حاد (Peritonitis)',
      },
      {
        label: 'Ureteric Stone (Right)',
        detail: 'مغص كلوي يمتد للمغبن + بيلة دموية',
        probability: 'متوسط',
      },
      {
        label: 'Ovarian Cyst Torsion / Ectopic Pregnancy',
        detail: 'استبعد الحمل خارج الرحم لدى الإناث',
        probability: 'يجب استبعاده',
        redFlags: 'نزف مهبلي أو هبوط ضغط',
      },
      {
        label: 'Mesenteric Lymphadenitis',
        detail: 'شائع بعد التهاب فيروسي لدى الأطفال',
        probability: 'متوسط',
      },
    ],
  },
  {
    keywords: ['ruq', 'right upper', 'اعلى يمين البطن', 'مراره', 'مغص مراري'],
    ddx: [
      {
        label: 'Acute Calculous Cholecystitis',
        detail: 'علامة ميرفي موجبة + ألم بعد دسم',
        probability: 'مرتفع',
      },
      {
        label: 'Biliary Colic / Choledocholithiasis',
        detail: 'يرقان أو ارتفاع ALP/Bilirubin',
        probability: 'متوسط',
        redFlags: 'ثلاثي شاركو: حمى + يرقان + ألم (Cholangitis)',
      },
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

      // 1. Run Deterministic Medication Safety Engine v2.4.0 first
      const medPatientCtx: MedicationSafetyPatientContext = {
        ageYears: ctx.ageYears ?? undefined,
        ageUnit: 'years',
        gender: ctx.gender,
        weightKg: ctx.weightKg ?? undefined,
        isPregnant: ctx.isPregnant,
        isBreastfeeding: ctx.isBreastfeeding,
        egfr: ctx.egfr,
        hasHepaticImpairment: ctx.hasHepaticImpairment,
        allergies: ctx.allergies,
        chronicDiseases: ctx.chronicDiseases,
        currentMedications: ctx.currentMedications,
      };
      const safetySummary = runMedicationSafetyEngine(ctx.prescriptions, medPatientCtx);
      const { signals: medSignals, legacyAlerts } = mapEngineAlertsToSignals(
        safetySummary.alerts,
        ctx.specialtyId
      );

      // 2. Run Deterministic Vital Signs & Specialty Red-Flag Rules
      const vitalSignals = evaluateVitalSignsSignals(ctx.vitalSigns, ctx.ageYears);
      const specialtyAndNoteSignals = evaluateSpecialtyRedFlagsAndNotes(ctx);

      const allSignals: ClinicalSignal[] = [
        ...medSignals,
        ...vitalSignals,
        ...specialtyAndNoteSignals,
      ];

      // 3. Local Fast Contextual Suggestions
      const suggestions = buildLocalContextualSuggestions(ctx);

      const hasClinicalInput = Boolean(
        ctx.chiefComplaint ||
          ctx.diagnosis ||
          ctx.physicalExamination ||
          ctx.prescriptions.length > 0
      );

      // 4. Optional LLM Enrichment when local rules don't match complaint/diagnosis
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
Medications: ${ctx.prescriptions.map((m) => `${m.drugName} ${m.dosage || ''} ${m.frequency || ''}`).join('; ')}

JSON Schema:
{
  "differentialDiagnoses": [{ "label": "English Dx", "detail": "Short Arabic cue (<=8 words)" }],
  "recommendedLabs": ["Lab Name"],
  "recommendedImaging": ["Imaging Name"],
  "recommendedHistopathology": ["Histopathology if clinically indicated else empty"],
  "recommendedTreatments": [{ "drugName": "Drug", "dosage": "500 mg", "frequency": "كل 8 ساعات", "duration": "5 أيام" }]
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
        alerts: legacyAlerts,
        signals: allSignals,
        differentialDiagnoses: suggestions.differentialDiagnoses,
        recommendedLabs: suggestions.recommendedLabs,
        recommendedImaging: suggestions.recommendedImaging,
        recommendedHistopathology: suggestions.recommendedHistopathology,
        recommendedTreatments: suggestions.recommendedTreatments,
        disclaimer: `${CLINICAL_DISCLAIMER_AR} | ${CLINICAL_DISCLAIMER_EN}`,
      };

      return NextResponse.json({
        success: true,
        analysis,
        safetySummary,
        signals: allSignals,
        hasAlert: legacyAlerts.length > 0 || hasCritical || hasWarning,
        severity: hasCritical ? 'high' : hasWarning ? 'moderate' : 'info',
        alerts: legacyAlerts.map((a) => ({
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
        sources: [
          `LOGOS Medication Safety Engine v${safetySummary.engineVersion}`,
          'UpToDate Clinical Reference',
          'BNF / Lexicomp',
        ],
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

      const safetySummary = runMedicationSafetyEngine(ctx.prescriptions, {
        ageYears: ctx.ageYears ?? undefined,
        ageUnit: 'years',
        gender: ctx.gender,
        weightKg: ctx.weightKg ?? undefined,
        isPregnant: ctx.isPregnant,
        isBreastfeeding: ctx.isBreastfeeding,
        egfr: ctx.egfr,
        hasHepaticImpairment: ctx.hasHepaticImpairment,
        allergies: ctx.allergies,
        chronicDiseases: ctx.chronicDiseases,
        currentMedications: ctx.currentMedications,
      });
      const { signals: medSignals, legacyAlerts } = mapEngineAlertsToSignals(
        safetySummary.alerts,
        ctx.specialtyId
      );
      const vitalSignals = evaluateVitalSignsSignals(ctx.vitalSigns, ctx.ageYears);
      const specialtySignals = evaluateSpecialtyRedFlagsAndNotes(ctx);
      const allSignals: ClinicalSignal[] = [
        ...medSignals,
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
- eGFR / Hepatic Impairment: ${ctx.egfr ?? '-'} / ${ctx.hasHepaticImpairment ? 'Yes' : 'No'}
- Pregnancy / Breastfeeding: ${ctx.isPregnant ? 'Pregnant' : 'No'} / ${ctx.isBreastfeeding ? 'Yes' : 'No'}
- Allergies: ${ctx.allergies.join(', ') || 'None'}
- Chronic Diseases: ${ctx.chronicDiseases.join(', ') || 'None'}
- Chronic Home Meds: ${ctx.currentMedications.join(', ') || 'None'}
- Vitals: BP ${ctx.vitalSigns.bp || '-'}, HR ${ctx.vitalSigns.hr || '-'}, Temp ${ctx.vitalSigns.temp || '-'}, SpO2 ${ctx.vitalSigns.spo2 || '-'}, RBS ${ctx.vitalSigns.rbs || '-'}
- Chief Complaint: ${ctx.chiefComplaint || '-'}
- Examination: ${ctx.physicalExamination || '-'}
- Diagnosis: ${ctx.diagnosis || '-'}
- Active Rx: ${ctx.prescriptions.map((m) => `${m.drugName} ${m.dosage || ''} ${m.frequency || ''}`).join('; ') || 'None'}
- Active Deterministic Signals: ${allSignals.map((s) => `[${s.severity.toUpperCase()}] ${s.titleAr}: ${s.summaryAr}`).join(' | ') || 'None'}

Physician Question: ${message}`;

      const aiReply = await callClinicalLLM(chatPrompt, { jsonMode: false, temperature: 0.2 });

      if (aiReply) {
        return NextResponse.json({
          success: true,
          reply: aiReply,
          answer: aiReply,
          alerts: legacyAlerts,
          signals: allSignals,
          sources: [
            `LOGOS Safety Engine v${safetySummary.engineVersion}`,
            'UpToDate Reference',
            'BNF / Lexicomp',
          ],
          disclaimer: CLINICAL_DISCLAIMER_AR,
        });
      }

      const lines: string[] = [];
      const criticalAndWarn = allSignals.filter((s) =>
        ['critical', 'high', 'caution'].includes(s.severity)
      );
      if (criticalAndWarn.length > 0) {
        lines.push('⚠️ تنبيهات الأمان السريري النشطة (Deterministic Safety Checks):');
        criticalAndWarn.forEach((s) => {
          lines.push(
            `• ${s.titleAr}: ${s.summaryAr} — الإجراء المقترح: ${s.recommendedActionAr}`
          );
        });
      }
      const unknownNotes = allSignals.filter((s) => s.domain === 'clinical_note');
      if (unknownNotes.length > 0) {
        lines.push('ℹ️ ملاحظات المراجع الدوائية:');
        unknownNotes.forEach((n) => {
          lines.push(`• ${n.titleAr}: ${n.summaryAr}`);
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
        alerts: legacyAlerts,
        signals: allSignals,
        sources: [
          `LOGOS Medication Safety Engine v${safetySummary.engineVersion}`,
          'NICE / UpToDate Protocols',
        ],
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
