// Instrument registry. Records only for now: no instrument has a 3D model yet
// (models come in the instrument phase, each with its licence or marked as a
// LOGOS illustration). Manufacturer-neutral.

import type { InstrumentRecord } from './types';

const I = (id: string, en: string, ar: string, category: InstrumentRecord['category'], purposeEn: string, purposeAr: string): InstrumentRecord => ({
  id,
  name: { en, ar },
  category,
  purpose: { en: purposeEn, ar: purposeAr },
  model: null,
});

export const INSTRUMENTS: InstrumentRecord[] = [
  // General
  I('scalpel', 'Scalpel', 'المِشرط', 'general', 'Skin and tissue incision.', 'شقّ الجلد والأنسجة.'),
  I('dissecting_forceps', 'Dissecting forceps', 'ملقط التشريح', 'general', 'Holding tissue while dissecting or suturing.', 'إمساك النسيج أثناء التشريح أو الخياطة.'),
  I('surgical_scissors', 'Surgical scissors', 'المقص الجراحي', 'general', 'Cutting tissue and sutures.', 'قطع الأنسجة والخيوط.'),
  I('hand_retractor', 'Hand-held retractor', 'المِبعاد اليدوي', 'general', 'Holding wound edges apart for exposure.', 'إبعاد حواف الجرح لكشف الساحة.'),
  I('electrosurgery', 'Electrosurgical unit (diathermy)', 'جهاز الكي الكهربائي', 'general', 'Cutting and coagulation with electric current.', 'القطع والتخثير بالتيار الكهربائي.'),
  I('needle_holder', 'Needle holder', 'ماسك الإبرة', 'general', 'Holding the needle for suturing.', 'إمساك الإبرة للخياطة.'),
  I('sutures', 'Sutures', 'الخيوط الجراحية', 'general', 'Closing tissue layers and skin.', 'إغلاق طبقات النسيج والجلد.'),
  I('tourniquet', 'Pneumatic tourniquet', 'العاصبة الهوائية', 'orthopaedic', 'Limiting bleeding in limb surgery.', 'الحد من النزف في جراحة الأطراف.'),
  // Laparoscopic
  I('veress_needle', 'Veress needle', 'إبرة فيريس', 'laparoscopic', 'Creating the pneumoperitoneum before the first port.', 'نفخ البطن قبل إدخال المنفذ الأول.'),
  I('trocar', 'Trocar and port', 'المِبزل والمنفذ', 'laparoscopic', 'Access channel through the abdominal wall.', 'قناة دخول عبر جدار البطن.'),
  I('insufflator', 'CO2 insufflator', 'جهاز نفخ ثاني أكسيد الكربون', 'laparoscopic', 'Keeping the abdomen distended at a set pressure.', 'إبقاء البطن منتفخاً بضغط محدد.'),
  I('laparoscope', 'Laparoscope and camera', 'المنظار والكاميرا', 'laparoscopic', 'Lighting and viewing inside the abdomen.', 'الإضاءة والرؤية داخل البطن.'),
  I('lap_grasper', 'Laparoscopic grasper', 'الماسك المنظاري', 'laparoscopic', 'Holding and retracting organs.', 'إمساك الأعضاء وسحبها.'),
  I('maryland_dissector', 'Maryland dissector', 'مُشرِّح ماريلاند', 'laparoscopic', 'Fine blunt dissection.', 'التشريح الكليل الدقيق.'),
  I('hook_diathermy', 'Laparoscopic hook diathermy', 'خطاف الكي المنظاري', 'laparoscopic', 'Dissection with coagulation.', 'التشريح مع التخثير.'),
  I('clip_applier', 'Clip applier', 'مُطبِّق المشابك', 'laparoscopic', 'Placing clips on ducts and vessels.', 'وضع المشابك على القنوات والأوعية.'),
  I('lap_scissors', 'Laparoscopic scissors', 'المقص المنظاري', 'laparoscopic', 'Dividing clipped structures and tissue.', 'قطع البُنى المشبوكة والأنسجة.'),
  I('endoloop', 'Pre-tied ligature loop (endoloop)', 'العروة المعقودة مسبقاً', 'laparoscopic', 'Ligating a stump such as the appendix base.', 'ربط جذع مثل قاعدة الزائدة.'),
  I('suction_irrigation', 'Suction-irrigation', 'الشفط والإرواء', 'laparoscopic', 'Clearing blood and fluid.', 'إزالة الدم والسوائل.'),
  I('retrieval_bag', 'Specimen retrieval bag', 'كيس استخراج العيّنة', 'laparoscopic', 'Removing the specimen without contaminating the port site.', 'إخراج العيّنة دون تلويث موضع المنفذ.'),
  // Orthopaedic
  I('oscillating_saw', 'Oscillating saw', 'المنشار المتذبذب', 'orthopaedic', 'Precise bone cuts.', 'قطع العظم بدقة.'),
  I('cutting_guides', 'Cutting guides (jigs)', 'أدلة القطع', 'orthopaedic', 'Setting the angle and depth of bone cuts.', 'تحديد زاوية وعمق قطع العظم.'),
  I('acetabular_reamer', 'Acetabular reamer', 'مِخرطة الحُق', 'orthopaedic', 'Shaping the hip socket for the cup.', 'تشكيل تجويف الورك لاستقبال الكأس.'),
  I('femoral_broach', 'Femoral broach', 'مِبرد الفخذ', 'orthopaedic', 'Shaping the femoral canal for the stem.', 'تشكيل قناة الفخذ لاستقبال الساق.'),
  I('bone_cement', 'Bone cement system', 'نظام الإسمنت العظمي', 'orthopaedic', 'Fixing cemented components to bone.', 'تثبيت المكوّنات المُسمَّنة بالعظم.'),
  // Dental
  I('dental_syringe', 'Dental local anaesthetic syringe', 'محقنة التخدير الموضعي السنية', 'dental', 'Nerve block or infiltration anaesthesia.', 'تخدير بالإحصار العصبي أو بالارتشاح.'),
  I('dental_elevator', 'Dental elevator', 'رافعة الأسنان', 'dental', 'Loosening the tooth from its socket.', 'فكّ السن من سنخه.'),
  I('extraction_forceps', 'Extraction forceps', 'ملقط القلع', 'dental', 'Grasping and delivering the tooth.', 'إمساك السن وإخراجه.'),
  I('periosteal_elevator', 'Periosteal elevator', 'رافعة السمحاق', 'dental', 'Raising the gum and periosteum flap.', 'رفع شريحة اللثة والسمحاق.'),
  I('surgical_curette', 'Surgical curette', 'المِكشطة الجراحية', 'dental', 'Cleaning the socket.', 'تنظيف السنخ.'),
  I('implant_motor', 'Implant motor and handpiece', 'محرك الزرع والقبضة', 'dental', 'Drilling at controlled speed and torque with irrigation.', 'الحفر بسرعة وعزم مضبوطين مع الإرواء.'),
  I('implant_drills', 'Implant drill sequence', 'سلسلة مثاقب الزرع', 'dental', 'Widening the osteotomy step by step.', 'توسيع الحفرة العظمية خطوة بخطوة.'),
  I('torque_wrench', 'Implant driver and torque wrench', 'مفتاح العزم وأداة الإدخال', 'dental', 'Seating the implant and measuring insertion torque.', 'إدخال الغرسة وقياس عزم الإدخال.'),
  // Ophthalmic
  I('lid_speculum', 'Eyelid speculum', 'مُبعِد الجفن', 'ophthalmic', 'Keeping the eyelids open.', 'إبقاء الجفنين مفتوحين.'),
  I('keratome', 'Keratome', 'مِشرط القرنية', 'ophthalmic', 'Making the corneal incisions.', 'إجراء شقوق القرنية.'),
  I('viscoelastic', 'Ophthalmic viscosurgical device', 'المادة اللزجة المرنة', 'ophthalmic', 'Protecting the cornea and keeping the chamber formed.', 'حماية القرنية والحفاظ على شكل الحجرة.'),
  I('capsulorhexis_forceps', 'Capsulorhexis forceps or cystotome', 'ملقط فتح المحفظة', 'ophthalmic', 'Opening the front of the lens capsule.', 'فتح الجزء الأمامي من محفظة العدسة.'),
  I('phaco_handpiece', 'Phacoemulsification handpiece', 'قبضة استحلاب العدسة', 'ophthalmic', 'Breaking up and removing the lens with ultrasound.', 'تفتيت العدسة وإزالتها بالموجات فوق الصوتية.'),
  I('ia_handpiece', 'Irrigation-aspiration handpiece', 'قبضة الإرواء والشفط', 'ophthalmic', 'Removing the remaining lens cortex.', 'إزالة بقايا قشرة العدسة.'),
  I('iol_injector', 'Intraocular lens injector', 'حاقن العدسة داخل العين', 'ophthalmic', 'Folding the lens implant in through a small incision.', 'إدخال العدسة مطويّة عبر شق صغير.'),
  // Implants
  I('hernia_mesh', 'Hernia mesh', 'شبكة الفتق', 'implant', 'Reinforcing the weak abdominal wall.', 'تقوية جدار البطن الضعيف.'),
  I('knee_prosthesis', 'Knee prosthesis', 'مفصل الركبة الصناعي', 'implant', 'Femoral and tibial components with a plastic insert.', 'مكوّنان فخذي وظنبوبي مع حشوة بلاستيكية.'),
  I('hip_prosthesis', 'Hip prosthesis', 'مفصل الورك الصناعي', 'implant', 'Acetabular cup, femoral stem and head.', 'كأس الحُق وساق الفخذ والرأس.'),
  I('dental_implant', 'Dental implant', 'الغرسة السنية', 'implant', 'Root-form post that integrates with the jawbone.', 'دعامة بشكل الجذر تلتحم بعظم الفك.'),
  I('intraocular_lens', 'Intraocular lens', 'العدسة داخل العين', 'implant', 'Replaces the clouded natural lens.', 'تحلّ محلّ العدسة الطبيعية المعتمة.'),
];

export const INSTRUMENTS_BY_ID = new Map(INSTRUMENTS.map((i) => [i.id, i]));
