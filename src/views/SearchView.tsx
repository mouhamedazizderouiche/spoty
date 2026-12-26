import { useEffect, useMemo, useState } from 'react';
import { Search as SearchIcon, X } from 'lucide-react';
import type { Artist, Playlist, Track, ViewRoute } from '../types/music';
import { BROWSE_GENRES, FALLBACK_ARTWORK, searchCatalog } from '../services/audiusApi';
import { useLibrary } from '../context/LibraryContext';
import { TrackRow } from '../components/TrackRow';

interface SearchViewProps {
  onNavigate: (route: ViewRoute) => void;
}

export function SearchView({ onNavigate }: SearchViewProps) {
  const { offlineMode, downloads } = useLibrary();

  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<'tracks' | 'artists' | 'playlists'>('tracks');
  const [tracks, setTracks] = useState<Track[]>([]);
  const [artists, setArtists] = useState<Artist[]>([]);
  const [playlists, setPlaylists] = useState<Playlist[]>([]);
  const [loading, setLoading] = useState(false);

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
      setLoading(false);
      return;
    }

    const ctrl = new AbortController();
    const timer = setTimeout(() => {
      setLoading(true);
      searchCatalog(q, ctrl.signal)
        .then((res) => {
          setTracks(res.tracks);
          setArtists(res.artists);
          setPlaylists(res.playlists);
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
  }, [query, offlineMode]);

  const trimmed = query.trim();

  return (
    <div className="min-h-full pt-safe">
      <div className="sticky top-0 z-10 bg-[#121212]/95 backdrop-blur-md px-4 pt-3 pb-3 space-y-3">
        <h1 className="text-[24px] font-bold tracking-tight">Search</h1>

        <div className="relative">
          <SearchIcon className="w-5 h-5 text-[#121212] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={
              offlineMode
                ? 'Search your offline library...'
                : 'What do you want to listen to?'
            }
            className="w-full h-11 pl-11 pr-10 rounded-[6px] bg-white text-[#121212] placeholder:text-[#535353] text-[15px] font-medium focus:outline-none"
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
        </div>

        {trimmed && !offlineMode && (
          <div className="flex gap-2">
            {(['tracks', 'artists', 'playlists'] as const).map((tab) => (
              <button
                key={tab}
                type="button"
                onClick={() => setFilter(tab)}
                className={`px-3.5 py-1.5 rounded-full text-xs font-semibold capitalize transition ${
                  filter === tab
                    ? 'bg-[#1ed760] text-black'
                    : 'bg-[#1f1f1f] text-white hover:bg-[#333333]'
                }`}
              >
                {tab}
              </button>
            ))}
          </div>
        )}
      </div>

      {!trimmed ? (
        <div className="px-4 pt-2 space-y-3">
          <h2 className="text-[16px] font-bold">Browse all</h2>
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3">
            {BROWSE_GENRES.map((genre) => (
              <button
                key={genre.id}
                type="button"
                onClick={() => onNavigate({ kind: 'genre', genre })}
                style={{ backgroundColor: genre.color }}
                className="relative h-24 rounded-[8px] p-3.5 text-left overflow-hidden active:scale-[0.98] transition shadow-md"
              >
                <span className="text-[16px] font-bold text-white leading-tight block pr-6">
                  {genre.label}
                </span>
                <div className="w-14 h-14 rounded-[6px] bg-black/25 rotate-[25deg] absolute -bottom-2 -right-2 shadow-lg" />
              </button>
            ))}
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
        <div className="pt-1">
          {filter === 'tracks' &&
            (tracks.length === 0 ? (
              <p className="text-sm text-[#b3b3b3] text-center py-12">No tracks found.</p>
            ) : (
              tracks.map((track, idx) => (
                <TrackRow key={track.id} track={track} index={idx} trackList={tracks} />
              ))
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
                    className="w-full flex items-center gap-3.5 py-2 px-2 rounded-[6px] hover:bg-white/5 text-left"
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
                    className="w-full flex items-center gap-3.5 py-2 px-2 rounded-[6px] hover:bg-white/5 text-left"
                  >
                    <img
                      src={pl.artwork || FALLBACK_ARTWORK}
                      alt={pl.name}
                      className="w-12 h-12 rounded-[6px] object-cover bg-[#282828] shrink-0"
                    />
                    <div className="min-w-0">
                      <p className="text-[15px] font-semibold text-white truncate">{pl.name}</p>
                      <p className="text-[12px] text-[#b3b3b3] truncate">
                        Playlist • {pl.creator || 'Audius'}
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
