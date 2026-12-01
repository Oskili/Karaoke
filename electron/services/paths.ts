import { app } from 'electron';
import fs from 'node:fs';
import path from 'node:path';
import ffmpegStatic from 'ffmpeg-static';

export function getWritableYtDlpPath(): string {
  return path.join(app.getPath('userData'), 'bin', 'yt-dlp.exe');
}

export function getYtDlpPath(): string {
  const userCopy = getWritableYtDlpPath();
  if (fs.existsSync(userCopy)) {
    try {
      if (fs.statSync(userCopy).size > 1_000_000) {
        return userCopy;
      }
    } catch {
      // Fallback to bundled binary
    }
  }
  if (app.isPackaged) {
    return path.join(process.resourcesPath, 'bin', 'yt-dlp.exe');
  }
  return path.join(app.getAppPath(), 'resources', 'bin', 'yt-dlp.exe');
}

export function getFfmpegPath(): string {
  const rawPath = (ffmpegStatic as unknown as string) || '';
  if (!rawPath) return 'ffmpeg';
  if (app.isPackaged && rawPath.includes('app.asar')) {
    return rawPath.replace('app.asar', 'app.asar.unpacked');
  }
  return rawPath;
}

export function getSeparateScriptPath(): string {
  if (app.isPackaged) {
    return path.join(process.resourcesPath, 'scripts', 'separate_vocals.py');
  }
  return path.join(app.getAppPath(), 'scripts', 'separate_vocals.py');
}

export function getRemoteHtmlPath(): string {
  if (app.isPackaged) {
    return path.join(process.resourcesPath, 'remote', 'index.html');
  }
  const distPath = path.join(app.getAppPath(), 'dist-electron', 'remote', 'index.html');
  if (fs.existsSync(distPath)) return distPath;
  return path.join(app.getAppPath(), 'electron', 'remote', 'index.html');
}

export function getUserDataDirs() {
  const userData = app.getPath('userData');
  const tracksDir = path.join(userData, 'cache', 'tracks');
  const stemsDir = path.join(userData, 'cache', 'stems');
  const aiEnvDir = path.join(userData, 'ai-env');
  const binDir = path.join(userData, 'bin');
  const libraryPath = path.join(userData, 'library.json');
  const accountsPath = path.join(userData, 'accounts.json');

  fs.mkdirSync(tracksDir, { recursive: true });
  fs.mkdirSync(stemsDir, { recursive: true });
  fs.mkdirSync(binDir, { recursive: true });

  return { userData, tracksDir, stemsDir, aiEnvDir, binDir, libraryPath, accountsPath };
}
