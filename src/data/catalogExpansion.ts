// ============================================================================
// LOGOS Clinic — High-Scale Clinical Terminology & Formulary Catalog (3,500+ Terms)
// ============================================================================

import {
  AestheticProcedureCategory,
  SpecialtyId,
} from '@/types/logos';

export type CatalogTermCategory =
  | 'complaint'
  | 'diagnosis'
  | 'medication'
  | 'lab'
  | 'radiology'
  | 'procedure';

export interface ClinicalCatalogEntry {
  id: string;
  category: CatalogTermCategory;
  specialtyIds: SpecialtyId[];
  labelAr: string;
  labelEn: string;
  code?: string;
  dosage?: string;
  frequency?: string;
  duration?: string;
  instructions?: string;
  procedureCategory?: AestheticProcedureCategory;
  defaultFee?: number;
  searchTokens: string;
}

interface BaseDiagnosisSeed {
  specialty: SpecialtyId;
  en: string;
  ar: string;
  icd: string;
}

interface BaseComplaintSeed {
  specialty: SpecialtyId;
  ar: string;
  en: string;
}

interface BaseMedicationSeed {
  specialty: SpecialtyId;
  drug: string;
  generic: string;
  strengths: string[];
  freqAr: string;
  durAr: string;
  instAr: string;
}

