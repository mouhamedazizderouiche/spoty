import type { PodcastShow, Track } from '../types/music';
import { FALLBACK_ARTWORK } from './audiusApi';
import {
  fetchYouTubePodcastEpisodes,
  searchYouTubePodcastShows,
} from './youtubeApi';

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

// Arabic/Latin & MENA podcast creator alias expansion so Latin spellings (e.g. "Abulsadiq")
// immediately match both Arabic RSS shows & YouTube storytelling channels
const PODCAST_QUERY_ALIASES: Record<string, string[]> = {
  abulsadiq: ['Abulsadiq - ابو الصادق', 'ابو الصادق', 'Abu Sadiq'],
  abousadiq: ['Abulsadiq - ابو الصادق', 'ابو الصادق', 'Abu Sadiq'],
  abosadiq: ['Abulsadiq - ابو الصادق', 'ابو الصادق'],
  abualsadiq: ['Abulsadiq - ابو الصادق', 'ابو الصادق'],
  qisas: ['قصص', 'قصص رون'],
  qisasron: ['قصص رون'],
  finjan: ['فنجان مع عبدالرحمن أبومالح', 'فنجان'],
  fenjan: ['فنجان'],
  bedoonwaraq: ['بدون ورق'],
  bidounwaraq: ['بدون ورق'],
  daheeh: ['الدحيح', 'Al Daheeh'],
  eldaheeh: ['الدحيح'],
  fareshour: ['فارس عاشور'],
  faresashour: ['فارس عاشور'],
  thmanyah: ['ثمانية'],
  takhayaal: ['تخيل بودكاست'],
  abjora: ['أبجورة'],
  morb3: ['مربع'],
};

