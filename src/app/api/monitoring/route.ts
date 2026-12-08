import { NextRequest, NextResponse } from 'next/server';
import { executeAiTask, aiSettingsStore } from '@/lib/ai-provider-router';
import { UsageExhaustedError } from '@/lib/wallet/usage-gate';
import { requireFeature } from '@/lib/subscription/entitlements';
import { subscriptionStateStore } from '@/lib/subscription/usage-store';
import { superAdminStore } from '@/lib/super-admin-store';
import { getServerLanSession, isAnonymousSession, type LanSessionPayload } from '@/lib/lan-auth';
import { lanSyncStore } from '@/lib/lan-sync-store';
import { withStores } from '@/lib/persistence/with-stores';
import { runMonitoringIfDue } from '@/lib/monitoring/runner';
import { canSeeArea, dismiss, findingForAi, markRead, monitoringForRole, setExplanation, type MonitorNotification } from '@/lib/monitoring/checks';
import { figuresFromData, unsupportedFigures } from '@/lib/ai/figures';
import type { AiAuditEntry } from '@/lib/ai/actions';

const userKey = (s: LanSessionPayload) => (s.userId || s.displayName || s.role).slice(0, 80);
const newId = (prefix: string) => `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;

async function session() {
  const s = await getServerLanSession();
  return s && s.role && !isAnonymousSession(s) ? s : null;
}
const unauthorized = () => NextResponse.json({ ok: false, error: 'Unauthorized: authentication required.' }, { status: 401 });

/** The notifications this user may see, and how many are unread. */
async function list(s: LanSessionPayload) {
  const snap = await lanSyncStore.refresh();
  const me = userKey(s);
  const notifications = monitoringForRole(snap.monitoring, s.role, snap.accessPolicy)?.notifications ?? [];
  return {
    ok: true,
    me,
    lastChangedAt: snap.monitoring?.lastChangedAt ?? null,
    unread: notifications.filter((n) => n.status === 'open' && !n.readBy.includes(me)).length,
    notifications,
  };
}

async function handleGET(): Promise<Response> {
  const s = await session();
  if (!s) return unauthorized();
  const gate = requireFeature('proactive_monitoring');
  if (gate) return gate;
  await runMonitoringIfDue();
  return NextResponse.json(await list(s));
}

const SYSTEM = (language: 'ar' | 'en') =>
  [
    'You explain one alert from a clinic monitoring system to the clinic owner.',
    'Write 3 to 5 short sentences: what happened, why it most likely happened, and what to do first.',
    'Use only the figures given. Every number you write must appear in the alert exactly as given; do not compute new numbers, estimate money or compare with other clinics.',
    'Plain text only, no lists, no markdown.',
    language === 'ar' ? 'Write in Arabic (Iraqi clinic context, formal Modern Standard Arabic).' : 'Write in English.',
  ].join('\n');

async function handlePOST(req: NextRequest): Promise<Response> {
  const s = await session();
  if (!s) return unauthorized();
  const gate = requireFeature('proactive_monitoring');
  if (gate) return gate;
  const body = (await req.json().catch(() => null)) as Record<string, unknown> | null;
  const action = body && typeof body.action === 'string' ? body.action : '';
  const me = userKey(s);
  const now = new Date().toISOString();

  if (action === 'run_now') {
    if (s.role !== 'doctor' && s.role !== 'admin') return NextResponse.json({ ok: false, error: 'Only the doctor or the clinic admin can run the checks now.' }, { status: 403 });
    await runMonitoringIfDue(true);
    return NextResponse.json(await list(s));
  }

  const snap = await lanSyncStore.refresh();
  const visible = (id: unknown): MonitorNotification | undefined =>
    typeof id === 'string' ? snap.monitoring?.notifications.find((n) => n.id === id && canSeeArea(s.role, n.area, snap.accessPolicy)) : undefined;

  if (action === 'mark_read') {
    const ids = Array.isArray(body!.ids) ? (body!.ids as unknown[]).filter((id) => visible(id)).map(String) : [];
    if (ids.length) await lanSyncStore.transaction(() => lanSyncStore.updateMonitoring((m) => markRead(m, ids, me)));
    return NextResponse.json(await list(s));
  }

  if (action === 'dismiss') {
    const n = visible(body!.id);
    if (!n) return NextResponse.json({ ok: false, error: 'Notification not found.' }, { status: 404 });
    await lanSyncStore.transaction(() => lanSyncStore.updateMonitoring((m) => dismiss(m, n.id, s.displayName || me, now)));
    return NextResponse.json(await list(s));
  }

  if (action === 'explain') {
    const n = visible(body!.id);
    if (!n) return NextResponse.json({ ok: false, error: 'Notification not found.' }, { status: 404 });
    const aiGate = requireFeature('ai_monitoring_explanations');
    if (aiGate) return aiGate;
    const language: 'ar' | 'en' = body!.language === 'en' ? 'en' : 'ar';
    const finding = findingForAi(n); // no patient references leave the clinic
    const audit = (ok: boolean, note?: string): AiAuditEntry => ({ id: newId('aud'), at: now, by: me, role: s.role, agent: 'monitoring', kind: 'model', name: 'alert_explanation', ok, ...(note ? { note } : {}) });
    let text: string;
    try {
      const res = await executeAiTask({
        task: n.area === 'quality' ? 'clinical_report' : 'financial_consultant',
        feature: 'ai_monitoring_explanations',
        systemPrompt: SYSTEM(language),
        userPrompt: `Alert:\n${JSON.stringify(finding, null, 2)}`,
      });
      text = res.text.trim().slice(0, 2000);
    } catch (err) {
      await lanSyncStore.transaction(() => lanSyncStore.recordAiRun([audit(false, 'model call failed')], [])).catch(() => undefined);
      if (err instanceof UsageExhaustedError) {
        return NextResponse.json({ ok: false, code: err.denial.code, error: err.denial.error, errorEn: err.denial.errorEn }, { status: 402 });
      }
      console.warn('[LOGOS monitoring explain]', err);
      return NextResponse.json(
        { ok: false, code: 'AI_UNAVAILABLE', error: 'الشرح الذكي غير متاح حالياً. حاول لاحقاً.', errorEn: 'The AI explanation is not available right now. Try again later.' },
        { status: 503 }
      );
    }
    const unverifiedFigures = unsupportedFigures(text, figuresFromData([finding]));
    await lanSyncStore.transaction(() => {
      lanSyncStore.recordAiRun([audit(true, unverifiedFigures.length ? 'figures not in the alert' : undefined)], []);
      return lanSyncStore.updateMonitoring((m) => setExplanation(m, n.id, { text, language, at: now, by: s.displayName || me, unverifiedFigures }));
    });
    return NextResponse.json(await list(s));
  }

  return NextResponse.json({ ok: false, error: 'Unknown action.' }, { status: 400 });
}

export async function GET() {
  return withStores([subscriptionStateStore, superAdminStore], () => handleGET());
}

export async function POST(req: NextRequest) {
  return withStores([aiSettingsStore, subscriptionStateStore, superAdminStore], () => handlePOST(req));
}
