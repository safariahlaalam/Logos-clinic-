import { describe, expect, it } from 'vitest';
import { AGENTS, runAgent, systemPromptFor, type ModelCall } from '@/lib/ai/orchestrator';
import { STUDIO_TOOLS } from '@/lib/ai/studio-tools';
import type { ToolContext, ToolResult } from '@/lib/ai/tools';
import type { ClinicSyncSnapshot } from '@/lib/lan-sync-store';

// The studio tools read no clinic data: an empty snapshot is enough, and any patient
// data placed in it must never come out.
const ctx: ToolContext = {
  snapshot: { patients: [{ id: 'p1', fullName: 'Sara Ali' }], appointments: [] } as unknown as ClinicSyncSnapshot,
  role: 'doctor',
  canViewFinances: false,
  canManageFinances: false,
  today: '2026-12-15',
  newId: () => 'x',
};

const run = (tool: string, args: Record<string, unknown>) => STUDIO_TOOLS[tool].run(ctx, args);
const ok = (r: ToolResult) => {
  if (!r.ok) throw new Error(r.error);
  return r;
};

const scripted = (...replies: string[]): ModelCall & { prompts: string[] } => {
  const prompts: string[] = [];
  const fn = (async (_s: string, u: string) => {
    prompts.push(u);
    return replies.shift() ?? '{"answer":"done","confidence":"low","sources":[]}';
  }) as ModelCall & { prompts: string[] };
  fn.prompts = prompts;
  return fn;
};

describe('studio tools look up the real atlas', () => {
  it('finds structures by English name, with side and region', () => {
    const r = ok(run('studio_find_structure', { query: 'femur' }));
    const matches = (r.data as { matches: Array<{ name: string; side: string; region: string }> }).matches;
    expect(matches.filter((m) => m.name === 'Femur').map((m) => m.side).sort()).toEqual(['left', 'right']);
    expect(matches.find((m) => m.name === 'Femur')?.region).toBe('lower_limb');
    expect(ok(run('studio_find_structure', { query: 'unicorn horn' })).data).toMatchObject({ matches: [] });
    expect(run('studio_find_structure', { query: 'a' }).ok).toBe(false);
  });

  it('shows a structure only if it exists, asking for the side of paired ones', () => {
    expect(run('studio_show_structure', { name: 'Unicorn horn' }).ok).toBe(false);
    const noSide = run('studio_show_structure', { name: 'Femur' });
    expect(noSide.ok).toBe(false);
    const r = ok(run('studio_show_structure', { name: 'femur', side: 'left', mode: 'isolate' }));
    expect(r.view).toMatchObject({ type: 'structure', mode: 'isolate', region: 'lower_limb', name: 'Femur', side: 'left' });
    const heart = ok(run('studio_show_structure', { name: 'Left ventricle', mode: 'nonsense' }));
    expect(heart.view).toMatchObject({ type: 'structure', mode: 'focus', region: 'heart' });
  });

  it('validates regions, layers, pathways, procedures and views against what exists', () => {
    expect(ok(run('studio_show_region', { region: 'heart' })).view).toEqual({ type: 'region', region: 'heart' });
    expect(run('studio_show_region', { region: 'spleen-of-mars' }).ok).toBe(false);
    expect(ok(run('studio_show_layer', { layer: 'skin', visible: false })).view).toEqual({ type: 'layer', layer: 'skin', visible: false });
    expect(run('studio_show_layer', { layer: 'aura' }).ok).toBe(false);
    expect(ok(run('studio_trace_pathway', { pathway: 'za_left_coronary' })).view).toMatchObject({ type: 'pathway', region: 'heart' });
    expect(run('studio_trace_pathway', { pathway: 'nope' }).ok).toBe(false);
    expect(ok(run('studio_open_procedure', { procedure: 'appendectomy' })).data).toMatchObject({ review: 'draft' });
    expect(run('studio_open_procedure', { procedure: 'heart-transplant-by-ai' }).ok).toBe(false);
    expect(ok(run('studio_set_view', { view: 'posterior' })).view).toEqual({ type: 'view', view: 'posterior' });
    expect(run('studio_set_view', { view: 'inside' }).ok).toBe(false);
  });

  it('controls the heart teaching view within its limits', () => {
    expect(ok(run('studio_heart', { beat: true, bpm: 90, block: 'LAD' })).view).toEqual({ type: 'heart', beat: true, bpm: 90, block: 'Anterior interventricular artery' });
    expect(ok(run('studio_heart', { block: 'none' })).view).toEqual({ type: 'heart', block: null });
    expect(run('studio_heart', { bpm: 300 }).ok).toBe(false);
    expect(run('studio_heart', { block: 'PDA' }).ok).toBe(false); // not in the model
  });

  it('pathway ids in the description are the ones the model resolves', () => {
    expect(STUDIO_TOOLS.studio_trace_pathway.description).not.toContain('{{PATHWAYS}}');
    expect(STUDIO_TOOLS.studio_trace_pathway.description).toContain('za_left_coronary');
  });
});

describe('anatomy studio agent', () => {
  const agent = AGENTS.anatomy_studio;

  it('is for doctors and admins only and has no clinic-data tools', () => {
    expect(agent.roles).toEqual(['doctor', 'admin']);
    expect(agent.tools.every((t) => t.startsWith('studio_'))).toBe(true);
    expect(systemPromptFor(agent, 'en')).toContain('only change what the 3D studio');
  });

  it('finds, then shows; returns the view actions in order; never leaks patient data', async () => {
    const model = scripted(
      '{"tool":"studio_find_structure","args":{"query":"femoral nerve"}}',
      '{"tool":"studio_show_structure","args":{"name":"Femoral nerve","side":"right","mode":"focus"}}',
      '{"tool":"studio_set_view","args":{"view":"anterior"}}',
      '{"answer":"Showing the right femoral nerve from the front.","confidence":"high","sources":["atlas-zanatomy"]}'
    );
    const r = await runAgent({ agent, question: 'Show the femoral nerve', language: 'en', ctx, callModel: model });
    expect(r.answer).toBe('Showing the right femoral nerve from the front.');
    expect(r.views.map((v) => v.type)).toEqual(['structure', 'view']);
    expect(r.confidence).toBe('high');
    expect(model.prompts.join('\n')).not.toContain('Sara');
  });

  it('refuses clinic tools and shows nothing for a structure that is not in the model', async () => {
    const r = await runAgent({
      agent,
      question: 'x',
      language: 'en',
      ctx,
      callModel: scripted(
        '{"tool":"clinic_day","args":{}}',
        '{"tool":"studio_show_structure","args":{"name":"Unicorn horn"}}',
        '{"answer":"That structure is not in the model.","confidence":"medium","sources":[]}'
      ),
    });
    expect(r.steps.map((s) => `${s.tool}:${s.ok}`)).toEqual(['clinic_day:false', 'studio_show_structure:false']);
    expect(r.views).toEqual([]);
  });

  it('other agents return no view actions', async () => {
    const r = await runAgent({ agent: AGENTS.clinic_assistant, question: 'Hi', language: 'en', ctx, callModel: scripted('{"tool":"studio_reset","args":{}}', '{"answer":"Hello","confidence":"low","sources":[]}') });
    expect(r.steps[0]).toMatchObject({ tool: 'studio_reset', ok: false });
    expect(r.views).toEqual([]);
  });
});
