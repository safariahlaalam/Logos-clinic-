// Dental starter procedures. Draft content: not yet reviewed by a clinician.
import type { ProcedureRecord } from '../types';
import { at, b, stage, ZA } from './helpers';

export const DENTAL_IMPLANT_PLACEMENT: ProcedureRecord = {
  id: 'dental-implant-placement',
  version: 1,
  review: { status: 'draft' },
  name: b('Dental implant placement', 'وضع الغرسة السنية'),
  altNames: ['Dental implant surgery', 'Endosseous implant'],
  specialty: 'dental_maxillofacial',
  region: 'head',
  approaches: ['intraoral'],
  urgency: ['elective'],
  overview: b(
    'A titanium or ceramic root-form implant is placed in a prepared site in the jawbone. After it integrates with the bone it carries a crown, bridge or denture. Planning keeps a safety margin from the inferior alveolar canal and the maxillary sinus.',
    'تُوضع غرسة بشكل الجذر من التيتانيوم أو الخزف في موضع مُحضَّر في عظم الفك. بعد التحامها بالعظم تحمل تاجاً أو جسراً أو طقماً. يحافظ التخطيط على هامش أمان من قناة العصب السنخي السفلي ومن الجيب الفكي.'
  ),
  patientSummary: b(
    'An implant is a small post that acts like the root of a missing tooth. It is placed in the jawbone and, once the bone has grown around it, a new tooth is fixed on top.',
    'الغرسة دعامة صغيرة تعمل مثل جذر السن المفقود. توضع في عظم الفك، وبعد أن ينمو العظم حولها يُثبَّت فوقها سن جديد.'
  ),
  indications: [
    b('Replacing one or more missing teeth', 'تعويض سن أو أكثر من الأسنان المفقودة'),
    b('Retaining a denture', 'تثبيت طقم الأسنان'),
  ],
  contraindications: [
    b('Not enough bone without prior grafting', 'عدم كفاية العظم دون تطعيم مسبق'),
    b('Uncontrolled systemic disease; caution with heavy smoking and some bone medicines', 'مرض جهازي غير مضبوط؛ والحذر مع التدخين الشديد وبعض أدوية العظام'),
  ],
  anatomy: [
    ...at(ZA, 'target', 'Mandible', 'Maxilla'),
    ...at(ZA, 'landmark', 'Lower first molar tooth', 'Lower second premolar', 'Upper first molar tooth'),
    ...at(ZA, 'at_risk', 'Inferior alveolar nerve', 'Mental nerve', 'Lingual nerve', 'Maxillary sinus'),
  ],
  instruments: ['dental_syringe', 'scalpel', 'periosteal_elevator', 'implant_motor', 'implant_drills', 'torque_wrench', 'dental_implant', 'needle_holder', 'sutures'],
  stages: [
    stage(
      'plan',
      b('Planning', 'التخطيط'),
      b('Measure the bone and locate structures to avoid.', 'قياس العظم وتحديد البُنى الواجب تجنبها.'),
      b('Clinical examination and imaging (often cone-beam CT) show bone height and width and the position of the inferior alveolar canal, mental foramen and maxillary sinus; implant size and position are planned with a safety margin.', 'يُظهر الفحص السريري والتصوير (غالباً التصوير المقطعي بالحزمة المخروطية) ارتفاع العظم وعرضه وموضع قناة العصب السنخي السفلي والثقبة الذقنية والجيب الفكي؛ ويُخطَّط مقاس الغرسة وموضعها مع هامش أمان.'),
      b('Scans show how much bone there is and where the nerves are, so the implant can be planned safely.', 'تُظهر الصور كمية العظم ومواضع الأعصاب لتخطيط الغرسة بأمان.'),
      ['Mandible', 'Inferior alveolar nerve', 'Mental nerve', 'Maxillary sinus'],
      []
    ),
    stage(
      'flap',
      b('Anaesthesia and access', 'التخدير والوصول'),
      b('Expose the bone at the implant site.', 'كشف العظم في موضع الغرسة.'),
      b('Under local anaesthesia, a gum and periosteum flap is raised (or a flapless technique used) to expose the ridge.', 'تحت التخدير الموضعي تُرفع شريحة من اللثة والسمحاق (أو تُستخدم تقنية دون شريحة) لكشف الحافة العظمية.'),
      b('The area is numbed and the gum is gently moved aside.', 'تُخدَّر المنطقة وتُزاح اللثة بلطف.'),
      ['Mandible', 'Lingual nerve'],
      ['dental_syringe', 'scalpel', 'periosteal_elevator']
    ),
    stage(
      'osteotomy',
      b('Prepare the site', 'تحضير الموضع'),
      b('Drill the implant bed to the planned depth.', 'حفر سرير الغرسة حتى العمق المخطط.'),
      b('Drills of increasing diameter are used at controlled speed with cooling irrigation; depth is checked repeatedly so the planned margin from the nerve canal or sinus is kept.', 'تُستخدم مثاقب بأقطار متزايدة بسرعة مضبوطة مع إرواء مُبرِّد؛ ويُفحص العمق مراراً للحفاظ على الهامش المخطط من قناة العصب أو الجيب.'),
      b('A small, precise hole is made in the bone, with water to keep it cool.', 'يُحفر ثقب صغير ودقيق في العظم مع الماء لتبريده.'),
      ['Mandible', 'Inferior alveolar nerve', 'Maxillary sinus'],
      ['implant_motor', 'implant_drills']
    ),
    stage(
      'insert',
      b('Insert the implant', 'إدخال الغرسة'),
      b('Seat the implant with good primary stability.', 'تثبيت الغرسة بثبات أولي جيد.'),
      b('The implant is threaded in to the planned depth and its insertion torque noted as a measure of primary stability.', 'تُدخل الغرسة بالبرم حتى العمق المخطط ويُسجَّل عزم الإدخال مقياساً للثبات الأولي.'),
      b('The implant is gently screwed into place.', 'تُثبَّت الغرسة في مكانها بلطف.'),
      ['Mandible'],
      ['torque_wrench', 'dental_implant']
    ),
    stage(
      'close',
      b('Close and heal', 'الإغلاق والالتئام'),
      b('Protect the implant while bone integrates.', 'حماية الغرسة أثناء التحامها بالعظم.'),
      b('A cover screw or healing abutment is placed and the flap sutured. The crown follows after integration; the timing of loading (immediate, early or conventional) depends on the case.', 'يوضع برغي غطاء أو دعامة التئام وتُخاط الشريحة. يأتي التاج بعد الالتحام؛ ويعتمد توقيت التحميل (فوري أو مبكر أو تقليدي) على الحالة.'),
      b('The gum is stitched and the bone is left to grow around the implant before the new tooth is added.', 'تُخاط اللثة ويُترك العظم لينمو حول الغرسة قبل إضافة السن الجديد.'),
      [],
      ['needle_holder', 'sutures']
    ),
  ],
  complications: [
    b('Swelling, bruising and discomfort for a few days', 'تورم وكدمات وانزعاج لبضعة أيام'),
    b('Infection', 'العدوى'),
    b('Nerve injury causing numbness of the lip or tongue (uncommon)', 'إصابة عصبية تسبب خدر الشفة أو اللسان (غير شائعة)'),
    b('Sinus involvement in the upper jaw', 'مشاركة الجيب الفكي في الفك العلوي'),
    b('Failure to integrate', 'عدم التحام الغرسة'),
  ],
  recovery: b(
    'Discomfort and swelling usually settle within days. Bone integration commonly takes a few months before the final tooth, though some cases are restored sooner. Recovery differs from person to person.',
    'يزول الانزعاج والتورم عادة خلال أيام. يستغرق التحام العظم غالباً بضعة أشهر قبل السن النهائي، وقد يُركَّب أبكر في بعض الحالات. يختلف التعافي من شخص لآخر.'
  ),
  related: ['tooth-extraction'],
  references: [
    {
      id: 'esposito-2013',
      title: 'Interventions for replacing missing teeth: different times for loading dental implants',
      source: 'Cochrane Database Syst Rev',
      year: 2013,
      pmid: '23543525',
      doi: '10.1002/14651858.CD003878.pub5',
      url: 'https://pubmed.ncbi.nlm.nih.gov/23543525/',
    },
  ],
};

