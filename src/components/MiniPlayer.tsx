import { useEffect, useState } from 'react';
import { Heart, Pause, Play, SkipForward, Volume2, WifiOff } from 'lucide-react';
import { usePlayer } from '../context/PlayerContext';
import { useLibrary } from '../context/LibraryContext';
import { extractDominantColor } from '../utils/colorExtract';
import { FALLBACK_ARTWORK } from '../services/audiusApi';

interface MiniPlayerProps {
  onOpenNowPlaying: () => void;
}

export function MiniPlayer({ onOpenNowPlaying }: MiniPlayerProps) {
  const {
    currentTrack,
    isPlaying,
    isOfflineSource,
    currentTime,
    duration,
    volume,
    togglePlay,
    next,
    setVolume,
  } = usePlayer();
  const { isLiked, toggleLike } = useLibrary();
  const [tint, setTint] = useState('#282828');

  useEffect(() => {
    if (!currentTrack?.artwork) {
      setTint('#282828');
      return;
    }
    let alive = true;
    void extractDominantColor(currentTrack.artwork).then((hex) => {
      if (alive) setTint(hex);
    });
    return () => {
      alive = false;
    };
  }, [currentTrack?.artwork]);

  if (!currentTrack) return null;

  const progressPct = duration > 0 ? Math.min(100, (currentTime / duration) * 100) : 0;
  const liked = isLiked(currentTrack.id);

  return (
    <div className="px-2 md:px-0">
      <div
        role="button"
        tabIndex={0}
        onClick={onOpenNowPlaying}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') onOpenNowPlaying();
        }}
        style={{
          background: `linear-gradient(90deg, ${tint} 0%, #1f1f1f 100%)`,
        }}
        className="relative overflow-hidden rounded-[8px] md:rounded-none md:border-t md:border-white/10 shadow-2xl px-3 py-2 flex items-center gap-3 cursor-pointer select-none"
      >
        <img
          src={currentTrack.artwork || FALLBACK_ARTWORK}
          alt={currentTrack.title}
          className="w-11 h-11 rounded-[6px] object-cover shrink-0 shadow"
        />

        <div className="min-w-0 flex-1">
          <p className="text-[14px] font-semibold text-white truncate leading-tight">
            {currentTrack.title}
          </p>
          <div className="flex items-center gap-1.5 mt-0.5">
            {isOfflineSource && <WifiOff className="w-3 h-3 text-[#1ed760] shrink-0" />}
            <p className="text-[12px] text-[#d6d6d6] truncate">{currentTrack.artist}</p>
          </div>
        </div>

        <div
          className="flex items-center gap-1 shrink-0"
          onClick={(e) => e.stopPropagation()}
        >
          <div className="hidden md:flex items-center gap-2 mr-3">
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
                  '--range-fill': '#1ed760',
                } as React.CSSProperties
              }
              className="spoty-range w-24"
            />
          </div>

          <button
            type="button"
            aria-label={liked ? 'Unlike song' : 'Like song'}
            onClick={() => toggleLike(currentTrack)}
            className="w-10 h-10 flex items-center justify-center rounded-full active:scale-90 transition"
          >
            <Heart
              className={`w-5 h-5 ${liked ? 'fill-[#1ed760] text-[#1ed760]' : 'text-white'}`}
            />
          </button>

          <button
            type="button"
            aria-label={isPlaying ? 'Pause' : 'Play'}
            onClick={() => void togglePlay()}
            className="w-10 h-10 flex items-center justify-center rounded-full text-white active:scale-90 transition"
          >
            {isPlaying ? (
              <Pause className="w-6 h-6 fill-white" />
            ) : (
              <Play className="w-6 h-6 fill-white ml-0.5" />
            )}
          </button>

          <button
            type="button"
            aria-label="Next track"
            onClick={() => void next()}
            className="hidden sm:flex w-10 h-10 items-center justify-center rounded-full text-white active:scale-90 transition"
          >
            <SkipForward className="w-5 h-5 fill-white" />
          </button>
        </div>

        {/* Thin Spotify bottom progress bar */}
        <div className="absolute bottom-0 left-2 right-2 md:left-0 md:right-0 h-[2px] bg-white/20 rounded-full overflow-hidden">
          <div
            className="h-full bg-white transition-[width] duration-200"
            style={{ width: `${progressPct}%` }}
          />
        </div>
      </div>
    </div>
  );
}
