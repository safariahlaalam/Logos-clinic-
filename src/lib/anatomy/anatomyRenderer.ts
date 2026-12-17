// Draws the anatomy scene. While the view moves it draws one quick pass; once it is
// still it adds contact shading and then stops, so a resting model costs no battery.
import * as THREE from 'three';
import { GTAOPass } from 'three/examples/jsm/postprocessing/GTAOPass.js';
import { movingPixelRatio, type QualityTier } from './renderQuality';

/** The parts of the occlusion pass used directly, so its result can be laid over the finished picture. */
interface OcclusionInternals {
  gtaoRenderTarget: THREE.WebGLRenderTarget;
  pdRenderTarget: THREE.WebGLRenderTarget;
  blendMaterial: THREE.ShaderMaterial;
  renderPass: (r: THREE.WebGLRenderer, m: THREE.Material, t: THREE.WebGLRenderTarget | null) => void;
}

/** A neutral studio: one large soft light, two side panels and a dim floor, drawn in code. */
function studioScene(): THREE.Scene {
  const scene = new THREE.Scene();
  const panel = (color: string, power: number, w: number, h: number, pos: [number, number, number]) => {
    const m = new THREE.Mesh(
      new THREE.PlaneGeometry(w, h),
      new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(power), side: THREE.DoubleSide })
    );
    m.position.set(...pos);
    m.lookAt(0, 0, 0);
    scene.add(m);
  };
  scene.add(
    new THREE.Mesh(
      new THREE.SphereGeometry(20, 24, 16),
      new THREE.MeshBasicMaterial({ color: new THREE.Color('#59626e').multiplyScalar(0.55), side: THREE.BackSide })
    )
  );
  panel('#fff4e6', 9, 9, 6, [3, 11, 7]);
  panel('#e8f1ff', 4.5, 4, 11, [-12, 2, 4]);
  panel('#fff8f0', 3, 3, 10, [12, 1, 2]);
  panel('#dfeaff', 5, 8, 4, [0, 7, -12]);
  panel('#8d7768', 0.8, 18, 18, [0, -12, 0]);
  return scene;
}

export class AnatomyRenderer {
  readonly renderer: THREE.WebGLRenderer;
  private ao: GTAOPass | null = null;
  private environment: THREE.Texture;
  private key: THREE.DirectionalLight;
  private light = true;
  private ratio: number;
  private size = { w: 1, h: 1 };
  private still = 0;
  /** Whether the resting picture carries contact shading (drawStill's last call). */
  private contactShown = false;
  /** True while meshes show their lighter copies (see showMovingCopies). */
  private lowDetail = false;

  constructor(
    private scene: THREE.Scene,
    private camera: THREE.PerspectiveCamera,
    private tier: QualityTier
  ) {
    const r = new THREE.WebGLRenderer({
      antialias: true,
      preserveDrawingBuffer: true, // needed to export a PNG for the case file
      powerPreference: 'high-performance',
    });
    this.renderer = r;
    this.ratio = this.fullRatio();
    r.localClippingEnabled = true;
    r.toneMapping = THREE.ACESFilmicToneMapping;
    r.toneMappingExposure = 1.05;
    r.shadowMap.type = THREE.PCFSoftShadowMap;
    r.shadowMap.autoUpdate = false;

    const pmrem = new THREE.PMREMGenerator(r);
    const studio = studioScene();
    this.environment = pmrem.fromScene(studio, 0.03).texture;
    pmrem.dispose();
    studio.traverse((o) => {
      const m = o as THREE.Mesh;
      if (!m.isMesh) return;
      m.geometry.dispose();
      (m.material as THREE.Material).dispose();
    });
    scene.environment = this.environment;
    scene.environmentIntensity = 0.62;

    this.key = new THREE.DirectionalLight('#fff3e4', 2.5);
    this.key.position.set(2, 3.5, 4);
    this.key.shadow.bias = -0.0004;
    this.key.shadow.normalBias = 0.004;
    this.key.shadow.radius = 4;
    const back = new THREE.DirectionalLight('#dbe8ff', 1.1);
    back.position.set(-4, 3, -5);
    scene.add(this.key, this.key.target, back);
  }

