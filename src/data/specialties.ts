import { SpecialtyConfig, SpecialtyId } from '@/types/logos';
import { getSpecialtyExpandedCatalog } from './catalogExpansion';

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
    ],
    defaultProcedures: [
      { name: 'تخطيط القلب الكهربائي (ECG)', nameEn: '12-Lead ECG', category: 'general_procedure', defaultFee: 15000 },
      { name: 'فحص الإيكو للقلب (Echocardiography)', nameEn: 'Transthoracic Echo', category: 'general_procedure', defaultFee: 50000 },
    ],
    quickTemplates: {
      chiefComplaints: ['ألم ضاغط في الصدر', 'خفقان متكرر', 'ضيق تنفس عند الجهد', 'ارتفاع ضغط الدم غير المسيطر'],
      diagnoses: ['Essential Hypertension (I10)', 'Stable Angina Pectoris (I20.9)', 'Heart Failure (I50.9)', 'Atrial Fibrillation (I48)'],
      labs: ['Troponin I', 'BNP / NT-proBNP', 'Lipid Profile', 'HbA1c', 'Renal Function & Electrolytes'],
      radiology: ['Echocardiography', 'Chest X-Ray PA', 'Coronary CT Angiography'],
      medications: [
        { drugName: 'Bisoprolol', dosage: '5 mg', frequency: 'مرة واحدة صباحاً', duration: '30 يوم', instructions: 'قياس النبض والضغط بانتظام' },
        { drugName: 'Atorvastatin', dosage: '20 mg', frequency: 'مرة واحدة مساءً', duration: '30 يوم', instructions: 'بعد العشاء' },
        { drugName: 'Aspirin Protect', dosage: '100 mg', frequency: 'مرة واحدة يومياً', duration: '30 يوم', instructions: 'بعد الغداء' },
      ],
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
    ],
    defaultProcedures: [
      { name: 'حشوة ضوئية تجميلية (Composite)', nameEn: 'Composite Restoration', category: 'dental_procedure', defaultFee: 50000 },
      { name: 'حشوة جذر (Root Canal Treatment)', nameEn: 'Endodontic RCT', category: 'dental_procedure', defaultFee: 125000 },
      { name: 'تنظيف وتلميع الأسنان (Scaling)', nameEn: 'Ultrasonic Scaling & Polishing', category: 'dental_procedure', defaultFee: 35000 },
      { name: 'زراعة سن تيتانيوم (Dental Implant)', nameEn: 'Titanium Implant', category: 'dental_procedure', defaultFee: 500000 },
    ],
    quickTemplates: {
      chiefComplaints: ['ألم حاد في الضرس مع البارد/الحار', 'تورم في اللثة', 'كسر في التاج السني', 'رغبة بتبييض وتجميل الأسنان'],
      diagnoses: ['Acute Pulpitis (K04.0)', 'Dental Caries (K02.9)', 'Chronic Periodontitis (K05.3)', 'Periapical Abscess (K04.7)'],
      labs: ['CBC', 'Bleeding & Clotting Time', 'Random Blood Sugar'],
      radiology: ['Periapical X-Ray', 'OPG Panoramic X-Ray', 'CBCT 3D Jaw Scan'],
      medications: [
        { drugName: 'Amoxicillin + Clavulanic Acid', dosage: '1000 mg', frequency: 'مرتين يومياً', duration: '5 أيام', instructions: 'بعد الطعام' },
        { drugName: 'Ibuprofen', dosage: '400 mg', frequency: 'عند الحاجة كل 8 ساعات', duration: '4 أيام', instructions: 'بعد الأكل' },
        { drugName: 'Chlorhexidine Mouthwash 0.12%', dosage: '15 ml', frequency: 'مضمضة مرتين يومياً', duration: '7 أيام', instructions: 'عدم البلع' },
      ],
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
      diagnoses: ['Acne Vulgaris (L70.0)', 'Melasma (L81.1)', 'Androgenetic Alopecia (L64.9)', 'Atopic Dermatitis (L20.9)'],
      labs: ['Serum Ferritin', 'Vitamin D3', 'Zinc Level', 'TSH', 'Liver Function Tests'],
      radiology: [],
      medications: [
        { drugName: 'Doxycycline', dosage: '100 mg', frequency: 'مرة واحدة يومياً', duration: '30 يوم', instructions: 'مع كوب ماء كبير بعد الغداء' },
        { drugName: 'Adapalene 0.1% Gel', dosage: 'طبقة رقيقة', frequency: 'مرة واحدة ليلاً', duration: '30 يوم', instructions: 'استخدام واقي شمس صباحاً' },
      ],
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
      diagnoses: ['Acute Upper Respiratory Infection (J06.9)', 'Acute Gastroenteritis (A09)', 'Acute Bronchiolitis (J21.9)', 'Acute Otitis Media (H66.9)'],
      labs: ['CBC + Differential', 'CRP', 'General Stool Exam', 'General Urine Exam'],
      radiology: ['Chest X-Ray'],
      medications: [
        { drugName: 'Paracetamol Suspension (120mg/5ml)', dosage: '15 mg/kg/dose', frequency: 'كل 6 ساعات عند الحرارة', duration: '3 أيام', instructions: 'رج العبوة جيداً قبل الاستخدام' },
        { drugName: 'ORS Oral Rehydration Salts', dosage: 'كيس في 200 مل ماء', frequency: 'بعد كل إسهال', duration: '3 أيام', instructions: 'إعطاء رشفات متكررة' },
      ],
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
      diagnoses: ['Migraine without Aura (G43.0)', 'Peripheral Neuropathy (G62.9)', 'Cervical Radiculopathy (M54.12)', 'Epilepsy (G40.9)'],
      labs: ['Vitamin B12', 'HbA1c', 'TSH', 'Electrolytes'],
      radiology: ['Brain MRI with Contrast', 'Cervical Spine MRI'],
      medications: [
        { drugName: 'Pregabalin', dosage: '75 mg', frequency: 'مرتين يومياً', duration: '30 يوم', instructions: 'قد يسبب النعاس' },
        { drugName: 'Sumatriptan', dosage: '50 mg', frequency: 'قرص عند بداية نوبة الصداع', duration: 'عند اللزوم', instructions: 'الحد الأقصى قرصان في اليوم' },
      ],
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
      diagnoses: ['Allergic Conjunctivitis (H10.1)', 'Dry Eye Syndrome (H04.12)', 'Senile Cataract (H25.9)', 'Primary Open-Angle Glaucoma (H40.11)'],
      labs: ['HbA1c', 'Fasting Blood Sugar'],
      radiology: ['Macular OCT', 'B-Scan Ocular Ultrasound'],
      medications: [
        { drugName: 'Sodium Hyaluronate 0.15% Eye Drops', dosage: 'قطرة واحدة', frequency: '4 مرات يومياً', duration: '30 يوم', instructions: 'قطرات مرطبة' },
        { drugName: 'Moxifloxacin 0.5% Eye Drops', dosage: 'قطرة واحدة', frequency: '3 مرات يومياً', duration: '7 أيام', instructions: 'عدم ملامسة طرف القطارة للعين' },
      ],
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
      diagnoses: ['Primary Gonarthrosis / Knee OA (M17.1)', 'Lumbar Disc Herniation (M51.2)', 'ACL Sprain / Tear (S83.5)', 'Rotator Cuff Syndrome (M75.1)'],
      labs: ['Uric Acid', 'Vitamin D3', 'Calcium', 'CRP & ESR'],
      radiology: ['Knee X-Ray AP/Lateral', 'Lumbar Spine MRI', 'Knee MRI'],
      medications: [
        { drugName: 'Celecoxib', dosage: '200 mg', frequency: 'مرة واحدة يومياً', duration: '10 أيام', instructions: 'بعد الطعام' },
        { drugName: 'Cholecalciferol (Vitamin D3)', dosage: '50,000 IU', frequency: 'كبسولة أسبوعياً', duration: '8 أسابيع', instructions: 'مع وجبة دسمة' },
      ],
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
      diagnoses: ['Calculous Cholecystitis (K80.1)', 'Inguinal Hernia (K40.9)', 'Acute Appendicitis (K35.8)', 'Lipoma (D17.9)'],
      labs: ['CBC', 'LFTs & Bilirubin', 'Amylase & Lipase', 'PT / INR'],
      radiology: ['Abdominal & Pelvic Ultrasound', 'Abdominal CT with Contrast'],
      medications: [
        { drugName: 'Cefixime', dosage: '400 mg', frequency: 'مرة واحدة يومياً', duration: '7 أيام', instructions: 'بعد الطعام' },
        { drugName: 'Paracetamol', dosage: '1000 mg', frequency: 'كل 8 ساعات عند الألم', duration: '5 أيام', instructions: 'الحد الأقصى 4 غرام يومياً' },
      ],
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
      diagnoses: ['Acute Sinusitis (J01.9)', 'Allergic Rhinitis (J30.4)', 'Acute Tonsillitis (J03.9)', 'Benign Paroxysmal Positional Vertigo (H81.1)'],
      labs: ['CBC', 'IgE Total'],
      radiology: ['Sinuses CT Scan', 'Pure Tone Audiometry'],
      medications: [
        { drugName: 'Mometasone Furoate Nasal Spray', dosage: 'بختان في كل فتحة', frequency: 'مرة واحدة يومياً', duration: '30 يوم', instructions: 'توجيه البخاخ للخارج' },
        { drugName: 'Betahistine', dosage: '16 mg', frequency: 'مرتين يومياً', duration: '14 يوم', instructions: 'بعد الطعام' },
      ],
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
      diagnoses: ['Renal / Ureteric Calculus (N20.1)', 'Urinary Tract Infection (N39.0)', 'Benign Prostatic Hyperplasia (N40)'],
      labs: ['General Urine Exam & Culture', 'Serum Creatinine & Urea', 'Total PSA'],
      radiology: ['KUB Ultrasound', 'Non-Contrast CT KUB'],
      medications: [
        { drugName: 'Tamsulosin', dosage: '0.4 mg', frequency: 'كبسولة واحدة مساءً', duration: '30 يوم', instructions: 'بعد العشاء بنصف ساعة' },
        { drugName: 'Nitrofurantoin', dosage: '100 mg', frequency: 'مرتين يومياً', duration: '7 أيام', instructions: 'مع الطعام' },
      ],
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
      diagnoses: ['Normal Pregnancy Supervision (Z34.9)', 'Polycystic Ovarian Syndrome (E28.2)', 'Iron Deficiency Anemia in Pregnancy (O99.0)'],
      labs: ['CBC', 'Blood Group & Rh', 'TSH', 'FSH / LH / Prolactin', 'Urine Exam'],
      radiology: ['Pelvic / Transvaginal Ultrasound', 'Fetal Doppler Ultrasound'],
      medications: [
        { drugName: 'Folic Acid', dosage: '5 mg', frequency: 'قرص واحد يومياً', duration: '30 يوم', instructions: 'صباحاً' },
        { drugName: 'Ferrous Bisglycinate + Vit C', dosage: '1 Capsule', frequency: 'مرة واحدة يومياً', duration: '30 يوم', instructions: 'بعيداً عن الشاي والقهوة بساعتين' },
      ],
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
      diagnoses: ['Type 2 Diabetes Mellitus (E11.9)', 'Primary Hypothyroidism (E03.9)', 'GERD (K21.9)', 'Hyperlipidemia (E78.5)'],
      labs: ['HbA1c', 'Fasting Blood Glucose', 'TSH & Free T4', 'CBC', 'LFTs & RFTs'],
      radiology: ['Abdominal Ultrasound'],
      medications: [
        { drugName: 'Metformin XR', dosage: '1000 mg', frequency: 'مرة واحدة مساءً', duration: '30 يوم', instructions: 'مع وجبة العشاء' },
        { drugName: 'Esomeprazole', dosage: '40 mg', frequency: 'مرة واحدة صباحاً', duration: '14 يوم', instructions: 'قبل الإفطار بـ 30 دقيقة' },
      ],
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
