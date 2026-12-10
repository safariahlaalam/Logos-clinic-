#!/usr/bin/env node
// Builds the offline autotyping libraries in public/terminology/.
//
//   node scripts/terminology/build.mjs <path-to-icd10cm_order_YYYY.txt>
//
// The ICD-10-CM order file is the public-domain CMS release
// (https://www.cms.gov/medicare/coding-billing/icd-10-codes). Without it the
// diagnosis library is skipped and the previous diagnosis.json is kept.
//
// Each output file is { field, version, entries: [text, arabic, badge][] }.
import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { DIAGNOSIS_ARABIC } from './diagnosis-arabic.mjs';
import { buildHistory, buildExamination } from './history-exam.mjs';
import {
  buildLabs, buildRadiology, buildHistopathology, buildProcedures,
  buildReferralSpecialties, buildReferralReasons, buildReports,
} from './orders.mjs';
import { buildMedications } from './medications.mjs';
import { extendLabs, extendRadiology, extendHistopathology, extendProcedures } from './orders-extended.mjs';
import { dedupe } from './history-exam.mjs';
import {
  extendHistory, extendExamination, extendMedications, moreLabs, moreProcedures,
  extendReferralReasons, extendReports, buildDosage, buildFrequency, buildRoute, buildDuration,
} from './expansion.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const outDir = join(root, 'public', 'terminology');
mkdirSync(outDir, { recursive: true });

const version = new Date().toISOString().slice(0, 10);

function arabicFor(code) {
  // exact, then nearest ancestor (E1165 → E116 → E11)
  for (let len = code.length; len >= 3; len--) {
    const ar = DIAGNOSIS_ARABIC[code.slice(0, len)];
    if (ar) return { ar, exact: len === code.length };
  }
  return null;
}

function buildDiagnoses(orderFile) {
  const lines = readFileSync(orderFile, 'utf8').split(/\r?\n/);
  const out = [];
  for (const line of lines) {
    if (line.length < 20) continue;
    const code = line.slice(6, 13).trim();
    const billable = line[14] === '1';
    const long = line.slice(77).trim() || line.slice(16, 76).trim();
    if (!code) continue;
    if (code.length === 7) {
      // 7th-character extensions: keep the initial encounter / single fetus only.
      const ext = code[6];
      if (!['A', 'B', '0'].includes(ext)) continue;
    }
    if (!billable && code.length !== 3) continue;
    const dotted = code.length > 3 ? `${code.slice(0, 3)}.${code.slice(3)}` : code;
    const ar = arabicFor(code);
    out.push([long, ar ? ar.ar : '', dotted]);
  }
  return out;
}

// Base list first (keeps its order and wording), then the extended entries, duplicates dropped.
function withExtra(base, extend) {
  return dedupe([...base, ...extend(base)]);
}

const libraries = {
  hx: withExtra(buildHistory(), extendHistory),
  examination: withExtra(buildExamination(), extendExamination),
  lab_request: withExtra(withExtra(buildLabs(), extendLabs), moreLabs),
  radiology_request: withExtra(buildRadiology(), extendRadiology),
  histopathology_request: withExtra(buildHistopathology(), extendHistopathology),
  procedure_request: withExtra(withExtra(buildProcedures(), extendProcedures), moreProcedures),
  medication: withExtra(buildMedications(), extendMedications),
  referral_specialty: buildReferralSpecialties(),
  referral_reason: withExtra(buildReferralReasons(), extendReferralReasons),
  report: withExtra(buildReports(), extendReports),
  dosage: buildDosage(),
  frequency: buildFrequency(),
  route: buildRoute(),
  duration: buildDuration(),
};

const icdPath = process.argv[2];
if (icdPath && existsSync(icdPath)) {
  libraries.diagnosis = buildDiagnoses(icdPath);
} else {
  console.warn('No ICD-10-CM order file given: diagnosis.json not rebuilt.');
}

const manifestPath = join(outDir, 'manifest.json');
const manifest = existsSync(manifestPath) ? JSON.parse(readFileSync(manifestPath, 'utf8')) : { files: {} };
manifest.version = version;

for (const [field, entries] of Object.entries(libraries)) {
  const body = JSON.stringify({ field, version, entries });
  writeFileSync(join(outDir, `${field}.json`), body);
  manifest.files[field] = { file: `${field}.json`, count: entries.length, bytes: Buffer.byteLength(body) };
  console.log(`${field.padEnd(24)} ${String(entries.length).padStart(7)} entries  ${(Buffer.byteLength(body) / 1024).toFixed(0).padStart(6)} KB`);
}
writeFileSync(manifestPath, JSON.stringify(manifest, null, 2));
