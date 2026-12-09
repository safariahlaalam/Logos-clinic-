// Extra order entries for labs, imaging, histopathology and procedures:
// specific tests a clinic actually orders (allergens, organisms, markers,
// drug levels, side-specific imaging, guided biopsies, site-specific minor
// procedures). Merged after the base lists in build.mjs; duplicates removed.
// Each entry: [english, arabic, badge]

const SIDES = [
  ['right', 'الأيمن', 'اليمنى'],
  ['left', 'الأيسر', 'اليسرى'],
  ['bilateral', 'للجهتين', 'للجهتين'],
];

/* =============================== Laboratory =============================== */

const SPECIFIC_IGE = [
  // Foods
  ['Cow milk', 'حليب البقر'], ['Alpha-lactalbumin', 'ألفا لاكتالبومين'], ['Beta-lactoglobulin', 'بيتا لاكتوغلوبيولين'], ['Casein', 'الكازين'],
  ['Egg white', 'بياض البيض'], ['Egg yolk', 'صفار البيض'], ['Ovomucoid', 'الأوفوميوكويد'], ['Wheat', 'القمح'], ['Gluten', 'الغلوتين'],
  ['Barley', 'الشعير'], ['Oat', 'الشوفان'], ['Rice', 'الرز'], ['Corn (maize)', 'الذرة'], ['Soybean', 'فول الصويا'], ['Peanut', 'الفول السوداني'],
  ['Hazelnut', 'البندق'], ['Almond', 'اللوز'], ['Walnut', 'الجوز'], ['Cashew nut', 'الكاجو'], ['Pistachio', 'الفستق الحلبي'],
  ['Sesame seed', 'السمسم'], ['Mustard', 'الخردل'], ['Codfish', 'سمك القد'], ['Tuna', 'التونة'], ['Salmon', 'السلمون'],
  ['Shrimp', 'الروبيان'], ['Crab', 'السلطعون'], ['Lobster', 'الكركند'], ['Mussel', 'بلح البحر'], ['Chicken meat', 'لحم الدجاج'],
  ['Beef', 'لحم البقر'], ['Lamb', 'لحم الغنم'], ['Tomato', 'الطماطم'], ['Potato', 'البطاطا'], ['Carrot', 'الجزر'], ['Celery', 'الكرفس'],
  ['Banana', 'الموز'], ['Kiwi', 'الكيوي'], ['Strawberry', 'الفراولة'], ['Orange', 'البرتقال'], ['Apple', 'التفاح'], ['Peach', 'الخوخ'],
  ['Mango', 'المانجو'], ['Date fruit', 'التمر'], ['Chickpea', 'الحمص'], ['Lentil', 'العدس'], ['Pea', 'البازلاء'], ['Cocoa', 'الكاكاو'],
  ['Garlic', 'الثوم'], ['Onion', 'البصل'], ['Yeast (baker\'s)', 'خميرة الخبز'],
  // Inhalants
  ['House dust mite (D. pteronyssinus)', 'عث غبار المنزل (D. pteronyssinus)'], ['House dust mite (D. farinae)', 'عث غبار المنزل (D. farinae)'],
  ['House dust', 'غبار المنزل'], ['Cat dander', 'وبر القطط'], ['Dog dander', 'وبر الكلاب'], ['Horse dander', 'وبر الخيل'],
  ['Cockroach', 'الصرصور'], ['Feathers mix', 'خليط الريش'], ['Mouse epithelium', 'ظهارة الفأر'], ['Rabbit epithelium', 'ظهارة الأرنب'],
  ['Bermuda grass', 'عشب برمودا'], ['Timothy grass', 'عشب تيموثي'], ['Rye grass', 'عشب الشيلم'], ['Grass pollen mix', 'خليط حبوب لقاح الأعشاب'],
  ['Olive tree pollen', 'حبوب لقاح شجر الزيتون'], ['Date palm pollen', 'حبوب لقاح النخيل'], ['Mesquite pollen', 'حبوب لقاح المسكيت'],
  ['Birch pollen', 'حبوب لقاح البتولا'], ['Cypress pollen', 'حبوب لقاح السرو'], ['Eucalyptus pollen', 'حبوب لقاح الكينا'],
  ['Ragweed pollen', 'حبوب لقاح الرجيد'], ['Mugwort pollen', 'حبوب لقاح الشيح'], ['Plantain pollen', 'حبوب لقاح لسان الحمل'],
  ['Russian thistle (Salsola)', 'حبوب لقاح السالسولا'], ['Chenopodium pollen', 'حبوب لقاح الرمرام'], ['Tree pollen mix', 'خليط حبوب لقاح الأشجار'],
  ['Weed pollen mix', 'خليط حبوب لقاح الحشائش'], ['Alternaria alternata', 'فطر الألترناريا'], ['Aspergillus fumigatus', 'فطر الرشاشيات الدخناء'],
  ['Cladosporium herbarum', 'فطر الكلادوسبوريوم'], ['Penicillium notatum', 'فطر البنسيليوم'], ['Candida albicans', 'المبيضات البيض'],
  ['Mould mix', 'خليط العفن'],
  // Insects, drugs, occupational
  ['Honey bee venom', 'سم نحل العسل'], ['Wasp venom', 'سم الدبور'], ['Fire ant', 'النمل الناري'], ['Mosquito', 'البعوض'],
  ['Penicillin G', 'البنسلين G'], ['Penicillin V', 'البنسلين V'], ['Amoxicillin', 'الأموكسيسيلين'], ['Ampicillin', 'الأمبيسيلين'],
  ['Cefaclor', 'السيفاكلور'], ['Insulin (human)', 'الإنسولين البشري'], ['Chlorhexidine', 'الكلورهيكسيدين'], ['Latex', 'اللاتكس'],
  ['Gelatin', 'الجيلاتين'], ['Anisakis', 'الأنيساكس'], ['Alpha-gal', 'ألفا غال'],
];

// [organism, arabic, which antibody tests]
const SEROLOGY_ORGANISMS = [
  ['Toxoplasma gondii', 'التوكسوبلازما', ['IgM', 'IgG', 'IgG avidity']], ['Rubella virus', 'فيروس الحصبة الألمانية', ['IgM', 'IgG', 'IgG avidity']],
  ['Cytomegalovirus (CMV)', 'الفيروس المضخم للخلايا', ['IgM', 'IgG', 'IgG avidity']], ['Herpes simplex virus type 1', 'فيروس الهربس البسيط النوع 1', ['IgM', 'IgG']],
  ['Herpes simplex virus type 2', 'فيروس الهربس البسيط النوع 2', ['IgM', 'IgG']], ['Varicella-zoster virus', 'فيروس الحماق النطاقي', ['IgM', 'IgG']],
  ['Epstein-Barr virus VCA', 'المستضد القفيصي لفيروس إبشتاين بار', ['IgM', 'IgG']], ['Epstein-Barr virus EBNA', 'المستضد النووي لفيروس إبشتاين بار', ['IgG']],
  ['Measles virus', 'فيروس الحصبة', ['IgM', 'IgG']], ['Mumps virus', 'فيروس النكاف', ['IgM', 'IgG']], ['Parvovirus B19', 'الفيروس الصغير B19', ['IgM', 'IgG']],
  ['Hepatitis A virus', 'فيروس التهاب الكبد A', ['IgM', 'total antibody']], ['Hepatitis E virus', 'فيروس التهاب الكبد E', ['IgM', 'IgG']],
  ['Hepatitis D virus', 'فيروس التهاب الكبد D', ['total antibody']], ['Hepatitis B core', 'المستضد اللبي لالتهاب الكبد B', ['IgM']],
  ['Hepatitis B e', 'المستضد e لالتهاب الكبد B', ['antibody (anti-HBe)']], ['Brucella', 'البروسيلا', ['IgM', 'IgG']],
  ['Salmonella typhi', 'السالمونيلا التيفية', ['IgM', 'IgG']], ['Mycoplasma pneumoniae', 'المفطورة الرئوية', ['IgM', 'IgG']],
  ['Chlamydia pneumoniae', 'المتدثرة الرئوية', ['IgM', 'IgG']], ['Chlamydia trachomatis', 'المتدثرة الحثرية', ['IgG', 'IgA']],
  ['Legionella pneumophila', 'الفيلقية المستروحة', ['antibody']], ['Bordetella pertussis', 'البورديتيلة الشاهوقية', ['IgG', 'IgA']],
  ['Helicobacter pylori', 'جرثومة المعدة', ['IgG', 'IgA']], ['Leishmania (rK39)', 'الليشمانيا (rK39)', ['antibody']],
  ['Echinococcus (hydatid)', 'المشوكة (الأكياس العدرية)', ['IgG']], ['Toxocara', 'التوكسوكارا', ['IgG']], ['Strongyloides', 'الأسطوانيات', ['IgG']],
  ['Schistosoma', 'البلهارسيا', ['antibody']], ['Entamoeba histolytica', 'الأميبا الحالة للنسج', ['antibody']],
  ['Dengue virus', 'فيروس حمى الضنك', ['IgM', 'IgG']], ['West Nile virus', 'فيروس غرب النيل', ['IgM', 'IgG']],
  ['Crimean-Congo hemorrhagic fever virus', 'فيروس حمى القرم والكونغو النزفية', ['IgM', 'IgG']], ['Coxiella burnetii (Q fever)', 'الكوكسيلا (حمى كيو)', ['IgM', 'IgG']],
  ['Rickettsia', 'الريكتسيا', ['IgM', 'IgG']], ['Borrelia burgdorferi (Lyme)', 'البوريليا (داء لايم)', ['IgM', 'IgG']],
  ['Leptospira', 'البريمية', ['IgM']], ['Aspergillus', 'الرشاشيات', ['IgG', 'antigen (galactomannan)']],
  ['SARS-CoV-2', 'فيروس كورونا المستجد', ['IgG (spike)', 'IgG (nucleocapsid)']], ['HTLV-I/II', 'فيروس HTLV-I/II', ['antibody']],
  ['Tetanus toxoid', 'ذوفان الكزاز', ['IgG (immunity)']], ['Diphtheria toxoid', 'ذوفان الخناق', ['IgG (immunity)']],
  ['Pneumococcal serotypes', 'أنماط المكورات الرئوية', ['IgG (vaccine response)']], ['Hepatitis B surface', 'المستضد السطحي لالتهاب الكبد B', ['antibody titer (post-vaccine)']],
];
const AB_AR = {
  IgM: 'IgM', IgG: 'IgG', IgA: 'IgA', 'IgG avidity': 'شراهة IgG', 'total antibody': 'الأضداد الكلية', antibody: 'الأضداد',
  'antibody (anti-HBe)': 'الأضداد (anti-HBe)', 'antigen (galactomannan)': 'المستضد (غالاكتومانان)', 'IgG (spike)': 'IgG (البروتين الشوكي)',
  'IgG (nucleocapsid)': 'IgG (القفيصة النووية)', 'IgG (immunity)': 'IgG (المناعة)', 'IgG (vaccine response)': 'IgG (الاستجابة للقاح)',
  'antibody titer (post-vaccine)': 'عيار الأضداد (بعد اللقاح)',
};

// [organism/target, arabic, specimens]
const PCR_TARGETS = [
  ['SARS-CoV-2', 'فيروس كورونا المستجد', ['Nasopharyngeal swab', 'Saliva']], ['Influenza A/B', 'الإنفلونزا A/B', ['Nasopharyngeal swab']],
  ['RSV', 'الفيروس المخلوي التنفسي', ['Nasopharyngeal swab']], ['Respiratory viral panel', 'لوحة الفيروسات التنفسية', ['Nasopharyngeal swab']],
  ['Pertussis (Bordetella)', 'السعال الديكي', ['Nasopharyngeal swab']], ['Mycoplasma pneumoniae', 'المفطورة الرئوية', ['Nasopharyngeal swab', 'Sputum']],
  ['Mycobacterium tuberculosis', 'المتفطرة السلية', ['Sputum', 'Urine', 'CSF', 'Pleural fluid', 'Tissue']], ['Pneumocystis jirovecii', 'المتكيسة الرئوية', ['Bronchoalveolar lavage', 'Sputum']],
  ['Herpes simplex virus 1/2', 'فيروس الهربس البسيط', ['CSF', 'Lesion swab', 'Blood']], ['Varicella-zoster virus', 'فيروس الحماق النطاقي', ['CSF', 'Lesion swab']],
  ['Enterovirus', 'الفيروسات المعوية', ['CSF', 'Stool']], ['Meningitis/encephalitis panel', 'لوحة التهاب السحايا والدماغ', ['CSF']],
  ['Cytomegalovirus (CMV) viral load', 'الحمل الفيروسي للفيروس المضخم للخلايا', ['Blood', 'Urine']], ['EBV viral load', 'الحمل الفيروسي لإبشتاين بار', ['Blood']],
  ['BK virus', 'فيروس BK', ['Blood', 'Urine']], ['Adenovirus', 'الفيروس الغدي', ['Blood', 'Stool', 'Eye swab']], ['Parvovirus B19', 'الفيروس الصغير B19', ['Blood']],
  ['HIV-1 RNA viral load', 'الحمل الفيروسي لفيروس العوز المناعي', ['Blood']], ['HIV-1 proviral DNA (infant)', 'الحمض النووي لفيروس العوز المناعي (للرضيع)', ['Blood']],
  ['HCV genotype', 'النمط الجيني لالتهاب الكبد C', ['Blood']], ['HBV genotype and resistance', 'النمط الجيني والمقاومة لالتهاب الكبد B', ['Blood']],
  ['HDV RNA', 'الحمض الريبي لالتهاب الكبد D', ['Blood']], ['Brucella', 'البروسيلا', ['Blood']], ['Leishmania', 'الليشمانيا', ['Blood', 'Tissue', 'Bone marrow']],
  ['Malaria (Plasmodium)', 'الملاريا', ['Blood']], ['Dengue virus', 'فيروس حمى الضنك', ['Blood']], ['Crimean-Congo hemorrhagic fever virus', 'فيروس حمى القرم والكونغو', ['Blood']],
  ['Chlamydia trachomatis', 'المتدثرة الحثرية', ['Endocervical swab', 'Urethral swab', 'First-void urine']], ['Neisseria gonorrhoeae', 'النيسرية البنية', ['Endocervical swab', 'Urethral swab', 'First-void urine']],
  ['Trichomonas vaginalis', 'المشعرات المهبلية', ['High vaginal swab', 'First-void urine']], ['Mycoplasma genitalium', 'المفطورة التناسلية', ['Endocervical swab', 'First-void urine']],
  ['Ureaplasma', 'اليوريا بلازما', ['Endocervical swab', 'Semen']], ['Sexually transmitted infections panel', 'لوحة الأمراض المنقولة جنسياً', ['Endocervical swab', 'First-void urine']],
  ['HPV genotyping (16/18)', 'التنميط الجيني لفيروس الورم الحليمي (16/18)', ['Cervical sample']], ['Group B Streptococcus', 'العقديات من المجموعة B', ['Vaginal-rectal swab']],
  ['MRSA screen', 'تحري المكورات العنقودية المقاومة', ['Nasal swab']], ['Carbapenemase genes (CRE screen)', 'جينات الكاربابينيماز', ['Rectal swab']],
  ['Clostridioides difficile toxin gene', 'جين ذيفان المطثية العسيرة', ['Stool']], ['Gastrointestinal pathogen panel', 'لوحة مسببات التهاب الأمعاء', ['Stool']],
  ['Norovirus', 'فيروس نورو', ['Stool']], ['Rotavirus', 'الفيروس الدوار', ['Stool']], ['Toxoplasma gondii', 'التوكسوبلازما', ['Blood', 'Amniotic fluid', 'CSF']],
  ['Cytomegalovirus (congenital)', 'الفيروس المضخم للخلايا (الخلقي)', ['Urine', 'Saliva']], ['Bacterial 16S rRNA', 'الحمض الريبي البكتيري 16S', ['Tissue', 'Synovial fluid', 'CSF']],
  ['Fungal ITS sequencing', 'التسلسل الجيني الفطري', ['Tissue']], ['Sepsis panel (blood culture identification)', 'لوحة تحديد جراثيم مزرعة الدم', ['Blood culture']],
];
const SPECIMEN_AR = {
  'Nasopharyngeal swab': 'مسحة البلعوم الأنفي', Saliva: 'اللعاب', Sputum: 'القشع', Urine: 'البول', CSF: 'السائل الدماغي الشوكي',
  'Pleural fluid': 'السائل الجنبي', Tissue: 'النسيج', 'Bronchoalveolar lavage': 'غسل القصبات والأسناخ', 'Lesion swab': 'مسحة الآفة',
  Blood: 'الدم', Stool: 'البراز', 'Eye swab': 'مسحة العين', 'Bone marrow': 'نقي العظم', 'Endocervical swab': 'مسحة عنق الرحم',
  'Urethral swab': 'مسحة الإحليل', 'First-void urine': 'البول الأول', 'High vaginal swab': 'مسحة مهبلية عالية', Semen: 'السائل المنوي',
  'Cervical sample': 'عينة عنق الرحم', 'Vaginal-rectal swab': 'مسحة مهبلية شرجية', 'Nasal swab': 'مسحة الأنف', 'Rectal swab': 'مسحة شرجية',
  'Amniotic fluid': 'السائل الأمنيوسي', 'Synovial fluid': 'السائل الزليلي', 'Blood culture': 'مزرعة الدم',
};

