import { app } from 'electron';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import https from 'node:https';
import { autoUpdater } from 'electron-updater';
import { UpdateStatusEvent, YtDlpInfo } from '../../src/types/karaoke';
import { accountsStore } from './accounts';
import { getUserDataDirs, getWritableYtDlpPath, getYtDlpPath } from './paths';

let statusCallback: ((evt: UpdateStatusEvent) => void) | null = null;
let initialized = false;

function emitStatus(evt: UpdateStatusEvent) {
  statusCallback?.(evt);
}

function formatUpdaterError(err: unknown): string {
  const raw = err instanceof Error ? err.message : String(err || '');
  const lower = raw.toLowerCase();

  if (lower.includes('404') && (lower.includes('releases.atom') || lower.includes('releases/latest'))) {
    return 'No se encontró el repositorio o está en Privado (404). Asegúrate de que el repositorio sea público y tenga un Release publicado.';
  }
  if (lower.includes('404') && lower.includes('latest.yml')) {
    return 'Falta el archivo latest.yml en el último Release de GitHub (404).';
  }
  if (lower.includes('404') && lower.includes('.exe')) {
    return 'No se encontró el instalador (.exe) en el Release de GitHub (404). Verifica que el archivo exacto esté adjunto en el Release.';
  }
  if (lower.includes('err_internet_disconnected') || lower.includes('enotfound') || lower.includes('etimedout')) {
    return 'Sin conexión a internet o GitHub no respondió. Inténtalo de nuevo en unos segundos.';
  }

  // Strip raw HTTP header dumps / stack lines and clamp length
  const firstLine = raw
    .split(/\r?\n/)[0]
    .replace(/Headers:\s*\{.*$/i, '')
    .replace(/\s+/g, ' ')
    .trim();
  if (!firstLine) return 'Error al buscar o descargar actualizaciones.';
  return firstLine.length > 180 ? `${firstLine.slice(0, 177)}...` : firstLine;
}

export async function getYtDlpInfo(): Promise<YtDlpInfo> {
  const binPath = getYtDlpPath();
  const userCopy = getWritableYtDlpPath();
  const isUserCopy = binPath === userCopy;

  if (!fs.existsSync(binPath)) {
    return { version: 'No instalado', path: binPath, isUserCopy };
  }

  const version = await new Promise<string>((resolve) => {
    const child = spawn(binPath, ['--version'], { windowsHide: true });
    let out = '';
    child.stdout.on('data', (d) => {
      out += d.toString();
    });
    child.on('error', () => resolve('Desconocida'));
    child.on('close', () => resolve(out.trim() || 'Desconocida'));
  });

  return { version, path: binPath, isUserCopy };
}

function downloadWithRedirects(
  url: string,
  destPath: string,
  onProgress: (pct: number, message: string) => void,
  redirectsLeft = 10
): Promise<void> {
  return new Promise((resolve, reject) => {
    if (redirectsLeft <= 0) {
      return reject(new Error('Demasiadas redirecciones al descargar yt-dlp.exe'));
    }
    const req = https.get(
      url,
      { headers: { 'User-Agent': 'AuraSing-Updater/1.1' } },
      (res) => {
        if (res.statusCode && res.statusCode >= 300 && res.statusCode < 400 && res.headers.location) {
          res.resume();
          const nextUrl = new URL(res.headers.location, url).toString();
          return resolve(downloadWithRedirects(nextUrl, destPath, onProgress, redirectsLeft - 1));
        }
        if (res.statusCode !== 200) {
          res.resume();
          return reject(new Error(`HTTP ${res.statusCode} al descargar actualización de yt-dlp`));
        }

        const totalBytes = parseInt(res.headers['content-length'] || '0', 10) || 0;
        let downloaded = 0;
        const tmpPath = `${destPath}.tmp`;
        const file = fs.createWriteStream(tmpPath);

        res.on('data', (chunk: Buffer) => {
          downloaded += chunk.length;
          if (totalBytes > 0) {
            const pct = Math.min(98, Math.max(2, Math.round((downloaded / totalBytes) * 96)));
            onProgress(pct, 'Descargando última versión de yt-dlp...');
          }
        });

        res.pipe(file);
        file.on('finish', () => {
          file.close(() => {
            if (fs.existsSync(destPath)) fs.rmSync(destPath, { force: true });
            fs.renameSync(tmpPath, destPath);
            resolve();
          });
        });
        file.on('error', (err) => {
          fs.rmSync(tmpPath, { force: true });
          reject(err);
        });
      }
    );
    req.on('error', reject);
  });
}

export async function updateYtDlp(
  onProgress: (pct: number, message: string) => void
): Promise<YtDlpInfo> {
  getUserDataDirs();
  const target = getWritableYtDlpPath();
  onProgress(2, 'Conectando con GitHub (yt-dlp)...');
  await downloadWithRedirects(
    'https://github.com/yt-dlp/yt-dlp/releases/latest/download/yt-dlp.exe',
    target,
    onProgress
  );
  onProgress(100, 'Motor de YouTube actualizado');
  return getYtDlpInfo();
}

export function initAppUpdater(onStatus: (evt: UpdateStatusEvent) => void) {
  statusCallback = onStatus;
  if (initialized) return;
  initialized = true;

  autoUpdater.autoDownload = false;
  autoUpdater.autoInstallOnAppQuit = true;

  autoUpdater.on('checking-for-update', () => {
    emitStatus({ status: 'checking', message: 'Buscando nueva versión de AuraSing...' });
  });

  autoUpdater.on('update-available', (info) => {
    emitStatus({
      status: 'available',
      version: info.version,
      message: `Nueva versión v${info.version} disponible.`,
    });
  });

  autoUpdater.on('update-not-available', (info) => {
    emitStatus({
      status: 'not-available',
      version: info.version,
      message: `Ya tienes la última versión (v${app.getVersion()}).`,
    });
  });

  autoUpdater.on('download-progress', (prog) => {
    emitStatus({
      status: 'downloading',
      progress: Math.round(prog.percent || 0),
      message: `Descargando actualización (${Math.round(prog.percent || 0)}%)...`,
    });
  });

  autoUpdater.on('update-downloaded', (info) => {
    emitStatus({
      status: 'downloaded',
      version: info.version,
      progress: 100,
      message: `Actualización v${info.version} lista para instalar.`,
    });
  });

  autoUpdater.on('error', (err) => {
    emitStatus({
      status: 'error',
      message: formatUpdaterError(err),
    });
  });
}

function applyFeedConfig(feedInput: string): boolean {
  const clean = feedInput.trim();
  if (!clean) return false;

  // Match owner/repo or https://github.com/owner/repo
  const ghMatch = clean.match(/^(?:https?:\/\/github\.com\/)?([A-Za-z0-9_.-]+)\/([A-Za-z0-9_.-]+?)(?:\.git|\/)?$/);
  if (ghMatch && !clean.startsWith('http://')) {
    autoUpdater.setFeedURL({
      provider: 'github',
      owner: ghMatch[1],
      repo: ghMatch[2],
    });
    return true;
  }

  if (clean.startsWith('http://') || clean.startsWith('https://')) {
    autoUpdater.setFeedURL({
      provider: 'generic',
      url: clean,
    });
    return true;
  }

  return false;
}

export async function checkForAppUpdate(feedInput?: string): Promise<UpdateStatusEvent> {
  if (typeof feedInput === 'string') {
    accountsStore.setUpdateFeedUrl(feedInput);
  }
  const activeFeed = (feedInput ?? accountsStore.getUpdateFeedUrl()).trim();

  if (!app.isPackaged) {
    const evt: UpdateStatusEvent = {
      status: 'dev',
      version: app.getVersion(),
      message:
        'En modo desarrollo usa "npm start". Las actualizaciones automáticas funcionan en la app instalada (.exe).',
    };
    emitStatus(evt);
    return evt;
  }

  if (!activeFeed || !applyFeedConfig(activeFeed)) {
    const evt: UpdateStatusEvent = {
      status: 'idle',
      version: app.getVersion(),
      message:
        'Configura tu repositorio de GitHub (usuario/repo) o URL de servidor abajo para habilitar actualizaciones automáticas.',
    };
    emitStatus(evt);
    return evt;
  }

  try {
    await autoUpdater.checkForUpdates();
    return { status: 'checking', version: app.getVersion() };
  } catch (err) {
    const evt: UpdateStatusEvent = {
      status: 'error',
      message: formatUpdaterError(err),
    };
    emitStatus(evt);
    return evt;
  }
}

export async function downloadAppUpdate() {
  try {
    await autoUpdater.downloadUpdate();
  } catch (err) {
    emitStatus({
      status: 'error',
      message: formatUpdaterError(err),
    });
  }
}

export function installAppUpdate() {
  autoUpdater.quitAndInstall(false, true);
}
