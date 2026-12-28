import { describe, it, expect, vi, afterEach } from 'vitest';
import {
  fetchPodcastEpisodes,
  parsePodcastDuration,
  searchPodcasts,
} from './podcastApi';

afterEach(() => {
  vi.restoreAllMocks();
});

describe('podcastApi', () => {
  it('parses HH:MM:SS, MM:SS, and numeric podcast durations', () => {
    expect(parsePodcastDuration('1:02:05')).toBe(3725);
    expect(parsePodcastDuration('24:10')).toBe(1450);
    expect(parsePodcastDuration('1800')).toBe(1800);
  });

  it('searches podcasts via free multi-storefront iTunes Podcast API', async () => {
    vi.spyOn(globalThis, 'fetch').mockImplementation(async () =>
      new Response(
        JSON.stringify({
          results: [
            {
              collectionId: 1541601477,
              collectionName: 'خرافات',
              artistName: 'BBC Arabic Radio',
              artworkUrl600: 'https://example.com/art600.jpg',
              feedUrl: 'https://podcasts.files.bbci.co.uk/p08z9x26.rss',
              primaryGenreName: 'Stories',
              trackCount: 42,
            },
          ],
        }),
        { status: 200 }
      )
    );

    const shows = await searchPodcasts('قصص', 'TN');
    expect(shows).toHaveLength(1);
    expect(shows[0]).toMatchObject({
      id: 'podcast-1541601477',
      title: 'خرافات',
      author: 'BBC Arabic Radio',
      feedUrl: 'https://podcasts.files.bbci.co.uk/p08z9x26.rss',
    });
  });

  it('extracts playable full-length MP3 episodes from RSS XML', async () => {
    const sampleRss = `<?xml version="1.0" encoding="UTF-8"?>
      <rss version="2.0" xmlns:itunes="http://www.itunes.com/dtds/podcast-1.0.dtd">
        <channel>
          <item>
            <title><![CDATA[Episode 1 — Tunis Night Stories]]></title>
            <enclosure url="https://cdn.example.com/ep1.mp3" type="audio/mpeg" />
            <itunes:duration>32:15</itunes:duration>
            <pubDate>Mon, 20 Oct 2026 10:00:00 GMT</pubDate>
          </item>
        </channel>
      </rss>`;

    vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(new Response(sampleRss, { status: 200 }));

    const episodes = await fetchPodcastEpisodes({
      id: 'podcast-1',
      title: 'Tunis Stories',
      author: 'Host',
      artwork: 'https://example.com/cover.jpg',
      feedUrl: 'https://example.com/feed.rss',
    });

    expect(episodes).toHaveLength(1);
    expect(episodes[0]).toMatchObject({
      title: 'Episode 1 — Tunis Night Stories',
      source: 'podcast',
      isPreview: false,
      isLive: false,
      duration: 1935,
      streamUrl: 'https://cdn.example.com/ep1.mp3',
    });
  });
});
