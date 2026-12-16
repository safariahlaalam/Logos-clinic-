// What the studio assistant may know about the simulation on screen: the code, the step and
// counts. Bleed names are atlas structure names; nothing from a patient record.

export interface LiveSimulation {
  code: string;
  step: number;
  done: boolean;
  errors: number;
  /** Atlas names of structures still bleeding. */
  openBleeds: string[];
  /** Illustrative simulated blood loss, ml. */
  lost: number;
  arrested: boolean;
  /** Atlas names of vessels and nerves divided by mistake. */
  injured?: string[];
}

let live: LiveSimulation | null = null;

export function setLiveSimulation(s: LiveSimulation | null) {
  live = s;
}

export function getLiveSimulation(): LiveSimulation | null {
  return live;
}

const CODE = /^0[0-9A-HJ-NP-Z]{6}$/;

/** Checks what the browser sent; names must be atlas names (isName). */
export function parseLiveSimulation(v: unknown, isName: (n: string) => boolean): LiveSimulation | null {
  if (!v || typeof v !== 'object') return null;
  const r = v as Record<string, unknown>;
  const code = typeof r.code === 'string' ? r.code.toUpperCase() : '';
  if (!CODE.test(code)) return null;
  const int = (x: unknown, max: number) => (Number.isFinite(Number(x)) ? Math.min(max, Math.max(0, Math.round(Number(x)))) : 0);
  return {
    code,
    step: int(r.step, 50),
    done: r.done === true,
    errors: int(r.errors, 999),
    openBleeds: Array.isArray(r.openBleeds) ? r.openBleeds.filter((n): n is string => typeof n === 'string' && n.length < 120 && isName(n)).slice(0, 8) : [],
    lost: int(r.lost, 100000),
    arrested: r.arrested === true,
    injured: Array.isArray(r.injured) ? r.injured.filter((n): n is string => typeof n === 'string' && n.length < 120 && isName(n)).slice(0, 8) : [],
  };
}
