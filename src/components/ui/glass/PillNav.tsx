'use client';

// A navigation group with one pill that travels to the active row.
// Rows are ordinary buttons marked data-nav-row and data-active="true|false";
// the pill measures the active row and glides there (spring from motion.ts).
// Works vertically (sidebar) and horizontally (tabs, phone tab bar), LTR or RTL.

import React, { useCallback, useLayoutEffect, useRef } from 'react';

export function PillNav({
  children,
  className = '',
  orientation = 'vertical',
  as: Tag = 'nav',
  ...rest
}: {
  children: React.ReactNode;
  className?: string;
  orientation?: 'vertical' | 'horizontal';
  as?: 'nav' | 'div';
} & Omit<React.HTMLAttributes<HTMLElement>, 'children' | 'className'>) {
  const ref = useRef<HTMLElement | null>(null);
  const pillRef = useRef<HTMLSpanElement | null>(null);
  const placed = useRef(false);

  const place = useCallback(() => {
    const root = ref.current;
    const pill = pillRef.current;
    if (!root || !pill) return;
    const active = root.querySelector<HTMLElement>('[data-nav-row][data-active="true"]');
    if (!active || active.offsetParent === null) {
      pill.classList.remove('is-ready');
      placed.current = false;
      return;
    }
    const r = root.getBoundingClientRect();
    const a = active.getBoundingClientRect();
    // Offsets are from the padding box, so the group's own border is taken off.
    const bx = root.clientLeft;
    const by = root.clientTop;
    const x = a.left - r.left - bx + root.scrollLeft;
    const y = a.top - r.top - by + root.scrollTop;
    // The pill is anchored at inline-start; in RTL that is the right edge.
    const rtl = getComputedStyle(root).direction === 'rtl';
    const inlineOffset = rtl ? -(r.right - a.right - bx - root.scrollLeft) : x;
    if (!placed.current) {
      // First placement: appear in place without gliding from the corner.
      pill.style.transition = 'none';
    }
    pill.style.width = `${a.width}px`;
    pill.style.height = `${a.height}px`;
    pill.style.transform = `translate(${inlineOffset}px, ${y}px)`;
    if (!placed.current) {
      void pill.offsetWidth;
      pill.style.transition = '';
      placed.current = true;
    }
    pill.classList.add('is-ready');
  }, []);

  useLayoutEffect(() => {
    place();
  });

  useLayoutEffect(() => {
    const root = ref.current;
    if (!root) return;
    const ro = new ResizeObserver(() => place());
    ro.observe(root);
    const mo = new MutationObserver(() => place());
    mo.observe(root, { subtree: true, attributes: true, attributeFilter: ['data-active'], childList: true });
    return () => {
      ro.disconnect();
      mo.disconnect();
    };
  }, [place]);

  return (
    <Tag
      ref={ref as React.Ref<HTMLElement & HTMLDivElement>}
      className={`pill-nav ${orientation === 'horizontal' ? 'pill-nav--tabs' : ''} ${className}`}
      {...rest}
    >
      <span ref={pillRef} className="pill-nav__pill" aria-hidden="true" />
      {children}
    </Tag>
  );
}
