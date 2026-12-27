import type { Artist, Track } from '../types/music';
import { FALLBACK_ARTWORK } from './audiusApi';

interface DeezerArtistRaw {
  id: number;
  name: string;
  picture_xl?: string;
  picture_big?: string;
  picture_medium?: string;
  nb_fan?: number;
  nb_album?: number;
}

interface DeezerTrackRaw {
  id: number;
  title: string;
  duration?: number;
  rank?: number;
  preview?: string;
  artist?: DeezerArtistRaw;
  album?: {
    title?: string;
    cover_xl?: string;
    cover_big?: string;
    cover_medium?: string;
  };
}

function deezerJsonp<T>(url: string, timeoutMs = 6000): Promise<T> {
  return new Promise((resolve, reject) => {
    if (typeof document === 'undefined' || typeof window === 'undefined') {
      reject(new Error('JSONP unavailable outside browser'));
      return;
    }

    const cbName = `__spoty_dz_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
    const script = document.createElement('script');
    const sep = url.includes('?') ? '&' : '?';
    script.src = `${url}${sep}output=jsonp&callback=${cbName}`;
    script.async = true;

    const cleanup = () => {
      clearTimeout(timer);
      delete (window as unknown as Record<string, unknown>)[cbName];
      script.remove();
    };

    const timer = setTimeout(() => {
      cleanup();
      reject(new Error('Deezer request timed out'));
    }, timeoutMs);

    (window as unknown as Record<string, unknown>)[cbName] = (data: T) => {
      cleanup();
      resolve(data);
    };

    script.onerror = () => {
      cleanup();
      reject(new Error('Deezer JSONP failed'));
    };

    document.head.appendChild(script);
  });
}

function mapDeezerTrack(raw: DeezerTrackRaw): Track | null {
  if (!raw.id || !raw.preview) return null;
  const art =
    raw.album?.cover_xl ||
    raw.album?.cover_big ||
    raw.album?.cover_medium ||
    raw.artist?.picture_big ||
    FALLBACK_ARTWORK;

  return {
    id: `deezer-${raw.id}`,
    title: raw.title || 'Untitled',
    artist: raw.artist?.name || 'Unknown Artist',
    artistId: raw.artist?.id ? `deezer-artist-${raw.artist.id}` : undefined,
    album: raw.album?.title,
    artwork: art,
    duration: raw.duration || 30,
    rank: raw.rank,
    genre: 'Music',
    source: 'deezer',
    isPreview: true,
    streamUrl: raw.preview,
  };
}

function mapDeezerArtist(raw: DeezerArtistRaw): Artist {
  return {
    id: `deezer-artist-${raw.id}`,
    name: raw.name,
    handle: raw.name.toLowerCase().replace(/\s+/g, ''),
    avatar: raw.picture_xl || raw.picture_big || raw.picture_medium || FALLBACK_ARTWORK,
    followerCount: raw.nb_fan,
    source: 'deezer',
  };
}

export async function searchDeezerCatalog(
  query: string,
  limit = 50
): Promise<{ tracks: Track[]; artists: Artist[] }> {
  const q = query.trim();
  if (!q) return { tracks: [], artists: [] };

  const [trackRes, artistRes] = await Promise.allSettled([
    deezerJsonp<{ data?: DeezerTrackRaw[] }>(
      `https://api.deezer.com/search?q=${encodeURIComponent(q)}&limit=${limit}`
    ),
    deezerJsonp<{ data?: DeezerArtistRaw[] }>(
      `https://api.deezer.com/search/artist?q=${encodeURIComponent(q)}&limit=15`
    ),
  ]);

  const tracks =
    trackRes.status === 'fulfilled' && Array.isArray(trackRes.value?.data)
      ? trackRes.value.data.map(mapDeezerTrack).filter((t): t is Track => t !== null)
      : [];

  const artists =
    artistRes.status === 'fulfilled' && Array.isArray(artistRes.value?.data)
      ? artistRes.value.data.map(mapDeezerArtist)
      : [];

  return { tracks, artists };
}

export async function getDeezerArtistWithTracks(
  artistId: string
): Promise<{ artist: Artist; tracks: Track[] }> {
  const rawId = artistId.replace(/^deezer-artist-/, '');
  const [artistRaw, topRaw] = await Promise.all([
    deezerJsonp<DeezerArtistRaw>(`https://api.deezer.com/artist/${encodeURIComponent(rawId)}`),
    deezerJsonp<{ data?: DeezerTrackRaw[] }>(
      `https://api.deezer.com/artist/${encodeURIComponent(rawId)}/top?limit=100`
    ),
  ]);

  const artist = mapDeezerArtist(artistRaw);
  const tracks = Array.isArray(topRaw?.data)
    ? topRaw.data.map(mapDeezerTrack).filter((t): t is Track => t !== null)
    : [];

  return { artist, tracks };
}
