// Second-tier autotyping libraries: complaint × duration/timing, numeric vital signs,
// brand-name medication lines, prescription parts (dose, frequency, route, duration),
// specimen-based microbiology, site-based procedures, referral reasons and report lines.
// Every entry is [english, arabic, badge]; all are built from reviewed parts, never free text.
import { SITES, SYMPTOMS, CHRONIC_CONDITIONS } from './history-exam.mjs';
import { DRUGS, FORM_AR } from './medications.mjs';

const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);
// Arabic "for": لـ + word, or لل when the word starts with the article (الصداع → للصداع).
const li = (w) => (w.startsWith("ال") ? `لل${w.slice(2)}` : `لـ${w}`);

// ---------- Arabic counted nouns ----------
function arCount(n, [one, two, few, many]) {
  if (n === 1) return one;
  if (n === 2) return two;
  if (n <= 10) return `${n} ${few}`;
  return `${n} ${many}`;
}
const AR_DAY = ['يوم واحد', 'يومين', 'أيام', 'يوماً'];
const AR_WEEK = ['أسبوع واحد', 'أسبوعين', 'أسابيع', 'أسبوعاً'];
const AR_MONTH = ['شهر واحد', 'شهرين', 'أشهر', 'شهراً'];
const AR_YEAR = ['سنة واحدة', 'سنتين', 'سنوات', 'سنة'];
const AR_HOUR = ['ساعة واحدة', 'ساعتين', 'ساعات', 'ساعة'];
const en = (n, unit) => `${n} ${unit}${n === 1 ? '' : 's'}`;

/** "for 3 days" / "منذ 3 أيام" style spans used by complaints. */
function complaintSpans() {
  const out = [];
  for (const n of [1, 2, 3, 4, 5, 6, 8, 12]) out.push([`for ${en(n, 'hour')}`, `منذ ${arCount(n, AR_HOUR)}`]);
  for (let n = 1; n <= 14; n++) out.push([`for ${en(n, 'day')}`, `منذ ${arCount(n, AR_DAY)}`]);
  for (let n = 1; n <= 8; n++) out.push([`for ${en(n, 'week')}`, `منذ ${arCount(n, AR_WEEK)}`]);
  for (let n = 1; n <= 12; n++) out.push([`for ${en(n, 'month')}`, `منذ ${arCount(n, AR_MONTH)}`]);
  for (const n of [1, 2, 3, 5, 10]) out.push([`for ${en(n, 'year')}`, `منذ ${arCount(n, AR_YEAR)}`]);
  out.push(['since this morning', 'منذ الصباح'], ['since yesterday', 'منذ الأمس'], ['since last night', 'منذ الليلة الماضية']);
  return out;
}

const TIMING = [
  ['at night', 'ليلاً'], ['in the morning', 'صباحاً'], ['after meals', 'بعد الأكل'],
  ['on exertion', 'مع المجهود'], ['at rest', 'أثناء الراحة'], ['intermittent', 'متقطع'],
  ['constant', 'مستمر'], ['progressive', 'متزايد تدريجياً'], ['recurrent', 'متكرر'],
  ['gradually improving', 'يتحسن تدريجياً'], ['worsening', 'يزداد سوءاً'],
];

export function extendHistory() {
  const out = [];
  const spans = complaintSpans();
  for (const [sym, symAr, badge] of SYMPTOMS) {
    for (const [s, sAr] of spans) out.push([`${cap(sym)} ${s}`, `${symAr} ${sAr}`, badge]);
    for (const [t, tAr] of TIMING) out.push([`${cap(sym)}, ${t}`, `${symAr}، ${tAr}`, badge]);
  }
  const short = spans.filter(([s]) => /(hour|day|week|month)s?$/.test(s) && !/(9|1[0-4]) days/.test(s));
  for (const [site, siteAr] of SITES) {
    const pain = site === 'head' ? 'Headache' : `Pain in the ${site}`;
    const painAr = site === 'head' ? 'صداع' : `ألم في ${siteAr}`;
    for (const [s, sAr] of short) out.push([`${pain} ${s}`, `${painAr} ${sAr}`, 'Pain']);
    for (const [t, tAr] of TIMING) out.push([`${pain}, ${t}`, `${painAr}، ${tAr}`, 'Pain']);
  }
  for (const [c, cAr] of CHRONIC_CONDITIONS) {
    for (const n of [1, 2, 3, 5, 10, 15, 20]) {
      out.push([`Known case of ${c} for ${en(n, 'year')}`, `مريض معروف بـ${cAr} منذ ${arCount(n, AR_YEAR)}`, 'PMH']);
    }
  }
  return out;
}

