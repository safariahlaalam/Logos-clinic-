// ============================================================================
// LOGOS Clinic — Specialties Clinical Configuration Engine (Phase 5 & 13)
// Integrated with Modular Clinical Terminology, Phrase Templates,
// Specialty Procedures Catalog & Honest Safety Metadata
// ============================================================================

import {
  SpecialtyId,
  Anatomy3DModelType,
  AutocompleteItem,
  ProcedureEntry,
  PlanQuotaConfig,
  SubscriptionPlanId,
  ClinicalFieldKey,
  ExtendedClinicalFieldKey,
  ClinicalPhraseTemplate,
  ClinicalFieldCoverageReportItem,
  SafetyReferenceStatus,
  SpecialtyProcedureCatalogItem,
} from '@/types/logos';
import {
  getPhraseTemplatesForField,
  getSharedCanonicalItemsForField,
  getSpecialtyProcedureCatalog,
  getSpecialtyOrderSets,
  SPECIALTY_SCORING_SYSTEMS,
  getFavoriteTermValues,
  getRecentTermValues,
  getLocalCustomTerms,
  rankClinicalAutocompleteItems,
  buildHonestCoverageReport,
  InvestigationOrderSet,
} from '@/lib/clinical-terminology/catalog';

export interface SpecialtyMedicationTemplate {
  drugName: string;
  brandName?: string;
  genericName?: string;
  genericDrugId?: string;
  form: string;
  dosage: string;
  route?:
    | 'oral'
    | 'iv'
    | 'im'
    | 'sc'
    | 'topical'
    | 'inhalation'
    | 'ophthalmic'
    | 'otic'
    | 'rectal'
    | 'sublingual'
    | 'intranasal';
  frequency: string;
  duration: string;
  instructions?: string;
  /** حدود الجرعات المرجعية القياسية فقط — لا يتم اختلاق أي جرعات قاتلة */
  maxSingleDoseMg?: number;
  maxDailyDoseMg?: number;
  /** محفوظ اختيارياً للتوافق العكسي فقط ولا يُملأ بقيم غير موثّقة */
  lethalDoseMg?: number;
  pediatricMgPerKg?: number;
  pregnancyRisk?: 'safe' | 'caution' | 'contraindicated' | 'unknown';
  lactationRisk?: 'safe' | 'caution' | 'contraindicated' | 'unknown';
  renalAdjustmentRequired?: boolean;
  renalAdjustmentNote?: string;
  hepaticAdjustmentRequired?: boolean;
  hepaticAdjustmentNote?: string;
  safetyReferenceStatus?: SafetyReferenceStatus;
  doseLimitSource?: string;
}

export interface SpecialtyConfig {
  id: SpecialtyId;
  nameAr: string;
  nameEn: string;
  subSpecialties?: { ar: string; en: string }[];
  accentColor: string;
  secondaryAccent: string;
  /** المجسم ثلاثي الأبعاد الأساسي المخصص لهذا الاختصاص */
  primary3DModel: Anatomy3DModelType;
  /** مجسم ثلاثي الأبعاد ثانوي اختياري */
  secondary3DModel?: Anatomy3DModelType;
  /** حصر معرض الصور (قبل وبعد) باختصاصات: التجميل، الأسنان، الجلدية فقط */
  enableBeforeAfterGallery: boolean;
  /** إظهار قسم الليزر والحقن */
  enableLaserAndInjections: boolean;
  /** تفعيل استوديو تعليم الأطفال والأدوات السريرية بدلاً من الـ 3D */
  enablePediatricsTools: boolean;
  /** القوالب الجاهزة للشكوى والقصة المرضية والفحص والتشخيص والمتابعة */
  chiefComplaintsTemplates: string[];
  historyTemplates: string[];
  examinationTemplates: string[];
  diagnosesTemplates: string[];
  clinicalAdviceTemplates: string[];
  followUpTemplates?: string[];
  /** الإجراءات والقوالب الخاصة بالاختصاص */
  proceduresTemplates: Omit<ProcedureEntry, 'id'>[];
  /** التحاليل والأشعة والفحوصات النسيجية الشائعة للاختصاص */
  commonDiagnostics: {
    type: 'lab' | 'radiology' | 'pathology';
    name: string;
    urgency?: 'routine' | 'urgent';
  }[];
  /** الأدوية والبروتوكولات العلاجية الشائعة مع بيانات الأمان الموثقة */
  commonMedications: SpecialtyMedicationTemplate[];
}

// ============================================================================
// 1. Subscription Plans (متوافقة 100% مع التسعير والحصص الحالية)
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
// 2. Detailed Specialty Configurations (18 اختصاصاً — متوافقة مع الهوية الهادئة)
// ============================================================================

