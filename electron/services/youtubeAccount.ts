import { shell } from 'electron';
import { spawn } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import { ExternalPlaylist, ExternalTrack } from '../../src/types/karaoke';
import { accountsStore } from './accounts';
import { partyServer } from './partyServer';
import { getYtDlpPath } from './paths';
import { parseTitleAndArtist } from './youtube';

interface PendingYouTubeAuth {
  state: string;
  codeVerifier: string;
  clientId: string;
  clientSecret?: string;
  redirectUri: string;
  onLinked?: () => void;
}

let pendingAuth: PendingYouTubeAuth | null = null;

function base64Url(buf: Buffer): string {
  return buf
    .toString('base64')
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/g, '');
}

function parseIsoDuration(iso?: string): number {
  if (!iso) return 0;
  const m = iso.match(/PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?/);
  if (!m) return 0;
  return (parseInt(m[1] || '0', 10) * 3600) +
    (parseInt(m[2] || '0', 10) * 60) +
    parseInt(m[3] || '0', 10);
}

export async function startYouTubeAuth(
  clientId: string,
  clientSecret?: string,
  onLinked?: () => void
) {
  const trimmedId = clientId.trim();
  if (!trimmedId) {
    throw new Error('Ingresa un Client ID válido de Google Cloud.');
  }
  const trimmedSecret = clientSecret?.trim() || undefined;

  const codeVerifier = base64Url(crypto.randomBytes(48));
  const codeChallenge = base64Url(crypto.createHash('sha256').update(codeVerifier).digest());
  const state = base64Url(crypto.randomBytes(16));
  const redirectUri = partyServer.getOAuthRedirectUri('youtube');

  accountsStore.setYouTube({
    clientId: trimmedId,
    clientSecret: trimmedSecret,
  });

  pendingAuth = {
    state,
    codeVerifier,
    clientId: trimmedId,
    clientSecret: trimmedSecret,
    redirectUri,
    onLinked,
  };

  const authUrl = new URL('https://accounts.google.com/o/oauth2/v2/auth');
  authUrl.searchParams.set('client_id', trimmedId);
  authUrl.searchParams.set('redirect_uri', redirectUri);
  authUrl.searchParams.set('response_type', 'code');
  authUrl.searchParams.set('scope', 'https://www.googleapis.com/auth/youtube.readonly');
  authUrl.searchParams.set('code_challenge', codeChallenge);
  authUrl.searchParams.set('code_challenge_method', 'S256');
  authUrl.searchParams.set('access_type', 'offline');
  authUrl.searchParams.set('prompt', 'consent');
  authUrl.searchParams.set('state', state);

  await shell.openExternal(authUrl.toString());
}

