// ============================================================================
// Logos Clinic — Specialties Configuration, Iraqi Market Procedures & Rich Autocomplete
// ============================================================================

import {
  SpecialtyId,
  Anatomy3DModelType,
  AutocompleteItem,
  ProcedureEntry,
  AestheticProcedureCategory,
  PlanQuotaConfig,
  SubscriptionPlanId,
} from '@/types/logos';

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
  examinationTemplates: string[];
  diagnosesTemplates: string[];
  /** الإجراءات والقوالب الخاصة بالاختصاص */
  proceduresTemplates: Omit<ProcedureEntry, 'id'>[];
  /** التحاليل والأشعة الشائعة للاختصاص */
  commonDiagnostics: { type: 'lab' | 'radiology' | 'pathology'; name: string; urgency?: 'routine' | 'urgent' }[];
  /** الأدوية والبروتوكولات العلاجية الشائعة */
  commonMedications: {
    drugName: string;
    genericName?: string;
    form: string;
    dosage: string;
    frequency: string;
    duration: string;
    instructions?: string;
  }[];
}

// ============================================================================
// Subscription Plans (متوافقة مع التسعير والحصص)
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
// Detailed Specialty Configurations (مفصلة ومخصصة لكل اختصاص على حدة)
// ============================================================================

export const SPECIALTIES_CONFIG: Record<SpecialtyId, SpecialtyConfig> = {
  // 1. طب الأسنان (Dentistry) — الفك 3D + تشريح الوجه 3D + معرض قبل/بعد + إجراءات العراق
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
      'ألم حاد ونابض في الضرس يزداد مع السوائل الباردة والساخنة',
      'كسر في الحشوة القديمة أو تاج السن مع حساسية عند المضغ',
      'نزيف وتورم في اللثة أثناء تفريش الأسنان مع رائحة فم كريهة',
      'رغبة في تجميل الابتسامة (ابتسامة هوليوود / فينير / تبييض ليزر)',
      'ألم وتورم في جهة ضرس العقل المطمور مع صعوبة في فتح الفم',
      'فقدان سن أو عدة أسنان والرغبة في زراعة الأسنان الفورية أو التقليدية',
      'ألم وطقطقة في مفصل الفك الصدغي (TMJ) مع صداع صباحي',
      'تصبغات جيرية وقلح متراكم يحتاج تنظيف وتلميع بالموجات فوق الصوتية',
    ],
    examinationTemplates: [
      'Deep carious lesion reaching pulp chamber, positive cold test, tender to vertical percussion.',
      'Generalized marginal gingivitis with supra- and subgingival calculus deposits, BOP (+).',
      'Partially impacted lower third molar (#38/#48) with mild pericoronitis and local erythema.',
      'Fractured mesio-occlusal composite restoration with recurrent secondary caries.',
      'Edentulous ridge with adequate bone height and keratinized mucosa suitable for implant placement.',
      'TMJ clicking on opening with mild masseteric muscle tenderness on palpation.',
    ],
    diagnosesTemplates: [
      'Irreversible Pulpitis (التهاب لب السن غير الردود)',
      'Acute Apical Periodontitis (التهاب ما حول الذروة الحاد)',
      'Dental Caries — Dentin Involvement (تسوس الأسنان العميق)',
      'Chronic Generalized Periodontitis (التهاب النسج الداعمة المزمن)',
      'Impacted Mandibular Third Molar (ضرس عقل سفلي مطمور)',
      'Periapical Abscess without Sinus (خراج ذروي حاد)',
      'Dental Fluorosis / Intrinsic Staining (تصبغ الأسنان)',
      'Temporomandibular Joint Dysfunction (اضطراب مفصل الفك)',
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
    ],
    commonMedications: [
      { drugName: 'Augmentin 1g Tab', genericName: 'Amoxicillin + Clavulanic Acid', form: 'Tab', dosage: '1000 mg', frequency: 'مرتين يومياً (كل 12 ساعة)', duration: '5 أيام', instructions: 'بعد الطعام' },
      { drugName: 'Flagyl 500mg Tab', genericName: 'Metronidazole', form: 'Tab', dosage: '500 mg', frequency: '3 مرات يومياً (كل 8 ساعات)', duration: '5 أيام', instructions: 'بعد الطعام' },
      { drugName: 'Brufen 600mg Tab', genericName: 'Ibuprofen', form: 'Tab', dosage: '600 mg', frequency: 'عند الحاجة أو مرتين يومياً', duration: '3 أيام', instructions: 'بعد الأكل' },
      { drugName: 'Cataflam 50mg Tab', genericName: 'Diclofenac Potassium', form: 'Tab', dosage: '50 mg', frequency: 'مرتين يومياً', duration: '3 أيام', instructions: 'بعد الطعام' },
      { drugName: 'Chlorhexidine 0.12% Mouthwash', genericName: 'Chlorhexidine Gluconate', form: 'Mouthwash', dosage: '15 ml', frequency: 'مضمضة مرتين يومياً', duration: '7 أيام', instructions: 'عدم الأكل أو الشرب لمدة 30 دقيقة بعدها' },
    ],
  },

  // 2. الجلدية والتجميل الطبي (Dermatology) — معرض قبل/بعد + ليزر وحقن العراق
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
      'حب الشباب الملتهب مع آثار وندبات في الوجه والظهر',
      'تصبغات وكلف عميق في الوجه يزداد مع التعرض للشمس',
      'تساقط شعر شديد وفراغات في فروة الرأس (تساقط وراثي / كربي)',
      'جلسة إزالة الشعر بالليزر البارد للجسم أو الوجه',
      'رغبة في نضارة البشرة، شد الوجه، أو جلسات حقن ميزوثيرابي / سكين بوستر',
      'حكة واحمرار وقشور مزمنة في الجلد (أكزيما / صدفية)',
      'ثآليل جلدية أو زوائد لحمية تحتاج كوي بالليزر أو التبريد',
    ],
    examinationTemplates: [
      'Multiple inflammatory papules, pustules, and post-acne ice-pick/boxcar scars over cheeks and forehead.',
      'Centrofacial hyperpigmented macules with irregular borders consistent with mixed epidermal-dermal melasma.',
      'Diffuse hair thinning over vertex and frontal scalp with positive hair pull test.',
      'Well-demarcated erythematous plaques with silvery-white scales over extensor surfaces.',
      'Fitzpatrick Skin Type III-IV, suitable for Alexandrite/Nd:YAG dual-wavelength laser.',
    ],
    diagnosesTemplates: [
      'Acne Vulgaris — Moderate to Severe (حب الشباب المتوسط إلى الشديد)',
      'Post-Acne Atrophic Scarring (ندبات ما بعد حب الشباب)',
      'Melasma / Hyperpigmentation (الكلف والتصبغات الجلدية)',
      'Androgenetic Alopecia / Telogen Effluvium (تساقط الشعر الوراثي / الكربي)',
      'Atopic Dermatitis / Eczema (الأكزيما التأتبية)',
      'Plaque Psoriasis (الصدفية اللويحية)',
      'Fungal Dermatophytosis / Tinea (الالتهابات الفطرية الجلدية)',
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
    ],
    commonMedications: [
      { drugName: 'Roaccutane 20mg Cap', genericName: 'Isotretinoin', form: 'Cap', dosage: '20 mg', frequency: 'مرة واحدة يومياً بعد وجبة دسمة', duration: '30 يوم', instructions: 'يمنع الحمل تماماً أثناء العلاج وبعده بشهر' },
      { drugName: 'Doxycycline 100mg Cap', genericName: 'Doxycycline Hyclate', form: 'Cap', dosage: '100 mg', frequency: 'مرتين يومياً', duration: '14 يوم', instructions: 'مع كوب ماء كبير وعدم الاستلقاء لمدة 30 دقيقة' },
      { drugName: 'Differin 0.1% Gel', genericName: 'Adapalene', form: 'Gel', dosage: 'طبقة رقيقة', frequency: 'مساءً قبل النوم', duration: '30 يوم', instructions: 'يستخدم ليلاً مع واقي شمس صباحاً' },
      { drugName: 'La Roche-Posay Anthelios SPF 50+', genericName: 'Broad Spectrum Sunscreen', form: 'Cream', dosage: 'كمية كافية', frequency: 'صباحاً ويجدد كل ساعتين', duration: 'يومياً', instructions: 'قبل التعرض للشمس بـ 15 دقيقة' },
      { drugName: 'Minoxidil 5% Topical Spray', genericName: 'Minoxidil', form: 'Spray', dosage: '6 بخات (1 مل)', frequency: 'مرتين يومياً على فروة جافة', duration: '3 أشهر', instructions: 'تدليك لطيف وغسل اليدين' },
    ],
  },

  // 3. الجراحة التجميلية والترميمية (Plastic Surgery) — تشريح الوجه 3D + معرض قبل/بعد + الحقن والعمليات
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
      'استشارة تجميل الأنف (Rhinoplasty) لتعديل انحراف الحاجز أو تقويم جسر وأرنبة الأنف',
      'حقن فيلر الشفاه أو الكونتور (تكساس / نفرتيتي / خدود / تحت العين)',
      'حقن بوتوكس للتجاعيد التعبيرية في الجبهة وحول العينين أو فرط التعرق',
      'شد الوجه والرقبة بالخيوط الذهبية / الجراحية أو جهاز الهايفو (HIFU)',
      'شفط الدهون ونحت القوام بالفيزر (VASER Liposuction) أو شد البطن',
      'تجميل الجفون العلوي والسفلي (Blepharoplasty) وإزالة الترهلات',
      'ترميم آثار الحروق والندبات الجراحية القديمة',
    ],
    examinationTemplates: [
      'Dorsal nasal hump with mild septal deviation to the left and drooping nasal tip; thick-to-moderate sebaceous skin.',
      'Dynamic rhytids over glabella, frontalis, and lateral canthal lines (crow’s feet) on animation.',
      'Mild-to-moderate malar volume loss and tear trough hollowing with good skin elasticity.',
      'Localized subcutaneous adiposity in abdomen and flanks with mild skin laxity.',
    ],
    diagnosesTemplates: [
      'Nasal Deformity / Deviated Nasal Septum (تشوه الأنف وانحراف الوتيرة)',
      'Facial Volume Loss & Aging Rhytids (فقدان الحجم والتجاعيد التعبيرية)',
      'Dermatochalasis of Upper Eyelids (ترهل الجفون العلوية)',
      'Localized Lipodystrophy (تجمع الدهون الموضعي)',
      'Hypertrophic / Keloid Scar (ندبة تضخمية / جدرة)',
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
    ],
    commonMedications: [
      { drugName: 'Augmentin 1g Tab', genericName: 'Amoxicillin + Clavulanic Acid', form: 'Tab', dosage: '1000 mg', frequency: 'مرتين يومياً', duration: '7 أيام', instructions: 'بعد الطعام' },
      { drugName: 'Reparil-Dragees Tab', genericName: 'Aescin', form: 'Tab', dosage: '40 mg', frequency: '3 مرات يومياً', duration: '7 أيام', instructions: 'لتقليل التورم والوذمة بعد الإجراء' },
      { drugName: 'Arnica Montana / Thrombophob Gel', genericName: 'Heparinoid', form: 'Gel', dosage: 'دهن موضعي', frequency: 'مرتين يومياً', duration: '5 أيام', instructions: 'على مناطق الكدمات بلطف' },
      { drugName: 'Fucidin H Cream', genericName: 'Fusidic Acid + Hydrocortisone', form: 'Cream', dosage: 'طبقة رقيقة', frequency: 'مرتين يومياً', duration: '5 أيام', instructions: 'على مكان الغرز أو الحقن' },
    ],
  },

  // 4. أمراض القلب والأوعية الدموية (Cardiology) — مجسم القلب التشريحي 3D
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
      'ألم ضاغط في منتصف الصدر يمتد إلى الكتف الأيسر أو الفك يزداد مع الجهد',
      'ضيق في التنفس عند المشي أو صعود الدرج مع تورم في الكاحلين',
      'خفقان وتسارع مفاجئ في ضربات القلب مع دوخة',
      'ارتفاع ضغط الدم غير المسيطر عليه رغم استخدام العلاج',
      'متابعة دورية بعد القسطرة القلبية أو زرع الشبكات التاجية (Stents)',
    ],
    examinationTemplates: [
      'Alert, no acute distress at rest. JVP not elevated. S1, S2 audible with soft systolic murmur at apex. Clear lung bases. No peripheral pitting edema.',
      'BP elevated; regular rhythm; bilateral basal fine crackles; mild bilateral ankle edema (+1).',
    ],
    diagnosesTemplates: [
      'Essential Hypertension (ارتفاع ضغط الدم الأساسي)',
      'Stable Angina Pectoris / Ischemic Heart Disease (الذبحة الصدرية المستقرة / نقص التروية)',
      'Heart Failure with Reduced Ejection Fraction — HFrEF (قصور القلب)',
      'Atrial Fibrillation (الرجفان الأذيني)',
      'Dyslipidemia (اضطراب دهون الدم)',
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
    ],
    commonMedications: [
      { drugName: 'Aspirin Protect 100mg Tab', genericName: 'Acetylsalicylic Acid', form: 'Tab', dosage: '100 mg', frequency: 'مرة واحدة يومياً بعد الغداء', duration: 'مستمر', instructions: 'بعد الطعام' },
      { drugName: 'Plavix 75mg Tab', genericName: 'Clopidogrel', form: 'Tab', dosage: '75 mg', frequency: 'مرة واحدة يومياً', duration: 'مستمر', instructions: 'حسب إرشادات الطبيب' },
      { drugName: 'Concor 5mg Tab', genericName: 'Bisoprolol', form: 'Tab', dosage: '5 mg', frequency: 'مرة واحدة صباحاً', duration: 'مستمر', instructions: 'مراقبة النبض والضغط' },
      { drugName: 'Crestor 20mg Tab', genericName: 'Rosuvastatin', form: 'Tab', dosage: '20 mg', frequency: 'مرة واحدة مساءً', duration: 'مستمر', instructions: 'ليلاً' },
      { drugName: 'Entresto 49/51mg Tab', genericName: 'Sacubitril / Valsartan', form: 'Tab', dosage: '100 mg', frequency: 'مرتين يومياً', duration: 'مستمر', instructions: 'مراقبة الضغط والبوتاسيوم' },
    ],
  },

  // 5. طب وجراحة العيون (Ophthalmology) — مجسم العين التشريحي 3D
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
      'ضعف وتشوش تدريجي في الرؤية البعيدة أو القريبة',
      'جفاف وحرقة واحمرار في العين مع إجهاد الشاشات',
      'غشاوة وضبابية في الرؤية بسبب الساد (الماء الأبيض)',
      'فحص شبكية العين الدوري لمرضى السكري وارتفاع الضغط',
      'استشارة تصحيح البصر بالليزك / الفيمتو سمايل (LASIK / Femto-SMILE)',
    ],
    examinationTemplates: [
      'VA: 6/6 OD, 6/9 OS. Cornea clear, anterior chamber deep and quiet, pupils round and reactive. Lens clear. Fundus: normal optic disc and macula.',
      'Nuclear sclerosis grade II cataract; IOP 16 mmHg OU by applanation tonometry.',
    ],
    diagnosesTemplates: [
      'Refractive Error — Myopia / Astigmatism (خطأ انكساري: قصر نظر / استكماتيزم)',
      'Dry Eye Syndrome / Blepharitis (جفاف العين والتهاب الجفون)',
      'Senile Cataract (الساد / الماء الأبيض)',
      'Diabetic Retinopathy (اعتلال الشبكية السكري)',
      'Primary Open-Angle Glaucoma (الزرق / ارتفاع ضغط العين)',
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
    ],
  },

  // 6. طب الأعصاب (Neurology) — مجسم الدماغ والعمود الفقري 3D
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
      'صداع نصفي نابض متكرر مصحوب بغثيان وتحسس من الضوء والصوت',
      'خدر وتنميل في الأطراف مع ضعف في قوة القبضة أو المشي',
      'نوبات دوار وعدم توازن عند تغيير وضعية الرأس',
      'متابعة نوبات الصرع أو التشنجات العصبية',
      'ضعف مفاجئ في نصف الوجه (شلل العصب السابع / Bell’s Palsy)',
    ],
    examinationTemplates: [
      'Conscious, oriented x3. Cranial nerves II-XII intact. Motor power 5/5 in all four limbs. DTRs +2 symmetric. Plantar flexor bilaterally. Normal gait and coordination.',
      'Left lower motor neuron facial nerve palsy (House-Brackmann Grade III); intact extraocular movements.',
    ],
    diagnosesTemplates: [
      'Migraine without/with Aura (الشقيقة / الصداع النصفي)',
      'Tension-Type Headache (الصداع التوتري)',
      'Peripheral Neuropathy (اعتلال الأعصاب المحيطية)',
      'Bell’s Palsy — Idiopathic Facial Nerve Palsy (شلل العصب السابع)',
      'Epilepsy / Seizure Disorder (الصرع)',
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
      { drugName: 'Imigran 50mg Tab', genericName: 'Sumatriptan', form: 'Tab', dosage: '50 mg', frequency: 'عند بداية نوبة الشقيقة', duration: 'عند اللزوم', instructions: 'الحد الأقصى حبتين خلال 24 ساعة' },
      { drugName: 'Neurobion Tab', genericName: 'Vitamin B1 + B6 + B12', form: 'Tab', dosage: '1 حبة', frequency: 'مرتين يومياً', duration: '30 يوم', instructions: 'بعد الطعام' },
      { drugName: 'Lyrica 75mg Cap', genericName: 'Pregabalin', form: 'Cap', dosage: '75 mg', frequency: 'مرتين يومياً', duration: '30 يوم', instructions: 'قد يسبب النعاس' },
    ],
  },

  // 7. جراحة الجملة العصبية (Neurosurgery) — مجسم الدماغ والعمود الفقري 3D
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
      'ألم أسفل الظهر يمتد إلى الساق والقدم (عرق النسا / انزلاق غضروفي قطني L4-L5 / L5-S1)',
      'ألم في الرقبة يمتد إلى الكتف والذراع مع تنميل الأصابع (انزلاق عنقي)',
      'متابعة أورام الدماغ أو استسقاء الدماغ أو إصابات الرأس',
    ],
    examinationTemplates: [
      'Positive Straight Leg Raise (SLR) test at 40 degrees on the right; mild weakness in right EHL (4/5); diminished right ankle jerk.',
    ],
    diagnosesTemplates: [
      'Lumbar Disc Herniation L4-L5 / L5-S1 with Radiculopathy (انزلاق غضروفي قطني)',
      'Cervical Spondylotic Myelopathy / Radiculopathy (انزلاق غضروفي عنقي)',
      'Lumbar Spinal Canal Stenosis (تضيق القناة الشوكية القطنية)',
    ],
    proceduresTemplates: [
      { name: 'حقن جذور الأعصاب فوق الجافية (Epidural Steroid Nerve Root Block)', category: 'general_procedure', fee: 200000 },
      { name: 'رفع الانزلاق الغضروفي بالميكروسكوب / المنظار (Microdiscectomy)', category: 'general_procedure', fee: 2500000 },
    ],
    commonDiagnostics: [
      { type: 'radiology', name: 'رنين مغناطيسي للفقرات القطنية أو العنقية (Lumbosacral / Cervical Spine MRI)', urgency: 'routine' },
      { type: 'radiology', name: 'مفراس حلزوني للدماغ أو العمود الفقري (CT Scan)', urgency: 'urgent' },
    ],
    commonMedications: [
      { drugName: 'Arcoxia 90mg Tab', genericName: 'Etoricoxib', form: 'Tab', dosage: '90 mg', frequency: 'مرة واحدة يومياً بعد الطعام', duration: '10 أيام' },
      { drugName: 'Sirdalud 4mg Tab', genericName: 'Tizanidine', form: 'Tab', dosage: '4 mg', frequency: 'مساءً قبل النوم', duration: '10 أيام' },
      { drugName: 'Gabapentin 300mg Cap', genericName: 'Gabapentin', form: 'Cap', dosage: '300 mg', frequency: 'مرتين يومياً', duration: '30 يوم' },
    ],
  },

  // 8. الجراحة العامة (General Surgery) — مجسم الأعضاء الجراحية 3D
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
      'ألم في أعلى البطن الأيمن يزداد بعد الأكلات الدسمة (حصى المرارة)',
      'تورم في المنطقة الإربية أو السرة يظهر مع السعال والوقوف (فتق إربي / سري)',
      'ألم ونزيف شرجي أثناء التغوط (بواسير / شرخ شرجي / ناسور)',
      'كتلة في الثدي أو الغدة الدرقية تحتاج تقييم جراحي',
    ],
    examinationTemplates: [
      'Abdomen soft, lax; positive Murphy’s sign in RHC; reducible right inguinal hernia with positive cough impulse.',
    ],
    diagnosesTemplates: [
      'Calculous Cholecystitis / Cholelithiasis (حصى والتهاب المرارة)',
      'Inguinal / Umbilical Hernia (فتق إربي / سري)',
      'Internal/External Hemorrhoids & Anal Fissure (بواسير وشرخ شرجي)',
      'Pilonidal Sinus (الناسور العصعصي)',
    ],
    proceduresTemplates: [
      { name: 'استئصال المرارة بالمنظار (Laparoscopic Cholecystectomy)', category: 'general_procedure', fee: 1500000 },
      { name: 'إصلاح الفتق بالشبكة (Mesh Hernioplasty)', category: 'general_procedure', fee: 1000000 },
      { name: 'عملية البواسير أو الناسور بالليزر (Laser Hemorrhoidoplasty / FiLaC)', category: 'laser', fee: 850000 },
    ],
    commonDiagnostics: [
      { type: 'radiology', name: 'سونار البطن والحوض (Abdominal & Pelvic Ultrasound)', urgency: 'routine' },
      { type: 'lab', name: 'تحاليل ما قبل العملية (CBC, LFT, RFT, Coagulation Profile, Viral Screen)', urgency: 'routine' },
    ],
    commonMedications: [
      { drugName: 'Augmentin 1g Tab', genericName: 'Amoxicillin + Clavulanic Acid', form: 'Tab', dosage: '1000 mg', frequency: 'مرتين يومياً', duration: '7 أيام' },
      { drugName: 'Daflon 500mg Tab', genericName: 'Diosmin + Hesperidin', form: 'Tab', dosage: '500 mg', frequency: 'مرتين يومياً', duration: '14 يوم' },
      { drugName: 'Procto-Glyvenol Cream', genericName: 'Tribenoside + Lidocaine', form: 'Cream', dosage: 'موضعي', frequency: 'مرتين يومياً', duration: '10 أيام' },
    ],
  },

  // 9. جراحة العظام والمفاصل (Orthopedics) — مجسم المفاصل والعمود الفقري 3D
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
      'ألم وتيبس في مفصل الركبة يزداد عند صعود الدرج والجلوس الطويل (سوفان الركبة)',
      'ألم في الكتف مع صعوبة في رفع الذراع (تمزق أوتار الكتف / الكتف المتجمد)',
      'إصابة رياضية والتواء في الكاحل أو الركبة',
      'ألم كعب القدم الصباحي (مسمار القدم / التهاب اللفافة الأخمصية)',
    ],
    examinationTemplates: [
      'Mild effusion in right knee joint, crepitus on flexion-extension, intact ACL/PCL (negative Lachman), medial joint line tenderness.',
    ],
    diagnosesTemplates: [
      'Knee Osteoarthritis — Grade II/III (سوفان / خشونة مفصل الركبة)',
      'Rotator Cuff Tendinitis / Impingement (التهاب أوتار الكتف)',
      'Plantar Fasciitis / Calcaneal Spur (التهاب اللفافة الأخمصية)',
      'Vitamin D Deficiency & Osteopenia (نقص فيتامين D وهشاشة العظام)',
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
      { drugName: 'Celebrex 200mg Cap', genericName: 'Celecoxib', form: 'Cap', dosage: '200 mg', frequency: 'مرة أو مرتين يومياً بعد الطعام', duration: '10 أيام' },
      { drugName: 'D-Cure 25,000 IU Ampoule', genericName: 'Cholecalciferol', form: 'Oral Amp', dosage: '25,000 IU', frequency: 'أسبوعياً', duration: '8 أسابيع' },
      { drugName: 'Voltaren Emulgel 2%', genericName: 'Diclofenac Diethylamine', form: 'Gel', dosage: 'دهن موضعي', frequency: '3 مرات يومياً', duration: '14 يوم' },
    ],
  },

  // 10. طب الأطفال (Pediatrics) — بدون 3D، مع أدوات شرح للأهل وحاسبة الجرعات ومخطط النمو واللقاحات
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
      'ارتفاع في درجة الحرارة مع سعال وسيلان أنف (التهاب مجاري تنفسية علوية)',
      'إسهال متكرر وقيء مع قلة الرضاعة أو الشهية (نزلة معوية)',
      'متابعة النمو والوزن والطول وجدول اللقاحات الدوري للرضيع',
      'صفير في الصدر وضيق تنفس (حساسية الصدر / التهاب القصيبات)',
      'مغص وغازات متكررة عند الرضيع',
    ],
    examinationTemplates: [
      'Active, alert child, good hydration, capillary refill < 2 sec. Throat mildly congested, TMs clear bilaterally. Chest clear with equal bilateral air entry. Abdomen soft, non-tender.',
    ],
    diagnosesTemplates: [
      'Acute Viral Upper Respiratory Tract Infection (التهاب المجاري التنفسية العلوية الفيروسي)',
      'Acute Gastroenteritis — Mild/No Dehydration (نزلة معوية حادة)',
      'Acute Otitis Media (التهاب الأذن الوسطى الحاد)',
      'Acute Bronchiolitis / Reactive Airway Disease (التهاب القصيبات / تحسس الصدر)',
      'Well-Child Checkup & Routine Immunization (فحص النمو الدوري واللقاحات)',
    ],
    proceduresTemplates: [
      { name: 'جلسة تبخير موسع قصبات (Nebulizer Inhalation Session)', category: 'general_procedure', fee: 10000 },
      { name: 'تقييم مخطط النمو والمعالم التطورية (WHO Growth & Milestone Assessment)', category: 'general_procedure', fee: 0 },
    ],
    commonDiagnostics: [
      { type: 'lab', name: 'تحليل صورة الدم الكاملة والالتهاب (CBC & CRP)', urgency: 'routine' },
      { type: 'lab', name: 'تحليل الخروج العام والزراعة (General Stool Exam)', urgency: 'routine' },
      { type: 'lab', name: 'تحليل الإدرار العام (General Urine Exam)', urgency: 'routine' },
    ],
    commonMedications: [
      { drugName: 'Panadol Baby & Infant Suspension', genericName: 'Paracetamol 120mg/5ml', form: 'Syrup', dosage: '15 mg/kg/dose', frequency: 'كل 6 ساعات عند الحرارة', duration: '3-5 أيام', instructions: 'حسب وزن الطفل' },
      { drugName: 'Augmentin 457mg/5ml Susp', genericName: 'Amoxicillin + Clavulanic Acid', form: 'Syrup', dosage: '45 mg/kg/day مقسمة مرتين', frequency: 'كل 12 ساعة', duration: '7 أيام', instructions: 'يحفظ في الثلاجة بعد الحل' },
      { drugName: 'ORS Rehydration Sachet', genericName: 'Oral Rehydration Salts', form: 'Powder', dosage: 'كيس في 200 مل ماء', frequency: 'بعد كل إسهال أو قيء', duration: '3 أيام', instructions: 'إعطاء السوائل ببطء بالملعقة' },
      { drugName: 'Biogaia Probiotic Drops', genericName: 'Lactobacillus reuteri', form: 'Drops', dosage: '5 قطرات', frequency: 'مرة واحدة يومياً', duration: '14 يوم' },
    ],
  },

  // 11. الطب الباطني (Internal Medicine)
  internal_medicine: {
    id: 'internal_medicine',
    nameAr: 'الطب الباطني والأمراض المزمنة',
    nameEn: 'Internal Medicine',
    accentColor: '#0F766E',
    secondaryAccent: '#115E59',
    primary3DModel: 'surgical_visceral',
    enableBeforeAfterGallery: false,
    enableLaserAndInjections: false,
    enablePediatricsTools: false,
    chiefComplaintsTemplates: [
      'متابعة داء السكري من النوع الثاني وضبط السكر التراكمي',
      'ارتفاع ضغط الدم والصداع والدوخة',
      'ألم وحرقة في رأس المعدة وارتجاع مريئي (GERD)',
      'إعياء عام وفقر دم ونقص الفيتامينات',
    ],
    examinationTemplates: [
      'General condition fair, afebrile, no pallor or jaundice. Chest clear, heart sounds normal, abdomen soft with mild epigastric tenderness.',
    ],
    diagnosesTemplates: [
      'Type 2 Diabetes Mellitus (داء السكري من النوع الثاني)',
      'Essential Hypertension (ارتفاع ضغط الدم)',
      'Gastroesophageal Reflux Disease / Gastritis (ارتجاع المريء والتهاب المعدة)',
      'Iron Deficiency Anemia (فقر الدم بعوز الحديد)',
    ],
    proceduresTemplates: [
      { name: 'فحص السكر الفوري وتخطيط القلب (RBS + ECG)', category: 'general_procedure', fee: 15000 },
    ],
    commonDiagnostics: [
      { type: 'lab', name: 'السكر التراكمي والصائم (HbA1c, FBS)', urgency: 'routine' },
      { type: 'lab', name: 'وظائف الكلى والكبد والدهون (RFT, LFT, Lipid Profile, CBC, Ferritin)', urgency: 'routine' },
      { type: 'lab', name: 'فحص جرثومة المعدة في الخروج (H. Pylori Stool Antigen)', urgency: 'routine' },
    ],
    commonMedications: [
      { drugName: 'Glucophage XR 1000mg Tab', genericName: 'Metformin', form: 'Tab', dosage: '1000 mg', frequency: 'مرة واحدة مساءً بعد العشاء', duration: 'مستمر' },
      { drugName: 'Nexium 40mg Tab', genericName: 'Esomeprazole', form: 'Tab', dosage: '40 mg', frequency: 'مرة واحدة صباحاً قبل الفطور بـ 30 دقيقة', duration: '30 يوم' },
      { drugName: 'Feroglobin B12 Cap', genericName: 'Iron + Folic Acid + B12', form: 'Cap', dosage: '1 كبسولة', frequency: 'مرة واحدة يومياً بعد الغداء', duration: '30 يوم' },
    ],
  },

  // 12. النسائية والتوليد (OB/GYN)
  obgyn: {
    id: 'obgyn',
    nameAr: 'النسائية والتوليد والعقم',
    nameEn: 'Obstetrics & Gynecology',
    accentColor: '#E11D48',
    secondaryAccent: '#BE123C',
    primary3DModel: 'obgyn_pelvic',
    enableBeforeAfterGallery: false,
    enableLaserAndInjections: false,
    enablePediatricsTools: false,
    chiefComplaintsTemplates: [
      'متابعة الحمل الدوري وفحص السونار ونبض الجنين',
      'اضطراب الدورة الشهرية وتكيس المبايض (PCOS)',
      'تأخر الإنجاب ومتابعة التبويض',
      'التهابات نسائية وإفرازات وحكة',
    ],
    examinationTemplates: [
      'Gravid uterus corresponding to gestational age; FHR positive ~145 bpm; normal amniotic fluid volume.',
    ],
    diagnosesTemplates: [
      'Normal Intrauterine Pregnancy — Routine Antenatal Care (متابعة حمل طبيعي)',
      'Polycystic Ovary Syndrome — PCOS (متلازمة تكيس المبايض)',
      'Vulvovaginal Candidiasis / Bacterial Vaginosis (التهابات نسائية)',
    ],
    proceduresTemplates: [
      { name: 'سونار الحوض أو متابعة الحمل (Obstetric / Pelvic Ultrasound)', category: 'general_procedure', fee: 30000 },
      { name: 'سونار رباعي الأبعاد للجنين (4D Fetal Anomaly Scan)', category: 'general_procedure', fee: 60000 },
    ],
    commonDiagnostics: [
      { type: 'lab', name: 'تحاليل الحامل الشاملة (CBC, Blood Group/Rh, FBS, GUE, TSH, Toxoplasma)', urgency: 'routine' },
      { type: 'lab', name: 'تحاليل الهرمونات (LH, FSH, Prolactin, AMH, TSH)', urgency: 'routine' },
    ],
    commonMedications: [
      { drugName: 'Folic Acid 5mg Tab', genericName: 'Folic Acid', form: 'Tab', dosage: '5 mg', frequency: 'مرة واحدة يومياً', duration: '3 أشهر' },
      { drugName: 'Pregnacare Max Tab', genericName: 'Prenatal Multivitamin + Omega-3', form: 'Tab', dosage: 'حبتين يومياً', frequency: 'بعد الغداء', duration: '30 يوم' },
      { drugName: 'Duphaston 10mg Tab', genericName: 'Dydrogesterone', form: 'Tab', dosage: '10 mg', frequency: 'مرتين يومياً', duration: '14 يوم' },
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
    enableBeforeAfterGallery: false,
    enableLaserAndInjections: false,
    enablePediatricsTools: false,
    chiefComplaintsTemplates: [
      'انسداد الأنف المزمن وصداع الجيوب الأنفية',
      'ألم وضعف سمع وانسداد في الأذن (شمع الأذن / التهاب الأذن الوسطى)',
      'التهاب اللوزتين المتكرر وبحة الصوت',
      'دوار دهليزي وطنين في الأذن',
    ],
    examinationTemplates: [
      'Otoscopy: congested bulging TM / impacted cerumen. Anterior rhinoscopy: hypertrophied inferior turbinates with deviated septum. Throat: enlarged tonsils.',
    ],
    diagnosesTemplates: [
      'Acute / Chronic Rhinosinusitis (التهاب الجيوب الأنفية)',
      'Allergic Rhinitis (حساسية الأنف)',
      'Acute Tonsillitis / Pharyngitis (التهاب اللوزتين والبلعوم)',
      'Impacted Cerumen / Otitis Externa (تجمع شمع الأذن / التهاب الأذن الخارجية)',
    ],
    proceduresTemplates: [
      { name: 'تنظير الأنف والحنجرة المرن (Flexible Nasopharyngolaryngoscopy)', category: 'general_procedure', fee: 40000 },
      { name: 'شفط وتنظيف الأذن بالميكروسكوب (Microscopic Ear Suction)', category: 'general_procedure', fee: 25000 },
    ],
    commonDiagnostics: [
      { type: 'radiology', name: 'مفراس الجيوب الأنفية (CT Paranasal Sinuses Coronal/Axial)', urgency: 'routine' },
      { type: 'general_procedure' as any, name: 'تخطيط السمع وضغط الأذن (Pure Tone Audiometry & Tympanometry)', urgency: 'routine' },
    ],
    commonMedications: [
      { drugName: 'Nasonex Nasal Spray', genericName: 'Mometasone Furoate', form: 'Spray', dosage: 'بختين في كل فتحة أنف', frequency: 'مرة واحدة يومياً', duration: '30 يوم' },
      { drugName: 'Telfast 180mg Tab', genericName: 'Fexofenadine', form: 'Tab', dosage: '180 mg', frequency: 'مرة واحدة مساءً', duration: '14 يوم' },
      { drugName: 'Otic Drops (Ciproxin HC)', genericName: 'Ciprofloxacin + Hydrocortisone', form: 'Drops', dosage: '3 قطرات', frequency: 'مرتين يومياً في الأذن المصابة', duration: '7 أيام' },
    ],
  },

  // 14. جراحة المسالك البولية (Urology)
  urology: {
    id: 'urology',
    nameAr: 'جراحة الكلى والمسالك البولية',
    nameEn: 'Urology & Andrology',
    accentColor: '#2563EB',
    secondaryAccent: '#1D4ED8',
    primary3DModel: 'urology_renal',
    enableBeforeAfterGallery: false,
    enableLaserAndInjections: false,
    enablePediatricsTools: false,
    chiefComplaintsTemplates: [
      'مغص كلوي حاد في الخاصرة يمتد إلى أسفل البطن (حصى الكلى أو الحالب)',
      'حرقة وتكرار في التبول (التهاب المجاري البولية)',
      'صعوبة وتقطع في التبول الليلي (تضخم البروستات الحميد)',
    ],
    examinationTemplates: [
      'Right renal angle tenderness (+); abdomen soft; external genitalia normal.',
    ],
    diagnosesTemplates: [
      'Renal / Ureteric Calculi — Nephrolithiasis (حصى الكلى / الحالب)',
      'Urinary Tract Infection — UTI (التهاب المجاري البولية)',
      'Benign Prostatic Hyperplasia — BPH (تضخم البروستات الحميد)',
    ],
    proceduresTemplates: [
      { name: 'سونار الكلى والمثانة والبروستات (KUB & Prostate Ultrasound)', category: 'general_procedure', fee: 30000 },
      { name: 'تفتيت الحصى بالليزر بالمنظار (Flexible URS + Holmium Laser Lithotripsy)', category: 'laser', fee: 1500000 },
    ],
    commonDiagnostics: [
      { type: 'lab', name: 'تحليل الإدرار العام والزراعة (GUE & Urine Culture + Sensitivity)', urgency: 'routine' },
      { type: 'lab', name: 'وظائف الكلى وفحص البروستات (RFT, Uric Acid, Total/Free PSA)', urgency: 'routine' },
      { type: 'radiology', name: 'مفراس المسالك البولية بدون صبغة (Non-Contrast CT KUB)', urgency: 'urgent' },
    ],
    commonMedications: [
      { drugName: 'Tavanic 500mg Tab', genericName: 'Levofloxacin', form: 'Tab', dosage: '500 mg', frequency: 'مرة واحدة يومياً', duration: '7 أيام' },
      { drugName: 'Omnic Ocas 0.4mg Tab', genericName: 'Tamsulosin', form: 'Tab', dosage: '0.4 mg', frequency: 'مرة واحدة مساءً بعد العشاء', duration: '30 يوم' },
      { drugName: 'Rowatinex Cap', genericName: 'Essential Terpenes', form: 'Cap', dosage: '1 كبسولة', frequency: '3 مرات يومياً قبل الأكل', duration: '14 يوم' },
    ],
  },

  // 15. أمراض الجهاز الهضمي والكبد (Gastroenterology)
  gastroenterology: {
    id: 'gastroenterology',
    nameAr: 'أمراض الجهاز الهضمي والكبد',
    nameEn: 'Gastroenterology & Hepatology',
    accentColor: '#059669',
    secondaryAccent: '#047857',
    primary3DModel: 'surgical_visceral',
    enableBeforeAfterGallery: false,
    enableLaserAndInjections: false,
    enablePediatricsTools: false,
    chiefComplaintsTemplates: [
      'ألم في رأس المعدة وحرقة وارتجاع حمضي (جرثومة المعدة / قرحة)',
      'انتفاخ وغازات وتقلصات في البطن مع تغير الإخراج (القولون العصبي)',
      'ارتفاع إنزيمات الكبد وتشحم الكبد',
    ],
    examinationTemplates: ['Abdomen soft, mild epigastric and left iliac fossa tenderness, normal bowel sounds.'],
    diagnosesTemplates: [
      'H. Pylori Gastritis / Peptic Ulcer Disease (التهاب المعدة بجرثومة الهيليكوباكتر)',
      'Irritable Bowel Syndrome — IBS (متلازمة القولون العصبي)',
      'Metabolic Dysfunction-Associated Steatotic Liver Disease (تشحم الكبد)',
    ],
    proceduresTemplates: [
      { name: 'ناظور المعدة والاثني عشر (Diagnostic OGD Endoscopy)', category: 'general_procedure', fee: 250000 },
      { name: 'ناظور القولون الكامل (Total Colonoscopy)', category: 'general_procedure', fee: 350000 },
    ],
    commonDiagnostics: [
      { type: 'lab', name: 'فحص جرثومة المعدة (H. Pylori Stool Ag)', urgency: 'routine' },
      { type: 'lab', name: 'وظائف الكبد والفيروسات (LFT, HBsAg, Anti-HCV, CBC)', urgency: 'routine' },
    ],
    commonMedications: [
      { drugName: 'Controloc 40mg Tab', genericName: 'Pantoprazole', form: 'Tab', dosage: '40 mg', frequency: 'مرتين يومياً قبل الأكل بنصف ساعة', duration: '14 يوم' },
      { drugName: 'Duspatalin Retard 200mg Cap', genericName: 'Mebeverine', form: 'Cap', dosage: '200 mg', frequency: 'مرتين يومياً قبل الطعام بـ 20 دقيقة', duration: '30 يوم' },
    ],
  },

  // 16. الأمراض الصدرية والتنفسية (Pulmonology)
  pulmonology: {
    id: 'pulmonology',
    nameAr: 'الأمراض الصدرية والتنفسية',
    nameEn: 'Pulmonology & Respiratory Medicine',
    accentColor: '#0284C7',
    secondaryAccent: '#0369A1',
    primary3DModel: 'surgical_visceral',
    enableBeforeAfterGallery: false,
    enableLaserAndInjections: false,
    enablePediatricsTools: false,
    chiefComplaintsTemplates: [
      'ضيق تنفس وصفير في الصدر وسعال ليلي (الربو القصبي)',
      'سعال مزمن مع بلغم لدى المدخنين (COPD)',
      'متابعة التهاب الرئة أو حساسية الصدر',
    ],
    examinationTemplates: ['Bilateral expiratory wheezes, SpO2 97% on room air, no cyanosis.'],
    diagnosesTemplates: [
      'Bronchial Asthma (الربو القصبي)',
      'Chronic Obstructive Pulmonary Disease — COPD (الانسداد الرئوي المزمن)',
      'Community-Acquired Pneumonia (التهاب الرئة)',
    ],
    proceduresTemplates: [
      { name: 'فحص وظائف الرئة (Spirometry Pulmonary Function Test)', category: 'general_procedure', fee: 35000 },
    ],
    commonDiagnostics: [
      { type: 'radiology', name: 'أشعة الصدر الرقمية (Chest X-Ray PA View)', urgency: 'routine' },
      { type: 'radiology', name: 'مفراس الصدر عالي الدقة (HRCT Chest)', urgency: 'routine' },
    ],
    commonMedications: [
      { drugName: 'Symbicort Turbuhaler 160/4.5', genericName: 'Budesonide + Formoterol', form: 'Inhaler', dosage: 'بختين', frequency: 'مرتين يومياً', duration: '30 يوم', instructions: 'المضمضة بالماء بعد الاستخدام' },
      { drugName: 'Ventolin Evohaler 100mcg', genericName: 'Salbutamol', form: 'Inhaler', dosage: 'بختين', frequency: 'عند ضيق التنفس', duration: 'عند اللزوم' },
      { drugName: 'Singulair 10mg Tab', genericName: 'Montelukast', form: 'Tab', dosage: '10 mg', frequency: 'مرة واحدة مساءً', duration: '30 يوم' },
    ],
  },

  // 17. الغدد الصماء والسكري (Endocrinology)
  endocrinology: {
    id: 'endocrinology',
    nameAr: 'الغدد الصماء والسكري',
    nameEn: 'Endocrinology & Diabetes',
    accentColor: '#7C3AED',
    secondaryAccent: '#6D28D9',
    primary3DModel: 'surgical_visceral',
    enableBeforeAfterGallery: false,
    enableLaserAndInjections: false,
    enablePediatricsTools: false,
    chiefComplaintsTemplates: [
      'خمول أو فرط نشاط الغدة الدرقية وتضخم الرقبة',
      'ضبط السكري التراكمي أو مقاومة الإنسولين والسمنة',
      'نقص فيتامين D وهشاشة العظام',
    ],
    examinationTemplates: ['Thyroid gland mildly enlarged, smooth, non-tender; no tremor; normal reflexes.'],
    diagnosesTemplates: [
      'Primary Hypothyroidism (قصور الغدة الدرقية)',
      'Type 2 Diabetes Mellitus / Insulin Resistance (داء السكري / مقاومة الإنسولين)',
      'Thyroid Nodule (عقدة الغدة الدرقية)',
    ],
    proceduresTemplates: [
      { name: 'سونار الغدة الدرقية (Thyroid & Neck Ultrasound)', category: 'general_procedure', fee: 30000 },
    ],
    commonDiagnostics: [
      { type: 'lab', name: 'هرمونات الغدة الدرقية (TSH, Free T4, Free T3, Anti-TPO)', urgency: 'routine' },
      { type: 'lab', name: 'السكر التراكمي والإنسولين (HbA1c, Fasting Insulin, Vit D3)', urgency: 'routine' },
    ],
    commonMedications: [
      { drugName: 'Euthyrox 50mcg Tab', genericName: 'Levothyroxine', form: 'Tab', dosage: '50 mcg', frequency: 'مرة واحدة صباحاً على الريق', duration: 'مستمر', instructions: 'قبل الفطور بـ 30-45 دقيقة' },
      { drugName: 'Jardiance 10mg Tab', genericName: 'Empagliflozin', form: 'Tab', dosage: '10 mg', frequency: 'مرة واحدة صباحاً', duration: 'مستمر' },
    ],
  },

  // 18. الطب النفسي (Psychiatry)
  psychiatry: {
    id: 'psychiatry',
    nameAr: 'الطب النفسي والصحة النفسية',
    nameEn: 'Psychiatry & Behavioral Health',
    accentColor: '#475569',
    secondaryAccent: '#334155',
    primary3DModel: 'neuro_brain_spine',
    enableBeforeAfterGallery: false,
    enableLaserAndInjections: false,
    enablePediatricsTools: false,
    chiefComplaintsTemplates: [
      'قلق عام ونوبات هلع واضطراب النوم',
      'اكتئاب وفقدان الشغف والإرهاق النفسي',
      'وسواس قهري أو ضغوط ما بعد الصدمة',
    ],
    examinationTemplates: ['Cooperative, well-groomed, coherent speech, anxious affect, intact insight and judgment, denies suicidal ideation.'],
    diagnosesTemplates: [
      'Generalized Anxiety Disorder — GAD (اضطراب القلق العام)',
      'Major Depressive Disorder — MDD (اضطراب الاكتئاب)',
      'Panic Disorder (اضطراب الهلع)',
    ],
    proceduresTemplates: [
      { name: 'جلسة علاج معرفي سلوكي وتقييم نفسي (CBT & Psychiatric Assessment)', category: 'general_procedure', fee: 50000 },
    ],
    commonDiagnostics: [
      { type: 'lab', name: 'استبعاد الأسباب العضوية (TSH, CBC, Vitamin B12, Vitamin D3)', urgency: 'routine' },
    ],
    commonMedications: [
      { drugName: 'Cipralex 10mg Tab', genericName: 'Escitalopram', form: 'Tab', dosage: '10 mg', frequency: 'مرة واحدة صباحاً بعد الفطور', duration: '30 يوم', instructions: 'يبدأ بنصف حبة لأول 5 أيام' },
    ],
  },
};

