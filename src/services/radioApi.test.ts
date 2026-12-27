import { describe, it, expect, vi, afterEach } from 'vitest';
import { getTunisianRadioStations, searchRadioStations } from './radioApi';

afterEach(() => {
  vi.restoreAllMocks();
});

describe('radioApi', () => {
  it('returns HTTPS-only Tunisian radio stations as live Track items', async () => {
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
    expect(stations).toHaveLength(1);
    expect(stations[0]).toMatchObject({
      id: 'radio-st-1',
      title: 'Mosaique FM Tounsi',
      source: 'radio',
      isLive: true,
      streamUrl: 'https://radio.mosaiquefm.net/mosatounsi',
    });
  });

  it('searches global HTTPS radio stations by name or genre', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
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
    );

    const res = await searchRadioStations('lofi');
    expect(res).toHaveLength(1);
    expect(res[0].title).toBe('Lo-Fi Beats 24/7');
    expect(res[0].isLive).toBe(true);
  });
});