export const SPECIALTIES_CONFIG: Record<SpecialtyId, SpecialtyConfig> = {
  // 1. طب الأسنان (Dentistry)
  dentistry: {
    id: 'dentistry',
    nameAr: 'طب وجراحة الفم والأسنان',
    nameEn: 'Dentistry & Oral Surgery',
    subSpecialties: [
      { ar: 'المعالجة اللبية (حشوات الجذور)', en: 'Endodontics' },
      { ar: 'التعويضات السنية والتجميل', en: 'Prosthodontics & Aesthetic Dentistry' },
      { ar: 'جراحة الفم والوجه والفكين وزراعة الأسنان', en: 'Oral Surgery & Implantology' },
      { ar: 'تقويم الأسنان', en: 'Orthodontics' },
      { ar: 'أمراض اللثة والنسج الداعمة', en: 'Periodontics' },
      { ar: 'طب أسنان الأطفال', en: 'Pediatric Dentistry' },
    ],
    accentColor: '#0F766E',
    secondaryAccent: '#115E59',
    primary3DModel: 'dental_jaw',
    secondary3DModel: 'facial_anatomy',
    enableBeforeAfterGallery: true,
    enableLaserAndInjections: true,
    enablePediatricsTools: false,
    chiefComplaintsTemplates: [
      'ألم حاد ونابض في الضرس يزداد مع السوائل الباردة والساخنة — Severe throbbing toothache aggravated by thermal stimuli',
      'كسر في الحشوة القديمة أو تاج السن مع حساسية عند المضغ — Fractured restoration/crown with mastication sensitivity',
      'نزيف وتورم في اللثة أثناء تفريش الأسنان مع رائحة فم كريهة — Gingival bleeding, swelling, and halitosis',
      'رغبة في تجميل الابتسامة (فينير / تبييض ليزر) — Aesthetic smile makeover consultation (Veneers / Whitening)',
      'ألم وتورم في جهة ضرس العقل المطمور مع صعوبة في فتح الفم — Impacted third molar pericoronitis with trismus',
      'فقدان سن أو عدة أسنان والرغبة في زراعة الأسنان — Edentulous space consultation for dental implant placement',
      'ألم وطقطقة في مفصل الفك الصدغي (TMJ) مع صداع صباحي — Temporomandibular joint clicking and morning masseteric pain',
      'تراكم جيري وتصبغات سطحية تحتاج تنظيف وتلميع — Heavy supragingival calculus and extrinsic staining',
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
    followUpTemplates: [
      'مراجعة بعد 7 أيام لإزالة الخيوط الجراحية وتقييم التئام الجرح.',
      'مراجعة بعد أسبوع لاستكمال حشوة الجذر الدائمة والتحضير للتاج.',
      'فحص دوري وتنظيف لثة كل 6 أشهر.',
    ],
    proceduresTemplates: [
      { name: 'حشوة ضوئية تجميلية (Composite Restoration)', category: 'dental_procedure', deviceOrMaterial: '3M Filtek Z350 XT', parameters: 'Etch & Bond + Layering', fee: 50000 },
      { name: 'حشوة جذر روتاري (Rotary Root Canal Treatment)', category: 'dental_procedure', deviceOrMaterial: 'Endo Motor + Protaper Gold + Apex Locator', parameters: 'Single/Multi-visit + Obturation', fee: 125000 },
      { name: 'تغليف زيركون ألماني (German Zirconia Crown)', category: 'dental_procedure', deviceOrMaterial: 'CAD/CAM Monolithic Zirconia', parameters: 'Per Unit', fee: 150000 },
      { name: 'عدسات فينير إيماكس (E-max Veneers)', category: 'dental_procedure', deviceOrMaterial: 'Ivoclar IPS e.max', parameters: 'Minimal Prep Aesthetic', fee: 200000 },
      { name: 'زراعة أسنان (Dental Implant Placement)', category: 'dental_procedure', deviceOrMaterial: 'Straumann / Osstem / Dentium', parameters: 'Titanium Fixture + Healing Abutment', fee: 450000 },
      { name: 'تبييض أسنان بالليزر (Laser Teeth Whitening)', category: 'laser', deviceOrMaterial: 'Diode Laser / Philips Zoom', parameters: '3 Cycles x 15 min + Desensitizer', fee: 150000 },
      { name: 'تنظيف وتلميع الأسنان (Scaling & Polishing)', category: 'dental_procedure', deviceOrMaterial: 'Ultrasonic Scaler + AirFlow', parameters: 'Full Mouth', fee: 35000 },
      { name: 'قلع جراحي لضرس العقل المطمور (Surgical Extraction)', category: 'dental_procedure', deviceOrMaterial: 'Surgical Handpiece + Suturing 3-0', parameters: 'Inferior Alveolar Nerve Block', fee: 100000 },
      { name: 'توريد اللثة بالليزر (Laser Gingival Depigmentation)', category: 'laser', deviceOrMaterial: 'Diode Laser 980nm', parameters: '1.5W Continuous/Pulsed', fee: 125000 },
      { name: 'حقن بوتوكس لعضلة المضغ / الابتسامة اللثوية (Masseter / Gummy Smile Botox)', category: 'injection', deviceOrMaterial: 'Botulinum Toxin Type A', parameters: '20-40 Units Bilateral', fee: 150000 },
    ],
    commonDiagnostics: [
      { type: 'radiology', name: 'أشعة بانوراما رقمية (OPG Digital Panoramic X-Ray)', urgency: 'routine' },
      { type: 'radiology', name: 'أشعة مقطعية ثلاثية الأبعاد للأسنان (CBCT 3D Dental Scan)', urgency: 'routine' },
      { type: 'radiology', name: 'أشعة ذروية رقمية (Periapical RVG Sensor X-Ray)', urgency: 'urgent' },
      { type: 'lab', name: 'فحص تخثر الدم وسكر الدم قبل الجراحة (CBC, PT/INR, RBS)', urgency: 'routine' },
      { type: 'pathology', name: 'خزعة نسيجية لآفة مخاطية الفم (Oral Mucosal Incisional Biopsy)', urgency: 'routine' },
    ],
    commonMedications: [
      {
        drugName: 'Augmentin 1g Tab',
        genericName: 'Amoxicillin + Clavulanic Acid',
        genericDrugId: 'amoxicillin_clavulanate',
        form: 'Tab',
        route: 'oral',
        dosage: '1000 mg',
        frequency: 'مرتين يومياً (كل 12 ساعة)',
        duration: '5 أيام',
        instructions: 'بعد الطعام',
        maxSingleDoseMg: 1000,
        maxDailyDoseMg: 3000,
        pregnancyRisk: 'safe',
        lactationRisk: 'safe',
        renalAdjustmentRequired: true,
        renalAdjustmentNote: 'Reduce dosing interval if eGFR < 30 mL/min; avoid 875/125mg formulation.',
        safetyReferenceStatus: 'clinical_guideline',
        doseLimitSource: 'BNF / Standard Adult Antimicrobial Monograph',
      },
      {
        drugName: 'Flagyl 500mg Tab',
        genericName: 'Metronidazole',
        genericDrugId: 'metronidazole',
        form: 'Tab',
        route: 'oral',
        dosage: '500 mg',
        frequency: '3 مرات يومياً (كل 8 ساعات)',
        duration: '5 أيام',
        instructions: 'بعد الطعام؛ تجنب الكحول',
        maxSingleDoseMg: 500,
        maxDailyDoseMg: 2000,
        pregnancyRisk: 'caution',
        lactationRisk: 'caution',
        hepaticAdjustmentRequired: true,
        hepaticAdjustmentNote: 'Reduce dose by 50% in severe hepatic impairment.',
        safetyReferenceStatus: 'clinical_guideline',
        doseLimitSource: 'BNF / WHO Essential Medicines Reference',
      },
      {
        drugName: 'Brufen 600mg Tab',
        genericName: 'Ibuprofen',
        genericDrugId: 'ibuprofen',
        form: 'Tab',
        route: 'oral',
        dosage: '600 mg',
        frequency: 'عند الحاجة أو مرتين يومياً',
        duration: '3 أيام',
        instructions: 'بعد الأكل',
        maxSingleDoseMg: 800,
        maxDailyDoseMg: 2400,
        pediatricMgPerKg: 10,
        pregnancyRisk: 'contraindicated',
        lactationRisk: 'safe',
        renalAdjustmentRequired: true,
        renalAdjustmentNote: 'Avoid NSAIDs in CKD Stage 3b-5 (eGFR < 45 mL/min) or active GI ulcer.',
        safetyReferenceStatus: 'clinical_guideline',
        doseLimitSource: 'FDA / BNF Adult Analgesic Maximum Daily Dose',
      },
      {
        drugName: 'Cataflam 50mg Tab',
        genericName: 'Diclofenac Potassium',
        genericDrugId: 'diclofenac',
        form: 'Tab',
        route: 'oral',
        dosage: '50 mg',
        frequency: 'مرتين يومياً',
        duration: '3 أيام',
        instructions: 'بعد الطعام',
        maxSingleDoseMg: 50,
        maxDailyDoseMg: 150,
        pregnancyRisk: 'contraindicated',
        lactationRisk: 'caution',
        renalAdjustmentRequired: true,
        renalAdjustmentNote: 'Avoid in moderate-to-severe renal impairment and cardiovascular disease.',
        safetyReferenceStatus: 'clinical_guideline',
        doseLimitSource: 'BNF Adult Max 150 mg/day',
      },
      {
        drugName: 'Chlorhexidine 0.12% Mouthwash',
        genericName: 'Chlorhexidine Gluconate',
        genericDrugId: 'chlorhexidine_topical',
        form: 'Mouthwash',
        route: 'topical',
        dosage: '15 ml',
        frequency: 'مضمضة مرتين يومياً',
        duration: '7 أيام',
        instructions: 'عدم الأكل أو الشرب لمدة 30 دقيقة بعدها',
        pregnancyRisk: 'safe',
        safetyReferenceStatus: 'clinical_guideline',
      },
    ],
  },

  // 2. الجلدية والتجميل الطبي (Dermatology)
  dermatology: {
    id: 'dermatology',
    nameAr: 'الأمراض الجلدية والتجميل والليزر',
    nameEn: 'Dermatology, Aesthetics & Laser',
    subSpecialties: [
      { ar: 'الأمراض الجلدية السريرية', en: 'Clinical Dermatology' },
      { ar: 'الليزر والتجميل الطبي', en: 'Laser & Cosmetic Dermatology' },
      { ar: 'أمراض الشعر والأظافر', en: 'Trichology & Nail Disorders' },
      { ar: 'جراحة الجلد والأورام الجلدية', en: 'Dermatosurgery' },
    ],
    accentColor: '#0F766E',
    secondaryAccent: '#115E59',
    primary3DModel: 'facial_anatomy',
    enableBeforeAfterGallery: true,
    enableLaserAndInjections: true,
    enablePediatricsTools: false,
    chiefComplaintsTemplates: [
      'حب الشباب الملتهب مع آثار وندبات في الوجه والظهر — Inflammatory acne vulgaris with facial/truncal scarring',
      'تصبغات وكلف عميق في الوجه يزداد مع التعرض للشمس — Centrofacial melasma aggravated by UV exposure',
      'تساقط شعر شديد وفراغات في فروة الرأس (تساقط وراثي / كربي) — Diffuse hair shedding and scalp thinning',
      'جلسة إزالة الشعر بالليزر البارد للجسم أو الوجه — Laser hair removal maintenance/initial session',
      'رغبة في نضارة البشرة أو جلسات ميزوثيرابي / سكين بوستر — Skin rejuvenation, mesotherapy & skin booster',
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
    followUpTemplates: [
      'مراجعة بعد 4 أسابيع مع نتائج تحاليل وظائف الكبد والدهون لتقييم جرعة الروكتان.',
      'الجلسة التالية بعد 4–6 أسابيع مع مقارنة صور قبل وبعد.',
    ],
    proceduresTemplates: [
      { name: 'إزالة الشعر بالليزر (Candela GentleMax Pro)', category: 'laser', deviceOrMaterial: 'Candela GentleMax Pro (Alexandrite 755nm / Nd:YAG 1064nm)', targetArea: 'Full Body / Face', parameters: 'Spot 18mm, Fluence 12-16 J/cm², DCD Cooling', fee: 100000 },
      { name: 'فراكشنال ليزر لندبات حب الشباب (Fractional CO2 Laser)', category: 'laser', deviceOrMaterial: 'DEKA SmartXide / Lutronic eCO2', targetArea: 'Full Face', parameters: 'Power 18W, Spacing 700µm, Stack 2', fee: 150000 },
      { name: 'ليزر بيكوشور للتصبغات والتاتو (PicoSure / Q-Switched Nd:YAG)', category: 'laser', deviceOrMaterial: 'Cynosure PicoSure 755nm', targetArea: 'Face / Tattoo', parameters: 'Fluence 1.8 J/cm², 10Hz', fee: 125000 },
      { name: 'تنظيف البشرة العميق هيدرافيشل (HydraFacial MD)', category: 'skin_therapy', deviceOrMaterial: 'HydraFacial Syndeo + Serums', targetArea: 'Face & Neck', parameters: '4-Step Vortex Fusion + LED', fee: 75000 },
      { name: 'حقن سكين بوستر / إبرة النضارة (Profhilo / Jalupro)', category: 'injection', deviceOrMaterial: 'Profhilo H+L 2ml', targetArea: 'Face (BAP 5-Point Technique)', parameters: '2.0 ml Intradermal', fee: 250000 },
      { name: 'حقن البلازما الغنية بالصفائح للشعر والوجه (PRP)', category: 'injection', deviceOrMaterial: 'Double-Spin PRP Kit', targetArea: 'Scalp / Face', parameters: '4-5 ml Activated PRP', fee: 100000 },
      { name: 'تقشير كيميائي بارد للكلف (Cosmelan / TCA Peel)', category: 'skin_therapy', deviceOrMaterial: 'Mesoestetic Cosmelan', targetArea: 'Full Face', parameters: 'Leave-on 6-8 hours', fee: 175000 },
      { name: 'كوي الزوائد الجلدية والثآليل بالتبريد / الليزر', category: 'laser', deviceOrMaterial: 'Liquid Nitrogen / CO2 Ablative', targetArea: 'Localized Lesions', parameters: 'Local EMLA Anesthesia', fee: 60000 },
    ],
    commonDiagnostics: [
      { type: 'lab', name: 'تحاليل تساقط الشعر الشاملة (CBC, Ferritin, Vitamin D3, Zinc, TSH, B12)', urgency: 'routine' },
      { type: 'lab', name: 'فحص وظائف الكبد والدهون قبل الروكتان (LFTs, Lipid Profile, Beta-hCG)', urgency: 'routine' },
      { type: 'lab', name: 'فحص الهرمونات لحب الشباب وتكيس المبايض (Total/Free Testosterone, DHEA-S, LH/FSH)', urgency: 'routine' },
      { type: 'pathology', name: 'خزعة جلدية تشخيصية (Skin Punch Biopsy + Histopathology)', urgency: 'routine' },
    ],
    commonMedications: [
      {
        drugName: 'Roaccutane 20mg Cap',
        genericName: 'Isotretinoin',
        genericDrugId: 'isotretinoin',
        form: 'Cap',
        route: 'oral',
        dosage: '20 mg',
        frequency: 'مرة واحدة يومياً بعد وجبة دسمة',
        duration: '30 يوم',
        instructions: 'يمنع الحمل تماماً أثناء العلاج وبعده بشهر — فحص وظائف الكبد والدهون دورياً',
        maxSingleDoseMg: 40,
        maxDailyDoseMg: 80,
        pregnancyRisk: 'contraindicated',
        lactationRisk: 'contraindicated',
        hepaticAdjustmentRequired: true,
        hepaticAdjustmentNote: 'Contraindicated in hepatic insufficiency; monitor ALT/AST and triglycerides.',
        safetyReferenceStatus: 'clinical_guideline',
        doseLimitSource: 'AAD Acne Guidelines / Isotretinoin Monograph (0.5-1 mg/kg/day)',
      },
      {
        drugName: 'Doxycycline 100mg Cap',
        genericName: 'Doxycycline Hyclate',
        genericDrugId: 'doxycycline',
        form: 'Cap',
        route: 'oral',
        dosage: '100 mg',
        frequency: 'مرتين يومياً',
        duration: '14 يوم',
        instructions: 'مع كوب ماء كبير وعدم الاستلقاء لمدة 30 دقيقة؛ يمنع مع الروكتان',
        maxSingleDoseMg: 200,
        maxDailyDoseMg: 200,
        pregnancyRisk: 'contraindicated',
        lactationRisk: 'caution',
        safetyReferenceStatus: 'clinical_guideline',
        doseLimitSource: 'BNF / Standard Tetracycline Monograph',
      },
      {
        drugName: 'Differin 0.1% Gel',
        genericName: 'Adapalene',
        genericDrugId: 'adapalene_topical',
        form: 'Gel',
        route: 'topical',
        dosage: 'طبقة رقيقة',
        frequency: 'مساءً قبل النوم',
        duration: '30 يوم',
        instructions: 'يستخدم ليلاً مع واقي شمس صباحاً',
        pregnancyRisk: 'contraindicated',
        safetyReferenceStatus: 'clinical_guideline',
      },
      {
        drugName: 'La Roche-Posay Anthelios SPF 50+',
        genericName: 'Broad Spectrum Sunscreen',
        form: 'Cream',
        route: 'topical',
        dosage: 'كمية كافية',
        frequency: 'صباحاً ويجدد كل ساعتين',
        duration: 'يومياً',
        instructions: 'قبل التعرض للشمس بـ 15 دقيقة',
        pregnancyRisk: 'safe',
        safetyReferenceStatus: 'clinical_guideline',
      },
      {
        drugName: 'Minoxidil 5% Topical Spray',
        genericName: 'Minoxidil',
        genericDrugId: 'minoxidil_topical',
        form: 'Spray',
        route: 'topical',
        dosage: '6 بخات (1 مل)',
        frequency: 'مرتين يومياً على فروة جافة',
        duration: '3 أشهر',
        instructions: 'تدليك لطيف وغسل اليدين',
        pregnancyRisk: 'contraindicated',
        lactationRisk: 'caution',
        safetyReferenceStatus: 'clinical_guideline',
      },
    ],
  },

  // 3. الجراحة التجميلية والترميمية (Plastic Surgery)
  plastic_surgery: {
    id: 'plastic_surgery',
    nameAr: 'الجراحة التجميلية والترميمية',
    nameEn: 'Plastic & Reconstructive Surgery',
    subSpecialties: [
      { ar: 'جراحة تجميل الوجه والأنف', en: 'Facial Plastic & Rhinoplasty' },
      { ar: 'نحت القوام والجراحة التجميلية', en: 'Body Contouring' },
      { ar: 'الحقن التجميلية غير الجراحية', en: 'Non-Surgical Injectables' },
      { ar: 'جراحة الترميم والحروق', en: 'Reconstructive & Burn Surgery' },
    ],
    accentColor: '#0F766E',
    secondaryAccent: '#115E59',
    primary3DModel: 'facial_anatomy',
    secondary3DModel: 'surgical_visceral',
    enableBeforeAfterGallery: true,
    enableLaserAndInjections: true,
    enablePediatricsTools: false,
    chiefComplaintsTemplates: [
      'استشارة تجميل الأنف (Rhinoplasty) لتعديل انحراف الحاجز أو تقويم الجسر والأرنبة — Rhinoplasty & septoplasty consultation',
      'حقن فيلر الشفاه أو الكونتور (تكساس / خدود / تحت العين) — Dermal filler facial contouring & lip augmentation',
      'حقن بوتوكس للتجاعيد التعبيرية في الجبهة وحول العينين أو فرط التعرق — Botulinum toxin for dynamic rhytids / hyperhidrosis',
      'شد الوجه والرقبة بالخيوط التجميلية أو الهايفو — Thread lift / non-surgical midface & neck lifting',
      'شفط الدهون ونحت القوام بالفيزر (VASER Liposuction) أو شد البطن — VASER liposuction / abdominoplasty',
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
      { name: 'حقن فيلر الشفاه (Lip Filler Augmentation)', category: 'injection', deviceOrMaterial: 'Juvederm Volift / Restylane Kysse', targetArea: 'Upper & Lower Lips', parameters: '1.0 ml Hyaluronic Acid', fee: 250000 },
      { name: 'حقن فيلر تحديد الفك والذقن (Jawline & Chin Contouring)', category: 'injection', deviceOrMaterial: 'Juvederm Volux / Teosyal Ultra Deep', targetArea: 'Mandibular Angle & Chin', parameters: '2.0 - 3.0 ml Cannula 22G', fee: 450000 },
      { name: 'حقن بوتوكس كامل الوجه (Full Face Botox — 3 Zones)', category: 'injection', deviceOrMaterial: 'Botulinum Toxin Type A', targetArea: 'Forehead, Glabella, Crow’s Feet', parameters: '50 Units Total', fee: 200000 },
      { name: 'شد الوجه بالخيوط التجميلية (PDO / Aptos Thread Lift)', category: 'surgical_aesthetic', deviceOrMaterial: 'Aptos Visage / Mint PDO Cog Threads', targetArea: 'Midface & Jawline', parameters: '4 - 8 Threads', fee: 500000 },
      { name: 'تجميل الأنف الجراحي (Open/Closed Septorhinoplasty)', category: 'surgical_aesthetic', deviceOrMaterial: 'Piezo Ultrasonic Rhinoplasty', targetArea: 'Nasal Dorsum, Tip & Septum', parameters: 'General Anesthesia', fee: 2500000 },
      { name: 'تجميل الجفون العلوي (Upper Blepharoplasty)', category: 'surgical_aesthetic', deviceOrMaterial: 'Micro-surgical + 6-0 Prolene', targetArea: 'Bilateral Upper Eyelids', parameters: 'Local Anesthesia', fee: 750000 },
    ],
    commonDiagnostics: [
      { type: 'lab', name: 'تحاليل ما قبل العمليات الجراحية (CBC, PT/PTT/INR, Viral Screen, FBS, RFT, LFT)', urgency: 'routine' },
      { type: 'radiology', name: 'أشعة مقطعية للأنف والجيوب الأنفية (CT Paranasal Sinuses & Nasal Bone)', urgency: 'routine' },
      { type: 'radiology', name: 'سونار جدار البطن لنفي الفتق قبل الشفط (Abdominal Wall Ultrasound)', urgency: 'routine' },
      { type: 'pathology', name: 'فحص نسيجي لآفة جلدية مستأصلة (Excisional Skin Lesion Histopathology)', urgency: 'routine' },
    ],
    commonMedications: [
      {
        drugName: 'Augmentin 1g Tab',
        genericName: 'Amoxicillin + Clavulanic Acid',
        genericDrugId: 'amoxicillin_clavulanate',
        form: 'Tab',
        route: 'oral',
        dosage: '1000 mg',
        frequency: 'مرتين يومياً',
        duration: '7 أيام',
        instructions: 'بعد الطعام',
        maxSingleDoseMg: 1000,
        maxDailyDoseMg: 3000,
        pregnancyRisk: 'safe',
        safetyReferenceStatus: 'clinical_guideline',
        doseLimitSource: 'BNF Adult Antimicrobial Monograph',
      },
      {
        drugName: 'Reparil-Dragees Tab',
        genericName: 'Aescin',
        genericDrugId: 'aescin',
        form: 'Tab',
        route: 'oral',
        dosage: '40 mg',
        frequency: '3 مرات يومياً',
        duration: '7 أيام',
        instructions: 'لتقليل التورم والوذمة بعد الإجراء',
        maxSingleDoseMg: 40,
        maxDailyDoseMg: 120,
        safetyReferenceStatus: 'clinical_guideline',
        doseLimitSource: 'Manufacturer Prescribing Information',
      },
      {
        drugName: 'Fucidin H Cream',
        genericName: 'Fusidic Acid + Hydrocortisone',
        form: 'Cream',
        route: 'topical',
        dosage: 'طبقة رقيقة',
        frequency: 'مرتين يومياً',
        duration: '5 أيام',
        instructions: 'على مكان الغرز أو الحقن',
        safetyReferenceStatus: 'clinical_guideline',
      },
    ],
  },

  // 4. أمراض القلب والأوعية الدموية (Cardiology)
  cardiology: {
    id: 'cardiology',
    nameAr: 'أمراض القلب والأوعية الدموية',
    nameEn: 'Cardiology & Vascular Medicine',
    subSpecialties: [
      { ar: 'القسطرة والتداخل القلبي', en: 'Interventional Cardiology' },
      { ar: 'كهربائية القلب واضطراب النظم', en: 'Electrophysiology' },
      { ar: 'قصور القلب والتصوير القلبي', en: 'Heart Failure & Cardiac Imaging' },
    ],
    accentColor: '#0F766E',
    secondaryAccent: '#115E59',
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
      'BP elevated; irregularly irregular pulse; bilateral basal fine crackles; mild bilateral ankle edema (+1).',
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
      { name: 'إيكو القلب الملون (Transthoracic Echocardiography - Doppler)', category: 'general_procedure', deviceOrMaterial: 'Cardiac Echo System', fee: 50000 },
      { name: 'فحص الجهد القلبي (Treadmill Exercise Stress Test)', category: 'general_procedure', deviceOrMaterial: 'Bruce Protocol Treadmill', fee: 60000 },
      { name: 'جهاز هولتر لمراقبة النبض 24-48 ساعة (24h Holter ECG Monitor)', category: 'general_procedure', deviceOrMaterial: '3-Channel Digital Holter', fee: 75000 },
    ],
    commonDiagnostics: [
      { type: 'lab', name: 'إنزيمات القلب (High-Sensitivity Troponin I, CK-MB, BNP/NT-proBNP)', urgency: 'urgent' },
      { type: 'lab', name: 'ملف الدهون ووظائف الكلى والشوارد (Lipid Profile, RFT, Electrolytes, HbA1c)', urgency: 'routine' },
      { type: 'radiology', name: 'مفراس الشرايين التاجية الملون (CT Coronary Angiography)', urgency: 'routine' },
      { type: 'radiology', name: 'أشعة الصدر لقياس حجم القلب والاحتقان الرئوي (Chest X-Ray PA)', urgency: 'routine' },
    ],
    commonMedications: [
      {
        drugName: 'Aspirin Protect 100mg Tab',
        genericName: 'Acetylsalicylic Acid',
        genericDrugId: 'aspirin',
        form: 'Tab',
        route: 'oral',
        dosage: '100 mg',
        frequency: 'مرة واحدة يومياً بعد الغداء',
        duration: 'مستمر',
        instructions: 'بعد الطعام',
        maxSingleDoseMg: 325,
        maxDailyDoseMg: 325,
        pregnancyRisk: 'caution',
        safetyReferenceStatus: 'clinical_guideline',
        doseLimitSource: 'ESC/ACC Antiplatelet Maintenance Reference',
      },
      {
        drugName: 'Plavix 75mg Tab',
        genericName: 'Clopidogrel',
        genericDrugId: 'clopidogrel',
        form: 'Tab',
        route: 'oral',
        dosage: '75 mg',
        frequency: 'مرة واحدة يومياً',
        duration: 'مستمر',
        instructions: 'عدم الإيقاف المفاجئ بعد الشبكات القلبية',
        maxSingleDoseMg: 300,
        maxDailyDoseMg: 300,
        pregnancyRisk: 'caution',
        safetyReferenceStatus: 'clinical_guideline',
        doseLimitSource: 'ESC Antiplatelet Monograph (75mg maint / 300-600mg loading)',
      },
      {
        drugName: 'Concor 5mg Tab',
        genericName: 'Bisoprolol',
        genericDrugId: 'bisoprolol',
        form: 'Tab',
        route: 'oral',
        dosage: '5 mg',
        frequency: 'مرة واحدة صباحاً',
        duration: 'مستمر',
        instructions: 'مراقبة النبض والضغط',
        maxSingleDoseMg: 10,
        maxDailyDoseMg: 10,
        pregnancyRisk: 'caution',
        renalAdjustmentRequired: true,
        renalAdjustmentNote: 'Max 10 mg/day in severe renal or hepatic impairment; monitor HR > 55 bpm.',
        safetyReferenceStatus: 'clinical_guideline',
        doseLimitSource: 'BNF / ESC Heart Failure Guidelines',
      },
      {
        drugName: 'Crestor 20mg Tab',
        genericName: 'Rosuvastatin',
        genericDrugId: 'rosuvastatin',
        form: 'Tab',
        route: 'oral',
        dosage: '20 mg',
        frequency: 'مرة واحدة مساءً',
        duration: 'مستمر',
        instructions: 'ليلاً',
        maxSingleDoseMg: 40,
        maxDailyDoseMg: 40,
        pregnancyRisk: 'contraindicated',
        lactationRisk: 'contraindicated',
        renalAdjustmentRequired: true,
        renalAdjustmentNote: 'Max 10 mg/day if CrCl < 30 mL/min.',
        safetyReferenceStatus: 'clinical_guideline',
        doseLimitSource: 'FDA / ESC Dyslipidemia Guidelines',
      },
      {
        drugName: 'Entresto 49/51mg Tab',
        genericName: 'Sacubitril / Valsartan',
        genericDrugId: 'sacubitril_valsartan',
        form: 'Tab',
        route: 'oral',
        dosage: '100 mg',
        frequency: 'مرتين يومياً',
        duration: 'مستمر',
        instructions: 'ممنوع الجمع مع مثبطات ACE (فترة غسل 36 ساعة)',
        maxSingleDoseMg: 200,
        maxDailyDoseMg: 400,
        pregnancyRisk: 'contraindicated',
        renalAdjustmentRequired: true,
        renalAdjustmentNote: 'Monitor serum K+ and eGFR closely; start low dose if eGFR < 30.',
        safetyReferenceStatus: 'clinical_guideline',
        doseLimitSource: 'ESC Heart Failure Monograph',
      },
      {
        drugName: 'Eliquis 5mg Tab',
        genericName: 'Apixaban',
        genericDrugId: 'apixaban',
        form: 'Tab',
        route: 'oral',
        dosage: '5 mg',
        frequency: 'مرتين يومياً',
        duration: 'مستمر',
        instructions: 'مضاد تخثر فموي — تعديل الجرعة حسب العمر والوزن والكرياتينين',
        maxSingleDoseMg: 10,
        maxDailyDoseMg: 20,
        pregnancyRisk: 'contraindicated',
        renalAdjustmentRequired: true,
        renalAdjustmentNote: 'Reduce to 2.5 mg BID if >=2 of: age >=80, weight <=60kg, Cr >=1.5 mg/dL.',
        safetyReferenceStatus: 'clinical_guideline',
        doseLimitSource: 'ESC AFib / FDA DOAC Monograph',
      },
    ],
  },

  // 5. طب وجراحة العيون (Ophthalmology)
  ophthalmology: {
    id: 'ophthalmology',
    nameAr: 'طب وجراحة العيون',
    nameEn: 'Ophthalmology & Eye Surgery',
    accentColor: '#0F766E',
    secondaryAccent: '#115E59',
    primary3DModel: 'ocular_eye',
    enableBeforeAfterGallery: false,
    enableLaserAndInjections: false,
    enablePediatricsTools: false,
    chiefComplaintsTemplates: [
      'ضعف وتشوش تدريجي في الرؤية البعيدة أو القريبة — Progressive blurred distance/near visual acuity',
      'جفاف وحرقة واحمرار في العين مع إجهاد الشاشات — Ocular dryness, burning, redness, and digital eye strain',
      'غشاوة وضبابية في الرؤية بسبب الساد (الماء الأبيض) — Cloudy vision and glare suggestive of cataract',
      'فحص شبكية العين الدوري لمرضى السكري وارتفاع الضغط — Routine diabetic & hypertensive fundus screening',
      'استشارة تصحيح البصر بالليزك / الفيمتو سمايل — Refractive laser vision correction evaluation',
      'ظهور ذبابات طائرة أو ومضات ضوئية مفاجئة في مجال الرؤية — Acute onset floaters and photopsia',
      'ألم شديد في العين مع صداع وهالات ملونة حول الأضواء — Acute ocular pain, headache, and colored halos',
      'إفرازات قيحية والتصاق الجفون صباحاً — Mucopurulent ocular discharge and morning eyelid crusting',
    ],
    historyTemplates: [
      'Gradual painless diminution of vision in both eyes over 1 year, worse at night while driving.',
      'Type 2 diabetes mellitus for 10 years; last dilated fundus exam was 18 months ago.',
      'Prolonged screen exposure >8 hours/day with gritty sensation and intermittent tearing.',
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
      { name: 'تصوير الشبكية المقطعي (OCT Macula & Optic Nerve)', category: 'general_procedure', deviceOrMaterial: 'HD-OCT', fee: 60000 },
      { name: 'عملية سحب الماء الأبيض بالفاكو وزرع عدسة (Phacoemulsification + IOL)', category: 'general_procedure', deviceOrMaterial: 'Phaco + Foldable IOL', fee: 850000 },
      { name: 'تصحيح البصر بالفيمتو ليزك (Femto-LASIK)', category: 'laser', deviceOrMaterial: 'Excimer Laser', fee: 1200000 },
    ],
    commonDiagnostics: [
      { type: 'radiology', name: 'تصوير طبوغرافيا القرنية (Pentacam Corneal Topography)', urgency: 'routine' },
      { type: 'radiology', name: 'فحص الساحة البصرية (Visual Field Perimetry)', urgency: 'routine' },
      { type: 'lab', name: 'فحص السكر التراكمي (HbA1c & FBS)', urgency: 'routine' },
    ],
    commonMedications: [
      { drugName: 'Systane Ultra Eye Drops', genericName: 'Polyethylene Glycol + Propylene Glycol', form: 'Drops', route: 'ophthalmic', dosage: '1-2 قطرة', frequency: '4 مرات يومياً', duration: '30 يوم', instructions: 'مرطب للعين', pregnancyRisk: 'safe', safetyReferenceStatus: 'clinical_guideline' },
      { drugName: 'Vigamox 0.5% Eye Drops', genericName: 'Moxifloxacin', genericDrugId: 'moxifloxacin_ophthalmic', form: 'Drops', route: 'ophthalmic', dosage: '1 قطرة', frequency: '4 مرات يومياً', duration: '7 أيام', instructions: 'مضاد حيوي موضعي', safetyReferenceStatus: 'clinical_guideline' },
      { drugName: 'Tobradex Eye Drops', genericName: 'Tobramycin + Dexamethasone', form: 'Drops', route: 'ophthalmic', dosage: '1 قطرة', frequency: '3 مرات يومياً', duration: '7 أيام', instructions: 'رج العبوة جيداً قبل الاستخدام؛ مراقبة ضغط العين عند الاستعمال المطول', safetyReferenceStatus: 'clinical_guideline' },
      { drugName: 'Xalatan 0.005% Eye Drops', genericName: 'Latanoprost', genericDrugId: 'latanoprost', form: 'Drops', route: 'ophthalmic', dosage: '1 قطرة', frequency: 'مرة واحدة مساءً', duration: 'مستمر', instructions: 'يحفظ في الثلاجة قبل الفتح', pregnancyRisk: 'caution', safetyReferenceStatus: 'clinical_guideline' },
    ],
  },

  // 6. طب الأعصاب (Neurology)
  neurology: {
    id: 'neurology',
    nameAr: 'طب الدماغ والأعصاب',
    nameEn: 'Neurology',
    accentColor: '#0F766E',
    secondaryAccent: '#115E59',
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
      { name: 'حقن بوتوكس للشقيقة المزمنة (Chronic Migraine Botox Protocol)', category: 'injection', deviceOrMaterial: 'Botulinum Toxin 155U', fee: 350000 },
    ],
    commonDiagnostics: [
      { type: 'radiology', name: 'رنين مغناطيسي للدماغ (Brain MRI with/without Contrast)', urgency: 'routine' },
      { type: 'lab', name: 'فحص فيتامين B12 ووظائف الغدة الدرقية (Vitamin B12, TSH, HbA1c)', urgency: 'routine' },
    ],
    commonMedications: [
      {
        drugName: 'Imigran 50mg Tab',
        genericName: 'Sumatriptan',
        genericDrugId: 'sumatriptan',
        form: 'Tab',
        route: 'oral',
        dosage: '50 mg',
        frequency: 'عند بداية نوبة الشقيقة',
        duration: 'عند اللزوم',
        instructions: 'الحد الأقصى 200 ملغ خلال 24 ساعة؛ يمنع في أمراض الشرايين التاجية والضغط غير المسيطر عليه',
        maxSingleDoseMg: 100,
        maxDailyDoseMg: 200,
        pregnancyRisk: 'caution',
        safetyReferenceStatus: 'clinical_guideline',
        doseLimitSource: 'AHS / BNF Oral Sumatriptan Max 200 mg/24h',
      },
      {
        drugName: 'Neurobion Tab',
        genericName: 'Vitamin B1 + B6 + B12',
        form: 'Tab',
        route: 'oral',
        dosage: '1 حبة',
        frequency: 'مرتين يومياً',
        duration: '30 يوم',
        instructions: 'بعد الطعام',
        pregnancyRisk: 'safe',
        safetyReferenceStatus: 'clinical_guideline',
      },
      {
        drugName: 'Lyrica 75mg Cap',
        genericName: 'Pregabalin',
        genericDrugId: 'pregabalin',
        form: 'Cap',
        route: 'oral',
        dosage: '75 mg',
        frequency: 'مرتين يومياً',
        duration: '30 يوم',
        instructions: 'قد يسبب النعاس؛ عدم الإيقاف المفاجئ',
        maxSingleDoseMg: 300,
        maxDailyDoseMg: 600,
        pregnancyRisk: 'caution',
        renalAdjustmentRequired: true,
        renalAdjustmentNote: 'Dose reduction required if CrCl < 60 mL/min.',
        safetyReferenceStatus: 'clinical_guideline',
        doseLimitSource: 'FDA / BNF Adult Max 600 mg/day',
      },
      {
        drugName: 'Keppra 500mg Tab',
        genericName: 'Levetiracetam',
        genericDrugId: 'levetiracetam',
        form: 'Tab',
        route: 'oral',
        dosage: '500 mg',
        frequency: 'مرتين يومياً',
        duration: 'مستمر',
        maxSingleDoseMg: 1500,
        maxDailyDoseMg: 3000,
        renalAdjustmentRequired: true,
        renalAdjustmentNote: 'Adjust maintenance dose when CrCl < 80 mL/min.',
        safetyReferenceStatus: 'clinical_guideline',
        doseLimitSource: 'BNF Adult Max 3000 mg/day',
      },
    ],
  },

  // 7. جراحة الجملة العصبية (Neurosurgery)
  neurosurgery: {
    id: 'neurosurgery',
    nameAr: 'جراحة الدماغ والعمود الفقري',
    nameEn: 'Neurosurgery & Spine Surgery',
    accentColor: '#0F766E',
    secondaryAccent: '#115E59',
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
      {
        drugName: 'Arcoxia 90mg Tab',
        genericName: 'Etoricoxib',
        genericDrugId: 'etoricoxib',
        form: 'Tab',
        route: 'oral',
        dosage: '90 mg',
        frequency: 'مرة واحدة يومياً بعد الطعام',
        duration: '10 أيام',
        maxSingleDoseMg: 120,
        maxDailyDoseMg: 120,
        pregnancyRisk: 'contraindicated',
        renalAdjustmentRequired: true,
        renalAdjustmentNote: 'Avoid in CrCl < 30 mL/min or uncontrolled HTN/IHD.',
        safetyReferenceStatus: 'clinical_guideline',
        doseLimitSource: 'EMA / BNF Etoricoxib Max 120 mg/day (acute gout) / 90 mg/day',
      },
      {
        drugName: 'Sirdalud 4mg Tab',
        genericName: 'Tizanidine',
        genericDrugId: 'tizanidine',
        form: 'Tab',
        route: 'oral',
        dosage: '4 mg',
        frequency: 'مساءً قبل النوم',
        duration: '10 أيام',
        maxSingleDoseMg: 8,
        maxDailyDoseMg: 36,
        hepaticAdjustmentRequired: true,
        hepaticAdjustmentNote: 'Contraindicated in significant hepatic impairment; avoid with ciprofloxacin.',
        safetyReferenceStatus: 'clinical_guideline',
        doseLimitSource: 'FDA Tizanidine Monograph Max 36 mg/day',
      },
      {
        drugName: 'Gabapentin 300mg Cap',
        genericName: 'Gabapentin',
        genericDrugId: 'gabapentin',
        form: 'Cap',
        route: 'oral',
        dosage: '300 mg',
        frequency: 'مرتين يومياً',
        duration: '30 يوم',
        maxSingleDoseMg: 1200,
        maxDailyDoseMg: 3600,
        renalAdjustmentRequired: true,
        renalAdjustmentNote: 'Dose adjustment mandatory when CrCl < 60 mL/min.',
        safetyReferenceStatus: 'clinical_guideline',
        doseLimitSource: 'BNF Adult Max 3600 mg/day',
      },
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
      {
        drugName: 'Augmentin 1g Tab',
        genericName: 'Amoxicillin + Clavulanic Acid',
        genericDrugId: 'amoxicillin_clavulanate',
        form: 'Tab',
        route: 'oral',
        dosage: '1000 mg',
        frequency: 'مرتين يومياً',
        duration: '7 أيام',
        maxSingleDoseMg: 1000,
        maxDailyDoseMg: 3000,
        pregnancyRisk: 'safe',
        safetyReferenceStatus: 'clinical_guideline',
        doseLimitSource: 'BNF Adult Antimicrobial Monograph',
      },
      {
        drugName: 'Daflon 500mg Tab',
        genericName: 'Diosmin + Hesperidin',
        genericDrugId: 'diosmin_hesperidin',
        form: 'Tab',
        route: 'oral',
        dosage: '500 mg',
        frequency: 'مرتين يومياً',
        duration: '14 يوم',
        maxSingleDoseMg: 1000,
        maxDailyDoseMg: 3000,
        safetyReferenceStatus: 'clinical_guideline',
        doseLimitSource: 'Manufacturer Prescribing Information',
      },
      {
        drugName: 'Procto-Glyvenol Cream',
        genericName: 'Tribenoside + Lidocaine',
        form: 'Cream',
        route: 'topical',
        dosage: 'موضعي',
        frequency: 'مرتين يومياً',
        duration: '10 أيام',
        safetyReferenceStatus: 'clinical_guideline',
      },
      {
        drugName: 'Ciproxin 500mg Tab',
        genericName: 'Ciprofloxacin',
        genericDrugId: 'ciprofloxacin',
        form: 'Tab',
        route: 'oral',
        dosage: '500 mg',
        frequency: 'مرتين يومياً',
        duration: '7 أيام',
        maxSingleDoseMg: 750,
        maxDailyDoseMg: 1500,
        pregnancyRisk: 'contraindicated',
        renalAdjustmentRequired: true,
        renalAdjustmentNote: 'Reduce dose by 50% if CrCl < 30 mL/min; avoid in children and pregnancy.',
        safetyReferenceStatus: 'clinical_guideline',
        doseLimitSource: 'BNF / FDA Fluoroquinolone Monograph',
      },
    ],
  },

  // 9. جراحة العظام والمفاصل (Orthopedics)
  orthopedics: {
    id: 'orthopedics',
    nameAr: 'جراحة العظام والمفاصل والكسور',
    nameEn: 'Orthopedics & Sports Medicine',
    accentColor: '#0F766E',
    secondaryAccent: '#115E59',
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
      { name: 'حقن الهيالورونيك أسيد في الركبة (Intra-articular Hyaluronic Acid)', category: 'injection', fee: 150000 },
      { name: 'حقن البلازما الغنية بالصفائح للمفاصل (Joint PRP Injection)', category: 'injection', fee: 125000 },
      { name: 'تجبير الكسور بالجبس الخفيف (Fiberglass Cast Immobilization)', category: 'general_procedure', fee: 75000 },
    ],
    commonDiagnostics: [
      { type: 'radiology', name: 'أشعة سينية للمفصل بوضعية الوقوف (Weight-Bearing X-Ray AP & Lateral)', urgency: 'routine' },
      { type: 'radiology', name: 'رنين مغناطيسي للركبة أو الكتف (Joint MRI)', urgency: 'routine' },
      { type: 'lab', name: 'فحص فيتامين D3 والكالسيوم وحمض اليوريك (Vit D3, Calcium, Uric Acid, RF)', urgency: 'routine' },
    ],
    commonMedications: [
      {
        drugName: 'Celebrex 200mg Cap',
        genericName: 'Celecoxib',
        genericDrugId: 'celecoxib',
        form: 'Cap',
        route: 'oral',
        dosage: '200 mg',
        frequency: 'مرة أو مرتين يومياً بعد الطعام',
        duration: '10 أيام',
        maxSingleDoseMg: 200,
        maxDailyDoseMg: 400,
        pregnancyRisk: 'contraindicated',
        renalAdjustmentRequired: true,
        renalAdjustmentNote: 'Avoid in advanced renal disease or sulfonamide allergy.',
        safetyReferenceStatus: 'clinical_guideline',
        doseLimitSource: 'FDA / BNF Celecoxib Max 400 mg/day',
      },
      {
        drugName: 'D-Cure 25,000 IU Ampoule',
        genericName: 'Cholecalciferol',
        genericDrugId: 'cholecalciferol',
        form: 'Oral Amp',
        route: 'oral',
        dosage: '25,000 IU',
        frequency: 'أسبوعياً',
        duration: '8 أسابيع',
        pregnancyRisk: 'safe',
        safetyReferenceStatus: 'clinical_guideline',
      },
      {
        drugName: 'Voltaren Emulgel 2%',
        genericName: 'Diclofenac Diethylamine',
        form: 'Gel',
        route: 'topical',
        dosage: 'دهن موضعي',
        frequency: '3 مرات يومياً',
        duration: '14 يوم',
        safetyReferenceStatus: 'clinical_guideline',
      },
    ],
  },

  // 10. طب الأطفال (Pediatrics) — يستبدل 3D باستوديو تعليم الأطفال والأدوات السريرية
  pediatrics: {
    id: 'pediatrics',
    nameAr: 'طب الأطفال وحديثي الولادة',
    nameEn: 'Pediatrics & Neonatology',
    accentColor: '#0F766E',
    secondaryAccent: '#115E59',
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
      'Acute Gastroenteritis — Mild/No Dehydration — نزلة معوية حادة (A09)',
      'Acute Otitis Media — التهاب الأذن الوسطى الحاد (H66.90)',
      'Acute Bronchiolitis / Reactive Airway Disease — التهاب القصيبات / تحسس الصدر (J21.9)',
      'Well-Child Checkup & Routine Immunization — فحص النمو الدوري واللقاحات (Z00.129)',
      'Iron Deficiency Anemia in Childhood — فقر الدم بعوز الحديد عند الأطفال (D50.9)',
      'Neonatal Physiological Jaundice — اليرقان الوليدي (P59.9)',
    ],
    clinicalAdviceTemplates: [
      'إعطاء محلول الإرواء الفموي (ORS) ببطء بالملعقة بعد كل إسهال أو قيء، والاستمرار بالرضاعة الطبيعية.',
      'مراجعة الطوارئ فوراً عند ظهور علامات الخطر: الخمول الشديد، رفض الرضاعة تماماً، جفاف الفم والدموع، أو تسارع النفس.',
      'التأكد من حساب جرعة خافض الحرارة والمضاد الحيوي بدقة حسب وزن الطفل بالكيلوغرام.',
    ],
    proceduresTemplates: [
      { name: 'جلسة تبخير موسع قصبات (Nebulizer Inhalation Session)', category: 'general_procedure', fee: 10000 },
      { name: 'تقييم مخطط النمو والمعالم التطورية (WHO Growth & Milestone Assessment)', category: 'general_procedure', fee: 0 },
    ],
    commonDiagnostics: [
      { type: 'lab', name: 'تحليل صورة الدم الكاملة والالتهاب (CBC & CRP)', urgency: 'routine' },
      { type: 'lab', name: 'تحليل الخروج العام والزراعة (General Stool Exam)', urgency: 'routine' },
      { type: 'lab', name: 'تحليل الإدرار العام (General Urine Exam)', urgency: 'routine' },
      { type: 'lab', name: 'نسبة الصفراء الكلية والمباشرة لحديثي الولادة (Total & Direct Serum Bilirubin)', urgency: 'urgent' },
    ],
    commonMedications: [
      {
        drugName: 'Panadol Baby & Infant Suspension (120mg/5ml)',
        genericName: 'Paracetamol',
        genericDrugId: 'paracetamol',
        form: 'Syrup',
        route: 'oral',
        dosage: '15 mg/kg/dose',
        frequency: 'كل 6 ساعات عند الحرارة',
        duration: '3-5 أيام',
        instructions: 'حسب وزن الطفل (الحد الأقصى 60 mg/kg/day أو 4000 mg/day للبالغين)',
        maxSingleDoseMg: 1000,
        maxDailyDoseMg: 4000,
        pediatricMgPerKg: 15,
        pregnancyRisk: 'safe',
        lactationRisk: 'safe',
        hepaticAdjustmentRequired: true,
        hepaticAdjustmentNote: 'Reduce max daily dose in hepatic disease or malnutrition.',
        safetyReferenceStatus: 'clinical_guideline',
        doseLimitSource: 'BNFc / WHO Pediatric Formulary (10-15 mg/kg q4-6h, max 60 mg/kg/day)',
      },
      {
        drugName: 'Augmentin 457mg/5ml Susp',
        genericName: 'Amoxicillin + Clavulanic Acid',
        genericDrugId: 'amoxicillin_clavulanate',
        form: 'Syrup',
        route: 'oral',
        dosage: '45 mg/kg/day مقسمة مرتين',
        frequency: 'كل 12 ساعة',
        duration: '7 أيام',
        instructions: 'يحفظ في الثلاجة بعد الحل',
        maxSingleDoseMg: 875,
        maxDailyDoseMg: 1750,
        pediatricMgPerKg: 22.5,
        pregnancyRisk: 'safe',
        safetyReferenceStatus: 'clinical_guideline',
        doseLimitSource: 'BNFc / AAP Pediatric Antimicrobial Dosing',
      },
      {
        drugName: 'ORS Rehydration Sachet',
        genericName: 'Oral Rehydration Salts',
        form: 'Powder',
        route: 'oral',
        dosage: 'كيس في 200 مل ماء',
        frequency: 'بعد كل إسهال أو قيء',
        duration: '3 أيام',
        instructions: 'إعطاء السوائل ببطء بالملعقة',
        safetyReferenceStatus: 'clinical_guideline',
      },
      {
        drugName: 'Biogaia Probiotic Drops',
        genericName: 'Lactobacillus reuteri',
        form: 'Drops',
        route: 'oral',
        dosage: '5 قطرات',
        frequency: 'مرة واحدة يومياً',
        duration: '14 يوم',
        safetyReferenceStatus: 'clinical_guideline',
      },
      {
        drugName: 'Brufen Pediatric Syrup (100mg/5ml)',
        genericName: 'Ibuprofen',
        genericDrugId: 'ibuprofen',
        form: 'Syrup',
        route: 'oral',
        dosage: '10 mg/kg/dose',
        frequency: 'كل 8 ساعات بعد الأكل',
        duration: '3 أيام',
        instructions: 'لا يعطى تحت عمر 6 أشهر أو في حالات الجفاف',
        maxSingleDoseMg: 400,
        maxDailyDoseMg: 1200,
        pediatricMgPerKg: 10,
        renalAdjustmentRequired: true,
        renalAdjustmentNote: 'Avoid in dehydration or renal impairment.',
        safetyReferenceStatus: 'clinical_guideline',
        doseLimitSource: 'BNFc / AAP Pediatric Ibuprofen 5-10 mg/kg q6-8h (max 30-40 mg/kg/day)',
      },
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
      'متابعة داء السكري من النوع الثاني وضبط السكر التراكمي — Type 2 diabetes mellitus glycemic follow-up',
      'ارتفاع ضغط الدم والصداع والدوخة — Uncontrolled hypertension with occipital headache & dizziness',
      'ألم وحرقة في رأس المعدة وارتجاع مريئي — Epigastric burning pain & acid reflux (GERD)',
      'ألم بطن منتشر أو انتفاخ وتمدد في البطن — Diffuse abdominal pain and abdominal distension',
      'إعياء عام وفقر دم ونقص الفيتامينات — Generalized fatigue, pallor, and micronutrient deficiency',
      'حمى مستمرة مجهولة السبب مع فقدان الوزن — Prolonged pyrexia and unintentional weight loss',
      'تورم الساقين وضيق النفس عند الجهد — Bilateral lower limb edema and exertional dyspnea',
    ],
    historyTemplates: [
      '49-year-old male with T2DM for 6 years on Metformin; reports polyuria, polydipsia, and postprandial hyperglycemia.',
      'Epigastric burning pain worsening on empty stomach and at night for 3 weeks; frequent NSAID use.',
      '35-year-old female with progressive fatigue, exertional palpitations, and heavy menstrual bleeding.',
    ],
    examinationTemplates: [
      'General condition fair, afebrile, no pallor or jaundice. Chest clear, heart sounds normal, abdomen soft with mild epigastric tenderness.',
      'Conjunctival pallor (+), koilonychia absent, tachycardia 102 bpm, soft functional systolic murmur.',
      'Abdomen mildly distended, tympanic to percussion, mild generalized tenderness, no guarding or rebound.',
    ],
    diagnosesTemplates: [
      'Type 2 Diabetes Mellitus — داء السكري من النوع الثاني (E11.9)',
      'Essential Hypertension — ارتفاع ضغط الدم (I10)',
      'Gastroesophageal Reflux Disease / Gastritis — ارتجاع المريء والتهاب المعدة (K21.9)',
      'Iron Deficiency Anemia — فقر الدم بعوز الحديد (D50.9)',
      'Metabolic Syndrome & Dyslipidemia — المتلازمة الأيضية واضطراب الدهون (E88.81)',
      'Acute Gastroenteritis / Enterocolitis — التهاب المعدة والأمعاء (A09)',
      'Subacute Abdominal Pain — Differential Surgical vs Medical — ألم بطني قيد التقييم التفريقي (R10.9)',
    ],
    clinicalAdviceTemplates: [
      'الالتزام بنظام غذائي قليل السكريات والملح مع المشي السريع 30 دقيقة يومياً.',
      'تناول أدوية المعدة قبل الفطور بنصف ساعة وتجنب المسكنات على معدة فارغة.',
      'قياس السكر التراكمي ووظائف الكلى وفحص قاع العين والقدم السكرية بشكل دوري.',
    ],
    proceduresTemplates: [
      { name: 'فحص السكر الفوري وتخطيط القلب (RBS + ECG)', category: 'general_procedure', fee: 15000 },
    ],
    commonDiagnostics: [
      { type: 'lab', name: 'السكر التراكمي والصائم (HbA1c, FBS)', urgency: 'routine' },
      { type: 'lab', name: 'وظائف الكلى والكبد والدهون (RFT, LFT, Lipid Profile, CBC, Ferritin)', urgency: 'routine' },
      { type: 'lab', name: 'فحص جرثومة المعدة في الخروج (H. Pylori Stool Antigen)', urgency: 'routine' },
      { type: 'radiology', name: 'سونار البطن الكامل (Comprehensive Abdominal Ultrasound)', urgency: 'routine' },
    ],
    commonMedications: [
      {
        drugName: 'Glucophage XR 1000mg Tab',
        genericName: 'Metformin',
        genericDrugId: 'metformin',
        form: 'Tab',
        route: 'oral',
        dosage: '1000 mg',
        frequency: 'مرة واحدة مساءً بعد العشاء',
        duration: 'مستمر',
        maxSingleDoseMg: 1000,
        maxDailyDoseMg: 2550,
        pregnancyRisk: 'safe',
        renalAdjustmentRequired: true,
        renalAdjustmentNote: 'Contraindicated if eGFR < 30 mL/min; max 1000 mg/day if eGFR 30-45.',
        safetyReferenceStatus: 'clinical_guideline',
        doseLimitSource: 'ADA / FDA Metformin Monograph (Max 2000mg XR / 2550mg IR)',
      },
      {
        drugName: 'Nexium 40mg Tab',
        genericName: 'Esomeprazole',
        genericDrugId: 'esomeprazole',
        form: 'Tab',
        route: 'oral',
        dosage: '40 mg',
        frequency: 'مرة واحدة صباحاً قبل الفطور بـ 30 دقيقة',
        duration: '30 يوم',
        maxSingleDoseMg: 40,
        maxDailyDoseMg: 80,
        pregnancyRisk: 'safe',
        safetyReferenceStatus: 'clinical_guideline',
        doseLimitSource: 'BNF Adult Max 80 mg/day',
      },
      {
        drugName: 'Feroglobin B12 Cap',
        genericName: 'Iron + Folic Acid + B12',
        form: 'Cap',
        route: 'oral',
        dosage: '1 كبسولة',
        frequency: 'مرة واحدة يومياً بعد الغداء',
        duration: '30 يوم',
        pregnancyRisk: 'safe',
        safetyReferenceStatus: 'clinical_guideline',
      },
      {
        drugName: 'Exforge 5/160mg Tab',
        genericName: 'Amlodipine + Valsartan',
        genericDrugId: 'amlodipine_valsartan',
        form: 'Tab',
        route: 'oral',
        dosage: '165 mg',
        frequency: 'مرة واحدة صباحاً',
        duration: 'مستمر',
        maxSingleDoseMg: 330,
        maxDailyDoseMg: 330,
        pregnancyRisk: 'contraindicated',
        renalAdjustmentRequired: true,
        renalAdjustmentNote: 'Monitor serum creatinine and K+; contraindicated in pregnancy (ARB).',
        safetyReferenceStatus: 'clinical_guideline',
        doseLimitSource: 'ESC Hypertension / FDA Monograph (Max 10/320 mg/day)',
      },
    ],
  },

  // 12. النسائية والتوليد (OB/GYN)
  obgyn: {
    id: 'obgyn',
    nameAr: 'النسائية والتوليد والعقم',
    nameEn: 'Obstetrics & Gynecology',
    accentColor: '#0F766E',
    secondaryAccent: '#115E59',
    primary3DModel: 'obgyn_pelvic',
    enableBeforeAfterGallery: false,
    enableLaserAndInjections: false,
    enablePediatricsTools: false,
    chiefComplaintsTemplates: [
      'متابعة الحمل الدوري وفحص السونار ونبض الجنين — Routine antenatal care & fetal ultrasound follow-up',
      'اضطراب الدورة الشهرية وتكيس المبايض — Oligomenorrhea / irregular menstruation (PCOS)',
      'تأخر الإنجاب ومتابعة التبويض — Primary/secondary subfertility & ovulation induction',
      'التهابات نسائية وإفرازات وحكة — Vaginal discharge, pruritus, and pelvic discomfort',
      'ألم أسفل البطن والحوض أو نزيف رحمي غير منتظم — Lower pelvic pain / abnormal uterine bleeding',
    ],
    historyTemplates: [
      'G2P1+0 at 24 weeks gestation by LMP; perceives good fetal movements; no vaginal bleeding or fluid leakage.',
      '26-year-old female with irregular cycles (every 45-60 days), weight gain, and facial hirsutism.',
    ],
    examinationTemplates: [
      'Gravid uterus corresponding to gestational age; FHR positive ~145 bpm; normal amniotic fluid volume.',
      'Soft abdomen, mild suprapubic tenderness; ultrasound shows bilateral polycystic ovarian morphology.',
    ],
    diagnosesTemplates: [
      'Normal Intrauterine Pregnancy — Routine Antenatal Care — متابعة حمل طبيعي (Z34.90)',
      'Polycystic Ovary Syndrome — PCOS — متلازمة تكيس المبايض (E28.2)',
      'Vulvovaginal Candidiasis / Bacterial Vaginosis — التهابات نسائية (N76.0)',
      'Threatened Miscarriage — إجهاض منذر (O20.0)',
    ],
    clinicalAdviceTemplates: [
      'الالتزام بحمض الفوليك والفيتامينات الخاصة بالحمل وشرب السوائل وتجنب الإجهاد البدني.',
      'مراجعة الطبيبة فوراً عند حدوث نزيف مهبلي، تقلصات منتظمة، صداع شديد، أو قلة حركة الجنين.',
    ],
    proceduresTemplates: [
      { name: 'سونار الحوض أو متابعة الحمل (Obstetric / Pelvic Ultrasound)', category: 'general_procedure', fee: 30000 },
      { name: 'سونار رباعي الأبعاد للجنين (4D Fetal Anomaly Scan)', category: 'general_procedure', fee: 60000 },
    ],
    commonDiagnostics: [
      { type: 'lab', name: 'تحاليل الحامل الشاملة (CBC, Blood Group/Rh, FBS, GUE, TSH, Toxoplasma)', urgency: 'routine' },
      { type: 'lab', name: 'تحاليل الهرمونات (LH, FSH, Prolactin, AMH, TSH)', urgency: 'routine' },
      { type: 'pathology', name: 'مسحة عنق الرحم أو خزعة بطانة الرحم (Pap Smear / Endometrial Biopsy)', urgency: 'routine' },
    ],
    commonMedications: [
      { drugName: 'Folic Acid 5mg Tab', genericName: 'Folic Acid', genericDrugId: 'folic_acid', form: 'Tab', route: 'oral', dosage: '5 mg', frequency: 'مرة واحدة يومياً', duration: '3 أشهر', pregnancyRisk: 'safe', safetyReferenceStatus: 'clinical_guideline' },
      { drugName: 'Pregnacare Max Tab', genericName: 'Prenatal Multivitamin + Omega-3', form: 'Tab', route: 'oral', dosage: 'حبتين يومياً', frequency: 'بعد الغداء', duration: '30 يوم', pregnancyRisk: 'safe', safetyReferenceStatus: 'clinical_guideline' },
      {
        drugName: 'Duphaston 10mg Tab',
        genericName: 'Dydrogesterone',
        genericDrugId: 'dydrogesterone',
        form: 'Tab',
        route: 'oral',
        dosage: '10 mg',
        frequency: 'مرتين يومياً',
        duration: '14 يوم',
        maxSingleDoseMg: 40,
        maxDailyDoseMg: 40,
        pregnancyRisk: 'safe',
        safetyReferenceStatus: 'clinical_guideline',
        doseLimitSource: 'Manufacturer Prescribing Information',
      },
    ],
  },

  // 13. الأنف والأذن والحنجرة (ENT)
  ent: {
    id: 'ent',
    nameAr: 'طب وجراحة الأنف والأذن والحنجرة',
    nameEn: 'Otolaryngology (ENT)',
    accentColor: '#0F766E',
    secondaryAccent: '#115E59',
    primary3DModel: 'ent_airway',
    enableBeforeAfterGallery: false,
    enableLaserAndInjections: false,
    enablePediatricsTools: false,
    chiefComplaintsTemplates: [
      'انسداد الأنف المزمن وصداع الجيوب الأنفية — Chronic nasal obstruction and frontal/maxillary sinus headache',
      'ألم وضعف سمع وانسداد في الأذن — Otalgia, aural fullness, and conductive hearing loss',
      'التهاب اللوزتين المتكرر وبحة الصوت — Recurrent tonsillitis, odynophagia, and hoarseness',
      'دوار دهليزي وطنين في الأذن — Vestibular vertigo and unilateral/bilateral tinnitus',
      'نزيف أنفي متكرر (رعاف) — Recurrent anterior epistaxis',
    ],
    historyTemplates: [
      'Bilateral nasal blockage, postnasal drip, and facial pressure over maxillary sinuses for 3 weeks.',
      'Right ear blockage and muffled hearing following swimming 3 days ago.',
    ],
    examinationTemplates: [
      'Otoscopy: congested bulging TM / impacted cerumen. Anterior rhinoscopy: hypertrophied inferior turbinates with deviated septum. Throat: enlarged tonsils.',
    ],
    diagnosesTemplates: [
      'Acute / Chronic Rhinosinusitis — التهاب الجيوب الأنفية (J32.9)',
      'Allergic Rhinitis — حساسية الأنف (J30.9)',
      'Acute Tonsillitis / Pharyngitis — التهاب اللوزتين والبلعوم (J03.90)',
      'Impacted Cerumen / Otitis Externa — تجمع شمع الأذن / التهاب الأذن الخارجية (H61.2)',
      'Deviated Nasal Septum — انحراف الحاجز الأنفي (J34.2)',
    ],
    clinicalAdviceTemplates: [
      'استخدام غسول الأنف الملحي بانتظام وتجنب الغبار والعطور والدخان.',
      'عدم إدخال أعواد القطن داخل قناة الأذن وتجنب دخول الماء أثناء الاستحمام.',
    ],
    proceduresTemplates: [
      { name: 'تنظير الأنف والحنجرة المرن (Flexible Nasopharyngolaryngoscopy)', category: 'general_procedure', fee: 40000 },
      { name: 'شفط وتنظيف الأذن بالميكروسكوب (Microscopic Ear Suction)', category: 'general_procedure', fee: 25000 },
    ],
    commonDiagnostics: [
      { type: 'radiology', name: 'مفراس الجيوب الأنفية (CT Paranasal Sinuses Coronal/Axial)', urgency: 'routine' },
      { type: 'radiology', name: 'تخطيط السمع وضغط الأذن (Pure Tone Audiometry & Tympanometry)', urgency: 'routine' },
    ],
    commonMedications: [
      { drugName: 'Nasonex Nasal Spray', genericName: 'Mometasone Furoate', form: 'Spray', route: 'intranasal', dosage: 'بختين في كل فتحة أنف', frequency: 'مرة واحدة يومياً', duration: '30 يوم', safetyReferenceStatus: 'clinical_guideline' },
      {
        drugName: 'Telfast 180mg Tab',
        genericName: 'Fexofenadine',
        genericDrugId: 'fexofenadine',
        form: 'Tab',
        route: 'oral',
        dosage: '180 mg',
        frequency: 'مرة واحدة مساءً',
        duration: '14 يوم',
        maxSingleDoseMg: 180,
        maxDailyDoseMg: 180,
        pregnancyRisk: 'caution',
        safetyReferenceStatus: 'clinical_guideline',
        doseLimitSource: 'BNF Adult Max 180 mg/day',
      },
      { drugName: 'Otic Drops (Ciproxin HC)', genericName: 'Ciprofloxacin + Hydrocortisone', form: 'Drops', route: 'otic', dosage: '3 قطرات', frequency: 'مرتين يومياً في الأذن المصابة', duration: '7 أيام', safetyReferenceStatus: 'clinical_guideline' },
    ],
  },

  // 14. جراحة المسالك البولية (Urology)
  urology: {
    id: 'urology',
    nameAr: 'جراحة الكلى والمسالك البولية',
    nameEn: 'Urology & Andrology',
    accentColor: '#0F766E',
    secondaryAccent: '#115E59',
    primary3DModel: 'urology_renal',
    enableBeforeAfterGallery: false,
    enableLaserAndInjections: false,
    enablePediatricsTools: false,
    chiefComplaintsTemplates: [
      'مغص كلوي حاد في الخاصرة يمتد إلى أسفل البطن — Acute colicky flank pain radiating to groin (Renal colic)',
      'حرقة وتكرار في التبول — Dysuria, urinary frequency, and urgency (UTI)',
      'صعوبة وتقطع في التبول الليلي — Weak urinary stream, hesitancy, and nocturia (BPH)',
      'وجود دم في الإدرار (بيلة دموية) — Painless or painful gross hematuria',
    ],
    historyTemplates: [
      'Sudden severe right loin-to-groin colicky pain starting 4 hours ago with nausea; history of prior renal stones.',
      '64-year-old male complaining of nocturia 4x/night, weak stream, and incomplete bladder emptying for 1 year.',
    ],
    examinationTemplates: [
      'Right renal angle tenderness (+); abdomen soft; external genitalia normal; DRE shows smooth enlarged prostate.',
    ],
    diagnosesTemplates: [
      'Renal / Ureteric Calculi — Nephrolithiasis — حصى الكلى / الحالب (N20.0)',
      'Urinary Tract Infection — UTI — التهاب المجاري البولية (N39.0)',
      'Benign Prostatic Hyperplasia — BPH — تضخم البروستات الحميد (N40.0)',
    ],
    clinicalAdviceTemplates: [
      'شرب كميات كافية من الماء (2.5 - 3 لتر يومياً) وتقليل الأملاح والبروتينات الحيوانية.',
      'مراجعة الطوارئ فوراً عند حدوث حمى وقشعريرة مصاحبة للمغص الكلوي أو انحباس البول.',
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
      {
        drugName: 'Tavanic 500mg Tab',
        genericName: 'Levofloxacin',
        genericDrugId: 'levofloxacin',
        form: 'Tab',
        route: 'oral',
        dosage: '500 mg',
        frequency: 'مرة واحدة يومياً',
        duration: '7 أيام',
        maxSingleDoseMg: 750,
        maxDailyDoseMg: 750,
        pregnancyRisk: 'contraindicated',
        renalAdjustmentRequired: true,
        renalAdjustmentNote: 'Reduce maintenance dose when CrCl < 50 mL/min.',
        safetyReferenceStatus: 'clinical_guideline',
        doseLimitSource: 'FDA / BNF Adult Max 750 mg/day',
      },
      {
        drugName: 'Omnic Ocas 0.4mg Tab',
        genericName: 'Tamsulosin',
        genericDrugId: 'tamsulosin',
        form: 'Tab',
        route: 'oral',
        dosage: '0.4 mg',
        frequency: 'مرة واحدة مساءً بعد العشاء',
        duration: '30 يوم',
        maxSingleDoseMg: 0.8,
        maxDailyDoseMg: 0.8,
        safetyReferenceStatus: 'clinical_guideline',
        doseLimitSource: 'FDA / EAU BPH Monograph Max 0.8 mg/day',
      },
      { drugName: 'Rowatinex Cap', genericName: 'Essential Terpenes', form: 'Cap', route: 'oral', dosage: '1 كبسولة', frequency: '3 مرات يومياً قبل الأكل', duration: '14 يوم', safetyReferenceStatus: 'unknown' },
    ],
  },

  // 15. أمراض الجهاز الهضمي والكبد (Gastroenterology)
  gastroenterology: {
    id: 'gastroenterology',
    nameAr: 'أمراض الجهاز الهضمي والكبد',
    nameEn: 'Gastroenterology & Hepatology',
    accentColor: '#0F766E',
    secondaryAccent: '#115E59',
    primary3DModel: 'surgical_visceral',
    enableBeforeAfterGallery: false,
    enableLaserAndInjections: false,
    enablePediatricsTools: false,
    chiefComplaintsTemplates: [
      'ألم في رأس المعدة وحرقة وارتجاع حمضي — Epigastric pain, heartburn, and acid regurgitation',
      'انتفاخ وغازات وتقلصات في البطن مع تغير الإخراج — Abdominal bloating, cramps, and altered bowel habits (IBS)',
      'صعوبة أو ألم أثناء البلع — Progressive dysphagia / odynophagia',
      'ارتفاع إنزيمات الكبد وتشحم الكبد — Elevated liver transaminases & hepatic steatosis',
    ],
    historyTemplates: [
      'Chronic epigastric gnawing pain, early satiety, and bloating for 2 months; no hematemesis or melena.',
      'Recurrent crampy lower abdominal pain relieved by defecation, alternating constipation and loose stools.',
    ],
    examinationTemplates: [
      'Abdomen soft, mild epigastric and left iliac fossa tenderness, no hepatosplenomegaly, normal bowel sounds.',
    ],
    diagnosesTemplates: [
      'H. Pylori Gastritis / Peptic Ulcer Disease — التهاب المعدة بجرثومة الهيليكوباكتر (K29.70)',
      'Irritable Bowel Syndrome — IBS — متلازمة القولون العصبي (K58.9)',
      'Metabolic Dysfunction-Associated Steatotic Liver Disease — تشحم الكبد (K76.0)',
    ],
    clinicalAdviceTemplates: [
      'تقسيم الوجبات إلى وجبات صغيرة، تجنب القهوة والتدخين والأطعمة الحارة والدهنية، وعدم الاستلقاء بعد الأكل مباشرة.',
    ],
    proceduresTemplates: [
      { name: 'ناظور المعدة والاثني عشر (Diagnostic OGD Endoscopy)', category: 'general_procedure', fee: 250000 },
      { name: 'ناظور القولون الكامل (Total Colonoscopy)', category: 'general_procedure', fee: 350000 },
    ],
    commonDiagnostics: [
      { type: 'lab', name: 'فحص جرثومة المعدة (H. Pylori Stool Ag)', urgency: 'routine' },
      { type: 'lab', name: 'وظائف الكبد والفيروسات (LFT, HBsAg, Anti-HCV, CBC)', urgency: 'routine' },
      { type: 'pathology', name: 'خزعات المعدة والاثني عشر بالناظور (Endoscopic Gastric/Duodenal Biopsies)', urgency: 'routine' },
    ],
    commonMedications: [
      {
        drugName: 'Controloc 40mg Tab',
        genericName: 'Pantoprazole',
        genericDrugId: 'pantoprazole',
        form: 'Tab',
        route: 'oral',
        dosage: '40 mg',
        frequency: 'مرتين يومياً قبل الأكل بنصف ساعة',
        duration: '14 يوم',
        maxSingleDoseMg: 80,
        maxDailyDoseMg: 80,
        pregnancyRisk: 'safe',
        safetyReferenceStatus: 'clinical_guideline',
        doseLimitSource: 'BNF Adult Standard Max 80 mg/day',
      },
      {
        drugName: 'Duspatalin Retard 200mg Cap',
        genericName: 'Mebeverine',
        genericDrugId: 'mebeverine',
        form: 'Cap',
        route: 'oral',
        dosage: '200 mg',
        frequency: 'مرتين يومياً قبل الطعام بـ 20 دقيقة',
        duration: '30 يوم',
        maxSingleDoseMg: 200,
        maxDailyDoseMg: 400,
        safetyReferenceStatus: 'clinical_guideline',
        doseLimitSource: 'BNF Adult Max 400 mg/day (MR formulation)',
      },
    ],
  },

  // 16. الأمراض الصدرية والتنفسية (Pulmonology)
  pulmonology: {
    id: 'pulmonology',
    nameAr: 'الأمراض الصدرية والتنفسية',
    nameEn: 'Pulmonology & Respiratory Medicine',
    accentColor: '#0F766E',
    secondaryAccent: '#115E59',
    primary3DModel: 'surgical_visceral',
    enableBeforeAfterGallery: false,
    enableLaserAndInjections: false,
    enablePediatricsTools: false,
    chiefComplaintsTemplates: [
      'ضيق تنفس وصفير في الصدر وسعال ليلي — Nocturnal cough, wheezing, and episodic dyspnea (Asthma)',
      'سعال مزمن مع بلغم لدى المدخنين — Chronic productive cough and progressive dyspnea in smoker (COPD)',
      'متابعة التهاب الرئة أو حساسية الصدر — Community-acquired pneumonia / allergic bronchitis follow-up',
    ],
    historyTemplates: [
      'History of childhood asthma; nocturnal dry cough and wheezing triggered by dust and cold air 3 nights/week.',
      '40-pack-year smoker presenting with morning mucoid sputum and dyspnea on climbing 1 flight of stairs.',
    ],
    examinationTemplates: ['Bilateral expiratory wheezes, SpO2 97% on room air, no cyanosis or clubbing.'],
    diagnosesTemplates: [
      'Bronchial Asthma — الربو القصبي (J45.909)',
      'Chronic Obstructive Pulmonary Disease — COPD — الانسداد الرئوي المزمن (J44.9)',
      'Community-Acquired Pneumonia — التهاب الرئة (J18.9)',
    ],
    clinicalAdviceTemplates: [
      'الامتناع التام عن التدخين والأركيلة، وغسل الفم والمضمضة بعد استخدام بخاخ الكورتيزون لمنع الفطريات.',
    ],
    proceduresTemplates: [
      { name: 'فحص وظائف الرئة (Spirometry Pulmonary Function Test)', category: 'general_procedure', fee: 35000 },
    ],
    commonDiagnostics: [
      { type: 'radiology', name: 'أشعة الصدر الرقمية (Chest X-Ray PA View)', urgency: 'routine' },
      { type: 'radiology', name: 'مفراس الصدر عالي الدقة (HRCT Chest)', urgency: 'routine' },
    ],
    commonMedications: [
      { drugName: 'Symbicort Turbuhaler 160/4.5', genericName: 'Budesonide + Formoterol', form: 'Inhaler', route: 'inhalation', dosage: 'بختين', frequency: 'مرتين يومياً', duration: '30 يوم', instructions: 'المضمضة بالماء بعد الاستخدام', pregnancyRisk: 'safe', safetyReferenceStatus: 'clinical_guideline' },
      { drugName: 'Ventolin Evohaler 100mcg', genericName: 'Salbutamol', form: 'Inhaler', route: 'inhalation', dosage: 'بختين', frequency: 'عند ضيق التنفس', duration: 'عند اللزوم', pregnancyRisk: 'safe', safetyReferenceStatus: 'clinical_guideline' },
      {
        drugName: 'Singulair 10mg Tab',
        genericName: 'Montelukast',
        genericDrugId: 'montelukast',
        form: 'Tab',
        route: 'oral',
        dosage: '10 mg',
        frequency: 'مرة واحدة مساءً',
        duration: '30 يوم',
        maxSingleDoseMg: 10,
        maxDailyDoseMg: 10,
        pregnancyRisk: 'safe',
        safetyReferenceStatus: 'clinical_guideline',
        doseLimitSource: 'GINA / BNF Adult Max 10 mg/day',
      },
    ],
  },

  // 17. الغدد الصماء والسكري (Endocrinology)
  endocrinology: {
    id: 'endocrinology',
    nameAr: 'الغدد الصماء والسكري',
    nameEn: 'Endocrinology & Diabetes',
    accentColor: '#0F766E',
    secondaryAccent: '#115E59',
    primary3DModel: 'surgical_visceral',
    enableBeforeAfterGallery: false,
    enableLaserAndInjections: false,
    enablePediatricsTools: false,
    chiefComplaintsTemplates: [
      'خمول أو فرط نشاط الغدة الدرقية وتضخم الرقبة — Hypothyroidism / hyperthyroidism symptoms & anterior neck swelling',
      'ضبط السكري التراكمي أو مقاومة الإنسولين والسمنة — Uncontrolled HbA1c, insulin resistance, and weight management',
      'نقص فيتامين D وهشاشة العظام — Vitamin D deficiency and osteoporosis follow-up',
    ],
    historyTemplates: [
      '34-year-old female with fatigue, cold intolerance, dry skin, and 5 kg weight gain over 6 months.',
    ],
    examinationTemplates: ['Thyroid gland mildly enlarged, smooth, non-tender; no tremor; normal reflexes.'],
    diagnosesTemplates: [
      'Primary Hypothyroidism — قصور الغدة الدرقية (E03.9)',
      'Type 2 Diabetes Mellitus / Insulin Resistance — داء السكري / مقاومة الإنسولين (E11.9)',
      'Thyroid Nodule — عقدة الغدة الدرقية (E04.1)',
    ],
    clinicalAdviceTemplates: [
      'تناول حبة الغدة الدرقية صباحاً على معدة فارغة مع ماء فقط والانتظار 45 دقيقة قبل الطعام أو القهوة أو الحديد.',
    ],
    proceduresTemplates: [
      { name: 'سونار الغدة الدرقية (Thyroid & Neck Ultrasound)', category: 'general_procedure', fee: 30000 },
    ],
    commonDiagnostics: [
      { type: 'lab', name: 'هرمونات الغدة الدرقية (TSH, Free T4, Free T3, Anti-TPO)', urgency: 'routine' },
      { type: 'lab', name: 'السكر التراكمي والإنسولين (HbA1c, Fasting Insulin, Vit D3)', urgency: 'routine' },
      { type: 'pathology', name: 'خزعة عقدة الغدة الدرقية بالإبرة (Thyroid Ultrasound-Guided FNAC)', urgency: 'routine' },
    ],
    commonMedications: [
      {
        drugName: 'Euthyrox 50mcg Tab',
        genericName: 'Levothyroxine',
        genericDrugId: 'levothyroxine',
        form: 'Tab',
        route: 'oral',
        dosage: '50 mcg',
        frequency: 'مرة واحدة صباحاً على الريق',
        duration: 'مستمر',
        instructions: 'قبل الفطور بـ 30-45 دقيقة وبعيداً عن الحديد والكالسيوم بـ 4 ساعات',
        maxSingleDoseMg: 0.3,
        maxDailyDoseMg: 0.3,
        pregnancyRisk: 'safe',
        safetyReferenceStatus: 'clinical_guideline',
        doseLimitSource: 'ATA Hypothyroidism Guidelines (titrate to TSH)',
      },
      {
        drugName: 'Jardiance 10mg Tab',
        genericName: 'Empagliflozin',
        genericDrugId: 'empagliflozin',
        form: 'Tab',
        route: 'oral',
        dosage: '10 mg',
        frequency: 'مرة واحدة صباحاً',
        duration: 'مستمر',
        maxSingleDoseMg: 25,
        maxDailyDoseMg: 25,
        pregnancyRisk: 'contraindicated',
        renalAdjustmentRequired: true,
        renalAdjustmentNote: 'Check eGFR thresholds for glycemic vs cardiorenal indication; hold during acute illness/dehydration.',
        safetyReferenceStatus: 'clinical_guideline',
        doseLimitSource: 'ADA / FDA SGLT2i Monograph Max 25 mg/day',
      },
    ],
  },

  // 18. الطب النفسي (Psychiatry)
  psychiatry: {
    id: 'psychiatry',
    nameAr: 'الطب النفسي والصحة النفسية',
    nameEn: 'Psychiatry & Behavioral Health',
    accentColor: '#0F766E',
    secondaryAccent: '#115E59',
    primary3DModel: 'neuro_brain_spine',
    enableBeforeAfterGallery: false,
    enableLaserAndInjections: false,
    enablePediatricsTools: false,
    chiefComplaintsTemplates: [
      'قلق عام ونوبات هلع واضطراب النوم — Generalized anxiety, panic attacks, and insomnia',
      'اكتئاب وفقدان الشغف والإرهاق النفسي — Depressed mood, anhedonia, and mental exhaustion',
      'وسواس قهري أو ضغوط ما بعد الصدمة — Obsessive-compulsive symptoms / PTSD evaluation',
    ],
    historyTemplates: [
      'Excessive uncontrollable worry, palpitations, muscle tension, and initial insomnia for 4 months affecting work.',
    ],
    examinationTemplates: ['Cooperative, well-groomed, coherent speech, anxious affect, intact insight and judgment, denies suicidal ideation.'],
    diagnosesTemplates: [
      'Generalized Anxiety Disorder — GAD — اضطراب القلق العام (F41.1)',
      'Major Depressive Disorder — MDD — اضطراب الاكتئاب (F32.9)',
      'Panic Disorder — اضطراب الهلع (F41.0)',
    ],
    clinicalAdviceTemplates: [
      'مفعول الأدوية المضادة للقلق والاكتئاب يبدأ تدريجياً خلال 2-3 أسابيع؛ يرجى عدم إيقاف العلاج فجأة دون استشارة.',
    ],
    proceduresTemplates: [
      { name: 'جلسة علاج معرفي سلوكي وتقييم نفسي (CBT & Psychiatric Assessment)', category: 'general_procedure', fee: 50000 },
    ],
    commonDiagnostics: [
      { type: 'lab', name: 'استبعاد الأسباب العضوية (TSH, CBC, Vitamin B12, Vitamin D3)', urgency: 'routine' },
    ],
    commonMedications: [
      {
        drugName: 'Cipralex 10mg Tab',
        genericName: 'Escitalopram',
        genericDrugId: 'escitalopram',
        form: 'Tab',
        route: 'oral',
        dosage: '10 mg',
        frequency: 'مرة واحدة صباحاً بعد الفطور',
        duration: '30 يوم',
        instructions: 'يبدأ بنصف حبة لأول 5 أيام؛ تجنب الجمع مع مثبطات MAO أو الترامادول',
        maxSingleDoseMg: 20,
        maxDailyDoseMg: 20,
        pregnancyRisk: 'caution',
        hepaticAdjustmentRequired: true,
        hepaticAdjustmentNote: 'Max 10 mg/day in hepatic impairment or elderly >65 years (QT prolongation risk).',
        safetyReferenceStatus: 'clinical_guideline',
        doseLimitSource: 'FDA / BNF Adult Max 20 mg/day',
      },
    ],
  },
};

