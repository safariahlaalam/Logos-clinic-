// src/lib/pediatrics/milestones.ts
// Developmental milestones with their normal age windows.
//
// Sources:
//  - WHO Multicentre Growth Reference Study, "WHO Motor Development Study: windows of
//    achievement for six gross motor development milestones", Acta Paediatrica 2006;
//    Suppl 450:86-95. Window = 1st to 99th percentile of age of achievement, plus median.
//  - CDC / AAP "Learn the Signs. Act Early." checklists, revised 2022 (Zubler et al.,
//    Pediatrics 2022;149(3):e2021052138). Each milestone is the age by which most
//    children (75% or more) show it; missing it is a reason to discuss development,
//    not a diagnosis.

export type MilestoneDomain = 'gross_motor' | 'fine_motor' | 'language' | 'social' | 'cognitive';

export interface MilestoneDefinition {
  id: string;
  domain: MilestoneDomain;
  labelEn: string;
  labelAr: string;
  source: 'WHO-MGRS-2006' | 'CDC-AAP-2022';
  /** WHO windows: 1st percentile age in months. */
  windowStartMonths?: number;
  /** WHO windows: median age in months. */
  medianMonths?: number;
  /** WHO: 99th percentile age. CDC: age by which 75% or more achieve it (the checklist age). */
  windowEndMonths: number;
}

export const DOMAIN_LABELS: Record<MilestoneDomain, { en: string; ar: string }> = {
  gross_motor: { en: 'Gross motor', ar: 'الحركة الكبرى' },
  fine_motor: { en: 'Fine motor', ar: 'الحركة الدقيقة' },
  language: { en: 'Language', ar: 'اللغة والتواصل' },
  social: { en: 'Social & emotional', ar: 'الاجتماعي والعاطفي' },
  cognitive: { en: 'Thinking & learning', ar: 'التفكير والتعلم' },
};

const who = (id: string, labelEn: string, labelAr: string, start: number, median: number, end: number): MilestoneDefinition => ({
  id, domain: 'gross_motor', labelEn, labelAr, source: 'WHO-MGRS-2006',
  windowStartMonths: start, medianMonths: median, windowEndMonths: end,
});

const cdc = (id: string, domain: MilestoneDomain, by: number, labelEn: string, labelAr: string): MilestoneDefinition => ({
  id, domain, labelEn, labelAr, source: 'CDC-AAP-2022', windowEndMonths: by,
});

