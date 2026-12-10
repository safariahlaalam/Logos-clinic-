// History (HX) and examination phrase libraries, built from clinical parts.
// Each entry: [english, arabic, badge]

// ---------- Body sites (used for pain, swelling, lesions, tenderness) ----------
export const SITES = [
  ['head', 'الرأس'], ['frontal region', 'المنطقة الجبهية'], ['temporal region', 'المنطقة الصدغية'],
  ['occipital region', 'المنطقة القفوية'], ['face', 'الوجه'], ['right eye', 'العين اليمنى'],
  ['left eye', 'العين اليسرى'], ['both eyes', 'العينين'], ['right ear', 'الأذن اليمنى'],
  ['left ear', 'الأذن اليسرى'], ['both ears', 'الأذنين'], ['nose', 'الأنف'], ['throat', 'الحلق'],
  ['jaw', 'الفك'], ['teeth', 'الأسنان'], ['tongue', 'اللسان'], ['neck', 'الرقبة'],
  ['front of the neck', 'مقدمة الرقبة'], ['right shoulder', 'الكتف الأيمن'],
  ['left shoulder', 'الكتف الأيسر'], ['right arm', 'الذراع الأيمن'], ['left arm', 'الذراع الأيسر'],
  ['right elbow', 'المرفق الأيمن'], ['left elbow', 'المرفق الأيسر'],
  ['right forearm', 'الساعد الأيمن'], ['left forearm', 'الساعد الأيسر'],
  ['right wrist', 'الرسغ الأيمن'], ['left wrist', 'الرسغ الأيسر'], ['right hand', 'اليد اليمنى'],
  ['left hand', 'اليد اليسرى'], ['fingers', 'الأصابع'], ['right thumb', 'الإبهام الأيمن'],
  ['left thumb', 'الإبهام الأيسر'], ['chest', 'الصدر'], ['central chest', 'وسط الصدر'],
  ['left side of the chest', 'الجهة اليسرى من الصدر'], ['right side of the chest', 'الجهة اليمنى من الصدر'],
  ['right breast', 'الثدي الأيمن'], ['left breast', 'الثدي الأيسر'], ['both breasts', 'الثديين'],
  ['right axilla', 'الإبط الأيمن'], ['left axilla', 'الإبط الأيسر'], ['upper back', 'أعلى الظهر'],
  ['mid back', 'منتصف الظهر'], ['lower back', 'أسفل الظهر'], ['right flank', 'الخاصرة اليمنى'],
  ['left flank', 'الخاصرة اليسرى'], ['abdomen', 'البطن'], ['epigastrium', 'أعلى البطن (الشرسوف)'],
  ['right upper quadrant', 'الربع العلوي الأيمن من البطن'], ['left upper quadrant', 'الربع العلوي الأيسر من البطن'],
  ['periumbilical region', 'حول السرة'], ['right iliac fossa', 'الحفرة الحرقفية اليمنى'],
  ['left iliac fossa', 'الحفرة الحرقفية اليسرى'], ['lower abdomen', 'أسفل البطن'],
  ['suprapubic region', 'فوق العانة'], ['right groin', 'المغبن الأيمن'], ['left groin', 'المغبن الأيسر'],
  ['scrotum', 'كيس الصفن'], ['right testis', 'الخصية اليمنى'], ['left testis', 'الخصية اليسرى'],
  ['penis', 'القضيب'], ['vulva', 'الفرج'], ['pelvis', 'الحوض'], ['perianal region', 'حول الشرج'],
  ['buttock', 'الإلية'], ['right hip', 'الورك الأيمن'], ['left hip', 'الورك الأيسر'],
  ['right thigh', 'الفخذ الأيمن'], ['left thigh', 'الفخذ الأيسر'], ['right knee', 'الركبة اليمنى'],
  ['left knee', 'الركبة اليسرى'], ['both knees', 'الركبتين'], ['right calf', 'ربلة الساق اليمنى'],
  ['left calf', 'ربلة الساق اليسرى'], ['right leg', 'الساق اليمنى'], ['left leg', 'الساق اليسرى'],
  ['both legs', 'الساقين'], ['right ankle', 'الكاحل الأيمن'], ['left ankle', 'الكاحل الأيسر'],
  ['right foot', 'القدم اليمنى'], ['left foot', 'القدم اليسرى'], ['right heel', 'الكعب الأيمن'],
  ['left heel', 'الكعب الأيسر'], ['toes', 'أصابع القدم'], ['right big toe', 'إبهام القدم الأيمن'],
  ['left big toe', 'إبهام القدم الأيسر'], ['scalp', 'فروة الرأس'], ['whole body', 'كامل الجسم'],
  ['joints', 'المفاصل'], ['muscles', 'العضلات'],
];

const PAIN_CHARACTER = [
  ['sharp', 'حاد واخز'], ['dull', 'كليل'], ['burning', 'حارق'], ['crushing', 'ضاغط ساحق'],
  ['pressing', 'ضاغط'], ['stabbing', 'طاعن'], ['throbbing', 'نابض'], ['colicky', 'مغصي'],
  ['cramping', 'تقلصي'], ['aching', 'موجع مستمر'], ['tearing', 'ممزق'], ['shooting', 'مُطلق كالصعقة'],
  ['pleuritic', 'جنبي يزداد مع التنفس'], ['tight', 'شادّ'], ['gnawing', 'قارض'],
];
const ONSET = [
  ['sudden-onset', 'مفاجئ البداية'], ['gradual-onset', 'تدريجي البداية'],
  ['intermittent', 'متقطع'], ['constant', 'مستمر'], ['recurrent', 'متكرر'], ['progressive', 'متزايد'],
];
const SEVERITY = [['mild', 'خفيف'], ['moderate', 'متوسط'], ['severe', 'شديد']];

const PAIN_RADIATION = [
  ['central chest pain radiating to the left arm', 'ألم وسط الصدر ينتشر إلى الذراع الأيسر'],
  ['chest pain radiating to the jaw', 'ألم صدري ينتشر إلى الفك'],
  ['chest pain radiating to the back', 'ألم صدري ينتشر إلى الظهر'],
  ['epigastric pain radiating to the back', 'ألم شرسوفي ينتشر إلى الظهر'],
  ['right upper quadrant pain radiating to the right shoulder', 'ألم الربع العلوي الأيمن ينتشر إلى الكتف الأيمن'],
  ['loin pain radiating to the groin', 'ألم الخاصرة ينتشر إلى المغبن'],
  ['periumbilical pain shifting to the right iliac fossa', 'ألم حول السرة ينتقل إلى الحفرة الحرقفية اليمنى'],
  ['low back pain radiating to the right leg', 'ألم أسفل الظهر ينتشر إلى الساق اليمنى'],
  ['low back pain radiating to the left leg', 'ألم أسفل الظهر ينتشر إلى الساق اليسرى'],
  ['neck pain radiating to the right arm', 'ألم الرقبة ينتشر إلى الذراع الأيمن'],
  ['neck pain radiating to the left arm', 'ألم الرقبة ينتشر إلى الذراع الأيسر'],
  ['headache radiating to the neck', 'صداع ينتشر إلى الرقبة'],
  ['ear pain radiating to the jaw', 'ألم الأذن ينتشر إلى الفك'],
  ['shoulder pain radiating down the arm', 'ألم الكتف ينتشر على طول الذراع'],
  ['buttock pain radiating to the back of the thigh', 'ألم الإلية ينتشر إلى خلف الفخذ'],
];

