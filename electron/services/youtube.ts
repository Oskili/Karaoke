import { spawn } from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import https from 'node:https';
import path from 'node:path';
import { SearchResult } from '../../src/types/karaoke';
import { getFfmpegPath, getUserDataDirs, getYtDlpPath } from './paths';

export interface ResolvedStreamUrls {
  audioUrl: string;
  audioExt: string;
  videoUrl?: string;
  expiresAt: number;
}

const STREAM_TTL_MS = 3 * 60 * 60 * 1000;
const streamUrlCache = new Map<string, ResolvedStreamUrls>();
const inflightResolves = new Map<string, Promise<ResolvedStreamUrls>>();
const inflightCacheDownloads = new Map<string, Promise<string>>();

const JUNK_REGEX =
  /\s*[\(\[](?:official\s*(?:music\s*)?video|official\s*audio|video\s*oficial|audio\s*oficial|lyric\s*video|lyrics?|letra|hd|4k|hq|mv|visuali[sz]er|remastered(?:\s*\d{4})?|explicit|clean|sub\s*español)[\)\]]/gi;

export function cleanMediaTitle(raw: string): string {
  return raw.replace(JUNK_REGEX, '').replace(/\s{2,}/g, ' ').trim();
}

export function parseTitleAndArtist(
  rawTitle: string,
  channel: string
): { title: string; artist: string } {
  const cleaned = cleanMediaTitle(rawTitle);
  const separators = [' - ', ' – ', ' — ', ' | '];
  for (const sep of separators) {
    const idx = cleaned.indexOf(sep);
    if (idx > 0 && idx < cleaned.length - sep.length) {
      const left = cleaned.slice(0, idx).trim();
      const right = cleaned.slice(idx + sep.length).trim();
      if (left.length > 0 && right.length > 0) {
        return { artist: left, title: right };
      }
    }
  }
  const cleanChannel = channel
    .replace(/\s*-\s*Topic$/i, '')
    .replace(/VEVO$/i, '')
    .trim();
  return {
    title: cleaned || rawTitle,
    artist: cleanChannel || 'Artista Desconocido',
  };
}

function isYouTubeUrl(input: string): boolean {
  return /^(https?:\/\/)?(www\.|m\.|music\.)?(youtube\.com|youtu\.be)\//i.test(input.trim());
}

function runYtDlp(args: string[]): Promise<string> {
  const ytDlp = getYtDlpPath();
  if (!fs.existsSync(ytDlp)) {
    return Promise.reject(
      new Error(`No se encontró yt-dlp.exe en ${ytDlp}. Ejecuta "npm run fetch:bins".`)
    );
  }
  return new Promise((resolve, reject) => {
    const child = spawn(ytDlp, args, {
      windowsHide: true,
    });
    let stdout = '';
    let stderr = '';
    child.stdout.on('data', (d) => {
      stdout += d.toString();
    });
    child.stderr.on('data', (d) => {
      stderr += d.toString();
    });
    child.on('error', (err) => reject(err));
    child.on('close', (code) => {
      if (code === 0) {
        resolve(stdout);
      } else {
        reject(new Error(stderr.trim() || `yt-dlp finalizó con código ${code}`));
      }
    });
  });
}

