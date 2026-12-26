import 'fake-indexeddb/auto';
import { describe, it, expect, beforeEach } from 'vitest';
import {
  saveDownload,
  getDownload,
  getAllDownloads,
  deleteDownload,
  clearAllDownloads,
  getTotalDownloadBytes,
  getPlaylists,
  savePlaylist,
  deletePlaylist,
  getMeta,
  setMeta,
} from './offlineDb';
import type { Track, Playlist } from '../types/music';

const sampleTrack: Track = {
  id: 'track-1',
  title: 'Night Ride',
  artist: 'Synthwave Kid',
  artwork: 'https://example.com/art.jpg',
  duration: 200,
  source: 'audius',
};

describe('offlineDb', () => {
  beforeEach(async () => {
    await clearAllDownloads();
    const pls = await getPlaylists();
    for (const p of pls) {
      await deletePlaylist(p.id);
    }
  });

  it('saves, retrieves, lists, and deletes downloaded track blobs', async () => {
    const audioBlob = new Blob(['fake-mp3-bytes'], { type: 'audio/mpeg' });
    await saveDownload({
      track: sampleTrack,
      audioBlob,
      sizeBytes: audioBlob.size,
      downloadedAt: 1700000000000,
    });

    const fetched = await getDownload('track-1');
    expect(fetched).toBeDefined();
    expect(fetched?.track.title).toBe('Night Ride');
    expect(fetched?.sizeBytes).toBe(audioBlob.size);

    const all = await getAllDownloads();
    expect(all).toHaveLength(1);
    expect(await getTotalDownloadBytes()).toBe(audioBlob.size);

    await deleteDownload('track-1');
    expect(await getDownload('track-1')).toBeUndefined();
    expect(await getTotalDownloadBytes()).toBe(0);
  });

  it('supports CRUD for custom playlists', async () => {
    const playlist: Playlist = {
      id: 'pl-1',
      name: 'Gym Mix',
      artwork: '',
      tracks: [sampleTrack],
      isLocal: true,
      createdAt: 1700000000000,
    };

    await savePlaylist(playlist);
    const list = await getPlaylists();
    expect(list).toHaveLength(1);
    expect(list[0].name).toBe('Gym Mix');

    await deletePlaylist('pl-1');
    expect(await getPlaylists()).toHaveLength(0);
  });

  it('reads and writes metadata values with fallback', async () => {
    expect(await getMeta('nonexistent-key', false)).toBe(false);
    await setMeta('offlineMode', true);
    expect(await getMeta('offlineMode', false)).toBe(true);
  });
});
