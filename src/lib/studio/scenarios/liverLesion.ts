// Illustrative liver lesion and anatomic segmentectomy 6. Draft content: not yet reviewed
// by a clinician. The lesion is a made-up teaching object, never a patient finding.

import type { LesionScenario } from '../scenario';
import { b } from '../procedures/helpers';

const VESSELS = [
  'Hepatic portal vein',
  'Hepatic veins',
  'Proper hepatic artery',
  'Common hepatic artery',
  'Inferior vena cava (abdominal part)',
];

export const LIVER_SEGMENT_6_LESION: LesionScenario = {
  id: 'liver-lesion-segment-6',
  version: 1,
  review: { status: 'draft' },
  name: b('Liver lesion in segment 6 (illustrative)', 'آفة في القطعة 6 من الكبد (توضيحية)'),
  summary: b(
    'An illustrative lesion in segment 6 of the liver and an educational anatomic segmentectomy. Generic anatomy, not a patient’s tumour, and not a plan for any operation.',
    'آفة توضيحية في القطعة 6 من الكبد واستئصال تشريحي تعليمي لهذه القطعة. تشريح عام، وليس ورم مريض، ولا خطة لأي عملية.'
  ),
  region: 'abdomen',
  organ: 'Liver',
  segments: [
    { name: 'Posterior segment of liver (I)', couinaud: '1', colour: '#8f6bd1' },
    { name: 'Left posterior lateral segment of liver (II)', couinaud: '2', colour: '#3b82c4' },
    { name: 'Left anterior lateral segment of liver (III)', couinaud: '3', colour: '#2fa79a' },
    { name: 'Left medial segment of liver (IV)', couinaud: '4', colour: '#6aa84f' },
    { name: 'Anterior medial segment of liver (V)', couinaud: '5', colour: '#d9a441' },
    { name: 'Anterior lateral segment of liver (VI)', couinaud: '6', colour: '#c8553d' },
    { name: 'Posterior lateral segment of liver (VII)', couinaud: '7', colour: '#d16ba5' },
    { name: 'Posterior medial segment of liver (VIII)', couinaud: '8', colour: '#9aa63a' },
  ],
  host: 'Anterior lateral segment of liver (VI)',
  stages: [
    {
      id: 'orientation',
      title: b('Anatomical orientation', 'التوجّه التشريحي'),
      explanation: b(
        'The liver is made see-through to show an illustrative lesion inside segment 6, with the large vessels next to it: the portal vein, the hepatic veins, the hepatic arteries and the inferior vena cava.',
        'يصبح الكبد شفافاً لإظهار آفة توضيحية داخل القطعة 6، مع الأوعية الكبيرة المجاورة: الوريد البابي والأوردة الكبدية والشرايين الكبدية والوريد الأجوف السفلي.'
      ),
      patient: b(
        'This shows where the liver sits, a made-up example of a growth inside it, and the main blood vessels nearby.',
        'يُظهر هذا مكان الكبد، ومثالاً مصطنعاً لنموّ داخله، والأوعية الدموية الرئيسية القريبة.'
      ),
      solid: VESSELS,
      frame: 'region',
      keys: [{ at: 0.6, pose: { wall: 0.04, context: 0.2, liver: 0.45, lesion: 1 } }],
      seconds: 6,
      notShown: [b('The nerves at the liver hilum (hepatic plexus) are not in the model.', 'أعصاب سرّة الكبد (الضفيرة الكبدية) غير موجودة في النموذج.')],
    },
    {
      id: 'exposure',
      title: b('Surface exposure', 'كشف الطبقات السطحية'),
      explanation: b(
        'The body wall is shown whole, then its layers fade one after another, skin first, then the fasciae, then the muscles, to reveal the organs beneath. This is an illustrative opening, not a surgical incision.',
        'يظهر جدار الجسم كاملاً، ثم تتلاشى طبقاته واحدة بعد أخرى، الجلد أولاً ثم اللفافات ثم العضلات، لتظهر الأعضاء تحتها. هذا فتح توضيحي، وليس شقاً جراحياً.'
      ),
      patient: b('The layers of the tummy wall are peeled back one by one, as a picture, to see inside.', 'تُزاح طبقات جدار البطن واحدة تلو الأخرى، كصورة توضيحية، لرؤية ما في الداخل.'),
      solid: [],
      frame: 'region',
      keys: [
        { at: 0.2, pose: { wall: 1, context: 1, liver: 1, lesion: 0 } },
        { at: 1, pose: { wall: 0 } },
      ],
      seconds: 7,
      notShown: [b('No incision is cut into the model; the layers fade instead.', 'لا يُشقّ النموذج؛ تتلاشى الطبقات بدلاً من ذلك.')],
    },
    {
      id: 'deep',
      title: b('Deep anatomical exploration', 'الاستكشاف التشريحي العميق'),
      explanation: b(
        'With the wall removed, the liver is shown with its neighbours: the diaphragm above it, the gallbladder, stomach, duodenum and transverse colon below, and the kidney with its suprarenal gland behind.',
        'بعد إزالة الجدار يظهر الكبد مع جيرانه: الحجاب الحاجز فوقه، والمرارة والمعدة والاثنا عشر والقولون المستعرض تحته، والكلية مع الغدة الكظرية خلفه.'
      ),
      patient: b('The liver and the organs around it.', 'الكبد والأعضاء المحيطة به.'),
      solid: ['Diaphragm', 'Gallbladder', 'Stomach', 'Duodenum', 'Transverse colon', 'Kidney', 'Suprarenal gland'],
      frame: 'liver',
      keys: [{ at: 0.6, pose: { context: 0.15 } }],
      seconds: 7,
      notShown: [],
    },
    {
      id: 'organ',
      title: b('Organ exposure: the segments', 'كشف العضو: القطع'),
      explanation: b(
        'The liver is divided into eight Couinaud segments. Each has its own branch of the portal vein, hepatic artery and bile duct; the hepatic veins run along the borders between segments. The colours only tell the segments apart.',
        'ينقسم الكبد إلى ثماني قطع حسب كوينو. لكل قطعة فرعها الخاص من الوريد البابي والشريان الكبدي والقناة الصفراوية، وتجري الأوردة الكبدية على الحدود بين القطع. الألوان للتمييز بين القطع فقط.'
      ),
      patient: b('The liver is made of eight parts, each with its own blood supply. Each part is shown in a different colour.', 'يتكوّن الكبد من ثمانية أجزاء لكل منها تروية دموية خاصة. يظهر كل جزء بلون مختلف.'),
      solid: VESSELS,
      frame: 'liver',
      keys: [{ at: 0.7, pose: { segments: 1, context: 0.08 } }],
      seconds: 8,
      notShown: [b('Tissue retraction is not shown: the organ models cannot be deformed.', 'لا يُعرض سحب الأنسجة: لا يمكن تشويه نماذج الأعضاء.')],
    },
    {
      id: 'lesion',
      title: b('Lesion exploration', 'استكشاف الآفة'),
      explanation: b(
        'Segment 6 stays and the other segments fade. A cutting plane moves through segment 6 to show the lesion inside the liver tissue. Its shape and size are illustrative and say nothing about a tumour type, its margins or invasion.',
        'تبقى القطعة 6 وتتلاشى القطع الأخرى. يتحرك مستوى قطع عبر القطعة 6 ليُظهر الآفة داخل نسيج الكبد. شكلها وحجمها توضيحيان ولا يدلّان على نوع ورم أو حوافه أو انتشاره.'
      ),
      patient: b('A slice through this part of the liver shows the example growth inside it.', 'شريحة عبر هذا الجزء من الكبد تُظهر النموّ المثال داخله.'),
      solid: ['Hepatic portal vein', 'Hepatic veins'],
      frame: 'host',
      keys: [
        { at: 0.35, pose: { others: 0.15, lesion: 1 } },
        { at: 1, pose: { slice: 1 } },
      ],
      seconds: 8,
      notShown: [],
    },
    {
      id: 'resection',
      title: b('Educational resection', 'الاستئصال التعليمي'),
      explanation: b(
        'An anatomic segmentectomy removes the whole territory of the segment’s portal branch. Here segment 6 with the lesion is lifted away from the liver as the specimen.',
        'الاستئصال التشريحي للقطعة يزيل كامل المنطقة التي يغذيها فرعها البابي. هنا تُرفع القطعة 6 مع الآفة بعيداً عن الكبد كعيّنة.'
      ),
      patient: b('The part of the liver holding the example growth is taken out in one piece.', 'يُزال جزء الكبد الذي يحوي النموّ المثال قطعةً واحدة.'),
      solid: ['Hepatic portal vein', 'Hepatic veins'],
      frame: 'liver',
      keys: [
        { at: 0.2, pose: { slice: 0, others: 1 } },
        { at: 1, pose: { specimen: 1 } },
      ],
      seconds: 7,
      notShown: [
        b('Instruments and their movement are not shown: there are no instrument models yet.', 'لا تُعرض الأدوات وحركتها: لا توجد نماذج للأدوات بعد.'),
        b('Dividing the liver tissue and controlling its vessels are not animated.', 'لا يُحرَّك قطع نسيج الكبد ولا التحكم بأوعيته.'),
      ],
    },
    {
      id: 'inspection',
      title: b('Post-resection inspection', 'الفحص بعد الاستئصال'),
      explanation: b(
        'The specimen is taken away. The seven remaining segments stay, and the surfaces of the neighbouring segments that bordered segment 6 are now exposed.',
        'تُبعَد العيّنة. تبقى القطع السبع الأخرى، وتنكشف أسطح القطع المجاورة التي كانت تحدّ القطعة 6.'
      ),
      patient: b('The rest of the liver stays and keeps working.', 'يبقى باقي الكبد ويستمر في عمله.'),
      solid: VESSELS,
      frame: 'liver',
      keys: [{ at: 0.6, pose: { removed: 1 } }],
      seconds: 6,
      notShown: [],
    },
    {
      id: 'closure',
      title: b('Closure and recovery', 'الإغلاق والتعافي'),
      explanation: b(
        'The body wall layers return in reverse order. Recovery after liver resection depends on how much liver is removed, the liver’s condition and the person’s health; the surgical team gives the expected timeline.',
        'تعود طبقات جدار الجسم بترتيب معاكس. يعتمد التعافي بعد استئصال جزء من الكبد على مقدار ما أُزيل وحالة الكبد وصحة الشخص؛ ويحدد الفريق الجراحي المدة المتوقعة.'
      ),
      patient: b('The tummy wall is closed again. How long recovery takes is different for each person; your surgical team will explain it.', 'يُغلق جدار البطن مجدداً. تختلف مدة التعافي من شخص لآخر، وسيشرحها لك فريقك الجراحي.'),
      solid: [],
      frame: 'region',
      keys: [
        { at: 0.3, pose: { segments: 0, context: 1, liver: 1 } },
        { at: 1, pose: { wall: 1 } },
      ],
      seconds: 7,
      notShown: [b('Suturing and wound closure are not animated.', 'لا يُحرَّك الخياطة وإغلاق الجرح.')],
    },
  ],
  references: [
    {
      id: 'wakabayashi-2022',
      title: 'The Tokyo 2020 terminology of liver anatomy and resections: Updates of the Brisbane 2000 system',
      source: 'J Hepatobiliary Pancreat Sci',
      year: 2022,
      pmid: '34866349',
      url: 'https://pubmed.ncbi.nlm.nih.gov/34866349/',
    },
    {
      id: 'strasberg-2005',
      title: 'Nomenclature of hepatic anatomy and resections: a review of the Brisbane 2000 system',
      source: 'J Hepatobiliary Pancreat Surg',
      year: 2005,
      pmid: '16258801',
      doi: '10.1007/s00534-005-0999-7',
      url: 'https://pubmed.ncbi.nlm.nih.gov/16258801/',
    },
    {
      id: 'radiopaedia-couinaud',
      title: 'Couinaud classification of hepatic segments',
      source: 'Radiopaedia',
      year: 2026,
      url: 'https://radiopaedia.org/articles/couinaud-classification-of-hepatic-segments',
    },
  ],
};

export const SCENARIOS = [LIVER_SEGMENT_6_LESION];
export const SCENARIOS_BY_ID = new Map(SCENARIOS.map((s) => [s.id, s]));
