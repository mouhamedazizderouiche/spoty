import type { Track } from '../types/music';

const RADIO_MIRRORS = [
  'https://de1.api.radio-browser.info/json',
  'https://fi1.api.radio-browser.info/json',
  'https://all.api.radio-browser.info/json',
];

interface BrandTheme {
  match: RegExp;
  bg1: string;
  bg2: string;
  accent: string;
  badge: string;
}

const KNOWN_STATION_THEMES: BrandTheme[] = [
  { match: /mosaique/i, bg1: '#be123c', bg2: '#4c0519', accent: '#fb7185', badge: 'MOSAIQUE' },
  { match: /jawhara/i, bg1: '#0284c7', bg2: '#082f49', accent: '#38bdf8', badge: 'JAWHARA' },
  { match: /\bifm\b/i, bg1: '#ea580c', bg2: '#431407', accent: '#fb923c', badge: 'IFM' },
  { match: /express/i, bg1: '#2563eb', bg2: '#172554', accent: '#60a5fa', badge: 'EXPRESS' },
  { match: /diwan/i, bg1: '#7c3aed', bg2: '#2e1065', accent: '#c084fc', badge: 'DIWAN' },
  { match: /shems/i, bg1: '#d97706', bg2: '#451a03', accent: '#fbbf24', badge: 'SHEMS' },
  { match: /sabra/i, bg1: '#16a34a', bg2: '#052e16', accent: '#4ade80', badge: 'SABRA' },
  { match: /zitouna/i, bg1: '#15803d', bg2: '#052e16', accent: '#34d399', badge: 'ZITOUNA' },
  { match: /knooz/i, bg1: '#b45309', bg2: '#451a03', accent: '#fcd34d', badge: 'KNOOZ' },
  { match: /radio\s*med|\bmed\b/i, bg1: '#0891b2', bg2: '#083344', accent: '#22d3ee', badge: 'MED FM' },
  { match: /misk/i, bg1: '#db2777', bg2: '#500724', accent: '#f472b6', badge: 'MISK' },
  { match: /nationale/i, bg1: '#dc2626', bg2: '#450a0a', accent: '#f87171', badge: 'TN NAT' },
  { match: /\brtci\b/i, bg1: '#4338ca', bg2: '#1e1b4b', accent: '#818cf8', badge: 'RTCI' },
  { match: /jeunes/i, bg1: '#0d9488', bg2: '#042f2e', accent: '#2dd4bf', badge: 'JEUNES' },
  { match: /cap\s*fm/i, bg1: '#0369a1', bg2: '#0c4a6e', accent: '#7dd3fc', badge: 'CAP FM' },
  { match: /oasis/i, bg1: '#65a30d', bg2: '#1a2e05', accent: '#a3e635', badge: 'OASIS' },
  { match: /skyrock|nrj|fun\s*radio|mou[v']/i, bg1: '#dc2626', bg2: '#18181b', accent: '#ef4444', badge: 'FM' },
];

const FALLBACK_PALETTES: [string, string, string][] = [
  ['#15803d', '#052e16', '#1ed760'],
  ['#1d4ed8', '#172554', '#60a5fa'],
  ['#9333ea', '#3b0764', '#c084fc'],
  ['#be123c', '#4c0519', '#fb7185'],
  ['#0f766e', '#042f2e', '#2dd4bf'],
  ['#b45309', '#451a03', '#fbbf24'],
  ['#4f46e5', '#1e1b4b', '#818cf8'],
  ['#0369a1', '#082f49', '#38bdf8'],
];

function escapeXml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function hashName(str: string): number {
  let h = 0;
  for (let i = 0; i < str.length; i++) {
    h = (h * 31 + str.charCodeAt(i)) | 0;
  }
  return Math.abs(h);
}

function buildMonogram(name: string): string {
  const words = name
    .replace(/[^a-zA-Z0-9\u0600-\u06FF\s]/g, ' ')
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (words.length === 0) return 'FM';
  if (words.length === 1) return words[0].slice(0, 4).toUpperCase();
  const initials = words
    .slice(0, 3)
    .map((w) => w[0])
    .join('')
    .toUpperCase();
  return initials.length >= 2 ? initials : words[0].slice(0, 3).toUpperCase();
}

/**
 * Generates a razor-sharp 512x512 branded FM Radio logo SVG data URI.
 * Used when a station has no HTTPS favicon or when an external logo fails to load.
 */
export function createRadioLogoSvg(name: string, genre = 'Live FM'): string {
  const cleanName = name.trim() || 'Live Radio';
  const matched = KNOWN_STATION_THEMES.find((t) => t.match.test(cleanName));
  const [bg1, bg2, accent] = matched
    ? [matched.bg1, matched.bg2, matched.accent]
    : FALLBACK_PALETTES[hashName(cleanName) % FALLBACK_PALETTES.length];

  const badgeText = matched ? matched.badge : buildMonogram(cleanName);
  const displayTitle =
    cleanName.length > 20 ? `${cleanName.slice(0, 19).trimEnd()}…` : cleanName;
  const sub = (genre || 'Live FM').slice(0, 18).toUpperCase();

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">
  <defs>
    <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="${bg1}"/>
      <stop offset="100%" stop-color="${bg2}"/>
    </linearGradient>
    <radialGradient id="glow" cx="50%" cy="38%" r="55%">
      <stop offset="0%" stop-color="${accent}" stop-opacity="0.42"/>
      <stop offset="100%" stop-color="${bg2}" stop-opacity="0"/>
    </radialGradient>
  </defs>
  <rect width="512" height="512" fill="url(#bg)"/>
  <rect width="512" height="512" fill="url(#glow)"/>
  <g fill="none" stroke="${accent}" stroke-linecap="round" opacity="0.28">
    <path d="M124 220 A140 140 0 0 1 388 220" stroke-width="14"/>
    <path d="M164 235 A98 98 0 0 1 348 235" stroke-width="14"/>
    <path d="M204 250 A56 56 0 0 1 308 250" stroke-width="14"/>
  </g>
  <rect x="64" y="154" width="384" height="148" rx="34" fill="#000000" fill-opacity="0.34" stroke="#ffffff" stroke-opacity="0.2" stroke-width="3"/>
  <text x="256" y="246" text-anchor="middle" fill="#ffffff" font-family="-apple-system,BlinkMacSystemFont,Segoe UI,Roboto,Arial,sans-serif" font-size="${badgeText.length > 5 ? 56 : 74}" font-weight="900" letter-spacing="2">${escapeXml(badgeText)}</text>
  <text x="256" y="366" text-anchor="middle" fill="#ffffff" font-family="-apple-system,BlinkMacSystemFont,Segoe UI,Roboto,Arial,sans-serif" font-size="34" font-weight="800">${escapeXml(displayTitle)}</text>
  <rect x="166" y="396" width="180" height="44" rx="22" fill="${accent}" fill-opacity="0.22" stroke="${accent}" stroke-opacity="0.65" stroke-width="2"/>
  <circle cx="194" cy="418" r="7" fill="${accent}"/>
  <text x="266" y="426" text-anchor="middle" fill="#ffffff" font-family="-apple-system,BlinkMacSystemFont,Segoe UI,Roboto,Arial,sans-serif" font-size="20" font-weight="800" letter-spacing="1.5">${escapeXml(sub)}</text>
</svg>`;

  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}

function makeCuratedStation(
  id: string,
  title: string,
  artist: string,
  genre: string,
  streamUrl: string
): Track {
  return {
    id,
    title,
    artist,
    artwork: createRadioLogoSvg(title, genre),
    duration: 0,
    genre,
    source: 'radio',
    isLive: true,
    isPreview: false,
    streamUrl,
  };
}

export const INSTANT_TUNISIAN_STATIONS: Track[] = [
  makeCuratedStation(
    'radio-tn-ifm',
    'IFM 100.6 Tunisia',
    'Live 24/7 • Tunis, Tunisia',
    'Tunisian',
    'https://live.ifm.tn/radio/8000/ifmlive'
  ),
  makeCuratedStation(
    'radio-tn-mosalive',
    'Mosaique FM Live',
    'Live 24/7 • Tunisia',
    'Hits',
    'https://radio.mosaiquefm.net/mosalive'
  ),
  makeCuratedStation(
    'radio-tn-jawhara',
    'Jawhara FM',
    'Live 24/7 • Sousse, Tunisia',
    'Tunisian',
    'https://streaming2.toutech.net/jawharafm'
  ),
  makeCuratedStation(
    'radio-tn-diwan',
    'Diwan FM',
    'Live 24/7 • Sfax, Tunisia',
    'Tunisian',
    'https://streaming.diwanfm.net/stream'
  ),
  makeCuratedStation(
    'radio-tn-express',
    'Express FM',
    'Live 24/7 • Tunis, Tunisia',
    'News & Music',
    'https://expressfm.ice.infomaniak.ch/expressfm-64.mp3'
  ),
  makeCuratedStation(
    'radio-tn-mosatounsi',
    'Mosaique FM Tounsi',
    'Live 24/7 • Tunisian Music',
    'Tunisian',
    'https://radio.mosaiquefm.net/mosatounsi'
  ),
  makeCuratedStation(
    'radio-tn-mosagold',
    'Mosaique FM Gold',
    'Live 24/7 • Classics',
    'Gold',
    'https://radio.mosaiquefm.net/mosagold'
  ),
  makeCuratedStation(
    'radio-tn-mosatarab',
    'Mosaique FM Tarab',
    'Live 24/7 • Arabic Tarab',
    'Tarab',
    'https://radio.mosaiquefm.net/mosatarab'
  ),
  makeCuratedStation(
    'radio-tn-mosadj',
    'Mosaique FM DJ',
    'Live 24/7 • Club & Mix',
    'DJ Mix',
    'https://radio.mosaiquefm.net/mosadj'
  ),
  makeCuratedStation(
    'radio-tn-sabra',
    'Sabra FM',
    'Live 24/7 • Kairouan, Tunisia',
    'Tunisian',
    'https://manager5.streamradio.fr:1905/stream'
  ),
  makeCuratedStation(
    'radio-tn-zitouna',
    'Zitouna FM',
    'Live 24/7 • Tunisia',
    'Quran & Culture',
    'https://radio.radiotunisienne.tn/radiozaitouna'
  ),
  makeCuratedStation(
    'radio-tn-misk',
    'Radio Misk',
    'Live 24/7 • Tunis, Tunisia',
    'Indie & Music',
    'https://live.misk.art/stream'
  ),
  makeCuratedStation(
    'radio-tn-nationale',
    'Radio Nationale',
    'Live 24/7 • Tunisia',
    'National',
    'https://radio.radiotunisienne.tn/nationale'
  ),
  makeCuratedStation(
    'radio-tn-rtci',
    'RTCI Tunisia',
    'Live 24/7 • International',
    'Culture & Jazz',
    'https://radio.radiotunisienne.tn/rtci'
  ),
  makeCuratedStation(
    'radio-tn-jeunes',
    'Radio Jeunes',
    'Live 24/7 • Tunisia',
    'Youth & Hits',
    'https://radio.radiotunisienne.tn/jeunes'
  ),
  makeCuratedStation(
    'radio-tn-monastir',
    'Radio Monastir',
    'Live 24/7 • Monastir, Tunisia',
    'Regional',
    'https://radio.radiotunisienne.tn/monastir'
  ),
  makeCuratedStation(
    'radio-tn-knooz',
    'KnOOz FM',
    'Live 24/7 • Sousse, Tunisia',
    'Hits',
    'https://streaming.knoozfm.net:8000/knoozfm'
  ),
  makeCuratedStation(
    'radio-tn-radiomed',
    'Radio Med Tunisia',
    'Live 24/7 • Nabeul, Tunisia',
    'Pop & Hits',
    'https://stream6.tanitweb.com/radiomed'
  ),
  makeCuratedStation(
    'radio-tn-capfm',
    'Cap FM',
    'Live 24/7 • Cap Bon, Tunisia',
    'Tunisian',
    'https://stream6.tanitweb.com/capfm'
  ),
  makeCuratedStation(
    'radio-tn-babnet',
    'Babnet Tunisie',
    'Live 24/7 • Tunisia',
    'Tunisian',
    'https://radio.babnet.net/?type=https'
  ),
  makeCuratedStation(
    'radio-tn-alhayet',
    'AlHayet FM',
    'Live 24/7 • Kairouan, Tunisia',
    'Tunisian',
    'https://manager8.streamradio.fr:2885/stream'
  ),
  makeCuratedStation(
    'radio-tn-elyssa',
    'Radio Elyssa',
    'Live 24/7 • Tunisia',
    'Music & Hits',
    'https://tv.elyssatv.com/radio/live.mp3'
  ),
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

function normalizeStationKey(name: string): string {
  return name
    .toLowerCase()
    .replace(/[^a-z0-9\u0600-\u06FF]+/g, ' ')
    .trim();
}

function mapStation(raw: RadioStationRaw): Track | null {
  const url = (raw.url_resolved || '').trim();
  if (!url.startsWith('https://')) return null;

  const cleanName = (raw.name || 'Live Radio').trim();
  const genre = raw.tags ? raw.tags.split(',')[0].trim() || 'Live Radio' : 'Live Radio';
  const rawFavicon = (raw.favicon || '').trim();
  const artwork = rawFavicon.startsWith('https://')
    ? rawFavicon
    : createRadioLogoSvg(cleanName, genre);

  return {
    id: `radio-${raw.stationuuid}`,
    title: cleanName,
    artist: raw.country ? `Live Radio • ${raw.country}` : 'Live 24/7 Radio',
    artwork,
    duration: 0,
    genre,
    source: 'radio',
    isLive: true,
    isPreview: false,
    streamUrl: url,
  };
}

async function fetchRadioBrowserJson(
  pathAndQuery: string,
  signal?: AbortSignal
): Promise<RadioStationRaw[]> {
  let lastError: unknown = null;
  for (const base of RADIO_MIRRORS) {
    try {
      const res = await fetch(`${base}${pathAndQuery}`, { signal });
      if (!res.ok) {
        lastError = new Error(`Radio Browser HTTP ${res.status}`);
        continue;
      }
      const data = (await res.json()) as RadioStationRaw[];
      if (Array.isArray(data)) {
        return data;
      }
    } catch (err) {
      if (signal?.aborted) throw err;
      lastError = err;
    }
  }
  throw lastError instanceof Error ? lastError : new Error('All Radio Browser mirrors failed');
}

export async function getRadioStationsByCountry(
  countryCode = 'TN',
  limit = 100,
  signal?: AbortSignal
): Promise<Track[]> {
  const code = countryCode.toUpperCase();
  const seen = new Set<string>();
  const stations: Track[] = [];
  let apiStations: Track[] = [];

  try {
    const list = await fetchRadioBrowserJson(
      `/stations/bycountrycodeexact/${encodeURIComponent(code)}?limit=200&order=votes&reverse=true&hidebroken=true`,
      signal
    );

    for (const item of list) {
      const mapped = mapStation(item);
      if (!mapped) continue;
      apiStations.push(mapped);
    }
  } catch {
    // Fall through to curated stations when offline or Radio Browser mirrors are unreachable
  }

  // For Tunisia, put iconic Tunisian FM stations FIRST (IFM, Mosaique, Jawhara, Diwan, Express,
  // Sabra, Zitouna, Misk, Nationale, RTCI...) and enrich them with real HTTPS favicons from the live API
  if (code === 'TN') {
    for (const curated of INSTANT_TUNISIAN_STATIONS) {
      const key = normalizeStationKey(curated.title);
      const apiMatch = apiStations.find((a) => {
        const ak = normalizeStationKey(a.title);
        return ak === key || ak.includes(key) || key.includes(ak);
      });
      seen.add(key);
      if (apiMatch) seen.add(normalizeStationKey(apiMatch.title));
      stations.push(
        apiMatch && apiMatch.artwork.startsWith('https://')
          ? { ...curated, artwork: apiMatch.artwork }
          : curated
      );
      if (stations.length >= limit) return stations;
    }
  }

  // Append all remaining live Radio Browser stations (up to 100 total)
  for (const mapped of apiStations) {
    const key = normalizeStationKey(mapped.title);
    if (!key || seen.has(key)) continue;
    seen.add(key);
    stations.push(mapped);
    if (stations.length >= limit) break;
  }

  return stations;
}

export async function getTunisianRadioStations(
  limit = 100,
  signal?: AbortSignal
): Promise<Track[]> {
  return getRadioStationsByCountry('TN', limit, signal);
}

export async function searchRadioStations(
  query: string,
  limit = 40,
  signal?: AbortSignal
): Promise<Track[]> {
  const q = query.trim();
  if (!q) return [];

  const qLower = q.toLowerCase();
  const seen = new Set<string>();
  const results: Track[] = [];

  const addUnique = (track: Track) => {
    const key = normalizeStationKey(track.title);
    if (!key || seen.has(key)) return;
    seen.add(key);
    results.push(track);
  };

  // Search Radio Browser by station name first
  try {
    const params = new URLSearchParams({
      name: q,
      limit: '60',
      order: 'votes',
      reverse: 'true',
      hidebroken: 'true',
    });
    const list = await fetchRadioBrowserJson(`/stations/search?${params.toString()}`, signal);
    for (const item of list) {
      const mapped = mapStation(item);
      if (mapped) addUnique(mapped);
    }

    // Also search by genre/tag when name search returns few stations (e.g. "tarab", "rap", "quran")
    if (results.length < 8) {
      const tagParams = new URLSearchParams({
        tag: q,
        limit: '30',
        order: 'votes',
        reverse: 'true',
        hidebroken: 'true',
      });
      const tagList = await fetchRadioBrowserJson(
        `/stations/search?${tagParams.toString()}`,
        signal
      ).catch(() => [] as RadioStationRaw[]);
      for (const item of tagList) {
        const mapped = mapStation(item);
        if (mapped) addUnique(mapped);
      }
    }
  } catch {
    // Fall back to curated local station matches
  }

  // Merge matching curated Tunisian stations so iconic stations are always searchable
  for (const curated of INSTANT_TUNISIAN_STATIONS) {
    if (
      curated.title.toLowerCase().includes(qLower) ||
      curated.artist.toLowerCase().includes(qLower) ||
      (curated.genre || '').toLowerCase().includes(qLower)
    ) {
      addUnique(curated);
    }
  }

  return results.slice(0, limit);
}
