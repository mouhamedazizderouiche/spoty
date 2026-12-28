import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from 'react';
import type { RepeatMode, SleepTimerOption, Track } from '../types/music';
import { getStreamUrl, searchCatalog as searchAudiusCatalog } from '../services/audiusApi';
import { resolveArchiveStreamUrl } from '../services/archiveApi';
import { getDownload } from '../services/offlineDb';
import { syncMediaSession, updateMediaPositionState } from '../services/mediaSession';
import {
  loadYouTubeIframeApi,
  markYouTubeVideoBlocked,
  searchYouTubeFallbackVideoIds,
  searchYouTubeVideoIds,
  type YTPlayerInstance,
} from '../services/youtubeApi';

interface NativeYouTubeBridge {
  postMessage: (msg: Record<string, unknown>) => void;
}

function getNativeYouTubeBridge(): NativeYouTubeBridge | null {
  if (typeof window === 'undefined') return null;
  const w = window as unknown as {
    webkit?: { messageHandlers?: { spotyYouTube?: NativeYouTubeBridge } };
  };
  return w.webkit?.messageHandlers?.spotyYouTube ?? null;
}

interface PlayerContextValue {
  currentTrack: Track | null;
  isPlaying: boolean;
  isLoading: boolean;
  isOfflineSource: boolean;
  isYouTubePlayback: boolean;
  activeYouTubeId: string | null;
  currentTime: number;
  duration: number;
  volume: number;
  shuffle: boolean;
  repeat: RepeatMode;
  playbackRate: number;
  sleepTimer: SleepTimerOption;
  queue: Track[];
  queueIndex: number;
  error: string | null;
  playTrack: (track: Track, list?: Track[]) => Promise<void>;
  togglePlay: () => Promise<void>;
  next: () => Promise<void>;
  prev: () => Promise<void>;
  seek: (time: number) => void;
  setVolume: (v: number) => void;
  toggleShuffle: () => void;
  cycleRepeat: () => void;
  addToQueue: (track: Track) => void;
  removeFromQueue: (index: number) => void;
  clearQueue: () => void;
  setPlaybackRate: (rate: number) => void;
  setSleepTimer: (opt: SleepTimerOption) => void;
  mountYouTubeContainer: (el: HTMLDivElement | null) => void;
  setYouTubeOverlayObscured: (obscured: boolean) => void;
}

const PlayerContext = createContext<PlayerContextValue | null>(null);

interface PlayerProviderProps {
  children: React.ReactNode;
  offlineMode?: boolean;
  youtubeApiKey?: string;
  userCountry?: string;
  onTrackPlayed?: (track: Track) => void;
  onPlayerError?: (msg: string) => void;
}

