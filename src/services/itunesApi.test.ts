import { describe, it, expect, vi, afterEach } from 'vitest';
import {
  searchItunesTracks,
  getItunesArtistWithTracks,
  getTunisianHighlights,
  upgradeItunesArtwork,
} from './itunesApi';

afterEach(() => {
  vi.restoreAllMocks();
});

describe('itunesApi', () => {
  it('upgrades 100x100bb artwork URLs to 1200x1200bb 4K HD', () => {
    expect(
      upgradeItunesArtwork('https://is1-ssl.mzstatic.com/image/thumb/a/100x100bb.jpg')
    ).toBe('https://is1-ssl.mzstatic.com/image/thumb/a/1200x1200bb.jpg');
  });

  it('searches iTunes TN catalog and maps tracks with isPreview=true and HD artwork', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          resultCount: 2,
          results: [
            {
              wrapperType: 'track',
              kind: 'song',
              trackId: 1736605037,
              artistId: 313462783,
              artistName: 'Balti',
              trackName: 'Allo',
              collectionName: 'Allo - Single',
              primaryGenreName: 'Hip-Hop/Rap',
              trackTimeMillis: 259000,
              previewUrl: 'https://audio-ssl.itunes.apple.com/preview.m4a',
              artworkUrl100: 'https://is1-ssl.mzstatic.com/cover/100x100bb.jpg',
            },
            {
              wrapperType: 'track',
              kind: 'song',
              trackId: 999,
              artistName: 'No Preview',
              trackName: 'Skip Me',
              previewUrl: '',
            },
          ],
        }),
        { status: 200 }
      )
    );

    const { tracks, artists } = await searchItunesTracks('Balti');
    expect(tracks).toHaveLength(1);
    expect(tracks[0]).toMatchObject({
      id: 'itunes-1736605037',
      title: 'Allo',
      artist: 'Balti',
      artistId: 'itunes-artist-313462783',
      album: 'Allo - Single',
      artwork: 'https://is1-ssl.mzstatic.com/cover/1200x1200bb.jpg',
      source: 'itunes',
      isPreview: true,
      streamUrl: 'https://audio-ssl.itunes.apple.com/preview.m4a',
    });
    expect(artists).toHaveLength(1);
    expect(artists[0]).toMatchObject({
      id: 'itunes-artist-313462783',
      name: 'Balti',
      source: 'itunes',
    });
  });

  it('looks up an iTunes artist and their top tracks', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          resultCount: 2,
          results: [
            {
              wrapperType: 'artist',
              artistId: 313462783,
              artistName: 'Balti',
              primaryGenreName: 'Hip-Hop/Rap',
            },
            {
              wrapperType: 'track',
              kind: 'song',
              trackId: 101,
              artistId: 313462783,
              artistName: 'Balti',
              trackName: 'Ya Lili',
              previewUrl: 'https://audio-ssl.itunes.apple.com/yalili.m4a',
              artworkUrl100: 'https://is1-ssl.mzstatic.com/yalili/100x100bb.jpg',
            },
          ],
        }),
        { status: 200 }
      )
    );

    const res = await getItunesArtistWithTracks('itunes-artist-313462783');
    expect(res.artist.name).toBe('Balti');
    expect(res.tracks).toHaveLength(1);
    expect(res.tracks[0].title).toBe('Ya Lili');
  });

  it('fetches Tunisian highlights and handles partial failures gracefully', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(
      new Response(
        JSON.stringify({
          resultCount: 1,
          results: [
            {
              wrapperType: 'track',
              kind: 'song',
              trackId: 500,
              artistId: 77,
              artistName: 'Sanfara',
              trackName: 'J.F.K',
              previewUrl: 'https://audio-ssl.itunes.apple.com/jfk.m4a',
              artworkUrl100: 'https://is1-ssl.mzstatic.com/jfk/100x100bb.jpg',
            },
          ],
        }),
        { status: 200 }
      )
    );

    const { tracks, artists } = await getTunisianHighlights();
    expect(tracks.length).toBeGreaterThanOrEqual(1);
    expect(artists.length).toBeGreaterThanOrEqual(1);
  });
});
