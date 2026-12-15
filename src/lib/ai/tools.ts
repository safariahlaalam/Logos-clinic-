// Tools an agent may call. Read tools return clinic data from the deterministic
// engines (never patient names, phones or records). Propose tools change
// nothing: they return a proposal that a person confirms.

import type { PlatformRole } from '@/types/clinic-platform';
import type { ClinicSyncSnapshot } from '@/lib/lan-sync-store';
import { inventoryAlerts } from '@/lib/inventory/inventory';
import { MAX_AMOUNT } from '@/lib/finance/billing';
import { MEMORY_KINDS, normalizeMemoryInput, wordMatchIndex, type MemoryKind } from '@/lib/ai/clinic-memory';
import type { ProposalPayload } from '@/lib/ai/actions';
import type { StudioAction } from '@/lib/ai/studio-tools';

export interface ToolContext {
  snapshot: ClinicSyncSnapshot;
  role: PlatformRole;
  canViewFinances: boolean;
  canManageFinances: boolean;
  /** May read clinical records (age, allergies, conditions, medicines). */
  canReadClinical?: boolean;
  /** The patient open on the user's screen, if any. */
  focusPatientId?: string;
  today: string;
  newId: () => string;
}

export interface ToolSource {
  id: string;
  ar: string;
  en: string;
}

export type ToolResult =
  | { ok: true; data: unknown; sources: ToolSource[]; proposal?: ProposalPayload; view?: StudioAction }
  | { ok: false; error: string };

export interface ToolDef {
  name: string;
  /** view: changes only what the 3D studio on the user's screen shows. */
  kind: 'read' | 'propose' | 'view';
  /** Shown to the model: what it does and its arguments. */
  description: string;
  run: (ctx: ToolContext, args: Record<string, unknown>) => ToolResult;
}

const str = (v: unknown, max = 200) => (typeof v === 'string' ? v.trim().slice(0, max) : '');
const isDate = (v: string) => /^\d{4}-\d{2}-\d{2}$/.test(v);

