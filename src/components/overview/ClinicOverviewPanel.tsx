'use client';

// The executive overview. Every figure comes from lib/overview (which calls
// the same engines as the detailed screens) and opens the screen it came from.
// Roles without finance rights get the operational part only.

import React, { useEffect, useMemo, useState } from 'react';
import {
  AlarmClock,
  Bell,
  Boxes,
  CalendarCheck,
  CalendarX,
  Clock,
  FileWarning,
  Gauge,
  LayoutDashboard,
  PhoneCall,
  Receipt,
  Sparkles,
  TrendingUp,
  Wallet,
} from 'lucide-react';
import type { ClinicSyncSnapshot } from '@/lib/lan-sync-store';
import { clinicOverview, type Change } from '@/lib/overview/overview';
import { PageHeader, StatCard, StatGrid } from '@/components/ui/primitives';
import { RadialGauge } from '@/components/ui/glass/RadialGauge';
import { GlassStatusPill } from '@/components/ui/glass/Glass';

export type OverviewTarget = 'workspace' | 'billing' | 'recall' | 'inventory' | 'profit_insights' | 'financial_overview' | 'settings';

interface Props {
  isAr: boolean;
  snapshot: ClinicSyncSnapshot;
  today: string;
  canViewFinances: boolean;
  onNavigate: (target: OverviewTarget) => void;
  /** Reception does not run recall: the follow-ups tile is hidden. */
  canSeeRecall?: boolean;
  onOpenAlerts?: () => void;
}

interface Units {
  mode: 'wallet' | 'quota';
  ai: { available?: number; percentUsed?: number } | null;
  whatsapp: { available?: number; percentUsed?: number } | null;
  unavailable?: boolean;
}

const num = (n: number) => Math.round(n).toLocaleString('en-US');
const iqd = (n: number) => `${num(n)} IQD`;

/** Delta badge text and colour; `higherIsGood` says which direction is good news. */
function delta(c: Change, higherIsGood: boolean, isAr: boolean, unit: '%' | 'pts' = '%') {
  if (c.now === null || c.before === null) return undefined;
  const diff = unit === 'pts' ? c.now - c.before : c.pct;
  if (diff === null) return undefined;
  const direction = diff > 0 ? 'up' : diff < 0 ? 'down' : 'flat';
  const text = `${diff > 0 ? '+' : ''}${diff}${unit === 'pts' ? (isAr ? ' نقطة' : ' pts') : '%'}`;
  return { text, direction, good: direction === 'flat' ? true : (diff > 0) === higherIsGood } as const;
}

