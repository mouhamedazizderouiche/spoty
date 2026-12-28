import { describe, it, expect, vi, afterEach, beforeEach } from 'vitest';
import {
  clearYouTubeCachesForTest,
  fetchYouTubePodcastEpisodes,
  markYouTubeVideoBlocked,
  parseIso8601Duration,
  searchYouTubeFallbackVideoIds,
  searchYouTubePodcastShows,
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

  it('parses ISO 8601 YouTube durations into seconds', () => {
    expect(parseIso8601Duration('PT3M28S')).toBe(208);
    expect(parseIso8601Duration('PT1H2M5S')).toBe(3725);
    expect(parseIso8601Duration('PT45S')).toBe(45);
  });

  it('resolves the top official YouTube videoId via YouTube Data API v3', async () => {
    vi.spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            items: [
              {
                id: { videoId: 'dQw4w9WgXcQ' },
                snippet: { title: 'Young Rz - Mi Vida (Clip Officiel)', channelTitle: 'Young Rz' },
              },
            ],
          }),
          { status: 200 }
        )
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            items: [
              {
                id: 'dQw4w9WgXcQ',
                status: { embeddable: true, privacyStatus: 'public' },
                contentDetails: { duration: 'PT3M44S' },
              },
            ],
          }),
          { status: 200 }
        )
      );

    const id = await searchYouTubeVideoId('Mi Vida', 'Young Rz', 'AIzaTestKey123', undefined, 'TN', 224);
    expect(id).toBe('dQw4w9WgXcQ');
  });

  it('rejects reactions, covers, type beats, wrong singers, Shorts & non-embeddable videos while picking the official song first', async () => {
    vi.spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            items: [
              { id: { videoId: 'reactVid' }, snippet: { title: 'Young Rz - Mafiosa REACTION!', channelTitle: 'ReactBro' } },
              { id: { videoId: 'wrongArtist' }, snippet: { title: 'Other Rapper - Mafiosa (Official Audio)', channelTitle: 'Other Rapper' } },
              { id: { videoId: 'wrongSong' }, snippet: { title: 'Young Rz - Oh Lala (Clip Officiel)', channelTitle: 'Young Rz' } },
              { id: { videoId: 'beatVid' }, snippet: { title: 'Young Rz - Mafiosa Type Beat Instrumental', channelTitle: 'BeatsTN' } },
              { id: { videoId: 'shortVid' }, snippet: { title: 'Young Rz - Mafiosa', channelTitle: 'Young Rz' } },
              { id: { videoId: 'nonEmbedVid' }, snippet: { title: 'Young Rz - Mafiosa (Blocked)', channelTitle: 'Young Rz' } },
              { id: { videoId: 'regionBlockedVid' }, snippet: { title: 'Young Rz - Mafiosa', channelTitle: 'Young Rz' } },
              { id: { videoId: 'lyricVid' }, snippet: { title: 'Young Rz - Mafiosa (Paroles / Lyrics)', channelTitle: 'Tunisian Lyrics' } },
              { id: { videoId: 'officialAudio' }, snippet: { title: 'Mafiosa', channelTitle: 'Young Rz - Topic' } },
            ],
          }),
          { status: 200 }
        )
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            items: [
              { id: 'reactVid', status: { embeddable: true, privacyStatus: 'public' }, contentDetails: { duration: 'PT11M15S' } },
              { id: 'wrongArtist', status: { embeddable: true, privacyStatus: 'public' }, contentDetails: { duration: 'PT3M28S' } },
              { id: 'wrongSong', status: { embeddable: true, privacyStatus: 'public' }, contentDetails: { duration: 'PT3M20S' } },
              { id: 'beatVid', status: { embeddable: true, privacyStatus: 'public' }, contentDetails: { duration: 'PT3M28S' } },
              { id: 'shortVid', status: { embeddable: true, privacyStatus: 'public' }, contentDetails: { duration: 'PT29S' } },
              { id: 'nonEmbedVid', status: { embeddable: false, privacyStatus: 'public' }, contentDetails: { duration: 'PT3M28S' } },
              {
                id: 'regionBlockedVid',
                status: { embeddable: true, privacyStatus: 'public' },
                contentDetails: { duration: 'PT3M28S', regionRestriction: { blocked: ['TN'] } },
              },
              { id: 'lyricVid', status: { embeddable: true, privacyStatus: 'public' }, contentDetails: { duration: 'PT3M30S' } },
              { id: 'officialAudio', status: { embeddable: true, privacyStatus: 'public' }, contentDetails: { duration: 'PT3M28S' } },
            ],
          }),
          { status: 200 }
        )
      );

    const res = await searchYouTubeVideoIds('Mafiosa', 'Young Rz', 'AIzaTestKey123', undefined, 'TN', 208);
    expect(res.videoIds).toEqual(['officialAudio', 'lyricVid']);

    // Evicting blocked video leaves only the verified lyric fallback of the SAME song
    markYouTubeVideoBlocked('officialAudio');
    const cachedRes = await searchYouTubeVideoIds('Mafiosa', 'Young Rz', 'AIzaTestKey123', undefined, 'TN', 208);
    expect(cachedRes.videoIds).toEqual(['lyricVid']);
  });

  it('excludes previously failed videoIds during fallback search while keeping strict artist/song match', async () => {
    vi.spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            items: [
              { id: { videoId: 'failed1' }, snippet: { title: 'Young Rz - Mafiosa', channelTitle: 'Young Rz' } },
              { id: { videoId: 'randomReaction' }, snippet: { title: 'Young Rz - Mafiosa Reaction', channelTitle: 'Reactor' } },
              { id: { videoId: 'freshParoles' }, snippet: { title: 'Young Rz - Mafiosa (Paroles)', channelTitle: 'Rap TN' } },
            ],
          }),
          { status: 200 }
        )
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            items: [
              { id: 'randomReaction', status: { embeddable: true, privacyStatus: 'public' }, contentDetails: { duration: 'PT8M00S' } },
              { id: 'freshParoles', status: { embeddable: true, privacyStatus: 'public' }, contentDetails: { duration: 'PT3M28S' } },
            ],
          }),
          { status: 200 }
        )
      );

    const res = await searchYouTubeFallbackVideoIds(
      'Mafiosa',
      'Young Rz',
      'AIzaTestKey123',
      new Set(['failed1']),
      'TN',
      undefined,
      208
    );
    expect(res.videoIds).toEqual(['freshParoles']);
  });

  it('never matches a different artist who only shares a prefix (e.g. Young Say vs Young Rz)', async () => {
    vi.spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            items: [
              { id: { videoId: 'youngSay' }, snippet: { title: 'Young Say - Mi Vida (Video Oficial)', channelTitle: 'Young Say' } },
              { id: { videoId: 'youngThug' }, snippet: { title: 'Young Thug - Mi Vida', channelTitle: 'Young Thug' } },
              { id: { videoId: 'realYoungRz' }, snippet: { title: 'YoungRz - Mi Vida (Official Audio)', channelTitle: 'YoungRz' } },
            ],
          }),
          { status: 200 }
        )
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            items: [
              { id: 'youngSay', status: { embeddable: true, privacyStatus: 'public' }, contentDetails: { duration: 'PT3M44S' } },
              { id: 'youngThug', status: { embeddable: true, privacyStatus: 'public' }, contentDetails: { duration: 'PT3M44S' } },
              { id: 'realYoungRz', status: { embeddable: true, privacyStatus: 'public' }, contentDetails: { duration: 'PT3M44S' } },
            ],
          }),
          { status: 200 }
        )
      );

    const res = await searchYouTubeVideoIds('Mi Vida', 'Young Rz', 'AIzaTestKey123', undefined, 'TN', 224);
    expect(res.videoIds).toEqual(['realYoungRz']);
  });

  it('always ranks the official singer channel ahead of a third-party fan re-uploader', async () => {
    vi.spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            items: [
              {
                id: { videoId: 'fanReupload' },
                snippet: {
                  title: 'Young Rz - Mi Vida (Official Audio Lyrics)',
                  channelTitle: 'Random Fan Reuploads TN',
                },
              },
              {
                id: { videoId: 'officialArtistClip' },
                snippet: {
                  title: 'Young Rz - Mi Vida',
                  channelTitle: 'Young Rz',
                },
              },
            ],
          }),
          { status: 200 }
        )
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            items: [
              {
                id: 'fanReupload',
                status: { embeddable: true, privacyStatus: 'public' },
                contentDetails: { duration: 'PT3M44S' },
                statistics: { viewCount: '4200' },
              },
              {
                id: 'officialArtistClip',
                status: { embeddable: true, privacyStatus: 'public' },
                contentDetails: { duration: 'PT3M44S' },
                statistics: { viewCount: '3800000' },
              },
            ],
          }),
          { status: 200 }
        )
      );

    const res = await searchYouTubeVideoIds('Mi Vida', 'Young Rz', 'AIzaTestKey123', undefined, 'TN', 224);
    expect(res.videoIds[0]).toBe('officialArtistClip');
  });

  it('skips age-restricted videos (ytAgeRestricted) that always trigger Error 150 in embeds', async () => {
    vi.spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            items: [
              { id: { videoId: 'ageGatedClip' }, snippet: { title: 'PNL - Au DD (Clip Officiel)', channelTitle: 'PNL' } },
              { id: { videoId: 'cleanAudio' }, snippet: { title: 'Au DD', channelTitle: 'PNL - Topic' } },
            ],
          }),
          { status: 200 }
        )
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            items: [
              {
                id: 'ageGatedClip',
                status: { embeddable: true, privacyStatus: 'public' },
                contentDetails: {
                  duration: 'PT4M06S',
                  contentRating: { ytRating: 'ytAgeRestricted' },
                },
                statistics: { viewCount: '250000000' },
              },
              {
                id: 'cleanAudio',
                status: { embeddable: true, privacyStatus: 'public' },
                contentDetails: { duration: 'PT4M06S' },
                statistics: { viewCount: '20000000' },
              },
            ],
          }),
          { status: 200 }
        )
      );

    const res = await searchYouTubeVideoIds('Au DD', 'PNL', 'AIzaTestKey123', undefined, 'TN', 246);
    expect(res.videoIds).toEqual(['cleanAudio']);
  });

  it('enforces >70,000 views and >100,000 channel subscribers filter when authority candidates exist', async () => {
    vi.spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            items: [
              { id: { videoId: 'tinyUpload' }, snippet: { title: 'Young Rz - Mafiosa', channelTitle: 'Young Rz Fan', channelId: 'chSmall' } },
              { id: { videoId: 'lowViewsBigCh' }, snippet: { title: 'Young Rz - Mafiosa', channelTitle: 'Young Rz', channelId: 'chBig' } },
              { id: { videoId: 'officialHit' }, snippet: { title: 'Young Rz - Mafiosa (Clip Officiel)', channelTitle: 'Young Rz', channelId: 'chBig' } },
            ],
          }),
          { status: 200 }
        )
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            items: [
              {
                id: 'tinyUpload',
                snippet: { title: 'Young Rz - Mafiosa', channelTitle: 'Young Rz Fan', channelId: 'chSmall' },
                status: { embeddable: true, privacyStatus: 'public' },
                contentDetails: { duration: 'PT3M28S' },
                statistics: { viewCount: '95000' },
              },
              {
                id: 'lowViewsBigCh',
                snippet: { title: 'Young Rz - Mafiosa', channelTitle: 'Young Rz', channelId: 'chBig' },
                status: { embeddable: true, privacyStatus: 'public' },
                contentDetails: { duration: 'PT3M28S' },
                statistics: { viewCount: '12000' },
              },
              {
                id: 'officialHit',
                snippet: { title: 'Young Rz - Mafiosa (Clip Officiel)', channelTitle: 'Young Rz', channelId: 'chBig' },
                status: { embeddable: true, privacyStatus: 'public' },
                contentDetails: { duration: 'PT3M28S' },
                statistics: { viewCount: '4200000' },
              },
            ],
          }),
          { status: 200 }
        )
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            items: [
              { id: 'chSmall', statistics: { subscriberCount: '15000' } },
              { id: 'chBig', statistics: { subscriberCount: '850000' } },
            ],
          }),
          { status: 200 }
        )
      );

    const res = await searchYouTubeVideoIds('Mafiosa', 'Young Rz', 'AIzaTestKey123', undefined, 'TN', 208);
    expect(res.videoIds).toEqual(['officialHit']);
  });

  it('finds YouTube storytelling/podcast channels >100K subs (e.g. Abulsadiq) and fetches >70K-view episodes', async () => {
    vi.spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            items: [
              { id: { channelId: 'chAbul' } },
              { id: { channelId: 'chTiny' } },
            ],
          }),
          { status: 200 }
        )
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            items: [
              {
                id: 'chAbul',
                snippet: { title: 'Abulsadiq - ابو الصادق', thumbnails: { high: { url: 'https://img/abul.jpg' } } },
                statistics: { subscriberCount: '2400000', videoCount: '180' },
              },
              {
                id: 'chTiny',
                snippet: { title: 'Abulsadiq Clips Fan' },
                statistics: { subscriberCount: '4500', videoCount: '12' },
              },
            ],
          }),
          { status: 200 }
        )
      );

    const shows = await searchYouTubePodcastShows('Abulsadiq', 'AIzaTestKey123');
    expect(shows).toHaveLength(1);
    expect(shows[0].title).toBe('Abulsadiq - ابو الصادق');
    expect(shows[0].youtubeChannelId).toBe('chAbul');

    vi.spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            items: [{ id: { videoId: 'epBig' } }, { id: { videoId: 'epSmall' } }],
          }),
          { status: 200 }
        )
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            items: [
              {
                id: 'epBig',
                snippet: { title: 'قصة الدارك ويب', channelTitle: 'Abulsadiq - ابو الصادق', thumbnails: { high: { url: 'https://img/ep1.jpg' } } },
                status: { embeddable: true, privacyStatus: 'public' },
                contentDetails: { duration: 'PT28M10S' },
                statistics: { viewCount: '1200000' },
              },
              {
                id: 'epSmall',
                snippet: { title: 'Short Clip', channelTitle: 'Abulsadiq - ابو الصادق' },
                status: { embeddable: true, privacyStatus: 'public' },
                contentDetails: { duration: 'PT40S' },
                statistics: { viewCount: '5000' },
              },
            ],
          }),
          { status: 200 }
        )
      );

    const eps = await fetchYouTubePodcastEpisodes('chAbul', 'Abulsadiq - ابو الصادق', 'AIzaTestKey123');
    expect(eps).toHaveLength(1);
    expect(eps[0]).toMatchObject({
      title: 'قصة الدارك ويب',
      source: 'youtube',
      youtubeVideoId: 'epBig',
      duration: 1690,
    });
  });
});
