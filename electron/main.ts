import { app, BrowserWindow, dialog, ipcMain, session, shell } from 'electron';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import {
  AppSettings,
  ExternalTrack,
  LinkedAccountInfo,
  LocalFilePayload,
  QueueItem,
  RemoteCommand,
  Track,
} from '../src/types/karaoke';
import { accountsStore } from './services/accounts';
import { libraryStore } from './services/library';
import { fetchLyrics, searchLyricsManual } from './services/lyrics';
import { partyServer } from './services/partyServer';
import {
  getSpotifyPlaylists,
  getSpotifyPlaylistTracks,
  handleSpotifyCallback,
  importSpotifyUrl,
  startSpotifyAuth,
} from './services/spotify';
import {
  checkForAppUpdate,
  downloadAppUpdate,
  getYtDlpInfo,
  initAppUpdater,
  installAppUpdate,
  updateYtDlp,
} from './services/updater';
import {
  cleanMediaTitle,
  ensureAudioCached,
  parseTitleAndArtist,
  prefetchTrack,
  prepareTrackFast,
  resolveStreamUrls,
  searchYouTube,
} from './services/youtube';
import {
  getYouTubeAccountPlaylists,
  getYouTubeAccountPlaylistTracks,
  handleYouTubeCallback,
  importYouTubeLikedFromBrowser,
  importYouTubePlaylistUrl,
  startYouTubeAuth,
} from './services/youtubeAccount';
import { separateVocalsAI } from './services/vocalAI';

let mainWindow: BrowserWindow | null = null;

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1360,
    height: 860,
    minWidth: 1024,
    minHeight: 680,
    backgroundColor: '#050506',
    titleBarStyle: 'hidden',
    titleBarOverlay: {
      color: '#00000000',
      symbolColor: '#ffffff',
      height: 36,
    },
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false,
    },
  });

  const devUrl = process.env.VITE_DEV_SERVER_URL;
  if (devUrl) {
    mainWindow.loadURL(devUrl);
  } else {
    mainWindow.loadFile(path.join(__dirname, '..', 'dist', 'index.html'));
  }

  mainWindow.on('closed', () => {
    mainWindow = null;
  });
}

function sendToRenderer(channel: string, payload: unknown) {
  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.webContents.send(channel, payload);
  }
}

async function importLocalMediaFile(filePath: string): Promise<LocalFilePayload> {
  const ext = path.extname(filePath).toLowerCase();
  const baseName = path.basename(filePath, ext);
  const parsed = parseTitleAndArtist(baseName, '');
  let title = parsed.title;
  let artist = parsed.artist === 'Artista Desconocido' ? 'Archivo Local' : parsed.artist;
  let duration = 0;

  try {
    const mm = (await import('music-metadata')) as unknown as {
      parseFile?: (
        p: string,
        opts?: { duration?: boolean }
      ) => Promise<{
        common?: { title?: string; artist?: string };
        format?: { duration?: number };
      }>;
    };
    if (mm.parseFile) {
      const meta = await mm.parseFile(filePath, { duration: true });
      if (meta.common?.title) title = cleanMediaTitle(meta.common.title);
      if (meta.common?.artist) artist = meta.common.artist;
      if (meta.format?.duration) duration = Math.round(meta.format.duration);
    }
  } catch {
    // Fallback to filename metadata
  }

  // Look for sidecar .lrc next to file
  let lrcContent: string | undefined;
  const sidecarLrc = path.join(path.dirname(filePath), `${baseName}.lrc`);
  if (fs.existsSync(sidecarLrc)) {
    lrcContent = fs.readFileSync(sidecarLrc, 'utf-8');
  }

  return {
    filePath,
    title,
    artist,
    duration,
    isVideo: ['.mp4', '.webm', '.mkv'].includes(ext),
    lrcContent,
  };
}

