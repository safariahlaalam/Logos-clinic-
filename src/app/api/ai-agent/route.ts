import { NextRequest, NextResponse } from 'next/server';
import { aiIsConfigured, executeAiTask, aiSettingsStore as __aiStore } from '@/lib/ai-provider-router';
import { UsageExhaustedError } from '@/lib/wallet/usage-gate';
import { requireFeature } from '@/lib/subscription/entitlements';
import { subscriptionStateStore as __subStore } from '@/lib/subscription/usage-store';
import { superAdminStore as __adminStore } from '@/lib/super-admin-store';
import { getServerLanSession, isAnonymousSession } from '@/lib/lan-auth';
import { lanSyncStore, sanitizeSnapshotForRole } from '@/lib/lan-sync-store';
import { hasClinicPermission } from '@/lib/rbac';
import { withStores } from '@/lib/persistence/with-stores';
import { AGENTS, ASSISTANT_PAGES, MAX_QUESTION_CHARS, pageContextLine, runAgent, scrubQuestion, type AssistantPage } from '@/lib/ai/orchestrator';
import { isAtlasName, simulationContextLine } from '@/lib/ai/studio-tools';
import { parseLiveSimulation } from '@/lib/studio/sim/liveContext';
import { describeProposal, PROPOSAL_TTL_MINUTES, type AiAction, type AiAuditEntry } from '@/lib/ai/actions';

