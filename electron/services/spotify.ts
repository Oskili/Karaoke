import { shell } from 'electron';
import crypto from 'node:crypto';
import { ExternalPlaylist, ExternalTrack } from '../../src/types/karaoke';
import { accountsStore } from './accounts';
import { partyServer } from './partyServer';

interface PendingPkce {
  state: string;
  codeVerifier: string;
  clientId: string;
  redirectUri: string;
  onLinked?: () => void;
}

let pendingAuth: PendingPkce | null = null;

function base64Url(buf: Buffer): string {
  return buf
    .toString('base64')
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/g, '');
}

export async function startSpotifyAuth(clientId: string, onLinked?: () => void) {
  const trimmedId = clientId.trim();
  if (!trimmedId) {
    throw new Error('Ingresa un Client ID válido de Spotify.');
  }

  const codeVerifier = base64Url(crypto.randomBytes(48));
  const codeChallenge = base64Url(crypto.createHash('sha256').update(codeVerifier).digest());
  const state = base64Url(crypto.randomBytes(16));
  const redirectUri = partyServer.getOAuthRedirectUri('spotify');

  accountsStore.setSpotify({ clientId: trimmedId });
  pendingAuth = { state, codeVerifier, clientId: trimmedId, redirectUri, onLinked };

  const authUrl = new URL('https://accounts.spotify.com/authorize');
  authUrl.searchParams.set('client_id', trimmedId);
  authUrl.searchParams.set('response_type', 'code');
  authUrl.searchParams.set('redirect_uri', redirectUri);
  authUrl.searchParams.set('code_challenge_method', 'S256');
  authUrl.searchParams.set('code_challenge', codeChallenge);
  authUrl.searchParams.set('state', state);
  authUrl.searchParams.set(
    'scope',
    'user-library-read playlist-read-private playlist-read-collaborative user-read-private'
  );

  await shell.openExternal(authUrl.toString());
}

export async function handleSpotifyCallback(
  query: Record<string, string>
): Promise<{ ok: boolean; title: string; message: string }> {
  if (query.error) {
    return {
      ok: false,
      title: 'Acceso cancelado en Spotify',
      message: `Spotify devolvió: ${query.error}. Puedes cerrar esta pestaña e intentar de nuevo.`,
    };
  }
  if (!pendingAuth || query.state !== pendingAuth.state || !query.code) {
    return {
      ok: false,
      title: 'Sesión de autorización expirada',
      message: 'Vuelve a AuraSing e inicia la vinculación de Spotify nuevamente.',
    };
  }

  const currentPending = pendingAuth;
  pendingAuth = null;

  try {
    const body = new URLSearchParams({
      client_id: currentPending.clientId,
      grant_type: 'authorization_code',
      code: query.code,
      redirect_uri: currentPending.redirectUri,
      code_verifier: currentPending.codeVerifier,
    });

    const tokenRes = await fetch('https://accounts.spotify.com/api/token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: body.toString(),
    });
    const tokenJson = (await tokenRes.json()) as {
      access_token?: string;
      refresh_token?: string;
      expires_in?: number;
      error_description?: string;
    };

    if (!tokenRes.ok || !tokenJson.access_token) {
      throw new Error(tokenJson.error_description || 'No se pudo obtener el token de Spotify.');
    }

    const meRes = await fetch('https://api.spotify.com/v1/me', {
      headers: { Authorization: `Bearer ${tokenJson.access_token}` },
    });
    const meJson = (await meRes.json()) as {
      id?: string;
      display_name?: string;
      images?: Array<{ url: string }>;
    };

    accountsStore.setSpotify({
      clientId: currentPending.clientId,
      accessToken: tokenJson.access_token,
      refreshToken: tokenJson.refresh_token,
      expiresAt: Date.now() + (tokenJson.expires_in || 3600) * 1000,
      profile: {
        id: meJson.id || 'spotify-user',
        displayName: meJson.display_name || meJson.id || 'Usuario Spotify',
        avatarUrl: meJson.images?.[0]?.url,
      },
    });

    currentPending.onLinked?.();

    return {
      ok: true,
      title: '¡Spotify conectado a AuraSing!',
      message: `Cuenta vinculada como ${meJson.display_name || 'Usuario Spotify'}. Ya puedes cerrar esta pestaña y regresar a AuraSing.`,
    };
  } catch (err) {
    return {
      ok: false,
      title: 'No se pudo vincular Spotify',
      message: (err as Error).message,
    };
  }
}

