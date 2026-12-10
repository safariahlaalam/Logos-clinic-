'use client';

import React, { useMemo, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  Baby,
  BookOpen,
  Brain,
  Check,
  CheckCircle2,
  Copy,
  Droplets,
  Ear,
  FilePlus2,
  Flame,
  HeartHandshake,
  Info,
  ShieldAlert,
  Sparkles,
  Stethoscope,
  Thermometer,
} from 'lucide-react';

export type PediatricAgeStage = 'infant' | 'toddler' | 'school';
export type PediatricStudioTab =
  | 'organ_explorer'
  | 'milestones'
  | 'hydration_ors'
  | 'parent_card';

export type PediatricSystemId = 'ent_airway' | 'gi_hydration' | 'fever_immune';

interface PediatricHotspot {
  id: string;
  x: number;
  y: number;
  titleAr: string;
  titleEn: string;
  color: string;
  anatomyDifferenceAr: string;
  parentExplanationAr: string;
  homeCareTipsAr: string[];
  redFlagsAr: string[];
}

interface MilestoneAgeGroup {
  id: string;
  labelAr: string;
  ageMonths: number;
  grossMotor: string[];
  fineMotor: string[];
  language: string[];
  social: string[];
  redFlags: string[];
}

export interface PediatricVisualStudioProps {
  patientAgeYears: number;
  weightKg?: number;
  onAppendCounselingNote?: (noteText: string) => void;
}

const PEDIATRIC_SYSTEMS: Record<
  PediatricSystemId,
  {
    id: PediatricSystemId;
    titleAr: string;
    subtitleAr: string;
    hotspots: PediatricHotspot[];
  }
