export interface Track {
  id: string;
  title: string;
  artist: string;
  artistId?: string;
  album?: string;
  artwork: string;
  duration: number;
  genre?: string;
  playCount?: number;
  source: 'audius' | 'itunes' | 'deezer' | 'archive' | 'radio' | 'podcast' | 'youtube' | 'local';
  isPreview?: boolean;
  isLive?: boolean;
  archiveId?: string;
  youtubeVideoId?: string;
  rank?: number;
  streamUrl?: string;
}

export interface TrackCredit {
  name: string;
  role: string;
}

export interface TrackCreditsInfo {
  credits: TrackCredit[];
  releaseDate?: string;
  label?: string;
}

export interface Playlist {
  id: string;
  name: string;
  description?: string;
  artwork: string;
  creator?: string;
  tracks: Track[];
  isLocal?: boolean;
  createdAt?: number;
}

export interface Artist {
  id: string;
  name: string;
  handle: string;
  avatar: string;
  source?: 'audius' | 'itunes' | 'deezer';
  followerCount?: number;
  trackCount?: number;
}

export type RepeatMode = 'off' | 'all' | 'one';

export type SleepTimerOption = null | 15 | 30 | 45 | 60 | 'end';

export interface GenreCard {
  id: string;
  label: string;
  query: string;
  color: string;
}

export interface PodcastShow {
  id: string;
  title: string;
  author: string;
  artwork: string;
  feedUrl: string;
  youtubeChannelId?: string;
  subscriberCount?: number;
  genre?: string;
  episodeCount?: number;
}

export type ViewRoute =
  | { kind: 'home' }
  | { kind: 'search' }
  | { kind: 'library' }
  | { kind: 'playlist'; playlistId: string; isLocal?: boolean; initialPlaylist?: Playlist }
  | { kind: 'artist'; artistId: string; initialArtist?: Artist }
  | { kind: 'podcast'; podcast: PodcastShow }
  | { kind: 'collection'; collection: 'liked' | 'downloads' | 'imported' | 'recent' }
  | { kind: 'genre'; genre: GenreCard };
