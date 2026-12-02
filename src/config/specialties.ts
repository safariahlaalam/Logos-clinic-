import { SpecialtyId } from '@/types/logos';

export interface SpecialtyMedicationTemplate {
  drugName: string;
  genericName: string;
  dosage: string;
  frequency: string;
  duration: string;
  instructions: string;
}

export interface SpecialtyProcedureTemplate {
  name: string;
  code: string;
  fee: number;
}

export interface SpecialtyDiagnosticTemplate {
  type: 'lab' | 'imaging' | 'other';
  name: string;
  urgency: 'routine' | 'urgent' | 'stat';
}

export interface SmartAutocompleteItem {
  id: string;
  value: string;
  category?: string;
}

export interface SpecialtyConfig {
  id: SpecialtyId;
  nameAr: string;
  nameEn: string;
  icon: string;
  accentColor: string;
  descriptionAr: string;
  commonComplaints: string[];
  chiefComplaintsTemplates: string[];
  diagnosisTemplates: string[];
  examSections: string[];
  defaultLabs: string[];
  commonMedications: SpecialtyMedicationTemplate[];
  proceduresTemplates: SpecialtyProcedureTemplate[];
  commonDiagnostics: SpecialtyDiagnosticTemplate[];
  enablePediatricsTools: boolean;
  primary3DModel:
    | 'full_body'
    | 'dental'
    | 'heart'
    | 'brain'
    | 'skeleton'
    | 'eye'
    | 'ent'
    | 'skin'
    | 'pelvis';
  enableBeforeAfterGallery: boolean;
  aiSystemPromptHint: string;
}

