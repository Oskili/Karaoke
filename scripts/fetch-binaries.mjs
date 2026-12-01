import fs from 'node:fs';
import path from 'node:path';
import https from 'node:https';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');
const binDir = path.join(rootDir, 'resources', 'bin');
const targetPath = path.join(binDir, 'yt-dlp.exe');

fs.mkdirSync(binDir, { recursive: true });

if (fs.existsSync(targetPath) && fs.statSync(targetPath).size > 1_000_000) {
  console.log('[fetch-binaries] yt-dlp.exe ya existe:', targetPath);
  process.exit(0);
}

const downloadUrl = 'https://github.com/yt-dlp/yt-dlp/releases/latest/download/yt-dlp.exe';

function downloadFile(url, dest, redirectsLeft = 10) {
  return new Promise((resolve, reject) => {
    if (redirectsLeft <= 0) {
      return reject(new Error('Demasiadas redirecciones al descargar yt-dlp.exe'));
    }
    const req = https.get(
      url,
      {
        headers: {
          'User-Agent': 'AuraSing-Builder/1.0',
        },
      },
      (res) => {
        if (res.statusCode && res.statusCode >= 300 && res.statusCode < 400 && res.headers.location) {
          res.resume();
          const nextUrl = new URL(res.headers.location, url).toString();
          return resolve(downloadFile(nextUrl, dest, redirectsLeft - 1));
        }
        if (res.statusCode !== 200) {
          res.resume();
          return reject(new Error(`HTTP ${res.statusCode} al descargar yt-dlp.exe`));
        }
        const tmpDest = `${dest}.tmp`;
        const file = fs.createWriteStream(tmpDest);
        res.pipe(file);
        file.on('finish', () => {
          file.close(() => {
            fs.renameSync(tmpDest, dest);
            resolve();
          });
        });
        file.on('error', (err) => {
          fs.rmSync(tmpDest, { force: true });
          reject(err);
        });
      }
    );
    req.on('error', reject);
  });
}

console.log('[fetch-binaries] Descargando yt-dlp.exe...');
await downloadFile(downloadUrl, targetPath);
console.log('[fetch-binaries] yt-dlp.exe descargado:', targetPath, `(${(fs.statSync(targetPath).size / 1024 / 1024).toFixed(2)} MB)`);
