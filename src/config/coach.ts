import raw from './coach.config.json';

export interface CoachConfig {
  isSample: boolean;
  coach: {
    name: string;
    title: string;
    gym: string;
    bio: string;
    languages: string[];
    sessionMinutes: number;
    sessionPrice: string;
  };
  bookingUrl: string;
  meetUrl: string;
}

export const coachConfig = raw as CoachConfig;

/** A link is usable only when it is an https URL and no longer contains the REPLACE_ME placeholder. */
export function isLinkReady(url: string): boolean {
  if (!url || url.includes('REPLACE_ME')) return false;
  try {
    return new URL(url).protocol === 'https:';
  } catch {
    return false;
  }
}
