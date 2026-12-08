// Patient recall: who should be contacted today, and why. Pure functions
// shared by the store, API and UI.
//
// Reasons, most important first (one row per patient):
// * follow_up — a follow-up date set at a visit is due (or due within a few days).
// * chronic   — a chronic condition with a clinic-set interval is due since the last visit.
// * lapsed    — no visit for a long time.
// Never listed: patients with an upcoming booking, and patients who asked not
// to be contacted. A new visit starts a fresh cycle. Each contact attempt is
// recorded: "booked" or "declined" closes this recall; "no answer" or
// "spoke" hides it for a few days, then it comes back.

export type RecallKind = 'follow_up' | 'chronic' | 'lapsed';
export type RecallOutcome = 'no_answer' | 'spoke' | 'booked' | 'declined' | 'opted_out';
export type RecallChannel = 'phone' | 'whatsapp';

export interface ChronicRule {
  id: string;
  /** Matched against the patient's chronic conditions, case and spacing ignored, either containing the other. */
  condition: string;
  intervalDays: number;
}

export interface RecallRules {
  chronic: ChronicRule[];
  /** No visit for this many days = lapsed. 0 turns it off. */
  lapsedDays: number;
  /** Show a follow-up this many days before it is due. */
  followUpLeadDays: number;
  /** After "no answer" or "spoke", hide the row this many days. */
  snoozeDays: number;
  updatedAt?: string;
}

export interface FollowUp {
  id: string;
  patientId: string;
  /** YYYY-MM-DD. */
  dueDate: string;
  note?: string;
  /** YYYY-MM-DD it was set. */
  setOn: string;
  by: string;
}

export interface RecallContact {
  id: string;
  patientId: string;
  /** Which recall cycle this answers (see RecallItem.key). */
  recallKey: string;
  outcome: RecallOutcome;
  channel: RecallChannel;
  note?: string;
  /** YYYY-MM-DD. */
  date: string;
  at: string;
  by: string;
}

export interface ClinicRecall {
  rules: RecallRules;
  /** At most one open follow-up per patient. */
  followUps: FollowUp[];
  /** Newest first. */
  contacts: RecallContact[];
  /** Patients who asked not to be contacted for recalls. */
  optedOut: string[];
}

export const DEFAULT_RULES: RecallRules = { chronic: [], lapsedDays: 365, followUpLeadDays: 2, snoozeDays: 3 };
export const emptyRecall = (): ClinicRecall => ({ rules: { ...DEFAULT_RULES }, followUps: [], contacts: [], optedOut: [] });
export const OUTCOMES: RecallOutcome[] = ['no_answer', 'spoke', 'booked', 'declined', 'opted_out'];
export const MAX_CONTACTS = 5000;

export class RecallError extends Error {
  constructor(public code: 'INVALID_RECALL' | 'NOT_FOUND', message: string) {
    super(message);
    this.name = 'RecallError';
  }
}
// Checked by name too: in development a hot reload can leave the store and the
// route holding different copies of the class.
export const isRecallError = (e: unknown): e is RecallError =>
  e instanceof RecallError || (e instanceof Error && e.name === 'RecallError');

const ID_RE = /^[A-Za-z0-9_-]{1,80}$/;
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const bad = (m: string): never => {
  throw new RecallError('INVALID_RECALL', m);
};
function text(v: unknown, max: number): string {
  return typeof v === 'string' ? v.replace(/[\u0000-\u001f\u007f]+/g, ' ').trim().slice(0, max) : '';
}
function validDate(v: unknown): string | null {
  if (typeof v !== 'string' || !DATE_RE.test(v)) return null;
  const d = new Date(`${v}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === v ? v : null;
}
function wholeDays(v: unknown, min: number, max: number): number | null {
  const n = Number(v);
  return Number.isInteger(n) && n >= min && n <= max ? n : null;
}
export function addDaysIso(date: string, days: number): string {
  const d = new Date(`${date}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}
export function daysFrom(from: string, to: string): number {
  return Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86_400_000);
}
const norm = (s: string) => s.toLowerCase().replace(/\s+/g, ' ').trim();

/* ------------------------------ validation ------------------------------ */

