// Laboratory, radiology, histopathology and procedure order libraries.
// Each entry: [english, arabic, badge]
import { dedupe } from './history-exam.mjs';

// ---------------- Laboratory ----------------
const LAB_TESTS = {
  Hematology: [
    ['Complete Blood Count (CBC)', 'تعداد الدم الكامل'], ['Hemoglobin (Hb)', 'الهيموغلوبين'], ['Hematocrit (PCV)', 'الهيماتوكريت'],
    ['White Blood Cell count with differential', 'تعداد كريات الدم البيض مع التفريقي'], ['Platelet count', 'تعداد الصفيحات'],
    ['Reticulocyte count', 'تعداد الخلايا الشبكية'], ['Peripheral blood smear', 'لطاخة الدم المحيطي'],
    ['Erythrocyte Sedimentation Rate (ESR)', 'سرعة تثفل الدم'], ['Blood group and Rh typing', 'فصيلة الدم وعامل الريسس'],
    ['Direct Coombs test', 'اختبار كومبس المباشر'], ['Indirect Coombs test', 'اختبار كومبس غير المباشر'],
    ['Hemoglobin electrophoresis', 'الترحيل الكهربائي للهيموغلوبين'], ['HbA2 and HbF levels', 'مستوى HbA2 وHbF'],
    ['Sickling test', 'اختبار التمنجل'], ['G6PD enzyme assay', 'فحص إنزيم G6PD'], ['Malaria parasite smear', 'فحص طفيلي الملاريا'],
    ['Prothrombin Time (PT) and INR', 'زمن البروثرومبين وINR'], ['Activated Partial Thromboplastin Time (aPTT)', 'زمن الثرومبوبلاستين الجزئي المنشط'],
    ['Bleeding time', 'زمن النزف'], ['Clotting time', 'زمن التخثر'], ['Fibrinogen level', 'مستوى الفيبرينوجين'],
    ['D-dimer', 'دي دايمر'], ['Factor VIII assay', 'فحص العامل الثامن'], ['Factor IX assay', 'فحص العامل التاسع'],
    ['von Willebrand factor', 'عامل فون ويلبراند'], ['Lupus anticoagulant', 'مضاد التخثر الذئبي'],
    ['Bone marrow aspiration', 'رشف نقي العظم'], ['Osmotic fragility test', 'اختبار الهشاشة التناضحية'],
  ],
  Biochemistry: [
    ['Fasting Blood Sugar (FBS)', 'سكر الدم الصائم'], ['Random Blood Sugar (RBS)', 'سكر الدم العشوائي'],
    ['2-hour postprandial blood sugar', 'سكر الدم بعد الأكل بساعتين'], ['HbA1c (glycated hemoglobin)', 'السكر التراكمي'],
    ['Oral Glucose Tolerance Test (OGTT)', 'اختبار تحمل الغلوكوز الفموي'], ['Blood urea', 'يوريا الدم'],
    ['Serum creatinine', 'كرياتينين المصل'], ['eGFR', 'معدل الترشيح الكبيبي المقدر'], ['Blood Urea Nitrogen (BUN)', 'نيتروجين يوريا الدم'],
    ['Serum uric acid', 'حمض اليوريك في المصل'], ['Serum electrolytes (Na, K, Cl)', 'أملاح الدم (صوديوم، بوتاسيوم، كلوريد)'],
    ['Serum sodium', 'صوديوم المصل'], ['Serum potassium', 'بوتاسيوم المصل'], ['Serum calcium', 'كالسيوم المصل'],
    ['Ionized calcium', 'الكالسيوم المتأين'], ['Serum phosphate', 'فوسفات المصل'], ['Serum magnesium', 'مغنيسيوم المصل'],
    ['Serum bicarbonate', 'بيكربونات المصل'], ['Arterial Blood Gas (ABG)', 'غازات الدم الشرياني'], ['Venous blood gas', 'غازات الدم الوريدي'],
    ['Liver Function Tests (LFT)', 'وظائف الكبد'], ['Serum bilirubin (total and direct)', 'البيليروبين الكلي والمباشر'],
    ['ALT (SGPT)', 'إنزيم ALT'], ['AST (SGOT)', 'إنزيم AST'], ['Alkaline phosphatase (ALP)', 'الفوسفاتاز القلوي'],
    ['Gamma-GT (GGT)', 'غاما جي تي'], ['Total protein and albumin', 'البروتين الكلي والألبومين'], ['Serum albumin', 'ألبومين المصل'],
    ['Lipid profile', 'مستوى الدهون'], ['Total cholesterol', 'الكوليسترول الكلي'], ['Triglycerides', 'الدهون الثلاثية'],
    ['HDL cholesterol', 'الكوليسترول النافع'], ['LDL cholesterol', 'الكوليسترول الضار'], ['Lipoprotein(a)', 'البروتين الدهني (a)'],
    ['Serum amylase', 'أميلاز المصل'], ['Serum lipase', 'ليباز المصل'], ['LDH', 'نازعة هيدروجين اللاكتات'],
    ['CPK (creatine kinase)', 'كرياتين كيناز'], ['CK-MB', 'كرياتين كيناز القلبي'], ['Troponin I (high sensitivity)', 'تروبونين I عالي الحساسية'],
    ['Troponin T', 'تروبونين T'], ['NT-proBNP', 'الببتيد المدر للصوديوم'], ['C-Reactive Protein (CRP)', 'البروتين المتفاعل C'],
    ['High-sensitivity CRP', 'البروتين المتفاعل C عالي الحساسية'], ['Procalcitonin', 'بروكالسيتونين'],
    ['Serum iron', 'حديد المصل'], ['Serum ferritin', 'الفيريتين'], ['TIBC', 'السعة الكلية لربط الحديد'], ['Transferrin saturation', 'تشبع الترانسفيرين'],
    ['Iron studies', 'دراسة الحديد'], ['Vitamin B12', 'فيتامين B12'], ['Serum folate', 'حمض الفوليك في المصل'],
    ['Vitamin D (25-OH)', 'فيتامين د'], ['Serum zinc', 'الزنك في المصل'], ['Serum ammonia', 'أمونيا المصل'],
    ['Serum lactate', 'اللاكتات'], ['Serum osmolality', 'أسمولية المصل'], ['Serum copper and ceruloplasmin', 'النحاس والسيرولوبلازمين'],
    ['Homocysteine', 'الهوموسيستئين'], ['Kidney Function Tests (KFT)', 'وظائف الكلى'],
  ],
  Endocrinology: [
    ['Thyroid Function Tests (TSH, FT4, FT3)', 'وظائف الغدة الدرقية'], ['TSH', 'الهرمون المحفز للدرقية'], ['Free T4', 'T4 الحر'],
    ['Free T3', 'T3 الحر'], ['Anti-TPO antibodies', 'أضداد البيروكسيداز الدرقي'], ['Anti-thyroglobulin antibodies', 'أضداد الثايروغلوبيولين'],
    ['TSH receptor antibodies (TRAb)', 'أضداد مستقبل TSH'], ['Thyroglobulin', 'الثايروغلوبيولين'], ['Calcitonin', 'الكالسيتونين'],
    ['Parathyroid hormone (PTH)', 'هرمون جارات الدرقية'], ['Serum cortisol (morning)', 'الكورتيزول الصباحي'],
    ['Dexamethasone suppression test', 'اختبار التثبيط بالديكساميثازون'], ['ACTH', 'الهرمون الموجه لقشر الكظر'],
    ['Prolactin', 'البرولاكتين'], ['Growth hormone', 'هرمون النمو'], ['IGF-1', 'عامل النمو الشبيه بالإنسولين'],
    ['FSH', 'الهرمون المنبه للجريب'], ['LH', 'الهرمون اللوتيني'], ['Estradiol (E2)', 'الإستراديول'],
    ['Progesterone (day 21)', 'البروجسترون في اليوم 21'], ['Total testosterone', 'التستوستيرون الكلي'], ['Free testosterone', 'التستوستيرون الحر'],
    ['DHEA-S', 'DHEA-S'], ['17-OH progesterone', '17-هيدروكسي بروجسترون'], ['AMH (anti-Mullerian hormone)', 'هرمون مضاد مولر'],
    ['SHBG', 'الغلوبيولين الرابط للهرمونات الجنسية'], ['Beta-hCG (serum, quantitative)', 'هرمون الحمل الكمي في الدم'],
    ['Urine pregnancy test', 'اختبار الحمل في البول'], ['Fasting insulin', 'الإنسولين الصائم'], ['C-peptide', 'الببتيد C'],
    ['HOMA-IR', 'مؤشر مقاومة الإنسولين'], ['Aldosterone/renin ratio', 'نسبة الألدوستيرون إلى الرينين'],
    ['Plasma metanephrines', 'الميتانيفرين في البلازما'], ['24-hour urine metanephrines', 'الميتانيفرين في بول 24 ساعة'],
  ],
  Immunology: [
    ['Rheumatoid Factor (RF)', 'العامل الرثياني'], ['Anti-CCP antibodies', 'أضداد CCP'], ['ANA (antinuclear antibodies)', 'الأضداد النووية'],
    ['Anti-dsDNA', 'أضداد الحمض النووي ثنائي السلسلة'], ['ENA panel', 'لوحة المستضدات النووية القابلة للاستخلاص'],
    ['Complement C3 and C4', 'المتممة C3 وC4'], ['ANCA (p-ANCA, c-ANCA)', 'أضداد هيولى العدلات'],
    ['ASO titer', 'عيار ASO'], ['HLA-B27', 'HLA-B27'], ['Anti-tTG IgA (celiac)', 'أضداد tTG IgA (الداء البطني)'],
    ['Total IgA', 'IgA الكلي'], ['Total IgE', 'IgE الكلي'], ['Specific IgE allergy panel', 'لوحة حساسية IgE النوعية'],
    ['Food allergy panel', 'لوحة الحساسية الغذائية'], ['Inhalant allergy panel', 'لوحة حساسية المستنشقات'],
    ['Immunoglobulins (IgG, IgA, IgM)', 'الغلوبيولينات المناعية'], ['Anti-phospholipid antibodies', 'أضداد الفوسفوليبيد'],
    ['Anti-cardiolipin antibodies', 'أضداد الكارديوليبين'], ['Serum protein electrophoresis', 'الترحيل الكهربائي لبروتينات المصل'],
    ['Free light chains', 'السلاسل الخفيفة الحرة'], ['Anti-smooth muscle antibodies', 'أضداد العضلات الملساء'],
    ['Anti-mitochondrial antibodies', 'أضداد المتقدرات'], ['CD4 count', 'تعداد خلايا CD4'],
  ],
  Serology: [
    ['HBsAg', 'المستضد السطحي لالتهاب الكبد B'], ['Anti-HBs', 'أضداد المستضد السطحي B'], ['Anti-HBc (total)', 'أضداد المستضد اللبي B'],
    ['HBeAg', 'المستضد e لالتهاب الكبد B'], ['HBV DNA viral load', 'الحمل الفيروسي لالتهاب الكبد B'],
    ['Anti-HCV antibodies', 'أضداد التهاب الكبد C'], ['HCV RNA viral load', 'الحمل الفيروسي لالتهاب الكبد C'],
    ['Anti-HAV IgM', 'أضداد التهاب الكبد A من نوع IgM'], ['Anti-HEV IgM', 'أضداد التهاب الكبد E من نوع IgM'],
    ['HIV 1/2 antibody and p24 antigen', 'فحص فيروس العوز المناعي'], ['VDRL / RPR', 'فحص الزهري'], ['TPHA', 'فحص TPHA للزهري'],
    ['Widal test', 'فحص فيدال'], ['Typhoid IgM/IgG', 'أضداد التيفوئيد'], ['Brucella agglutination test', 'فحص تراص البروسيلا (المالطية)'],
    ['Brucella IgM/IgG', 'أضداد البروسيلا'], ['Toxoplasma IgM/IgG', 'أضداد التوكسوبلازما'], ['Rubella IgM/IgG', 'أضداد الحصبة الألمانية'],
    ['CMV IgM/IgG', 'أضداد الفيروس المضخم للخلايا'], ['HSV 1/2 IgM/IgG', 'أضداد الهربس'], ['TORCH screen', 'فحص TORCH'],
    ['EBV (monospot / VCA IgM)', 'فحص فيروس إبشتاين بار'], ['H. pylori stool antigen', 'مستضد جرثومة المعدة في البراز'],
    ['H. pylori serology', 'أضداد جرثومة المعدة'], ['Urea breath test (H. pylori)', 'اختبار التنفس لجرثومة المعدة'],
    ['Dengue NS1 / IgM', 'فحص حمى الضنك'], ['Leishmania serology', 'أضداد الليشمانيا'], ['Hydatid serology', 'أضداد الأكياس العدرية'],
    ['SARS-CoV-2 PCR', 'فحص كورونا PCR'], ['SARS-CoV-2 rapid antigen', 'فحص كورونا السريع'], ['Influenza A/B rapid test', 'فحص الإنفلونزا السريع'],
    ['RSV rapid test', 'فحص الفيروس المخلوي التنفسي'], ['Rapid strep test', 'فحص العقديات السريع'],
    ['Measles IgM', 'أضداد الحصبة IgM'], ['Mumps IgM', 'أضداد النكاف IgM'], ['Varicella IgG', 'أضداد جدري الماء IgG'],
    ['QuantiFERON-TB Gold', 'فحص كوانتيفيرون للسل'], ['Tuberculin skin test (Mantoux)', 'اختبار السلين (مانتو)'],
    ['Chlamydia PCR', 'فحص الكلاميديا PCR'], ['Gonorrhea PCR', 'فحص السيلان PCR'], ['HPV DNA test', 'فحص فيروس الورم الحليمي'],
  ],
  'Tumor markers': [
    ['PSA (total)', 'المستضد البروستاتي النوعي الكلي'], ['Free PSA', 'PSA الحر'], ['CEA', 'المستضد السرطاني المضغي'],
    ['CA 19-9', 'CA 19-9'], ['CA 125', 'CA 125'], ['CA 15-3', 'CA 15-3'], ['Alpha-fetoprotein (AFP)', 'ألفا فيتوبروتين'],
    ['Beta-2 microglobulin', 'بيتا 2 ميكروغلوبيولين'], ['Chromogranin A', 'كروموغرانين A'],
  ],
  'Drug levels': [
    ['Serum digoxin level', 'مستوى الديجوكسين'], ['Serum lithium level', 'مستوى الليثيوم'], ['Valproate level', 'مستوى الفالبروات'],
    ['Phenytoin level', 'مستوى الفينيتوين'], ['Carbamazepine level', 'مستوى الكاربامازيبين'], ['Vancomycin trough', 'المستوى الأدنى للفانكومايسين'],
    ['Tacrolimus level', 'مستوى التاكروليموس'], ['Paracetamol level', 'مستوى الباراسيتامول'], ['Salicylate level', 'مستوى الساليسيلات'],
    ['Urine drug screen', 'فحص المخدرات في البول'],
  ],
  Urine: [
    ['General Urine Examination (GUE)', 'فحص البول العام'], ['Urinalysis with microscopy', 'تحليل البول مع المجهر'],
    ['Urine albumin-to-creatinine ratio', 'نسبة الألبومين إلى الكرياتينين في البول'], ['24-hour urine protein', 'بروتين البول لمدة 24 ساعة'],
    ['24-hour urine creatinine clearance', 'تصفية الكرياتينين في بول 24 ساعة'], ['Urine protein-to-creatinine ratio', 'نسبة البروتين إلى الكرياتينين في البول'],
    ['Urine sodium', 'صوديوم البول'], ['Urine osmolality', 'أسمولية البول'], ['24-hour urine calcium', 'كالسيوم بول 24 ساعة'],
    ['24-hour urine uric acid', 'حمض اليوريك في بول 24 ساعة'], ['Urine ketones', 'الكيتونات في البول'], ['Urine Bence Jones protein', 'بروتين بنس جونز في البول'],
    ['Kidney stone analysis', 'تحليل حصاة الكلية'],
  ],
  Stool: [
    ['General Stool Examination (GSE)', 'فحص الخروج العام'], ['Stool for ova and parasites', 'فحص الخروج للبيوض والطفيليات'],
    ['Stool occult blood', 'الدم الخفي في البراز'], ['Fecal immunochemical test (FIT)', 'اختبار الدم الخفي المناعي'],
    ['Fecal calprotectin', 'الكالبروتكتين في البراز'], ['Stool reducing substances', 'المواد المرجعة في البراز'],
    ['Stool elastase', 'الإيلاستاز في البراز'], ['Clostridioides difficile toxin', 'ذيفان المطثية العسيرة'],
    ['Stool rotavirus antigen', 'مستضد الفيروس الدوار في البراز'], ['Stool adenovirus antigen', 'مستضد الفيروس الغدي في البراز'],
    ['Giardia antigen', 'مستضد الجيارديا'], ['Entamoeba histolytica antigen', 'مستضد الأميبا الحالة للنسج'],
    ['Scotch tape test (pinworm)', 'اختبار الشريط اللاصق للدودة الدبوسية'],
  ],
  'Body fluids': [
    ['CSF analysis (cells, protein, glucose)', 'تحليل السائل الدماغي الشوكي'], ['Pleural fluid analysis', 'تحليل السائل الجنبي'],
    ['Ascitic fluid analysis', 'تحليل سائل الحبن'], ['Synovial fluid analysis', 'تحليل السائل الزليلي'],
    ['Seminal fluid analysis', 'تحليل السائل المنوي'], ['Sweat chloride test', 'اختبار كلوريد العرق'],
  ],
  Genetics: [
    ['Karyotype', 'النمط النووي (الكروموسومات)'], ['Thalassemia gene mutation analysis', 'تحليل طفرات جين الثلاسيميا'],
    ['Factor V Leiden mutation', 'طفرة العامل الخامس لايدن'], ['Prothrombin gene mutation', 'طفرة جين البروثرومبين'],
    ['MTHFR mutation', 'طفرة MTHFR'], ['BRCA1/BRCA2 testing', 'فحص BRCA1/BRCA2'], ['Cystic fibrosis gene panel', 'لوحة جينات التليف الكيسي'],
    ['Newborn metabolic screen', 'المسح الاستقلابي لحديثي الولادة'], ['Fragile X testing', 'فحص الصبغي X الهش'],
  ],
};

