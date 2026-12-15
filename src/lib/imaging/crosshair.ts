// One point in a scan volume, shown in all three planes (as on a reading station).
// Pixel layout of each plane follows extractPlane in dicom.ts:
//   acquired       (fixed z): across = x, down = y
//   reformat_rows  (fixed y): across = x, down = depth-1-z
//   reformat_cols  (fixed x): across = y, down = depth-1-z

import type { Plane, Volume } from './dicom';

export interface Voxel {
  x: number;
  y: number;
  z: number;
}

type Dims = Pick<Volume, 'cols' | 'rows' | 'depth'>;

const clamp = (v: number, n: number) => Math.min(n - 1, Math.max(0, Math.round(v)));

export function centreVoxel(vol: Dims): Voxel {
  return { x: Math.floor(vol.cols / 2), y: Math.floor(vol.rows / 2), z: Math.floor(vol.depth / 2) };
}

/** Which slice of the plane holds the point, and where the point falls in that slice's pixels. */
export function voxelInPlane(vol: Dims, plane: Plane, v: Voxel): { index: number; px: number; py: number } {
  if (plane === 'acquired') return { index: v.z, px: v.x, py: v.y };
  if (plane === 'reformat_rows') return { index: v.y, px: v.x, py: vol.depth - 1 - v.z };
  return { index: v.x, px: v.y, py: vol.depth - 1 - v.z };
}

/** The point picked at pixel (px, py) of a plane; the plane's own slice stays where it is. */
export function voxelFromPlane(vol: Dims, plane: Plane, v: Voxel, px: number, py: number): Voxel {
  if (plane === 'acquired') return { x: clamp(px, vol.cols), y: clamp(py, vol.rows), z: v.z };
  if (plane === 'reformat_rows') return { x: clamp(px, vol.cols), y: v.y, z: clamp(vol.depth - 1 - py, vol.depth) };
  return { x: v.x, y: clamp(px, vol.rows), z: clamp(vol.depth - 1 - py, vol.depth) };
}

/** Moves the point through the plane's slices by `step`. */
export function stepVoxel(vol: Dims, plane: Plane, v: Voxel, step: number): Voxel {
  if (plane === 'acquired') return { ...v, z: clamp(v.z + step, vol.depth) };
  if (plane === 'reformat_rows') return { ...v, y: clamp(v.y + step, vol.rows) };
  return { ...v, x: clamp(v.x + step, vol.cols) };
}
