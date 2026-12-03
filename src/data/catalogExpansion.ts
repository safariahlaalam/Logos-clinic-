// Dynamic type-ahead catalog expansion (thousands of suggestions, generated lazily).
// Called from getSpecialtySuggestions() in '@/data/specialties' only when the user has typed 2+ chars.
import type { AutocompleteItem, ClinicalFieldKey } from '@/types/logos';

type Sym = [string, string]; // [arabic, english]
type Dx = [string, string]; // [diagnosis, ICD-10]
interface Base { sym: Sym[]; signs: string[]; dx: Dx[]; procs: Sym[]; }

const DURATIONS = ['منذ يوم', 'منذ يومين', 'منذ 3 أيام', 'منذ أسبوع', 'منذ أسبوعين', 'منذ شهر', 'منذ 3 أشهر', 'منذ 6 أشهر', 'منذ سنة'];
const SEVERITIES = ['خفيف', 'متوسط', 'شديد'];
const HPI_MODS = [
  'بدأ فجأة', 'بدأ تدريجياً', 'يزداد مع الجهد', 'يتحسن بالراحة', 'مصحوب بحمى', 'بدون أعراض مرافقة',
  'متقطع', 'مستمر', 'يتكرر عدة مرات يومياً', 'أسوأ في الصباح', 'أسوأ في الليل', 'لا يستجيب للمسكنات',
  'سبقته إصابة', 'مع قصة عائلية مشابهة', 'تحسن جزئياً بعد العلاج السابق',
];
const SIGN_QUALS = ['خفيف / mild', 'متوسط / moderate', 'واضح / marked', 'ثنائي الجانب / bilateral', 'أيمن / right', 'أيسر / left', 'غير موجود / absent'];
const DX_QUALS = ['', 'Acute ', 'Chronic ', 'Suspected ', 'Uncontrolled ', 'Newly diagnosed ', 'Recurrent ', 'With complications — '];

