'use client';

// Profit & forecast: true net profit (cash basis), profitability by service /
// type / doctor, commissions, revenue leakage, 30/60/90-day forecast,
// break-even and the Digital Twin what-if model. Every number comes from
// src/lib/finance/profit.ts (deterministic) and can be opened down to the
// payments, invoices and expenses behind it.

import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  BarChart3,
  Calculator,
  ChevronDown,
  Coins,
  FlaskConical,
  Loader2,
  Plus,
  Save,
  Tags,
  TrendingUp,
  Users,
} from 'lucide-react';
import { LINE_KINDS, type ClinicInvoice, type ClinicPayment, type InvoiceLineKind } from '@/lib/finance/billing';
import type { ClinicService, CommissionRule } from '@/lib/finance/price-list';
import {
  addDays,
  breakEven,
  MIN_HISTORY_DAYS,
  commissions,
  forecast,
  leakage,
  NO_LEVERS,
  profitStatement,
  profitability,
  simulateTwin,
  twinBaseline,
  type AllocationRow,
  type LeakageKind,
  type ProfitAppointment,
  type ProfitExpense,
  type ProfitInputs,
  type TwinLevers,
} from '@/lib/finance/profit';
import { Meter, PageHeader, SegmentedTabs, StatCard, StatGrid, StatusPill, type Tone } from '@/components/ui/primitives';
import { BarList, ColumnChart, LineChart } from '@/components/ui/charts';

type MutationResult = { ok: boolean; error?: string };

export interface ProfitInsightsPanelProps {
  isAr: boolean;
  invoices: ClinicInvoice[];
  payments: ClinicPayment[];
  expenses: ProfitExpense[];
  appointments: ProfitAppointment[];
  services: ClinicService[];
  rules: CommissionRule[];
  monthlyPayrollIqd: number;
  /** manage_finances: may edit the price list and commission rules. */
  canManage: boolean;
  upsertService: (p: { id: string; name: string; kind: string; priceIqd: number; directCostIqd: number; active: boolean }) => Promise<MutationResult>;
  upsertCommissionRule: (p: { id: string; practitioner: string; percent: number; basis: string; kinds: string[]; effectiveFrom: string; active: boolean }) => Promise<MutationResult>;
}

type Tab = 'profit' | 'profitability' | 'commissions' | 'leakage' | 'forecast' | 'twin' | 'prices';
type Period = 'this_month' | 'last_month' | 'last_90' | 'this_year' | 'custom';

const fmt = (n: number) => `${Math.round(n).toLocaleString('en-US')} IQD`;
const signed = (n: number) => `${n > 0 ? '+' : n < 0 ? '−' : ''}${Math.abs(Math.round(n)).toLocaleString('en-US')} IQD`;
const todayIso = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};
const newId = (prefix: string) => {
  const c = globalThis.crypto;
  const r = c && 'randomUUID' in c ? c.randomUUID().replace(/-/g, '').slice(0, 20) : `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 10)}`;
  return `${prefix}-${r}`;
};

const KIND_LABEL: Record<InvoiceLineKind, [string, string]> = {
  consultation: ['كشفية', 'Consultation'],
  follow_up: ['مراجعة', 'Follow-up'],
  procedure: ['إجراء', 'Procedure'],
  lab: ['تحليل', 'Lab test'],
  radiology: ['أشعة', 'Imaging'],
  medication: ['دواء / مستلزم', 'Medication / supply'],
  other: ['أخرى', 'Other'],
};
const EXPENSE_LABEL: Record<string, [string, string]> = {
  rent: ['الإيجار', 'Rent'],
  salaries: ['الرواتب', 'Salaries'],
  consumables: ['مستهلكات', 'Consumables'],
  devices: ['أجهزة وصيانة', 'Devices'],
  utilities: ['خدمات', 'Utilities'],
  other: ['أخرى', 'Other'],
};
const LEAK_LABEL: Record<LeakageKind, { ar: string; en: string; hintAr: string; hintEn: string }> = {
  unbilled_visits: { ar: 'زيارات مكتملة بلا فاتورة', en: 'Completed visits with no invoice', hintAr: 'أصدر فواتيرها من قسم الفواتير.', hintEn: 'Bill them from Billing & Payments.' },
  below_cost: { ar: 'بنود بيعت بأقل من كلفتها', en: 'Lines sold below their direct cost', hintAr: 'راجع السعر أو الكلفة في قائمة الأسعار.', hintEn: 'Check the price or the cost in the price list.' },
  billed_below_booking: { ar: 'فاتورة أقل من أجر الحجز', en: 'Invoice below the booked fee', hintAr: 'الفاتورة أقل من الأجر المسجل عند الحجز.', hintEn: 'Invoiced less than the fee set at booking.' },
  below_list_price: { ar: 'أسعار أقل من قائمة الأسعار', en: 'Prices below the price list', hintAr: 'خصومات غير مسجلة كخصم.', hintEn: 'Discounts not recorded as discounts.' },
  high_discount: { ar: 'خصومات كبيرة (20% أو أكثر)', en: 'Large discounts (20% or more)', hintAr: 'تأكد أنها مقصودة.', hintEn: 'Make sure they were intended.' },
  old_receivables: { ar: 'ديون أقدم من 60 يوماً', en: 'Balances older than 60 days', hintAr: 'كلما طال الدين قلّت فرصة تحصيله.', hintEn: 'The older a balance, the less likely it is paid.' },
  refunds: { ar: 'استردادات', en: 'Refunds', hintAr: 'مشروعة، لكن تستحق المراجعة.', hintEn: 'Legitimate, but worth reviewing.' },
  voided_invoices: { ar: 'فواتير ملغاة', en: 'Voided invoices', hintAr: 'راجع أسباب الإلغاء.', hintEn: 'Review the reasons.' },
};
const LEVER_LABEL: Record<keyof TwinLevers | 'combined', [string, string]> = {
  pricePct: ['تغيير الأسعار', 'Price change'],
  visitsPct: ['تغيير عدد الزيارات', 'Visit volume'],
  directCostPct: ['تغيير الكلفة المباشرة', 'Direct cost'],
  commissionPts: ['تغيير نسبة العمولة', 'Commission rate'],
  fixedDeltaIqd: ['تكاليف ثابتة إضافية', 'Extra fixed costs'],
  combined: ['أثر اجتماع التغييرات', 'Combined effect'],
};

const inputCls =
  'w-full rounded-lg border border-[var(--clinic-border)] bg-[var(--clinic-card)] px-2 py-1.5 text-xs text-[var(--clinic-ink)] focus:border-[var(--clinic-accent)] focus:outline-none';
const btnPrimary = 'inline-flex items-center justify-center gap-1.5 rounded-lg bg-[var(--clinic-accent)] px-3 py-2 text-xs font-bold text-white disabled:opacity-50';
const card = 'rounded-xl border border-[var(--clinic-border)] bg-[var(--clinic-card)] p-3';
const th = 'px-2 py-1.5 text-start text-[10px] font-bold text-[var(--clinic-secondary)]';
const td = 'px-2 py-1.5 text-[11px] text-[var(--clinic-ink)]';

