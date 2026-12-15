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
import { ClinicPulse, type PulseCallout, type PulseReadout, type PulseState, type PulseVisit } from '@/components/ui/glass/ClinicPulse';
import { useInterfaceStyleId } from '@/lib/theme/useInterfaceStyle';
import { GlassBarChart, type GlassBar } from '@/components/ui/glass/GlassBarChart';
import { CountUp } from '@/components/ui/glass/CountUp';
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

  const pct = (n: number) => (t.booked ? `${Math.round((n / t.booked) * 100)}%` : '0%');

  // The hero's clock ticks once a minute; its size follows the screen.
  const [clock, setClock] = useState(() => new Date());
  useEffect(() => {
    const id = window.setInterval(() => setClock(new Date()), 60_000);
    return () => window.clearInterval(id);
  }, []);
  const [pulseSize, setPulseSize] = useState(400);
  useEffect(() => {
    const fit = () => setPulseSize(Math.max(260, Math.min(420, window.innerWidth - 72)));
    fit();
    window.addEventListener('resize', fit);
    return () => window.removeEventListener('resize', fit);
  }, []);

  const pulse = useMemo(() => {
    const pad = (n: number) => String(n).padStart(2, '0');
    const dayOf = (a: (typeof snapshot.appointments)[number]) => a.shiftDate ?? a.appointmentDate;
    const stateOf = (a: (typeof snapshot.appointments)[number]): PulseState =>
      a.status === 'completed'
        ? 'done'
        : a.status === 'in_consultation'
          ? 'consult'
          : a.status === 'no_show'
            ? 'missed'
            : a.status === 'arrived' || a.status === 'waiting' || (a.arrivedAt && a.status !== 'scheduled')
              ? 'waiting'
              : 'booked';
    const visits: PulseVisit[] = (snapshot.appointments ?? [])
      .filter((a) => dayOf(a) === today && a.status !== 'cancelled' && a.status !== 'postponed')
      .map((a) => ({ id: a.id, time: String(a.scheduledTime ?? ''), state: stateOf(a), queue: a.queueNumber }));
    const localDay = `${clock.getFullYear()}-${pad(clock.getMonth() + 1)}-${pad(clock.getDate())}`;
    const now = localDay === today ? `${pad(clock.getHours())}:${pad(clock.getMinutes())}` : undefined;
    const next = visits.filter((v) => v.state === 'booked' && v.time && (!now || v.time >= now)).sort((a, b) => a.time.localeCompare(b.time))[0];
    const callouts: PulseCallout[] = [];
    // The clock face shows the time itself, so only the next booking and critical alerts are pinned.
    if (next) callouts.push({ time: next.time, label: next.queue ? T(`التالي #${next.queue}`, `Next #${next.queue}`) : T('التالي', 'Next'), value: next.time, tone: 'accent' });
    if (o.alerts.critical > 0) callouts.push({ label: T('تنبيهات حرجة', 'Critical alerts'), value: num(o.alerts.critical), tone: 'critical' });
    return { visits, callouts };
    // T only switches with isAr.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [snapshot.appointments, today, clock, isAr, o.alerts.critical]);

  // The new interface styles draw the clock as a monitoring dial with these figures.
  const uiStyle = useInterfaceStyleId();
  const readout = useMemo((): PulseReadout => {
    const pad = (n: number) => String(n).padStart(2, '0');
    const count = (st: PulseState) => pulse.visits.filter((v) => v.state === st).length;
    const total = pulse.visits.length;
    const done = count('done');
    const remaining = Math.max(0, total - done - count('missed'));
    // Longest wait so far: from check-in, for patients checked in and not yet seen.
    const dayOf = (a: (typeof snapshot.appointments)[number]) => a.shiftDate ?? a.appointmentDate;
    const waits = (snapshot.appointments ?? [])
      .filter((a) => dayOf(a) === today && a.arrivedAt && (a.status === 'arrived' || a.status === 'waiting' || a.status === 'delayed'))
      .map((a) => Math.floor((clock.getTime() - Date.parse(String(a.arrivedAt))) / 60_000))
      .filter((m) => Number.isFinite(m) && m >= 0);
    const longest = waits.length ? Math.max(...waits) : null;
    const nowHm = `${pad(clock.getHours())}:${pad(clock.getMinutes())}`;
    const next = pulse.visits
      .filter((v) => v.state === 'booked' && v.time && v.time >= nowHm)
      .sort((a, b) => a.time.localeCompare(b.time))[0];
    return {
      main: num(remaining),
      mainLabel: T('متبقٍ اليوم', 'still to see'),
      sub: T(`${done} من ${total} أُنجز`, `${done} of ${total} done`),
      progress: total ? done / total : 0,
      cells: [
        { label: T('ينتظر', 'Waiting'), value: num(count('waiting')), tone: 'alert' },
        { label: T('مع الطبيب', 'With the doctor'), value: num(count('consult')), tone: 'live' },
        {
          label: T('أطول انتظار', 'Longest wait'),
          value: longest === null ? '—' : `${longest} ${T('د', 'min')}`,
          tone: longest !== null && longest >= 30 ? 'critical' : 'neutral',
        },
        { label: T('الموعد التالي', 'Next booking'), value: next?.time ?? '—', tone: 'accent' },
      ],
    };
    // T only switches with isAr.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pulse.visits, snapshot.appointments, today, clock, isAr]);

  // Bookings per day: the last 6 days, today, and the next 7 (cancelled and postponed left out).
  const bookingBars = useMemo(() => {
    const counts = new Map<string, number>();
    for (const a of snapshot.appointments ?? []) {
      if (a.status === 'cancelled' || a.status === 'postponed') continue;
      const d = a.shiftDate ?? a.appointmentDate;
      counts.set(d, (counts.get(d) ?? 0) + 1);
    }
    const base = Date.parse(`${today}T00:00:00Z`);
    const bars: GlassBar[] = [];
    for (let i = -6; i <= 7; i++) {
      const d = new Date(base + i * 86_400_000).toISOString().slice(0, 10);
      const n = counts.get(d) ?? 0;
      bars.push({ label: d.slice(8), value: n, valueText: `${d} · ${n}` });
    }
    return { bars, todayIndex: 6 };
  }, [snapshot.appointments, today]);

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

      {/* Hero: today's clinic as a living disc (rim = the day, dots = bookings), from the same figures as the tiles below. */}
      <section
        aria-label={T('العيادة اليوم', 'The clinic today')}
        className="logos-card glass-island is-primary rise-in grid items-center gap-6 overflow-hidden p-5 lg:grid-cols-[minmax(0,1fr)_minmax(16rem,22rem)]"
      >
        <div className="min-w-0">
          <ClinicPulse
            visits={pulse.visits}
            callouts={pulse.callouts}
            size={pulseSize}
            variant={uiStyle === 'standard' ? 'glow' : 'instrument'}
            readout={readout}
            labels={{
              locale: isAr ? 'ar' : 'en-GB',
              switcherLabel: T('عرض المواعيد على الساعة', 'Show bookings on the clock'),
              filters: [
                { id: 'all', label: T('الكل', 'All') },
                { id: 'waiting', label: T('ينتظر', 'Waiting') },
                { id: 'consult', label: T('في المعاينة', 'In room') },
                { id: 'done', label: T('أُنجز', 'Done') },
                { id: 'booked', label: T('قادم', 'Upcoming') },
                { id: 'missed', label: T('لم يحضر', 'Missed') },
              ],
            }}
            ariaLabel={T(
              `اليوم: ${t.booked} حجز، أُنجز ${t.completed}، ينتظر ${t.waiting}، في المعاينة ${t.inConsultation}`,
              `Today: ${t.booked} booked, ${t.completed} done, ${t.waiting} waiting, ${t.inConsultation} in consultation`
            )}
          />
        </div>
        <div className="min-w-0 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <p className="micro-label">{T('العيادة اليوم', 'Clinic today')}</p>
            <GlassStatusPill tone={t.inConsultation > 0 || t.waiting > 0 ? 'live' : 'free'} pulse={t.inConsultation > 0}>
              {t.inConsultation > 0 || t.waiting > 0 ? T('نشطة', 'Live') : T('هادئة', 'Quiet')}
            </GlassStatusPill>
          </div>
          <div className="grid grid-cols-2 gap-2.5">
            {[
              {
                label: T('الإنجاز', 'Completion'),
                icon: CalendarCheck,
                value: t.booked ? Math.round((t.completed / t.booked) * 100) : 0,
                unit: '%',
                chip: `${t.completed}/${t.booked}`,
                warn: false,
                onClick: () => onNavigate('workspace'),
              },
              ...(canSeeRecall
                ? [{
                    label: T('متابعات مستحقة', 'Follow-ups due'),
                    icon: PhoneCall,
                    value: o.followUpsDue.due,
                    unit: '',
                    chip: o.followUpsDue.overdue30 ? T(`+30 يوماً: ${o.followUpsDue.overdue30}`, `30+ days: ${o.followUpsDue.overdue30}`) : '',
                    warn: o.followUpsDue.overdue30 > 0,
                    onClick: () => onNavigate('recall'),
                  }]
                : []),
              {
                label: T('تنبيهات مفتوحة', 'Open alerts'),
                icon: Bell,
                value: o.alerts.open,
                unit: '',
                chip: o.alerts.critical ? T(`حرجة: ${o.alerts.critical}`, `Critical: ${o.alerts.critical}`) : '',
                warn: o.alerts.critical > 0,
                onClick: onOpenAlerts,
              },
              {
                label: T('ملغاة أو مؤجلة', 'Cancelled or moved'),
                icon: CalendarX,
                value: t.cancelled,
                unit: '',
                chip: '',
                warn: false,
                onClick: () => onNavigate('workspace'),
              },
            ].map((s) => (
              <button key={s.label} type="button" onClick={s.onClick} className="logos-card p-3.5 text-start">
                <span className="flex items-start justify-between gap-2">
                  <span className="text-[13px] font-semibold text-[var(--text-soft)]">{s.label}</span>
                  <s.icon aria-hidden="true" className="h-4 w-4 shrink-0 text-[var(--text-faint)]" />
                </span>
                <span className="mt-3 flex flex-wrap items-end justify-between gap-1">
                  <span className="num-hero text-[2rem]">
                    <CountUp value={s.value} />
                    {s.unit && <span className="ms-0.5 text-base font-semibold text-[var(--text-soft)]">{s.unit}</span>}
                  </span>
                  {s.chip && (
                    <span
                      className={`num rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                        s.warn ? 'bg-[color-mix(in_oklab,var(--status-alert)_18%,transparent)] text-[var(--status-alert)]' : 'bg-[var(--accent-wash)] text-[var(--accent-text)]'
                      }`}
                    >
                      {s.chip}
                    </span>
                  )}
                </span>
              </button>
            ))}
          </div>
          <button type="button" onClick={() => onNavigate('workspace')} className="logos-btn-primary inline-flex min-h-[2.75rem] w-full items-center justify-center gap-2 px-5 text-xs font-semibold">
            {T('افتح مساحة العمل', 'Open the workspace')}
          </button>
        </div>
      </section>

      <div className="grid gap-[var(--gap-island)] lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
        <section aria-label={T('توزيع زيارات اليوم', "Today's visit mix")} className="logos-card rise-in p-5" style={{ ['--rise-index' as string]: 1 }}>
          <p className="text-sm font-medium text-[var(--text-strong)]">{T('توزيع الزيارات', 'Visit mix')}</p>
          <p className="mt-0.5 text-[11px] text-[var(--text-faint)]">{T('حجوزات اليوم حسب الحالة', "Today's bookings by state")}</p>
          <div className="mt-4">
            <RadialGauge
              size={176}
              percent={t.booked > 0 ? (t.completed / t.booked) * 100 : 0}
              center={t.booked}
              caption={T('حجز اليوم', 'booked today')}
              legend={[
                { label: T('أُنجز', 'Done'), value: pct(t.completed), color: 'var(--clinic-accent)' },
                { label: T('ينتظر', 'Waiting'), value: pct(t.waiting), color: 'var(--status-alert)' },
                { label: T('في المعاينة', 'In consult'), value: pct(t.inConsultation), color: 'var(--status-live)' },
                ...(t.noShows ? [{ label: T('لم يحضر', 'No-show'), value: pct(t.noShows), color: 'var(--status-critical)' }] : []),
              ]}
            />
          </div>
        </section>
        <section aria-label={T('الحجوزات لأسبوعين', 'Bookings over two weeks')} className="logos-card rise-in p-5" style={{ ['--rise-index' as string]: 2 }}>
          <div className="flex items-start justify-between gap-2">
            <div>
              <p className="text-sm font-medium text-[var(--text-strong)]">{T('خطة الحجوزات', 'Booking plan')}</p>
              <p className="mt-0.5 text-[11px] text-[var(--text-faint)]">{T('حجوزات كل يوم، الأسبوع الماضي والقادم', 'Bookings per day, last week and next')}</p>
            </div>
            <span className="status-pill" data-tone="accent">
              <span className="status-pill__dot" aria-hidden="true" />
              {T('اليوم', 'Today')}
            </span>
          </div>
          <div className="mt-5">
            <GlassBarChart bars={bookingBars.bars} highlightIndex={bookingBars.todayIndex} height={150} ariaLabel={T('الحجوزات لكل يوم', 'Bookings per day')} />
          </div>
        </section>
      </div>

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
