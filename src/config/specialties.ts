// src/config/specialties.ts

export type SpecialtyCategory =
  | "internal"
  | "surgery"
  | "pediatrics"
  | "obgyn"
  | "minors"
  | "dentistry";

export type CalculatorType =
  | "egfr"
  | "pregnancy"
  | "pediatric_dose"
  | "bmi"
  | "ipss"
  | "dental_anesthesia";

export type AnatomicalWatermarkType =
  | "heart"
  | "tooth"
  | "surgery_anatomy"
  | "lungs"
  | "brain"
  | "stomach"
  | "bone"
  | "pediatrics"
  | "obgyn"
  | "eye"
  | "medical_grid";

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

export interface SpecialtyBlueprint {
  id: string;
  category: SpecialtyCategory;
  nameAr: string;
  accentHex: string;
  watermarkType?: AnatomicalWatermarkType;
  vitals: string[];
  quickLabs: string[];
  quickChips?: string[];
  calculatorType: CalculatorType;
  defaultFollowUpDays: number;
}

export const SPECIALTY_CATEGORIES: Record<SpecialtyCategory, string> = {
  internal: "1. الطب الباطني وفروعه",
  surgery: "2. الجراحة العامة وفروعها",
  pediatrics: "3. طب الأطفال وفروعه",
  obgyn: "4. النسائية والتوليد وفروعها",
  minors: "5. الاختصاصات الصغرى والدقيقة (Minors)",
  dentistry: "6. طب الأسنان واختصاصاته",
};

