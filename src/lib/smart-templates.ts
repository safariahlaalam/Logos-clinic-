// src/lib/smart-templates.ts
// Specialty-specific, optional, editable bilingual templates for all clinical stages.

import { SpecialtyId } from '@/types/logos';

export type TemplateCategory =
  | 'hx'
  | 'examination'
  | 'investigations'
  | 'diagnosis'
  | 'prescription'
  | 'report'
  | 'referral'
  | 'procedure';

export interface SmartMedicalTemplate {
  id: string;
  nameAr: string;
  nameEn: string;
  category: TemplateCategory;
  specialties: Array<SpecialtyId | 'all'>;
  language: 'ar' | 'en' | 'bilingual';
  isCustom?: boolean;
  /** Optional structured payload — only non-empty fields are applied */
  payload: {
    chiefComplaint?: string;
    historyText?: string;
    examText?: string;
    diagnosisText?: string;
    clinicalAdvice?: string;
    reportNotes?: string;
    referralSpecialty?: string;
    referralReason?: string;
    orders?: Array<{
      type: 'lab' | 'radiology' | 'histopathology' | 'procedure';
      name: string;
      urgency?: 'routine' | 'urgent';
      indication?: string;
    }>;
    medications?: Array<{
      drugName: string;
      genericName?: string;
      dosage: string;
      route: string;
      frequency: string;
      duration: string;
      instructions?: string;
    }>;
  };
}

const CUSTOM_TEMPLATES_KEY = 'logos_custom_clinical_templates_v3';

export const BUILTIN_SMART_TEMPLATES: SmartMedicalTemplate[] = [
  {
    id: 'tpl-im-urti',
    nameAr: 'التهاب الجهاز التنفسي العلوي الحاد (URTI)',
    nameEn: 'Acute URTI Standard Workup',
    category: 'hx',
    specialties: ['all', 'internal_medicine', 'pediatrics', 'ent'],
    language: 'bilingual',
    payload: {
      chiefComplaint: 'Sore throat, nasal congestion, and mild fever for 2 days',
      historyText:
        'Onset: 2 days ago. Associated symptoms: dry cough, rhinorrhea, mild malaise. No dyspnea, no chest pain, no hemoptysis. Good oral intake.',
      examText:
        'Afebrile/Low-grade fever. Throat: mildly erythematous pharynx, no exudates. Chest: clear bilaterally, equal air entry, no wheeze or crepitations.',
      diagnosisText: 'Acute Upper Respiratory Tract Infection (J06.9)',
      clinicalAdvice:
        'Adequate hydration, warm fluids, rest. Return immediately if high persistent fever (>48h) or shortness of breath develops.',
    },
  },
  {
    id: 'tpl-cardio-htn',
    nameAr: 'متابعة ارتفاع ضغط الدم الأساسي (HTN)',
    nameEn: 'Hypertension Follow-Up Protocol',
    category: 'examination',
    specialties: ['all', 'internal_medicine', 'cardiology'],
    language: 'bilingual',
    payload: {
      chiefComplaint: 'Routine hypertension follow-up / elevated home BP readings',
      historyText:
        'Medication adherence reviewed. Denies chest pain, orthopnea, PND, focal weakness, or visual blurring. Low-salt diet discussed.',
      examText:
        'CVS: S1+S2 regular, no murmur, no S3/S4. Chest: clear bilaterally. Extremities: no pedal edema. Peripheral pulses intact bilaterally.',
      diagnosisText: 'Essential (Primary) Hypertension (I10)',
      orders: [
        { type: 'lab', name: 'RFT (Urea, Creatinine, eGFR) + Serum Electrolytes', urgency: 'routine', indication: 'Baseline/monitoring HTN' },
        { type: 'lab', name: 'Lipid Profile + FBS + HbA1c', urgency: 'routine', indication: 'Cardiovascular risk stratification' },
        { type: 'procedure', name: '12-Lead Electrocardiogram (ECG)', urgency: 'routine', indication: 'Screen for LVH/ischemia' },
      ],
    },
  },
  {
    id: 'tpl-gi-gerd',
    nameAr: 'الارتجاع المعدي المريئي والتهاب المعدة (GERD)',
    nameEn: 'GERD & Dyspepsia Template',
    category: 'prescription',
    specialties: ['all', 'internal_medicine', 'general_surgery'],
    language: 'bilingual',
    payload: {
      chiefComplaint: 'Epigastric burning pain and acid regurgitation',
      examText: 'Abdomen: soft, mild epigastric tenderness, no guarding or rigidity, no organomegaly.',
      diagnosisText: 'Gastroesophageal Reflux Disease (K21.9)',
      orders: [
        { type: 'lab', name: 'H. pylori Stool Antigen', urgency: 'routine', indication: 'Rule out H. pylori gastritis' },
      ],
      medications: [
        {
          drugName: 'Esomeprazole 40mg Capsule',
          genericName: 'Esomeprazole',
          dosage: '40mg (1 Cap)',
          route: 'PO (Oral)',
          frequency: 'OD AC (قبل الإفطار بـ 30 دقيقة)',
          duration: '14 days',
          instructions: 'Take 30 minutes before breakfast',
        },
      ],
      clinicalAdvice:
        'Avoid spicy/fatty food, late dinners (within 3 hours of sleep), NSAIDs, and smoking.',
    },
  },
  {
    id: 'tpl-uro-uti',
    nameAr: 'التهاب المسالك البولية غير المعقد (UTI)',
    nameEn: 'Uncomplicated UTI Workup',
    category: 'investigations',
    specialties: ['all', 'internal_medicine', 'urology', 'obgyn'],
    language: 'bilingual',
    payload: {
      chiefComplaint: 'Dysuria, urinary frequency, and suprapubic discomfort',
      examText: 'Abdomen: mild suprapubic tenderness. Bilateral renal angles: non-tender (negative CVA tenderness).',
      diagnosisText: 'Uncomplicated Urinary Tract Infection (N39.0)',
      orders: [
        { type: 'lab', name: 'General Urine Examination (GUE) + Culture & Sensitivity', urgency: 'routine', indication: 'Dysuria / suspected UTI' },
        { type: 'radiology', name: 'Abdominal & Pelvic Ultrasound (US)', urgency: 'routine', indication: 'Assess bladder / rule out obstruction' },
      ],
    },
  },
  {
    id: 'tpl-ortho-lbp',
    nameAr: 'ألم أسفل الظهر وعرق النسا (Sciatica)',
    nameEn: 'Lumbar Radiculopathy Template',
    category: 'examination',
    specialties: ['all', 'orthopedics', 'neurology'],
    language: 'bilingual',
    payload: {
      chiefComplaint: 'Low back pain radiating to posterior thigh and calf',
      examText:
        'Paraspinal muscle spasm present. Straight Leg Raise (SLR) positive on affected side. Distal power 5/5, intact perianal sensation, no saddle anesthesia or bowel/bladder dysfunction.',
      diagnosisText: 'Lumbar Disc Herniation with Radiculopathy (M51.16)',
      orders: [
        { type: 'radiology', name: 'MRI Lumbosacral Spine (L-Spine)', urgency: 'routine', indication: 'Persistent radiculopathy' },
      ],
    },
  },
  {
    id: 'tpl-ref-surg',
    nameAr: 'قالب إحالة جراحية عاجلة (Surgical Referral)',
    nameEn: 'Urgent General Surgery Referral',
    category: 'referral',
    specialties: ['all', 'internal_medicine', 'general_surgery'],
    language: 'bilingual',
    payload: {
      referralSpecialty: 'General Surgery (الجراحة العامة)',
      referralReason:
        'Urgent surgical assessment for suspected acute abdomen / localized peritoneal signs.',
    },
  },
  {
    id: 'tpl-report-sickleave',
    nameAr: 'تقرير طبي وإجازة مرضية (Medical Report)',
    nameEn: 'Medical Fitness & Rest Report',
    category: 'report',
    specialties: ['all'],
    language: 'bilingual',
    payload: {
      reportNotes:
        'تم فحص المراجع في العيادة وتبين حاجته إلى راحة طبية لمدة (3) أيام مع الالتزام بالعلاج الموصوف وإعادة المراجعة عند اللزوم.',
    },
  },
];

