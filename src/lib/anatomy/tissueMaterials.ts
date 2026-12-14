// One surface recipe per kind of tissue. Colour, moisture and grain are illustrative:
// they come from formulas in the shader (no image textures, so no extra licences or
// downloads) and never move a vertex, so shapes stay exactly as the atlas has them.
import * as THREE from 'three';
import type { QualityTier } from './renderQuality';

export type TissueId =
  | 'skin' | 'muscle' | 'heart' | 'tendon' | 'ligament' | 'fascia' | 'bone' | 'tooth' | 'cartilage'
  | 'artery' | 'vein' | 'nerve' | 'brain' | 'whiteMatter' | 'deepNucleus' | 'fluid' | 'eye' | 'iris'
  | 'liver' | 'kidney' | 'spleen' | 'lung' | 'airway' | 'bowel' | 'mucosa' | 'gallbladder' | 'bladder'
  | 'gland' | 'duct' | 'lymph' | 'fat' | 'nail' | 'organ';

/** 0 even, 1 fibres along the long axis, 2 pores and grain, 3 lobules, 4 soft mottling. */
type Pattern = 0 | 1 | 2 | 3 | 4;

export interface TissueRecipe {
  color: string;
  /** Colour of the valleys between fibres or lobules. */
  deep: string;
  roughness: number;
  /** Moist film over the surface. */
  wet: number;
  /** Light carried under the surface, and its tint. */
  scatter: number;
  scatterColor: string;
  pattern: Pattern;
  /** Pattern repeats per centimetre. */
  scale: number;
  /** Strength of the relief and of the colour change. */
  relief: number;
  tint: number;
}

const r = (
  color: string, deep: string, roughness: number, wet: number, scatter: number, scatterColor: string,
  pattern: Pattern, scale: number, relief: number, tint: number
): TissueRecipe => ({ color, deep, roughness, wet, scatter, scatterColor, pattern, scale, relief, tint });

export const TISSUES: Record<TissueId, TissueRecipe> = {
  skin: r('#c98f72', '#a5674d', 0.56, 0.05, 0.55, '#d9543a', 2, 9, 0.16, 0.25),
  muscle: r('#83403a', '#4a1c18', 0.5, 0.28, 0.2, '#a8483a', 1, 5.5, 0.42, 0.6),
  heart: r('#7f3e37', '#4c1d19', 0.4, 0.45, 0.22, '#a5463a', 1, 4.5, 0.32, 0.5),
  tendon: r('#dcd3bd', '#a99b7e', 0.36, 0.3, 0.25, '#e0b890', 1, 9, 0.34, 0.42),
  ligament: r('#cfc2a1', '#9c8a67', 0.46, 0.2, 0.22, '#dcae80', 1, 8, 0.36, 0.45),
  fascia: r('#d3c3a8', '#a8947a', 0.5, 0.2, 0.35, '#dba083', 1, 7, 0.22, 0.35),
  bone: r('#ddd0b1', '#ab966e', 0.62, 0.04, 0.22, '#d99e66', 2, 7, 0.3, 0.42),
  tooth: r('#eee7d3', '#d2c096', 0.2, 0.55, 0.4, '#efd29a', 0, 3, 0.04, 0.2),
  cartilage: r('#c9d6d8', '#9db2b8', 0.3, 0.35, 0.45, '#b9d4dc', 4, 3, 0.06, 0.28),
  artery: r('#a03d35', '#6d201a', 0.34, 0.42, 0.28, '#cc4a38', 1, 10, 0.12, 0.28),
  vein: r('#3f5078', '#26304f', 0.36, 0.42, 0.35, '#6b4c8a', 1, 9, 0.1, 0.28),
  nerve: r('#dcc27c', '#a98a45', 0.42, 0.25, 0.3, '#e8ab55', 1, 11, 0.24, 0.4),
  brain: r('#c9a195', '#98655c', 0.38, 0.45, 0.45, '#d9685a', 4, 3, 0.12, 0.42),
  whiteMatter: r('#e4dccb', '#c0b095', 0.46, 0.25, 0.35, '#e3b697', 1, 8, 0.12, 0.25),
  deepNucleus: r('#a4757f', '#77505b', 0.46, 0.25, 0.35, '#b9606a', 4, 4, 0.1, 0.3),
  fluid: r('#8fb4cc', '#6d93ae', 0.14, 0.6, 0.5, '#a5cbe0', 0, 2, 0, 0.1),
  eye: r('#e6e6e2', '#cfc4bd', 0.1, 0.85, 0.35, '#e0a79b', 0, 2, 0, 0.12),
  iris: r('#51708a', '#2b3f52', 0.2, 0.7, 0.2, '#7aa0bd', 1, 14, 0.12, 0.5),
  liver: r('#6e2b22', '#47150f', 0.28, 0.55, 0.25, '#96281a', 4, 3.4, 0.06, 0.32),
  kidney: r('#7d3630', '#531b17', 0.28, 0.55, 0.26, '#a43325', 4, 3, 0.07, 0.35),
  spleen: r('#5d2833', '#3a121c', 0.3, 0.5, 0.25, '#85273a', 4, 3, 0.07, 0.35),
  lung: r('#cb9a94', '#7f5f63', 0.5, 0.3, 0.5, '#dc6f63', 3, 1.7, 0.2, 0.5),
  airway: r('#d8bda6', '#ab8570', 0.42, 0.35, 0.35, '#de8c70', 1, 3, 0.2, 0.32),
  bowel: r('#c98f7b', '#9c5d50', 0.32, 0.55, 0.45, '#da5d48', 4, 2.4, 0.16, 0.4),
  mucosa: r('#b9625c', '#84352f', 0.26, 0.65, 0.5, '#dd4334', 4, 4, 0.14, 0.35),
  gallbladder: r('#56723a', '#384d22', 0.24, 0.65, 0.4, '#8aa04a', 4, 3, 0.05, 0.3),
  bladder: r('#c08a79', '#93594c', 0.36, 0.45, 0.4, '#d25f4a', 1, 4, 0.14, 0.35),
  gland: r('#c3936f', '#8f5d43', 0.44, 0.35, 0.4, '#d97650', 3, 3.6, 0.3, 0.5),
  duct: r('#cfb58f', '#a1835d', 0.4, 0.35, 0.35, '#dd9c6a', 1, 7, 0.12, 0.3),
  lymph: r('#86a372', '#58744a', 0.42, 0.35, 0.35, '#b2bf7a', 4, 4, 0.14, 0.35),
  fat: r('#e0bd63', '#b98c35', 0.4, 0.4, 0.5, '#eda140', 3, 2.6, 0.3, 0.4),
  nail: r('#e2bfb0', '#c99a88', 0.22, 0.4, 0.4, '#e58a78', 1, 8, 0.05, 0.15),
  organ: r('#8a4338', '#5b221b', 0.32, 0.45, 0.3, '#b5382a', 4, 3, 0.1, 0.35),
};

