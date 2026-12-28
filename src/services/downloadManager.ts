import type { Track } from '../types/music';
import { FALLBACK_ARTWORK, getStreamUrl } from './audiusApi';
import { resolveArchiveStreamUrl } from './archiveApi';
import {
  getDownload,
  saveDownload,
  type DownloadRecord,
} from './offlineDb';

function isQuotaError(err: unknown): boolean {
  if (!err || typeof err !== 'object') return false;
  const name = (err as { name?: string }).name || '';
  return name === 'QuotaExceededError' || name === 'NS_ERROR_DOM_QUOTA_REACHED';
}

export async function downloadTrack(
  track: Track,
  onProgress?: (pct: number) => void
): Promise<DownloadRecord> {
  if (track.isLive || track.source === 'radio') {
    throw new Error('Live radio streams cannot be downloaded offline.');
  }
  if (
    track.source === 'deezer' ||
    track.source === 'itunes' ||
    track.source === 'youtube' ||
    track.isPreview
  ) {
    throw new Error(
      'Offline downloads work for full-length RSS Podcasts, Audius tracks, Internet Archive, and imported MP3s (YouTube streams cannot be downloaded).'
    );
  }

  let streamUrl = track.streamUrl;
  if (!streamUrl && track.source === 'archive' && track.archiveId) {
    const resolved = await resolveArchiveStreamUrl(track.archiveId);
    streamUrl = resolved.url;
  }
  streamUrl = streamUrl || getStreamUrl(track.id);
  onProgress?.(2);

  let res: Response;
  try {
    res = await fetch(streamUrl, { mode: 'cors' });
  } catch {
    throw new Error('Download blocked by network or CORS on this track. Try another track or check your connection.');
  }

  if (!res.ok) {
    throw new Error(`Unable to download track (HTTP ${res.status}).`);
  }

  const contentLengthHeader = res.headers.get('content-length');
  const totalBytes = contentLengthHeader ? Number(contentLengthHeader) : 0;
  let audioBlob: Blob;

  if (res.body && typeof res.body.getReader === 'function' && totalBytes > 0) {
    const reader = res.body.getReader();
    const chunks: Uint8Array<ArrayBuffer>[] = [];
    let received = 0;

    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      if (value) {
        const copy = new Uint8Array(new ArrayBuffer(value.byteLength));
        copy.set(value);
        chunks.push(copy);
        received += value.byteLength;
        const pct = Math.min(95, Math.round((received / totalBytes) * 95));
        onProgress?.(pct);
      }
    }
    const contentType = res.headers.get('content-type') || 'audio/mpeg';
    audioBlob = new Blob(chunks, { type: contentType });
  } else {
    audioBlob = await res.blob();
    onProgress?.(90);
  }

  // Optional artwork caching (non-fatal if CORS blocks image fetch)
  let coverBlob: Blob | undefined;
  if (track.artwork && track.artwork.startsWith('http')) {
    try {
      const imgRes = await fetch(track.artwork, { mode: 'cors' });
      if (imgRes.ok) {
        coverBlob = await imgRes.blob();
      }
    } catch {
      coverBlob = undefined;
    }
  }

  const record: DownloadRecord = {
    track: { ...track },
    audioBlob,
    coverBlob,
    sizeBytes: audioBlob.size + (coverBlob?.size || 0),
    downloadedAt: Date.now(),
  };

  try {
    await saveDownload(record);
  } catch (err) {
    if (isQuotaError(err)) {
      throw new Error('Device storage full — delete some downloaded tracks in Your Library to free space.');
    }
    throw err;
  }

  onProgress?.(100);
  return record;
}

export async function exportTrackToFiles(trackId: string): Promise<boolean> {
  const record = await getDownload(trackId);
  if (!record) return false;

  const url = URL.createObjectURL(record.audioBlob);
  const safeName = `${record.track.artist} - ${record.track.title}`
    .replace(/[<>:"/\\|?*]+/g, '')
    .trim();
  const ext = record.audioBlob.type.includes('mp4') || record.audioBlob.type.includes('m4a')
    ? 'm4a'
    : record.audioBlob.type.includes('wav')
      ? 'wav'
      : 'mp3';

  const a = document.createElement('a');
  a.href = url;
  a.download = `${safeName || 'track'}.${ext}`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
  return true;
}

export function parseFilenameMetadata(filename: string): { title: string; artist: string } {
  const withoutExt = filename.replace(/\.[^/.]+$/, '').trim();
  const dashSplit = withoutExt.split(/\s+-\s+/);
  if (dashSplit.length >= 2) {
    return {
      artist: dashSplit[0].trim() || 'Local File',
      title: dashSplit.slice(1).join(' - ').trim() || withoutExt,
    };
  }
  return {
    artist: 'Local File',
    title: withoutExt.replace(/_/g, ' ').trim() || 'Imported Track',
  };
}

function probeAudioDuration(file: File): Promise<number> {
  return new Promise((resolve) => {
    if (typeof Audio === 'undefined' || typeof URL.createObjectURL !== 'function') {
      resolve(0);
      return;
    }
    const url = URL.createObjectURL(file);
    const audio = new Audio();
    const timer = setTimeout(() => {
      URL.revokeObjectURL(url);
      resolve(0);
    }, 1500);

    audio.preload = 'metadata';
    audio.onloadedmetadata = () => {
      clearTimeout(timer);
      const dur = Number.isFinite(audio.duration) ? Math.round(audio.duration) : 0;
      URL.revokeObjectURL(url);
      resolve(dur);
    };
    audio.onerror = () => {
      clearTimeout(timer);
      URL.revokeObjectURL(url);
      resolve(0);
    };
    audio.src = url;
  });
}

export async function importLocalAudioFiles(files: File[]): Promise<Track[]> {
  const imported: Track[] = [];

  for (const file of files) {
    const { artist, title } = parseFilenameMetadata(file.name);
    const duration = await probeAudioDuration(file);
    const id = `local-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

    const track: Track = {
      id,
      title,
      artist,
      artwork: FALLBACK_ARTWORK,
      duration,
      genre: 'Local',
      source: 'local',
    };

    try {
      await saveDownload({
        track,
        audioBlob: file,
        sizeBytes: file.size,
        downloadedAt: Date.now(),
      });
    } catch (err) {
      if (isQuotaError(err)) {
        throw new Error('Device storage full — delete some downloaded tracks before importing more.');
      }
      throw err;
    }

    imported.push(track);
  }

  return imported;
}
