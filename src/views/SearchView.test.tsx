import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { SearchView } from './SearchView';
import * as musicCatalog from '../services/musicCatalog';
import * as LibraryCtx from '../context/LibraryContext';
import * as PlayerCtx from '../context/PlayerContext';
import type { Track } from '../types/music';

const offlineTrack: Track = {
  id: 'dl-1',
  title: 'Offline Chill Beat',
  artist: 'Saved Producer',
  artwork: '',
  duration: 160,
  source: 'audius',
};

function mockContexts(offlineMode: boolean) {
  vi.spyOn(PlayerCtx, 'usePlayer').mockReturnValue({
    currentTrack: null,
    isPlaying: false,
    isLoading: false,
    isOfflineSource: false,
    isYouTubePlayback: false,
    activeYouTubeId: null,
    currentTime: 0,
    duration: 0,
    volume: 1,
    shuffle: false,
    repeat: 'off',
    playbackRate: 1,
    sleepTimer: null,
    queue: [],
    queueIndex: -1,
    error: null,
    playTrack: vi.fn(),
    togglePlay: vi.fn(),
    next: vi.fn(),
    prev: vi.fn(),
    seek: vi.fn(),
    setVolume: vi.fn(),
    toggleShuffle: vi.fn(),
    cycleRepeat: vi.fn(),
    addToQueue: vi.fn(),
    removeFromQueue: vi.fn(),
    clearQueue: vi.fn(),
    setPlaybackRate: vi.fn(),
    setSleepTimer: vi.fn(),
    mountYouTubeContainer: vi.fn(),
    setYouTubeOverlayObscured: vi.fn(),
  });

  vi.spyOn(LibraryCtx, 'useLibrary').mockReturnValue({
    likedIds: new Set(),
    likedTracks: [],
    playlists: [],
    downloads: [
      {
        track: offlineTrack,
        audioBlob: new Blob(['x']),
        sizeBytes: 1,
        downloadedAt: 1,
      },
    ],
    downloadedTracks: [offlineTrack],
    importedTracks: [],
    downloadProgress: {},
    recentlyPlayed: [],
    savedArtists: [],
    offlineMode,
    youtubeApiKey: '',
    userCountry: 'TN',
    totalBytes: 1,
    toast: null,
    showToast: vi.fn(),
    setYouTubeApiKey: vi.fn(),
    setUserCountry: vi.fn(),
    generateSmartPlaylist: vi.fn(),
    toggleLike: vi.fn(),
    isLiked: () => false,
    isDownloaded: (id) => id === 'dl-1',
    startDownload: vi.fn(),
    startPlaylistDownload: vi.fn(),
    removeDownload: vi.fn(),
    clearDownloads: vi.fn(),
    exportDownload: vi.fn(),
    importFiles: vi.fn(),
    createPlaylist: vi.fn(),
    deleteUserPlaylist: vi.fn(),
    addTrackToPlaylist: vi.fn(),
    removeTrackFromPlaylist: vi.fn(),
    toggleSaveArtist: vi.fn(),
    isArtistSaved: () => false,
    recordPlay: vi.fn(),
    setOfflineMode: vi.fn(),
  });
}

afterEach(() => {
  vi.restoreAllMocks();
});

describe('SearchView', () => {
  it('renders Spotify Browse All genre cards when search input is empty', () => {
    mockContexts(false);
    render(<SearchView onNavigate={vi.fn()} />);

    expect(screen.getByText('Browse all')).toBeInTheDocument();
    expect(screen.getByText('Hip-Hop / Rap')).toBeInTheDocument();
    expect(screen.getByText('Electronic')).toBeInTheDocument();
  });

  it('debounces online Audius search and renders matching tracks', async () => {
    mockContexts(false);
    const spy = vi.spyOn(musicCatalog, 'searchAllCatalogs').mockResolvedValueOnce({
      tracks: [
        {
          id: 's1',
          title: 'Neon Nights',
          artist: 'Cyber',
          artwork: '',
          duration: 190,
          source: 'audius',
        },
      ],
      artists: [],
      playlists: [],
      radioStations: [],
      correctedQuery: null,
    });

    render(<SearchView onNavigate={vi.fn()} />);
    fireEvent.change(screen.getByPlaceholderText(/What do you want to listen to/i), {
      target: { value: 'neon' },
    });

    await waitFor(() => {
      expect(spy).toHaveBeenCalledWith('neon', expect.anything(), 'TN');
      expect(screen.getAllByText('Neon Nights').length).toBeGreaterThanOrEqual(1);
    });
  });

  it('filters local/downloaded tracks in Offline Mode without calling Audius API', async () => {
    mockContexts(true);
    const spy = vi.spyOn(musicCatalog, 'searchAllCatalogs');

    render(<SearchView onNavigate={vi.fn()} />);
    fireEvent.change(screen.getByPlaceholderText(/Search your offline library/i), {
      target: { value: 'Chill' },
    });

    await waitFor(() => {
      expect(screen.getByText('Offline Chill Beat')).toBeInTheDocument();
    });
    expect(spy).not.toHaveBeenCalled();
  });
});