function expandPodcastQuery(rawQuery: string): string[] {
  const q = rawQuery.trim();
  if (!q) return [];
  const compact = q
    .toLowerCase()
    .replace(/[^a-z0-9\u0600-\u06ff]+/g, '');
  const variants = new Set<string>([q]);
  if (PODCAST_QUERY_ALIASES[compact]) {
    for (const v of PODCAST_QUERY_ALIASES[compact]) variants.add(v);
  }
  // Auto-split merged "abul..." / "abou..." / "abu..." prefixes (e.g. Abulsadiq -> Abu Sadiq)
  if (/^ab(?:ul|ou|o|u)[a-z]{3,}$/i.test(compact)) {
    const rest = compact.replace(/^ab(?:ul|ou|o|u)/i, '');
    variants.add(`Abu ${rest}`);
  }
  return Array.from(variants);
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

async function fetchItunesPodcastBatch(
  term: string,
  storefront: string,
  limit: number,
  signal?: AbortSignal
): Promise<PodcastShow[]> {
  const url = `https://itunes.apple.com/search?media=podcast&entity=podcast&country=${encodeURIComponent(
    storefront
  )}&limit=${limit}&term=${encodeURIComponent(term)}`;
  try {
    const res = await fetch(url, { signal });
    if (!res.ok) return [];
    const json = (await res.json()) as { results?: ItunesPodcastRaw[] };
    const out: PodcastShow[] = [];
    for (const item of json.results || []) {
      const mapped = mapItunesPodcast(item);
      if (mapped) out.push(mapped);
    }
    return out;
  } catch {
    return [];
  }
}

/**
 * Multi-storefront Podcast Search (user country + US + SA) with Arabic/Latin alias expansion
 * AND YouTube Storytelling/Podcast channels (>100,000 subscribers, e.g. Abulsadiq - ابو الصادق).
 */
export async function searchPodcasts(
  query: string,
  countryCode = 'TN',
  limit = 24,
  signal?: AbortSignal,
  youtubeApiKey = ''
): Promise<PodcastShow[]> {
  const q = query.trim();
  if (!q) return [];
  const country = /^[A-Z]{2}$/i.test(countryCode) ? countryCode.toUpperCase() : 'US';
  const variants = expandPodcastQuery(q);
  const storefronts = Array.from(new Set([country, 'US', 'SA'])).slice(0, 2);

  const tasks: Promise<PodcastShow[]>[] = [];
  for (const term of variants.slice(0, 2)) {
    for (const sf of storefronts) {
      tasks.push(fetchItunesPodcastBatch(term, sf, 12, signal));
    }
  }

  // Also search high-authority YouTube storytelling/podcast channels (>100K subscribers)
  if (youtubeApiKey.trim()) {
    tasks.push(searchYouTubePodcastShows(variants[0], youtubeApiKey, 8, signal));
    if (variants[1]) {
      tasks.push(searchYouTubePodcastShows(variants[1], youtubeApiKey, 6, signal));
    }
  }

  const settled = await Promise.allSettled(tasks);
  const seen = new Set<string>();
  const ytShows: PodcastShow[] = [];
  const rssShows: PodcastShow[] = [];

  for (const r of settled) {
    if (r.status !== 'fulfilled') continue;
    for (const show of r.value) {
      const dedupeKey = `${show.id}::${show.title.toLowerCase()}`;
      if (seen.has(show.id) || seen.has(dedupeKey)) continue;
      seen.add(show.id);
      seen.add(dedupeKey);
      if (show.youtubeChannelId) ytShows.push(show);
      else rssShows.push(show);
    }
  }

  // Prioritize exact-name YouTube creators (e.g. Abulsadiq) alongside matching RSS podcasts
  const qLower = q.toLowerCase();
  const combined = [...ytShows, ...rssShows].sort((a, b) => {
    const aExact = a.title.toLowerCase().includes(qLower) ? 1 : 0;
    const bExact = b.title.toLowerCase().includes(qLower) ? 1 : 0;
    if (aExact !== bExact) return bExact - aExact;
    return (b.subscriberCount || 0) - (a.subscriberCount || 0);
  });

  return combined.slice(0, limit);
}

const REGION_PODCAST_SEEDS: Record<string, string[]> = {
  TN: ['قصص رون', 'فنجان', 'بدون ورق', 'تونس', 'خرافات', 'تخيل بودكاست'],
  MA: ['قصص رون', 'فنجان', 'بدون ورق', 'maroc', 'خرافات'],
  DZ: ['قصص رون', 'فنجان', 'بدون ورق', 'algerie', 'خرافات'],
  EG: ['فنجان', 'بدون ورق', 'قصص رون', 'بودكاست عربي', 'خرافات'],
  SA: ['فنجان', 'بدون ورق', 'ثمانية', 'قصص رون', 'مربع'],
  FR: ['podcast france', 'affaires sensibles', 'rap', 'histoires', 'hondelatte'],
  US: ['joe rogan', 'huberman lab', 'lex fridman', 'music podcast', 'true crime'],
  GB: ['bbc podcast', 'diary of a ceo', 'music', 'stories'],
};

const YOUTUBE_STORYTELLING_SEEDS: Record<string, string[]> = {
  TN: ['Abulsadiq ابو الصادق', 'الدحيح', 'فارس عاشور'],
  MA: ['Abulsadiq ابو الصادق', 'الدحيح', 'فارس عاشور'],
  DZ: ['Abulsadiq ابو الصادق', 'الدحيح', 'فارس عاشور'],
  EG: ['الدحيح', 'Abulsadiq ابو الصادق', 'فارس عاشور'],
  SA: ['Abulsadiq ابو الصادق', 'ثمانية فنجان', 'الدحيح'],
  FR: ['Legend Guillaume Pley', 'Thinkerview'],
  US: ['Joe Rogan Experience', 'Lex Fridman'],
};

export async function getPopularPodcasts(
  countryCode = 'TN',
  limit = 24,
  signal?: AbortSignal,
  youtubeApiKey = ''
): Promise<PodcastShow[]> {
  const code = countryCode.toUpperCase();
  const seeds = REGION_PODCAST_SEEDS[code] || REGION_PODCAST_SEEDS.US;
  const tasks: Promise<PodcastShow[]>[] = seeds
    .slice(0, 5)
    .map((term) => fetchItunesPodcastBatch(term, 'US', 6, signal));

  if (youtubeApiKey.trim()) {
    const ytSeeds = YOUTUBE_STORYTELLING_SEEDS[code] || YOUTUBE_STORYTELLING_SEEDS.US;
    for (const term of ytSeeds.slice(0, 2)) {
      tasks.push(searchYouTubePodcastShows(term, youtubeApiKey, 3, signal));
    }
  }

  const batches = await Promise.allSettled(tasks);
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
      ? new Date(pubMatch[1]).toLocaleDateString(undefined, {
          month: 'short',
          day: 'numeric',
          year: 'numeric',
        })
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
 * Fetches full-length episodes for EITHER:
 * - A YouTube Storytelling / Podcast Channel (e.g. Abulsadiq - ابو الصادق, >70K views)
 * - An official public RSS Podcast feed (MP3/M4A episodes with legal offline download)
 */
export async function fetchPodcastEpisodes(
  show: PodcastShow,
  limit = 40,
  signal?: AbortSignal,
  youtubeApiKey = ''
): Promise<Track[]> {
  if (show.youtubeChannelId && youtubeApiKey.trim()) {
    return fetchYouTubePodcastEpisodes(
      show.youtubeChannelId,
      show.title,
      youtubeApiKey,
      limit,
      signal
    );
  }

  if (!show.feedUrl) return [];

  // 1. Direct RSS XML fetch (works on native iOS WKWebView & CORS-friendly hosts)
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
        ? new Date(ep.pubDate).toLocaleDateString(undefined, {
            month: 'short',
            day: 'numeric',
            year: 'numeric',
          })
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
