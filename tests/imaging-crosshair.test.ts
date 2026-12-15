import { describe, expect, it } from 'vitest';
import { extractPlane, type Plane, type Volume } from '@/lib/imaging/dicom';
import { centreVoxel, stepVoxel, voxelFromPlane, voxelInPlane } from '@/lib/imaging/crosshair';

// A 4 x 3 x 5 volume whose value encodes its own voxel: x + 10 y + 100 z.
const cols = 4;
const rows = 3;
const depth = 5;
const data = new Float32Array(cols * rows * depth);
for (let z = 0; z < depth; z++) for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) data[z * rows * cols + y * cols + x] = x + 10 * y + 100 * z;
const vol = { cols, rows, depth, data, spacing: [1, 1, 1], acquired: 'axial', modality: 'CT', windowCenter: null, windowWidth: null, invert: false, min: 0, max: 423, skipped: 0 } as Volume;

const planes: Plane[] = ['acquired', 'reformat_rows', 'reformat_cols'];

describe('crosshair across the three planes', () => {
  it('finds the same voxel in every plane the pixels show', () => {
    const v = { x: 3, y: 1, z: 2 };
    for (const plane of planes) {
      const { index, px, py } = voxelInPlane(vol, plane, v);
      const img = extractPlane(vol, plane, index);
      expect(img.values[py * img.width + px]).toBe(v.x + 10 * v.y + 100 * v.z);
    }
  });

  it('a click in one plane moves the other two and keeps its own slice', () => {
    const start = centreVoxel(vol);
    for (const plane of planes) {
      const { index } = voxelInPlane(vol, plane, start);
      const img = extractPlane(vol, plane, index);
      const picked = voxelFromPlane(vol, plane, start, 1, 0);
      expect(voxelInPlane(vol, plane, picked).index).toBe(index);
      expect(picked.x + 10 * picked.y + 100 * picked.z).toBe(img.values[1]);
    }
  });

  it('steps through slices and stops at the ends', () => {
    expect(stepVoxel(vol, 'acquired', { x: 0, y: 0, z: 4 }, 3).z).toBe(4);
    expect(stepVoxel(vol, 'reformat_rows', { x: 0, y: 1, z: 0 }, -5).y).toBe(0);
    expect(stepVoxel(vol, 'reformat_cols', { x: 1, y: 0, z: 0 }, 1).x).toBe(2);
  });
});
