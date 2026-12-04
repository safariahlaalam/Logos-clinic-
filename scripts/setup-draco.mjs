import fs from 'node:fs';
import path from 'node:path';

const rootDir = process.cwd();
const sourceDir = path.join(
  rootDir,
  'node_modules',
  'three',
  'examples',
  'jsm',
  'libs',
  'draco',
  'gltf'
);
const targetDracoDir = path.join(rootDir, 'public', 'draco');
const targetModelsDir = path.join(rootDir, 'public', 'models', 'anatomy');

fs.mkdirSync(targetDracoDir, { recursive: true });
fs.mkdirSync(targetModelsDir, { recursive: true });

if (!fs.existsSync(sourceDir)) {
  console.warn(
    '⚠ لم يتم العثور على ملفات Draco داخل node_modules/three بعد. سيتم تخطي النسخ حالياً.'
  );
  process.exit(0);
}

const files = fs.readdirSync(sourceDir);
let copied = 0;

for (const file of files) {
  const srcPath = path.join(sourceDir, file);
  const destPath = path.join(targetDracoDir, file);
  if (fs.statSync(srcPath).isFile()) {
    fs.copyFileSync(srcPath, destPath);
    copied++;
  }
}

console.log(`✔ تم تجهيز ملفات Draco المحلية بنجاح داخل public/draco (${copied} ملفات)`);
