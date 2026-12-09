// The patient agent and permissioned tasks. Pure: the routes call the model
// and the stores. Nothing here sends or changes anything:
//
// * Patient messages are drafted with placeholders ({{patient_name}} ...), so
//   no name or phone number leaves the clinic; staff read, edit and send them
//   through the WhatsApp centre.
// * "Tomorrow's list" is computed, not written by AI.
// * A patient summary is read-only; a referral letter becomes a proposal that
//   fills the referral fields of the open visit once a doctor confirms it.

import type { ClinicSyncSnapshot } from '@/lib/lan-sync-store';
import { resolveConsent } from '@/lib/whatsapp/outbox-rules';
import { addDays } from '@/lib/finance/profit';
import { receivables } from '@/lib/finance/billing';
import { recallWorkList } from '@/lib/retention/recall';
import { isFrequentNoShow, noShowStats } from '@/lib/scheduling/queue-insights';
import { scrubQuestion } from '@/lib/ai/orchestrator';
import { ageYearsOn } from '@/lib/monitoring/checks';

export class TaskError extends Error {
  constructor(
    public code: 'NOT_FOUND' | 'NO_PHONE' | 'NO_CONSENT' | 'NO_APPOINTMENT' | 'INVALID' | 'UNSAFE_TEXT',
    message: string
  ) {
    super(message);
    this.name = 'TaskError';
  }
}
export const isTaskError = (e: unknown): e is TaskError => e instanceof Error && e.name === 'TaskError';

/* ------------------------------ patient messages ------------------------------ */

export type MessagePurpose = 'reminder' | 'follow_up' | 'recall';
export const MESSAGE_PURPOSES: MessagePurpose[] = ['reminder', 'follow_up', 'recall'];
export const MAX_MESSAGE_CHARS = 700;
/** The only placeholders a draft may use; the WhatsApp centre fills them in when sending. */
export const PLACEHOLDERS = ['patient_name', 'clinic_name', 'doctor_name', 'appointment_date', 'appointment_time'] as const;

const UPCOMING = new Set(['scheduled', 'arrived', 'waiting', 'delayed']);

export interface MessageContext {
  patientId: string;
  patientCode: string;
  language: 'ar' | 'en';
  purpose: MessagePurpose;
  appointment?: { id: string; date: string; time: string; visitKind: string };
  followUpDue?: string;
  lastVisit?: string;
}

/** What the patient agent may know: purpose, language and dates. No name, phone or clinical notes. */
export function messageContext(s: ClinicSyncSnapshot, patientId: string, purpose: MessagePurpose, today: string): MessageContext {
  const p = s.patients.find((x) => x.id === patientId);
  if (!p) throw new TaskError('NOT_FOUND', 'Patient not found.');
  if (!p.phone || p.phone.replace(/\D/g, '').length < 7) throw new TaskError('NO_PHONE', 'This patient has no phone number.');
  if (!resolveConsent({ patientConsent: p.whatsappConsent })) throw new TaskError('NO_CONSENT', 'This patient does not want WhatsApp messages.');
  const next = s.appointments
    .filter((a) => a.patientId === patientId && UPCOMING.has(a.status) && (a.shiftDate ?? a.appointmentDate) >= today)
    .sort((a, b) => a.appointmentDate.localeCompare(b.appointmentDate) || a.scheduledTime.localeCompare(b.scheduledTime))[0];
  if (purpose === 'reminder' && !next) throw new TaskError('NO_APPOINTMENT', 'This patient has no upcoming appointment to remind about.');
  const lastVisit = (s.visits ?? []).filter((v) => v.patientId === patientId).map((v) => v.date).sort().pop();
  const followUpDue = s.recall?.followUps.find((f) => f.patientId === patientId)?.dueDate;
  return {
    patientId,
    patientCode: p.patientCode,
    language: p.preferredLanguage === 'en' ? 'en' : 'ar',
    purpose,
    ...(next ? { appointment: { id: next.id, date: next.appointmentDate, time: next.scheduledTime, visitKind: next.visitKind } } : {}),
    ...(followUpDue ? { followUpDue } : {}),
    ...(lastVisit ? { lastVisit } : {}),
  };
}