export async function searchYouTube(
  query: string,
  mode: 'original' | 'karaoke'
): Promise<SearchResult[]> {
  const trimmed = query.trim();
  if (!trimmed) return [];

  const isUrl = isYouTubeUrl(trimmed);
  let effectiveQuery = trimmed;
  if (!isUrl && mode === 'karaoke' && !/\b(karaoke|instrumental|pista)\b/i.test(trimmed)) {
    effectiveQuery = `${trimmed} karaoke instrumental`;
  }

  const args = isUrl
    ? ['--dump-single-json', '--no-playlist', '--no-warnings', effectiveQuery]
    : ['--dump-json', '--flat-playlist', '--no-warnings', `ytsearch10:${effectiveQuery}`];

  const output = await runYtDlp(args);
  const lines = output
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  const results: SearchResult[] = [];
  for (const line of lines) {
    try {
      const item = JSON.parse(line);
      if (!item || !item.id) continue;
      const rawTitle = String(item.title || 'Sin título');
      const channel = String(item.channel || item.uploader || '');
      const { title, artist } = parseTitleAndArtist(rawTitle, channel);
      const thumbs = Array.isArray(item.thumbnails) ? item.thumbnails : [];
      const bestThumb =
        item.thumbnail ||
        (thumbs.length > 0 ? thumbs[thumbs.length - 1]?.url : '') ||
        `https://i.ytimg.com/vi/${item.id}/hqdefault.jpg`;

      results.push({
        id: String(item.id),
        title,
        artist,
        channel: channel.replace(/\s*-\s*Topic$/i, '') || artist,
        duration: Number(item.duration) || 0,
        thumbnail: bestThumb,
        url: item.webpage_url || `https://www.youtube.com/watch?v=${item.id}`,
        isKaraokeQuery: mode === 'karaoke',
      });
    } catch {
      // Ignore malformed lines
    }
  }

  return results;
}

export async function downloadTrack(
  videoId: string,
  onProgress: (pct: number, stage: string) => void
): Promise<string> {
  const { tracksDir } = getUserDataDirs();
  const targetMp3 = path.join(tracksDir, `${videoId}.mp3`);
  if (fs.existsSync(targetMp3) && fs.statSync(targetMp3).size > 10_000) {
    onProgress(100, 'Listo desde caché local');
    return targetMp3;
  }

  const ytDlp = getYtDlpPath();
  const ffmpegDir = path.dirname(getFfmpegPath());
  const outputTemplate = path.join(tracksDir, `${videoId}.%(ext)s`);
  const url = `https://www.youtube.com/watch?v=${videoId}`;

  const args = [
    '-f',
    'bestaudio[ext=m4a]/bestaudio/best',
    '-x',
    '--audio-format',
    'mp3',
    '--audio-quality',
    '192K',
    '--ffmpeg-location',
    ffmpegDir,
    '--no-playlist',
    '--newline',
    '-o',
    outputTemplate,
    url,
  ];

  onProgress(5, 'Conectando con YouTube...');

  await new Promise<void>((resolve, reject) => {
    const child = spawn(ytDlp, args, { windowsHide: true });
    let stderr = '';

    const handleChunk = (text: string) => {
      const lines = text.split(/\r?\n/);
      for (const line of lines) {
        const match = line.match(/\[download\]\s+(\d+(?:\.\d+)?)%/);
        if (match) {
          const rawPct = parseFloat(match[1]);
          const mapped = Math.min(88, Math.max(8, Math.round(rawPct * 0.8 + 8)));
          onProgress(mapped, 'Descargando audio...');
        } else if (line.includes('[ExtractAudio]')) {
          onProgress(92, 'Convirtiendo audio a MP3...');
        }
      }
    };

    child.stdout.on('data', (d) => handleChunk(d.toString()));
    child.stderr.on('data', (d) => {
      const s = d.toString();
      stderr += s;
      handleChunk(s);
    });
    child.on('error', reject);
    child.on('close', (code) => {
      if (code === 0 && fs.existsSync(targetMp3)) {
        onProgress(100, 'Audio listo');
        resolve();
      } else {
        reject(new Error(stderr.trim() || `No se pudo descargar el audio (código ${code})`));
      }
    });
  });

  return targetMp3;
}