// ---------- Examination: numeric vital signs and more local findings ----------
const JOINTS = [
  ['right shoulder', 'الكتف الأيمن'], ['left shoulder', 'الكتف الأيسر'], ['right elbow', 'المرفق الأيمن'],
  ['left elbow', 'المرفق الأيسر'], ['right wrist', 'الرسغ الأيمن'], ['left wrist', 'الرسغ الأيسر'],
  ['right hip', 'الورك الأيمن'], ['left hip', 'الورك الأيسر'], ['right knee', 'الركبة اليمنى'],
  ['left knee', 'الركبة اليسرى'], ['right ankle', 'الكاحل الأيمن'], ['left ankle', 'الكاحل الأيسر'],
  ['cervical spine', 'الفقرات العنقية'], ['lumbar spine', 'الفقرات القطنية'],
];
const LOCAL_FINDINGS = [
  ['Warmth over the', 'سخونة فوق'], ['Induration of the', 'تصلب في'], ['Scar over the', 'ندبة فوق'],
  ['Ulcer on the', 'قرحة في'], ['Hematoma over the', 'ورم دموي فوق'], ['Edema of the', 'وذمة في'],
  ['Fluctuant swelling of the', 'تورم متموج في'], ['Tender swelling of the', 'تورم مؤلم في'],
  ['Non-tender swelling of the', 'تورم غير مؤلم في'], ['Erythema and warmth of the', 'احمرار وسخونة في'],
];
const JOINT_FINDINGS = [
  ['Limited range of motion of the', 'محدودية حركة'], ['Painful range of motion of the', 'ألم مع حركة'],
  ['Full range of motion of the', 'مدى حركة كامل في'], ['Crepitus in the', 'طقطقة في'],
  ['Effusion in the', 'انصباب في'], ['Joint line tenderness of the', 'إيلام خط مفصل'],
];

export function extendExamination() {
  const out = [];
  for (let t = 350; t <= 410; t++) {
    const v = (t / 10).toFixed(1);
    out.push([`Temperature ${v} °C`, `درجة الحرارة ${v} °م`, 'Vitals']);
  }
  for (let hr = 40; hr <= 180; hr += 2) {
    out.push([`Pulse ${hr} bpm, regular`, `النبض ${hr} نبضة/دقيقة منتظم`, 'Vitals']);
    out.push([`Pulse ${hr} bpm, irregular`, `النبض ${hr} نبضة/دقيقة غير منتظم`, 'Vitals']);
  }
  for (let rr = 10; rr <= 60; rr += 2) out.push([`Respiratory rate ${rr}/min`, `معدل التنفس ${rr}/دقيقة`, 'Vitals']);
  for (let s = 80; s <= 100; s++) {
    out.push([`SpO2 ${s}% on room air`, `إشباع الأكسجين ${s}% على هواء الغرفة`, 'Vitals']);
    if (s >= 88) out.push([`SpO2 ${s}% on oxygen`, `إشباع الأكسجين ${s}% على الأكسجين`, 'Vitals']);
  }
  for (let sys = 70; sys <= 220; sys += 5) {
    for (let dia = 40; dia <= 130 && dia <= sys - 20; dia += 5) {
      out.push([`Blood pressure ${sys}/${dia} mmHg`, `ضغط الدم ${sys}/${dia} ملم زئبق`, 'Vitals']);
    }
  }
  for (let g = 3; g <= 15; g++) out.push([`GCS ${g}/15`, `مقياس غلاسكو ${g}/15`, 'Neuro']);
  for (let bg = 40; bg <= 600; bg += 10) out.push([`Random blood glucose ${bg} mg/dL`, `سكر الدم العشوائي ${bg} ملغ/دل`, 'Vitals']);
  for (let p = 0; p <= 10; p++) out.push([`Pain score ${p}/10`, `شدة الألم ${p}/10`, 'Vitals']);
  const sites = SITES.filter(([s]) => !['whole body', 'joints', 'muscles'].includes(s));
  for (const [site, siteAr] of sites) for (const [f, fAr] of LOCAL_FINDINGS) out.push([`${f} ${site}`, `${fAr} ${siteAr}`, 'Local']);
  for (const [j, jAr] of JOINTS) for (const [f, fAr] of JOINT_FINDINGS.slice(0, j.includes('spine') ? 3 : 6)) out.push([`${f} ${j}`, `${fAr} ${jAr}`, 'MSK']);
  return out;
}

