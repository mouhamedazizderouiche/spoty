import { describe, it, expect, vi, afterEach } from 'vitest';
import { getAnyArtistWithTracks } from './musicCatalog';
import * as deezerApi from './deezerApi';
import * as itunesApi from './itunesApi';
import * as audiusApi from './audiusApi';

afterEach(() => {
  vi.restoreAllMocks();
});

describe('musicCatalog.getAnyArtistWithTracks', () => {
  it('still returns artist tracks from iTunes/Audius if primary Deezer lookup fails', async () => {
    vi.spyOn(deezerApi, 'getDeezerArtistWithTracks').mockRejectedValueOnce(
      new Error('Deezer JSONP blocked')
    );
    vi.spyOn(deezerApi, 'searchDeezerCatalog').mockRejectedValueOnce(
      new Error('Deezer JSONP blocked')
    );
    vi.spyOn(itunesApi, 'searchItunesTracks').mockResolvedValue({
      tracks: [
        {
          id: 'itunes-1',
          title: 'Bande organisée',
          artist: 'Jul',
          artwork: '',
          duration: 30,
          source: 'itunes',
          isPreview: true,
          streamUrl: 'https://example.com/jul.m4a',
        },
      ],
      artists: [],
    });
    vi.spyOn(audiusApi, 'searchCatalog').mockResolvedValueOnce({
      tracks: [],
      artists: [],
      playlists: [],
    });

    const res = await getAnyArtistWithTracks('deezer-artist-1191615', 'Jul');
    expect(res.artist.name).toBe('Jul');
    expect(res.tracks.length).toBeGreaterThanOrEqual(1);
    expect(res.tracks[0].title).toBe('Bande organisée');
  });
});