export async function downloadVideo(
  videoId: string,
  onProgress: (pct: number, stage: string) => void
): Promise<string> {
  const { tracksDir } = getUserDataDirs();
  const targetMp4 = path.join(tracksDir, `${videoId}.mp4`);
  if (fs.existsSync(targetMp4) && fs.statSync(targetMp4).size > 50_000) {
    onProgress(100, 'Video listo');
    return targetMp4;
  }

  const ytDlp = getYtDlpPath();
  const ffmpegDir = path.dirname(getFfmpegPath());
  const url = `https://www.youtube.com/watch?v=${videoId}`;

  const args = [
    '-f',
    'bestvideo[height<=720][ext=mp4]/best[height<=720][ext=mp4]/best[ext=mp4]',
    '--ffmpeg-location',
    ffmpegDir,
    '--no-playlist',
    '--newline',
    '-o',
    targetMp4,
    url,
  ];

  onProgress(10, 'Descargando video de fondo...');

  await new Promise<void>((resolve, reject) => {
    const child = spawn(ytDlp, args, { windowsHide: true });
    let stderr = '';
    child.stdout.on('data', (d) => {
      const m = d.toString().match(/\[download\]\s+(\d+(?:\.\d+)?)%/);
      if (m) {
        onProgress(Math.min(98, Math.round(parseFloat(m[1]))), 'Descargando video de fondo...');
      }
    });
    child.stderr.on('data', (d) => {
      stderr += d.toString();
    });
    child.on('error', reject);
    child.on('close', (code) => {
      if (code === 0 && fs.existsSync(targetMp4)) {
        onProgress(100, 'Video listo');
        resolve();
      } else {
        reject(new Error(stderr.trim() || `No se pudo descargar el video (código ${code})`));
      }
    });
  });

  return targetMp4;
}

export function findCachedAudioPath(videoId: string): string | null {
  const { tracksDir } = getUserDataDirs();
  for (const ext of ['m4a', 'webm', 'opus', 'mp3']) {
    const p = path.join(tracksDir, `${videoId}.${ext}`);
    if (fs.existsSync(p) && fs.statSync(p).size > 10_000) {
      return p;
    }
  }
  return null;
}

export function getCachedStreamUrls(videoId: string): ResolvedStreamUrls | null {
  const cached = streamUrlCache.get(videoId);
  if (cached && Date.now() < cached.expiresAt) {
    return cached;
  }
  if (cached) streamUrlCache.delete(videoId);
  return null;
}

function detectAudioExt(streamUrl: string): string {
  if (/mime=audio%2Fwebm|mime=audio\/webm/i.test(streamUrl)) return 'webm';
  if (/mime=audio%2Fogg|mime=audio\/ogg/i.test(streamUrl)) return 'opus';
  return 'm4a';
}

export async function resolveStreamUrls(videoId: string): Promise<ResolvedStreamUrls> {
  const cached = getCachedStreamUrls(videoId);
  if (cached) return cached;

  const inflight = inflightResolves.get(videoId);
  if (inflight) return inflight;

  const promise = (async (): Promise<ResolvedStreamUrls> => {
    const url = `https://www.youtube.com/watch?v=${videoId}`;
    let lines: string[] = [];

    try {
      const out = await runYtDlp([
        '-g',
        '-f',
        'bestaudio[ext=m4a]/bestaudio[ext=webm]/bestaudio,bestvideo[height<=480][ext=mp4]/best[height<=480][ext=mp4]/bestvideo[height<=720][ext=mp4]',
        '--no-playlist',
        '--no-warnings',
        url,
      ]);
      lines = out
        .split(/\r?\n/)
        .map((l) => l.trim())
        .filter((l) => l.startsWith('http'));
    } catch {
      const out = await runYtDlp([
        '-g',
        '-f',
        'bestaudio[ext=m4a]/bestaudio/best',
        '--no-playlist',
        '--no-warnings',
        url,
      ]);
      lines = out
        .split(/\r?\n/)
        .map((l) => l.trim())
        .filter((l) => l.startsWith('http'));
    }

    if (lines.length === 0) {
      throw new Error('No se pudo obtener la transmisión de YouTube para esta canción.');
    }

    const audioUrl = lines[0];
    const resolved: ResolvedStreamUrls = {
      audioUrl,
      audioExt: detectAudioExt(audioUrl),
      videoUrl: lines[1],
      expiresAt: Date.now() + STREAM_TTL_MS,
    };
    streamUrlCache.set(videoId, resolved);
    return resolved;
  })();

  inflightResolves.set(videoId, promise);
  try {
    return await promise;
  } finally {
    inflightResolves.delete(videoId);
  }
}

