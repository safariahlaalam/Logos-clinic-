import {
  AestheticProcedureCategory,
  Anatomy3DModelType,
  AutocompleteItem,
  ClinicalFieldKey,
  SpecialtyCategoryId,
  SpecialtyConfig,
  SpecialtyId,
} from '@/types/logos';

export interface SpecialtyProcedureTemplate {
  id: string;
  name: string;
  nameEn: string;
  category: AestheticProcedureCategory;
  deviceOrMaterial?: string;
  targetArea?: string;
  parameters?: string;
  defaultFee?: number;
}

export interface SpecialtyMedicationTemplate {
  drugName: string;
  genericName?: string;
  dosage: string;
  frequency: string;
  duration: string;
  instructions?: string;
  route?:
    | 'oral'
    | 'iv'
    | 'im'
    | 'sc'
    | 'topical'
    | 'inhalation'
    | 'ophthalmic'
    | 'otic'
    | 'rectal';
}

export interface SpecialtyDiagnosticTemplate {
  type: 'lab' | 'radiology' | 'pathology';
  name: string;
  code?: string;
  urgency?: 'routine' | 'urgent';
}

export interface SpecialtyRedFlagRule {
  keywords: string[];
  alertAr: string;
  alertEn: string;
  actionAr: string;
  actionEn: string;
}

export interface RichSpecialtyConfig extends SpecialtyConfig {
  id: SpecialtyId;
  category: SpecialtyCategoryId;
  nameAr: string;
  nameEn: string;
  iconName: string;
  accentColor: string;
  anatomyModel: Anatomy3DModelType;
  anatomyAvailableViews: Anatomy3DModelType[];
  supportsProcedures: boolean;
  supportsBeforeAfter: boolean;
  supportsSessionTracker: boolean;
  chiefComplaintTemplates: string[];
  hpiTemplates: string[];
  examinationTemplates: string[];
  diagnosesTemplates: string[];
  adviceTemplates: string[];
  specialProcedures: SpecialtyProcedureTemplate[];
  commonMedications: SpecialtyMedicationTemplate[];
  commonDiagnostics: SpecialtyDiagnosticTemplate[];
  redFlags: SpecialtyRedFlagRule[];
}

// ============================================================================
// Cross-Specialty Knowledge Graph (Enhances Autocomplete Across Related Fields)
// ============================================================================
export const CROSS_SPECIALTY_GRAPH: Record<string, SpecialtyId[]> = {
  internal_medicine: ['cardiology', 'pulmonology', 'gastroenterology', 'endocrinology', 'nephrology', 'rheumatology', 'family_medicine'],
  cardiology: ['internal_medicine', 'pulmonology', 'endocrinology', 'nephrology'],
  pulmonology: ['internal_medicine', 'cardiology', 'ent', 'pediatrics'],
  gastroenterology: ['internal_medicine', 'general_surgery', 'family_medicine'],
  endocrinology: ['internal_medicine', 'cardiology', 'nephrology', 'obgyn'],
  nephrology: ['internal_medicine', 'urology', 'cardiology', 'endocrinology'],
  rheumatology: ['internal_medicine', 'orthopedics', 'dermatology'],
  pediatrics: ['family_medicine', 'ent', 'pulmonology', 'dermatology'],
  obgyn: ['endocrinology', 'general_surgery', 'urology', 'family_medicine'],
  general_surgery: ['gastroenterology', 'urology', 'orthopedics', 'plastic_surgery'],
  orthopedics: ['rheumatology', 'neurology', 'general_surgery'],
  neurology: ['internal_medicine', 'orthopedics', 'psychiatry', 'ophthalmology'],
  dermatology: ['plastic_surgery', 'rheumatology', 'pediatrics'],
  plastic_surgery: ['dermatology', 'general_surgery', 'ent'],
  dentistry: ['ent', 'plastic_surgery'],
  ophthalmology: ['neurology', 'endocrinology', 'internal_medicine'],
  ent: ['pulmonology', 'pediatrics', 'dentistry'],
  urology: ['nephrology', 'general_surgery', 'obgyn'],
  psychiatry: ['neurology', 'family_medicine', 'internal_medicine'],
  family_medicine: ['internal_medicine', 'pediatrics', 'obgyn', 'dermatology', 'ent'],
};

// ============================================================================
// Global High-Frequency Medications for Rapid Prescription Autocomplete
// ============================================================================
export const GLOBAL_CLINICAL_MEDICATIONS: SpecialtyMedicationTemplate[] = [
  { drugName: 'Paracetamol 500 mg Tab', genericName: 'Acetaminophen', dosage: '500 mg', frequency: 'TID / PRN (q8h)', duration: '5 days', instructions: 'عند الألم أو الحرارة، بحد أقصى 4 غرام يومياً', route: 'oral' },
  { drugName: 'Paracetamol 1000 mg Tab', genericName: 'Acetaminophen', dosage: '1000 mg', frequency: 'BID-TID PRN', duration: '5 days', instructions: 'عند الألم الشديد أو الحرارة', route: 'oral' },
  { drugName: 'Augmentin 1 g Tab', genericName: 'Amoxicillin / Clavulanate', dosage: '1000 mg', frequency: 'BID (q12h)', duration: '7 days', instructions: 'بعد الطعام مباشرة', route: 'oral' },
  { drugName: 'Azithromycin 500 mg Tab', genericName: 'Azithromycin', dosage: '500 mg', frequency: 'OD (once daily)', duration: '3 days', instructions: 'قرص واحد يومياً في نفس الموعد', route: 'oral' },
  { drugName: 'Cefixime 400 mg Cap', genericName: 'Cefixime', dosage: '400 mg', frequency: 'OD (once daily)', duration: '7 days', instructions: 'بعد الطعام', route: 'oral' },
  { drugName: 'Esomeprazole 40 mg Cap', genericName: 'Esomeprazole', dosage: '40 mg', frequency: 'OD before breakfast', duration: '14 days', instructions: 'قبل الفطور بنصف ساعة', route: 'oral' },
  { drugName: 'Pantoprazole 40 mg Tab', genericName: 'Pantoprazole', dosage: '40 mg', frequency: 'OD before breakfast', duration: '14 days', instructions: 'قبل الفطور بنصف ساعة', route: 'oral' },
  { drugName: 'Ibuprofen 400 mg Tab', genericName: 'Ibuprofen', dosage: '400 mg', frequency: 'TID after meals', duration: '5 days', instructions: 'بعد الطعام؛ يُتجنب في القرحة أو قصور الكلى', route: 'oral' },
  { drugName: 'Diclofenac Sodium 50 mg Tab', genericName: 'Diclofenac', dosage: '50 mg', frequency: 'BID after meals', duration: '5 days', instructions: 'بعد الأكل مباشرة', route: 'oral' },
  { drugName: 'Cetirizine 10 mg Tab', genericName: 'Cetirizine', dosage: '10 mg', frequency: 'OD at night', duration: '10 days', instructions: 'قرص واحد مساءً', route: 'oral' },
  { drugName: 'Loratadine 10 mg Tab', genericName: 'Loratadine', dosage: '10 mg', frequency: 'OD', duration: '10 days', instructions: 'لا يسبب نعاساً غالباً', route: 'oral' },
  { drugName: 'Vitamin D3 50,000 IU Cap', genericName: 'Cholecalciferol', dosage: '50000 IU', frequency: 'Once weekly', duration: '8 weeks', instructions: 'بعد وجبة دسمة مرة أسبوعياً', route: 'oral' },
  { drugName: 'Vitamin B-Complex (Neurobion) Tab', genericName: 'Vitamins B1/B6/B12', dosage: '1 tab', frequency: 'OD after lunch', duration: '30 days', instructions: 'بعد الغداء يومياً', route: 'oral' },
  { drugName: 'Metronidazole 500 mg Tab', genericName: 'Metronidazole', dosage: '500 mg', frequency: 'TID (q8h)', duration: '7 days', instructions: 'بعد الطعام', route: 'oral' },
  { drugName: 'Ciprofloxacin 500 mg Tab', genericName: 'Ciprofloxacin', dosage: '500 mg', frequency: 'BID (q12h)', duration: '7 days', instructions: 'مع الإكثار من الماء وبعيداً عن منتجات الألبان', route: 'oral' },
];

