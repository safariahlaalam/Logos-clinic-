'use client';

// The LOGOS AI identity: a glass orb holding the Greek capital Λ, circled by
// tilted orbital rings that turn independently, with light running along them
// and sparks floating round it. Plain three.js. Its motion follows the
// assistant: idle, listening (pulse), thinking (energy swirl), responding
// (expanding orbits), complete (success pulse), and its own colour for a
// recommendation (violet), a warning (amber), a critical alert (red, fast pulse) and an error.

import React, { useEffect, useRef } from 'react';
import * as THREE from 'three';
import type { RobotAnimationState } from '@/components/ai/LogosRobotMascot3D';

export type OrbMode = 'idle' | 'listening' | 'thinking' | 'responding' | 'complete' | 'recommend' | 'caution' | 'critical' | 'error';

/** The orb's mode for an assistant state. */
export function orbModeFor(state: RobotAnimationState): OrbMode {
  switch (state) {
    case 'attention':
      return 'recommend';
    case 'listening':
    case 'waking':
      return 'listening';
    case 'thinking':
    case 'searching':
    case 'analyzing':
      return 'thinking';
    case 'speaking':
      return 'responding';
    case 'success':
      return 'complete';
    case 'caution':
      return 'caution';
    case 'critical':
      return 'critical';
    case 'error':
      return 'error';
    default:
      return 'idle';
  }
}

/** Main and second colour of each mode. */
const TINT: Record<OrbMode, [number, number]> = {
  idle: [0x38bdf8, 0x22d3ee],
  listening: [0x3b82f6, 0x22d3ee],
  thinking: [0x818cf8, 0xa78bfa],
  responding: [0x22d3ee, 0x60a5fa],
  complete: [0x34d399, 0x22d3ee],
  recommend: [0xa78bfa, 0xc4b5fd],
  caution: [0xf59e0b, 0xfcd34d],
  critical: [0xef4444, 0xfca5a5],
  error: [0xf87171, 0xa78bfa],
};

/** How fast the rings turn and how far they open out in each mode. */
const MOTION: Record<OrbMode, { spin: number; spread: number; pulse: number; swirl: number }> = {
  idle: { spin: 1, spread: 1, pulse: 0, swirl: 0 },
  listening: { spin: 1.2, spread: 1, pulse: 1, swirl: 0 },
  thinking: { spin: 3.2, spread: 0.94, pulse: 0.3, swirl: 1 },
  responding: { spin: 1.8, spread: 1.14, pulse: 0.5, swirl: 0.3 },
  complete: { spin: 0.8, spread: 1.04, pulse: 1, swirl: 0 },
  recommend: { spin: 1.3, spread: 1.06, pulse: 0.5, swirl: 0.2 },
  caution: { spin: 1.4, spread: 1, pulse: 0.8, swirl: 0 },
  critical: { spin: 2.2, spread: 0.98, pulse: 1.6, swirl: 0 },
  error: { spin: 0.6, spread: 0.96, pulse: 0.8, swirl: 0 },
};

export interface LogosLambdaOrbProps {
  state: RobotAnimationState;
  /** Stops drawing (a closed panel, a hidden page). */
  paused?: boolean;
  className?: string;
  /** Accessible name; the orb is decorative when omitted. */
  label?: string;
}

/** A soft round glow, drawn once on a canvas. */
function glowTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d')!;
  const r = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  r.addColorStop(0, 'rgba(255,255,255,1)');
  r.addColorStop(0.25, 'rgba(255,255,255,0.55)');
  r.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = r;
  g.fillRect(0, 0, 128, 128);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/** The capital Λ as a solid: two strokes meeting at a sharp apex. */
function lambdaGeometry(): THREE.ExtrudeGeometry {
  const s = new THREE.Shape();
  const h = 0.66, w = 0.44, t = 0.09; // height, half width at the feet, stroke width (across)
  s.moveTo(-w, -h / 2);
  s.lineTo(0, h / 2);
  s.lineTo(w, -h / 2);
  s.lineTo(w - t, -h / 2);
  // The inner edges run parallel to the outer ones, so both strokes keep their width up to the apex.
  s.lineTo(0, h / 2 - (t * h) / w);
  s.lineTo(-w + t, -h / 2);
  s.closePath();
  const g = new THREE.ExtrudeGeometry(s, { depth: 0.08, bevelEnabled: true, bevelThickness: 0.015, bevelSize: 0.012, bevelSegments: 2 });
  g.center();
  return g;
}

