import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from 'react';
import type { Artist, Playlist, Track } from '../types/music';
import {
  clearAllDownloads,
  deleteDownload,
  deletePlaylist,
  getAllDownloads,
  getMeta,
  getPlaylists,
  savePlaylist,
  setMeta,
  type DownloadRecord,
} from '../services/offlineDb';
import {
  downloadTrack,
  exportTrackToFiles,
  importLocalAudioFiles,
} from '../services/downloadManager';

export interface ToastMessage {
  id: number;
  text: string;
  type: 'info' | 'success' | 'error';
}

interface LibraryContextValue {
  likedIds: Set<string>;
  likedTracks: Track[];
  playlists: Playlist[];
  downloads: DownloadRecord[];
  downloadedTracks: Track[];
  importedTracks: Track[];
  downloadProgress: Record<string, number>;
  recentlyPlayed: Track[];
  savedArtists: Artist[];
  offlineMode: boolean;
  youtubeApiKey: string;
  totalBytes: number;
  toast: ToastMessage | null;
  showToast: (text: string, type?: ToastMessage['type']) => void;
  setYouTubeApiKey: (key: string) => void;
  toggleLike: (track: Track) => void;
  isLiked: (id: string) => boolean;
  isDownloaded: (id: string) => boolean;
  startDownload: (track: Track) => Promise<void>;
  startPlaylistDownload: (tracks: Track[]) => Promise<void>;
  removeDownload: (id: string) => Promise<void>;
  clearDownloads: () => Promise<void>;
  exportDownload: (id: string) => Promise<void>;
  importFiles: (files: File[]) => Promise<void>;
  createPlaylist: (name: string) => Promise<Playlist>;
  deleteUserPlaylist: (id: string) => Promise<void>;
  addTrackToPlaylist: (playlistId: string, track: Track) => Promise<void>;
  removeTrackFromPlaylist: (playlistId: string, trackId: string) => Promise<void>;
  toggleSaveArtist: (artist: Artist) => void;
  isArtistSaved: (id: string) => boolean;
  recordPlay: (track: Track) => void;
  setOfflineMode: (val: boolean) => void;
}

const LibraryContext = createContext<LibraryContextValue | null>(null);

