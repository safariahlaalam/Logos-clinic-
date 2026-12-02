// ============================================================================
// Logos Clinic — Specialties Configuration, Iraqi Market Procedures,
// Cross-Specialty Clinical Graph, Red-Flag Rules & Smart Clinical Lexicon
// ============================================================================

import {
  SpecialtyId,
  Anatomy3DModelType,
  AutocompleteItem,
  ProcedureEntry,
  PlanQuotaConfig,
  SubscriptionPlanId,
  ClinicalFieldKey,
} from '@/types/logos';

export interface SpecialtyRedFlagRule {
  id: string;
  titleAr: string;
  titleEn: string;
  keywords: string[];
  recommendedActionAr: string;
  recommendedActionEn: string;
}

export interface SpecialtyConfig {
  id: SpecialtyId;
  nameAr: string;
  nameEn: string;
  accentColor: string;
  secondaryAccent: string;
  /** المجسم ثلاثي الأبعاد الأساسي المخصص لهذا الاختصاص */
  primary3DModel: Anatomy3DModelType;
  /** مجسم ثلاثي الأبعاد ثانوي اختياري (مثل تشريح الوجه لطب الأسنان) */
  secondary3DModel?: Anatomy3DModelType;
  /** حصر معرض الصور (قبل وبعد) باختصاصات: التجميل، الأسنان، الجلدية فقط */
  enableBeforeAfterGallery: boolean;
  /** إظهار قسم الليزر والحقن والتقنيات العراقية */
  enableLaserAndInjections: boolean;
  /** تفعيل أدوات طب الأطفال التفاعلية بدلاً من الـ 3D */
  enablePediatricsTools: boolean;
  /** القوالب الجاهزة للشكوى والقصة المرضية والفحص */
  chiefComplaintsTemplates: string[];
  historyTemplates: string[];
  examinationTemplates: string[];
  diagnosesTemplates: string[];
  clinicalAdviceTemplates: string[];
  /** الإجراءات والقوالب الخاصة بالاختصاص */
  proceduresTemplates: Omit<ProcedureEntry, 'id'>[];
  /** التحاليل والأشعة والفحوصات النسيجية الشائعة للاختصاص */
  commonDiagnostics: {
    type: 'lab' | 'radiology' | 'pathology';
    name: string;
    urgency?: 'routine' | 'urgent';
  }[];
  /** الأدوية والبروتوكولات العلاجية الشائعة مع حدود الأمان الدوائي */
  commonMedications: {
    drugName: string;
    genericName?: string;
    form: string;
    dosage: string;
    frequency: string;
    duration: string;
    instructions?: string;
    maxSingleDoseMg?: number;
    maxDailyDoseMg?: number;
    lethalDoseMg?: number;
    pediatricMgPerKg?: number;
    pregnancyRisk?: 'safe' | 'caution' | 'contraindicated' | 'unknown';
  }[];
  /** علامات الخطر السريرية الخاصة بالاختصاص لمحرك التنبيه الحتمي */
  redFlags?: SpecialtyRedFlagRule[];
}

/** توافق عكسي مع المكونات التي تستورد SpecialtyBlueprint */
export type SpecialtyBlueprint = SpecialtyConfig;

// ============================================================================
// 1. Subscription Plans (متوافقة مع التسعير والحصص)
// ============================================================================

export const SUBSCRIPTION_PLANS: Record<SubscriptionPlanId, PlanQuotaConfig> = {
  starter: {
    id: 'starter',
    nameAr: 'الباقة الأساسية',
    nameEn: 'Starter',
    monthlyPriceUsd: 29,
    maxDoctors: 1,
    maxDailyBookings: 35,
    aiScribeMonthlyLimit: 50,
    whatsappAutoEnabled: false,
    anatomy3DEnabled: true,
    financeAnalyticsEnabled: true,
    customBrandingEnabled: false,
  },
  pro: {
    id: 'pro',
    nameAr: 'الباقة الاحترافية',
    nameEn: 'Pro',
    monthlyPriceUsd: 59,
    maxDoctors: 3,
    maxDailyBookings: 120,
    aiScribeMonthlyLimit: 300,
    whatsappAutoEnabled: true,
    anatomy3DEnabled: true,
    financeAnalyticsEnabled: true,
    customBrandingEnabled: true,
  },
  pro_ai: {
    id: 'pro_ai',
    nameAr: 'الباقة الاحترافية الذكية',
    nameEn: 'Pro AI',
    monthlyPriceUsd: 89,
    maxDoctors: 5,
    maxDailyBookings: 300,
    aiScribeMonthlyLimit: 1500,
    whatsappAutoEnabled: true,
    anatomy3DEnabled: true,
    financeAnalyticsEnabled: true,
    customBrandingEnabled: true,
  },
  enterprise: {
    id: 'enterprise',
    nameAr: 'باقة المراكز والمستشفيات',
    nameEn: 'Enterprise',
    monthlyPriceUsd: 199,
    maxDoctors: 25,
    maxDailyBookings: 2000,
    aiScribeMonthlyLimit: 10000,
    whatsappAutoEnabled: true,
    anatomy3DEnabled: true,
    financeAnalyticsEnabled: true,
    customBrandingEnabled: true,
  },
};

// ============================================================================
// 2. Detailed Specialty Configurations (18 اختصاصاً مفصلاً للبيئة العراقية والعالمية)
// ============================================================================

