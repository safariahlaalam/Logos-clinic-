'use client';

import React, { useState, useEffect, useMemo } from 'react';
import {
  TrendingUp,
  Users,
  Wallet,
  Calendar,
  X,
  Plus,
  Trash2,
  BarChart3,
  Cpu,
  ArrowUpRight,
  DollarSign,
} from 'lucide-react';
import {
  ClinicalVisit,
  ClinicExpenseRecord,
  ClinicFinanceAnalyticsResult,
  ClinicSettings,
  FinancePeriodPreset,
} from '@/types/logos';

interface ClinicFinanceAnalyticsModalProps {
  isOpen: boolean;
  onClose: () => void;
  clinicSettings: ClinicSettings;
  visits: ClinicalVisit[];
  expenses: ClinicExpenseRecord[];
  onAddExpense: (exp: ClinicExpenseRecord) => void;
  onRemoveExpense: (id: string) => void;
}

// محرك احتياطي مطابق لمنطق بايثون في حال عدم تحميل Pyodide بعد
function runFallbackFinanceAnalytics(
  visits: ClinicalVisit[],
  expenses: ClinicExpenseRecord[],
  preset: FinancePeriodPreset,
  startDate: string,
  endDate: string,
  defaultFee: number
): ClinicFinanceAnalyticsResult {
  const now = new Date();
  const endDt = endDate ? new Date(endDate) : now;
  let startDt = new Date(endDt);
  let periodLabel = 'آخر 30 يوماً';

  if (preset === '30d') {
    startDt.setDate(endDt.getDate() - 30);
    periodLabel = 'آخر 30 يوماً';
  } else if (preset === '90d') {
    startDt.setDate(endDt.getDate() - 90);
    periodLabel = 'آخر 90 يوماً';
  } else if (preset === '6m') {
    startDt.setDate(endDt.getDate() - 180);
    periodLabel = 'آخر 6 أشهر';
  } else if (preset === '1y') {
    startDt.setDate(endDt.getDate() - 365);
    periodLabel = 'سنة كاملة (12 شهراً)';
  } else {
    startDt = startDate ? new Date(startDate) : new Date(endDt.getTime() - 30 * 86400000);
    periodLabel = `من ${startDt.toISOString().slice(0, 10)} إلى ${endDt.toISOString().slice(0, 10)}`;
  }

  const buckets = new Map<string, { revenue: number; expenses: number; patientsCount: number }>();
  const procMap = new Map<string, { count: number; revenue: number }>();

  let totalRevenue = 0;
  let totalConsultations = 0;
  let totalProcedures = 0;

  for (const v of visits) {
    if (v.status === 'cancelled' || v.status === 'no_show') continue;
    const vDt = new Date(v.visitDate);
    if (vDt < startDt || vDt > endDt) continue;

    let procRev = 0;
    for (const p of v.procedures || []) {
      const f = Number(p.fee || 0);
      procRev += f;
      totalProcedures += 1;
      const cur = procMap.get(p.name) || { count: 0, revenue: 0 };
      cur.count += 1;
      cur.revenue += f;
      procMap.set(p.name, cur);
    }

    // استبعاد زيارات التحليل/الأشعة فقط من احتساب الكشفيات الصفرية
    let visitRev = 0;
    let countable = false;
    if (v.visitKind === 'lab_radiology_only') {
      visitRev = procRev;
    } else {
      const cFee =
        v.feeCharged !== undefined
          ? Number(v.feeCharged)
          : v.visitKind === 'consultation'
          ? defaultFee
          : 0;
      visitRev = cFee + procRev;
      countable = true;
      totalConsultations += 1;
    }

    totalRevenue += visitRev;
    const key =
      preset === '30d'
        ? v.visitDate.slice(5, 10)
        : v.visitDate.slice(0, 7);
    const b = buckets.get(key) || { revenue: 0, expenses: 0, patientsCount: 0 };
    b.revenue += visitRev;
    if (countable) b.patientsCount += 1;
    buckets.set(key, b);
  }

  let totalExpenses = 0;
  for (const e of expenses) {
    const eDt = new Date(e.date);
    if (eDt < startDt || eDt > endDt) continue;
    const amt = Number(e.amount || 0);
    totalExpenses += amt;
    const key = preset === '30d' ? e.date.slice(5, 10) : e.date.slice(0, 7);
    const b = buckets.get(key) || { revenue: 0, expenses: 0, patientsCount: 0 };
    b.expenses += amt;
    buckets.set(key, b);
  }

  const netProfit = totalRevenue - totalExpenses;
  const profitMarginPercent =
    totalRevenue > 0 ? Math.round((netProfit / totalRevenue) * 1000) / 10 : 0;
  const averageRevenuePerPatient =
    totalConsultations > 0 ? Math.round(totalRevenue / totalConsultations) : 0;

  const series = Array.from(buckets.entries())
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([dateLabel, val]) => ({
      dateLabel,
      revenue: val.revenue,
      expenses: val.expenses,
      netProfit: val.revenue - val.expenses,
      patientsCount: val.patientsCount,
    }));

  const topProcedures = Array.from(procMap.entries())
    .map(([name, st]) => ({ name, count: st.count, revenue: st.revenue }))
    .sort((a, b) => b.revenue - a.revenue)
    .slice(0, 6);

  return {
    periodLabel,
    totalRevenue,
    totalExpenses,
    netProfit,
    profitMarginPercent,
    totalConsultationsCount: totalConsultations,
    totalProceduresCount: totalProcedures,
    averageRevenuePerPatient,
    series,
    topProcedures,
    generatedByEngine: 'ts_fallback',
  };
}

