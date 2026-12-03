import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { motion } from 'framer-motion';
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
    <div className="mx-auto flex h-full w-full max-w-6xl flex-col overflow-hidden px-8 py-6">
      {/* Header */}
      <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="font-serif text-4xl italic tracking-tight text-white">Cuentas y Listas</h2>
          <p className="mt-1 text-xs text-white/50">
            Vincula Spotify o YouTube, o pega cualquier enlace de playlist para cantar tus canciones guardadas.
          </p>
        </div>
        <button
          onClick={loadAllPlaylists}
          disabled={loadingPlaylists}
          className="flex items-center gap-1.5 text-xs font-semibold text-white/65 transition hover:text-white disabled:opacity-50"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${loadingPlaylists ? 'animate-spin' : ''}`} />
          Actualizar listas
        </button>
      </div>

      {/* Flat Connection Strip (hairline separated, zero card boxes) */}
      <div className="grid grid-cols-1 gap-4 border-y border-white/[0.08] py-3.5 md:grid-cols-2 md:gap-0 md:divide-x md:divide-white/[0.08]">
        {/* Spotify */}
        <div className="flex items-center justify-between gap-3 md:pr-6">
          <div className="flex min-w-0 items-center gap-3">
            <Disc3
              className={`h-5 w-5 shrink-0 ${
                accounts?.spotify.connected ? 'text-emerald-400' : 'text-white/55'
              }`}
            />
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <span className="text-sm font-semibold text-white">Spotify</span>
                {accounts?.spotify.connected && (
                  <span className="flex items-center gap-1 text-[11px] font-medium text-emerald-400">
                    <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
                    Conectado
                  </span>
                )}
              </div>
              <div className="truncate text-xs text-white/45">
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
              className="flex shrink-0 items-center gap-1.5 text-xs font-medium text-white/55 transition hover:text-rose-300"
            >
              <Unlink className="h-3.5 w-3.5" />
              Desconectar
            </button>
          ) : (
            <button
              onClick={() => setSetupPanel(setupPanel === 'spotify' ? null : 'spotify')}
              className={`shrink-0 rounded-full px-4 py-1.5 text-xs font-bold transition ${
                setupPanel === 'spotify'
                  ? 'border border-white/25 text-white'
                  : 'bg-white text-black hover:scale-105'
              }`}
            >
              {setupPanel === 'spotify' ? 'Ocultar guía' : 'Vincular'}
            </button>
          )}
        </div>

        {/* YouTube */}
        <div className="flex items-center justify-between gap-3 md:pl-6">
          <div className="flex min-w-0 items-center gap-3">
            <Youtube
              className={`h-5 w-5 shrink-0 ${
                accounts?.youtube.connected ? 'text-rose-400' : 'text-white/55'
              }`}
            />
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <span className="text-sm font-semibold text-white">YouTube / YT Music</span>
                {accounts?.youtube.connected && (
                  <span className="flex items-center gap-1 text-[11px] font-medium text-emerald-400">
                    <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
                    Conectado
                  </span>
                )}
              </div>
              <div className="truncate text-xs text-white/45">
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
              className="flex shrink-0 items-center gap-1.5 text-xs font-medium text-white/55 transition hover:text-rose-300"
            >
              <Unlink className="h-3.5 w-3.5" />
              Desconectar
            </button>
          ) : (
            <button
              onClick={() => setSetupPanel(setupPanel === 'youtube' ? null : 'youtube')}
              className={`shrink-0 rounded-full px-4 py-1.5 text-xs font-bold transition ${
                setupPanel === 'youtube'
                  ? 'border border-white/25 text-white'
                  : 'bg-white text-black hover:scale-105'
              }`}
            >
              {setupPanel === 'youtube' ? 'Ocultar guía' : 'Vincular'}
            </button>
          )}
        </div>
      </div>

      {/* Inline Flat OAuth Disclosure Band */}
      {setupPanel === 'spotify' && !accounts?.spotify.connected && accounts && (
        <div className="space-y-3 border-b border-white/[0.08] py-4 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-2 text-white/70">
            <span>
              1. Crea una app gratuita en{' '}
              <button
                onClick={() =>
                  window.aurasing.openExternal('https://developer.spotify.com/dashboard')
                }
                className="inline-flex items-center gap-1 font-semibold text-white underline"
              >
                Spotify Developer Dashboard <ExternalLink className="h-3 w-3" />
              </button>{' '}
              y agrega esta Redirect URI:
            </span>
            <div className="flex items-center gap-2 font-mono text-[11px] text-white/80">
              <code className="truncate">{accounts.spotify.redirectUri}</code>
              <button
                onClick={() => copyRedirect(accounts.spotify.redirectUri)}
                className="flex items-center gap-1 text-white/60 transition hover:text-white"
              >
                {copiedUri === accounts.spotify.redirectUri ? (
                  <Check className="h-3 w-3 text-emerald-400" />
                ) : (
                  <Copy className="h-3 w-3" />
                )}
                Copiar
              </button>
            </div>
          </div>

          <div className="flex items-center gap-4">
            <input
              type="text"
              value={spClientId}
              onChange={(e) => setSpClientId(e.target.value)}
              placeholder="Pega tu Spotify Client ID..."
              className="flex-1 border-b border-white/15 bg-transparent py-1.5 text-xs text-white placeholder-white/35 outline-none focus:border-white"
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
              className="rounded-full bg-white px-4 py-1.5 text-xs font-bold text-black transition hover:scale-105"
            >
              Autorizar Spotify
            </button>
          </div>
        </div>
      )}

      {setupPanel === 'youtube' && !accounts?.youtube.connected && accounts && (
        <div className="space-y-3 border-b border-white/[0.08] py-4 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-2 text-white/70">
            <span>
              1. Crea credenciales OAuth (App web) en{' '}
              <button
                onClick={() =>
                  window.aurasing.openExternal('https://console.cloud.google.com/apis/credentials')
                }
                className="inline-flex items-center gap-1 font-semibold text-white underline"
              >
                Google Cloud Console <ExternalLink className="h-3 w-3" />
              </button>{' '}
              con YouTube Data API v3 y esta Redirect URI:
            </span>
            <div className="flex items-center gap-2 font-mono text-[11px] text-white/80">
              <code className="truncate">{accounts.youtube.redirectUri}</code>
              <button
                onClick={() => copyRedirect(accounts.youtube.redirectUri)}
                className="flex items-center gap-1 text-white/60 transition hover:text-white"
              >
                {copiedUri === accounts.youtube.redirectUri ? (
                  <Check className="h-3 w-3 text-emerald-400" />
                ) : (
                  <Copy className="h-3 w-3" />
                )}
                Copiar
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <input
              type="text"
              value={ytClientId}
              onChange={(e) => setYtClientId(e.target.value)}
              placeholder="Google Client ID..."
              className="border-b border-white/15 bg-transparent py-1.5 text-xs text-white placeholder-white/35 outline-none focus:border-white"
            />
            <input
              type="password"
              value={ytClientSecret}
              onChange={(e) => setYtClientSecret(e.target.value)}
              placeholder="Client Secret (si es App web)..."
              className="border-b border-white/15 bg-transparent py-1.5 text-xs text-white placeholder-white/35 outline-none focus:border-white"
            />
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
            <div className="flex items-center gap-3 text-[11px] text-white/50">
              <span>O importar Me gusta del navegador:</span>
              {(['firefox', 'edge', 'chrome'] as const).map((b) => (
                <button
                  key={b}
                  disabled={Boolean(importingBrowser)}
                  onClick={() => handleImportBrowserLikes(b)}
                  className="border-b border-white/20 capitalize text-white/80 transition hover:border-white hover:text-white"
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
              className="rounded-full bg-white px-4 py-1.5 text-xs font-bold text-black transition hover:scale-105"
            >
              Autorizar YouTube
            </button>
          </div>
        </div>
      )}

      {/* Flat URL Importer */}
      <form
        onSubmit={handleImportUrl}
        className="flex flex-col gap-2 border-b border-white/[0.08] py-3 sm:flex-row sm:items-center"
      >
        <div className="flex flex-1 items-center gap-2.5">
          <Link2 className="h-4 w-4 shrink-0 text-white/45" />
          <input
            type="text"
            value={importUrl}
            onChange={(e) => setImportUrl(e.target.value)}
            placeholder="Importador rápido (sin login): pega enlace de playlist de Spotify, YouTube o YT Music..."
            className="w-full bg-transparent text-xs text-white placeholder-white/35 outline-none"
          />
        </div>
        <button
          type="submit"
          disabled={importing}
          className="flex shrink-0 items-center justify-center gap-1.5 rounded-full bg-white px-4 py-1.5 text-xs font-bold text-black transition hover:scale-105 disabled:opacity-50"
        >
          {importing ? (
            <Loader2 className="h-3.5 w-3.5 animate-spin" />
          ) : (
            <Plus className="h-3.5 w-3.5" />
          )}
          Importar
        </button>
      </form>

      {/* Open Split-Pane Explorer (divided strictly by hairline) */}
      <div className="grid min-h-0 flex-1 grid-cols-1 pt-4 lg:grid-cols-12">
        {/* Left Pane: Playlists */}
        <div className="flex min-h-0 flex-col lg:col-span-4 lg:border-r lg:border-white/[0.07] lg:pr-5">
          <div className="mb-3 flex items-center gap-4 border-b border-white/[0.07]">
            {[
              { id: 'all', label: 'Todas' },
              { id: 'spotify', label: 'Spotify' },
              { id: 'youtube', label: 'YouTube' },
              { id: 'imported', label: 'Importadas' },
            ].map((f) => {
              const active = providerFilter === f.id;
              return (
                <button
                  key={f.id}
                  onClick={() => setProviderFilter(f.id as typeof providerFilter)}
                  className={`relative pb-2 text-[11px] font-semibold transition ${
                    active ? 'text-white' : 'text-white/45 hover:text-white/80'
                  }`}
                >
                  {f.label}
                  {active && (
                    <motion.span
                      layoutId="accounts-provider-underline"
                      transition={{ type: 'spring', stiffness: 460, damping: 34 }}
                      className="absolute inset-x-0 bottom-0 h-[2px] bg-white"
                    />
                  )}
                </button>
              );
            })}
          </div>

          <div className="flex-1 space-y-1 overflow-y-auto pr-1">
            {filteredPlaylists.length === 0 ? (
              <div className="py-12 text-center text-xs text-white/40">
                Conecta Spotify/YouTube arriba o pega un enlace de playlist para empezar.
              </div>
            ) : (
              filteredPlaylists.map((pl) => {
                const active =
                  selectedPlaylist?.id === pl.id && selectedPlaylist?.provider === pl.provider;
                return (
                  <div
                    key={`${pl.provider}-${pl.id}`}
                    onClick={() => setSelectedPlaylist(pl)}
                    className={`group flex cursor-pointer items-center gap-2.5 border-l-2 py-2 pl-3 pr-1 transition ${
                      active
                        ? 'border-white text-white'
                        : 'border-transparent text-white/55 hover:text-white'
                    }`}
                  >
                    {pl.isLikedCollection ? (
                      <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-md bg-white/[0.08]">
                        <Heart className="h-4 w-4 fill-white text-white" />
                      </div>
                    ) : pl.thumbnail ? (
                      <img
                        src={pl.thumbnail}
                        alt=""
                        className="h-9 w-9 shrink-0 rounded-md object-cover"
                      />
                    ) : (
                      <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-md bg-white/[0.06]">
                        <Music className="h-4 w-4 text-white/50" />
                      </div>
                    )}

                    <div className="min-w-0 flex-1">
                      <div className="truncate text-xs font-semibold">{pl.name}</div>
                      <div className="flex items-center gap-1.5 text-[10px] text-white/45">
                        <span
                          className={
                            pl.provider === 'spotify' ? 'text-emerald-400' : 'text-rose-400'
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
                        className="p-1 text-white/30 opacity-0 transition hover:text-rose-300 group-hover:opacity-100"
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

        {/* Right Pane: Tracks */}
        <div className="flex min-h-0 flex-col pt-4 lg:col-span-8 lg:pl-6 lg:pt-0">
          {!selectedPlaylist ? (
            <div className="flex flex-1 flex-col items-center justify-center text-center text-white/40">
              <Disc3 className="mb-2 h-9 w-9 opacity-35" />
              <p className="font-serif text-2xl italic text-white/70">Selecciona una playlist</p>
              <p className="mt-1 text-xs">
                Aquí verás todas las canciones listas para cantar o añadir a la cola.
              </p>
            </div>
          ) : (
            <>
              <div className="mb-3 flex flex-wrap items-center justify-between gap-3 border-b border-white/[0.08] pb-3">
                <div className="min-w-0">
                  <h3 className="truncate text-lg font-bold text-white">{selectedPlaylist.name}</h3>
                  <p className="font-mono text-[11px] text-white/45">
                    {tracks.length} canciones cargadas
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-5">
                  {/* Underline Original vs Karaoke Switch */}
                  <div className="flex items-center gap-3 text-xs">
                    <button
                      onClick={() => setPreferKaraoke(false)}
                      className={`border-b-2 pb-0.5 font-semibold transition ${
                        !preferKaraoke
                          ? 'border-white text-white'
                          : 'border-transparent text-white/45 hover:text-white'
                      }`}
                    >
                      Original
                    </button>
                    <button
                      onClick={() => setPreferKaraoke(true)}
                      className={`flex items-center gap-1 border-b-2 pb-0.5 font-semibold transition ${
                        preferKaraoke
                          ? 'border-white text-white'
                          : 'border-transparent text-white/45 hover:text-white'
                      }`}
                    >
                      <Sparkles className="h-3 w-3" />
                      Karaoke
                    </button>
                  </div>

                  {filteredTracks.length > 0 && (
                    <button
                      onClick={() => onAddTracksToQueue(filteredTracks, preferKaraoke)}
                      className="flex items-center gap-1.5 text-xs font-semibold text-white/75 transition hover:text-white"
                    >
                      <ListPlus className="h-3.5 w-3.5" />
                      Añadir todo
                    </button>
                  )}
                </div>
              </div>

              {/* Flat Bottom-Bordered Track Filter */}
              <div className="relative mb-2 border-b border-white/[0.08]">
                <Search className="pointer-events-none absolute left-0 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-white/35" />
                <input
                  type="text"
                  value={trackFilter}
                  onChange={(e) => setTrackFilter(e.target.value)}
                  placeholder="Filtrar canciones en esta lista..."
                  className="w-full bg-transparent py-2 pl-6 pr-2 text-xs text-white placeholder-white/35 outline-none"
                />
              </div>

              {loadingTracks ? (
                <div className="flex flex-1 items-center justify-center">
                  <Loader2 className="h-7 w-7 animate-spin text-white/70" />
                </div>
              ) : (
                <div className="flex-1 divide-y divide-white/[0.06] overflow-y-auto pr-1">
                  {filteredTracks.map((t, idx) => (
                    <div
                      key={t.id}
                      className="flex items-center gap-3 px-1 py-2.5 transition hover:bg-white/[0.04]"
                    >
                      <span className="w-6 shrink-0 font-mono text-[11px] tabular-nums text-white/30">
                        {String(idx + 1).padStart(2, '0')}
                      </span>

                      {t.thumbnail ? (
                        <img
                          src={t.thumbnail}
                          alt=""
                          className="h-9 w-9 shrink-0 rounded-md object-cover"
                        />
                      ) : (
                        <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-md bg-white/[0.06]">
                          <Music className="h-4 w-4 text-white/50" />
                        </div>
                      )}

                      <div className="min-w-0 flex-1">
                        <div className="truncate text-xs font-semibold text-white">{t.title}</div>
                        <div className="truncate text-[11px] text-white/45">
                          {t.artist}
                          {t.duration > 0 ? ` · ${formatTime(t.duration)}` : ''}
                        </div>
                      </div>

                      <div className="flex shrink-0 items-center gap-1.5">
                        <button
                          onClick={() => onAddTracksToQueue([t], preferKaraoke)}
                          title="Agregar a la cola"
                          className="p-1.5 text-white/45 transition hover:text-white"
                        >
                          <Plus className="h-3.5 w-3.5" />
                        </button>
                        <button
                          onClick={() => onPlayTrack(t, preferKaraoke)}
                          className="flex items-center gap-1 rounded-full bg-white px-3.5 py-1 text-[11px] font-bold text-black transition hover:scale-105"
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
