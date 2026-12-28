import type { Track } from '../types/music';
import { getRegionProfile, SUPPORTED_REGIONS } from './regionService';

// Rich artist dictionary (Tunisian, Maghreb, French, Arabic & Global rappers/singers)
const GLOBAL_ARTISTS: string[] = Array.from(
  new Set([
    ...SUPPORTED_REGIONS.flatMap((r) => r.seedArtists),
    // Extra Tunisian & Maghreb rappers / singers
    'Balti',
    'Samara',
    'Sanfara',
    'Nordo',
    'Young Rz',
    'A.L.A',
    'Ktyb',
    'JenJoon',
    'Kafon',
    'GGA',
    'Klay BBJ',
    'El Castro',
    'Stou',
    '4LFA',
    'Blingos',
    'Kasou',
    'Saber Rebai',
    'Latifa',
    'Emel Mathlouthi',
    'Zied Gharsa',
    'Yasmine Azaiez',
    'A.L.A',
    'Emp1re',
    'Vipa',
    'RedStar Radi',
    'Tati G13',
    // French & European rap
    'PNL',
    'Jul',
    'Ninho',
    'Damso',
    'Booba',
    'SCH',
    'Hamza',
    'Niska',
    'Nekfeu',
    'Orelsan',
    'Gazo',
    'Tiakola',
    'SDM',
    'PLK',
    'Werenoi',
    'Freeze Corleone',
    'Lomepal',
    'Gims',
    'Dadju',
    'Aya Nakamura',
    'Soolking',
    'Lacrim',
    'Kaaris',
    'Koba LaD',
    'Maes',
    'Naps',
    'Alonzo',
    'Soprano',
    'Heuss L\'enfoiré',
    // Arabic / MENA
    'ElGrandeToto',
    'Tagne',
    'Draganov',
    'Dizzy DROS',
    'Inkonnu',
    'Stormy',
    'Madd',
    'Wegz',
    'Marwan Pablo',
    'Marwan Moussa',
    'Afroto',
    'Abyusif',
    'Saint Levant',
    'Elyanna',
    'Fairuz',
    'Amr Diab',
    'Tamer Hosny',
    'Sherine',
    'Nancy Ajram',
    'Elissa',
    'Saad Lamjarred',
    'Cheb Khaled',
    'Cheb Hasni',
    'Didine Canon 16',
    // Global hip-hop / pop
    'Drake',
    'The Weeknd',
    'Travis Scott',
    'Kendrick Lamar',
    'Kanye West',
    'Playboi Carti',
    'Future',
    'Metro Boomin',
    '21 Savage',
    'J. Cole',
    'Eminem',
    '50 Cent',
    'Tupac',
    'Pop Smoke',
    'Juice WRLD',
    'XXXTENTACION',
    'Central Cee',
    'Dave',
    'Stormzy',
    'Rihanna',
    'Billie Eilish',
    'Bad Bunny',
    'Daft Punk',
    'Stromae',
    // Popular Arabic / MENA / Global Podcasts & Storytelling Creators
    'Abulsadiq - ابو الصادق',
    'قصص رون',
    'فنجان',
    'بدون ورق',
    'الدحيح',
    'فارس عاشور',
    'تخيل بودكاست',
    'ثمانية',
    'Joe Rogan',
    'Lex Fridman',
  ])
);

const DIRECT_ALIASES: Record<string, string> = {
  abulsadiq: 'Abulsadiq - ابو الصادق',
  abousadiq: 'Abulsadiq - ابو الصادق',
  abosadiq: 'Abulsadiq - ابو الصادق',
  abualsadiq: 'Abulsadiq - ابو الصادق',
  qisasron: 'قصص رون',
  finjan: 'فنجان',
  bedoonwaraq: 'بدون ورق',
  daheeh: 'الدحيح',
  faresashour: 'فارس عاشور',
  ala: 'A.L.A',
  alA: 'A.L.A',
  youngrz: 'Young Rz',
  yngrz: 'Young Rz',
  penel: 'PNL',
  jule: 'Jul',
  jul: 'Jul',
  samra: 'Samara',
  smara: 'Samara',
  sanfra: 'Sanfara',
  snfara: 'Sanfara',
  bati: 'Balti',
  blti: 'Balti',
  nrod: 'Nordo',
  nrdo: 'Nordo',
  jenjon: 'JenJoon',
  janjon: 'JenJoon',
  kaffon: 'Kafon',
  klay: 'Klay BBJ',
  klaybbj: 'Klay BBJ',
  toto: 'ElGrandeToto',
  elgrandtoto: 'ElGrandeToto',
  wknd: 'The Weeknd',
  weknd: 'The Weeknd',
  drke: 'Drake',
  niho: 'Ninho',
  dmso: 'Damso',
  boba: 'Booba',
  soolkin: 'Soolking',
  wegz: 'Wegz',
  marwanpablo: 'Marwan Pablo',
};

