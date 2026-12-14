'use client';

// Day, 3-day and week views: tall day headers over a time grid. Cards move and
// stretch by mouse, touch (long press) or keyboard, in steps, with a ghost that
// shows the new time and why a place cannot be used.

import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { movedSpan, resizedSpan, type Span } from '@/lib/calendar/board';
import { addDays } from '@/lib/scheduling/schedule';
import { CardMarks, cardClass, cardColours, cardName, dayLabel, layoutDay, minToTime, spanText, type BoardItem } from './BoardCard';
import { useCardDrag, type DragPoint } from './useCardDrag';

type Mode = 'move' | 'resize';
interface Held {
  item: BoardItem;
  mode: Mode;
  span: Span;
  /** Minutes between the card's start and the point it was grabbed at. */
  grab: number;
  keyboard?: boolean;
}

export interface BoardGridProps {
  isAr: boolean;
  days: string[];
  items: BoardItem[];
  hours: { from: number; to: number };
  closed: (date: string) => Array<[number, number]>;
  today: string;
  nowMin: number;
  snap: number;
  hourPx: number;
  zone: string;
  selectedId?: string | null;
  onSlot?: (date: string, minute: number, at: DOMRect) => void;
  onOpen: (id: string, at: DOMRect) => void;
  onChange?: (id: string, to: Span) => void;
  /** Why a card cannot go there, or null. The server checks again. */
  problem: (item: BoardItem, to: Span) => string | null;
  /** Holding a card at the side edge turns the page. */
  onPage: (dir: 1 | -1) => void;
  onDay: (date: string) => void;
}

const EDGE = 44;
const spanOf = (i: BoardItem): Span => ({ date: i.date, startMin: i.startMin, endMin: i.endMin });
const sameSpan = (a: Span, b: Span) => a.date === b.date && a.startMin === b.startMin && a.endMin === b.endMin;

