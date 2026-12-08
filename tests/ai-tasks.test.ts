import { describe, expect, it } from 'vitest';
import {
  TaskError,
  checkMessage,
  clinicalContext,
  messageContext,
  messagePrompt,
  parseMessageReply,
  parseReferralReply,
  renderPreview,
  tomorrowList,
} from '@/lib/ai/tasks';
import { AiActionError, applyAction, mayDecide, markMessageSent, undoAction, type AiAction, type ActionTarget } from '@/lib/ai/actions';
import { agentEnabled, normalizeAiPreferences, DEFAULT_AI_PREFERENCES } from '@/lib/clinic-profile';
import { FEATURES, planHasFeature } from '@/lib/subscription/catalog';
import { DEFAULT_ACCESS_POLICY } from '@/lib/rbac';
import type { ClinicSyncSnapshot, ClinicalEncounterDraft } from '@/lib/lan-sync-store';

const TODAY = '2026-12-08';
const NOW = '2026-12-08T10:00:00.000Z';

const patient = (id: string, extra: Record<string, unknown> = {}) =>
  ({ id, patientCode: `LG-${id}`, clinicId: 'c1', fullName: `Layla Hassan ${id}`, phone: '07701234567', whatsappConsent: true, preferredLanguage: 'ar', allergies: ['Penicillin'], chronicConditions: ['Asthma'], currentMedications: [], createdAt: NOW, updatedAt: NOW, ...extra }) as unknown as ClinicSyncSnapshot['patients'][number];

const appt = (id: string, patientId: string, date: string, status = 'scheduled', time = '10:30') =>
  ({ id, clinicId: 'c1', patientId, patientCode: '', patientName: '', patientPhone: '', queueNumber: 1, appointmentDate: date, scheduledTime: time, estimatedTime: time, status, delayMinutes: 0, visitKind: 'follow_up', feeIqd: 0, updatedAt: NOW }) as unknown as ClinicSyncSnapshot['appointments'][number];

function snap(over: Partial<ClinicSyncSnapshot> = {}): ClinicSyncSnapshot {
  return { clinicId: 'c1', clinicNameAr: 'عيادة', clinicNameEn: 'Clinic', specialty: '', version: 1, updatedAt: NOW, accessPolicy: DEFAULT_ACCESS_POLICY, patients: [], appointments: [], encounters: {}, activityFeed: [], expenses: [], staffPayroll: [], ...over } as ClinicSyncSnapshot;
}

describe('patient agent: message drafts', () => {
  const s = snap({ patients: [patient('p1'), patient('p2', { whatsappConsent: false }), patient('p3', { phone: '' })], appointments: [appt('a1', 'p1', '2026-12-10')] });

  it('the context has purpose, language and dates only; never the name or phone', () => {
    const ctx = messageContext(s, 'p1', 'reminder', TODAY);
    expect(ctx).toMatchObject({ language: 'ar', appointment: { id: 'a1', date: '2026-12-10', time: '10:30' } });
    const prompt = JSON.stringify(messagePrompt(ctx));
    expect(prompt).not.toContain('Layla');
    expect(prompt).not.toContain('0770');
    expect(prompt).toContain('{{patient_name}}');
  });

  it('refuses patients without consent or a phone, and reminders without an appointment', () => {
    expect(() => messageContext(s, 'p2', 'recall', TODAY)).toThrow(TaskError);
    expect(() => messageContext(s, 'p3', 'recall', TODAY)).toThrow('no phone');
    expect(() => messageContext(snap({ patients: [patient('p1')] }), 'p1', 'reminder', TODAY)).toThrow('no upcoming appointment');
    expect(messageContext(snap({ patients: [patient('p1')] }), 'p1', 'recall', TODAY).appointment).toBeUndefined();
  });

  it('checks a draft: no links or phone numbers, unknown placeholders removed, stray digits flagged', () => {
    const ctx = { appointment: { id: 'a1', date: '2026-12-10', time: '10:30', visitKind: '' } };
    expect(parseMessageReply('{"text": "مرحباً {{patient_name}}"}')).toBe('مرحباً {{patient_name}}');
    expect(checkMessage('Hello {{patient_name}}, see you {{appointment_date}} at 10:30. {{secret}}', ctx)).toEqual({ text: 'Hello {{patient_name}}, see you {{appointment_date}} at 10:30. ', unverified: [] });
    expect(checkMessage('See you on the 12th, it costs 25000', ctx).unverified).toEqual(['12', '25000']);
    expect(checkMessage('Your visit is on 2026-12-10 at 10:30', ctx).unverified).toEqual([]);
    expect(() => checkMessage('Book at https://x.example', ctx)).toThrow('links');
    expect(() => checkMessage('Call 0770 123 4567', ctx)).toThrow('phone');
    expect(() => checkMessage('اتصل ٠٧٧٠١٢٣٤٥٦٧', ctx)).toThrow('phone');
    expect(() => checkMessage('   ', ctx)).toThrow('empty');
    expect(renderPreview('Hi {{patient_name}} at {{clinic_name}}', { patient_name: 'Layla', clinic_name: 'LOGOS' })).toBe('Hi Layla at LOGOS');
  });
});

