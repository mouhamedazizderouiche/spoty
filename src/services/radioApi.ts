import type { Track } from '../types/music';
import { FALLBACK_ARTWORK } from './audiusApi';

const RADIO_BASE = 'https://de1.api.radio-browser.info/json';

export const INSTANT_TUNISIAN_STATIONS: Track[] = [
  {
    id: 'radio-tn-mosatounsi',
    title: 'Mosaique FM Tounsi',
    artist: 'Live 24/7 • Tunisian Music',
    artwork: FALLBACK_ARTWORK,
    duration: 0,
    genre: 'Tunisian',
    source: 'radio',
    isLive: true,
    isPreview: false,
    streamUrl: 'https://radio.mosaiquefm.net/mosatounsi',
  },
  {
    id: 'radio-tn-mosalive',
    title: 'Mosaique FM Live',
    artist: 'Live 24/7 • Tunisia',
    artwork: FALLBACK_ARTWORK,
    duration: 0,
    genre: 'Hits',
    source: 'radio',
    isLive: true,
    isPreview: false,
    streamUrl: 'https://radio.mosaiquefm.net/mosalive',
  },
  {
    id: 'radio-tn-mosagold',
    title: 'Mosaique FM Gold',
    artist: 'Live 24/7 • Classics',
    artwork: FALLBACK_ARTWORK,
    duration: 0,
    genre: 'Gold',
    source: 'radio',
    isLive: true,
    isPreview: false,
    streamUrl: 'https://radio.mosaiquefm.net/mosagold',
  },
  {
    id: 'radio-tn-mosatarab',
    title: 'Mosaique FM Tarab',
    artist: 'Live 24/7 • Arabic Tarab',
    artwork: FALLBACK_ARTWORK,
    duration: 0,
    genre: 'Tarab',
    source: 'radio',
    isLive: true,
    isPreview: false,
    streamUrl: 'https://radio.mosaiquefm.net/mosatarab',
  },
  {
    id: 'radio-tn-diwan',
    title: 'Diwan FM',
    artist: 'Live 24/7 • Tunisia',
    artwork: FALLBACK_ARTWORK,
    duration: 0,
    genre: 'Tunisian',
    source: 'radio',
    isLive: true,
    isPreview: false,
    streamUrl: 'https://streaming.diwanfm.net/stream',
  },
  {
    id: 'radio-tn-jawhara',
    title: 'Jawhara FM',
    artist: 'Live 24/7 • Tunisia',
    artwork: FALLBACK_ARTWORK,
    duration: 0,
    genre: 'Tunisian',
    source: 'radio',
    isLive: true,
    isPreview: false,
    streamUrl: 'https://streaming2.toutech.net/jawharafm',
  },
  {
    id: 'radio-tn-misk',
    title: 'Radio Misk',
    artist: 'Live 24/7 • Tunisia',
    artwork: FALLBACK_ARTWORK,
    duration: 0,
    genre: 'Music',
    source: 'radio',
    isLive: true,
    isPreview: false,
    streamUrl: 'https://live.misk.art/stream',
  },
];

interface RadioStationRaw {
  stationuuid: string;
  name?: string;
  url_resolved?: string;
  favicon?: string;
  tags?: string;
  country?: string;
  bitrate?: number;
}

function mapStation(raw: RadioStationRaw): Track | null {
  const url = (raw.url_resolved || '').trim();
  if (!url.startsWith('https://')) return null;

  const cleanName = (raw.name || 'Live Radio').trim();
  const artwork =
    raw.favicon && raw.favicon.startsWith('https://') ? raw.favicon : FALLBACK_ARTWORK;

  return {
    id: `radio-${raw.stationuuid}`,
    title: cleanName,
    artist: raw.country ? `Live Radio • ${raw.country}` : 'Live 24/7 Radio',
    artwork,
    duration: 0,
    genre: raw.tags ? raw.tags.split(',')[0].trim() || 'Live Radio' : 'Live Radio',
    source: 'radio',
    isLive: true,
    isPreview: false,
    streamUrl: url,
  };
}

export async function getRadioStationsByCountry(
  countryCode = 'TN',
  limit = 16,
  signal?: AbortSignal
): Promise<Track[]> {
  const code = countryCode.toUpperCase();
  try {
    const res = await fetch(
      `${RADIO_BASE}/stations/bycountrycodeexact/${encodeURIComponent(code)}?limit=30&order=votes&reverse=true&hidebroken=true`,
      { signal }
    );
    if (!res.ok) {
      return code === 'TN' ? INSTANT_TUNISIAN_STATIONS.slice(0, limit) : [];
    }
    const list = (await res.json()) as RadioStationRaw[];
    const seen = new Set<string>();
    const stations: Track[] = [];

    for (const item of Array.isArray(list) ? list : []) {
      const mapped = mapStation(item);
      if (!mapped) continue;
      const key = mapped.title.toLowerCase();
      if (seen.has(key)) continue;
      seen.add(key);
      stations.push(mapped);
      if (stations.length >= limit) break;
    }

    if (stations.length > 0) return stations;
    return code === 'TN' ? INSTANT_TUNISIAN_STATIONS.slice(0, limit) : [];
  } catch {
    return code === 'TN' ? INSTANT_TUNISIAN_STATIONS.slice(0, limit) : [];
  }
}

export async function getTunisianRadioStations(
  limit = 16,
  signal?: AbortSignal
): Promise<Track[]> {
  return getRadioStationsByCountry('TN', limit, signal);
}

export async function searchRadioStations(
  query: string,
  limit = 20,
  signal?: AbortSignal
): Promise<Track[]> {
  const q = query.trim();
  if (!q) return [];

  const url = new URL(`${RADIO_BASE}/stations/search`);
  url.searchParams.set('name', q);
  url.searchParams.set('limit', '30');
  url.searchParams.set('order', 'votes');
  url.searchParams.set('reverse', 'true');
  url.searchParams.set('hidebroken', 'true');

  const res = await fetch(url.toString(), { signal });
  if (!res.ok) {
    throw new Error(`Radio search error (${res.status})`);
  }
  const list = (await res.json()) as RadioStationRaw[];
  return (Array.isArray(list) ? list : [])
    .map(mapStation)
    .filter((t): t is Track => t !== null)
    .slice(0, limit);
}
