// Orthopaedic starter procedures. Draft content: not yet reviewed by a clinician.
import type { ProcedureRecord, ScientificReference } from '../types';
import { at, b, stage, ZA } from './helpers';

const NICE_NG157: ScientificReference = {
  id: 'nice-ng157',
  title: 'Joint replacement (primary): hip, knee and shoulder (NICE guideline NG157)',
  source: 'National Institute for Health and Care Excellence',
  year: 2020,
  url: 'https://www.nice.org.uk/guidance/ng157',
};

export const TOTAL_KNEE_REPLACEMENT: ProcedureRecord = {
  id: 'total-knee-replacement',
  version: 1,
  review: { status: 'draft' },
  name: b('Total knee replacement', 'استبدال مفصل الركبة الكامل'),
  altNames: ['Total knee arthroplasty', 'TKA', 'TKR'],
  specialty: 'orthopaedic_surgery',
  region: 'lower_limb',
  approaches: ['open'],
  urgency: ['elective'],
  overview: b(
    'The worn joint surfaces of the femur and tibia (and sometimes the patella) are replaced with metal and plastic components, aligned to the limb’s axis and balanced so the knee is stable in flexion and extension.',
    'تُستبدل أسطح المفصل المتآكلة في عظمي الفخذ والظنبوب (والرضفة أحياناً) بمكوّنات معدنية وبلاستيكية، تُصفّ على محور الطرف وتُوازن لتكون الركبة ثابتة في الثني والمد.'
  ),
  patientSummary: b(
    'When the cartilage of the knee is worn away, bone rubs on bone and hurts. The damaged surfaces are capped with smooth metal and plastic parts so the knee can move with less pain.',
    'عندما يتآكل غضروف الركبة يحتك العظم بالعظم ويسبب الألم. تُغطّى الأسطح المتضررة بقطع ملساء من المعدن والبلاستيك لتتحرك الركبة بألم أقل.'
  ),
  indications: [
    b('Advanced knee osteoarthritis with pain and disability despite non-surgical treatment', 'خشونة الركبة المتقدمة مع ألم وعجز رغم العلاج غير الجراحي'),
    b('Inflammatory arthritis with joint destruction', 'التهاب المفاصل الالتهابي مع تخرّب المفصل'),
  ],
  contraindications: [
    b('Active infection in or near the knee', 'التهاب نشط في الركبة أو قربها'),
    b('Non-functioning extensor mechanism', 'جهاز باسط لا يعمل'),
  ],
  anatomy: [
    ...at(ZA, 'target', 'Femur', 'Tibia', 'Patella'),
    ...at('hra-knee', 'target', 'Articular cartilage of knee', 'Meniscus'),
    ...at(ZA, 'landmark', 'Fibula', 'Anterior cruciate ligament', 'Posterior cruciate ligament', 'Patellar ligament', 'Rectus femoris muscle'),
    ...at(ZA, 'at_risk', 'Superficial part of tibial collateral ligament', 'Fibular collateral ligament', 'Popliteal artery', 'Common fibular nerve'),
  ],
  instruments: ['tourniquet', 'scalpel', 'electrosurgery', 'hand_retractor', 'cutting_guides', 'oscillating_saw', 'bone_cement', 'knee_prosthesis', 'needle_holder', 'sutures'],
  stages: [
    stage(
      'approach',
      b('Approach', 'المدخل'),
      b('Expose the knee joint.', 'كشف مفصل الركبة.'),
      b('Through an anterior midline incision, a medial parapatellar arthrotomy opens the joint and the patella is moved aside.', 'عبر شق أمامي في الخط الناصف، يُفتح المفصل بشق إنسي جانب الرضفة وتُزاح الرضفة جانباً.'),
      b('A cut down the front of the knee lets the surgeon reach the joint.', 'يتيح شق في مقدمة الركبة الوصول إلى المفصل.'),
      ['Patella', 'Rectus femoris muscle', 'Patellar ligament'],
      ['tourniquet', 'scalpel', 'electrosurgery', 'hand_retractor']
    ),
    stage(
      'prepare',
      b('Clear the joint', 'تنظيف المفصل'),
      b('Remove osteophytes and soft tissue that block the components.', 'إزالة النتوءات العظمية والأنسجة التي تعيق المكوّنات.'),
      b('Osteophytes and menisci are removed; the anterior cruciate ligament is removed, and the posterior cruciate kept or removed according to the implant design.', 'تُزال النتوءات العظمية والغضاريف الهلالية؛ ويُزال الرباط الصليبي الأمامي، ويُحتفظ بالخلفي أو يُزال بحسب تصميم المفصل.'),
      b('Worn and rough tissue is cleared from the joint.', 'تُزال الأنسجة المتآكلة والخشنة من المفصل.'),
      ['Meniscus', 'Anterior cruciate ligament', 'Posterior cruciate ligament'],
      ['scalpel', 'electrosurgery']
    ),
    stage(
      'cuts',
      b('Bone cuts', 'قطع العظم'),
      b('Shape the femur and tibia for the components.', 'تشكيل الفخذ والظنبوب لاستقبال المكوّنات.'),
      b('Guides set the distal femoral cut and the proximal tibial cut perpendicular to the mechanical axis, followed by the femoral anterior, posterior and chamfer cuts sized to the implant.', 'تحدد الأدلة قطع الفخذ البعيد وقطع الظنبوب القريب عمودياً على المحور الميكانيكي، ثم قطوع الفخذ الأمامي والخلفي والمائلة بحسب مقاس المفصل.'),
      b('Thin layers of worn bone are trimmed so the new parts fit exactly.', 'تُقصّ طبقات رقيقة من العظم المتآكل لتناسب القطع الجديدة تماماً.'),
      ['Femur', 'Tibia', 'Articular cartilage of knee', 'Popliteal artery'],
      ['cutting_guides', 'oscillating_saw']
    ),
    stage(
      'balance',
      b('Trial and balance', 'التجربة والموازنة'),
      b('Make the knee equally stable in flexion and extension.', 'جعل الركبة ثابتة بالتساوي في الثني والمد.'),
      b('Trial components are inserted and the flexion and extension gaps checked; soft tissues are released where needed so the collateral ligaments are balanced and the limb is aligned.', 'تُدخل مكوّنات تجريبية وتُفحص فجوتا الثني والمد؛ وتُحرَّر الأنسجة الرخوة عند الحاجة لتتوازن الأربطة الجانبية ويستقيم الطرف.'),
      b('Test parts are tried so the knee bends and straightens smoothly and feels steady.', 'تُجرَّب قطع اختبارية لتنثني الركبة وتستقيم بسلاسة وتكون ثابتة.'),
      ['Superficial part of tibial collateral ligament', 'Fibular collateral ligament', 'Common fibular nerve'],
      ['knee_prosthesis']
    ),
    stage(
      'implant',
      b('Final components and closure', 'المكوّنات النهائية والإغلاق'),
      b('Fix the final implant and close.', 'تثبيت المفصل النهائي والإغلاق.'),
      b('The final femoral and tibial components are fixed (commonly cemented), the polyethylene insert placed, the patella resurfaced if chosen, and the joint closed in layers.', 'تُثبَّت المكوّنات الفخذية والظنبوبية النهائية (غالباً بالإسمنت)، وتوضع الحشوة البلاستيكية، وتُكسى الرضفة إن تقرر ذلك، ثم يُغلق المفصل طبقة طبقة.'),
      b('The new knee parts are fixed in place and the wound is closed.', 'تُثبَّت أجزاء الركبة الجديدة ويُغلق الجرح.'),
      ['Femur', 'Tibia', 'Patella'],
      ['bone_cement', 'knee_prosthesis', 'needle_holder', 'sutures']
    ),
  ],
  complications: [
    b('Infection', 'العدوى'),
    b('Blood clots (deep vein thrombosis, pulmonary embolism)', 'الجلطات الدموية (خثار الأوردة العميقة، الانصمام الرئوي)'),
    b('Stiffness', 'التيبّس'),
    b('Persistent pain', 'ألم مستمر'),
    b('Loosening or wear over time', 'الارتخاء أو التآكل مع الوقت'),
    b('Nerve or blood vessel injury (rare)', 'إصابة عصب أو وعاء دموي (نادرة)'),
  ],
  recovery: b(
    'Walking with support usually starts within a day, with physiotherapy afterwards. Many daily activities return over about six to twelve weeks, and improvement can continue for up to a year. Recovery differs from person to person.',
    'يبدأ المشي بمساعدة عادة خلال يوم، يتبعه العلاج الطبيعي. تعود كثير من الأنشطة اليومية خلال ستة إلى اثني عشر أسبوعاً تقريباً، وقد يستمر التحسن حتى سنة. يختلف التعافي من شخص لآخر.'
  ),
  related: ['total-hip-replacement'],
  references: [NICE_NG157],
};

