import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { NowPlayingSheet } from './NowPlayingSheet';
import * as PlayerCtx from '../context/PlayerContext';
import * as LibraryCtx from '../context/LibraryContext';
import type { Track } from '../types/music';

const mockTrack: Track = {
  id: 'tr-1',
  title: 'Starboy Vibes',
  artist: 'Synth Master',
  artwork: '',
  duration: 215,
  source: 'audius',
};

describe('NowPlayingSheet', () => {
  it('renders current track, toggles play/like, and opens Queue & Sleep Timer', () => {
    const togglePlay = vi.fn();
    const toggleLike = vi.fn();
    const startDownload = vi.fn();
    const setSleepTimer = vi.fn();

    vi.spyOn(PlayerCtx, 'usePlayer').mockReturnValue({
      currentTrack: mockTrack,
      isPlaying: true,
      isLoading: false,
      isOfflineSource: false,
      isYouTubePlayback: false,
      activeYouTubeId: null,
      currentTime: 45,
      duration: 215,
      volume: 1,
      shuffle: false,
      repeat: 'off',
      playbackRate: 1,
      sleepTimer: null,
      queue: [mockTrack],
      queueIndex: 0,
      error: null,
      playTrack: vi.fn(),
      togglePlay,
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
      setSleepTimer,
      mountYouTubeContainer: vi.fn(),
      setYouTubeOverlayObscured: vi.fn(),
    });

    vi.spyOn(LibraryCtx, 'useLibrary').mockReturnValue({
      likedIds: new Set(),
      likedTracks: [],
      playlists: [],
      downloads: [],
      downloadedTracks: [],
      importedTracks: [],
      downloadProgress: {},
      recentlyPlayed: [],
      savedArtists: [],
      offlineMode: false,
      youtubeApiKey: '',
      userCountry: 'TN',
      totalBytes: 0,
      toast: null,
      showToast: vi.fn(),
      setYouTubeApiKey: vi.fn(),
      setUserCountry: vi.fn(),
      generateSmartPlaylist: vi.fn(),
      toggleLike,
      isLiked: () => false,
      isDownloaded: () => false,
      startDownload,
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

    render(<NowPlayingSheet isOpen={true} onClose={vi.fn()} />);

    expect(screen.getByText('Starboy Vibes')).toBeInTheDocument();
    expect(screen.getAllByText('Synth Master').length).toBeGreaterThanOrEqual(1);

    fireEvent.click(screen.getByLabelText('Pause'));
    expect(togglePlay).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByLabelText('Like song'));
    expect(toggleLike).toHaveBeenCalledWith(mockTrack);

    fireEvent.click(screen.getByLabelText('Download for offline'));
    expect(startDownload).toHaveBeenCalledWith(mockTrack);

    fireEvent.click(screen.getByLabelText('Open queue'));
    expect(screen.getByText('Up Next')).toBeInTheDocument();

    fireEvent.click(screen.getByLabelText('Sleep timer'));
    fireEvent.click(screen.getByText('15 minutes'));
    expect(setSleepTimer).toHaveBeenCalledWith(15);
  });
});