const PAIN_MODIFIERS = [
  ['worse with exertion', 'يزداد مع الجهد'], ['relieved by rest', 'يخف بالراحة'],
  ['worse after meals', 'يزداد بعد الطعام'], ['relieved by food', 'يخف بالطعام'],
  ['worse at night', 'يزداد ليلاً'], ['worse in the morning', 'يزداد صباحاً'],
  ['worse with movement', 'يزداد مع الحركة'], ['worse on deep breathing', 'يزداد مع التنفس العميق'],
  ['worse on lying flat', 'يزداد عند الاستلقاء'], ['relieved by leaning forward', 'يخف بالانحناء للأمام'],
  ['worse with coughing', 'يزداد مع السعال'], ['worse on walking', 'يزداد مع المشي'],
  ['relieved by analgesics', 'يخف بالمسكنات'], ['not relieved by analgesics', 'لا يخف بالمسكنات'],
  ['worse with bending', 'يزداد مع الانحناء'], ['with morning stiffness', 'مع تيبس صباحي'],
];

// ---------- Symptoms (non-pain) ----------
export const SYMPTOMS = [
  // General
  ['fever', 'حمى (ارتفاع درجة الحرارة)', 'General'], ['high-grade fever', 'حمى عالية', 'General'],
  ['low-grade fever', 'حرارة خفيفة', 'General'], ['fever with chills and rigors', 'حمى مع قشعريرة ورجفة', 'General'],
  ['night sweats', 'تعرق ليلي', 'General'], ['fatigue', 'تعب وإرهاق', 'General'],
  ['generalized weakness', 'ضعف عام', 'General'], ['malaise', 'توعك عام', 'General'],
  ['weight loss', 'نقص الوزن', 'General'], ['unintentional weight loss', 'نقص وزن غير مقصود', 'General'],
  ['weight gain', 'زيادة الوزن', 'General'], ['loss of appetite', 'فقدان الشهية', 'General'],
  ['increased appetite', 'زيادة الشهية', 'General'], ['excessive thirst', 'عطش شديد', 'Endo'],
  ['heat intolerance', 'عدم تحمل الحرارة', 'Endo'], ['cold intolerance', 'عدم تحمل البرد', 'Endo'],
  ['excessive sweating', 'تعرق مفرط', 'General'], ['pallor', 'شحوب', 'General'],
  ['yellow discoloration of the eyes', 'اصفرار العينين', 'GI'], ['generalized itching', 'حكة معممة', 'Derm'],
  ['swollen glands in the neck', 'تورم الغدد في الرقبة', 'General'],
  // Respiratory
  ['cough', 'سعال', 'Resp'], ['dry cough', 'سعال جاف', 'Resp'], ['productive cough', 'سعال منتج للبلغم', 'Resp'],
  ['cough with yellow sputum', 'سعال مع بلغم أصفر', 'Resp'], ['cough with green sputum', 'سعال مع بلغم أخضر', 'Resp'],
  ['coughing up blood', 'نفث الدم (سعال مدمى)', 'Resp'], ['nocturnal cough', 'سعال ليلي', 'Resp'],
  ['barking cough', 'سعال نباحي', 'Resp'], ['whooping cough', 'سعال ديكي', 'Resp'],
  ['shortness of breath', 'ضيق النفس', 'Resp'], ['shortness of breath on exertion', 'ضيق نفس مع الجهد', 'Resp'],
  ['shortness of breath at rest', 'ضيق نفس أثناء الراحة', 'Resp'], ['orthopnea', 'ضيق نفس عند الاستلقاء', 'Cardio'],
  ['paroxysmal nocturnal dyspnea', 'نوبات ضيق نفس ليلية', 'Cardio'], ['wheezing', 'أزيز (صفير بالصدر)', 'Resp'],
  ['noisy breathing', 'تنفس مسموع', 'Resp'], ['snoring', 'شخير', 'ENT'],
  ['pauses in breathing during sleep', 'توقف التنفس أثناء النوم', 'Resp'], ['chest tightness', 'ضيق في الصدر', 'Resp'],
  // ENT
  ['sore throat', 'ألم الحلق', 'ENT'], ['painful swallowing', 'ألم عند البلع', 'ENT'],
  ['difficulty swallowing', 'صعوبة البلع', 'GI'], ['hoarseness of voice', 'بحة الصوت', 'ENT'],
  ['loss of voice', 'فقدان الصوت', 'ENT'], ['runny nose', 'سيلان الأنف', 'ENT'],
  ['nasal congestion', 'انسداد الأنف', 'ENT'], ['sneezing', 'العطاس', 'ENT'],
  ['nosebleed', 'رعاف (نزف الأنف)', 'ENT'], ['postnasal drip', 'سيلان خلفي من الأنف', 'ENT'],
  ['loss of smell', 'فقدان حاسة الشم', 'ENT'], ['loss of taste', 'فقدان حاسة الذوق', 'ENT'],
  ['facial pressure', 'ضغط في الوجه', 'ENT'], ['ear discharge', 'إفرازات من الأذن', 'ENT'],
  ['reduced hearing', 'ضعف السمع', 'ENT'], ['ringing in the ears', 'طنين الأذن', 'ENT'],
  ['ear fullness', 'امتلاء في الأذن', 'ENT'], ['itchy ears', 'حكة الأذن', 'ENT'],
  ['mouth ulcers', 'تقرحات الفم', 'ENT'], ['bad breath', 'رائحة الفم الكريهة', 'ENT'],
  ['dry mouth', 'جفاف الفم', 'ENT'], ['bleeding gums', 'نزف اللثة', 'Dental'], ['toothache', 'ألم الأسنان', 'Dental'],
  // Cardio
  ['palpitations', 'خفقان', 'Cardio'], ['fast heartbeat', 'تسارع ضربات القلب', 'Cardio'],
  ['irregular heartbeat', 'عدم انتظام ضربات القلب', 'Cardio'], ['fainting', 'إغماء', 'Cardio'],
  ['near fainting', 'شعور بقرب الإغماء', 'Cardio'], ['leg swelling', 'تورم الساقين', 'Cardio'],
  ['ankle swelling', 'تورم الكاحلين', 'Cardio'], ['calf pain on walking', 'ألم ربلة الساق عند المشي', 'Vascular'],
  ['cold extremities', 'برودة الأطراف', 'Vascular'], ['bluish discoloration of lips', 'ازرقاق الشفاه', 'Cardio'],
  // GI
  ['nausea', 'غثيان', 'GI'], ['vomiting', 'قيء', 'GI'], ['projectile vomiting', 'قيء مقذوف', 'GI'],
  ['vomiting blood', 'قيء دموي', 'GI'], ['heartburn', 'حرقة المعدة', 'GI'],
  ['acid regurgitation', 'ارتجاع حامضي', 'GI'], ['bloating', 'انتفاخ البطن', 'GI'],
  ['excessive gas', 'غازات كثيرة', 'GI'], ['indigestion', 'عسر الهضم', 'GI'],
  ['early satiety', 'شبع مبكر', 'GI'], ['diarrhea', 'إسهال', 'GI'], ['watery diarrhea', 'إسهال مائي', 'GI'],
  ['bloody diarrhea', 'إسهال مدمى', 'GI'], ['diarrhea with mucus', 'إسهال مع مخاط', 'GI'],
  ['constipation', 'إمساك', 'GI'], ['alternating diarrhea and constipation', 'تناوب الإسهال والإمساك', 'GI'],
  ['black tarry stools', 'براز أسود قطراني', 'GI'], ['blood in stool', 'دم في البراز', 'GI'],
  ['bleeding per rectum', 'نزف من الشرج', 'GI'], ['painful defecation', 'ألم عند التبرز', 'GI'],
  ['anal itching', 'حكة الشرج', 'GI'], ['anal swelling', 'تورم حول الشرج', 'Surg'],
  ['abdominal distension', 'تطبل البطن', 'GI'], ['abdominal swelling', 'تورم البطن', 'GI'],
  ['pale stools', 'براز فاتح اللون', 'GI'], ['dark urine', 'بول داكن', 'GI'],
  ['hiccups', 'الفواق (الحازوقة)', 'GI'], ['worms in stool', 'ديدان في البراز', 'GI'],
  // GU
  ['burning micturition', 'حرقة أثناء التبول', 'Uro'], ['frequent urination', 'تكرار التبول', 'Uro'],
  ['urgency of urination', 'إلحاح بولي', 'Uro'], ['nocturia', 'التبول الليلي', 'Uro'],
  ['blood in urine', 'دم في البول', 'Uro'], ['weak urinary stream', 'ضعف تدفق البول', 'Uro'],
  ['difficulty starting urination', 'صعوبة بدء التبول', 'Uro'], ['incomplete bladder emptying', 'شعور بعدم إفراغ المثانة', 'Uro'],
  ['urinary retention', 'احتباس البول', 'Uro'], ['urinary incontinence', 'سلس البول', 'Uro'],
  ['bedwetting', 'التبول اللاإرادي الليلي', 'Peds'], ['cloudy urine', 'بول عكر', 'Uro'],
  ['foul-smelling urine', 'بول كريه الرائحة', 'Uro'], ['urethral discharge', 'إفرازات من الإحليل', 'Uro'],
  ['scrotal swelling', 'تورم الصفن', 'Uro'], ['erectile dysfunction', 'ضعف الانتصاب', 'Uro'],
  ['premature ejaculation', 'سرعة القذف', 'Uro'], ['infertility', 'تأخر الإنجاب', 'Uro/Gyn'],
  // Gyn / Obs
  ['vaginal discharge', 'إفرازات مهبلية', 'Gyn'], ['foul-smelling vaginal discharge', 'إفرازات مهبلية كريهة الرائحة', 'Gyn'],
  ['vaginal itching', 'حكة مهبلية', 'Gyn'], ['heavy menstrual bleeding', 'غزارة الدورة الشهرية', 'Gyn'],
  ['irregular periods', 'عدم انتظام الدورة الشهرية', 'Gyn'], ['painful periods', 'ألم الدورة الشهرية', 'Gyn'],
  ['missed period', 'تأخر الدورة الشهرية', 'Gyn'], ['absent periods', 'انقطاع الدورة الشهرية', 'Gyn'],
  ['bleeding between periods', 'نزف بين الدورات', 'Gyn'], ['postcoital bleeding', 'نزف بعد الجماع', 'Gyn'],
  ['postmenopausal bleeding', 'نزف بعد سن اليأس', 'Gyn'], ['painful intercourse', 'ألم أثناء الجماع', 'Gyn'],
  ['hot flushes', 'هبات ساخنة', 'Gyn'], ['breast lump', 'كتلة في الثدي', 'Surg'],
  ['breast pain', 'ألم الثدي', 'Gyn'], ['nipple discharge', 'إفرازات من الحلمة', 'Surg'],
  ['vaginal bleeding in pregnancy', 'نزف مهبلي أثناء الحمل', 'Obs'], ['reduced fetal movements', 'قلة حركة الجنين', 'Obs'],
  ['leakage of fluid per vagina', 'نزول ماء من المهبل', 'Obs'], ['morning sickness', 'غثيان الصباح', 'Obs'],
  ['labor pains', 'آلام الطلق', 'Obs'], ['excessive facial hair', 'زيادة شعر الوجه', 'Gyn/Endo'],
  // Neuro
  ['headache', 'صداع', 'Neuro'], ['dizziness', 'دوخة', 'Neuro'], ['vertigo', 'دوار (إحساس بالدوران)', 'Neuro'],
  ['loss of consciousness', 'فقدان الوعي', 'Neuro'], ['seizures', 'نوبات اختلاج', 'Neuro'],
  ['febrile seizure', 'اختلاج حروري', 'Peds'], ['numbness', 'خدر', 'Neuro'],
  ['tingling', 'تنميل', 'Neuro'], ['numbness of hands and feet', 'خدر اليدين والقدمين', 'Neuro'],
  ['weakness of one side of the body', 'ضعف أحد جانبي الجسم', 'Neuro'], ['facial weakness', 'ضعف الوجه', 'Neuro'],
  ['facial asymmetry', 'عدم تناظر الوجه', 'Neuro'], ['slurred speech', 'تلعثم الكلام', 'Neuro'],
  ['difficulty speaking', 'صعوبة الكلام', 'Neuro'], ['tremor', 'رعاش', 'Neuro'],
  ['unsteady gait', 'عدم ثبات المشية', 'Neuro'], ['memory loss', 'فقدان الذاكرة', 'Neuro'],
  ['confusion', 'تشوش ذهني', 'Neuro'], ['blurred vision', 'تشوش الرؤية', 'Eye'],
  ['double vision', 'ازدواج الرؤية', 'Eye'], ['sudden loss of vision', 'فقدان مفاجئ للبصر', 'Eye'],
  ['sensitivity to light', 'حساسية للضوء', 'Neuro/Eye'], ['neck stiffness', 'تيبس الرقبة', 'Neuro'],
  ['insomnia', 'أرق', 'Psych'], ['excessive sleepiness', 'نعاس مفرط', 'Neuro'],
  // Eye
  ['red eye', 'احمرار العين', 'Eye'], ['eye discharge', 'إفرازات من العين', 'Eye'],
  ['itchy eyes', 'حكة العينين', 'Eye'], ['watery eyes', 'دموع العينين', 'Eye'],
  ['dry eyes', 'جفاف العينين', 'Eye'], ['foreign body sensation in the eye', 'إحساس بجسم غريب في العين', 'Eye'],
  ['eyelid swelling', 'تورم الجفن', 'Eye'], ['floaters', 'عوائم أمام العين', 'Eye'],
  ['flashes of light', 'ومضات ضوئية', 'Eye'], ['squint', 'حول', 'Eye'],
  // Psych
  ['low mood', 'مزاج منخفض', 'Psych'], ['anxiety', 'قلق', 'Psych'], ['panic attacks', 'نوبات هلع', 'Psych'],
  ['irritability', 'عصبية وتهيج', 'Psych'], ['loss of interest', 'فقدان الاهتمام', 'Psych'],
  ['poor concentration', 'ضعف التركيز', 'Psych'], ['hearing voices', 'سماع أصوات', 'Psych'],
  ['suicidal thoughts', 'أفكار انتحارية', 'Psych'], ['obsessive thoughts', 'أفكار وسواسية', 'Psych'],
  // MSK
  ['joint pain', 'ألم المفاصل', 'MSK'], ['joint swelling', 'تورم المفاصل', 'MSK'],
  ['morning stiffness', 'تيبس صباحي', 'MSK'], ['muscle cramps', 'تشنجات عضلية', 'MSK'],
  ['muscle weakness', 'ضعف عضلي', 'MSK'], ['limping', 'عرج', 'MSK'],
  ['inability to bear weight', 'عدم القدرة على تحميل الوزن', 'MSK'], ['limited range of motion', 'محدودية الحركة', 'MSK'],
  ['clicking of the knee', 'طقطقة الركبة', 'MSK'], ['locking of the knee', 'انغلاق الركبة', 'MSK'],
  ['giving way of the knee', 'خذلان الركبة', 'MSK'], ['heel pain on first steps', 'ألم الكعب عند الخطوات الأولى', 'MSK'],
  // Skin
  ['skin rash', 'طفح جلدي', 'Derm'], ['itchy rash', 'طفح جلدي مع حكة', 'Derm'],
  ['hives', 'شرى (حساسية جلدية)', 'Derm'], ['skin blisters', 'فقاعات جلدية', 'Derm'],
  ['skin lesion', 'آفة جلدية', 'Derm'], ['non-healing ulcer', 'قرحة لا تلتئم', 'Derm'],
  ['hair loss', 'تساقط الشعر', 'Derm'], ['patchy hair loss', 'تساقط الشعر على شكل بقع', 'Derm'],
  ['dandruff', 'قشرة الرأس', 'Derm'], ['acne', 'حب الشباب', 'Derm'],
  ['dark patches on the face', 'بقع داكنة على الوجه', 'Derm'], ['white patches on the skin', 'بقع بيضاء على الجلد', 'Derm'],
  ['dry skin', 'جفاف الجلد', 'Derm'], ['nail changes', 'تغيرات الأظافر', 'Derm'],
  ['ingrown toenail', 'ظفر غائر', 'Derm'], ['wart', 'ثؤلول', 'Derm'], ['mole changing in size', 'شامة يتغير حجمها', 'Derm'],
  ['insect bite', 'لدغة حشرة', 'Derm'], ['burn', 'حرق', 'Surg'], ['wound', 'جرح', 'Surg'],
  // Pediatrics (as told by the parent)
  ['poor feeding', 'ضعف الرضاعة', 'Peds'], ['refusal to feed', 'رفض الرضاعة', 'Peds'],
  ['excessive crying', 'بكاء مفرط', 'Peds'], ['irritability in the child', 'تهيج الطفل', 'Peds'],
  ['poor weight gain', 'ضعف زيادة الوزن', 'Peds'], ['delayed walking', 'تأخر المشي', 'Peds'],
  ['delayed speech', 'تأخر الكلام', 'Peds'], ['yellow skin in newborn', 'اصفرار جلد المولود', 'Peds'],
  ['diaper rash', 'التهاب الحفاض', 'Peds'], ['vomiting after feeds', 'قيء بعد الرضاعة', 'Peds'],
  ['ear pulling', 'شد الأذن', 'Peds'], ['teething', 'التسنين', 'Peds'], ['sleep disturbance in the child', 'اضطراب نوم الطفل', 'Peds'],
];

