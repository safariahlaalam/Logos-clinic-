'use client';

// The wider and simpler views: month (cards move between days), year, list, the
// small month in the side panel, and the day's calling order.

import React, { useMemo, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, GripVertical } from 'lucide-react';
import { viewRange } from '@/lib/calendar/calendar';
import { moveInList } from '@/lib/calendar/board';
import { addDays } from '@/lib/scheduling/schedule';
import { CardMarks, cardClass, cardColours, cardName, dayLabel, minToTime, spanText, type BoardItem } from './BoardCard';
import { useCardDrag, type DragPoint } from './useCardDrag';

const dayUnder = (p: DragPoint) => document.elementFromPoint(p.x, p.y)?.closest<HTMLElement>('[data-month-day]')?.dataset.monthDay ?? null;

export function BoardMonth(props: {
  isAr: boolean;
  days: string[];
  month: string;
  today: string;
  items: BoardItem[];
  onDay: (date: string) => void;
  onOpen: (id: string, at: DOMRect) => void;
  onChange?: (id: string, date: string) => void;
  problem: (item: BoardItem, date: string) => string | null;
}) {
  const { isAr } = props;
  const [held, setHeld] = useState<{ item: BoardItem; at: DragPoint; day: string | null; keyboard?: boolean } | null>(null);
  const [said, setSaid] = useState('');
  const press = useCardDrag<BoardItem>({
    onStart: (item, at) => setHeld({ item, at, day: item.date }),
    onMove: (item, at) => setHeld({ item, at, day: dayUnder(at) }),
    onEnd: (item, at, dropped) => {
      setHeld(null);
      const day = dayUnder(at);
      if (dropped && day && day !== item.date) props.onChange?.(item.id, day);
    },
  });
  const byDay = useMemo(() => {
    const m = new Map<string, BoardItem[]>();
    for (const i of props.items) if (i.kind !== 'busy') m.set(i.date, [...(m.get(i.date) ?? []), i]);
    m.forEach((l) => l.sort((a, b) => Number(Boolean(b.allDay)) - Number(Boolean(a.allDay)) || a.startMin - b.startMin));
    return m;
  }, [props.items]);

  const onKey = (e: React.KeyboardEvent<HTMLElement>, item: BoardItem) => {
    e.stopPropagation();
    if (!held?.keyboard) {
      if (e.key === 'Enter') {
        e.preventDefault();
        props.onOpen(item.id, e.currentTarget.getBoundingClientRect());
      } else if (e.key === ' ') {
        e.preventDefault();
        if (!item.movable || !props.onChange) return;
        setHeld({ item, at: { x: 0, y: 0 }, day: item.date, keyboard: true });
        setSaid(isAr ? 'رُفع الموعد. الأسهم للنقل بين الأيام، Enter للتثبيت.' : 'Picked up. Arrows move it between days, Enter drops it.');
      }
      return;
    }
    const steps: Record<string, number> = { ArrowDown: 7, ArrowUp: -7, ArrowRight: isAr ? -1 : 1, ArrowLeft: isAr ? 1 : -1 };
    const step = steps[e.key] ?? 0;
    if (!step && !['Enter', ' ', 'Escape'].includes(e.key)) return;
    e.preventDefault();
    if (step) {
      const day = addDays(held.day ?? item.date, step);
      if (!props.days.includes(day)) return;
      setHeld({ ...held, day });
      setSaid(dayLabel(day, isAr, { weekday: 'long', day: 'numeric', month: 'long' }));
      return;
    }
    const day = held.day;
    setHeld(null);
    if (e.key !== 'Escape' && day && day !== item.date) props.onChange?.(item.id, day);
  };

  const refused = held?.day && held.day !== held.item.date ? props.problem(held.item, held.day) : null;
  return (
    <div className="cal-month" data-testid="calendar-month-grid">
      <p className="sr-only" aria-live="assertive">{said}</p>
      {props.days.slice(0, 7).map((d) => (
        <div key={`h${d}`} className="cal-month__name">{dayLabel(d, isAr, { weekday: 'short' })}</div>
      ))}
      {props.days.map((d) => {
        const list = byDay.get(d) ?? [];
        return (
          <div
            key={d}
            data-month-day={d}
            role="group"
            aria-label={`${dayLabel(d, isAr, { weekday: 'long', day: 'numeric', month: 'long' })} (${list.length})`}
            onClick={() => props.onDay(d)}
            className={`cal-month__day ${d.slice(0, 7) === props.month ? '' : 'is-outside'} ${d === props.today ? 'is-today' : ''} ${held?.day === d ? (refused ? 'is-refused' : 'is-target') : ''}`}
          >
            <button
              type="button"
              className="cal-month__num"
              onClick={(e) => {
                e.stopPropagation();
                props.onDay(d);
              }}
              aria-label={dayLabel(d, isAr, { day: 'numeric', month: 'long' })}
            >
              {Number(d.slice(8))}
            </button>
            {list.slice(0, 3).map((i) => (
              <div
                key={i.id}
                role="button"
                tabIndex={0}
                aria-label={cardName(i, isAr)}
                data-calendar-item={i.id}
                onPointerDown={(e) => i.movable && props.onChange && press(e, i)}
                onClick={(e) => {
                  e.stopPropagation();
                  props.onOpen(i.id, e.currentTarget.getBoundingClientRect());
                }}
                onKeyDown={(e) => onKey(e, i)}
                onBlur={() => held?.keyboard && setHeld(null)}
                className={`${cardClass(i)} is-chip ${held?.item.id === i.id ? 'is-lifted' : ''}`}
                style={cardColours(i)}
              >
                {!i.allDay && <span className="cal-card__time" dir="ltr">{minToTime(i.startMin)}</span>}
                <span className="truncate">{i.title}</span>
                <CardMarks item={i} />
              </div>
            ))}
            {list.length > 3 && <span className="cal-month__more">+{list.length - 3}</span>}
          </div>
        );
      })}
      {held && !held.keyboard && (
        <div className={`cal-card cal-carry ${refused ? 'is-refused' : ''}`} style={{ ...cardColours(held.item), left: held.at.x + 10, top: held.at.y + 10 }} aria-hidden="true">
          <span className="cal-card__title">{held.item.title}</span>
          <span className="cal-card__time">{refused ?? (held.day ? `${dayLabel(held.day, isAr, { weekday: 'short', day: 'numeric', month: 'short' })} ${minToTime(held.item.startMin)}` : '')}</span>
        </div>
      )}
    </div>
  );
}

