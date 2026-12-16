import { afterEach, describe, expect, it, vi } from 'vitest';
import * as THREE from 'three';
import { buildSignalField, signalInput, toSignalField, type SignalPart } from '@/lib/anatomy/conduction';
import { computeSignal } from '@/lib/anatomy/signalCore';

function tube(a: THREE.Vector3, b: THREE.Vector3): THREE.Mesh {
  const len = a.distanceTo(b);
  const m = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.3, len + 0.2, 8, Math.max(2, Math.round(len * 2)), true));
  m.position.copy(a).add(b).multiplyScalar(0.5);
  m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), b.clone().sub(a).normalize());
  m.updateMatrixWorld(true);
  return m;
}
const v = (x: number, y: number) => new THREE.Vector3(x, y, 0);
const heart = new THREE.Mesh(new THREE.SphereGeometry(1, 32, 16));
heart.position.set(0, 11, 0);
heart.updateMatrixWorld(true);
const vessels: SignalPart[] = [
  { id: 'lv', name: 'Left ventricle', system: 'cardiovascular', mesh: heart },
  { id: 'ao', name: 'Ascending aorta', system: 'cardiovascular', mesh: tube(v(0, 10), v(0, 6)) },
  { id: 'art', name: 'Test artery', system: 'cardiovascular', mesh: tube(v(0, 6), v(0, 2)) },
  { id: 'br', name: 'Branch of test artery', system: 'cardiovascular', mesh: tube(v(0, 2), v(3, -1)) },
];
const REQ = { mode: 'artery' as const };
const LINK = 0.25;

/** A worker stand-in that runs the trace like signal.worker.ts, after a tick. */
class FakeWorker extends EventTarget {
  static last: FakeWorker | null = null;
  static crash = false;
  posted: Array<{ data: { id: number; input: unknown; req: unknown; link: number }; transfer: Transferable[] }> = [];
  terminated = false;
  constructor() {
    super();
    FakeWorker.last = this;
  }
  postMessage(data: FakeWorker['posted'][number]['data'], transfer: Transferable[]) {
    this.posted.push({ data, transfer });
    setTimeout(() => {
      if (this.terminated) return;
      if (FakeWorker.crash) return void this.dispatchEvent(Object.assign(new Event('error'), { message: 'boom' }));
      const result = computeSignal(data.input as Parameters<typeof computeSignal>[0], data.req as Parameters<typeof computeSignal>[1], data.link);
      this.dispatchEvent(new MessageEvent('message', { data: { id: data.id, result } }));
    }, 0);
  }
  terminate() {
    this.terminated = true;
  }
}

const loadClient = async () => {
  vi.resetModules();
  return import('@/lib/anatomy/signalWorkerClient');
};

afterEach(() => {
  vi.unstubAllGlobals();
  FakeWorker.last = null;
  FakeWorker.crash = false;
});

describe('signal trace off the main thread', () => {
  it('gives the same result as the main-thread trace', async () => {
    const direct = buildSignalField(vessels, REQ, LINK)!;
    vi.stubGlobal('Worker', FakeWorker);
    const { computeSignalAsync } = await loadClient();
    const { input, meshes } = signalInput(vessels, REQ);
    const field = toSignalField(meshes, (await computeSignalAsync(input, REQ, LINK))!);
    expect([...field.reachedIds].sort()).toEqual([...direct.reachedIds].sort());
    expect(field.maxDistance).toBeCloseTo(direct.maxDistance, 5);
    for (const [mesh, vals] of direct.values) expect(Array.from(field.values.get(mesh)!)).toEqual(Array.from(vals));
  });

  it('hands over copies of the geometry, never the meshes’ own arrays', async () => {
    vi.stubGlobal('Worker', FakeWorker);
    const { computeSignalAsync } = await loadClient();
    const { input } = signalInput(vessels, REQ);
    await computeSignalAsync(input, REQ, LINK);
    const sent = FakeWorker.last!.posted[0];
    expect(sent.transfer.length).toBeGreaterThan(0);
    const own = new Set(vessels.map((p) => p.mesh.geometry.getIndex()!.array.buffer));
    expect(sent.transfer.some((b) => own.has(b as ArrayBuffer))).toBe(false);
    expect(Object.keys(sent.data.req as object).sort()).toEqual(['blockId', 'mode', 'stimulusId']);
  });

  it('stops the worker when the trace is cancelled', async () => {
    vi.stubGlobal('Worker', FakeWorker);
    const { computeSignalAsync } = await loadClient();
    const ctrl = new AbortController();
    const p = computeSignalAsync(signalInput(vessels, REQ).input, REQ, LINK, ctrl.signal);
    ctrl.abort();
    await expect(p).rejects.toMatchObject({ name: 'AbortError' });
    expect(FakeWorker.last!.terminated).toBe(true);
  });

  it('reports a failed worker so the caller can trace on the main thread, and stops using workers', async () => {
    vi.stubGlobal('Worker', FakeWorker);
    FakeWorker.crash = true;
    const { computeSignalAsync } = await loadClient();
    await expect(computeSignalAsync(signalInput(vessels, REQ).input, REQ, LINK)).rejects.toThrow('worker unavailable');
    FakeWorker.last = null;
    // The next trace runs here without a worker.
    expect(await computeSignalAsync(signalInput(vessels, REQ).input, REQ, LINK)).not.toBeNull();
    expect(FakeWorker.last).toBeNull();
  });

  it('traces on the main thread where there are no workers', async () => {
    const { computeSignalAsync } = await loadClient();
    const r = await computeSignalAsync(signalInput(vessels, REQ).input, REQ, LINK);
    expect(r!.reachedIds.sort()).toEqual(['ao', 'art', 'br']);
  });
});
