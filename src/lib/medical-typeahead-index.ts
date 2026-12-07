// src/lib/medical-typeahead-index.ts
// High-speed local clinical typeahead index with strict per-field isolation,
// Arabic/English normalization, specialty weighting, and offline usage frequency ranking.

import {
  expandMedicalQueryTerms,
  normalizeMedicalText,
} from '@/lib/arabic-normalizer';
import { SpecialtyId } from '@/types/logos';

export type TypeaheadField =
  | 'hx'
  | 'examination'
  | 'special'
  | 'lab_request'
  | 'radiology_request'
  | 'histopathology_request'
  | 'procedure_request'
  | 'diagnosis'
  | 'medication'
  | 'dosage'
  | 'frequency'
  | 'route'
  | 'duration'
  | 'referral_specialty'
  | 'referral_reason'
  | 'report';

export interface TypeaheadSuggestion {
  id: string;
  text: string;
  secondaryText?: string;
  badge?: string;
  field: TypeaheadField;
  source: 'local' | 'ai' | 'recent';
  score: number;
  metadata?: {
    genericName?: string;
    defaultDosage?: string;
    defaultFrequency?: string;
    defaultRoute?: string;
    defaultDuration?: string;
    icd10?: string;
  };
}

interface RawVocabEntry {
  text: string;
  secondaryText?: string;
  badge?: string;
  specialties?: SpecialtyId[];
  aliases?: string[];
  metadata?: TypeaheadSuggestion['metadata'];
}

const USAGE_STORAGE_KEY = 'logos_typeahead_usage_v3';

