'use client';

// One drag gesture for the whole calendar (grid cards, month chips, the calling
// order): mouse and pen drag at once, touch after a long press so the page still
// scrolls. Escape or a cancelled touch puts the card back.

import { useCallback, useEffect, useRef } from 'react';

export interface DragPoint {
  x: number;
  y: number;
}

export interface DragHandlers<T> {
  onStart: (what: T, at: DragPoint) => void;
  onMove: (what: T, at: DragPoint) => void;
  onEnd: (what: T, at: DragPoint, dropped: boolean) => void;
}

const LONG_PRESS_MS = 320;

export function useCardDrag<T>(handlers: DragHandlers<T>) {
  const latest = useRef(handlers);
  latest.current = handlers;
  const stop = useRef<(() => void) | null>(null);
  useEffect(() => () => stop.current?.(), []);

  return useCallback((e: React.PointerEvent, what: T) => {
    if (e.button !== 0 || stop.current) return;
    const id = e.pointerId;
    const touch = e.pointerType === 'touch';
    const source = e.target as HTMLElement;
    const from = { x: e.clientX, y: e.clientY };
    let at = from;
    let active = false;

    const begin = () => {
      active = true;
      document.documentElement.classList.add('is-card-dragging');
      latest.current.onStart(what, from);
      latest.current.onMove(what, at);
    };
    const timer = touch ? window.setTimeout(begin, LONG_PRESS_MS) : 0;

    const finish = (dropped: boolean) => {
      window.clearTimeout(timer);
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
      window.removeEventListener('pointercancel', cancel);
      window.removeEventListener('keydown', key, true);
      window.removeEventListener('contextmenu', menu, true);
      source.removeEventListener('touchmove', hold);
      document.documentElement.classList.remove('is-card-dragging');
      stop.current = null;
      if (!active) return;
      // The click that follows a drop is not a request to open the card.
      const swallow = (ev: Event) => {
        ev.stopPropagation();
        ev.preventDefault();
      };
      window.addEventListener('click', swallow, { capture: true, once: true });
      window.setTimeout(() => window.removeEventListener('click', swallow, true), 60);
      latest.current.onEnd(what, at, dropped);
    };
    const move = (ev: PointerEvent) => {
      if (ev.pointerId !== id) return;
      at = { x: ev.clientX, y: ev.clientY };
      if (active) return latest.current.onMove(what, at);
      const far = Math.hypot(at.x - from.x, at.y - from.y);
      if (touch && far > 10) finish(false);
      else if (!touch && far > 4) begin();
    };
    const up = (ev: PointerEvent) => {
      if (ev.pointerId === id) finish(true);
    };
    const cancel = (ev: PointerEvent) => {
      if (ev.pointerId === id) finish(false);
    };
    const key = (ev: KeyboardEvent) => {
      if (ev.key !== 'Escape' || !active) return;
      ev.stopPropagation();
      finish(false);
    };
    const menu = (ev: Event) => {
      if (touch) ev.preventDefault();
    };
    // Held on the pressed element itself, which keeps receiving the touch even if the week changes under it.
    const hold = (ev: TouchEvent) => {
      if (active) ev.preventDefault();
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
    window.addEventListener('pointercancel', cancel);
    window.addEventListener('keydown', key, true);
    window.addEventListener('contextmenu', menu, true);
    source.addEventListener('touchmove', hold, { passive: false });
    stop.current = () => finish(false);
  }, []);
}
