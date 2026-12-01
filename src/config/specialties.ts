import { Anatomy3DModelType, StructuredExamRow } from '@/types/logos';

export type SpecialtyCategory =
  | 'internal'
  | 'surgery'
  | 'pediatrics'
  | 'obgyn'
  | 'minors'
  | 'dentistry';

export type CalculatorType =
  | 'egfr'
  | 'pregnancy'
  | 'pediatric_dose'
  | 'bmi'
  | 'ipss'
  | 'dental_anesthesia';

export type AnatomicalWatermarkType =
  | 'heart'
  | 'tooth'
  | 'surgery_anatomy'
  | 'lungs'
  | 'brain'
  | 'stomach'
  | 'bone'
  | 'pediatrics'
  | 'obgyn'
  | 'eye'
  | 'medical_grid';

export interface SlashTemplateItem {
  command: string;
  label: string;
  text: string;
}

export interface MedPresetItem {
  name: string;
  dosage: string;
  frequency: string;
  duration: string;
}

export interface ExamSchemaTemplate {
  id: string;
  parameter: string;
  options: string[];
}

export interface SpecialtyBlueprint {
  id: string;
  category: SpecialtyCategory;
  nameAr: string;
  accentHex: string;
  watermarkType?: AnatomicalWatermarkType;
  model3DType?: Anatomy3DModelType;
  available3DOrgans?: { id: Anatomy3DModelType; labelAr: string }[];
  hasBeforeAfterGallery?: boolean;
  hasSurgicalFields?: boolean;
  vitals: string[];
  quickLabs: string[];
  quickRadiology?: string[];
  quickHistopathology?: string[];
  quickProcedures?: string[];
  quickChips?: string[];
  examTableSchema?: ExamSchemaTemplate[];
  calculatorType: CalculatorType;
  defaultFollowUpDays: number;
}

export const SPECIALTY_CATEGORIES: Record<SpecialtyCategory, string> = {
  internal: '1. الطب الباطني وفروعه',
  surgery: '2. الجراحة العامة وفروعها',
  pediatrics: '3. طب الأطفال وفروعه',
  obgyn: '4. النسائية والتوليد وفروعها',
  minors: '5. الاختصاصات الصغرى والدقيقة (Minors)',
  dentistry: '6. طب الأسنان واختصاصاته',
};

export const GENERAL_LABS_TIER1: string[] = [
  'CBC',
  'FBS (سكر صائم)',
  'HbA1c',
  'Lipid Profile',
  'LFT (وظائف الكبد)',
  'RFT (Urea / Creatinine)',
  'Electrolytes (Na / K)',
  'CRP',
  'ESR',
  'GUE (فحص إدرار عام)',
];

