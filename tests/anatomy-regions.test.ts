import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { ANATOMY_ASSET_BUNDLES } from '@/lib/anatomy/anatomyCatalog';
import { parseStructureIndex } from '@/lib/anatomy/structureIndex';
import { ANATOMY_REGIONS, FEMALE_BUNDLE_ID, largestStructures, regionMembers, resolvePathways, ZANATOMY_BUNDLE_ID } from '@/lib/anatomy/regions';

const index = parseStructureIndex(
  JSON.parse(fs.readFileSync(path.join(process.cwd(), 'public/models/anatomy/zanatomy-index.json'), 'utf8'))
);
const region = (id: string) => ANATOMY_REGIONS.find((r) => r.id === id)!;
const names = (ids: Set<string> | null) => index.filter((e) => ids?.has(e.id)).map((e) => e.nameEn);

describe('anatomical regions over the real model', () => {
  it('lists the whole body and the 15 regions, each with its own model, then the detailed organs', () => {
    expect(ANATOMY_REGIONS.filter((r) => !r.group).map((r) => r.id)).toEqual([
      'whole_body', 'head', 'neck', 'thorax', 'heart', 'lungs', 'upper_limb', 'lower_limb', 'pelvis', 'abdomen',
      'digestive', 'sciatic_nerve', 'brachial_plexus', 'vascular', 'female_reproductive', 'male_reproductive',
    ]);
    const organs = ANATOMY_REGIONS.filter((r) => r.group === 'organ');
    expect(organs.length).toBe(22);
    for (const r of ANATOMY_REGIONS) {
      expect(r.nameAr && r.nameEn).toBeTruthy();
      expect(ANATOMY_ASSET_BUNDLES.some((b) => b.id === r.bundleId)).toBe(true);
    }
    for (const r of organs) expect(r.bundleId).toBe(r.id);
    expect(region('female_reproductive').bundleId).toBe(FEMALE_BUNDLE_ID);
    // No region falls back to procedural stand-ins: the proxy bundles are gone.
    expect(ANATOMY_ASSET_BUNDLES.some((b) => /proxy/i.test(b.license.sourceName))).toBe(false);
  });

  it('every index row carries its measured box', () => {
    expect(index.length).toBeGreaterThan(3000);
    expect(index.every((e) => e.box && e.box.every(Number.isFinite))).toBe(true);
  });

  it('whole body is unfiltered; every other Z-Anatomy region selects real structures', () => {
    expect(regionMembers(region('whole_body'), index).focus).toBeNull();
    for (const r of ANATOMY_REGIONS.filter((x) => x.rules)) {
      const m = regionMembers(r, index);
      expect(m.focus!.size, r.id).toBeGreaterThan(15);
      expect(m.layers.size, r.id).toBeGreaterThan(0);
    }
  });

  it('puts the right structures in the right region', () => {
    expect(names(regionMembers(region('heart'), index).focus)).toEqual(expect.arrayContaining(['Left ventricle', 'Right atrium']));
    // A pelvic operation goes through the front abdominal wall: its long muscles reach down from centres above the pelvis.
    const pelvis = regionMembers(region('pelvis'), index);
    expect(names(pelvis.focus)).toEqual(expect.arrayContaining(['Urinary bladder', 'Rectus abdominis muscle', 'Linea alba', 'Transversalis fascia', 'Hypogastric region']));
    expect([...pelvis.layers]).toEqual(expect.arrayContaining(['skin', 'deep_fascia', 'muscles']));
    expect(names(regionMembers(region('lungs'), index).focus)).toEqual(expect.arrayContaining(['Trachea']));
    const sciatic = names(regionMembers(region('sciatic_nerve'), index).focus);
    expect(sciatic).toEqual(expect.arrayContaining(['Sciatic nerve']));
    expect(sciatic.every((n) => !/maxillary/i.test(n))).toBe(true);
    const brachial = names(regionMembers(region('brachial_plexus'), index).focus);
    expect(brachial.some((n) => /median nerve/i.test(n))).toBe(true);
    expect(brachial.some((n) => /maxillary/i.test(n))).toBe(false);
    expect(names(regionMembers(region('male_reproductive'), index).focus)).toEqual(expect.arrayContaining(['Prostate']));
    expect(names(regionMembers(region('digestive'), index).focus)).toEqual(expect.arrayContaining(['Liver']));
    // The thorax keeps abdominal organs out.
    const thorax = names(regionMembers(region('thorax'), index).focus);
    expect(thorax).not.toContain('Liver');
    expect(thorax.some((n) => /vertebra L[1-5]/i.test(n))).toBe(false);
  });

  it('labels the largest structures first', () => {
    const heart = regionMembers(region('heart'), index).focus!;
    const top = largestStructures(index, heart, 3);
    expect(top).toHaveLength(3);
    const vol = (b: number[]) => b[3] * b[4] * b[5];
    expect(vol(top[0].box!)).toBeGreaterThanOrEqual(vol(top[2].box!));
  });

  it('traces pathways through structures that exist in the model', () => {
    const pathways = resolvePathways(index);
    expect(pathways.map((p) => p.id).sort()).toEqual(['za_aorta', 'za_brachial', 'za_left_coronary', 'za_right_coronary', 'za_sciatic']);
    const ids = new Set(index.map((e) => e.id));
    for (const p of pathways) {
      expect(p.orderedNodeIds.length, p.id).toBeGreaterThan(1);
      expect(p.orderedNodeIds.every((id) => ids.has(id)), p.id).toBe(true);
      expect(ids.has(p.originStructureId)).toBe(true);
    }
  });
});