// ============================================================================
// 18 Comprehensive Clinical Specialties
// ============================================================================
export const SPECIALTIES: RichSpecialtyConfig[] = [
  // 1. Internal Medicine (الباطنية العامة)
  {
    id: 'internal_medicine',
    category: 'internal_medical',
    nameAr: 'الباطنية العامة',
    nameEn: 'Internal Medicine',
    iconName: 'Stethoscope',
    accentColor: '#0F766E',
    anatomyModel: 'surgical_visceral',
    anatomyAvailableViews: ['surgical_visceral', 'cardiac_heart', 'urology_renal', 'ent_airway', 'neuro_brain_spine'],
    supportsProcedures: true,
    supportsBeforeAfter: false,
    supportsSessionTracker: false,
    chiefComplaintTemplates: [
      'ألم صدري ضاغط / Chest pain on exertion',
      'ضيق تنفس وجهد تنفسي / Shortness of breath (Dyspnea)',
      'ارتفاع ضغط الدم وصداع قذالي / Uncontrolled hypertension & headache',
      'متابعة داء السكري / Type 2 Diabetes Mellitus follow-up',
      'ألم بطني شرسوفي وحرقة معدة / Epigastric pain & dyspepsia',
      'تعب عام وخمول وشحوب / Generalized fatigue, pallor & malaise',
      'حمى وسعال منتج للبلغم / Fever & productive cough',
      'خفقان قلبي ودوخة / Palpitations & dizziness',
      'تورم الطرفين السفليين / Bilateral lower limb edema',
      'إسهال حاد وألم مغصي / Acute watery diarrhea & abdominal cramps',
    ],
    hpiTemplates: [
      'يعاني المريض منذ عدة أيام من الشكوى الحالية، تتزايد مع الجهد وتخف بالراحة، دون فقدان وعي.',
      'مريض سكري وضغط مزمن يراجع للمتابعة الدورية وتقييم ضبط القراءات المنزلية، يلتزم جزئياً بالعلاج.',
      'ألم شرسوفي حارق يزداد عند الجوع أو بعد الوجبات الدسمة مع ارتجاع حمضي ليلي، دون قيء دموي أو تغوط أسود.',
      'سعال مصحوب ببلغم وحرارة متقطعة منذ 4 أيام مع إرهاق عام، دون نفث دموي أو ألم جنبي حاد.',
      'إعياء عام مزمن مع دوار خفيف عند الوقوف، شهية متوسطة، دون نقص وزن غير مبرر.',
    ],
    examinationTemplates: [
      'Conscious, oriented x3, afebrile, hemodynamically stable. Chest: clear bilateral air entry, no wheeze or crepitations. CVS: S1+S2+0, regular rhythm. Abdomen: soft, lax, non-tender, no organomegaly. LL: no pitting edema.',
      'Chest: bilateral basal fine crepitations, mild tachypnea. CVS: tachycardia, S1+S2 normal. JVP mildly elevated. Mild bilateral pitting pedal edema.',
      'Abdomen: soft, mild epigastric tenderness without guarding or rebound; normal bowel sounds; Murphy negative.',
      'General: pale conjunctivae, no jaundice or cyanosis, no cervical lymphadenopathy. Thyroid non-palpable.',
      'Neurological screening: intact cranial nerves II-XII, normal motor power 5/5 all limbs, intact peripheral sensation.',
    ],
    diagnosesTemplates: [
      'Essential (Primary) Hypertension (I10)',
      'Type 2 Diabetes Mellitus without complications (E11.9)',
      'Gastroesophageal Reflux Disease / GERD (K21.9)',
      'Community-Acquired Pneumonia / Lower RTI (J18.9)',
      'Iron Deficiency Anemia (D50.9)',
      'Acute Gastroenteritis (A09)',
      'Hyperlipidemia / Dyslipidemia (E78.5)',
      'Hypothyroidism, unspecified (E03.9)',
      'Irritable Bowel Syndrome / IBS (K58.9)',
      'Uncomplicated Urinary Tract Infection (N39.0)',
    ],
    adviceTemplates: [
      'قياس ضغط الدم يومياً صباحاً ومساءً وتدوين القراءات للمراجعة بعد أسبوعين، مع تقليل الملح إلى أقل من 5 غرام يومياً.',
      'حمية غذائية قليلة الكربوهيدرات البسيطة، مشي 30 دقيقة يومياً، وفحص السكر الصباحي بانتظام.',
      'تجنب الوجبات الدسمة والحارة والمنبهات قبل النوم بـ 3 ساعات، ورفع الرأس أثناء النوم.',
      'الإكثار من السوائل الدافئة والراحة التامة، ومراجعة الطوارئ فوراً عند ضيق النفس الشديد أو ألم الصدر الضاغط.',
    ],
    specialProcedures: [
      { id: 'im-ecg', name: 'تخطيط القلب الكهربائي (12-Lead ECG)', nameEn: '12-Lead ECG Recording & Interpretation', category: 'general_procedure', deviceOrMaterial: '12-Lead Digital ECG', targetArea: 'Chest / Precordium', defaultFee: 15000 },
      { id: 'im-abg-spo2', name: 'تقييم الأكسجة والنبض وقياس السكر الفوري', nameEn: 'Point-of-Care Glucometry & Pulse Oximetry', category: 'general_procedure', deviceOrMaterial: 'Glucometer + SpO2 Sensor', targetArea: 'Systemic', defaultFee: 5000 },
      { id: 'im-nebulizer', name: 'جلسة تبخيرة موسّعة للقصبات (Nebulizer)', nameEn: 'Bronchodilator Nebulization Session', category: 'general_procedure', deviceOrMaterial: 'Salbutamol / Ipratropium Nebulizer', targetArea: 'Airways', defaultFee: 10000 },
      { id: 'im-iv-fluid', name: 'إعطاء سوائل وريدية وعلاج إسعافي (IV Cannulation)', nameEn: 'IV Fluid Resuscitation & Infusion', category: 'general_procedure', deviceOrMaterial: 'Normal Saline / Ringer Lactate', targetArea: 'Peripheral Vein', defaultFee: 15000 },
      { id: 'im-abpm', name: 'تركيب جهاز مراقبة الضغط 24 ساعة (ABPM)', nameEn: '24-Hour Ambulatory BP Monitoring', category: 'general_procedure', deviceOrMaterial: 'ABPM Cuff', targetArea: 'Brachial Artery', defaultFee: 35000 },
      { id: 'im-spirometry', name: 'اختبار وظائف الرئة (Office Spirometry)', nameEn: 'Office Spirometry (FEV1/FVC)', category: 'general_procedure', deviceOrMaterial: 'Digital Spirometer', targetArea: 'Lungs', defaultFee: 25000 },
    ],
    commonMedications: [
      { drugName: 'Amlodipine 5 mg Tab', genericName: 'Amlodipine', dosage: '5 mg', frequency: 'OD morning', duration: '30 days', instructions: 'قرص واحد صباحاً يومياً لضبط الضغط', route: 'oral' },
      { drugName: 'Valsartan 80 mg Tab', genericName: 'Valsartan', dosage: '80 mg', frequency: 'OD', duration: '30 days', instructions: 'قرص واحد يومياً', route: 'oral' },
      { drugName: 'Metformin 500 mg XR Tab', genericName: 'Metformin', dosage: '500 mg', frequency: 'BID with meals', duration: '30 days', instructions: 'مع وجبتي الفطور والعشاء', route: 'oral' },
      { drugName: 'Empagliflozin 10 mg Tab', genericName: 'Empagliflozin', dosage: '10 mg', frequency: 'OD morning', duration: '30 days', instructions: 'صباحاً مع الإكثار من شرب الماء', route: 'oral' },
      { drugName: 'Atorvastatin 20 mg Tab', genericName: 'Atorvastatin', dosage: '20 mg', frequency: 'OD at night', duration: '30 days', instructions: 'قرص واحد مساءً قبل النوم', route: 'oral' },
      { drugName: 'Esomeprazole 40 mg Cap', genericName: 'Esomeprazole', dosage: '40 mg', frequency: 'OD 30 min before breakfast', duration: '14 days', instructions: 'قبل الفطور بنصف ساعة', route: 'oral' },
      { drugName: 'Ferrous Sulfate + Folic Acid Cap', genericName: 'Iron + Folate', dosage: '1 cap', frequency: 'OD after meal', duration: '60 days', instructions: 'مع عصير برتقال وبعيداً عن الشاي والقهوة', route: 'oral' },
    ],
    commonDiagnostics: [
      { type: 'lab', name: 'CBC with Differential', urgency: 'routine' },
      { type: 'lab', name: 'HbA1c & Fasting Blood Sugar (FBS)', urgency: 'routine' },
      { type: 'lab', name: 'Renal Function Test (Urea, Creatinine, eGFR, Electrolytes)', urgency: 'routine' },
      { type: 'lab', name: 'Liver Function Test (ALT, AST, ALP, Bilirubin)', urgency: 'routine' },
      { type: 'lab', name: 'Lipid Profile (Cholesterol, TG, HDL, LDL)', urgency: 'routine' },
      { type: 'lab', name: 'Thyroid Function Test (TSH, Free T4)', urgency: 'routine' },
      { type: 'lab', name: 'Serum Ferritin, Iron & Vitamin B12 / Vit D3', urgency: 'routine' },
      { type: 'lab', name: 'General Urine Examination (GUE) & CRP', urgency: 'routine' },
      { type: 'radiology', name: 'Chest X-Ray (PA View)', urgency: 'routine' },
      { type: 'radiology', name: 'Abdominal & Pelvic Ultrasound', urgency: 'routine' },
    ],
    redFlags: [
      { keywords: ['chest pain', 'ألم صدر', 'الم صدر', 'ضاغط'], alertAr: 'ألم صدر قد يشير لمتلازمة إكليلية حادة (ACS)', alertEn: 'Possible Acute Coronary Syndrome (ACS)', actionAr: 'إجراء تخطيط قلب ECG فوري وفحص Troponin وتقييم الإحالة للطوارئ.', actionEn: 'Perform immediate 12-lead ECG & Troponin; assess urgent ED transfer.' },
      { keywords: ['melena', 'hematemesis', 'تغوط أسود', 'قيء دموي'], alertAr: 'علامة نزف هضمي علوي (Upper GI Bleed)', alertEn: 'Suspected Upper GI Bleeding', actionAr: 'تقييم العلامات الحيوية والهيموغلوبين والإحالة الفورية للمنظار.', actionEn: 'Assess hemodynamic stability, CBC/crossmatch, urgent GI endoscopy.' },
    ],
  },

  // 2. Cardiology (أمراض القلب والأوعية الدموية)
  {
    id: 'cardiology',
    category: 'internal_medical',
    nameAr: 'أمراض القلب والأوعية',
    nameEn: 'Cardiology',
    iconName: 'HeartPulse',
    accentColor: '#BE123C',
    anatomyModel: 'cardiac_heart',
    anatomyAvailableViews: ['cardiac_heart', 'surgical_visceral'],
    supportsProcedures: true,
    supportsBeforeAfter: false,
    supportsSessionTracker: false,
    chiefComplaintTemplates: [
      'ألم صدري خناقي مع الجهد / Exertional substernal chest pain',
      'خفقان متكرر وسرعة نبض / Paroxysmal palpitations & tachycardia',
      'ضيق تنفس اضطجاعي (Orthopnea) / Dyspnea on exertion & orthopnea',
      'ارتفاع ضغط دم مقاوم للعلاج / Resistant hypertension',
      'إغماء أو دوخة مفاجئة / Syncope / Presyncope episode',
      'تورم الكاحلين والساقين / Bilateral ankle edema',
      'متابعة بعد قسطرة وشبكة إكليلية / Post-PCI coronary stent follow-up',
    ],
    hpiTemplates: [
      'ألم صدري ضاغط خلف القص ينتشر للذراع الأيسر أو الفك، يزداد بالجهد ويستجيب للراحة أو النيتروغليسرين.',
      'نوبات خفقان سريعة غير منتظمة تستمر دقائق مع تعرق خفيف ودوار، دون فقدان وعي.',
      'ضيق نفس تدريجي عند صعود الدرج مع حاجة لاستخدام وسادتين للنوم وتورم مسائي في الكاحلين.',
    ],
    examinationTemplates: [
      'CVS: Regular rhythm, S1+S2 audible, no audible murmurs or gallop. JVP not raised. Peripheral pulses intact and symmetrical bilaterally. Chest clear.',
      'CVS: Irregularly irregular rhythm consistent with AF, variable intensity S1, apex beat displaced laterally. Bibasal fine crepitations; bilateral pitting edema up to mid-shin.',
      'CVS: Ejection systolic murmur grade 3/6 at right upper sternal border radiating to carotids.',
    ],
    diagnosesTemplates: [
      'Stable Angina Pectoris / Chronic Coronary Syndrome (I20.9)',
      'Atrial Fibrillation (I48.91)',
      'Congestive Heart Failure — HFrEF / HFpEF (I50.9)',
      'Essential Hypertension — Stage 2 (I10)',
      'Supraventricular Tachycardia / SVT (I47.1)',
      'Mitral Valve Prolapse / Regurgitation (I34.1)',
      'Dyslipidemia — High Cardiovascular Risk (E78.5)',
    ],
    adviceTemplates: [
      'الالتزام التام بمميعات الدم وأدوية الضغط وعدم إيقافها دون استشارة الطبيب.',
      'تحديد السوائل والملح ومراقبة الوزن اليومي (المراجعة عند زيادة الوزن أكثر من 2 كغم خلال 3 أيام).',
      'التوجه الفوري للطوارئ عند ألم صدر مستمر أكثر من 15 دقيقة أو تعرق بارد أو ضيق تنفس شديد.',
    ],
    specialProcedures: [
      { id: 'card-ecg', name: 'تخطيط قلب كهربائي 12 مسرى (ECG)', nameEn: '12-Lead Resting ECG', category: 'general_procedure', deviceOrMaterial: 'Digital 12-Lead ECG', targetArea: 'Heart', defaultFee: 15000 },
      { id: 'card-echo', name: 'إيكو القلب الملون بالدوبلر (Transthoracic Echo)', nameEn: 'Transthoracic Echocardiography (TTE + Color Doppler)', category: 'general_procedure', deviceOrMaterial: 'Cardiac Ultrasound Probe', targetArea: 'Cardiac Chambers & Valves', defaultFee: 45000 },
      { id: 'card-treadmill', name: 'فحص جهد القلب (Treadmill Stress ECG)', nameEn: 'Exercise Stress Test (Bruce Protocol)', category: 'general_procedure', deviceOrMaterial: 'Stress Treadmill', targetArea: 'Coronary Perfusion', defaultFee: 50000 },
      { id: 'card-holter', name: 'جهاز هولتر لمراقبة النظم 24-48 ساعة', nameEn: '24-48h Holter Rhythm Monitor', category: 'general_procedure', deviceOrMaterial: 'Holter Recorder', targetArea: 'Conduction System', defaultFee: 40000 },
    ],
    commonMedications: [
      { drugName: 'Bisoprolol 5 mg Tab', genericName: 'Bisoprolol', dosage: '5 mg', frequency: 'OD morning', duration: '30 days', instructions: 'قرص صباحاً لتنظيم النبض والضغط', route: 'oral' },
      { drugName: 'Aspirin 100 mg EC Tab', genericName: 'Acetylsalicylic Acid', dosage: '100 mg', frequency: 'OD after lunch', duration: '30 days', instructions: 'قرص واحد بعد الغداء', route: 'oral' },
      { drugName: 'Clopidogrel 75 mg Tab', genericName: 'Clopidogrel', dosage: '75 mg', frequency: 'OD', duration: '30 days', instructions: 'مضاد تكدس صفيحات يومي', route: 'oral' },
      { drugName: 'Rosuvastatin 20 mg Tab', genericName: 'Rosuvastatin', dosage: '20 mg', frequency: 'OD evening', duration: '30 days', instructions: 'مساءً لخفض الكوليسترول وحماية الشرايين', route: 'oral' },
      { drugName: 'Sacubitril/Valsartan 50 mg Tab', genericName: 'Entresto', dosage: '50 mg', frequency: 'BID', duration: '30 days', instructions: 'مرتين يومياً مع مراقبة الضغط والبوتاسيوم', route: 'oral' },
      { drugName: 'Furosemide 40 mg Tab', genericName: 'Furosemide', dosage: '40 mg', frequency: 'OD morning', duration: '14 days', instructions: 'صباحاً لتجنب التبول الليلي', route: 'oral' },
    ],
    commonDiagnostics: [
      { type: 'lab', name: 'High-Sensitivity Troponin I (hs-TnI)', urgency: 'urgent' },
      { type: 'lab', name: 'NT-proBNP / BNP', urgency: 'routine' },
      { type: 'lab', name: 'Lipid Profile & HbA1c', urgency: 'routine' },
      { type: 'lab', name: 'Serum Electrolytes (K+, Na+, Mg2+) & Creatinine', urgency: 'routine' },
      { type: 'lab', name: 'Coagulation Profile (PT, INR, aPTT) & D-Dimer', urgency: 'urgent' },
      { type: 'radiology', name: 'Transthoracic Echocardiogram (Echo)', urgency: 'routine' },
      { type: 'radiology', name: 'CT Coronary Angiography (CTCA)', urgency: 'routine' },
    ],
    redFlags: [
      { keywords: ['syncope', 'إغماء', 'chest pain', 'ألم صدر'], alertAr: 'خطر قلبي حاد (ACS / Arrhythmia)', alertEn: 'High-Risk Cardiac Red Flag', actionAr: 'إجراء ECG فوري، قياس Troponin، وتقييم القبول في العناية القلبية.', actionEn: 'Immediate ECG, Troponin, and CCU evaluation.' },
    ],
  },

  // 3. Dentistry (طب وجراحة الفم والأسنان)
  {
    id: 'dentistry',
    category: 'dental',
    nameAr: 'طب وجراحة الفم والأسنان',
    nameEn: 'Dentistry & Oral Surgery',
    iconName: 'Smile',
    accentColor: '#0284C7',
    anatomyModel: 'dental_jaw',
    anatomyAvailableViews: ['dental_jaw', 'facial_anatomy'],
    supportsProcedures: true,
    supportsBeforeAfter: true,
    supportsSessionTracker: true,
    chiefComplaintTemplates: [
      'ألم ضرس شديد يزداد ليلاً ومع الساخن / Spontaneous nocturnal toothache',
      'حساسية الأسنان للبارد والحلويات / Cold & sweet dental sensitivity',
      'تورم اللثة وخراج سني / Gingival swelling & dental abscess',
      'نزف اللثة أثناء التفريش وتراكم التكلسات / Gingival bleeding & calculus',
      'كسر في السن أو سقوط حشوة سابقة / Fractured tooth / dislodged restoration',
      'ألم ضرس العقل المطمور / Impacted wisdom tooth pain (Pericoronitis)',
      'طلب تجميل ابتسامة (تبييض / فينير / زراعة) / Smile design & cosmetic consult',
    ],
    hpiTemplates: [
      'ألم نابض متقطع تحول لمستمر خاصة عند الاستلقاء مع حساسية شديدة للبارد والساخن في السن المصاب.',
      'انتفاخ موضعي بالخد واللثة منذ يومين مصحوب بصعوبة فتح الفم وألم عند المضغ.',
      'يراجع المريض لإكمال خطة العلاج التحفظي وتقييم حالة النسج الداعمة.',
    ],
    examinationTemplates: [
      'Extraoral: symmetrical face, no swelling or trismus, TMJ smooth without clicking. Intraoral: deep carious lesion, positive percussion, vital pulp testing.',
      'Intraoral: generalized supragingival calculus, erythematous edematous gingiva with bleeding on probing (BOP+).',
      'Intraoral: localized fluctuant buccal swelling adjacent to affected tooth, positive tenderness to percussion (TTP+), grade I mobility.',
    ],
    diagnosesTemplates: [
      'Symptomatic Irreversible Pulpitis (K04.02)',
      'Acute Apical Abscess (K04.7)',
      'Dental Caries extending into Dentin (K02.52)',
      'Chronic Plaque-Induced Gingivitis (K05.10)',
      'Chronic Periodontitis (K05.3)',
      'Impacted Third Molar / Pericoronitis (K01.1)',
      'Crown Fracture without Pulp Exposure (S02.5)',
    ],
    adviceTemplates: [
      'العض على الشاش الطبي لمدة 45 دقيقة بعد القلع، وتجنب المضمضة القوية والتدخين والمشروبات الساخنة لمدة 24 ساعة.',
      'تنظيف الأسنان مرتين يومياً بمعجون بالفلورايد واستخدام الخيط السني والمضمضة المطهرة.',
      'مراجعة العيادة فوراً عند ازدياد التورم أو ارتفاع الحرارة أو صعوبة البلع.',
    ],
    specialProcedures: [
      { id: 'dent-comp', name: 'حشوة ضوئية تجميلية (Composite Restoration)', nameEn: 'Composite Resin Restoration (Class I/II)', category: 'dental_procedure', deviceOrMaterial: 'Nano-Hybrid Composite', targetArea: 'Affected Tooth (FDI)', defaultFee: 35000 },
      { id: 'dent-rct', name: 'علاج عصب / حشوة جذر (Root Canal Treatment)', nameEn: 'Endodontic Root Canal Therapy (Rotary)', category: 'dental_procedure', deviceOrMaterial: 'Rotary NiTi + Gutta-Percha', targetArea: 'Root Canals', defaultFee: 100000 },
      { id: 'dent-scaling', name: 'تنظيف الأسنان وإزالة التكلسات والتلميع', nameEn: 'Ultrasonic Scaling & Polishing', category: 'dental_procedure', deviceOrMaterial: 'Ultrasonic Scaler', targetArea: 'Full Arch', defaultFee: 30000 },
      { id: 'dent-ext', name: 'قلع سن بسيط أو جراحي (Extraction)', nameEn: 'Simple / Surgical Tooth Extraction', category: 'dental_procedure', deviceOrMaterial: 'Local Anesthesia (Lidocaine 2%)', targetArea: 'Socket', defaultFee: 40000 },
      { id: 'dent-crown', name: 'تاج زيركون تجميلي (Zirconia Crown)', nameEn: 'CAD/CAM Zirconia Crown', category: 'dental_procedure', deviceOrMaterial: 'Monolithic Zirconia', targetArea: 'Prepared Tooth', defaultFee: 150000 },
      { id: 'dent-implant', name: 'زراعة سن تيتانيوم (Dental Implant)', nameEn: 'Titanium Dental Implant Placement', category: 'dental_procedure', deviceOrMaterial: 'Titanium Fixture', targetArea: 'Alveolar Bone', defaultFee: 600000 },
      { id: 'dent-bleach', name: 'تبييض أسنان بالليزر (In-Office Whitening)', nameEn: 'In-Office Laser Teeth Whitening', category: 'dental_procedure', deviceOrMaterial: '35% H2O2 Gel + LED/Laser', targetArea: 'Anterior Esthetic Zone', defaultFee: 120000 },
    ],
    commonMedications: [
      { drugName: 'Augmentin 1 g Tab', genericName: 'Amoxicillin / Clavulanate', dosage: '1000 mg', frequency: 'BID (q12h)', duration: '7 days', instructions: 'بعد الطعام لعلاج الالتهاب السني', route: 'oral' },
      { drugName: 'Metronidazole 500 mg Tab', genericName: 'Metronidazole', dosage: '500 mg', frequency: 'TID (q8h)', duration: '5 days', instructions: 'بعد الطعام للالتهابات اللاهوائية', route: 'oral' },
      { drugName: 'Ibuprofen 400 mg Tab', genericName: 'Ibuprofen', dosage: '400 mg', frequency: 'TID after meals', duration: '5 days', instructions: 'مسكن ومضاد التهاب بعد الأكل', route: 'oral' },
      { drugName: 'Chlorhexidine 0.12% Mouthwash', genericName: 'Chlorhexidine Gluconate', dosage: '15 ml', frequency: 'BID rinse 30 sec', duration: '10 days', instructions: 'مضمضة مرتين يومياً بعد التفريش بـ 30 دقيقة', route: 'topical' },
      { drugName: 'Clindamycin 300 mg Cap', genericName: 'Clindamycin', dosage: '300 mg', frequency: 'TID (q8h)', duration: '5 days', instructions: 'بديل آمن لحساسية البنسلين — مع كوب ماء كبير', route: 'oral' },
    ],
    commonDiagnostics: [
      { type: 'radiology', name: 'Periapical Digital X-Ray (PA)', urgency: 'routine' },
      { type: 'radiology', name: 'Panoramic Dental X-Ray (OPG)', urgency: 'routine' },
      { type: 'radiology', name: '3D CBCT Jaw Scan (Implant / Impacted)', urgency: 'routine' },
    ],
    redFlags: [
      { keywords: ['ludwig', 'floor of mouth', 'صعوبة بلع', 'تورم الرقبة', 'trismus'], alertAr: 'خطر انتشار خراج سني للفراغات العميقة (Ludwig Angina)', alertEn: 'Deep Space Neck Infection Risk', actionAr: 'تقييم مجرى التنفس والتحويل الفوري لجراحة الوجه والفكين.', actionEn: 'Assess airway immediately; urgent maxillofacial referral.' },
    ],
  },

  // 4. Pediatrics (طب الأطفال وحديثي الولادة)
  {
    id: 'pediatrics',
    category: 'pediatrics_women',
    nameAr: 'طب الأطفال وحديثي الولادة',
    nameEn: 'Pediatrics & Neonatology',
    iconName: 'Baby',
    accentColor: '#0D9488',
    anatomyModel: 'ent_airway',
    anatomyAvailableViews: ['ent_airway', 'surgical_visceral', 'cardiac_heart'],
    supportsProcedures: true,
    supportsBeforeAfter: false,
    supportsSessionTracker: true,
    chiefComplaintTemplates: [
      'ارتفاع حرارة وسعال وزكام / Fever, cough & rhinorrhea',
      'إسهال وتقيؤ وتقييم الجفاف / Acute gastroenteritis & dehydration check',
      'ألم أذن وبكاء متواصل / Ear tugging, crying & suspected otitis media',
      'صفير صدري وضيق تنفس / Wheezing & bronchiolitis / asthma',
      'طفح جلدي وحكة / Pediatric skin rash & exanthem',
      'متابعة النمو والوزن واللقاحات / Well-child growth & vaccination visit',
      'يرقان وليدي (أبو صفار) / Neonatal jaundice assessment',
    ],
    hpiTemplates: [
      'الطفل يعاني من حرارة منذ يومين تصل 38.8 مع سعال خفيف وسيلان أنف، الرضاعة والنشاط جيدان وإدرار البول طبيعي.',
      'نوبات إسهال مائي 5 مرات يومياً مع قيء مرتين، دون دم بالبراز، يشرب السوائل بشكل مقبول.',
      'مراجعة دورية لتقييم النمو الطولي والوزني وتحديث جدول اللقاحات الوطنية.',
    ],
    examinationTemplates: [
      'Active, alert, playful, well-hydrated, capillary refill < 2 sec. ENT: mild pharyngeal erythema, bilateral TMs pearly grey. Chest: clear equal air entry. Abdomen: soft, non-tender.',
      'Alert, mild nasal flaring, diffuse bilateral expiratory wheezes, SpO2 96% on room air, no intercostal retractions.',
      'Right tympanic membrane hyperemic and bulging with loss of light reflex; left TM normal.',
    ],
    diagnosesTemplates: [
      'Acute Upper Respiratory Tract Infection / Viral URTI (J06.9)',
      'Acute Otitis Media / AOM (H66.9)',
      'Acute Viral Gastroenteritis (A08.4)',
      'Acute Bronchiolitis (J21.9)',
      'Childhood Asthma Exacerbation (J45.901)',
      'Acute Exudative Tonsillitis (J03.9)',
      'Neonatal Hyperbilirubinemia / Physiological Jaundice (P59.9)',
      'Iron Deficiency Anemia of Childhood (D50.9)',
    ],
    adviceTemplates: [
      'الاعتماد على محلول الإماهة الفموي (ORS) بكميات صغيرة متكررة بعد كل إسهال أو قيء، والاستمرار بالرضاعة الطبيعية.',
      'كمادات ماء فاتر وخافض الحرارة حسب الوزن، والمراجعة الفورية عند الخمول الشديد، رفض الرضاعة، تسارع النفس، أو جفاف الحفاض لأكثر من 6 ساعات.',
      'تجنب إعطاء الأسبرين للأطفال دون 16 عاماً.',
    ],
    specialProcedures: [
      { id: 'ped-growth', name: 'تقييم مخطط النمو WHO (وزن/طول/محيط رأس)', nameEn: 'WHO Growth Chart & Anthropometry', category: 'general_procedure', deviceOrMaterial: 'Pediatric Scale & Stadiometer', targetArea: 'Systemic Growth', defaultFee: 10000 },
      { id: 'ped-neb', name: 'جلسة تبخيرة أطفال (Salbutamol / Saline)', nameEn: 'Pediatric Nebulization Therapy', category: 'general_procedure', deviceOrMaterial: 'Pediatric Mask Nebulizer', targetArea: 'Lower Airways', defaultFee: 10000 },
      { id: 'ped-oto', name: 'فحص الأذن بالمنظار وتقييم طبلة الأذن', nameEn: 'Pediatric Pneumatic Otoscopy', category: 'general_procedure', deviceOrMaterial: 'Otoscope', targetArea: 'Tympanic Membrane', defaultFee: 10000 },
      { id: 'ped-bili', name: 'فحص نسبة الصفار عبر الجلد (Transcutaneous Bilirubin)', nameEn: 'Transcutaneous Bilirubinometry', category: 'general_procedure', deviceOrMaterial: 'TcB Meter', targetArea: 'Forehead / Sternum', defaultFee: 15000 },
    ],
    commonMedications: [
      { drugName: 'Paracetamol Syrup 120 mg/5ml', genericName: 'Paracetamol', dosage: '15 mg/kg/dose', frequency: 'q6h PRN fever', duration: '5 days', instructions: 'تُحسب الجرعة بدقة حسب وزن الطفل (كل 6 ساعات)', route: 'oral' },
      { drugName: 'Ibuprofen Syrup 100 mg/5ml', genericName: 'Ibuprofen', dosage: '10 mg/kg/dose', frequency: 'q8h PRN (>6 months)', duration: '3 days', instructions: 'للأطفال فوق 6 أشهر بعد الطعام', route: 'oral' },
      { drugName: 'ORS (Oral Rehydration Salts) Sachets', genericName: 'ORS', dosage: '1 sachet in 200ml', frequency: 'After each loose stool', duration: '5 days', instructions: 'رشفات متكررة لتعويض السوائل والأملاح', route: 'oral' },
      { drugName: 'Amoxicillin Susp 250 mg/5ml', genericName: 'Amoxicillin', dosage: '45-90 mg/kg/day', frequency: 'Divided BID-TID', duration: '7 days', instructions: 'رج العبوة جيداً وحفظها بالثلاجة', route: 'oral' },
      { drugName: 'Normal Saline Nasal Drops 0.9%', genericName: 'Sodium Chloride 0.9%', dosage: '2 drops each nostril', frequency: 'TID-QID before feeds', duration: '7 days', instructions: 'قطرتان بكل فتحة أنف قبل الرضاعة والنوم', route: 'topical' },
      { drugName: 'Vitamin D3 Drops 400 IU', genericName: 'Cholecalciferol', dosage: '400 IU daily', frequency: 'OD', duration: '90 days', instructions: 'وقاية يومية للرضع', route: 'oral' },
    ],
    commonDiagnostics: [
      { type: 'lab', name: 'CBC with Differential & CRP', urgency: 'routine' },
      { type: 'lab', name: 'Total & Direct Serum Bilirubin (TSB)', urgency: 'urgent' },
      { type: 'lab', name: 'Stool Analysis & Rotavirus Antigen', urgency: 'routine' },
      { type: 'lab', name: 'General Urine Examination (GUE) & Culture', urgency: 'routine' },
      { type: 'radiology', name: 'Chest X-Ray (Pediatric AP)', urgency: 'routine' },
    ],
    redFlags: [
      { keywords: ['lethargy', 'خمول', 'bulging fontanelle', 'تيبس الرقبة', 'petechiae', 'طفح لا يزول بالضغط'], alertAr: 'علامة خطر حادة عند الطفل (اشتباه التهاب سحايا / إنتان)', alertEn: 'Pediatric Critical Red Flag (Meningitis / Sepsis)', actionAr: 'إحالة فورية لطوارئ الأطفال وبدء بروتوكول الإنتان.', actionEn: 'Immediate pediatric ED referral & sepsis protocol.' },
    ],
  },

  // 5. Dermatology (الأمراض الجلدية والتجميل الليزري)
  {
    id: 'dermatology',
    category: 'internal_medical',
    nameAr: 'الأمراض الجلدية والليزر',
    nameEn: 'Dermatology & Laser Aesthetics',
    iconName: 'Sparkles',
    accentColor: '#DB2777',
    anatomyModel: 'facial_anatomy',
    anatomyAvailableViews: ['facial_anatomy', 'surgical_visceral'],
    supportsProcedures: true,
    supportsBeforeAfter: true,
    supportsSessionTracker: true,
    chiefComplaintTemplates: [
      'حب الشباب والندبات الوجهية / Acne vulgaris & post-acne scarring',
      'تساقط الشعر وفراغات الفروة / Hair loss & androgenetic alopecia',
      'حكة وجفاف وإكزيما جلدية / Pruritic eczematous plaques',
      'تصبغات وكلف الوجه / Facial melasma & hyperpigmentation',
      'بقع قشرية فضية (صدفية) / Scaly erythematous plaques (Psoriasis)',
      'جلسة ليزر إزالة شعر أو فراكشنال / Laser hair removal / Fractional CO2',
      'فحص شامة أو آفة جلدية / Pigmented lesion / mole dermoscopy',
    ],
    hpiTemplates: [
      'ظهور بثور التهابية وزؤان في الوجه والظهر منذ عدة أشهر مع آثار تصبغية بعد الالتهاب.',
      'تساقط شعر منتشر ملحوظ أثناء التمشيط منذ 3 أشهر مع ترقق في مقدمة الفروة.',
      'لويحات جافة حاكة في ثنيات المرفقين والركبتين تشتد في الشتاء.',
    ],
    examinationTemplates: [
      'Face: multiple open/closed comedones, inflammatory papules and pustules on cheeks and forehead, mild boxcar scarring, no nodulocystic lesions.',
      'Scalp: positive pull test, widened central part, preserved frontal hairline, dermoscopy shows hair shaft diameter diversity.',
      'Skin: well-demarcated erythematous plaques with silvery scales over extensor surfaces of elbows and knees.',
    ],
    diagnosesTemplates: [
      'Acne Vulgaris — Moderate Inflammatory (L70.0)',
      'Atopic Dermatitis / Eczema (L20.9)',
      'Melasma / Chloasma (L81.1)',
      'Telogen Effluvium / Androgenetic Alopecia (L65.0)',
      'Psoriasis Vulgaris (L40.0)',
      'Tinea Corporis / Superficial Dermatophytosis (B35.4)',
      'Seborrheic Dermatitis (L21.9)',
      'Urticaria, Acute / Chronic (L50.9)',
    ],
    adviceTemplates: [
      'استخدام واقي شمس واسع الطيف SPF 50+ كل 3 ساعات وتجنب التعرض المباشر للشمس بعد جلسات الليزر والتقشير.',
      'الترطيب الطبي اليومي المتكرر وتجنب العبث بالبثور لمنع الندبات.',
      'إجراء فحوصات الدهون وإنزيمات الكبد شهرياً (وفحص الحمل للمتزوجات) عند استخدام الإيزوتريتينوين.',
    ],
    specialProcedures: [
      { id: 'derm-prp', name: 'جلسة بلازما للشعر أو الوجه (PRP)', nameEn: 'Platelet-Rich Plasma (PRP) Micro-Injections', category: 'injection', deviceOrMaterial: 'Autologous PRP Tube', targetArea: 'Scalp / Face', defaultFee: 75000 },
      { id: 'derm-co2', name: 'ليزر فراكشنال للندبات والتجديد (Fractional CO2)', nameEn: 'Fractional CO2 Laser Resurfacing', category: 'laser', deviceOrMaterial: 'CO2 Fractional Laser', targetArea: 'Cheeks / Full Face', defaultFee: 120000 },
      { id: 'derm-hair-laser', name: 'جلسة ليزر إزالة الشعر (Alexandrite / Diode)', nameEn: 'Laser Hair Removal Session', category: 'laser', deviceOrMaterial: 'Candela / Diode Laser', targetArea: 'Selected Zone', defaultFee: 80000 },
      { id: 'derm-meso', name: 'جلسة ميزوثيرابي نضارة أو شعر', nameEn: 'Mesotherapy / Skin Booster Session', category: 'injection', deviceOrMaterial: 'Hyaluronic + Peptides', targetArea: 'Face / Scalp', defaultFee: 70000 },
      { id: 'derm-cryo', name: 'كي بارد بالنيتروجين السائل (Cryotherapy)', nameEn: 'Liquid Nitrogen Cryotherapy', category: 'skin_therapy', deviceOrMaterial: 'Liquid Nitrogen', targetArea: 'Wart / Keratosis', defaultFee: 25000 },
      { id: 'derm-biopsy', name: 'خزعة جلدية تشخيصية (Punch Biopsy)', nameEn: '4mm Skin Punch Biopsy', category: 'skin_therapy', deviceOrMaterial: '4mm Punch + Formalin', targetArea: 'Lesion', defaultFee: 50000 },
    ],
    commonMedications: [
      { drugName: 'Adapalene 0.1% Gel', genericName: 'Adapalene', dosage: 'Pea-sized amount', frequency: 'Once nightly', duration: '8 weeks', instructions: 'مساءً على بشرة جافة مع مرطب وواقي شمس نهاراً', route: 'topical' },
      { drugName: 'Doxycycline 100 mg Cap', genericName: 'Doxycycline', dosage: '100 mg', frequency: 'OD after meal', duration: '30 days', instructions: 'بعد الطعام مع كوب ماء كبير وتجنب الاستلقاء 30 دقيقة', route: 'oral' },
      { drugName: 'Mometasone Furoate 0.1% Cream', genericName: 'Mometasone', dosage: 'Thin layer', frequency: 'OD', duration: '10 days', instructions: 'طبقة رقيقة على المناطق المصابة فقط', route: 'topical' },
      { drugName: 'Minoxidil 5% Topical Foam/Solution', genericName: 'Minoxidil', dosage: '1 ml / half cap', frequency: 'OD-BID on dry scalp', duration: '90 days', instructions: 'تدليك لطيف للفروة الجافة', route: 'topical' },
      { drugName: 'Ketoconazole 2% Shampoo', genericName: 'Ketoconazole', dosage: 'Wash scalp', frequency: 'Twice weekly', duration: '4 weeks', instructions: 'يُترك على الفروة 5 دقائق قبل الشطف', route: 'topical' },
    ],
    commonDiagnostics: [
      { type: 'lab', name: 'CBC, Serum Ferritin, Zinc, Vitamin D3 & TSH', urgency: 'routine' },
      { type: 'lab', name: 'Lipid Profile & LFT (Pre-Isotretinoin Baseline)', urgency: 'routine' },
      { type: 'lab', name: 'Serum Beta-hCG (Pregnancy Test)', urgency: 'urgent' },
      { type: 'pathology', name: 'Skin Punch Biopsy Histopathology', urgency: 'routine' },
    ],
    redFlags: [
      { keywords: ['stevens', 'mucosal', 'تقشر واسع', 'nikolsky', 'blisters'], alertAr: 'اشتباه متلازمة ستيفنز جونسون / انحلال البشرة السمي (SJS/TEN)', alertEn: 'Suspected SJS/TEN Severe Cutaneous Drug Reaction', actionAr: 'إيقاف الدواء المسبب فوراً والتحويل العاجل لوحدة الحروق/الطوارئ.', actionEn: 'Discontinue culprit drug immediately; urgent inpatient transfer.' },
    ],
  },

  // 6. Plastic & Reconstructive Surgery (جراحة التجميل والترميم)
  {
    id: 'plastic_surgery',
    category: 'surgical',
    nameAr: 'جراحة التجميل والترميم',
    nameEn: 'Plastic & Aesthetic Surgery',
    iconName: 'Wand2',
    accentColor: '#9333EA',
    anatomyModel: 'facial_anatomy',
    anatomyAvailableViews: ['facial_anatomy', 'surgical_visceral'],
    supportsProcedures: true,
    supportsBeforeAfter: true,
    supportsSessionTracker: true,
    chiefComplaintTemplates: [
      'استشارة حقن بوتوكس للتجاعيد الحركية / Botulinum toxin consultation',
      'استشارة حقن فيلر للشفاه أو الوجنات / Dermal filler facial harmonization',
      'استشارة تجميل الأنف (Rhinoplasty) / Aesthetic rhinoplasty consult',
      'استشارة شد الجفون (Blepharoplasty) / Upper/lower blepharoplasty',
      'إزالة ندبة أو ترميم جرح / Scar revision & reconstructive consult',
      'شفط دهون ونحت القوام / Liposuction & body contouring',
    ],
    hpiTemplates: [
      'تراجع المريضة لاستشارة تجميلية متكاملة وتقييم التناسق الوجهي دون سوابق تحسس لمواد الحقن.',
      'متابعة ما بعد العملية الجراحية التجميلية لتقييم التئام الجرح وزوال الوذمة والكدمات.',
    ],
    examinationTemplates: [
      'Facial symmetry assessed: hyperdynamic glabellar & frontalis rhytids, mild nasolabial fold deepening, good skin elasticity, intact facial nerve branches.',
      'Post-op surgical site clean, dry, well-approximated sutures, minimal expected ecchymosis, no hematoma or infection.',
    ],
    diagnosesTemplates: [
      'Dynamic Facial Rhytids — Glabella / Forehead / Crow\'s Feet',
      'Midface Volume Loss & Nasolabial Fold Deepening',
      'Nasal Dorsal Hump & Tip Ptosis (Rhinoplasty Candidate)',
      'Dermatochalasis of Upper Eyelids (H02.83)',
      'Hypertrophic / Keloid Scar (L91.0)',
    ],
    adviceTemplates: [
      'بعد البوتوكس: عدم الاستلقاء أو الانحناء أو تدليك المنطقة لمدة 4 ساعات وتجنب الساونا والرياضة العنيفة 24 ساعة.',
      'بعد الفيلر: الإكثار من الماء، كمادات باردة خفيفة، والمراجعة الفورية عند شحوب الجلد أو ألم نابض غير معتاد.',
    ],
    specialProcedures: [
      { id: 'ps-botox', name: 'حقن بوتوكس تجميلي (Botulinum Toxin A)', nameEn: 'Botulinum Toxin Type A Injection (3 Zones)', category: 'injection', deviceOrMaterial: 'Botox / Dysport 50U', targetArea: 'Glabella, Forehead, Crow\'s Feet', defaultFee: 180000 },
      { id: 'ps-filler', name: 'حقن فيلر حمض الهيالورونيك (1 ml HA Filler)', nameEn: 'Hyaluronic Acid Dermal Filler (1 ml)', category: 'injection', deviceOrMaterial: 'Cross-linked HA 1ml', targetArea: 'Lips / Cheeks / Jawline', defaultFee: 220000 },
      { id: 'ps-threads', name: 'شد الوجه بالخيوط (PDO/PCL Threads)', nameEn: 'PDO/PCL Thread Lift', category: 'surgical_aesthetic', deviceOrMaterial: 'Cog Threads', targetArea: 'Midface / Jawline', defaultFee: 450000 },
      { id: 'ps-bleph', name: 'جراحة شد الجفون العلوية (Upper Blepharoplasty)', nameEn: 'Upper Eyelid Blepharoplasty', category: 'surgical_aesthetic', deviceOrMaterial: 'Local Anesthesia + 6-0 Prolene', targetArea: 'Upper Eyelids', defaultFee: 900000 },
      { id: 'ps-scar', name: 'حقن ستيرويد داخل الندبة (Intralesional Triamcinolone)', nameEn: 'Intralesional Triamcinolone for Keloid', category: 'injection', deviceOrMaterial: 'Kenacort 40 mg/ml', targetArea: 'Keloid Scar', defaultFee: 40000 },
    ],
    commonMedications: [
      { drugName: 'Arnica / Reparil Gel', genericName: 'Aescin + Diethylamine Salicylate', dosage: 'Topical', frequency: 'TID gently', duration: '7 days', instructions: 'لتخفيف الكدمات والوذمة بعد الحقن', route: 'topical' },
      { drugName: 'Fusidic Acid 2% Cream', genericName: 'Fusidic Acid', dosage: 'Thin layer', frequency: 'BID', duration: '7 days', instructions: 'على مواضع الغرز أو الحقن', route: 'topical' },
      { drugName: 'Silicone Scar Gel (Dermatix)', genericName: 'Polysiloxane', dosage: 'Thin film', frequency: 'BID', duration: '90 days', instructions: 'يبدأ بعد التئام الجرح التام لتحسين مظهر الندبة', route: 'topical' },
    ],
    commonDiagnostics: [
      { type: 'lab', name: 'Pre-Op Panel (CBC, PT/INR, aPTT, Viral Screen HBsAg/HCV/HIV)', urgency: 'routine' },
      { type: 'radiology', name: 'Pre-Op Chest X-Ray & ECG (if GA planned)', urgency: 'routine' },
    ],
    redFlags: [
      { keywords: ['blanching', 'شحوب الجلد', 'livedo', 'رؤية ضبابية', 'vascular occlusion'], alertAr: 'طوارئ انسداد وعائي بعد الفيلر (Vascular Occlusion)', alertEn: 'CRITICAL: Suspected Filler Vascular Occlusion', actionAr: 'حقن Hyaluronidase فوراً بجرعة عالية + كمادات دافئة + أسبرين 300 ملغ + تقييم طارئ.', actionEn: 'Immediate high-dose Hyaluronidase flooding, warm compress, Aspirin 300mg.' },
    ],
  },

  // 7. OB/GYN (النسائية والتوليد)
  {
    id: 'obgyn',
    category: 'pediatrics_women',
    nameAr: 'النسائية والتوليد',
    nameEn: 'Obstetrics & Gynecology',
    iconName: 'HeartHandshake',
    accentColor: '#E11D48',
    anatomyModel: 'obgyn_pelvic',
    anatomyAvailableViews: ['obgyn_pelvic', 'surgical_visceral'],
    supportsProcedures: true,
    supportsBeforeAfter: false,
    supportsSessionTracker: true,
    chiefComplaintTemplates: [
      'متابعة حمل دورية وسونار جنيني / Routine Antenatal Care (ANC)',
      'تأخر الدورة الشهرية واضطرابها / Oligomenorrhea / Irregular cycles',
      'نزف رحمي غير طبيعي / Abnormal Uterine Bleeding (AUB)',
      'إفرازات مهبلية وحكة / Vaginal discharge & pruritus',
      'ألم أسفل البطن والحوض / Lower abdominal / pelvic pain',
      'استشارة تأخر الإنجاب ومتابعة التبويض / Subfertility & follicular tracking',
      'متابعة بعد الولادة القيصرية أو الطبيعية / Postnatal follow-up',
    ],
    hpiTemplates: [
      'حامل في الثلث الثاني تراجع لمتابعة الحمل الروتينية، حركة الجنين جيدة، لا يوجد نزف مهبلي أو نزول سوائل أو صداع شديد.',
      'اضطراب في انتظام الدورة الشهرية منذ 6 أشهر مع زيادة وزن طفيفة وشعرانية خفيفة.',
    ],
    examinationTemplates: [
      'BP normal, no pedal edema. Abdomen: fundal height corresponds to gestational age, fetal heart rate positive (~142 bpm), no uterine tenderness.',
      'Abdomen: soft, lax, mild suprapubic tenderness, no palpable adnexal mass. Speculum exam deferred / normal cervix.',
    ],
    diagnosesTemplates: [
      'Routine Antenatal Pregnancy Follow-up (Z34.9)',
      'Polycystic Ovary Syndrome / PCOS (E28.2)',
      'Vulvovaginal Candidiasis (B37.3)',
      'Bacterial Vaginosis (N76.0)',
      'Iron Deficiency Anemia in Pregnancy (O99.0)',
      'Threatened Miscarriage (O20.0)',
      'Uterine Leiomyoma / Fibroid (D25.9)',
      'Gestational Diabetes Mellitus / GDM (O24.4)',
    ],
    adviceTemplates: [
      'الالتزام بحمض الفوليك والفيتامينات، مراجعة الطوارئ فوراً عند نزف مهبلي، نزول ماء، صداع شديد مع زغللة عين، أو تناقص حركة الجنين.',
      'تنظيم الوزن والنشاط البدني لتحسين حساسية الإنسولين وانتظام الإباضة.',
    ],
    specialProcedures: [
      { id: 'ob-us', name: 'سونار متابعة الحمل أو الحوض (Pelvic/OB US)', nameEn: 'Obstetric / Transvaginal Pelvic Ultrasound', category: 'general_procedure', deviceOrMaterial: '3D/4D Ultrasound', targetArea: 'Uterus / Fetus / Ovaries', defaultFee: 30000 },
      { id: 'ob-pap', name: 'مسحة عنق الرحم (Pap Smear)', nameEn: 'Cervical Cytology (Pap Smear)', category: 'general_procedure', deviceOrMaterial: 'Cytobrush + Liquid Cytology', targetArea: 'Cervix', defaultFee: 35000 },
      { id: 'ob-iud', name: 'تركيب أو رفع اللولب الرحمي (IUD)', nameEn: 'IUD Insertion / Removal', category: 'general_procedure', deviceOrMaterial: 'Copper / Hormonal IUD', targetArea: 'Uterine Cavity', defaultFee: 60000 },
      { id: 'ob-ctg', name: 'تخطيط نبض الجنين وتقلصات الرحم (CTG)', nameEn: 'Cardiotocography (NST/CTG)', category: 'general_procedure', deviceOrMaterial: 'Fetal Monitor', targetArea: 'Fetus', defaultFee: 20000 },
    ],
    commonMedications: [
      { drugName: 'Folic Acid 400 mcg / 5 mg Tab', genericName: 'Folic Acid', dosage: '5 mg', frequency: 'OD', duration: '90 days', instructions: 'يومياً في الثلث الأول من الحمل', route: 'oral' },
      { drugName: 'Prenatal Multivitamin + Iron + DHA', genericName: 'Prenatal Vitamins', dosage: '1 cap', frequency: 'OD after lunch', duration: '30 days', instructions: 'مكمل حمل شامل يومياً', route: 'oral' },
      { drugName: 'Micronized Progesterone 200 mg Cap', genericName: 'Progesterone', dosage: '200 mg', frequency: 'BID vaginal/oral', duration: '14 days', instructions: 'لتثبيت الحمل حسب التوجيه', route: 'oral' },
      { drugName: 'Clotrimazole 500 mg Vaginal Pessary', genericName: 'Clotrimazole', dosage: '500 mg', frequency: 'Single dose at bedtime', duration: '1 day', instructions: 'تحميلة مهبلية واحدة مساءً', route: 'topical' },
      { drugName: 'Methyldopa 250 mg Tab', genericName: 'Methyldopa', dosage: '250 mg', frequency: 'BID-TID', duration: '30 days', instructions: 'خافض ضغط آمن أثناء الحمل', route: 'oral' },
    ],
    commonDiagnostics: [
      { type: 'lab', name: 'CBC, Blood Group & Rh Factor', urgency: 'routine' },
      { type: 'lab', name: 'Serum Quantitative Beta-hCG', urgency: 'urgent' },
      { type: 'lab', name: 'OGTT 75g (Gestational Diabetes Screen) & TSH', urgency: 'routine' },
      { type: 'lab', name: 'Hormonal Profile (FSH, LH, Prolactin, AMH, Free Testosterone)', urgency: 'routine' },
      { type: 'lab', name: 'General Urine Examination (Proteinuria / UTI)', urgency: 'routine' },
      { type: 'radiology', name: 'Anomaly Scan (18-22 Weeks) / Doppler Ultrasound', urgency: 'routine' },
      { type: 'pathology', name: 'Pap Smear / Endometrial Biopsy Cytology', urgency: 'routine' },
    ],
    redFlags: [
      { keywords: ['ectopic', 'حمل خارج الرحم', 'severe unilateral pain', 'نزف حاد'], alertAr: 'اشتباه حمل خارج الرحم أو انفصال مشيمة', alertEn: 'Suspected Ectopic Pregnancy / Placental Abruption', actionAr: 'تقييم هيموديناميكي فوري، سونار عاجل، وفحص Beta-hCG وزمرة دم.', actionEn: 'Assess hemodynamic stability, urgent ultrasound, Beta-hCG & crossmatch.' },
      { keywords: ['preeclampsia', 'تسمم حمل', 'زغللة', 'epigastric', 'صداع شديد'], alertAr: 'اشتباه ما قبل الإرجاج الشديد (Severe Preeclampsia)', alertEn: 'Suspected Severe Preeclampsia', actionAr: 'فحص ضغط الدم، بروتين البول، إنزيمات الكبد والصفيحات (HELLP) فوراً.', actionEn: 'Check BP, urine protein, LFTs & platelets (HELLP) urgently.' },
    ],
  },

  // 8. Ophthalmology (طب وجراحة العيون)
  {
    id: 'ophthalmology',
    category: 'surgical',
    nameAr: 'طب وجراحة العيون',
    nameEn: 'Ophthalmology',
    iconName: 'Eye',
    accentColor: '#2563EB',
    anatomyModel: 'ocular_eye',
    anatomyAvailableViews: ['ocular_eye', 'neuro_brain_spine'],
    supportsProcedures: true,
    supportsBeforeAfter: true,
    supportsSessionTracker: false,
    chiefComplaintTemplates: [
      'غشاوة وتدني حدة الإبصار / Blurred vision & decreased visual acuity',
      'احمرار العين وحرقة ودموع / Red eye, irritation & tearing',
      'جفاف العين وإجهاد الشاشات / Dry eyes & digital eye strain',
      'فحص قاع العين لمرضى السكري / Diabetic retinopathy screening',
      'رؤية ذباب طائر أو ومضات ضوئية / Floaters & photopsia (flashes)',
      'ألم عين حاد وهالات حول الضوء / Acute ocular pain & halos (Glaucoma)',
    ],
    hpiTemplates: [
      'تدني تدريجي غير مؤلم في وضوح الرؤية البعيدة والليلية مع وهج حول الأضواء منذ عدة أشهر.',
      'احمرار وإفرازات مائية وحكة بالعينين منذ 3 أيام دون ألم عميق أو تدني شديد بالرؤية.',
    ],
    examinationTemplates: [
      'VA: OD 6/6, OS 6/6. IOP: OD 14 mmHg, OS 15 mmHg. Slit-lamp: clear corneas, quiet anterior chambers, round reactive pupils, clear lenses. Fundus: crisp optic discs (CDR 0.3), flat maculae.',
      'Slit-lamp: bilateral conjunctival injection, mild papillary reaction, clear cornea with negative fluorescein stain, deep AC.',
      'Lens: moderate nuclear sclerosis cataract (NS+2) OU; fundus view slightly hazy.',
    ],
    diagnosesTemplates: [
      'Refractive Error — Myopia / Astigmatism (H52.1)',
      'Dry Eye Syndrome / Keratoconjunctivitis Sicca (H04.12)',
      'Allergic / Viral Conjunctivitis (H10.1)',
      'Age-Related Cataract (H25.9)',
      'Primary Open-Angle Glaucoma (H40.11)',
      'Non-Proliferative Diabetic Retinopathy / NPDR (E11.31)',
      'Corneal Abrasion (S05.0)',
    ],
    adviceTemplates: [
      'قاعدة 20-20-20 لإراحة العين أمام الشاشات مع استخدام القطرات المرطبة الخالية من المواد الحافظة.',
      'عدم فرك العينين، والمراجعة الفورية عند ومضات ضوئية مفاجئة، ستارة سوداء في مجال الرؤية، أو ألم عين شديد مع غثيان.',
    ],
    specialProcedures: [
      { id: 'oph-slit', name: 'فحص المصباح الشقي وقياس ضغط العين (IOP)', nameEn: 'Slit-Lamp Biomicroscopy & Tonometry', category: 'general_procedure', deviceOrMaterial: 'Slit Lamp + Goldmann Tonometer', targetArea: 'Anterior Segment', defaultFee: 20000 },
      { id: 'oph-oct', name: 'تصوير الشبكية المقطعي (Macular / RNFL OCT)', nameEn: 'Optical Coherence Tomography (OCT)', category: 'general_procedure', deviceOrMaterial: 'Spectral-Domain OCT', targetArea: 'Macula & Optic Nerve', defaultFee: 45000 },
      { id: 'oph-refract', name: 'فحص النظر الآلي ووصف النظارة (Autorefraction)', nameEn: 'Autorefraction & Subjective Refraction', category: 'general_procedure', deviceOrMaterial: 'Autorefractor + Phoropter', targetArea: 'Visual Acuity', defaultFee: 15000 },
      { id: 'oph-fb', name: 'إزالة جسم غريب من القرنية (Corneal FB Removal)', nameEn: 'Slit-Lamp Corneal Foreign Body Removal', category: 'general_procedure', deviceOrMaterial: 'Topical Anesthetic + 27G Needle', targetArea: 'Cornea', defaultFee: 35000 },
    ],
    commonMedications: [
      { drugName: 'Sodium Hyaluronate 0.15% Eye Drops (PF)', genericName: 'Artificial Tears', dosage: '1 drop OU', frequency: 'QID / PRN', duration: '30 days', instructions: 'قطرة مرطبة خالية من المواد الحافظة', route: 'ophthalmic' },
      { drugName: 'Moxifloxacin 0.5% Eye Drops', genericName: 'Moxifloxacin', dosage: '1 drop affected eye', frequency: 'TID', duration: '7 days', instructions: 'مضاد حيوي موضعي للعين', route: 'ophthalmic' },
      { drugName: 'Olopatadine 0.2% Eye Drops', genericName: 'Olopatadine', dosage: '1 drop OU', frequency: 'OD', duration: '14 days', instructions: 'للحساسية والحكة العينية', route: 'ophthalmic' },
      { drugName: 'Latanoprost 0.005% Eye Drops', genericName: 'Latanoprost', dosage: '1 drop OU', frequency: 'Once at bedtime', duration: '30 days', instructions: 'مساءً لخفض ضغط العين', route: 'ophthalmic' },
    ],
    commonDiagnostics: [
      { type: 'radiology', name: 'Macular & Optic Disc OCT', urgency: 'routine' },
      { type: 'radiology', name: 'Automated Visual Field (Perimetry)', urgency: 'routine' },
      { type: 'radiology', name: 'B-Scan Ocular Ultrasound', urgency: 'urgent' },
      { type: 'lab', name: 'HbA1c & Fasting Blood Sugar (Diabetic Eye)', urgency: 'routine' },
    ],
    redFlags: [
      { keywords: ['curtain', 'ستارة', 'flashes', 'ومضات', 'sudden vision loss', 'فقدان بصر مفاجئ', 'halos'], alertAr: 'طوارئ عينية (انفصال شبكية / زرق حاد / انسداد شريان)', alertEn: 'Ophthalmic Emergency (RD / Acute Angle Closure)', actionAr: 'قياس IOP فوري وتوسيع/فحص قاع العين والتحويل العاجل لجراحة الشبكية.', actionEn: 'Immediate IOP check, fundoscopy, urgent vitreoretinal referral.' },
    ],
  },

  // 9. Orthopedics (جراحة العظام والكسور والمفاصل)
  {
    id: 'orthopedics',
    category: 'surgical',
    nameAr: 'جراحة العظام والكسور',
    nameEn: 'Orthopedics & Traumatology',
    iconName: 'Bone',
    accentColor: '#D97706',
    anatomyModel: 'orthopedic_msk',
    anatomyAvailableViews: ['orthopedic_msk', 'neuro_brain_spine'],
    supportsProcedures: true,
    supportsBeforeAfter: false,
    supportsSessionTracker: true,
    chiefComplaintTemplates: [
      'ألم أسفل الظهر مع انتشار للساق (عرق النسا) / Low back pain & sciatica',
      'ألم وتيبس مفصل الركبة / Knee pain, crepitus & osteoarthritis',
      'إصابة رياضية أو التواء كاحل / Sports injury / Ankle sprain',
      'ألم وتحدد حركة الكتف / Shoulder impingement / rotator cuff pain',
      'تنميل الأصابع (متلازمة النفق الرسغي) / Hand paresthesia (CTS)',
      'متابعة كسر وجبيرة / Post-fracture cast follow-up',
    ],
    hpiTemplates: [
      'ألم أسفل الظهر منذ أسبوعين يزداد عند الانحناء والجلوس الطويل ويمتد للجهة الخلفية للفخذ دون سلس بولي أو ضعف حاد بالقدم.',
      'ألم مزمن بالركبة يزداد عند صعود الدرج مع تيبس صباحي قصير أقل من 30 دقيقة.',
    ],
    examinationTemplates: [
      'Spine: mild lumbar paraspinal tenderness, SLR positive at 45° on right, intact distal motor power 5/5 (EHL/ankle dorsiflexion), intact sensation, normal DTRs.',
      'Knee: mild joint line tenderness medially, minimal effusion, crepitus on flexion/extension, Lachman & Drawer tests negative, stable collateral ligaments, intact distal NV status.',
      'Limb: intact distal pulses, capillary refill < 2s, full sensory/motor distal function.',
    ],
    diagnosesTemplates: [
      'Knee Osteoarthritis (M17.9)',
      'Lumbar Disc Herniation with Radiculopathy (M51.16)',
      'Mechanical Low Back Pain (M54.5)',
      'Rotator Cuff Tendinopathy / Impingement (M75.1)',
      'Lateral Ankle Ligament Sprain (S93.4)',
      'Carpal Tunnel Syndrome (G56.0)',
      'Plantar Fasciitis (M72.2)',
    ],
    adviceTemplates: [
      'تطبيق بروتوكول RICE في الإصابات الحادة (راحة، ثلج، رباط ضاغط، رفع الطرف) وتجنب حمل الأثقال.',
      'العلاج الطبيعي وتقوية العضلات الرباعية وعضلات الجذع، مع المراجعة الفورية عند خدر منطقة السرج أو ضعف مفاجئ بالقدم.',
    ],
    specialProcedures: [
      { id: 'ort-inj', name: 'حقن مفصل الركبة أو الكتف (Intra-Articular Injection)', nameEn: 'Intra-Articular Steroid / Hyaluronic Acid Injection', category: 'injection', deviceOrMaterial: 'Triamcinolone / HA Syringe', targetArea: 'Knee / Shoulder Joint', defaultFee: 75000 },
      { id: 'ort-cast', name: 'تجبيس أو وضع جبيرة فايبر (Fiberglass Cast/Splint)', nameEn: 'Fiberglass Cast / Backslab Immobilization', category: 'general_procedure', deviceOrMaterial: 'Fiberglass Cast Roll', targetArea: 'Limb / Wrist / Ankle', defaultFee: 45000 },
      { id: 'ort-prp', name: 'حقن بلازما للمفاصل والأوتار (MSK PRP)', nameEn: 'Orthopedic PRP Joint/Tendon Injection', category: 'injection', deviceOrMaterial: 'Autologous PRP', targetArea: 'Knee / Tennis Elbow', defaultFee: 90000 },
      { id: 'ort-asp', name: 'بزل سائل مفصلي (Joint Arthrocentesis)', nameEn: 'Diagnostic/Therapeutic Arthrocentesis', category: 'general_procedure', deviceOrMaterial: '18G Needle + Sterile Kit', targetArea: 'Knee Effusion', defaultFee: 40000 },
    ],
    commonMedications: [
      { drugName: 'Celecoxib 200 mg Cap', genericName: 'Celecoxib', dosage: '200 mg', frequency: 'OD-BID after meal', duration: '10 days', instructions: 'بعد الطعام لتخفيف ألم والتهاب المفصل', route: 'oral' },
      { drugName: 'Orphenadrine / Paracetamol (Norgesic) Tab', genericName: 'Orphenadrine + Paracetamol', dosage: '1 tab', frequency: 'TID', duration: '7 days', instructions: 'مرخي عضلي ومسكن؛ قد يسبب نعاساً خفيفاً', route: 'oral' },
      { drugName: 'Pregabalin 75 mg Cap', genericName: 'Pregabalin', dosage: '75 mg', frequency: 'OD at bedtime', duration: '14 days', instructions: 'مساءً لآلام الأعصاب وعرق النسا', route: 'oral' },
      { drugName: 'Diclofenac 1% Emulgel', genericName: 'Diclofenac Topical', dosage: 'Apply locally', frequency: 'TID', duration: '14 days', instructions: 'دهان موضعي على المفصل المؤلم', route: 'topical' },
      { drugName: 'Calcium + Vitamin D3 Tab', genericName: 'Calcium Carbonate + D3', dosage: '600mg / 400IU', frequency: 'OD after meal', duration: '60 days', instructions: 'لدعم صحة العظام والتئام الكسور', route: 'oral' },
    ],
    commonDiagnostics: [
      { type: 'radiology', name: 'Plain X-Ray (AP & Lateral Views)', urgency: 'routine' },
      { type: 'radiology', name: 'MRI Lumbar Spine / Knee Joint', urgency: 'routine' },
      { type: 'radiology', name: 'DEXA Bone Mineral Density Scan', urgency: 'routine' },
      { type: 'lab', name: 'Serum Vitamin D3, Calcium, Uric Acid, ESR & CRP', urgency: 'routine' },
    ],
    redFlags: [
      { keywords: ['cauda equina', 'سلس بولي', 'saddle anesthesia', 'foot drop', 'سقوط قدم'], alertAr: 'طوارئ متلازمة ذيل الفرس (Cauda Equina Syndrome)', alertEn: 'CRITICAL: Suspected Cauda Equina Syndrome', actionAr: 'تصوير رنين مغناطيسي MRI طارئ للفقرات القطنية وتحويل فوري لجراحة العمود الفقري.', actionEn: 'Emergent Lumbar MRI and immediate spine surgery transfer.' },
    ],
  },

  // 10. Neurology (أمراض الجملة العصبية)
  {
    id: 'neurology',
    category: 'internal_medical',
    nameAr: 'أمراض الجملة العصبية',
    nameEn: 'Neurology',
    iconName: 'Brain',
    accentColor: '#4F46E5',
    anatomyModel: 'neuro_brain_spine',
    anatomyAvailableViews: ['neuro_brain_spine', 'ocular_eye'],
    supportsProcedures: true,
    supportsBeforeAfter: false,
    supportsSessionTracker: false,
    chiefComplaintTemplates: [
      'صداع شقيقي نابض مع غثيان / Migraine headache & photophobia',
      'دوار واختلال توازن / Vertigo & disequilibrium',
      'نوبة اختلاج / صرع / Seizure episode follow-up',
      'خدر وتنميل بالأطراف / Peripheral neuropathy & paresthesia',
      'ضعف مفاجئ بنصف الجسم أو ثقل لسان / Acute hemiparesis or dysarthria',
      'رعشة اليدين وبطء الحركة / Resting tremor & bradykinesia',
    ],
    hpiTemplates: [
      'نوبات صداع نصف رأسي نابض تتكرر أسبوعياً وترافقها حساسية للضوء والصوت، تستمر ساعات.',
      'تنميل وخدر تدريجي بالقدمين بنمط القفاز والجورب خاصة ليلاً لدى مريض سكري.',
    ],
    examinationTemplates: [
      'Higher mental functions intact, GCS 15/15. Cranial nerves II-XII intact, no facial asymmetry. Motor: normal tone, power 5/5 all limbs, reflexes +2 symmetrical, plantars flexor. Sensory & cerebellar tests intact.',
      'Stocking-distribution decreased pinprick and vibration sensation bilaterally; ankle jerks diminished.',
    ],
    diagnosesTemplates: [
      'Migraine without Aura (G43.0)',
      'Tension-Type Headache (G44.2)',
      'Epilepsy / Generalized Seizure Disorder (G40.9)',
      'Diabetic Peripheral Neuropathy (E11.42)',
      'Benign Paroxysmal Positional Vertigo / BPPV (H81.1)',
      'Bell\'s Palsy / Facial Nerve Palsy (G51.0)',
      'Parkinson\'s Disease (G20)',
    ],
    adviceTemplates: [
      'تدوين مفكرة الصداع وتجنب المحفزات (السهر، الجفاف، الكافيين المفرط).',
      'للمرضى المصابين بالصرع: الالتزام التام بالمواعيد وعدم قيادة السيارة أو السباحة منفرداً حتى ضبط النوبات.',
      'قاعدة FAST: التوجه الفوري للطوارئ عند اعوجاج الوجه، ثقل الذراع، أو تلعثم الكلام.',
    ],
    specialProcedures: [
      { id: 'neu-eeg', name: 'تخطيط الدماغ الكهربائي (Digital EEG)', nameEn: 'Routine Digital Electroencephalogram (EEG)', category: 'general_procedure', deviceOrMaterial: '21-Channel EEG', targetArea: 'Cerebral Cortex', defaultFee: 45000 },
      { id: 'neu-emg', name: 'تخطيط الأعصاب والعضلات (EMG / NCS)', nameEn: 'Nerve Conduction Study & EMG', category: 'general_procedure', deviceOrMaterial: 'EMG Machine', targetArea: 'Peripheral Nerves', defaultFee: 60000 },
      { id: 'neu-epley', name: 'مناورة إيبلي لعلاج الدوار الوضعي (Epley Maneuver)', nameEn: 'Canalith Repositioning (Epley Maneuver)', category: 'general_procedure', deviceOrMaterial: 'Clinical Maneuver', targetArea: 'Posterior Semicircular Canal', defaultFee: 25000 },
    ],
    commonMedications: [
      { drugName: 'Sumatriptan 50 mg Tab', genericName: 'Sumatriptan', dosage: '50 mg', frequency: 'At migraine onset (max 200mg/d)', duration: 'PRN', instructions: 'عند بداية نوبة الشقيقة فوراً', route: 'oral' },
      { drugName: 'Levetiracetam 500 mg Tab', genericName: 'Levetiracetam', dosage: '500 mg', frequency: 'BID (q12h)', duration: '30 days', instructions: 'عدم إيقافه فجأة مطلقاً', route: 'oral' },
      { drugName: 'Gabapentin 300 mg Cap', genericName: 'Gabapentin', dosage: '300 mg', frequency: 'OD-BID (titrate)', duration: '30 days', instructions: 'لآلام الأعصاب المحيطية', route: 'oral' },
      { drugName: 'Betahistine 16 mg Tab', genericName: 'Betahistine', dosage: '16 mg', frequency: 'TID after meals', duration: '14 days', instructions: 'لتخفيف الدوار الدهليزي', route: 'oral' },
      { drugName: 'Mecobalamin (Vit B12) 500 mcg Tab', genericName: 'Methylcobalamin', dosage: '500 mcg', frequency: 'TID', duration: '30 days', instructions: 'لدعم الأعصاب المحيطية', route: 'oral' },
    ],
    commonDiagnostics: [
      { type: 'radiology', name: 'Brain MRI with/without Contrast', urgency: 'routine' },
      { type: 'radiology', name: 'Non-Contrast Brain CT (Rule out hemorrhage)', urgency: 'urgent' },
      { type: 'radiology', name: 'Carotid Duplex Ultrasound', urgency: 'routine' },
      { type: 'lab', name: 'Vitamin B12, Folate, HbA1c, TSH & Electrolytes', urgency: 'routine' },
    ],
    redFlags: [
      { keywords: ['thunderclap', 'أسوأ صداع', 'hemiparesis', 'ثقل لسان', 'اعوجاج فم', 'stroke'], alertAr: 'طوارئ عصبية: اشتباه سكتة دماغية أو نزف تحت العنكبوتية', alertEn: 'CRITICAL: Suspected Acute Stroke / SAH', actionAr: 'تفعيل بروتوكول السكتة (CT Brain عاجل خلال دقائق وتقييم إذابة الخثرة).', actionEn: 'Activate Code Stroke — Immediate Non-Contrast Brain CT.' },
    ],
  },

  // 11. General Surgery (الجراحة العامة والمنظارية)
  {
    id: 'general_surgery',
    category: 'surgical',
    nameAr: 'الجراحة العامة والمنظارية',
    nameEn: 'General & Laparoscopic Surgery',
    iconName: 'Scissors',
    accentColor: '#0369A1',
    anatomyModel: 'surgical_visceral',
    anatomyAvailableViews: ['surgical_visceral', 'urology_renal'],
    supportsProcedures: true,
    supportsBeforeAfter: false,
    supportsSessionTracker: false,
    chiefComplaintTemplates: [
      'ألم ربع علوي أيمن ومغص مراري / RUQ biliary colic after fatty meals',
      'ألم ربع سفلي أيمن (اشتباه زائدة) / RLQ abdominal pain (Appendicitis?)',
      'انتفاخ إربي أو سري (فتق) / Inguinal or umbilical hernia swelling',
      'نزف شرجي وبواسير / Rectal bleeding & hemorrhoids / anal fissure',
      'كتلة جلدية أو كيس دهني / Subcutaneous lipoma / sebaceous cyst',
      'متابعة جرح ما بعد العملية وتبديل ضماد / Post-op wound follow-up',
    ],
    hpiTemplates: [
      'نوبات ألم مغصي بالربع العلوي الأيمن بعد الوجبات الدسمة تمتد للكتف الأيمن مع غثيان دون يرقان.',
      'انتفاخ إربي أيمن يظهر عند الوقوف والسعال ويختفي عند الاستلقاء، قابل للرد، غير مؤلم بشدة.',
    ],
    examinationTemplates: [
      'Abdomen: soft, mild RUQ tenderness, Murphy sign positive, no guarding or rigidity, bowel sounds audible.',
      'Groin: reducible right inguinal swelling with positive cough impulse, non-tender, normal overlying skin.',
      'Wound: clean surgical incision, well-approximated edges, no erythema, pus, or dehiscence.',
    ],
    diagnosesTemplates: [
      'Symptomatic Cholelithiasis / Gallstones (K80.2)',
      'Acute Appendicitis (K35.8)',
      'Uncomplicated Inguinal Hernia (K40.9)',
      'Internal Hemorrhoids Grade II-III (K64.1)',
      'Acute / Chronic Anal Fissure (K60.2)',
      'Subcutaneous Lipoma / Epidermoid Cyst (D17.9)',
      'Pilonidal Sinus (L05.9)',
    ],
    adviceTemplates: [
      'الالتزام بحمية قليلة الدهون وتجنب الإمساك بالإكثار من الألياف والماء.',
      'المراجعة العاجلة للطوارئ عند تصلب البطن، قيء مستمر، ارتفاع حرارة، أو عدم قابلية رد الفتق مع ألم شديد.',
    ],
    specialProcedures: [
      { id: 'gs-dress', name: 'تبديل ضماد جراحي وإزالة خيوط (Wound Care / Suture Removal)', nameEn: 'Sterile Wound Dressing & Suture Removal', category: 'general_procedure', deviceOrMaterial: 'Sterile Dressing Pack', targetArea: 'Incision Site', defaultFee: 15000 },
      { id: 'gs-id', name: 'فتح وتصريف خراج تحت التخدير الموضعي (I&D)', nameEn: 'Abscess Incision & Drainage (I&D)', category: 'general_procedure', deviceOrMaterial: 'Lidocaine 2% + Blade #11', targetArea: 'Abscess Cavity', defaultFee: 45000 },
      { id: 'gs-excision', name: 'استئصال كيس دهني أو ورم شحمي صغير', nameEn: 'Minor Excision of Lipoma / Sebaceous Cyst', category: 'general_procedure', deviceOrMaterial: 'Minor Surgery Set + 4-0 Nylon', targetArea: 'Subcutaneous Lesion', defaultFee: 80000 },
      { id: 'gs-procto', name: 'فحص الشرج بالمنظار (Proctoscopy)', nameEn: 'Diagnostic Anoscopy / Proctoscopy', category: 'general_procedure', deviceOrMaterial: 'Proctoscope', targetArea: 'Anorectal Canal', defaultFee: 25000 },
    ],
    commonMedications: [
      { drugName: 'Diosmin / Hesperidin (Daflon) 500 mg Tab', genericName: 'MPFF', dosage: '500 mg', frequency: 'BID (acute: 3g/d taper)', duration: '14 days', instructions: 'مع الوجبات لتقوية الأوردة وتخفيف البواسير', route: 'oral' },
      { drugName: 'Lactulose Syrup 15-30 ml', genericName: 'Lactulose', dosage: '15 ml', frequency: 'OD-BID', duration: '14 days', instructions: 'ملين لطيف لمنع الإمساك والشد', route: 'oral' },
      { drugName: 'GTN 0.2% / Diltiazem 2% Rectal Ointment', genericName: 'Topical Vasodilator', dosage: 'Pea-sized', frequency: 'BID locally', duration: '4 weeks', instructions: 'لعلاج الشق الشرجي وتخفيف التشنج', route: 'topical' },
      { drugName: 'Cefuroxime 500 mg Tab', genericName: 'Cefuroxime', dosage: '500 mg', frequency: 'BID', duration: '7 days', instructions: 'بعد الطعام للوقاية أو علاج التهاب الجروح', route: 'oral' },
    ],
    commonDiagnostics: [
      { type: 'radiology', name: 'Abdominal & Pelvic Ultrasound', urgency: 'urgent' },
      { type: 'radiology', name: 'CT Abdomen & Pelvis with IV/Oral Contrast', urgency: 'urgent' },
      { type: 'lab', name: 'CBC, CRP, LFT, Amylase, Lipase & Coagulation Profile', urgency: 'urgent' },
      { type: 'pathology', name: 'Excisional Biopsy Histopathology', urgency: 'routine' },
    ],
    redFlags: [
      { keywords: ['rigid abdomen', 'بطن خشبي', 'strangulated', 'فتق مختنق', 'rebound'], alertAr: 'بطن جراحي حاد / فتق مختنق', alertEn: 'Surgical Emergency: Peritonitis / Strangulated Hernia', actionAr: 'إبقاء المريض صائماً (NPO)، سوائل وريدية، وتحويل فوري لصالة العمليات.', actionEn: 'Keep NPO, IV access, immediate surgical admission.' },
    ],
  },

  // 12. ENT (الأنف والأذن والحنجرة)
  {
    id: 'ent',
    category: 'surgical',
    nameAr: 'الأنف والأذن والحنجرة',
    nameEn: 'Otolaryngology (ENT)',
    iconName: 'Ear',
    accentColor: '#0891B2',
    anatomyModel: 'ent_airway',
    anatomyAvailableViews: ['ent_airway', 'facial_anatomy'],
    supportsProcedures: true,
    supportsBeforeAfter: false,
    supportsSessionTracker: false,
    chiefComplaintTemplates: [
      'ألم أذن وضعف سمع وانسداد / Otalgia & muffled hearing',
      'التهاب لوزتين وصعوبة بلع / Sore throat & odynophagia',
      'احتقان أنف وصداع جيبي / Nasal obstruction & facial sinus pressure',
      'رعاف (نزف أنفي) متكرر / Recurrent epistaxis',
      'بحة صوت مستمرة / Persistent hoarseness of voice',
      'طنين أذن ودوار / Tinnitus & vertigo',
    ],
    hpiTemplates: [
      'انسداد أنفي مزمن مع صداع جبهي ووجني يزداد عند الانحناء وإفرازات خلف أنفية منذ 10 أيام.',
      'ألم حاد في الأذن اليمنى مع ضعف سمع خفيف بعد السباحة أو استخدام أعواد القطن.',
    ],
    examinationTemplates: [
      'Ears: EAC patent, bilateral TMs intact with normal light reflex. Nose: mild inferior turbinate hypertrophy, septum mildly deviated to left. Throat: tonsils grade II, no exudate.',
      'Right EAC edematous with debris and severe tragal tenderness (Otitis Externa).',
      'Oropharynx: bilateral tonsillar hypertrophy grade III with whitish follicular exudate and tender anterior cervical lymphadenopathy.',
    ],
    diagnosesTemplates: [
      'Acute Bacterial Rhinosinusitis (J01.9)',
      'Allergic Rhinitis (J30.9)',
      'Acute Otitis Externa (H60.9)',
      'Impacted Cerumen / Ear Wax (H61.2)',
      'Acute Exudative Tonsillitis (J03.9)',
      'Deviated Nasal Septum (J34.2)',
      'Acute Laryngitis (J04.0)',
    ],
    adviceTemplates: [
      'تجنب إدخال أعواد القطن داخل الأذن، والالتزام بغسول الأنف الملحي يومياً.',
      'إراحة الصوت التامة مع الإكثار من السوائل الدافئة وتجنب الهمس والتدخين عند بحة الصوت.',
    ],
    specialProcedures: [
      { id: 'ent-suction', name: 'تنظيف الأذن بالشفط المجهري / إزالة الشمع', nameEn: 'Microscopic Ear Suctioning / Wax Removal', category: 'general_procedure', deviceOrMaterial: 'ENT Microscope + Micro-suction', targetArea: 'External Auditory Canal', defaultFee: 25000 },
      { id: 'ent-naso', name: 'تنظير الأنف والبلعوم والحنجرة المرن', nameEn: 'Flexible Nasopharyngolaryngoscopy', category: 'general_procedure', deviceOrMaterial: 'Fiberoptic Nasoendoscope', targetArea: 'Nasal Cavity & Larynx', defaultFee: 45000 },
      { id: 'ent-audio', name: 'تخطيط السمع وضغط الأذن (Audiometry & Tympanometry)', nameEn: 'Pure Tone Audiometry & Tympanometry', category: 'general_procedure', deviceOrMaterial: 'Audiometer', targetArea: 'Middle/Inner Ear', defaultFee: 30000 },
      { id: 'ent-cautery', name: 'كي رعاف أنفي (Silver Nitrate Cautery)', nameEn: 'Chemical Cautery for Anterior Epistaxis', category: 'general_procedure', deviceOrMaterial: 'Silver Nitrate Stick', targetArea: 'Little\'s Area', defaultFee: 30000 },
    ],
    commonMedications: [
      { drugName: 'Mometasone Furoate Nasal Spray 50 mcg', genericName: 'Mometasone Nasal', dosage: '2 sprays each nostril', frequency: 'OD', duration: '30 days', instructions: 'توجيه البخاخ نحو الجدار الخارجي للأنف بعيداً عن الحاجز', route: 'topical' },
      { drugName: 'Ciprofloxacin + Dexamethasone Ear Drops', genericName: 'Ciprodex', dosage: '4 drops affected ear', frequency: 'BID', duration: '7 days', instructions: 'تدفئة القطرة باليد قبل التقطير', route: 'otic' },
      { drugName: 'Seawater Hypertonic Nasal Spray', genericName: 'Saline Nasal Rinse', dosage: '2 sprays each nostril', frequency: 'TID', duration: '14 days', instructions: 'لفتح المجاري الأنفية وتنظيف الجيوب', route: 'topical' },
      { drugName: 'Fexofenadine 180 mg Tab', genericName: 'Fexofenadine', dosage: '180 mg', frequency: 'OD', duration: '14 days', instructions: 'مضاد حساسية غير مسبب للنعاس', route: 'oral' },
    ],
    commonDiagnostics: [
      { type: 'radiology', name: 'CT Paranasal Sinuses (Coronal/Axial)', urgency: 'routine' },
      { type: 'radiology', name: 'Neck & Thyroid Ultrasound', urgency: 'routine' },
      { type: 'lab', name: 'CBC, CRP & Throat Swab Culture', urgency: 'routine' },
    ],
    redFlags: [
      { keywords: ['stridor', 'صرير تنفسي', 'drooling', 'سيلان لعاب', 'quinsy', 'peritonsillar'], alertAr: 'خطر انسداد مجرى التنفس العلوي (Stridor / Epiglottitis / Quinsy)', alertEn: 'Upper Airway Compromise Risk', actionAr: 'تأمين مجرى التنفس والتحويل الفوري لطوارئ الـ ENT.', actionEn: 'Secure airway assessment; urgent ENT emergency intervention.' },
    ],
  },

  // 13. Urology (جراحة المسالك البولية والذكورة)
  {
    id: 'urology',
    category: 'surgical',
    nameAr: 'جراحة المسالك البولية',
    nameEn: 'Urology & Andrology',
    iconName: 'Droplets',
    accentColor: '#0284C7',
    anatomyModel: 'urology_renal',
    anatomyAvailableViews: ['urology_renal', 'surgical_visceral'],
    supportsProcedures: true,
    supportsBeforeAfter: false,
    supportsSessionTracker: false,
    chiefComplaintTemplates: [
      'مغص كلوي حاد وألم خاصرة / Acute renal colic & flank pain',
      'حرقة وتكرار البول / Dysuria, frequency & urgency (UTI)',
      'ضعف تدفق البول وتبول ليلي (تضخم البروستات) / LUTS & nocturia (BPH)',
      'بول دموي (بيلة دموية) / Gross or microscopic hematuria',
      'ألم أو انتفاخ الصفن / Scrotal pain or swelling (Varicocele / Epididymitis)',
    ],
    hpiTemplates: [
      'ألم خاصرة أيمن حاد متقطع ينتشر للمغبن مع غثيان وحرقة بالبول منذ 12 ساعة دون حرارة.',
      'صعوبة في بدء التبول وضعف تيار البول مع الاستيقاظ 3 مرات ليلاً منذ أكثر من سنة.',
    ],
    examinationTemplates: [
      'Abdomen soft, right costovertebral angle (CVA) tenderness positive, no suprapubic fullness or bladder distension.',
      'External genitalia normal; no hydrocele or acute testicular torsion signs; DRE shows smooth enlarged prostate (if indicated).',
    ],
    diagnosesTemplates: [
      'Ureteric / Renal Calculus (N20.1)',
      'Benign Prostatic Hyperplasia / BPH (N40.0)',
      'Acute Uncomplicated Cystitis / UTI (N30.0)',
      'Acute Pyelonephritis (N10)',
      'Varicocele (I86.1)',
      'Chronic Prostatitis / CPPS (N41.1)',
    ],
    adviceTemplates: [
      'شرب 2.5 إلى 3 لتر ماء يومياً وتقليل الملح والبروتين الحيواني والأوكسالات للوقاية من الحصوات.',
      'مراجعة الطوارئ فوراً عند ارتفاع الحرارة مع مغص كلوي أو احتباس بولي تام.',
    ],
    specialProcedures: [
      { id: 'uro-us', name: 'سونار الكلى والمثانة والبروستات + حساب المتبقي البولي (PVR)', nameEn: 'KUB & Post-Void Residual Ultrasound', category: 'general_procedure', deviceOrMaterial: 'Ultrasound Probe', targetArea: 'Kidneys & Bladder', defaultFee: 30000 },
      { id: 'uro-flow', name: 'تخطيط تدفق البول (Uroflowmetry)', nameEn: 'Uroflowmetry Study', category: 'general_procedure', deviceOrMaterial: 'Uroflowmeter', targetArea: 'Lower Urinary Tract', defaultFee: 25000 },
      { id: 'uro-cath', name: 'تركيب أو تبديل قسطرة بولية (Foley Catheterization)', nameEn: 'Aseptic Foley Catheter Insertion', category: 'general_procedure', deviceOrMaterial: 'Silicone Foley Catheter', targetArea: 'Urinary Bladder', defaultFee: 25000 },
      { id: 'uro-cysto', name: 'تنظير المثانة المرن (Flexible Cystoscopy)', nameEn: 'Diagnostic Flexible Cystoscopy', category: 'general_procedure', deviceOrMaterial: 'Flexible Cystoscope', targetArea: 'Urethra & Bladder', defaultFee: 120000 },
    ],
    commonMedications: [
      { drugName: 'Tamsulosin 0.4 mg MR Cap', genericName: 'Tamsulosin', dosage: '0.4 mg', frequency: 'OD after dinner', duration: '30 days', instructions: 'لتوسيع عنق المثانة وتسهيل مرور الحصاة أو تحسين البول', route: 'oral' },
      { drugName: 'Nitrofurantoin 100 mg MR Cap', genericName: 'Nitrofurantoin', dosage: '100 mg', frequency: 'BID with food', duration: '5 days', instructions: 'مع الطعام لالتهاب المثانة البسيط', route: 'oral' },
      { drugName: 'Potassium Citrate (Uralyt-U) Granules', genericName: 'Potassium Citrate', dosage: '1 scoop in water', frequency: 'BID-TID', duration: '30 days', instructions: 'لقلونة البول ومنع تكون حصوات الحامض البولي والأوكسالات', route: 'oral' },
      { drugName: 'Rowatinex Cap', genericName: 'Terpene Complex', dosage: '1-2 caps', frequency: 'TID before meals', duration: '14 days', instructions: 'قبل الطعام مع الإكثار من الماء', route: 'oral' },
    ],
    commonDiagnostics: [
      { type: 'lab', name: 'General Urine Examination (GUE) & Urine Culture', urgency: 'urgent' },
      { type: 'lab', name: 'Renal Function Test (Urea, Creatinine, eGFR, Uric Acid)', urgency: 'routine' },
      { type: 'lab', name: 'Total & Free PSA (Men > 50 or LUTS)', urgency: 'routine' },
      { type: 'radiology', name: 'Non-Contrast CT KUB (Gold Standard for Stones)', urgency: 'urgent' },
      { type: 'radiology', name: 'Scrotal Color Doppler Ultrasound', urgency: 'urgent' },
    ],
    redFlags: [
      { keywords: ['torsion', 'التواء خصية', 'obstructed pyelonephritis', 'حرارة مع مغص كلوي', 'anuria'], alertAr: 'طوارئ بولية: اشتباه التواء خصية أو حصاة سادة مصحوبة بإنتان', alertEn: 'Urologic Emergency: Testicular Torsion / Obstructed Infected Stone', actionAr: 'دوبلر فوري أو تداخل جراحي عاجل لتفريغ الكلية خلال ساعات.', actionEn: 'Immediate Doppler/urologic decompression or scrotal exploration.' },
    ],
  },

  // 14. Gastroenterology (أمراض الجهاز الهضمي والكبد)
  {
    id: 'gastroenterology',
    category: 'internal_medical',
    nameAr: 'الجهاز الهضمي والكبد',
    nameEn: 'Gastroenterology & Hepatology',
    iconName: 'Activity',
    accentColor: '#047857',
    anatomyModel: 'surgical_visceral',
    anatomyAvailableViews: ['surgical_visceral'],
    supportsProcedures: true,
    supportsBeforeAfter: false,
    supportsSessionTracker: false,
    chiefComplaintTemplates: [
      'حرقة معدة وارتجاع مريئي / Heartburn & acid regurgitation',
      'ألم شرسوفي وانتفاخ (جرثومة المعدة) / Epigastric pain & bloating (H. pylori)',
      'تقلبات قولون عصبي وإمساك أو إسهال / Alternating bowel habits & IBS',
      'ارتفاع إنزيمات الكبد والكبد الدهني / Elevated LFTs & fatty liver (MASLD)',
      'يرقان واصفرار العينين / Jaundice & dark urine',
    ],
    hpiTemplates: [
      'حرقة خلف القص تزداد بعد الطعام والاستلقاء مع تجشؤ حامض دون عسر بلع أو نقص وزن.',
      'آلام بطنية مغصية متكررة تخف بالتغوط مصحوبة بغازات وانتفاخ منذ أشهر.',
    ],
    examinationTemplates: [
      'Abdomen: soft, non-distended, mild epigastric tenderness, no hepatosplenomegaly, no shifting dullness, normal bowel sounds. No scleral icterus or palmar erythema.',
    ],
    diagnosesTemplates: [
      'Gastroesophageal Reflux Disease / GERD (K21.9)',
      'H. pylori-Associated Chronic Gastritis (K29.5)',
      'Peptic Ulcer Disease (K27.9)',
      'Irritable Bowel Syndrome / IBS (K58.9)',
      'Metabolic Dysfunction-Associated Steatotic Liver Disease (K76.0)',
      'Celiac Disease (K90.0)',
    ],
    adviceTemplates: [
      'تقسيم الوجبات، تجنب المقليات والمشروبات الغازية والنعناع قبل النوم، والالتزام بكورس جرثومة المعدة 14 يوماً كاملاً.',
      'تخفيف الوزن بنسبة 7-10% والرياضة المنتظمة هما العلاج الأساسي للكبد الدهني.',
    ],
    specialProcedures: [
      { id: 'gi-ogd', name: 'تنظير المعدة والمريء التشخيصي (Upper GI Endoscopy / OGD)', nameEn: 'Esophagogastroduodenoscopy (OGD)', category: 'general_procedure', deviceOrMaterial: 'Video Gastroscope', targetArea: 'Esophagus, Stomach, Duodenum', defaultFee: 150000 },
      { id: 'gi-colon', name: 'تنظير القولون الكامل (Colonoscopy)', nameEn: 'Diagnostic Colonoscopy', category: 'general_procedure', deviceOrMaterial: 'Video Colonoscope', targetArea: 'Colon & Terminal Ileum', defaultFee: 200000 },
      { id: 'gi-fibro', name: 'فحص تليف ودهون الكبد (FibroScan)', nameEn: 'Transient Elastography (FibroScan)', category: 'general_procedure', deviceOrMaterial: 'FibroScan Probe', targetArea: 'Liver Parenchyma', defaultFee: 70000 },
    ],
    commonMedications: [
      { drugName: 'Esomeprazole 40 mg Cap', genericName: 'Esomeprazole', dosage: '40 mg', frequency: 'OD-BID 30m before meal', duration: '28 days', instructions: 'قبل الطعام بنصف ساعة', route: 'oral' },
      { drugName: 'Mebeverine 200 mg SR Cap', genericName: 'Mebeverine', dosage: '200 mg', frequency: 'BID 20m before meals', duration: '30 days', instructions: 'مضاد تشنج للقولون العصبي', route: 'oral' },
      { drugName: 'Gaviscon Advance Suspension', genericName: 'Sodium Alginate', dosage: '10 ml', frequency: 'After meals & bedtime', duration: '14 days', instructions: 'بعد الأكل وقبل النوم لتشكيل حاجز ضد الحموضة', route: 'oral' },
      { drugName: 'Ursodeoxycholic Acid 250 mg Cap', genericName: 'UDCA', dosage: '250 mg', frequency: 'BID with meals', duration: '30 days', instructions: 'مع الوجبات', route: 'oral' },
    ],
    commonDiagnostics: [
      { type: 'lab', name: 'H. pylori Stool Antigen / Urea Breath Test', urgency: 'routine' },
      { type: 'lab', name: 'Liver Function Panel, GGT, Albumin & INR', urgency: 'routine' },
      { type: 'lab', name: 'Viral Hepatitis Screen (HBsAg, Anti-HCV)', urgency: 'routine' },
      { type: 'lab', name: 'Stool Fecal Calprotectin & Occult Blood (FIT)', urgency: 'routine' },
      { type: 'radiology', name: 'Abdominal Ultrasound (Hepatobiliary)', urgency: 'routine' },
    ],
    redFlags: [
      { keywords: ['dysphagia', 'عسر بلع', 'weight loss', 'نقص وزن', 'hematemesis', 'melena'], alertAr: 'علامات إنذار هضمية تستدعي التنظير العاجل', alertEn: 'GI Alarm Features — Urgent Endoscopy Indicated', actionAr: 'جدولة منظار علوي/سفلي عاجل وفحص CBC ومخزون الحديد.', actionEn: 'Schedule urgent endoscopy + CBC/Iron studies.' },
    ],
  },

  // 15. Pulmonology (الأمراض الصدرية والتنفسية)
  {
    id: 'pulmonology',
    category: 'internal_medical',
    nameAr: 'الأمراض الصدرية والتنفسية',
    nameEn: 'Pulmonology & Respiratory',
    iconName: 'Wind',
    accentColor: '#0F766E',
    anatomyModel: 'ent_airway',
    anatomyAvailableViews: ['ent_airway', 'cardiac_heart', 'surgical_visceral'],
    supportsProcedures: true,
    supportsBeforeAfter: false,
    supportsSessionTracker: false,
    chiefComplaintTemplates: [
      'سعال مزمن وضيق نفس وصفير / Chronic cough, dyspnea & wheezing',
      'نوبة ربو قصبي / Acute asthma exacerbation',
      'متابعة داء الانسداد الرئوي المزمن (COPD) / COPD follow-up',
      'التهاب قصبات حاد وبلغم / Acute bronchitis & productive cough',
      'شخير وتوقف تنفس أثناء النوم / Snoring & suspected OSA',
    ],
    hpiTemplates: [
      'سعال ليلي وصفير صدري يزداد مع الغبار والبرد والجهد، يستجيب جزئياً لبخاخ السالبوتامول.',
      'مدخن طويل الأمد يعاني من ضيق نفس جهدي متزايد وسعال صباحي مصحوب ببلغم.',
    ],
    examinationTemplates: [
      'Chest: bilateral polyphonic expiratory wheezes, prolonged expiratory phase, no focal consolidation, SpO2 96% RA.',
      'Chest: barrel-shaped chest, diffusely diminished breath sounds bilaterally, mild pursed-lip breathing.',
    ],
    diagnosesTemplates: [
      'Bronchial Asthma (J45.9)',
      'Chronic Obstructive Pulmonary Disease / COPD (J44.9)',
      'Community-Acquired Pneumonia (J18.9)',
      'Acute Bronchitis (J20.9)',
      'Obstructive Sleep Apnea / OSA (G47.33)',
    ],
    adviceTemplates: [
      'المضمضة بالماء جيداً بعد كل استخدام لبخاخ الكورتيزون لتجنب فطريات الفم، والإقلاع التام عن التدخين.',
      'أخذ لقاح الإنفلونزا السنوي والالتزام بخطة الربو المكتوبة.',
    ],
    specialProcedures: [
      { id: 'pulm-spiro', name: 'تخطيط وظائف الرئة قبل وبعد الموسّع (Spirometry)', nameEn: 'Pre/Post-Bronchodilator Spirometry', category: 'general_procedure', deviceOrMaterial: 'Digital Spirometer', targetArea: 'Lungs', defaultFee: 30000 },
      { id: 'pulm-neb', name: 'جلسة تبخيرة رئوية مركبة', nameEn: 'Combined Salbutamol/Ipratropium Nebulizer', category: 'general_procedure', deviceOrMaterial: 'Nebulizer', targetArea: 'Bronchi', defaultFee: 10000 },
      { id: 'pulm-inhaler', name: 'تدريب عملي على استخدام البخاخات (Inhaler Technique)', nameEn: 'Inhaler & Spacer Technique Coaching', category: 'general_procedure', deviceOrMaterial: 'AeroChamber Spacer', targetArea: 'Airways', defaultFee: 5000 },
    ],
    commonMedications: [
      { drugName: 'Budesonide / Formoterol 160/4.5 mcg (Symbicort)', genericName: 'ICS + LABA', dosage: '1-2 puffs', frequency: 'BID + MART PRN', duration: '30 days', instructions: 'المضمضة بعد الاستخدام؛ بخاخ وقائي وإسعافي', route: 'inhalation' },
      { drugName: 'Salbutamol 100 mcg MDI Inhaler', genericName: 'Albuterol', dosage: '2 puffs', frequency: 'PRN wheezing/SOB', duration: 'PRN', instructions: 'عند ضيق النفس أو الصفير فقط', route: 'inhalation' },
      { drugName: 'Montelukast 10 mg Tab', genericName: 'Montelukast', dosage: '10 mg', frequency: 'OD at bedtime', duration: '30 days', instructions: 'مساءً لمرضى الربو التحسسي', route: 'oral' },
      { drugName: 'N-Acetylcysteine 600 mg Effervescent Tab', genericName: 'Acetylcysteine', dosage: '600 mg', frequency: 'OD dissolved in water', duration: '10 days', instructions: 'مذيب للبلغم صباحاً مع الإكثار من الماء', route: 'oral' },
    ],
    commonDiagnostics: [
      { type: 'radiology', name: 'Chest X-Ray (PA & Lateral)', urgency: 'routine' },
      { type: 'radiology', name: 'High-Resolution Chest CT (HRCT)', urgency: 'routine' },
      { type: 'lab', name: 'CBC (Eosinophils), Total IgE, CRP & Sputum Culture', urgency: 'routine' },
    ],
    redFlags: [
      { keywords: ['hemoptysis', 'نفث دم', 'silent chest', 'cyanosis', 'ازرقاق', 'spo2 < 90'], alertAr: 'طوارئ تنفسية حادة (فشل تنفسي / صمة رئوية / نفث دموي)', alertEn: 'Respiratory Emergency (Silent Chest / Massive Hemoptysis)', actionAr: 'أكسجين فوري، تقييم غازات الدم ABG، وتحويل عاجل للطوارئ.', actionEn: 'Immediate O2 therapy, ABG, urgent ED escalation.' },
    ],
  },

  // 16. Endocrinology (الغدد الصم والسكري)
  {
    id: 'endocrinology',
    category: 'internal_medical',
    nameAr: 'الغدد الصم والسكري',
    nameEn: 'Endocrinology & Diabetes',
    iconName: 'Flame',
    accentColor: '#B45309',
    anatomyModel: 'surgical_visceral',
    anatomyAvailableViews: ['surgical_visceral', 'ent_airway', 'cardiac_heart'],
    supportsProcedures: true,
    supportsBeforeAfter: false,
    supportsSessionTracker: true,
    chiefComplaintTemplates: [
      'متابعة السكري وضبط الجرعات / Diabetes glycemic control follow-up',
      'خمول وتعب وزيادة وزن (قصور درق) / Fatigue & weight gain (Hypothyroidism)',
      'خفقان ونقص وزن وتعرق (فرط درق) / Palpitations & weight loss (Hyperthyroidism)',
      'عقيدة أو تضخم بالغدة الدرقية / Thyroid nodule / Goiter',
      'السمنة ومقاومة الإنسولين / Obesity & metabolic syndrome',
      'هشاشة العظام ونقص فيتامين د / Osteoporosis & Vitamin D deficiency',
    ],
    hpiTemplates: [
      'مريض سكري نمط ثاني يراجع بنتائج التراكمي وفحص السكر المنزلي، دون نوبات هبوط سكر متكررة.',
      'تعب مزمن، جفاف جلد، إمساك، وتحمل ضعيف للبرد منذ عدة أشهر.',
    ],
    examinationTemplates: [
      'Neck: thyroid gland non-enlarged, smooth, non-tender, moves with swallowing, no palpable cervical lymph nodes. No exophthalmos or fine hand tremor. Diabetic foot exam: intact pulses and monofilament sensation.',
    ],
    diagnosesTemplates: [
      'Type 2 Diabetes Mellitus (E11.9)',
      'Type 1 Diabetes Mellitus (E10.9)',
      'Primary Hypothyroidism (E03.9)',
      'Graves\' Disease / Hyperthyroidism (E05.0)',
      'Benign Thyroid Nodule / Multinodular Goiter (E04.9)',
      'Vitamin D Deficiency (E55.9)',
    ],
    adviceTemplates: [
      'تناول دواء الغدة الدرقية (Levothyroxine) على معدة فارغة قبل الفطور بـ 30-60 دقيقة وبعيداً عن الكالسيوم والحديد بـ 4 ساعات.',
      'فحص القدمين يومياً لمريض السكري، وحمل مصدر سكر سريع الامتصاص تحسباً للهبوط.',
    ],
    specialProcedures: [
      { id: 'endo-foot', name: 'فحص القدم السكرية (Monofilament & Doppler)', nameEn: 'Comprehensive Diabetic Foot Screening', category: 'general_procedure', deviceOrMaterial: '10g Monofilament + Doppler', targetArea: 'Both Feet', defaultFee: 15000 },
      { id: 'endo-cgm', name: 'تركيب وقراءة حساس السكر المستمر (CGM)', nameEn: 'CGM Sensor Application & AGP Review', category: 'general_procedure', deviceOrMaterial: 'FreeStyle Libre / Dexcom', targetArea: 'Posterior Upper Arm', defaultFee: 25000 },
      { id: 'endo-thyroid-us', name: 'سونار الغدة الدرقية (TI-RADS Evaluation)', nameEn: 'Thyroid Ultrasound & TI-RADS Scoring', category: 'general_procedure', deviceOrMaterial: 'Linear High-Freq Probe', targetArea: 'Thyroid Gland', defaultFee: 30000 },
    ],
    commonMedications: [
      { drugName: 'Levothyroxine 50 mcg Tab', genericName: 'Levothyroxine', dosage: '50 mcg', frequency: 'OD 30-60m before breakfast', duration: '60 days', instructions: 'على معدة فارغة تماماً مع الماء فقط', route: 'oral' },
      { drugName: 'Metformin 1000 mg XR Tab', genericName: 'Metformin', dosage: '1000 mg', frequency: 'OD-BID with dinner', duration: '30 days', instructions: 'مع الطعام لتقليل أعراض المعدة', route: 'oral' },
      { drugName: 'Sitagliptin / Metformin 50/1000 mg Tab', genericName: 'Janumet', dosage: '50/1000 mg', frequency: 'BID with meals', duration: '30 days', instructions: 'مع وجبتي الفطور والعشاء', route: 'oral' },
      { drugName: 'Insulin Glargine (Lantus) 100 U/ml Pen', genericName: 'Basal Insulin', dosage: '10-20 Units', frequency: 'OD at bedtime', duration: '30 days', instructions: 'حقن تحت الجلد مع تدوير مواضع الحقن', route: 'sc' },
      { drugName: 'Carbimazole 5 mg Tab', genericName: 'Carbimazole', dosage: '5-10 mg', frequency: 'BID-TID', duration: '30 days', instructions: 'مراجعة الطبيب فوراً عند التهاب حلق أو حرارة مفاجئة', route: 'oral' },
    ],
    commonDiagnostics: [
      { type: 'lab', name: 'HbA1c, FBS & Lipid Profile', urgency: 'routine' },
      { type: 'lab', name: 'TSH, Free T4, Free T3 & Anti-TPO Antibodies', urgency: 'routine' },
      { type: 'lab', name: 'Urine Albumin-to-Creatinine Ratio (ACR) & eGFR', urgency: 'routine' },
      { type: 'lab', name: 'Serum Calcium, PTH, Vitamin D3 & Morning Cortisol', urgency: 'routine' },
      { type: 'radiology', name: 'Thyroid & Neck Ultrasound', urgency: 'routine' },
    ],
    redFlags: [
      { keywords: ['dka', 'حماض كيتوني', 'kussmaul', 'acetone', 'thyroid storm'], alertAr: 'طوارئ غدية: اشتباه حماض كيتوني سكري (DKA) أو عاصفة درقية', alertEn: 'Endocrine Emergency: Suspected DKA / Thyroid Storm', actionAr: 'فحص سكر وكيتونات وغازات دم فورية وتحويل عاجل للطوارئ.', actionEn: 'Immediate glucose/ketones/VBG & emergency hospital transfer.' },
    ],
  },

  // 17. Nephrology & Rheumatology (أمراض الكلى والمفاصل — نضيفهما مستقلين ليكمل الـ 18 اختصاصاً)
  {
    id: 'nephrology',
    category: 'internal_medical',
    nameAr: 'أمراض الكلى وضغط الدم',
    nameEn: 'Nephrology & Hypertension',
    iconName: 'ShieldAlert',
    accentColor: '#0369A1',
    anatomyModel: 'urology_renal',
    anatomyAvailableViews: ['urology_renal', 'cardiac_heart'],
    supportsProcedures: true,
    supportsBeforeAfter: false,
    supportsSessionTracker: true,
    chiefComplaintTemplates: [
      'متابعة القصور الكلوي المزمن (CKD) / Chronic Kidney Disease follow-up',
      'زلال في البول وتورم الوجه والأرجل / Proteinuria & nephrotic edema',
      'ارتفاع ضغط دم مقاوم / Resistant / secondary hypertension',
      'اضطراب الشوارد (بوتاسيوم / صوديوم) / Electrolyte imbalance follow-up',
    ],
    hpiTemplates: [
      'مريض CKD المرحلة الثالثة يراجع بنتائج الكرياتينين والبوتاسيوم وزلال البول لتعديل جرعات الأدوية وضبط الضغط.',
    ],
    examinationTemplates: [
      'BP recorded; mild bilateral pitting pedal edema; chest clear; no asterixis or uremic frost; AV fistula thrill intact (if dialysis patient).',
    ],
    diagnosesTemplates: [
      'Chronic Kidney Disease Stage 3 (N18.3)',
      'Diabetic Nephropathy with Albuminuria (E11.21)',
      'Nephrotic Syndrome (N04.9)',
      'Acute Kidney Injury / AKI (N17.9)',
      'Hypertensive Nephrosclerosis (I12.9)',
    ],
    adviceTemplates: [
      'تجنب مضادات الالتهاب المسكنة (NSAIDs: بروفين، فولتارين، كتافلام) والأعشاب غير المعروفة تماماً لحماية الكليتين.',
      'حمية قليلة الملح ومراقبة البوتاسيوم حسب مرحلة الكلى.',
    ],
    specialProcedures: [
      { id: 'neph-egfr', name: 'تقييم مرحلة الكلى وحساب eGFR وتعديل الجرعات', nameEn: 'CKD Staging & Renal Dose Audit', category: 'general_procedure', deviceOrMaterial: 'CKD-EPI 2021', targetArea: 'Kidneys', defaultFee: 15000 },
    ],
    commonMedications: [
      { drugName: 'Losartan 50 mg Tab', genericName: 'Losartan', dosage: '50 mg', frequency: 'OD', duration: '30 days', instructions: 'لحماية الكلى وتقليل الزلال مع فحص البوتاسيوم بعد أسبوعين', route: 'oral' },
      { drugName: 'Dapagliflozin 10 mg Tab', genericName: 'Dapagliflozin', dosage: '10 mg', frequency: 'OD morning', duration: '30 days', instructions: 'لحماية الكلى والقلب', route: 'oral' },
      { drugName: 'Sodium Bicarbonate 500 mg Tab', genericName: 'Sodium Bicarbonate', dosage: '500 mg', frequency: 'TID', duration: '30 days', instructions: 'لتصحيح الحماض الاستقلابي في القصور الكلوي', route: 'oral' },
    ],
    commonDiagnostics: [
      { type: 'lab', name: 'Serum Creatinine, Urea, eGFR, Na+, K+, HCO3-', urgency: 'urgent' },
      { type: 'lab', name: 'Urine ACR & 24-Hour Urine Protein', urgency: 'routine' },
      { type: 'lab', name: 'Calcium, Phosphorus, PTH, CBC & Iron Studies', urgency: 'routine' },
      { type: 'radiology', name: 'Renal & Renal Artery Doppler Ultrasound', urgency: 'routine' },
    ],
    redFlags: [
      { keywords: ['hyperkalemia', 'بوتاسيوم > 6', 'anuria', 'انقطاع بول', 'pulmonary edema'], alertAr: 'طوارئ كلوية (فرط بوتاسيوم / وذمة رئوية / انقطاع بول)', alertEn: 'Renal Emergency (Hyperkalemia / Fluid Overload)', actionAr: 'إجراء ECG فوري، فحص البوتاسيوم، وتقييم الغسيل الكلوي الطارئ.', actionEn: 'Immediate ECG, stat potassium, urgent nephrology admission.' },
    ],
  },

  // 18. Rheumatology / Psychiatry / Family Medicine (نضع الطب الأسري والنفسي والمفاصل بحيث يغطي كل الـ SpecialtyId)
  {
    id: 'rheumatology',
    category: 'internal_medical',
    nameAr: 'أمراض المفاصل والروماتيزم',
    nameEn: 'Rheumatology',
    iconName: 'Hand',
    accentColor: '#7C3AED',
    anatomyModel: 'orthopedic_msk',
    anatomyAvailableViews: ['orthopedic_msk', 'surgical_visceral'],
    supportsProcedures: true,
    supportsBeforeAfter: false,
    supportsSessionTracker: true,
    chiefComplaintTemplates: [
      'تورم وتيبس صباحي بمفاصل اليدين / Morning stiffness & symmetric polyarthralgia',
      'ألم نقرس حاد بإصبع القدم الكبير / Acute gouty podagra',
      'ألم ظهر التهابي شبابي / Inflammatory back pain',
      'ألم عضلي ليفي وإرهاق (Fibromyalgia) / Widespread musculoskeletal pain',
    ],
    hpiTemplates: [
      'آلام متناظرة بمفاصل اليدين والرسغين مع تيبس صباحي يستمر أكثر من ساعة يتحسن مع الحركة.',
    ],
    examinationTemplates: [
      'Hands: mild synovitis and tenderness over bilateral MCPs and PIPs (2nd-3rd), preserved grip strength, no swan-neck deformity.',
    ],
    diagnosesTemplates: [
      'Rheumatoid Arthritis (M06.9)',
      'Acute Gouty Arthritis (M10.9)',
      'Systemic Lupus Erythematosus / SLE (M32.9)',
      'Ankylosing Spondylitis (M45.9)',
      'Fibromyalgia Syndrome (M79.7)',
    ],
    adviceTemplates: [
      'عدم إيقاف الأدوية المعدّلة للمرض (DMARDs) فجأة، والالتزام بفحوصات الدم الدورية.',
      'عند استخدام الميثوتريكسات: يُؤخذ مرة واحدة فقط في الأسبوع مع حمض الفوليك في بقية الأيام.',
    ],
    specialProcedures: [
      { id: 'rheum-das', name: 'حساب نشاط الروماتويد (DAS28) وفحص السونار المفصلي', nameEn: 'DAS28 Joint Count & MSK Ultrasound', category: 'general_procedure', deviceOrMaterial: 'High-Freq Linear Probe', targetArea: 'Small Joints', defaultFee: 30000 },
    ],
    commonMedications: [
      { drugName: 'Colchicine 0.5 mg Tab', genericName: 'Colchicine', dosage: '0.5 mg', frequency: 'BID (acute gout)', duration: '5 days', instructions: 'للنوبة الحادة للنقرس', route: 'oral' },
      { drugName: 'Allopurinol 100 mg Tab', genericName: 'Allopurinol', dosage: '100 mg', frequency: 'OD after meal', duration: '30 days', instructions: 'لخفض حمض البول على المدى الطويل', route: 'oral' },
      { drugName: 'Hydroxychloroquine 200 mg Tab', genericName: 'Hydroxychloroquine', dosage: '200 mg', frequency: 'OD-BID with food', duration: '30 days', instructions: 'مع فحص سنوي للشبكية', route: 'oral' },
    ],
    commonDiagnostics: [
      { type: 'lab', name: 'ESR, CRP, Rheumatoid Factor (RF) & Anti-CCP', urgency: 'routine' },
      { type: 'lab', name: 'ANA Profile, Anti-dsDNA, C3 & C4', urgency: 'routine' },
      { type: 'lab', name: 'Serum Uric Acid, CBC, LFT & RFT', urgency: 'routine' },
      { type: 'radiology', name: 'Hands & Feet X-Ray / Sacroiliac MRI', urgency: 'routine' },
    ],
    redFlags: [
      { keywords: ['hot swollen single joint', 'مفصل واحد حار متورم', 'septic arthritis'], alertAr: 'اشتباه التهاب مفصل إنتاني (Septic Arthritis)', alertEn: 'Suspected Septic Arthritis', actionAr: 'بزل فوري للسائل المفصلي للزرع وتقييم الطوارئ.', actionEn: 'Urgent arthrocentesis for Gram stain/culture & IV antibiotics.' },
    ],
  },

  // 19. Psychiatry (الطب النفسي)
  {
    id: 'psychiatry',
    category: 'internal_medical',
    nameAr: 'الطب النفسي والعلاج السلوكي',
    nameEn: 'Psychiatry & Behavioral Health',
    iconName: 'BrainCircuit',
    accentColor: '#6366F1',
    anatomyModel: 'neuro_brain_spine',
    anatomyAvailableViews: ['neuro_brain_spine'],
    supportsProcedures: true,
    supportsBeforeAfter: false,
    supportsSessionTracker: true,
    chiefComplaintTemplates: [
      'قلق وتوتر ونوبات هلع / Generalized anxiety & panic attacks',
      'مزاج مكتئب وفقدان الشغف / Depressed mood & anhedonia',
      'أرق واضطراب النوم / Chronic insomnia & sleep disturbance',
      'وساوس قهرية وأفكار متكررة / Obsessive-compulsive symptoms',
    ],
    hpiTemplates: [
      'يعاني المريض منذ عدة أسابيع من قلق مستمر وتوتر داخلي واضطراب نوم مع صعوبة بالتركيز، دون أفكار إيذاء نفس.',
    ],
    examinationTemplates: [
      'MSE: Well-groomed, cooperative, good eye contact, normal speech rate/tone. Mood anxious, affect congruent. Thought process linear, no delusions or hallucinations. No suicidal/homicidal ideation. Insight & judgment intact.',
    ],
    diagnosesTemplates: [
      'Generalized Anxiety Disorder / GAD (F41.1)',
      'Major Depressive Disorder (F32.9)',
      'Panic Disorder (F41.0)',
      'Obsessive-Compulsive Disorder / OCD (F42.9)',
      'Primary Insomnia (G47.0)',
    ],
    adviceTemplates: [
      'مضادات الاكتئاب والقلق تحتاج 2-4 أسابيع لإظهار كامل مفعولها؛ لا تُوقف الدواء فجأة.',
      'الالتزام بعادات النوم الصحي وتمارين التنفس العميق وجلسات العلاج المعرفي السلوكي (CBT).',
    ],
    specialProcedures: [
      { id: 'psy-cbt', name: 'جلسة علاج معرفي سلوكي (CBT Session)', nameEn: 'Cognitive Behavioral Therapy (45 min)', category: 'general_procedure', deviceOrMaterial: 'Structured CBT', targetArea: 'Mental Health', defaultFee: 40000 },
      { id: 'psy-scales', name: 'تقييم مقاييس القلق والاكتئاب (PHQ-9 / GAD-7)', nameEn: 'Standardized PHQ-9 & GAD-7 Assessment', category: 'general_procedure', deviceOrMaterial: 'Psychometric Scale', targetArea: 'Clinical Screening', defaultFee: 10000 },
    ],
    commonMedications: [
      { drugName: 'Escitalopram 10 mg Tab', genericName: 'Escitalopram', dosage: '10 mg (start 5mg x7d)', frequency: 'OD morning', duration: '30 days', instructions: 'نصف قرص أول أسبوع ثم قرص كامل صباحاً', route: 'oral' },
      { drugName: 'Sertraline 50 mg Tab', genericName: 'Sertraline', dosage: '50 mg (start 25mg x7d)', frequency: 'OD morning with food', duration: '30 days', instructions: 'صباحاً بعد الطعام', route: 'oral' },
      { drugName: 'Melatonin 3 mg Tab', genericName: 'Melatonin', dosage: '3 mg', frequency: 'OD 30m before sleep', duration: '14 days', instructions: 'لتنظيم ساعة النوم', route: 'oral' },
    ],
    commonDiagnostics: [
      { type: 'lab', name: 'TSH, CBC, Vitamin B12 & Vitamin D3 (Rule out organic causes)', urgency: 'routine' },
    ],
    redFlags: [
      { keywords: ['suicid', 'انتحار', 'إيذاء نفس', 'self-harm'], alertAr: 'خطر إيذاء النفس / أفكار انتحارية نشطة', alertEn: 'CRITICAL: Active Suicidal Ideation / Self-Harm Risk', actionAr: 'تقييم فوري للسلامة، إشراك العائلة، وعدم ترك المريض وحيداً مع التقييم للقبول الطارئ.', actionEn: 'Immediate suicide risk safety plan, family involvement, urgent psychiatric admission.' },
    ],
  },

  // 20. Family Medicine (طب الأسرة)
  {
    id: 'family_medicine',
    category: 'internal_medical',
    nameAr: 'طب الأسرة والرعاية الأولية',
    nameEn: 'Family Medicine',
    iconName: 'Users',
    accentColor: '#0D9488',
    anatomyModel: 'surgical_visceral',
    anatomyAvailableViews: ['surgical_visceral', 'cardiac_heart', 'ent_airway', 'orthopedic_msk'],
    supportsProcedures: true,
    supportsBeforeAfter: false,
    supportsSessionTracker: false,
    chiefComplaintTemplates: [
      'فحص دوري شامل وتحاليل وقائية / Annual preventive health checkup',
      'زكام والتهاب طرق تنفسية عليا / Acute viral URTI',
      'متابعة أمراض مزمنة (ضغط / سكري / دهون) / Chronic disease refill & review',
      'ألم عضلي ومفصلي / Musculoskeletal strain',
      'اضطرابات هضمية وحموضة / Dyspepsia & GERD',
    ],
    hpiTemplates: [
      'مراجعة أولية شاملة لتقييم الحالة الصحية العامة وضبط عوامل الخطورة القلبية والوقائية.',
    ],
    examinationTemplates: [
      'General: comfortable, afebrile, vital signs within normal limits. ENT, Chest, CVS, and Abdomen unremarkable.',
    ],
    diagnosesTemplates: [
      'General Preventive Health Examination (Z00.0)',
      'Acute Upper Respiratory Infection (J06.9)',
      'Essential Hypertension (I10)',
      'Type 2 Diabetes Mellitus (E11.9)',
      'Vitamin D Deficiency (E55.9)',
    ],
    adviceTemplates: [
      'الالتزام بنمط حياة صحي: 150 دقيقة نشاط بدني أسبوعياً، نوم كافٍ، وفحوصات دورية سنوية.',
    ],
    specialProcedures: [
      { id: 'fm-ecg', name: 'تخطيط قلب وقائي وفحص سكر وضغط', nameEn: 'Preventive ECG & Metabolic Screen', category: 'general_procedure', deviceOrMaterial: 'ECG + Glucometer', targetArea: 'Systemic', defaultFee: 15000 },
      { id: 'fm-im', name: 'إعطاء لقاح أو حقنة عضلية', nameEn: 'Vaccination / IM Injection', category: 'injection', deviceOrMaterial: 'Sterile Syringe', targetArea: 'Deltoid / Gluteal', defaultFee: 5000 },
    ],
    commonMedications: [
      { drugName: 'Paracetamol 500 mg Tab', genericName: 'Acetaminophen', dosage: '500-1000 mg', frequency: 'TID PRN', duration: '5 days', instructions: 'عند الحاجة للألم أو الحرارة', route: 'oral' },
      { drugName: 'Vitamin D3 50,000 IU Cap', genericName: 'Cholecalciferol', dosage: '50000 IU', frequency: 'Once weekly', duration: '8 weeks', instructions: 'بعد وجبة رئيسية', route: 'oral' },
    ],
    commonDiagnostics: [
      { type: 'lab', name: 'Comprehensive Metabolic Panel (CBC, FBS, HbA1c, Lipid, RFT, LFT, TSH)', urgency: 'routine' },
      { type: 'lab', name: 'Vitamin D3, Vitamin B12 & Ferritin', urgency: 'routine' },
    ],
    redFlags: [],
  },
];