export function ClinicFinanceAnalyticsModal({
  isOpen,
  onClose,
  clinicSettings,
  visits,
  expenses,
  onAddExpense,
  onRemoveExpense,
}: ClinicFinanceAnalyticsModalProps) {
  const [preset, setPreset] = useState<FinancePeriodPreset>('30d');
  const [customStart, setCustomStart] = useState<string>(() => {
    const d = new Date();
    d.setDate(d.getDate() - 30);
    return d.toISOString().slice(0, 10);
  });
  const [customEnd, setCustomEnd] = useState<string>(() =>
    new Date().toISOString().slice(0, 10)
  );

  const [analytics, setAnalytics] = useState<ClinicFinanceAnalyticsResult | null>(null);
  const [pythonStatus, setPythonStatus] = useState<'loading' | 'ready' | 'fallback'>('loading');

  // إضافة مصروف جديد
  const [expTitle, setExpTitle] = useState('');
  const [expCategory, setExpCategory] = useState<ClinicExpenseRecord['category']>('consumables');
  const [expAmount, setExpAmount] = useState('');
  const [expDate, setExpDate] = useState(() => new Date().toISOString().slice(0, 10));

  useEffect(() => {
    if (!isOpen) return;

    let cancelled = false;

    async function computeWithPythonOrFallback() {
      const payload = JSON.stringify({
        visits,
        expenses,
        preset,
        startDate: customStart,
        endDate: customEnd,
        consultationFee: clinicSettings.consultationFee,
      });

      try {
        const win = window as any;
        if (win.loadPyodide) {
          if (!win.__logosPyodideInstance) {
            win.__logosPyodideInstance = await win.loadPyodide();
            const pyCodeRes = await fetch('/py/clinic_finance_engine.py');
            const pyCode = await pyCodeRes.text();
            await win.__logosPyodideInstance.runPythonAsync(pyCode);
          }
          const pyFn = win.__logosPyodideInstance.globals.get('analyze_clinic_finances');
          const resultJsonStr = pyFn(payload);
          const parsed: ClinicFinanceAnalyticsResult = JSON.parse(resultJsonStr);
          if (!cancelled) {
            setAnalytics(parsed);
            setPythonStatus('ready');
          }
          return;
        }
      } catch {
        // Fallback smoothly
      }

      if (!cancelled) {
        const fb = runFallbackFinanceAnalytics(
          visits,
          expenses,
          preset,
          customStart,
          customEnd,
          clinicSettings.consultationFee
        );
        setAnalytics(fb);
        setPythonStatus('fallback');
      }
    }

    computeWithPythonOrFallback();
    return () => {
      cancelled = true;
    };
  }, [isOpen, visits, expenses, preset, customStart, customEnd, clinicSettings.consultationFee]);

  const maxChartValue = useMemo(() => {
    if (!analytics || analytics.series.length === 0) return 1;
    return Math.max(
      1,
      ...analytics.series.map((s) => Math.max(s.revenue, s.expenses, Math.abs(s.netProfit)))
    );
  }, [analytics]);

  if (!isOpen || !analytics) return null;

  const currencyLabel = clinicSettings.currency === 'USD' ? '$' : 'د.ع';

  const handleCreateExpense = (e: React.FormEvent) => {
    e.preventDefault();
    if (!expTitle.trim() || !expAmount) return;
    onAddExpense({
      id: `exp-${Date.now()}`,
      title: expTitle.trim(),
      category: expCategory,
      amount: Number(expAmount),
      date: expDate,
    });
    setExpTitle('');
    setExpAmount('');
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-3 backdrop-blur-sm">
      <div className="flex max-h-[93vh] w-full max-w-5xl flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl">
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 bg-slate-900 px-5 py-3.5 text-white">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-teal-500/20 text-teal-300">
              <BarChart3 className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-sm font-bold">
                التحليلات المالية وأداء العيادة ({clinicSettings.clinicName})
              </h2>
              <div className="flex items-center gap-2 text-[11px] text-slate-300">
                <span>الفترة: {analytics.periodLabel}</span>
                <span>•</span>
                <span className="inline-flex items-center gap-1 rounded bg-white/10 px-1.5 py-0.5 text-[10px] text-teal-300">
                  <Cpu className="h-3 w-3" />
                  <span>
                    {pythonStatus === 'ready'
                      ? 'محرك التحليل Python نشط'
                      : 'محرك التحليل المالي السريع'}
                  </span>
                </span>
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-300 hover:bg-white/10 hover:text-white"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Period Filter Bar */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 bg-slate-50 px-5 py-3">
          <div className="flex flex-wrap items-center gap-1.5">
            {[
              { id: '30d', label: '30 يوماً' },
              { id: '90d', label: '90 يوماً' },
              { id: '6m', label: '6 أشهر' },
              { id: '1y', label: 'سنة كاملة' },
              { id: 'custom', label: 'مدة مخصصة' },
            ].map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setPreset(tab.id as FinancePeriodPreset)}
                className={`rounded-xl px-3.5 py-1.5 text-xs font-bold transition ${
                  preset === tab.id
                    ? 'bg-teal-600 text-white shadow-sm'
                    : 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-100'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          {preset === 'custom' && (
            <div className="flex items-center gap-2 text-xs">
              <span className="text-slate-500">من:</span>
              <input
                type="date"
                value={customStart}
                onChange={(e) => setCustomStart(e.target.value)}
                className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs"
              />
              <span className="text-slate-500">إلى:</span>
              <input
                type="date"
                value={customEnd}
                onChange={(e) => setCustomEnd(e.target.value)}
                className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs"
              />
            </div>
          )}
        </div>

        {/* Main Content */}
        <div className="flex-1 space-y-5 overflow-y-auto p-5">
          {/* KPI Cards */}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <div className="rounded-2xl border border-teal-200 bg-teal-50/40 p-4">
              <div className="flex items-center justify-between text-xs font-semibold text-teal-800">
                <span>إجمالي الإيرادات</span>
                <TrendingUp className="h-4 w-4 text-teal-600" />
              </div>
              <div className="mt-2 text-xl font-black text-slate-900">
                {analytics.totalRevenue.toLocaleString()} <span className="text-xs font-bold">{currencyLabel}</span>
              </div>
              <p className="mt-1 text-[11px] text-slate-500">
                كشفيات + إجراءات وليزر وحقن
              </p>
            </div>

            <div className="rounded-2xl border border-emerald-200 bg-emerald-50/40 p-4">
              <div className="flex items-center justify-between text-xs font-semibold text-emerald-800">
                <span>صافي الأرباح (Net Profit)</span>
                <DollarSign className="h-4 w-4 text-emerald-600" />
              </div>
              <div className="mt-2 text-xl font-black text-emerald-900">
                {analytics.netProfit.toLocaleString()} <span className="text-xs font-bold">{currencyLabel}</span>
              </div>
              <p className="mt-1 flex items-center gap-1 text-[11px] font-semibold text-emerald-700">
                <ArrowUpRight className="h-3.5 w-3.5" />
                <span>هامش الربح: {analytics.profitMarginPercent}%</span>
              </p>
            </div>

            <div className="rounded-2xl border border-sky-200 bg-sky-50/40 p-4">
              <div className="flex items-center justify-between text-xs font-semibold text-sky-800">
                <span>عدد المراجعين الفعلي</span>
                <Users className="h-4 w-4 text-sky-600" />
              </div>
              <div className="mt-2 text-xl font-black text-slate-900">
                {analytics.totalConsultationsCount} <span className="text-xs font-bold">مراجع</span>
              </div>
              <p className="mt-1 text-[11px] text-slate-500">
                متوسط العائد للمراجع: {analytics.averageRevenuePerPatient.toLocaleString()} {currencyLabel}
              </p>
            </div>

            <div className="rounded-2xl border border-rose-200 bg-rose-50/40 p-4">
              <div className="flex items-center justify-between text-xs font-semibold text-rose-800">
                <span>المصروفات التشغيلية</span>
                <Wallet className="h-4 w-4 text-rose-600" />
              </div>
              <div className="mt-2 text-xl font-black text-rose-900">
                {analytics.totalExpenses.toLocaleString()} <span className="text-xs font-bold">{currencyLabel}</span>
              </div>
              <p className="mt-1 text-[11px] text-slate-500">
                إجمالي الإجراءات المنفذة: {analytics.totalProceduresCount}
              </p>
            </div>
          </div>

          {/* Interactive Performance Bar Chart */}
          <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-xs font-bold text-slate-900">
                مخطط الأداء المالي وعدد المراجعين ({analytics.periodLabel})
              </h3>
              <div className="flex items-center gap-4 text-[11px] font-semibold">
                <span className="flex items-center gap-1.5 text-teal-700">
                  <span className="h-2.5 w-2.5 rounded-full bg-teal-600" /> الإيرادات
                </span>
                <span className="flex items-center gap-1.5 text-rose-700">
                  <span className="h-2.5 w-2.5 rounded-full bg-rose-500" /> المصروفات
                </span>
              </div>
            </div>

            {analytics.series.length > 0 ? (
              <div className="flex h-52 items-end gap-2 overflow-x-auto border-b border-slate-200 px-2 pt-6 pb-2">
                {analytics.series.map((pt) => {
                  const revH = Math.max(6, Math.round((pt.revenue / maxChartValue) * 145));
                  const expH = Math.max(0, Math.round((pt.expenses / maxChartValue) * 145));
                  return (
                    <div
                      key={pt.dateLabel}
                      className="group flex min-w-[44px] flex-1 flex-col items-center justify-end gap-1"
                    >
                      <span className="text-[10px] font-bold text-slate-500 opacity-0 transition group-hover:opacity-100">
                        {pt.patientsCount} م
                      </span>
                      <div className="flex items-end gap-1">
                        <div
                          style={{ height: `${revH}px` }}
                          className="w-3.5 rounded-t bg-teal-600 transition-all group-hover:bg-teal-500"
                          title={`الإيرادات: ${pt.revenue.toLocaleString()} ${currencyLabel}`}
                        />
                        {pt.expenses > 0 && (
                          <div
                            style={{ height: `${expH}px` }}
                            className="w-3.5 rounded-t bg-rose-500"
                            title={`المصروفات: ${pt.expenses.toLocaleString()} ${currencyLabel}`}
                          />
                        )}
                      </div>
                      <span className="text-[10px] font-medium text-slate-500">
                        {pt.dateLabel}
                      </span>
                    </div>
                  );
                })}
              </div>
            ) : (
              <div className="rounded-xl border border-dashed border-slate-200 py-10 text-center text-xs text-slate-400">
                لا توجد بيانات مالية مسجلة ضمن هذه الفترة الزمنية بعد.
              </div>
            )}
          </div>

          {/* Bottom Split: Top Procedures & Expense Tracker */}
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            {/* Top Revenue Procedures */}
            <div className="rounded-2xl border border-slate-200 bg-white p-4">
              <h3 className="mb-3 text-xs font-bold text-slate-900">
                أعلى الإجراءات والخدمات تحقيقاً للإيرادات
              </h3>
              {analytics.topProcedures.length > 0 ? (
                <div className="space-y-2">
                  {analytics.topProcedures.map((tp) => (
                    <div
                      key={tp.name}
                      className="flex items-center justify-between rounded-xl bg-slate-50 px-3 py-2 text-xs"
                    >
                      <div>
                        <span className="font-bold text-slate-800">{tp.name}</span>
                        <span className="mr-2 rounded bg-slate-200 px-1.5 py-0.5 text-[10px] text-slate-700">
                          {tp.count} مرة
                        </span>
                      </div>
                      <span className="font-bold text-teal-700">
                        {tp.revenue.toLocaleString()} {currencyLabel}
                      </span>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-xs text-slate-400">ستظهر هنا أكثر الإجراءات طلباً في عيادتك.</p>
              )}
            </div>

            {/* Expense Management */}
            <div className="rounded-2xl border border-slate-200 bg-white p-4">
              <h3 className="mb-3 text-xs font-bold text-slate-900">
                تسجيل مصروفات العيادة لحساب صافي الربح
              </h3>
              <form onSubmit={handleCreateExpense} className="grid grid-cols-1 gap-2 sm:grid-cols-12">
                <input
                  type="text"
                  value={expTitle}
                  onChange={(e) => setExpTitle(e.target.value)}
                  placeholder="وصف المصروف (مواد، إيجار، رواتب...)"
                  className="rounded-xl border border-slate-200 px-3 py-1.5 text-xs sm:col-span-5"
                />
                <input
                  type="number"
                  value={expAmount}
                  onChange={(e) => setExpAmount(e.target.value)}
                  placeholder="المبلغ"
                  className="rounded-xl border border-slate-200 px-3 py-1.5 text-xs sm:col-span-3"
                />
                <input
                  type="date"
                  value={expDate}
                  onChange={(e) => setExpDate(e.target.value)}
                  className="rounded-xl border border-slate-200 px-2 py-1.5 text-xs sm:col-span-2"
                />
                <button
                  type="submit"
                  className="inline-flex items-center justify-center gap-1 rounded-xl bg-rose-600 px-3 py-1.5 text-xs font-bold text-white hover:bg-rose-700 sm:col-span-2"
                >
                  <Plus className="h-3.5 w-3.5" />
                  <span>إضافة</span>
                </button>
              </form>

              {expenses.length > 0 && (
                <div className="mt-3 max-h-32 space-y-1.5 overflow-y-auto">
                  {expenses.slice(0, 6).map((exp) => (
                    <div
                      key={exp.id}
                      className="flex items-center justify-between rounded-lg border border-slate-100 bg-slate-50 px-3 py-1.5 text-xs"
                    >
                      <div>
                        <span className="font-semibold text-slate-800">{exp.title}</span>
                        <span className="mr-2 text-[11px] text-slate-400">({exp.date})</span>
                      </div>
                      <div className="flex items-center gap-2">
                        <span className="font-bold text-rose-700">
                          -{exp.amount.toLocaleString()} {currencyLabel}
                        </span>
                        <button
                          type="button"
                          onClick={() => onRemoveExpense(exp.id)}
                          className="text-slate-400 hover:text-rose-600"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