export const SPECIALTIES_CONFIG: Record<SpecialtyId, SpecialtyConfig> = {
  // 1. طب الأسنان (Dentistry)
  dentistry: {
    id: 'dentistry',
    nameAr: 'طب وجراحة الفم والأسنان',
    nameEn: 'Dentistry & Oral Surgery',
    accentColor: '#0284C7',
    secondaryAccent: '#0369A1',
    primary3DModel: 'dental_jaw',
    secondary3DModel: 'facial_anatomy',
    enableBeforeAfterGallery: true,
    enableLaserAndInjections: true,
    enablePediatricsTools: false,
    chiefComplaintsTemplates: [
      'ألم حاد ونابض في الضرس يزداد مع السوائل الباردة والساخنة — Severe throbbing toothache aggravated by thermal stimuli',
      'كسر في الحشوة القديمة أو تاج السن مع حساسية عند المضغ — Fractured restoration/crown with mastication sensitivity',
      'نزيف وتورم في اللثة أثناء تفريش الأسنان مع رائحة فم كريهة — Gingival bleeding, swelling, and halitosis',
      'رغبة في تجميل الابتسامة (ابتسامة هوليوود / فينير / تبييض ليزر) — Aesthetic smile makeover request (Veneers / Laser whitening)',
      'ألم وتورم في جهة ضرس العقل المطمور مع صعوبة في فتح الفم — Impacted third molar pericoronitis with trismus',
      'فقدان سن أو عدة أسنان والرغبة في زراعة الأسنان الفورية أو التقليدية — Edentulous space consultation for dental implant placement',
      'ألم وطقطقة في مفصل الفك الصدغي (TMJ) مع صداع صباحي — Temporomandibular joint clicking and morning masseteric pain',
      'تصبغات جيرية وقلح متراكم يحتاج تنظيف وتلميع بالموجات فوق الصوتية — Heavy supragingival calculus and extrinsic staining',
      'خدر أو تنميل في الشفة السفلية بعد إجراء سني سابق — Post-procedural lower lip paresthesia assessment',
      'خراج سني متكرر مع ناسور لثوي مقابل جذر السن — Recurrent periapical abscess with buccal sinus tract',
    ],
    historyTemplates: [
      'Pain started 3 days ago, nocturnal throbbing, temporarily relieved by analgesics, aggravated by hot drinks.',
      'History of previous root canal treatment 4 years ago; crown dislodged while chewing hard food.',
      'No known drug allergies; medically fit; brushes once daily; occasional smoker.',
      'Diabetic patient on oral hypoglycemics; requests implant evaluation for missing lower first molar (#36).',
      'History of bruxism and nocturnal clenching with morning jaw stiffness for 6 months.',
    ],
    examinationTemplates: [
      'Deep carious lesion reaching pulp chamber, positive cold test, tender to vertical percussion.',
      'Generalized marginal gingivitis with supra- and subgingival calculus deposits, BOP (+).',
      'Partially impacted lower third molar (#38/#48) with mild pericoronitis and local erythema.',
      'Fractured mesio-occlusal composite restoration with recurrent secondary caries.',
      'Edentulous ridge with adequate bone height and keratinized mucosa suitable for implant placement.',
      'TMJ clicking on opening with mild masseteric muscle tenderness on palpation.',
      'Fluctuant vestibular swelling adjacent to upper lateral incisor (#12), non-vital on EPT.',
    ],
    diagnosesTemplates: [
      'Irreversible Pulpitis — التهاب لب السن غير الردود (K04.0)',
      'Acute Apical Periodontitis — التهاب ما حول الذروة الحاد (K04.4)',
      'Dental Caries — Dentin Involvement — تسوس الأسنان العميق (K02.1)',
      'Chronic Generalized Periodontitis — التهاب النسج الداعمة المزمن (K05.3)',
      'Impacted Mandibular Third Molar — ضرس عقل سفلي مطمور (K01.1)',
      'Periapical Abscess without Sinus — خراج ذروي حاد (K04.7)',
      'Dental Fluorosis / Intrinsic Staining — تصبغ الأسنان (K00.3)',
      'Temporomandibular Joint Dysfunction — اضطراب مفصل الفك (K07.6)',
      'Pulp Necrosis with Asymptomatic Apical Periodontitis — تموت اللب السني (K04.1)',
      'Localized Gingival Recession — انحسار اللثة الموضعي (K06.0)',
    ],
    clinicalAdviceTemplates: [
      'تجنب المضغ على جهة السن المعالج لمدة 24 ساعة والالتزام بالمضمضة الدافئة والملح.',
      'تفريش الأسنان مرتين يومياً بمعجون غني بالفلورايد واستخدام الخيط السني أو الفرشاة بين السنية.',
      'تجنب المشروبات الملونة (القهوة، الشاي، التدخين) لمدة 48 ساعة بعد جلسة التبييض.',
      'وضع كمادات ثلج خارجية لمدة 15 دقيقة كل ساعة خلال أول 6 ساعات بعد القلع الجراحي.',
    ],
    proceduresTemplates: [
      { name: 'حشوة ضوئية تجميلية (Composite Restoration)', category: 'dental_procedure', deviceOrMaterial: '3M Filtek Z350 XT', parameters: 'Etch & Bond + Layering', fee: 50000 },
      { name: 'حشوة جذر روتاري (Rotary Root Canal Treatment)', category: 'dental_procedure', deviceOrMaterial: 'Endo Motor + Protaper Gold + Apex Locator', parameters: 'Single/Multi-visit + Obturation', fee: 125000 },
      { name: 'تغليف زيركون ألماني (German Zirconia Crown)', category: 'dental_procedure', deviceOrMaterial: 'CAD/CAM Monolithic Zirconia', parameters: 'Per Unit', fee: 150000 },
      { name: 'عدسات فينير إيماكس (E-max Veneers)', category: 'dental_procedure', deviceOrMaterial: 'Ivoclar IPS e.max', parameters: 'Minimal Prep Aesthetic', fee: 200000 },
      { name: 'زراعة أسنان سويسرية / كورية (Dental Implant)', category: 'dental_procedure', deviceOrMaterial: 'Straumann / Osstem / Dentium', parameters: 'Titanium Fixture + Healing Abutment', fee: 450000 },
      { name: 'تبييض أسنان بالليزر (Laser Teeth Whitening)', category: 'laser', deviceOrMaterial: 'Diode Laser / Philips Zoom', parameters: '3 Cycles x 15 min + Desensitizer', fee: 150000 },
      { name: 'تنظيف وتلميع الأسنان (Scaling & Polishing)', category: 'dental_procedure', deviceOrMaterial: 'Ultrasonic Scaler + AirFlow', parameters: 'Full Mouth', fee: 35000 },
      { name: 'قلع جراحي لضرس العقل المطمور (Surgical Extraction)', category: 'dental_procedure', deviceOrMaterial: 'Surgical Handpiece + Suturing 3-0', parameters: 'Inferior Alveolar Nerve Block', fee: 100000 },
      { name: 'توريد اللثة بالليزر (Laser Gingival Depigmentation)', category: 'laser', deviceOrMaterial: 'Diode Laser 980nm', parameters: '1.5W Continuous/Pulsed', fee: 125000 },
      { name: 'حقن بوتوكس لعضلة المضغ / الابتسامة اللثوية (Masseter / Gummy Smile Botox)', category: 'injection', deviceOrMaterial: 'Allergan Botox / Dysport', parameters: '20-40 Units Bilateral', fee: 150000 },
    ],
    commonDiagnostics: [
      { type: 'radiology', name: 'أشعة بانوراما رقمية (OPG Digital Panoramic X-Ray)', urgency: 'routine' },
      { type: 'radiology', name: 'أشعة مقطعية ثلاثية الأبعاد للأسنان (CBCT 3D Dental Scan)', urgency: 'routine' },
      { type: 'radiology', name: 'أشعة ذروية رقمية (Periapical RVG Sensor X-Ray)', urgency: 'urgent' },
      { type: 'lab', name: 'فحص تخثر الدم وسكر الدم قبل الجراحة (CBC, PT/INR, RBS)', urgency: 'routine' },
      { type: 'pathology', name: 'خزعة نسيجية لآفة مخاطية الفم (Oral Mucosal Incisional Biopsy)', urgency: 'routine' },
    ],
    commonMedications: [
      { drugName: 'Augmentin 1g Tab', genericName: 'Amoxicillin + Clavulanic Acid', form: 'Tab', dosage: '1000 mg', frequency: 'مرتين يومياً (كل 12 ساعة)', duration: '5 أيام', instructions: 'بعد الطعام', maxSingleDoseMg: 1000, maxDailyDoseMg: 3000, lethalDoseMg: 15000 },
      { drugName: 'Flagyl 500mg Tab', genericName: 'Metronidazole', form: 'Tab', dosage: '500 mg', frequency: '3 مرات يومياً (كل 8 ساعات)', duration: '5 أيام', instructions: 'بعد الطعام', maxSingleDoseMg: 500, maxDailyDoseMg: 2000, lethalDoseMg: 10000 },
      { drugName: 'Brufen 600mg Tab', genericName: 'Ibuprofen', form: 'Tab', dosage: '600 mg', frequency: 'عند الحاجة أو مرتين يومياً', duration: '3 أيام', instructions: 'بعد الأكل', maxSingleDoseMg: 800, maxDailyDoseMg: 2400, lethalDoseMg: 12000 },
      { drugName: 'Cataflam 50mg Tab', genericName: 'Diclofenac Potassium', form: 'Tab', dosage: '50 mg', frequency: 'مرتين يومياً', duration: '3 أيام', instructions: 'بعد الطعام', maxSingleDoseMg: 50, maxDailyDoseMg: 150, lethalDoseMg: 1500 },
      { drugName: 'Chlorhexidine 0.12% Mouthwash', genericName: 'Chlorhexidine Gluconate', form: 'Mouthwash', dosage: '15 ml', frequency: 'مضمضة مرتين يومياً', duration: '7 أيام', instructions: 'عدم الأكل أو الشرب لمدة 30 دقيقة بعدها' },
    ],
    redFlags: [
      {
        id: 'rf-dental-ludwig',
        titleAr: 'اشتباه انتشار التهاب مسافات الرقبة / Ludwig Angina',
        titleEn: 'Suspected Deep Neck Space Infection / Ludwig Angina',
        keywords: ['trismus', 'dysphagia', 'ضزز', 'صعوبة بلع', 'تورم تحت اللسان', 'ludwig'],
        recommendedActionAr: 'قيّم مجرى الهواء فوراً وأحِل لجراحة الوجه والفكين الطارئة.',
        recommendedActionEn: 'Assess airway patency immediately and arrange urgent maxillofacial referral.',
      },
    ],
  },

  // 2. الجلدية والتجميل الطبي (Dermatology)
  dermatology: {
    id: 'dermatology',
    nameAr: 'الأمراض الجلدية والتجميل والليزر',
    nameEn: 'Dermatology, Aesthetics & Laser',
    accentColor: '#DB2777',
    secondaryAccent: '#BE185D',
    primary3DModel: 'facial_anatomy',
    enableBeforeAfterGallery: true,
    enableLaserAndInjections: true,
    enablePediatricsTools: false,
    chiefComplaintsTemplates: [
      'حب الشباب الملتهب مع آثار وندبات في الوجه والظهر — Inflammatory acne vulgaris with facial/truncal scarring',
      'تصبغات وكلف عميق في الوجه يزداد مع التعرض للشمس — Centrofacial melasma aggravated by UV exposure',
      'تساقط شعر شديد وفراغات في فروة الرأس (تساقط وراثي / كربي) — Diffuse hair shedding and scalp thinning',
      'جلسة إزالة الشعر بالليزر البارد للجسم أو الوجه — Laser hair removal maintenance/initial session',
      'رغبة في نضارة البشرة، شد الوجه، أو جلسات حقن ميزوثيرابي / سكين بوستر — Skin rejuvenation, mesotherapy & skin booster',
      'حكة واحمرار وقشور مزمنة في الجلد (أكزيما / صدفية) — Pruritic erythematous scaly plaques (Eczema/Psoriasis)',
      'ثآليل جلدية أو زوائد لحمية تحتاج كوي بالليزر أو التبريد — Viral warts / skin tags for laser or cryotherapy ablation',
      'توسع المسامات وزيادة إفراز الدهون في منطقة T-Zone — Enlarged facial pores and seborrhea',
    ],
    historyTemplates: [
      'Recurrent papulopustular acne for 2 years, partially responsive to topical antibiotics; no systemic retinoid history.',
      'Melasma onset post-pregnancy, worsened during summer; uses irregular sun protection.',
      'Diffuse hair fall for 4 months following acute febrile illness / weight loss; normal menstrual cycle.',
      'History of atopy/allergic rhinitis; pruritic flexural dermatitis flaring in winter.',
    ],
    examinationTemplates: [
      'Multiple inflammatory papules, pustules, and post-acne ice-pick/boxcar scars over cheeks and forehead.',
      'Centrofacial hyperpigmented macules with irregular borders consistent with mixed epidermal-dermal melasma.',
      'Diffuse hair thinning over vertex and frontal scalp with positive hair pull test.',
      'Well-demarcated erythematous plaques with silvery-white scales over extensor surfaces.',
      'Fitzpatrick Skin Type III-IV, suitable for Alexandrite/Nd:YAG dual-wavelength laser.',
    ],
    diagnosesTemplates: [
      'Acne Vulgaris — Moderate to Severe — حب الشباب المتوسط إلى الشديد (L70.0)',
      'Post-Acne Atrophic Scarring — ندبات ما بعد حب الشباب (L90.5)',
      'Melasma / Hyperpigmentation — الكلف والتصبغات الجلدية (L81.1)',
      'Androgenetic Alopecia / Telogen Effluvium — تساقط الشعر الوراثي / الكربي (L64.9)',
      'Atopic Dermatitis / Eczema — الأكزيما التأتبية (L20.9)',
      'Plaque Psoriasis — الصدفية اللويحية (L40.0)',
      'Fungal Dermatophytosis / Tinea — الالتهابات الفطرية الجلدية (B35.9)',
      'Seborrheic Dermatitis — التهاب الجلد الدهني (L21.9)',
    ],
    clinicalAdviceTemplates: [
      'الالتزام بواقي الشمس واسع الطيف SPF 50+ صباحاً وتجديده كل ساعتين عند الخروج.',
      'تجنب التعرض المباشر للشمس أو البخار الساخن والساونا لمدة 48 ساعة بعد جلسة الليزر.',
      'ترطيب البشرة باستمرار بمرطب طبي خالٍ من العطور وتجنب تقشير القشور يدوياً.',
    ],
    proceduresTemplates: [
      { name: 'إزالة الشعر بالليزر جنتل ماكس برو (Candela GentleMax Pro)', category: 'laser', deviceOrMaterial: 'Candela GentleMax Pro (Alexandrite 755nm / Nd:YAG 1064nm)', targetArea: 'Full Body / Face', parameters: 'Spot 18mm, Fluence 12-16 J/cm², DCD Cooling', fee: 100000 },
      { name: 'فراكشنال ليزر لندبات حب الشباب (Fractional CO2 Laser)', category: 'laser', deviceOrMaterial: 'DEKA SmartXide / Lutronic eCO2', targetArea: 'Full Face', parameters: 'Power 18W, Spacing 700µm, Stack 2', fee: 150000 },
      { name: 'ليزر بيكوشور للتصبغات والتاتو (PicoSure / Q-Switched Nd:YAG)', category: 'laser', deviceOrMaterial: 'Cynosure PicoSure 755nm', targetArea: 'Face / Tattoo', parameters: 'Fluence 1.8 J/cm², 10Hz', fee: 125000 },
      { name: 'تنظيف البشرة العميق هيدرافيشل (HydraFacial MD)', category: 'skin_therapy', deviceOrMaterial: 'HydraFacial Syndeo + Serums', targetArea: 'Face & Neck', parameters: '4-Step Vortex Fusion + LED', fee: 75000 },
      { name: 'حقن سكين بوستر / إبرة النضارة (Profhilo / Jalupro Super Hydro)', category: 'injection', deviceOrMaterial: 'Profhilo H+L 2ml', targetArea: 'Face (BAP 5-Point Technique)', parameters: '2.0 ml Intradermal', fee: 250000 },
      { name: 'حقن البلازما الغنية بالصفائح للشعر والوجه (PRP + Biotin)', category: 'injection', deviceOrMaterial: 'RegenLab / Double-Spin PRP Kit', targetArea: 'Scalp / Face', parameters: '4-5 ml Activated PRP', fee: 100000 },
      { name: 'حقن ميزوثيرابي تفتيح وتصبغات (Mesotherapy Depigmentation)', category: 'injection', deviceOrMaterial: 'Mesoestetic / Dermaheal SB', targetArea: 'Malar & Forehead', parameters: 'Dermapen 1.0mm + Micro-papules', fee: 85000 },
      { name: 'تقشير كيميائي بارد للكلف (Cosmelan / Dermamelan / TCA Peel)', category: 'skin_therapy', deviceOrMaterial: 'Mesoestetic Cosmelan', targetArea: 'Full Face', parameters: 'Leave-on 6-8 hours', fee: 175000 },
      { name: 'كوي الزوائد الجلدية والثآليل بالليزر / البلازما (CO2 / Cryotherapy)', category: 'laser', deviceOrMaterial: 'CO2 Ablative / Liquid Nitrogen', targetArea: 'Localized Lesions', parameters: 'Local EMLA Anesthesia', fee: 60000 },
    ],
    commonDiagnostics: [
      { type: 'lab', name: 'تحاليل تساقط الشعر الشاملة (CBC, Ferritin, Vitamin D3, Zinc, TSH, B12)', urgency: 'routine' },
      { type: 'lab', name: 'فحص وظائف الكبد والدهون قبل الروكتان (LFTs, Lipid Profile, Beta-hCG)', urgency: 'routine' },
      { type: 'lab', name: 'فحص الهرمونات لحب الشباب وتكيس المبايض (Total/Free Testosterone, DHEA-S, LH/FSH)', urgency: 'routine' },
      { type: 'pathology', name: 'خزعة جلدية تشخيصية (Skin Punch Biopsy + Histopathology)', urgency: 'routine' },
    ],
    commonMedications: [
      { drugName: 'Roaccutane 20mg Cap', genericName: 'Isotretinoin', form: 'Cap', dosage: '20 mg', frequency: 'مرة واحدة يومياً بعد وجبة دسمة', duration: '30 يوم', instructions: 'يمنع الحمل تماماً أثناء العلاج وبعده بشهر', maxSingleDoseMg: 40, maxDailyDoseMg: 80, lethalDoseMg: 1200, pregnancyRisk: 'contraindicated' },
      { drugName: 'Doxycycline 100mg Cap', genericName: 'Doxycycline Hyclate', form: 'Cap', dosage: '100 mg', frequency: 'مرتين يومياً', duration: '14 يوم', instructions: 'مع كوب ماء كبير وعدم الاستلقاء لمدة 30 دقيقة', maxSingleDoseMg: 200, maxDailyDoseMg: 300, lethalDoseMg: 5000, pregnancyRisk: 'contraindicated' },
      { drugName: 'Differin 0.1% Gel', genericName: 'Adapalene', form: 'Gel', dosage: 'طبقة رقيقة', frequency: 'مساءً قبل النوم', duration: '30 يوم', instructions: 'يستخدم ليلاً مع واقي شمس صباحاً', pregnancyRisk: 'contraindicated' },
      { drugName: 'La Roche-Posay Anthelios SPF 50+', genericName: 'Broad Spectrum Sunscreen', form: 'Cream', dosage: 'كمية كافية', frequency: 'صباحاً ويجدد كل ساعتين', duration: 'يومياً', instructions: 'قبل التعرض للشمس بـ 15 دقيقة' },
      { drugName: 'Minoxidil 5% Topical Spray', genericName: 'Minoxidil', form: 'Spray', dosage: '6 بخات (1 مل)', frequency: 'مرتين يومياً على فروة جافة', duration: '3 أشهر', instructions: 'تدليك لطيف وغسل اليدين' },
    ],
    redFlags: [
      {
        id: 'rf-derm-sjs',
        titleAr: 'اشتباه تفاعل دوائي جلدي حاد (SJS/TEN/DRESS)',
        titleEn: 'Suspected Severe Cutaneous Adverse Reaction (SJS/TEN/DRESS)',
        keywords: ['sjs', 'ten', 'dress', 'تقشر جلد', 'mucosal', 'تقرح اغشية', 'angioedema'],
        recommendedActionAr: 'أوقف جميع الأدوية المشتبه بها فوراً وأحِل للعناية الحرجة.',
        recommendedActionEn: 'Stop culprit drugs immediately and transfer to inpatient/burn unit.',
      },
    ],
  },

  // 3. الجراحة التجميلية والترميمية (Plastic Surgery)
  plastic_surgery: {
    id: 'plastic_surgery',
    nameAr: 'الجراحة التجميلية والترميمية',
    nameEn: 'Plastic & Reconstructive Surgery',
    accentColor: '#9333EA',
    secondaryAccent: '#7E22CE',
    primary3DModel: 'facial_anatomy',
    secondary3DModel: 'surgical_visceral',
    enableBeforeAfterGallery: true,
    enableLaserAndInjections: true,
    enablePediatricsTools: false,
    chiefComplaintsTemplates: [
      'استشارة تجميل الأنف (Rhinoplasty) لتعديل انحراف الحاجز أو تقويم جسر وأرنبة الأنف — Rhinoplasty & septoplasty consultation',
      'حقن فيلر الشفاه أو الكونتور (تكساس / نفرتيتي / خدود / تحت العين) — Dermal filler facial contouring & lip augmentation',
      'حقن بوتوكس للتجاعيد التعبيرية في الجبهة وحول العينين أو فرط التعرق — Botulinum toxin for dynamic rhytids / hyperhidrosis',
      'شد الوجه والرقبة بالخيوط الذهبية / الجراحية أو جهاز الهايفو (HIFU) — Thread lift / non-surgical midface & neck lifting',
      'شفط الدهون ونحت القوام بالفيزر (VASER Liposuction) أو شد البطن — VASER high-definition liposuction / abdominoplasty',
      'تجميل الجفون العلوي والسفلي (Blepharoplasty) وإزالة الترهلات — Upper/lower blepharoplasty evaluation',
      'ترميم آثار الحروق والندبات الجراحية القديمة — Post-burn contracture / hypertrophic scar revision',
    ],
    historyTemplates: [
      'Requests primary aesthetic and functional rhinoplasty; complains of nasal obstruction on left side and dorsal hump.',
      'Previous hyaluronic acid lip filler 14 months ago; no history of vascular occlusion or granuloma.',
      'Multipara with rectus diastasis and lower abdominal skin laxity post weight loss; non-smoker.',
    ],
    examinationTemplates: [
      'Dorsal nasal hump with mild septal deviation to the left and drooping nasal tip; thick-to-moderate sebaceous skin.',
      'Dynamic rhytids over glabella, frontalis, and lateral canthal lines (crow’s feet) on animation.',
      'Mild-to-moderate malar volume loss and tear trough hollowing with good skin elasticity.',
      'Localized subcutaneous adiposity in abdomen and flanks with mild skin laxity.',
    ],
    diagnosesTemplates: [
      'Nasal Deformity / Deviated Nasal Septum — تشوه الأنف وانحراف الوتيرة (J34.2)',
      'Facial Volume Loss & Aging Rhytids — فقدان الحجم والتجاعيد التعبيرية (L57.4)',
      'Dermatochalasis of Upper Eyelids — ترهل الجفون العلوية (H02.83)',
      'Localized Lipodystrophy — تجمع الدهون الموضعي (E88.1)',
      'Hypertrophic / Keloid Scar — ندبة تضخمية / جدرة (L91.0)',
    ],
    clinicalAdviceTemplates: [
      'عدم الاستلقاء أو الانحناء للأمام لمدة 4 ساعات بعد حقن البوتوكس وتجنب تدليك منطقة الحقن.',
      'رفع الرأس بوسادتين أثناء النوم خلال الأسبوع الأول بعد تجميل الأنف أو الجفون لتقليل التورم.',
      'الالتزام بارتداء المشد الطبي (Compression Garment) لمدة 4-6 أسابيع بعد شفط الدهون بالفيزر.',
    ],
    proceduresTemplates: [
      { name: 'حقن فيلر الشفاه الروسي / الكلاسيكي (Lip Filler Augmentation)', category: 'injection', deviceOrMaterial: 'Juvederm Volift / Restylane Kysse / Stylage M', targetArea: 'Upper & Lower Lips', parameters: '1.0 ml Hyaluronic Acid', fee: 250000 },
      { name: 'حقن فيلر تكساس وتحديد الفك والذقن (Jawline & Chin Contouring)', category: 'injection', deviceOrMaterial: 'Juvederm Volux / Teosyal Ultra Deep', targetArea: 'Mandibular Angle & Chin', parameters: '2.0 - 3.0 ml Cannula 22G', fee: 450000 },
      { name: 'حقن بوتوكس كامل الوجه (Full Face Botox — 3 Zones)', category: 'injection', deviceOrMaterial: 'Allergan Botox / Dysport', targetArea: 'Forehead, Glabella, Crow’s Feet', parameters: '50 Units Total', fee: 200000 },
      { name: 'حقن بوتوكس فرط التعرق (Hyperhidrosis Botox)', category: 'injection', deviceOrMaterial: 'Allergan Botox', targetArea: 'Bilateral Axillae / Palms', parameters: '100 Units Total', fee: 300000 },
      { name: 'شد الوجه بالخيوط التجميلية (PDO / Aptos Thread Lift)', category: 'surgical_aesthetic', deviceOrMaterial: 'Aptos Visage / Mint PDO Cog Threads', targetArea: 'Midface & Jawline', parameters: '4 - 8 Threads', fee: 500000 },
      { name: 'تجميل الأنف الجراحي (Open/Closed Septorhinoplasty)', category: 'surgical_aesthetic', deviceOrMaterial: 'Piezo Ultrasonic Rhinoplasty', targetArea: 'Nasal Dorsum, Tip & Septum', parameters: 'General Anesthesia', fee: 2500000 },
      { name: 'تجميل الجفون العلوي (Upper Blepharoplasty)', category: 'surgical_aesthetic', deviceOrMaterial: 'Micro-surgical + 6-0 Prolene', targetArea: 'Bilateral Upper Eyelids', parameters: 'Local Anesthesia', fee: 750000 },
      { name: 'شفط الدهون ونحت القوام بالفيزر (VASER Liposuction)', category: 'surgical_aesthetic', deviceOrMaterial: 'VASERlipo Ultrasound System', targetArea: 'Abdomen, Flanks & Back', parameters: 'Tumescent + High-Def', fee: 3000000 },
    ],
    commonDiagnostics: [
      { type: 'lab', name: 'تحاليل ما قبل العمليات الجراحية (CBC, PT/PTT/INR, Viral Screen, FBS, RFT, LFT)', urgency: 'routine' },
      { type: 'radiology', name: 'أشعة مقطعية للأنف والجيوب الأنفية (CT Paranasal Sinuses & Nasal Bone)', urgency: 'routine' },
      { type: 'radiology', name: 'سونار جدار البطن لنفي الفتق قبل الشفط (Abdominal Wall Ultrasound)', urgency: 'routine' },
      { type: 'pathology', name: 'فحص نسيجي لآفة جلدية مستأصلة (Excisional Skin Lesion Histopathology)', urgency: 'routine' },
    ],
    commonMedications: [
      { drugName: 'Augmentin 1g Tab', genericName: 'Amoxicillin + Clavulanic Acid', form: 'Tab', dosage: '1000 mg', frequency: 'مرتين يومياً', duration: '7 أيام', instructions: 'بعد الطعام', maxSingleDoseMg: 1000, maxDailyDoseMg: 3000, lethalDoseMg: 15000 },
      { drugName: 'Reparil-Dragees Tab', genericName: 'Aescin', form: 'Tab', dosage: '40 mg', frequency: '3 مرات يومياً', duration: '7 أيام', instructions: 'لتقليل التورم والوذمة بعد الإجراء', maxSingleDoseMg: 40, maxDailyDoseMg: 120, lethalDoseMg: 1500 },
      { drugName: 'Arnica Montana / Thrombophob Gel', genericName: 'Heparinoid', form: 'Gel', dosage: 'دهن موضعي', frequency: 'مرتين يومياً', duration: '5 أيام', instructions: 'على مناطق الكدمات بلطف' },
      { drugName: 'Fucidin H Cream', genericName: 'Fusidic Acid + Hydrocortisone', form: 'Cream', dosage: 'طبقة رقيقة', frequency: 'مرتين يومياً', duration: '5 أيام', instructions: 'على مكان الغرز أو الحقن' },
    ],
  },

  // 4. أمراض القلب والأوعية الدموية (Cardiology)
  cardiology: {
    id: 'cardiology',
    nameAr: 'أمراض القلب والأوعية الدموية',
    nameEn: 'Cardiology & Vascular Medicine',
    accentColor: '#DC2626',
    secondaryAccent: '#B91C1C',
    primary3DModel: 'cardiac_heart',
    enableBeforeAfterGallery: false,
    enableLaserAndInjections: false,
    enablePediatricsTools: false,
    chiefComplaintsTemplates: [
      'ألم ضاغط في منتصف الصدر يمتد إلى الكتف الأيسر أو الفك يزداد مع الجهد — Exertional retrosternal chest pain radiating to left arm/jaw',
      'ضيق في التنفس عند المشي أو صعود الدرج مع تورم في الكاحلين — Exertional dyspnea (NYHA II-III) with bilateral ankle edema',
      'خفقان وتسارع مفاجئ في ضربات القلب مع دوخة — Paroxysmal palpitations with presyncope',
      'ارتفاع ضغط الدم غير المسيطر عليه رغم استخدام العلاج — Uncontrolled hypertension despite combination therapy',
      'متابعة دورية بعد القسطرة القلبية أو زرع الشبكات التاجية (Stents) — Post-PCI / coronary stenting routine follow-up',
      'ضيق نفس ليلي مفاجئ والحاجة لوسائد متعددة عند النوم — Orthopnea and paroxysmal nocturnal dyspnea (PND)',
      'نوبة إغماء أو فقدان وعي عابر أثناء الوقوف أو الجهد — Exertional or vasovagal syncope evaluation',
    ],
    historyTemplates: [
      '58-year-old hypertensive, diabetic, ex-smoker presenting with central chest heaviness on walking 200 meters, relieved by rest within 5 minutes.',
      'Known IHD s/p PCI to LAD 1 year ago; compliant with dual antiplatelet therapy; denies rest angina.',
      'History of intermittent palpitations lasting 20-30 minutes; no syncope; consumes 4 cups of coffee daily.',
    ],
    examinationTemplates: [
      'Alert, no acute distress at rest. JVP not elevated. S1, S2 audible with soft systolic murmur at apex. Clear lung bases. No peripheral pitting edema.',
      'BP elevated; irregular-irregular pulse; bilateral basal fine crackles; mild bilateral ankle edema (+1).',
      'Normal peripheral pulses; no carotid bruits; apex beat displaced to 6th ICS anterior axillary line.',
    ],
    diagnosesTemplates: [
      'Essential Hypertension — ارتفاع ضغط الدم الأساسي (I10)',
      'Stable Angina Pectoris / Ischemic Heart Disease — الذبحة الصدرية المستقرة / نقص التروية (I20.9)',
      'Heart Failure with Reduced Ejection Fraction — HFrEF — قصور القلب (I50.2)',
      'Atrial Fibrillation — الرجفان الأذيني (I48.91)',
      'Dyslipidemia — اضطراب دهون الدم (E78.5)',
      'Unstable Angina / Acute Coronary Syndrome Rule-Out — ذبحة صدرية غير مستقرة (I20.0)',
    ],
    clinicalAdviceTemplates: [
      'تقليل ملح الطعام والدهون المشبعة، والامتناع التام عن التدخين ومراقبة الضغط والنبض يومياً.',
      'عدم إيقاف مميعات الدم (الأسبرين أو البلافكس) نهائياً دون استشارة طبيب القلب.',
      'التوجه للطوارئ فوراً عند حدوث ألم صدري مستمر لأكثر من 15 دقيقة مع تعرق أو ضيق نفس.',
    ],
    proceduresTemplates: [
      { name: 'تخطيط القلب الكهربائي (12-Lead ECG)', category: 'general_procedure', deviceOrMaterial: 'Digital ECG 12-Channel', fee: 15000 },
      { name: 'إيكو القلب الملون (Transthoracic Echocardiography - Doppler)', category: 'general_procedure', deviceOrMaterial: 'GE Vivid E95 Echo', fee: 50000 },
      { name: 'فحص الجهد القلبي (Treadmill Exercise Stress Test)', category: 'general_procedure', deviceOrMaterial: 'Bruce Protocol Treadmill', fee: 60000 },
      { name: 'جهاز هولتر لمراقبة النبض 24-48 ساعة (24h Holter ECG Monitor)', category: 'general_procedure', deviceOrMaterial: '3-Channel Digital Holter', fee: 75000 },
    ],
    commonDiagnostics: [
      { type: 'lab', name: 'إنزيمات القلب (High-Sensitivity Troponin I, CK-MB, BNP/NT-proBNP)', urgency: 'urgent' },
      { type: 'lab', name: 'ملف الدهون ووظائف الكلى والشوارد (Lipid Profile, RFT, Electrolytes, HbA1c)', urgency: 'routine' },
      { type: 'radiology', name: 'قسطرة الشرايين التاجية التشخيصية / المفراس الملون (CT Coronary Angiography)', urgency: 'routine' },
      { type: 'radiology', name: 'أشعة الصدر لقياس حجم القلب والاحتقان الرئوي (Chest X-Ray PA)', urgency: 'routine' },
    ],
    commonMedications: [
      { drugName: 'Aspirin Protect 100mg Tab', genericName: 'Acetylsalicylic Acid', form: 'Tab', dosage: '100 mg', frequency: 'مرة واحدة يومياً بعد الغداء', duration: 'مستمر', instructions: 'بعد الطعام', maxSingleDoseMg: 325, maxDailyDoseMg: 4000, lethalDoseMg: 20000 },
      { drugName: 'Plavix 75mg Tab', genericName: 'Clopidogrel', form: 'Tab', dosage: '75 mg', frequency: 'مرة واحدة يومياً', duration: 'مستمر', instructions: 'حسب إرشادات الطبيب', maxSingleDoseMg: 300, maxDailyDoseMg: 600, lethalDoseMg: 3000 },
      { drugName: 'Concor 5mg Tab', genericName: 'Bisoprolol', form: 'Tab', dosage: '5 mg', frequency: 'مرة واحدة صباحاً', duration: 'مستمر', instructions: 'مراقبة النبض والضغط', maxSingleDoseMg: 10, maxDailyDoseMg: 20, lethalDoseMg: 200 },
      { drugName: 'Crestor 20mg Tab', genericName: 'Rosuvastatin', form: 'Tab', dosage: '20 mg', frequency: 'مرة واحدة مساءً', duration: 'مستمر', instructions: 'ليلاً', maxSingleDoseMg: 40, maxDailyDoseMg: 40, lethalDoseMg: 800 },
      { drugName: 'Entresto 49/51mg Tab', genericName: 'Sacubitril / Valsartan', form: 'Tab', dosage: '100 mg', frequency: 'مرتين يومياً', duration: 'مستمر', instructions: 'مراقبة الضغط والبوتاسيوم', maxSingleDoseMg: 200, maxDailyDoseMg: 400, lethalDoseMg: 2400 },
      { drugName: 'Eliquis 5mg Tab', genericName: 'Apixaban', form: 'Tab', dosage: '5 mg', frequency: 'مرتين يومياً', duration: 'مستمر', instructions: 'مضاد تخثر فموي', maxSingleDoseMg: 10, maxDailyDoseMg: 20, lethalDoseMg: 200 },
    ],
    redFlags: [
      {
        id: 'rf-card-acs',
        titleAr: 'اشتباه متلازمة الشريان التاجي الحادة (ACS)',
        titleEn: 'Suspected Acute Coronary Syndrome (ACS)',
        keywords: ['chest pain', 'الم صدر', 'تعرق', 'diaphoresis', 'ضيق نفس', 'فك'],
        recommendedActionAr: 'أجرِ ECG فوري خلال 10 دقائق وافحص Troponin.',
        recommendedActionEn: 'Perform immediate 12-lead ECG (<10 min) and check high-sensitivity Troponin.',
      },
    ],
  },

  // 5. طب وجراحة العيون (Ophthalmology)
  ophthalmology: {
    id: 'ophthalmology',
    nameAr: 'طب وجراحة العيون',
    nameEn: 'Ophthalmology & Eye Surgery',
    accentColor: '#0EA5E9',
    secondaryAccent: '#0284C7',
    primary3DModel: 'ocular_eye',
    enableBeforeAfterGallery: false,
    enableLaserAndInjections: false,
    enablePediatricsTools: false,
    chiefComplaintsTemplates: [
      'ضعف وتشوش تدريجي في الرؤية البعيدة أو القريبة — Progressive blurred distance/near visual acuity',
      'جفاف وحرقة واحمرار في العين مع إجهاد الشاشات — Ocular dryness, burning, redness, and digital eye strain',
      'غشاوة وضبابية في الرؤية بسبب الساد (الماء الأبيض) — Cloudy vision and glare suggestive of cataract',
      'فحص شبكية العين الدوري لمرضى السكري وارتفاع الضغط — Routine diabetic & hypertensive fundus screening',
      'استشارة تصحيح البصر بالليزك / الفيمتو سمايل (LASIK / Femto-SMILE) — Refractive laser vision correction evaluation',
      'ظهور ذبابات طائرة أو ومضات ضوئية مفاجئة في مجال الرؤية — Acute onset floaters and photopsia',
      'ألم شديد في العين مع صداع وهالات ملونة حول الأضواء — Acute ocular pain, headache, and colored halos',
      'إفرازات قيحية والتصاق الجفون صباحاً — Mucopurulent ocular discharge and morning eyelid crusting',
    ],
    historyTemplates: [
      'Gradual painless diminution of vision in both eyes over 1 year, worse at night while driving.',
      'Type 2 diabetes mellitus for 10 years; last dilated fundus exam was 18 months ago.',
      'Prolonged computer/mobile use >8 hours/day with gritty sensation and tearing.',
    ],
    examinationTemplates: [
      'VA: 6/6 OD, 6/9 OS. Cornea clear, anterior chamber deep and quiet, pupils round and reactive. Lens clear. Fundus: normal optic disc and macula.',
      'Nuclear sclerosis grade II cataract; IOP 16 mmHg OU by applanation tonometry.',
      'Conjunctival injection with follicular reaction; tear break-up time (TBUT) < 5 seconds.',
    ],
    diagnosesTemplates: [
      'Refractive Error — Myopia / Astigmatism — خطأ انكساري: قصر نظر / استكماتيزم (H52.1)',
      'Dry Eye Syndrome / Blepharitis — جفاف العين والتهاب الجفون (H04.12)',
      'Senile Cataract — الساد / الماء الأبيض (H25.9)',
      'Diabetic Retinopathy — اعتلال الشبكية السكري (E11.31)',
      'Primary Open-Angle Glaucoma — الزرق / ارتفاع ضغط العين (H40.11)',
      'Acute Bacterial / Viral Conjunctivitis — التهاب الملتحمة الحاد (H10.9)',
    ],
    clinicalAdviceTemplates: [
      'تطبيق قاعدة 20-20-20 لإراحة العين أثناء استخدام الشاشات واستعمال القطرات المرطبة الخالية من المواد الحافظة.',
      'الالتزام التام بقطرات خفض ضغط العين في مواعيدها المحددة يومياً دون انقطاع.',
      'عدم فرك العين وتجنب دخول الماء أو الغبار لمدة أسبوعين بعد عملية الساد أو الليزك.',
    ],
    proceduresTemplates: [
      { name: 'فحص البصر بالكمبيوتر وقياس ضغط العين (Auto-Refraction & Tonometry)', category: 'general_procedure', fee: 25000 },
      { name: 'تصوير الشبكية المقطعي (OCT Macula & Optic Nerve)', category: 'general_procedure', deviceOrMaterial: 'Zeiss Cirrus HD-OCT', fee: 60000 },
      { name: 'عملية سحب الماء الأبيض بالفاكو وزرع عدسة (Phacoemulsification + IOL)', category: 'general_procedure', deviceOrMaterial: 'Alcon Centurion + Foldable IOL', fee: 850000 },
      { name: 'تصحيح البصر بالفيمتو ليزك (Femto-LASIK)', category: 'laser', deviceOrMaterial: 'WaveLight EX500 Excimer Laser', fee: 1200000 },
    ],
    commonDiagnostics: [
      { type: 'radiology', name: 'تصوير طبوغرافيا القرنية (Pentacam Corneal Topography)', urgency: 'routine' },
      { type: 'radiology', name: 'فحص الساحة البصرية (Visual Field Perimetry)', urgency: 'routine' },
      { type: 'lab', name: 'فحص السكر التراكمي (HbA1c & FBS)', urgency: 'routine' },
    ],
    commonMedications: [
      { drugName: 'Systane Ultra Eye Drops', genericName: 'Polyethylene Glycol + Propylene Glycol', form: 'Drops', dosage: '1-2 قطرة', frequency: '4 مرات يومياً', duration: '30 يوم', instructions: 'مرطب للعين' },
      { drugName: 'Vigamox 0.5% Eye Drops', genericName: 'Moxifloxacin', form: 'Drops', dosage: '1 قطرة', frequency: '4 مرات يومياً', duration: '7 أيام', instructions: 'مضاد حيوي موضعي' },
      { drugName: 'Tobradex Eye Drops', genericName: 'Tobramycin + Dexamethasone', form: 'Drops', dosage: '1 قطرة', frequency: '3 مرات يومياً', duration: '7 أيام', instructions: 'رج العبوة جيداً قبل الاستخدام' },
      { drugName: 'Xalatan 0.005% Eye Drops', genericName: 'Latanoprost', form: 'Drops', dosage: '1 قطرة', frequency: 'مرة واحدة مساءً', duration: 'مستمر', instructions: 'يحفظ في الثلاجة قبل الفتح' },
    ],
  },

  // 6. طب الأعصاب (Neurology)
  neurology: {
    id: 'neurology',
    nameAr: 'طب الدماغ والأعصاب',
    nameEn: 'Neurology',
    accentColor: '#4F46E5',
    secondaryAccent: '#4338CA',
    primary3DModel: 'neuro_brain_spine',
    enableBeforeAfterGallery: false,
    enableLaserAndInjections: false,
    enablePediatricsTools: false,
    chiefComplaintsTemplates: [
      'صداع نصفي نابض متكرر مصحوب بغثيان وتحسس من الضوء والصوت — Recurrent pulsatile migraine with photophobia & nausea',
      'خدر وتنميل في الأطراف مع ضعف في قوة القبضة أو المشي — Distal limb paresthesia and progressive weakness',
      'نوبات دوار وعدم توازن عند تغيير وضعية الرأس — Positional vertigo and gait imbalance',
      'متابعة نوبات الصرع أو التشنجات العصبية — Epilepsy / seizure disorder follow-up',
      'ضعف مفاجئ في نصف الوجه (شلل العصب السابع / Bell’s Palsy) — Acute unilateral facial droop (Bell’s Palsy)',
      'رعشة في اليدين وبطء في الحركة وتيبس العضلات — Resting hand tremor, bradykinesia, and rigidity',
    ],
    historyTemplates: [
      'Unilateral throbbing headache lasting 12-24 hours, 4 episodes/month, preceded by visual scintillating scotoma.',
      'Long-standing diabetic patient with stocking-glove burning paresthesia worse at night.',
      'Sudden onset right facial asymmetry noticed upon waking 24 hours ago; no limb weakness or dysarthria.',
    ],
    examinationTemplates: [
      'Conscious, oriented x3. Cranial nerves II-XII intact. Motor power 5/5 in all four limbs. DTRs +2 symmetric. Plantar flexor bilaterally. Normal gait and coordination.',
      'Left lower motor neuron facial nerve palsy (House-Brackmann Grade III); intact extraocular movements.',
      'Reduced vibration and pinprick sensation up to mid-shin bilaterally; absent ankle jerks.',
    ],
    diagnosesTemplates: [
      'Migraine without/with Aura — الشقيقة / الصداع النصفي (G43.9)',
      'Tension-Type Headache — الصداع التوتري (G44.2)',
      'Peripheral Neuropathy — اعتلال الأعصاب المحيطية (G62.9)',
      'Bell’s Palsy — Idiopathic Facial Nerve Palsy — شلل العصب السابع (G51.0)',
      'Epilepsy / Seizure Disorder — الصرع (G40.9)',
      'Benign Paroxysmal Positional Vertigo (BPPV) — الدوار الموضعي الحميد (H81.1)',
    ],
    clinicalAdviceTemplates: [
      'تنظيم ساعات النوم، شرب الماء الكافي، وتجنب محفزات الصداع النصفي (السهر، الجوع الطويل، الكافيين الزائد).',
      'حماية العين المصابة بشلل العصب السابع بقطرات مرطبة نهاراً ومرهم ليلاً مع تمارين عضلات الوجه.',
      'عدم التوقف المفاجئ عن أدوية الصرع أو الأعصاب والالتزام بمواعيد الجرعات بدقة.',
    ],
    proceduresTemplates: [
      { name: 'تخطيط الدماغ الكهربائي (Digital Video EEG)', category: 'general_procedure', fee: 50000 },
      { name: 'تخطيط الأعصاب والعضلات (NCS & EMG Study)', category: 'general_procedure', fee: 75000 },
      { name: 'حقن بوتوكس للشقيقة المزمنة (Chronic Migraine Botox Protocol)', category: 'injection', deviceOrMaterial: 'Allergan Botox 155U', fee: 350000 },
    ],
    commonDiagnostics: [
      { type: 'radiology', name: 'رنين مغناطيسي للدماغ (Brain MRI with/without Contrast)', urgency: 'routine' },
      { type: 'lab', name: 'فحص فيتامين B12 ووظائف الغدة الدرقية (Vitamin B12, TSH, HbA1c)', urgency: 'routine' },
    ],
    commonMedications: [
      { drugName: 'Imigran 50mg Tab', genericName: 'Sumatriptan', form: 'Tab', dosage: '50 mg', frequency: 'عند بداية نوبة الشقيقة', duration: 'عند اللزوم', instructions: 'الحد الأقصى حبتين خلال 24 ساعة', maxSingleDoseMg: 100, maxDailyDoseMg: 200, lethalDoseMg: 1500 },
      { drugName: 'Neurobion Tab', genericName: 'Vitamin B1 + B6 + B12', form: 'Tab', dosage: '1 حبة', frequency: 'مرتين يومياً', duration: '30 يوم', instructions: 'بعد الطعام' },
      { drugName: 'Lyrica 75mg Cap', genericName: 'Pregabalin', form: 'Cap', dosage: '75 mg', frequency: 'مرتين يومياً', duration: '30 يوم', instructions: 'قد يسبب النعاس', maxSingleDoseMg: 300, maxDailyDoseMg: 600, lethalDoseMg: 6000 },
      { drugName: 'Keppra 500mg Tab', genericName: 'Levetiracetam', form: 'Tab', dosage: '500 mg', frequency: 'مرتين يومياً', duration: 'مستمر', maxSingleDoseMg: 1500, maxDailyDoseMg: 3000, lethalDoseMg: 30000 },
    ],
  },

  // 7. جراحة الجملة العصبية (Neurosurgery)
  neurosurgery: {
    id: 'neurosurgery',
    nameAr: 'جراحة الدماغ والعمود الفقري',
    nameEn: 'Neurosurgery & Spine Surgery',
    accentColor: '#3730A3',
    secondaryAccent: '#312E81',
    primary3DModel: 'neuro_brain_spine',
    enableBeforeAfterGallery: false,
    enableLaserAndInjections: false,
    enablePediatricsTools: false,
    chiefComplaintsTemplates: [
      'ألم أسفل الظهر يمتد إلى الساق والقدم (عرق النسا / انزلاق غضروفي قطني L4-L5 / L5-S1) — Low back pain radiating to lower limb (Sciatica)',
      'ألم في الرقبة يمتد إلى الكتف والذراع مع تنميل الأصابع (انزلاق عنقي) — Cervical radiculopathy with upper limb paresthesia',
      'تنميل وثقل في الساقين يزداد مع المشي ويتحسن بالجلوس (تضيق القناة الشوكية) — Neurogenic claudication',
      'متابعة أورام الدماغ أو استسقاء الدماغ أو إصابات الرأس — Brain tumor / hydrocephalus / head trauma follow-up',
    ],
    historyTemplates: [
      'Low back pain radiating down posterolateral right thigh and calf to dorsum of foot for 6 weeks; no bowel/bladder incontinence.',
      'Neck pain radiating to left C6 dermatome with hand grip weakness for 3 weeks.',
    ],
    examinationTemplates: [
      'Positive Straight Leg Raise (SLR) test at 40 degrees on the right; mild weakness in right EHL (4/5); diminished right ankle jerk.',
      'Positive Spurling test on left; intact perianal sensation and normal anal sphincter tone.',
    ],
    diagnosesTemplates: [
      'Lumbar Disc Herniation L4-L5 / L5-S1 with Radiculopathy — انزلاق غضروفي قطني (M51.16)',
      'Cervical Spondylotic Myelopathy / Radiculopathy — انزلاق غضروفي عنقي (M50.12)',
      'Lumbar Spinal Canal Stenosis — تضيق القناة الشوكية القطنية (M48.06)',
      'Spondylolisthesis — انزلاق الفقرات (M43.16)',
    ],
    clinicalAdviceTemplates: [
      'تجنب حمل الأوزان الثقيلة والانحناء المفاجئ للأمام، والنوم على فرشة طبية متوسطة الصلابة.',
      'مراجعة الطوارئ فوراً عند حدوث احتباس أو سلس في البول أو خدر في منطقة السرج (Cauda Equina Red Flags).',
    ],
    proceduresTemplates: [
      { name: 'حقن جذور الأعصاب فوق الجافية (Epidural Steroid Nerve Root Block)', category: 'general_procedure', fee: 200000 },
      { name: 'رفع الانزلاق الغضروفي بالميكروسكوب / المنظار (Microdiscectomy)', category: 'general_procedure', fee: 2500000 },
      { name: 'تثبيت الفقرات بالبراغي الطبية (Posterior Spinal Fixation)', category: 'general_procedure', fee: 4500000 },
    ],
    commonDiagnostics: [
      { type: 'radiology', name: 'رنين مغناطيسي للفقرات القطنية أو العنقية (Lumbosacral / Cervical Spine MRI)', urgency: 'routine' },
      { type: 'radiology', name: 'مفراس حلزوني للدماغ أو العمود الفقري (CT Scan)', urgency: 'urgent' },
      { type: 'pathology', name: 'خزعة نسيجية لورم دماغي أو شوكي (Neuropathology Biopsy)', urgency: 'routine' },
    ],
    commonMedications: [
      { drugName: 'Arcoxia 90mg Tab', genericName: 'Etoricoxib', form: 'Tab', dosage: '90 mg', frequency: 'مرة واحدة يومياً بعد الطعام', duration: '10 أيام', maxSingleDoseMg: 120, maxDailyDoseMg: 120, lethalDoseMg: 1200 },
      { drugName: 'Sirdalud 4mg Tab', genericName: 'Tizanidine', form: 'Tab', dosage: '4 mg', frequency: 'مساءً قبل النوم', duration: '10 أيام', maxSingleDoseMg: 8, maxDailyDoseMg: 36, lethalDoseMg: 200 },
      { drugName: 'Gabapentin 300mg Cap', genericName: 'Gabapentin', form: 'Cap', dosage: '300 mg', frequency: 'مرتين يومياً', duration: '30 يوم', maxSingleDoseMg: 1200, maxDailyDoseMg: 3600, lethalDoseMg: 40000 },
    ],
  },

  // 8. الجراحة العامة (General Surgery)
  general_surgery: {
    id: 'general_surgery',
    nameAr: 'الجراحة العامة والمنظارية',
    nameEn: 'General & Laparoscopic Surgery',
    accentColor: '#0F766E',
    secondaryAccent: '#115E59',
    primary3DModel: 'surgical_visceral',
    enableBeforeAfterGallery: false,
    enableLaserAndInjections: false,
    enablePediatricsTools: false,
    chiefComplaintsTemplates: [
      'ألم في أعلى البطن الأيمن يزداد بعد الأكلات الدسمة — Right hypochondrial biliary colic post fatty meals',
      'ألم حاد في البطن يبدأ حول السرة ثم ينتقل لأسفل البطن الأيمن — Acute migratory abdominal pain to RIF (Appendicitis rule-out)',
      'انتفاخ وتمدد في البطن مع إمساك وقيء — Abdominal distension with obstipation and bilious vomiting',
      'تورم في المنطقة الإربية أو السرة يظهر مع السعال والوقوف — Reducible inguinal / umbilical swelling with cough impulse',
      'ألم ونزيف شرجي أثناء التغوط — Painful perianal bleeding during defecation (Hemorrhoids / Fissure)',
      'كتلة في الثدي أو الغدة الدرقية تحتاج تقييم جراحي — Breast lump or thyroid nodule surgical evaluation',
      'تورم مؤلم مع إفرازات في منطقة العصعص — Sacrococcygeal pilonidal sinus discharge and swelling',
    ],
    historyTemplates: [
      'Recurrent episodes of postprandial right upper quadrant pain radiating to right scapula; no jaundice or fever.',
      '24-hour history of periumbilical pain migrating to right iliac fossa with anorexia and low-grade fever.',
      'Noticed right groin bulge for 8 months, increasing on straining and disappearing when lying flat.',
    ],
    examinationTemplates: [
      'Abdomen soft, lax; positive Murphy’s sign in RHC; reducible right inguinal hernia with positive cough impulse.',
      'Tenderness and guarding at McBurney’s point in RIF, positive Rovsing’s sign.',
      'Abdominal distension with hyperactive high-pitched bowel sounds; empty rectum on DRE.',
    ],
    diagnosesTemplates: [
      'Calculous Cholecystitis / Cholelithiasis — حصى والتهاب المرارة (K80.2)',
      'Acute Appendicitis — التهاب الزائدة الدودية الحاد (K35.80)',
      'Inguinal / Umbilical Hernia — فتق إربي / سري (K40.90)',
      'Internal/External Hemorrhoids & Anal Fissure — بواسير وشرخ شرجي (K64.9)',
      'Pilonidal Sinus — الناسور العصعصي (L05.91)',
      'Subacute Intestinal Obstruction — انسداد الأمعاء تحت الحاد (K56.60)',
      'Multinodular Goiter / Thyroid Nodule — تضخم وعقد الغدة الدرقية (E04.2)',
    ],
    clinicalAdviceTemplates: [
      'تجنب الأطعمة الدسمة والمقلية والبهارات لحين إجراء عملية استئصال المرارة.',
      'الإكثار من الألياف والسوائل وتجنب الإمساك والجلوس الطويل بعد عمليات الشرج.',
      'مراجعة الطوارئ فوراً عند حدوث ألم شديد مفاجئ في الفتق مع عدم إمكانية إرجاعه أو قيء.',
    ],
    proceduresTemplates: [
      { name: 'استئصال المرارة بالمنظار (Laparoscopic Cholecystectomy)', category: 'general_procedure', fee: 1500000 },
      { name: 'إصلاح الفتق بالشبكة (Mesh Hernioplasty)', category: 'general_procedure', fee: 1000000 },
      { name: 'عملية البواسير أو الناسور بالليزر (Laser Hemorrhoidoplasty / FiLaC)', category: 'laser', fee: 850000 },
      { name: 'استئصال الزائدة الدودية بالمنظار (Laparoscopic Appendectomy)', category: 'general_procedure', fee: 1200000 },
    ],
    commonDiagnostics: [
      { type: 'radiology', name: 'سونار البطن والحوض (Abdominal & Pelvic Ultrasound)', urgency: 'routine' },
      { type: 'lab', name: 'تحاليل ما قبل العملية (CBC, LFT, RFT, Coagulation Profile, Viral Screen)', urgency: 'routine' },
      { type: 'radiology', name: 'مفراس البطن والحوض بالصبغة (Contrast-Enhanced CT Abdomen & Pelvis)', urgency: 'urgent' },
      { type: 'pathology', name: 'خزعة الإبرة الدقيقة أو الفحص النسيجي بعد الاستئصال (FNAC / Excisional Histopathology)', urgency: 'routine' },
    ],
    commonMedications: [
      { drugName: 'Augmentin 1g Tab', genericName: 'Amoxicillin + Clavulanic Acid', form: 'Tab', dosage: '1000 mg', frequency: 'مرتين يومياً', duration: '7 أيام', maxSingleDoseMg: 1000, maxDailyDoseMg: 3000, lethalDoseMg: 15000 },
      { drugName: 'Daflon 500mg Tab', genericName: 'Diosmin + Hesperidin', form: 'Tab', dosage: '500 mg', frequency: 'مرتين يومياً', duration: '14 يوم', maxSingleDoseMg: 1000, maxDailyDoseMg: 3000, lethalDoseMg: 15000 },
      { drugName: 'Procto-Glyvenol Cream', genericName: 'Tribenoside + Lidocaine', form: 'Cream', dosage: 'موضعي', frequency: 'مرتين يومياً', duration: '10 أيام' },
      { drugName: 'Ciproxin 500mg Tab', genericName: 'Ciprofloxacin', form: 'Tab', dosage: '500 mg', frequency: 'مرتين يومياً', duration: '7 أيام', maxSingleDoseMg: 750, maxDailyDoseMg: 1500, lethalDoseMg: 10000 },
    ],
  },

  // 9. جراحة العظام والمفاصل (Orthopedics)
  orthopedics: {
    id: 'orthopedics',
    nameAr: 'جراحة العظام والمفاصل والكسور',
    nameEn: 'Orthopedics & Sports Medicine',
    accentColor: '#D97706',
    secondaryAccent: '#B45309',
    primary3DModel: 'orthopedic_msk',
    enableBeforeAfterGallery: false,
    enableLaserAndInjections: false,
    enablePediatricsTools: false,
    chiefComplaintsTemplates: [
      'ألم وتيبس في مفصل الركبة يزداد عند صعود الدرج والجلوس الطويل — Knee joint pain & stiffness aggravated by stairs',
      'ألم في الكتف مع صعوبة في رفع الذراع — Shoulder pain with restricted overhead abduction',
      'إصابة رياضية والتواء في الكاحل أو الركبة — Acute sports ankle/knee sprain and swelling',
      'ألم كعب القدم الصباحي — Morning plantar heel pain (Plantar fasciitis)',
      'تنميل وألم في أصابع اليد يزداد ليلاً (متلازمة النفق الرسغي) — Nocturnal hand paresthesia (Carpal tunnel)',
    ],
    historyTemplates: [
      'Chronic bilateral knee pain (right > left) for 2 years, morning stiffness < 15 min, difficulty praying and climbing stairs.',
      'Twisting injury to left knee during football match 2 days ago followed by immediate joint swelling.',
    ],
    examinationTemplates: [
      'Mild effusion in right knee joint, crepitus on flexion-extension, intact ACL/PCL (negative Lachman), medial joint line tenderness.',
      'Positive Hawkins-Kennedy and Neer impingement signs on right shoulder; intact distal neurovascular status.',
    ],
    diagnosesTemplates: [
      'Knee Osteoarthritis — Grade II/III — سوفان / خشونة مفصل الركبة (M17.11)',
      'Rotator Cuff Tendinitis / Impingement — التهاب أوتار الكتف (M75.1)',
      'Plantar Fasciitis / Calcaneal Spur — التهاب اللفافة الأخمصية (M72.2)',
      'Vitamin D Deficiency & Osteopenia — نقص فيتامين D وهشاشة العظام (E55.9)',
      'Medial Meniscus Tear / ACL Sprain — تمزق الغضروف الهلالي / الرباط الصليبي (S83.2)',
    ],
    clinicalAdviceTemplates: [
      'تقوية عضلات الفخذ الرباعية، تخفيف الوزن، وتجنب الجلوس بوضعية القرفصاء أو ثني الركبة الحاد.',
      'استخدام حذاء طبي مريح مبطن للكعب وتطبيق تمارين إطالة اللفافة الأخمصية صباحاً.',
    ],
    proceduresTemplates: [
      { name: 'حقن الزيت / الهيالورونيك أسيد في الركبة (Intra-articular Hyaluronic Acid)', category: 'injection', fee: 150000 },
      { name: 'حقن البلازما الغنية بالصفائح للمفاصل (Joint PRP Injection)', category: 'injection', fee: 125000 },
      { name: 'تجبير الكسور بالجبس الخفيف (Fiberglass Cast Immobilization)', category: 'general_procedure', fee: 75000 },
    ],
    commonDiagnostics: [
      { type: 'radiology', name: 'أشعة سينية للمفصل بوضعية الوقوف (Weight-Bearing X-Ray AP & Lateral)', urgency: 'routine' },
      { type: 'radiology', name: 'رنين مغناطيسي للركبة أو الكتف (Joint MRI)', urgency: 'routine' },
      { type: 'lab', name: 'فحص فيتامين D3 والكالسيوم وحمض اليوريك (Vit D3, Calcium, Uric Acid, RF)', urgency: 'routine' },
    ],
    commonMedications: [
      { drugName: 'Celebrex 200mg Cap', genericName: 'Celecoxib', form: 'Cap', dosage: '200 mg', frequency: 'مرة أو مرتين يومياً بعد الطعام', duration: '10 أيام', maxSingleDoseMg: 200, maxDailyDoseMg: 400, lethalDoseMg: 3000 },
      { drugName: 'D-Cure 25,000 IU Ampoule', genericName: 'Cholecalciferol', form: 'Oral Amp', dosage: '25,000 IU', frequency: 'أسبوعياً', duration: '8 أسابيع' },
      { drugName: 'Voltaren Emulgel 2%', genericName: 'Diclofenac Diethylamine', form: 'Gel', dosage: 'دهن موضعي', frequency: '3 مرات يومياً', duration: '14 يوم' },
    ],
  },

  // 10. طب الأطفال (Pediatrics) — يستبدل 3D بمخططات النمو والجرعات واللقاحات
  pediatrics: {
    id: 'pediatrics',
    nameAr: 'طب الأطفال وحديثي الولادة',
    nameEn: 'Pediatrics & Neonatology',
    accentColor: '#10B981',
    secondaryAccent: '#059669',
    primary3DModel: 'none',
    enableBeforeAfterGallery: false,
    enableLaserAndInjections: false,
    enablePediatricsTools: true,
    chiefComplaintsTemplates: [
      'ارتفاع في درجة الحرارة مع سعال وسيلان أنف — Fever, rhinorrhea, and acute cough (URTI)',
      'إسهال متكرر وقيء مع قلة الرضاعة أو الشهية — Acute watery diarrhea and vomiting (Gastroenteritis)',
      'متابعة النمو والوزن والطول وجدول اللقاحات الدوري للرضيع — Routine well-child growth & immunization checkup',
      'صفير في الصدر وضيق تنفس — Expiratory wheezing and tachypnea (Bronchiolitis / Asthma)',
      'مغص وغازات متكررة عند الرضيع — Infantile colic and abdominal bloating',
      'طفح جلدي مع حمى عند الطفل — Febrile maculopapular / viral exanthem rash',
      'ألم في الأذن وبكاء ليلي متكرر بعد الرشح — Nocturnal otalgia and irritability post-rhinitis',
      'اصفرار الجلد والعينين عند حديث الولادة — Neonatal jaundice evaluation',
    ],
    historyTemplates: [
      '18-month-old toddler with 2-day history of fever (38.8°C), watery diarrhea (5x/day), tolerating oral fluids, good urine output.',
      '6-month-old infant brought for routine growth monitoring and 6-month vaccination; exclusively breastfed + starting solids.',
      '3-year-old child with nocturnal dry cough and audible wheezing triggered by weather change; family history of asthma.',
    ],
    examinationTemplates: [
      'Active, alert child, good hydration, capillary refill < 2 sec. Throat mildly congested, TMs clear bilaterally. Chest clear with equal bilateral air entry. Abdomen soft, non-tender.',
      'Alert infant, anterior fontanelle soft and flat, moist mucous membranes, good skin turgor, normal heart sounds.',
      'Mild subcostal retractions, bilateral expiratory rhonchi/wheezes, SpO2 96% on room air.',
    ],
    diagnosesTemplates: [
      'Acute Viral Upper Respiratory Tract Infection — التهاب المجاري التنفسية العلوية الفيروسي (J06.9)',
      'Acute Gastroenteritis — Mild/No Dehydration — التهاب المعدة والأمعاء الحاد (A09)',
      'Acute Otitis Media — التهاب الأذن الوسطى الحاد (H66.9)',
      'Acute Bronchiolitis / Reactive Airway Disease — التهاب القصيبات الهوائية / حساسية الصدر (J21.9)',
      'Acute Exudative Tonsillopharyngitis — التهاب اللوزتين والبلعوم الحاد (J03.9)',
      'Neonatal Physiological Hyperbilirubinemia — اليرقان الولادي الفسيولوجي (P59.9)',
      'Iron Deficiency Anemia in Childhood — فقر الدم بعوز الحديد عند الأطفال (D50.9)',
      'Well-Child Visit & Immunization Follow-up — فحص النمو واللقاحات الدوري (Z00.129)',
    ],
    clinicalAdviceTemplates: [
      'الالتزام بمحلول الإرواء الفموي (ORS) بكميات صغيرة ومتكررة بعد كل إسهال أو قيء، والاستمرار بالرضاعة الطبيعية.',
      'تجنب إعطاء الأسبرين تماماً للأطفال دون سن 16 عاماً، واستخدام خافض الحرارة بدقة حسب وزن الطفل.',
      'مراجعة الطوارئ فوراً عند حدوث خمول شديد، صعوبة تنفس، زرقان، غؤور اليافوخ، أو قلة التبول لأكثر من 6 ساعات.',
    ],
    proceduresTemplates: [
      { name: 'جلسة تبخير رئوي بالرذاذ (Pediatric Nebulization Session)', category: 'general_procedure', deviceOrMaterial: 'Salbutamol / Normal Saline 0.9%', fee: 15000 },
      { name: 'تقييم مخططات النمو WHO وفحص التطور الحركي (Growth & Developmental Assessment)', category: 'general_procedure', fee: 20000 },
      { name: 'قياس اليرقان الولادي عبر الجلد (Transcutaneous Bilirubinometry)', category: 'general_procedure', fee: 15000 },
    ],
    commonDiagnostics: [
      { type: 'lab', name: 'صورة الدم الكاملة ومخزون الحديد (CBC, Ferritin, CRP)', urgency: 'routine' },
      { type: 'lab', name: 'فحص البراز العام والبول العام (GSE & GUE)', urgency: 'routine' },
      { type: 'lab', name: 'نسبة الصفار الكلي والمباشر للرضع (Total & Direct Serum Bilirubin)', urgency: 'urgent' },
      { type: 'radiology', name: 'أشعة الصدر للأطفال (Pediatric Chest X-Ray)', urgency: 'routine' },
    ],
    commonMedications: [
      { drugName: 'Adol / Panadol Pediatric Syrup 120mg/5ml', genericName: 'Paracetamol', form: 'Syrup', dosage: '15 mg/kg/dose', frequency: 'كل 6 ساعات عند ارتفاع الحرارة', duration: '3-5 أيام', instructions: 'تحسب الجرعة بدقة حسب وزن الطفل', maxSingleDoseMg: 1000, maxDailyDoseMg: 4000, pediatricMgPerKg: 15 },
      { drugName: 'Oral Rehydration Salts (ORS) Sachets', genericName: 'Glucose + Electrolytes', form: 'Sachet', dosage: 'كيس في 200 مل ماء', frequency: 'بعد كل إسهال مائي', duration: '3-5 أيام', instructions: 'يعطى برشفات متكررة' },
      { drugName: 'Augmentin Pediatric Susp 457mg/5ml', genericName: 'Amoxicillin + Clavulanic Acid', form: 'Syrup', dosage: '45 mg/kg/day', frequency: 'مقسمة كل 12 ساعة', duration: '7 أيام', instructions: 'يحفظ في الثلاجة بعد الحل', maxSingleDoseMg: 1000, maxDailyDoseMg: 3000, pediatricMgPerKg: 45 },
      { drugName: 'Zinc Sulfate Syrup 20mg/5ml', genericName: 'Zinc Sulfate', form: 'Syrup', dosage: '10-20 mg', frequency: 'مرة واحدة يومياً', duration: '10 أيام', instructions: 'لتقليل مدة وشدة الإسهال' },
      { drugName: 'Ventolin Inhaler + Spacer', genericName: 'Salbutamol', form: 'Inhaler', dosage: '100 mcg (2 puffs)', frequency: 'كل 4-6 ساعات عند اللزوم', duration: 'حسب الحاجة', instructions: 'باستخدام القمع المخصص للأطفال (Spacer)' },
    ],
    redFlags: [
      {
        id: 'rf-peds-sepsis',
        titleAr: 'إنذار طوارئ أطفال: إنتان / التهاب سحايا أو جفاف شديد',
        titleEn: 'Pediatric Emergency: Sepsis / Meningitis / Severe Dehydration',
        keywords: ['petechiae', 'طفح نزفي', 'تصلب رقبة', 'خمول شديد', 'غؤور اليافوخ', 'زرقان'],
        recommendedActionAr: 'قيّم مجرى الهواء والدورة الدموية فوراً وأحِل لطوارئ الأطفال.',
        recommendedActionEn: 'Assess ABCs immediately and transfer to pediatric emergency.',
      },
    ],
  },

  // 11. الطب الباطني العام (Internal Medicine)
  internal_medicine: {
    id: 'internal_medicine',
    nameAr: 'الطب الباطني العام',
    nameEn: 'Internal Medicine',
    accentColor: '#0F766E',
    secondaryAccent: '#115E59',
    primary3DModel: 'surgical_visceral',
    secondary3DModel: 'cardiac_heart',
    enableBeforeAfterGallery: false,
    enableLaserAndInjections: false,
    enablePediatricsTools: false,
    chiefComplaintsTemplates: [
      'متابعة مرض السكري وارتفاع ضغط الدم وتنظيم الجرعات — Chronic DM & HTN follow-up and medication titration',
      'إعياء وتعب عام مزمن مع شحوب ودوخة — Generalized fatigue, pallor, and orthostatic dizziness',
      'حمى مستمرة مع قشعريرة وآلام مفاصل — Persistent fever with rigors and arthralgia',
      'حرقة معدة وارتجاع مريئي وانتفاخ قولون — Epigastric burning, acid reflux, and abdominal bloating',
      'حرقة وتكرار في التبول مع ألم في الخاصرة — Dysuria, urinary frequency, and flank discomfort',
      'فحص دوري شامل والاطمئنان على وظائف الكبد والكلى والدهون — Comprehensive preventive health checkup',
    ],
    historyTemplates: [
      'Known Type 2 DM and essential hypertension for 6 years; irregular home blood glucose monitoring; denies chest pain or visual changes.',
      '3-month history of progressive fatigue, hair thinning, and exertional dyspnea; heavy menstrual bleeding.',
      '5-day history of low-grade fever, body aches, and mild dysuria; no flank pain or vomiting.',
    ],
    examinationTemplates: [
      'Conscious, oriented, well-hydrated. Mild conjunctival pallor. Chest clear, normal S1/S2 without murmurs. Abdomen soft, non-tender, no hepatosplenomegaly. No lower limb edema.',
      'BP 148/92 mmHg, HR 80 bpm, SpO2 98%. Foot exam: intact dorsalis pedis pulses and monofilament sensation.',
    ],
    diagnosesTemplates: [
      'Type 2 Diabetes Mellitus — داء السكري من النوع الثاني (E11.9)',
      'Essential Hypertension — ارتفاع ضغط الدم الأساسي (I10)',
      'Iron Deficiency Anemia — فقر الدم بعوز الحديد (D50.9)',
      'Acute Uncomplicated Urinary Tract Infection — التهاب المسالك البولية (N39.0)',
      'Gastroesophageal Reflux Disease (GERD) — الارتجاع المريئي المعدي (K21.9)',
      'Vitamin D & Vitamin B12 Deficiency — نقص فيتامين D و B12 (E55.9)',
      'Irritable Bowel Syndrome (IBS) — متلازمة القولون العصبي (K58.9)',
    ],
    clinicalAdviceTemplates: [
      'المشي اليومي لمدة 30 دقيقة، وتقليل السكريات البسيطة والملح، والالتزام بقياس الضغط والسكر المنزلي.',
      'شرب كميات كافية من الماء (2–2.5 لتر يومياً) ومراجعة التحاليل الدورية كل 3 إلى 6 أشهر.',
    ],
    proceduresTemplates: [
      { name: 'تخطيط القلب الكهربائي (12-Lead ECG)', category: 'general_procedure', fee: 15000 },
      { name: 'قياس السكر الفوري والأكسجة وتقييم الضغط (Point-of-Care Triage)', category: 'general_procedure', fee: 10000 },
    ],
    commonDiagnostics: [
      { type: 'lab', name: 'الفحص الشامل (CBC, FBS, HbA1c, Lipid Profile, RFT, LFT, TSH)', urgency: 'routine' },
      { type: 'lab', name: 'فحص البول العام والزراعة (GUE & Urine Culture)', urgency: 'routine' },
      { type: 'lab', name: 'مخزون الحديد وفيتامين D3 و B12 (Ferritin, Vit D3, Vit B12)', urgency: 'routine' },
      { type: 'radiology', name: 'سونار البطن والحوض (Abdominal & Pelvic Ultrasound)', urgency: 'routine' },
    ],
    commonMedications: [
      { drugName: 'Glucophage XR 500mg Tab', genericName: 'Metformin', form: 'Tab', dosage: '500 mg', frequency: 'مرة إلى مرتين يومياً مع الطعام', duration: 'مستمر', instructions: 'يُراجع عند انخفاض eGFR < 30', maxSingleDoseMg: 1000, maxDailyDoseMg: 2550 },
      { drugName: 'Norvasc 5mg Tab', genericName: 'Amlodipine', form: 'Tab', dosage: '5 mg', frequency: 'مرة واحدة صباحاً', duration: 'مستمر', maxSingleDoseMg: 10, maxDailyDoseMg: 10 },
      { drugName: 'Controloc 40mg Tab', genericName: 'Pantoprazole', form: 'Tab', dosage: '40 mg', frequency: 'قبل الإفطار بـ 30 دقيقة', duration: '4 أسابيع', maxSingleDoseMg: 40, maxDailyDoseMg: 80 },
      { drugName: 'Feroglobin / Ferrous Sulfate Cap', genericName: 'Ferrous Sulfate', form: 'Cap', dosage: '1 كبسولة', frequency: 'مرة يومياً بعد الغداء', duration: '3 أشهر', instructions: 'مع عصير حمضيات وبعيداً عن الشاي والقهوة' },
    ],
  },

  // 12. النسائية والتوليد (OB/GYN)
  obgyn: {
    id: 'obgyn',
    nameAr: 'طب النسائية والتوليد والعقم',
    nameEn: 'Obstetrics, Gynecology & Fertility',
    accentColor: '#EC4899',
    secondaryAccent: '#BE185D',
    primary3DModel: 'obgyn_pelvic',
    enableBeforeAfterGallery: false,
    enableLaserAndInjections: false,
    enablePediatricsTools: false,
    chiefComplaintsTemplates: [
      'متابعة الحمل الدورية وفحص السونار ونمو الجنين — Routine antenatal care & fetal growth ultrasound',
      'اضطراب وتأخر الدورة الشهرية أو غزارة الطمث — Oligomenorrhea / menorrhagia evaluation',
      'ألم أسفل البطن مع نزف مهبلي أثناء الحمل — First/second-trimester vaginal bleeding with pelvic pain',
      'إفرازات مهبلية غير طبيعية مع حكة أو حرقة — Abnormal vaginal discharge and pruritus (Vaginitis)',
      'تأخر الإنجاب ومتابعة التبويض وتكيس المبايض (PCOS) — Subfertility, ovulation induction & PCOS follow-up',
      'استشارة وسائل تنظيم الأسرة وتركيب اللولب — Contraception counseling / IUCD placement',
    ],
    historyTemplates: [
      'G2P1+0 at 24 weeks gestation; perceiving good fetal movements; no headache, visual blurriness, or vaginal leaking.',
      '27-year-old female with irregular cycles (every 45-60 days), mild hirsutism, and weight gain over 2 years.',
      'History of recurrent candidal vaginitis; non-diabetic; no known drug allergies.',
    ],
    examinationTemplates: [
      'BP 115/75 mmHg, no pedal edema. Uterine fundal height corresponds to gestational age; FHR 144 bpm regular on Doppler.',
      'Abdomen soft, mild suprapubic tenderness; no guarding or rebound.',
      'Pelvic ultrasound: single live intrauterine pregnancy, cephalic presentation, normal amniotic fluid index (AFI).',
    ],
    diagnosesTemplates: [
      'Normal Intrauterine Pregnancy — Antenatal Care — حمل طبيعي داخل الرحم (Z34.90)',
      'Polycystic Ovary Syndrome (PCOS) — متلازمة تكيس المبايض (E28.2)',
      'Threatened Miscarriage — إجهاض منذر (O20.0)',
      'Vulvovaginal Candidiasis / Bacterial Vaginosis — التهاب فطري/بكتيري مهبلي (B37.3)',
      'Iron Deficiency Anemia in Pregnancy — فقر الدم أثناء الحمل (O99.01)',
      'Gestational Hypertension / Preeclampsia Rule-Out — ارتفاع ضغط الدم الحملي (O13.9)',
      'Uterine Leiomyoma (Fibroid) — ألياف الرحم الحميدة (D25.9)',
    ],
    clinicalAdviceTemplates: [
      'الالتزام بحمض الفوليك والفيتامينات والحديد، والابتعاد التام عن تناول أي دواء دون استشارة الطبيبة أثناء الحمل.',
      'مراجعة الطوارئ فوراً عند حدوث نزف مهبلي، تسرب ماء الجنين، صداع شديد مع غواش رؤية، أو قلة حركة الجنين.',
    ],
    proceduresTemplates: [
      { name: 'سونار متابعة الحمل والدوبلر (Obstetric 2D/4D Ultrasound & Doppler)', category: 'general_procedure', fee: 35000 },
      { name: 'مسحة عنق الرحم (Pap Smear Cytology)', category: 'general_procedure', fee: 45000 },
      { name: 'تركيب أو رفع اللولب الرحمي (IUCD Insertion / Removal)', category: 'general_procedure', fee: 60000 },
    ],
    commonDiagnostics: [
      { type: 'lab', name: 'تحاليل الحمل الأساسية (CBC, Blood Group/Rh, FBS/OGTT, GUE, TSH, TORCH/Viral Screen)', urgency: 'routine' },
      { type: 'lab', name: 'تحليل الحمل الرقمي (Quantitative Serum Beta-hCG)', urgency: 'urgent' },
      { type: 'lab', name: 'ملف الهرمونات النسائية (FSH, LH, Prolactin, AMH, TSH, Free Testosterone)', urgency: 'routine' },
      { type: 'pathology', name: 'مسحة عنق الرحم أو خزعة بطانة الرحم (Pap Smear / Endometrial Biopsy)', urgency: 'routine' },
    ],
    commonMedications: [
      { drugName: 'Folic Acid 5mg / 400mcg Tab', genericName: 'Folic Acid', form: 'Tab', dosage: '400 mcg', frequency: 'مرة واحدة يومياً', duration: 'أول 3 أشهر من الحمل', pregnancyRisk: 'safe' },
      { drugName: 'Duphaston 10mg Tab', genericName: 'Dydrogesterone', form: 'Tab', dosage: '10 mg', frequency: 'مرتين يومياً', duration: '14 يوم', maxSingleDoseMg: 20, maxDailyDoseMg: 40, pregnancyRisk: 'safe' },
      { drugName: 'Pregnacare / Elevit Prenatal Cap', genericName: 'Prenatal Multivitamins', form: 'Cap', dosage: '1 كبسولة', frequency: 'مرة يومياً بعد الغداء', duration: 'مستمر طوال الحمل', pregnancyRisk: 'safe' },
      { drugName: 'Canesten 500mg Vaginal Pessary', genericName: 'Clotrimazole', form: 'Pessary', dosage: '500 mg', frequency: 'جرعة واحدة مساءً', duration: 'يوم واحد', pregnancyRisk: 'safe' },
    ],
    redFlags: [
      {
        id: 'rf-obgyn-preeclampsia',
        titleAr: 'إنذار تسمم حمل شديد أو حمل خارج الرحم',
        titleEn: 'Severe Preeclampsia / Ectopic Pregnancy Red Flag',
        keywords: ['preeclampsia', 'تسمم حمل', 'نزف مهبلي', 'الم شرسوفي', 'غواش رؤية', 'ectopic'],
        recommendedActionAr: 'قِس الضغط فوراً، أجرِ سونار حوضي واختبار β-hCG أو بروتين البول وأحِل للطوارئ التوليدية.',
        recommendedActionEn: 'Check BP immediately, obtain pelvic US / β-hCG or urine protein, arrange urgent obstetric care.',
      },
    ],
  },

  // 13. الأنف والأذن والحنجرة (ENT)
  ent: {
    id: 'ent',
    nameAr: 'طب وجراحة الأنف والأذن والحنجرة',
    nameEn: 'Otolaryngology (ENT)',
    accentColor: '#0D9488',
    secondaryAccent: '#0F766E',
    primary3DModel: 'ent_airway',
    secondary3DModel: 'facial_anatomy',
    enableBeforeAfterGallery: false,
    enableLaserAndInjections: false,
    enablePediatricsTools: false,
    chiefComplaintsTemplates: [
      'ألم واحتقان في الحلق مع صعوبة البلع وحمى — Sore throat, odynophagia, and fever (Tonsillitis)',
      'انسداد الأنف المزمن مع عطاس وإفرازات وصداع جبهي — Nasal obstruction, sneezing, and frontal sinus pressure',
      'ألم في الأذن مع ضعف سمع أو إفرازات — Otalgia with conductive hearing reduction or otorrhea',
      'طنين الأذن أو دوار دهليزي مفاجئ — Tinnitus or acute rotational vertigo',
      'بحة مستمرة في الصوت لأكثر من أسبوعين — Persistent hoarseness of voice (>2 weeks)',
      'نزيف متكرر من الأنف (الرعاف) — Recurrent anterior epistaxis',
    ],
    historyTemplates: [
      '4-day history of severe sore throat, fever (38.5°C), and painful swallowing; no stridor or trismus.',
      'Seasonal allergic rhinitis with bilateral nasal blockage and post-nasal drip for 3 years.',
      'Left ear fullness and muffled hearing after swimming 3 days ago.',
    ],
    examinationTemplates: [
      'Oropharynx: bilateral Grade III hypertrophic tonsils with follicular exudates; uvula midline; tender jugulodigastric nodes.',
      'Otoscopy: right tympanic membrane intact and pearly; left ear canal edematous with debris (otitis externa).',
      'Anterior rhinoscopy: pale boggy inferior turbinates with watery rhinorrhea; mild DNS to right.',
    ],
    diagnosesTemplates: [
      'Acute Exudative Tonsillitis — التهاب اللوزتين القيحي الحاد (J03.9)',
      'Allergic Rhinitis — حساسية الأنف (J30.9)',
      'Acute / Chronic Rhinosinusitis — التهاب الجيوب الأنفية (J01.9)',
      'Acute Otitis Media / Otitis Externa — التهاب الأذن الوسطى / الخارجية (H66.9)',
      'Deviated Nasal Septum & Turbinate Hypertrophy — انحراف الحاجز الأنفي وتضخم القرنيات (J34.2)',
      'Impacted Ear Wax (Cerumen) — تراكم شمع الأذن (H61.2)',
    ],
    clinicalAdviceTemplates: [
      'استخدام بخاخات المحلول الملحي لغسل الأنف يومياً، وتجنب تنظيف الأذن بالأعواد القطنية.',
      'التوجه للطوارئ فوراً عند حدوث ضيق تنفس، صرير حنجري، سيلان لعاب، أو عدم القدرة على فتح الفم.',
    ],
    proceduresTemplates: [
      { name: 'تنظير الأنف والحنجرة المرن (Flexible Fiberoptic Nasolaryngoscopy)', category: 'general_procedure', fee: 45000 },
      { name: 'غسل وتنظيف الأذن بالميكروسكوب / الشفط (Micro-Suction Ear Cleaning)', category: 'general_procedure', fee: 30000 },
      { name: 'تخطيط السمع وضغط الأذن الوسطى (Pure Tone Audiometry & Tympanometry)', category: 'general_procedure', fee: 40000 },
      { name: 'كي الأوعية الدموية للرعاف (Chemical / Electrocautery for Epistaxis)', category: 'general_procedure', fee: 50000 },
    ],
    commonDiagnostics: [
      { type: 'radiology', name: 'مفراس الجيوب الأنفية بدون صبغة (CT Paranasal Sinuses — Coronal/Axial)', urgency: 'routine' },
      { type: 'lab', name: 'مسحة الحلق وصورة الدم ومعدل الالتهاب (CBC, CRP, ASO Titer)', urgency: 'routine' },
      { type: 'pathology', name: 'خزعة نسيجية من البلعوم الأنفي أو الحنجرة (ENT Biopsy Histopathology)', urgency: 'routine' },
    ],
    commonMedications: [
      { drugName: 'Nasonex Nasal Spray', genericName: 'Mometasone Furoate', form: 'Spray', dosage: '50 mcg (2 بخة)', frequency: 'مرة واحدة يومياً في كل فتحة', duration: '30 يوم', instructions: 'توجيه البخاخ نحو الجدار الجانبي للأنف' },
      { drugName: 'Zyrtec 10mg Tab', genericName: 'Cetirizine', form: 'Tab', dosage: '10 mg', frequency: 'مرة واحدة مساءً', duration: '14 يوم', maxSingleDoseMg: 10, maxDailyDoseMg: 20 },
      { drugName: 'Augmentin 1g Tab', genericName: 'Amoxicillin + Clavulanic Acid', form: 'Tab', dosage: '1000 mg', frequency: 'كل 12 ساعة', duration: '7 أيام', maxSingleDoseMg: 1000, maxDailyDoseMg: 3000 },
      { drugName: 'Ciprodex Ear Drops', genericName: 'Ciprofloxacin + Dexamethasone', form: 'Drops', dosage: '4 قطرات', frequency: 'مرتين يومياً', duration: '7 أيام', instructions: 'تدفئة العبوة باليد قبل التقطير' },
    ],
  },

  // 14. جراحة الكلى والمسالك البولية (Urology)
  urology: {
    id: 'urology',
    nameAr: 'جراحة الكلى والمسالك البولية',
    nameEn: 'Urology & Andrology',
    accentColor: '#0369A1',
    secondaryAccent: '#075985',
    primary3DModel: 'urology_renal',
    enableBeforeAfterGallery: false,
    enableLaserAndInjections: false,
    enablePediatricsTools: false,
    chiefComplaintsTemplates: [
      'ألم حاد ومغص في الخاصرة يمتد إلى أسفل البطن والمغبن (حصوة كلوية) — Acute renal colic radiating from loin to groin',
      'صعوبة وتقطع في التبول مع كثرة الاستيقاظ ليلاً (تضخم البروستات) — Lower urinary tract symptoms (LUTS) & nocturia',
      'حرقة بول وتغير لون البول إلى الأحمر (بيلة دموية) — Dysuria and painless/painful gross hematuria',
      'ألم أو تورم في الخصية وكيس الصفن (دوالي الخصية / التهاب) — Scrotal pain, heaviness, or swelling',
      'سلس بولي إجهادي أو إلحاحي — Stress or urge urinary incontinence',
    ],
    historyTemplates: [
      '36-year-old male presenting with sudden severe right flank colicky pain radiating to right groin with nausea; no fever.',
      '64-year-old male with weak urinary stream, hesitancy, incomplete emptying, and nocturia x3 for 1 year.',
    ],
    examinationTemplates: [
      'Right costovertebral angle (CVA) tenderness positive; abdomen soft; external genitalia normal.',
      'DRE: smoothly enlarged, firm, non-tender prostate (~45g) with preserved median sulcus; bladder not palpable.',
    ],
    diagnosesTemplates: [
      'Urolithiasis — Renal / Ureteric Stone — حصى الكلى أو الحالب (N20.0)',
      'Benign Prostatic Hyperplasia (BPH) — تضخم البروستات الحميد (N40.1)',
      'Acute Pyelonephritis / Complicated UTI — التهاب حويضة الكلية (N10)',
      'Varicocele — دوالي الخصية (I86.1)',
      'Acute Epididymo-Orchitis — التهاب البربخ والخصية (N45.3)',
    ],
    clinicalAdviceTemplates: [
      'الإكثار من شرب الماء (2.5 إلى 3 لتر يومياً) وتقليل الملح والبروتين الحيواني والأوكسالات للوقاية من تكرار الحصى.',
      'مراجعة الطوارئ فوراً عند حدوث ألم صفني حاد مفاجئ، أو حمى وقشعريرة مع مغص كلوي، أو احتباس بول حاد.',
    ],
    proceduresTemplates: [
      { name: 'سونار الكلى والمثانة والبروستات وحجم البول المتبقي (KUB US + PVR)', category: 'general_procedure', fee: 35000 },
      { name: 'تخطيط سرعة تدفق البول (Uroflowmetry)', category: 'general_procedure', fee: 30000 },
      { name: 'تفتيت الحصى بالليزر والمنظار المرن (URS / RIRS Laser Lithotripsy)', category: 'laser', fee: 1200000 },
    ],
    commonDiagnostics: [
      { type: 'lab', name: 'فحص البول العام والزراعة ووظائف الكلى (GUE, Urine C&S, RFT, Serum Uric Acid)', urgency: 'routine' },
      { type: 'lab', name: 'فحص مستضد البروستات النوعي (Total & Free PSA)', urgency: 'routine' },
      { type: 'radiology', name: 'مفراس المسالك البولية بدون صبغة للحصى (Non-Contrast CT KUB)', urgency: 'urgent' },
      { type: 'radiology', name: 'دوبلر ملون للخصيتين (Scrotal Color Doppler Ultrasound)', urgency: 'urgent' },
    ],
    commonMedications: [
      { drugName: 'Omnic OCAS 0.4mg Tab', genericName: 'Tamsulosin', form: 'Tab', dosage: '0.4 mg', frequency: 'مرة واحدة مساءً', duration: '30 يوم', instructions: 'قد يسبب هبوط ضغط انتصابي خفيف', maxSingleDoseMg: 0.8, maxDailyDoseMg: 0.8 },
      { drugName: 'Rowatinex Cap', genericName: 'Terpene Complex', form: 'Cap', dosage: '1 كبسولة', frequency: '3 مرات يومياً قبل الأكل', duration: '14 يوم' },
      { drugName: 'Ciproxin 500mg Tab', genericName: 'Ciprofloxacin', form: 'Tab', dosage: '500 mg', frequency: 'كل 12 ساعة', duration: '7 أيام', maxSingleDoseMg: 750, maxDailyDoseMg: 1500 },
      { drugName: 'Uralyt-U / Potassium Citrate Granules', genericName: 'Potassium Sodium Hydrogen Citrate', form: 'Granules', dosage: 'ملعقة قياس في ماء', frequency: '3 مرات يومياً', duration: '30 يوم', instructions: 'لتعديل قلوية البول' },
    ],
  },

  // 15. أمراض الجهاز الهضمي والكبد (Gastroenterology)
  gastroenterology: {
    id: 'gastroenterology',
    nameAr: 'أمراض الجهاز الهضمي والكبد والمناظير',
    nameEn: 'Gastroenterology & Hepatology',
    accentColor: '#B45309',
    secondaryAccent: '#92400E',
    primary3DModel: 'surgical_visceral',
    enableBeforeAfterGallery: false,
    enableLaserAndInjections: false,
    enablePediatricsTools: false,
    chiefComplaintsTemplates: [
      'ألم وحرقة في رأس المعدة (الشرسوف) مع حموضة وارتجاع — Epigastric pain, heartburn, and acid regurgitation',
      'انتفاخ وغازات مزمنة وتقلبات بين الإمساك والإسهال — Chronic bloating and alternating bowel habits (IBS)',
      'عسر هضم وفقدان شهية أو صعوبة بلع — Dyspepsia, early satiety, or progressive dysphagia',
      'إسهال مزمن مع دم أو مخاط ونقص وزن — Chronic bloody/mucoid diarrhea with weight loss (IBD rule-out)',
      'متابعة دهون الكبد أو التهاب الكبد الفيروسي (B / C) — MASLD (Fatty Liver) / Viral Hepatitis follow-up',
    ],
    historyTemplates: [
      'Epigastric burning pain worsening at night and after spicy meals for 2 months; no hematemesis, melena, or weight loss.',
      'Elevated ALT/AST found on routine checkup with grade II hepatic steatosis on ultrasound.',
    ],
    examinationTemplates: [
      'No jaundice, palmar erythema, or spider angiomata. Abdomen soft, mild epigastric tenderness, no organomegaly or ascites.',
    ],
    diagnosesTemplates: [
      'Helicobacter pylori Gastritis / Peptic Ulcer Disease — التهاب المعدة بجرثومة الملوية البوابية (K29.7)',
      'Gastroesophageal Reflux Disease (GERD) — داء الارتجاع المريئي (K21.9)',
      'Irritable Bowel Syndrome (IBS) — القولون العصبي (K58.9)',
      'Metabolic Dysfunction-Associated Steatotic Liver Disease (Fatty Liver) — تشحم الكبد (K76.0)',
      'Inflammatory Bowel Disease (Ulcerative Colitis / Crohn’s) — التهاب الأمعاء الالتهابي (K51.9)',
      'Celiac Disease — حساسية الحنطة / الداء الزلاقي (K90.0)',
    ],
    clinicalAdviceTemplates: [
      'تقسيم الوجبات إلى كميات صغيرة، وتجنب الاستلقاء لمدة 3 ساعات بعد العشاء، وتقليل القهوة والمقليات ومسكنات NSAIDs.',
      'تخفيض الوزن تدريجياً وممارسة الرياضة لعلاج تشحم الكبد وتحسين إنزيماته.',
    ],
    proceduresTemplates: [
      { name: 'ناظور المعدة العلوي التشخيصي (Upper GI Endoscopy — OGD)', category: 'general_procedure', fee: 175000 },
      { name: 'ناظور القولون الكامل (Diagnostic Colonoscopy)', category: 'general_procedure', fee: 250000 },
      { name: 'فحص تليف ودهون الكبد (FibroScan Elastography)', category: 'general_procedure', fee: 75000 },
    ],
    commonDiagnostics: [
      { type: 'lab', name: 'فحص جرثومة المعدة بالبراز أو النفخ (H. pylori Stool Antigen / Urea Breath Test)', urgency: 'routine' },
      { type: 'lab', name: 'وظائف الكبد والفيروسات الكبدية (LFT, Viral Hepatitis B & C, AFP)', urgency: 'routine' },
      { type: 'lab', name: 'كالبروتكتين البراز وفحص السيلياك (Fecal Calprotectin, Anti-tTG IgA)', urgency: 'routine' },
      { type: 'pathology', name: 'خزعات منظار المعدة أو القولون (Endoscopic Mucosal Biopsy Histopathology)', urgency: 'routine' },
    ],
    commonMedications: [
      { drugName: 'Nexium 40mg Tab', genericName: 'Esomeprazole', form: 'Tab', dosage: '40 mg', frequency: 'قبل الإفطار بـ 30 دقيقة', duration: '4 أسابيع', maxSingleDoseMg: 40, maxDailyDoseMg: 80 },
      { drugName: 'Duspatalin Retard 200mg Cap', genericName: 'Mebeverine', form: 'Cap', dosage: '200 mg', frequency: 'مرتين يومياً قبل الأكل بـ 20 دقيقة', duration: '30 يوم', maxSingleDoseMg: 200, maxDailyDoseMg: 400 },
      { drugName: 'Gaviscon Advance Susp', genericName: 'Sodium Alginate + Potassium Bicarbonate', form: 'Syrup', dosage: '10 ml', frequency: 'بعد الوجبات وقبل النوم', duration: '14 يوم' },
      { drugName: 'Ursofalk 250mg Cap', genericName: 'Ursodeoxycholic Acid', form: 'Cap', dosage: '250 mg', frequency: 'مرتين إلى ثلاث مرات يومياً', duration: '30 يوم', maxSingleDoseMg: 500, maxDailyDoseMg: 1500 },
    ],
  },

  // 16. الأمراض الصدرية والتنفسية (Pulmonology)
  pulmonology: {
    id: 'pulmonology',
    nameAr: 'الأمراض الصدرية والتنفسية',
    nameEn: 'Pulmonology & Respiratory Medicine',
    accentColor: '#0284C7',
    secondaryAccent: '#0369A1',
    primary3DModel: 'ent_airway',
    secondary3DModel: 'cardiac_heart',
    enableBeforeAfterGallery: false,
    enableLaserAndInjections: false,
    enablePediatricsTools: false,
    chiefComplaintsTemplates: [
      'سعال مزمن أو حاد مع بلغم أو صفير في الصدر — Acute/chronic cough with sputum or wheezing',
      'ضيق تنفس ونوبات ربو تزداد مع الغبار والجهد وليلاً — Nocturnal/dust-triggered dyspnea and asthma exacerbation',
      'متابعة مرض الانسداد الرئوي المزمن (COPD) للمدخنين — COPD maintenance & exacerbation follow-up',
      'شخير شديد وتقطع النفس أثناء النوم مع نعاس نهاري — Loud snoring, witnessed apneas & daytime somnolence (OSA)',
      'ألم صدري جنبي يزداد مع الشهيق العميق أو السعال — Pleuritic chest pain aggravated by deep inspiration',
    ],
    historyTemplates: [
      'Known bronchial asthma since childhood; worsened after recent dust storm; using rescue SABA inhaler 4 times/week.',
      '55-year-old heavy smoker (35 pack-years) with chronic productive morning cough and progressive exertional dyspnea.',
    ],
    examinationTemplates: [
      'SpO2 97% on room air, RR 18/min. Diffuse bilateral expiratory polyphonic wheezes; no focal dullness or clubbing.',
      'Reduced air entry at right lung base with fine late-inspiratory crackles.',
    ],
    diagnosesTemplates: [
      'Bronchial Asthma — Mild/Moderate Persistent — الربو القصبي التحسسي (J45.909)',
      'Chronic Obstructive Pulmonary Disease (COPD) — الانسداد الرئوي المزمن (J44.9)',
      'Community-Acquired Pneumonia — ذات الرئة المكتسبة من المجتمع (J18.9)',
      'Acute Bronchitis — التهاب القصبات الهوائية الحاد (J20.9)',
      'Obstructive Sleep Apnea (OSA) — انقطاع النفس الانسدادي النومي (G47.33)',
    ],
    clinicalAdviceTemplates: [
      'الامتناع التام عن التدخين والأركيلة، وتجنب الغبار والعطور القوية، ومضمضة الفم بالماء بعد استخدام بخاخات الكورتيزون.',
      'مراجعة الطوارئ فوراً عند عدم استجابة ضيق النفس للبخاخ الإسعافي أو انخفاض الأكسجة دون 92%.',
    ],
    proceduresTemplates: [
      { name: 'فحص وظائف الرئة (Spirometry + Bronchodilator Reversibility)', category: 'general_procedure', fee: 40000 },
      { name: 'جلسة تبخير رئوي بالأكسجين (Nebulized Bronchodilator Therapy)', category: 'general_procedure', fee: 15000 },
      { name: 'فحص النوم المنزلي (Home Sleep Apnea Study)', category: 'general_procedure', fee: 120000 },
    ],
    commonDiagnostics: [
      { type: 'radiology', name: 'أشعة الصدر الرقمية (Chest X-Ray PA & Lateral)', urgency: 'routine' },
      { type: 'radiology', name: 'مفراس الصدر عالي الدقة (HRCT Chest)', urgency: 'routine' },
      { type: 'lab', name: 'صورة الدم، CRP، وفحص البلغم والزراعة (CBC, CRP, Sputum C&S / AFB)', urgency: 'routine' },
    ],
    commonMedications: [
      { drugName: 'Symbicort Turbuhaler 160/4.5mcg', genericName: 'Budesonide + Formoterol', form: 'Inhaler', dosage: '1-2 بخة', frequency: 'مرتين يومياً (ومسعف عند اللزوم)', duration: '30 يوم', instructions: 'المضمضة بالماء بعد الاستعمال' },
      { drugName: 'Ventolin Evohaler 100mcg', genericName: 'Salbutamol', form: 'Inhaler', dosage: '2 بخة', frequency: 'عند ضيق النفس أو الصفير', duration: 'عند اللزوم' },
      { drugName: 'Singulair 10mg Tab', genericName: 'Montelukast', form: 'Tab', dosage: '10 mg', frequency: 'مرة واحدة مساءً', duration: '30 يوم', maxSingleDoseMg: 10, maxDailyDoseMg: 10 },
      { drugName: 'Azithromycin 500mg Tab', genericName: 'Azithromycin', form: 'Tab', dosage: '500 mg', frequency: 'مرة واحدة يومياً', duration: '3 أيام', maxSingleDoseMg: 500, maxDailyDoseMg: 500 },
    ],
  },

  // 17. الغدد الصماء والسكري (Endocrinology)
  endocrinology: {
    id: 'endocrinology',
    nameAr: 'الغدد الصماء والسكري',
    nameEn: 'Endocrinology, Diabetes & Metabolism',
    accentColor: '#7C3AED',
    secondaryAccent: '#6D28D9',
    primary3DModel: 'surgical_visceral',
    enableBeforeAfterGallery: false,
    enableLaserAndInjections: false,
    enablePediatricsTools: false,
    chiefComplaintsTemplates: [
      'تذبذب قراءات السكر أو ارتفاع السكر التراكمي (HbA1c) — Uncontrolled hyperglycemia / insulin titration',
      'خمول، زيادة وزن، تساقط شعر، وبرودة أطراف (قصور الغدة الدرقية) — Hypothyroid symptoms evaluation',
      'خفقان، تعرق، نقص وزن، ورعشة يدين (فرط نشاط الدرقية) — Hyperthyroidism / thyrotoxicosis evaluation',
      'عقدة أو تضخم في مقدمة الرقبة (الغدة الدرقية) — Palpable thyroid nodule / goiter follow-up',
      'زيادة الوزن ومقاومة الأنسولين وبرامج السمنة الطبية — Obesity, metabolic syndrome & GLP-1 evaluation',
      'هشاشة العظام ونقص فيتامين D واضطرابات الكالسيوم — Osteoporosis & parathyroid/calcium disorders',
    ],
    historyTemplates: [
      'Type 2 DM on Metformin + Glimepiride; fasting glucose 185-210 mg/dL, HbA1c 8.6%; no hypoglycemia episodes.',
      'Primary hypothyroidism on Levothyroxine 50mcg daily; taking with coffee — counseled on empty-stomach administration.',
    ],
    examinationTemplates: [
      'BMI 31.4 kg/m². Neck: thyroid mildly enlarged diffusely, non-tender, no cervical lymphadenopathy, no retrosternal extension. No exophthalmos or pretibial myxedema.',
    ],
    diagnosesTemplates: [
      'Type 2 Diabetes Mellitus — Uncontrolled — داء السكري النوع الثاني (E11.65)',
      'Primary Hypothyroidism — قصور الغدة الدرقية الأولي (E03.9)',
      'Hyperthyroidism / Graves’ Disease — فرط نشاط الغدة الدرقية (E05.0)',
      'Thyroid Nodule / Multinodular Goiter — عقدة الغدة الدرقية (E04.1)',
      'Hyperprolactinemia / Pituitary Microadenoma — ارتفاع هرمون الحليب (E22.1)',
      'Osteoporosis — هشاشة العظام (M81.0)',
    ],
    clinicalAdviceTemplates: [
      'تناول دواء الغدة الدرقية (Levothyroxine) صباحاً على معدة فارغة قبل الإفطار بـ 45–60 دقيقة وبعيداً عن الحديد والكالسيوم.',
      'الاحتفاظ بمصدر سكر سريع الامتصاص دائماً لمرضى الأنسولين وتعلم أعراض هبوط السكر (أقل من 70 mg/dL).',
    ],
    proceduresTemplates: [
      { name: 'تركيب وقراءة حساس مراقبة السكر المستمر (CGM Sensor Review)', category: 'general_procedure', fee: 35000 },
      { name: 'فحص القدم السكري الشامل (Diabetic Foot Neuropathy & Vascular Check)', category: 'general_procedure', fee: 20000 },
    ],
    commonDiagnostics: [
      { type: 'lab', name: 'ملف السكري والمضاعفات (HbA1c, FBS, RFT, Urine ACR, Lipid Profile)', urgency: 'routine' },
      { type: 'lab', name: 'وظائف الغدة الدرقية والأجسام المضادة (TSH, Free T4, Free T3, Anti-TPO)', urgency: 'routine' },
      { type: 'radiology', name: 'سونار الغدة الدرقية وتقييم TIRADS (High-Resolution Thyroid Ultrasound)', urgency: 'routine' },
      { type: 'radiology', name: 'فحص كثافة العظام (DEXA Bone Mineral Density Scan)', urgency: 'routine' },
      { type: 'pathology', name: 'خزعة الإبرة الدقيقة لعقدة الدرقية (Ultrasound-Guided Thyroid FNAC)', urgency: 'routine' },
    ],
    commonMedications: [
      { drugName: 'Euthyrox 50mcg Tab', genericName: 'Levothyroxine', form: 'Tab', dosage: '50 mcg', frequency: 'صباحاً على الريق قبل الفطور بساعة', duration: 'مستمر', instructions: 'لا يؤخذ مع الحديد أو الكالسيوم أو القهوة' },
      { drugName: 'Jardiance 10mg Tab', genericName: 'Empagliflozin', form: 'Tab', dosage: '10 mg', frequency: 'مرة واحدة صباحاً', duration: 'مستمر', instructions: 'شرب الماء الكافي ومراقبة التهابات المسالك', maxSingleDoseMg: 25, maxDailyDoseMg: 25 },
      { drugName: 'Glucophage XR 1000mg Tab', genericName: 'Metformin', form: 'Tab', dosage: '1000 mg', frequency: 'مرة إلى مرتين مع الطعام', duration: 'مستمر', maxSingleDoseMg: 1000, maxDailyDoseMg: 2550 },
      { drugName: 'Lantus SoloStar Pen', genericName: 'Insulin Glargine', form: 'Injection', dosage: '10-20 Units', frequency: 'مرة واحدة ليلاً بنفس الموعد', duration: 'مستمر', instructions: 'تبديل مواضع الحقن وتعديل الجرعة حسب سكر الصائم' },
    ],
  },

  // 18. الطب النفسي (Psychiatry)
  psychiatry: {
    id: 'psychiatry',
    nameAr: 'الطب النفسي والعلاج السلوكي',
    nameEn: 'Psychiatry & Behavioral Health',
    accentColor: '#6366F1',
    secondaryAccent: '#4F46E5',
    primary3DModel: 'neuro_brain_spine',
    enableBeforeAfterGallery: false,
    enableLaserAndInjections: false,
    enablePediatricsTools: false,
    chiefComplaintsTemplates: [
      'قلق مستمر، توتر، خفقان، ونوبات هلع متكررة — Generalized anxiety and recurrent panic attacks',
      'حزن مستمر، فقدان الشغف، واضطراب النوم والشهية — Persistent depressed mood, anhedonia, and insomnia',
      'أفكار وسواسية متكررة وطقوس قهرية (OCD) — Intrusive obsessive thoughts and compulsive behaviors',
      'أرق مزمن وصعوبة في الدخول في النوم أو تقطعه — Chronic sleep-onset and sleep-maintenance insomnia',
      'تشتت الانتباه وفرط الحركة وضعف التركيز — Attention-deficit / hyperactivity evaluation (ADHD)',
      'تقلبات مزاجية حادة بين الاكتئاب وفرط النشاط — Bipolar mood spectrum follow-up',
    ],
    historyTemplates: [
      '3-month history of low mood, early morning awakening, poor concentration, and reduced interest in daily activities; denies suicidal ideation or psychotic symptoms.',
      'Recurrent sudden episodes of intense fear, palpitations, chest tightness, and shortness of breath peaking within 10 minutes; cardiac workup normal.',
    ],
    examinationTemplates: [
      'MSE: Appropriately dressed, cooperative, good eye contact. Speech normal rate and tone. Mood anxious/depressed; affect congruent. Thought process linear and goal-directed; no delusions, hallucinations, or suicidal/homicidal ideation. Insight and judgment intact.',
    ],
    diagnosesTemplates: [
      'Generalized Anxiety Disorder (GAD) — اضطراب القلق العام (F41.1)',
      'Major Depressive Disorder — اضطراب الاكتئاب الشديد (F32.9)',
      'Panic Disorder — اضطراب الهلع (F41.0)',
      'Obsessive-Compulsive Disorder (OCD) — اضطراب الوسواس القهري (F42.2)',
      'Primary Insomnia Disorder — اضطراب الأرق (F51.01)',
      'Attention-Deficit Hyperactivity Disorder (ADHD) — فرط الحركة وتشتت الانتباه (F90.9)',
    ],
    clinicalAdviceTemplates: [
      'الأدوية النفسية تحتاج عادة 2 إلى 4 أسابيع ليبدأ مفعولها الكامل؛ يُمنع إيقافها بشكل مفاجئ دون تدرج طبي.',
      'الالتزام بعادات النوم الصحية (Sleep Hygiene)، تقليل الكافيين مساءً، وجلسات العلاج المعرفي السلوكي (CBT).',
    ],
    proceduresTemplates: [
      { name: 'جلسة علاج معرفي سلوكي (Cognitive Behavioral Therapy — CBT)', category: 'general_procedure', fee: 50000 },
      { name: 'تقييم مقاييس الاكتئاب والقلق السريرية (PHQ-9 & GAD-7 Assessment)', category: 'general_procedure', fee: 20000 },
    ],
    commonDiagnostics: [
      { type: 'lab', name: 'استبعاد الأسباب العضوية (TSH, CBC, Vitamin B12, Vitamin D3, Electrolytes)', urgency: 'routine' },
      { type: 'lab', name: 'فحص وظائف الكبد والكلى والسكري قبل مثبتات المزاج (LFT, RFT, FBS, Lipid Profile)', urgency: 'routine' },
    ],
    commonMedications: [
      { drugName: 'Cipralex 10mg Tab', genericName: 'Escitalopram', form: 'Tab', dosage: '10 mg', frequency: 'مرة واحدة صباحاً (البدء بـ 5mg أول أسبوع)', duration: '30 يوم', instructions: 'عدم الإيقاف المفاجئ', maxSingleDoseMg: 20, maxDailyDoseMg: 20 },
      { drugName: 'Zoloft 50mg Tab', genericName: 'Sertraline', form: 'Tab', dosage: '50 mg', frequency: 'مرة واحدة صباحاً بعد الأكل', duration: '30 يوم', maxSingleDoseMg: 200, maxDailyDoseMg: 200 },
      { drugName: 'Melatonin 3mg Tab', genericName: 'Melatonin', form: 'Tab', dosage: '3 mg', frequency: 'قبل النوم بـ 45 دقيقة', duration: '14-30 يوم', maxSingleDoseMg: 10, maxDailyDoseMg: 10 },
      { drugName: 'Inderal 10mg Tab', genericName: 'Propranolol', form: 'Tab', dosage: '10 mg', frequency: 'عند اللزوم لأعراض القلق الجسدية', duration: 'عند اللزوم', instructions: 'يُمنع لمرضى الربو القصبي', maxSingleDoseMg: 80, maxDailyDoseMg: 320 },
    ],
  },
};