// ============================================================================
// 3. Cross-Specialty Clinical Overlap Graph (Phase 5.1)
// ============================================================================

export interface CrossSpecialtyClinicalNode {
  id: string;
  triggerKeywords: string[];
  symptomTitleAr: string;
  symptomTitleEn: string;
  involvedSpecialties: SpecialtyId[];
  sharedChiefComplaints: string[];
  sharedHistoryPoints: string[];
  sharedExamFindings: string[];
  differentialDiagnoses: {
    label: string;
    primarySpecialty: SpecialtyId;
    icdCode?: string;
    urgency?: 'routine' | 'urgent';
  }[];
  recommendedDiagnostics: {
    type: 'lab' | 'radiology' | 'pathology';
    name: string;
  }[];
}

export const CROSS_SPECIALTY_CLINICAL_BRIDGES: CrossSpecialtyClinicalNode[] = [
  {
    id: 'bridge-abdominal-pain',
    triggerKeywords: ['abdominal pain', 'stomach pain', 'ألم بطن', 'ألم في البطن', 'مغص', 'epigastric', 'rif', 'ruq', 'المعدة'],
    symptomTitleAr: 'ألم البطن الحاد والمزمن (تداخل الجراحة العامة / الباطنية / الجهاز الهضمي / النسائية / البولية)',
    symptomTitleEn: 'Acute & Chronic Abdominal Pain — Cross-Specialty Differential',
    involvedSpecialties: ['general_surgery', 'internal_medicine', 'gastroenterology', 'obgyn', 'urology', 'pediatrics'],
    sharedChiefComplaints: [
      'ألم بطني حاد متمركز في الربع السفلي الأيمن — Acute Right Iliac Fossa (RIF) abdominal pain',
      'ألم مغصي في أعلى البطن الأيمن بعد الطعام — Postprandial Right Upper Quadrant (RUQ) biliary pain',
      'ألم وحرقة في رأس المعدة (Epigastric Pain) — Epigastric burning pain radiating to back',
      'ألم بطني منتشر مع غثيان وفقدان الشهية — Diffuse periumbilical abdominal pain with anorexia',
      'ألم أسفل البطن والحوض (استبعاد حمل خارج الرحم / التهاب زائدة / حصى حالب) — Lower abdominal/pelvic pain differential',
    ],
    sharedHistoryPoints: [
      'Onset, migration of pain, relation to meals, bowel habits, vomiting, fever, and last menstrual period (in females).',
      'History of NSAID ingestion, prior abdominal surgeries, gallstones, or renal calculi.',
    ],
    sharedExamFindings: [
      'Abdominal inspection for scars/distension; localized tenderness, guarding, rebound tenderness, Murphy’s & Rovsing’s signs.',
      'Auscultation of bowel sounds and assessment of hernial orifices and renal angles.',
    ],
    differentialDiagnoses: [
      { label: 'Acute Appendicitis — التهاب الزائدة الدودية الحاد (Surgical)', primarySpecialty: 'general_surgery', icdCode: 'K35.80', urgency: 'urgent' },
      { label: 'Acute Calculous Cholecystitis / Biliary Colic — التهاب وحصى المرارة (Surgical)', primarySpecialty: 'general_surgery', icdCode: 'K80.0', urgency: 'urgent' },
      { label: 'Peptic Ulcer Disease / H. Pylori Gastritis — قرحة والتهاب المعدة (Medical/GI)', primarySpecialty: 'gastroenterology', icdCode: 'K27.9' },
      { label: 'Acute Pancreatitis — التهاب البنكرياس الحاد (Surgical/Medical)', primarySpecialty: 'general_surgery', icdCode: 'K85.9', urgency: 'urgent' },
      { label: 'Irritable Bowel Syndrome / Acute Gastroenteritis — القولون العصبي / النزلة المعوية', primarySpecialty: 'internal_medicine', icdCode: 'K58.9' },
      { label: 'Ureteric Colic / Nephrolithiasis — مغص كلوي وحصى الحالب (Urology)', primarySpecialty: 'urology', icdCode: 'N20.1' },
      { label: 'Ectopic Pregnancy / Ovarian Cyst Torsion — حمل خارج الرحم / التواء كيس المبيض (OB/GYN)', primarySpecialty: 'obgyn', icdCode: 'O00.9', urgency: 'urgent' },
    ],
    recommendedDiagnostics: [
      { type: 'lab', name: 'CBC, CRP, Serum Amylase/Lipase, LFTs, GUE, Beta-hCG' },
      { type: 'radiology', name: 'Abdominal & Pelvic Ultrasound (سونار البطن والحوض)' },
      { type: 'radiology', name: 'Contrast CT Abdomen & Pelvis (مفراس البطن والحوض)' },
    ],
  },
  {
    id: 'bridge-abdominal-distension',
    triggerKeywords: ['abdominal distension', 'distention', 'bloating', 'انتفاخ البطن', 'تمدد البطن', 'غازات', 'استسقاء', 'ascites', 'obstruction'],
    symptomTitleAr: 'انتفاخ وتمدد البطن (تداخل الجراحة العامة / الباطنية / الجهاز الهضمي)',
    symptomTitleEn: 'Abdominal Distension & Bloating — Surgical vs Medical Differential',
    involvedSpecialties: ['general_surgery', 'internal_medicine', 'gastroenterology', 'obgyn'],
    sharedChiefComplaints: [
      'انتفاخ وتمدد تدريجي أو حاد في البطن مع غازات — Progressive/acute abdominal distension with flatus/bloating',
      'انتفاخ البطن المصحوب بإمساك وقيء (استبعاد انسداد الأمعاء) — Abdominal distension with obstipation & vomiting',
      'تمدد البطن مع تورم الساقين (استبعاد الاستسقاء الكبدي أو القلبي) — Abdominal distension with ascites & pedal edema',
    ],
    sharedHistoryPoints: [
      'Duration of distension, passage of flatus/stool, prior laparotomy scars, chronic liver disease, or weight loss.',
    ],
    sharedExamFindings: [
      'Tympanic percussion (gaseous distension) vs shifting dullness/fluid thrill (ascites); high-pitched vs absent bowel sounds.',
    ],
    differentialDiagnoses: [
      { label: 'Mechanical Intestinal Obstruction (Adhesions / Hernia / Mass) — انسداد الأمعاء الميكانيكي', primarySpecialty: 'general_surgery', icdCode: 'K56.60', urgency: 'urgent' },
      { label: 'Paralytic Ileus — شلل الأمعاء الوظيفي', primarySpecialty: 'general_surgery', icdCode: 'K56.0' },
      { label: 'Irritable Bowel Syndrome / SIBO — القولون العصبي وفرط نمو البكتيريا', primarySpecialty: 'gastroenterology', icdCode: 'K58.9' },
      { label: 'Decompensated Cirrhosis with Ascites — استسقاء البطن الكبدي', primarySpecialty: 'internal_medicine', icdCode: 'R18.8' },
      { label: 'Ovarian Mass / Ascites — كتلة مبيضية أو استسقاء حوضي', primarySpecialty: 'obgyn', icdCode: 'R19.00' },
    ],
    recommendedDiagnostics: [
      { type: 'radiology', name: 'Erect & Supine Abdominal X-Ray (أشعة البطن بوضعية الوقوف والاستلقاء)' },
      { type: 'radiology', name: 'Abdominal Ultrasound & Doppler Portal Vein' },
      { type: 'lab', name: 'CBC, Electrolytes (Na, K), Albumin, LFT, RFT' },
    ],
  },
  {
    id: 'bridge-chest-pain-dyspnea',
    triggerKeywords: ['chest pain', 'dyspnea', 'shortness of breath', 'ألم الصدر', 'ضيق التنفس', 'ضيق نفس', 'خفقان', 'palpitation'],
    symptomTitleAr: 'ألم الصدر وضيق التنفس (تداخل القلبية / الصدرية / الباطنية)',
    symptomTitleEn: 'Chest Pain & Dyspnea — Cardiopulmonary & GI Differential',
    involvedSpecialties: ['cardiology', 'pulmonology', 'internal_medicine', 'gastroenterology'],
    sharedChiefComplaints: [
      'ألم أو ثقل في الصدر مع ضيق تنفس — Retrosternal chest tightness with exertional dyspnea',
      'ألم صدري حاد يزداد مع التنفس العميق أو السعال — Pleuritic chest pain aggravated by inspiration',
      'حرقة صدرية خلف القص بعد الأكل (تداخل قلبي وهضمي) — Retrosternal burning pain post-meals',
    ],
    sharedHistoryPoints: [
      'Cardiovascular risk factors (HTN, DM, smoking, dyslipidemia), exertional trigger, pleuritic nature, or reflux relation.',
    ],
    sharedExamFindings: [
      'Vital signs including SpO2 and bilateral BP; cardiac auscultation for murmurs/gallop; lung bases for crackles/wheezes.',
    ],
    differentialDiagnoses: [
      { label: 'Acute Coronary Syndrome / Stable Angina — نقص التروية القلبية / الذبحة الصدرية', primarySpecialty: 'cardiology', icdCode: 'I20.9', urgency: 'urgent' },
      { label: 'Pulmonary Embolism (PE) — الانصمام الرئوي الحاد', primarySpecialty: 'pulmonology', icdCode: 'I26.99', urgency: 'urgent' },
      { label: 'Bronchial Asthma / COPD Exacerbation — نوبة ربو أو انسداد رئوي', primarySpecialty: 'pulmonology', icdCode: 'J45.901' },
      { label: 'Gastroesophageal Reflux / Esophageal Spasm — ارتجاع المريء وتقلص المريء', primarySpecialty: 'gastroenterology', icdCode: 'K21.9' },
      { label: 'Costochondritis / Musculoskeletal Chest Pain — التهاب غضاريف القفص الصدري', primarySpecialty: 'internal_medicine', icdCode: 'M94.0' },
    ],
    recommendedDiagnostics: [
      { type: 'lab', name: '12-Lead ECG + High-Sensitivity Troponin I + D-Dimer' },
      { type: 'radiology', name: 'Chest X-Ray PA + Echocardiography' },
    ],
  },
  {
    id: 'bridge-headache-vertigo',
    triggerKeywords: ['headache', 'migraine', 'vertigo', 'dizziness', 'صداع', 'شقيقة', 'دوار', 'دوخة'],
    symptomTitleAr: 'الصداع والدوار (تداخل الأعصاب / العيون / الأنف والأذن والحنجرة / الباطنية)',
    symptomTitleEn: 'Headache & Vertigo — Neurological, Ocular, ENT & Systemic Overlap',
    involvedSpecialties: ['neurology', 'neurosurgery', 'ophthalmology', 'ent', 'internal_medicine'],
    sharedChiefComplaints: [
      'صداع متكرر مع إجهاد بصري أو ألم حول العين — Recurrent headache with visual strain / periorbital pain',
      'صداع جبهي ووجهي يزداد عند الانحناء — Frontal/maxillary headache worse on bending forward',
      'دوار وعدم توازن مع طنين أو غثيان — Rotational vertigo with tinnitus or nausea',
    ],
    sharedHistoryPoints: [
      'Visual aura, refractive error history, nasal congestion, blood pressure spikes, or positional vertigo triggers.',
    ],
    sharedExamFindings: [
      'Cranial nerves, funduscopy, visual acuity, sinus tenderness, Dix-Hallpike maneuver, and blood pressure.',
    ],
    differentialDiagnoses: [
      { label: 'Migraine / Tension Headache — الشقيقة / الصداع التوتري', primarySpecialty: 'neurology', icdCode: 'G43.9' },
      { label: 'Acute / Chronic Sinusitis — التهاب الجيوب الأنفية', primarySpecialty: 'ent', icdCode: 'J32.9' },
      { label: 'Refractive Error / Ocular Hypertension — خطأ انكساري / ارتفاع ضغط العين', primarySpecialty: 'ophthalmology', icdCode: 'H52.7' },
      { label: 'Hypertensive Urgency — ارتفاع ضغط الدم الشديد', primarySpecialty: 'internal_medicine', icdCode: 'I16.0' },
      { label: 'BPPV / Vestibular Neuritis — الدوار الدهليزي الحميد', primarySpecialty: 'ent', icdCode: 'H81.1' },
    ],
    recommendedDiagnostics: [
      { type: 'radiology', name: 'Brain MRI / CT Paranasal Sinuses' },
      { type: 'lab', name: 'Visual Acuity + IOP Tonometry + Blood Pressure Profile' },
    ],
  },
  {
    id: 'bridge-joint-fever-fatigue',
    triggerKeywords: ['joint pain', 'arthralgia', 'fever', 'fatigue', 'ألم مفصل', 'الم مفاصل', 'حمى', 'سخونة', 'إعياء', 'خمول'],
    symptomTitleAr: 'ألم المفاصل والحمى والإعياء العام (تداخل العظام / الباطنية / الغدد / الأطفال)',
    symptomTitleEn: 'Arthralgia, Fever & Fatigue — Musculoskeletal, Infectious & Endocrine Overlap',
    involvedSpecialties: ['orthopedics', 'internal_medicine', 'endocrinology', 'pediatrics', 'psychiatry'],
    sharedChiefComplaints: [
      'ألم متعدد المفاصل مع تيبس صباحي أو إعياء عام — Polyarthralgia with morning stiffness and fatigue',
      'حمى متكررة مع تعرق ليلي أو آلام مفاصل — Recurrent fever with arthralgia / constitutional symptoms',
      'خمول مستمر وزيادة/نقصان وزن وتساقط شعر — Persistent fatigue with weight change and hair thinning',
    ],
    sharedHistoryPoints: [
      'Duration of morning stiffness (>30 min inflammatory vs <15 min mechanical), weight loss, thyroid symptoms, or recent infection.',
    ],
    sharedExamFindings: [
      'Joint warmth, effusion, synovitis vs crepitus; conjunctival pallor; thyroid palpation; lymphadenopathy.',
    ],
    differentialDiagnoses: [
      { label: 'Osteoarthritis / Mechanical Joint Disease — خشونة المفاصل', primarySpecialty: 'orthopedics', icdCode: 'M19.9' },
      { label: 'Inflammatory Arthritis / Autoimmune Workup — التهاب مفاصل مناعي / روماتيزمي', primarySpecialty: 'internal_medicine', icdCode: 'M06.9' },
      { label: 'Iron / Vitamin D / Vitamin B12 Deficiency — عوز الحديد أو الفيتامينات', primarySpecialty: 'internal_medicine', icdCode: 'E55.9' },
      { label: 'Primary Hypothyroidism — قصور الغدة الدرقية', primarySpecialty: 'endocrinology', icdCode: 'E03.9' },
    ],
    recommendedDiagnostics: [
      { type: 'lab', name: 'CBC, ESR, Quantitative CRP, Ferritin, Vitamin D3, TSH, Uric Acid, RF' },
      { type: 'radiology', name: 'Targeted Joint X-Ray / Musculoskeletal Ultrasound' },
    ],
  },
];

