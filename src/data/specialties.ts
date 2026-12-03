import {
  AutocompleteItem,
  ClinicalFieldKey,
  SpecialtyConfig,
  SpecialtyId,
} from '@/types/logos';
import {
  CatalogTermCategory,
  getSpecialtyExpandedCatalog,
  searchClinicalCatalog,
} from './catalogExpansion';

const RAW_SPECIALTIES: SpecialtyConfig[] = [
  {
    id: 'cardiology',
    category: 'internal_medical',
    nameAr: 'أمراض القلب والأوعية الدموية',
    nameEn: 'Cardiology',
    anatomyModel: 'cardiac_heart',
    supportsProcedures: true,
    examinationTemplates: [
      'Conscious, alert, no acute distress. Regular S1/S2, no audible murmurs, clear lung bases, no peripheral edema.',
      'JVP not elevated, peripheral pulses palpable and symmetrical, BP measured bilaterally.',
    ],
    defaultProcedures: [
      { name: 'تخطيط القلب الكهربائي (ECG)', nameEn: '12-Lead ECG', category: 'general_procedure', defaultFee: 15000 },
      { name: 'فحص الإيكو للقلب (Echocardiography)', nameEn: 'Transthoracic Echo', category: 'general_procedure', defaultFee: 50000 },
      { name: 'فحص الجهد الكهربائي (Treadmill Stress Test)', nameEn: 'Exercise Stress ECG', category: 'general_procedure', defaultFee: 60000 },
      { name: 'جهاز هولتر 24 ساعة (Holter ECG)', nameEn: '24h Holter Monitoring', category: 'general_procedure', defaultFee: 75000 },
    ],
    quickTemplates: {
      chiefComplaints: ['ألم ضاغط في الصدر', 'خفقان متكرر', 'ضيق تنفس عند الجهد', 'ارتفاع ضغط الدم غير المسيطر'],
      examinations: [
        'Regular S1/S2, no murmurs, clear lung bases, no lower limb edema.',
        'Elevated BP reading, mild pitting ankle edema, apical impulse non-displaced.',
      ],
      diagnoses: ['Essential Hypertension (I10)', 'Stable Angina Pectoris (I20.9)', 'Heart Failure (I50.9)', 'Atrial Fibrillation (I48)'],
      labs: ['Troponin I', 'BNP / NT-proBNP', 'Lipid Profile', 'HbA1c', 'Renal Function & Electrolytes'],
      radiology: ['Echocardiography', 'Chest X-Ray PA', 'Coronary CT Angiography'],
      medications: [
        { drugName: 'Bisoprolol', dosage: '5 mg', frequency: 'مرة واحدة صباحاً', duration: '30 يوم', instructions: 'قياس النبض والضغط بانتظام' },
        { drugName: 'Atorvastatin', dosage: '20 mg', frequency: 'مرة واحدة مساءً', duration: '30 يوم', instructions: 'بعد العشاء' },
        { drugName: 'Aspirin Protect', dosage: '100 mg', frequency: 'مرة واحدة يومياً', duration: '30 يوم', instructions: 'بعد الغداء' },
      ],
      advice: ['تقليل الملح والدهون المشبعة، المشي 30 دقيقة يومياً، ومراقبة الضغط منزلياً.'],
    },
  },
  {
    id: 'dentistry',
    category: 'dental',
    nameAr: 'طب وجراحة الأسنان',
    nameEn: 'Dentistry & Oral Surgery',
    anatomyModel: 'dental_jaw',
    supportsProcedures: true,
    supportsBeforeAfter: true,
    examinationTemplates: [
      'Extraoral exam symmetric, no facial swelling or trismus. Intraoral exam performed with pulp vitality and percussion testing.',
      'Periodontal probing depth < 3mm, no mobility, normal occlusion.',
    ],
    defaultProcedures: [
      { name: 'حشوة ضوئية تجميلية (Composite)', nameEn: 'Composite Restoration', category: 'dental_procedure', defaultFee: 50000 },
      { name: 'حشوة جذر (Root Canal Treatment)', nameEn: 'Endodontic RCT', category: 'dental_procedure', defaultFee: 125000 },
      { name: 'تنظيف وتلميع الأسنان (Scaling)', nameEn: 'Ultrasonic Scaling & Polishing', category: 'dental_procedure', defaultFee: 35000 },
      { name: 'زراعة سن تيتانيوم (Dental Implant)', nameEn: 'Titanium Implant', category: 'dental_procedure', defaultFee: 500000 },
      { name: 'قلع سن جراحي (Surgical Extraction)', nameEn: 'Surgical Tooth Extraction', category: 'dental_procedure', defaultFee: 75000 },
    ],
    quickTemplates: {
      chiefComplaints: ['ألم حاد في الضرس مع البارد/الحار', 'تورم في اللثة', 'كسر في التاج السني', 'رغبة بتبييض وتجميل الأسنان'],
      examinations: [
        'Positive percussion tenderness, deep carious cavity, vitality test hyper-responsive.',
        'Localized gingival erythema and bleeding on probing, calculus deposits noted.',
      ],
      diagnoses: ['Acute Pulpitis (K04.0)', 'Dental Caries (K02.9)', 'Chronic Periodontitis (K05.3)', 'Periapical Abscess (K04.7)'],
      labs: ['CBC', 'Bleeding & Clotting Time', 'Random Blood Sugar'],
      radiology: ['Periapical X-Ray', 'OPG Panoramic X-Ray', 'CBCT 3D Jaw Scan'],
      medications: [
        { drugName: 'Amoxicillin + Clavulanic Acid', dosage: '1000 mg', frequency: 'مرتين يومياً', duration: '5 أيام', instructions: 'بعد الطعام' },
        { drugName: 'Ibuprofen', dosage: '400 mg', frequency: 'عند الحاجة كل 8 ساعات', duration: '4 أيام', instructions: 'بعد الأكل' },
        { drugName: 'Chlorhexidine Mouthwash 0.12%', dosage: '15 ml', frequency: 'مضمضة مرتين يومياً', duration: '7 أيام', instructions: 'عدم البلع' },
      ],
      advice: ['تجنب الأكل على جهة العلاج لمدة ساعتين، واستخدام الفرشاة الناعمة والخيط السني يومياً.'],
    },
  },
  {
    id: 'dermatology',
    category: 'surgical',
    nameAr: 'الأمراض الجلدية والتجميل والليزر',
    nameEn: 'Dermatology & Aesthetic Laser',
    anatomyModel: 'facial_anatomy',
    supportsProcedures: true,
    supportsBeforeAfter: true,
    supportsSessionTracker: true,
    examinationTemplates: [
      'Fitzpatrick skin type assessed. Focused cutaneous and dermoscopic examination performed.',
    ],
    defaultProcedures: [
      { name: 'جلسة ليزر فراكشنال CO2', nameEn: 'Fractional CO2 Laser', category: 'laser', defaultFee: 150000 },
      { name: 'حقن بوتوكس (Botulinum Toxin)', nameEn: 'Botox Injection', category: 'injection', defaultFee: 200000 },
      { name: 'حقن فيلر هيالورونيك (HA Filler)', nameEn: 'Hyaluronic Acid Filler', category: 'injection', defaultFee: 250000 },
      { name: 'جلسة ميزوثيرابي / PRP للبشرة والشعر', nameEn: 'PRP / Mesotherapy', category: 'skin_therapy', defaultFee: 100000 },
    ],
    quickTemplates: {
      chiefComplaints: ['حب الشباب وآثاره', 'تصبغات وكلف الوجه', 'تساقط الشعر الكربي', 'أكزيما وحكة جلدية'],
      examinations: [
        'Multiple comedones and inflammatory papules over cheeks and forehead, no nodulocystic scarring.',
        'Symmetric malar hyperpigmented patches, dermoscopy shows epidermal melanin network.',
      ],
      diagnoses: ['Acne Vulgaris (L70.0)', 'Melasma (L81.1)', 'Androgenetic Alopecia (L64.9)', 'Atopic Dermatitis (L20.9)'],
      labs: ['Serum Ferritin', 'Vitamin D3', 'Zinc Level', 'TSH', 'Liver Function Tests'],
      radiology: [],
      medications: [
        { drugName: 'Doxycycline', dosage: '100 mg', frequency: 'مرة واحدة يومياً', duration: '30 يوم', instructions: 'مع كوب ماء كبير بعد الغداء' },
        { drugName: 'Adapalene 0.1% Gel', dosage: 'طبقة رقيقة', frequency: 'مرة واحدة ليلاً', duration: '30 يوم', instructions: 'استخدام واقي شمس صباحاً' },
      ],
      advice: ['استخدام واقي شمس SPF 50+ كل ساعتين صباحاً وتجنب التعرض المباشر لأشعة الشمس.'],
    },
  },
  {
    id: 'plastic_surgery',
    category: 'surgical',
    nameAr: 'الجراحة التجميلية والترميمية',
    nameEn: 'Plastic & Reconstructive Surgery',
    anatomyModel: 'facial_anatomy',
    supportsProcedures: true,
    supportsBeforeAfter: true,
    examinationTemplates: [
      'Facial symmetry, skin elasticity, and anatomical landmarks evaluated. Standardized pre-op photos captured.',
    ],
    defaultProcedures: [
      { name: 'تجميل الأنف (Rhinoplasty Consultation/Plan)', nameEn: 'Rhinoplasty', category: 'surgical_aesthetic', defaultFee: 150000 },
      { name: 'شد الجفون (Blepharoplasty)', nameEn: 'Blepharoplasty', category: 'surgical_aesthetic', defaultFee: 100000 },
      { name: 'حقن الدهون الذاتية للوجه', nameEn: 'Autologous Fat Grafting', category: 'surgical_aesthetic', defaultFee: 250000 },
    ],
    quickTemplates: {
      chiefComplaints: ['استشارة تجميل وترميم الأنف', 'ترهل الجفون العلوية', 'ندبة جراحية قديمة', 'نحت وتنسيق القوام'],
      examinations: ['Good tissue vascularity, symmetrical facial proportions, no active skin infection.'],
      diagnoses: ['Acquired Nasal Deformity (M95.0)', 'Dermatochalasis of Eyelid (H02.83)', 'Hypertrophic Scar (L91.0)'],
      labs: ['CBC', 'PT / PTT / INR', 'Viral Screening (HBsAg, HCV, HIV)', 'FBS'],
      radiology: ['Facial / Nasal Bones CT Scan'],
      medications: [
        { drugName: 'Cefuroxime', dosage: '500 mg', frequency: 'مرتين يومياً', duration: '7 أيام', instructions: 'بعد الطعام' },
        { drugName: 'Silicone Scar Gel', dosage: 'طبقة رقيقة', frequency: 'مرتين يومياً', duration: '60 يوم', instructions: 'بعد التئام الجرح' },
      ],
      advice: ['تجنب التدخين والأسبرين قبل العملية بأسبوعين والالتزام بالتعليمات بعد الجراحة.'],
    },
  },
  {
    id: 'pediatrics',
    category: 'pediatrics_women',
    nameAr: 'طب الأطفال وحديثي الولادة',
    nameEn: 'Pediatrics & Neonatology',
    anatomyModel: 'pulmonary_lungs',
    supportsProcedures: false,
    examinationTemplates: [
      'Active, alert child, good hydration, capillary refill < 2 sec, clear chest, normal ENT exam.',
    ],
    quickTemplates: {
      chiefComplaints: ['ارتفاع درجة الحرارة', 'سعال وضيق نفس', 'إسهال وقيء متكرر', 'متابعة النمو واللقاحات'],
      examinations: [
        'Alert, well-hydrated, moist mucous membranes, clear vesicular breath sounds, normal tympanic membranes.',
        'Congested pharynx, mild bilateral wheezing, no intercostal retractions.',
      ],
      diagnoses: ['Acute Upper Respiratory Infection (J06.9)', 'Acute Gastroenteritis (A09)', 'Acute Bronchiolitis (J21.9)', 'Acute Otitis Media (H66.9)'],
      labs: ['CBC + Differential', 'CRP', 'General Stool Exam', 'General Urine Exam'],
      radiology: ['Chest X-Ray'],
      medications: [
        { drugName: 'Paracetamol Suspension (120mg/5ml)', dosage: '15 mg/kg/dose', frequency: 'كل 6 ساعات عند الحرارة', duration: '3 أيام', instructions: 'رج العبوة جيداً قبل الاستخدام' },
        { drugName: 'ORS Oral Rehydration Salts', dosage: 'كيس في 200 مل ماء', frequency: 'بعد كل إسهال', duration: '3 أيام', instructions: 'إعطاء رشفات متكررة' },
      ],
      advice: ['الإكثار من السوائل الدافئة ومراقبة درجة الحرارة ومراجعة الطوارئ عند ضيق التنفس أو الخمول الشديد.'],
    },
  },
  {
    id: 'neurology',
    category: 'internal_medical',
    nameAr: 'طب الجملة العصبية',
    nameEn: 'Neurology',
    anatomyModel: 'neuro_brain_spine',
    supportsProcedures: true,
    defaultProcedures: [
      { name: 'تخطيط الدماغ الكهربائي (EEG)', nameEn: 'Electroencephalography', category: 'general_procedure', defaultFee: 60000 },
      { name: 'تخطيط الأعصاب والعضلات (EMG/NCS)', nameEn: 'EMG & Nerve Conduction', category: 'general_procedure', defaultFee: 75000 },
    ],
    quickTemplates: {
      chiefComplaints: ['صداع نصفي متكرر', 'تنميل وخدر في الأطراف', 'دوار وعدم اتزان', 'نوبات تشنجية'],
      examinations: ['GCS 15/15, cranial nerves II-XII intact, motor power 5/5 all limbs, normal deep tendon reflexes.'],
      diagnoses: ['Migraine without Aura (G43.0)', 'Peripheral Neuropathy (G62.9)', 'Cervical Radiculopathy (M54.12)', 'Epilepsy (G40.9)'],
      labs: ['Vitamin B12', 'HbA1c', 'TSH', 'Electrolytes'],
      radiology: ['Brain MRI with Contrast', 'Cervical Spine MRI'],
      medications: [
        { drugName: 'Pregabalin', dosage: '75 mg', frequency: 'مرتين يومياً', duration: '30 يوم', instructions: 'قد يسبب النعاس' },
        { drugName: 'Sumatriptan', dosage: '50 mg', frequency: 'قرص عند بداية نوبة الصداع', duration: 'عند اللزوم', instructions: 'الحد الأقصى قرصان في اليوم' },
      ],
      advice: ['تنظيم ساعات النوم، تجنب محفزات الصداع، وتدوين تكرار النوبات.'],
    },
  },
  {
    id: 'neurosurgery',
    category: 'surgical',
    nameAr: 'جراحة الدماغ والأعصاب والعمود الفقري',
    nameEn: 'Neurosurgery & Spine',
    anatomyModel: 'neuro_brain_spine',
    supportsProcedures: true,
    defaultProcedures: [
      { name: 'حقن جذور الأعصاب فوق الجافية (Epidural Block)', nameEn: 'Lumbar Epidural Steroid Injection', category: 'injection', defaultFee: 180000 },
    ],
    quickTemplates: {
      chiefComplaints: ['انزلاق غضروفي قطني مع ألم الساق', 'ضغط على الحبل الشوكي العنقي', 'متابعة ما بعد جراحة العمود الفقري'],
      examinations: ['Positive Straight Leg Raise (SLR) at 40 degrees, mild L5/S1 sensory hypoesthesia, intact sphincter tone.'],
      diagnoses: ['Lumbar Disc Herniation with Radiculopathy (M51.16)', 'Lumbar Spinal Stenosis (M48.06)', 'Cervical Myelopathy (G99.2)'],
      labs: ['CBC', 'PT / PTT / INR', 'FBS'],
      radiology: ['Lumbosacral Spine MRI', 'Cervical Spine MRI', 'Brain CT Scan'],
      medications: [
        { drugName: 'Gabapentin', dosage: '300 mg', frequency: 'مرتين يومياً', duration: '30 يوم', instructions: 'مساءً وصباحاً' },
        { drugName: 'Etoricoxib', dosage: '90 mg', frequency: 'مرة واحدة يومياً', duration: '10 أيام', instructions: 'بعد الطعام' },
      ],
      advice: ['تجنب حمل الأوزان الثقيلة والانحناء المفاجئ، ومراجعة الطوارئ فوراً عند ضعف القدم المفاجئ.'],
    },
  },
  {
    id: 'ophthalmology',
    category: 'surgical',
    nameAr: 'طب وجراحة العيون',
    nameEn: 'Ophthalmology',
    anatomyModel: 'ocular_eye',
    supportsProcedures: true,
    defaultProcedures: [
      { name: 'فحص قاع العين والشبكية OCT', nameEn: 'Retinal OCT Scan', category: 'general_procedure', defaultFee: 50000 },
      { name: 'قياس ضغط العين والمجال البصري', nameEn: 'Tonometry & Perimetry', category: 'general_procedure', defaultFee: 30000 },
    ],
    quickTemplates: {
      chiefComplaints: ['تشوش وضبابية الرؤية', 'احمرار وحكة في العين', 'جفاف وحرقة العين', 'متابعة اعتلال الشبكية السكري'],
      examinations: ['Visual acuity 6/9 OD, 6/9 OS. Anterior segment quiet, clear cornea, normal IOP 15 mmHg, normal optic disc cup-to-disc ratio.'],
      diagnoses: ['Allergic Conjunctivitis (H10.1)', 'Dry Eye Syndrome (H04.12)', 'Senile Cataract (H25.9)', 'Primary Open-Angle Glaucoma (H40.11)'],
      labs: ['HbA1c', 'Fasting Blood Sugar'],
      radiology: ['Macular OCT', 'B-Scan Ocular Ultrasound'],
      medications: [
        { drugName: 'Sodium Hyaluronate 0.15% Eye Drops', dosage: 'قطرة واحدة', frequency: '4 مرات يومياً', duration: '30 يوم', instructions: 'قطرات مرطبة' },
        { drugName: 'Moxifloxacin 0.5% Eye Drops', dosage: 'قطرة واحدة', frequency: '3 مرات يومياً', duration: '7 أيام', instructions: 'عدم ملامسة طرف القطارة للعين' },
      ],
      advice: ['إراحة العين من الشاشات كل 20 دقيقة وعدم فرك العينين.'],
    },
  },
  {
    id: 'orthopedics',
    category: 'surgical',
    nameAr: 'جراحة العظام والمفاصل والكسور',
    nameEn: 'Orthopedics & Traumatology',
    anatomyModel: 'orthopedic_msk',
    supportsProcedures: true,
    defaultProcedures: [
      { name: 'حقن مفصل الركبة (PRP / Hyaluronic)', nameEn: 'Intra-articular Knee Injection', category: 'injection', defaultFee: 120000 },
      { name: 'تجبير وتثبيت كسر', nameEn: 'Fracture Casting & Splinting', category: 'general_procedure', defaultFee: 60000 },
    ],
    quickTemplates: {
      chiefComplaints: ['ألم وتورم في مفصل الركبة', 'ألم أسفل الظهر يمتد للساق', 'إصابة رياضية في الكتف', 'محدودية حركة المفصل'],
      examinations: ['Mild joint effusion, medial joint line tenderness, negative Lachman test, intact distal neurovascular status.'],
      diagnoses: ['Primary Gonarthrosis / Knee OA (M17.1)', 'Lumbar Disc Herniation (M51.2)', 'ACL Sprain / Tear (S83.5)', 'Rotator Cuff Syndrome (M75.1)'],
      labs: ['Uric Acid', 'Vitamin D3', 'Calcium', 'CRP & ESR'],
      radiology: ['Knee X-Ray AP/Lateral', 'Lumbar Spine MRI', 'Knee MRI'],
      medications: [
        { drugName: 'Celecoxib', dosage: '200 mg', frequency: 'مرة واحدة يومياً', duration: '10 أيام', instructions: 'بعد الطعام' },
        { drugName: 'Cholecalciferol (Vitamin D3)', dosage: '50,000 IU', frequency: 'كبسولة أسبوعياً', duration: '8 أسابيع', instructions: 'مع وجبة دسمة' },
      ],
      advice: ['تمارين تقوية العضلات الرباعية، تخفيف الوزن، وتجنب صعود السلالم بكثرة.'],
    },
  },
  {
    id: 'general_surgery',
    category: 'surgical',
    nameAr: 'الجراحة العامة والمناظير',
    nameEn: 'General & Laparoscopic Surgery',
    anatomyModel: 'surgical_visceral',
    supportsProcedures: true,
    defaultProcedures: [
      { name: 'رفع غرز وتضميد جراحي متقدم', nameEn: 'Surgical Dressing & Suture Removal', category: 'general_procedure', defaultFee: 25000 },
      { name: 'استئصال كيس دهني / خزعة جراحية', nameEn: 'Excisional Biopsy / Cyst Removal', category: 'general_procedure', defaultFee: 100000 },
    ],
    quickTemplates: {
      chiefComplaints: ['ألم في الربع العلوي الأيمن من البطن', 'فتق إربي أو سري', 'كتلة تحت الجلد', 'ألم حاد في أسفل البطن الأيمن'],
      examinations: ['Abdomen soft, mild RUQ tenderness, positive Murphy sign, normal bowel sounds, no generalized guarding.'],
      diagnoses: ['Calculous Cholecystitis (K80.1)', 'Inguinal Hernia (K40.9)', 'Acute Appendicitis (K35.8)', 'Lipoma (D17.9)'],
      labs: ['CBC', 'LFTs & Bilirubin', 'Amylase & Lipase', 'PT / INR'],
      radiology: ['Abdominal & Pelvic Ultrasound', 'Abdominal CT with Contrast'],
      medications: [
        { drugName: 'Cefixime', dosage: '400 mg', frequency: 'مرة واحدة يومياً', duration: '7 أيام', instructions: 'بعد الطعام' },
        { drugName: 'Paracetamol', dosage: '1000 mg', frequency: 'كل 8 ساعات عند الألم', duration: '5 أيام', instructions: 'الحد الأقصى 4 غرام يومياً' },
      ],
      advice: ['تجنب الأطعمة الدسمة والمقلية، ومراجعة الطوارئ عند ارتفاع الحرارة أو القيء المستمر.'],
    },
  },
  {
    id: 'ent',
    category: 'surgical',
    nameAr: 'الأنف والأذن والحنجرة',
    nameEn: 'Otolaryngology (ENT)',
    anatomyModel: 'ent_airway',
    supportsProcedures: true,
    defaultProcedures: [
      { name: 'تنظير الأنف والبلعوم المرن', nameEn: 'Flexible Nasopharyngoscopy', category: 'general_procedure', defaultFee: 40000 },
      { name: 'غسيل الأذن المجهري', nameEn: 'Microscopic Ear Suction/Irrigation', category: 'general_procedure', defaultFee: 25000 },
    ],
    quickTemplates: {
      chiefComplaints: ['انسداد الأنف المزمن', 'ألم في الأذن ونقص السمع', 'التهاب اللوزتين المتكرر', 'دوار دهليزي'],
      examinations: ['Bilateral hypertrophied inferior turbinates, pale nasal mucosa, clear external auditory canals, intact tympanic membranes.'],
      diagnoses: ['Acute Sinusitis (J01.9)', 'Allergic Rhinitis (J30.4)', 'Acute Tonsillitis (J03.9)', 'Benign Paroxysmal Positional Vertigo (H81.1)'],
      labs: ['CBC', 'IgE Total'],
      radiology: ['Sinuses CT Scan', 'Pure Tone Audiometry'],
      medications: [
        { drugName: 'Mometasone Furoate Nasal Spray', dosage: 'بختان في كل فتحة', frequency: 'مرة واحدة يومياً', duration: '30 يوم', instructions: 'توجيه البخاخ للخارج' },
        { drugName: 'Betahistine', dosage: '16 mg', frequency: 'مرتين يومياً', duration: '14 يوم', instructions: 'بعد الطعام' },
      ],
      advice: ['غسيل الأنف بالمحلول الملحي وتجنب الغبار والعطور القوية.'],
    },
  },
  {
    id: 'urology',
    category: 'surgical',
    nameAr: 'جراحة الكلى والمسالك البولية',
    nameEn: 'Urology',
    anatomyModel: 'urology_renal',
    supportsProcedures: true,
    defaultProcedures: [
      { name: 'سونار الكلى والمثانة والبروستات', nameEn: 'KUB & Prostate Ultrasound', category: 'general_procedure', defaultFee: 35000 },
    ],
    quickTemplates: {
      chiefComplaints: ['مغص كلوي حاد', 'حرقة وتكرار التبول', 'صعوبة التبول الليلي'],
      examinations: ['Right renal angle tenderness, soft non-tender suprapubic area, normal external genitalia.'],
      diagnoses: ['Renal / Ureteric Calculus (N20.1)', 'Urinary Tract Infection (N39.0)', 'Benign Prostatic Hyperplasia (N40)'],
      labs: ['General Urine Exam & Culture', 'Serum Creatinine & Urea', 'Total PSA'],
      radiology: ['KUB Ultrasound', 'Non-Contrast CT KUB'],
      medications: [
        { drugName: 'Tamsulosin', dosage: '0.4 mg', frequency: 'كبسولة واحدة مساءً', duration: '30 يوم', instructions: 'بعد العشاء بنصف ساعة' },
        { drugName: 'Nitrofurantoin', dosage: '100 mg', frequency: 'مرتين يومياً', duration: '7 أيام', instructions: 'مع الطعام' },
      ],
      advice: ['شرب 2.5 إلى 3 لتر من الماء يومياً وتقليل الأملاح والمشروبات الغازية.'],
    },
  },
  {
    id: 'obgyn',
    category: 'pediatrics_women',
    nameAr: 'النسائية والتوليد',
    nameEn: 'Obstetrics & Gynecology',
    anatomyModel: 'obgyn_pelvic',
    supportsProcedures: true,
    defaultProcedures: [
      { name: 'سونار متابعة الحمل والجنين (Obstetric US)', nameEn: 'Obstetric Ultrasound', category: 'general_procedure', defaultFee: 35000 },
    ],
    quickTemplates: {
      chiefComplaints: ['متابعة الحمل الدوري', 'اضطراب الدورة الشهرية', 'تكيس المبايض', 'ألم أسفل الحوض'],
      examinations: ['Abdomen soft, fundal height matches gestational age, positive fetal heart activity, normal BP, no pedal edema.'],
      diagnoses: ['Normal Pregnancy Supervision (Z34.9)', 'Polycystic Ovarian Syndrome (E28.2)', 'Iron Deficiency Anemia in Pregnancy (O99.0)'],
      labs: ['CBC', 'Blood Group & Rh', 'TSH', 'FSH / LH / Prolactin', 'Urine Exam'],
      radiology: ['Pelvic / Transvaginal Ultrasound', 'Fetal Doppler Ultrasound'],
      medications: [
        { drugName: 'Folic Acid', dosage: '5 mg', frequency: 'قرص واحد يومياً', duration: '30 يوم', instructions: 'صباحاً' },
        { drugName: 'Ferrous Bisglycinate + Vit C', dosage: '1 Capsule', frequency: 'مرة واحدة يومياً', duration: '30 يوم', instructions: 'بعيداً عن الشاي والقهوة بساعتين' },
      ],
      advice: ['الالتزام بالفيتامينات الدورية وتجنب أي دواء دون استشارة الطبيبة.'],
    },
  },
  {
    id: 'internal_medicine',
    category: 'internal_medical',
    nameAr: 'الطب الباطني والغدد الصماء',
    nameEn: 'Internal Medicine & Endocrinology',
    anatomyModel: 'surgical_visceral',
    supportsProcedures: false,
    quickTemplates: {
      chiefComplaints: ['متابعة السكري التراكمي', 'إرهاق عام وخمول الغدة الدرقية', 'آلام المعدة والارتجاع المريئي', 'ارتفاع الضغط والكوليسترول'],
      examinations: ['Conscious, alert, no pallor or jaundice, clear chest, normal heart sounds, soft non-tender abdomen.'],
      diagnoses: ['Type 2 Diabetes Mellitus (E11.9)', 'Primary Hypothyroidism (E03.9)', 'GERD (K21.9)', 'Hyperlipidemia (E78.5)'],
      labs: ['HbA1c', 'Fasting Blood Glucose', 'TSH & Free T4', 'CBC', 'LFTs & RFTs'],
      radiology: ['Abdominal Ultrasound'],
      medications: [
        { drugName: 'Metformin XR', dosage: '1000 mg', frequency: 'مرة واحدة مساءً', duration: '30 يوم', instructions: 'مع وجبة العشاء' },
        { drugName: 'Esomeprazole', dosage: '40 mg', frequency: 'مرة واحدة صباحاً', duration: '14 يوم', instructions: 'قبل الإفطار بـ 30 دقيقة' },
      ],
      advice: ['تنظيم الوجبات، ممارسة الرياضة المنتظمة، ومراقبة السكر والضغط.'],
    },
  },
  {
    id: 'gastroenterology',
    category: 'internal_medical',
    nameAr: 'أمراض الجهاز الهضمي والكبد',
    nameEn: 'Gastroenterology & Hepatology',
    anatomyModel: 'surgical_visceral',
    supportsProcedures: true,
    defaultProcedures: [
      { name: 'ناظور المعدة العلوي (OGD Endoscopy)', nameEn: 'Upper GI Endoscopy', category: 'general_procedure', defaultFee: 150000 },
      { name: 'ناظور القولون (Colonoscopy)', nameEn: 'Colonoscopy', category: 'general_procedure', defaultFee: 200000 },
    ],
    quickTemplates: {
      chiefComplaints: ['حموضة وارتجاع مريئي', 'ألم شرسوفي ونفخة', 'اضطراب القولون العصبي', 'ارتفاع إنزيمات الكبد'],
      examinations: ['Mild epigastric tenderness, no hepatosplenomegaly, no ascites, normal bowel sounds.'],
      diagnoses: ['GERD (K21.9)', 'Helicobacter Pylori Gastritis (K29.7)', 'Irritable Bowel Syndrome (K58.9)', 'Non-Alcoholic Fatty Liver Disease (K76.0)'],
      labs: ['H. Pylori Stool Antigen', 'LFTs & Bilirubin', 'CBC', 'Celiac Panel'],
      radiology: ['Abdominal & Hepatobiliary Ultrasound'],
      medications: [
        { drugName: 'Pantoprazole', dosage: '40 mg', frequency: 'مرة واحدة صباحاً', duration: '28 يوم', instructions: 'قبل الإفطار بنصف ساعة' },
        { drugName: 'Mebeverine', dosage: '200 mg', frequency: 'مرتين يومياً', duration: '14 يوم', instructions: 'قبل الطعام بـ 20 دقيقة' },
      ],
      advice: ['تجنب البهارات الحارة، الكافيين الزائد، والأكل قبل النوم بساعتين.'],
    },
  },
  {
    id: 'pulmonology',
    category: 'internal_medical',
    nameAr: 'الأمراض الصدرية والتنفسية',
    nameEn: 'Pulmonology & Respiratory Medicine',
    anatomyModel: 'pulmonary_lungs',
    supportsProcedures: true,
    defaultProcedures: [
      { name: 'فحص وظائف الرئة (Spirometry PFT)', nameEn: 'Pulmonary Function Test', category: 'general_procedure', defaultFee: 40000 },
    ],
    quickTemplates: {
      chiefComplaints: ['ضيق تنفس وصفير صدري', 'سعال مزمن', 'نوبة ربو تحسسي'],
      examinations: ['Bilateral expiratory wheezes, prolonged expiratory phase, SpO2 97% on room air.'],
      diagnoses: ['Bronchial Asthma (J45.909)', 'COPD (J44.9)', 'Acute Bronchitis (J20.9)'],
      labs: ['CBC', 'CRP', 'IgE Total'],
      radiology: ['Chest X-Ray PA', 'High-Resolution Chest CT (HRCT)'],
      medications: [
        { drugName: 'Budesonide / Formoterol Inhaler', dosage: '160/4.5 mcg', frequency: 'بختان مرتين يومياً', duration: '30 يوم', instructions: 'المضمضة بالماء بعد الاستخدام' },
        { drugName: 'Montelukast', dosage: '10 mg', frequency: 'قرص واحد مساءً', duration: '30 يوم', instructions: 'قبل النوم' },
      ],
      advice: ['تجنب التدخين والغبار والالتزام بطريقة استخدام البخاخ الصحيحة.'],
    },
  },
  {
    id: 'endocrinology',
    category: 'internal_medical',
    nameAr: 'الغدد الصماء والسكري',
    nameEn: 'Endocrinology & Diabetes',
    anatomyModel: 'surgical_visceral',
    supportsProcedures: false,
    quickTemplates: {
      chiefComplaints: ['ارتفاع السكر التراكمي', 'اضطراب الغدة الدرقية', 'زيادة الوزن ومقاومة الإنسولين'],
      examinations: ['Thyroid gland non-enlarged, no nodules palpated, intact foot monofilament sensation.'],
      diagnoses: ['Type 2 Diabetes Mellitus (E11.9)', 'Primary Hypothyroidism (E03.9)', 'Insulin Resistance / Metabolic Syndrome (E88.81)'],
      labs: ['HbA1c', 'FBS', 'TSH, Free T3, Free T4', 'Lipid Profile', 'Urine Albumin/Creatinine Ratio'],
      radiology: ['Thyroid Ultrasound'],
      medications: [
        { drugName: 'Empagliflozin', dosage: '10 mg', frequency: 'مرة واحدة صباحاً', duration: '30 يوم', instructions: 'مع شرب كمية كافية من الماء' },
        { drugName: 'Levothyroxine', dosage: '50 mcg', frequency: 'مرة واحدة على الريق', duration: '30 يوم', instructions: 'قبل الإفطار بـ 45 دقيقة' },
      ],
      advice: ['متابعة قياس السكر الصائم وبعد الأكل بساعتين وتقليل السكريات البسيطة.'],
    },
  },
  {
    id: 'psychiatry',
    category: 'internal_medical',
    nameAr: 'الطب النفسي والصحة السلوكية',
    nameEn: 'Psychiatry & Behavioral Health',
    anatomyModel: 'neuro_brain_spine',
    supportsProcedures: false,
    quickTemplates: {
      chiefComplaints: ['قلق وتوتر مستمر', 'اضطراب النوم والأرق', 'نوبات هلع', 'مزاج اكتئابي'],
      examinations: ['Cooperative, well-groomed, coherent speech, euthymic/anxious affect, no suicidal ideation.'],
      diagnoses: ['Generalized Anxiety Disorder (F41.1)', 'Major Depressive Disorder (F32.9)', 'Panic Disorder (F41.0)', 'Primary Insomnia (G47.00)'],
      labs: ['TSH', 'Vitamin B12', 'Vitamin D3', 'CBC'],
      radiology: [],
      medications: [
        { drugName: 'Escitalopram', dosage: '10 mg', frequency: 'مرة واحدة صباحاً', duration: '30 يوم', instructions: 'عدم إيقاف الدواء فجأة' },
      ],
      advice: ['الالتزام بالعلاج السلوكي وتنظيم مواعيد النوم والنشاط البدني.'],
    },
  },
  {
    id: 'family_medicine',
    category: 'internal_medical',
    nameAr: 'طب الأسرة والرعاية الأولية',
    nameEn: 'Family Medicine',
    anatomyModel: 'cardiac_heart',
    supportsProcedures: false,
    quickTemplates: {
      chiefComplaints: ['فحص دوري شامل', 'التهاب مجاري تنفسية عليا', 'متابعة الضغط والسكري'],
      examinations: ['General condition good, stable vitals, clear chest, normal heart sounds.'],
      diagnoses: ['General Medical Examination (Z00.0)', 'Acute Upper Respiratory Infection (J06.9)', 'Essential Hypertension (I10)'],
      labs: ['CBC', 'FBS', 'HbA1c', 'Lipid Profile', 'General Urine Exam'],
      radiology: ['Chest X-Ray'],
      medications: [
        { drugName: 'Paracetamol', dosage: '500 mg', frequency: 'كل 8 ساعات عند الحاجة', duration: '5 أيام', instructions: 'بعد الطعام' },
      ],
      advice: ['الوقاية والفحص الدوري السنوي والحفاظ على نمط حياة صحي.'],
    },
  },
  {
    id: 'nephrology',
    category: 'internal_medical',
    nameAr: 'أمراض الكلى وارتفاع الضغط',
    nameEn: 'Nephrology',
    anatomyModel: 'urology_renal',
    supportsProcedures: false,
    quickTemplates: {
      chiefComplaints: ['ارتفاع وظائف الكلى', 'زلال في البول', 'ارتفاع ضغط الدم المقاوم'],
      examinations: ['Mild periorbital/pedal edema, BP monitored, no asterixis.'],
      diagnoses: ['Chronic Kidney Disease Stage 3 (N18.3)', 'Diabetic Nephropathy (E11.21)', 'Essential Hypertension (I10)'],
      labs: ['Serum Creatinine, Urea, eGFR', 'Electrolytes (Na, K, Ca, PO4)', 'Urine Protein/Creatinine Ratio', 'CBC'],
      radiology: ['Renal & Bladder Ultrasound with Doppler'],
      medications: [
        { drugName: 'Valsartan', dosage: '80 mg', frequency: 'مرة واحدة يومياً', duration: '30 يوم', instructions: 'متابعة البوتاسيوم ووظائف الكلى' },
      ],
      advice: ['تجنب المسكنات من عائلة NSAIDs تماماً وتنظيم شرب السوائل حسب إرشاد الطبيب.'],
    },
  },
  {
    id: 'rheumatology',
    category: 'internal_medical',
    nameAr: 'أمراض المفاصل والروماتيزم',
    nameEn: 'Rheumatology',
    anatomyModel: 'orthopedic_msk',
    supportsProcedures: true,
    defaultProcedures: [
      { name: 'حقن مفصلي موضعي مضاد للالتهاب', nameEn: 'Intra-articular Steroid Injection', category: 'injection', defaultFee: 80000 },
    ],
    quickTemplates: {
      chiefComplaints: ['تيبس صباحي في مفاصل اليدين', 'آلام مفاصل متعددة', 'ارتفاع حمض اليوريك'],
      examinations: ['Symmetric PIP/MCP joint tenderness and mild synovitis, preserved grip strength.'],
      diagnoses: ['Rheumatoid Arthritis (M06.9)', 'Systemic Lupus Erythematosus (M32.9)', 'Gouty Arthritis (M10.9)'],
      labs: ['RF & Anti-CCP', 'ANA Profile', 'CRP & ESR', 'Uric Acid', 'CBC & LFTs'],
      radiology: ['Hands & Wrists X-Ray'],
      medications: [
        { drugName: 'Celecoxib', dosage: '200 mg', frequency: 'مرة واحدة يومياً', duration: '14 يوم', instructions: 'بعد الطعام' },
      ],
      advice: ['العلاج الطبيعي اللطيف والمتابعة الدورية لتحاليل الكبد والدم.'],
    },
  },
];

