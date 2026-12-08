import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { addMemory, MAX_MEMORY_ENTRIES, normalizeMemoryInput, patientDataIn, removeMemory, wordMatchIndex, type ClinicMemoryEntry } from '@/lib/ai/clinic-memory';
import { AGENTS, runAgent, scrubQuestion, type ModelCall } from '@/lib/ai/orchestrator';
import { applyAction, dismissAction, mayDecide, undoAction, type AiAction, type ActionTarget } from '@/lib/ai/actions';
import type { ToolContext } from '@/lib/ai/tools';
import type { ClinicSyncSnapshot } from '@/lib/lan-sync-store';
import type { ClinicService } from '@/lib/finance/price-list';

const NAMES = ['أحمد كريم جاسم', 'Sara Ali'];

describe('clinic memory holds clinic facts, never patient data', () => {
  it('refuses phone numbers, emails and registered patient names (any Arabic letter form)', () => {
    expect(patientDataIn('Call 0770 123 4567 first', NAMES)).toBe('a phone or ID number');
    expect(patientDataIn('mail x@y.com', NAMES)).toBe('an email address');
    expect(patientDataIn('احمد كريم جاسم يفضل الصباح', NAMES)).toBe('a patient name');
    expect(patientDataIn('sara ali prefers mornings', NAMES)).toBe('a patient name');
    expect(patientDataIn('Consultation is 25000 IQD; we prefer morning surgery', NAMES)).toBeNull();
    expect(patientDataIn('Sara is the nurse', NAMES)).toBeNull(); // one common word is not identifying
    expect(() => normalizeMemoryInput({ id: 'mem-123456', kind: 'preference', text: 'Sara Ali likes calls' }, NAMES)).toThrow(/patient data/);
    expect(() => normalizeMemoryInput({ id: 'mem-123456', kind: 'diagnosis', text: 'x y z' }, NAMES)).toThrow();
  });

  it('adds, removes, caps and finds by words', () => {
    let list: ClinicMemoryEntry[] = [];
    list = addMemory(list, { id: 'mem-000001', kind: 'pricing', text: 'Follow-up visits within 14 days are free' }, 'Dr', '2026-12-01T00:00:00Z', 'staff');
    list = addMemory(list, { id: 'mem-000002', kind: 'pattern', text: 'Thursday afternoons are the busiest' }, 'Dr', '2026-12-02T00:00:00Z', 'staff');
    expect(addMemory(list, { id: 'mem-000001', kind: 'pricing', text: 'dup' }, 'Dr', 'x', 'staff')).toBe(list);
    expect(wordMatchIndex(list).search('are follow-up visits free?', 5).map((m) => m.id)).toEqual(['mem-000001']);
    expect(wordMatchIndex(list).search('busiest day', 5).map((m) => m.id)).toEqual(['mem-000002']);
    expect(removeMemory(list, 'mem-000001').map((m) => m.id)).toEqual(['mem-000002']);
    const full = Array.from({ length: MAX_MEMORY_ENTRIES }, (_, i) => ({ id: `m-${i}`, kind: 'pattern', text: 't', createdAt: '', createdBy: '', origin: 'staff' }) as ClinicMemoryEntry);
    expect(() => addMemory(full, { id: 'mem-x00001', kind: 'pattern', text: 'one more' }, 'Dr', 'x', 'staff')).toThrow(/full/);
  });
});

describe('questions leave the clinic without patient names or numbers', () => {
  it('replaces names (letter variants too) and phone numbers', () => {
    expect(scrubQuestion('How is احمد كريم جاسم doing? call 07701234567', NAMES)).toBe('How is [patient] doing? call [number]');
    expect(scrubQuestion('Did Sara Ali pay?', NAMES)).toBe('Did [patient] pay?');
    expect(scrubQuestion('Why is Sara late today?', NAMES)).toBe('Why is Sara late today?');
  });
});

