# LOGOS SURGICAL STUDIO — MASTER DEVELOPMENT SPECIFICATION (merged)

AI-Powered Interactive 3D Anatomy, Surgical Simulation, Medical Education & Professional Surgical Intelligence — expanded into a Complete Human Anatomical Digital Twin with Context-Aware Surgical Environments, Reactive Physiological Simulation, a Pathology Generation Engine, Radiology & Histopathology Integration, and Full-Body Surgical Simulation

Project: LOGOS Clinic
Module: LOGOS Surgical Studio
Development environment: Existing LOGOS Clinic repository
Architecture: Local-first. 3D rendering, ordinary interactive simulation and the anatomical library run on the user's own device (the LOGOS desktop app bundles its own local server and renders on the PC's GPU). Cloud services are used only where genuinely needed (AI requests, synchronisation, optional asset delivery).
Primary users: Patients, surgeons, medical students and residents.

> **How this document was made.** This is the owner's original Master Development Specification with the owner's Master Expansion Prompt merged into it. The owner's wording from both is kept. Where the expansion extends an earlier section, its text is placed in that section; where it adds a new area, a new section is inserted and later sections are renumbered. Paragraphs marked **Merged note** resolve a conflict between the two documents or record an owner decision from development sessions. Section 18 records what is implemented today.

---

## 1. PROJECT VISION AND OBJECTIVE

Transform the existing 3D human anatomy module inside LOGOS Clinic into a sophisticated, highly animated, interactive medical visualization and surgical simulation platform.

This must be an extension of the existing LOGOS Clinic application, NOT a separate application.

Preserve the existing anatomy system, anatomical models, reusable components and working functionality. Improve and expand them rather than replacing them unnecessarily.

The platform must combine:

1. Advanced interactive 3D human anatomy.
2. Surgical procedure education.
3. Interactive surgical simulations.
4. Professional anatomical exploration.
5. Surgical instrument visualization.
6. AI-powered medical assistance.
7. Medical imaging and future patient-specific reconstruction.
8. Interactive game-like medical learning.
9. Scientific medical knowledge and literature retrieval.
10. A scalable library containing thousands of surgical procedures.

The system must support three integrated experiences:

* Patient Mode: Explain diseases, anatomy, treatments and surgical procedures.
* Professional / Surgeon Mode: Explore anatomical relationships, instruments, surgical approaches and educational procedural simulations.
* AI Medical Intelligence Mode: An AI assistant integrated directly into the anatomical and surgical environment.

The experience must NOT be a conventional anatomy viewer or video player.

It must behave like an interactive 3D simulation environment, combining the visual sophistication of medical imaging software with the interaction and engagement of a high-quality simulation game.

Users must be able to manipulate anatomy, reveal structures, inspect instruments, navigate procedural stages, trigger animations, explore anatomical relationships and interact with the AI assistant.

#### Expanded objective (Master Expansion, §1)

Expand the existing LOGOS Surgical Studio into an advanced, complete, multi-scale, interactive human anatomical and surgical simulation environment.

The platform must represent the ENTIRE HUMAN BODY, not just the brain.

It must combine:

1. Complete anatomical structures.
2. Arteries, veins, capillaries and lymphatic vessels.
3. Central, peripheral and autonomic nervous systems.
4. Individual organs and their anatomical relationships.
5. Realistic tissue-specific animations.
6. Interactive surgical cutting and dissection.
7. Reactive physiological consequences.
8. Pathology generation from a structured medical library.
9. Radiology and histopathology integration.
10. Thousands of disease and surgical scenarios.
11. Patient-specific anatomical and pathological visualization.
12. Multi-scale anatomy, from organs to microscopic structures.

The objective is to create an environment where anatomy is not merely displayed, but behaves according to its biological properties.

**IMPORTANT DEVELOPMENT RULE:**

This is an extension of the existing LOGOS application.

Preserve all existing functionality, features, interactions, animations, visual components, working implementations and architecture that do not conflict with these requirements.

DO NOT rewrite or replace existing functionality simply because a different implementation is possible.

For every feature:

* If it already exists and works, preserve it.
* If it exists but is incomplete, improve it.
* If it does not exist, add it.
* If an existing implementation conflicts directly with a new requirement, modify only the necessary part.
* Avoid duplicate components and redundant implementations.

First inspect the repository and understand the current implementation before making changes.

---

## 2. VISUAL IDENTITY AND UI/UX DESIGN

### 2.1 Primary visual reference

Use the screenshot attached to the project conversation as the primary visual and structural reference.

Reproduce its design language and layout, not its branding.

The screenshot demonstrates:

* Nearly black professional medical workstation.
* Large central 3D anatomical viewport.
* Left-side navigation and contextual AI assistant.
* Multiple right-side medical imaging windows.
* Compact toolbars.
* Subtle borders and separators.
* Minimalist professional controls.
* High-quality anatomical visualization.
* A sophisticated medical imaging workstation aesthetic.

The entire Surgical Studio must follow this visual direction.

Do not create a conventional dashboard filled with cards.

The 3D anatomical viewport must remain the visual centerpiece.

### 2.2 Design system

Use the following initial palette:

* Deep black background: #050607.
* Secondary background: #0B0F12.
* Panel background: #10161B.
* Elevated surfaces: #151D23.
* Borders: #263139.
* Primary text: #E8EDF2.
* Secondary text: #8B98A5.
* Primary accent: #37D6C0.
* Secondary accent: #5B9DFF.
* Carefully selected warning and error colors.

Design principles:

* Minimalistic and professional.
* Dense but organized.
* Elegant and sophisticated.
* No excessive cards.
* No oversized buttons.
* No unnecessary gradients.
* No colorful gaming interface.
* No excessive rounded components.
* Smooth micro-animations.
* Consistent iconography.
* Excellent typography.
* Responsive desktop, iPad and mobile layouts.

The interface should resemble premium medical imaging and surgical planning software.

### 2.3 Main workstation layout

Create a modular medical workstation with three primary areas.

#### LEFT SIDEBAR

Provide compact navigation:

* Anatomy Explorer.
* Procedures.
* Surgical Instruments.
* Anatomical Dissection.
* Surgical Approaches.
* Medical Imaging.
* Surgical Planning.
* AI Assistant.
* Saved Sessions.
* Learning and Training.

#### LEFT CONTEXTUAL PANEL

Display contextual information depending on the selected module.

For a selected procedure, show:

* Procedure overview.
* Indications.
* Relevant anatomy.
* Instruments.
* Surgical stages.
* Educational objectives.
* Related procedures.
* Scientific references.
* Content availability.

For an anatomical structure, show:

* Anatomical name.
* Anatomical classification.
* Position.
* Relations.
* Blood supply.
* Innervation.
* Associated structures.
* Clinical relevance.
* Related procedures.

#### CENTRAL 3D VIEWPORT

This is the most important part of the application.

Display the interactive 3D anatomical model with:

* Realistic anatomical textures.
* High-quality lighting.
* Shadows and ambient occlusion where performant.
* Smooth camera controls.
* Anatomical highlighting.
* Layer isolation.
* Transparent anatomy.
* Sectioning and clipping planes.
* Interactive labels.
* Animated structures.
* Instrument interaction.
* Camera presets.
* Fullscreen mode.
* Contextual controls.

#### RIGHT-SIDE IMAGING PANELS

Create modular imaging windows inspired by the reference screenshot.

Possible panels:

* Sagittal.
* Axial.
* Coronal.
* 3D reconstruction.
* Selected anatomical structure.
* Surgical reference.
* Patient-specific imaging.

Allow users to resize, collapse, expand and rearrange panels.

Do not display empty imaging windows when no imaging data is available.

Support synchronized imaging and anatomical navigation when compatible imaging data exists.

#### OPERATING WORKSTATION (owner direction, 2026-12-16)

When a surgical simulation or procedure is open, the Surgical Studio covers the entire screen as a professional workstation:

* The 3D viewport stays the centre of the screen and is never scrolled away from.
* One side holds the course of the operation: procedure header, mode (clinician, learner, patient), simulation controls, stages, the current stage's objective and explanation, bleeding alerts, the event log and content availability.
* The other side holds the instrument tray, the instrument in hand and the vital signs.
* A strip below the viewport shows live axial, coronal and sagittal sections of the same 3D model, linked to each other (clicking one section moves the other two), so sections and the model are seen together.
* In Arabic the sides mirror (RTL).

**Merged note.** "Do not display empty imaging windows" still applies. Sections cut from the generic atlas are labelled as generic anatomy, never as the patient's scan; the patient's own DICOM planes are shown only when a scan is loaded.

### 2.4 Optimized buttons and controls

Create a unified, compact and highly optimized control system.

#### VIEW CONTROLS

* Rotate.
* Pan.
* Zoom.
* Reset camera.
* Fit anatomy.
* Front view.
* Back view.
* Left view.
* Right view.
* Superior view.
* Inferior view.

#### ANATOMY CONTROLS

* Skin.
* Skeleton.
* Muscles.
* Organs.
* Arteries.
* Veins.
* Nerves.
* Fascia.
* Transparent mode.
* Isolation mode.
* Cross-section mode.
* Highlight selection.
* Hide selected structure.
* Reveal selected structure.

#### SIMULATION CONTROLS

* Play.
* Pause.
* Step forward.
* Step backward.
* Restart stage.
* Speed adjustment.
* Timeline navigation.
* Interactive mode.
* Undo.
* Reset.
* Slow motion.
* Isolate.
* Simulation intensity where scientifically meaningful.

#### INTERFACE REQUIREMENTS

* Compact icon buttons with tooltips.
* Logical grouping of related controls.
* Clear active and inactive states.
* Keyboard shortcuts where appropriate.
* Touch-friendly interactions.
* Consistent Lucide iconography.
* Contextual toolbars.
* Smooth transitions.
* Functional controls only.

Buttons must not be decorative placeholders.

---

## 3. PATIENT MODE — INTERACTIVE MEDICAL EDUCATION

Create an accessible environment allowing doctors to explain diseases, anatomy, treatments and surgical procedures to patients.

Patients should be able to understand:

* Their anatomy.
* Their condition.
* Why a procedure is proposed.
* What the operation involves.
* Which anatomical structures are involved.
* What instruments are used.
* What happens after surgery.
* What recovery generally involves.

Features

1. Interactive full-body 3D anatomy.
2. Explore organs, bones, muscles, nerves, arteries and veins.
3. Normal versus pathological anatomy.
4. Animated disease progression.
5. Surgical procedure animations.
6. Step-by-step surgical explanations.
7. Surgical instrument demonstrations.
8. Before-and-after visualization.
9. Treatment comparison.
10. Implant and prosthesis visualization.
11. Postoperative recovery timelines.
12. Wound healing animations.
13. Arabic and English voice narration.
14. Pause, replay, slow motion and timeline controls.

Explain My Surgery

Create a dedicated feature called Explain My Surgery.