/** A compact month: today, the visible days as a band, and a mark under busy days. */
export function MiniMonth(props: {
  isAr: boolean;
  month: string;
  today: string;
  weekStart: number;
  counts: Map<string, number>;
  visible?: { from: string; to: string };
  onMonth?: (month: string) => void;
  onTitle?: () => void;
  onDay: (date: string) => void;
}) {
  const { isAr, month } = props;
  const days = viewRange('month', `${month}-01`, props.weekStart).days;
  const most = Math.max(1, ...days.map((d) => props.counts.get(d) ?? 0));
  const turn = (n: number) => {
    const [y, m] = month.split('-').map(Number);
    props.onMonth?.(new Date(Date.UTC(y, m - 1 + n, 1)).toISOString().slice(0, 7));
  };
  const Prev = isAr ? ChevronRight : ChevronLeft;
  const Next = isAr ? ChevronLeft : ChevronRight;
  const name = dayLabel(`${month}-01`, isAr, props.onMonth ? { month: 'long', year: 'numeric' } : { month: 'long' });
  return (
    <div className="cal-mini">
      <div className="cal-mini__bar">
        {props.onTitle ? (
          <button type="button" onClick={props.onTitle} className="cal-mini__title">{name}</button>
        ) : (
          <span className="cal-mini__title">{name}</span>
        )}
        {props.onMonth && (
          <span className="flex">
            <button type="button" className="cal-icon" onClick={() => turn(-1)} aria-label={isAr ? 'الشهر السابق' : 'Previous month'}><Prev className="h-4 w-4" /></button>
            <button type="button" className="cal-icon" onClick={() => turn(1)} aria-label={isAr ? 'الشهر التالي' : 'Next month'}><Next className="h-4 w-4" /></button>
          </span>
        )}
      </div>
      <div className="cal-mini__grid">
        {days.slice(0, 7).map((d) => (
          <span key={`n${d}`} className="cal-mini__name">{dayLabel(d, isAr, { weekday: 'narrow' })}</span>
        ))}
        {days.map((d) => {
          const n = props.counts.get(d) ?? 0;
          const inMonth = d.slice(0, 7) === month;
          const band = props.visible && d >= props.visible.from && d <= props.visible.to;
          return (
            <button
              key={d}
              type="button"
              tabIndex={inMonth ? 0 : -1}
              onClick={() => props.onDay(d)}
              className={`cal-mini__day ${inMonth ? '' : 'is-outside'} ${d === props.today ? 'is-today' : ''} ${band ? 'is-band' : ''}`}
              aria-label={`${dayLabel(d, isAr, { day: 'numeric', month: 'long' })}${n ? ` (${n})` : ''}`}
              aria-current={d === props.today ? 'date' : undefined}
            >
              {Number(d.slice(8))}
              {n > 0 && inMonth && <i style={{ opacity: 0.35 + 0.65 * (n / most) }} />}
            </button>
          );
        })}
      </div>
    </div>
  );
}

