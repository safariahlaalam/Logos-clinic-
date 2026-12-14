// Publishes the signed installer as a GitHub release, with the latest.json that
// installed desktops read. Runs in GitHub Actions (see .github/workflows/desktop.yml).
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const version = process.env.LOGOS_DESKTOP_VERSION;
const repo = process.env.GITHUB_REPOSITORY;
const commit = process.env.GITHUB_SHA;
const folder = path.join(process.env.CARGO_TARGET_DIR || 'src-tauri/target', 'release', 'bundle', 'nsis');
const built = fs.readdirSync(folder).find((f) => f.endsWith('-setup.exe') && f.includes(version));
if (!built || !fs.existsSync(path.join(folder, `${built}.sig`))) throw new Error(`No signed installer for ${version} in ${folder}`);

// GitHub changes spaces in file names, so the published name has none.
const name = `LOGOS-Clinic-${version}-setup.exe`;
const tag = `desktop-v${version}`;
fs.copyFileSync(path.join(folder, built), name);
fs.writeFileSync(
  'latest.json',
  JSON.stringify(
    {
      version,
      pub_date: new Date().toISOString(),
      platforms: {
        'windows-x86_64': {
          signature: fs.readFileSync(path.join(folder, `${built}.sig`), 'utf8'),
          url: `https://github.com/${repo}/releases/download/${tag}/${name}`,
        },
      },
    },
    null,
    2
  )
);

if (process.argv.includes('--dry-run')) {
  console.log(`Would publish ${tag}: ${name}, latest.json`);
} else {
  const notes = `Desktop version of commit ${commit}. Download ${name} for a new computer; installed computers update by themselves.`;
  execFileSync('gh', ['release', 'create', tag, name, 'latest.json', '--repo', repo, '--target', commit, '--title', `LOGOS Clinic ${version}`, '--notes', notes, '--latest'], { stdio: 'inherit' });
}