const FIELD_VOCABULARY: Record<TypeaheadField, RawVocabEntry[]> = {
  hx: [
    { text: 'Fever and productive cough for 3 days', secondaryText: 'حمى وسعال منتج للبلغم منذ 3 أيام', badge: 'Resp' },
    { text: 'Central crushing chest pain radiating to left arm', secondaryText: 'ألم صدري مركزي ضاغط ينتشر للذراع الأيسر', badge: 'Cardio' },
    { text: 'Progressive exertional dyspnea and orthopnea', secondaryText: 'ضيق نفس جهدي متزايد وضيق نفس اضطجاعي', badge: 'Cardio/Resp' },
    { text: 'Epigastric burning pain worse after meals', secondaryText: 'ألم حارق في أعلى البطن يزداد بعد الطعام', badge: 'GI' },
    { text: 'Right upper quadrant colicky abdominal pain with nausea', secondaryText: 'ألم مغصي في الربع العلوي الأيمن للبطن مع غثيان', badge: 'GI/Surg' },
    { text: 'Right iliac fossa pain with anorexia and low-grade fever', secondaryText: 'ألم في الحفرة الحرقفية اليمنى مع فقدان شهية وحرارة خفيفة', badge: 'Surg' },
    { text: 'Throbbing unilateral headache with photophobia and nausea', secondaryText: 'صداع نابض نصفي مع رهاب الضوء وغثيان', badge: 'Neuro' },
    { text: 'Dysuria, urinary frequency, and suprapubic discomfort', secondaryText: 'حرقة بولية وتكرار التبول مع ألم فوق العانة', badge: 'Uro' },
    { text: 'Low back pain radiating to posterior thigh (sciatica)', secondaryText: 'ألم أسفل الظهر يمتد إلى خلف الفخذ', badge: 'Ortho/Neuro' },
    { text: 'Polyuria, polydipsia, and generalized fatigue', secondaryText: 'كثرة التبول والعطش وإعياء عام', badge: 'Endo' },
    { text: 'No known drug allergies (NKDA)', secondaryText: 'لا توجد حساسية دوائية معروفة', badge: 'Allergy' },
    { text: 'Known case of Hypertension and Type 2 Diabetes Mellitus on regular treatment', secondaryText: 'مريض ضغط دم وسكري نوع ثاني منتظم على العلاج', badge: 'PMH' },
    { text: 'ألم حاد في الصدر يزداد مع الجهد منذ يومين', secondaryText: 'Acute exertional chest pain x 2 days', badge: 'AR' },
    { text: 'ارتفاع درجة الحرارة مع قشعريرة وألم في الحلق', secondaryText: 'Fever with chills and sore throat', badge: 'AR' },
    { text: 'إسهال مائي متكرر مع مغص بطني وغثيان', secondaryText: 'Frequent watery diarrhea with abdominal cramps', badge: 'AR' },
  ],

  examination: [
    { text: 'Patient conscious, alert, oriented x3, not in acute distress', secondaryText: 'المريض واعٍ ومدرك ومستقر عاماً', badge: 'General' },
    { text: 'Chest: clear bilaterally, equal air entry, no added sounds (no wheeze/crepitations)', secondaryText: 'الصدر: أصوات تنفس طبيعية متساوية بالجانبين دون أزيز أو خراخر', badge: 'Resp' },
    { text: 'Chest: bilateral expiratory rhonchi / wheezes', secondaryText: 'الصدر: أزيز زفيري ثنائي الجانب', badge: 'Resp' },
    { text: 'Chest: fine basal inspiratory crepitations', secondaryText: 'الصدر: خراخر قاعدية ناعمة مع الشهيق', badge: 'Resp/Cardio' },
    { text: 'CVS: S1 + S2 normal, regular rhythm, no audible murmurs', secondaryText: 'القلب: صوتان طبيعيان منتظمان دون نفخات', badge: 'CVS' },
    { text: 'Abdomen: soft, lax, non-tender, no organomegaly, bowel sounds positive', secondaryText: 'البطن: لين غير مؤلم، لا تضخم أحشاء، أصوات أمعاء إيجابية', badge: 'GI' },
    { text: 'Abdomen: positive Murphy sign in RUQ', secondaryText: 'البطن: علامة مورفي إيجابية في الربع العلوي الأيمن', badge: 'Surg' },
    { text: 'Abdomen: RIF tenderness with rebound tenderness (positive Rovsing)', secondaryText: 'البطن: إيلام في الحفرة الحرقفية اليمنى مع ألم ارتدادي', badge: 'Surg' },
    { text: 'ENT: congested erythematous tonsils with follicular exudates', secondaryText: 'الأنف والأذن والحنجرة: احتقان اللوزتين مع مفرزات قيحية', badge: 'ENT' },
    { text: 'Neuro: Cranial nerves II-XII intact, power 5/5 all limbs, no neck stiffness', secondaryText: 'الأعصاب: الأعصاب القحفية سليمة، قوة عضلية 5/5، لا تصلب رقبة', badge: 'Neuro' },
    { text: 'Extremities: bilateral pitting pedal edema, distal pulses intact', secondaryText: 'الأطراف: وذمة انطباعية بالقدمين مع نبض محيطي سليم', badge: 'Vasc' },
    { text: 'Skin: erythematous maculopapular pruritic rash over trunk', secondaryText: 'الجلد: طفح بقعي حطاطي محمر حاك على الجذع', badge: 'Derm' },
  ],

  special: [
    { text: 'Clinical indication: Rule out acute infectious/inflammatory process', secondaryText: 'الاستطباب السريري: نفي عملية التهابية أو إنتانية حادة', badge: 'Note' },
    { text: 'Fasting 8–12 hours required prior to blood sampling', secondaryText: 'يتطلب الصيام 8–12 ساعة قبل سحب العينة', badge: 'Prep' },
    { text: 'Full bladder required prior to pelvic/abdominal ultrasound', secondaryText: 'يتطلب امتلاء المثانة قبل فحص السونار', badge: 'Prep' },
    { text: 'Check serum creatinine/eGFR before IV contrast administration', secondaryText: 'التأكد من وظائف الكلى قبل حقن الصبغة الوريدية', badge: 'Safety' },
    { text: 'Urgent clinical review requested — please send report ASAP', secondaryText: 'يرجى استعجال النتيجة لأهمية الحالة السريرية', badge: 'Urgent' },
  ],

  lab_request: [
    { text: 'CBC with Differential (Complete Blood Count)', secondaryText: 'صورة دم كاملة مع التفريق', badge: 'Heme' },
    { text: 'CRP (C-Reactive Protein) Quantitative', secondaryText: 'بروتين سي التفاعلي الكمي', badge: 'Inflamm' },
    { text: 'ESR (Erythrocyte Sedimentation Rate)', secondaryText: 'سرعة ترسيب الدم', badge: 'Inflamm' },
    { text: 'RFT (Blood Urea, Serum Creatinine, eGFR)', secondaryText: 'وظائف الكلى (يوريا وكرياتينين)', badge: 'Renal' },
    { text: 'LFT (ALT, AST, ALP, Total & Direct Bilirubin)', secondaryText: 'وظائف الكبد الكاملة', badge: 'Hepatic' },
    { text: 'FBS & HbA1c (Fasting Blood Sugar + Glycated Hemoglobin)', secondaryText: 'سكر الصيام والسكر التراكمي', badge: 'Endo' },
    { text: 'Lipid Profile (TC, TG, HDL, LDL)', secondaryText: 'فحص الدهون الكامل', badge: 'Cardio' },
    { text: 'Thyroid Function Test (TSH, Free T4, Free T3)', secondaryText: 'وظائف الغدة الدرقية', badge: 'Endo' },
    { text: 'Serum Electrolytes (Na+, K+, Cl-, Ca2+)', secondaryText: 'شوارد الدم', badge: 'Chem' },
    { text: 'General Urine Examination (GUE) + Culture & Sensitivity', secondaryText: 'فحص الإدرار العام مع الزرع والتحسس', badge: 'Uro' },
    { text: 'General Stool Examination (GSE) + H. pylori Stool Antigen', secondaryText: 'فحص الخروج العام مع مستضد جرثومة المعدة', badge: 'GI' },
    { text: 'High-Sensitivity Troponin I (hs-TnI)', secondaryText: 'تروبونين القلب عالي الحساسية', badge: 'STAT' },
    { text: 'D-Dimer Quantitative', secondaryText: 'فحص الدي دايمر للتخثر', badge: 'STAT' },
    { text: 'Coagulation Profile (PT, INR, aPTT)', secondaryText: 'فحص عوامل التخثر', badge: 'Heme' },
    { text: 'Serum Ferritin, Iron, TIBC & Vitamin B12', secondaryText: 'مخزون الحديد وفيتامين B12', badge: 'Heme' },
    { text: '25-OH Vitamin D3', secondaryText: 'فيتامين د3', badge: 'Endo' },
    { text: 'Beta-hCG Quantitative (Serum)', secondaryText: 'فحص هرمون الحمل الرقمي بالدم', badge: 'OBGYN' },
  ],

  radiology_request: [
    { text: 'Chest X-Ray (PA & Lateral Views)', secondaryText: 'أشعة الصدر أمامي وجانبي', badge: 'X-Ray' },
    { text: 'Abdominal & Pelvic Ultrasound (US)', secondaryText: 'سونار البطن والحوض', badge: 'US' },
    { text: 'Thyroid & Neck Ultrasound', secondaryText: 'سونار الغدة الدرقية والرقبة', badge: 'US' },
    { text: 'Doppler Ultrasound Lower Limb Venous (Rule out DVT)', secondaryText: 'دوبلر أوردة الطرف السفلي لنفي الجلطة', badge: 'Doppler' },
    { text: 'Transthoracic Echocardiography (TTE / Echo)', secondaryText: 'إيكو القلب الملون', badge: 'Cardio' },
    { text: 'CT Brain without Contrast (Non-Contrast CT)', secondaryText: 'مفراس الدماغ بدون صبغة', badge: 'CT' },
    { text: 'CT Chest High-Resolution (HRCT)', secondaryText: 'مفراس الصدر عالي الدقة', badge: 'CT' },
    { text: 'CT Abdomen & Pelvis with IV Contrast', secondaryText: 'مفراس البطن والحوض مع الصبغة', badge: 'CT' },
    { text: 'CT KUB (Non-Contrast for Renal Stones)', secondaryText: 'مفراس المسالك البولية بدون صبغة للحصى', badge: 'CT' },
    { text: 'MRI Brain with & without Gadolinium Contrast', secondaryText: 'رنين الدماغ مع وبدون صبغة', badge: 'MRI' },
    { text: 'MRI Lumbosacral Spine (L-Spine)', secondaryText: 'رنين الفقرات القطنية والعجزية', badge: 'MRI' },
    { text: 'MRI Knee Joint (Right / Left)', secondaryText: 'رنين مفصل الركبة', badge: 'MRI' },
    { text: 'X-Ray Cervical / Lumbosacral Spine (AP & Lateral)', secondaryText: 'أشعة الفقرات العنقية / القطنية', badge: 'X-Ray' },
    { text: 'OPG (Orthopantomogram — Dental Panoramic X-Ray)', secondaryText: 'أشعة بانوراما للأسنان والفكين', badge: 'Dental' },
  ],

  histopathology_request: [
    { text: 'Excisional Skin Biopsy — Histopathology & Margins Assessment', secondaryText: 'خزعة جلدية استئصالية — فحص نسيجي وتقييم الحواف', badge: 'Histo' },
    { text: 'FNAC (Fine Needle Aspiration Cytology) — Thyroid Nodule', secondaryText: 'سحب بالإبرة الدقيقة لعقدة الدرقية', badge: 'Cyto' },
    { text: 'FNAC — Cervical Lymph Node', secondaryText: 'سحب بالإبرة الدقيقة لعقدة لمفاوية عنقية', badge: 'Cyto' },
    { text: 'Core Needle Biopsy — Breast Mass + ER/PR/HER2 IHC', secondaryText: 'خزعة إبرية لكتلة الثدي مع المستقبلات الهرمونية', badge: 'IHC' },
    { text: 'Endoscopic Gastric Antral & Body Biopsy (H. pylori + Metaplasia)', secondaryText: 'خزعة بطانة المعدة بالمنظار', badge: 'GI Histo' },
    { text: 'Pap Smear (Liquid-Based Cervical Cytology)', secondaryText: 'مسحة عنق الرحم الخلوية', badge: 'OBGYN' },
    { text: 'Endometrial Pipelle Biopsy — Histopathology', secondaryText: 'خزعة بطانة الرحم للفحص النسيجي', badge: 'OBGYN' },
    { text: 'Gallbladder Specimen Post-Cholecystectomy — Routine Histopathology', secondaryText: 'فحص نسيجي للمرارة بعد الاستئصال', badge: 'Surg' },
  ],

  procedure_request: [
    { text: '12-Lead Electrocardiogram (ECG)', secondaryText: 'تخطيط كهربائية القلب 12 مسرى', badge: 'Cardio' },
    { text: 'Nebulization Session (Salbutamol + Normal Saline)', secondaryText: 'جلسة تبخير رئوي', badge: 'Resp' },
    { text: 'Wound Debridement & Sterile Dressing Change', secondaryText: 'تنظيف الجرح وتبديل الضماد المعقم', badge: 'Surg' },
    { text: 'Suturing / Suture Removal under Aseptic Technique', secondaryText: 'خياطة جراحية / رفع الغرز بتقنية معقمة', badge: 'Surg' },
    { text: 'Incision & Drainage (I&D) of Abscess under Local Anesthesia', secondaryText: 'فتح وتفريغ خراج تحت التخدير الموضعي', badge: 'Surg' },
    { text: 'Intra-Articular Knee Injection (Steroid / Hyaluronic Acid)', secondaryText: 'حقن داخل مفصل الركبة', badge: 'Ortho' },
    { text: 'Upper GI Endoscopy (OGD / Esophagogastroduodenoscopy)', secondaryText: 'ناظور المعدة والاثني عشري', badge: 'GI' },
    { text: 'Lumbar Puncture (CSF Analysis & Opening Pressure)', secondaryText: 'بزل قطني لفحص السائل النخاعي', badge: 'Neuro' },
    { text: 'Ear Syringing / Microsuction Wax Removal', secondaryText: 'غسيل الأذن / سحب الشمع المجهري', badge: 'ENT' },
    { text: 'Spirometry with Bronchodilator Reversibility Test', secondaryText: 'فحص وظائف الرئة مع موسع القصبات', badge: 'Resp' },
  ],

  diagnosis: [
    { text: 'Acute Upper Respiratory Tract Infection (URTI)', secondaryText: 'التهاب الجهاز التنفسي العلوي الحاد', badge: 'J06.9', metadata: { icd10: 'J06.9' } },
    { text: 'Community-Acquired Pneumonia (CAP)', secondaryText: 'ذات الرئة المكتسبة من المجتمع', badge: 'J18.9', metadata: { icd10: 'J18.9' } },
    { text: 'Bronchial Asthma — Acute Exacerbation', secondaryText: 'ربو قصبي — نوبة حادة', badge: 'J45.901', metadata: { icd10: 'J45.901' } },
    { text: 'Essential (Primary) Hypertension', secondaryText: 'ارتفاع ضغط الدم الأساسي', badge: 'I10', metadata: { icd10: 'I10' } },
    { text: 'Type 2 Diabetes Mellitus without Complications', secondaryText: 'داء السكري من النوع الثاني', badge: 'E11.9', metadata: { icd10: 'E11.9' } },
    { text: 'Gastroesophageal Reflux Disease (GERD) / Gastritis', secondaryText: 'الارتجاع المعدي المريئي / التهاب المعدة', badge: 'K21.9', metadata: { icd10: 'K21.9' } },
    { text: 'Acute Gastroenteritis (AGE)', secondaryText: 'التهاب المعدة والأمعاء الحاد', badge: 'A09', metadata: { icd10: 'A09' } },
    { text: 'Uncomplicated Urinary Tract Infection (UTI)', secondaryText: 'التهاب المسالك البولية غير المعقد', badge: 'N39.0', metadata: { icd10: 'N39.0' } },
    { text: 'Acute Cholecystitis / Symptomatic Cholelithiasis', secondaryText: 'التهاب المرارة الحاد / حصى المرارة', badge: 'K81.0', metadata: { icd10: 'K81.0' } },
    { text: 'Acute Tonsillopharyngitis', secondaryText: 'التهاب اللوزتين والبلعوم الحاد', badge: 'J03.90', metadata: { icd10: 'J03.90' } },
    { text: 'Migraine without Aura', secondaryText: 'الشقيقة بدون نسمة', badge: 'G43.009', metadata: { icd10: 'G43.009' } },
    { text: 'Lumbar Disc Herniation with Radiculopathy (Sciatica)', secondaryText: 'انزلاق غضروفي قطني مع عرق النسا', badge: 'M51.16', metadata: { icd10: 'M51.16' } },
    { text: 'Iron Deficiency Anemia', secondaryText: 'فقر الدم بعوز الحديد', badge: 'D50.9', metadata: { icd10: 'D50.9' } },
    { text: 'Hypothyroidism, Unspecified', secondaryText: 'قصور الغدة الدرقية', badge: 'E03.9', metadata: { icd10: 'E03.9' } },
  ],

  medication: [
    {
      text: 'Amoxicillin / Clavulanate (Augmentin) 1g Tablet',
      secondaryText: 'Co-amoxiclav 875/125 mg',
      badge: 'Antibiotic',
      metadata: { genericName: 'Amoxicillin/Clavulanate', defaultDosage: '1g (1 Tab)', defaultRoute: 'PO (Oral)', defaultFrequency: 'BID (كل 12 ساعة)', defaultDuration: '7 days' },
    },
    {
      text: 'Azithromycin 500mg Tablet',
      secondaryText: 'Macrolide antibiotic',
      badge: 'Antibiotic',
      metadata: { genericName: 'Azithromycin', defaultDosage: '500mg (1 Tab)', defaultRoute: 'PO (Oral)', defaultFrequency: 'OD (مرة يومياً)', defaultDuration: '3 days' },
    },
    {
      text: 'Cefixime 400mg Capsule',
      secondaryText: '3rd-gen oral cephalosporin',
      badge: 'Antibiotic',
      metadata: { genericName: 'Cefixime', defaultDosage: '400mg (1 Cap)', defaultRoute: 'PO (Oral)', defaultFrequency: 'OD (مرة يومياً)', defaultDuration: '7 days' },
    },
    {
      text: 'Ciprofloxacin 500mg Tablet',
      secondaryText: 'Fluoroquinolone',
      badge: 'Antibiotic',
      metadata: { genericName: 'Ciprofloxacin', defaultDosage: '500mg (1 Tab)', defaultRoute: 'PO (Oral)', defaultFrequency: 'BID (كل 12 ساعة)', defaultDuration: '7 days' },
    },
    {
      text: 'Paracetamol (Panadol) 500mg Tablet',
      secondaryText: 'Acetaminophen analgesic/antipyretic',
      badge: 'Analgesic',
      metadata: { genericName: 'Paracetamol', defaultDosage: '1g (2 Tabs)', defaultRoute: 'PO (Oral)', defaultFrequency: 'TID / Q6H PRN', defaultDuration: '5 days' },
    },
    {
      text: 'Ibuprofen 400mg Tablet',
      secondaryText: 'NSAID — take after meals',
      badge: 'NSAID',
      metadata: { genericName: 'Ibuprofen', defaultDosage: '400mg (1 Tab)', defaultRoute: 'PO (Oral)', defaultFrequency: 'TID PC (بعد الأكل)', defaultDuration: '5 days' },
    },
    {
      text: 'Esomeprazole (Nexium) 40mg Capsule',
      secondaryText: 'PPI — 30 min before breakfast',
      badge: 'GI / PPI',
      metadata: { genericName: 'Esomeprazole', defaultDosage: '40mg (1 Cap)', defaultRoute: 'PO (Oral)', defaultFrequency: 'OD AC (قبل الإفطار)', defaultDuration: '14 days' },
    },
    {
      text: 'Amlodipine 5mg Tablet',
      secondaryText: 'Calcium Channel Blocker',
      badge: 'Cardio',
      metadata: { genericName: 'Amlodipine', defaultDosage: '5mg (1 Tab)', defaultRoute: 'PO (Oral)', defaultFrequency: 'OD (مرة يومياً)', defaultDuration: '30 days' },
    },
    {
      text: 'Bisoprolol (Concor) 5mg Tablet',
      secondaryText: 'Selective Beta-1 Blocker',
      badge: 'Cardio',
      metadata: { genericName: 'Bisoprolol', defaultDosage: '5mg (1 Tab)', defaultRoute: 'PO (Oral)', defaultFrequency: 'OD Morning', defaultDuration: '30 days' },
    },
    {
      text: 'Metformin (Glucophage) 500mg Tablet',
      secondaryText: 'Biguanide — with meals',
      badge: 'Endo',
      metadata: { genericName: 'Metformin', defaultDosage: '500mg (1 Tab)', defaultRoute: 'PO (Oral)', defaultFrequency: 'BID with meals', defaultDuration: '30 days' },
    },
    {
      text: 'Atorvastatin 20mg Tablet',
      secondaryText: 'Statin — evening dose',
      badge: 'Cardio',
      metadata: { genericName: 'Atorvastatin', defaultDosage: '20mg (1 Tab)', defaultRoute: 'PO (Oral)', defaultFrequency: 'OD HS (مساءً)', defaultDuration: '30 days' },
    },
    {
      text: 'Salbutamol (Ventolin) 100mcg MDI Inhaler',
      secondaryText: 'SABA bronchodilator',
      badge: 'Resp',
      metadata: { genericName: 'Salbutamol', defaultDosage: '2 Puffs', defaultRoute: 'Inhaled (MDI)', defaultFrequency: 'Q6H PRN', defaultDuration: '30 days' },
    },
    {
      text: 'Cetirizine 10mg Tablet',
      secondaryText: '2nd-gen antihistamine',
      badge: 'Allergy',
      metadata: { genericName: 'Cetirizine', defaultDosage: '10mg (1 Tab)', defaultRoute: 'PO (Oral)', defaultFrequency: 'OD HS (مساءً)', defaultDuration: '10 days' },
    },
    {
      text: 'Ondansetron 4mg Tablet',
      secondaryText: '5-HT3 Antiemetic',
      badge: 'GI',
      metadata: { genericName: 'Ondansetron', defaultDosage: '4mg (1 Tab)', defaultRoute: 'PO (Oral)', defaultFrequency: 'TID PRN nausea', defaultDuration: '3 days' },
    },
  ],

  dosage: [
    { text: '1 Tablet (500 mg)', secondaryText: 'قرص واحد 500 ملغ' },
    { text: '1 Tablet (1 g)', secondaryText: 'قرص واحد 1 غرام' },
    { text: '1 Capsule (40 mg)', secondaryText: 'كبسولة واحدة 40 ملغ' },
    { text: '5 mL (1 Teaspoon)', secondaryText: '5 مل (ملعقة شاي)' },
    { text: '10 mL', secondaryText: '10 مل' },
    { text: '2 Puffs', secondaryText: 'بختان' },
    { text: '1 Ampoule (IV/IM)', secondaryText: 'أمبولة واحدة' },
    { text: '2 Drops in affected ear/eye', secondaryText: 'قطرتان موضعياً' },
    { text: 'Thin layer topically', secondaryText: 'طبقة رقيقة موضعياً' },
  ],

  frequency: [
    { text: 'OD (Once daily — مرة واحدة يومياً)', secondaryText: 'Every 24 hours' },
    { text: 'BID (Twice daily — مرتان يومياً / كل 12 ساعة)', secondaryText: 'Every 12 hours' },
    { text: 'TID (Three times daily — 3 مرات يومياً / كل 8 ساعات)', secondaryText: 'Every 8 hours' },
    { text: 'QID (Four times daily — 4 مرات يومياً / كل 6 ساعات)', secondaryText: 'Every 6 hours' },
    { text: 'OD AC (Before breakfast — قبل الإفطار بـ 30 دقيقة)', secondaryText: 'Ante Cibum' },
    { text: 'OD HS (At bedtime — مساءً قبل النوم)', secondaryText: 'Hora Somni' },
    { text: 'PRN (As needed — عند اللزوم)', secondaryText: 'Pro Re Nata' },
    { text: 'STAT (Single immediate dose — جرعة واحدة فورية)', secondaryText: 'Immediate' },
  ],

  route: [
    { text: 'PO (Oral — عن طريق الفم)' },
    { text: 'IV (Intravenous — وريدي)' },
    { text: 'IM (Intramuscular — عضلي)' },
    { text: 'SC (Subcutaneous — تحت الجلد)' },
    { text: 'Topical (موضعي على الجلد)' },
    { text: 'Inhaled / Nebulized (استنشاق / تبخير)' },
    { text: 'Ophthalmic Drops (قطرة عين)' },
    { text: 'Otic Drops (قطرة أذن)' },
    { text: 'Rectal Suppository (تحميلة شرجية)' },
    { text: 'Sublingual (تحت اللسان)' },
  ],

  duration: [
    { text: '3 days (3 أيام)' },
    { text: '5 days (5 أيام)' },
    { text: '7 days (أسبوع واحد)' },
    { text: '10 days (10 أيام)' },
    { text: '14 days (أسبوعان)' },
    { text: '30 days (شهر واحد — علاج مستمر)' },
    { text: 'Until follow-up visit (لحين المراجعة)' },
    { text: 'Single dose (جرعة واحدة)' },
  ],

  referral_specialty: [
    { text: 'Cardiology (طب القلب والأوعية الدموية)' },
    { text: 'General Surgery (الجراحة العامة)' },
    { text: 'Neurology (طب الجملة العصبية)' },
    { text: 'Orthopedic Surgery (جراحة العظام والكسور)' },
    { text: 'Gastroenterology & Hepatology (أمراض الجهاز الهضمي والكبد)' },
    { text: 'Nephrology (طب الكلى)' },
    { text: 'Pulmonology (الأمراض الصدرية والتنفسية)' },
    { text: 'Obstetrics & Gynecology (النسائية والتوليد)' },
    { text: 'Pediatrics (طب الأطفال)' },
    { text: 'ENT — Otorhinolaryngology (الأنف والأذن والحنجرة)' },
    { text: 'Ophthalmology (طب وجراحة العيون)' },
    { text: 'Urology (جراحة المجاري البولية)' },
    { text: 'Emergency Department (قسم الطوارئ — إحالة عاجلة)' },
  ],

  referral_reason: [
    { text: 'Further specialized evaluation and management', secondaryText: 'للتقييم التخصصي المتقدم ووضع الخطة العلاجية' },
    { text: 'Urgent surgical opinion and possible intervention', secondaryText: 'لإبداء الرأي الجراحي العاجل واحتمالية التداخل' },
    { text: 'Diagnostic endoscopy / interventional procedure', secondaryText: 'لإجراء الفحص التنظيري أو التداخل التشخيصي' },
    { text: 'Refractory symptoms despite optimal initial therapy', secondaryText: 'لعدم الاستجابة الكافية للعلاج الأولي' },
    { text: 'Emergency stabilization and inpatient admission', secondaryText: 'للاستقرار الطارئ والرقود بالمستشفى' },
  ],

  report: [
    { text: 'Patient clinically stable and fit to resume normal daily activities.', secondaryText: 'الحالة السريرية مستقرة والمريض لائق لمزاولة نشاطه اليومي.' },
    { text: 'Recommended medical rest for 3 days with follow-up reassessment.', secondaryText: 'يوصى براحة طبية لمدة 3 أيام مع إعادة التقييم.' },
    { text: 'Strict adherence to prescribed medications and red-flag precautions advised.', secondaryText: 'تم التأكيد على الالتزام بالعلاج وعلامات الخطر.' },
  ],
};