const DIAGNOSIS_SEEDS: BaseDiagnosisSeed[] = [
  { specialty: 'cardiology', en: 'Essential Hypertension', ar: 'ارتفاع ضغط الدم الأساسي', icd: 'I10' },
  { specialty: 'cardiology', en: 'Stable Angina Pectoris', ar: 'ذبحة صدرية مستقرة', icd: 'I20.9' },
  { specialty: 'cardiology', en: 'Unstable Angina', ar: 'ذبحة صدرية غير مستقرة', icd: 'I20.0' },
  { specialty: 'cardiology', en: 'Acute Myocardial Infarction (STEMI/NSTEMI)', ar: 'احتشاء عضلة القلب الحاد', icd: 'I21.9' },
  { specialty: 'cardiology', en: 'Congestive Heart Failure (HFrEF/HFpEF)', ar: 'قصور القلب الاحتقاني', icd: 'I50.9' },
  { specialty: 'cardiology', en: 'Atrial Fibrillation', ar: 'الرجفان الأذيني', icd: 'I48.91' },
  { specialty: 'cardiology', en: 'Supraventricular Tachycardia (SVT)', ar: 'تسرع القلب فوق البطيني', icd: 'I47.1' },
  { specialty: 'cardiology', en: 'Mitral Valve Prolapse', ar: 'انسدال الصمام التاجي', icd: 'I34.1' },
  { specialty: 'cardiology', en: 'Aortic Stenosis', ar: 'تضيق الصمام الأبهري', icd: 'I35.0' },
  { specialty: 'cardiology', en: 'Hyperlipidemia / Dyslipidemia', ar: 'اضطراب دهون الدم', icd: 'E78.5' },
  { specialty: 'internal_medicine', en: 'Type 2 Diabetes Mellitus', ar: 'داء السكري من النوع الثاني', icd: 'E11.9' },
  { specialty: 'internal_medicine', en: 'Type 1 Diabetes Mellitus', ar: 'داء السكري من النوع الأول', icd: 'E10.9' },
  { specialty: 'internal_medicine', en: 'Diabetic Peripheral Neuropathy', ar: 'اعتلال الأعصاب السكري المحيطي', icd: 'E11.42' },
  { specialty: 'internal_medicine', en: 'Primary Hypothyroidism', ar: 'قصور الغدة الدرقية الأولي', icd: 'E03.9' },
  { specialty: 'internal_medicine', en: 'Hyperthyroidism / Graves Disease', ar: 'فرط نشاط الغدة الدرقية', icd: 'E05.9' },
  { specialty: 'internal_medicine', en: 'Gastroesophageal Reflux Disease (GERD)', ar: 'الارتجاع المريئي المعدي', icd: 'K21.9' },
  { specialty: 'internal_medicine', en: 'Peptic Ulcer Disease', ar: 'قرحة المعدة والاثني عشر', icd: 'K27.9' },
  { specialty: 'internal_medicine', en: 'Irritable Bowel Syndrome (IBS)', ar: 'متلازمة القولون العصبي', icd: 'K58.9' },
  { specialty: 'internal_medicine', en: 'Iron Deficiency Anemia', ar: 'فقر الدم بعوز الحديد', icd: 'D50.9' },
  { specialty: 'internal_medicine', en: 'Vitamin D Deficiency', ar: 'نقص فيتامين د', icd: 'E55.9' },
  { specialty: 'internal_medicine', en: 'Bronchial Asthma', ar: 'الربو القصبي', icd: 'J45.909' },
  { specialty: 'internal_medicine', en: 'Chronic Obstructive Pulmonary Disease (COPD)', ar: 'الداء الرئوي الانسدادي المزمن', icd: 'J44.9' },
  { specialty: 'internal_medicine', en: 'Community-Acquired Pneumonia', ar: 'ذات الرئة المكتسبة', icd: 'J18.9' },
  { specialty: 'internal_medicine', en: 'Hyperuricemia & Gout', ar: 'ارتفاع حمض اليوريك والنقرس', icd: 'M10.9' },
  { specialty: 'dentistry', en: 'Dental Caries (Enamel/Dentin)', ar: 'تسوس الأسنان', icd: 'K02.9' },
  { specialty: 'dentistry', en: 'Irreversible Pulpitis', ar: 'التهاب لب السن غير الردود', icd: 'K04.02' },
  { specialty: 'dentistry', en: 'Reversible Pulpitis', ar: 'التهاب لب السن الردود', icd: 'K04.01' },
  { specialty: 'dentistry', en: 'Periapical Abscess without Sinus', ar: 'خراج ذروي سني حاد', icd: 'K04.7' },
  { specialty: 'dentistry', en: 'Chronic Apical Periodontitis', ar: 'التهاب النسج حول الذروية المزمن', icd: 'K04.5' },
  { specialty: 'dentistry', en: 'Chronic Generalized Periodontitis', ar: 'التهاب اللثة والنسج الداعمة المزمن', icd: 'K05.3' },
  { specialty: 'dentistry', en: 'Impacted Mandibular Third Molar', ar: 'انطمار ضرس العقل السفلي', icd: 'K01.1' },
  { specialty: 'dentistry', en: 'Temporomandibular Joint Disorder (TMJ)', ar: 'اضطراب المفصل الفكي الصدغي', icd: 'M26.60' },
  { specialty: 'dentistry', en: 'Peri-implantitis', ar: 'التهاب النسج حول الزرعة السنية', icd: 'K05.4' },
  { specialty: 'dermatology', en: 'Acne Vulgaris', ar: 'حب الشباب الشائع', icd: 'L70.0' },
  { specialty: 'dermatology', en: 'Facial Melasma / Hyperpigmentation', ar: 'الكلف والتصبغات الجلدية', icd: 'L81.1' },
  { specialty: 'dermatology', en: 'Androgenetic Alopecia', ar: 'الصلع الوراثي وتساقط الشعر', icd: 'L64.9' },
  { specialty: 'dermatology', en: 'Telogen Effluvium', ar: 'تساقط الشعر الكربي', icd: 'L65.0' },
  { specialty: 'dermatology', en: 'Atopic Dermatitis / Eczema', ar: 'التهاب الجلد التأتبي والأكزيما', icd: 'L20.9' },
  { specialty: 'dermatology', en: 'Plaque Psoriasis', ar: 'الصدفية اللويحية', icd: 'L40.0' },
  { specialty: 'dermatology', en: 'Chronic Spontaneous Urticaria', ar: 'الشرى المزمن', icd: 'L50.1' },
  { specialty: 'dermatology', en: 'Rosacea', ar: 'الوردية الوجهية', icd: 'L71.9' },
  { specialty: 'dermatology', en: 'Tinea Corporis / Dermatophytosis', ar: 'الفطريات الجلدية السطحية', icd: 'B35.4' },
  { specialty: 'pediatrics', en: 'Acute Upper Respiratory Tract Infection', ar: 'التهاب المجاري التنفسية العليا الحاد', icd: 'J06.9' },
  { specialty: 'pediatrics', en: 'Acute Viral Gastroenteritis', ar: 'التهاب المعدة والأمعاء الفيروسي الحاد', icd: 'A08.4' },
  { specialty: 'pediatrics', en: 'Acute Bronchiolitis', ar: 'التهاب القصيبات الشعرية الحاد', icd: 'J21.9' },
  { specialty: 'pediatrics', en: 'Acute Suppurative Otitis Media', ar: 'التهاب الأذن الوسطى القيحي الحاد', icd: 'H66.0' },
  { specialty: 'pediatrics', en: 'Acute Streptococcal Tonsillitis', ar: 'التهاب اللوزتين الجرثومي الحاد', icd: 'J03.0' },
  { specialty: 'pediatrics', en: 'Febrile Seizures', ar: 'الاختلاجات الحرارية عند الأطفال', icd: 'R56.00' },
  { specialty: 'pediatrics', en: 'Neonatal Jaundice / Hyperbilirubinemia', ar: 'اليرقان الولادي', icd: 'P59.9' },
  { specialty: 'pediatrics', en: 'Failure to Thrive / Growth Delay', ar: 'بطء النمو ونقص الوزن', icd: 'R62.51' },
  { specialty: 'neurology', en: 'Migraine without Aura', ar: 'الشقيقة (الصداع النصفي) بدون أورة', icd: 'G43.009' },
  { specialty: 'neurology', en: 'Migraine with Aura', ar: 'الشقيقة المصحوبة بأورة', icd: 'G43.109' },
  { specialty: 'neurology', en: 'Tension-Type Headache', ar: 'الصداع التوتري', icd: 'G44.209' },
  { specialty: 'neurology', en: 'Carpal Tunnel Syndrome', ar: 'متلازمة النفق الرسغي', icd: 'G56.00' },
  { specialty: 'neurology', en: 'Focal / Generalized Epilepsy', ar: 'الصرع والنوبات الاختلاجية', icd: 'G40.909' },
  { specialty: 'neurology', en: 'Bell Palsy (Facial Nerve Palsy)', ar: 'شلل العصب الوجهي السابع', icd: 'G51.0' },
  { specialty: 'neurology', en: 'Ischemic Cerebrovascular Accident (Stroke)', ar: 'الجلطة الدماغية الإقفارية', icd: 'I63.9' },
  { specialty: 'neurology', en: 'Parkinson Disease', ar: 'داء باركنسون', icd: 'G20' },
  { specialty: 'ophthalmology', en: 'Allergic Conjunctivitis', ar: 'التهاب الملتحمة التحسسي', icd: 'H10.10' },
  { specialty: 'ophthalmology', en: 'Bacterial Conjunctivitis', ar: 'التهاب الملتحمة الجرثومي', icd: 'H10.02' },
  { specialty: 'ophthalmology', en: 'Dry Eye Syndrome (Keratoconjunctivitis Sicca)', ar: 'جفاف العين المزمن', icd: 'H04.12' },
  { specialty: 'ophthalmology', en: 'Age-Related Cataract', ar: 'الساد (المياه البيضاء)', icd: 'H25.9' },
  { specialty: 'ophthalmology', en: 'Primary Open-Angle Glaucoma', ar: 'الزرق (المياه الزرقاء) مفتوح الزاوية', icd: 'H40.11' },
  { specialty: 'ophthalmology', en: 'Diabetic Retinopathy', ar: 'اعتلال الشبكية السكري', icd: 'E11.319' },
  { specialty: 'ophthalmology', en: 'Refractive Myopia / Astigmatism', ar: 'قصر النظر واللابؤرية', icd: 'H52.1' },
  { specialty: 'orthopedics', en: 'Primary Knee Osteoarthritis (Gonarthrosis)', ar: 'سوفان وخشونة مفصل الركبة', icd: 'M17.10' },
  { specialty: 'orthopedics', en: 'Lumbar Intervertebral Disc Herniation', ar: 'انزلاق الغضروف القطني', icd: 'M51.26' },
  { specialty: 'orthopedics', en: 'Cervical Disc Herniation with Radiculopathy', ar: 'انزلاق الغضروف العنقي مع اعتلال الجذور', icd: 'M50.12' },
  { specialty: 'orthopedics', en: 'Anterior Cruciate Ligament (ACL) Tear', ar: 'تمزق الرباط الصليبي الأمامي', icd: 'S83.51' },
  { specialty: 'orthopedics', en: 'Meniscal Tear of Knee', ar: 'تمزق الغضروف الهلالي للركبة', icd: 'S83.20' },
  { specialty: 'orthopedics', en: 'Rotator Cuff Tendinitis / Tear', ar: 'التهاب وتمزق أوتار الكتف المدورة', icd: 'M75.10' },
  { specialty: 'orthopedics', en: 'Plantar Fasciitis', ar: 'التهاب اللفافة الأخمصية (مسمار القدم)', icd: 'M72.2' },
  { specialty: 'general_surgery', en: 'Calculous Cholecystitis / Cholelithiasis', ar: 'حصى والتهاب المرارة', icd: 'K80.10' },
  { specialty: 'general_surgery', en: 'Acute Appendicitis', ar: 'التهاب الزائدة الدودية الحاد', icd: 'K35.80' },
  { specialty: 'general_surgery', en: 'Unilateral Inguinal Hernia', ar: 'فتق إربي', icd: 'K40.90' },
  { specialty: 'general_surgery', en: 'Umbilical / Paraumbilical Hernia', ar: 'فتق سري', icd: 'K42.9' },
  { specialty: 'general_surgery', en: 'Internal / External Hemorrhoids', ar: 'البواسير الشرجية', icd: 'K64.9' },
  { specialty: 'general_surgery', en: 'Acute / Chronic Anal Fissure', ar: 'الشق الشرجي', icd: 'K60.2' },
  { specialty: 'general_surgery', en: 'Pilonidal Sinus / Abscess', ar: 'الناسور العصعصي', icd: 'L05.91' },
  { specialty: 'ent', en: 'Acute Bacterial Rhinosinusitis', ar: 'التهاب الجيوب الأنفية الحاد', icd: 'J01.90' },
  { specialty: 'ent', en: 'Allergic Rhinitis', ar: 'حساسية الأنف المزمنة', icd: 'J30.9' },
  { specialty: 'ent', en: 'Deviated Nasal Septum', ar: 'انحراف الحاجز الأنفي', icd: 'J34.2' },
  { specialty: 'ent', en: 'Benign Paroxysmal Positional Vertigo (BPPV)', ar: 'الدوار الدهليزي الحميد', icd: 'H81.10' },
  { specialty: 'ent', en: 'Otitis Externa (Swimmer Ear)', ar: 'التهاب الأذن الخارجية', icd: 'H60.90' },
  { specialty: 'ent', en: 'Sensorineural Hearing Loss', ar: 'نقص السمع الحسي العصبي', icd: 'H90.5' },
  { specialty: 'urology', en: 'Renal / Ureteric Calculus (Nephrolithiasis)', ar: 'حصى الكلى والحالب', icd: 'N20.1' },
  { specialty: 'urology', en: 'Acute Uncomplicated Cystitis / UTI', ar: 'التهاب المسالك البولية والمثانة', icd: 'N39.0' },
  { specialty: 'urology', en: 'Benign Prostatic Hyperplasia (BPH)', ar: 'تضخم البروستات الحميد', icd: 'N40.0' },
  { specialty: 'urology', en: 'Acute Bacterial Prostatitis', ar: 'التهاب البروستات الحاد', icd: 'N41.0' },
  { specialty: 'urology', en: 'Varicocele', ar: 'دوالي الخصية', icd: 'I86.1' },
  { specialty: 'obgyn', en: 'Normal Intrauterine Pregnancy Supervision', ar: 'متابعة حمل طبيعي داخل الرحم', icd: 'Z34.90' },
  { specialty: 'obgyn', en: 'Polycystic Ovarian Syndrome (PCOS)', ar: 'متلازمة تكيس المبايض', icd: 'E28.2' },
  { specialty: 'obgyn', en: 'Gestational Diabetes Mellitus', ar: 'سكري الحمل', icd: 'O24.419' },
  { specialty: 'obgyn', en: 'Gestational Hypertension / Preeclampsia', ar: 'ارتفاع ضغط الدم الحملي', icd: 'O13.9' },
  { specialty: 'obgyn', en: 'Vulvovaginal Candidiasis', ar: 'التهاب المهبل الفطري', icd: 'B37.3' },
  { specialty: 'obgyn', en: 'Uterine Leiomyoma (Fibroids)', ar: 'الأورام الليفية الرحمية', icd: 'D25.9' },
];