The doctor selects a procedure, and the application assembles an educational presentation.

For example, selecting laparoscopic cholecystectomy should allow the doctor to explain:

* Gallbladder anatomy.
* The reason for the proposed operation.
* Relevant surrounding structures.
* The instruments used.
* The general stages of the procedure.
* Expected postoperative recovery.

The doctor should control the presentation directly from the 3D viewport.

Patient mode should use simplified explanations, accessible terminology and non-frightening visualizations.

Support Arabic and English narration.

Clearly distinguish typical recovery expectations from guaranteed individual outcomes.

**Merged note (Master Expansion).** Patient mode may show a lesion reconstructed from a report (section 8.2) only with the label "report-derived educational reconstruction, not your scan", and with the same non-frightening presentation rules.

---

## 4. PROFESSIONAL MODE — SURGICAL STUDIO

Create a specialized environment for surgeons, residents and medical students.

#### A. Anatomical Dissection Explorer

Allow interactive exploration from superficial to deep anatomical structures.

Include:

* Skin.
* Subcutaneous tissue.
* Superficial fascia.
* Deep fascia.
* Superficial muscles.
* Deep muscles.
* Skeleton.
* Organs.
* Arteries.
* Veins.
* Nerves.
* Anatomical spaces.
* Ligaments.
* Tendons.

Users should be able to:

* Isolate structures.
* Hide structures.
* Reveal deeper structures.
* Highlight individual anatomy.
* Adjust transparency.
* Rotate and zoom.
* Explore sectional views.
* Compare anatomical layers.

#### B. Anatomical Relationship Explorer

When a user selects an anatomical structure, dynamically display:

* Anatomical position.
* Neighboring structures.
* Arterial supply.
* Venous drainage.
* Innervation.
* Anatomical landmarks.
* Clinical significance.
* Related surgical procedures.
* Relevant scientific references.

#### C. Surgical Approach Explorer

Allow users to select an anatomical region and explore established surgical approaches.

Examples:

* Anterior.
* Posterior.
* Lateral.
* Medial.
* Open.
* Minimally invasive.
* Endoscopic.
* Laparoscopic.

Display relevant anatomy, landmarks and anatomical relationships.

Allow educational comparisons between approaches.

Show relevant structures and potential structures at risk.

Do not automatically recommend a clinically safe surgical route using generic anatomical models.

#### D. Surgical Instrument Library

Build an interactive 3D instrument library.

General surgery

* Scalpels.
* Forceps.
* Retractors.
* Clamps.
* Scissors.
* Suturing instruments.

Laparoscopic surgery

* Trocars.
* Graspers.
* Dissectors.
* Laparoscopic scissors.
* Camera systems.

Orthopedics

* Drills.
* Plates.
* Screws.
* Reamers.
* Prostheses.

Neurosurgery

* Microsurgical instruments.
* Retractors.
* Surgical microscopes.

Dentistry

* Elevators.
* Extraction forceps.
* Implant instruments.
* Surgical drills.

ENT and ophthalmology

* Endoscopes.
* Speculums.
* Specialized surgical instruments.

Each instrument should contain:

* 3D model.
* Name.
* Classification.
* Purpose.
* Anatomical application.
* Related procedures.
* Animated demonstration.
* Educational explanation.
* Manufacturer-neutral information.

When an instrument is selected, load it into the central 3D viewport.

Support interactive inspection and animation.
#### E. Complete Human Body Anatomical Library (Master Expansion, §2)

The anatomical engine must support all major body regions.

Include:

Head and neck

* Brain and cerebral hemispheres.
* Cerebral cortex, gyri, sulci and cortical layers.
* Basal ganglia, thalamus, hypothalamus and limbic structures.
* Brainstem and cerebellum.
* Spinal cord.
* Cranial nerves I–XII.
* Meninges and ventricular system.
* Skull and skull base.
* Facial structures and muscles.
* Thyroid and parathyroid.
* Pharynx, larynx and cervical oesophagus.
* Cervical arteries, veins and lymphatic structures.
* Cervical plexus and sympathetic chain.

Thorax

* Heart and its chambers.
* Valves and cardiac conduction system.
* Coronary arteries and veins.
* Aorta and its branches.
* Pulmonary arteries and veins.
* Lungs and bronchial tree.
* Pleura.
* Mediastinum.
* Oesophagus.
* Thoracic duct.
* Intercostal nerves and vessels.
* Sympathetic trunks and vagus nerves.

Abdomen

* Liver and hepatic segments.
* Gallbladder and biliary system.
* Pancreas and pancreatic ducts.
* Stomach.
* Small and large intestines.
* Appendix.
* Spleen.
* Kidneys and adrenal glands.
* Ureters.
* Abdominal aorta and IVC.
* Celiac trunk.
* Superior and inferior mesenteric arteries.
* Portal venous system.
* Mesentery and peritoneum.
* Autonomic plexuses.
* Abdominal lymphatic structures.

Pelvis and perineum

* Urinary bladder.
* Urethra.
* Rectum and anal canal.
* Male and female reproductive anatomy.
* Pelvic floor.
* Pelvic arteries and veins.
* Sacral plexus.
* Pudendal nerve.
* Pelvic autonomic structures.
* Pelvic lymphatic drainage.

Upper and lower limbs

* Complete skeletal systems.
* Joints, cartilage and ligaments.
* Individual muscles and tendons.
* Brachial, lumbar and sacral plexuses.
* Peripheral nerves and branches.
* Arterial and venous networks.
* Superficial and deep lymphatic systems.

Microscopic anatomy

Where suitable datasets exist, include:

* Cellular structures.
* Tissue layers.
* Neurons and axons.
* Myelin.
* Capillary networks.
* Histological architecture.
* Organ-specific microscopic anatomy.

Every structure must have a unique anatomical identity, independent selection, visibility controls, relationships and spatial coordinates.

Use established anatomical terminology and preserve dataset provenance.

#### F. Advanced 3D Visualization and Interaction (Master Expansion, §14)

Preserve existing tools and extend them to support the complete anatomical and pathological library.

Include:

* Exploded View.
* Trace Entire Pathway.
* Multiple Clipping Planes.
* 3D Measurement and Annotation.
* Layer Isolation.
* Transparency.
* Anatomical Cross Sections.
* Axial, Coronal and Sagittal Views.
* Bilateral Comparison.
* Vessel Tracing.
* Nerve Tracing.
* Pathology Isolation.
* Tumour Transparency.
* Internal Lesion Inspection.
* Tissue Dissection.
* Surgical Instrument Interaction.
* Pathology Comparison.
* Before-and-after intervention comparison.
* Saved Surgical Scenes.
* Animation Controls.

Every tool must work across different body regions and pathological models.

---

## 5. INTERACTIVE SURGICAL SIMULATION ENGINE

**THIS IS A CORE REQUIREMENT.**

Build a game-like interactive surgical simulation environment.

Do not simply play prerecorded surgical videos.

The user must interact with the 3D environment.

### 5.1 Procedural stages

Every supported procedure should contain structured educational stages.

Each stage should have:

* Stage title.
* Educational objective.
* Relevant anatomy.
* Required instruments.
* Relevant anatomical landmarks.
* Animation.
* Interactive elements.
* Explanation.
* Knowledge checkpoints.
* Scientific references.

### 5.2 Interactive experience

Users should be able to:

* Select anatomical structures.
* Reveal surrounding anatomy.
* Select relevant instruments.
* Rotate and inspect anatomy.
* Trigger animations.
* Navigate procedural stages.
* Inspect anatomical relationships.
* Answer questions.
* Receive explanations.
* Compare established approaches.

For medical students, introduce educational challenges and knowledge checkpoints.

For patients, simplify the interaction and focus on understanding.

For professionals, provide more detailed anatomical references and procedural context.

### 5.3 Animation engine

Build a universal animation system supporting:

* Skeletal animation.
* Object transformations.
* Instrument movement.
* Anatomical layer transitions.
* Camera transitions.
* Morphing where technically appropriate.
* Timeline-based animations.
* Interactive event triggers.
* Animation speed control.
* Pause and resume.
* Frame-by-frame navigation.

Animations should be smooth and realistic.

Prefer reusable procedural animations over unnecessary video files.

Distinguish interactive 3D simulations from prerecorded educational video content.

**Merged note (owner decision, 2026-12-16).** Procedures are not hand-built one at a time. Interactive simulations are composed on demand from the ICD-10-PCS code grammar (root operation × body part × approach × device), with generated stages labelled as drafts until reviewed. The 79,000-code ICD-10-PCS catalogue file stays exactly as published; composed procedures are added alongside it and, with the live simulation state, feed the studio AI so it can coach the surgeon.

### 5.4 Context-aware surgical environments (Master Expansion, §3)
**THIS IS A CRITICAL NEW REQUIREMENT.**

All surgical animations, physiological reactions and procedure-specific interactions must be CONTEXT-AWARE.

They must not run unnecessarily throughout the application.

The anatomical engine should have a shared library of animations and simulation behaviours, but activate only the relevant systems when the user enters a specific surgical environment, anatomical region or procedure.

Examples

When opening Neurosurgery:

* Cerebral arteries begin realistic pulsation.
* Cerebral veins show appropriate venous flow.
* Relevant cranial nerves become available for interaction.
* Brain tissue displays appropriate subtle physiological motion.
* Relevant CSF pathways can be visualized.
* Surgical instruments and tissue interactions become available.
* Neural conduction simulations can be activated.

When opening Cardiac Surgery:

* The heart begins beating.
* Cardiac chambers contract.
* Valves open and close.
* Coronary arteries show pulsatile blood flow.
* Cardiac conduction can be visualized.
* Myocardial tissue responds to relevant injuries.

When opening Abdominal Surgery:

* Intestinal peristalsis becomes active.
* Mesenteric arteries and veins display blood flow.
* Liver and abdominal organ models become available.
* Biliary and pancreatic ducts can be explored.
* Relevant tissue interactions become available.

When opening Thoracic Surgery:

* Lungs display respiratory expansion.
* The diaphragm moves with respiration.
* Pulmonary circulation is visualized.
* Bronchial structures become interactive.
* Pleural interactions and pneumothorax scenarios become available.

When opening Vascular Surgery:

* Arterial pulsation becomes active.
* Venous flow becomes visible.
* Vascular branches and anastomoses can be traced.
* Clamping, cutting, suturing and repair interactions become available.

When opening Orthopaedic Surgery:

* Joint movement becomes active.
* Muscle and tendon mechanics are available.
* Bone and cartilage interactions become active.
* Fracture and fixation scenarios become available.

When opening Urology:

* Urinary flow and drainage pathways become available.
* Bladder filling and emptying can be simulated.
* Ureteral obstruction and other relevant scenarios can be explored.

When opening Gynaecology:

* Relevant pelvic organs and anatomical relationships become available.
* Reproductive and pelvic physiological simulations can be activated.

