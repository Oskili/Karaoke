import { contextBridge, ipcRenderer, webUtils } from 'electron';
import {
  AppSettings,
  ExternalPlaylist,
  ExternalTrack,
  LinkedAccountInfo,
  PartyState,
  ProgressEvent,
  QueueItem,
  RemoteCommand,
  Track,
  UpdateStatusEvent,
  YtDlpInfo,
} from '../src/types/karaoke';

const api = {
  searchYouTube: (query: string, mode: 'original' | 'karaoke') =>
    ipcRenderer.invoke('youtube:search', query, mode),
  downloadTrack: (meta: {
    id: string;
    title: string;
    artist: string;
    duration: number;
    thumbnail: string;
  }) => ipcRenderer.invoke('youtube:downloadTrack', meta),
  downloadVideo: (videoId: string) => ipcRenderer.invoke('youtube:downloadVideo', videoId),
  prefetchTrack: (videoId: string): Promise<void> =>
    ipcRenderer.invoke('youtube:prefetchTrack', videoId),

  fetchLyrics: (title: string, artist: string, duration?: number) =>
    ipcRenderer.invoke('lyrics:fetch', title, artist, duration),
  searchLyricsManual: (query: string) => ipcRenderer.invoke('lyrics:searchManual', query),

  separateVocals: (trackId: string, audioPath: string) =>
    ipcRenderer.invoke('ai:separateVocals', trackId, audioPath),

  openLocalFileDialog: () => ipcRenderer.invoke('local:openFileDialog'),
  registerDroppedFile: (file: File) => {
    const filePath = webUtils.getPathForFile(file);
    return ipcRenderer.invoke('local:registerPath', filePath);
  },
  openLrcDialog: () => ipcRenderer.invoke('local:openLrcDialog'),

  listLibrary: (): Promise<Track[]> => ipcRenderer.invoke('library:list'),
  getMediaUrls: (track: Track) => ipcRenderer.invoke('library:getMediaUrls', track),
  updateTrack: (id: string, patch: Partial<Track>) =>
    ipcRenderer.invoke('library:updateTrack', id, patch),
  deleteTrack: (id: string) => ipcRenderer.invoke('library:deleteTrack', id),

  getSettings: (): Promise<AppSettings> => ipcRenderer.invoke('settings:get'),
  updateSettings: (patch: Partial<AppSettings>): Promise<AppSettings> =>
    ipcRenderer.invoke('settings:update', patch),

  getPartyState: (): Promise<PartyState> => ipcRenderer.invoke('party:getState'),
  updatePartyPlayback: (patch: Record<string, unknown>) =>
    ipcRenderer.invoke('party:updatePlayback', patch),
  setPartyQueue: (queue: QueueItem[]) => ipcRenderer.invoke('party:setQueue', queue),

  toggleFullscreen: (): Promise<boolean> => ipcRenderer.invoke('window:toggleFullscreen'),
  openExternal: (url: string): Promise<void> => ipcRenderer.invoke('system:openExternal', url),

  // Accounts: Spotify & YouTube
  getAccountsStatus: (): Promise<{ spotify: LinkedAccountInfo; youtube: LinkedAccountInfo }> =>
    ipcRenderer.invoke('accounts:getStatus'),
  startSpotifyAuth: (clientId: string): Promise<void> =>
    ipcRenderer.invoke('accounts:startSpotifyAuth', clientId),
  disconnectSpotify: () => ipcRenderer.invoke('accounts:disconnectSpotify'),
  getSpotifyPlaylists: (): Promise<ExternalPlaylist[]> =>
    ipcRenderer.invoke('accounts:getSpotifyPlaylists'),
  getSpotifyTracks: (playlistId: string): Promise<ExternalTrack[]> =>
    ipcRenderer.invoke('accounts:getSpotifyTracks', playlistId),

  startYouTubeAuth: (clientId: string, clientSecret?: string): Promise<void> =>
    ipcRenderer.invoke('accounts:startYouTubeAuth', clientId, clientSecret),
  disconnectYouTube: () => ipcRenderer.invoke('accounts:disconnectYouTube'),
  getYouTubePlaylists: (): Promise<ExternalPlaylist[]> =>
    ipcRenderer.invoke('accounts:getYouTubePlaylists'),
  getYouTubeTracks: (playlistId: string): Promise<ExternalTrack[]> =>
    ipcRenderer.invoke('accounts:getYouTubeTracks', playlistId),

  importExternalUrl: (url: string): Promise<{ playlist: ExternalPlaylist; tracks: ExternalTrack[] }> =>
    ipcRenderer.invoke('accounts:importUrl', url),
  importYouTubeBrowserLiked: (
    browser: 'firefox' | 'edge' | 'chrome'
  ): Promise<{ playlist: ExternalPlaylist; tracks: ExternalTrack[] }> =>
    ipcRenderer.invoke('accounts:importYouTubeBrowserLiked', browser),
  getImportedPlaylists: (): Promise<
    Array<{ playlist: ExternalPlaylist; tracks: ExternalTrack[]; importedAt: number }>
  > => ipcRenderer.invoke('accounts:getImportedPlaylists'),
  deleteImportedPlaylist: (playlistId: string): Promise<boolean> =>
    ipcRenderer.invoke('accounts:deleteImportedPlaylist', playlistId),
  resolveAndDownloadExternalTrack: (extTrack: ExternalTrack, preferKaraoke = false) =>
    ipcRenderer.invoke('accounts:resolveAndDownload', extTrack, preferKaraoke),

  // Updater
  getAppVersion: (): Promise<string> => ipcRenderer.invoke('updater:getAppVersion'),
  getYtDlpInfo: (): Promise<YtDlpInfo> => ipcRenderer.invoke('updater:getYtDlpInfo'),
  updateYtDlp: (): Promise<YtDlpInfo> => ipcRenderer.invoke('updater:updateYtDlp'),
  getUpdateFeedUrl: (): Promise<string> => ipcRenderer.invoke('updater:getFeedUrl'),
  setUpdateFeedUrl: (url: string): Promise<string> => ipcRenderer.invoke('updater:setFeedUrl', url),
  checkAppUpdate: (feedInput?: string): Promise<UpdateStatusEvent> =>
    ipcRenderer.invoke('updater:checkAppUpdate', feedInput),
  downloadAppUpdate: (): Promise<void> => ipcRenderer.invoke('updater:downloadAppUpdate'),
  installAppUpdate: (): Promise<void> => ipcRenderer.invoke('updater:installAppUpdate'),

  onDownloadProgress: (cb: (evt: ProgressEvent) => void) => {
    const handler = (_e: unknown, payload: ProgressEvent) => cb(payload);
    ipcRenderer.on('download-progress', handler);
    return () => ipcRenderer.removeListener('download-progress', handler);
  },
  onAiProgress: (cb: (evt: ProgressEvent) => void) => {
    const handler = (_e: unknown, payload: ProgressEvent) => cb(payload);
    ipcRenderer.on('ai-progress', handler);
    return () => ipcRenderer.removeListener('ai-progress', handler);
  },
  onPartyState: (cb: (state: PartyState) => void) => {
    const handler = (_e: unknown, payload: PartyState) => cb(payload);
    ipcRenderer.on('party-state', handler);
    return () => ipcRenderer.removeListener('party-state', handler);
  },
  onPartyQueueUpdated: (cb: (queue: QueueItem[]) => void) => {
    const handler = (_e: unknown, payload: QueueItem[]) => cb(payload);
    ipcRenderer.on('party-queue-updated', handler);
    return () => ipcRenderer.removeListener('party-queue-updated', handler);
  },
  onRemoteCommand: (cb: (cmd: RemoteCommand) => void) => {
    const handler = (_e: unknown, payload: RemoteCommand) => cb(payload);
    ipcRenderer.on('remote-command', handler);
    return () => ipcRenderer.removeListener('remote-command', handler);
  },
  onAccountUpdated: (
    cb: (status: { spotify: LinkedAccountInfo; youtube: LinkedAccountInfo }) => void
  ) => {
    const handler = (
      _e: unknown,
      payload: { spotify: LinkedAccountInfo; youtube: LinkedAccountInfo }
    ) => cb(payload);
    ipcRenderer.on('account-updated', handler);
    return () => ipcRenderer.removeListener('account-updated', handler);
  },
  onUpdateStatus: (cb: (evt: UpdateStatusEvent) => void) => {
    const handler = (_e: unknown, payload: UpdateStatusEvent) => cb(payload);
    ipcRenderer.on('update-status', handler);
    return () => ipcRenderer.removeListener('update-status', handler);
  },
  onYtDlpUpdateProgress: (cb: (evt: ProgressEvent) => void) => {
    const handler = (_e: unknown, payload: ProgressEvent) => cb(payload);
    ipcRenderer.on('ytdlp-update-progress', handler);
    return () => ipcRenderer.removeListener('ytdlp-update-progress', handler);
  },
};

contextBridge.exposeInMainWorld('aurasing', api);

export type AuraSingAPI = typeof api;
