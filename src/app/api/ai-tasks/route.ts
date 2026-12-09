import { NextRequest, NextResponse } from 'next/server';
import { executeAiTask, aiSettingsStore, type AiTaskType } from '@/lib/ai-provider-router';
import { UsageExhaustedError } from '@/lib/wallet/usage-gate';
import { requireFeature } from '@/lib/subscription/entitlements';
import { subscriptionStateStore } from '@/lib/subscription/usage-store';
import { superAdminStore } from '@/lib/super-admin-store';
import { whatsappReminderStore } from '@/lib/whatsapp-reminder-engine';
import { getServerLanSession, isAnonymousSession, type LanSessionPayload } from '@/lib/lan-auth';
import { lanSyncStore, type ClinicSyncSnapshot } from '@/lib/lan-sync-store';
import { hasClinicPermission, type ClinicPermissionAction } from '@/lib/rbac';
import { withStores } from '@/lib/persistence/with-stores';
import { agentEnabled, type AgentSwitch } from '@/lib/clinic-profile';
import type { FeatureId } from '@/lib/subscription/catalog';
import { isAiActionError, type AiAction, type AiAuditEntry } from '@/lib/ai/actions';
import { figuresFromData, unsupportedFigures } from '@/lib/ai/figures';
import { localToday } from '@/lib/monitoring/runner';
import {
  MESSAGE_PURPOSES,
  REFERRAL_URGENCIES,
  TaskError,
  checkMessage,
  clinicalContext,
  isTaskError,
  messageContext,
  messagePrompt,
  parseMessageReply,
  parseReferralReply,
  referralPrompt,
  renderPreview,
  summaryPrompt,
  tomorrowList,
  tomorrowOf,
  type MessagePurpose,
  type ReferralUrgency,
} from '@/lib/ai/tasks';

const MESSAGE_TTL_HOURS = 24;
const REFERRAL_TTL_HOURS = 2;

