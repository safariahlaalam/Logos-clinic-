// General surgery starter procedures. Draft content: not yet reviewed by a clinician.
import type { ProcedureRecord } from '../types';
import { at, b, stage, ZA } from './helpers';

export const LAPAROSCOPIC_CHOLECYSTECTOMY: ProcedureRecord = {
  id: 'laparoscopic-cholecystectomy',
  version: 1,
  review: { status: 'draft' },
  name: b('Laparoscopic cholecystectomy', 'استئصال المرارة بالمنظار'),
  altNames: ['Lap chole', 'Keyhole gallbladder removal'],
  specialty: 'general_surgery',
  region: 'abdomen',
  approaches: ['laparoscopic'],
  urgency: ['elective', 'emergency'],
  overview: b(
    'Removal of the gallbladder through small abdominal ports under camera view. The key safety step is reaching the critical view of safety before any structure is clipped or cut.',
    'إزالة المرارة عبر منافذ صغيرة في البطن تحت رؤية الكاميرا. أهم خطوة للسلامة هي الوصول إلى «منظر الأمان الحرج» قبل شبك أو قطع أي بنية.'
  ),
  patientSummary: b(
    'The gallbladder stores bile. When stones cause pain or inflammation it can be removed through a few small cuts. Bile then flows straight from the liver to the gut, and most people digest food normally afterwards.',
    'المرارة تخزّن العصارة الصفراوية. عندما تسبب الحصوات ألماً أو التهاباً يمكن إزالتها عبر بضعة شقوق صغيرة. بعدها تجري العصارة من الكبد إلى الأمعاء مباشرة، ويهضم معظم الناس الطعام بشكل طبيعي.'
  ),
  indications: [
    b('Symptomatic gallstones (biliary colic)', 'حصوات المرارة المسببة للأعراض (المغص الصفراوي)'),
    b('Acute cholecystitis', 'التهاب المرارة الحاد'),
    b('Gallstone pancreatitis, once settled', 'التهاب البنكرياس بسبب الحصوات بعد هدوئه'),
    b('Gallbladder polyps meeting size or growth criteria', 'سلائل المرارة التي تستوفي معايير الحجم أو النمو'),
  ],
  contraindications: [
    b('Unfit for general anaesthesia', 'عدم الأهلية للتخدير العام'),
    b('Uncorrected bleeding disorder', 'اضطراب نزفي غير مصحَّح'),
  ],
  anatomy: [
    ...at(ZA, 'target', 'Gallbladder', 'Cystic duct', 'Cystic artery'),
    ...at(ZA, 'at_risk', 'Bile duct', 'Common hepatic duct', 'Proper hepatic artery', 'Hepatic portal vein', 'Duodenum'),
    ...at(ZA, 'landmark', 'Liver', 'Common hepatic artery', 'Umbilicus'),
    ...at(ZA, 'context', 'Rectus abdominis muscle', 'Stomach', 'Transverse colon'),
  ],
  instruments: ['veress_needle', 'trocar', 'insufflator', 'laparoscope', 'lap_grasper', 'maryland_dissector', 'hook_diathermy', 'clip_applier', 'lap_scissors', 'suction_irrigation', 'retrieval_bag', 'sutures'],
  stages: [
    stage(
      'access',
      b('Access and pneumoperitoneum', 'الدخول ونفخ البطن'),
      b('Enter the abdomen safely and create working space.', 'الدخول إلى البطن بأمان وإيجاد مساحة عمل.'),
      b('Under general anaesthesia the first port is placed at the umbilicus (open technique or Veress needle) and the abdomen is inflated with CO2, commonly at 12–15 mmHg.', 'تحت التخدير العام يوضع المنفذ الأول عند السرة (بالطريقة المفتوحة أو بإبرة فيريس) ويُنفخ البطن بثاني أكسيد الكربون، عادة بضغط 12–15 ملم زئبق.'),
      b('While you are asleep, the surgeon makes a small cut at the belly button and gently fills the tummy with gas to make room to see.', 'أثناء نومك يُجري الجرّاح شقاً صغيراً عند السرة ويملأ البطن بالغاز بلطف لتوفير مساحة للرؤية.'),
      ['Umbilicus', 'Rectus abdominis muscle'],
      ['veress_needle', 'trocar', 'insufflator', 'laparoscope']
    ),
    stage(
      'ports',
      b('Working ports', 'منافذ العمل'),
      b('Place the remaining ports under vision.', 'وضع بقية المنافذ تحت الرؤية.'),
      b('Usually three or four ports in total: camera at the umbilicus, one in the epigastrium and one or two below the right costal margin, each inserted under direct camera view.', 'عادة ثلاثة أو أربعة منافذ: الكاميرا عند السرة، وواحد في الشرسوف، وواحد أو اثنان تحت حافة الأضلاع اليمنى، يُدخل كل منها تحت الرؤية المباشرة.'),
      b('A few more small cuts let the surgeon pass in thin instruments.', 'تسمح بضعة شقوق صغيرة أخرى بإدخال أدوات رفيعة.'),
      ['Liver'],
      ['trocar', 'laparoscope']
    ),
    stage(
      'exposure',
      b('Exposure', 'الكشف'),
      b('Display the hepatocystic triangle.', 'إظهار المثلث الكبدي المراري.'),
      b('The gallbladder fundus is retracted up over the liver and the infundibulum pulled laterally, opening the hepatocystic triangle between the gallbladder, the common hepatic duct and the liver edge.', 'يُسحب قاع المرارة إلى الأعلى فوق الكبد ويُسحب القُمع جانبياً، فيُفتح المثلث الكبدي المراري بين المرارة والقناة الكبدية المشتركة وحافة الكبد.'),
      b('The gallbladder is lifted so the area where it joins the bile ducts can be seen clearly.', 'تُرفع المرارة لرؤية المنطقة التي تتصل فيها بالقنوات الصفراوية بوضوح.'),
      ['Gallbladder', 'Liver', 'Common hepatic duct'],
      ['lap_grasper']
    ),
    stage(
      'cvs',
      b('Critical view of safety', 'منظر الأمان الحرج'),
      b('Identify the cystic duct and artery with certainty before dividing anything.', 'التعرف على القناة والشريان المراريين بيقين قبل قطع أي شيء.'),
      b('The triangle is cleared of fat and fibrous tissue, the lower third of the gallbladder is separated from the cystic plate, and only two structures are seen entering the gallbladder. If this view cannot be reached, bail-out strategies (such as subtotal cholecystectomy) are preferred to risking bile duct injury.', 'يُنظَّف المثلث من الدهن والنسيج الليفي، ويُفصل الثلث السفلي من المرارة عن الصفيحة المرارية، ولا تُرى إلا بنيتان تدخلان المرارة. إذا تعذّر الوصول إلى هذا المنظر تُفضَّل استراتيجيات الإنقاذ (مثل الاستئصال الجزئي للمرارة) على المخاطرة بإصابة القناة الصفراوية.'),
      b('The surgeon carefully identifies the small tube and blood vessel of the gallbladder, keeping well away from the main bile duct.', 'يتعرف الجرّاح بعناية على الأنبوب الصغير والوعاء الدموي الخاصين بالمرارة، مبتعداً عن القناة الصفراوية الرئيسية.'),
      ['Cystic duct', 'Cystic artery', 'Bile duct', 'Common hepatic duct', 'Proper hepatic artery'],
      ['maryland_dissector', 'hook_diathermy', 'lap_grasper']
    ),
    stage(
      'clip',
      b('Clip and divide', 'الشبك والقطع'),
      b('Secure and divide the cystic duct and artery.', 'تأمين القناة والشريان المراريين وقطعهما.'),
      b('Only after the critical view is confirmed, clips are placed on the cystic duct and cystic artery and each is divided between clips.', 'بعد تأكيد منظر الأمان فقط، توضع المشابك على القناة المرارية والشريان المراري ويُقطع كل منهما بين المشابك.'),
      b('The gallbladder’s tube and vessel are closed with tiny clips and then cut.', 'يُغلق أنبوب المرارة ووعاؤها بمشابك صغيرة ثم يُقطعان.'),
      ['Cystic duct', 'Cystic artery'],
      ['clip_applier', 'lap_scissors']
    ),
    stage(
      'dissection',
      b('Separate from the liver', 'الفصل عن الكبد'),
      b('Free the gallbladder from its liver bed with haemostasis.', 'تحرير المرارة من سريرها الكبدي مع إيقاف النزف.'),
      b('The gallbladder is dissected off the liver in the plane just outside its wall using diathermy, then the bed and clips are checked for bleeding or bile leak.', 'تُشرَّح المرارة عن الكبد في المستوى الواقع خارج جدارها مباشرة باستخدام الكي، ثم يُفحص السرير والمشابك للتأكد من عدم وجود نزف أو تسرب صفراوي.'),
      b('The gallbladder is gently peeled off the liver.', 'تُفصل المرارة عن الكبد بلطف.'),
      ['Gallbladder', 'Liver'],
      ['hook_diathermy', 'lap_grasper', 'suction_irrigation']
    ),
    stage(
      'extraction',
      b('Removal and closure', 'الإخراج والإغلاق'),
      b('Remove the gallbladder and close the ports.', 'إخراج المرارة وإغلاق المنافذ.'),
      b('The gallbladder is placed in a retrieval bag and removed through the umbilical or epigastric port; the gas is released and the fascia of larger ports is closed.', 'توضع المرارة في كيس الاستخراج وتُخرج عبر منفذ السرة أو الشرسوف؛ يُفرَّغ الغاز وتُغلق اللفافة في المنافذ الأكبر.'),
      b('The gallbladder is taken out in a small bag through one of the cuts, which are then closed.', 'تُخرج المرارة داخل كيس صغير عبر أحد الشقوق، ثم تُغلق الشقوق.'),
      ['Umbilicus'],
      ['retrieval_bag', 'sutures']
    ),
  ],
  complications: [
    b('Bile duct injury (uncommon but serious)', 'إصابة القناة الصفراوية (غير شائعة لكنها خطيرة)'),
    b('Bile leak', 'تسرّب صفراوي'),
    b('Bleeding', 'نزف'),
    b('Wound or port-site infection', 'التهاب الجرح أو موضع المنفذ'),
    b('Port-site hernia', 'فتق في موضع المنفذ'),
    b('Conversion to open surgery', 'التحويل إلى جراحة مفتوحة'),
  ],
  recovery: b(
    'Often a day case or one night in hospital. Many people return to light activities within about one to two weeks. Recovery differs from person to person.',
    'غالباً ما تكون في اليوم نفسه أو مع مبيت ليلة واحدة. يعود كثيرون إلى الأنشطة الخفيفة خلال أسبوع إلى أسبوعين تقريباً. يختلف التعافي من شخص لآخر.'
  ),
  related: ['appendectomy', 'inguinal-hernia-repair'],
  references: [
    {
      id: 'brunt-2020',
      title: 'Safe Cholecystectomy Multi-society Practice Guideline and State of the Art Consensus Conference on Prevention of Bile Duct Injury During Cholecystectomy',
      source: 'Ann Surg',
      year: 2020,
      pmid: '32404658',
      doi: '10.1097/SLA.0000000000003791',
      url: 'https://pubmed.ncbi.nlm.nih.gov/32404658/',
    },
  ],
};

