import fs from 'node:fs';
import { AppSettings, Track } from '../../src/types/karaoke';
import { getUserDataDirs } from './paths';

interface LibraryDatabase {
  tracks: Record<string, Track>;
  settings: AppSettings;
}

const DEFAULT_SETTINGS: AppSettings = {
  vocalGuideDefault: 0.25,
  micVolume: 0.85,
  reverbAmount: 0.28,
  echoAmount: 0.14,
  showPitchOverlay: true,
  showVideoBackground: false,
  showVisualizer: true,
  lyricFontScale: 1.0,
};

class LibraryStore {
  private data: LibraryDatabase = {
    tracks: {},
    settings: { ...DEFAULT_SETTINGS },
  };
  private loaded = false;

  private ensureLoaded() {
    if (this.loaded) return;
    this.loaded = true;
    const { libraryPath } = getUserDataDirs();
    if (!fs.existsSync(libraryPath)) {
      this.save();
      return;
    }
    try {
      const raw = fs.readFileSync(libraryPath, 'utf-8');
      const parsed = JSON.parse(raw) as Partial<LibraryDatabase>;
      this.data = {
        tracks: parsed.tracks ?? {},
        settings: { ...DEFAULT_SETTINGS, ...(parsed.settings ?? {}) },
      };
    } catch {
      this.data = {
        tracks: {},
        settings: { ...DEFAULT_SETTINGS },
      };
    }
  }

  private save() {
    const { libraryPath } = getUserDataDirs();
    const tmpPath = `${libraryPath}.tmp`;
    fs.writeFileSync(tmpPath, JSON.stringify(this.data, null, 2), 'utf-8');
    fs.renameSync(tmpPath, libraryPath);
  }

  getAllTracks(): Track[] {
    this.ensureLoaded();
    return Object.values(this.data.tracks).sort((a, b) => b.lastPlayedAt - a.lastPlayedAt);
  }

  getTrack(id: string): Track | undefined {
    this.ensureLoaded();
    return this.data.tracks[id];
  }

  upsertTrack(track: Track): Track {
    this.ensureLoaded();
    const existing = this.data.tracks[track.id];
    const merged: Track = existing
      ? {
          ...existing,
          ...track,
          stems: track.stems ?? existing.stems,
          videoPath: track.videoPath ?? existing.videoPath,
          customLyrics: track.customLyrics ?? existing.customLyrics,
          lyricOffsetSec:
            typeof track.lyricOffsetSec === 'number'
              ? track.lyricOffsetSec
              : existing.lyricOffsetSec,
          favorite:
            typeof track.favorite === 'boolean' ? track.favorite : existing.favorite,
        }
      : track;
    this.data.tracks[track.id] = merged;
    this.save();
    return merged;
  }

  updateTrackPatch(id: string, patch: Partial<Track>): Track | null {
    this.ensureLoaded();
    const existing = this.data.tracks[id];
    if (!existing) return null;
    const updated = { ...existing, ...patch };
    this.data.tracks[id] = updated;
    this.save();
    return updated;
  }

  deleteTrack(id: string): boolean {
    this.ensureLoaded();
    if (!this.data.tracks[id]) return false;
    delete this.data.tracks[id];
    this.save();
    return true;
  }

  getSettings(): AppSettings {
    this.ensureLoaded();
    return { ...this.data.settings };
  }

  updateSettings(patch: Partial<AppSettings>): AppSettings {
    this.ensureLoaded();
    this.data.settings = { ...this.data.settings, ...patch };
    this.save();
    return { ...this.data.settings };
  }
}

export const libraryStore = new LibraryStore();