// ---------- Medication: brand-name lines (brand strength form (generic)) ----------
export function extendMedications() {
  const out = [];
  for (const [generic, classAr, badge, forms, brands = []] of DRUGS) {
    for (const brand of brands) {
      out.push([`${brand} (${generic})`, `${classAr} — ${brand}`, badge]);
      for (const [form, strengths] of Object.entries(forms)) {
        const formAr = FORM_AR[form] || form;
        for (const s of strengths) {
          const strength = s === 'standard' ? '' : ` ${s}`;
          out.push([`${brand}${strength} ${form} (${generic})`.replace(/\s+/g, ' '), `${classAr} — ${formAr} — ${brand}`, badge]);
        }
      }
    }
  }
  return out;
}

// ---------- Prescription parts ----------
export function buildDosage() {
  const out = [];
  const add = (e, a, b) => out.push([e, a, b]);
  for (const [n, a] of [['½', 'نصف'], ['1', 'واحد'], ['1½', 'واحد ونصف'], ['2', '2'], ['3', '3'], ['4', '4']]) {
    add(`${n} tablet${n === '1' || n === '½' ? '' : 's'}`, `${a === 'واحد' ? 'قرص واحد' : a === 'نصف' ? 'نصف قرص' : `${a} أقراص`}`, 'Tablet');
  }
  for (const n of [1, 2, 3]) add(`${n} capsule${n > 1 ? 's' : ''}`, n === 1 ? 'كبسولة واحدة' : `${n} كبسولات`, 'Capsule');
  for (const v of ['0.5', '1', '1.25', '1.5', '2', '2.5', '3', '3.5', '4', '5', '6', '7.5', '8', '10', '12.5', '15', '20', '30']) {
    add(`${v} mL`, `${v} مل`, 'Liquid');
  }
  add('5 mL (1 teaspoon)', '5 مل (ملعقة صغيرة)', 'Liquid');
  add('10 mL (2 teaspoons)', '10 مل (ملعقتان صغيرتان)', 'Liquid');
  add('15 mL (1 tablespoon)', '15 مل (ملعقة كبيرة)', 'Liquid');
  for (let n = 1; n <= 6; n++) add(`${n} drop${n > 1 ? 's' : ''}`, n === 1 ? 'قطرة واحدة' : `${n} قطرات`, 'Drops');
  for (let n = 1; n <= 4; n++) {
    add(`${n} drop${n > 1 ? 's' : ''} in each eye`, `${n === 1 ? 'قطرة واحدة' : `${n} قطرات`} في كل عين`, 'Drops');
    add(`${n} drop${n > 1 ? 's' : ''} in the affected eye`, `${n === 1 ? 'قطرة واحدة' : `${n} قطرات`} في العين المصابة`, 'Drops');
    add(`${n} drop${n > 1 ? 's' : ''} in the affected ear`, `${n === 1 ? 'قطرة واحدة' : `${n} قطرات`} في الأذن المصابة`, 'Drops');
    add(`${n} spray${n > 1 ? 's' : ''} in each nostril`, `${n === 1 ? 'بخة واحدة' : `${n} بخات`} في كل فتحة أنف`, 'Nasal');
    add(`${n} puff${n > 1 ? 's' : ''}`, n === 1 ? 'بخة واحدة' : `${n} بخات`, 'Inhaler');
  }
  for (const n of [1, 2]) {
    add(`${n} sachet${n > 1 ? 's' : ''}`, n === 1 ? 'كيس واحد' : 'كيسان', 'Sachet');
    add(`${n} suppositor${n > 1 ? 'ies' : 'y'}`, n === 1 ? 'تحميلة واحدة' : 'تحميلتان', 'Suppository');
    add(`${n} ampoule${n > 1 ? 's' : ''}`, n === 1 ? 'أمبولة واحدة' : 'أمبولتان', 'Injection');
    add(`${n} vial${n > 1 ? 's' : ''}`, n === 1 ? 'فيال واحد' : 'فيالان', 'Injection');
  }
  for (const mg of ['0.25', '0.5', '1', '2', '2.5', '4', '5', '7.5', '10', '12.5', '20', '25', '40', '50', '75', '80', '100', '125', '150', '200', '250', '300', '400', '500', '600', '750', '800', '875', '1000']) {
    add(`${mg} mg`, `${mg} ملغ`, 'Strength');
  }
  for (const g of ['1', '1.5', '2']) add(`${g} g`, `${g} غرام`, 'Strength');
  for (const mcg of ['25', '50', '75', '88', '100', '112', '125', '150', '200']) add(`${mcg} mcg`, `${mcg} ميكروغرام`, 'Strength');
  for (const k of ['5', '7.5', '10', '12.5', '15', '20', '25', '30', '40', '45', '50']) add(`${k} mg/kg`, `${k} ملغ/كغ`, 'Weight-based');
  for (let u = 2; u <= 60; u += 2) add(`${u} units`, `${u} وحدة`, 'Insulin');
  add('Thin layer', 'طبقة رقيقة', 'Topical');
  add('Fingertip unit', 'مقدار رأس الإصبع', 'Topical');
  add('Pea-sized amount', 'مقدار حبة البازلاء', 'Topical');
  add('Apply to the affected area', 'يوضع على المنطقة المصابة', 'Topical');
  add('1 patch', 'لصقة واحدة', 'Patch');
  add('1 pen dose', 'جرعة قلم واحدة', 'Injection');
  return out;
}