const EXTRA_CULTURE_SPECIMENS = [
  ['Bronchoalveolar lavage', 'غسل القصبات والأسناخ'], ['Tracheal aspirate', 'رشافة الرغامى'], ['Endotracheal tube aspirate', 'رشافة الأنبوب الرغامي'],
  ['Peritoneal dialysis fluid', 'سائل الديال الصفاقي'], ['Bile', 'الصفراء'], ['Bone', 'العظم'], ['Prosthetic joint tissue', 'نسيج المفصل الصناعي'],
  ['Corneal scraping', 'كشط القرنية'], ['Conjunctival swab', 'مسحة الملتحمة'], ['Breast milk', 'حليب الأم'], ['Abscess aspirate', 'رشافة الخراج'],
  ['Pericardial fluid', 'سائل التامور'], ['Amniotic fluid', 'السائل الأمنيوسي'], ['Umbilical swab (neonate)', 'مسحة السرة للوليد'],
  ['Rectal swab', 'مسحة شرجية'], ['Perianal swab', 'مسحة حول الشرج'], ['Diabetic foot ulcer tissue', 'نسيج قرحة القدم السكرية'],
  ['Burn wound swab', 'مسحة جرح الحرق'], ['Central line blood (paired)', 'دم من القثطرة المركزية (مزدوج)'], ['Suprapubic urine', 'البول فوق العانة'],
  ['Catheter urine', 'بول القثطرة'], ['Prostatic secretion', 'إفراز البروستات'], ['Vitreous fluid', 'السائل الزجاجي'], ['Sinus aspirate', 'رشافة الجيب'],
];

const AUTOANTIBODIES = [
  ['Anti-Sm', 'أضداد Sm'], ['Anti-RNP (U1-RNP)', 'أضداد RNP'], ['Anti-Ro (SSA)', 'أضداد Ro (SSA)'], ['Anti-La (SSB)', 'أضداد La (SSB)'],
  ['Anti-Scl-70 (topoisomerase I)', 'أضداد Scl-70'], ['Anti-centromere antibodies', 'أضداد القسيم المركزي'], ['Anti-Jo-1', 'أضداد Jo-1'],
  ['Myositis antibody panel', 'لوحة أضداد التهاب العضلات'], ['Anti-histone antibodies', 'أضداد الهستون'], ['Anti-ribosomal P', 'أضداد الريبوزوم P'],
  ['Anti-nucleosome antibodies', 'أضداد النيوكليوسوم'], ['Anti-C1q antibodies', 'أضداد C1q'], ['Anti-PR3 (c-ANCA)', 'أضداد PR3'],
  ['Anti-MPO (p-ANCA)', 'أضداد MPO'], ['Anti-GBM antibodies', 'أضداد الغشاء القاعدي الكبيبي'], ['Anti-PLA2R antibodies', 'أضداد PLA2R'],
  ['Anti-beta2-glycoprotein I (IgG/IgM)', 'أضداد بيتا 2 غليكوبروتين I'], ['Anti-cardiolipin IgG', 'أضداد الكارديوليبين IgG'], ['Anti-cardiolipin IgM', 'أضداد الكارديوليبين IgM'],
  ['Anti-endomysial antibodies (EMA)', 'أضداد البطانة العضلية'], ['Anti-deamidated gliadin peptide (DGP) IgG', 'أضداد الغليادين منزوع الأميد IgG'],
  ['Anti-tTG IgG', 'أضداد tTG IgG'], ['Anti-parietal cell antibodies', 'أضداد الخلايا الجدارية'], ['Anti-intrinsic factor antibodies', 'أضداد العامل الداخلي'],
  ['ASCA (anti-Saccharomyces)', 'أضداد الخميرة ASCA'], ['Anti-LKM-1', 'أضداد LKM-1'], ['Anti-SLA/LP', 'أضداد SLA/LP'], ['Anti-F-actin', 'أضداد الأكتين'],
  ['Anti-GAD65 antibodies', 'أضداد GAD65'], ['Anti-IA2 antibodies', 'أضداد IA2'], ['Insulin autoantibodies', 'الأضداد الذاتية للإنسولين'],
  ['Zinc transporter 8 (ZnT8) antibodies', 'أضداد ناقل الزنك 8'], ['Islet cell antibodies', 'أضداد خلايا الجزر'], ['Anti-21-hydroxylase (adrenal) antibodies', 'أضداد الكظر'],
  ['Acetylcholine receptor antibodies', 'أضداد مستقبل الأسيتيل كولين'], ['Anti-MuSK antibodies', 'أضداد MuSK'], ['Aquaporin-4 (NMO) antibodies', 'أضداد أكوابورين 4'],
  ['MOG antibodies', 'أضداد MOG'], ['Anti-NMDA receptor antibodies', 'أضداد مستقبل NMDA'], ['Paraneoplastic antibody panel', 'لوحة الأضداد المصاحبة للأورام'],
  ['Anti-ganglioside antibodies (GM1, GQ1b)', 'أضداد الغانغليوزيد'], ['Voltage-gated calcium channel antibodies', 'أضداد قنوات الكالسيوم'],
  ['Anti-desmoglein 1 and 3', 'أضداد الديزموغلين 1 و3'], ['Anti-BP180 / BP230', 'أضداد BP180/BP230'], ['Cryoglobulins', 'الغلوبيولينات القرية'],
  ['Anti-thyroid stimulating immunoglobulin (TSI)', 'الغلوبيولين المناعي المحفز للدرقية'], ['Anti-sperm antibodies', 'أضداد النطاف'],
  ['Anti-ovarian antibodies', 'أضداد المبيض'], ['Anti-platelet antibodies', 'أضداد الصفيحات'], ['Heparin-induced thrombocytopenia (anti-PF4) antibodies', 'أضداد PF4 (نقص الصفيحات بالهيبارين)'],
  ['Anti-neutrophil antibodies', 'أضداد العدلات'], ['Red cell antibody screen', 'تحري أضداد الكريات الحمر'], ['Red cell antibody identification', 'تحديد أضداد الكريات الحمر'],
  ['Cold agglutinins', 'الراصات الباردة'], ['Anti-CarP antibodies', 'أضداد CarP'], ['Anti-MCV antibodies', 'أضداد MCV'],
];

const HORMONES = [
  ['Serum cortisol (midnight)', 'الكورتيزول منتصف الليل'], ['Late-night salivary cortisol', 'الكورتيزول اللعابي ليلاً'], ['24-hour urine free cortisol', 'الكورتيزول الحر في بول 24 ساعة'],
  ['Plasma renin activity', 'نشاط الرينين في البلازما'], ['Direct renin concentration', 'تركيز الرينين المباشر'], ['Serum aldosterone', 'الألدوستيرون في المصل'],
  ['Plasma free metanephrines', 'الميتانيفرين الحر في البلازما'], ['24-hour urine catecholamines', 'الكاتيكولامينات في بول 24 ساعة'],
  ['24-hour urine VMA', 'حمض الفانيليل مانديليك في بول 24 ساعة'], ['24-hour urine 5-HIAA', '5-HIAA في بول 24 ساعة'],
  ['Androstenedione', 'الأندروستينيديون'], ['Dihydrotestosterone (DHT)', 'ثنائي هيدروتستوستيرون'], ['Bioavailable testosterone', 'التستوستيرون المتاح حيوياً'],
  ['Inhibin B', 'الإنهيبين B'], ['Estrone', 'الإسترون'], ['Progesterone (luteal phase)', 'البروجسترون في الطور الأصفري'],
  ['FSH, LH and estradiol (day 2-3)', 'FSH وLH والإستراديول (اليوم 2-3)'], ['Macroprolactin', 'البرولاكتين الكبير'], ['Prolactin (repeat, rested)', 'البرولاكتين (إعادة بعد الراحة)'],
  ['Total T4', 'T4 الكلي'], ['Total T3', 'T3 الكلي'], ['Reverse T3', 'T3 العكسي'], ['Thyroxine-binding globulin (TBG)', 'الغلوبيولين الرابط للثيروكسين'],
  ['Growth hormone (post-glucose)', 'هرمون النمو بعد الغلوكوز'], ['IGFBP-3', 'البروتين الرابط IGFBP-3'], ['Vasopressin (copeptin)', 'الكوبيبتين'],
  ['Antidiuretic hormone (ADH)', 'الهرمون المضاد لإدرار البول'], ['Gastrin', 'الغاسترين'], ['Insulin (post-prandial)', 'الإنسولين بعد الأكل'],
  ['Proinsulin', 'طليعة الإنسولين'], ['Beta-hydroxybutyrate', 'بيتا هيدروكسي بوتيرات'], ['Fructosamine', 'الفركتوزامين'], ['Glycated albumin', 'الألبومين السكري'],
  ['1,25-dihydroxy vitamin D', 'فيتامين د 1،25-ثنائي الهيدروكسيل'], ['PTH-related peptide (PTHrP)', 'الببتيد المرتبط بهرمون جارات الدرقية'],
  ['Osteocalcin', 'الأوستيوكالسين'], ['CTX (beta-CrossLaps)', 'مؤشر ارتشاف العظم CTX'], ['P1NP', 'مؤشر تكوين العظم P1NP'],
  ['Beta-hCG (serum, qualitative)', 'هرمون الحمل النوعي في الدم'], ['Beta-hCG serial (48 hours)', 'هرمون الحمل المتسلسل بعد 48 ساعة'],
  ['PAPP-A and free beta-hCG (first trimester screen)', 'فحص الثلث الأول (PAPP-A وhCG)'], ['Quadruple screen (second trimester)', 'الفحص الرباعي للثلث الثاني'],
  ['Non-invasive prenatal testing (cell-free DNA)', 'فحص الحمض النووي الجنيني في دم الأم'], ['Leptin', 'اللبتين'], ['Adiponectin', 'الأديبونكتين'],
  ['Erythropoietin', 'الإريثروبويتين'], ['Melatonin', 'الميلاتونين'], ['Serotonin', 'السيروتونين'], ['Chromogranin B', 'كروموغرانين B'],
  ['Pancreatic polypeptide', 'عديد الببتيد البنكرياسي'], ['VIP (vasoactive intestinal peptide)', 'الببتيد المعوي الفعال وعائياً'], ['Glucagon', 'الغلوكاغون'],
];

const DRUG_LEVELS = [
  ['Gentamicin peak and trough', 'مستوى الجنتامايسين الأعلى والأدنى'], ['Amikacin level', 'مستوى الأميكاسين'], ['Vancomycin peak', 'المستوى الأعلى للفانكومايسين'],
  ['Cyclosporine level', 'مستوى السيكلوسبورين'], ['Sirolimus level', 'مستوى السيروليموس'], ['Everolimus level', 'مستوى الإيفيروليموس'],
  ['Mycophenolic acid level', 'مستوى حمض الميكوفينوليك'], ['Methotrexate level', 'مستوى الميثوتريكسات'], ['Theophylline level', 'مستوى الثيوفيلين'],
  ['Phenobarbital level', 'مستوى الفينوباربيتال'], ['Levetiracetam level', 'مستوى الليفيتيراسيتام'], ['Lamotrigine level', 'مستوى اللاموتريجين'],
  ['Topiramate level', 'مستوى التوبيرامات'], ['Oxcarbazepine (MHD) level', 'مستوى الأوكسكاربازيبين'], ['Ethosuximide level', 'مستوى الإيثوسكسيميد'],
  ['Clozapine level', 'مستوى الكلوزابين'], ['Olanzapine level', 'مستوى الأولانزابين'], ['Amitriptyline/nortriptyline level', 'مستوى الأميتريبتيلين'],
  ['Imipramine level', 'مستوى الإيميبرامين'], ['Hydroxychloroquine level', 'مستوى الهيدروكسي كلوروكين'], ['Infliximab level and antibodies', 'مستوى الإنفليكسيماب وأضداده'],
  ['Adalimumab level and antibodies', 'مستوى الأداليموماب وأضداده'], ['Voriconazole level', 'مستوى الفوريكونازول'], ['Posaconazole level', 'مستوى البوساكونازول'],
  ['Flecainide level', 'مستوى الفليكاينيد'], ['Amiodarone level', 'مستوى الأميودارون'], ['Procainamide level', 'مستوى البروكاييناميد'],
  ['Busulfan level', 'مستوى البوسولفان'], ['Thiopurine metabolites (6-TGN, 6-MMP)', 'مستقلبات الثيوبيورين'], ['TPMT activity', 'نشاط إنزيم TPMT'],
  ['Anti-Xa level (heparin)', 'مستوى مضاد العامل Xa (الهيبارين)'], ['Anti-Xa level (rivaroxaban/apixaban)', 'مستوى مضاد العامل Xa (ريفاروكسابان/أبيكسابان)'],
  ['Dabigatran level', 'مستوى الدابيغاتران'], ['Ethanol (blood alcohol) level', 'مستوى الكحول في الدم'], ['Caffeine level (neonate)', 'مستوى الكافيين (للوليد)'],
];

const TOXICOLOGY = [
  ['Carboxyhemoglobin', 'الكربوكسي هيموغلوبين'], ['Methemoglobin', 'الميتهيموغلوبين'], ['Serum cholinesterase (pseudocholinesterase)', 'الكولين إستراز في المصل'],
  ['Red cell acetylcholinesterase', 'أسيتيل كولين إستراز الكريات الحمر'], ['Blood lead level', 'مستوى الرصاص في الدم'], ['Blood mercury level', 'مستوى الزئبق في الدم'],
  ['Urine arsenic', 'الزرنيخ في البول'], ['Blood cadmium', 'الكادميوم في الدم'], ['Serum iron (overdose)', 'حديد المصل (تسمم)'], ['Methanol level', 'مستوى الميثانول'],
  ['Ethylene glycol level', 'مستوى الإيثيلين غليكول'], ['Serum osmolal gap', 'الفجوة الأسمولية'], ['Urine opiates screen', 'تحري الأفيونات في البول'],
  ['Urine amphetamines screen', 'تحري الأمفيتامينات في البول'], ['Urine cannabinoids screen', 'تحري القنب في البول'], ['Urine benzodiazepines screen', 'تحري البنزوديازيبينات في البول'],
  ['Urine cocaine screen', 'تحري الكوكايين في البول'], ['Urine tramadol screen', 'تحري الترامادول في البول'], ['Urine pregabalin screen', 'تحري البريغابالين في البول'],
  ['Urine methadone screen', 'تحري الميثادون في البول'], ['Urine buprenorphine screen', 'تحري البوبرينورفين في البول'], ['Urine barbiturates screen', 'تحري الباربيتورات في البول'],
  ['Urine tricyclic antidepressants screen', 'تحري مضادات الاكتئاب ثلاثية الحلقات في البول'], ['Urine nicotine/cotinine', 'النيكوتين والكوتينين في البول'],
  ['Comprehensive toxicology screen (blood and urine)', 'تحري السموم الشامل في الدم والبول'], ['Paraquat (urine)', 'الباراكوات في البول'],
  ['Organophosphate exposure panel', 'لوحة التعرض للفوسفات العضوية'],
];

const VITAMINS_TRACE = [
  ['Vitamin A (retinol)', 'فيتامين A'], ['Vitamin E (tocopherol)', 'فيتامين E'], ['Vitamin K', 'فيتامين K'], ['Vitamin B1 (thiamine)', 'فيتامين B1'],
  ['Vitamin B2 (riboflavin)', 'فيتامين B2'], ['Vitamin B3 (niacin)', 'فيتامين B3'], ['Vitamin B6 (pyridoxine)', 'فيتامين B6'], ['Vitamin C (ascorbic acid)', 'فيتامين C'],
  ['Red cell folate', 'الفولات في الكريات الحمر'], ['Methylmalonic acid', 'حمض الميثيل مالونيك'], ['Holotranscobalamin (active B12)', 'فيتامين B12 الفعال'],
  ['Serum selenium', 'السيلينيوم في المصل'], ['Serum manganese', 'المنغنيز في المصل'], ['Serum chromium', 'الكروم في المصل'], ['Serum cobalt', 'الكوبالت في المصل'],
  ['Serum iodine', 'اليود في المصل'], ['Urine iodine', 'اليود في البول'], ['24-hour urine copper', 'النحاس في بول 24 ساعة'], ['Serum aluminium', 'الألمنيوم في المصل'],
  ['Carnitine (free and total)', 'الكارنيتين الحر والكلي'], ['Coenzyme Q10', 'الإنزيم المساعد Q10'], ['Omega-3 index', 'مؤشر أوميغا 3'],
];

