'use client';

// Shared calendar views: a day/week time grid with drag and drop, a month grid
// and an agenda list. They draw items; the screens decide what the items are.

import React, { useMemo } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { shiftAnchor, type CalendarView } from '@/lib/calendar/calendar';

export interface GridItem {
  id: string;
  date: string;
  /** Minutes from midnight. */
  startMin: number;
  endMin: number;
  allDay?: boolean;
  title: string;
  sub?: string;
  bg: string;
  ink: string;
  /** Busy blocks and other people's items are not movable. */
  draggable?: boolean;
  /** Drawn as a hatched block behind the rest (e.g. doctor unavailable). */
  background?: boolean;
  dashed?: boolean;
}

const HOUR_PX = 48;
const SNAP = 15;

const pad = (n: number) => String(n).padStart(2, '0');
export const minToTime = (m: number) => `${pad(Math.floor(m / 60) % 24)}:${pad(m % 60)}`;
export const timeToMin = (t: string) => {
  const [h, m] = t.split(':').map(Number);
  return h * 60 + m;
};

export function dayLabel(date: string, isAr: boolean, opts: Intl.DateTimeFormatOptions) {
  const [y, m, d] = date.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d)).toLocaleDateString(isAr ? 'ar-IQ' : 'en-GB', { ...opts, timeZone: 'UTC' });
}

/** Places overlapping items side by side within each day. */
function layout(items: GridItem[]): Map<string, { col: number; cols: number }> {
  const out = new Map<string, { col: number; cols: number }>();
  const sorted = [...items].sort((a, b) => a.startMin - b.startMin || b.endMin - a.endMin);
  let cluster: GridItem[] = [];
  let clusterEnd = -1;
  let columns: number[] = [];
  const flush = () => {
    const n = Math.max(1, columns.length);
    for (const it of cluster) out.set(it.id, { col: out.get(it.id)!.col, cols: n });
    cluster = [];
    columns = [];
  };
  for (const it of sorted) {
    if (it.startMin >= clusterEnd && cluster.length) flush();
    let col = columns.findIndex((end) => end <= it.startMin);
    if (col === -1) {
      col = columns.length;
      columns.push(it.endMin);
    } else columns[col] = it.endMin;
    out.set(it.id, { col, cols: 1 });
    cluster.push(it);
    clusterEnd = Math.max(clusterEnd, it.endMin);
  }
  if (cluster.length) flush();
  return out;
}