/** Organs whose atlas material is only "Organ": the structure's name says which one. */
const BY_NAME: Array<[RegExp, TissueId]> = [
  [/\bliver\b/i, 'liver'],
  [/\bkidney\b/i, 'kidney'],
  [/\bspleen\b/i, 'spleen'],
  [/lobe of (left|right) lung|\blung\b/i, 'lung'],
  [/urinary bladder/i, 'bladder'],
];

const BY_MATERIAL: Array<[RegExp, TissueId]> = [
  [/^Pulmonary artery/, 'vein'], // atlas convention: vessels carrying oxygen-poor blood are blue
  [/^Pulmonary vein|Artery/, 'artery'],
  [/Vein/, 'vein'],
  [/^Nerve/, 'nerve'],
  [/Lymph/, 'lymph'],
  [/Gland/, 'gland'],
  [/Teeth|Dentine/, 'tooth'],
  [/Bone|Suture/, 'bone'],
  [/Cartilage/, 'cartilage'],
  [/Ligament|Articular capsule/, 'ligament'],
  [/Tendon/, 'tendon'],
  [/Bursa|LCR/, 'fluid'],
  [/Fascia|Peritoneum/, 'fascia'],
  [/Skin/, 'skin'],
  [/Nail/, 'nail'],
  [/^Fat/, 'fat'],
  [/White matter/, 'whiteMatter'],
  [/Nucleus/, 'deepNucleus'],
  [/Cerebellum|lobe|Brain|Insula|sulci/i, 'brain'],
  [/Cornea|^Eye/, 'eye'],
  [/Iris/, 'iris'],
  [/Lung/, 'lung'],
  [/Bronchi/, 'airway'],
  [/Mucosa/, 'mucosa'],
  [/Intestine/, 'bowel'],
  [/Gallbladder/, 'gallbladder'],
  [/Ductus/, 'duct'],
  [/^Organ/, 'organ'],
];

/**
 * Which tissue a piece of a structure is made of, from its atlas material, name and
 * layer. Null when the atlas does not say; the piece then keeps its atlas colour.
 */
