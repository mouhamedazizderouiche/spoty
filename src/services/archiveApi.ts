import type { Track } from '../types/music';

const ARCHIVE_SEARCH = 'https://archive.org/advancedsearch.php';
const ARCHIVE_META = 'https://archive.org/metadata';
const ARCHIVE_DOWNLOAD = 'https://archive.org/download';

interface ArchiveDoc {
  identifier: string;
  title?: string | string[];
  creator?: string | string[];
}

interface ArchiveFile {
  name?: string;
  format?: string;
  length?: string;
}

const streamCache = new Map<string, { url: string; duration: number }>();

function firstString(val?: string | string[], fallback = ''): string {
  if (Array.isArray(val)) return val[0] || fallback;
  return val || fallback;
}

function parseLength(len?: string): number {
  if (!len) return 0;
  if (len.includes(':')) {
    const parts = len.split(':').map(Number);
    if (parts.length === 2 && parts.every(Number.isFinite)) {
      return Math.round(parts[0] * 60 + parts[1]);
    }
    if (parts.length === 3 && parts.every(Number.isFinite)) {
      return Math.round(parts[0] * 3600 + parts[1] * 60 + parts[2]);
    }
  }
  const num = Number(len);
  return Number.isFinite(num) ? Math.round(num) : 0;
}

export async function searchArchiveMusic(
  query: string,
  limit = 15,
  signal?: AbortSignal
): Promise<Track[]> {
  const q = query.trim();
  if (!q) return [];

  const sanitized = q.replace(/["()]/g, ' ');
  const lucene = `(${sanitized}) AND collection:(audio_music OR netlabels OR etree) AND format:"VBR MP3"`;

  const url = new URL(ARCHIVE_SEARCH);
  url.searchParams.set('q', lucene);
  url.searchParams.append('fl[]', 'identifier');
  url.searchParams.append('fl[]', 'title');
  url.searchParams.append('fl[]', 'creator');
  url.searchParams.set('rows', String(limit));
  url.searchParams.set('output', 'json');

  const res = await fetch(url.toString(), { signal });
  if (!res.ok) {
    throw new Error(`Archive API error (${res.status})`);
  }
  const json = (await res.json()) as { response?: { docs?: ArchiveDoc[] } };
  const docs = json.response?.docs || [];

  return docs
    .filter((d) => Boolean(d.identifier))
    .map((d) => ({
      id: `archive-${d.identifier}`,
      archiveId: d.identifier,
      title: firstString(d.title, d.identifier),
      artist: firstString(d.creator, 'Internet Archive'),
      artwork: `https://archive.org/services/img/${encodeURIComponent(d.identifier)}`,
      duration: 0,
      genre: 'Archive Audio',
      source: 'archive' as const,
      isPreview: false,
    }));
}

export async function resolveArchiveStreamUrl(
  identifier: string,
  signal?: AbortSignal
): Promise<{ url: string; duration: number }> {
  const cached = streamCache.get(identifier);
  if (cached) return cached;

  const res = await fetch(`${ARCHIVE_META}/${encodeURIComponent(identifier)}`, { signal });
  if (!res.ok) {
    throw new Error(`Archive metadata error (${res.status})`);
  }
  const json = (await res.json()) as { files?: ArchiveFile[] };
  const files = Array.isArray(json.files) ? json.files : [];

  const mp3 =
    files.find((f) => f.name?.toLowerCase().endsWith('.mp3') && f.format?.includes('MP3')) ||
    files.find((f) => f.name?.toLowerCase().endsWith('.mp3')) ||
    files.find((f) => f.name?.toLowerCase().endsWith('.ogg'));

  if (!mp3?.name) {
    throw new Error('No playable MP3 file found in this Archive item.');
  }

  const encodedPath = mp3.name
    .split('/')
    .map((seg) => encodeURIComponent(seg))
    .join('/');

  const result = {
    url: `${ARCHIVE_DOWNLOAD}/${encodeURIComponent(identifier)}/${encodedPath}`,
    duration: parseLength(mp3.length),
  };
  streamCache.set(identifier, result);
  return result;
}
