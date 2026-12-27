import type { Artist, GenreCard, Playlist, Track } from '../types/music';

const AUDIUS_BASE = 'https://api.audius.co/v1';
const APP_NAME = 'SpotyPWA';

export const FALLBACK_ARTWORK = `data:image/svg+xml;utf8,${encodeURIComponent(
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 300 300">
    <defs>
      <linearGradient id="g" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0%" stop-color="#282828"/>
        <stop offset="100%" stop-color="#121212"/>
      </linearGradient>
    </defs>
    <rect width="300" height="300" fill="url(#g)"/>
    <circle cx="150" cy="150" r="64" fill="#1ed760" opacity="0.18"/>
    <path d="M134 118v66a16 16 0 1 1-10-14.8V108l62-12v58a16 16 0 1 1-10-14.8v-31.6l-42 8.4z" fill="#1ed760"/>
  </svg>`
)}`;

export const BROWSE_GENRES: GenreCard[] = [
  { id: 'tunisian', label: 'Tunisian Rap & Pop', query: 'Tunisian', color: '#e13300' },
  { id: 'arabic', label: 'Arabic & Maghreb', query: 'Arabic', color: '#0d73ec' },
  { id: 'hip-hop', label: 'Hip-Hop / Rap', query: 'Hip-Hop/Rap', color: '#dc148c' },
  { id: 'electronic', label: 'Electronic', query: 'Electronic', color: '#006450' },
  { id: 'pop', label: 'Pop', query: 'Pop', color: '#8400e7' },
  { id: 'rnb', label: 'R&B / Soul', query: 'R&B/Soul', color: '#1e3264' },
  { id: 'lofi', label: 'Lo-Fi & Chill', query: 'Lo-Fi', color: '#608108' },
  { id: 'house', label: 'House', query: 'House', color: '#e8115b' },
  { id: 'rock', label: 'Rock', query: 'Rock', color: '#e91429' },
  { id: 'latin', label: 'Latin', query: 'Latin', color: '#ba5d07' },
  { id: 'trap', label: 'Trap', query: 'Trap', color: '#8d67ab' },
  { id: 'ambient', label: 'Ambient', query: 'Ambient', color: '#477d95' },
];

interface AudiusArtwork {
  '150x150'?: string;
  '480x480'?: string;
  '1000x1000'?: string;
}

interface AudiusUser {
  id: string;
  name?: string;
  handle?: string;
  follower_count?: number;
  track_count?: number;
  profile_picture?: AudiusArtwork | null;
}

interface AudiusTrack {
  id: string;
  title?: string;
  duration?: number;
  genre?: string;
  play_count?: number;
  artwork?: AudiusArtwork | null;
  user?: AudiusUser;
}

interface AudiusPlaylist {
  id: string;
  playlist_name?: string;
  description?: string;
  artwork?: AudiusArtwork | null;
  user?: AudiusUser;
  tracks?: AudiusTrack[];
}

function pickArt(art?: AudiusArtwork | null): string {
  if (!art) return FALLBACK_ARTWORK;
  return art['1000x1000'] || art['480x480'] || art['150x150'] || FALLBACK_ARTWORK;
}

export function getStreamUrl(trackId: string): string {
  return `${AUDIUS_BASE}/tracks/${encodeURIComponent(trackId)}/stream?app_name=${APP_NAME}`;
}

export function mapAudiusTrack(raw: AudiusTrack): Track {
  return {
    id: raw.id,
    title: raw.title || 'Untitled Track',
    artist: raw.user?.name || raw.user?.handle || 'Unknown Artist',
    artistId: raw.user?.id,
    artwork: pickArt(raw.artwork),
    duration: typeof raw.duration === 'number' ? raw.duration : 0,
    genre: raw.genre,
    playCount: raw.play_count,
    source: 'audius',
    streamUrl: getStreamUrl(raw.id),
  };
}

function mapAudiusArtist(raw: AudiusUser): Artist {
  return {
    id: raw.id,
    name: raw.name || raw.handle || 'Unknown Artist',
    handle: raw.handle || '',
    avatar: pickArt(raw.profile_picture),
    followerCount: raw.follower_count,
    trackCount: raw.track_count,
  };
}

function mapAudiusPlaylist(raw: AudiusPlaylist): Playlist {
  return {
    id: raw.id,
    name: raw.playlist_name || 'Untitled Playlist',
    description: raw.description,
    artwork: pickArt(raw.artwork),
    creator: raw.user?.name || raw.user?.handle || 'Audius',
    tracks: Array.isArray(raw.tracks) ? raw.tracks.map(mapAudiusTrack) : [],
    isLocal: false,
  };
}

async function audiusFetch<T>(path: string, params: Record<string, string | number | undefined> = {}, signal?: AbortSignal): Promise<T> {
  const url = new URL(`${AUDIUS_BASE}${path}`);
  url.searchParams.set('app_name', APP_NAME);
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && value !== '') {
      url.searchParams.set(key, String(value));
    }
  }

  const res = await fetch(url.toString(), { signal });
  if (!res.ok) {
    throw new Error(`Audius API error (${res.status}): unable to load ${path}`);
  }
  const json = (await res.json()) as { data?: T };
  return (json.data ?? ([] as unknown as T));
}

export async function getTrendingTracks(
  genre?: string,
  limit = 20,
  signal?: AbortSignal
): Promise<Track[]> {
  const data = await audiusFetch<AudiusTrack[]>(
    '/tracks/trending',
    { genre, limit, time: 'week' },
    signal
  );
  return Array.isArray(data) ? data.map(mapAudiusTrack) : [];
}

export async function getUndergroundTracks(limit = 20, signal?: AbortSignal): Promise<Track[]> {
  const data = await audiusFetch<AudiusTrack[]>(
    '/tracks/trending/underground',
    { limit },
    signal
  );
  return Array.isArray(data) ? data.map(mapAudiusTrack) : [];
}

export async function getTrendingPlaylists(limit = 12, signal?: AbortSignal): Promise<Playlist[]> {
  const data = await audiusFetch<AudiusPlaylist[]>(
    '/playlists/trending',
    { limit, time: 'week' },
    signal
  );
  return Array.isArray(data) ? data.map(mapAudiusPlaylist) : [];
}

export async function getPlaylistTracks(playlistId: string, signal?: AbortSignal): Promise<Track[]> {
  const data = await audiusFetch<AudiusTrack[]>(
    `/playlists/${encodeURIComponent(playlistId)}/tracks`,
    {},
    signal
  );
  return Array.isArray(data) ? data.map(mapAudiusTrack) : [];
}

export async function searchCatalog(
  query: string,
  signal?: AbortSignal
): Promise<{ tracks: Track[]; artists: Artist[]; playlists: Playlist[] }> {
  const q = query.trim();
  if (!q) {
    return { tracks: [], artists: [], playlists: [] };
  }

  const [rawTracks, rawUsers, rawPlaylists] = await Promise.all([
    audiusFetch<AudiusTrack[]>('/tracks/search', { query: q, limit: 50 }, signal),
    audiusFetch<AudiusUser[]>('/users/search', { query: q, limit: 20 }, signal),
    audiusFetch<AudiusPlaylist[]>('/playlists/search', { query: q, limit: 20 }, signal),
  ]);

  return {
    tracks: Array.isArray(rawTracks) ? rawTracks.map(mapAudiusTrack) : [],
    artists: Array.isArray(rawUsers) ? rawUsers.map(mapAudiusArtist) : [],
    playlists: Array.isArray(rawPlaylists) ? rawPlaylists.map(mapAudiusPlaylist) : [],
  };
}

export async function getArtistWithTracks(
  artistId: string,
  signal?: AbortSignal
): Promise<{ artist: Artist; tracks: Track[] }> {
  const [rawUser, rawTracks] = await Promise.all([
    audiusFetch<AudiusUser>(`/users/${encodeURIComponent(artistId)}`, {}, signal),
    audiusFetch<AudiusTrack[]>(`/users/${encodeURIComponent(artistId)}/tracks`, { limit: 100 }, signal),
  ]);

  return {
    artist: mapAudiusArtist(rawUser),
    tracks: Array.isArray(rawTracks) ? rawTracks.map(mapAudiusTrack) : [],
  };
}