export const SPECIALTIES_CONFIG: Record<string, SpecialtyConfig> = {
  internal_medicine: {
    id: 'internal_medicine' as SpecialtyId,
    nameAr: 'الطب الباطني',
    nameEn: 'Internal Medicine',
    icon: 'Activity',
    accentColor: '#0d9488',
    descriptionAr: 'تشخيص وعلاج أمراض البالغين والأمراض المزمنة المعقدة',
    commonComplaints: ['ارتفاع ضغط الدم', 'السكري', 'ألم شرسوفي', 'ضيق التنفس', 'إرهاق عام'],
    chiefComplaintsTemplates: [
      'ارتفاع غير منتظم في ضغط الدم مع صداع صباحي',
      'متابعة داء السكري من النوع الثاني وتقييم التراكمي',
      'ألم وحرقة في رأس المعدة (Epigastric pain) منذ عدة أيام',
      'ضيق تنفس جهدي مع خفقان متقطع',
      'إرهاق عام وفقدان شهية مع دوخة',
    ],
    diagnosisTemplates: [
      'Essential Hypertension (I10)',
      'Type 2 Diabetes Mellitus (E11)',
      'Acute Gastritis / GERD (K29.7)',
      'Iron Deficiency Anemia (D50.9)',
      'Dyslipidemia (E78.5)',
    ],
    examSections: ['العلامات الحيوية', 'القلب', 'الصدر', 'البطن', 'الأطراف'],
    defaultLabs: ['CBC', 'CMP', 'HbA1c', 'Lipid Profile', 'TSH', 'ECG'],
    commonMedications: [
      {
        drugName: 'Omeprazole 20mg Cap',
        genericName: 'Omeprazole',
        dosage: '20mg',
        frequency: 'مرتين يومياً قبل الطعام',
        duration: '14 يوم',
        instructions: 'قبل الإفطار والعشاء بـ 30 دقيقة',
      },
      {
        drugName: 'Glucophage XR 500mg',
        genericName: 'Metformin',
        dosage: '500mg',
        frequency: 'مرة واحدة مساءً',
        duration: '30 يوم',
        instructions: 'بعد وجبة العشاء',
      },
      {
        drugName: 'Concor 5mg Tab',
        genericName: 'Bisoprolol',
        dosage: '5mg',
        frequency: 'مرة واحدة صباحاً',
        duration: '30 يوم',
        instructions: 'صباحاً بانتظام',
      },
      {
        drugName: 'Panadol 500mg Tab',
        genericName: 'Paracetamol',
        dosage: '500mg',
        frequency: 'عند الحاجة (كل 8 ساعات)',
        duration: '5 أيام',
        instructions: 'عند الألم أو الحرارة',
      },
    ],
    proceduresTemplates: [
      { name: 'تخطيط القلب الكهربائي (12-Lead ECG)', code: 'PROC-ECG', fee: 15000 },
      { name: 'قياس سكر الدم الفوري (RBS)', code: 'PROC-RBS', fee: 5000 },
      { name: 'جلسة تبخير رذاذي (Nebulizer)', code: 'PROC-NEB', fee: 10000 },
    ],
    commonDiagnostics: [
      { type: 'lab', name: 'CBC + ESR', urgency: 'routine' },
      { type: 'lab', name: 'HbA1c + Fasting Blood Sugar', urgency: 'routine' },
      { type: 'lab', name: 'Renal & Liver Function (RFT / LFT)', urgency: 'routine' },
      { type: 'imaging', name: 'Abdominal Ultrasound', urgency: 'routine' },
    ],
    enablePediatricsTools: false,
    primary3DModel: 'full_body',
    enableBeforeAfterGallery: false,
    aiSystemPromptHint: 'Emphasize systemic review, chronic disease staging, and medication interactions.',
  },
  general: {
    id: 'general' as SpecialtyId,
    nameAr: 'الطب العام وطب الأسرة',
    nameEn: 'General & Family Medicine',
    icon: 'Stethoscope',
    accentColor: '#0284c7',
    descriptionAr: 'الفحص السريري الشامل ومتابعة الحالات الحادة والمزمنة',
    commonComplaints: ['حمى', 'سعال', 'التهاب حلق', 'صداع', 'آلام بطن'],
    chiefComplaintsTemplates: [
      'ارتفاع في درجة الحرارة مع قشعريرة وآلام جسم عامة',
      'سعال جاف مع احتقان في البلعوم منذ 3 أيام',
      'صداع توتري متكرر مع إجهاد',
      'مغص بطني حاد مع غثيان',
    ],
    diagnosisTemplates: [
      'Acute Upper Respiratory Tract Infection (J06.9)',
      'Acute Viral Gastroenteritis (A08.4)',
      'Tension-Type Headache (G44.2)',
      'Urinary Tract Infection (N39.0)',
    ],
    examSections: ['العلامات الحيوية', 'الفحص العام', 'الجهاز التنفسي', 'القلب', 'البطن'],
    defaultLabs: ['CBC', 'CRP', 'FBS', 'Urinalysis'],
    commonMedications: [
      {
        drugName: 'Paracetamol 500mg Tab',
        genericName: 'Paracetamol',
        dosage: '500mg',
        frequency: 'كل 8 ساعات',
        duration: '5 أيام',
        instructions: 'بعد الطعام',
      },
      {
        drugName: 'Azithromycin 500mg Tab',
        genericName: 'Azithromycin',
        dosage: '500mg',
        frequency: 'مرة يومياً',
        duration: '3 أيام',
        instructions: 'قبل الطعام بساعة أو بعده بساعتين',
      },
      {
        drugName: 'Cetirizine 10mg Tab',
        genericName: 'Cetirizine',
        dosage: '10mg',
        frequency: 'مرة واحدة ليلاً',
        duration: '7 أيام',
        instructions: 'قبل النوم',
      },
    ],
    proceduresTemplates: [
      { name: 'فحص العلامات الحيوية الشامل', code: 'PROC-VIT', fee: 5000 },
      { name: 'تضميد وعناية بالجروح', code: 'PROC-DRS', fee: 15000 },
    ],
    commonDiagnostics: [
      { type: 'lab', name: 'Complete Blood Count (CBC)', urgency: 'routine' },
      { type: 'lab', name: 'General Urine Examination (GUE)', urgency: 'routine' },
      { type: 'lab', name: 'C-Reactive Protein (CRP)', urgency: 'routine' },
    ],
    enablePediatricsTools: false,
    primary3DModel: 'full_body',
    enableBeforeAfterGallery: false,
    aiSystemPromptHint: 'Focus on primary care triage, red-flag exclusion, and comprehensive clinical structure.',
  },
  pediatrics: {
    id: 'pediatrics' as SpecialtyId,
    nameAr: 'طب الأطفال وحديثي الولادة',
    nameEn: 'Pediatrics',
    icon: 'Baby',
    accentColor: '#059669',
    descriptionAr: 'رعاية الرضع والأطفال والمراهقين وحساب الجرعات حسب الوزن',
    commonComplaints: ['ارتفاع الحرارة', 'التهاب الحلق', 'إسهال وقيء', 'طفح جلدي', 'سعال'],
    chiefComplaintsTemplates: [
      'ارتفاع في درجة حرارة الطفل منذ 24 ساعة مع ضعف الرضاعة',
      'سعال مع صفير في الصدر وصعوبة تنفس خفيفة',
      'إسهال متكرر وقيء مع تقييم حالة الجفاف',
      'متابعة النمو والتغذية واللقاحات الدورية',
    ],
    diagnosisTemplates: [
      'Acute Tonsillopharyngitis (J03.9)',
      'Acute Bronchiolitis (J21.9)',
      'Acute Pediatric Gastroenteritis (A09)',
      'Acute Otitis Media (H66.9)',
    ],
    examSections: ['الوزن والطول ومحيط الرأس', 'الحرارة', 'الأذن والأنف والحنجرة', 'الصدر', 'البطن'],
    defaultLabs: ['CBC', 'CRP', 'Stool Analysis', 'Urinalysis'],
    commonMedications: [
      {
        drugName: 'Adol Syrup 120mg/5mL',
        genericName: 'Paracetamol',
        dosage: '15mg/kg',
        frequency: 'كل 6-8 ساعات عند الحرارة',
        duration: '5 أيام',
        instructions: 'حسب وزن الطفل',
      },
      {
        drugName: 'Zinnat Susp 125mg/5mL',
        genericName: 'Cefuroxime',
        dosage: '15mg/kg/dose',
        frequency: 'مرتين يومياً',
        duration: '7 أيام',
        instructions: 'بعد الرضاعة أو الطعام',
      },
      {
        drugName: 'ORS Rehydration Sachet',
        genericName: 'Oral Rehydration Salts',
        dosage: '1 كيس في 200 مل ماء',
        frequency: 'بعد كل إسهال',
        duration: '3 أيام',
        instructions: 'يعطى ببطء بالملعقة',
      },
    ],
    proceduresTemplates: [
      { name: 'جلسة تبخير للأطفال (Pediatric Nebulizer)', code: 'PED-NEB', fee: 10000 },
      { name: 'تقييم مخططات النمو (WHO Growth Chart)', code: 'PED-GRW', fee: 10000 },
    ],
    commonDiagnostics: [
      { type: 'lab', name: 'CBC + CRP', urgency: 'routine' },
      { type: 'lab', name: 'General Stool Examination (GSE)', urgency: 'routine' },
      { type: 'lab', name: 'General Urine Examination (GUE)', urgency: 'routine' },
    ],
    enablePediatricsTools: true,
    primary3DModel: 'full_body',
    enableBeforeAfterGallery: false,
    aiSystemPromptHint: 'Always highlight weight-based pediatric dosing (mg/kg), hydration status, and growth parameters.',
  },
  cardiology: {
    id: 'cardiology' as SpecialtyId,
    nameAr: 'أمراض القلب والأوعية الدموية',
    nameEn: 'Cardiology',
    icon: 'HeartPulse',
    accentColor: '#e11d48',
    descriptionAr: 'تقييم وعلاج أمراض القلب، الضغط، واضطرابات النظم',
    commonComplaints: ['ألم صدري', 'خفقان', 'ضيق نفس جهدي', 'وذمة في الساقين'],
    chiefComplaintsTemplates: [
      'ألم صدري ضاغط خلف القص يزداد مع الجهد',
      'خفقان متسارع مع دوخة خفيفة',
      'ضيق تنفس عند الاستلقاء وتورم الكاحلين',
    ],
    diagnosisTemplates: [
      'Stable Angina Pectoris (I20.9)',
      'Uncontrolled Essential Hypertension (I10)',
      'Atrial Fibrillation (I48.91)',
      'Chronic Heart Failure (I50.9)',
    ],
    examSections: ['ضغط الدم والنبض', 'أصوات القلب', 'الرئتان', 'الأطراف السفلية'],
    defaultLabs: ['ECG', 'Echocardiography', 'Troponin', 'Lipid Profile'],
    commonMedications: [
      {
        drugName: 'Aspirin Protect 100mg',
        genericName: 'Acetylsalicylic Acid',
        dosage: '100mg',
        frequency: 'مرة واحدة يومياً',
        duration: 'مستمر',
        instructions: 'بعد الغداء',
      },
      {
        drugName: 'Lipitor 20mg Tab',
        genericName: 'Atorvastatin',
        dosage: '20mg',
        frequency: 'مرة واحدة ليلاً',
        duration: 'مستمر',
        instructions: 'مساءً',
      },
    ],
    proceduresTemplates: [
      { name: 'تخطيط القلب الكهربائي (ECG)', code: 'CRD-ECG', fee: 15000 },
      { name: 'فحص الإيكو للقلب (Echocardiography)', code: 'CRD-ECHO', fee: 45000 },
    ],
    commonDiagnostics: [
      { type: 'other', name: '12-Lead ECG + Echocardiography', urgency: 'urgent' },
      { type: 'lab', name: 'Lipid Profile + Troponin I', urgency: 'urgent' },
    ],
    enablePediatricsTools: false,
    primary3DModel: 'heart',
    enableBeforeAfterGallery: false,
    aiSystemPromptHint: 'Prioritize ischemic risk stratification, NYHA functional class, and hemodynamic stability.',
  },
  dermatology: {
    id: 'dermatology' as SpecialtyId,
    nameAr: 'الأمراض الجلدية والتجميل',
    nameEn: 'Dermatology',
    icon: 'Sparkles',
    accentColor: '#db2777',
    descriptionAr: 'تشخيص الآفات الجلدية، الحساسية، والعلاجات الموضعية والتجميلية',
    commonComplaints: ['حب الشباب', 'طفح جلدي وحكة', 'تساقط الشعر', 'تصبغات'],
    chiefComplaintsTemplates: [
      'حب شباب التهابي في الوجه وأعلى الظهر',
      'طفح جلدي حاك وجفاف في الجلد (أكزيما)',
      'تساقط شعر منتشر وضعف البصيلات',
    ],
    diagnosisTemplates: [
      'Acne Vulgaris (L70.0)',
      'Atopic Dermatitis / Eczema (L20.9)',
      'Telogen Effluvium (L65.0)',
      'Melasma (L81.1)',
    ],
    examSections: ['توزيع الآفة', 'الشكل واللون', 'الأظافر والشعر'],
    defaultLabs: ['CBC', 'Ferritin', 'Vitamin D', 'TSH'],
    commonMedications: [
      {
        drugName: 'Differin Gel 0.1%',
        genericName: 'Adapalene',
        dosage: 'مسحة خفيفة',
        frequency: 'مرة واحدة ليلاً',
        duration: '30 يوم',
        instructions: 'على بشرة جافة ليلاً مع واقي شمس نهاراً',
      },
      {
        drugName: 'Elocom Cream 0.1%',
        genericName: 'Mometasone',
        dosage: 'طبقة رقيقة',
        frequency: 'مرة واحدة يومياً',
        duration: '7 أيام',
        instructions: 'على موضع التحسس فقط',
      },
    ],
    proceduresTemplates: [
      { name: 'جلسة ميزوثيرابي / بلازما PRP', code: 'DRM-PRP', fee: 75000 },
      { name: 'كي بارد للثآليل (Cryotherapy)', code: 'DRM-CRY', fee: 35000 },
    ],
    commonDiagnostics: [
      { type: 'lab', name: 'CBC + Serum Ferritin + Vitamin D3', urgency: 'routine' },
    ],
    enablePediatricsTools: false,
    primary3DModel: 'skin',
    enableBeforeAfterGallery: true,
    aiSystemPromptHint: 'Describe lesion morphology precisely and specify topical application instructions.',
  },
  orthopedics: {
    id: 'orthopedics' as SpecialtyId,
    nameAr: 'جراحة العظام والمفاصل',
    nameEn: 'Orthopedics',
    icon: 'Bone',
    accentColor: '#d97706',
    descriptionAr: 'إصابات الجهاز العضلي الهيكلي، الكسور، وآلام المفاصل والعمود الفقري',
    commonComplaints: ['ألم أسفل الظهر', 'ألم الركبة', 'إصابة رياضية', 'تورم مفصل'],
    chiefComplaintsTemplates: [
      'ألم أسفل الظهر يمتد إلى الساق (عرق النسا)',
      'ألم وتيبس في مفصل الركبة يزداد عند صعود الدرج',
      'التواء الكاحل بعد إصابة رياضية',
    ],
    diagnosisTemplates: [
      'Lumbar Disc Herniation with Sciatica (M51.1)',
      'Primary Osteoarthritis of Knee (M17.1)',
      'Ankle Sprain (S93.4)',
    ],
    examSections: ['المعاينة والتورم', 'مدى الحركة (ROM)', 'الفحص العصبي الوعائي'],
    defaultLabs: ['X-Ray', 'MRI', 'Uric Acid', 'Vitamin D'],
    commonMedications: [
      {
        drugName: 'Arcoxia 90mg Tab',
        genericName: 'Etoricoxib',
        dosage: '90mg',
        frequency: 'مرة واحدة يومياً',
        duration: '7 أيام',
        instructions: 'بعد وجبة الطعام',
      },
      {
        drugName: 'Myogesic Tab',
        genericName: 'Orphenadrine + Paracetamol',
        dosage: '1 قرص',
        frequency: 'مرتين يومياً',
        duration: '7 أيام',
        instructions: 'بعد الطعام',
      },
    ],
    proceduresTemplates: [
      { name: 'حقن مفصلي موضعي', code: 'ORT-INJ', fee: 50000 },
      { name: 'تجبير أو تثبيت طرف', code: 'ORT-SPL', fee: 35000 },
    ],
    commonDiagnostics: [
      { type: 'imaging', name: 'X-Ray AP & Lateral View', urgency: 'routine' },
      { type: 'imaging', name: 'MRI Spine / Joint', urgency: 'routine' },
    ],
    enablePediatricsTools: false,
    primary3DModel: 'skeleton',
    enableBeforeAfterGallery: false,
    aiSystemPromptHint: 'Document laterality (left/right), range of motion, and neurovascular status.',
  },
  dentistry: {
    id: 'dentistry' as SpecialtyId,
    nameAr: 'طب وجراحة الأسنان',
    nameEn: 'Dentistry',
    icon: 'Smile',
    accentColor: '#0891b2',
    descriptionAr: 'علاج الجذور، الحشوات، اللثة، وجراحة الفم والأسنان',
    commonComplaints: ['ألم سن حاد', 'حساسية بارد وساخن', 'نزيف لثة', 'خراج سني'],
    chiefComplaintsTemplates: [
      'ألم نابض حاد في الضرس يزداد ليلاً وعند المضغ',
      'حساسية شديدة للمشروبات الباردة والساخنة',
      'تورم في اللثة وخراج حول الضرس السفلي',
    ],
    diagnosisTemplates: [
      'Irreversible Pulpitis (K04.02)',
      'Periapical Abscess without Sinus (K04.7)',
      'Chronic Gingivitis (K05.1)',
    ],
    examSections: ['رقم السن', 'القرع والجس', 'حالة اللثة', 'الأشعة السنية'],
    defaultLabs: ['Periapical X-Ray', 'OPG Panorama'],
    commonMedications: [
      {
        drugName: 'Augmentin 625mg Tab',
        genericName: 'Amoxicillin + Clavulanate',
        dosage: '625mg',
        frequency: 'كل 8 ساعات',
        duration: '5 أيام',
        instructions: 'بعد الطعام',
      },
      {
        drugName: 'Brufen 400mg Tab',
        genericName: 'Ibuprofen',
        dosage: '400mg',
        frequency: 'عند الألم (كل 8 ساعات)',
        duration: '4 أيام',
        instructions: 'بعد الطعام',
      },
    ],
    proceduresTemplates: [
      { name: 'حشوة ضوئية تجميلية (Composite Filling)', code: 'DNT-CMP', fee: 50000 },
      { name: 'سحب عصب وحشوة جذر (Root Canal)', code: 'DNT-RCT', fee: 120000 },
      { name: 'تنظيف وتلميع الأسنان (Scaling & Polishing)', code: 'DNT-SCL', fee: 40000 },
    ],
    commonDiagnostics: [
      { type: 'imaging', name: 'Digital Periapical X-Ray', urgency: 'routine' },
      { type: 'imaging', name: 'OPG Dental Panorama', urgency: 'routine' },
    ],
    enablePediatricsTools: false,
    primary3DModel: 'dental',
    enableBeforeAfterGallery: true,
    aiSystemPromptHint: 'Identify exact tooth numbering, pulp vitality, and antibiotic/analgesic regimen.',
  },
  obgyn: {
    id: 'obgyn' as SpecialtyId,
    nameAr: 'النسائية والتوليد',
    nameEn: 'Obstetrics & Gynecology',
    icon: 'Heart',
    accentColor: '#c026d3',
    descriptionAr: 'متابعة الحمل، الصحة الإنجابية، واضطرابات الدورة الشهرية',
    commonComplaints: ['متابعة حمل', 'اضطراب الدورة', 'آلام الحوض'],
    chiefComplaintsTemplates: [
      'متابعة حمل دورية وفحص نبض ونمو الجنين بالسونار',
      'تأخر وعدم انتظام الدورة الشهرية',
      'آلام أسفل البطن والحوض',
    ],
    diagnosisTemplates: [
      'Normal Pregnancy Supervision (Z34.9)',
      'Polycystic Ovarian Syndrome - PCOS (E28.2)',
      'Iron Deficiency Anemia in Pregnancy (O99.0)',
    ],
    examSections: ['آخر دورة شهرية (LMP)', 'العمر الحملي', 'السونار'],
    defaultLabs: ['Obstetric Ultrasound', 'CBC', 'Urinalysis', 'TSH'],
    commonMedications: [
      {
        drugName: 'Folic Acid 400mcg Tab',
        genericName: 'Folic Acid',
        dosage: '400mcg',
        frequency: 'مرة واحدة يومياً',
        duration: '30 يوم',
        instructions: 'صباحاً',
      },
      {
        drugName: 'Feroglobin Cap',
        genericName: 'Iron + Vitamins',
        dosage: '1 كبسولة',
        frequency: 'مرة واحدة يومياً',
        duration: '30 يوم',
        instructions: 'بعد وجبة الغداء',
      },
    ],
    proceduresTemplates: [
      { name: 'فحص سونار الحمل / الحوض (Ultrasound)', code: 'OBG-US', fee: 25000 },
    ],
    commonDiagnostics: [
      { type: 'imaging', name: 'Pelvic / Obstetric Ultrasound', urgency: 'routine' },
      { type: 'lab', name: 'CBC + GUE + Blood Group', urgency: 'routine' },
    ],
    enablePediatricsTools: false,
    primary3DModel: 'pelvis',
    enableBeforeAfterGallery: false,
    aiSystemPromptHint: 'Include parity, LMP, gestational age, and pregnancy safety category for all drugs.',
  },
  ent: {
    id: 'ent' as SpecialtyId,
    nameAr: 'الأنف والأذن والحنجرة',
    nameEn: 'ENT / Otolaryngology',
    icon: 'Ear',
    accentColor: '#4f46e5',
    descriptionAr: 'أمراض الأذن، الجيوب الأنفية، اللوزتين، والحنجرة',
    commonComplaints: ['ألم أذن', 'انسداد أنف', 'التهاب لوزتين', 'دوار'],
    chiefComplaintsTemplates: [
      'ألم حاد في الأذن اليمنى مع ضعف سمع مؤقت',
      'انسداد أنفي مزمن وصداع جبهي (التهاب جيوب)',
      'التهاب لوزتين قيحي وصعوبة بلع',
    ],
    diagnosisTemplates: [
      'Acute Suppurative Otitis Media (H66.0)',
      'Acute Maxillary Sinusitis (J01.0)',
      'Allergic Rhinitis (J30.4)',
    ],
    examSections: ['منظار الأذن', 'تنظير الأنف', 'البلعوم واللوزتين'],
    defaultLabs: ['Audiometry', 'Sinus CT'],
    commonMedications: [
      {
        drugName: 'Nasonex Nasal Spray',
        genericName: 'Mometasone Furoate',
        dosage: 'بختان في كل فتحة أنف',
        frequency: 'مرة واحدة يومياً',
        duration: '14 يوم',
        instructions: 'بعد تنظيف الأنف',
      },
    ],
    proceduresTemplates: [
      { name: 'غسل وتنظيف الأذن (Ear Irrigation)', code: 'ENT-IRR', fee: 20000 },
    ],
    commonDiagnostics: [
      { type: 'other', name: 'Pure Tone Audiometry (PTA)', urgency: 'routine' },
    ],
    enablePediatricsTools: false,
    primary3DModel: 'ent',
    enableBeforeAfterGallery: false,
    aiSystemPromptHint: 'Specify laterality for ear/sinus findings and tympanic membrane status.',
  },
  ophthalmology: {
    id: 'ophthalmology' as SpecialtyId,
    nameAr: 'طب وجراحة العيون',
    nameEn: 'Ophthalmology',
    icon: 'Eye',
    accentColor: '#2563eb',
    descriptionAr: 'فحص حدة الإبصار، ضغط العين، وأمراض القرنية والشبكية',
    commonComplaints: ['ضعف نظر', 'احمرار العين', 'جفاف وحكة', 'رؤية ضبابية'],
    chiefComplaintsTemplates: [
      'جفاف وحرقة في العينين مع إجهاد بصري',
      'احمرار وإفرازات في العين منذ يومين',
      'فحص حدة الإبصار وضغط العين الدوري',
    ],
    diagnosisTemplates: [
      'Dry Eye Syndrome (H04.12)',
      'Acute Bacterial Conjunctivitis (H10.3)',
      'Refractive Error - Myopia (H52.1)',
    ],
    examSections: ['حدة الإبصار (OD/OS)', 'ضغط العين (IOP)', 'المصباح الشقي'],
    defaultLabs: ['Slit-Lamp Exam', 'Tonometry'],
    commonMedications: [
      {
        drugName: 'Systane Ultra Eye Drops',
        genericName: 'Polyethylene Glycol',
        dosage: 'قطرة واحدة',
        frequency: '4 مرات يومياً',
        duration: '30 يوم',
        instructions: 'في كلتا العينين',
      },
    ],
    proceduresTemplates: [
      { name: 'فحص المصباح الشقي وقياس ضغط العين', code: 'OPH-IOP', fee: 25000 },
    ],
    commonDiagnostics: [
      { type: 'other', name: 'OCT Macula & Optic Nerve', urgency: 'routine' },
    ],
    enablePediatricsTools: false,
    primary3DModel: 'eye',
    enableBeforeAfterGallery: false,
    aiSystemPromptHint: 'Separate right eye (OD) and left eye (OS) findings clearly.',
  },
  neurology: {
    id: 'neurology' as SpecialtyId,
    nameAr: 'الأمراض العصبية',
    nameEn: 'Neurology',
    icon: 'Brain',
    accentColor: '#7c3aed',
    descriptionAr: 'تشخيص الصداع، الصرع، اعتلال الأعصاب، والجلطات الدماغية',
    commonComplaints: ['صداع نصفي', 'دوار', 'خدر وتنميل أطراف'],
    chiefComplaintsTemplates: [
      'نوبات صداع نصفي نابض مع حساسية للضوء وغثيان',
      'خدر وتنميل في اليدين والقدمين (اعتلال أعصاب محيطي)',
      'دوار وعدم توازن متكرر',
    ],
    diagnosisTemplates: [
      'Migraine without Aura (G43.0)',
      'Diabetic Peripheral Neuropathy (G63.2)',
      'Benign Paroxysmal Positional Vertigo (H81.1)',
    ],
    examSections: ['الأعصاب القحفية', 'القوة العضلية', 'المنعكسات', 'التوازن'],
    defaultLabs: ['Brain MRI', 'EEG', 'Vitamin B12'],
    commonMedications: [
      {
        drugName: 'Neurobion Tab',
        genericName: 'Vitamin B1 + B6 + B12',
        dosage: '1 قرص',
        frequency: 'مرتين يومياً',
        duration: '30 يوم',
        instructions: 'بعد الطعام',
      },
    ],
    proceduresTemplates: [
      { name: 'تخطيط الدماغ الكهربائي (EEG)', code: 'NEU-EEG', fee: 45000 },
    ],
    commonDiagnostics: [
      { type: 'imaging', name: 'Brain MRI without Contrast', urgency: 'routine' },
      { type: 'lab', name: 'Serum Vitamin B12 + TSH', urgency: 'routine' },
    ],
    enablePediatricsTools: false,
    primary3DModel: 'brain',
    enableBeforeAfterGallery: false,
    aiSystemPromptHint: 'Structure neurological exam systematically: cranial nerves, motor, sensory, reflexes, gait.',
  },
};