function registerIpcHandlers() {
  ipcMain.handle('youtube:search', async (_e, query: string, mode: 'original' | 'karaoke') => {
    return searchYouTube(query, mode);
  });

  ipcMain.handle('youtube:downloadTrack', async (_e, meta: {
    id: string;
    title: string;
    artist: string;
    duration: number;
    thumbnail: string;
  }) => {
    const prep = await prepareTrackFast(meta.id, (pct, stage) => {
      sendToRenderer('download-progress', { trackId: meta.id, pct, stage });
    });

    const existing = libraryStore.getTrack(meta.id);
    const saved = libraryStore.upsertTrack({
      id: meta.id,
      source: 'youtube',
      title: meta.title,
      artist: meta.artist,
      duration: meta.duration,
      thumbnail: meta.thumbnail,
      audioPath: prep.audioPath,
      videoPath: existing?.videoPath,
      stems: existing?.stems,
      lyricOffsetSec: existing?.lyricOffsetSec ?? 0,
      customLyrics: existing?.customLyrics,
      lastPlayedAt: Date.now(),
      playCount: (existing?.playCount ?? 0) + 1,
      favorite: existing?.favorite ?? false,
    });

    return {
      track: saved,
      mediaUrl: partyServer.getTrackMediaUrl(saved.id),
      instrumentalUrl: saved.stems ? partyServer.getStemMediaUrl(saved.id, 'instrumental') : undefined,
      vocalsUrl: saved.stems ? partyServer.getStemMediaUrl(saved.id, 'vocals') : undefined,
      videoUrl: partyServer.getVideoMediaUrl(saved.id),
    };
  });

  ipcMain.handle('youtube:downloadVideo', async (_e, videoId: string) => {
    await resolveStreamUrls(videoId);
    return {
      videoUrl: partyServer.getVideoMediaUrl(videoId),
    };
  });

  ipcMain.handle('youtube:prefetchTrack', (_e, videoId: string) => {
    prefetchTrack(videoId);
  });

  ipcMain.handle('lyrics:fetch', async (_e, title: string, artist: string, duration?: number) => {
    return fetchLyrics(title, artist, duration);
  });

  ipcMain.handle('lyrics:searchManual', async (_e, query: string) => {
    return searchLyricsManual(query);
  });

  ipcMain.handle('ai:separateVocals', async (_e, trackId: string, audioPath: string) => {
    const readyAudioPath =
      audioPath && fs.existsSync(audioPath) ? audioPath : await ensureAudioCached(trackId);
    const stems = await separateVocalsAI(trackId, readyAudioPath, (pct, stage, message) => {
      sendToRenderer('ai-progress', { trackId, pct, stage, message });
    });
    return {
      stems,
      instrumentalUrl: partyServer.getStemMediaUrl(trackId, 'instrumental'),
      vocalsUrl: partyServer.getStemMediaUrl(trackId, 'vocals'),
    };
  });

  ipcMain.handle('local:openFileDialog', async () => {
    const result = await dialog.showOpenDialog(mainWindow!, {
      title: 'Seleccionar canción o video de karaoke',
      properties: ['openFile'],
      filters: [
        {
          name: 'Audio y Video',
          extensions: ['mp3', 'wav', 'm4a', 'flac', 'ogg', 'aac', 'mp4', 'webm'],
        },
      ],
    });
    if (result.canceled || result.filePaths.length === 0) return null;
    const payload = await importLocalMediaFile(result.filePaths[0]);
    const localId = crypto.createHash('sha1').update(payload.filePath).digest('hex').slice(0, 16);
    const mediaUrl = partyServer.registerLocalFile(localId, payload.filePath);

    const existing = libraryStore.getTrack(localId);
    const saved = libraryStore.upsertTrack({
      id: localId,
      source: 'local',
      title: payload.title,
      artist: payload.artist,
      duration: payload.duration || existing?.duration || 0,
      thumbnail: existing?.thumbnail || '',
      audioPath: payload.filePath,
      videoPath: payload.isVideo ? payload.filePath : existing?.videoPath,
      stems: existing?.stems,
      lyricOffsetSec: existing?.lyricOffsetSec ?? 0,
      customLyrics: payload.lrcContent ?? existing?.customLyrics,
      lastPlayedAt: Date.now(),
      playCount: (existing?.playCount ?? 0) + 1,
      favorite: existing?.favorite ?? false,
    });

    return {
      track: saved,
      mediaUrl,
      isVideo: payload.isVideo,
      instrumentalUrl: saved.stems ? partyServer.getStemMediaUrl(saved.id, 'instrumental') : undefined,
      vocalsUrl: saved.stems ? partyServer.getStemMediaUrl(saved.id, 'vocals') : undefined,
    };
  });

  ipcMain.handle('local:registerPath', async (_e, filePath: string) => {
    const ext = path.extname(filePath).toLowerCase();
    if (ext === '.lrc') {
      return { isLrc: true, content: fs.readFileSync(filePath, 'utf-8') };
    }
    const payload = await importLocalMediaFile(filePath);
    const localId = crypto.createHash('sha1').update(payload.filePath).digest('hex').slice(0, 16);
    const mediaUrl = partyServer.registerLocalFile(localId, payload.filePath);
    const existing = libraryStore.getTrack(localId);
    const saved = libraryStore.upsertTrack({
      id: localId,
      source: 'local',
      title: payload.title,
      artist: payload.artist,
      duration: payload.duration || existing?.duration || 0,
      thumbnail: existing?.thumbnail || '',
      audioPath: payload.filePath,
      videoPath: payload.isVideo ? payload.filePath : existing?.videoPath,
      stems: existing?.stems,
      lyricOffsetSec: existing?.lyricOffsetSec ?? 0,
      customLyrics: payload.lrcContent ?? existing?.customLyrics,
      lastPlayedAt: Date.now(),
      playCount: (existing?.playCount ?? 0) + 1,
      favorite: existing?.favorite ?? false,
    });
    return {
      isLrc: false,
      track: saved,
      mediaUrl,
      isVideo: payload.isVideo,
      instrumentalUrl: saved.stems ? partyServer.getStemMediaUrl(saved.id, 'instrumental') : undefined,
      vocalsUrl: saved.stems ? partyServer.getStemMediaUrl(saved.id, 'vocals') : undefined,
    };
  });

  ipcMain.handle('local:openLrcDialog', async () => {
    const result = await dialog.showOpenDialog(mainWindow!, {
      title: 'Cargar archivo de letra (.lrc)',
      properties: ['openFile'],
      filters: [{ name: 'Letras LRC / Texto', extensions: ['lrc', 'txt'] }],
    });
    if (result.canceled || result.filePaths.length === 0) return null;
    return fs.readFileSync(result.filePaths[0], 'utf-8');
  });

  ipcMain.handle('library:list', () => libraryStore.getAllTracks());

  ipcMain.handle('library:getMediaUrls', (_e, track: Track) => {
    let mediaUrl = partyServer.getTrackMediaUrl(track.id);
    if (track.source === 'local') {
      mediaUrl = partyServer.registerLocalFile(track.id, track.audioPath);
    }
    return {
      mediaUrl,
      instrumentalUrl: track.stems ? partyServer.getStemMediaUrl(track.id, 'instrumental') : undefined,
      vocalsUrl: track.stems ? partyServer.getStemMediaUrl(track.id, 'vocals') : undefined,
      videoUrl:
        track.source === 'local'
          ? track.videoPath && fs.existsSync(track.videoPath)
            ? mediaUrl
            : undefined
          : partyServer.getVideoMediaUrl(track.id),
    };
  });

  ipcMain.handle('library:updateTrack', (_e, id: string, patch: Partial<Track>) => {
    return libraryStore.updateTrackPatch(id, patch);
  });

  ipcMain.handle('library:deleteTrack', (_e, id: string) => {
    return libraryStore.deleteTrack(id);
  });

  ipcMain.handle('settings:get', () => libraryStore.getSettings());
  ipcMain.handle('settings:update', (_e, patch: Partial<AppSettings>) => {
    return libraryStore.updateSettings(patch);
  });

  ipcMain.handle('party:getState', () => partyServer.getPartyState());
  ipcMain.handle('party:updatePlayback', (_e, patch) => {
    partyServer.updatePlaybackState(patch);
  });
  ipcMain.handle('party:setQueue', (_e, queue: QueueItem[]) => {
    partyServer.setQueue(queue);
  });

  ipcMain.handle('window:toggleFullscreen', () => {
    if (!mainWindow) return false;
    const next = !mainWindow.isFullScreen();
    mainWindow.setFullScreen(next);
    return next;
  });

  ipcMain.handle('system:openExternal', async (_e, url: string) => {
    if (/^https?:\/\//i.test(url)) {
      await shell.openExternal(url);
    }
  });

  // === Accounts: Spotify & YouTube ===
  const buildAccountStatus = (): { spotify: LinkedAccountInfo; youtube: LinkedAccountInfo } => {
    const sp = accountsStore.getSpotify();
    const yt = accountsStore.getYouTube();
    return {
      spotify: {
        provider: 'spotify',
        connected: Boolean(sp.accessToken),
        displayName: sp.profile?.displayName,
        avatarUrl: sp.profile?.avatarUrl,
        clientId: sp.clientId,
        redirectUri: partyServer.getOAuthRedirectUri('spotify'),
      },
      youtube: {
        provider: 'youtube',
        connected: Boolean(yt.accessToken),
        displayName: yt.profile?.displayName,
        avatarUrl: yt.profile?.avatarUrl,
        clientId: yt.clientId,
        hasClientSecret: Boolean(yt.clientSecret),
        redirectUri: partyServer.getOAuthRedirectUri('youtube'),
      },
    };
  };

  ipcMain.handle('accounts:getStatus', () => buildAccountStatus());

  ipcMain.handle('accounts:startSpotifyAuth', async (_e, clientId: string) => {
    await startSpotifyAuth(clientId, () => {
      sendToRenderer('account-updated', buildAccountStatus());
    });
  });

  ipcMain.handle('accounts:disconnectSpotify', () => {
    accountsStore.clearSpotify();
    const status = buildAccountStatus();
    sendToRenderer('account-updated', status);
    return status;
  });

  ipcMain.handle('accounts:getSpotifyPlaylists', () => getSpotifyPlaylists());
  ipcMain.handle('accounts:getSpotifyTracks', (_e, playlistId: string) =>
    getSpotifyPlaylistTracks(playlistId)
  );

  ipcMain.handle('accounts:startYouTubeAuth', async (_e, clientId: string, clientSecret?: string) => {
    await startYouTubeAuth(clientId, clientSecret, () => {
      sendToRenderer('account-updated', buildAccountStatus());
    });
  });

  ipcMain.handle('accounts:disconnectYouTube', () => {
    accountsStore.clearYouTube();
    const status = buildAccountStatus();
    sendToRenderer('account-updated', status);
    return status;
  });

  ipcMain.handle('accounts:getYouTubePlaylists', () => getYouTubeAccountPlaylists());
  ipcMain.handle('accounts:getYouTubeTracks', (_e, playlistId: string) =>
    getYouTubeAccountPlaylistTracks(playlistId)
  );

  ipcMain.handle('accounts:importUrl', async (_e, rawUrl: string) => {
    const url = rawUrl.trim();
    if (/open\.spotify\.com/i.test(url)) {
      return importSpotifyUrl(url);
    }
    if (/(youtube\.com|youtu\.be|music\.youtube\.com)/i.test(url)) {
      return importYouTubePlaylistUrl(url);
    }
    throw new Error('Pega un enlace válido de playlist/álbum de Spotify o YouTube.');
  });

  ipcMain.handle(
    'accounts:importYouTubeBrowserLiked',
    (_e, browser: 'firefox' | 'edge' | 'chrome') => importYouTubeLikedFromBrowser(browser)
  );

  ipcMain.handle('accounts:getImportedPlaylists', () => accountsStore.getImportedPlaylists());
  ipcMain.handle('accounts:deleteImportedPlaylist', (_e, playlistId: string) =>
    accountsStore.deleteImportedPlaylist(playlistId)
  );

  ipcMain.handle(
    'accounts:resolveAndDownload',
    async (_e, extTrack: ExternalTrack, preferKaraoke = false) => {
      let videoId = extTrack.youtubeId;
      if (!videoId) {
        const q = `${extTrack.artist} - ${extTrack.title}`.trim();
        const candidates = await searchYouTube(q, preferKaraoke ? 'karaoke' : 'original');
        if (candidates.length === 0) {
          throw new Error(`No se encontró audio en YouTube para "${extTrack.title}".`);
        }
        if (extTrack.duration > 0) {
          const sorted = [...candidates].sort((a, b) => {
            const da = a.duration > 0 ? Math.abs(a.duration - extTrack.duration) : 9999;
            const db = b.duration > 0 ? Math.abs(b.duration - extTrack.duration) : 9999;
            return da - db;
          });
          videoId = sorted[0].id;
        } else {
          videoId = candidates[0].id;
        }
      }

      const prep = await prepareTrackFast(videoId, (pct, stage) => {
        sendToRenderer('download-progress', { trackId: videoId!, pct, stage });
      });

      const existing = libraryStore.getTrack(videoId);
      const saved = libraryStore.upsertTrack({
        id: videoId,
        source: extTrack.provider === 'spotify' ? 'spotify' : 'youtube',
        title: extTrack.title,
        artist: extTrack.artist,
        duration: extTrack.duration || existing?.duration || 0,
        thumbnail: extTrack.thumbnail || existing?.thumbnail || `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`,
        audioPath: prep.audioPath,
        videoPath: existing?.videoPath,
        stems: existing?.stems,
        lyricOffsetSec: existing?.lyricOffsetSec ?? 0,
        customLyrics: existing?.customLyrics,
        lastPlayedAt: Date.now(),
        playCount: (existing?.playCount ?? 0) + 1,
        favorite: existing?.favorite ?? false,
      });

      return {
        track: saved,
        mediaUrl: partyServer.getTrackMediaUrl(saved.id),
        instrumentalUrl: saved.stems
          ? partyServer.getStemMediaUrl(saved.id, 'instrumental')
          : undefined,
        vocalsUrl: saved.stems ? partyServer.getStemMediaUrl(saved.id, 'vocals') : undefined,
        videoUrl: partyServer.getVideoMediaUrl(saved.id),
      };
    }
  );

  // === Updater ===
  ipcMain.handle('updater:getAppVersion', () => app.getVersion());
  ipcMain.handle('updater:getYtDlpInfo', () => getYtDlpInfo());
  ipcMain.handle('updater:updateYtDlp', async () => {
    return updateYtDlp((pct, message) => {
      sendToRenderer('ytdlp-update-progress', { trackId: 'yt-dlp', pct, stage: message });
    });
  });
  ipcMain.handle('updater:getFeedUrl', () => accountsStore.getUpdateFeedUrl());
  ipcMain.handle('updater:setFeedUrl', (_e, url: string) => {
    accountsStore.setUpdateFeedUrl(url);
    return accountsStore.getUpdateFeedUrl();
  });
  ipcMain.handle('updater:checkAppUpdate', (_e, feedInput?: string) =>
    checkForAppUpdate(feedInput)
  );
  ipcMain.handle('updater:downloadAppUpdate', () => downloadAppUpdate());
  ipcMain.handle('updater:installAppUpdate', () => installAppUpdate());
}

app.whenReady().then(async () => {
  session.defaultSession.setPermissionRequestHandler((_webContents, permission, callback) => {
    if (permission === 'media') {
      callback(true);
      return;
    }
    callback(false);
  });

  partyServer.configureCallbacks({
    onQueueChanged: (queue) => sendToRenderer('party-queue-updated', queue),
    onRemoteCommand: (cmd: RemoteCommand) => sendToRenderer('remote-command', cmd),
    onStateBroadcast: (state) => sendToRenderer('party-state', state),
  });

  partyServer.registerOAuthHandler('spotify', handleSpotifyCallback);
  partyServer.registerOAuthHandler('youtube', handleYouTubeCallback);

  initAppUpdater((evt) => sendToRenderer('update-status', evt));

  await partyServer.start(4578);
  registerIpcHandlers();
  createWindow();

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on('window-all-closed', async () => {
  await partyServer.stop();
  if (process.platform !== 'darwin') {
    app.quit();
  }
});
