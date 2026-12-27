import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { LibraryView } from './LibraryView';
import * as LibraryCtx from '../context/LibraryContext';

afterEach(() => {
  vi.restoreAllMocks();
});

describe('LibraryView', () => {
  it('renders filters, toggles offline mode, creates a playlist, and triggers file import', () => {
    const setOfflineMode = vi.fn();
    const createPlaylist = vi.fn().mockResolvedValue({
      id: 'p1',
      name: 'Workout',
      artwork: '',
      tracks: [],
      isLocal: true,
    });
    const importFiles = vi.fn();

    vi.spyOn(LibraryCtx, 'useLibrary').mockReturnValue({
      likedIds: new Set(['t1']),
      likedTracks: [
        { id: 't1', title: 'Song', artist: 'Art', artwork: '', duration: 120, source: 'audius' },
      ],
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
      totalBytes: 5 * 1024 * 1024,
      toast: null,
      showToast: vi.fn(),
      setYouTubeApiKey: vi.fn(),
      setUserCountry: vi.fn(),
      generateSmartPlaylist: vi.fn(),
      toggleLike: vi.fn(),
      isLiked: () => false,
      isDownloaded: () => false,
      startDownload: vi.fn(),
      startPlaylistDownload: vi.fn(),
      removeDownload: vi.fn(),
      clearDownloads: vi.fn(),
      exportDownload: vi.fn(),
      importFiles,
      createPlaylist,
      deleteUserPlaylist: vi.fn(),
      addTrackToPlaylist: vi.fn(),
      removeTrackFromPlaylist: vi.fn(),
      toggleSaveArtist: vi.fn(),
      isArtistSaved: () => false,
      recordPlay: vi.fn(),
      setOfflineMode,
    });

    render(<LibraryView onNavigate={vi.fn()} />);

    expect(screen.getByText('Your Library')).toBeInTheDocument();
    expect(screen.getByText('5.0 MB')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('switch', { name: /offline mode/i }));
    expect(setOfflineMode).toHaveBeenCalledWith(true);

    fireEvent.click(screen.getByLabelText('Create playlist'));
    fireEvent.change(screen.getByPlaceholderText(/My Playlist/i), {
      target: { value: 'Workout' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Create' }));
    expect(createPlaylist).toHaveBeenCalledWith('Workout');

    const input = screen.getByLabelText('Import audio files') as HTMLInputElement;
    const mp3 = new File(['abc'], 'song.mp3', { type: 'audio/mpeg' });
    fireEvent.change(input, { target: { files: [mp3] } });
    expect(importFiles).toHaveBeenCalledWith([mp3]);
  });
});
