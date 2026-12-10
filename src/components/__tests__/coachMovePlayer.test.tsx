import { describe, it, expect, beforeEach } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import fs from 'node:fs';
import path from 'node:path';
import { CoachMovePlayer } from '../CoachMovePlayer';
import {
  BOXING_CLUBS,
  LIMITLESS_BOXING_CLUB_ID,
  LIMITLESS_BOXING_MOVESET,
} from '../../data/clubs';
import {
  COACH_SOUND_STORAGE_KEY,
  SoundStorageLike,
  applyPreservesPitch,
  clearCoachSoundMemoryFallback,
  loadCoachSoundPreference,
  saveCoachSoundPreference,
  shouldAutoUnmuteOnFirstTap,
} from '../../lib/coachSound';

function memStorage(): SoundStorageLike {
  const map = new Map<string, string>();
  return {
    getItem: (k) => (map.has(k) ? (map.get(k) ?? null) : null),
    setItem: (k, v) => {
      map.set(k, v);
    },
  };
}

beforeEach(() => {
  clearCoachSoundMemoryFallback();
});

describe('Coach clip MP4 assets (AAC audio + size budget)', () => {
  const PUBLIC_DIR = path.resolve(process.cwd(), 'public');
  const MAX_CLIP_BYTES = 400 * 1024;

  it('every coach move clip exists, is under 400 KB, and contains both vide and soun tracks', () => {
    expect(LIMITLESS_BOXING_MOVESET.moves).toHaveLength(6);

    for (const move of LIMITLESS_BOXING_MOVESET.moves) {
      expect(move.videoUrl.startsWith('clubs/limitless-boxing/')).toBe(true);
      expect(move.id.startsWith('lb-move-')).toBe(true);
      const fullPath = path.join(PUBLIC_DIR, move.videoUrl);
      expect(fs.existsSync(fullPath), `Missing clip: ${move.videoUrl}`).toBe(true);

      const stat = fs.statSync(fullPath);
      expect(stat.size, `${move.videoUrl} should be < 400 KB`).toBeGreaterThan(10_000);
      expect(stat.size, `${move.videoUrl} (${stat.size} bytes) exceeded 400 KB`).toBeLessThan(MAX_CLIP_BYTES);

      const bytes = fs.readFileSync(fullPath);
      expect(bytes.includes(Buffer.from('vide')), `${move.videoUrl} missing video (vide) track`).toBe(true);
      expect(bytes.includes(Buffer.from('soun')), `${move.videoUrl} missing audio (soun) track`).toBe(true);
    }
  });
});

describe('Coach clip sound preferences & preservesPitch', () => {
  it('saves and reads coach sound preference under localStorage key roundone.coachSound', () => {
    const store = memStorage();
    expect(COACH_SOUND_STORAGE_KEY).toBe('roundone.coachSound');
    expect(loadCoachSoundPreference(store)).toBeNull();
    expect(shouldAutoUnmuteOnFirstTap(loadCoachSoundPreference(store))).toBe(true);

    saveCoachSoundPreference('on', store);
    expect(store.getItem('roundone.coachSound')).toBe('on');
    expect(loadCoachSoundPreference(store)).toBe('on');
    expect(shouldAutoUnmuteOnFirstTap('on')).toBe(true);

    saveCoachSoundPreference('off', store);
    expect(store.getItem('roundone.coachSound')).toBe('off');
    expect(loadCoachSoundPreference(store)).toBe('off');
    expect(shouldAutoUnmuteOnFirstTap('off')).toBe(false);
  });

  it('applies preservesPitch = true for natural 0.5x slow-mo audio', () => {
    const fakeVideo = {
      preservesPitch: false,
      mozPreservesPitch: false,
      webkitPreservesPitch: false,
    } as unknown as HTMLVideoElement;

    applyPreservesPitch(fakeVideo, true);
    expect((fakeVideo as unknown as { preservesPitch: boolean }).preservesPitch).toBe(true);
    expect((fakeVideo as unknown as { mozPreservesPitch: boolean }).mozPreservesPitch).toBe(true);
    expect((fakeVideo as unknown as { webkitPreservesPitch: boolean }).webkitPreservesPitch).toBe(true);
  });
});

describe('CoachMovePlayer sound UI & single persistent <video>', () => {
  it('starts muted, shows Tap for sound & Speaker toggle, and renders a single <video>', () => {
    const html = renderToStaticMarkup(
      <CoachMovePlayer
        moves={LIMITLESS_BOXING_MOVESET.moves}
        activeIndex={0}
        onChangeIndex={() => undefined}
        playAllMode
        onTogglePlayAll={() => undefined}
        coachLabel="Limitless Boxing Coach"
      />,
    );

    expect(html).toContain('data-testid="coach-move-player"');
    expect(html).toContain('data-muted="true"');
    expect(html).toContain('data-testid="coach-move-video"');
    expect(html).toContain('data-testid="move-player-tap-sound"');
    expect(html).toContain('Tap for sound');
    expect(html).toContain('data-testid="move-player-sound-toggle"');
    expect(html).toMatch(/<video[^>]*muted/);

    // Verify <video> tag itself has no key prop so Play All keeps one persistent element
    const srcCode = fs.readFileSync(
      path.resolve(process.cwd(), 'src/components/CoachMovePlayer.tsx'),
      'utf8',
    );
    const videoTagMatch = srcCode.match(/<video[\s\S]*?\/>/);
    expect(videoTagMatch).not.toBeNull();
    expect(videoTagMatch?.[0]).not.toContain('key=');
    expect(srcCode).toContain('applyPreservesPitch');
  });
});

describe('Limitless Boxing partner club metadata', () => {
  it('configures limitless-boxing as Limitless Boxing in Anna Nagar West with full address, hours, and coach name', () => {
    const club = BOXING_CLUBS.find((c) => c.id === LIMITLESS_BOXING_CLUB_ID);
    expect(club).toBeDefined();
    expect(club?.id).toBe('limitless-boxing');
    expect(club?.isPartnerClub).toBe(true);
    expect(club?.name).toBe('Limitless Boxing');
    expect(club?.area).toBe('Anna Nagar West');
    expect(club?.city).toBe('Chennai');
    expect(club?.address).toBe('6th Avenue, Anna Nagar West, Chennai, Tamil Nadu 600040');
    expect(club?.openHours).toBe('7:00 AM – 9:30 PM');
    expect(club?.coachAccountHandle).toBe('@limitless__boxing');
    expect(club?.membershipPlans[0]?.name).toBe('Limitless Boxing Monthly Pass');
    expect(club?.moveSet?.coachName).toBe('Limitless Boxing Coach');
    expect(club?.coaches.every((c) => c.name === 'Limitless Boxing Coach')).toBe(true);
  });
});