const PURPOSE_TEXT: Record<MessagePurpose, string> = {
  reminder: 'Remind the patient of their upcoming appointment and ask them to reply if they cannot come.',
  follow_up: 'Invite the patient to book the follow-up visit the doctor asked for.',
  recall: 'Invite the patient back for a check-up; it has been a while since their last visit.',
};

export function messagePrompt(ctx: MessageContext): { system: string; user: string } {
  const system = [
    'You write one short WhatsApp message from a clinic to a patient.',
    ctx.language === 'ar' ? 'Write in Arabic: polite, warm, formal Modern Standard Arabic suitable for Iraq.' : 'Write in English: polite and warm.',
    `Use these placeholders exactly where needed, never real names: ${PLACEHOLDERS.map((p) => `{{${p}}}`).join(', ')}.`,
    'Write dates only as {{appointment_date}} and times only as {{appointment_time}}, or copy a date given in the facts exactly.',
    'No medical advice, diagnoses, medicines, test results, prices, links or phone numbers. At most 4 sentences.',
    'Reply with JSON only: {"text": "..."}',
  ].join('\n');
  const facts: Record<string, string> = { purpose: PURPOSE_TEXT[ctx.purpose] };
  if (ctx.appointment) facts.appointment = `${ctx.appointment.date} at ${ctx.appointment.time} (${ctx.appointment.visitKind.replace(/_/g, ' ')})`;
  if (ctx.followUpDue) facts.followUpDue = ctx.followUpDue;
  if (ctx.lastVisit) facts.lastVisit = ctx.lastVisit;
  return { system, user: `Facts:\n${JSON.stringify(facts, null, 2)}` };
}

/** The message text from a model reply ({"text": "..."} or plain text). */
export function parseMessageReply(raw: string): string {
  const t = raw.trim();
  const m = t.match(/\{[\s\S]*\}/);
  if (m) {
    try {
      const j = JSON.parse(m[0]) as { text?: unknown };
      if (typeof j.text === 'string') return j.text.trim();
    } catch {
      /* plain text below */
    }
  }
  return t.replace(/^```\w*|```$/g, '').trim();
}

/**
 * Checks a draft (from the model or edited by staff). Refuses links and phone
 * numbers; unknown placeholders are removed; digits that are not in the
 * context dates and times are returned as unverified for staff to check.
 */
export function checkMessage(raw: string, ctx: Pick<MessageContext, 'appointment' | 'followUpDue' | 'lastVisit'>): { text: string; unverified: string[] } {
  let text = raw.replace(/\r\n/g, '\n').trim();
  if (!text) throw new TaskError('INVALID', 'The message is empty.');
  if (text.length > MAX_MESSAGE_CHARS) throw new TaskError('INVALID', `Keep the message under ${MAX_MESSAGE_CHARS} characters.`);
  if (/https?:\/\/|www\.|\b[a-z0-9-]+\.(com|net|org|iq|io)\b/i.test(text)) throw new TaskError('UNSAFE_TEXT', 'The message may not contain links.');
  const latin = text.replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x0660)).replace(/[۰-۹]/g, (d) => String(d.charCodeAt(0) - 0x06f0));
  if (/\d[\d\s-]{6,}\d/.test(latin.replace(/\d{4}-\d{2}-\d{2}/g, ''))) throw new TaskError('UNSAFE_TEXT', 'The message may not contain phone numbers.');
  text = text.replace(/\{\{\s*([a-zA-Z0-9_]+)\s*\}\}/g, (all, key: string) => ((PLACEHOLDERS as readonly string[]).includes(key) ? `{{${key}}}` : ''));
  // Only the exact dates and times of the context are accepted; any other digits are for staff to check.
  let rest = latin.replace(/\{\{[^}]*\}\}/g, ' ');
  const allowed = [ctx.appointment?.date, ctx.appointment?.time, ctx.followUpDue, ctx.lastVisit].filter((v): v is string => Boolean(v));
  for (const v of allowed.flatMap((v) => [v, v.replace(/^0(\d:)/, '$1')]).sort((a, b) => b.length - a.length)) rest = rest.split(v).join(' ');
  const unverified = Array.from(new Set(rest.match(/\d+/g) ?? []));
  return { text, unverified };
}

