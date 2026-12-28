import { useEffect, useMemo, useState } from 'react';
import { Clock, Play, PlusCircle, Podcast, Search as SearchIcon, Sparkles, X } from 'lucide-react';
import type { Artist, Playlist, PodcastShow, Track, ViewRoute } from '../types/music';
import { BROWSE_GENRES, FALLBACK_ARTWORK } from '../services/audiusApi';
import { searchAllCatalogs } from '../services/musicCatalog';
import { searchPodcasts } from '../services/podcastApi';
import {
  fetchYouTubeAutocomplete,
  getRecentSearches,
  getSmartSuggestions,
  removeRecentSearch,
  saveRecentSearch,
} from '../services/smartSearch';
import { getRegionProfile } from '../services/regionService';
import { useLibrary } from '../context/LibraryContext';
import { usePlayer } from '../context/PlayerContext';
import { TrackRow } from '../components/TrackRow';

interface SearchViewProps {
  onNavigate: (route: ViewRoute) => void;
  externalQuery?: string;
  onExternalQueryChange?: (q: string) => void;
}

export function SearchView({
  onNavigate,
  externalQuery,
  onExternalQueryChange,
}: SearchViewProps) {
  const { offlineMode, downloads, userCountry, youtubeApiKey, generateSmartPlaylist } = useLibrary();
  const { playTrack } = usePlayer();

  const [internalQuery, setInternalQuery] = useState('');
  const query = externalQuery !== undefined ? externalQuery : internalQuery;
  const setQuery = (val: string) => {
    setInternalQuery(val);
    onExternalQueryChange?.(val);
  };
  const [filter, setFilter] = useState<'all' | 'full' | 'radio' | 'podcasts' | 'artists' | 'playlists'>('all');
  const [tracks, setTracks] = useState<Track[]>([]);
  const [artists, setArtists] = useState<Artist[]>([]);
  const [playlists, setPlaylists] = useState<Playlist[]>([]);
  const [radioStations, setRadioStations] = useState<Track[]>([]);
  const [podcasts, setPodcasts] = useState<PodcastShow[]>([]);
  const [correctedQuery, setCorrectedQuery] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [ytPredictions, setYtPredictions] = useState<string[]>([]);
  const [recentSearches, setRecentSearches] = useState<string[]>(() => getRecentSearches());
  const [inputFocused, setInputFocused] = useState(false);

  const region = getRegionProfile(userCountry);
  const smartSuggestions = useMemo(
    () => getSmartSuggestions(query, userCountry),
    [query, userCountry]
  );

  // Live YouTube-style intelligent search autocomplete (zero API key / zero quota)
  useEffect(() => {
    const q = query.trim();
    if (offlineMode || q.length < 2) {
      setYtPredictions([]);
      return;
    }
    let alive = true;
    const t = setTimeout(() => {
      void fetchYouTubeAutocomplete(q, userCountry, 7).then((preds) => {
        if (alive) setYtPredictions(preds);
      });
    }, 140);
    return () => {
      alive = false;
      clearTimeout(t);
    };
  }, [query, offlineMode, userCountry]);

  const combinedAutocomplete = useMemo(() => {
    const q = query.trim().toLowerCase();
    return Array.from(new Set([...ytPredictions, ...smartSuggestions]))
      .filter((s) => s.toLowerCase() !== q)
      .slice(0, 7);
  }, [query, smartSuggestions, ytPredictions]);

  const applySuggestion = (term: string) => {
    setQuery(term);
    setRecentSearches(saveRecentSearch(term));
    setInputFocused(false);
  };

  const localResults = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return [];
    return downloads
      .map((d) => d.track)
      .filter(
        (t) =>
          t.title.toLowerCase().includes(q) ||
          t.artist.toLowerCase().includes(q) ||
          (t.genre || '').toLowerCase().includes(q)
      );
  }, [downloads, query]);

  useEffect(() => {
    const q = query.trim();
    if (!q || offlineMode) {
      setTracks([]);
      setArtists([]);
      setPlaylists([]);
      setRadioStations([]);
      setPodcasts([]);
      setCorrectedQuery(null);
      setLoading(false);
      return;
    }

    const ctrl = new AbortController();
    const timer = setTimeout(() => {
      setLoading(true);
      setRecentSearches(saveRecentSearch(q));
      Promise.all([
        searchAllCatalogs(q, ctrl.signal, userCountry),
        searchPodcasts(q, userCountry, 24, ctrl.signal, youtubeApiKey).catch(
          () => [] as PodcastShow[]
        ),
      ])
        .then(([res, podRes]) => {
          setTracks(res.tracks);
          setArtists(res.artists);
          setPlaylists(res.playlists);
          setRadioStations(res.radioStations || []);
          setPodcasts(podRes);
          setCorrectedQuery(res.correctedQuery || null);
          setLoading(false);
        })
        .catch(() => {
          if (!ctrl.signal.aborted) setLoading(false);
        });
    }, 300);

    return () => {
      clearTimeout(timer);
      ctrl.abort();
    };
  }, [query, offlineMode, userCountry, youtubeApiKey]);

  const trimmed = query.trim();
  const displayedTracks = useMemo(() => {
    // Never show 30s-only preview tracks when YouTube Full-Song Mode is off
    const eligible = youtubeApiKey ? tracks : tracks.filter((t) => !t.isPreview);
    return filter === 'full' ? eligible.filter((t) => !t.isPreview) : eligible;
  }, [filter, tracks, youtubeApiKey]);
  const topTrack = displayedTracks[0];

  return (
    <div className="min-h-full pt-3 md:pt-5 animate-view-in">
      <div className="sticky top-0 z-10 bg-[#121212]/90 backdrop-blur-xl px-4 pt-3 pb-3 space-y-3">
        <h1 className="text-[24px] font-extrabold tracking-tight">Search</h1>

        <div className="relative">
          <SearchIcon className="w-5 h-5 text-[#121212] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="search"
            value={query}
            onFocus={() => setInputFocused(true)}
            onBlur={() => setTimeout(() => setInputFocused(false), 180)}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={
              offlineMode
                ? 'Search your offline library...'
                : 'What do you want to listen to? (Abulsadiq, Balti, PNL...)'
            }
            className="w-full h-11 pl-11 pr-10 rounded-[6px] bg-white text-[#121212] placeholder:text-[#535353] text-[15px] font-medium focus:outline-none shadow-sm"
          />
          {query && (
            <button
              type="button"
              aria-label="Clear search"
              onClick={() => setQuery('')}
              className="absolute right-2 top-1/2 -translate-y-1/2 w-8 h-8 flex items-center justify-center text-[#121212]"
            >
              <X className="w-5 h-5" />
            </button>
          )}

          {/* YouTube-Style Live Predictive Autocomplete Dropdown */}
          {!offlineMode && inputFocused && trimmed.length >= 2 && combinedAutocomplete.length > 0 && (
            <div className="absolute left-0 right-0 top-12 z-30 rounded-[10px] bg-[#1e1e1e] border border-white/15 shadow-2xl overflow-hidden divide-y divide-white/[0.06]">
              {combinedAutocomplete.map((term) => (
                <button
                  key={term}
                  type="button"
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => applySuggestion(term)}
                  className="w-full flex items-center gap-3 px-3.5 py-2.5 text-left hover:bg-white/10 active:bg-white/15 transition"
                >
                  <SearchIcon className="w-4 h-4 text-[#b3b3b3] shrink-0" />
                  <span className="text-[13.5px] font-medium text-white truncate">{term}</span>
                </button>
              ))}
            </div>
          )}
        </div>

        {!offlineMode && smartSuggestions.length > 0 && (
          <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
            <Sparkles className="w-3.5 h-3.5 text-[#1ed760] shrink-0" />
            {smartSuggestions.map((name) => (
              <button
                key={name}
                type="button"
                onClick={() => setQuery(name)}
                className="px-2.5 py-1 rounded-full bg-white/[0.08] hover:bg-white/[0.16] text-[12px] font-medium text-white shrink-0 transition active:scale-95"
              >
                {name}
              </button>
            ))}
          </div>
        )}

        {correctedQuery && !offlineMode && (
          <div className="flex items-center justify-between gap-2 rounded-lg bg-[#1ed760]/12 border border-[#1ed760]/25 px-3 py-1.5 text-xs">
            <span className="text-white/90">
              Smart match for <strong className="text-[#1ed760]">{correctedQuery}</strong> ({region.flag} {region.name})
            </span>
          </div>
        )}

        {trimmed && !offlineMode && (
          <div className="flex items-center gap-2 overflow-x-auto no-scrollbar">
            {(
              [
                { id: 'all', label: 'All Songs' },
                { id: 'full', label: 'Full Tracks' },
                { id: 'radio', label: 'Live Radio' },
                { id: 'podcasts', label: 'Podcasts' },
                { id: 'artists', label: 'Artists' },
                { id: 'playlists', label: 'Playlists' },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setFilter(tab.id)}
                className={`px-3.5 py-1.5 rounded-full text-xs font-semibold shrink-0 transition active:scale-95 ${
                  filter === tab.id
                    ? 'bg-[#1ed760] text-black'
                    : 'bg-[#1f1f1f] text-white hover:bg-[#333333]'
                }`}
              >
                {tab.label}
              </button>
            ))}
            {displayedTracks.length > 0 && (
              <button
                type="button"
                onClick={async () => {
                  const pl = await generateSmartPlaylist(
                    `${correctedQuery || trimmed} Mix`,
                    correctedQuery || trimmed
                  );
                  onNavigate({
                    kind: 'playlist',
                    playlistId: pl.id,
                    isLocal: true,
                    initialPlaylist: pl,
                  });
                }}
                className="ml-auto flex items-center gap-1 px-3 py-1.5 rounded-full bg-white/10 hover:bg-white/20 text-xs font-bold text-[#1ed760] shrink-0 transition"
              >
                <PlusCircle className="w-3.5 h-3.5" />
                <span>Save Mix</span>
              </button>
            )}
          </div>
        )}
      </div>

      {!trimmed ? (
        <div className="px-4 pt-2 space-y-5">
          {recentSearches.length > 0 && (
            <div className="space-y-2">
              <p className="text-xs font-bold uppercase tracking-wider text-[#b3b3b3]">
                Recent Searches
              </p>
              <div className="space-y-1">
                {recentSearches.map((term) => (
                  <div
                    key={term}
                    className="flex items-center justify-between gap-2 rounded-[6px] hover:bg-white/[0.06] px-2 py-1.5"
                  >
                    <button
                      type="button"
                      onClick={() => applySuggestion(term)}
                      className="flex items-center gap-2.5 flex-1 min-w-0 text-left"
                    >
                      <Clock className="w-4 h-4 text-[#b3b3b3] shrink-0" />
                      <span className="text-sm font-medium text-white truncate">{term}</span>
                    </button>
                    <button
                      type="button"
                      aria-label={`Remove ${term}`}
                      onClick={() => setRecentSearches(removeRecentSearch(term))}
                      className="w-7 h-7 flex items-center justify-center text-[#b3b3b3] hover:text-white"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}

          <div className="space-y-3">
            <h2 className="text-[16px] font-bold">Browse all</h2>
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3">
              {BROWSE_GENRES.map((genre) => (
                <button
                  key={genre.id}
                  type="button"
                  onClick={() => onNavigate({ kind: 'genre', genre })}
                  style={{ backgroundColor: genre.color }}
                  className="relative h-24 rounded-[8px] p-3.5 text-left overflow-hidden active:scale-[0.97] hover:brightness-110 transition shadow-md"
                >
                  <span className="text-[15.5px] font-extrabold text-white leading-tight block pr-6">
                    {genre.label}
                  </span>
                  <div className="w-16 h-16 rounded-[6px] bg-black/25 border border-white/10 rotate-[25deg] absolute -bottom-3 -right-2 shadow-xl" />
                </button>
              ))}
            </div>
          </div>
        </div>
      ) : offlineMode ? (
        <div className="pt-2">
          {localResults.length === 0 ? (
            <p className="text-sm text-[#b3b3b3] text-center py-12 px-4">
              No downloaded or imported songs match "{trimmed}".
            </p>
          ) : (
            localResults.map((track, idx) => (
              <TrackRow key={track.id} track={track} index={idx} trackList={localResults} />
            ))
          )}
        </div>
      ) : loading ? (
        <div className="px-4 py-12 flex justify-center">
          <span className="w-7 h-7 border-2 border-[#1ed760]/30 border-t-[#1ed760] rounded-full animate-spin" />
        </div>
      ) : (
        <div className="pt-1 space-y-4">
          {(filter === 'all' || filter === 'full') && (
            <>
              {/* Spotify Top Result Hero Card */}
              {topTrack && (
                <div className="px-4">
                  <p className="text-xs font-bold uppercase tracking-wider text-[#b3b3b3] mb-2">
                    Top Result
                  </p>
                  <div
                    role="button"
                    tabIndex={0}
                    onClick={() => void playTrack(topTrack, displayedTracks)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        void playTrack(topTrack, displayedTracks);
                      }
                    }}
                    className="relative rounded-[10px] bg-[#1f1f1f] hover:bg-[#282828] p-4 flex items-center gap-4 transition cursor-pointer active:scale-[0.99]"
                  >
                    <img
                      src={topTrack.artwork || FALLBACK_ARTWORK}
                      alt={topTrack.title}
                      className="w-20 h-20 rounded-[6px] object-cover shadow-lg shrink-0"
                    />
                    <div className="min-w-0 flex-1 pr-12">
                      <p className="text-[20px] font-extrabold text-white truncate leading-tight">
                        {topTrack.title}
                      </p>
                      <p className="text-sm text-[#b3b3b3] truncate mt-1">
                        {topTrack.artist}
                      </p>
                      <span className="inline-block mt-2 text-[10px] font-bold uppercase tracking-wider px-2.5 py-0.5 rounded-full bg-black/50 text-[#1ed760]">
                        Full Song
                      </span>
                    </div>
                    <div className="absolute right-4 bottom-4 w-12 h-12 rounded-full bg-[#1ed760] text-black flex items-center justify-center shadow-xl">
                      <Play className="w-5 h-5 fill-black ml-0.5" />
                    </div>
                  </div>
                </div>
              )}

              {/* Matching Podcasts & Storytelling Channels (e.g. Abulsadiq, قصص رون) surfaced right in All results */}
              {filter === 'all' && podcasts.length > 0 && (
                <div className="px-4 space-y-2">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-[#b3b3b3]">
                      <Podcast className="w-3.5 h-3.5 text-[#1ed760]" />
                      <span>Podcasts &amp; Channels</span>
                    </div>
                    <button
                      type="button"
                      onClick={() => setFilter('podcasts')}
                      className="text-xs font-bold text-[#1ed760] hover:underline"
                    >
                      See all ({podcasts.length})
                    </button>
                  </div>
                  <div className="flex gap-3 overflow-x-auto no-scrollbar pb-1">
                    {podcasts.slice(0, 6).map((show) => (
                      <button
                        key={show.id}
                        type="button"
                        onClick={() => onNavigate({ kind: 'podcast', podcast: show })}
                        className="w-[132px] shrink-0 text-left space-y-1.5 rounded-[8px] p-1.5 bg-white/[0.04] hover:bg-[#1f1f1f] transition active:scale-[0.97]"
                      >
                        <img
                          src={show.artwork || FALLBACK_ARTWORK}
                          alt={show.title}
                          className="w-full aspect-square rounded-[6px] object-cover bg-[#282828]"
                        />
                        <p className="text-xs font-semibold text-white truncate">{show.title}</p>
                        <p className="text-[11px] text-[#b3b3b3] truncate">{show.author}</p>
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {displayedTracks.length === 0 ? (
                podcasts.length === 0 && (
                  <p className="text-sm text-[#b3b3b3] text-center py-12">
                    No tracks found for "{trimmed}".
                  </p>
                )
              ) : (
                <div>
                  {displayedTracks.map((track, idx) => (
                    <TrackRow
                      key={track.id}
                      track={track}
                      index={idx}
                      trackList={displayedTracks}
                    />
                  ))}
                </div>
              )}
            </>
          )}

          {filter === 'radio' &&
            (radioStations.length === 0 ? (
              <p className="text-sm text-[#b3b3b3] text-center py-12">
                No live HTTPS radio stations found for "{trimmed}".
              </p>
            ) : (
              <div>
                {radioStations.map((st, idx) => (
                  <TrackRow key={st.id} track={st} index={idx} trackList={radioStations} />
                ))}
              </div>
            ))}

          {filter === 'podcasts' &&
            (podcasts.length === 0 ? (
              <p className="text-sm text-[#b3b3b3] text-center py-12">
                No podcasts found for &ldquo;{trimmed}&rdquo;.
              </p>
            ) : (
              <div className="px-4 space-y-2">
                {podcasts.map((show) => (
                  <button
                    key={show.id}
                    type="button"
                    onClick={() => onNavigate({ kind: 'podcast', podcast: show })}
                    className="w-full flex items-center gap-3.5 py-2 px-2 rounded-[6px] hover:bg-white/5 text-left active:scale-[0.99] transition"
                  >
                    <img
                      src={show.artwork || FALLBACK_ARTWORK}
                      alt={show.title}
                      className="w-12 h-12 rounded-[6px] object-cover bg-[#282828] shrink-0"
                    />
                    <div className="min-w-0">
                      <p className="text-[15px] font-semibold text-white truncate">{show.title}</p>
                      <p className="text-[12px] text-[#b3b3b3] truncate">
                        Podcast • {show.author}
                      </p>
                    </div>
                  </button>
                ))}
              </div>
            ))}

          {filter === 'artists' &&
            (artists.length === 0 ? (
              <p className="text-sm text-[#b3b3b3] text-center py-12">No artists found.</p>
            ) : (
              <div className="px-4 space-y-2">
                {artists.map((artist) => (
                  <button
                    key={artist.id}
                    type="button"
                    onClick={() =>
                      onNavigate({ kind: 'artist', artistId: artist.id, initialArtist: artist })
                    }
                    className="w-full flex items-center gap-3.5 py-2 px-2 rounded-[6px] hover:bg-white/5 text-left active:scale-[0.99] transition"
                  >
                    <img
                      src={artist.avatar || FALLBACK_ARTWORK}
                      alt={artist.name}
                      className="w-12 h-12 rounded-full object-cover bg-[#282828] shrink-0"
                    />
                    <div className="min-w-0">
                      <p className="text-[15px] font-semibold text-white truncate">{artist.name}</p>
                      <p className="text-[12px] text-[#b3b3b3]">Artist</p>
                    </div>
                  </button>
                ))}
              </div>
            ))}

          {filter === 'playlists' &&
            (playlists.length === 0 ? (
              <p className="text-sm text-[#b3b3b3] text-center py-12">No playlists found.</p>
            ) : (
              <div className="px-4 space-y-2">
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
                    className="w-full flex items-center gap-3.5 py-2 px-2 rounded-[6px] hover:bg-white/5 text-left active:scale-[0.99] transition"
                  >
                    <img
                      src={pl.artwork || FALLBACK_ARTWORK}
                      alt={pl.name}
                      className="w-12 h-12 rounded-[6px] object-cover bg-[#282828] shrink-0"
                    />
                    <div className="min-w-0">
                      <p className="text-[15px] font-semibold text-white truncate">{pl.name}</p>
                      <p className="text-[12px] text-[#b3b3b3] truncate">
                        Playlist • {pl.creator || 'Spoty'}
                      </p>
                    </div>
                  </button>
                ))}
              </div>
            ))}
        </div>
      )}
    </div>
  );
}
