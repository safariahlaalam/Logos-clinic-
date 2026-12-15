import { NextRequest } from 'next/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const h = vi.hoisted(() => ({
  session: { role: 'doctor', userId: 'u1', displayName: 'Dr A' } as Record<string, unknown> | null,
  canRead: true,
  planDenied: false,
  modelText: '{}',
  modelFails: false,
  prompts: [] as Array<{ systemPrompt: string; userPrompt: string; feature?: string }>,
  audit: [] as Array<Record<string, unknown>>,
}));

vi.mock('@/lib/persistence/with-stores', () => ({ withStores: (_s: unknown, fn: () => unknown) => fn() }));
vi.mock('@/lib/super-admin-store', () => ({ superAdminStore: {} }));
vi.mock('@/lib/subscription/usage-store', () => ({ subscriptionStateStore: {} }));
vi.mock('@/lib/subscription/entitlements', async () => {
  const { NextResponse } = await import('next/server');
  return { requireFeature: () => (h.planDenied ? NextResponse.json({ ok: false, code: 'PLAN' }, { status: 402 }) : null) };
});
vi.mock('@/lib/lan-auth', () => ({
  getServerLanSession: async () => h.session,
  isAnonymousSession: (s: Record<string, unknown>) => s.role === 'anonymous',
}));
vi.mock('@/lib/rbac', () => ({ hasClinicPermission: () => h.canRead }));
vi.mock('@/lib/lan-sync-store', () => ({
  lanSyncStore: {
    refresh: async () => ({ patients: [{ id: 'p1', fullName: 'Ahmed Kareem Hassan' }], accessPolicy: undefined, aiPreferences: undefined }),
    transaction: async (fn: () => unknown) => fn(),
    recordAiRun: (audit: Array<Record<string, unknown>>) => h.audit.push(...audit),
  },
}));
vi.mock('@/lib/ai-provider-router', () => ({
  aiSettingsStore: {},
  executeAiTask: async (req: { systemPrompt: string; userPrompt: string; feature?: string }) => {
    h.prompts.push(req);
    if (h.modelFails) throw new Error('down');
    return { text: h.modelText, usedFallback: false };
  },
}));

import { POST } from '@/app/api/ai-case-analysis/route';

const REPORT =
  'Patient Ahmed Kareem Hassan, phone 07701234567. CT abdomen: a 3.2 x 2.8 cm hypodense lesion in segment VI of the liver, abutting the portal vein.';
const call = (body: unknown) =>
  POST(new NextRequest('http://localhost/api/ai-case-analysis', { method: 'POST', body: JSON.stringify(body), headers: { 'content-type': 'application/json' } }));

beforeEach(() => {
  h.session = { role: 'doctor', userId: 'u1', displayName: 'Dr A' };
  h.canRead = true;
  h.planDenied = false;
  h.modelFails = false;
  h.prompts = [];
  h.audit = [];
  h.modelText = JSON.stringify({
    organs: [{ text: 'Liver', side: '', quote: 'segment VI of the liver' }],
    lesions: [{ text: 'Hypodense lesion', sizes: [{ value: '3.2', unit: 'cm' }], quote: 'a 3.2 x 2.8 cm hypodense lesion' }],
    diagnoses: [{ text: 'Metastasis', status: 'confirmed', quote: 'liver metastases' }],
  });
});

describe('case analysis route', () => {
  it('needs a signed-in user who may read clinical records, and the plan feature', async () => {
    h.session = null;
    expect((await call({ report: REPORT })).status).toBe(401);
    h.session = { role: 'secretary' };
    h.canRead = false;
    expect((await call({ report: REPORT })).status).toBe(403);
    h.canRead = true;
    h.planDenied = true;
    h.session = { role: 'doctor' };
    expect((await call({ report: REPORT })).status).toBe(402);
    expect(h.prompts).toHaveLength(0);
  });

  it('rejects empty and over-long reports without calling the model', async () => {
    expect((await call({ report: 'short' })).status).toBe(400);
    expect((await call({ report: 'x'.repeat(12001) })).status).toBe(400);
    expect(h.prompts).toHaveLength(0);
  });

  it('removes the patient name and phone number before the report leaves the clinic', async () => {
    const res = await call({ report: REPORT, reportType: 'ct' });
    expect(res.status).toBe(200);
    const sent = h.prompts[0].userPrompt;
    expect(sent).not.toMatch(/Ahmed|Kareem|Hassan|07701234567/);
    expect(sent).toContain('segment VI of the liver');
    expect(h.prompts[0].feature).toBe('ai_clinical_copilot');
  });

  it('returns only checked items and audits counts, not report text', async () => {
    const data = await (await call({ report: REPORT, reportType: 'ct' })).json();
    expect(data.case.organs).toHaveLength(1);
    expect(data.case.diagnoses).toEqual([]);
    expect(data.case.dropped).toBe(1);
    expect(data.case.lesions[0].sizesMm).toEqual([32]);
    expect(h.audit).toHaveLength(1);
    expect(h.audit[0]).toMatchObject({ agent: 'case_analysis', kind: 'model', ok: true, by: 'Dr A' });
    expect(JSON.stringify(h.audit)).not.toMatch(/liver|Ahmed|hypodense|segment|portal/i);
  });

  it('answers 503 and audits the failure when the model is unavailable', async () => {
    h.modelFails = true;
    const res = await call({ report: REPORT });
    expect(res.status).toBe(503);
    expect(h.audit[0]).toMatchObject({ ok: false });
  });
});
