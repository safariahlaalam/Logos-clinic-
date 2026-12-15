import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { ANATOMY_ASSET_BUNDLES, ANATOMICAL_LAYERS } from '@/lib/anatomy/anatomyCatalog';
import { displayName, parseStructureIndex, partsToLoad, searchStructureIndex, structureMetaFromIndex } from '@/lib/anatomy/structureIndex';

const bundle = ANATOMY_ASSET_BUNDLES.find((b) => b.id === 'adult-whole-body-zanatomy')!;
const publicDir = path.join(process.cwd(), 'public');
const index = parseStructureIndex(JSON.parse(fs.readFileSync(path.join(publicDir, 'models/anatomy/zanatomy-index.json'), 'utf8')));

describe('Z-Anatomy whole-body model', () => {
  it('ships every system file it lists, as meshopt-compressed GLB, with the attribution', () => {
    // Eight Z-Anatomy systems and the HCP1065 white-matter tracts.
    expect(bundle.parts).toHaveLength(9);
    for (const p of bundle.parts!) {
      const file = path.join(publicDir, p.filePath);
      const head = fs.readFileSync(file).subarray(0, 4).toString('latin1');
      expect(head).toBe('glTF');
      const json = fs.readFileSync(file).subarray(20, 20 + fs.readFileSync(file).readUInt32LE(12)).toString('utf8');
      const gltf = JSON.parse(json);
      expect(gltf.extensionsRequired).toContain('EXT_meshopt_compression');
      // Each part's index list is its own: the viewer flips and reorders lists in place.
      const lists = gltf.meshes.flatMap((m: { primitives: { indices: number }[] }) => m.primitives.map((q) => q.indices));
      expect(new Set(lists).size).toBe(lists.length);
      // Lighter copies point at a full primitive of the same mesh and share its vertices.
      for (const m of gltf.meshes as { primitives: { indices: number; attributes: Record<string, number>; extras?: { lodOf?: number } }[] }[]) {
        for (const q of m.primitives) {
          if (q.extras?.lodOf === undefined) continue;
          const full = m.primitives[q.extras.lodOf];
          expect(full.extras?.lodOf).toBeUndefined();
          expect(q.attributes.POSITION).toBe(full.attributes.POSITION);
        }
      }
      expect(fs.statSync(file).size / 1048576).toBeLessThan(p.sizeMb + 0.5);
      expect(ANATOMICAL_LAYERS.some((l) => l.id === p.layer)).toBe(true);
    }
    expect(fs.readFileSync(path.join(publicDir, 'models/anatomy/ATTRIBUTION.txt'), 'utf8')).toContain('CC BY-SA 4.0');
    expect(bundle.license).toMatchObject({ sourceName: 'Z-Anatomy', licenseType: 'CC BY-SA 4.0', attributionRequired: true, shareAlikeObligation: true });
  });

  it('names thousands of unique structures, each in a layer whose system file exists', () => {
    expect(index.length).toBeGreaterThan(3000);
    expect(new Set(index.map((e) => e.id)).size).toBe(index.length);
    const layers = new Set(bundle.parts!.flatMap((p) => [p.layer, ...(p.extraLayers ?? [])]));
    expect(index.every((e) => layers.has(e.layer))).toBe(true);
    // Paired structures come in left and right; Liver is not read as "Live (right)".
    expect(index.filter((e) => e.side === 'left').length).toBe(index.filter((e) => e.side === 'right').length);
    expect(index.find((e) => e.nameEn === 'Liver')).toMatchObject({ side: '' });
    expect(index.some((e) => e.nameEn === 'Live')).toBe(false);
  });

  it('finds nerves, vessels and organs by English name, best matches first', () => {
    const femoral = searchStructureIndex(index, 'femoral nerve');
    expect(femoral[0].nameEn).toBe('Femoral nerve');
    expect(searchStructureIndex(index, 'nerve femoral').some((e) => e.nameEn === 'Femoral nerve')).toBe(true);
    expect(searchStructureIndex(index, 'sciatic nerve left').map((e) => displayName(e, false))).toContain('Sciatic nerve (left)');
    expect(searchStructureIndex(index, 'great saphenous').length).toBe(2);
    expect(searchStructureIndex(index, 'kidney').some((e) => e.layer === 'organs')).toBe(true);
    expect(searchStructureIndex(index, 'x')).toEqual([]);
  });

  it('labels a picked structure for the detail card, with the side in Arabic', () => {
    const e = index.find((x) => x.nameEn === 'Femur' && x.side === 'left')!;
    const meta = structureMetaFromIndex(e, bundle);
    expect(meta).toMatchObject({ id: e.id, nameEn: 'Femur (left)', nameAr: 'Femur (أيسر)', layer: 'skeleton', license: bundle.license });
  });

  it('loads a system only when its layer is shown, and only once', () => {
    const parts = bundle.parts!;
    const first = partsToLoad(parts, new Set(['skeleton', 'organs']), new Set());
    expect(first.map((p) => p.id).sort()).toEqual(['skeletal', 'visceral']);
    expect(partsToLoad(parts, new Set(['skeleton', 'organs']), new Set(['skeletal', 'visceral']))).toEqual([]);
    expect(partsToLoad(parts, new Set(['skin']), new Set()).map((p) => p.id)).toEqual(['regions']);
    // Fascia lives in the muscle file, so showing only fascia still loads it.
    expect(partsToLoad(parts, new Set(['deep_fascia']), new Set()).map((p) => p.id)).toEqual(['muscular']);
    expect(index.filter((e) => e.layer === 'deep_fascia').every((e) => e.system === 'muscular')).toBe(true);
  });

  it('ignores malformed index rows', () => {
    expect(parseStructureIndex({ structures: [['a', 'A', '', 'skeleton', 'x'], ['bad'], [1, 2, 3, 4, 5]] })).toHaveLength(1);
    expect(parseStructureIndex(null)).toEqual([]);
  });
});
