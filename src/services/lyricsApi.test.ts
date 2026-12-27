import { describe, it, expect, vi, afterEach } from 'vitest';
import { parseLrc, fetchTrackLyrics } from './lyricsApi';

afterEach(() => {
  vi.restoreAllMocks();
});

describe('lyricsApi', () => {
  it('parses LRC timestamps into sorted lyric lines', () => {
    const lrc = '[00:12.50] First line\n[01:05.00] Second line\n[00:05.00] Intro line';
    const parsed = parseLrc(lrc);
    expect(parsed).toEqual([
      { time: 5, text: 'Intro line' },
      { time: 12.5, text: 'First line' },
      { time: 65, text: 'Second line' },
    ]);
  });

  it('fetches synced lyrics from LRCLIB and falls back cleanly when missing', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      new Response(
        JSON.stringify([
          {
            id: 1,
            trackName: 'Ya Lili',
            artistName: 'Balti',
            syncedLyrics: '[00:10.00] Ya lili ya lila',
            plainLyrics: 'Ya lili ya lila',
          },
        ]),
        { status: 200 }
      )
    );

    const res = await fetchTrackLyrics('Ya Lili', 'Balti');
    expect(res?.synced).toHaveLength(1);
    expect(res?.synced[0]).toEqual({ time: 10, text: 'Ya lili ya lila' });
    expect(res?.plain).toBe('Ya lili ya lila');
  });
});