export function ClinicOverviewPanel({ isAr, snapshot, today, canViewFinances, canSeeRecall = true, onNavigate, onOpenAlerts }: Props) {
  const T = (ar: string, en: string) => (isAr ? ar : en);
  const o = useMemo(() => clinicOverview(snapshot, today, { canViewFinances }), [snapshot, today, canViewFinances]);
  const [units, setUnits] = useState<Units | null>(null);

  useEffect(() => {
    let alive = true;
    fetch('/api/subscription', { cache: 'no-store' })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (!alive || !d?.ok) return;
        if (d.wallet) {
          setUnits({
            mode: 'wallet',
            ai: d.wallet.ai ? { available: d.wallet.ai.available } : null,
            whatsapp: d.wallet.whatsapp ? { available: d.wallet.whatsapp.available } : null,
            unavailable: Boolean(d.wallet.error),
          });
        } else if (d.usage) {
          setUnits({ mode: 'quota', ai: { percentUsed: d.usage.aiPercent }, whatsapp: { percentUsed: d.usage.whatsappPercent } });
        }
      })
      .catch(() => undefined);
    return () => {
      alive = false;
    };
  }, []);

  const vsLabel = T('مقارنة بنفس الأيام من الشهر الماضي', 'vs the same days last month');
  const notEnough = T('لا توجد بيانات كافية بعد', 'Not enough data yet');
  const t = o.todayVisits;
  const m = o.money;
  const stockTotal = o.stock.expired + o.stock.outOfStock + o.stock.expiring + o.stock.low + o.stock.shortfall;
  const unitText = (u: Units['ai']) =>
    !u ? '—' : units?.mode === 'wallet' ? `${num(u.available ?? 0)} ${T('وحدة', 'units')}` : `${u.percentUsed ?? 0}% ${T('مستخدم', 'used')}`;

  return (
    <div className="space-y-4" data-testid="clinic-overview">
      <PageHeader
        icon={LayoutDashboard}
        title={T('نظرة عامة', 'Overview')}
        subtitle={T(
          `اليوم ${o.today} · هذا الشهر ${o.period.current[0]} → ${o.period.current[1]} ${vsLabel}`,
          `Today ${o.today} · this month ${o.period.current[0]} → ${o.period.current[1]} ${vsLabel}`
        )}
      />

      {/* Hero: today's progress at a glance, from the same figures as the tiles below. */}
      <section aria-label={T('تقدم اليوم', "Today's progress")} className="logos-card glass-island is-primary rise-in grid items-center gap-6 p-6 md:grid-cols-[auto_1fr]">
        <RadialGauge
          percent={t.booked > 0 ? (t.completed / t.booked) * 100 : 0}
          center={t.completed}
          caption={T(`من ${num(t.booked)} حجز`, `of ${num(t.booked)} booked`)}
          legend={[
            { label: T('أُنجز', 'Done'), value: num(t.completed), color: 'var(--clinic-accent)' },
            { label: T('ينتظر', 'Waiting'), value: num(t.waiting), color: 'var(--text-faint)' },
            { label: T('في المعاينة', 'In consultation'), value: num(t.inConsultation), color: 'var(--status-live)' },
          ]}
        />
        <div className="min-w-0 space-y-3">
          <p className="micro-label">{T('اليوم', 'Today')}</p>
          <p className="text-2xl font-light leading-snug tracking-tight text-[var(--text-strong)]">
            {t.booked === 0
              ? T('لا حجوزات اليوم بعد', 'No bookings yet today')
              : T(`أُنجز ${num(t.completed)} من ${num(t.booked)} زيارة`, `${num(t.completed)} of ${num(t.booked)} visits done`)}
          </p>
          <div className="flex flex-wrap gap-2">
            <GlassStatusPill tone={t.waiting > 0 ? 'live' : 'free'} pulse={t.waiting > 0}>
              {T(`ينتظر ${num(t.waiting)}`, `${num(t.waiting)} waiting`)}
            </GlassStatusPill>
            {t.noShows > 0 && (
              <GlassStatusPill tone="alert">{T(`لم يحضر ${num(t.noShows)}`, `${num(t.noShows)} no-shows`)}</GlassStatusPill>
            )}
            {o.alerts.critical > 0 && (
              <GlassStatusPill tone="critical" pulse>{T(`تنبيهات حرجة ${num(o.alerts.critical)}`, `${num(o.alerts.critical)} critical alerts`)}</GlassStatusPill>
            )}
          </div>
          <button type="button" onClick={() => onNavigate('workspace')} className="logos-btn-primary inline-flex min-h-[2.75rem] items-center gap-2 px-5 text-xs font-semibold">
            {T('افتح مساحة العمل', 'Open the workspace')}
          </button>
        </div>
      </section>

      <section aria-label={T('اليوم', 'Today')} className="space-y-2">
        <h2 className="micro-label px-1">{T('اليوم', 'Today')}</h2>
        <StatGrid cols={4}>
          <StatCard
            label={T('حجوزات اليوم', "Today's bookings")}
            icon={CalendarCheck}
            value={num(t.booked)}
            hint={T(`أُنجز ${t.completed} · ينتظر ${t.waiting} · في المعاينة ${t.inConsultation}`, `${t.completed} done · ${t.waiting} waiting · ${t.inConsultation} in consultation`)}
            onClick={() => onNavigate('workspace')}
          />
          <StatCard
            label={T('لم يحضروا اليوم', 'No-shows today')}
            icon={CalendarX}
            value={num(t.noShows)}
            tone={t.noShows > 0 ? 'warning' : 'neutral'}
            hint={t.cancelled ? T(`ملغاة أو مؤجلة: ${t.cancelled}`, `Cancelled or postponed: ${t.cancelled}`) : undefined}
            onClick={() => onNavigate('workspace')}
          />
          {canSeeRecall && (
          <StatCard
            label={T('متابعات مستحقة', 'Follow-ups due')}
            icon={PhoneCall}
            value={num(o.followUpsDue.due)}
            tone={o.followUpsDue.overdue30 > 0 ? 'warning' : 'neutral'}
            hint={o.followUpsDue.overdue30 ? T(`متأخرة 30 يوماً أو أكثر: ${o.followUpsDue.overdue30}`, `30+ days overdue: ${o.followUpsDue.overdue30}`) : undefined}
            onClick={() => onNavigate('recall')}
          />
          )}
          <StatCard
            label={T('تنبيهات مفتوحة', 'Open alerts')}
            icon={Bell}
            value={num(o.alerts.open)}
            tone={o.alerts.critical > 0 ? 'bad' : o.alerts.open > 0 ? 'warning' : 'good'}
            hint={o.alerts.critical ? T(`حرجة: ${o.alerts.critical}`, `Critical: ${o.alerts.critical}`) : undefined}
            onClick={onOpenAlerts}
          />
        </StatGrid>
      </section>

      <section aria-label={T('هذا الشهر', 'This month')} className="space-y-2">
        <h2 className="micro-label px-1">{T('هذا الشهر', 'This month')}</h2>
        <StatGrid cols={4}>
          <StatCard
            label={T('زيارات منجزة', 'Visits done')}
            icon={TrendingUp}
            value={num(o.visits.now ?? 0)}
            delta={delta(o.visits, true, isAr)}
            hint={T(`الشهر الماضي: ${num(o.visits.before ?? 0)}`, `Last month: ${num(o.visits.before ?? 0)}`)}
            onClick={() => onNavigate('workspace')}
          />
          <StatCard
            label={T('نسبة عدم الحضور', 'No-show rate')}
            icon={CalendarX}
            value={o.noShowRatePct.now === null ? '—' : `${o.noShowRatePct.now}%`}
            delta={delta(o.noShowRatePct, false, isAr, 'pts')}
            hint={o.noShowRatePct.now === null ? notEnough : undefined}
            onClick={() => onNavigate('workspace')}
          />
          <StatCard
            label={T('وسيط الانتظار (دقيقة)', 'Median wait (minutes)')}
            icon={Clock}
            value={o.medianWaitMinutes.now === null ? '—' : num(o.medianWaitMinutes.now)}
            delta={delta(o.medianWaitMinutes, false, isAr)}
            hint={o.medianWaitMinutes.now === null ? notEnough : undefined}
            onClick={() => onNavigate('workspace')}
          />
          <StatCard
            label={T('المخزون', 'Stock')}
            icon={Boxes}
            value={stockTotal ? T(`${stockTotal} تنبيه`, `${stockTotal} alert${stockTotal === 1 ? '' : 's'}`) : T('لا تنبيهات', 'No alerts')}
            tone={o.stock.expired || o.stock.outOfStock ? 'bad' : stockTotal ? 'warning' : 'good'}
            hint={
              stockTotal
                ? T(
                    `منتهي ${o.stock.expired} · نفد ${o.stock.outOfStock} · قريب الانتهاء ${o.stock.expiring} · منخفض ${o.stock.low}`,
                    `Expired ${o.stock.expired} · out ${o.stock.outOfStock} · expiring ${o.stock.expiring} · low ${o.stock.low}`
                  )
                : undefined
            }
            onClick={() => onNavigate('inventory')}
          />
        </StatGrid>
      </section>

      {m && (
        <section aria-label={T('المال', 'Money')} className="space-y-2" data-testid="overview-money">
          <h2 className="micro-label px-1">{T('المال (نقدي: ما قُبض فعلاً)', 'Money (cash basis: what was actually collected)')}</h2>
          <StatGrid cols={4}>
            <StatCard
              label={T('المقبوض هذا الشهر', 'Collected this month')}
              icon={Wallet}
              value={iqd(m.collected.now ?? 0)}
              delta={delta(m.collected, true, isAr)}
              hint={T(`الشهر الماضي: ${iqd(m.collected.before ?? 0)}`, `Last month: ${iqd(m.collected.before ?? 0)}`)}
              onClick={() => onNavigate('financial_overview')}
            />
            <StatCard
              label={T('صافي الربح', 'Net profit')}
              icon={TrendingUp}
              value={iqd(m.netProfit.now ?? 0)}
              tone={(m.netProfit.now ?? 0) < 0 ? 'bad' : 'neutral'}
              delta={delta(m.netProfit, true, isAr)}
              hint={m.marginPct === null ? undefined : T(`الهامش ${m.marginPct}%`, `Margin ${m.marginPct}%`)}
              onClick={() => onNavigate('profit_insights')}
            />
            <StatCard
              label={T('ذمم غير مسددة', 'Unpaid invoices')}
              icon={Receipt}
              value={iqd(m.receivables.totalIqd)}
              tone={m.receivables.buckets['90+'] > 0 ? 'bad' : m.receivables.buckets['61-90'] > 0 ? 'warning' : 'neutral'}
              hint={
                m.receivables.count
                  ? T(
                      `${m.receivables.count} فاتورة · أكثر من 60 يوماً: ${iqd(m.receivables.buckets['61-90'] + m.receivables.buckets['90+'])}`,
                      `${m.receivables.count} invoice(s) · over 60 days: ${iqd(m.receivables.buckets['61-90'] + m.receivables.buckets['90+'])}`
                    )
                  : undefined
              }
              onClick={() => onNavigate('billing')}
            />
            <StatCard
              label={T('زيارات منجزة بلا فاتورة', 'Finished visits not invoiced')}
              icon={FileWarning}
              value={num(m.unbilledVisits)}
              tone={m.unbilledVisits ? 'warning' : 'good'}
              onClick={() => onNavigate('billing')}
            />
            <StatCard
              label={T('توقع المقبوضات (30 يوماً)', 'Expected collections (30 days)')}
              icon={Gauge}
              value={m.forecast30 ? iqd(m.forecast30.revenueIqd) : '—'}
              hint={
                m.forecast30
                  ? T(`النطاق ${iqd(m.forecast30.lowIqd)} – ${iqd(m.forecast30.highIqd)}`, `Range ${iqd(m.forecast30.lowIqd)} – ${iqd(m.forecast30.highIqd)}`)
                  : T('يحتاج 14 يوماً من الدفعات', 'Needs 14 days of payments')
              }
              onClick={() => onNavigate('profit_insights')}
            />
            <StatCard
              label={T('نقطة التعادل الشهرية', 'Monthly break-even')}
              icon={AlarmClock}
              value={m.breakEven ? (m.breakEven.reached ? T('تم بلوغها', 'Reached') : `${iqd(m.breakEven.netRevenueIqd)} / ${iqd(m.breakEven.revenueNeededIqd)}`) : '—'}
              tone={m.breakEven ? (m.breakEven.reached ? 'good' : 'neutral') : 'neutral'}
              hint={
                m.breakEven
                  ? m.breakEven.reached
                    ? T(`المطلوب ${iqd(m.breakEven.revenueNeededIqd)} · المقبوض ${iqd(m.breakEven.netRevenueIqd)}`, `Needed ${iqd(m.breakEven.revenueNeededIqd)} · collected ${iqd(m.breakEven.netRevenueIqd)}`)
                    : m.breakEven.projectedDay
                    ? T(`متوقع في يوم ${m.breakEven.projectedDay} من الشهر`, `Expected on day ${m.breakEven.projectedDay} of the month`)
                    : T('لن تُبلغ هذا الشهر بالوتيرة الحالية', 'Not this month at the current pace')
                  : m.noFixedCosts
                  ? T('سجّل المصاريف والرواتب الشهرية لحسابها', 'Record monthly expenses and salaries to calculate it')
                  : T('يحتاج 14 يوماً من الدفعات', 'Needs 14 days of payments')
              }
              onClick={() => onNavigate('profit_insights')}
            />
          </StatGrid>
        </section>
      )}

      {units && (
        <section aria-label={T('رصيد الاستخدام', 'Usage balance')} className="space-y-2">
          <h2 className="micro-label px-1">{T('رصيد الاستخدام', 'Usage balance')}</h2>
          <StatGrid cols={2}>
            <StatCard
              label={T('الذكاء الاصطناعي', 'AI')}
              icon={Sparkles}
              value={units.unavailable ? '—' : unitText(units.ai)}
              hint={units.unavailable ? T('تعذر الوصول إلى الرصيد الآن', 'The balance cannot be reached right now') : undefined}
              onClick={() => onNavigate('settings')}
            />
            <StatCard
              label={T('واتساب', 'WhatsApp')}
              icon={Sparkles}
              value={units.unavailable ? '—' : unitText(units.whatsapp)}
              onClick={() => onNavigate('settings')}
            />
          </StatGrid>
        </section>
      )}
    </div>
  );
}
