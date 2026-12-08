'use client';

// Clinic stock: items with their batches and expiry, deliveries, patient use,
// waste and count corrections, the movement history, and which stock items
// each price-list service uses. Costs appear only for roles that may see them.

import React, { useMemo, useState } from 'react';
import { AlertTriangle, Boxes, History, Link2, PackagePlus, Plus, X } from 'lucide-react';
import { EmptyState, PageHeader, SegmentedTabs, StatCard, StatGrid, StatusPill } from '@/components/ui/primitives';
import {
  CATEGORIES,
  emptyInventory,
  inventoryAlerts,
  inventoryValue,
  pickOrder,
  stockOf,
  type ClinicInventory,
  type InventoryAlert,
  type InventoryCategory,
  type InventoryItem,
  type MovementKind,
} from '@/lib/inventory/inventory';
import type { ClinicService } from '@/lib/finance/price-list';

type Result = { ok: boolean; error?: string; code?: string };
type Action = 'receive' | 'use' | 'waste' | 'adjust';

export interface InventoryPanelProps {
  isAr: boolean;
  today: string;
  inventory?: ClinicInventory;
  services: ClinicService[];
  /** manage_finances: items, deliveries, corrections and service links. */
  canManage: boolean;
  /** view_finances: costs and value. */
  canSeeCosts: boolean;
  upsertItem: (p: { id: string; name: string; category: string; unit: string; minStock: number; expiryWarnDays: number; active: boolean }) => Promise<Result>;
  receive: (p: {
    movementId: string;
    batchId: string;
    itemId: string;
    quantity: number;
    unitCostIqd: number;
    lot?: string;
    expiryDate?: string;
    supplier?: string;
    date: string;
  }) => Promise<Result>;
  move: (p: { movementId: string; itemId: string; kind: 'use' | 'waste' | 'adjust'; quantity: number; batchId?: string; reason?: string; date: string }) => Promise<Result>;
  setServiceUse: (p: { serviceId: string; items: Array<{ itemId: string; quantity: number }> }) => Promise<Result>;
}