const DURATION_UNITS = [
  ['hours', 'ساعات'], ['days', 'أيام'], ['weeks', 'أسابيع'], ['months', 'أشهر'], ['years', 'سنوات'],
];

const HISTORY_STATEMENTS = [
  ['No known drug allergies (NKDA)', 'لا توجد حساسية دوائية معروفة', 'Allergy'],
  ['Allergic to penicillin', 'حساسية من البنسلين', 'Allergy'],
  ['Allergic to sulfa drugs', 'حساسية من أدوية السلفا', 'Allergy'],
  ['Allergic to NSAIDs', 'حساسية من مضادات الالتهاب غير الستيرويدية', 'Allergy'],
  ['Allergic to aspirin', 'حساسية من الأسبرين', 'Allergy'],
  ['Allergic to cephalosporins', 'حساسية من السيفالوسبورينات', 'Allergy'],
  ['Allergic to iodinated contrast', 'حساسية من الصبغة اليودية', 'Allergy'],
  ['Allergic to latex', 'حساسية من اللاتكس', 'Allergy'],
  ['Food allergy (eggs)', 'حساسية غذائية من البيض', 'Allergy'],
  ['Food allergy (peanuts)', 'حساسية غذائية من الفول السوداني', 'Allergy'],
  ['Food allergy (cow milk protein)', 'حساسية من بروتين حليب البقر', 'Allergy'],
  ['Non-smoker', 'غير مدخن', 'Social'], ['Current smoker', 'مدخن حالياً', 'Social'],
  ['Ex-smoker', 'مدخن سابق', 'Social'], ['Hookah (argileh) smoker', 'مدخن أركيلة', 'Social'],
  ['Does not drink alcohol', 'لا يتناول الكحول', 'Social'], ['Sedentary lifestyle', 'نمط حياة خامل', 'Social'],
  ['Exercises regularly', 'يمارس الرياضة بانتظام', 'Social'], ['Married with children', 'متزوج ولديه أطفال', 'Social'],
  ['Lives with family', 'يعيش مع العائلة', 'Social'], ['Works as a manual laborer', 'يعمل في عمل يدوي', 'Social'],
  ['Office worker', 'موظف مكتبي', 'Social'], ['Student', 'طالب', 'Social'],
  ['Vaccinations up to date', 'اللقاحات مكتملة حسب الجدول', 'Peds'],
  ['Vaccinations incomplete', 'اللقاحات غير مكتملة', 'Peds'],
  ['Normal vaginal delivery at term', 'ولادة طبيعية بتمام الحمل', 'Peds'],
  ['Delivered by cesarean section', 'ولادة قيصرية', 'Peds'],
  ['Preterm delivery', 'ولادة مبكرة', 'Peds'], ['NICU admission after birth', 'دخول حاضنة بعد الولادة', 'Peds'],
  ['Exclusively breastfed', 'رضاعة طبيعية حصرية', 'Peds'], ['Formula fed', 'رضاعة صناعية', 'Peds'],
  ['Mixed feeding', 'رضاعة مختلطة', 'Peds'], ['Developmental milestones normal for age', 'مراحل التطور طبيعية للعمر', 'Peds'],
  ['Consanguineous parents', 'الأبوان أقارب', 'Peds'], ['Family history of diabetes', 'قصة عائلية للسكري', 'FHx'],
  ['Family history of hypertension', 'قصة عائلية لارتفاع الضغط', 'FHx'],
  ['Family history of ischemic heart disease', 'قصة عائلية لمرض القلب الإقفاري', 'FHx'],
  ['Family history of cancer', 'قصة عائلية للسرطان', 'FHx'], ['Family history of asthma', 'قصة عائلية للربو', 'FHx'],
  ['Family history of thalassemia', 'قصة عائلية للثلاسيميا', 'FHx'], ['Family history of epilepsy', 'قصة عائلية للصرع', 'FHx'],
  ['Last menstrual period', 'تاريخ آخر دورة شهرية', 'Gyn'], ['Regular menstrual cycles', 'دورات شهرية منتظمة', 'Gyn'],
  ['Postmenopausal', 'بعد سن اليأس', 'Gyn'], ['On oral contraceptive pills', 'تستخدم حبوب منع الحمل', 'Gyn'],
  ['Intrauterine device in place', 'لديها لولب', 'Gyn'], ['Previous cesarean section', 'ولادة قيصرية سابقة', 'Obs'],
  ['Previous miscarriage', 'إجهاض سابق', 'Obs'], ['Primigravida', 'بكرية (الحمل الأول)', 'Obs'], ['Multigravida', 'متعددة الحمل', 'Obs'],
  ['Previous similar episodes', 'نوبات مشابهة سابقة', 'HPI'], ['First episode', 'النوبة الأولى', 'HPI'],
  ['No previous surgeries', 'لا توجد عمليات سابقة', 'PSH'], ['Previous appendectomy', 'استئصال زائدة سابق', 'PSH'],
  ['Previous cholecystectomy', 'استئصال مرارة سابق', 'PSH'], ['Previous tonsillectomy', 'استئصال لوزتين سابق', 'PSH'],
  ['Previous hernia repair', 'إصلاح فتق سابق', 'PSH'], ['Previous cardiac catheterization', 'قسطرة قلبية سابقة', 'PSH'],
  ['Previous coronary stent', 'دعامة قلبية سابقة', 'PSH'], ['Previous CABG', 'عملية قلب مفتوح سابقة (مجازات)', 'PSH'],
  ['Previous orthopedic surgery', 'عملية عظام سابقة', 'PSH'], ['Previous blood transfusion', 'نقل دم سابق', 'PMH'],
  ['Self-medicated with analgesics', 'تناول مسكنات من تلقاء نفسه', 'HPI'],
  ['Took antibiotics without improvement', 'تناول مضادات حيوية دون تحسن', 'HPI'],
  ['Recent travel', 'سفر حديث', 'HPI'], ['Contact with a sick person', 'مخالطة شخص مريض', 'HPI'],
  ['Similar illness in the family', 'مرض مشابه لدى أفراد العائلة', 'HPI'],
  ['Recent trauma', 'رضة حديثة', 'HPI'], ['Fall from height', 'سقوط من ارتفاع', 'HPI'],
  ['Road traffic accident', 'حادث سير', 'HPI'], ['Sports injury', 'إصابة رياضية', 'HPI'],
];

