// src/lib/arabic-normalizer.ts
// Bilingual Arabic/English clinical text normalizer, Iraqi dialect mapper & de-identification helper

const ARABIC_DIACRITICS_REGEX = /[\u064B-\u065F\u0670\u06D6-\u06ED]/g;
const TATWEEL_REGEX = /\u0640/g;

/**
 * Normalizes Arabic & Latin text for high-recall medical search and typeahead:
 * - Strips tashkeel/diacritics & tatweel
 * - Normalizes alef variants (أ إ آ ٱ -> ا)
 * - Normalizes teh marbuta (ة -> ه) and alef maksura (ى -> ي)
 * - Normalizes Iraqi/Persian keyboard variants (گ -> ك, پ -> ب, چ -> ج, ي/ی -> ي)
 * - Converts Arabic-Indic digits (٠-٩) to Western digits (0-9)
 */
export function normalizeMedicalText(input: string): string {
  if (!input) return '';

  return input
    .toLowerCase()
    .replace(ARABIC_DIACRITICS_REGEX, '')
    .replace(TATWEEL_REGEX, '')
    .replace(/[أإآٱ]/g, 'ا')
    .replace(/ة/g, 'ه')
    .replace(/[ىی]/g, 'ي')
    .replace(/[گک]/g, 'ك')
    .replace(/پ/g, 'ب')
    .replace(/چ/g, 'ج')
    .replace(/ڤ/g, 'ف')
    .replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x0660))
    .replace(/[۰-۹]/g, (d) => String(d.charCodeAt(0) - 0x06f0))
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Common Arabic/Iraqi phonetic transliterations to English clinical stems
 * so physicians typing either Arabic or English find medications, labs, and diagnoses seamlessly.
 */
export const BILINGUAL_MEDICAL_ALIASES: Record<string, string[]> = {
  اوكمنتين: ['augmentin', 'amoxicillin/clavulanate', 'co-amoxiclav'],
  اموكسيل: ['amoxicillin', 'amoxil'],
  بنادول: ['paracetamol', 'acetaminophen', 'panadol'],
  بروفين: ['ibuprofen', 'brufen'],
  فولتارين: ['diclofenac', 'voltaren'],
  اوميبرازول: ['omeprazole', 'losec'],
  ايزوميبرازول: ['esomeprazole', 'nexium'],
  ميتفورمين: ['metformin', 'glucophage'],
  كلوكوفاج: ['metformin', 'glucophage'],
  كونكور: ['bisoprolol', 'concor'],
  املوديبين: ['amlodipine', 'norvasc'],
  اتورفاستاتين: ['atorvastatin', 'lipitor'],
  ازيثرومايسين: ['azithromycin', 'zithromax'],
  سيبروفلوكساسين: ['ciprofloxacin', 'cipro'],
  سيفتركسون: ['ceftriaxone', 'rocephin'],
  لعبان: ['nausea', 'غثيان'],
  سخونه: ['fever', 'حمى', 'ارتفاع حرارة'],
  كحه: ['cough', 'سعال'],
  قحه: ['cough', 'سعال'],
  خفقان: ['palpitations', 'تسارع ضربات القلب'],
  ضيق: ['dyspnea', 'shortness of breath', 'ضيق نفس'],
  مغص: ['abdominal pain', 'colic', 'ألم بطني'],
  دوخه: ['dizziness', 'vertigo', 'دوار'],
  صداع: ['headache', 'migraine'],
  سكر: ['diabetes', 'rbs', 'hba1c', 'fbs'],
  ضغط: ['hypertension', 'htn', 'blood pressure'],
  سونار: ['ultrasound', 'us', 'abdominal ultrasound'],
  مفراس: ['ct scan', 'computed tomography'],
  رنين: ['mri', 'magnetic resonance imaging'],
  اشعه: ['x-ray', 'cxr', 'radiograph'],
  تخطيط: ['ecg', '12-lead ecg', 'electrocardiogram'],
  ايكو: ['echocardiography', 'echo', 'tte'],
  زرع: ['culture', 'culture & sensitivity', 'biopsy', 'histopathology'],
  خزعه: ['biopsy', 'histopathology', 'fnac'],
};

