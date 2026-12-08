// Clinic inventory: items, batches (lot, expiry, unit cost), and an
// append-only movement log. Pure functions shared by the store, API and UI.
//
// Rules:
// * Stock lives in batches. Every change is a movement: receive, use, waste,
//   adjust (stock count correction, with a reason) or return (an invoice was
//   voided, so what it used goes back to the same batches).
// * Stock leaves the batch that expires first (then the oldest received).
//   Patient use never takes expired stock; waste and corrections may.
// * Value = what the batches still on the shelf actually cost (whole IQD).
// * A service can list the items it uses; issuing an invoice for it takes them
//   out of stock. Billing is never blocked: whatever stock is missing is
//   recorded as a shortfall on the movement and shown as an alert.

export type InventoryCategory = 'medication' | 'consumable' | 'lab' | 'other';
export type MovementKind = 'receive' | 'use' | 'waste' | 'adjust' | 'return';

export interface InventoryItem {
  id: string;
  name: string;
  category: InventoryCategory;
  /** Counting unit shown to staff, e.g. "box", "vial", "ml". */
  unit: string;
  /** Warn when usable stock is at or below this. 0 = no low-stock warning. */
  minStock: number;
  /** Warn this many days before a batch expires. */
  expiryWarnDays: number;
  active: boolean;
  updatedAt: string;
}

export interface InventoryBatch {
  id: string;
  itemId: string;
  lot?: string;
  /** YYYY-MM-DD; absent for items that do not expire. */
  expiryDate?: string;
  /** YYYY-MM-DD. */
  receivedDate: string;
  /** Whole IQD per unit. Hidden from roles without view_finances. */
  unitCostIqd?: number;
  supplier?: string;
  quantityReceived: number;
  quantityLeft: number;
}

export interface MovementAllocation {
  batchId: string;
  /** Positive: units taken from (or put back into) this batch. */
  quantity: number;
}

export interface InventoryMovement {
  id: string;
  itemId: string;
  kind: MovementKind;
  /** Signed: positive into stock, negative out of stock. */
  quantity: number;
  allocations: MovementAllocation[];
  /** Units that were needed but not in stock (invoice use only). */
  shortfall?: number;
  /** Cost of the units moved, whole IQD. Hidden from roles without view_finances. */
  costIqd?: number;
  reason?: string;
  invoiceId?: string;
  /** YYYY-MM-DD the movement happened. */
  date: string;
  at: string;
  by: string;
}

export interface ServiceItemUse {
  serviceId: string;
  items: Array<{ itemId: string; quantity: number }>;
}

export interface ClinicInventory {
  items: InventoryItem[];
  batches: InventoryBatch[];
  /** Newest first. */
  movements: InventoryMovement[];
  serviceUse: ServiceItemUse[];
}

export const emptyInventory = (): ClinicInventory => ({ items: [], batches: [], movements: [], serviceUse: [] });

export type InventoryErrorCode = 'INVALID_INVENTORY' | 'NOT_FOUND' | 'INSUFFICIENT_STOCK' | 'DUPLICATE_ID';

export class InventoryError extends Error {
  constructor(public code: InventoryErrorCode, message: string, public details?: unknown) {
    super(message);
    this.name = 'InventoryError';
  }
}
// Checked by name too: in development a hot reload can leave the store and the
// route holding different copies of the class.
export const isInventoryError = (e: unknown): e is InventoryError =>
  e instanceof InventoryError || (e instanceof Error && e.name === 'InventoryError');

export const CATEGORIES: InventoryCategory[] = ['medication', 'consumable', 'lab', 'other'];
export const MAX_MOVEMENTS = 20000;
const ID_RE = /^[A-Za-z0-9_-]{1,80}$/;
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

/* ------------------------------ helpers ------------------------------ */

/** Quantities keep at most two decimals (e.g. 2.5 ml). */
export const q2 = (n: number) => Math.round(n * 100) / 100;