export function buildFrequency() {
  const out = [];
  const add = (e, a, b) => out.push([e, a, b]);
  const base = [
    ['Once daily (OD)', 'مرة واحدة يومياً'], ['Twice daily (BID)', 'مرتان يومياً'],
    ['Three times daily (TID)', '3 مرات يومياً'], ['Four times daily (QID)', '4 مرات يومياً'],
    ['Once daily in the morning', 'مرة يومياً صباحاً'], ['Once daily at night', 'مرة يومياً مساءً'],
    ['At bedtime (HS)', 'قبل النوم'], ['Every other day', 'يوم بعد يوم'], ['Once weekly', 'مرة أسبوعياً'],
    ['Twice weekly', 'مرتان أسبوعياً'], ['Three times weekly', '3 مرات أسبوعياً'], ['Once every 2 weeks', 'مرة كل أسبوعين'],
    ['Once monthly', 'مرة شهرياً'], ['Once every 3 months', 'مرة كل 3 أشهر'], ['Once every 6 months', 'مرة كل 6 أشهر'],
    ['Single dose (STAT)', 'جرعة واحدة فورية'], ['As needed (PRN)', 'عند اللزوم'],
  ];
  for (const [e, a] of base) add(e, a, 'Frequency');
  for (const h of [1, 2, 3, 4, 6, 8, 12, 24, 36, 48, 72]) {
    add(h === 1 ? "Every hour" : `Every ${h} hours`, `كل ${arCount(h, ['ساعة', 'ساعتين', 'ساعات', 'ساعة'])}`, 'Interval');
    add(h === 1 ? "Every hour as needed" : `Every ${h} hours as needed`, `كل ${arCount(h, ['ساعة', 'ساعتين', 'ساعات', 'ساعة'])} عند اللزوم`, 'Interval');
  }
  const meals = [['before meals', 'قبل الأكل'], ['after meals', 'بعد الأكل'], ['with meals', 'مع الأكل'], ['on an empty stomach', 'على معدة فارغة']];
  for (const [e, a] of base.slice(0, 4)) for (const [m, mAr] of meals) add(`${e} ${m}`, `${a} ${mAr}`, 'With food');
  add('30 minutes before breakfast', 'قبل الإفطار بنصف ساعة', 'With food');
  const prn = [
    ['pain', 'الألم'], ['fever', 'الحرارة'], ['nausea', 'الغثيان'], ['vomiting', 'التقيؤ'], ['wheezing', 'الصفير'],
    ['shortness of breath', 'ضيق النفس'], ['itching', 'الحكة'], ['insomnia', 'الأرق'], ['anxiety', 'القلق'],
    ['heartburn', 'الحرقة'], ['diarrhea', 'الإسهال'], ['constipation', 'الإمساك'], ['chest pain', 'ألم الصدر'],
    ['cough', 'السعال'], ['headache', 'الصداع'], ['muscle spasm', 'التشنج العضلي'],
  ];
  for (const [e, a] of prn) {
    add(`As needed for ${e}`, `عند اللزوم ${li(a)}`, 'PRN');
    for (const h of [4, 6, 8]) add(`Every ${h} hours as needed for ${e}`, `كل ${h} ساعات عند اللزوم ${li(a)}`, 'PRN');
  }
  return out;
}