const services: ClinicService[] = [
  { id: 'svc-consult', name: 'Consultation', kind: 'consultation', priceIqd: 25000, directCostIqd: 2000, active: true, updatedAt: '' },
  { id: 'svc-ecg', name: 'ECG', kind: 'procedure', priceIqd: 15000, active: true, updatedAt: '' },
];

function ctx(over: Partial<ToolContext> = {}): ToolContext {
  const snapshot = {
    appointments: [
      { appointmentDate: '2026-12-08', status: 'waiting', visitKind: 'consultation', delayMinutes: 10, feeIqd: 25000, patientName: 'Sara Ali', patientPhone: '0770' },
      { appointmentDate: '2026-12-08', status: 'completed', visitKind: 'follow_up', delayMinutes: 0, feeIqd: 0, patientName: 'X Y', patientPhone: '0771' },
    ],
    services,
    patients: NAMES.map((fullName, i) => ({ id: `p${i}`, fullName })),
    clinicMemory: [],
  } as unknown as ClinicSyncSnapshot;
  let n = 0;
  return { snapshot, role: 'doctor', canViewFinances: true, canManageFinances: true, today: '2026-12-08', newId: () => `mem-test${++n}0`, ...over };
}

const scripted = (...replies: string[]): ModelCall & { prompts: string[] } => {
  const prompts: string[] = [];
  const fn = (async (_s: string, u: string) => {
    prompts.push(u);
    return replies.shift() ?? '{"answer":"done","confidence":"low","sources":[]}';
  }) as ModelCall & { prompts: string[] };
  fn.prompts = prompts;
  return fn;
};

describe('orchestrator', () => {
  const agent = AGENTS.clinic_assistant;

  it('calls a tool, answers with the sources it read; tool data never includes patient details', async () => {
    const model = scripted('{"tool":"clinic_day","args":{}}', '{"answer":"2 patients today, 1 waiting.","confidence":"high","sources":["appointments:2026-12-08","made-up"]}');
    const audit: string[] = [];
    const run = await runAgent({ agent, question: 'How busy is today?', language: 'en', ctx: ctx(), callModel: model, audit: (e) => audit.push(`${e.kind}:${e.name}:${e.ok}`) });
    expect(run.answer).toBe('2 patients today, 1 waiting.');
    expect(run.confidence).toBe('high');
    expect(run.sources.map((s) => s.id)).toEqual(['appointments:2026-12-08']); // invented source dropped
    expect(model.prompts[1]).toContain('"total":2');
    expect(model.prompts[1]).not.toMatch(/Sara|0770/);
    expect(audit).toEqual(['model:financial_consultant:true', 'tool:clinic_day:true', 'model:financial_consultant:true']);
  });

  it('an answer without reading clinic data or citing a source is low confidence', async () => {
    const run = await runAgent({ agent, question: 'Hi', language: 'en', ctx: ctx(), callModel: scripted('{"answer":"Hello","confidence":"high","sources":[]}') });
    expect(run.confidence).toBe('low');
  });

  it('refuses tools outside the agent, retries bad JSON, and stops after the step limit', async () => {
    const run = await runAgent({
      agent,
      question: 'x',
      language: 'en',
      ctx: ctx(),
      maxSteps: 2,
      callModel: scripted('{"tool":"delete_everything","args":{}}', 'not json', '{"tool":"price_list","args":{}}', '{"tool":"price_list","args":{}}', '{"answer":"ok","confidence":"medium","sources":["price-list"]}'),
    });
    expect(run.steps.map((s) => `${s.tool}:${s.ok}`)).toEqual(['delete_everything:false', 'price_list:true']);
    expect(run.answer).toBe('ok');
  });

  it('a price change is only a proposal; the role must be allowed to change prices', async () => {
    const c = ctx();
    const run = await runAgent({
      agent,
      question: 'Raise the ECG price to 20000',
      language: 'en',
      ctx: c,
      callModel: scripted('{"tool":"propose_price_change","args":{"serviceId":"svc-ecg","newPriceIqd":20000,"reason":"Below market"}}', '{"answer":"Proposed; waiting for your confirmation.","confidence":"medium","sources":["price-list"]}'),
    });
    expect(run.proposals).toEqual([{ payload: { kind: 'price_change', serviceId: 'svc-ecg', serviceName: 'ECG', fromIqd: 15000, toIqd: 20000 }, reason: 'Below market' }]);
    expect(services.find((s) => s.id === 'svc-ecg')!.priceIqd).toBe(15000);
    const noRights = await runAgent({ agent, question: 'x', language: 'en', ctx: ctx({ canManageFinances: false }), callModel: scripted('{"tool":"propose_price_change","args":{"serviceId":"svc-ecg","newPriceIqd":20000}}') });
    expect(noRights.proposals).toEqual([]);
    expect(noRights.steps[0]).toMatchObject({ ok: false, error: 'This user may not change prices.' });
  });

  it('a memory proposal with a patient name is refused by the tool', async () => {
    const run = await runAgent({ agent, question: 'x', language: 'en', ctx: ctx(), callModel: scripted('{"tool":"propose_memory_note","args":{"kind":"preference","text":"Sara Ali prefers mornings"}}') });
    expect(run.proposals).toEqual([]);
    expect(run.steps[0].error).toMatch(/patient data/);
  });

  it('a model failure is audited and passed on', async () => {
    const audit: string[] = [];
    await expect(
      runAgent({ agent, question: 'x', language: 'en', ctx: ctx(), callModel: async () => { throw new Error('Primary "SomeProvider" failed'); }, audit: (e) => audit.push(`${e.ok}:${e.note}`) })
    ).rejects.toThrow('SomeProvider');
    expect(audit).toEqual(['false:model call failed']); // the clinic-visible log never carries the raw provider error
  });
});

