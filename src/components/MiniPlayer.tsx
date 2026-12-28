import { useEffect, useState } from 'react';
import { Heart, Pause, Play, SkipBack, SkipForward, Volume2, WifiOff } from 'lucide-react';
import { usePlayer } from '../context/PlayerContext';
import { useLibrary } from '../context/LibraryContext';
import { extractDominantColor } from '../utils/colorExtract';
import { FALLBACK_ARTWORK } from '../services/audiusApi';
import { createRadioLogoSvg } from '../services/radioApi';

interface MiniPlayerProps {
  onOpenNowPlaying: () => void;
}

export function MiniPlayer({ onOpenNowPlaying }: MiniPlayerProps) {
  const {
    currentTrack,
    isPlaying,
    isLoading,
    isOfflineSource,
    currentTime,
    duration,
    volume,
    togglePlay,
    next,
    prev,
    setVolume,
  } = usePlayer();
  const { isLiked, toggleLike } = useLibrary();
  const [tint, setTint] = useState('#242424');

  useEffect(() => {
    if (!currentTrack?.artwork) {
      setTint('#242424');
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
    <div className="px-2 md:px-0 animate-view-in">
      <div
        role="button"
        tabIndex={0}
        onClick={onOpenNowPlaying}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') onOpenNowPlaying();
        }}
        style={{
          background: `linear-gradient(105deg, ${tint} 0%, #1c1c1c 85%)`,
        }}
        className="relative overflow-hidden rounded-[8px] md:rounded-none ring-1 ring-white/10 md:ring-0 md:border-t md:border-white/10 shadow-[0_12px_32px_rgba(0,0,0,0.65)] px-3 py-2 flex items-center gap-3 cursor-pointer select-none transition-all duration-300 active:scale-[0.99]"
      >
        <div className="relative w-11 h-11 rounded-[5px] overflow-hidden shrink-0 shadow-md bg-[#282828]">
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

        <div className="min-w-0 flex-1">
          <p className="text-[13.5px] font-semibold text-white truncate leading-tight tracking-tight">
            {currentTrack.title}
          </p>
          <div className="flex items-center gap-1.5 mt-0.5">
            {isOfflineSource && <WifiOff className="w-3 h-3 text-[#1ed760] shrink-0" />}
            <p className="text-[12px] text-white/75 truncate">{currentTrack.artist}</p>
          </div>
        </div>

        <div
          className="flex items-center gap-0.5 shrink-0"
          onClick={(e) => e.stopPropagation()}
        >
          <div className="hidden md:flex items-center gap-2 mr-4">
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
              className={`w-5 h-5 transition-transform ${
                liked ? 'fill-[#1ed760] text-[#1ed760] animate-heart-pop' : 'text-white/85 hover:text-white'
              }`}
            />
          </button>

          <button
            type="button"
            aria-label="Previous track"
            onClick={() => void prev()}
            className="hidden sm:flex w-9 h-9 items-center justify-center rounded-full text-white/85 hover:text-white active:scale-90 transition"
          >
            <SkipBack className="w-4 h-4 fill-current" />
          </button>

          <button
            type="button"
            aria-label={isPlaying ? 'Pause' : 'Play'}
            onClick={() => void togglePlay()}
            className="w-10 h-10 flex items-center justify-center rounded-full text-white active:scale-90 transition"
          >
            {isLoading ? (
              <span className="w-5 h-5 border-2 border-white/30 border-t-white rounded-full animate-spin" />
            ) : isPlaying ? (
              <Pause className="w-6 h-6 fill-white" />
            ) : (
              <Play className="w-6 h-6 fill-white ml-0.5" />
            )}
          </button>

          <button
            type="button"
            aria-label="Next track"
            onClick={() => void next()}
            className="hidden sm:flex w-9 h-9 items-center justify-center rounded-full text-white/85 hover:text-white active:scale-90 transition"
          >
            <SkipForward className="w-4 h-4 fill-current" />
          </button>
        </div>

        {/* Smooth Spotify bottom progress line */}
        <div className="absolute bottom-0 left-2.5 right-2.5 md:left-0 md:right-0 h-[2.5px] bg-white/15 rounded-full overflow-hidden">
          <div
            className="h-full bg-white rounded-full transition-[width] duration-200 ease-linear"
            style={{ width: `${progressPct}%` }}
          />
        </div>
      </div>
    </div>
  );
}
