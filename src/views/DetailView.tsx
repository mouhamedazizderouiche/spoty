import { useEffect, useState } from 'react';
import {
  ArrowLeft,
  BadgeCheck,
  Download,
  Play,
  Shuffle,
  Trash2,
  UserCheck,
  UserPlus,
} from 'lucide-react';
import type { Artist, Track, ViewRoute } from '../types/music';
import {
  FALLBACK_ARTWORK,
  getPlaylistTracks,
  getTrendingTracks,
} from '../services/audiusApi';
import { getAnyArtistWithTracks } from '../services/musicCatalog';
import { getTunisianHighlights, searchItunesTracks } from '../services/itunesApi';
import { fetchPodcastEpisodes } from '../services/podcastApi';
import { usePlayer } from '../context/PlayerContext';
import { useLibrary } from '../context/LibraryContext';
import { extractDominantColor } from '../utils/colorExtract';
import { TrackRow } from '../components/TrackRow';

interface DetailViewProps {
  route: Exclude<ViewRoute, { kind: 'home' | 'search' | 'library' }>;
  onBack: () => void;
}

export function DetailView({ route, onBack }: DetailViewProps) {
  const { playTrack, toggleShuffle, shuffle } = usePlayer();
  const {
    likedTracks,
    downloadedTracks,
    importedTracks,
    recentlyPlayed,
    playlists,
    youtubeApiKey,
    startPlaylistDownload,
    deleteUserPlaylist,
    removeTrackFromPlaylist,
    isArtistSaved,
    toggleSaveArtist,
  } = useLibrary();

  const [title, setTitle] = useState('');
  const [subtitle, setSubtitle] = useState('');
  const [artwork, setArtwork] = useState(FALLBACK_ARTWORK);
  const [tracks, setTracks] = useState<Track[]>([]);
  const [artistObj, setArtistObj] = useState<Artist | null>(null);
  const [headerHex, setHeaderHex] = useState('#244d34');
  const [loading, setLoading] = useState(false);

  const localPlaylist =
    route.kind === 'playlist' && route.isLocal
      ? playlists.find((p) => p.id === route.playlistId)
      : undefined;

  useEffect(() => {
    const ctrl = new AbortController();

    if (route.kind === 'collection') {
      setLoading(false);
      if (route.collection === 'liked') {
        setTitle('Liked Songs');
        setSubtitle(`${likedTracks.length} songs`);
        setTracks(likedTracks);
        setHeaderHex('#3e2396');
      } else if (route.collection === 'downloads') {
        setTitle('Downloads');
        setSubtitle(`${downloadedTracks.length} offline songs`);
        setTracks(downloadedTracks);
        setHeaderHex('#0b5c42');
      } else if (route.collection === 'imported') {
        setTitle('Imported Songs');
        setSubtitle(`${importedTracks.length} local files`);
        setTracks(importedTracks);
        setHeaderHex('#1e3264');
      } else {
        setTitle('Recently Played');
        setSubtitle(`${recentlyPlayed.length} songs`);
        setTracks(recentlyPlayed);
        setHeaderHex('#5b2349');
      }
      return;
    }

    if (route.kind === 'podcast') {
      const show = route.podcast;
      setTitle(show.title);
      setSubtitle(`${show.author} • Podcast`);
      setArtwork(show.artwork || FALLBACK_ARTWORK);
      setTracks([]);
      setLoading(true);
      fetchPodcastEpisodes(show, 40, ctrl.signal, youtubeApiKey)
        .then((episodes) => {
          if (ctrl.signal.aborted) return;
          setTracks(episodes);
          setSubtitle(
            show.youtubeChannelId
              ? `${show.author} • ${episodes.length} episodes (>70K views)`
              : `${show.author} • ${episodes.length} episodes • Free Offline Download`
          );
          setLoading(false);
        })
        .catch(() => {
          if (!ctrl.signal.aborted) setLoading(false);
        });
      return () => ctrl.abort();
    }

    if (route.kind === 'genre') {
      setTitle(route.genre.label);
      setSubtitle('Top tracks in genre');
      setHeaderHex(route.genre.color);
      setLoading(true);
      const loader =
        route.genre.id === 'tunisian'
          ? getTunisianHighlights(ctrl.signal).then((r) => r.tracks)
          : route.genre.id === 'arabic'
            ? searchItunesTracks('Arabic', 25, 'TN', ctrl.signal).then((r) => r.tracks)
            : getTrendingTracks(route.genre.query, 25, ctrl.signal);
      loader
        .then((res) => {
          setTracks(res);
          if (res[0]?.artwork) setArtwork(res[0].artwork);
          setLoading(false);
        })
        .catch(() => {
          if (!ctrl.signal.aborted) setLoading(false);
        });
      return () => ctrl.abort();
    }

    if (route.kind === 'playlist') {
      if (route.isLocal) {
        const pl = localPlaylist || route.initialPlaylist;
        setTitle(pl?.name || 'Playlist');
        setSubtitle(`By You • ${pl?.tracks.length || 0} songs`);
        setArtwork(pl?.artwork || pl?.tracks[0]?.artwork || FALLBACK_ARTWORK);
        setTracks(pl?.tracks || []);
        setLoading(false);
        return;
      }

      const init = route.initialPlaylist;
      setTitle(init?.name || 'Playlist');
      setSubtitle(`By ${init?.creator || 'Audius'}`);
      setArtwork(init?.artwork || FALLBACK_ARTWORK);
      setLoading(true);
      getPlaylistTracks(route.playlistId, ctrl.signal)
        .then((res) => {
          setTracks(res);
          setSubtitle(`By ${init?.creator || 'Audius'} • ${res.length} songs`);
          setLoading(false);
        })
        .catch(() => {
          if (!ctrl.signal.aborted) setLoading(false);
        });
      return () => ctrl.abort();
    }

    if (route.kind === 'artist') {
      const init = route.initialArtist;
      if (init) {
        setArtistObj(init);
        setTitle(init.name);
        setArtwork(init.avatar || FALLBACK_ARTWORK);
      }
      setLoading(true);
      getAnyArtistWithTracks(route.artistId, init?.name, ctrl.signal)
        .then(({ artist, tracks: list }) => {
          setArtistObj(artist);
          setTitle(artist.name);
          setSubtitle(
            artist.followerCount
              ? `${artist.followerCount.toLocaleString()} followers • ${list.length} songs`
              : `${list.length} songs`
          );
          setArtwork(artist.avatar || FALLBACK_ARTWORK);
          setTracks(list);
          setLoading(false);
        })
        .catch(() => {
          if (!ctrl.signal.aborted) setLoading(false);
        });
      return () => ctrl.abort();
    }
  }, [
    route,
    likedTracks,
    downloadedTracks,
    importedTracks,
    recentlyPlayed,
    localPlaylist,
  ]);

  useEffect(() => {
    if (route.kind === 'collection' || route.kind === 'genre') return;
    let alive = true;
    void extractDominantColor(artwork).then((hex) => {
      if (alive) setHeaderHex(hex);
    });
    return () => {
      alive = false;
    };
  }, [artwork, route.kind]);

  const visibleTracks = youtubeApiKey ? tracks : tracks.filter((t) => !t.isPreview);

  const handlePlayAll = () => {
    if (visibleTracks.length === 0) return;
    const first = shuffle
      ? visibleTracks[Math.floor(Math.random() * visibleTracks.length)]
      : visibleTracks[0];
    void playTrack(first, visibleTracks);
  };

  return (
    <div className="min-h-full">
      <div
        style={{
          background: `linear-gradient(180deg, ${headerHex}cc 0%, #101010 100%)`,
        }}
        className="relative overflow-hidden px-5 pt-4 md:pt-6 pb-7"
      >
        {/* Full-bleed blurred 4K ambient backdrop derived from cover art */}
        {route.kind !== 'collection' && artwork && (
          <div className="pointer-events-none absolute inset-0 overflow-hidden">
            <img
              src={artwork}
              alt=""
              aria-hidden="true"
              className="w-full h-full object-cover scale-125 blur-3xl opacity-35 saturate-150"
            />
            <div className="absolute inset-0 bg-gradient-to-b from-black/25 via-[#101010]/65 to-[#101010]" />
            <div className="absolute inset-0 cinema-grain" />
          </div>
        )}

        <div className="relative z-[1]">
        <div className="flex items-center justify-between py-2">
          <button
            type="button"
            aria-label="Go back"
            onClick={onBack}
            className="w-10 h-10 rounded-full bg-black/40 flex items-center justify-center text-white active:scale-90 transition"
          >
            <ArrowLeft className="w-5 h-5" />
          </button>

          {route.kind === 'playlist' && route.isLocal && (
            <button
              type="button"
              aria-label="Delete playlist"
              onClick={() => {
                void deleteUserPlaylist(route.playlistId);
                onBack();
              }}
              className="w-10 h-10 rounded-full bg-black/40 flex items-center justify-center text-red-300"
            >
              <Trash2 className="w-5 h-5" />
            </button>
          )}
        </div>

        <div className="flex flex-col sm:flex-row items-center sm:items-end gap-6 mt-3">
          {route.kind !== 'collection' && (
            <img
              src={artwork || FALLBACK_ARTWORK}
              alt={title}
              className={`w-44 h-44 sm:w-56 sm:h-56 ring-1 ring-white/20 shadow-[0_24px_64px_rgba(0,0,0,0.75)] object-cover bg-[#1f1f1f] ${
                route.kind === 'artist' ? 'rounded-full' : 'rounded-[10px]'
              }`}
            />
          )}
          <div className="w-full sm:w-auto text-left space-y-2">
            {route.kind === 'artist' ? (
              <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-white">
                <BadgeCheck className="w-5 h-5 text-[#1ed760] fill-[#1ed760]/20" />
                <span>Verified Artist</span>
              </div>
            ) : (
              <p className="text-[11px] font-bold uppercase tracking-widest text-white/75">
                {route.kind === 'genre' ? 'Genre' : 'Playlist'}
              </p>
            )}
            <h1 className="text-[36px] sm:text-[56px] md:text-[68px] font-black tracking-tight leading-none">
              {title}
            </h1>
            <p className="text-sm font-medium text-white/85 pt-1">{subtitle}</p>
          </div>
        </div>

        {/* Action Bar (Spotify layout: Green Play FAB on left, Shuffle, Follow, Download All) */}
        <div className="flex items-center justify-between mt-6">
          <div className="flex items-center gap-3.5">
            <button
              type="button"
              aria-label="Play all"
              onClick={handlePlayAll}
              disabled={visibleTracks.length === 0}
              className="w-14 h-14 rounded-full bg-[#1ed760] hover:bg-[#1fdf64] hover:scale-105 text-black flex items-center justify-center shadow-[0_10px_32px_rgba(30,215,96,0.45)] active:scale-95 transition disabled:opacity-40"
            >
              <Play className="w-6 h-6 fill-black ml-0.5" />
            </button>

            <button
              type="button"
              aria-label="Toggle shuffle"
              onClick={toggleShuffle}
              className={`w-11 h-11 flex items-center justify-center rounded-full hover:bg-white/10 transition ${
                shuffle ? 'text-[#1ed760]' : 'text-[#b3b3b3] hover:text-white'
              }`}
            >
              <Shuffle className="w-5 h-5" />
            </button>

            {artistObj && (
              <button
                type="button"
                onClick={() => toggleSaveArtist(artistObj)}
                className={`flex items-center gap-1.5 px-4 py-1.5 rounded-full text-xs font-bold border transition ${
                  isArtistSaved(artistObj.id)
                    ? 'border-[#1ed760] text-[#1ed760]'
                    : 'border-white/40 hover:border-white text-white'
                }`}
              >
                {isArtistSaved(artistObj.id) ? (
                  <>
                    <UserCheck className="w-4 h-4" />
                    <span>Following</span>
                  </>
                ) : (
                  <>
                    <UserPlus className="w-4 h-4" />
                    <span>Follow</span>
                  </>
                )}
              </button>
            )}
          </div>

          <div className="flex items-center gap-2">
            {tracks.length > 0 && (
              <button
                type="button"
                aria-label="Download all tracks"
                onClick={() => void startPlaylistDownload(tracks)}
                className="flex items-center gap-2 px-3.5 py-2 rounded-full bg-white/10 hover:bg-white/20 text-xs font-bold text-white transition"
              >
                <Download className="w-4 h-4 text-[#1ed760]" />
                <span>Download All</span>
              </button>
            )}
          </div>
        </div>
        </div>
      </div>

      {loading ? (
        <div className="py-12 flex justify-center">
          <span className="w-7 h-7 border-2 border-[#1ed760]/30 border-t-[#1ed760] rounded-full animate-spin" />
        </div>
      ) : visibleTracks.length === 0 ? (
        <p className="text-sm text-[#b3b3b3] text-center py-12 px-6">
          {tracks.length > 0 && !youtubeApiKey
            ? 'Add your free YouTube API key in the top bar to play these full-length songs.'
            : 'No songs here yet.'}
        </p>
      ) : (
        <div className="pt-2">
          {route.kind === 'artist' && (
            <h2 className="text-[22px] font-bold tracking-tight px-4 pb-2">Popular</h2>
          )}
          {visibleTracks.map((track, idx) => (
            <TrackRow
              key={`${track.id}-${idx}`}
              track={track}
              index={idx}
              showIndex={true}
              trackList={visibleTracks}
              onRemoveFromPlaylist={
                route.kind === 'playlist' && route.isLocal
                  ? () => void removeTrackFromPlaylist(route.playlistId, track.id)
                  : undefined
              }
            />
          ))}
        </div>
      )}
    </div>
  );
}