const CULTURE_SPECIMENS = [
  ['Blood', 'الدم'], ['Urine', 'البول'], ['Midstream urine', 'البول الوسطي'], ['Stool', 'البراز'], ['Sputum', 'القشع'],
  ['Throat swab', 'مسحة الحلق'], ['Nasal swab', 'مسحة الأنف'], ['Nasopharyngeal swab', 'مسحة البلعوم الأنفي'],
  ['Ear swab', 'مسحة الأذن'], ['Eye swab', 'مسحة العين'], ['Wound swab', 'مسحة الجرح'], ['Pus', 'القيح'],
  ['High vaginal swab', 'مسحة مهبلية عالية'], ['Endocervical swab', 'مسحة عنق الرحم'], ['Urethral swab', 'مسحة الإحليل'],
  ['Semen', 'السائل المنوي'], ['CSF', 'السائل الدماغي الشوكي'], ['Pleural fluid', 'السائل الجنبي'],
  ['Ascitic fluid', 'سائل الحبن'], ['Synovial fluid', 'السائل الزليلي'], ['Skin scraping', 'كشط الجلد'],
  ['Nail clipping', 'قلامة الظفر'], ['Hair', 'الشعر'], ['Catheter tip', 'رأس القثطرة'], ['Tissue', 'النسيج'],
];
const CULTURE_TESTS = [
  ['culture and sensitivity', 'زرع وتحسس'], ['Gram stain', 'صبغة غرام'], ['fungal culture', 'زرع فطري'],
  ['KOH preparation', 'تحضير هيدروكسيد البوتاسيوم'], ['AFB smear (Ziehl-Neelsen)', 'لطاخة العصيات الصامدة للحمض'],
  ['TB culture', 'زرع السل'], ['GeneXpert MTB/RIF', 'فحص جين إكسبرت للسل'], ['PCR panel', 'لوحة PCR'],
];
const CULTURE_SPECIMEN_TESTS = {
  'culture and sensitivity': null, 'Gram stain': null,
  'fungal culture': ['Skin scraping', 'Nail clipping', 'Hair', 'Sputum', 'High vaginal swab', 'Tissue', 'Ear swab', 'Blood', 'Urine'],
  'KOH preparation': ['Skin scraping', 'Nail clipping', 'Hair', 'High vaginal swab'],
  'AFB smear (Ziehl-Neelsen)': ['Sputum', 'Pus', 'Pleural fluid', 'Ascitic fluid', 'CSF', 'Urine', 'Tissue'],
  'TB culture': ['Sputum', 'Pus', 'Pleural fluid', 'Ascitic fluid', 'CSF', 'Urine', 'Tissue'],
  'GeneXpert MTB/RIF': ['Sputum', 'Pleural fluid', 'CSF', 'Tissue', 'Pus'],
  'PCR panel': ['Nasopharyngeal swab', 'Stool', 'CSF', 'Blood', 'Endocervical swab', 'Urethral swab'],
};