const COAGULATION = [
  ['aPTT (activated partial thromboplastin time)', 'زمن الثرومبوبلاستين الجزئي المنشط'], ['Thrombin time', 'زمن الثرومبين'], ['Fibrinogen', 'الفيبرينوجين'],
  ['D-dimer', 'دي دايمر'], ['Fibrin degradation products (FDP)', 'نواتج تحلل الفيبرين'], ['Mixing study', 'دراسة المزج'], ['Bleeding time', 'زمن النزف'],
  ['Clotting time', 'زمن التخثر'], ['Platelet function test (PFA-100)', 'اختبار وظيفة الصفيحات'], ['Platelet aggregation studies', 'دراسة تجمع الصفيحات'],
  ['Factor II assay', 'معايرة العامل الثاني'], ['Factor V assay', 'معايرة العامل الخامس'], ['Factor VII assay', 'معايرة العامل السابع'],
  ['Factor VIII assay', 'معايرة العامل الثامن'], ['Factor IX assay', 'معايرة العامل التاسع'], ['Factor X assay', 'معايرة العامل العاشر'],
  ['Factor XI assay', 'معايرة العامل الحادي عشر'], ['Factor XII assay', 'معايرة العامل الثاني عشر'], ['Factor XIII screen', 'تحري العامل الثالث عشر'],
  ['Factor VIII inhibitor (Bethesda assay)', 'مثبط العامل الثامن (اختبار بيثيسدا)'], ['von Willebrand factor antigen', 'مستضد عامل فون ويلبراند'],
  ['von Willebrand factor activity (ristocetin cofactor)', 'نشاط عامل فون ويلبراند'], ['Protein C activity', 'نشاط البروتين C'], ['Protein S (free)', 'البروتين S الحر'],
  ['Antithrombin activity', 'نشاط مضاد الثرومبين'], ['Activated protein C resistance', 'مقاومة البروتين C المنشط'], ['Thrombophilia screen', 'تحري أهبة التخثر'],
  ['Dilute Russell viper venom time (dRVVT)', 'اختبار سم أفعى راسل المخفف'], ['ADAMTS13 activity', 'نشاط ADAMTS13'], ['Thromboelastography (TEG)', 'تخطيط مرونة الخثرة'],
  ['INR (point-of-care)', 'INR بجهاز سريري'],
];

const CHEMISTRY_EXTRA = [
  ['Serum chloride', 'كلوريد المصل'], ['Anion gap', 'الفجوة الأنيونية'], ['Corrected calcium', 'الكالسيوم المصحح'], ['Cystatin C', 'السيستاتين C'],
  ['Serum beta-2 microglobulin', 'بيتا 2 ميكروغلوبيولين في المصل'], ['Aldolase', 'الألدولاز'], ['Myoglobin', 'الميوغلوبين'], ['Cholinesterase', 'الكولين إستراز'],
  ['5\'-nucleotidase', 'النيوكليوتيداز'], ['Angiotensin-converting enzyme (ACE)', 'الإنزيم المحول للأنجيوتنسين'], ['Alpha-1 antitrypsin level', 'مستوى ألفا 1 أنتي تريبسين'],
  ['Alpha-1 antitrypsin phenotype', 'النمط الظاهري لألفا 1 أنتي تريبسين'], ['Haptoglobin', 'الهابتوغلوبين'], ['Transferrin', 'الترانسفيرين'],
  ['Soluble transferrin receptor', 'مستقبل الترانسفيرين الذائب'], ['Prealbumin', 'البري ألبومين'], ['Apolipoprotein A1', 'البروتين الدهني A1'],
  ['Apolipoprotein B', 'البروتين الدهني B'], ['Non-HDL cholesterol', 'الكوليسترول غير النافع'], ['Direct LDL cholesterol', 'الكوليسترول الضار المباشر'],
  ['Lipoprotein electrophoresis', 'الترحيل الكهربائي للبروتينات الدهنية'], ['Serum immunofixation', 'التثبيت المناعي للمصل'], ['Urine immunofixation', 'التثبيت المناعي للبول'],
  ['IgG subclasses', 'الفئات الفرعية لـ IgG'], ['IgG4 level', 'مستوى IgG4'], ['Serum viscosity', 'لزوجة المصل'], ['Bile acids (fasting)', 'الأحماض الصفراوية الصائمة'],
  ['Serum lactate (venous)', 'اللاكتات الوريدية'], ['Pyruvate', 'البيروفات'], ['Plasma amino acids', 'الأحماض الأمينية في البلازما'], ['Urine organic acids', 'الأحماض العضوية في البول'],
  ['Acylcarnitine profile', 'مرتسم الأسيل كارنيتين'], ['Very long chain fatty acids', 'الأحماض الدهنية طويلة السلسلة جداً'], ['Biotinidase activity', 'نشاط البيوتينيداز'],
  ['Galactose-1-phosphate uridyltransferase (GALT)', 'إنزيم GALT'], ['G6PD quantitative assay', 'معايرة G6PD الكمية'], ['Pyruvate kinase assay', 'معايرة البيروفات كيناز'],
  ['Hemoglobin electrophoresis', 'الترحيل الكهربائي للهيموغلوبين'], ['Hemoglobin A2 and F (HPLC)', 'الهيموغلوبين A2 وF'], ['Sickle cell solubility test', 'اختبار ذوبانية الخلايا المنجلية'],
  ['Plasma free hemoglobin', 'الهيموغلوبين الحر في البلازما'], ['Serum free light chain ratio', 'نسبة السلاسل الخفيفة الحرة'], ['Troponin I (serial at 0 and 3 hours)', 'التروبونين المتسلسل (0 و3 ساعات)'],
  ['BNP', 'الببتيد المدر للصوديوم البطيني BNP'], ['Galectin-3', 'غالكتين 3'], ['Interleukin-6', 'إنترلوكين 6'], ['Ferritin (repeat)', 'الفيريتين (إعادة)'],
  ['Serum ACTH stimulation (cortisol 0/30/60)', 'الكورتيزول بعد تحفيز ACTH'], ['Blood ketones (point-of-care)', 'الكيتونات في الدم بجهاز سريري'],
  ['Capillary blood glucose', 'سكر الدم الشعري'], ['Blood glucose profile (7-point)', 'منحنى سكر الدم (7 نقاط)'], ['Continuous glucose monitoring (CGM) report', 'تقرير المراقبة المستمرة للسكر'],
];

const URINE_EXTRA = [
  ['24-hour urine sodium', 'صوديوم بول 24 ساعة'], ['24-hour urine potassium', 'بوتاسيوم بول 24 ساعة'], ['24-hour urine oxalate', 'الأوكزالات في بول 24 ساعة'],
  ['24-hour urine citrate', 'السترات في بول 24 ساعة'], ['24-hour urine phosphate', 'الفوسفات في بول 24 ساعة'], ['24-hour urine magnesium', 'المغنيسيوم في بول 24 ساعة'],
  ['24-hour urine cystine', 'السيستين في بول 24 ساعة'], ['24-hour urine stone risk profile', 'مرتسم خطر الحصى في بول 24 ساعة'], ['24-hour urine albumin', 'الألبومين في بول 24 ساعة'],
  ['24-hour urine volume', 'حجم بول 24 ساعة'], ['Spot urine calcium-to-creatinine ratio', 'نسبة الكالسيوم إلى الكرياتينين في البول'], ['Spot urine potassium', 'بوتاسيوم البول العشوائي'],
  ['Spot urine chloride', 'كلوريد البول العشوائي'], ['Fractional excretion of sodium (FENa)', 'الإفراغ الجزئي للصوديوم'], ['Urine specific gravity', 'الكثافة النوعية للبول'],
  ['Urine pH', 'حموضة البول'], ['Urine glucose', 'الغلوكوز في البول'], ['Urine bilirubin and urobilinogen', 'البيليروبين واليوروبيلينوجين في البول'],
  ['Urine hemoglobin / myoglobin', 'الهيموغلوبين والميوغلوبين في البول'], ['Urine microscopy for crystals', 'فحص البول المجهري للبلورات'],
  ['Urine microscopy for dysmorphic red cells', 'فحص البول للكريات الحمر المشوهة'], ['Urine eosinophils', 'الحمضات في البول'], ['Urine amylase', 'أميلاز البول'],
  ['Urine protein electrophoresis', 'الترحيل الكهربائي لبروتين البول'], ['Urine porphobilinogen', 'البورفوبيلينوجين في البول'], ['Urine porphyrins', 'البورفيرينات في البول'],
  ['Urine schistosoma ova', 'بيوض البلهارسيا في البول'], ['Urine Legionella antigen', 'مستضد الفيلقية في البول'], ['Urine pneumococcal antigen', 'مستضد المكورات الرئوية في البول'],
  ['Urine dipstick', 'شريط فحص البول'], ['Urine microalbumin (dipstick)', 'الألبومين الزهيد في البول (شريط)'], ['Urine reducing substances', 'المواد المرجعة في البول'],
  ['Urine metanephrines (spot)', 'الميتانيفرين في البول العشوائي'], ['Urine NGAL', 'NGAL في البول'], ['Urine cytology (3 samples)', 'خلايا البول (3 عينات)'],
];

const FLUID_TESTS = [
  ['protein', 'البروتين'], ['glucose', 'الغلوكوز'], ['LDH', 'LDH'], ['albumin', 'الألبومين'], ['cell count and differential', 'تعداد الخلايا والتفريقي'],
  ['amylase', 'الأميلاز'], ['adenosine deaminase (ADA)', 'أدينوزين دي أميناز'], ['triglycerides', 'الدهون الثلاثية'], ['pH', 'الحموضة'],
  ['cholesterol', 'الكوليسترول'], ['lactate', 'اللاكتات'], ['crystals (polarized microscopy)', 'البلورات (مجهر مستقطب)'], ['oligoclonal bands', 'العصابات قليلة النسيلة'],
  ['IgG index', 'مؤشر IgG'], ['xanthochromia', 'الاصفرار'], ['creatinine', 'الكرياتينين'], ['bilirubin', 'البيليروبين'], ['hematocrit', 'الهيماتوكريت'],
];
const FLUIDS = [
  ['Pleural fluid', 'السائل الجنبي', ['protein', 'glucose', 'LDH', 'albumin', 'cell count and differential', 'amylase', 'adenosine deaminase (ADA)', 'triglycerides', 'pH', 'cholesterol', 'hematocrit']],
  ['Ascitic fluid', 'سائل الحبن', ['protein', 'glucose', 'LDH', 'albumin', 'cell count and differential', 'amylase', 'adenosine deaminase (ADA)', 'triglycerides', 'bilirubin', 'creatinine']],
  ['Synovial fluid', 'السائل الزليلي', ['glucose', 'cell count and differential', 'crystals (polarized microscopy)', 'protein', 'LDH']],
  ['CSF', 'السائل الدماغي الشوكي', ['protein', 'glucose', 'cell count and differential', 'lactate', 'oligoclonal bands', 'IgG index', 'xanthochromia', 'adenosine deaminase (ADA)']],
  ['Pericardial fluid', 'سائل التامور', ['protein', 'glucose', 'LDH', 'cell count and differential', 'adenosine deaminase (ADA)']],
  ['Drain fluid', 'سائل المفجر', ['amylase', 'creatinine', 'bilirubin', 'triglycerides']],
];

const GENETICS = [
  ['Chromosomal microarray (CMA)', 'المصفوفة الكروموسومية الدقيقة'], ['Whole exome sequencing', 'تسلسل الإكسوم الكامل'], ['Whole genome sequencing', 'تسلسل الجينوم الكامل'],
  ['Clinical exome (trio)', 'الإكسوم السريري (الثلاثي)'], ['FISH for 22q11 deletion (DiGeorge)', 'FISH لحذف 22q11'], ['FISH for trisomy 13/18/21 (rapid)', 'FISH السريع للتثلث 13/18/21'],
  ['Prader-Willi / Angelman methylation', 'اختبار المثيلة لبرادر ويلي/أنجلمان'], ['Spinal muscular atrophy (SMN1) testing', 'فحص ضمور العضلات الشوكي SMN1'],
  ['Duchenne/Becker (DMD) deletion/duplication', 'فحص حذف/تضاعف DMD'], ['Myotonic dystrophy (DMPK) repeat', 'تكرار DMPK للحثل العضلي التوتري'],
  ['Huntington disease (HTT) repeat', 'تكرار HTT لداء هنتنغتون'], ['Friedreich ataxia (FXN) repeat', 'تكرار FXN لرنح فريدريخ'], ['Hemochromatosis (HFE) mutation', 'طفرة HFE لداء ترسب الأصبغة الدموية'],
  ['Alpha-thalassemia gene deletions', 'حذوفات جين الثلاسيميا ألفا'], ['Beta-thalassemia gene sequencing', 'تسلسل جين الثلاسيميا بيتا'], ['Sickle cell (HBB) genotyping', 'التنميط الجيني للخلايا المنجلية'],
  ['Familial Mediterranean fever (MEFV) mutation', 'طفرة MEFV لحمى البحر المتوسط'], ['Wilson disease (ATP7B) sequencing', 'تسلسل ATP7B لداء ويلسون'],
  ['Familial hypercholesterolemia gene panel', 'لوحة جينات فرط الكوليسترول العائلي'], ['Lynch syndrome gene panel', 'لوحة جينات متلازمة لينش'],
  ['Hereditary breast and ovarian cancer panel', 'لوحة جينات سرطان الثدي والمبيض الوراثي'], ['Hereditary cancer multigene panel', 'لوحة الجينات المتعددة للسرطان الوراثي'],
  ['MEN2 (RET) mutation', 'طفرة RET لمتلازمة MEN2'], ['Von Hippel-Lindau (VHL) testing', 'فحص VHL'], ['Polycystic kidney disease gene panel', 'لوحة جينات الكلية متعددة الكيسات'],
  ['Hearing loss (GJB2) testing', 'فحص GJB2 لنقص السمع'], ['Epilepsy gene panel', 'لوحة جينات الصرع'], ['Cardiomyopathy gene panel', 'لوحة جينات اعتلال العضلة القلبية'],
  ['Long QT syndrome gene panel', 'لوحة جينات متلازمة QT الطويل'], ['Marfan syndrome (FBN1) sequencing', 'تسلسل FBN1 لمتلازمة مارفان'], ['Noonan syndrome panel', 'لوحة متلازمة نونان'],
  ['Congenital adrenal hyperplasia (CYP21A2)', 'فحص CYP21A2 لتضخم الكظر الخلقي'], ['Y-chromosome microdeletion', 'الحذف الدقيق للكروموسوم Y'], ['Sperm DNA fragmentation', 'تجزؤ الحمض النووي للنطاف'],
  ['Recurrent pregnancy loss karyotype (couple)', 'النمط النووي للزوجين (إسقاط متكرر)'], ['Products of conception karyotype', 'النمط النووي لمحصول الحمل'],
  ['Amniocentesis karyotype', 'النمط النووي من بزل السلى'], ['Chorionic villus sampling karyotype', 'النمط النووي من خزعة الزغابات المشيمية'],
  ['Carrier screening panel (preconception)', 'لوحة تحري حاملي الأمراض قبل الحمل'], ['Pharmacogenomics panel', 'لوحة علم الوراثة الدوائي'], ['CYP2C19 genotype (clopidogrel)', 'النمط الجيني CYP2C19 (كلوبيدوغريل)'],
  ['CYP2C9/VKORC1 genotype (warfarin)', 'النمط الجيني CYP2C9/VKORC1 (وارفارين)'], ['HLA-B*57:01 (abacavir)', 'HLA-B*57:01 (أباكافير)'], ['HLA-B*15:02 (carbamazepine)', 'HLA-B*15:02 (كاربامازيبين)'],
  ['HLA-B*58:01 (allopurinol)', 'HLA-B*58:01 (ألوبيورينول)'], ['HLA-DQ2/DQ8 (celiac)', 'HLA-DQ2/DQ8 (الداء البطني)'], ['HLA typing (transplant)', 'التنميط النسيجي HLA (زراعة)'],
  ['JAK2 V617F mutation', 'طفرة JAK2 V617F'], ['CALR mutation', 'طفرة CALR'], ['MPL mutation', 'طفرة MPL'], ['BCR-ABL1 (qualitative)', 'BCR-ABL1 النوعي'],
  ['BCR-ABL1 quantitative (monitoring)', 'BCR-ABL1 الكمي (متابعة)'], ['PML-RARA', 'PML-RARA'], ['FLT3 mutation', 'طفرة FLT3'], ['NPM1 mutation', 'طفرة NPM1'],
  ['Myeloid NGS panel', 'لوحة التسلسل الجيني للأورام النقوية'], ['T-cell receptor gene rearrangement', 'إعادة ترتيب جين مستقبل الخلايا التائية'], ['IgH gene rearrangement', 'إعادة ترتيب جين IgH'],
  ['Circulating tumor DNA (liquid biopsy)', 'الحمض النووي الورمي الجائل (الخزعة السائلة)'],
];

const HEMATOLOGY_EXTRA = [
  ['Flow cytometry (leukemia/lymphoma panel)', 'قياس التدفق الخلوي (لوحة اللوكيميا واللمفوما)'], ['Flow cytometry for PNH (CD55/CD59, FLAER)', 'قياس التدفق للبيلة الهيموغلوبينية الليلية'],
  ['Lymphocyte subsets (CD3/CD4/CD8/CD19/CD56)', 'مجموعات الخلايا اللمفاوية'], ['Malaria thick and thin smear', 'لطاخة الملاريا السميكة والرقيقة'], ['Malaria rapid antigen test', 'اختبار مستضد الملاريا السريع'],
  ['Heinz body preparation', 'تحضير أجسام هاينز'], ['Sickling test', 'اختبار التمنجل'], ['Eosinophil count (absolute)', 'تعداد الحمضات المطلق'], ['Leukocyte alkaline phosphatase score', 'نقاط الفوسفاتاز القلوي للكريات البيض'],
  ['Erythrocyte protoporphyrin', 'البروتوبورفيرين في الكريات الحمر'], ['Kleihauer-Betke test', 'اختبار كلايهاور-بيتكه'], ['Cross-match (2 units packed red cells)', 'فحص التوافق (وحدتا دم)'],
  ['Group and save', 'تحديد الفصيلة والحفظ'], ['Cord blood group and DAT', 'فصيلة دم الحبل السري وكومبس المباشر'], ['Neonatal bilirubin (total and direct)', 'بيليروبين الوليد الكلي والمباشر'],
  ['Transcutaneous bilirubin', 'البيليروبين عبر الجلد'], ['Hemoglobin (point-of-care)', 'الهيموغلوبين بجهاز سريري'], ['Bone marrow trephine biopsy', 'خزعة نقي العظم اللبية'],
  ['Serum erythropoietin (polycythemia workup)', 'الإريثروبويتين (تقصي كثرة الحمر)'], ['Immature platelet fraction', 'نسبة الصفيحات غير الناضجة'], ['Fetal hemoglobin quantification', 'معايرة الهيموغلوبين الجنيني'],
];