// ============================================================================
// 4. Structured Clinical Expansion Matrices (Cached & Indexed Per Specialty)
// ============================================================================

const ANATOMICAL_QUALIFIERS_BY_SPECIALTY: Record<SpecialtyId, { ar: string; en: string }[]> = {
  dentistry: [
    { ar: 'الرحى الأولى العلوية اليمنى (#16)', en: 'Maxillary Right 1st Molar (#16)' },
    { ar: 'الرحى الأولى العلوية اليسرى (#26)', en: 'Maxillary Left 1st Molar (#26)' },
    { ar: 'الرحى الأولى السفلية اليمنى (#46)', en: 'Mandibular Right 1st Molar (#46)' },
    { ar: 'الرحى الأولى السفلية اليسرى (#36)', en: 'Mandibular Left 1st Molar (#36)' },
    { ar: 'ضرس العقل السفلي الأيمن (#48)', en: 'Mandibular Right 3rd Molar (#48)' },
    { ar: 'ضرس العقل السفلي الأيسر (#38)', en: 'Mandibular Left 3rd Molar (#38)' },
    { ar: 'القواطع الأمامية العلوية (#11-#21)', en: 'Maxillary Central Incisors (#11-#21)' },
    { ar: 'الضواحك العلوية (#14/#15/#24/#25)', en: 'Maxillary Premolars' },
    { ar: 'مفصل الفك الصدغي (TMJ)', en: 'Temporomandibular Joint (TMJ)' },
    { ar: 'اللثة الأمامية والنسج الداعمة', en: 'Anterior Gingiva & Periodontium' },
  ],
  dermatology: [
    { ar: 'الوجه والخدين والجبهة', en: 'Malar & Forehead Facial Zone' },
    { ar: 'فروة الرأس ومقدمة الرأس', en: 'Vertex & Frontal Scalp' },
    { ar: 'الرقبة وأعلى الصدر', en: 'Neck & Upper Decollete' },
    { ar: 'الظهر والكتفين', en: 'Upper Back & Shoulders' },
    { ar: 'الأطراف العلوية واليدين', en: 'Upper Extremities & Dorsum of Hands' },
    { ar: 'الأطراف السفلية والساقين', en: 'Lower Extremities' },
    { ar: 'منطقة الإبطين والثنيات', en: 'Axillary & Inguinal Flexures' },
    { ar: 'حول العينين والشفاه', en: 'Periorbital & Perioral Area' },
  ],
  plastic_surgery: [
    { ar: 'جسر وأرنبة الأنف والحاجز', en: 'Nasal Dorsum, Tip & Septum' },
    { ar: 'الشفاه العلوية والسفلية', en: 'Upper & Lower Lips' },
    { ar: 'خط الفك والذقن', en: 'Mandibular Angle & Chin' },
    { ar: 'منطقة الخدود وتحت العين', en: 'Malar & Infraorbital Tear Trough' },
    { ar: 'الجبهة وحول العينين', en: 'Glabella, Frontalis & Crow’s Feet' },
    { ar: 'الجفون العلوية والسفلية', en: 'Upper & Lower Eyelids' },
    { ar: 'البطن والخواصر', en: 'Abdomen & Flanks' },
    { ar: 'الذقن المزدوجة والرقبة', en: 'Submental & Cervical Contour' },
  ],
  cardiology: [
    { ar: 'منتصف الصدر خلف القص', en: 'Retrosternal Precordial Region' },
    { ar: 'الشريان التاجي الأمامي النازل (LAD)', en: 'LAD Coronary Territory' },
    { ar: 'الشريان التاجي الأيمن (RCA)', en: 'RCA Coronary Territory' },
    { ar: 'الصمام التاجي / الميترالي', en: 'Mitral Valve Apparatus' },
    { ar: 'الصمام الأبهري', en: 'Aortic Valve & Root' },
    { ar: 'البطين الأيسر', en: 'Left Ventricular Myocardium' },
    { ar: 'الأذينين (نظم القلب)', en: 'Atrial Conduction System' },
    { ar: 'الأطراف السفلية (التروية والوذمة)', en: 'Lower Extremity Venous/Arterial' },
  ],
  ophthalmology: [
    { ar: 'العين اليمنى (OD)', en: 'Right Eye (OD)' },
    { ar: 'العين اليسرى (OS)', en: 'Left Eye (OS)' },
    { ar: 'كلتا العينين (OU)', en: 'Bilateral Eyes (OU)' },
    { ar: 'القرنية والملتحمة', en: 'Cornea & Conjunctiva' },
    { ar: 'عدسة العين البلورية', en: 'Crystalline Lens' },
    { ar: 'الشبكية واللطخة الصفراء (Macula)', en: 'Retina & Macula Lutea' },
    { ar: 'العصب البصري وضغط العين', en: 'Optic Nerve Head & IOP' },
    { ar: 'الجفون والقناة الدمعية', en: 'Eyelids & Lacrimal Apparatus' },
  ],
  neurology: [
    { ar: 'نصف الرأس الأيمن / الأيسر', en: 'Hemicranial / Temporal Region' },
    { ar: 'العصب الوجهي السابع (CN VII)', en: 'Facial Nerve (CN VII)' },
    { ar: 'العصب الخامس مثلث التوائم (CN V)', en: 'Trigeminal Nerve (CN V)' },
    { ar: 'الأعصاب المحيطية للأطراف السفلية', en: 'Distal Lower Limb Peripheral Nerves' },
    { ar: 'الأعصاب المحيطية للأطراف العلوية', en: 'Upper Limb Median/Ulnar Nerves' },
    { ar: 'الجهاز الدهليزي والمخيخ', en: 'Vestibulocerebellar Pathways' },
    { ar: 'القشرة الدماغية (البؤرة الصرعية)', en: 'Cerebral Cortex' },
  ],
  neurosurgery: [
    { ar: 'الفقرات القطنية L4-L5', en: 'Lumbar Level L4-L5' },
    { ar: 'الفقرات القطنية العجزية L5-S1', en: 'Lumbosacral Level L5-S1' },
    { ar: 'الفقرات العنقية C5-C6', en: 'Cervical Level C5-C6' },
    { ar: 'الفقرات العنقية C6-C7', en: 'Cervical Level C6-C7' },
    { ar: 'جذر العصب الوركي الأيمن / الأيسر', en: 'Sciatic Nerve Root (L5/S1)' },
    { ar: 'القناة الشوكية القطنية', en: 'Lumbar Spinal Canal' },
    { ar: 'الحفرة القحفية الخلفية / الدماغ', en: 'Intracranial / Posterior Fossa' },
  ],
  general_surgery: [
    { ar: 'الربع العلوي الأيمن للبطن (المرارة والكبد)', en: 'Right Hypochondrium (Gallbladder/Liver)' },
    { ar: 'الحفرة الحرقفية اليمنى (الزائدة الدودية)', en: 'Right Iliac Fossa (Appendix)' },
    { ar: 'رأس المعدة والاثني عشر', en: 'Epigastrium & Duodenum' },
    { ar: 'المنطقة الإربية اليمنى / اليسرى', en: 'Right/Left Inguinal Region' },
    { ar: 'منطقة السرة وجدار البطن', en: 'Umbilical & Anterior Abdominal Wall' },
    { ar: 'الأمعاء الدقيقة والقولون', en: 'Small Bowel & Colon' },
    { ar: 'القناة الشرجية والمستقيم', en: 'Anorectal Canal' },
    { ar: 'الغدة الدرقية والرقبة', en: 'Thyroid & Anterior Neck' },
    { ar: 'الثدي الأيمن / الأيسر', en: 'Right/Left Breast' },
    { ar: 'منطقة العصعص', en: 'Sacrococcygeal Region' },
  ],
  orthopedics: [
    { ar: 'مفصل الركبة اليمنى / اليسرى', en: 'Right/Left Knee Joint' },
    { ar: 'الغضروف الهلالي والرباط الصليبي', en: 'Meniscus & Cruciate Ligaments' },
    { ar: 'مفصل الكتف وأوتار الكفة المدورة', en: 'Glenohumeral & Rotator Cuff' },
    { ar: 'مفصل الكاحل والقدم', en: 'Ankle & Hindfoot' },
    { ar: 'اللفافة الأخمصية وكعب القدم', en: 'Plantar Fascia & Calcaneus' },
    { ar: 'الرسغ والنفق الرسغي', en: 'Wrist & Carpal Tunnel' },
    { ar: 'مفصل الورك والحوض', en: 'Hip & Pelvis' },
  ],
  pediatrics: [
    { ar: 'المجاري التنفسية العلوية والبلعوم', en: 'Upper Respiratory Tract & Pharynx' },
    { ar: 'القصيبات الهوائية والرئتين', en: 'Lower Airways & Bronchioles' },
    { ar: 'الجهاز الهضمي والأمعاء', en: 'Pediatric GI Tract' },
    { ar: 'الأذن الوسطى', en: 'Pediatric Middle Ear' },
    { ar: 'النمو الجسدي (الوزن والطول ومحيط الرأس)', en: 'Somatic Growth Parameters' },
    { ar: 'التطور الحركي واللغوي', en: 'Neurodevelopmental Milestones' },
    { ar: 'حديثي الولادة (أقل من 28 يوماً)', en: 'Neonatal Period (<28 Days)' },
  ],
  internal_medicine: [
    { ar: 'التمثيل الغذائي وسكر الدم', en: 'Glycemic & Metabolic Control' },
    { ar: 'الجهاز القلبي الوعائي وضغط الدم', en: 'Cardiovascular & Blood Pressure' },
    { ar: 'الجهاز الهضمي العلوي والمعدة', en: 'Upper GI & Gastric Mucosa' },
    { ar: 'البطن والأمعاء والقولون', en: 'Abdomen & Lower GI Tract' },
    { ar: 'الدم والهيموغلوبين والحديد', en: 'Hematologic & Iron Stores' },
    { ar: 'الكلى والشوارد والسوائل', en: 'Renal & Electrolyte Balance' },
    { ar: 'الكبد والدهون', en: 'Hepatic & Lipid Metabolism' },
    { ar: 'الجهاز التنفسي', en: 'Respiratory System' },
  ],
  obgyn: [
    { ar: 'الرحم وبطانة الرحم', en: 'Uterus & Endometrium' },
    { ar: 'المبيض الأيمن / الأيسر', en: 'Right/Left Ovary' },
    { ar: 'قناة فالوب والحوض', en: 'Fallopian Tube & Adnexa' },
    { ar: 'عنق الرحم والمهبل', en: 'Cervix & Vaginal Canal' },
    { ar: 'الجنين والمشيمة والسائل الأمنيوسي', en: 'Fetus, Placenta & Amniotic Fluid' },
  ],
  ent: [
    { ar: 'الجيوب الفكية والجبهية', en: 'Maxillary & Frontal Sinuses' },
    { ar: 'الحاجز الأنفي والقرينات', en: 'Nasal Septum & Turbinates' },
    { ar: 'الأذن الوسطى وغشاء الطبل', en: 'Middle Ear & Tympanic Membrane' },
    { ar: 'الأذن الداخلية والقوقعة', en: 'Inner Ear & Vestibular System' },
    { ar: 'اللوزتين والبلعوم', en: 'Palatine Tonsils & Pharynx' },
    { ar: 'الحنجرة والأحبال الصوتية', en: 'Larynx & Vocal Cords' },
  ],
  urology: [
    { ar: 'الكلية اليمنى / اليسرى', en: 'Right/Left Kidney' },
    { ar: 'الحالب الأيمن / الأيسر', en: 'Right/Left Ureter' },
    { ar: 'المثانة البولية', en: 'Urinary Bladder' },
    { ar: 'غدة البروستات', en: 'Prostate Gland' },
    { ar: 'الإحليل والمسالك السفلية', en: 'Urethra & Lower Urinary Tract' },
  ],
  gastroenterology: [
    { ar: 'المريء والفؤاد', en: 'Esophagus & GE Junction' },
    { ar: 'المعدة والاثني عشر', en: 'Stomach & Duodenum' },
    { ar: 'القولون والأمعاء الغليظة', en: 'Colon & Large Intestine' },
    { ar: 'الكبد والقنوات الصفراوية', en: 'Liver & Biliary Tree' },
    { ar: 'البنكرياس', en: 'Pancreas' },
  ],
  pulmonology: [
    { ar: 'الشعب والقصبات الهوائية', en: 'Bronchial Tree' },
    { ar: 'الرئة اليمنى / اليسرى', en: 'Right/Left Lung Parenchyma' },
    { ar: 'غشاء الجنب', en: 'Pleural Space' },
  ],
  endocrinology: [
    { ar: 'الغدة الدرقية', en: 'Thyroid Gland' },
    { ar: 'البنكرياس ومقاومة الإنسولين', en: 'Endocrine Pancreas' },
    { ar: 'الغدة الكظرية والنخامية', en: 'Adrenal & Pituitary Axis' },
    { ar: 'العظام والكالسيوم وفيتامين D', en: 'Bone & Calcium Metabolism' },
  ],
  psychiatry: [
    { ar: 'المزاج والوجدان', en: 'Mood & Affect' },
    { ar: 'القلق والتوتر ونوبات الهلع', en: 'Anxiety & Panic Spectrum' },
    { ar: 'النوم والإيقاع الحيوي', en: 'Sleep & Circadian Rhythm' },
    { ar: 'التركيز والوظائف المعرفية', en: 'Attention & Cognitive Function' },
  ],
};

