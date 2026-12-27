import type { Artist, Playlist, Track } from '../types/music';
import { getArtistWithTracks, searchCatalog } from './audiusApi';
import { getItunesArtistWithTracks, searchItunesTracks } from './itunesApi';
import { searchArchiveMusic } from './archiveApi';
import { searchRadioStations } from './radioApi';

export async function searchAllCatalogs(
  query: string,
  signal?: AbortSignal
): Promise<{
  tracks: Track[];
  artists: Artist[];
  playlists: Playlist[];
  radioStations: Track[];
}> {
  const q = query.trim();
  if (!q) return { tracks: [], artists: [], playlists: [], radioStations: [] };

  const [audiusRes, itunesRes, archiveRes, radioRes] = await Promise.allSettled([
    searchCatalog(q, signal),
    searchItunesTracks(q, 100, 'TN', signal),
    searchArchiveMusic(q, 15, signal),
    searchRadioStations(q, 15, signal),
  ]);

  const audiusTracks = audiusRes.status === 'fulfilled' ? audiusRes.value.tracks : [];
  const audiusArtists = audiusRes.status === 'fulfilled' ? audiusRes.value.artists : [];
  const playlists = audiusRes.status === 'fulfilled' ? audiusRes.value.playlists : [];

  const itunesTracks = itunesRes.status === 'fulfilled' ? itunesRes.value.tracks : [];
  const itunesArtists = itunesRes.status === 'fulfilled' ? itunesRes.value.artists : [];
  const archiveTracks = archiveRes.status === 'fulfilled' ? archiveRes.value : [];
  const radioStations = radioRes.status === 'fulfilled' ? radioRes.value : [];

  const seenKeys = new Set<string>();
  const mergedTracks: Track[] = [];
  const addUnique = (t: Track) => {
    const key = `${t.artist.toLowerCase()}::${t.title.toLowerCase()}`;
    if (seenKeys.has(key)) return;
    seenKeys.add(key);
    mergedTracks.push(t);
  };

  // Interleave full-length Audius & Archive tracks with iTunes global/Tunisian catalog
  const fullTracks = [...audiusTracks, ...archiveTracks];
  const maxLen = Math.max(fullTracks.length, itunesTracks.length);
  for (let i = 0; i < maxLen; i++) {
    if (i < itunesTracks.length) addUnique(itunesTracks[i]);
    if (i < fullTracks.length) addUnique(fullTracks[i]);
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
    radioStations,
  };
}

export async function getAnyArtistWithTracks(
  artistId: string,
  artistNameHint?: string,
  signal?: AbortSignal
): Promise<{ artist: Artist; tracks: Track[] }> {
  const base = artistId.startsWith('itunes-artist-')
    ? await getItunesArtistWithTracks(artistId, signal)
    : await getArtistWithTracks(artistId, signal);

  const name = (artistNameHint || base.artist.name || '').trim();
  if (!name) return base;

  // Also gather collaborations, other storefront songs, and full-length Audius tracks by this artist
  const [extraItunes, extraAudius] = await Promise.allSettled([
    searchItunesTracks(name, 200, 'US', signal),
    searchCatalog(name, signal),
  ]);

  const needle = name.toLowerCase();
  const seen = new Set<string>();
  const merged: Track[] = [];
  const pushUnique = (t: Track) => {
    const key = `${t.title.toLowerCase().trim()}::${t.source}`;
    if (seen.has(key)) return;
    seen.add(key);
    merged.push(t);
  };

  for (const t of base.tracks) pushUnique(t);

  if (extraAudius.status === 'fulfilled') {
    for (const t of extraAudius.value.tracks) {
      if (t.artist.toLowerCase().includes(needle) || t.title.toLowerCase().includes(needle)) {
        pushUnique(t);
      }
    }
  }

  if (extraItunes.status === 'fulfilled') {
    for (const t of extraItunes.value.tracks) {
      if (t.artist.toLowerCase().includes(needle)) {
        pushUnique(t);
      }
    }
  }

  return { artist: base.artist, tracks: merged };
}