export const SPECIALTY_LIST: SpecialtyConfig[] = Object.values(SPECIALTIES_CONFIG);

export function getSpecialtyConfig(id?: SpecialtyId): SpecialtyConfig {
  if (id && SPECIALTIES_CONFIG[id]) {
    return SPECIALTIES_CONFIG[id];
  }
  return SPECIALTIES_CONFIG.general_surgery;
}

// ============================================================================
// 3. Cross-Specialty Clinical Graph (التداخل السريري الذكي بين الاختصاصات)
// ============================================================================

export const CROSS_SPECIALTY_GRAPH: Record<SpecialtyId, SpecialtyId[]> = {
  dentistry: ['ent', 'plastic_surgery'],
  dermatology: ['plastic_surgery', 'internal_medicine', 'endocrinology'],
  plastic_surgery: ['dermatology', 'dentistry', 'general_surgery', 'ent'],
  cardiology: ['internal_medicine', 'pulmonology', 'endocrinology'],
  ophthalmology: ['endocrinology', 'neurology', 'internal_medicine'],
  neurology: ['neurosurgery', 'internal_medicine', 'psychiatry', 'ent'],
  neurosurgery: ['neurology', 'orthopedics', 'general_surgery'],
  general_surgery: ['gastroenterology', 'internal_medicine', 'urology', 'obgyn'],
  orthopedics: ['neurosurgery', 'internal_medicine'],
  pediatrics: ['ent', 'pulmonology', 'gastroenterology', 'dermatology'],
  internal_medicine: ['cardiology', 'endocrinology', 'gastroenterology', 'pulmonology'],
  obgyn: ['endocrinology', 'urology', 'general_surgery', 'internal_medicine'],
  ent: ['pulmonology', 'dentistry', 'neurology', 'pediatrics'],
  urology: ['general_surgery', 'internal_medicine', 'obgyn'],
  gastroenterology: ['general_surgery', 'internal_medicine'],
  pulmonology: ['cardiology', 'internal_medicine', 'ent'],
  endocrinology: ['internal_medicine', 'cardiology', 'obgyn', 'ophthalmology'],
  psychiatry: ['neurology', 'internal_medicine', 'endocrinology'],
};