const LAB_PANELS = [
  ['Pre-operative panel (CBC, PT/INR, aPTT, blood group, RBS, urea, creatinine, viral screen)', 'فحوصات ما قبل العملية', 'Panel'],
  ['Antenatal booking panel', 'فحوصات الحمل الأولى', 'Panel'], ['Diabetes follow-up panel (HbA1c, lipids, creatinine, urine ACR)', 'فحوصات متابعة السكري', 'Panel'],
  ['Hypertension baseline panel', 'فحوصات ارتفاع الضغط الأساسية', 'Panel'], ['Anemia workup panel', 'فحوصات فقر الدم', 'Panel'],
  ['Fever workup panel', 'فحوصات الحمى', 'Panel'], ['Chest pain panel (troponin, CK-MB, ECG)', 'فحوصات ألم الصدر', 'Panel'],
  ['Infertility panel (female)', 'فحوصات العقم للأنثى', 'Panel'], ['Infertility panel (male)', 'فحوصات العقم للذكر', 'Panel'],
  ['PCOS panel', 'فحوصات تكيس المبايض', 'Panel'], ['Thyroid panel', 'فحوصات الغدة الدرقية', 'Panel'],
  ['Arthritis panel (RF, anti-CCP, ESR, CRP, uric acid)', 'فحوصات التهاب المفاصل', 'Panel'],
  ['Viral hepatitis screen (HBsAg, anti-HCV)', 'فحص التهاب الكبد الفيروسي', 'Panel'], ['Premarital screening', 'فحوصات ما قبل الزواج', 'Panel'],
  ['Annual health check panel', 'فحوصات الفحص الدوري السنوي', 'Panel'], ['Pediatric growth panel', 'فحوصات نمو الطفل', 'Panel'],
];

export function buildLabs() {
  const out = [];
  for (const [badge, tests] of Object.entries(LAB_TESTS)) for (const [en, ar] of tests) out.push([en, ar, badge]);
  for (const [test, testAr] of CULTURE_TESTS) {
    const allowed = CULTURE_SPECIMEN_TESTS[test];
    for (const [spec, specAr] of CULTURE_SPECIMENS) {
      if (allowed && !allowed.includes(spec)) continue;
      out.push([`${spec} ${test}`, `${testAr} ${specAr}`, 'Microbiology']);
    }
  }
  for (const p of LAB_PANELS) out.push(p);
  // Repeat / follow-up versions of common tests
  const REPEATABLE = ['Complete Blood Count (CBC)', 'HbA1c (glycated hemoglobin)', 'Serum creatinine', 'Lipid profile', 'TSH',
    'Liver Function Tests (LFT)', 'Serum electrolytes (Na, K, Cl)', 'Prothrombin Time (PT) and INR', 'C-Reactive Protein (CRP)',
    'Serum ferritin', 'Vitamin D (25-OH)', 'General Urine Examination (GUE)', 'Serum uric acid', 'Fasting Blood Sugar (FBS)'];
  const arOf = Object.fromEntries(out.map(([e, a]) => [e, a]));
  for (const t of REPEATABLE) {
    out.push([`Repeat ${t} in 1 week`, `إعادة ${arOf[t]} بعد أسبوع`, 'Follow-up']);
    out.push([`Repeat ${t} in 1 month`, `إعادة ${arOf[t]} بعد شهر`, 'Follow-up']);
    out.push([`Repeat ${t} in 3 months`, `إعادة ${arOf[t]} بعد 3 أشهر`, 'Follow-up']);
  }
  return dedupe(out);
}