export const SPECIALTIES_CONFIG: Record<string, SpecialtyBlueprint> = {
  // ==========================================
  // 1. الباطنية وفروعها (Internal Medicine)
  // ==========================================
  internal_general: {
    id: "internal_general",
    category: "internal",
    nameAr: "الطب الباطني العام",
    accentHex: "#236B58",
    watermarkType: "medical_grid",
    vitals: ["الضغط (BP)", "النبض (HR)", "الحرارة", "الأكسجين (SpO2)", "السكر العشوائي"],
    quickLabs: ["CBC", "HbA1c", "Lipid Profile", "RFT (Urea/Creatinine)", "LFT", "CRP", "ESR"],
    quickChips: ["إعياء عام ووهن", "ارتفاع ضغط الدم", "متابعة السكري", "صداع ودوار", "ألم شرسوفي", "التهاب مجاري تنفسية"],
    calculatorType: "egfr",
    defaultFollowUpDays: 7,
  },
  cardiology: {
    id: "cardiology",
    category: "internal",
    nameAr: "أمراض القلب والشرايين",
    accentHex: "#2C5282",
    watermarkType: "heart",
    vitals: ["الضغط (الذراعين)", "النبض وانتظامه", "الأكسجين (SpO2)", "الوزن (kg)"],
    quickLabs: ["ECG (تخطيط قلب)", "Echocardiography", "Troponin I", "BNP", "Lipid Profile", "D-Dimer"],
    quickChips: ["ألم صدري ضاغط", "ضيق نفس جهدي", "خفقان متقطع", "وذمة طرفين سفليين", "ضبط ضغط الدم", "تخطيط قلب طبيعي (NSR)"],
    calculatorType: "egfr",
    defaultFollowUpDays: 14,
  },
  gastroenterology: {
    id: "gastroenterology",
    category: "internal",
    nameAr: "أمراض الجهاز الهضمي والكبد",
    accentHex: "#276749",
    watermarkType: "stomach",
    vitals: ["الضغط (BP)", "الوزن (kg)", "الحرارة", "النبض (HR)"],
    quickLabs: ["Abdominal Ultrasound", "OGD (ناظور معدة)", "Colonoscopy", "LFT", "H. Pylori Ag", "Amylase/Lipase"],
    quickChips: ["حموضة وارتجاع مريئي", "ألم شرسوفي", "انتفاخ وقولون عصبي", "غثيان وإقياء", "إمساك مزمن", "فحص H. Pylori إيجابي"],
    calculatorType: "bmi",
    defaultFollowUpDays: 10,
  },
  endocrinology: {
    id: "endocrinology",
    category: "internal",
    nameAr: "الغدد الصماء والسكري",
    accentHex: "#2B6CB0",
    watermarkType: "medical_grid",
    vitals: ["السكر الصائم/العشوائي", "الوزن (kg)", "الضغط (BP)", "محيط الخصر"],
    quickLabs: ["HbA1c", "FBS", "TSH / Free T3 / Free T4", "Vitamin D3", "Cortisol", "Microalbuminuria"],
    quickChips: ["ضبط سكر تراكمي", "خمول الغدة الدرقية", "فرط نشاط الدرق", "نقص فيتامين D3", "خدر وتنميل أطراف", "تعديل جرعة الإنسولين"],
    calculatorType: "bmi",
    defaultFollowUpDays: 14,
  },
  nephrology: {
    id: "nephrology",
    category: "internal",
    nameAr: "أمراض الكلى وارتفاع الضغط",
    accentHex: "#285E61",
    watermarkType: "medical_grid",
    vitals: ["الضغط (BP)", "الوزن (kg)", "كمية الإدرار", "الأكسجين (SpO2)"],
    quickLabs: ["RFT (Urea/Creatinine)", "Electrolytes (Na/K)", "GUE", "24h Urine Protein", "Renal Ultrasound", "PTH"],
    quickChips: ["قصور كلوي مزمن", "ارتفاع ضغط معنّد", "زلال في الإدرار", "التهاب مسالك بولية", "متابعة وظائف الكلى"],
    calculatorType: "egfr",
    defaultFollowUpDays: 14,
  },
  pulmonology: {
    id: "pulmonology",
    category: "internal",
    nameAr: "الأمراض الصدرية والتنفسية",
    accentHex: "#2A6976",
    watermarkType: "lungs",
    vitals: ["الأكسجين (SpO2)", "معدل التنفس (RR)", "النبض (HR)", "الحرارة"],
    quickLabs: ["Chest X-Ray", "CT Chest", "Spirometry (وظائف الرئة)", "ABG", "CBC", "Sputum Culture"],
    quickChips: ["سعال جاف مزمن", "سعال منتج للقشع", "وزيز وضيق نفس", "نوبة ربو تحسسي", "التهاب قصبات حاد"],
    calculatorType: "bmi",
    defaultFollowUpDays: 5,
  },
  neurology: {
    id: "neurology",
    category: "internal",
    nameAr: "طب الأعصاب والدماغ",
    accentHex: "#3C5A78",
    watermarkType: "brain",
    vitals: ["الضغط (BP)", "مقياس الوعي (GCS)", "فحص الحدقتين", "النبض (HR)"],
    quickLabs: ["Brain MRI", "Brain CT", "EEG (تخطيط دماغ)", "EMG / NCS", "Vitamin B12", "Carotid Doppler"],
    quickChips: ["صداع نصفي (شقيقة)", "صداع توتري", "دوار دهليزي", "اعتلال أعصاب محيطية", "آلام عرق النسا", "متابعة الصرع"],
    calculatorType: "egfr",
    defaultFollowUpDays: 14,
  },
  rheumatology: {
    id: "rheumatology",
    category: "internal",
    nameAr: "المفاصل والروماتيزم والمناعة",
    accentHex: "#31706E",
    watermarkType: "bone",
    vitals: ["مؤشر نشاط المرض (DAS28)", "مستوى الألم (1-10)", "الضغط (BP)"],
    quickLabs: ["RF", "Anti-CCP", "ANA", "ESR", "CRP", "Uric Acid", "DEXA Scan"],
    quickChips: ["تيبّس صباحي بالمفاصل", "التهاب مفاصل روماتويدي", "ارتفاع حمض اليوريك (نقرس)", "هشاشة عظام", "آلام أسفل الظهر"],
    calculatorType: "egfr",
    defaultFollowUpDays: 14,
  },
  hematology_oncology: {
    id: "hematology_oncology",
    category: "internal",
    nameAr: "أمراض الدم والأورام",
    accentHex: "#553C6E",
    watermarkType: "medical_grid",
    vitals: ["الحرارة", "النبض (HR)", "الضغط (BP)", "الوزن (kg)"],
    quickLabs: ["CBC + Blood Film", "Ferritin / Iron / TIBC", "LDH", "Coagulation Profile", "Bone Marrow Biopsy", "PET-CT"],
    quickChips: ["فقر دم بعوز الحديد", "نقص فيتامين B12", "متابعة فحص الدم الدوري", "تضخم عقد لمفاوية"],
    calculatorType: "egfr",
    defaultFollowUpDays: 7,
  },
  infectious_diseases: {
    id: "infectious_diseases",
    category: "internal",
    nameAr: "الأمراض الانتقالية والحميات",
    accentHex: "#2F6B55",
    watermarkType: "medical_grid",
    vitals: ["الحرارة", "النبض (HR)", "الضغط (BP)", "الأكسجين (SpO2)"],
    quickLabs: ["CBC", "CRP", "Procalcitonin", "Blood Culture", "Widal / Brucella", "Viral Hepatitis Screen"],
    quickChips: ["حمى غير مفسرة", "اشتباه حمى مالطية", "التهاب أمعاء حاد", "متابعة نتيجة الزرع"],
    calculatorType: "egfr",
    defaultFollowUpDays: 3,
  },

  // ==========================================
  // 2. الجراحة وفروعها (Surgery & Subspecialties)
  // ==========================================
  surgery_general: {
    id: "surgery_general",
    category: "surgery",
    nameAr: "الجراحة العامة والناظورية",
    accentHex: "#1E5F53",
    watermarkType: "surgery_anatomy",
    vitals: ["الضغط (BP)", "النبض (HR)", "الحرارة", "فحص البطن وموضع الجرح"],
    quickLabs: ["CBC", "Coagulation (PT/PTT/INR)", "Abdominal Ultrasound", "CT Abdomen", "RFT", "Blood Group"],
    quickChips: ["ألم الربع السفلي الأيمن", "حصى المرارة (Cholelithiasis)", "فتق إربي / سري", "بواسير / شرخ شرجي", "غيار ومتابعة جرح نظيف", "تهيئة لعملية ناظورية"],
    calculatorType: "bmi",
    defaultFollowUpDays: 5,
  },
  orthopedics: {
    id: "orthopedics",
    category: "surgery",
    nameAr: "جراحة العظام والكسور والمفاصل",
    accentHex: "#3B6E5C",
    watermarkType: "bone",
    vitals: ["مستوى الألم (1-10)", "التروية العصبية الطرفية", "الوزن (kg)"],
    quickLabs: ["X-Ray", "MRI", "CT Bone", "Vitamin D3", "Calcium", "Uric Acid"],
    quickChips: ["انزلاق غضروفي قطني", "سوفان مفصل الركبة", "التواء كاحل / تمزق أربطة", "متابعة جبس وكسر", "آلام الكتف والرقبة"],
    calculatorType: "bmi",
    defaultFollowUpDays: 10,
  },
  urology: {
    id: "urology",
    category: "surgery",
    nameAr: "جراحة المجاري البولية والتناسلية",
    accentHex: "#285E61",
    watermarkType: "surgery_anatomy",
    vitals: ["الضغط (BP)", "الحرارة", "مؤشر البروستات (IPSS)"],
    quickLabs: ["KUB Ultrasound", "GUE", "Urine Culture", "PSA", "RFT", "CT KUB (Native)"],
    quickChips: ["مغص كلوي حاد", "حصى الكلى / الحالب", "تضخم البروستات الحميد", "حرقة وصعوبة تبول", "التهاب مسالك متكرر"],
    calculatorType: "ipss",
    defaultFollowUpDays: 5,
  },
  neurosurgery: {
    id: "neurosurgery",
    category: "surgery",
    nameAr: "جراحة الجملة العصبية والعمود الفقري",
    accentHex: "#2D4A6E",
    watermarkType: "brain",
    vitals: ["مقياس الوعي (GCS)", "القوة العضلية (0-5)", "الضغط (BP)"],
    quickLabs: ["Spine MRI", "Brain MRI", "Brain CT", "EMG / NCS", "CBC", "Coagulation Profile"],
    quickChips: ["انزلاق غضروفي عنقي", "انزلاق غضروفي قطني", "تضيق القناة الشوكية", "متابعة ما بعد العملية", "فحص قوة الأطراف طبيعي"],
    calculatorType: "bmi",
    defaultFollowUpDays: 7,
  },
  cardiothoracic_surgery: {
    id: "cardiothoracic_surgery",
    category: "surgery",
    nameAr: "جراحة القلب والصدر والأوعية الدموية",
    accentHex: "#234E70",
    watermarkType: "heart",
    vitals: ["الضغط (BP)", "النبض المحيطي", "الأكسجين (SpO2)"],
    quickLabs: ["Chest X-Ray", "CT Angiography", "Doppler Ultrasound", "Echocardiography", "INR", "CBC"],
    quickChips: ["دوالي الساقين", "قصور تروية محيطية", "متابعة جرح الصدر", "ضبط جرعة الوارفارين (INR)"],
    calculatorType: "egfr",
    defaultFollowUpDays: 7,
  },
  plastic_surgery: {
    id: "plastic_surgery",
    category: "surgery",
    nameAr: "الجراحة التقويمية والتجميلية والحروق",
    accentHex: "#3D6B66",
    watermarkType: "surgery_anatomy",
    vitals: ["نسبة الحرق / مساحة الجرح", "الضغط (BP)", "الوزن (kg)"],
    quickLabs: ["CBC", "Coagulation Profile", "FBS", "Viral Screen", "ECG"],
    quickChips: ["ترميم جرح / ندبة", "متابعة حرق سطحي", "إزالة كيس دهني / شامة", "رفع غرز تجميلية"],
    calculatorType: "bmi",
    defaultFollowUpDays: 7,
  },
  pediatric_surgery: {
    id: "pediatric_surgery",
    category: "surgery",
    nameAr: "جراحة الأطفال وحديثي الولادة",
    accentHex: "#2B6CB0",
    watermarkType: "pediatrics",
    vitals: ["الوزن (kg)", "الحرارة", "النبض (HR)", "الأكسجين (SpO2)"],
    quickLabs: ["CBC", "Abdominal Ultrasound", "Electrolytes", "Blood Group", "Coagulation Profile"],
    quickChips: ["فتق إربي عند طفل", "خصية هاجرة", "متابعة طهور (ختان)", "ألم بطن حاد عند طفل"],
    calculatorType: "pediatric_dose",
    defaultFollowUpDays: 4,
  },
  bariatric_surgery: {
    id: "bariatric_surgery",
    category: "surgery",
    nameAr: "جراحة السمنة والجهاز الهضمي",
    accentHex: "#246A5B",
    watermarkType: "stomach",
    vitals: ["الوزن (kg)", "الطول (cm)", "مؤشر الكتلة (BMI)", "الضغط (BP)"],
    quickLabs: ["OGD (ناظور معدة)", "Abdominal Ultrasound", "HbA1c", "TSH", "Vitamin B12 / D3", "CBC"],
    quickChips: ["تقييم ما قبل قص المعدة", "متابعة الشهر الأول بعد التكميم", "متابعة الفيتامينات والبروتين"],
    calculatorType: "bmi",
    defaultFollowUpDays: 14,
  },

  // ==========================================
  // 3. طب الأطفال وفروعه (Pediatrics)
  // ==========================================
  pediatrics_general: {
    id: "pediatrics_general",
    category: "pediatrics",
    nameAr: "طب الأطفال العام",
    accentHex: "#2B6CB0",
    watermarkType: "pediatrics",
    vitals: ["الوزن (kg)", "الحرارة", "الطول (cm)", "محيط الرأس", "الأكسجين (SpO2)"],
    quickLabs: ["CBC", "CRP", "GUE", "Stool Exam", "Vitamin D3", "Serum Bilirubin"],
    quickChips: ["حمى والتهاب لوزتين", "نزلة معوية وإسهال", "سعال والتهاب قصيبات", "فحص النمو والتغذية", "نقص فيتامين D3 وكالسيوم"],
    calculatorType: "pediatric_dose",
    defaultFollowUpDays: 3,
  },
  neonatology: {
    id: "neonatology",
    category: "pediatrics",
    nameAr: "طب الخدج وحديثي الولادة",
    accentHex: "#3182CE",
    watermarkType: "pediatrics",
    vitals: ["الوزن (غرام/كغم)", "نسبة الصفراء (TSB)", "الأكسجين (SpO2)", "الحرارة"],
    quickLabs: ["Total & Direct Bilirubin", "CBC", "CRP", "Blood Group & Coombs", "RBS", "Cranial Ultrasound"],
    quickChips: ["يرقان ولادي (أبو صفار)", "مغص الرضّع وغازات", "متابعة زيادة الوزن", "فحص السرة والرضاعة"],
    calculatorType: "pediatric_dose",
    defaultFollowUpDays: 2,
  },
  pediatric_cardiology: {
    id: "pediatric_cardiology",
    category: "pediatrics",
    nameAr: "أمراض قلب الأطفال",
    accentHex: "#2C5282",
    watermarkType: "heart",
    vitals: ["الوزن (kg)", "الأكسجين (SpO2)", "النبض (HR)", "الضغط (BP)"],
    quickLabs: ["Pediatric Echocardiography", "ECG", "Chest X-Ray", "CBC", "ASO Titer"],
    quickChips: ["تقييم نفخة قلبية", "متابعة إيكو القلب", "ضيق نفس أثناء الرضاعة"],
    calculatorType: "pediatric_dose",
    defaultFollowUpDays: 14,
  },
  pediatric_neurology: {
    id: "pediatric_neurology",
    category: "pediatrics",
    nameAr: "أعصاب ونمو وتطور الأطفال",
    accentHex: "#3B5998",
    watermarkType: "brain",
    vitals: ["محيط الرأس (OFC)", "الوزن (kg)", "تقييم النمو الحركي"],
    quickLabs: ["Pediatric EEG", "Brain MRI", "Metabolic Screen", "Vitamin D3 / B12", "TSH"],
    quickChips: ["اختلاج حراري", "متابعة تخطيط الدماغ", "تأخر النطق والحركة", "صداع عند الأطفال"],
    calculatorType: "pediatric_dose",
    defaultFollowUpDays: 14,
  },
  pediatric_gastro_endo: {
    id: "pediatric_gastro_endo",
    category: "pediatrics",
    nameAr: "جهاز هضمي وغدد وسكري الأطفال",
    accentHex: "#2B7A78",
    watermarkType: "pediatrics",
    vitals: ["الوزن (kg)", "الطول (cm)", "مخطط النمو (Percentile)", "السكر"],
    quickLabs: ["Celiac Profile (tTG)", "Growth Hormone / IGF-1", "TSH", "HbA1c", "Stool Calprotectin", "Bone Age X-Ray"],
    quickChips: ["قصر القامة وتقييم النمو", "اشتباه حساسية الحنطة", "إمساك مزمن عند طفل", "ضبط سكري الأطفال"],
    calculatorType: "pediatric_dose",
    defaultFollowUpDays: 14,
  },

  // ==========================================
  // 4. النسائية والتوليد وفروعها (OB/GYN)
  // ==========================================
  obgyn_general: {
    id: "obgyn_general",
    category: "obgyn",
    nameAr: "النسائية والتوليد العام",
    accentHex: "#7A4968",
    watermarkType: "obgyn",
    vitals: ["الضغط (BP)", "الوزن (kg)", "نبض الجنين (FHR)", "نسبة الدم (Hb)"],
    quickLabs: ["Obstetric Ultrasound", "CBC", "OGTT (سكر الحمل)", "TSH", "GUE", "Ferritin"],
    quickChips: ["متابعة حمل روتينية", "نبض وحركة الجنين طبيعية", "اضطراب الدورة الشهرية", "تكيس المبايض (PCOS)", "التهابات نسائية"],
    calculatorType: "pregnancy",
    defaultFollowUpDays: 14,
  },
  ivf_infertility: {
    id: "ivf_infertility",
    category: "obgyn",
    nameAr: "العقم وأطفال الأنابيب والإخصاب",
    accentHex: "#6B46C1",
    watermarkType: "obgyn",
    vitals: ["الوزن (kg)", "الضغط (BP)", "سمك بطانة الرحم (mm)"],
    quickLabs: ["AMH", "FSH / LH / E2", "Prolactin", "TSH", "HSG (أشعة ملونة)", "Seminal Fluid Analysis"],
    quickChips: ["متابعة الإباضة بالسونار", "برنامج تنشيط المبايض", "مراجعة التحاليل الهرمونية"],
    calculatorType: "bmi",
    defaultFollowUpDays: 7,
  },
  maternal_fetal: {
    id: "maternal_fetal",
    category: "obgyn",
    nameAr: "طب الأمومة والأجنة والحمل عالي الخطورة",
    accentHex: "#804060",
    watermarkType: "obgyn",
    vitals: ["الضغط (BP)", "نبض الجنين (FHR)", "زلال الإدرار", "الوزن (kg)"],
    quickLabs: ["Anomaly Scan (4D)", "Fetal Doppler", "CBC", "LFT / RFT", "Uric Acid", "24h Urine Protein"],
    quickChips: ["ضبط ضغط الحمل", "متابعة سكر الحمل", "فحص دوبلر المشيمة", "سونار رباعي الأبعاد سليم"],
    calculatorType: "pregnancy",
    defaultFollowUpDays: 7,
  },
  gyne_oncology: {
    id: "gyne_oncology",
    category: "obgyn",
    nameAr: "الأورام النسائية وجراحة المناظير",
    accentHex: "#663A58",
    watermarkType: "obgyn",
    vitals: ["الضغط (BP)", "الوزن (kg)", "نسبة الدم (Hb)"],
    quickLabs: ["Pelvic MRI", "Transvaginal Ultrasound", "Pap Smear", "CA-125", "HE4", "Endometrial Biopsy"],
    quickChips: ["ألياف رحمية", "كيس مبيض وظيفي", "متابعة مسحة عنق الرحم"],
    calculatorType: "bmi",
    defaultFollowUpDays: 10,
  },

  // ==========================================
  // 5. الاختصاصات الصغرى والدقيقة (Minors)
  // ==========================================
  ent: {
    id: "ent",
    category: "minors",
    nameAr: "الأنف والأذن والحنجرة (ENT)",
    accentHex: "#2F6B62",
    watermarkType: "medical_grid",
    vitals: ["الحرارة", "الضغط (BP)", "فحص السمع والمنظار"],
    quickLabs: ["Pure Tone Audiogram", "Tympanometry", "CT Sinuses", "CBC", "ASO Titer"],
    quickChips: ["التهاب الأذن الوسطى الحاد", "التهاب جيوب أنفية تحسسي", "التهاب بلعوم ولوزتين", "طنين ودوار", "تنظيف شمع الأذن"],
    calculatorType: "pediatric_dose",
    defaultFollowUpDays: 4,
  },
  ophthalmology: {
    id: "ophthalmology",
    category: "minors",
    nameAr: "طب وجراحة العيون",
    accentHex: "#2B5B6C",
    watermarkType: "eye",
    vitals: ["حدة الإبصار (VA)", "ضغط العين (IOP)", "انكسار العين"],
    quickLabs: ["OCT", "Visual Field", "Fundoscopy", "Pentacam", "HbA1c", "FBS"],
    quickChips: ["جفاف العين وإجهاد بصري", "التهاب ملتحمة تحسسي", "فحص قاع العين للسكري", "فحص نظارات طبية", "متابعة الساد (الماء الأبيض)"],
    calculatorType: "bmi",
    defaultFollowUpDays: 7,
  },
  dermatology: {
    id: "dermatology",
    category: "minors",
    nameAr: "الأمراض الجلدية والتجميل والليزر",
    accentHex: "#31706E",
    watermarkType: "medical_grid",
    vitals: ["نوع البشرة (Fitzpatrick)", "حساسية دوائية موضعية"],
    quickLabs: ["Hormonal Profile", "Ferritin", "Vitamin D3", "Zinc", "CBC", "LFT (قبل الروكتان)"],
    quickChips: ["حب الشباب (Acne Vulgaris)", "أكزيما والتهاب جلد تحسسي", "تساقط شعر وراثي / كربي", "تصبغات وكلف", "جلسة ليزر / نضارة"],
    calculatorType: "bmi",
    defaultFollowUpDays: 14,
  },
  psychiatry: {
    id: "psychiatry",
    category: "minors",
    nameAr: "الطب النفسي والصحة العقلية",
    accentHex: "#3D5A80",
    watermarkType: "brain",
    vitals: ["تقييم المزاج والنوم", "الوزن (kg)", "الضغط والنبض"],
    quickLabs: ["TSH / Free T4", "Vitamin D3", "Vitamin B12", "CBC", "ECG (قبل بعض الأدوية)"],
    quickChips: ["قلق عام ونوبات هلع", "اضطراب اكتئابي", "أرق واضطراب النوم", "متابعة الجرعة العلاجية", "تحسن ملحوظ في المزاج"],
    calculatorType: "bmi",
    defaultFollowUpDays: 14,
  },
  family_medicine: {
    id: "family_medicine",
    category: "minors",
    nameAr: "طب الأسرة والمجتمع",
    accentHex: "#236B58",
    watermarkType: "medical_grid",
    vitals: ["الضغط (BP)", "الوزن (kg)", "السكر العشوائي", "الحرارة"],
    quickLabs: ["CBC", "HbA1c", "Lipid Profile", "GUE", "Vitamin D3", "TSH"],
    quickChips: ["فحص دوري شامل", "متابعة الضغط والسكري", "التهاب تنفسي علوي", "آلام عضلية ومفصلية"],
    calculatorType: "bmi",
    defaultFollowUpDays: 7,
  },
  emergency_medicine: {
    id: "emergency_medicine",
    category: "minors",
    nameAr: "طب الطوارئ والإصابات الحادة",
    accentHex: "#9B2C2C",
    watermarkType: "heart",
    vitals: ["الضغط (BP)", "النبض (HR)", "الأكسجين (SpO2)", "مقياس الوعي (GCS)", "السكر"],
    quickLabs: ["ECG", "Troponin I", "CBC", "ABG", "D-Dimer", "FAST Ultrasound"],
    quickChips: ["نوبة ارتفاع ضغط حادة", "مغص كلوي / بطني حاد", "ضيق نفس حاد", "جرح سطحي وتمت خياطته", "استقرار العلامات الحيوية"],
    calculatorType: "egfr",
    defaultFollowUpDays: 2,
  },
  anesthesia_pain: {
    id: "anesthesia_pain",
    category: "minors",
    nameAr: "التخدير وعلاج الألم المزمن",
    accentHex: "#2C5282",
    watermarkType: "brain",
    vitals: ["مقياس الألم (VAS 1-10)", "الضغط (BP)", "الأكسجين (SpO2)", "تقييم مجرى الهواء"],
    quickLabs: ["Spine MRI", "CBC", "Coagulation Profile", "ECG", "RFT"],
    quickChips: ["تقييم ما قبل التخدير (ASA I-II)", "آلام أسفل الظهر المزمنة", "حقن موضعي لتسكين الألم"],
    calculatorType: "egfr",
    defaultFollowUpDays: 7,
  },
  radiology_diagnostics: {
    id: "radiology_diagnostics",
    category: "minors",
    nameAr: "الأشعة التداخلية والسونار التشخيصي",
    accentHex: "#2B6CB0",
    watermarkType: "medical_grid",
    vitals: ["الضغط (BP)", "وظائف الكلى (قبل الصبغة)", "الحساسية"],
    quickLabs: ["RFT (Urea/Creatinine)", "Coagulation (PT/INR)", "CBC", "Doppler Study"],
    quickChips: ["سونار بطن وحوض طبيعي", "دوبلر أوردة وشرايين سليم", "خزعة موجهة بالسونار"],
    calculatorType: "egfr",
    defaultFollowUpDays: 7,
  },
  physical_rehab: {
    id: "physical_rehab",
    category: "minors",
    nameAr: "الطب الطبيعي والتأهيل الحركي",
    accentHex: "#2F6B55",
    watermarkType: "bone",
    vitals: ["مدى حركة المفصل (ROM)", "مستوى الألم (1-10)", "القوة العضلية"],
    quickLabs: ["MRI", "X-Ray", "EMG / NCS", "Vitamin D3", "DEXA Scan"],
    quickChips: ["جلسات علاج طبيعي للظهر", "تأهيل ما بعد رفع الجبس", "تشنج عضلي عنقي", "تحسن في مدى الحركة"],
    calculatorType: "bmi",
    defaultFollowUpDays: 10,
  },

  // ==========================================
  // 6. طب الأسنان واختصاصاته (Dentistry)
  // ==========================================
  dental_general: {
    id: "dental_general",
    category: "dentistry",
    nameAr: "طب الأسنان العام",
    accentHex: "#1D6F63",
    watermarkType: "tooth",
    vitals: ["رقم السن (FDI)", "الضغط (BP)", "حساسية البنج / الأدوية", "الأمراض المزمنة"],
    quickLabs: ["Periapical X-Ray", "OPG (بانوراما)", "Bitewing X-Ray", "RBS (فحص السكر)"],
    quickChips: ["ألم حاد عند المضغ", "تسوس عميق", "التهاب عصب حاد", "خراج سني وتورم", "تنظيف وتلميع اللثة", "حشوة ضوئية تجميلية"],
    calculatorType: "dental_anesthesia",
    defaultFollowUpDays: 3,
  },
  orthodontics: {
    id: "orthodontics",
    category: "dentistry",
    nameAr: "تقويم الأسنان والفكين",
    accentHex: "#2A6F97",
    watermarkType: "tooth",
    vitals: ["تصنيف الإطباق (Angle Class)", "خط المنتصف (Midline)", "صحة اللثة"],
    quickLabs: ["OPG (بانوراما)", "Lateral Cephalometric X-Ray", "3D Intraoral Scan", "CBCT"],
    quickChips: ["شد وتبديل الأسلاك التقويمية", "تراكب أسنان أمامية", "إطباق عميق", "متابعة المثبت (Retainer)"],
    calculatorType: "dental_anesthesia",
    defaultFollowUpDays: 28,
  },
  oral_maxillofacial: {
    id: "oral_maxillofacial",
    category: "dentistry",
    nameAr: "جراحة الفم والوجه والفكين والزراعة",
    accentHex: "#235D53",
    watermarkType: "tooth",
    vitals: ["الضغط (BP)", "السكر العشوائي", "رقم السن / موقع الزرعة", "تخثر الدم"],
    quickLabs: ["CBCT 3D", "OPG (بانوراما)", "CBC", "Coagulation (PT/INR)", "HbA1c"],
    quickChips: ["قلع جراحي لضرس العقل", "زراعة سن فورية", "التئام جرح سليم", "رفع غرز جراحية"],
    calculatorType: "dental_anesthesia",
    defaultFollowUpDays: 5,
  },
  endodontics: {
    id: "endodontics",
    category: "dentistry",
    nameAr: "علاج الجذور وحشوات العصب (Endodontics)",
    accentHex: "#266D73",
    watermarkType: "tooth",
    vitals: ["رقم السن (FDI)", "فحص حيوية العصب (Pulp Test)", "الألم عند القرع (Percussion)"],
    quickLabs: ["Digital Periapical X-Ray", "CBCT (Limited FOV)", "Apex Locator Reading"],
    quickChips: ["فتح وتنظيف القنوات الجذرية", "وضع حشوة مؤقتة", "إكمال حشوة الجذر النهائية", "ألم عند القرع على السن"],
    calculatorType: "dental_anesthesia",
    defaultFollowUpDays: 3,
  },
  prosthodontics: {
    id: "prosthodontics",
    category: "dentistry",
    nameAr: "صناعة وتركيبات الأسنان (Prosthodontics)",
    accentHex: "#2E6B62",
    watermarkType: "tooth",
    vitals: ["البعد العمودي (VDO)", "لون الأسنان (Shade)", "فحص مفصل الفك (TMJ)"],
    quickLabs: ["OPG (بانوراما)", "Digital Smile Design", "3D Scan / Impression"],
    quickChips: ["تحضير السن للتغليف", "أخذ طبعة رقمية / سيليكون", "تجربة التاج (Try-in)", "تثبيت تاج زيركون نهائي"],
    calculatorType: "dental_anesthesia",
    defaultFollowUpDays: 7,
  },
  periodontics: {
    id: "periodontics",
    category: "dentistry",
    nameAr: "أمراض وجراحة اللثة والأنسجة الداعمة",
    accentHex: "#256B5E",
    watermarkType: "tooth",
    vitals: ["عمق الجيوب اللثوية (Probing Depth)", "مؤشر النزف (BOP)", "حركة الأسنان"],
    quickLabs: ["Full Mouth Periapical", "OPG (بانوراما)", "HbA1c", "CBC"],
    quickChips: ["تجريف وتنظيف عميق (Scaling & Root Planing)", "التهاب لثة نزفي", "تحسن صحة الأنسجة اللثوية"],
    calculatorType: "dental_anesthesia",
    defaultFollowUpDays: 14,
  },
  pediatric_dentistry: {
    id: "pediatric_dentistry",
    category: "dentistry",
    nameAr: "طب أسنان الأطفال",
    accentHex: "#2B6CB0",
    watermarkType: "tooth",
    vitals: ["وزن الطفل (kg)", "الأسنان اللبنية / الدائمة", "تعاون الطفل"],
    quickLabs: ["Pediatric OPG", "Bitewing X-Ray", "Periapical X-Ray"],
    quickChips: ["بتر لبّي لسن لبني (Pulpotomy)", "تطبيق الفلورايد الوقائي", "حشوة وقائية للشقوق", "قلع سن لبني متخلخل"],
    calculatorType: "pediatric_dose",
    defaultFollowUpDays: 7,
  },
  cosmetic_dentistry: {
    id: "cosmetic_dentistry",
    category: "dentistry",
    nameAr: "تجميل الأسنان والابتسامة الرقمية",
    accentHex: "#31706E",
    watermarkType: "tooth",
    vitals: ["درجة اللون المطلوبة (Bleach Shade)", "تناسق اللثة", "الإطباق"],
    quickLabs: ["Digital Smile Photos", "OPG (بانوراما)", "3D Intraoral Scan"],
    quickChips: ["تبييض الأسنان بالليزر", "تحضير عدسات فينير", "تصميم الابتسامة الرقمية (DSD)", "تجميل حواف اللثة"],
    calculatorType: "dental_anesthesia",
    defaultFollowUpDays: 7,
  },
};

