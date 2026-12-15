'use client';

// The overview's circular hero: today's clinic as a living clock.
// A 12-hour face with numerals, minute ticks and hour/minute/second hands.
// Every booking sits at its time: morning on the outer rim, afternoon and
// evening on an inner ring, coloured by its state; a pill switcher on the
// side filters them.
// Inside, a slow field of light strokes drifts around the centre. Colours are
// read from the theme tokens, so it recolours with the theme. With reduced
// motion it draws one still frame; it pauses when hidden or off screen.
//
// The "instrument" variant (interface styles) is the same clock drawn as a
// monitoring dial: no glow or drifting light, the bookings ring split by
// state, an inner ring for the share of the day done, a needle for now, and
// the figures that matter in the centre and in readout cells below.

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { prefersReducedMotion } from '@/lib/ui/motion';

export type PulseState = 'done' | 'waiting' | 'consult' | 'booked' | 'missed';

export interface PulseVisit {
  id: string;
  /** "HH:MM" */
  time: string;
  state: PulseState;
  queue?: number;
}

export interface PulseCallout {
  /** Where on the rim it points, "HH:MM"; omitted = listed under the clock. */
  time?: string;
  label: string;
  value?: string;
  tone?: 'accent' | 'live' | 'alert' | 'critical' | 'neutral';
}

export type PulseFocus = 'all' | PulseState;

/** Figures shown by the instrument variant; all text comes translated from the caller. */
export interface PulseReadout {
  /** The large centre figure (patients still to be seen) and its label. */
  main: string;
  mainLabel: string;
  /** One line under it, e.g. "4 of 18 done". */
  sub: string;
  /** Share of the day done, 0..1, drawn as the inner ring. */
  progress: number;
  cells: Array<{ label: string; value: string; tone: 'live' | 'alert' | 'critical' | 'accent' | 'neutral' }>;
}

export interface PulseLabels {
  /** Labels for the side switcher, in display order. */
  filters: Array<{ id: PulseFocus; label: string }>;
  /** BCP-47 locale for the digital time and date. */
  locale: string;
  switcherLabel: string;
}

const toMin = (t: string) => {
  const m = /^(\d{1,2}):(\d{2})/.exec(t);
  return m ? Number(m[1]) * 60 + Number(m[2]) : null;
};

type RGB = [number, number, number];
interface Palette {
  accent: RGB;
  ink: RGB;
  live: RGB;
  alert: RGB;
  critical: RGB;
}

/** Resolves CSS variables (including color-mix) to concrete rgb() strings. */
function readPalette(el: HTMLElement): Palette {
  const probe = document.createElement('span');
  probe.style.display = 'none';
  el.appendChild(probe);
  const get = (v: string) => {
    probe.style.color = `var(${v})`;
    return getComputedStyle(probe).color;
  };
  const p: Palette = {
    accent: rgbOf(get('--clinic-accent')),
    ink: rgbOf(get('--clinic-ink')),
    live: rgbOf(get('--status-live')),
    alert: rgbOf(get('--status-alert')),
    critical: rgbOf(get('--status-critical')),
  };
  probe.remove();
  return p;
}

/** Any CSS colour (rgb, oklab, color-mix result…) → [r, g, b] 0–255, by painting one pixel. */
let pixel: CanvasRenderingContext2D | null = null;
function rgbOf(c: string): RGB {
  if (!pixel) pixel = document.createElement('canvas').getContext('2d', { willReadFrequently: true });
  if (!pixel) return [128, 128, 128];
  pixel.clearRect(0, 0, 1, 1);
  pixel.fillStyle = '#808080';
  pixel.fillStyle = c;
  pixel.fillRect(0, 0, 1, 1);
  const d = pixel.getImageData(0, 0, 1, 1).data;
  return [d[0], d[1], d[2]];
}
/** Rim radius as a share of the canvas; leaves room for the ticks, particles and the day arc. */
const RIM = 0.395;
/** Legend colours; the canvas paints the same tokens. */
const STATE_COLOUR: Record<PulseState, string> = {
  done: 'var(--clinic-accent)',
  consult: 'var(--status-live)',
  waiting: 'var(--status-alert)',
  booked: 'color-mix(in oklab, var(--clinic-ink) 50%, transparent)',
  missed: 'var(--status-critical)',
};
const ARC_ORDER: PulseState[] = ['done', 'consult', 'waiting', 'booked', 'missed'];
const READOUT_TONE: Record<PulseReadout['cells'][number]['tone'], string> = {
  live: 'var(--status-live)',
  alert: 'var(--status-alert)',
  critical: 'var(--status-critical)',
  accent: 'var(--clinic-accent)',
  neutral: 'var(--clinic-border-strong)',
};

