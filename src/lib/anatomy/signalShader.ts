// Travelling pulses drawn on a mesh from a per-vertex distance (attribute aSignal = distance + 1).
// Chains onto any shader change the material already has and undoes itself.

import * as THREE from 'three';

export interface SignalUniforms {
  uSigTime: { value: number };
  uSigSpeed: { value: number };
  uSigSpacing: { value: number };
  uSigWidth: { value: number };
  uSigMax: { value: number };
  /** 1: pulses move away from the source; -1: towards it (venous return). */
  uSigDir: { value: number };
  uSigColor: { value: THREE.Color };
  /** How far a passing pulse swells the surface, in the mesh's own units. */
  uSigSwell: { value: number };
}

export function createSignalUniforms(color: THREE.ColorRepresentation): SignalUniforms {
  return {
    uSigTime: { value: 0 },
    uSigSpeed: { value: 1 },
    uSigSpacing: { value: 1 },
    uSigWidth: { value: 0.2 },
    uSigMax: { value: 1 },
    uSigDir: { value: 1 },
    uSigColor: { value: new THREE.Color(color) },
    uSigSwell: { value: 0 },
  };
}

const PULSE = `
float sigPulse(float sig) {
  float d = sig - 1.0;
  float s = uSigTime * uSigSpeed - (uSigDir > 0.0 ? d : uSigMax - d);
  if (sig < 0.5 || s < 0.0) return -1.0;
  float x = mod(s, uSigSpacing);
  return exp(-x * x / (uSigWidth * uSigWidth));
}
`;
const VERT_HEAD = 'attribute float aSignal;\nvarying float vSignal;\nuniform float uSigTime, uSigSpeed, uSigSpacing, uSigWidth, uSigMax, uSigDir, uSigSwell;\n' + PULSE;
const FRAG_HEAD = 'uniform float uSigTime, uSigSpeed, uSigSpacing, uSigWidth, uSigMax, uSigDir;\nuniform vec3 uSigColor;\nvarying float vSignal;\n' + PULSE;
const FRAG_BODY = `
float sigP = sigPulse(vSignal);
if (sigP >= 0.0) totalEmissiveRadiance += uSigColor * (0.25 + 2.6 * sigP);`;
const VERT_BODY = `
vSignal = aSignal;
float sigV = sigPulse(aSignal);
if (sigV > 0.0) transformed += objectNormal * uSigSwell * sigV;`;

/** Adds the pulses to a material; the returned function removes them. */
export function attachSignal(material: THREE.Material, uniforms: SignalUniforms): () => void {
  const prevCompile = material.onBeforeCompile;
  const prevKey = material.customProgramCacheKey;
  material.onBeforeCompile = (shader, renderer) => {
    prevCompile.call(material, shader, renderer);
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>\n${VERT_HEAD}`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>\n${VERT_BODY}`);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\n${FRAG_HEAD}`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>\n${FRAG_BODY}`);
  };
  material.customProgramCacheKey = () => `${prevKey.call(material)}-signal`;
  material.needsUpdate = true;
  return () => {
    material.onBeforeCompile = prevCompile;
    material.customProgramCacheKey = prevKey;
    material.needsUpdate = true;
  };
}

/** Sets the per-vertex distances on a mesh and its lighter moving copy, which share vertices. */
export function setSignalValues(mesh: THREE.Mesh, values: Float32Array | null): void {
  const geometries = [mesh.geometry, mesh.userData.lowGeometry as THREE.BufferGeometry | undefined];
  for (const g of geometries) {
    if (!g) continue;
    if (values) g.setAttribute('aSignal', new THREE.BufferAttribute(values, 1));
    else g.deleteAttribute('aSignal');
  }
}