async function getValidSpotifyToken(): Promise<string> {
  const stored = accountsStore.getSpotify();
  if (!stored.accessToken) {
    throw new Error('Tu cuenta de Spotify no está vinculada.');
  }
  if (stored.expiresAt && Date.now() < stored.expiresAt - 60_000) {
    return stored.accessToken;
  }
  if (!stored.refreshToken || !stored.clientId) {
    return stored.accessToken;
  }

  const body = new URLSearchParams({
    client_id: stored.clientId,
    grant_type: 'refresh_token',
    refresh_token: stored.refreshToken,
  });

  const res = await fetch('https://accounts.spotify.com/api/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: body.toString(),
  });

  const json = (await res.json()) as {
    access_token?: string;
    refresh_token?: string;
    expires_in?: number;
  };

  if (!res.ok || !json.access_token) {
    throw new Error('La sesión de Spotify expiró. Vuelve a vincular tu cuenta.');
  }

  accountsStore.setSpotify({
    accessToken: json.access_token,
    refreshToken: json.refresh_token || stored.refreshToken,
    expiresAt: Date.now() + (json.expires_in || 3600) * 1000,
  });

  return json.access_token;
}

export async function getSpotifyPlaylists(): Promise<ExternalPlaylist[]> {
  const token = await getValidSpotifyToken();
  const res = await fetch('https://api.spotify.com/v1/me/playlists?limit=50', {
    headers: { Authorization: `Bearer ${token}` },
  });
  if (!res.ok) {
    throw new Error('No se pudieron cargar tus playlists de Spotify.');
  }
  const data = (await res.json()) as {
    items?: Array<{
      id: string;
      name: string;
      description?: string;
      images?: Array<{ url: string }>;
      tracks?: { total?: number };
    }>;
  };

  const playlists: ExternalPlaylist[] = [
    {
      id: '__liked__',
      provider: 'spotify',
      name: 'Canciones que te gustan',
      description: 'Tu biblioteca de Me Gusta en Spotify',
      thumbnail: '',
      trackCount: 0,
      isLikedCollection: true,
    },
  ];

  for (const item of data.items || []) {
    playlists.push({
      id: item.id,
      provider: 'spotify',
      name: item.name,
      description: item.description,
      thumbnail: item.images?.[0]?.url || '',
      trackCount: item.tracks?.total || 0,
    });
  }

  return playlists;
}

interface SpotifyApiTrack {
  id?: string;
  name?: string;
  duration_ms?: number;
  artists?: Array<{ name: string }>;
  album?: { name?: string; images?: Array<{ url: string }> };
  external_urls?: { spotify?: string };
}

export async function getSpotifyPlaylistTracks(playlistId: string): Promise<ExternalTrack[]> {
  const token = await getValidSpotifyToken();
  const isLiked = playlistId === '__liked__';
  let nextUrl: string | null = isLiked
    ? 'https://api.spotify.com/v1/me/tracks?limit=50'
    : `https://api.spotify.com/v1/playlists/${encodeURIComponent(playlistId)}/tracks?limit=100`;

  const tracks: ExternalTrack[] = [];

  while (nextUrl && tracks.length < 200) {
    const res = await fetch(nextUrl, {
      headers: { Authorization: `Bearer ${token}` },
    });
    if (!res.ok) {
      throw new Error('No se pudieron obtener las canciones de Spotify.');
    }
    const page = (await res.json()) as {
      items?: Array<{ track?: SpotifyApiTrack | null }>;
      next?: string | null;
    };

    for (const row of page.items || []) {
      const t = row.track;
      if (!t || !t.name) continue;
      tracks.push({
        id: `sp_${t.id || crypto.randomUUID()}`,
        provider: 'spotify',
        title: t.name,
        artist: (t.artists || []).map((a) => a.name).join(', ') || 'Artista',
        album: t.album?.name,
        duration: Math.round((t.duration_ms || 0) / 1000),
        thumbnail: t.album?.images?.[0]?.url || '',
        externalUrl: t.external_urls?.spotify,
      });
    }
    nextUrl = page.next || null;
  }

  return tracks;
}

