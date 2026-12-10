'use client';

// The overview's circular hero: today's clinic as a living disc.
// The rim is the clinic day (an hour ring with ticks); every booking sits on
// it at its scheduled time, coloured by its state; a hand points at "now".
// Inside, a slow field of light strokes drifts around the centre. Colours are
// read from the theme tokens, so it recolours with the theme. With reduced
// motion it draws one still frame; it pauses when hidden or off screen.

import React, { useEffect, useMemo, useRef } from 'react';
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
  /** Where on the rim it points, "HH:MM"; omitted = the centre. */
  time?: string;
  label: string;
  value?: string;
  tone?: 'accent' | 'live' | 'alert' | 'critical' | 'neutral';
}

const toMin = (t: string) => {
  const m = /^(\d{1,2}):(\d{2})/.exec(t);
  return m ? Number(m[1]) * 60 + Number(m[2]) : null;
};

/** The day shown on the rim: from the first to the last booking, at least 08:00–20:00. */
export function pulseDay(visits: PulseVisit[]): [number, number] {
  const mins = visits.map((v) => toMin(v.time)).filter((m): m is number => m !== null);
  const start = Math.min(8 * 60, ...mins.map((m) => Math.floor(m / 60) * 60));
  const end = Math.max(20 * 60, ...mins.map((m) => Math.ceil((m + 1) / 60) * 60));
  return [start, end];
}

type RGB = [number, number, number];
interface Palette {
  accent: RGB;
  ink: RGB;
  live: RGB;
  alert: RGB;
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
const rgba = (c: RGB, a: number) => `rgba(${c[0] | 0},${c[1] | 0},${c[2] | 0},${a})`;

export function ClinicPulse({
  visits,
  nowTime,
  callouts = [],
  size = 360,
  ariaLabel,
}: {
  visits: PulseVisit[];
  /** "HH:MM" for the hand; omitted when the day shown is not today. */
  nowTime?: string;
  callouts?: PulseCallout[];
  size?: number;
  ariaLabel: string;
}) {
  const wrapRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [dayStart, dayEnd] = useMemo(() => pulseDay(visits), [visits]);
  const angleOf = (t: string | undefined) => {
    const m = t ? toMin(t) : null;
    if (m === null) return null;
    const f = Math.max(0, Math.min(1, (m - dayStart) / (dayEnd - dayStart)));
    return -Math.PI / 2 + f * Math.PI * 2;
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
    const themeObserver = new MutationObserver(() => {
      // The theme cross-fades its colours; sample again once it has settled.
      window.setTimeout(() => (pal = readPalette(wrap)), 800);
    });
    themeObserver.observe(document.documentElement, { attributes: true, attributeFilter: ['class', 'style', 'data-surface-theme'] });

    const cx = size / 2;
    const cy = size / 2;
    const rimR = size * 0.43;
    const discR = rimR - size * 0.035;

    // A seeded field of strokes so the picture is the same on every visit.
    let seed = 7;
    const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    const strokes = Array.from({ length: Math.round(size * 2.6) }, () => {
      const r = Math.sqrt(rnd()) * discR * 0.97;
      return { r, a: rnd() * Math.PI * 2, len: 2 + rnd() * 5, speed: (0.04 + rnd() * 0.08) * (rnd() < 0.5 ? 1 : 0.6), light: rnd() };
    });

    const visitMarks = visits
      .map((v) => ({ v, a: angleOf(v.time) }))
      .filter((m): m is { v: PulseVisit; a: number } => m.a !== null);
    const nowA = angleOf(nowTime);
    const hours = Math.round((dayEnd - dayStart) / 60);

    let raf = 0;
    let visible = true;
    const reduced = prefersReducedMotion();
    const start = performance.now();

    const draw = (now: number) => {
      const t = (now - start) / 1000;
      const A = pal.accent;
      const I = pal.ink;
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
        ctx.strokeStyle = s.light > 0.82 ? rgba(I, 0.55) : rgba(A, 0.35 + s.light * 0.45);
        ctx.lineWidth = s.light > 0.82 ? 0.9 : 0.7;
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
      for (let h = 0; h <= hours * 4; h++) {
        const a = -Math.PI / 2 + (h / (hours * 4)) * Math.PI * 2;
        const major = h % 4 === 0;
        const r0 = rimR + 4;
        const r1 = rimR + (major ? 11 : 7);
        ctx.strokeStyle = rgba(I, major ? 0.5 : 0.2);
        ctx.lineWidth = major ? 1.2 : 0.8;
        ctx.beginPath();
        ctx.moveTo(cx + Math.cos(a) * r0, cy + Math.sin(a) * r0);
        ctx.lineTo(cx + Math.cos(a) * r1, cy + Math.sin(a) * r1);
        ctx.stroke();
      }

      // Hand to "now".
      if (nowA !== null) {
        ctx.strokeStyle = rgba(I, 0.55);
        ctx.lineWidth = 1;
        ctx.setLineDash([2, 4]);
        ctx.beginPath();
        ctx.moveTo(cx, cy);
        ctx.lineTo(cx + Math.cos(nowA) * rimR, cy + Math.sin(nowA) * rimR);
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.fillStyle = rgba(I, 0.9);
        ctx.beginPath();
        ctx.arc(cx, cy, 2.5, 0, Math.PI * 2);
        ctx.fill();
      }

      // Bookings on the rim, coloured by state; live ones breathe.
      const colourOf: Record<PulseState, RGB> = {
        done: A,
        consult: pal.live,
        waiting: I,
        booked: I,
        missed: pal.alert,
      };
      for (const { v, a } of visitMarks) {
        const c = colourOf[v.state];
        const breathe = v.state === 'consult' || v.state === 'waiting' ? 1 + 0.25 * Math.sin(t * 2.4) : 1;
        const x = cx + Math.cos(a) * rimR;
        const y = cy + Math.sin(a) * rimR;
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
    if (reduced) draw(start + 4000);
    else raf = requestAnimationFrame(loop);

    const io = new IntersectionObserver(([e]) => (visible = e.isIntersecting));
    io.observe(canvas);
    return () => {
      cancelAnimationFrame(raf);
      io.disconnect();
      themeObserver.disconnect();
    };
    // angleOf depends only on dayStart/dayEnd, which are listed.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visits, nowTime, size, dayStart, dayEnd]);

  // Callouts: HTML labels pinned to the rim with a leader line, so text stays crisp and translatable.
  const rimR = size * 0.43;
  const pins = callouts.map((c) => {
    const a = angleOf(c.time);
    const x = a === null ? size / 2 : size / 2 + Math.cos(a) * rimR;
    const y = a === null ? size / 2 : size / 2 + Math.sin(a) * rimR;
    const right = x >= size / 2;
    return { c, x, y, right };
  });

  return (
    <div ref={wrapRef} className="relative mx-auto" style={{ width: size, height: size }} role="img" aria-label={ariaLabel} dir="ltr">
      <canvas ref={canvasRef} style={{ width: size, height: size }} className="block" aria-hidden="true" />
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
          <span
            className="status-pill whitespace-nowrap !py-0.5 text-[10.5px]"
            data-tone={c.tone === 'neutral' || !c.tone ? 'free' : c.tone}
            data-pulse={c.tone === 'alert' || c.tone === 'critical' || c.tone === 'live' ? 'true' : 'false'}
          >
            <span className="status-pill__dot" aria-hidden="true" />
            <span className="font-semibold">{c.label}</span>
            {c.value && <span className="num text-[var(--text-soft)]">· {c.value}</span>}
          </span>
        </div>
      ))}
    </div>
  );
}
