import type { Track } from '../types/music';
import { FALLBACK_ARTWORK } from './audiusApi';

const RADIO_BASE = 'https://de1.api.radio-browser.info/json';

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
  // Require HTTPS so iOS Safari PWA never blocks mixed-content audio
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

export async function getTunisianRadioStations(
  limit = 16,
  signal?: AbortSignal
): Promise<Track[]> {
  const res = await fetch(
    `${RADIO_BASE}/stations/bycountrycodeexact/TN?limit=40&order=votes&reverse=true&hidebroken=true`,
    { signal }
  );
  if (!res.ok) {
    throw new Error(`Radio API error (${res.status})`);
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

  return stations;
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
  url.searchParams.set('limit', '35');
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