/**
 * Expands a search query with normalized bilingual aliases for cross-script matching.
 */
export function expandMedicalQueryTerms(rawQuery: string): string[] {
  const norm = normalizeMedicalText(rawQuery);
  if (!norm) return [];

  const expanded = new Set<string>([norm]);
  for (const [aliasKey, targets] of Object.entries(BILINGUAL_MEDICAL_ALIASES)) {
    const normKey = normalizeMedicalText(aliasKey);
    if (normKey.startsWith(norm) || norm.includes(normKey)) {
      targets.forEach((t) => expanded.add(normalizeMedicalText(t)));
    }
    for (const t of targets) {
      const normTarget = normalizeMedicalText(t);
      if (normTarget.startsWith(norm)) {
        expanded.add(normKey);
      }
    }
  }
  return Array.from(expanded);
}

/**
 * Iraqi colloquial -> formal medical reference map used by both client hints and AI Scribe prompt.
 */
export const IRAQI_CLINICAL_GLOSSARY: Array<{
  colloquial: string;
  formalAr: string;
  formalEn: string;
}> = [
  { colloquial: 'لعبان نفس / تلوع نفسه', formalAr: 'غثيان', formalEn: 'Nausea' },
  { colloquial: 'تقيؤ / ذب من بطنه', formalAr: 'إقياء', formalEn: 'Vomiting' },
  { colloquial: 'گحة ببلغم / كحة رطبة', formalAr: 'سعال منتج للبلغم', formalEn: 'Productive cough' },
  { colloquial: 'گحة ناشفة', formalAr: 'سعال جاف', formalEn: 'Dry cough' },
  { colloquial: 'ضيق نفس / اختناگ', formalAr: 'ضيق التنفس (زلة تنفسية)', formalEn: 'Dyspnea' },
  { colloquial: 'دگة قلب / رفرفة', formalAr: 'خفقان القلب', formalEn: 'Palpitations' },
  { colloquial: 'سخونة / حرارة', formalAr: 'حمى / ارتفاع درجة الحرارة', formalEn: 'Fever' },
  { colloquial: 'قشعريرة / رجفة', formalAr: 'قشعريرة ونوافض', formalEn: 'Chills and rigors' },
  { colloquial: 'مغص / ألم ببطنه', formalAr: 'ألم بطني مغصي', formalEn: 'Colicky abdominal pain' },
  { colloquial: 'حرگة بالمعدة / حموضة', formalAr: 'حرقة الفؤاد / ارتجاع معدي', formalEn: 'Epigastric burning / Heartburn' },
  { colloquial: 'حرگة بالإدرار', formalAr: 'عسر التبول', formalEn: 'Dysuria' },
  { colloquial: 'دوخة / يفتر راسه', formalAr: 'دوار', formalEn: 'Dizziness / Vertigo' },
  { colloquial: 'خدران / تنمل', formalAr: 'تنميل / مذل', formalEn: 'Paresthesia / Numbness' },
  { colloquial: 'مفراس', formalAr: 'تصوير مقطعي محوسب', formalEn: 'CT Scan' },
  { colloquial: 'رنين', formalAr: 'تصوير بالرنين المغناطيسي', formalEn: 'MRI' },
  { colloquial: 'سونار', formalAr: 'تصوير بالموجات فوق الصوتية', formalEn: 'Ultrasound' },
];

/**
 * Strips directly identifiable patient information (names, phone numbers, file IDs)
 * before sending clinical context to external AI providers.
 */
export function deidentifyClinicalContext(
  context: Record<string, unknown>
): Record<string, unknown> {
  const blockedKeys = new Set([
    'patientName',
    'fullName',
    'name',
    'phone',
    'patientPhone',
    'mobile',
    'email',
    'address',
    'nationalId',
    'patientId',
    'fileNumber',
  ]);

  const sanitized: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(context || {})) {
    if (blockedKeys.has(key)) continue;
    if (typeof value === 'string') {
      // Mask Iraqi phone numbers (07xxxxxxxxx or +9647xxxxxxxxx)
      sanitized[key] = value.replace(/(?:\+?964|0)7\d{9}/g, '[PHONE_REDACTED]');
    } else {
      sanitized[key] = value;
    }
  }
  return sanitized;
}