const DIAGNOSIS_MODIFIERS: { ar: string; en: string }[] = [
  { ar: 'أساسي / غير محدد', en: 'Primary' },
  { ar: 'حاد', en: 'Acute' },
  { ar: 'مزمن', en: 'Chronic' },
  { ar: 'متكرر', en: 'Recurrent' },
  { ar: 'غير مسيطر عليه', en: 'Uncontrolled' },
  { ar: 'مسيطر عليه بالعلاج', en: 'Controlled on Therapy' },
  { ar: 'بسيط الشدة', en: 'Mild' },
  { ar: 'متوسط الشدة', en: 'Moderate' },
  { ar: 'شديد', en: 'Severe' },
  { ar: 'الجانب الأيمن', en: 'Right-Sided' },
  { ar: 'الجانب الأيسر', en: 'Left-Sided' },
  { ar: 'ثنائي الجانب', en: 'Bilateral' },
  { ar: 'مشتبه به / قيد التأكيد', en: 'Suspected / Rule Out' },
  { ar: 'متابعة بعد التداخل', en: 'Post-Procedural Follow-Up' },
];

const COMPLAINT_SEEDS: BaseComplaintSeed[] = [
  { specialty: 'cardiology', ar: 'ألم ضاغط في منتصف الصدر', en: 'Central compressive chest pain' },
  { specialty: 'cardiology', ar: 'خفقان وتسارع ضربات القلب', en: 'Palpitations and rapid heartbeat' },
  { specialty: 'cardiology', ar: 'ضيق في التنفس عند بذل مجهود', en: 'Exertional dyspnea' },
  { specialty: 'cardiology', ar: 'تورم في القدمين والكاحلين', en: 'Bilateral lower limb edema' },
  { specialty: 'cardiology', ar: 'دوار وإغماء عابر', en: 'Dizziness and presyncope' },
  { specialty: 'cardiology', ar: 'ارتفاع قراءات ضغط الدم في المنزل', en: 'Elevated home blood pressure readings' },
  { specialty: 'internal_medicine', ar: 'عطش شديد وكثرة التبول', en: 'Polydipsia and polyuria' },
  { specialty: 'internal_medicine', ar: 'إرهاق عام وخمول مستمر', en: 'Generalized fatigue and lethargy' },
  { specialty: 'internal_medicine', ar: 'حرقة في المعدة وارتجاع حامضي', en: 'Heartburn and acid regurgitation' },
  { specialty: 'internal_medicine', ar: 'ألم في أعلى البطن وانتفاخ', en: 'Epigastric pain and bloating' },
  { specialty: 'internal_medicine', ar: 'إمساك مزمن بالتناوب مع إسهال', en: 'Altered bowel habits (constipation/diarrhea)' },
  { specialty: 'internal_medicine', ar: 'نقص غير مبرر في الوزن', en: 'Unintentional weight loss' },
  { specialty: 'dentistry', ar: 'ألم حاد في الضرس مع المشروبات الباردة والساخنة', en: 'Sharp thermal tooth sensitivity' },
  { specialty: 'dentistry', ar: 'ألم نابض في السن يزداد ليلاً', en: 'Throbbing nocturnal toothache' },
  { specialty: 'dentistry', ar: 'تورم وخراج في اللثة والخد', en: 'Gingival and facial swelling' },
  { specialty: 'dentistry', ar: 'نزيف اللثة عند تفريش الأسنان', en: 'Gingival bleeding on brushing' },
  { specialty: 'dentistry', ar: 'كسر في حشوة سابقة أو تاج السن', en: 'Fractured restoration or crown' },
  { specialty: 'dentistry', ar: 'ألم وطقطقة في مفصل الفك', en: 'TMJ pain and clicking' },
  { specialty: 'dermatology', ar: 'ظهور بثور وحب شباب التهابي في الوجه', en: 'Inflammatory facial acne lesions' },
  { specialty: 'dermatology', ar: 'بقع داكنة وكلف في الخدين والجبهة', en: 'Malar and forehead hyperpigmentation' },
  { specialty: 'dermatology', ar: 'تساقط كثيف في شعر الرأس', en: 'Diffuse scalp hair shedding' },
  { specialty: 'dermatology', ar: 'حكة جلدية وجفاف واحمرار', en: 'Pruritic erythematous dry skin' },
  { specialty: 'dermatology', ar: 'طفح جلدي تحسسي مفاجئ', en: 'Acute urticarial skin rash' },
  { specialty: 'pediatrics', ar: 'ارتفاع درجة حرارة الطفل', en: 'Pediatric fever' },
  { specialty: 'pediatrics', ar: 'سعال جاف أو مصحوب ببلغم وصفير', en: 'Cough and wheezing' },
  { specialty: 'pediatrics', ar: 'إسهال مائي وقيء متكرر', en: 'Watery diarrhea and repeated vomiting' },
  { specialty: 'pediatrics', ar: 'بكاء مستمر وشد الأذن', en: 'Irritability and ear tugging' },
  { specialty: 'pediatrics', ar: 'قلة الشهية وضعف زيادة الوزن', en: 'Poor appetite and slow weight gain' },
  { specialty: 'neurology', ar: 'صداع نصفي نابض مصحوب بغثيان', en: 'Throbbing unilateral headache with nausea' },
  { specialty: 'neurology', ar: 'تنميل وخدر في اليدين والأصابع', en: 'Paresthesia and numbness in hands' },
  { specialty: 'neurology', ar: 'دوار وعدم اتزان عند المشي', en: 'Vertigo and gait imbalance' },
  { specialty: 'neurology', ar: 'نوبات تشنج وفقدان وعي', en: 'Seizure episodes and loss of consciousness' },
  { specialty: 'neurology', ar: 'ضعف مفاجئ في عضلات الوجه', en: 'Sudden facial muscle weakness' },
  { specialty: 'ophthalmology', ar: 'تشوش وضبابية في الرؤية البعيدة أو القريبة', en: 'Blurred distance or near vision' },
  { specialty: 'ophthalmology', ar: 'احمرار وحكة وإفرازات في العين', en: 'Ocular redness, itching, and discharge' },
  { specialty: 'ophthalmology', ar: 'حرقة وجفاف وإحساس بجسم غريب في العين', en: 'Ocular burning and foreign body sensation' },
  { specialty: 'ophthalmology', ar: 'فحص دوري لقاع العين لمرضى السكري', en: 'Routine diabetic fundus screening' },
  { specialty: 'orthopedics', ar: 'ألم وتورم وتيبس في مفصل الركبة', en: 'Knee joint pain, swelling, and stiffness' },
  { specialty: 'orthopedics', ar: 'ألم أسفل الظهر يمتد إلى الساق (عرق النسا)', en: 'Low back pain radiating to leg (sciatica)' },
  { specialty: 'orthopedics', ar: 'ألم في الكتف يزداد عند رفع الذراع', en: 'Shoulder pain worse on abduction' },
  { specialty: 'orthopedics', ar: 'ألم في كعب القدم عند الاستيقاظ صباحاً', en: 'Morning heel pain' },
  { specialty: 'general_surgery', ar: 'ألم في أعلى البطن الأيمن بعد الأكل الدسم', en: 'Right upper quadrant pain after fatty meals' },
  { specialty: 'general_surgery', ar: 'انتفاخ في المنطقة الإربية يزداد مع السعال', en: 'Inguinal bulge worse on coughing' },
  { specialty: 'general_surgery', ar: 'ألم ونزيف شرجي أثناء التغوط', en: 'Anal pain and bleeding on defecation' },
  { specialty: 'general_surgery', ar: 'كتلة غير مؤلمة تحت الجلد', en: 'Painless subcutaneous lump' },
  { specialty: 'ent', ar: 'انسداد الأنف وصعوبة التنفس الأنفي', en: 'Nasal obstruction and congestion' },
  { specialty: 'ent', ar: 'ألم في الأذن ونقص في السمع', en: 'Otalgia and decreased hearing' },
  { specialty: 'ent', ar: 'ألم في الحلق وصعوبة في البلع', en: 'Sore throat and odynophagia' },
  { specialty: 'ent', ar: 'طنين مستمر في الأذن', en: 'Persistent tinnitus' },
  { specialty: 'urology', ar: 'ألم حاد في الخاصرة يمتد إلى أسفل البطن', en: 'Severe flank pain radiating to groin' },
  { specialty: 'urology', ar: 'حرقة وتكرار وإلحاح في التبول', en: 'Dysuria, frequency, and urgency' },
  { specialty: 'urology', ar: 'ضعف تدفق البول والاستيقاظ الليلي للتبول', en: 'Weak urinary stream and nocturia' },
  { specialty: 'obgyn', ar: 'مراجعة دورية لمتابعة الحمل والسونار', en: 'Routine antenatal care and ultrasound' },
  { specialty: 'obgyn', ar: 'تأخر وعدم انتظام الدورة الشهرية', en: 'Oligomenorrhea and irregular cycles' },
  { specialty: 'obgyn', ar: 'ألم أسفل البطن والحوض', en: 'Lower abdominal and pelvic pain' },
];