export const CHRONIC_CONDITIONS = [
  ['hypertension', 'ارتفاع ضغط الدم'], ['type 2 diabetes mellitus', 'السكري من النوع الثاني'],
  ['type 1 diabetes mellitus', 'السكري من النوع الأول'], ['ischemic heart disease', 'مرض القلب الإقفاري'],
  ['heart failure', 'قصور القلب'], ['atrial fibrillation', 'الرجفان الأذيني'], ['asthma', 'الربو'],
  ['COPD', 'الداء الرئوي الانسدادي المزمن'], ['hypothyroidism', 'قصور الغدة الدرقية'],
  ['hyperthyroidism', 'فرط نشاط الغدة الدرقية'], ['chronic kidney disease', 'مرض الكلى المزمن'],
  ['epilepsy', 'الصرع'], ['rheumatoid arthritis', 'التهاب المفاصل الروماتويدي'],
  ['osteoarthritis', 'الفصال العظمي'], ['dyslipidemia', 'اضطراب الدهون'],
  ['thalassemia', 'الثلاسيميا'], ['sickle cell disease', 'فقر الدم المنجلي'], ['G6PD deficiency', 'عوز G6PD (الفافزم)'],
  ['peptic ulcer disease', 'القرحة الهضمية'], ['GERD', 'الارتجاع المعدي المريئي'],
  ['chronic hepatitis B', 'التهاب الكبد B المزمن'], ['chronic hepatitis C', 'التهاب الكبد C المزمن'],
  ['depression', 'الاكتئاب'], ['anxiety disorder', 'اضطراب القلق'], ['migraine', 'الشقيقة'],
  ['previous stroke', 'سكتة دماغية سابقة'], ['gout', 'النقرس'], ['benign prostatic hyperplasia', 'تضخم البروستات الحميد'],
  ['polycystic ovary syndrome', 'متلازمة المبيض متعدد الكيسات'], ['celiac disease', 'الداء البطني'],
  ['psoriasis', 'الصدفية'], ['atopic dermatitis', 'التهاب الجلد التأتبي'], ['allergic rhinitis', 'التهاب الأنف التحسسي'],
  ['tuberculosis (treated)', 'السل (معالج)'], ['cancer on treatment', 'سرطان تحت العلاج'],
];

