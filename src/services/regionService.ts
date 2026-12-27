export interface RegionProfile {
  code: string;
  name: string;
  flag: string;
  headline: string;
  seedArtists: string[];
  playlistMoods: { label: string; query: string }[];
}

export const SUPPORTED_REGIONS: RegionProfile[] = [
  {
    code: 'TN',
    name: 'Tunisia',
    flag: '🇹🇳',
    headline: 'Tunisian & Maghreb Hits',
    seedArtists: ['Balti', 'Samara', 'Sanfara', 'Nordo', 'Young Rz', 'A.L.A', 'Ktyb', 'JenJoon'],
    playlistMoods: [
      { label: 'Tunisia Rap Top Mix', query: 'Sanfara Samara Balti Young Rz' },
      { label: 'Tunisian Night Drive', query: 'Nordo A.L.A Ktyb' },
      { label: 'Maghreb & French Rap', query: 'PNL Jul ElGrandeToto' },
    ],
  },
  {
    code: 'FR',
    name: 'France',
    flag: '🇫🇷',
    headline: 'French Rap & Hits',
    seedArtists: ['Jul', 'PNL', 'Ninho', 'Damso', 'Gims', 'Aya Nakamura', 'Tiakola', 'SDM'],
    playlistMoods: [
      { label: 'Rap Français Top Mix', query: 'Jul PNL Ninho Damso' },
      { label: 'Marseille & Paris Vibes', query: 'SCH Tiakola SDM' },
      { label: 'Cloud Rap Chill', query: 'PNL Hamza Laylow' },
    ],
  },
  {
    code: 'MA',
    name: 'Morocco',
    flag: '🇲🇦',
    headline: 'Moroccan Rap & Hits',
    seedArtists: ['ElGrandeToto', 'Tagne', 'Draganov', 'Dizzy DROS', 'Inkonnu', 'Saad Lamjarred'],
    playlistMoods: [
      { label: 'Morocco Rap Mix', query: 'ElGrandeToto Tagne Draganov' },
      { label: 'Casablanca Night Drive', query: 'Dizzy DROS Inkonnu Stormy' },
    ],
  },
  {
    code: 'DZ',
    name: 'Algeria',
    flag: '🇩🇿',
    headline: 'Algerian Rap & Raï',
    seedArtists: ['Soolking', 'Didine Canon 16', 'Cheb Khaled', 'Flipp', 'Cheb Bilal', 'Djalil Palermo'],
    playlistMoods: [
      { label: 'Algeria Rap & Raï Mix', query: 'Soolking Didine Canon 16' },
      { label: 'Classic Raï Gold', query: 'Cheb Khaled Cheb Hasni' },
    ],
  },
  {
    code: 'EG',
    name: 'Egypt',
    flag: '🇪🇬',
    headline: 'Egyptian Trap & Pop',
    seedArtists: ['Wegz', 'Marwan Pablo', 'Amr Diab', 'Marwan Moussa', 'Cairokee', 'Afroto'],
    playlistMoods: [
      { label: 'Egypt Trap Top Mix', query: 'Wegz Marwan Pablo Afroto' },
      { label: 'Cairo Hits', query: 'Amr Diab Tamer Hosny' },
    ],
  },
  {
    code: 'SA',
    name: 'Saudi Arabia',
    flag: '🇸🇦',
    headline: 'Khaleeji & Arabic Hits',
    seedArtists: ['Abdul Majeed Abdullah', 'Mohammed Abdu', 'Rashed Al Majid', 'Ayed', 'Dalia Mubarak'],
    playlistMoods: [
      { label: 'Khaleeji Top Mix', query: 'Ayed Rashed Al Majid' },
      { label: 'Arabic Chill', query: 'Fairuz Amr Diab' },
    ],
  },
  {
    code: 'US',
    name: 'United States',
    flag: '🇺🇸',
    headline: 'US Hip-Hop & Top Hits',
    seedArtists: ['Drake', 'The Weeknd', 'Travis Scott', 'Kendrick Lamar', 'Future', 'SZA'],
    playlistMoods: [
      { label: 'US Hip-Hop Mix', query: 'Drake Travis Scott Kendrick Lamar' },
      { label: 'Late Night R&B', query: 'The Weeknd SZA Frank Ocean' },
    ],
  },
  {
    code: 'GB',
    name: 'United Kingdom',
    flag: '🇬🇧',
    headline: 'UK Rap & Top Hits',
    seedArtists: ['Central Cee', 'Dave', 'Stormzy', 'Dua Lipa', 'Adele', 'Skepta'],
    playlistMoods: [
      { label: 'UK Drill & Rap Mix', query: 'Central Cee Dave Stormzy' },
      { label: 'London Hits', query: 'Dua Lipa Raye' },
    ],
  },
  {
    code: 'DE',
    name: 'Germany',
    flag: '🇩🇪',
    headline: 'Deutschrap & Hits',
    seedArtists: ['Apache 207', 'RAF Camora', 'Bonez MC', 'Luciano', 'Ayliva', 'Ufo361'],
    playlistMoods: [
      { label: 'Deutschrap Mix', query: 'Apache 207 Luciano RAF Camora' },
    ],
  },
  {
    code: 'IT',
    name: 'Italy',
    flag: '🇮🇹',
    headline: 'Italian Rap & Hits',
    seedArtists: ['Sfera Ebbasta', 'Geolier', 'Lazza', 'Ghali', 'Shiva', 'Blanco'],
    playlistMoods: [
      { label: 'Italian Trap Mix', query: 'Sfera Ebbasta Geolier Lazza' },
    ],
  },
];

const REGION_MAP = new Map<string, RegionProfile>(SUPPORTED_REGIONS.map((r) => [r.code, r]));

const TIMEZONE_TO_COUNTRY: Record<string, string> = {
  'Africa/Tunis': 'TN',
  'Europe/Paris': 'FR',
  'Africa/Casablanca': 'MA',
  'Africa/Algiers': 'DZ',
  'Africa/Cairo': 'EG',
  'Asia/Riyadh': 'SA',
  'Asia/Dubai': 'SA',
  'Europe/London': 'GB',
  'Europe/Berlin': 'DE',
  'Europe/Rome': 'IT',
  'America/New_York': 'US',
  'America/Chicago': 'US',
  'America/Los_Angeles': 'US',
};

export function inferCountryFromTimezone(tz?: string): string {
  const zone =
    tz ||
    (typeof Intl !== 'undefined' ? Intl.DateTimeFormat().resolvedOptions().timeZone : '');
  if (zone && TIMEZONE_TO_COUNTRY[zone]) {
    return TIMEZONE_TO_COUNTRY[zone];
  }
  if (zone.startsWith('America/')) return 'US';
  if (zone.startsWith('Europe/')) return 'FR';
  return 'TN';
}

export function getRegionProfile(countryCode?: string): RegionProfile {
  const code = (countryCode || 'TN').toUpperCase();
  return REGION_MAP.get(code) || REGION_MAP.get('US')!;
}

export async function detectUserCountry(signal?: AbortSignal): Promise<string> {
  try {
    const res = await fetch('https://api.country.is/', { signal });
    if (res.ok) {
      const json = (await res.json()) as { country?: string };
      if (json.country && /^[A-Z]{2}$/i.test(json.country)) {
        return json.country.toUpperCase();
      }
    }
  } catch {
    // Fall back to timezone detection when offline or blocked
  }
  return inferCountryFromTimezone();
}