export const SPECIALTIES: SpecialtyConfig[] = RAW_SPECIALTIES.map((sp) => {
  const expanded = getSpecialtyExpandedCatalog(sp.id);
  const mergedDiagnoses = Array.from(
    new Set([
      ...(sp.quickTemplates?.diagnoses || []),
      ...expanded.diagnoses.slice(0, 60).map((d) => d.labelEn),
    ])
  );
  const mergedMeds = [
    ...(sp.quickTemplates?.medications || []),
    ...expanded.medications.slice(0, 40).map((m) => ({
      drugName: m.labelAr,
      dosage: m.dosage || '',
      frequency: m.frequency || 'مرتين يومياً',
      duration: m.duration || '7 أيام',
      instructions: m.instructions,
    })),
  ];

  return {
    ...sp,
    diagnosesTemplates: mergedDiagnoses,
    commonMedications: mergedMeds,
    commonDiagnostics: [
      ...(sp.quickTemplates?.labs || []).map((name) => ({
        type: 'lab' as const,
        name,
        urgency: 'routine' as const,
      })),
      ...(sp.quickTemplates?.radiology || []).map((name) => ({
        type: 'radiology' as const,
        name,
        urgency: 'routine' as const,
      })),
    ],
  };
});

export function getSpecialtyById(id?: SpecialtyId): SpecialtyConfig {
  return SPECIALTIES.find((item) => item.id === id) || SPECIALTIES[0];
}

