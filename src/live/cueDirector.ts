import { CUE_BELOW, CUE_DIRECTOR_CONFIG } from './reference';
import type { FixKey, FormSnapshot } from './formScore';
import type { PauseReason, RoundPhase } from './roundController';

export type CueCategory = 'light' | 'body' | 'posture' | 'still' | 'technique' | 'praise';

/** Message bar tone per d20 Screen Design: blue = guide, amber = setup fix, green = real success. Never red. */
export type MessageBarTone = 'blue' | 'amber' | 'green';

export type VoiceMode = 'on' | 'important' | 'off';

export interface DirectedCue {
  id: string;
  category: CueCategory;
  text: string;
  tone: MessageBarTone;
  /** True if this cue should be spoken aloud now; false means show silently on screen. */
  speak: boolean;
  /** WAV filename stem for pre-recorded voice lookup (e.g. 'fix-hands.wav'). */
  voiceFile: string;
}

/** Exact warm English coaching lines from d20 Part 5. */
export const WARM_FIX_TEXT_EN: Record<FixKey, string> = {
  hands: 'Bring your gloves back to your cheeks.',
  elbows: 'Keep your elbows close to your ribs.',
  chin: 'Tuck your chin a little.',
  stance: 'Set your feet a little wider than your shoulders.',
  jab_reach: 'Send your lead glove all the way out.',
  jab_guard: 'Keep your back glove near your cheek on the jab.',
  jab_elbow: 'Keep your lead elbow close on the jab.',
  cross_reach: 'Send your glove all the way to the target.',
  cross_hip: 'Turn your back hip with the cross.',
  cross_guard: 'Keep your lead glove near your cheek on the cross.',
  guard_return: 'Nice reach. Now bring it straight back.',
};

// TODO(ta-review): review new warm Tamil coaching lines with native speaker
export const WARM_FIX_TEXT_TA: Record<FixKey, string> = {
  hands: 'கையுறைகளை உங்கள் கன்னங்களுக்கு அருகே கொண்டு வாருங்கள்.',
  elbows: 'முழங்கைகளை விலா எலும்புகளுக்கு அருகே வைத்திருங்கள்.',
  chin: 'தாடையை சிறிது கீழே அழுத்துங்கள்.',
  stance: 'கால்களை தோள்பட்டையை விட சிறிது அகலமாக வையுங்கள்.',
  jab_reach: 'முன் கையுறையை முழுமையாக நேராக நீட்டுங்கள்.',
  jab_guard: 'ஜாப் அடிக்கும்போது பின் கையுறையை கன்னத்தில் வைத்திருங்கள்.',
  jab_elbow: 'ஜாப் அடிக்கும்போது முழங்கையை உள்ளே வைத்திருங்கள்.',
  cross_reach: 'கையுறையை இலக்கு வரை முழுமையாக நீட்டுங்கள்.',
  cross_hip: 'கிராஸ் அடிக்கும்போது பின் இடுப்பை சுழற்றுங்கள்.',
  cross_guard: 'கிராஸ் அடிக்கும்போது முன் கையுறையை கன்னத்தில் வைத்திருங்கள்.',
  guard_return: 'நல்ல நீட்சி. இப்போது நேராக கார்டுக்கு கொண்டு வாருங்கள்.',
};

export interface CueDirectorInput {
  nowMs: number;
  controller?: { phase: RoundPhase; pauseReason: PauseReason; gateMessage: string | null } | null;
  snapshot?: FormSnapshot | null;
  /** True when the user's hands are reliably visible (never cue hands if unseen). */
  handsVisible?: boolean;
  voiceMode?: VoiceMode;
  lang?: 'en' | 'ta';
}

export interface EndOfRoundSummaryLines {
  doneWell: string | null;
  workOn: string | null;
  videoCtaLabel: string;
}

/**
 * Stage 7: Single CueDirector deciding everything spoken and shown on screen.
 *
 * Priority order: light > body > posture > still > technique > praise.
 * - >= 6s between spoken cues
 * - Same cue not spoken again within 20s and at most twice per round (silent after)
 * - One technique focus per round; acknowledged once when fixed
 * - Technique correction only spoken if seen in >= 3 of last 5 punches OR held >= 2s
 * - Never tells the user to raise hands that are already up or cannot be seen
 */
export class CueDirector {
  private lastSpokenMs = -Infinity;
  private cueLastSpokenMs = new Map<string, number>();
  private cueSpokenCount = new Map<string, number>();

  private badSince = new Map<FixKey, number>();
  private goodSince = new Map<FixKey, number>();
  private recentPunchFixes: Array<FixKey | null> = [];

