import React, { useEffect, useState } from 'react';
import {
  ArrowDownCircle,
  BadgeCheck,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  FolderUp,
  Heart,
  Home,
  KeyRound,
  Library,
  ListMusic,
  Maximize2,
  Mic2,
  Pause,
  Play,
  Plus,
  Repeat,
  Repeat1,
  Search,
  Shuffle,
  SkipBack,
  SkipForward,
  Volume2,
  WifiOff,
  X,
} from 'lucide-react';
import type { TrackCreditsInfo, ViewRoute } from '../types/music';
import { useLibrary } from '../context/LibraryContext';
import { usePlayer } from '../context/PlayerContext';
import { formatDuration } from '../utils/format';
import { FALLBACK_ARTWORK } from '../services/audiusApi';
import { fetchTrackCredits } from '../services/musicBrainzApi';
import { extractColorPalette, type AmbientPalette } from '../utils/colorExtract';
import { SUPPORTED_REGIONS } from '../services/regionService';
import { AmbientCanvas } from './AmbientCanvas';

interface AppShellProps {
  activeTab: 'home' | 'search' | 'library';
  canGoBack: boolean;
  onGoBack: () => void;
  onSelectTab: (tab: 'home' | 'search' | 'library') => void;
  onNavigate: (route: ViewRoute) => void;
  onGlobalSearch: (q: string) => void;
  globalSearchQuery: string;
  onOpenNowPlaying: (initialPanel?: 'none' | 'lyrics' | 'queue') => void;
  miniPlayer: React.ReactNode;
  children: React.ReactNode;
}

