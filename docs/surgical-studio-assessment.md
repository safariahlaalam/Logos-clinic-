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
   Done for ICD-10-PCS 2027: 79,256 codes searchable in the procedure library, 22,289 of them
   linked by exact name to an atlas structure (`scripts/terminology/pcs-catalogue.mjs`).
   Catalogue only: codes and titles, no staged steps. OPCS-4 and frequency data still open.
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

## 8. Audit against the master implementation prompt (2026-12-15)

Status after commits `5a701de` (phase 1) and `2bad213` (phase 2). "Works" means usable in
the app today; "partial" means part of the requirement works; "missing" means nothing yet;
"blocked" means it cannot be done honestly without assets, data or a service we lack.

### 8.1 3D workstation (prompt parts 1–3, 21)

| Requirement | Status | Notes |
|---|---|---|
| Dark workstation, dominant viewport, rail, side panels | works | phase 1 |
| Full screen with panels | works | existing; procedures tab added |
| Layers: show/hide/opacity per system | works | 9 Z-Anatomy layers (skin, muscles, deep fascia, vascular, nervous, organs, lymphatic, skeleton, other), plus white-matter tracts |
| White-matter tracts (neuroanatomy) | works (approximate placement) | 87 tracts from the HCP1065 population-averaged tractography atlas (Yeh 2022; CC BY-SA 4.0 and WU-Minn HCP Open Access Data Use Terms), 64 streamlines per tract as tubes coloured by direction, 3.0 M triangles, 21.4 MB; their own opt-in layer, loaded only when shown; searchable and selectable, with the HCP acknowledgement on the selected tract. Placed in the Z-Anatomy brain by a per-axis fit to its cortex and corpus callosum: a template average, not one person's tracts (`scripts/anatomy/hcp1065-tracts.mjs`) |
| Layers named in the prompt but not separate in the models | blocked | subcutaneous tissue, superficial fascia, tendons, ligaments, cartilage, arteries vs veins are not separate layers in the asset; arteries/veins can be split by name |
| Select, isolate, compare two | works | |
| Hide / remove single structures, restore, undo/redo | works (step 1) | Hide from the selected card, the tree or the H key; Ctrl+Z / Ctrl+Y; "Show hidden (n)". Scene only: models and data are not changed |
| Multiple, box, lasso selection | missing | |
| Exploded view (slider) | partial | one global factor; no per-system explode or animation |
| Pathway tracing | partial | 5 pathways (left/right coronary, aorta, sciatic, brachial plexus); no branch tree, no flow direction |
| Clipping | works (step 1) | up to 6 planes, axial/sagittal/coronal, two tilts each (oblique), flip, per-plane on/off, optional outlines; no drag handles or presets yet |
| Measurement | partial (step 1) | distance in mm on the model and three-point angle; no area/volume |
| Annotations | works | pins and drawn paths saved to the patient record |
| Camera presets | works | six views and fit; no saved cameras |
| Rendering quality tiers | works | adaptive tiers exist; no wireframe or X-ray material modes |
| Saved workspace states | works (step 1) | camera, region, layers, hidden, isolated, selected, explode, cuts, pathway, labels; on this device (localStorage), no patient data |
| Screenshot / export | works | PNG export already existed ("Export PNG", can attach to the patient's case); the first audit missed it |
| Searchable anatomy tree synced with 3D | works (step 1) | per-layer list in the Layers tab with filter, left/right, hide/show; selection syncs both ways. Grouped by layer, not a parent-child hierarchy (the models carry none) |
| Scan planes linked by crosshair | works | phase 1; not registered to the atlas |

### 8.2 Content and simulation (parts 4–9, 14, 19)

| Requirement | Status | Notes |
|---|---|---|
| Procedure records, availability resolver | works | phase 2, 8 drafts |
| Instrument registry | partial | 45 records, no 3D models |
| Coronary anatomy | partial | present: left and right coronary arteries, anterior interventricular artery and septal branches, circumflex, one RCA inferolateral branch, coronary sinus, great and middle cardiac veins. Absent from every model: diagonals, obtuse marginals, posterior descending, conus, SA nodal, small cardiac vein |
| Myocardial territories | blocked | no segmented myocardium; HRA heart has chambers and septum only |
| Beating heart, flow, occlusion, ischaemia | partial (step 2) | Heart tab: illustrative beat (40–150 bpm), arterial flow glow in diastole and venous in systole, block any of the 6 arteries (it and its branches turn grey), usual territory on the AHA 17-segment map (Cerqueira 2002, PMID 11815441). No myocardial ischaemia model: the meshes have no wall segments, so territory is shown on the map, not tinted on the 3D heart |
| Pathology / tumour models | partial (draft) | one illustrative lesion, placed by geometry inside the real segment 6 mesh, with an 8-stage animated anatomic segmentectomy (Tokyo 2020 terms); no tumour types, margins or invasion; instruments and retraction not shown; awaiting clinician review |
| Staged procedure animations with instruments | partial (step 5) | Stage player for every procedure: play, pause, previous and next; each stage frames and highlights its modelled anatomy, times itself to the reading, and names the anatomy that is not in the models (cholecystectomy: cystic duct, cystic artery, common hepatic duct). No instrument models or instrument/tissue motion yet; stage content still a clinician-review draft |
| Neural impulse simulation, nerve injury | works (illustrative) | Pathways tab: stimulate any peripheral nerve; pulses run into all its distal branches and back along its own path to its roots, never down sibling nerves (tree traced from surface contact, kept to the nerve named in each branch). Injure any structure on the path: everything beyond it is listed as lost. Also arterial flow from the heart and venous return to it over all loaded vessels, with occlusion. Speed slowed for viewing; no fibres, muscles supplied or dermatomes; contact in the model can link structures that are not joined in life (e.g. hanging arm and trunk vessels) |
| Paediatric anatomy | blocked | no validated age-specific models; scaling adult anatomy is not acceptable |

### 8.3 Clinical intelligence (parts 10–13, 15–18)

| Requirement | Status | Notes |
|---|---|---|
| Provider-independent LLM with tools | works | `ai-provider-router`, `ai/orchestrator`, `ai/tools` (clinic tools, proposals) |
| AI tools that drive the 3D studio | works (step 3) | `anatomy_studio` agent in the existing orchestrator (doctor/admin, AI chatbot plan feature, audited): find structure, show/isolate/hide, region or organ model, layer, pathway, procedure, camera view, heart teaching view, reset. Tools check names against the real atlas and return view actions that the studio applies; no patient data, no record changes |
| Medical RAG | partial | PubMed (esearch/esummary/efetch), ClinicalTrials.gov, OpenFDA; no MeSH expansion, reranking or citation check |
| Case report extraction to anatomy | missing | |
| Calculators | partial | 11 in the registry (BMI, BSA, eGFR CKD-EPI, HbA1c to eAG, paediatric dose, EDD/GA, CHA2DS2-VASc, dental anaesthetic, ASA, RCRI, ARISCAT) with audit records. The visit page no longer opens the calculator panel (its button went with the `page.tsx` rewrite in `6912d85`) |
| Perioperative workspace (ASA, RCRI, ARISCAT, STOP-Bang) | partial (step 4) | ASA (2026 ASA statement), RCRI (Lee 1999) and ARISCAT (Canet 2010) in the calculator registry, opened from the studio's procedure library. STOP-Bang held: the questionnaire belongs to University Health Network, whose site asks users to request permission |
| Exam room AI: autocomplete, scribe, copilot | partial | routes and copilot exist; per-field differential panel not checked in depth |
| Voice dictation (Arabic, English) | works | browser speech recognition, editable before saving |
| Audit logs | partial | AI actions, calculators and documents; not the studio |

### 8.4 What cannot be honestly delivered in code alone

- Specialist review of every procedure, pathology and paediatric record (D4 covers procedures).
- Instrument, implant, lesion and paediatric models: they need vetted CC BY / CC0 sources or
  LOGOS-made illustrations (D3).
- Patient-specific reconstruction needs segmentation of real imaging; text reports give
  approximate regions only.
- Licensed calculators (ACS NSQIP) and licensed terminologies need agreements.

### 8.5 Proposed order

1. Core 3D engines on the existing models: structure hide/restore with undo/redo, anatomy
   tree synced with the viewport, oblique and multiple clipping planes, angle measurement,
   saved workspace states, screenshot export.
2. Coronary slice: beating heart and coronary flow on the existing meshes, educational
   occlusion of a chosen artery with its downstream branches, labelled illustrative.
3. AI studio tools: highlight, isolate, show layer, trace pathway, load procedure, set view,
   through the existing orchestrator with schemas and permissions.
4. Perioperative calculators with published formulas and references (ASA, RCRI, ARISCAT,
   STOP-Bang), joined to the existing calculator registry.
5. Cholecystectomy stage animation once instrument illustrations exist.
6. Tumour slice with an illustrative lesion (done, draft for review); neural and flow simulation (done); case extraction (done: one pasted report, each item checked against the report text, named anatomy shown in the generic atlas, nothing saved; Procedures tab).