// ============================================================================
// دوال مساعدة لتوفير الاختصارات والقوالب الذكية (/Slash) والأدوية الجاهزة لكل اختصاص
// ============================================================================

export function getSpecialtyQuickChips(specialty?: SpecialtyBlueprint): string[] {
  if (specialty?.quickChips && specialty.quickChips.length > 0) {
    return specialty.quickChips;
  }
  return [
    "فحص سريري مستقر",
    "متابعة نتائج التحاليل",
    "ألم موضعي متوسط",
    "استجابة جيدة للعلاج",
  ];
}

export function getSpecialtySlashTemplates(specialty?: SpecialtyBlueprint): SlashTemplateItem[] {
  const cat = specialty?.category || "internal";

  if (cat === "dentistry") {
    return [
      {
        command: "/rct",
        label: "بروتوكول جلسة سحب العصب الأولى",
        text: "تم تخدير السن موضعياً، عزل السن، فتح الحجرة اللبية وتحديد أطوال القنوات الجذرية، غسل القنوات بمحلول التعقيم ووضع حشوة مؤقتة مع موعد لإكمال الجذر.",
      },
      {
        command: "/ext",
        label: "تعليمات ما بعد القلع الجراحي",
        text: "العض على قطعة الشاش لمدة 30 دقيقة، تجنب المضمضة القوية والتدخين والمشروبات الساخنة خلال أول 24 ساعة، والالتزام بالمسكن والمضاد الحيوي الموصوف.",
      },
      {
        command: "/fill",
        label: "حشوة ضوئية تجميلية (Composite)",
        text: "تم تنظيف التسوس بالكامل، تطبيق الحماية اللبية، وبناء السن بحشوة ضوئية تجميلية مع ضبط الإطباق والتلميع النهائي.",
      },
    ];
  }

  if (cat === "surgery") {
    return [
      {
        command: "/preop",
        label: "تعليمات التحضير قبل العملية",
        text: "صيام تام عن الطعام والشراب لمدة 8 ساعات قبل موعد العملية، إحضار كافة الفحوصات المختبرية وتخطيط القلب، وإيقاف مميعات الدم حسب التوجيه.",
      },
      {
        command: "/postop",
        label: "تعليمات الغيار ومتابعة الجرح",
        text: "الحفاظ على جفاف ونظافة الضماد، إجراء الغيار اليومي بمحلول معقم، ومراجعة العيادة لرفع الغرز في الموعد المحدد أو عند حدوث احمرار أو ارتفاع حرارة.",
      },
      {
        command: "/abd",
        label: "فحص البطن السريري",
        text: "البطن لينة، لا يوجد تصلب عضلي أو علامات التهاب بريتوني حاد، أصوات الأمعاء طبيعية.",
      },
    ];
  }

  if (specialty?.id === "cardiology") {
    return [
      {
        command: "/cardio",
        label: "فحص قلبي وتخطيط مستقر",
        text: "أصوات القلب منتظمة بدون نفخات مرضية، الرئتان صافيتان، تخطيط القلب يظهر نظماً جيبياً منتظماً (NSR) دون تبدلات إقفارية حادة.",
      },
      {
        command: "/htn",
        label: "توصيات ضبط ضغط الدم",
        text: "تقليل الملح في الطعام، قياس الضغط صباحاً ومساءً وتدوين القراءات، والالتزام بالعلاج اليومي دون انقطاع.",
      },
    ];
  }

  return [
    {
      command: "/normal",
      label: "فحص سريري عام مستقر",
      text: "المريض واعٍ ومتجاوب، العلامات الحيوية مستقرة ضمن الحدود الطبيعية، الفحص السريري العام مطمئن.",
    },
    {
      command: "/followup",
      label: "توصيات المتابعة والتحاليل",
      text: "إجراء التحاليل المطلوبة ومراجعة العيادة بالنتائج في الموعد المحدد لتقييم الاستجابة العلاجية.",
    },
  ];
}