  private roundFocus: FixKey | null = null;
  private focusFixedAcknowledged = false;

  reset(): void {
    this.lastSpokenMs = -Infinity;
    this.cueLastSpokenMs.clear();
    this.cueSpokenCount.clear();
    this.badSince.clear();
    this.goodSince.clear();
    this.recentPunchFixes = [];
    this.roundFocus = null;
    this.focusFixedAcknowledged = false;
  }

  getRoundFocus(): FixKey | null {
    return this.roundFocus;
  }

  update(input: CueDirectorInput): DirectedCue | null {
    const { nowMs, controller, snapshot, handsVisible = true, voiceMode = 'on', lang = 'en' } = input;
    const suffix = lang === 'ta' ? '-ta' : '';

    // 1. Light gate (highest priority)
    if (controller?.pauseReason === 'light' && controller.gateMessage) {
      return this.emit(
        'gate-light',
        'light',
        controller.gateMessage,
        'amber',
        `cue-light${suffix}.wav`,
        nowMs,
        voiceMode,
      );
    }

    // 2. Body gate
    if (controller?.pauseReason === 'body' && controller.gateMessage) {
      return this.emit(
        'gate-body',
        'body',
        controller.gateMessage,
        'amber',
        `cue-step-back${suffix}.wav`,
        nowMs,
        voiceMode,
      );
    }

    // 3. Posture gate
    if (controller?.pauseReason === 'posture' && controller.gateMessage) {
      return this.emit(
        'gate-posture',
        'posture',
        controller.gateMessage,
        'amber',
        `cue-posture${suffix}.wav`,
        nowMs,
        voiceMode,
      );
    }

    // 4. Still gate
    if (controller?.phase === 'still' && controller.gateMessage) {
      return this.emit(
        'gate-still',
        'still',
        controller.gateMessage,
        'amber',
        `cue-ready${suffix}.wav`,
        nowMs,
        voiceMode,
      );
    }

    if (!snapshot) return null;

    // Track punch-level faults (sliding window of last 5 punches)
    if (snapshot.punch) {
      this.recentPunchFixes.push(snapshot.punch.fix);
      if (this.recentPunchFixes.length > CUE_DIRECTOR_CONFIG.punchWindowSize) {
        this.recentPunchFixes.shift();
      }
    }

    // Track sustained frame-level faults (>= 2s)
    // Never flag hands when hands are not visible or already up (>= CUE_BELOW)
    const frameChecks: Array<[FixKey, number]> = [['chin', snapshot.parts.chin]];
    if (handsVisible) {
      frameChecks.push(['hands', snapshot.parts.hands]);
    } else {
      this.badSince.delete('hands');
    }
    if (snapshot.parts.elbows !== null) {
      frameChecks.push(['elbows', snapshot.parts.elbows]);
    }
    if (snapshot.stance !== null) {
      frameChecks.push(['stance', snapshot.stance]);
    }

    for (const [key, val] of frameChecks) {
      if (val < CUE_BELOW) {
        if (!this.badSince.has(key)) this.badSince.set(key, nowMs);
        this.goodSince.delete(key);
      } else {
        this.badSince.delete(key);
        if (!this.goodSince.has(key)) this.goodSince.set(key, nowMs);
      }
    }

    // Check if the current round focus has been fixed and acknowledge once
    if (this.roundFocus && !this.focusFixedAcknowledged) {
      const goodAt = this.goodSince.get(this.roundFocus);
      const recentHasFocus = this.recentPunchFixes.slice(-3).includes(this.roundFocus);
      const isFrameFocus =
        this.roundFocus === 'hands' ||
        this.roundFocus === 'elbows' ||
        this.roundFocus === 'chin' ||
        this.roundFocus === 'stance';
      const fixedFrame = isFrameFocus && goodAt !== undefined && nowMs - goodAt >= CUE_DIRECTOR_CONFIG.fixedAcknowledgeMs;
      const fixedPunch = !isFrameFocus && this.recentPunchFixes.length >= 3 && !recentHasFocus && snapshot.punch !== null;
      if (fixedFrame || fixedPunch) {
        this.focusFixedAcknowledged = true;
        const ackText =
          lang === 'ta'
            ? 'நல்ல திருத்தம். இதைத் தொடருங்கள்.' // TODO(ta-review)
            : 'Nice adjustment. Keep that up.';
        return this.emit('praise-fixed', 'praise', ackText, 'green', `cue-nice-fix${suffix}.wav`, nowMs, voiceMode);
      }
    }

    // 5. Technique cue (one focus per round; spoken only if >= 3/5 punches OR held >= 2s)
    let candidateFix: FixKey | null = null;

    // Check punch-window faults (>= 3 of last 5)
    const punchCounts = new Map<FixKey, number>();
    for (const f of this.recentPunchFixes) {
      if (f) punchCounts.set(f, (punchCounts.get(f) ?? 0) + 1);
    }
    for (const [k, count] of punchCounts.entries()) {
      if (count >= CUE_DIRECTOR_CONFIG.punchFaultThreshold) {
        if (!this.roundFocus || this.roundFocus === k) {
          candidateFix = k;
          break;
        }
      }
    }

    // Check sustained frame faults (>= 2s)
    if (!candidateFix) {
      let worstVal = Infinity;
      for (const [k, val] of frameChecks) {
        const since = this.badSince.get(k);
        if (since !== undefined && nowMs - since >= CUE_DIRECTOR_CONFIG.sustainedFaultMs && val < worstVal) {
          if (!this.roundFocus || this.roundFocus === k) {
            worstVal = val;
            candidateFix = k;
          }
        }
      }
    }

    if (candidateFix) {
      if (!this.roundFocus) this.roundFocus = candidateFix;
      const text = lang === 'ta' ? WARM_FIX_TEXT_TA[candidateFix] : WARM_FIX_TEXT_EN[candidateFix];
      return this.emit(
        `fix-${candidateFix}`,
        'technique',
        text,
        'blue',
        `fix-${candidateFix}${suffix}.wav`,
        nowMs,
        voiceMode,
      );
    }

    // 6. Praise — ONLY on the frame a real counted punch finished cleanly!
    if (snapshot.punch && snapshot.punch.score >= 80 && !snapshot.punch.fix) {
      const praiseText =
        lang === 'ta'
          ? 'நல்ல குத்து!' // TODO(ta-review)
          : snapshot.punch.type === 'jab'
            ? 'Clean jab.'
            : snapshot.punch.type === 'cross'
              ? 'Clean cross.'
              : 'Clean punch.';
      return this.emit('praise-punch', 'praise', praiseText, 'green', `cue-good-punch${suffix}.wav`, nowMs, voiceMode);
    }

    return null;
  }