export function AppShell({
  activeTab,
  canGoBack,
  onGoBack,
  onSelectTab,
  onNavigate,
  onGlobalSearch,
  globalSearchQuery,
  onOpenNowPlaying,
  miniPlayer,
  children,
}: AppShellProps) {
  const {
    offlineMode,
    youtubeApiKey,
    userCountry,
    setYouTubeApiKey,
    setUserCountry,
    playlists,
    downloadedTracks,
    importedTracks,
    likedTracks,
    savedArtists,
    isLiked,
    toggleLike,
    createPlaylist,
  } = useLibrary();

  const {
    currentTrack,
    isPlaying,
    isLoading,
    isYouTubePlayback,
    currentTime,
    duration,
    volume,
    shuffle,
    repeat,
    queue,
    queueIndex,
    error,
    togglePlay,
    next,
    prev,
    seek,
    setVolume,
    toggleShuffle,
    cycleRepeat,
    playTrack,
    mountYouTubeContainer,
    setYouTubeOverlayObscured,
  } = usePlayer();

  const [libChip, setLibChip] = useState<'all' | 'playlists' | 'downloads' | 'artists'>('all');
  const [ytModalOpen, setYtModalOpen] = useState(false);
  const [ytKeyDraft, setYtKeyDraft] = useState(youtubeApiKey);
  const [credits, setCredits] = useState<TrackCreditsInfo | null>(null);
  const [swipeBackX, setSwipeBackX] = useState(0);
  const swipeStartRef = React.useRef<{ x: number; y: number; active: boolean } | null>(null);
  const [palette, setPalette] = useState<AmbientPalette>({
    primary: '#1d4d2f',
    secondary: '#122938',
    glow: '#1ed760',
  });

  useEffect(() => {
    setYtKeyDraft(youtubeApiKey);
  }, [youtubeApiKey]);

  useEffect(() => {
    if (!ytModalOpen) return;
    setYouTubeOverlayObscured?.(true);
    return () => setYouTubeOverlayObscured?.(false);
  }, [ytModalOpen, setYouTubeOverlayObscured]);

  useEffect(() => {
    if (!currentTrack?.artwork) return;
    let alive = true;
    void extractColorPalette(currentTrack.artwork).then((p) => {
      if (alive) setPalette(p);
    });
    return () => {
      alive = false;
    };
  }, [currentTrack?.artwork]);

  useEffect(() => {
    if (!currentTrack || currentTrack.isLive) {
      setCredits(null);
      return;
    }
    const ctrl = new AbortController();
    fetchTrackCredits(currentTrack.title, currentTrack.artist, ctrl.signal)
      .then((res) => {
        if (!ctrl.signal.aborted) setCredits(res);
      })
      .catch(() => {});
    return () => ctrl.abort();
  }, [currentTrack?.id, currentTrack?.title, currentTrack?.artist, currentTrack?.isLive]);

  const navItems: { id: 'home' | 'search' | 'library'; label: string; Icon: typeof Home }[] = [
    { id: 'home', label: 'Home', Icon: Home },
    { id: 'search', label: 'Search', Icon: Search },
    { id: 'library', label: 'Your Library', Icon: Library },
  ];

  const nextTrack = queueIndex >= 0 && queueIndex + 1 < queue.length ? queue[queueIndex + 1] : null;
  const progressPct = duration > 0 ? Math.min(100, (currentTime / duration) * 100) : 0;

  return (
    <div className="h-[100dvh] w-full flex flex-col bg-black text-white overflow-hidden">
      {/* Mobile / iPhone Top Global Bar with Safe-Area Notch Support */}
      <header className="flex md:hidden shrink-0 bg-black/95 backdrop-blur-md border-b border-white/[0.06] px-3 pb-2.5 pt-safe items-center justify-between gap-2 z-20">
        <div className="flex items-center gap-2 min-w-0">
          {canGoBack ? (
            <button
              type="button"
              aria-label="Go back"
              onClick={onGoBack}
              className="w-8 h-8 rounded-full bg-[#1f1f1f] flex items-center justify-center text-white shrink-0"
            >
              <ChevronLeft className="w-5 h-5" />
            </button>
          ) : (
            <img
              src="/icons/icon-192.png"
              alt="Spoty"
              className="w-7 h-7 rounded-full shrink-0"
            />
          )}
          <span className="text-[15px] font-extrabold tracking-tight text-white truncate">
            Spoty
          </span>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <select
            aria-label="Select country mobile"
            value={userCountry}
            onChange={(e) => setUserCountry(e.target.value)}
            className="h-8 px-2 rounded-full bg-[#1f1f1f] text-[11px] font-bold text-white border border-white/10 focus:outline-none"
          >
            {SUPPORTED_REGIONS.map((r) => (
              <option key={r.code} value={r.code} className="bg-[#181818] text-white">
                {r.flag} {r.code}
              </option>
            ))}
          </select>

          <button
            type="button"
            onClick={() => setYtModalOpen(true)}
            className={`flex items-center gap-1 px-2.5 h-8 rounded-full text-[11px] font-bold transition ${
              youtubeApiKey
                ? 'bg-[#1ed760]/15 text-[#1ed760] border border-[#1ed760]/30'
                : 'bg-[#1f1f1f] text-white border border-white/10'
            }`}
          >
            <KeyRound className="w-3.5 h-3.5" />
            <span>{youtubeApiKey ? 'Full ON' : 'YouTube Key'}</span>
          </button>
        </div>
      </header>

      {/* Desktop Top Global Spotify Header (Screenshot 2) */}
      <header className="hidden md:flex h-16 shrink-0 bg-black px-3 items-center justify-between gap-4">
        <div className="flex items-center gap-2">
          <button
            type="button"
            aria-label="Go back"
            disabled={!canGoBack}
            onClick={onGoBack}
            className="w-8 h-8 rounded-full bg-[#121212] flex items-center justify-center text-[#b3b3b3] hover:text-white disabled:opacity-35 transition"
          >
            <ChevronLeft className="w-5 h-5" />
          </button>
          <button
            type="button"
            aria-label="Forward"
            disabled
            className="w-8 h-8 rounded-full bg-[#121212] flex items-center justify-center text-[#b3b3b3] opacity-35"
          >
            <ChevronRight className="w-5 h-5" />
          </button>
        </div>

        {/* Center Home + Pill Search Bar */}
        <div className="flex items-center gap-2 flex-1 max-w-[540px]">
          <button
            type="button"
            aria-label="Home"
            onClick={() => onSelectTab('home')}
            className={`w-12 h-12 rounded-full flex items-center justify-center shrink-0 transition ${
              activeTab === 'home'
                ? 'bg-[#282828] text-white'
                : 'bg-[#1f1f1f] text-[#b3b3b3] hover:text-white hover:scale-105'
            }`}
          >
            <Home className="w-5 h-5" />
          </button>

          <div className="relative flex-1">
            <Search className="w-5 h-5 text-[#b3b3b3] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={globalSearchQuery}
              onFocus={() => {
                if (activeTab !== 'search') onSelectTab('search');
              }}
              onChange={(e) => {
                onGlobalSearch(e.target.value);
                if (activeTab !== 'search') onSelectTab('search');
              }}
              placeholder="What do you want to play?"
              className="w-full h-12 pl-11 pr-10 rounded-full bg-[#1f1f1f] hover:bg-[#2a2a2a] focus:bg-[#2a2a2a] focus:ring-2 focus:ring-white/80 text-[14.5px] text-white placeholder:text-[#b3b3b3] focus:outline-none transition"
            />
            {globalSearchQuery && (
              <button
                type="button"
                aria-label="Clear search"
                onClick={() => onGlobalSearch('')}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-[#b3b3b3] hover:text-white"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>
        </div>

        {/* Right Actions: Country Picker + YouTube Full-Song Key + Avatar */}
        <div className="flex items-center gap-2">
          <select
            aria-label="Select country"
            value={userCountry}
            onChange={(e) => setUserCountry(e.target.value)}
            className="h-8 px-2.5 rounded-full bg-[#1f1f1f] hover:bg-[#2a2a2a] text-xs font-bold text-white border border-white/10 focus:outline-none cursor-pointer"
          >
            {SUPPORTED_REGIONS.map((r) => (
              <option key={r.code} value={r.code} className="bg-[#181818] text-white">
                {r.flag} {r.code}
              </option>
            ))}
          </select>

          <button
            type="button"
            onClick={() => setYtModalOpen(true)}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-bold transition ${
              youtubeApiKey
                ? 'bg-[#1ed760]/15 text-[#1ed760] border border-[#1ed760]/30'
                : 'bg-[#1f1f1f] text-[#b3b3b3] hover:text-white'
            }`}
            title="Configure free YouTube API key for full-length songs"
          >
            <KeyRound className="w-3.5 h-3.5" />
            <span>{youtubeApiKey ? 'Full Songs ON' : 'YouTube Key'}</span>
          </button>

          <button
            type="button"
            onClick={() => onSelectTab('library')}
            className="w-9 h-9 rounded-full bg-[#1f1f1f] hover:scale-105 transition flex items-center justify-center overflow-hidden border border-white/10"
            title="Your Library"
          >
            <img src="/icons/icon-192.png" alt="Spoty" className="w-7 h-7 rounded-full" />
          </button>
        </div>
      </header>

      {/* Main 3-Column Spotify Workspace */}
      <div className="flex flex-col lg:flex-row flex-1 min-h-0 md:px-2 md:gap-2 overflow-hidden">
        {/* Left Sidebar — Your Library (Screenshot 2) */}
        <aside className="hidden md:flex md:flex-col w-[280px] lg:w-[300px] shrink-0 bg-[#121212] rounded-[8px] overflow-hidden">
          <div className="p-4 pb-2 flex items-center justify-between">
            <button
              type="button"
              onClick={() => onSelectTab('library')}
              className="flex items-center gap-2.5 text-[#b3b3b3] hover:text-white font-bold text-[15px] transition"
            >
              <Library className="w-5 h-5" />
              <span>Your Library</span>
            </button>
            <button
              type="button"
              aria-label="Create playlist"
              onClick={() => void createPlaylist(`My Playlist #${playlists.length + 1}`)}
              className="w-8 h-8 rounded-full hover:bg-[#1f1f1f] flex items-center justify-center text-[#b3b3b3] hover:text-white transition"
            >
              <Plus className="w-5 h-5" />
            </button>
          </div>

          <div className="px-3 pb-3 flex gap-1.5 overflow-x-auto no-scrollbar">
            {(['all', 'playlists', 'downloads', 'artists'] as const).map((c) => (
              <button
                key={c}
                type="button"
                onClick={() => setLibChip(c)}
                className={`px-3 py-1 rounded-full text-xs font-semibold capitalize shrink-0 transition ${
                  libChip === c
                    ? 'bg-white text-black'
                    : 'bg-[#232323] text-white hover:bg-[#2e2e2e]'
                }`}
              >
                {c}
              </button>
            ))}
          </div>

          <div className="flex-1 overflow-y-auto px-2 pb-4 space-y-1">
            {(libChip === 'all' || libChip === 'playlists') && (
              <button
                type="button"
                onClick={() => onNavigate({ kind: 'collection', collection: 'liked' })}
                className="w-full flex items-center gap-3 p-2 rounded-[6px] hover:bg-[#1f1f1f] text-left transition"
              >
                <div className="w-12 h-12 rounded-[6px] bg-gradient-to-br from-[#450af5] to-[#c4efd9] flex items-center justify-center shrink-0">
                  <Heart className="w-5 h-5 text-white fill-white" />
                </div>
                <div className="min-w-0">
                  <p className="text-[14.5px] font-semibold text-[#1ed760] truncate">Liked Songs</p>
                  <p className="text-xs text-[#b3b3b3] truncate">
                    Playlist • {likedTracks.length} songs
                  </p>
                </div>
              </button>
            )}

            {(libChip === 'all' || libChip === 'downloads') && (
              <>
                <button
                  type="button"
                  onClick={() => onNavigate({ kind: 'collection', collection: 'downloads' })}
                  className="w-full flex items-center gap-3 p-2 rounded-[6px] hover:bg-[#1f1f1f] text-left transition"
                >
                  <div className="w-12 h-12 rounded-[6px] bg-gradient-to-br from-[#006450] to-[#1ed760] flex items-center justify-center shrink-0">
                    <ArrowDownCircle className="w-6 h-6 text-white" />
                  </div>
                  <div className="min-w-0">
                    <p className="text-[14.5px] font-semibold text-white truncate">Downloads</p>
                    <p className="text-xs text-[#b3b3b3] truncate">
                      Offline • {downloadedTracks.length} songs
                    </p>
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => onNavigate({ kind: 'collection', collection: 'imported' })}
                  className="w-full flex items-center gap-3 p-2 rounded-[6px] hover:bg-[#1f1f1f] text-left transition"
                >
                  <div className="w-12 h-12 rounded-[6px] bg-gradient-to-br from-[#1e3264] to-[#477d95] flex items-center justify-center shrink-0">
                    <FolderUp className="w-5 h-5 text-white" />
                  </div>
                  <div className="min-w-0">
                    <p className="text-[14.5px] font-semibold text-white truncate">Imported MP3s</p>
                    <p className="text-xs text-[#b3b3b3] truncate">
                      Local • {importedTracks.length} songs
                    </p>
                  </div>
                </button>
              </>
            )}

            {(libChip === 'all' || libChip === 'playlists') &&
              playlists.map((pl) => (
                <button
                  key={pl.id}
                  type="button"
                  onClick={() =>
                    onNavigate({
                      kind: 'playlist',
                      playlistId: pl.id,
                      isLocal: true,
                      initialPlaylist: pl,
                    })
                  }
                  className="w-full flex items-center gap-3 p-2 rounded-[6px] hover:bg-[#1f1f1f] text-left transition"
                >
                  {pl.artwork ? (
                    <img
                      src={pl.artwork}
                      alt={pl.name}
                      className="w-12 h-12 rounded-[6px] object-cover shrink-0"
                    />
                  ) : (
                    <div className="w-12 h-12 rounded-[6px] bg-[#282828] flex items-center justify-center shrink-0">
                      <ListMusic className="w-5 h-5 text-[#b3b3b3]" />
                    </div>
                  )}
                  <div className="min-w-0">
                    <p className="text-[14.5px] font-medium text-white truncate">{pl.name}</p>
                    <p className="text-xs text-[#b3b3b3] truncate">
                      Playlist • {pl.tracks.length} songs
                    </p>
                  </div>
                </button>
              ))}

            {(libChip === 'all' || libChip === 'artists') &&
              savedArtists.map((artist) => (
                <button
                  key={artist.id}
                  type="button"
                  onClick={() =>
                    onNavigate({ kind: 'artist', artistId: artist.id, initialArtist: artist })
                  }
                  className="w-full flex items-center gap-3 p-2 rounded-[6px] hover:bg-[#1f1f1f] text-left transition"
                >
                  <img
                    src={artist.avatar || FALLBACK_ARTWORK}
                    alt={artist.name}
                    className="w-12 h-12 rounded-full object-cover shrink-0"
                  />
                  <div className="min-w-0">
                    <p className="text-[14.5px] font-medium text-white truncate">{artist.name}</p>
                    <p className="text-xs text-[#b3b3b3]">Artist</p>
                  </div>
                </button>
              ))}
          </div>
        </aside>

        {/* Center Main Scrollable Panel with Subtle Live Ambient Aura & Dynamic iOS Edge-Swipe Back */}
        <main
          className="flex-1 min-w-0 overflow-y-auto bg-[#101010] md:rounded-[10px] md:border md:border-white/[0.05] relative"
          onTouchStart={(e) => {
            if (!canGoBack || e.touches.length !== 1) return;
            const t = e.touches[0];
            // Generous iPhone left-edge gesture zone (56px) so it never collides with horizontal carousels
            if (t.clientX <= 56) {
              swipeStartRef.current = { x: t.clientX, y: t.clientY, active: true };
            } else {
              swipeStartRef.current = null;
            }
          }}
          onTouchMove={(e) => {
            const st = swipeStartRef.current;
            if (!st?.active || e.touches.length !== 1) return;
            const t = e.touches[0];
            const dx = t.clientX - st.x;
            const dy = Math.abs(t.clientY - st.y);
            if (dy > 40 && dx < 30) {
              swipeStartRef.current = null;
              setSwipeBackX(0);
              return;
            }
            if (dx > 8) {
              setSwipeBackX(Math.min(110, dx));
            }
          }}
          onTouchEnd={() => {
            const st = swipeStartRef.current;
            swipeStartRef.current = null;
            if (st?.active && swipeBackX >= 68 && canGoBack) {
              setSwipeBackX(0);
              onGoBack();
            } else {
              setSwipeBackX(0);
            }
          }}
          onTouchCancel={() => {
            swipeStartRef.current = null;
            setSwipeBackX(0);
          }}
        >
          {/* Dynamic Floating Edge-Swipe Back Indicator Pill */}
          {swipeBackX > 6 && (
            <div
              style={{
                transform: `translate3d(${Math.min(swipeBackX - 24, 52)}px, -50%, 0) scale(${
                  swipeBackX >= 68 ? 1.08 : 0.92
                })`,
                opacity: Math.min(1, swipeBackX / 55),
              }}
              className={`fixed left-2 top-1/2 z-50 w-11 h-11 rounded-full flex items-center justify-center shadow-2xl pointer-events-none transition-colors ${
                swipeBackX >= 68
                  ? 'bg-[#1ed760] text-black'
                  : 'bg-[#1f1f1f]/90 text-white border border-white/15 backdrop-blur-md'
              }`}
            >
              <ChevronLeft className="w-6 h-6" />
            </div>
          )}
          {currentTrack && (
            <div className="pointer-events-none absolute inset-x-0 top-0 h-80 overflow-hidden opacity-55">
              <AmbientCanvas
                palette={palette}
                isPlaying={isPlaying}
                intensity="subtle"
                showWaves={false}
                className="w-full h-full"
              />
              <div className="absolute inset-0 bg-gradient-to-b from-transparent via-[#101010]/60 to-[#101010]" />
            </div>
          )}
          {offlineMode && (
            <div className="sticky top-0 z-20 bg-[#1ed760] text-black px-4 py-1.5 text-xs font-bold flex items-center justify-center gap-1.5 pt-safe">
              <WifiOff className="w-3.5 h-3.5" />
              <span>Offline Mode — Playing downloaded &amp; imported songs</span>
            </div>
          )}
          <div className="relative z-[1] pb-36 md:pb-10">{children}</div>
        </main>

        {/* Right Sidebar — Dynamic Ambient Now Playing Panel (Docked YouTube Video Card inside Spotify layout) */}
        <aside
          style={
            currentTrack
              ? {
                  background: `linear-gradient(180deg, ${palette.primary}80 0%, #121212 42%, #0e0e0e 100%)`,
                }
              : undefined
          }
          className={`${
            isYouTubePlayback
              ? 'order-first lg:order-none flex flex-col w-full lg:w-[328px] shrink-0 max-h-[230px] lg:max-h-none'
              : 'hidden lg:flex lg:flex-col lg:w-[328px] shrink-0'
          } bg-[#121212] md:rounded-[10px] border border-white/[0.06] overflow-y-auto p-3 lg:p-4 space-y-3 lg:space-y-4 transition-[background] duration-700`}
        >
          <div className="hidden lg:flex items-center justify-between">
            <p className="text-sm font-bold text-white truncate">
              {currentTrack ? 'Now Playing' : 'Spoty'}
            </p>
            {currentTrack && (
              <button
                type="button"
                aria-label="Expand now playing"
                onClick={() => onOpenNowPlaying('none')}
                className="w-8 h-8 rounded-full hover:bg-[#1f1f1f] flex items-center justify-center text-[#b3b3b3] hover:text-white"
              >
                <Maximize2 className="w-4 h-4" />
              </button>
            )}
          </div>

          {/* Native Docked Spotify Video / Canvas Slot (no floating pop-up) */}
          <div
            className={
              isYouTubePlayback
                ? 'w-full max-w-[360px] mx-auto lg:max-w-none min-h-[180px] aspect-video rounded-[10px] overflow-hidden bg-black ring-1 ring-white/15 shadow-[0_16px_40px_rgba(0,0,0,0.65)] shrink-0'
                : 'w-full h-0 overflow-hidden opacity-0 pointer-events-none'
            }
          >
            <div ref={mountYouTubeContainer} className="w-full h-full min-h-[180px]" />
          </div>

          {/* Clean 1-tap fallback bar when a record label restricts embedding (Error 150) */}
          {isYouTubePlayback && error && currentTrack && (
            <div className="w-full max-w-[360px] mx-auto lg:max-w-none flex items-center justify-between gap-2 rounded-lg bg-white/[0.06] border border-white/10 px-3 py-2">
              <a
                href={`https://www.youtube.com/results?search_query=${encodeURIComponent(
                  `${currentTrack.artist} ${currentTrack.title}`
                )}`}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 text-xs font-bold text-[#1ed760] hover:underline"
              >
                <ExternalLink className="w-3.5 h-3.5" />
                <span>Open in YouTube</span>
              </a>
              <button
                type="button"
                onClick={() => void next()}
                className="px-3 py-1 rounded-full bg-white/10 hover:bg-white/20 text-xs font-bold text-white"
              >
                Next Song
              </button>
            </div>
          )}

          {currentTrack ? (
            <div className={isYouTubePlayback ? 'hidden lg:block space-y-4' : 'space-y-4'}>
              {!isYouTubePlayback && (
                <div className="relative">
                  <div
                    style={{ backgroundColor: palette.glow }}
                    className="absolute -inset-2 rounded-[14px] blur-2xl opacity-25 pointer-events-none transition-colors duration-700"
                  />
                  <div
                    onClick={() => onOpenNowPlaying('none')}
                    className="relative w-full aspect-square rounded-[10px] overflow-hidden bg-[#1f1f1f] ring-1 ring-white/15 shadow-[0_20px_50px_rgba(0,0,0,0.65)] cursor-pointer hover:scale-[1.015] transition duration-300"
                  >
                    <img
                      src={currentTrack.artwork || FALLBACK_ARTWORK}
                      alt={currentTrack.title}
                      className="w-full h-full object-cover"
                    />
                  </div>
                </div>
              )}

              <div className="flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <button
                    type="button"
                    onClick={() => onOpenNowPlaying('none')}
                    className="text-[20px] font-extrabold text-white truncate block hover:underline text-left w-full"
                  >
                    {currentTrack.title}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      if (currentTrack.artistId) {
                        onNavigate({ kind: 'artist', artistId: currentTrack.artistId });
                      }
                    }}
                    className="text-sm text-[#b3b3b3] hover:text-white hover:underline truncate block"
                  >
                    {currentTrack.artist}
                  </button>
                </div>
                <button
                  type="button"
                  aria-label="Toggle like"
                  onClick={() => toggleLike(currentTrack)}
                  className="shrink-0"
                >
                  {isLiked(currentTrack.id) ? (
                    <CheckCircle2 className="w-6 h-6 text-[#1ed760] fill-[#1ed760]/20" />
                  ) : (
                    <Heart className="w-5 h-5 text-[#b3b3b3] hover:text-white" />
                  )}
                </button>
              </div>

              {/* About the artist card (Glassmorphic 4K card) */}
              <div className="rounded-[10px] glass-card p-4 space-y-3">
                <p className="text-sm font-bold text-white">About the artist</p>
                <div className="flex items-center gap-3">
                  <img
                    src={currentTrack.artwork || FALLBACK_ARTWORK}
                    alt={currentTrack.artist}
                    className="w-12 h-12 rounded-full object-cover shrink-0"
                  />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1">
                      <p className="text-sm font-bold text-white truncate">{currentTrack.artist}</p>
                      <BadgeCheck className="w-4 h-4 text-[#1ed760] shrink-0" />
                    </div>
                    <p className="text-xs text-[#b3b3b3]">
                      {isYouTubePlayback ? 'Full Song • YouTube' : 'Full Track'}
                    </p>
                  </div>
                </div>
                {currentTrack.artistId && (
                  <button
                    type="button"
                    onClick={() =>
                      onNavigate({ kind: 'artist', artistId: currentTrack.artistId! })
                    }
                    className="w-full py-2 rounded-full border border-white/25 hover:border-white text-xs font-bold text-white transition"
                  >
                    Open Artist Page
                  </button>
                )}
              </div>

              {/* Credits card (MusicBrainz — Glassmorphic 4K card) */}
              <div className="rounded-[10px] glass-card p-4 space-y-2.5">
                <div className="flex items-center justify-between">
                  <p className="text-sm font-bold text-white">Credits</p>
                  <button
                    type="button"
                    onClick={() => onOpenNowPlaying('none')}
                    className="text-xs font-bold text-[#b3b3b3] hover:text-white"
                  >
                    Show all
                  </button>
                </div>
                {(credits?.credits.length ? credits.credits : [{ name: currentTrack.artist, role: 'Main Artist' }]).map(
                  (c, idx) => (
                    <div key={`${c.name}-${idx}`} className="flex items-center justify-between gap-2">
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-white truncate">{c.name}</p>
                        <p className="text-xs text-[#b3b3b3]">{c.role}</p>
                      </div>
                    </div>
                  )
                )}
                {credits?.label && (
                  <p className="text-[11px] text-[#b3b3b3] pt-1 border-t border-white/10">
                    Label: {credits.label}
                    {credits.releaseDate ? ` • ${credits.releaseDate}` : ''}
                  </p>
                )}
              </div>

              {/* Next in queue card (Glassmorphic 4K card) */}
              {nextTrack && (
                <div className="rounded-[10px] glass-card p-4 space-y-2.5">
                  <div className="flex items-center justify-between">
                    <p className="text-sm font-bold text-white">Next in queue</p>
                    <button
                      type="button"
                      onClick={() => onOpenNowPlaying('queue')}
                      className="text-xs font-bold text-[#b3b3b3] hover:text-white"
                    >
                      Open queue
                    </button>
                  </div>
                  <button
                    type="button"
                    onClick={() => void playTrack(nextTrack, queue)}
                    className="w-full flex items-center gap-3 p-1.5 -m-1.5 rounded-[6px] hover:bg-white/10 text-left transition"
                  >
                    <img
                      src={nextTrack.artwork || FALLBACK_ARTWORK}
                      alt={nextTrack.title}
                      className="w-10 h-10 rounded-[5px] object-cover shrink-0"
                    />
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-white truncate">{nextTrack.title}</p>
                      <p className="text-xs text-[#b3b3b3] truncate">{nextTrack.artist}</p>
                    </div>
                  </button>
                </div>
              )}
            </div>
          ) : (
            <div className="flex-1 flex flex-col items-center justify-center text-center text-[#b3b3b3] px-4 space-y-2">
              <img src="/icons/icon-192.png" alt="Spoty" className="w-14 h-14 rounded-full opacity-70" />
              <p className="text-sm font-semibold text-white">Pick a track to start</p>
              <p className="text-xs">
                Add a free YouTube API key in the top bar to unlock full-length playback of any song.
              </p>
            </div>
          )}
        </aside>
      </div>

      {/* Desktop Persistent Black Bottom Playback Bar with Ambient Hairline Glow */}
      <footer
        style={{
          borderTopColor: currentTrack ? `${palette.glow}38` : 'rgba(255,255,255,0.06)',
        }}
        className="hidden md:flex h-[88px] shrink-0 bg-[#050505]/95 backdrop-blur-xl px-4 py-2 items-center justify-between gap-4 border-t transition-colors duration-700"
      >
        {/* Left: Track Info */}
        <div className="w-[30%] min-w-0 flex items-center gap-3">
          {currentTrack && (
            <>
              <img
                src={currentTrack.artwork || FALLBACK_ARTWORK}
                alt={currentTrack.title}
                onClick={() => onOpenNowPlaying('none')}
                className="w-14 h-14 rounded-[6px] object-cover shrink-0 cursor-pointer shadow"
              />
              <div className="min-w-0">
                <button
                  type="button"
                  onClick={() => onOpenNowPlaying('none')}
                  className="text-[14px] font-semibold text-white hover:underline truncate block max-w-full"
                >
                  {currentTrack.title}
                </button>
                <p className="text-[12px] text-[#b3b3b3] truncate">{currentTrack.artist}</p>
              </div>
              <button
                type="button"
                aria-label="Like song"
                onClick={() => toggleLike(currentTrack)}
                className="ml-1 shrink-0"
              >
                {isLiked(currentTrack.id) ? (
                  <CheckCircle2 className="w-5 h-5 text-[#1ed760] fill-[#1ed760]/20" />
                ) : (
                  <Heart className="w-4 h-4 text-[#b3b3b3] hover:text-white" />
                )}
              </button>
            </>
          )}
        </div>

        {/* Center: Controls + Scrubber */}
        <div className="w-[40%] max-w-[620px] flex flex-col items-center gap-1">
          <div className="flex items-center gap-4">
            <button
              type="button"
              aria-label="Shuffle"
              onClick={toggleShuffle}
              className={`transition ${shuffle ? 'text-[#1ed760]' : 'text-[#b3b3b3] hover:text-white'}`}
            >
              <Shuffle className="w-4 h-4" />
            </button>
            <button
              type="button"
              aria-label="Previous"
              onClick={() => void prev()}
              className="text-[#b3b3b3] hover:text-white transition"
            >
              <SkipBack className="w-5 h-5 fill-current" />
            </button>
            <button
              type="button"
              aria-label={isPlaying ? 'Pause' : 'Play'}
              onClick={() => void togglePlay()}
              disabled={!currentTrack}
              className="w-9 h-9 rounded-full bg-white text-black flex items-center justify-center hover:scale-105 active:scale-95 transition disabled:opacity-40"
            >
              {isLoading ? (
                <span className="w-4 h-4 border-2 border-black/30 border-t-black rounded-full animate-spin" />
              ) : isPlaying ? (
                <Pause className="w-4 h-4 fill-black" />
              ) : (
                <Play className="w-4 h-4 fill-black ml-0.5" />
              )}
            </button>
            <button
              type="button"
              aria-label="Next"
              onClick={() => void next()}
              className="text-[#b3b3b3] hover:text-white transition"
            >
              <SkipForward className="w-5 h-5 fill-current" />
            </button>
            <button
              type="button"
              aria-label="Repeat"
              onClick={cycleRepeat}
              className={`transition ${repeat !== 'off' ? 'text-[#1ed760]' : 'text-[#b3b3b3] hover:text-white'}`}
            >
              {repeat === 'one' ? <Repeat1 className="w-4 h-4" /> : <Repeat className="w-4 h-4" />}
            </button>
          </div>

          <div className="w-full flex items-center gap-2">
            <span className="text-[11px] text-[#b3b3b3] tabular-nums w-9 text-right">
              {formatDuration(currentTime)}
            </span>
            <input
              type="range"
              aria-label="Seek"
              min={0}
              max={duration || 1}
              step={0.25}
              value={Math.min(currentTime, duration || 1)}
              onChange={(e) => seek(Number(e.target.value))}
              style={
                {
                  '--progress': `${progressPct}%`,
                  '--range-fill': '#ffffff',
                } as React.CSSProperties
              }
              className="spoty-range flex-1"
            />
            <span className="text-[11px] text-[#b3b3b3] tabular-nums w-9">
              {formatDuration(duration)}
            </span>
          </div>
        </div>

        {/* Right: Direct Lyrics, Direct Queue, Volume, Fullscreen */}
        <div className="w-[30%] flex items-center justify-end gap-3">
          <button
            type="button"
            aria-label="Live Synced Lyrics"
            title="Live Synced Lyrics"
            onClick={() => onOpenNowPlaying('lyrics')}
            disabled={!currentTrack}
            className="text-[#b3b3b3] hover:text-[#1ed760] transition disabled:opacity-30"
          >
            <Mic2 className="w-4 h-4" />
          </button>
          <button
            type="button"
            aria-label="Queue"
            title="Up Next Queue"
            onClick={() => onOpenNowPlaying('queue')}
            disabled={!currentTrack}
            className="text-[#b3b3b3] hover:text-white transition disabled:opacity-30"
          >
            <ListMusic className="w-4 h-4" />
          </button>
          <div className="flex items-center gap-2">
            <Volume2 className="w-4 h-4 text-[#b3b3b3]" />
            <input
              type="range"
              aria-label="Volume"
              min={0}
              max={1}
              step={0.02}
              value={volume}
              onChange={(e) => setVolume(Number(e.target.value))}
              style={
                {
                  '--progress': `${Math.round(volume * 100)}%`,
                  '--range-fill': '#ffffff',
                } as React.CSSProperties
              }
              className="spoty-range w-24"
            />
          </div>
          <button
            type="button"
            aria-label="Fullscreen Cinema Mode"
            onClick={() => onOpenNowPlaying('none')}
            disabled={!currentTrack}
            className="text-[#b3b3b3] hover:text-white transition disabled:opacity-30"
          >
            <Maximize2 className="w-4 h-4" />
          </button>
        </div>
      </footer>

      {/* Mobile Floating Mini-Player + Bottom Tab Bar */}
      <div className="md:hidden fixed bottom-0 left-0 right-0 z-30 pointer-events-none">
        <div className="pointer-events-auto mb-1">{miniPlayer}</div>

        <nav
          aria-label="Primary"
          className="pointer-events-auto bg-gradient-to-t from-black via-black/95 to-black/85 backdrop-blur-md border-t border-white/5 pb-safe"
        >
          <div className="grid grid-cols-3 h-14">
            {navItems.map(({ id, label, Icon }) => {
              const active = activeTab === id;
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => onSelectTab(id)}
                  className={`flex flex-col items-center justify-center gap-0.5 transition ${
                    active ? 'text-white' : 'text-[#b3b3b3]'
                  }`}
                >
                  <Icon className="w-6 h-6" strokeWidth={active ? 2.4 : 1.8} />
                  <span className="text-[11px] font-medium">{label}</span>
                </button>
              );
            })}
          </div>
        </nav>
      </div>

      {/* YouTube Full-Song API Key Settings Modal */}
      {ytModalOpen && (
        <div
          className="fixed inset-0 z-[70] bg-black/80 backdrop-blur-sm flex items-center justify-center p-4 animate-backdrop"
          onClick={() => setYtModalOpen(false)}
        >
          <div
            className="w-full max-w-md bg-[#1f1f1f] rounded-2xl p-6 space-y-4 border border-white/10 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <KeyRound className="w-5 h-5 text-[#1ed760]" />
                <h2 className="text-lg font-bold text-white">YouTube Full-Song Mode</h2>
              </div>
              <button
                type="button"
                onClick={() => setYtModalOpen(false)}
                className="w-8 h-8 rounded-full hover:bg-white/10 flex items-center justify-center"
              >
                <X className="w-5 h-5 text-white" />
              </button>
            </div>
            <p className="text-xs text-[#b3b3b3] leading-relaxed">
              Paste your free <strong className="text-white">YouTube Data API v3</strong> key
              (10,000 free units/day from Google Cloud Console) to stream full-length Tunisian &amp;
              global songs via the official YouTube player with 1:1 synced LRCLIB lyrics. Stored
              only on your device.
            </p>
            <input
              type="password"
              value={ytKeyDraft}
              onChange={(e) => setYtKeyDraft(e.target.value)}
              placeholder="AIzaSy..."
              className="w-full px-3.5 py-2.5 rounded-lg bg-[#121212] border border-white/15 focus:border-[#1ed760] text-sm text-white focus:outline-none"
            />
            <div className="flex gap-2 pt-1">
              {youtubeApiKey && (
                <button
                  type="button"
                  onClick={() => {
                    setYouTubeApiKey('');
                    setYtModalOpen(false);
                  }}
                  className="px-4 py-2.5 rounded-full border border-red-400/40 text-xs font-bold text-red-300"
                >
                  Remove
                </button>
              )}
              <button
                type="button"
                onClick={() => setYtModalOpen(false)}
                className="flex-1 py-2.5 rounded-full border border-white/25 text-xs font-bold text-white"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => {
                  setYouTubeApiKey(ytKeyDraft);
                  setYtModalOpen(false);
                }}
                className="flex-1 py-2.5 rounded-full bg-[#1ed760] text-xs font-bold text-black"
              >
                Save Key
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