export function getSpecialtyConfig(id?: SpecialtyId): SpecialtyConfig {
  return getSpecialtyById(id);
}

/**
 * Dual-mode specialty + 3,500-term catalog lookup used by SmartAutocompleteInput
 */
export function getSpecialtySuggestions(
  specialtyId: SpecialtyId,
  field: ClinicalFieldKey,
  query = ''
): AutocompleteItem[] {
  const specialty = getSpecialtyById(specialtyId);
  const q = query.trim().toLowerCase();
  const results: AutocompleteItem[] = [];
  const seen = new Set<string>();

  const pushUnique = (item: AutocompleteItem) => {
    const key = item.value.trim().toLowerCase();
    if (!key || seen.has(key)) return;
    if (
      q &&
      !`${item.value} ${item.labelAr || ''} ${item.labelEn || ''} ${item.icdCode || ''} ${item.defaultDoseOrDetail || ''}`
        .toLowerCase()
        .includes(q)
    ) {
      return;
    }
    seen.add(key);
    results.push(item);
  };

  // 1. Specialty curated quick templates first
  if (field === 'complaint' || field === 'history') {
    (specialty.quickTemplates?.chiefComplaints || []).forEach((cc, idx) =>
      pushUnique({
        id: `sp-cc-${specialty.id}-${idx}`,
        value: cc,
        labelAr: cc,
        category: specialty.nameAr,
      })
    );
  } else if (field === 'examination') {
    [
      ...(specialty.quickTemplates?.examinations || []),
      ...(specialty.examinationTemplates || []),
    ].forEach((ex, idx) =>
      pushUnique({
        id: `sp-ex-${specialty.id}-${idx}`,
        value: ex,
        category: 'فحص سريري',
      })
    );
  } else if (field === 'diagnosis' || field === 'preliminary_diagnosis') {
    (specialty.quickTemplates?.diagnoses || []).forEach((dx, idx) => {
      const codeMatch = dx.match(/\(([A-Z0-9.]+)\)/);
      pushUnique({
        id: `sp-dx-${specialty.id}-${idx}`,
        value: dx,
        icdCode: codeMatch?.[1],
        category: specialty.nameAr,
      });
    });
  } else if (field === 'medication') {
    (specialty.quickTemplates?.medications || []).forEach((med, idx) =>
      pushUnique({
        id: `sp-rx-${specialty.id}-${idx}`,
        value: med.drugName,
        dosage: med.dosage,
        frequency: med.frequency,
        duration: med.duration,
        instructions: med.instructions,
        defaultDoseOrDetail: `${med.dosage} • ${med.frequency} • ${med.duration}`,
        category: 'بروتوكول الاختصاص',
      })
    );
  } else if (field === 'lab' || field === 'radiology' || field === 'diagnostic') {
    if (field !== 'radiology') {
      (specialty.quickTemplates?.labs || []).forEach((lab, idx) =>
        pushUnique({
          id: `sp-lab-${specialty.id}-${idx}`,
          value: lab,
          diagnosticType: 'lab',
          category: 'مختبر (Lab)',
        })
      );
    }
    if (field !== 'lab') {
      (specialty.quickTemplates?.radiology || []).forEach((rad, idx) =>
        pushUnique({
          id: `sp-rad-${specialty.id}-${idx}`,
          value: rad,
          diagnosticType: 'radiology',
          category: 'أشعة (Radiology)',
        })
      );
    }
  } else if (field === 'procedure') {
    (specialty.defaultProcedures || []).forEach((proc, idx) =>
      pushUnique({
        id: `sp-proc-${specialty.id}-${idx}`,
        value: proc.name,
        labelAr: proc.name,
        labelEn: proc.nameEn,
        procedureCategory: proc.category,
        defaultFee: proc.defaultFee,
        defaultDoseOrDetail: proc.defaultFee
          ? `${proc.defaultFee.toLocaleString()} IQD`
          : proc.nameEn,
        category: 'إجراء سريري',
      })
    );
  } else if (field === 'advice') {
    (specialty.quickTemplates?.advice || []).forEach((adv, idx) =>
      pushUnique({
        id: `sp-adv-${specialty.id}-${idx}`,
        value: adv,
        category: 'توصيات الطبيب',
      })
    );
  }

  // 2. Expanded 3,500+ clinical catalog items
  const catalogCategoryMap: Partial<Record<ClinicalFieldKey, CatalogTermCategory>> = {
    complaint: 'complaint',
    history: 'complaint',
    diagnosis: 'diagnosis',
    preliminary_diagnosis: 'diagnosis',
    medication: 'medication',
    lab: 'lab',
    radiology: 'radiology',
  };

  if (field === 'diagnostic') {
    const labs = searchClinicalCatalog({ query, category: 'lab', specialtyId, limit: 15 });
    const rads = searchClinicalCatalog({ query, category: 'radiology', specialtyId, limit: 15 });
    [...labs, ...rads].forEach((entry) =>
      pushUnique({
        id: entry.id,
        value: entry.labelEn,
        labelAr: entry.labelAr,
        labelEn: entry.labelEn,
        diagnosticType: entry.category === 'radiology' ? 'radiology' : 'lab',
        defaultDoseOrDetail: entry.labelAr,
        category: entry.category === 'radiology' ? 'أشعة' : 'مختبر',
      })
    );
  } else if (catalogCategoryMap[field]) {
    const matches = searchClinicalCatalog({
      query,
      category: catalogCategoryMap[field],
      specialtyId,
      limit: 25,
    });
    matches.forEach((entry) =>
      pushUnique({
        id: entry.id,
        value:
          entry.category === 'complaint'
            ? entry.labelAr
            : entry.category === 'medication'
              ? entry.labelAr.split('—')[0].trim()
              : entry.labelEn,
        labelAr: entry.labelAr,
        labelEn: entry.labelEn,
        icdCode: entry.code,
        dosage: entry.dosage,
        frequency: entry.frequency,
        duration: entry.duration,
        instructions: entry.instructions,
        defaultDoseOrDetail:
          entry.category === 'medication'
            ? `${entry.frequency || ''} • ${entry.duration || ''}`
            : entry.labelAr,
        category: entry.code || specialty.nameAr,
      })
    );
  }

  return results;
}