export async function importSpotifyUrl(
  rawUrl: string
): Promise<{ playlist: ExternalPlaylist; tracks: ExternalTrack[] }> {
  const match = rawUrl.match(
    /open\.spotify\.com\/(?:intl-[a-z-]+\/)?(playlist|album|track)\/([A-Za-z0-9]+)/i
  );
  if (!match) {
    throw new Error('Enlace de Spotify no válido. Usa una URL de playlist, álbum o canción.');
  }

  const kind = match[1].toLowerCase();
  const id = match[2];
  const embedUrl = `https://open.spotify.com/embed/${kind}/${id}`;

  const res = await fetch(embedUrl, {
    headers: {
      'User-Agent':
        'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
    },
  });
  if (!res.ok) {
    throw new Error(`No se pudo leer la playlist de Spotify (HTTP ${res.status}).`);
  }

  const html = await res.text();
  const scriptMatch = html.match(
    /<script[^>]*id="__NEXT_DATA__"[^>]*>([\s\S]*?)<\/script>/i
  );
  if (!scriptMatch) {
    throw new Error(
      'Spotify no devolvió datos embebidos para este enlace. Asegúrate de que la playlist sea pública.'
    );
  }

  const nextData = JSON.parse(scriptMatch[1]) as {
    props?: {
      pageProps?: {
        state?: {
          data?: {
            entity?: {
              name?: string;
              title?: string;
              subtitle?: string;
              duration?: number;
              uri?: string;
              visualIdentity?: {
                image?: Array<{ url: string }>;
              };
              coverArt?: {
                sources?: Array<{ url: string }>;
              };
              trackList?: Array<{
                uri?: string;
                uid?: string;
                title?: string;
                subtitle?: string;
                duration?: number;
              }>;
            };
          };
        };
      };
    };
  };

  const entity = nextData.props?.pageProps?.state?.data?.entity;
  if (!entity) {
    throw new Error('No se encontraron datos de canciones en el enlace de Spotify.');
  }

  const coverUrl =
    entity.coverArt?.sources?.[0]?.url ||
    entity.visualIdentity?.image?.[0]?.url ||
    '';
  const playlistName = entity.name || entity.title || 'Playlist de Spotify';

  const tracks: ExternalTrack[] = [];
  if (kind === 'track') {
    tracks.push({
      id: `sp_${id}`,
      provider: 'spotify',
      title: entity.title || entity.name || 'Canción de Spotify',
      artist: (entity.subtitle || 'Artista').replace(/\u00a0/g, ' '),
      duration: Math.round((entity.duration || 0) / 1000),
      thumbnail: coverUrl,
      externalUrl: rawUrl,
    });
  } else {
    for (const row of entity.trackList || []) {
      if (!row.title) continue;
      const trackUriId = row.uri?.split(':').pop() || row.uid || crypto.randomUUID();
      tracks.push({
        id: `sp_${trackUriId}`,
        provider: 'spotify',
        title: row.title,
        artist: (row.subtitle || 'Artista').replace(/\u00a0/g, ' '),
        duration: Math.round((row.duration || 0) / 1000),
        thumbnail: coverUrl,
        externalUrl: `https://open.spotify.com/track/${trackUriId}`,
      });
    }
  }

  if (tracks.length === 0) {
    throw new Error('La playlist de Spotify no contiene canciones accesibles.');
  }

  const playlist: ExternalPlaylist = {
    id: `imported_sp_${kind}_${id}`,
    provider: 'spotify',
    name: playlistName,
    thumbnail: coverUrl,
    trackCount: tracks.length,
    isImported: true,
    sourceUrl: rawUrl,
  };

  accountsStore.upsertImportedPlaylist(playlist, tracks);
  return { playlist, tracks };
}