> = {
  ent_airway: {
    id: 'ent_airway',
    titleAr: 'الأذن والمجاري التنفسية عند الأطفال',
    subtitleAr: 'توضيح زاوية النفير السمعي، اللوزتين، واستخدام البخاخ مع القمع (Spacer)',
    hotspots: [
      {
        id: 'eustachian-tube',
        x: 118,
        y: 96,
        titleAr: 'النفير السمعي (Eustachian Tube)',
        titleEn: 'Horizontal Pediatric Eustachian Tube',
        color: '#0F766E',
        anatomyDifferenceAr:
          'عند الرضّع والأطفال الصغار يكون النفير السمعي أقصر وأكثر أفقية (زاوية 10° مقارنة بـ 45° عند البالغين)، مما يسهل انتقال السوائل من البلعوم الأنفي إلى الأذن الوسطى عند الرشح.',
        parentExplanationAr:
          'التهاب الأذن الوسطى شائع جداً بعد الزكام بسبب طبيعة قناة الأذن القصيرة لدى الطفل، ومعظم الحالات الفيروسية تتحسن خلال 48–72 ساعة بالمراقبة ومسكنات الألم دون الحاجة لمضاد حيوي فوري إلا عند توفر معايير محددة.',
        homeCareTipsAr: [
          'تنظيف الأنف بمحلول ملحي (Normal Saline) بانتظام لتخفيف الاحتقان.',
          'إعطاء مسكن الألم (باراسيتامول أو إيبوبروفين لمن هم فوق 6 أشهر) حسب الوزن.',
          'تجنب الرضاعة والطفل مستلقٍ تماماً على ظهره.',
        ],
        redFlagsAr: [
          'تورم أو احمرار خلف صيوان الأذن أو بروز الصيوان للأمام.',
          'حرارة مرتفعة مستمرة > 39°C لأكثر من 48 ساعة أو بكاء شديد غير قابل للتهدئة.',
          'خروج إفرازات قيحية أو مدمّاة من قناة الأذن.',
        ],
      },
      {
        id: 'tonsils-adenoids',
        x: 196,
        y: 122,
        titleAr: 'اللوزتان والناميات (Tonsils & Adenoids)',
        titleEn: 'Waldeyer Ring Lymphoid Tissue',
        color: '#0284C7',
        anatomyDifferenceAr:
          'تنشط الأنسجة اللمفاوية في البلعوم بين عمر 2 و6 سنوات كجزء طبيعي من بناء مناعة الطفل، وقد تتضخم مؤقتاً أثناء العدوى الفيروسية.',
        parentExplanationAr:
          'أكثر من 80% من التهابات الحلق عند الأطفال سببها فيروسي ولا تستجيب للمضادات الحيوية. يُستخدم المضاد الحيوي فقط عند الاشتباه القوي أو إثبات التهاب البلعوم بالمكورات العقدية (Strep Throat).',
        homeCareTipsAr: [
          'تقديم السوائل الدافئة أو الباردة المهدئة للحلق وتجنب الأطعمة الصلبة أو الحامضة.',
          'استخدام المسكنات المناسبة للوزن لتسهيل البلع ومنع الجفاف.',
        ],
        redFlagsAr: [
          'سيلان اللعاب المستمر مع صعوبة فتح الفم أو تغير الصوت (صوت مكتوم).',
          'صعوبة التنفس أو الشخير الشديد المصحوب بتوقف النفس أثناء النوم.',
        ],
      },
      {
        id: 'subglottic-larynx',
        x: 202,
        y: 174,
        titleAr: 'الحنجرة والمنطقة تحت المزمار (Subglottic Airway)',
        titleEn: 'Narrowest Pediatric Airway Segment',
        color: '#B45309',
        anatomyDifferenceAr:
          'تُعد المنطقة تحت المزمار أضيق جزء في مجرى التنفس عند الطفل؛ لذا فإن 1 ملم فقط من الوذمة الالتهابية يقلل مساحة مجرى الهواء بنسبة تزيد عن 60%.',
        parentExplanationAr:
          'عند حدوث التهاب الحنجرة الفيروسي (الخُناق / Croup) يظهر سعال نباحي مميز (يشبه صوت الفقمة) يزداد ليلاً وغالباً ما يتحسن بالتهدئة واستنشاق الهواء الرطب أو البارد.',
        homeCareTipsAr: [
          'الحفاظ على هدوء الطفل لأن البكاء يزيد من تضيق مجرى التنفس.',
          'تعريض الطفل لبخار الماء الدافئ في الحمام أو الهواء الليلي الرطب لمدة 10–15 دقيقة.',
        ],
        redFlagsAr: [
          'سماع صوت صفير شهيقي (Stridor) والطفل هادئ وفي وضع الراحة.',
          'تسحب الجلد بين الأضلاع أو فوق القص أثناء التنفس أو ازرقاق الشفاه.',
        ],
      },
      {
        id: 'bronchioles-spacer',
        x: 238,
        y: 238,
        titleAr: 'القصيبات الهوائية واستخدام القمع (Bronchioles & Spacer)',
        titleEn: 'Lower Airway & AeroChamber Delivery',
        color: '#067647',
        anatomyDifferenceAr:
          'القصيبات الهوائية الصغيرة عند الرضّع والأطفال حساسة للتشنج وتجمع المخاط، ولا يستطيع الطفل تنسيق الضغط على البخاخ مع الشهيق العميق بمفرده.',
        parentExplanationAr:
          'استخدام البخاخ عبر القمع (Spacer / AeroChamber) يعطي فعالية مساوية لجهاز التبخيرات (Nebulizer) في إيصال الدواء مباشرة إلى الرئتين وبآثار جانبية أقل.',
        homeCareTipsAr: [
          'رجّ البخاخ جيداً ثم تثبيته في القمع ووضع القناع بإحكام على أنف وفم الطفل.',
          'ترك الطفل يتنفس ببطء 5 إلى 6 أنفاس طبيعية بعد كل بخة.',
          'غسل الفم والوجه بالماء بعد استخدام بخاخات الكورتيزون الوقائية.',
        ],
        redFlagsAr: [
          'تسارع التنفس الشديد أو عدم القدرة على إكمال جملة قصيرة أو الرضاعة.',
          'عدم تحسن الأزيز بعد جرعة البخاخ الإسعافي.',
        ],
      },
    ],
  },

  gi_hydration: {
    id: 'gi_hydration',
    titleAr: 'الجهاز الهضمي وتوازن السوائل عند الأطفال',
    subtitleAr: 'توضيح القلس الفيزيولوجي، آلية امتصاص محلول الإماهة (ORS)، والإمساك الوظيفي',
    hotspots: [
      {
        id: 'infant-les',
        x: 204,
        y: 132,
        titleAr: 'المصرة المريئية السفلية والقلس الفيزيولوجي (Infant Reflux)',
        titleEn: 'Immature Lower Esophageal Sphincter',
        color: '#0F766E',
        anatomyDifferenceAr:
          'تكون العضلة العاصرة بين المريء والمعدة غير مكتملة النضج في الأشهر الأولى من الحياة مع قصر المريء البطني والاعتماد على الغذاء السائل.',
        parentExplanationAr:
          'الترجيع البسيط بعد الرضاعة لدى رضيع نشيط يكتسب الوزن بشكل طبيعي يُسمى «القلس الفيزيولوجي» وهو حالة حميدة تزول تلقائياً بين عمر 6 و12 شهراً ولا تحتاج لأدوية حموضة.',
        homeCareTipsAr: [
          'تجشئة الرضيع بلطف في منتصف الرضعة وبعد انتهائها.',
          'إبقاء الرضيع بوضعية شبه قائمة لمدة 20–30 دقيقة بعد الرضاعة.',
          'تجنب الإفراط في كمية الرضعة الواحدة وتقسيمها إلى رضعات أصغر.',
        ],
        redFlagsAr: [
          'قيء نافوري (قذفي بقوة) متكرر بعد كل رضعة في الأسابيع الأولى.',
          'قيء أخضر (صفراوي) أو مدمّى أو عدم زيادة الوزن.',
        ],
      },
      {
        id: 'small-intestine-ors',
        x: 196,
        y: 212,
        titleAr: 'الأمعاء الدقيقة وامتصاص محلول الإماهة (ORS Transport)',
        titleEn: 'Sodium-Glucose Co-Transport in Enterocytes',
        color: '#0284C7',
        anatomyDifferenceAr:
          'يمتلك الطفل مساحة سطح جسم أكبر ونسبة ماء أعلى (70–75% من الوزن)، مما يجعله أكثر عرضة للجفاف السريع أثناء الإسهال والقيء.',
        parentExplanationAr:
          'يحتوي محلول الإماهة الفموية (ORS) على نسبة دقيقة من الصوديوم والغلوكوز تفتح «مضخة الامتصاص» في جدار الأمعاء حتى أثناء الإسهال، فتعيد الماء والأملاح للجسم بسرعة وأمان.',
        homeCareTipsAr: [
          'إعطاء المحلول بكميات صغيرة ومتكررة (ملعقة صغيرة أو 5–10 مل بالسرنجة كل 3–5 دقائق) خاصة عند وجود قيء.',
          'الاستمرار بالرضاعة الطبيعية أو الحليب المعتاد وتقديم الغذاء الخفيف فور تحسن الشهية.',
          'تجنب المشروبات الغازية والعصائر المحلاة لأنها تزيد الإسهال الأسموزي.',
        ],
        redFlagsAr: [
          'جفاف اللسان والفم، انعدام الدموع عند البكاء، أو غور اليافوخ والعينين.',
          'انخفاض عدد الحفاضات المبللة (أقل من حفاضة كل 6 ساعات) أو الخمول الشديد.',
        ],
      },
      {
        id: 'colon-constipation',
        x: 242,
        y: 238,
        titleAr: 'القولون والإمساك الوظيفي (Functional Constipation)',
        titleEn: 'Pediatric Colonic Motility & Stool Holding',
        color: '#067647',
        anatomyDifferenceAr:
          'أكثر من 95% من حالات الإمساك عند الأطفال هي إمساك وظيفي ينجم غالباً عن حبس البراز بعد تجربة إخراج مؤلمة أو أثناء التدريب على الحمام.',
        parentExplanationAr:
          'تراكم البراز يوسّع المستقيم ويقلل الإحساس بالحاجة للإخراج؛ لذا يحتاج العلاج إلى تليين البراز لفترة كافية مع تدريب سلوكي منتظم دون توبيخ الطفل.',
        homeCareTipsAr: [
          'إجلاس الطفل على المرحاض لمدة 5 دقائق بعد الوجبات الرئيسية مع وضع مسند تحت القدمين.',
          'زيادة شرب الماء والألياف الطبيعية (الخوخ، الإجاص، الشوفان، الخضار).',
          'الالتزام بالملين الموصوف (مثل PEG / Macrogol) للمدة المحددة وعدم إيقافه فجأة.',
        ],
        redFlagsAr: [
          'تأخر خروج العقي (أول براز) لأكثر من 48 ساعة بعد الولادة.',
          'انتفاخ بطن شديد مع قيء أو براز شريطي رفيع جداً أو فقدان وزن.',
        ],
      },
    ],
  },

  fever_immune: {
    id: 'fever_immune',
    titleAr: 'تنظيم الحرارة والاستجابة المناعية عند الأطفال',
    subtitleAr: 'تصحيح المفاهيم الشائعة حول الحرارة (Fever Phobia) وخطة التعامل الآمن في المنزل',
    hotspots: [
      {
        id: 'hypothalamus-thermostat',
        x: 200,
        y: 66,
        titleAr: 'منظم الحرارة الدماغي (Hypothalamic Set-Point)',
        titleEn: 'Beneficial Febrile Immune Response',
        color: '#B45309',
        anatomyDifferenceAr:
          'يرفع مركز تنظيم الحرارة في الوطاء درجة حرارة الجسم استجابةً للعدوى لإبطاء تكاثر الفيروسات والبكتيريا وتنشيط خلايا المناعة.',
        parentExplanationAr:
          'الحرارة بحد ذاتها ليست مرضاً ولا تسبب تلفاً في الدماغ؛ الهدف من خافض الحرارة هو إراحة الطفل وتحسين نشاطه وقدرته على شرب السوائل وليس إجبار الرقم على العودة لـ 37.0°C.',
        homeCareTipsAr: [
          'قياس الحرارة بميزان رقمي (إبطي أو شرجي للرضع) وتوثيق القراءة والوقت.',
          'إلباس الطفل ملابس قطنية خفيفة وتهوية الغرفة بشكل معتدل.',
          'استخدام خافض حرارة واحد بالجرعة المحسوبة بالوزن، وتجنب الكمادات الباردة جداً أو الكحول.',
        ],
        redFlagsAr: [
          'أي حرارة ≥ 38.0°C عند رضيع عمره أقل من 3 أشهر (تستوجب تقييماً طبياً عاجلاً).',
          'طفح جلدي نقطي أحمر أو بنفسجي لا يختفي عند الضغط عليه بكأس زجاجي.',
          'تيبس الرقبة، صعوبة إيقاظ الطفل، أو اختلاج حراري مستمر لأكثر من 5 دقائق.',
        ],
      },
      {
        id: 'skin-peripheral-perfusion',
        x: 138,
        y: 185,
        titleAr: 'التروية المحيطية والطفح الفيروسي (Peripheral Perfusion & Rash)',
        titleEn: 'Vasodilation vs Mottling Assessment',
        color: '#0F766E',
        anatomyDifferenceAr:
          'تتغير تروية الجلد عند الأطفال بسرعة؛ برودة الأطراف أثناء صعود الحرارة طبيعية بسبب انقباض الأوعية، بينما التبقع الجلدي المستمر مع الخمول علامة إنذارية.',
        parentExplanationAr:
          'كثير من الفيروسات (مثل الوردية الطفلية Roseola) تسبب حرارة 3 أيام يليها طفح وردي خفيف يختفي عند الضغط عليه، وهو علامة شفاء ولا يحتاج لمضاد حيوي.',
        homeCareTipsAr: [
          'مراقبة نشاط الطفل ولعبه بين نوبات ارتفاع الحرارة؛ تحسن النشاط مؤشر مطمئن.',
          'إجراء اختبار الكأس الزجاجي لأي طفح جديد للتأكد من اختفائه عند الضغط.',
        ],
        redFlagsAr: [
          'بقاء الطفح واضحاً تحت الضغط الزجاجي (Non-blanching Rash).',
          'شحوب شديد أو برودة وتبقع في الجلد حتى بعد انخفاض الحرارة.',
        ],
      },
    ],
  },
};