const rgba = (c: RGB, a: number) => `rgba(${c[0] | 0},${c[1] | 0},${c[2] | 0},${a})`;

export function ClinicPulse({
  visits,
  callouts = [],
  size = 360,
  ariaLabel,
  labels,
  variant = 'glow',
  readout,
}: {
  visits: PulseVisit[];
  callouts?: PulseCallout[];
  size?: number;
  ariaLabel: string;
  labels?: PulseLabels;
  variant?: 'glow' | 'instrument';
  readout?: PulseReadout;
}) {
  const instrument = variant === 'instrument';
  const wrapRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [focus, setFocus] = useState<PulseFocus>('all');
  const shown = useMemo(() => (focus === 'all' ? visits : visits.filter((v) => v.state === focus)), [visits, focus]);
  const angleOf = (t: string | undefined) => {
    const m = t ? toMin(t) : null;
    if (m === null) return null;
    return -Math.PI / 2 + ((m % 720) / 720) * Math.PI * 2;
  };
  /** Morning on the outer rim, from noon on the inner ring. */
  const ringOf = (t: string | undefined, rimR: number) => {
    const m = t ? toMin(t) : null;
    return m !== null && m >= 720 ? rimR - size * 0.06 : rimR;
  };

  // The drawing loop. Re-created when the data changes; colours are re-read on theme change.
  useEffect(() => {
    const canvas = canvasRef.current;
    const wrap = wrapRef.current;
    if (!canvas || !wrap) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    canvas.width = size * dpr;
    canvas.height = size * dpr;
    ctx.scale(dpr, dpr);

    let pal = readPalette(wrap);
    // Theme colours cross-fade, so they are sampled again every second rather than once on change.
    let palAt = performance.now();

    const cx = size / 2;
    const cy = size / 2;
    const rimR = size * RIM;
    const discR = rimR - size * 0.035;

    // A seeded field of strokes so the picture is the same on every visit.
    let seed = 7;
    const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    const strokes = Array.from({ length: Math.round(size * 2.6) }, () => {
      const r = Math.sqrt(rnd()) * discR * 0.97;
      return { r, a: rnd() * Math.PI * 2, len: 2 + rnd() * 5, speed: (0.04 + rnd() * 0.08) * (rnd() < 0.5 ? 1 : 0.6), light: rnd() };
    });

    const visitMarks = shown
      .map((v) => ({ v, a: angleOf(v.time), r: ringOf(v.time, rimR) }))
      .filter((m): m is { v: PulseVisit; a: number; r: number } => m.a !== null);
    const fontPx = Math.max(11, Math.round(size * 0.042));
    const fontFamily = getComputedStyle(wrap).fontFamily || 'sans-serif';

    let raf = 0;
    let visible = true;
    const reduced = prefersReducedMotion();
    const start = performance.now();

    // The monitoring dial: flat, crisp, no glow; redrawn once a second.
    const drawInstrument = () => {
      pal = readPalette(wrap);
      const A = pal.accent;
      const I = pal.ink;
      const colourOf: Record<PulseState, RGB> = { done: A, consult: pal.live, waiting: pal.alert, booked: I, missed: pal.critical };
      ctx.clearRect(0, 0, size, size);
      // Dial face and bezel.
      ctx.fillStyle = rgba(I, 0.035);
      ctx.beginPath();
      ctx.arc(cx, cy, rimR, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = rgba(I, 0.22);
      ctx.lineWidth = 1.5;
      ctx.stroke();
      // Minute scale outside the bezel; hours longer.
      for (let m = 0; m < 60; m++) {
        const a = -Math.PI / 2 + (m / 60) * Math.PI * 2;
        const major = m % 5 === 0;
        const r0 = rimR + 4;
        const r1 = rimR + (major ? 11 : 6);
        ctx.strokeStyle = rgba(I, major ? 0.7 : 0.22);
        ctx.lineWidth = major ? 2 : 1;
        ctx.beginPath();
        ctx.moveTo(cx + Math.cos(a) * r0, cy + Math.sin(a) * r0);
        ctx.lineTo(cx + Math.cos(a) * r1, cy + Math.sin(a) * r1);
        ctx.stroke();
      }
      // Bookings ring: today's visits split by state, flat segments with gaps.
      const total = visits.length;
      const arcR = rimR + size * 0.07;
      ctx.lineWidth = Math.max(5, size * 0.018);
      ctx.lineCap = 'butt';
      ctx.strokeStyle = rgba(I, 0.08);
      ctx.beginPath();
      ctx.arc(cx, cy, arcR, 0, Math.PI * 2);
      ctx.stroke();
      if (total > 0) {
        const gap = 0.03;
        let a0 = -Math.PI / 2;
        for (const st of ARC_ORDER) {
          const n = visits.filter((v) => v.state === st).length;
          if (!n) continue;
          const sweep = (n / total) * Math.PI * 2;
          const dim = focus !== 'all' && focus !== st;
          ctx.strokeStyle = rgba(colourOf[st], dim ? 0.2 : st === 'booked' ? 0.45 : 0.92);
          ctx.beginPath();
          ctx.arc(cx, cy, arcR, a0 + gap / 2, a0 + Math.max(gap, sweep) - gap / 2);
          ctx.stroke();
          a0 += sweep;
        }
      }
      // Hour numerals, quiet.
      ctx.font = `600 ${Math.round(fontPx * 0.85)}px ${fontFamily}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      for (let h = 1; h <= 12; h++) {
        const a = -Math.PI / 2 + (h / 12) * Math.PI * 2;
        const rn = rimR - size * 0.06;
        ctx.fillStyle = rgba(I, h % 3 === 0 ? 0.75 : 0.4);
        ctx.fillText(String(h), cx + Math.cos(a) * rn, cy + Math.sin(a) * rn + 0.5);
      }
      // Progress ring: the share of the day done.
      const pr = rimR * 0.74;
      const progress = Math.max(0, Math.min(1, readout?.progress ?? 0));
      ctx.lineWidth = Math.max(4, size * 0.016);
      ctx.lineCap = 'round';
      ctx.strokeStyle = rgba(I, 0.08);
      ctx.beginPath();
      ctx.arc(cx, cy, pr, 0, Math.PI * 2);
      ctx.stroke();
      if (progress > 0) {
        ctx.strokeStyle = rgba(A, 0.95);
        ctx.beginPath();
        ctx.arc(cx, cy, pr, -Math.PI / 2, -Math.PI / 2 + progress * Math.PI * 2);
        ctx.stroke();
      }
      // Bookings at their time, flat dots on the rim (afternoon on the inner track).
      for (const { v, a, r } of visitMarks) {
        const c = colourOf[v.state];
        const x = cx + Math.cos(a) * (r === rimR ? rimR : rimR - size * 0.03);
        const y = cy + Math.sin(a) * (r === rimR ? rimR : rimR - size * 0.03);
        ctx.fillStyle = v.state === 'booked' ? rgba(I, 0.0) : rgba(c, 1);
        ctx.strokeStyle = rgba(c, v.state === 'booked' ? 0.7 : 1);
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.arc(x, y, 3.4, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }
      // Now: a needle across the bezel at the current time of the 12-hour dial.
      const d = new Date();
      const a = -Math.PI / 2 + (((d.getHours() % 12) * 60 + d.getMinutes()) / 720) * Math.PI * 2;
      ctx.strokeStyle = rgba(A, 1);
      ctx.lineWidth = 2.5;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(a) * (pr + size * 0.035), cy + Math.sin(a) * (pr + size * 0.035));
      ctx.lineTo(cx + Math.cos(a) * (arcR + size * 0.025), cy + Math.sin(a) * (arcR + size * 0.025));
      ctx.stroke();
      ctx.fillStyle = rgba(A, 1);
      ctx.beginPath();
      ctx.arc(cx + Math.cos(a) * (arcR + size * 0.03), cy + Math.sin(a) * (arcR + size * 0.03), 3.5, 0, Math.PI * 2);
      ctx.fill();
    };
    if (instrument) {
      drawInstrument();
      // Theme colours cross-fade, so a few quick redraws follow a change, then once a second.
      const id = window.setInterval(() => !document.hidden && drawInstrument(), 1000);
      const onTheme = () => [80, 300, 800].forEach((ms) => window.setTimeout(drawInstrument, ms));
      window.addEventListener('logos:theme-changed', onTheme);
      return () => {
        window.clearInterval(id);
        window.removeEventListener('logos:theme-changed', onTheme);
      };
    }

    const draw = (now: number) => {
      if (performance.now() - palAt > 1000) {
        palAt = performance.now();
        pal = readPalette(wrap);
      }
      const t = (now - start) / 1000;
      const A = pal.accent;
      const I = pal.ink;
      const colourOf: Record<PulseState, RGB> = { done: A, consult: pal.live, waiting: pal.alert, booked: I, missed: pal.critical };
      ctx.clearRect(0, 0, size, size);

      // Aura behind the disc.
      const aura = ctx.createRadialGradient(cx, cy, discR * 0.2, cx, cy, rimR * 1.18);
      aura.addColorStop(0, rgba(A, 0.22));
      aura.addColorStop(0.7, rgba(A, 0.08));
      aura.addColorStop(1, rgba(A, 0));
      ctx.fillStyle = aura;
      ctx.fillRect(0, 0, size, size);

      // Disc body: deep centre, lighter edge.
      const body = ctx.createRadialGradient(cx, cy - discR * 0.2, discR * 0.1, cx, cy, discR);
      body.addColorStop(0, rgba(A, 0.34));
      body.addColorStop(0.75, rgba(A, 0.16));
      body.addColorStop(1, rgba(A, 0.28));
      ctx.beginPath();
      ctx.arc(cx, cy, discR, 0, Math.PI * 2);
      ctx.fillStyle = body;
      ctx.fill();

      // Drifting strokes, clipped to the disc.
      ctx.save();
      ctx.beginPath();
      ctx.arc(cx, cy, discR, 0, Math.PI * 2);
      ctx.clip();
      ctx.lineCap = 'round';
      for (const s of strokes) {
        const a = s.a + t * s.speed * (1 - (s.r / discR) * 0.5);
        const x = cx + Math.cos(a) * s.r;
        const y = cy + Math.sin(a) * s.r;
        const dx = -Math.sin(a) * s.len;
        const dy = Math.cos(a) * s.len;
        ctx.strokeStyle = s.light > 0.8 ? rgba(I, 0.62) : rgba(A, 0.42 + s.light * 0.5);
        ctx.lineWidth = s.light > 0.8 ? 1 : 0.8;
        ctx.beginPath();
        ctx.moveTo(x - dx / 2, y - dy / 2);
        ctx.lineTo(x + dx / 2, y + dy / 2);
        ctx.stroke();
      }
      ctx.restore();

      // Rim: a glowing ring with hour ticks.
      ctx.save();
      ctx.shadowColor = rgba(A, 0.7);
      ctx.shadowBlur = 18;
      ctx.strokeStyle = rgba(A, 0.85);
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(cx, cy, rimR, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
      ctx.strokeStyle = rgba(I, 0.16);
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.arc(cx, cy, rimR + size * 0.03, 0, Math.PI * 2);
      ctx.stroke();
      // Minute ticks outside the rim; every fifth is an hour mark.
      for (let m = 0; m < 60; m++) {
        const a = -Math.PI / 2 + (m / 60) * Math.PI * 2;
        const major = m % 5 === 0;
        const r0 = rimR + 4;
        const r1 = rimR + (major ? 12 : 7);
        ctx.strokeStyle = rgba(I, major ? 0.85 : 0.3);
        ctx.lineWidth = major ? 2 : 1;
        ctx.beginPath();
        ctx.moveTo(cx + Math.cos(a) * r0, cy + Math.sin(a) * r0);
        ctx.lineTo(cx + Math.cos(a) * r1, cy + Math.sin(a) * r1);
        ctx.stroke();
      }
      // A slow ring of particles beyond the ticks, as in the reference.
      for (let k = 0; k < 120; k++) {
        const a = (k / 120) * Math.PI * 2 + t * 0.02;
        const rr = rimR + size * 0.055 + Math.sin(k * 12.9898) * 2.5;
        ctx.fillStyle = rgba(I, 0.12 + 0.18 * ((Math.sin(k * 7.13 + t) + 1) / 2));
        ctx.fillRect(cx + Math.cos(a) * rr, cy + Math.sin(a) * rr, 1.3, 1.3);
      }

      // The day at a glance: one arc split by visit state (all of today's visits, whatever the filter).
      const total = visits.length;
      const arcR = rimR + size * 0.082;
      ctx.lineWidth = Math.max(3, size * 0.011);
      ctx.lineCap = 'butt';
      ctx.strokeStyle = rgba(I, 0.08);
      ctx.beginPath();
      ctx.arc(cx, cy, arcR, 0, Math.PI * 2);
      ctx.stroke();
      if (total > 0) {
        const gap = 0.025;
        let a0 = -Math.PI / 2;
        for (const st of ARC_ORDER) {
          const n = visits.filter((v) => v.state === st).length;
          if (!n) continue;
          const sweep = (n / total) * Math.PI * 2;
          const dim = focus !== 'all' && focus !== st;
          ctx.save();
          ctx.strokeStyle = rgba(colourOf[st], dim ? 0.25 : st === 'booked' ? 0.5 : 0.95);
          if (!dim) { ctx.shadowColor = rgba(colourOf[st], 0.8); ctx.shadowBlur = 8; }
          ctx.beginPath();
          ctx.arc(cx, cy, arcR, a0 + gap / 2, a0 + Math.max(gap, sweep) - gap / 2);
          ctx.stroke();
          ctx.restore();
          a0 += sweep;
        }
      }

      // Numerals 1–12 just inside the rim, on a soft dark well so they read over the texture.
      ctx.font = `700 ${fontPx}px ${fontFamily}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      for (let h = 1; h <= 12; h++) {
        const a = -Math.PI / 2 + (h / 12) * Math.PI * 2;
        const rn = rimR - size * 0.12;
        const x = cx + Math.cos(a) * rn;
        const y = cy + Math.sin(a) * rn;
        ctx.save();
        if (I[0] + I[1] + I[2] > 382) {
          // Light numerals on a dark theme need a soft well to read over the texture.
          ctx.shadowColor = 'rgba(0,0,0,0.65)';
          ctx.shadowBlur = 6;
        }
        ctx.fillStyle = rgba(I, h % 3 === 0 ? 1 : 0.82);
        ctx.fillText(String(h), x, y + 0.5);
        ctx.restore();
      }

      // Hands from the real time; the second hand sweeps unless motion is reduced.
      const d = new Date();
      const sec = d.getSeconds() + (reduced ? 0 : d.getMilliseconds() / 1000);
      const min = d.getMinutes() + sec / 60;
      const hr = (d.getHours() % 12) + min / 60;
      const hand = (frac: number, len: number, width: number, colour: string, tail = 0, glow = 0) => {
        const a = -Math.PI / 2 + frac * Math.PI * 2;
        ctx.save();
        ctx.lineCap = 'round';
        ctx.strokeStyle = colour;
        ctx.lineWidth = width;
        if (glow) { ctx.shadowColor = colour; ctx.shadowBlur = glow; }
        ctx.beginPath();
        ctx.moveTo(cx - Math.cos(a) * tail, cy - Math.sin(a) * tail);
        ctx.lineTo(cx + Math.cos(a) * len, cy + Math.sin(a) * len);
        ctx.stroke();
        ctx.restore();
      };
      hand(hr / 12, rimR * 0.5, Math.max(4, size * 0.016), rgba(I, 0.96), 8, 8);
      hand(min / 60, rimR * 0.74, Math.max(3, size * 0.011), rgba(I, 0.96), 10, 8);
      hand(sec / 60, rimR * 0.86, 1.4, rgba(A, 1), 18, 10);
      ctx.fillStyle = rgba(A, 1);
      ctx.beginPath();
      ctx.arc(cx, cy, Math.max(4, size * 0.014), 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = rgba(I, 1);
      ctx.beginPath();
      ctx.arc(cx, cy, Math.max(1.8, size * 0.006), 0, Math.PI * 2);
      ctx.fill();

      // Bookings on the rim, coloured by state; live ones breathe.
      for (const { v, a, r } of visitMarks) {
        const c = colourOf[v.state];
        const breathe = v.state === 'consult' || v.state === 'waiting' ? 1 + 0.25 * Math.sin(t * 2.4) : 1;
        const x = cx + Math.cos(a) * r;
        const y = cy + Math.sin(a) * r;
        ctx.save();
        ctx.shadowColor = rgba(c, 0.9);
        ctx.shadowBlur = v.state === 'booked' ? 0 : 10;
        ctx.fillStyle = v.state === 'booked' ? rgba(c, 0.0) : rgba(c, 0.95);
        ctx.strokeStyle = rgba(c, 0.9);
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.arc(x, y, 3.6 * breathe, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.restore();
      }
    };

    const loop = (now: number) => {
      if (visible && !document.hidden) draw(now);
      raf = requestAnimationFrame(loop);
    };
    // Reduced motion: still texture, hands step once a second.
    let tick = 0;
    if (reduced) {
      draw(start + 4000);
      tick = window.setInterval(() => visible && !document.hidden && draw(start + 4000), 1000);
    } else raf = requestAnimationFrame(loop);

    const io = new IntersectionObserver(([e]) => (visible = e.isIntersecting));
    io.observe(canvas);
    return () => {
      cancelAnimationFrame(raf);
      window.clearInterval(tick);
      io.disconnect();
    };
    // angleOf depends only on dayStart/dayEnd, which are listed.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [shown, visits, focus, size, instrument, readout?.progress]);

  // The digital readout under the hands: crisp HTML text, refreshed every second.
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const id = window.setInterval(() => setNow(new Date()), 1000);
    return () => window.clearInterval(id);
  }, []);
  const locale = labels?.locale ?? 'en';
  const timeText = now.toLocaleTimeString(locale, { hour: '2-digit', minute: '2-digit' });
  const dateText = now.toLocaleDateString(locale, { weekday: 'long', day: 'numeric', month: 'short' });

  // Callouts: HTML labels pinned to the rim with a leader line, so text stays crisp and translatable.
  const rimR = size * RIM;
  const pins = callouts.flatMap((c) => {
    const a = angleOf(c.time);
    if (a === null) return [];
    const r = ringOf(c.time, rimR);
    const x = size / 2 + Math.cos(a) * r;
    return [{ c, x, y: size / 2 + Math.sin(a) * r, right: x >= size / 2 }];
  });
  // Callouts without a time go in the line below, so nothing covers the hands.
  const notes = callouts.filter((c) => angleOf(c.time) === null);
  const pill = (c: PulseCallout) => (
    <span
      className="status-pill whitespace-nowrap !py-0.5 text-[12px]"
      data-tone={c.tone === 'neutral' || !c.tone ? 'free' : c.tone}
      data-pulse={c.tone === 'alert' || c.tone === 'critical' || c.tone === 'live' ? 'true' : 'false'}
    >
      <span className="status-pill__dot" aria-hidden="true" />
      <span className="font-semibold">{c.label}</span>
      {c.value && <span className="num text-[var(--text-soft)]">· {c.value}</span>}
    </span>
  );

  return (
    <div className="mx-auto flex flex-col items-center" style={{ maxWidth: size }}>
      <div ref={wrapRef} className="relative" style={{ width: size, height: size }} dir="ltr">
        <canvas ref={canvasRef} style={{ width: size, height: size }} className="block" role="img" aria-label={ariaLabel} />
        {instrument && readout && (
          <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center" dir="auto">
            <span className="num text-[15px] font-semibold text-[var(--text-soft)]">{timeText}</span>
            <span className="num-hero mt-1" style={{ fontSize: Math.round(size * 0.2) }}>
              {readout.main}
            </span>
            <span className="mt-1 text-[14px] font-bold text-[var(--text-strong)]">{readout.mainLabel}</span>
            <span className="num mt-0.5 text-[12.5px] font-semibold text-[var(--text-soft)]">{readout.sub}</span>
          </div>
        )}
        {pins.map(({ c, x, y, right }, i) => (
          <div
            key={i}
            className="pointer-events-none absolute flex items-center"
            style={{
              left: x,
              top: y,
              transform: `translate(${right ? '0' : '-100%'}, -50%)`,
              flexDirection: right ? 'row' : 'row-reverse',
            }}
          >
            <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-[var(--text-strong)] shadow-[0_0_8px_var(--accent-glow)]" />
            <span className="h-px w-5 shrink-0 bg-[var(--text-faint)]" />
            {pill(c)}
          </div>
        ))}
      </div>
      <div className="mt-1 flex flex-wrap items-center justify-center gap-x-2.5 gap-y-1">
        {!instrument && <span className="num text-2xl font-bold leading-none text-[var(--text-strong)]">{timeText}</span>}
        <span className="text-sm font-semibold text-[var(--text-soft)]">{dateText}</span>
        {notes.map((c) => (
          <React.Fragment key={c.label}>{pill(c)}</React.Fragment>
        ))}
      </div>
      {instrument && readout && readout.cells.length > 0 && (
        <div className="mt-3 grid w-full grid-cols-2 gap-2 sm:grid-cols-4">
          {readout.cells.map((c) => (
            <div
              key={c.label}
              className="rounded-[var(--radius-inner)] border border-[var(--clinic-border)] bg-[var(--clinic-subtle)] px-3 py-2 text-start"
              style={{ borderTop: `3px solid ${READOUT_TONE[c.tone]}` }}
            >
              <span className="block text-[12px] font-semibold text-[var(--text-soft)]">{c.label}</span>
              <span className="num block text-xl font-extrabold leading-tight" style={{ color: c.tone === 'neutral' ? 'var(--text-strong)' : READOUT_TONE[c.tone] }}>
                {c.value}
              </span>
            </div>
          ))}
        </div>
      )}
      {labels && labels.filters.length > 0 && (
        <div role="group" aria-label={labels.switcherLabel} className="mt-3 flex flex-wrap justify-center gap-1.5">
          {labels.filters.map((f) => {
            const on = focus === f.id;
            return (
              <button
                key={f.id}
                type="button"
                aria-pressed={on}
                onClick={() => setFocus(f.id)}
                className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border px-3 py-1.5 text-[13px] font-semibold transition ${
                  on
                    ? 'border-transparent bg-[var(--clinic-accent)] text-white shadow-[0_0_18px_var(--accent-glow)]'
                    : 'border-[var(--glass-edge)] bg-[color-mix(in_oklab,var(--clinic-bg)_70%,transparent)] text-[var(--text-soft)] hover:text-[var(--text-strong)]'
                }`}
              >
                {f.id !== 'all' && (
                  <span aria-hidden="true" className="h-2 w-2 rounded-full" style={{ background: on ? '#fff' : STATE_COLOUR[f.id] }} />
                )}
                {f.label}
                <span className="num font-bold">{f.id === 'all' ? visits.length : visits.filter((v) => v.state === f.id).length}</span>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