// ---------------- Radiology ----------------
const XRAY_VIEWS = [
  ['Chest X-ray PA view', 'أشعة الصدر الخلفية الأمامية'], ['Chest X-ray AP view', 'أشعة الصدر الأمامية الخلفية'],
  ['Chest X-ray lateral view', 'أشعة الصدر الجانبية'], ['Abdominal X-ray erect', 'أشعة البطن واقفاً'], ['Abdominal X-ray supine', 'أشعة البطن مستلقياً'],
  ['KUB X-ray', 'أشعة الكلى والحالبين والمثانة'], ['Skull X-ray', 'أشعة الجمجمة'], ['Paranasal sinuses X-ray (Waters view)', 'أشعة الجيوب الأنفية'],
  ['Lateral neck soft tissue X-ray (adenoids)', 'أشعة جانبية للرقبة (اللحمية)'], ['Mandible X-ray', 'أشعة الفك السفلي'],
  ['Orthopantomogram (OPG)', 'أشعة بانورامية للأسنان'], ['Cervical spine X-ray AP and lateral', 'أشعة الفقرات الرقبية'],
  ['Thoracic spine X-ray AP and lateral', 'أشعة الفقرات الصدرية'], ['Lumbosacral spine X-ray AP and lateral', 'أشعة الفقرات القطنية العجزية'],
  ['Whole spine X-ray (scoliosis)', 'أشعة العمود الفقري كاملاً (الجنف)'], ['Pelvis X-ray AP', 'أشعة الحوض'],
  ['Hip X-ray AP and lateral', 'أشعة الورك'], ['Bilateral hip X-ray (infant)', 'أشعة الوركين للرضيع'], ['Femur X-ray', 'أشعة عظم الفخذ'],
  ['Knee X-ray AP and lateral', 'أشعة الركبة'], ['Knee X-ray standing (weight-bearing)', 'أشعة الركبة واقفاً'], ['Skyline patella view', 'أشعة الرضفة'],
  ['Tibia and fibula X-ray', 'أشعة الظنبوب والشظية'], ['Ankle X-ray AP, lateral and mortise', 'أشعة الكاحل'], ['Foot X-ray AP and oblique', 'أشعة القدم'],
  ['Calcaneus X-ray', 'أشعة عظم العقب'], ['Shoulder X-ray AP and axial', 'أشعة الكتف'], ['Clavicle X-ray', 'أشعة الترقوة'],
  ['Humerus X-ray', 'أشعة عظم العضد'], ['Elbow X-ray AP and lateral', 'أشعة المرفق'], ['Forearm X-ray', 'أشعة الساعد'],
  ['Wrist X-ray AP and lateral', 'أشعة الرسغ'], ['Scaphoid views', 'أشعة العظم الزورقي'], ['Hand X-ray', 'أشعة اليد'],
  ['Finger X-ray', 'أشعة الإصبع'], ['Bone age X-ray (left hand and wrist)', 'أشعة العمر العظمي'], ['Skeletal survey', 'مسح هيكلي'],
  ['Ribs X-ray', 'أشعة الأضلاع'], ['Sternum X-ray', 'أشعة القص'], ['Sacroiliac joints X-ray', 'أشعة المفصلين العجزيين الحرقفيين'],
];
const US_REGIONS = [
  ['Abdomen', 'البطن'], ['Abdomen and pelvis', 'البطن والحوض'], ['Liver, gallbladder and biliary tree', 'الكبد والمرارة والقنوات الصفراوية'],
  ['Kidneys, ureters and bladder', 'الكلى والحالبين والمثانة'], ['Kidneys with post-void residual', 'الكلى مع البول المتبقي'],
  ['Prostate (transabdominal)', 'البروستات عبر البطن'], ['Prostate (transrectal)', 'البروستات عبر المستقيم'], ['Pelvis (transabdominal)', 'الحوض عبر البطن'],
  ['Pelvis (transvaginal)', 'الحوض عبر المهبل'], ['Follicular monitoring', 'متابعة الجريبات'], ['Early pregnancy (viability)', 'الحمل المبكر (حيوية الجنين)'],
  ['Obstetric (dating)', 'الحمل (تحديد العمر)'], ['Obstetric anomaly scan', 'فحص التشوهات الجنينية'], ['Obstetric growth scan', 'فحص نمو الجنين'],
  ['Biophysical profile', 'المرتسم الفيزيائي الحيوي'], ['Thyroid', 'الغدة الدرقية'], ['Neck', 'الرقبة'], ['Salivary glands', 'الغدد اللعابية'],
  ['Breasts', 'الثديين'], ['Axilla', 'الإبط'], ['Scrotum and testes', 'الصفن والخصيتين'], ['Inguinal region (hernia)', 'المنطقة الإربية (فتق)'],
  ['Appendix', 'الزائدة الدودية'], ['Pylorus (infant)', 'البواب (للرضيع)'], ['Hips (infant, DDH)', 'الوركين للرضيع'],
  ['Cranial (neonatal)', 'الدماغ عبر اليافوخ للوليد'], ['Soft tissue swelling', 'تورم في الأنسجة الرخوة'], ['Shoulder', 'الكتف'],
  ['Knee', 'الركبة'], ['Ankle', 'الكاحل'], ['Achilles tendon', 'وتر أخيل'], ['Wrist (carpal tunnel)', 'الرسغ (النفق الرسغي)'],
  ['Chest (pleural effusion)', 'الصدر (انصباب جنبي)'], ['Eye (B-scan)', 'العين'], ['Abdominal wall', 'جدار البطن'],
];
const DOPPLER = [
  ['Carotid Doppler', 'دوبلر الشرايين السباتية'], ['Lower limb venous Doppler (DVT)', 'دوبلر أوردة الطرف السفلي (خثرة)'],
  ['Lower limb arterial Doppler', 'دوبلر شرايين الطرف السفلي'], ['Upper limb venous Doppler', 'دوبلر أوردة الطرف العلوي'],
  ['Upper limb arterial Doppler', 'دوبلر شرايين الطرف العلوي'], ['Renal artery Doppler', 'دوبلر الشريان الكلوي'],
  ['Scrotal Doppler', 'دوبلر الصفن'], ['Penile Doppler', 'دوبلر القضيب'], ['Portal vein Doppler', 'دوبلر الوريد البابي'],
  ['Umbilical artery Doppler (pregnancy)', 'دوبلر الشريان السري'], ['Varicose veins mapping', 'دوبلر تخطيط الدوالي'],
  ['Transcranial Doppler', 'دوبلر عبر الجمجمة'], ['Thyroid Doppler', 'دوبلر الغدة الدرقية'],
];
const CT_REGIONS = [
  ['Brain', 'الدماغ'], ['Head (trauma)', 'الرأس (رضة)'], ['Paranasal sinuses', 'الجيوب الأنفية'], ['Temporal bones', 'العظم الصدغي'],
  ['Orbits', 'محجري العينين'], ['Facial bones', 'عظام الوجه'], ['Neck', 'الرقبة'], ['Chest', 'الصدر'], ['High-resolution chest (HRCT)', 'الصدر عالي الدقة'],
  ['Abdomen and pelvis', 'البطن والحوض'], ['KUB (stone protocol)', 'الكلى والحالبين والمثانة (بروتوكول الحصى)'],
  ['Urography', 'المسالك البولية'], ['Cervical spine', 'الفقرات الرقبية'], ['Thoracic spine', 'الفقرات الصدرية'], ['Lumbar spine', 'الفقرات القطنية'],
  ['Pelvis', 'الحوض'], ['Shoulder', 'الكتف'], ['Wrist', 'الرسغ'], ['Knee', 'الركبة'], ['Ankle and foot', 'الكاحل والقدم'],
  ['Dental (cone beam)', 'الأسنان (مخروطي)'], ['Liver (triphasic)', 'الكبد (ثلاثي الأطوار)'], ['Pancreas protocol', 'البنكرياس'],
  ['Enterography', 'الأمعاء'], ['Virtual colonoscopy', 'تنظير القولون الافتراضي'],
];
const CTA = [
  ['CT pulmonary angiography (CTPA)', 'تصوير الشرايين الرئوية المقطعي'], ['CT coronary angiography', 'تصوير الشرايين التاجية المقطعي'],
  ['Coronary calcium score', 'نقاط الكالسيوم التاجي'], ['CT angiography of the brain', 'تصوير أوعية الدماغ المقطعي'],
  ['CT angiography of the neck', 'تصوير أوعية الرقبة المقطعي'], ['CT angiography of the aorta', 'تصوير الأبهر المقطعي'],
  ['CT angiography of the lower limbs', 'تصوير شرايين الطرفين السفليين المقطعي'], ['CT angiography of the renal arteries', 'تصوير الشرايين الكلوية المقطعي'],
];
const MRI_REGIONS = [
  ['Brain', 'الدماغ'], ['Brain with MR angiography', 'الدماغ مع تصوير الأوعية'], ['Pituitary', 'الغدة النخامية'],
  ['Internal auditory canals', 'القناتين السمعيتين الداخليتين'], ['Orbits', 'محجري العينين'], ['Neck', 'الرقبة'],
  ['Cervical spine', 'الفقرات الرقبية'], ['Thoracic spine', 'الفقرات الصدرية'], ['Lumbosacral spine', 'الفقرات القطنية العجزية'],
  ['Whole spine', 'العمود الفقري كاملاً'], ['Shoulder', 'الكتف'], ['Elbow', 'المرفق'], ['Wrist', 'الرسغ'], ['Hand', 'اليد'],
  ['Hip', 'الورك'], ['Knee', 'الركبة'], ['Ankle', 'الكاحل'], ['Foot', 'القدم'], ['Pelvis', 'الحوض'], ['Prostate (multiparametric)', 'البروستات متعدد المعايير'],
  ['Abdomen', 'البطن'], ['Liver', 'الكبد'], ['MRCP', 'تصوير القنوات الصفراوية والبنكرياسية'], ['Enterography', 'الأمعاء'],
  ['Breasts', 'الثديين'], ['Heart (cardiac MRI)', 'القلب'], ['Fistula (perianal)', 'الناسور حول الشرج'], ['Sacroiliac joints', 'المفصلين العجزيين الحرقفيين'],
  ['Temporomandibular joints', 'المفصلين الصدغيين الفكيين'], ['Soft tissue mass', 'كتلة الأنسجة الرخوة'],
];
const OTHER_IMAGING = [
  ['Mammography (bilateral)', 'تصوير الثدي الشعاعي', 'Mammo'], ['Screening mammography', 'تصوير الثدي الشعاعي للتحري', 'Mammo'],
  ['Diagnostic mammography', 'تصوير الثدي الشعاعي التشخيصي', 'Mammo'], ['DEXA scan (bone densitometry)', 'فحص كثافة العظام', 'DEXA'],
  ['Barium swallow', 'بلعة الباريوم', 'Fluoro'], ['Barium meal and follow-through', 'وجبة الباريوم ومتابعتها', 'Fluoro'],
  ['Barium enema', 'حقنة الباريوم الشرجية', 'Fluoro'], ['Micturating cystourethrogram (MCUG)', 'تصوير المثانة والإحليل أثناء التبول', 'Fluoro'],
  ['Retrograde urethrogram', 'تصوير الإحليل الراجع', 'Fluoro'], ['Hysterosalpingography (HSG)', 'تصوير الرحم والأنابيب', 'Fluoro'],
  ['Intravenous urography (IVU)', 'تصوير المسالك البولية الوريدي', 'Fluoro'], ['Fistulogram', 'تصوير الناسور', 'Fluoro'],
  ['Sialography', 'تصوير القنوات اللعابية', 'Fluoro'], ['Echocardiography (transthoracic)', 'إيكو القلب عبر الصدر', 'Cardio'],
  ['Echocardiography (transesophageal)', 'إيكو القلب عبر المريء', 'Cardio'], ['Fetal echocardiography', 'إيكو قلب الجنين', 'Cardio'],
  ['Stress echocardiography', 'إيكو القلب بالجهد', 'Cardio'], ['ECG (12-lead)', 'تخطيط القلب الكهربائي', 'Cardio'],
  ['Exercise stress test (treadmill)', 'اختبار الجهد على السير', 'Cardio'], ['24-hour Holter monitoring', 'هولتر 24 ساعة', 'Cardio'],
  ['24-hour ambulatory blood pressure monitoring', 'مراقبة ضغط الدم لمدة 24 ساعة', 'Cardio'],
  ['Bone scan (Tc-99m)', 'مسح العظام النووي', 'Nuclear'], ['Thyroid scan (Tc-99m)', 'مسح الغدة الدرقية النووي', 'Nuclear'],
  ['DMSA renal scan', 'مسح الكلى DMSA', 'Nuclear'], ['DTPA / MAG3 renogram', 'مسح وظيفة الكلى DTPA/MAG3', 'Nuclear'],
  ['Myocardial perfusion scan', 'مسح تروية العضلة القلبية', 'Nuclear'], ['PET-CT scan', 'فحص PET-CT', 'Nuclear'],
  ['HIDA scan', 'مسح HIDA للمرارة', 'Nuclear'], ['Parathyroid sestamibi scan', 'مسح جارات الدرقية', 'Nuclear'],
  ['Pulmonary function test (spirometry)', 'اختبار وظائف الرئة (قياس التنفس)', 'Resp'], ['Spirometry with bronchodilator reversibility', 'قياس التنفس مع اختبار موسع القصبات', 'Resp'],
  ['Polysomnography (sleep study)', 'دراسة النوم', 'Resp'], ['EEG', 'تخطيط الدماغ الكهربائي', 'Neuro'], ['Sleep-deprived EEG', 'تخطيط الدماغ بعد حرمان النوم', 'Neuro'],
  ['Nerve conduction study and EMG', 'دراسة توصيل الأعصاب وتخطيط العضلات', 'Neuro'], ['Visual evoked potentials', 'الكمونات المحرضة البصرية', 'Neuro'],
  ['Pure tone audiometry', 'تخطيط السمع', 'ENT'], ['Tympanometry', 'قياس ضغط الأذن الوسطى', 'ENT'], ['Otoacoustic emissions (newborn hearing)', 'فحص سمع الوليد', 'ENT'],
  ['ABR (auditory brainstem response)', 'استجابة جذع الدماغ السمعية', 'ENT'], ['Optical coherence tomography (OCT)', 'التصوير المقطعي للشبكية', 'Eye'],
  ['Visual field test', 'فحص المجال البصري', 'Eye'], ['Fundus fluorescein angiography', 'تصوير أوعية قعر العين', 'Eye'],
  ['Corneal topography', 'تخطيط القرنية', 'Eye'], ['Biometry (IOL calculation)', 'قياس العدسة', 'Eye'],
];

