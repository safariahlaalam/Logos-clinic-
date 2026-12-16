// Simple instrument shapes for the simulator, made by LOGOS from basic geometry. They are
// illustrations that show which instrument is in the hand, not models of a real product.
// Built along +Y with the working tip at the origin; sizes in centimetres.

import * as THREE from 'three';
import { toolAction } from './session';

const steel = () => new THREE.MeshStandardMaterial({ color: '#c9ced6', metalness: 0.95, roughness: 0.28 });
const dark = () => new THREE.MeshStandardMaterial({ color: '#2a2f38', metalness: 0.3, roughness: 0.6 });
const plastic = (c: string) => new THREE.MeshStandardMaterial({ color: c, metalness: 0, roughness: 0.55 });

function rod(len: number, r: number, mat: THREE.Material, y0 = 0): THREE.Mesh {
  const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, len, 12), mat);
  m.position.y = y0 + len / 2;
  return m;
}
function box(w: number, h: number, d: number, mat: THREE.Material, y: number, x = 0, rz = 0): THREE.Mesh {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  m.position.set(x, y, 0);
  m.rotation.z = rz;
  return m;
}
function ring(r: number, tube: number, mat: THREE.Material, y: number, x: number): THREE.Mesh {
  const m = new THREE.Mesh(new THREE.TorusGeometry(r, tube, 8, 20), mat);
  m.position.set(x, y, 0);
  return m;
}

/** Two jaws meeting at the tip, on a handle (forceps, graspers, clip appliers, needle holders). */
function jaws(len: number, open: number, mat: THREE.Material, rings: boolean): THREE.Group {
  const g = new THREE.Group();
  const a = Math.atan2(open, len);
  g.add(box(0.18, len, 0.12, mat, len / 2, open / 2, -a), box(0.18, len, 0.12, mat, len / 2, -open / 2, a));
  if (rings) g.add(ring(0.8, 0.12, mat, len + 0.8, 1.1), ring(0.8, 0.12, mat, len + 0.8, -1.1));
  return g;
}

/** A long port instrument: shaft, small tip and handle. */
function laparoscopic(tip: THREE.Object3D, shaft = 28): THREE.Group {
  const g = new THREE.Group();
  g.add(tip);
  g.add(rod(shaft, 0.25, dark(), 1.2));
  const h = box(1.2, 4, 1.6, plastic('#3b4252'), shaft + 3.2);
  g.add(h);
  return g;
}

