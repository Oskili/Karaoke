import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Check,
  Copy,
  Disc3,
  ExternalLink,
  Heart,
  Link2,
  ListPlus,
  Loader2,
  Music,
  Play,
  Plus,
  RefreshCw,
  Search,
  Sparkles,
  Trash2,
  Unlink,
  Youtube,
} from 'lucide-react';
import { ExternalPlaylist, ExternalTrack, LinkedAccountInfo } from '../types/karaoke';
import { formatTime } from '../utils/lrcParser';

interface AccountsViewProps {
  accounts: { spotify: LinkedAccountInfo; youtube: LinkedAccountInfo } | null;
  onAccountsChanged: (next: { spotify: LinkedAccountInfo; youtube: LinkedAccountInfo }) => void;
  onPlayTrack: (track: ExternalTrack, preferKaraoke: boolean) => void;
  onAddTracksToQueue: (tracks: ExternalTrack[], preferKaraoke: boolean) => void;
  onToast: (msg: string) => void;
}

export const AccountsView: React.FC<AccountsViewProps> = ({
  accounts,
  onAccountsChanged,
  onPlayTrack,
  onAddTracksToQueue,
  onToast,
}) => {
  const [playlists, setPlaylists] = useState<ExternalPlaylist[]>([]);
  const [importedMap, setImportedMap] = useState<Record<string, ExternalTrack[]>>({});
  const [selectedPlaylist, setSelectedPlaylist] = useState<ExternalPlaylist | null>(null);
  const [tracks, setTracks] = useState<ExternalTrack[]>([]);
  const [loadingPlaylists, setLoadingPlaylists] = useState(false);
  const [loadingTracks, setLoadingTracks] = useState(false);

  const [providerFilter, setProviderFilter] = useState<'all' | 'spotify' | 'youtube' | 'imported'>(
    'all'
  );
  const [trackFilter, setTrackFilter] = useState('');
  const [preferKaraoke, setPreferKaraoke] = useState(false);

  // Instant link importer
  const [importUrl, setImportUrl] = useState('');
  const [importing, setImporting] = useState(false);
  const [importingBrowser, setImportingBrowser] = useState<string | null>(null);

  // OAuth setup drawers
  const [setupPanel, setSetupPanel] = useState<'spotify' | 'youtube' | null>(null);
  const [spClientId, setSpClientId] = useState('');
  const [ytClientId, setYtClientId] = useState('');
  const [ytClientSecret, setYtClientSecret] = useState('');
  const [copiedUri, setCopiedUri] = useState<string | null>(null);

  useEffect(() => {
    if (accounts?.spotify.clientId && !spClientId) {
      setSpClientId(accounts.spotify.clientId);
    }
    if (accounts?.youtube.clientId && !ytClientId) {
      setYtClientId(accounts.youtube.clientId);
    }
  }, [accounts, spClientId, ytClientId]);

  const loadAllPlaylists = useCallback(async () => {
    setLoadingPlaylists(true);
    try {
      const combined: ExternalPlaylist[] = [];
      const imp = await window.aurasing.getImportedPlaylists();
      const nextImportedMap: Record<string, ExternalTrack[]> = {};
      for (const entry of imp) {
        combined.push(entry.playlist);
        nextImportedMap[entry.playlist.id] = entry.tracks;
      }
      setImportedMap(nextImportedMap);

      if (accounts?.spotify.connected) {
        try {
          const spLists = await window.aurasing.getSpotifyPlaylists();
          combined.push(...spLists);
        } catch (err) {
          onToast((err as Error).message);
        }
      }

      if (accounts?.youtube.connected) {
        try {
          const ytLists = await window.aurasing.getYouTubePlaylists();
          combined.push(...ytLists);
        } catch (err) {
          onToast((err as Error).message);
        }
      }

      setPlaylists(combined);
      setSelectedPlaylist((prev) => {
        if (prev && combined.some((p) => p.id === prev.id && p.provider === prev.provider)) {
          return prev;
        }
        return combined[0] || null;
      });
    } finally {
      setLoadingPlaylists(false);
    }
  }, [accounts?.spotify.connected, accounts?.youtube.connected, onToast]);

  useEffect(() => {
    loadAllPlaylists();
  }, [loadAllPlaylists]);

  useEffect(() => {
    if (!selectedPlaylist) {
      setTracks([]);
      return;
    }
    if (selectedPlaylist.isImported) {
      setTracks(importedMap[selectedPlaylist.id] || []);
      return;
    }

    let cancelled = false;
    setLoadingTracks(true);
    const fetcher =
      selectedPlaylist.provider === 'spotify'
        ? window.aurasing.getSpotifyTracks(selectedPlaylist.id)
        : window.aurasing.getYouTubeTracks(selectedPlaylist.id);

    fetcher
      .then((list) => {
        if (!cancelled) setTracks(list);
      })
      .catch((err) => {
        if (!cancelled) {
          setTracks([]);
          onToast((err as Error).message);
        }
      })
      .finally(() => {
        if (!cancelled) setLoadingTracks(false);
      });

    return () => {
      cancelled = true;
    };
  }, [importedMap, onToast, selectedPlaylist]);

  const filteredPlaylists = useMemo(() => {
    return playlists.filter((p) => {
      if (providerFilter === 'imported') return p.isImported;
      if (providerFilter === 'spotify') return p.provider === 'spotify';
      if (providerFilter === 'youtube') return p.provider === 'youtube';
      return true;
    });
  }, [playlists, providerFilter]);

  const filteredTracks = useMemo(() => {
    const q = trackFilter.trim().toLowerCase();
    if (!q) return tracks;
    return tracks.filter(
      (t) =>
        t.title.toLowerCase().includes(q) ||
        t.artist.toLowerCase().includes(q) ||
        (t.album || '').toLowerCase().includes(q)
    );
  }, [trackFilter, tracks]);

  const handleImportUrl = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!importUrl.trim()) return;
    setImporting(true);
    try {
      const res = await window.aurasing.importExternalUrl(importUrl.trim());
      setImportUrl('');
      await loadAllPlaylists();
      setSelectedPlaylist(res.playlist);
      onToast(`Importada "${res.playlist.name}" (${res.tracks.length} canciones)`);
    } catch (err) {
      onToast((err as Error).message || 'No se pudo importar el enlace');
    } finally {
      setImporting(false);
    }
  };

  const handleImportBrowserLikes = async (browser: 'firefox' | 'edge' | 'chrome') => {
    setImportingBrowser(browser);
    try {
      const res = await window.aurasing.importYouTubeBrowserLiked(browser);
      await loadAllPlaylists();
      setSelectedPlaylist(res.playlist);
      onToast(`Importadas ${res.tracks.length} canciones de tus Me gusta (${browser})`);
    } catch (err) {
      onToast((err as Error).message);
    } finally {
      setImportingBrowser(null);
    }
  };

  const copyRedirect = async (uri: string) => {
    await navigator.clipboard.writeText(uri);
    setCopiedUri(uri);
    setTimeout(() => setCopiedUri(null), 1800);
  };

  return (
    <div className="mx-auto flex h-full max-w-6xl flex-col overflow-hidden px-6 py-5">
      {/* Header */}
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-2xl font-extrabold tracking-tight text-white">
            Mis Cuentas y Playlists
          </h2>
          <p className="mt-0.5 text-xs text-white/60">
            Vincula Spotify o YouTube, o pega cualquier enlace de playlist para cantar tus canciones guardadas.
          </p>
        </div>
        <button
          onClick={loadAllPlaylists}
          disabled={loadingPlaylists}
          className="flex items-center gap-1.5 rounded-xl border border-white/15 bg-white/10 px-3.5 py-2 text-xs font-semibold text-white hover:bg-white/15"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${loadingPlaylists ? 'animate-spin' : ''}`} />
          Actualizar listas
        </button>
      </div>

      {/* Account Cards */}
      <div className="mb-4 grid grid-cols-1 gap-3 md:grid-cols-2">
        {/* Spotify Card */}
        <div className="rounded-2xl border border-white/12 bg-white/[0.06] p-4 backdrop-blur-xl">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-500/20 text-emerald-400">
                <Disc3 className="h-5 w-5" />
              </div>
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <span className="text-sm font-bold text-white">Spotify</span>
                  {accounts?.spotify.connected && (
                    <span className="rounded-full bg-emerald-500/20 px-2 py-0.5 text-[10px] font-bold text-emerald-300">
                      Conectado
                    </span>
                  )}
                </div>
                <div className="truncate text-xs text-white/60">
                  {accounts?.spotify.connected
                    ? accounts.spotify.displayName || 'Cuenta vinculada'
                    : 'Tus Me gusta y playlists privadas'}
                </div>
              </div>
            </div>

            {accounts?.spotify.connected ? (
              <button
                onClick={async () => {
                  const next = await window.aurasing.disconnectSpotify();
                  onAccountsChanged(next);
                  onToast('Cuenta de Spotify desvinculada');
                }}
                className="flex items-center gap-1.5 rounded-xl border border-white/12 bg-white/10 px-3 py-1.5 text-xs font-semibold text-white/80 hover:bg-red-500/20 hover:text-red-200"
              >
                <Unlink className="h-3.5 w-3.5" />
                Desconectar
              </button>
            ) : (
              <button
                onClick={() => setSetupPanel(setupPanel === 'spotify' ? null : 'spotify')}
                className="rounded-xl bg-emerald-500 px-3.5 py-2 text-xs font-bold text-black transition hover:bg-emerald-400"
              >
                {setupPanel === 'spotify' ? 'Ocultar guía' : 'Vincular cuenta'}
              </button>
            )}
          </div>

          {setupPanel === 'spotify' && !accounts?.spotify.connected && accounts && (
            <div className="mt-3 space-y-2.5 border-t border-white/10 pt-3 text-xs">
              <div className="text-white/75">
                1. Crea una app gratuita en{' '}
                <button
                  onClick={() =>
                    window.aurasing.openExternal('https://developer.spotify.com/dashboard')
                  }
                  className="inline-flex items-center gap-1 font-bold text-emerald-300 underline"
                >
                  Spotify Developer Dashboard <ExternalLink className="h-3 w-3" />
                </button>{' '}
                y agrega esta Redirect URI:
              </div>
              <div className="flex items-center gap-2 rounded-xl bg-black/45 px-3 py-2">
                <code className="flex-1 truncate font-mono text-[11px] text-emerald-200">
                  {accounts.spotify.redirectUri}
                </code>
                <button
                  onClick={() => copyRedirect(accounts.spotify.redirectUri)}
                  className="flex items-center gap-1 rounded-lg bg-white/10 px-2 py-1 text-[11px] font-semibold hover:bg-white/20"
                >
                  {copiedUri === accounts.spotify.redirectUri ? (
                    <Check className="h-3 w-3 text-emerald-400" />
                  ) : (
                    <Copy className="h-3 w-3" />
                  )}
                  Copiar
                </button>
              </div>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={spClientId}
                  onChange={(e) => setSpClientId(e.target.value)}
                  placeholder="Pega tu Spotify Client ID..."
                  className="flex-1 rounded-xl border border-white/15 bg-black/45 px-3 py-2 text-xs text-white outline-none"
                />
                <button
                  onClick={async () => {
                    try {
                      await window.aurasing.startSpotifyAuth(spClientId);
                      onToast('Se abrió el navegador para autorizar Spotify');
                    } catch (err) {
                      onToast((err as Error).message);
                    }
                  }}
                  className="rounded-xl bg-emerald-500 px-4 py-2 font-bold text-black hover:bg-emerald-400"
                >
                  Autorizar
                </button>
              </div>
            </div>
          )}
        </div>

        {/* YouTube Card */}
        <div className="rounded-2xl border border-white/12 bg-white/[0.06] p-4 backdrop-blur-xl">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-red-500/20 text-red-400">
                <Youtube className="h-5 w-5" />
              </div>
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <span className="text-sm font-bold text-white">YouTube / YT Music</span>
                  {accounts?.youtube.connected && (
                    <span className="rounded-full bg-red-500/20 px-2 py-0.5 text-[10px] font-bold text-red-300">
                      Conectado
                    </span>
                  )}
                </div>
                <div className="truncate text-xs text-white/60">
                  {accounts?.youtube.connected
                    ? accounts.youtube.displayName || 'Cuenta vinculada'
                    : 'Tus listas guardadas y videos que te gustan'}
                </div>
              </div>
            </div>

            {accounts?.youtube.connected ? (
              <button
                onClick={async () => {
                  const next = await window.aurasing.disconnectYouTube();
                  onAccountsChanged(next);
                  onToast('Cuenta de YouTube desvinculada');
                }}
                className="flex items-center gap-1.5 rounded-xl border border-white/12 bg-white/10 px-3 py-1.5 text-xs font-semibold text-white/80 hover:bg-red-500/20 hover:text-red-200"
              >
                <Unlink className="h-3.5 w-3.5" />
                Desconectar
              </button>
            ) : (
              <button
                onClick={() => setSetupPanel(setupPanel === 'youtube' ? null : 'youtube')}
                className="rounded-xl bg-red-500 px-3.5 py-2 text-xs font-bold text-white transition hover:bg-red-400"
              >
                {setupPanel === 'youtube' ? 'Ocultar guía' : 'Vincular cuenta'}
              </button>
            )}
          </div>

          {setupPanel === 'youtube' && !accounts?.youtube.connected && accounts && (
            <div className="mt-3 space-y-2.5 border-t border-white/10 pt-3 text-xs">
              <div className="text-white/75">
                1. Crea credenciales OAuth (App web) en{' '}
                <button
                  onClick={() =>
                    window.aurasing.openExternal('https://console.cloud.google.com/apis/credentials')
                  }
                  className="inline-flex items-center gap-1 font-bold text-red-300 underline"
                >
                  Google Cloud Console <ExternalLink className="h-3 w-3" />
                </button>{' '}
                con YouTube Data API v3 y esta Redirect URI:
              </div>
              <div className="flex items-center gap-2 rounded-xl bg-black/45 px-3 py-2">
                <code className="flex-1 truncate font-mono text-[11px] text-red-200">
                  {accounts.youtube.redirectUri}
                </code>
                <button
                  onClick={() => copyRedirect(accounts.youtube.redirectUri)}
                  className="flex items-center gap-1 rounded-lg bg-white/10 px-2 py-1 text-[11px] font-semibold hover:bg-white/20"
                >
                  {copiedUri === accounts.youtube.redirectUri ? (
                    <Check className="h-3 w-3 text-emerald-400" />
                  ) : (
                    <Copy className="h-3 w-3" />
                  )}
                  Copiar
                </button>
              </div>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                <input
                  type="text"
                  value={ytClientId}
                  onChange={(e) => setYtClientId(e.target.value)}
                  placeholder="Google Client ID..."
                  className="rounded-xl border border-white/15 bg-black/45 px-3 py-2 text-xs text-white outline-none"
                />
                <input
                  type="password"
                  value={ytClientSecret}
                  onChange={(e) => setYtClientSecret(e.target.value)}
                  placeholder="Client Secret (si es App web)..."
                  className="rounded-xl border border-white/15 bg-black/45 px-3 py-2 text-xs text-white outline-none"
                />
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 text-[11px] text-white/60">
                  <span>O importar Me Gusta de navegador:</span>
                  {(['firefox', 'edge', 'chrome'] as const).map((b) => (
                    <button
                      key={b}
                      disabled={Boolean(importingBrowser)}
                      onClick={() => handleImportBrowserLikes(b)}
                      className="rounded-lg bg-white/10 px-2 py-1 font-semibold capitalize text-white hover:bg-white/20"
                    >
                      {importingBrowser === b ? '...' : b}
                    </button>
                  ))}
                </div>
                <button
                  onClick={async () => {
                    try {
                      await window.aurasing.startYouTubeAuth(ytClientId, ytClientSecret);
                      onToast('Se abrió el navegador para autorizar YouTube');
                    } catch (err) {
                      onToast((err as Error).message);
                    }
                  }}
                  className="rounded-xl bg-red-500 px-4 py-2 font-bold text-white hover:bg-red-400"
                >
                  Autorizar
                </button>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Instant Playlist URL Importer */}
      <form
        onSubmit={handleImportUrl}
        className="mb-4 flex flex-col gap-2 rounded-2xl border border-white/12 bg-black/35 p-3 backdrop-blur-xl sm:flex-row sm:items-center"
      >
        <div className="flex flex-1 items-center gap-2.5 px-1">
          <Link2 className="h-4 w-4 shrink-0 text-[#fa2d6d]" />
          <input
            type="text"
            value={importUrl}
            onChange={(e) => setImportUrl(e.target.value)}
            placeholder="Importador rápido (sin login): pega enlace de playlist de Spotify, YouTube o YT Music..."
            className="w-full bg-transparent text-xs text-white placeholder-white/45 outline-none"
          />
        </div>
        <button
          type="submit"
          disabled={importing}
          className="flex items-center justify-center gap-1.5 rounded-xl bg-gradient-to-r from-[#fa2d6d] to-[#7c3aed] px-4 py-2 text-xs font-bold text-white transition hover:scale-[1.02] disabled:opacity-60"
        >
          {importing ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Plus className="h-3.5 w-3.5" />}
          Importar playlist
        </button>
      </form>

      {/* Two-Column Explorer */}
      <div className="grid min-h-0 flex-1 grid-cols-1 gap-4 lg:grid-cols-12">
        {/* Left: Playlists */}
        <div className="flex min-h-0 flex-col rounded-2xl border border-white/10 bg-white/[0.04] p-3 lg:col-span-4">
          <div className="mb-2.5 flex flex-wrap gap-1">
            {[
              { id: 'all', label: 'Todas' },
              { id: 'spotify', label: 'Spotify' },
              { id: 'youtube', label: 'YouTube' },
              { id: 'imported', label: 'Importadas' },
            ].map((f) => (
              <button
                key={f.id}
                onClick={() => setProviderFilter(f.id as typeof providerFilter)}
                className={`rounded-full px-2.5 py-1 text-[11px] font-bold transition ${
                  providerFilter === f.id
                    ? 'bg-white text-black'
                    : 'bg-white/5 text-white/65 hover:text-white'
                }`}
              >
                {f.label}
              </button>
            ))}
          </div>

          <div className="flex-1 space-y-1.5 overflow-y-auto pr-1">
            {filteredPlaylists.length === 0 ? (
              <div className="py-12 text-center text-xs text-white/45">
                Conecta Spotify/YouTube arriba o pega un enlace de playlist para empezar.
              </div>
            ) : (
              filteredPlaylists.map((pl) => {
                const active = selectedPlaylist?.id === pl.id && selectedPlaylist?.provider === pl.provider;
                return (
                  <div
                    key={`${pl.provider}-${pl.id}`}
                    onClick={() => setSelectedPlaylist(pl)}
                    className={`group flex cursor-pointer items-center gap-2.5 rounded-xl p-2 transition ${
                      active ? 'bg-white/15' : 'hover:bg-white/8'
                    }`}
                  >
                    {pl.isLikedCollection ? (
                      <div
                        className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-lg ${
                          pl.provider === 'spotify'
                            ? 'bg-gradient-to-br from-emerald-500 to-teal-700'
                            : 'bg-gradient-to-br from-red-500 to-pink-600'
                        }`}
                      >
                        <Heart className="h-4 w-4 fill-white text-white" />
                      </div>
                    ) : pl.thumbnail ? (
                      <img
                        src={pl.thumbnail}
                        alt=""
                        className="h-10 w-10 shrink-0 rounded-lg object-cover"
                      />
                    ) : (
                      <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-white/10">
                        <Music className="h-4 w-4 text-white/60" />
                      </div>
                    )}

                    <div className="min-w-0 flex-1">
                      <div className="truncate text-xs font-bold text-white">{pl.name}</div>
                      <div className="flex items-center gap-1.5 text-[10px] text-white/55">
                        <span
                          className={
                            pl.provider === 'spotify' ? 'text-emerald-300' : 'text-red-300'
                          }
                        >
                          {pl.provider === 'spotify' ? 'Spotify' : 'YouTube'}
                        </span>
                        {pl.trackCount > 0 && <span>· {pl.trackCount} canciones</span>}
                      </div>
                    </div>

                    {pl.isImported && (
                      <button
                        onClick={async (e) => {
                          e.stopPropagation();
                          await window.aurasing.deleteImportedPlaylist(pl.id);
                          loadAllPlaylists();
                        }}
                        title="Eliminar playlist importada"
                        className="rounded-lg p-1 text-white/35 opacity-0 transition hover:bg-red-500/20 hover:text-red-300 group-hover:opacity-100"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                );
              })
            )}
          </div>
        </div>

        {/* Right: Tracks */}
        <div className="flex min-h-0 flex-col rounded-2xl border border-white/10 bg-white/[0.04] p-4 lg:col-span-8">
          {!selectedPlaylist ? (
            <div className="flex flex-1 flex-col items-center justify-center text-center text-white/45">
              <Disc3 className="mb-2 h-10 w-10 opacity-40" />
              <p className="text-sm font-semibold text-white/70">Selecciona una playlist</p>
              <p className="mt-1 text-xs">
                Aquí verás todas las canciones listas para cantar o añadir a la cola.
              </p>
            </div>
          ) : (
            <>
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2 border-b border-white/10 pb-3">
                <div className="min-w-0">
                  <h3 className="truncate text-base font-extrabold text-white">
                    {selectedPlaylist.name}
                  </h3>
                  <p className="text-[11px] text-white/55">
                    {tracks.length} canciones cargadas
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  {/* Original vs Karaoke switch for Spotify / resolved tracks */}
                  <div className="inline-flex rounded-full border border-white/12 bg-black/40 p-0.5 text-[11px]">
                    <button
                      onClick={() => setPreferKaraoke(false)}
                      className={`rounded-full px-2.5 py-1 font-bold ${
                        !preferKaraoke ? 'bg-white text-black' : 'text-white/65'
                      }`}
                    >
                      Original
                    </button>
                    <button
                      onClick={() => setPreferKaraoke(true)}
                      className={`flex items-center gap-1 rounded-full px-2.5 py-1 font-bold ${
                        preferKaraoke
                          ? 'bg-gradient-to-r from-[#fa2d6d] to-[#7c3aed] text-white'
                          : 'text-white/65'
                      }`}
                    >
                      <Sparkles className="h-2.5 w-2.5" />
                      Karaoke
                    </button>
                  </div>

                  {filteredTracks.length > 0 && (
                    <button
                      onClick={() => onAddTracksToQueue(filteredTracks, preferKaraoke)}
                      className="flex items-center gap-1.5 rounded-xl bg-white/12 px-3 py-1.5 text-xs font-semibold text-white hover:bg-white/20"
                    >
                      <ListPlus className="h-3.5 w-3.5" />
                      Añadir todo a cola
                    </button>
                  )}
                </div>
              </div>

              <div className="relative mb-3">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-white/40" />
                <input
                  type="text"
                  value={trackFilter}
                  onChange={(e) => setTrackFilter(e.target.value)}
                  placeholder="Filtrar canciones en esta lista..."
                  className="w-full rounded-xl border border-white/10 bg-black/35 py-2 pl-9 pr-3 text-xs text-white placeholder-white/40 outline-none"
                />
              </div>

              {loadingTracks ? (
                <div className="flex flex-1 items-center justify-center">
                  <Loader2 className="h-8 w-8 animate-spin text-[#fa2d6d]" />
                </div>
              ) : (
                <div className="flex-1 space-y-2 overflow-y-auto pr-1">
                  {filteredTracks.map((t) => (
                    <div
                      key={t.id}
                      className="flex items-center gap-3 rounded-xl border border-white/8 bg-white/[0.04] p-2.5 transition hover:bg-white/[0.09]"
                    >
                      {t.thumbnail ? (
                        <img
                          src={t.thumbnail}
                          alt=""
                          className="h-10 w-10 shrink-0 rounded-lg object-cover"
                        />
                      ) : (
                        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-white/10">
                          <Music className="h-4 w-4 text-white/55" />
                        </div>
                      )}

                      <div className="min-w-0 flex-1">
                        <div className="truncate text-xs font-bold text-white">{t.title}</div>
                        <div className="truncate text-[11px] text-white/55">
                          {t.artist}
                          {t.duration > 0 ? ` · ${formatTime(t.duration)}` : ''}
                        </div>
                      </div>

                      <div className="flex shrink-0 items-center gap-1.5">
                        <button
                          onClick={() => onAddTracksToQueue([t], preferKaraoke)}
                          title="Agregar a la cola"
                          className="rounded-lg bg-white/10 p-2 text-white/80 hover:bg-white/20"
                        >
                          <Plus className="h-3.5 w-3.5" />
                        </button>
                        <button
                          onClick={() => onPlayTrack(t, preferKaraoke)}
                          className="flex items-center gap-1 rounded-lg bg-white px-3 py-1.5 text-xs font-bold text-black hover:scale-105"
                        >
                          <Play className="h-3 w-3 fill-current" />
                          Cantar
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
};
