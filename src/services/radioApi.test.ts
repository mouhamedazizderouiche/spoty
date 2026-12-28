import { describe, it, expect, vi, afterEach } from 'vitest';
import {
  createRadioLogoSvg,
  getRadioStationsByCountry,
  getTunisianRadioStations,
  searchRadioStations,
} from './radioApi';

afterEach(() => {
  vi.restoreAllMocks();
});

describe('radioApi', () => {
  it('returns HTTPS-only Tunisian radio stations merged with curated Tunisian stations', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      new Response(
        JSON.stringify([
          {
            stationuuid: 'st-1',
            name: 'Mosaique FM Tounsi',
            url_resolved: 'https://radio.mosaiquefm.net/mosatounsi',
            favicon: 'https://radio.mosaiquefm.net/logo.png',
            tags: 'tunisian,music,arabic',
            country: 'Tunisia',
          },
          {
            stationuuid: 'st-2',
            name: 'Insecure HTTP Station',
            url_resolved: 'http://insecure.example/stream',
            favicon: '',
            tags: 'pop',
            country: 'Tunisia',
          },
        ]),
        { status: 200 }
      )
    );

    const stations = await getTunisianRadioStations();
    expect(stations.some((s) => s.title === 'Insecure HTTP Station')).toBe(false);
    // Iconic Tunisian stations like IFM 100.6 are right at the front
    expect(stations[0].title).toContain('IFM');
    expect(stations[0].artwork.startsWith('data:image/svg+xml')).toBe(true);
    // Matching live API station enriches the curated entry with its real HTTPS logo
    const mosaTounsi = stations.find((s) => s.title === 'Mosaique FM Tounsi');
    expect(mosaTounsi).toMatchObject({
      title: 'Mosaique FM Tounsi',
      source: 'radio',
      isLive: true,
      artwork: 'https://radio.mosaiquefm.net/logo.png',
      streamUrl: 'https://radio.mosaiquefm.net/mosatounsi',
    });
    const jawhara = stations.find((s) => s.title === 'Jawhara FM');
    expect(jawhara).toBeDefined();
    expect(jawhara?.artwork.startsWith('data:image/svg+xml')).toBe(true);
  });

  it('generates a branded SVG logo when a station has no HTTPS favicon', async () => {
    vi.spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify([
            {
              stationuuid: 'st-9',
              name: 'Lo-Fi Beats 24/7',
              url_resolved: 'https://lofi.example/live.mp3',
              favicon: '',
              tags: 'lofi,chill',
              country: 'France',
            },
          ]),
          { status: 200 }
        )
      )
      .mockResolvedValueOnce(new Response(JSON.stringify([]), { status: 200 }));

    const res = await searchRadioStations('lofi');
    expect(res).toHaveLength(1);
    expect(res[0].title).toBe('Lo-Fi Beats 24/7');
    expect(res[0].isLive).toBe(true);
    expect(res[0].artwork.startsWith('data:image/svg+xml')).toBe(true);
    expect(createRadioLogoSvg('IFM Tunisia', 'Tunisian')).toContain('IFM');
  });

  it('fails over to a backup Radio Browser mirror when the primary mirror errors', async () => {
    vi.spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(new Response('mirror down', { status: 503 }))
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify([
            {
              stationuuid: 'fr-1',
              name: 'Skyrock FM',
              url_resolved: 'https://icecast.skyrock.net/s/natio_mp3_128k',
              favicon: '',
              tags: 'rap,hiphop',
              country: 'France',
            },
          ]),
          { status: 200 }
        )
      );

    const res = await getRadioStationsByCountry('FR');
    expect(res).toHaveLength(1);
    expect(res[0].title).toBe('Skyrock FM');
    expect(res[0].artwork.startsWith('data:image/svg+xml')).toBe(true);
  });
});