export async function handleYouTubeCallback(
  query: Record<string, string>
): Promise<{ ok: boolean; title: string; message: string }> {
  if (query.error) {
    return {
      ok: false,
      title: 'Acceso cancelado en Google / YouTube',
      message: `Google devolvió: ${query.error}. Puedes cerrar esta pestaña e intentar nuevamente.`,
    };
  }
  if (!pendingAuth || query.state !== pendingAuth.state || !query.code) {
    return {
      ok: false,
      title: 'Sesión de autorización expirada',
      message: 'Vuelve a AuraSing e inicia la vinculación de YouTube nuevamente.',
    };
  }

  const currentPending = pendingAuth;
  pendingAuth = null;

  try {
    const params: Record<string, string> = {
      client_id: currentPending.clientId,
      code: query.code,
      code_verifier: currentPending.codeVerifier,
      grant_type: 'authorization_code',
      redirect_uri: currentPending.redirectUri,
    };
    if (currentPending.clientSecret) {
      params.client_secret = currentPending.clientSecret;
    }

    const tokenRes = await fetch('https://oauth2.googleapis.com/token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams(params).toString(),
    });
    const tokenJson = (await tokenRes.json()) as {
      access_token?: string;
      refresh_token?: string;
      expires_in?: number;
      error_description?: string;
    };

    if (!tokenRes.ok || !tokenJson.access_token) {
      throw new Error(tokenJson.error_description || 'No se pudo obtener el token de YouTube.');
    }

    const chRes = await fetch(
      'https://www.googleapis.com/youtube/v3/channels?part=snippet&mine=true',
      { headers: { Authorization: `Bearer ${tokenJson.access_token}` } }
    );
    const chJson = (await chRes.json()) as {
      items?: Array<{
        id?: string;
        snippet?: { title?: string; thumbnails?: { default?: { url?: string } } };
      }>;
    };
    const channel = chJson.items?.[0];
    const displayName = channel?.snippet?.title || 'Cuenta de YouTube';

    accountsStore.setYouTube({
      clientId: currentPending.clientId,
      clientSecret: currentPending.clientSecret,
      accessToken: tokenJson.access_token,
      refreshToken: tokenJson.refresh_token,
      expiresAt: Date.now() + (tokenJson.expires_in || 3600) * 1000,
      profile: {
        id: channel?.id || 'youtube-user',
        displayName,
        avatarUrl: channel?.snippet?.thumbnails?.default?.url,
      },
    });

    currentPending.onLinked?.();

    return {
      ok: true,
      title: '¡YouTube conectado a AuraSing!',
      message: `Cuenta vinculada como ${displayName}. Ya puedes cerrar esta pestaña y regresar a AuraSing.`,
    };
  } catch (err) {
    return {
      ok: false,
      title: 'No se pudo vincular YouTube',
      message: (err as Error).message,
    };
  }
}

async function getValidYouTubeToken(): Promise<string> {
  const stored = accountsStore.getYouTube();
  if (!stored.accessToken) {
    throw new Error('Tu cuenta de YouTube no está vinculada.');
  }
  if (stored.expiresAt && Date.now() < stored.expiresAt - 60_000) {
    return stored.accessToken;
  }
  if (!stored.refreshToken || !stored.clientId) {
    return stored.accessToken;
  }

  const params: Record<string, string> = {
    client_id: stored.clientId,
    grant_type: 'refresh_token',
    refresh_token: stored.refreshToken,
  };
  if (stored.clientSecret) {
    params.client_secret = stored.clientSecret;
  }

  const res = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams(params).toString(),
  });
  const json = (await res.json()) as {
    access_token?: string;
    expires_in?: number;
  };
  if (!res.ok || !json.access_token) {
    throw new Error('La sesión de YouTube expiró. Vuelve a vincular tu cuenta.');
  }

  accountsStore.setYouTube({
    accessToken: json.access_token,
    expiresAt: Date.now() + (json.expires_in || 3600) * 1000,
  });

  return json.access_token;
}

export async function getYouTubeAccountPlaylists(): Promise<ExternalPlaylist[]> {
  const token = await getValidYouTubeToken();
  const res = await fetch(
    'https://www.googleapis.com/youtube/v3/playlists?part=snippet,contentDetails&mine=true&maxResults=50',
    { headers: { Authorization: `Bearer ${token}` } }
  );
  if (!res.ok) {
    throw new Error('No se pudieron cargar tus playlists de YouTube.');
  }
  const data = (await res.json()) as {
    items?: Array<{
      id: string;
      snippet?: {
        title?: string;
        description?: string;
        thumbnails?: { medium?: { url?: string }; default?: { url?: string } };
      };
      contentDetails?: { itemCount?: number };
    }>;
  };

  const playlists: ExternalPlaylist[] = [
    {
      id: 'LL',
      provider: 'youtube',
      name: 'Videos y Música que me gustan',
      description: 'Tu lista de Me gusta en YouTube / YouTube Music',
      thumbnail: '',
      trackCount: 0,
      isLikedCollection: true,
    },
  ];

  for (const item of data.items || []) {
    playlists.push({
      id: item.id,
      provider: 'youtube',
      name: item.snippet?.title || 'Playlist de YouTube',
      description: item.snippet?.description,
      thumbnail:
        item.snippet?.thumbnails?.medium?.url ||
        item.snippet?.thumbnails?.default?.url ||
        '',
      trackCount: item.contentDetails?.itemCount || 0,
    });
  }

  return playlists;
}

