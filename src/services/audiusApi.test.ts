import { describe, it, expect, vi, afterEach } from 'vitest';
import {
  getStreamUrl,
  getTrendingTracks,
  searchCatalog,
  BROWSE_GENRES,
} from './audiusApi';

afterEach(() => {
  vi.restoreAllMocks();
});

describe('audiusApi', () => {
  it('builds stream URL with app_name=SpotyPWA', () => {
    expect(getStreamUrl('abc123')).toBe(
      'https://api.audius.co/v1/tracks/abc123/stream?app_name=SpotyPWA'
    );
  });

  it('normalizes trending tracks and supplies fallback artwork when missing', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          data: [
            {
              id: 't1',
              title: 'Midnight Drive',
              duration: 210,
              genre: 'Electronic',
              play_count: 1500,
              artwork: { '480x480': 'https://img.example/t1.jpg' },
              user: { id: 'u1', name: 'DJ Nova', handle: 'djnova' },
            },
            {
              id: 't2',
              title: 'No Art Track',
              duration: 180,
              artwork: null,
              user: { id: 'u2', name: 'Indie Kid', handle: 'indiekid' },
            },
          ],
        }),
        { status: 200 }
      )
    );

    const tracks = await getTrendingTracks();
    expect(tracks).toHaveLength(2);
    expect(tracks[0]).toMatchObject({
      id: 't1',
      title: 'Midnight Drive',
      artist: 'DJ Nova',
      artistId: 'u1',
      artwork: 'https://img.example/t1.jpg',
      duration: 210,
      source: 'audius',
    });
    expect(tracks[1].artwork).toMatch(/^data:image\/svg\+xml/);
  });

  it('searches tracks, artists, and playlists in parallel', async () => {
    vi.spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            data: [
              {
                id: 'tr1',
                title: 'Lo-Fi Chill',
                duration: 140,
                artwork: { '480x480': 'https://img.example/lofi.jpg' },
                user: { id: 'a1', name: 'Beatsmith', handle: 'beats' },
              },
            ],
          }),
          { status: 200 }
        )
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            data: [
              {
                id: 'a1',
                name: 'Beatsmith',
                handle: 'beats',
                follower_count: 420,
                track_count: 12,
                profile_picture: { '480x480': 'https://img.example/a1.jpg' },
              },
            ],
          }),
          { status: 200 }
        )
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            data: [
              {
                id: 'pl1',
                playlist_name: 'Late Night Beats',
                description: 'Chill vibes',
                artwork: { '480x480': 'https://img.example/pl1.jpg' },
                user: { name: 'Curator' },
              },
            ],
          }),
          { status: 200 }
        )
      );

    const result = await searchCatalog('lofi');
    expect(result.tracks).toHaveLength(1);
    expect(result.artists).toHaveLength(1);
    expect(result.playlists).toHaveLength(1);
    expect(result.artists[0].name).toBe('Beatsmith');
    expect(result.playlists[0].name).toBe('Late Night Beats');
  });

  it('throws a clean error on non-2xx Audius API response', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      new Response('Server Error', { status: 503 })
    );

    await expect(getTrendingTracks()).rejects.toThrow(/Audius API error/i);
  });

  it('exposes Spotify-style browse genres', () => {
    expect(BROWSE_GENRES.length).toBeGreaterThanOrEqual(8);
  });
});