Apply the same principle to all other surgical specialties.

Activation rules

Implement a context-aware simulation controller.

It must:

1. Detect the selected body region.
2. Detect the selected surgical specialty.
3. Detect the active procedure.
4. Load the relevant anatomical assets.
5. Activate only the necessary animations.
6. Activate only the relevant physiological simulation modules.
7. Pause or unload irrelevant simulations.
8. Preserve shared anatomical state where necessary.
9. Release unnecessary GPU and CPU resources when leaving the environment.

Animations must be triggered by the selected environment, not by the mere existence of an anatomical object.

For example, an artery can remain static in a general anatomy exploration mode and become pulsatile when the relevant surgical environment is opened.

Provide user controls for:

* Play.
* Pause.
* Slow motion.
* Animation speed.
* Isolate.
* Reset.
* Simulation intensity where scientifically meaningful.

The default behaviour should be subtle, realistic and medically appropriate.

### 5.5 Specialized surgical environment loading (Master Expansion, §15)
Create a context-aware loading architecture.

When a user selects a procedure, automatically determine:

1. Relevant anatomical region.
2. Required anatomical structures.
3. Required pathological models.
4. Relevant vascular networks.
5. Relevant neural pathways.
6. Relevant physiological animations.
7. Applicable surgical instruments.
8. Required interaction systems.
9. Relevant educational information.

Load only what is necessary for the active scene.

Example:

Opening “Laparoscopic Cholecystectomy” should load:

* Liver.
* Gallbladder.
* Cystic duct.
* Common bile duct.
* Common hepatic duct.
* Cystic artery.
* Relevant hepatic arterial branches.
* Portal vein.
* Nearby anatomical structures.
* Relevant tissue interaction tools.
* Appropriate organ and vascular animations.

Opening “Cerebral Aneurysm Clipping” should load:

* Brain and relevant cerebral region.
* Skull and surgical access structures.
* Parent artery.
* Aneurysm.
* Nearby perforating arteries.
* Associated veins.
* Relevant cranial nerves.
* Relevant surgical instruments.
* Vascular flow simulation.
* Clipping interaction.

Do not load irrelevant full-body simulations into these scenes.

### 5.6 Interactive cutting, dissection and reactive tissue engine (Master Expansion, §5)
This is one of the most important components.

Users must be able to interact with tissues and observe the resulting anatomical and physiological changes.

The system must support:

* Cutting.
* Incision.
* Dissection.
* Retraction.
* Compression.
* Clamping.
* Puncture.
* Coagulation.
* Suturing.
* Ligation.
* Resection.
* Anastomosis.
* Tissue repair.

#### A. Cutting an artery

When the user cuts an artery:

1. Detect the selected vessel and injury location.
2. Create an anatomically localized injury.
3. Display bleeding from the injured vessel.
4. Show blood leaving the vessel with appropriate directional flow.
5. Update the vascular network.
6. Reduce downstream flow according to the simulated vascular conditions.
7. Display relevant tissue perfusion changes.
8. Show ischemic effects when appropriate.
9. Activate relevant physiological consequences.

The bleeding effect must be associated with the actual vessel injury, not a generic particle effect disconnected from anatomy.

#### B. Cutting a vein

When a vein is cut:

* Create a localized venous injury.
* Show appropriate venous bleeding.
* Alter venous drainage.
* Show downstream congestion when appropriate.
* Update the connected vascular model.

#### C. Cutting a nerve

When a nerve is cut:

* Create an anatomical discontinuity.
* Stop simulated conduction across the injury.
* Highlight the interrupted neural pathway.
* Identify affected muscles.
* Identify affected sensory territories.
* Display relevant functional consequences.
* Show associated autonomic consequences when applicable.

#### D. Cutting a muscle or tendon

* Show tissue discontinuity.
* Represent altered mechanical tension.
* Display impaired contraction or force transmission.
* Allow repair and suturing interactions.

#### E. Cutting an organ

The response must depend on the organ.

Examples:

* Liver: parenchymal injury and bleeding.
* Lung: pleural injury and air leakage where applicable.
* Bowel: wall disruption and leakage.
* Kidney: vascular and parenchymal injury.
* Heart: myocardial injury and altered cardiac function.

#### F. Lymphatic injury

* Interrupt lymphatic drainage.
* Show altered fluid transport.
* Represent regional lymph accumulation and oedema where appropriate.

#### G. Surgical repair

Allow users to:

* Clamp bleeding vessels.
* Ligate vessels.
* Perform simulated vascular repair.
* Perform nerve repair.
* Suture tissues.
* Reconnect anatomical structures.
* Perform anastomoses.
* Observe simulated functional recovery over time.

The engine must maintain consistency between anatomical injury, tissue response and physiological consequences.

### 5.7 Surgical interaction with pathologies (Master Expansion, §12)
Allow the user to perform simulated procedures directly on generated or imported pathological models.

Examples:

* Tumour incision.
* Tumour dissection.
* Tumour resection.
* Aneurysm clipping.
* Vessel ligation.
* Vascular reconstruction.
* Abscess drainage.
* Cyst drainage.
* Bowel resection.
* Anastomosis.
* Fracture fixation.
* Organ resection.

The simulation must update:

* Remaining pathology geometry.
* Surrounding tissue.
* Injured vessels.
* Neural structures.
* Physiological variables.
* Surgical field visualization.

Provide undo, reset and alternative intervention comparisons.

Do not claim that a simplified educational intervention predicts real surgical outcomes.

---

## 6. THOUSANDS OF SURGICAL PROCEDURES — PROCEDURE KNOWLEDGE AND ASSET LIBRARY

This is one of the most important requirements.

Create a scalable surgical procedure catalogue capable of supporting thousands of procedures, from common operations to rare and specialized procedures.

Do not manually hardcode thousands of individual interfaces.

Build a reusable, modular procedure catalogue with dynamic component retrieval.

### 6.1 Specialty organization

Include:

* General surgery.
* Orthopedic surgery.
* Neurosurgery.
* Cardiothoracic surgery.
* Vascular surgery.
* Urology.
* Gynecology.
* Obstetrics.
* ENT.
* Ophthalmology.
* Plastic and reconstructive surgery.
* Pediatric surgery.
* Dental and maxillofacial surgery.
* Gastrointestinal surgery.
* Hepatobiliary surgery.
* Thoracic surgery.
* Spine surgery.
* Trauma surgery.
* Oncological surgery.
* Transplant surgery.
* Minimally invasive surgery.

### 6.2 Initial procedure library

Prioritize these initial procedures:

1. Laparoscopic cholecystectomy.
2. Appendectomy.
3. Hernia repair.
4. Total knee replacement.
5. Hip replacement.
6. Dental implant placement.
7. Tooth extraction.
8. Cataract surgery.

Build the architecture so additional procedures can be introduced without changing the underlying rendering and animation engines.

### 6.3 Procedure discovery interface

Create an elegant searchable catalogue.

Allow filtering by:

* Specialty.
* Anatomical region.
* Organ.
* Procedure name.
* Open or minimally invasive.
* Elective or emergency.
* Common or rare.
* Patient education availability.
* Professional education availability.
* Available 3D assets.
* Available animations.

### 6.4 Procedure frequency ranking

Present procedures from most common to least common where reliable epidemiological or healthcare utilization data exists.

Support geographical filtering when appropriate data is available.

Clearly distinguish:

* Common.
* Less common.
* Rare.
* Highly specialized.

Never invent global procedure rankings or procedure counts.

Do not assume that rankings are identical across different countries.

### 6.5 Procedure data structure

Every procedure should have a structured record containing:

* Unique identifier.
* Standardized name.
* Alternative names.
* Specialty.
* Anatomical region.
* Related organs.
* Indications.
* Contraindications where supported.
* Procedure classification.
* Educational overview.
* Surgical approach categories.
* Relevant anatomy.
* Anatomical landmarks.
* Instrument requirements.
* Procedure stages.
* Animation references.
* 3D asset references.
* Related procedures.
* Complications and risk information.
* Recovery information.
* Scientific references.
* Evidence level.
* Review status.
* Content version.

### 6.6 Dynamic component retrieval

**THIS IS THE CENTRAL ARCHITECTURAL REQUIREMENT.**

When a user selects a procedure, LOGOS must retrieve the relevant components from the anatomical, instrumental, animation and knowledge libraries.

Example: selecting laparoscopic cholecystectomy should dynamically retrieve:

* Relevant abdominal anatomy.
* Gallbladder.
* Liver.
* Biliary anatomy.
* Associated vascular anatomy.
* Relevant anatomical landmarks.
* Laparoscopic instruments.
* Relevant 3D assets.
* Procedural stages.
* Available educational animations.
* Scientific references.

The application assembles these components into one interactive experience.

Do not create a separate hardcoded 3D environment for every procedure.

Build:

* Anatomical component registry.
* Instrument registry.
* Animation registry.
* Educational content registry.
* Procedure manifest system.
* Asset availability tracking.

Each procedure manifest must identify its required components.

When a component is missing, clearly indicate its availability status.

Never pretend that a missing model or animation exists.

**Merged note.** Section 5.5 (Specialized Surgical Environment Loading) defines what dynamic retrieval loads for each procedure, including pathology models and the physiological animations to activate.

### 6.7 Content expansion

Support continuous catalogue expansion using:

* Medical ontologies.
* Standardized procedure classifications.
* Reliable medical databases.
* Reviewed educational resources.
* Clinician-contributed content.

Important distinction:

A procedure record is not equivalent to a complete interactive simulation.

A procedure may exist in the catalogue without a complete 3D animation.

Display content availability transparently.

---

## 7. ADVANCED ANATOMICAL ANIMATION LIBRARY

Transform the anatomy viewer from a static model into an animated anatomical environment.

Include:

* Beating heart and cardiac cycle.
* Blood circulation.
* Respiratory movements.
* Muscle contraction.
* Neural impulse visualization.
* Joint biomechanics.
* Bone fracture healing.
* Wound healing.
* Tumor progression.
* Drug mechanisms of action.
* Embryological development.
* Normal and pathological anatomy comparisons.

Create a universal animation controller supporting:

* Play and pause.
* Rewind and forward.
* Speed adjustment.
* Frame-by-frame navigation.
* Timeline scrubbing.
* Camera presets.
* Reset view.
* Anatomical labels.
* Interactive selection.

#### Tissue-specific animation systems (Master Expansion, §4)

Create a reusable library of tissue-specific animation systems.

These animations must be attached to anatomical structures and activated contextually.

#### A. Arterial animations

* Rhythmic pulsation.
* Pulsatile blood flow.
* Vessel wall movement.
* Branch-specific flow visualization.
* Changes in diameter where the physiological model supports them.
* Pressure-related changes.
* Flow disturbances following stenosis or occlusion.

Arteries must not behave like simple animated tubes.

#### B. Venous animations