export const SPECIALTIES_CONFIG: Record<string, SpecialtyBlueprint> = {
  // ==========================================
  // 1. الباطنية وفروعها (Internal Medicine)
  // ==========================================
  internal_general: {
    id: 'internal_general',
    category: 'internal',
    nameAr: 'الطب الباطني العام',
    accentHex: '#0F766E',
    watermarkType: 'medical_grid',
    model3DType: 'body_map',
    vitals: ['الضغط (BP)', 'النبض (HR)', 'الحرارة', 'الأكسجين (SpO2)', 'السكر العشوائي'],
    quickLabs: ['CBC', 'HbA1c', 'Lipid Profile', 'RFT (Urea/Creatinine)', 'LFT', 'TSH', 'Vitamin D3'],
    quickRadiology: ['Chest X-Ray', 'Abdominal Ultrasound', 'ECG (12-Lead)'],
    quickHistopathology: ['FNAC (Lymph Node / Mass)', 'Endoscopic Biopsy'],
    quickProcedures: ['قياس تخطيط القلب ECG', 'إعطاء محاليل وريدية IV Fluids', 'جلسة تبخير Nebulizer'],
    quickChips: ['إعياء عام ووهن', 'ارتفاع ضغط الدم', 'متابعة السكري', 'صداع ودوار', 'ألم شرسوفي'],
    examTableSchema: [
      { id: 'gen_app', parameter: 'المظهر العام والوعي (General Appearance)', options: ['واعٍ ومتجاوب ومستقر', 'شحوب (Pallor)', 'يرقان (Jaundice)', 'إعياء واضح'] },
      { id: 'cvs_sys', parameter: 'الجهاز القلبي الوعائي (CVS)', options: ['S1 + S2 منتظم بدون نفخات', 'تسرع نبض (Tachycardia)', 'نفخة انقباضية', 'وذمة طرفين سفليين'] },
      { id: 'resp_sys', parameter: 'الجهاز التنفسي (Chest)', options: ['دخول هواء متناظر وصافٍ', 'وزيز (Wheezes)', 'خراخر قاعدية (Crepitations)'] },
      { id: 'abd_sys', parameter: 'فحص البطن (Abdomen)', options: ['بطن لينة غير مؤلمة', 'إيلام شرسوفي (Epigastric Tenderness)', 'ضخامة كبد / طحال'] },
    ],
    calculatorType: 'egfr',
    defaultFollowUpDays: 7,
  },
  cardiology: {
    id: 'cardiology',
    category: 'internal',
    nameAr: 'أمراض القلب والشرايين',
    accentHex: '#1E40AF',
    watermarkType: 'heart',
    model3DType: 'heart',
    vitals: ['الضغط (الذراعين)', 'النبض وانتظامه', 'الأكسجين (SpO2)', 'الوزن (kg)'],
    quickLabs: ['Troponin I', 'BNP / NT-proBNP', 'Lipid Profile', 'D-Dimer', 'RFT & Electrolytes', 'HbA1c'],
    quickRadiology: ['ECG (12-Lead)', 'Echocardiography (TTE)', 'Holter Monitor (24h)', 'CT Coronary Angiography', 'Chest X-Ray'],
    quickProcedures: ['تخطيط قلب كهربائي ECG', 'إيكو القلب الملون Echo', 'فحص الجهد Treadmill Test'],
    quickChips: ['ألم صدري ضاغط', 'ضيق نفس جهدي (NYHA II)', 'خفقان متقطع', 'وذمة طرفين سفليين', 'تخطيط قلب طبيعي (NSR)'],
    examTableSchema: [
      { id: 'heart_sounds', parameter: 'أصوات القلب والنفخات (Auscultation)', options: ['S1+S2 منتظم، لا نفخات', 'نفخة انقباضية (Systolic Murmur)', 'صوت ثالث S3 Gallop', 'رجفان أذيني غير منتظم'] },
      { id: 'jvp_edema', parameter: 'الوريد الوداجي والوذمة (JVP & Edema)', options: ['JVP طبيعي، لا وذمة', 'احتقان JVP مرتفع', 'وذمة انطباعية (+1 / +2)', 'وذمة شديدة (+3)'] },
      { id: 'ecg_rhythm', parameter: 'قراءة تخطيط القلب (ECG Findings)', options: ['نظم جيبي طبيعي (NSR)', 'تبدلات ST-T إقفارية', 'تضخم بطين أيسر (LVH)', 'رجفان أذيني (AF)'] },
      { id: 'nyha_class', parameter: 'التصنيف الوظيفي (NYHA Class)', options: ['Class I (بدون أعراض)', 'Class II (أعراض مع الجهد المتوسط)', 'Class III (أعراض مع جهد بسيط)', 'Class IV (أعراض أثناء الراحة)'] },
    ],
    calculatorType: 'egfr',
    defaultFollowUpDays: 14,
  },
  gastroenterology: {
    id: 'gastroenterology',
    category: 'internal',
    nameAr: 'أمراض الجهاز الهضمي والكبد',
    accentHex: '#047857',
    watermarkType: 'stomach',
    model3DType: 'stomach',
    available3DOrgans: [
      { id: 'stomach', labelAr: 'المعدة والاثني عشر' },
      { id: 'liver', labelAr: 'الكبد' },
      { id: 'gallbladder', labelAr: 'المرارة والقنوات الصفراوية' },
      { id: 'intestines', labelAr: 'الأمعاء والقولون' },
    ],
    vitals: ['الضغط (BP)', 'الوزن (kg)', 'الحرارة', 'النبض (HR)'],
    quickLabs: ['LFT (ALT/AST/ALP/Bilirubin)', 'H. Pylori Stool Ag', 'Amylase & Lipase', 'Celiac Profile (tTG)', 'Viral Hepatitis (HBsAg/HCV)', 'Fecal Calprotectin'],
    quickRadiology: ['Abdominal Ultrasound', 'CT Abdomen with Contrast', 'MRCP', 'FibroScan'],
    quickHistopathology: ['Gastric Antral Biopsy (H. Pylori / Gastritis)', 'Colonic Mucosa Biopsy', 'Liver Biopsy'],
    quickProcedures: ['ناظور المعدة العلوي (OGD)', 'ناظور القولون (Colonoscopy)', 'بزل سائل الاستسقاء'],
    quickChips: ['حموضة وارتجاع مريئي', 'ألم شرسوفي', 'قولون عصبي وانتفاخ', 'فحص H. Pylori إيجابي'],
    examTableSchema: [
      { id: 'abd_palp', parameter: 'جسّ البطن (Abdominal Palpation)', options: ['بطن لينة، لا إيلام', 'إيلام شرسوفي (Epigastric)', 'إيلام الربع العلوي الأيمن (RUQ)', 'إيلام القولون الأيسر'] },
      { id: 'organomegaly', parameter: 'الكبد والطحال والاستسقاء', options: ['لا ضخامة حشوية', 'تضخم كبد (Hepatomegaly)', 'تضخم طحال (Splenomegaly)', 'استسقاء بطني (Ascites)'] },
      { id: 'bowel_habits', parameter: 'عادات الأمعاء (Bowel Habits)', options: ['طبيعية', 'إسهال مزمن / دموي', 'إمساك مزمن', 'تناوب إسهال وإمساك'] },
    ],
    calculatorType: 'bmi',
    defaultFollowUpDays: 10,
  },
  endocrinology: {
    id: 'endocrinology',
    category: 'internal',
    nameAr: 'الغدد الصماء والسكري',
    accentHex: '#1D4ED8',
    watermarkType: 'medical_grid',
    model3DType: 'thyroid',
    vitals: ['السكر الصائم/العشوائي', 'الوزن (kg)', 'الضغط (BP)', 'محيط الخصر'],
    quickLabs: ['HbA1c', 'FBS & 2h-PP', 'TSH / Free T3 / Free T4', 'Anti-TPO', 'Vitamin D3', 'Microalbuminuria', 'Cortisol / ACTH'],
    quickRadiology: ['Thyroid Ultrasound (TI-RADS)', 'DEXA Bone Density', 'Pituitary MRI'],
    quickHistopathology: ['Thyroid Nodule FNAC (Bethesda)'],
    quickProcedures: ['فحص القدم السكرية (Monofilament)', 'تعديل مضخة / جرعات الإنسولين'],
    quickChips: ['ضبط سكر تراكمي', 'خمول الغدة الدرقية', 'فرط نشاط الدرق', 'نقص فيتامين D3'],
    examTableSchema: [
      { id: 'thyroid_exam', parameter: 'فحص الغدة الدرقية (Thyroid Exam)', options: ['حجم طبيعي، لا عقد', 'تضخم منتشر (Diffuse Goiter)', 'عقدة مفردة متحركة مع البلع', 'تضخم متعدد العقد'] },
      { id: 'diabetic_foot', parameter: 'فحص القدم السكرية والأعصاب', options: ['تروية وإحساس سليم', 'نقص إحساس محيطي (Neuropathy)', 'جفاف وتشققات', 'قرحة قدم سكرية'] },
      { id: 'glycemic_ctrl', parameter: 'درجة ضبط السكر', options: ['مضبوط (HbA1c < 7%)', 'متوسط (7% - 8.5%)', 'غير مضبوط (> 8.5%)', 'نوبات هبوط متكررة'] },
    ],
    calculatorType: 'bmi',
    defaultFollowUpDays: 14,
  },
  nephrology: {
    id: 'nephrology',
    category: 'internal',
    nameAr: 'أمراض الكلى وارتفاع الضغط',
    accentHex: '#0E7490',
    watermarkType: 'medical_grid',
    model3DType: 'urinary_tract',
    vitals: ['الضغط (BP)', 'الوزن (kg)', 'كمية الإدرار', 'الأكسجين (SpO2)'],
    quickLabs: ['RFT (Urea / Creatinine)', 'Electrolytes (Na / K / HCO3)', 'GUE & Microscopy', '24h Urine Protein / ACR', 'PTH & Calcium / PO4'],
    quickRadiology: ['Renal & Bladder Ultrasound', 'Renal Artery Doppler', 'CT KUB'],
    quickHistopathology: ['Renal Core Biopsy'],
    quickProcedures: ['متابعة جلسات الديلزة', 'تقييم الوصلة الشريانية الوريدية AVF'],
    quickChips: ['قصور كلوي مزمن', 'ارتفاع ضغط معنّد', 'زلال في الإدرار'],
    examTableSchema: [
      { id: 'fluid_status', parameter: 'حالة السوائل والوذمة (Volume Status)', options: ['متوازن (Euvolemic)', 'وذمة محيطية (+1/+2)', 'احتقان رئوي وزيادة سوائل', 'جفاف (Volume Depleted)'] },
      { id: 'bp_control', parameter: 'استجابة ضغط الدم', options: ['ضمن الهدف (< 130/80)', 'ارتفاع متوسط', 'ارتفاع شديد معنّد'] },
    ],
    calculatorType: 'egfr',
    defaultFollowUpDays: 14,
  },
  pulmonology: {
    id: 'pulmonology',
    category: 'internal',
    nameAr: 'الأمراض الصدرية والتنفسية',
    accentHex: '#0F766E',
    watermarkType: 'lungs',
    model3DType: 'heart',
    vitals: ['الأكسجين (SpO2)', 'معدل التنفس (RR)', 'النبض (HR)', 'الحرارة'],
    quickLabs: ['CBC', 'CRP', 'Procalcitonin', 'ABG', 'Sputum Culture & AFB', 'Total IgE'],
    quickRadiology: ['Chest X-Ray (PA)', 'HRCT Chest', 'CT Pulmonary Angiogram'],
    quickHistopathology: ['Bronchoscopic Biopsy', 'Pleural Fluid Cytology'],
    quickProcedures: ['فحص وظائف الرئة Spirometry', 'جلسة استنشاق / تبخير', 'بزل الجنب Thoracentesis'],
    quickChips: ['سعال مزمن', 'وزيز وضيق نفس', 'نوبة ربو تحسسي', 'التهاب قصبات حاد'],
    examTableSchema: [
      { id: 'chest_ausc', parameter: 'إصغاء الصدر (Chest Auscultation)', options: ['دخول هواء طبيعي متناظر', 'وزيز زفيري منتشر (Wheezes)', 'خراخر قاعدية (Crackles)', 'خفوت أصوات التنفس في قاعدة'] },
      { id: 'resp_effort', parameter: 'الجهد التنفسي والأكسجة', options: ['تنفس مريح، SpO2 ≥ 95%', 'استخدام عضلات مساعدة', 'نقص أكسجة يتطلب O2'] },
    ],
    calculatorType: 'bmi',
    defaultFollowUpDays: 5,
  },
  neurology: {
    id: 'neurology',
    category: 'internal',
    nameAr: 'طب الأعصاب والدماغ',
    accentHex: '#3730A3',
    watermarkType: 'brain',
    model3DType: 'brain_spine',
    vitals: ['الضغط (BP)', 'مقياس الوعي (GCS)', 'فحص الحدقتين', 'النبض (HR)'],
    quickLabs: ['Vitamin B12', 'Folic Acid', 'TSH', 'HbA1c', 'CPK', 'Autoimmune Encephalitis Panel'],
    quickRadiology: ['Brain MRI with Contrast', 'Brain CT (Native)', 'Spine MRI', 'Carotid & Vertebral Doppler'],
    quickProcedures: ['تخطيط الدماغ الكهربائي (EEG)', 'تخطيط الأعصاب والعضلات (EMG / NCS)'],
    quickChips: ['صداع نصفي (شقيقة)', 'دوار دهليزي', 'اعتلال أعصاب محيطية', 'متابعة الصرع'],
    examTableSchema: [
      { id: 'cranial_nerves', parameter: 'الأعصاب القحفية (Cranial Nerves)', options: ['سليمة ومتناظرة (CN II-XII)', 'شلل عصب وجهي (Bell Palsy)', 'رأرأة (Nystagmus)', 'عدم تناظر الحدقتين'] },
      { id: 'motor_power', parameter: 'القوة العضلية والمنعكسات (Motor & Reflexes)', options: ['قوة كاملة 5/5 ومنعكسات طبيعية', 'ضعف نصفي (Hemiparesis)', 'ضعف طرفي مع نقص منعكسات', 'فرط منعكسات (Hyperreflexia)'] },
      { id: 'sensory_gait', parameter: 'الإحساس والتوازن والمشية', options: ['سليم ومتوازن (Romberg -)', 'نقص إحساس قفازي/جوربي', 'ترنح في المشية (Ataxia)'] },
    ],
    calculatorType: 'egfr',
    defaultFollowUpDays: 14,
  },
  rheumatology: {
    id: 'rheumatology',
    category: 'internal',
    nameAr: 'المفاصل والروماتيزم والمناعة',
    accentHex: '#0F766E',
    watermarkType: 'bone',
    model3DType: 'joint_spine',
    vitals: ['مؤشر نشاط المرض (DAS28)', 'مستوى الألم (1-10)', 'الضغط (BP)'],
    quickLabs: ['RF (Rheumatoid Factor)', 'Anti-CCP', 'ANA & Anti-dsDNA', 'ESR & CRP', 'Uric Acid', 'HLA-B27'],
    quickRadiology: ['Joint X-Ray (Hands / Knees)', 'Sacroiliac MRI', 'DEXA Bone Scan', 'Musculoskeletal Ultrasound'],
    quickProcedures: ['حقن مفصل موضعي (Intra-articular Injection)', 'سحب سائل المفصل'],
    quickChips: ['تيبّس صباحي بالمفاصل', 'التهاب مفاصل روماتويدي', 'نقرس حاد', 'هشاشة عظام'],
    examTableSchema: [
      { id: 'joint_swelling', parameter: 'تورم وإيلام المفاصل (Synovitis)', options: ['لا تورم نشط', 'تورم مفاصل اليدين MCP/PIP', 'تورم مفصل الركبة مع انصباب', 'التهاب مفصل إبهام القدم (نقرس)'] },
      { id: 'morning_stiff', parameter: 'مدة التيبس الصباحي', options: ['أقل من 15 دقيقة', '30 - 60 دقيقة', 'أكثر من ساعة (التهابي)'] },
    ],
    calculatorType: 'egfr',
    defaultFollowUpDays: 14,
  },
  hematology_oncology: {
    id: 'hematology_oncology',
    category: 'internal',
    nameAr: 'أمراض الدم والأورام',
    accentHex: '#6D28D9',
    watermarkType: 'medical_grid',
    model3DType: 'body_map',
    vitals: ['الحرارة', 'النبض (HR)', 'الضغط (BP)', 'الوزن (kg)'],
    quickLabs: ['CBC + Peripheral Blood Film', 'Ferritin / Iron / TIBC', 'Vitamin B12 & Folate', 'LDH & Reticulocytes', 'Coagulation Profile', 'Tumor Markers'],
    quickRadiology: ['CT Chest/Abdomen/Pelvis', 'PET-CT Scan', 'Neck & Axillary Ultrasound'],
    quickHistopathology: ['Bone Marrow Aspirate & Trephine Biopsy', 'Excisional Lymph Node Biopsy + IHC'],
    quickProcedures: ['إعطاء حديد وريدي IV Iron', 'نقل دم / صفيحات', 'بزل نخاع العظم'],
    quickChips: ['فقر دم بعوز الحديد', 'تضخم عقد لمفاوية', 'متابعة فحص الدم الدوري'],
    examTableSchema: [
      { id: 'lymph_nodes', parameter: 'العقد اللمفاوية (Lymphadenopathy)', options: ['غير محسوسة', 'عقد عنقية متحركة', 'عقد صلبة غير مؤلمة', 'تضخم معمم'] },
      { id: 'hema_signs', parameter: 'علامات فقر الدم والنزف', options: ['لا شحوب أو كدمات', 'شحوب ملتحمة واضح', 'فرفريات / كدمات جلدية'] },
    ],
    calculatorType: 'egfr',
    defaultFollowUpDays: 7,
  },
  infectious_diseases: {
    id: 'infectious_diseases',
    category: 'internal',
    nameAr: 'الأمراض الانتقالية والحميات',
    accentHex: '#047857',
    watermarkType: 'medical_grid',
    model3DType: 'body_map',
    vitals: ['الحرارة', 'النبض (HR)', 'الضغط (BP)', 'الأكسجين (SpO2)'],
    quickLabs: ['CBC', 'CRP & Procalcitonin', 'Blood Culture (2 Sets)', 'Rose Bengal / Brucella', 'Widal Test', 'Viral Screen'],
    quickRadiology: ['Chest X-Ray', 'Abdominal Ultrasound', 'Echocardiography (to rule out IE)'],
    quickProcedures: ['سحب مزرعة دم معقمة', 'بزل قطني (Lumbar Puncture)'],
    quickChips: ['حمى غير مفسرة', 'حمى مالطية (Brucellosis)', 'التهاب أمعاء حاد'],
    examTableSchema: [
      { id: 'fever_pattern', parameter: 'نمط الحمى والعلامات السمّية', options: ['حرارة مستقرة حالياً', 'حمى متموجة / ليلية مع تعرق', 'حمى عالية مع قشعريرة', 'طفح جلدي مرافق'] },
      { id: 'meningeal', parameter: 'العلامات السحائية والتركيز', options: ['سليمة (Neck Soft)', 'صلابة نقرة (Neck Stiffness)'] },
    ],
    calculatorType: 'egfr',
    defaultFollowUpDays: 3,
  },

  // ==========================================
  // 2. الجراحة وفروعها (Surgery & Subspecialties)
  // ==========================================
  surgery_general: {
    id: 'surgery_general',
    category: 'surgery',
    nameAr: 'الجراحة العامة والناظورية',
    accentHex: '#0F766E',
    watermarkType: 'surgery_anatomy',
    model3DType: 'gallbladder',
    available3DOrgans: [
      { id: 'gallbladder', labelAr: 'المرارة (Gallbladder)' },
      { id: 'intestines', labelAr: 'الأمعاء والزائدة (Intestines)' },
      { id: 'liver', labelAr: 'الكبد (Liver)' },
      { id: 'thyroid', labelAr: 'الغدة الدرقية (Thyroid)' },
      { id: 'stomach', labelAr: 'المعدة (Stomach)' },
    ],
    hasSurgicalFields: true,
    vitals: ['الضغط (BP)', 'النبض (HR)', 'الحرارة', 'فحص البطن وموضع الجرح'],
    quickLabs: ['CBC', 'Coagulation (PT/PTT/INR)', 'RFT & LFT', 'FBS', 'Blood Group & Cross-Match', 'Viral Screen'],
    quickRadiology: ['Abdominal & Pelvic Ultrasound', 'CT Abdomen with IV/Oral Contrast', 'Thyroid Ultrasound', 'Chest X-Ray'],
    quickHistopathology: ['Excisional Biopsy — Histopathology (H&E)', 'Gallbladder / Appendix Histopathology', 'FNAC (Thyroid / Breast / Mass)'],
    quickProcedures: ['استئصال المرارة بالمنظار (Lap. Cholecystectomy)', 'استئصال الزائدة الدودية', 'إصلاح فتق إربي / سري بالشبكة', 'استئصال الغدة الدرقية', 'غيار جراحي ورفع غرز'],
    quickChips: ['حصى المرارة (Cholelithiasis)', 'ألم الربع السفلي الأيمن', 'فتق إربي / سري', 'عقدة درقية', 'غيار ومتابعة جرح نظيف'],
    examTableSchema: [
      { id: 'surg_abd', parameter: 'فحص البطن الموضعي (Local Abdomen)', options: ['بطن لينة، لا إيلام', 'علامة Murphy إيجابية (RUQ)', 'إيلام نقطة McBurney (RLQ)', 'صلابة جدار البطن (Guarding)'] },
      { id: 'hernia_orifice', parameter: 'فحص الفتوق (Hernia Orifices)', options: ['لا يوجد فتق', 'فتق إربي قابل للرد (Reducible)', 'فتق سري / جراحي', 'فتق مختنق (يتطلب تداخل عاجل)'] },
      { id: 'wound_status', parameter: 'حالة الجرح الجراحي (إذا وجد)', options: ['لا يوجد جرح', 'جرح نظيف وجاف والالتئام ممتاز', 'احمرار سطحي بسيط', 'إفرازات تتطلب تنظيف وغيار'] },
    ],
    calculatorType: 'bmi',
    defaultFollowUpDays: 5,
  },
  orthopedics: {
    id: 'orthopedics',
    category: 'surgery',
    nameAr: 'جراحة العظام والكسور والمفاصل',
    accentHex: '#1E40AF',
    watermarkType: 'bone',
    model3DType: 'joint_spine',
    hasSurgicalFields: true,
    vitals: ['مستوى الألم (1-10)', 'التروية العصبية الطرفية', 'الوزن (kg)'],
    quickLabs: ['Vitamin D3', 'Serum Calcium & PO4', 'Uric Acid', 'CBC & ESR & CRP', 'PT / INR'],
    quickRadiology: ['X-Ray (AP & Lateral)', 'Joint / Spine MRI', 'CT 3D Bone Reconstruction', 'DEXA Scan'],
    quickHistopathology: ['Bone / Soft Tissue Biopsy'],
    quickProcedures: ['تثبيت كسر بالجبس (Casting)', 'حقن مفصل الركبة (PRP / Hyaluronic)', 'تنظير مفصل الركبة', 'تبديل مفصل'],
    quickChips: ['انزلاق غضروفي قطني', 'سوفان مفصل الركبة', 'تمزق أربطة وكاحل', 'متابعة جبس وكسر'],
    examTableSchema: [
      { id: 'rom_exam', parameter: 'مدى الحركة والمفصل (ROM & Stability)', options: ['مدى حركة كامل ومستقر', 'تحدد حركة مؤلم', 'عدم ثبات أربطة (Lachman / Drawer +)', 'تورم وانصباب مفصلي'] },
      { id: 'neuro_vasc', parameter: 'التروية العصبية والوعائية (Distal NV)', options: ['النبض المحيطي والإحساس سليم 100%', 'خدر وتنميل في مسار العصب (SLR +)'] },
    ],
    calculatorType: 'bmi',
    defaultFollowUpDays: 10,
  },
  urology: {
    id: 'urology',
    category: 'surgery',
    nameAr: 'جراحة المجاري البولية والتناسلية',
    accentHex: '#0E7490',
    watermarkType: 'surgery_anatomy',
    model3DType: 'urinary_tract',
    hasSurgicalFields: true,
    vitals: ['الضغط (BP)', 'الحرارة', 'مؤشر البروستات (IPSS)'],
    quickLabs: ['GUE & Microscopy', 'Urine Culture & Sensitivity', 'PSA (Total & Free)', 'RFT (Urea / Creatinine)', 'Seminal Fluid Analysis'],
    quickRadiology: ['KUB & Prostate Ultrasound (with PVR)', 'CT KUB (Non-Contrast)', 'Scrotal Doppler Ultrasound'],
    quickHistopathology: ['TRUS Prostate Biopsy', 'Bladder Tumor TURBT Histopathology'],
    quickProcedures: ['تفتيت الحصى بالليزر / الموجات (ESWL)', 'ناظور الحالب والمثانة', 'استئصال البروستات بالمنظار (TURP)'],
    quickChips: ['مغص كلوي حاد', 'حصى الكلى / الحالب', 'تضخم البروستات الحميد', 'دوالي الخصية'],
    examTableSchema: [
      { id: 'renal_angle', parameter: 'فحص الخاصرة والمثانة (Loin & Suprapubic)', options: ['لا إيلام في الزاوية الضلعية الفقرية', 'إيلام خاصرة يمنى (Right Loin Tenderness)', 'إيلام خاصرة يسرى', 'احتباس بولي فوق العانة'] },
      { id: 'prostate_dre', parameter: 'تقييم البروستات / الفحص الموضعي', options: ['حجم طبيعي متجانس', 'تضخم بروستات حميد (BPH)', 'دوالي حبل منوي محسوسة'] },
    ],
    calculatorType: 'ipss',
    defaultFollowUpDays: 5,
  },
  neurosurgery: {
    id: 'neurosurgery',
    category: 'surgery',
    nameAr: 'جراحة الجملة العصبية والعمود الفقري',
    accentHex: '#1E3A8A',
    watermarkType: 'brain',
    model3DType: 'brain_spine',
    hasSurgicalFields: true,
    vitals: ['مقياس الوعي (GCS)', 'القوة العضلية (0-5)', 'الضغط (BP)'],
    quickLabs: ['CBC', 'Coagulation Profile', 'Electrolytes', 'Blood Group'],
    quickRadiology: ['Lumbosacral / Cervical Spine MRI', 'Brain MRI with Contrast', 'Brain CT', 'Dynamic Spine X-Ray'],
    quickHistopathology: ['Brain / Spine Lesion Histopathology'],
    quickProcedures: ['رفع انزلاق غضروفي مجهري (Microdiscectomy)', 'تثبيت فقرات', 'حقن جذور الأعصاب'],
    quickChips: ['انزلاق غضروفي قطني L4-L5 / L5-S1', 'انزلاق غضروفي عنقي', 'تضيق القناة الشوكية'],
    examTableSchema: [
      { id: 'spine_motor', parameter: 'القوة العضلية للأطراف (Myotomes)', options: ['قوة كاملة 5/5 في جميع الأطراف', 'ضعف رفع القدم (Foot Drop - L5)', 'ضعف عضلة الساق (S1)', 'ضعف قبضة اليد (C8-T1)'] },
      { id: 'slr_test', parameter: 'اختبار شد العصب (SLR / Spurling)', options: ['سلبي (Negative)', 'SLR إيجابي أيمن < 45°', 'SLR إيجابي أيسر < 45°', 'Spurling إيجابي بالرقبة'] },
    ],
    calculatorType: 'bmi',
    defaultFollowUpDays: 7,
  },
  cardiothoracic_surgery: {
    id: 'cardiothoracic_surgery',
    category: 'surgery',
    nameAr: 'جراحة القلب والصدر والأوعية الدموية',
    accentHex: '#1D4ED8',
    watermarkType: 'heart',
    model3DType: 'heart',
    hasSurgicalFields: true,
    vitals: ['الضغط (BP)', 'النبض المحيطي', 'الأكسجين (SpO2)'],
    quickLabs: ['PT / INR', 'CBC', 'RFT', 'Troponin I', 'Blood Group'],
    quickRadiology: ['Arterial & Venous Doppler US', 'CT Angiography (CTA)', 'Chest X-Ray', 'Echocardiography'],
    quickProcedures: ['علاج الدوالي بالليزر (EVLA)', 'حقن التصليب (Sclerotherapy)', 'قسطرة وتوسيع الشرايين'],
    quickChips: ['دوالي الساقين', 'قصور تروية محيطية', 'ضبط جرعة الوارفارين (INR)'],
    examTableSchema: [
      { id: 'periph_pulse', parameter: 'النبض المحيطي والتروية (Peripheral Pulses)', options: ['محسوس وقوي (Dorsalis Pedis / PT)', 'ضعف نبض محيطي مع برودة', 'دوالي وريدية بارزة CEAP C2-C3'] },
    ],
    calculatorType: 'egfr',
    defaultFollowUpDays: 7,
  },
  plastic_surgery: {
    id: 'plastic_surgery',
    category: 'surgery',
    nameAr: 'الجراحة التقويمية والتجميلية والحروق',
    accentHex: '#7C3AED',
    watermarkType: 'surgery_anatomy',
    model3DType: 'body_map',
    hasBeforeAfterGallery: true,
    hasSurgicalFields: true,
    vitals: ['نسبة الحرق / مساحة الجرح', 'الضغط (BP)', 'الوزن (kg)'],
    quickLabs: ['CBC', 'Coagulation Profile (PT/PTT/INR)', 'FBS', 'Viral Screen', 'ECG'],
    quickRadiology: ['Soft Tissue Ultrasound', 'Facial / Nasal CT (قبل تجميل الأنف)'],
    quickHistopathology: ['Skin Lesion / Nevus Excisional Biopsy'],
    quickProcedures: ['حقن بوتوكس (Botox Units)', 'حقن فيلر (Hyaluronic Filler ml)', 'جلسة ليزر فراكشنال / تجميلي', 'ترميم ندبة / جرح تجميلي', 'إزالة كيس دهني / شامة'],
    quickChips: ['ترميم جرح / ندبة', 'حقن بوتوكس وفيلر', 'تقييم تجميل الأنف', 'إزالة شامة / كيس دهني'],
    examTableSchema: [
      { id: 'skin_laxity', parameter: 'تقييم الأنسجة والندبات (Tissue & Scar)', options: ['مرونة جيدة، لا تليف', 'ندبة متضخمة (Hypertrophic Scar)', 'جدروة (Keloid)', 'عدم تناظر يحتاج تصحيح'] },
      { id: 'burn_wound', parameter: 'عمق الجرح / الحرق', options: ['سطحي (Superficial)', 'جزئي السماكة (Partial Thickness)', 'كامل السماكة (Full Thickness)'] },
    ],
    calculatorType: 'bmi',
    defaultFollowUpDays: 7,
  },
  pediatric_surgery: {
    id: 'pediatric_surgery',
    category: 'surgery',
    nameAr: 'جراحة الأطفال وحديثي الولادة',
    accentHex: '#0284C7',
    watermarkType: 'pediatrics',
    model3DType: 'intestines',
    hasSurgicalFields: true,
    vitals: ['الوزن (kg)', 'الحرارة', 'النبض (HR)', 'الأكسجين (SpO2)'],
    quickLabs: ['CBC', 'Coagulation Profile', 'Electrolytes', 'Blood Group'],
    quickRadiology: ['Abdominal & Inguinal Ultrasound', 'Abdominal X-Ray'],
    quickProcedures: ['إصلاح فتق إربي للأطفال', 'تثبيت الخصية الهاجرة (Orchidopexy)', 'ختان جراحي آمن'],
    quickChips: ['فتق إربي عند طفل', 'خصية هاجرة', 'متابعة طهور (ختان)'],
    examTableSchema: [
      { id: 'ped_surg_exam', parameter: 'الفحص الجراحي للطفل', options: ['فتق إربي قابل للرد بسهولة', 'خصية محسوسة في القناة الإربية', 'جرح ختان نظيف والتئام ممتاز'] },
    ],
    calculatorType: 'pediatric_dose',
    defaultFollowUpDays: 4,
  },
  bariatric_surgery: {
    id: 'bariatric_surgery',
    category: 'surgery',
    nameAr: 'جراحة السمنة والجهاز الهضمي',
    accentHex: '#0F766E',
    watermarkType: 'stomach',
    model3DType: 'stomach',
    available3DOrgans: [
      { id: 'stomach', labelAr: 'المعدة (تكميم / تحويل مسار)' },
      { id: 'gallbladder', labelAr: 'المرارة' },
      { id: 'liver', labelAr: 'الكبد' },
    ],
    hasSurgicalFields: true,
    vitals: ['الوزن (kg)', 'الطول (cm)', 'مؤشر الكتلة (BMI)', 'الضغط (BP)'],
    quickLabs: ['HbA1c', 'TSH', 'CBC & Ferritin', 'Vitamin B12 & D3', 'LFT & Lipid Profile', 'Coagulation'],
    quickRadiology: ['Abdominal Ultrasound (Fatty Liver / Gallstones)', 'Chest X-Ray', 'Echocardiography'],
    quickProcedures: ['تكميم المعدة بالمنظار (Lap. Sleeve Gastrectomy)', 'تحويل المسار (Mini Gastric Bypass)', 'ناظور معدة قبل العملية (Pre-Op OGD)'],
    quickChips: ['تقييم ما قبل قص المعدة', 'متابعة الشهر الأول بعد التكميم', 'متابعة الفيتامينات'],
    examTableSchema: [
      { id: 'bariatric_stage', parameter: 'المرحلة الغذائية والالتزام', options: ['مرحلة السوائل الصافية', 'مرحلة المهروسات والبروتين', 'أكل صحي متوازن + التزام بالفيتامينات'] },
    ],
    calculatorType: 'bmi',
    defaultFollowUpDays: 14,
  },

  // ==========================================
  // 3. طب الأطفال وفروعه (Pediatrics)
  // ==========================================
  pediatrics_general: {
    id: 'pediatrics_general',
    category: 'pediatrics',
    nameAr: 'طب الأطفال العام',
    accentHex: '#0284C7',
    watermarkType: 'pediatrics',
    model3DType: 'body_map',
    vitals: ['الوزن (kg)', 'الحرارة', 'الطول (cm)', 'محيط الرأس', 'الأكسجين (SpO2)'],
    quickLabs: ['CBC', 'CRP', 'GUE', 'Stool Exam & Culture', 'Vitamin D3', 'Serum Bilirubin'],
    quickRadiology: ['Chest X-Ray', 'Abdominal Ultrasound'],
    quickProcedures: ['جلسة تبخير بالبخار (Nebulizer)', 'إرواء فموي / وريدي', 'تقييم مخطط النمو'],
    quickChips: ['حمى والتهاب لوزتين', 'نزلة معوية وإسهال', 'سعال والتهاب قصيبات', 'فحص النمو والتغذية'],
    examTableSchema: [
      { id: 'ped_hydration', parameter: 'درجة الإماهة والنشاط (Hydration & Activity)', options: ['نشط وإماهة ممتازة', 'جفاف خفيف (أغشية جافة)', 'جفاف متوسط يتطلب محاليل', 'خمول (Lethargy)'] },
      { id: 'ped_ent_chest', parameter: 'فحص الحلق والأذن والصدر', options: ['احتقان بلعوم بسيط، صدر صافٍ', 'لوزتان متضخمتان مع قيح', 'وزيز صدري (Bronchiolitis)', 'التهاب أذن وسطى'] },
    ],
    calculatorType: 'pediatric_dose',
    defaultFollowUpDays: 3,
  },
  neonatology: {
    id: 'neonatology',
    category: 'pediatrics',
    nameAr: 'طب الخدج وحديثي الولادة',
    accentHex: '#0369A1',
    watermarkType: 'pediatrics',
    model3DType: 'body_map',
    vitals: ['الوزن (غرام/كغم)', 'نسبة الصفراء (TSB)', 'الأكسجين (SpO2)', 'الحرارة'],
    quickLabs: ['Total & Direct Bilirubin', 'CBC & Retics', 'CRP', 'Blood Group & Direct Coombs', 'RBS'],
    quickRadiology: ['Cranial Ultrasound', 'Echocardiography'],
    quickProcedures: ['علاج ضوئي (Phototherapy)', 'فحص السرة والمنعكسات الوليدية'],
    quickChips: ['يرقان ولادي (أبو صفار)', 'مغص الرضّع وغازات', 'متابعة زيادة الوزن'],
    examTableSchema: [
      { id: 'neo_jaundice', parameter: 'مستوى اليرقان والرضاعة (Kramer Zone)', options: ['لا يوجد يرقان، رضاعة جيدة', 'يرقان وجه وصدر (Zone 1-2)', 'يرقان يصل للأطراف (يتطلب TSB فوراً)'] },
    ],
    calculatorType: 'pediatric_dose',
    defaultFollowUpDays: 2,
  },
  pediatric_cardiology: {
    id: 'pediatric_cardiology',
    category: 'pediatrics',
    nameAr: 'أمراض قلب الأطفال',
    accentHex: '#1E40AF',
    watermarkType: 'heart',
    model3DType: 'heart',
    vitals: ['الوزن (kg)', 'الأكسجين (SpO2)', 'النبض (HR)', 'الضغط (BP)'],
    quickLabs: ['CBC', 'ASO Titer', 'ESR & CRP'],
    quickRadiology: ['Pediatric Echocardiography', 'Pediatric ECG', 'Chest X-Ray'],
    quickChips: ['تقييم نفخة قلبية', 'متابعة إيكو القلب'],
    examTableSchema: [
      { id: 'ped_murmur', parameter: 'إصغاء قلب الطفل والأكسجة', options: ['نفخة وظيفية بريئة (Innocent Murmur)', 'نفخة مرضية مع SpO2 طبيعي', 'زرقة / نقص أكسجة'] },
    ],
    calculatorType: 'pediatric_dose',
    defaultFollowUpDays: 14,
  },
  pediatric_neurology: {
    id: 'pediatric_neurology',
    category: 'pediatrics',
    nameAr: 'أعصاب ونمو وتطور الأطفال',
    accentHex: '#3730A3',
    watermarkType: 'brain',
    model3DType: 'brain_spine',
    vitals: ['محيط الرأس (OFC)', 'الوزن (kg)', 'تقييم النمو الحركي'],
    quickLabs: ['Vitamin D3 & B12', 'TSH', 'CK', 'Metabolic Screen'],
    quickRadiology: ['Brain MRI', 'Cranial Ultrasound'],
    quickProcedures: ['تخطيط الدماغ للأطفال (Pediatric EEG)'],
    quickChips: ['اختلاج حراري', 'متابعة تخطيط الدماغ', 'تأخر النطق والحركة'],
    examTableSchema: [
      { id: 'dev_milestones', parameter: 'المعالم التطورية (Milestones)', options: ['مناسبة للعمر الزمني', 'تأخر نطق بسيط', 'تأخر حركي يتطلب تأهيل'] },
    ],
    calculatorType: 'pediatric_dose',
    defaultFollowUpDays: 14,
  },
  pediatric_gastro_endo: {
    id: 'pediatric_gastro_endo',
    category: 'pediatrics',
    nameAr: 'جهاز هضمي وغدد وسكري الأطفال',
    accentHex: '#0F766E',
    watermarkType: 'pediatrics',
    model3DType: 'stomach',
    vitals: ['الوزن (kg)', 'الطول (cm)', 'مخطط النمو (Percentile)', 'السكر'],
    quickLabs: ['Celiac Profile (tTG-IgA)', 'Growth Hormone / IGF-1', 'TSH', 'HbA1c', 'Stool Calprotectin'],
    quickRadiology: ['Bone Age X-Ray (Left Hand)', 'Abdominal Ultrasound'],
    quickChips: ['قصر القامة وتقييم النمو', 'حساسية الحنطة (Celiac)', 'ضبط سكري الأطفال'],
    examTableSchema: [
      { id: 'growth_chart', parameter: 'موقع الطفل على مخطط النمو', options: ['طبيعي (25th - 75th Percentile)', 'دون الخط الثالث (< 3rd Percentile)', 'زيادة وزن مفرطة'] },
    ],
    calculatorType: 'pediatric_dose',
    defaultFollowUpDays: 14,
  },

  // ==========================================
  // 4. النسائية والتوليد وفروعها (OB/GYN)
  // ==========================================
  obgyn_general: {
    id: 'obgyn_general',
    category: 'obgyn',
    nameAr: 'النسائية والتوليد العام',
    accentHex: '#9D174D',
    watermarkType: 'obgyn',
    model3DType: 'body_map',
    vitals: ['الضغط (BP)', 'الوزن (kg)', 'نبض الجنين (FHR)', 'نسبة الدم (Hb)'],
    quickLabs: ['CBC', 'OGTT (سكر الحمل)', 'TSH', 'GUE', 'Ferritin', 'Toxoplasma / Rubella IgG/IgM'],
    quickRadiology: ['Obstetric Ultrasound', 'Transvaginal Ultrasound', 'Anomaly Scan (4D)'],
    quickHistopathology: ['Pap Smear (Liquid-Based Cytology)', 'Endometrial Pipelle Biopsy'],
    quickProcedures: ['فحص السونار النسائي / التوليدي', 'تركيب / رفع لولب (IUD)', 'مسحة عنق الرحم'],
    quickChips: ['متابعة حمل روتينية', 'نبض وحركة الجنين طبيعية', 'تكيس المبايض (PCOS)', 'التهابات نسائية'],
    examTableSchema: [
      { id: 'fetal_wellbeing', parameter: 'تقييم الجنين والسونار (Fetal & US)', options: ['نبض إيجابي منتظم، سائل أمنيوسي طبيعي', 'وضعية رأسية (Cephalic)', 'وضعية مقعدية (Breech)', 'غير حامل — رحم ومبيضان طبيعيان'] },
      { id: 'ob_risk', parameter: 'علامات الخطورة (BP / Edema / Bleeding)', options: ['مستقرة، لا نزف أو وذمة مرضية', 'وذمة خفيفة بالأطراف', 'ارتفاع ضغط يتطلب متابعة دقيقة'] },
    ],
    calculatorType: 'pregnancy',
    defaultFollowUpDays: 14,
  },
  ivf_infertility: {
    id: 'ivf_infertility',
    category: 'obgyn',
    nameAr: 'العقم وأطفال الأنابيب والإخصاب',
    accentHex: '#7E22CE',
    watermarkType: 'obgyn',
    model3DType: 'body_map',
    vitals: ['الوزن (kg)', 'الضغط (BP)', 'سمك بطانة الرحم (mm)'],
    quickLabs: ['AMH', 'FSH / LH / E2 (Day 2-3)', 'Prolactin', 'TSH', 'Seminal Fluid Analysis'],
    quickRadiology: ['Folliculometry Ultrasound', 'HSG (أشعة ملونة للرحم)', '3D Pelvic Ultrasound'],
    quickProcedures: ['متابعة التبويض (Folliculometry)', 'تلقيح صناعي (IUI)', 'تحضير برنامج IVF'],
    quickChips: ['متابعة الإباضة بالسونار', 'برنامج تنشيط المبايض'],
    examTableSchema: [
      { id: 'follicle_scan', parameter: 'قياس البويضات وبطانة الرحم', options: ['بطانة ثلاثية الخطوط (> 8mm) وبويضة ناضجة', 'استجابة أولية للتنشيط', 'ضعف مخزون المبيض'] },
    ],
    calculatorType: 'bmi',
    defaultFollowUpDays: 7,
  },
  maternal_fetal: {
    id: 'maternal_fetal',
    category: 'obgyn',
    nameAr: 'طب الأمومة والأجنة والحمل عالي الخطورة',
    accentHex: '#831843',
    watermarkType: 'obgyn',
    model3DType: 'body_map',
    vitals: ['الضغط (BP)', 'نبض الجنين (FHR)', 'زلال الإدرار', 'الوزن (kg)'],
    quickLabs: ['CBC', 'LFT / RFT', 'Uric Acid', '24h Urine Protein', 'HbA1c'],
    quickRadiology: ['Detailed Anomaly Scan (4D)', 'Umbilical & MCA Doppler', 'Fetal Biophysical Profile'],
    quickChips: ['ضبط ضغط الحمل', 'متابعة سكر الحمل', 'فحص دوبلر المشيمة'],
    examTableSchema: [
      { id: 'doppler_status', parameter: 'تروية المشيمة والدوبلر (Doppler)', options: ['تروية مشيمية طبيعية (Normal PI/RI)', 'زيادة مقاومة الشريان الرحمي', 'تأخر نمو الجنين (IUGR) تحت المراقبة'] },
    ],
    calculatorType: 'pregnancy',
    defaultFollowUpDays: 7,
  },
  gyne_oncology: {
    id: 'gyne_oncology',
    category: 'obgyn',
    nameAr: 'الأورام النسائية وجراحة المناظير',
    accentHex: '#701A75',
    watermarkType: 'obgyn',
    model3DType: 'body_map',
    hasSurgicalFields: true,
    vitals: ['الضغط (BP)', 'الوزن (kg)', 'نسبة الدم (Hb)'],
    quickLabs: ['CA-125', 'HE4 & ROMA Index', 'CBC', 'Coagulation Profile'],
    quickRadiology: ['Pelvic MRI with Contrast', 'Transvaginal Doppler US', 'CT Chest/Abdomen'],
    quickHistopathology: ['Pap Smear + HPV DNA', 'Colposcopic Cervical Biopsy', 'Endometrial Biopsy'],
    quickProcedures: ['تنظير عنق الرحم (Colposcopy)', 'ناظور الرحم التشخيصي (Hysteroscopy)', 'استئصال ألياف / أكياس بالمنظار'],
    quickChips: ['ألياف رحمية', 'كيس مبيض وظيفي', 'متابعة مسحة عنق الرحم'],
    examTableSchema: [
      { id: 'pelvic_mass', parameter: 'تقييم الرحم والمبيضين', options: ['طبيعي، لا كتل حوضية', 'ليوفوما رحمية (Fibroid)', 'كيس مبيض بسيط (< 5cm)', 'كتلة تتطلب تقييم نسيجي'] },
    ],
    calculatorType: 'bmi',
    defaultFollowUpDays: 10,
  },

  // ==========================================
  // 5. الاختصاصات الصغرى والدقيقة (Minors)
  // ==========================================
  ent: {
    id: 'ent',
    category: 'minors',
    nameAr: 'الأنف والأذن والحنجرة (ENT)',
    accentHex: '#0F766E',
    watermarkType: 'medical_grid',
    model3DType: 'thyroid',
    vitals: ['الحرارة', 'الضغط (BP)', 'فحص السمع والمنظار'],
    quickLabs: ['CBC', 'ASO Titer', 'CRP', 'Throat Swab Culture'],
    quickRadiology: ['CT Paranasal Sinuses (Coronal)', 'Neck Ultrasound', 'Lateral Neck X-Ray'],
    quickHistopathology: ['Nasopharyngeal / Laryngeal Biopsy', 'Neck Mass FNAC'],
    quickProcedures: ['تخطيط السمع (Pure Tone Audiometry)', 'قياس ضغط الأذن (Tympanometry)', 'تنظير الأنف والحنجرة بالمنظار المرن', 'غسل وتنظيف الأذن'],
    quickChips: ['التهاب الأذن الوسطى الحاد', 'التهاب جيوب أنفية تحسسي', 'التهاب بلعوم ولوزتين', 'طنين ودوار'],
    examTableSchema: [
      { id: 'ear_exam', parameter: 'فحص الأذن وغشاء الطبل (Otoscopy)', options: ['غشاء طبل سليم ولامع', 'احمرار واحتقان غشاء الطبل (AOM)', 'سائل خلف الطبلة (OME)', 'شمع متراكم (Wax)'] },
      { id: 'nose_throat', parameter: 'الأنف والبلعوم والحنجرة', options: ['حاجز أنفي وسطي، بلعوم طبيعي', 'تضخم قرينات أنفية وحساسية', 'تضخم لوزتين مع نقط قيحية'] },
    ],
    calculatorType: 'pediatric_dose',
    defaultFollowUpDays: 4,
  },
  ophthalmology: {
    id: 'ophthalmology',
    category: 'minors',
    nameAr: 'طب وجراحة العيون',
    accentHex: '#0369A1',
    watermarkType: 'eye',
    model3DType: 'brain_spine',
    vitals: ['حدة الإبصار (VA)', 'ضغط العين (IOP)', 'انكسار العين'],
    quickLabs: ['HbA1c', 'FBS', 'Lipid Profile', 'ESR & CRP'],
    quickRadiology: ['Macular & Optic Nerve OCT', 'Pentacam Corneal Topography', 'B-Scan Ocular Ultrasound', 'Visual Field (Perimetry)'],
    quickProcedures: ['فحص المصباح الشقي (Slit Lamp)', 'فحص قاع العين (Fundoscopy)', 'قياس الانكسار والنظارة الطبية', 'ليزر الشبكية YAG / Argon'],
    quickChips: ['جفاف العين وإجهاد بصري', 'التهاب ملتحمة تحسسي', 'فحص قاع العين للسكري', 'فحص نظارات طبية'],
    examTableSchema: [
      { id: 'ant_seg', parameter: 'الجزء الأمامي والقرنية (Anterior Segment)', options: ['قرنية صافية وحجرة أمامية عميقة', 'جفاف ملتحمة مع احمرار بسيط', 'عتامة عدسة (Cataract)'] },
      { id: 'fundus_exam', parameter: 'قاع العين والشبكية (Fundus & Retina)', options: ['عصب بصري وشبكية سليمة', 'اعتلال شبكية سكري غير تكاثري', 'ارتفاع ضغط العين / زرق'] },
    ],
    calculatorType: 'bmi',
    defaultFollowUpDays: 7,
  },
  dermatology: {
    id: 'dermatology',
    category: 'minors',
    nameAr: 'الأمراض الجلدية والتجميل والليزر',
    accentHex: '#7C3AED',
    watermarkType: 'medical_grid',
    model3DType: 'body_map',
    hasBeforeAfterGallery: true,
    vitals: ['نوع البشرة (Fitzpatrick)', 'حساسية دوائية موضعية'],
    quickLabs: ['LFT & Lipid Profile (قبل الروكتان)', 'Serum Ferritin & Iron', 'Vitamin D3 & Zinc', 'Hormonal Profile (Free Testosterone / DHEA-S)', 'Total IgE'],
    quickRadiology: ['Dermoscopy Digital Mapping'],
    quickHistopathology: ['Punch Skin Biopsy (4mm) — Histopathology', 'Shave / Excisional Biopsy', 'KOH Fungal Scraping'],
    quickProcedures: ['جلسة ليزر إزالة الشعر (Alexandrite / Nd:YAG)', 'جلسة ليزر فراكشنال CO2 للندبات', 'حقن ميزوثيرابي / PRP للشعر والبشرة', 'حقن بوتوكس (Botox)', 'حقن فيلر (Filler)', 'كي بارد (Cryotherapy)'],
    quickChips: ['حب الشباب (Acne Vulgaris)', 'أكزيما والتهاب جلد تحسسي', 'تساقط شعر وراثي / كربي', 'تصبغات وكلف', 'جلسة ليزر / نضارة'],
    examTableSchema: [
      { id: 'derm_lesion', parameter: 'وصف الآفة الجلدية الأولية (Primary Lesion)', options: ['حطاطات وبثور التهابية (Papules/Pustules)', 'بقع تصبغية (Hyperpigmented Macules)', 'لويحات حمامية متقشرة (Plaques)', 'تساقط شعر منتشر بدون ندبات'] },
      { id: 'fitzpatrick', parameter: 'تصنيف البشرة (Fitzpatrick Skin Type)', options: ['Type II (فاتحة)', 'Type III (حنطية فاتحة)', 'Type IV (حنطية زيتونية)', 'Type V (داكنة)'] },
    ],
    calculatorType: 'bmi',
    defaultFollowUpDays: 14,
  },
  psychiatry: {
    id: 'psychiatry',
    category: 'minors',
    nameAr: 'الطب النفسي والصحة العقلية',
    accentHex: '#4338CA',
    watermarkType: 'brain',
    model3DType: 'brain_spine',
    vitals: ['تقييم المزاج والنوم', 'الوزن (kg)', 'الضغط والنبض'],
    quickLabs: ['TSH & Free T4', 'Vitamin D3 & B12', 'CBC', 'LFT & RFT', 'Prolactin'],
    quickRadiology: ['ECG (Baseline QTc)', 'Brain MRI (to exclude organic cause)'],
    quickProcedures: ['جلسة علاج معرفي سلوكي (CBT)', 'تقييم مقياس القلق والاكتئاب (PHQ-9 / GAD-7)'],
    quickChips: ['قلق عام ونوبات هلع', 'اضطراب اكتئابي', 'أرق واضطراب النوم', 'تحسن ملحوظ في المزاج'],
    examTableSchema: [
      { id: 'mse_mood', parameter: 'فحص الحالة العقلية (MSE - Mood & Affect)', options: ['مزاج مستقر وتفاعل مناسب', 'مزاج قلق ومتوتر', 'مزاج مكتئب مع نقص الطاقة', 'اضطراب نوم وأرق'] },
      { id: 'mse_safety', parameter: 'البصيرة والالتزام العلاجي (Insight & Safety)', options: ['بصيرة كاملة والتزام ممتاز بالعلاج', 'يحتاج متابعة وتعديل تدريجي للجرعة'] },
    ],
    calculatorType: 'bmi',
    defaultFollowUpDays: 14,
  },
  family_medicine: {
    id: 'family_medicine',
    category: 'minors',
    nameAr: 'طب الأسرة والمجتمع',
    accentHex: '#0F766E',
    watermarkType: 'medical_grid',
    model3DType: 'body_map',
    vitals: ['الضغط (BP)', 'الوزن (kg)', 'السكر العشوائي', 'الحرارة'],
    quickLabs: ['CBC', 'HbA1c', 'Lipid Profile', 'GUE', 'Vitamin D3', 'TSH'],
    quickRadiology: ['Chest X-Ray', 'Abdominal Ultrasound', 'ECG'],
    quickChips: ['فحص دوري شامل', 'متابعة الضغط والسكري', 'التهاب تنفسي علوي'],
    examTableSchema: [
      { id: 'fm_screen', parameter: 'الفحص الوقائي الشامل', options: ['العلامات الحيوية والفحص العام طبيعي', 'يحتاج ضبط نمط الحياة والغذاء'] },
    ],
    calculatorType: 'bmi',
    defaultFollowUpDays: 7,
  },
  emergency_medicine: {
    id: 'emergency_medicine',
    category: 'minors',
    nameAr: 'طب الطوارئ والإصابات الحادة',
    accentHex: '#B91C1C',
    watermarkType: 'heart',
    model3DType: 'body_map',
    vitals: ['الضغط (BP)', 'النبض (HR)', 'الأكسجين (SpO2)', 'مقياس الوعي (GCS)', 'السكر'],
    quickLabs: ['Troponin I', 'ABG / VBG', 'CBC', 'D-Dimer', 'Electrolytes & RFT', 'Blood Group'],
    quickRadiology: ['eFAST Ultrasound', 'ECG (Stat)', 'Portable Chest X-Ray', 'Trauma Pan-CT'],
    quickProcedures: ['خياطة جرح طارئ (Suturing)', 'تثبيت كسر أولي', 'إنعاش بالسوائل الوريدية'],
    quickChips: ['نوبة ارتفاع ضغط حادة', 'مغص كلوي / بطني حاد', 'خياطة جرح سطحي'],
    examTableSchema: [
      { id: 'abcde_triage', parameter: 'التقييم السريع (ABCDE Primary Survey)', options: ['مجرى الهواء والتنفس والدورة مستقرة', 'يحتاج مراقبة لصيقة وعلاج وريدي', 'حالة حرجة تستدعي الإحالة للمستشفى'] },
    ],
    calculatorType: 'egfr',
    defaultFollowUpDays: 2,
  },
  anesthesia_pain: {
    id: 'anesthesia_pain',
    category: 'minors',
    nameAr: 'التخدير وعلاج الألم المزمن',
    accentHex: '#1E40AF',
    watermarkType: 'brain',
    model3DType: 'brain_spine',
    vitals: ['مقياس الألم (VAS 1-10)', 'الضغط (BP)', 'الأكسجين (SpO2)', 'تقييم مجرى الهواء'],
    quickLabs: ['CBC', 'Coagulation Profile', 'RFT & Electrolytes', 'FBS'],
    quickRadiology: ['Spine MRI', 'Chest X-Ray', 'ECG'],
    quickProcedures: ['حقن فوق الجافية (Epidural Steroid Injection)', 'إحصار العصب الموجه بالسونار', 'تقييم ما قبل التخدير (Pre-Anesthetic Clinic)'],
    quickChips: ['تقييم ما قبل التخدير (ASA I-II)', 'آلام أسفل الظهر المزمنة', 'حقن موضعي لتسكين الألم'],
    examTableSchema: [
      { id: 'asa_mallampati', parameter: 'تصنيف التخدير ومجرى الهواء (ASA & Mallampati)', options: ['ASA I — Mallampati Class I', 'ASA II — Mallampati Class II', 'ASA III — يتطلب تحضير خاص'] },
    ],
    calculatorType: 'egfr',
    defaultFollowUpDays: 7,
  },
  radiology_diagnostics: {
    id: 'radiology_diagnostics',
    category: 'minors',
    nameAr: 'الأشعة التداخلية والسونار التشخيصي',
    accentHex: '#0284C7',
    watermarkType: 'medical_grid',
    model3DType: 'liver',
    vitals: ['الضغط (BP)', 'وظائف الكلى (قبل الصبغة)', 'الحساسية'],
    quickLabs: ['RFT (Urea / Creatinine)', 'Coagulation (PT / INR / Platelets)', 'CBC'],
    quickRadiology: ['High-Resolution Ultrasound', 'Color Doppler Study', 'CT with Contrast'],
    quickHistopathology: ['US-Guided Core Needle Biopsy', 'FNAC Sample'],
    quickProcedures: ['خزعة موجهة بالسونار (US-Guided Biopsy)', 'بزل كيس / تجمع سوائل'],
    quickChips: ['سونار بطن وحوض طبيعي', 'دوبلر أوردة وشرايين سليم', 'خزعة موجهة بالسونار'],
    examTableSchema: [
      { id: 'us_report', parameter: 'ملخص الفحص الشعاعي / السونار', options: ['فحص طبيعي بدون آفات بؤرية', 'تجمع سوائل / كيس بسيط', 'آفة تتطلب متابعة أو خزعة'] },
    ],
    calculatorType: 'egfr',
    defaultFollowUpDays: 7,
  },
  physical_rehab: {
    id: 'physical_rehab',
    category: 'minors',
    nameAr: 'الطب الطبيعي والتأهيل الحركي',
    accentHex: '#047857',
    watermarkType: 'bone',
    model3DType: 'joint_spine',
    vitals: ['مدى حركة المفصل (ROM)', 'مستوى الألم (1-10)', 'القوة العضلية'],
    quickLabs: ['Vitamin D3', 'Calcium', 'CBC & ESR'],
    quickRadiology: ['Spine / Joint MRI', 'X-Ray', 'EMG / NCS'],
    quickProcedures: ['جلسة علاج طبيعي وتمارين تأهيلية', 'العلاج بالموجات التصادمية (Shockwave)', 'التحفيز الكهربائي للعضلات (TENS / EMS)'],
    quickChips: ['جلسات علاج طبيعي للظهر', 'تأهيل ما بعد رفع الجبس', 'تحسن في مدى الحركة'],
    examTableSchema: [
      { id: 'rehab_progress', parameter: 'استجابة التأهيل ومدى الحركة', options: ['تحسن ملحوظ وانخفاض الألم', 'تحسن تدريجي — إكمال كورس الجلسات', 'تيبس عضلي يحتاج تمارين إطالة'] },
    ],
    calculatorType: 'bmi',
    defaultFollowUpDays: 10,
  },

  // ==========================================
  // 6. طب الأسنان واختصاصاته (Dentistry)
  // ==========================================
  dental_general: {
    id: 'dental_general',
    category: 'dentistry',
    nameAr: 'طب الأسنان العام',
    accentHex: '#0F766E',
    watermarkType: 'tooth',
    model3DType: 'dental_jaw',
    hasBeforeAfterGallery: true,
    vitals: ['رقم السن (FDI)', 'الضغط (BP)', 'حساسية البنج / الأدوية', 'الأمراض المزمنة'],
    quickLabs: ['FBS (للمرضى السكريين)', 'PT / INR (لمرضى المميعات)'],
    quickRadiology: ['Periapical Digital X-Ray', 'OPG Panoramic X-Ray', 'Bitewing X-Ray', 'CBCT 3D'],
    quickHistopathology: ['Oral Soft Tissue Biopsy', 'Periapical Cyst Histopathology'],
    quickProcedures: ['حشوة ضوئية تجميلية (Composite Filling)', 'علاج عصب وسحب جذور (RCT)', 'قلع سن بسيط / جراحي', 'تنظيف وتلميع الأسنان واللثة (Scaling)', 'تغليف تاج زيركون (Zirconia Crown)'],
    quickChips: ['ألم حاد عند المضغ', 'تسوس عميق', 'التهاب عصب حاد', 'خراج سني وتورم', 'تنظيف وتلميع اللثة'],
    examTableSchema: [
      { id: 'pulp_vitality', parameter: 'حيوية العصب والحساسية (Pulp Vitality)', options: ['طبيعي (Vital)', 'حساسية مفرطة للبارد والساخن (Reversible)', 'ألم نابض مستمر (Irreversible Pulpitis)', 'عصب متموت (Necrotic)'] },
      { id: 'percussion_mob', parameter: 'القرع والحركة السنية (Percussion & Mobility)', options: ['سلبي ولا حركة', 'ألم عند القرع (Percussion +)', 'حركة درجة 1 (Grade I)', 'حركة درجة 2-3 (Grade II-III)'] },
      { id: 'gingiva_status', parameter: 'حالة اللثة والإطباق (Gingiva & Occlusion)', options: ['لثة وردية سليمة', 'التهاب لثة وجير متراكم', 'خراج ذروي / انتباج موضعي'] },
    ],
    calculatorType: 'dental_anesthesia',
    defaultFollowUpDays: 3,
  },
  orthodontics: {
    id: 'orthodontics',
    category: 'dentistry',
    nameAr: 'تقويم الأسنان والفكين',
    accentHex: '#0284C7',
    watermarkType: 'tooth',
    model3DType: 'dental_jaw',
    hasBeforeAfterGallery: true,
    vitals: ['تصنيف الإطباق (Angle Class)', 'خط المنتصف (Midline)', 'صحة اللثة'],
    quickRadiology: ['OPG Panoramic X-Ray', 'Lateral Cephalometric X-Ray', '3D Intraoral Digital Scan', 'CBCT'],
    quickProcedures: ['تركيب تقويم ثابت (Metal / Ceramic Brackets)', 'تقويم شفاف (Clear Aligners)', 'جلسة شد وتبديل الأسلاك التقويمية', 'تركيب مثبت تقويم (Retainer)'],
    quickChips: ['شد وتبديل الأسلاك التقويمية', 'تراكب أسنان أمامية', 'إطباق عميق', 'متابعة المثبت (Retainer)'],
    examTableSchema: [
      { id: 'ortho_class', parameter: 'تصنيف الإطباق (Angle Classification)', options: ['Class I', 'Class II Division 1', 'Class II Division 2', 'Class III'] },
      { id: 'ortho_hygiene', parameter: 'نظافة الفم وثبات الحاصرات', options: ['ممتازة، جميع الحاصرات ثابتة', 'تراكم لويحة حول الحاصرات', 'انفكاك حاصرة تم إعادة تثبيتها'] },
    ],
    calculatorType: 'dental_anesthesia',
    defaultFollowUpDays: 28,
  },
  oral_maxillofacial: {
    id: 'oral_maxillofacial',
    category: 'dentistry',
    nameAr: 'جراحة الفم والوجه والفكين والزراعة',
    accentHex: '#115E59',
    watermarkType: 'tooth',
    model3DType: 'dental_jaw',
    hasBeforeAfterGallery: true,
    hasSurgicalFields: true,
    vitals: ['الضغط (BP)', 'السكر العشوائي', 'رقم السن / موقع الزرعة', 'تخثر الدم'],
    quickLabs: ['CBC', 'Coagulation (PT/PTT/INR)', 'HbA1c', 'Vitamin D3 & Calcium'],
    quickRadiology: ['CBCT 3D (Bone Height & Width)', 'OPG Panoramic X-Ray'],
    quickHistopathology: ['Jaw Cyst / Tumor Histopathology', 'Oral Mucosal Biopsy'],
    quickProcedures: ['زراعة سن فورية / متأخرة (Dental Implant)', 'قلع جراحي لضرس عقل مطمور', 'تطعيم عظمي (Bone Grafting)', 'رفع الجيب الفكي (Sinus Lift)'],
    quickChips: ['قلع جراحي لضرس العقل', 'زراعة سن فورية', 'التئام جرح سليم', 'رفع غرز جراحية'],
    examTableSchema: [
      { id: 'bone_implant', parameter: 'تقييم العظم وموقع الزراعة / الجراحة', options: ['كثافة وارتفاع عظم مثالي (D1-D2)', 'يحتاج تطعيم عظمي بسيط', 'التئام جرح سليم بدون وذمة'] },
    ],
    calculatorType: 'dental_anesthesia',
    defaultFollowUpDays: 5,
  },
  endodontics: {
    id: 'endodontics',
    category: 'dentistry',
    nameAr: 'علاج الجذور وحشوات العصب (Endodontics)',
    accentHex: '#0E7490',
    watermarkType: 'tooth',
    model3DType: 'dental_jaw',
    hasBeforeAfterGallery: true,
    vitals: ['رقم السن (FDI)', 'فحص حيوية العصب (Pulp Test)', 'الألم عند القرع (Percussion)'],
    quickRadiology: ['Digital Periapical X-Ray', 'Limited FOV CBCT'],
    quickProcedures: ['جلسة سحب عصب وتحضير القنوات Rotary', 'حشوة جذور نهائية Obturation', 'إعادة علاج جذور Re-treatment'],
    quickChips: ['فتح وتنظيف القنوات الجذرية', 'وضع حشوة مؤقتة', 'إكمال حشوة الجذر النهائية'],
    examTableSchema: [
      { id: 'endo_canals', parameter: 'حالة القنوات الجذرية والأشعة', options: ['تم تحديد الطول العامل وتنظيف القنوات', 'القنوات جافة ونظيفة وجاهزة للحشو النهائي', 'آفة ذروية قيد المتابعة'] },
    ],
    calculatorType: 'dental_anesthesia',
    defaultFollowUpDays: 3,
  },
  prosthodontics: {
    id: 'prosthodontics',
    category: 'dentistry',
    nameAr: 'صناعة وتركيبات الأسنان (Prosthodontics)',
    accentHex: '#0F766E',
    watermarkType: 'tooth',
    model3DType: 'dental_jaw',
    hasBeforeAfterGallery: true,
    vitals: ['البعد العمودي (VDO)', 'لون الأسنان (Shade)', 'فحص مفصل الفك (TMJ)'],
    quickRadiology: ['OPG Panoramic X-Ray', '3D Intraoral Scan'],
    quickProcedures: ['تحضير سن لتاج زيركون / إيماكس', 'أخذ طبعة رقمية / سيليكون', 'تجربة الهيكل (Try-in)', 'تثبيت تركيبة ثابتة / متحركة'],
    quickChips: ['تحضير السن للتغليف', 'تجربة التاج (Try-in)', 'تثبيت تاج زيركون نهائي'],
    examTableSchema: [
      { id: 'prosth_fit', parameter: 'انطباق الحواف والإطباق (Marginal Fit & Occlusion)', options: ['انطباق حواف مثالي وإطباق متوازن', 'يحتاج تعديل بسيط في الإطباق'] },
    ],
    calculatorType: 'dental_anesthesia',
    defaultFollowUpDays: 7,
  },
  periodontics: {
    id: 'periodontics',
    category: 'dentistry',
    nameAr: 'أمراض وجراحة اللثة والأنسجة الداعمة',
    accentHex: '#047857',
    watermarkType: 'tooth',
    model3DType: 'dental_jaw',
    hasBeforeAfterGallery: true,
    vitals: ['عمق الجيوب اللثوية (Probing Depth)', 'مؤشر النزف (BOP)', 'حركة الأسنان'],
    quickLabs: ['HbA1c', 'CBC'],
    quickRadiology: ['Full Mouth Periapical X-Ray', 'OPG Panoramic X-Ray'],
    quickHistopathology: ['Gingival Enlargement Biopsy'],
    quickProcedures: ['تجريف وتنظيف عميق تحت اللثة (SRP)', 'قص وتجميل اللثة بالليزر (Gingivectomy)', 'تطعيم لثوي'],
    quickChips: ['تجريف وتنظيف عميق (SRP)', 'التهاب لثة نزفي', 'تحسن صحة الأنسجة اللثوية'],
    examTableSchema: [
      { id: 'perio_pocket', parameter: 'عمق الجيوب اللثوية والنزف (BOP)', options: ['جيوب طبيعية (1-3 mm)، لا نزف', 'جيوب متوسطة (4-5 mm) مع نزف', 'جيوب عميقة (≥ 6 mm) مع فقدان عظم'] },
    ],
    calculatorType: 'dental_anesthesia',
    defaultFollowUpDays: 14,
  },
  pediatric_dentistry: {
    id: 'pediatric_dentistry',
    category: 'dentistry',
    nameAr: 'طب أسنان الأطفال',
    accentHex: '#0284C7',
    watermarkType: 'tooth',
    model3DType: 'dental_jaw',
    hasBeforeAfterGallery: true,
    vitals: ['وزن الطفل (kg)', 'الأسنان اللبنية / الدائمة', 'تعاون الطفل'],
    quickRadiology: ['Pediatric OPG', 'Bitewing X-Ray', 'Periapical X-Ray'],
    quickProcedures: ['بتر لبّي لسن لبني (Pulpotomy)', 'تطبيق الفلورايد الوقائي', 'حشوة وقائية للشقوق (Fissure Sealant)', 'حافظ مسافة (Space Maintainer)'],
    quickChips: ['بتر لبّي لسن لبني (Pulpotomy)', 'تطبيق الفلورايد الوقائي', 'حشوة وقائية للشقوق'],
    examTableSchema: [
      { id: 'ped_dent_coop', parameter: 'تعاون الطفل وحالة الأسنان اللبنية', options: ['متعاون جداً (Frankl +4)', 'متعاون مع توجيه (Frankl +3)', 'تسوس متعدد الأسنان اللبنية (ECC)'] },
    ],
    calculatorType: 'pediatric_dose',
    defaultFollowUpDays: 7,
  },
  cosmetic_dentistry: {
    id: 'cosmetic_dentistry',
    category: 'dentistry',
    nameAr: 'تجميل الأسنان والابتسامة الرقمية',
    accentHex: '#6D28D9',
    watermarkType: 'tooth',
    model3DType: 'dental_jaw',
    hasBeforeAfterGallery: true,
    vitals: ['درجة اللون المطلوبة (Bleach Shade)', 'تناسق اللثة', 'الإطباق'],
    quickRadiology: ['OPG Panoramic X-Ray', '3D Intraoral Smile Scan'],
    quickProcedures: ['تبييض الأسنان بالليزر (Laser Bleaching)', 'تحضير عدسات فينير (Porcelain Veneers)', 'تصميم الابتسامة الرقمية (DSD)', 'توريد وتجميل اللثة بالليزر'],
    quickChips: ['تبييض الأسنان بالليزر', 'تحضير عدسات فينير', 'تصميم الابتسامة الرقمية (DSD)'],
    examTableSchema: [
      { id: 'smile_line', parameter: 'خط الابتسامة وتناسق اللثة', options: ['خط ابتسامة متناسق ولون مثالي', 'ابتسامة لثوية بسيطة (Gummy Smile)', 'تصبغات سطحية تستجيب للتبييض'] },
    ],
    calculatorType: 'dental_anesthesia',
    defaultFollowUpDays: 7,
  },
};

