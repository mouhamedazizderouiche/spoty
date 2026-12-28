import { useEffect, useState } from 'react';
import {
  ArrowDownCircle,
  Clock,
  FolderUp,
  Heart,
  Play,
  Podcast,
  Radio,
  RefreshCw,
  Search,
  WifiOff,
} from 'lucide-react';
import type { Artist, Playlist, PodcastShow, Track, ViewRoute } from '../types/music';
import {
  FALLBACK_ARTWORK,
  getTrendingPlaylists,
  getTrendingTracks,
  getUndergroundTracks,
} from '../services/audiusApi';
import { getRegionalHighlights } from '../services/itunesApi';
import {
  createRadioLogoSvg,
  getRadioStationsByCountry,
  INSTANT_TUNISIAN_STATIONS,
} from '../services/radioApi';
import { getPopularPodcasts, searchPodcasts } from '../services/podcastApi';
import { getRegionProfile } from '../services/regionService';
import { usePlayer } from '../context/PlayerContext';
import { useLibrary } from '../context/LibraryContext';
import { getTimeGreeting } from '../utils/format';

interface HomeViewProps {
  onNavigate: (route: ViewRoute) => void;
}

type HomePill = 'all' | 'tunisian' | 'radio' | 'podcasts' | 'full' | 'offline';