const newId = (prefix: string) => `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
const json = (body: Record<string, unknown>, status = 200) => NextResponse.json(body, { status });
const forbidden = (ar: string, en: string, code = 'FORBIDDEN') => json({ ok: false, code, error: ar, errorEn: en }, 403);

class AiCallFailed extends Error {}

/** One model call, audited; a failure keeps no provider details. */
async function callModel(
  task: AiTaskType,
  feature: FeatureId,
  prompt: { system: string; user: string },
  expectJson: boolean,
  audit: AiAuditEntry[],
  entry: (ok: boolean, note?: string) => AiAuditEntry
): Promise<string> {
  try {
    const res = await executeAiTask({ task, feature, systemPrompt: prompt.system, userPrompt: prompt.user, expectJson });
    audit.push(entry(true));
    return res.text;
  } catch (err) {
    audit.push(entry(false, 'model call failed'));
    if (err instanceof UsageExhaustedError) throw err;
    console.warn('[LOGOS AI task]', err);
    throw new AiCallFailed();
  }
}

function errorResponse(err: unknown): Response | null {
  if (err instanceof UsageExhaustedError) return json({ ok: false, code: err.denial.code, error: err.denial.error, errorEn: err.denial.errorEn }, 402);
  if (err instanceof AiCallFailed) {
    return json({ ok: false, code: 'AI_UNAVAILABLE', error: 'المساعد الذكي غير متاح حالياً. حاول لاحقاً.', errorEn: 'The assistant is not available right now. Try again later.' }, 503);
  }
  if (isTaskError(err)) return json({ ok: false, code: err.code, error: err.message }, err.code === 'NOT_FOUND' ? 404 : err.code === 'NO_CONSENT' || err.code === 'NO_PHONE' || err.code === 'NO_APPOINTMENT' ? 409 : 400);
  if (isAiActionError(err)) return json({ ok: false, code: err.code, error: err.message }, err.code === 'NOT_FOUND' ? 404 : 409);
  return null;
}

async function handlePOST(req: NextRequest): Promise<Response> {
  const s = await getServerLanSession();
  if (!s || !s.role || isAnonymousSession(s)) return json({ ok: false, error: 'Unauthorized: authentication required.' }, 401);
  const body = ((await req.json().catch(() => null)) ?? {}) as Record<string, unknown>;
  const action = typeof body.action === 'string' ? body.action : '';
  const snap = await lanSyncStore.refresh();
  const can = (p: ClinicPermissionAction) => hasClinicPermission(s.role, p, snap.accessPolicy);
  const by = (s.displayName || s.userId || s.role).slice(0, 80);
  const today = localToday();
  const now = new Date().toISOString();
  const audit: AiAuditEntry[] = [];
  const entry =
    (agent: string, kind: AiAuditEntry['kind'], name: string) =>
    (ok: boolean, note?: string): AiAuditEntry => ({ id: newId('aud'), at: new Date().toISOString(), by, role: s.role, agent, kind, name, ok, ...(note ? { note } : {}) });

  try {
    /* ---------- tomorrow's list: computed, no AI ---------- */
    if (action === 'tomorrow_list') {
      if (!can('manage_appointments')) return forbidden('لا تملك صلاحية المواعيد.', 'You may not see the appointment list.');
      const day = typeof body.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(body.date) ? body.date : tomorrowOf(today);
      return json({ ok: true, date: day, rows: tomorrowList(snap, day, today, { canViewFinances: can('view_finances'), canSeeRecall: can('manage_recall') }) });
    }

    /* ---------- patient agent: draft a WhatsApp message ---------- */
    if (action === 'draft_message') {
      if (!can('manage_appointments')) return forbidden('لا تملك صلاحية مراسلة المرضى.', 'You may not message patients.');
      const gate = switchGate(snap, s, 'patient_messages', true);
      if (gate) return gate;
      const plan = requireFeature('ai_patient_messages');
      if (plan) return plan;
      const purpose = MESSAGE_PURPOSES.includes(body.purpose as MessagePurpose) ? (body.purpose as MessagePurpose) : 'recall';
      // Recall and follow-up invitations are recall work: not for reception.
      if (purpose !== 'reminder' && !can('manage_recall')) {
        return forbidden('لا تملك صلاحية استدعاء المرضى.', 'You may not run patient recall.');
      }
      const ctx = messageContext(snap, String(body.patientId ?? ''), purpose, today);
      try {
        const raw = await callModel('clinical_documentation', 'ai_patient_messages', messagePrompt(ctx), true, audit, entry('patient_messages', 'model', 'draft_message'));
        const { text, unverified } = checkMessage(parseMessageReply(raw), ctx);
        const proposal: AiAction = {
          id: newId('aip'),
          agent: 'patient_messages',
          payload: {
            kind: 'patient_message',
            patientId: ctx.patientId,
            patientCode: ctx.patientCode,
            purpose,
            language: ctx.language,
            text,
            ...(ctx.appointment ? { appointmentId: ctx.appointment.id, appointmentDate: ctx.appointment.date, appointmentTime: ctx.appointment.time } : {}),
            unverified,
          },
          reason: purpose,
          status: 'proposed',
          proposedAt: now,
          proposedFor: by,
          expiresAt: new Date(Date.now() + MESSAGE_TTL_HOURS * 3_600_000).toISOString(),
        };
        await lanSyncStore.transaction(() => lanSyncStore.recordAiRun(audit, [proposal]));
        return json({ ok: true, draft: draftView(snap, proposal) });
      } catch (err) {
        if (audit.length) await lanSyncStore.transaction(() => lanSyncStore.recordAiRun(audit, [])).catch(() => undefined);
        throw err;
      }
    }

    /* ---------- staff send a draft (possibly edited) through the WhatsApp centre ---------- */
    if (action === 'send_message') {
      if (!can('manage_whatsapp')) return forbidden('لا تملك صلاحية إرسال رسائل واتساب.', 'You may not send WhatsApp messages.');
      const a = (snap.aiActions ?? []).find((x) => x.id === body.id);
      if (!a || a.payload.kind !== 'patient_message') throw new TaskError('NOT_FOUND', 'This draft was not found.');
      if (a.status !== 'proposed') return json({ ok: false, code: 'INVALID_STATE', error: 'This message was already handled.' }, 409);
      if (now > a.expiresAt) return json({ ok: false, code: 'EXPIRED', error: 'This draft expired. Draft it again.' }, 409);
      const p = a.payload;
      const patient = snap.patients.find((x) => x.id === p.patientId);
      if (!patient) throw new TaskError('NOT_FOUND', 'Patient not found.');
      const edited = typeof body.text === 'string' ? body.text : p.text;
      const ctx = { appointment: p.appointmentDate ? { id: p.appointmentId ?? '', date: p.appointmentDate, time: p.appointmentTime ?? '', visitKind: '' } : undefined };
      const { text } = checkMessage(edited, ctx);
      const sent = await whatsappReminderStore.dispatchNotification({
        appointmentId: p.appointmentId,
        patientId: p.patientId,
        patientName: patient.fullName,
        patientPhone: patient.phone,
        appointmentDate: p.appointmentDate ?? today,
        appointmentTime: p.appointmentTime ?? '',
        trigger: 'manual_individual',
        customMessage: text,
        language: p.language,
        bypassDuplicateCheck: true,
        ...(p.purpose === 'reminder' ? {} : { purpose: 'recall' as const }),
      });
      // Without a WhatsApp connection the centre records the message for staff to send from a wa.me link.
      const manual = sent.record.deliveryMode === 'fallback_manual' && sent.record.status !== 'skipped_no_consent' && Boolean(sent.record.waMeFallbackUrl);
      const status = manual ? 'manual' : sent.record.status;
      const note = `${status}${text !== p.text ? ', edited by staff' : ''}`;
      const ok = manual || (status !== 'failed' && status !== 'skipped_no_consent');
      await lanSyncStore.transaction(() => lanSyncStore.recordMessageSent(a.id, by, text, status, entry('patient_messages', 'confirm', 'send_message')(ok, note)));
      return json({ ok: true, status, ...(manual ? { waMeUrl: sent.record.waMeFallbackUrl } : {}) });
    }

    /* ---------- clinical tasks: summary (read-only) and referral draft (proposal) ---------- */
    if (action === 'patient_summary' || action === 'referral_draft') {
      if (s.role !== 'doctor' && s.role !== 'admin') return forbidden('هذه المهام للطبيب أو مدير العيادة.', 'These tasks are for the doctor or the clinic admin.');
      if (!can('read_clinical_records') || (action === 'referral_draft' && !can('write_clinical_records'))) return forbidden('لا تملك صلاحية السجل السريري.', 'You may not use the clinical record.');
      const gate = switchGate(snap, s, 'task_execution', false);
      if (gate) return gate;
      const plan = requireFeature('ai_task_execution');
      if (plan) return plan;
      const language: 'ar' | 'en' = body.language === 'en' ? 'en' : 'ar';
      const patientId = String(body.patientId ?? '');
      const ctx = clinicalContext(snap, patientId, today);
      const patient = snap.patients.find((x) => x.id === patientId)!;
      try {
        if (action === 'patient_summary') {
          const text = (await callModel('clinical_report', 'ai_task_execution', summaryPrompt(ctx, language), false, audit, entry('tasks', 'model', 'patient_summary'))).trim().slice(0, 6000);
          await lanSyncStore.transaction(() => lanSyncStore.recordAiRun(audit, []));
          return json({ ok: true, text, unverifiedFigures: unsupportedFigures(text, figuresFromData([ctx])) });
        }
        const specialty = String(body.specialty ?? '').trim().slice(0, 120);
        if (!specialty) throw new TaskError('INVALID', 'Write the specialty or doctor to refer to.');
        const reason = String(body.reason ?? '').trim().slice(0, 500);
        const urgency: ReferralUrgency = REFERRAL_URGENCIES.includes(body.urgency as ReferralUrgency) ? (body.urgency as ReferralUrgency) : 'routine';
        const raw = await callModel('clinical_report', 'ai_task_execution', referralPrompt(ctx, specialty, reason, language), true, audit, entry('tasks', 'model', 'referral_draft'));
        const draft = parseReferralReply(raw);
        const proposal: AiAction = {
          id: newId('aip'),
          agent: 'tasks',
          payload: {
            kind: 'referral_draft',
            patientId,
            patientCode: patient.patientCode,
            referralTo: specialty,
            referralUrgency: urgency,
            referralReason: reason || draft.reason,
            referralClinicalSummary: draft.summary,
          },
          reason: 'referral letter',
          status: 'proposed',
          proposedAt: now,
          proposedFor: by,
          expiresAt: new Date(Date.now() + REFERRAL_TTL_HOURS * 3_600_000).toISOString(),
        };
        await lanSyncStore.transaction(() => lanSyncStore.recordAiRun(audit, [proposal]));
        return json({
          ok: true,
          proposal: { id: proposal.id, ...proposal.payload, expiresAt: proposal.expiresAt, hasOpenVisit: Boolean(snap.encounters[patientId]) },
          unverifiedFigures: unsupportedFigures(draft.summary, figuresFromData([ctx])),
        });
      } catch (err) {
        if (audit.length) await lanSyncStore.transaction(() => lanSyncStore.recordAiRun(audit, [])).catch(() => undefined);
        throw err;
      }
    }

    return json({ ok: false, error: 'Unknown action.' }, 400);
  } catch (err) {
    const mapped = errorResponse(err);
    if (mapped) return mapped;
    throw err;
  }
}

/** The clinic's own switch for this agent (and reception's AI switch for messages). */
function switchGate(snap: ClinicSyncSnapshot, s: LanSessionPayload, agent: AgentSwitch, receptionAllowed: boolean): Response | null {
  if (!agentEnabled(snap.aiPreferences, agent)) return forbidden('أوقفت العيادة هذه الميزة من إعدادات الذكاء الاصطناعي.', 'The clinic turned this feature off in AI settings.', 'AI_FEATURE_OFF');
  if (s.role === 'secretary' && (!receptionAllowed || snap.aiPreferences?.secretaryCanUseAi === false)) {
    return forbidden('هذه الميزة غير متاحة لحساب الاستقبال.', 'This feature is not available to reception.', 'AI_ROLE_OFF');
  }
  return null;
}

/** A draft as staff see it: the text with placeholders and a preview with the patient's details. */
function draftView(snap: ClinicSyncSnapshot, a: AiAction) {
  if (a.payload.kind !== 'patient_message') return null;
  const p = a.payload;
  const patient = snap.patients.find((x) => x.id === p.patientId);
  const ar = p.language === 'ar';
  const b = snap.branding;
  const vars = {
    patient_name: patient?.fullName ?? '',
    clinic_name: ar ? snap.clinicNameAr : snap.clinicNameEn,
    doctor_name: (ar ? b?.doctorNameAr : b?.doctorNameEn) ?? '',
    appointment_date: p.appointmentDate ?? '',
    appointment_time: p.appointmentTime ?? '',
  };
  return {
    id: a.id,
    patientId: p.patientId,
    patientCode: p.patientCode,
    purpose: p.purpose,
    language: p.language,
    text: p.text,
    unverified: p.unverified,
    expiresAt: a.expiresAt,
    // Shown to staff on this computer only, to preview edits.
    vars,
    preview: renderPreview(p.text, vars),
  };
}

export async function POST(req: NextRequest) {
  return withStores([aiSettingsStore, subscriptionStateStore, superAdminStore, whatsappReminderStore], () => handlePOST(req), { blockWhenReadOnly: true });
}
