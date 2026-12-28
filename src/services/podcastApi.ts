import type { PodcastShow, Track } from '../types/music';
import { FALLBACK_ARTWORK } from './audiusApi';

interface ItunesPodcastRaw {
  collectionId?: number;
  trackId?: number;
  collectionName?: string;
  trackName?: string;
  artistName?: string;
  artworkUrl600?: string;
  artworkUrl100?: string;
  feedUrl?: string;
  primaryGenreName?: string;
  trackCount?: number;
}

function mapItunesPodcast(raw: ItunesPodcastRaw): PodcastShow | null {
  const feedUrl = (raw.feedUrl || '').trim();
  if (!feedUrl.startsWith('http')) return null;
  const idNum = raw.collectionId || raw.trackId;
  if (!idNum) return null;
  const artwork =
    raw.artworkUrl600 ||
    (raw.artworkUrl100 ? raw.artworkUrl100.replace(/100x100bb/i, '600x600bb') : FALLBACK_ARTWORK);
  return {
    id: `podcast-${idNum}`,
    title: (raw.collectionName || raw.trackName || 'Podcast').trim(),
    author: (raw.artistName || 'Podcast').trim(),
    artwork,
    feedUrl,
    genre: raw.primaryGenreName || 'Podcast',
    episodeCount: raw.trackCount,
  };
}

export async function searchPodcasts(
  query: string,
  countryCode = 'TN',
  limit = 18,
  signal?: AbortSignal
): Promise<PodcastShow[]> {
  const q = query.trim();
  if (!q) return [];
  const country = /^[A-Z]{2}$/i.test(countryCode) ? countryCode.toUpperCase() : 'US';
  const url = `https://itunes.apple.com/search?media=podcast&entity=podcast&country=${encodeURIComponent(country)}&limit=${limit}&term=${encodeURIComponent(q)}`;
  try {
    const res = await fetch(url, { signal });
    if (!res.ok) return [];
    const json = (await res.json()) as { results?: ItunesPodcastRaw[] };
    const seen = new Set<string>();
    const out: PodcastShow[] = [];
    for (const item of json.results || []) {
      const mapped = mapItunesPodcast(item);
      if (!mapped || seen.has(mapped.id)) continue;
      seen.add(mapped.id);
      out.push(mapped);
    }
    return out;
  } catch {
    return [];
  }
}

const REGION_PODCAST_SEEDS: Record<string, string[]> = {
  TN: ['قصص', 'تونس', 'arabic podcast', 'rap'],
  MA: ['قصص', 'maroc', 'arabic podcast'],
  DZ: ['قصص', 'algerie', 'arabic podcast'],
  EG: ['قصص', 'بودكاست عربي', 'مصر'],
  SA: ['بودكاست', 'قصص', 'فنجان'],
  FR: ['podcast france', 'rap', 'histoires'],
  US: ['music podcast', 'comedy', 'technology'],
  GB: ['bbc podcast', 'music', 'stories'],
};

export async function getPopularPodcasts(
  countryCode = 'TN',
  limit = 16,
  signal?: AbortSignal
): Promise<PodcastShow[]> {
  const code = countryCode.toUpperCase();
  const seeds = REGION_PODCAST_SEEDS[code] || REGION_PODCAST_SEEDS.US;
  const batches = await Promise.allSettled(
    seeds.slice(0, 2).map((term) => searchPodcasts(term, code, 10, signal))
  );

  const seen = new Set<string>();
  const shows: PodcastShow[] = [];
  for (const b of batches) {
    if (b.status !== 'fulfilled') continue;
    for (const show of b.value) {
      if (seen.has(show.id)) continue;
      seen.add(show.id);
      shows.push(show);
      if (shows.length >= limit) return shows;
    }
  }
  return shows;
}

export function parsePodcastDuration(raw?: string | number): number {
  if (typeof raw === 'number' && Number.isFinite(raw)) return Math.max(0, Math.round(raw));
  if (!raw) return 0;
  const str = String(raw).trim();
  if (/^\d+$/.test(str)) return Number(str);
  const parts = str.split(':').map((p) => Number(p));
  if (parts.some((n) => Number.isNaN(n))) return 0;
  if (parts.length === 3) return parts[0] * 3600 + parts[1] * 60 + parts[2];
  if (parts.length === 2) return parts[0] * 60 + parts[1];
  return 0;
}