const MILESTONE_GROUPS: MilestoneAgeGroup[] = [
  {
    id: '2m',
    labelAr: 'شهران (2m)',
    ageMonths: 2,
    grossMotor: ['يرفع رأسه وصدره قليلاً عند الاستلقاء على البطن', 'يحرك الذراعين والساقين بنشاط متناظر'],
    fineMotor: ['يفتح يديه جزئياً ويتتبع الأشياء بعينيه عبر خط المنتصف'],
    language: ['يصدر أصوات هديل ومناغاة بسيطة (Cooing)', 'يلتفت نحو الأصوات'],
    social: ['يبتسم ابتسامة اجتماعية واضحة عند التحدث معه', 'يهدأ عند حمله أو سماع صوت الأهل'],
    redFlags: ['عدم الاستجابة للأصوات العالية', 'عدم تتبع الأشياء المتحركة بالعينين', 'تيبس أو ارتخاء شديد في الأطراف'],
  },
  {
    id: '6m',
    labelAr: '6 أشهر (6m)',
    ageMonths: 6,
    grossMotor: ['يتقلب في الاتجاهين (من البطن للظهر وبالعكس)', 'يجلس مستنداً إلى يديه لفترة قصيرة'],
    fineMotor: ['يمد يده لالتقاط الألعاب وينقلها من يد لأخرى', 'يضع الأشياء في فمه لاستكشافها'],
    language: ['يصدر مقاطع صوتية متكررة (با-با، ما-ما)', 'يضحك بصوت عالٍ'],
    social: ['يتعرف على الوجوه المألوفة ويستمتع باللعب التفاعلي أمام المرآة'],
    redFlags: ['عدم التقلب في أي اتجاه', 'ضعف التحكم بالرأس عند سحبه للجلوس', 'عدم إصدار أصوات أو ابتسام'],
  },
  {
    id: '12m',
    labelAr: 'سنة واحدة (12m)',
    ageMonths: 12,
    grossMotor: ['يقف مستنداً إلى الأثاث ويمشي متمسكاً (Cruising)', 'قد يخطو خطواته الأولى بمفرده'],
    fineMotor: ['يلتقط الأشياء الصغيرة بالسبابة والإبهام (Pincer Grasp)', 'يضع مكعبات داخل كوب'],
    language: ['يقول «ماما» و«بابا» بمعنى محدد ويفهم كلمة «لا»', 'يلوّح بيده «باي-باي» ويشير بإصبعه'],
    social: ['يقلد الحركات البسيطة ويظهر قلق الغرباء بشكل طبيعي'],
    redFlags: ['عدم الزحف أو الوقوف مع الدعم', 'عدم الإشارة بالإصبع أو التلويح', 'فقدان أي مهارة كان قد اكتسبها سابقاً'],
  },
  {
    id: '18m',
    labelAr: '18 شهراً (18m)',
    ageMonths: 18,
    grossMotor: ['يمشي بمفرده بثبات ويسحب لعبة أثناء المشي', 'يصعد الدرج ممسكاً بيد شخص بالغ'],
    fineMotor: ['يشرب من الكوب ويمسك الملعقة', 'يشخبط بالقلم ويبني برجاً من 3 مكعبات'],
    language: ['يستخدم 10–25 كلمة مفردة واضحة', 'يشير إلى أجزاء الجسم الأساسية عند سؤاله'],
    social: ['يلعب لعباً تخيلياً بسيطاً (إطعام الدمية)', 'يشير لإظهار شيء مثير للاهتمام للأهل'],
    redFlags: ['عدم المشي المستقل بعمر 18 شهراً', 'عدم استخدام 6 كلمات على الأقل', 'غياب التواصل البصري أو اللعب التخيلي'],
  },
  {
    id: '24m',
    labelAr: 'سنتان (24m)',
    ageMonths: 24,
    grossMotor: ['يركض بثبات ويركل الكرة للأمام', 'يصعد وينزل الدرج خطوة خطوة'],
    fineMotor: ['يبني برجاً من 6 مكعبات ويقلب صفحات الكتاب صفحة بصفحة'],
    language: ['يكوّن جملاً من كلمتين («أريد ماء»، «ماما تعالي»)', 'ينفذ أوامر من خطوتين'],
    social: ['يلعب بجانب الأطفال الآخرين ويظهر استقلالية متزايدة'],
    redFlags: ['عدم تكوين جمل من كلمتين', 'عدم تقليد الكلمات أو الأفعال', 'عدم الثبات في المشي'],
  },
  {
    id: '36m',
    labelAr: '3 سنوات (3y)',
    ageMonths: 36,
    grossMotor: ['يصعد الدرج بتناوب القدمين ويقفز بكلتا القدمين', 'يركب دراجة ثلاثية العجلات'],
    fineMotor: ['يرسم دائرة ويمسك القلم بالأصابع', 'يرتدي بعض ملابسه بمفرده'],
    language: ['يتحدث بجمل من 3–4 كلمات ويفهمه الغرباء بنسبة 75%', 'يسأل «لماذا؟» و«أين؟»'],
    social: ['يلعب لعباً تعاونياً مع الأطفال ويشارك الأدوار'],
    redFlags: ['كلام غير واضح أو عدم القدرة على تكوين جمل قصيرة', 'صعوبة في التفاعل مع الأقران أو اللعب التخيلي'],
  },
];