function periodRange(p: Period, asOf: string, custom: { from: string; to: string }): { from: string; to: string } {
  const [y, m] = asOf.split('-').map(Number);
  if (p === 'this_month') return { from: `${asOf.slice(0, 7)}-01`, to: asOf };
  if (p === 'last_month') {
    const first = new Date(Date.UTC(y, m - 2, 1));
    const last = new Date(Date.UTC(y, m - 1, 0));
    return { from: first.toISOString().slice(0, 10), to: last.toISOString().slice(0, 10) };
  }
  if (p === 'last_90') return { from: addDays(asOf, -89), to: asOf };
  if (p === 'this_year') return { from: `${y}-01-01`, to: asOf };
  return custom.from && custom.to && custom.from <= custom.to ? custom : { from: `${asOf.slice(0, 7)}-01`, to: asOf };
}

export function ProfitInsightsPanel(props: ProfitInsightsPanelProps) {
  const { isAr } = props;
  const T = (ar: string, en: string) => (isAr ? ar : en);
  const asOf = todayIso();
  const [tab, setTab] = useState<Tab>('profit');
  const [period, setPeriod] = useState<Period>('this_month');
  const [custom, setCustom] = useState({ from: '', to: '' });
  const range = periodRange(period, asOf, custom);

  const inputs: ProfitInputs = useMemo(
    () => ({
      invoices: props.invoices,
      payments: props.payments,
      expenses: props.expenses,
      appointments: props.appointments,
      services: props.services,
      rules: props.rules,
      monthlyPayrollIqd: props.monthlyPayrollIqd,
    }),
    [props.invoices, props.payments, props.expenses, props.appointments, props.services, props.rules, props.monthlyPayrollIqd]
  );
  const stmt = useMemo(() => profitStatement(inputs, range.from, range.to), [inputs, range.from, range.to]);
  const flags = useMemo(() => leakage(inputs, range.from, range.to, asOf), [inputs, range.from, range.to, asOf]);

  const tabs: Array<{ id: Tab; label: string; icon: React.ComponentType<{ className?: string }>; badge?: number }> = [
    { id: 'profit', label: T('صافي الربح', 'Net profit'), icon: Coins },
    { id: 'profitability', label: T('الربحية', 'Profitability'), icon: BarChart3 },
    { id: 'commissions', label: T('العمولات', 'Commissions'), icon: Users },
    { id: 'leakage', label: T('تسرب الإيرادات', 'Revenue leaks'), icon: AlertTriangle, badge: flags.length },
    { id: 'forecast', label: T('التوقعات ونقطة التعادل', 'Forecast & break-even'), icon: TrendingUp },
    { id: 'twin', label: T('التوأم الرقمي', 'Digital Twin'), icon: FlaskConical },
    { id: 'prices', label: T('قائمة الأسعار', 'Price list'), icon: Tags },
  ];
  const usesPeriod = tab === 'profit' || tab === 'profitability' || tab === 'commissions' || tab === 'leakage';

  return (
    <div className="space-y-4" dir={isAr ? 'rtl' : 'ltr'}>
      <PageHeader
        icon={Calculator}
        title={T('الأرباح والتوقعات', 'Profit & forecast')}
        subtitle={T('على أساس النقد المحصّل فعلاً. كل رقم قابل للفتح حتى الدفعة أو الفاتورة.', 'Cash basis: money actually collected. Every number opens down to the payment or invoice.')}
      />

      <StatGrid cols={4}>
        <StatCard label={T('صافي الإيراد', 'Net revenue')} icon={Coins} value={fmt(stmt.netRevenueIqd)} hint={`${range.from} → ${range.to}`} />
        <StatCard label={T('الربح الإجمالي', 'Gross profit')} icon={BarChart3} value={fmt(stmt.grossProfitIqd)} hint={T('بعد الكلفة المباشرة والعمولات', 'After direct costs and commissions')} />
        <StatCard
          label={T('صافي الربح', 'Net profit')}
          icon={TrendingUp}
          value={fmt(stmt.netProfitIqd)}
          tone={stmt.netProfitIqd >= 0 ? 'good' : 'bad'}
          hint={stmt.marginPct !== null ? `${T('الهامش', 'Margin')} ${stmt.marginPct}%` : stmt.netProfitIqd >= 0 ? T('ربح', 'Profit') : T('خسارة', 'Loss')}
        />
        <StatCard
          label={T('تسرب محتمل', 'Possible leaks')}
          icon={AlertTriangle}
          value={fmt(flags.filter((f) => f.severity !== 'low').reduce((s, f) => s + f.valueIqd, 0))}
          tone={flags.some((f) => f.severity === 'high') ? 'bad' : flags.length ? 'warning' : 'good'}
          hint={flags.length ? T(`${flags.length} مؤشر للفترة المختارة`, `${flags.length} signal(s) in this period`) : T('لا مؤشرات في الفترة', 'No signals in this period')}
          onClick={flags.length ? () => setTab('leakage') : undefined}
        />
      </StatGrid>

      <SegmentedTabs ariaLabel={T('أقسام الأرباح', 'Profit sections')} value={tab} onChange={setTab} items={tabs} />

      <div className="logos-card space-y-3 p-4">
      {usesPeriod && (
        <div className="flex flex-wrap items-center gap-2 text-[11px]">
          <span className="font-bold text-[var(--clinic-secondary)]">{T('الفترة', 'Period')}</span>
          <select className={`${inputCls} w-auto`} value={period} onChange={(e) => setPeriod(e.target.value as Period)}>
            <option value="this_month">{T('هذا الشهر', 'This month')}</option>
            <option value="last_month">{T('الشهر الماضي', 'Last month')}</option>
            <option value="last_90">{T('آخر 90 يوماً', 'Last 90 days')}</option>
            <option value="this_year">{T('هذه السنة', 'This year')}</option>
            <option value="custom">{T('مخصصة', 'Custom')}</option>
          </select>
          {period === 'custom' && (
            <>
              <input type="date" className={`${inputCls} w-auto`} value={custom.from} onChange={(e) => setCustom((c) => ({ ...c, from: e.target.value }))} />
              <input type="date" className={`${inputCls} w-auto`} value={custom.to} onChange={(e) => setCustom((c) => ({ ...c, to: e.target.value }))} />
            </>
          )}
          <span className="text-[var(--clinic-secondary)]" dir="ltr">{range.from} → {range.to}</span>
        </div>
      )}

      {tab === 'profit' && <ProfitTab isAr={isAr} stmt={stmt} />}
      {tab === 'profitability' && <ProfitabilityTab isAr={isAr} rows={stmt.rows} services={props.services} />}
      {tab === 'commissions' && <CommissionsTab {...props} rows={stmt.rows} />}
      {tab === 'leakage' && <LeakageTab isAr={isAr} flags={flags} />}
      {tab === 'forecast' && <ForecastTab isAr={isAr} inputs={inputs} asOf={asOf} />}
      {tab === 'twin' && <TwinTab isAr={isAr} inputs={inputs} asOf={asOf} />}
      {tab === 'prices' && <PricesTab {...props} />}
      </div>
    </div>
  );
}

