const ytCache = new Map<string, string | null>();

export async function searchYouTubeVideoId(
  title: string,
  artist: string,
  apiKey: string,
  signal?: AbortSignal
): Promise<string | null> {
  const trimmedKey = apiKey.trim();
  if (!trimmedKey) return null;

  const cacheKey = `${artist.toLowerCase().trim()}::${title.toLowerCase().trim()}`;
  if (ytCache.has(cacheKey)) {
    return ytCache.get(cacheKey) ?? null;
  }

  const url = new URL('https://www.googleapis.com/youtube/v3/search');
  url.searchParams.set('part', 'snippet');
  url.searchParams.set('type', 'video');
  url.searchParams.set('videoCategoryId', '10'); // Music
  url.searchParams.set('maxResults', '1');
  url.searchParams.set('q', `${artist} ${title} official audio`);
  url.searchParams.set('key', trimmedKey);

  try {
    const res = await fetch(url.toString(), { signal });
    if (!res.ok) return null;
    const json = (await res.json()) as { items?: { id?: { videoId?: string } }[] };
    const videoId = json.items?.[0]?.id?.videoId || null;
    ytCache.set(cacheKey, videoId);
    return videoId;
  } catch {
    return null;
  }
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
