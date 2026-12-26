import type { Track } from '../types/music';

export interface MediaSessionHandlers {
  onPlay: () => void;
  onPause: () => void;
  onNext: () => void;
  onPrev: () => void;
  onSeekTo: (time: number) => void;
}

export function syncMediaSession(
  track: Track | null,
  isPlaying: boolean,
  handlers: MediaSessionHandlers
): void {
  if (typeof navigator === 'undefined' || !('mediaSession' in navigator)) return;
  const ms = navigator.mediaSession;

  if (track && typeof MediaMetadata !== 'undefined') {
    ms.metadata = new MediaMetadata({
      title: track.title,
      artist: track.artist,
      album: track.genre || 'Spoty',
      artwork: track.artwork
        ? [
            { src: track.artwork, sizes: '192x192', type: 'image/jpeg' },
            { src: track.artwork, sizes: '512x512', type: 'image/jpeg' },
          ]
        : [],
    });
  }

  ms.playbackState = track ? (isPlaying ? 'playing' : 'paused') : 'none';

  const safeSet = (action: MediaSessionAction, fn: MediaSessionActionHandler | null) => {
    try {
      ms.setActionHandler(action, fn);
    } catch {
      // Unsupported action in some browsers
    }
  };

  safeSet('play', () => handlers.onPlay());
  safeSet('pause', () => handlers.onPause());
  safeSet('nexttrack', () => handlers.onNext());
  safeSet('previoustrack', () => handlers.onPrev());
  safeSet('seekto', (details) => {
    if (typeof details.seekTime === 'number') {
      handlers.onSeekTo(details.seekTime);
    }
  });
}

export function updateMediaPositionState(
  duration: number,
  position: number,
  playbackRate: number
): void {
  if (
    typeof navigator === 'undefined' ||
    !('mediaSession' in navigator) ||
    typeof navigator.mediaSession.setPositionState !== 'function'
  ) {
    return;
  }
  if (!Number.isFinite(duration) || duration <= 0) return;
  try {
    navigator.mediaSession.setPositionState({
      duration,
      position: Math.max(0, Math.min(position, duration)),
      playbackRate: playbackRate || 1,
    });
  } catch {
    // Ignore transient range errors
  }
}