const BASES: Record<string, Base> = {
  internal_medicine: {
    sym: [['ألم صدر', 'chest pain'], ['ضيق نفس', 'dyspnea'], ['سعال', 'cough'], ['حمى', 'fever'], ['إعياء عام', 'fatigue'], ['فقدان وزن', 'weight loss'], ['دوخة', 'dizziness'], ['ألم بطن', 'abdominal pain'], ['غثيان وتقيؤ', 'nausea and vomiting'], ['إسهال', 'diarrhea'], ['إمساك', 'constipation'], ['تورم الساقين', 'leg swelling'], ['عطش وكثرة تبول', 'polydipsia and polyuria'], ['صداع', 'headache'], ['خفقان', 'palpitation'], ['ألم مفاصل', 'arthralgia'], ['اصفرار العينين', 'jaundice'], ['حرقة فؤاد', 'heartburn']],
    signs: ['Pallor', 'Jaundice', 'Cyanosis', 'Pedal edema', 'Raised JVP', 'Hepatomegaly', 'Splenomegaly', 'Lymphadenopathy', 'Wheeze on auscultation', 'Basal crepitations', 'Murmur', 'Abdominal tenderness', 'Ascites', 'Clubbing', 'Dehydration'],
    dx: [['Essential hypertension', 'I10'], ['Type 2 diabetes mellitus', 'E11.9'], ['Hyperlipidemia', 'E78.5'], ['Iron deficiency anemia', 'D50.9'], ['Gastro-esophageal reflux disease', 'K21.9'], ['Community-acquired pneumonia', 'J18.9'], ['Urinary tract infection', 'N39.0'], ['Hypothyroidism', 'E03.9'], ['Chronic kidney disease', 'N18.9'], ['Heart failure', 'I50.9'], ['Acute gastroenteritis', 'A09'], ['Fatty liver disease', 'K76.0'], ['Obesity', 'E66.9'], ['Vitamin D deficiency', 'E55.9']],
    procs: [['قياس السكر العشوائي', 'Random blood glucose'], ['تخطيط قلب ECG', 'ECG 12-lead'], ['بخاخ موسّع للقصبات (نيبولايزر)', 'Nebulization'], ['حقن وريدي', 'IV injection'], ['محلول وريدي', 'IV fluids infusion'], ['قسطرة بولية', 'Urinary catheterization'], ['سحب عينة دم', 'Venepuncture']],
  },
  cardiology: {
    sym: [['ألم صدر ضاغط', 'pressure-like chest pain'], ['ضيق نفس جهدي', 'exertional dyspnea'], ['خفقان', 'palpitations'], ['إغماء', 'syncope'], ['تورم القدمين', 'ankle swelling'], ['ضيق نفس ليلي', 'PND'], ['دوخة', 'dizziness'], ['تعب مع المجهود', 'exercise intolerance'], ['ألم ساق مع المشي', 'claudication']],
    signs: ['S3 gallop', 'Systolic murmur', 'Diastolic murmur', 'Irregularly irregular pulse', 'Raised JVP', 'Pedal edema', 'Bibasal crepitations', 'Displaced apex beat', 'Carotid bruit', 'Weak peripheral pulses'],
    dx: [['Hypertension', 'I10'], ['Stable angina', 'I20.8'], ['Coronary artery disease', 'I25.10'], ['Atrial fibrillation', 'I48.91'], ['Heart failure', 'I50.9'], ['Hyperlipidemia', 'E78.5'], ['Mitral regurgitation', 'I34.0'], ['Aortic stenosis', 'I35.0'], ['Supraventricular tachycardia', 'I47.1'], ['Peripheral arterial disease', 'I73.9']],
    procs: [['تخطيط قلب ECG', 'ECG 12-lead'], ['إيكو قلب', 'Echocardiography'], ['اختبار جهد', 'Treadmill stress test'], ['هولتر 24 ساعة', 'Holter monitoring 24h'], ['هولتر ضغط', 'Ambulatory BP monitoring'], ['دوبلر الشرايين', 'Arterial duplex']],
  },
  dentistry: {
    sym: [['ألم سن', 'toothache'], ['حساسية الأسنان', 'tooth sensitivity'], ['نزف لثة', 'gum bleeding'], ['تورم الوجه', 'facial swelling'], ['رائحة فم كريهة', 'halitosis'], ['كسر سن', 'tooth fracture'], ['ألم مفصل الفك', 'TMJ pain'], ['تخلخل سن', 'tooth mobility'], ['ألم عند المضغ', 'pain on chewing']],
    signs: ['Carious lesion', 'Gingival inflammation', 'Calculus deposits', 'Percussion tenderness', 'Periapical abscess', 'Tooth mobility grade II', 'Pericoronitis', 'Gingival recession', 'Fractured cusp', 'Trismus'],
    dx: [['Dental caries', 'K02.9'], ['Reversible pulpitis', 'K04.01'], ['Irreversible pulpitis', 'K04.02'], ['Periapical abscess', 'K04.7'], ['Gingivitis', 'K05.1'], ['Chronic periodontitis', 'K05.3'], ['Impacted third molar', 'K01.1'], ['Dentofacial anomaly (malocclusion)', 'K07.6'], ['Bruxism', 'F45.8']],
    procs: [['حشوة تجميلية', 'Composite filling'], ['علاج عصب', 'Root canal treatment'], ['قلع سن', 'Tooth extraction'], ['قلع جراحي', 'Surgical extraction'], ['تنظيف وإزالة جير', 'Scaling and polishing'], ['تلبيس تاج', 'Crown placement'], ['تبييض أسنان', 'Teeth whitening'], ['زراعة سن', 'Dental implant'], ['سد شقوق وقائي', 'Fissure sealant'], ['تقويم أسنان', 'Orthodontic adjustment']],
  },
  pediatrics: {
    sym: [['حمى', 'fever'], ['سعال', 'cough'], ['إسهال', 'diarrhea'], ['تقيؤ', 'vomiting'], ['طفح جلدي', 'rash'], ['رفض الرضاعة', 'feeding refusal'], ['بكاء مستمر', 'persistent crying'], ['احتقان أنف', 'nasal congestion'], ['ألم أذن', 'earache'], ['تأخر الكلام', 'speech delay'], ['صفير بالصدر', 'wheeze']],
    signs: ['Febrile', 'Dehydration mild', 'Dehydration moderate', 'Tonsillar exudate', 'Red tympanic membrane', 'Subcostal recession', 'Wheeze', 'Maculopapular rash', 'Sunken fontanelle', 'Cervical lymphadenopathy'],
    dx: [['Acute otitis media', 'H66.9'], ['Acute tonsillopharyngitis', 'J03.9'], ['Bronchiolitis', 'J21.9'], ['Acute gastroenteritis', 'A09'], ['Viral upper respiratory infection', 'J06.9'], ['Bronchial asthma', 'J45.909'], ['Neonatal jaundice', 'P59.9'], ['Iron deficiency anemia', 'D50.9'], ['Atopic dermatitis', 'L20.9'], ['Urinary tract infection', 'N39.0']],
    procs: [['قياس النمو ومنحنيات النمو', 'Growth chart assessment'], ['تطعيم', 'Immunization'], ['نيبولايزر', 'Nebulization'], ['محلول إرواء فموي', 'Oral rehydration therapy'], ['فحص النمو والتطور', 'Developmental screening']],
  },
  dermatology: {
    sym: [['حكة', 'itching'], ['طفح جلدي', 'rash'], ['حب الشباب', 'acne'], ['تساقط شعر', 'hair loss'], ['بقع بيضاء', 'white patches'], ['فرط تصبغ', 'hyperpigmentation'], ['قشور', 'scaling'], ['فقاعات', 'blisters'], ['تقرحات جلدية', 'skin ulcers'], ['تعرق مفرط', 'hyperhidrosis']],
    signs: ['Erythematous papules', 'Comedones', 'Silvery scales', 'Excoriations', 'Lichenification', 'Wheals', 'Vesicles', 'Hypopigmented macules', 'Nail pitting', 'Alopecia patch'],
    dx: [['Acne vulgaris', 'L70.0'], ['Atopic dermatitis', 'L20.9'], ['Psoriasis', 'L40.9'], ['Urticaria', 'L50.9'], ['Tinea corporis', 'B35.4'], ['Seborrheic dermatitis', 'L21.9'], ['Alopecia areata', 'L63.9'], ['Vitiligo', 'L80'], ['Melasma', 'L81.1'], ['Warts (viral)', 'B07.9'], ['Contact dermatitis', 'L25.9']],
    procs: [['كي بالنيتروجين', 'Cryotherapy'], ['خزعة جلدية', 'Skin punch biopsy'], ['تقشير كيميائي', 'Chemical peel'], ['ليزر', 'Laser treatment'], ['ميزوثيرابي', 'Mesotherapy'], ['حقن موضعي', 'Intralesional injection'], ['كي كهربائي', 'Electrocautery']],
  },
  plastic_surgery: {
    sym: [['ندبة', 'scar'], ['حرق', 'burn'], ['جرح', 'laceration'], ['ترهل جلد', 'skin laxity'], ['تشوه الأنف', 'nasal deformity'], ['كبر الثدي', 'macromastia'], ['دهون موضعية', 'localized fat'], ['تشوه ولادي', 'congenital anomaly']],
    signs: ['Hypertrophic scar', 'Keloid', 'Wound dehiscence', 'Partial thickness burn', 'Skin laxity', 'Facial asymmetry', 'Nasal septal deviation', 'Ptosis'],
    dx: [['Keloid', 'L91.0'], ['Hypertrophic scar', 'L91.0'], ['Burn, partial thickness', 'T30.0'], ['Chronic wound', 'L98.4'], ['Cleft lip', 'Q36.9'], ['Gynecomastia', 'N62']],
    procs: [['تجميل أنف', 'Rhinoplasty'], ['شد وجه', 'Facelift'], ['شفط دهون', 'Liposuction'], ['شد بطن', 'Abdominoplasty'], ['حقن بوتوكس', 'Botulinum toxin injection'], ['حقن فيلر', 'Dermal filler'], ['تصحيح ندبة', 'Scar revision'], ['ترقيع جلدي', 'Skin graft']],
  },
  obgyn: {
    sym: [['تأخر الدورة', 'missed period'], ['نزف مهبلي', 'vaginal bleeding'], ['ألم حوض', 'pelvic pain'], ['إفرازات مهبلية', 'vaginal discharge'], ['ألم الدورة', 'dysmenorrhea'], ['غثيان الحمل', 'morning sickness'], ['عقم', 'infertility'], ['دورة غزيرة', 'menorrhagia'], ['انقطاع الطمث', 'amenorrhea'], ['ألم أثناء الجماع', 'dyspareunia']],
    signs: ['Gravid uterus', 'Fundal height consistent with dates', 'Fetal heart sound positive', 'Cervical os closed', 'Adnexal tenderness', 'Vaginal discharge', 'Uterine enlargement', 'Breast lump'],
    dx: [['Intrauterine pregnancy', 'Z34.90'], ['Threatened abortion', 'O20.0'], ['Vaginitis', 'N76.0'], ['Uterine fibroids', 'D25.9'], ['Ovarian cyst', 'N83.20'], ['Polycystic ovary syndrome', 'E28.2'], ['Dysmenorrhea', 'N94.6'], ['Abnormal uterine bleeding', 'N92.1'], ['Female infertility', 'N97.9'], ['Gestational diabetes', 'O24.419']],
    procs: [['سونار حمل', 'Obstetric ultrasound'], ['سونار حوض', 'Pelvic ultrasound'], ['مسحة عنق الرحم', 'Pap smear'], ['وضع لولب', 'IUD insertion'], ['مراقبة نبض الجنين', 'Non-stress test'], ['فحص مهبلي', 'Vaginal examination']],
  },
  ophthalmology: {
    sym: [['ضعف نظر', 'blurred vision'], ['احمرار العين', 'red eye'], ['ألم عين', 'eye pain'], ['دمع مستمر', 'epiphora'], ['حكة العين', 'ocular itching'], ['رؤية ذباب طائر', 'floaters'], ['وميض ضوئي', 'photopsia'], ['ازدواج الرؤية', 'diplopia'], ['حساسية للضوء', 'photophobia']],
    signs: ['Conjunctival injection', 'Corneal opacity', 'Lens opacity', 'Raised IOP', 'Cup-disc ratio increased', 'Pupil reaction sluggish', 'Hyphema', 'Chemosis'],
    dx: [['Allergic conjunctivitis', 'H10.10'], ['Bacterial conjunctivitis', 'H10.9'], ['Cataract', 'H26.9'], ['Primary open-angle glaucoma', 'H40.10'], ['Myopia', 'H52.10'], ['Dry eye syndrome', 'H04.12'], ['Diabetic retinopathy', 'E11.319'], ['Blepharitis', 'H01.00'], ['Chalazion', 'H00.10']],
    procs: [['قياس ضغط العين', 'Tonometry'], ['فحص قاع العين', 'Fundoscopy'], ['فحص مصباح شقي', 'Slit lamp examination'], ['قياس النظر', 'Refraction'], ['OCT شبكية', 'Retinal OCT'], ['إزالة جسم غريب من القرنية', 'Corneal foreign body removal']],
  },
  orthopedics: {
    sym: [['ألم ركبة', 'knee pain'], ['ألم أسفل الظهر', 'low back pain'], ['ألم كتف', 'shoulder pain'], ['ألم رقبة', 'neck pain'], ['تورم مفصل', 'joint swelling'], ['كسر', 'fracture'], ['التواء كاحل', 'ankle sprain'], ['تنميل اليد', 'hand numbness'], ['ألم كعب', 'heel pain'], ['تيبس صباحي', 'morning stiffness']],
    signs: ['Joint effusion', 'Crepitus', 'Limited range of motion', 'Positive Lachman test', 'Positive McMurray test', 'Positive Phalen test', 'Muscle spasm', 'Positive SLR', 'Local tenderness', 'Deformity'],
    dx: [['Knee osteoarthritis', 'M17.9'], ['Low back pain', 'M54.5'], ['Lumbar disc prolapse', 'M51.26'], ['Rotator cuff tendinopathy', 'M75.10'], ['Carpal tunnel syndrome', 'G56.00'], ['Plantar fasciitis', 'M72.2'], ['Ankle sprain', 'S93.40'], ['Cervical spondylosis', 'M47.812'], ['Distal radius fracture', 'S52.50']],
    procs: [['جبيرة جبس', 'Cast application'], ['حقن مفصل', 'Intra-articular injection'], ['شفط مفصل', 'Joint aspiration'], ['ضمادة ضاغطة', 'Compression bandage'], ['علاج طبيعي', 'Physiotherapy session'], ['أشعة سينية', 'X-ray']],
  },
  neurology: {
    sym: [['صداع', 'headache'], ['دوار', 'vertigo'], ['تنميل', 'paresthesia'], ['ضعف طرف', 'limb weakness'], ['نوبات تشنج', 'seizures'], ['رعشة', 'tremor'], ['اضطراب الكلام', 'speech disturbance'], ['فقدان ذاكرة', 'memory loss'], ['اضطراب نوم', 'sleep disturbance'], ['إغماء', 'syncope']],
    signs: ['Hemiparesis', 'Hyperreflexia', 'Hyporeflexia', 'Babinski positive', 'Nystagmus', 'Facial droop', 'Ataxic gait', 'Neck stiffness', 'Sensory loss glove-stocking', 'Resting tremor'],
    dx: [['Migraine', 'G43.909'], ['Tension-type headache', 'G44.209'], ['Epilepsy', 'G40.909'], ['Ischemic stroke', 'I63.9'], ['Parkinson disease', 'G20'], ['Peripheral neuropathy', 'G62.9'], ['Benign positional vertigo', 'H81.10'], ['Bell palsy', 'G51.0'], ['Dementia', 'F03.90']],
    procs: [['فحص عصبي شامل', 'Full neurological exam'], ['تخطيط دماغ EEG', 'EEG'], ['تخطيط عضلات EMG/NCS', 'EMG / nerve conduction study'], ['حقن بوتوكس للصداع', 'Botulinum toxin for migraine'], ['MRI دماغ', 'MRI brain']],
  },
  general_surgery: {
    sym: [['ألم بطن', 'abdominal pain'], ['كتلة', 'lump'], ['فتق', 'hernia'], ['نزف شرجي', 'rectal bleeding'], ['ألم شرجي', 'anal pain'], ['تورم الخصية', 'testicular swelling'], ['خراج', 'abscess'], ['يرقان', 'jaundice'], ['جرح غير ملتئم', 'non-healing wound']],
    signs: ['Right iliac fossa tenderness', 'Rebound tenderness', 'Guarding', 'Reducible inguinal hernia', 'Murphy sign positive', 'Fluctuant swelling', 'Perianal fissure', 'Thrombosed hemorrhoid', 'Palpable lump'],
    dx: [['Acute appendicitis', 'K35.80'], ['Inguinal hernia', 'K40.90'], ['Cholelithiasis', 'K80.20'], ['Hemorrhoids', 'K64.9'], ['Anal fissure', 'K60.2'], ['Skin abscess', 'L02.91'], ['Lipoma', 'D17.9'], ['Pilonidal sinus', 'L05.91'], ['Varicose veins', 'I83.90']],
    procs: [['شق وتفريغ خراج', 'Incision and drainage'], ['خياطة جرح', 'Wound suturing'], ['تنظيف وتضميد جرح', 'Wound dressing'], ['استئصال شحمة', 'Lipoma excision'], ['إزالة غرز', 'Suture removal'], ['خزعة', 'Biopsy']],
  },
  ent: {
    sym: [['ألم حلق', 'sore throat'], ['احتقان أنف', 'nasal obstruction'], ['ألم أذن', 'otalgia'], ['طنين', 'tinnitus'], ['ضعف سمع', 'hearing loss'], ['دوخة', 'vertigo'], ['نزف أنف', 'epistaxis'], ['بحة صوت', 'hoarseness'], ['شخير', 'snoring'], ['سيلان أنف', 'rhinorrhea']],
    signs: ['Pharyngeal congestion', 'Tonsillar enlargement', 'Red bulging tympanic membrane', 'Wax impaction', 'Deviated nasal septum', 'Turbinate hypertrophy', 'Sinus tenderness', 'Cervical lymph nodes', 'Nasal polyp'],
    dx: [['Acute pharyngitis', 'J02.9'], ['Acute tonsillitis', 'J03.90'], ['Acute otitis media', 'H66.90'], ['Allergic rhinitis', 'J30.9'], ['Chronic sinusitis', 'J32.9'], ['Impacted cerumen', 'H61.20'], ['Deviated septum', 'J34.2'], ['Epistaxis', 'R04.0'], ['Sensorineural hearing loss', 'H90.5']],
    procs: [['غسل أذن', 'Ear syringing'], ['تنظيف أذن مجهري', 'Microsuction'], ['تنظير أنف', 'Nasal endoscopy'], ['كي أنف', 'Nasal cautery'], ['تخطيط سمع', 'Audiometry'], ['إزالة جسم غريب', 'Foreign body removal']],
  },
  urology: {
    sym: [['حرقة بول', 'dysuria'], ['كثرة تبول', 'frequency'], ['دم في البول', 'hematuria'], ['ألم خاصرة', 'flank pain'], ['صعوبة تبول', 'hesitancy'], ['سلس بول', 'incontinence'], ['ضعف انتصاب', 'erectile dysfunction'], ['ألم خصية', 'testicular pain'], ['تبول ليلي', 'nocturia']],
    signs: ['Renal angle tenderness', 'Enlarged prostate', 'Palpable bladder', 'Phimosis', 'Hydrocele', 'Varicocele', 'Suprapubic tenderness', 'Urethral discharge'],
    dx: [['Urinary tract infection', 'N39.0'], ['Renal colic / urolithiasis', 'N20.0'], ['Benign prostatic hyperplasia', 'N40.1'], ['Prostatitis', 'N41.9'], ['Varicocele', 'I86.1'], ['Hydrocele', 'N43.3'], ['Erectile dysfunction', 'N52.9'], ['Overactive bladder', 'N32.81']],
    procs: [['سونار مسالك', 'Urinary tract ultrasound'], ['تنظير مثانة', 'Cystoscopy'], ['قسطرة بولية', 'Urethral catheterization'], ['تحليل بول عام', 'Urinalysis'], ['فحص بروستات', 'Digital rectal examination']],
  },
  gastroenterology: {
    sym: [['ألم شرسوفي', 'epigastric pain'], ['حرقة فؤاد', 'heartburn'], ['انتفاخ', 'bloating'], ['إسهال مزمن', 'chronic diarrhea'], ['إمساك', 'constipation'], ['دم بالبراز', 'hematochezia'], ['عسر بلع', 'dysphagia'], ['يرقان', 'jaundice'], ['قيء دموي', 'hematemesis']],
    signs: ['Epigastric tenderness', 'Hepatomegaly', 'Splenomegaly', 'Ascites', 'Jaundice', 'Spider naevi', 'Palmar erythema', 'Bowel sounds hyperactive'],
    dx: [['Gastro-esophageal reflux disease', 'K21.9'], ['Gastritis', 'K29.70'], ['Peptic ulcer disease', 'K27.9'], ['Irritable bowel syndrome', 'K58.9'], ['Fatty liver disease', 'K76.0'], ['Chronic hepatitis B', 'B18.1'], ['Chronic hepatitis C', 'B18.2'], ['Constipation', 'K59.00'], ['Helicobacter pylori infection', 'B96.81']],
    procs: [['منظار معدة', 'Upper GI endoscopy'], ['منظار قولون', 'Colonoscopy'], ['فحص جرثومة المعدة', 'H. pylori test'], ['سونار بطن', 'Abdominal ultrasound'], ['فيبروسكان كبد', 'FibroScan']],
  },
  pulmonology: {
    sym: [['سعال مزمن', 'chronic cough'], ['ضيق نفس', 'dyspnea'], ['صفير', 'wheeze'], ['بلغم', 'sputum'], ['ألم صدر تنفسي', 'pleuritic chest pain'], ['نفث دم', 'hemoptysis'], ['شخير وانقطاع نفس', 'sleep apnea symptoms']],
    signs: ['Wheeze', 'Coarse crepitations', 'Decreased air entry', 'Bronchial breathing', 'Hyper-resonant percussion', 'Prolonged expiration', 'Cyanosis', 'Clubbing'],
    dx: [['Bronchial asthma', 'J45.909'], ['COPD', 'J44.9'], ['Community-acquired pneumonia', 'J18.9'], ['Acute bronchitis', 'J20.9'], ['Pulmonary tuberculosis', 'A15.0'], ['Obstructive sleep apnea', 'G47.33'], ['Pleural effusion', 'J90'], ['Allergic rhinitis', 'J30.9']],
    procs: [['قياس وظائف الرئة', 'Spirometry'], ['نيبولايزر', 'Nebulization'], ['قياس تشبع الأكسجين', 'Pulse oximetry'], ['أشعة صدر', 'Chest X-ray'], ['دراسة نوم', 'Polysomnography']],
  },
  endocrinology: {
    sym: [['عطش مفرط', 'polydipsia'], ['كثرة تبول', 'polyuria'], ['زيادة وزن', 'weight gain'], ['نقص وزن', 'weight loss'], ['رجفة', 'tremor'], ['تساقط شعر', 'hair loss'], ['برودة', 'cold intolerance'], ['تعرق', 'heat intolerance'], ['اضطراب دورة', 'menstrual irregularity']],
    signs: ['Goiter', 'Thyroid nodule', 'Exophthalmos', 'Acanthosis nigricans', 'Central obesity', 'Diabetic foot ulcer', 'Reduced ankle reflexes', 'Fine tremor'],
    dx: [['Type 2 diabetes mellitus', 'E11.9'], ['Type 1 diabetes mellitus', 'E10.9'], ['Hypothyroidism', 'E03.9'], ['Hyperthyroidism', 'E05.90'], ['Dyslipidemia', 'E78.5'], ['Obesity', 'E66.9'], ['Vitamin D deficiency', 'E55.9'], ['Polycystic ovary syndrome', 'E28.2'], ['Prediabetes', 'R73.03'], ['Diabetic neuropathy', 'E11.40']],
    procs: [['قياس سكر شعري', 'Capillary glucose'], ['فحص قدم سكري', 'Diabetic foot examination'], ['سونار غدة درقية', 'Thyroid ultrasound'], ['سحب خلوي بالإبرة FNA', 'Thyroid FNA'], ['حساب مؤشر كتلة الجسم', 'BMI assessment']],
  },
  nephrology: {
    sym: [['تورم الوجه والساقين', 'facial and leg edema'], ['قلة البول', 'oliguria'], ['دم في البول', 'hematuria'], ['زبد في البول', 'foamy urine'], ['غثيان وفقدان شهية', 'anorexia and nausea'], ['حكة معممة', 'uremic pruritus']],
    signs: ['Pedal edema', 'Periorbital edema', 'Raised BP', 'Pallor', 'Uremic frost', 'Pericardial rub', 'Flank tenderness'],
    dx: [['Chronic kidney disease', 'N18.9'], ['Acute kidney injury', 'N17.9'], ['Nephrotic syndrome', 'N04.9'], ['Diabetic nephropathy', 'E11.21'], ['Hypertensive nephropathy', 'I12.9'], ['Urolithiasis', 'N20.0'], ['Hyperkalemia', 'E87.5'], ['Anemia of CKD', 'D63.1']],
    procs: [['تحليل بول 24 ساعة', '24-hour urine collection'], ['حساب eGFR', 'eGFR calculation'], ['سونار كلى', 'Renal ultrasound'], ['خزعة كلية', 'Renal biopsy'], ['جلسة غسيل كلى', 'Hemodialysis session']],
  },
  rheumatology: {
    sym: [['ألم مفاصل', 'joint pain'], ['تيبس صباحي', 'morning stiffness'], ['تورم مفاصل', 'joint swelling'], ['طفح الوجه', 'malar rash'], ['جفاف العين والفم', 'sicca symptoms'], ['ظاهرة رينو', 'Raynaud phenomenon'], ['ألم عضلات', 'myalgia']],
    signs: ['Synovitis', 'Joint deformity', 'Heberden nodes', 'Malar rash', 'Tophi', 'Sclerodactyly', 'Oral ulcers', 'Reduced grip strength'],
    dx: [['Rheumatoid arthritis', 'M06.9'], ['Osteoarthritis', 'M19.90'], ['Gout', 'M10.9'], ['Systemic lupus erythematosus', 'M32.9'], ['Ankylosing spondylitis', 'M45.9'], ['Fibromyalgia', 'M79.7'], ['Psoriatic arthritis', 'L40.50'], ['Sjogren syndrome', 'M35.00']],
    procs: [['حقن مفصل بالستيرويد', 'Intra-articular steroid injection'], ['شفط مفصل', 'Joint aspiration'], ['سونار مفاصل', 'Musculoskeletal ultrasound'], ['حساب DAS28', 'DAS28 scoring']],
  },
  psychiatry: {
    sym: [['حزن مستمر', 'persistent low mood'], ['قلق', 'anxiety'], ['أرق', 'insomnia'], ['نوبات هلع', 'panic attacks'], ['وساوس', 'obsessions'], ['هلوسة', 'hallucinations'], ['فقدان اهتمام', 'anhedonia'], ['تقلب مزاج', 'mood swings'], ['اضطراب شهية', 'appetite change']],
    signs: ['Depressed affect', 'Anxious mood', 'Psychomotor retardation', 'Pressure of speech', 'Flight of ideas', 'Auditory hallucinations', 'Delusions', 'Poor insight', 'No suicidal ideation elicited'],
    dx: [['Major depressive disorder', 'F32.9'], ['Generalized anxiety disorder', 'F41.1'], ['Panic disorder', 'F41.0'], ['Obsessive-compulsive disorder', 'F42.9'], ['Bipolar disorder', 'F31.9'], ['Insomnia disorder', 'G47.00'], ['Adjustment disorder', 'F43.20'], ['PTSD', 'F43.10']],
    procs: [['تقييم نفسي أولي', 'Initial psychiatric assessment'], ['جلسة علاج معرفي سلوكي', 'CBT session'], ['مقياس PHQ-9', 'PHQ-9 screening'], ['مقياس GAD-7', 'GAD-7 screening']],
  },
  family_medicine: {
    sym: [['حمى', 'fever'], ['سعال', 'cough'], ['ألم حلق', 'sore throat'], ['صداع', 'headache'], ['ألم بطن', 'abdominal pain'], ['إسهال', 'diarrhea'], ['ألم ظهر', 'back pain'], ['طفح جلدي', 'rash'], ['تعب عام', 'fatigue'], ['دوخة', 'dizziness']],
    signs: ['Febrile', 'Pharyngeal congestion', 'Clear chest', 'Soft non-tender abdomen', 'Normal heart sounds', 'No focal neurological deficit', 'Mild dehydration', 'Local tenderness'],
    dx: [['Viral upper respiratory infection', 'J06.9'], ['Acute gastroenteritis', 'A09'], ['Essential hypertension', 'I10'], ['Type 2 diabetes mellitus', 'E11.9'], ['Tension-type headache', 'G44.209'], ['Low back pain', 'M54.5'], ['Urinary tract infection', 'N39.0'], ['Allergic rhinitis', 'J30.9'], ['Routine general medical examination', 'Z00.00']],
    procs: [['قياس الضغط', 'Blood pressure measurement'], ['قياس السكر', 'Blood glucose measurement'], ['حقنة عضلية', 'IM injection'], ['تضميد جرح', 'Wound dressing'], ['تطعيم', 'Immunization'], ['فحص طبي شامل', 'General health check-up']],
  },
};

