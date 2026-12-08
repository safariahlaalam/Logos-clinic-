'use client';

import React, { useEffect, useMemo, useState } from 'react';
import {
  TrendingUp,
  TrendingDown,
  Wallet,
  Users,
  PlusCircle,
  Trash2,
  Download,
  CheckCircle2,
  Clock,
  Receipt,
  BarChart3,
  BadgeDollarSign,
} from 'lucide-react';
import { ClinicExpenseRecord, type UiLanguage } from '@/types/logos';
import {
  receivables,
  invoicedTotal,
  type ClinicInvoice,
  type ClinicPayment,
} from '@/lib/finance/billing';
import { METHOD_LABEL } from '@/components/finance/BillingPanel';
import { Meter, PageHeader, SegmentedTabs, StatCard, StatGrid } from '@/components/ui/primitives';
import { BarList, ColumnChart } from '@/components/ui/charts';

export interface StaffMemberPayroll {
  id: string;
  name: string;
  role: 'secretary' | 'nurse' | 'lab_tech' | 'support';
  roleLabelAr: string;
  baseSalary: number;
  bonusOrDeduction: number;
  paymentStatus: 'paid' | 'pending';
  lastPaidDate?: string;
}

export interface ClinicFinanceDashboardProps {
  /** Issued and voided invoices from the clinic document. */
  invoices: ClinicInvoice[];
  /** Payments and refunds. Revenue is what was actually collected, by payment date. */
  payments: ClinicPayment[];
  /** Completed visits that have no invoice yet (shown as a reminder, never counted as revenue). */
  unbilledCount?: number;
  expenses: ClinicExpenseRecord[];
  onAddExpense: (expense: Omit<ClinicExpenseRecord, 'id'>) => void;
  onDeleteExpense: (expenseId: string) => void;
  /** Staff payroll records (owned by the caller, e.g. the clinic server). */
  staff: StaffMemberPayroll[];
  /** Create (no id) or update (with id) a staff payroll record. */
  onUpsertStaff: (record: Omit<StaffMemberPayroll, 'id'> & { id?: string }) => void;
  onDeleteStaff: (staffId: string) => void;
  /** When false, the dashboard is read-only (view_finances without manage_finances). */
  canManage?: boolean;
  currency?: 'IQD' | 'USD';
  /** Interface language; Arabic by default. */
  language?: UiLanguage;
}

const ROLE_LABELS: Record<StaffMemberPayroll['role'], [string, string]> = {
  secretary: ['سكرتير / استقبال', 'Secretary / reception'],
  nurse: ['ممرض / مساعد طبيب', 'Nurse / doctor assistant'],
  lab_tech: ['فني مختبر / أشعة', 'Lab / radiology technician'],
  support: ['خدمات وإدارة', 'Support and administration'],
};

const EXPENSE_CATEGORY_LABELS: Record<ClinicExpenseRecord['category'], [string, string]> = {
  rent: ['إيجار العيادة', 'Clinic rent'],
  salaries: ['أجور ورواتب الموظفين', 'Staff wages and salaries'],
  consumables: ['مستهلكات طبية', 'Medical consumables'],
  devices: ['أجهزة وصيانة', 'Devices and maintenance'],
  utilities: ['كهرباء وإنترنت وخدمات', 'Electricity, internet and utilities'],
  other: ['مصاريف أخرى', 'Other expenses'],
};

