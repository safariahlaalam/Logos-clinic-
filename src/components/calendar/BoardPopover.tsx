'use client';

// A card that opens next to what was pressed (a sheet from below on phones),
// and the plain dialog used for decisions. Both close with Escape and give the
// focus back to where it was.

import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { X } from 'lucide-react';

const FOCUSABLE = 'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

function useDialogKeys(box: React.RefObject<HTMLElement | null>, onClose: () => void) {
  const close = useRef(onClose);
  close.current = onClose;
  useEffect(() => {
    const before = document.activeElement as HTMLElement | null;
    const el = box.current;
    if (el && !el.contains(document.activeElement)) (el.querySelector<HTMLElement>('[data-autofocus]') ?? el).focus({ preventScroll: true });
    const onKey = (e: KeyboardEvent) => {
      // Only the dialog on top answers.
      const all = document.querySelectorAll('[data-board-dialog]');
      if (!el || all[all.length - 1] !== el) return;
      if (e.key === 'Escape') {
        e.stopPropagation();
        close.current();
      }
      if (e.key !== 'Tab') return;
      const items = Array.from(el.querySelectorAll<HTMLElement>(FOCUSABLE)).filter((x) => x.offsetParent !== null);
      if (!items.length) return;
      const [first, last] = [items[0], items[items.length - 1]];
      const inside = el.contains(document.activeElement);
      if (e.shiftKey && (!inside || document.activeElement === first || document.activeElement === el)) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && (!inside || document.activeElement === last)) {
        e.preventDefault();
        first.focus();
      }
    };
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('keydown', onKey);
      if (before?.isConnected) before.focus({ preventScroll: true });
    };
  }, [box]);
}

interface Common {
  isAr: boolean;
  title: React.ReactNode;
  testId?: string;
  vars?: React.CSSProperties;
  onClose: () => void;
  children: React.ReactNode;
}

function Head({ isAr, title, onClose }: Pick<Common, 'isAr' | 'title' | 'onClose'>) {
  return (
    <div className="flex items-start justify-between gap-3">
      <h3 className="min-w-0 text-base font-bold text-[var(--text-strong)]">{title}</h3>
      <button type="button" className="cal-icon -me-1 -mt-1" onClick={onClose} aria-label={isAr ? 'إغلاق' : 'Close'}>
        <X className="h-4 w-4" />
      </button>
    </div>
  );
}

export function BoardPopover({ anchor, width = 380, ...p }: Common & { anchor: DOMRect | null; width?: number }) {
  const box = useRef<HTMLDivElement | null>(null);
  const [at, setAt] = useState<{ left: number; top: number } | null>(null);
  const [sheet, setSheet] = useState(false);
  useDialogKeys(box, p.onClose);

  useLayoutEffect(() => {
    const el = box.current;
    if (!el) return;
    const place = () => {
      const phone = window.innerWidth < 640;
      setSheet(phone);
      if (phone) return setAt(null);
      const w = el.offsetWidth;
      const h = el.offsetHeight;
      const a = anchor ?? new DOMRect(window.innerWidth / 2, window.innerHeight / 2 - h / 2, 0, 0);
      const right = a.right + 12;
      const left = a.left - w - 12;
      const x = right + w < window.innerWidth - 12 ? right : left > 12 ? left : (window.innerWidth - w) / 2;
      setAt({ left: x, top: Math.max(12, Math.min(window.innerHeight - h - 12, a.top - 24)) });
    };
    place();
    const ro = new ResizeObserver(place);
    ro.observe(el);
    window.addEventListener('resize', place);
    return () => {
      ro.disconnect();
      window.removeEventListener('resize', place);
    };
  }, [anchor]);

  return createPortal(
    <div className={`cal-layer ${sheet ? 'glass-backdrop is-sheet' : ''}`} dir={p.isAr ? 'rtl' : 'ltr'} style={p.vars} onMouseDown={(e) => e.target === e.currentTarget && p.onClose()}>
      <div
        ref={box}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        data-board-dialog
        data-testid={p.testId}
        className="glass-island glass-sheet cal-popover"
        style={sheet ? undefined : { width, left: at?.left ?? 0, top: at?.top ?? 0, visibility: at ? 'visible' : 'hidden' }}
      >
        <Head isAr={p.isAr} title={p.title} onClose={p.onClose} />
        {p.children}
      </div>
    </div>,
    document.body
  );
}

export function BoardDialog({ wide, ...p }: Common & { wide?: boolean }) {
  const box = useRef<HTMLDivElement | null>(null);
  useDialogKeys(box, p.onClose);
  return createPortal(
    <div className="glass-backdrop fixed inset-0 z-[70] flex items-center justify-center p-4" dir={p.isAr ? 'rtl' : 'ltr'} style={p.vars} onMouseDown={(e) => e.target === e.currentTarget && p.onClose()}>
      <div ref={box} tabIndex={-1} role="dialog" aria-modal="true" data-board-dialog data-testid={p.testId} className={`glass-island max-h-[90vh] w-full space-y-4 overflow-y-auto p-5 ${wide ? 'max-w-lg' : 'max-w-md'}`}>
        <Head isAr={p.isAr} title={p.title} onClose={p.onClose} />
        {p.children}
      </div>
    </div>,
    document.body
  );
}

/** A row of choices with the travelling accent. */
export function Choice<V extends string>(props: { label: string; value: V; options: Array<[V, string]>; onChange: (v: V) => void; disabled?: boolean }) {
  return (
    <div role="radiogroup" aria-label={props.label} className="flex flex-wrap gap-1.5">
      {props.options.map(([v, name]) => (
        <button key={v} type="button" role="radio" aria-checked={props.value === v} disabled={props.disabled} onClick={() => props.onChange(v)} className={`glass-chip ${props.value === v ? 'is-selected' : ''}`}>
          {name}
        </button>
      ))}
    </div>
  );
}