// ============================================================================
// 4. Shared High-Frequency Clinical Lexicon (إكمال تلقائي شامل ومشترك)
// ============================================================================

export const GLOBAL_SHARED_LEXICON: Record<ClinicalFieldKey, AutocompleteItem[]> = {
  chiefComplaint: [
    { id: 'cc-g1', value: 'ارتفاع درجة الحرارة وإعياء عام — Fever & generalized malaise', category: 'General', fieldType: 'chiefComplaint' },
    { id: 'cc-g2', value: 'ألم بطن حاد أو مزمن — Acute / chronic abdominal pain', category: 'General', fieldType: 'chiefComplaint' },
    { id: 'cc-g3', value: 'صداع متكرر مع دوار — Recurrent headache with dizziness', category: 'General', fieldType: 'chiefComplaint' },
    { id: 'cc-g4', value: 'ضيق تنفس أو سعال مستمر — Shortness of breath / persistent cough', category: 'General', fieldType: 'chiefComplaint' },
    { id: 'cc-g5', value: 'متابعة دورية ومراجعة نتائج التحاليل — Routine follow-up & lab review', category: 'General', fieldType: 'chiefComplaint' },
    { id: 'cc-g6', value: 'ألم صدري يتطلب تقييم عاجل — Acute chest pain for urgent evaluation', category: 'Emergency', fieldType: 'chiefComplaint' },
  ],
  historyOfPresentIllness: [
    { id: 'hpi-g1', value: 'Gradual onset over the past week, progressive in severity, no red-flag symptoms.', category: 'HPI', fieldType: 'historyOfPresentIllness' },
    { id: 'hpi-g2', value: 'Acute onset 24-48 hours ago, partially relieved by oral analgesics.', category: 'HPI', fieldType: 'historyOfPresentIllness' },
    { id: 'hpi-g3', value: 'Known diabetic and hypertensive, compliant with home medications, NKDA.', category: 'HPI', fieldType: 'historyOfPresentIllness' },
    { id: 'hpi-g4', value: 'No history of fever, unintentional weight loss, night sweats, or recent travel.', category: 'HPI', fieldType: 'historyOfPresentIllness' },
    { id: 'hpi-g5', value: 'Recurrent similar episodes over the past 6 months; no prior surgical intervention.', category: 'HPI', fieldType: 'historyOfPresentIllness' },
  ],
  examinationFindings: [
    { id: 'ex-g1', value: 'Conscious, alert, oriented x3, hemodynamically stable, afebrile, no acute distress.', category: 'General', fieldType: 'examinationFindings' },
    { id: 'ex-g2', value: 'Chest clear bilaterally with equal air entry; normal S1, S2 with no audible murmurs.', category: 'Cardiopulmonary', fieldType: 'examinationFindings' },
    { id: 'ex-g3', value: 'Abdomen soft, lax, non-tender, no guarding, rebound, or organomegaly; normal bowel sounds.', category: 'Abdomen', fieldType: 'examinationFindings' },
    { id: 'ex-g4', value: 'No pallor, jaundice, cyanosis, clubbing, lymphadenopathy, or peripheral edema.', category: 'General', fieldType: 'examinationFindings' },
    { id: 'ex-g5', value: 'Intact cranial nerves and peripheral motor/sensory examination; normal capillary refill <2s.', category: 'Neuro', fieldType: 'examinationFindings' },
  ],
  diagnosis: [
    { id: 'dx-g1', value: 'Essential Hypertension — ارتفاع ضغط الدم الأساسي (I10)', icdCode: 'I10', fieldType: 'diagnosis' },
    { id: 'dx-g2', value: 'Type 2 Diabetes Mellitus — داء السكري النوع الثاني (E11.9)', icdCode: 'E11.9', fieldType: 'diagnosis' },
    { id: 'dx-g3', value: 'Acute Viral URTI — التهاب المجاري التنفسية العلوية (J06.9)', icdCode: 'J06.9', fieldType: 'diagnosis' },
    { id: 'dx-g4', value: 'Iron Deficiency Anemia — فقر الدم بعوز الحديد (D50.9)', icdCode: 'D50.9', fieldType: 'diagnosis' },
    { id: 'dx-g5', value: 'Vitamin D Deficiency — نقص فيتامين D (E55.9)', icdCode: 'E55.9', fieldType: 'diagnosis' },
  ],
  procedures: [
    { id: 'pr-g1', value: 'تخطيط القلب الكهربائي (12-Lead ECG)', category: 'Diagnostic', fieldType: 'procedures' },
    { id: 'pr-g2', value: 'قياس الأكسجة والعلامات الحيوية الشاملة (Full Vitals & SpO2)', category: 'Triage', fieldType: 'procedures' },
    { id: 'pr-g3', value: 'تضميد جرح معقم أو رفع خيوط جراحية (Sterile Dressing / Suture Removal)', category: 'Minor', fieldType: 'procedures' },
  ],
  labs: [
    { id: 'lab-g1', value: 'CBC with Differential (صورة الدم الكاملة)', category: 'Hematology', fieldType: 'labs' },
    { id: 'lab-g2', value: 'CRP & ESR (مؤشرات الالتهاب)', category: 'Inflammatory', fieldType: 'labs' },
    { id: 'lab-g3', value: 'FBS & HbA1c (السكر الصائم والتراكمي)', category: 'Metabolic', fieldType: 'labs' },
    { id: 'lab-g4', value: 'RFT & Serum Electrolytes (وظائف الكلى والشوارد: Urea, Creatinine, Na+, K+)', category: 'Renal', fieldType: 'labs' },
    { id: 'lab-g5', value: 'LFT (وظائف الكبد: ALT, AST, ALP, Total/Direct Bilirubin)', category: 'Hepatic', fieldType: 'labs' },
    { id: 'lab-g6', value: 'Lipid Profile (الدهون الكاملة: Cholesterol, TG, LDL, HDL)', category: 'Metabolic', fieldType: 'labs' },
    { id: 'lab-g7', value: 'TSH & Free T4 (وظائف الغدة الدرقية)', category: 'Endocrine', fieldType: 'labs' },
    { id: 'lab-g8', value: 'GUE (فحص البول العام)', category: 'Urine', fieldType: 'labs' },
    { id: 'lab-g9', value: 'Vitamin D3, Vitamin B12 & Serum Ferritin', category: 'Vitamins', fieldType: 'labs' },
    { id: 'lab-g10', value: 'Coagulation Profile (PT, PTT, INR)', category: 'Coagulation', fieldType: 'labs' },
    { id: 'lab-g11', value: 'Viral Screen (HBsAg, Anti-HCV, HIV)', category: 'Serology', fieldType: 'labs' },
  ],
  radiology: [
    { id: 'rad-g1', value: 'Chest X-Ray PA & Lateral (أشعة الصدر)', category: 'X-Ray', fieldType: 'radiology' },
    { id: 'rad-g2', value: 'Abdominal & Pelvic Ultrasound (سونار البطن والحوض)', category: 'Ultrasound', fieldType: 'radiology' },
    { id: 'rad-g3', value: 'Non-Contrast CT Brain (مفراس الدماغ)', category: 'CT', fieldType: 'radiology' },
    { id: 'rad-g4', value: 'Contrast-Enhanced CT Abdomen & Pelvis (مفراس البطن بالصبغة)', category: 'CT', fieldType: 'radiology' },
    { id: 'rad-g5', value: '12-Lead ECG & Echocardiography (تخطيط وإيكو القلب)', category: 'Cardiac', fieldType: 'radiology' },
  ],
  pathology: [
    { id: 'pat-g1', value: 'FNAC (Fine Needle Aspiration Cytology — خزعة الإبرة الدقيقة)', category: 'Cytology', fieldType: 'pathology' },
    { id: 'pat-g2', value: 'Tru-Cut Core Needle Biopsy & Histopathology', category: 'Biopsy', fieldType: 'pathology' },
    { id: 'pat-g3', value: 'Excisional Biopsy & Formal Histopathology + IHC', category: 'Surgical Pathology', fieldType: 'pathology' },
  ],
  medications: [
    { id: 'med-g1', value: 'Panadol 500mg Tab (Paracetamol)', defaultDoseOrDetail: '500-1000 mg كل 6-8 ساعات عند اللزوم', maxSingleDoseMg: 1000, maxDailyDoseMg: 4000, fieldType: 'medications' },
    { id: 'med-g2', value: 'Augmentin 1g Tab (Amoxicillin + Clavulanic Acid)', defaultDoseOrDetail: '1000 mg كل 12 ساعة لمدة 5-7 أيام', maxSingleDoseMg: 1000, maxDailyDoseMg: 3000, fieldType: 'medications' },
    { id: 'med-g3', value: 'Controloc 40mg Tab (Pantoprazole)', defaultDoseOrDetail: '40 mg قبل الإفطار بـ 30 دقيقة', maxSingleDoseMg: 40, maxDailyDoseMg: 80, fieldType: 'medications' },
    { id: 'med-g4', value: 'Brufen 400mg Tab (Ibuprofen)', defaultDoseOrDetail: '400 mg كل 8 ساعات بعد الطعام', maxSingleDoseMg: 800, maxDailyDoseMg: 2400, fieldType: 'medications' },
    { id: 'med-g5', value: 'Azithromycin 500mg Tab', defaultDoseOrDetail: '500 mg مرة يومياً لمدة 3 أيام', maxSingleDoseMg: 500, maxDailyDoseMg: 500, fieldType: 'medications' },
  ],
  clinicalAdvice: [
    { id: 'adv-g1', value: 'الالتزام الكامل بمواعيد وجرعات العلاج وعدم التوقف المبكر عن المضاد الحيوي.', category: 'General', fieldType: 'clinicalAdvice' },
    { id: 'adv-g2', value: 'الإكثار من شرب السوائل، الراحة الكافية، والمراجعة بالتحاليل في الموعد المحدد.', category: 'General', fieldType: 'clinicalAdvice' },
    { id: 'adv-g3', value: 'مراجعة الطوارئ فوراً عند تفاقم الأعراض أو ظهور حمى مرتفعة أو ضيق تنفس أو ألم شديد.', category: 'Safety', fieldType: 'clinicalAdvice' },
  ],
};

