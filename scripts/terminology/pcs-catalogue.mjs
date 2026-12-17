#!/usr/bin/env node
// Builds the studio's procedure catalogue from the ICD-10-PCS release.
//
//   node scripts/terminology/pcs-catalogue.mjs <icd10pcs_order_YYYY.txt> <icd10pcs_tables_YYYY.xml>
//
// Both files come from the CMS ICD-10 page (https://www.cms.gov/medicare/coding-billing/icd-10-codes):
// the "Order File (Long and Abbreviated Titles)" and the "Code Tables and Index" ZIPs.
// The NLM UMLS lists ICD-10-PCS with restriction level 0.
//
// Output: public/terminology/procedures-icd10pcs.json
//   { version, source, bodyParts: [label, axisTitle, side, atlasNames[]][], codes: "code\ttitle\tbodyPart\n..." }
// A body part links to atlas structures only when an atlas name matches it exactly
// (after side words are taken off); nothing is linked by guesswork.
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const [orderPath, tablesPath] = process.argv.slice(2);
if (!orderPath || !tablesPath) {
  console.error('Usage: node scripts/terminology/pcs-catalogue.mjs <icd10pcs_order_YYYY.txt> <icd10pcs_tables_YYYY.xml>');
  process.exit(1);
}
const root = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const atlas = JSON.parse(readFileSync(join(root, 'public/models/anatomy/zanatomy-index.json'), 'utf8')).structures;
const atlasByLower = new Map();
for (const s of atlas) if (!atlasByLower.has(s[1].toLowerCase())) atlasByLower.set(s[1].toLowerCase(), s[1]);
// Atlas names may carry a numeral, as in "Facial nerve (VII)"; match them without it too.
for (const s of atlas) {
  const bare = s[1].replace(/\s*\([^)]*\)\s*$/, '').toLowerCase();
  if (bare !== s[1].toLowerCase() && !atlasByLower.has(bare)) atlasByLower.set(bare, s[1]);
}
/** Older terms with the Terminologia Anatomica name the atlas uses. */
const SYNONYMS = [[/\bperoneal\b/gi, 'fibular']];

const decode = (s) => s.replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'");

// ---- Tables: which label each code's 4th character names, per table ----
const xml = readFileSync(tablesPath, 'utf8');
const version = (xml.match(/<version>([^<]+)<\/version>/) ?? [])[1] ?? '';
const axisRe = /<axis pos="(\d)"[^>]*>\s*<title>([^<]+)<\/title>([\s\S]*?)<\/axis>/g;
const labelRe = /<label code="([^"]+)">([^<]*)<\/label>/g;
/** table key (first three characters) -> { title, labels: Map(code -> label) } */
const fourth = new Map();
for (const t of xml.split('<pcsTable>').slice(1)) {
  const head = {};
  const rows = t.split('<pcsRow');
  for (const m of rows[0].matchAll(axisRe)) head[m[1]] = [...m[3].matchAll(labelRe)][0]?.[1];
  const key = `${head[1]}${head[2]}${head[3]}`;
  const entry = fourth.get(key) ?? { title: '', labels: new Map() };
  for (const row of rows.slice(1))
    for (const m of row.matchAll(axisRe)) {
      if (m[1] !== '4') continue;
      entry.title = m[2];
      for (const l of m[3].matchAll(labelRe)) entry.labels.set(l[1], decode(l[2]));
    }
  fourth.set(key, entry);
}

// ---- Body parts and their atlas matches ----
const SIDE = /^(right|left|bilateral)\s+|,\s*(right|left|bilateral)$|\s+(right|left|bilateral)$/i;
function atlasMatches(label) {
  let side = '';
  let base = label.trim();
  const s = base.match(SIDE);
  if (s) {
    side = (s[1] ?? s[2] ?? s[3]).toLowerCase();
    base = base.replace(SIDE, '').trim();
  }
  const tries = new Set([base]);
  // The atlas puts the side into some names: "Atrium, Right" -> "Right atrium".
  if (side && side !== 'bilateral') tries.add(`${side} ${base}`);
  // "Liver, Right Lobe" -> "Right Lobe of Liver" or "Right Lobe Liver"
  const comma = base.match(/^([^,]+),\s*(.+)$/);
  if (comma) {
    tries.add(`${comma[2]} of ${comma[1]}`);
    tries.add(`${comma[2]} ${comma[1]}`);
  }
  for (const x of [...tries]) for (const [re, to] of SYNONYMS) if (re.test(x)) tries.add(x.replace(re, to));
  for (const x of [...tries]) {
    if (/s$/i.test(x)) tries.add(x.replace(/s$/i, ''));
    else tries.add(`${x}s`);
  }
  const names = [];
  for (const x of tries) {
    const hit = atlasByLower.get(x.toLowerCase());
    if (hit && !names.includes(hit)) names.push(hit);
  }
  return { side, names };
}

const bodyParts = [];
const bodyPartIndex = new Map();
function bodyPartOf(code) {
  const t = fourth.get(code.slice(0, 3));
  const label = t?.labels.get(code[3]);
  if (!t || !label) return -1;
  const key = `${t.title}|${label}`;
  let i = bodyPartIndex.get(key);
  if (i === undefined) {
    const { side, names } = atlasMatches(label);
    i = bodyParts.length;
    bodyParts.push([label, t.title, side, names]);
    bodyPartIndex.set(key, i);
  }
  return i;
}

// ---- Codes: the billable seven-character codes with their long titles ----
const lines = [];
for (const line of readFileSync(orderPath, 'utf8').split(/\r?\n/)) {
  if (line[14] !== '1') continue;
  const code = line.slice(6, 13).trim();
  const title = line.slice(77).trim();
  if (code.length !== 7 || !title) continue;
  lines.push(`${code}\t${title}\t${bodyPartOf(code)}`);
}

const out = {
  version,
  source: 'ICD-10-PCS, Centers for Medicare & Medicaid Services (cms.gov)',
  bodyParts,
  codes: lines.join('\n'),
};
const outPath = join(root, 'public/terminology/procedures-icd10pcs.json');
writeFileSync(outPath, JSON.stringify(out));
const linked = bodyParts.filter((b) => b[3].length).length;
const linkedCodes = lines.filter((l) => {
  const i = Number(l.split('\t')[2]);
  return i >= 0 && bodyParts[i][3].length;
}).length;
console.log(`ICD-10-PCS ${version}: ${lines.length} codes, ${bodyParts.length} body parts (${linked} linked to the atlas), ${linkedCodes} codes with 3D anatomy`);
