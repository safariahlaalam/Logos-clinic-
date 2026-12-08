// Legacy patient import: target fields, header auto-mapping, and value normalization.
// Pure (no DOM, no Node APIs) so the browser preview and the server validation agree.

export type ImportFieldId =
  | 'fullName'
  | 'namePart'
  | 'phone'
  | 'phone2'
  | 'gender'
  | 'dateOfBirth'
  | 'age'
  | 'bloodGroup'
  | 'weightKg'
  | 'address'
  | 'allergies'
  | 'chronicConditions'
  | 'currentMedications'
  | 'legacyId'
  | 'lastVisitDate'
  | 'registeredDate'
  | 'notes'
  | 'ignore';

export interface ImportFieldDef {
  id: ImportFieldId;
  ar: string;
  en: string;
  /** Several columns may map here (their values are combined). */
  multi: boolean;
}

export const IMPORT_FIELDS: ImportFieldDef[] = [
  { id: 'fullName', ar: 'الاسم الكامل', en: 'Full name', multi: false },
  { id: 'namePart', ar: 'جزء من الاسم (أول/أب/جد/لقب)', en: 'Name part (first/father/…/family)', multi: true },
  { id: 'phone', ar: 'رقم الهاتف', en: 'Phone', multi: false },
  { id: 'phone2', ar: 'هاتف إضافي', en: 'Second phone', multi: false },
  { id: 'gender', ar: 'الجنس', en: 'Sex', multi: false },
  { id: 'dateOfBirth', ar: 'تاريخ الميلاد', en: 'Date of birth', multi: false },
  { id: 'age', ar: 'العمر', en: 'Age', multi: false },
  { id: 'bloodGroup', ar: 'فصيلة الدم', en: 'Blood group', multi: false },
  { id: 'weightKg', ar: 'الوزن (كغ)', en: 'Weight (kg)', multi: false },
  { id: 'address', ar: 'العنوان', en: 'Address', multi: true },
  { id: 'allergies', ar: 'الحساسية', en: 'Allergies', multi: true },
  { id: 'chronicConditions', ar: 'الأمراض المزمنة / التاريخ المرضي', en: 'Chronic conditions / history', multi: true },
  { id: 'currentMedications', ar: 'الأدوية الحالية', en: 'Current medications', multi: true },
  { id: 'legacyId', ar: 'رقم الملف في النظام القديم', en: 'File number in old system', multi: false },
  { id: 'lastVisitDate', ar: 'تاريخ آخر زيارة', en: 'Last visit date', multi: false },
  { id: 'registeredDate', ar: 'تاريخ التسجيل / فتح الملف', en: 'Registration date (file opened)', multi: false },
  { id: 'notes', ar: 'ملاحظات (تُحفظ مع اسم العمود)', en: 'Notes (kept with column name)', multi: true },
  { id: 'ignore', ar: 'تجاهل هذا العمود', en: 'Ignore this column', multi: true },
];

const ARABIC_DIGITS = /[٠-٩۰-۹]/g;
export function latinDigits(s: string): string {
  return s.replace(ARABIC_DIGITS, (d) => {
    const c = d.charCodeAt(0);
    return String(c >= 0x06f0 ? c - 0x06f0 : c - 0x0660);
  });
}