function parseRssXmlEpisodes(xmlText: string, show: PodcastShow, limit: number): Track[] {
  const items: Track[] = [];
  const itemMatches = xmlText.match(/<item\b[\s\S]*?<\/item>/gi) || [];

  for (let i = 0; i < itemMatches.length && items.length < limit; i++) {
    const block = itemMatches[i];
    const encMatch = block.match(/<enclosure[^>]+url=["']([^"']+)["'][^>]*>/i);
    const streamUrl = encMatch?.[1]?.replace(/&amp;/g, '&').trim();
    if (!streamUrl || !streamUrl.startsWith('http')) continue;

    const titleMatch = block.match(/<title>(?:<!\[CDATA\[)?([\s\S]*?)(?:\]\]>)?<\/title>/i);
    const rawTitle = (titleMatch?.[1] || `Episode ${i + 1}`)
      .replace(/&amp;/g, '&')
      .replace(/&quot;/g, '"')
      .replace(/&#39;|&apos;/g, "'")
      .replace(/<[^>]+>/g, '')
      .trim();

    const durMatch = block.match(/<itunes:duration>([^<]+)<\/itunes:duration>/i);
    const imgMatch = block.match(/<itunes:image[^>]+href=["']([^"']+)["']/i);
    const pubMatch = block.match(/<pubDate>([^<]+)<\/pubDate>/i);
    const pubLabel = pubMatch?.[1]
      ? new Date(pubMatch[1]).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' })
      : '';

    items.push({
      id: `${show.id}-ep-${i}-${encodeURIComponent(streamUrl.slice(-24))}`,
      title: rawTitle || `Episode ${i + 1}`,
      artist: pubLabel ? `${show.author} • ${pubLabel}` : show.author,
      album: show.title,
      artwork: imgMatch?.[1] || show.artwork || FALLBACK_ARTWORK,
      duration: parsePodcastDuration(durMatch?.[1]),
      genre: show.genre || 'Podcast',
      source: 'podcast',
      isLive: false,
      isPreview: false,
      streamUrl,
    });
  }

  return items;
}

/**
 * Fetches full-length MP3/M4A podcast episodes directly from the show's official public RSS feed,
 * with automatic fallback to rss2json if a feed restricts browser CORS headers.
 */
export async function fetchPodcastEpisodes(
  show: PodcastShow,
  limit = 40,
  signal?: AbortSignal
): Promise<Track[]> {
  // 1. Direct RSS XML fetch (works on native iOS WKWebView & CORS-friendly hosts like Anchor/BBC/Podbean)
  try {
    const res = await fetch(show.feedUrl, { signal });
    if (res.ok) {
      const xml = await res.text();
      const parsed = parseRssXmlEpisodes(xml, show, limit);
      if (parsed.length > 0) return parsed;
    }
  } catch {
    if (signal?.aborted) throw new DOMException('Aborted', 'AbortError');
  }

  // 2. CORS-safe rss2json fallback for browser preview
  try {
    const proxyUrl = `https://api.rss2json.com/v1/api.json?rss_url=${encodeURIComponent(show.feedUrl)}`;
    const res = await fetch(proxyUrl, { signal });
    if (!res.ok) return [];
    const json = (await res.json()) as {
      items?: {
        title?: string;
        pubDate?: string;
        thumbnail?: string;
        enclosure?: { link?: string; duration?: number | string };
      }[];
    };

    const tracks: Track[] = [];
    for (let i = 0; i < (json.items || []).length && tracks.length < limit; i++) {
      const ep = json.items![i];
      const streamUrl = ep.enclosure?.link?.trim();
      if (!streamUrl || !streamUrl.startsWith('http')) continue;
      const pubLabel = ep.pubDate
        ? new Date(ep.pubDate).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' })
        : '';
      tracks.push({
        id: `${show.id}-ep-${i}-${encodeURIComponent(streamUrl.slice(-24))}`,
        title: (ep.title || `Episode ${i + 1}`).trim(),
        artist: pubLabel ? `${show.author} • ${pubLabel}` : show.author,
        album: show.title,
        artwork: ep.thumbnail || show.artwork || FALLBACK_ARTWORK,
        duration: parsePodcastDuration(ep.enclosure?.duration),
        genre: show.genre || 'Podcast',
        source: 'podcast',
        isLive: false,
        isPreview: false,
        streamUrl,
      });
    }
    return tracks;
  } catch {
    return [];
  }
}