export function normalizeRules(raw: unknown): RecallRules {
  if (!raw || typeof raw !== 'object') bad('Recall settings are missing.');
  const r = raw as Record<string, unknown>;
  const list = Array.isArray(r.chronic) ? r.chronic : [];
  if (list.length > 50) bad('At most 50 condition rules.');
  const seen = new Set<string>();
  const chronic = list.map((x, i) => {
    const o = (x ?? {}) as Record<string, unknown>;
    const id = text(o.id, 80);
    if (!ID_RE.test(id)) bad(`Rule ${i + 1}: id is invalid.`);
    const condition = text(o.condition, 80);
    if (condition.length < 2) bad(`Rule ${i + 1}: condition name is required.`);
    if (seen.has(norm(condition))) bad(`Rule ${i + 1}: condition listed twice.`);
    seen.add(norm(condition));
    const intervalDays = wholeDays(o.intervalDays, 7, 730) ?? bad(`Rule ${i + 1}: interval must be 7 to 730 days.`);
    return { id, condition, intervalDays };
  });
  const lapsedDays = wholeDays(r.lapsedDays ?? DEFAULT_RULES.lapsedDays, 0, 1825) ?? bad('Lapsed period must be 0 to 1825 days.');
  if (lapsedDays > 0 && lapsedDays < 30) bad('Lapsed period must be 0 (off) or at least 30 days.');
  const followUpLeadDays = wholeDays(r.followUpLeadDays ?? DEFAULT_RULES.followUpLeadDays, 0, 30) ?? bad('Follow-up lead must be 0 to 30 days.');
  const snoozeDays = wholeDays(r.snoozeDays ?? DEFAULT_RULES.snoozeDays, 1, 60) ?? bad('Snooze must be 1 to 60 days.');
  return { chronic, lapsedDays, followUpLeadDays, snoozeDays };
}

export interface FollowUpInput {
  patientId: string;
  /** null clears the patient's open follow-up. */
  dueDate: string | null;
  note?: string;
}

export function normalizeFollowUpInput(raw: unknown, today: string): FollowUpInput {
  if (!raw || typeof raw !== 'object') bad('Follow-up data is missing.');
  const r = raw as Record<string, unknown>;
  const patientId = text(r.patientId, 80);
  if (!ID_RE.test(patientId)) bad('Patient id is invalid.');
  if (r.dueDate === null || r.dueDate === '') return { patientId, dueDate: null };
  const dueDate = validDate(r.dueDate) ?? bad('Follow-up date is invalid.');
  if (dueDate < today) bad('Follow-up date is in the past.');
  if (daysFrom(today, dueDate) > 1095) bad('Follow-up date is more than 3 years away.');
  return { patientId, dueDate, note: text(r.note, 200) || undefined };
}

export type ContactInput = Omit<RecallContact, 'at' | 'by'>;

export function normalizeContactInput(raw: unknown): ContactInput {
  if (!raw || typeof raw !== 'object') bad('Contact data is missing.');
  const r = raw as Record<string, unknown>;
  const id = text(r.id, 80);
  const patientId = text(r.patientId, 80);
  if (!ID_RE.test(id) || !ID_RE.test(patientId)) bad('Contact ids are invalid.');
  const recallKey = text(r.recallKey, 120);
  if (!recallKey) bad('Recall is missing.');
  const outcome = String(r.outcome) as RecallOutcome;
  if (!OUTCOMES.includes(outcome)) bad('Unknown outcome.');
  const channel: RecallChannel = r.channel === 'whatsapp' ? 'whatsapp' : 'phone';
  const date = validDate(r.date) ?? bad('Date is invalid.');
  return { id, patientId, recallKey, outcome, channel, note: text(r.note, 300) || undefined, date };
}

/* ------------------------------ updates ------------------------------ */

export function setFollowUp(recall: ClinicRecall, input: FollowUpInput, by: string, today: string, id: string): ClinicRecall {
  const rest = recall.followUps.filter((f) => f.patientId !== input.patientId);
  if (!input.dueDate) return { ...recall, followUps: rest };
  return { ...recall, followUps: [...rest, { id, patientId: input.patientId, dueDate: input.dueDate, note: input.note, setOn: today, by }] };
}

export function recordContact(recall: ClinicRecall, input: ContactInput, by: string, at: string): ClinicRecall {
  if (recall.contacts.some((c) => c.id === input.id)) return recall; // a retry
  const contacts = [{ ...input, at, by }, ...recall.contacts].slice(0, MAX_CONTACTS);
  const optedOut = input.outcome === 'opted_out' && !recall.optedOut.includes(input.patientId) ? [...recall.optedOut, input.patientId] : recall.optedOut;
  return { ...recall, contacts, optedOut };
}

export function allowContactAgain(recall: ClinicRecall, patientId: string): ClinicRecall {
  return { ...recall, optedOut: recall.optedOut.filter((p) => p !== patientId) };
}

/* ------------------------------ work list ------------------------------ */

export interface RecallPatient {
  id: string;
  chronicConditions?: string[];
  /** YYYY-MM-DD from a previous system. */
  lastVisitDate?: string;
  createdAt?: string;
}

export interface RecallAppointment {
  patientId: string;
  appointmentDate: string;
  shiftDate?: string;
  status: string;
  arrivedAt?: string;
  consultStartedAt?: string;
}

export interface RecallItem {
  patientId: string;
  kind: RecallKind;
  /** Identifies this recall cycle; contacts are recorded against it. */
  key: string;
  dueDate: string;
  /** Negative when due in the future (follow-ups shown early). */
  overdueDays: number;
  lastVisit?: string;
  /** Matched chronic rule (clinical; shown only to roles that read clinical records). */
  condition?: string;
  intervalDays?: number;
  followUpNote?: string;
  lastContact?: RecallContact;
  attempts: number;
}

