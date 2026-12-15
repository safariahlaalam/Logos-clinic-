# LOGOS Surgical Studio: repository inspection and architecture assessment

Steps 1 and 2 of the Surgical Studio specification. Nothing here is built yet; this
is what exists, what is missing, and the proposed order of work.

## 1. What already exists (reuse, do not rebuild)

| Spec area | Existing implementation | State |
|---|---|---|
| 3D engine | Plain three.js 0.170 with an in-house renderer (`src/lib/anatomy/anatomyRenderer.ts`): GTAO contact shading, shadows, quality tiers, lighter copy while moving, BVH picking | Production quality, tuned on Iris Xe |
| Anatomy models | Z-Anatomy whole body, 3,170 named structures in 8 parts (CC BY-SA 4.0); 18 detailed HRA organs (CC BY 4.0) | Real, licensed, full detail |
| Viewer (`HighResAnatomy3DViewer.tsx`) | Layers with opacity (skin, fascia, muscles, skeleton, organs, vessels, nerves, lymphatics), isolate, hide, compare, explode, 3 clipping planes, camera presets, fit, fullscreen, search, labels, measurement, annotations and pins, drawn paths, X-ray / CT-style views, nerve and vessel pathways, 16 body regions | Working |
| Imaging | `ClinicalImagingMprViewer.tsx` + `dicomMprEngine.ts`: local DICOM import, axial / sagittal / coronal MPR, windowing | Working, local only |
| AI providers | `ai-provider-router.ts`: Gemini, OpenAI, Anthropic, OpenAI-compatible (OpenRouter, Groq, DeepSeek, Ollama, vLLM); keys encrypted server-side | Working |
| AI agents and tools | `lib/ai/orchestrator.ts`: agents = instructions + allowed tools + roles + plan feature; JSON tool calls; wallet units reserved per call; proposals need human approval | Working, no anatomy tools yet |
| Scientific retrieval | `medical-rag.ts`: PubMed E-utilities, ClinicalTrials.gov, OpenFDA, evidence tiers, real PMIDs | Working |
| Auth, roles, audit | Roles doctor / secretary / admin, `rbac.ts` permissions, subscription features, Supabase migrations, local `.logos-data` store | Working |
| Design | Tailwind, Lucide, four switchable interface styles, Arabic / English with RTL | Working |

The spec suggests React Three Fiber, Drei and Zustand. None are in the project, and the
existing renderer already does what they would provide. Moving to them would rewrite a
working, tuned engine (against CLAUDE.md §2). Recommendation: keep plain three.js and add
the new systems as modules beside it.

## 2. What is missing

1. **Procedure catalogue and manifests.** No procedure data exists.
2. **Component registries.** Anatomy structures are indexed (ids, names, layers, boxes),
   but there is no instrument registry, animation registry or procedure manifest.
3. **Instrument models.** None in the project. There is no open, licensed, clinically
   reviewed 3D surgical instrument library comparable to Z-Anatomy. See decision D3.
4. **Animation / timeline engine.** The renderer draws on demand. There is no timeline,
   AnimationMixer use or stage player.
5. **Studio workstation layout.** The viewer lives inside the doctor workspace page. There is
   no dedicated near-black workstation with side imaging panels.
6. **Patient mode / Explain My Surgery**, quizzes, saved sessions.
7. **Anatomy AI tools** (`highlight_structure`, `set_camera_view`…) bound to the viewer.

## 3. Anatomy coverage for the eight starter procedures