export function buildRoute() {
  return [
    ['Oral (PO)', 'عن طريق الفم'], ['Sublingual', 'تحت اللسان'], ['Buccal', 'بين الخد واللثة'],
    ['Intravenous (IV)', 'وريدي'], ['IV infusion', 'تسريب وريدي'], ['IV push', 'حقن وريدي مباشر'],
    ['Intramuscular (IM)', 'عضلي'], ['Subcutaneous (SC)', 'تحت الجلد'], ['Intradermal', 'داخل الأدمة'],
    ['Topical', 'موضعي على الجلد'], ['Transdermal patch', 'لصقة عبر الجلد'], ['Inhaled', 'استنشاق'],
    ['Inhaled via spacer', 'استنشاق بالحجرة الموزعة'], ['Nebulized', 'تبخير (نيبولايزر)'],
    ['Intranasal', 'عن طريق الأنف'], ['Eye (ophthalmic)', 'في العين'], ['Ear (otic)', 'في الأذن'],
    ['Rectal', 'شرجي'], ['Vaginal', 'مهبلي'], ['Mouthwash / gargle', 'غسول فم / غرغرة'],
    ['Intra-articular', 'داخل المفصل'], ['Intralesional', 'داخل الآفة'], ['Nasogastric tube', 'عبر أنبوب أنفي معدي'],
    ['Chewed', 'يمضغ'], ['Dissolved in water', 'يذاب في الماء'], ['Scalp application', 'على فروة الرأس'],
  ].map(([e, a]) => [e, a, 'Route']);
}

export function buildDuration() {
  const out = [];
  for (let n = 1; n <= 30; n++) out.push([`${en(n, 'day')}`, arCount(n, AR_DAY), 'Days']);
  for (let n = 1; n <= 12; n++) out.push([`${en(n, 'week')}`, arCount(n, AR_WEEK), 'Weeks']);
  for (let n = 1; n <= 12; n++) out.push([`${en(n, 'month')}`, arCount(n, AR_MONTH), 'Months']);
  for (const [e, a] of [
    ['Single dose', 'جرعة واحدة'], ['Until the next visit', 'لحين المراجعة القادمة'], ['Until symptoms resolve', 'لحين زوال الأعراض'],
    ['Long-term (continuous)', 'علاج مستمر طويل الأمد'], ['Complete the full course', 'إكمال العلاج كاملاً'],
    ['Until the bottle is finished', 'لحين انتهاء العبوة'], ['As advised', 'حسب التوجيه'], ['1 year', 'سنة واحدة'],
  ]) out.push([e, a, 'Course']);
  return out;
}