describe('confirming and undoing AI proposals', () => {
  const action = (over: Partial<AiAction> = {}): AiAction => ({
    id: 'aip-1',
    agent: 'clinic_assistant',
    payload: { kind: 'price_change', serviceId: 'svc-ecg', serviceName: 'ECG', fromIqd: 15000, toIqd: 20000 },
    reason: '',
    status: 'proposed',
    proposedAt: '2026-12-08T10:00:00Z',
    proposedFor: 'Dr',
    expiresAt: '2026-12-08T10:30:00Z',
    ...over,
  });
  const target = (a: AiAction, list = services): ActionTarget => ({ services: list, clinicMemory: [], aiActions: [a] });

  it('confirm applies, undo restores; both refuse when the price changed meanwhile', () => {
    const applied = applyAction(target(action()), 'aip-1', 'Dr', '2026-12-08T10:05:00Z');
    expect(applied.services.find((s) => s.id === 'svc-ecg')!.priceIqd).toBe(20000);
    expect(applied.aiActions[0]).toMatchObject({ status: 'applied', appliedBy: 'Dr' });
    expect(() => applyAction(applied, 'aip-1', 'Dr', '2026-12-08T10:06:00Z')).toThrow(/already handled/);
    const undone = undoAction(applied, 'aip-1', 'Admin', '2026-12-08T11:00:00Z');
    expect(undone.services.find((s) => s.id === 'svc-ecg')!.priceIqd).toBe(15000);
    expect(undone.aiActions[0]).toMatchObject({ status: 'undone', undoneBy: 'Admin' });

    const editedSince = { ...applied, services: applied.services.map((s) => (s.id === 'svc-ecg' ? { ...s, priceIqd: 18000 } : s)) };
    expect(() => undoAction(editedSince, 'aip-1', 'Dr', 'x')).toThrow(/changed again/);
    const stale = services.map((s) => (s.id === 'svc-ecg' ? { ...s, priceIqd: 16000 } : s));
    expect(() => applyAction(target(action(), stale), 'aip-1', 'Dr', '2026-12-08T10:05:00Z')).toThrow(/changed since/);
  });

  it('expired proposals cannot be confirmed; dismissed ones stay on record', () => {
    expect(() => applyAction(target(action()), 'aip-1', 'Dr', '2026-12-08T10:31:00Z')).toThrow(/expired/);
    expect(dismissAction([action()], 'aip-1')[0].status).toBe('dismissed');
  });

  it('memory notes: confirm saves with origin ai, undo removes', () => {
    const a = action({ payload: { kind: 'memory_note', memoryId: 'mem-abc123', memoryKind: 'pricing', text: 'Follow-ups are free' } });
    const applied = applyAction(target(a), 'aip-1', 'Dr', '2026-12-08T10:05:00Z');
    expect(applied.clinicMemory[0]).toMatchObject({ id: 'mem-abc123', origin: 'ai', createdBy: 'Dr' });
    expect(undoAction(applied, 'aip-1', 'Dr', 'x').clinicMemory).toEqual([]);
  });

  it('prices need finance rights; memory needs the doctor or the admin', () => {
    expect(mayDecide('price_change', 'doctor', false)).toBe(false);
    expect(mayDecide('price_change', 'admin', true)).toBe(true);
    expect(mayDecide('memory_note', 'secretary', true)).toBe(false);
  });
});

