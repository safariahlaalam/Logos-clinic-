import { describe, expect, it } from 'vitest';
import {
  consumeForInvoice,
  emptyInventory,
  inventoryAlerts,
  inventoryValue,
  inventoryWithoutCosts,
  normalizeItemInput,
  normalizeMovementInput,
  normalizeReceiveInput,
  normalizeServiceUseInput,
  receiveStock,
  recordMovement,
  returnForInvoice,
  setServiceUse,
  stockOf,
  type ClinicInventory,
} from '@/lib/inventory/inventory';

const TODAY = '2026-12-10';
const AT = '2026-12-10T09:00:00.000Z';

function withStock(): ClinicInventory {
  let inv: ClinicInventory = {
    ...emptyInventory(),
    items: [
      { ...normalizeItemInput({ id: 'syr', name: 'Syringe 5 ml', category: 'consumable', unit: 'piece', minStock: 20 }), updatedAt: AT },
      { ...normalizeItemInput({ id: 'amox', name: 'Amoxicillin 500', category: 'medication', unit: 'box', minStock: 0, expiryWarnDays: 90 }), updatedAt: AT },
    ],
  };
  const rx = (id: string, extra: Record<string, unknown>) =>
    (inv = receiveStock(inv, normalizeReceiveInput({ movementId: `rx-${id}`, batchId: id, date: '2026-11-01', ...extra }), 'Doctor', AT));
  rx('s-late', { itemId: 'syr', quantity: 30, unitCostIqd: 300, expiryDate: '2028-01-01' });
  rx('s-early', { itemId: 'syr', quantity: 10, unitCostIqd: 250, expiryDate: '2027-06-01' });
  rx('a-old', { itemId: 'amox', quantity: 4, unitCostIqd: 3000, expiryDate: '2026-12-01', lot: 'L1' }); // already expired
  rx('a-new', { itemId: 'amox', quantity: 6, unitCostIqd: 3500, expiryDate: '2027-02-01', lot: 'L2' }); // within 90 days
  return inv;
}

describe('validation', () => {
  it('requires names, sane numbers and reasons', () => {
    expect(() => normalizeItemInput({ id: 'x', name: '' })).toThrow(/name/);
    expect(() => normalizeReceiveInput({ movementId: 'm', batchId: 'b', itemId: 'x', quantity: 0, date: TODAY })).toThrow(/Quantity/);
    expect(() => normalizeReceiveInput({ movementId: 'm', batchId: 'b', itemId: 'x', quantity: 1, unitCostIqd: 2.5, date: TODAY })).toThrow(/cost/);
    expect(() => normalizeMovementInput({ movementId: 'm', itemId: 'x', kind: 'waste', quantity: 1, date: TODAY })).toThrow(/reason/);
    expect(() => normalizeMovementInput({ movementId: 'm', itemId: 'x', kind: 'adjust', quantity: 2, reason: 'Count', date: TODAY })).toThrow(/batch/);
    expect(normalizeMovementInput({ movementId: 'm', itemId: 'x', kind: 'adjust', quantity: -2.5, reason: 'Count', date: TODAY }).quantity).toBe(-2.5);
    expect(() => normalizeServiceUseInput({ serviceId: 's', items: [{ itemId: 'a', quantity: 1 }, { itemId: 'a', quantity: 2 }] })).toThrow(/twice/);
  });
});

