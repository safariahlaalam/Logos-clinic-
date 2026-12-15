import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import {
  BEATING_PARTS,
  CORONARY_VESSELS,
  LV_SEGMENTS,
  SYSTOLE_SHARE,
  beatAt,
  bullseyeLayout,
  downstreamOf,
  flowGlow,
  territoryOf,
  vesselDepth,
} from '@/lib/anatomy/coronary';
import { parseStructureIndex } from '@/lib/anatomy/structureIndex';

const index = parseStructureIndex(JSON.parse(readFileSync(path.join(process.cwd(), 'public/models/anatomy/zanatomy-index.json'), 'utf8')));
const names = new Set(index.map((e) => e.nameEn));

describe('coronary vessels', () => {
  it('names only structures that exist in the Z-Anatomy model', () => {
    for (const v of CORONARY_VESSELS) expect(names.has(v.name), v.name).toBe(true);
  });

  it('every parent is a listed vessel', () => {
    const listed = new Set(CORONARY_VESSELS.map((v) => v.name));
    for (const v of CORONARY_VESSELS) if (v.parent) expect(listed.has(v.parent), v.parent).toBe(true);
  });

  it('blocking the left main takes the LAD, its septal branches and the circumflex', () => {
    expect([...downstreamOf('Left coronary artery')].sort()).toEqual(
      ['Anterior interventricular artery', 'Circumflex artery of heart', 'Left coronary artery', 'Septal branches of anterior interventricular artery'].sort(),
    );
    expect([...downstreamOf('Circumflex artery of heart')]).toEqual(['Circumflex artery of heart']);
    expect(downstreamOf('Unknown').size).toBe(0);
  });

  it('measures depth from the aorta and to the right atrium', () => {
    expect(vesselDepth('Left coronary artery')).toBe(1);
    expect(vesselDepth('Septal branches of anterior interventricular artery')).toBe(3);
    expect(vesselDepth('Coronary sinus')).toBe(1);
    expect(vesselDepth('Great cardiac vein')).toBe(2);
  });

  it('beating parts cover the chambers and coronary vessels, not the great vessels', () => {
    const beating = index.filter((e) => e.system === 'cardiovascular' && BEATING_PARTS.test(e.nameEn)).map((e) => e.nameEn);
    for (const n of ['Left ventricle', 'Right atrium', 'Right coronary artery', 'Coronary sinus', 'Great cardiac vein']) expect(beating).toContain(n);
    for (const n of ['Ascending aorta', 'Aortic arch', 'Pulmonary trunk', 'Superior vena cava']) expect(beating).not.toContain(n);
  });
});

describe('17-segment territories (AHA, Cerqueira 2002)', () => {
  it('assigns LAD 1,2,7,8,13,14,17; RCA 3,4,9,10,15; LCx 5,6,11,12,16', () => {
    expect(territoryOf('Anterior interventricular artery')).toEqual([1, 2, 7, 8, 13, 14, 17]);
    expect(territoryOf('Right coronary artery')).toEqual([3, 4, 9, 10, 15]);
    expect(territoryOf('Circumflex artery of heart')).toEqual([5, 6, 11, 12, 16]);
    expect(territoryOf('Left coronary artery')).toEqual([1, 2, 5, 6, 7, 8, 11, 12, 13, 14, 16, 17]);
  });

  it('gives small branches no invented segment territory', () => {
    expect(territoryOf('Septal branches of anterior interventricular artery')).toEqual([]);
    expect(territoryOf('Right inferolateral branch of right coronary artery')).toEqual([]);
  });

  it('lays out 17 segments with full rings', () => {
    const layout = bullseyeLayout();
    expect(layout.map((s) => s.n).sort((a, b) => a - b)).toEqual(LV_SEGMENTS.map((s) => s.n));
    for (const ring of [0, 1, 2, 3] as const) {
      const span = layout.filter((s) => s.ring === ring).reduce((sum, s) => sum + (s.to - s.from), 0);
      expect(span).toBe(360);
    }
    // Anterior segments at the top, septal ones on the left.
    const mid = (n: number) => {
      const s = layout.find((x) => x.n === n)!;
      return (s.from + s.to) / 2;
    };
    expect(mid(1)).toBe(90);
    expect(mid(14)).toBe(180);
  });
});

describe('beat timing (illustrative)', () => {
  it('squeezes the ventricles in systole and the atria at the end of diastole', () => {
    const cycle = 1000; // 60 bpm
    expect(beatAt(cycle * SYSTOLE_SHARE * 0.5, 60).ventricles).toBeCloseTo(1, 5);
    expect(beatAt(cycle * 0.6, 60).ventricles).toBe(0);
    expect(beatAt(cycle * 0.925, 60).atria).toBeCloseTo(1, 5);
    expect(beatAt(cycle * 2.5, 60).phase).toBeCloseTo(0.5, 5);
  });

  it('runs arterial flow in diastole, proximal before distal, and veins in systole', () => {
    const glowAt = (kind: 'artery' | 'vein' | 'aorta', depth: number, phase: number) => flowGlow(kind, depth, beatAt(phase * 1000, 60));
    expect(glowAt('artery', 1, 0.1)).toBe(0);
    const peak = (kind: 'artery' | 'vein', depth: number) => {
      let best = 0;
      let at = 0;
      for (let p = 0; p < 1; p += 0.005) {
        const g = glowAt(kind, depth, p);
        if (g > best) [best, at] = [g, p];
      }
      return at;
    };
    expect(peak('artery', 1)).toBeGreaterThan(SYSTOLE_SHARE);
    expect(peak('artery', 3)).toBeGreaterThan(peak('artery', 1));
    expect(peak('vein', 2)).toBeLessThan(peak('vein', 1));
    expect(glowAt('aorta', 0, 0.15)).toBeGreaterThan(0.5);
  });
});
