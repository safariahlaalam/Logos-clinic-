'use client';

// What a calendar card is and how it looks, shared by every view.

import React from 'react';
import { Check, Link2, Repeat, Siren } from 'lucide-react';
import type { BoardCategory } from '@/lib/calendar/board';

export interface BoardItem {
  id: string;
  kind: 'visit' | 'event' | 'busy';
  date: string;
  /** Minutes from midnight. */
  startMin: number;
  endMin: number;
  allDay?: boolean;
  category: BoardCategory;
  title: string;
  /** Dx when diagnosed, else CC; or the place of a personal event. */
  line?: { label?: string; text: string } | null;
  /** Place in the day's calling order. */
  place?: number;
  initials?: string;
  movable?: boolean;
  /** Completed: quieter. Cancelled or missed: muted and struck through. */
  look?: 'quiet' | 'muted';
  /** Personal time that still allows bookings. */
  dashed?: boolean;
  followUp?: boolean;
  repeats?: boolean;
  confirmed?: boolean;
  tone?: 'live' | 'free' | 'alert' | 'critical' | 'accent';
  statusName?: string;
  /** Just booked or moved: glows once. */
  fresh?: boolean;
}

const pad = (n: number) => String(n).padStart(2, '0');
export const minToTime = (m: number) => `${pad(Math.floor(m / 60) % 24)}:${pad(m % 60)}`;
export const timeToMin = (t: string) => {
  const [h, m] = t.split(':').map(Number);
  return h * 60 + m;
};
export const spanText = (startMin: number, endMin: number) => `${minToTime(startMin)}–${minToTime(Math.min(endMin, 1439))}`;

export function dayLabel(date: string, isAr: boolean, opts: Intl.DateTimeFormatOptions) {
  const [y, m, d] = date.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d)).toLocaleDateString(isAr ? 'ar-IQ' : 'en-GB', { ...opts, timeZone: 'UTC' });
}

export const cardColours = (i: Pick<BoardItem, 'category'>): React.CSSProperties =>
  ({ '--card-bg': `var(--cat-${i.category}-bg)`, '--card-ink': `var(--cat-${i.category}-ink)`, '--card-mark': `var(--cat-${i.category}-mark)` }) as React.CSSProperties;

export const cardClass = (i: BoardItem): string =>
  `cal-card ${i.look === 'quiet' ? 'is-quiet' : ''} ${i.look === 'muted' ? 'is-muted' : ''} ${i.dashed ? 'is-dashed' : ''} ${i.fresh ? 'is-fresh' : ''}`;

export function CardMarks({ item: i }: { item: BoardItem }) {
  return (
    <>
      {i.category === 'priority' && <Siren className="h-3 w-3 shrink-0" strokeWidth={2} aria-hidden="true" />}
      {i.repeats ? <Repeat className="h-3 w-3 shrink-0 opacity-70" aria-hidden="true" /> : i.followUp && <Link2 className="h-3 w-3 shrink-0 opacity-70" aria-hidden="true" />}
      {i.confirmed && <Check className="h-3 w-3 shrink-0" strokeWidth={2.5} aria-hidden="true" />}
    </>
  );
}

export function cardName(i: BoardItem, isAr: boolean): string {
  return [
    i.place ? `#${i.place}` : '',
    i.title,
    i.allDay ? '' : spanText(i.startMin, i.endMin),
    i.line ? `${i.line.label ?? ''} ${i.line.text}`.trim() : '',
    i.statusName,
    i.repeats ? (isAr ? 'متكرر' : 'repeats') : '',
  ]
    .filter(Boolean)
    .join(isAr ? '، ' : ', ');
}

/** Places overlapping cards side by side within a day. */
export function layoutDay(items: BoardItem[]): Map<string, { col: number; cols: number }> {
  const out = new Map<string, { col: number; cols: number }>();
  const sorted = [...items].sort((a, b) => a.startMin - b.startMin || b.endMin - a.endMin);
  let cluster: BoardItem[] = [];
  let clusterEnd = -1;
  let columns: number[] = [];
  const flush = () => {
    for (const it of cluster) out.set(it.id, { col: out.get(it.id)!.col, cols: Math.max(1, columns.length) });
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
