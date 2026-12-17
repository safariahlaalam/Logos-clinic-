import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { ANATOMY_ASSET_BUNDLES, BRAIN_VESSELS_BUNDLE } from '@/lib/anatomy/anatomyCatalog';
import { ANATOMY_REGIONS } from '@/lib/anatomy/regions';
import { parseStructureIndex } from '@/lib/anatomy/structureIndex';

const publicDir = path.join(process.cwd(), 'public');

describe('brain vessels from imaging (Ii et al. 2020)', () => {
  it('ships the model with its parts, licence and attribution, and lists it as an organ model', () => {
    const b = BRAIN_VESSELS_BUNDLE;
    expect(ANATOMY_ASSET_BUNDLES).toContain(b);
    expect(ANATOMY_REGIONS.find((r) => r.id === 'brain-vessels')).toMatchObject({ bundleId: b.id, group: 'organ' });
    const buf = fs.readFileSync(path.join(publicDir, b.filePath));
    expect(buf.subarray(0, 4).toString('latin1')).toBe('glTF');
    expect(buf.length / 1048576).toBeLessThan(b.estimatedSizeMb + 0.5);
    const gltf = JSON.parse(buf.subarray(20, 20 + buf.readUInt32LE(12)).toString('utf8'));
    expect(gltf.extensionsRequired).toContain('EXT_meshopt_compression');

    const index = parseStructureIndex(JSON.parse(fs.readFileSync(path.join(publicDir, b.structureIndexPath!), 'utf8')));
    const nodes = new Set((gltf.nodes as { name: string }[]).map((n) => n.name));
    for (const e of index) {
      expect(nodes.has(e.id)).toBe(true);
      expect(e.box?.every(Number.isFinite)).toBe(true);
    }
    // The vessels carry no anatomical names in the data, so none are given: groups and networks only.
    const names = index.map((e) => e.nameEn);
    expect(names).toContain('Cerebral veins, image-based network');
    expect(names.filter((n) => n.startsWith('Cerebral arteries, image-based network, dataset group '))).toHaveLength(7);
    expect(names.some((n) => /carotid|cerebral artery\b|basilar|vertebral|sinus/i.test(n))).toBe(false);
    // In mm, brain-sized: about 15 cm across.
    const brain = index.find((e) => e.id === 'ii2020_brain_hemispheres')!;
    expect(Math.max(...brain.box!.slice(3))).toBeGreaterThan(12);
    expect(Math.max(...brain.box!.slice(3))).toBeLessThan(18);

    expect(b.sourceUnitMm).toBe(1);
    expect(b.license).toMatchObject({ licenseType: 'CC BY 4.0', attributionRequired: true, sourceUrl: 'https://doi.org/10.5281/zenodo.3707179' });
    const attribution = fs.readFileSync(path.join(publicDir, 'models/anatomy/ATTRIBUTION.txt'), 'utf8');
    expect(attribution).toContain('10.5281/zenodo.3707179');
    expect(attribution).toContain('mathematically');
  });
});
