// Ophthalmic starter procedure. Draft content: not yet reviewed by a clinician.
import type { ProcedureRecord } from '../types';
import { at, b, stage } from './helpers';

const EYE = 'hra-eyes';

export const CATARACT_SURGERY: ProcedureRecord = {
  id: 'cataract-surgery',
  version: 1,
  review: { status: 'draft' },
  name: b('Cataract surgery (phacoemulsification)', 'جراحة الساد (استحلاب العدسة)'),
  altNames: ['Phaco', 'Cataract extraction with intraocular lens'],
  specialty: 'ophthalmology',
  region: 'hra-eyes',
  approaches: ['microsurgical'],
  urgency: ['elective'],
  overview: b(
    'The clouded natural lens is broken up with ultrasound and removed through a small corneal incision, and a folded intraocular lens is placed in the lens capsule.',
    'تُفتَّت العدسة الطبيعية المعتمة بالموجات فوق الصوتية وتُزال عبر شق صغير في القرنية، وتوضع عدسة مطوية داخل محفظة العدسة.'
  ),
  patientSummary: b(
    'A cataract is clouding of the lens inside the eye, which makes vision blurry. The cloudy lens is removed and replaced with a clear artificial lens.',
    'الساد (الماء الأبيض) هو تعتّم العدسة داخل العين مما يجعل الرؤية ضبابية. تُزال العدسة المعتمة وتُستبدل بعدسة صناعية شفافة.'
  ),
  indications: [
    b('Cataract that limits daily activities', 'ساد يحدّ من الأنشطة اليومية'),
    b('Cataract affecting management of other eye disease', 'ساد يؤثر في علاج أمراض عينية أخرى'),
  ],
  contraindications: [b('Active infection of the eye or lids', 'عدوى نشطة في العين أو الجفنين')],
  anatomy: [
    ...at(EYE, 'target', 'Lens', 'Lens capsule'),
    ...at(EYE, 'landmark', 'Cornea', 'Iris', 'Pupil', 'Anterior chamber', 'Corneo scleral junction', 'Aqueous humor'),
    ...at(EYE, 'at_risk', 'Suspensory ligament of lens', 'Ciliary body', 'Retina'),
  ],
  instruments: ['lid_speculum', 'keratome', 'viscoelastic', 'capsulorhexis_forceps', 'phaco_handpiece', 'ia_handpiece', 'iol_injector', 'intraocular_lens'],
  stages: [
    stage(
      'prepare',
      b('Preparation', 'التحضير'),
      b('Anaesthetise and prepare the eye.', 'تخدير العين وتحضيرها.'),
      b('Topical or local anaesthesia is given, the eye cleaned with povidone-iodine and the lids held open with a speculum.', 'يُعطى تخدير موضعي سطحي أو حقني، وتُنظَّف العين باليود، ويُبقى الجفنان مفتوحين بالمبعد.'),
      b('The eye is numbed with drops or an injection, so you stay awake but comfortable.', 'تُخدَّر العين بالقطرات أو بحقنة، فتبقى مستيقظاً ومرتاحاً.'),
      [],
      ['lid_speculum']
    ),
    stage(
      'incision',
      b('Incisions', 'الشقوق'),
      b('Enter the anterior chamber.', 'الدخول إلى الحجرة الأمامية.'),
      b('A main clear-corneal incision and a side port are made near the limbus, and the anterior chamber is filled with viscoelastic to protect the corneal endothelium.', 'يُجرى شق قرني رئيسي وشق جانبي قرب الحافة القرنية الصلبوية، وتُملأ الحجرة الأمامية بالمادة اللزجة لحماية بطانة القرنية.'),
      b('Tiny openings are made at the edge of the clear front window of the eye.', 'تُجرى فتحات دقيقة عند حافة النافذة الشفافة الأمامية للعين.'),
      ['Cornea', 'Corneo scleral junction', 'Anterior chamber'],
      ['keratome', 'viscoelastic']
    ),
    stage(
      'capsulorhexis',
      b('Capsulorhexis', 'فتح المحفظة'),
      b('Open the front of the lens capsule in a smooth circle.', 'فتح مقدمة محفظة العدسة بدائرة ملساء.'),
      b('A continuous curvilinear opening is made in the anterior lens capsule, then fluid is injected to free the lens from the capsule (hydrodissection).', 'تُجرى فتحة دائرية متصلة في المحفظة الأمامية للعدسة، ثم يُحقن سائل لفصل العدسة عن المحفظة (التشريح المائي).'),
      b('A small round window is opened in the thin bag that holds the lens.', 'تُفتح نافذة دائرية صغيرة في الكيس الرقيق الذي يحمل العدسة.'),
      ['Lens capsule', 'Lens', 'Pupil'],
      ['capsulorhexis_forceps']
    ),
    stage(
      'phaco',
      b('Phacoemulsification', 'استحلاب العدسة'),
      b('Remove the lens nucleus.', 'إزالة نواة العدسة.'),
      b('The ultrasound handpiece breaks up the nucleus and aspirates it, working within the capsular bag; the remaining cortex is then removed with irrigation-aspiration.', 'تُفتِّت قبضة الموجات فوق الصوتية النواة وتشفطها داخل الكيس المحفظي؛ ثم تُزال بقايا القشرة بالإرواء والشفط.'),
      b('The cloudy lens is gently broken into tiny pieces and removed.', 'تُفتَّت العدسة المعتمة بلطف إلى قطع صغيرة وتُزال.'),
      ['Lens', 'Lens capsule', 'Suspensory ligament of lens'],
      ['phaco_handpiece', 'ia_handpiece']
    ),
    stage(
      'iol',
      b('Lens implant and closure', 'زرع العدسة والإغلاق'),
      b('Place the intraocular lens and seal the eye.', 'وضع العدسة داخل العين وإحكام إغلاقها.'),
      b('The folded intraocular lens is injected into the capsular bag and unfolds; viscoelastic is removed and the incisions are sealed, usually without stitches, often with an intracameral antibiotic.', 'تُحقن العدسة المطوية داخل الكيس المحفظي فتنبسط؛ وتُزال المادة اللزجة وتُغلق الشقوق عادة دون غرز، وغالباً مع مضاد حيوي داخل الحجرة.'),
      b('A clear new lens is slipped in and unfolds in place. The openings usually seal on their own.', 'تُدخل عدسة جديدة شفافة فتنبسط في مكانها، وتنغلق الفتحات عادة من تلقاء نفسها.'),
      ['Lens capsule', 'Iris', 'Cornea'],
      ['iol_injector', 'intraocular_lens', 'ia_handpiece']
    ),
  ],
  complications: [
    b('Posterior capsule rupture', 'تمزق المحفظة الخلفية'),
    b('Raised eye pressure', 'ارتفاع ضغط العين'),
    b('Swelling at the centre of the retina (cystoid macular oedema)', 'تورم مركز الشبكية (وذمة البقعة الكيسية)'),
    b('Infection inside the eye (endophthalmitis, rare)', 'عدوى داخل العين (التهاب باطن العين، نادر)'),
    b('Retinal detachment (rare)', 'انفصال الشبكية (نادر)'),
    b('Later clouding of the capsule, treatable with laser', 'تعتّم المحفظة لاحقاً، ويُعالج بالليزر'),
  ],
  recovery: b(
    'Vision often improves within days. Eye drops are used for a few weeks, and glasses are usually updated a few weeks later. Recovery differs from person to person.',
    'تتحسن الرؤية غالباً خلال أيام. تُستخدم القطرات لبضعة أسابيع، وتُحدَّث النظارة عادة بعد بضعة أسابيع. يختلف التعافي من شخص لآخر.'
  ),
  related: [],
  references: [
    {
      id: 'miller-2022',
      title: 'Cataract in the Adult Eye Preferred Practice Pattern',
      source: 'Ophthalmology',
      year: 2022,
      pmid: '34780842',
      doi: '10.1016/j.ophtha.2021.10.006',
      url: 'https://pubmed.ncbi.nlm.nih.gov/34780842/',
    },
    {
      id: 'nice-ng77',
      title: 'Cataracts in adults: management (NICE guideline NG77)',
      source: 'National Institute for Health and Care Excellence',
      year: 2017,
      url: 'https://www.nice.org.uk/guidance/ng77',
    },
  ],
};