function downloadStreamToFile(
  streamUrl: string,
  destPath: string,
  redirectsLeft = 6
): Promise<void> {
  return new Promise((resolve, reject) => {
    if (redirectsLeft <= 0) {
      return reject(new Error('Demasiadas redirecciones al guardar audio en caché'));
    }
    const client = streamUrl.startsWith('https:') ? https : http;
    const req = client.get(
      streamUrl,
      {
        headers: {
          'User-Agent':
            'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
        },
      },
      (res) => {
        if (
          res.statusCode &&
          res.statusCode >= 300 &&
          res.statusCode < 400 &&
          res.headers.location
        ) {
          res.resume();
          const next = new URL(res.headers.location, streamUrl).toString();
          return resolve(downloadStreamToFile(next, destPath, redirectsLeft - 1));
        }
        if (res.statusCode !== 200 && res.statusCode !== 206) {
          res.resume();
          return reject(new Error(`HTTP ${res.statusCode} al descargar audio`));
        }

        const tmpPath = `${destPath}.tmp`;
        const file = fs.createWriteStream(tmpPath);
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

export function cacheAudioInBackground(
  videoId: string,
  audioUrl: string,
  audioExt: string
): Promise<string> {
  const existing = findCachedAudioPath(videoId);
  if (existing) return Promise.resolve(existing);

  const inflight = inflightCacheDownloads.get(videoId);
  if (inflight) return inflight;

  const { tracksDir } = getUserDataDirs();
  const destPath = path.join(tracksDir, `${videoId}.${audioExt}`);

  const p = downloadStreamToFile(audioUrl, destPath)
    .then(() => destPath)
    .finally(() => {
      inflightCacheDownloads.delete(videoId);
    });

  inflightCacheDownloads.set(videoId, p);
  return p;
}

export async function prepareTrackFast(
  videoId: string,
  onProgress: (pct: number, stage: string) => void
): Promise<{ audioPath: string; cached: boolean; hasVideoStream: boolean }> {
  const existing = findCachedAudioPath(videoId);
  if (existing) {
    onProgress(100, 'Listo desde caché local');
    return { audioPath: existing, cached: true, hasVideoStream: true };
  }

  onProgress(25, 'Conectando transmisión rápida...');
  const urls = await resolveStreamUrls(videoId);
  const { tracksDir } = getUserDataDirs();
  const targetPath = path.join(tracksDir, `${videoId}.${urls.audioExt}`);

  // Start background caching without blocking playback start
  cacheAudioInBackground(videoId, urls.audioUrl, urls.audioExt).catch(() => {});

  onProgress(100, 'Listo para reproducir');
  return {
    audioPath: targetPath,
    cached: false,
    hasVideoStream: Boolean(urls.videoUrl),
  };
}

export async function ensureAudioCached(videoId: string): Promise<string> {
  const existing = findCachedAudioPath(videoId);
  if (existing) return existing;

  const inflight = inflightCacheDownloads.get(videoId);
  if (inflight) {
    try {
      return await inflight;
    } catch {
      // Fallback below
    }
  }

  try {
    const urls = await resolveStreamUrls(videoId);
    return await cacheAudioInBackground(videoId, urls.audioUrl, urls.audioExt);
  } catch {
    return downloadTrack(videoId, () => {});
  }
}

export async function prefetchTrack(videoId: string): Promise<void> {
  if (!videoId || findCachedAudioPath(videoId)) return;
  try {
    const urls = await resolveStreamUrls(videoId);
    cacheAudioInBackground(videoId, urls.audioUrl, urls.audioExt).catch(() => {});
  } catch {
    // Silent prefetch failure is harmless
  }
}
