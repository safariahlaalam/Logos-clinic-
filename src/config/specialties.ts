export type SpecialtyKey =
  | 'general'
  | 'internal_medicine'
  | 'pediatrics'
  | 'cardiology'
  | 'dermatology'
  | 'orthopedics'
  | 'obgyn'
  | 'ent'
  | 'ophthalmology'
  | 'neurology'
  | 'dentistry';

export interface SpecialtyConfig {
  id: SpecialtyKey;
  nameAr: string;
  nameEn: string;
  icon: string;
  descriptionAr: string;
  commonComplaints: string[];
  examSections: string[];
  defaultLabs: string[];
  aiSystemPromptHint: string;
}

export const SPECIALTIES_CONFIG: Record<SpecialtyKey, SpecialtyConfig> = {
  general: {
    id: 'general',
    nameAr: 'الطب العام وطب الأسرة',
    nameEn: 'General & Family Medicine',
    icon: 'Stethoscope',
    descriptionAr: 'الفحص السريري الشامل ومتابعة الحالات الحادة والمزمنة',
    commonComplaints: ['حمى', 'سعال', 'إرهاق عام', 'صداع', 'آلام بطن'],
    examSections: ['العلامات الحيوية', 'الفحص العام', 'الجهاز التنفسي', 'القلب والأوعية', 'البطن'],
    defaultLabs: ['CBC', 'CRP', 'FBS', 'Urinalysis'],
    aiSystemPromptHint: 'Focus on primary care triage, red-flag exclusion, and comprehensive SOAP structure.',
  },
  internal_medicine: {
    id: 'internal_medicine',
    nameAr: 'الطب الباطني',
    nameEn: 'Internal Medicine',
    icon: 'Activity',
    descriptionAr: 'تشخيص وعلاج أمراض البالغين والأمراض المزمنة المعقدة',
    commonComplaints: ['ارتفاع ضغط الدم', 'السكري', 'ضيق التنفس', 'آلام الصدر', 'اضطرابات الهضم'],
    examSections: ['العلامات الحيوية', 'القلب', 'الصدر', 'البطن', 'الأطراف'],
    defaultLabs: ['CBC', 'CMP', 'HbA1c', 'Lipid Profile', 'TSH', 'ECG'],
    aiSystemPromptHint: 'Emphasize systemic review, chronic disease staging, and medication interactions.',
  },
  pediatrics: {
    id: 'pediatrics',
    nameAr: 'طب الأطفال',
    nameEn: 'Pediatrics',
    icon: 'Baby',
    descriptionAr: 'رعاية الرضع والأطفال والمراهقين وحساب الجرعات حسب الوزن',
    commonComplaints: ['ارتفاع الحرارة', 'التهاب الحلق', 'إسهال وقيء', 'طفح جلدي', 'سعال'],
    examSections: ['الوزن والطول ومحيط الرأس', 'الحرارة', 'الأذن والأنف والحنجرة', 'الصدر', 'البطن'],
    defaultLabs: ['CBC', 'CRP', 'Stool Analysis', 'Rapid Strep Test'],
    aiSystemPromptHint: 'Always highlight weight-based pediatric dosing (mg/kg), hydration status, and growth parameters.',
  },
  cardiology: {
    id: 'cardiology',
    nameAr: 'أمراض القلب والأوعية الدموية',
    nameEn: 'Cardiology',
    icon: 'HeartPulse',
    descriptionAr: 'تقييم وعلاج أمراض القلب، الضغط، واضطرابات النظم',
    commonComplaints: ['ألم صدري', 'خفقان', 'ضيق نفس جهدي', 'وذمة في الساقين', 'دوخة'],
    examSections: ['ضغط الدم والنبض', 'أصوات القلب والنفخات', 'الضغط الوريدي الوداجي', 'الرئتان', 'الأطراف السفلية'],
    defaultLabs: ['ECG', 'Echocardiography', 'Troponin', 'BNP', 'Lipid Profile'],
    aiSystemPromptHint: 'Prioritize ischemic risk stratification, NYHA functional class, and hemodynamic stability.',
  },
  dermatology: {
    id: 'dermatology',
    nameAr: 'الأمراض الجلدية والتجميل',
    nameEn: 'Dermatology',
    icon: 'Sparkles',
    descriptionAr: 'تشخيص الآفات الجلدية، الحساسية، والعلاجات الموضعية والجهازية',
    commonComplaints: ['طفح جلدي', 'حكة', 'حب الشباب', 'تساقط الشعر', 'تصبغات'],
    examSections: ['توزيع الآفة', 'الشكل واللون والحواف', 'الأغشية المخاطية', 'الأظافر والشعر'],
    defaultLabs: ['KOH Prep', 'IgE', 'CBC', 'Skin Biopsy (if indicated)'],
    aiSystemPromptHint: 'Describe lesion morphology precisely (macule, papule, plaque, distribution) and topical vehicle.',
  },
  orthopedics: {
    id: 'orthopedics',
    nameAr: 'جراحة العظام والمفاصل',
    nameEn: 'Orthopedics',
    icon: 'Bone',
    descriptionAr: 'إصابات الجهاز العضلي الهيكلي، الكسور، وآلام المفاصل والعمود الفقري',
    commonComplaints: ['ألم أسفل الظهر', 'ألم الركبة', 'إصابة رياضية', 'تورم مفصل', 'تنميل الأطراف'],
    examSections: ['المعاينة والتورم', 'الجس والألم الموضعي', 'مدى الحركة (ROM)', 'الفحص العصبي الوعائي'],
    defaultLabs: ['X-Ray', 'MRI', 'DEXA Scan', 'Uric Acid', 'Vitamin D'],
    aiSystemPromptHint: 'Document laterality (left/right), range of motion, special orthopedic tests, and neurovascular status.',
  },
  obgyn: {
    id: 'obgyn',
    nameAr: 'النسائية والتوليد',
    nameEn: 'Obstetrics & Gynecology',
    icon: 'Heart',
    descriptionAr: 'متابعة الحمل، الصحة الإنجابية، واضطرابات الدورة الشهرية',
    commonComplaints: ['متابعة حمل', 'اضطراب الدورة', 'آلام الحوض', 'إفرازات مهبلية'],
    examSections: ['آخر دورة شهرية (LMP)', 'العمر الحملي', 'الفحص البطني والحوضي', 'السونار'],
    defaultLabs: ['Beta-hCG', 'Pelvic/Obstetric Ultrasound', 'CBC', 'Urinalysis', 'TSH'],
    aiSystemPromptHint: 'Include G/P/A parity, LMP, gestational age, and pregnancy safety category for all prescriptions.',
  },
  ent: {
    id: 'ent',
    nameAr: 'الأنف والأذن والحنجرة',
    nameEn: 'ENT / Otolaryngology',
    icon: 'Ear',
    descriptionAr: 'أمراض الأذن، الجيوب الأنفية، اللوزتين، والحنجرة',
    commonComplaints: ['ألم أذن', 'انسداد أنف', 'التهاب لوزتين', 'بحة صوت', 'دوار'],
    examSections: ['منظار الأذن', 'تنظير الأنف والجيوب', 'البلعوم واللوزتين', 'العقد اللمفاوية الرقبية'],
    defaultLabs: ['Audiometry', 'Tympanometry', 'Sinus CT', 'Throat Swab'],
    aiSystemPromptHint: 'Specify laterality for ear/sinus findings and clearly note tympanic membrane appearance.',
  },
  ophthalmology: {
    id: 'ophthalmology',
    nameAr: 'طب وجراحة العيون',
    nameEn: 'Ophthalmology',
    icon: 'Eye',
    descriptionAr: 'فحص حدة الإبصار، ضغط العين، وأمراض القرنية والشبكية',
    commonComplaints: ['ضعف نظر', 'احمرار العين', 'جفاف وحكة', 'ألم عيني', 'رؤية ضبابية'],
    examSections: ['حدة الإبصار (OD/OS)', 'ضغط العين (IOP)', 'المصباح الشقي', 'قاع العين'],
    defaultLabs: ['Slit-Lamp Exam', 'Tonometry', 'OCT', 'Visual Field'],
    aiSystemPromptHint: 'Always separate right eye (OD) and left eye (OS) findings and clarify eye drop frequencies.',
  },
  neurology: {
    id: 'neurology',
    nameAr: 'الأمراض العصبية',
    nameEn: 'Neurology',
    icon: 'Brain',
    descriptionAr: 'تشخيص الصداع، الصرع، اعتلال الأعصاب، والجلطات الدماغية',
    commonComplaints: ['صداع نصفي', 'دوار', 'نوبات تشنج', 'خدر وضعف أطراف', 'اضطراب ذاكرة'],
    examSections: ['الحالة الذهنية', 'الأعصاب القحفية', 'القوة العضلية', 'المنعكسات', 'التوازن والمشية'],
    defaultLabs: ['Brain MRI', 'EEG', 'EMG/NCS', 'Vitamin B12'],
    aiSystemPromptHint: 'Structure neurological exam systematically: mental status, cranial nerves, motor, sensory, reflexes, gait.',
  },
  dentistry: {
    id: 'dentistry',
    nameAr: 'طب الأسنان',
    nameEn: 'Dentistry',
    icon: 'Smile',
    descriptionAr: 'علاج الجذور، الحشوات، اللثة، وجراحة الفم والأسنان',
    commonComplaints: ['ألم سن حاد', 'حساسية بارد وساخن', 'نزيف لثة', 'خراج سني'],
    examSections: ['رقم السن (FDI/Universal)', 'القرع والجس', 'حالة اللثة', 'الأشعة السنية'],
    defaultLabs: ['Periapical X-Ray', 'OPG Panorama', 'CBCT'],
    aiSystemPromptHint: 'Identify exact tooth numbering, pulp vitality, and antibiotic/analgesic regimen.',
  },
};

export const SPECIALTIES_LIST: SpecialtyConfig[] = Object.values(SPECIALTIES_CONFIG);

export function getSpecialtyConfig(key?: string | null): SpecialtyConfig {
  if (key && key in SPECIALTIES_CONFIG) {
    return SPECIALTIES_CONFIG[key as SpecialtyKey];
  }
  return SPECIALTIES_CONFIG.general;
}
