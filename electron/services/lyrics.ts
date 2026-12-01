import { LyricsCandidate, LyricsResult } from '../../src/types/karaoke';
import { cleanMediaTitle } from './youtube';

function sanitizeForLyrics(text: string): string {
  return cleanMediaTitle(text)
    .replace(/\b(?:feat\.?|ft\.?|con|with)\b.*$/i, '')
    .replace(/\b(?:karaoke|instrumental|pista|versión|version)\b/gi, '')
    .replace(/[^\p{L}\p{N}\s'-]/gu, ' ')
    .replace(/\s{2,}/g, ' ')
    .trim();
}

function normalizeStr(s: string): string {
  return s
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^\p{L}\p{N}\s]/gu, '')
    .trim();
}

function scoreCandidate(
  item: LyricsCandidate,
  cleanTitle: string,
  cleanArtist: string,
  duration?: number
): number {
  let score = 0;
  if (item.syncedLyrics && item.syncedLyrics.trim().length > 0) score += 100;
  else if (item.plainLyrics && item.plainLyrics.trim().length > 0) score += 20;

  const nTitle = normalizeStr(cleanTitle);
  const nArtist = normalizeStr(cleanArtist);
  const candTitle = normalizeStr(item.trackName || '');
  const candArtist = normalizeStr(item.artistName || '');

  if (candTitle === nTitle) score += 45;
  else if (candTitle.includes(nTitle) || nTitle.includes(candTitle)) score += 25;

  if (nArtist && candArtist) {
    if (candArtist === nArtist) score += 35;
    else if (candArtist.includes(nArtist) || nArtist.includes(candArtist)) score += 18;
  }

  if (duration && duration > 0 && item.duration > 0) {
    const diff = Math.abs(item.duration - duration);
    if (diff <= 3) score += 30;
    else if (diff <= 10) score += 18;
    else if (diff <= 20) score += 8;
    else if (diff > 45) score -= 25;
  }

  return score;
}

async function queryLrcLib(params: Record<string, string>): Promise<LyricsCandidate[]> {
  const url = new URL('https://lrclib.net/api/search');
  for (const [k, v] of Object.entries(params)) {
    if (v) url.searchParams.set(k, v);
  }
  const res = await fetch(url.toString(), {
    headers: {
      'User-Agent': 'AuraSing/1.0.0 (Desktop Karaoke App)',
    },
  });
  if (!res.ok) return [];
  const json = (await res.json()) as Array<{
    id: number;
    trackName?: string;
    artistName?: string;
    albumName?: string;
    duration?: number;
    syncedLyrics?: string | null;
    plainLyrics?: string | null;
  }>;
  if (!Array.isArray(json)) return [];
  return json.map((row) => ({
    id: row.id,
    trackName: row.trackName || '',
    artistName: row.artistName || '',
    albumName: row.albumName || '',
    duration: Number(row.duration) || 0,
    syncedLyrics: row.syncedLyrics || null,
    plainLyrics: row.plainLyrics || null,
  }));
}

export async function fetchLyrics(
  title: string,
  artist: string,
  duration?: number
): Promise<LyricsResult> {
  const cleanTitle = sanitizeForLyrics(title);
  const cleanArtist = sanitizeForLyrics(artist);

  let candidates: LyricsCandidate[] = [];

  try {
    if (cleanTitle && cleanArtist && cleanArtist.toLowerCase() !== 'artista desconocido') {
      candidates = await queryLrcLib({
        track_name: cleanTitle,
        artist_name: cleanArtist,
      });
    }
    if (candidates.length === 0 && cleanTitle) {
      candidates = await queryLrcLib({
        q: cleanArtist && cleanArtist.toLowerCase() !== 'artista desconocido'
          ? `${cleanTitle} ${cleanArtist}`
          : cleanTitle,
      });
    }
    if (candidates.length === 0 && cleanTitle) {
      candidates = await queryLrcLib({ q: cleanTitle });
    }
  } catch {
    return { bestMatch: null, candidates: [] };
  }

  if (candidates.length === 0) {
    return { bestMatch: null, candidates: [] };
  }

  const ranked = [...candidates].sort(
    (a, b) =>
      scoreCandidate(b, cleanTitle, cleanArtist, duration) -
      scoreCandidate(a, cleanTitle, cleanArtist, duration)
  );

  return {
    bestMatch: ranked[0] ?? null,
    candidates: ranked.slice(0, 12),
  };
}

export async function searchLyricsManual(query: string): Promise<LyricsCandidate[]> {
  const trimmed = query.trim();
  if (!trimmed) return [];
  try {
    const results = await queryLrcLib({ q: trimmed });
    return results.slice(0, 15);
  } catch {
    return [];
  }
}