export function normalizeSmartText(input: string): string {
  return input
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    // Arabizi phonetic normalization
    .replace(/3/g, 'a')
    .replace(/7/g, 'h')
    .replace(/9/g, 'q')
    .replace(/5/g, 'kh')
    .replace(/2/g, 'a')
    .replace(/[^a-z0-9\u0600-\u06ff\s]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function levenshteinDistance(a: string, b: string): number {
  const m = a.length;
  const n = b.length;
  if (m === 0) return n;
  if (n === 0) return m;

  let prev = Array.from({ length: n + 1 }, (_, j) => j);
  let curr = new Array<number>(n + 1);

  for (let i = 1; i <= m; i++) {
    curr[0] = i;
    for (let j = 1; j <= n; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      curr[j] = Math.min(prev[j] + 1, curr[j - 1] + 1, prev[j - 1] + cost);
    }
    [prev, curr] = [curr, prev];
  }
  return prev[n];
}

function compactKey(s: string): string {
  return normalizeSmartText(s).replace(/\s+/g, '');
}

export function resolveSmartQuery(
  rawQuery: string,
  countryCode = 'TN'
): { raw: string; corrected: string | null; didCorrect: boolean } {
  const trimmed = rawQuery.trim();
  if (trimmed.length < 2) {
    return { raw: trimmed, corrected: null, didCorrect: false };
  }

  const compact = compactKey(trimmed);
  if (DIRECT_ALIASES[compact]) {
    const target = DIRECT_ALIASES[compact];
    return {
      raw: trimmed,
      corrected: target,
      didCorrect: target.toLowerCase() !== trimmed.toLowerCase(),
    };
  }

  // Exact match check first
  const exact = GLOBAL_ARTISTS.find(
    (name) => compactKey(name) === compact || name.toLowerCase() === trimmed.toLowerCase()
  );
  if (exact) {
    return { raw: trimmed, corrected: exact, didCorrect: false };
  }

  // Only attempt typo correction on short/artist-like queries (1-3 words)
  if (trimmed.split(/\s+/).length > 3) {
    return { raw: trimmed, corrected: null, didCorrect: false };
  }

  const regionalSeeds = new Set(
    getRegionProfile(countryCode).seedArtists.map((s) => s.toLowerCase())
  );

  let bestName: string | null = null;
  let bestScore = Infinity;

  for (const artist of GLOBAL_ARTISTS) {
    const targetCompact = compactKey(artist);
    const maxLen = Math.max(compact.length, targetCompact.length);
    if (Math.abs(compact.length - targetCompact.length) > 3) continue;

    const dist = levenshteinDistance(compact, targetCompact);
    const threshold = maxLen <= 4 ? 1 : maxLen <= 8 ? 2 : 3;
    if (dist <= threshold) {
      // Slight preference for artists in the user's detected country
      const regionBonus = regionalSeeds.has(artist.toLowerCase()) ? -0.35 : 0;
      const score = dist + regionBonus;
      if (score < bestScore) {
        bestScore = score;
        bestName = artist;
      }
    }
  }

  if (bestName) {
    return {
      raw: trimmed,
      corrected: bestName,
      didCorrect: bestName.toLowerCase() !== trimmed.toLowerCase(),
    };
  }

  return { raw: trimmed, corrected: null, didCorrect: false };
}

export function getSmartSuggestions(
  rawQuery: string,
  countryCode = 'TN',
  extraPool: string[] = [],
  limit = 6
): string[] {
  const trimmed = rawQuery.trim();
  const regional = getRegionProfile(countryCode).seedArtists;
  if (!trimmed) {
    return regional.slice(0, limit);
  }

  const norm = compactKey(trimmed);
  const pool = Array.from(new Set([...regional, ...extraPool, ...GLOBAL_ARTISTS]));

  const scored: { name: string; score: number }[] = [];
  for (const name of pool) {
    const target = compactKey(name);
    if (!target) continue;

    if (target.startsWith(norm)) {
      scored.push({ name, score: 0 + (regional.includes(name) ? -0.2 : 0) });
      continue;
    }
    if (target.includes(norm)) {
      scored.push({ name, score: 0.8 + (regional.includes(name) ? -0.2 : 0) });
      continue;
    }

    const dist = levenshteinDistance(norm, target);
    const maxAllowed = Math.max(norm.length, target.length) <= 5 ? 1 : 2;
    if (dist <= maxAllowed) {
      scored.push({ name, score: 1 + dist + (regional.includes(name) ? -0.3 : 0) });
    }
  }

  const resolved = resolveSmartQuery(trimmed, countryCode);
  const results = scored
    .sort((a, b) => a.score - b.score)
    .map((s) => s.name);

  if (resolved.corrected && !results.includes(resolved.corrected)) {
    results.unshift(resolved.corrected);
  }

  return Array.from(new Set(results)).slice(0, limit);
}

export function rankTracksByRelevance(
  tracks: Track[],
  rawQuery: string,
  correctedQuery?: string | null
): Track[] {
  const q1 = normalizeSmartText(rawQuery);
  const q2 = correctedQuery ? normalizeSmartText(correctedQuery) : '';

  const scoreTrack = (t: Track): number => {
    const artist = normalizeSmartText(t.artist);
    const title = normalizeSmartText(t.title);
    let score = 0;

    for (const q of [q2, q1].filter(Boolean)) {
      if (artist === q) score += 100;
      else if (artist.startsWith(q) || artist.includes(q)) score += 70;
      else if (levenshteinDistance(artist.replace(/\s+/g, ''), q.replace(/\s+/g, '')) <= 2) {
        score += 55;
      }

      if (title === q) score += 90;
      else if (title.startsWith(q) || title.includes(q)) score += 50;
    }

    // Small bonus for popularity rank & full-length tracks
    if (t.rank) score += Math.min(15, t.rank / 100000);
    if (!t.isPreview) score += 8;
    return score;
  };

  return [...tracks].sort((a, b) => scoreTrack(b) - scoreTrack(a));
}

let ytSuggestSeq = 0;

/**
 * Live YouTube-style intelligent search autocomplete via Google/YouTube's public
 * JSONP suggest endpoint (zero API key, zero quota, supports Arabic, French, Tunisian & English).
 */
export function fetchYouTubeAutocomplete(
  rawQuery: string,
  countryCode = 'TN',
  limit = 7
): Promise<string[]> {
  const q = rawQuery.trim();
  if (q.length < 2 || typeof document === 'undefined') {
    return Promise.resolve([]);
  }

  return new Promise((resolve) => {
    const cbName = `__spotyYtSuggest_${++ytSuggestSeq}_${Date.now()}`;
    const win = window as unknown as Record<string, unknown>;
    let settled = false;

    const cleanup = (script?: HTMLScriptElement, timer?: ReturnType<typeof setTimeout>) => {
      if (timer) clearTimeout(timer);
      delete win[cbName];
      if (script && script.parentNode) script.parentNode.removeChild(script);
    };

    const timer = setTimeout(() => {
      if (!settled) {
        settled = true;
        cleanup(script);
        resolve([]);
      }
    }, 2500);

    win[cbName] = (payload: unknown) => {
      if (settled) return;
      settled = true;
      cleanup(script, timer);
      try {
        // Response shape: [query, [[suggestionText, type, [...]], ...]]
        const list = Array.isArray(payload) && Array.isArray(payload[1]) ? payload[1] : [];
        const suggestions: string[] = [];
        for (const item of list) {
          const text = Array.isArray(item) ? String(item[0] || '').trim() : String(item || '').trim();
          if (text && !suggestions.includes(text)) {
            suggestions.push(text);
          }
          if (suggestions.length >= limit) break;
        }
        resolve(suggestions);
      } catch {
        resolve([]);
      }
    };

    const script = document.createElement('script');
    const gl = /^[A-Z]{2}$/i.test(countryCode) ? countryCode.toUpperCase() : 'US';
    script.src = `https://suggestqueries.google.com/complete/search?client=youtube&ds=yt&gl=${encodeURIComponent(
      gl
    )}&q=${encodeURIComponent(q)}&callback=${encodeURIComponent(cbName)}`;
    script.async = true;
    script.onerror = () => {
      if (!settled) {
        settled = true;
        cleanup(script, timer);
        resolve([]);
      }
    };
    document.head.appendChild(script);
  });
}

const RECENT_SEARCHES_KEY = 'spoty_recent_searches';

export function getRecentSearches(): string[] {
  try {
    const raw = localStorage.getItem(RECENT_SEARCHES_KEY);
    const parsed = raw ? (JSON.parse(raw) as unknown) : [];
    return Array.isArray(parsed)
      ? parsed.filter((s): s is string => typeof s === 'string' && s.trim().length > 0).slice(0, 8)
      : [];
  } catch {
    return [];
  }
}

export function saveRecentSearch(query: string): string[] {
  const q = query.trim();
  if (q.length < 2) return getRecentSearches();
  const next = [q, ...getRecentSearches().filter((x) => x.toLowerCase() !== q.toLowerCase())].slice(
    0,
    8
  );
  try {
    localStorage.setItem(RECENT_SEARCHES_KEY, JSON.stringify(next));
  } catch {
    // ignore storage quota
  }
  return next;
}

export function removeRecentSearch(query: string): string[] {
  const next = getRecentSearches().filter((x) => x !== query);
  try {
    localStorage.setItem(RECENT_SEARCHES_KEY, JSON.stringify(next));
  } catch {
    // ignore
  }
  return next;
}
