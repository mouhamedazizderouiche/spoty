import { describe, it, expect, vi, afterEach, beforeEach } from 'vitest';
import {
  clearYouTubeCachesForTest,
  markYouTubeVideoBlocked,
  searchYouTubeFallbackVideoIds,
  searchYouTubeVideoId,
  searchYouTubeVideoIds,
} from './youtubeApi';

beforeEach(() => {
  clearYouTubeCachesForTest();
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe('youtubeApi', () => {
  it('returns null when no API key is provided', async () => {
    const id = await searchYouTubeVideoId('Mi Vida', 'Young Rz', '');
    expect(id).toBeNull();
  });

  it('resolves the top official YouTube videoId via YouTube Data API v3', async () => {
    vi.spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            items: [{ id: { videoId: 'dQw4w9WgXcQ' }, snippet: { title: 'Mi Vida', channelTitle: 'Young Rz' } }],
          }),
          { status: 200 }
        )
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            items: [{ id: 'dQw4w9WgXcQ', status: { embeddable: true, privacyStatus: 'public' } }],
          }),
          { status: 200 }
        )
      );

    const id = await searchYouTubeVideoId('Mi Vida', 'Young Rz', 'AIzaTestKey123');
    expect(id).toBe('dQw4w9WgXcQ');
  });

  it('filters out non-embeddable & region-blocked videos and prefers lyric uploads over VEVO/Topic', async () => {
    vi.spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            items: [
              { id: { videoId: 'vevoVid' }, snippet: { title: 'Song Official Music Video', channelTitle: 'ArtistVEVO' } },
              { id: { videoId: 'nonEmbedVid' }, snippet: { title: 'Blocked Song', channelTitle: 'Label' } },
              { id: { videoId: 'regionBlockedVid' }, snippet: { title: 'Geo Locked', channelTitle: 'Other' } },
              { id: { videoId: 'lyricVid' }, snippet: { title: 'Song (Lyrics Audio)', channelTitle: 'LyricChannel' } },
            ],
          }),
          { status: 200 }
        )
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            items: [
              { id: 'vevoVid', status: { embeddable: true, privacyStatus: 'public' } },
              { id: 'nonEmbedVid', status: { embeddable: false, privacyStatus: 'public' } },
              {
                id: 'regionBlockedVid',
                status: { embeddable: true, privacyStatus: 'public' },
                contentDetails: { regionRestriction: { blocked: ['TN'] } },
              },
              { id: 'lyricVid', status: { embeddable: true, privacyStatus: 'public' } },
            ],
          }),
          { status: 200 }
        )
      );

    const res = await searchYouTubeVideoIds('Song', 'Artist', 'AIzaTestKey123', undefined, 'TN');
    expect(res.videoIds).toEqual(['lyricVid', 'vevoVid']);

    // Evicting blocked video leaves only remaining unblocked video in cache
    markYouTubeVideoBlocked('lyricVid');
    const cachedRes = await searchYouTubeVideoIds('Song', 'Artist', 'AIzaTestKey123', undefined, 'TN');
    expect(cachedRes.videoIds).toEqual(['vevoVid']);
  });

  it('excludes previously failed videoIds during fallback search', async () => {
    vi.spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            items: [
              { id: { videoId: 'failed1' }, snippet: { title: 'Old', channelTitle: 'VEVO' } },
              { id: { videoId: 'freshLive' }, snippet: { title: 'Live Acoustic Paroles', channelTitle: 'Fan' } },
            ],
          }),
          { status: 200 }
        )
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            items: [{ id: 'freshLive', status: { embeddable: true, privacyStatus: 'public' } }],
          }),
          { status: 200 }
        )
      );

    const res = await searchYouTubeFallbackVideoIds(
      'Mafiosa',
      'Young Rz',
      'AIzaTestKey123',
      new Set(['failed1']),
      'TN'
    );
    expect(res.videoIds).toEqual(['freshLive']);
  });
});