/** Fresnel rim: bright at the sphere's edge, clear in the middle. */
const RIM_VERTEX = `
varying vec3 vN; varying vec3 vV;
void main() {
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  vN = normalize(normalMatrix * normal);
  vV = normalize(-mv.xyz);
  gl_Position = projectionMatrix * mv;
}`;
const RIM_FRAGMENT = `
uniform vec3 uColor; uniform float uPower; uniform float uStrength;
varying vec3 vN; varying vec3 vV;
void main() {
  float f = pow(1.0 - max(dot(vN, vV), 0.0), uPower);
  gl_FragColor = vec4(uColor * f * uStrength, f * uStrength);
}`;

export function LogosLambdaOrb({ state, paused = false, className = '', label }: LogosLambdaOrbProps) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const modeRef = useRef<OrbMode>(orbModeFor(state));
  const pausedRef = useRef(paused);
  modeRef.current = orbModeFor(state);
  pausedRef.current = paused;

  useEffect(() => {
    const mount = mountRef.current;
    if (!mount) return;
    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'low-power' });
    } catch {
      mount.dataset.fallback = 'true'; // no WebGL: the CSS orb behind stays
      return;
    }
    // Drawn at three times its size on screen (it is small), so the Λ and the rings stay sharp.
    renderer.setPixelRatio(3);
    renderer.setClearColor(0x000000, 0);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    mount.appendChild(renderer.domElement);
    renderer.domElement.style.cssText = 'width:100%;height:100%;display:block';

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(32, 1, 0.1, 20);
    camera.position.set(0, 0.25, 5.1);
    camera.lookAt(0, 0, 0);
    const disposables: Array<{ dispose(): void }> = [];
    const keep = <T extends { dispose(): void }>(x: T) => (disposables.push(x), x);
    const glow = keep(glowTexture());

    // ---- The glass orb ----
    const orb = new THREE.Group();
    scene.add(orb);
    const sphereGeo = keep(new THREE.SphereGeometry(0.72, 64, 48));
    const glass = keep(
      new THREE.MeshPhysicalMaterial({ color: 0x1d4ed8, roughness: 0.08, metalness: 0, clearcoat: 1, clearcoatRoughness: 0.05, transparent: true, opacity: 0.34, emissive: 0x0b1f5c, emissiveIntensity: 0.6, depthWrite: false })
    );
    orb.add(new THREE.Mesh(sphereGeo, glass));
    const rimMat = keep(
      new THREE.ShaderMaterial({ vertexShader: RIM_VERTEX, fragmentShader: RIM_FRAGMENT, uniforms: { uColor: { value: new THREE.Color(0x38bdf8) }, uPower: { value: 2.4 }, uStrength: { value: 1.4 } }, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false })
    );
    orb.add(new THREE.Mesh(sphereGeo, rimMat));
    // Outer halo and inner light.
    const halo = new THREE.Sprite(keep(new THREE.SpriteMaterial({ map: glow, color: 0x2563eb, transparent: true, opacity: 0.55, blending: THREE.AdditiveBlending, depthWrite: false })));
    halo.scale.setScalar(2.6);
    scene.add(halo);
    const core = new THREE.Sprite(keep(new THREE.SpriteMaterial({ map: glow, color: 0x7dd3fc, transparent: true, opacity: 0.45, blending: THREE.AdditiveBlending, depthWrite: false })));
    core.scale.setScalar(1.25);
    orb.add(core);

    // ---- Λ ----
    const lambdaMat = keep(new THREE.MeshStandardMaterial({ color: 0xbae6fd, emissive: 0x38bdf8, emissiveIntensity: 1.6, roughness: 0.25, metalness: 0.1 }));
    const lambda = new THREE.Mesh(keep(lambdaGeometry()), lambdaMat);
    orb.add(lambda);
    const lambdaGlow = new THREE.Sprite(keep(new THREE.SpriteMaterial({ map: glow, color: 0x22d3ee, transparent: true, opacity: 0.4, blending: THREE.AdditiveBlending, depthWrite: false })));
    lambdaGlow.scale.set(0.9, 0.9, 1);
    lambdaGlow.position.z = -0.05;
    orb.add(lambdaGlow);

    scene.add(new THREE.AmbientLight(0x93c5fd, 0.6));
    const key = new THREE.PointLight(0x67e8f9, 6, 8);
    key.position.set(1.6, 1.4, 2.4);
    scene.add(key);
    const back = new THREE.PointLight(0xa78bfa, 4, 8);
    back.position.set(-1.8, -0.6, -1.2);
    scene.add(back);

    // ---- Orbital rings, each tilted differently, with light running along them ----
    const RINGS = [
      { r: 1.12, tiltX: 1.3, tiltZ: 0.32, speed: 0.35, color: 0x38bdf8, sparks: 3 },
      { r: 1.24, tiltX: 2.05, tiltZ: -0.5, speed: -0.24, color: 0x22d3ee, sparks: 2 },
      { r: 1.0, tiltX: 0.7, tiltZ: 1.05, speed: 0.48, color: 0xa78bfa, sparks: 2 },
    ];
    const rings = RINGS.map((d) => {
      const pivot = new THREE.Group();
      // Tipped back by tiltX, then leaned sideways by tiltZ in the view, so each ring crosses the others.
      pivot.rotation.set(d.tiltX, 0, d.tiltZ, 'ZXY');
      scene.add(pivot);
      const spin = new THREE.Group();
      pivot.add(spin);
      const mat = keep(new THREE.MeshBasicMaterial({ color: d.color, transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false }));
      const ring = new THREE.Mesh(keep(new THREE.TorusGeometry(d.r, 0.009, 8, 160)), mat);
      spin.add(ring);
      const haze = new THREE.Mesh(keep(new THREE.TorusGeometry(d.r, 0.035, 8, 120)), keep(new THREE.MeshBasicMaterial({ color: d.color, transparent: true, opacity: 0.12, blending: THREE.AdditiveBlending, depthWrite: false })));
      spin.add(haze);
      const sparks = Array.from({ length: d.sparks }, (_, i) => {
        const sp = new THREE.Sprite(keep(new THREE.SpriteMaterial({ map: glow, color: 0xe0f2fe, transparent: true, opacity: 0.95, blending: THREE.AdditiveBlending, depthWrite: false })));
        sp.scale.setScalar(0.16);
        sp.userData.phase = (i / d.sparks) * Math.PI * 2;
        spin.add(sp);
        return sp;
      });
      return { d, pivot, spin, ring, mat, sparks };
    });

    // ---- Floating sparks ----
    const N = 140;
    const pos = new Float32Array(N * 3);
    const seed = new Float32Array(N);
    for (let i = 0; i < N; i++) {
      const a = Math.random() * Math.PI * 2, b = Math.acos(2 * Math.random() - 1), r = 0.85 + Math.random() * 0.9;
      pos.set([r * Math.sin(b) * Math.cos(a), r * Math.cos(b) * 0.8, r * Math.sin(b) * Math.sin(a)], i * 3);
      seed[i] = Math.random() * 10;
    }
    const dustGeo = keep(new THREE.BufferGeometry());
    dustGeo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    const dustMat = keep(new THREE.PointsMaterial({ map: glow, color: 0x7dd3fc, size: 0.05, transparent: true, opacity: 0.8, blending: THREE.AdditiveBlending, depthWrite: false }));
    const dust = new THREE.Points(dustGeo, dustMat);
    scene.add(dust);
    const base = pos.slice();

    const resize = () => {
      const w = Math.max(1, mount.clientWidth), h = Math.max(1, mount.clientHeight);
      renderer.setSize(w, h, false);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
    };
    resize();
    const ro = new ResizeObserver(resize);
    ro.observe(mount);

    // The orb answers the pointer: it turns towards it, spins up while hovered and pulses when pressed.
    const look = { x: 0, y: 0, tx: 0, ty: 0, hover: 0, hoverT: 0, kick: 0 };
    const host = mount.parentElement ?? mount;
    const onMove = (e: PointerEvent) => {
      const r = mount.getBoundingClientRect();
      look.tx = Math.max(-1, Math.min(1, ((e.clientX - r.left) / r.width) * 2 - 1));
      look.ty = Math.max(-1, Math.min(1, ((e.clientY - r.top) / r.height) * 2 - 1));
    };
    const onEnter = () => (look.hoverT = 1);
    const onLeave = () => {
      look.hoverT = 0;
      look.tx = look.ty = 0;
    };
    const onDown = () => (look.kick = 1);
    host.addEventListener('pointermove', onMove);
    host.addEventListener('pointerenter', onEnter);
    host.addEventListener('pointerleave', onLeave);
    host.addEventListener('pointerdown', onDown);

    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)');
    const cA = new THREE.Color(), cB = new THREE.Color();
    let spread = 1, spinRate = 1, swirlAmt = 0, last = performance.now(), t = 0, raf = 0;
    const colorNow = new THREE.Color(TINT.idle[0]), color2Now = new THREE.Color(TINT.idle[1]);

    const frame = (now: number) => {
      raf = requestAnimationFrame(frame);
      if (pausedRef.current || document.hidden) {
        last = now;
        return;
      }
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      const slow = reduce.matches ? 0.25 : 1;
      t += dt * slow;
      const mode = modeRef.current;
      const m = MOTION[mode];
      // Ease between modes.
      const k = 1 - Math.exp(-dt * 4);
      spread += (m.spread - spread) * k;
      spinRate += (m.spin - spinRate) * k;
      swirlAmt += (m.swirl - swirlAmt) * k;
      colorNow.lerp(cA.setHex(TINT[mode][0]), k);
      color2Now.lerp(cB.setHex(TINT[mode][1]), k);

      look.x += (look.tx - look.x) * k;
      look.y += (look.ty - look.y) * k;
      look.hover += (look.hoverT - look.hover) * k;
      look.kick = Math.max(0, look.kick - dt * 1.8);
      const kick = Math.sin(look.kick * Math.PI) * 0.12;
      const pulse = 1 + m.pulse * 0.06 * Math.sin(t * 6) + kick;
      orb.scale.setScalar(pulse);
      orb.rotation.y = Math.sin(t * 0.5) * 0.25 + look.x * 0.5;
      orb.rotation.x = look.y * 0.35;
      scene.rotation.y = look.x * 0.25;
      scene.rotation.x = look.y * 0.18;
      orb.position.y = Math.sin(t * 1.2) * 0.04;
      lambda.rotation.y = -orb.rotation.y * 0.6; // the Λ keeps facing the viewer
      halo.material.color.copy(colorNow).multiplyScalar(0.7);
      halo.material.opacity = 0.45 + 0.15 * m.pulse * (0.5 + 0.5 * Math.sin(t * 6));
      (rimMat.uniforms.uColor.value as THREE.Color).copy(colorNow);
      lambdaMat.emissive.copy(color2Now);
      lambdaGlow.material.color.copy(color2Now);
      core.material.color.copy(color2Now);
      key.color.copy(colorNow);

      rings.forEach(({ d, pivot, spin, mat, sparks }, i) => {
        spin.rotation.z += d.speed * (spinRate + look.hover * 1.5 + look.kick * 4) * dt * slow * Math.PI;
        pivot.rotation.y = swirlAmt * t * (i % 2 ? -0.9 : 1.1);
        const s = (spread + look.hover * 0.05 + kick * 0.6) * (1 + (mode === 'responding' ? 0.04 * Math.sin(t * 3 + i) : 0));
        spin.scale.setScalar(s);
        mat.color.copy(i === 2 ? color2Now : colorNow);
        for (const sp of sparks) {
          const a = sp.userData.phase + t * (1.4 + i * 0.3) * spinRate;
          sp.position.set(Math.cos(a) * d.r, Math.sin(a) * d.r, 0);
        }
      });

      const p = dustGeo.getAttribute('position') as THREE.BufferAttribute;
      for (let i = 0; i < N; i++) {
        const w = t * 0.4 + seed[i];
        p.setXYZ(i, base[i * 3] + Math.sin(w) * 0.04, base[i * 3 + 1] + Math.cos(w * 0.8) * 0.05, base[i * 3 + 2] + Math.sin(w * 1.3) * 0.04);
      }
      p.needsUpdate = true;
      dust.rotation.y += dt * 0.05 * slow * (1 + swirlAmt * 3);
      dustMat.color.copy(colorNow);

      renderer.render(scene, camera);
    };
    raf = requestAnimationFrame(frame);

    return () => {
      host.removeEventListener('pointermove', onMove);
      host.removeEventListener('pointerenter', onEnter);
      host.removeEventListener('pointerleave', onLeave);
      host.removeEventListener('pointerdown', onDown);
      cancelAnimationFrame(raf);
      ro.disconnect();
      disposables.forEach((x) => x.dispose());
      renderer.dispose();
      renderer.domElement.remove();
    };
  }, []);

  return (
    <div
      ref={mountRef}
      className={`logos-lambda-orb relative ${className}`}
      data-orb-mode={orbModeFor(state)}
      role={label ? 'img' : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
    />
  );
}