const STOOL_EXTRA = [
  ['Stool culture (Salmonella, Shigella, Campylobacter)', 'زرع البراز (سالمونيلا، شيغيلا، كامبيلوباكتر)'], ['Stool Cryptosporidium antigen', 'مستضد الخفية في البراز'],
  ['Stool norovirus antigen', 'مستضد فيروس نورو في البراز'], ['Stool H. pylori antigen (post-treatment)', 'مستضد جرثومة المعدة بعد العلاج'], ['Stool fat (qualitative)', 'الدهون في البراز'],
  ['Stool pH', 'حموضة البراز'], ['Stool alpha-1 antitrypsin', 'ألفا 1 أنتي تريبسين في البراز'], ['Stool lactoferrin', 'اللاكتوفيرين في البراز'], ['Stool for Vibrio cholerae', 'البراز لضمة الكوليرا'],
  ['Stool for ova and parasites (3 samples)', 'البراز للبيوض والطفيليات (3 عينات)'], ['Stool microscopy for Cyclospora', 'فحص البراز المجهري للسيكلوسبورا'], ['Stool for Shiga toxin', 'ذيفان الشيغا في البراز'],
  ['Multitarget stool DNA test', 'فحص الحمض النووي متعدد الأهداف في البراز'], ['Stool calprotectin (repeat)', 'الكالبروتكتين في البراز (إعادة)'],
];

const DYNAMIC_TESTS = [
  ['Short Synacthen test (ACTH stimulation)', 'اختبار السيناكثين القصير'], ['Overnight 1 mg dexamethasone suppression test', 'اختبار التثبيط بالديكساميثازون 1 ملغ الليلي'],
  ['Low-dose dexamethasone suppression test (48 hours)', 'اختبار التثبيط بجرعة منخفضة (48 ساعة)'], ['High-dose dexamethasone suppression test', 'اختبار التثبيط بجرعة عالية'],
  ['Water deprivation test', 'اختبار الحرمان من الماء'], ['Saline suppression test (aldosterone)', 'اختبار التثبيط بالمحلول الملحي (الألدوستيرون)'],
  ['Oral glucose tolerance test with growth hormone', 'اختبار تحمل الغلوكوز مع هرمون النمو'], ['Insulin tolerance test', 'اختبار تحمل الإنسولين'], ['Glucagon stimulation test', 'اختبار التحفيز بالغلوكاغون'],
  ['GnRH stimulation test', 'اختبار التحفيز بـ GnRH'], ['TRH stimulation test', 'اختبار التحفيز بـ TRH'], ['72-hour fast (hypoglycemia)', 'الصيام 72 ساعة (نقص السكر)'],
  ['Mixed meal tolerance test', 'اختبار تحمل الوجبة المختلطة'], ['75 g OGTT (pregnancy, 0/1/2 hours)', 'اختبار تحمل الغلوكوز 75 غ للحامل'], ['50 g glucose challenge test (pregnancy)', 'اختبار تحدي الغلوكوز 50 غ للحامل'],
  ['Lactose tolerance test', 'اختبار تحمل اللاكتوز'], ['Hydrogen breath test (lactose)', 'اختبار هيدروجين النفس (اللاكتوز)'], ['Hydrogen breath test (SIBO)', 'اختبار هيدروجين النفس لفرط النمو الجرثومي'],
  ['D-xylose absorption test', 'اختبار امتصاص D-زيلوز'], ['Secretin stimulation test', 'اختبار التحفيز بالسكريتين'], ['Clomiphene challenge test', 'اختبار تحدي الكلوميفين'],
  ['Ammonium chloride loading test', 'اختبار تحميل كلوريد الأمونيوم'], ['Captopril challenge test', 'اختبار تحدي الكابتوبريل'], ['Pentagastrin/calcium stimulation (calcitonin)', 'اختبار تحفيز الكالسيتونين'],
];

const REPEATABLE_EXTRA = [
  'HbA1c (glycated hemoglobin)', 'Serum potassium', 'Serum sodium', 'Serum calcium', 'Serum magnesium', 'Serum phosphate', 'Blood urea', 'eGFR',
  'ALT (SGPT)', 'Serum bilirubin (total and direct)', 'Serum albumin', 'Free T4', 'Prolactin', 'PSA (total)', 'CA 125', 'CEA', 'Alpha-fetoprotein (AFP)',
  'Hemoglobin (Hb)', 'Platelet count', 'Erythrocyte Sedimentation Rate (ESR)', 'Procalcitonin', 'Serum iron', 'Vitamin B12', 'Urine albumin-to-creatinine ratio',
  'Troponin I (high sensitivity)', 'D-dimer', 'Fibrinogen', 'Beta-hCG (serum, quantitative)', 'HBV DNA viral load', 'HCV RNA viral load', 'CD4 count',
  'Serum digoxin level', 'Serum lithium level', 'Valproate level', 'Tacrolimus level', 'Fecal calprotectin', 'Anti-tTG IgA (celiac)', 'Lipid profile',
  'Thyroid Function Tests (TSH, FT4, FT3)', 'Kidney Function Tests (KFT)',
];
const REPEAT_TIMES = [
  ['in 48 hours', 'بعد 48 ساعة'], ['in 1 week', 'بعد أسبوع'], ['in 2 weeks', 'بعد أسبوعين'], ['in 1 month', 'بعد شهر'], ['in 3 months', 'بعد 3 أشهر'],
  ['in 6 months', 'بعد 6 أشهر'], ['in 1 year', 'بعد سنة'],
];

export function extendLabs(base) {
  const out = [];
  const arOf = Object.fromEntries(base.map(([e, a]) => [e, a]));
  for (const [en, ar] of SPECIFIC_IGE) out.push([`Specific IgE: ${en}`, `IgE النوعي: ${ar}`, 'Allergy']);
  for (const [org, orgAr, tests] of SEROLOGY_ORGANISMS) for (const t of tests) out.push([`${org} ${t}`, `${orgAr} ${AB_AR[t] ?? t}`, 'Serology']);
  for (const [target, ar, specimens] of PCR_TARGETS) for (const s of specimens) out.push([`${target} PCR — ${s.toLowerCase()}`, `PCR ${ar} — ${SPECIMEN_AR[s] ?? s}`, 'Molecular']);
  for (const [spec, specAr] of EXTRA_CULTURE_SPECIMENS) {
    out.push([`${spec} culture and sensitivity`, `زرع وتحسس ${specAr}`, 'Microbiology']);
    out.push([`${spec} Gram stain`, `صبغة غرام ${specAr}`, 'Microbiology']);
  }
  for (const [en, ar] of AUTOANTIBODIES) out.push([en, ar, 'Immunology']);
  for (const [en, ar] of HORMONES) out.push([en, ar, 'Endocrinology']);
  for (const [en, ar] of DRUG_LEVELS) out.push([en, ar, 'Drug levels']);
  for (const [en, ar] of TOXICOLOGY) out.push([en, ar, 'Toxicology']);
  for (const [en, ar] of VITAMINS_TRACE) out.push([en, ar, 'Vitamins']);
  for (const [en, ar] of COAGULATION) out.push([en, ar, 'Coagulation']);
  for (const [en, ar] of CHEMISTRY_EXTRA) out.push([en, ar, 'Biochemistry']);
  for (const [en, ar] of URINE_EXTRA) out.push([en, ar, 'Urine']);
  for (const [fluid, fluidAr, tests] of FLUIDS) {
    const testAr = Object.fromEntries(FLUID_TESTS);
    for (const t of tests) out.push([`${fluid} ${t}`, `${testAr[t]} في ${fluidAr}`, 'Body fluids']);
  }
  for (const [en, ar] of GENETICS) out.push([en, ar, 'Genetics']);
  for (const [en, ar] of HEMATOLOGY_EXTRA) out.push([en, ar, 'Hematology']);
  for (const [en, ar] of STOOL_EXTRA) out.push([en, ar, 'Stool']);
  for (const [en, ar] of DYNAMIC_TESTS) out.push([en, ar, 'Dynamic test']);
  const arAll = { ...arOf, ...Object.fromEntries(out.map(([e, a]) => [e, a])) };
  for (const t of REPEATABLE_EXTRA) {
    const ar = arAll[t];
    if (!ar) continue;
    for (const [when, whenAr] of REPEAT_TIMES) out.push([`Repeat ${t} ${when}`, `إعادة ${ar} ${whenAr}`, 'Follow-up']);
  }
  return out;
}

/* ================================ Imaging ================================ */

// [part, arabic, views] — paired body parts get right/left/bilateral requests.
const XRAY_PAIRED = [
  ['shoulder', 'الكتف', ['AP and axial', 'AP, axial and Y view', 'Grashey view']], ['clavicle', 'الترقوة', ['AP and cephalic tilt']],
  ['scapula', 'لوح الكتف', ['AP and lateral']], ['acromioclavicular joint', 'المفصل الأخرمي الترقوي', ['AP (with and without weights)']],
  ['humerus', 'عظم العضد', ['AP and lateral']], ['elbow', 'المرفق', ['AP and lateral', 'radial head view']], ['forearm', 'الساعد', ['AP and lateral']],
  ['wrist', 'الرسغ', ['AP and lateral', 'AP, lateral and oblique']], ['scaphoid', 'العظم الزورقي', ['4 views']], ['hand', 'اليد', ['PA and oblique', 'PA, oblique and lateral']],
  ['thumb', 'الإبهام', ['AP and lateral']], ['index finger', 'السبابة', ['PA and lateral']], ['middle finger', 'الإصبع الوسطى', ['PA and lateral']],
  ['ring finger', 'البنصر', ['PA and lateral']], ['little finger', 'الخنصر', ['PA and lateral']], ['hip', 'الورك', ['AP and lateral', 'frog-leg lateral']],
  ['femur', 'عظم الفخذ', ['AP and lateral']], ['knee', 'الركبة', ['AP and lateral', 'standing AP and lateral', 'tunnel view', 'Rosenberg view']],
  ['patella', 'الرضفة', ['skyline view']], ['tibia and fibula', 'الظنبوب والشظية', ['AP and lateral']], ['ankle', 'الكاحل', ['AP, lateral and mortise', 'stress views']],
  ['foot', 'القدم', ['AP and oblique', 'standing AP and lateral']], ['calcaneus', 'عظم العقب', ['axial and lateral']], ['great toe', 'إبهام القدم', ['AP and lateral']],
  ['toes', 'أصابع القدم', ['AP and oblique']], ['ribs', 'الأضلاع', ['oblique views']], ['temporomandibular joint', 'المفصل الصدغي الفكي', ['open and closed mouth']],
  ['mastoid', 'الخشاء', ['Schuller view']], ['sacroiliac joint', 'المفصل العجزي الحرقفي', ['oblique view']],
];
const XRAY_OTHER = [
  ['Chest X-ray expiratory view', 'أشعة الصدر في الزفير'], ['Chest X-ray lateral decubitus', 'أشعة الصدر مستلقياً على الجنب'], ['Chest X-ray (portable)', 'أشعة الصدر المحمولة'],
  ['Chest X-ray for foreign body', 'أشعة الصدر لجسم غريب'], ['Abdominal X-ray for foreign body', 'أشعة البطن لجسم غريب'], ['Neck X-ray for foreign body (lateral)', 'أشعة الرقبة الجانبية لجسم غريب'],
  ['Cervical spine flexion and extension views', 'أشعة الفقرات الرقبية بالانثناء والبسط'], ['Odontoid (peg) view', 'أشعة السن (النتوء السني)'],
  ['Lumbar spine flexion and extension views', 'أشعة الفقرات القطنية بالانثناء والبسط'], ['Lumbar spine oblique views', 'أشعة الفقرات القطنية المائلة'],
  ['Pelvis inlet and outlet views', 'أشعة مدخل ومخرج الحوض'], ['Coccyx X-ray', 'أشعة العصعص'], ['Sacrum X-ray', 'أشعة العجز'], ['Nasal bones X-ray', 'أشعة عظام الأنف'],
  ['Facial bones X-ray (occipitomental)', 'أشعة عظام الوجه'], ['Zygomatic arches X-ray', 'أشعة القوسين الوجنيين'], ['Postnasal space X-ray', 'أشعة البلعوم الأنفي'],
  ['Orbits X-ray (pre-MRI metal screening)', 'أشعة المحجرين (تحري المعادن قبل الرنين)'], ['Long leg alignment X-ray (standing)', 'أشعة محور الطرفين السفليين واقفاً'],
  ['Scanogram (leg length)', 'أشعة قياس طول الطرفين'], ['Babygram (neonate)', 'أشعة الوليد الكاملة'], ['Bone age X-ray (Greulich-Pyle)', 'أشعة العمر العظمي (غرويليك بايل)'],
  ['Skeletal survey (suspected non-accidental injury)', 'مسح هيكلي (اشتباه إيذاء)'], ['Skeletal survey (myeloma)', 'مسح هيكلي (الورم النقوي)'],
  ['Chest X-ray PA (pre-employment)', 'أشعة الصدر (فحص التوظيف)'], ['Chest X-ray (follow-up of pneumonia)', 'أشعة الصدر (متابعة ذات الرئة)'],
  ['Abdominal X-ray (constipation)', 'أشعة البطن (الإمساك)'], ['Abdominal X-ray (NG tube position)', 'أشعة البطن (موضع الأنبوب الأنفي المعدي)'],
  ['Chest X-ray (central line position)', 'أشعة الصدر (موضع القثطرة المركزية)'], ['Thoracolumbar spine X-ray', 'أشعة الفقرات الصدرية القطنية'],
];
const DENTAL_IMAGING = [
  ['Bitewing X-rays (right and left)', 'أشعة جناحية (يمين ويسار)'], ['Full-mouth periapical series', 'سلسلة الأشعة الذروية الكاملة'], ['Occlusal X-ray (maxilla)', 'أشعة إطباقية (الفك العلوي)'],
  ['Occlusal X-ray (mandible)', 'أشعة إطباقية (الفك السفلي)'], ['Lateral cephalogram (orthodontic)', 'أشعة السيفالومتري الجانبية'], ['CBCT maxilla', 'أشعة مقطعية مخروطية للفك العلوي'],
  ['CBCT mandible', 'أشعة مقطعية مخروطية للفك السفلي'], ['CBCT implant planning', 'أشعة مقطعية مخروطية لتخطيط الزرع'], ['CBCT impacted third molar', 'أشعة مقطعية مخروطية لضرس العقل المطمور'],
  ['CBCT endodontic (single tooth)', 'أشعة مقطعية مخروطية لعلاج العصب'], ['CBCT TMJ', 'أشعة مقطعية مخروطية للمفصل الصدغي الفكي'],
];
// FDI tooth numbers for periapical X-rays.
const TEETH = [11, 12, 13, 14, 15, 16, 17, 18, 21, 22, 23, 24, 25, 26, 27, 28, 31, 32, 33, 34, 35, 36, 37, 38, 41, 42, 43, 44, 45, 46, 47, 48];