export function tissueOf(materialName: string, nameEn: string, layer: string): TissueId | null {
  const mat = materialName.replace(/\.\d{3}$/, '');
  const fromMaterial = BY_MATERIAL.find(([re]) => re.test(mat))?.[1];
  if (fromMaterial === 'organ') return BY_NAME.find(([re]) => re.test(nameEn))?.[1] ?? 'organ';
  if (fromMaterial) return fromMaterial;
  // Muscles are named by their action (Flexion, Adductor...); in the vessel file those names are heart wall.
  if (layer === 'muscles') return 'muscle';
  if (layer === 'vascular') return 'heart';
  return null;
}

// ---- Shader ----

const NOISE = /* glsl */ `
uniform mat3 normalMatrix;
uniform vec3 uFibre;
uniform vec3 uDeep;
uniform vec3 uScatterColor;
uniform vec4 uGrain; // scale, relief, tint, scatter
varying vec3 vTissue;
float lgHash(vec3 p) {
  p = fract(p * 0.1031);
  p += dot(p, p.zyx + 31.32);
  return fract((p.x + p.y) * p.z);
}
// Value noise with its exact slope: x value, yzw gradient.
vec4 lgNoise(vec3 x) {
  vec3 i = floor(x), w = fract(x);
  vec3 u = w * w * w * (w * (w * 6.0 - 15.0) + 10.0);
  vec3 du = 30.0 * w * w * (w * (w - 2.0) + 1.0);
  float a = lgHash(i), b = lgHash(i + vec3(1, 0, 0)), c = lgHash(i + vec3(0, 1, 0)), d = lgHash(i + vec3(1, 1, 0));
  float e = lgHash(i + vec3(0, 0, 1)), f = lgHash(i + vec3(1, 0, 1)), g = lgHash(i + vec3(0, 1, 1)), h = lgHash(i + vec3(1, 1, 1));
  float k1 = b - a, k2 = c - a, k3 = e - a, k4 = a - b - c + d, k5 = a - c - e + g, k6 = a - b - e + f, k7 = -a + b + c - d + e - f - g + h;
  return vec4(a + k1 * u.x + k2 * u.y + k3 * u.z + k4 * u.x * u.y + k5 * u.y * u.z + k6 * u.z * u.x + k7 * u.x * u.y * u.z,
    du * vec3(k1 + k4 * u.y + k6 * u.z + k7 * u.y * u.z, k2 + k5 * u.z + k4 * u.x + k7 * u.z * u.x, k3 + k6 * u.x + k5 * u.y + k7 * u.x * u.y));
}
// Detail finer than a pixel is faded out instead of shimmering.
float lgFade(float pixel, float freq) { return 1.0 - smoothstep(0.25, 0.8, pixel * freq); }
vec4 lgOctave(vec3 p, float freq) {
  #if LG_PATTERN == 1
    // Fibres: noise stretched along the fibre direction.
    vec4 n = lgNoise((p - uFibre * dot(p, uFibre) * 0.95) * freq);
    n.yzw -= uFibre * dot(n.yzw, uFibre) * 0.95;
  #else
    vec4 n = lgNoise(p * freq);
  #endif
  n.yzw *= freq;
  n.x -= 0.5;
  #if LG_PATTERN == 3
    n.yzw *= sign(n.x) * 1.7;
    n.x = abs(n.x) * 1.7 - 0.4;
  #endif
  return n;
}
vec4 lgPattern(vec3 p, float pixel) {
  vec4 h = vec4(0.5, 0.0, 0.0, 0.0);
  #if LG_PATTERN > 0
    float k = lgFade(pixel, uGrain.x);
    if (k > 0.0) h += lgOctave(p, uGrain.x) * k * LG_GAIN;
    #if LG_DETAIL > 1
      float k2 = lgFade(pixel, uGrain.x * 3.7);
      if (k2 > 0.0) h += lgOctave(p + 7.1, uGrain.x * 3.7) * k2 * LG_GAIN * 0.32;
    #endif
  #endif
  return h;
}
`;

const SURFACE = /* glsl */ `
#include <color_fragment>
vec4 lgH = vec4(0.5, 0.0, 0.0, 0.0);
#if LG_DETAIL > 0
  lgH = lgPattern(vTissue, length(fwidth(vTissue)));
  // A broad, slow change of tone, so that no surface is one flat colour.
  float lgBroad = lgNoise(vTissue * 0.55 + 11.0).x - 0.5;
  float lgValley = clamp((0.62 - lgH.x) * 1.5 + lgBroad * 0.7, 0.0, 1.0);
  diffuseColor.rgb = mix(diffuseColor.rgb, uDeep, lgValley * uGrain.z);
  #if LG_PATTERN == 1
    // Thin pale connective tissue catches the light between bundles.
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.62, 0.47, 0.41), smoothstep(0.78, 1.15, lgH.x + lgBroad * 0.35) * uGrain.z * 0.45);
  #endif
  diffuseColor.rgb *= 1.0 + (lgH.x - 0.5) * uGrain.z * 0.35;
#endif
`;