const uid = (p: string) => `${p}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
const iqd = (n: number) => n.toLocaleString('en-US');
const num = (n: number) => (Number.isInteger(n) ? String(n) : n.toFixed(2).replace(/0$/, ''));

const CATEGORY_LABEL: Record<InventoryCategory, [string, string]> = {
  medication: ['أدوية', 'Medication'],
  consumable: ['مستهلكات', 'Consumables'],
  lab: ['مواد مختبر', 'Lab supplies'],
  other: ['أخرى', 'Other'],
};
const KIND_LABEL: Record<MovementKind, [string, string]> = {
  receive: ['استلام', 'Received'],
  use: ['صرف', 'Used'],
  waste: ['إتلاف', 'Wasted'],
  adjust: ['تصحيح جرد', 'Count correction'],
  return: ['إرجاع (فاتورة ملغاة)', 'Returned (invoice voided)'],
};

function errorText(r: Result, isAr: boolean): string {
  const m: Record<string, [string, string]> = {
    INSUFFICIENT_STOCK: ['لا يوجد مخزون كافٍ لهذا. لم يتغير شيء.', 'Not enough stock for this. Nothing was changed.'],
    FORBIDDEN: ['ليست لديك صلاحية لهذا الإجراء.', 'You do not have permission for this.'],
    NOT_FOUND: ['لم يُعثر على المادة أو الدفعة.', 'The item or batch was not found.'],
  };
  if (r.code && m[r.code]) return m[r.code][isAr ? 0 : 1];
  if (r.error === 'Offline') return isAr ? 'لا يوجد اتصال بالخادم. لم يتغير شيء.' : 'No connection to the server. Nothing was changed.';
  return (isAr ? 'تعذر الحفظ: ' : 'Could not save: ') + (r.error ?? '');
}

export function InventoryPanel(props: InventoryPanelProps) {
  const { isAr, today, services, canManage, canSeeCosts } = props;
  const inv = props.inventory ?? emptyInventory();
  const T = (ar: string, en: string) => (isAr ? ar : en);
  const [tab, setTab] = useState<'stock' | 'history' | 'services'>('stock');
  const [editing, setEditing] = useState<InventoryItem | 'new' | null>(null);
  const [action, setAction] = useState<{ kind: Action; item: InventoryItem } | null>(null);
  const [showInactive, setShowInactive] = useState(false);

  const itemById = useMemo(() => new Map(inv.items.map((i) => [i.id, i])), [inv.items]);
  const alerts = useMemo(() => inventoryAlerts(inv, today), [inv, today]);
  const items = inv.items.filter((i) => showInactive || i.active).sort((a, b) => a.name.localeCompare(b.name));

  const alertText = (a: InventoryAlert): string => {
    const item = itemById.get(a.itemId);
    const name = item?.name ?? '—';
    const unit = item?.unit ?? '';
    switch (a.kind) {
      case 'expired':
        return T(`${name}: ${num(a.quantity)} ${unit} منتهية الصلاحية منذ ${a.expiryDate} — أتلفها`, `${name}: ${num(a.quantity)} ${unit} expired on ${a.expiryDate} — waste them`);
      case 'out_of_stock':
        return T(`${name}: نفد المخزون الصالح`, `${name}: no usable stock left`);
      case 'shortfall':
        return T(`${name}: فاتورة بتاريخ ${a.date} احتاجت ${num(a.quantity)} ${unit} غير موجودة في المخزون — راجع الجرد`, `${name}: an invoice on ${a.date} needed ${num(a.quantity)} ${unit} that were not in stock — check the count`);
      case 'expiring':
        return T(`${name}: ${num(a.quantity)} ${unit} تنتهي صلاحيتها خلال ${a.daysLeft} يوماً (${a.expiryDate})`, `${name}: ${num(a.quantity)} ${unit} expire in ${a.daysLeft} days (${a.expiryDate})`);
      case 'low_stock':
        return T(`${name}: بقي ${num(a.usable)} ${unit} (الحد الأدنى ${num(a.minStock)})`, `${name}: ${num(a.usable)} ${unit} left (minimum ${num(a.minStock)})`);
    }
  };
  const alertTone = (a: InventoryAlert) => (a.kind === 'expired' || a.kind === 'out_of_stock' || a.kind === 'shortfall' ? 'bad' : 'warning');

  const btn = 'rounded-lg border border-[var(--clinic-border)] px-2 py-1 text-[11px] font-bold text-[var(--clinic-secondary)] hover:text-[var(--clinic-ink)]';
  const th = 'px-3 py-2 text-start text-[11px] font-bold text-[var(--clinic-secondary)]';
  const td = 'px-3 py-2 text-xs';

  return (
    <div className="space-y-4">
      <PageHeader
        icon={Boxes}
        title={T('المخزون', 'Inventory')}
        subtitle={T(
          'المواد والدفعات وتواريخ الانتهاء. يُصرف دائماً من الدفعة الأقرب انتهاءً، ولا يُصرف منتهي الصلاحية للمرضى.',
          'Items, batches and expiry dates. Stock always leaves the batch that expires first; expired stock is never used for patients.'
        )}
        actions={
          canManage ? (
            <button type="button" onClick={() => setEditing('new')} className="logos-btn-primary inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold">
              <Plus className="h-3.5 w-3.5" />
              {T('مادة جديدة', 'New item')}
            </button>
          ) : undefined
        }
      />

      <StatGrid cols={canSeeCosts ? 3 : 2}>
        <StatCard label={T('المواد', 'Items')} value={inv.items.filter((i) => i.active).length} icon={Boxes} />
        <StatCard
          label={T('تنبيهات', 'Alerts')}
          value={alerts.length}
          tone={alerts.some((a) => alertTone(a) === 'bad') ? 'bad' : alerts.length ? 'warning' : 'good'}
          hint={alerts.length ? T('انظر القائمة أدناه', 'See the list below') : T('لا شيء يحتاج انتباهاً', 'Nothing needs attention')}
          icon={AlertTriangle}
        />
        {canSeeCosts && <StatCard label={T('قيمة المخزون (د.ع)', 'Stock value (IQD)')} value={iqd(inventoryValue(inv))} hint={T('بكلفة الدفعات الموجودة فعلاً', 'At the cost of the batches on the shelf')} />}
      </StatGrid>

      <SegmentedTabs
        ariaLabel={T('أقسام المخزون', 'Inventory sections')}
        value={tab}
        onChange={setTab}
        items={[
          { id: 'stock', label: T('المخزون', 'Stock'), icon: Boxes, badge: alerts.length },
          { id: 'history', label: T('سجل الحركات', 'Movements'), icon: History },
          ...(canManage ? [{ id: 'services' as const, label: T('ربط الخدمات', 'Service links'), icon: Link2 }] : []),
        ]}
      />

      {tab === 'stock' && (
        <>
          {alerts.length > 0 && (
            <ul className="logos-card space-y-1.5 p-3" aria-label={T('تنبيهات المخزون', 'Stock alerts')}>
              {alerts.slice(0, 30).map((a, i) => (
                <li key={i} className="flex items-start gap-2 text-xs text-[var(--clinic-ink)]">
                  <StatusPill tone={alertTone(a)}>
                    {
                      {
                        expired: T('منتهي', 'Expired'),
                        out_of_stock: T('نفد', 'Out'),
                        shortfall: T('نقص', 'Shortfall'),
                        expiring: T('قريب الانتهاء', 'Expiring'),
                        low_stock: T('منخفض', 'Low'),
                      }[a.kind]
                    }
                  </StatusPill>
                  <span>{alertText(a)}</span>
                </li>
              ))}
            </ul>
          )}

          <div className="logos-card overflow-x-auto">
            {items.length === 0 ? (
              <div className="p-4">
                <EmptyState
                  icon={Boxes}
                  title={T('لا توجد مواد بعد', 'No items yet')}
                  hint={canManage ? T('أضف مادة ثم سجّل أول استلام لها.', 'Add an item, then record its first delivery.') : T('يضيف الطبيب أو المدير المواد.', 'A doctor or administrator adds items.')}
                />
              </div>
            ) : (
              <table className="w-full min-w-[720px]">
                <caption className="sr-only">{T('المواد والمخزون', 'Items and stock')}</caption>
                <thead className="bg-[var(--clinic-subtle)]">
                  <tr>
                    <th scope="col" className={th}>{T('المادة', 'Item')}</th>
                    <th scope="col" className={th}>{T('الصالح للاستخدام', 'Usable')}</th>
                    <th scope="col" className={th}>{T('منتهي', 'Expired')}</th>
                    <th scope="col" className={th}>{T('أقرب انتهاء', 'Next expiry')}</th>
                    {canSeeCosts && <th scope="col" className={th}>{T('القيمة (د.ع)', 'Value (IQD)')}</th>}
                    <th scope="col" className={th}><span className="sr-only">{T('إجراءات', 'Actions')}</span></th>
                  </tr>
                </thead>
                <tbody>
                  {items.map((item) => {
                    const s = stockOf(inv, item.id, today);
                    const low = item.minStock > 0 && s.usable <= item.minStock;
                    return (
                      <tr key={item.id} className={`border-t border-[var(--clinic-border)] ${item.active ? '' : 'opacity-60'}`}>
                        <th scope="row" className={`${td} text-start`}>
                          <div className="font-bold text-[var(--clinic-ink)]">{item.name}</div>
                          <div className="text-[11px] font-normal text-[var(--clinic-secondary)]">
                            {CATEGORY_LABEL[item.category][isAr ? 0 : 1]}
                            {item.minStock > 0 && ` · ${T('الحد الأدنى', 'min')} ${num(item.minStock)}`}
                            {!item.active && ` · ${T('موقوفة', 'inactive')}`}
                          </div>
                        </th>
                        <td className={td}>
                          <span className={`font-bold ${low ? 'text-[var(--alert-warning)]' : 'text-[var(--clinic-ink)]'}`}>{num(s.usable)}</span> {item.unit}
                          {low && <span className="sr-only"> ({T('منخفض', 'low')})</span>}
                        </td>
                        <td className={td}>{s.expired > 0 ? <span className="font-bold text-[var(--alert-critical)]">{num(s.expired)}</span> : '—'}</td>
                        <td className={td}><span dir="ltr">{s.nextExpiry ?? '—'}</span></td>
                        {canSeeCosts && <td className={td}><span dir="ltr">{iqd(s.valueIqd)}</span></td>}
                        <td className={`${td} whitespace-nowrap`}>
                          <div className="flex flex-wrap gap-1">
                            {canManage && <button type="button" className={btn} onClick={() => setAction({ kind: 'receive', item })}>{T('استلام', 'Receive')}</button>}
                            <button type="button" className={btn} onClick={() => setAction({ kind: 'use', item })} disabled={s.usable <= 0}>{T('صرف', 'Use')}</button>
                            <button type="button" className={btn} onClick={() => setAction({ kind: 'waste', item })} disabled={s.usable + s.expired <= 0}>{T('إتلاف', 'Waste')}</button>
                            {canManage && <button type="button" className={btn} onClick={() => setAction({ kind: 'adjust', item })}>{T('تصحيح', 'Correct')}</button>}
                            {canManage && <button type="button" className={btn} onClick={() => setEditing(item)}>{T('تعديل', 'Edit')}</button>}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            )}
          </div>
          {inv.items.some((i) => !i.active) && (
            <label className="flex items-center gap-2 text-xs text-[var(--clinic-secondary)]">
              <input type="checkbox" checked={showInactive} onChange={(e) => setShowInactive(e.target.checked)} />
              {T('إظهار المواد الموقوفة', 'Show inactive items')}
            </label>
          )}
        </>
      )}

      {tab === 'history' && <MovementHistory isAr={isAr} inv={inv} itemById={itemById} canSeeCosts={canSeeCosts} />}

      {tab === 'services' && canManage && <ServiceLinks isAr={isAr} inv={inv} services={services} save={props.setServiceUse} />}

      {editing && <ItemForm isAr={isAr} item={editing === 'new' ? null : editing} onClose={() => setEditing(null)} save={props.upsertItem} />}
      {action && (
        <MovementForm
          isAr={isAr}
          today={today}
          inv={inv}
          kind={action.kind}
          item={action.item}
          canSeeCosts={canSeeCosts}
          onClose={() => setAction(null)}
          receive={props.receive}
          move={props.move}
        />
      )}
    </div>
  );
}

/* ------------------------------ dialogs ------------------------------ */

function Dialog({ title, onClose, children, isAr }: { title: string; onClose: () => void; children: React.ReactNode; isAr: boolean }) {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs" role="dialog" aria-modal="true" aria-label={title}>
      <div className="logos-card max-h-[92vh] w-full max-w-md overflow-y-auto p-5">
        <div className="flex items-center justify-between gap-3">
          <h3 className="text-sm font-black text-[var(--clinic-ink)]">{title}</h3>
          <button type="button" onClick={onClose} aria-label={isAr ? 'إغلاق' : 'Close'}>
            <X className="h-4 w-4 text-[var(--clinic-secondary)]" />
          </button>
        </div>
        <div className="mt-4 space-y-3">{children}</div>
      </div>
    </div>
  );
}

const label = 'mb-1 block text-xs font-bold text-[var(--clinic-secondary)]';

function Footer({ isAr, busy, error, onClose, submitLabel, disabled }: { isAr: boolean; busy: boolean; error: string | null; onClose: () => void; submitLabel: string; disabled?: boolean }) {
  return (
    <>
      {error && (
        <p role="alert" className="rounded-xl bg-[var(--alert-danger-soft)] p-3 text-xs font-bold text-[var(--alert-danger)]">
          {error}
        </p>
      )}
      <div className="flex justify-end gap-2 pt-1">
        <button type="button" onClick={onClose} className="rounded-xl border border-[var(--clinic-border)] px-3.5 py-2 text-xs font-bold text-[var(--clinic-secondary)]">
          {isAr ? 'إلغاء' : 'Cancel'}
        </button>
        <button type="submit" disabled={busy || disabled} className="logos-btn-primary rounded-xl px-4 py-2 text-xs font-bold disabled:opacity-50">
          {busy ? (isAr ? 'جارٍ الحفظ...' : 'Saving...') : submitLabel}
        </button>
      </div>
    </>
  );
}

function ItemForm({ isAr, item, onClose, save }: { isAr: boolean; item: InventoryItem | null; onClose: () => void; save: InventoryPanelProps['upsertItem'] }) {
  const T = (ar: string, en: string) => (isAr ? ar : en);
  const [name, setName] = useState(item?.name ?? '');
  const [category, setCategory] = useState<InventoryCategory>(item?.category ?? 'consumable');
  const [unit, setUnit] = useState(item?.unit ?? (isAr ? 'قطعة' : 'piece'));
  const [minStock, setMinStock] = useState(String(item?.minStock ?? 0));
  const [warn, setWarn] = useState(String(item?.expiryWarnDays ?? 60));
  const [active, setActive] = useState(item?.active ?? true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    const r = await save({ id: item?.id ?? uid('itm'), name, category, unit, minStock: Number(minStock), expiryWarnDays: Number(warn), active });
    setBusy(false);
    if (r.ok) onClose();
    else setError(errorText(r, isAr));
  };

  return (
    <Dialog isAr={isAr} title={item ? T('تعديل مادة', 'Edit item') : T('مادة جديدة', 'New item')} onClose={onClose}>
      <form onSubmit={submit} className="space-y-3">
        <div>
          <label className={label} htmlFor="it-name">{T('الاسم', 'Name')}</label>
          <input id="it-name" required value={name} maxLength={120} onChange={(e) => setName(e.target.value)} className="logos-input w-full text-xs" />
        </div>
        <div className="grid grid-cols-2 gap-2">
          <div>
            <label className={label} htmlFor="it-cat">{T('النوع', 'Category')}</label>
            <select id="it-cat" value={category} onChange={(e) => setCategory(e.target.value as InventoryCategory)} className="logos-input w-full text-xs">
              {CATEGORIES.map((c) => (
                <option key={c} value={c}>{CATEGORY_LABEL[c][isAr ? 0 : 1]}</option>
              ))}
            </select>
          </div>
          <div>
            <label className={label} htmlFor="it-unit">{T('وحدة العدّ', 'Counting unit')}</label>
            <input id="it-unit" value={unit} maxLength={20} onChange={(e) => setUnit(e.target.value)} className="logos-input w-full text-xs" />
          </div>
          <div>
            <label className={label} htmlFor="it-min">{T('الحد الأدنى للتنبيه', 'Warn at or below')}</label>
            <input id="it-min" type="number" min={0} step="0.01" value={minStock} onChange={(e) => setMinStock(e.target.value)} className="logos-input w-full text-xs" />
          </div>
          <div>
            <label className={label} htmlFor="it-warn">{T('تنبيه قبل الانتهاء (يوم)', 'Expiry warning (days)')}</label>
            <input id="it-warn" type="number" min={0} max={730} value={warn} onChange={(e) => setWarn(e.target.value)} className="logos-input w-full text-xs" />
          </div>
        </div>
        {item && (
          <label className="flex items-center gap-2 text-xs text-[var(--clinic-ink)]">
            <input type="checkbox" checked={active} onChange={(e) => setActive(e.target.checked)} />
            {T('مادة فعّالة', 'Active item')}
          </label>
        )}
        <Footer isAr={isAr} busy={busy} error={error} onClose={onClose} submitLabel={T('حفظ', 'Save')} />
      </form>
    </Dialog>
  );
}

function MovementForm({
  isAr,
  today,
  inv,
  kind,
  item,
  canSeeCosts,
  onClose,
  receive,
  move,
}: {
  isAr: boolean;
  today: string;
  inv: ClinicInventory;
  kind: Action;
  item: InventoryItem;
  canSeeCosts: boolean;
  onClose: () => void;
  receive: InventoryPanelProps['receive'];
  move: InventoryPanelProps['move'];
}) {
  const T = (ar: string, en: string) => (isAr ? ar : en);
  const [qty, setQty] = useState('');
  const [cost, setCost] = useState('');
  const [expiry, setExpiry] = useState('');
  const [lot, setLot] = useState('');
  const [supplier, setSupplier] = useState('');
  const [date, setDate] = useState(today);
  const [batchId, setBatchId] = useState('');
  const [direction, setDirection] = useState<'down' | 'up'>('down');
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const batches = inv.batches.filter((b) => b.itemId === item.id && (kind === 'adjust' && direction === 'up' ? true : b.quantityLeft > 0)).sort(pickOrder);
  const s = stockOf(inv, item.id, today);
  const needsReason = kind === 'waste' || kind === 'adjust';
  const titles: Record<Action, string> = {
    receive: T(`استلام: ${item.name}`, `Receive: ${item.name}`),
    use: T(`صرف: ${item.name}`, `Use: ${item.name}`),
    waste: T(`إتلاف: ${item.name}`, `Waste: ${item.name}`),
    adjust: T(`تصحيح الجرد: ${item.name}`, `Correct the count: ${item.name}`),
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    const quantity = Number(qty);
    const r =
      kind === 'receive'
        ? await receive({
            movementId: uid('mv'),
            batchId: uid('bt'),
            itemId: item.id,
            quantity,
            unitCostIqd: Number(cost || 0),
            lot: lot || undefined,
            expiryDate: expiry || undefined,
            supplier: supplier || undefined,
            date,
          })
        : await move({
            movementId: uid('mv'),
            itemId: item.id,
            kind,
            quantity: kind === 'adjust' && direction === 'down' ? -quantity : quantity,
            batchId: batchId || undefined,
            reason: reason || undefined,
            date,
          });
    setBusy(false);
    if (r.ok) onClose();
    else setError(errorText(r, isAr));
  };

  return (
    <Dialog isAr={isAr} title={titles[kind]} onClose={onClose}>
      <form onSubmit={submit} className="space-y-3">
        {kind !== 'receive' && (
          <p className="text-[11px] text-[var(--clinic-secondary)]">
            {T(`الصالح: ${num(s.usable)} ${item.unit}`, `Usable: ${num(s.usable)} ${item.unit}`)}
            {s.expired > 0 && T(` · منتهي: ${num(s.expired)}`, ` · expired: ${num(s.expired)}`)}
          </p>
        )}
        {kind === 'adjust' && (
          <fieldset className="flex gap-3 text-xs text-[var(--clinic-ink)]">
            <legend className="sr-only">{T('اتجاه التصحيح', 'Direction')}</legend>
            <label className="flex items-center gap-1.5">
              <input type="radio" name="dir" checked={direction === 'down'} onChange={() => setDirection('down')} />
              {T('الموجود أقل من المسجّل', 'Less on the shelf than recorded')}
            </label>
            <label className="flex items-center gap-1.5">
              <input type="radio" name="dir" checked={direction === 'up'} onChange={() => setDirection('up')} />
              {T('الموجود أكثر', 'More on the shelf')}
            </label>
          </fieldset>
        )}
        <div className="grid grid-cols-2 gap-2">
          <div>
            <label className={label} htmlFor="mv-qty">{T(`الكمية (${item.unit})`, `Quantity (${item.unit})`)}</label>
            <input id="mv-qty" type="number" required min={0.01} step="0.01" value={qty} onChange={(e) => setQty(e.target.value)} className="logos-input w-full text-xs" />
          </div>
          <div>
            <label className={label} htmlFor="mv-date">{T('التاريخ', 'Date')}</label>
            <input id="mv-date" type="date" required value={date} max={today} onChange={(e) => setDate(e.target.value)} className="logos-input w-full text-xs" />
          </div>
          {kind === 'receive' && (
            <>
              {canSeeCosts && (
                <div>
                  <label className={label} htmlFor="mv-cost">{T('كلفة الوحدة (د.ع)', 'Unit cost (IQD)')}</label>
                  <input id="mv-cost" type="number" min={0} step={1} value={cost} onChange={(e) => setCost(e.target.value)} className="logos-input w-full text-xs" />
                </div>
              )}
              <div>
                <label className={label} htmlFor="mv-exp">{T('تاريخ الانتهاء', 'Expiry date')}</label>
                <input id="mv-exp" type="date" value={expiry} onChange={(e) => setExpiry(e.target.value)} className="logos-input w-full text-xs" />
              </div>
              <div>
                <label className={label} htmlFor="mv-lot">{T('رقم الدفعة', 'Lot number')}</label>
                <input id="mv-lot" value={lot} maxLength={60} onChange={(e) => setLot(e.target.value)} className="logos-input w-full text-xs" />
              </div>
              <div>
                <label className={label} htmlFor="mv-sup">{T('المورّد', 'Supplier')}</label>
                <input id="mv-sup" value={supplier} maxLength={120} onChange={(e) => setSupplier(e.target.value)} className="logos-input w-full text-xs" />
              </div>
            </>
          )}
        </div>
        {(kind === 'waste' || kind === 'adjust') && (
          <div>
            <label className={label} htmlFor="mv-batch">
              {kind === 'adjust' && direction === 'up' ? T('الدفعة (مطلوبة)', 'Batch (required)') : T('الدفعة (اختياري)', 'Batch (optional)')}
            </label>
            <select id="mv-batch" value={batchId} required={kind === 'adjust' && direction === 'up'} onChange={(e) => setBatchId(e.target.value)} className="logos-input w-full text-xs">
              <option value="">{T('حسب الأقرب انتهاءً', 'First to expire')}</option>
              {batches.map((b) => (
                <option key={b.id} value={b.id}>
                  {[b.lot && `${T('دفعة', 'Lot')} ${b.lot}`, b.expiryDate && `${T('تنتهي', 'exp.')} ${b.expiryDate}`, `${T('باقي', 'left')} ${num(b.quantityLeft)}`].filter(Boolean).join(' · ')}
                </option>
              ))}
            </select>
          </div>
        )}
        {needsReason && (
          <div>
            <label className={label} htmlFor="mv-reason">{T('السبب (مطلوب)', 'Reason (required)')}</label>
            <input
              id="mv-reason"
              required
              minLength={3}
              maxLength={200}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder={kind === 'waste' ? T('مثال: منتهي الصلاحية، تالف', 'e.g. expired, damaged') : T('مثال: جرد نهاية الشهر', 'e.g. month-end count')}
              className="logos-input w-full text-xs"
            />
          </div>
        )}
        {kind === 'use' && (
          <p className="text-[11px] text-[var(--clinic-secondary)]">
            {T('الخدمات المربوطة بالمخزون تُصرف تلقائياً عند إصدار الفاتورة؛ استخدم هذا للصرف خارج الفواتير.', 'Services linked to stock are taken out automatically when invoiced; use this for anything else.')}
          </p>
        )}
        <Footer
          isAr={isAr}
          busy={busy}
          error={error}
          onClose={onClose}
          submitLabel={{ receive: T('تسجيل الاستلام', 'Record delivery'), use: T('تسجيل الصرف', 'Record use'), waste: T('تسجيل الإتلاف', 'Record waste'), adjust: T('تسجيل التصحيح', 'Record correction') }[kind]}
        />
      </form>
    </Dialog>
  );
}

/* ------------------------------ history ------------------------------ */

function MovementHistory({ isAr, inv, itemById, canSeeCosts }: { isAr: boolean; inv: ClinicInventory; itemById: Map<string, InventoryItem>; canSeeCosts: boolean }) {
  const T = (ar: string, en: string) => (isAr ? ar : en);
  const [itemFilter, setItemFilter] = useState('');
  const list = inv.movements.filter((m) => !itemFilter || m.itemId === itemFilter).slice(0, 200);
  const th = 'px-3 py-2 text-start text-[11px] font-bold text-[var(--clinic-secondary)]';
  const td = 'px-3 py-2 text-xs';
  return (
    <div className="logos-card overflow-x-auto">
      <div className="flex items-center gap-2 p-3">
        <select value={itemFilter} onChange={(e) => setItemFilter(e.target.value)} aria-label={T('المادة', 'Item')} className="logos-input w-auto text-xs">
          <option value="">{T('كل المواد', 'All items')}</option>
          {inv.items.map((i) => (
            <option key={i.id} value={i.id}>{i.name}</option>
          ))}
        </select>
        <span className="text-[11px] text-[var(--clinic-secondary)]">{T('آخر 200 حركة', 'Latest 200 movements')}</span>
      </div>
      {list.length === 0 ? (
        <div className="p-4"><EmptyState icon={History} title={T('لا توجد حركات بعد', 'No movements yet')} /></div>
      ) : (
        <table className="w-full min-w-[640px]">
          <caption className="sr-only">{T('سجل حركات المخزون', 'Stock movements')}</caption>
          <thead className="bg-[var(--clinic-subtle)]">
            <tr>
              <th scope="col" className={th}>{T('التاريخ', 'Date')}</th>
              <th scope="col" className={th}>{T('المادة', 'Item')}</th>
              <th scope="col" className={th}>{T('الحركة', 'Movement')}</th>
              <th scope="col" className={th}>{T('الكمية', 'Quantity')}</th>
              {canSeeCosts && <th scope="col" className={th}>{T('الكلفة (د.ع)', 'Cost (IQD)')}</th>}
              <th scope="col" className={th}>{T('ملاحظات', 'Notes')}</th>
            </tr>
          </thead>
          <tbody>
            {list.map((m) => {
              const item = itemById.get(m.itemId);
              return (
                <tr key={m.id} className="border-t border-[var(--clinic-border)]">
                  <td className={td}><span dir="ltr">{m.date}</span></td>
                  <td className={`${td} font-bold text-[var(--clinic-ink)]`}>{item?.name ?? '—'}</td>
                  <td className={td}>{KIND_LABEL[m.kind][isAr ? 0 : 1]}</td>
                  <td className={td}>
                    <span dir="ltr" className="font-bold">{m.quantity > 0 ? '+' : ''}{num(m.quantity)}</span> {item?.unit}
                    {m.shortfall ? <span className="ms-1 font-bold text-[var(--alert-critical)]">({T(`نقص ${num(m.shortfall)}`, `short ${num(m.shortfall)}`)})</span> : null}
                  </td>
                  {canSeeCosts && <td className={td}><span dir="ltr">{m.costIqd !== undefined ? iqd(m.costIqd) : '—'}</span></td>}
                  <td className={`${td} text-[var(--clinic-secondary)]`}>
                    {/* A return's reason is fixed text; its type already says it. */}
                    {[m.invoiceId && T('من فاتورة', 'from an invoice'), m.kind === 'return' ? undefined : m.reason, m.by].filter(Boolean).join(' · ')}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      )}
    </div>
  );
}

/* ------------------------------ service links ------------------------------ */

function ServiceLinks({ isAr, inv, services, save }: { isAr: boolean; inv: ClinicInventory; services: ClinicService[]; save: InventoryPanelProps['setServiceUse'] }) {
  const T = (ar: string, en: string) => (isAr ? ar : en);
  const active = services.filter((s) => s.active);
  const [open, setOpen] = useState<string | null>(null);
  if (active.length === 0) {
    return <div className="logos-card p-4"><EmptyState icon={Link2} title={T('لا توجد خدمات في قائمة الأسعار', 'No services in the price list')} hint={T('أضف الخدمات من «الأرباح والتوقعات» ← قائمة الأسعار.', 'Add services under Profit & Forecasts → Price list.')} /></div>;
  }
  return (
    <div className="logos-card divide-y divide-[var(--clinic-border)]">
      <p className="p-3 text-[11px] text-[var(--clinic-secondary)]">
        {T(
          'حدّد ما تستهلكه كل خدمة من المخزون لكل وحدة تُفوتَر. عند إصدار فاتورة تُخصم الكميات تلقائياً، وعند إلغائها تعود. إن لم يكفِ المخزون تُصدر الفاتورة ويُسجَّل النقص كتنبيه.',
          'Set what each service uses from stock per unit billed. Issuing an invoice takes it out; voiding it puts it back. If stock is short the invoice still goes through and the shortfall is flagged.'
        )}
      </p>
      {active.map((svc) => {
        const use = inv.serviceUse.find((u) => u.serviceId === svc.id)?.items ?? [];
        return (
          <div key={svc.id} className="p-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <div className="text-xs font-bold text-[var(--clinic-ink)]">{svc.name}</div>
                <div className="text-[11px] text-[var(--clinic-secondary)]">
                  {use.length === 0
                    ? T('غير مربوطة بالمخزون', 'Not linked to stock')
                    : use.map((u) => `${inv.items.find((i) => i.id === u.itemId)?.name ?? '—'} × ${num(u.quantity)}`).join(' · ')}
                </div>
              </div>
              <button type="button" onClick={() => setOpen(open === svc.id ? null : svc.id)} className="rounded-lg border border-[var(--clinic-border)] px-2 py-1 text-[11px] font-bold text-[var(--clinic-accent)]">
                {open === svc.id ? T('إغلاق', 'Close') : T('تعديل', 'Edit')}
              </button>
            </div>
            {open === svc.id && <ServiceUseEditor isAr={isAr} inv={inv} serviceId={svc.id} initial={use} save={save} onDone={() => setOpen(null)} />}
          </div>
        );
      })}
    </div>
  );
}

function ServiceUseEditor({
  isAr,
  inv,
  serviceId,
  initial,
  save,
  onDone,
}: {
  isAr: boolean;
  inv: ClinicInventory;
  serviceId: string;
  initial: Array<{ itemId: string; quantity: number }>;
  save: InventoryPanelProps['setServiceUse'];
  onDone: () => void;
}) {
  const T = (ar: string, en: string) => (isAr ? ar : en);
  const [rows, setRows] = useState(initial.map((r) => ({ itemId: r.itemId, quantity: String(r.quantity) })));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const items = inv.items.filter((i) => i.active);

  const submit = async () => {
    setBusy(true);
    setError(null);
    const r = await save({ serviceId, items: rows.filter((x) => x.itemId).map((x) => ({ itemId: x.itemId, quantity: Number(x.quantity) })) });
    setBusy(false);
    if (r.ok) onDone();
    else setError(errorText(r, isAr));
  };

  return (
    <div className="mt-2 space-y-2 rounded-xl bg-[var(--clinic-subtle)] p-3">
      {rows.map((row, i) => (
        <div key={i} className="flex items-center gap-2">
          <select
            value={row.itemId}
            onChange={(e) => setRows(rows.map((r, j) => (j === i ? { ...r, itemId: e.target.value } : r)))}
            aria-label={T('المادة', 'Item')}
            className="logos-input flex-1 text-xs"
          >
            <option value="">{T('اختر مادة', 'Choose an item')}</option>
            {items.map((it) => (
              <option key={it.id} value={it.id}>{it.name} ({it.unit})</option>
            ))}
          </select>
          <input
            type="number"
            min={0.01}
            step="0.01"
            value={row.quantity}
            onChange={(e) => setRows(rows.map((r, j) => (j === i ? { ...r, quantity: e.target.value } : r)))}
            aria-label={T('الكمية لكل وحدة', 'Quantity per unit')}
            className="logos-input w-24 text-xs"
          />
          <button type="button" onClick={() => setRows(rows.filter((_, j) => j !== i))} aria-label={T('حذف', 'Remove')}>
            <X className="h-4 w-4 text-[var(--clinic-secondary)]" />
          </button>
        </div>
      ))}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <button
          type="button"
          onClick={() => setRows([...rows, { itemId: '', quantity: '1' }])}
          disabled={items.length === 0}
          className="inline-flex items-center gap-1 text-[11px] font-bold text-[var(--clinic-accent)] disabled:opacity-50"
        >
          <PackagePlus className="h-3.5 w-3.5" />
          {T('إضافة مادة', 'Add item')}
        </button>
        <button type="button" onClick={() => void submit()} disabled={busy} className="logos-btn-primary rounded-xl px-3 py-1.5 text-[11px] font-bold disabled:opacity-50">
          {busy ? T('جارٍ الحفظ...', 'Saving...') : T('حفظ', 'Save')}
        </button>
      </div>
      {error && <p role="alert" className="text-[11px] font-bold text-[var(--alert-danger)]">{error}</p>}
    </div>
  );
}