const US_PAIRED = [
  ['breast', 'الثدي'], ['axilla', 'الإبط'], ['kidney', 'الكلية'], ['testis', 'الخصية'], ['ovary', 'المبيض'], ['shoulder (rotator cuff)', 'الكتف (الكفة المدورة)'],
  ['elbow', 'المرفق'], ['wrist', 'الرسغ'], ['hand', 'اليد'], ['hip', 'الورك'], ['knee', 'الركبة'], ['ankle', 'الكاحل'], ['foot', 'القدم'], ['Achilles tendon', 'وتر أخيل'],
  ['plantar fascia', 'اللفافة الأخمصية'], ['inguinal region (hernia)', 'المنطقة الإربية (فتق)'], ['femoral region (hernia)', 'المنطقة الفخذية (فتق)'], ['parotid gland', 'الغدة النكفية'],
  ['submandibular gland', 'الغدة تحت الفك'], ['thigh (soft tissue)', 'الفخذ (الأنسجة الرخوة)'], ['calf (soft tissue)', 'ربلة الساق (الأنسجة الرخوة)'], ['arm (soft tissue)', 'الذراع (الأنسجة الرخوة)'],
  ['neck lymph nodes', 'عقد الرقبة اللمفاوية'], ['groin lymph nodes', 'عقد المغبن اللمفاوية'], ['carpal tunnel (median nerve)', 'النفق الرسغي (العصب المتوسط)'],
];
const US_OTHER = [
  ['Ultrasound spleen', 'سونار الطحال'], ['Ultrasound pancreas', 'سونار البنكرياس'], ['Ultrasound bladder (pre- and post-void)', 'سونار المثانة قبل وبعد التبول'],
  ['Ultrasound abdominal aorta (AAA screening)', 'سونار الأبهر البطني (تحري أم الدم)'], ['Ultrasound retroperitoneum', 'سونار خلف الصفاق'], ['Ultrasound adrenal glands', 'سونار الغدتين الكظريتين'],
  ['Liver elastography (FibroScan)', 'قياس مرونة الكبد (فايبروسكان)'], ['Shear-wave elastography of liver', 'مرونة الكبد بالموجة القصية'], ['Thyroid ultrasound with elastography', 'سونار الدرقية مع قياس المرونة'],
  ['Ultrasound renal transplant', 'سونار الكلية المزروعة'], ['Transvaginal ultrasound (endometrial thickness)', 'سونار مهبلي (سماكة بطانة الرحم)'],
  ['Transvaginal ultrasound (cervical length)', 'سونار مهبلي (طول عنق الرحم)'], ['Nuchal translucency scan', 'فحص الشفافية القفوية'], ['Amniotic fluid index', 'مؤشر السائل الأمنيوسي'],
  ['Placental localization', 'تحديد موضع المشيمة'], ['Twin pregnancy scan', 'سونار الحمل التوأمي'], ['Fetal well-being scan', 'سونار صحة الجنين'], ['Fetal presentation scan', 'سونار مجيء الجنين'],
  ['Ultrasound for retained products of conception', 'سونار بقايا الحمل'], ['Ultrasound for IUD position', 'سونار موضع اللولب'], ['Saline infusion sonohysterography', 'تصوير الرحم بالسونار مع المحلول الملحي'],
  ['Ultrasound for ovarian cyst follow-up', 'سونار متابعة كيسة المبيض'], ['Ultrasound lung (B-lines)', 'سونار الرئة'], ['Ultrasound diaphragm', 'سونار الحجاب الحاجز'],
  ['Ultrasound spine (infant, sacral dimple)', 'سونار العمود الفقري للرضيع (النقرة العجزية)'], ['Ultrasound for intussusception', 'سونار الانغلاف المعوي'],
  ['Ultrasound for pyloric stenosis', 'سونار تضيق البواب'], ['Ultrasound for undescended testis', 'سونار الخصية الهاجرة'], ['Ultrasound gallbladder ejection fraction', 'سونار وظيفة المرارة'],
  ['Ultrasound for ascites (marking)', 'سونار الحبن (تحديد موضع البزل)'], ['Ultrasound for pleural effusion (marking)', 'سونار الانصباب الجنبي (تحديد موضع البزل)'],
  ['Ultrasound for abscess', 'سونار الخراج'], ['Ultrasound for foreign body (soft tissue)', 'سونار جسم غريب في الأنسجة الرخوة'], ['Ultrasound scalp/skull lump', 'سونار كتلة فروة الرأس'],
  ['Ultrasound penis', 'سونار القضيب'], ['Focused assessment with sonography in trauma (FAST)', 'فحص السونار المركز للرضوض'], ['Point-of-care cardiac ultrasound', 'سونار القلب السريري'],
  ['Ultrasound neck (parathyroid)', 'سونار الرقبة (جارات الدرقية)'], ['Ultrasound thyroid nodule follow-up', 'سونار متابعة عقدة الدرقية'], ['Ultrasound eye (orbit)', 'سونار العين (المحجر)'],
];
const DOPPLER_PAIRED = [
  ['Carotid and vertebral Doppler', 'دوبلر الشرايين السباتية والفقرية'], ['Lower limb venous Doppler (DVT)', 'دوبلر أوردة الطرف السفلي (خثرة)'],
  ['Lower limb venous insufficiency Doppler', 'دوبلر قصور أوردة الطرف السفلي'], ['Lower limb arterial Doppler', 'دوبلر شرايين الطرف السفلي'],
  ['Upper limb venous Doppler', 'دوبلر أوردة الطرف العلوي'], ['Upper limb arterial Doppler', 'دوبلر شرايين الطرف العلوي'], ['Ankle-brachial index', 'مؤشر الكاحل والعضد'],
  ['AV fistula (dialysis access) Doppler', 'دوبلر الناسور الشرياني الوريدي (للغسيل)'], ['Pre-fistula vein mapping', 'تخطيط الأوردة قبل الناسور'], ['Ovarian Doppler (torsion)', 'دوبلر المبيض (الالتواء)'],
  ['Testicular Doppler (torsion)', 'دوبلر الخصية (الالتواء)'], ['Renal artery Doppler', 'دوبلر الشريان الكلوي'],
];
const DOPPLER_OTHER = [
  ['Renal transplant Doppler', 'دوبلر الكلية المزروعة'], ['Liver transplant Doppler', 'دوبلر الكبد المزروع'], ['Mesenteric artery Doppler', 'دوبلر الشرايين المساريقية'],
  ['Hepatic veins Doppler (Budd-Chiari)', 'دوبلر الأوردة الكبدية'], ['Uterine artery Doppler', 'دوبلر الشريان الرحمي'], ['Fetal middle cerebral artery Doppler', 'دوبلر الشريان الدماغي الأوسط للجنين'],
  ['Ductus venosus Doppler', 'دوبلر القناة الوريدية'], ['Aorto-iliac Doppler', 'دوبلر الأبهر والشرايين الحرقفية'], ['Varicocele Doppler', 'دوبلر دوالي الخصية'],
  ['Inferior vena cava Doppler', 'دوبلر الوريد الأجوف السفلي'], ['Temporal artery Doppler (giant cell arteritis)', 'دوبلر الشريان الصدغي'], ['Penile Doppler with injection', 'دوبلر القضيب مع الحقن'],
];
const CT_EXTRA = [
  ['Chest low-dose (lung cancer screening)', 'الصدر بجرعة منخفضة (تحري سرطان الرئة)'], ['Abdomen', 'البطن'], ['Adrenal protocol', 'الغدتين الكظريتين'], ['Renal mass protocol', 'الكتلة الكلوية'],
  ['Cystography', 'المثانة'], ['Neck soft tissue', 'الأنسجة الرخوة للرقبة'], ['Larynx', 'الحنجرة'], ['Mandible', 'الفك السفلي'], ['Whole body (trauma)', 'الجسم كاملاً (رضة)'],
  ['Head and cervical spine (trauma)', 'الرأس والفقرات الرقبية (رضة)'], ['Brain perfusion', 'تروية الدماغ'], ['Brain venography', 'أوردة الدماغ'], ['Sella turcica', 'السرج التركي'],
  ['Sacrum and coccyx', 'العجز والعصعص'], ['Sternum', 'القص'], ['Ribs', 'الأضلاع'], ['Chest, abdomen and pelvis (staging)', 'الصدر والبطن والحوض (تحديد المرحلة)'],
  ['Abdomen (acute abdomen)', 'البطن (البطن الحاد)'], ['Appendix', 'الزائدة الدودية'], ['Small bowel obstruction', 'انسداد الأمعاء الدقيقة'], ['Mesenteric angiography', 'أوعية المساريقا'],
  ['Pulmonary veins (pre-ablation)', 'الأوردة الرئوية (قبل الكي)'], ['Cardiac (TAVI planning)', 'القلب (تخطيط زرع الصمام)'], ['Temporal bone (cholesteatoma)', 'العظم الصدغي (الورم الكوليسترولي)'],
  ['Nasopharynx', 'البلعوم الأنفي'], ['Salivary glands', 'الغدد اللعابية'], ['Thyroid (retrosternal goiter)', 'الدرقية (الدراق خلف القص)'],
];
const CT_PAIRED = [
  ['shoulder', 'الكتف'], ['elbow', 'المرفق'], ['wrist', 'الرسغ'], ['hand', 'اليد'], ['hip', 'الورك'], ['knee', 'الركبة'], ['ankle', 'الكاحل'], ['foot', 'القدم'],
  ['calcaneus', 'عظم العقب'], ['humerus', 'عظم العضد'], ['femur', 'عظم الفخذ'], ['tibia and fibula', 'الظنبوب والشظية'], ['forearm', 'الساعد'], ['scapula', 'لوح الكتف'],
];
const MRI_EXTRA = [
  ['Brain (epilepsy protocol)', 'الدماغ (بروتوكول الصرع)'], ['Brain (stroke protocol, DWI)', 'الدماغ (بروتوكول السكتة)'], ['Brain (multiple sclerosis protocol)', 'الدماغ (بروتوكول التصلب المتعدد)'],
  ['Brain MR venography', 'أوردة الدماغ'], ['Brain MR spectroscopy', 'الدماغ مع التحليل الطيفي'], ['Brain (dementia protocol)', 'الدماغ (بروتوكول الخرف)'], ['Brain (tumor follow-up)', 'الدماغ (متابعة الورم)'],
  ['Brachial plexus', 'الضفيرة العضدية'], ['Lumbosacral plexus', 'الضفيرة القطنية العجزية'], ['Face', 'الوجه'], ['Nasopharynx', 'البلعوم الأنفي'], ['Larynx', 'الحنجرة'],
  ['Salivary glands', 'الغدد اللعابية'], ['Paranasal sinuses', 'الجيوب الأنفية'], ['Heart with stress perfusion', 'القلب مع التروية بالجهد'], ['Heart (iron quantification, T2*)', 'القلب (قياس الحديد)'],
  ['Liver (iron quantification)', 'الكبد (قياس الحديد)'], ['Liver (fat quantification)', 'الكبد (قياس الدهون)'], ['Renal arteries (MR angiography)', 'الشرايين الكلوية'],
  ['Peripheral MR angiography', 'الأوعية المحيطية'], ['Fetal MRI', 'الجنين'], ['Placenta (accreta)', 'المشيمة (الالتصاق)'], ['Female pelvis (endometriosis protocol)', 'الحوض الأنثوي (بطانة الرحم المهاجرة)'],
  ['Female pelvis (uterine fibroids)', 'الحوض الأنثوي (الأورام الليفية)'], ['Rectum (cancer staging)', 'المستقيم (تحديد مرحلة السرطان)'], ['Adrenal glands', 'الغدتين الكظريتين'],
  ['Kidneys', 'الكليتين'], ['Pancreas', 'البنكرياس'], ['Whole body', 'الجسم كاملاً'], ['Sacrum and coccyx', 'العجز والعصعص'], ['Chest wall', 'جدار الصدر'],
  ['Scrotum', 'الصفن'], ['Penis', 'القضيب'], ['Bone marrow (whole spine)', 'نقي العظم (العمود الفقري)'], ['Cervical spine (myelopathy)', 'الفقرات الرقبية (اعتلال النخاع)'],
  ['Lumbar spine (post-operative)', 'الفقرات القطنية (بعد العملية)'], ['Spinal cord (whole)', 'النخاع الشوكي كاملاً'], ['Cranial nerves', 'الأعصاب القحفية'],
  ['Hippocampus (mesial temporal sclerosis)', 'الحصين (التصلب الصدغي الإنسي)'], ['Optic nerves', 'العصبين البصريين'],
];
const MRI_PAIRED = [
  ['shoulder', 'الكتف'], ['elbow', 'المرفق'], ['wrist', 'الرسغ'], ['hand', 'اليد'], ['hip', 'الورك'], ['knee', 'الركبة'], ['ankle', 'الكاحل'], ['foot', 'القدم'],
  ['thigh', 'الفخذ'], ['leg (calf)', 'الساق'], ['arm', 'الذراع'], ['forearm', 'الساعد'], ['breast', 'الثدي'], ['temporomandibular joint', 'المفصل الصدغي الفكي'],
];
const ARTHROGRAPHY = [['shoulder', 'الكتف'], ['hip', 'الورك'], ['wrist', 'الرسغ'], ['knee', 'الركبة'], ['ankle', 'الكاحل'], ['elbow', 'المرفق']];

const GUIDED_SITES = [
  ['thyroid nodule', 'عقدة الدرقية'], ['neck lymph node', 'عقدة لمفاوية رقبية'], ['axillary lymph node', 'عقدة لمفاوية إبطية'], ['breast lesion', 'آفة الثدي'],
  ['liver lesion', 'آفة الكبد'], ['liver (parenchymal)', 'الكبد (النسيج)'], ['kidney (native)', 'الكلية الأصلية'], ['renal transplant', 'الكلية المزروعة'], ['renal mass', 'الكتلة الكلوية'],
  ['pancreatic mass', 'الكتلة البنكرياسية'], ['adrenal mass', 'الكتلة الكظرية'], ['lung nodule', 'العقدة الرئوية'], ['pleural lesion', 'آفة الجنب'], ['mediastinal mass', 'الكتلة المنصفية'],
  ['bone lesion', 'آفة العظم'], ['vertebral lesion', 'آفة الفقرة'], ['soft tissue mass', 'كتلة الأنسجة الرخوة'], ['salivary gland mass', 'كتلة الغدة اللعابية'],
  ['prostate (transrectal)', 'البروستات (عبر المستقيم)'], ['prostate (transperineal)', 'البروستات (عبر العجان)'], ['peritoneal deposit', 'الترسب الصفاقي'], ['retroperitoneal mass', 'الكتلة خلف الصفاق'],
  ['ovarian mass', 'كتلة المبيض'], ['spleen lesion', 'آفة الطحال'], ['parathyroid adenoma', 'ورم جار الدرقية الغدي'],
];
const GUIDED_MODES = [
  ['Ultrasound-guided FNA of', 'رشف إبري بتوجيه السونار من'], ['Ultrasound-guided core biopsy of', 'خزعة لبية بتوجيه السونار من'], ['CT-guided biopsy of', 'خزعة بتوجيه المفراس من'],
];
const GUIDED_ALLOWED = {
  'Ultrasound-guided FNA of': ['thyroid nodule', 'neck lymph node', 'axillary lymph node', 'breast lesion', 'salivary gland mass', 'soft tissue mass', 'liver lesion', 'parathyroid adenoma', 'ovarian mass'],
  'CT-guided biopsy of': ['lung nodule', 'pleural lesion', 'mediastinal mass', 'bone lesion', 'vertebral lesion', 'adrenal mass', 'pancreatic mass', 'retroperitoneal mass', 'liver lesion', 'renal mass', 'peritoneal deposit', 'soft tissue mass', 'spleen lesion'],
};
const INTERVENTIONAL = [
  ['Ultrasound-guided paracentesis', 'بزل البطن بتوجيه السونار'], ['Ultrasound-guided thoracentesis', 'بزل الجنب بتوجيه السونار'], ['Ultrasound-guided abscess drainage', 'تصريف الخراج بتوجيه السونار'],
  ['CT-guided abscess drainage', 'تصريف الخراج بتوجيه المفراس'], ['Percutaneous nephrostomy', 'فغر الكلية عبر الجلد'], ['Percutaneous cholecystostomy', 'فغر المرارة عبر الجلد'],
  ['Percutaneous transhepatic cholangiography (PTC)', 'تصوير القنوات الصفراوية عبر الكبد'], ['Biliary drain insertion', 'تركيب مفجر صفراوي'], ['PICC line insertion', 'تركيب قثطرة مركزية من الطرف'],
  ['Tunneled central venous catheter insertion', 'تركيب قثطرة وريدية مركزية نفقية'], ['Port-a-cath insertion', 'تركيب منفذ وريدي (بورت)'], ['Tunneled dialysis catheter insertion', 'تركيب قثطرة غسيل نفقية'],
  ['IVC filter insertion', 'تركيب مرشح الوريد الأجوف'], ['IVC filter retrieval', 'إزالة مرشح الوريد الأجوف'], ['Uterine fibroid embolization', 'إصمام الأورام الليفية الرحمية'],
  ['Varicocele embolization', 'إصمام دوالي الخصية'], ['Prostate artery embolization', 'إصمام شريان البروستات'], ['Transarterial chemoembolization (TACE)', 'الإصمام الكيميائي عبر الشريان'],
  ['Radiofrequency ablation of liver lesion', 'الكي بالترددات الراديوية لآفة الكبد'], ['Microwave ablation', 'الكي بالموجات الدقيقة'], ['Thyroid nodule radiofrequency ablation', 'الكي بالترددات الراديوية لعقدة الدرقية'],
  ['Vertebroplasty', 'رأب الفقرة'], ['Kyphoplasty', 'رأب الحدبة'], ['Peripheral angioplasty and stenting', 'توسيع وتدعيم الشرايين المحيطية'], ['Renal artery stenting', 'تدعيم الشريان الكلوي'],
  ['Carotid stenting', 'تدعيم الشريان السباتي'], ['Diagnostic cerebral angiography', 'تصوير أوعية الدماغ التشخيصي'], ['Fistulogram with angioplasty (dialysis access)', 'تصوير الناسور مع التوسيع'],
  ['Endovenous laser ablation (varicose veins)', 'الكي الوريدي بالليزر للدوالي'], ['Sclerotherapy (varicose veins)', 'الحقن المصلب للدوالي'], ['Thyroid cyst aspiration and ethanol ablation', 'رشف كيسة الدرقية وحقن الكحول'],
  ['Lymphangiography', 'تصوير الأوعية اللمفاوية'], ['Hysterosalpingo-contrast sonography (HyCoSy)', 'تصوير الأنابيب بالسونار مع الصبغة'], ['Ultrasound-guided breast cyst aspiration', 'رشف كيسة الثدي بتوجيه السونار'],
  ['Stereotactic breast biopsy', 'خزعة الثدي المجسمة'], ['Wire localization of breast lesion', 'تحديد موضع آفة الثدي بالسلك'], ['Ultrasound-guided joint aspiration', 'رشف المفصل بتوجيه السونار'],
];
const NUCLEAR_EXTRA = [
  ['Gallium scan', 'مسح الغاليوم'], ['Labeled white cell scan', 'مسح الكريات البيض الموسومة'], ['Octreotide scan', 'مسح الأوكتريوتيد'], ['MIBG scan', 'مسح MIBG'],
  ['PSMA PET-CT', 'فحص PSMA PET-CT'], ['FDG PET brain', 'فحص PET للدماغ'], ['Ga-68 DOTATATE PET-CT', 'فحص الدوتاتات PET-CT'], ['Lung ventilation/perfusion (V/Q) scan', 'مسح التهوية والتروية الرئوية'],
  ['Gastric emptying study', 'دراسة إفراغ المعدة'], ['Meckel diverticulum scan', 'مسح رتج ميكل'], ['GI bleeding scan (labeled red cells)', 'مسح النزف الهضمي'],
  ['Lymphoscintigraphy', 'التصوير الومضاني اللمفاوي'], ['Sentinel lymph node mapping', 'تحديد العقدة اللمفاوية الحارسة'], ['Salivary gland scan', 'مسح الغدد اللعابية'],
  ['MUGA scan (cardiac function)', 'مسح MUGA لوظيفة القلب'], ['DaTscan (dopamine transporter)', 'مسح ناقل الدوبامين'], ['I-131 whole body scan', 'مسح الجسم كاملاً باليود المشع'],
  ['Thyroid uptake (I-131 / I-123)', 'قبط الدرقية لليود المشع'], ['Captopril renal scan', 'مسح الكلى بالكابتوبريل'], ['Brain perfusion SPECT', 'مسح تروية الدماغ SPECT'],
  ['Three-phase bone scan', 'مسح العظام ثلاثي الأطوار'], ['Hepatobiliary scan with CCK (gallbladder ejection fraction)', 'مسح المرارة مع CCK'], ['Radioactive iodine therapy (I-131)', 'العلاج باليود المشع'],
  ['Cisternography', 'تصوير الصهاريج النووي'], ['Dacryoscintigraphy', 'التصوير الومضاني للقنوات الدمعية'],
];
const MAMMO_EXTRA = [
  ['Digital breast tomosynthesis', 'تصوير الثدي المقطعي الرقمي'], ['Contrast-enhanced mammography', 'تصوير الثدي مع الصبغة'], ['Mammography spot compression view', 'تصوير الثدي بالضغط الموضعي'],
  ['Mammography magnification view', 'تصوير الثدي المكبر'], ['Mammography with implants (Eklund views)', 'تصوير الثدي مع الحشوات'], ['Galactography (ductography)', 'تصوير القنوات اللبنية'],
];
const CARDIO_RESP_NEURO = [
  ['Cardiac event monitor (7-14 days)', 'جهاز رصد الأحداث القلبية (7-14 يوماً)'], ['Implantable loop recorder interrogation', 'قراءة جهاز التسجيل القلبي المزروع'], ['Pacemaker check', 'فحص جهاز تنظيم ضربات القلب'],
  ['Tilt table test', 'اختبار الطاولة المائلة'], ['Dobutamine stress echocardiography', 'إيكو الجهد بالدوبيوتامين'], ['Bubble contrast echocardiography', 'إيكو القلب مع الفقاعات'],
  ['Cardiopulmonary exercise test (CPET)', 'اختبار الجهد القلبي الرئوي'], ['Six-minute walk test', 'اختبار المشي ست دقائق'], ['Full pulmonary function test (lung volumes and DLCO)', 'وظائف الرئة الكاملة (الحجوم والانتشار)'],
  ['Methacholine challenge test', 'اختبار تحدي الميثاكولين'], ['FeNO (exhaled nitric oxide)', 'أكسيد النيتريك في هواء الزفير'], ['Overnight oximetry', 'قياس الأكسجة الليلي'], ['Home sleep apnea test', 'اختبار انقطاع النفس النومي المنزلي'],
  ['Video EEG monitoring', 'تخطيط الدماغ مع الفيديو'], ['Ambulatory EEG (24-72 hours)', 'تخطيط الدماغ المتنقل'], ['Somatosensory evoked potentials', 'الكمونات المحرضة الحسية الجسدية'],
  ['Brainstem auditory evoked potentials', 'الكمونات المحرضة السمعية لجذع الدماغ'], ['Repetitive nerve stimulation', 'التنبيه العصبي المتكرر'], ['Single-fiber EMG', 'تخطيط العضلات أحادي الليف'],
  ['Videonystagmography (VNG)', 'تخطيط الرأرأة بالفيديو'], ['Speech audiometry', 'تخطيط السمع الكلامي'], ['Acoustic reflex testing', 'اختبار المنعكس السمعي'],
  ['Esophageal manometry', 'قياس ضغط المريء'], ['24-hour esophageal pH-impedance study', 'دراسة حموضة المريء 24 ساعة'], ['Anorectal manometry', 'قياس ضغط الشرج والمستقيم'],
  ['Uroflowmetry', 'قياس جريان البول'], ['Urodynamic study', 'دراسة ديناميكا البول'], ['Bladder scan (post-void residual)', 'قياس البول المتبقي بالسونار'],
  ['Fundus photography', 'تصوير قعر العين'], ['OCT angiography', 'تصوير أوعية الشبكية المقطعي'], ['Electroretinography (ERG)', 'تخطيط الشبكية الكهربائي'], ['Pachymetry', 'قياس سماكة القرنية'],
  ['Specular microscopy (endothelial count)', 'المجهر المرآوي (عد الخلايا البطانية)'], ['Ocular ultrasound (B-scan)', 'سونار العين'], ['Gonioscopy', 'فحص زاوية العين'],
];

