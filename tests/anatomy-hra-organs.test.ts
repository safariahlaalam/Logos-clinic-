import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { FEMALE_BUNDLE_ID, HRA_ORGAN_BUNDLES } from '@/lib/anatomy/anatomyCatalog';
import { parseStructureIndex } from '@/lib/anatomy/structureIndex';

const publicDir = path.join(process.cwd(), 'public');

function readGltf(file: string) {
  const buf = fs.readFileSync(file);
  expect(buf.subarray(0, 4).toString('latin1')).toBe('glTF');
  return JSON.parse(buf.subarray(20, 20 + buf.readUInt32LE(12)).toString('utf8'));
}

describe('detailed organ models (Human Reference Atlas)', () => {
  it('ships every organ it lists, with its named parts, licence and attribution', () => {
    expect(HRA_ORGAN_BUNDLES.length).toBe(22);
    expect(HRA_ORGAN_BUNDLES.some((b) => b.id === FEMALE_BUNDLE_ID)).toBe(true);
    for (const b of HRA_ORGAN_BUNDLES) {
      const gltf = readGltf(path.join(publicDir, b.filePath));
      expect(gltf.extensionsRequired).toContain('EXT_meshopt_compression');
      expect(fs.statSync(path.join(publicDir, b.filePath)).size / 1048576).toBeLessThan(b.estimatedSizeMb + 0.5);

      // Every row of the index is a named node of the model, so picks get a name.
      const index = parseStructureIndex(JSON.parse(fs.readFileSync(path.join(publicDir, b.structureIndexPath!), 'utf8')));
      expect(index.length).toBeGreaterThan(0);
      const nodes = new Set((gltf.nodes as { name?: string }[]).map((n) => n.name));
      for (const e of index) {
        expect(nodes.has(e.id)).toBe(true);
        expect(e.nameEn).not.toMatch(/^(VH_|Allen_|NIH_|SBU_|Yao )|_|FBXASC/);
        expect(e.box?.every(Number.isFinite)).toBe(true);
      }

      // Each part's index list is its own (the viewer flips and reorders lists in place).
      const lists = gltf.meshes.flatMap((m: { primitives: { indices: number }[] }) => m.primitives.map((q) => q.indices));
      expect(new Set(lists).size).toBe(lists.length);

      expect(b.sourceUnitMm).toBe(1000);
      expect(b.license).toMatchObject({ sourceName: 'HuBMAP', licenseType: 'CC BY 4.0', attributionRequired: true, shareAlikeObligation: false });
      expect(b.license.licenseUrl).toBe('https://creativecommons.org/licenses/by/4.0/');
    }
    const attribution = fs.readFileSync(path.join(publicDir, 'models/anatomy/hra/ATTRIBUTION.txt'), 'utf8');
    expect(attribution).toContain('CC BY 4.0');
    expect(attribution).toContain('Changes made for LOGOS Clinic');
  });

  it('keeps real sizes: the heart is about 12 cm across', () => {
    const heart = HRA_ORGAN_BUNDLES.find((b) => b.id === 'hra-heart')!;
    const index = parseStructureIndex(JSON.parse(fs.readFileSync(path.join(publicDir, heart.structureIndexPath!), 'utf8')));
    const lv = index.find((e) => e.nameEn === 'Heart left ventricle')!;
    // Box sizes are in cm.
    expect(Math.max(...lv.box!.slice(3))).toBeGreaterThan(6);
    expect(Math.max(...lv.box!.slice(3))).toBeLessThan(12);
    expect(index.map((e) => e.nameEn)).toEqual(expect.arrayContaining(['Mitral valve', 'Aortic valve', 'Interventricular septum']));
  });
});