const UPCOMING = new Set(['scheduled', 'arrived', 'waiting', 'delayed', 'in_consultation']);

/** Last day the patient was actually seen (a visit here, or the previous system's last visit). */
export function lastVisitOf(patient: RecallPatient, apts: RecallAppointment[]): string | undefined {
  let last = patient.lastVisitDate;
  for (const a of apts) {
    if (a.patientId !== patient.id) continue;
    const came = a.status === 'completed' || !!a.consultStartedAt || (!!a.arrivedAt && a.status !== 'cancelled' && a.status !== 'no_show');
    if (!came) continue;
    const day = a.shiftDate ?? a.appointmentDate;
    if (!last || day > last) last = day;
  }
  return last;
}

function matchRule(rules: ChronicRule[], conditions: string[] | undefined): ChronicRule | undefined {
  if (!conditions?.length) return undefined;
  const have = conditions.map(norm).filter(Boolean);
  return rules
    .filter((r) => {
      const c = norm(r.condition);
      return have.some((h) => h.includes(c) || c.includes(h));
    })
    .sort((a, b) => a.intervalDays - b.intervalDays)[0];
}

export function recallWorkList(recall: ClinicRecall, patients: RecallPatient[], apts: RecallAppointment[], today: string): RecallItem[] {
  const { rules } = recall;
  const opted = new Set(recall.optedOut);
  const upcoming = new Set(apts.filter((a) => UPCOMING.has(a.status) && (a.shiftDate ?? a.appointmentDate) >= today).map((a) => a.patientId));
  const contactsByKey = new Map<string, RecallContact[]>();
  for (const c of recall.contacts) {
    const list = contactsByKey.get(c.recallKey) ?? [];
    list.push(c);
    contactsByKey.set(c.recallKey, list);
  }

  const out: RecallItem[] = [];
  for (const p of patients) {
    if (opted.has(p.id) || upcoming.has(p.id)) continue;
    const lastVisit = lastVisitOf(p, apts);
    const candidates: Array<Omit<RecallItem, 'lastContact' | 'attempts' | 'overdueDays'>> = [];

    const fu = recall.followUps.find((f) => f.patientId === p.id);
    // A visit after the day the follow-up was set means the patient came back.
    const cameBack = !!fu && !!lastVisit && lastVisit > fu.setOn;
    if (fu && !cameBack && fu.dueDate <= addDaysIso(today, rules.followUpLeadDays)) {
      candidates.push({ patientId: p.id, kind: 'follow_up', key: `fu:${fu.id}`, dueDate: fu.dueDate, lastVisit, followUpNote: fu.note });
    }

    const base = lastVisit ?? p.createdAt?.slice(0, 10);
    const rule = matchRule(rules.chronic, p.chronicConditions);
    if (rule && base) {
      const due = addDaysIso(base, rule.intervalDays);
      if (due <= today) candidates.push({ patientId: p.id, kind: 'chronic', key: `ch:${rule.id}:${due}`, dueDate: due, lastVisit, condition: rule.condition, intervalDays: rule.intervalDays });
    }
    if (rules.lapsedDays > 0 && lastVisit) {
      const due = addDaysIso(lastVisit, rules.lapsedDays);
      if (due <= today) candidates.push({ patientId: p.id, kind: 'lapsed', key: `lp:${due}`, dueDate: due, lastVisit });
    }

    // The most important reason that is still open.
    for (const c of candidates) {
      const history = contactsByKey.get(c.key) ?? [];
      const last = history[0];
      if (last && (last.outcome === 'booked' || last.outcome === 'declined' || last.outcome === 'opted_out')) continue;
      if (last && daysFrom(last.date, today) < rules.snoozeDays) break; // contacted recently: hide the patient for now
      out.push({ ...c, overdueDays: daysFrom(c.dueDate, today), lastContact: last, attempts: history.length });
      break;
    }
  }
  const rank: Record<RecallKind, number> = { follow_up: 0, chronic: 1, lapsed: 2 };
  return out.sort((a, b) => rank[a.kind] - rank[b.kind] || b.overdueDays - a.overdueDays);
}

/** Message for a WhatsApp recall (the clinic's name is added by the sender's template). */
export function recallMessage(kind: RecallKind, patientName: string, lang: 'ar' | 'en', clinicName: string): string {
  const first = patientName.split(/\s+/)[0] || patientName;
  if (lang === 'ar') {
    return kind === 'follow_up'
      ? `مرحباً ${first}، حان موعد مراجعتك في ${clinicName}. يرجى الرد على هذه الرسالة أو الاتصال بنا لحجز موعد.`
      : `مرحباً ${first}، نود الاطمئنان عليك. حان وقت زيارة المتابعة في ${clinicName}. يرجى الرد أو الاتصال بنا لحجز موعد.`;
  }
  return kind === 'follow_up'
    ? `Hello ${first}, your follow-up at ${clinicName} is due. Please reply to this message or call us to book.`
    : `Hello ${first}, it is time for a check-up at ${clinicName}. Please reply or call us to book a visit.`;
}