export const APPENDECTOMY: ProcedureRecord = {
  id: 'appendectomy',
  version: 1,
  review: { status: 'draft' },
  name: b('Appendectomy', 'استئصال الزائدة الدودية'),
  altNames: ['Appendicectomy', 'Laparoscopic appendectomy'],
  specialty: 'general_surgery',
  region: 'hra-intestines',
  approaches: ['laparoscopic', 'open'],
  urgency: ['emergency'],
  overview: b(
    'Removal of the inflamed appendix, most often laparoscopically. The appendix is found by following the taeniae coli of the caecum to its base.',
    'إزالة الزائدة الملتهبة، وغالباً بالمنظار. يُعثر على الزائدة بتتبع الشرائط القولونية للأعور حتى قاعدتها.'
  ),
  patientSummary: b(
    'The appendix is a small pouch attached to the large bowel. When it becomes inflamed it can be removed. People live normally without it.',
    'الزائدة كيس صغير متصل بالأمعاء الغليظة. عندما تلتهب يمكن إزالتها، ويعيش الناس حياة طبيعية بدونها.'
  ),
  indications: [
    b('Acute appendicitis (some uncomplicated cases may be treated with antibiotics first, after discussion)', 'التهاب الزائدة الحاد (قد تُعالج بعض الحالات غير المعقدة بالمضادات الحيوية أولاً بعد النقاش)'),
    b('Complicated appendicitis with perforation or abscess, depending on the situation', 'التهاب الزائدة المعقد مع انثقاب أو خراج، بحسب الحالة'),
  ],
  contraindications: [b('Unfit for general anaesthesia', 'عدم الأهلية للتخدير العام')],
  anatomy: [
    ...at('hra-intestines', 'target', 'Vermiform appendix'),
    ...at('hra-intestines', 'landmark', 'Caecum', 'Ileum terminal', 'Ileocecal valve', 'Ascending colon'),
    ...at(ZA, 'target', 'Meso-appendix', 'Appendicular artery'),
    ...at(ZA, 'context', 'Ileocolic artery', 'External abdominal oblique muscle', 'Internal abdominal oblique muscle', 'Transversus abdominis muscle'),
  ],
  instruments: ['trocar', 'insufflator', 'laparoscope', 'lap_grasper', 'maryland_dissector', 'hook_diathermy', 'endoloop', 'lap_scissors', 'suction_irrigation', 'retrieval_bag', 'sutures'],
  stages: [
    stage(
      'access',
      b('Access', 'الدخول'),
      b('Enter the abdomen and place the ports.', 'الدخول إلى البطن ووضع المنافذ.'),
      b('A camera port is placed at the umbilicus and two working ports, commonly suprapubic and left lower quadrant. In the open approach a small right lower quadrant incision splits the oblique muscles along their fibres.', 'يوضع منفذ الكاميرا عند السرة ومنفذا عمل، عادة فوق العانة وفي الربع السفلي الأيسر. في الطريقة المفتوحة يُجرى شق صغير في الربع السفلي الأيمن تُفصل فيه العضلات المائلة باتجاه أليافها.'),
      b('While you are asleep, small cuts are made to pass in a camera and instruments.', 'أثناء نومك تُجرى شقوق صغيرة لإدخال الكاميرا والأدوات.'),
      ['External abdominal oblique muscle', 'Internal abdominal oblique muscle', 'Transversus abdominis muscle'],
      ['trocar', 'insufflator', 'laparoscope']
    ),
    stage(
      'identify',
      b('Find the appendix', 'إيجاد الزائدة'),
      b('Locate the appendix and its base.', 'تحديد موقع الزائدة وقاعدتها.'),
      b('The caecum is identified and its taeniae coli followed to where they converge at the base of the appendix; the terminal ileum is a useful landmark.', 'يُحدَّد الأعور وتُتبع شرائطه القولونية حتى تلتقي عند قاعدة الزائدة؛ والجزء الأخير من اللفائفي علامة مفيدة.'),
      b('The surgeon looks for the appendix where the small and large bowel meet.', 'يبحث الجرّاح عن الزائدة عند التقاء الأمعاء الدقيقة بالغليظة.'),
      ['Caecum', 'Vermiform appendix', 'Ileum terminal', 'Ileocecal valve'],
      ['lap_grasper']
    ),
    stage(
      'mesoappendix',
      b('Divide the mesoappendix', 'قطع مساريق الزائدة'),
      b('Control the appendicular artery.', 'السيطرة على الشريان الزائدي.'),
      b('The mesoappendix, which carries the appendicular artery, is divided with diathermy, clips or an energy device.', 'تُقطع مساريق الزائدة التي تحمل الشريان الزائدي بالكي أو المشابك أو جهاز الطاقة.'),
      b('The small blood vessel to the appendix is sealed.', 'يُغلق الوعاء الدموي الصغير المغذي للزائدة.'),
      ['Meso-appendix', 'Appendicular artery'],
      ['maryland_dissector', 'hook_diathermy']
    ),
    stage(
      'base',
      b('Secure the base', 'تأمين القاعدة'),
      b('Close and divide the appendix at its base.', 'إغلاق الزائدة وقطعها عند قاعدتها.'),
      b('The base is ligated, commonly with pre-tied loops or a stapler, and the appendix divided above the ligatures.', 'تُربط القاعدة، عادة بعرى معقودة مسبقاً أو بالدبّاسة، وتُقطع الزائدة فوق الأربطة.'),
      b('The appendix is tied off where it joins the bowel and cut free.', 'تُربط الزائدة عند اتصالها بالأمعاء وتُقطع.'),
      ['Vermiform appendix', 'Caecum'],
      ['endoloop', 'lap_scissors']
    ),
    stage(
      'remove',
      b('Remove and close', 'الإخراج والإغلاق'),
      b('Remove the appendix without contaminating the wound.', 'إخراج الزائدة دون تلويث الجرح.'),
      b('The appendix is removed in a retrieval bag; pus is aspirated where present, then the ports are closed.', 'تُخرج الزائدة في كيس الاستخراج؛ ويُشفط القيح إن وُجد، ثم تُغلق المنافذ.'),
      b('The appendix is taken out in a small bag and the cuts are closed.', 'تُخرج الزائدة في كيس صغير وتُغلق الشقوق.'),
      [],
      ['retrieval_bag', 'suction_irrigation', 'sutures']
    ),
  ],
  complications: [
    b('Wound infection', 'التهاب الجرح'),
    b('Intra-abdominal abscess', 'خراج داخل البطن'),
    b('Leak from the appendix stump (rare)', 'تسرّب من جذع الزائدة (نادر)'),
    b('Slow return of bowel function (ileus)', 'بطء عودة حركة الأمعاء (العلوص)'),
  ],
  recovery: b(
    'After an uncomplicated operation many people go home within one to two days; a perforated appendix usually needs a longer stay and antibiotics. Recovery differs from person to person.',
    'بعد عملية غير معقدة يعود كثيرون إلى المنزل خلال يوم إلى يومين؛ أما الزائدة المنثقبة فتحتاج عادة إلى إقامة أطول ومضادات حيوية. يختلف التعافي من شخص لآخر.'
  ),
  related: ['laparoscopic-cholecystectomy'],
  references: [
    {
      id: 'disaverio-2020',
      title: 'Diagnosis and treatment of acute appendicitis: 2020 update of the WSES Jerusalem guidelines',
      source: 'World J Emerg Surg',
      year: 2020,
      pmid: '32295644',
      doi: '10.1186/s13017-020-00306-3',
      url: 'https://pubmed.ncbi.nlm.nih.gov/32295644/',
    },
  ],
};

