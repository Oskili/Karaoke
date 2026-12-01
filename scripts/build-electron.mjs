import esbuild from 'esbuild';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');
const outDir = path.join(rootDir, 'dist-electron');

fs.mkdirSync(path.join(outDir, 'remote'), { recursive: true });

await esbuild.build({
  entryPoints: [path.join(rootDir, 'electron', 'main.ts')],
  bundle: true,
  platform: 'node',
  format: 'cjs',
  target: 'node22',
  outfile: path.join(outDir, 'main.cjs'),
  external: ['electron', 'ffmpeg-static', 'electron-updater'],
  sourcemap: false,
});

await esbuild.build({
  entryPoints: [path.join(rootDir, 'electron', 'preload.ts')],
  bundle: true,
  platform: 'node',
  format: 'cjs',
  target: 'node22',
  outfile: path.join(outDir, 'preload.cjs'),
  external: ['electron'],
  sourcemap: false,
});

const remoteSrc = path.join(rootDir, 'electron', 'remote', 'index.html');
const remoteDst = path.join(outDir, 'remote', 'index.html');
if (fs.existsSync(remoteSrc)) {
  fs.copyFileSync(remoteSrc, remoteDst);
}

console.log('[build-electron] Compilación completada en dist-electron/');