describe("tomorrow's list", () => {
  it('lists the booked patients in order with what staff should know', () => {
    const s = snap({
      patients: [patient('p1'), patient('p2', { whatsappConsent: false })],
      appointments: [appt('a2', 'p2', '2026-12-09', 'scheduled', '11:00'), appt('a1', 'p1', '2026-12-09', 'scheduled', '09:00'), appt('x', 'p1', '2026-12-09', 'cancelled')],
      invoices: [{ id: 'i1', number: 'INV-1', patientId: 'p1', patientName: '', patientCode: '', date: '2026-11-01', lines: [], discountIqd: 0, totalIqd: 30000, status: 'issued', createdAt: NOW, createdBy: 'R' }] as never,
      payments: [],
    });
    const rows = tomorrowList(s, '2026-12-09', TODAY, { canViewFinances: true });
    expect(rows.map((r) => r.appointmentId)).toEqual(['a1', 'a2']);
    expect(rows[0]).toMatchObject({ balanceIqd: 30000, flags: ['balance', 'first_visit'] });
    expect(rows[1].flags).toContain('no_consent');
    // Reception sees that a balance is open, not the amount.
    expect(tomorrowList(s, '2026-12-09', TODAY, { canViewFinances: false })[0].balanceIqd).toBeUndefined();
  });
});

describe('clinical tasks', () => {
  it('the record sent for a summary has no name, phone or code, even inside free text', () => {
    const s = snap({
      patients: [patient('p1', { gender: 'female', dateOfBirth: '1990-01-01' })],
      visits: [
        {
          id: 'v1',
          patientId: 'p1',
          date: '2026-12-01',
          versions: [{ version: 1, signedAt: NOW, signedBy: 'Dr', content: { chiefComplaint: 'Layla Hassan p1 has a cough', diagnosisPrimary: 'Bronchitis', prescriptionItems: [{ id: 'r', drugName: 'Salbutamol', dosage: '2 puffs', frequency: 'qid', duration: '5 days', instructions: '' }] } as never, vitals: { temp: 38.2 }, allergies: [], chronicConditions: [] }],
        },
      ],
    });
    const ctx = clinicalContext(s, 'p1', TODAY);
    const text = JSON.stringify(ctx);
    expect(text).not.toContain('Layla');
    expect(text).not.toContain('LG-p1');
    expect(text).not.toContain('0770');
    expect(ctx).toMatchObject({ ageYears: 36, sex: 'female', visits: [{ diagnosis: 'Bronchitis', prescriptions: ['Salbutamol 2 puffs qid 5 days'] }] });
  });

  it('reads a referral reply', () => {
    expect(parseReferralReply('{"reason":"Persistent wheeze","summary":"Body"}')).toEqual({ reason: 'Persistent wheeze', summary: 'Body' });
    expect(parseReferralReply('Just text')).toEqual({ reason: '', summary: 'Just text' });
  });
});

const draft = { patientId: 'p1', referralTo: 'Old', referralUrgency: 'routine', referralReason: '', referralClinicalSummary: '' } as unknown as ClinicalEncounterDraft;
const referral = (id: string): AiAction => ({
  id,
  agent: 'tasks',
  payload: { kind: 'referral_draft', patientId: 'p1', patientCode: 'LG-p1', referralTo: 'Pulmonology', referralUrgency: 'urgent', referralReason: 'Wheeze', referralClinicalSummary: 'Letter' },
  reason: '',
  status: 'proposed',
  proposedAt: NOW,
  proposedFor: 'Dr',
  expiresAt: '2026-12-08T12:00:00.000Z',
});
const message = (id: string): AiAction => ({
  id,
  agent: 'patient_messages',
  payload: { kind: 'patient_message', patientId: 'p1', patientCode: 'LG-p1', purpose: 'recall', language: 'ar', text: 'Hi {{patient_name}}', unverified: [] },
  reason: '',
  status: 'proposed',
  proposedAt: NOW,
  proposedFor: 'R',
  expiresAt: '2026-12-09T10:00:00.000Z',
});