export function extendRadiology() {
  const out = [];
  for (const [part, ar, views] of XRAY_PAIRED) {
    for (const [side, sideAr] of SIDES) {
      out.push([`X-ray ${side} ${part}`, `أشعة ${ar} ${sideAr}`, 'X-ray']);
      for (const v of views) out.push([`X-ray ${side} ${part} ${v}`, `أشعة ${ar} ${sideAr} (${v})`, 'X-ray']);
    }
  }
  for (const [en, ar] of XRAY_OTHER) out.push([en, ar, 'X-ray']);
  for (const [en, ar] of DENTAL_IMAGING) out.push([en, ar, 'Dental']);
  for (const t of TEETH) out.push([`Periapical X-ray tooth ${t}`, `أشعة ذروية للسن ${t}`, 'Dental']);
  for (const [part, ar] of US_PAIRED) for (const [side, sideAr] of SIDES) out.push([`Ultrasound ${side} ${part}`, `سونار ${ar} ${sideAr}`, 'US']);
  for (const [en, ar] of US_OTHER) out.push([en, ar, 'US']);
  for (const [en, ar] of DOPPLER_PAIRED) for (const [side, sideAr] of SIDES) out.push([`${en} — ${side}`, `${ar} — ${sideAr}`, 'Doppler']);
  for (const [en, ar] of DOPPLER_OTHER) out.push([en, ar, 'Doppler']);
  for (const [r, rAr] of CT_EXTRA) {
    out.push([`CT ${r} without contrast`, `مفراس ${rAr} بدون صبغة`, 'CT']);
    out.push([`CT ${r} with contrast`, `مفراس ${rAr} مع صبغة`, 'CT']);
  }
  for (const [part, ar] of CT_PAIRED) for (const [side, sideAr] of SIDES.slice(0, 2)) {
    out.push([`CT ${side} ${part} without contrast`, `مفراس ${ar} ${sideAr} بدون صبغة`, 'CT']);
    out.push([`CT ${side} ${part} with 3D reconstruction`, `مفراس ${ar} ${sideAr} مع إعادة بناء ثلاثية الأبعاد`, 'CT']);
  }
  for (const [r, rAr] of MRI_EXTRA) {
    out.push([`MRI ${r} without contrast`, `رنين مغناطيسي ${rAr} بدون صبغة`, 'MRI']);
    out.push([`MRI ${r} with contrast`, `رنين مغناطيسي ${rAr} مع صبغة`, 'MRI']);
  }
  for (const [part, ar] of MRI_PAIRED) for (const [side, sideAr] of SIDES) {
    if (side === 'bilateral' && !['breast', 'temporomandibular joint', 'hip'].includes(part)) continue;
    out.push([`MRI ${side} ${part} without contrast`, `رنين مغناطيسي ${ar} ${sideAr} بدون صبغة`, 'MRI']);
    out.push([`MRI ${side} ${part} with contrast`, `رنين مغناطيسي ${ar} ${sideAr} مع صبغة`, 'MRI']);
  }
  for (const [part, ar] of ARTHROGRAPHY) for (const [side, sideAr] of SIDES.slice(0, 2)) {
    out.push([`MR arthrography ${side} ${part}`, `تصوير مفصل ${ar} ${sideAr} بالرنين مع الصبغة`, 'MRI']);
    out.push([`CT arthrography ${side} ${part}`, `تصوير مفصل ${ar} ${sideAr} بالمفراس مع الصبغة`, 'CT']);
  }
  for (const [mode, modeAr] of GUIDED_MODES) {
    const allowed = GUIDED_ALLOWED[mode];
    for (const [site, siteAr] of GUIDED_SITES) {
      if (allowed && !allowed.includes(site)) continue;
      out.push([`${mode} ${site}`, `${modeAr} ${siteAr}`, 'Interventional']);
    }
  }
  for (const [en, ar] of INTERVENTIONAL) out.push([en, ar, 'Interventional']);
  for (const [en, ar] of NUCLEAR_EXTRA) out.push([en, ar, 'Nuclear']);
  for (const [en, ar] of MAMMO_EXTRA) out.push([en, ar, 'Mammo']);
  for (const side of SIDES.slice(0, 2)) out.push([`Diagnostic mammography ${side[0]} breast`, `تصوير الثدي ${side[2]} الشعاعي التشخيصي`, 'Mammo']);
  for (const [en, ar] of CARDIO_RESP_NEURO) out.push([en, ar, 'Tests']);
  return out;
}

/* ========================= Histopathology & cytology ========================= */

