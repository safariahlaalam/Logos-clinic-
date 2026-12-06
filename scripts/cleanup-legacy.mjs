#!/usr/bin/env node
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const REPO_ROOT = path.resolve(__dirname, "..");

const args = new Set(process.argv.slice(2));
const APPLY = args.has("--apply");
const VERBOSE = args.has("--verbose");

if (args.has("--help") || args.has("-h")) {
  console.log(`Usage: node scripts/cleanup-legacy.mjs [--apply] [--verbose]

Options:
  --apply     Actually delete verified legacy targets (default is dry-run)
  --verbose   Show skipped/non-existent candidates and protected path checks
  -h, --help  Show this help message`);
  process.exit(0);
}

/**
 * Live paths that must NEVER be deleted or have any ancestor/descendant deleted.
 */
const PROTECTED_PATHS = [
  "src/app",
  "src/components",
  "src/lib",
  "src/types",
  "public",
  "scripts",
  "package.json",
  "package-lock.json",
  "tsconfig.json",
  "next.config.js",
  "next.config.mjs",
  "next.config.ts",
  "tailwind.config.js",
  "tailwind.config.ts",
  "postcss.config.js",
  "postcss.config.mjs",
  ".gitignore",
  ".env",
  ".env.local",
  ".env.example",
  ".git",
];

/**
 * Explicitly vetted legacy paths safe to retire.
 * Keep this list strictly limited to confirmed dead files/folders.
 */
const LEGACY_TARGETS = [
  // Add confirmed deprecated files or archive folders here, e.g.:
  // "legacy",
  // "old-prototype",
  // "src/pages",
];

function toPosixRel(target) {
  return target
    .replace(/\\/g, "/")
    .replace(/^\.\/+/, "")
    .replace(/\/+$/, "");
}

function isProtectedPath(relPath) {
  if (!relPath || relPath === ".") return true;

  return PROTECTED_PATHS.some((protectedRaw) => {
    const p = toPosixRel(protectedRaw);
    return (
      relPath === p ||
      relPath.startsWith(`${p}/`) || // inside a protected path
      p.startsWith(`${relPath}/`) // ancestor of a protected path (e.g. "src")
    );
  });
}

function resolveSafely(relPath) {
  const absPath = path.resolve(REPO_ROOT, relPath);
  const relFromRoot = path.relative(REPO_ROOT, absPath);
  if (
    relFromRoot === "" ||
    relFromRoot.startsWith("..") ||
    path.isAbsolute(relFromRoot)
  ) {
    throw new Error(`Unsafe target outside repository root: "${relPath}"`);
  }
  return absPath;
}

function run() {
  console.log(
    APPLY
      ? "[cleanup-legacy] Running in APPLY mode (deletions enabled)."
      : "[cleanup-legacy] Running in DRY-RUN mode (no files will be modified)."
  );

  if (LEGACY_TARGETS.length === 0) {
    console.log(
      "[cleanup-legacy] No legacy targets configured. Review LEGACY_TARGETS before running with --apply."
    );
    return;
  }

  const blocked = [];
  const existingTargets = [];
  const missingTargets = [];

  for (const rawTarget of LEGACY_TARGETS) {
    const rel = toPosixRel(rawTarget);

    if (isProtectedPath(rel)) {
      blocked.push(rel);
      continue;
    }

    const abs = resolveSafely(rel);
    if (fs.existsSync(abs)) {
      existingTargets.push({ rel, abs });
    } else {
      missingTargets.push(rel);
    }
  }

  if (blocked.length > 0) {
    console.error(
      "[cleanup-legacy] ABORTED — Protected live paths found in LEGACY_TARGETS:"
    );
    for (const item of blocked) {
      console.error(`  - ${item}`);
    }
    process.exit(1);
  }

  if (VERBOSE && missingTargets.length > 0) {
    console.log("[cleanup-legacy] Already absent (skipped):");
    for (const item of missingTargets) {
      console.log(`  - ${item}`);
    }
  }

  if (existingTargets.length === 0) {
    console.log("[cleanup-legacy] Nothing to clean up.");
    return;
  }

  for (const { rel, abs } of existingTargets) {
    const stats = fs.lstatSync(abs);
    const kind = stats.isDirectory() ? "dir " : "file";

    if (!APPLY) {
      console.log(`  [dry-run] would remove (${kind}): ${rel}`);
      continue;
    }

    fs.rmSync(abs, { recursive: true, force: false });
    console.log(`  [deleted] removed (${kind}): ${rel}`);
  }

  if (!APPLY) {
    console.log(
      `\n[cleanup-legacy] ${existingTargets.length} target(s) matched. Re-run with --apply to delete.`
    );
  } else {
    console.log(
      `\n[cleanup-legacy] Completed. Removed ${existingTargets.length} target(s).`
    );
  }
}

run();