export function buildRadiology() {
  const out = [];
  for (const [en, ar] of XRAY_VIEWS) {
    out.push([en, ar, 'X-ray']);
    if (/Knee|Ankle|Wrist|Hand|Foot|Shoulder|Hip|Elbow/.test(en)) out.push([`${en} — both sides for comparison`, `${ar} — الجهتين للمقارنة`, 'X-ray']);
  }
  for (const [r, rAr] of US_REGIONS) out.push([`Ultrasound ${r}`, `سونار ${rAr}`, 'US']);
  for (const [en, ar] of DOPPLER) out.push([en, ar, 'Doppler']);
  for (const [r, rAr] of CT_REGIONS) {
    out.push([`CT ${r} without contrast`, `مفراس ${rAr} بدون صبغة`, 'CT']);
    out.push([`CT ${r} with contrast`, `مفراس ${rAr} مع صبغة`, 'CT']);
    out.push([`CT ${r} with and without contrast`, `مفراس ${rAr} مع وبدون صبغة`, 'CT']);
  }
  for (const [en, ar] of CTA) out.push([en, ar, 'CT']);
  for (const [r, rAr] of MRI_REGIONS) {
    out.push([`MRI ${r} without contrast`, `رنين مغناطيسي ${rAr} بدون صبغة`, 'MRI']);
    out.push([`MRI ${r} with contrast`, `رنين مغناطيسي ${rAr} مع صبغة`, 'MRI']);
  }
  for (const item of OTHER_IMAGING) out.push(item);
  return dedupe(out);
}

// ---------------- Histopathology & cytology ----------------
const BIOPSY_ORGANS = [
  ['skin', 'الجلد'], ['breast', 'الثدي'], ['thyroid', 'الغدة الدرقية'], ['lymph node', 'العقدة اللمفاوية'], ['liver', 'الكبد'],
  ['kidney', 'الكلية'], ['prostate', 'البروستات'], ['stomach', 'المعدة'], ['duodenum', 'الاثني عشر'], ['esophagus', 'المريء'],
  ['colon', 'القولون'], ['rectum', 'المستقيم'], ['terminal ileum', 'اللفائفي النهائي'], ['endometrium', 'بطانة الرحم'],
  ['cervix', 'عنق الرحم'], ['ovary', 'المبيض'], ['testis', 'الخصية'], ['bladder', 'المثانة'], ['lung', 'الرئة'],
  ['bronchus', 'القصبة'], ['pleura', 'الجنب'], ['bone', 'العظم'], ['bone marrow', 'نقي العظم'], ['soft tissue mass', 'كتلة الأنسجة الرخوة'],
  ['salivary gland', 'الغدة اللعابية'], ['oral mucosa', 'مخاطية الفم'], ['tongue', 'اللسان'], ['larynx', 'الحنجرة'],
  ['nasal mass', 'الكتلة الأنفية'], ['tonsil', 'اللوزة'], ['muscle', 'العضلة'], ['nerve', 'العصب'], ['temporal artery', 'الشريان الصدغي'],
  ['gallbladder', 'المرارة'], ['appendix', 'الزائدة الدودية'], ['placenta', 'المشيمة'], ['products of conception', 'محصول الحمل'],
  ['nail', 'الظفر'], ['scalp', 'فروة الرأس'], ['conjunctiva', 'الملتحمة'], ['eyelid lesion', 'آفة الجفن'], ['lipoma', 'الورم الشحمي'],
  ['cyst wall', 'جدار الكيسة'], ['polyp', 'السليلة'], ['ulcer edge', 'حافة القرحة'], ['wart', 'الثؤلول'], ['nevus (mole)', 'الشامة'],
];
const BIOPSY_TYPES = [
  ['Excisional biopsy of', 'خزعة استئصالية من'], ['Incisional biopsy of', 'خزعة شقية من'], ['Punch biopsy of', 'خزعة ثاقبة من'],
  ['Core needle biopsy of', 'خزعة إبرة لبية من'], ['Endoscopic biopsy of', 'خزعة بالمنظار من'], ['Frozen section of', 'مقطع مجمد من'],
  ['Histopathology of excised', 'فحص نسيجي لـ'],
];
const BIOPSY_ALLOWED = {
  'Punch biopsy of': ['skin', 'scalp', 'oral mucosa', 'nail', 'ulcer edge', 'wart', 'nevus (mole)', 'cervix', 'conjunctiva', 'eyelid lesion'],
  'Endoscopic biopsy of': ['stomach', 'duodenum', 'esophagus', 'colon', 'rectum', 'terminal ileum', 'bladder', 'bronchus', 'larynx', 'nasal mass', 'polyp', 'ulcer edge'],
  'Core needle biopsy of': ['breast', 'thyroid', 'lymph node', 'liver', 'kidney', 'prostate', 'lung', 'bone', 'soft tissue mass', 'salivary gland', 'pleura'],
};
const CYTOLOGY = [
  ['Pap smear (cervical cytology)', 'مسحة عنق الرحم'], ['Liquid-based cervical cytology', 'خلايا عنق الرحم السائلة'],
  ['FNA cytology of thyroid nodule', 'رشف إبري لعقدة الدرقية'], ['FNA cytology of breast lump', 'رشف إبري لكتلة الثدي'],
  ['FNA cytology of lymph node', 'رشف إبري للعقدة اللمفاوية'], ['FNA cytology of salivary gland', 'رشف إبري للغدة اللعابية'],
  ['FNA cytology of soft tissue mass', 'رشف إبري لكتلة الأنسجة الرخوة'], ['Urine cytology', 'خلايا البول'],
  ['Sputum cytology', 'خلايا القشع'], ['Pleural fluid cytology', 'خلايا السائل الجنبي'], ['Ascitic fluid cytology', 'خلايا سائل الحبن'],
  ['CSF cytology', 'خلايا السائل الدماغي الشوكي'], ['Nipple discharge cytology', 'خلايا إفراز الحلمة'], ['Bronchial washing cytology', 'خلايا الغسل القصبي'],
  ['Tzanck smear', 'لطاخة تزانك'], ['Leishmania smear from skin lesion', 'لطاخة الليشمانيا من الآفة الجلدية'],
];
const IHC = [
  'ER', 'PR', 'HER2', 'Ki-67', 'p53', 'p16', 'CK7', 'CK20', 'CDX2', 'TTF-1', 'Napsin A', 'PAX8', 'WT1', 'GATA3', 'PSA', 'NKX3.1',
  'Synaptophysin', 'Chromogranin', 'CD56', 'CD3', 'CD20', 'CD30', 'CD15', 'CD45', 'CD10', 'BCL2', 'BCL6', 'Cyclin D1', 'CD117 (c-KIT)',
  'DOG1', 'S100', 'SOX10', 'HMB-45', 'Melan-A', 'Desmin', 'SMA', 'Myogenin', 'Vimentin', 'CD34', 'ERG', 'Calretinin', 'Inhibin',
  'PD-L1', 'MLH1/MSH2/MSH6/PMS2 (mismatch repair)', 'ALK', 'ROS1', 'EGFR', 'Thyroglobulin', 'Calcitonin', 'Hep Par-1', 'Glypican-3',
];
const SPECIAL_STAINS = [
  ['PAS stain', 'صبغة PAS'], ['Ziehl-Neelsen stain', 'صبغة زيل نيلسن'], ['Gomori methenamine silver stain', 'صبغة الفضة'],
  ['Congo red stain (amyloid)', 'صبغة أحمر الكونغو (أميلويد)'], ['Giemsa stain', 'صبغة جيمزا'], ['Masson trichrome stain', 'صبغة ماسون ثلاثية الألوان'],
  ['Reticulin stain', 'صبغة الريتيكولين'], ['Perls iron stain', 'صبغة بيرلز للحديد'], ['Mucicarmine stain', 'صبغة الميوسيكارمين'],
];
export function buildHistopathology() {
  const out = [];
  for (const [type, typeAr] of BIOPSY_TYPES) {
    const allowed = BIOPSY_ALLOWED[type];
    for (const [org, orgAr] of BIOPSY_ORGANS) {
      if (allowed && !allowed.includes(org)) continue;
      out.push([`${type} ${org}`, `${typeAr} ${orgAr}`, 'Biopsy']);
    }
  }
  for (const [en, ar] of CYTOLOGY) out.push([en, ar, 'Cytology']);
  for (const m of IHC) out.push([`Immunohistochemistry: ${m}`, `صبغة مناعية نسيجية: ${m}`, 'IHC']);
  for (const [en, ar] of SPECIAL_STAINS) out.push([en, ar, 'Stain']);
  out.push(['Second opinion review of slides and blocks', 'رأي ثانٍ لمراجعة الشرائح والقوالب', 'Review']);
  out.push(['Molecular testing on tissue block', 'فحص جزيئي على القالب النسيجي', 'Molecular']);
  return dedupe(out);
}

