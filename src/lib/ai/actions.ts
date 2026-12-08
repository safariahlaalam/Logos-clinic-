// What the AI may change, and how: an agent's tool only writes a proposal.
// A person confirms it (the change is applied then, with the checks of the
// underlying store), and a confirmed change can be undone while nothing else
// has changed the same thing since. Every model and tool call is audited.

import type { PlatformRole } from '@/types/clinic-platform';
import type { ClinicService } from '@/lib/finance/price-list';
import { addMemory, removeMemory, type ClinicMemoryEntry, type MemoryKind } from '@/lib/ai/clinic-memory';

export type ProposalPayload =
  | { kind: 'price_change'; serviceId: string; serviceName: string; fromIqd: number; toIqd: number }
  | { kind: 'memory_note'; memoryId: string; memoryKind: MemoryKind; text: string };

export type ProposalKind = ProposalPayload['kind'];

export interface AiAction {
  id: string;
  agent: string;
  payload: ProposalPayload;
  /** Why the agent proposes it, in the agent's words. */
  reason: string;
  status: 'proposed' | 'applied' | 'undone' | 'dismissed';
  proposedAt: string;
  /** The person whose question produced the proposal. */
  proposedFor: string;
  expiresAt: string;
  appliedAt?: string;
  appliedBy?: string;
  undoneAt?: string;
  undoneBy?: string;
}

export interface AiAuditEntry {
  id: string;
  at: string;
  by: string;
  role: PlatformRole;
  agent: string;
  kind: 'model' | 'tool' | 'confirm' | 'undo' | 'dismiss';
  name: string;
  ok: boolean;
  note?: string;
}

export const PROPOSAL_TTL_MINUTES = 30;
export const MAX_AI_ACTIONS = 300;
export const MAX_AI_AUDIT = 500;

export class AiActionError extends Error {
  constructor(public code: 'NOT_FOUND' | 'EXPIRED' | 'STALE' | 'INVALID_STATE' | 'FORBIDDEN', message: string) {
    super(message);
    this.name = 'AiActionError';
  }
}

export function isAiActionError(e: unknown): e is AiActionError {
  return e instanceof AiActionError || (e instanceof Error && e.name === 'AiActionError');
}

/** Who may confirm or undo each kind of change. */
export function mayDecide(kind: ProposalKind, role: PlatformRole, canManageFinances: boolean): boolean {
  if (kind === 'price_change') return canManageFinances;
  return role === 'doctor' || role === 'admin';
}

export function describeProposal(p: ProposalPayload): [string, string] {
  if (p.kind === 'price_change') {
    const f = (n: number) => n.toLocaleString('en-US');
    return [`تغيير سعر «${p.serviceName}» من ${f(p.fromIqd)} إلى ${f(p.toIqd)} د.ع`, `Change the price of “${p.serviceName}” from ${f(p.fromIqd)} to ${f(p.toIqd)} IQD`];
  }
  return [`حفظ في ذاكرة العيادة: «${p.text}»`, `Save to clinic memory: “${p.text}”`];
}

const cap = <T,>(list: T[], max: number) => (list.length > max ? list.slice(list.length - max) : list);

export function addProposals(list: AiAction[], add: AiAction[]): AiAction[] {
  return cap([...list, ...add.filter((a) => !list.some((x) => x.id === a.id))], MAX_AI_ACTIONS);
}

export function appendAudit(list: AiAuditEntry[], add: AiAuditEntry[]): AiAuditEntry[] {
  return cap([...list, ...add], MAX_AI_AUDIT);
}

export interface ActionTarget {
  services: ClinicService[];
  clinicMemory: ClinicMemoryEntry[];
  aiActions: AiAction[];
}

function find(t: ActionTarget, id: string): [AiAction, number] {
  const i = t.aiActions.findIndex((a) => a.id === id);
  if (i < 0) throw new AiActionError('NOT_FOUND', 'This proposal was not found.');
  return [t.aiActions[i], i];
}

/** Applies a proposal a person confirmed. */
export function applyAction(t: ActionTarget, id: string, by: string, now: string): ActionTarget {
  const [a, i] = find(t, id);
  if (a.status !== 'proposed') throw new AiActionError('INVALID_STATE', 'This proposal was already handled.');
  if (now > a.expiresAt) throw new AiActionError('EXPIRED', 'This proposal expired. Ask again to get a fresh one.');
  let { services, clinicMemory } = t;
  const p = a.payload;
  if (p.kind === 'price_change') {
    const s = services.find((x) => x.id === p.serviceId);
    if (!s) throw new AiActionError('STALE', 'That service no longer exists.');
    if (s.priceIqd !== p.fromIqd) throw new AiActionError('STALE', 'The price changed since this was proposed. Ask again.');
    services = services.map((x) => (x.id === p.serviceId ? { ...x, priceIqd: p.toIqd, updatedAt: now } : x));
  } else {
    clinicMemory = addMemory(clinicMemory, { id: p.memoryId, kind: p.memoryKind, text: p.text }, by, now, 'ai');
  }
  const aiActions = t.aiActions.map((x, j) => (j === i ? { ...x, status: 'applied' as const, appliedAt: now, appliedBy: by } : x));
  return { services, clinicMemory, aiActions };
}

/** Undoes a confirmed change, unless something else changed the same thing since. */
export function undoAction(t: ActionTarget, id: string, by: string, now: string): ActionTarget {
  const [a, i] = find(t, id);
  if (a.status !== 'applied') throw new AiActionError('INVALID_STATE', 'Only a confirmed change can be undone.');
  let { services, clinicMemory } = t;
  const p = a.payload;
  if (p.kind === 'price_change') {
    const s = services.find((x) => x.id === p.serviceId);
    if (!s) throw new AiActionError('STALE', 'That service no longer exists.');
    if (s.priceIqd !== p.toIqd) throw new AiActionError('STALE', 'The price was changed again since; undo is not safe. Edit the price list instead.');
    services = services.map((x) => (x.id === p.serviceId ? { ...x, priceIqd: p.fromIqd, updatedAt: now } : x));
  } else {
    if (!clinicMemory.some((m) => m.id === p.memoryId)) throw new AiActionError('STALE', 'That memory entry was already removed.');
    clinicMemory = removeMemory(clinicMemory, p.memoryId);
  }
  const aiActions = t.aiActions.map((x, j) => (j === i ? { ...x, status: 'undone' as const, undoneAt: now, undoneBy: by } : x));
  return { services, clinicMemory, aiActions };
}

export function dismissAction(list: AiAction[], id: string): AiAction[] {
  const i = list.findIndex((a) => a.id === id);
  if (i < 0) throw new AiActionError('NOT_FOUND', 'This proposal was not found.');
  if (list[i].status !== 'proposed') throw new AiActionError('INVALID_STATE', 'This proposal was already handled.');
  return list.map((a, j) => (j === i ? { ...a, status: 'dismissed' as const } : a));
}