  private fullRatio(): number {
    return Math.min(window.devicePixelRatio || 1, this.tier.maxPixelRatio);
  }

  setTier(tier: QualityTier, light: boolean): void {
    this.tier = tier;
    this.light = light;
    const shadows = light && tier.shadowMap > 0;
    this.renderer.shadowMap.enabled = shadows;
    this.key.castShadow = shadows;
    if (shadows && this.key.shadow.mapSize.x !== tier.shadowMap) {
      this.key.shadow.mapSize.set(tier.shadowMap, tier.shadowMap);
      this.key.shadow.map?.dispose();
      this.key.shadow.map = null;
    }
    this.ratio = this.fullRatio();
    this.setSize(this.size.w, this.size.h);
    this.sceneChanged();
  }

  setSize(w: number, h: number): void {
    this.size = { w, h };
    this.renderer.setPixelRatio(this.ratio);
    this.renderer.setSize(w, h);
    this.still = 0;
  }

  /** Aims the key light and its shadow at what is shown. */
  frameLight(center: THREE.Vector3, radius: number): void {
    this.key.target.position.copy(center);
    this.key.position.set(0.42, 0.72, 0.85).normalize().multiplyScalar(radius * 3).add(center);
    const cam = this.key.shadow.camera;
    cam.left = cam.bottom = -radius;
    cam.right = cam.top = radius;
    cam.near = radius * 1.5;
    cam.far = radius * 4.5;
    cam.updateProjectionMatrix();
    this.sceneChanged();
  }

  /** Call when anything other than the camera changed. */
  sceneChanged(): void {
    if (this.renderer.shadowMap.enabled) this.renderer.shadowMap.needsUpdate = true;
    this.still = 0;
  }

  /**
   * Swaps every mesh that has a lighter copy (userData.lowGeometry) to it, or back
   * to its full geometry. The copies share the full vertices, so a swap is cheap.
   */
  private showMovingCopies(low: boolean): void {
    if (this.lowDetail === low) return;
    this.lowDetail = low;
    this.scene.traverse((o) => {
      const mesh = o as THREE.Mesh;
      const lowGeometry = mesh.userData?.lowGeometry as THREE.BufferGeometry | undefined;
      if (!mesh.isMesh || !lowGeometry) return;
      if (low && mesh.geometry !== lowGeometry) {
        mesh.userData.fullGeometry = mesh.geometry;
        mesh.geometry = lowGeometry;
      } else if (!low && mesh.userData.fullGeometry) {
        mesh.geometry = mesh.userData.fullGeometry as THREE.BufferGeometry;
        delete mesh.userData.fullGeometry;
      }
    });
    // A shadow drawn from the lighter copies is redrawn once the full ones are back.
    if (!low && this.renderer.shadowMap.enabled) this.renderer.shadowMap.needsUpdate = true;
  }

  /** Runs fn with every mesh at full detail (for picking), then restores what was shown. */
  withFullDetail<T>(fn: () => T): T {
    const was = this.lowDetail;
    this.showMovingCopies(false);
    try {
      return fn();
    } finally {
      if (was) {
        const shadow = this.renderer.shadowMap.needsUpdate;
        this.showMovingCopies(true);
        this.renderer.shadowMap.needsUpdate = shadow;
      }
    }
  }

  /** One quick frame while the view is moving. */
  drawMoving(frameMs: number): void {
    this.showMovingCopies(true);
    const full = this.fullRatio();
    const next = movingPixelRatio(this.ratio, full, frameMs);
    if (Math.abs(next - this.ratio) > 0.05) {
      this.ratio = next;
      this.setSize(this.size.w, this.size.h);
    }
    this.still = 0;
    this.renderer.render(this.scene, this.camera);
  }

  /**
   * One frame of continuous animation (a heartbeat, pulsing vessels, breathing): every mesh at
   * full detail, but the resolution adapts to the frame time as it does while the view moves,
   * since the cost of these frames is in the pixels. The full resolution returns at rest.
   */
  drawAnimating(frameMs: number): void {
    this.showMovingCopies(false);
    const next = movingPixelRatio(this.ratio, this.fullRatio(), frameMs);
    if (Math.abs(next - this.ratio) > 0.05) {
      this.ratio = next;
      this.setSize(this.size.w, this.size.h);
    }
    this.still = 0;
    this.renderer.render(this.scene, this.camera);
  }