export const TOOLS: Record<string, ToolDef> = {
  clinic_day: {
    name: 'clinic_day',
    kind: 'read',
    description: 'Appointments on one day (args: {"date": "YYYY-MM-DD"}, default today): counts by status and visit kind, average delay in minutes, and booked fees when the user may see finances. No patient details.',
    run(ctx, args) {
      const date = isDate(str(args.date)) ? str(args.date) : ctx.today;
      const day = ctx.snapshot.appointments.filter((a) => a.appointmentDate === date);
      const byStatus: Record<string, number> = {};
      const byKind: Record<string, number> = {};
      for (const a of day) {
        byStatus[a.status] = (byStatus[a.status] ?? 0) + 1;
        byKind[a.visitKind] = (byKind[a.visitKind] ?? 0) + 1;
      }
      const delays = day.map((a) => a.delayMinutes).filter((d) => Number.isFinite(d) && d > 0);
      return {
        ok: true,
        data: {
          date,
          total: day.length,
          byStatus,
          byVisitKind: byKind,
          averageDelayMinutes: delays.length ? Math.round(delays.reduce((s, d) => s + d, 0) / delays.length) : 0,
          ...(ctx.canViewFinances ? { bookedFeesIqd: day.reduce((s, a) => s + (a.feeIqd || 0), 0) } : {}),
        },
        sources: [{ id: `appointments:${date}`, ar: `مواعيد ${date}`, en: `Appointments on ${date}` }],
      };
    },
  },
  current_patient: {
    name: 'current_patient',
    kind: 'read',
    description: 'The patient open on the user\'s screen: age, sex, weight, allergies, chronic conditions, current medicines, pregnancy and kidney/liver status, last visit. Never the name or phone. Only for users who may read clinical records. Args: {}.',
    run(ctx) {
      if (!ctx.canReadClinical) return { ok: false, error: 'This user may not read clinical records.' };
      const p = ctx.focusPatientId ? ctx.snapshot.patients.find((x) => x.id === ctx.focusPatientId) : undefined;
      if (!p) return { ok: false, error: 'No patient is open on the screen.' };
      return {
        ok: true,
        data: {
          age: p.age,
          ageUnit: p.ageUnit,
          sex: p.gender,
          weightKg: p.weightKg,
          allergies: p.allergies,
          chronicConditions: p.chronicConditions,
          currentMedications: p.currentMedications,
          pregnancyStatus: p.pregnancyStatus,
          renalStatus: p.renalStatus,
          hepaticStatus: p.hepaticStatus,
          lastVisitDate: p.lastVisitDate,
        },
        sources: [{ id: 'patient:current', ar: 'ملف المريض المفتوح', en: 'Open patient record' }],
      };
    },
  },
  price_list: {
    name: 'price_list',
    kind: 'read',
    description: 'The clinic price list: active services with id, name, kind and price in IQD (direct cost too when the user may see finances). Args: {}.',
    run(ctx) {
      const services = (ctx.snapshot.services ?? []).filter((s) => s.active);
      return {
        ok: true,
        data: services.map((s) => ({ id: s.id, name: s.name, kind: s.kind, priceIqd: s.priceIqd, ...(ctx.canViewFinances && s.directCostIqd !== undefined ? { directCostIqd: s.directCostIqd } : {}) })),
        sources: [{ id: 'price-list', ar: 'قائمة الأسعار', en: 'Price list' }],
      };
    },
  },
  inventory_alerts: {
    name: 'inventory_alerts',
    kind: 'read',
    description: 'Stock alerts, most urgent first: expired, out of stock, shortfalls, expiring soon, low stock (item names and quantities). Args: {}.',
    run(ctx) {
      const inv = ctx.snapshot.inventory;
      if (!inv) return { ok: true, data: [], sources: [{ id: 'inventory', ar: 'المخزون', en: 'Inventory' }] };
      const name = (id: string) => inv.items.find((i) => i.id === id)?.name ?? id;
      const alerts = inventoryAlerts(inv, ctx.today).slice(0, 20).map((a) => ({ ...a, item: name(a.itemId) }));
      return { ok: true, data: alerts, sources: [{ id: 'inventory', ar: 'المخزون', en: 'Inventory' }] };
    },
  },
  clinic_memory: {
    name: 'clinic_memory',
    kind: 'read',
    description: 'Search the clinic memory (clinic-level facts and preferences the staff saved). Args: {"query": "words"}.',
    run(ctx, args) {
      const hits = wordMatchIndex(ctx.snapshot.clinicMemory ?? []).search(str(args.query), 8);
      return {
        ok: true,
        data: hits.map((m) => ({ id: m.id, kind: m.kind, text: m.text })),
        sources: hits.map((m) => ({ id: `memory:${m.id}`, ar: `ذاكرة العيادة: ${m.text}`, en: `Clinic memory: ${m.text}` })),
      };
    },
  },
  propose_price_change: {
    name: 'propose_price_change',
    kind: 'propose',
    description: 'Propose a new price for one service; a person must confirm it. Args: {"serviceId": "...", "newPriceIqd": 25000, "reason": "..."}.',
    run(ctx, args) {
      if (!ctx.canManageFinances) return { ok: false, error: 'This user may not change prices.' };
      const s = (ctx.snapshot.services ?? []).find((x) => x.id === str(args.serviceId, 80) && x.active);
      if (!s) return { ok: false, error: 'Unknown serviceId. Call price_list first.' };
      const to = Number(args.newPriceIqd);
      if (!Number.isInteger(to) || to < 0 || to > MAX_AMOUNT) return { ok: false, error: 'newPriceIqd must be a whole number of IQD.' };
      if (to === s.priceIqd) return { ok: false, error: 'That is already the price.' };
      return {
        ok: true,
        data: { proposed: true, note: 'Recorded as a proposal. Nothing changes until a person confirms it.' },
        sources: [{ id: 'price-list', ar: 'قائمة الأسعار', en: 'Price list' }],
        proposal: { kind: 'price_change', serviceId: s.id, serviceName: s.name, fromIqd: s.priceIqd, toIqd: to },
      };
    },
  },
  propose_memory_note: {
    name: 'propose_memory_note',
    kind: 'propose',
    description: `Propose saving one clinic-level fact to clinic memory (never patient details); a person must confirm it. Args: {"kind": one of ${MEMORY_KINDS.join(', ')}, "text": "...", "reason": "..."}.`,
    run(ctx, args) {
      const memoryId = ctx.newId();
      try {
        const names = ctx.snapshot.patients.map((p) => p.fullName);
        const m = normalizeMemoryInput({ id: memoryId, kind: args.kind, text: args.text }, names);
        return {
          ok: true,
          data: { proposed: true, note: 'Recorded as a proposal. Nothing is saved until a person confirms it.' },
          sources: [],
          proposal: { kind: 'memory_note', memoryId, memoryKind: m.kind as MemoryKind, text: m.text },
        };
      } catch (e) {
        return { ok: false, error: e instanceof Error ? e.message : String(e) };
      }
    },
  },
};
