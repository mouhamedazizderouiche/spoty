import { describe, it, expect, vi, afterEach } from 'vitest';
import { searchArchiveMusic, resolveArchiveStreamUrl } from './archiveApi';

afterEach(() => {
  vi.restoreAllMocks();
});

describe('archiveApi', () => {
  it('searches Internet Archive music collections and returns full-length tracks', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          response: {
            docs: [
              {
                identifier: 'tunisia-malouf-1990',
                title: 'Malouf Tunis Classic',
                creator: 'Rachidia Ensemble',
              },
            ],
          },
        }),
        { status: 200 }
      )
    );

    const tracks = await searchArchiveMusic('Malouf');
    expect(tracks).toHaveLength(1);
    expect(tracks[0]).toMatchObject({
      id: 'archive-tunisia-malouf-1990',
      archiveId: 'tunisia-malouf-1990',
      title: 'Malouf Tunis Classic',
      artist: 'Rachidia Ensemble',
      source: 'archive',
      isPreview: false,
    });
  });

  it('resolves the first playable MP3 stream URL from Archive metadata', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          files: [
            { name: 'cover.jpg', format: 'JPEG' },
            { name: '01 Track One.mp3', format: 'VBR MP3', length: '245.2' },
          ],
        }),
        { status: 200 }
      )
    );

    const resolved = await resolveArchiveStreamUrl('tunisia-malouf-1990');
    expect(resolved).toEqual({
      url: 'https://archive.org/download/tunisia-malouf-1990/01%20Track%20One.mp3',
      duration: 245,
    });
  });
});