// ============================================================================
// دوال مساعدة آمنة لاسترجاع الجداول والفحوصات والقوالب لكل اختصاص
// ============================================================================

export function getSpecialtyExamTable(specialty?: SpecialtyBlueprint): StructuredExamRow[] {
  const schema = specialty?.examTableSchema || [];
  if (schema.length > 0) {
    return schema.map((row) => ({
      id: row.id,
      parameter: row.parameter,
      selectedFinding: row.options[0] || '',
      options: row.options,
      notes: '',
    }));
  }
  return [
    {
      id: 'default_general',
      parameter: 'الحالة العامة والعلامات السريرية',
      selectedFinding: 'مستقرة ضمن الحدود الطبيعية',
      options: ['مستقرة ضمن الحدود الطبيعية', 'تحتاج متابعة وفحوصات إضافية'],
      notes: '',
    },
  ];
}

export function getSpecialtyRadiology(specialty?: SpecialtyBlueprint): string[] {
  return specialty?.quickRadiology && specialty.quickRadiology.length > 0
    ? specialty.quickRadiology
    : ['Chest X-Ray', 'Abdominal Ultrasound', 'CT Scan'];
}

export function getSpecialtyHistopathology(specialty?: SpecialtyBlueprint): string[] {
  return specialty?.quickHistopathology && specialty.quickHistopathology.length > 0
    ? specialty.quickHistopathology
    : ['Excisional / Incisional Tissue Biopsy (H&E)', 'FNAC Cytology'];
}