const EXTRA_ORGANS = [
  ['vulva', 'الفرج'], ['vagina', 'المهبل'], ['penis', 'القضيب'], ['epididymis', 'البربخ'], ['urethra', 'الإحليل'], ['ureter', 'الحالب'], ['renal pelvis', 'حويضة الكلية'],
  ['adrenal gland', 'الغدة الكظرية'], ['parathyroid', 'جار الدرقية'], ['pancreas', 'البنكرياس'], ['spleen', 'الطحال'], ['small bowel', 'الأمعاء الدقيقة'], ['anal canal', 'القناة الشرجية'],
  ['perianal skin', 'الجلد حول الشرج'], ['omentum', 'الثرب'], ['peritoneum', 'الصفاق'], ['mesentery', 'المساريقا'], ['mediastinal mass', 'الكتلة المنصفية'],
  ['thymus', 'التوتة'], ['pericardium', 'التامور'], ['synovium', 'الغشاء الزليلي'], ['tendon', 'الوتر'], ['cartilage', 'الغضروف'], ['gingiva', 'اللثة'], ['palate', 'الحنك'],
  ['floor of mouth', 'قاع الفم'], ['buccal mucosa', 'مخاطية الخد'], ['lip', 'الشفة'], ['nasopharynx', 'البلعوم الأنفي'], ['oropharynx', 'البلعوم الفموي'],
  ['vocal cord', 'الحبل الصوتي'], ['ear canal', 'قناة الأذن'], ['middle ear', 'الأذن الوسطى'], ['parotid gland', 'الغدة النكفية'], ['submandibular gland', 'الغدة تحت الفك'],
  ['cornea', 'القرنية'], ['orbit mass', 'كتلة المحجر'], ['lacrimal gland', 'الغدة الدمعية'], ['brain lesion', 'آفة الدماغ'], ['meninges', 'السحايا'], ['pituitary', 'الغدة النخامية'],
  ['vertebra', 'الفقرة'], ['rib', 'الضلع'], ['sural nerve', 'العصب الربلي'], ['quadriceps muscle', 'العضلة رباعية الرؤوس'], ['fallopian tube', 'قناة فالوب'],
  ['myometrium', 'عضل الرحم'], ['uterine polyp', 'سليلة الرحم'], ['cervical polyp', 'سليلة عنق الرحم'], ['nasal polyp', 'السليلة الأنفية'], ['colonic polyp', 'سليلة القولون'],
  ['gastric polyp', 'سليلة المعدة'], ['skin tag', 'الزائدة الجلدية'], ['sebaceous cyst', 'الكيسة الدهنية'], ['dermoid cyst', 'الكيسة الجلدانية'], ['ganglion cyst', 'الكيسة العقدية'],
  ['pilonidal sinus', 'الناسور الشعري'], ['keloid', 'الجدرة'], ['seborrheic keratosis', 'التقرن الدهني'], ['actinic keratosis', 'التقرن الشعاعي'], ['pigmented lesion', 'الآفة المصطبغة'],
  ['hair (trichogram)', 'الشعر (تخطيط الشعر)'], ['abdominal wall mass', 'كتلة جدار البطن'], ['chest wall mass', 'كتلة جدار الصدر'], ['neck mass', 'كتلة الرقبة'],
  ['groin lymph node', 'عقدة المغبن اللمفاوية'], ['axillary lymph node', 'عقدة الإبط اللمفاوية'], ['cervical lymph node', 'عقدة الرقبة اللمفاوية'], ['supraclavicular lymph node', 'عقدة فوق الترقوة'],
];
const EXTRA_BIOPSY_TYPES = [
  ['Shave biopsy of', 'خزعة كشطية من'], ['Wedge biopsy of', 'خزعة إسفينية من'], ['Fine needle aspiration of', 'رشف إبري دقيق من'], ['Trucut biopsy of', 'خزعة تروكت من'],
  ['Excisional biopsy of', 'خزعة استئصالية من'], ['Incisional biopsy of', 'خزعة شقية من'], ['Punch biopsy of', 'خزعة ثاقبة من'], ['Endoscopic biopsy of', 'خزعة بالمنظار من'],
  ['Core needle biopsy of', 'خزعة إبرة لبية من'], ['Frozen section of', 'مقطع مجمد من'], ['Histopathology of excised', 'فحص نسيجي لـ'],
];
const EXTRA_BIOPSY_ALLOWED = {
  'Shave biopsy of': ['skin tag', 'seborrheic keratosis', 'actinic keratosis', 'pigmented lesion', 'lip', 'perianal skin'],
  'Punch biopsy of': ['vulva', 'vagina', 'penis', 'perianal skin', 'lip', 'buccal mucosa', 'gingiva', 'palate', 'keloid', 'actinic keratosis', 'pigmented lesion', 'seborrheic keratosis'],
  'Endoscopic biopsy of': ['small bowel', 'anal canal', 'nasopharynx', 'oropharynx', 'vocal cord', 'ureter', 'renal pelvis', 'urethra', 'colonic polyp', 'gastric polyp', 'nasal polyp'],
  'Fine needle aspiration of': ['parotid gland', 'submandibular gland', 'neck mass', 'groin lymph node', 'axillary lymph node', 'cervical lymph node', 'supraclavicular lymph node', 'abdominal wall mass', 'chest wall mass', 'orbit mass', 'mediastinal mass', 'pancreas'],
  'Trucut biopsy of': ['neck mass', 'abdominal wall mass', 'chest wall mass', 'groin lymph node', 'axillary lymph node', 'cervical lymph node', 'mediastinal mass', 'spleen', 'pancreas'],
  'Core needle biopsy of': ['neck mass', 'abdominal wall mass', 'chest wall mass', 'groin lymph node', 'axillary lymph node', 'cervical lymph node', 'supraclavicular lymph node', 'adrenal gland', 'pancreas', 'spleen', 'vertebra', 'rib', 'mediastinal mass', 'thymus', 'omentum', 'peritoneum'],
  'Wedge biopsy of': ['lip', 'ear canal', 'omentum', 'peritoneum', 'mesentery', 'pericardium', 'quadriceps muscle', 'tendon'],
  'Frozen section of': ['parathyroid', 'brain lesion', 'meninges', 'pituitary', 'mediastinal mass', 'thymus', 'cervical lymph node', 'axillary lymph node', 'pancreas', 'adrenal gland', 'ovary'],
};
const SURGICAL_SPECIMENS = [
  ['Cholecystectomy specimen', 'عينة استئصال المرارة'], ['Appendicectomy specimen', 'عينة استئصال الزائدة'], ['Hernia sac', 'كيس الفتق'], ['Hemorrhoidectomy specimen', 'عينة استئصال البواسير'],
  ['Anal fistula tract', 'مسار الناسور الشرجي'], ['Pilonidal sinus excision', 'استئصال الناسور الشعري'], ['Total thyroidectomy specimen', 'عينة استئصال الدرقية الكامل'],
  ['Hemithyroidectomy specimen', 'عينة استئصال فص الدرقية'], ['Parathyroidectomy specimen', 'عينة استئصال جار الدرقية'], ['Lumpectomy (wide local excision) specimen', 'عينة الاستئصال الموضعي الواسع للثدي'],
  ['Mastectomy specimen', 'عينة استئصال الثدي'], ['Axillary lymph node dissection', 'تجريف العقد اللمفاوية الإبطية'], ['Sentinel lymph node', 'العقدة اللمفاوية الحارسة'],
  ['Total hysterectomy specimen', 'عينة استئصال الرحم الكامل'], ['Hysterectomy with bilateral salpingo-oophorectomy', 'استئصال الرحم مع الملحقات'], ['Myomectomy specimen', 'عينة استئصال الورم الليفي'],
  ['Ovarian cystectomy specimen', 'عينة استئصال كيسة المبيض'], ['Salpingectomy specimen (ectopic)', 'عينة استئصال قناة فالوب (حمل خارج الرحم)'], ['LEEP / cone biopsy of cervix', 'خزعة مخروطية من عنق الرحم'],
  ['Endometrial curettage', 'كشط بطانة الرحم'], ['Products of conception (evacuation)', 'محصول الحمل (إفراغ)'], ['Placenta examination', 'فحص المشيمة'],
  ['Tonsillectomy specimen', 'عينة استئصال اللوزتين'], ['Adenoidectomy specimen', 'عينة استئصال اللحمية'], ['Nasal polypectomy specimen', 'عينة استئصال السليلة الأنفية'],
  ['Septoplasty / turbinate tissue', 'نسيج الحاجز والقرينات'], ['Parotidectomy specimen', 'عينة استئصال النكفية'], ['Submandibular gland excision', 'استئصال الغدة تحت الفك'],
  ['Thyroglossal cyst (Sistrunk) specimen', 'عينة كيسة القناة الدرقية اللسانية'], ['Branchial cyst excision', 'استئصال الكيسة الغلصمية'], ['Laryngeal biopsy (microlaryngoscopy)', 'خزعة الحنجرة'],
  ['Transurethral resection of prostate (TURP) chips', 'رقائق استئصال البروستات عبر الإحليل'], ['Transurethral resection of bladder tumor (TURBT)', 'استئصال ورم المثانة عبر الإحليل'],
  ['Radical prostatectomy specimen', 'عينة استئصال البروستات الجذري'], ['Nephrectomy specimen', 'عينة استئصال الكلية'], ['Orchidectomy specimen', 'عينة استئصال الخصية'],
  ['Circumcision specimen', 'عينة الختان'], ['Hydrocele sac', 'كيس القيلة المائية'], ['Varicocele tissue', 'نسيج دوالي الخصية'], ['Gastrectomy specimen', 'عينة استئصال المعدة'],
  ['Sleeve gastrectomy specimen', 'عينة تكميم المعدة'], ['Colectomy specimen', 'عينة استئصال القولون'], ['Anterior resection specimen', 'عينة الاستئصال الأمامي للمستقيم'],
  ['Small bowel resection specimen', 'عينة استئصال الأمعاء الدقيقة'], ['Whipple specimen', 'عينة عملية ويبل'], ['Splenectomy specimen', 'عينة استئصال الطحال'],
  ['Liver resection specimen', 'عينة استئصال جزء من الكبد'], ['Lobectomy (lung) specimen', 'عينة استئصال فص الرئة'], ['Pleural biopsy (thoracoscopic)', 'خزعة الجنب بالمنظار'],
  ['Amputation specimen', 'عينة البتر'], ['Diabetic foot debridement tissue', 'نسيج تنظيف القدم السكرية'], ['Bone curettage specimen', 'عينة كشط العظم'],
  ['Femoral head (post hip replacement)', 'رأس الفخذ (بعد تبديل الورك)'], ['Synovectomy specimen', 'عينة استئصال الغشاء الزليلي'], ['Ganglion excision', 'استئصال الكيسة العقدية'],
  ['Lipoma excision', 'استئصال الورم الشحمي'], ['Sebaceous cyst excision', 'استئصال الكيسة الدهنية'], ['Skin lesion excision with margins', 'استئصال آفة جلدية مع الحواف'],
  ['Wide excision of melanoma', 'الاستئصال الواسع للورم الميلانيني'], ['Mohs surgery specimen', 'عينة جراحة موس'], ['Nail biopsy (matrix)', 'خزعة الظفر (المطرس)'],
  ['Eyelid lesion excision', 'استئصال آفة الجفن'], ['Pterygium excision', 'استئصال الظفرة'], ['Chalazion excision', 'استئصال البردة'], ['Enucleation specimen', 'عينة استئصال العين'],
  ['Brain tumor resection', 'استئصال ورم الدماغ'], ['Pituitary adenoma resection', 'استئصال ورم النخامية'], ['Intervertebral disc material', 'مادة القرص بين الفقرات'],
  ['Dental cyst (enucleation)', 'كيسة سنية'], ['Odontogenic lesion', 'آفة سنية المنشأ'], ['Gingival lesion excision', 'استئصال آفة اللثة'], ['Tongue lesion excision', 'استئصال آفة اللسان'],
];
const IHC_EXTRA = [
  'CK5/6', 'CK8/18', 'AE1/AE3 (pancytokeratin)', 'CAM5.2', 'EMA', 'p40', 'p63', 'CK19', 'CK14', 'E-cadherin', 'Beta-catenin', 'Mammaglobin', 'GCDFP-15', 'TRPS1',
  'SATB2', 'Villin', 'CDH17', 'Arginase-1', 'AFP (IHC)', 'Calretinin', 'D2-40 (podoplanin)', 'Mesothelin', 'BAP1', 'MTAP', 'Claudin-4', 'Uroplakin II', 'Uroplakin III',
  'PSAP', 'AMACR (P504S)', 'HMWCK (34betaE12)', 'ERG', 'NKX2.2', 'CD99', 'FLI-1', 'TLE1', 'STAT6', 'MDM2', 'CDK4', 'H3K27me3', 'INI-1 (SMARCB1)', 'BRG1 (SMARCA4)',
  'MyoD1', 'Caldesmon', 'Calponin', 'CD31', 'Factor VIII-related antigen', 'HHV-8 (LANA)', 'GLUT1', 'Prox-1', 'CD1a', 'Langerin', 'CD68', 'CD163', 'Lysozyme',
  'Myeloperoxidase (MPO)', 'CD33', 'CD13', 'CD14', 'CD64', 'TdT', 'CD79a', 'PAX5', 'MUM1', 'CD138', 'Kappa light chain', 'Lambda light chain', 'CD5', 'CD23',
  'SOX11', 'LEF1', 'CD2', 'CD4', 'CD7', 'CD8', 'TIA-1', 'Granzyme B', 'Perforin', 'CD25', 'CD123', 'MYC', 'EBER (in situ hybridization)', 'Cytomegalovirus (IHC)',
  'HSV (IHC)', 'Helicobacter pylori (IHC)', 'Spirochete (IHC)', 'GFAP', 'Olig2', 'IDH1 R132H', 'ATRX', 'NeuN', 'Neurofilament', 'Synaptophysin (repeat)', 'INSM1',
  'Somatostatin receptor 2 (SSTR2)', 'Gastrin (IHC)', 'Insulin (IHC)', 'Glucagon (IHC)', 'Serotonin (IHC)', 'ACTH (IHC)', 'Prolactin (IHC)', 'GH (IHC)',
  'Steroidogenic factor-1 (SF-1)', 'Pit-1', 'T-PIT', 'Androgen receptor', 'PLAP', 'SALL4', 'OCT3/4', 'Glypican-3 (repeat)', 'CD30 (repeat)', 'NUT', 'PRAME', 'p16 (HPV surrogate)',
  'HER2 (repeat on resection)', 'PD-L1 (22C3)', 'PD-L1 (SP263)', 'PD-L1 (SP142)', 'MLH1', 'PMS2', 'MSH2', 'MSH6', 'pan-TRK', 'BRAF V600E (IHC)', 'Claudin 18.2', 'FOLR1',
];
const STAINS_EXTRA = [
  ['Gram stain (tissue)', 'صبغة غرام للنسيج'], ['Warthin-Starry stain', 'صبغة وارثين ستاري'], ['Fite stain (leprosy)', 'صبغة فايت (الجذام)'], ['Alcian blue stain', 'صبغة الألسيان الزرقاء'],
  ['Elastic Van Gieson stain', 'صبغة فان جيسون المرنة'], ['Oil red O stain', 'صبغة الزيت الأحمر'], ['Von Kossa stain (calcium)', 'صبغة فون كوسا (الكالسيوم)'], ['Fontana-Masson stain (melanin)', 'صبغة فونتانا ماسون (الميلانين)'],
  ['Rhodanine stain (copper)', 'صبغة الرودانين (النحاس)'], ['Orcein stain', 'صبغة الأورسين'], ['Toluidine blue stain', 'صبغة التولويدين الزرقاء'], ['Grocott stain', 'صبغة غروكوت'],
  ['PAS with diastase', 'صبغة PAS مع الدياستاز'], ['Steiner stain', 'صبغة ستاينر'], ['Luxol fast blue stain', 'صبغة لوكسول الزرقاء'], ['Direct immunofluorescence (skin)', 'التألق المناعي المباشر (الجلد)'],
  ['Direct immunofluorescence (kidney)', 'التألق المناعي المباشر (الكلية)'], ['Electron microscopy (kidney)', 'المجهر الإلكتروني (الكلية)'], ['Electron microscopy (muscle)', 'المجهر الإلكتروني (العضلة)'],
  ['Muscle enzyme histochemistry', 'الكيمياء النسيجية لإنزيمات العضلة'], ['Calretinin stain for Hirschsprung', 'صبغة الكالريتينين لداء هيرشسبرونغ'], ['Acetylcholinesterase stain (rectal biopsy)', 'صبغة الأسيتيل كولين إستراز'],
];
const MOLECULAR_TISSUE = [
  'EGFR mutation analysis', 'KRAS mutation analysis', 'NRAS mutation analysis', 'BRAF mutation analysis', 'ALK rearrangement (FISH)', 'ROS1 rearrangement (FISH)',
  'RET rearrangement', 'MET exon 14 skipping', 'NTRK fusion testing', 'HER2 amplification (FISH)', 'HER2 amplification (dual ISH)', 'Microsatellite instability (MSI) PCR',
  'MGMT promoter methylation', 'IDH1/IDH2 mutation', '1p/19q co-deletion (FISH)', 'PIK3CA mutation', 'BRCA1/2 tumor testing', 'Homologous recombination deficiency (HRD)',
  'Tumor mutational burden (TMB)', 'Comprehensive genomic profiling (NGS)', 'Oncotype DX (breast recurrence score)', 'MammaPrint', 'POLE mutation (endometrial)',
  'TP53 mutation', 'KIT/PDGFRA mutation (GIST)', 'EWSR1 rearrangement (FISH)', 'SS18 rearrangement (synovial sarcoma)', 'MDM2 amplification (FISH)', 'MYC rearrangement (FISH)',
  'BCL2/BCL6 rearrangement (FISH)', 'HPV in situ hybridization', 'EBV in situ hybridization (EBER)', 'TERT promoter mutation', 'FGFR2/FGFR3 alterations', 'ESR1 mutation',
];
const CYTOLOGY_EXTRA = [
  ['Thyroid FNA (Bethesda reporting)', 'رشف الدرقية (تقرير بيثيسدا)'], ['Endobronchial ultrasound (EBUS) FNA cytology', 'خلايا الرشف بالسونار القصبي'],
  ['Endoscopic ultrasound (EUS) FNA cytology', 'خلايا الرشف بالسونار التنظيري'], ['Bronchoalveolar lavage cytology', 'خلايا غسل القصبات والأسناخ'], ['Bronchial brushing cytology', 'خلايا فرشاة القصبات'],
  ['Biliary brushing cytology', 'خلايا فرشاة القنوات الصفراوية'], ['Pericardial fluid cytology', 'خلايا سائل التامور'], ['Peritoneal washing cytology', 'خلايا الغسل الصفاقي'],
  ['Synovial fluid cytology', 'خلايا السائل الزليلي'], ['Cyst fluid cytology', 'خلايا سائل الكيسة'], ['Breast cyst fluid cytology', 'خلايا سائل كيسة الثدي'], ['Anal Pap smear', 'مسحة الشرج'],
  ['Vaginal vault smear', 'مسحة قبوة المهبل'], ['Buccal smear (Barr body)', 'مسحة الخد (جسم بار)'], ['Gastric washing cytology', 'خلايا غسل المعدة'], ['Scrape cytology (oral lesion)', 'خلايا كشط آفة الفم'],
  ['Imprint cytology (touch prep)', 'خلايا البصمة'], ['Cell block preparation', 'تحضير الكتلة الخلوية'], ['Flow cytometry on FNA', 'قياس التدفق على عينة الرشف'], ['Rapid on-site evaluation (ROSE)', 'التقييم الفوري في الموقع'],
];
const HEMATOPATH = [
  ['Bone marrow aspirate and trephine with flow cytometry', 'رشف وخزعة نقي العظم مع قياس التدفق'], ['Bone marrow cytogenetics', 'الوراثة الخلوية لنقي العظم'],
  ['Bone marrow FISH (myeloma panel)', 'FISH نقي العظم (لوحة الورم النقوي)'], ['Bone marrow FISH (MDS panel)', 'FISH نقي العظم (لوحة خلل التنسج النقوي)'],
  ['Lymph node excision for lymphoma workup', 'استئصال عقدة لمفاوية لتقصي اللمفوما'], ['Splenic biopsy', 'خزعة الطحال'], ['Peripheral blood flow cytometry (CLL)', 'قياس التدفق للدم المحيطي (اللوكيميا المزمنة)'],
  ['Minimal residual disease (MRD) testing', 'فحص المرض المتبقي الأدنى'],
];

export function extendHistopathology() {
  const out = [];
  for (const [type, typeAr] of EXTRA_BIOPSY_TYPES) {
    const allowed = EXTRA_BIOPSY_ALLOWED[type];
    for (const [org, orgAr] of EXTRA_ORGANS) {
      if (allowed && !allowed.includes(org)) continue;
      if (!allowed && !['Excisional biopsy of', 'Incisional biopsy of', 'Histopathology of excised'].includes(type)) continue;
      out.push([`${type} ${org}`, `${typeAr} ${orgAr}`, 'Biopsy']);
    }
  }
  for (const [en, ar] of SURGICAL_SPECIMENS) out.push([`Histopathology: ${en}`, `فحص نسيجي: ${ar}`, 'Surgical']);
  for (const m of IHC_EXTRA) out.push([`Immunohistochemistry: ${m}`, `صبغة مناعية نسيجية: ${m}`, 'IHC']);
  for (const [en, ar] of STAINS_EXTRA) out.push([en, ar, 'Stain']);
  for (const m of MOLECULAR_TISSUE) out.push([`${m} on tissue`, `${m} على النسيج`, 'Molecular']);
  for (const [en, ar] of CYTOLOGY_EXTRA) out.push([en, ar, 'Cytology']);
  for (const [en, ar] of HEMATOPATH) out.push([en, ar, 'Hematopathology']);
  return out;
}

/* ================================ Procedures ================================ */

