export interface YouTubeSearchResult {
  videoIds: string[];
  error?: string;
}

interface SearchSnippetItem {
  id?: { videoId?: string };
  snippet?: {
    title?: string;
    channelTitle?: string;
  };
}

interface VideoDetailItem {
  id?: string;
  snippet?: {
    title?: string;
    channelTitle?: string;
  };
  status?: {
    embeddable?: boolean;
    privacyStatus?: string;
    uploadStatus?: string;
  };
  contentDetails?: {
    regionRestriction?: {
      allowed?: string[];
      blocked?: string[];
    };
  };
}

const ytCache = new Map<string, YouTubeSearchResult>();
const blockedVideoIds = new Set<string>();

/**
 * Mark a YouTube videoId as blocked (Error 100/101/150) for this session
 * and evict it from cached search results so retries pick another embeddable upload.
 */
export function markYouTubeVideoBlocked(videoId: string): void {
  if (!videoId) return;
  blockedVideoIds.add(videoId);
  for (const [key, res] of ytCache.entries()) {
    if (res.videoIds.includes(videoId)) {
      const remaining = res.videoIds.filter((id) => id !== videoId);
      if (remaining.length > 0) {
        ytCache.set(key, { ...res, videoIds: remaining });
      } else {
        ytCache.delete(key);
      }
    }
  }
}

export function clearYouTubeCachesForTest(): void {
  ytCache.clear();
  blockedVideoIds.clear();
}

/**
 * Score candidate uploads for maximum runtime embeddability inside iOS WKWebView & web iframes.
 * Major-label VEVO & auto-generated "- Topic" channels frequently pass `embeddable=true`
 * in metadata yet still trigger runtime Error 150 via Content ID rights policies, whereas
 * clean lyric/audio/visualizer uploads play smoothly. We keep ALL embeddable candidates
 * as fallbacks, just prioritizing higher-success uploads first.
 */
function scoreEmbeddability(title: string, channelTitle: string): number {
  const t = title.toLowerCase();
  const c = channelTitle.toLowerCase();
  let score = 0;

  // Prefer lyric/audio/paroles/acoustic/visualizer uploads (far fewer Error 150 blocks)
  if (/\b(lyrics?|paroles?|كلمات|lyric video|audio|visualizer)\b/i.test(t)) {
    score += 35;
  }
  if (/\b(live|acoustic|session|unplugged|remix)\b/i.test(t)) {
    score += 10;
  }

  // Demote channels known for strict runtime Error 150 Content ID blocks (still kept as fallback)
  if (/vevo$/i.test(c) || c.includes('vevo')) {
    score -= 40;
  }
  if (c.endsWith(' - topic')) {
    score -= 25;
  }
  if (/\b(official music video|clip officiel|official video)\b/i.test(t)) {
    score -= 15;
  }

  return score;
}

function isRegionBlocked(item: VideoDetailItem, countryCode?: string): boolean {
  const rr = item.contentDetails?.regionRestriction;
  if (!rr || !countryCode) return false;
  const cc = countryCode.toUpperCase();
  if (Array.isArray(rr.blocked) && rr.blocked.includes(cc)) return true;
  if (Array.isArray(rr.allowed) && rr.allowed.length > 0 && !rr.allowed.includes(cc)) {
    return true;
  }
  return false;
}

async function verifyAndRankCandidates(
  rawItems: SearchSnippetItem[],
  apiKey: string,
  countryCode?: string,
  excludeIds?: Set<string>,
  signal?: AbortSignal
): Promise<string[]> {
  const snippetMap = new Map<string, { title: string; channelTitle: string }>();
  const orderedIds: string[] = [];

  for (const item of rawItems) {
    const id = item.id?.videoId;
    if (!id || blockedVideoIds.has(id) || excludeIds?.has(id) || snippetMap.has(id)) {
      continue;
    }
    snippetMap.set(id, {
      title: item.snippet?.title || '',
      channelTitle: item.snippet?.channelTitle || '',
    });
    orderedIds.push(id);
  }

  if (orderedIds.length === 0) return [];

  // 1 quota unit batch check via videos.list to drop non-embeddable & region-locked items
  let verifiedIds = orderedIds;
  try {
    const detailsUrl = new URL('https://www.googleapis.com/youtube/v3/videos');
    detailsUrl.searchParams.set('part', 'status,contentDetails,snippet');
    detailsUrl.searchParams.set('id', orderedIds.join(','));
    detailsUrl.searchParams.set('key', apiKey);

    const detailsRes = await fetch(detailsUrl.toString(), { signal });
    if (detailsRes.ok) {
      const detailsJson = (await detailsRes.json()) as { items?: VideoDetailItem[] };
      if (Array.isArray(detailsJson.items) && detailsJson.items.length > 0) {
        const passed: string[] = [];
        for (const v of detailsJson.items) {
          const id = v.id;
          if (!id) continue;
          if (v.status?.embeddable === false) continue;
          if (v.status?.privacyStatus && v.status.privacyStatus !== 'public') continue;
          if (isRegionBlocked(v, countryCode)) continue;
          if (v.snippet) {
            snippetMap.set(id, {
              title: v.snippet.title || snippetMap.get(id)?.title || '',
              channelTitle: v.snippet.channelTitle || snippetMap.get(id)?.channelTitle || '',
            });
          }
          passed.push(id);
        }
        if (passed.length > 0) {
          verifiedIds = passed;
        }
      }
    }
  } catch {
    // Gracefully fall back to search.list candidates if videos.list fails
  }

  return [...verifiedIds].sort((a, b) => {
    const infoA = snippetMap.get(a) || { title: '', channelTitle: '' };
    const infoB = snippetMap.get(b) || { title: '', channelTitle: '' };
    return (
      scoreEmbeddability(infoB.title, infoB.channelTitle) -
      scoreEmbeddability(infoA.title, infoA.channelTitle)
    );
  });
}