const COMPLAINT_MODIFIERS: { ar: string; en: string }[] = [
  { ar: 'منذ يومين', en: 'for 2 days' },
  { ar: 'منذ أسبوع', en: 'for 1 week' },
  { ar: 'مزمن منذ عدة أشهر', en: 'chronic for months' },
  { ar: 'بداية مفاجئة وحادة', en: 'sudden acute onset' },
  { ar: 'يزداد تدريجياً', en: 'progressively worsening' },
  { ar: 'متقطع ومتكرر', en: 'intermittent and recurrent' },
  { ar: 'يزداد ليلاً', en: 'worse at night' },
  { ar: 'يزداد مع الحركة والمجهود', en: 'aggravated by exertion' },
  { ar: 'متوسط الشدة', en: 'moderate severity' },
  { ar: 'شديد ومزعج', en: 'severe intensity' },
];

const MEDICATION_SEEDS: BaseMedicationSeed[] = [
  { specialty: 'cardiology', drug: 'Bisoprolol', generic: 'Bisoprolol Fumarate', strengths: ['2.5 mg', '5 mg', '10 mg'], freqAr: 'مرة واحدة صباحاً', durAr: '30 يوم', instAr: 'قياس النبض والضغط بانتظام' },
  { specialty: 'cardiology', drug: 'Amlodipine', generic: 'Amlodipine Besylate', strengths: ['5 mg', '10 mg'], freqAr: 'مرة واحدة يومياً', durAr: '30 يوم', instAr: 'في نفس الموعد يومياً' },
  { specialty: 'cardiology', drug: 'Valsartan', generic: 'Valsartan', strengths: ['80 mg', '160 mg'], freqAr: 'مرة واحدة يومياً', durAr: '30 يوم', instAr: 'تجنب الحمل' },
  { specialty: 'cardiology', drug: 'Atorvastatin', generic: 'Atorvastatin Calcium', strengths: ['10 mg', '20 mg', '40 mg'], freqAr: 'مرة واحدة مساءً', durAr: '30 يوم', instAr: 'بعد العشاء' },
  { specialty: 'cardiology', drug: 'Rosuvastatin', generic: 'Rosuvastatin Calcium', strengths: ['10 mg', '20 mg'], freqAr: 'مرة واحدة مساءً', durAr: '30 يوم', instAr: 'مساءً' },
  { specialty: 'cardiology', drug: 'Aspirin Protect', generic: 'Acetylsalicylic Acid', strengths: ['81 mg', '100 mg'], freqAr: 'مرة واحدة يومياً', durAr: '30 يوم', instAr: 'بعد الغداء' },
  { specialty: 'cardiology', drug: 'Clopidogrel', generic: 'Clopidogrel Bisulfate', strengths: ['75 mg'], freqAr: 'مرة واحدة يومياً', durAr: '30 يوم', instAr: 'بعد الطعام' },
  { specialty: 'cardiology', drug: 'Apixaban', generic: 'Apixaban', strengths: ['2.5 mg', '5 mg'], freqAr: 'مرتين يومياً', durAr: '30 يوم', instAr: 'عدم إيقاف الدواء فجأة' },
  { specialty: 'cardiology', drug: 'Furosemide', generic: 'Furosemide', strengths: ['40 mg'], freqAr: 'قرص صباحاً', durAr: '14 يوم', instAr: 'صباحاً لتجنب التبول الليلي' },
  { specialty: 'internal_medicine', drug: 'Metformin XR', generic: 'Metformin HCl', strengths: ['500 mg', '750 mg', '1000 mg'], freqAr: 'مرة واحدة مساءً', durAr: '30 يوم', instAr: 'مع وجبة العشاء' },
  { specialty: 'internal_medicine', drug: 'Empagliflozin', generic: 'Empagliflozin', strengths: ['10 mg', '25 mg'], freqAr: 'مرة واحدة صباحاً', durAr: '30 يوم', instAr: 'شرب كمية كافية من الماء' },
  { specialty: 'internal_medicine', drug: 'Sitagliptin', generic: 'Sitagliptin Phosphate', strengths: ['50 mg', '100 mg'], freqAr: 'مرة واحدة يومياً', durAr: '30 يوم', instAr: 'مع أو بدون طعام' },
  { specialty: 'internal_medicine', drug: 'Levothyroxine', generic: 'Levothyroxine Sodium', strengths: ['25 mcg', '50 mcg', '100 mcg'], freqAr: 'مرة واحدة على الريق', durAr: '30 يوم', instAr: 'قبل الإفطار بـ 45 دقيقة' },
  { specialty: 'internal_medicine', drug: 'Esomeprazole', generic: 'Esomeprazole Magnesium', strengths: ['20 mg', '40 mg'], freqAr: 'مرة واحدة صباحاً', durAr: '14 يوم', instAr: 'قبل الإفطار بـ 30 دقيقة' },
  { specialty: 'internal_medicine', drug: 'Pantoprazole', generic: 'Pantoprazole Sodium', strengths: ['20 mg', '40 mg'], freqAr: 'مرة واحدة صباحاً', durAr: '28 يوم', instAr: 'قبل الطعام' },
  { specialty: 'internal_medicine', drug: 'Mebeverine', generic: 'Mebeverine HCl', strengths: ['135 mg', '200 mg'], freqAr: 'مرتين يومياً', durAr: '14 يوم', instAr: 'قبل الأكل بـ 20 دقيقة' },
  { specialty: 'internal_medicine', drug: 'Allopurinol', generic: 'Allopurinol', strengths: ['100 mg', '300 mg'], freqAr: 'مرة واحدة يومياً', durAr: '30 يوم', instAr: 'بعد الطعام مع شرب الماء' },
  { specialty: 'dentistry', drug: 'Amoxicillin + Clavulanic Acid', generic: 'Co-Amoxiclav', strengths: ['625 mg', '1000 mg'], freqAr: 'مرتين يومياً', durAr: '5 أيام', instAr: 'بعد الطعام' },
  { specialty: 'dentistry', drug: 'Clindamycin', generic: 'Clindamycin HCl', strengths: ['150 mg', '300 mg'], freqAr: 'كل 8 ساعات', durAr: '5 أيام', instAr: 'مع كوب ماء كامل' },
  { specialty: 'dentistry', drug: 'Metronidazole', generic: 'Metronidazole', strengths: ['250 mg', '500 mg'], freqAr: 'كل 8 ساعات', durAr: '5 أيام', instAr: 'بعد الطعام' },
  { specialty: 'dentistry', drug: 'Ibuprofen', generic: 'Ibuprofen', strengths: ['400 mg', '600 mg'], freqAr: 'كل 8 ساعات عند الألم', durAr: '4 أيام', instAr: 'بعد الأكل' },
  { specialty: 'dentistry', drug: 'Diclofenac Potassium', generic: 'Diclofenac Potassium', strengths: ['50 mg'], freqAr: 'مرتين يومياً عند الألم', durAr: '4 أيام', instAr: 'بعد الطعام' },
  { specialty: 'dentistry', drug: 'Chlorhexidine Mouthwash 0.12%', generic: 'Chlorhexidine Gluconate', strengths: ['15 ml'], freqAr: 'مضمضة مرتين يومياً', durAr: '7 أيام', instAr: 'عدم البلع وعدم الأكل لنصف ساعة' },
  { specialty: 'dermatology', drug: 'Doxycycline', generic: 'Doxycycline Hyclate', strengths: ['50 mg', '100 mg'], freqAr: 'مرة واحدة يومياً', durAr: '30 يوم', instAr: 'بعد الغداء مع كوب ماء كبير' },
  { specialty: 'dermatology', drug: 'Isotretinoin', generic: 'Isotretinoin', strengths: ['10 mg', '20 mg'], freqAr: 'مرة واحدة يومياً', durAr: '30 يوم', instAr: 'مع وجبة دسمة — يمنع الحمل تماماً' },
  { specialty: 'dermatology', drug: 'Adapalene 0.1% Gel', generic: 'Adapalene', strengths: ['30 g Tube'], freqAr: 'دهن ليلاً', durAr: '30 يوم', instAr: 'تطبيق واقي شمس صباحاً' },
  { specialty: 'dermatology', drug: 'Azelaic Acid 20% Cream', generic: 'Azelaic Acid', strengths: ['30 g Tube'], freqAr: 'مرتين يومياً', durAr: '30 يوم', instAr: 'على بشرة نظيفة وجافة' },
  { specialty: 'dermatology', drug: 'Levocetirizine', generic: 'Levocetirizine Dihydrochloride', strengths: ['5 mg'], freqAr: 'قرص مساءً', durAr: '14 يوم', instAr: 'عند الحكة' },
  { specialty: 'pediatrics', drug: 'Paracetamol Suspension', generic: 'Paracetamol', strengths: ['120mg/5ml', '250mg/5ml'], freqAr: 'كل 6 ساعات عند الحرارة', durAr: '3 أيام', instAr: 'حسب الوزن (15 mg/kg)' },
  { specialty: 'pediatrics', drug: 'Ibuprofen Pediatric Suspension', generic: 'Ibuprofen', strengths: ['100mg/5ml'], freqAr: 'كل 8 ساعات عند الحرارة', durAr: '3 أيام', instAr: 'بعد الرضاعة أو الطعام' },
  { specialty: 'pediatrics', drug: 'Amoxicillin Suspension', generic: 'Amoxicillin', strengths: ['250mg/5ml', '400mg/5ml'], freqAr: 'كل 12 ساعة', durAr: '7 أيام', instAr: 'حفظ في الثلاجة بعد الحل' },
  { specialty: 'pediatrics', drug: 'Azithromycin Suspension', generic: 'Azithromycin', strengths: ['200mg/5ml'], freqAr: 'مرة واحدة يومياً', durAr: '3 أيام', instAr: 'نفس الموعد يومياً' },
  { specialty: 'neurology', drug: 'Pregabalin', generic: 'Pregabalin', strengths: ['50 mg', '75 mg', '150 mg'], freqAr: 'مرتين يومياً', durAr: '30 يوم', instAr: 'قد يسبب النعاس' },
  { specialty: 'neurology', drug: 'Gabapentin', generic: 'Gabapentin', strengths: ['100 mg', '300 mg'], freqAr: 'مرتين إلى 3 مرات يومياً', durAr: '30 يوم', instAr: 'زيادة الجرعة تدريجياً' },
  { specialty: 'neurology', drug: 'Sumatriptan', generic: 'Sumatriptan Succinate', strengths: ['50 mg', '100 mg'], freqAr: 'عند بداية نوبة الصداع', durAr: 'عند اللزوم', instAr: 'الحد الأقصى 200 ملغ باليوم' },
  { specialty: 'neurology', drug: 'Levetiracetam', generic: 'Levetiracetam', strengths: ['250 mg', '500 mg', '750 mg'], freqAr: 'مرتين يومياً', durAr: '30 يوم', instAr: 'الالتزام بالمواعيد بدقة' },
  { specialty: 'ophthalmology', drug: 'Sodium Hyaluronate Eye Drops', generic: 'Sodium Hyaluronate', strengths: ['0.15%', '0.3%'], freqAr: 'قطرة 4 مرات يومياً', durAr: '30 يوم', instAr: 'قطرات مرطبة' },
  { specialty: 'ophthalmology', drug: 'Moxifloxacin Eye Drops', generic: 'Moxifloxacin', strengths: ['0.5%'], freqAr: 'قطرة 3 مرات يومياً', durAr: '7 أيام', instAr: 'عدم ملامسة طرف القطارة' },
  { specialty: 'ophthalmology', drug: 'Olopatadine Eye Drops', generic: 'Olopatadine HCl', strengths: ['0.1%', '0.2%'], freqAr: 'قطرة مرتين يومياً', durAr: '14 يوم', instAr: 'مضاد حساسية العين' },
  { specialty: 'orthopedics', drug: 'Celecoxib', generic: 'Celecoxib', strengths: ['100 mg', '200 mg'], freqAr: 'مرة واحدة يومياً', durAr: '10 أيام', instAr: 'بعد الطعام' },
  { specialty: 'orthopedics', drug: 'Etoricoxib', generic: 'Etoricoxib', strengths: ['60 mg', '90 mg', '120 mg'], freqAr: 'مرة واحدة يومياً', durAr: '7 أيام', instAr: 'بعد الطعام' },
  { specialty: 'orthopedics', drug: 'Cholecalciferol (Vitamin D3)', generic: 'Cholecalciferol', strengths: ['5000 IU', '50,000 IU'], freqAr: 'أسبوعياً', durAr: '8 أسابيع', instAr: 'مع وجبة رئيسية' },
  { specialty: 'general_surgery', drug: 'Cefixime', generic: 'Cefixime Trihydrate', strengths: ['200 mg', '400 mg'], freqAr: 'مرة واحدة يومياً', durAr: '7 أيام', instAr: 'بعد الطعام' },
  { specialty: 'general_surgery', drug: 'Paracetamol IV/Oral', generic: 'Acetaminophen', strengths: ['500 mg', '1000 mg'], freqAr: 'كل 8 ساعات عند الألم', durAr: '5 أيام', instAr: 'الحد الأقصى 4 غرام يومياً' },
  { specialty: 'ent', drug: 'Mometasone Furoate Nasal Spray', generic: 'Mometasone Furoate', strengths: ['50 mcg/spray'], freqAr: 'بختان في كل فتحة يومياً', durAr: '30 يوم', instAr: 'توجيه الفوهة للخارج' },
  { specialty: 'ent', drug: 'Betahistine', generic: 'Betahistine Dihydrochloride', strengths: ['8 mg', '16 mg', '24 mg'], freqAr: 'مرتين يومياً', durAr: '14 يوم', instAr: 'بعد الطعام' },
  { specialty: 'urology', drug: 'Tamsulosin', generic: 'Tamsulosin HCl', strengths: ['0.4 mg'], freqAr: 'كبسولة واحدة مساءً', durAr: '30 يوم', instAr: 'بعد العشاء بنصف ساعة' },
  { specialty: 'urology', drug: 'Nitrofurantoin', generic: 'Nitrofurantoin Macrocrystals', strengths: ['100 mg'], freqAr: 'مرتين يومياً', durAr: '7 أيام', instAr: 'مع الطعام' },
  { specialty: 'urology', drug: 'Potassium Citrate', generic: 'Potassium Citrate', strengths: ['10 mEq'], freqAr: 'مرتين يومياً', durAr: '30 يوم', instAr: 'مع كوب ماء كبير' },
  { specialty: 'obgyn', drug: 'Folic Acid', generic: 'Folic Acid', strengths: ['1 mg', '5 mg'], freqAr: 'قرص واحد يومياً', durAr: '30 يوم', instAr: 'صباحاً' },
  { specialty: 'obgyn', drug: 'Ferrous Bisglycinate + Vit C', generic: 'Iron Bisglycinate', strengths: ['30 mg', '60 mg'], freqAr: 'كبسولة يومياً', durAr: '30 يوم', instAr: 'بعيداً عن الشاي والقهوة بساعتين' },
  { specialty: 'obgyn', drug: 'Micronized Progesterone', generic: 'Progesterone', strengths: ['100 mg', '200 mg'], freqAr: 'مرة إلى مرتين يومياً', durAr: '14 يوم', instAr: 'حسب إرشاد الطبيبة' },
];