// ============================================================================
// 5. Smart Autocomplete Builder (Primary Specialty -> Cross-Specialty -> Global)
// ============================================================================

function extractSpecialtyFieldItems(
  spec: SpecialtyConfig,
  field: ClinicalFieldKey,
  priority: number
): AutocompleteItem[] {
  switch (field) {
    case 'chiefComplaint':
      return spec.chiefComplaintsTemplates.map((val, i) => ({
        id: `${spec.id}-cc-${i}`,
        value: val,
        category: spec.nameAr,
        fieldType: field,
        specialtyIds: [spec.id],
        priority,
      }));
    case 'historyOfPresentIllness':
      return spec.historyTemplates.map((val, i) => ({
        id: `${spec.id}-hpi-${i}`,
        value: val,
        category: spec.nameAr,
        fieldType: field,
        specialtyIds: [spec.id],
        priority,
      }));
    case 'examinationFindings':
      return spec.examinationTemplates.map((val, i) => ({
        id: `${spec.id}-ex-${i}`,
        value: val,
        category: spec.nameAr,
        fieldType: field,
        specialtyIds: [spec.id],
        priority,
      }));
    case 'diagnosis':
      return spec.diagnosesTemplates.map((val, i) => ({
        id: `${spec.id}-dx-${i}`,
        value: val,
        category: spec.nameAr,
        fieldType: field,
        specialtyIds: [spec.id],
        priority,
      }));
    case 'procedures':
      return spec.proceduresTemplates.map((proc, i) => ({
        id: `${spec.id}-pr-${i}`,
        value: proc.name,
        defaultDoseOrDetail: proc.deviceOrMaterial || proc.parameters,
        category: spec.nameAr,
        fieldType: field,
        specialtyIds: [spec.id],
        priority,
      }));
    case 'labs':
      return spec.commonDiagnostics
        .filter((d) => d.type === 'lab')
        .map((d, i) => ({
          id: `${spec.id}-lab-${i}`,
          value: d.name,
          category: spec.nameAr,
          fieldType: field,
          specialtyIds: [spec.id],
          priority,
        }));
    case 'radiology':
      return spec.commonDiagnostics
        .filter((d) => d.type === 'radiology')
        .map((d, i) => ({
          id: `${spec.id}-rad-${i}`,
          value: d.name,
          category: spec.nameAr,
          fieldType: field,
          specialtyIds: [spec.id],
          priority,
        }));
    case 'pathology':
      return spec.commonDiagnostics
        .filter((d) => d.type === 'pathology')
        .map((d, i) => ({
          id: `${spec.id}-pat-${i}`,
          value: d.name,
          category: spec.nameAr,
          fieldType: field,
          specialtyIds: [spec.id],
          priority,
        }));
    case 'medications':
      return spec.commonMedications.map((m, i) => ({
        id: `${spec.id}-med-${i}`,
        value: m.drugName,
        defaultDoseOrDetail: `${m.dosage} — ${m.frequency} (${m.duration})`,
        category: m.genericName || spec.nameAr,
        fieldType: field,
        specialtyIds: [spec.id],
        priority,
        maxSingleDoseMg: m.maxSingleDoseMg,
        maxDailyDoseMg: m.maxDailyDoseMg,
        lethalDoseMg: m.lethalDoseMg,
        pediatricMgPerKg: m.pediatricMgPerKg,
        pregnancyRisk: m.pregnancyRisk,
      }));
    case 'clinicalAdvice':
      return spec.clinicalAdviceTemplates.map((val, i) => ({
        id: `${spec.id}-adv-${i}`,
        value: val,
        category: spec.nameAr,
        fieldType: field,
        specialtyIds: [spec.id],
        priority,
      }));
    default:
      return [];
  }
}