async function runYouTubeSearchQuery(
  query: string,
  apiKey: string,
  countryCode?: string,
  excludeIds?: Set<string>,
  signal?: AbortSignal
): Promise<YouTubeSearchResult> {
  const url = new URL('https://www.googleapis.com/youtube/v3/search');
  url.searchParams.set('part', 'snippet');
  url.searchParams.set('type', 'video');
  url.searchParams.set('videoEmbeddable', 'true');
  url.searchParams.set('maxResults', '15');
  url.searchParams.set('q', query);
  url.searchParams.set('key', apiKey);
  if (countryCode && /^[A-Z]{2}$/i.test(countryCode)) {
    url.searchParams.set('regionCode', countryCode.toUpperCase());
  }

  try {
    const res = await fetch(url.toString(), { signal });
    const json = (await res.json()) as {
      items?: SearchSnippetItem[];
      error?: { message?: string; errors?: { reason?: string }[] };
    };

    if (!res.ok) {
      const reason = json.error?.errors?.[0]?.reason;
      const msg =
        reason === 'quotaExceeded'
          ? 'YouTube API daily quota reached (resets tomorrow).'
          : json.error?.message || `YouTube API error (${res.status})`;
      return { videoIds: [], error: msg };
    }

    const videoIds = await verifyAndRankCandidates(
      json.items || [],
      apiKey,
      countryCode,
      excludeIds,
      signal
    );

    return { videoIds };
  } catch {
    return { videoIds: [], error: 'Network error reaching YouTube Data API.' };
  }
}

export async function searchYouTubeVideoIds(
  title: string,
  artist: string,
  apiKey: string,
  signal?: AbortSignal,
  countryCode?: string
): Promise<YouTubeSearchResult> {
  const trimmedKey = apiKey.trim();
  if (!trimmedKey) {
    return { videoIds: [], error: 'No YouTube API key configured.' };
  }

  const cacheKey = `${artist.toLowerCase().trim()}::${title.toLowerCase().trim()}::${(countryCode || '').toUpperCase()}`;
  const cached = ytCache.get(cacheKey);
  if (cached) {
    const unblocked = cached.videoIds.filter((id) => !blockedVideoIds.has(id));
    if (unblocked.length > 0) {
      return { videoIds: unblocked };
    }
  }

  const result = await runYouTubeSearchQuery(
    `${artist} ${title} lyrics audio`,
    trimmedKey,
    countryCode,
    undefined,
    signal
  );

  if (result.videoIds.length > 0) {
    ytCache.set(cacheKey, result);
  }
  return result;
}

/**
 * Pass 2 fallback search when every Pass 1 videoId is blocked from embedding (Error 150/101).
 * Looks specifically for paroles / lyrics / live / acoustic / fan uploads that permit embedding.
 */
export async function searchYouTubeFallbackVideoIds(
  title: string,
  artist: string,
  apiKey: string,
  excludeIds: Set<string>,
  countryCode?: string,
  signal?: AbortSignal
): Promise<YouTubeSearchResult> {
  const trimmedKey = apiKey.trim();
  if (!trimmedKey) {
    return { videoIds: [], error: 'No YouTube API key configured.' };
  }

  return runYouTubeSearchQuery(
    `${title} ${artist} paroles OR lyrics OR live OR acoustic`,
    trimmedKey,
    countryCode,
    excludeIds,
    signal
  );
}

export async function searchYouTubeVideoId(
  title: string,
  artist: string,
  apiKey: string,
  signal?: AbortSignal,
  countryCode?: string
): Promise<string | null> {
  const res = await searchYouTubeVideoIds(title, artist, apiKey, signal, countryCode);
  return res.videoIds[0] || null;
}

export interface YTPlayerInstance {
  loadVideoById: (videoId: string) => void;
  playVideo: () => void;
  pauseVideo: () => void;
  stopVideo: () => void;
  seekTo: (seconds: number, allowSeekAhead?: boolean) => void;
  setVolume: (vol0to100: number) => void;
  setPlaybackRate: (rate: number) => void;
  getCurrentTime: () => number;
  getDuration: () => number;
  getPlayerState: () => number;
  getIframe?: () => HTMLIFrameElement;
  destroy: () => void;
}

let ytApiPromise: Promise<void> | null = null;

export function loadYouTubeIframeApi(): Promise<void> {
  if (typeof window === 'undefined' || typeof document === 'undefined') {
    return Promise.reject(new Error('No browser window'));
  }

  const win = window as unknown as {
    YT?: { Player?: unknown };
    onYouTubeIframeAPIReady?: () => void;
  };

  if (win.YT?.Player) {
    return Promise.resolve();
  }

  if (!ytApiPromise) {
    ytApiPromise = new Promise<void>((resolve) => {
      const prev = win.onYouTubeIframeAPIReady;
      win.onYouTubeIframeAPIReady = () => {
        prev?.();
        resolve();
      };
      const tag = document.createElement('script');
      tag.src = 'https://www.youtube.com/iframe_api';
      tag.async = true;
      document.head.appendChild(tag);
    });
  }

  return ytApiPromise;
}
