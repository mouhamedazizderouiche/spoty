import { describe, it, expect } from 'vitest';
import { formatDuration, formatBytes, getTimeGreeting } from './format';

describe('format utils', () => {
  it('formats durations into m:ss', () => {
    expect(formatDuration(0)).toBe('0:00');
    expect(formatDuration(5)).toBe('0:05');
    expect(formatDuration(185)).toBe('3:05');
    expect(formatDuration(Number.NaN)).toBe('0:00');
    expect(formatDuration(-10)).toBe('0:00');
  });

  it('formats byte sizes in MB', () => {
    expect(formatBytes(0)).toBe('0 MB');
    expect(formatBytes(5 * 1024 * 1024)).toBe('5.0 MB');
    expect(formatBytes(512 * 1024)).toBe('0.5 MB');
  });

  it('returns time-of-day greeting', () => {
    expect(getTimeGreeting(9)).toBe('Good morning');
    expect(getTimeGreeting(14)).toBe('Good afternoon');
    expect(getTimeGreeting(21)).toBe('Good evening');
  });
});