export function CalendarToolbar(props: {
  isAr: boolean;
  view: CalendarView;
  views: CalendarView[];
  anchor: string;
  today: string;
  title: string;
  onView: (v: CalendarView) => void;
  onAnchor: (d: string) => void;
  children?: React.ReactNode;
}) {
  const { isAr, view } = props;
  const names: Record<CalendarView, [string, string]> = { day: ['يوم', 'Day'], week: ['أسبوع', 'Week'], month: ['شهر', 'Month'], agenda: ['قائمة', 'Agenda'] };
  // In Arabic the "previous" arrow points right.
  const Prev = isAr ? ChevronRight : ChevronLeft;
  const Next = isAr ? ChevronLeft : ChevronRight;
  return (
    <div className="flex flex-wrap items-center gap-2">
      <div className="flex items-center gap-1">
        <button type="button" className="logos-btn-secondary rounded-lg p-1.5" onClick={() => props.onAnchor(shiftAnchor(view, props.anchor, -1))} aria-label={isAr ? 'السابق' : 'Previous'}>
          <Prev className="h-4 w-4" />
        </button>
        <button type="button" className="logos-btn-secondary rounded-lg px-2.5 py-1 text-xs font-bold" onClick={() => props.onAnchor(props.today)}>
          {isAr ? 'اليوم' : 'Today'}
        </button>
        <button type="button" className="logos-btn-secondary rounded-lg p-1.5" onClick={() => props.onAnchor(shiftAnchor(view, props.anchor, 1))} aria-label={isAr ? 'التالي' : 'Next'}>
          <Next className="h-4 w-4" />
        </button>
      </div>
      <h2 className="text-sm font-black text-[var(--clinic-ink)]">{props.title}</h2>
      <div className="ms-auto flex flex-wrap items-center gap-2">
        {props.children}
        <div role="tablist" className="flex rounded-xl border border-[var(--clinic-border)] bg-[var(--clinic-subtle)] p-0.5">
          {props.views.map((v) => (
            <button
              key={v}
              type="button"
              role="tab"
              aria-selected={view === v}
              onClick={() => props.onView(v)}
              className={`rounded-lg px-2.5 py-1 text-xs font-bold ${view === v ? 'logos-btn-primary' : 'text-[var(--clinic-secondary)]'}`}
            >
              {isAr ? names[v][0] : names[v][1]}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}

export function TimeGrid(props: {
  isAr: boolean;
  days: string[];
  items: GridItem[];
  today: string;
  nowMin: number;
  onSlot?: (date: string, time: string) => void;
  onItem?: (id: string) => void;
  onMove?: (id: string, date: string, time: string) => void;
  selectedId?: string | null;
}) {
  const { isAr, days, items } = props;
  // Show 07:00–22:00, widened to fit anything earlier or later.
  const timed = items.filter((i) => !i.allDay);
  const startHour = Math.min(7, ...timed.map((i) => Math.floor(i.startMin / 60)));
  const endHour = Math.max(22, ...timed.map((i) => Math.ceil(Math.min(1440, i.endMin) / 60)));
  const height = (endHour - startHour) * HOUR_PX;
  const byDay = useMemo(() => {
    const m = new Map<string, GridItem[]>();
    for (const d of days) m.set(d, []);
    for (const i of items) m.get(i.date)?.push(i);
    return m;
  }, [days, items]);
  const allDay = items.filter((i) => i.allDay);

  const minuteAt = (e: React.MouseEvent | React.DragEvent, el: HTMLElement) => {
    const y = e.clientY - el.getBoundingClientRect().top;
    const m = startHour * 60 + Math.floor(y / (HOUR_PX / 60) / SNAP) * SNAP;
    return Math.max(0, Math.min(1440 - SNAP, m));
  };

  const cols = `56px repeat(${days.length}, minmax(${days.length > 1 ? 96 : 200}px, 1fr))`;
  return (
    <div className="overflow-x-auto rounded-2xl border border-[var(--clinic-border)] bg-[var(--clinic-card)]" data-testid="calendar-time-grid">
      <div style={{ display: 'grid', gridTemplateColumns: cols, minWidth: days.length > 1 ? 760 : undefined }}>
        <div className="sticky top-0 z-10 border-b border-[var(--clinic-border)] bg-[var(--clinic-card)]" />
        {days.map((d) => (
          <div
            key={d}
            className={`sticky top-0 z-10 border-b border-s border-[var(--clinic-border)] bg-[var(--clinic-card)] px-2 py-1.5 text-center text-[11px] font-bold ${
              d === props.today ? 'text-[var(--clinic-accent)]' : 'text-[var(--clinic-secondary)]'
            }`}
          >
            {dayLabel(d, isAr, { weekday: 'short', day: 'numeric', month: 'short' })}
          </div>
        ))}
        {allDay.length > 0 && (
          <>
            <div className="border-b border-[var(--clinic-border)] px-1 py-1 text-[10px] text-[var(--clinic-secondary)]">{isAr ? 'طوال اليوم' : 'All day'}</div>
            {days.map((d) => (
              <div key={d} className="space-y-0.5 border-b border-s border-[var(--clinic-border)] p-0.5">
                {allDay
                  .filter((i) => i.date === d)
                  .map((i) => (
                    <button key={i.id} type="button" onClick={() => props.onItem?.(i.id)} className="block w-full truncate rounded px-1.5 py-0.5 text-start text-[10px] font-bold" style={{ background: i.bg, color: i.ink }}>
                      {i.title}
                    </button>
                  ))}
              </div>
            ))}
          </>
        )}
        <div className="relative" style={{ height }}>
          {Array.from({ length: endHour - startHour }, (_, h) => (
            <div key={h} className="absolute inset-x-0 pe-1 text-end text-[10px] text-[var(--clinic-secondary)]" style={{ top: h * HOUR_PX - 6 }} dir="ltr">
              {h === 0 ? '' : minToTime((startHour + h) * 60)}
            </div>
          ))}
        </div>
        {days.map((d) => {
          const dayItems = (byDay.get(d) ?? []).filter((i) => !i.allDay);
          const fg = dayItems.filter((i) => !i.background);
          const pos = layout(fg);
          return (
            <div
              key={d}
              className="relative cursor-pointer border-s border-[var(--clinic-border)]"
              style={{
                height,
                backgroundImage: `repeating-linear-gradient(to bottom, transparent 0, transparent ${HOUR_PX - 1}px, var(--clinic-border) ${HOUR_PX - 1}px, var(--clinic-border) ${HOUR_PX}px)`,
              }}
              onClick={(e) => props.onSlot?.(d, minToTime(minuteAt(e, e.currentTarget)))}
              onDragOver={(e) => props.onMove && e.preventDefault()}
              onDrop={(e) => {
                e.preventDefault();
                const id = e.dataTransfer.getData('text/logos-calendar-item');
                if (id) props.onMove?.(id, d, minToTime(minuteAt(e, e.currentTarget)));
              }}
              data-date={d}
            >
              {dayItems
                .filter((i) => i.background)
                .map((i) => (
                  <div
                    key={i.id}
                    className="pointer-events-none absolute inset-x-0 overflow-hidden px-1 text-[10px] font-bold"
                    style={{
                      top: (i.startMin - startHour * 60) * (HOUR_PX / 60),
                      height: Math.max(8, (i.endMin - i.startMin) * (HOUR_PX / 60)),
                      color: i.ink,
                      background: `repeating-linear-gradient(135deg, ${i.bg} 0, ${i.bg} 6px, transparent 6px, transparent 12px)`,
                    }}
                    title={i.title}
                  >
                    {i.title}
                  </div>
                ))}
              {fg.map((i) => {
                const p = pos.get(i.id)!;
                const top = (i.startMin - startHour * 60) * (HOUR_PX / 60);
                const h = Math.max(18, (Math.min(i.endMin, endHour * 60) - i.startMin) * (HOUR_PX / 60) - 2);
                return (
                  <button
                    key={i.id}
                    type="button"
                    draggable={Boolean(i.draggable && props.onMove)}
                    onDragStart={(e) => {
                      e.dataTransfer.setData('text/logos-calendar-item', i.id);
                      e.dataTransfer.effectAllowed = 'move';
                    }}
                    onClick={(e) => {
                      e.stopPropagation();
                      props.onItem?.(i.id);
                    }}
                    className={`absolute overflow-hidden rounded-lg px-1.5 py-0.5 text-start text-[10px] leading-tight shadow-sm ${
                      props.selectedId === i.id ? 'ring-2 ring-[var(--clinic-accent)]' : ''
                    } ${i.draggable ? 'cursor-grab active:cursor-grabbing' : ''}`}
                    style={{
                      top,
                      height: h,
                      insetInlineStart: `calc(${(p.col / p.cols) * 100}% + 2px)`,
                      width: `calc(${100 / p.cols}% - 4px)`,
                      background: i.bg,
                      color: i.ink,
                      border: i.dashed ? `1px dashed ${i.ink}` : `1px solid ${i.ink}33`,
                    }}
                    data-calendar-item={i.id}
                  >
                    <span className="block truncate font-bold">{i.title}</span>
                    <span className="block truncate opacity-80" dir="ltr">
                      {minToTime(i.startMin)}–{minToTime(Math.min(i.endMin, 1439))}
                      {i.sub ? ` · ${i.sub}` : ''}
                    </span>
                  </button>
                );
              })}
              {d === props.today && props.nowMin >= startHour * 60 && props.nowMin <= endHour * 60 && (
                <div className="pointer-events-none absolute inset-x-0 z-[5] h-0.5 bg-rose-500" style={{ top: (props.nowMin - startHour * 60) * (HOUR_PX / 60) }} />
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}

export function MonthGrid(props: {
  isAr: boolean;
  days: string[];
  month: string;
  today: string;
  items: GridItem[];
  onDay: (date: string) => void;
  onItem?: (id: string) => void;
}) {
  const { isAr } = props;
  return (
    <div className="grid grid-cols-7 overflow-hidden rounded-2xl border border-[var(--clinic-border)] bg-[var(--clinic-card)]" data-testid="calendar-month-grid">
      {props.days.slice(0, 7).map((d) => (
        <div key={`h${d}`} className="border-b border-[var(--clinic-border)] px-2 py-1 text-center text-[11px] font-bold text-[var(--clinic-secondary)]">
          {dayLabel(d, isAr, { weekday: 'short' })}
        </div>
      ))}
      {props.days.map((d) => {
        const list = props.items.filter((i) => i.date === d && !i.background).sort((a, b) => a.startMin - b.startMin);
        const inMonth = d.slice(0, 7) === props.month;
        return (
          <div
            key={d}
            role="button"
            tabIndex={0}
            onClick={() => props.onDay(d)}
            onKeyDown={(e) => e.key === 'Enter' && props.onDay(d)}
            className={`min-h-[88px] border-b border-s border-[var(--clinic-border)] p-1 text-start ${inMonth ? '' : 'opacity-45'}`}
          >
            <div className={`mb-0.5 text-[11px] font-bold ${d === props.today ? 'text-[var(--clinic-accent)]' : 'text-[var(--clinic-ink)]'}`}>{Number(d.slice(8))}</div>
            {list.slice(0, 3).map((i) => (
              <div
                key={i.id}
                onClick={(e) => {
                  e.stopPropagation();
                  props.onItem?.(i.id);
                }}
                className="mb-0.5 truncate rounded px-1 text-[10px] font-semibold"
                style={{ background: i.bg, color: i.ink }}
              >
                {!i.allDay && <span dir="ltr">{minToTime(i.startMin)} </span>}
                {i.title}
              </div>
            ))}
            {list.length > 3 && <div className="text-[10px] text-[var(--clinic-secondary)]">+{list.length - 3}</div>}
          </div>
        );
      })}
    </div>
  );
}

export function AgendaList(props: { isAr: boolean; days: string[]; items: GridItem[]; today: string; onItem?: (id: string) => void; empty: string }) {
  const { isAr } = props;
  const groups = props.days
    .map((d) => ({ d, list: props.items.filter((i) => i.date === d && !i.background).sort((a, b) => a.startMin - b.startMin) }))
    .filter((g) => g.list.length);
  if (!groups.length) return <p className="logos-card p-6 text-center text-sm text-[var(--clinic-secondary)]">{props.empty}</p>;
  return (
    <div className="space-y-3" data-testid="calendar-agenda">
      {groups.map((g) => (
        <section key={g.d} className="logos-card p-3">
          <h3 className={`mb-2 text-xs font-black ${g.d === props.today ? 'text-[var(--clinic-accent)]' : 'text-[var(--clinic-ink)]'}`}>
            {dayLabel(g.d, isAr, { weekday: 'long', day: 'numeric', month: 'long' })}
          </h3>
          <ul className="space-y-1.5">
            {g.list.map((i) => (
              <li key={i.id}>
                <button type="button" onClick={() => props.onItem?.(i.id)} className="flex w-full items-center gap-3 rounded-xl px-2 py-1.5 text-start hover:bg-[var(--clinic-subtle)]">
                  <span className="w-24 shrink-0 font-mono text-[11px] text-[var(--clinic-secondary)]" dir="ltr">
                    {i.allDay ? (isAr ? 'طوال اليوم' : 'All day') : `${minToTime(i.startMin)}–${minToTime(Math.min(i.endMin, 1439))}`}
                  </span>
                  <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: i.ink }} />
                  <span className="min-w-0 flex-1 truncate text-xs font-bold text-[var(--clinic-ink)]">{i.title}</span>
                  {i.sub && <span className="truncate text-[11px] text-[var(--clinic-secondary)]">{i.sub}</span>}
                </button>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}
