// Daily copy of the clinic's data on the clinic computer (local storage mode),
// kept for 14 days. Independent of the cloud backup: it works without internet
// and protects against a damaged or wrongly edited data file.
//
// Each day's copy is written to a temporary folder, then checked as a restore
// would read it (every file read back, same SHA-256 as the bytes copied, and
// JSON that parses) before it is renamed into place. A copy that fails the
// check is not kept, and the last good copies stay.

import fs from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';
import { clinicHome } from '@/lib/persistence/home';

export const LOCAL_BACKUP_KEEP_DAYS = 14;
const DAY_RE = /^\d{4}-\d{2}-\d{2}$/;

export interface BackupFile {
  name: string;
  bytes: number;
  sha256: string;
}

export interface LocalBackupResult {
  date: string;
  ok: boolean;
  /** True when today's copy already existed and passed its check. */
  skipped?: boolean;
  files: BackupFile[];
  error?: string;
  /** Copies kept after removing the old ones (newest first). */
  kept: string[];
}

const sha = (b: Buffer) => crypto.createHash('sha256').update(b).digest('hex');

/** The data files to copy: the stores (.json) and audit trails (.jsonl) at the top of the data folder. */
async function dataFiles(dataDir: string): Promise<string[]> {
  const entries = await fs.readdir(dataDir, { withFileTypes: true }).catch(() => []);
  return entries.filter((e) => e.isFile() && /\.(json|jsonl)$/.test(e.name)).map((e) => e.name).sort();
}

/** Reads a copy back as a restore would and compares it with what was copied. */
async function verifyCopy(dir: string, files: BackupFile[]): Promise<string | null> {
  for (const f of files) {
    const buf = await fs.readFile(path.join(dir, f.name)).catch(() => null);
    if (!buf) return `${f.name} is missing`;
    if (buf.length !== f.bytes || sha(buf) !== f.sha256) return `${f.name} does not match the original`;
    if (f.name.endsWith('.json')) {
      try {
        JSON.parse(buf.toString('utf8'));
      } catch {
        return `${f.name} is not readable`;
      }
    }
  }
  return null;
}

async function readManifest(dir: string): Promise<{ ok: boolean; files: BackupFile[] } | null> {
  try {
    const m = JSON.parse(await fs.readFile(path.join(dir, 'manifest.json'), 'utf8')) as { ok?: boolean; files?: BackupFile[] };
    return m.ok && Array.isArray(m.files) ? { ok: true, files: m.files } : null;
  } catch {
    return null;
  }
}

/** Keeps the newest 14 dated copies; removes older ones and unfinished temporary folders. */
async function prune(root: string): Promise<string[]> {
  const entries = await fs.readdir(root, { withFileTypes: true }).catch(() => []);
  const days = entries.filter((e) => e.isDirectory() && DAY_RE.test(e.name)).map((e) => e.name).sort().reverse();
  for (const old of days.slice(LOCAL_BACKUP_KEEP_DAYS)) await fs.rm(path.join(root, old), { recursive: true, force: true });
  for (const e of entries) if (e.isDirectory() && e.name.endsWith('.tmp')) await fs.rm(path.join(root, e.name), { recursive: true, force: true });
  return days.slice(0, LOCAL_BACKUP_KEEP_DAYS);
}

/** Makes today's copy if it does not exist yet (or failed its check). */
export async function runDailyBackup(dataDir: string, today: string, now = new Date()): Promise<LocalBackupResult> {
  const root = path.join(dataDir, 'backups');
  const final = path.join(root, today);
  await fs.mkdir(root, { recursive: true });

  const existing = await readManifest(final);
  if (existing && !(await verifyCopy(final, existing.files))) {
    return { date: today, ok: true, skipped: true, files: existing.files, kept: await prune(root) };
  }

  const tmp = path.join(root, `${today}.tmp`);
  await fs.rm(tmp, { recursive: true, force: true });
  await fs.mkdir(tmp, { recursive: true });
  const files: BackupFile[] = [];
  try {
    for (const name of await dataFiles(dataDir)) {
      // Copy the bytes read once, so a save happening meanwhile cannot mix two versions.
      const buf = await fs.readFile(path.join(dataDir, name));
      await fs.writeFile(path.join(tmp, name), buf);
      files.push({ name, bytes: buf.length, sha256: sha(buf) });
    }
    const problem = await verifyCopy(tmp, files);
    if (problem) throw new Error(problem);
    await fs.writeFile(path.join(tmp, 'manifest.json'), JSON.stringify({ date: today, at: now.toISOString(), ok: true, files }, null, 2));
    await fs.rm(final, { recursive: true, force: true });
    await fs.rename(tmp, final);
    return { date: today, ok: true, files, kept: await prune(root) };
  } catch (err) {
    await fs.rm(tmp, { recursive: true, force: true });
    return { date: today, ok: false, files, error: err instanceof Error ? err.message : String(err), kept: await prune(root) };
  }
}

/* ------------------------------ schedule ------------------------------ */

const g = globalThis as typeof globalThis & { __logosBackupTimer?: ReturnType<typeof setInterval>; __logosLastBackup?: LocalBackupResult };

export function lastLocalBackup(): { date: string; ok: boolean; files: number; error?: string } | null {
  const r = g.__logosLastBackup;
  return r ? { date: r.date, ok: r.ok, files: r.files.length, ...(r.error ? { error: r.error } : {}) } : null;
}

const localDay = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

/** Checks once at start and then every hour; copies once a day. Clinic computer only. */
export function startLocalBackupSchedule(dataDir = path.join(clinicHome(), '.logos-data')): void {
  if (g.__logosBackupTimer) return;
  const tick = () => {
    const now = new Date();
    runDailyBackup(dataDir, localDay(now), now)
      .then((r) => {
        g.__logosLastBackup = r;
        if (!r.ok) console.warn('[LOGOS backup] daily copy failed:', r.error);
      })
      .catch((err) => console.warn('[LOGOS backup]', err instanceof Error ? err.message : err));
  };
  setTimeout(tick, 60_000); // after start-up, so the first saves are not slowed down
  g.__logosBackupTimer = setInterval(tick, 60 * 60_000);
}