export function HomeView({ onNavigate }: HomeViewProps) {
  const { playTrack } = usePlayer();
  const {
    likedTracks,
    downloadedTracks,
    importedTracks,
    recentlyPlayed,
    offlineMode,
    youtubeApiKey,
    userCountry,
  } = useLibrary();

  const region = getRegionProfile(userCountry);
  const [pill, setPill] = useState<HomePill>('all');
  const [radioFilter, setRadioFilter] = useState('');
  const [podcastQuery, setPodcastQuery] = useState('');
  const [podcasts, setPodcasts] = useState<PodcastShow[]>([]);
  const [podcastSearchResults, setPodcastSearchResults] = useState<PodcastShow[] | null>(null);
  const [localRadio, setLocalRadio] = useState<Track[]>(
    userCountry === 'TN' ? INSTANT_TUNISIAN_STATIONS : []
  );
  const [localTracks, setLocalTracks] = useState<Track[]>([]);
  const [localArtists, setLocalArtists] = useState<Artist[]>([]);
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

    Promise.allSettled([
      getRadioStationsByCountry(userCountry, 100, ctrl.signal),
      getRegionalHighlights(userCountry, ctrl.signal),
      getTrendingTracks(undefined, 15, ctrl.signal),
      getUndergroundTracks(12, ctrl.signal),
      getTrendingTracks('Hip-Hop/Rap', 12, ctrl.signal),
      getTrendingTracks('Electronic', 12, ctrl.signal),
      getTrendingPlaylists(10, ctrl.signal),
      getPopularPodcasts(userCountry, 24, ctrl.signal, youtubeApiKey),
    ]).then(([rad, reg, tr, ug, hh, el, pl, pod]) => {
      if (ctrl.signal.aborted) return;
      if (rad.status === 'fulfilled') setLocalRadio(rad.value);
      if (reg.status === 'fulfilled') {
        // Hide 30s-only tracks completely when YouTube Full-Song Mode isn't active
        setLocalTracks(youtubeApiKey ? reg.value.tracks : []);
        setLocalArtists(youtubeApiKey ? reg.value.artists : []);
      }
      if (tr.status === 'fulfilled') setTrending(tr.value);
      if (ug.status === 'fulfilled') setUnderground(ug.value);
      if (hh.status === 'fulfilled') setHiphop(hh.value);
      if (el.status === 'fulfilled') setElectronic(el.value);
      if (pl.status === 'fulfilled') setPlaylists(pl.value);
      if (pod.status === 'fulfilled') setPodcasts(pod.value);

      const allFailed = [rad, reg, tr, ug, hh, el, pl, pod].every((r) => r.status === 'rejected');
      if (allFailed) setError('Unable to reach music servers. Check your connection.');
      setLoading(false);
    });

    return () => ctrl.abort();
  }, [offlineMode, reloadTick, userCountry, youtubeApiKey]);

  useEffect(() => {
    const q = podcastQuery.trim();
    if (!q) {
      setPodcastSearchResults(null);
      return;
    }
    const ctrl = new AbortController();
    const timer = setTimeout(() => {
      void searchPodcasts(q, userCountry, 24, ctrl.signal, youtubeApiKey).then((res) => {
        if (!ctrl.signal.aborted) setPodcastSearchResults(res);
      });
    }, 320);
    return () => {
      clearTimeout(timer);
      ctrl.abort();
    };
  }, [podcastQuery, userCountry, youtubeApiKey]);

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

  const renderTrackShelf = (
    title: string,
    items: Track[],
    subtitle?: string,
    action?: { label: string; onClick: () => void }
  ) => {
    if (items.length === 0) return null;
    return (
      <section className="space-y-3">
        <div className="px-4 flex items-baseline justify-between gap-2">
          <h2 className="text-[20px] font-bold tracking-tight text-white truncate">{title}</h2>
          {action ? (
            <button
              type="button"
              onClick={action.onClick}
              className="text-xs font-bold text-[#1ed760] hover:underline shrink-0"
            >
              {action.label}
            </button>
          ) : (
            subtitle && <span className="text-[11px] font-semibold text-[#b3b3b3] shrink-0">{subtitle}</span>
          )}
        </div>
        <div className="flex gap-3.5 overflow-x-auto no-scrollbar px-4 pb-1">
          {items.map((track) => (
            <button
              key={track.id}
              type="button"
              onClick={() => void playTrack(track, items)}
              className="group w-[148px] sm:w-[168px] shrink-0 text-left space-y-2 rounded-[8px] p-1.5 -m-1.5 hover:bg-[#1f1f1f] active:scale-[0.97] transition duration-200 focus:outline-none"
            >
              <div className="relative aspect-square rounded-[6px] overflow-hidden bg-[#1f1f1f] shadow-[0_8px_24px_rgba(0,0,0,0.45)]">
                <img
                  src={track.artwork || (track.isLive ? createRadioLogoSvg(track.title, track.genre) : FALLBACK_ARTWORK)}
                  alt={track.title}
                  loading="lazy"
                  onError={(e) => {
                    const img = e.currentTarget;
                    if (img.dataset.fallbackApplied) return;
                    img.dataset.fallbackApplied = '1';
                    img.src = track.isLive
                      ? createRadioLogoSvg(track.title, track.genre)
                      : FALLBACK_ARTWORK;
                  }}
                  className="w-full h-full object-cover group-hover:scale-105 transition duration-300"
                />
                {track.isLive && (
                  <span className="absolute top-2 left-2 text-[9px] font-bold uppercase px-1.5 py-0.5 rounded bg-red-600 text-white shadow">
                    LIVE 24/7
                  </span>
                )}
                <div className="absolute bottom-2 right-2 w-11 h-11 rounded-full bg-[#1ed760] text-black flex items-center justify-center shadow-xl opacity-0 translate-y-2 group-hover:opacity-100 group-hover:translate-y-0 transition-all duration-200">
                  <Play className="w-5 h-5 fill-black ml-0.5" />
                </div>
              </div>
              <div className="px-0.5">
                <p className="text-[14px] font-semibold text-white truncate">{track.title}</p>
                <p className="text-[12px] text-[#b3b3b3] truncate">{track.artist}</p>
              </div>
            </button>
          ))}
        </div>
      </section>
    );
  };

  const showOfflineSection = offlineMode || pill === 'offline';

  return (
    <div className="min-h-full bg-gradient-to-b from-[#1e3d2a]/70 via-[#121212] to-[#121212] pt-3 md:pt-5 animate-view-in">
      {/* Spotify iOS Sticky Top Filter Bar */}
      <div className="sticky top-0 z-10 bg-[#121212]/80 backdrop-blur-xl px-4 pt-3 pb-3 flex items-center gap-2.5 overflow-x-auto no-scrollbar">
        <img
          src="/icons/icon-192.png"
          alt="Spoty"
          className="w-8 h-8 rounded-full shrink-0 shadow"
        />
        {(
          [
            { id: 'all', label: 'All' },
            { id: 'tunisian', label: `${region.flag} ${region.name}` },
            { id: 'radio', label: 'Live Radio 24/7' },
            { id: 'podcasts', label: 'Podcasts' },
            { id: 'full', label: 'Full Tracks' },
            { id: 'offline', label: 'Offline' },
          ] as const
        ).map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => setPill(item.id)}
            className={`px-3.5 py-1.5 rounded-full text-[13px] font-semibold shrink-0 transition active:scale-95 ${
              pill === item.id
                ? 'bg-[#1ed760] text-black'
                : 'bg-[#ffffff1a] text-white hover:bg-[#333333]'
            }`}
          >
            {item.label}
          </button>
        ))}

        {!offlineMode && (
          <button
            type="button"
            aria-label="Refresh feed"
            onClick={() => setReloadTick((t) => t + 1)}
            className="ml-auto w-9 h-9 flex items-center justify-center rounded-full text-[#b3b3b3] hover:text-white hover:bg-white/10 shrink-0 transition"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
          </button>
        )}
      </div>

      <div className="px-4 pt-2 pb-3">
        <h1 className="text-[24px] font-extrabold tracking-tight">{getTimeGreeting()}</h1>
      </div>

      {/* Spotify 2-column Quick-Pick Grid */}
      <div className="grid grid-cols-2 gap-2 px-4 mb-6">
        {quickPicks.map(({ label, sub, gradient, Icon, onClick }) => (
          <button
            key={label}
            type="button"
            onClick={onClick}
            className="flex items-center gap-2.5 bg-[#ffffff14] hover:bg-[#ffffff24] active:scale-[0.98] rounded-[5px] overflow-hidden pr-2 transition text-left"
          >
            <div
              className={`w-14 h-14 shrink-0 bg-gradient-to-br ${gradient} flex items-center justify-center shadow`}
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

      {showOfflineSection ? (
        <div className="space-y-6">
          {downloadedTracks.length === 0 && importedTracks.length === 0 ? (
            <div className="mx-4 p-6 rounded-[10px] bg-[#1f1f1f] text-center space-y-2">
              <WifiOff className="w-10 h-10 text-[#1ed760] mx-auto" />
              <h2 className="text-lg font-bold">No offline tracks yet</h2>
              <p className="text-sm text-[#b3b3b3]">
                Tap the download button on any track or import MP3s in Your Library.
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
              <div className="h-6 w-44 rounded bg-[#1f1f1f] animate-pulse" />
              <div className="flex gap-3.5 overflow-hidden">
                {[1, 2, 3, 4].map((card) => (
                  <div key={card} className="w-[148px] shrink-0 space-y-2">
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
        <div className="mx-4 p-5 rounded-[10px] bg-[#1f1f1f] space-y-3 text-center">
          <p className="text-sm text-[#b3b3b3]">{error}</p>
          <button
            type="button"
            onClick={() => setReloadTick((t) => t + 1)}
            className="px-5 py-2.5 rounded-full bg-[#1ed760] text-black text-sm font-bold active:scale-95 transition"
          >
            Try Again
          </button>
        </div>
      ) : (
        <div className="space-y-7">
          {recentlyPlayed.length > 0 &&
            pill === 'all' &&
            renderTrackShelf(
              'Jump Back In',
              (youtubeApiKey
                ? recentlyPlayed
                : recentlyPlayed.filter(
                    (t) => !t.isPreview && t.source !== 'deezer' && t.source !== 'itunes'
                  )
              ).slice(0, 10)
            )}

          {(pill === 'all' || pill === 'tunisian') &&
            localRadio.length > 0 &&
            renderTrackShelf(
              `${region.flag} ${region.name} Live Radio (24/7 Free)`,
              localRadio.slice(0, 16),
              'Full Continuous',
              localRadio.length > 0
                ? {
                    label: `See all (${localRadio.length})`,
                    onClick: () => setPill('radio'),
                  }
                : undefined
            )}

          {pill === 'radio' && (
            <section className="px-4 space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex items-center gap-2">
                  <Radio className="w-5 h-5 text-[#1ed760]" />
                  <h2 className="text-[20px] font-bold tracking-tight text-white">
                    {region.flag} All {region.name} Radio Stations ({localRadio.length})
                  </h2>
                </div>
                <div className="relative sm:w-64">
                  <Search className="w-4 h-4 text-[#b3b3b3] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="search"
                    value={radioFilter}
                    onChange={(e) => setRadioFilter(e.target.value)}
                    placeholder={`Filter ${region.name} stations...`}
                    className="w-full pl-9 pr-3 py-2 rounded-full bg-[#1f1f1f] text-xs text-white placeholder:text-[#b3b3b3] border border-white/10 focus:border-[#1ed760] focus:outline-none"
                  />
                </div>
              </div>

              {(() => {
                const q = radioFilter.trim().toLowerCase();
                const filtered = q
                  ? localRadio.filter(
                      (s) =>
                        s.title.toLowerCase().includes(q) ||
                        s.artist.toLowerCase().includes(q) ||
                        (s.genre || '').toLowerCase().includes(q)
                    )
                  : localRadio;
                if (filtered.length === 0) {
                  return (
                    <p className="text-sm text-[#b3b3b3] py-6 text-center">
                      No stations match &ldquo;{radioFilter}&rdquo;. Use Search to find worldwide stations.
                    </p>
                  );
                }
                return (
                  <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-3.5">
                    {filtered.map((station) => (
                      <button
                        key={station.id}
                        type="button"
                        onClick={() => void playTrack(station, filtered)}
                        className="group text-left space-y-2 rounded-[8px] p-2 bg-white/[0.03] hover:bg-[#1f1f1f] border border-white/[0.05] active:scale-[0.97] transition duration-200 focus:outline-none"
                      >
                        <div className="relative aspect-square rounded-[6px] overflow-hidden bg-[#181818] shadow-[0_8px_24px_rgba(0,0,0,0.45)]">
                          <img
                            src={station.artwork || createRadioLogoSvg(station.title, station.genre)}
                            alt={station.title}
                            loading="lazy"
                            onError={(e) => {
                              const img = e.currentTarget;
                              if (img.dataset.fallbackApplied) return;
                              img.dataset.fallbackApplied = '1';
                              img.src = createRadioLogoSvg(station.title, station.genre);
                            }}
                            className="w-full h-full object-cover group-hover:scale-105 transition duration-300"
                          />
                          <span className="absolute top-2 left-2 text-[9px] font-bold uppercase px-1.5 py-0.5 rounded bg-red-600 text-white shadow">
                            LIVE
                          </span>
                          <div className="absolute bottom-2 right-2 w-10 h-10 rounded-full bg-[#1ed760] text-black flex items-center justify-center shadow-xl opacity-0 translate-y-2 group-hover:opacity-100 group-hover:translate-y-0 transition-all duration-200">
                            <Play className="w-4 h-4 fill-black ml-0.5" />
                          </div>
                        </div>
                        <div className="px-0.5">
                          <p className="text-[13.5px] font-semibold text-white truncate">
                            {station.title}
                          </p>
                          <p className="text-[11.5px] text-[#b3b3b3] truncate">
                            {station.genre || 'Live FM'}
                          </p>
                        </div>
                      </button>
                    ))}
                  </div>
                );
              })()}
            </section>
          )}

          {pill === 'all' && podcasts.length > 0 && (
            <section className="space-y-3">
              <div className="px-4 flex items-baseline justify-between gap-2">
                <h2 className="text-[20px] font-bold tracking-tight text-white">
                  Podcasts for {region.flag} {region.name}
                </h2>
                <button
                  type="button"
                  onClick={() => setPill('podcasts')}
                  className="text-xs font-bold text-[#1ed760] hover:underline shrink-0"
                >
                  See all
                </button>
              </div>
              <div className="flex gap-3.5 overflow-x-auto no-scrollbar px-4 pb-1">
                {podcasts.slice(0, 12).map((show) => (
                  <button
                    key={show.id}
                    type="button"
                    onClick={() => onNavigate({ kind: 'podcast', podcast: show })}
                    className="group w-[148px] sm:w-[168px] shrink-0 text-left space-y-2 rounded-[8px] p-1.5 -m-1.5 hover:bg-[#1f1f1f] active:scale-[0.97] transition duration-200 focus:outline-none"
                  >
                    <div className="relative aspect-square rounded-[8px] overflow-hidden bg-[#1f1f1f] shadow-[0_8px_24px_rgba(0,0,0,0.45)]">
                      <img
                        src={show.artwork || FALLBACK_ARTWORK}
                        alt={show.title}
                        loading="lazy"
                        className="w-full h-full object-cover group-hover:scale-105 transition duration-300"
                      />
                      <span className="absolute top-2 left-2 text-[9px] font-bold uppercase px-1.5 py-0.5 rounded bg-purple-600/90 text-white shadow">
                        PODCAST
                      </span>
                    </div>
                    <div className="px-0.5">
                      <p className="text-[14px] font-semibold text-white truncate">{show.title}</p>
                      <p className="text-[12px] text-[#b3b3b3] truncate">{show.author}</p>
                    </div>
                  </button>
                ))}
              </div>
            </section>
          )}

          {pill === 'podcasts' && (
            <section className="px-4 space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex items-center gap-2">
                  <Podcast className="w-5 h-5 text-[#1ed760]" />
                  <h2 className="text-[20px] font-bold tracking-tight text-white">
                    Podcasts (Full Episodes &amp; Offline Download)
                  </h2>
                </div>
                <div className="relative sm:w-72">
                  <Search className="w-4 h-4 text-[#b3b3b3] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="search"
                    value={podcastQuery}
                    onChange={(e) => setPodcastQuery(e.target.value)}
                    placeholder="Search podcasts & channels (Abulsadiq, قصص رون, فنجان...)"
                    className="w-full pl-9 pr-3 py-2 rounded-full bg-[#1f1f1f] text-xs text-white placeholder:text-[#b3b3b3] border border-white/10 focus:border-[#1ed760] focus:outline-none"
                  />
                </div>
              </div>

              {(() => {
                const list = podcastSearchResults ?? podcasts;
                if (list.length === 0) {
                  return (
                    <p className="text-sm text-[#b3b3b3] py-6 text-center">
                      No podcasts found. Try searching a show name or topic.
                    </p>
                  );
                }
                return (
                  <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-3.5">
                    {list.map((show) => (
                      <button
                        key={show.id}
                        type="button"
                        onClick={() => onNavigate({ kind: 'podcast', podcast: show })}
                        className="group text-left space-y-2 rounded-[8px] p-2 bg-white/[0.03] hover:bg-[#1f1f1f] border border-white/[0.05] active:scale-[0.97] transition duration-200 focus:outline-none"
                      >
                        <div className="relative aspect-square rounded-[8px] overflow-hidden bg-[#181818] shadow-[0_8px_24px_rgba(0,0,0,0.45)]">
                          <img
                            src={show.artwork || FALLBACK_ARTWORK}
                            alt={show.title}
                            loading="lazy"
                            className="w-full h-full object-cover group-hover:scale-105 transition duration-300"
                          />
                          <span className="absolute top-2 left-2 text-[9px] font-bold uppercase px-1.5 py-0.5 rounded bg-purple-600/90 text-white shadow">
                            PODCAST
                          </span>
                        </div>
                        <div className="px-0.5">
                          <p className="text-[13.5px] font-semibold text-white truncate">
                            {show.title}
                          </p>
                          <p className="text-[11.5px] text-[#b3b3b3] truncate">{show.author}</p>
                        </div>
                      </button>
                    ))}
                  </div>
                );
              })()}
            </section>
          )}

          {(pill === 'all' || pill === 'tunisian') && localTracks.length > 0 && (
            <>
              {renderTrackShelf(region.headline, localTracks, `${region.code} Catalog`)}

              {localArtists.length > 0 && (
                <section className="space-y-3">
                  <h2 className="text-[20px] font-bold tracking-tight px-4">
                    Popular in {region.name}
                  </h2>
                  <div className="flex gap-4 overflow-x-auto no-scrollbar px-4 pb-1">
                    {localArtists.map((artist) => (
                      <button
                        key={artist.id}
                        type="button"
                        onClick={() =>
                          onNavigate({
                            kind: 'artist',
                            artistId: artist.id,
                            initialArtist: artist,
                          })
                        }
                        className="w-[126px] shrink-0 text-center space-y-2 active:scale-95 transition"
                      >
                        <div className="w-[126px] h-[126px] rounded-full overflow-hidden bg-[#1f1f1f] shadow-[0_10px_28px_rgba(0,0,0,0.5)]">
                          <img
                            src={artist.avatar || FALLBACK_ARTWORK}
                            alt={artist.name}
                            loading="lazy"
                            className="w-full h-full object-cover"
                          />
                        </div>
                        <p className="text-[13.5px] font-semibold text-white truncate">
                          {artist.name}
                        </p>
                      </button>
                    ))}
                  </div>
                </section>
              )}
            </>
          )}

          {(pill === 'all' || pill === 'full') && (
            <>
              {renderTrackShelf('Trending Full Tracks', trending, 'Full Length')}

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
                        className="w-[148px] sm:w-[168px] shrink-0 text-left space-y-2 rounded-[8px] p-1.5 -m-1.5 hover:bg-[#1f1f1f] active:scale-[0.97] transition"
                      >
                        <div className="aspect-square rounded-[6px] overflow-hidden bg-[#1f1f1f] shadow-lg">
                          <img
                            src={pl.artwork || FALLBACK_ARTWORK}
                            alt={pl.name}
                            loading="lazy"
                            className="w-full h-full object-cover"
                          />
                        </div>
                        <div className="px-0.5">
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

              {renderTrackShelf('Underground Hits', underground, 'Full Length')}
              {renderTrackShelf('Hip-Hop & Rap', hiphop, 'Full Length')}
              {renderTrackShelf('Electronic & Dance', electronic, 'Full Length')}
            </>
          )}
        </div>
      )}
    </div>
  );
}