* Venous blood-flow visualization.
* Appropriate low-pressure flow characteristics.
* Respiratory variation in relevant venous structures.
* Venous distension.
* Altered flow following obstruction.
* Venous congestion when physiologically appropriate.

#### C. Neural animations

* Neural signal propagation.
* Electrical impulses travelling along axons.
* Myelinated versus unmyelinated conduction.
* Synaptic transmission.
* Motor pathway activation.
* Sensory pathway activation.
* Neuromuscular transmission.

Represent neural conduction with appropriate scientific abstractions rather than making entire nerves pulse like arteries.

#### D. Cardiac animations

* Cardiac cycle.
* Atrial and ventricular contraction.
* Valve movement.
* Myocardial contraction.
* Electrical conduction.
* Coronary perfusion.

#### E. Respiratory animations

* Lung expansion and recoil.
* Diaphragmatic movement.
* Chest wall movement.
* Airflow through the bronchial tree.
* Alveolar ventilation visualization.

#### F. Gastrointestinal animations

* Peristalsis.
* Segmentation movements.
* Gastric contractions.
* Intestinal content movement.
* Relevant sphincter function.

#### G. Musculoskeletal animations

* Muscle contraction.
* Tendon movement.
* Joint articulation.
* Ligament tension.
* Bone movement.
* Mechanical effects of muscle and tendon injury.

#### H. Other physiological animations

* CSF circulation.
* Urine flow.
* Biliary drainage.
* Pancreatic duct flow.
* Lymphatic drainage.
* Reproductive physiological processes where appropriate.

Each animation must be associated with the correct anatomical structure and physiological context.

---

## 8. PATHOLOGY GENERATION ENGINE

Added by the Master Expansion. The pathology engine covers the entire human body, is driven by a structured registry, and receives distinct kinds of information from radiology, imaging and histopathology.

### 8.1 Pathology catalogue (Master Expansion, §6)
Develop a comprehensive pathology library and pathology-generation system.

The system must support thousands of anatomical abnormalities, diseases, tumours, malformations and surgical pathologies across all body systems.

The pathology must not be limited to predefined brain tumours.

It must cover the entire human body.

#### A. Pathology categories

Include:

Neoplastic diseases

* Benign tumours.
* Malignant tumours.
* Primary tumours.
* Secondary tumours.
* Cysts.
* Solid masses.
* Infiltrative lesions.
* Multicentric and multifocal lesions.

Vascular diseases

* Aneurysms.
* Stenosis.
* Occlusions.
* Thrombosis.
* Embolism.
* Vascular malformations.
* Arteriovenous malformations.
* Dissections.
* Vascular rupture.

Congenital abnormalities

* Anatomical malformations.
* Vascular malformations.
* Neural tube defects.
* Congenital cardiac abnormalities.
* Organ malformations.
* Structural abnormalities.

Inflammatory and infectious diseases

* Abscesses.
* Granulomas.
* Inflammatory masses.
* Organ-specific infections.
* Tissue destruction.
* Collections and fluid accumulation.

Traumatic conditions

* Fractures.
* Haematomas.
* Lacerations.
* Organ rupture.
* Vascular injuries.
* Nerve injuries.
* Soft tissue injuries.

Degenerative diseases

* Joint degeneration.
* Disc degeneration.
* Neurodegenerative changes.
* Organ fibrosis.
* Vascular degeneration.

Obstructive conditions

* Biliary obstruction.
* Urinary obstruction.
* Intestinal obstruction.
* Vascular obstruction.
* Ductal obstruction.

Other pathological abnormalities

* Cysts.
* Calcifications.
* Fibrosis.
* Necrosis.
* Haemorrhage.
* Oedema.
* Ischemia.
* Tissue atrophy.
* Tissue hypertrophy.
* Organ enlargement.

Create a structured pathology catalogue with expandable coverage as new diseases and datasets are acquired.

### 8.2 Pathology generation from radiology reports (Master Expansion, §7)
This is another central requirement.

Create a system that can generate an interactive 3D pathological model from radiology information.

The user should be able to enter or upload:

* Radiology reports.
* MRI reports.
* CT reports.
* Ultrasound reports.
* Angiography reports.
* Histopathology reports.
* Operative findings.
* Relevant patient imaging, where available.

The system should extract structured pathology information.

#### A. Radiology report interpretation

Extract:

* Anatomical location.
* Organ or body region.
* Lesion type.
* Lesion size.
* Three-dimensional dimensions.
* Shape.
* Margins.
* Density or signal characteristics.
* Enhancement pattern.
* Internal composition.
* Calcification.
* Necrosis.
* Cystic components.
* Solid components.
* Vascularity.
* Infiltration.
* Surrounding tissue involvement.
* Compression of adjacent structures.
* Displacement of vessels or nerves.
* Oedema.
* Haemorrhage.
* Multifocality.
* Anatomical relationships.

Use this information to select or generate the appropriate pathological model.

#### B. Example

Suppose the user enters:

“Right frontal intra-axial mass measuring 4.2 × 3.6 × 3.8 cm, irregular margins, heterogeneous enhancement, central necrosis and surrounding vasogenic oedema.”

The pathology engine should:

1. Identify the anatomical region.
2. Identify the pathology category.
3. Read the supplied dimensions.
4. Determine the described morphology.
5. Select an appropriate pathology model.
6. Generate or reconstruct a lesion with matching dimensions and characteristics.
7. Position it within the correct anatomical location.
8. Display the surrounding oedema.
9. Show displacement of nearby structures where supported.
10. Allow the user to inspect the lesion in relation to arteries, veins, nerves and brain tissue.

The lesion should not be a generic sphere.

It must reproduce the described shape, dimensions, anatomical position and relevant internal components.

#### C. Pathology morphology library

Develop reusable pathology models with configurable parameters:

* Size.
* Shape.
* Surface characteristics.
* Internal structure.
* Solid/cystic composition.
* Necrotic regions.
* Calcification.
* Haemorrhagic components.
* Infiltrative margins.
* Capsule.
* Surrounding oedema.
* Vascularity.
* Anatomical displacement.

Support irregular and asymmetric morphology.

Use procedural geometry only when appropriate and validate it against medical imaging or documented pathological morphology.

Do not make all lesions spherical.

### 8.3 Histopathology integration (Master Expansion, §8)
Radiology and histopathology must be connected but must remain distinct sources of information.

The pathology engine should allow histopathology information to modify the internal pathological representation.

Histopathology inputs

Support:

* Histopathology reports.
* Tumour classification.
* Tissue architecture.
* Cellular morphology.
* Differentiation and grading.
* Necrosis.
* Mitotic activity.
* Vascular invasion.
* Perineural invasion.
* Margins.
* Immunohistochemistry.
* Molecular markers where available.

Histological visualization

For relevant pathologies, allow users to switch between:

1. Whole-organ anatomy.
2. Gross pathological anatomy.
3. Tissue-level visualization.
4. Histological sections.
5. Cellular-level visualization.

For example:

Brain tumour:

* Show the tumour in its anatomical location.
* Display the gross tumour morphology.
* Show the internal necrotic and viable components if described.
* Display associated histological architecture.
* Show available microscopic images or validated reconstructions.
* Link the microscopic findings to the macroscopic pathological model.

The same principle must apply to:

* Liver tumours.
* Renal tumours.
* Lung tumours.
* Breast tumours.
* Gastrointestinal tumours.
* Bone tumours.
* Soft tissue tumours.
* Gynaecological tumours.
* Other pathologies.

**IMPORTANT:**

Do not assume that a histopathology report provides exact three-dimensional margins, spatial orientation or lesion geometry.

Use radiology and available imaging for spatial reconstruction, histopathology for tissue characteristics, and clearly distinguish observed findings from inferred visualizations.

Do not fabricate histological findings or molecular characteristics.

### 8.4 Patient-specific pathology reconstruction (Master Expansion, §9)
Where actual medical imaging is provided, prioritize imaging-based reconstruction over purely procedural generation.

Support:

* DICOM CT.
* DICOM MRI.
* NIfTI.
* Relevant ultrasound and angiographic datasets.
* Segmented medical imaging.
* Histological image references.

Integrate appropriate tools such as:

* 3D Slicer.
* TotalSegmentator.
* Medical imaging segmentation libraries.
* Relevant specialized segmentation models.

Reconstruction workflow

1. Import the medical imaging dataset.
2. Identify the anatomical region.
3. Segment the relevant organ.
4. Segment the pathology.
5. Reconstruct the pathology in 3D.
6. Register it to the anatomical reference.
7. Preserve the original patient imaging geometry.
8. Display the pathology alongside surrounding anatomy.
9. Allow the user to inspect neighbouring vessels, nerves, organs and tissues.
10. Provide measurement and annotation tools.

When only a written report is available, generate an approximate educational representation based on its documented parameters.

Clearly label it as report-derived reconstruction, not exact patient-specific imaging.

If the report lacks sufficient information to reproduce a feature, do not invent it.

### 8.5 Thousands of surgical pathology scenarios (Master Expansion, §10)
Develop a scalable surgical case library.

The objective is to support thousands of different anatomical and pathological configurations across surgical specialties.

Neurosurgery

* Gliomas.
* Meningiomas.
* Pituitary adenomas.
* Vestibular schwannomas.
* Brain metastases.
* Intracranial aneurysms.
* Arteriovenous malformations.
* Cavernous malformations.
* Hydrocephalus.
* Haematomas.
* Vascular occlusions.
* Congenital abnormalities.
* Skull base tumours.
* Spinal tumours.
* Disc herniation.
* Spinal stenosis.

Cardiothoracic surgery

* Coronary artery disease.
* Aortic aneurysms.
* Aortic dissections.
* Valvular diseases.
* Congenital cardiac defects.
* Lung tumours.
* Pleural disease.
* Pneumothorax.
* Mediastinal masses.

General surgery

* Appendicitis.
* Cholecystitis.
* Gallstones.
* Bowel obstruction.
* Bowel perforation.
* Colorectal tumours.
* Gastric tumours.
* Liver tumours.
* Pancreatic tumours.
* Pancreatic cysts.
* Splenic lesions.
* Hernias.
* Intra-abdominal abscesses.

Urology

* Renal masses.
* Renal cysts.
* Hydronephrosis.
* Ureteral stones.
* Bladder tumours.
* Prostate enlargement.
* Prostate tumours.
* Testicular tumours.

Orthopaedics

* Fractures.
* Osteoarthritis.
* Bone tumours.
* Soft tissue tumours.
* Ligament tears.
* Tendon ruptures.
* Disc herniation.
* Joint degeneration.

Vascular surgery

* Peripheral arterial disease.
* Aneurysms.
* Arterial stenosis.
* Venous thrombosis.
* Venous insufficiency.
* Vascular malformations.
* Vascular trauma.

Gynaecology

