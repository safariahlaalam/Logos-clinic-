'use client';

import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';

export type RobotAnimationState =
  | 'idle'
  | 'walking'
  | 'attention'
  | 'listening'
  | 'thinking'
  | 'searching'
  | 'analyzing'
  | 'speaking'
  | 'success'
  | 'caution'
  | 'critical'
  | 'error'
  | 'sleeping'
  | 'waking';

export interface LogosRobotMascot3DProps {
  state: RobotAnimationState;
  /** 0..1 live microphone or TTS audio amplitude */
  audioLevel?: number;
  /** Normalized horizontal gaze target (-1 left .. +1 right) */
  lookAtX?: number;
  /** Normalized vertical gaze target (-1 down .. +1 up) */
  lookAtY?: number;
  /** Pauses rendering when chat island is closed or animation toggled off */
  paused?: boolean;
  /** True when dark mode is active */
  darkMode?: boolean;
  /** Optional click callback (triggers waking/curiosity gesture) */
  onPoke?: () => void;
  className?: string;
  /** 'circle': framed close for a small round launcher; it walks only inside the circle. */
  framing?: 'stage' | 'circle';
  /** Stand still in the middle, facing forward (e.g. while the assistant is open or working). */
  centered?: boolean;
}

const STATE_PALETTE: Record<
  RobotAnimationState,
  { hex: number; css: string; ringCss: string }
> = {
  idle: { hex: 0x06b6d4, css: '#06b6d4', ringCss: 'rgba(6,182,212,0.22)' },
  walking: { hex: 0x14b8a6, css: '#14b8a6', ringCss: 'rgba(20,184,166,0.22)' },
  attention: { hex: 0x06b6d4, css: '#06b6d4', ringCss: 'rgba(6,182,212,0.28)' },
  waking: { hex: 0x14b8a6, css: '#14b8a6', ringCss: 'rgba(20,184,166,0.28)' },
  sleeping: { hex: 0x0ea5e9, css: '#0ea5e9', ringCss: 'rgba(14,165,233,0.14)' },
  listening: { hex: 0x3b82f6, css: '#3b82f6', ringCss: 'rgba(59,130,246,0.28)' },
  thinking: { hex: 0x6366f1, css: '#6366f1', ringCss: 'rgba(99,102,241,0.28)' },
  searching: { hex: 0x8b5cf6, css: '#8b5cf6', ringCss: 'rgba(139,92,246,0.28)' },
  analyzing: { hex: 0x4f46e5, css: '#4f46e5', ringCss: 'rgba(79,70,229,0.28)' },
  speaking: { hex: 0x06b6d4, css: '#06b6d4', ringCss: 'rgba(6,182,212,0.32)' },
  success: { hex: 0x10b981, css: '#10b981', ringCss: 'rgba(16,185,129,0.30)' },
  caution: { hex: 0xf59e0b, css: '#f59e0b', ringCss: 'rgba(245,158,11,0.32)' },
  critical: { hex: 0xdc2626, css: '#dc2626', ringCss: 'rgba(220,38,38,0.36)' },
  error: { hex: 0xef4444, css: '#ef4444', ringCss: 'rgba(239,68,68,0.34)' },
};

const CRITICAL_STATES = new Set<RobotAnimationState>(['critical', 'error', 'caution']);

