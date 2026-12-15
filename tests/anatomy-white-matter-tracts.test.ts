import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { ANATOMY_ASSET_BUNDLES, ANATOMICAL_LAYERS, OPT_IN_LAYERS, VERIFIED_LICENSE_REGISTRY } from '@/lib/anatomy/anatomyCatalog';
import { ANATOMY_REGIONS, regionMembers } from '@/lib/anatomy/regions';
import { parseStructureIndex, partsToLoad, structureMetaFromIndex } from '@/lib/anatomy/structureIndex';
import { buildSignalField, nerveKind } from '@/lib/anatomy/conduction';
import { tissueOf } from '@/lib/anatomy/tissueMaterials';

const root = join(__dirname, '..');
const body = ANATOMY_ASSET_BUNDLES.find((b) => b.id === 'adult-whole-body-zanatomy')!;
const entries = parseStructureIndex(JSON.parse(readFileSync(join(root, 'public/models/anatomy/zanatomy-index.json'), 'utf8')));
const tracts = entries.filter((e) => e.layer === 'white_matter');

function glbJson(path: string) {
  const b = readFileSync(join(root, 'public', path));
  return JSON.parse(b.subarray(20, 20 + b.readUInt32LE(12)).toString('utf8'));
}

describe('white-matter tracts (HCP1065)', () => {
  it('is an opt-in layer with its own file and licence', () => {
    expect(ANATOMICAL_LAYERS.find((l) => l.id === 'white_matter')?.defaultVisible).toBe(false);
    expect(OPT_IN_LAYERS.has('white_matter')).toBe(true);
    const part = body.parts!.find((p) => p.layer === 'white_matter')!;
    expect(part.license).toBe(VERIFIED_LICENSE_REGISTRY.hcp1065);
    expect(VERIFIED_LICENSE_REGISTRY.hcp1065.acknowledgement).toMatch(/Human Connectome Project, WU-Minn Consortium/);
    // Nothing else pulls it in: only its own layer loads it.
    const others = new Set(ANATOMICAL_LAYERS.filter((l) => l.id !== 'white_matter').map((l) => l.id));
    expect(partsToLoad(body.parts!, others, new Set()).some((p) => p.id === part.id)).toBe(false);
    expect(partsToLoad(body.parts!, new Set(['white_matter']), new Set()).map((p) => p.id)).toEqual([part.id]);
  });

  it('every indexed tract is a node of the file, on the right side, inside the head', () => {
    expect(tracts).toHaveLength(87);
    const nodes = new Map<string, { extras: { side: string; layer: string } }>(
      glbJson('/models/anatomy/hcp1065-tracts.glb').nodes.map((n: { name: string }) => [n.name, n])
    );
    const head = regionMembers(ANATOMY_REGIONS.find((r) => r.id === 'head')!, entries);
    for (const t of tracts) {
      expect(nodes.get(t.id)?.extras.layer).toBe('white_matter');
      expect(t.system).toBe('tractography');
      expect(t.nameEn).toMatch(/\(tractography\)$/);
      // Z-Anatomy puts the patient's left at +x.
      if (t.side === 'left') expect(t.box![0]).toBeGreaterThan(0);
      if (t.side === 'right') expect(t.box![0]).toBeLessThan(0);
      expect(head.focus!.has(t.id)).toBe(true);
    }
  });

  it('a tract carries the atlas licence and acknowledgement, other structures keep theirs', () => {
    const cst = tracts.find((t) => t.id === 'HCP1065_CST_L')!;
    expect(structureMetaFromIndex(cst, body).license.sourceName).toBe('HCP1065');
    const tibia = entries.find((e) => e.nameEn === 'Tibia')!;
    expect(structureMetaFromIndex(tibia, body).license.sourceName).toBe('Z-Anatomy');
  });

  it('keeps its direction colours: its material is not taken for a tissue', () => {
    const glb = glbJson('/models/anatomy/hcp1065-tracts.glb');
    for (const m of glb.materials) expect(tissueOf(m.name, 'Corticospinal tract (tractography)', 'white_matter')).toBeNull();
    for (const mesh of glb.meshes) expect(mesh.primitives[0].attributes.COLOR_0).toBeTypeOf('number');
  });

  it('stays out of the nerve simulation', () => {
    for (const t of tracts) expect(nerveKind(t.nameEn, t.system)).toBeNull();
    expect(buildSignalField).toBeTypeOf('function');
  });

  it('keeps the Z-Anatomy names apart from the tract names', () => {
    const za = new Set(entries.filter((e) => e.layer !== 'white_matter').map((e) => e.nameEn));
    for (const t of tracts) expect(za.has(t.nameEn)).toBe(false);
  });
});
