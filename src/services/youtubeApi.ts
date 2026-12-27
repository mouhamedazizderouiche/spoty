export interface YouTubeSearchResult {
  videoIds: string[];
  error?: string;
}

const ytCache = new Map<string, YouTubeSearchResult>();

export async function searchYouTubeVideoIds(
  title: string,
  artist: string,
  apiKey: string,
  signal?: AbortSignal
): Promise<YouTubeSearchResult> {
  const trimmedKey = apiKey.trim();
  if (!trimmedKey) {
    return { videoIds: [], error: 'No YouTube API key configured.' };
  }

  const cacheKey = `${artist.toLowerCase().trim()}::${title.toLowerCase().trim()}`;
  const cached = ytCache.get(cacheKey);
  if (cached && cached.videoIds.length > 0) {
    return cached;
  }

  const url = new URL('https://www.googleapis.com/youtube/v3/search');
  url.searchParams.set('part', 'snippet');
  url.searchParams.set('type', 'video');
  url.searchParams.set('videoEmbeddable', 'true');
  url.searchParams.set('maxResults', '10');
  url.searchParams.set('q', `${artist} ${title} lyrics audio`);
  url.searchParams.set('key', trimmedKey);

  try {
    const res = await fetch(url.toString(), { signal });
    const json = (await res.json()) as {
      items?: { id?: { videoId?: string } }[];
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

    const videoIds = (json.items || [])
      .map((i) => i.id?.videoId)
      .filter((id): id is string => Boolean(id));

    const result: YouTubeSearchResult = { videoIds };
    if (videoIds.length > 0) {
      ytCache.set(cacheKey, result);
    }
    return result;
  } catch {
    return { videoIds: [], error: 'Network error reaching YouTube Data API.' };
  }
}

export async function searchYouTubeVideoId(
  title: string,
  artist: string,
  apiKey: string,
  signal?: AbortSignal
): Promise<string | null> {
  const res = await searchYouTubeVideoIds(title, artist, apiKey, signal);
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