function localToday(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

const newId = (prefix: string) => `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;

async function handlePOST(req: NextRequest): Promise<Response> {
  const session = await getServerLanSession();
  if (!session || !session.role || isAnonymousSession(session)) {
    return NextResponse.json({ ok: false, error: 'Unauthorized: authentication required.' }, { status: 401 });
  }
  const body = (await req.json().catch(() => null)) as Record<string, unknown> | null;
  const agent = body && typeof body.agent === 'string' ? AGENTS[body.agent] : undefined;
  if (!agent) return NextResponse.json({ ok: false, code: 'UNKNOWN_AGENT', error: 'Unknown assistant.' }, { status: 400 });
  const role = session.role;
  if (!agent.roles.includes(role)) {
    return NextResponse.json({ ok: false, code: 'FORBIDDEN', error: 'هذا المساعد غير متاح لحسابك.', errorEn: 'This assistant is not available to your account.' }, { status: 403 });
  }
  const planGate = requireFeature(agent.feature);
  if (planGate) return planGate;

  // No provider key anywhere: say so plainly rather than "try again later".
  if (!aiIsConfigured()) {
    return NextResponse.json(
      { ok: false, code: 'AI_NOT_CONFIGURED', error: 'لم يُضبط مفتاح أي مزوّد للذكاء الاصطناعي. أضِف المفتاح في الإعدادات ← الذكاء الاصطناعي أو في متغيرات الخادم.', errorEn: 'No AI provider key is set. Add one in Settings → AI or in the server environment.' },
      { status: 503 }
    );
  }

  const question = typeof body!.question === 'string' ? body!.question.trim() : '';
  if (!question) return NextResponse.json({ ok: false, error: 'Write a question.' }, { status: 400 });
  if (question.length > MAX_QUESTION_CHARS) return NextResponse.json({ ok: false, error: `Keep the question under ${MAX_QUESTION_CHARS} characters.` }, { status: 400 });
  const language: 'ar' | 'en' = body!.language === 'en' ? 'en' : 'ar';

  const full = await lanSyncStore.refresh();
  if (agent.permission && !hasClinicPermission(role, agent.permission, full.accessPolicy)) {
    return NextResponse.json({ ok: false, code: 'FORBIDDEN', error: 'هذا المساعد يحتاج صلاحية الاطلاع على المالية.', errorEn: 'This assistant needs permission to view finances.' }, { status: 403 });
  }
  // The clinic may switch the assistant off for reception.
  if (role === 'secretary' && full.aiPreferences?.secretaryCanUseAi === false) {
    return NextResponse.json({ ok: false, code: 'FORBIDDEN', error: 'المساعد الذكي غير مفعّل للاستقبال.', errorEn: 'The assistant is switched off for reception.' }, { status: 403 });
  }
  // Where the user is: a known page and, optionally, the patient open on screen.
  const ctxBody = body!.context && typeof body!.context === 'object' ? (body!.context as Record<string, unknown>) : {};
  const page = (ASSISTANT_PAGES as readonly string[]).includes(String(ctxBody.page)) ? (ctxBody.page as AssistantPage) : undefined;
  const canReadClinical = hasClinicPermission(role, 'read_clinical_records', full.accessPolicy);
  const focusPatientId =
    canReadClinical && typeof ctxBody.patientId === 'string' && full.patients.some((p) => p.id === ctxBody.patientId) ? ctxBody.patientId : undefined;
  const names = full.patients.map((p) => p.fullName);
  const history = Array.isArray(body!.history)
    ? (body!.history as unknown[])
        .filter((t): t is { q: string; a: string } => !!t && typeof (t as { q?: unknown }).q === 'string' && typeof (t as { a?: unknown }).a === 'string')
        .slice(-4)
        .map((t) => ({ q: scrubQuestion(t.q.slice(0, 400), names), a: scrubQuestion(t.a.slice(0, 600), names) }))
    : [];
  // Tools see exactly what this role may see.
  const snapshot = sanitizeSnapshotForRole(role, full);
  const by = (session.displayName || session.userId || role).slice(0, 80);
  const audit: AiAuditEntry[] = [];
  const now = () => new Date().toISOString();

  let run;
  try {
    run = await runAgent({
      agent,
      language,
      question: scrubQuestion(question, names),
      history,
      context: [
        pageContextLine(page, Boolean(focusPatientId)),
        // The studio's simulation on screen: a code, a step and counts, checked here.
        agent.id === 'anatomy_studio' ? simulationContextLine(parseLiveSimulation(ctxBody.simulation, isAtlasName)) : '',
      ]
        .filter(Boolean)
        .join(' '),
      ctx: {
        snapshot,
        role,
        canViewFinances: hasClinicPermission(role, 'view_finances', full.accessPolicy),
        canManageFinances: hasClinicPermission(role, 'manage_finances', full.accessPolicy),
        canReadClinical,
        focusPatientId,
        today: localToday(),
        newId: () => newId('mem'),
      },
      callModel: async (systemPrompt, userPrompt) =>
        (await executeAiTask({ task: agent.task, feature: agent.feature, systemPrompt, userPrompt, expectJson: true })).text,
      audit: (e) => audit.push({ id: newId('aud'), at: now(), by, role, agent: agent.id, ...e }),
    });
  } catch (err) {
    if (audit.length) await lanSyncStore.transaction(() => lanSyncStore.recordAiRun(audit, [])).catch(() => undefined);
    if (err instanceof UsageExhaustedError) {
      return NextResponse.json({ ok: false, code: err.denial.code, error: err.denial.error, errorEn: err.denial.errorEn }, { status: 402 });
    }
    console.warn('[LOGOS AI agent]', err);
    return NextResponse.json(
      { ok: false, code: 'AI_UNAVAILABLE', error: 'المساعد الذكي غير متاح حالياً. حاول لاحقاً.', errorEn: 'The assistant is not available right now. Try again later.' },
      { status: 503 }
    );
  }

  const expiresAt = new Date(Date.now() + PROPOSAL_TTL_MINUTES * 60_000).toISOString();
  const proposals: AiAction[] = run.proposals.map((p) => ({
    id: newId('aip'),
    agent: agent.id,
    payload: p.payload,
    reason: p.reason,
    status: 'proposed',
    proposedAt: now(),
    proposedFor: by,
    expiresAt,
  }));
  await lanSyncStore.transaction(() => lanSyncStore.recordAiRun(audit, proposals));

  return NextResponse.json({
    ok: true,
    answer: run.answer,
    report: run.report ?? null,
    unverifiedFigures: run.unverifiedFigures,
    confidence: run.confidence,
    sources: run.sources,
    proposals: proposals.map((p) => {
      const [ar, en] = describeProposal(p.payload);
      return { id: p.id, kind: p.payload.kind, summaryAr: ar, summaryEn: en, reason: p.reason, expiresAt: p.expiresAt };
    }),
    toolsUsed: run.steps.map((s) => ({ tool: s.tool, ok: s.ok })),
    viewActions: run.views,
  });
}

export async function POST(req: NextRequest) {
  return withStores([__aiStore, __subStore, __adminStore], () => handlePOST(req));
}

/** Whether the assistant can answer: some enabled provider has a key. Signed-in users only; no key is shown. */
async function handleGET(): Promise<Response> {
  const session = await getServerLanSession();
  if (!session || !session.role || isAnonymousSession(session)) {
    return NextResponse.json({ ok: false, error: 'Unauthorized: authentication required.' }, { status: 401 });
  }
  return NextResponse.json({ ok: true, online: aiIsConfigured() });
}

export async function GET() {
  return withStores([__aiStore], () => handleGET());
}