  /** Draws the resting picture, fading the contact shading in over a few frames. False once complete. */
  drawStill(contact: boolean, viewDistance: number): boolean {
    this.showMovingCopies(false);
    const full = this.fullRatio();
    if (this.ratio !== full) {
      this.ratio = full;
      this.setSize(this.size.w, this.size.h);
    }
    this.renderer.render(this.scene, this.camera);
    this.contactShown = contact && !!this.light && !!this.tier.occlusionSamples;
    if (!this.contactShown) return false;

    if (this.still === 0) this.computeOcclusion(viewDistance);
    this.still += 1;
    this.blendOcclusion();
    return this.still < 6;
  }

  /** Lays the computed contact shading over the frame, faded in over the first frames at rest. */
  private blendOcclusion(): void {
    const ao = this.ao as unknown as OcclusionInternals;
    ao.blendMaterial.uniforms.intensity.value = Math.min(1, this.still / 6) * 0.85;
    ao.blendMaterial.uniforms.tDiffuse.value = ao.pdRenderTarget.texture;
    ao.renderPass(this.renderer, ao.blendMaterial, null);
  }

  /**
   * Draws the scene from another camera, cut by extra planes, into a 2D canvas (the sections
   * beside the model), at full detail and with the same lighting. The section is drawn in a
   * corner of this canvas and copied out; the main picture is drawn again before the browser
   * shows anything, so it never flashes.
   */
  drawInto(camera: THREE.Camera, planes: THREE.Plane[], out: HTMLCanvasElement): void {
    const r = this.renderer;
    const ratio = r.getPixelRatio();
    // Drawn inside the main canvas, so at most its size; the 2D canvas stretches it back.
    const cw = Math.max(1, Math.min(out.clientWidth, this.size.w));
    const ch = Math.max(1, Math.min(out.clientHeight, this.size.h));
    const dw = Math.round(cw * ratio);
    const dh = Math.round(ch * ratio);
    if (out.width !== dw) out.width = dw;
    if (out.height !== dh) out.height = dh;
    const ctx = out.getContext('2d');
    if (!ctx) return;
    const keep = r.clippingPlanes;
    this.withFullDetail(() => {
      r.clippingPlanes = planes;
      r.setScissorTest(true);
      r.setViewport(0, 0, cw, ch);
      r.setScissor(0, 0, cw, ch);
      r.render(this.scene, camera);
      ctx.clearRect(0, 0, dw, dh);
      ctx.drawImage(r.domElement, 0, r.domElement.height - dh, dw, dh, 0, 0, dw, dh);
      r.setScissorTest(false);
      r.clippingPlanes = keep;
      r.setViewport(0, 0, this.size.w, this.size.h);
    });
    // The main picture again, as it was: same camera, so its contact shading still applies.
    r.render(this.scene, this.camera);
    if (this.contactShown && this.still > 0) this.blendOcclusion();
  }

  private computeOcclusion(viewDistance: number): void {
    const w = Math.round(this.size.w * this.ratio);
    const h = Math.round(this.size.h * this.ratio);
    if (!this.ao) {
      this.ao = new GTAOPass(this.scene, this.camera, w, h);
      this.ao.output = GTAOPass.OUTPUT.Off;
    }
    this.ao.setSize(w, h);
    this.ao.updateGtaoMaterial({
      radius: viewDistance * 0.045,
      distanceExponent: 1.4,
      thickness: viewDistance * 0.04,
      scale: 1.15,
      samples: this.tier.occlusionSamples,
    });
    // The occlusion pass draws surfaces again; the finished shadow map is kept.
    const target = (this.ao as unknown as OcclusionInternals).gtaoRenderTarget;
    this.ao.render(this.renderer, target, target, 0, false);
  }

  dispose(): void {
    this.ao?.dispose();
    this.environment.dispose();
    this.key.shadow.map?.dispose();
    this.key.dispose();
    this.renderer.dispose();
  }
}