// ============================================================================
// Global Autocomplete Dictionary Builder (قاموس الإكمال التلقائي الفوري لكل حقل)
// ============================================================================

export function getAutocompleteSuggestions(
  field: 'complaint' | 'examination' | 'diagnosis' | 'procedure' | 'diagnostic' | 'medication' | 'device',
  specialtyId: SpecialtyId,
  query: string
): AutocompleteItem[] {
  const config = SPECIALTIES_CONFIG[specialtyId] || SPECIALTIES_CONFIG.general_surgery;
  const q = query.trim().toLowerCase();

  let pool: AutocompleteItem[] = [];

  if (field === 'complaint') {
    pool = config.chiefComplaintsTemplates.map((item, idx) => ({
      id: `cc-${specialtyId}-${idx}`,
      value: item,
      category: 'شكوى شائعة',
    }));
  } else if (field === 'examination') {
    pool = config.examinationTemplates.map((item, idx) => ({
      id: `ex-${specialtyId}-${idx}`,
      value: item,
      category: 'فحص سريري',
    }));
  } else if (field === 'diagnosis') {
    pool = config.diagnosesTemplates.map((item, idx) => ({
      id: `dx-${specialtyId}-${idx}`,
      value: item,
      category: 'تشخيص',
    }));
  } else if (field === 'procedure') {
    pool = config.proceduresTemplates.map((item, idx) => ({
      id: `pr-${specialtyId}-${idx}`,
      value: item.name,
      category: item.category,
      defaultDoseOrDetail: [item.deviceOrMaterial, item.parameters].filter(Boolean).join(' • '),
    }));
  } else if (field === 'diagnostic') {
    pool = config.commonDiagnostics.map((item, idx) => ({
      id: `dg-${specialtyId}-${idx}`,
      value: item.name,
      category: item.type === 'radiology' ? 'أشعة / تصوير' : 'تحليل مختبري',
    }));
  } else if (field === 'medication') {
    pool = config.commonMedications.map((item, idx) => ({
      id: `rx-${specialtyId}-${idx}`,
      value: item.drugName,
      labelAr: item.genericName,
      category: item.form,
      defaultDoseOrDetail: `${item.dosage} — ${item.frequency} (${item.duration})`,
    }));
  } else if (field === 'device') {
    const iraqiDevicesAndMaterials = [
      'Candela GentleMax Pro (Alexandrite 755nm / Nd:YAG 1064nm)',
      'DEKA SmartXide Fractional CO2 Laser',
      'Cynosure PicoSure 755nm',
      'HydraFacial Syndeo MD',
      'Allergan Botox 100U',
      'Dysport 500U',
      'Juvederm Volift / Volux / Ultra 3',
      'Restylane Kysse / Lyft',
      'Profhilo H+L 2ml',
      'Jalupro Super Hydro',
      'RegenLab PRP Kit',
      'Aptos Visage Threads',
      'Straumann / Osstem / Dentium Implant',
      'German CAD/CAM Monolithic Zirconia',
      'Ivoclar IPS e.max Veneer',
      '3M Filtek Z350 XT Composite',
      'VASERlipo Ultrasound System',
    ];
    pool = iraqiDevicesAndMaterials.map((d, idx) => ({
      id: `dev-${idx}`,
      value: d,
      category: 'جهاز / مادة معتمدة',
    }));
  }

  if (!q) return pool.slice(0, 12);

  return pool
    .filter(
      (item) =>
        item.value.toLowerCase().includes(q) ||
        (item.labelAr && item.labelAr.toLowerCase().includes(q)) ||
        (item.defaultDoseOrDetail && item.defaultDoseOrDetail.toLowerCase().includes(q))
    )
    .slice(0, 12);
}

// ============================================================================
// Helper: Check if Before/After Gallery is Allowed for Specialty
// ============================================================================

export function isBeforeAfterAllowedForSpecialty(specialtyId: SpecialtyId): boolean {
  return specialtyId === 'plastic_surgery' || specialtyId === 'dentistry' || specialtyId === 'dermatology';
}
