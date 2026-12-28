import { useEffect, useRef, useState } from 'react';
import {
  ArrowDownCircle,
  ChevronDown,
  Disc3,
  Download,
  Gauge,
  Heart,
  ListMusic,
  Mic2,
  Moon,
  Pause,
  Play,
  Repeat,
  Repeat1,
  Share,
  Shuffle,
  SkipBack,
  SkipForward,
  Sparkles,
  Trash2,
  WifiOff,
  X,
} from 'lucide-react';
import { usePlayer } from '../context/PlayerContext';
import { useLibrary } from '../context/LibraryContext';
import { extractColorPalette, type AmbientPalette } from '../utils/colorExtract';
import { formatDuration } from '../utils/format';
import { FALLBACK_ARTWORK } from '../services/audiusApi';
import { createRadioLogoSvg } from '../services/radioApi';
import { fetchTrackLyrics, type TrackLyrics } from '../services/lyricsApi';
import { fetchTrackCredits } from '../services/musicBrainzApi';
import { AmbientCanvas } from './AmbientCanvas';
import type { SleepTimerOption, TrackCreditsInfo, ViewRoute } from '../types/music';

interface NowPlayingSheetProps {
  isOpen: boolean;
  initialPanel?: 'none' | 'lyrics' | 'queue';
  onClose: () => void;
  onNavigate?: (route: ViewRoute) => void;
}

const SLEEP_OPTIONS: { label: string; value: SleepTimerOption }[] = [
  { label: 'Off', value: null },
  { label: '15 minutes', value: 15 },
  { label: '30 minutes', value: 30 },
  { label: '45 minutes', value: 45 },
  { label: '60 minutes', value: 60 },
  { label: 'End of track', value: 'end' },
];

const SPEED_OPTIONS = [0.75, 1, 1.25, 1.5, 2];

