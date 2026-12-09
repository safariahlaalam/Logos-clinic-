// Every change a browser sends carries a stable id made when the change was
// made. The station keeps the ids it applied for 7 days, in the same save as
// the change itself, so a change that is sent again (its first answer was lost,
// it was queued offline and replayed, two tabs replayed the same queue) is
// answered as already done instead of being applied twice.

export interface AppliedChange {
  id: string;
  action: string;
  /** Who sent it (user id). */
  by: string;
  at: string;
  /** The request that applied it: a second save inside the same request is not a repeat. Server only. */
  req: string;
}

export const CHANGE_ID_RE = /^[A-Za-z0-9_-]{8,80}$/;
export const CHANGE_TTL_DAYS = 7;
export const MAX_APPLIED_CHANGES = 5000;

export function validChangeId(v: unknown): string | null {
  return typeof v === 'string' && CHANGE_ID_RE.test(v) ? v : null;
}

/** A new id for a change, made in the browser when the change is made. */
export function newChangeId(): string {
  const c = (globalThis as { crypto?: { randomUUID?: () => string } }).crypto;
  const rand = c?.randomUUID ? c.randomUUID().replace(/-/g, '') : `${Math.random().toString(36).slice(2)}${Math.random().toString(36).slice(2)}`;
  return `c${Date.now().toString(36)}${rand}`.slice(0, 40);
}

/** True when another request already applied this id. */
export function wasApplied(list: AppliedChange[] | undefined, id: string, req?: string): boolean {
  return Boolean(list?.some((c) => c.id === id && c.req !== req));
}

/** Adds a change, dropping ids older than 7 days and keeping the newest 5000. */
export function recordChange(list: AppliedChange[] | undefined, change: AppliedChange, nowMs: number): AppliedChange[] {
  const cutoff = nowMs - CHANGE_TTL_DAYS * 86_400_000;
  const kept = (list ?? []).filter((c) => c.id !== change.id && Date.parse(c.at) >= cutoff);
  kept.push(change);
  return kept.length > MAX_APPLIED_CHANGES ? kept.slice(kept.length - MAX_APPLIED_CHANGES) : kept;
}

export class DuplicateChangeError extends Error {
  readonly code = 'ALREADY_APPLIED';
  constructor(readonly changeId: string) {
    super('This change was already applied.');
    this.name = 'DuplicateChangeError';
  }
}

export const isDuplicateChangeError = (e: unknown): e is DuplicateChangeError =>
  e instanceof DuplicateChangeError || (e as { code?: string } | null)?.code === 'ALREADY_APPLIED';
