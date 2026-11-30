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

export interface SpecialtyBlueprint {
  id: string;
  category: SpecialtyCategory;
  nameAr: string;
  accentHex: string;
  vitals: string[];
  quickLabs: string[];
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
    vitals: ["الضغط (BP)", "النبض (HR)", "الحرارة", "الأكسجين (SpO2)", "السكر العشوائي"],
    quickLabs: ["CBC", "HbA1c", "Lipid Profile", "RFT (Urea/Creatinine)", "LFT", "CRP", "ESR"],
    calculatorType: "egfr",
    defaultFollowUpDays: 7,
  },
  cardiology: {
    id: "cardiology",
    category: "internal",
    nameAr: "أمراض القلب والشرايين",
    accentHex: "#2C5282",
    vitals: ["الضغط (الذراعين)", "النبض وانتظامه", "الأكسجين (SpO2)", "الوزن (kg)"],
    quickLabs: ["ECG (تخطيط قلب)", "Echocardiography", "Troponin I", "BNP", "Lipid Profile", "D-Dimer"],
    calculatorType: "egfr",
    defaultFollowUpDays: 14,
  },
  gastroenterology: {
    id: "gastroenterology",
    category: "internal",
    nameAr: "أمراض الجهاز الهضمي والكبد",
    accentHex: "#276749",
    vitals: ["الضغط (BP)", "الوزن (kg)", "الحرارة", "النبض (HR)"],
    quickLabs: ["Abdominal Ultrasound", "OGD (ناظور معدة)", "Colonoscopy", "LFT", "H. Pylori Ag", "Amylase/Lipase"],
    calculatorType: "bmi",
    defaultFollowUpDays: 10,
  },
  endocrinology: {
    id: "endocrinology",
    category: "internal",
    nameAr: "الغدد الصماء والسكري",
    accentHex: "#2B6CB0",
    vitals: ["السكر الصائم/العشوائي", "الوزن (kg)", "الضغط (BP)", "محيط الخصر"],
    quickLabs: ["HbA1c", "FBS", "TSH / Free T3 / Free T4", "Vitamin D3", "Cortisol", "Microalbuminuria"],
    calculatorType: "bmi",
    defaultFollowUpDays: 14,
  },
  nephrology: {
    id: "nephrology",
    category: "internal",
    nameAr: "أمراض الكلى وارتفاع الضغط",
    accentHex: "#285E61",
    vitals: ["الضغط (BP)", "الوزن (kg)", "كمية الإدرار", "الأكسجين (SpO2)"],
    quickLabs: ["RFT (Urea/Creatinine)", "Electrolytes (Na/K)", "GUE", "24h Urine Protein", "Renal Ultrasound", "PTH"],
    calculatorType: "egfr",
    defaultFollowUpDays: 14,
  },
  pulmonology: {
    id: "pulmonology",
    category: "internal",
    nameAr: "الأمراض الصدرية والتنفسية",
    accentHex: "#2A6976",
    vitals: ["الأكسجين (SpO2)", "معدل التنفس (RR)", "النبض (HR)", "الحرارة"],
    quickLabs: ["Chest X-Ray", "CT Chest", "Spirometry (وظائف الرئة)", "ABG", "CBC", "Sputum Culture"],
    calculatorType: "bmi",
    defaultFollowUpDays: 5,
  },
  neurology: {
    id: "neurology",
    category: "internal",
    nameAr: "طب الأعصاب والدماغ",
    accentHex: "#3C5A78",
    vitals: ["الضغط (BP)", "مقياس الوعي (GCS)", "فحص الحدقتين", "النبض (HR)"],
    quickLabs: ["Brain MRI", "Brain CT", "EEG (تخطيط دماغ)", "EMG / NCS", "Vitamin B12", "Carotid Doppler"],
    calculatorType: "egfr",
    defaultFollowUpDays: 14,
  },
  rheumatology: {
    id: "rheumatology",
    category: "internal",
    nameAr: "المفاصل والروماتيزم والمناعة",
    accentHex: "#31706E",
    vitals: ["مؤشر نشاط المرض (DAS28)", "مستوى الألم (1-10)", "الضغط (BP)"],
    quickLabs: ["RF", "Anti-CCP", "ANA", "ESR", "CRP", "Uric Acid", "DEXA Scan"],
    calculatorType: "egfr",
    defaultFollowUpDays: 14,
  },
  hematology_oncology: {
    id: "hematology_oncology",
    category: "internal",
    nameAr: "أمراض الدم والأورام",
    accentHex: "#553C6E",
    vitals: ["الحرارة", "النبض (HR)", "الضغط (BP)", "الوزن (kg)"],
    quickLabs: ["CBC + Blood Film", "Ferritin / Iron / TIBC", "LDH", "Coagulation Profile", "Bone Marrow Biopsy", "PET-CT"],
    calculatorType: "egfr",
    defaultFollowUpDays: 7,
  },
  infectious_diseases: {
    id: "infectious_diseases",
    category: "internal",
    nameAr: "الأمراض الانتقالية والحميات",
    accentHex: "#2F6B55",
    vitals: ["الحرارة", "النبض (HR)", "الضغط (BP)", "الأكسجين (SpO2)"],
    quickLabs: ["CBC", "CRP", "Procalcitonin", "Blood Culture", "Widal / Brucella", "Viral Hepatitis Screen"],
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
    vitals: ["الضغط (BP)", "النبض (HR)", "الحرارة", "فحص البطن وموضع الجرح"],
    quickLabs: ["CBC", "Coagulation (PT/PTT/INR)", "Abdominal Ultrasound", "CT Abdomen", "RFT", "Blood Group"],
    calculatorType: "bmi",
    defaultFollowUpDays: 5,
  },
  orthopedics: {
    id: "orthopedics",
    category: "surgery",
    nameAr: "جراحة العظام والكسور والمفاصل",
    accentHex: "#3B6E5C",
    vitals: ["مستوى الألم (1-10)", "التروية العصبية الطرفية", "الوزن (kg)"],
    quickLabs: ["X-Ray", "MRI", "CT Bone", "Vitamin D3", "Calcium", "Uric Acid"],
    calculatorType: "bmi",
    defaultFollowUpDays: 10,
  },
  urology: {
    id: "urology",
    category: "surgery",
    nameAr: "جراحة المجاري البولية والتناسلية",
    accentHex: "#285E61",
    vitals: ["الضغط (BP)", "الحرارة", "مؤشر البروستات (IPSS)"],
    quickLabs: ["KUB Ultrasound", "GUE", "Urine Culture", "PSA", "RFT", "CT KUB (Native)"],
    calculatorType: "ipss",
    defaultFollowUpDays: 5,
  },
  neurosurgery: {
    id: "neurosurgery",
    category: "surgery",
    nameAr: "جراحة الجملة العصبية والعمود الفقري",
    accentHex: "#2D4A6E",
    vitals: ["مقياس الوعي (GCS)", "القوة العضلية (0-5)", "الضغط (BP)"],
    quickLabs: ["Spine MRI", "Brain MRI", "Brain CT", "EMG / NCS", "CBC", "Coagulation Profile"],
    calculatorType: "bmi",
    defaultFollowUpDays: 7,
  },
  cardiothoracic_surgery: {
    id: "cardiothoracic_surgery",
    category: "surgery",
    nameAr: "جراحة القلب والصدر والأوعية الدموية",
    accentHex: "#234E70",
    vitals: ["الضغط (BP)", "النبض المحيطي", "الأكسجين (SpO2)"],
    quickLabs: ["Chest X-Ray", "CT Angiography", "Doppler Ultrasound", "Echocardiography", "INR", "CBC"],
    calculatorType: "egfr",
    defaultFollowUpDays: 7,
  },
  plastic_surgery: {
    id: "plastic_surgery",
    category: "surgery",
    nameAr: "الجراحة التقويمية والتجميلية والحروق",
    accentHex: "#3D6B66",
    vitals: ["نسبة الحرق / مساحة الجرح", "الضغط (BP)", "الوزن (kg)"],
    quickLabs: ["CBC", "Coagulation Profile", "FBS", "Viral Screen", "ECG"],
    calculatorType: "bmi",
    defaultFollowUpDays: 7,
  },
  pediatric_surgery: {
    id: "pediatric_surgery",
    category: "surgery",
    nameAr: "جراحة الأطفال وحديثي الولادة",
    accentHex: "#2B6CB0",
    vitals: ["الوزن (kg)", "الحرارة", "النبض (HR)", "الأكسجين (SpO2)"],
    quickLabs: ["CBC", "Abdominal Ultrasound", "Electrolytes", "Blood Group", "Coagulation Profile"],
    calculatorType: "pediatric_dose",
    defaultFollowUpDays: 4,
  },
  bariatric_surgery: {
    id: "bariatric_surgery",
    category: "surgery",
    nameAr: "جراحة السمنة والجهاز الهضمي",
    accentHex: "#246A5B",
    vitals: ["الوزن (kg)", "الطول (cm)", "مؤشر الكتلة (BMI)", "الضغط (BP)"],
    quickLabs: ["OGD (ناظور معدة)", "Abdominal Ultrasound", "HbA1c", "TSH", "Vitamin B12 / D3", "CBC"],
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
    vitals: ["الوزن (kg)", "الحرارة", "الطول (cm)", "محيط الرأس", "الأكسجين (SpO2)"],
    quickLabs: ["CBC", "CRP", "GUE", "Stool Exam", "Vitamin D3", "Serum Bilirubin"],
    calculatorType: "pediatric_dose",
    defaultFollowUpDays: 3,
  },
  neonatology: {
    id: "neonatology",
    category: "pediatrics",
    nameAr: "طب الخدج وحديثي الولادة",
    accentHex: "#3182CE",
    vitals: ["الوزن (غرام/كغم)", "نسبة الصفراء (TSB)", "الأكسجين (SpO2)", "الحرارة"],
    quickLabs: ["Total & Direct Bilirubin", "CBC", "CRP", "Blood Group & Coombs", "RBS", "Cranial Ultrasound"],
    calculatorType: "pediatric_dose",
    defaultFollowUpDays: 2,
  },
  pediatric_cardiology: {
    id: "pediatric_cardiology",
    category: "pediatrics",
    nameAr: "أمراض قلب الأطفال",
    accentHex: "#2C5282",
    vitals: ["الوزن (kg)", "الأكسجين (SpO2)", "النبض (HR)", "الضغط (BP)"],
    quickLabs: ["Pediatric Echocardiography", "ECG", "Chest X-Ray", "CBC", "ASO Titer"],
    calculatorType: "pediatric_dose",
    defaultFollowUpDays: 14,
  },
  pediatric_neurology: {
    id: "pediatric_neurology",
    category: "pediatrics",
    nameAr: "أعصاب ونمو وتطور الأطفال",
    accentHex: "#3B5998",
    vitals: ["محيط الرأس (OFC)", "الوزن (kg)", "تقييم النمو الحركي"],
    quickLabs: ["Pediatric EEG", "Brain MRI", "Metabolic Screen", "Vitamin D3 / B12", "TSH"],
    calculatorType: "pediatric_dose",
    defaultFollowUpDays: 14,
  },
  pediatric_gastro_endo: {
    id: "pediatric_gastro_endo",
    category: "pediatrics",
    nameAr: "جهاز هضمي وغدد وسكري الأطفال",
    accentHex: "#2B7A78",
    vitals: ["الوزن (kg)", "الطول (cm)", "مخطط النمو (Percentile)", "السكر"],
    quickLabs: ["Celiac Profile (tTG)", "Growth Hormone / IGF-1", "TSH", "HbA1c", "Stool Calprotectin", "Bone Age X-Ray"],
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
    vitals: ["الضغط (BP)", "الوزن (kg)", "نبض الجنين (FHR)", "نسبة الدم (Hb)"],
    quickLabs: ["Obstetric Ultrasound", "CBC", "OGTT (سكر الحمل)", "TSH", "GUE", "Ferritin"],
    calculatorType: "pregnancy",
    defaultFollowUpDays: 14,
  },
  ivf_infertility: {
    id: "ivf_infertility",
    category: "obgyn",
    nameAr: "العقم وأطفال الأنابيب والإخصاب",
    accentHex: "#6B46C1",
    vitals: ["الوزن (kg)", "الضغط (BP)", "سمك بطانة الرحم (mm)"],
    quickLabs: ["AMH", "FSH / LH / E2", "Prolactin", "TSH", "HSG (أشعة ملونة)", "Seminal Fluid Analysis"],
    calculatorType: "bmi",
    defaultFollowUpDays: 7,
  },
  maternal_fetal: {
    id: "maternal_fetal",
    category: "obgyn",
    nameAr: "طب الأمومة والأجنة والحمل عالي الخطورة",
    accentHex: "#804060",
    vitals: ["الضغط (BP)", "نبض الجنين (FHR)", "زلال الإدرار", "الوزن (kg)"],
    quickLabs: ["Anomaly Scan (4D)", "Fetal Doppler", "CBC", "LFT / RFT", "Uric Acid", "24h Urine Protein"],
    calculatorType: "pregnancy",
    defaultFollowUpDays: 7,
  },
  gyne_oncology: {
    id: "gyne_oncology",
    category: "obgyn",
    nameAr: "الأورام النسائية وجراحة المناظير",
    accentHex: "#663A58",
    vitals: ["الضغط (BP)", "الوزن (kg)", "نسبة الدم (Hb)"],
    quickLabs: ["Pelvic MRI", "Transvaginal Ultrasound", "Pap Smear", "CA-125", "HE4", "Endometrial Biopsy"],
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
    vitals: ["الحرارة", "الضغط (BP)", "فحص السمع والمنظار"],
    quickLabs: ["Pure Tone Audiogram", "Tympanometry", "CT Sinuses", "CBC", "ASO Titer"],
    calculatorType: "pediatric_dose",
    defaultFollowUpDays: 4,
  },
  ophthalmology: {
    id: "ophthalmology",
    category: "minors",
    nameAr: "طب وجراحة العيون",
    accentHex: "#2B5B6C",
    vitals: ["حدة الإبصار (VA)", "ضغط العين (IOP)", "انكسار العين"],
    quickLabs: ["OCT", "Visual Field", "Fundoscopy", "Pentacam", "HbA1c", "FBS"],
    calculatorType: "bmi",
    defaultFollowUpDays: 7,
  },
  dermatology: {
    id: "dermatology",
    category: "minors",
    nameAr: "الأمراض الجلدية والتجميل والليزر",
    accentHex: "#31706E",
    vitals: ["نوع البشرة (Fitzpatrick)", "حساسية دوائية موضعية"],
    quickLabs: ["Hormonal Profile", "Ferritin", "Vitamin D3", "Zinc", "CBC", "LFT (قبل الروكتان)"],
    calculatorType: "bmi",
    defaultFollowUpDays: 14,
  },
  psychiatry: {
    id: "psychiatry",
    category: "minors",
    nameAr: "الطب النفسي والصحة العقلية",
    accentHex: "#3D5A80",
    vitals: ["تقييم المزاج والنوم", "الوزن (kg)", "الضغط والنبض"],
    quickLabs: ["TSH / Free T4", "Vitamin D3", "Vitamin B12", "CBC", "ECG (قبل بعض الأدوية)"],
    calculatorType: "bmi",
    defaultFollowUpDays: 14,
  },
  family_medicine: {
    id: "family_medicine",
    category: "minors",
    nameAr: "طب الأسرة والمجتمع",
    accentHex: "#236B58",
    vitals: ["الضغط (BP)", "الوزن (kg)", "السكر العشوائي", "الحرارة"],
    quickLabs: ["CBC", "HbA1c", "Lipid Profile", "GUE", "Vitamin D3", "TSH"],
    calculatorType: "bmi",
    defaultFollowUpDays: 7,
  },
  emergency_medicine: {
    id: "emergency_medicine",
    category: "minors",
    nameAr: "طب الطوارئ والإصابات الحادة",
    accentHex: "#9B2C2C",
    vitals: ["الضغط (BP)", "النبض (HR)", "الأكسجين (SpO2)", "مقياس الوعي (GCS)", "السكر"],
    quickLabs: ["ECG", "Troponin I", "CBC", "ABG", "D-Dimer", "FAST Ultrasound"],
    calculatorType: "egfr",
    defaultFollowUpDays: 2,
  },
  anesthesia_pain: {
    id: "anesthesia_pain",
    category: "minors",
    nameAr: "التخدير وعلاج الألم المزمن",
    accentHex: "#2C5282",
    vitals: ["مقياس الألم (VAS 1-10)", "الضغط (BP)", "الأكسجين (SpO2)", "تقييم مجرى الهواء"],
    quickLabs: ["Spine MRI", "CBC", "Coagulation Profile", "ECG", "RFT"],
    calculatorType: "egfr",
    defaultFollowUpDays: 7,
  },
  radiology_diagnostics: {
    id: "radiology_diagnostics",
    category: "minors",
    nameAr: "الأشعة التداخلية والسونار التشخيصي",
    accentHex: "#2B6CB0",
    vitals: ["الضغط (BP)", "وظائف الكلى (قبل الصبغة)", "الحساسية"],
    quickLabs: ["RFT (Urea/Creatinine)", "Coagulation (PT/INR)", "CBC", "Doppler Study"],
    calculatorType: "egfr",
    defaultFollowUpDays: 7,
  },
  physical_rehab: {
    id: "physical_rehab",
    category: "minors",
    nameAr: "الطب الطبيعي والتأهيل الحركي",
    accentHex: "#2F6B55",
    vitals: ["مدى حركة المفصل (ROM)", "مستوى الألم (1-10)", "القوة العضلية"],
    quickLabs: ["MRI", "X-Ray", "EMG / NCS", "Vitamin D3", "DEXA Scan"],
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
    vitals: ["رقم السن (FDI)", "الضغط (BP)", "حساسية البنج / الأدوية", "الأمراض المزمنة"],
    quickLabs: ["Periapical X-Ray", "OPG (بانوراما)", "Bitewing X-Ray", "RBS (فحص السكر)"],
    calculatorType: "dental_anesthesia",
    defaultFollowUpDays: 3,
  },
  orthodontics: {
    id: "orthodontics",
    category: "dentistry",
    nameAr: "تقويم الأسنان والفكين",
    accentHex: "#2A6F97",
    vitals: ["تصنيف الإطباق (Angle Class)", "خط المنتصف (Midline)", "صحة اللثة"],
    quickLabs: ["OPG (بانوراما)", "Lateral Cephalometric X-Ray", "3D Intraoral Scan", "CBCT"],
    calculatorType: "dental_anesthesia",
    defaultFollowUpDays: 28,
  },
  oral_maxillofacial: {
    id: "oral_maxillofacial",
    category: "dentistry",
    nameAr: "جراحة الفم والوجه والفكين والزراعة",
    accentHex: "#235D53",
    vitals: ["الضغط (BP)", "السكر العشوائي", "رقم السن / موقع الزرعة", "تخثر الدم"],
    quickLabs: ["CBCT 3D", "OPG (بانوراما)", "CBC", "Coagulation (PT/INR)", "HbA1c"],
    calculatorType: "dental_anesthesia",
    defaultFollowUpDays: 5,
  },
  endodontics: {
    id: "endodontics",
    category: "dentistry",
    nameAr: "علاج الجذور وحشوات العصب (Endodontics)",
    accentHex: "#266D73",
    vitals: ["رقم السن (FDI)", "فحص حيوية العصب (Pulp Test)", "الألم عند القرع (Percussion)"],
    quickLabs: ["Digital Periapical X-Ray", "CBCT (Limited FOV)", "Apex Locator Reading"],
    calculatorType: "dental_anesthesia",
    defaultFollowUpDays: 3,
  },
  prosthodontics: {
    id: "prosthodontics",
    category: "dentistry",
    nameAr: "صناعة وتركيبات الأسنان (Prosthodontics)",
    accentHex: "#2E6B62",
    vitals: ["البعد العمودي (VDO)", "لون الأسنان (Shade)", "فحص مفصل الفك (TMJ)"],
    quickLabs: ["OPG (بانوراما)", "Digital Smile Design", "3D Scan / Impression"],
    calculatorType: "dental_anesthesia",
    defaultFollowUpDays: 7,
  },
  periodontics: {
    id: "periodontics",
    category: "dentistry",
    nameAr: "أمراض وجراحة اللثة والأنسجة الداعمة",
    accentHex: "#256B5E",
    vitals: ["عمق الجيوب اللثوية (Probing Depth)", "مؤشر النزف (BOP)", "حركة الأسنان"],
    quickLabs: ["Full Mouth Periapical", "OPG (بانوراما)", "HbA1c", "CBC"],
    calculatorType: "dental_anesthesia",
    defaultFollowUpDays: 14,
  },
  pediatric_dentistry: {
    id: "pediatric_dentistry",
    category: "dentistry",
    nameAr: "طب أسنان الأطفال",
    accentHex: "#2B6CB0",
    vitals: ["وزن الطفل (kg)", "الأسنان اللبنية / الدائمة", "تعاون الطفل"],
    quickLabs: ["Pediatric OPG", "Bitewing X-Ray", "Periapical X-Ray"],
    calculatorType: "pediatric_dose",
    defaultFollowUpDays: 7,
  },
  cosmetic_dentistry: {
    id: "cosmetic_dentistry",
    category: "dentistry",
    nameAr: "تجميل الأسنان والابتسامة الرقمية",
    accentHex: "#31706E",
    vitals: ["درجة اللون المطلوبة (Bleach Shade)", "تناسق اللثة", "الإطباق"],
    quickLabs: ["Digital Smile Photos", "OPG (بانوراما)", "3D Intraoral Scan"],
    calculatorType: "dental_anesthesia",
    defaultFollowUpDays: 7,
  },
};