// Normalize legacy specialty aliases cleanly
const SPECIALTY_ALIASES: Record<string, SpecialtyId> = {
  internal_general: 'internal_medicine',
  dental_general: 'dentistry',
  pediatrics_general: 'pediatrics',
  obgyn_general: 'obgyn',
  neurosurgery: 'neurology',
};

export const SPECIALTY_LIST = SPECIALTIES;

export const SPECIALTY_MAP: Record<string, RichSpecialtyConfig> = SPECIALTIES.reduce(
  (acc, item) => {
    acc[item.id] = item;
    return acc;
  },
  {} as Record<string, RichSpecialtyConfig>
);

export function normalizeSpecialtyId(id?: string): SpecialtyId {
  if (!id) return 'internal_medicine';
  return SPECIALTY_ALIASES[id] || (SPECIALTY_MAP[id] ? (id as SpecialtyId) : 'internal_medicine');
}

export function getSpecialtyConfig(id?: string): RichSpecialtyConfig {
  const normalized = normalizeSpecialtyId(id);
  return SPECIALTY_MAP[normalized] || SPECIALTIES[0];
}

// ============================================================================
// Smart Autocomplete & Cross-Specialty Dictionary Lookup
// ============================================================================
export function getSpecialtySuggestions(
  specialtyId: SpecialtyId,
  field: ClinicalFieldKey,
  query = ''
): AutocompleteItem[] {
  const primary = getSpecialtyConfig(specialtyId);
  const relatedIds = CROSS_SPECIALTY_GRAPH[primary.id] || [];
  const relatedConfigs = relatedIds.map((rid) => getSpecialtyConfig(rid));

  const results: AutocompleteItem[] = [];
  const seen = new Set<string>();

  const pushUnique = (item: AutocompleteItem) => {
    const key = item.value.trim().toLowerCase();
    if (!key || seen.has(key)) return;
    seen.add(key);
    results.push(item);
  };

  const collectFromConfig = (cfg: RichSpecialtyConfig, priority: number, tag: string) => {
    switch (field) {
      case 'chiefComplaint':
        cfg.chiefComplaintTemplates.forEach((txt, idx) =>
          pushUnique({
            id: `${cfg.id}-cc-${idx}`,
            value: txt,
            labelAr: txt,
            category: tag,
            fieldType: field,
            priority,
            specialtyIds: [cfg.id],
          })
        );
        break;

      case 'historyOfPresentIllness':
        cfg.hpiTemplates.forEach((txt, idx) =>
          pushUnique({
            id: `${cfg.id}-hpi-${idx}`,
            value: txt,
            labelAr: txt,
            category: tag,
            fieldType: field,
            priority,
            specialtyIds: [cfg.id],
          })
        );
        break;

      case 'examinationFindings':
        cfg.examinationTemplates.forEach((txt, idx) =>
          pushUnique({
            id: `${cfg.id}-ex-${idx}`,
            value: txt,
            labelEn: txt,
            category: tag,
            fieldType: field,
            priority,
            specialtyIds: [cfg.id],
          })
        );
        break;

      case 'diagnosis':
        cfg.diagnosesTemplates.forEach((txt, idx) => {
          const icdMatch = txt.match(/\(([A-Z]\d{2}(?:\.\d+)?)\)/);
          pushUnique({
            id: `${cfg.id}-dx-${idx}`,
            value: txt,
            labelEn: txt,
            icdCode: icdMatch?.[1],
            category: tag,
            fieldType: field,
            priority,
            specialtyIds: [cfg.id],
          });
        });
        break;

      case 'clinicalAdvice':
        cfg.adviceTemplates.forEach((txt, idx) =>
          pushUnique({
            id: `${cfg.id}-adv-${idx}`,
            value: txt,
            labelAr: txt,
            category: tag,
            fieldType: field,
            priority,
            specialtyIds: [cfg.id],
          })
        );
        break;

      case 'procedures':
        cfg.specialProcedures.forEach((proc) =>
          pushUnique({
            id: `${cfg.id}-proc-${proc.id}`,
            value: `${proc.name} — ${proc.nameEn}`,
            labelAr: proc.name,
            labelEn: proc.nameEn,
            defaultDoseOrDetail: proc.defaultFee ? `${proc.defaultFee.toLocaleString()} IQD` : proc.deviceOrMaterial,
            category: tag,
            fieldType: field,
            priority,
            specialtyIds: [cfg.id],
          })
        );
        break;

      case 'medications':
        cfg.commonMedications.forEach((med, idx) =>
          pushUnique({
            id: `${cfg.id}-med-${idx}`,
            value: med.drugName,
            labelEn: med.drugName,
            labelAr: med.instructions,
            defaultDoseOrDetail: `${med.dosage} • ${med.frequency} • ${med.duration}`,
            keywords: [med.genericName || '', med.dosage, med.frequency],
            category: tag,
            fieldType: field,
            priority,
            specialtyIds: [cfg.id],
          })
        );
        break;

      case 'labs':
      case 'radiology':
      case 'pathology': {
        const targetType = field === 'labs' ? 'lab' : field;
        cfg.commonDiagnostics
          .filter((d) => d.type === targetType)
          .forEach((d, idx) =>
            pushUnique({
              id: `${cfg.id}-diag-${targetType}-${idx}`,
              value: d.name,
              labelEn: d.name,
              defaultDoseOrDetail: d.urgency === 'urgent' ? 'URGENT' : 'Routine',
              category: tag,
              fieldType: field,
              priority,
              specialtyIds: [cfg.id],
            })
          );
        break;
      }
    }
  };

  // 1. Primary Specialty (Highest Priority)
  collectFromConfig(primary, 100, primary.nameAr);

  // 2. Related Cross-Specialties
  relatedConfigs.slice(0, 3).forEach((rcfg) => {
    collectFromConfig(rcfg, 60, rcfg.nameAr);
  });

  // 3. Global Medications Fallback
  if (field === 'medications') {
    GLOBAL_CLINICAL_MEDICATIONS.forEach((med, idx) =>
      pushUnique({
        id: `global-med-${idx}`,
        value: med.drugName,
        labelEn: med.drugName,
        labelAr: med.instructions,
        defaultDoseOrDetail: `${med.dosage} • ${med.frequency} • ${med.duration}`,
        keywords: [med.genericName || ''],
        category: 'أدوية شائعة / Common',
        fieldType: 'medications',
        priority: 30,
      })
    );
  }

  const normalizedQuery = query.trim().toLowerCase();
  if (!normalizedQuery) {
    return results.sort((a, b) => (b.priority || 0) - (a.priority || 0));
  }

  return results
    .filter((item) => {
      const hay = [
        item.value,
        item.labelAr || '',
        item.labelEn || '',
        item.defaultDoseOrDetail || '',
        item.icdCode || '',
        ...(item.keywords || []),
      ]
        .join(' ')
        .toLowerCase();
      return hay.includes(normalizedQuery);
    })
    .sort((a, b) => (b.priority || 0) - (a.priority || 0));
}
