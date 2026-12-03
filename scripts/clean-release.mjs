import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');
const releaseDir = path.join(rootDir, 'release');
const keepCurrent = process.argv.includes('--keep-current');

if (!fs.existsSync(releaseDir)) {
  console.log('[clean-release] No existe release/, nada que limpiar.');
  process.exit(0);
}

let currentVersion = '';
if (keepCurrent) {
  const pkg = JSON.parse(fs.readFileSync(path.join(rootDir, 'package.json'), 'utf8'));
  currentVersion = String(pkg.version || '').trim();
}

let removedCount = 0;
let freedBytes = 0;

for (const entry of fs.readdirSync(releaseDir, { withFileTypes: true })) {
  if (!entry.isFile()) continue;
  const name = entry.name;
  const isTarget = /\.(exe|blockmap)$/i.test(name) || /^latest.*\.yml$/i.test(name);
  if (!isTarget) continue;

  if (
    keepCurrent &&
    currentVersion &&
    (name.includes(`-${currentVersion}.`) || name.toLowerCase() === 'latest.yml')
  ) {
    continue;
  }

  const fullPath = path.join(releaseDir, name);
  const size = fs.statSync(fullPath).size;
  fs.rmSync(fullPath, { force: true });
  removedCount += 1;
  freedBytes += size;
}

const freedMb = (freedBytes / (1024 * 1024)).toFixed(2);
console.log(`[clean-release] Eliminados ${removedCount} archivo(s) antiguos (${freedMb} MB liberados).`);
