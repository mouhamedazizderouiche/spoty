export interface LyricLine {
  time: number;
  text: string;
}

export interface TrackLyrics {
  synced: LyricLine[];
  plain: string;
}

interface LrcLibItem {
  id?: number;
  trackName?: string;
  artistName?: string;
  syncedLyrics?: string | null;
  plainLyrics?: string | null;
}

const lyricsCache = new Map<string, TrackLyrics | null>();

export function parseLrc(lrc: string): LyricLine[] {
  const lines: LyricLine[] = [];
  const regex = /\[(\d{1,2}):(\d{2})(?:\.(\d{1,3}))?\]\s*(.*)/;

  for (const raw of lrc.split(/\r?\n/)) {
    const match = raw.match(regex);
    if (!match) continue;
    const mins = Number(match[1]);
    const secs = Number(match[2]);
    const msStr = match[3] || '0';
    const ms = Number(msStr.padEnd(3, '0').slice(0, 3)) / 1000;
    const text = match[4].trim();
    if (!text) continue;
    lines.push({ time: Number((mins * 60 + secs + ms).toFixed(3)), text });
  }

  return lines.sort((a, b) => a.time - b.time);
}

function cleanQueryPart(s: string): string {
  return s
    .replace(/\((feat\.?|ft\.?|official|remix|audio|video)[^)]*\)/gi, '')
    .replace(/\[[^\]]*\]/g, '')
    .trim();
}

export async function fetchTrackLyrics(
  title: string,
  artist: string,
  signal?: AbortSignal
): Promise<TrackLyrics | null> {
  const cleanTitle = cleanQueryPart(title);
  const cleanArtist = cleanQueryPart(artist);
  const cacheKey = `${cleanArtist.toLowerCase()}::${cleanTitle.toLowerCase()}`;

  if (lyricsCache.has(cacheKey)) {
    return lyricsCache.get(cacheKey) ?? null;
  }

  const query = `${cleanArtist} ${cleanTitle}`.trim();
  if (!query) return null;

  try {
    const url = new URL('https://lrclib.net/api/search');
    url.searchParams.set('q', query);
    const res = await fetch(url.toString(), { signal });
    if (!res.ok) return null;

    const items = (await res.json()) as LrcLibItem[];
    if (!Array.isArray(items) || items.length === 0) {
      lyricsCache.set(cacheKey, null);
      return null;
    }

    // Prefer a match with syncedLyrics
    const best =
      items.find((i) => i.syncedLyrics && i.syncedLyrics.trim().length > 0) ||
      items.find((i) => i.plainLyrics && i.plainLyrics.trim().length > 0);

    if (!best) {
      lyricsCache.set(cacheKey, null);
      return null;
    }

    const result: TrackLyrics = {
      synced: best.syncedLyrics ? parseLrc(best.syncedLyrics) : [],
      plain: (best.plainLyrics || '').trim(),
    };

    lyricsCache.set(cacheKey, result);
    return result;
  } catch {
    return null;
  }
}