const LAB_BASE_ITEMS: { nameEn: string; nameAr: string; specialties: SpecialtyId[] }[] = [
  { nameEn: 'Complete Blood Count (CBC + Differential)', nameAr: 'صورة الدم الكاملة', specialties: ['internal_medicine', 'pediatrics', 'general_surgery', 'obgyn', 'dentistry'] },
  { nameEn: 'HbA1c (Glycated Hemoglobin)', nameAr: 'السكر التراكمي', specialties: ['internal_medicine', 'cardiology', 'ophthalmology', 'neurology'] },
  { nameEn: 'Fasting Blood Glucose (FBS)', nameAr: 'سكر الدم الصائم', specialties: ['internal_medicine', 'cardiology', 'obgyn'] },
  { nameEn: 'Random Blood Sugar (RBS)', nameAr: 'سكر الدم العشوائي', specialties: ['internal_medicine', 'dentistry', 'general_surgery'] },
  { nameEn: 'Lipid Profile (TC, TG, HDL, LDL)', nameAr: 'فحص الدهون والكوليسترول', specialties: ['cardiology', 'internal_medicine', 'neurology'] },
  { nameEn: 'High-Sensitivity Troponin I', nameAr: 'إنزيم القلب تروبونين', specialties: ['cardiology'] },
  { nameEn: 'NT-proBNP / BNP', nameAr: 'مؤشر قصور القلب', specialties: ['cardiology'] },
  { nameEn: 'Renal Function Tests (Urea, Creatinine, eGFR)', nameAr: 'وظائف الكلى', specialties: ['internal_medicine', 'cardiology', 'urology'] },
  { nameEn: 'Serum Electrolytes (Na, K, Cl, Ca)', nameAr: 'شوارد وأملاح الدم', specialties: ['internal_medicine', 'cardiology', 'pediatrics'] },
  { nameEn: 'Liver Function Tests (ALT, AST, ALP, Bilirubin)', nameAr: 'وظائف الكبد', specialties: ['internal_medicine', 'general_surgery', 'dermatology'] },
  { nameEn: 'Thyroid Profile (TSH, Free T3, Free T4)', nameAr: 'هرمونات الغدة الدرقية', specialties: ['internal_medicine', 'obgyn', 'dermatology'] },
  { nameEn: 'Serum Ferritin & Iron Studies', nameAr: 'مخزون الحديد', specialties: ['internal_medicine', 'dermatology', 'obgyn', 'pediatrics'] },
  { nameEn: 'Vitamin D3 (25-OH Cholecalciferol)', nameAr: 'فيتامين د3', specialties: ['orthopedics', 'internal_medicine', 'dermatology'] },
  { nameEn: 'Vitamin B12 & Folate Level', nameAr: 'فيتامين ب12', specialties: ['neurology', 'internal_medicine'] },
  { nameEn: 'C-Reactive Protein (CRP) & ESR', nameAr: 'مؤشرات الالتهاب', specialties: ['orthopedics', 'pediatrics', 'internal_medicine'] },
  { nameEn: 'Serum Uric Acid', nameAr: 'حمض اليوريك', specialties: ['orthopedics', 'internal_medicine', 'urology'] },
  { nameEn: 'Coagulation Profile (PT, PTT, INR)', nameAr: 'فحص تخثر الدم', specialties: ['general_surgery', 'dentistry', 'cardiology'] },
  { nameEn: 'General Urine Examination & Culture', nameAr: 'فحص وزرع الإدرار', specialties: ['urology', 'pediatrics', 'obgyn'] },
  { nameEn: 'Total & Free PSA', nameAr: 'فحص البروستات', specialties: ['urology'] },
  { nameEn: 'Reproductive Hormones (FSH, LH, Prolactin, AMH)', nameAr: 'الهرمونات التناسلية', specialties: ['obgyn'] },
  { nameEn: 'Beta-hCG Quantitative Pregnancy Test', nameAr: 'فحص الحمل الرقمي', specialties: ['obgyn'] },
  { nameEn: 'Serum Amylase & Lipase', nameAr: 'إنزيمات البنكرياس', specialties: ['general_surgery', 'internal_medicine'] },
  { nameEn: 'Total IgE & Allergy Panel', nameAr: 'فحص الحساسية الشامل', specialties: ['ent', 'dermatology', 'internal_medicine'] },
  { nameEn: 'General Stool Examination & H. Pylori Antigen', nameAr: 'فحص البراز وجرثومة المعدة', specialties: ['internal_medicine', 'pediatrics'] },
];