export const MILESTONES: MilestoneDefinition[] = [
  // WHO gross motor windows of achievement
  who('who-sit', 'Sitting without support', 'الجلوس دون مساندة', 3.8, 5.9, 9.2),
  who('who-stand-assist', 'Standing with assistance', 'الوقوف بمساعدة', 4.8, 7.4, 11.4),
  who('who-crawl', 'Hands-and-knees crawling', 'الحبو على اليدين والركبتين', 5.2, 8.3, 13.5),
  who('who-walk-assist', 'Walking with assistance', 'المشي بمساعدة', 5.9, 9.0, 13.7),
  who('who-stand-alone', 'Standing alone', 'الوقوف وحده', 6.9, 10.8, 16.9),
  who('who-walk-alone', 'Walking alone', 'المشي وحده', 8.2, 12.0, 17.6),

  // CDC/AAP 2022 — 2 months
  cdc('cdc-2-calms', 'social', 2, 'Calms down when spoken to or picked up', 'يهدأ عند التحدث إليه أو حمله'),
  cdc('cdc-2-face', 'social', 2, 'Looks at your face', 'ينظر إلى وجهك'),
  cdc('cdc-2-smile', 'social', 2, 'Smiles when you talk to or smile at them', 'يبتسم عندما تكلمه أو تبتسم له'),
  cdc('cdc-2-sounds', 'language', 2, 'Makes sounds other than crying', 'يصدر أصواتاً غير البكاء'),
  cdc('cdc-2-watch', 'cognitive', 2, 'Watches you as you move', 'يتابعك بعينيه وأنت تتحرك'),
  cdc('cdc-2-head-tummy', 'gross_motor', 2, 'Holds head up when on tummy', 'يرفع رأسه وهو على بطنه'),
  // 4 months
  cdc('cdc-4-smile-own', 'social', 4, 'Smiles on their own to get your attention', 'يبتسم من تلقاء نفسه ليلفت انتباهك'),
  cdc('cdc-4-chuckle', 'social', 4, 'Chuckles when you try to make them laugh', 'يضحك ضحكة خفيفة عندما تحاول إضحاكه'),
  cdc('cdc-4-coo', 'language', 4, 'Makes sounds back when you talk (cooing)', 'يرد بأصوات (مناغاة) عندما تكلمه'),
  cdc('cdc-4-turn-voice', 'language', 4, 'Turns head towards the sound of your voice', 'يدير رأسه نحو صوتك'),
  cdc('cdc-4-head-steady', 'gross_motor', 4, 'Holds head steady without support when held', 'يثبت رأسه دون مساندة عند حمله'),
  cdc('cdc-4-hands-mouth', 'fine_motor', 4, 'Brings hands to mouth', 'يضع يديه في فمه'),
  cdc('cdc-4-elbows', 'gross_motor', 4, 'Pushes up onto elbows or forearms when on tummy', 'يرتكز على مرفقيه وهو على بطنه'),
  // 6 months
  cdc('cdc-6-laugh', 'social', 6, 'Laughs', 'يضحك بصوت'),
  cdc('cdc-6-turns', 'language', 6, 'Takes turns making sounds with you', 'يتبادل معك إصدار الأصوات'),
  cdc('cdc-6-raspberries', 'language', 6, 'Blows "raspberries" (sticks tongue out and blows)', 'ينفخ بلسانه (يصدر صوت النفخ)'),
  cdc('cdc-6-roll', 'gross_motor', 6, 'Rolls from tummy to back', 'يتقلب من البطن إلى الظهر'),
  cdc('cdc-6-straight-arms', 'gross_motor', 6, 'Pushes up with straight arms when on tummy', 'يرفع جسمه بذراعين مستقيمتين وهو على بطنه'),
  cdc('cdc-6-reach', 'fine_motor', 6, 'Reaches to grab a toy they want', 'يمد يده ليمسك لعبة يريدها'),
  // 9 months
  cdc('cdc-9-strangers', 'social', 9, 'Is shy, clingy or fearful around strangers', 'يخجل أو يتعلق بأهله أو يخاف من الغرباء'),
  cdc('cdc-9-peekaboo', 'social', 9, 'Smiles or laughs when you play peek-a-boo', 'يبتسم أو يضحك عند لعب الغميضة (بيكابو)'),
  cdc('cdc-9-babble', 'language', 9, 'Makes sounds like "mamamama" and "babababa"', 'يكرر مقاطع مثل "مامامام" و"بابابا"'),
  cdc('cdc-9-arms-up', 'language', 9, 'Lifts arms up to be picked up', 'يرفع ذراعيه ليُحمل'),
  cdc('cdc-9-looks-dropped', 'cognitive', 9, 'Looks for objects when dropped out of sight', 'يبحث عن الشيء عندما يسقط ويختفي'),
  cdc('cdc-9-sits-self', 'gross_motor', 9, 'Gets to a sitting position by themselves', 'يجلس بنفسه دون مساعدة'),
  cdc('cdc-9-hand-to-hand', 'fine_motor', 9, 'Moves things from one hand to the other', 'ينقل الأشياء من يد إلى أخرى'),
  // 12 months
  cdc('cdc-12-pat-a-cake', 'social', 12, 'Plays games with you, like pat-a-cake', 'يلعب معك ألعاباً مثل التصفيق'),
  cdc('cdc-12-wave', 'language', 12, 'Waves "bye-bye"', 'يلوّح "باي باي"'),
  cdc('cdc-12-mama', 'language', 12, 'Calls a parent "mama", "dada" or another special name', 'ينادي أحد والديه "ماما" أو "بابا"'),
  cdc('cdc-12-no', 'language', 12, 'Understands "no" (pauses briefly or stops)', 'يفهم كلمة "لا" (يتوقف قليلاً)'),
  cdc('cdc-12-pincer', 'fine_motor', 12, 'Picks things up between thumb and pointer finger', 'يلتقط الأشياء بين الإبهام والسبابة'),
  cdc('cdc-12-pull-stand', 'gross_motor', 12, 'Pulls up to stand', 'يسحب نفسه ليقف'),
  cdc('cdc-12-cruise', 'gross_motor', 12, 'Walks holding on to furniture', 'يمشي متمسكاً بالأثاث'),
  // 15 months
  cdc('cdc-15-words', 'language', 15, 'Tries to say one or two words besides "mama" or "dada"', 'يحاول قول كلمة أو كلمتين غير "ماما" و"بابا"'),
  cdc('cdc-15-point-ask', 'language', 15, 'Points to ask for something or to get help', 'يشير ليطلب شيئاً أو مساعدة'),
  cdc('cdc-15-steps', 'gross_motor', 15, 'Takes a few steps on their own', 'يخطو بضع خطوات وحده'),
  cdc('cdc-15-finger-feed', 'fine_motor', 15, 'Uses fingers to feed themselves some food', 'يأكل بأصابعه بعض الطعام'),
  cdc('cdc-15-affection', 'social', 15, 'Shows you affection (hugs, cuddles or kisses)', 'يُظهر لك المحبة (عناق أو تقبيل)'),
  // 18 months
  cdc('cdc-18-three-words', 'language', 18, 'Tries to say three or more words besides "mama" or "dada"', 'يحاول قول ثلاث كلمات أو أكثر غير "ماما" و"بابا"'),
  cdc('cdc-18-one-step', 'language', 18, 'Follows one-step directions without gestures', 'ينفذ طلباً من خطوة واحدة دون إشارة'),
  cdc('cdc-18-walk', 'gross_motor', 18, 'Walks without holding on to anyone or anything', 'يمشي دون أن يمسك بأحد أو بشيء'),
  cdc('cdc-18-scribble', 'fine_motor', 18, 'Scribbles', 'يخربش بالقلم'),
  cdc('cdc-18-spoon', 'fine_motor', 18, 'Tries to use a spoon', 'يحاول الأكل بالملعقة'),
  cdc('cdc-18-point-show', 'social', 18, 'Points to show you something interesting', 'يشير ليريك شيئاً مثيراً للاهتمام'),
  // 24 months
  cdc('cdc-24-two-words', 'language', 24, 'Says at least two words together, like "more milk"', 'يقول كلمتين معاً على الأقل مثل "بعد حليب"'),
  cdc('cdc-24-body-parts', 'language', 24, 'Points to at least two body parts when asked', 'يشير إلى جزأين من جسمه على الأقل عند السؤال'),
  cdc('cdc-24-kick', 'gross_motor', 24, 'Kicks a ball', 'يركل الكرة'),
  cdc('cdc-24-run', 'gross_motor', 24, 'Runs', 'يركض'),
  cdc('cdc-24-eats-spoon', 'fine_motor', 24, 'Eats with a spoon', 'يأكل بالملعقة'),
  cdc('cdc-24-notices-upset', 'social', 24, 'Notices when others are hurt or upset', 'يلاحظ عندما يتأذى أحد أو يحزن'),
  // 30 months
  cdc('cdc-30-50-words', 'language', 30, 'Says about 50 words', 'يقول نحو 50 كلمة'),
  cdc('cdc-30-action-word', 'language', 30, 'Says two or more words with one action word, like "doggie run"', 'يقول كلمتين أو أكثر مع فعل مثل "الكلب يركض"'),
  cdc('cdc-30-jump', 'gross_motor', 30, 'Jumps off the ground with both feet', 'يقفز عن الأرض بقدميه الاثنتين'),
  cdc('cdc-30-twist', 'fine_motor', 30, 'Uses hands to twist things, like doorknobs or lids', 'يدير الأشياء بيديه مثل مقبض الباب أو الغطاء'),
  // 36 months
  cdc('cdc-36-conversation', 'language', 36, 'Talks in a conversation with at least two back-and-forth exchanges', 'يتحدث في حوار بتبادلين على الأقل'),
  cdc('cdc-36-first-name', 'language', 36, 'Says their first name when asked', 'يقول اسمه الأول عند السؤال'),
  cdc('cdc-36-understood', 'language', 36, 'Talks well enough for others to understand most of the time', 'يتكلم بوضوح يفهمه الآخرون معظم الوقت'),
  cdc('cdc-36-circle', 'fine_motor', 36, 'Draws a circle when you show them how', 'يرسم دائرة بعد أن تريه'),
  cdc('cdc-36-dress', 'fine_motor', 36, 'Puts on some clothes by themselves', 'يلبس بعض ملابسه بنفسه'),
  // 48 months
  cdc('cdc-48-sentences', 'language', 48, 'Says sentences with four or more words', 'يقول جملاً من أربع كلمات أو أكثر'),
  cdc('cdc-48-colors', 'cognitive', 48, 'Names a few colours of items', 'يسمي بعض الألوان'),
  cdc('cdc-48-catch', 'gross_motor', 48, 'Catches a large ball most of the time', 'يلتقط كرة كبيرة معظم الوقت'),
  cdc('cdc-48-pretend', 'social', 48, 'Pretends to be something else during play', 'يتظاهر بأنه شخص أو شيء آخر أثناء اللعب'),
  cdc('cdc-48-draw-person', 'fine_motor', 48, 'Draws a person with three or more body parts', 'يرسم شخصاً بثلاثة أجزاء أو أكثر'),
  // 60 months
  cdc('cdc-60-story', 'language', 60, 'Tells a story with at least two events', 'يروي قصة فيها حدثان على الأقل'),
  cdc('cdc-60-count', 'cognitive', 60, 'Counts to 10', 'يعد حتى 10'),
  cdc('cdc-60-hop', 'gross_motor', 60, 'Hops on one foot', 'يقفز على قدم واحدة'),
  cdc('cdc-60-buttons', 'fine_motor', 60, 'Buttons some buttons', 'يزرر بعض الأزرار'),
  cdc('cdc-60-letters', 'fine_motor', 60, 'Writes some letters in their name', 'يكتب بعض حروف اسمه'),
];

