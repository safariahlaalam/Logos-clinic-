#!/usr/bin/env node
// Converts the WHO Child Growth Standards z-score tables (monthly, 0-5 years) into
// src/lib/pediatrics/who-lms.json. Source: https://www.who.int/tools/child-growth-standards
//
//   node scripts/growth/build-who-lms.mjs <dir-with-unzipped-xlsx-folders>
//
// Each xlsx is unzipped into <dir>/<file-name-without-.xlsx>/ first.
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const src = process.argv[2];
if (!src) { console.error('usage: build-who-lms.mjs <dir>'); process.exit(1); }

const FILES = {
  weight: { boys: ['wfa_boys_0-to-5-years_zscores'], girls: ['wfa_girls_0-to-5-years_zscores'] },
  // length (lying) below 24 months, height (standing) from 24 months — as WHO publishes them
  length: { boys: ['lhfa_boys_0-to-2-years_zscores'], girls: ['lhfa_girls_0-to-2-years_zscores'] },
  height: { boys: ['lhfa_boys_2-to-5-years_zscores'], girls: ['lhfa_girls_2-to-5-years_zscores'] },
  head: { boys: ['hcfa-boys-0-5-zscores'], girls: ['hcfa-girls-0-5-zscores'] },
};

function readTable(folder) {
  const base = join(src, folder, 'xl');
  const strings = [...readFileSync(join(base, 'sharedStrings.xml'), 'utf8').matchAll(/<t[^>]*>([^<]*)<\/t>/g)].map((m) => m[1]);
  const sheet = readFileSync(join(base, 'worksheets', 'sheet1.xml'), 'utf8');
  const rows = [...sheet.matchAll(/<row[^>]*>([\s\S]*?)<\/row>/g)].map((r) =>
    [...r[1].matchAll(/<c r="([A-Z]+)\d+"([^>]*)>(?:<v>([^<]*)<\/v>)?<\/c>/g)].map(([, , attrs, v]) =>
      / t="s"/.test(attrs) ? strings[Number(v)].trim() : Number(v)));
  const header = rows[0];
  const col = (name) => header.indexOf(name);
  const [iAge, iL, iM, iS] = [col('Month'), col('L'), col('M'), col('S')];
  if ([iAge, iL, iM, iS].some((i) => i < 0)) throw new Error(`${folder}: unexpected header ${header}`);
  return rows.slice(1).map((r) => [r[iAge], r[iL], r[iM], r[iS]]);
}

const out = { source: 'WHO Child Growth Standards (2006), monthly LMS, 0-60 months', columns: ['ageMonths', 'L', 'M', 'S'], series: {} };
for (const [indicator, bySex] of Object.entries(FILES)) {
  out.series[indicator] = {};
  for (const [sex, folders] of Object.entries(bySex)) {
    out.series[indicator][sex] = folders.flatMap(readTable);
    console.log(`${indicator}/${sex}: ${out.series[indicator][sex].length} rows, ages ${out.series[indicator][sex][0][0]}-${out.series[indicator][sex].at(-1)[0]}`);
  }
}
const target = join(dirname(fileURLToPath(import.meta.url)), '..', '..', 'src', 'lib', 'pediatrics', 'who-lms.json');
mkdirSync(dirname(target), { recursive: true });
writeFileSync(target, JSON.stringify(out));
console.log('wrote', target);
