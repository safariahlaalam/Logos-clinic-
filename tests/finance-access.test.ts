import { describe, expect, it } from 'vitest';
import { DEFAULT_ACCESS_POLICY, hasClinicPermission } from '@/lib/rbac';
import { AGENTS, ASSISTANT_PAGES, pageContextLine } from '@/lib/ai/orchestrator';

const FINANCE_TOOLS = ['profit_compare', 'profit_forecast', 'break_even', 'revenue_leaks'];

describe('financial performance is owner and doctor only', () => {
  it('reception never sees finances, even with an old stored policy that allowed it', () => {
    expect(hasClinicPermission('secretary', 'view_finances')).toBe(false);
    const oldPolicy = { ...DEFAULT_ACCESS_POLICY, secretaryCanViewFinances: true };
    expect(hasClinicPermission('secretary', 'view_finances', oldPolicy)).toBe(false);
    expect(hasClinicPermission('doctor', 'view_finances')).toBe(true);
    expect(hasClinicPermission('admin', 'view_finances')).toBe(true);
  });

  it('reception keeps invoices, payments and stock through appointments', () => {
    expect(hasClinicPermission('secretary', 'manage_appointments')).toBe(true);
  });

  it('the finance assistant is refused to reception; the general assistant has no finance tools', () => {
    const fin = AGENTS.finance_chat;
    expect(fin.roles).not.toContain('secretary');
    expect(fin.permission).toBe('view_finances');
    expect(fin.tools).toEqual(expect.arrayContaining(['profit_compare', 'profit_forecast']));
    expect(fin.tools.some((t) => t.startsWith('propose_'))).toBe(false);

    const ws = AGENTS.workspace_assistant;
    expect(ws.roles).toContain('secretary');
    expect(ws.tools.some((t) => FINANCE_TOOLS.includes(t))).toBe(false);
    expect(ws.tools.some((t) => t.startsWith('propose_'))).toBe(false);
  });

  it('only known pages give the assistant context', () => {
    expect(ASSISTANT_PAGES).toContain('anatomical_models');
    expect(pageContextLine('anatomical_models', false)).toMatch(/anatom/i);
    expect(pageContextLine(undefined, false)).toBe('');
  });
});
