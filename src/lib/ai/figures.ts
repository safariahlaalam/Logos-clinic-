// Every figure an AI answer states must come from a tool result. The tools
// precompute differences and percentages, so a correct answer only quotes
// numbers it was given; anything else is treated as unverified.

/** Small whole numbers (ordinals, "3 steps") are not checked. */
export const UNCHECKED_BELOW = 13;

const AR_DIGITS = /[٠-٩۰-۹]/g;
const toLatinDigits = (s: string) =>
  s.replace(AR_DIGITS, (d) => String((d.charCodeAt(0) - (d.charCodeAt(0) >= 0x06f0 ? 0x06f0 : 0x0660)) % 10)).replace(/٫/g, '.').replace(/٬/g, ',');

/** Numbers stated in a text, ignoring dates (YYYY-MM-DD) and small whole numbers. */
export function figuresIn(text: string): number[] {
  const t = toLatinDigits(text).replace(/\b\d{4}-\d{2}-\d{2}\b/g, ' ');
  const out: number[] = [];
  for (const m of t.matchAll(/(?<![\w.])-?\d{1,3}(?:,\d{3})+(?:\.\d+)?|(?<![\w.,])-?\d+(?:\.\d+)?/g)) {
    const n = Number(m[0].replace(/,/g, ''));
    if (!Number.isFinite(n)) continue;
    if (Number.isInteger(n) && Math.abs(n) < UNCHECKED_BELOW) continue;
    out.push(n);
  }
  return out;
}

/** Every number found anywhere in tool results (values and numbers inside strings), with both signs. */
export function figuresFromData(results: unknown[]): Set<number> {
  const set = new Set<number>();
  const add = (n: number) => {
    if (!Number.isFinite(n)) return;
    set.add(n);
    set.add(-n);
  };
  const walk = (v: unknown) => {
    if (typeof v === 'number') add(v);
    else if (typeof v === 'string') figuresIn(v).forEach(add);
    else if (Array.isArray(v)) v.forEach(walk);
    else if (v && typeof v === 'object') Object.values(v).forEach(walk);
  };
  results.forEach(walk);
  return set;
}

/** Figures in the text that no tool result contains. */
export function unsupportedFigures(text: string, data: Set<number>): number[] {
  return Array.from(new Set(figuresIn(text).filter((n) => !data.has(n) && !data.has(-n))));
}
