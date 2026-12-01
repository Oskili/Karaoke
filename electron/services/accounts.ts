import fs from 'node:fs';
import { ExternalPlaylist, ExternalTrack } from '../../src/types/karaoke';
import { getUserDataDirs } from './paths';

export interface StoredProviderAccount {
  clientId?: string;
  clientSecret?: string;
  accessToken?: string;
  refreshToken?: string;
  expiresAt?: number;
  profile?: {
    id: string;
    displayName: string;
    avatarUrl?: string;
  };
}

export interface ImportedPlaylistEntry {
  playlist: ExternalPlaylist;
  tracks: ExternalTrack[];
  importedAt: number;
}

interface AccountsDatabase {
  spotify: StoredProviderAccount;
  youtube: StoredProviderAccount;
  importedPlaylists: ImportedPlaylistEntry[];
  updateFeedUrl: string;
}

const DEFAULT_DB: AccountsDatabase = {
  spotify: {},
  youtube: {},
  importedPlaylists: [],
  updateFeedUrl: 'Oskili/Karaoke',
};

class AccountsStore {
  private data: AccountsDatabase = {
    spotify: {},
    youtube: {},
    importedPlaylists: [],
    updateFeedUrl: 'Oskili/Karaoke',
  };
  private loaded = false;

  private ensureLoaded() {
    if (this.loaded) return;
    this.loaded = true;
    const { accountsPath } = getUserDataDirs();
    if (!fs.existsSync(accountsPath)) {
      this.save();
      return;
    }
    try {
      const raw = fs.readFileSync(accountsPath, 'utf-8');
      const parsed = JSON.parse(raw) as Partial<AccountsDatabase>;
      this.data = {
        spotify: parsed.spotify ?? {},
        youtube: parsed.youtube ?? {},
        importedPlaylists: Array.isArray(parsed.importedPlaylists) ? parsed.importedPlaylists : [],
        updateFeedUrl: parsed.updateFeedUrl || 'Oskili/Karaoke',
      };
    } catch {
      this.data = { ...DEFAULT_DB, spotify: {}, youtube: {}, importedPlaylists: [] };
    }
  }

  private save() {
    const { accountsPath } = getUserDataDirs();
    const tmpPath = `${accountsPath}.tmp`;
    fs.writeFileSync(tmpPath, JSON.stringify(this.data, null, 2), 'utf-8');
    fs.renameSync(tmpPath, accountsPath);
  }

  getSpotify(): StoredProviderAccount {
    this.ensureLoaded();
    return { ...this.data.spotify };
  }

  setSpotify(patch: Partial<StoredProviderAccount>): StoredProviderAccount {
    this.ensureLoaded();
    this.data.spotify = { ...this.data.spotify, ...patch };
    this.save();
    return this.getSpotify();
  }

  clearSpotify() {
    this.ensureLoaded();
    this.data.spotify = { clientId: this.data.spotify.clientId };
    this.save();
  }

  getYouTube(): StoredProviderAccount {
    this.ensureLoaded();
    return { ...this.data.youtube };
  }

  setYouTube(patch: Partial<StoredProviderAccount>): StoredProviderAccount {
    this.ensureLoaded();
    this.data.youtube = { ...this.data.youtube, ...patch };
    this.save();
    return this.getYouTube();
  }

  clearYouTube() {
    this.ensureLoaded();
    this.data.youtube = {
      clientId: this.data.youtube.clientId,
      clientSecret: this.data.youtube.clientSecret,
    };
    this.save();
  }

  getImportedPlaylists(): ImportedPlaylistEntry[] {
    this.ensureLoaded();
    return [...this.data.importedPlaylists].sort((a, b) => b.importedAt - a.importedAt);
  }

  upsertImportedPlaylist(playlist: ExternalPlaylist, tracks: ExternalTrack[]): ImportedPlaylistEntry {
    this.ensureLoaded();
    const entry: ImportedPlaylistEntry = {
      playlist: { ...playlist, isImported: true, trackCount: tracks.length },
      tracks,
      importedAt: Date.now(),
    };
    const filtered = this.data.importedPlaylists.filter((e) => e.playlist.id !== playlist.id);
    this.data.importedPlaylists = [entry, ...filtered];
    this.save();
    return entry;
  }

  deleteImportedPlaylist(playlistId: string): boolean {
    this.ensureLoaded();
    const before = this.data.importedPlaylists.length;
    this.data.importedPlaylists = this.data.importedPlaylists.filter(
      (e) => e.playlist.id !== playlistId
    );
    this.save();
    return this.data.importedPlaylists.length !== before;
  }

  getUpdateFeedUrl(): string {
    this.ensureLoaded();
    return this.data.updateFeedUrl || 'Oskili/Karaoke';
  }

  setUpdateFeedUrl(url: string) {
    this.ensureLoaded();
    this.data.updateFeedUrl = url.trim();
    this.save();
  }
}

export const accountsStore = new AccountsStore();