export function getSpecialtyProcedures(specialty?: SpecialtyBlueprint): string[] {
  return specialty?.quickProcedures && specialty.quickProcedures.length > 0
    ? specialty.quickProcedures
    : ['إجراء سريري تشخيصي', 'جلسة علاجية ومتابعة'];
}

export function getSpecialtyQuickChips(specialty?: SpecialtyBlueprint): string[] {
  if (specialty?.quickChips && specialty.quickChips.length > 0) {
    return specialty.quickChips;
  }
  return [
    'فحص سريري مستقر',
    'متابعة نتائج التحاليل',
    'ألم موضعي متوسط',
    'استجابة جيدة للعلاج',
  ];
}

export function getSpecialtySlashTemplates(specialty?: SpecialtyBlueprint): SlashTemplateItem[] {
  const cat = specialty?.category || 'internal';

  if (cat === 'dentistry') {
    return [
      {
        command: '/rct',
        label: 'بروتوكول جلسة سحب العصب الأولى',
        text: 'تم تخدير السن موضعياً، عزل السن، فتح الحجرة اللبية وتحديد أطوال القنوات الجذرية، غسل القنوات بمحلول التعقيم ووضع حشوة مؤقتة مع موعد لإكمال الجذر.',
      },
      {
        command: '/ext',
        label: 'تعليمات ما بعد القلع الجراحي',
        text: 'العض على قطعة الشاش لمدة 30 دقيقة، تجنب المضمضة القوية والتدخين والمشروبات الساخنة خلال أول 24 ساعة، والالتزام بالمسكن والمضاد الحيوي الموصوف.',
      },
      {
        command: '/fill',
        label: 'حشوة ضوئية تجميلية (Composite)',
        text: 'تم تنظيف التسوس بالكامل، تطبيق الحماية اللبية، وبناء السن بحشوة ضوئية تجميلية مع ضبط الإطباق والتلميع النهائي.',
      },
    ];
  }

  if (cat === 'surgery') {
    return [
      {
        command: '/preop',
        label: 'تعليمات التحضير قبل العملية',
        text: 'صيام تام عن الطعام والشراب لمدة 8 ساعات قبل موعد العملية، إحضار كافة الفحوصات المختبرية وتخطيط القلب، وإيقاف مميعات الدم حسب التوجيه.',
      },
      {
        command: '/postop',
        label: 'تعليمات الغيار ومتابعة الجرح',
        text: 'الحفاظ على جفاف ونظافة الضماد، إجراء الغيار اليومي بمحلول معقم، ومراجعة العيادة لرفع الغرز في الموعد المحدد أو عند حدوث احمرار أو ارتفاع حرارة.',
      },
      {
        command: '/abd',
        label: 'فحص البطن السريري',
        text: 'البطن لينة، لا يوجد تصلب عضلي أو علامات التهاب بريتوني حاد، أصوات الأمعاء طبيعية.',
      },
    ];
  }

  if (specialty?.id === 'cardiology') {
    return [
      {
        command: '/cardio',
        label: 'فحص قلبي وتخطيط مستقر',
        text: 'أصوات القلب منتظمة بدون نفخات مرضية، الرئتان صافيتان، تخطيط القلب يظهر نظماً جيبياً منتظماً (NSR) دون تبدلات إقفارية حادة.',
      },
      {
        command: '/htn',
        label: 'توصيات ضبط ضغط الدم',
        text: 'تقليل الملح في الطعام، قياس الضغط صباحاً ومساءً وتدوين القراءات، والالتزام بالعلاج اليومي دون انقطاع.',
      },
    ];
  }

  return [
    {
      command: '/normal',
      label: 'فحص سريري عام مستقر',
      text: 'المريض واعٍ ومتجاوب، العلامات الحيوية مستقرة ضمن الحدود الطبيعية، الفحص السريري العام مطمئن.',
    },
    {
      command: '/followup',
      label: 'توصيات المتابعة والتحاليل',
      text: 'إجراء التحاليل المطلوبة ومراجعة العيادة بالنتائج في الموعد المحدد لتقييم الاستجابة العلاجية.',
    },
  ];
}

