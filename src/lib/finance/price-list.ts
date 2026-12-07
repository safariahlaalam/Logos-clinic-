// Clinic price list (services with a direct cost) and doctor commission rules.
// Pure validation helpers shared by the store, the API and the UI.
//
// * A service's direct cost (materials, outside lab fee...) is copied onto each
//   invoice line when the invoice is issued, so editing the price list never
//   changes past profit.
// * Commission rules are versioned by date: to change a percentage, add a new
//   rule with a later "effective from" date. Old payments keep the old rate.

import {
  BillingError,
  ID_RE,
  LINE_KINDS,
  text,
  validDate,
  wholeIqd,
  type InvoiceLineKind,
} from './billing';

export interface ClinicService {
  id: string;
  name: string;
  kind: InvoiceLineKind;
  /** List price, whole IQD. */
  priceIqd: number;
  /** Direct cost per unit, whole IQD (0 when none). Absent for roles without view_finances. */
  directCostIqd?: number;
  active: boolean;
  updatedAt: string;
}

export type CommissionBasis = 'collected' | 'collected_after_costs';

export interface CommissionRule {
  id: string;
  /** Matches ClinicInvoice.practitioner (case and spaces ignored). */
  practitioner: string;
  /** 0-100, up to one decimal. */
  percent: number;
  /** Percent of the money collected, or of the money collected minus direct costs. */
  basis: CommissionBasis;
  /** Line types this rule applies to; empty = all types. */
  kinds: InvoiceLineKind[];
  /** First payment date the rule applies to, YYYY-MM-DD. */
  effectiveFrom: string;
  active: boolean;
  updatedAt: string;
}

export function practitionerKey(name: string | undefined): string {
  return (name ?? '').trim().replace(/\s+/g, ' ').toLowerCase();
}

export function normalizeServiceInput(raw: unknown): Omit<ClinicService, 'updatedAt'> {
  const bad = (msg: string): never => {
    throw new BillingError('INVALID_INVOICE', msg);
  };
  if (!raw || typeof raw !== 'object') bad('Service data is missing.');
  const r = raw as Record<string, unknown>;
  const id = text(r.id, 80);
  if (!ID_RE.test(id)) bad('Service id is invalid.');
  const name = text(r.name, 120);
  if (!name) bad('Service name is required.');
  const kind = String(r.kind ?? 'other') as InvoiceLineKind;
  if (!LINE_KINDS.includes(kind)) bad('Unknown service type.');
  const price = wholeIqd(r.priceIqd) ?? bad('Price must be a whole, non-negative IQD amount.');
  const cost = wholeIqd(r.directCostIqd ?? 0) ?? bad('Direct cost must be a whole, non-negative IQD amount.');
  return { id, name, kind, priceIqd: price, directCostIqd: cost, active: r.active !== false };
}

export function normalizeCommissionRuleInput(raw: unknown): Omit<CommissionRule, 'updatedAt'> {
  const bad = (msg: string): never => {
    throw new BillingError('INVALID_INVOICE', msg);
  };
  if (!raw || typeof raw !== 'object') bad('Commission rule is missing.');
  const r = raw as Record<string, unknown>;
  const id = text(r.id, 80);
  if (!ID_RE.test(id)) bad('Rule id is invalid.');
  const practitioner = text(r.practitioner, 60).replace(/\s+/g, ' ');
  if (!practitioner) bad('Doctor name is required.');
  const percent = Number(r.percent);
  if (!Number.isFinite(percent) || percent < 0 || percent > 100 || Math.round(percent * 10) !== percent * 10) {
    bad('Percent must be between 0 and 100 (one decimal at most).');
  }
  const basis: CommissionBasis = r.basis === 'collected_after_costs' ? 'collected_after_costs' : 'collected';
  const kindsRaw = Array.isArray(r.kinds) ? r.kinds : [];
  const kinds = Array.from(new Set(kindsRaw.map((k) => String(k)))) as InvoiceLineKind[];
  if (kinds.some((k) => !LINE_KINDS.includes(k))) bad('Unknown service type in rule.');
  const effectiveFrom = validDate(r.effectiveFrom) ?? bad('Effective date is invalid.');
  return { id, practitioner, percent, basis, kinds, effectiveFrom, active: r.active !== false };
}

/**
 * The rule that sets the commission for one line on one payment date: the
 * active rule for that doctor with the latest effectiveFrom on or before the
 * date, preferring rules that name the line type over "all types" rules.
 */
export function ruleFor(
  rules: CommissionRule[],
  practitioner: string | undefined,
  kind: InvoiceLineKind,
  date: string
): CommissionRule | undefined {
  const key = practitionerKey(practitioner);
  if (!key) return undefined;
  const candidates = rules.filter(
    (r) => r.active && practitionerKey(r.practitioner) === key && r.effectiveFrom <= date && (r.kinds.length === 0 || r.kinds.includes(kind))
  );
  if (candidates.length === 0) return undefined;
  return candidates.sort((a, b) => {
    const specific = Number(b.kinds.length > 0) - Number(a.kinds.length > 0);
    if (specific !== 0) return specific;
    return b.effectiveFrom.localeCompare(a.effectiveFrom) || b.updatedAt.localeCompare(a.updatedAt);
  })[0];
}