export function PlayerProvider({
  children,
  offlineMode = false,
  youtubeApiKey = '',
  userCountry = 'TN',
  onTrackPlayed,
  onPlayerError,
}: PlayerProviderProps) {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  if (!audioRef.current && typeof Audio !== 'undefined') {
    audioRef.current = new Audio();
    audioRef.current.preload = 'metadata';
  }

  const objectUrlRef = useRef<string | null>(null);
  const loadSeqRef = useRef(0);
  const sleepTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const ytPlayerRef = useRef<YTPlayerInstance | null>(null);
  const ytReadyRef = useRef(false);
  const ytPendingVideoRef = useRef<string | null>(null);
  const ytContainerRef = useRef<HTMLDivElement | null>(null);
  const ytTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const ytCandidatesRef = useRef<string[]>([]);
  const ytCandidateIdxRef = useRef(0);
  const ytFailedIdsRef = useRef<Set<string>>(new Set());
  const ytTriedFallbackRef = useRef(false);
  const ytCurrentTrackRef = useRef<Track | null>(null);
  const ytObscuredCountRef = useRef(0);
  const [ytObscured, setYtObscured] = useState(false);
  const youtubeApiKeyRef = useRef(youtubeApiKey);
  youtubeApiKeyRef.current = youtubeApiKey;
  const userCountryRef = useRef(userCountry);
  userCountryRef.current = userCountry;
  const volumeRef = useRef(1);
  const playbackRateRef = useRef(1);

  const [currentTrack, setCurrentTrack] = useState<Track | null>(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [isOfflineSource, setIsOfflineSource] = useState(false);
  const [activeYouTubeId, setActiveYouTubeId] = useState<string | null>(null);
  const isYouTubePlayback = activeYouTubeId !== null;
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [volume, setVolumeState] = useState(1);
  volumeRef.current = volume;
  const [shuffle, setShuffle] = useState(false);
  const [repeat, setRepeat] = useState<RepeatMode>('off');
  const [playbackRate, setPlaybackRateState] = useState(1);
  playbackRateRef.current = playbackRate;
  const [sleepTimer, setSleepTimerState] = useState<SleepTimerOption>(null);
  const [queue, setQueue] = useState<Track[]>([]);
  const [queueIndex, setQueueIndex] = useState(-1);
  const [error, setError] = useState<string | null>(null);

  const queueRef = useRef(queue);
  queueRef.current = queue;
  const queueIndexRef = useRef(queueIndex);
  queueIndexRef.current = queueIndex;
  const shuffleRef = useRef(shuffle);
  shuffleRef.current = shuffle;
  const repeatRef = useRef(repeat);
  repeatRef.current = repeat;
  const sleepTimerRef = useRef(sleepTimer);
  sleepTimerRef.current = sleepTimer;
  const offlineModeRef = useRef(offlineMode);
  offlineModeRef.current = offlineMode;

  const revokeCurrentObjectUrl = useCallback(() => {
    if (objectUrlRef.current) {
      URL.revokeObjectURL(objectUrlRef.current);
      objectUrlRef.current = null;
    }
  }, []);

  const syncNativeYouTubeFrame = useCallback(
    (forceVisible?: boolean) => {
      const bridge = getNativeYouTubeBridge();
      if (!bridge) return;
      const shouldShow =
        typeof forceVisible === 'boolean'
          ? forceVisible
          : Boolean(ytPendingVideoRef.current) && ytObscuredCountRef.current <= 0;
      const container = ytContainerRef.current;
      if (!shouldShow || !container) {
        bridge.postMessage({ action: 'frame', visible: false, x: 0, y: 0, width: 0, height: 0 });
        return;
      }
      const rect = container.getBoundingClientRect();
      bridge.postMessage({
        action: 'frame',
        visible: rect.width >= 40 && rect.height >= 40,
        x: Math.round(rect.left),
        y: Math.round(rect.top),
        width: Math.round(rect.width),
        height: Math.round(rect.height),
      });
    },
    []
  );

  const setYouTubeOverlayObscured = useCallback(
    (obscured: boolean) => {
      ytObscuredCountRef.current = Math.max(0, ytObscuredCountRef.current + (obscured ? 1 : -1));
      const nowObscured = ytObscuredCountRef.current > 0;
      setYtObscured(nowObscured);
      if (nowObscured) {
        syncNativeYouTubeFrame(false);
      } else {
        setTimeout(() => syncNativeYouTubeFrame(), 60);
      }
    },
    [syncNativeYouTubeFrame]
  );

  const stopYouTube = useCallback(() => {
    if (ytTimerRef.current) {
      clearInterval(ytTimerRef.current);
      ytTimerRef.current = null;
    }
    ytPendingVideoRef.current = null;
    const bridge = getNativeYouTubeBridge();
    if (bridge) {
      bridge.postMessage({ action: 'stop' });
      bridge.postMessage({ action: 'frame', visible: false, x: 0, y: 0, width: 0, height: 0 });
    }
    try {
      ytPlayerRef.current?.stopVideo();
    } catch {
      // ignore
    }
    setActiveYouTubeId(null);
  }, []);

  const nextRef = useRef<() => Promise<void>>(async () => {});

  const handleYouTubeError = useCallback(
    (errorCode: number, loadCandidate: (vid: string) => void) => {
      const failedId = ytPendingVideoRef.current;
      if (failedId) {
        ytFailedIdsRef.current.add(failedId);
        markYouTubeVideoBlocked(failedId);
      }

      const nextIdx = ytCandidateIdxRef.current + 1;
      if (nextIdx < ytCandidatesRef.current.length) {
        ytCandidateIdxRef.current = nextIdx;
        const fallbackId = ytCandidatesRef.current[nextIdx];
        ytPendingVideoRef.current = fallbackId;
        setActiveYouTubeId(fallbackId);
        try {
          loadCandidate(fallbackId);
        } catch {
          // Will load on ready
        }
        return;
      }

      const trackForFallback = ytCurrentTrackRef.current;
      if (!ytTriedFallbackRef.current && trackForFallback && youtubeApiKeyRef.current) {
        ytTriedFallbackRef.current = true;
        setIsLoading(true);
        const seqAtError = loadSeqRef.current;
        void searchYouTubeFallbackVideoIds(
          trackForFallback.title,
          trackForFallback.artist,
          youtubeApiKeyRef.current,
          ytFailedIdsRef.current,
          userCountryRef.current,
          undefined,
          trackForFallback.duration
        ).then((fallbackRes) => {
          if (seqAtError !== loadSeqRef.current) return;
          if (fallbackRes.videoIds.length > 0) {
            ytCandidatesRef.current = fallbackRes.videoIds;
            ytCandidateIdxRef.current = 0;
            const firstAlt = fallbackRes.videoIds[0];
            ytPendingVideoRef.current = firstAlt;
            setActiveYouTubeId(firstAlt);
            try {
              loadCandidate(firstAlt);
            } catch {
              // Will load on ready
            }
            return;
          }
          // Pass 3 zero-Error-150 rescue: check Audius for an exact full-length audio match
          void searchAudiusCatalog(`${trackForFallback.artist} ${trackForFallback.title}`)
            .then(({ tracks: audiusHits }) => {
              if (seqAtError !== loadSeqRef.current) return;
              const reqTitle = trackForFallback.title.toLowerCase().trim();
              const reqArtist = trackForFallback.artist.toLowerCase().trim();
              const exactHit = audiusHits.find((t: Track) => {
                const tl = t.title.toLowerCase();
                const al = t.artist.toLowerCase();
                return (
                  (tl.includes(reqTitle) || reqTitle.includes(tl)) &&
                  (al.includes(reqArtist) || reqArtist.includes(al))
                );
              });
              const audio = audioRef.current;
              if (exactHit && audio) {
                stopYouTube();
                audio.preload = 'metadata';
                audio.src = exactHit.streamUrl || getStreamUrl(exactHit.id);
                audio.playbackRate = playbackRateRef.current;
                audio.volume = volumeRef.current;
                setCurrentTrack({ ...trackForFallback, streamUrl: audio.src, isPreview: false });
                setDuration(exactHit.duration || trackForFallback.duration || 0);
                void audio
                  .play()
                  .then(() => {
                    if (seqAtError !== loadSeqRef.current) return;
                    setIsPlaying(true);
                    setIsLoading(false);
                  })
                  .catch(() => {
                    if (seqAtError !== loadSeqRef.current) return;
                    setIsLoading(false);
                    setIsPlaying(false);
                  });
                return;
              }
              setIsLoading(false);
              setIsPlaying(false);
              const msg = `The record label blocked embedding for this song on YouTube (Error ${errorCode}). Try another song or install the iPhone app build.`;
              setError(msg);
              onPlayerError?.(msg);
            })
            .catch(() => {
              if (seqAtError !== loadSeqRef.current) return;
              setIsLoading(false);
              setIsPlaying(false);
              const msg = `The record label blocked embedding for this song on YouTube (Error ${errorCode}). Try another song or install the iPhone app build.`;
              setError(msg);
              onPlayerError?.(msg);
            });
        });
        return;
      }

      setIsLoading(false);
      setIsPlaying(false);
      const msg = `The record label blocked embedding for this song on YouTube (Error ${errorCode}). Try another song or install the iPhone app build.`;
      setError(msg);
      onPlayerError?.(msg);
    },
    [onPlayerError, stopYouTube]
  );

  const startYouTubeVideoRef = useRef<(videoId: string, forceRecreate?: boolean) => Promise<void>>(
    async () => {}
  );

  const startYouTubeVideo = useCallback(
    async (videoId: string, forceRecreate = false) => {
      ytPendingVideoRef.current = videoId;

      // Native iOS WKWebView path (uses official https://com.spoty.music baseURL Referer)
      const bridge = getNativeYouTubeBridge();
      if (bridge) {
        await new Promise((r) => setTimeout(r, 80));
        syncNativeYouTubeFrame();
        bridge.postMessage({
          action: 'load',
          videoId,
          forceRecreate,
          volume: Math.round(volumeRef.current * 100),
          rate: playbackRateRef.current,
        });
        setTimeout(() => syncNativeYouTubeFrame(), 180);
        return;
      }

      await loadYouTubeIframeApi();
      // Let React paint the docked video container with real dimensions before YT.Player mounts
      await new Promise((r) => setTimeout(r, 80));
      const container = ytContainerRef.current;
      if (!container) return;

      const win = window as unknown as {
        YT: {
          Player: new (
            el: HTMLElement,
            opts: Record<string, unknown>
          ) => YTPlayerInstance;
        };
      };

      if (
        !forceRecreate &&
        ytPlayerRef.current &&
        ytReadyRef.current &&
        typeof ytPlayerRef.current.loadVideoById === 'function' &&
        container.querySelector('iframe')
      ) {
        ytPlayerRef.current.loadVideoById(videoId);
        ytPlayerRef.current.setVolume(Math.round(volume * 100));
        ytPlayerRef.current.setPlaybackRate(playbackRate);
        ytPlayerRef.current.playVideo();
      } else {
        try {
          ytPlayerRef.current?.destroy();
        } catch {
          // ignore
        }
        ytPlayerRef.current = null;
        ytReadyRef.current = false;
        container.innerHTML = '';
        const host = document.createElement('div');
        host.style.width = '100%';
        host.style.height = '100%';
        container.appendChild(host);

        const isRawIp = /^https?:\/\/\d+\.\d+\.\d+\.\d+/.test(window.location.origin);
        ytPlayerRef.current = new win.YT.Player(host, {
          videoId,
          width: '100%',
          height: '100%',
          playerVars: {
            autoplay: 1,
            playsinline: 1,
            rel: 0,
            modestbranding: 1,
            enablejsapi: 1,
            widget_referrer: window.location.href,
            ...(isRawIp ? {} : { origin: window.location.origin }),
          },
          events: {
            onReady: (ev: { target: YTPlayerInstance }) => {
              ytReadyRef.current = true;
              try {
                const iframe = ev.target.getIframe?.() || container.querySelector('iframe');
                if (iframe) {
                  iframe.setAttribute('referrerpolicy', 'strict-origin-when-cross-origin');
                  iframe.setAttribute('allow', 'autoplay; encrypted-media; picture-in-picture');
                }
              } catch {
                // ignore
              }
              ev.target.setVolume(Math.round(volume * 100));
              ev.target.setPlaybackRate(playbackRate);
              const latest = ytPendingVideoRef.current;
              if (latest && latest !== videoId) {
                ev.target.loadVideoById(latest);
              }
              ev.target.playVideo();
            },
            onStateChange: (ev: { data: number; target: YTPlayerInstance }) => {
              if (ev.data === 1) {
                setIsPlaying(true);
                setIsLoading(false);
                const d = ev.target.getDuration();
                if (d > 0) setDuration(d);
                const playingId = ytPendingVideoRef.current;
                if (playingId) {
                  setActiveYouTubeId(playingId);
                  setCurrentTrack((prev) =>
                    prev ? { ...prev, youtubeVideoId: playingId, isPreview: false } : prev
                  );
                }
              } else if (ev.data === 2) {
                setIsPlaying(false);
              } else if (ev.data === 3) {
                setIsLoading(true);
              } else if (ev.data === 0) {
                if (sleepTimerRef.current === 'end') {
                  setSleepTimerState(null);
                  setIsPlaying(false);
                } else {
                  void nextRef.current();
                }
              }
            },
            onError: (ev: { data: number; target: YTPlayerInstance }) => {
              // Always destroy & recreate a fresh YT.Player on Error 150 so a stale errored session never sticks
              handleYouTubeError(ev.data, (nextVid) => {
                void startYouTubeVideoRef.current(nextVid, true);
              });
            },
          },
        });
      }

      if (ytTimerRef.current) clearInterval(ytTimerRef.current);
      ytTimerRef.current = setInterval(() => {
        const p = ytPlayerRef.current;
        if (!p || !ytReadyRef.current) return;
        try {
          const t = p.getCurrentTime();
          const d = p.getDuration();
          if (Number.isFinite(t)) setCurrentTime(t);
          if (Number.isFinite(d) && d > 0) setDuration(d);
        } catch {
          // ignore
        }
      }, 300);
    },
    [handleYouTubeError, playbackRate, syncNativeYouTubeFrame, volume]
  );
  startYouTubeVideoRef.current = startYouTubeVideo;

  // Listen to native iOS WKWebView YouTube player events & keep its overlay frame synced
  useEffect(() => {
    const bridge = getNativeYouTubeBridge();
    if (!bridge) return;

    const onNativeEvent = (event: Event) => {
      const detail = (event as CustomEvent<Record<string, unknown>>).detail;
      if (!detail || typeof detail.type !== 'string') return;
      if (detail.type === 'ready') {
        ytReadyRef.current = true;
      } else if (detail.type === 'stateChange') {
        const state = Number(detail.state);
        const dur = Number(detail.duration);
        if (state === 1) {
          setIsPlaying(true);
          setIsLoading(false);
          if (Number.isFinite(dur) && dur > 0) setDuration(dur);
          const playingId = ytPendingVideoRef.current;
          if (playingId) {
            setActiveYouTubeId(playingId);
            setCurrentTrack((prev) =>
              prev ? { ...prev, youtubeVideoId: playingId, isPreview: false } : prev
            );
          }
        } else if (state === 2) {
          setIsPlaying(false);
        } else if (state === 3) {
          setIsLoading(true);
        } else if (state === 0) {
          if (sleepTimerRef.current === 'end') {
            setSleepTimerState(null);
            setIsPlaying(false);
          } else {
            void nextRef.current();
          }
        }
      } else if (detail.type === 'time') {
        const t = Number(detail.currentTime);
        const d = Number(detail.duration);
        if (Number.isFinite(t)) setCurrentTime(t);
        if (Number.isFinite(d) && d > 0) setDuration(d);
      } else if (detail.type === 'error') {
        const code = Number(detail.code) || 150;
        handleYouTubeError(code, (nextVid) => {
          bridge.postMessage({
            action: 'load',
            videoId: nextVid,
            forceRecreate: true,
            volume: Math.round(volumeRef.current * 100),
            rate: playbackRateRef.current,
          });
        });
      }
    };

    window.addEventListener('spoty-yt-event', onNativeEvent);
    return () => window.removeEventListener('spoty-yt-event', onNativeEvent);
  }, [handleYouTubeError]);

  useEffect(() => {
    if (!getNativeYouTubeBridge()) return;
    if (!activeYouTubeId || ytObscured) {
      syncNativeYouTubeFrame(false);
      return;
    }
    const update = () => syncNativeYouTubeFrame(true);
    update();
    const t1 = setTimeout(update, 100);
    const t2 = setTimeout(update, 320);
    window.addEventListener('resize', update);
    const ro =
      typeof ResizeObserver !== 'undefined' && ytContainerRef.current
        ? new ResizeObserver(update)
        : null;
    if (ro && ytContainerRef.current) ro.observe(ytContainerRef.current);
    return () => {
      clearTimeout(t1);
      clearTimeout(t2);
      window.removeEventListener('resize', update);
      ro?.disconnect();
    };
  }, [activeYouTubeId, syncNativeYouTubeFrame, ytObscured]);

  const mountYouTubeContainer = useCallback((el: HTMLDivElement | null) => {
    if (el !== ytContainerRef.current) {
      ytContainerRef.current = el;
      if (!el || !el.querySelector('iframe')) {
        ytPlayerRef.current = null;
        ytReadyRef.current = false;
      }
    }
  }, []);

  const loadAndPlay = useCallback(
    async (track: Track) => {
      const audio = audioRef.current;
      if (!audio) return;

      const seq = ++loadSeqRef.current;
      setError(null);
      setIsLoading(true);

      const requiresYouTube =
        track.source === 'deezer' ||
        track.source === 'itunes' ||
        track.source === 'youtube' ||
        Boolean(track.isPreview);

      let downloaded;
      if (!track.isLive && track.source !== 'radio' && !requiresYouTube) {
        try {
          downloaded = await getDownload(track.id);
        } catch {
          downloaded = undefined;
        }
      }

      if (seq !== loadSeqRef.current) return;

      // Never play 30-second previews: Deezer/iTunes tracks ALWAYS play exclusively via YouTube Full-Song Mode
      if (requiresYouTube) {
        if (offlineModeRef.current) {
          stopYouTube();
          setIsLoading(false);
          setIsPlaying(false);
          setError('Turn off Offline Mode to stream full songs via YouTube.');
          return;
        }
        if (!youtubeApiKeyRef.current) {
          stopYouTube();
          setIsLoading(false);
          setIsPlaying(false);
          const msg =
            'Add your free YouTube API key in the top bar to play full-length tracks (30s previews are disabled).';
          setError(msg);
          onPlayerError?.(msg);
          return;
        }
        // For direct YouTube podcast/storytelling episodes, play the exact verified videoId directly;
        // for music catalog tracks (Deezer/iTunes), resolve fresh through searchYouTubeVideoIds (>70K views / >100K subs)
        const searchRes =
          track.source === 'youtube' && track.youtubeVideoId
            ? { videoIds: [track.youtubeVideoId] }
            : await searchYouTubeVideoIds(
                track.title,
                track.artist,
                youtubeApiKeyRef.current,
                undefined,
                userCountryRef.current,
                track.duration
              );
        if (seq !== loadSeqRef.current) return;
        if (searchRes.videoIds.length === 0) {
          stopYouTube();
          setIsLoading(false);
          setIsPlaying(false);
          const msg =
            searchRes.error ||
            'No embeddable full-length YouTube stream was found for this song.';
          setError(msg);
          onPlayerError?.(msg);
          return;
        }
        const vid = searchRes.videoIds[0];
        ytCurrentTrackRef.current = track;
        ytTriedFallbackRef.current = false;
        ytCandidatesRef.current = searchRes.videoIds;
        ytCandidateIdxRef.current = 0;
        audio.pause();
        revokeCurrentObjectUrl();
        setIsOfflineSource(false);
        setActiveYouTubeId(vid);
        setCurrentTrack({ ...track, youtubeVideoId: undefined, isPreview: false });
        setCurrentTime(0);
        setDuration(track.duration || 0);
        try {
          await startYouTubeVideo(vid);
          onTrackPlayed?.({ ...track, isPreview: false });
          return;
        } catch {
          stopYouTube();
          setIsLoading(false);
          setIsPlaying(false);
          const msg = 'Unable to start YouTube player. Please check your browser shields/extensions.';
          setError(msg);
          onPlayerError?.(msg);
          return;
        }
      }

      stopYouTube();
      revokeCurrentObjectUrl();

      if (downloaded?.audioBlob) {
        const blobUrl = URL.createObjectURL(downloaded.audioBlob);
        objectUrlRef.current = blobUrl;
        audio.preload = 'metadata';
        audio.src = blobUrl;
        setIsOfflineSource(true);
      } else {
        if (offlineModeRef.current || track.source === 'local') {
          setIsLoading(false);
          setIsPlaying(false);
          setError(
            'This track is not downloaded. Turn off Offline Mode or download it first to listen offline.'
          );
          return;
        }
        let resolvedUrl = track.streamUrl;
        let resolvedDuration = track.duration || 0;
        if (!resolvedUrl && track.source === 'archive' && track.archiveId) {
          try {
            const meta = await resolveArchiveStreamUrl(track.archiveId);
            if (seq !== loadSeqRef.current) return;
            resolvedUrl = meta.url;
            if (meta.duration > 0) resolvedDuration = meta.duration;
          } catch {
            if (seq !== loadSeqRef.current) return;
            setIsLoading(false);
            setIsPlaying(false);
            setError('Could not load audio stream from Internet Archive.');
            return;
          }
        }
        audio.preload = track.isLive ? 'auto' : 'metadata';
        audio.src = resolvedUrl || getStreamUrl(track.id);
        setDuration(resolvedDuration);
        setIsOfflineSource(false);
      }

      audio.playbackRate = playbackRate;
      audio.volume = volume;
      setCurrentTrack(track);
      setCurrentTime(0);
      if (downloaded?.audioBlob) {
        setDuration(track.duration || 0);
      }

      try {
        await audio.play();
        if (seq !== loadSeqRef.current) return;
        setIsPlaying(true);
        setIsLoading(false);
        onTrackPlayed?.(track);
      } catch {
        if (seq !== loadSeqRef.current) return;
        setIsPlaying(false);
        setIsLoading(false);
        setError('Unable to start playback for this track.');
      }
    },
    [onTrackPlayed, playbackRate, revokeCurrentObjectUrl, volume]
  );

  const playTrack = useCallback(
    async (track: Track, list?: Track[]) => {
      if (list && list.length > 0) {
        setQueue(list);
        const idx = list.findIndex((t) => t.id === track.id);
        setQueueIndex(idx >= 0 ? idx : 0);
      } else {
        setQueue([track]);
        setQueueIndex(0);
      }
      await loadAndPlay(track);
    },
    [loadAndPlay]
  );

  const togglePlay = useCallback(async () => {
    if (!currentTrack) return;
    if (activeYouTubeId) {
      const bridge = getNativeYouTubeBridge();
      if (bridge) {
        bridge.postMessage({ action: isPlaying ? 'pause' : 'play' });
        setIsPlaying(!isPlaying);
        return;
      }
      if (ytPlayerRef.current) {
        if (isPlaying) {
          ytPlayerRef.current.pauseVideo();
          setIsPlaying(false);
        } else {
          ytPlayerRef.current.playVideo();
          setIsPlaying(true);
        }
        return;
      }
    }
    const audio = audioRef.current;
    if (!audio) return;
    if (isPlaying) {
      audio.pause();
      setIsPlaying(false);
    } else {
      try {
        await audio.play();
        setIsPlaying(true);
        setError(null);
      } catch {
        setError('Playback could not resume.');
      }
    }
  }, [activeYouTubeId, currentTrack, isPlaying]);

  const next = useCallback(async () => {
    const list = queueRef.current;
    if (list.length === 0) return;

    if (repeatRef.current === 'one') {
      if (ytPendingVideoRef.current) {
        const bridge = getNativeYouTubeBridge();
        if (bridge) {
          bridge.postMessage({ action: 'seek', seconds: 0 });
          bridge.postMessage({ action: 'play' });
        } else {
          ytPlayerRef.current?.seekTo(0, true);
          ytPlayerRef.current?.playVideo();
        }
        setCurrentTime(0);
        setIsPlaying(true);
        return;
      }
      if (audioRef.current) {
        audioRef.current.currentTime = 0;
        await audioRef.current.play().catch(() => {});
        setIsPlaying(true);
        return;
      }
    }

    let nextIdx: number;
    if (shuffleRef.current && list.length > 1) {
      do {
        nextIdx = Math.floor(Math.random() * list.length);
      } while (nextIdx === queueIndexRef.current);
    } else {
      nextIdx = queueIndexRef.current + 1;
      if (nextIdx >= list.length) {
        if (repeatRef.current === 'all') {
          nextIdx = 0;
        } else {
          audioRef.current?.pause();
          setIsPlaying(false);
          return;
        }
      }
    }

    setQueueIndex(nextIdx);
    await loadAndPlay(list[nextIdx]);
  }, [loadAndPlay]);
  nextRef.current = next;

  const prev = useCallback(async () => {
    const audio = audioRef.current;
    const list = queueRef.current;
    if (!audio || list.length === 0) return;

    if (audio.currentTime > 3) {
      audio.currentTime = 0;
      setCurrentTime(0);
      return;
    }

    const prevIdx = queueIndexRef.current > 0 ? queueIndexRef.current - 1 : list.length - 1;
    setQueueIndex(prevIdx);
    await loadAndPlay(list[prevIdx]);
  }, [loadAndPlay]);

  const seek = useCallback((time: number) => {
    if (activeYouTubeId) {
      const target = Math.max(0, time);
      const bridge = getNativeYouTubeBridge();
      if (bridge) {
        bridge.postMessage({ action: 'seek', seconds: target });
        setCurrentTime(target);
        return;
      }
      if (ytPlayerRef.current) {
        ytPlayerRef.current.seekTo(target, true);
        setCurrentTime(target);
        return;
      }
    }
    const audio = audioRef.current;
    if (!audio) return;
    const clamped = Math.max(0, Math.min(time, Number.isFinite(audio.duration) ? audio.duration : time));
    audio.currentTime = clamped;
    setCurrentTime(clamped);
  }, [activeYouTubeId]);

  const setVolume = useCallback((v: number) => {
    const clamped = Math.max(0, Math.min(1, v));
    setVolumeState(clamped);
    if (audioRef.current) {
      audioRef.current.volume = clamped;
    }
    const bridge = getNativeYouTubeBridge();
    if (bridge) {
      bridge.postMessage({ action: 'volume', volume: Math.round(clamped * 100) });
    }
    if (ytPlayerRef.current) {
      try {
        ytPlayerRef.current.setVolume(Math.round(clamped * 100));
      } catch {
        // ignore
      }
    }
  }, []);

  const toggleShuffle = useCallback(() => setShuffle((s) => !s), []);

  const cycleRepeat = useCallback(() => {
    setRepeat((r) => (r === 'off' ? 'all' : r === 'all' ? 'one' : 'off'));
  }, []);

  const addToQueue = useCallback((track: Track) => {
    setQueue((prevList) => {
      if (prevList.length === 0) {
        setQueueIndex(0);
        return [track];
      }
      const insertAt = Math.min(prevList.length, queueIndexRef.current + 1);
      return [...prevList.slice(0, insertAt), track, ...prevList.slice(insertAt)];
    });
  }, []);

  const removeFromQueue = useCallback((index: number) => {
    setQueue((prevList) => prevList.filter((_, i) => i !== index));
    setQueueIndex((curr) => (index < curr ? curr - 1 : curr));
  }, []);

  const clearQueue = useCallback(() => {
    if (!currentTrack) {
      setQueue([]);
      setQueueIndex(-1);
    } else {
      setQueue([currentTrack]);
      setQueueIndex(0);
    }
  }, [currentTrack]);

  const setPlaybackRate = useCallback((rate: number) => {
    setPlaybackRateState(rate);
    if (audioRef.current) {
      audioRef.current.playbackRate = rate;
    }
    const bridge = getNativeYouTubeBridge();
    if (bridge) {
      bridge.postMessage({ action: 'rate', rate });
    }
    if (ytPlayerRef.current) {
      try {
        ytPlayerRef.current.setPlaybackRate(rate);
      } catch {
        // ignore
      }
    }
  }, []);

  const setSleepTimer = useCallback((opt: SleepTimerOption) => {
    if (sleepTimeoutRef.current) {
      clearTimeout(sleepTimeoutRef.current);
      sleepTimeoutRef.current = null;
    }
    setSleepTimerState(opt);
    if (typeof opt === 'number') {
      sleepTimeoutRef.current = setTimeout(() => {
        audioRef.current?.pause();
        getNativeYouTubeBridge()?.postMessage({ action: 'pause' });
        try {
          ytPlayerRef.current?.pauseVideo();
        } catch {
          // ignore
        }
        setIsPlaying(false);
        setSleepTimerState(null);
      }, opt * 60 * 1000);
    }
  }, []);

  useEffect(() => {
    const audio = audioRef.current;
    if (!audio) return;

    const onTimeUpdate = () => {
      setCurrentTime(audio.currentTime || 0);
      updateMediaPositionState(audio.duration || duration, audio.currentTime || 0, audio.playbackRate);
    };
    const onLoadedMetadata = () => {
      if (Number.isFinite(audio.duration) && audio.duration > 0) {
        setDuration(audio.duration);
      }
      setIsLoading(false);
    };
    const onEnded = () => {
      if (sleepTimerRef.current === 'end') {
        setSleepTimerState(null);
        setIsPlaying(false);
        return;
      }
      void next();
    };
    const onPlayEvent = () => {
      setIsPlaying(true);
      setIsLoading(false);
    };
    const onWaitingEvent = () => setIsLoading(true);
    const onPlayingEvent = () => {
      setIsPlaying(true);
      setIsLoading(false);
    };
    const onPauseEvent = () => setIsPlaying(false);
    const onErrorEvent = () => {
      setIsLoading(false);
      setIsPlaying(false);
    };

    audio.addEventListener('timeupdate', onTimeUpdate);
    audio.addEventListener('loadedmetadata', onLoadedMetadata);
    audio.addEventListener('ended', onEnded);
    audio.addEventListener('play', onPlayEvent);
    audio.addEventListener('playing', onPlayingEvent);
    audio.addEventListener('waiting', onWaitingEvent);
    audio.addEventListener('pause', onPauseEvent);
    audio.addEventListener('error', onErrorEvent);

    return () => {
      audio.removeEventListener('timeupdate', onTimeUpdate);
      audio.removeEventListener('loadedmetadata', onLoadedMetadata);
      audio.removeEventListener('ended', onEnded);
      audio.removeEventListener('play', onPlayEvent);
      audio.removeEventListener('playing', onPlayingEvent);
      audio.removeEventListener('waiting', onWaitingEvent);
      audio.removeEventListener('pause', onPauseEvent);
      audio.removeEventListener('error', onErrorEvent);
    };
  }, [duration, next]);

  useEffect(() => {
    syncMediaSession(currentTrack, isPlaying, {
      onPlay: () => void togglePlay(),
      onPause: () => void togglePlay(),
      onNext: () => void next(),
      onPrev: () => void prev(),
      onSeekTo: (t) => seek(t),
    });
  }, [currentTrack, isPlaying, next, prev, seek, togglePlay]);

  useEffect(() => {
    return () => {
      if (sleepTimeoutRef.current) clearTimeout(sleepTimeoutRef.current);
      revokeCurrentObjectUrl();
      audioRef.current?.pause();
    };
  }, [revokeCurrentObjectUrl]);

  return (
    <PlayerContext.Provider
      value={{
        currentTrack,
        isPlaying,
        isLoading,
        isOfflineSource,
        isYouTubePlayback,
        activeYouTubeId,
        currentTime,
        duration,
        volume,
        shuffle,
        repeat,
        playbackRate,
        sleepTimer,
        queue,
        queueIndex,
        error,
        playTrack,
        togglePlay,
        next,
        prev,
        seek,
        setVolume,
        toggleShuffle,
        cycleRepeat,
        addToQueue,
        removeFromQueue,
        clearQueue,
        setPlaybackRate,
        setSleepTimer,
        mountYouTubeContainer,
        setYouTubeOverlayObscured,
      }}
    >
      {children}
    </PlayerContext.Provider>
  );
}

export function usePlayer(): PlayerContextValue {
  const ctx = useContext(PlayerContext);
  if (!ctx) {
    throw new Error('usePlayer must be used within a PlayerProvider');
  }
  return ctx;
}
