import 'fake-indexeddb/auto';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import {
  downloadTrack,
  parseFilenameMetadata,
  importLocalAudioFiles,
} from './downloadManager';
import * as offlineDb from './offlineDb';
import type { Track } from '../types/music';

const testTrack: Track = {
  id: 'aud-1',
  title: 'Golden Hour',
  artist: 'Solaris',
  artwork: 'https://img.example/cover.jpg',
  duration: 185,
  source: 'audius',
};

beforeEach(async () => {
  await offlineDb.clearAllDownloads();
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe('downloadManager', () => {
  it('downloads audio stream with progress and stores Blob in IndexedDB', async () => {
    const payload = new Uint8Array([1, 2, 3, 4, 5, 6, 7, 8]);
    vi.spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(
        new Response(payload, {
          status: 200,
          headers: { 'Content-Type': 'audio/mpeg', 'Content-Length': String(payload.byteLength) },
        })
      )
      .mockRejectedValueOnce(new TypeError('CORS cover skip'));

    const progressValues: number[] = [];
    const rec = await downloadTrack(testTrack, (p) => progressValues.push(p));

    expect(rec.sizeBytes).toBe(payload.byteLength);
    expect(progressValues[progressValues.length - 1]).toBe(100);
    const saved = await offlineDb.getDownload('aud-1');
    expect(saved?.track.title).toBe('Golden Hour');
  });

  it('surfaces a clear storage-full error on QuotaExceededError', async () => {
    const payload = new Uint8Array([1, 2, 3, 4]);
    vi.spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(new Response(payload, { status: 200 }))
      .mockRejectedValueOnce(new TypeError('skip cover'));
    vi.spyOn(offlineDb, 'saveDownload').mockRejectedValueOnce(
      new DOMException('Quota exceeded', 'QuotaExceededError')
    );

    await expect(downloadTrack(testTrack)).rejects.toThrow(/storage full/i);
  });

  it('surfaces a clear error when CORS or network blocks download', async () => {
    vi.spyOn(globalThis, 'fetch').mockRejectedValueOnce(
      new TypeError('Failed to fetch')
    );

    await expect(downloadTrack(testTrack)).rejects.toThrow(/network or CORS/i);
  });

  it('parses artist and title from common audio filenames', () => {
    expect(parseFilenameMetadata('Drake - Hotline Bling.mp3')).toEqual({
      artist: 'Drake',
      title: 'Hotline Bling',
    });
    expect(parseFilenameMetadata('track_01.m4a')).toEqual({
      artist: 'Local File',
      title: 'track 01',
    });
  });

  it('imports local audio files into IndexedDB with source=local', async () => {
    const file = new File([new Uint8Array([9, 8, 7, 6])], 'Daft Punk - One More Time.mp3', {
      type: 'audio/mpeg',
    });

    const imported = await importLocalAudioFiles([file]);
    expect(imported).toHaveLength(1);
    expect(imported[0].artist).toBe('Daft Punk');
    expect(imported[0].title).toBe('One More Time');
    expect(imported[0].source).toBe('local');

    const stored = await offlineDb.getDownload(imported[0].id);
    expect(stored).toBeDefined();
    expect(stored?.sizeBytes).toBe(4);
  });
});
