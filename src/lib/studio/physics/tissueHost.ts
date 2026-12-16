// The simulated tissue behind a message channel: tissue.worker.ts runs it off the page's thread,
// and tissueField.ts calls it directly where no worker can start (and in tests). Commands arrive
// in order, so a snapshot or an undo applies exactly where it was asked for.

import { createTissueCore, type CoreFrame, type CoreInput, type CoreLayer, type CoreSnapshot, type CoreStats, type TissueCore, type V3 } from './tissueCore';
import type { Grip, TearEvent } from './xpbd';

export type TissueCmd =
  | { t: 'init'; input: CoreInput }
  | { t: 'cut'; points: V3[]; outward: V3 }
  /** `id` is chosen by the page, so it can use the grip before the answer comes back. */
  | { t: 'grab'; id: number; point: V3; by: Grip['by'] }
  | { t: 'move'; id: number; point: V3 }
  | { t: 'release'; id: number }
  | { t: 'releaseAll' }
  | { t: 'retract'; widthCm: number }
  | { t: 'close' }
  | { t: 'tick'; dt: number }
  | { t: 'snap'; token: number }
  | { t: 'restore'; token: number }
  | { t: 'drop'; token: number };

export interface TissueState {
  t: 'state';
  /** The command this answers. */
  of: TissueCmd['t'];
  /** The surfaces to draw, when they changed. */
  frame: CoreFrame | null;
  moving: boolean;
  tears: TearEvent[];
  held: number;
  stats: CoreStats;
  /** Vertices split, for a cut. */
  cut?: number;
  /** Whether the grip took hold, for a grab. */
  grabbed?: { id: number; ok: boolean };
}

export type TissueReply =
  | { t: 'ready'; layers: CoreLayer[]; frame: CoreFrame }
  | { t: 'empty' }
  | TissueState
  | { t: 'error'; of: TissueCmd['t']; message: string };

/** The arrays a frame holds, to hand them to the other thread instead of copying them. */
export function frameBuffers(f: CoreFrame | null): ArrayBuffer[] {
  if (!f) return [];
  const out: ArrayBuffer[] = [f.thread.buffer as ArrayBuffer];
  for (const s of f.sheets) {
    out.push(s.pos.buffer as ArrayBuffer, s.nrm.buffer as ArrayBuffer, s.col.buffer as ArrayBuffer, s.facePos.buffer as ArrayBuffer, s.faceIdx.buffer as ArrayBuffer);
    if (s.tris) out.push(s.tris.buffer as ArrayBuffer);
  }
  return out;
}

export function createTissueHost(post: (reply: TissueReply) => void): { handle(cmd: TissueCmd): void } {
  let core: TissueCore | null = null;
  // The page's grip ids, against the solver's (null where the grip did not take hold).
  const grips = new Map<number, number | null>();
  const snaps = new Map<number, CoreSnapshot>();
  // The surfaces changed outside a tick (a cut, an undo): the next answer carries them.
  let dirty = false;

  const state = (of: TissueCmd['t'], extra: Partial<TissueState> & { moving?: boolean; tears?: TearEvent[] } = {}): TissueState => {
    const c = core!;
    const draw = dirty || extra.moving || !!extra.tears?.length;
    dirty = false;
    return { t: 'state', of, frame: draw ? c.frame() : null, moving: false, tears: [], held: c.held(), stats: c.stats(), ...extra };
  };

  const run = (cmd: TissueCmd) => {
    if (cmd.t === 'init') {
      core = createTissueCore(cmd.input);
      post(core ? { t: 'ready', layers: core.layers, frame: core.frame() } : { t: 'empty' });
      return;
    }
    const c = core;
    if (!c) return;
    switch (cmd.t) {
      case 'cut': {
        const n = c.cut(cmd.points, cmd.outward);
        dirty = true;
        post(state('cut', { cut: n }));
        return;
      }
      case 'grab': {
        const g = c.grab(cmd.point, cmd.by);
        grips.set(cmd.id, g);
        post(state('grab', { grabbed: { id: cmd.id, ok: g !== null } }));
        return;
      }
      case 'move': {
        const g = grips.get(cmd.id);
        if (g != null) c.moveGrip(g, cmd.point);
        return;
      }
      case 'release': {
        const g = grips.get(cmd.id);
        if (g != null) c.release(g);
        grips.delete(cmd.id);
        return;
      }
      case 'releaseAll':
        c.releaseAll();
        grips.clear();
        post(state('releaseAll'));
        return;
      case 'retract':
        c.retract(cmd.widthCm);
        post(state('retract'));
        return;
      case 'close':
        c.close();
        grips.clear();
        post(state('close'));
        return;
      case 'tick': {
        const r = c.tick(cmd.dt);
        post(state('tick', { moving: r.moving, tears: r.tears }));
        return;
      }
      case 'snap':
        snaps.set(cmd.token, c.snapshot());
        return;
      case 'restore': {
        const s = snaps.get(cmd.token);
        if (s) c.restore(s);
        // Undo lets go of everything held.
        grips.clear();
        dirty = true;
        post(state('restore'));
        return;
      }
      case 'drop':
        snaps.delete(cmd.token);
        return;
    }
  };

  return {
    handle(cmd) {
      try {
        run(cmd);
      } catch (err) {
        // Always answered, so the page never waits on a tick that failed.
        post({ t: 'error', of: cmd.t, message: err instanceof Error ? err.message : String(err) });
      }
    },
  };
}