// ---------- Labs: specimen-based microbiology ----------
const SPECIMENS = [
  ['urine (midstream)', 'البول (منتصف الدفق)'], ['blood', 'الدم'], ['sputum', 'البلغم'], ['throat swab', 'مسحة الحلق'],
  ['nasal swab', 'مسحة الأنف'], ['nasopharyngeal swab', 'مسحة البلعوم الأنفي'], ['ear swab', 'مسحة الأذن'],
  ['eye swab', 'مسحة العين'], ['wound swab', 'مسحة الجرح'], ['pus', 'القيح'], ['stool', 'البراز'],
  ['high vaginal swab', 'مسحة مهبلية عالية'], ['endocervical swab', 'مسحة عنق الرحم'], ['urethral swab', 'مسحة الإحليل'],
  ['semen', 'السائل المنوي'], ['CSF', 'السائل الدماغي الشوكي'], ['pleural fluid', 'السائل الجنبي'],
  ['ascitic fluid', 'سائل الاستسقاء'], ['synovial fluid', 'السائل الزلالي'], ['catheter tip', 'طرف القسطرة'],
  ['skin scraping', 'كشط الجلد'], ['nail clipping', 'قصاصة الظفر'], ['hair sample', 'عينة الشعر'],
  ['tissue biopsy', 'خزعة نسيجية'], ['bronchoalveolar lavage', 'غسيل القصبات'], ['breast milk', 'حليب الثدي'],
];
const MICRO_TESTS = [
  ['Culture and sensitivity', 'زراعة وحساسية'], ['Gram stain', 'صبغة غرام'], ['Fungal culture', 'زراعة فطرية'],
  ['KOH preparation', 'فحص هيدروكسيد البوتاسيوم'], ['AFB smear (ZN stain)', 'لطاخة العصيات الصامدة للحمض'],
  ['AFB culture', 'زراعة العصيات الصامدة للحمض'], ['Microscopy', 'فحص مجهري'],
];
const SEROLOGY = [
  ['Brucella', 'البروسيلا'], ['Toxoplasma', 'التوكسوبلازما'], ['Cytomegalovirus (CMV)', 'الفيروس المضخم للخلايا'],
  ['Rubella', 'الحصبة الألمانية'], ['Epstein-Barr virus (EBV)', 'فيروس إبشتاين بار'], ['Herpes simplex virus 1', 'فيروس الهربس البسيط 1'],
  ['Herpes simplex virus 2', 'فيروس الهربس البسيط 2'], ['Varicella zoster virus', 'فيروس الحماق النطاقي'], ['Measles', 'الحصبة'],
  ['Mumps', 'النكاف'], ['Hepatitis A', 'التهاب الكبد A'], ['Hepatitis E', 'التهاب الكبد E'], ['Dengue', 'حمى الضنك'],
  ['Mycoplasma pneumoniae', 'المفطورة الرئوية'], ['Chlamydia pneumoniae', 'المتدثرة الرئوية'], ['Leishmania', 'الليشمانيا'],
  ['Hydatid (Echinococcus)', 'الأكياس المائية'], ['Helicobacter pylori', 'الملوية البوابية'], ['Parvovirus B19', 'الفيروس الصغير B19'],
  ['Salmonella typhi', 'السالمونيلا التيفية'], ['Coxsackie virus', 'فيروس كوكساكي'], ['Schistosoma', 'البلهارسيا'],
  ['Entamoeba histolytica', 'الأميبا الحالة للنسج'], ['Borrelia (Lyme)', 'البوريليا (لايم)'], ['Leptospira', 'اللولبية النحيفة'],
];
const SERO_KINDS = [['IgM', 'IgM'], ['IgG', 'IgG'], ['IgG and IgM', 'IgG و IgM'], ['PCR', 'PCR']];

export function moreLabs() {
  const out = [];
  for (const [t, tAr] of MICRO_TESTS) for (const [s, sAr] of SPECIMENS) out.push([`${t} — ${s}`, `${tAr} — ${sAr}`, 'Microbiology']);
  for (const [o, oAr] of SEROLOGY) for (const [k, kAr] of SERO_KINDS) out.push([`${o} ${k}`, `${oAr} ${kAr}`, 'Serology']);
  return out;
}