export const TOTAL_HIP_REPLACEMENT: ProcedureRecord = {
  id: 'total-hip-replacement',
  version: 1,
  review: { status: 'draft' },
  name: b('Total hip replacement', 'استبدال مفصل الورك الكامل'),
  altNames: ['Total hip arthroplasty', 'THA', 'THR'],
  specialty: 'orthopaedic_surgery',
  region: 'pelvis',
  approaches: ['open'],
  urgency: ['elective', 'emergency'],
  overview: b(
    'The femoral head and the acetabulum are replaced with a stem, head and cup. Several approaches are established (posterior, lateral, anterior); the stages below follow the posterior approach.',
    'يُستبدل رأس الفخذ والحُق بساق ورأس وكأس. هناك عدة مداخل معتمدة (خلفي، جانبي، أمامي)؛ والمراحل أدناه تتبع المدخل الخلفي.'
  ),
  patientSummary: b(
    'The hip is a ball-and-socket joint. When it is badly worn or broken, the ball and socket are replaced with artificial parts so you can walk with less pain.',
    'الورك مفصل كروي في تجويف. عندما يتآكل بشدة أو ينكسر، تُستبدل الكرة والتجويف بأجزاء صناعية لتمشي بألم أقل.'
  ),
  indications: [
    b('Advanced hip osteoarthritis with pain and disability despite non-surgical treatment', 'خشونة الورك المتقدمة مع ألم وعجز رغم العلاج غير الجراحي'),
    b('Displaced intracapsular hip fracture in selected patients', 'كسر عنق الفخذ داخل المحفظة المتبدّل عند مرضى مختارين'),
    b('Avascular necrosis of the femoral head with collapse', 'النخر اللاوعائي لرأس الفخذ مع انهياره'),
  ],
  contraindications: [b('Active infection', 'عدوى نشطة')],
  anatomy: [
    ...at(ZA, 'target', 'Hip bone', 'Femur', 'Acetabular labrum', 'Ligament of head of femur'),
    ...at(ZA, 'landmark', 'Gluteus maximus muscle', 'Gluteus medius muscle', 'Gluteus minimus muscle', 'Piriformis muscle', 'Obturator internus', 'Transverse part of iliofemoral ligament'),
    ...at(ZA, 'at_risk', 'Sciatic nerve', 'Femoral nerve', 'Femoral artery'),
  ],
  instruments: ['scalpel', 'electrosurgery', 'hand_retractor', 'oscillating_saw', 'acetabular_reamer', 'femoral_broach', 'bone_cement', 'hip_prosthesis', 'needle_holder', 'sutures'],
  stages: [
    stage(
      'approach',
      b('Posterior approach', 'المدخل الخلفي'),
      b('Reach the hip joint from behind.', 'الوصول إلى مفصل الورك من الخلف.'),
      b('With the patient on their side, gluteus maximus is split in line with its fibres, piriformis and the short external rotators are detached from the femur, and the capsule is opened, keeping the sciatic nerve protected.', 'والمريض على جانبه، تُفصل العضلة الألوية الكبرى باتجاه أليافها، وتُفصل الكمثرية والدوّارات الخارجية القصيرة عن الفخذ، وتُفتح المحفظة مع حماية العصب الوركي.'),
      b('A cut on the side of the hip lets the surgeon reach the joint.', 'يتيح شق في جانب الورك الوصول إلى المفصل.'),
      ['Gluteus maximus muscle', 'Piriformis muscle', 'Obturator internus', 'Sciatic nerve'],
      ['scalpel', 'electrosurgery', 'hand_retractor']
    ),
    stage(
      'neck',
      b('Dislocate and cut the neck', 'خلع المفصل وقطع العنق'),
      b('Remove the femoral head.', 'إزالة رأس الفخذ.'),
      b('The hip is dislocated and the femoral neck cut at the planned level.', 'يُخلع الورك ويُقطع عنق الفخذ عند المستوى المخطط.'),
      b('The worn ball at the top of the thigh bone is removed.', 'تُزال الكرة المتآكلة في أعلى عظم الفخذ.'),
      ['Femur', 'Ligament of head of femur'],
      ['oscillating_saw']
    ),
    stage(
      'cup',
      b('Prepare the socket', 'تحضير التجويف'),
      b('Seat the acetabular cup.', 'تثبيت كأس الحُق.'),
      b('The labrum and osteophytes are cleared, the acetabulum is reamed to bleeding bone, and the cup is inserted (press-fit or cemented) at the planned inclination and anteversion.', 'يُزال الشفا والنتوءات العظمية، ويُخرط الحُق حتى العظم النازف، ويُدخل الكأس (بالتثبيت المحكم أو بالإسمنت) بزاويتي الميل والانقلاب الأمامي المخططتين.'),
      b('The socket is smoothed and lined with a new cup.', 'يُصقل التجويف ويُبطَّن بكأس جديد.'),
      ['Hip bone', 'Acetabular labrum', 'Femoral nerve', 'Femoral artery'],
      ['acetabular_reamer', 'hip_prosthesis']
    ),
    stage(
      'stem',
      b('Prepare the femur', 'تحضير الفخذ'),
      b('Fit the stem and check stability and length.', 'تركيب الساق والتحقق من الثبات والطول.'),
      b('The femoral canal is broached to size, a trial stem and head are fitted, and stability, range of movement and leg length are checked.', 'تُشكَّل قناة الفخذ بالمبرد حسب المقاس، وتُركَّب ساق ورأس تجريبيان، ويُفحص الثبات ومدى الحركة وطول الساق.'),
      b('A metal stem is placed in the thigh bone and the new joint is tested.', 'توضع ساق معدنية في عظم الفخذ ويُختبر المفصل الجديد.'),
      ['Femur'],
      ['femoral_broach', 'hip_prosthesis']
    ),
    stage(
      'close',
      b('Final components and closure', 'المكوّنات النهائية والإغلاق'),
      b('Fix the final implant and repair the soft tissues.', 'تثبيت المفصل النهائي وإصلاح الأنسجة الرخوة.'),
      b('The final stem and head are placed, the hip reduced, and the capsule and short external rotators repaired before layered closure.', 'توضع الساق والرأس النهائيان، ويُعاد الورك إلى مكانه، وتُصلح المحفظة والدوّارات الخارجية القصيرة قبل الإغلاق الطبقي.'),
      b('The new hip is put together and the wound is closed.', 'يُركَّب الورك الجديد ويُغلق الجرح.'),
      ['Piriformis muscle', 'Gluteus maximus muscle'],
      ['bone_cement', 'hip_prosthesis', 'needle_holder', 'sutures']
    ),
  ],
  complications: [
    b('Dislocation', 'الخلع'),
    b('Infection', 'العدوى'),
    b('Blood clots', 'الجلطات الدموية'),
    b('Leg length difference', 'اختلاف طول الساقين'),
    b('Fracture around the implant', 'كسر حول المفصل الصناعي'),
    b('Nerve injury (rare)', 'إصابة عصبية (نادرة)'),
  ],
  recovery: b(
    'Walking with support usually starts within a day. Many people return to most daily activities over about six to twelve weeks, following the hip precautions they are given. Recovery differs from person to person.',
    'يبدأ المشي بمساعدة عادة خلال يوم. يعود كثيرون إلى معظم أنشطتهم اليومية خلال ستة إلى اثني عشر أسبوعاً تقريباً، مع اتباع احتياطات الورك المعطاة لهم. يختلف التعافي من شخص لآخر.'
  ),
  related: ['total-knee-replacement'],
  references: [NICE_NG157],
};