/** Lowercase, unify Arabic letter variants, strip punctuation; for header matching and duplicate checks. */
export function foldText(s: string): string {
  return latinDigits(String(s ?? ''))
    .toLowerCase()
    .replace(/[ً-ٰٟـ]/g, '') // harakat, tatweel
    .replace(/[أإآٱ]/g, 'ا')
    .replace(/ى/g, 'ي')
    .replace(/ة/g, 'ه')
    .replace(/ؤ/g, 'و')
    .replace(/ئ/g, 'ي')
    .replace(/[_\-./\\:()[\]{}#*'"`،,;؛|]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

// Header synonyms (folded). Order matters: more specific fields first.
const HEADER_RULES: Array<[ImportFieldId, RegExp]> = [
  ['phone2', /^(phone ?2|mobile ?2|second (phone|mobile)|alt(ernate)? phone|هاتف ?2|هاتف (اخر|ثاني|اضافي)|موبايل ?2|رقم (اخر|ثاني))$/],
  ['registeredDate', /(regist|created|date added|added (on|date)|open(ed)? (on|date)|file (open|date)|تاريخ (التسجيل|فتح|الاضافه|الادخال)|فتح الملف|الاضافه|التسجيل)/],
  ['lastVisitDate', /(last ?visit|visit date|آخر زياره|اخر زياره|اخر مراجعه|تاريخ (الزياره|المراجعه|اخر))/],
  ['dateOfBirth', /(dob|birth|b ?date|date of birth|تاريخ (الميلاد|الولاده)|المواليد|مواليد|الميلاد)/],
  ['namePart', /^(name )?(first|last|middle|given|family|father|grand ?father|surname)( ?name)?$/],
  ['legacyId', /^(id|pid|pno|serial|file|fileno|no|number|file ?(no|number|id)?|patient ?(id|no|number|code)|mrn|record ?(no|id)|code|رقم (الملف|المريض|السجل|الاضباره)|الرقم|ت|تسلسل|رقم|كود|الكود|رقم الحاله)$/],
  ['phone', /(phone|mobile|tel|cell|whats ?app|contact|هاتف|موبايل|جوال|الهاتف|رقم الهاتف|تلفون|واتساب|واتس)/],
  ['gender', /^(sex|gender|الجنس|جنس|النوع)$/],
  ['age', /^(age|years|العمر|عمر|السن)( ?\(?(years|سنه|سنوات)\)?)?$/],
  ['bloodGroup', /(blood|فصيله|زمره)/],
  ['weightKg', /(weight|wt|الوزن|وزن)/],
  ['address', /(address|city|area|district|governorate|province|street|العنوان|عنوان|السكن|المنطقه|المدينه|المحافظه|الحي|محل السكن)/],
  ['allergies', /(allerg|حساسيه|تحسس)/],
  ['currentMedications', /(medication|medicine|drugs?|treatment|الادويه|ادويه|العلاج|علاج|الدواء)/],
  ['chronicConditions', /(chronic|history|past ?(medical)?|pmh|condition|disease|diagnos|الامراض|مرض|مزمن|التاريخ المرضي|السوابق|التشخيص)/],
  ['namePart', /^(first ?name|given ?name|father|grand ?father|middle ?name|last ?name|family ?name|surname|الاسم الاول|اسم الاب|اسم الجد|اللقب|الكنيه|العشيره)$/],
  ['fullName', /(name|patient|full ?name|الاسم|اسم|المريض|اسم المريض|الاسم الكامل|الاسم الثلاثي|الاسم الرباعي)/],
  ['notes', /(note|remark|comment|ملاحظ|تعليق|ملاحظات)/],
];

export function guessFieldFromHeader(header: string): ImportFieldId | null {
  const h = foldText(header);
  if (!h) return null;
  for (const [field, re] of HEADER_RULES) if (re.test(h)) return field;
  return null;
}

// ---------- value normalizers ----------

/** Iraqi mobiles to 07XXXXXXXXX; other numbers kept as digits (with leading +). Null if not a phone. */
export function normalizePhone(raw: string): string | null {
  let s = latinDigits(String(raw ?? '')).trim();
  if (!s) return null;
  if (/e\+?\d+$/i.test(s) && !Number.isNaN(Number(s))) s = Number(s).toFixed(0); // Excel scientific
  const plus = s.startsWith('+');
  let d = s.replace(/\D/g, '');
  if (d.startsWith('00')) d = d.slice(2);
  if (d.startsWith('964') && d.length >= 12) d = '0' + d.slice(3);
  if (d.length === 10 && d.startsWith('7')) d = '0' + d; // Excel dropped the leading 0
  if (/^07\d{9}$/.test(d)) return d;
  if (d.length >= 7 && d.length <= 15) return (plus ? '+' : '') + d;
  return null;
}

export function normalizeGender(raw: string): 'male' | 'female' | null {
  const v = foldText(raw);
  if (!v) return null;
  if (/^(m|male|man|boy|ذكر|ذ|رجل|ولد|صبي)$/.test(v)) return 'male';
  if (/^(f|female|woman|girl|انثي|انثى|ا|امراه|بنت|طفله|سيده)$/.test(v)) return 'female';
  return null;
}

const pad = (n: number) => String(n).padStart(2, '0');
function isoIfValid(y: number, m: number, d: number): string | null {
  if (y < 1900 || y > 2100 || m < 1 || m > 12 || d < 1 || d > 31) return null;
  const dt = new Date(Date.UTC(y, m - 1, d));
  if (dt.getUTCMonth() !== m - 1) return null;
  return `${y}-${pad(m)}-${pad(d)}`;
}

/** Excel serial day (1900 system) to ISO date. */
export function excelSerialToIso(serial: number): string | null {
  if (!Number.isFinite(serial) || serial < 1 || serial > 80000) return null;
  const ms = Math.round((serial - 25569) * 86400000);
  const dt = new Date(ms);
  return isoIfValid(dt.getUTCFullYear(), dt.getUTCMonth() + 1, dt.getUTCDate());
}

/**
 * Dates as written in Iraqi clinics: day first (DD/MM/YYYY) unless the first part
 * cannot be a day. Also ISO, Excel serials and year-only ("1985" → 1985-07-01, flagged).
 */
export function normalizeDate(raw: string): { iso: string; approximate?: boolean } | null {
  const s = latinDigits(String(raw ?? '')).trim();
  if (!s) return null;
  let m = s.match(/^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})/);
  if (m) {
    const iso = isoIfValid(+m[1], +m[2], +m[3]);
    return iso ? { iso } : null;
  }
  m = s.match(/^(\d{1,2})[-/.](\d{1,2})[-/.](\d{2,4})/);
  if (m) {
    let a = +m[1], b = +m[2], y = +m[3];
    if (y < 100) y += y > (new Date().getFullYear() % 100) ? 1900 : 2000;
    if (a > 12 && b <= 12) return wrap(isoIfValid(y, b, a));
    if (b > 12 && a <= 12) return wrap(isoIfValid(y, a, b));
    return wrap(isoIfValid(y, b, a)); // ambiguous: day first
  }
  if (/^\d{4}$/.test(s)) return wrap(isoIfValid(+s, 7, 1), true);
  if (/^\d{4,5}(\.\d+)?$/.test(s)) return wrap(excelSerialToIso(Number(s)));
  const t = Date.parse(s);
  if (!Number.isNaN(t)) {
    const d = new Date(t);
    return wrap(isoIfValid(d.getFullYear(), d.getMonth() + 1, d.getDate()));
  }
  return null;
  function wrap(iso: string | null, approximate?: boolean) {
    return iso ? (approximate ? { iso, approximate } : { iso }) : null;
  }
}

/** "35", "35 سنة", "6 months", "٣ أشهر", "10 days", "2y". */
export function normalizeAge(raw: string): { value: number; unit: 'years' | 'months' | 'days' } | null {
  const s = foldText(raw);
  const m = s.match(/(\d+(?:\.\d+)?)/);
  if (!m) return null;
  const value = Number(m[1]);
  let unit: 'years' | 'months' | 'days' = 'years';
  if (/(month|mo\b|شهر|اشهر|شهور)/.test(s)) unit = 'months';
  else if (/(day|يوم|ايام)/.test(s)) unit = 'days';
  const max = unit === 'years' ? 125 : unit === 'months' ? 60 : 120;
  if (!(value >= 0 && value <= max)) return null;
  return { value: unit === 'years' ? Math.round(value) : Math.round(value), unit };
}

export function normalizeBloodGroup(raw: string): string | null {
  const s = latinDigits(String(raw ?? '')).toUpperCase().replace(/\s+/g, '').replace('POS', '+').replace('NEG', '-').replace(/موجب/g, '+').replace(/سالب/g, '-');
  const m = s.match(/^(AB|A|B|O|0)([+-])$/);
  return m ? `${m[1] === '0' ? 'O' : m[1]}${m[2]}` : null;
}

export function splitList(raw: string): string[] {
  const s = String(raw ?? '').trim();
  if (!s || /^(none|nil|no|n\/a|na|-|لا|لايوجد|لا يوجد|لا توجد|غير موجود|سلبي)$/i.test(s)) return [];
  return s
    .split(/\s*(?:[,،;؛|\n/]| و | and )\s*/)
    .map((x) => x.trim())
    .filter((x) => x && x.length <= 120)
    .slice(0, 30);
}

export function cleanName(raw: string): string {
  return String(raw ?? '').replace(/\s+/g, ' ').replace(/^[\s\-–_.]+|[\s\-–_.]+$/g, '').trim();
}

// ---------- row → patient ----------

export interface ImportedPatientInput {
  fullName: string;
  phone?: string;
  gender?: 'male' | 'female';
  dateOfBirth?: string;
  age?: number;
  ageUnit?: 'years' | 'months' | 'days';
  bloodGroup?: string;
  weightKg?: number;
  address?: string;
  allergies: string[];
  chronicConditions: string[];
  currentMedications: string[];
  legacyId?: string;
  lastVisitDate?: string;
  /** YYYY-MM-DD the patient was registered in the previous system. */
  originalCreatedAt?: string;
  notes?: string;
}

export interface RowIssue {
  level: 'error' | 'warning';
  ar: string;
  en: string;
}

export type ColumnMapping = ImportFieldId[]; // one entry per column

/** Turns one table row into a patient using the column mapping. */
export function rowToPatient(row: string[], headers: string[], mapping: ColumnMapping): { patient: ImportedPatientInput; issues: RowIssue[] } {
  const issues: RowIssue[] = [];
  const get = (f: ImportFieldId) => mapping.map((m, i) => (m === f ? String(row[i] ?? '').trim() : '')).filter(Boolean);
  const first = (f: ImportFieldId) => get(f)[0] ?? '';

  const nameParts = get('namePart');
  const fullName = cleanName(first('fullName') || nameParts.join(' ')).slice(0, 120);
  const p: ImportedPatientInput = { fullName, allergies: [], chronicConditions: [], currentMedications: [] };
  if (!fullName) issues.push({ level: 'error', ar: 'الاسم فارغ', en: 'Name is empty' });
  else if (fullName.length < 2) issues.push({ level: 'error', ar: 'الاسم قصير جداً', en: 'Name too short' });

  const extraNotes: string[] = [];
  const phoneRaw = first('phone');
  if (phoneRaw) {
    const ph = normalizePhone(phoneRaw);
    if (ph) p.phone = ph;
    else {
      issues.push({ level: 'warning', ar: `رقم هاتف غير صالح: ${phoneRaw}`, en: `Invalid phone: ${phoneRaw}` });
      extraNotes.push(`هاتف (غير صالح): ${phoneRaw}`);
    }
  }
  const phone2 = first('phone2');
  if (phone2) {
    const ph2 = normalizePhone(phone2);
    if (!p.phone && ph2) p.phone = ph2;
    else extraNotes.push(`هاتف إضافي: ${ph2 ?? phone2}`);
  }

  const g = first('gender');
  if (g) {
    const ng = normalizeGender(g);
    if (ng) p.gender = ng;
    else issues.push({ level: 'warning', ar: `قيمة جنس غير مفهومة: ${g}`, en: `Unrecognized sex: ${g}` });
  }

  const dob = first('dateOfBirth');
  if (dob) {
    const d = normalizeDate(dob);
    if (d && d.iso <= new Date().toISOString().slice(0, 10)) {
      p.dateOfBirth = d.iso;
      if (d.approximate) issues.push({ level: 'warning', ar: `سنة الميلاد فقط (${dob})؛ اعتُبر 1 تموز`, en: `Year only (${dob}); set to 1 July` });
    } else issues.push({ level: 'warning', ar: `تاريخ ميلاد غير صالح: ${dob}`, en: `Invalid date of birth: ${dob}` });
  }
  const ageRaw = first('age');
  if (ageRaw && !p.dateOfBirth) {
    const a = normalizeAge(ageRaw);
    if (a) {
      p.age = a.value;
      p.ageUnit = a.unit;
    } else issues.push({ level: 'warning', ar: `عمر غير صالح: ${ageRaw}`, en: `Invalid age: ${ageRaw}` });
  }

  const bg = first('bloodGroup');
  if (bg) {
    const b = normalizeBloodGroup(bg);
    if (b) p.bloodGroup = b;
    else extraNotes.push(`فصيلة الدم: ${bg}`);
  }
  const w = first('weightKg');
  if (w) {
    const n = Number(latinDigits(w).replace(/[^\d.]/g, ''));
    if (n > 0.3 && n < 300) p.weightKg = Math.round(n * 10) / 10;
    else issues.push({ level: 'warning', ar: `وزن غير صالح: ${w}`, en: `Invalid weight: ${w}` });
  }

  const addr = get('address').join('، ');
  if (addr) p.address = addr.slice(0, 300);
  p.allergies = dedupe(get('allergies').flatMap(splitList));
  p.chronicConditions = dedupe(get('chronicConditions').flatMap(splitList));
  p.currentMedications = dedupe(get('currentMedications').flatMap(splitList));

  const legacy = first('legacyId');
  if (legacy) p.legacyId = latinDigits(legacy).slice(0, 60);
  const lv = first('lastVisitDate');
  if (lv) {
    const d = normalizeDate(lv);
    if (d) p.lastVisitDate = d.iso;
  }
  const reg = first('registeredDate');
  if (reg) {
    const d = normalizeDate(reg);
    if (d && d.iso <= new Date().toISOString().slice(0, 10)) p.originalCreatedAt = d.iso;
    else issues.push({ level: 'warning', ar: `تاريخ تسجيل غير صالح: ${reg}`, en: `Invalid registration date: ${reg}` });
  }

  mapping.forEach((m, i) => {
    const v = String(row[i] ?? '').trim();
    if (m === 'notes' && v) extraNotes.push(headers[i] ? `${headers[i]}: ${v}` : v);
  });
  if (extraNotes.length) p.notes = extraNotes.join('\n').slice(0, 4000);
  if (!p.phone && !p.dateOfBirth && p.age === undefined && !p.legacyId && fullName) {
    issues.push({ level: 'warning', ar: 'لا يوجد هاتف ولا عمر ولا رقم ملف؛ يصعب تمييز المريض', en: 'No phone, age or file number; hard to identify' });
  }
  return { patient: p, issues };
}

function dedupe(list: string[]): string[] {
  const seen = new Set<string>();
  return list.filter((x) => {
    const k = foldText(x);
    if (!k || seen.has(k)) return false;
    seen.add(k);
    return true;
  });
}

/** Keys used to detect the same person (name must match; phone alone is shared by families). */
export function duplicateKeys(p: { fullName: string; phone?: string; dateOfBirth?: string; legacyId?: string }): string[] {
  const name = foldText(p.fullName);
  const keys: string[] = [];
  if (p.legacyId) keys.push(`id:${foldText(p.legacyId)}`);
  if (name && p.phone) keys.push(`np:${name}|${p.phone.replace(/\D/g, '').slice(-9)}`);
  if (name && p.dateOfBirth) keys.push(`nd:${name}|${p.dateOfBirth}`);
  return keys;
}

/** Server-side re-validation of a patient coming from the browser. Throws on invalid input. */
export function sanitizeImportedPatient(raw: unknown): ImportedPatientInput {
  const r = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const str = (v: unknown, max: number) => (typeof v === 'string' ? v.trim().slice(0, max) : undefined) || undefined;
  const list = (v: unknown) => (Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string').map((x) => x.trim().slice(0, 120)).filter(Boolean).slice(0, 30) : []);
  const fullName = cleanName(str(r.fullName, 120) ?? '');
  if (fullName.length < 2) throw new Error('Patient name is required.');
  const out: ImportedPatientInput = { fullName, allergies: list(r.allergies), chronicConditions: list(r.chronicConditions), currentMedications: list(r.currentMedications) };
  const phone = str(r.phone, 20);
  if (phone) {
    const ph = normalizePhone(phone);
    if (ph) out.phone = ph;
  }
  if (r.gender === 'male' || r.gender === 'female') out.gender = r.gender;
  const dob = str(r.dateOfBirth, 10);
  if (dob && /^\d{4}-\d{2}-\d{2}$/.test(dob) && dob <= new Date().toISOString().slice(0, 10)) out.dateOfBirth = dob;
  if (typeof r.age === 'number' && r.age >= 0 && r.age <= 125) {
    out.age = Math.round(r.age);
    out.ageUnit = r.ageUnit === 'months' || r.ageUnit === 'days' ? r.ageUnit : 'years';
  }
  const bg = str(r.bloodGroup, 4);
  if (bg && /^(A|B|AB|O)[+-]$/.test(bg)) out.bloodGroup = bg;
  if (typeof r.weightKg === 'number' && r.weightKg > 0.3 && r.weightKg < 300) out.weightKg = r.weightKg;
  out.address = str(r.address, 300);
  out.legacyId = str(r.legacyId, 60);
  const lv = str(r.lastVisitDate, 10);
  if (lv && /^\d{4}-\d{2}-\d{2}$/.test(lv)) out.lastVisitDate = lv;
  const reg = str(r.originalCreatedAt, 10);
  if (reg && /^\d{4}-\d{2}-\d{2}$/.test(reg) && reg <= new Date().toISOString().slice(0, 10)) out.originalCreatedAt = reg;
  out.notes = str(r.notes, 4000);
  return out;
}

/** Guesses a column's meaning from its values (used when headers are missing or unclear). */
export function guessFieldFromValues(values: string[]): ImportFieldId | null {
  const v = values.map((x) => String(x ?? '').trim()).filter(Boolean).slice(0, 200);
  if (v.length < 3) return null;
  const share = (fn: (s: string) => boolean) => v.filter(fn).length / v.length;
  if (share((s) => /^07\d{9}$/.test(normalizePhone(s) ?? '')) > 0.6) return 'phone';
  if (share((s) => normalizeGender(s) !== null) > 0.8) return 'gender';
  if (share((s) => normalizeBloodGroup(s) !== null) > 0.8) return 'bloodGroup';
  if (share((s) => /[-/.]/.test(s) && normalizeDate(s) !== null) > 0.7) return 'dateOfBirth';
  if (share((s) => /^\d{1,3}$/.test(latinDigits(s)) && +latinDigits(s) <= 110) > 0.8) {
    const nums = v.map((s) => +latinDigits(s));
    const distinct = new Set(nums).size;
    const sequential = nums.every((n, i) => i === 0 || n === nums[i - 1] + 1);
    if (!sequential && distinct > 3) return 'age';
  }
  if (share((s) => /^[\p{L}\s.'-]{4,}$/u.test(s) && s.trim().split(/\s+/).length >= 2) > 0.7) return 'fullName';
  return null;
}

/** Initial mapping: header rules first, then value sniffing; one fullName/phone at most. */
export function autoMapColumns(headers: string[], sampleRows: string[][]): ColumnMapping {
  const mapping: ColumnMapping = headers.map((h) => guessFieldFromHeader(h) ?? 'ignore');
  mapping.forEach((m, i) => {
    if (m !== 'ignore') return;
    const guess = guessFieldFromValues(sampleRows.map((r) => r[i] ?? ''));
    if (guess) mapping[i] = guess;
    else if (headers[i] && sampleRows.some((r) => String(r[i] ?? '').trim())) mapping[i] = 'notes';
  });
  const singles: ImportFieldId[] = ['fullName', 'phone', 'phone2', 'gender', 'dateOfBirth', 'age', 'bloodGroup', 'weightKg', 'legacyId', 'lastVisitDate', 'registeredDate'];
  for (const f of singles) {
    const idx = mapping.map((m, i) => (m === f ? i : -1)).filter((i) => i >= 0);
    idx.slice(1).forEach((i) => (mapping[i] = f === 'phone' ? 'phone2' : 'notes'));
  }
  if (mapping.includes('fullName')) mapping.forEach((m, i) => m === 'namePart' && (mapping[i] = 'notes'));
  return mapping;
}

/** Heuristic: is the first row a header row (text labels) rather than data? */
export function looksLikeHeaderRow(first: string[], second: string[] | undefined): boolean {
  const known = first.filter((h) => guessFieldFromHeader(h)).length;
  if (known >= 2) return true;
  if (!second) return known > 0;
  const firstHasData = first.some((c) => normalizePhone(c)?.startsWith('07') || /^\d{4}-\d{2}-\d{2}/.test(c));
  return !firstHasData && known > 0;
}
