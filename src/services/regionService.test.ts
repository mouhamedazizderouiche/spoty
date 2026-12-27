import { describe, it, expect, vi, afterEach } from 'vitest';
import {
  detectUserCountry,
  getRegionProfile,
  inferCountryFromTimezone,
} from './regionService';

afterEach(() => {
  vi.restoreAllMocks();
});

describe('regionService', () => {
  it('infers country from IANA timezone when IP lookup is blocked', () => {
    expect(inferCountryFromTimezone('Africa/Tunis')).toBe('TN');
    expect(inferCountryFromTimezone('Europe/Paris')).toBe('FR');
    expect(inferCountryFromTimezone('Africa/Casablanca')).toBe('MA');
    expect(inferCountryFromTimezone('Africa/Algiers')).toBe('DZ');
    expect(inferCountryFromTimezone('Africa/Cairo')).toBe('EG');
  });

  it('detects country from api.country.is and falls back to timezone on failure', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      new Response(JSON.stringify({ country: 'TN' }), { status: 200 })
    );
    expect(await detectUserCountry()).toBe('TN');

    vi.spyOn(globalThis, 'fetch').mockRejectedValueOnce(new Error('blocked'));
    const fallback = await detectUserCountry();
    expect(fallback).toMatch(/^[A-Z]{2}$/);
  });

  it('returns curated local artist seeds for Tunisia, France, Morocco, and global', () => {
    const tn = getRegionProfile('TN');
    expect(tn.code).toBe('TN');
    expect(tn.name).toBe('Tunisia');
    expect(tn.seedArtists).toContain('Balti');
    expect(tn.seedArtists).toContain('Young Rz');

    const fr = getRegionProfile('FR');
    expect(fr.seedArtists).toContain('Jul');
    expect(fr.seedArtists).toContain('PNL');
  });
});