const CLINICAL_MODIFIERS = [
  { ar: 'حاد (منذ أقل من 48 ساعة)', en: 'Acute onset (<48h)' },
  { ar: 'تحت الحاد (منذ عدة أيام إلى أسابيع)', en: 'Subacute course' },
  { ar: 'مزمن ومتكرر (أكثر من 3 أشهر)', en: 'Chronic / recurrent (>3 months)' },
  { ar: 'متوسط إلى شديد الشدة', en: 'Moderate-to-severe intensity' },
  { ar: 'خفيف إلى متوسط الشدة', en: 'Mild-to-moderate intensity' },
  { ar: 'يزداد ليلاً أو عند الراحة', en: 'Nocturnal / rest exacerbation' },
  { ar: 'يزداد مع الجهد أو الحركة', en: 'Exertional / movement aggravation' },
  { ar: 'مصحوب بأعراض مرافقة تستدعي التقييم', en: 'With associated clinical signs' },
  { ar: 'غير مستجيب للعلاج التحفظي الأولي', en: 'Refractory to initial conservative therapy' },
  { ar: 'متابعة دورية وتقييم الاستجابة للعلاج', en: 'Follow-up & treatment response review' },
];

const EXTRA_DIFFERENTIAL_CONDITIONS_BY_SPECIALTY: Partial<
  Record<SpecialtyId, { ar: string; en: string; icd: string }[]>