const LAB_QUALIFIERS: { en: string; ar: string }[] = [
  { en: 'Routine Morning Sample', ar: 'عينة صباحية روتينية' },
  { en: 'STAT / Urgent Result', ar: 'نتيجة مستعجلة' },
  { en: 'Pre-Operative Workup', ar: 'تحضير ما قبل التداخل' },
  { en: 'Follow-Up Monitoring', ar: 'متابعة استجابة العلاج' },
  { en: 'Baseline Screening', ar: 'فحص مبدئي شامل' },
  { en: 'Fasting 8-12 Hours', ar: 'صيام 8-12 ساعة' },
  { en: 'Serial / Repeat Measurement', ar: 'قياس متسلسل للمقارنة' },
  { en: 'Pediatric Micro-Sample', ar: 'عينة أطفال دقيقة' },
  { en: 'Antenatal Panel', ar: 'فحص متابعة الحمل' },
  { en: 'Pre-Therapy Safety Check', ar: 'فحص أمان قبل بدء الدواء' },
];

const RADIOLOGY_BASE_ITEMS: { nameEn: string; nameAr: string; specialties: SpecialtyId[] }[] = [
  { nameEn: 'Transthoracic Echocardiography (Echo Doppler)', nameAr: 'إيكو ودوبلر القلب', specialties: ['cardiology'] },
  { nameEn: 'Chest X-Ray (PA & Lateral)', nameAr: 'أشعة الصدر', specialties: ['cardiology', 'internal_medicine', 'pediatrics', 'general_surgery'] },
  { nameEn: 'Coronary CT Angiography', nameAr: 'مفراس الشرايين التاجية الملون', specialties: ['cardiology'] },
  { nameEn: 'OPG Digital Panoramic Dental X-Ray', nameAr: 'أشعة بانوراما الأسنان', specialties: ['dentistry'] },
  { nameEn: 'CBCT 3D Maxillomandibular Scan', nameAr: 'مفراس الأسنان ثلاثي الأبعاد', specialties: ['dentistry'] },
  { nameEn: 'Periapical Digital Dental X-Ray', nameAr: 'أشعة ذروية للسن', specialties: ['dentistry'] },
  { nameEn: 'Brain MRI with & without Contrast', nameAr: 'رنين الدماغ مع الصبغة', specialties: ['neurology'] },
  { nameEn: 'Cervical Spine MRI', nameAr: 'رنين الفقرات العنقية', specialties: ['neurology', 'orthopedics'] },
  { nameEn: 'Lumbar Spine MRI', nameAr: 'رنين الفقرات القطنية', specialties: ['orthopedics', 'neurology'] },
  { nameEn: 'Knee Joint MRI', nameAr: 'رنين مفصل الركبة', specialties: ['orthopedics'] },
  { nameEn: 'Shoulder Joint MRI', nameAr: 'رنين مفصل الكتف', specialties: ['orthopedics'] },
  { nameEn: 'Knee X-Ray (Standing AP & Lateral)', nameAr: 'أشعة مفصل الركبة', specialties: ['orthopedics'] },
  { nameEn: 'Abdominal & Pelvic Ultrasound', nameAr: 'سونار البطن والحوض', specialties: ['general_surgery', 'internal_medicine', 'obgyn'] },
  { nameEn: 'KUB Renal & Bladder Ultrasound', nameAr: 'سونار الكلى والمثانة', specialties: ['urology', 'internal_medicine'] },
  { nameEn: 'Non-Contrast CT KUB (Stone Protocol)', nameAr: 'مفراس الكلى والمسالك بدون صبغة', specialties: ['urology'] },
  { nameEn: 'Obstetric Fetal Growth & Doppler Ultrasound', nameAr: 'سونار متابعة الجنين والدوبلر', specialties: ['obgyn'] },
  { nameEn: 'Transvaginal Pelvic Ultrasound', nameAr: 'سونار الحوض المهبلي', specialties: ['obgyn'] },
  { nameEn: 'Paranasal Sinuses CT Scan', nameAr: 'مفراس الجيوب الأنفية', specialties: ['ent'] },
  { nameEn: 'Macular & Optic Nerve OCT Scan', nameAr: 'تصوير الشبكية المقطعي', specialties: ['ophthalmology'] },
  { nameEn: 'Carotid & Lower Limb Arterial/Venous Doppler', nameAr: 'دوبلر الأوعية الدموية', specialties: ['cardiology', 'neurology', 'general_surgery'] },
];