/** Preview for staff, with the patient's real details filled in on this computer. */
export function renderPreview(text: string, vars: Partial<Record<(typeof PLACEHOLDERS)[number], string>>): string {
  return text.replace(/\{\{\s*([a-zA-Z0-9_]+)\s*\}\}/g, (_, k: string) => vars[k as keyof typeof vars] ?? '');
}

/* ------------------------------ tomorrow's list ------------------------------ */

export type ListFlag = 'frequent_no_show' | 'balance' | 'no_consent' | 'no_phone' | 'recall_due' | 'first_visit';

export interface TomorrowRow {
  appointmentId: string;
  time: string;
  queueNumber: number;
  patientId: string;
  patientCode: string;
  patientName: string;
  visitKind: string;
  flags: ListFlag[];
  /** Open balance, only for roles that may see finances. */
  balanceIqd?: number;
}

/** The booked list of a day with what staff should know before it starts. Computed, no AI. */
export function tomorrowList(s: ClinicSyncSnapshot, day: string, today: string, opts: { canViewFinances: boolean; canSeeRecall?: boolean }): TomorrowRow[] {
  const items = s.appointments.filter((a) => (a.shiftDate ?? a.appointmentDate) === day && UPCOMING.has(a.status));
  const patients = new Map(s.patients.map((p) => [p.id, p]));
  const stats = noShowStats(s.appointments, today);
  const balances = new Map((opts.canViewFinances || s.invoices ? receivables(s.invoices ?? [], s.payments ?? [], today).byPatient : []).map((b) => [b.patientId, b.balanceIqd]));
  const due = new Set(s.recall ? recallWorkList(s.recall, s.patients, s.appointments, today).filter((r) => r.overdueDays >= 0).map((r) => r.patientId) : []);
  const seen = new Set((s.visits ?? []).map((v) => v.patientId));
  return items
    .sort((a, b) => a.scheduledTime.localeCompare(b.scheduledTime) || a.queueNumber - b.queueNumber)
    .map((a) => {
      const p = patients.get(a.patientId);
      const flags: ListFlag[] = [];
      if (isFrequentNoShow(stats, a.patientId)) flags.push('frequent_no_show');
      const balance = balances.get(a.patientId) ?? 0;
      if (balance > 0) flags.push('balance');
      if (!p?.phone || p.phone.replace(/\D/g, '').length < 7) flags.push('no_phone');
      else if (p.whatsappConsent === false) flags.push('no_consent');
      if (opts.canSeeRecall !== false && due.has(a.patientId)) flags.push('recall_due');
      if (!seen.has(a.patientId)) flags.push('first_visit');
      return {
        appointmentId: a.id,
        time: a.scheduledTime,
        queueNumber: a.queueNumber,
        patientId: a.patientId,
        patientCode: p?.patientCode ?? a.patientCode,
        patientName: p?.fullName ?? a.patientName,
        visitKind: a.visitKind,
        flags,
        ...(opts.canViewFinances && balance > 0 ? { balanceIqd: balance } : {}),
      };
    });
}

export const tomorrowOf = (today: string) => addDays(today, 1);

/* ------------------------------ clinical tasks ------------------------------ */