const LABS = ['CBC', 'ESR', 'CRP', 'Fasting blood glucose', 'HbA1c', 'Random blood sugar', 'Lipid profile', 'Liver function tests (ALT, AST, ALP, bilirubin)', 'Kidney function tests (urea, creatinine)', 'eGFR', 'Serum electrolytes (Na, K, Cl)', 'Serum calcium', 'Serum magnesium', 'Serum uric acid', 'TSH', 'Free T4', 'Free T3', 'Vitamin D 25-OH', 'Vitamin B12', 'Serum ferritin', 'Serum iron / TIBC', 'Folic acid', 'PT / INR', 'aPTT', 'D-dimer', 'Troponin I', 'CK-MB', 'BNP / NT-proBNP', 'General urine examination', 'Urine culture and sensitivity', 'Urine albumin/creatinine ratio', 'Stool examination', 'Stool occult blood', 'H. pylori stool antigen', 'Blood culture', 'Throat swab culture', 'Widal test', 'Hepatitis B surface antigen', 'Hepatitis C antibody', 'HIV screening', 'ANA', 'Anti-dsDNA', 'Rheumatoid factor', 'Anti-CCP', 'HLA-B27', 'Beta-hCG (serum)', 'Prolactin', 'FSH / LH', 'Testosterone', 'PSA', 'Cortisol (morning)', 'Blood group and Rh', 'Peripheral blood film', 'Reticulocyte count', 'Amylase / lipase', 'LDH', 'Albumin', 'Total protein', 'Semen analysis', 'Pap smear cytology'];
const RADIOLOGY = ['Chest X-ray PA', 'Abdominal X-ray', 'X-ray knee AP/lateral', 'X-ray lumbar spine AP/lateral', 'X-ray cervical spine', 'X-ray shoulder', 'X-ray hand/wrist', 'X-ray ankle/foot', 'X-ray pelvis', 'Panoramic dental X-ray (OPG)', 'Periapical dental X-ray', 'Abdominal ultrasound', 'Pelvic ultrasound', 'Obstetric ultrasound', 'Thyroid ultrasound', 'Renal and urinary tract ultrasound', 'Scrotal ultrasound', 'Breast ultrasound', 'Doppler ultrasound lower limb veins', 'Carotid duplex', 'Echocardiography', 'CT brain without contrast', 'CT chest', 'CT abdomen and pelvis', 'CT KUB', 'CT paranasal sinuses', 'MRI brain', 'MRI lumbar spine', 'MRI cervical spine', 'MRI knee', 'MRI shoulder', 'Mammography', 'DEXA bone density', 'Barium swallow'];
const PATHOLOGY = ['Skin punch biopsy', 'Excisional biopsy', 'Incisional biopsy', 'Fine needle aspiration cytology', 'Thyroid FNAC', 'Breast core needle biopsy', 'Endoscopic biopsy (stomach)', 'Endoscopic biopsy (colon)', 'Cervical biopsy', 'Endometrial biopsy', 'Bone marrow biopsy', 'Lymph node biopsy', 'Histopathology of excised specimen'];
const ADVICE = ['الإكثار من السوائل (2-3 لتر يومياً ما لم يوجد مانع)', 'الراحة وتجنب المجهود الشديد', 'الالتزام بالدواء بانتظام وعدم إيقافه دون استشارة', 'اتباع حمية قليلة الملح', 'اتباع حمية قليلة السكريات والدهون', 'ممارسة المشي 30 دقيقة معظم أيام الأسبوع', 'الإقلاع عن التدخين', 'تقليل الكافيين', 'النوم 7-8 ساعات ليلاً', 'مراجعة الطوارئ عند ظهور ضيق نفس أو ألم صدر أو إغماء', 'مراجعة الطوارئ عند ارتفاع الحرارة فوق 39 أو استمرارها أكثر من 3 أيام', 'مراجعة الطوارئ عند وجود قيء مستمر أو علامات جفاف', 'المراجعة بعد أسبوع مع النتائج', 'المراجعة بعد أسبوعين', 'المراجعة بعد شهر', 'تجنب الأطعمة الحارة والدسمة', 'رفع الرأس أثناء النوم وتجنب الأكل قبل النوم بساعتين', 'غسل اليدين بانتظام', 'استخدام واقي الشمس يومياً', 'تجنب المحفزات المعروفة للحساسية', 'قياس الضغط والسكر في المنزل وتسجيل القراءات', 'تقليل الوزن تدريجياً', 'كمادات باردة لأول 48 ساعة ثم دافئة', 'تجنب رفع الأثقال'];
// Product names + available strengths only (no dosing advice here; dosing is handled by the prescription safety engine).
const DRUGS: Sym[] = [
  ['Paracetamol', '500 mg tablet'], ['Paracetamol', '120 mg/5 ml syrup'], ['Ibuprofen', '400 mg tablet'], ['Ibuprofen', '100 mg/5 ml syrup'], ['Diclofenac', '50 mg tablet'], ['Naproxen', '500 mg tablet'],
  ['Amoxicillin', '500 mg capsule'], ['Amoxicillin', '250 mg/5 ml suspension'], ['Amoxicillin/Clavulanate', '1 g tablet'], ['Azithromycin', '500 mg tablet'], ['Clarithromycin', '500 mg tablet'], ['Cefixime', '400 mg capsule'], ['Cefuroxime', '500 mg tablet'], ['Ciprofloxacin', '500 mg tablet'], ['Levofloxacin', '500 mg tablet'], ['Metronidazole', '500 mg tablet'], ['Nitrofurantoin', '100 mg capsule'], ['Doxycycline', '100 mg capsule'], ['Cephalexin', '500 mg capsule'], ['Fluconazole', '150 mg capsule'],
  ['Omeprazole', '20 mg capsule'], ['Esomeprazole', '40 mg tablet'], ['Pantoprazole', '40 mg tablet'], ['Famotidine', '20 mg tablet'], ['Domperidone', '10 mg tablet'], ['Ondansetron', '4 mg tablet'], ['Metoclopramide', '10 mg tablet'], ['Loperamide', '2 mg capsule'], ['Oral rehydration salts', 'sachet'], ['Lactulose', '10 g/15 ml syrup'], ['Hyoscine butylbromide', '10 mg tablet'],
  ['Amlodipine', '5 mg tablet'], ['Amlodipine', '10 mg tablet'], ['Losartan', '50 mg tablet'], ['Valsartan', '80 mg tablet'], ['Bisoprolol', '5 mg tablet'], ['Atenolol', '50 mg tablet'], ['Enalapril', '10 mg tablet'], ['Lisinopril', '10 mg tablet'], ['Hydrochlorothiazide', '25 mg tablet'], ['Furosemide', '40 mg tablet'], ['Spironolactone', '25 mg tablet'], ['Atorvastatin', '20 mg tablet'], ['Atorvastatin', '40 mg tablet'], ['Rosuvastatin', '10 mg tablet'], ['Aspirin', '75 mg tablet'], ['Clopidogrel', '75 mg tablet'],
  ['Metformin', '500 mg tablet'], ['Metformin', '850 mg tablet'], ['Glimepiride', '2 mg tablet'], ['Gliclazide MR', '60 mg tablet'], ['Sitagliptin', '100 mg tablet'], ['Empagliflozin', '10 mg tablet'], ['Levothyroxine', '50 mcg tablet'], ['Levothyroxine', '100 mcg tablet'],
  ['Salbutamol', '100 mcg inhaler'], ['Budesonide/Formoterol', 'inhaler'], ['Montelukast', '10 mg tablet'], ['Cetirizine', '10 mg tablet'], ['Loratadine', '10 mg tablet'], ['Fexofenadine', '120 mg tablet'], ['Prednisolone', '5 mg tablet'], ['Dexamethasone', '4 mg/ml injection'], ['Mometasone', 'nasal spray'], ['Xylometazoline', 'nasal drops'],
  ['Folic acid', '5 mg tablet'], ['Ferrous sulfate', '200 mg tablet'], ['Vitamin D3', '50,000 IU capsule'], ['Vitamin B12', '1000 mcg injection'], ['Calcium + Vitamin D', 'tablet'], ['Zinc sulfate', '20 mg tablet'],
  ['Sertraline', '50 mg tablet'], ['Escitalopram', '10 mg tablet'], ['Amitriptyline', '25 mg tablet'], ['Gabapentin', '300 mg capsule'], ['Pregabalin', '75 mg capsule'], ['Sumatriptan', '50 mg tablet'], ['Tamsulosin', '0.4 mg capsule'], ['Tolterodine', '2 mg tablet'], ['Allopurinol', '100 mg tablet'], ['Colchicine', '0.5 mg tablet'], ['Methotrexate', '2.5 mg tablet'], ['Hydroxychloroquine', '200 mg tablet'],
  ['Tobramycin', 'eye drops'], ['Artificial tears', 'eye drops'], ['Ciprofloxacin', 'ear drops'], ['Fusidic acid', '2% cream'], ['Clotrimazole', '1% cream'], ['Hydrocortisone', '1% cream'], ['Betamethasone', '0.05% cream'], ['Isotretinoin', '20 mg capsule'], ['Mupirocin', '2% ointment'], ['Chlorhexidine', '0.12% mouthwash'],
];

