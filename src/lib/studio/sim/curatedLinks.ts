// Which hand-written LOGOS procedure records (src/lib/studio/procedures) describe an
// ICD-10-PCS code, matched on the CMS title. The record brings what the generated outline
// lacks: reviewed text, patient explanation, complications, recovery and references.
// Dental implant placement has no ICD-10-PCS code (dental procedures use dental coding),
// so it links to none.

const LINKS: Array<{ id: string; title: RegExp }> = [
  { id: 'laparoscopic-cholecystectomy', title: /^Resection of Gallbladder, Percutaneous Endoscopic Approach/ },
  { id: 'appendectomy', title: /^Resection of Appendix, (Open|Percutaneous Endoscopic) Approach/ },
  { id: 'inguinal-hernia-repair', title: /^(Repair|Supplement) (Right|Left|Bilateral) Inguinal Region.*, (Open|Percutaneous Endoscopic) Approach$/ },
  { id: 'total-knee-replacement', title: /^Replacement of (Right|Left) Knee Joint with .*Synthetic Substitute/ },
  { id: 'total-hip-replacement', title: /^Replacement of (Right|Left) Hip Joint with .*Synthetic Substitute/ },
  { id: 'tooth-extraction', title: /^Extraction of (Upper|Lower) Tooth/ },
  { id: 'cataract-surgery', title: /^(Extraction of (Right|Left) Lens|Replacement of (Right|Left) Lens with Synthetic Substitute, Percutaneous Approach$)/ },
];

/** The LOGOS record id for a catalogue code's title, if one describes it. */
export function curatedRecordFor(title: string): string | null {
  return LINKS.find((l) => l.title.test(title))?.id ?? null;
}

export const CURATED_LINK_IDS = LINKS.map((l) => l.id);
