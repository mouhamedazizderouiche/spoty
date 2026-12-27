import type { Artist, Playlist, Track } from '../types/music';
import { getArtistWithTracks, searchCatalog } from './audiusApi';
import { getItunesArtistWithTracks, searchItunesTracks } from './itunesApi';
import { getDeezerArtistWithTracks, searchDeezerCatalog } from './deezerApi';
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

  const [audiusRes, deezerRes, itunesRes, archiveRes, radioRes] = await Promise.allSettled([
    searchCatalog(q, signal),
    searchDeezerCatalog(q, 50),
    searchItunesTracks(q, 100, 'TN', signal),
    searchArchiveMusic(q, 15, signal),
    searchRadioStations(q, 15, signal),
  ]);

  const audiusTracks = audiusRes.status === 'fulfilled' ? audiusRes.value.tracks : [];
  const audiusArtists = audiusRes.status === 'fulfilled' ? audiusRes.value.artists : [];
  const playlists = audiusRes.status === 'fulfilled' ? audiusRes.value.playlists : [];

  const deezerTracks = deezerRes.status === 'fulfilled' ? deezerRes.value.tracks : [];
  const deezerArtists = deezerRes.status === 'fulfilled' ? deezerRes.value.artists : [];

  const itunesTracks = itunesRes.status === 'fulfilled' ? itunesRes.value.tracks : [];
  const itunesArtists = itunesRes.status === 'fulfilled' ? itunesRes.value.artists : [];
  const archiveTracks = archiveRes.status === 'fulfilled' ? archiveRes.value : [];
  const radioStations = radioRes.status === 'fulfilled' ? radioRes.value : [];

  const seenKeys = new Set<string>();
  const mergedTracks: Track[] = [];
  const addUnique = (t: Track) => {
    const key = `${t.artist.toLowerCase().trim()}::${t.title.toLowerCase().trim()}`;
    if (seenKeys.has(key)) return;
    seenKeys.add(key);
    mergedTracks.push(t);
  };

  // Full-length tracks first (Audius & Internet Archive), then Deezer MENA & iTunes
  for (const t of [...audiusTracks, ...archiveTracks]) addUnique(t);
  for (const t of deezerTracks) addUnique(t);
  for (const t of itunesTracks) addUnique(t);

  const seenArtists = new Set<string>();
  const mergedArtists: Artist[] = [];
  for (const a of [...deezerArtists, ...itunesArtists, ...audiusArtists]) {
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
  let base: { artist: Artist; tracks: Track[] } = {
    artist: {
      id: artistId,
      name: artistNameHint || 'Artist',
      handle: (artistNameHint || 'artist').toLowerCase().replace(/\s+/g, ''),
      avatar: '',
    },
    tracks: [],
  };

  try {
    base = artistId.startsWith('deezer-artist-')
      ? await getDeezerArtistWithTracks(artistId)
      : artistId.startsWith('itunes-artist-')
        ? await getItunesArtistWithTracks(artistId, signal)
        : await getArtistWithTracks(artistId, signal);
  } catch {
    // Primary lookup failed (e.g. Brave Shields blocking JSONP or timeout); fall back below
  }

  const name = (artistNameHint || base.artist.name || '').trim();
  if (!name || name === 'Artist') return base;

  const [extraDeezer, extraItunesTn, extraItunesFr, extraAudius] = await Promise.allSettled([
    searchDeezerCatalog(name, 50),
    searchItunesTracks(name, 200, 'TN', signal),
    searchItunesTracks(name, 200, 'FR', signal),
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

  if (extraDeezer.status === 'fulfilled') {
    for (const t of extraDeezer.value.tracks) {
      if (t.artist.toLowerCase().includes(needle)) pushUnique(t);
    }
  }

  for (const res of [extraItunesTn, extraItunesFr]) {
    if (res.status === 'fulfilled') {
      for (const t of res.value.tracks) {
        if (t.artist.toLowerCase().includes(needle)) {
          pushUnique(t);
        }
      }
    }
  }

  const finalArtist: Artist = {
    ...base.artist,
    name: base.artist.name && base.artist.name !== 'Artist' ? base.artist.name : name,
    avatar: base.artist.avatar || merged[0]?.artwork || '',
  };

  return { artist: finalArtist, tracks: merged };
}