export function BoardGrid(props: BoardGridProps) {
  const { isAr, days, items, hours, snap, hourPx } = props;
  const T = (ar: string, en: string) => (isAr ? ar : en);
  const scroller = useRef<HTMLDivElement | null>(null);
  const columns = useRef(new Map<string, HTMLDivElement>());
  const [held, setHeldState] = useState<Held | null>(null);
  const heldRef = useRef<Held | null>(null);
  const setHeld = (h: Held | null) => {
    heldRef.current = h;
    setHeldState(h);
  };
  const [said, setSaid] = useState('');
  const point = useRef<DragPoint | null>(null);
  const pageAt = useRef(0);
  const origin = hours.from * 60;
  const height = (hours.to - hours.from) * hourPx;
  const px = (min: number) => ((min - origin) * hourPx) / 60;

  const byDay = useMemo(() => {
    const m = new Map<string, BoardItem[]>(days.map((d) => [d, []]));
    for (const i of items) m.get(i.date)?.push(i);
    return m;
  }, [days, items]);
  const allDay = items.filter((i) => i.allDay && byDay.has(i.date));

  // Open at the current hour (or the first visit), once per set of days.
  const opened = useRef('');
  useLayoutEffect(() => {
    const el = scroller.current;
    const key = `${days[0]}:${days.length}`;
    if (!el || opened.current === key || heldRef.current) return;
    opened.current = key;
    const first = Math.min(...items.filter((i) => !i.allDay && i.kind !== 'busy' && byDay.has(i.date)).map((i) => i.startMin), origin + 600);
    el.scrollTop = Math.max(0, px(days.includes(props.today) ? props.nowMin : first) - el.clientHeight * 0.3);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [days, origin, hourPx]);

  const minuteAt = (date: string, y: number) => {
    const el = columns.current.get(date);
    return el ? origin + ((y - el.getBoundingClientRect().top) / hourPx) * 60 : origin;
  };
  const follow = () => {
    const h = heldRef.current;
    const p = point.current;
    if (!h || !p || h.keyboard) return;
    let date = h.span.date;
    if (h.mode === 'move') {
      columns.current.forEach((el, d) => {
        const r = el.getBoundingClientRect();
        if (p.x >= r.left && p.x < r.right) date = d;
      });
      // The week turned under the card: stay on a day that is on screen.
      if (!columns.current.has(date)) date = days[0];
    }
    const span = h.mode === 'move' ? movedSpan(spanOf(h.item), date, minuteAt(date, p.y) - h.grab, snap) : resizedSpan(spanOf(h.item), minuteAt(date, p.y), snap);
    if (!sameSpan(span, h.span)) setHeld({ ...h, span });
  };
  const followRef = useRef(follow);
  followRef.current = follow;
  useEffect(() => followRef.current(), [days]);

  // While a card is held near an edge the grid scrolls, or turns to the next days.
  const dragging = Boolean(held && !held.keyboard);
  const onPage = useRef(props.onPage);
  onPage.current = props.onPage;
  useEffect(() => {
    if (!dragging) return;
    let raf = 0;
    const tick = (now: number) => {
      const el = scroller.current;
      const p = point.current;
      if (el && p) {
        const r = el.getBoundingClientRect();
        const top = r.top + EDGE + 60;
        const pull = p.y < top ? p.y - top : p.y > r.bottom - EDGE ? p.y - (r.bottom - EDGE) : 0;
        if (pull) {
          el.scrollTop += Math.max(-14, Math.min(14, pull / 4));
          followRef.current();
        }
        const side = p.x < r.left + 18 ? -1 : p.x > r.right - 18 ? 1 : 0;
        if (!side || heldRef.current?.mode !== 'move') pageAt.current = 0;
        else if (!pageAt.current) pageAt.current = now + 700;
        else if (now > pageAt.current) {
          pageAt.current = now + 1100;
          onPage.current((isAr ? -side : side) as 1 | -1);
        }
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [dragging, isAr]);

  const commit = (h: Held) => {
    if (!sameSpan(h.span, spanOf(h.item))) props.onChange?.(h.item.id, h.span);
  };

  const press = useCardDrag<{ item: BoardItem; mode: Mode }>({
    onStart: ({ item, mode }, at) => {
      point.current = at;
      setHeld({ item, mode, span: spanOf(item), grab: minuteAt(item.date, at.y) - item.startMin });
    },
    onMove: (_, at) => {
      point.current = at;
      followRef.current();
    },
    onEnd: (_, __, dropped) => {
      const h = heldRef.current;
      setHeld(null);
      point.current = null;
      pageAt.current = 0;
      if (h && dropped) commit(h);
    },
  });

  const onKey = (e: React.KeyboardEvent<HTMLElement>, item: BoardItem) => {
    const h = heldRef.current;
    if (!h) {
      if (e.key === 'Enter') {
        e.preventDefault();
        props.onOpen(item.id, e.currentTarget.getBoundingClientRect());
      } else if (e.key === ' ') {
        e.preventDefault();
        if (!item.movable || !props.onChange) return;
        setHeld({ item, mode: 'move', span: spanOf(item), grab: 0, keyboard: true });
        setSaid(T('رُفع الموعد. الأسهم للنقل، Shift مع السهمين لتغيير المدة، Enter للتثبيت، Escape للتراجع.', 'Picked up. Arrows move it, Shift with up and down changes its length, Enter drops it, Escape puts it back.'));
      }
      return;
    }
    if (!h.keyboard) return;
    const side = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0;
    const down = e.key === 'ArrowDown' ? 1 : e.key === 'ArrowUp' ? -1 : 0;
    const drop = e.key === 'Enter' || e.key === ' ';
    if (!side && !down && !drop && e.key !== 'Escape') return;
    e.preventDefault();
    e.stopPropagation();
    if (drop || e.key === 'Escape') {
      setHeld(null);
      if (drop) commit(h);
      else setSaid(T('عاد الموعد إلى مكانه.', 'Put back.'));
      return;
    }
    let span: Span;
    if (down && e.shiftKey) span = resizedSpan(h.span, h.span.endMin + down * snap, snap);
    else if (down) span = movedSpan(h.span, h.span.date, h.span.startMin + down * snap, snap);
    else {
      const date = addDays(h.span.date, isAr ? -side : side);
      // The card being moved must stay on screen, so the keyboard moves within the shown days.
      if (!days.includes(date)) return setSaid(T('آخر يوم معروض.', 'Last day shown.'));
      span = { ...h.span, date };
    }
    setHeld({ ...h, span });
    const why = props.problem(item, span);
    setSaid(`${dayLabel(span.date, isAr, { weekday: 'long', day: 'numeric', month: 'long' })} ${spanText(span.startMin, span.endMin)}${why ? `. ${why}` : ''}`);
  };

  const dense = days.length > 1;
  const minColumn = days.length > 3 ? 108 : dense ? 92 : 180;
  const problem = held ? props.problem(held.item, held.span) : null;

  return (
    <div className="cal-scroll" ref={scroller} data-testid="calendar-time-grid">
      <p className="sr-only" aria-live="assertive">{said}</p>
      <div style={{ display: 'grid', gridTemplateColumns: `52px repeat(${days.length}, minmax(${minColumn}px, 1fr))`, minWidth: days.length > 3 ? 820 : undefined }}>
        <div className="cal-head cal-corner">
          <span className="cal-zone" dir="ltr">{props.zone}</span>
        </div>
        {days.map((d) => {
          const n = (byDay.get(d) ?? []).filter((i) => i.kind === 'visit' && i.look !== 'muted').length;
          return (
            <div key={d} className="cal-head">
              <button type="button" onClick={() => props.onDay(d)} className={`cal-day ${d === props.today ? 'is-today' : ''}`} aria-current={d === props.today ? 'date' : undefined}>
                <span className="cal-day__name">{dayLabel(d, isAr, { weekday: dense && !isAr ? 'short' : 'long' })}</span>
                <span className="cal-day__num">{Number(d.slice(8))}</span>
                <span className="cal-day__count">{n > 0 ? T(`${n} زيارة`, `${n} visit${n === 1 ? '' : 's'}`) : ' '}</span>
              </button>
            </div>
          );
        })}
        {allDay.length > 0 && (
          <>
            <div className="cal-allday cal-hour-label">{T('طوال اليوم', 'All day')}</div>
            {days.map((d) => (
              <div key={d} className="cal-allday">
                {allDay
                  .filter((i) => i.date === d)
                  .map((i) => (
                    <button key={i.id} type="button" onClick={(e) => props.onOpen(i.id, e.currentTarget.getBoundingClientRect())} className={`${cardClass(i)} is-chip`} style={cardColours(i)}>
                      <span className="truncate">{i.title}</span>
                    </button>
                  ))}
              </div>
            ))}
          </>
        )}

        <div className="relative" style={{ height }}>
          {Array.from({ length: hours.to - hours.from }, (_, h) => (
            <div key={h} className="cal-hour-label absolute inset-x-0" style={{ top: h * hourPx - 7 }} dir="ltr">
              {h === 0 ? '' : minToTime((hours.from + h) * 60)}
            </div>
          ))}
        </div>
        {days.map((d) => {
          const list = (byDay.get(d) ?? []).filter((i) => !i.allDay);
          const cards = list.filter((i) => i.kind !== 'busy');
          const pos = layoutDay(cards);
          return (
            <div
              key={d}
              ref={(el) => {
                if (el) columns.current.set(d, el);
                else columns.current.delete(d);
              }}
              className={`cal-col ${d === props.today ? 'is-today' : ''} ${held?.span.date === d ? 'is-target' : ''}`}
              style={{ height, '--hour': `${hourPx}px` } as React.CSSProperties}
              data-date={d}
              onClick={(e) => {
                if (e.target !== e.currentTarget || !props.onSlot) return;
                const step = Math.max(15, snap);
                const minute = Math.max(origin, Math.min(1440 - step, Math.floor(minuteAt(d, e.clientY) / step) * step));
                const r = e.currentTarget.getBoundingClientRect();
                props.onSlot(d, minute, new DOMRect(r.left, r.top + px(minute), r.width, (step * hourPx) / 60));
              }}
            >
              {props.closed(d).map(([s, e]) => {
                const a = Math.max(s, origin);
                const b = Math.min(e, hours.to * 60);
                return b > a ? <div key={s} className="cal-closed" style={{ top: px(a), height: ((b - a) * hourPx) / 60 }} /> : null;
              })}
              {list
                .filter((i) => i.kind === 'busy')
                .map((i) => (
                  <div key={i.id} className="cal-busy" style={{ top: px(i.startMin), height: Math.max(8, ((i.endMin - i.startMin) * hourPx) / 60) }} title={i.title}>
                    {i.title}
                  </div>
                ))}
              {cards.map((i) => {
                const p = pos.get(i.id)!;
                const h = Math.max(19, ((Math.min(i.endMin, hours.to * 60) - i.startMin) * hourPx) / 60 - 2);
                const mine = held?.item.id === i.id;
                const canMove = Boolean(i.movable && props.onChange);
                return (
                  <div
                    key={i.id}
                    role="button"
                    tabIndex={0}
                    aria-label={cardName(i, isAr)}
                    aria-roledescription={canMove ? T('موعد قابل للنقل، اضغط المسافة لرفعه', 'movable visit, press Space to pick up') : undefined}
                    className={`${cardClass(i)} ${mine ? 'is-lifted' : ''} ${props.selectedId === i.id ? 'is-selected' : ''} ${h < 34 ? 'is-short' : ''}`}
                    style={{
                      ...cardColours(i),
                      top: px(i.startMin),
                      height: h,
                      insetInlineStart: `calc(${(p.col / p.cols) * 100}% + 3px)`,
                      width: `calc(${100 / p.cols}% - 6px)`,
                      cursor: canMove ? 'grab' : 'pointer',
                    }}
                    data-calendar-item={i.id}
                    onPointerDown={(e) => canMove && press(e, { item: i, mode: 'move' })}
                    onClick={(e) => props.onOpen(i.id, e.currentTarget.getBoundingClientRect())}
                    onKeyDown={(e) => onKey(e, i)}
                    onBlur={() => heldRef.current?.keyboard && setHeld(null)}
                  >
                    <span className="cal-card__top">
                      {i.place !== undefined && <span className="cal-card__place">#{i.place}</span>}
                      <span className="cal-card__title">{i.title}</span>
                      <CardMarks item={i} />
                      {h < 34 && <span className="cal-card__time" dir="ltr">{minToTime(i.startMin)}</span>}
                    </span>
                    {h >= 34 && (
                      <span className="cal-card__time" dir="ltr">
                        {spanText(i.startMin, i.endMin)}
                      </span>
                    )}
                    {h >= 50 && i.line && (
                      <span className="cal-card__line">
                        {i.line.label && <b>{i.line.label}</b>} {i.line.text}
                      </span>
                    )}
                    {h >= 70 && (i.statusName || i.initials) && (
                      <span className="cal-card__foot">
                        {i.initials && <span className="cal-avatar is-tiny">{i.initials}</span>}
                        {i.tone && <span className="cal-dot" data-tone={i.tone} />}
                        <span className="truncate">{i.statusName}</span>
                      </span>
                    )}
                    {canMove && (
                      <span
                        className="cal-card__grip"
                        onPointerDown={(e) => {
                          e.stopPropagation();
                          press(e, { item: i, mode: 'resize' });
                        }}
                        onClick={(e) => e.stopPropagation()}
                      />
                    )}
                  </div>
                );
              })}
              {held && held.span.date === d && (
                <div
                  className={`cal-card cal-ghost ${problem ? 'is-refused' : ''}`}
                  style={{ ...cardColours(held.item), transform: `translateY(${px(held.span.startMin)}px)`, height: Math.max(19, ((held.span.endMin - held.span.startMin) * hourPx) / 60 - 2) }}
                  aria-hidden="true"
                >
                  <span className="cal-card__title">{held.item.title}</span>
                  <span className="cal-tip">
                    <span dir="ltr">{spanText(held.span.startMin, held.span.endMin)}</span>
                    {problem && <span> · {problem}</span>}
                  </span>
                </div>
              )}
              {d === props.today && props.nowMin >= origin && props.nowMin <= hours.to * 60 && (
                <div className="cal-now" style={{ top: px(props.nowMin) }} aria-hidden="true">
                  <span dir="ltr">{minToTime(props.nowMin)}</span>
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