describe('stock and value', () => {
  it('counts usable and expired stock separately and values what is on the shelf', () => {
    const inv = withStock();
    expect(stockOf(inv, 'syr', TODAY)).toMatchObject({ usable: 40, expired: 0, valueIqd: 30 * 300 + 10 * 250, nextExpiry: '2027-06-01' });
    expect(stockOf(inv, 'amox', TODAY)).toMatchObject({ usable: 6, expired: 4 });
    expect(inventoryValue(inv)).toBe(9000 + 2500 + 12000 + 21000);
  });

  it('uses the batch that expires first, never expired stock for patients, and refuses more than is there', () => {
    let inv = withStock();
    inv = recordMovement(inv, normalizeMovementInput({ movementId: 'u1', itemId: 'syr', kind: 'use', quantity: 12, date: TODAY }), 'Nurse', AT, TODAY);
    expect(inv.movements[0]).toMatchObject({ quantity: -12, allocations: [{ batchId: 's-early', quantity: 10 }, { batchId: 's-late', quantity: 2 }], costIqd: 2500 + 600 });
    expect(() =>
      recordMovement(inv, normalizeMovementInput({ movementId: 'u2', itemId: 'amox', kind: 'use', quantity: 7, date: TODAY }), 'Nurse', AT, TODAY)
    ).toThrow(expect.objectContaining({ code: 'INSUFFICIENT_STOCK', details: { available: 6 } }));
  });

  it('wastes expired stock from a chosen batch and corrects counts both ways', () => {
    let inv = withStock();
    inv = recordMovement(inv, normalizeMovementInput({ movementId: 'w', itemId: 'amox', kind: 'waste', quantity: 4, batchId: 'a-old', reason: 'Expired', date: TODAY }), 'Dr', AT, TODAY);
    expect(stockOf(inv, 'amox', TODAY).expired).toBe(0);
    inv = recordMovement(inv, normalizeMovementInput({ movementId: 'c1', itemId: 'syr', kind: 'adjust', quantity: -3, reason: 'Count', date: TODAY }), 'Dr', AT, TODAY);
    inv = recordMovement(inv, normalizeMovementInput({ movementId: 'c2', itemId: 'syr', kind: 'adjust', quantity: 1, batchId: 's-late', reason: 'Found one', date: TODAY }), 'Dr', AT, TODAY);
    expect(stockOf(inv, 'syr', TODAY).usable).toBe(38);
    // The same movement sent twice (offline retry) changes nothing.
    const again = recordMovement(inv, normalizeMovementInput({ movementId: 'c1', itemId: 'syr', kind: 'adjust', quantity: -3, reason: 'Count', date: TODAY }), 'Dr', AT, TODAY);
    expect(again).toBe(inv);
  });
});

describe('services and invoices', () => {
  it('takes what billed services use, records any shortfall instead of blocking, and gives it back on void', () => {
    let inv = setServiceUse(withStock(), normalizeServiceUseInput({ serviceId: 'inj', items: [{ itemId: 'syr', quantity: 1 }, { itemId: 'amox', quantity: 2 }] }));
    const ctx = { date: TODAY, today: TODAY, at: AT, by: 'Reception' };
    inv = consumeForInvoice(inv, [{ serviceId: 'inj', quantity: 4 }, { quantity: 1 }], 'inv-1', ctx);
    expect(stockOf(inv, 'syr', TODAY).usable).toBe(36);
    const amox = inv.movements.find((m) => m.itemId === 'amox')!;
    expect(amox).toMatchObject({ quantity: -8, shortfall: 2, invoiceId: 'inv-1' }); // only 6 usable; expired not used
    expect(stockOf(inv, 'amox', TODAY)).toMatchObject({ usable: 0, expired: 4 });

    inv = returnForInvoice(inv, 'inv-1', { date: TODAY, at: AT, by: 'Doctor' });
    expect(stockOf(inv, 'syr', TODAY).usable).toBe(40);
    expect(stockOf(inv, 'amox', TODAY).usable).toBe(6);
    expect(returnForInvoice(inv, 'inv-1', { date: TODAY, at: AT, by: 'Doctor' })).toBe(inv); // only once
  });

  it('refuses a service link to an unknown item', () => {
    expect(() => setServiceUse(withStock(), { serviceId: 's', items: [{ itemId: 'ghost', quantity: 1 }] })).toThrow(/not found/);
  });
});

describe('alerts and roles', () => {
  it('lists expired, shortfall, expiring and low stock, most urgent first', () => {
    let inv = withStock();
    inv = recordMovement(inv, normalizeMovementInput({ movementId: 'u', itemId: 'syr', kind: 'use', quantity: 25, date: TODAY }), 'N', AT, TODAY);
    const kinds = inventoryAlerts(inv, TODAY).map((a) => `${a.kind}:${a.itemId}`);
    expect(kinds).toEqual(['expired:amox', 'expiring:amox', 'low_stock:syr']);
  });

  it('hides costs from roles that may not see them', () => {
    const plain = inventoryWithoutCosts(withStock());
    expect(plain.batches.every((b) => b.unitCostIqd === undefined)).toBe(true);
    expect(plain.movements.every((m) => m.costIqd === undefined)).toBe(true);
  });
});