// ---------- Procedures by site ----------
const PROC_SITES = [
  ['scalp', 'فروة الرأس'], ['face', 'الوجه'], ['forehead', 'الجبهة'], ['eyelid', 'الجفن'], ['nose', 'الأنف'],
  ['lip', 'الشفة'], ['ear', 'الأذن'], ['neck', 'الرقبة'], ['chest wall', 'جدار الصدر'], ['breast', 'الثدي'],
  ['axilla', 'الإبط'], ['back', 'الظهر'], ['abdominal wall', 'جدار البطن'], ['groin', 'المغبن'],
  ['buttock', 'الإلية'], ['perianal region', 'حول الشرج'], ['upper arm', 'العضد'], ['forearm', 'الساعد'],
  ['hand', 'اليد'], ['finger', 'الإصبع'], ['thigh', 'الفخذ'], ['knee', 'الركبة'], ['leg', 'الساق'],
  ['ankle', 'الكاحل'], ['foot', 'القدم'], ['toe', 'إصبع القدم'],
];
const SITE_PROCS = [
  ['Suturing of laceration', 'خياطة جرح متهتك في'], ['Wound debridement', 'تنظيف وإزالة أنسجة ميتة من جرح في'],
  ['Wound dressing', 'تضميد جرح في'], ['Incision and drainage of abscess', 'شق وتصريف خراج في'],
  ['Excision of skin lesion', 'استئصال آفة جلدية من'], ['Excision of lipoma', 'استئصال ورم شحمي من'],
  ['Excision of sebaceous cyst', 'استئصال كيس دهني من'], ['Punch biopsy', 'خزعة ثاقبة من'],
  ['Shave biopsy', 'خزعة حلاقة من'], ['Cryotherapy of wart', 'كي الثآليل بالتبريد في'],
  ['Electrocautery of skin lesion', 'كي كهربائي لآفة جلدية في'], ['Removal of foreign body', 'إزالة جسم غريب من'],
  ['Local anesthetic infiltration', 'تخدير موضعي ارتشاحي في'], ['Suture removal', 'إزالة الغرز من'],
];

export function moreProcedures() {
  const out = [];
  for (const [p, pAr] of SITE_PROCS) for (const [s, sAr] of PROC_SITES) out.push([`${p} — ${s}`, `${pAr} ${sAr}`, 'Minor surgery']);
  return out;
}

// ---------- Referral reasons and report lines ----------
export function extendReferralReasons() {
  const out = [];
  for (const [c, cAr] of CHRONIC_CONDITIONS) {
    out.push([`Evaluation and management of ${c}`, `تقييم ومتابعة ${cAr}`, 'Referral']);
    out.push([`Optimization of treatment for ${c}`, `تحسين علاج ${cAr}`, 'Referral']);
    out.push([`Specialist opinion regarding ${c}`, `رأي اختصاصي بخصوص ${cAr}`, 'Referral']);
    out.push([`Poorly controlled ${c}`, `${cAr} غير مسيطر عليه`, 'Referral']);
  }
  for (const [sym, symAr] of SYMPTOMS) out.push([`Further evaluation of ${sym}`, `تقييم إضافي ${li(symAr)}`, 'Referral']);
  return out;
}

export function extendReports() {
  const out = [];
  for (let n = 1; n <= 30; n++) {
    out.push([`Sick leave granted for ${en(n, 'day')}`, `منحت إجازة مرضية لمدة ${arCount(n, AR_DAY)}`, 'Sick leave']);
    out.push([`Patient advised rest for ${en(n, 'day')}`, `نصح المريض بالراحة لمدة ${arCount(n, AR_DAY)}`, 'Rest']);
  }
  for (const n of [1, 2, 3, 4, 6]) {
    out.push([`Sick leave granted for ${en(n, 'week')}`, `منحت إجازة مرضية لمدة ${arCount(n, AR_WEEK)}`, 'Sick leave']);
    out.push([`Follow-up after ${en(n, 'week')}`, `المراجعة بعد ${arCount(n, AR_WEEK)}`, 'Follow-up']);
  }
  for (const [c, cAr] of CHRONIC_CONDITIONS) {
    out.push([`The patient is a known case of ${c} under regular follow-up`, `المريض معروف بـ${cAr} ويخضع لمتابعة منتظمة`, 'Report']);
    out.push([`The patient was diagnosed with ${c}`, `تم تشخيص المريض بـ${cAr}`, 'Report']);
  }
  return out;
}
