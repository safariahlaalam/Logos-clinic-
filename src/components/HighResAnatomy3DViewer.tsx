'use client';

import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/examples/jsm/loaders/DRACOLoader.js';
import { Eye, EyeOff, Scissors, Pencil, RotateCcw, Layers, Trash2 } from 'lucide-react';

export interface AnatomicalAssetItem {
  id: string;
  title: string;
  system: string;
  glbUrl: string; // e.g., /anatomy/human_heart_highres.glb
}

export const ANATOMICAL_CATALOG: AnatomicalAssetItem[] = [
  { id: 'heart', title: 'Cardiovascular — Heart & Great Vessels', system: 'Cardiology', glbUrl: '/anatomy/heart.glb' },
  { id: 'lungs', title: 'Respiratory — Lungs & Bronchial Tree', system: 'Pulmonology', glbUrl: '/anatomy/lungs.glb' },
  { id: 'brain', title: 'Neuroanatomy — Brain & Brainstem', system: 'Neurology', glbUrl: '/anatomy/brain.glb' },
  { id: 'gi', title: 'Digestive — Stomach, Liver & Intestines', system: 'Gastroenterology', glbUrl: '/anatomy/gi_tract.glb' },
  { id: 'skeleton', title: 'Musculoskeletal — Spine & Joints', system: 'Orthopedics', glbUrl: '/anatomy/skeleton.glb' },
  { id: 'renal', title: 'Renal — Kidneys & Urinary Tract', system: 'Urology', glbUrl: '/anatomy/renal.glb' },
];

interface MeshNodeInfo {
  uuid: string;
  name: string;
  visible: boolean;
}