* Uterine fibroids.
* Ovarian cysts.
* Ovarian tumours.
* Endometriosis.
* Ectopic pregnancy.
* Uterine abnormalities.
* Pelvic masses.

ENT and ophthalmology

* Sinus disease.
* Nasal polyps.
* Thyroid masses.
* Head and neck tumours.
* Orbital masses.
* Retinal disorders.
* Cataracts.
* Other relevant surgical pathologies.

This list is a starting catalogue, not a fixed limit.

Build a pathology registry that can expand to thousands of conditions without requiring a separate implementation for each disease.

### 8.6 Pathology–anatomy interaction (Master Expansion, §11)
Pathological models must not be independent decorative objects.

They must interact with surrounding anatomical structures.

Examples:

Brain tumour

* Displace adjacent brain tissue.
* Compress nearby vessels.
* Interact with surrounding white matter tracts.
* Produce oedema when appropriate.
* Display relevant surgical corridors.
* Allow virtual resection.

Intracranial aneurysm

* Show the aneurysm attached to its parent vessel.
* Preserve the parent vessel’s anatomical course.
* Display associated branches.
* Allow clipping or other simulated interventions.
* Show the resulting vascular changes.

Liver tumour

* Position the lesion within the appropriate hepatic segment.
* Display its relationship to portal and hepatic veins.
* Show relevant biliary structures.
* Support simulated resection.

Pancreatic tumour

* Show its relationship to the pancreatic duct.
* Display nearby vessels and biliary structures.
* Demonstrate relevant anatomical displacement or involvement.

Bone tumour

* Display cortical and medullary involvement.
* Show surrounding soft tissues.
* Represent relevant fractures or structural weakening.

Vascular malformation

* Generate an appropriate vascular network.
* Connect feeding arteries and draining veins.
* Represent the abnormal vascular architecture.

The pathology engine must communicate with the anatomical relationship graph and the physiological simulation engine.

---

## 9. LOGOS AI MEDICAL INTELLIGENCE

Integrate an AI assistant directly into the 3D environment.

The assistant must understand:

* Selected anatomical structure.
* Current procedure.
* Available anatomical assets.
* Current animation stage.
* User’s selected mode.
* Current viewport state.

### 9.1 AI capabilities

Users should be able to ask:

* Explain this anatomical structure.
* Show its arterial supply.
* Identify neighboring structures.
* Explain its innervation.
* Explain its anatomical relationships.
* Show relevant surgical approaches.
* Explain instruments used in a procedure.
* Explain procedural stages.
* Compare established approaches.
* Retrieve scientific literature.
* Explain relevant complications.
* Translate professional medical explanations into patient-friendly language.

### 9.2 AI-controlled visualization

Implement AI function calling and tool calling.

Create predefined application functions such as:

* highlight_structure()
* show_anatomy_layer()
* isolate_structure()
* load_procedure()
* load_animation()
* play_animation()
* pause_animation()
* change_animation_speed()
* set_camera_view()
* show_instrument()
* compare_anatomy()
* search_pubmed()
* explain_structure()

The AI should trigger actual application functions rather than simply telling users what to click.

Use strict schemas, input validation, permission checks and controlled execution.

The AI must only select assets and animations that actually exist in the application registry.

### 9.3 Multi-agent architecture

Prepare three specialized agents:

#### ANATOMY AGENT

Understands anatomy, anatomical terminology, structures and relationships.

#### SURGICAL EDUCATION AGENT

Explains procedures, instruments and established surgical approaches.

#### MEDICAL RESEARCH AGENT

Retrieves scientific references, PubMed articles and reviewed educational content.

A coordinator combines the results.

Initially, these agents can share one LLM with different instructions and tool permissions. Separate models are not necessary.

### 9.4 AI provider flexibility

Build a provider-independent architecture supporting:

* Google Gemini.
* OpenRouter.
* OpenAI.
* Anthropic.
* Other compatible APIs.
* Self-hosted open-weight models in the future.

Prioritize available free API tiers during initial development.

Do not assume free API access is unlimited or suitable for production clinical use.

Allow model switching without rewriting the application.

Never expose API keys in frontend code.

### 9.5 Report interpretation and pathology tools

Extend the AI function set with controlled tools for the pathology engine, for example:

* extract_pathology_parameters() — structured extraction from radiology, histopathology and operative reports (section 8.2), validated against a strict schema.
* place_lesion() — create a report-derived lesion only from extracted parameters.
* open_surgical_environment() — open the context-aware environment for a region, specialty or procedure (section 5.4).

Every extracted parameter is shown to the clinician as measured, estimated or missing before it shapes a model. The AI never invents a finding the report does not contain, and generated content requires clinician approval before it is saved to a patient's record.

---

## 10. MEDICAL KNOWLEDGE AND SCIENTIFIC RAG

Build a medical Retrieval-Augmented Generation system.

Use:

* PubMed.
* Open-access medical literature.
* Licensed anatomical references.
* Reviewed surgical educational resources.
* Standardized medical terminology and ontologies.

For important medical explanations, provide relevant references when available.

Clearly distinguish:

* Established anatomical facts.
* Evidence-based educational information.
* Variable surgical techniques.
* Areas of uncertainty.

Never fabricate scientific references.

Use qualified clinical review for surgical content.

---

## 11. ADDITIONAL ADVANCED FEATURES

Prepare the system to support:

* X-ray visualization.
* MRI/CT-style anatomical layers.
* Vascular mapping.
* Nerve pathway exploration.
* Pathology explorer.
* Dental surgery and implant planning.
* Virtual surgical training.
* Normal versus pathological comparisons.
* 3D implant library.
* Interactive anatomical quizzes.
* Saved educational sessions.
* Anatomical relationship mapping.
* Interactive medical demonstrations.
* Pathology generation from reports and imaging (section 8).
* Context-aware surgical environments (section 5.4).
* Macroscopic, microscopic and histological switching (section 8.3).

---

## 12. PATIENT-SPECIFIC PREOPERATIVE PLANNING AND RECONSTRUCTION

Prepare the architecture for a future advanced module.

Features:

* DICOM CT/MRI import.
* Patient-specific 3D reconstruction.
* Bone segmentation.
* Organ segmentation.
* Vascular segmentation.
* Anatomical measurements.
* Virtual implant positioning.
* Fracture visualization.
* 3D comparison.
* Save and review planning sessions.

Potential technologies:

* 3D Slicer.
* Cornerstone3D.
* OHIF.
* DICOM-compatible backend services.

This module must remain separate from generic anatomy visualization until properly validated.

Never represent generic anatomical models as an individual patient’s actual anatomy.

Patient-specific surgical planning requires appropriate validation, clinical oversight and regulatory assessment.

**Merged note (Master Expansion, §9).** Report-derived and imaging-based pathology reconstruction (section 8.4) brings part of this module forward. The cautions above still apply: imaging-based geometry is preserved, report-derived models are labelled as approximate educational reconstructions, and planning features require validation before clinical use.

---

## 13. TECHNICAL ARCHITECTURE

Use a local-first architecture: rendering and ordinary simulation on the device's own GPU and CPU; cloud services only where genuinely needed.

**Merged note (owner direction and Master Expansion, §16).** Rendering and ordinary interactive simulation stay local to the user's device. The desktop app already runs LOGOS on the PC with its own bundled server. The existing plain Three.js engine is kept and extended; React Three Fiber and Drei are not introduced unless a feature genuinely needs them (no rewrite of a working engine). Large anatomical, pathological and histological packs are not bundled into the first install: they are installed per region or specialty on demand, then used offline. Only real, licensed datasets are used; each new dataset records its source and licence, and downloading one needs the owner's approval with file, source and size.

Frontend

* Existing LOGOS React architecture.
* Three.js (the existing engine).
* React Three Fiber and Drei only if a feature genuinely needs them (see the merged note above).
* Existing state-management solution or Zustand where appropriate.

3D assets

* GLB/glTF.
* Blender.
* Existing Z-Anatomy assets.
* Draco compression.
* Meshopt.
* KTX2 texture compression.

Animation

* Three.js AnimationMixer.
* Timeline controller.
* Procedural animations.
* Reusable animation components.

Medical imaging

* Cornerstone3D.
* OHIF.
* 3D Slicer for supporting workflows.

Backend

* Existing LOGOS backend.
* Existing authentication.
* Existing database.
* Existing storage where appropriate.
* Object storage.
* CDN delivery.

AI

* Provider-independent LLM integration.
* Function calling.
* RAG.
* PubMed retrieval.
* Structured output validation.

Performance requirements

* Render through the local device GPU.
* Stream anatomical assets on demand.
* Load only necessary structures.
* Optimize GLB models.
* Compress textures.
* Cache frequently used assets.
* Support desktop, iPad and mobile.
* Support WebGL fallback when WebGPU is unavailable.
* Avoid loading thousands of assets simultaneously.
* Use lazy loading and progressive rendering.

Cloud infrastructure should distribute assets and process AI requests. It should not unnecessarily render every 3D animation remotely.

### 13.1 Complete Anatomical Relationship Graph (Master Expansion, §13)

Every anatomical structure and pathological entity must be connected through a common metadata system.

Each entity should support:

* Unique ID.
* Anatomical name.
* English name.
* Arabic name.
* Latin name where available.
* Parent and child structures.
* Anatomical position.
* Origin and termination.
* Blood supply.
* Venous drainage.
* Innervation.
* Lymphatic drainage.
* Associated organs.
* Adjacent structures.
* Pathological relationships.
* Surgical relevance.
* Source and license.
* Available model assets.

Pathologies should have their own IDs and relationships.

For example, a tumour can be associated with:

* Its organ of origin.
* Its anatomical compartment.
* Adjacent arteries.
* Adjacent veins.
* Nearby nerves.
* Displaced anatomical structures.
* Relevant histological findings.
* Associated surgical procedures.

Use recognized ontologies and anatomical standards wherever possible.

### 13.2 Rendering and Performance (Master Expansion, §16)

Maintain the existing rendering engine wherever possible.

Recommended technologies, subject to compatibility with the current project:

* Three.js / React Three Fiber.
* WebGL / WebGPU.
* GLB / glTF.
* Draco / Meshopt.
* KTX2 textures.
* DICOM / NIfTI.
* 3D Slicer.
* VMTK.
* NEURON.
* Appropriate scientific simulation engines.

Implement:

* Lazy loading.
* Region-based asset loading.
* Level of Detail.
* Frustum culling.
* Geometry optimization.
* Texture compression.
* Progressive rendering.
* Spatial chunking.
* GPU resource management.
* Asset caching.
* On-demand simulation activation.

Keep the rendering and ordinary interactive simulations local to the user’s device whenever possible.

Use cloud processing only for tasks that genuinely need it.

Do not bundle the entire anatomical library into the initial application download.

---

## 14. UX AND WORKFLOW INTEGRATION

The platform must feel like one integrated medical workstation.

When a user selects a procedure:

1. Display its overview.
2. Load the relevant anatomical region.
3. Retrieve the required anatomical structures.
4. Retrieve available instruments.
5. Retrieve procedural stages.
6. Retrieve available animations.
7. Display relevant imaging panels when data exists.
8. Activate the contextual AI assistant.
9. Allow interactive exploration without unnecessary page navigation.

When a procedure or surgical environment opens, also (Master Expansion, §3 and §15):

10. Load the required pathological models.
11. Activate only the physiological animations and simulation modules that the environment needs.
12. Pause or unload irrelevant simulations and release GPU and CPU resources when leaving the environment.

Create elegant loading states, informative empty states and clear content availability indicators.

Support saved sessions so professionals can resume previous educational explorations.

Support Arabic and English with proper RTL behavior.

The interface must remain consistent with the wider LOGOS Clinic design system.

---

## 15. MEDICAL ACCURACY, SAFETY AND GOVERNANCE

The platform must distinguish educational simulation from clinical decision-support software.

Requirements:

* Clinician-reviewed procedural content.
* Scientifically validated anatomical references.
* Clear content provenance.
* Versioned procedures.
* Evidence and reference tracking.
* Role-based access.
* Audit logs.
* Patient privacy.
* Explicit separation of patient and professional modes.

Do not present AI-generated surgical instructions as validated operative guidance.

Do not allow autonomous AI control of real surgical instruments.

Do not imply that generic anatomy represents patient-specific anatomy.

Future clinical planning and decision-support features require appropriate clinical validation and regulatory assessment.

#### Scientific reliability (Master Expansion, §17)

Scientific accuracy is a core requirement.

For every anatomical structure:

* Preserve its source.
* Preserve its anatomical name.
* Validate its spatial relationships.
* Document incomplete coverage.

For every physiological simulation:

* Identify its model.
* Identify its assumptions.
* Distinguish simplified models from validated models.
* Do not fabricate clinical measurements.
* Do not present approximations as patient-specific predictions.

For every generated pathology:

* Preserve the report or imaging information used.
* Identify measured versus estimated dimensions.
* Distinguish image-derived geometry from procedural geometry.
* Do not invent unreported pathological findings.
* Clearly communicate uncertainty.

Use medical textbooks, peer-reviewed literature, recognized anatomical atlases and validated datasets as references.

---

## 16. DEVELOPMENT EXECUTION AND IMPLEMENTATION STRATEGY

Do not begin by rebuilding the entire application.

#### STEP 1 — REPOSITORY INSPECTION

Inspect the existing LOGOS Clinic codebase.

Identify:

* Current anatomy implementation.
* Existing 3D models.
* Existing GLB assets.
* Current rendering engine.
* Frontend architecture.
* Backend and database.
* Authentication.
* Existing design system.
* Performance constraints.
* Existing reusable components.

Understand how the existing anatomy viewer works before modifying it.

#### STEP 2 — ARCHITECTURE ASSESSMENT

Produce an implementation assessment identifying:

* Reusable code.
* Existing functionality.
* Missing components.
* Required database changes.
* Asset management requirements.
* Performance bottlenecks.
* Potential integration conflicts.
* Recommended module boundaries.

Propose a modular architecture before major implementation.

#### STEP 3 — IMPLEMENTATION PHASES

#### PHASE 1: VISUAL WORKSTATION

Create the Surgical Studio interface and design system based on the attached screenshot.

#### PHASE 2: ANATOMICAL ENGINE

Improve the existing 3D anatomy viewer and implement anatomical layers, highlighting, isolation and camera controls.

#### PHASE 3: COMPONENT REGISTRY

Create the anatomical asset registry, instrument registry, animation registry and dynamic procedure manifest architecture.

#### PHASE 4: PROCEDURE CATALOGUE

Build the searchable surgical procedure catalogue and specialty organization.

#### PHASE 5: ANIMATION ENGINE

Build the universal interactive animation and timeline system.

#### PHASE 6: INSTRUMENT LIBRARY

Implement the interactive 3D surgical instrument library.

#### PHASE 7: PATIENT MODE

Implement patient education and interactive surgical explanations.

#### PHASE 8: PROFESSIONAL MODE

Implement professional anatomical exploration and educational surgical approach visualization.

#### PHASE 9: AI INTEGRATION

Integrate LOGOS AI Medical Intelligence and visualization function calling.

#### PHASE 10: MEDICAL RAG

Integrate scientific literature retrieval and PubMed references.

#### PHASE 11: FUTURE MEDICAL IMAGING

Prepare DICOM and patient-specific reconstruction capabilities.

#### STEP 4 — TESTING

After each phase:

* Test existing functionality.
* Test responsive behavior.
* Test desktop, iPad and mobile.
* Test 3D rendering performance.
* Test asset loading.
* Test animations.
* Test AI tool execution.
* Validate medical content.
* Fix regressions.
* Document implemented functionality.

Do not create fake buttons, placeholder functionality presented as complete, fictional medical references or nonexistent animations.

If an advanced capability is not implemented, clearly identify it as planned or unavailable.

#### STEP 5 — EXPANSION PHASES (Master Expansion, §18)

The original phases 1–11 continue. The expansion adds the following phases, which reuse the existing engine, registries and simulator rather than replacing them.

Work directly in the existing LOGOS repository.

#### EXPANSION PHASE 1 — AUDIT EXISTING APPLICATION

Inspect:

* Current 3D engine.
* Existing anatomy assets.
* Existing models and loaders.
* Current animation systems.
* Existing anatomical database.
* Existing surgical interactions.
* Existing simulation components.
* Current pathology implementation.
* Existing UI and navigation.
* Existing storage and backend.

Identify reusable functionality.

Do not rewrite features that already work.

#### EXPANSION PHASE 2 — SHARED FOUNDATIONS

Implement or improve:

* Anatomical registry.
* Asset management.
* Anatomical relationship graph.
* Unified coordinates.
* Context-aware scene controller.
* Shared animation registry.
* Tissue interaction framework.
* Physiological event system.
* Pathology registry.

#### EXPANSION PHASE 3 — CONTEXTUAL ANIMATIONS

Implement region-specific activation and deactivation of:

* Arterial pulsation.
* Venous flow.
* Cardiac movement.
* Respiratory movement.
* Peristalsis.
* Neural conduction.
* Lymphatic drainage.
* Other relevant physiological animations.

#### EXPANSION PHASE 4 — REACTIVE SURGICAL INTERACTIONS

Implement tissue-specific cutting, dissection, bleeding, conduction interruption, obstruction, repair and other interactions.

#### EXPANSION PHASE 5 — PATHOLOGY ENGINE

Implement:

* Pathology catalogue.
* Report interpretation.
* Pathology parameter extraction.
* Morphological model selection.
* Procedural model generation.
* Imaging-based reconstruction.
* Histopathology integration.
* Pathology-anatomy relationships.

#### EXPANSION PHASE 6 — PROCEDURE LIBRARY

Connect pathology and anatomy to procedure-specific environments across all specialties.

#### EXPANSION PHASE 7 — FULL-BODY EXPANSION

Ensure the same architecture supports all body regions.

Do not complete the brain alone and leave other regions without comparable infrastructure.

#### EXPANSION PHASE 8 — TESTING

Test:

* Scene loading.
* Contextual animation activation.
* Animation deactivation.
* Anatomical tracing.
* Tissue cutting.
* Bleeding effects.
* Nerve conduction interruption.
* Organ function changes.
* Pathology generation.
* Report interpretation.
* Lesion positioning.
* Imaging registration.
* Histopathology associations.
* Surgical interventions.
* Performance.
* Memory management.
* Existing functionality.

#### EXPANSION PHASE 9 — DOCUMENTATION

Document:

* Implemented functionality.
* Reused functionality.
* New components.
* Actual anatomical datasets.
* Actual pathology assets.
* Simulation models.
* Model limitations.
* Incomplete datasets.
* External acquisition requirements.
* Licensing.
* Testing results.

Clearly distinguish:

* Fully implemented.
* Partially implemented.
* Educational approximation.
* Awaiting external data.
* Not implemented.

---

## 17. FINAL PRODUCT REQUIREMENTS

The final product should feel like a premium medical imaging and interactive surgical simulation workstation.

A surgeon should be able to:

* Explore anatomy.
* Discover procedures.
* Load relevant anatomical components.
* Inspect surgical instruments.
* Explore established surgical approaches.
* Navigate educational procedural stages.
* Control animations.
* Ask the AI assistant questions.
* Retrieve scientific references.

A patient should be able to understand their proposed surgery through an accessible, interactive and highly animated 3D experience.

A medical student should be able to learn anatomy and procedural concepts through interactive exploration and game-like educational challenges.

The system must be:

* Modular.
* Scalable.
* Visually consistent.
* Scientifically grounded.
* Highly animated.
* Responsive.
* Performant.
* Maintainable.
* Integrated into the existing LOGOS Clinic application.

**PRIORITY ORDER:**

1. Visual quality and user experience.
2. Anatomical accuracy.
3. Functional interactive 3D environment.
4. Reusable component and asset architecture.
5. Scalable surgical procedure catalogue.
6. Animation and simulation capabilities.
7. AI integration and scientific retrieval.
8. Future patient-specific surgical planning.

Do not sacrifice functionality, medical accuracy or maintainability for superficial feature quantity.

The goal is to create a genuinely useful and sophisticated medical visualization platform, not merely a visually impressive demo.

#### Expanded final requirements (Master Expansion, §19)

The final LOGOS Surgical Studio should allow a user to:

1. Open any body region or surgical specialty.
2. Explore its complete available anatomical composition.
3. Activate the appropriate physiological animations automatically.
4. Select and trace individual arteries and veins.
5. Follow nerves from their origins to their destinations.
6. Explore lymphatic drainage.
7. Observe organs and tissues behaving according to their physiological properties.
8. Cut, dissect, compress, clamp and repair anatomical structures.
9. Observe realistic, tissue-specific reactions.
10. Generate pathological models from radiology reports.
11. Integrate histopathological information.
12. Import patient imaging and reconstruct pathological anatomy.
13. Explore thousands of pathological conditions.
14. Interact with pathological models surgically.
15. Observe the consequences of simulated interventions.
16. Switch between macroscopic, microscopic and histological visualization.
17. Expand the library without rewriting the underlying engine.

#### FINAL DIRECTIVE TO CLAUDE

I am not asking for a conceptual proposal, a static anatomical viewer or a collection of decorative animations.

I want actual implementation within the existing LOGOS application.

The central architecture must be shared, expandable, context-aware and scientifically grounded.

The entire human body must receive the same attention as the brain and neurosurgery.

The animations must activate only in the appropriate surgical environments.

The vascular, nervous, lymphatic, muscular and organ systems must have their own anatomical and physiological behaviours.

Cutting, injuring or manipulating an anatomical structure must trigger the appropriate consequences through a shared interaction and simulation system.