> = {
  internal_medicine: [
    { ar: 'التهاب المعدة الحاد والمزمن', en: 'Acute & Chronic Gastritis', icd: 'K29.7' },
    { ar: 'قرحة الاثني عشر الهضمية', en: 'Duodenal Peptic Ulcer', icd: 'K26.9' },
    { ar: 'التهاب القولون التقرحي / كرون', en: 'Inflammatory Bowel Disease (UC / Crohn’s)', icd: 'K51.9' },
    { ar: 'قصور الكلى المزمن المرحلة 3', en: 'Chronic Kidney Disease Stage 3', icd: 'N18.3' },
    { ar: 'التهاب المسالك البولية العلوي (التهاب الحويضة والكلية)', en: 'Acute Pyelonephritis', icd: 'N10' },
    { ar: 'فقر الدم بعوز فيتامين B12', en: 'Vitamin B12 Deficiency Anemia', icd: 'D51.9' },
    { ar: 'نقص فيتامين D الشديد', en: 'Severe Vitamin D Deficiency', icd: 'E55.9' },
    { ar: 'ارتفاع حمض اليوريك والنقرس', en: 'Hyperuricemia & Gouty Arthritis', icd: 'M10.9' },
    { ar: 'الحمى التيفوئيدية / البروسيلات (الحمى المالطية)', en: 'Enteric Fever / Brucellosis Differential', icd: 'A23.9' },
    { ar: 'اعتلال الأعصاب السكري المحيطي', en: 'Diabetic Peripheral Neuropathy', icd: 'E11.42' },
    { ar: 'اعتلال الكلية السكري المبكر', en: 'Diabetic Nephropathy with Microalbuminuria', icd: 'E11.21' },
    { ar: 'ارتفاع ضغط الدم الثانوي', en: 'Secondary Hypertension Workup', icd: 'I15.9' },
    { ar: 'قصور القلب الانبساطي (HFpEF)', en: 'Heart Failure with Preserved Ejection Fraction', icd: 'I50.3' },
    { ar: 'التهاب القصبات الحاد', en: 'Acute Tracheobronchitis', icd: 'J20.9' },
    { ar: 'التحسس الدوائي / الوذمة الوعائية', en: 'Drug-Induced Hypersensitivity Reaction', icd: 'T88.7' },
  ],
  general_surgery: [
    { ar: 'التهاب الزائدة الدودية الحاد', en: 'Acute Uncomplicated Appendicitis', icd: 'K35.80' },
    { ar: 'كتلة الزائدة الدودية الالتهابية', en: 'Appendicular Mass / Phlegmon', icd: 'K35.3' },
    { ar: 'حصى القناة الصفراوية المشتركة', en: 'Choledocholithiasis with Obstructive Jaundice', icd: 'K80.5' },
    { ar: 'التهاب البنكرياس الحاد الحصوي', en: 'Acute Biliary Pancreatitis', icd: 'K85.1' },
    { ar: 'فتق إربي غير مباشر قابل للإرجاع', en: 'Reducible Indirect Inguinal Hernia', icd: 'K40.90' },
    { ar: 'فتق إربي مختنق / منحبس', en: 'Incarcerated / Strangulated Inguinal Hernia', icd: 'K40.30' },
    { ar: 'فتق جراحي بعد عملية سابقة', en: 'Incisional Ventral Hernia', icd: 'K43.2' },
    { ar: 'انسداد الأمعاء الدقيقة الالتصاقي', en: 'Adhesive Small Bowel Obstruction', icd: 'K56.5' },
    { ar: 'انثقاب قرحة هضمية (بطن جراحي حاد)', en: 'Perforated Peptic Ulcer (Acute Abdomen)', icd: 'K27.5' },
    { ar: 'شرخ شرجي حاد / مزمن', en: 'Acute / Chronic Anal Fissure', icd: 'K60.2' },
    { ar: 'خراج حول الشرج', en: 'Perianal Abscess', icd: 'K61.0' },
    { ar: 'ناسور حول الشرج', en: 'Fistula-in-Ano', icd: 'K60.3' },
    { ar: 'ورم غدي ليفي في الثدي', en: 'Breast Fibroadenoma', icd: 'D24.9' },
    { ar: 'كيس دهني ملتهب / خراج جلدي', en: 'Infected Sebaceous Cyst / Cutaneous Abscess', icd: 'L02.91' },
    { ar: 'تضخم الغدة الدرقية متعدد العقد', en: 'Multinodular Goiter', icd: 'E04.2' },
  ],
};