describe('clinic AI in the real store (temporary data folder)', () => {
  const originalCwd = process.cwd();
  let tmp: string;
  let mod: typeof import('@/lib/lan-sync-store');
  const store = () => mod.lanSyncStore;

  beforeAll(async () => {
    tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'logos-ai-'));
    process.chdir(tmp);
    delete process.env.SUPABASE_URL;
    delete process.env.LOGOS_STORAGE;
    mod = await import('@/lib/lan-sync-store');
    await store().refresh();
  });

  afterAll(() => {
    process.chdir(originalCwd);
    fs.rmSync(tmp, { recursive: true, force: true });
  });

  it('records a run, confirms and undoes through the store, and hides it all from reception', async () => {
    await store().transaction(() => store().upsertService({ id: 'svc-ecg01', name: 'ECG', kind: 'procedure', priceIqd: 15000, active: true }));
    const audit = { id: 'aud-1', at: 'x', by: 'Dr', role: 'doctor' as const, agent: 'clinic_assistant', kind: 'tool' as const, name: 'price_list', ok: true };
    const proposal: AiAction = {
      id: 'aip-store1',
      agent: 'clinic_assistant',
      payload: { kind: 'price_change', serviceId: 'svc-ecg01', serviceName: 'ECG', fromIqd: 15000, toIqd: 20000 },
      reason: '',
      status: 'proposed',
      proposedAt: new Date().toISOString(),
      proposedFor: 'Dr',
      expiresAt: new Date(Date.now() + 60_000).toISOString(),
    };
    await store().transaction(() => store().recordAiRun([audit], [proposal]));
    await store().transaction(() => store().decideAiAction('aip-store1', 'confirm', 'Dr', { ...audit, id: 'aud-2', kind: 'confirm', name: 'price_change' }));
    expect(store().getSnapshot().services!.find((s) => s.id === 'svc-ecg01')!.priceIqd).toBe(20000);
    await store().transaction(() => store().decideAiAction('aip-store1', 'undo', 'Dr', { ...audit, id: 'aud-3', kind: 'undo', name: 'price_change' }));
    const snap = store().getSnapshot();
    expect(snap.services!.find((s) => s.id === 'svc-ecg01')!.priceIqd).toBe(15000);
    expect(snap.aiAudit!.map((a) => a.kind)).toEqual(['tool', 'confirm', 'undo']);
    await store().transaction(() => store().addClinicMemory({ id: 'mem-store1', kind: 'pattern', text: 'Busy Thursdays' }, 'Dr', { ...audit, id: 'aud-4', kind: 'confirm' }));
    const reception = mod.sanitizeSnapshotForRole('secretary', store().getSnapshot());
    expect([reception.clinicMemory, reception.aiActions, reception.aiAudit]).toEqual([[], [], []]);
    expect(mod.sanitizeSnapshotForRole('admin', store().getSnapshot()).clinicMemory).toHaveLength(1);
  });
});