// ---------------- Procedures ----------------
const PROCEDURES = [
  // Minor surgery / dressing
  ['Wound dressing', 'تضميد الجرح', 'Minor'], ['Suture removal', 'إزالة الغرز', 'Minor'], ['Incision and drainage of abscess', 'شق وتصريف خراج', 'Minor'],
  ['Excision of sebaceous cyst', 'استئصال كيسة دهنية', 'Minor'], ['Excision of lipoma', 'استئصال ورم شحمي', 'Minor'],
  ['Removal of ingrown toenail (wedge resection)', 'إزالة الظفر الغائر', 'Minor'], ['Cryotherapy of warts', 'كي الثآليل بالتبريد', 'Minor'],
  ['Electrocautery of skin lesion', 'كي آفة جلدية كهربائياً', 'Minor'], ['Removal of foreign body from skin', 'إزالة جسم غريب من الجلد', 'Minor'],
  ['Removal of foreign body from ear', 'إزالة جسم غريب من الأذن', 'ENT'], ['Removal of foreign body from nose', 'إزالة جسم غريب من الأنف', 'ENT'],
  ['Removal of foreign body from eye', 'إزالة جسم غريب من العين', 'Eye'], ['Ear wax removal (syringing / microsuction)', 'إزالة شمع الأذن', 'ENT'],
  ['Anterior nasal packing', 'حشو الأنف الأمامي', 'ENT'], ['Nasal cautery', 'كي الأنف', 'ENT'], ['Burn dressing', 'تضميد الحرق', 'Minor'],
  ['Circumcision', 'الختان', 'Minor'], ['Frenotomy (tongue-tie release)', 'قطع لجام اللسان', 'Minor'], ['Abscess packing', 'حشو الخراج', 'Minor'],
  ['Nail avulsion', 'قلع الظفر', 'Minor'], ['Skin tag removal', 'إزالة الزوائد الجلدية', 'Minor'], ['Mole excision', 'استئصال الشامة', 'Minor'],
  // Injections
  ['Intramuscular injection', 'حقنة عضلية', 'Injection'], ['Intravenous injection', 'حقنة وريدية', 'Injection'],
  ['Subcutaneous injection', 'حقنة تحت الجلد', 'Injection'], ['IV cannulation', 'تركيب كانيولا وريدية', 'Injection'],
  ['IV fluid infusion', 'تسريب سوائل وريدية', 'Injection'], ['Nebulization', 'جلسة بخار (نيبولايزر)', 'Resp'],
  ['Oxygen therapy', 'العلاج بالأكسجين', 'Resp'], ['Vaccination', 'التطعيم', 'Prevention'], ['Tetanus toxoid injection', 'حقنة الكزاز', 'Prevention'],
  ['Rabies post-exposure vaccination', 'لقاح داء الكلب بعد التعرض', 'Prevention'], ['Iron infusion', 'تسريب الحديد الوريدي', 'Injection'],
  ['Vitamin B12 injection', 'حقنة فيتامين B12', 'Injection'], ['Vitamin D injection', 'حقنة فيتامين د', 'Injection'],
  ['Platelet-rich plasma (PRP) injection', 'حقن البلازما الغنية بالصفيحات', 'Injection'], ['Botulinum toxin injection', 'حقن البوتوكس', 'Aesthetic'],
  ['Dermal filler injection', 'حقن الفيلر', 'Aesthetic'], ['Intralesional steroid injection', 'حقن ستيرويد داخل الآفة', 'Derm'],
  ['Trigger point injection', 'حقن نقطة الزناد', 'MSK'], ['Epidural steroid injection', 'حقن ستيرويد فوق الجافية', 'Pain'],
  ['Nerve block', 'إحصار عصبي', 'Pain'],
  // Cardio / resp / GI diagnostics
  ['Upper GI endoscopy (OGD)', 'تنظير المعدة', 'Endoscopy'], ['Colonoscopy', 'تنظير القولون', 'Endoscopy'], ['Flexible sigmoidoscopy', 'تنظير السيني المرن', 'Endoscopy'],
  ['ERCP', 'تنظير القنوات الصفراوية الراجع', 'Endoscopy'], ['Endoscopic ultrasound (EUS)', 'الأمواج فوق الصوتية بالمنظار', 'Endoscopy'],
  ['Capsule endoscopy', 'التنظير بالكبسولة', 'Endoscopy'], ['Proctoscopy', 'تنظير الشرج', 'Endoscopy'], ['Bronchoscopy', 'تنظير القصبات', 'Endoscopy'],
  ['Cystoscopy', 'تنظير المثانة', 'Endoscopy'], ['Hysteroscopy', 'تنظير الرحم', 'Endoscopy'], ['Laparoscopy (diagnostic)', 'تنظير البطن التشخيصي', 'Endoscopy'],
  ['Nasal endoscopy', 'تنظير الأنف', 'ENT'], ['Flexible laryngoscopy', 'تنظير الحنجرة المرن', 'ENT'], ['Otoscopy (video)', 'تنظير الأذن', 'ENT'],
  ['Coronary angiography', 'قسطرة الشرايين التاجية التشخيصية', 'Cardio'], ['Percutaneous coronary intervention (PCI)', 'قسطرة علاجية ودعامة', 'Cardio'],
  ['Pacemaker implantation', 'زرع منظم ضربات القلب', 'Cardio'], ['Electrical cardioversion', 'إنعاش كهربائي لنظم القلب', 'Cardio'],
  ['Pleural tap (thoracentesis)', 'بزل الجنب', 'Procedure'], ['Ascitic tap (paracentesis)', 'بزل الحبن', 'Procedure'],
  ['Lumbar puncture', 'البزل القطني', 'Procedure'], ['Joint aspiration', 'بزل المفصل', 'Procedure'], ['Bone marrow biopsy', 'خزعة نقي العظم', 'Procedure'],
  ['Urinary catheterization', 'تركيب قثطرة بولية', 'Procedure'], ['Suprapubic catheter insertion', 'تركيب قثطرة فوق العانة', 'Procedure'],
  ['Nasogastric tube insertion', 'تركيب أنبوب أنفي معدي', 'Procedure'], ['Chest tube insertion', 'تركيب أنبوب صدري', 'Procedure'],
  ['Central line insertion', 'تركيب قثطرة وريدية مركزية', 'Procedure'], ['Blood transfusion', 'نقل الدم', 'Procedure'],
  ['Hemodialysis', 'الغسيل الكلوي الدموي', 'Procedure'], ['Phlebotomy (venesection)', 'الفصد', 'Procedure'],
  // Ortho
  ['Plaster cast application', 'تجبير بالجبس', 'Ortho'], ['Backslab application', 'جبيرة خلفية', 'Ortho'], ['Splint application', 'تطبيق جبيرة', 'Ortho'],
  ['Closed reduction of fracture', 'رد مغلق للكسر', 'Ortho'], ['Closed reduction of dislocation', 'رد مغلق للخلع', 'Ortho'],
  ['Cast removal', 'فك الجبس', 'Ortho'], ['Physiotherapy sessions', 'جلسات علاج طبيعي', 'Rehab'], ['Knee arthroscopy', 'تنظير الركبة', 'Ortho'],
  ['Shoulder arthroscopy', 'تنظير الكتف', 'Ortho'], ['Total knee replacement', 'تبديل مفصل الركبة الكامل', 'Ortho'],
  ['Total hip replacement', 'تبديل مفصل الورك الكامل', 'Ortho'], ['Carpal tunnel release', 'تحرير النفق الرسغي', 'Ortho'],
  ['Trigger finger release', 'تحرير الإصبع الزنادية', 'Ortho'], ['Open reduction and internal fixation (ORIF)', 'رد مفتوح وتثبيت داخلي', 'Ortho'],
  // General surgery
  ['Laparoscopic cholecystectomy', 'استئصال المرارة بالمنظار', 'Surgery'], ['Appendectomy', 'استئصال الزائدة الدودية', 'Surgery'],
  ['Inguinal hernia repair', 'إصلاح الفتق الإربي', 'Surgery'], ['Umbilical hernia repair', 'إصلاح الفتق السري', 'Surgery'],
  ['Hemorrhoidectomy', 'استئصال البواسير', 'Surgery'], ['Rubber band ligation of hemorrhoids', 'ربط البواسير بالحلقات المطاطية', 'Surgery'],
  ['Lateral internal sphincterotomy', 'قطع المصرة الداخلية الجانبي', 'Surgery'], ['Fistulotomy', 'شق الناسور', 'Surgery'],
  ['Pilonidal sinus excision', 'استئصال الناسور العصعصي', 'Surgery'], ['Thyroidectomy', 'استئصال الغدة الدرقية', 'Surgery'],
  ['Lumpectomy (breast)', 'استئصال كتلة الثدي', 'Surgery'], ['Mastectomy', 'استئصال الثدي', 'Surgery'], ['Varicose vein surgery', 'جراحة الدوالي', 'Surgery'],
  ['Sleeve gastrectomy', 'تكميم المعدة', 'Surgery'], ['Gastric bypass', 'تحويل مسار المعدة', 'Surgery'],
  // ENT / Eye surgery
  ['Tonsillectomy', 'استئصال اللوزتين', 'ENT'], ['Adenoidectomy', 'استئصال اللحمية', 'ENT'], ['Adenotonsillectomy', 'استئصال اللوزتين واللحمية', 'ENT'],
  ['Myringotomy with grommet insertion', 'بزل طبلة الأذن مع أنابيب تهوية', 'ENT'], ['Septoplasty', 'تعديل الحاجز الأنفي', 'ENT'],
  ['Functional endoscopic sinus surgery (FESS)', 'جراحة الجيوب بالمنظار', 'ENT'], ['Tympanoplasty', 'ترقيع طبلة الأذن', 'ENT'],
  ['Turbinate reduction', 'تصغير القرينات الأنفية', 'ENT'], ['Cataract surgery (phacoemulsification)', 'عملية الماء الأبيض (فاكو)', 'Eye'],
  ['Intravitreal injection', 'حقن داخل الجسم الزجاجي', 'Eye'], ['YAG laser capsulotomy', 'ليزر ياغ للمحفظة', 'Eye'],
  ['LASIK', 'ليزك لتصحيح النظر', 'Eye'], ['Chalazion incision and curettage', 'شق وكشط البردة', 'Eye'], ['Squint surgery', 'عملية الحول', 'Eye'],
  ['Pterygium excision', 'استئصال الظفرة', 'Eye'],
  // Uro / Gyn / Obs
  ['Extracorporeal shock wave lithotripsy (ESWL)', 'تفتيت الحصى بالموجات التصادمية', 'Uro'], ['Ureteroscopy with laser lithotripsy', 'تنظير الحالب وتفتيت الحصى بالليزر', 'Uro'],
  ['TURP', 'استئصال البروستات عبر الإحليل', 'Uro'], ['Varicocelectomy', 'استئصال دوالي الخصية', 'Uro'], ['Hydrocelectomy', 'استئصال القيلة المائية', 'Uro'],
  ['Orchidopexy', 'تثبيت الخصية', 'Uro'], ['Vasectomy', 'قطع القناة الدافقة', 'Uro'], ['IUD insertion', 'تركيب اللولب', 'Gyn'], ['IUD removal', 'إزالة اللولب', 'Gyn'],
  ['Contraceptive implant insertion', 'تركيب غرسة منع الحمل', 'Gyn'], ['Dilatation and curettage (D&C)', 'توسيع وكحت الرحم', 'Gyn'],
  ['Colposcopy', 'تنظير المهبل', 'Gyn'], ['LEEP / LLETZ', 'استئصال عنق الرحم بالحلقة', 'Gyn'], ['Cesarean section', 'ولادة قيصرية', 'Obs'],
  ['Normal vaginal delivery', 'ولادة طبيعية', 'Obs'], ['Cervical cerclage', 'ربط عنق الرحم', 'Obs'], ['Non-stress test (CTG)', 'تخطيط قلب الجنين', 'Obs'],
  ['Intrauterine insemination (IUI)', 'التلقيح داخل الرحم', 'Fertility'], ['In vitro fertilization (IVF)', 'أطفال الأنابيب', 'Fertility'],
  ['Ovulation induction', 'تحفيز الإباضة', 'Fertility'], ['Hysterectomy', 'استئصال الرحم', 'Gyn'], ['Myomectomy', 'استئصال الليفة الرحمية', 'Gyn'],
  ['Ovarian cystectomy', 'استئصال كيسة المبيض', 'Gyn'],
  // Dental
  ['Dental scaling and polishing', 'تنظيف وتلميع الأسنان', 'Dental'], ['Dental filling (composite)', 'حشوة ضوئية', 'Dental'],
  ['Root canal treatment', 'علاج عصب السن', 'Dental'], ['Tooth extraction', 'قلع السن', 'Dental'], ['Surgical extraction of wisdom tooth', 'قلع جراحي لضرس العقل', 'Dental'],
  ['Dental crown', 'تاج الأسنان', 'Dental'], ['Dental implant', 'زراعة الأسنان', 'Dental'], ['Orthodontic braces', 'تقويم الأسنان', 'Dental'],
  ['Fluoride varnish application', 'طلاء الفلورايد', 'Dental'], ['Fissure sealant', 'سد الشقوق', 'Dental'], ['Pulpotomy (child)', 'بتر اللب للطفل', 'Dental'],
  ['Teeth whitening', 'تبييض الأسنان', 'Dental'],
  // Derm / aesthetic
  ['Laser hair removal', 'إزالة الشعر بالليزر', 'Aesthetic'], ['Chemical peel', 'تقشير كيميائي', 'Aesthetic'], ['Microneedling', 'الإبر الدقيقة', 'Aesthetic'],
  ['Fractional CO2 laser', 'ليزر ثاني أكسيد الكربون التجزيئي', 'Aesthetic'], ['Phototherapy (NB-UVB)', 'العلاج الضوئي', 'Derm'],
  ['Hair transplant (FUE)', 'زراعة الشعر', 'Aesthetic'],
  // Pediatric / other
  ['Neonatal phototherapy', 'العلاج الضوئي لليرقان الوليدي', 'Peds'], ['Exchange transfusion', 'تبديل الدم', 'Peds'],
  ['Developmental assessment', 'تقييم التطور', 'Peds'], ['Growth assessment', 'تقييم النمو', 'Peds'], ['Speech therapy', 'علاج النطق', 'Rehab'],
  ['Occupational therapy', 'العلاج الوظيفي', 'Rehab'], ['Allergy skin prick test', 'اختبار وخز الجلد للحساسية', 'Allergy'],
  ['Patch testing', 'اختبار الرقعة', 'Allergy'], ['Diet counseling', 'استشارة غذائية', 'Counseling'], ['Smoking cessation counseling', 'استشارة الإقلاع عن التدخين', 'Counseling'],
];
const SUTURE_SITES = ['scalp', 'face', 'eyebrow', 'lip', 'chin', 'hand', 'finger', 'forearm', 'arm', 'leg', 'knee', 'foot', 'trunk', 'back'];
const SUTURE_AR = {
  scalp: 'فروة الرأس', face: 'الوجه', eyebrow: 'الحاجب', lip: 'الشفة', chin: 'الذقن', hand: 'اليد', finger: 'الإصبع', forearm: 'الساعد',
  arm: 'الذراع', leg: 'الساق', knee: 'الركبة', foot: 'القدم', trunk: 'الجذع', back: 'الظهر',
};
const JOINTS = [['knee', 'الركبة'], ['shoulder', 'الكتف'], ['elbow', 'المرفق'], ['wrist', 'الرسغ'], ['ankle', 'الكاحل'], ['hip', 'الورك'],
  ['subacromial bursa', 'الجراب تحت الأخرم'], ['plantar fascia', 'اللفافة الأخمصية'], ['trigger finger', 'الإصبع الزنادية'], ['de Quervain tendon sheath', 'غمد وتر دي كيرفان'],
  ['tennis elbow', 'مرفق التنس'], ['carpal tunnel', 'النفق الرسغي'], ['sacroiliac joint', 'المفصل العجزي الحرقفي'], ['facet joints', 'المفاصل الوجيهية']];