export function NowPlayingSheet({
  isOpen,
  initialPanel = 'none',
  onClose,
  onNavigate,
}: NowPlayingSheetProps) {
  const {
    currentTrack,
    isPlaying,
    isLoading,
    isOfflineSource,
    currentTime,
    duration,
    shuffle,
    repeat,
    playbackRate,
    sleepTimer,
    queue,
    queueIndex,
    error,
    togglePlay,
    next,
    prev,
    seek,
    toggleShuffle,
    cycleRepeat,
    playTrack,
    removeFromQueue,
    clearQueue,
    setPlaybackRate,
    setSleepTimer,
    setYouTubeOverlayObscured,
  } = usePlayer();

  const {
    isLiked,
    toggleLike,
    isDownloaded,
    downloadProgress,
    startDownload,
    exportDownload,
  } = useLibrary();

  const [palette, setPalette] = useState<AmbientPalette>({
    primary: '#1d4d2f',
    secondary: '#122938',
    glow: '#1ed760',
  });
  const [visualMode, setVisualMode] = useState<'cover' | 'vinyl'>('cover');
  const [subPanel, setSubPanel] = useState<'none' | 'queue' | 'sleep' | 'speed' | 'lyrics'>(initialPanel);
  const [lyrics, setLyrics] = useState<TrackLyrics | null>(null);
  const [lyricsLoading, setLyricsLoading] = useState(false);
  const [lyricsOffset, setLyricsOffset] = useState(0);
  const [credits, setCredits] = useState<TrackCreditsInfo | null>(null);
  const [dragY, setDragY] = useState(0);
  const [artDragX, setArtDragX] = useState(0);
  const artSwipeRef = useRef<{ x: number; y: number } | null>(null);
  const touchStartYRef = useRef<number | null>(null);
  const scrollContainerRef = useRef<HTMLDivElement | null>(null);
  const activeLyricRef = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    setYouTubeOverlayObscured?.(true);
    return () => setYouTubeOverlayObscured?.(false);
  }, [isOpen, setYouTubeOverlayObscured]);

  useEffect(() => {
    if (isOpen) {
      setSubPanel(initialPanel);
    }
  }, [isOpen, initialPanel]);

  useEffect(() => {
    setLyricsOffset(0);
  }, [currentTrack?.id]);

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

  useEffect(() => {
    if (!currentTrack || currentTrack.isLive) {
      setLyrics(null);
      setLyricsLoading(false);
      return;
    }
    const ctrl = new AbortController();
    setLyricsLoading(true);
    setLyrics(null);
    fetchTrackLyrics(currentTrack.title, currentTrack.artist, ctrl.signal)
      .then((res) => {
        if (!ctrl.signal.aborted) {
          setLyrics(res);
          setLyricsLoading(false);
        }
      })
      .catch(() => {
        if (!ctrl.signal.aborted) setLyricsLoading(false);
      });
    return () => ctrl.abort();
  }, [currentTrack?.id, currentTrack?.title, currentTrack?.artist, currentTrack?.isLive]);

  const canLiveSync = Boolean(lyrics?.synced.length);
  const adjustedTime = currentTime + lyricsOffset;

  const activeLyricIndex = (() => {
    if (!canLiveSync || !lyrics) return -1;
    let idx = -1;
    for (let i = 0; i < lyrics.synced.length; i++) {
      if (adjustedTime >= lyrics.synced[i].time) idx = i;
      else break;
    }
    return idx;
  })();

  useEffect(() => {
    if (subPanel === 'lyrics' && canLiveSync && activeLyricRef.current) {
      activeLyricRef.current.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
  }, [activeLyricIndex, canLiveSync, subPanel]);

  useEffect(() => {
    if (!currentTrack?.artwork) {
      setPalette({ primary: '#1d4d2f', secondary: '#122938', glow: '#1ed760' });
      return;
    }
    let alive = true;
    void extractColorPalette(currentTrack.artwork).then((pal) => {
      if (alive) setPalette(pal);
    });
    return () => {
      alive = false;
    };
  }, [currentTrack?.artwork]);

  if (!isOpen || !currentTrack) return null;

  const liked = isLiked(currentTrack.id);
  const downloaded = isDownloaded(currentTrack.id);
  const progress = downloadProgress[currentTrack.id];
  const progressPct = duration > 0 ? Math.min(100, (currentTime / duration) * 100) : 0;

  const handleTouchStart = (e: React.TouchEvent) => {
    if ((scrollContainerRef.current?.scrollTop || 0) <= 0) {
      touchStartYRef.current = e.touches[0].clientY;
    } else {
      touchStartYRef.current = null;
    }
  };

  const handleTouchMove = (e: React.TouchEvent) => {
    if (touchStartYRef.current === null) return;
    const delta = e.touches[0].clientY - touchStartYRef.current;
    if (delta > 0) {
      setDragY(delta);
    }
  };

  const handleTouchEnd = () => {
    if (dragY > 110) {
      setDragY(0);
      onClose();
    } else {
      setDragY(0);
    }
    touchStartYRef.current = null;
  };

  return (
    <div
      ref={scrollContainerRef}
      onTouchStart={handleTouchStart}
      onTouchMove={handleTouchMove}
      onTouchEnd={handleTouchEnd}
      className="fixed inset-0 z-50 flex flex-col spoty-sheet overflow-y-auto animate-sheet-up bg-[#070707]"
      style={{
        transform: dragY > 0 ? `translateY(${dragY}px)` : undefined,
        transition: dragY > 0 ? 'none' : 'transform 0.28s cubic-bezier(0.32, 0.72, 0, 1)',
      }}
    >
      {/* Live 4K 2D Ambient Aurora & Soundwave Canvas */}
      <div className="pointer-events-none fixed inset-0 overflow-hidden">
        <AmbientCanvas
          palette={palette}
          isPlaying={isPlaying}
          intensity="cinema"
          showWaves={true}
          className="w-full h-full"
        />
        <div className="absolute inset-0 bg-gradient-to-b from-black/15 via-black/35 to-[#060606]/95" />
        <div className="absolute inset-0 cinema-grain" />
      </div>

      <div className="relative z-[1] flex flex-col flex-1 w-full max-w-4xl mx-auto px-6 pt-safe pb-safe">
        {/* Subtle iOS swipe pill */}
        <div className="flex justify-center pt-1 pb-1">
          <div className="w-10 h-1 rounded-full bg-white/25" />
        </div>

        {/* Top bar */}
        <header className="flex items-center justify-between py-1">
          <button
            type="button"
            aria-label="Close now playing"
            onClick={onClose}
            className="w-11 h-11 flex items-center justify-center rounded-full hover:bg-white/10 active:scale-90 transition"
          >
            <ChevronDown className="w-7 h-7 text-white" />
          </button>

          <div className="text-center min-w-0 px-2">
            <p className="text-[10.5px] uppercase tracking-[0.14em] text-white/75 font-semibold">
              {isOfflineSource ? 'Playing Offline' : 'Playing Full Track'}
            </p>
            <p className="text-[12.5px] font-bold text-white truncate">
              {currentTrack.album || currentTrack.genre || 'Spoty'}
            </p>
          </div>

          <div className="flex items-center gap-1">
            <button
              type="button"
              aria-label="Toggle 2D Vinyl mode"
              onClick={() => setVisualMode((m) => (m === 'cover' ? 'vinyl' : 'cover'))}
              title={visualMode === 'vinyl' ? 'Switch to 4K Cover' : 'Switch to 2D Vinyl Disc'}
              className={`w-10 h-10 flex items-center justify-center rounded-full hover:bg-white/10 transition ${
                visualMode === 'vinyl' ? 'text-[#1ed760] bg-white/10' : 'text-white/80'
              }`}
            >
              <Sparkles className="w-5 h-5" />
            </button>
            <button
              type="button"
              aria-label="Sleep timer"
              onClick={() => setSubPanel(subPanel === 'sleep' ? 'none' : 'sleep')}
              className={`w-10 h-10 flex items-center justify-center rounded-full hover:bg-white/10 transition ${
                sleepTimer ? 'text-[#1ed760]' : 'text-white'
              }`}
            >
              <Moon className="w-5 h-5" />
            </button>
          </div>
        </header>

        {/* Breathing 4K Album Art OR 2D Spinning Vinyl Disc with Dynamic Left/Right Track Swipe */}
        <div
          className="my-6 flex items-center justify-center relative touch-pan-y"
          onTouchStart={(e) => {
            if (e.touches.length !== 1) return;
            artSwipeRef.current = { x: e.touches[0].clientX, y: e.touches[0].clientY };
          }}
          onTouchMove={(e) => {
            const st = artSwipeRef.current;
            if (!st || e.touches.length !== 1) return;
            const dx = e.touches[0].clientX - st.x;
            const dy = Math.abs(e.touches[0].clientY - st.y);
            if (Math.abs(dx) > 14 && Math.abs(dx) > dy * 1.2) {
              setArtDragX(Math.max(-110, Math.min(110, dx)));
            }
          }}
          onTouchEnd={() => {
            const finalX = artDragX;
            artSwipeRef.current = null;
            setArtDragX(0);
            if (finalX <= -60) {
              void next();
            } else if (finalX >= 60) {
              void prev();
            }
          }}
          onTouchCancel={() => {
            artSwipeRef.current = null;
            setArtDragX(0);
          }}
          style={{
            transform: artDragX !== 0 ? `translate3d(${artDragX * 0.6}px, 0, 0)` : undefined,
            transition: artDragX !== 0 ? 'none' : 'transform 0.28s cubic-bezier(0.32, 0.72, 0, 1)',
          }}
        >
          <div
            style={{ backgroundColor: palette.glow }}
            className={`absolute w-[280px] h-[280px] sm:w-[340px] sm:h-[340px] rounded-full blur-[80px] pointer-events-none transition-all duration-700 ${
              isPlaying ? 'opacity-45 scale-105' : 'opacity-20 scale-90'
            }`}
          />

          {visualMode === 'vinyl' ? (
            <div
              className={`relative w-[290px] h-[290px] sm:w-[360px] sm:h-[360px] rounded-full p-5 bg-[radial-gradient(circle_at_center,#1b1b1b_0%,#0a0a0a_52%,#1c1c1c_54%,#090909_68%,#181818_70%,#060606_100%)] ring-1 ring-white/20 shadow-[0_32px_90px_rgba(0,0,0,0.85)] flex items-center justify-center ${
                isPlaying ? 'animate-vinyl-spin' : 'animate-vinyl-paused'
              }`}
            >
              <div className="pointer-events-none absolute inset-0 rounded-full bg-[conic-gradient(from_45deg,transparent_0deg,rgba(255,255,255,0.12)_35deg,transparent_75deg,transparent_180deg,rgba(255,255,255,0.09)_215deg,transparent_255deg)]" />
              <div className="relative w-[60%] h-[60%] rounded-full overflow-hidden ring-2 ring-black shadow-2xl">
                <img
                  src={
                    currentTrack.artwork ||
                    (currentTrack.isLive
                      ? createRadioLogoSvg(currentTrack.title, currentTrack.genre)
                      : FALLBACK_ARTWORK)
                  }
                  alt={currentTrack.title}
                  onError={(e) => {
                    const img = e.currentTarget;
                    if (img.dataset.fallbackApplied) return;
                    img.dataset.fallbackApplied = '1';
                    img.src = currentTrack.isLive
                      ? createRadioLogoSvg(currentTrack.title, currentTrack.genre)
                      : FALLBACK_ARTWORK;
                  }}
                  className="w-full h-full object-cover"
                />
                <div className="absolute inset-0 m-auto w-5 h-5 rounded-full bg-[#0a0a0a] ring-2 ring-white/30" />
              </div>
            </div>
          ) : (
            <div
              className={`relative w-full max-w-[360px] aspect-square rounded-[14px] overflow-hidden bg-[#181818] ring-1 ring-white/15 transition-all duration-500 ease-[cubic-bezier(0.32,0.72,0,1)] ${
                isPlaying
                  ? 'scale-100 shadow-[0_32px_90px_rgba(0,0,0,0.78)]'
                  : 'scale-[0.88] opacity-90 shadow-[0_12px_36px_rgba(0,0,0,0.5)]'
              }`}
            >
              <img
                src={
                  currentTrack.artwork ||
                  (currentTrack.isLive
                    ? createRadioLogoSvg(currentTrack.title, currentTrack.genre)
                    : FALLBACK_ARTWORK)
                }
                alt={currentTrack.title}
                onError={(e) => {
                  const img = e.currentTarget;
                  if (img.dataset.fallbackApplied) return;
                  img.dataset.fallbackApplied = '1';
                  img.src = currentTrack.isLive
                    ? createRadioLogoSvg(currentTrack.title, currentTrack.genre)
                    : FALLBACK_ARTWORK;
                }}
                className="w-full h-full object-cover"
              />
            </div>
          )}
        </div>

        {/* Track Title, Artist, Like & Download */}
        <div className="space-y-5 pb-6">
          <div className="flex items-center justify-between gap-3">
            <div className="min-w-0 flex-1">
              <h2 className="text-[22px] font-bold text-white truncate leading-tight tracking-tight">
                {currentTrack.title}
              </h2>
              <button
                type="button"
                onClick={() => {
                  if (currentTrack.artistId && onNavigate) {
                    onClose();
                    onNavigate({ kind: 'artist', artistId: currentTrack.artistId });
                  }
                }}
                className="flex items-center gap-1.5 mt-0.5 text-left hover:underline"
              >
                {isOfflineSource && <WifiOff className="w-3.5 h-3.5 text-[#1ed760] shrink-0" />}
                <p className="text-[15px] text-white/75 truncate font-medium">
                  {currentTrack.artist}
                </p>
              </button>
            </div>

            <div className="flex items-center gap-0.5 shrink-0">
              {downloaded ? (
                <button
                  type="button"
                  aria-label="Save MP3 to Files"
                  onClick={() => void exportDownload(currentTrack.id)}
                  title="Save audio to iPhone Files"
                  className="w-11 h-11 flex items-center justify-center rounded-full text-[#1ed760] hover:bg-white/10 active:scale-90 transition"
                >
                  <ArrowDownCircle className="w-6 h-6" />
                </button>
              ) : (
                <button
                  type="button"
                  aria-label="Download for offline"
                  onClick={() => void startDownload(currentTrack)}
                  className="w-11 h-11 flex items-center justify-center rounded-full text-white/90 hover:text-white hover:bg-white/10 active:scale-90 transition"
                >
                  {progress !== undefined ? (
                    <span className="text-xs font-bold text-[#1ed760] tabular-nums">
                      {progress}%
                    </span>
                  ) : (
                    <Download className="w-5 h-5" />
                  )}
                </button>
              )}

              <button
                type="button"
                aria-label={liked ? 'Unlike song' : 'Like song'}
                onClick={() => toggleLike(currentTrack)}
                className="w-11 h-11 flex items-center justify-center rounded-full hover:bg-white/10 active:scale-90 transition"
              >
                <Heart
                  className={`w-6 h-6 transition-transform ${
                    liked ? 'fill-[#1ed760] text-[#1ed760] animate-heart-pop' : 'text-white'
                  }`}
                />
              </button>
            </div>
          </div>

          {error && (
            <div className="rounded-lg bg-red-500/15 border border-red-400/30 px-3 py-2 text-xs text-red-200">
              {error}
            </div>
          )}

          {/* Scrubber */}
          <div>
            <input
              type="range"
              aria-label="Seek track position"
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
              className="spoty-range w-full"
            />
            <div className="flex justify-between text-[11px] font-medium text-white/65 mt-0.5 tabular-nums">
              <span>{formatDuration(currentTime)}</span>
              <span>{formatDuration(duration)}</span>
            </div>
          </div>

          {/* Primary Playback Controls */}
          <div className="flex items-center justify-between pt-1">
            <button
              type="button"
              aria-label="Toggle shuffle"
              onClick={toggleShuffle}
              className={`relative w-11 h-11 flex items-center justify-center rounded-full active:scale-90 transition ${
                shuffle ? 'text-[#1ed760]' : 'text-white/70 hover:text-white'
              }`}
            >
              <Shuffle className="w-5 h-5" />
              {shuffle && (
                <span className="absolute bottom-1.5 w-1 h-1 rounded-full bg-[#1ed760]" />
              )}
            </button>

            <button
              type="button"
              aria-label="Previous track"
              onClick={() => void prev()}
              className="w-12 h-12 flex items-center justify-center rounded-full text-white active:scale-90 transition"
            >
              <SkipBack className="w-8 h-8 fill-white" />
            </button>

            <button
              type="button"
              aria-label={isPlaying ? 'Pause' : 'Play'}
              onClick={() => void togglePlay()}
              className="w-[66px] h-[66px] rounded-full bg-white text-black flex items-center justify-center shadow-[0_8px_28px_rgba(0,0,0,0.45)] active:scale-92 hover:scale-105 transition"
            >
              {isLoading ? (
                <span className="w-6 h-6 border-2 border-black/30 border-t-black rounded-full animate-spin" />
              ) : isPlaying ? (
                <Pause className="w-7 h-7 fill-black" />
              ) : (
                <Play className="w-7 h-7 fill-black ml-1" />
              )}
            </button>

            <button
              type="button"
              aria-label="Next track"
              onClick={() => void next()}
              className="w-12 h-12 flex items-center justify-center rounded-full text-white active:scale-90 transition"
            >
              <SkipForward className="w-8 h-8 fill-white" />
            </button>

            <button
              type="button"
              aria-label="Cycle repeat"
              onClick={cycleRepeat}
              className={`relative w-11 h-11 flex items-center justify-center rounded-full active:scale-90 transition ${
                repeat !== 'off' ? 'text-[#1ed760]' : 'text-white/70 hover:text-white'
              }`}
            >
              {repeat === 'one' ? <Repeat1 className="w-5 h-5" /> : <Repeat className="w-5 h-5" />}
              {repeat !== 'off' && (
                <span className="absolute bottom-1.5 w-1 h-1 rounded-full bg-[#1ed760]" />
              )}
            </button>
          </div>

          {/* Bottom Utility Bar */}
          <div className="flex items-center justify-between pt-2">
            <button
              type="button"
              aria-label="Playback speed"
              onClick={() => setSubPanel(subPanel === 'speed' ? 'none' : 'speed')}
              className="flex items-center gap-1.5 text-xs font-semibold text-white/80 hover:text-white px-3 py-2 rounded-full bg-white/10 active:scale-95 transition"
            >
              <Gauge className="w-4 h-4" />
              <span>{playbackRate}x</span>
            </button>

            {downloaded && (
              <button
                type="button"
                onClick={() => void exportDownload(currentTrack.id)}
                className="flex items-center gap-1.5 text-xs font-semibold text-[#1ed760] px-3 py-2 rounded-full bg-[#1ed760]/15 active:scale-95 transition"
              >
                <Share className="w-3.5 h-3.5" />
                <span>Save to Files</span>
              </button>
            )}

            <button
              type="button"
              aria-label="Open lyrics"
              onClick={() => setSubPanel(subPanel === 'lyrics' ? 'none' : 'lyrics')}
              className={`flex items-center gap-1.5 text-xs font-semibold px-3 py-2 rounded-full bg-white/10 active:scale-95 transition ${
                subPanel === 'lyrics' || lyrics
                  ? 'text-[#1ed760]'
                  : 'text-white/80 hover:text-white'
              }`}
            >
              <Mic2 className="w-4 h-4" />
              <span>Lyrics</span>
            </button>

            <button
              type="button"
              aria-label="Open queue"
              onClick={() => setSubPanel(subPanel === 'queue' ? 'none' : 'queue')}
              className={`flex items-center gap-1.5 text-xs font-semibold px-3 py-2 rounded-full bg-white/10 active:scale-95 transition ${
                subPanel === 'queue' ? 'text-[#1ed760]' : 'text-white/80 hover:text-white'
              }`}
            >
              <ListMusic className="w-4 h-4" />
              <span>Queue ({queue.length})</span>
            </button>
          </div>

          {/* Spotify-style Live Lyrics Preview Card (4K Glassmorphic) */}
          {!currentTrack.isLive && (
            <button
              type="button"
              onClick={() => setSubPanel('lyrics')}
              style={{
                background: `linear-gradient(135deg, ${palette.primary}dd 0%, ${palette.secondary}dd 100%)`,
              }}
              className="w-full text-left rounded-[14px] p-5 space-y-2.5 shadow-[0_20px_50px_rgba(0,0,0,0.5)] active:scale-[0.99] transition border border-white/15 backdrop-blur-xl"
            >
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold uppercase tracking-wider text-white/90">
                  Lyrics
                </span>
                <span className="text-[11px] font-semibold px-2.5 py-0.5 rounded-full bg-black/30 text-white">
                  {canLiveSync ? 'Live Synced' : 'Expand'}
                </span>
              </div>
              {lyricsLoading ? (
                <p className="text-sm font-semibold text-white/70">Searching LRCLIB lyrics...</p>
              ) : canLiveSync && lyrics ? (
                <div className="space-y-1.5">
                  {lyrics.synced
                    .slice(Math.max(0, activeLyricIndex), Math.max(0, activeLyricIndex) + 3)
                    .map((line, i) => (
                      <p
                        key={`${line.time}-${i}`}
                        className={`text-[17px] font-extrabold leading-snug ${
                          i === 0 ? 'text-white' : 'text-white/60'
                        }`}
                      >
                        {line.text}
                      </p>
                    ))}
                </div>
              ) : lyrics?.plain || lyrics?.synced.length ? (
                <p className="text-[15px] font-bold text-white/90 line-clamp-3 whitespace-pre-line">
                  {lyrics.plain || lyrics.synced.map((l) => l.text).join('\n')}
                </p>
              ) : (
                <p className="text-sm font-medium text-white/70">
                  No synced lyrics found for this track yet.
                </p>
              )}
            </button>
          )}

          {/* Spotify Cinema 2-Column Credits & Next in Queue Cards (Screenshot 1) */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mt-4">
            <div className="rounded-[14px] glass-card p-5 space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-base font-bold text-white">Credits</span>
                {currentTrack.artistId && onNavigate && (
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onNavigate({ kind: 'artist', artistId: currentTrack.artistId! });
                    }}
                    className="text-xs font-bold text-[#b3b3b3] hover:text-white"
                  >
                    View Artist
                  </button>
                )}
              </div>
              <div className="space-y-2.5">
                {(credits?.credits.length
                  ? credits.credits
                  : [{ name: currentTrack.artist, role: 'Main Artist' }]
                ).map((c, idx) => (
                  <div key={`${c.name}-${idx}`} className="flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-sm font-bold text-white truncate">{c.name}</p>
                      <p className="text-xs text-[#b3b3b3]">{c.role}</p>
                    </div>
                  </div>
                ))}
              </div>
              {(credits?.label || credits?.releaseDate) && (
                <p className="text-xs text-[#b3b3b3] pt-2 border-t border-white/10">
                  {credits.label ? `${credits.label}` : ''}
                  {credits.label && credits.releaseDate ? ' • ' : ''}
                  {credits.releaseDate || ''}
                </p>
              )}
            </div>

            <div className="rounded-[14px] glass-card p-5 space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-base font-bold text-white">Next in queue</span>
                <button
                  type="button"
                  onClick={() => setSubPanel('queue')}
                  className="text-xs font-bold text-[#b3b3b3] hover:text-white"
                >
                  Open queue
                </button>
              </div>
              {queueIndex >= 0 && queueIndex + 1 < queue.length ? (
                <button
                  type="button"
                  onClick={() => void playTrack(queue[queueIndex + 1], queue)}
                  className="w-full flex items-center gap-3 p-2 -m-2 rounded-[8px] hover:bg-white/10 text-left transition"
                >
                  <img
                    src={queue[queueIndex + 1].artwork || FALLBACK_ARTWORK}
                    alt={queue[queueIndex + 1].title}
                    className="w-12 h-12 rounded-[6px] object-cover shrink-0"
                  />
                  <div className="min-w-0">
                    <p className="text-sm font-bold text-white truncate">
                      {queue[queueIndex + 1].title}
                    </p>
                    <p className="text-xs text-[#b3b3b3] truncate">
                      {queue[queueIndex + 1].artist}
                    </p>
                  </div>
                </button>
              ) : (
                <div className="flex items-center gap-2 text-xs text-[#b3b3b3] py-2">
                  <Disc3 className="w-4 h-4 text-[#1ed760]" />
                  <span>End of queue — add songs from any playlist or search.</span>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Sub-panels: Queue / Sleep Timer / Speed */}
      {subPanel !== 'none' && (
        <div
          className="fixed inset-0 z-[60] bg-black/75 backdrop-blur-sm flex items-end justify-center animate-backdrop"
          onClick={() => setSubPanel('none')}
        >
          <div
            className="w-full max-w-lg bg-[#1f1f1f] rounded-t-2xl p-5 pb-safe max-h-[70dvh] flex flex-col border-t border-white/10 animate-sheet-up"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between pb-3 border-b border-white/10">
              <h3 className="text-base font-bold text-white">
                {subPanel === 'queue'
                  ? 'Up Next'
                  : subPanel === 'sleep'
                    ? 'Sleep Timer'
                    : subPanel === 'lyrics'
                      ? 'Live Lyrics (LRCLIB)'
                      : 'Playback Speed'}
              </h3>
              <div className="flex items-center gap-2">
                {subPanel === 'queue' && queue.length > 1 && (
                  <button
                    type="button"
                    onClick={clearQueue}
                    className="text-xs font-semibold text-[#b3b3b3] hover:text-white px-2 py-1"
                  >
                    Clear
                  </button>
                )}
                <button
                  type="button"
                  aria-label="Close panel"
                  onClick={() => setSubPanel('none')}
                  className="w-9 h-9 flex items-center justify-center rounded-full hover:bg-white/10"
                >
                  <X className="w-5 h-5 text-white" />
                </button>
              </div>
            </div>

            {subPanel === 'queue' && (
              <div className="overflow-y-auto divide-y divide-white/5 mt-2">
                {queue.map((t, idx) => (
                  <div key={`${t.id}-${idx}`} className="flex items-center gap-3 py-2.5">
                    <button
                      type="button"
                      onClick={() => void playTrack(t, queue)}
                      className="flex items-center gap-3 min-w-0 flex-1 text-left"
                    >
                      <img
                        src={t.artwork || FALLBACK_ARTWORK}
                        alt={t.title}
                        className="w-10 h-10 rounded-[6px] object-cover shrink-0"
                      />
                      <div className="min-w-0">
                        <p
                          className={`text-sm font-medium truncate ${
                            idx === queueIndex ? 'text-[#1ed760]' : 'text-white'
                          }`}
                        >
                          {t.title}
                        </p>
                        <p className="text-xs text-[#b3b3b3] truncate">{t.artist}</p>
                      </div>
                    </button>
                    {idx !== queueIndex && (
                      <button
                        type="button"
                        aria-label={`Remove ${t.title} from queue`}
                        onClick={() => removeFromQueue(idx)}
                        className="w-9 h-9 flex items-center justify-center text-[#b3b3b3] hover:text-red-400"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                ))}
              </div>
            )}

            {subPanel === 'sleep' && (
              <div className="space-y-1 mt-2">
                {SLEEP_OPTIONS.map((opt) => (
                  <button
                    key={String(opt.value)}
                    type="button"
                    onClick={() => {
                      setSleepTimer(opt.value);
                      setSubPanel('none');
                    }}
                    className={`w-full text-left px-3 py-3 rounded-lg flex items-center justify-between transition ${
                      sleepTimer === opt.value
                        ? 'bg-[#1ed760]/15 text-[#1ed760] font-semibold'
                        : 'text-white hover:bg-white/10'
                    }`}
                  >
                    <span>{opt.label}</span>
                    {sleepTimer === opt.value && <span className="text-xs">Active</span>}
                  </button>
                ))}
              </div>
            )}

            {subPanel === 'lyrics' && (
              <div className="overflow-y-auto mt-3 space-y-3 pr-1">
                {canLiveSync && (
                  <div className="flex items-center justify-between gap-2 bg-white/5 rounded-lg px-3 py-2 text-xs">
                    <span className="text-[#b3b3b3]">Sync offset: {lyricsOffset >= 0 ? `+${lyricsOffset.toFixed(1)}s` : `${lyricsOffset.toFixed(1)}s`}</span>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => setLyricsOffset((v) => Number((v - 0.5).toFixed(1)))}
                        className="px-2 py-1 rounded bg-white/10 hover:bg-white/20 text-white font-bold"
                      >
                        -0.5s
                      </button>
                      <button
                        type="button"
                        onClick={() => setLyricsOffset(0)}
                        className="px-2 py-1 rounded bg-white/10 hover:bg-white/20 text-[#b3b3b3]"
                      >
                        Reset
                      </button>
                      <button
                        type="button"
                        onClick={() => setLyricsOffset((v) => Number((v + 0.5).toFixed(1)))}
                        className="px-2 py-1 rounded bg-white/10 hover:bg-white/20 text-white font-bold"
                      >
                        +0.5s
                      </button>
                    </div>
                  </div>
                )}
                {lyricsLoading ? (
                  <p className="text-sm text-[#b3b3b3] py-8 text-center">Loading lyrics...</p>
                ) : canLiveSync && lyrics ? (
                  lyrics.synced.map((line, idx) => {
                    const isCurrent = idx === activeLyricIndex;
                    return (
                      <button
                        key={`${line.time}-${idx}`}
                        ref={isCurrent ? activeLyricRef : undefined}
                        type="button"
                        onClick={() => seek(Math.max(0, line.time - lyricsOffset))}
                        className={`block w-full text-left text-[22px] font-extrabold leading-snug transition-all duration-200 ${
                          isCurrent
                            ? 'text-white scale-[1.01] drop-shadow-[0_0_18px_rgba(255,255,255,0.35)]'
                            : idx < activeLyricIndex
                              ? 'text-white/40 hover:text-white/75'
                              : 'text-white/65 hover:text-white'
                        }`}
                      >
                        {line.text}
                      </button>
                    );
                  })
                ) : lyrics?.plain ? (
                  <p className="text-[16px] font-semibold text-white/90 whitespace-pre-line leading-relaxed">
                    {lyrics.plain}
                  </p>
                ) : (
                  <p className="text-sm text-[#b3b3b3] py-8 text-center">
                    No lyrics available for "{currentTrack.title}".
                  </p>
                )}
              </div>
            )}

            {subPanel === 'speed' && (
              <div className="grid grid-cols-5 gap-2 mt-4">
                {SPEED_OPTIONS.map((rate) => (
                  <button
                    key={rate}
                    type="button"
                    onClick={() => {
                      setPlaybackRate(rate);
                      setSubPanel('none');
                    }}
                    className={`py-3 rounded-lg text-sm font-bold transition ${
                      playbackRate === rate
                        ? 'bg-[#1ed760] text-black'
                        : 'bg-[#282828] text-white hover:bg-[#333333]'
                    }`}
                  >
                    {rate}x
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