export const SPECIALTIES_LIST: SpecialtyConfig[] = Object.values(SPECIALTIES_CONFIG);
export const SPECIALTY_LIST: SpecialtyConfig[] = SPECIALTIES_LIST;

export function getSpecialtyConfig(key?: string | null): SpecialtyConfig {
  if (key && key in SPECIALTIES_CONFIG) {
    return SPECIALTIES_CONFIG[key];
  }
  return SPECIALTIES_CONFIG.internal_medicine;
}

export function getSpecialtyById(id?: string | null): SpecialtyConfig {
  return getSpecialtyConfig(id);
}

export function getSpecialtyNameAr(id?: string | null): string {
  return getSpecialtyConfig(id).nameAr;
}

export function getSpecialtyPromptHint(id?: string | null): string {
  return getSpecialtyConfig(id).aiSystemPromptHint;
}

export function getSmartAutocompleteItems(
  specialtyId?: string | null,
  field: 'chiefComplaint' | 'diagnosis' | string = 'chiefComplaint',
  query = '',
  limit = 8
): SmartAutocompleteItem[] {
  const config = getSpecialtyConfig(specialtyId);
  const sourceList =
    field === 'diagnosis'
      ? config.diagnosisTemplates
      : config.chiefComplaintsTemplates;

  const q = query.trim().toLowerCase();
  const filtered = q
    ? sourceList.filter((item) => item.toLowerCase().includes(q))
    : sourceList;

  return filtered.slice(0, limit).map((value, idx) => ({
    id: `${config.id}-${field}-${idx}`,
    value,
    category: field,
  }));
}