const RELIEF = /* glsl */ `
#include <normal_fragment_maps>
#if LG_DETAIL > 0
  vec3 lgSlope = normalMatrix * lgH.yzw / max(length(normalMatrix[0]), 1e-6);
  lgSlope -= normal * dot(normal, lgSlope);
  normal = normalize(normal - lgSlope * uGrain.y * 0.045 * (gl_FrontFacing ? 1.0 : -1.0));
  roughnessFactor = clamp(roughnessFactor + (0.5 - lgH.x) * 0.28 * uGrain.z, 0.08, 1.0);
#endif
`;

// Light that enters the tissue and leaves nearby: soft past the shadow edge, and at the rim.
const SCATTER = /* glsl */ `
#include <lights_fragment_end>
{
  vec3 lgSoft = vec3(0.0);
  #if NUM_DIR_LIGHTS > 0
    float lgNL = dot(geometryNormal, directionalLights[0].direction);
    lgSoft = directionalLights[0].color * (saturate((lgNL + 0.45) / 1.45) - saturate(lgNL)) * RECIPROCAL_PI;
  #endif
  float lgRim = pow(1.0 - saturate(dot(geometryNormal, geometryViewDir)), 3.0);
  reflectedLight.indirectDiffuse += uGrain.w * diffuseColor.rgb * uScatterColor * (lgSoft * 1.6 + lgRim * 0.35);
}
`;

/** With a cut open, the inside of a structure is filled with a flat, darker shade of it. */
const SECTION = /* glsl */ `
#include <opaque_fragment>
#if NUM_CLIPPING_PLANES > 0
  if (!gl_FrontFacing) gl_FragColor.rgb = diffuseColor.rgb * 0.55;
#endif
`;

export interface TissueMaterialOptions {
  tissue: TissueId;
  /** Centimetres per unit of the mesh's own coordinates. */
  cmPerUnit: number;
  fibre: [number, number, number];
  tier: QualityTier;
  light: boolean;
}

export function createTissueMaterial(o: TissueMaterialOptions): THREE.MeshPhysicalMaterial {
  const t = TISSUES[o.tissue];
  const m = new THREE.MeshPhysicalMaterial({ color: t.color, roughness: t.roughness, metalness: 0, side: THREE.DoubleSide });
  m.name = `tissue-${o.tissue}`;
  m.userData.tissue = o.tissue;
  const uniforms = {
    uFibre: { value: new THREE.Vector3(...o.fibre) },
    uDeep: { value: new THREE.Color(t.deep) },
    uScatterColor: { value: new THREE.Color(t.scatterColor) },
    uGrain: { value: new THREE.Vector4(t.scale, t.relief, t.tint, t.scatter) },
    uCm: { value: o.cmPerUnit },
  };
  const gain = t.pattern === 2 || t.pattern === 4 ? '0.6' : '1.0';
  m.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    const defines = `#define LG_PATTERN ${t.pattern}\n#define LG_DETAIL ${m.userData.detail ?? 0}\n#define LG_GAIN ${gain}\n`;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nuniform float uCm;\nvarying vec3 vTissue;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvTissue = position * uCm;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\n${defines}${NOISE}`)
      .replace('#include <color_fragment>', SURFACE)
      .replace('#include <normal_fragment_maps>', RELIEF)
      .replace('#include <lights_fragment_end>', SCATTER)
      .replace('#include <opaque_fragment>', SECTION);
  };
  m.customProgramCacheKey = () => `logos-tissue-${t.pattern}-${m.userData.detail ?? 0}`;
  applyTissueQuality(m, o.tier, o.light);
  return m;
}

/** Re-tunes an existing tissue material for another quality setting. */
export function applyTissueQuality(m: THREE.Material, tier: QualityTier, light: boolean): void {
  const tissue = m.userData.tissue as TissueId | undefined;
  if (!tissue) return;
  const mat = m as THREE.MeshPhysicalMaterial;
  const t = TISSUES[tissue];
  // The moist film is a second reflection, drawn only where it shows and the setting allows it.
  mat.clearcoat = light && tier.detail > 0 && t.wet >= 0.25 ? t.wet : 0;
  mat.clearcoatRoughness = 0.28;
  mat.specularIntensity = 0.55 + t.wet * 0.45;
  mat.userData.detail = tier.detail;
  mat.needsUpdate = true;
}