export const TOOTH_EXTRACTION: ProcedureRecord = {
  id: 'tooth-extraction',
  version: 1,
  review: { status: 'draft' },
  name: b('Tooth extraction', 'قلع السن'),
  altNames: ['Simple extraction', 'Exodontia'],
  specialty: 'dental_maxillofacial',
  region: 'head',
  approaches: ['intraoral'],
  urgency: ['elective', 'emergency'],
  overview: b(
    'Removal of a tooth from its socket by loosening the periodontal attachment and delivering it with controlled forces. The stages below follow a simple (non-surgical) extraction.',
    'إزالة السن من سنخه بفك ارتباطه اللثوي وإخراجه بقوى مضبوطة. المراحل أدناه تتبع القلع البسيط (غير الجراحي).'
  ),
  patientSummary: b(
    'A tooth that cannot be saved is numbed, gently loosened and removed. The gap then heals over a few weeks.',
    'السن الذي لا يمكن إنقاذه يُخدَّر ويُخلخل بلطف ثم يُزال. بعدها يلتئم الفراغ خلال بضعة أسابيع.'
  ),
  indications: [
    b('Tooth that cannot be restored (extensive decay or fracture)', 'سن لا يمكن ترميمه (تسوس واسع أو كسر)'),
    b('Advanced periodontal disease', 'مرض لثوي متقدم'),
    b('Orthodontic or prosthetic reasons', 'أسباب تقويمية أو تعويضية'),
  ],
  contraindications: [b('Uncontrolled bleeding disorder or anticoagulation without a plan', 'اضطراب نزفي غير مضبوط أو مضادات تخثر دون خطة')],
  anatomy: [
    ...at(ZA, 'target', 'Lower first molar tooth', 'Upper first molar tooth', 'Periodontal ligament'),
    ...at(ZA, 'landmark', 'Mandible', 'Maxilla'),
    ...at(ZA, 'at_risk', 'Inferior alveolar nerve', 'Lingual nerve', 'Maxillary sinus'),
  ],
  instruments: ['dental_syringe', 'dental_elevator', 'extraction_forceps', 'surgical_curette', 'needle_holder', 'sutures'],
  stages: [
    stage(
      'anaesthesia',
      b('Assessment and anaesthesia', 'التقييم والتخدير'),
      b('Plan the extraction and make the tooth numb.', 'تخطيط القلع وتخدير السن.'),
      b('The tooth and roots are assessed (with a radiograph where needed). Lower molars are usually anaesthetised with an inferior alveolar nerve block, upper teeth by infiltration.', 'يُقيَّم السن وجذوره (مع صورة شعاعية عند الحاجة). تُخدَّر الأرحاء السفلية عادة بإحصار العصب السنخي السفلي، والأسنان العلوية بالارتشاح.'),
      b('The area is numbed so you feel pressure but not pain.', 'تُخدَّر المنطقة فتشعر بالضغط دون الألم.'),
      ['Inferior alveolar nerve', 'Lingual nerve', 'Mandible'],
      ['dental_syringe']
    ),
    stage(
      'luxate',
      b('Loosen', 'الخلخلة'),
      b('Break the periodontal attachment.', 'فك الارتباط اللثوي.'),
      b('An elevator is used to sever the periodontal ligament and expand the socket slightly.', 'تُستخدم الرافعة لقطع الرباط حول السن وتوسيع السنخ قليلاً.'),
      b('The tooth is gently loosened.', 'يُخلخل السن بلطف.'),
      ['Periodontal ligament', 'Lower first molar tooth'],
      ['dental_elevator']
    ),
    stage(
      'deliver',
      b('Remove the tooth', 'إخراج السن'),
      b('Deliver the tooth with controlled forces.', 'إخراج السن بقوى مضبوطة.'),
      b('Forceps grip the root below the crown and controlled movements expand the socket until the tooth is delivered; upper molar roots lie close to the maxillary sinus.', 'يمسك الملقط الجذر تحت التاج وتوسّع الحركات المضبوطة السنخ حتى يخرج السن؛ وجذور الأرحاء العلوية قريبة من الجيب الفكي.'),
      b('The tooth is lifted out.', 'يُرفع السن إلى الخارج.'),
      ['Lower first molar tooth', 'Upper first molar tooth', 'Maxillary sinus'],
      ['extraction_forceps']
    ),
    stage(
      'socket',
      b('Socket care', 'العناية بالسنخ'),
      b('Check the socket and control bleeding.', 'فحص السنخ والسيطرة على النزف.'),
      b('The tooth is checked to be complete, the socket inspected and compressed, and bleeding controlled with gauze pressure, with sutures if needed.', 'يُتحقق من اكتمال السن، ويُفحص السنخ ويُضغط، ويُسيطر على النزف بالضغط بالشاش، مع الخياطة عند الحاجة.'),
      b('You bite on gauze to help a clot form.', 'تعضّ على الشاش لمساعدة الجلطة على التكوّن.'),
      ['Mandible', 'Maxilla'],
      ['surgical_curette', 'needle_holder', 'sutures']
    ),
  ],
  complications: [
    b('Dry socket (alveolar osteitis)', 'السنخ الجاف (التهاب السنخ)'),
    b('Bleeding', 'النزف'),
    b('Infection', 'العدوى'),
    b('Root fracture', 'كسر الجذر'),
    b('Opening into the sinus after upper molar extraction', 'انفتاح على الجيب الفكي بعد قلع الأرحاء العلوية'),
    b('Nerve injury, mainly with lower third molars (uncommon)', 'إصابة عصبية، خاصة مع ضروس العقل السفلية (غير شائعة)'),
  ],
  recovery: b(
    'Soreness usually eases within a few days and the gum heals over a few weeks. Protecting the clot (no smoking, gentle rinsing after the first day) helps. Antibiotics are not routinely needed for simple extractions in healthy people. Recovery differs from person to person.',
    'يخف الألم عادة خلال أيام وتلتئم اللثة خلال بضعة أسابيع. تساعد حماية الجلطة (عدم التدخين، والمضمضة اللطيفة بعد اليوم الأول). لا يُحتاج إلى المضادات الحيوية روتينياً في القلع البسيط عند الأصحاء. يختلف التعافي من شخص لآخر.'
  ),
  related: ['dental-implant-placement'],
  references: [
    {
      id: 'lodi-2021',
      title: 'Antibiotics to prevent complications following tooth extractions',
      source: 'Cochrane Database Syst Rev',
      year: 2021,
      pmid: '33624847',
      doi: '10.1002/14651858.CD003811.pub3',
      url: 'https://pubmed.ncbi.nlm.nih.gov/33624847/',
    },
  ],
};