Pathologies must be generated from a structured medical library and clinical information, with radiology reports, imaging and histopathology contributing distinct types of information.

The pathology library must be expandable to thousands of conditions, with different sizes, shapes, morphologies, locations, internal structures and anatomical relationships.

Preserve all existing working functionality that does not conflict with these requirements.

Do not rewrite existing features unnecessarily.

Prioritize real anatomical datasets, actual functionality, efficient asset management, scientific accuracy and progressive implementation.

The final vision is a complete interactive human anatomical and surgical digital twin, where anatomy, pathology, surgical intervention and physiological response operate together as one unified environment.

---

## 18. CURRENT IMPLEMENTATION STATUS (Phase 1 audit, 2026-12-16; updated with Expansion Phase 2)

Status terms follow the Master Expansion: **Implemented**, **Partial**, **Educational approximation**, **Awaiting external data**, **Not implemented**. This table describes the `feature/next-tier` branch; the live website is built from `main` and does not have the simulator yet.

### 18.1 Foundations

| Area | Status | What exists |
|---|---|---|
| 3D engine | Implemented | Plain Three.js renderer (`anatomyRenderer.ts`): quality tiers, a lighter copy of every mesh while the view moves, shadows, contact shading, meshopt-compressed GLB. |
| Local operation | Implemented | Desktop app (Tauri) bundles `node.exe` and serves LOGOS on `127.0.0.1`; models are on the PC; rendering uses its GPU. |
| Anatomical assets | Partial | About 4,000 real structures: Z-Anatomy 3,257 (skeletal 277, muscular 683, cardiovascular 676, nervous 583, visceral 118, lymphoid 164, joints 413, regions 256) with 87 HCP1065 white-matter tracts placed in its brain; HuBMAP Human Reference Atlas organs, 673 structures (283 of them the Allen brain), loaded as separate bundles. Sources and licences are recorded in `public/models/anatomy/ATTRIBUTION.txt`. |
| Structure registry | Partial | `zanatomy-index.json`: unique ID, English name, side, layer, system and bounding box per structure. No Arabic or Latin names, parents or children, blood supply, drainage or innervation yet. |
| Relationship graph (§13.1) | Partial | Connections are derived from touching surfaces (`signalCore.ts`) and distance (`nearbyStructures`); the coronary tree and its territories are hand-mapped for the heart (`coronary.ts`). No ontology-based graph yet. |
| Region loading | Partial | Region bundles and region membership rules (`regions.ts`), loaded on demand. No installable region packs yet; everything is bundled. |
| Context-aware scene controller (§5.4) | Partial | `src/lib/studio/environments.ts`: eleven surgical environments, each ICD-10-PCS body system mapped to one, and the animations each environment switches on. Opening an operation opens its environment; closing it restores every material. Nothing animates in general exploration. The panel shows the environment, what runs (with its model and assumptions) and what is not built yet. Region-pack loading and unloading are not part of it yet. |
| Animation registry | Implemented | One shared list of physiological animations, each with its status and a statement of the model it uses (`ANIMATIONS` in `environments.ts`). |

### 18.2 Animations (§7)

| Animation | Status | What exists |
|---|---|---|
| Cardiac cycle | Educational approximation | Illustrative heartbeat with adjustable rate, synchronised with arterial bleeding; arrest on bypass. |
| Arterial and venous flow | Educational approximation | Flow traced over the atlas (arterial away from the heart, venous return), shown as a moving signal. While operating, the arteries of the operative field pulse with the heartbeat (still when the heart is arrested; slowed with the simulation speed) and its veins show steady low-pressure flow (`sim/fieldFlow.ts`). Timing only, not pressure or flow rate. |
| Neural conduction | Educational approximation | Impulse spread from a stimulated nerve along connected nerves. Not a NEURON-type model. |
| Respiration | Educational approximation | Thoracic operations: the lung lobes and pleura swell from each apex and the diaphragm descends at 12 breaths a minute, inspiration a third of each breath (`sim/fieldMotion.ts`). Both lungs move; one-lung ventilation, the chest wall and pressures are not modelled. |
| Peristalsis | Educational approximation | Abdominal operations: the stomach, duodenum and jejunum squeeze slightly and warm in colour once per slow wave at textbook slow-wave rates (3, 12 and 11 a minute), each slightly after the one before. Organ by organ on rigid meshes, not a wave along the wall; colon and oesophagus still. |
| CSF circulation | Educational approximation | Neurosurgery: a glow passes from the choroid plexus through the lateral, third and fourth ventricles in the direction of flow. Direction only; the atlas has no subarachnoid space. |
| Urine flow | Educational approximation | Urology: a glow passes from the kidney through the renal pelvis, ureter and bladder to the urethra. Direction only. |
| Biliary and pancreatic drainage | Educational approximation | Abdominal operations: a glow passes from the liver and gallbladder down the bile duct, with the pancreatic duct beside it. Direction only; the atlas has no separate hepatic or cystic ducts. |
| Lymph | Not implemented | The atlas has lymph nodes but no lymph vessels or thoracic duct; a drainage path would have to be invented. Needs a licensed lymphatic vessel model. |
| Musculoskeletal motion | Not implemented | The atlas has no rig; joint motion needs one. |
| Universal animation controls | Partial | The simulator has play, pause, step forward and back, restart stage, undo, speed and patient, learner and clinician views. The staged scenario player has its own controls. |

### 18.3 Surgical simulation (§5)

| Capability | Status | What exists |
|---|---|---|
| Composed procedures | Implemented (draft content) | Any composable ICD-10-PCS code becomes an interactive plan: access route, stages, instrument tray, teaching text per stage, links to the reviewed LOGOS records. |
| Cutting and incision | Implemented | Incision window cut through the model in a shader, retraction, saw for bone, ports and see-through wall for laparoscopy, off-view vascular access. |
| Soft-tissue physics at the wound (advanced physics brief, vertical prototype) | Educational approximation | `src/lib/studio/physics/`: an XPBD solver (small-step, 4 substeps at a fixed 1/60 s, sleeps when still) on triangle sheets taken from the atlas wall surfaces under an incision (Z-Anatomy skin regions, fascia and muscles; up to 6 layers within 4 cm deep, surgeon-facing side only, resampled to about 0.45 cm). Per-tissue materials (skin, fat, fascia, muscle, tendon, vessels, nerve, organ) with relative stiffness, resting tension along Langer's lines or fibres, creep, yield and tearing strains: relative values, marked estimated, with the qualitative sources cited. The cut divides the mesh along the drawn path (vertex splitting) and the loose tissue joining layers across it; the wound gapes from the resting tension; retractor blades take each layer by its own cut edge and ease off when tissue nears tearing; hands and forceps grip with limited speed and slip under strain; tissue tears only under sustained overload; layers part along their planes; closure ties the cut edges back together gradually. On the real atlas wall a right upper abdominal incision, retraction and closure run without tears (`tests/studio-tissue-atlas.test.ts`). Limits: no FEM or SOFA, no volume (layers are surfaces, thickness drawn at the cut), no articulated hand, the wound's tissue solved in a worker (the organs on the page, about 4 ms per tick), Langer's lines taken as transverse over the trunk, values not validated. |
| Arterial and venous injury | Educational approximation | Bleeding from the injured vessel at the injury point: arterial spurts with the heartbeat, venous flow, tissue ooze, pooling. Illustrative rates. Every divided artery or vein is recorded; what lies beyond it (the arteries flow from the heart reaches only through it, or the veins that drain only through it) is traced over the atlas and tinted, its arteries stop pulsing, and the panel lists them with the model's limits (no collateral circulation in the atlas). Tissue perfusion and ischaemia of organs are not modelled. |
| Nerve injury | Partial | Cutting a nerve is recorded as an error, and its branches away from the brain and spinal cord are traced, tinted grey and listed as no longer conducting (`sim/consequences.ts`). Affected muscles and skin territories are not shown: the atlas has no innervation map yet. The assistant is told which structures were divided by mistake. |
| Physiological event system | Partial | Divided vessels and nerves are recorded in the simulation state (undo included) and their consequences follow from the shared trace. Organ-specific injury, lymphatic injury and repair recovery are not yet events. |
| Organ-specific injury (liver, lung, bowel, kidney, heart) | Partial (liver, gallbladder, stomach, jejunum, transverse and sigmoid colon, omentum, spleen, both kidneys, pancreas, both lungs, heart, duodenum, ascending and descending colon, appendix, bladder, both adrenals, thyroid) | The liver and gallbladder are soft bodies once touched through an open wound (`organBody.ts`, shape matching on points about 1.2 cm apart from their atlas surfaces): a retractor, forceps or hand lifts and bends them where held, they are held where they touch the diaphragm and inferior vena cava in the atlas (the ligaments themselves are not modelled), the gallbladder is joined to the liver where it lies, a grip stops when an organ is drawn to the limit of its attachments, and they settle back exactly when let go. The jejunum (the atlas's single small-bowel structure) and the greater omentum are soft bodies too: the bowel is sampled and grouped along its own wall so one loop lifts apart from the loop lying against it, it is held all along by its mesentery (not in the atlas: each part may move an estimated 8 cm before it holds) and fixed at the duodenum, and parts not held settle back where they lay (standing in for weight, which the solver does not have); the omentum is held at the stomach and transverse colon and is turned up by its free edge to expose the bowel. Each group is built when first touched (about 0.1–0.2 s). Handling can now harm them (2026-12-17): each part's stretch away from its own centre is measured as it is solved (bending and folding do not count); held over an organ's damage strain for 0.3 s a part is bruised, over its tear strain it tears and stops holding its shape, and traction held at the limit of the attachments for 1.5 s tears the attachment where it is drawn hardest (about 1.5 cm of it lets go; the rest still holds). A torn liver, omentum or attachment oozes at the tear until diathermy or a suture stops it; a torn gallbladder leaks bile and a torn loop spills bowel content (logged as warnings; no leak is drawn). The panel warns when an organ is stretched hard and lists the harm; undo restores it. The thresholds are values of this solver, set from stretch measured on the atlas organs so that the handling the simulator expects (liver retracted 3–4 cm, gallbladder grasped 2–3 cm, a loop lifted 4 cm, the omentum turned up) does no harm and dragging an organ to the limit of its attachments does; they are not measured tissue strengths. The omentum settles back only once let go, so turning up its edge lifts the apron instead of stretching it. A tear is not cut into the surface, and a torn organ still returns to its shape when the part is let go. The stomach (fixed at the oesophagus and duodenum), the transverse colon (fixed at its flexures, held along its mesocolon up to an estimated 6 cm) and the sigmoid colon (fixed at the descending colon, held along its mesocolon, which the atlas lacks) are soft bodies too (2026-12-17); the greater omentum is now joined to the soft stomach and transverse colon and moves with them (held where it touches them in the atlas when they are not simulated). A torn stomach spills stomach content. The ascending and descending colon stay rigid: they are bound to the posterior wall. Estimated relative values (`ORGAN_BODIES`). No organ–organ collision; the kidneys, spleen, pancreas and other organs stay rigid. |
| Repair | Partial | Clip, ligate, coagulate, suture and close stop bleeding and complete stages. Nerve repair, anastomosis and functional recovery are not modelled. |
| Undo, demonstration, sections | Implemented | Undo restores the session and the 3D scene; demonstrations perform each stage on the model; live axial, coronal and sagittal sections in the operating workstation. |

### 18.4 Pathology (§8)

| Capability | Status | What exists |
|---|---|---|
| Pathology registry | Partial | `src/lib/studio/pathology/registry.ts`: eight categories, 72 starting conditions across ten specialties (bilingual, with environment, model kind and usual organs), and a lesion-parameter schema in which every value is measured (with its source), estimated (with its basis) or missing. Not yet connected to report reading or 3D generation. |
| Report reading | Partial | A case report (PDF or text) is read by the AI into a structured case limited to what the report says (`caseExtraction.ts`) and matched to atlas structures by name (`caseMapping.ts`). |
| Lesion placement and morphology | Educational approximation | An illustrative lesion can be placed inside an organ mesh (`lesionPlacement.ts`); one staged scenario exists (liver lesion). Lesions are not yet shaped from reported dimensions, margins or components. |
| Histopathology, microscopic levels | Awaiting external data | Needs licensed histology images or validated reconstructions. |
| Imaging-based reconstruction | Partial | DICOM loads into an MPR viewer with three planes beside the model; segmentation (e.g. TotalSegmentator, 3D Slicer) and registration are not integrated. |

### 18.5 What cannot be met by implementation alone

* **Structure counts.** No open, commercially usable dataset provides tens or hundreds of thousands of named 3D structures. Coverage grows by adding real licensed atlases region by region (for the brain: cytoarchitectonic and parcellation atlases), each needing a licence check and the owner's approval to download. Structures are never generated to raise a count.
* **HuBMAP v2.0 male united model, downloaded and integrated 2026-12-16 (owner approved):** 217 structures not in the existing organ files, in four new bundles: `hra-vasculature` (106 named arteries and veins: aorta and arch branches, coeliac and hepatic, mesenteric and colic, renal, iliac, rectal and eye vessels), `hra-skeleton` (75: every vertebra C1–L5, sacrum, coccyx, hyoid, pelvic bones compact and spongy, knee ligaments, left knee), `hra-biliary` (9: gallbladder, cystic, hepatic and common bile ducts, pancreatic ducts, ampulla) and `hra-head-muscles` (27: extraocular and laryngeal muscles, optic nerves and their dura). About 1.05 million triangles kept at full detail, in their atlas positions. HRA total now 890 structures in 22 bundles.
* **Zenodo multiscale human cerebrovasculature (Ii et al. 2020, record 3707179, CC BY 4.0), downloaded and integrated 2026-12-16 (owner approved; `ActualBrain.zip` 525,508,133 bytes, md5 checked):** a new organ model `brain-vessels` with one individual's major cerebral arteries (7 parts, by the dataset's own unnamed group number) and veins (1 network), traced from imaging, as tubes from the given radii, with the same brain's surface (562,252 triangles), 9 structures in all, about 14 MB. The vessels carry no anatomical names in the data, so none are given. The archive's larger part is a mathematically generated vessel tree (the "mathematical model"); it is generated, not anatomy, and was left out, so this dataset does not add thousands of structures. `SimplifiedBrain.zip` was not downloaded. Julich-Brain cytoarchitectonic maps (about 150–250 named areas) need their licence confirmed on EBRAINS first.
* **Microscopic anatomy and histology** need licensed image sets or validated reconstructions.
* **Physiological consequences** (perfusion, ischaemia, organ function) are educational models whose assumptions must be stated; they are not predictions for a patient.