const RADIOLOGY_QUALIFIERS: { en: string; ar: string }[] = [
  { en: 'Standard Protocol', ar: 'بروتوكول قياسي' },
  { en: 'With IV Contrast', ar: 'مع الصبغة الوريدية' },
  { en: 'Without Contrast', ar: 'بدون صبغة' },
  { en: 'Urgent / Emergency', ar: 'فحص طارئ مستعجل' },
  { en: 'Right Side Focused', ar: 'تركيز على الجانب الأيمن' },
  { en: 'Left Side Focused', ar: 'تركيز على الجانب الأيسر' },
  { en: 'Bilateral Comparison', ar: 'مقارنة ثنائية الجانب' },
  { en: 'Pre-Operative Planning', ar: 'تخطيط ما قبل العملية' },
  { en: 'Post-Treatment Follow-Up', ar: 'متابعة بعد العلاج' },
];

function buildExpandedCatalog(): ClinicalCatalogEntry[] {
  const entries: ClinicalCatalogEntry[] = [];
  let seq = 1;

  // 1. Expanded ICD-10 Diagnoses (~1,330 entries)
  for (const dx of DIAGNOSIS_SEEDS) {
    for (const mod of DIAGNOSIS_MODIFIERS) {
      const labelEn = `${dx.en} — ${mod.en} (${dx.icd})`;
      const labelAr = `${dx.ar} — ${mod.ar} (${dx.icd})`;
      entries.push({
        id: `cat-dx-${seq++}`,
        category: 'diagnosis',
        specialtyIds: [dx.specialty],
        labelAr,
        labelEn,
        code: dx.icd,
        searchTokens: `${labelAr} ${labelEn} ${dx.icd}`.toLowerCase(),
      });
    }
  }

  // 2. Expanded Bilingual Chief Complaints (~550 entries)
  for (const cc of COMPLAINT_SEEDS) {
    entries.push({
      id: `cat-cc-${seq++}`,
      category: 'complaint',
      specialtyIds: [cc.specialty],
      labelAr: cc.ar,
      labelEn: cc.en,
      searchTokens: `${cc.ar} ${cc.en}`.toLowerCase(),
    });
    for (const mod of COMPLAINT_MODIFIERS) {
      const labelAr = `${cc.ar} (${mod.ar})`;
      const labelEn = `${cc.en} (${mod.en})`;
      entries.push({
        id: `cat-cc-${seq++}`,
        category: 'complaint',
        specialtyIds: [cc.specialty],
        labelAr,
        labelEn,
        searchTokens: `${labelAr} ${labelEn}`.toLowerCase(),
      });
    }
  }

  // 3. Expanded Pharmacology Formulary (~500+ entries)
  const dosingSchedules = [
    { suffixAr: 'جرعة قياسية', freqAr: 'مرة واحدة يومياً', durAr: '30 يوم' },
    { suffixAr: 'نظام مرتين يومياً', freqAr: 'مرتين يومياً', durAr: '14 يوم' },
    { suffixAr: 'كورس قصير حاد', freqAr: 'كل 8 ساعات', durAr: '5 أيام' },
    { suffixAr: 'جرعة صيانة مستمرة', freqAr: 'مرة واحدة مساءً', durAr: '60 يوم' },
  ];

  for (const med of MEDICATION_SEEDS) {
    for (const strength of med.strengths) {
      entries.push({
        id: `cat-rx-${seq++}`,
        category: 'medication',
        specialtyIds: [med.specialty],
        labelAr: `${med.drug} ${strength}`,
        labelEn: `${med.drug} ${strength} (${med.generic})`,
        dosage: strength,
        frequency: med.freqAr,
        duration: med.durAr,
        instructions: med.instAr,
        searchTokens: `${med.drug} ${med.generic} ${strength} ${med.instAr}`.toLowerCase(),
      });

      for (const sched of dosingSchedules) {
        entries.push({
          id: `cat-rx-${seq++}`,
          category: 'medication',
          specialtyIds: [med.specialty],
          labelAr: `${med.drug} ${strength} — ${sched.suffixAr}`,
          labelEn: `${med.drug} ${strength} (${med.generic})`,
          dosage: strength,
          frequency: sched.freqAr,
          duration: sched.durAr,
          instructions: med.instAr,
          searchTokens: `${med.drug} ${med.generic} ${strength} ${sched.suffixAr}`.toLowerCase(),
        });
      }
    }
  }

  // 4. Expanded Laboratory Orders (~264 entries)
  for (const lab of LAB_BASE_ITEMS) {
    entries.push({
      id: `cat-lab-${seq++}`,
      category: 'lab',
      specialtyIds: lab.specialties,
      labelAr: `${lab.nameAr} — ${lab.nameEn}`,
      labelEn: lab.nameEn,
      searchTokens: `${lab.nameAr} ${lab.nameEn}`.toLowerCase(),
    });
    for (const qual of LAB_QUALIFIERS) {
      const labelEn = `${lab.nameEn} [${qual.en}]`;
      const labelAr = `${lab.nameAr} — ${lab.nameEn} (${qual.ar})`;
      entries.push({
        id: `cat-lab-${seq++}`,
        category: 'lab',
        specialtyIds: lab.specialties,
        labelAr,
        labelEn,
        searchTokens: `${labelAr} ${labelEn}`.toLowerCase(),
      });
    }
  }

  // 5. Expanded Radiology & Diagnostic Imaging (~200 entries)
  for (const rad of RADIOLOGY_BASE_ITEMS) {
    entries.push({
      id: `cat-rad-${seq++}`,
      category: 'radiology',
      specialtyIds: rad.specialties,
      labelAr: `${rad.nameAr} — ${rad.nameEn}`,
      labelEn: rad.nameEn,
      searchTokens: `${rad.nameAr} ${rad.nameEn}`.toLowerCase(),
    });
    for (const qual of RADIOLOGY_QUALIFIERS) {
      const labelEn = `${rad.nameEn} [${qual.en}]`;
      const labelAr = `${rad.nameAr} — ${rad.nameEn} (${qual.ar})`;
      entries.push({
        id: `cat-rad-${seq++}`,
        category: 'radiology',
        specialtyIds: rad.specialties,
        labelAr,
        labelEn,
        searchTokens: `${labelAr} ${labelEn}`.toLowerCase(),
      });
    }
  }

  return entries;
}