export function BoardYear(props: { isAr: boolean; year: string; today: string; weekStart: number; counts: Map<string, number>; onDay: (d: string) => void; onMonth: (m: string) => void }) {
  return (
    <div className="cal-scroll cal-year" data-testid="calendar-year">
      {Array.from({ length: 12 }, (_, i) => `${props.year}-${String(i + 1).padStart(2, '0')}`).map((m) => (
        <MiniMonth key={m} isAr={props.isAr} month={m} today={props.today} weekStart={props.weekStart} counts={props.counts} onDay={props.onDay} onTitle={() => props.onMonth(m)} />
      ))}
    </div>
  );
}

export function BoardAgenda(props: { isAr: boolean; days: string[]; items: BoardItem[]; today: string; onOpen: (id: string, at: DOMRect) => void; empty: string }) {
  const { isAr } = props;
  const groups = props.days
    .map((d) => ({ d, list: props.items.filter((i) => i.date === d && i.kind !== 'busy').sort((a, b) => a.startMin - b.startMin) }))
    .filter((g) => g.list.length);
  if (!groups.length) return <p className="p-10 text-center text-sm text-[var(--text-soft)]">{props.empty}</p>;
  return (
    <div className="cal-scroll space-y-5 p-4" data-testid="calendar-agenda">
      {groups.map((g) => (
        <section key={g.d}>
          <h3 className={`mb-2 text-sm font-bold ${g.d === props.today ? 'text-[var(--accent-text)]' : 'text-[var(--text-strong)]'}`}>{dayLabel(g.d, isAr, { weekday: 'long', day: 'numeric', month: 'long' })}</h3>
          <ul className="space-y-1.5">
            {g.list.map((i) => (
              <li key={i.id}>
                <button type="button" onClick={(e) => props.onOpen(i.id, e.currentTarget.getBoundingClientRect())} className={`${cardClass(i)} cal-row`} style={cardColours(i)}>
                  <span className="w-24 shrink-0 text-start" dir="ltr">{i.allDay ? (isAr ? 'طوال اليوم' : 'All day') : spanText(i.startMin, i.endMin)}</span>
                  {i.place !== undefined && <span className="cal-card__place">#{i.place}</span>}
                  <span className="min-w-0 flex-1 truncate text-start font-bold">{i.title}</span>
                  {i.line && <span className="hidden max-w-[40%] truncate opacity-85 sm:inline">{i.line.label && <b>{i.line.label}</b>} {i.line.text}</span>}
                  <CardMarks item={i} />
                  {i.tone && <span className="cal-dot" data-tone={i.tone} title={i.statusName} />}
                </button>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}

/** Who is seen next. Drag (or Space and arrows) to change the order; the numbers on patients' slips stay. */
export function CallingOrder(props: { isAr: boolean; items: BoardItem[]; working: boolean; onOrder?: (ids: string[]) => void; onOpen: (id: string, at: DOMRect) => void }) {
  const { isAr } = props;
  const list = useRef<HTMLOListElement | null>(null);
  type Order = { id: string; ids: string[]; keyboard?: boolean };
  const [order, setOrderState] = useState<Order | null>(null);
  const orderRef = useRef<Order | null>(null);
  const setOrder = (o: Order | null) => {
    orderRef.current = o;
    setOrderState(o);
  };
  const base = props.items.map((i) => i.id);
  const ids = order?.ids ?? base;
  const byId = new Map(props.items.map((i) => [i.id, i]));

  const press = useCardDrag<string>({
    onStart: (id) => setOrder({ id, ids: base }),
    onMove: (id, at) => {
      const now = orderRef.current?.ids ?? base;
      // Counts the other rows whose middle is above the pointer.
      const to = Array.from(list.current?.children ?? []).filter((el, n) => {
        const r = el.getBoundingClientRect();
        return now[n] !== id && at.y > r.top + r.height / 2;
      }).length;
      const next = moveInList(now, id, to);
      if (next.join() !== now.join()) setOrder({ id, ids: next });
    },
    onEnd: (_, __, dropped) => {
      const o = orderRef.current;
      setOrder(null);
      if (dropped && o && o.ids.join() !== base.join()) props.onOrder?.(o.ids);
    },
  });
  const onKey = (e: React.KeyboardEvent, id: string) => {
    if (!props.onOrder || props.working) return;
    if (!order?.keyboard) {
      if (e.key !== ' ') return;
      e.preventDefault();
      setOrder({ id, ids: base, keyboard: true });
      return;
    }
    if (!['ArrowUp', 'ArrowDown', 'Enter', ' ', 'Escape'].includes(e.key)) return;
    e.preventDefault();
    if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
      const to = order.ids.indexOf(id) + (e.key === 'ArrowUp' ? -1 : 1);
      setOrder({ ...order, ids: moveInList(order.ids, id, to) });
      return;
    }
    setOrder(null);
    if (e.key !== 'Escape' && order.ids.join() !== base.join()) props.onOrder(order.ids);
  };
  if (!props.items.length) return <p className="px-1 text-xs text-[var(--text-faint)]">{isAr ? 'لا مرضى في هذا اليوم.' : 'No patients that day.'}</p>;
  return (
    <ol ref={list} className="space-y-1" aria-busy={props.working} data-testid="calling-order">
      {ids.map((id, n) => {
        const i = byId.get(id);
        if (!i) return null;
        return (
          <li
            key={id}
            className={`${cardClass({ ...i, fresh: false })} cal-row is-slim ${order?.id === id ? 'is-held' : ''}`}
            style={cardColours(i)}
            onPointerDown={(e) => props.onOrder && !props.working && press(e, id)}
          >
            {props.onOrder && (
              <button type="button" className="cal-grip" onKeyDown={(e) => onKey(e, id)} aria-label={isAr ? `ترتيب ${i.title}: ${n + 1}. المسافة ثم الأسهم للتغيير` : `Order of ${i.title}: ${n + 1}. Space, then arrows to change`}>
                <GripVertical className="h-3.5 w-3.5" />
              </button>
            )}
            <span className="cal-card__place">#{n + 1}</span>
            <button type="button" onClick={(e) => props.onOpen(id, e.currentTarget.getBoundingClientRect())} className="min-w-0 flex-1 truncate text-start font-bold">
              {i.title}
            </button>
            <CardMarks item={i} />
            <span dir="ltr" className="opacity-80">{minToTime(i.startMin)}</span>
          </li>
        );
      })}
    </ol>
  );
}