export default function ClinicFinanceDashboard({
  invoices,
  payments,
  unbilledCount = 0,
  expenses,
  onAddExpense,
  onDeleteExpense,
  staff: staffList,
  onUpsertStaff,
  onDeleteStaff,
  canManage = true,
  currency = 'IQD',
  language = 'ar',
}: ClinicFinanceDashboardProps) {
  const isAr = language !== 'en';
  const T = (ar: string, en: string) => (isAr ? ar : en);
  const roleLabel = (role: StaffMemberPayroll['role']) => ROLE_LABELS[role][isAr ? 0 : 1];
  const categoryLabel = (c: ClinicExpenseRecord['category']) => EXPENSE_CATEGORY_LABELS[c]?.[isAr ? 0 : 1] ?? c;
  const [activeSubView, setActiveSubView] = useState<
    'overview' | 'payroll' | 'expenses' | 'ledger'
  >('overview');

  // Staff & Secretary Payroll form state
  const [staffName, setStaffName] = useState('');
  const [staffRole, setStaffRole] = useState<StaffMemberPayroll['role']>('secretary');
  const [staffSalary, setStaffSalary] = useState('');
  const [staffBonus, setStaffBonus] = useState('0');

  // Expense Form State
  const [expTitle, setExpTitle] = useState('');
  const [expCategory, setExpCategory] =
    useState<ClinicExpenseRecord['category']>('consumables');
  const [expAmount, setExpAmount] = useState('');
  const [expDate, setExpDate] = useState('');

  useEffect(() => {
    setExpDate(new Date().toISOString().slice(0, 10));
  }, []);

  const formatMoney = (val: number) => {
    const rounded = Math.round(val);
    return currency === 'IQD'
      ? `${rounded.toLocaleString('en-US')} ${isAr ? 'د.ع' : 'IQD'}`
      : `$${rounded.toLocaleString('en-US')}`;
  };

  // Financial Aggregations
  // Revenue is cash actually collected (payments minus refunds) on the payment
  // date. Booking fees and invoices are not revenue until someone pays.
  const analytics = useMemo(() => {
    const invoiceById = new Map(invoices.map((i) => [i.id, i]));
    const allIncomes = [...payments]
      .sort((a, b) => (b.date + b.recordedAt).localeCompare(a.date + a.recordedAt))
      .map((p) => {
        const inv = invoiceById.get(p.invoiceId);
        const method = METHOD_LABEL[p.method]?.[isAr ? 0 : 1] ?? p.method;
        return {
          id: p.id,
          date: p.date,
          patientName: inv?.patientName ?? '—',
          detail: `${p.number} • ${inv?.number ?? ''} • ${method}${p.kind === 'refund' ? (isAr ? ' • استرداد' : ' • Refund') : ''}`,
          amount: p.kind === 'refund' ? -p.amountIqd : p.amountIqd,
        };
      });
    const paymentCount = payments.filter((p) => p.kind === 'payment').length;
    const totalRevenue = allIncomes.reduce((acc, r) => acc + r.amount, 0);

    const today = new Date().toISOString().slice(0, 10);
    const openBalances = receivables(invoices, payments, today);
    const monthStart = `${today.slice(0, 7)}-01`;
    const invoicedThisMonth = invoicedTotal(invoices, monthStart, today);

    const operatingExpensesTotal = expenses.reduce(
      (acc, e) => acc + (Number(e.amount) || 0),
      0
    );

    const totalPayrollCommitment = staffList.reduce(
      (acc, s) => acc + (Number(s.baseSalary) || 0) + (Number(s.bonusOrDeduction) || 0),
      0
    );

    const paidPayrollTotal = staffList
      .filter((s) => s.paymentStatus === 'paid')
      .reduce(
        (acc, s) =>
          acc + (Number(s.baseSalary) || 0) + (Number(s.bonusOrDeduction) || 0),
        0
      );

    // Avoid double counting if salaries were also logged as expenses
    const hasSalaryExpenseEntries = expenses.some((e) => e.category === 'salaries');
    const combinedExpenses = hasSalaryExpenseEntries
      ? operatingExpensesTotal
      : operatingExpensesTotal + paidPayrollTotal;

    const netProfit = totalRevenue - combinedExpenses;
    const profitMargin =
      totalRevenue > 0 ? Math.round((netProfit / totalRevenue) * 100) : 0;

    // Build 6-bucket Monthly Chart Series
    const monthBuckets = new Map<
      string,
      { label: string; revenue: number; expenses: number }
    >();
    const now = new Date();
    for (let i = 5; i >= 0; i--) {
      const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
      const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
      const label = d.toLocaleDateString(isAr ? 'ar-IQ' : 'en-GB', { month: 'short' });
      monthBuckets.set(key, { label, revenue: 0, expenses: 0 });
    }

    allIncomes.forEach((inc) => {
      const key = inc.date.slice(0, 7);
      const bucket = monthBuckets.get(key);
      if (bucket) bucket.revenue += inc.amount;
    });

    expenses.forEach((exp) => {
      const key = (exp.date || '').slice(0, 7);
      const bucket = monthBuckets.get(key);
      if (bucket) bucket.expenses += Number(exp.amount) || 0;
    });

    // Add current month paid payroll to current month bar if not already in expenses
    const currentMonthKey = `${now.getFullYear()}-${String(
      now.getMonth() + 1
    ).padStart(2, '0')}`;
    const currentBucket = monthBuckets.get(currentMonthKey);
    if (currentBucket && !hasSalaryExpenseEntries) {
      currentBucket.expenses += paidPayrollTotal;
    }

    const chartSeries = Array.from(monthBuckets.values());

    return {
      allIncomes,
      paymentCount,
      openBalances,
      invoicedThisMonth,
      totalRevenue,
      operatingExpensesTotal,
      totalPayrollCommitment,
      paidPayrollTotal,
      combinedExpenses,
      netProfit,
      profitMargin,
      chartSeries,
    };
  }, [invoices, payments, expenses, staffList, isAr]);

  const handleAddStaff = (e: React.FormEvent) => {
    e.preventDefault();
    if (!canManage || !staffName.trim() || staffSalary.trim() === '') return;
    onUpsertStaff({
      name: staffName.trim(),
      role: staffRole,
      roleLabelAr: ROLE_LABELS[staffRole][0],
      baseSalary: Math.max(0, Number(staffSalary) || 0),
      bonusOrDeduction: Number(staffBonus) || 0,
      paymentStatus: 'pending',
    });
    setStaffName('');
    setStaffSalary('');
    setStaffBonus('0');
  };

  const handlePayStaffSalary = (member: StaffMemberPayroll) => {
    const netAmount =
      (Number(member.baseSalary) || 0) + (Number(member.bonusOrDeduction) || 0);
    if (!canManage) return;
    const today = new Date().toISOString().slice(0, 10);

    onUpsertStaff({ ...member, paymentStatus: 'paid', lastPaidDate: today });

    onAddExpense({
      title: isAr ? `راتب: ${member.name} (${member.roleLabelAr})` : `Salary: ${member.name} (${roleLabel(member.role)})`,
      category: 'salaries',
      amount: netAmount,
      date: today,
    });
  };

  const handleResetMonthlyPayroll = () => {
    if (!canManage) return;
    staffList
      .filter((s) => s.paymentStatus !== 'pending')
      .forEach((s) => onUpsertStaff({ ...s, paymentStatus: 'pending' }));
  };

  const handleCreateExpense = (e: React.FormEvent) => {
    e.preventDefault();
    const amountNum = Number(expAmount);
    if (!canManage || !expTitle.trim() || !amountNum || amountNum <= 0) return;

    onAddExpense({
      title: expTitle.trim(),
      category: expCategory,
      amount: amountNum,
      date: expDate || new Date().toISOString().slice(0, 10),
    });

    setExpTitle('');
    setExpAmount('');
  };

  const handleExportCsv = () => {
    const rows = [
      ['Type', 'Title / Patient', 'Category', 'Amount', 'Date'],
      ...analytics.allIncomes.map((i) => [
        'Income',
        i.patientName,
        i.detail,
        String(i.amount),
        i.date,
      ]),
      ...expenses.map((e) => [
        'Expense',
        e.title,
        categoryLabel(e.category),
        String(-Math.abs(e.amount)),
        e.date,
      ]),
    ];

    const csvContent =
      '\uFEFF' + rows.map((r) => r.map((c) => `"${c}"`).join(',')).join('\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `LOGOS-Finance-${new Date().toISOString().slice(0, 10)}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  };

  const expenseByCategory = (Object.keys(EXPENSE_CATEGORY_LABELS) as ClinicExpenseRecord['category'][])
    .map((catKey) => ({
      key: catKey,
      label: categoryLabel(catKey),
      value: expenses.filter((e) => e.category === catKey).reduce((sum, e) => sum + (Number(e.amount) || 0), 0),
    }))
    .sort((a, b) => b.value - a.value);

  return (
    <div className="space-y-4" dir={isAr ? 'rtl' : 'ltr'}>
      <PageHeader
        icon={BarChart3}
        title={T('السجل المالي وتحليل أداء العيادة وأجور الطاقم', 'Clinic finances, performance and staff pay')}
        subtitle={T('متابعة الإيرادات، المصاريف التشغيلية، رواتب السكرتير والموظفين، وصافي الربح', 'Revenue, operating expenses, staff and secretary salaries, and net profit')}
        actions={
          <button
            type="button"
            onClick={handleExportCsv}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--clinic-border)] bg-[var(--clinic-subtle)] px-3.5 py-2 text-xs font-bold text-[var(--clinic-ink)] transition hover:border-[var(--clinic-accent)]"
          >
            <Download className="h-4 w-4 text-[var(--clinic-accent)]" />
            <span>{T('تصدير التقرير المالي (Excel / CSV)', 'Export financial report (Excel / CSV)')}</span>
          </button>
        }
      />

      <StatGrid cols={4}>
        <StatCard
          label={T('إجمالي الإيرادات', 'Total revenue')}
          icon={TrendingUp}
          value={formatMoney(analytics.totalRevenue)}
          hint={T(`مقبوضات فعلية من ${analytics.paymentCount} دفعة (بعد الاستردادات)`, `Collected from ${analytics.paymentCount} payment(s), after refunds`)}
        />
        <StatCard
          label={T('المصاريف والرواتب', 'Expenses and salaries')}
          icon={TrendingDown}
          value={formatMoney(analytics.combinedExpenses)}
          hint={T(`تشمل رواتب مصروفة: ${formatMoney(analytics.paidPayrollTotal)}`, `Includes salaries paid: ${formatMoney(analytics.paidPayrollTotal)}`)}
        />
        <StatCard
          label={T('صافي الربح', 'Net profit')}
          icon={Wallet}
          value={formatMoney(analytics.netProfit)}
          tone={analytics.netProfit >= 0 ? 'good' : 'bad'}
          hint={T(`هامش الربح الصافي: ${analytics.profitMargin}%`, `Net margin: ${analytics.profitMargin}%`)}
        />
        <StatCard
          label={T('التزام الرواتب الشهري', 'Monthly payroll commitment')}
          icon={Users}
          value={formatMoney(analytics.totalPayrollCommitment)}
          hint={T(`عدد الموظفين والسكرتارية: ${staffList.length}`, `Staff and secretaries: ${staffList.length}`)}
        />
      </StatGrid>

      {/* Receivables strip: money owed and work not yet billed (not revenue). */}
      <StatGrid cols={3}>
        <StatCard
          label={T('مستحقات على المرضى', 'Owed by patients')}
          icon={Clock}
          value={formatMoney(analytics.openBalances.totalIqd)}
          tone={analytics.openBalances.buckets['61-90'] + analytics.openBalances.buckets['90+'] > 0 ? 'warning' : 'neutral'}
          hint={T(
            `${analytics.openBalances.rows.length} فاتورة غير مسددة • أكثر من 60 يوماً: ${formatMoney(analytics.openBalances.buckets['61-90'] + analytics.openBalances.buckets['90+'])}`,
            `${analytics.openBalances.rows.length} unpaid invoice(s) • over 60 days: ${formatMoney(analytics.openBalances.buckets['61-90'] + analytics.openBalances.buckets['90+'])}`
          )}
        />
        <StatCard
          label={T('فواتير هذا الشهر', 'Invoiced this month')}
          icon={Receipt}
          value={formatMoney(analytics.invoicedThisMonth)}
          hint={T('قيمة الفواتير الصادرة، لا تُحسب إيراداً حتى تُدفع', 'Value of invoices issued; not revenue until paid')}
        />
        <StatCard
          label={T('زيارات بلا فاتورة', 'Visits not billed')}
          icon={CheckCircle2}
          value={unbilledCount}
          tone={unbilledCount > 0 ? 'warning' : 'good'}
          hint={unbilledCount > 0 ? T('افتح قسم الفواتير والمدفوعات لإصدارها', 'Open Billing & payments to invoice them') : T('كل الزيارات المكتملة مفوترة', 'Every completed visit is invoiced')}
        />
      </StatGrid>

      <SegmentedTabs
        ariaLabel={T('أقسام السجل المالي', 'Finance sections')}
        value={activeSubView}
        onChange={setActiveSubView}
        items={[
          { id: 'overview', label: T('الرسوم البيانية وأداء العيادة', 'Charts and performance'), icon: BarChart3 },
          { id: 'payroll', label: T('أجور الموظفين والسكرتير', 'Staff pay'), icon: Users, badge: staffList.length },
          { id: 'expenses', label: T('المصاريف التشغيلية', 'Operating expenses'), icon: Receipt, badge: expenses.length },
          { id: 'ledger', label: T('سجل المقبوضات', 'Receipts ledger'), icon: BadgeDollarSign, badge: analytics.allIncomes.length },
        ]}
      />

      {activeSubView === 'overview' && (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
          <div className="logos-card p-5 lg:col-span-8">
            <h3 className="text-sm font-extrabold text-[var(--clinic-ink)]">{T('مقارنة الإيرادات والمصاريف (آخر 6 أشهر)', 'Revenue vs expenses (last 6 months)')}</h3>
            <p className="mb-3 text-xs text-[var(--clinic-secondary)]">{T('المقبوضات الفعلية مقابل المصاريف والرواتب المصروفة، بالدينار العراقي', 'Money collected against expenses and salaries paid, in Iraqi dinars')}</p>
            <ColumnChart
              isAr={isAr}
              ariaLabel={T('مقارنة الإيرادات والمصاريف الشهرية', 'Monthly revenue vs expenses')}
              categoryHeader={T('الشهر', 'Month')}
              categories={analytics.chartSeries.map((b) => b.label)}
              series={[
                { key: 'revenue', label: T('الإيرادات', 'Revenue'), values: analytics.chartSeries.map((b) => b.revenue) },
                { key: 'expenses', label: T('المصاريف والرواتب', 'Expenses and salaries'), values: analytics.chartSeries.map((b) => b.expenses) },
              ]}
              highlightIndex={analytics.chartSeries.length - 1}
              format={formatMoney}
            />
          </div>

          <div className="logos-card space-y-4 p-5 lg:col-span-4">
            <h3 className="text-sm font-extrabold text-[var(--clinic-ink)]">{T('توزيع النسب المالية', 'Financial ratios')}</h3>
            <Meter label={T('نسبة صافي الربح', 'Net profit margin')} valueText={`${analytics.profitMargin}%`} percent={analytics.profitMargin} invert />
            <div>
              <h4 className="mb-2 text-[11px] font-bold text-[var(--clinic-secondary)]">{T('المصاريف حسب الفئة', 'Expenses by category')}</h4>
              {expenseByCategory.some((c) => c.value > 0) ? (
                <BarList ariaLabel={T('المصاريف حسب الفئة', 'Expenses by category')} format={formatMoney} rows={expenseByCategory} />
              ) : (
                <p className="text-[11px] text-[var(--clinic-muted)]">{T('لا توجد مصاريف مسجلة بعد.', 'No expenses recorded yet.')}</p>
              )}
            </div>
          </div>
        </div>
      )}

      {/* VIEW 2: Staff & Secretary Payroll Management */}
      {activeSubView === 'payroll' && (
        <div className="space-y-4">
          {canManage && (
          <form
            onSubmit={handleAddStaff}
            className="rounded-2xl border border-clinic-border bg-clinic-card p-5 shadow-clinical"
          >
            <div className="mb-3 flex items-center justify-between">
              <div className="flex items-center gap-2 text-sm font-bold text-clinic-ink">
                <PlusCircle className="h-4 w-4 text-[var(--clinic-accent)]" />
                <span>{T('إضافة موظف أو سكرتير لكشف الرواتب', 'Add a staff member to the payroll')}</span>
              </div>
              <button
                type="button"
                onClick={handleResetMonthlyPayroll}
                className="text-xs font-semibold text-[var(--clinic-accent)] hover:underline"
              >
                {T('بدء دورة رواتب شهر جديد', 'Start a new monthly payroll cycle')}
              </button>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
              <input
                type="text"
                required
                value={staffName}
                onChange={(e) => setStaffName(e.target.value)}
                placeholder={T('اسم السكرتير أو الموظف', 'Staff member name')}
                className="logos-input"
              />
              <select
                value={staffRole}
                onChange={(e) =>
                  setStaffRole(e.target.value as StaffMemberPayroll['role'])
                }
                className="logos-input"
              >
                {(Object.keys(ROLE_LABELS) as StaffMemberPayroll['role'][]).map((k) => (
                  <option key={k} value={k}>
                    {roleLabel(k)}
                  </option>
                ))}
              </select>
              <input
                type="number"
                min={0}
                required
                value={staffSalary}
                onChange={(e) => setStaffSalary(e.target.value)}
                placeholder={T('الراتب الأساسي', 'Base salary')}
                className="logos-input"
              />
              <input
                type="number"
                value={staffBonus}
                onChange={(e) => setStaffBonus(e.target.value)}
                placeholder={T('مكافأة (+) أو استقطاع (-)', 'Bonus (+) or deduction (-)')}
                className="logos-input"
              />
              <button
                type="submit"
                className="rounded-xl bg-teal-600 px-4 py-2 text-xs font-bold text-white transition hover:bg-teal-700"
              >
                {T('إضافة للكشف', 'Add to payroll')}
              </button>
            </div>
          </form>
          )}

          <div className="overflow-hidden rounded-2xl border border-clinic-border bg-clinic-card p-5 shadow-clinical">
            <div className="overflow-x-auto">
              <table className="w-full text-start text-xs">
                <thead>
                  <tr className="border-b border-clinic-border text-clinic-secondary">
                    <th className="py-2.5 ps-2 text-start">{T('الموظف / السكرتير', 'Staff member')}</th>
                    <th className="py-2.5 text-start">{T('الصفة الوظيفية', 'Role')}</th>
                    <th className="py-2.5 text-start">{T('الراتب الأساسي', 'Base salary')}</th>
                    <th className="py-2.5 text-start">{T('المكافآت/الاستقطاع', 'Bonus / deduction')}</th>
                    <th className="py-2.5 text-start">{T('الصافي المستحق', 'Net due')}</th>
                    <th className="py-2.5 text-start">{T('الحالة', 'Status')}</th>
                    <th className="py-2.5 pe-2 text-end">{T('إجراءات الصرف', 'Actions')}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-clinic-border">
                  {staffList.map((member) => {
                    const net =
                      (Number(member.baseSalary) || 0) +
                      (Number(member.bonusOrDeduction) || 0);
                    return (
                      <tr key={member.id} className="hover:bg-clinic-subtle/50">
                        <td className="py-3 ps-2 font-bold text-clinic-ink">
                          {member.name}
                        </td>
                        <td className="py-3 text-clinic-secondary">
                          {member.role in ROLE_LABELS ? roleLabel(member.role) : member.roleLabelAr}
                        </td>
                        <td className="py-3 font-semibold">
                          {formatMoney(member.baseSalary)}
                        </td>
                        <td className="py-3 font-semibold">
                          {formatMoney(member.bonusOrDeduction)}
                        </td>
                        <td className="py-3 font-extrabold text-[var(--clinic-accent)]">
                          {formatMoney(net)}
                        </td>
                        <td className="py-3">
                          {member.paymentStatus === 'paid' ? (
                            <span className="inline-flex items-center gap-1 rounded-full bg-[var(--alert-success-soft)] px-2.5 py-0.5 text-[11px] font-bold text-[var(--alert-success)]">
                              <CheckCircle2 className="h-3 w-3" />
                              <span>{T('مدفوع', 'Paid')} (<span dir="ltr">{member.lastPaidDate}</span>)</span>
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 rounded-full bg-[var(--alert-warning-soft)] px-2.5 py-0.5 text-[11px] font-bold text-[var(--alert-warning)]">
                              <Clock className="h-3 w-3" />
                              <span>{T('بانتظار الصرف', 'Awaiting payment')}</span>
                            </span>
                          )}
                        </td>
                        <td className="py-3 pe-2">
                          {canManage && (
                          <div className="flex items-center justify-end gap-2">
                            {member.paymentStatus !== 'paid' && (
                              <button
                                type="button"
                                onClick={() => handlePayStaffSalary(member)}
                                className="rounded-lg bg-emerald-600 px-3 py-1.5 text-[11px] font-bold text-white transition hover:bg-emerald-700"
                              >
                                {T('صرف الراتب الآن', 'Pay salary now')}
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => onDeleteStaff(member.id)}
                              className="rounded-lg border border-clinic-border p-1.5 text-[var(--alert-critical)] hover:bg-[var(--alert-danger-soft)]"
                              title={T('حذف من الكشف', 'Remove from payroll')}
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* VIEW 3: Operating Expenses */}
      {activeSubView === 'expenses' && (
        <div className="space-y-4">
          {canManage && (
          <form
            onSubmit={handleCreateExpense}
            className="rounded-2xl border border-clinic-border bg-clinic-card p-5 shadow-clinical"
          >
            <div className="mb-3 text-sm font-bold text-clinic-ink">
              {T('تسجيل مصروف تشغيلي جديد', 'Record a new operating expense')}
            </div>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
              <input
                type="text"
                required
                value={expTitle}
                onChange={(e) => setExpTitle(e.target.value)}
                placeholder={T('بيان المصروف (مثلاً: مستهلكات، إيجار...)', 'Description (e.g. consumables, rent...)')}
                className="logos-input"
              />
              <select
                value={expCategory}
                onChange={(e) =>
                  setExpCategory(e.target.value as ClinicExpenseRecord['category'])
                }
                className="logos-input"
              >
                {(Object.keys(EXPENSE_CATEGORY_LABELS) as ClinicExpenseRecord['category'][]).map((k) => (
                  <option key={k} value={k}>
                    {categoryLabel(k)}
                  </option>
                ))}
              </select>
              <input
                type="number"
                min={1}
                required
                value={expAmount}
                onChange={(e) => setExpAmount(e.target.value)}
                placeholder={T('المبلغ', 'Amount')}
                className="logos-input"
              />
              <input
                type="date"
                value={expDate}
                onChange={(e) => setExpDate(e.target.value)}
                className="logos-input"
              />
              <button
                type="submit"
                className="rounded-xl bg-teal-600 px-4 py-2 text-xs font-bold text-white transition hover:bg-teal-700"
              >
                {T('إضافة المصروف', 'Add expense')}
              </button>
            </div>
          </form>
          )}

          <div className="rounded-2xl border border-clinic-border bg-clinic-card p-5 shadow-clinical">
            {expenses.length === 0 ? (
              <p className="py-6 text-center text-xs text-clinic-muted">
                {T('لا توجد مصاريف مسجلة حتى الآن.', 'No expenses recorded yet.')}
              </p>
            ) : (
              <div className="divide-y divide-clinic-border">
                {expenses.map((exp) => (
                  <div
                    key={exp.id}
                    className="flex items-center justify-between gap-3 py-3 text-xs"
                  >
                    <div>
                      <div className="font-bold text-clinic-ink">{exp.title}</div>
                      <div className="text-[11px] text-clinic-secondary">
                        {categoryLabel(exp.category)} • <span dir="ltr">{exp.date}</span>
                      </div>
                    </div>
                    <div className="flex items-center gap-3">
                      <span className="font-extrabold text-[var(--alert-critical)]">
                        <span dir="ltr">-{formatMoney(exp.amount)}</span>
                      </span>
                      {canManage && (
                      <button
                        type="button"
                        onClick={() => onDeleteExpense(exp.id)}
                        className="rounded-lg p-1.5 text-clinic-muted hover:bg-[var(--alert-danger-soft)] hover:text-[var(--alert-critical)]"
                        title={T('حذف المصروف', 'Delete expense')}
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* VIEW 4: Income Ledger */}
      {activeSubView === 'ledger' && (
        <div className="rounded-2xl border border-clinic-border bg-clinic-card p-5 shadow-clinical">
          <h3 className="mb-3 text-sm font-bold text-clinic-ink">
            {T('سجل المقبوضات والاستردادات', 'Payments and refunds')} ({analytics.allIncomes.length})
          </h3>
          {analytics.allIncomes.length === 0 ? (
            <p className="py-6 text-center text-xs text-clinic-muted">
              {T('لا توجد مقبوضات مسجلة بعد — تظهر هنا عند تسجيل دفعة على فاتورة.', 'No payments yet. They appear here when a payment is recorded on an invoice.')}
            </p>
          ) : (
            <div className="divide-y divide-clinic-border">
              {analytics.allIncomes.map((inc) => (
                <div
                  key={inc.id}
                  className="flex items-center justify-between gap-3 py-3 text-xs"
                >
                  <div>
                    <div className="font-bold text-clinic-ink">
                      {inc.patientName}
                    </div>
                    <div className="text-[11px] text-clinic-secondary">
                      {inc.detail} • <span dir="ltr">{inc.date}</span>
                    </div>
                  </div>
                  <span className={`font-extrabold ${inc.amount < 0 ? 'text-[var(--alert-critical)]' : 'text-[var(--alert-success)]'}`}>
                    <span dir="ltr">{inc.amount < 0 ? '−' : '+'}{formatMoney(Math.abs(inc.amount))}</span>
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