export function buildProcedures() {
  const out = [...PROCEDURES];
  for (const s of SUTURE_SITES) {
    out.push([`Suturing of laceration of the ${s}`, `خياطة جرح ${SUTURE_AR[s]}`, 'Minor']);
    out.push([`Wound closure with skin glue (${s})`, `إغلاق جرح ${SUTURE_AR[s]} بالغراء الجراحي`, 'Minor']);
  }
  for (const [j, jAr] of JOINTS) {
    out.push([`Corticosteroid injection — ${j}`, `حقن كورتيزون في ${jAr}`, 'Injection']);
    out.push([`Hyaluronic acid injection — ${j}`, `حقن حمض الهيالورونيك في ${jAr}`, 'Injection']);
    out.push([`PRP injection — ${j}`, `حقن البلازما في ${jAr}`, 'Injection']);
  }
  const ENDO_WITH = ['biopsy', 'polypectomy', 'band ligation of varices', 'dilatation', 'foreign body removal', 'hemostasis'];
  const ENDO_AR = { biopsy: 'مع خزعة', polypectomy: 'مع استئصال سليلة', 'band ligation of varices': 'مع ربط الدوالي', dilatation: 'مع توسيع', 'foreign body removal': 'مع إزالة جسم غريب', hemostasis: 'مع إيقاف نزف' };
  for (const [scope, scopeAr] of [['Upper GI endoscopy', 'تنظير المعدة'], ['Colonoscopy', 'تنظير القولون']]) {
    for (const w of ENDO_WITH) out.push([`${scope} with ${w}`, `${scopeAr} ${ENDO_AR[w]}`, 'Endoscopy']);
  }
  return dedupe(out);
}

