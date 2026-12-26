import { useEffect, useState } from 'react';
import {
  ArrowDownCircle,
  ChevronDown,
  Download,
  Gauge,
  Heart,
  ListMusic,
  Moon,
  Pause,
  Play,
  Repeat,
  Repeat1,
  Share,
  Shuffle,
  SkipBack,
  SkipForward,
  Trash2,
  WifiOff,
  X,
} from 'lucide-react';
import { usePlayer } from '../context/PlayerContext';
import { useLibrary } from '../context/LibraryContext';
import { extractDominantColor } from '../utils/colorExtract';
import { formatDuration } from '../utils/format';
import { FALLBACK_ARTWORK } from '../services/audiusApi';
import type { SleepTimerOption } from '../types/music';

interface NowPlayingSheetProps {
  isOpen: boolean;
  onClose: () => void;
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

export function NowPlayingSheet({ isOpen, onClose }: NowPlayingSheetProps) {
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
  } = usePlayer();

  const {
    isLiked,
    toggleLike,
    isDownloaded,
    downloadProgress,
    startDownload,
    exportDownload,
  } = useLibrary();

  const [bgHex, setBgHex] = useState('#2a2a2a');
  const [subPanel, setSubPanel] = useState<'none' | 'queue' | 'sleep' | 'speed'>('none');