function text(v: unknown, max: number): string {
  return typeof v === 'string' ? v.replace(/[\u0000-\u001f\u007f]+/g, ' ').trim().slice(0, max) : '';
}
function validDate(v: unknown): string | null {
  if (typeof v !== 'string' || !DATE_RE.test(v)) return null;
  const d = new Date(`${v}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === v ? v : null;
}
function quantity(v: unknown, allowZero = false): number | null {
  const n = typeof v === 'number' ? v : typeof v === 'string' && v.trim() ? Number(v) : NaN;
  if (!Number.isFinite(n) || n < 0 || (!allowZero && n === 0) || n > 1_000_000) return null;
  return q2(n) === n ? n : null;
}
function wholeIqd(v: unknown): number | null {
  const n = typeof v === 'number' ? v : typeof v === 'string' && v.trim() ? Number(v) : NaN;
  return Number.isInteger(n) && n >= 0 && n <= 1_000_000_000 ? n : null;
}
const bad = (m: string): never => {
  throw new InventoryError('INVALID_INVENTORY', m);
};
export function daysBetween(from: string, to: string): number {
  return Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86_400_000);
}
const isExpired = (b: InventoryBatch, today: string) => !!b.expiryDate && b.expiryDate < today;

/** Batches in the order stock leaves them: first to expire, then oldest received. */
export function pickOrder(a: InventoryBatch, b: InventoryBatch): number {
  const ea = a.expiryDate ?? '9999-12-31';
  const eb = b.expiryDate ?? '9999-12-31';
  return ea.localeCompare(eb) || a.receivedDate.localeCompare(b.receivedDate) || a.id.localeCompare(b.id);
}

/* ------------------------------ validation ------------------------------ */

export function normalizeItemInput(raw: unknown): Omit<InventoryItem, 'updatedAt'> {
  if (!raw || typeof raw !== 'object') bad('Item data is missing.');
  const r = raw as Record<string, unknown>;
  const id = text(r.id, 80);
  if (!ID_RE.test(id)) bad('Item id is invalid.');
  const name = text(r.name, 120);
  if (!name) bad('Item name is required.');
  const category = String(r.category ?? 'other') as InventoryCategory;
  if (!CATEGORIES.includes(category)) bad('Unknown item category.');
  const unit = text(r.unit, 20) || 'piece';
  const minStock = quantity(r.minStock ?? 0, true) ?? bad('Minimum stock must be a number of units, 0 or more.');
  const warn = Number(r.expiryWarnDays ?? 60);
  if (!Number.isInteger(warn) || warn < 0 || warn > 730) bad('Expiry warning must be 0 to 730 days.');
  return { id, name, category, unit, minStock, expiryWarnDays: warn, active: r.active !== false };
}

export interface ReceiveInput {
  movementId: string;
  batchId: string;
  itemId: string;
  quantity: number;
  unitCostIqd: number;
  lot?: string;
  expiryDate?: string;
  supplier?: string;
  date: string;
}

export function normalizeReceiveInput(raw: unknown): ReceiveInput {
  if (!raw || typeof raw !== 'object') bad('Delivery data is missing.');
  const r = raw as Record<string, unknown>;
  const movementId = text(r.movementId, 80);
  const batchId = text(r.batchId, 80);
  const itemId = text(r.itemId, 80);
  if (!ID_RE.test(movementId) || !ID_RE.test(batchId) || !ID_RE.test(itemId)) bad('Delivery ids are invalid.');
  const qty = quantity(r.quantity) ?? bad('Quantity must be more than 0 (two decimals at most).');
  const cost = wholeIqd(r.unitCostIqd ?? 0) ?? bad('Unit cost must be a whole, non-negative IQD amount.');
  const date = validDate(r.date) ?? bad('Delivery date is invalid.');
  let expiryDate: string | undefined;
  if (r.expiryDate !== undefined && r.expiryDate !== null && r.expiryDate !== '') {
    expiryDate = validDate(r.expiryDate) ?? bad('Expiry date is invalid.');
  }
  const lot = text(r.lot, 60) || undefined;
  const supplier = text(r.supplier, 120) || undefined;
  return { movementId, batchId, itemId, quantity: qty, unitCostIqd: cost, lot, expiryDate, supplier, date };
}

export interface MovementInput {
  movementId: string;
  itemId: string;
  kind: 'use' | 'waste' | 'adjust';
  /** use / waste: units out (positive). adjust: signed change (count correction). */
  quantity: number;
  /** waste / adjust: a specific batch; otherwise the pick order. Required for an adjust that adds stock. */
  batchId?: string;
  reason?: string;
  date: string;
}

export function normalizeMovementInput(raw: unknown): MovementInput {
  if (!raw || typeof raw !== 'object') bad('Movement data is missing.');
  const r = raw as Record<string, unknown>;
  const movementId = text(r.movementId, 80);
  const itemId = text(r.itemId, 80);
  if (!ID_RE.test(movementId) || !ID_RE.test(itemId)) bad('Movement ids are invalid.');
  const kind = String(r.kind);
  if (kind !== 'use' && kind !== 'waste' && kind !== 'adjust') bad('Unknown movement type.');
  const rawQty = typeof r.quantity === 'string' ? Number(r.quantity) : r.quantity;
  let qty: number;
  if (kind === 'adjust') {
    const abs = quantity(typeof rawQty === 'number' ? Math.abs(rawQty) : NaN) ?? bad('A correction must change the stock by a number other than 0.');
    qty = (rawQty as number) < 0 ? -abs : abs;
  } else {
    qty = quantity(rawQty) ?? bad('Quantity must be more than 0 (two decimals at most).');
  }
  const batchId = text(r.batchId, 80) || undefined;
  if (batchId && !ID_RE.test(batchId)) bad('Batch id is invalid.');
  const reason = text(r.reason, 200) || undefined;
  if ((kind === 'waste' || kind === 'adjust') && (!reason || reason.length < 3)) bad('A reason of at least 3 characters is required.');
  if (kind === 'adjust' && qty > 0 && !batchId) bad('Choose the batch the found stock belongs to.');
  const date = validDate(r.date) ?? bad('Date is invalid.');
  return { movementId, itemId, kind: kind as MovementInput['kind'], quantity: qty, batchId, reason, date };
}

export function normalizeServiceUseInput(raw: unknown): ServiceItemUse {
  if (!raw || typeof raw !== 'object') bad('Service item list is missing.');
  const r = raw as Record<string, unknown>;
  const serviceId = text(r.serviceId, 80);
  if (!ID_RE.test(serviceId)) bad('Service id is invalid.');
  const list = Array.isArray(r.items) ? r.items : [];
  if (list.length > 30) bad('At most 30 items per service.');
  const seen = new Set<string>();
  const items = list.map((x, i) => {
    const o = (x ?? {}) as Record<string, unknown>;
    const itemId = text(o.itemId, 80);
    if (!ID_RE.test(itemId)) bad(`Line ${i + 1}: item is missing.`);
    if (seen.has(itemId)) bad(`Line ${i + 1}: item listed twice.`);
    seen.add(itemId);
    const qty = quantity(o.quantity) ?? bad(`Line ${i + 1}: quantity must be more than 0.`);
    return { itemId, quantity: qty };
  });
  return { serviceId, items };
}

/* ------------------------------ stock ------------------------------ */

export interface ItemStock {
  /** Not expired. */
  usable: number;
  expired: number;
  /** Cost of everything still on the shelf (usable + expired), whole IQD. */
  valueIqd: number;
  /** Earliest expiry among batches with stock left. */
  nextExpiry?: string;
}

export function stockOf(inv: ClinicInventory, itemId: string, today: string): ItemStock {
  let usable = 0;
  let expired = 0;
  let value = 0;
  let nextExpiry: string | undefined;
  for (const b of inv.batches) {
    if (b.itemId !== itemId || b.quantityLeft <= 0) continue;
    if (isExpired(b, today)) expired += b.quantityLeft;
    else usable += b.quantityLeft;
    value += b.quantityLeft * (b.unitCostIqd ?? 0);
    if (b.expiryDate && (!nextExpiry || b.expiryDate < nextExpiry)) nextExpiry = b.expiryDate;
  }
  return { usable: q2(usable), expired: q2(expired), valueIqd: Math.round(value), nextExpiry };
}

/** Takes units out of batches in pick order. Returns the allocations and what could not be found. */
export function allocate(
  batches: InventoryBatch[],
  itemId: string,
  qty: number,
  opts: { today: string; includeExpired: boolean; batchId?: string }
): { allocations: MovementAllocation[]; shortfall: number } {
  const candidates = batches
    .filter((b) => b.itemId === itemId && b.quantityLeft > 0 && (opts.batchId ? b.id === opts.batchId : true))
    .filter((b) => opts.includeExpired || !isExpired(b, opts.today))
    .sort(pickOrder);
  const allocations: MovementAllocation[] = [];
  let left = qty;
  for (const b of candidates) {
    if (left <= 0) break;
    const take = q2(Math.min(left, b.quantityLeft));
    allocations.push({ batchId: b.id, quantity: take });
    left = q2(left - take);
  }
  return { allocations, shortfall: q2(Math.max(0, left)) };
}

function applyAllocations(batches: InventoryBatch[], allocations: MovementAllocation[], sign: 1 | -1): InventoryBatch[] {
  const by = new Map(allocations.map((a) => [a.batchId, a.quantity]));
  return batches.map((b) => (by.has(b.id) ? { ...b, quantityLeft: q2(b.quantityLeft + sign * by.get(b.id)!) } : b));
}

function costOf(batches: InventoryBatch[], allocations: MovementAllocation[]): number {
  const by = new Map(batches.map((b) => [b.id, b]));
  return Math.round(allocations.reduce((s, a) => s + a.quantity * (by.get(a.batchId)?.unitCostIqd ?? 0), 0));
}

function withMovement(inv: ClinicInventory, batches: InventoryBatch[], m: InventoryMovement): ClinicInventory {
  return { ...inv, batches, movements: [m, ...inv.movements].slice(0, MAX_MOVEMENTS) };
}

function requireItem(inv: ClinicInventory, itemId: string): InventoryItem {
  const item = inv.items.find((i) => i.id === itemId);
  if (!item) throw new InventoryError('NOT_FOUND', 'Item not found.');
  return item;
}

/** Same movement id twice: return the inventory unchanged (an offline retry). */
function replayed(inv: ClinicInventory, id: string, itemId: string): boolean {
  const m = inv.movements.find((x) => x.id === id);
  if (!m) return false;
  if (m.itemId !== itemId) throw new InventoryError('DUPLICATE_ID', 'Movement id already used.');
  return true;
}

export function receiveStock(inv: ClinicInventory, input: ReceiveInput, by: string, at: string): ClinicInventory {
  if (replayed(inv, input.movementId, input.itemId)) return inv;
  requireItem(inv, input.itemId);
  if (inv.batches.some((b) => b.id === input.batchId)) throw new InventoryError('DUPLICATE_ID', 'Batch id already used.');
  const batch: InventoryBatch = {
    id: input.batchId,
    itemId: input.itemId,
    lot: input.lot,
    expiryDate: input.expiryDate,
    receivedDate: input.date,
    unitCostIqd: input.unitCostIqd,
    supplier: input.supplier,
    quantityReceived: input.quantity,
    quantityLeft: input.quantity,
  };
  return withMovement(inv, [...inv.batches, batch], {
    id: input.movementId,
    itemId: input.itemId,
    kind: 'receive',
    quantity: input.quantity,
    allocations: [{ batchId: batch.id, quantity: input.quantity }],
    costIqd: Math.round(input.quantity * input.unitCostIqd),
    date: input.date,
    at,
    by,
  });
}

/** Manual use, waste or count correction. Refuses to take more than is there. */
export function recordMovement(inv: ClinicInventory, input: MovementInput, by: string, at: string, today: string): ClinicInventory {
  if (replayed(inv, input.movementId, input.itemId)) return inv;
  requireItem(inv, input.itemId);
  if (input.batchId) {
    const b = inv.batches.find((x) => x.id === input.batchId);
    if (!b || b.itemId !== input.itemId) throw new InventoryError('NOT_FOUND', 'Batch not found for this item.');
  }
  const base = { id: input.movementId, itemId: input.itemId, kind: input.kind, reason: input.reason, date: input.date, at, by };

  if (input.kind === 'adjust' && input.quantity > 0) {
    const allocations = [{ batchId: input.batchId!, quantity: input.quantity }];
    return withMovement(inv, applyAllocations(inv.batches, allocations, 1), {
      ...base,
      quantity: input.quantity,
      allocations,
      costIqd: costOf(inv.batches, allocations),
    });
  }

  const out = Math.abs(input.quantity);
  const { allocations, shortfall } = allocate(inv.batches, input.itemId, out, {
    today,
    includeExpired: input.kind !== 'use',
    batchId: input.batchId,
  });
  if (shortfall > 0) {
    throw new InventoryError('INSUFFICIENT_STOCK', 'Not enough stock for this.', { available: q2(out - shortfall) });
  }
  return withMovement(inv, applyAllocations(inv.batches, allocations, -1), {
    ...base,
    quantity: -out,
    allocations,
    costIqd: costOf(inv.batches, allocations),
  });
}

/** Replaces the list of items a service uses (an empty list removes the link). */
export function setServiceUse(inv: ClinicInventory, use: ServiceItemUse): ClinicInventory {
  for (const it of use.items) requireItem(inv, it.itemId);
  const rest = inv.serviceUse.filter((s) => s.serviceId !== use.serviceId);
  return { ...inv, serviceUse: use.items.length ? [...rest, use] : rest };
}

/**
 * Takes out what an invoice's services use. Never refuses: missing stock is
 * recorded as a shortfall. One movement per item, tagged with the invoice.
 */
export function consumeForInvoice(
  inv: ClinicInventory,
  lines: Array<{ serviceId?: string; quantity: number }>,
  invoiceId: string,
  ctx: { date: string; today: string; at: string; by: string }
): ClinicInventory {
  const need = new Map<string, number>();
  for (const l of lines) {
    if (!l.serviceId) continue;
    const use = inv.serviceUse.find((s) => s.serviceId === l.serviceId);
    for (const it of use?.items ?? []) need.set(it.itemId, q2((need.get(it.itemId) ?? 0) + it.quantity * l.quantity));
  }
  let next = inv;
  let i = 0;
  for (const [itemId, qty] of need) {
    if (!next.items.some((x) => x.id === itemId) || qty <= 0) continue;
    const { allocations, shortfall } = allocate(next.batches, itemId, qty, { today: ctx.today, includeExpired: false });
    next = withMovement(next, applyAllocations(next.batches, allocations, -1), {
      id: `mv-${invoiceId}-${i++}`.slice(0, 80),
      itemId,
      kind: 'use',
      quantity: -qty,
      allocations,
      ...(shortfall > 0 ? { shortfall } : {}),
      costIqd: costOf(next.batches, allocations),
      invoiceId,
      date: ctx.date,
      at: ctx.at,
      by: ctx.by,
    });
  }
  return next;
}

/** A voided invoice gives back exactly what it took, to the same batches. */
export function returnForInvoice(inv: ClinicInventory, invoiceId: string, ctx: { date: string; at: string; by: string }): ClinicInventory {
  const taken = inv.movements.filter((m) => m.invoiceId === invoiceId && m.kind === 'use');
  if (taken.length === 0 || inv.movements.some((m) => m.invoiceId === invoiceId && m.kind === 'return')) return inv;
  let next = inv;
  taken.forEach((m, i) => {
    const back = m.allocations.reduce((s, a) => s + a.quantity, 0);
    if (back <= 0) return;
    next = withMovement(next, applyAllocations(next.batches, m.allocations, 1), {
      id: `rt-${invoiceId}-${i}`.slice(0, 80),
      itemId: m.itemId,
      kind: 'return',
      quantity: q2(back),
      allocations: m.allocations,
      costIqd: m.costIqd,
      reason: 'Invoice voided',
      invoiceId,
      date: ctx.date,
      at: ctx.at,
      by: ctx.by,
    });
  });
  return next;
}

/* ------------------------------ alerts ------------------------------ */

export type InventoryAlert =
  | { kind: 'low_stock'; itemId: string; usable: number; minStock: number }
  | { kind: 'out_of_stock'; itemId: string }
  | { kind: 'expired'; itemId: string; batchId: string; quantity: number; expiryDate: string }
  | { kind: 'expiring'; itemId: string; batchId: string; quantity: number; expiryDate: string; daysLeft: number }
  | { kind: 'shortfall'; itemId: string; movementId: string; quantity: number; date: string };

/** Most urgent first: expired, out of stock, shortfalls, expiring soon, low stock. */
export function inventoryAlerts(inv: ClinicInventory, today: string, shortfallDays = 30): InventoryAlert[] {
  const out: InventoryAlert[] = [];
  const active = inv.items.filter((i) => i.active);
  for (const item of active) {
    const s = stockOf(inv, item.id, today);
    if (s.usable <= 0 && item.minStock > 0) out.push({ kind: 'out_of_stock', itemId: item.id });
    else if (item.minStock > 0 && s.usable <= item.minStock) out.push({ kind: 'low_stock', itemId: item.id, usable: s.usable, minStock: item.minStock });
    for (const b of inv.batches) {
      if (b.itemId !== item.id || b.quantityLeft <= 0 || !b.expiryDate) continue;
      if (b.expiryDate < today) out.push({ kind: 'expired', itemId: item.id, batchId: b.id, quantity: b.quantityLeft, expiryDate: b.expiryDate });
      else {
        const daysLeft = daysBetween(today, b.expiryDate);
        if (daysLeft <= item.expiryWarnDays) out.push({ kind: 'expiring', itemId: item.id, batchId: b.id, quantity: b.quantityLeft, expiryDate: b.expiryDate, daysLeft });
      }
    }
  }
  for (const m of inv.movements) {
    if (m.shortfall && daysBetween(m.date, today) <= shortfallDays) {
      out.push({ kind: 'shortfall', itemId: m.itemId, movementId: m.id, quantity: m.shortfall, date: m.date });
    }
  }
  const rank: Record<InventoryAlert['kind'], number> = { expired: 0, out_of_stock: 1, shortfall: 2, expiring: 3, low_stock: 4 };
  return out.sort((a, b) => rank[a.kind] - rank[b.kind]);
}

/** Total cost of stock on the shelf, whole IQD. */
export function inventoryValue(inv: ClinicInventory): number {
  return Math.round(inv.batches.reduce((s, b) => s + Math.max(0, b.quantityLeft) * (b.unitCostIqd ?? 0), 0));
}

/** Strips costs for roles that may not see them. */
export function inventoryWithoutCosts(inv: ClinicInventory): ClinicInventory {
  return {
    ...inv,
    batches: inv.batches.map(({ unitCostIqd: _c, ...b }) => b),
    movements: inv.movements.map(({ costIqd: _c, ...m }) => m),
  };
}