  private emit(
    id: string,
    category: CueCategory,
    text: string,
    tone: MessageBarTone,
    voiceFile: string,
    nowMs: number,
    voiceMode: VoiceMode,
  ): DirectedCue {
    const isImportant = category === 'light' || category === 'body' || category === 'posture' || category === 'still';

    let allowVoice = voiceMode === 'on' || (voiceMode === 'important' && isImportant);
    const spokenCount = this.cueSpokenCount.get(id) ?? 0;
    const lastThisMs = this.cueLastSpokenMs.get(id) ?? -Infinity;

    if (allowVoice) {
      if (nowMs - this.lastSpokenMs < CUE_DIRECTOR_CONFIG.minSpokenGapMs) {
        allowVoice = false;
      } else if (nowMs - lastThisMs < CUE_DIRECTOR_CONFIG.sameCueGapMs) {
        allowVoice = false;
      } else if (spokenCount >= CUE_DIRECTOR_CONFIG.maxSpokenPerRound) {
        allowVoice = false;
      }
    }

    if (allowVoice) {
      this.lastSpokenMs = nowMs;
      this.cueLastSpokenMs.set(id, nowMs);
      this.cueSpokenCount.set(id, spokenCount + 1);
    }

    return {
      id,
      category,
      text,
      tone,
      speak: allowVoice,
      voiceFile,
    };
  }
}

/**
 * End-of-round warm summary: one true thing done well + one thing to work on + video CTA.
 */
export function buildEndOfRoundSummary(params: {
  guard: number | null;
  jab: number | null;
  cross: number | null;
  roundFocus: FixKey | null;
  validPunches: number;
}): EndOfRoundSummaryLines {
  let doneWell: string | null = null;
  if (params.validPunches >= 5) {
    if (params.guard !== null && params.guard >= 80) {
      doneWell = 'You kept your gloves high by your cheeks.';
    } else if (params.jab !== null && params.jab >= 80) {
      doneWell = 'Your jab had clean reach and snap.';
    } else if (params.cross !== null && params.cross >= 80) {
      doneWell = 'Your cross was clean and well balanced.';
    }
  }

  const workOn = params.roundFocus ? WARM_FIX_TEXT_EN[params.roundFocus] : null;
  return {
    doneWell,
    workOn,
    videoCtaLabel: "Watch today's coach video",
  };
}