// ذاكرة تخزين مؤقتة لكل اختصاص وحقل لضمان سرعة فورية
const EXTENDED_LEXICON_CACHE = new Map<
  SpecialtyId,
  Partial<Record<ExtendedClinicalFieldKey, AutocompleteItem[]>>
>();

function buildExpandedExtendedFieldPool(
  specialtyId: SpecialtyId,
  field: ExtendedClinicalFieldKey
): AutocompleteItem[] {
  const config = SPECIALTIES_CONFIG[specialtyId] || SPECIALTIES_CONFIG.internal_medicine;
  const qualifiers = ANATOMICAL_QUALIFIERS_BY_SPECIALTY[specialtyId] || [];
  const items: AutocompleteItem[] = [];
  const seen = new Set<string>();

  const pushUnique = (item: AutocompleteItem) => {
    const key = item.value.trim().toLowerCase();
    if (!key || seen.has(key)) return;
    seen.add(key);
    items.push(item);
  };

  // 0. تضمين المصطلحات المشتركة المعيارية أولاً (دون تكرار)
  getSharedCanonicalItemsForField(specialtyId, field).forEach(pushUnique);

  // 1. حقول التاريخ المرضي التفصيلية الجديدة (Phase 4.3)
  if (
    field === 'pastMedicalHistory' ||
    field === 'pastSurgicalHistory' ||
    field === 'medicationHistory' ||
    field === 'drugAllergies' ||
    field === 'familyHistory' ||
    field === 'socialHistory' ||
    field === 'specialtyHistory'
  ) {
    if (field === 'specialtyHistory') {
      config.historyTemplates.forEach((hx, idx) =>
        pushUnique({
          id: `sphx-${specialtyId}-${idx}`,
          value: hx,
          category: `تاريخ تخصصي — ${config.nameAr}`,
          extendedFieldType: 'specialtyHistory',
          specialtyIds: [specialtyId],
          priority: 100,
        })
      );
    }
    return items;
  }

  // 2. حقول التحويل والمتابعة والخطة العلاجية
  if (field === 'referralReason' || field === 'followUpPlan' || field === 'treatmentPlan') {
    if (field === 'followUpPlan' && config.followUpTemplates) {
      config.followUpTemplates.forEach((fu, idx) =>
        pushUnique({
          id: `fu-${specialtyId}-${idx}`,
          value: fu,
          category: 'خطة متابعة',
          extendedFieldType: 'followUpPlan',
          specialtyIds: [specialtyId],
          priority: 100,
        })
      );
    }
    getPhraseTemplatesForField(specialtyId, field).forEach((tpl) =>
      pushUnique({
        id: `tpl-item-${tpl.id}`,
        value: tpl.bodyAr,
        labelAr: tpl.titleAr,
        labelEn: tpl.titleEn,
        category: tpl.category,
        extendedFieldType: field,
        isTemplate: true,
        templateBody: tpl.bodyAr,
        specialtyIds: [specialtyId],
        priority: 95,
      })
    );
    config.clinicalAdviceTemplates.forEach((adv, idx) =>
      pushUnique({
        id: `plan-adv-${specialtyId}-${idx}`,
        value: adv,
        category: 'توصية سريرية',
        extendedFieldType: field,
        specialtyIds: [specialtyId],
        priority: 85,
      })
    );
    return items;
  }

  // 3. الحقول الأساسية العشرة + التشخيص التفريقي والفحوصات الأخرى
  if (field === 'chiefComplaint') {
    config.chiefComplaintsTemplates.forEach((cc, idx) =>
      pushUnique({
        id: `cc-base-${specialtyId}-${idx}`,
        value: cc,
        category: 'شكوى أساسية',
        fieldType: 'chiefComplaint',
        extendedFieldType: 'chiefComplaint',
        specialtyIds: [specialtyId],
        priority: 100,
      })
    );

    CROSS_SPECIALTY_CLINICAL_BRIDGES.forEach((bridge) => {
      if (bridge.involvedSpecialties.includes(specialtyId)) {
        bridge.sharedChiefComplaints.forEach((scc, idx) =>
          pushUnique({
            id: `cc-bridge-${bridge.id}-${idx}`,
            value: scc,
            labelAr: 'تداخل سريري بين الاختصاصات',
            category: 'شكوى متداخلة',
            fieldType: 'chiefComplaint',
            extendedFieldType: 'chiefComplaint',
            specialtyIds: bridge.involvedSpecialties,
            crossSpecialtyIds: bridge.involvedSpecialties,
            priority: 85,
          })
        );
      }
    });

    config.chiefComplaintsTemplates.forEach((baseCc, bIdx) => {
      const shortCc = baseCc.split('—')[0].trim();
      qualifiers.forEach((q, qIdx) => {
        CLINICAL_MODIFIERS.slice(0, 4).forEach((mod, mIdx) => {
          pushUnique({
            id: `cc-exp-${specialtyId}-${bIdx}-${qIdx}-${mIdx}`,
            value: `${shortCc} — ${q.ar} (${mod.ar})`,
            labelEn: `${q.en} — ${mod.en}`,
            category: q.ar,
            fieldType: 'chiefComplaint',
            extendedFieldType: 'chiefComplaint',
            specialtyIds: [specialtyId],
            priority: 60,
          });
        });
      });
    });
  } else if (field === 'historyOfPresentIllness') {
    config.historyTemplates.forEach((hx, idx) =>
      pushUnique({
        id: `hx-base-${specialtyId}-${idx}`,
        value: hx,
        category: 'قصة مرضية',
        fieldType: 'historyOfPresentIllness',
        extendedFieldType: 'historyOfPresentIllness',
        specialtyIds: [specialtyId],
        priority: 100,
      })
    );

    CROSS_SPECIALTY_CLINICAL_BRIDGES.forEach((bridge) => {
      if (bridge.involvedSpecialties.includes(specialtyId)) {
        bridge.sharedHistoryPoints.forEach((shx, idx) =>
          pushUnique({
            id: `hx-bridge-${bridge.id}-${idx}`,
            value: shx,
            category: 'قصة مرضية متداخلة',
            fieldType: 'historyOfPresentIllness',
            extendedFieldType: 'historyOfPresentIllness',
            crossSpecialtyIds: bridge.involvedSpecialties,
            priority: 85,
          })
        );
      }
    });

    const historyPatterns = [
      { ar: 'بداية تدريجية للأعراض مع زيادة الشدة خلال الأيام الماضية', en: 'Gradual onset with progressive worsening over recent days' },
      { ar: 'بداية مفاجئة بعد مجهود أو محفز مباشر دون حمى أو فقدان وزن', en: 'Sudden onset post-trigger; denies fever or constitutional symptoms' },
      { ar: 'تاريخ مرضي لـ 3 أشهر مع تحسن جزئي على المسكنات ومضادات الالتهاب', en: '3-month duration, partially responsive to oral analgesics' },
      { ar: 'لا توجد حساسية دوائية معروفة؛ لا سوابق جراحية في نفس الموضع', en: 'NKDA; no prior surgical intervention at the affected site' },
      { ar: 'تاريخ عائلي إيجابي لحالات مشابهة؛ ملتزم بالعلاجات المزمنة', en: 'Positive family history; compliant with baseline medications' },
    ];

    qualifiers.forEach((q, qIdx) => {
      CLINICAL_MODIFIERS.forEach((mod, mIdx) => {
        historyPatterns.slice(0, 3).forEach((pat, pIdx) => {
          pushUnique({
            id: `hx-exp-${specialtyId}-${qIdx}-${mIdx}-${pIdx}`,
            value: `${q.en} (${mod.en}): ${pat.en} — ${pat.ar}`,
            category: q.ar,
            fieldType: 'historyOfPresentIllness',
            extendedFieldType: 'historyOfPresentIllness',
            specialtyIds: [specialtyId],
            priority: 60,
          });
        });
      });
    });
  } else if (field === 'examinationFindings') {
    config.examinationTemplates.forEach((ex, idx) =>
      pushUnique({
        id: `ex-base-${specialtyId}-${idx}`,
        value: ex,
        category: 'فحص سريري',
        fieldType: 'examinationFindings',
        extendedFieldType: 'examinationFindings',
        specialtyIds: [specialtyId],
        priority: 100,
      })
    );

    CROSS_SPECIALTY_CLINICAL_BRIDGES.forEach((bridge) => {
      if (bridge.involvedSpecialties.includes(specialtyId)) {
        bridge.sharedExamFindings.forEach((sex, idx) =>
          pushUnique({
            id: `ex-bridge-${bridge.id}-${idx}`,
            value: sex,
            category: 'علامات فحص متداخلة',
            fieldType: 'examinationFindings',
            extendedFieldType: 'examinationFindings',
            crossSpecialtyIds: bridge.involvedSpecialties,
            priority: 85,
          })
        );
      }
    });

    const examTemplatesStructured = [
      { en: 'Localized tenderness on palpation, mild erythema, intact neurovascular status', ar: 'إيلام موضعي بالجس مع سلامة التروية والأعصاب' },
      { en: 'No acute distress, normal vital signs, focal swelling without fluctuation', ar: 'علامات حيوية مستقرة، تورم موضعي دون تموج' },
      { en: 'Restricted range of motion / functional limitation due to pain, no deformity', ar: 'تحدد وظيفي بسبب الألم دون تشوه' },
      { en: 'Unremarkable systemic examination; localized findings confined to target region', ar: 'فحص جهازي سليم والعلامات محصورة بالمنطقة المصابة' },
    ];

    qualifiers.forEach((q, qIdx) => {
      CLINICAL_MODIFIERS.forEach((mod, mIdx) => {
        examTemplatesStructured.slice(0, 3).forEach((et, eIdx) => {
          pushUnique({
            id: `ex-exp-${specialtyId}-${qIdx}-${mIdx}-${eIdx}`,
            value: `${q.en}: ${et.en} (${mod.en}) — ${et.ar}`,
            category: q.ar,
            fieldType: 'examinationFindings',
            extendedFieldType: 'examinationFindings',
            specialtyIds: [specialtyId],
            priority: 60,
          });
        });
      });
    });
  } else if (field === 'diagnosis' || field === 'differentialDiagnosis') {
    config.diagnosesTemplates.forEach((dx, idx) =>
      pushUnique({
        id: `dx-base-${specialtyId}-${idx}`,
        value: dx,
        category: 'تشخيص أساسي',
        fieldType: 'diagnosis',
        extendedFieldType: field,
        specialtyIds: [specialtyId],
        priority: 100,
      })
    );

    const extraDx = EXTRA_DIFFERENTIAL_CONDITIONS_BY_SPECIALTY[specialtyId] || [];
    extraDx.forEach((ed, idx) =>
      pushUnique({
        id: `dx-extra-${specialtyId}-${idx}`,
        value: `${ed.en} — ${ed.ar} (${ed.icd})`,
        icdCode: ed.icd,
        category: 'تشخيص تفريقي',
        fieldType: 'diagnosis',
        extendedFieldType: field,
        specialtyIds: [specialtyId],
        priority: 95,
      })
    );

    CROSS_SPECIALTY_CLINICAL_BRIDGES.forEach((bridge) => {
      if (bridge.involvedSpecialties.includes(specialtyId)) {
        bridge.differentialDiagnoses.forEach((ddx, idx) =>
          pushUnique({
            id: `dx-bridge-${bridge.id}-${idx}`,
            value: `${ddx.label}${ddx.icdCode ? ` (${ddx.icdCode})` : ''}`,
            icdCode: ddx.icdCode,
            labelAr: `تشخيص تفريقي (${SPECIALTIES_CONFIG[ddx.primarySpecialty]?.nameAr || ddx.primarySpecialty})`,
            category: 'تشخيص تفريقي متداخل',
            fieldType: 'diagnosis',
            extendedFieldType: field,
            specialtyIds: [specialtyId, ddx.primarySpecialty],
            crossSpecialtyIds: bridge.involvedSpecialties,
            priority: ddx.primarySpecialty === specialtyId ? 92 : 80,
          })
        );
      }
    });

    const isHighVolumeSpecialty =
      specialtyId === 'internal_medicine' ||
      specialtyId === 'general_surgery' ||
      specialtyId === 'pediatrics' ||
      specialtyId === 'dentistry';

    const baseDxList = [
      ...config.diagnosesTemplates,
      ...extraDx.map((e) => `${e.en} — ${e.ar} (${e.icd})`),
    ];

    baseDxList.forEach((dxText, dIdx) => {
      const cleanDx = dxText.replace(/\([A-Z0-9.]+\)/g, '').trim();
      qualifiers.forEach((q, qIdx) => {
        const modSlice = isHighVolumeSpecialty
          ? CLINICAL_MODIFIERS
          : CLINICAL_MODIFIERS.slice(0, 4);
        modSlice.forEach((mod, mIdx) => {
          pushUnique({
            id: `dx-exp-${specialtyId}-${dIdx}-${qIdx}-${mIdx}`,
            value: `${cleanDx} — ${q.ar} [${mod.en}]`,
            category: 'تشخيص تفريقي مفصل',
            fieldType: 'diagnosis',
            extendedFieldType: field,
            specialtyIds: [specialtyId],
            priority: 55,
          });
        });
      });
    });

    // عدم استبعاد تشخيصات الاختصاصات الأخرى (Phase 5.1)
    (Object.keys(SPECIALTIES_CONFIG) as SpecialtyId[]).forEach((otherSpec) => {
      if (otherSpec === specialtyId) return;
      const otherCfg = SPECIALTIES_CONFIG[otherSpec];
      otherCfg.diagnosesTemplates.forEach((odx, oIdx) => {
        pushUnique({
          id: `dx-other-${specialtyId}-${otherSpec}-${oIdx}`,
          value: odx,
          labelAr: `تشخيص عابر للاختصاصات — ${otherCfg.nameAr}`,
          category: `تداخل: ${otherCfg.nameAr}`,
          fieldType: 'diagnosis',
          extendedFieldType: field,
          specialtyIds: [otherSpec],
          crossSpecialtyIds: [specialtyId, otherSpec],
          priority: 48,
        });
      });
    });
  } else if (field === 'procedures' || field === 'procedureNotes') {
    // 1. كتالوج الإجراءات التخصصية الموحد (Phase 4.7)
    getSpecialtyProcedureCatalog(specialtyId).forEach((catItem) =>
      pushUnique({
        id: `proc-cat-${catItem.id}`,
        value: `${catItem.nameAr} — ${catItem.nameEn}`,
        labelAr: catItem.nameAr,
        labelEn: catItem.nameEn,
        category: catItem.category,
        fieldType: 'procedures',
        extendedFieldType: field,
        defaultDoseOrDetail: [catItem.defaultDeviceOrMaterial, catItem.defaultParameters]
          .filter(Boolean)
          .join(' • '),
        keywords: catItem.keywords,
        specialtyIds: [specialtyId],
        priority: 105,
      })
    );

    config.proceduresTemplates.forEach((pr, idx) =>
      pushUnique({
        id: `pr-base-${specialtyId}-${idx}`,
        value: pr.name,
        category: pr.category,
        fieldType: 'procedures',
        extendedFieldType: field,
        defaultDoseOrDetail: [pr.deviceOrMaterial, pr.parameters].filter(Boolean).join(' • '),
        specialtyIds: [specialtyId],
        priority: 95,
      })
    );

    config.proceduresTemplates.forEach((pr, pIdx) => {
      qualifiers.forEach((q, qIdx) => {
        ['جلسة أولى — Initial Session', 'جلسة متابعة — Follow-up Session'].forEach(
          (stage, sIdx) => {
            pushUnique({
              id: `pr-exp-${specialtyId}-${pIdx}-${qIdx}-${sIdx}`,
              value: `${pr.name} — ${q.ar} (${stage})`,
              category: pr.category,
              fieldType: 'procedures',
              extendedFieldType: field,
              defaultDoseOrDetail: [pr.deviceOrMaterial, pr.parameters].filter(Boolean).join(' • '),
              specialtyIds: [specialtyId],
              priority: 62,
            });
          }
        );
      });
    });
  } else if (
    field === 'labs' ||
    field === 'radiology' ||
    field === 'pathology' ||
    field === 'otherInvestigations'
  ) {
    const targetDiagType =
      field === 'labs' ? 'lab' : field === 'radiology' ? 'radiology' : 'pathology';

    config.commonDiagnostics
      .filter((d) => field === 'otherInvestigations' || d.type === targetDiagType)
      .forEach((dg, idx) =>
        pushUnique({
          id: `dg-base-${field}-${specialtyId}-${idx}`,
          value: dg.name,
          category:
            field === 'labs'
              ? 'تحليل مختبري'
              : field === 'radiology'
              ? 'أشعة / تصوير'
              : field === 'pathology'
              ? 'فحص نسيجي (Histopathology)'
              : 'فحص تشخيصي إضافي',
          fieldType: field === 'otherInvestigations' ? 'labs' : field,
          extendedFieldType: field,
          specialtyIds: [specialtyId],
          priority: 100,
        })
      );

    const universalLabs = [
      'Complete Blood Count with Differential (CBC + Diff)',
      'Erythrocyte Sedimentation Rate & C-Reactive Protein (ESR & Quantitative CRP)',
      'Fasting Blood Glucose & Glycated Hemoglobin (FBS & HbA1c)',
      'Renal Function Tests & Serum Electrolytes (Urea, Creatinine, eGFR, Na, K, Cl)',
      'Liver Function Tests (ALT, AST, ALP, Total/Direct Bilirubin, Albumin, Total Protein)',
      'Complete Lipid Profile (Total Cholesterol, Triglycerides, HDL, LDL, VLDL)',
      'Thyroid Function Panel (TSH, Free T4, Free T3, Anti-TPO)',
      'Coagulation Profile (PT, PTT, INR, Bleeding/Clotting Time)',
      'Iron Studies (Serum Iron, Ferritin, TIBC, Transferrin Saturation)',
      'Vitamin D3 (25-OH Cholecalciferol), Vitamin B12, Serum Calcium & Phosphorus',
      'General Urine Examination & Urine Culture + Sensitivity (GUE & C/S)',
      'General Stool Examination & H. Pylori Stool Antigen',
      'Viral Hepatitis & HIV Screening (HBsAg, Anti-HCV, HIV Combo)',
      'Serum Uric Acid, Rheumatoid Factor (RF), Anti-CCP & ANA',
      'Cardiac Biomarkers (High-Sensitivity Troponin I, CK-MB, NT-proBNP, D-Dimer)',
      'Hormonal Panel (LH, FSH, Prolactin, Estradiol, Progesterone, Total Testosterone, DHEA-S)',
      'Serum Amylase, Lipase & LDH',
      'Prostate Specific Antigen (Total & Free PSA)',
      'Blood Group & Rh Typing + Cross-Match',
      'ABG / VBG Blood Gases & Serum Lactate',
    ];

    const universalRadiology = [
      'Ultrasound Abdomen & Pelvis (سونار البطن والحوض)',
      'Doppler Color Ultrasound (دوبلر ملون للأوعية الدموية)',
      'Digital X-Ray PA & Lateral Views (أشعة سينية رقمية)',
      'Non-Contrast Spiral CT Scan (مفراس حلزوني بدون صبغة)',
      'Contrast-Enhanced Multi-Slice CT Scan (مفراس ملون بالصبغة)',
      '1.5T / 3T MRI with & without Gadolinium Contrast (رنين مغناطيسي)',
      'High-Resolution CT (HRCT) (مفراس عالي الدقة)',
      'Transthoracic Echocardiography with Color Doppler (إيكو القلب الملون)',
      'DEXA Bone Mineral Density Scan (فحص هشاشة العظام)',
      'Mammography & Breast Ultrasound (ماموغرام وسونار الثدي)',
    ];

    const universalPathology = [
      'Excisional Biopsy — Routine H&E Histopathology (خزعة استئصالية للفحص النسيجي)',
      'Incisional / Punch Biopsy — Histopathology + Special Stains (خزعة تشخيصية)',
      'Fine Needle Aspiration Cytology (FNAC) (فحص الخلايا بالإبرة الدقيقة)',
      'Core Needle Biopsy + Immunohistochemistry (IHC Panel) (خزعة نسيجية مع الصبغات المناعية)',
      'Endoscopic Mucosal Biopsy + H. Pylori Giemsa Stain (خزعة منظارية)',
      'Liquid-Based Cervical Cytology (Pap Smear) (مسحة عنق الرحم)',
      'Frozen Section Intraoperative Histopathology (فحص نسيجي سريع أثناء العملية)',
      'Body Fluid Cytology & Cell Block (فحص خلايا السوائل الجسمية)',
    ];

    const universalOther = [
      '12-Lead Electrocardiogram (ECG)',
      'Spirometry Pulmonary Function Test',
      'Pure Tone Audiometry & Tympanometry',
      'Nerve Conduction Studies & EMG (NCS/EMG)',
      'Electroencephalography (EEG)',
      'Uroflowmetry & Post-Void Residual',
      'Optical Coherence Tomography (OCT)',
    ];

    const sourceList =
      field === 'labs'
        ? universalLabs
        : field === 'radiology'
        ? universalRadiology
        : field === 'pathology'
        ? universalPathology
        : universalOther;

    sourceList.forEach((baseItem, sIdx) => {
      pushUnique({
        id: `dg-univ-${field}-${sIdx}`,
        value: baseItem,
        category:
          field === 'labs'
            ? 'تحليل مختبري'
            : field === 'radiology'
            ? 'أشعة'
            : field === 'pathology'
            ? 'فحص نسيجي'
            : 'فحص تشخيصي',
        fieldType: field === 'otherInvestigations' ? 'labs' : field,
        extendedFieldType: field,
        specialtyIds: [specialtyId],
        priority: 80,
      });

      qualifiers.slice(0, 6).forEach((q, qIdx) => {
        ['Routine — روتيني', 'Urgent / STAT — مستعجل'].forEach((urg, uIdx) => {
          pushUnique({
            id: `dg-exp-${field}-${specialtyId}-${sIdx}-${qIdx}-${uIdx}`,
            value: `${baseItem} — [${q.ar} • ${urg}]`,
            category: q.ar,
            fieldType: field === 'otherInvestigations' ? 'labs' : field,
            extendedFieldType: field,
            specialtyIds: [specialtyId],
            priority: 55,
          });
        });
      });
    });
  } else if (field === 'medications') {
    config.commonMedications.forEach((med, idx) =>
      pushUnique({
        id: `rx-base-${specialtyId}-${idx}`,
        value: med.drugName,
        labelAr: med.genericName,
        genericDrugId: med.genericDrugId,
        category: med.form,
        fieldType: 'medications',
        extendedFieldType: 'medications',
        defaultDoseOrDetail: `${med.dosage} — ${med.frequency} (${med.duration})`,
        specialtyIds: [specialtyId],
        priority: 100,
        maxSingleDoseMg: med.maxSingleDoseMg,
        maxDailyDoseMg: med.maxDailyDoseMg,
        pediatricMgPerKg: med.pediatricMgPerKg,
        pregnancyRisk: med.pregnancyRisk,
        lactationRisk: med.lactationRisk,
        renalAdjustmentRequired: med.renalAdjustmentRequired,
        renalAdjustmentNote: med.renalAdjustmentNote,
        hepaticAdjustmentRequired: med.hepaticAdjustmentRequired,
        hepaticAdjustmentNote: med.hepaticAdjustmentNote,
        safetyReferenceStatus: med.safetyReferenceStatus || 'unknown',
        doseLimitSource: med.doseLimitSource,
      })
    );

    // أدوية الاختصاصات الأخرى متاحة للبحث (لا تُستبعد بسبب اختلاف الاختصاص)
    (Object.keys(SPECIALTIES_CONFIG) as SpecialtyId[]).forEach((otherSpec) => {
      if (otherSpec === specialtyId) return;
      SPECIALTIES_CONFIG[otherSpec].commonMedications.forEach((med, mIdx) => {
        pushUnique({
          id: `rx-cross-${otherSpec}-${mIdx}`,
          value: med.drugName,
          labelAr: `${med.genericName || ''} (${SPECIALTIES_CONFIG[otherSpec].nameAr})`,
          genericDrugId: med.genericDrugId,
          category: med.form,
          fieldType: 'medications',
          extendedFieldType: 'medications',
          defaultDoseOrDetail: `${med.dosage} — ${med.frequency} (${med.duration})`,
          specialtyIds: [otherSpec],
          crossSpecialtyIds: [specialtyId, otherSpec],
          priority: 72,
          maxSingleDoseMg: med.maxSingleDoseMg,
          maxDailyDoseMg: med.maxDailyDoseMg,
          pediatricMgPerKg: med.pediatricMgPerKg,
          pregnancyRisk: med.pregnancyRisk,
          lactationRisk: med.lactationRisk,
          renalAdjustmentRequired: med.renalAdjustmentRequired,
          renalAdjustmentNote: med.renalAdjustmentNote,
          hepaticAdjustmentRequired: med.hepaticAdjustmentRequired,
          hepaticAdjustmentNote: med.hepaticAdjustmentNote,
          safetyReferenceStatus: med.safetyReferenceStatus || 'unknown',
          doseLimitSource: med.doseLimitSource,
        });
      });
    });

    const durations = ['5 أيام', '7 أيام', '14 يوم', '30 يوم', 'مستمر'];
    config.commonMedications.forEach((med, mIdx) => {
      durations.forEach((dur, dIdx) => {
        qualifiers.slice(0, 4).forEach((q, qIdx) => {
          pushUnique({
            id: `rx-exp-${specialtyId}-${mIdx}-${dIdx}-${qIdx}`,
            value: `${med.drugName} (${med.dosage}) — ${dur} [${q.ar}]`,
            labelAr: med.genericName,
            genericDrugId: med.genericDrugId,
            category: med.form,
            fieldType: 'medications',
            extendedFieldType: 'medications',
            defaultDoseOrDetail: `${med.dosage} — ${med.frequency} (${dur})`,
            specialtyIds: [specialtyId],
            priority: 52,
            maxSingleDoseMg: med.maxSingleDoseMg,
            maxDailyDoseMg: med.maxDailyDoseMg,
            pediatricMgPerKg: med.pediatricMgPerKg,
            pregnancyRisk: med.pregnancyRisk,
            safetyReferenceStatus: med.safetyReferenceStatus || 'unknown',
            doseLimitSource: med.doseLimitSource,
          });
        });
      });
    });
  } else if (field === 'clinicalAdvice') {
    config.clinicalAdviceTemplates.forEach((adv, idx) =>
      pushUnique({
        id: `adv-base-${specialtyId}-${idx}`,
        value: adv,
        category: 'توصية طبية',
        fieldType: 'clinicalAdvice',
        extendedFieldType: 'clinicalAdvice',
        specialtyIds: [specialtyId],
        priority: 100,
      })
    );

    const universalAdvice = [
      'الالتزام بمواعيد الأدوية بدقة وعدم إيقاف المضاد الحيوي قبل إكمال المدة المحددة.',
      'مراجعة العيادة أو الطوارئ فوراً في حال ظهور أي أعراض جانبية غير متوقعة أو تفاقم الألم.',
      'الإكثار من شرب الماء والسوائل الدافئة وتجنب التدخين والمنبهات الزائدة.',
      'إحضار نتائج التحاليل والأشعة المطلوبة في موعد المراجعة القادم لتقييم الخطة العلاجية.',
      'الالتزام بنظام غذائي صحي متوازن وتقليل السكريات والدهون المشبعة والملح.',
    ];

    universalAdvice.forEach((ua, uIdx) => {
      pushUnique({
        id: `adv-univ-${uIdx}`,
        value: ua,
        category: 'إرشادات عامة',
        fieldType: 'clinicalAdvice',
        extendedFieldType: 'clinicalAdvice',
        specialtyIds: [specialtyId],
        priority: 80,
      });

      qualifiers.slice(0, 6).forEach((q, qIdx) => {
        ['بعد الإجراء مباشرة', 'خلال فترة التعافي', 'للوقاية والمتابعة'].forEach((phase, pIdx) => {
          pushUnique({
            id: `adv-exp-${specialtyId}-${uIdx}-${qIdx}-${pIdx}`,
            value: `${ua} — (${q.ar} • ${phase})`,
            category: q.ar,
            fieldType: 'clinicalAdvice',
            extendedFieldType: 'clinicalAdvice',
            specialtyIds: [specialtyId],
            priority: 55,
          });
        });
      });
    });
  }

  return items;
}

