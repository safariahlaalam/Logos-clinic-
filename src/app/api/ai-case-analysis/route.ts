// Surgical Studio: AI surgical case analysis. Extracts a structured case from one
// pasted report so the studio can show the anatomy it names. Nothing is saved to a
// patient record; the audit keeps counts only, never report text.
import { NextRequest, NextResponse } from 'next/server';
import { executeAiTask, aiSettingsStore as __aiStore } from '@/lib/ai-provider-router';
import { UsageExhaustedError } from '@/lib/wallet/usage-gate';
import { requireFeature } from '@/lib/subscription/entitlements';
import { subscriptionStateStore as __subStore } from '@/lib/subscription/usage-store';
import { superAdminStore as __adminStore } from '@/lib/super-admin-store';
import { getServerLanSession, isAnonymousSession } from '@/lib/lan-auth';
import { lanSyncStore } from '@/lib/lan-sync-store';
import { hasClinicPermission } from '@/lib/rbac';
import { aiUseAllowed } from '@/lib/clinic-profile';
import { withStores } from '@/lib/persistence/with-stores';
import { scrubQuestion } from '@/lib/ai/orchestrator';
import type { AiAuditEntry } from '@/lib/ai/actions';
import {
  CASE_REPORT_TYPES,
  MAX_CASE_REPORT_CHARS,
  buildCaseSystemPrompt,
  buildCaseUserPrompt,
  caseCounts,
  validateCaseExtraction,
  type CaseReportType,
} from '@/lib/studio/caseExtraction';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const FEATURE = 'ai_clinical_copilot' as const;
const newId = (prefix: string) => `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;

function parseJson(text: string): unknown {
  const cleaned = text.replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/i, '').trim();
  try {
    return JSON.parse(cleaned);
  } catch {
    const s = cleaned.indexOf('{');
    const e = cleaned.lastIndexOf('}');
    return s >= 0 && e > s ? JSON.parse(cleaned.slice(s, e + 1)) : null;
  }
}

async function handlePOST(req: NextRequest): Promise<Response> {
  const session = await getServerLanSession();
  if (!session || !session.role || isAnonymousSession(session)) {
    return NextResponse.json({ ok: false, error: 'Unauthorized: authentication required.' }, { status: 401 });
  }
  const full = await lanSyncStore.refresh();
  // A report is clinical information: only those who may read clinical records.
  if (!hasClinicPermission(session.role, 'read_clinical_records', full.accessPolicy)) {
    return NextResponse.json(
      { ok: false, code: 'FORBIDDEN', error: 'تحليل الحالة يحتاج صلاحية الاطلاع على السجلات السريرية.', errorEn: 'Case analysis needs permission to read clinical records.' },
      { status: 403 }
    );
  }
  const clinicGate = aiUseAllowed(full.aiPreferences, session.role, FEATURE);
  if (!clinicGate.ok) return NextResponse.json({ ok: false, code: clinicGate.code, error: clinicGate.messageAr, errorEn: clinicGate.messageEn }, { status: 403 });
  const planGate = requireFeature(FEATURE);
  if (planGate) return planGate;

  const body = (await req.json().catch(() => null)) as Record<string, unknown> | null;
  const report = typeof body?.report === 'string' ? body.report.trim() : '';
  if (report.length < 20) return NextResponse.json({ ok: false, error: 'الصق نص التقرير أولاً.', errorEn: 'Paste the report text first.' }, { status: 400 });
  if (report.length > MAX_CASE_REPORT_CHARS) {
    return NextResponse.json(
      { ok: false, error: `التقرير أطول من ${MAX_CASE_REPORT_CHARS} حرف.`, errorEn: `Keep the report under ${MAX_CASE_REPORT_CHARS} characters.` },
      { status: 400 }
    );
  }
  const reportType: CaseReportType = (CASE_REPORT_TYPES as readonly string[]).includes(String(body?.reportType)) ? (body!.reportType as CaseReportType) : 'radiology';

  // De-identify before the text leaves the clinic: the clinic's patient names,
  // long numbers (phones, IDs, file numbers) and email addresses.
  const safe = scrubQuestion(report, full.patients.map((p) => p.fullName)).replace(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi, '[email]');

  const by = (session.displayName || session.userId || session.role).slice(0, 80);
  const audit = (ok: boolean, note: string): AiAuditEntry => ({
    id: newId('aud'),
    at: new Date().toISOString(),
    by,
    role: session.role,
    agent: 'case_analysis',
    kind: 'model',
    name: `case_extraction:${reportType}`,
    ok,
    note,
  });

  let raw: unknown;
  try {
    const result = await executeAiTask({
      task: 'medical_copilot',
      feature: FEATURE,
      systemPrompt: buildCaseSystemPrompt(),
      userPrompt: buildCaseUserPrompt(reportType, safe),
      expectJson: true,
      temperatureOverride: 0,
    });
    raw = parseJson(result.text);
  } catch (err) {
    await lanSyncStore.transaction(() => lanSyncStore.recordAiRun([audit(false, 'model unavailable')], [])).catch(() => undefined);
    if (err instanceof UsageExhaustedError) {
      return NextResponse.json({ ok: false, code: err.denial.code, error: err.denial.error, errorEn: err.denial.errorEn }, { status: 402 });
    }
    console.warn('[LOGOS case analysis]', err instanceof Error ? err.message : 'error');
    return NextResponse.json(
      { ok: false, code: 'AI_UNAVAILABLE', error: 'تحليل الحالة غير متاح حالياً. حاول لاحقاً.', errorEn: 'Case analysis is not available right now. Try again later.' },
      { status: 503 }
    );
  }

  // Only what the report says: items whose quote is not in it are left out.
  const extracted = validateCaseExtraction(raw, safe, reportType);
  await lanSyncStore.transaction(() => lanSyncStore.recordAiRun([audit(raw !== null, caseCounts(extracted))], []));
  return NextResponse.json({ ok: true, case: extracted, deidentifiedReport: safe });
}

export async function POST(req: NextRequest) {
  return withStores([__aiStore, __subStore, __adminStore], () => handlePOST(req));
}