/**
 * يسترجع قائمة الإكمال التلقائي الذكية مرتّبة حسب:
 * 1. الاختصاص النشط للطبيب (أولوية عليا)
 * 2. الاختصاصات المتداخلة سريرياً عبر Cross-Specialty Graph
 * 3. المعجم الطبي المشترك وبقية الاختصاصات عند البحث
 */
export function getSmartAutocompleteItems(
  specialtyId: SpecialtyId,
  field: ClinicalFieldKey,
  query = '',
  limit = 60
): AutocompleteItem[] {
  const primarySpec = getSpecialtyConfig(specialtyId);
  const relatedIds = CROSS_SPECIALTY_GRAPH[specialtyId] || [];

  const collected: AutocompleteItem[] = [];
  const seen = new Set<string>();

  const pushUnique = (items: AutocompleteItem[]) => {
    for (const item of items) {
      const normKey = item.value.trim().toLowerCase();
      if (!normKey || seen.has(normKey)) continue;
      seen.add(normKey);
      collected.push(item);
    }
  };

  // Tier 1: Primary Specialty
  pushUnique(extractSpecialtyFieldItems(primarySpec, field, 100));

  // Tier 2: Cross-Specialty Neighbors
  for (const relId of relatedIds) {
    const relSpec = SPECIALTIES_CONFIG[relId];
    if (relSpec) {
      pushUnique(extractSpecialtyFieldItems(relSpec, field, 70));
    }
  }

  // Tier 3: Global Shared Lexicon
  pushUnique(
    (GLOBAL_SHARED_LEXICON[field] || []).map((item) => ({
      ...item,
      priority: 50,
    }))
  );

  // Tier 4: Remaining Specialties (enables broad search across all 18 specialties)
  const usedIds = new Set<SpecialtyId>([specialtyId, ...relatedIds]);
  for (const spec of SPECIALTY_LIST) {
    if (usedIds.has(spec.id)) continue;
    pushUnique(extractSpecialtyFieldItems(spec, field, 30));
  }

  const trimmedQuery = query.trim().toLowerCase();
  if (!trimmedQuery) {
    return collected.slice(0, limit);
  }

  return collected
    .filter(
      (item) =>
        item.value.toLowerCase().includes(trimmedQuery) ||
        (item.defaultDoseOrDetail || '').toLowerCase().includes(trimmedQuery) ||
        (item.category || '').toLowerCase().includes(trimmedQuery) ||
        (item.icdCode || '').toLowerCase().includes(trimmedQuery)
    )
    .slice(0, limit);
}