/** CDC/AAP 2022 checklist ages (months). */
const CDC_CHECKPOINTS = [0, 2, 4, 6, 9, 12, 15, 18, 24, 30, 36, 48, 60];

/**
 * Where the window starts. WHO: 1st percentile. CDC: the previous checklist age,
 * since each checklist covers the period since the one before.
 */
export function windowStart(def: MilestoneDefinition): number {
  if (def.windowStartMonths !== undefined) return def.windowStartMonths;
  const prev = CDC_CHECKPOINTS.filter((c) => c < def.windowEndMonths);
  return prev.length ? prev[prev.length - 1] : 0;
}

export type MilestoneStatusKind = 'achieved' | 'within_window' | 'upcoming' | 'past_window' | 'unknown';

/**
 * Where a child stands for one milestone. `ageMonths` should be corrected for
 * prematurity under 24 months (see correctedAgeMonths).
 */
export function milestoneStatus(
  def: MilestoneDefinition,
  ageMonths: number,
  observed?: { status: 'achieved' | 'not_yet' }
): MilestoneStatusKind {
  if (observed?.status === 'achieved') return 'achieved';
  const start = windowStart(def);
  if (ageMonths > def.windowEndMonths) return observed?.status === 'not_yet' ? 'past_window' : 'unknown';
  if (ageMonths >= start) return 'within_window';
  return 'upcoming';
}