export function buildHistory() {
  const out = [];
  const add = (en, ar, badge) => out.push([en, ar, badge]);

  // Pain: site × character, site × onset, site × severity, plus bare site pain
  for (const [site, siteAr] of SITES) {
    const pain = site === 'head' ? 'Headache' : `Pain in the ${site}`;
    const painAr = site === 'head' ? 'صداع' : `ألم في ${siteAr}`;
    add(pain, painAr, 'Pain');
    for (const [ch, chAr] of PAIN_CHARACTER) add(`${cap(ch)} pain in the ${site}`, `ألم ${chAr} في ${siteAr}`, 'Pain');
    for (const [on, onAr] of ONSET) add(`${cap(on)} pain in the ${site}`, `ألم ${onAr} في ${siteAr}`, 'Pain');
    for (const [sev, sevAr] of SEVERITY) add(`${cap(sev)} pain in the ${site}`, `ألم ${sevAr} في ${siteAr}`, 'Pain');
    add(`Swelling of the ${site}`, `تورم ${siteAr}`, 'Swelling');
    add(`Itching of the ${site}`, `حكة في ${siteAr}`, 'Itch');
    add(`Numbness of the ${site}`, `خدر في ${siteAr}`, 'Neuro');
    add(`Injury to the ${site}`, `إصابة في ${siteAr}`, 'Trauma');
  }
  for (const [en, ar] of PAIN_RADIATION) {
    add(cap(en), ar, 'Pain');
    for (const [mod, modAr] of PAIN_MODIFIERS) add(`${cap(en)}, ${mod}`, `${ar}، ${modAr}`, 'Pain');
  }
  for (const [mod, modAr] of PAIN_MODIFIERS) add(`Pain ${mod}`, `ألم ${modAr}`, 'Pain');

  // Symptoms × onset and × duration words
  for (const [sym, symAr, badge] of SYMPTOMS) {
    add(cap(sym), symAr, badge);
    for (const [on, onAr] of ONSET) add(`${cap(on)} ${sym}`, `${symAr} ${onAr}`, badge);
    for (const [u, uAr] of DURATION_UNITS) add(`${cap(sym)} for several ${u}`, `${symAr} منذ عدة ${uAr}`, badge);
    add(`No ${sym}`, `لا يوجد ${symAr}`, 'Negative');
  }
  // Common symptom pairs (associated symptoms)
  const PAIRS = [
    ['fever', 'cough'], ['fever', 'sore throat'], ['fever', 'vomiting'], ['fever', 'diarrhea'],
    ['fever', 'skin rash'], ['fever', 'headache'], ['fever', 'joint pain'], ['fever', 'burning micturition'],
    ['cough', 'shortness of breath'], ['cough', 'wheezing'], ['nausea', 'vomiting'], ['vomiting', 'diarrhea'],
    ['headache', 'vomiting'], ['headache', 'blurred vision'], ['dizziness', 'fainting'],
    ['palpitations', 'shortness of breath'], ['heartburn', 'acid regurgitation'], ['bloating', 'constipation'],
    ['frequent urination', 'excessive thirst'], ['fatigue', 'weight loss'], ['runny nose', 'sneezing'],
    ['nasal congestion', 'facial pressure'], ['ear discharge', 'reduced hearing'], ['red eye', 'eye discharge'],
    ['joint pain', 'morning stiffness'], ['numbness', 'tingling'], ['low mood', 'insomnia'],
  ];
  const symAr = Object.fromEntries(SYMPTOMS.map(([e, a]) => [e, a]));
  for (const [a, b] of PAIRS) {
    add(`${cap(a)} with ${b}`, `${symAr[a]} مع ${symAr[b]}`, 'HPI');
    add(`${cap(a)} and ${b} for several days`, `${symAr[a]} و${symAr[b]} منذ عدة أيام`, 'HPI');
  }
  for (const [en, ar, badge] of HISTORY_STATEMENTS) add(en, ar, badge);
  for (const [c, cAr] of CHRONIC_CONDITIONS) {
    add(`Known case of ${c}`, `مريض معروف بـ${cAr}`, 'PMH');
    add(`Known case of ${c} on regular treatment`, `مريض معروف بـ${cAr} منتظم على العلاج`, 'PMH');
    add(`Known case of ${c}, poorly controlled`, `مريض معروف بـ${cAr} غير مسيطر عليه`, 'PMH');
    add(`Family history of ${c}`, `قصة عائلية ${cAr.startsWith("ال") ? `لل${cAr.slice(2)}` : `لـ${cAr}`}`, 'FHx');
  }
  // Parent-reported pediatric history ("the mother/father reports …")
  const REPORTERS = [['mother', 'الأم'], ['father', 'الأب'], ['parents', 'الوالدان']];
  for (const [sym, sAr, badge] of SYMPTOMS) {
    if (!['Peds', 'General', 'Resp', 'GI', 'ENT', 'Derm', 'Neuro', 'Eye'].includes(badge)) continue;
    for (const [r, rAr] of REPORTERS) {
      add(`The ${r} report${r === 'parents' ? '' : 's'} ${sym} in the child`, `${rAr} ${r === 'parents' ? 'يذكران' : r === 'mother' ? 'تذكر' : 'يذكر'} ${sAr} لدى الطفل`, 'Peds');
    }
  }
  return dedupe(out);
}