// ---------------- Referral ----------------
export const REFERRAL_SPECIALTIES = [
  ['Cardiology', 'أمراض القلب'], ['Interventional cardiology', 'القسطرة القلبية'], ['Cardiothoracic surgery', 'جراحة القلب والصدر'],
  ['Pulmonology', 'الأمراض الصدرية'], ['Gastroenterology', 'الجهاز الهضمي'], ['Hepatology', 'أمراض الكبد'], ['Nephrology', 'أمراض الكلى'],
  ['Endocrinology', 'الغدد الصماء'], ['Diabetology', 'السكري'], ['Rheumatology', 'الروماتيزم'], ['Hematology', 'أمراض الدم'],
  ['Oncology', 'الأورام'], ['Radiation oncology', 'العلاج الإشعاعي'], ['Infectious diseases', 'الأمراض المعدية'], ['Neurology', 'الأمراض العصبية'],
  ['Neurosurgery', 'جراحة الجملة العصبية'], ['Psychiatry', 'الطب النفسي'], ['Clinical psychology', 'علم النفس السريري'], ['Dermatology', 'الأمراض الجلدية'],
  ['Allergy and immunology', 'الحساسية والمناعة'], ['General surgery', 'الجراحة العامة'], ['Laparoscopic surgery', 'جراحة المناظير'],
  ['Bariatric surgery', 'جراحة السمنة'], ['Breast surgery', 'جراحة الثدي'], ['Colorectal surgery', 'جراحة القولون والمستقيم'],
  ['Vascular surgery', 'جراحة الأوعية الدموية'], ['Plastic surgery', 'الجراحة التجميلية'], ['Burns unit', 'وحدة الحروق'],
  ['Orthopedics', 'جراحة العظام والكسور'], ['Spine surgery', 'جراحة العمود الفقري'], ['Sports medicine', 'الطب الرياضي'],
  ['Hand surgery', 'جراحة اليد'], ['Urology', 'المسالك البولية'], ['Andrology', 'أمراض الذكورة'], ['Obstetrics and gynecology', 'النسائية والتوليد'],
  ['Fertility (IVF) center', 'مركز الخصوبة وأطفال الأنابيب'], ['Maternal-fetal medicine', 'طب الأم والجنين'], ['Pediatrics', 'طب الأطفال'],
  ['Neonatology', 'حديثي الولادة'], ['Pediatric surgery', 'جراحة الأطفال'], ['Pediatric cardiology', 'قلب الأطفال'], ['Pediatric neurology', 'أعصاب الأطفال'],
  ['Pediatric endocrinology', 'غدد الأطفال'], ['Developmental pediatrics', 'تطور الطفل'], ['Ophthalmology', 'طب العيون'], ['Retina specialist', 'اختصاص الشبكية'],
  ['Pediatric ophthalmology', 'عيون الأطفال'], ['ENT (otolaryngology)', 'الأنف والأذن والحنجرة'], ['Audiology', 'السمعيات'], ['Speech therapy', 'علاج النطق'],
  ['Dentistry', 'طب الأسنان'], ['Oral and maxillofacial surgery', 'جراحة الفم والوجه والفكين'], ['Orthodontics', 'تقويم الأسنان'],
  ['Physiotherapy', 'العلاج الطبيعي'], ['Physical medicine and rehabilitation', 'الطب الفيزيائي والتأهيل'], ['Pain clinic', 'عيادة الألم'],
  ['Nutrition and dietetics', 'التغذية'], ['Radiology', 'الأشعة'], ['Interventional radiology', 'الأشعة التداخلية'], ['Nuclear medicine', 'الطب النووي'],
  ['Emergency department', 'الطوارئ'], ['Intensive care', 'العناية المركزة'], ['Geriatrics', 'طب المسنين'], ['Palliative care', 'الرعاية التلطيفية'],
  ['Genetics', 'الوراثة الطبية'], ['Sleep medicine', 'طب النوم'], ['Family medicine', 'طب الأسرة'], ['Internal medicine', 'الباطنية'],
];
export function buildReferralSpecialties() {
  return REFERRAL_SPECIALTIES.map(([en, ar]) => [en, ar, 'Specialty']);
}

const REFERRAL_REASONS = [
  ['Further evaluation and management', 'لمزيد من التقييم والعلاج'], ['Specialist opinion', 'لأخذ رأي اختصاصي'],
  ['Surgical opinion', 'لأخذ رأي جراحي'], ['Urgent assessment', 'لتقييم عاجل'], ['Investigation not available at this clinic', 'لفحص غير متوفر في هذه العيادة'],
  ['Failure to respond to first-line treatment', 'لعدم الاستجابة للعلاج الأولي'], ['Suspected malignancy', 'لاشتباه بورم خبيث'],
  ['Red-flag symptoms', 'لوجود أعراض إنذارية'], ['Admission and inpatient care', 'للإدخال والعلاج في المستشفى'],
  ['Procedure planning', 'لتخطيط الإجراء'], ['Second opinion requested by the patient', 'لرأي ثانٍ بطلب المريض'],
  ['Co-management of chronic disease', 'للمشاركة في علاج المرض المزمن'], ['Pre-operative assessment', 'لتقييم ما قبل العملية'],
  ['Physiotherapy and rehabilitation', 'للعلاج الطبيعي والتأهيل'], ['Dietary assessment and counseling', 'للتقييم والإرشاد الغذائي'],
];
export function buildReferralReasons() {
  return REFERRAL_REASONS.map(([en, ar]) => [en, ar, 'Reason']);
}

// ---------------- Report statements ----------------
const REPORT_STATEMENTS = [
  ['Patient advised rest for', 'نُصح المريض بالراحة لمدة'], ['Sick leave granted for', 'مُنح إجازة مرضية لمدة'],
  ['Fit to return to work', 'لائق للعودة إلى العمل'], ['Fit to return to school', 'لائق للعودة إلى المدرسة'],
  ['Fit for sports participation', 'لائق لممارسة الرياضة'], ['Fit to travel', 'لائق للسفر'], ['Fit for surgery from a medical point of view', 'لائق للعملية من الناحية الطبية'],
  ['Medically fit with no contraindications', 'لائق طبياً دون موانع'], ['Clinical examination unremarkable', 'الفحص السريري دون ملاحظات'],
  ['Vital signs within normal limits', 'العلامات الحيوية ضمن الحدود الطبيعية'], ['Investigations within normal limits', 'الفحوصات ضمن الحدود الطبيعية'],
  ['Condition improving on treatment', 'الحالة تتحسن على العلاج'], ['Condition stable', 'الحالة مستقرة'], ['Condition requires close follow-up', 'الحالة تتطلب متابعة دقيقة'],
  ['Follow-up after 1 week', 'المراجعة بعد أسبوع'], ['Follow-up after 2 weeks', 'المراجعة بعد أسبوعين'], ['Follow-up after 1 month', 'المراجعة بعد شهر'],
  ['Follow-up after 3 months', 'المراجعة بعد 3 أشهر'], ['Return immediately if symptoms worsen', 'المراجعة فوراً عند تفاقم الأعراض'],
  ['Patient counseled about the diagnosis and treatment plan', 'تم شرح التشخيص وخطة العلاج للمريض'],
  ['Parents counseled about the diagnosis and warning signs', 'تم شرح التشخيص وعلامات الخطر للوالدين'],
  ['Informed consent obtained', 'تم أخذ الموافقة المستنيرة'], ['Patient declined the recommended treatment', 'رفض المريض العلاج الموصى به'],
  ['Lifestyle modification advised (diet, exercise, weight loss)', 'نُصح بتعديل نمط الحياة (الحمية والرياضة وإنقاص الوزن)'],
  ['Low-salt diet advised', 'نُصح بحمية قليلة الملح'], ['Diabetic diet advised', 'نُصح بحمية السكري'], ['Increase fluid intake', 'الإكثار من السوائل'],
  ['Avoid NSAIDs', 'تجنب مضادات الالتهاب غير الستيرويدية'], ['Complete the full course of antibiotics', 'إكمال كامل جرعة المضاد الحيوي'],
  ['Medical report issued at the patient\'s request', 'صدر التقرير الطبي بناءً على طلب المريض'], ['This report is issued for official use', 'صدر هذا التقرير للاستعمال الرسمي'],
];
export function buildReports() {
  return REPORT_STATEMENTS.map(([en, ar]) => [en, ar, 'Report']);
}