export function getSpecialtyMedPresets(specialty?: SpecialtyBlueprint): MedPresetItem[] {
  const cat = specialty?.category || 'internal';

  if (cat === 'dentistry') {
    return [
      { name: 'Amoxicillin + Clavulanic Acid', dosage: '1000 mg', frequency: 'مرتين يومياً بعد الأكل', duration: '5 أيام' },
      { name: 'Ibuprofen (Brufen)', dosage: '400 mg', frequency: 'عند الألم أو مرتين بعد الأكل', duration: '4 أيام' },
      { name: 'Metronidazole (Flagyl)', dosage: '500 mg', frequency: 'ثلاث مرات يومياً بعد الأكل', duration: '5 أيام' },
      { name: 'Chlorhexidine Mouthwash 0.12%', dosage: 'مضمضة', frequency: 'مرتين يومياً', duration: '7 أيام' },
    ];
  }

  if (cat === 'surgery') {
    return [
      { name: 'Cefuroxime (Zinnat)', dosage: '500 mg', frequency: 'مرتين يومياً بعد الأكل', duration: '5 أيام' },
      { name: 'Paracetamol', dosage: '1000 mg', frequency: 'ثلاث مرات يومياً عند الألم', duration: '5 أيام' },
      { name: 'Esomeprazole (Nexium)', dosage: '40 mg', frequency: 'حبة صباحاً قبل الفطور', duration: '14 يوماً' },
    ];
  }

  if (specialty?.id === 'cardiology') {
    return [
      { name: 'Aspirin Enteric Coated', dosage: '100 mg', frequency: 'حبة واحدة يومياً بعد الغداء', duration: 'مستمر' },
      { name: 'Atorvastatin', dosage: '20 mg', frequency: 'حبة واحدة مساءً', duration: 'مستمر' },
      { name: 'Bisoprolol (Concor)', dosage: '5 mg', frequency: 'حبة صباحاً', duration: 'مستمر' },
    ];
  }

  return [
    { name: 'Paracetamol', dosage: '500 mg', frequency: 'ثلاث مرات يومياً بعد الأكل', duration: '5 أيام' },
    { name: 'Esomeprazole', dosage: '40 mg', frequency: 'حبة صباحاً قبل الأكل', duration: '14 يوماً' },
    { name: 'Vitamin D3', dosage: '5000 IU', frequency: 'حبة يومياً بعد وجبة دسمة', duration: '30 يوماً' },
  ];
}