// ---------- Examination ----------
const EXAM_SYSTEM_FINDINGS = [
  // General
  ['Conscious, alert and oriented', 'واعٍ ومنتبه ومتوجه', 'General'],
  ['Looks well', 'يبدو بحالة جيدة', 'General'], ['Looks ill', 'يبدو مريضاً', 'General'],
  ['Looks toxic', 'يبدو بحالة سمية', 'General'], ['In pain', 'يعاني من الألم', 'General'],
  ['In respiratory distress', 'في ضائقة تنفسية', 'General'], ['Not in distress', 'ليس في ضائقة', 'General'],
  ['Pale', 'شاحب', 'General'], ['Jaundiced', 'مصاب باليرقان', 'General'], ['Cyanosed', 'مزرق', 'General'],
  ['Dehydrated', 'مصاب بالجفاف', 'General'], ['Mild dehydration', 'جفاف خفيف', 'General'],
  ['Moderate dehydration', 'جفاف متوسط', 'General'], ['Severe dehydration', 'جفاف شديد', 'General'],
  ['Well hydrated', 'مرتوي جيداً', 'General'], ['No pallor, jaundice, cyanosis or clubbing', 'لا شحوب ولا يرقان ولا ازرقاق ولا تعجر', 'General'],
  ['Finger clubbing', 'تعجر الأصابع', 'General'], ['Bilateral pitting edema of the legs', 'وذمة انطباعية في الساقين', 'General'],
  ['No lymphadenopathy', 'لا يوجد تضخم في العقد اللمفاوية', 'General'],
  ['Cervical lymphadenopathy', 'تضخم العقد اللمفاوية الرقبية', 'General'],
  ['Axillary lymphadenopathy', 'تضخم العقد اللمفاوية الإبطية', 'General'],
  ['Inguinal lymphadenopathy', 'تضخم العقد اللمفاوية الإربية', 'General'],
  ['Obese', 'بدين', 'General'], ['Thin built', 'نحيف البنية', 'General'], ['Well nourished', 'جيد التغذية', 'General'],
  // CVS
  ['S1 and S2 heard, no added sounds', 'الصوتان الأول والثاني مسموعان دون أصوات إضافية', 'CVS'],
  ['Systolic murmur at the apex', 'نفخة انقباضية في القمة', 'CVS'],
  ['Ejection systolic murmur at the aortic area', 'نفخة انقباضية قذفية في البؤرة الأبهرية', 'CVS'],
  ['Diastolic murmur', 'نفخة انبساطية', 'CVS'], ['Pansystolic murmur', 'نفخة شاملة للانقباض', 'CVS'],
  ['Irregularly irregular pulse', 'نبض غير منتظم بشكل غير منتظم', 'CVS'], ['Regular pulse', 'نبض منتظم', 'CVS'],
  ['Tachycardia', 'تسرع القلب', 'CVS'], ['Bradycardia', 'بطء القلب', 'CVS'],
  ['Raised jugular venous pressure', 'ارتفاع الضغط الوريدي الوداجي', 'CVS'],
  ['Displaced apex beat', 'انزياح ضربة القمة', 'CVS'], ['Peripheral pulses palpable and equal', 'النبضات المحيطية مجسوسة ومتساوية', 'CVS'],
  ['Weak peripheral pulses', 'ضعف النبضات المحيطية', 'CVS'], ['Capillary refill time less than 2 seconds', 'زمن عودة الامتلاء الشعيري أقل من ثانيتين', 'CVS'],
  ['Prolonged capillary refill time', 'إطالة زمن عودة الامتلاء الشعيري', 'CVS'],
  // Resp
  ['Chest clear, equal air entry bilaterally', 'الصدر سليم ودخول الهواء متساوٍ في الجهتين', 'Resp'],
  ['Vesicular breathing', 'تنفس حويصلي', 'Resp'], ['Bronchial breathing', 'تنفس قصبي', 'Resp'],
  ['Bilateral expiratory wheeze', 'أزيز زفيري في الجهتين', 'Resp'], ['Bilateral basal crackles', 'خراخر قاعدية في الجهتين', 'Resp'],
  ['Right basal crackles', 'خراخر قاعدية يمنى', 'Resp'], ['Left basal crackles', 'خراخر قاعدية يسرى', 'Resp'],
  ['Reduced air entry on the right', 'نقص دخول الهواء في الجهة اليمنى', 'Resp'],
  ['Reduced air entry on the left', 'نقص دخول الهواء في الجهة اليسرى', 'Resp'],
  ['Dullness to percussion at the right base', 'أصمية بالقرع في القاعدة اليمنى', 'Resp'],
  ['Dullness to percussion at the left base', 'أصمية بالقرع في القاعدة اليسرى', 'Resp'],
  ['Hyperresonance on percussion', 'فرط رنين بالقرع', 'Resp'], ['Subcostal retractions', 'سحب تحت الضلع', 'Resp'],
  ['Intercostal retractions', 'سحب بين الأضلاع', 'Resp'], ['Nasal flaring', 'رفرفة الأنف', 'Resp'],
  ['Use of accessory muscles', 'استعمال العضلات التنفسية المساعدة', 'Resp'], ['Stridor', 'صرير', 'Resp'],
  ['Pleural rub', 'احتكاك جنبي', 'Resp'], ['Tachypnea', 'تسرع التنفس', 'Resp'],
  // Abdomen
  ['Abdomen soft and non-tender', 'البطن لين وغير مؤلم', 'Abd'], ['No organomegaly', 'لا يوجد تضخم في الأحشاء', 'Abd'],
  ['Bowel sounds normal', 'أصوات الأمعاء طبيعية', 'Abd'], ['Bowel sounds increased', 'أصوات الأمعاء زائدة', 'Abd'],
  ['Bowel sounds absent', 'أصوات الأمعاء غائبة', 'Abd'], ['Abdominal distension', 'تطبل البطن', 'Abd'],
  ['Guarding', 'دفاع عضلي', 'Abd'], ['Rigidity', 'صمل (تيبس جدار البطن)', 'Abd'], ['Rebound tenderness', 'إيلام ارتدادي', 'Abd'],
  ['Positive Murphy sign', 'علامة مورفي إيجابية', 'Abd'], ['McBurney point tenderness', 'إيلام نقطة ماكبرني', 'Abd'],
  ['Positive Rovsing sign', 'علامة روفسنغ إيجابية', 'Abd'], ['Hepatomegaly', 'تضخم الكبد', 'Abd'],
  ['Splenomegaly', 'تضخم الطحال', 'Abd'], ['Hepatosplenomegaly', 'تضخم الكبد والطحال', 'Abd'],
  ['Shifting dullness (ascites)', 'أصمية متنقلة (حبن)', 'Abd'], ['Renal angle tenderness', 'إيلام الزاوية الكلوية', 'Abd'],
  ['Reducible inguinal hernia', 'فتق إربي قابل للرد', 'Abd'], ['Irreducible inguinal hernia', 'فتق إربي غير قابل للرد', 'Abd'],
  ['Umbilical hernia', 'فتق سري', 'Abd'], ['Incisional hernia', 'فتق جراحي', 'Abd'],
  ['Digital rectal examination normal', 'الفحص الشرجي الإصبعي طبيعي', 'Abd'],
  ['External hemorrhoids', 'بواسير خارجية', 'Abd'], ['Anal fissure at 6 o\'clock', 'شق شرجي عند الساعة 6', 'Abd'],
  ['Enlarged prostate on DRE', 'تضخم البروستات بالفحص الشرجي', 'Abd'],
  // Neuro
  ['GCS 15/15', 'مقياس غلاسكو 15/15', 'Neuro'], ['Cranial nerves intact', 'الأعصاب القحفية سليمة', 'Neuro'],
  ['Power 5/5 in all limbs', 'القوة العضلية 5/5 في جميع الأطراف', 'Neuro'], ['Reflexes normal and symmetrical', 'المنعكسات طبيعية ومتناظرة', 'Neuro'],
  ['Brisk reflexes', 'منعكسات مشتدة', 'Neuro'], ['Absent ankle reflexes', 'غياب منعكس الكاحل', 'Neuro'],
  ['Plantar reflexes flexor', 'المنعكس الأخمصي انثنائي', 'Neuro'], ['Positive Babinski sign', 'علامة بابنسكي إيجابية', 'Neuro'],
  ['Sensation intact', 'الحس سليم', 'Neuro'], ['Reduced sensation in a glove and stocking distribution', 'نقص الحس بتوزيع القفاز والجورب', 'Neuro'],
  ['Neck stiffness', 'تيبس الرقبة', 'Neuro'], ['Positive Kernig sign', 'علامة كيرنغ إيجابية', 'Neuro'],
  ['Positive Brudzinski sign', 'علامة برودزنسكي إيجابية', 'Neuro'], ['Normal gait', 'مشية طبيعية', 'Neuro'],
  ['Ataxic gait', 'مشية رنحية', 'Neuro'], ['Romberg test positive', 'اختبار رومبرغ إيجابي', 'Neuro'],
  ['Nystagmus', 'رأرأة', 'Neuro'], ['Dix-Hallpike test positive', 'اختبار ديكس هولبايك إيجابي', 'Neuro'],
  ['Facial nerve palsy (lower motor neuron)', 'شلل العصب الوجهي (عصبون محرك سفلي)', 'Neuro'],
  ['Right hemiparesis', 'خزل شقي أيمن', 'Neuro'], ['Left hemiparesis', 'خزل شقي أيسر', 'Neuro'],
  ['Straight leg raise positive on the right', 'رفع الساق المستقيمة إيجابي في اليمين', 'Neuro'],
  ['Straight leg raise positive on the left', 'رفع الساق المستقيمة إيجابي في اليسار', 'Neuro'],
  // ENT
  ['Tonsils enlarged and congested', 'اللوزتان متضخمتان ومحتقنتان', 'ENT'], ['Tonsillar exudate', 'نتحة على اللوزتين', 'ENT'],
  ['Pharynx congested', 'البلعوم محتقن', 'ENT'], ['Pharynx normal', 'البلعوم طبيعي', 'ENT'],
  ['Tympanic membrane intact and normal', 'غشاء الطبل سليم وطبيعي', 'ENT'], ['Tympanic membrane red and bulging', 'غشاء الطبل أحمر ومنتبج', 'ENT'],
  ['Tympanic membrane perforation', 'انثقاب غشاء الطبل', 'ENT'], ['Wax in the external ear canal', 'شمع في قناة الأذن الخارجية', 'ENT'],
  ['External ear canal edematous', 'قناة الأذن الخارجية متوذمة', 'ENT'], ['Nasal mucosa congested', 'مخاطية الأنف محتقنة', 'ENT'],
  ['Pale boggy nasal mucosa', 'مخاطية أنف شاحبة ومتوذمة', 'ENT'], ['Deviated nasal septum', 'انحراف الحاجز الأنفي', 'ENT'],
  ['Nasal polyps', 'سليلات أنفية', 'ENT'], ['Sinus tenderness', 'إيلام الجيوب الأنفية', 'ENT'],
  ['Rinne test positive bilaterally', 'اختبار رينه إيجابي في الجهتين', 'ENT'], ['Weber test lateralized', 'اختبار ويبر منحرف لجهة', 'ENT'],
  // Eye
  ['Conjunctival injection', 'احتقان الملتحمة', 'Eye'], ['Purulent eye discharge', 'إفرازات قيحية من العين', 'Eye'],
  ['Pupils equal and reactive to light', 'الحدقتان متساويتان ومتفاعلتان مع الضوء', 'Eye'],
  ['Visual acuity 6/6 both eyes', 'حدة البصر 6/6 في العينين', 'Eye'], ['Red reflex present bilaterally', 'المنعكس الأحمر موجود في العينين', 'Eye'],
  ['Fundus normal', 'قعر العين طبيعي', 'Eye'], ['Papilledema', 'وذمة حليمة العصب البصري', 'Eye'],
  ['Corneal abrasion on fluorescein staining', 'سحجة قرنية بصبغة الفلوريسين', 'Eye'], ['Chalazion', 'بردة (جليجل)', 'Eye'], ['Stye', 'شعيرة', 'Eye'],
  // Skin
  ['Maculopapular rash', 'طفح بقعي حطاطي', 'Derm'], ['Vesicular rash', 'طفح حويصلي', 'Derm'],
  ['Urticarial wheals', 'انتبارات شروية', 'Derm'], ['Petechiae', 'نمشات', 'Derm'], ['Purpura', 'فرفرية', 'Derm'],
  ['Erythematous scaly plaques', 'لويحات حمامية متوسفة', 'Derm'], ['Annular scaly lesion', 'آفة حلقية متوسفة', 'Derm'],
  ['Honey-colored crusts', 'قشور بلون العسل', 'Derm'], ['Erythema, warmth and swelling', 'حمامى وسخونة وتورم', 'Derm'],
  ['Fluctuant abscess', 'خراج متموج', 'Derm'], ['Clean wound', 'جرح نظيف', 'Derm'], ['Infected wound', 'جرح ملتهب', 'Derm'],
  ['Healing wound', 'جرح في طور الالتئام', 'Derm'], ['Comedones and inflammatory papules', 'رؤوس سوداء وحطاطات التهابية', 'Derm'],
  ['Depigmented patches', 'بقع ناقصة التصبغ', 'Derm'], ['Hyperpigmented patches', 'بقع مفرطة التصبغ', 'Derm'],
  ['Well-defined patch of hair loss', 'رقعة صلع محددة', 'Derm'], ['Burrows in the finger webs', 'أنفاق بين الأصابع', 'Derm'],
  // MSK
  ['Full range of motion', 'مدى حركة كامل', 'MSK'], ['Painful restricted range of motion', 'محدودية مؤلمة للحركة', 'MSK'],
  ['Joint effusion', 'انصباب مفصلي', 'MSK'], ['Crepitus', 'فرقعة مفصلية', 'MSK'],
  ['Positive McMurray test', 'اختبار ماكموري إيجابي', 'MSK'], ['Positive anterior drawer test', 'اختبار الجارور الأمامي إيجابي', 'MSK'],
  ['Positive Lachman test', 'اختبار لاكمان إيجابي', 'MSK'], ['Positive Phalen test', 'اختبار فالين إيجابي', 'MSK'],
  ['Positive Tinel sign', 'علامة تينيل إيجابية', 'MSK'], ['Positive Finkelstein test', 'اختبار فينكلشتاين إيجابي', 'MSK'],
  ['Painful arc', 'قوس مؤلم', 'MSK'], ['Positive Neer test', 'اختبار نير إيجابي', 'MSK'],
  ['Paraspinal muscle spasm', 'تشنج العضلات جانب الفقرات', 'MSK'], ['Bony deformity', 'تشوه عظمي', 'MSK'],
  ['Neurovascular status intact distally', 'الحالة العصبية الوعائية سليمة في البعيد', 'MSK'],
  ['Barlow and Ortolani tests negative', 'اختبارا بارلو وأورتولاني سلبيان', 'MSK'],
  // GU / Gyn
  ['Testes descended bilaterally', 'الخصيتان نازلتان في الجهتين', 'GU'], ['Undescended right testis', 'الخصية اليمنى غير نازلة', 'GU'],
  ['Undescended left testis', 'الخصية اليسرى غير نازلة', 'GU'], ['Hydrocele', 'قيلة مائية', 'GU'], ['Varicocele', 'دوالي الخصية', 'GU'],
  ['Tender swollen testis', 'خصية متورمة مؤلمة', 'GU'], ['Phimosis', 'تضيق القلفة', 'GU'],
  ['Cervix healthy on speculum examination', 'عنق الرحم سليم بالمنظار', 'Gyn'], ['Cervical erosion', 'تآكل عنق الرحم', 'Gyn'],
  ['Thick white vaginal discharge', 'إفرازات مهبلية بيضاء سميكة', 'Gyn'], ['Adnexal tenderness', 'إيلام الملحقات', 'Gyn'],
  ['Uterus enlarged', 'الرحم متضخم', 'Gyn'], ['Breast lump, mobile and non-tender', 'كتلة ثدي متحركة وغير مؤلمة', 'Gyn'],
  ['Breast lump, hard and fixed', 'كتلة ثدي صلبة وثابتة', 'Gyn'], ['Fundal height corresponds to dates', 'ارتفاع قاع الرحم يطابق عمر الحمل', 'Obs'],
  ['Fetal heart sounds heard', 'أصوات قلب الجنين مسموعة', 'Obs'],
  // Pediatrics
  ['Anterior fontanelle open and flat', 'اليافوخ الأمامي مفتوح ومستوٍ', 'Peds'], ['Anterior fontanelle bulging', 'اليافوخ الأمامي منتبج', 'Peds'],
  ['Anterior fontanelle depressed', 'اليافوخ الأمامي منخفض', 'Peds'], ['Active and playful child', 'طفل نشيط ويلعب', 'Peds'],
  ['Irritable child', 'طفل متهيج', 'Peds'], ['Lethargic child', 'طفل خامل', 'Peds'], ['Good suckling', 'مص جيد', 'Peds'],
  ['Physiological jaundice', 'يرقان فيزيولوجي', 'Peds'], ['Umbilical stump clean', 'بقايا السرة نظيفة', 'Peds'],
  ['Moro reflex present', 'منعكس مورو موجود', 'Peds'], ['Growth parameters normal for age', 'مقاييس النمو طبيعية للعمر', 'Peds'],
];

