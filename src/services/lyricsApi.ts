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
    .replace(/\((feat\.?|ft\.?|official|remix|audio|video|clip|lyrics?)[^)]*\)/gi, '')
    .replace(/\[[^\]]*\]/g, '')
    .replace(/\s*[-–|]\s*(official|clip|audio|video|lyrics?).*$/i, '')
    .trim();
}

async function queryLrcLib(
  params: Record<string, string>,
  signal?: AbortSignal
): Promise<LrcLibItem[]> {
  const url = new URL('https://lrclib.net/api/search');
  for (const [k, v] of Object.entries(params)) {
    if (v) url.searchParams.set(k, v);
  }
  const res = await fetch(url.toString(), { signal });
  if (!res.ok) return [];
  const data = (await res.json()) as LrcLibItem[];
  return Array.isArray(data) ? data : [];
}

function pickBestMatch(items: LrcLibItem[], artistHint: string): TrackLyrics | null {
  if (items.length === 0) return null;
  const artistLower = artistHint.toLowerCase();

  // 1. Prefer synced lyrics matching the artist
  const syncedByArtist = items.find(
    (i) =>
      i.syncedLyrics &&
      i.syncedLyrics.trim().length > 0 &&
      (i.artistName || '').toLowerCase().includes(artistLower)
  );
  // 2. Any synced lyrics
  const anySynced = items.find((i) => i.syncedLyrics && i.syncedLyrics.trim().length > 0);
  // 3. Plain lyrics matching artist or any plain lyrics
  const anyPlain = items.find((i) => i.plainLyrics && i.plainLyrics.trim().length > 0);

  const best = syncedByArtist || anySynced || anyPlain;
  if (!best) return null;

  return {
    synced: best.syncedLyrics ? parseLrc(best.syncedLyrics) : [],
    plain: (best.plainLyrics || '').trim(),
  };
}

export async function fetchTrackLyrics(
  title: string,
  artist: string,
  signal?: AbortSignal
): Promise<TrackLyrics | null> {
  const cleanTitle = cleanQueryPart(title);
  const cleanArtist = cleanQueryPart(artist).split(/[,&]/)[0].trim();
  const cacheKey = `${cleanArtist.toLowerCase()}::${cleanTitle.toLowerCase()}`;

  if (lyricsCache.has(cacheKey)) {
    return lyricsCache.get(cacheKey) ?? null;
  }

  const query = `${cleanArtist} ${cleanTitle}`.trim();
  if (!query) return null;

  try {
    // Pass 1: Combined query (fast, catches most songs)
    let items = await queryLrcLib({ q: query }, signal);
    let result = pickBestMatch(items, cleanArtist);

    // Pass 2: Structured track_name + artist_name if Pass 1 had no synced lyrics
    if (!result || result.synced.length === 0) {
      const structured = await queryLrcLib(
        { track_name: cleanTitle, artist_name: cleanArtist },
        signal
      );
      const better = pickBestMatch(structured, cleanArtist);
      if (better && (better.synced.length > 0 || !result)) {
        result = better;
      }
    }

    // Pass 3: Title-only fallback filtered by artist
    if (!result && cleanTitle.length >= 3) {
      const byTitle = await queryLrcLib({ track_name: cleanTitle }, signal);
      result = pickBestMatch(byTitle, cleanArtist);
    }

    lyricsCache.set(cacheKey, result);
    return result;
  } catch {
    return null;
  }
}
