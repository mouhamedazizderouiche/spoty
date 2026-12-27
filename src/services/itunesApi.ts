import type { Artist, Track } from '../types/music';
import { FALLBACK_ARTWORK } from './audiusApi';
import { getRegionProfile } from './regionService';

const ITUNES_BASE = 'https://itunes.apple.com';

interface ItunesResult {
  wrapperType?: string;
  kind?: string;
  trackId?: number;
  artistId?: number;
  artistName?: string;
  trackName?: string;
  collectionName?: string;
  primaryGenreName?: string;
  trackTimeMillis?: number;
  previewUrl?: string;
  artworkUrl100?: string;
  artworkUrl60?: string;
}

export function upgradeItunesArtwork(url?: string): string {
  if (!url) return FALLBACK_ARTWORK;
  return url
    .replace(/100x100bb/i, '1200x1200bb')
    .replace(/60x60bb/i, '1200x1200bb');
}

function mapItunesTrack(item: ItunesResult): Track | null {
  if (!item.trackId || !item.previewUrl) return null;
  const realDuration =
    typeof item.trackTimeMillis === 'number' && item.trackTimeMillis > 0
      ? Math.round(item.trackTimeMillis / 1000)
      : 30;
  return {
    id: `itunes-${item.trackId}`,
    title: item.trackName || 'Untitled Track',
    artist: item.artistName || 'Unknown Artist',
    artistId: item.artistId ? `itunes-artist-${item.artistId}` : undefined,
    album: item.collectionName,
    artwork: upgradeItunesArtwork(item.artworkUrl100 || item.artworkUrl60),
    duration: realDuration,
    genre: item.primaryGenreName || 'Music',
    source: 'itunes',
    isPreview: true,
    streamUrl: item.previewUrl,
  };
}

export async function searchItunesTracks(
  query: string,
  limit = 100,
  country = 'TN',
  signal?: AbortSignal
): Promise<{ tracks: Track[]; artists: Artist[] }> {
  const q = query.trim();
  if (!q) return { tracks: [], artists: [] };

  const url = new URL(`${ITUNES_BASE}/search`);
  url.searchParams.set('term', q);
  url.searchParams.set('media', 'music');
  url.searchParams.set('entity', 'song');
  url.searchParams.set('country', country);
  url.searchParams.set('limit', String(limit));

  const res = await fetch(url.toString(), { signal });
  if (!res.ok) {
    throw new Error(`iTunes API error (${res.status})`);
  }
  const json = (await res.json()) as { results?: ItunesResult[] };
  const results = Array.isArray(json.results) ? json.results : [];

  const tracks: Track[] = [];
  const artistMap = new Map<string, Artist>();

  for (const item of results) {
    const track = mapItunesTrack(item);
    if (!track) continue;
    tracks.push(track);

    if (item.artistId && item.artistName) {
      const aid = `itunes-artist-${item.artistId}`;
      if (!artistMap.has(aid)) {
        artistMap.set(aid, {
          id: aid,
          name: item.artistName,
          handle: item.artistName.toLowerCase().replace(/\s+/g, ''),
          avatar: track.artwork,
          source: 'itunes',
        });
      }
    }
  }

  return { tracks, artists: Array.from(artistMap.values()) };
}

export async function getItunesArtistWithTracks(
  artistId: string,
  signal?: AbortSignal
): Promise<{ artist: Artist; tracks: Track[] }> {
  const rawId = artistId.replace(/^itunes-artist-/, '');
  const url = new URL(`${ITUNES_BASE}/lookup`);
  url.searchParams.set('id', rawId);
  url.searchParams.set('entity', 'song');
  url.searchParams.set('country', 'TN');
  url.searchParams.set('limit', '200');

  const res = await fetch(url.toString(), { signal });
  if (!res.ok) {
    throw new Error(`iTunes lookup error (${res.status})`);
  }
  const json = (await res.json()) as { results?: ItunesResult[] };
  const results = Array.isArray(json.results) ? json.results : [];

  const artistRow = results.find((r) => r.wrapperType === 'artist');
  const tracks = results
    .filter((r) => r.wrapperType === 'track')
    .map(mapItunesTrack)
    .filter((t): t is Track => t !== null);

  const artist: Artist = {
    id: `itunes-artist-${rawId}`,
    name: artistRow?.artistName || tracks[0]?.artist || 'Artist',
    handle: (artistRow?.artistName || 'artist').toLowerCase().replace(/\s+/g, ''),
    avatar: tracks[0]?.artwork || FALLBACK_ARTWORK,
    source: 'itunes',
    trackCount: tracks.length,
  };

  return { artist, tracks };
}

export async function getRegionalHighlights(
  countryCode = 'TN',
  signal?: AbortSignal
): Promise<{ tracks: Track[]; artists: Artist[] }> {
  const profile = getRegionProfile(countryCode);
  const settled = await Promise.allSettled(
    profile.seedArtists.slice(0, 6).map((name) => searchItunesTracks(name, 4, profile.code, signal))
  );

  const trackMap = new Map<string, Track>();
  const artistMap = new Map<string, Artist>();

  for (const res of settled) {
    if (res.status !== 'fulfilled') continue;
    for (const t of res.value.tracks) {
      if (!trackMap.has(t.id)) trackMap.set(t.id, t);
    }
    for (const a of res.value.artists) {
      if (!artistMap.has(a.id)) artistMap.set(a.id, a);
    }
  }

  return {
    tracks: Array.from(trackMap.values()).slice(0, 18),
    artists: Array.from(artistMap.values()).slice(0, 10),
  };
}

export async function getTunisianHighlights(
  signal?: AbortSignal
): Promise<{ tracks: Track[]; artists: Artist[] }> {
  return getRegionalHighlights('TN', signal);
}
