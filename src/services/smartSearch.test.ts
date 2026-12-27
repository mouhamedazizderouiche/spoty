import { describe, it, expect } from 'vitest';
import {
  normalizeSmartText,
  levenshteinDistance,
  resolveSmartQuery,
  getSmartSuggestions,
  rankTracksByRelevance,
} from './smartSearch';
import type { Track } from '../types/music';

describe('smartSearch', () => {
  it('normalizes diacritics and Arabizi digits cleanly', () => {
    expect(normalizeSmartText('3arbouch')).toBe('aarbouch');
    expect(normalizeSmartText('Fa9ou Biya')).toBe('faqou biya');
    expect(normalizeSmartText('Bande organisée')).toBe('bande organisee');
  });

  it('computes Levenshtein edit distance accurately', () => {
    expect(levenshteinDistance('samra', 'samara')).toBe(1);
    expect(levenshteinDistance('sanfra', 'sanfara')).toBe(1);
    expect(levenshteinDistance('bati', 'balti')).toBe(1);
  });

  it('corrects misspelled rapper names automatically using country context', () => {
    expect(resolveSmartQuery('sanfra', 'TN').corrected).toBe('Sanfara');
    expect(resolveSmartQuery('samra', 'TN').corrected).toBe('Samara');
    expect(resolveSmartQuery('youngrz', 'TN').corrected).toBe('Young Rz');
    expect(resolveSmartQuery('bati', 'TN').corrected).toBe('Balti');
    expect(resolveSmartQuery('jule', 'FR').corrected).toBe('Jul');
    expect(resolveSmartQuery('penel', 'FR').corrected).toBe('PNL');
    expect(resolveSmartQuery('drke', 'US').corrected).toBe('Drake');
  });

  it('produces instant autocomplete suggestions for partial or misspelled queries', () => {
    const sug = getSmartSuggestions('sanfr', 'TN');
    expect(sug).toContain('Sanfara');
  });

  it('ranks exact and fuzzy artist matches above loose matches', () => {
    const tracks: Track[] = [
      { id: '1', title: 'Random Beat', artist: 'Other Guy', artwork: '', duration: 180, source: 'audius' },
      { id: '2', title: 'J.F.K', artist: 'Sanfara', artwork: '', duration: 200, source: 'deezer' },
    ];
    const ranked = rankTracksByRelevance(tracks, 'sanfra', 'Sanfara');
    expect(ranked[0].id).toBe('2');
  });
});
