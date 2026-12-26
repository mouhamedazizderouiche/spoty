import { useEffect, useState } from 'react';
import {
  ArrowDownCircle,
  Clock,
  FolderUp,
  Heart,
  Play,
  RefreshCw,
  WifiOff,
} from 'lucide-react';
import type { Playlist, Track, ViewRoute } from '../types/music';
import {
  FALLBACK_ARTWORK,
  getTrendingPlaylists,
  getTrendingTracks,
  getUndergroundTracks,
} from '../services/audiusApi';
import { usePlayer } from '../context/PlayerContext';
import { useLibrary } from '../context/LibraryContext';
import { getTimeGreeting } from '../utils/format';

interface HomeViewProps {
  onNavigate: (route: ViewRoute) => void;
}

export function HomeView({ onNavigate }: HomeViewProps) {
  const { playTrack } = usePlayer();
  const {
    likedTracks,
    downloadedTracks,
    importedTracks,
    recentlyPlayed,
    offlineMode,
  } = useLibrary();

  const [trending, setTrending] = useState<Track[]>([]);
  const [underground, setUnderground] = useState<Track[]>([]);
  const [hiphop, setHiphop] = useState<Track[]>([]);
  const [electronic, setElectronic] = useState<Track[]>([]);
  const [playlists, setPlaylists] = useState<Playlist[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [reloadTick, setReloadTick] = useState(0);

  useEffect(() => {
    if (offlineMode) {
      setLoading(false);
      setError(null);
      return;
    }
    const ctrl = new AbortController();
    setLoading(true);
    setError(null);

    Promise.all([
      getTrendingTracks(undefined, 15, ctrl.signal),
      getUndergroundTracks(12, ctrl.signal),
      getTrendingTracks('Hip-Hop/Rap', 12, ctrl.signal),
      getTrendingTracks('Electronic', 12, ctrl.signal),
      getTrendingPlaylists(10, ctrl.signal),
    ])
      .then(([tr, ug, hh, el, pl]) => {
        setTrending(tr);
        setUnderground(ug);
        setHiphop(hh);
        setElectronic(el);
        setPlaylists(pl);
        setLoading(false);
      })
      .catch((err) => {
        if (ctrl.signal.aborted) return;
        setError(err instanceof Error ? err.message : 'Unable to reach Audius');
        setLoading(false);
      });

    return () => ctrl.abort();
  }, [offlineMode, reloadTick]);

  const quickPicks = [
    {
      label: 'Liked Songs',
      sub: `${likedTracks.length} songs`,
      gradient: 'from-[#450af5] to-[#c4efd9]',
      Icon: Heart,
      onClick: () => onNavigate({ kind: 'collection', collection: 'liked' }),
    },
    {
      label: 'Downloads',
      sub: `${downloadedTracks.length} saved`,
      gradient: 'from-[#006450] to-[#1ed760]',
      Icon: ArrowDownCircle,
      onClick: () => onNavigate({ kind: 'collection', collection: 'downloads' }),
    },
    {
      label: 'Imported MP3s',
      sub: `${importedTracks.length} local`,
      gradient: 'from-[#1e3264] to-[#477d95]',
      Icon: FolderUp,
      onClick: () => onNavigate({ kind: 'collection', collection: 'imported' }),
    },
    {
      label: 'Recently Played',
      sub: `${recentlyPlayed.length} tracks`,
      gradient: 'from-[#e8115b] to-[#8d67ab]',
      Icon: Clock,
      onClick: () => onNavigate({ kind: 'collection', collection: 'recent' }),
    },
  ];

  const renderTrackShelf = (title: string, items: Track[]) => {
    if (items.length === 0) return null;
    return (
      <section className="space-y-3">
        <h2 className="text-[20px] font-bold tracking-tight px-4">{title}</h2>
        <div className="flex gap-3.5 overflow-x-auto no-scrollbar px-4 pb-1">
          {items.map((track) => (
            <button
              key={track.id}
              type="button"
              onClick={() => void playTrack(track, items)}
              className="group w-[144px] sm:w-[164px] shrink-0 text-left space-y-2 focus:outline-none"
            >
              <div className="relative aspect-square rounded-[6px] overflow-hidden bg-[#1f1f1f] shadow-lg">
                <img
                  src={track.artwork || FALLBACK_ARTWORK}
                  alt={track.title}
                  loading="lazy"
                  className="w-full h-full object-cover group-hover:scale-105 transition duration-300"
                />
                <div className="absolute bottom-2 right-2 w-10 h-10 rounded-full bg-[#1ed760] text-black flex items-center justify-center shadow-xl opacity-0 translate-y-1 group-hover:opacity-100 group-hover:translate-y-0 transition">
                  <Play className="w-5 h-5 fill-black ml-0.5" />
                </div>
              </div>
              <div>
                <p className="text-[14px] font-semibold text-white truncate">{track.title}</p>
                <p className="text-[12px] text-[#b3b3b3] truncate">{track.artist}</p>
              </div>
            </button>
          ))}
        </div>
      </section>
    );
  };

  return (
    <div className="min-h-full bg-gradient-to-b from-[#1f3b28]/60 via-[#121212] to-[#121212] pt-safe">
      <div className="px-4 pt-3 pb-4 flex items-center justify-between">
        <div className="flex items-center gap-2.5">
          <img src="/icons/icon-192.png" alt="Spoty" className="w-8 h-8 rounded-full md:hidden" />
          <h1 className="text-[24px] font-bold tracking-tight">{getTimeGreeting()}</h1>
        </div>
        {!offlineMode && (
          <button
            type="button"
            aria-label="Refresh feed"
            onClick={() => setReloadTick((t) => t + 1)}
            className="w-10 h-10 flex items-center justify-center rounded-full text-[#b3b3b3] hover:text-white hover:bg-white/10 transition"
          >
            <RefreshCw className={`w-5 h-5 ${loading ? 'animate-spin' : ''}`} />
          </button>
        )}
      </div>

      {/* Spotify 2-column Quick-Pick Grid */}
      <div className="grid grid-cols-2 gap-2 px-4 mb-6">
        {quickPicks.map(({ label, sub, gradient, Icon, onClick }) => (
          <button
            key={label}
            type="button"
            onClick={onClick}
            className="flex items-center gap-2.5 bg-[#ffffff1a] hover:bg-[#333333] active:scale-[0.98] rounded-[6px] overflow-hidden pr-2 transition text-left"
          >
            <div
              className={`w-14 h-14 shrink-0 bg-gradient-to-br ${gradient} flex items-center justify-center`}
            >
              <Icon className="w-6 h-6 text-white" />
            </div>
            <div className="min-w-0 py-1">
              <p className="text-[13px] font-bold text-white truncate">{label}</p>
              <p className="text-[11px] text-[#b3b3b3] truncate">{sub}</p>
            </div>
          </button>
        ))}
      </div>

      {offlineMode ? (
        <div className="space-y-6">
          {downloadedTracks.length === 0 && importedTracks.length === 0 ? (
            <div className="mx-4 p-6 rounded-[8px] bg-[#1f1f1f] text-center space-y-2">
              <WifiOff className="w-10 h-10 text-[#1ed760] mx-auto" />
              <h2 className="text-lg font-bold">You're in Offline Mode</h2>
              <p className="text-sm text-[#b3b3b3]">
                Download songs while online or import MP3s from your iPhone in Your Library.
              </p>
            </div>
          ) : (
            <>
              {renderTrackShelf('Downloaded on This Device', downloadedTracks)}
              {renderTrackShelf('Imported Songs', importedTracks)}
            </>
          )}
        </div>
      ) : loading ? (
        <div className="px-4 space-y-6">
          {[1, 2].map((row) => (
            <div key={row} className="space-y-3">
              <div className="h-6 w-40 rounded bg-[#1f1f1f] animate-pulse" />
              <div className="flex gap-3.5 overflow-hidden">
                {[1, 2, 3, 4].map((card) => (
                  <div key={card} className="w-[144px] shrink-0 space-y-2">
                    <div className="aspect-square rounded-[6px] bg-[#1f1f1f] animate-pulse" />
                    <div className="h-4 w-28 rounded bg-[#1f1f1f] animate-pulse" />
                    <div className="h-3 w-20 rounded bg-[#1f1f1f] animate-pulse" />
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      ) : error ? (
        <div className="mx-4 p-5 rounded-[8px] bg-[#1f1f1f] space-y-3 text-center">
          <p className="text-sm text-[#b3b3b3]">{error}</p>
          <button
            type="button"
            onClick={() => setReloadTick((t) => t + 1)}
            className="px-5 py-2.5 rounded-full bg-[#1ed760] text-black text-sm font-bold"
          >
            Try Again
          </button>
        </div>
      ) : (
        <div className="space-y-7">
          {recentlyPlayed.length > 0 && renderTrackShelf('Jump Back In', recentlyPlayed.slice(0, 10))}
          {renderTrackShelf('Trending Now', trending)}

          {playlists.length > 0 && (
            <section className="space-y-3">
              <h2 className="text-[20px] font-bold tracking-tight px-4">Popular Playlists</h2>
              <div className="flex gap-3.5 overflow-x-auto no-scrollbar px-4 pb-1">
                {playlists.map((pl) => (
                  <button
                    key={pl.id}
                    type="button"
                    onClick={() =>
                      onNavigate({
                        kind: 'playlist',
                        playlistId: pl.id,
                        isLocal: false,
                        initialPlaylist: pl,
                      })
                    }
                    className="w-[144px] sm:w-[164px] shrink-0 text-left space-y-2"
                  >
                    <div className="aspect-square rounded-[6px] overflow-hidden bg-[#1f1f1f] shadow-lg">
                      <img
                        src={pl.artwork || FALLBACK_ARTWORK}
                        alt={pl.name}
                        loading="lazy"
                        className="w-full h-full object-cover"
                      />
                    </div>
                    <div>
                      <p className="text-[14px] font-semibold text-white truncate">{pl.name}</p>
                      <p className="text-[12px] text-[#b3b3b3] truncate">
                        By {pl.creator || 'Spoty'}
                      </p>
                    </div>
                  </button>
                ))}
              </div>
            </section>
          )}

          {renderTrackShelf('Underground Hits', underground)}
          {renderTrackShelf('Hip-Hop & Rap', hiphop)}
          {renderTrackShelf('Electronic & Dance', electronic)}
        </div>
      )}
    </div>
  );
}