export function getExtendedSpecialtyFieldPool(
  specialtyId: SpecialtyId,
  field: ExtendedClinicalFieldKey
): AutocompleteItem[] {
  let specCache = EXTENDED_LEXICON_CACHE.get(specialtyId);
  if (!specCache) {
    specCache = {};
    EXTENDED_LEXICON_CACHE.set(specialtyId, specCache);
  }
  if (!specCache[field]) {
    specCache[field] = buildExpandedExtendedFieldPool(specialtyId, field);
  }
  const customLocal = getLocalCustomTerms(specialtyId, field);
  return customLocal.length > 0 ? [...customLocal, ...specCache[field]!] : specCache[field]!;
}

export function getSpecialtyFieldPool(
  specialtyId: SpecialtyId,
  field: ClinicalFieldKey
): AutocompleteItem[] {
  return getExtendedSpecialtyFieldPool(specialtyId, field);
}

export function getSpecialtyPoolStats(
  specialtyId: SpecialtyId
): Record<ClinicalFieldKey, number> {
  const fields: ClinicalFieldKey[] = [
    'chiefComplaint',
    'historyOfPresentIllness',
    'examinationFindings',
    'diagnosis',
    'procedures',
    'labs',
    'radiology',
    'pathology',
    'medications',
    'clinicalAdvice',
  ];
  const stats = {} as Record<ClinicalFieldKey, number>;
  for (const f of fields) {
    stats[f] = getSpecialtyFieldPool(specialtyId, f).length;
  }
  return stats;
}

// ============================================================================
// 5. Progressive-Disclosure Typeahead & Template Query Engine (Phase 2.3 & 13)
// ============================================================================

export type LegacyAutocompleteField =
  | 'complaint'
  | 'examination'
  | 'diagnosis'
  | 'procedure'
  | 'diagnostic'
  | 'medication'
  | 'device';

export type AnyAutocompleteField =
  | LegacyAutocompleteField
  | ClinicalFieldKey
  | ExtendedClinicalFieldKey;

export function mapToExtendedFieldKey(
  field: AnyAutocompleteField
): ExtendedClinicalFieldKey | 'device' | 'diagnostic_all' {
  switch (field) {
    case 'complaint':
    case 'chiefComplaint':
      return 'chiefComplaint';
    case 'historyOfPresentIllness':
      return 'historyOfPresentIllness';
    case 'pastMedicalHistory':
    case 'pastSurgicalHistory':
    case 'medicationHistory':
    case 'drugAllergies':
    case 'familyHistory':
    case 'socialHistory':
    case 'specialtyHistory':
    case 'differentialDiagnosis':
    case 'otherInvestigations':
    case 'treatmentPlan':
    case 'followUpPlan':
    case 'referralReason':
    case 'procedureNotes':
      return field;
    case 'examination':
    case 'examinationFindings':
      return 'examinationFindings';
    case 'diagnosis':
      return 'diagnosis';
    case 'procedure':
    case 'procedures':
      return 'procedures';
    case 'diagnostic':
      return 'diagnostic_all';
    case 'labs':
      return 'labs';
    case 'radiology':
      return 'radiology';
    case 'pathology':
      return 'pathology';
    case 'medication':
    case 'medications':
      return 'medications';
    case 'clinicalAdvice':
      return 'clinicalAdvice';
    case 'device':
      return 'device';
    default:
      return 'chiefComplaint';
  }
}

const CLINIC_DEVICES_POOL: AutocompleteItem[] = [
  'Candela GentleMax Pro (Alexandrite 755nm / Nd:YAG 1064nm)',
  'DEKA SmartXide Fractional CO2 Laser',
  'Cynosure PicoSure 755nm',
  'HydraFacial Syndeo MD',
  'Botulinum Toxin Type A (Allergan / Dysport)',
  'Hyaluronic Acid Dermal Filler (Juvederm / Restylane)',
  'Profhilo H+L 2ml',
  'Jalupro Super Hydro',
  'Double-Spin PRP Kit',
  'Aptos Visage / PDO Cog Threads',
  'Titanium Dental Implant (Straumann / Osstem / Dentium)',
  'CAD/CAM Monolithic Zirconia',
  'Ivoclar IPS e.max Veneer',
  '3M Filtek Z350 XT Composite',
  'VASERlipo Ultrasound System',
  'Phacoemulsification + Foldable IOL',
  'HD-OCT Retinal Scanner',
  '12-Channel Digital ECG / Transthoracic Echo',
  'DermLite Polarized Dermatoscope',
].map((d, idx) => ({
  id: `dev-${idx}`,
  value: d,
  category: 'جهاز / مادة طبية',
  priority: 90,
}));

function getRawPoolForAnyField(
  field: AnyAutocompleteField,
  specialtyId: SpecialtyId
): AutocompleteItem[] {
  const mappedField = mapToExtendedFieldKey(field);
  if (mappedField === 'device') return CLINIC_DEVICES_POOL;
  if (mappedField === 'diagnostic_all') {
    return [
      ...getExtendedSpecialtyFieldPool(specialtyId, 'labs'),
      ...getExtendedSpecialtyFieldPool(specialtyId, 'radiology'),
      ...getExtendedSpecialtyFieldPool(specialtyId, 'pathology'),
    ];
  }
  return getExtendedSpecialtyFieldPool(specialtyId, mappedField);
}

export function getAutocompleteSuggestions(
  field: AnyAutocompleteField,
  specialtyId: SpecialtyId,
  query: string,
  limit = 14
): AutocompleteItem[] {
  const mappedField = mapToExtendedFieldKey(field);
  const pool = getRawPoolForAnyField(field, specialtyId);
  const storageKey = `${specialtyId}:${mappedField}`;
  const favorites = getFavoriteTermValues(storageKey);
  const recents = getRecentTermValues(storageKey);

  return rankClinicalAutocompleteItems(pool, specialtyId, query, {
    favorites,
    recents,
    limit,
    includeCrossSpecialty: true,
  });
}

export interface SpecialtyAutocompleteBundle {
  mappedField: ExtendedClinicalFieldKey | 'device' | 'diagnostic_all';
  storageKey: string;
  frequent: AutocompleteItem[];
  recents: AutocompleteItem[];
  favorites: AutocompleteItem[];
  templates: ClinicalPhraseTemplate[];
  searchMatches: AutocompleteItem[];
  crossSpecialtyMatches: AutocompleteItem[];
  totalCatalogSize: number;
}

/**
 * حزمة الكشف التدريجي (Phase 2.3 + Mandatory Feature B):
 * تُرجع الاقتراحات الشائعة، المستخدمة مؤخراً، المفضلة، القوالب الجاهزة، ونتائج القاموس الكامل بدون ازدحام بصري
 */
export function getSpecialtyAutocompleteBundle(
  field: AnyAutocompleteField,
  specialtyId: SpecialtyId,
  query: string,
  options?: {
    limit?: number;
    searchAllMode?: boolean;
  }
): SpecialtyAutocompleteBundle {
  const mappedField = mapToExtendedFieldKey(field);
  const storageKey = `${specialtyId}:${mappedField}`;
  const pool = getRawPoolForAnyField(field, specialtyId);
  const favValues = getFavoriteTermValues(storageKey);
  const recValues = getRecentTermValues(storageKey);
  const favSet = new Set(favValues.map((v) => v.toLowerCase()));
  const recSet = new Set(recValues.map((v) => v.toLowerCase()));
  const limit = options?.searchAllMode ? 40 : options?.limit ?? 14;

  const templates: ClinicalPhraseTemplate[] =
    mappedField === 'device' || mappedField === 'diagnostic_all'
      ? []
      : getPhraseTemplatesForField(specialtyId, mappedField, query);

  const favorites: AutocompleteItem[] = favValues.map((val, idx) => {
    const found = pool.find((p) => p.value.toLowerCase() === val.toLowerCase());
    return (
      found || {
        id: `fav-custom-${idx}`,
        value: val,
        category: 'مفضلة',
        priority: 120,
      }
    );
  });

  const recents: AutocompleteItem[] = recValues
    .filter((v) => !favSet.has(v.toLowerCase()))
    .slice(0, 6)
    .map((val, idx) => {
      const found = pool.find((p) => p.value.toLowerCase() === val.toLowerCase());
      return (
        found || {
          id: `rec-custom-${idx}`,
          value: val,
          category: 'مستخدم مؤخراً',
          priority: 110,
        }
      );
    });

  const frequent = pool
    .filter(
      (item) =>
        (item.priority || 0) >= 85 &&
        (!item.specialtyIds || item.specialtyIds.includes(specialtyId)) &&
        !favSet.has(item.value.toLowerCase()) &&
        !recSet.has(item.value.toLowerCase())
    )
    .slice(0, 8);

  const ranked = rankClinicalAutocompleteItems(pool, specialtyId, query, {
    favorites: favValues,
    recents: recValues,
    limit,
    includeCrossSpecialty: true,
  });

  const searchMatches = ranked.filter(
    (item) => !item.specialtyIds || item.specialtyIds.includes(specialtyId)
  );
  const crossSpecialtyMatches = ranked
    .filter((item) => item.specialtyIds && !item.specialtyIds.includes(specialtyId))
    .slice(0, 6);

  return {
    mappedField,
    storageKey,
    frequent,
    recents,
    favorites,
    templates,
    searchMatches,
    crossSpecialtyMatches,
    totalCatalogSize: pool.length,
  };
}

// ============================================================================
// 6. Helper Engines for LOGOS Clinical Assistant, Procedures & Coverage Audit
// ============================================================================

export function findCrossSpecialtyDifferentials(
  specialtyId: SpecialtyId,
  clinicalText: string
) {
  const normalized = clinicalText.trim().toLowerCase();
  if (normalized.length < 3) return [];

  const matchedBridges = CROSS_SPECIALTY_CLINICAL_BRIDGES.filter((bridge) =>
    bridge.triggerKeywords.some((kw) => normalized.includes(kw.toLowerCase()))
  );

  const results: {
    label: string;
    primarySpecialty: SpecialtyId;
    specialtyNameAr: string;
    icdCode?: string;
    urgency?: 'routine' | 'urgent';
  }[] = [];

  const seen = new Set<string>();
  for (const bridge of matchedBridges) {
    for (const ddx of bridge.differentialDiagnoses) {
      if (seen.has(ddx.label)) continue;
      seen.add(ddx.label);
      results.push({
        ...ddx,
        specialtyNameAr:
          SPECIALTIES_CONFIG[ddx.primarySpecialty]?.nameAr || ddx.primarySpecialty,
      });
    }
  }

  results.sort((a, b) => {
    const aSame = a.primarySpecialty === specialtyId ? 1 : 0;
    const bSame = b.primarySpecialty === specialtyId ? 1 : 0;
    return bSame - aSame;
  });

  return results.slice(0, 10);
}

export function lookupDrugSafetySpec(drugName: string): SpecialtyMedicationTemplate | null {
  const q = drugName.trim().toLowerCase();
  if (!q) return null;

  for (const specId of Object.keys(SPECIALTIES_CONFIG) as SpecialtyId[]) {
    const med = SPECIALTIES_CONFIG[specId].commonMedications.find(
      (m) =>
        m.drugName.toLowerCase().includes(q) ||
        q.includes(m.drugName.split(' ')[0].toLowerCase()) ||
        (m.genericName && m.genericName.toLowerCase().includes(q)) ||
        (m.genericDrugId && q.includes(m.genericDrugId.replace(/_/g, ' ')))
    );
    if (med) return med;
  }
  return null;
}

export function getSpecialtyProcedures(specialtyId: SpecialtyId): SpecialtyProcedureCatalogItem[] {
  return getSpecialtyProcedureCatalog(specialtyId);
}

export function getSpecialtyInvestigationSets(specialtyId: SpecialtyId): InvestigationOrderSet[] {
  return getSpecialtyOrderSets(specialtyId);
}

export function getSpecialtyScoringSystems(specialtyId: SpecialtyId): string[] {
  return SPECIALTY_SCORING_SYSTEMS[specialtyId] || [];
}

export function getSpecialtyCoverageAudit(
  specialtyId: SpecialtyId
): ClinicalFieldCoverageReportItem[] {
  return buildHonestCoverageReport(
    specialtyId,
    (spec, field) => getExtendedSpecialtyFieldPool(spec, field).length
  );
}

// ============================================================================
// 7. Helper: Check if Before/After Gallery is Allowed for Specialty
// ============================================================================

export function isBeforeAfterAllowedForSpecialty(specialtyId: SpecialtyId): boolean {
  return (
    specialtyId === 'plastic_surgery' ||
    specialtyId === 'dentistry' ||
    specialtyId === 'dermatology'
  );
}