export async function getYouTubeAccountPlaylistTracks(playlistId: string): Promise<ExternalTrack[]> {
  const token = await getValidYouTubeToken();
  let pageToken: string | undefined;
  const rawItems: Array<{
    videoId: string;
    rawTitle: string;
    channel: string;
    thumbnail: string;
  }> = [];

  do {
    const url = new URL('https://www.googleapis.com/youtube/v3/playlistItems');
    url.searchParams.set('part', 'snippet,contentDetails');
    url.searchParams.set('playlistId', playlistId);
    url.searchParams.set('maxResults', '50');
    if (pageToken) url.searchParams.set('pageToken', pageToken);

    const res = await fetch(url.toString(), {
      headers: { Authorization: `Bearer ${token}` },
    });
    if (!res.ok) {
      throw new Error('No se pudieron leer las canciones de la playlist de YouTube.');
    }
    const page = (await res.json()) as {
      nextPageToken?: string;
      items?: Array<{
        snippet?: {
          title?: string;
          videoOwnerChannelTitle?: string;
          channelTitle?: string;
          thumbnails?: { medium?: { url?: string }; default?: { url?: string } };
          resourceId?: { videoId?: string };
        };
        contentDetails?: { videoId?: string };
      }>;
    };

    for (const row of page.items || []) {
      const videoId = row.contentDetails?.videoId || row.snippet?.resourceId?.videoId;
      const rawTitle = row.snippet?.title || '';
      if (!videoId || rawTitle === 'Private video' || rawTitle === 'Deleted video') continue;
      rawItems.push({
        videoId,
        rawTitle,
        channel: row.snippet?.videoOwnerChannelTitle || row.snippet?.channelTitle || '',
        thumbnail:
          row.snippet?.thumbnails?.medium?.url ||
          row.snippet?.thumbnails?.default?.url ||
          `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`,
      });
    }

    pageToken = page.nextPageToken;
  } while (pageToken && rawItems.length < 150);

  // Batch fetch video durations
  const durations = new Map<string, number>();
  for (let i = 0; i < rawItems.length; i += 50) {
    const chunk = rawItems.slice(i, i + 50).map((x) => x.videoId);
    const vidUrl = new URL('https://www.googleapis.com/youtube/v3/videos');
    vidUrl.searchParams.set('part', 'contentDetails');
    vidUrl.searchParams.set('id', chunk.join(','));
    const vRes = await fetch(vidUrl.toString(), {
      headers: { Authorization: `Bearer ${token}` },
    });
    if (vRes.ok) {
      const vJson = (await vRes.json()) as {
        items?: Array<{ id: string; contentDetails?: { duration?: string } }>;
      };
      for (const v of vJson.items || []) {
        durations.set(v.id, parseIsoDuration(v.contentDetails?.duration));
      }
    }
  }

  return rawItems.map((item) => {
    const parsed = parseTitleAndArtist(item.rawTitle, item.channel);
    return {
      id: `yt_${item.videoId}`,
      provider: 'youtube',
      title: parsed.title,
      artist: parsed.artist,
      duration: durations.get(item.videoId) || 0,
      thumbnail: item.thumbnail,
      youtubeId: item.videoId,
      externalUrl: `https://www.youtube.com/watch?v=${item.videoId}`,
    };
  });
}

function runYtDlpJson(args: string[]): Promise<string> {
  const ytDlp = getYtDlpPath();
  if (!fs.existsSync(ytDlp)) {
    throw new Error('No se encontró yt-dlp.exe.');
  }
  return new Promise((resolve, reject) => {
    const child = spawn(ytDlp, args, { windowsHide: true });
    let stdout = '';
    let stderr = '';
    child.stdout.on('data', (d) => {
      stdout += d.toString();
    });
    child.stderr.on('data', (d) => {
      stderr += d.toString();
    });
    child.on('error', reject);
    child.on('close', (code) => {
      if (code === 0 && stdout.trim()) {
        resolve(stdout);
      } else {
        reject(new Error(stderr.trim() || `yt-dlp finalizó con código ${code}`));
      }
    });
  });
}