const TENDERNESS_SITES = SITES.filter(([s]) => !['whole body', 'teeth', 'tongue', 'both eyes', 'right eye', 'left eye'].includes(s));

export function buildExamination() {
  const out = [];
  const add = (en, ar, badge) => out.push([en, ar, badge]);
  for (const [en, ar, badge] of EXAM_SYSTEM_FINDINGS) {
    add(en, ar, badge);
  }
  for (const [site, siteAr] of TENDERNESS_SITES) {
    add(`Tenderness over the ${site}`, `إيلام فوق ${siteAr}`, 'Local');
    add(`No tenderness over the ${site}`, `لا يوجد إيلام فوق ${siteAr}`, 'Negative');
    add(`Swelling of the ${site}`, `تورم ${siteAr}`, 'Local');
    add(`Redness over the ${site}`, `احمرار فوق ${siteAr}`, 'Local');
    add(`Bruising over the ${site}`, `كدمة فوق ${siteAr}`, 'Local');
    add(`Laceration of the ${site}`, `جرح متهتك في ${siteAr}`, 'Local');
    add(`Abrasion of the ${site}`, `سحجة في ${siteAr}`, 'Local');
    add(`Mass in the ${site}`, `كتلة في ${siteAr}`, 'Local');
    add(`Rash over the ${site}`, `طفح فوق ${siteAr}`, 'Local');
    add(`Deformity of the ${site}`, `تشوه في ${siteAr}`, 'Local');
  }
  // Vital sign statements
  const VITALS = [
    ['Blood pressure normal', 'ضغط الدم طبيعي'], ['Blood pressure elevated', 'ضغط الدم مرتفع'],
    ['Blood pressure low', 'ضغط الدم منخفض'], ['Afebrile', 'لا توجد حمى'], ['Febrile', 'محموم'],
    ['Oxygen saturation normal on room air', 'إشباع الأكسجين طبيعي على هواء الغرفة'],
    ['Low oxygen saturation on room air', 'انخفاض إشباع الأكسجين على هواء الغرفة'],
    ['Respiratory rate normal', 'معدل التنفس طبيعي'], ['Heart rate normal', 'معدل القلب طبيعي'],
  ];
  for (const [en, ar] of VITALS) add(en, ar, 'Vitals');
  return dedupe(out);
}

function cap(s) {
  return s.charAt(0).toUpperCase() + s.slice(1);
}
export function dedupe(list) {
  const seen = new Set();
  return list.filter(([en]) => {
    const k = en.toLowerCase();
    if (seen.has(k)) return false;
    seen.add(k);
    return true;
  });
}
