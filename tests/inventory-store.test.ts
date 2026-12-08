import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { normalizeInvoiceInput } from '@/lib/finance/billing';
import { normalizeServiceInput } from '@/lib/finance/price-list';
import {
  normalizeItemInput,
  normalizeMovementInput,
  normalizeReceiveInput,
  normalizeServiceUseInput,
  stockOf,
} from '@/lib/inventory/inventory';

const TODAY = '2026-12-10';

describe('inventory in the store (real store, temporary data folder)', () => {
  const originalCwd = process.cwd();
  let tmp: string;
  let mod: typeof import('@/lib/lan-sync-store');
  const store = () => mod.lanSyncStore;
  const inv = () => store().getSnapshot().inventory!;
  let patientId = '';

  beforeAll(async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date(2026, 11, 10, 10, 0, 0));
    tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'logos-inventory-'));
    process.chdir(tmp);
    delete process.env.SUPABASE_URL;
    delete process.env.LOGOS_STORAGE;
    mod = await import('@/lib/lan-sync-store');
    await store().refresh();
    const r = await store().transaction(() => store().registerPatientAndBook({ fullName: 'Stock Patient', phone: '07700000401', feeIqd: 0 }));
    patientId = r.patient.id;
    await store().transaction(() => store().upsertService(normalizeServiceInput({ id: 'svc-inj', name: 'Injection', kind: 'procedure', priceIqd: 10000 })));
  });

  afterAll(() => {
    vi.useRealTimers();
    process.chdir(originalCwd);
    fs.rmSync(tmp, { recursive: true, force: true });
  });

  it('adds an item, receives a delivery and links it to a service', async () => {
    await store().transaction(() => store().upsertInventoryItem(normalizeItemInput({ id: 'syr', name: 'Syringe', category: 'consumable', minStock: 5 })));
    await store().transaction(() =>
      store().receiveInventory(normalizeReceiveInput({ movementId: 'rx1', batchId: 'b1', itemId: 'syr', quantity: 10, unitCostIqd: 250, date: TODAY }), 'Doctor')
    );
    await store().transaction(() => store().setServiceItemUse(normalizeServiceUseInput({ serviceId: 'svc-inj', items: [{ itemId: 'syr', quantity: 2 }] })));
    expect(stockOf(inv(), 'syr', TODAY).usable).toBe(10);
    await expect(store().transaction(() => store().setServiceItemUse({ serviceId: 'ghost', items: [] }))).rejects.toMatchObject({ code: 'NOT_FOUND' });
  });

  it('takes stock when the service is invoiced and gives it back when the invoice is voided', async () => {
    const input = normalizeInvoiceInput({
      id: 'inv-stock-1',
      patientId,
      date: TODAY,
      lines: [{ kind: 'procedure', description: 'Injection', quantity: 3, unitPriceIqd: 10000, serviceId: 'svc-inj' }],
      discountIqd: 0,
    });
    await store().transaction(() => store().createInvoice(input, 'Reception'));
    expect(stockOf(inv(), 'syr', TODAY).usable).toBe(4);
    expect(inv().movements[0]).toMatchObject({ kind: 'use', quantity: -6, invoiceId: 'inv-stock-1', costIqd: 1500 });

    await store().transaction(() => store().voidInvoice({ invoiceId: 'inv-stock-1', reason: 'Wrong patient' }, 'Doctor'));
    expect(stockOf(inv(), 'syr', TODAY).usable).toBe(10);
    expect(inv().movements[0]).toMatchObject({ kind: 'return', quantity: 6 });
  });

  it('refuses manual use beyond stock without changing anything', async () => {
    const version = store().getSnapshot().version;
    await expect(
      store().transaction(() =>
        store().recordInventoryMovement(normalizeMovementInput({ movementId: 'u1', itemId: 'syr', kind: 'use', quantity: 11, date: TODAY }), 'Nurse')
      )
    ).rejects.toMatchObject({ name: 'InventoryError', code: 'INSUFFICIENT_STOCK' });
    expect(store().getSnapshot().version).toBe(version);
  });

  it('shows stock to reception without costs, and nothing to roles that do not bill', () => {
    const secretary = mod.sanitizeSnapshotForRole('secretary', store().getSnapshot());
    expect(secretary.inventory?.items).toHaveLength(1);
    expect(secretary.inventory?.batches[0].unitCostIqd).toBeUndefined();
    const doctor = mod.sanitizeSnapshotForRole('doctor', store().getSnapshot());
    expect(doctor.inventory?.batches[0].unitCostIqd).toBe(250);
  });
});
