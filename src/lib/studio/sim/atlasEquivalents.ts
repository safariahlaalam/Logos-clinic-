// Catalogue body parts (ICD-10-PCS wording) that the atlas names differently or splits into
// several structures: standard synonyms (innominate artery = brachiocephalic trunk) and the
// structures a grouped body part is made of (tarsal = the tarsal bones). Only atlas names are
// listed; a name ending in * means every atlas structure whose name starts with it. Names the
// atlas does not have are simply not found, so nothing here invents a structure.

export const ATLAS_EQUIVALENTS: Record<string, string[]> = {
  // Heart and great vessels
  'heart': ['Left ventricle', 'Right ventricle', 'Left atrium', 'Right atrium'],
  'coronary artery': ['Left coronary artery', 'Right coronary artery', 'Anterior interventricular artery', 'Circumflex branch of left coronary artery'],
  'mitral valve': ['Anterior leaflet of left atrioventricular valve', 'Posterior leaflet of left atrioventricular valve'],
  'tricuspid valve': ['Anterior leaflet of right atrioventricular valve', 'Inferior leaflet of right atrioventricular valve', 'Septal leaflet of right atrioventricular valve'],
  'pulmonary valve': ['Anterior semilunar leaflet of pulmonary valve', 'Left semilunar leaflet of pulmonary valve', 'Right semilunar leaflet of pulmonary valve'],
  'great vessel': ['Ascending aorta', 'Aortic arch', 'Pulmonary trunk', 'Superior vena cava'],
  'innominate artery': ['Brachiocephalic trunk'],
  'innominate vein': ['Right brachiocephalic vein', 'Left brachiocephalic vein'],
  'celiac artery': ['Coeliac trunk'],
  'hemiazygos vein': ['Hemi-azygos vein', 'Accessory hemi-azygos vein'],
  // Nervous system
  'brain': ['Thalamus', 'Hypothalamus', 'Midbrain', 'Pons', 'Medulla oblongata', 'Caudate nucleus', 'Putamen', 'Hippocampus'],
  'cerebral ventricle': ['Lateral ventricle', 'Third ventricle', 'Fourth ventricle'],
  'acoustic nerve': ['Vestibulocochlear nerve (VIII)'],
  'peroneal nerve': ['Common fibular nerve'],
  // Respiratory, mouth and throat
  'lung': ['Superior lobe of left lung', 'Inferior lobe of left lung', 'Superior lobe of right lung', 'Middle lobe of right lung', 'Inferior lobe of right lung'],
  'lungs': ['Superior lobe of left lung', 'Inferior lobe of left lung', 'Superior lobe of right lung', 'Middle lobe of right lung', 'Inferior lobe of right lung'],
  'upper lung lobe': ['Superior lobe of left lung', 'Superior lobe of right lung'],
  'middle lung lobe': ['Middle lobe of right lung'],
  'lower lung lobe': ['Inferior lobe of left lung', 'Inferior lobe of right lung'],
  'tracheobronchial tree': ['Trachea', 'Right main bronchus', 'Left main bronchus'],
  'carina': ['Trachea'],
  'pharynx': ['Nasopharynx', 'Oropharynx', 'Laryngopharynx'],
  'larynx': ['Epiglottis', 'Thyroid cartilage'],
  'upper tooth': ['Upper medial incisor', 'Upper lateral incisor', 'Upper first molar tooth', 'Upper second molar tooth'],
  'lower tooth': ['Lower medial incisor', 'Lower lateral incisor', 'Lower first molar tooth', 'Lower second molar tooth'],
  'nasal turbinate': ['Inferior nasal concha bone'],
  'nasal septum': ['Nasal septal cartilage'],
  'frontal sinus': ['Sinus of frontal bone'],
  'sphenoid sinus': ['Sinus of sphenoid bone'],
  'ethmoid sinus': ['Ethmoid bone'],
  'eye': ['Anterior segment of eyeball', 'Posterior segment of eyeball', 'Lens', 'Cornea'],
  'upper eyelid': ['Superior tarsus'],
  'lower eyelid': ['Inferior tarsus'],
  'external ear': ['Concha of auricle', 'Lobule of auricle'],
  // Digestive
  'esophagus': ['Oesophagus'],
  'esophagogastric junction': ['Oesophagus', 'Stomach'],
  'large intestine': ['Ascending colon', 'Transverse colon', 'Descending colon', 'Sigmoid colon'],
  'appendix': ['Vermiform appendix'],
  'omentum': ['Greater omentum', 'Lesser omentum'],
  'hepatobiliary duct': ['Bile duct'],
  'common bile duct': ['Bile duct'],
  // Urinary and reproductive
  'kidney pelvis': ['Renal pelvis'],
  'vas deferens': ['Ductus deferens'],
  'prostate and seminal vesicles': ['Prostate', 'Seminal gland'],
  'seminal vesicle': ['Seminal gland'],
  'penis': ['Corpus cavernosum of penis', 'Corpus spongiosum of penis'],
  'epididymis and spermatic cord': ['Epididymis', 'Ductus deferens'],
  'adrenal gland': ['Suprarenal gland'],
  // Bones and joints
  'skull': ['Frontal bone', 'Parietal bone', 'Temporal bone', 'Occipital bone', 'Sphenoid bone', 'Ethmoid bone'],
  'facial bone': ['Maxilla', 'Mandible', 'Zygomatic bone', 'Nasal bone'],
  'upper jaw': ['Maxilla'],
  'lower jaw': ['Mandible'],
  'sternum': ['Manubrium of sternum', 'Body of sternum'],
  'humeral shaft': ['Humerus'],
  'humeral head': ['Humerus'],
  'femoral shaft': ['Femur'],
  'upper femur': ['Femur'],
  'lower femur': ['Femur'],
  'pelvic bone': ['Hip bone'],
  'acetabulum': ['Hip bone', 'Acetabular labrum'],
  'glenoid cavity': ['Scapula', 'Glenoid labrum'],
  'carpal': ['Scaphoid bone', 'Lunate bone', 'Triquetrum bone', 'Pisiform bone', 'Trapezium bone', 'Trapezoid bone', 'Capitate bone', 'Hamate bone'],
  'metacarpal': ['First metacarpal bone', 'Second metacarpal bone', 'Third metacarpal bone', 'Fourth metacarpal bone', 'Fifth metacarpal bone'],
  'thumb phalanx': ['Proximal phalanx of first finger of hand', 'Distal phalanx of first finger of hand'],
  'finger phalanx': ['Proximal phalanx of second finger of hand', 'Proximal phalanx of third finger of hand', 'Proximal phalanx of fourth finger of hand', 'Proximal phalanx of fifth finger of hand'],
  'tarsal': ['Talus', 'Calcaneus', 'Navicular bone', 'Cuboid bone', 'Medial cuneiform bone', 'Intermediate cuneiform bone', 'Lateral cuneiform bone'],
  'metatarsal': ['First metatarsal bone', 'Second metatarsal bone', 'Third metatarsal bone', 'Fourth metatarsal bone', 'Fifth metatarsal bone'],
  'toe phalanx': ['Proximal phalanx of first finger of foot', 'Proximal phalanx of second finger of foot', 'Proximal phalanx of third finger of foot'],
  'cervical vertebra': ['Atlas (C1)', 'Axis (C2)', 'Vertebra C*'],
  'thoracic vertebra': ['Vertebra T*'],
  'lumbar vertebra': ['Vertebra L*'],
  'cervical vertebral joint': ['Vertebra C*'],
  'cervicothoracic vertebral joint': ['Vertebra C7', 'Vertebra T1'],
  'thoracic vertebral joint': ['Vertebra T*'],
  'thoracolumbar vertebral joint': ['Vertebra T12', 'Vertebra L1'],
  'lumbar vertebral joint': ['Vertebra L*'],
  'lumbosacral joint': ['Vertebra L5', 'Sacrum'],
  'occipital-cervical joint': ['Occipital bone', 'Atlas (C1)'],
  'sacrococcygeal joint': ['Sacrum', 'Coccyx'],
  'coccygeal joint': ['Coccyx'],
  'sacroiliac joint': ['Sacrum', 'Hip bone'],
  'cervical vertebral disc': ['Intervertebral disc C*'],
  'cervicothoracic vertebral disc': ['Intervertebral disc C7-T1'],
  'thoracic vertebral disc': ['Intervertebral disc T*'],
  'thoracolumbar vertebral disc': ['Intervertebral disc T12-L1'],
  'lumbar vertebral disc': ['Intervertebral disc L*'],
  'lumbosacral disc': ['Intervertebral disc L5-S1'],
  'shoulder joint': ['Articular capsule of glenohumeral joint'],
  'hip joint': ['Articular capsule of hip joint'],
  'knee joint': ['Articular capsule of knee joint'],
  'elbow joint': ['Articular capsule of elbow joint'],
  'ankle joint': ['Talus', 'Tibia', 'Fibula'],
  'tarsal joint': ['Talus', 'Calcaneus', 'Navicular bone', 'Cuboid bone'],
};

/** Atlas names for a body part, matched against the names the atlas really has. */
export function equivalentNames(head: string, atlasNames: Iterable<string>): string[] {
  const want = ATLAS_EQUIVALENTS[head.toLowerCase()];
  if (!want) return [];
  const all = [...atlasNames];
  const have = new Set(all);
  const out = new Set<string>();
  for (const w of want) {
    if (w.endsWith('*')) {
      const p = w.slice(0, -1);
      for (const n of all) if (n.startsWith(p)) out.add(n);
    } else if (have.has(w)) out.add(w);
  }
  return [...out];
}