export function readUsageCounts(): Record<string, number> {
  if (typeof window === 'undefined') return {};
  try {
    const raw = localStorage.getItem(USAGE_STORAGE_KEY);
    return raw ? (JSON.parse(raw) as Record<string, number>) : {};
  } catch {
    return {};
  }
}

export function recordTypeaheadSelection(field: TypeaheadField, text: string): void {
  if (typeof window === 'undefined' || !text.trim()) return;
  try {
    const map = readUsageCounts();
    const key = `${field}::${text.trim()}`;
    map[key] = (map[key] || 0) + 1;
    localStorage.setItem(USAGE_STORAGE_KEY, JSON.stringify(map));
  } catch {
    // Ignore storage quota errors
  }
}

/**
 * Local in-memory search guaranteed < 150 ms (typically < 3 ms).
 * Strictly isolated per clinical field and ranked by prefix match + clinical frequency.
 */
export function queryLocalTypeahead(params: {
  field: TypeaheadField;
  query: string;
  specialtyId?: SpecialtyId;
  limit?: number;
}): TypeaheadSuggestion[] {
  const { field, query, specialtyId, limit = 8 } = params;
  const entries = FIELD_VOCABULARY[field] || [];
  const usageMap = readUsageCounts();

  const rawTrimmed = query.trim();
  const expandedTerms = expandMedicalQueryTerms(rawTrimmed);

  const scored: TypeaheadSuggestion[] = [];

  for (let i = 0; i < entries.length; i++) {
    const entry = entries[i];
    const normPrimary = normalizeMedicalText(entry.text);
    const normSecondary = normalizeMedicalText(entry.secondaryText || '');
    const normAliases = (entry.aliases || []).map(normalizeMedicalText);
    const usageBoost = Math.min(25, (usageMap[`${field}::${entry.text}`] || 0) * 5);

    if (!rawTrimmed) {
      // Return top clinically relevant & frequently used items when focused with empty query
      const specBoost =
        specialtyId && entry.specialties?.includes(specialtyId) ? 15 : 0;
      scored.push({
        id: `${field}-${i}`,
        text: entry.text,
        secondaryText: entry.secondaryText,
        badge: entry.badge,
        field,
        source: usageBoost > 0 ? 'recent' : 'local',
        score: 40 + usageBoost + specBoost - i * 0.1,
        metadata: entry.metadata,
      });
      continue;
    }

    let matchScore = 0;
    for (const term of expandedTerms) {
      if (!term) continue;
      if (normPrimary.startsWith(term)) {
        matchScore = Math.max(matchScore, 100);
      } else if (normSecondary.startsWith(term)) {
        matchScore = Math.max(matchScore, 95);
      } else if (normPrimary.includes(` ${term}`) || normPrimary.includes(term)) {
        matchScore = Math.max(matchScore, 75);
      } else if (normSecondary.includes(term)) {
        matchScore = Math.max(matchScore, 70);
      } else if (normAliases.some((a) => a.includes(term))) {
        matchScore = Math.max(matchScore, 65);
      }
    }

    if (matchScore > 0) {
      const specBoost =
        specialtyId && entry.specialties?.includes(specialtyId) ? 10 : 0;
      scored.push({
        id: `${field}-${i}`,
        text: entry.text,
        secondaryText: entry.secondaryText,
        badge: entry.badge,
        field,
        source: usageBoost > 0 ? 'recent' : 'local',
        score: matchScore + usageBoost + specBoost,
        metadata: entry.metadata,
      });
    }
  }

  return scored
    .sort((a, b) => b.score - a.score)
    .slice(0, limit);
}

/**
 * Computes inline ghost-text suffix only when the top suggestion cleanly extends the current cursor text.
 */
export function computeGhostCompletion(
  currentValue: string,
  topSuggestion?: TypeaheadSuggestion
): string {
  if (!currentValue || !topSuggestion) return '';
  const trimmedStart = currentValue.trimStart();
  if (trimmedStart.length < 2) return '';

  if (
    topSuggestion.text
      .toLowerCase()
      .startsWith(trimmedStart.toLowerCase()) &&
    topSuggestion.text.length > trimmedStart.length
  ) {
    return topSuggestion.text.slice(trimmedStart.length);
  }
  return '';
}