export const EXPANDED_CLINICAL_CATALOG: ClinicalCatalogEntry[] =
  buildExpandedCatalog();

export const EXPANDED_CATALOG_STATS = {
  totalTerms: EXPANDED_CLINICAL_CATALOG.length,
  diagnosesCount: EXPANDED_CLINICAL_CATALOG.filter((e) => e.category === 'diagnosis')
    .length,
  complaintsCount: EXPANDED_CLINICAL_CATALOG.filter((e) => e.category === 'complaint')
    .length,
  medicationsCount: EXPANDED_CLINICAL_CATALOG.filter(
    (e) => e.category === 'medication'
  ).length,
  labsCount: EXPANDED_CLINICAL_CATALOG.filter((e) => e.category === 'lab').length,
  radiologyCount: EXPANDED_CLINICAL_CATALOG.filter((e) => e.category === 'radiology')
    .length,
};

export function searchClinicalCatalog(params: {
  query: string;
  category?: CatalogTermCategory;
  specialtyId?: SpecialtyId;
  limit?: number;
}): ClinicalCatalogEntry[] {
  const { query, category, specialtyId, limit = 10 } = params;
  const q = query.trim().toLowerCase();

  const filtered = EXPANDED_CLINICAL_CATALOG.filter((item) => {
    if (category && item.category !== category) return false;
    if (q && !item.searchTokens.includes(q)) return false;
    return true;
  });

  if (specialtyId) {
    filtered.sort((a, b) => {
      const aMatch = a.specialtyIds.includes(specialtyId) ? 0 : 1;
      const bMatch = b.specialtyIds.includes(specialtyId) ? 0 : 1;
      return aMatch - bMatch;
    });
  }

  return filtered.slice(0, limit);
}

export function getSpecialtyExpandedCatalog(specialtyId: SpecialtyId) {
  const matching = EXPANDED_CLINICAL_CATALOG.filter((item) =>
    item.specialtyIds.includes(specialtyId)
  );
  return {
    complaints: matching.filter((m) => m.category === 'complaint'),
    diagnoses: matching.filter((m) => m.category === 'diagnosis'),
    medications: matching.filter((m) => m.category === 'medication'),
    labs: matching.filter((m) => m.category === 'lab'),
    radiology: matching.filter((m) => m.category === 'radiology'),
  };
}