export function loadCustomTemplates(): SmartMedicalTemplate[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = localStorage.getItem(CUSTOM_TEMPLATES_KEY);
    const parsed = raw ? (JSON.parse(raw) as SmartMedicalTemplate[]) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveCustomTemplate(template: SmartMedicalTemplate): SmartMedicalTemplate[] {
  const existing = loadCustomTemplates().filter((t) => t.id !== template.id);
  const next = [{ ...template, isCustom: true }, ...existing];
  if (typeof window !== 'undefined') {
    try {
      localStorage.setItem(CUSTOM_TEMPLATES_KEY, JSON.stringify(next));
    } catch {
      // ignore storage quota
    }
  }
  return next;
}

export function deleteCustomTemplate(templateId: string): SmartMedicalTemplate[] {
  const next = loadCustomTemplates().filter((t) => t.id !== templateId);
  if (typeof window !== 'undefined') {
    try {
      localStorage.setItem(CUSTOM_TEMPLATES_KEY, JSON.stringify(next));
    } catch {
      // ignore
    }
  }
  return next;
}

/** Removes templates kept in this browser once they have been moved to the clinic server. */
export function clearLocalCustomTemplates(ids: string[]): void {
  if (typeof window === 'undefined' || ids.length === 0) return;
  const drop = new Set(ids);
  try {
    const left = loadCustomTemplates().filter((t) => !drop.has(t.id));
    if (left.length) localStorage.setItem(CUSTOM_TEMPLATES_KEY, JSON.stringify(left));
    else localStorage.removeItem(CUSTOM_TEMPLATES_KEY);
  } catch {
    // ignore storage errors
  }
}

/**
 * Built-in templates plus the clinic's own. Pass `custom` (the clinic-wide list
 * from the server) to use it instead of templates kept only in this browser.
 */
export function getTemplatesForSpecialty(
  specialtyId: SpecialtyId,
  category?: TemplateCategory,
  custom?: SmartMedicalTemplate[]
): SmartMedicalTemplate[] {
  const all = [...(custom ?? loadCustomTemplates()), ...BUILTIN_SMART_TEMPLATES];
  return all.filter((tpl) => {
    const matchesSpec =
      tpl.specialties.includes('all') || tpl.specialties.includes(specialtyId);
    const matchesCat = !category || tpl.category === category;
    return matchesSpec && matchesCat;
  });
}