interface YtDlpPlaylistJson {
  id?: string;
  title?: string;
  thumbnails?: Array<{ url: string }>;
  entries?: Array<{
    id?: string;
    title?: string;
    uploader?: string;
    channel?: string;
    duration?: number;
    url?: string;
    thumbnails?: Array<{ url: string }>;
  }>;
}

function parseYtDlpPlaylistOutput(
  jsonText: string,
  playlistIdPrefix: string,
  fallbackName: string,
  sourceUrl?: string
): { playlist: ExternalPlaylist; tracks: ExternalTrack[] } {
  const parsed = JSON.parse(jsonText) as YtDlpPlaylistJson;
  const entries = Array.isArray(parsed.entries) ? parsed.entries : [];

  const tracks: ExternalTrack[] = [];
  for (const entry of entries) {
    if (!entry || !entry.id || !entry.title) continue;
    if (entry.title === '[Private video]' || entry.title === '[Deleted video]') continue;
    const channel = entry.channel || entry.uploader || '';
    const { title, artist } = parseTitleAndArtist(entry.title, channel);
    const thumb =
      entry.thumbnails?.[entry.thumbnails.length - 1]?.url ||
      `https://i.ytimg.com/vi/${entry.id}/hqdefault.jpg`;

    tracks.push({
      id: `yt_${entry.id}`,
      provider: 'youtube',
      title,
      artist,
      duration: Number(entry.duration) || 0,
      thumbnail: thumb,
      youtubeId: entry.id,
      externalUrl: `https://www.youtube.com/watch?v=${entry.id}`,
    });
  }

  if (tracks.length === 0) {
    throw new Error('No se encontraron canciones públicas en esta playlist de YouTube.');
  }

  const cover =
    parsed.thumbnails?.[parsed.thumbnails.length - 1]?.url ||
    tracks[0]?.thumbnail ||
    '';

  const playlist: ExternalPlaylist = {
    id: `${playlistIdPrefix}_${parsed.id || Date.now()}`,
    provider: 'youtube',
    name: parsed.title || fallbackName,
    thumbnail: cover,
    trackCount: tracks.length,
    isImported: true,
    sourceUrl,
  };

  accountsStore.upsertImportedPlaylist(playlist, tracks);
  return { playlist, tracks };
}

export async function importYouTubePlaylistUrl(
  rawUrl: string
): Promise<{ playlist: ExternalPlaylist; tracks: ExternalTrack[] }> {
  const normalizedUrl = rawUrl.replace('music.youtube.com', 'www.youtube.com');
  const jsonText = await runYtDlpJson([
    '--flat-playlist',
    '--playlist-end',
    '150',
    '--dump-single-json',
    '--no-warnings',
    normalizedUrl,
  ]);
  return parseYtDlpPlaylistOutput(jsonText, 'imported_yt', 'Playlist de YouTube', rawUrl);
}

export async function importYouTubeLikedFromBrowser(
  browser: 'firefox' | 'edge' | 'chrome'
): Promise<{ playlist: ExternalPlaylist; tracks: ExternalTrack[] }> {
  try {
    const jsonText = await runYtDlpJson([
      '--cookies-from-browser',
      browser,
      '--flat-playlist',
      '--playlist-end',
      '100',
      '--dump-single-json',
      '--no-warnings',
      'https://www.youtube.com/playlist?list=LL',
    ]);
    return parseYtDlpPlaylistOutput(
      jsonText,
      `imported_yt_liked_${browser}`,
      `Me gusta de YouTube (${browser})`,
      'https://www.youtube.com/playlist?list=LL'
    );
  } catch (err) {
    const msg = (err as Error).message || '';
    if (/dpapi|cookie|decrypt|database|locked|copy/i.test(msg)) {
      throw new Error(
        `Windows bloqueó la lectura directa de cookies de ${browser}. Alternativas: usa Firefox (con sesión iniciada), pega el enlace de una playlist pública/no listada, o vincula tu cuenta vía Google OAuth.`
      );
    }
    throw err;
  }
}
