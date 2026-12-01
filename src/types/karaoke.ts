export type TrackSource = 'youtube' | 'local' | 'spotify';
export type ExternalProvider = 'spotify' | 'youtube';

export interface StemPaths {
  instrumentalPath: string;
  vocalsPath: string;
}

export interface Track {
  id: string;
  source: TrackSource;
  title: string;
  artist: string;
  duration: number;
  thumbnail: string;
  audioPath: string;
  videoPath?: string;
  stems?: StemPaths;
  lyricOffsetSec: number;
  customLyrics?: string;
  lastPlayedAt: number;
  playCount: number;
  favorite: boolean;
}

export interface SearchResult {
  id: string;
  title: string;
  artist: string;
  channel: string;
  duration: number;
  thumbnail: string;
  url: string;
  isKaraokeQuery: boolean;
}

export interface QueueItem {
  queueId: string;
  trackId: string;
  source: TrackSource;
  title: string;
  artist: string;
  duration: number;
  thumbnail: string;
  url?: string;
  localPath?: string;
  singerName: string;
  addedAt: number;
  preferKaraoke?: boolean;
}

export interface LyricWord {
  time: number;
  endTime: number;
  text: string;
}

export interface LyricLine {
  index: number;
  time: number;
  endTime: number;
  text: string;
  words: LyricWord[];
}

export interface LyricsCandidate {
  id: number;
  trackName: string;
  artistName: string;
  albumName?: string;
  duration: number;
  syncedLyrics: string | null;
  plainLyrics: string | null;
}

export interface LyricsResult {
  bestMatch: LyricsCandidate | null;
  candidates: LyricsCandidate[];
}

export interface AppSettings {
  vocalGuideDefault: number;
  micVolume: number;
  reverbAmount: number;
  echoAmount: number;
  showPitchOverlay: boolean;
  showVideoBackground: boolean;
  showVisualizer: boolean;
  lyricFontScale?: number;
}

export interface ProgressEvent {
  trackId: string;
  pct: number;
  stage: string;
  message?: string;
}

export interface PartyState {
  port: number;
  ip: string;
  remoteUrl: string;
  qrDataUrl: string;
  connectedClients: number;
  currentTrack: {
    id: string;
    title: string;
    artist: string;
    thumbnail: string;
    duration: number;
    hasStems: boolean;
  } | null;
  currentTime: number;
  playing: boolean;
  vocalGuide: number;
  pitchSemitones: number;
  tempo: number;
  activeLineIndex: number;
  lyricsLines: Array<{ time: number; text: string }>;
  queue: QueueItem[];
}

export interface RemoteCommand {
  action:
    | 'play'
    | 'pause'
    | 'toggle'
    | 'next'
    | 'prev'
    | 'seek'
    | 'vocalGuide'
    | 'pitch'
    | 'tempo'
    | 'cheer'
    | 'playQueueItem';
  value?: number | string;
}

export interface ScoreSummary {
  totalScore: number;
  accuracyPct: number;
  maxCombo: number;
  grade: 'S' | 'A' | 'B' | 'C';
  hitFrames: number;
  totalVocalFrames: number;
}

export interface LocalFilePayload {
  filePath: string;
  title: string;
  artist: string;
  duration: number;
  isVideo: boolean;
  lrcContent?: string;
}

export interface LinkedAccountInfo {
  provider: ExternalProvider;
  connected: boolean;
  displayName?: string;
  avatarUrl?: string;
  clientId?: string;
  hasClientSecret?: boolean;
  redirectUri: string;
}

export interface ExternalPlaylist {
  id: string;
  provider: ExternalProvider;
  name: string;
  description?: string;
  thumbnail: string;
  trackCount: number;
  isLikedCollection?: boolean;
  isImported?: boolean;
  sourceUrl?: string;
}

export interface ExternalTrack {
  id: string;
  provider: ExternalProvider;
  title: string;
  artist: string;
  album?: string;
  duration: number;
  thumbnail: string;
  youtubeId?: string;
  externalUrl?: string;
}

export interface UpdateStatusEvent {
  status:
    | 'idle'
    | 'checking'
    | 'available'
    | 'not-available'
    | 'downloading'
    | 'downloaded'
    | 'error'
    | 'dev';
  version?: string;
  progress?: number;
  message?: string;
}

export interface YtDlpInfo {
  version: string;
  path: string;
  isUserCopy: boolean;
}
