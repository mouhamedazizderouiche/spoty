import { describe, it, expect, vi, afterEach } from 'vitest';
import { fetchTrackCredits } from './musicBrainzApi';

afterEach(() => {
  vi.restoreAllMocks();
});

describe('musicBrainzApi', () => {
  it('fetches track credits, release date, and label from MusicBrainz', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          recordings: [
            {
              id: 'mb-1',
              title: 'Mi Vida',
              'first-release-date': '2024-06-14',
              'artist-credit': [{ name: 'Young Rz' }],
              releases: [
                {
                  title: 'Mi Vida',
                  'label-info': [{ label: { name: 'Independent TN' } }],
                },
              ],
            },
          ],
        }),
        { status: 200 }
      )
    );

    const res = await fetchTrackCredits('Mi Vida', 'Young Rz');
    expect(res?.releaseDate).toBe('2024-06-14');
    expect(res?.label).toBe('Independent TN');
    expect(res?.credits[0]).toEqual({ name: 'Young Rz', role: 'Main Artist' });
  });
});