/** The patient's record for a summary or a referral letter, without name, phone, code or address. */
export function clinicalContext(s: ClinicSyncSnapshot, patientId: string, today: string) {
  const p = s.patients.find((x) => x.id === patientId);
  if (!p) throw new TaskError('NOT_FOUND', 'Patient not found.');
  const names = s.patients.map((x) => x.fullName);
  const clean = (t: unknown, max = 400) => scrubQuestion(String(t ?? '').slice(0, max), names).trim();
  const visits = (s.visits ?? [])
    .filter((v) => v.patientId === patientId)
    .sort((a, b) => b.date.localeCompare(a.date))
    .slice(0, 5)
    .map((v) => {
      const latest = v.versions[v.versions.length - 1];
      const c = latest.content;
      return {
        date: v.date,
        complaint: clean(c.chiefComplaint),
        diagnosis: clean(c.diagnosisPrimary, 200),
        prescriptions: (c.prescriptionItems ?? []).map((r) => clean([r.drugName, r.dosage, r.frequency, r.duration].filter(Boolean).join(' '), 160)),
        advice: clean(c.clinicalAdvice),
        vitals: latest.vitals,
      };
    });
  const labs = (s.labResults ?? [])
    .filter((l) => l.patientId === patientId && !l.voided)
    .sort((a, b) => b.date.localeCompare(a.date))
    .slice(0, 10)
    .map((l) => ({
      date: l.date,
      test: clean(l.test, 80),
      value: l.value,
      unit: l.unit,
      flag: l.refLow !== undefined && l.value < l.refLow ? 'low' : l.refHigh !== undefined && l.value > l.refHigh ? 'high' : 'normal',
    }));
  const age = ageYearsOn(p, today);
  return {
    ageYears: age,
    sex: p.gender ?? 'unknown',
    weightKg: p.weightKg,
    allergies: p.allergies.map((a) => clean(a, 80)),
    chronicConditions: p.chronicConditions.map((a) => clean(a, 80)),
    currentMedications: p.currentMedications.map((a) => clean(a, 120)),
    visits,
    labs,
  };
}
export type ClinicalContext = ReturnType<typeof clinicalContext>;

export function summaryPrompt(ctx: ClinicalContext, language: 'ar' | 'en'): { system: string; user: string } {
  return {
    system: [
      'You summarise a patient record for their own doctor.',
      'Four short parts with these headings: Background; Recent visits; Current treatment; Points to watch.',
      'Use only the record given. Every number must appear in the record exactly. Do not suggest new diagnoses or treatments; under Points to watch, only point out what the record shows (abnormal results, allergies, gaps).',
      language === 'ar' ? 'Write in Arabic; keep drug and test names as written.' : 'Write in English.',
      'Plain text, no markdown symbols.',
    ].join('\n'),
    user: `Record:\n${JSON.stringify(ctx, null, 2)}`,
  };
}

export const REFERRAL_URGENCIES = ['routine', 'urgent', 'emergency'] as const;
export type ReferralUrgency = (typeof REFERRAL_URGENCIES)[number];

export function referralPrompt(ctx: ClinicalContext, specialty: string, reason: string, language: 'ar' | 'en'): { system: string; user: string } {
  return {
    system: [
      'You draft a referral letter from a doctor to a colleague, for the doctor to review.',
      'Write the clinical summary part only: reason for referral, relevant history, current treatment, relevant results, and the question for the colleague.',
      'Use only the record and the reason given. Every number must appear in the record exactly. No patient name, no greeting line, no signature (the clinic letterhead adds them).',
      language === 'ar' ? 'Write in Arabic; keep drug and test names as written.' : 'Write in English.',
      'Reply with JSON only: {"reason": "<one sentence>", "summary": "<the letter body>"}',
    ].join('\n'),
    user: `Referral to: ${specialty}\nDoctor's reason: ${reason || '(not given)'}\nRecord:\n${JSON.stringify(ctx, null, 2)}`,
  };
}

export function parseReferralReply(raw: string): { reason: string; summary: string } {
  const m = raw.match(/\{[\s\S]*\}/);
  if (m) {
    try {
      const j = JSON.parse(m[0]) as { reason?: unknown; summary?: unknown };
      if (typeof j.summary === 'string' && j.summary.trim()) return { reason: typeof j.reason === 'string' ? j.reason.trim().slice(0, 300) : '', summary: j.summary.trim().slice(0, 4000) };
    } catch {
      /* below */
    }
  }
  const t = raw.trim();
  if (!t) throw new TaskError('INVALID', 'The draft came back empty.');
  return { reason: '', summary: t.slice(0, 4000) };
}
