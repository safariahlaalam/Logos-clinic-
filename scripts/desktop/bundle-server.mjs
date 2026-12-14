// Gathers the built server for the desktop app into src-tauri/server: the Next.js
// standalone output, its static files, and the Node.js that runs it. The installer
// is public, so only named parts are copied and the result is checked.
import fs from 'node:fs';
import path from 'node:path';

const root = process.cwd();
const built = path.join(root, '.next', 'standalone');
const out = path.join(root, 'src-tauri', 'server');

if (!fs.existsSync(path.join(built, 'server.js'))) {
  console.error('No standalone build found. Run: npm run desktop:server');
  process.exit(1);
}

fs.rmSync(out, { recursive: true, force: true });
fs.mkdirSync(out, { recursive: true });
for (const name of ['server.js', 'package.json', 'node_modules', '.next']) {
  fs.cpSync(path.join(built, name), path.join(out, name), { recursive: true, dereference: true });
}
fs.cpSync(path.join(root, '.next', 'static'), path.join(out, '.next', 'static'), { recursive: true });
fs.cpSync(path.join(root, 'public'), path.join(out, 'public'), { recursive: true });
fs.copyFileSync(process.execPath, path.join(out, process.platform === 'win32' ? 'node.exe' : 'node'));

const version = process.env.LOGOS_DESKTOP_VERSION;
if (version) {
  const file = path.join(out, 'package.json');
  fs.writeFileSync(file, JSON.stringify({ ...JSON.parse(fs.readFileSync(file, 'utf8')), version }, null, 2));
}

const PRIVATE = /^(\.env(\..*)?|\.logos-data|license-state\.json|ai-providers\.json|clinic-sync-store\.json|.*\.(pem|key))$/i;
const found = [];
let files = 0;
let bytes = 0;
(function walk(dir) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (PRIVATE.test(entry.name)) found.push(path.relative(out, full));
    if (entry.isDirectory()) walk(full);
    else {
      files += 1;
      bytes += fs.statSync(full).size;
    }
  }
})(out);
if (found.length) {
  fs.rmSync(out, { recursive: true, force: true });
  console.error(`Stopped: private files would have been put in the installer:\n  ${found.join('\n  ')}`);
  process.exit(1);
}
console.log(`Server ready: ${files} files, ${(bytes / 1048576).toFixed(0)} MB, no private files.`);