const mk = (id: string, value: string, field: ClinicalFieldKey, spec: string, priority: number, extra: Partial<AutocompleteItem> = {}): AutocompleteItem => ({
  id, value, fieldType: field, category: extra.category || 'Catalog', priority, specialtyIds: [spec as never], ...extra,
});

/** Lazily builds matching suggestions only for the typed query (keeps typing instant even with 10k+ combinations). */
export function getExpandedCatalogItems(specialtyId: string, field: ClinicalFieldKey, query: string, limit = 40): AutocompleteItem[] {
  const q = query.trim().toLowerCase();
  if (q.length < 2) return [];
  const b = BASES[specialtyId] || BASES.family_medicine;
  const out: AutocompleteItem[] = [];
  const has = (...s: string[]) => s.join(' ').toLowerCase().includes(q);
  const push = (it: AutocompleteItem) => { if (out.length < limit) out.push(it); };
  let n = 0;
  const id = (p: string) => `exp-${specialtyId}-${p}-${n++}`;

  switch (field) {
    case 'chiefComplaint':
      for (const [ar, en] of b.sym) {
        if (!has(ar, en)) continue;
        push(mk(id('cc'), `${ar} (${en})`, field, specialtyId, 40, { labelAr: ar, labelEn: en, category: 'شكوى / Complaint' }));
        for (const d of DURATIONS) push(mk(id('cc'), `${ar} ${d}`, field, specialtyId, 38, { labelAr: `${ar} ${d}`, keywords: [en] }));
        for (const s of SEVERITIES) push(mk(id('cc'), `${ar} ${s}`, field, specialtyId, 37, { labelAr: `${ar} ${s}`, keywords: [en] }));
      }
      break;
    case 'historyOfPresentIllness':
      for (const [ar, en] of b.sym) {
        if (!has(ar, en)) continue;
        for (const m of HPI_MODS) push(mk(id('hpi'), `${ar}: ${m}`, field, specialtyId, 38, { labelAr: `${ar}: ${m}`, keywords: [en] }));
      }
      break;
    case 'examinationFindings':
      for (const sg of b.signs) {
        if (!has(sg)) continue;
        push(mk(id('ex'), sg, field, specialtyId, 40, { labelEn: sg, category: 'فحص / Exam' }));
        for (const ql of SIGN_QUALS) push(mk(id('ex'), `${sg} — ${ql}`, field, specialtyId, 37, { labelEn: `${sg} — ${ql}` }));
      }
      break;
    case 'diagnosis':
      for (const [name, icd] of b.dx) {
        if (!has(name, icd)) continue;
        for (const ql of DX_QUALS) push(mk(id('dx'), `${ql}${name} (${icd})`, field, specialtyId, ql ? 38 : 40, { labelEn: `${ql}${name}`, icdCode: icd, category: 'تشخيص / Dx' }));
      }
      break;
    case 'procedures':
      for (const [ar, en] of b.procs) {
        if (!has(ar, en)) continue;
        push(mk(id('proc'), `${ar} — ${en}`, field, specialtyId, 40, { labelAr: ar, labelEn: en, category: 'إجراء / Procedure' }));
        push(mk(id('proc'), `${ar} — ${en} (بموافقة المريض)`, field, specialtyId, 37, { labelAr: ar, labelEn: en }));
        push(mk(id('proc'), `${ar} — ${en} (جلسة متابعة)`, field, specialtyId, 36, { labelAr: ar, labelEn: en }));
      }
      break;
    case 'labs':
      for (const l of LABS) if (has(l)) { push(mk(id('lab'), l, field, specialtyId, 35, { labelEn: l, defaultDoseOrDetail: 'Routine' })); push(mk(id('lab'), `${l} (urgent)`, field, specialtyId, 30, { labelEn: l, defaultDoseOrDetail: 'URGENT' })); }
      break;
    case 'radiology':
      for (const r of RADIOLOGY) if (has(r)) { push(mk(id('rad'), r, field, specialtyId, 35, { labelEn: r, defaultDoseOrDetail: 'Routine' })); push(mk(id('rad'), `${r} (urgent)`, field, specialtyId, 30, { labelEn: r, defaultDoseOrDetail: 'URGENT' })); }
      break;
    case 'pathology':
      for (const p of PATHOLOGY) if (has(p)) push(mk(id('path'), p, field, specialtyId, 35, { labelEn: p }));
      break;
    case 'medications':
      for (const [name, form] of DRUGS) if (has(name, form)) push(mk(id('med'), `${name} ${form}`, field, specialtyId, 25, { labelEn: `${name} ${form}`, category: 'دواء / Drug', keywords: [name] }));
      break;
    case 'clinicalAdvice':
      for (const a of ADVICE) if (has(a)) push(mk(id('adv'), a, field, specialtyId, 30, { labelAr: a, category: 'نصيحة / Advice' }));
      break;
  }
  return out;
}

export function countExpandedCatalogCapacity(): number {
  let total = 0;
  for (const b of Object.values(BASES)) {
    total += b.sym.length * (1 + DURATIONS.length + SEVERITIES.length + HPI_MODS.length);
    total += b.signs.length * (1 + SIGN_QUALS.length);
    total += b.dx.length * DX_QUALS.length;
    total += b.procs.length * 3;
  }
  return total + LABS.length * 2 + RADIOLOGY.length * 2 + PATHOLOGY.length + DRUGS.length + ADVICE.length;
}