  useEffect(() => {
    if (!currentTrack?.artwork) {
      setBgHex('#2a2a2a');
      return;
    }
    let alive = true;
    void extractDominantColor(currentTrack.artwork).then((hex) => {
      if (alive) setBgHex(hex);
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

  return (
    <div
      className="fixed inset-0 z-50 flex flex-col spoty-sheet overflow-y-auto"
      style={{
        background: `linear-gradient(180deg, ${bgHex} 0%, #121212 72%, #121212 100%)`,
      }}
    >
      <div className="flex flex-col flex-1 w-full max-w-lg mx-auto px-6 pt-safe pb-safe justify-between min-h-full">
        {/* Top bar */}
        <header className="flex items-center justify-between py-2">
          <button
            type="button"
            aria-label="Close now playing"
            onClick={onClose}
            className="w-11 h-11 flex items-center justify-center rounded-full hover:bg-white/10 active:scale-90 transition"
          >
            <ChevronDown className="w-7 h-7 text-white" />
          </button>

          <div className="text-center min-w-0 px-2">
            <p className="text-[11px] uppercase tracking-widest text-white/75 font-semibold">
              {isOfflineSource ? 'Playing Offline' : 'Playing from Spoty'}
            </p>
            <p className="text-xs font-bold text-white truncate">
              {currentTrack.genre || 'Music'}
            </p>
          </div>

          <button
            type="button"
            aria-label="Sleep timer"
            onClick={() => setSubPanel(subPanel === 'sleep' ? 'none' : 'sleep')}
            className={`w-11 h-11 flex items-center justify-center rounded-full hover:bg-white/10 transition ${
              sleepTimer ? 'text-[#1ed760]' : 'text-white'
            }`}
          >
            <Moon className="w-5 h-5" />
          </button>
        </header>

        {/* Album Art */}
        <div className="my-4 flex items-center justify-center">
          <div className="w-full max-w-[340px] aspect-square rounded-[8px] overflow-hidden shadow-[0_20px_60px_rgba(0,0,0,0.6)] bg-[#1f1f1f]">
            <img
              src={currentTrack.artwork || FALLBACK_ARTWORK}
              alt={currentTrack.title}
              className="w-full h-full object-cover"
            />
          </div>
        </div>

        {/* Track Title, Artist, Like & Download */}
        <div className="space-y-5 pb-4">
          <div className="flex items-center justify-between gap-3">
            <div className="min-w-0 flex-1">
              <h2 className="text-[22px] font-bold text-white truncate leading-tight">
                {currentTrack.title}
              </h2>
              <div className="flex items-center gap-1.5 mt-0.5">
                {isOfflineSource && <WifiOff className="w-3.5 h-3.5 text-[#1ed760] shrink-0" />}
                <p className="text-[15px] text-[#b3b3b3] truncate">{currentTrack.artist}</p>
              </div>
            </div>

            <div className="flex items-center gap-1 shrink-0">
              {downloaded ? (
                <button
                  type="button"
                  aria-label="Save MP3 to Files"
                  onClick={() => void exportDownload(currentTrack.id)}
                  title="Save MP3 to iPhone Files"
                  className="w-11 h-11 flex items-center justify-center rounded-full text-[#1ed760] hover:bg-white/10 active:scale-90 transition"
                >
                  <ArrowDownCircle className="w-6 h-6" />
                </button>
              ) : (
                <button
                  type="button"
                  aria-label="Download for offline"
                  onClick={() => void startDownload(currentTrack)}
                  className="w-11 h-11 flex items-center justify-center rounded-full text-white hover:bg-white/10 active:scale-90 transition"
                >
                  {progress !== undefined ? (
                    <span className="text-xs font-bold text-[#1ed760]">{progress}%</span>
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
                  className={`w-6 h-6 ${liked ? 'fill-[#1ed760] text-[#1ed760]' : 'text-white'}`}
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
              step={0.5}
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
            <div className="flex justify-between text-[11px] text-[#b3b3b3] mt-1 tabular-nums">
              <span>{formatDuration(currentTime)}</span>
              <span>{formatDuration(duration)}</span>
            </div>
          </div>

          {/* Primary Playback Controls */}
          <div className="flex items-center justify-between">
            <button
              type="button"
              aria-label="Toggle shuffle"
              onClick={toggleShuffle}
              className={`w-11 h-11 flex items-center justify-center rounded-full active:scale-90 transition ${
                shuffle ? 'text-[#1ed760]' : 'text-[#b3b3b3] hover:text-white'
              }`}
            >
              <Shuffle className="w-5 h-5" />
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
              className="w-16 h-16 rounded-full bg-white text-black flex items-center justify-center shadow-xl active:scale-95 transition"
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
              className={`w-11 h-11 flex items-center justify-center rounded-full active:scale-90 transition ${
                repeat !== 'off' ? 'text-[#1ed760]' : 'text-[#b3b3b3] hover:text-white'
              }`}
            >
              {repeat === 'one' ? <Repeat1 className="w-5 h-5" /> : <Repeat className="w-5 h-5" />}
            </button>
          </div>

          {/* Bottom Utility Bar */}
          <div className="flex items-center justify-between pt-2">
            <button
              type="button"
              aria-label="Playback speed"
              onClick={() => setSubPanel(subPanel === 'speed' ? 'none' : 'speed')}
              className="flex items-center gap-1.5 text-xs font-semibold text-[#b3b3b3] hover:text-white px-2.5 py-2 rounded-full bg-white/5"
            >
              <Gauge className="w-4 h-4" />
              <span>{playbackRate}x</span>
            </button>

            {downloaded && (
              <button
                type="button"
                onClick={() => void exportDownload(currentTrack.id)}
                className="flex items-center gap-1.5 text-xs font-semibold text-[#1ed760] px-3 py-2 rounded-full bg-[#1ed760]/10"
              >
                <Share className="w-3.5 h-3.5" />
                <span>Save MP3</span>
              </button>
            )}

            <button
              type="button"
              aria-label="Open queue"
              onClick={() => setSubPanel(subPanel === 'queue' ? 'none' : 'queue')}
              className={`flex items-center gap-1.5 text-xs font-semibold px-2.5 py-2 rounded-full bg-white/5 ${
                subPanel === 'queue' ? 'text-[#1ed760]' : 'text-[#b3b3b3] hover:text-white'
              }`}
            >
              <ListMusic className="w-4 h-4" />
              <span>Queue ({queue.length})</span>
            </button>
          </div>
        </div>
      </div>

      {/* Sub-panels: Queue / Sleep Timer / Speed */}
      {subPanel !== 'none' && (
        <div
          className="fixed inset-0 z-[60] bg-black/75 flex items-end justify-center"
          onClick={() => setSubPanel('none')}
        >
          <div
            className="w-full max-w-lg bg-[#1f1f1f] rounded-t-2xl p-5 pb-safe max-h-[70dvh] flex flex-col border-t border-white/10"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between pb-3 border-b border-white/10">
              <h3 className="text-base font-bold text-white">
                {subPanel === 'queue'
                  ? 'Up Next'
                  : subPanel === 'sleep'
                    ? 'Sleep Timer'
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
                  <div
                    key={`${t.id}-${idx}`}
                    className="flex items-center gap-3 py-2.5"
                  >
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
                    className={`w-full text-left px-3 py-3 rounded-lg flex items-center justify-between ${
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
                    className={`py-3 rounded-lg text-sm font-bold ${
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