export function LogosRobotMascot3D({
  state,
  audioLevel = 0,
  lookAtX = 0,
  lookAtY = -0.15,
  paused = false,
  darkMode = true,
  onPoke,
  className = '',
  framing = 'stage',
  centered = false,
}: LogosRobotMascot3DProps) {
  const hostRef = useRef<HTMLDivElement | null>(null);
  const [webglUnavailable, setWebglUnavailable] = useState(false);
  const [prefersReducedMotion, setPrefersReducedMotion] = useState(false);

  // Live reactive refs for the animation loop (prevents rebuilding Three.js scene on prop updates)
  const runtimeRef = useRef({
    state,
    audioLevel,
    lookAtX,
    lookAtY,
    paused,
    inViewport: true,
    tabVisible: true,
    pokeBoost: 0,
    framing,
    centered,
  });

  runtimeRef.current.state = state;
  runtimeRef.current.audioLevel = audioLevel;
  runtimeRef.current.lookAtX = lookAtX;
  runtimeRef.current.lookAtY = lookAtY;
  runtimeRef.current.paused = paused;
  runtimeRef.current.centered = centered;

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    setPrefersReducedMotion(mq.matches);
    const onChange = (e: MediaQueryListEvent) => setPrefersReducedMotion(e.matches);
    mq.addEventListener?.('change', onChange);
    return () => mq.removeEventListener?.('change', onChange);
  }, []);

  useEffect(() => {
    const host = hostRef.current;
    if (!host || typeof window === 'undefined') return;

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: true,
        alpha: true,
        powerPreference: 'low-power',
      });
    } catch {
      setWebglUnavailable(true);
      return;
    }

    const width = host.clientWidth || 320;
    const height = host.clientHeight || 112;
    renderer.setSize(width, height);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    host.innerHTML = '';
    host.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(32, width / height, 0.1, 40);
    // In the round launcher the camera comes closer so the robot fills the circle.
    const inCircle = runtimeRef.current.framing === 'circle';
    if (inCircle) {
      camera.position.set(0, 0.72, 3.5);
      camera.lookAt(0, 0.66, 0);
    } else {
      camera.position.set(0, 0.85, 5.2);
      camera.lookAt(0, 0.65, 0);
    }
    // How far the robot may walk sideways from the middle. In the round
    // launcher it stays in the centre and only turns from side to side.
    const walkRange = inCircle ? 0 : 1.4;

    // Clinical Studio Lighting
    const hemi = new THREE.HemisphereLight(0xf8fafc, 0x1e293b, 1.05);
    scene.add(hemi);

    const keyLight = new THREE.DirectionalLight(0xffffff, 1.35);
    keyLight.position.set(3.2, 5.5, 4.5);
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(0x5eead4, 0.75);
    rimLight.position.set(-4, 2.5, -2.5);
    scene.add(rimLight);

    // Dynamic accent glow light linked to semantic state color
    const stateLight = new THREE.PointLight(0x06b6d4, 1.4, 6);
    stateLight.position.set(0, 1.1, 1.8);
    scene.add(stateLight);

    // Materials (Pearlescent medical ceramic + dark visor + glowing LED)
    const chassisMat = new THREE.MeshPhysicalMaterial({
      color: 0xf1f5f9,
      roughness: 0.24,
      metalness: 0.12,
      clearcoat: 0.8,
      clearcoatRoughness: 0.18,
    });
    const jointMat = new THREE.MeshStandardMaterial({
      color: 0x334155,
      roughness: 0.45,
      metalness: 0.55,
    });
    const visorMat = new THREE.MeshPhysicalMaterial({
      color: 0x090f1d,
      roughness: 0.08,
      metalness: 0.2,
      clearcoat: 1.0,
    });
    const glowMat = new THREE.MeshStandardMaterial({
      color: 0x06b6d4,
      emissive: 0x06b6d4,
      emissiveIntensity: 1.35,
      roughness: 0.2,
    });
    const eyeMat = new THREE.MeshBasicMaterial({ color: 0x22d3ee });

    // Root Robot Group (moves horizontally across the Chat Island)
    const robotRoot = new THREE.Group();
    scene.add(robotRoot);

    // Soft Floor Shadow
    const shadowGeo = new THREE.CircleGeometry(0.55, 28);
    const shadowMat = new THREE.MeshBasicMaterial({
      color: 0x020617,
      transparent: true,
      opacity: 0.26,
    });
    const floorShadow = new THREE.Mesh(shadowGeo, shadowMat);
    floorShadow.rotation.x = -Math.PI / 2;
    floorShadow.position.y = 0.02;
    robotRoot.add(floorShadow);

    // Body Group (breathes / leans / sits)
    const bodyGroup = new THREE.Group();
    bodyGroup.position.y = 0.52;
    robotRoot.add(bodyGroup);

    // Torso
    const torso = new THREE.Mesh(
      new THREE.CapsuleGeometry(0.28, 0.24, 12, 24),
      chassisMat
    );
    bodyGroup.add(torso);

    // Chest Medical Core Ring
    const chestCore = new THREE.Mesh(
      new THREE.TorusGeometry(0.11, 0.024, 12, 28),
      glowMat
    );
    chestCore.position.set(0, 0.04, 0.27);
    bodyGroup.add(chestCore);

    // Articulated Arms
    const leftArmPivot = new THREE.Group();
    leftArmPivot.position.set(-0.34, 0.12, 0);
    const armGeo = new THREE.CapsuleGeometry(0.065, 0.22, 8, 16);
    const leftArmMesh = new THREE.Mesh(armGeo, chassisMat);
    leftArmMesh.position.y = -0.14;
    const leftHand = new THREE.Mesh(new THREE.SphereGeometry(0.072, 12, 12), jointMat);
    leftHand.position.y = -0.28;
    leftArmPivot.add(leftArmMesh, leftHand);
    bodyGroup.add(leftArmPivot);

    const rightArmPivot = new THREE.Group();
    rightArmPivot.position.set(0.34, 0.12, 0);
    const rightArmMesh = new THREE.Mesh(armGeo, chassisMat);
    rightArmMesh.position.y = -0.14;
    const rightHand = new THREE.Mesh(new THREE.SphereGeometry(0.072, 12, 12), jointMat);
    rightHand.position.y = -0.28;
    rightArmPivot.add(rightArmMesh, rightHand);
    bodyGroup.add(rightArmPivot);

    // Articulated Legs
    const legGeo = new THREE.CapsuleGeometry(0.07, 0.16, 8, 14);
    const footGeo = new THREE.SphereGeometry(0.085, 12, 12);

    const leftLegPivot = new THREE.Group();
    leftLegPivot.position.set(-0.14, -0.24, 0);
    const leftLegMesh = new THREE.Mesh(legGeo, jointMat);
    leftLegMesh.position.y = -0.12;
    const leftFoot = new THREE.Mesh(footGeo, chassisMat);
    leftFoot.scale.set(1, 0.65, 1.35);
    leftFoot.position.set(0, -0.24, 0.03);
    leftLegPivot.add(leftLegMesh, leftFoot);
    bodyGroup.add(leftLegPivot);

    const rightLegPivot = new THREE.Group();
    rightLegPivot.position.set(0.14, -0.24, 0);
    const rightLegMesh = new THREE.Mesh(legGeo, jointMat);
    rightLegMesh.position.y = -0.12;
    const rightFoot = new THREE.Mesh(footGeo, chassisMat);
    rightFoot.scale.set(1, 0.65, 1.35);
    rightFoot.position.set(0, -0.24, 0.03);
    rightLegPivot.add(rightLegMesh, rightFoot);
    bodyGroup.add(rightLegPivot);

    // Neck + Head Group
    const headGroup = new THREE.Group();
    headGroup.position.set(0, 0.48, 0);
    bodyGroup.add(headGroup);

    const neck = new THREE.Mesh(
      new THREE.CylinderGeometry(0.09, 0.11, 0.12, 16),
      jointMat
    );
    neck.position.y = -0.16;
    headGroup.add(neck);

    // Rounded Futuristic Head Shell
    const headShell = new THREE.Mesh(
      new THREE.SphereGeometry(0.36, 28, 24),
      chassisMat
    );
    headShell.scale.set(1.16, 0.94, 0.96);
    headGroup.add(headShell);

    // Dark Glass Visor
    const visor = new THREE.Mesh(
      new THREE.SphereGeometry(0.325, 24, 20, -Math.PI * 0.36, Math.PI * 0.72, Math.PI * 0.28, Math.PI * 0.44),
      visorMat
    );
    visor.scale.set(1.17, 0.95, 1.03);
    visor.rotation.y = Math.PI / 2;
    visor.position.z = 0.04;
    headGroup.add(visor);

    // Glowing Ear Pods
    const earGeo = new THREE.CylinderGeometry(0.085, 0.085, 0.06, 18);
    const leftEar = new THREE.Mesh(earGeo, glowMat);
    leftEar.rotation.z = Math.PI / 2;
    leftEar.position.set(-0.42, 0.01, 0);
    const rightEar = new THREE.Mesh(earGeo, glowMat);
    rightEar.rotation.z = Math.PI / 2;
    rightEar.position.set(0.42, 0.01, 0);
    headGroup.add(leftEar, rightEar);

    // Antenna with Glowing Orb
    const antennaStem = new THREE.Mesh(
      new THREE.CylinderGeometry(0.018, 0.025, 0.18, 10),
      jointMat
    );
    antennaStem.position.set(0, 0.39, 0);
    const antennaOrb = new THREE.Mesh(
      new THREE.SphereGeometry(0.055, 14, 14),
      glowMat
    );
    antennaOrb.position.set(0, 0.5, 0);
    headGroup.add(antennaStem, antennaOrb);

    // Expressive LED Eyes + Mouth Bar
    const eyesGroup = new THREE.Group();
    eyesGroup.position.set(0, 0.02, 0.34);
    headGroup.add(eyesGroup);

    const eyeGeo = new THREE.CapsuleGeometry(0.042, 0.052, 8, 14);
    const leftEye = new THREE.Mesh(eyeGeo, eyeMat);
    leftEye.position.set(-0.12, 0.02, 0);
    const rightEye = new THREE.Mesh(eyeGeo, eyeMat);
    rightEye.position.set(0.12, 0.02, 0);

    const mouthBar = new THREE.Mesh(
      new THREE.CapsuleGeometry(0.014, 0.08, 6, 10),
      eyeMat
    );
    mouthBar.rotation.z = Math.PI / 2;
    mouthBar.position.set(0, -0.095, 0);
    eyesGroup.add(leftEye, rightEye, mouthBar);

    // Autonomous Patrol & Micro-Animation State Machine
    let posX = 0;
    let targetX = 0;
    let facingYaw = 0;
    let nextPatrolDecisionAt = 2.5;
    let isPatrolling = false;
    let isSitting = false;
    let nextBlinkAt = 2.2;
    let blinkProgress = 0;
    let doubleBlinkQueued = false;
    let lastTime = performance.now();
    const targetColor = new THREE.Color(0x06b6d4);
    const currentColor = new THREE.Color(0x06b6d4);

    // Pause when scrolled out of viewport or tab hidden
    const io = new IntersectionObserver(
      (entries) => {
        runtimeRef.current.inViewport = entries[0]?.isIntersecting ?? true;
      },
      { threshold: 0.05 }
    );
    io.observe(host);

    const onVisibility = () => {
      runtimeRef.current.tabVisible = document.visibilityState === 'visible';
    };
    document.addEventListener('visibilitychange', onVisibility);

    const ro = new ResizeObserver((entries) => {
      for (const entry of entries) {
        // Fill the host exactly (a minimum here would overflow small hosts such as the round launcher).
        const w = Math.max(24, entry.contentRect.width);
        const h = Math.max(24, entry.contentRect.height);
        camera.aspect = w / h;
        camera.updateProjectionMatrix();
        renderer.setSize(w, h);
      }
    });
    ro.observe(host);

    let rafId = 0;
    const animate = (now: number) => {
      rafId = requestAnimationFrame(animate);

      const dt = Math.min(0.05, (now - lastTime) / 1000);
      lastTime = now;
      const t = now / 1000;
      const rt = runtimeRef.current;

      if (rt.paused || !rt.inViewport || !rt.tabVisible) {
        return;
      }

      const activeState = rt.state;
      const palette = STATE_PALETTE[activeState] || STATE_PALETTE.idle;
      targetColor.setHex(palette.hex);
      currentColor.lerp(targetColor, Math.min(1, dt * 6));

      glowMat.color.copy(currentColor);
      glowMat.emissive.copy(currentColor);
      eyeMat.color.copy(currentColor).offsetHSL(0, 0, 0.12);
      stateLight.color.copy(currentColor);

      // Decay poke reaction
      rt.pokeBoost = Math.max(0, rt.pokeBoost - dt * 2.2);

      // Controlled randomness for idle horizontal walks & sitting (NEVER during critical/caution/error)
      const isAlertState = CRITICAL_STATES.has(activeState);
      if (rt.centered || inCircle) {
        // Round launcher, or called: stay in the middle (no walking or sitting).
        isPatrolling = false;
        isSitting = false;
        targetX = 0;
        nextPatrolDecisionAt = t + 1.5;
      } else if ((activeState === 'idle' || activeState === 'walking') && !isAlertState) {
        if (t >= nextPatrolDecisionAt) {
          const roll = Math.random();
          if (activeState === 'walking' || roll < 0.55) {
            isPatrolling = true;
            isSitting = false;
            targetX = (Math.random() - 0.5) * 2 * walkRange;
            nextPatrolDecisionAt = t + 3.2 + Math.random() * 3.5;
          } else if (roll < 0.8) {
            isPatrolling = false;
            isSitting = true;
            nextPatrolDecisionAt = t + 3.0 + Math.random() * 2.5;
          } else {
            isPatrolling = false;
            isSitting = false;
            nextPatrolDecisionAt = t + 2.4 + Math.random() * 2.0;
          }
        }
      } else {
        isPatrolling = false;
        isSitting = activeState === 'sleeping';
        // Return smoothly toward center when actively assisting or alerting
        targetX = activeState === 'searching' ? Math.sin(t * 1.4) * Math.min(1.15, walkRange) : 0;
      }

      // Horizontal Walking Locomotion
      const dx = targetX - posX;
      const walkingNow =
        !prefersReducedMotion &&
        (isPatrolling || activeState === 'walking' || activeState === 'searching') &&
        Math.abs(dx) > 0.05;

      if (walkingNow) {
        const speed = activeState === 'searching' ? 1.55 : 0.95;
        posX += Math.sign(dx) * Math.min(Math.abs(dx), speed * dt);
        const desiredYaw = dx > 0 ? 0.52 : -0.52;
        facingYaw += (desiredYaw - facingYaw) * Math.min(1, dt * 6);
      } else {
        if (Math.abs(dx) > 0.02 && !prefersReducedMotion) {
          posX += dx * Math.min(1, dt * 2.4);
        }
        const desiredYaw = rt.centered
          ? 0
          : inCircle
            ? prefersReducedMotion
              ? 0
              : Math.sin(t * 0.9) * 0.6 // slow look left and right, in place
            : Math.max(-0.42, Math.min(0.42, rt.lookAtX * 0.45));
        facingYaw += (desiredYaw - facingYaw) * Math.min(1, dt * 5);
      }

      // Never leaves its frame (the circle, in the launcher).
      posX = Math.max(-walkRange, Math.min(walkRange, posX));
      robotRoot.position.x = posX;
      robotRoot.rotation.y = facingYaw;

      // Breathing & Posture
      const breathe = prefersReducedMotion ? 0 : Math.sin(t * 2.6) * 0.025;
      const sitDrop = isSitting ? -0.11 : 0;
      const walkBob = walkingNow ? Math.abs(Math.sin(t * 9.5)) * 0.045 : 0;
      const celebrateHop =
        activeState === 'success' && !prefersReducedMotion
          ? Math.abs(Math.sin(t * 6.5)) * 0.09
          : 0;

      bodyGroup.position.y = 0.52 + breathe + sitDrop + walkBob + celebrateHop + rt.pokeBoost * 0.06;

      // Arms & Legs Kinematics per State
      if (walkingNow) {
        const swing = Math.sin(t * 9.5) * 0.55;
        leftLegPivot.rotation.x = swing;
        rightLegPivot.rotation.x = -swing;
        leftArmPivot.rotation.x = -swing * 0.7;
        rightArmPivot.rotation.x = swing * 0.7;
        leftArmPivot.rotation.z = 0.1;
        rightArmPivot.rotation.z = -0.1;
      } else if (activeState === 'success') {
        leftLegPivot.rotation.x *= 0.85;
        rightLegPivot.rotation.x *= 0.85;
        leftArmPivot.rotation.z = 0.75 + Math.sin(t * 8) * 0.18;
        rightArmPivot.rotation.z = -0.75 - Math.sin(t * 8) * 0.18;
        leftArmPivot.rotation.x = -0.3;
        rightArmPivot.rotation.x = -0.3;
      } else if (activeState === 'critical' || activeState === 'error') {
        // Urgent alert stance — zero playful idle
        leftLegPivot.rotation.x = 0;
        rightLegPivot.rotation.x = 0;
        leftArmPivot.rotation.z = 0.48;
        rightArmPivot.rotation.z = -0.48;
        leftArmPivot.rotation.x = -0.55;
        rightArmPivot.rotation.x = -0.55;
        glowMat.emissiveIntensity = 1.4 + Math.abs(Math.sin(t * 7)) * 1.4;
      } else if (activeState === 'thinking' || activeState === 'analyzing') {
        leftLegPivot.rotation.x *= 0.85;
        rightLegPivot.rotation.x *= 0.85;
        rightArmPivot.rotation.x = -1.1;
        rightArmPivot.rotation.z = -0.25;
        leftArmPivot.rotation.x = -0.15;
        leftArmPivot.rotation.z = 0.14;
        glowMat.emissiveIntensity = 1.15 + Math.sin(t * 4.5) * 0.45;
      } else if (activeState === 'listening' || activeState === 'speaking') {
        const amp = Math.min(1, rt.audioLevel);
        leftArmPivot.rotation.z = 0.24 + amp * 0.3;
        rightArmPivot.rotation.z = -0.24 - amp * 0.3;
        leftArmPivot.rotation.x = -0.25 - amp * 0.25;
        rightArmPivot.rotation.x = -0.25 - amp * 0.25;
        glowMat.emissiveIntensity = 1.2 + amp * 1.2;
      } else if (activeState === 'sleeping') {
        leftLegPivot.rotation.x = -0.9;
        rightLegPivot.rotation.x = -0.9;
        leftArmPivot.rotation.x = -0.2;
        rightArmPivot.rotation.x = -0.2;
        leftArmPivot.rotation.z = 0.08;
        rightArmPivot.rotation.z = -0.08;
        glowMat.emissiveIntensity = 0.45 + Math.sin(t * 1.2) * 0.15;
      } else {
        // idle / attention / caution / waking
        leftLegPivot.rotation.x = isSitting ? -0.85 : leftLegPivot.rotation.x * 0.85;
        rightLegPivot.rotation.x = isSitting ? -0.85 : rightLegPivot.rotation.x * 0.85;
        leftArmPivot.rotation.x = Math.sin(t * 1.8) * 0.08;
        rightArmPivot.rotation.x = -Math.sin(t * 1.8) * 0.08;
        leftArmPivot.rotation.z = 0.12 + rt.pokeBoost * 0.45;
        rightArmPivot.rotation.z = -0.12 - rt.pokeBoost * 0.45;
        glowMat.emissiveIntensity = 1.25;
      }

      // Head Tracking, Tilting & Curiosity
      const targetHeadPitch =
        activeState === 'sleeping'
          ? 0.38
          : Math.max(-0.28, Math.min(0.28, -rt.lookAtY * 0.35));
      const targetHeadRoll =
        activeState === 'thinking' || activeState === 'analyzing'
          ? 0.16
          : activeState === 'caution'
            ? -0.12
            : activeState === 'attention'
              ? Math.sin(t * 2.2) * 0.08
              : 0;

      headGroup.rotation.x += (targetHeadPitch - headGroup.rotation.x) * Math.min(1, dt * 6);
      headGroup.rotation.z += (targetHeadRoll - headGroup.rotation.z) * Math.min(1, dt * 6);

      // Natural Blinking & Occasional Double-Blink
      if (activeState === 'sleeping') {
        leftEye.scale.y = 0.16;
        rightEye.scale.y = 0.16;
      } else {
        if (t >= nextBlinkAt && blinkProgress === 0 && !prefersReducedMotion) {
          blinkProgress = 0.001;
          doubleBlinkQueued = !isAlertState && Math.random() < 0.22;
        }
        if (blinkProgress > 0) {
          blinkProgress += dt * 7.5;
          const eyeSquash =
            blinkProgress < 0.5
              ? 1 - blinkProgress * 1.85
              : (blinkProgress - 0.5) * 1.85;
          const clamped = Math.max(0.12, Math.min(1, eyeSquash));
          leftEye.scale.y = clamped;
          rightEye.scale.y = clamped;
          if (blinkProgress >= 1) {
            blinkProgress = 0;
            leftEye.scale.y = 1;
            rightEye.scale.y = 1;
            nextBlinkAt = doubleBlinkQueued
              ? t + 0.18
              : t + 2.4 + Math.random() * 3.4;
            doubleBlinkQueued = false;
          }
        } else {
          leftEye.scale.y = activeState === 'critical' ? 1.15 : 1;
          rightEye.scale.y = activeState === 'critical' ? 1.15 : 1;
        }
      }

      // Expressive Mouth / Voice Bar Modulation
      if (activeState === 'speaking' || activeState === 'listening') {
        const level = Math.max(0.15, Math.min(1, rt.audioLevel || Math.abs(Math.sin(t * 11)) * 0.6));
        mouthBar.scale.set(1 + level * 0.85, 1 + level * 1.2, 1);
      } else if (activeState === 'sleeping') {
        mouthBar.scale.set(0.45, 0.45, 1);
      } else {
        mouthBar.scale.set(0.85, 0.85, 1);
      }

      // Subtle Eye Tracking inside Visor
      eyesGroup.position.x = Math.max(-0.04, Math.min(0.04, rt.lookAtX * 0.04));
      eyesGroup.position.y = 0.02 + Math.max(-0.025, Math.min(0.025, rt.lookAtY * 0.025));

      renderer.render(scene, camera);
    };

    rafId = requestAnimationFrame(animate);

    return () => {
      cancelAnimationFrame(rafId);
      io.disconnect();
      ro.disconnect();
      document.removeEventListener('visibilitychange', onVisibility);
      renderer.dispose();
      chassisMat.dispose();
      jointMat.dispose();
      visorMat.dispose();
      glowMat.dispose();
      eyeMat.dispose();
      shadowGeo.dispose();
      shadowMat.dispose();
      if (renderer.domElement.parentNode === host) {
        host.removeChild(renderer.domElement);
      }
    };
  }, [prefersReducedMotion]);

  const palette = STATE_PALETTE[state] || STATE_PALETTE.idle;

  return (
    <div
      onClick={() => {
        runtimeRef.current.pokeBoost = 1;
        onPoke?.();
      }}
      className={`relative h-28 w-full cursor-pointer overflow-hidden rounded-2xl border transition-colors duration-300 ${
        darkMode
          ? 'border-white/10 bg-slate-950/75'
          : 'border-slate-200/80 bg-gradient-to-b from-teal-50/70 via-white to-slate-50'
      } ${className}`}
      style={{
        boxShadow: `inset 0 0 36px ${palette.ringCss}`,
      }}
      title="LOGOS AI Companion"
    >
      {/* Subtle Ambient Floor Glow */}
      <div
        className="pointer-events-none absolute inset-x-6 bottom-1 h-4 rounded-full blur-md transition-colors duration-300"
        style={{ backgroundColor: palette.ringCss }}
      />

      {webglUnavailable ? (
        <div className="flex h-full items-center justify-center">
          <div
            className="flex h-16 w-16 items-center justify-center rounded-2xl border-2 bg-slate-900 shadow-lg"
            style={{ borderColor: palette.css }}
          >
            <div className="flex gap-2">
              <span
                className="h-3 w-2 rounded-full"
                style={{ backgroundColor: palette.css }}
              />
              <span
                className="h-3 w-2 rounded-full"
                style={{ backgroundColor: palette.css }}
              />
            </div>
          </div>
        </div>
      ) : (
        <div ref={hostRef} className="h-full w-full" />
      )}
    </div>
  );
}

export default LogosRobotMascot3D;
