import { LyricLine, LyricWord } from '../types/karaoke';

const LINE_TIME_REGEX = /\[(\d{1,2}):(\d{2})(?:[.:](\d{1,3}))?\]/g;
const WORD_TIME_REGEX = /<(\d{1,2}):(\d{2})(?:[.:](\d{1,3}))?>/g;
const OFFSET_TAG_REGEX = /^\[offset:\s*([+-]?\d+)\s*\]$/i;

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

function countSyllables(word: string): number {
  const clean = word.replace(/[^\p{L}\p{N}]/gu, '');
  const vowelGroups = (clean.match(/[aeiouáéíóúüàèìòùy]+/gi) || []).length;
  return Math.max(1, vowelGroups);
}

function estimateWordWeight(word: string): number {
  const clean = word.replace(/[^\p{L}\p{N}]/gu, '');
  const syllables = countSyllables(word);
  const commaPause = /[,;:—–-]$/.test(word) ? 0.55 : 0;
  const endPause = /[.!?…]$/.test(word) ? 0.7 : 0;
  return Math.max(1.0, syllables * 1.1 + clean.length * 0.22 + commaPause + endPause);
}

function computeSongSyllablePace(entries: Array<{ time: number; cleanText: string }>): number {
  const samples: number[] = [];
  for (let i = 0; i < entries.length - 1; i++) {
    const gap = entries[i + 1].time - entries[i].time;
    const words = entries[i].cleanText.trim().split(/\s+/).filter(Boolean);
    const syllables = words.reduce((sum, w) => sum + countSyllables(w), 0);
    if (gap >= 0.65 && gap <= 6.5 && syllables >= 3) {
      samples.push(gap / syllables);
    }
  }
  if (samples.length < 3) return 0.22;
  samples.sort((a, b) => a - b);
  const median = samples[Math.floor(samples.length / 2)];
  return Math.max(0.15, Math.min(0.34, median * 0.82));
}

function estimateNaturalLineEnd(
  start: number,
  nextTime: number,
  cleanText: string,
  hasWordTags: boolean,
  secPerSyllable: number
): number {
  if (hasWordTags) {
    return Math.max(start + 0.5, Math.min(nextTime, start + 14));
  }
  const rawGap = Math.max(0.45, nextTime - start);
  const words = cleanText.trim().split(/\s+/).filter(Boolean);
  const syllables = words.reduce((sum, w) => sum + countSyllables(w), 0);
  const punctCount = (cleanText.match(/[,.;:!?—–]/g) || []).length;
  const estimatedVocalDur = Math.max(
    0.75,
    Math.min(9.5, syllables * secPerSyllable + punctCount * 0.18 + 0.18)
  );
  const breathPad = rawGap > 1.0 ? Math.min(0.45, rawGap * 0.12) : Math.min(0.08, rawGap * 0.06);
  return start + Math.max(0.45, Math.min(rawGap - breathPad, estimatedVocalDur));
}

function buildProportionalWords(text: string, start: number, end: number): LyricWord[] {
  const tokens = text.trim().split(/\s+/).filter(Boolean);
  if (tokens.length === 0) return [];
  const totalDur = Math.max(0.35, end - start);
  const weights = tokens.map(estimateWordWeight);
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

function parseEnhancedWords(
  rawLine: string,
  lineStart: number,
  lineEnd: number,
  lrcOffsetSec = 0
): LyricWord[] {
  const matches = [...rawLine.matchAll(WORD_TIME_REGEX)];
  if (matches.length === 0) {
    return buildProportionalWords(rawLine, lineStart, lineEnd);
  }

  const words: LyricWord[] = [];
  for (let i = 0; i < matches.length; i++) {
    const m = matches[i];
    const t = Math.max(0, parseTimestamp(m[1], m[2], m[3]) - lrcOffsetSec);
    const startIdx = (m.index ?? 0) + m[0].length;
    const endIdx = i + 1 < matches.length ? matches[i + 1].index ?? rawLine.length : rawLine.length;
    const chunk = rawLine.slice(startIdx, endIdx).trim();
    const nextTime =
      i + 1 < matches.length
        ? Math.max(0, parseTimestamp(matches[i + 1][1], matches[i + 1][2], matches[i + 1][3]) - lrcOffsetSec)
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
    let lrcOffsetMs = 0;

    const rawLines = syncedLyrics.split(/\r?\n/);
    for (const rawLine of rawLines) {
      const offsetMatch = rawLine.trim().match(OFFSET_TAG_REGEX);
      if (offsetMatch) {
        lrcOffsetMs = parseInt(offsetMatch[1], 10) || 0;
      }
    }
    const lrcOffsetSec = lrcOffsetMs / 1000;

    for (const rawLine of rawLines) {
      const line = rawLine.trim();
      if (!line) continue;
      // Skip LRC metadata tags like [ar:...], [ti:...], [offset:...]
      if (/^\[[a-zA-Z]+:.*\]$/.test(line)) continue;

      const timeTags = [...line.matchAll(LINE_TIME_REGEX)];
      if (timeTags.length === 0) continue;

      const textWithoutLineTags = line.replace(LINE_TIME_REGEX, '').trim();
      if (!textWithoutLineTags) continue;

      for (const tag of timeTags) {
        const time = Math.max(0, parseTimestamp(tag[1], tag[2], tag[3]) - lrcOffsetSec);
        rawEntries.push({ time, rawText: textWithoutLineTags });
      }
    }

    if (rawEntries.length > 0) {
      rawEntries.sort((a, b) => a.time - b.time);

      const cleanEntries = rawEntries.map((entry) => ({
        ...entry,
        cleanText: entry.rawText.replace(WORD_TIME_REGEX, '').replace(/\s{2,}/g, ' ').trim(),
        hasWordTags: /<\d{1,2}:\d{2}(?:[.:]\d{1,3})?>/.test(entry.rawText),
      }));
      const songSecPerSyllable = computeSongSyllablePace(cleanEntries);

      const lines: LyricLine[] = cleanEntries.map((entry, i) => {
        const nextTime =
          i + 1 < cleanEntries.length
            ? cleanEntries[i + 1].time
            : Math.max(entry.time + 4.5, trackDuration || entry.time + 5);
        const endTime = estimateNaturalLineEnd(
          entry.time,
          nextTime,
          entry.cleanText,
          entry.hasWordTags,
          songSecPerSyllable
        );
        const words = parseEnhancedWords(entry.rawText, entry.time, endTime, lrcOffsetSec);

        return {
          index: i,
          time: entry.time,
          endTime,
          text: entry.cleanText,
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
    if (lines[i].time <= currentTimeSec + 0.18) {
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
