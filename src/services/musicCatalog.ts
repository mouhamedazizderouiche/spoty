import type { Artist, Playlist, Track } from '../types/music';
import { getArtistWithTracks, searchCatalog } from './audiusApi';
import { getItunesArtistWithTracks, searchItunesTracks } from './itunesApi';
import { getDeezerArtistWithTracks, searchDeezerCatalog } from './deezerApi';
import { searchArchiveMusic } from './archiveApi';
import { searchRadioStations } from './radioApi';
import { rankTracksByRelevance, resolveSmartQuery } from './smartSearch';

export async function searchAllCatalogs(
  query: string,
  signal?: AbortSignal,
  countryCode = 'TN'
): Promise<{
  tracks: Track[];
  artists: Artist[];
  playlists: Playlist[];
  radioStations: Track[];
  correctedQuery: string | null;
}> {
  const q = query.trim();
  if (!q) {
    return { tracks: [], artists: [], playlists: [], radioStations: [], correctedQuery: null };
  }

  const smart = resolveSmartQuery(q, countryCode);
  const primaryQuery = smart.didCorrect && smart.corrected ? smart.corrected : q;

  const [audiusRes, deezerRes, itunesRes, archiveRes, radioRes] = await Promise.allSettled([
    searchCatalog(primaryQuery, signal),
    searchDeezerCatalog(primaryQuery, 50),
    searchItunesTracks(primaryQuery, 100, countryCode, signal),
    searchArchiveMusic(primaryQuery, 15, signal),
    searchRadioStations(primaryQuery, 15, signal),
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
    const key = `${t.artist.toLowerCase().trim()}::${normalizeTitle(t.title)}`;
    if (seenKeys.has(key)) return;
    seenKeys.add(key);
    mergedTracks.push(t);
  };

  for (const t of [...audiusTracks, ...archiveTracks]) addUnique(t);
  for (const t of deezerTracks) addUnique(t);
  for (const t of itunesTracks) addUnique(t);

  const rankedTracks = rankTracksByRelevance(mergedTracks, q, smart.corrected);

  const seenArtists = new Set<string>();
  const mergedArtists: Artist[] = [];
  for (const a of [...deezerArtists, ...itunesArtists, ...audiusArtists]) {
    const key = a.name.toLowerCase().trim();
    if (seenArtists.has(key)) continue;
    seenArtists.add(key);
    mergedArtists.push(a);
  }

  return {
    tracks: rankedTracks,
    artists: mergedArtists,
    playlists,
    radioStations,
    correctedQuery: smart.didCorrect ? smart.corrected : null,
  };
}

function normalizeTitle(title: string): string {
  return title
    .toLowerCase()
    .replace(/\([^)]*\)/g, '')
    .replace(/\[[^\]]*\]/g, '')
    .replace(/[^a-z0-9\u0600-\u06ff]+/g, ' ')
    .trim();
}

function isExactArtistMatch(trackArtist: string, targetArtist: string): boolean {
  const a = trackArtist.toLowerCase().trim();
  const t = targetArtist.toLowerCase().trim();
  if (!a || !t) return false;
  if (a === t) return true;
  // Allow clean feature/collab credits only when target is a standalone artist token
  const parts = a.split(/\s*(?:,|&|feat\.?|ft\.?|x|\/)\s*/i).map((p) => p.trim());
  return parts.includes(t);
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

  const seenTitles = new Set<string>();
  const merged: Track[] = [];
  const pushUnique = (t: Track) => {
    const key = normalizeTitle(t.title);
    if (!key || seenTitles.has(key)) return;
    seenTitles.add(key);
    merged.push(t);
  };

  // Always trust tracks directly from the artist's exact ID first
  for (const t of base.tracks) {
    if (isExactArtistMatch(t.artist, name) || base.tracks.length <= 5) {
      pushUnique(t);
    }
  }

  // Only query fallback search catalogs if primary ID returned few tracks (< 20)
  if (merged.length < 20) {
    const [extraDeezer, extraItunesTn, extraItunesFr, extraAudius] = await Promise.allSettled([
      searchDeezerCatalog(name, 50),
      searchItunesTracks(name, 100, 'TN', signal),
      searchItunesTracks(name, 100, 'FR', signal),
      searchCatalog(name, signal),
    ]);

    if (extraAudius.status === 'fulfilled') {
      for (const t of extraAudius.value.tracks) {
        if (isExactArtistMatch(t.artist, name)) pushUnique(t);
      }
    }

    if (extraDeezer.status === 'fulfilled') {
      for (const t of extraDeezer.value.tracks) {
        if (isExactArtistMatch(t.artist, name)) pushUnique(t);
      }
    }

    for (const res of [extraItunesTn, extraItunesFr]) {
      if (res.status === 'fulfilled') {
        for (const t of res.value.tracks) {
          if (isExactArtistMatch(t.artist, name)) pushUnique(t);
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