| Procedure | Anatomy available now | Missing for a faithful lesson |
|---|---|---|
| Laparoscopic cholecystectomy | Gallbladder, liver (+ HRA detailed liver), bile duct, hepatic portal vein, common and proper hepatic arteries, duodenum, abdominal wall muscles | Cystic duct, cystic artery, hepatocystic (Calot's) triangle |
| Appendectomy | Vermiform appendix, meso-appendix, HRA intestines | Caecum is not a named structure; appendicular artery |
| Inguinal hernia repair | 16 inguinal structures (ligament, ilio-inguinal nerve…) | Spermatic cord, deep / superficial rings as named parts |
| Total knee replacement | Femur, tibia, patella, ligaments, HRA knee with cartilage and menisci | Implant components |
| Hip replacement | Hip bone, femur, acetabular labrum and ligaments | Implant components |
| Dental implant / extraction | Every tooth by name, mandible, maxilla | Tooth roots and alveolar bone detail, implant |
| Cataract surgery | HRA eyes: lens, cornea, iris, suspensory ligament | Intraocular lens |

Missing parts are shown as "not available", never drawn as stand-ins.

## 4. Proposed module boundaries

```
src/lib/studio/
  registry/anatomy.ts      // reads existing structure indexes; no new models
  registry/instruments.ts  // instrument records + model paths + licence
  registry/animations.ts   // timeline definitions by id
  procedures/schema.ts     // procedure record (spec §6.5), validated
  procedures/catalog/*.json// one file per procedure; content version + review status
  procedures/resolve.ts    // manifest -> { available, missing } per component
  timeline/engine.ts       // keyframes for camera, layers, opacity, instrument transforms
src/components/studio/     // workstation shell, panels, catalogue, stage player
src/lib/ai/studio-tools.ts // viewer tools for the existing orchestrator
```

The viewer gets a small command interface (highlight, isolate, set layer, camera view,
load bundle). The stage player, the AI tools and patient mode all drive the viewer through
it, so there is one code path per action.

Database: phase 1 to 6 need none. Procedure content ships as versioned JSON in the repo.
Saved sessions (phase 7/8) need one migration file (`studio_sessions`, tenant-scoped, RLS),
written but not run, per project rules.

## 5. Honest limits

- **Procedure counts.** "Thousands of procedures" can come from public classifications:
  OPCS-4 (UK, Open Government Licence, about 10,000 codes) or ICD-10-PCS (US, public domain).
  These give catalogue records, not lessons. Each record shows what exists: record only,
  anatomy linked, stages written, clinician reviewed, 3D lesson.
- **Frequency.** OECD Health Statistics publish counts by country for about 30 procedure
  groups, including six of the eight starter procedures. Rankings will use only such data,
  per country, with source and year shown. No invented global rankings.
- **Physiological animation** (beating heart, breathing, contraction) needs time-varying
  models. The current models are static. Deforming them by hand would be an artificial
  claim. These stay "planned" until a validated 4D source is found. Camera, layer, opacity
  and instrument movements are legitimate now.
- **Clinical review.** Procedure stages and patient explanations need a named clinician
  reviewer. Records carry a review status; unreviewed content is labelled as such.
- **Narration.** Arabic and English voice can use the browser's speech synthesis (free,
  quality varies by device) until recorded or reviewed audio exists.

## 6. Phase order (spec §15, adjusted to what exists)

1. Workstation shell: dark studio layout around the existing viewer, panels that collapse
   and resize, viewer command interface. Imaging panels appear only with loaded DICOM.
2. Registries + procedure schema + resolver, with the eight starter procedures
   (records, anatomy links, stages; status "draft, not clinician reviewed").
3. Catalogue: search and filters (specialty, region, approach, availability).
4. Timeline engine + stage player (camera, layers, highlight, opacity, instrument moves).
5. Instruments (depends on decision D3).
6. Explain My Surgery (patient mode) on the same stage player.
7. Professional mode: relationship panel, approach comparison, checkpoints.
8. AI tools for the viewer in the existing orchestrator; PubMed through existing RAG.
9. OPCS-4 / ICD-10-PCS import for the full catalogue; OECD frequency data.
10. Patient-specific planning: stays separate, research only.

Each phase ends with type check, full tests, production build and a browser check.

## 7. Decisions needed before phase 1

- **D1 Reference screenshot.** The specification refers to an attached screenshot; none is in
  the repository or this conversation.
- **D2 Where the studio lives.** A new top-level "Surgical Studio" section in the sidebar
  (recommended), or replacing the current anatomy page layout.
- **D3 Instrument models.** (a) LOGOS-made schematic models, labelled as illustrations;
  (b) vetted CC BY / CC0 models from public libraries, licence recorded per model;
  (c) both.
- **D4 Clinical reviewer** for procedure content: who signs off.

### Decisions (2026-12-15)

- D1: the owner will attach the reference screenshot; phase 1 design waits for it.
- D2: the Studio replaces the current anatomy page layout. Every existing viewer tool
  (layers, isolate, clipping, measure, annotations, pathways, DICOM, organ models) is kept
  inside the new workstation; nothing is removed.
- D3: both sources: vetted CC BY / CC0 models with the licence recorded per model, and
  LOGOS-made models labelled as illustrations for the rest.
- D4: the clinic owner reviews procedure content in the app. Content stays "draft" until
  approved; each approval records reviewer, date and content version.
