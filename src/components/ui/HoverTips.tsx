'use client';

// One shared hover card for the whole app. Any element with data-tip (a name)
// and/or data-tip-sub (one line saying what it does) shows it after a short
// pause on hover or keyboard focus. Side-menu rows ([data-nav-row]) use their
// own label as the name. The card is drawn outside every scroll box, so the
// side menu's clipping never cuts it.

import React, { useEffect, useRef, useState } from 'react';

const SHOW_DELAY = 280;
const TARGET = '[data-tip], [data-tip-sub], [data-nav-row]';

interface Tip {
  title: string;
  sub: string;
  x: number;
  y: number;
  side: 'start' | 'end' | 'below';
}

function labelOf(el: HTMLElement): string {
  if (el.dataset.tip) return el.dataset.tip;
  const span = el.querySelector(':scope > span');
  return (span?.textContent ?? el.getAttribute('aria-label') ?? '').trim();
}

function place(el: HTMLElement): Pick<Tip, 'x' | 'y' | 'side'> {
  const r = el.getBoundingClientRect();
  if (el.matches('[data-nav-row]')) {
    // Side menu: beside the row, towards the middle of the screen.
    const towardsLeft = r.left + r.width / 2 > window.innerWidth / 2;
    return { x: towardsLeft ? r.left - 10 : r.right + 10, y: r.top + r.height / 2, side: towardsLeft ? 'start' : 'end' };
  }
  return { x: r.left + r.width / 2, y: r.bottom + 8, side: 'below' };
}

export function HoverTips() {
  const [tip, setTip] = useState<Tip | null>(null);
  const timer = useRef<number>(0);
  const current = useRef<HTMLElement | null>(null);

  useEffect(() => {
    const hide = () => {
      window.clearTimeout(timer.current);
      current.current?.removeAttribute('aria-describedby');
      current.current = null;
      setTip(null);
    };
    const show = (el: HTMLElement) => {
      if (current.current === el) return;
      hide();
      const title = labelOf(el);
      const sub = el.dataset.tipSub ?? '';
      if (!title && !sub) return;
      current.current = el;
      timer.current = window.setTimeout(() => {
        if (current.current !== el || !el.isConnected) return;
        el.setAttribute('aria-describedby', 'logos-hover-tip');
        setTip({ title, sub, ...place(el) });
      }, SHOW_DELAY);
    };
    const canHover = window.matchMedia('(hover: hover)');
    const onOver = (e: PointerEvent) => {
      if (!canHover.matches || e.pointerType === 'touch') return;
      const el = (e.target as Element | null)?.closest<HTMLElement>(TARGET);
      if (el) show(el);
      else if (current.current) hide();
    };
    const onFocus = (e: FocusEvent) => {
      const el = (e.target as Element | null)?.closest<HTMLElement>(TARGET);
      if (el && el.matches(':focus-visible')) show(el);
    };
    document.addEventListener('pointerover', onOver);
    document.addEventListener('focusin', onFocus);
    document.addEventListener('focusout', hide);
    document.addEventListener('pointerdown', hide);
    window.addEventListener('scroll', hide, true);
    window.addEventListener('blur', hide);
    return () => {
      hide();
      document.removeEventListener('pointerover', onOver);
      document.removeEventListener('focusin', onFocus);
      document.removeEventListener('focusout', hide);
      document.removeEventListener('pointerdown', hide);
      window.removeEventListener('scroll', hide, true);
      window.removeEventListener('blur', hide);
    };
  }, []);

  if (!tip) return null;
  return (
    <div id="logos-hover-tip" role="tooltip" className="hover-tip" data-side={tip.side} style={{ left: tip.x, top: tip.y }}>
      {tip.title && <span className="hover-tip__title">{tip.title}</span>}
      {tip.sub && <span className="hover-tip__sub">{tip.sub}</span>}
    </div>
  );
}