export default function HighResAnatomy3DViewer({
  initialAssetId = 'heart',
}: {
  initialAssetId?: string;
}) {
  const mountRef = useRef<HTMLDivElement null |>(null);
  const canvasDrawRef = useRef<HTMLCanvasElement null |>(null);
  const meshesRef = useRef>(new Map());
  const clipPlaneRef = useRef<THREE.Plane>(new THREE.Plane(new THREE.Vector3(0, -1, 0), 5));

  const [selectedAsset, setSelectedAsset] = useState(
    ANATOMICAL_CATALOG.find((a) => a.id === initialAssetId) || ANATOMICAL_CATALOG[0]
  );
  const [structures, setStructures] = useState<MeshNodeInfo[]>([]);
  const [selectedPartName, setSelectedPartName] = useState<string>('');
  const [dissectionValue, setDissectionValue] = useState<number>(5);
  const [dissectionEnabled, setDissectionEnabled] = useState<boolean>(false);
  const [drawMode, setDrawMode] = useState<boolean>(false);
  const [loading, setLoading] = useState<boolean>(true);
  const [loadError, setLoadError] = useState<string>('');
  const isDrawingRef = useRef(false);

  // Update real-time cross-section clipping plane
  useEffect(() => {
    clipPlaneRef.current.constant = dissectionEnabled ? dissectionValue : 100;
  }, [dissectionEnabled, dissectionValue]);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    setLoading(true);
    setLoadError('');
    meshesRef.current.clear();

    const width = container.clientWidth || 800;
    const height = container.clientHeight || 520;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color('#09101d');

    const camera = new THREE.PerspectiveCamera(40, width / height, 0.05, 200);
    camera.position.set(0, 0.4, 3.2);

    const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    renderer.setSize(width, height);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.localClippingEnabled = true;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.15;
    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    // Medical studio 3-point lighting for realistic tissue/organ shading
    scene.add(new THREE.AmbientLight(0xffffff, 0.65));
    const keyLight = new THREE.DirectionalLight(0xfff7ed, 1.8);
    keyLight.position.set(4, 6, 5);
    scene.add(keyLight);
    const rimLight = new THREE.DirectionalLight(0x38bdf8, 0.9);
    rimLight.position.set(-5, 3, -4);
    scene.add(rimLight);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.06;

    // Load high-resolution compressed GLB model
    const dracoLoader = new DRACOLoader();
    dracoLoader.setDecoderPath('[https://www.gstatic.com/draco/versioned/decoders/1.5.7/](https://www.gstatic.com/draco/versioned/decoders/1.5.7/)');

    const gltfLoader = new GLTFLoader();
    gltfLoader.setDRACOLoader(dracoLoader);

    gltfLoader.load(
      selectedAsset.glbUrl,
      (gltf) => {
        const root = gltf.scene;
        // Center and normalize model scale automatically
        const box = new THREE.Box3().setFromObject(root);
        const center = box.getCenter(new THREE.Vector3());
        const size = box.getSize(new THREE.Vector3());
        const maxDim = Math.max(size.x, size.y, size.z) || 1;
        root.position.sub(center);
        root.scale.setScalar(2.0 / maxDim);

        const found: MeshNodeInfo[] = [];
        root.traverse((obj) => {
          if ((obj as THREE.Mesh).isMesh) {
            const mesh = obj as THREE.Mesh;
            const mat = (mesh.material as THREE.MeshStandardMaterial).clone();
            mat.clippingPlanes = [clipPlaneRef.current];
            mat.clipShadows = true;
            mat.side = THREE.DoubleSide; // Show hollow organ interiors during dissection
            mesh.material = mat;
            meshesRef.current.set(mesh.uuid, mesh);
            found.push({
              uuid: mesh.uuid,
              name: mesh.name || `Structure ${found.length + 1}`,
              visible: true,
            });
          }
        });

        scene.add(root);
        setStructures(found);
        setLoading(false);
      },
      undefined,
      () => {
        setLoading(false);
        setLoadError(
          `Asset not found at "${selectedAsset.glbUrl}". Place high-resolution BodyParts3D / Z-Anatomy .glb files inside /public/anatomy/ to render full anatomical detail.`
        );
      }
    );

    // Click-to-highlight & select anatomical structures
    const raycaster = new THREE.Raycaster();
    const pointer = new THREE.Vector2();

    const onPointerDown = (ev: MouseEvent) => {
      const rect = renderer.domElement.getBoundingClientRect();
      pointer.x = ((ev.clientX - rect.left) / rect.width) * 2 - 1;
      pointer.y = -((ev.clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(pointer, camera);

      const visibleMeshes = Array.from(meshesRef.current.values()).filter((m) => m.visible);
      const hits = raycaster.intersectObjects(visibleMeshes, false);

      // Reset highlight
      visibleMeshes.forEach((m) => {
        const mat = m.material as THREE.MeshStandardMaterial;
        mat.emissive?.setHex(0x000000);
      });

      if (hits.length > 0) {
        const hitMesh = hits[0].object as THREE.Mesh;
        const mat = hitMesh.material as THREE.MeshStandardMaterial;
        mat.emissive?.setHex(0x0d9488);
        setSelectedPartName(hitMesh.name || 'Selected Structure');
      }
    };

    renderer.domElement.addEventListener('pointerdown', onPointerDown);

    let animId = 0;
    const animate = () => {
      animId = requestAnimationFrame(animate);
      controls.update();
      renderer.render(scene, camera);
    };
    animate();

    const onResize = () => {
      if (!container) return;
      camera.aspect = container.clientWidth / (container.clientHeight || 520);
      camera.updateProjectionMatrix();
      renderer.setSize(container.clientWidth, container.clientHeight || 520);
    };
    window.addEventListener('resize', onResize);

    return () => {
      cancelAnimationFrame(animId);
      window.removeEventListener('resize', onResize);
      renderer.domElement.removeEventListener('pointerdown', onPointerDown);
      controls.dispose();
      renderer.dispose();
    };
  }, [selectedAsset]);

  const toggleStructure = (uuid: string) => {
    const mesh = meshesRef.current.get(uuid);
    if (!mesh) return;
    mesh.visible = !mesh.visible;
    setStructures((prev) =>
      prev.map((s) => (s.uuid === uuid ? { ...s, visible: mesh.visible } : s))
    );
  };

  const isolateStructure = (uuid: string) => {
    meshesRef.current.forEach((mesh, id) => {
      mesh.visible = id === uuid;
    });
    setStructures((prev) => prev.map((s) => ({ ...s, visible: s.uuid === uuid })));
  };

  const showAllStructures = () => {
    meshesRef.current.forEach((mesh) => {
      mesh.visible = true;
    });
    setStructures((prev) => prev.map((s) => ({ ...s, visible: true })));
  };

  const clearAnnotations = () => {
    const c = canvasDrawRef.current;
    if (!c) return;
    c.getContext('2d')?.clearRect(0, 0, c.width, c.height);
  };

  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-4">
      {/* Main 3D Viewport */}
      <div className="relative overflow-hidden rounded-2xl border border-clinic-border bg-slate-950 lg:col-span-3">
        {/* Top Controls Bar */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 bg-slate-900/90 px-4 py-2.5 text-xs text-white">
          <select
            value={selectedAsset.id}
            onChange={(e) => {
              const found = ANATOMICAL_CATALOG.find((a) => a.id === e.target.value);
              if (found) setSelectedAsset(found);
            }}
            className="rounded-lg border border-slate-700 bg-slate-800 px-3 py-1.5 font-bold text-white"
          >
            {ANATOMICAL_CATALOG.map((item) => (
              <option key={item.id} value={item.id}>
                {item.title}
              </option>
            ))}
          </select>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setDissectionEnabled((v) => !v)}
              className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 font-bold ${
                dissectionEnabled ? 'bg-teal-600 text-white' : 'bg-slate-800 text-slate-300'
              }`}
            >
              <Scissors className="h-3.5 w-3.5"/>
              <span>Sectional Cut</span>
            </button>

            {dissectionEnabled && (
              <input
                type="range"
                min={-1.5}
                max={1.5}
                step={0.05}
                value={dissectionValue}
                onChange={(e) => setDissectionValue(Number(e.target.value))}
                className="w-28 accent-teal-500"
              />
            )}

            <button
              type="button"
              onClick={() => setDrawMode((v) => !v)}
              className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 font-bold ${
                drawMode ? 'bg-amber-500 text-slate-950' : 'bg-slate-800 text-slate-300'
              }`}
            >
              <Pencil className="h-3.5 w-3.5"/>
              <span>Annotate</span>
            </button>

            {drawMode && (
              <button
                type="button"
                onClick={clearAnnotations}
                className="inline-flex items-center gap-1 rounded-lg bg-rose-600 px-2.5 py-1.5 font-bold text-white"
              >
                <Trash2 className="h-3.5 w-3.5"/>
                <span>Clear</span>
              </button>
            )}
          </div>
        </div>

        <div className="relative h-[520px] w-full">
          <div ref={mountRef} className="h-full w-full" />

          {/* Transparent Annotation Overlay Canvas */}
          <canvas
            ref={canvasDrawRef}
            width={900}
            height={520}
            onMouseDown={(e) => {
              if (!drawMode) return;
              isDrawingRef.current = true;
              const ctx = canvasDrawRef.current?.getContext('2d');
              if (!ctx || !canvasDrawRef.current) return;
              const rect = canvasDrawRef.current.getBoundingClientRect();
              ctx.strokeStyle = '#facc15';
              ctx.lineWidth = 3;
              ctx.lineCap = 'round';
              ctx.beginPath();
              ctx.moveTo(
                ((e.clientX - rect.left) / rect.width) * canvasDrawRef.current.width,
                ((e.clientY - rect.top) / rect.height) * canvasDrawRef.current.height
              );
            }}
            onMouseMove={(e) => {
              if (!drawMode || !isDrawingRef.current || !canvasDrawRef.current) return;
              const ctx = canvasDrawRef.current.getContext('2d');
              if (!ctx) return;
              const rect = canvasDrawRef.current.getBoundingClientRect();
              ctx.lineTo(
                ((e.clientX - rect.left) / rect.width) * canvasDrawRef.current.width,
                ((e.clientY - rect.top) / rect.height) * canvasDrawRef.current.height
              );
              ctx.stroke();
            }}
            onMouseUp={() => {
              isDrawingRef.current = false;
            }}
            className={`absolute inset-0 h-full w-full ${
              drawMode ? 'pointer-events-auto cursor-crosshair' : 'pointer-events-none'
            }`}
          />

          {selectedPartName && (
            <div className="absolute bottom-3 left-3 rounded-xl bg-slate-900/90 px-3 py-1.5 text-xs font-extrabold text-teal-300 backdrop-blur">
              Selected: {selectedPartName}
            </div>
          )}

          {loading && (
            <div className="absolute inset-0 flex items-center justify-center bg-slate-950/80 text-xs font-bold text-teal-300">
              Loading High-Resolution Anatomical Model...
            </div>
          )}

          {loadError && (
            <div className="absolute inset-0 flex items-center justify-center bg-slate-950/90 p-6 text-center text-xs leading-relaxed text-amber-300">
              {loadError}
            </div>
          )}
        </div>
      </div>

      {/* Layer-by-Layer Isolation Panel */}
      <div className="flex h-[570px] flex-col rounded-2xl border border-clinic-border bg-clinic-card p-3">
        <div className="mb-2 flex items-center justify-between border-b border-clinic-border pb-2">
          <span className="inline-flex items-center gap-1.5 text-xs font-black">
            <Layers className="h-4 w-4 text-clinic-accent"/>
            <span>Anatomical Layers ({structures.length})</span>
          </span>
          <button
            type="button"
            onClick={showAllStructures}
            className="inline-flex items-center gap-1 text-[11px] font-bold text-clinic-accent hover:underline"
          >
            <RotateCcw className="h-3 w-3"/>
            <span>Reset</span>
          </button>
        </div>

        <div className="flex-1 space-y-1 overflow-y-auto text-xs">
          {structures.map((s) => (
            <div
              key={s.uuid}
              className="flex items-center justify-between rounded-lg border border-clinic-border px-2.5 py-1.5"
            >
              <button
                type="button"
                onClick={() => isolateStructure(s.uuid)}
                title="Click to isolate this structure"
                className="truncate text-left font-bold hover:text-clinic-accent"
              >
                {s.name}
              </button>
              <button
                type="button"
                onClick={() => toggleStructure(s.uuid)}
                className="text-clinic-secondary hover:text-clinic-ink"
              >
                {s.visible ? <Eye className="h-3.5 w-3.5"/> : <EyeOff className="h-3.5 w-3.5 text-rose-500"/>}
              </button>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