export const INGUINAL_HERNIA_REPAIR: ProcedureRecord = {
  id: 'inguinal-hernia-repair',
  version: 1,
  review: { status: 'draft' },
  name: b('Inguinal hernia repair', 'إصلاح الفتق الإربي'),
  altNames: ['Groin hernia repair', 'Lichtenstein repair', 'TEP', 'TAPP'],
  specialty: 'general_surgery',
  region: 'pelvis',
  approaches: ['open', 'laparoscopic'],
  urgency: ['elective', 'emergency'],
  overview: b(
    'Return of the hernia contents and reinforcement of the inguinal canal, usually with mesh. Open (Lichtenstein) and laparoscopic (TEP, TAPP) mesh repairs are both established; the stages below follow the open repair.',
    'إعادة محتويات الفتق وتقوية القناة الإربية، عادة بشبكة. الإصلاح المفتوح (ليختنشتاين) والمنظاري (TEP وTAPP) كلاهما معتمد؛ والمراحل أدناه تتبع الإصلاح المفتوح.'
  ),
  patientSummary: b(
    'A hernia is a bulge where tissue pushes through a weak spot in the groin. The operation puts it back and strengthens the area, usually with a soft mesh.',
    'الفتق انتفاخ يحدث عندما يندفع نسيج عبر نقطة ضعف في أصل الفخذ. تعيده العملية إلى مكانه وتقوّي المنطقة، عادة بشبكة لينة.'
  ),
  indications: [
    b('Symptomatic inguinal hernia', 'فتق إربي مسبب للأعراض'),
    b('Incarcerated or strangulated hernia (emergency)', 'فتق محتبس أو مختنق (حالة طارئة)'),
    b('In men with minimal symptoms, watchful waiting may be discussed', 'عند الرجال ذوي الأعراض البسيطة يمكن مناقشة المراقبة'),
  ],
  contraindications: [b('Active infection in the groin', 'التهاب نشط في منطقة الأربية')],
  anatomy: [
    ...at(ZA, 'landmark', 'Inguinal ligament', 'External abdominal oblique muscle', 'Internal abdominal oblique muscle', 'Transversus abdominis muscle', 'Inferior epigastric artery', 'Deep inguinal ring', 'Superficial inguinal ring', 'Pubic tubercle', 'Hip bone'),
    ...at(ZA, 'target', 'Spermatic cord'),
    ...at(ZA, 'at_risk', 'Ilio-inguinal nerve', 'Genitofemoral nerve', 'Femoral artery', 'Femoral vein', 'Testis'),
  ],
  instruments: ['scalpel', 'electrosurgery', 'dissecting_forceps', 'surgical_scissors', 'hand_retractor', 'needle_holder', 'sutures', 'hernia_mesh'],
  stages: [
    stage(
      'incision',
      b('Incision and opening', 'الشق والفتح'),
      b('Expose the inguinal canal.', 'كشف القناة الإربية.'),
      b('An incision is made above and parallel to the inguinal ligament, and the external oblique aponeurosis is opened in the line of its fibres through the superficial ring, protecting the ilio-inguinal nerve beneath it.', 'يُجرى شق فوق الرباط الإربي وبموازاته، وتُفتح سفاق العضلة المائلة الظاهرة باتجاه أليافها عبر الحلقة السطحية، مع حماية العصب الحرقفي الإربي تحتها.'),
      b('A cut is made in the groin to reach the weak area.', 'يُجرى شق في أصل الفخذ للوصول إلى منطقة الضعف.'),
      ['Inguinal ligament', 'External abdominal oblique muscle', 'Superficial inguinal ring', 'Ilio-inguinal nerve'],
      ['scalpel', 'electrosurgery', 'hand_retractor']
    ),
    stage(
      'sac',
      b('Find the hernia sac', 'إيجاد كيس الفتق'),
      b('Mobilise the cord and identify the type of hernia.', 'تحريك الحبل المنوي وتحديد نوع الفتق.'),
      b('The spermatic cord is mobilised. An indirect sac runs within the cord from the deep ring, lateral to the inferior epigastric vessels; a direct hernia bulges through the posterior wall medial to them.', 'يُحرَّك الحبل المنوي. يمتد كيس الفتق غير المباشر داخل الحبل من الحلقة العميقة، وحشي الأوعية الشرسوفية السفلية؛ أما الفتق المباشر فيبرز عبر الجدار الخلفي إنسي هذه الأوعية.'),
      b('The surgeon finds the bulge and checks which kind of hernia it is.', 'يجد الجرّاح الانتفاخ ويحدد نوع الفتق.'),
      ['Spermatic cord', 'Deep inguinal ring', 'Inferior epigastric artery'],
      ['dissecting_forceps', 'surgical_scissors']
    ),
    stage(
      'reduce',
      b('Reduce', 'الإرجاع'),
      b('Return the contents to the abdomen.', 'إعادة المحتويات إلى البطن.'),
      b('The sac is freed and its contents returned; a large indirect sac may be ligated and excised.', 'يُحرَّر الكيس وتُعاد محتوياته؛ وقد يُربط الكيس غير المباشر الكبير ويُستأصل.'),
      b('What has pushed through is put back inside.', 'يُعاد ما اندفع إلى الخارج إلى داخل البطن.'),
      ['Spermatic cord'],
      ['dissecting_forceps', 'needle_holder', 'sutures']
    ),
    stage(
      'mesh',
      b('Mesh reinforcement', 'التقوية بالشبكة'),
      b('Reinforce the posterior wall without tension.', 'تقوية الجدار الخلفي دون شدّ.'),
      b('A mesh is laid over the posterior wall, fixed along the inguinal ligament and medially over the pubic tubercle area, with its tails crossed around the cord to form a new deep ring.', 'تُبسط شبكة فوق الجدار الخلفي وتُثبَّت على طول الرباط الإربي وإنسياً فوق منطقة الحديبة العانية، وتُلفّ ذيولها حول الحبل لتشكيل حلقة عميقة جديدة.'),
      b('A soft mesh is placed to strengthen the wall so the bulge does not come back.', 'توضع شبكة لينة لتقوية الجدار حتى لا يعود الانتفاخ.'),
      ['Inguinal ligament', 'Deep inguinal ring', 'Pubic tubercle'],
      ['hernia_mesh', 'needle_holder', 'sutures']
    ),
    stage(
      'close',
      b('Closure', 'الإغلاق'),
      b('Restore the layers.', 'إعادة الطبقات.'),
      b('The external oblique aponeurosis is closed over the cord, followed by the subcutaneous tissue and skin.', 'تُغلق سفاق العضلة المائلة الظاهرة فوق الحبل، ثم النسيج تحت الجلد والجلد.'),
      b('The layers and skin are closed.', 'تُغلق الطبقات والجلد.'),
      ['External abdominal oblique muscle'],
      ['needle_holder', 'sutures']
    ),
  ],
  complications: [
    b('Persistent groin pain', 'ألم مستمر في أصل الفخذ'),
    b('Recurrence', 'عودة الفتق'),
    b('Bruising, haematoma or seroma', 'كدمة أو تجمع دموي أو مصلي'),
    b('Wound infection', 'التهاب الجرح'),
    b('Injury to the cord or testicular blood supply (rare)', 'إصابة الحبل أو التروية الدموية للخصية (نادرة)'),
  ],
  recovery: b(
    'Usually a day case. Most people can return to normal activities as comfort allows over the following weeks. Recovery differs from person to person.',
    'عادة في اليوم نفسه. يستطيع معظم الناس العودة إلى نشاطهم الطبيعي حسب الراحة خلال الأسابيع التالية. يختلف التعافي من شخص لآخر.'
  ),
  related: ['laparoscopic-cholecystectomy'],
  references: [
    {
      id: 'herniasurge-2018',
      title: 'International guidelines for groin hernia management',
      source: 'Hernia',
      year: 2018,
      pmid: '29330835',
      doi: '10.1007/s10029-017-1668-x',
      url: 'https://pubmed.ncbi.nlm.nih.gov/29330835/',
    },
    {
      id: 'stabilini-2023',
      title: 'Update of the international HerniaSurge guidelines for groin hernia management',
      source: 'BJS Open',
      year: 2023,
      pmid: '37862616',
      doi: '10.1093/bjsopen/zrad080',
      url: 'https://pubmed.ncbi.nlm.nih.gov/37862616/',
    },
  ],
};