// [lesion, arabic, sites]
const EXCISIONS = [
  ['sebaceous cyst', 'الكيسة الدهنية', ['scalp', 'face', 'ear', 'neck', 'back', 'chest', 'shoulder', 'arm', 'scrotum', 'groin']],
  ['lipoma', 'الورم الشحمي', ['scalp', 'forehead', 'neck', 'back', 'shoulder', 'arm', 'forearm', 'thigh', 'abdominal wall', 'chest wall']],
  ['skin tag', 'الزائدة الجلدية', ['neck', 'axilla', 'eyelid', 'groin', 'under breast']],
  ['nevus (mole)', 'الشامة', ['face', 'scalp', 'neck', 'back', 'chest', 'arm', 'leg', 'foot', 'hand']],
  ['dermoid cyst', 'الكيسة الجلدانية', ['eyebrow', 'scalp', 'neck']], ['ganglion', 'الكيسة العقدية', ['wrist (dorsal)', 'wrist (volar)', 'foot', 'finger']],
  ['keloid', 'الجدرة', ['ear', 'chest', 'shoulder', 'neck']], ['wart', 'الثؤلول', ['hand', 'finger', 'foot (plantar)', 'face']],
  ['pyogenic granuloma', 'الورم الحبيبي القيحي', ['finger', 'lip', 'scalp']], ['seborrheic keratosis', 'التقرن الدهني', ['face', 'back', 'chest']],
];
const SITE_AR = {
  scalp: 'فروة الرأس', face: 'الوجه', ear: 'الأذن', neck: 'الرقبة', back: 'الظهر', chest: 'الصدر', shoulder: 'الكتف', arm: 'الذراع', scrotum: 'الصفن', groin: 'المغبن',
  forehead: 'الجبهة', forearm: 'الساعد', thigh: 'الفخذ', 'abdominal wall': 'جدار البطن', 'chest wall': 'جدار الصدر', axilla: 'الإبط', eyelid: 'الجفن', 'under breast': 'تحت الثدي',
  leg: 'الساق', foot: 'القدم', hand: 'اليد', eyebrow: 'الحاجب', 'wrist (dorsal)': 'ظهر الرسغ', 'wrist (volar)': 'باطن الرسغ', finger: 'الإصبع', 'foot (plantar)': 'باطن القدم',
  lip: 'الشفة', buttock: 'الإلية', perianal: 'حول الشرج', breast: 'الثدي', toe: 'إصبع القدم', knee: 'الركبة', elbow: 'المرفق', genital: 'المنطقة التناسلية',
};
const ABSCESS_SITES = ['axilla', 'groin', 'buttock', 'perianal', 'breast', 'neck', 'back', 'thigh', 'arm', 'leg', 'face', 'scalp', 'finger', 'toe', 'chest wall'];
const CRYO_SITES = ['hand', 'finger', 'foot (plantar)', 'face', 'knee', 'elbow', 'genital'];
const NERVE_BLOCKS = [
  ['Digital nerve block', 'إحصار العصب الإصبعي'], ['Greater occipital nerve block', 'إحصار العصب القذالي الكبير'], ['Supraorbital nerve block', 'إحصار العصب فوق الحجاج'],
  ['Infraorbital nerve block', 'إحصار العصب تحت الحجاج'], ['Mental nerve block', 'إحصار العصب الذقني'], ['Inferior alveolar nerve block', 'إحصار العصب السنخي السفلي'],
  ['Wrist block', 'إحصار الرسغ'], ['Ankle block', 'إحصار الكاحل'], ['Femoral nerve block', 'إحصار العصب الفخذي'], ['Fascia iliaca block', 'إحصار اللفافة الحرقفية'],
  ['Interscalene brachial plexus block', 'إحصار الضفيرة العضدية بين الأخمعية'], ['Supraclavicular brachial plexus block', 'إحصار الضفيرة العضدية فوق الترقوة'],
  ['Axillary brachial plexus block', 'إحصار الضفيرة العضدية الإبطي'], ['Suprascapular nerve block', 'إحصار العصب فوق الكتف'], ['Genicular nerve block', 'إحصار الأعصاب الركبية'],
  ['Intercostal nerve block', 'إحصار العصب الوربي'], ['Pudendal nerve block', 'إحصار العصب الفرجي'], ['Penile block', 'إحصار القضيب'], ['Caudal block', 'الإحصار الذيلي'],
  ['Epidural steroid injection (lumbar)', 'حقن الكورتيزون فوق الجافية (القطني)'], ['Epidural steroid injection (cervical)', 'حقن الكورتيزون فوق الجافية (الرقبي)'],
  ['Transforaminal epidural injection', 'الحقن عبر الثقبة'], ['Medial branch block', 'إحصار الفرع الإنسي'], ['Radiofrequency ablation of facet joints', 'الكي بالترددات الراديوية للمفاصل الوجيهية'],
  ['Stellate ganglion block', 'إحصار العقدة النجمية'], ['Trigger point injection', 'حقن نقاط الزناد'], ['Sphenopalatine ganglion block', 'إحصار العقدة الوتدية الحنكية'],
];
const CASTS = [
  ['Above-elbow cast', 'جبيرة فوق المرفق'], ['Below-elbow cast', 'جبيرة تحت المرفق'], ['Scaphoid cast', 'جبيرة العظم الزورقي'], ['Thumb spica splint', 'جبيرة الإبهام'],
  ['Above-knee cast', 'جبيرة فوق الركبة'], ['Below-knee cast', 'جبيرة تحت الركبة'], ['Cylinder cast (knee)', 'جبيرة أسطوانية للركبة'], ['Back slab (upper limb)', 'جبيرة خلفية للطرف العلوي'],
  ['Back slab (lower limb)', 'جبيرة خلفية للطرف السفلي'], ['Walking boot (CAM boot)', 'حذاء طبي للمشي'], ['Knee immobilizer', 'مثبت الركبة'], ['Arm sling', 'حمالة الذراع'],
  ['Buddy strapping of fingers', 'ربط الأصابع المتجاورة'], ['Mallet finger splint', 'جبيرة الإصبع المطرقية'], ['Wrist splint', 'جبيرة الرسغ'], ['Cast removal', 'إزالة الجبيرة'],
];
const PROCEDURES_EXTRA = [
  // ENT
  ['Ear wax removal (microsuction)', 'إزالة شمع الأذن بالشفط', 'ENT'], ['Ear syringing', 'غسل الأذن', 'ENT'], ['Foreign body removal from ear', 'إزالة جسم غريب من الأذن', 'ENT'],
  ['Foreign body removal from nose', 'إزالة جسم غريب من الأنف', 'ENT'], ['Nasal cautery (silver nitrate)', 'كي الأنف بنترات الفضة', 'ENT'], ['Anterior nasal packing', 'دك الأنف الأمامي', 'ENT'],
  ['Flexible nasopharyngolaryngoscopy', 'تنظير الأنف والحنجرة المرن', 'ENT'], ['Myringotomy and grommet insertion', 'شق الطبلة وتركيب أنبوب تهوية', 'ENT'], ['Intratympanic steroid injection', 'حقن الكورتيزون داخل الطبلة', 'ENT'],
  ['Epley manoeuvre (BPPV)', 'مناورة إبلي للدوار', 'ENT'], ['Drainage of peritonsillar abscess', 'تصريف خراج حول اللوزة', 'ENT'], ['Tongue-tie release (frenotomy)', 'قطع لجام اللسان', 'ENT'],
  // Eye
  ['Removal of corneal foreign body', 'إزالة جسم غريب من القرنية', 'Eye'], ['Epilation of trichiasis', 'نتف الأهداب المنقلبة', 'Eye'], ['Chalazion incision and curettage', 'شق وكشط البردة', 'Eye'],
  ['Punctal plug insertion', 'تركيب سدادات القنوات الدمعية', 'Eye'], ['Lacrimal syringing and probing', 'غسل وسبر القنوات الدمعية', 'Eye'], ['Intravitreal injection (anti-VEGF)', 'حقن داخل الجسم الزجاجي', 'Eye'],
  ['YAG laser capsulotomy', 'فتح المحفظة بالليزر', 'Eye'], ['YAG laser peripheral iridotomy', 'ثقب القزحية بالليزر', 'Eye'], ['Pan-retinal photocoagulation', 'التخثير الضوئي الشامل للشبكية', 'Eye'],
  ['Corneal cross-linking', 'تقوية القرنية', 'Eye'], ['Subconjunctival injection', 'الحقن تحت الملتحمة', 'Eye'],
  // Gyn / obstetric
  ['IUD insertion (copper)', 'تركيب اللولب النحاسي', 'Gyn'], ['IUD insertion (levonorgestrel)', 'تركيب اللولب الهرموني', 'Gyn'], ['IUD removal', 'إزالة اللولب', 'Gyn'],
  ['Contraceptive implant insertion', 'تركيب الغرسة المانعة للحمل', 'Gyn'], ['Contraceptive implant removal', 'إزالة الغرسة المانعة للحمل', 'Gyn'], ['Endometrial pipelle biopsy', 'خزعة بطانة الرحم بالبايبل', 'Gyn'],
  ['Colposcopy', 'تنظير عنق الرحم', 'Gyn'], ['Colposcopy with biopsy', 'تنظير عنق الرحم مع خزعة', 'Gyn'], ['Cervical polypectomy', 'استئصال سليلة عنق الرحم', 'Gyn'],
  ['Bartholin cyst marsupialization', 'تفريغ كيسة بارثولين', 'Gyn'], ['Bartholin abscess drainage (Word catheter)', 'تصريف خراج بارثولين', 'Gyn'], ['Vaginal pessary fitting', 'تركيب الحلقة المهبلية', 'Gyn'],
  ['Office hysteroscopy', 'تنظير الرحم في العيادة', 'Gyn'], ['Intrauterine insemination (IUI)', 'التلقيح داخل الرحم', 'Gyn'], ['Membrane sweep', 'تقشير الأغشية', 'Obstetric'],
  ['Cardiotocography (CTG)', 'تخطيط قلب الجنين', 'Obstetric'], ['External cephalic version', 'التدوير الخارجي للجنين', 'Obstetric'], ['Perineal repair', 'إصلاح العجان', 'Obstetric'],
  // Uro
  ['Urethral catheterization (Foley)', 'تركيب قثطرة بولية', 'Uro'], ['Suprapubic catheter change', 'تبديل القثطرة فوق العانة', 'Uro'], ['Flexible cystoscopy', 'تنظير المثانة المرن', 'Uro'],
  ['Ureteric stent removal', 'إزالة الدعامة الحالبية', 'Uro'], ['No-scalpel vasectomy', 'قطع القناة الدافقة بدون مشرط', 'Uro'], ['Circumcision (neonatal)', 'ختان الوليد', 'Uro'],
  ['Circumcision (child)', 'ختان الطفل', 'Uro'], ['Meatal dilatation', 'توسيع الصماخ البولي', 'Uro'], ['Intravesical BCG instillation', 'غرس BCG في المثانة', 'Uro'], ['Penile block and dorsal slit', 'إحصار القضيب وشق ظهري', 'Uro'],
  // GI / general
  ['Rubber band ligation of hemorrhoids', 'ربط البواسير بالحلقات المطاطية', 'GI'], ['Proctoscopy', 'تنظير الشرج', 'GI'], ['Flexible sigmoidoscopy', 'تنظير القولون السيني المرن', 'GI'],
  ['Thrombosed hemorrhoid excision', 'استئصال البواسير المتخثرة', 'GI'], ['Lateral internal sphincterotomy', 'قطع المصرة الداخلية الجانبي', 'GI'], ['Botox injection for anal fissure', 'حقن البوتوكس للشق الشرجي', 'GI'],
  ['Nasogastric tube insertion', 'تركيب أنبوب أنفي معدي', 'GI'], ['PEG tube change', 'تبديل أنبوب التغذية المعدي', 'GI'], ['Capsule endoscopy', 'التنظير بالكبسولة', 'GI'], ['ERCP', 'تنظير القنوات الصفراوية والبنكرياسية', 'GI'],
  ['Endoscopic ultrasound (EUS)', 'السونار التنظيري', 'GI'], ['Intragastric balloon insertion', 'تركيب بالون المعدة', 'GI'], ['Liver biopsy (percutaneous)', 'خزعة الكبد عبر الجلد', 'GI'],
  // Ortho / musculoskeletal
  ['Closed reduction of shoulder dislocation', 'رد خلع الكتف المغلق', 'Ortho'], ['Closed reduction of finger dislocation', 'رد خلع الإصبع المغلق', 'Ortho'], ['Closed reduction of distal radius fracture', 'رد كسر نهاية الكعبرة المغلق', 'Ortho'],
  ['Reduction of pulled elbow', 'رد المرفق المسحوب', 'Ortho'], ['Knee joint aspiration', 'رشف مفصل الركبة', 'Ortho'], ['Ingrown toenail wedge resection', 'استئصال إسفيني للظفر الناشب', 'Ortho'],
  ['Total nail avulsion', 'قلع الظفر الكامل', 'Ortho'], ['Subungual hematoma trephination', 'ثقب ورم دموي تحت الظفر', 'Ortho'], ['Ponseti casting (clubfoot)', 'جبائر بونسيتي للقدم الحنفاء', 'Ortho'],
  ['Pavlik harness fitting (DDH)', 'تركيب حزام بافليك', 'Ortho'], ['Shockwave therapy (ESWT)', 'العلاج بالموجات التصادمية', 'Ortho'], ['Dry needling', 'الوخز الجاف', 'Rehab'],
  // Derm / aesthetic
  ['Botulinum toxin injection (glabellar lines)', 'حقن البوتوكس (خطوط العبوس)', 'Aesthetic'], ['Botulinum toxin injection (forehead lines)', 'حقن البوتوكس (خطوط الجبهة)', 'Aesthetic'],
  ['Botulinum toxin injection (crow\'s feet)', 'حقن البوتوكس (خطوط حول العين)', 'Aesthetic'], ['Botulinum toxin injection (axillary hyperhidrosis)', 'حقن البوتوكس (تعرق الإبط)', 'Derm'],
  ['Botulinum toxin injection (chronic migraine)', 'حقن البوتوكس (الشقيقة المزمنة)', 'Neuro'], ['Dermal filler (lips)', 'الفيلر (الشفاه)', 'Aesthetic'], ['Dermal filler (nasolabial folds)', 'الفيلر (الطيات الأنفية الشفوية)', 'Aesthetic'],
  ['Dermal filler (tear trough)', 'الفيلر (تحت العين)', 'Aesthetic'], ['PRP for hair loss (scalp)', 'البلازما لتساقط الشعر', 'Aesthetic'], ['Microneedling', 'الإبر الدقيقة', 'Aesthetic'],
  ['Chemical peel (superficial)', 'التقشير الكيميائي السطحي', 'Aesthetic'], ['Chemical peel (medium depth)', 'التقشير الكيميائي المتوسط', 'Aesthetic'], ['Laser hair removal', 'إزالة الشعر بالليزر', 'Aesthetic'],
  ['Intralesional steroid injection (keloid)', 'حقن الكورتيزون داخل الجدرة', 'Derm'], ['Intralesional steroid injection (alopecia areata)', 'حقن الكورتيزون للثعلبة', 'Derm'],
  ['Electrocautery of skin lesions', 'الكي الكهربائي للآفات الجلدية', 'Derm'], ['Curettage and cautery', 'الكشط والكي', 'Derm'], ['Comedone extraction', 'استخراج الرؤوس السوداء', 'Derm'],
  ['Wood\'s lamp examination', 'الفحص بمصباح وود', 'Derm'], ['Dermoscopy', 'تنظير الجلد', 'Derm'], ['Excimer laser (vitiligo)', 'ليزر الإكزيمر للبهاق', 'Derm'],
  // Cardio / resp / other
  ['DC cardioversion', 'إنعاش القلب بالصدمة الكهربائية', 'Cardio'], ['Nebulization (salbutamol)', 'البخاخ (سالبوتامول)', 'Resp'], ['Nebulization (budesonide)', 'البخاخ (بوديزونيد)', 'Resp'],
  ['Inhaler technique teaching', 'تعليم استخدام البخاخ', 'Resp'], ['Peak flow measurement', 'قياس ذروة الجريان', 'Resp'], ['Chest drain insertion', 'تركيب مفجر صدري', 'Resp'],
  ['Pleural tap (diagnostic)', 'بزل الجنب التشخيصي', 'Resp'], ['Abdominal paracentesis (diagnostic)', 'بزل البطن التشخيصي', 'GI'], ['Lumbar puncture', 'البزل القطني', 'Neuro'],
  ['IV cannulation', 'تركيب كانيولا وريدية', 'Nursing'], ['IV fluid administration', 'إعطاء السوائل الوريدية', 'Nursing'], ['IV iron infusion', 'تسريب الحديد الوريدي', 'Infusion'],
  ['Blood transfusion', 'نقل الدم', 'Infusion'], ['Vitamin B12 injection', 'حقن فيتامين B12', 'Injection'], ['Vitamin D injection', 'حقن فيتامين د', 'Injection'],
  ['Intramuscular injection', 'الحقن العضلي', 'Nursing'], ['Subcutaneous injection teaching (insulin)', 'تعليم الحقن تحت الجلد (الإنسولين)', 'Nursing'], ['Wound debridement', 'تنظيف الجرح', 'Minor'],
  ['Negative pressure wound therapy application', 'تطبيق علاج الجروح بالضغط السلبي', 'Minor'], ['Burn dressing', 'تضميد الحرق', 'Minor'], ['Fishhook removal', 'إزالة شص الصيد', 'Minor'],
  ['Ring removal (swollen finger)', 'إزالة الخاتم من الإصبع المتورم', 'Minor'], ['Tick removal', 'إزالة القراد', 'Minor'], ['Ear piercing', 'ثقب الأذن', 'Minor'],
  ['Tetanus toxoid vaccination', 'لقاح الكزاز', 'Vaccination'], ['Rabies post-exposure prophylaxis', 'الوقاية من داء الكلب بعد التعرض', 'Vaccination'], ['Hepatitis B vaccination (dose)', 'لقاح التهاب الكبد B (جرعة)', 'Vaccination'],
  ['Influenza vaccination', 'لقاح الإنفلونزا', 'Vaccination'], ['Pneumococcal vaccination', 'لقاح المكورات الرئوية', 'Vaccination'], ['HPV vaccination', 'لقاح فيروس الورم الحليمي', 'Vaccination'],
  ['Childhood immunization (scheduled dose)', 'لقاحات الطفولة (جرعة مجدولة)', 'Vaccination'], ['Dental scaling and polishing', 'تنظيف الأسنان وتلميعها', 'Dental'], ['Dental filling (composite)', 'حشوة تجميلية', 'Dental'],
  ['Root canal treatment', 'علاج عصب السن', 'Dental'], ['Simple tooth extraction', 'قلع سن بسيط', 'Dental'], ['Surgical extraction of impacted third molar', 'قلع ضرس العقل المطمور جراحياً', 'Dental'],
  ['Fissure sealant', 'سد الشقوق', 'Dental'], ['Fluoride varnish application', 'تطبيق ورنيش الفلورايد', 'Dental'], ['Dental crown preparation', 'تحضير التاج السني', 'Dental'], ['Dental implant placement', 'زراعة السن', 'Dental'],
];

export function extendProcedures() {
  const out = [];
  for (const [lesion, lesionAr, sites] of EXCISIONS) {
    for (const s of sites) out.push([`Excision of ${lesion} — ${s}`, `استئصال ${lesionAr} — ${SITE_AR[s] ?? s}`, 'Minor']);
  }
  for (const s of ABSCESS_SITES) out.push([`Incision and drainage of abscess — ${s}`, `شق وتصريف خراج — ${SITE_AR[s] ?? s}`, 'Minor']);
  for (const s of CRYO_SITES) {
    out.push([`Cryotherapy of wart — ${s}`, `علاج الثؤلول بالتبريد — ${SITE_AR[s] ?? s}`, 'Derm']);
  }
  for (const [en, ar] of NERVE_BLOCKS) out.push([en, ar, 'Pain']);
  for (const [en, ar] of CASTS) {
    if (/removal|Buddy|sling|Mallet/.test(en)) out.push([en, ar, 'Ortho']);
    else for (const [side, , sideAr] of SIDES.slice(0, 2)) out.push([`${en} — ${side}`, `${ar} — ${sideAr}`, 'Ortho']);
  }
  for (const p of PROCEDURES_EXTRA) out.push(p);
  return out;
}
