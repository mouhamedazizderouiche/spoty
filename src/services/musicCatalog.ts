import type { Artist, Playlist, Track } from '../types/music';
import { getArtistWithTracks, searchCatalog } from './audiusApi';
import { getItunesArtistWithTracks, searchItunesTracks } from './itunesApi';

export async function searchAllCatalogs(
  query: string,
  signal?: AbortSignal
): Promise<{ tracks: Track[]; artists: Artist[]; playlists: Playlist[] }> {
  const q = query.trim();
  if (!q) return { tracks: [], artists: [], playlists: [] };

  const [audiusRes, itunesRes] = await Promise.allSettled([
    searchCatalog(q, signal),
    searchItunesTracks(q, 100, 'TN', signal),
  ]);

  const audiusTracks = audiusRes.status === 'fulfilled' ? audiusRes.value.tracks : [];
  const audiusArtists = audiusRes.status === 'fulfilled' ? audiusRes.value.artists : [];
  const playlists = audiusRes.status === 'fulfilled' ? audiusRes.value.playlists : [];

  const itunesTracks = itunesRes.status === 'fulfilled' ? itunesRes.value.tracks : [];
  const itunesArtists = itunesRes.status === 'fulfilled' ? itunesRes.value.artists : [];

  // Interleave/prioritize strong matches: keep iTunes Tunisian/mainstream & Audius full tracks together
  const seenKeys = new Set<string>();
  const mergedTracks: Track[] = [];
  const addUnique = (t: Track) => {
    const key = `${t.artist.toLowerCase()}::${t.title.toLowerCase()}`;
    if (seenKeys.has(key)) return;
    seenKeys.add(key);
    mergedTracks.push(t);
  };

  // Show exact/relevant Audius full tracks alongside iTunes global/Tunisian hits
  const maxLen = Math.max(audiusTracks.length, itunesTracks.length);
  for (let i = 0; i < maxLen; i++) {
    if (i < itunesTracks.length) addUnique(itunesTracks[i]);
    if (i < audiusTracks.length) addUnique(audiusTracks[i]);
  }

  const seenArtists = new Set<string>();
  const mergedArtists: Artist[] = [];
  for (const a of [...itunesArtists, ...audiusArtists]) {
    const key = a.name.toLowerCase().trim();
    if (seenArtists.has(key)) continue;
    seenArtists.add(key);
    mergedArtists.push(a);
  }

  return {
    tracks: mergedTracks,
    artists: mergedArtists,
    playlists,
  };
}

export async function getAnyArtistWithTracks(
  artistId: string,
  signal?: AbortSignal
): Promise<{ artist: Artist; tracks: Track[] }> {
  if (artistId.startsWith('itunes-artist-')) {
    return getItunesArtistWithTracks(artistId, signal);
  }
  return getArtistWithTracks(artistId, signal);
}
