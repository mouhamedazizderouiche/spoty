import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, act, waitFor } from '@testing-library/react';
import { PlayerProvider, usePlayer } from './PlayerContext';
import * as offlineDb from '../services/offlineDb';
import type { Track } from '../types/music';

const trackA: Track = {
  id: 'a',
  title: 'Track A',
  artist: 'Artist A',
  artwork: '',
  duration: 180,
  source: 'audius',
  streamUrl: 'https://api.audius.co/v1/tracks/a/stream?app_name=SpotyPWA',
};

const trackB: Track = {
  id: 'b',
  title: 'Track B',
  artist: 'Artist B',
  artwork: '',
  duration: 210,
  source: 'audius',
  streamUrl: 'https://api.audius.co/v1/tracks/b/stream?app_name=SpotyPWA',
};

let latestPlayer: ReturnType<typeof usePlayer>;

function Harness({ offlineMode = false }: { offlineMode?: boolean }) {
  latestPlayer = usePlayer();
  return <div data-offline={offlineMode ? '1' : '0'}>{latestPlayer.currentTrack?.id || 'none'}</div>;
}

beforeEach(() => {
  vi.spyOn(HTMLMediaElement.prototype, 'play').mockResolvedValue(undefined);
  vi.spyOn(HTMLMediaElement.prototype, 'pause').mockImplementation(() => {});
  let urlCount = 0;
  URL.createObjectURL = vi.fn(() => `blob:spoty-${++urlCount}`);
  URL.revokeObjectURL = vi.fn();
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe('PlayerContext', () => {
  it('resolves downloaded track from IndexedDB blob offline-first and revokes previous URL on switch', async () => {
    vi.spyOn(offlineDb, 'getDownload')
      .mockResolvedValueOnce({
        track: trackA,
        audioBlob: new Blob(['a'], { type: 'audio/mpeg' }),
        sizeBytes: 1,
        downloadedAt: 1,
      })
      .mockResolvedValueOnce({
        track: trackB,
        audioBlob: new Blob(['b'], { type: 'audio/mpeg' }),
        sizeBytes: 1,
        downloadedAt: 2,
      });

    render(
      <PlayerProvider offlineMode={false}>
        <Harness />
      </PlayerProvider>
    );

    await act(async () => {
      await latestPlayer.playTrack(trackA, [trackA, trackB]);
    });

    expect(latestPlayer.currentTrack?.id).toBe('a');
    expect(latestPlayer.isOfflineSource).toBe(true);

    await act(async () => {
      await latestPlayer.next();
    });

    expect(latestPlayer.currentTrack?.id).toBe('b');
    expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:spoty-1');
  });

  it('blocks uncached streaming tracks when Offline Mode is enabled', async () => {
    vi.spyOn(offlineDb, 'getDownload').mockResolvedValueOnce(undefined);

    render(
      <PlayerProvider offlineMode={true}>
        <Harness offlineMode={true} />
      </PlayerProvider>
    );

    await act(async () => {
      await latestPlayer.playTrack(trackA);
    });

    expect(latestPlayer.isPlaying).toBe(false);
    expect(latestPlayer.error).toMatch(/offline/i);
  });

  it('supports queue addition and repeat cycling', async () => {
    vi.spyOn(offlineDb, 'getDownload').mockResolvedValue(undefined);

    render(
      <PlayerProvider offlineMode={false}>
        <Harness />
      </PlayerProvider>
    );

    await act(async () => {
      await latestPlayer.playTrack(trackA, [trackA]);
    });

    act(() => {
      latestPlayer.addToQueue(trackB);
      latestPlayer.cycleRepeat();
    });

    expect(latestPlayer.queue).toHaveLength(2);
    expect(latestPlayer.repeat).toBe('all');

    act(() => {
      latestPlayer.cycleRepeat();
    });
    expect(latestPlayer.repeat).toBe('one');
  });

  it('pauses playback when sleep timer fires', async () => {
    vi.useFakeTimers();
    vi.spyOn(offlineDb, 'getDownload').mockResolvedValue(undefined);

    render(
      <PlayerProvider offlineMode={false}>
        <Harness />
      </PlayerProvider>
    );

    await act(async () => {
      await latestPlayer.playTrack(trackA);
    });

    act(() => {
      latestPlayer.setSleepTimer(15);
    });

    expect(latestPlayer.sleepTimer).toBe(15);

    act(() => {
      vi.advanceTimersByTime(15 * 60 * 1000);
    });

    expect(latestPlayer.sleepTimer).toBeNull();
    expect(HTMLMediaElement.prototype.pause).toHaveBeenCalled();
    vi.useRealTimers();
  });
});
