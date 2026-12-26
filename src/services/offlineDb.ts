import { openDB, type DBSchema, type IDBPDatabase } from 'idb';
import type { Playlist, Track } from '../types/music';

export interface DownloadRecord {
  track: Track;
  audioBlob: Blob;
  coverBlob?: Blob;
  sizeBytes: number;
  downloadedAt: number;
}

interface SpotyDBSchema extends DBSchema {
  downloads: {
    key: string;
    value: DownloadRecord;
  };
  playlists: {
    key: string;
    value: Playlist;
  };
  meta: {
    key: string;
    value: unknown;
  };
}

let dbPromise: Promise<IDBPDatabase<SpotyDBSchema>> | null = null;

function getDb(): Promise<IDBPDatabase<SpotyDBSchema>> {
  if (!dbPromise) {
    dbPromise = openDB<SpotyDBSchema>('spoty-db', 1, {
      upgrade(db) {
        if (!db.objectStoreNames.contains('downloads')) {
          db.createObjectStore('downloads', { keyPath: 'track.id' });
        }
        if (!db.objectStoreNames.contains('playlists')) {
          db.createObjectStore('playlists', { keyPath: 'id' });
        }
        if (!db.objectStoreNames.contains('meta')) {
          db.createObjectStore('meta');
        }
      },
    });
  }
  return dbPromise;
}

export async function saveDownload(record: DownloadRecord): Promise<void> {
  const db = await getDb();
  await db.put('downloads', record);
}

export async function getDownload(trackId: string): Promise<DownloadRecord | undefined> {
  const db = await getDb();
  return db.get('downloads', trackId);
}

export async function getAllDownloads(): Promise<DownloadRecord[]> {
  const db = await getDb();
  const all = await db.getAll('downloads');
  return all.sort((a, b) => b.downloadedAt - a.downloadedAt);
}

export async function deleteDownload(trackId: string): Promise<void> {
  const db = await getDb();
  await db.delete('downloads', trackId);
}

export async function clearAllDownloads(): Promise<void> {
  const db = await getDb();
  await db.clear('downloads');
}

export async function getTotalDownloadBytes(): Promise<number> {
  const all = await getAllDownloads();
  return all.reduce((sum, rec) => sum + (rec.sizeBytes || 0), 0);
}

export async function getPlaylists(): Promise<Playlist[]> {
  const db = await getDb();
  const list = await db.getAll('playlists');
  return list.sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
}

export async function savePlaylist(playlist: Playlist): Promise<void> {
  const db = await getDb();
  await db.put('playlists', playlist);
}

export async function deletePlaylist(playlistId: string): Promise<void> {
  const db = await getDb();
  await db.delete('playlists', playlistId);
}

export async function getMeta<T>(key: string, fallback: T): Promise<T> {
  const db = await getDb();
  const val = await db.get('meta', key);
  return val === undefined ? fallback : (val as T);
}

export async function setMeta<T>(key: string, value: T): Promise<void> {
  const db = await getDb();
  await db.put('meta', value, key);
}
