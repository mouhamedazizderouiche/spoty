import { describe, it, expect, vi, afterEach } from 'vitest';
import { searchYouTubeVideoId } from './youtubeApi';

afterEach(() => {
  vi.restoreAllMocks();
});

describe('youtubeApi', () => {
  it('returns null when no API key is provided', async () => {
    const id = await searchYouTubeVideoId('Mi Vida', 'Young Rz', '');
    expect(id).toBeNull();
  });

  it('resolves the top official YouTube videoId via YouTube Data API v3', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          items: [{ id: { videoId: 'dQw4w9WgXcQ' } }],
        }),
        { status: 200 }
      )
    );

    const id = await searchYouTubeVideoId('Mi Vida', 'Young Rz', 'AIzaTestKey123');
    expect(id).toBe('dQw4w9WgXcQ');
  });
});
