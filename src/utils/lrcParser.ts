import { LyricLine, LyricWord } from '../types/karaoke';

const LINE_TIME_REGEX = /\[(\d{1,2}):(\d{2})(?:[.:](\d{1,3}))?\]/g;
const WORD_TIME_REGEX = /<(\d{1,2}):(\d{2})(?:[.:](\d{1,3}))?>/g;

function parseTimestamp(minStr: string, secStr: string, msStr?: string): number {
  const min = parseInt(minStr, 10) || 0;
  const sec = parseInt(secStr, 10) || 0;
  let frac = 0;
  if (msStr) {
    if (msStr.length === 1) frac = parseInt(msStr, 10) / 10;
    else if (msStr.length === 2) frac = parseInt(msStr, 10) / 100;
    else frac = parseInt(msStr.slice(0, 3), 10) / 1000;
  }
  return min * 60 + sec + frac;
}

function buildProportionalWords(text: string, start: number, end: number): LyricWord[] {
  const tokens = text.trim().split(/\s+/).filter(Boolean);
  if (tokens.length === 0) return [];
  const totalDur = Math.max(0.4, end - start);
  const weights = tokens.map((w) => Math.max(1.5, w.length + 0.8));
  const sumW = weights.reduce((a, b) => a + b, 0);

  let cursor = start;
  return tokens.map((token, idx) => {
    const share = (weights[idx] / sumW) * totalDur;
    const wStart = cursor;
    const wEnd = idx === tokens.length - 1 ? start + totalDur : cursor + share;
    cursor = wEnd;
    return {
      time: wStart,
      endTime: wEnd,
      text: token,
    };
  });
}

function parseEnhancedWords(rawLine: string, lineStart: number, lineEnd: number): LyricWord[] {
  const matches = [...rawLine.matchAll(WORD_TIME_REGEX)];
  if (matches.length === 0) {
    return buildProportionalWords(rawLine, lineStart, lineEnd);
  }

  const words: LyricWord[] = [];
  for (let i = 0; i < matches.length; i++) {
    const m = matches[i];
    const t = parseTimestamp(m[1], m[2], m[3]);
    const startIdx = (m.index ?? 0) + m[0].length;
    const endIdx = i + 1 < matches.length ? matches[i + 1].index ?? rawLine.length : rawLine.length;
    const chunk = rawLine.slice(startIdx, endIdx).trim();
    const nextTime =
      i + 1 < matches.length
        ? parseTimestamp(matches[i + 1][1], matches[i + 1][2], matches[i + 1][3])
        : lineEnd;

    if (chunk) {
      const subWords = chunk.split(/\s+/).filter(Boolean);
      const subDur = Math.max(0.15, nextTime - t);
      subWords.forEach((sw, sIdx) => {
        const s0 = t + (subDur * sIdx) / subWords.length;
        const s1 = t + (subDur * (sIdx + 1)) / subWords.length;
        words.push({ time: s0, endTime: s1, text: sw });
      });
    }
  }
  return words;
}

export function parseLyrics(
  syncedLyrics?: string | null,
  plainLyrics?: string | null,
  trackDuration = 0
): { lines: LyricLine[]; isSynced: boolean } {
  if (syncedLyrics && syncedLyrics.trim()) {
    const rawEntries: Array<{ time: number; rawText: string }> = [];

    for (const rawLine of syncedLyrics.split(/\r?\n/)) {
      const line = rawLine.trim();
      if (!line) continue;
      // Skip LRC metadata tags like [ar:...], [ti:...], [offset:...]
      if (/^\[[a-zA-Z]+:.*\]$/.test(line)) continue;

      const timeTags = [...line.matchAll(LINE_TIME_REGEX)];
      if (timeTags.length === 0) continue;

      const textWithoutLineTags = line.replace(LINE_TIME_REGEX, '').trim();
      if (!textWithoutLineTags) continue;

      for (const tag of timeTags) {
        const time = parseTimestamp(tag[1], tag[2], tag[3]);
        rawEntries.push({ time, rawText: textWithoutLineTags });
      }
    }

    if (rawEntries.length > 0) {
      rawEntries.sort((a, b) => a.time - b.time);

      const lines: LyricLine[] = rawEntries.map((entry, i) => {
        const nextTime =
          i + 1 < rawEntries.length
            ? rawEntries[i + 1].time
            : Math.max(entry.time + 4.5, trackDuration || entry.time + 5);
        const endTime = Math.max(entry.time + 0.6, Math.min(nextTime, entry.time + 12));
        const cleanText = entry.rawText.replace(WORD_TIME_REGEX, '').replace(/\s{2,}/g, ' ').trim();
        const words = parseEnhancedWords(entry.rawText, entry.time, endTime);

        return {
          index: i,
          time: entry.time,
          endTime,
          text: cleanText,
          words,
        };
      });

      return { lines, isSynced: true };
    }
  }

  // Fallback: plain lyrics evenly distributed across duration
  if (plainLyrics && plainLyrics.trim()) {
    const rawLines = plainLyrics
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean);

    if (rawLines.length > 0) {
      const safeDur = trackDuration > 15 ? trackDuration - 6 : rawLines.length * 3.5;
      const step = safeDur / rawLines.length;
      const lines: LyricLine[] = rawLines.map((text, i) => {
        const time = 3 + i * step;
        const endTime = time + step;
        return {
          index: i,
          time,
          endTime,
          text,
          words: buildProportionalWords(text, time, endTime),
        };
      });
      return { lines, isSynced: false };
    }
  }

  return { lines: [], isSynced: false };
}

export function findActiveLineIndex(lines: LyricLine[], currentTimeSec: number): number {
  if (lines.length === 0) return -1;
  let active = -1;
  for (let i = 0; i < lines.length; i++) {
    if (lines[i].time <= currentTimeSec + 0.08) {
      active = i;
    } else {
      break;
    }
  }
  return active;
}

export function formatTime(sec: number): string {
  if (!Number.isFinite(sec) || sec < 0) return '0:00';
  const total = Math.floor(sec);
  const m = Math.floor(total / 60);
  const s = total % 60;
  return `${m}:${String(s).padStart(2, '0')}`;
}