export function LibraryProvider({ children }: { children: React.ReactNode }) {
  const [likedTracks, setLikedTracks] = useState<Track[]>([]);
  const [playlists, setPlaylists] = useState<Playlist[]>([]);
  const [downloads, setDownloads] = useState<DownloadRecord[]>([]);
  const [downloadProgress, setDownloadProgress] = useState<Record<string, number>>({});
  const [recentlyPlayed, setRecentlyPlayed] = useState<Track[]>([]);
  const [savedArtists, setSavedArtists] = useState<Artist[]>([]);
  const [offlineMode, setOfflineModeState] = useState(false);
  const [youtubeApiKey, setYoutubeApiKeyState] = useState('');
  const [toast, setToast] = useState<ToastMessage | null>(null);

  const showToast = useCallback((text: string, type: ToastMessage['type'] = 'info') => {
    const id = Date.now() + Math.random();
    setToast({ id, text, type });
    setTimeout(() => {
      setToast((curr) => (curr?.id === id ? null : curr));
    }, 3200);
  }, []);

  const refreshDownloads = useCallback(async () => {
    const all = await getAllDownloads();
    setDownloads(all);
  }, []);

  useEffect(() => {
    let active = true;
    (async () => {
      const [dls, pls, likes, recent, artists, offline, ytKey] = await Promise.all([
        getAllDownloads(),
        getPlaylists(),
        getMeta<Track[]>('likedTracks', []),
        getMeta<Track[]>('recentlyPlayed', []),
        getMeta<Artist[]>('savedArtists', []),
        getMeta<boolean>('offlineMode', false),
        getMeta<string>('youtubeApiKey', ''),
      ]);
      if (!active) return;
      setDownloads(dls);
      setPlaylists(pls);
      setLikedTracks(likes);
      setRecentlyPlayed(recent);
      setSavedArtists(artists);
      setOfflineModeState(offline);
      setYoutubeApiKeyState(ytKey);
    })();
    return () => {
      active = false;
    };
  }, []);

  const likedIds = useMemo(() => new Set(likedTracks.map((t) => t.id)), [likedTracks]);
  const downloadedIds = useMemo(() => new Set(downloads.map((d) => d.track.id)), [downloads]);

  const downloadedTracks = useMemo(
    () => downloads.filter((d) => d.track.source !== 'local').map((d) => d.track),
    [downloads]
  );

  const importedTracks = useMemo(
    () => downloads.filter((d) => d.track.source === 'local').map((d) => d.track),
    [downloads]
  );

  const totalBytes = useMemo(
    () => downloads.reduce((sum, d) => sum + (d.sizeBytes || 0), 0),
    [downloads]
  );

  const isLiked = useCallback((id: string) => likedIds.has(id), [likedIds]);
  const isDownloaded = useCallback((id: string) => downloadedIds.has(id), [downloadedIds]);

  const toggleLike = useCallback(
    (track: Track) => {
      setLikedTracks((prev) => {
        const exists = prev.some((t) => t.id === track.id);
        const next = exists ? prev.filter((t) => t.id !== track.id) : [track, ...prev];
        void setMeta('likedTracks', next);
        showToast(exists ? 'Removed from Liked Songs' : 'Added to Liked Songs', 'success');
        return next;
      });
    },
    [showToast]
  );

  const startDownload = useCallback(
    async (track: Track) => {
      if (downloadedIds.has(track.id) || downloadProgress[track.id] !== undefined) return;
      setDownloadProgress((p) => ({ ...p, [track.id]: 1 }));
      try {
        await downloadTrack(track, (pct) => {
          setDownloadProgress((p) => ({ ...p, [track.id]: pct }));
        });
        await refreshDownloads();
        showToast(`Downloaded "${track.title}"`, 'success');
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Download failed';
        showToast(msg, 'error');
      } finally {
        setDownloadProgress((p) => {
          const copy = { ...p };
          delete copy[track.id];
          return copy;
        });
      }
    },
    [downloadedIds, downloadProgress, refreshDownloads, showToast]
  );

  const startPlaylistDownload = useCallback(
    async (tracks: Track[]) => {
      const pending = tracks.filter((t) => !downloadedIds.has(t.id));
      if (pending.length === 0) {
        showToast('All tracks are already downloaded', 'info');
        return;
      }
      showToast(`Downloading ${pending.length} track${pending.length > 1 ? 's' : ''}...`, 'info');
      for (const track of pending) {
        await startDownload(track);
      }
    },
    [downloadedIds, showToast, startDownload]
  );

  const removeDownload = useCallback(
    async (id: string) => {
      await deleteDownload(id);
      await refreshDownloads();
      showToast('Removed from downloads', 'info');
    },
    [refreshDownloads, showToast]
  );

  const clearDownloads = useCallback(async () => {
    await clearAllDownloads();
    await refreshDownloads();
    showToast('Cleared all offline downloads', 'info');
  }, [refreshDownloads, showToast]);

  const exportDownload = useCallback(
    async (id: string) => {
      const ok = await exportTrackToFiles(id);
      if (ok) {
        showToast('Saved audio file to your device', 'success');
      } else {
        showToast('Download the track first before saving to Files', 'error');
      }
    },
    [showToast]
  );

  const importFiles = useCallback(
    async (files: File[]) => {
      if (files.length === 0) return;
      try {
        const added = await importLocalAudioFiles(files);
        await refreshDownloads();
        showToast(`Imported ${added.length} song${added.length > 1 ? 's' : ''}`, 'success');
      } catch (err) {
        showToast(err instanceof Error ? err.message : 'Import failed', 'error');
      }
    },
    [refreshDownloads, showToast]
  );

  const createPlaylist = useCallback(
    async (name: string): Promise<Playlist> => {
      const trimmed = name.trim() || `My Playlist #${playlists.length + 1}`;
      const pl: Playlist = {
        id: `local-pl-${Date.now()}`,
        name: trimmed,
        creator: 'You',
        artwork: '',
        tracks: [],
        isLocal: true,
        createdAt: Date.now(),
      };
      await savePlaylist(pl);
      setPlaylists((prev) => [pl, ...prev]);
      showToast(`Created playlist "${trimmed}"`, 'success');
      return pl;
    },
    [playlists.length, showToast]
  );

  const deleteUserPlaylist = useCallback(
    async (id: string) => {
      await deletePlaylist(id);
      setPlaylists((prev) => prev.filter((p) => p.id !== id));
      showToast('Playlist deleted', 'info');
    },
    [showToast]
  );

  const addTrackToPlaylist = useCallback(
    async (playlistId: string, track: Track) => {
      const target = playlists.find((p) => p.id === playlistId);
      if (!target) return;
      if (target.tracks.some((t) => t.id === track.id)) {
        showToast(`Already in "${target.name}"`, 'info');
        return;
      }
      const updated: Playlist = {
        ...target,
        artwork: target.artwork || track.artwork,
        tracks: [...target.tracks, track],
      };
      await savePlaylist(updated);
      setPlaylists((prev) => prev.map((p) => (p.id === playlistId ? updated : p)));
      showToast(`Added to "${target.name}"`, 'success');
    },
    [playlists, showToast]
  );

  const removeTrackFromPlaylist = useCallback(
    async (playlistId: string, trackId: string) => {
      const target = playlists.find((p) => p.id === playlistId);
      if (!target) return;
      const updated: Playlist = {
        ...target,
        tracks: target.tracks.filter((t) => t.id !== trackId),
      };
      await savePlaylist(updated);
      setPlaylists((prev) => prev.map((p) => (p.id === playlistId ? updated : p)));
      showToast('Removed from playlist', 'info');
    },
    [playlists, showToast]
  );

  const isArtistSaved = useCallback(
    (id: string) => savedArtists.some((a) => a.id === id),
    [savedArtists]
  );

  const toggleSaveArtist = useCallback(
    (artist: Artist) => {
      setSavedArtists((prev) => {
        const exists = prev.some((a) => a.id === artist.id);
        const next = exists ? prev.filter((a) => a.id !== artist.id) : [artist, ...prev];
        void setMeta('savedArtists', next);
        showToast(exists ? `Unfollowed ${artist.name}` : `Following ${artist.name}`, 'success');
        return next;
      });
    },
    [showToast]
  );

  const recordPlay = useCallback((track: Track) => {
    setRecentlyPlayed((prev) => {
      const next = [track, ...prev.filter((t) => t.id !== track.id)].slice(0, 30);
      void setMeta('recentlyPlayed', next);
      return next;
    });
  }, []);

  const setOfflineMode = useCallback(
    (val: boolean) => {
      setOfflineModeState(val);
      void setMeta('offlineMode', val);
      showToast(val ? 'Offline Mode enabled — playing saved music only' : 'Back online', 'info');
    },
    [showToast]
  );

  const setYouTubeApiKey = useCallback(
    (key: string) => {
      const cleaned = key.trim();
      setYoutubeApiKeyState(cleaned);
      void setMeta('youtubeApiKey', cleaned);
      showToast(
        cleaned
          ? 'YouTube Full-Song Mode enabled!'
          : 'YouTube API key removed',
        'success'
      );
    },
    [showToast]
  );

  return (
    <LibraryContext.Provider
      value={{
        likedIds,
        likedTracks,
        playlists,
        downloads,
        downloadedTracks,
        importedTracks,
        downloadProgress,
        recentlyPlayed,
        savedArtists,
        offlineMode,
        youtubeApiKey,
        totalBytes,
        toast,
        showToast,
        setYouTubeApiKey,
        toggleLike,
        isLiked,
        isDownloaded,
        startDownload,
        startPlaylistDownload,
        removeDownload,
        clearDownloads,
        exportDownload,
        importFiles,
        createPlaylist,
        deleteUserPlaylist,
        addTrackToPlaylist,
        removeTrackFromPlaylist,
        toggleSaveArtist,
        isArtistSaved,
        recordPlay,
        setOfflineMode,
      }}
    >
      {children}
    </LibraryContext.Provider>
  );
}

export function useLibrary(): LibraryContextValue {
  const ctx = useContext(LibraryContext);
  if (!ctx) {
    throw new Error('useLibrary must be used within a LibraryProvider');
  }
  return ctx;
}
