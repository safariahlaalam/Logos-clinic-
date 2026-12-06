#!/usr/bin/env node
// One-time upload of a clinic PC's local data (.logos-data/*.json) to Supabase.
//
//   node scripts/migrate-local-to-supabase.mjs          (dry run: shows what would be uploaded)
//   node scripts/migrate-local-to-supabase.mjs --yes    (uploads)
//
// Needs SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY in the environment and the
// migration in supabase/migrations applied. A document that already exists in
// Supabase is never overwritten; local files are only read, never changed.

import fs from 'node:fs';
import path from 'node:path';

const root = process.cwd();
const DOCUMENTS = [
  ['clinic-sync', '.logos-data/clinic-sync-store.json'],
  ['whatsapp-reminders', '.logos-data/whatsapp-reminders.json'],
  ['whatsapp-recovery', '.logos-data/whatsapp-recovery.json'],
  ['super-admin-licenses', '.logos-data/super-admin-licenses.json'],
  ['anatomy-scenes', '.logos-data/anatomy-scenes.json'],
  ['anatomy-annotations', '.logos-data/anatomy-annotations.json'],
  // Saved provider keys only decrypt where AI_CONFIG_SECRET is the same.
  ['ai-provider-settings', 'data/ai-providers.json'],
];

const url = (process.env.SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL || '').replace(/\/+$/, '');
const key = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_SECRET_KEY || '';
const apply = process.argv.includes('--yes');

if (!url || !key) {
  console.error('Set SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY first.');
  process.exit(1);
}

const headers = { apikey: key, 'Content-Type': 'application/json' };
if (key.startsWith('eyJ')) headers.Authorization = `Bearer ${key}`;

async function existingVersion(id) {
  const res = await fetch(`${url}/rest/v1/logos_documents?id=eq.${encodeURIComponent(id)}&select=version`, { headers });
  if (!res.ok) throw new Error(`Supabase HTTP ${res.status}: ${await res.text()}`);
  const rows = await res.json();
  return rows.length ? Number(rows[0].version) : 0;
}

let failures = 0;
for (const [id, rel] of DOCUMENTS) {
  const file = path.join(root, rel);
  if (!fs.existsSync(file)) {
    console.log(`- ${id}: no local file (${rel}), skipped`);
    continue;
  }
  let data;
  try {
    data = JSON.parse(fs.readFileSync(file, 'utf8'));
  } catch {
    console.log(`! ${id}: ${rel} is not valid JSON, skipped`);
    failures++;
    continue;
  }
  const remote = await existingVersion(id);
  if (remote > 0) {
    console.log(`- ${id}: already in Supabase (version ${remote}), not overwritten`);
    continue;
  }
  const size = Buffer.byteLength(JSON.stringify(data));
  const summary = Array.isArray(data?.patients)
    ? ` (${data.patients.length} patients, ${data.appointments?.length ?? 0} appointments)`
    : '';
  if (!apply) {
    console.log(`+ ${id}: would upload ${rel}, ${size} bytes${summary}`);
    continue;
  }
  const res = await fetch(`${url}/rest/v1/rpc/logos_save_document`, {
    method: 'POST',
    headers,
    body: JSON.stringify({ p_id: id, p_data: data, p_expected_version: 0, p_keep_history: 50 }),
  });
  if (!res.ok) {
    console.log(`! ${id}: upload failed: HTTP ${res.status} ${await res.text()}`);
    failures++;
    continue;
  }
  const version = await res.json();
  console.log(version === null ? `- ${id}: created by someone else meanwhile, not overwritten` : `+ ${id}: uploaded${summary}`);
}

if (!apply) console.log('\nDry run only. Re-run with --yes to upload.');
process.exit(failures ? 1 : 0);