export function buildInstrument(tool: string): THREE.Group {
  const g = new THREE.Group();
  const s = steel();
  const lap = tool.startsWith('lap_') || ['maryland_dissector', 'hook_diathermy', 'clip_applier', 'retrieval_bag'].includes(tool);
  switch (tool) {
    case 'scalpel': {
      const blade = new THREE.Shape();
      blade.moveTo(0, 0);
      blade.quadraticCurveTo(0.9, 0.6, 0.55, 2.6);
      blade.lineTo(-0.15, 2.6);
      blade.lineTo(-0.1, 0.4);
      blade.closePath();
      const b = new THREE.Mesh(new THREE.ExtrudeGeometry(blade, { depth: 0.04, bevelEnabled: false }), s);
      b.position.z = -0.02;
      g.add(b, box(0.9, 8, 0.25, s, 6.6));
      break;
    }
    case 'surgical_scissors':
    case 'needle_holder':
      g.add(jaws(tool === 'needle_holder' ? 3 : 4.5, 0.5, s, true));
      if (tool === 'needle_holder') {
        const needle = new THREE.Mesh(new THREE.TorusGeometry(0.6, 0.04, 6, 16, Math.PI), s);
        needle.position.y = -0.2;
        g.add(needle);
      }
      g.add(box(0.3, 6, 0.2, s, 7.5, 0.5, 0.06), box(0.3, 6, 0.2, s, 7.5, -0.5, -0.06));
      break;
    case 'dissecting_forceps':
      g.add(jaws(11, 0.9, s, false));
      break;
    case 'electrosurgery':
      g.add(rod(1.2, 0.08, s), rod(11, 0.45, plastic('#e8e3d6'), 1.2), box(0.5, 1.6, 0.3, plastic('#e0b419'), 5, 0.42));
      break;
    case 'suction_irrigation':
      g.add(rod(14, 0.32, plastic('#d9dde3')), rod(6, 0.22, plastic('#9aa3ad'), 14));
      break;
    case 'hand_retractor':
    case 'self_retractor':
    case 'rib_spreader':
    case 'sternal_retractor':
      g.add(box(3.2, 0.25, 2.2, s, 0.1), box(0.25, 3, 2.2, s, 1.6, 1.5), box(0.8, 12, 0.3, s, 8.5, 1.5));
      break;
    case 'sternal_saw':
    case 'oscillating_saw':
      g.add(box(2.4, 0.08, 0.6, s, 0.3), box(2.6, 9, 3, plastic('#4a5568'), 5));
      break;
    case 'cranial_drill':
    case 'bone_drill':
      g.add(rod(2.5, 0.2, s), rod(10, 1.1, plastic('#4a5568'), 2.5));
      break;
    case 'trocar':
      g.add(rod(10, 0.6, plastic('#cbd5e1')), rod(2, 1.3, plastic('#475569'), 10));
      break;
    case 'laparoscope':
    case 'thoracoscope':
    case 'arthroscope':
      g.add(rod(30, 0.5, s), rod(3, 0.9, dark(), 30));
      break;
    case 'endoscope':
    case 'cystoscope': {
      const curve = new THREE.CatmullRomCurve3([new THREE.Vector3(0, 0, 0), new THREE.Vector3(0.6, 8, 0), new THREE.Vector3(-1, 18, 0.5), new THREE.Vector3(2, 30, 0)]);
      g.add(new THREE.Mesh(new THREE.TubeGeometry(curve, 48, 0.45, 10, false), dark()));
      break;
    }
    case 'guidewire':
    case 'catheter':
    case 'balloon_catheter':
    case 'thrombectomy_catheter':
    case 'ablation_catheter': {
      const curve = new THREE.CatmullRomCurve3([new THREE.Vector3(0, 0, 0), new THREE.Vector3(0.8, 6, 0), new THREE.Vector3(-0.5, 14, 0.3), new THREE.Vector3(1, 24, 0)]);
      const r = tool === 'guidewire' ? 0.05 : 0.12;
      g.add(new THREE.Mesh(new THREE.TubeGeometry(curve, 48, r, 8, false), plastic(tool === 'guidewire' ? '#94a3b8' : '#38bdf8')));
      if (tool === 'balloon_catheter') {
        const balloon = new THREE.Mesh(new THREE.CapsuleGeometry(0.3, 1.4, 4, 12), plastic('#7dd3fc'));
        balloon.position.y = 1.2;
        g.add(balloon);
      }
      break;
    }
    case 'access_needle':
    case 'biopsy_needle':
    case 'veress_needle':
      g.add(rod(9, 0.06, s), rod(2.5, 0.35, plastic('#16a34a'), 9));
      break;
    case 'hand': {
      // The surgeon's fingers: thumb and index pads where they meet the tissue (an indicator, not an anatomical model).
      const glove = plastic('#e9dcc9');
      for (const x of [-0.45, 0.45]) {
        const pad = new THREE.Mesh(new THREE.CapsuleGeometry(0.32, 1.4, 4, 10), glove);
        pad.position.set(x, 1.0, 0);
        pad.rotation.z = x < 0 ? -0.25 : 0.25;
        g.add(pad);
      }
      break;
    }
    default:
      break;
  }
  if (!g.children.length) {
    const action = toolAction(tool);
    if (action === 'clip') g.add(jaws(lap ? 2 : 5, 0.7, s, !lap));
    else if (action === 'grasp' || action === 'cut') g.add(jaws(lap ? 2 : 5, action === 'cut' ? 0.35 : 0.7, s, !lap));
    else if (action === 'cautery') g.add(new THREE.Mesh(new THREE.TorusGeometry(0.35, 0.06, 6, 12, Math.PI * 1.3), s));
    else if (action === 'suture') g.add(jaws(2, 0.4, s, !lap));
    else if (action === 'remove') g.add(new THREE.Mesh(new THREE.SphereGeometry(1.1, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.6), plastic('#e2e8f0')));
    else if (action === 'energy' || action === 'drain') g.add(rod(12, 0.3, plastic(action === 'drain' ? '#f1f5f9' : '#f97316')));
    else {
      // Implants and devices: a small capsule on a holder.
      const c = new THREE.Mesh(new THREE.CapsuleGeometry(0.35, 1, 4, 12), plastic('#a5b4fc'));
      c.position.y = 0.8;
      g.add(c, rod(10, 0.12, s, 1.6));
    }
  }
  if (lap && g.children.length && !['retrieval_bag'].includes(tool)) {
    const tip = new THREE.Group();
    tip.add(...g.children.splice(0));
    tip.scale.setScalar(0.6);
    return laparoscopic(tip);
  }
  return g;
}

/** A small titanium clip, closed, across a vessel. */
export function buildClip(): THREE.Group {
  const g = new THREE.Group();
  const mat = new THREE.MeshStandardMaterial({ color: '#d7dbe2', metalness: 1, roughness: 0.25 });
  const shape = new THREE.Mesh(new THREE.TorusGeometry(0.25, 0.05, 6, 16, Math.PI), mat);
  const legA = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.9, 0.08), mat);
  const legB = legA.clone();
  legA.position.set(0.25, -0.45, 0);
  legB.position.set(-0.25, -0.45, 0);
  g.add(shape, legA, legB);
  return g;
}

/** A port sleeve standing out of the body wall. */
export function buildPort(): THREE.Group {
  const g = new THREE.Group();
  g.add(rod(5, 0.55, plastic('#cbd5e1'), -1), rod(1.2, 1.1, plastic('#475569'), 4));
  return g;
}

export function disposeObject(o: THREE.Object3D) {
  o.traverse((c) => {
    const m = c as THREE.Mesh;
    if (m.geometry) m.geometry.dispose();
    const mats = m.material ? (Array.isArray(m.material) ? m.material : [m.material]) : [];
    for (const x of mats) x.dispose();
  });
}