### 18.6 Recommended order for the expansion

1. Shared foundations: the context-aware environment controller, the animation registry, the pathology registry and the first physiological events (divided vessels and nerves and what lies beyond them) are in place (2026-12-16).
2. Contextual animations for every region with the same controller: respiration, peristalsis, CSF, urine and bile are in place (2026-12-16); lymph waits for a licensed lymphatic vessel model.
3. Soft-tissue physics beyond the wall prototype: tissue torn by traction now oozes at the tear until diathermy or a suture stops it, counted in the blood loss (2026-12-17); each frame of moving tissue now costs about a third less (wound edges reused until the surface changes, normals computed from the solver directly: 15.6 to 10.1 ms per tick on the atlas wall in Node). Continuous animation (pulse, breathing, heartbeat) now draws at a resolution the frame time allows, and a retractor that meets resistance stops there instead of reopening, so a held wound comes to rest and stops costing solver time (browser, 1600×950: idle operation 14.7 to 54 fps, held open 3.3 to 26.6 fps). The tissue is now built and solved in a worker where one can start (tissueCore, tissueHost, tissue.worker), with the same code on the page as the fallback: the first incision no longer freezes the page (5.1 s on the dev server), and undo points are kept in the worker under a token; on the dev server the tissue takes about 7 s to appear after the first incision (1 s to start the worker, about 5 s to build). The liver and gallbladder are now soft bodies handled through the wound (2026-12-17; on the atlas in Node the retracted inferior edge lifts 2.6 cm while the attached dome stays put, about 4 ms per tick; in the browser 30 fps while the wound and the liver are both held). Loops of the jejunum and the greater omentum followed (2026-12-17; in Node a lifted loop rises 3.9 cm while the loop 0.8 cm from it, 33 cm along the bowel, stays put, a 40 cm pull stops at 11 cm, and lifting the omentum's edge leaves the bowel first in line from the front; in the browser, dragging a loop through an opened wound costs no more than the view at rest, at a 16.9 ms median). The simulated open excision of the jejunum (0DBA0ZZ) places its incision above the bowel in the atlas, so it was reached through a further cut; where each procedure's incision falls is still to check. Organ injury and tearing followed (2026-12-17; in Node the liver dragged 30 cm and held is bruised, torn and loses part of its attachment, the jejunum pulled 40 cm tears its wall and mesentery, while the ordinary handling of the earlier checks reports no harm; in the browser, the liver pulled hard through the wound in 0FT40ZZ was bruised and torn, the ooze warning logged, and undo cleared it). The stomach, transverse colon and sigmoid colon followed (2026-12-17; in Node a 5 cm lift of the transverse colon brings the omentum hanging from it, and ordinary handling of all three reports no harm while a 35 cm pull tears the colon wall and mesocolon; in the browser, 0DTL0ZZ: the atlas's surface regions (epigastric, umbilical), drawn over the skin, had taken every touch meant for the wound; a touch now passes through them and they are no longer taken for a layer of the wound tissue, and the stomach reached through the held wound, pulled hard and held, was bruised and torn with stomach content logged as spilling). The spleen and each kidney are now soft organs too, held at their hilum (the spleen also at the diaphragm, each kidney on the psoas and quadratus lumborum, the atlas's two kidneys told apart by side); their capsule bruises and tears and their hilum gives way under force, bleeding, with limits set from measured stretch (handled gently: spleen 0.46, kidneys 0.27–0.29; forced: 0.88–1.06) and the spleen's hilum giving way after a shorter hold. The pancreas (held in the curve of the duodenum and on the superior mesenteric, splenic and portal vessels; a tear leaks pancreatic juice) and each lung (built from its lobes, held at its hilum; a surface tear leaks air) are soft organs too; gentle handling stays far below their limits (pancreas 0.20, lungs 0.09–0.13). A lung pulled at its edge stretches before its hilum takes the load, so its surface tears first. While breathing and gut motion are shown, the structures of an organ being handled stay at rest, since the organ takes its shape from where its meshes lie. Checked in the browser on 0BTC0ZZ, which also showed that the right upper lobe operation was set on the left lobe (fixed: the side is read from the name where the atlas has none): the right lung, pulled hard, was bruised and its surface torn, with the air leak logged. The heart is a soft organ too: its four chambers, with the valves, papillary muscles and coronary vessels moving with them, held at the great vessels; a gentle lift of the apex stays far below its limits (0.07–0.12) and a forceful pull tears a chamber. A torn heart bleeds as a cut into it already did: with the beat, at a flow set by the chamber's size, held only by a clip or suture, not diathermy (the heartbeat animation is off during operations, so the chambers are not moved by it). Checked in the browser on 02100Z9: through the sternotomy and opened pericardium the heart, lifted gently, came to no harm, and pulled hard was bruised and torn, logged as an error, listed as a pulsing arterial bleed and adding to blood loss. The duodenum, ascending and descending colon (fixed behind the peritoneum), the appendix (joined to the ascending colon, as the atlas has no caecum, and tethered by its mesentery), the bladder (held at its neck, by the ureters and behind the pubic symphysis; a tear leaks urine), each adrenal and the thyroid are soft organs too: handled gently each comes to no harm, and pulled hard each is bruised and torn from its bed (the colon and thyroid from their attachments before their wall gives). The atlas is male: it has no uterus, ovaries, caecum, ileum or rectum to add. Two faults found in the browser, both in the incision and wound rather than the organs: in 0TTB0ZZ (bladder) the demonstrated incision finds the body wall at only 2 of its 11 points (every ray below the navel meets the penis, prostate, bladder, sigmoid colon and sacrum, no wall), so the step never completes and the bladder cannot be reached; in 0DTJ0ZZ (appendix), after the incision and retractors, every touch inside the opening is taken by the simulated wound tissue, even with its edges held apart, so the organs below cannot be reached by hand. Fault 1 fixed (2026-12-17): the pelvis region lacked the front abdominal wall and the skin and fascia layers, so the bladder incision (0TTB0ZZ) found no wall; it now opens and the bladder is reached. Fault 2 traced: an incision split only vertices within 0.22 cm of its line, leaving the layers joined across it (fixed: every vertex whose triangles lie on both sides is split); the wound still does not open, because one edge near tearing anywhere stops every retractor (tightAt 0.6), and the back plate of the investing fascia, 4 cm deep, stays closed; with the stop removed the layers open 4–5 cm but 20 edges tear, so the retractor rule and the patch size (border pinned 4.5 cm from the line for a 5 cm opening) need rework. Still to do: that retractor rework first, then tears cut into the organ surface, named vessels running in the wound, a hand model for blunt dissection, and the large-scale loading of the advanced physics brief (streaming, memory budget, level of detail per structure).
4. Reactive tissue engine: tissue-specific responses (nerve conduction interruption with affected territories, organ-specific injury), driven by the relationship graph.
5. Pathology engine: registry, parameterised morphology from report measurements, report-to-lesion with measured versus estimated parameters, then imaging-based reconstruction.
6. Anatomy coverage: integrate the 673 HuBMAP structures already on the PC into operations, then add licensed atlases region by region with the owner's approval.