export function getSpecialtyMedPresets(specialty?: SpecialtyBlueprint): MedPresetItem[] {
  const cat = specialty?.category || "internal";

  if (cat === "dentistry") {
    return [
      { name: "Amoxicillin + Clavulanic Acid", dosage: "1000 mg", frequency: "مرتين يومياً بعد الأكل", duration: "5 أيام" },
      { name: "Ibuprofen (Brufen)", dosage: "400 mg", frequency: "عند الألم أو مرتين بعد الأكل", duration: "4 أيام" },
      { name: "Metronidazole (Flagyl)", dosage: "500 mg", frequency: "ثلاث مرات يومياً بعد الأكل", duration: "5 أيام" },
      { name: "Chlorhexidine Mouthwash 0.12%", dosage: "مضمضة", frequency: "مرتين يومياً", duration: "7 أيام" },
    ];
  }

  if (cat === "surgery") {
    return [
      { name: "Cefuroxime (Zinnat)", dosage: "500 mg", frequency: "مرتين يومياً بعد الأكل", duration: "5 أيام" },
      { name: "Paracetamol", dosage: "1000 mg", frequency: "ثلاث مرات يومياً عند الألم", duration: "5 أيام" },
      { name: "Esomeprazole (Nexium)", dosage: "40 mg", frequency: "حبة صباحاً قبل الفطور", duration: "14 يوماً" },
    ];
  }

  if (specialty?.id === "cardiology") {
    return [
      { name: "Aspirin Enteric Coated", dosage: "100 mg", frequency: "حبة واحدة يومياً بعد الغداء", duration: "مستمر" },
      { name: "Atorvastatin", dosage: "20 mg", frequency: "حبة واحدة مساءً", duration: "مستمر" },
      { name: "Bisoprolol (Concor)", dosage: "5 mg", frequency: "حبة صباحاً", duration: "مستمر" },
    ];
  }

  return [
    { name: "Paracetamol", dosage: "500 mg", frequency: "ثلاث مرات يومياً بعد الأكل", duration: "5 أيام" },
    { name: "Esomeprazole", dosage: "40 mg", frequency: "حبة صباحاً قبل الأكل", duration: "14 يوماً" },
    { name: "Vitamin D3", dosage: "5000 IU", frequency: "حبة يومياً بعد وجبة دسمة", duration: "30 يوماً" },
  ];
}
