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
import { ClinicExpenseRecord } from '@/types/logos';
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
}

const ROLE_LABELS: Record<StaffMemberPayroll['role'], string> = {
  secretary: 'سكرتير / استقبال',
  nurse: 'ممرض / مساعد طبيب',
  lab_tech: 'فني مختبر / أشعة',
  support: 'خدمات وإدارة',
};

const EXPENSE_CATEGORY_LABELS: Record<ClinicExpenseRecord['category'], string> = {
  rent: 'إيجار العيادة',
  salaries: 'أجور ورواتب الموظفين',
  consumables: 'مستهلكات طبية',
  devices: 'أجهزة وصيانة',
  utilities: 'كهرباء وإنترنت وخدمات',
  other: 'مصاريف أخرى',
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
}: ClinicFinanceDashboardProps) {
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
      ? `${rounded.toLocaleString('en-US')} د.ع`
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
        const method = METHOD_LABEL[p.method]?.[0] ?? p.method;
        return {
          id: p.id,
          date: p.date,
          patientName: inv?.patientName ?? '—',
          detail: `${p.number} • ${inv?.number ?? ''} • ${method}${p.kind === 'refund' ? ' • استرداد' : ''}`,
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
      const label = d.toLocaleDateString('ar-IQ', { month: 'short' });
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
  }, [invoices, payments, expenses, staffList]);

  const handleAddStaff = (e: React.FormEvent) => {
    e.preventDefault();
    if (!canManage || !staffName.trim() || staffSalary.trim() === '') return;
    onUpsertStaff({
      name: staffName.trim(),
      role: staffRole,
      roleLabelAr: ROLE_LABELS[staffRole],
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
      title: `راتب: ${member.name} (${member.roleLabelAr})`,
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
        EXPENSE_CATEGORY_LABELS[e.category],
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
      label: EXPENSE_CATEGORY_LABELS[catKey],
      value: expenses.filter((e) => e.category === catKey).reduce((sum, e) => sum + (Number(e.amount) || 0), 0),
    }))
    .sort((a, b) => b.value - a.value);

  return (
    <div className="space-y-4">
      <PageHeader
        icon={BarChart3}
        title="السجل المالي وتحليل أداء العيادة وأجور الطاقم"
        subtitle="متابعة الإيرادات، المصاريف التشغيلية، رواتب السكرتير والموظفين، وصافي الربح"
        actions={
          <button
            type="button"
            onClick={handleExportCsv}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--clinic-border)] bg-[var(--clinic-subtle)] px-3.5 py-2 text-xs font-bold text-[var(--clinic-ink)] transition hover:border-[var(--clinic-accent)]"
          >
            <Download className="h-4 w-4 text-[var(--clinic-accent)]" />
            <span>تصدير التقرير المالي (Excel / CSV)</span>
          </button>
        }
      />

      <StatGrid cols={4}>
        <StatCard
          label="إجمالي الإيرادات"
          icon={TrendingUp}
          value={formatMoney(analytics.totalRevenue)}
          hint={`مقبوضات فعلية من ${analytics.paymentCount} دفعة (بعد الاستردادات)`}
        />
        <StatCard
          label="المصاريف والرواتب"
          icon={TrendingDown}
          value={formatMoney(analytics.combinedExpenses)}
          hint={`تشمل رواتب مصروفة: ${formatMoney(analytics.paidPayrollTotal)}`}
        />
        <StatCard
          label="صافي الربح"
          icon={Wallet}
          value={formatMoney(analytics.netProfit)}
          tone={analytics.netProfit >= 0 ? 'good' : 'bad'}
          hint={`هامش الربح الصافي: ${analytics.profitMargin}%`}
        />
        <StatCard
          label="التزام الرواتب الشهري"
          icon={Users}
          value={formatMoney(analytics.totalPayrollCommitment)}
          hint={`عدد الموظفين والسكرتارية: ${staffList.length}`}
        />
      </StatGrid>

      {/* Receivables strip: money owed and work not yet billed (not revenue). */}
      <StatGrid cols={3}>
        <StatCard
          label="مستحقات على المرضى"
          icon={Clock}
          value={formatMoney(analytics.openBalances.totalIqd)}
          tone={analytics.openBalances.buckets['61-90'] + analytics.openBalances.buckets['90+'] > 0 ? 'warning' : 'neutral'}
          hint={`${analytics.openBalances.rows.length} فاتورة غير مسددة • أكثر من 60 يوماً: ${formatMoney(analytics.openBalances.buckets['61-90'] + analytics.openBalances.buckets['90+'])}`}
        />
        <StatCard
          label="فواتير هذا الشهر"
          icon={Receipt}
          value={formatMoney(analytics.invoicedThisMonth)}
          hint="قيمة الفواتير الصادرة، لا تُحسب إيراداً حتى تُدفع"
        />
        <StatCard
          label="زيارات بلا فاتورة"
          icon={CheckCircle2}
          value={unbilledCount}
          tone={unbilledCount > 0 ? 'warning' : 'good'}
          hint={unbilledCount > 0 ? 'افتح قسم الفواتير والمدفوعات لإصدارها' : 'كل الزيارات المكتملة مفوترة'}
        />
      </StatGrid>

      <SegmentedTabs
        ariaLabel="أقسام السجل المالي"
        value={activeSubView}
        onChange={setActiveSubView}
        items={[
          { id: 'overview', label: 'الرسوم البيانية وأداء العيادة', icon: BarChart3 },
          { id: 'payroll', label: 'أجور الموظفين والسكرتير', icon: Users, badge: staffList.length },
          { id: 'expenses', label: 'المصاريف التشغيلية', icon: Receipt, badge: expenses.length },
          { id: 'ledger', label: 'سجل المقبوضات', icon: BadgeDollarSign, badge: analytics.allIncomes.length },
        ]}
      />

      {activeSubView === 'overview' && (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
          <div className="logos-card p-5 lg:col-span-8">
            <h3 className="text-sm font-extrabold text-[var(--clinic-ink)]">مقارنة الإيرادات والمصاريف (آخر 6 أشهر)</h3>
            <p className="mb-3 text-xs text-[var(--clinic-secondary)]">المقبوضات الفعلية مقابل المصاريف والرواتب المصروفة، بالدينار العراقي</p>
            <ColumnChart
              isAr
              ariaLabel="مقارنة الإيرادات والمصاريف الشهرية"
              categoryHeader="الشهر"
              categories={analytics.chartSeries.map((b) => b.label)}
              series={[
                { key: 'revenue', label: 'الإيرادات', values: analytics.chartSeries.map((b) => b.revenue) },
                { key: 'expenses', label: 'المصاريف والرواتب', values: analytics.chartSeries.map((b) => b.expenses) },
              ]}
              highlightIndex={analytics.chartSeries.length - 1}
              format={formatMoney}
            />
          </div>

          <div className="logos-card space-y-4 p-5 lg:col-span-4">
            <h3 className="text-sm font-extrabold text-[var(--clinic-ink)]">توزيع النسب المالية</h3>
            <Meter label="نسبة صافي الربح" valueText={`${analytics.profitMargin}%`} percent={analytics.profitMargin} invert />
            <div>
              <h4 className="mb-2 text-[11px] font-bold text-[var(--clinic-secondary)]">المصاريف حسب الفئة</h4>
              {expenseByCategory.some((c) => c.value > 0) ? (
                <BarList ariaLabel="المصاريف حسب الفئة" format={formatMoney} rows={expenseByCategory} />
              ) : (
                <p className="text-[11px] text-[var(--clinic-muted)]">لا توجد مصاريف مسجلة بعد.</p>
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
                <span>إضافة موظف أو سكرتير لكشف الرواتب</span>
              </div>
              <button
                type="button"
                onClick={handleResetMonthlyPayroll}
                className="text-xs font-semibold text-indigo-600 hover:underline dark:text-indigo-400"
              >
                بدء دورة رواتب شهر جديد
              </button>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
              <input
                type="text"
                required
                value={staffName}
                onChange={(e) => setStaffName(e.target.value)}
                placeholder="اسم السكرتير أو الموظف"
                className="logos-input"
              />
              <select
                value={staffRole}
                onChange={(e) =>
                  setStaffRole(e.target.value as StaffMemberPayroll['role'])
                }
                className="logos-input"
              >
                {Object.entries(ROLE_LABELS).map(([k, lbl]) => (
                  <option key={k} value={k}>
                    {lbl}
                  </option>
                ))}
              </select>
              <input
                type="number"
                min={0}
                required
                value={staffSalary}
                onChange={(e) => setStaffSalary(e.target.value)}
                placeholder="الراتب الأساسي"
                className="logos-input"
              />
              <input
                type="number"
                value={staffBonus}
                onChange={(e) => setStaffBonus(e.target.value)}
                placeholder="مكافأة (+) أو استقطاع (-)"
                className="logos-input"
              />
              <button
                type="submit"
                className="rounded-xl bg-teal-600 px-4 py-2 text-xs font-bold text-white transition hover:bg-teal-700"
              >
                إضافة للكشف
              </button>
            </div>
          </form>
          )}

          <div className="overflow-hidden rounded-2xl border border-clinic-border bg-clinic-card p-5 shadow-clinical">
            <div className="overflow-x-auto">
              <table className="w-full text-right text-xs">
                <thead>
                  <tr className="border-b border-clinic-border text-clinic-secondary">
                    <th className="py-2.5 pr-2">الموظف / السكرتير</th>
                    <th className="py-2.5">الصفة الوظيفية</th>
                    <th className="py-2.5">الراتب الأساسي</th>
                    <th className="py-2.5">المكافآت/الاستقطاع</th>
                    <th className="py-2.5">الصافي المستحق</th>
                    <th className="py-2.5">الحالة</th>
                    <th className="py-2.5 pl-2 text-left">إجراءات الصرف</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-clinic-border">
                  {staffList.map((member) => {
                    const net =
                      (Number(member.baseSalary) || 0) +
                      (Number(member.bonusOrDeduction) || 0);
                    return (
                      <tr key={member.id} className="hover:bg-clinic-subtle/50">
                        <td className="py-3 pr-2 font-bold text-clinic-ink">
                          {member.name}
                        </td>
                        <td className="py-3 text-clinic-secondary">
                          {member.roleLabelAr}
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
                              <span>مدفوع ({member.lastPaidDate})</span>
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 rounded-full bg-[var(--alert-warning-soft)] px-2.5 py-0.5 text-[11px] font-bold text-[var(--alert-warning)]">
                              <Clock className="h-3 w-3" />
                              <span>بانتظار الصرف</span>
                            </span>
                          )}
                        </td>
                        <td className="py-3 pl-2">
                          {canManage && (
                          <div className="flex items-center justify-end gap-2">
                            {member.paymentStatus !== 'paid' && (
                              <button
                                type="button"
                                onClick={() => handlePayStaffSalary(member)}
                                className="rounded-lg bg-emerald-600 px-3 py-1.5 text-[11px] font-bold text-white transition hover:bg-emerald-700"
                              >
                                صرف الراتب الآن
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => onDeleteStaff(member.id)}
                              className="rounded-lg border border-clinic-border p-1.5 text-[var(--alert-critical)] hover:bg-[var(--alert-danger-soft)]"
                              title="حذف من الكشف"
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
              تسجيل مصروف تشغيلي جديد
            </div>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
              <input
                type="text"
                required
                value={expTitle}
                onChange={(e) => setExpTitle(e.target.value)}
                placeholder="بيان المصروف (مثلاً: مستهلكات، إيجار...)"
                className="logos-input"
              />
              <select
                value={expCategory}
                onChange={(e) =>
                  setExpCategory(e.target.value as ClinicExpenseRecord['category'])
                }
                className="logos-input"
              >
                {Object.entries(EXPENSE_CATEGORY_LABELS).map(([k, lbl]) => (
                  <option key={k} value={k}>
                    {lbl}
                  </option>
                ))}
              </select>
              <input
                type="number"
                min={1}
                required
                value={expAmount}
                onChange={(e) => setExpAmount(e.target.value)}
                placeholder="المبلغ"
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
                إضافة المصروف
              </button>
            </div>
          </form>
          )}

          <div className="rounded-2xl border border-clinic-border bg-clinic-card p-5 shadow-clinical">
            {expenses.length === 0 ? (
              <p className="py-6 text-center text-xs text-clinic-muted">
                لا توجد مصاريف مسجلة حتى الآن.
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
                        {EXPENSE_CATEGORY_LABELS[exp.category]} • {exp.date}
                      </div>
                    </div>
                    <div className="flex items-center gap-3">
                      <span className="font-extrabold text-[var(--alert-critical)]">
                        -{formatMoney(exp.amount)}
                      </span>
                      {canManage && (
                      <button
                        type="button"
                        onClick={() => onDeleteExpense(exp.id)}
                        className="rounded-lg p-1.5 text-clinic-muted hover:bg-[var(--alert-danger-soft)] hover:text-[var(--alert-critical)]"
                        title="حذف المصروف"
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
            سجل المقبوضات والاستردادات ({analytics.allIncomes.length})
          </h3>
          {analytics.allIncomes.length === 0 ? (
            <p className="py-6 text-center text-xs text-clinic-muted">
              لا توجد مقبوضات مسجلة بعد — تظهر هنا عند تسجيل دفعة على فاتورة.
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
                      {inc.detail} • {inc.date}
                    </div>
                  </div>
                  <span className={`font-extrabold ${inc.amount < 0 ? 'text-[var(--alert-critical)]' : 'text-[var(--alert-success)]'}`}>
                    {inc.amount < 0 ? '−' : '+'}{formatMoney(Math.abs(inc.amount))}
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