export function PediatricVisualStudio({
  patientAgeYears,
  weightKg = 12,
  onAppendCounselingNote,
}: PediatricVisualStudioProps) {
  const initialStage: PediatricAgeStage =
    patientAgeYears < 1 ? 'infant' : patientAgeYears <= 5 ? 'toddler' : 'school';

  const initialMilestoneId =
    patientAgeYears < 0.4
      ? '2m'
      : patientAgeYears < 0.9
      ? '6m'
      : patientAgeYears < 1.4
      ? '12m'
      : patientAgeYears < 1.9
      ? '18m'
      : patientAgeYears < 2.8
      ? '24m'
      : '36m';

  const [ageStage, setAgeStage] = useState<PediatricAgeStage>(initialStage);
  const [activeTab, setActiveTab] = useState<PediatricStudioTab>('organ_explorer');
  const [activeSystem, setActiveSystem] = useState<PediatricSystemId>('ent_airway');
  const [selectedHotspotId, setSelectedHotspotId] = useState<string>('eustachian-tube');

  const [selectedMilestoneId, setSelectedMilestoneId] = useState<string>(initialMilestoneId);
  const [checkedMilestones, setCheckedMilestones] = useState<Record<string, boolean>>({});

  // Visual ORS & Hydration Calculator State
  const [dehydrationLevel, setDehydrationLevel] = useState<'plan_a' | 'plan_b' | 'plan_c'>(
    'plan_b'
  );
  const [counselingAttached, setCounselingAttached] = useState(false);
  const [copiedSummary, setCopiedSummary] = useState(false);

  const currentSystem = PEDIATRIC_SYSTEMS[activeSystem];
  const selectedHotspot =
    currentSystem.hotspots.find((h) => h.id === selectedHotspotId) ||
    currentSystem.hotspots[0];

  const currentMilestone =
    MILESTONE_GROUPS.find((m) => m.id === selectedMilestoneId) || MILESTONE_GROUPS[0];

  const safeWeight = weightKg && weightKg > 0 ? weightKg : 12;

  const orsCalculation = useMemo(() => {
    const planBTotalMl = Math.round(safeWeight * 75);
    const planBPer10MinMl = Math.max(5, Math.round(planBTotalMl / 24));
    const planBTeaspoonsPer10Min = Math.max(1, Math.round(planBPer10MinMl / 5));
    const planAPerStoolMl = patientAgeYears < 2 ? '50 – 100 مل' : '100 – 200 مل';

    return {
      planBTotalMl,
      planBPer10MinMl,
      planBTeaspoonsPer10Min,
      planAPerStoolMl,
    };
  }, [safeWeight, patientAgeYears]);

  const compiledParentSummary = useMemo(() => {
    const lines: string[] = [
      `• ملخص التثقيف الموجه للأهل (${selectedHotspot.titleAr}):`,
      `  - التوضيح: ${selectedHotspot.parentExplanationAr}`,
      `  - العناية المنزلية: ${selectedHotspot.homeCareTipsAr.join(' | ')}`,
      `  - علامات تستوجب المراجعة الفورية: ${selectedHotspot.redFlagsAr.join(' | ')}`,
    ];

    if (activeTab === 'hydration_ors' || activeSystem === 'gi_hydration') {
      lines.push(
        `  - خطة الإماهة الفموية (ORS) لوزن ${safeWeight} كغم: ${
          dehydrationLevel === 'plan_a'
            ? `إعطاء ${orsCalculation.planAPerStoolMl} بعد كل إسهال`
            : dehydrationLevel === 'plan_b'
            ? `إعطاء ${orsCalculation.planBTotalMl} مل خلال 4 ساعات (بمعدل ~${orsCalculation.planBPer10MinMl} مل / ${orsCalculation.planBTeaspoonsPer10Min} ملاعق صغيرة كل 10 دقائق)`
            : 'جفاف شديد — تحويل فوري للإماهة الوريدية'
        }`
      );
    }

    return lines.join('\n');
  }, [
    selectedHotspot,
    activeTab,
    activeSystem,
    safeWeight,
    dehydrationLevel,
    orsCalculation,
  ]);

  const handleSelectSystem = (sysId: PediatricSystemId) => {
    setActiveSystem(sysId);
    const firstSpot = PEDIATRIC_SYSTEMS[sysId].hotspots[0];
    if (firstSpot) {
      setSelectedHotspotId(firstSpot.id);
    }
  };

  const handleAttachToAdvice = () => {
    onAppendCounselingNote?.(compiledParentSummary);
    setCounselingAttached(true);
    setTimeout(() => setCounselingAttached(false), 2600);
  };

  const handleCopyParentSummary = () => {
    navigator.clipboard?.writeText(compiledParentSummary);
    setCopiedSummary(true);
    setTimeout(() => setCopiedSummary(false), 2000);
  };

  return (
    <div className="overflow-hidden rounded-2xl border border-[color-mix(in_srgb,var(--clinic-border-strong)_70%,transparent)] bg-[var(--clinic-card)] shadow-2xs">
      {/* Studio Header */}
      <div className="flex flex-wrap items-center justify-between gap-2.5 border-b border-[var(--clinic-border)] bg-[var(--clinic-subtle)] px-4 py-3">
        <div className="flex items-center gap-2.5">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[var(--clinic-accent-soft)] text-[var(--clinic-accent)]">
            <Baby className="h-5 w-5" />
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="text-xs font-extrabold text-[var(--clinic-ink)]">
                استوديو التثقيف البصري للأطفال والأهل (Pediatric Visual Education Studio)
              </h3>
              <span className="rounded-full bg-[var(--clinic-accent-soft)] px-2 py-0.5 text-[10px] font-bold text-[var(--clinic-accent)]">
                Interactive Parent Counseling
              </span>
            </div>
            <p className="text-[11px] text-[var(--clinic-secondary)]">
              تبسيط التشريح الوظيفي، التطور العصبي، وخطة الإماهة والحرارة للأهل أثناء المعاينة
            </p>
          </div>
        </div>

        {/* Pediatric Age Stage Switcher */}
        <div className="flex rounded-xl border border-[var(--clinic-border)] bg-[var(--clinic-card)] p-0.5 text-[11px]">
          {(
            [
              { id: 'infant', label: 'رضّع (0–12 شهر)' },
              { id: 'toddler', label: 'طفولة مبكرة (1–5 س)' },
              { id: 'school', label: 'مدرسة ومراهقة (6+ س)' },
            ] as { id: PediatricAgeStage; label: string }[]
          ).map((st) => (
            <button
              key={st.id}
              type="button"
              onClick={() => setAgeStage(st.id)}
              className={`rounded-lg px-2.5 py-1 font-bold transition ${
                ageStage === st.id
                  ? 'bg-[var(--clinic-accent)] text-white'
                  : 'text-[var(--clinic-secondary)] hover:bg-[var(--clinic-subtle)] hover:text-[var(--clinic-ink)]'
              }`}
            >
              {st.label}
            </button>
          ))}
        </div>
      </div>

      {/* Studio Navigation Sub-Tabs */}
      <div className="flex flex-wrap items-center gap-1.5 border-b border-[var(--clinic-border)] bg-[var(--clinic-card)] px-4 py-2">
        {[
          {
            id: 'organ_explorer' as PediatricStudioTab,
            label: '1. مستكشف الأعضاء والأمراض الشائعة',
            icon: Stethoscope,
          },
          {
            id: 'milestones' as PediatricStudioTab,
            label: '2. خريطة التطور العصبي والحركي',
            icon: Brain,
          },
          {
            id: 'hydration_ors' as PediatricStudioTab,
            label: '3. حاسبة الإماهة البصرية (ORS)',
            icon: Droplets,
          },
          {
            id: 'parent_card' as PediatricStudioTab,
            label: '4. بطاقة التثقيف الموجهة للأهل',
            icon: HeartHandshake,
          },
        ].map((tab) => {
          const Icon = tab.icon;
          const isActive = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-bold transition ${
                isActive
                  ? 'bg-[var(--clinic-accent-soft)] text-[var(--clinic-accent)] ring-1 ring-[color-mix(in_srgb,var(--clinic-accent)_30%,transparent)]'
                  : 'bg-[var(--clinic-subtle)] text-[var(--clinic-secondary)] hover:text-[var(--clinic-ink)]'
              }`}
            >
              <Icon className="h-3.5 w-3.5" />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {/* ====================================================================
          TAB 1: INTERACTIVE PEDIATRIC ORGAN & CONDITION EXPLORER
         ==================================================================== */}
      {activeTab === 'organ_explorer' && (
        <div className="p-4">
          {/* System Selector Pills */}
          <div className="mb-3 flex flex-wrap items-center gap-2">
            {(
              [
                {
                  id: 'ent_airway',
                  label: 'الأذن والتنفس والبلعوم (ENT & Airway)',
                  icon: Ear,
                },
                {
                  id: 'gi_hydration',
                  label: 'الجهاز الهضمي والإماهة (GI & Reflux)',
                  icon: Activity,
                },
                {
                  id: 'fever_immune',
                  label: 'الحرارة والمناعة والطفح (Fever & Rash)',
                  icon: Thermometer,
                },
              ] as { id: PediatricSystemId; label: string; icon: React.ElementType }[]
            ).map((sys) => {
              const Icon = sys.icon;
              const active = activeSystem === sys.id;
              return (
                <button
                  key={sys.id}
                  type="button"
                  onClick={() => handleSelectSystem(sys.id)}
                  className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-bold transition ${
                    active
                      ? 'border-[var(--clinic-accent)] bg-[var(--clinic-accent)] text-white'
                      : 'border-[var(--clinic-border)] bg-[var(--clinic-subtle)] text-[var(--clinic-ink)] hover:border-[var(--clinic-border-strong)]'
                  }`}
                >
                  <Icon className="h-3.5 w-3.5" />
                  <span>{sys.label}</span>
                </button>
              );
            })}
          </div>

          <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
            {/* Interactive Pediatric Vector Illustration Viewport */}
            <div className="relative flex flex-col items-center justify-between rounded-2xl border border-[var(--clinic-border)] bg-[var(--clinic-subtle)] p-3 lg:col-span-5">
              <div className="w-full text-right">
                <span className="text-[11px] font-extrabold text-[var(--clinic-ink)]">
                  {currentSystem.titleAr}
                </span>
                <p className="text-[10px] text-[var(--clinic-secondary)]">{currentSystem.subtitleAr}</p>
              </div>

              {/* Clean Medical Vector Silhouette with Interactive Hotspots */}
              <svg
                viewBox="0 0 400 310"
                className="my-2 h-[250px] w-full max-w-[340px] select-none"
                role="img"
                aria-label={currentSystem.titleAr}
              >
                {/* Soft Pediatric Body Silhouette */}
                <defs>
                  <radialGradient id="pedBodyGrad" cx="50%" cy="40%" r="60%">
                    <stop offset="0%" stopColor="#E6F4F1" />
                    <stop offset="100%" stopColor="#CBD5E1" stopOpacity="0.45" />
                  </radialGradient>
                </defs>

                {/* Head & Neck & Torso Outline */}
                <circle
                  cx="200"
                  cy="82"
                  r={ageStage === 'infant' ? 56 : ageStage === 'toddler' ? 50 : 45}
                  fill="url(#pedBodyGrad)"
                  stroke="#94A3B8"
                  strokeWidth="1.5"
                />
                {/* Ears */}
                <ellipse
                  cx={ageStage === 'infant' ? 142 : 148}
                  cy="86"
                  rx="8"
                  ry="14"
                  fill="#E2E8F0"
                  stroke="#94A3B8"
                  strokeWidth="1.2"
                />
                <ellipse
                  cx={ageStage === 'infant' ? 258 : 252}
                  cy="86"
                  rx="8"
                  ry="14"
                  fill="#E2E8F0"
                  stroke="#94A3B8"
                  strokeWidth="1.2"
                />

                {/* Torso */}
                <path
                  d="M148,142 Q200,134 252,142 L268,285 Q200,296 132,285 Z"
                  fill="url(#pedBodyGrad)"
                  stroke="#94A3B8"
                  strokeWidth="1.5"
                />

                {/* System-Specific Internal Medical Illustration */}
                {activeSystem === 'ent_airway' && (
                  <g>
                    {/* Eustachian Tube Illustration */}
                    <path
                      d="M118,96 Q155,102 192,115"
                      fill="none"
                      stroke="#0F766E"
                      strokeWidth="4"
                      strokeLinecap="round"
                    />
                    {/* Pharynx & Trachea */}
                    <path
                      d="M200,108 L200,198"
                      fill="none"
                      stroke="#0284C7"
                      strokeWidth="11"
                      strokeLinecap="round"
                      opacity="0.7"
                    />
                    {/* Left & Right Lungs */}
                    <path
                      d="M194,196 Q152,202 148,255 Q172,268 194,252 Z"
                      fill="#BAE6FD"
                      stroke="#0284C7"
                      strokeWidth="1.5"
                    />
                    <path
                      d="M206,196 Q248,202 252,255 Q228,268 206,252 Z"
                      fill="#BAE6FD"
                      stroke="#0284C7"
                      strokeWidth="1.5"
                    />
                    {/* Bronchioles */}
                    <path
                      d="M200,196 L172,232 M200,196 L228,232 M228,232 L242,248 M228,232 L218,250"
                      fill="none"
                      stroke="#067647"
                      strokeWidth="2.5"
                      strokeLinecap="round"
                    />
                  </g>
                )}

                {activeSystem === 'gi_hydration' && (
                  <g>
                    {/* Esophagus */}
                    <path
                      d="M200,112 L200,145"
                      fill="none"
                      stroke="#0F766E"
                      strokeWidth="7"
                      strokeLinecap="round"
                    />
                    {/* Stomach */}
                    <path
                      d="M198,144 Q236,144 234,176 Q230,198 194,192 Q180,188 188,164 Z"
                      fill="#FDE68A"
                      stroke="#D97706"
                      strokeWidth="1.8"
                    />
                    {/* Colon Frame */}
                    <path
                      d="M162,256 L162,208 Q200,200 238,208 L238,258 Q215,270 198,274"
                      fill="none"
                      stroke="#067647"
                      strokeWidth="11"
                      strokeLinecap="round"
                      opacity="0.65"
                    />
                    {/* Small Intestine Coils */}
                    <path
                      d="M178,218 Q200,212 222,218 Q200,228 178,234 Q200,242 222,246 Q200,254 182,256"
                      fill="none"
                      stroke="#0284C7"
                      strokeWidth="6"
                      strokeLinecap="round"
                    />
                  </g>
                )}

                {activeSystem === 'fever_immune' && (
                  <g>
                    {/* Hypothalamus Glow */}
                    <circle cx="200" cy="66" r="16" fill="#FEF3C7" stroke="#D97706" strokeWidth="2" />
                    {/* Thermometer Visual Gauge */}
                    <rect
                      x="306"
                      y="64"
                      width="18"
                      height="155"
                      rx="9"
                      fill="#FFFFFF"
                      stroke="#94A3B8"
                      strokeWidth="1.5"
                    />
                    <rect x="311" y="102" width="8" height="112" rx="4" fill="#F59E0B" />
                    <circle cx="315" cy="218" r="14" fill="#B45309" />
                    <text x="298" y="84" textAnchor="end" fontSize="10" fill="#B42318" fontWeight="bold">
                      40°C
                    </text>
                    <text x="298" y="128" textAnchor="end" fontSize="10" fill="#B45309" fontWeight="bold">
                      38.5°C
                    </text>
                    <text x="298" y="176" textAnchor="end" fontSize="10" fill="#067647" fontWeight="bold">
                      37.0°C
                    </text>
                  </g>
                )}

                {/* Interactive Clickable Hotspots */}
                {currentSystem.hotspots.map((spot, index) => {
                  const isSelected = spot.id === selectedHotspot.id;
                  return (
                    <g
                      key={spot.id}
                      onClick={() => setSelectedHotspotId(spot.id)}
                      className="cursor-pointer"
                    >
                      {isSelected && (
                        <circle
                          cx={spot.x}
                          cy={spot.y}
                          r="20"
                          fill={spot.color}
                          opacity="0.22"
                        />
                      )}
                      <circle
                        cx={spot.x}
                        cy={spot.y}
                        r={isSelected ? 13 : 10.5}
                        fill={spot.color}
                        stroke="#FFFFFF"
                        strokeWidth="2.5"
                      />
                      <text
                        x={spot.x}
                        y={spot.y + 3.5}
                        textAnchor="middle"
                        fontSize="10"
                        fontWeight="bold"
                        fill="#FFFFFF"
                      >
                        {index + 1}
                      </text>
                    </g>
                  );
                })}
              </svg>

              {/* Hotspot Quick Pills */}
              <div className="flex w-full flex-wrap justify-center gap-1.5 pt-1">
                {currentSystem.hotspots.map((spot, index) => (
                  <button
                    key={spot.id}
                    type="button"
                    onClick={() => setSelectedHotspotId(spot.id)}
                    className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-[11px] font-bold transition ${
                      spot.id === selectedHotspot.id
                        ? 'bg-[var(--clinic-accent)] text-white shadow-2xs'
                        : 'bg-[var(--clinic-card)] text-[var(--clinic-ink)] ring-1 ring-slate-200 hover:bg-[var(--clinic-accent-soft)]'
                    }`}
                  >
                    <span className="font-black">{index + 1}.</span>
                    <span>{spot.titleAr.split('(')[0].trim()}</span>
                  </button>
                ))}
              </div>
            </div>

            {/* Parent-Friendly Explanation & Red Flags Card */}
            <div className="flex flex-col justify-between space-y-3 rounded-2xl border border-[var(--clinic-border)] bg-[var(--clinic-card)] p-4 lg:col-span-7">
              <div className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--clinic-border)] pb-2">
                  <div>
                    <h4 className="text-sm font-extrabold text-[var(--clinic-ink)]">
                      {selectedHotspot.titleAr}
                    </h4>
                    <span className="text-[11px] text-[var(--clinic-secondary)]" dir="ltr">
                      {selectedHotspot.titleEn}
                    </span>
                  </div>
                  <span className="rounded-lg bg-[var(--clinic-accent-soft)] px-2.5 py-1 text-[10px] font-bold text-[var(--clinic-accent)]">
                    مادة تثقيف للأهل
                  </span>
                </div>

                {/* Pediatric Anatomical Difference */}
                <div className="rounded-xl border border-[color-mix(in_srgb,var(--clinic-border-strong)_50%,transparent)] bg-[var(--clinic-subtle)] p-3">
                  <div className="mb-1 flex items-center gap-1.5 text-[11px] font-extrabold text-[var(--clinic-accent)]">
                    <Info className="h-3.5 w-3.5" />
                    <span>لماذا يختلف هذا العضو عند الأطفال؟</span>
                  </div>
                  <p className="text-xs leading-relaxed text-[var(--clinic-ink)]">
                    {selectedHotspot.anatomyDifferenceAr}
                  </p>
                </div>

                {/* Simplified Parent Explanation */}
                <div>
                  <div className="mb-1 flex items-center gap-1.5 text-[11px] font-extrabold text-[var(--clinic-ink)]">
                    <BookOpen className="h-3.5 w-3.5 text-[var(--clinic-accent)]" />
                    <span>الشرح المبسط للأهل:</span>
                  </div>
                  <p className="text-xs leading-relaxed text-[var(--clinic-secondary)]">
                    {selectedHotspot.parentExplanationAr}
                  </p>
                </div>

                {/* Home Care & Red Flags 2-Column */}
                <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                  <div className="rounded-xl border border-emerald-200/70 bg-emerald-50/50 p-3">
                    <div className="mb-1.5 flex items-center gap-1.5 text-[11px] font-extrabold text-[var(--alert-success)]">
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      <span>إرشادات العناية المنزلية:</span>
                    </div>
                    <ul className="space-y-1 text-[11px] leading-relaxed text-[var(--clinic-ink)]">
                      {selectedHotspot.homeCareTipsAr.map((tip, i) => (
                        <li key={i}>• {tip}</li>
                      ))}
                    </ul>
                  </div>

                  <div className="rounded-xl border border-rose-200/80 bg-rose-50/60 p-3">
                    <div className="mb-1.5 flex items-center gap-1.5 text-[11px] font-extrabold text-[var(--alert-critical)]">
                      <ShieldAlert className="h-3.5 w-3.5" />
                      <span>علامات الخطر (مراجعة فورية):</span>
                    </div>
                    <ul className="space-y-1 text-[11px] leading-relaxed text-[var(--alert-critical)]">
                      {selectedHotspot.redFlagsAr.map((flag, i) => (
                        <li key={i}>• {flag}</li>
                      ))}
                    </ul>
                  </div>
                </div>
              </div>

              {onAppendCounselingNote && (
                <div className="flex justify-end border-t border-[var(--clinic-border)] pt-2.5">
                  <button
                    type="button"
                    onClick={handleAttachToAdvice}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-[var(--clinic-accent)] px-3.5 py-2 text-xs font-bold text-white transition hover:bg-[var(--clinic-accent-hover)]"
                  >
                    {counselingAttached ? (
                      <>
                        <Check className="h-3.5 w-3.5" />
                        <span>تم إرفاق التثقيف بتعليمات الزيارة ✓</span>
                      </>
                    ) : (
                      <>
                        <FilePlus2 className="h-3.5 w-3.5" />
                        <span>إرفاق هذا الشرح بتعليمات المريض</span>
                      </>
                    )}
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* ====================================================================
          TAB 2: NEURO-DEVELOPMENTAL MILESTONES VISUAL MAP
         ==================================================================== */}
      {activeTab === 'milestones' && (
        <div className="space-y-4 p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap gap-1.5">
              {MILESTONE_GROUPS.map((mg) => (
                <button
                  key={mg.id}
                  type="button"
                  onClick={() => setSelectedMilestoneId(mg.id)}
                  className={`rounded-xl px-3 py-1.5 text-xs font-bold transition ${
                    mg.id === currentMilestone.id
                      ? 'bg-[var(--clinic-accent)] text-white'
                      : 'border border-[var(--clinic-border)] bg-[var(--clinic-subtle)] text-[var(--clinic-ink)] hover:bg-[var(--clinic-accent-soft)]'
                  }`}
                >
                  {mg.labelAr}
                </button>
              ))}
            </div>
            <span className="text-[11px] text-[var(--clinic-secondary)]">
              انقر على المهارة لتأكيد اكتسابها أثناء الفحص
            </span>
          </div>

          <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
            {[
              {
                key: 'grossMotor',
                title: 'الحركي الكبير (Gross Motor)',
                items: currentMilestone.grossMotor,
                badgeColor: 'bg-[var(--clinic-accent)]',
              },
              {
                key: 'fineMotor',
                title: 'الحركي الدقيق (Fine Motor)',
                items: currentMilestone.fineMotor,
                badgeColor: 'bg-[var(--alert-info)]',
              },
              {
                key: 'language',
                title: 'اللغة والتواصل (Speech & Language)',
                items: currentMilestone.language,
                badgeColor: 'bg-[var(--alert-success)]',
              },
              {
                key: 'social',
                title: 'التفاعل الاجتماعي والإدراكي (Social & Cognitive)',
                items: currentMilestone.social,
                badgeColor: 'bg-[var(--alert-warning)]',
              },
            ].map((domain) => (
              <div
                key={domain.key}
                className="rounded-2xl border border-[var(--clinic-border)] bg-[var(--clinic-subtle)] p-3.5"
              >
                <div className="mb-2 flex items-center gap-2">
                  <span className={`h-2.5 w-2.5 rounded-full ${domain.badgeColor}`} />
                  <h4 className="text-xs font-extrabold text-[var(--clinic-ink)]">{domain.title}</h4>
                </div>
                <div className="space-y-1.5">
                  {domain.items.map((item, idx) => {
                    const checkKey = `${currentMilestone.id}-${domain.key}-${idx}`;
                    const isChecked = Boolean(checkedMilestones[checkKey]);
                    return (
                      <button
                        key={checkKey}
                        type="button"
                        onClick={() =>
                          setCheckedMilestones((prev) => ({
                            ...prev,
                            [checkKey]: !prev[checkKey],
                          }))
                        }
                        className={`flex w-full items-center justify-between rounded-xl border px-3 py-2 text-right text-xs transition ${
                          isChecked
                            ? 'border-[color-mix(in_srgb,var(--alert-success)_40%,transparent)] bg-emerald-50 font-bold text-[var(--alert-success)]'
                            : 'border-[var(--clinic-border)] bg-[var(--clinic-card)] text-[var(--clinic-ink)] hover:border-[var(--clinic-accent)]'
                        }`}
                      >
                        <span>{item}</span>
                        <span className="mr-2 shrink-0 text-[11px]">
                          {isChecked ? 'مكتسب ✓' : 'تأكيد'}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>

          <div className="rounded-2xl border border-rose-200 bg-rose-50/70 p-3.5">
            <div className="mb-1 flex items-center gap-1.5 text-xs font-extrabold text-[var(--alert-critical)]">
              <AlertTriangle className="h-4 w-4" />
              <span>
                علامات الإنذار التطوري لعمر {currentMilestone.labelAr} (تستوجب التقييم المبكر):
              </span>
            </div>
            <div className="flex flex-wrap gap-2 pt-1">
              {currentMilestone.redFlags.map((rf, i) => (
                <span
                  key={i}
                  className="rounded-lg border border-rose-200 bg-[var(--clinic-card)] px-2.5 py-1 text-[11px] font-semibold text-[var(--alert-critical)]"
                >
                  • {rf}
                </span>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* ====================================================================
          TAB 3: VISUAL ORS & HYDRATION CARE GUIDE (WHO PLAN A / B / C)
         ==================================================================== */}
      {activeTab === 'hydration_ors' && (
        <div className="space-y-4 p-4">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            {[
              {
                id: 'plan_a' as const,
                title: 'الخطة (أ): لا يوجد جفاف',
                desc: 'الطفل نشيط، يشرب جيداً، والعيون واللسان رطبان',
                tone: 'border-emerald-300 bg-emerald-50/60 text-[var(--alert-success)]',
              },
              {
                id: 'plan_b' as const,
                title: 'الخطة (ب): جفاف خفيف إلى متوسط',
                desc: 'عطش واضح، قلق أو تململ، جفاف خفيف بالفم وقلة الدموع',
                tone: 'border-amber-300 bg-amber-50/70 text-[var(--alert-warning)]',
              },
              {
                id: 'plan_c' as const,
                title: 'الخطة (ج): جفاف شديد (طوارئ)',
                desc: 'خمول شديد، عجز عن الشرب، غور العينين، برودة الأطراف',
                tone: 'border-rose-300 bg-rose-50/80 text-[var(--alert-critical)]',
              },
            ].map((plan) => (
              <button
                key={plan.id}
                type="button"
                onClick={() => setDehydrationLevel(plan.id)}
                className={`rounded-2xl border p-3.5 text-right transition ${
                  dehydrationLevel === plan.id
                    ? `${plan.tone} ring-2 ring-offset-1`
                    : 'border-[var(--clinic-border)] bg-[var(--clinic-subtle)] text-[var(--clinic-ink)] hover:bg-[var(--clinic-card)]'
                }`}
              >
                <div className="text-xs font-extrabold">{plan.title}</div>
                <p className="mt-1 text-[11px] opacity-85">{plan.desc}</p>
              </button>
            ))}
          </div>

          {/* Calculated Visual Dosing Guide for Parents */}
          <div className="rounded-2xl border border-[var(--clinic-border-strong)] bg-[color-mix(in_srgb,var(--clinic-accent-soft)_50%,transparent)] p-4">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[color-mix(in_srgb,var(--clinic-border-strong)_50%,transparent)] pb-2.5">
              <div className="flex items-center gap-2">
                <Droplets className="h-5 w-5 text-[var(--clinic-accent)]" />
                <span className="text-xs font-extrabold text-[var(--clinic-ink)]">
                  الجرعة البصرية لمحلول الإماهة الفموية (ORS) لوزن ({safeWeight} كغم):
                </span>
              </div>
              <span className="rounded-lg bg-[var(--clinic-card)] px-2.5 py-1 text-[11px] font-bold text-[var(--clinic-accent)]">
                بروتوكول منظمة الصحة العالمية WHO
              </span>
            </div>

            {dehydrationLevel === 'plan_a' && (
              <div className="mt-3 space-y-2 text-xs text-[var(--clinic-ink)]">
                <p className="font-bold text-[var(--alert-success)]">
                  • التعويض الوقائي في المنزل: أعطِ الطفل ({orsCalculation.planAPerStoolMl}) من
                  محلول الإماهة الفموية بعد كل مرة إسهال أو قيء.
                </p>
                <p className="text-[var(--clinic-secondary)]">
                  • استمر في الرضاعة الطبيعية أو الحليب المعتاد دون تخفيف، وقدّم وجبات صغيرة
                  متكررة.
                </p>
              </div>
            )}

            {dehydrationLevel === 'plan_b' && (
              <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-3">
                <div className="rounded-xl bg-[var(--clinic-card)] p-3 shadow-2xs">
                  <div className="text-[10px] font-bold text-[var(--clinic-secondary)]">
                    الكمية الإجمالية خلال أول 4 ساعات
                  </div>
                  <div className="mt-1 text-lg font-black text-[var(--clinic-accent)]">
                    {orsCalculation.planBTotalMl} مل (mL)
                  </div>
                  <div className="text-[11px] text-[var(--clinic-secondary)]">
                    (حوالي {(orsCalculation.planBTotalMl / 240).toFixed(1)} كوب معياري)
                  </div>
                </div>

                <div className="rounded-xl bg-[var(--clinic-card)] p-3 shadow-2xs">
                  <div className="text-[10px] font-bold text-[var(--clinic-secondary)]">
                    الجرعة كل 10 دقائق
                  </div>
                  <div className="mt-1 text-lg font-black text-[var(--alert-info)]">
                    {orsCalculation.planBPer10MinMl} مل
                  </div>
                  <div className="text-[11px] text-[var(--clinic-secondary)]">
                    (≈ {orsCalculation.planBTeaspoonsPer10Min} ملاعق صغيرة / سرنجة فموية)
                  </div>
                </div>

                <div className="rounded-xl bg-[var(--clinic-card)] p-3 shadow-2xs">
                  <div className="text-[10px] font-bold text-[var(--clinic-secondary)]">
                    في حال حدوث قيء
                  </div>
                  <div className="mt-1 text-xs font-extrabold text-[var(--alert-warning)]">
                    توقّف 10 دقائق ثم أعد الإعطاء ببطء
                  </div>
                  <div className="text-[11px] text-[var(--clinic-secondary)]">
                    ملعقة صغيرة واحدة كل دقيقتين
                  </div>
                </div>
              </div>
            )}

            {dehydrationLevel === 'plan_c' && (
              <div className="mt-3 flex items-center gap-2.5 rounded-xl border border-rose-300 bg-rose-50 p-3 text-xs font-bold text-[var(--alert-critical)]">
                <Flame className="h-5 w-5 shrink-0" />
                <span>
                  حالة جفاف شديد تستوجب التحويل الفوري إلى المستشفى لبدء الإماهة الوريدية (IV
                  Ringer&apos;s Lactate / Normal Saline 20 mL/kg bolus) ومراقبة العلامات الحيوية.
                </span>
              </div>
            )}
          </div>
        </div>
      )}

      {/* ====================================================================
          TAB 4: PARENT TAKE-HOME COUNSELING CARD
         ==================================================================== */}
      {activeTab === 'parent_card' && (
        <div className="space-y-3 p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-xs font-extrabold text-[var(--clinic-ink)]">
              <Sparkles className="h-4 w-4 text-[var(--clinic-accent)]" />
              <span>بطاقة التثقيف الجاهزة للطباعة أو الإرسال للأهل:</span>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleCopyParentSummary}
                className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--clinic-border)] bg-[var(--clinic-subtle)] px-3 py-1.5 text-xs font-bold text-[var(--clinic-ink)] hover:bg-[var(--clinic-subtle)]"
              >
                {copiedSummary ? (
                  <>
                    <Check className="h-3.5 w-3.5 text-[var(--alert-success)]" />
                    <span>تم النسخ</span>
                  </>
                ) : (
                  <>
                    <Copy className="h-3.5 w-3.5" />
                    <span>نسخ النص للأهل</span>
                  </>
                )}
              </button>

              {onAppendCounselingNote && (
                <button
                  type="button"
                  onClick={handleAttachToAdvice}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[var(--clinic-accent)] px-3.5 py-1.5 text-xs font-bold text-white hover:bg-[var(--clinic-accent-hover)]"
                >
                  <FilePlus2 className="h-3.5 w-3.5" />
                  <span>
                    {counselingAttached ? 'تم الإرفاق ✓' : 'إرفاق بتعليمات الزيارة'}
                  </span>
                </button>
              )}
            </div>
          </div>

          <pre className="whitespace-pre-wrap rounded-2xl border border-[var(--clinic-border)] bg-[var(--clinic-subtle)] p-4 font-sans text-xs leading-relaxed text-[var(--clinic-ink)]">
            {compiledParentSummary}
          </pre>
        </div>
      )}
    </div>
  );
}
