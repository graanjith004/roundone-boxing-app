import { describe, it, expect } from 'vitest';
import { coachConfig, isLinkReady } from '../coach';

describe('coach config', () => {
  it('ships as a clearly marked sample with placeholder links', () => {
    expect(coachConfig.isSample).toBe(true);
    expect(coachConfig.coach.title.toLowerCase()).toContain('sample');
    expect(isLinkReady(coachConfig.bookingUrl)).toBe(false);
    expect(isLinkReady(coachConfig.meetUrl)).toBe(false);
  });
  it('accepts a real https link only', () => {
    expect(isLinkReady('https://calendar.google.com/calendar/appointments/schedules/abc123')).toBe(true);
    expect(isLinkReady('https://meet.google.com/abc-defg-hij')).toBe(true);
    expect(isLinkReady('http://meet.google.com/abc')).toBe(false);
    expect(isLinkReady('javascript:alert(1)')).toBe(false);
    expect(isLinkReady('')).toBe(false);
    expect(isLinkReady('not a url')).toBe(false);
  });
});
