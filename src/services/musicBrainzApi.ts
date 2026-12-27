import type { TrackCredit, TrackCreditsInfo } from '../types/music';

interface MbRecording {
  id?: string;
  title?: string;
  'first-release-date'?: string;
  'artist-credit'?: { name?: string; joinphrase?: string }[];
  releases?: {
    title?: string;
    date?: string;
    'label-info'?: { label?: { name?: string } }[];
  }[];
}

const creditsCache = new Map<string, TrackCreditsInfo | null>();

export async function fetchTrackCredits(
  title: string,
  artist: string,
  signal?: AbortSignal
): Promise<TrackCreditsInfo | null> {
  const cleanTitle = title.replace(/\([^)]*\)/g, '').trim();
  const cleanArtist = artist.replace(/\([^)]*\)/g, '').trim();
  const key = `${cleanArtist.toLowerCase()}::${cleanTitle.toLowerCase()}`;

  if (creditsCache.has(key)) {
    return creditsCache.get(key) ?? null;
  }

  if (!cleanTitle) return null;

  try {
    const query = `recording:"${cleanTitle}" AND artist:"${cleanArtist}"`;
    const url = new URL('https://musicbrainz.org/ws/2/recording/');
    url.searchParams.set('query', query);
    url.searchParams.set('limit', '1');
    url.searchParams.set('fmt', 'json');

    const res = await fetch(url.toString(), {
      signal,
      headers: {
        Accept: 'application/json',
      },
    });
    if (!res.ok) return null;

    const json = (await res.json()) as { recordings?: MbRecording[] };
    const rec = json.recordings?.[0];
    if (!rec) {
      creditsCache.set(key, null);
      return null;
    }

    const credits: TrackCredit[] = [];
    const artistCredits = rec['artist-credit'] || [];
    artistCredits.forEach((ac, idx) => {
      if (ac.name) {
        credits.push({
          name: ac.name,
          role: idx === 0 ? 'Main Artist' : 'Featured Artist',
        });
      }
    });

    if (credits.length === 0 && cleanArtist) {
      credits.push({ name: cleanArtist, role: 'Main Artist' });
    }

    const firstRelease = rec.releases?.[0];
    const label = firstRelease?.['label-info']?.[0]?.label?.name;
    const releaseDate = rec['first-release-date'] || firstRelease?.date;

    const result: TrackCreditsInfo = {
      credits,
      releaseDate,
      label,
    };
    creditsCache.set(key, result);
    return result;
  } catch {
    return null;
  }
}