describe('proposals: referral drafts and messages', () => {
  it('a confirmed referral fills the open visit; undo restores it unless it was edited since', () => {
    const t: ActionTarget = { services: [], clinicMemory: [], aiActions: [referral('r1')], encounters: { p1: draft } };
    const applied = applyAction(t, 'r1', 'Dr', NOW);
    expect(applied.encounters!.p1).toMatchObject({ referralTo: 'Pulmonology', referralUrgency: 'urgent', referralClinicalSummary: 'Letter' });
    const undone = undoAction(applied, 'r1', 'Dr', NOW);
    expect(undone.encounters!.p1).toMatchObject({ referralTo: 'Old', referralUrgency: 'routine', referralClinicalSummary: '' });
    const edited = { ...applied, encounters: { p1: { ...applied.encounters!.p1, referralClinicalSummary: 'Doctor rewrote it' } } };
    expect(() => undoAction(edited, 'r1', 'Dr', NOW)).toThrow('edited since');
    expect(() => applyAction({ ...t, encounters: {} }, 'r1', 'Dr', NOW)).toThrow('no open visit');
  });

  it('a message is never confirmed silently: it is marked sent by the WhatsApp step, and cannot be recalled', () => {
    const t: ActionTarget = { services: [], clinicMemory: [], aiActions: [message('m1')] };
    expect(() => applyAction(t, 'm1', 'R', NOW)).toThrow(AiActionError);
    const sent = markMessageSent(t.aiActions, 'm1', 'R', NOW, 'Hi {{patient_name}}, edited', 'sent');
    expect(sent[0]).toMatchObject({ status: 'applied', result: 'sent', payload: { text: 'Hi {{patient_name}}, edited' } });
    expect(() => markMessageSent(sent, 'm1', 'R', NOW, 'x', 'sent')).toThrow('already handled');
    expect(() => undoAction({ ...t, aiActions: sent }, 'm1', 'R', NOW)).toThrow('cannot be recalled');
    expect(() => markMessageSent([message('m2')], 'm2', 'R', '2026-12-10T00:00:00.000Z', 'x', 'sent')).toThrow('expired');
  });

  it('who may decide: messages need WhatsApp rights, referrals need clinical write rights', () => {
    expect(mayDecide('patient_message', 'secretary', false, { sendWhatsApp: true })).toBe(true);
    expect(mayDecide('patient_message', 'doctor', true, {})).toBe(false);
    expect(mayDecide('referral_draft', 'doctor', true, { writeClinical: true })).toBe(true);
    expect(mayDecide('referral_draft', 'admin', true, { writeClinical: false })).toBe(false);
    expect(mayDecide('memory_note', 'doctor', false)).toBe(true);
  });
});

describe('switches and plans', () => {
  it('each agent can be switched off by the clinic; absent means on', () => {
    expect(agentEnabled(undefined, 'task_execution')).toBe(true);
    const off = normalizeAiPreferences({ agents: { patient_messages: false, unknown_agent: false } }, DEFAULT_AI_PREFERENCES);
    expect(off.agents).toEqual({ patient_messages: false });
    expect(agentEnabled(off, 'patient_messages')).toBe(false);
    const back = normalizeAiPreferences({ agents: { proactive_monitoring: false } }, off);
    expect(back.agents).toEqual({ patient_messages: false, proactive_monitoring: false });
  });

  it('patient messages from Pro; clinical tasks from Ultra; both metered', () => {
    expect(planHasFeature('pro', 'ai_patient_messages')).toBe(true);
    expect(planHasFeature('starter', 'ai_patient_messages')).toBe(false);
    expect(planHasFeature('pro', 'ai_task_execution')).toBe(false);
    expect(planHasFeature('pro_ai', 'ai_task_execution')).toBe(true);
    expect(FEATURES.filter((f) => f.id === 'ai_patient_messages' || f.id === 'ai_task_execution').every((f) => f.usesAi)).toBe(true);
  });
});