/** A statement line that can be opened to show what is behind it. */
function Line({ label, value, strong, negative, children }: { label: string; value: number; strong?: boolean; negative?: boolean; children?: React.ReactNode }) {
  const [open, setOpen] = useState(false);
  const shown = negative ? -value : value;
  return (
    <div className="border-b border-[var(--clinic-border)] last:border-0">
      <button
        type="button"
        disabled={!children}
        onClick={() => setOpen((o) => !o)}
        className={`flex w-full items-center justify-between px-2 py-2 text-start text-xs ${strong ? 'font-black' : 'font-bold'} text-[var(--clinic-ink)] disabled:cursor-default`}
      >
        <span className="flex items-center gap-1">
          {children ? <ChevronDown className={`h-3 w-3 transition ${open ? 'rotate-180' : ''}`} /> : <span className="w-3" />}
          {label}
        </span>
        <span dir="ltr" className={shown < 0 ? 'text-[var(--alert-critical)]' : ''}>{signed(shown)}</span>
      </button>
      {open && children && <div className="px-2 pb-2">{children}</div>}
    </div>
  );
}

function RowsTable({ isAr, rows, show }: { isAr: boolean; rows: AllocationRow[]; show: 'revenue' | 'cost' | 'commission' }) {
  const T = (ar: string, en: string) => (isAr ? ar : en);
  const visible = rows.filter((r) => (show === 'revenue' ? r.revenueIqd : show === 'cost' ? r.directCostIqd : r.commissionIqd) !== 0);
  if (visible.length === 0) return <p className="text-[11px] text-[var(--clinic-secondary)]">{T('لا شيء في هذه الفترة.', 'Nothing in this period.')}</p>;
  return (
    <div className="max-h-72 overflow-auto rounded-lg border border-[var(--clinic-border)]">
      <table className="w-full">
        <thead className="sticky top-0 bg-[var(--clinic-subtle)]">
          <tr>
            <th className={th}>{T('التاريخ', 'Date')}</th>
            <th className={th}>{T('الإيصال', 'Receipt')}</th>
            <th className={th}>{T('الفاتورة / المريض', 'Invoice / patient')}</th>
            <th className={th}>{T('البند', 'Line')}</th>
            <th className={th}>{show === 'revenue' ? T('الإيراد', 'Revenue') : show === 'cost' ? T('الكلفة', 'Cost') : T('العمولة', 'Commission')}</th>
          </tr>
        </thead>
        <tbody>
          {visible.slice(0, 300).map((r) => (
            <tr key={`${r.paymentId}-${r.lineId}`} className="border-t border-[var(--clinic-border)]">
              <td className={td} dir="ltr">{r.date}</td>
              <td className={td} dir="ltr">{r.paymentNumber}</td>
              <td className={td}>{r.invoiceNumber} · {r.patientName}</td>
              <td className={td}>{r.description}{show === 'commission' ? ` (${r.commissionPercent}%)` : ''}</td>
              <td className={td} dir="ltr">{fmt(show === 'revenue' ? r.revenueIqd : show === 'cost' ? r.directCostIqd : r.commissionIqd)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function ProfitTab({ isAr, stmt }: { isAr: boolean; stmt: ReturnType<typeof profitStatement> }) {
  const T = (ar: string, en: string) => (isAr ? ar : en);
  const cats = Object.entries(stmt.expensesByCategory).sort((a, b) => b[1] - a[1]);
  return (
    <div className={card}>
      <Line label={T('المقبوضات', 'Collected')} value={stmt.collectedIqd}>
        <RowsTable isAr={isAr} rows={stmt.rows.filter((r) => r.revenueIqd > 0)} show="revenue" />
      </Line>
      <Line label={T('الاستردادات', 'Refunds')} value={stmt.refundsIqd} negative>
        <RowsTable isAr={isAr} rows={stmt.rows.filter((r) => r.revenueIqd < 0)} show="revenue" />
      </Line>
      <Line label={T('صافي الإيراد', 'Net revenue')} value={stmt.netRevenueIqd} strong />
      <Line label={T('الكلفة المباشرة (مواد، مختبرات خارجية)', 'Direct costs (materials, outside labs)')} value={stmt.directCostIqd} negative>
        <RowsTable isAr={isAr} rows={stmt.rows} show="cost" />
      </Line>
      <Line label={T('عمولات الأطباء', 'Doctor commissions')} value={stmt.commissionIqd} negative>
        <RowsTable isAr={isAr} rows={stmt.rows} show="commission" />
      </Line>
      <Line label={T('الربح الإجمالي', 'Gross profit')} value={stmt.grossProfitIqd} strong />
      <Line label={T('المصاريف التشغيلية', 'Operating expenses')} value={stmt.operatingExpensesIqd} negative>
        {cats.length === 0 ? (
          <p className="text-[11px] text-[var(--clinic-secondary)]">{T('لا مصاريف مسجلة في هذه الفترة.', 'No expenses recorded in this period.')}</p>
        ) : (
          <div className="space-y-2">
            {cats.map(([cat, total]) => (
              <details key={cat} className="rounded-lg border border-[var(--clinic-border)] px-2 py-1">
                <summary className="flex cursor-pointer justify-between text-[11px] font-bold text-[var(--clinic-ink)]">
                  <span>{EXPENSE_LABEL[cat] ? T(EXPENSE_LABEL[cat][0], EXPENSE_LABEL[cat][1]) : cat}</span>
                  <span dir="ltr">{fmt(total)}</span>
                </summary>
                <ul className="mt-1 space-y-0.5">
                  {stmt.expenseRows
                    .filter((e) => e.category === cat)
                    .map((e) => (
                      <li key={e.id} className="flex justify-between text-[11px] text-[var(--clinic-secondary)]">
                        <span>{e.date} · {e.title}</span>
                        <span dir="ltr">{fmt(Number(e.amount) || 0)}</span>
                      </li>
                    ))}
                </ul>
              </details>
            ))}
          </div>
        )}
      </Line>
      {stmt.payrollAccrualIqd > 0 && (
        <Line label={T('رواتب ملتزم بها (لم تُسجّل كمصروف)', 'Payroll commitment (not recorded as expense)')} value={stmt.payrollAccrualIqd} negative />
      )}
      <Line label={T('صافي الربح', 'Net profit')} value={stmt.netProfitIqd} strong />
      <p className="mt-2 text-[10px] text-[var(--clinic-secondary)]">
        {T(
          'الرواتب تُحسب عند صرفها (تُسجّل كمصروف رواتب). إن لم يُسجّل أي راتب في الفترة، يُضاف الالتزام الشهري للموظفين تناسبياً.',
          'Salaries count when paid (recorded as a salary expense). If none is recorded in the period, the monthly staff commitment is added pro rata.'
        )}
      </p>
    </div>
  );
}

function ProfitabilityTab({ isAr, rows, services }: { isAr: boolean; rows: AllocationRow[]; services: ClinicService[] }) {
  const T = (ar: string, en: string) => (isAr ? ar : en);
  const [by, setBy] = useState<'kind' | 'service' | 'practitioner'>('service');
  const data = useMemo(() => profitability(rows, by, services), [rows, by, services]);
  const label = (key: string, l: string) =>
    by === 'kind' ? T(KIND_LABEL[key as InvoiceLineKind]?.[0] ?? key, KIND_LABEL[key as InvoiceLineKind]?.[1] ?? key) : l || T('العيادة (بدون طبيب محدد)', 'Clinic (no doctor named)');
  return (
    <div className="space-y-2">
      <div className="flex gap-1.5">
        {(['service', 'kind', 'practitioner'] as const).map((b) => (
          <button key={b} type="button" onClick={() => setBy(b)} className={`rounded-lg px-2.5 py-1 text-[11px] font-bold ${by === b ? 'bg-[var(--clinic-accent-soft)] text-[var(--clinic-accent)]' : 'text-[var(--clinic-secondary)]'}`}>
            {b === 'service' ? T('حسب الخدمة', 'By service') : b === 'kind' ? T('حسب النوع', 'By type') : T('حسب الطبيب', 'By doctor')}
          </button>
        ))}
      </div>
      {data.length === 0 ? (
        <p className="text-[11px] text-[var(--clinic-secondary)]">{T('لا مقبوضات في هذه الفترة.', 'No collections in this period.')}</p>
      ) : (
        <>
        <div className={card}>
          <div className="mb-2 text-xs font-black text-[var(--clinic-ink)]">{T('المساهمة في الربح (الإيراد بعد الكلفة والعمولة)', 'Contribution to profit (revenue after costs and commission)')}</div>
          <BarList
            ariaLabel={T('المساهمة في الربح', 'Contribution to profit')}
            format={fmt}
            rows={data.slice(0, 12).map((d) => ({
              key: d.key,
              label: label(d.key, d.label),
              value: d.contributionIqd,
              hint: d.marginPct === null ? undefined : `${T('الهامش', 'Margin')} ${d.marginPct}% · ${d.invoices} ${T('فاتورة', 'invoice(s)')}`,
            }))}
          />
        </div>
        <div className="overflow-auto rounded-lg border border-[var(--clinic-border)]">
          <table className="w-full">
            <thead className="bg-[var(--clinic-subtle)]">
              <tr>
                <th className={th}>{by === 'service' ? T('الخدمة', 'Service') : by === 'kind' ? T('النوع', 'Type') : T('الطبيب', 'Doctor')}</th>
                <th className={th}>{T('الإيراد', 'Revenue')}</th>
                <th className={th}>{T('الكلفة', 'Cost')}</th>
                <th className={th}>{T('العمولة', 'Commission')}</th>
                <th className={th}>{T('المساهمة', 'Contribution')}</th>
                <th className={th}>{T('الهامش', 'Margin')}</th>
                <th className={th}>{T('فواتير', 'Invoices')}</th>
              </tr>
            </thead>
            <tbody>
              {data.map((d) => (
                <tr key={d.key} className="border-t border-[var(--clinic-border)]">
                  <td className={`${td} font-bold`}>{label(d.key, d.label)}</td>
                  <td className={td} dir="ltr">{fmt(d.revenueIqd)}</td>
                  <td className={td} dir="ltr">{fmt(d.directCostIqd)}</td>
                  <td className={td} dir="ltr">{fmt(d.commissionIqd)}</td>
                  <td className={`${td} font-bold`} dir="ltr">{fmt(d.contributionIqd)}</td>
                  <td className={td} dir="ltr">{d.marginPct === null ? '—' : `${d.marginPct}%`}</td>
                  <td className={td}>{d.invoices}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        </>
      )}
    </div>
  );
}

function CommissionsTab(props: ProfitInsightsPanelProps & { rows: AllocationRow[] }) {
  const { isAr, rules, canManage, upsertCommissionRule } = props;
  const T = (ar: string, en: string) => (isAr ? ar : en);
  const summary = useMemo(() => commissions(props.rows), [props.rows]);
  const [draft, setDraft] = useState({ practitioner: '', percent: '', basis: 'collected', kinds: [] as InvoiceLineKind[], effectiveFrom: todayIso() });
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  const save = async () => {
    setBusy(true);
    setMsg(null);
    try {
      const r = await upsertCommissionRule({
        id: newId('rule'),
        practitioner: draft.practitioner,
        percent: Number(draft.percent),
        basis: draft.basis,
        kinds: draft.kinds,
        effectiveFrom: draft.effectiveFrom,
        active: true,
      });
      if (r.ok) {
        setDraft((d) => ({ ...d, percent: '', kinds: [] }));
        setMsg({ ok: true, text: T('حُفظت القاعدة.', 'Rule saved.') });
      } else setMsg({ ok: false, text: r.error || T('تعذر الحفظ.', 'Could not save.') });
    } finally {
      setBusy(false);
    }
  };
  const toggleRule = async (r: CommissionRule) => {
    const res = await upsertCommissionRule({ id: r.id, practitioner: r.practitioner, percent: r.percent, basis: r.basis, kinds: r.kinds, effectiveFrom: r.effectiveFrom, active: !r.active });
    if (!res.ok) setMsg({ ok: false, text: res.error || T('تعذر الحفظ.', 'Could not save.') });
  };

  return (
    <div className="space-y-3">
      {summary.length === 0 ? (
        <p className="text-[11px] text-[var(--clinic-secondary)]">
          {T('لا توجد فواتير مرتبطة بطبيب في هذه الفترة. اختر الطبيب عند إصدار الفاتورة.', 'No invoices name a doctor in this period. Choose the doctor when issuing an invoice.')}
        </p>
      ) : (
        <div className="space-y-2">
          {summary.map((s) => (
            <details key={s.practitioner} className={card}>
              <summary className="flex cursor-pointer flex-wrap items-center justify-between gap-2 text-xs font-bold text-[var(--clinic-ink)]">
                <span>{s.practitioner}</span>
                <span className="text-[11px] text-[var(--clinic-secondary)]">
                  {T('إيراد', 'Revenue')} <span dir="ltr">{fmt(s.revenueIqd)}</span> · {T('العمولة المستحقة', 'Commission due')}{' '}
                  <span dir="ltr" className="font-black text-[var(--clinic-ink)]">{fmt(s.commissionIqd)}</span>
                </span>
              </summary>
              <div className="mt-2">
                <RowsTable isAr={isAr} rows={s.rows} show="commission" />
              </div>
            </details>
          ))}
        </div>
      )}

      <div className={card}>
        <h3 className="mb-2 text-xs font-black text-[var(--clinic-ink)]">{T('قواعد العمولة', 'Commission rules')}</h3>
        <p className="mb-2 text-[10px] text-[var(--clinic-secondary)]">
          {T(
            'لتغيير نسبة، أضف قاعدة جديدة بتاريخ سريان لاحق؛ الدفعات السابقة تبقى على النسبة القديمة. القاعدة الخاصة بنوع خدمة تتقدم على القاعدة العامة.',
            'To change a rate, add a new rule with a later effective date; earlier payments keep the old rate. A rule for a specific service type wins over an "all types" rule.'
          )}
        </p>
        {rules.length > 0 && (
          <table className="mb-3 w-full">
            <thead>
              <tr>
                <th className={th}>{T('الطبيب', 'Doctor')}</th>
                <th className={th}>{T('النسبة', 'Rate')}</th>
                <th className={th}>{T('الأساس', 'Basis')}</th>
                <th className={th}>{T('الأنواع', 'Types')}</th>
                <th className={th}>{T('يسري من', 'From')}</th>
                <th className={th} />
              </tr>
            </thead>
            <tbody>
              {[...rules]
                .sort((a, b) => a.practitioner.localeCompare(b.practitioner) || b.effectiveFrom.localeCompare(a.effectiveFrom))
                .map((r) => (
                  <tr key={r.id} className={`border-t border-[var(--clinic-border)] ${r.active ? '' : 'opacity-50'}`}>
                    <td className={td}>{r.practitioner}</td>
                    <td className={td} dir="ltr">{r.percent}%</td>
                    <td className={td}>{r.basis === 'collected' ? T('من المحصّل', 'Of collected') : T('من المحصّل بعد الكلفة', 'Of collected after costs')}</td>
                    <td className={td}>{r.kinds.length === 0 ? T('الكل', 'All') : r.kinds.map((k) => T(KIND_LABEL[k][0], KIND_LABEL[k][1])).join('، ')}</td>
                    <td className={td} dir="ltr">{r.effectiveFrom}</td>
                    <td className={td}>
                      {canManage && (
                        <button type="button" className="text-[10px] font-bold text-[var(--clinic-accent)]" onClick={() => void toggleRule(r)}>
                          {r.active ? T('إيقاف', 'Disable') : T('تفعيل', 'Enable')}
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
            </tbody>
          </table>
        )}
        {canManage ? (
          <div className="grid gap-2 sm:grid-cols-5">
            <input className={inputCls} placeholder={T('اسم الطبيب', 'Doctor name')} value={draft.practitioner} maxLength={60} onChange={(e) => setDraft({ ...draft, practitioner: e.target.value })} />
            <input className={inputCls} dir="ltr" type="number" min={0} max={100} step={0.5} placeholder="%" value={draft.percent} onChange={(e) => setDraft({ ...draft, percent: e.target.value })} />
            <select className={inputCls} value={draft.basis} onChange={(e) => setDraft({ ...draft, basis: e.target.value })}>
              <option value="collected">{T('من المحصّل', 'Of collected')}</option>
              <option value="collected_after_costs">{T('من المحصّل بعد الكلفة', 'Of collected after costs')}</option>
            </select>
            <input type="date" className={inputCls} value={draft.effectiveFrom} onChange={(e) => setDraft({ ...draft, effectiveFrom: e.target.value })} />
            <button type="button" className={btnPrimary} disabled={busy || !draft.practitioner.trim() || draft.percent === ''} onClick={() => void save()}>
              {busy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Plus className="h-3.5 w-3.5" />} {T('إضافة قاعدة', 'Add rule')}
            </button>
            <div className="flex flex-wrap gap-2 sm:col-span-5">
              <span className="text-[10px] font-bold text-[var(--clinic-secondary)]">{T('الأنواع (فارغ = الكل):', 'Types (none = all):')}</span>
              {LINE_KINDS.map((k) => (
                <label key={k} className="flex items-center gap-1 text-[10px] text-[var(--clinic-ink)]">
                  <input
                    type="checkbox"
                    checked={draft.kinds.includes(k)}
                    onChange={(e) => setDraft({ ...draft, kinds: e.target.checked ? [...draft.kinds, k] : draft.kinds.filter((x) => x !== k) })}
                  />
                  {T(KIND_LABEL[k][0], KIND_LABEL[k][1])}
                </label>
              ))}
            </div>
          </div>
        ) : (
          <p className="text-[11px] text-[var(--clinic-secondary)]">{T('تعديل القواعد للطبيب أو المدير فقط.', 'Only doctors or administrators can edit rules.')}</p>
        )}
        {msg && <p className={`mt-2 text-[11px] font-bold ${msg.ok ? 'text-[var(--alert-success)]' : 'text-[var(--alert-critical)]'}`}>{msg.text}</p>}
      </div>
    </div>
  );
}

function LeakageTab({ isAr, flags }: { isAr: boolean; flags: ReturnType<typeof leakage> }) {
  const T = (ar: string, en: string) => (isAr ? ar : en);
  if (flags.length === 0) {
    return (
      <div className={card}>
        <StatusPill tone="good">{T('لا توجد مؤشرات تسرب في هذه الفترة.', 'No leak signals in this period.')}</StatusPill>
      </div>
    );
  }
  const tone = {
    high: 'border-[var(--alert-critical)] bg-[var(--alert-danger-soft)]',
    medium: 'border-[var(--alert-warning)] bg-[var(--alert-warning-soft)]',
    low: 'border-[var(--clinic-border)]',
  } as const;
  return (
    <div className="space-y-2">
      {flags.map((f) => (
        <details key={f.kind} className={`rounded-xl border p-3 ${tone[f.severity]}`}>
          <summary className="flex cursor-pointer flex-wrap items-center justify-between gap-2 text-xs font-bold text-[var(--clinic-ink)]">
            <span className="flex items-center gap-1.5">
              <AlertTriangle className={`h-3.5 w-3.5 ${f.severity === 'high' ? 'text-[var(--alert-critical)]' : f.severity === 'medium' ? 'text-[var(--alert-warning)]' : 'text-[var(--clinic-secondary)]'}`} />
              {T(LEAK_LABEL[f.kind].ar, LEAK_LABEL[f.kind].en)} ({f.count})
            </span>
            <span dir="ltr">{fmt(f.valueIqd)}</span>
          </summary>
          <p className="mt-1 text-[10px] text-[var(--clinic-secondary)]">{T(LEAK_LABEL[f.kind].hintAr, LEAK_LABEL[f.kind].hintEn)}</p>
          <ul className="mt-2 max-h-60 space-y-1 overflow-auto">
            {f.items.slice(0, 200).map((it) => (
              <li key={`${it.ref}-${it.id}-${it.label}`} className="flex justify-between gap-2 text-[11px] text-[var(--clinic-ink)]">
                <span>{it.date} · {it.label}</span>
                <span dir="ltr">{fmt(it.valueIqd)}</span>
              </li>
            ))}
          </ul>
        </details>
      ))}
    </div>
  );
}

function ForecastTab({ isAr, inputs, asOf }: { isAr: boolean; inputs: ProfitInputs; asOf: string }) {
  const T = (ar: string, en: string) => (isAr ? ar : en);
  const f = useMemo(() => forecast(inputs, asOf), [inputs, asOf]);
  const b = useMemo(() => breakEven(inputs, asOf), [inputs, asOf]);
  const conf: [string, Tone] = (
    {
      insufficient: [T('بيانات غير كافية', 'Not enough data'), 'bad'],
      low: [T('ثقة منخفضة', 'Low confidence'), 'warning'],
      medium: [T('ثقة متوسطة', 'Medium confidence'), 'info'],
      high: [T('ثقة عالية', 'High confidence'), 'good'],
    } as const
  )[f.confidence] as [string, Tone];
  const days = isAr ? ['الأحد', 'الاثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت'] : ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  const weekLabel = (iso: string) => new Date(`${iso}T00:00:00Z`).toLocaleDateString(isAr ? 'ar-IQ' : 'en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC' });
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2 text-[11px]">
        <StatusPill tone={conf[1]}>{conf[0]}</StatusPill>
        <span className="text-[var(--clinic-secondary)]">
          {T('مبني على', 'Based on')} {f.history.days} {T('يوماً', 'days')} ({f.history.daysWithPayments} {T('يوماً فيها مقبوضات', 'with collections')})
        </span>
      </div>
      {f.confidence === 'insufficient' ? (
        <p className={`${card} text-[11px] text-[var(--clinic-secondary)]`}>
          {T(
            `لا يُعرض توقع قبل ${MIN_HISTORY_DAYS} يوماً من المقبوضات (3 أيام دفع على الأقل)، حتى لا يُبنى قرار على يوم أو يومين.`,
            `No forecast is shown before ${MIN_HISTORY_DAYS} days of collections (with at least 3 paying days), so no decision rests on a day or two.`
          )}
        </p>
      ) : (
      <>
      <div className={card}>
        <div className="text-xs font-black text-[var(--clinic-ink)]">{T('المقبوضات الأسبوعية: الفعلية والمتوقعة', 'Weekly collections: actual and forecast')}</div>
        <p className="mb-2 text-[10px] text-[var(--clinic-secondary)]">{T('الخط المتقطع هو التوقع، والمساحة حوله نطاق 80% تقريباً.', 'The dashed line is the forecast; the shaded area is an ~80% range.')}</p>
        <LineChart
          isAr={isAr}
          ariaLabel={T('المقبوضات الأسبوعية الفعلية والمتوقعة', 'Weekly collections, actual and forecast')}
          categoryHeader={T('الأسبوع', 'Week of')}
          labels={f.weekly.map((w) => weekLabel(w.start))}
          series={[
            { key: 'actual', label: T('الفعلي', 'Actual'), values: f.weekly.map((w) => w.actualIqd) },
            { key: 'forecast', label: T('المتوقع', 'Forecast'), values: f.weekly.map((w) => w.forecastIqd), dashed: true, color: 'var(--chart-1)' },
          ]}
          band={{ label: T('نطاق التوقع', 'Forecast range'), lower: f.weekly.map((w) => w.lowIqd), upper: f.weekly.map((w) => w.highIqd) }}
          format={fmt}
        />
      </div>
      <div className="grid gap-3 md:grid-cols-3">
        {f.horizons.map((h) => (
          <div key={h.days} className={card}>
            <div className="text-[11px] font-bold text-[var(--clinic-secondary)]">{T(`الـ ${h.days} يوماً القادمة`, `Next ${h.days} days`)}</div>
            <div className="mt-1 text-base font-black text-[var(--clinic-ink)]" dir="ltr">{fmt(h.revenueIqd)}</div>
            <div className="text-[10px] text-[var(--clinic-secondary)]" dir="ltr">{fmt(h.lowIqd)} – {fmt(h.highIqd)}</div>
            <dl className="mt-2 space-y-0.5 text-[11px]">
              <Row k={T('كلفة مباشرة وعمولات', 'Direct costs & commissions')} v={-h.variableCostIqd} />
              <Row k={T('مصاريف تشغيلية', 'Operating expenses')} v={-h.expensesIqd} />
              <Row k={T('صافي الربح المتوقع', 'Expected net profit')} v={h.netProfitIqd} strong />
            </dl>
            <p className="mt-1 text-[10px] text-[var(--clinic-secondary)]">
              {T('مواعيد محجوزة', 'Booked visits')}: {h.bookedVisits} · <span dir="ltr">{fmt(h.bookedFeesIqd)}</span>
            </p>
          </div>
        ))}
      </div>
      </>
      )}
      <div className="grid gap-3 md:grid-cols-2">
        <div className={card}>
          <div className="mb-2 text-xs font-black text-[var(--clinic-ink)]">{T('متوسط المقبوضات حسب اليوم', 'Average collections by weekday')}</div>
          {f.confidence !== 'insufficient' && (
            <ColumnChart
              isAr={isAr}
              height={180}
              ariaLabel={T('متوسط المقبوضات حسب اليوم', 'Average collections by weekday')}
              categoryHeader={T('اليوم', 'Day')}
              categories={days}
              series={[{ key: 'avg', label: T('متوسط المقبوضات', 'Average collections'), values: f.weekdayAverageIqd }]}
              format={fmt}
            />
          )}
          <p className="mt-2 text-[10px] text-[var(--clinic-secondary)]">
            {T('متوقع تحصيله من الديون الحالية', 'Expected from current open balances')}: <span dir="ltr">{fmt(f.expectedFromReceivablesIqd)}</span>
          </p>
        </div>
        <div className={card}>
          <div className="mb-2 text-xs font-black text-[var(--clinic-ink)]">{T('نقطة التعادل الشهرية', 'Monthly break-even')}</div>
          {b.basedOnDays < MIN_HISTORY_DAYS ? (
            <p className="text-[11px] text-[var(--clinic-secondary)]">
              {T(`تحتاج ${MIN_HISTORY_DAYS} يوماً من البيانات على الأقل (المتوفر: ${b.basedOnDays}).`, `Needs at least ${MIN_HISTORY_DAYS} days of data (available: ${b.basedOnDays}).`)}
            </p>
          ) : (
          <>
          <dl className="space-y-1 text-[11px]">
            <Row k={T('التكاليف الثابتة الشهرية', 'Fixed costs per month')} v={b.fixedMonthlyIqd} />
            <Row k={T('متوسط الإيراد لكل زيارة مدفوعة', 'Revenue per paid visit')} v={b.revenuePerVisitIqd} />
            <Row k={T('مساهمة كل زيارة', 'Contribution per visit')} v={b.contributionPerVisitIqd} />
            <div className="flex justify-between font-bold text-[var(--clinic-ink)]">
              <dt>{T('زيارات مطلوبة شهرياً', 'Visits needed per month')}</dt>
              <dd>{b.visitsNeededPerMonth ?? '—'}</dd>
            </div>
            <Row k={T('إيراد مطلوب شهرياً', 'Revenue needed per month')} v={b.revenueNeededPerMonthIqd ?? 0} strong />
          </dl>
          <div className="mt-3 rounded-lg bg-[var(--clinic-subtle)] p-2 text-[11px] text-[var(--clinic-ink)]">
            <Meter
              invert
              label={`${T('هذا الشهر', 'This month')} (${b.thisMonth.daysElapsed}/${b.thisMonth.daysInMonth})`}
              valueText={`${fmt(b.thisMonth.contributionIqd)} / ${fmt(b.fixedMonthlyIqd)}`}
              percent={b.fixedMonthlyIqd > 0 ? (Math.max(0, b.thisMonth.contributionIqd) / b.fixedMonthlyIqd) * 100 : 100}
            />
            <p className="mt-1 text-[10px] text-[var(--clinic-secondary)]">
              {b.thisMonth.reached
                ? T('تم تجاوز نقطة التعادل هذا الشهر.', 'Break-even reached this month.')
                : b.thisMonth.projectedBreakEvenDay
                  ? T(`بالوتيرة الحالية تُبلغ نقطة التعادل يوم ${b.thisMonth.projectedBreakEvenDay} من الشهر.`, `At the current pace, break-even on day ${b.thisMonth.projectedBreakEvenDay}.`)
                  : T('بالوتيرة الحالية لن تُبلغ نقطة التعادل هذا الشهر.', 'At the current pace, break-even will not be reached this month.')}
            </p>
          </div>
          </>
          )}
        </div>
      </div>
      <p className="text-[10px] text-[var(--clinic-secondary)]">
        {T(
          'التوقع حسابي: متوسط المقبوضات لكل يوم من أيام الأسبوع خلال آخر 12 أسبوعاً، مع نطاق تقريبي 80%. المصاريف بمعدلها اليومي في نفس الفترة.',
          'The forecast is arithmetic: average collections per weekday over the last 12 weeks, with an ~80% range. Expenses at their daily rate over the same period.'
        )}
      </p>
    </div>
  );
}

function Row({ k, v, strong }: { k: string; v: number; strong?: boolean }) {
  return (
    <div className={`flex justify-between ${strong ? 'font-black' : ''} text-[var(--clinic-ink)]`}>
      <dt className={strong ? '' : 'text-[var(--clinic-secondary)]'}>{k}</dt>
      <dd dir="ltr" className={v < 0 ? 'text-[var(--alert-critical)]' : ''}>{v < 0 ? signed(v) : fmt(v)}</dd>
    </div>
  );
}

function TwinTab({ isAr, inputs, asOf }: { isAr: boolean; inputs: ProfitInputs; asOf: string }) {
  const T = (ar: string, en: string) => (isAr ? ar : en);
  const base = useMemo(() => twinBaseline(inputs, asOf), [inputs, asOf]);
  const [levers, setLevers] = useState<TwinLevers>(NO_LEVERS);
  const r = useMemo(() => simulateTwin(base, levers), [base, levers]);
  const set = (k: keyof TwinLevers, v: number) => setLevers((l) => ({ ...l, [k]: v }));
  const sliders: Array<{ k: keyof TwinLevers; min: number; max: number; step: number; unit: string }> = [
    { k: 'pricePct', min: -30, max: 50, step: 1, unit: '%' },
    { k: 'visitsPct', min: -50, max: 100, step: 1, unit: '%' },
    { k: 'directCostPct', min: -50, max: 50, step: 1, unit: '%' },
    { k: 'commissionPts', min: -20, max: 20, step: 0.5, unit: T(' نقطة', ' pts') },
  ];
  const rows: Array<[string, keyof typeof r.baseline]> = [
    [T('زيارات مدفوعة / شهر', 'Paid visits / month'), 'visits'],
    [T('الإيراد', 'Revenue'), 'revenueIqd'],
    [T('الكلفة المباشرة', 'Direct costs'), 'directCostIqd'],
    [T('العمولات', 'Commissions'), 'commissionIqd'],
    [T('المساهمة', 'Contribution'), 'contributionIqd'],
    [T('التكاليف الثابتة', 'Fixed costs'), 'fixedIqd'],
    [T('صافي الربح الشهري', 'Monthly net profit'), 'netProfitIqd'],
  ];
  if (base.basedOnDays < MIN_HISTORY_DAYS) {
    return (
      <p className={`${card} text-[11px] text-[var(--clinic-secondary)]`}>
        {T(
          `يبني التوأم الرقمي نموذج العيادة من تاريخها الفعلي، ويحتاج ${MIN_HISTORY_DAYS} يوماً من البيانات على الأقل (المتوفر: ${base.basedOnDays}).`,
          `The Digital Twin models the clinic from its own history and needs at least ${MIN_HISTORY_DAYS} days of data (available: ${base.basedOnDays}).`
        )}
      </p>
    );
  }
  return (
    <div className="space-y-3">
      <p className="text-[11px] text-[var(--clinic-secondary)]">
        {T(
          `نموذج شهري للعيادة مبني من آخر ${base.basedOnDays} يوماً. حرّك المؤشرات لترى أثر القرار قبل اتخاذه.`,
          `A monthly model of the clinic built from the last ${base.basedOnDays} days. Move the levers to see a decision's effect before making it.`
        )}
      </p>
      <div className="grid gap-3 md:grid-cols-2">
        <div className={`${card} space-y-3`}>
          {sliders.map((s) => (
            <label key={s.k} className="block text-[11px]">
              <div className="flex justify-between font-bold text-[var(--clinic-ink)]">
                <span>{T(LEVER_LABEL[s.k][0], LEVER_LABEL[s.k][1])}</span>
                <span dir="ltr">{levers[s.k] > 0 ? '+' : ''}{levers[s.k]}{s.unit}</span>
              </div>
              <input type="range" className="w-full accent-[var(--clinic-accent)]" min={s.min} max={s.max} step={s.step} value={levers[s.k]} onChange={(e) => set(s.k, Number(e.target.value))} />
            </label>
          ))}
          <label className="block text-[11px]">
            <span className="font-bold text-[var(--clinic-ink)]">{T(LEVER_LABEL.fixedDeltaIqd[0], LEVER_LABEL.fixedDeltaIqd[1])} (IQD / {T('شهر', 'month')})</span>
            <input className={`${inputCls} mt-1`} dir="ltr" type="number" step={50000} value={levers.fixedDeltaIqd} onChange={(e) => set('fixedDeltaIqd', Number(e.target.value) || 0)} />
          </label>
          <button type="button" className="text-[11px] font-bold text-[var(--clinic-accent)]" onClick={() => setLevers(NO_LEVERS)}>{T('إعادة الضبط', 'Reset')}</button>
        </div>
        <div className={card}>
          <table className="w-full">
            <thead>
              <tr>
                <th className={th} />
                <th className={th}>{T('الآن', 'Now')}</th>
                <th className={th}>{T('السيناريو', 'Scenario')}</th>
              </tr>
            </thead>
            <tbody>
              {rows.map(([label, key]) => (
                <tr key={key} className={`border-t border-[var(--clinic-border)] ${key === 'netProfitIqd' ? 'font-black' : ''}`}>
                  <td className={td}>{label}</td>
                  <td className={td} dir="ltr">{key === 'visits' ? r.baseline.visits : fmt(r.baseline[key])}</td>
                  <td className={td} dir="ltr">{key === 'visits' ? r.scenario.visits : fmt(r.scenario[key])}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <div className={`mt-3 rounded-lg p-2 text-center text-sm font-black ${r.deltaIqd >= 0 ? 'bg-[var(--alert-success-soft)] text-[var(--alert-success)]' : 'bg-[var(--alert-danger-soft)] text-[var(--alert-critical)]'}`} dir="ltr">
            {signed(r.deltaIqd)} / {T('شهر', 'month')}
          </div>
          {r.drivers.length > 0 && (
            <ul className="mt-2 space-y-0.5 text-[11px]">
              {r.drivers.map((d) => (
                <li key={d.lever} className="flex justify-between text-[var(--clinic-ink)]">
                  <span className="text-[var(--clinic-secondary)]">{T(LEVER_LABEL[d.lever][0], LEVER_LABEL[d.lever][1])}</span>
                  <span dir="ltr" className={d.deltaIqd < 0 ? 'text-[var(--alert-critical)]' : 'text-[var(--alert-success)]'}>{signed(d.deltaIqd)}</span>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </div>
  );
}

function PricesTab(props: ProfitInsightsPanelProps) {
  const { isAr, services, canManage, upsertService } = props;
  const T = (ar: string, en: string) => (isAr ? ar : en);
  const blank = { id: '', name: '', kind: 'procedure' as InvoiceLineKind, priceIqd: '', directCostIqd: '', active: true };
  const [draft, setDraft] = useState(blank);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  const save = async () => {
    setBusy(true);
    setMsg(null);
    try {
      const r = await upsertService({
        id: draft.id || newId('svc'),
        name: draft.name,
        kind: draft.kind,
        priceIqd: Number(draft.priceIqd),
        directCostIqd: draft.directCostIqd === '' ? 0 : Number(draft.directCostIqd),
        active: draft.active,
      });
      if (r.ok) {
        setDraft(blank);
        setMsg({ ok: true, text: T('حُفظت الخدمة.', 'Service saved.') });
      } else setMsg({ ok: false, text: r.error || T('تعذر الحفظ.', 'Could not save.') });
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-3">
      <p className="text-[11px] text-[var(--clinic-secondary)]">
        {T(
          'الكلفة المباشرة تُنسخ إلى الفاتورة لحظة إصدارها، فتعديل القائمة لاحقاً لا يغيّر أرباح الفواتير السابقة. الاستقبال يرى الأسعار فقط، لا الكلفة.',
          'The direct cost is copied onto each invoice when it is issued, so later edits never change past profit. Reception sees prices only, never costs.'
        )}
      </p>
      {services.length > 0 && (
        <div className="overflow-auto rounded-lg border border-[var(--clinic-border)]">
          <table className="w-full">
            <thead className="bg-[var(--clinic-subtle)]">
              <tr>
                <th className={th}>{T('الخدمة', 'Service')}</th>
                <th className={th}>{T('النوع', 'Type')}</th>
                <th className={th}>{T('السعر', 'Price')}</th>
                <th className={th}>{T('الكلفة المباشرة', 'Direct cost')}</th>
                <th className={th}>{T('الهامش', 'Margin')}</th>
                <th className={th} />
              </tr>
            </thead>
            <tbody>
              {[...services]
                .sort((a, b) => Number(b.active) - Number(a.active) || a.name.localeCompare(b.name))
                .map((s) => {
                  const cost = s.directCostIqd ?? 0;
                  return (
                    <tr key={s.id} className={`border-t border-[var(--clinic-border)] ${s.active ? '' : 'opacity-50'}`}>
                      <td className={`${td} font-bold`}>{s.name}</td>
                      <td className={td}>{T(KIND_LABEL[s.kind][0], KIND_LABEL[s.kind][1])}</td>
                      <td className={td} dir="ltr">{fmt(s.priceIqd)}</td>
                      <td className={td} dir="ltr">{fmt(cost)}</td>
                      <td className={td} dir="ltr">{s.priceIqd > 0 ? `${Math.round(((s.priceIqd - cost) / s.priceIqd) * 100)}%` : '—'}</td>
                      <td className={td}>
                        {canManage && (
                          <button
                            type="button"
                            className="text-[10px] font-bold text-[var(--clinic-accent)]"
                            onClick={() => setDraft({ id: s.id, name: s.name, kind: s.kind, priceIqd: String(s.priceIqd), directCostIqd: String(cost), active: s.active })}
                          >
                            {T('تعديل', 'Edit')}
                          </button>
                        )}
                      </td>
                    </tr>
                  );
                })}
            </tbody>
          </table>
        </div>
      )}
      {canManage ? (
        <div className={`${card} grid gap-2 sm:grid-cols-6`}>
          <input className={`${inputCls} sm:col-span-2`} placeholder={T('اسم الخدمة', 'Service name')} maxLength={120} value={draft.name} onChange={(e) => setDraft({ ...draft, name: e.target.value })} />
          <select className={inputCls} value={draft.kind} onChange={(e) => setDraft({ ...draft, kind: e.target.value as InvoiceLineKind })}>
            {LINE_KINDS.map((k) => <option key={k} value={k}>{T(KIND_LABEL[k][0], KIND_LABEL[k][1])}</option>)}
          </select>
          <input className={inputCls} dir="ltr" type="number" min={0} step={250} placeholder={T('السعر', 'Price')} value={draft.priceIqd} onChange={(e) => setDraft({ ...draft, priceIqd: e.target.value })} />
          <input className={inputCls} dir="ltr" type="number" min={0} step={250} placeholder={T('الكلفة', 'Cost')} value={draft.directCostIqd} onChange={(e) => setDraft({ ...draft, directCostIqd: e.target.value })} />
          <button type="button" className={btnPrimary} disabled={busy || !draft.name.trim() || draft.priceIqd === ''} onClick={() => void save()}>
            {busy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : draft.id ? <Save className="h-3.5 w-3.5" /> : <Plus className="h-3.5 w-3.5" />}
            {draft.id ? T('حفظ', 'Save') : T('إضافة', 'Add')}
          </button>
          {draft.id && (
            <label className="flex items-center gap-1.5 text-[11px] text-[var(--clinic-ink)] sm:col-span-6">
              <input type="checkbox" checked={draft.active} onChange={(e) => setDraft({ ...draft, active: e.target.checked })} />
              {T('فعّالة (تظهر في الفواتير الجديدة)', 'Active (offered on new invoices)')}
              <button type="button" className="ms-3 text-[10px] font-bold text-[var(--clinic-secondary)]" onClick={() => setDraft(blank)}>{T('إلغاء التعديل', 'Cancel edit')}</button>
            </label>
          )}
        </div>
      ) : (
        <p className="text-[11px] text-[var(--clinic-secondary)]">{T('تعديل الأسعار للطبيب أو المدير فقط.', 'Only doctors or administrators can edit prices.')}</p>
      )}
      {msg && <p className={`text-[11px] font-bold ${msg.ok ? 'text-[var(--alert-success)]' : 'text-[var(--alert-critical)]'}`}>{msg.text}</p>}
    </div>
  );
}
