import type { FixKey } from '../live/formScore';
import type { ProgramLevel } from '../data/programs';
import type { SkipReasonId } from './skipReasons';

export type Language = 'en' | 'ta';

const LANG_KEY = 'roundone_lang';

export function loadLanguage(): Language {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      const v = window.localStorage.getItem(LANG_KEY);
      if (v === 'ta' || v === 'en') return v;
    }
  } catch {
    // ignore storage errors
  }
  return 'en';
}

export function saveLanguage(lang: Language): void {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.setItem(LANG_KEY, lang);
    }
  } catch {
    // ignore storage errors
  }
}

export const UI_COPY: Record<
  Language,
  {
    headline: string;
    subtitle: string;
    startRound: string;
    step1: string;
    step1Sub: string;
    step2: string;
    step2Sub: string;
    step3: string;
    step3Sub: string;
    stepBack: string;
    comeCloser: string;
    boxCue: string;
    timeCue: string;
    calibratingCue: string;
  }
> = {
  en: {
    headline: 'Train with AI in your pocket',
    subtitle: 'Real-time form tracking and spoken fixes while you shadowbox. No wearables, no video uploaded.',
    startRound: 'Start a round',
    step1: 'Stand back',
    step1Sub: '2–3 m away',
    step2: 'Calibrate',
    step2Sub: '3 s guard',
    step3: 'Box',
    step3Sub: 'Live fixes',
    stepBack: 'Step back',
    comeCloser: 'Come closer',
    boxCue: 'Box!',
    timeCue: 'Time!',
    calibratingCue: 'Hold your guard. Calibrating.',
  },
  ta: {
    headline: 'உங்கள் பாக்கெட்டில் AI குத்துச்சண்டை பயிற்சியாளர்',
    subtitle: 'நேரடி வடிவ கண்காணிப்பு மற்றும் குரல் திருத்தங்கள். வீடியோ போனிலேயே இருக்கும்.',
    startRound: 'ரவுண்ட் தொடங்கு',
    step1: 'பின்னால் நில்',
    step1Sub: '2–3 மீ தூரம்',
    step2: 'அளவிடு',
    step2Sub: '3 வினாடி கார்ட்',
    step3: 'குத்துச்சண்டை',
    step3Sub: 'நேரடி திருத்தம்',
    stepBack: 'பின்னால் செல்லவும்',
    comeCloser: 'அருகில் வாருங்கள்',
    boxCue: 'தொடங்கு!',
    timeCue: 'நேரம் முடிந்தது!',
    calibratingCue: 'கார்ட் நிலையில் இருங்கள். அளவிடுகிறது.',
  },
};

export const FIX_SPEECH: Record<Language, Record<FixKey, string>> = {
  en: {
    hands: 'Hands up!',
    elbows: 'Elbows in!',
    chin: 'Chin down!',
    stance: 'Fix your stance width!',
    jab_reach: 'Extend the jab fully!',
    jab_guard: 'Keep your rear hand up on the jab!',
    jab_elbow: 'Keep your elbow tucked on the jab!',
    cross_reach: 'Extend the cross fully!',
    cross_hip: 'Turn your hip on the cross!',
    cross_guard: 'Keep your lead hand up on the cross!',
    guard_return: 'Snap your hand back to guard!',
  },
  ta: {
    hands: 'கைகளை மேலே வை!',
    elbows: 'முழங்கை உள்ளே வை!',
    chin: 'தாடையை கீழே வை!',
    stance: 'கால் இடைவெளி சரிசெய்!',
    jab_reach: 'ஜாப் முழுமையாக நீட்டு!',
    jab_guard: 'ஜாப் அடிக்கும்போது பின் கையை மேலே வை!',
    jab_elbow: 'ஜாப் அடிக்கும்போது முழங்கை உள்ளே வை!',
    cross_reach: 'கிராஸ் முழுமையாக நீட்டு!',
    cross_hip: 'கிராஸ் அடிக்கும்போது இடுப்பை சுழற்று!',
    cross_guard: 'கிராஸ் அடிக்கும்போது முன் கையை மேலே வை!',
    guard_return: 'அடித்ததும் கையை கார்டுக்கு கொண்டு வா!',
  },
};

export function speechForFix(key: FixKey, lang: Language): string {
  return FIX_SPEECH[lang][key] ?? FIX_SPEECH.en[key];
}

export function speechLocale(lang: Language): string {
  return lang === 'ta' ? 'ta-IN' : 'en-IN';
}

export interface ProgramsCopy {
  sectionTitle: string;
  sectionSubtitle: string;
  durationAndDrills: string;
  viewProgram: string;
  backToPrograms: string;
  whatYouWillLearn: string;
  sessionsHeading: string;
  weekLabel: (week: 1 | 2) => string;
  sessionsProgress: (done: number, total: number) => string;
  sessionLabel: (n: number) => string;
  startSession: (n: number) => string;
  doneBadge: string;
  nextBadge: string;
  upcomingBadge: string;
  roundsCount: (n: number) => string;
  practiceRoundNotice: string;
  practiceRoundSubtext: string;
  levels: Record<ProgramLevel, string>;
  programNames: Record<string, string>;
  programSummaries: Record<string, string>;
  drillLabels: Record<string, string>;
  drillOneLiners: Record<string, string>;
}

export const PROGRAMS_COPY: Record<Language, ProgramsCopy> = {
  en: {
    sectionTitle: 'Programs',
    sectionSubtitle: '2-week structured tracks with real Limitless Boxing coach clips',
    durationAndDrills: '2 weeks · 3 drills',
    viewProgram: 'View program',
    backToPrograms: 'Back to programs',
    whatYouWillLearn: 'What you will learn',
    sessionsHeading: '6 Sessions',
    weekLabel: (week) => `Week ${week}`,
    sessionsProgress: (done, total) => `${done}/${total} sessions`,
    sessionLabel: (n) => `Session ${n}`,
    startSession: (n) => `Start session ${n}`,
    doneBadge: 'Done',
    nextBadge: 'Next',
    upcomingBadge: 'Up next',
    roundsCount: (n) => `${n} rounds`,
    practiceRoundNotice: 'Practice round: follow the coach clip',
    practiceRoundSubtext: 'No live camera score — match the coach video and focus on clean form.',
    levels: {
      Beginner: 'Beginner',
      'Beginner+': 'Beginner+',
      Intermediate: 'Intermediate',
    },
    programNames: {
      'boxing-foundations': 'Boxing Foundations',
      'hooks-and-pivots': 'Hooks & Pivots',
      'defence-and-counter': 'Defence & Counter',
    },
    programSummaries: {
      'boxing-foundations': 'Build a tight high guard, light footwork, and crisp 1-2 straight punches.',
      'hooks-and-pivots': 'Learn tight lead hooks, pivot angles, and smooth weight-shift counters.',
      'defence-and-counter': 'Evade off the centerline with side-steps, weight shifts, and sharp 1-2s.',
    },
    drillLabels: {
      'lb-move-1-stance': 'Stance',
      'lb-move-2-footwork': 'Footwork',
      'lb-move-3-jab-cross': 'Jab-Cross',
      'lb-move-4-lead-hook': 'Lead Hook Pivot',
      'lb-move-5-weight-shift': 'Weight Shift Counter',
      'lb-move-6-sidestep': 'Side-step Counter',
    },
    drillOneLiners: {
      'lb-move-1-stance': 'Balanced orthodox stance, chin tucked, and tight high guard.',
      'lb-move-2-footwork': 'Light double-leg step-and-slide without crossing your feet.',
      'lb-move-3-jab-cross': 'Crisp straight 1-2 punches with hip rotation and fast guard return.',
      'lb-move-4-lead-hook': '90-degree lead hook driven by hip and lead-foot rotation.',
      'lb-move-5-weight-shift': 'Load into your legs off-line and uncoil into a sharp counter.',
      'lb-move-6-sidestep': 'Explode off the centerline laterally and return an angled hook.',
    },
  },
  ta: {
    sectionTitle: 'பயிற்சி திட்டங்கள்',
    sectionSubtitle: 'லிமிட்லெஸ் பாக்சிங் பயிற்சியாளர் வீடியோக்களுடன் 2 வார திட்டங்கள்',
    durationAndDrills: '2 வாரங்கள் · 3 பயிற்சிகள்',
    viewProgram: 'திட்டத்தை பார்',
    backToPrograms: 'திட்டங்களுக்கு திரும்பு',
    whatYouWillLearn: 'நீங்கள் கற்றுக்கொள்வது',
    sessionsHeading: '6 அமர்வுகள்',
    weekLabel: (week) => `வாரம் ${week}`,
    sessionsProgress: (done, total) => `${done}/${total} அமர்வுகள்`,
    sessionLabel: (n) => `அமர்வு ${n}`,
    startSession: (n) => `அமர்வு ${n} தொடங்கு`,
    doneBadge: 'முடிந்தது',
    nextBadge: 'அடுத்தது',
    upcomingBadge: 'வரவிருப்பது',
    roundsCount: (n) => `${n} சுற்றுகள்`,
    practiceRoundNotice: 'பயிற்சி சுற்று: பயிற்சியாளர் வீடியோவைப் பின்தொடரவும்',
    practiceRoundSubtext: 'நேரடி கேமரா மதிப்பெண் இல்லை — பயிற்சியாளர் வீடியோவைப் பார்த்து வடிவத்தில் கவனம் செலுத்துங்கள்.',
    levels: {
      Beginner: 'தொடக்க நிலை',
      'Beginner+': 'தொடக்க நிலை+',
      Intermediate: 'நடுத்தர நிலை',
    },
    programNames: {
      'boxing-foundations': 'பாக்சிங் அடிப்படைகள்',
      'hooks-and-pivots': 'ஹூக் மற்றும் பிவட்',
      'defence-and-counter': 'தற்காப்பு மற்றும் எதிர் தாக்குதல்',
    },
    programSummaries: {
      'boxing-foundations': 'உறுதியான ஹை கார்ட், இலகுவான கால் நகர்வு, மற்றும் நேர் 1-2 குத்துகளைப் பழகுங்கள்.',
      'hooks-and-pivots': 'துல்லியமான லீட் ஹூக், பிவட் கோணங்கள் மற்றும் எடை மாற்ற எதிர் குத்துகளைக் கற்றுக்கொள்ளுங்கள்.',
      'defence-and-counter': 'பக்கவாட்டு நகர்வு, எடை மாற்றம் மற்றும் கூர்மையான 1-2 எதிர் குத்துகளைப் பயிற்சி செய்யுங்கள்.',
    },
    drillLabels: {
      'lb-move-1-stance': 'நிலைப்பாடு (ஸ்டான்ஸ்)',
      'lb-move-2-footwork': 'கால் நகர்வு',
      'lb-move-3-jab-cross': 'ஜாப்-கிராஸ்',
      'lb-move-4-lead-hook': 'லீட் ஹூக் பிவட்',
      'lb-move-5-weight-shift': 'எடை மாற்ற எதிர் குத்து',
      'lb-move-6-sidestep': 'பக்கவாட்டு எதிர் தாக்குதல்',
    },
    drillOneLiners: {
      'lb-move-1-stance': 'சமநிலையான நிலைப்பாடு, தாடை கீழே, மற்றும் உயர்ந்த கார்ட்.',
      'lb-move-2-footwork': 'கால்களைக் குறுக்கிடாமல் இலகுவான முன்னும் பின்னும் நகர்வு.',
      'lb-move-3-jab-cross': 'இடுப்பு சுழற்சியுடன் வேகமான 1-2 நேர் குத்துகள் மற்றும் கார்ட் திரும்பல்.',
      'lb-move-4-lead-hook': 'இடுப்பு மற்றும் முன் கால் சுழற்சியுடன் 90 டிகிரி லீட் ஹூக்.',
      'lb-move-5-weight-shift': 'கால்களில் எடையை மாற்றி கூர்மையான எதிர் குத்து வீசுதல்.',
      'lb-move-6-sidestep': 'நேர்கோட்டிலிருந்து பக்கவாட்டில் நகர்ந்து கோண ஹூக் அடித்தல்.',
    },
  },
};

export interface SkipSheetCopy {
  title: string;
  subtitle: string;
  reasons: Record<SkipReasonId, string>;
  keepGoing: string;
  safetyTitle: string;
  safetyMessage: string;
  safetyExit: string;
  pausedForBreakNotice: string;
}

export const SKIP_SHEET_COPY: Record<Language, SkipSheetCopy> = {
  en: {
    title: 'Why are you skipping?',
    subtitle: 'Saved locally on your device only.',
    reasons: {
      need_break: 'Need a break',
      too_difficult: 'Too difficult',
      no_space_or_equipment: 'No space or equipment',
      pain_or_discomfort: 'Pain or discomfort',
      something_else: 'Something else',
    },
    keepGoing: 'Keep going',
    safetyTitle: 'Stop & Rest',
    safetyMessage:
      'Stop immediately if you feel pain, dizziness, or shortness of breath. Rest now and see a doctor if pain continues.',
    safetyExit: 'Exit Session',
    pausedForBreakNotice: 'Session paused for a break. Resume whenever you are ready.',
  },
  ta: {
    title: 'ஏன் தவிர்க்கிறீர்கள்?',
    subtitle: 'இந்த சாதனத்தில் மட்டுமே உள்ளூரில் சேமிக்கப்படும்.',
    reasons: {
      need_break: 'சிறு ஓய்வு தேவை',
      too_difficult: 'மிகக் கடினமாக உள்ளது',
      no_space_or_equipment: 'இடம் அல்லது உபகரணம் இல்லை',
      pain_or_discomfort: 'வலி அல்லது அசௌகரியம்',
      something_else: 'வேறு காரணம்',
    },
    keepGoing: 'தொடரவும்',
    safetyTitle: 'நிறுத்தி ஓய்வெடுங்கள்',
    safetyMessage:
      'வலி, தலைச்சுற்றல் அல்லது மூச்சுத் திணறல் ஏற்பட்டால் உடனடியாக நிறுத்துங்கள். இப்போது ஓய்வெடுத்து, வலி தொடர்ந்தால் மருத்துவரை அணுகவும்.',
    safetyExit: 'பயிற்சியிலிருந்து வெளியேறு',
    pausedForBreakNotice: 'ஓய்வுக்காக அமர்வு இடைநிறுத்தப்பட்டது. தயாரானதும் தொடரவும்.',
  },
};

export interface ThirtyDayCopy {
  planTitle: string;
  dayOfTotal: (day: number, total: number) => string;
  startBtn: string;
  startDayBtn: (day: number) => string;
  markDoneBtn: string;
  completedBadge: string;
  todayBadge: string;
  upcomingBadge: string;
  recoveryBadge: string;
  planCompleteTitle: string;
  planCompleteSubtitle: string;
  startAgainBtn: string;
  startAgainConfirm: string;
  confirmYes: string;
  confirmCancel: string;
  backToPlan: string;
  backToDrills: string;
  weekRowLabel: (week: number) => string;
  finalDaysRowLabel: string;
  stanceOrthodox: string;
  stanceSouthpaw: string;
  stanceOrthodoxDesc: string;
  stanceSouthpawDesc: string;
  stepsHeading: string;
  commonMistakeHeading: string;
  southpawTipHeading: string;
  warmupLabel: string;
  cooldownLabel: string;
  movesLabel: string;
  writtenOnlyNote: string;
  completedToast: (day: number) => string;
  progressSummary: (done: number, total: number) => string;
}

export const THIRTY_DAY_COPY: Record<Language, ThirtyDayCopy> = {
  en: {
    planTitle: '30-day plan',
    dayOfTotal: (day, total) => `Day ${day} of ${total}`,
    startBtn: 'Start',
    startDayBtn: (day) => `Start day ${day}`,
    markDoneBtn: 'Mark done',
    completedBadge: 'Done',
    todayBadge: 'Today',
    upcomingBadge: 'Upcoming',
    recoveryBadge: 'Recovery',
    planCompleteTitle: 'Plan complete',
    planCompleteSubtitle: 'You finished all 30 days. Great consistency.',
    startAgainBtn: 'Start again',
    startAgainConfirm: 'Reset your 30-day plan progress and start again from Day 1?',
    confirmYes: 'Yes, start again',
    confirmCancel: 'Cancel',
    backToPlan: 'All 30 days',
    backToDrills: 'Back to drills',
    weekRowLabel: (week) => `Week ${week}`,
    finalDaysRowLabel: 'Days 29–30',
    stanceOrthodox: 'Orthodox',
    stanceSouthpaw: 'Southpaw',
    stanceOrthodoxDesc: 'Left foot forward',
    stanceSouthpawDesc: 'Right foot forward (mirrored)',
    stepsHeading: 'How to do it',
    commonMistakeHeading: 'Common mistake',
    southpawTipHeading: 'Southpaw tip',
    warmupLabel: 'Warm-up',
    cooldownLabel: 'Cool-down',
    movesLabel: 'Focus moves',
    writtenOnlyNote: 'Follow the written steps below (demo pictures for this move are coming soon).',
    completedToast: (day) => `Day ${day} complete!`,
    progressSummary: (done, total) => `${done} of ${total} days done`,
  },
  ta: {
    planTitle: '30 நாள் பயிற்சித் திட்டம்',
    dayOfTotal: (day, total) => `நாள் ${day} / ${total}`,
    startBtn: 'தொடங்கு',
    startDayBtn: (day) => `நாள் ${day} தொடங்கு`,
    markDoneBtn: 'முடிந்ததாக குறி',
    completedBadge: 'முடிந்தது',
    todayBadge: 'இன்று',
    upcomingBadge: 'வரவிருப்பது',
    recoveryBadge: 'ஓய்வு',
    planCompleteTitle: 'திட்டம் முடிந்தது',
    planCompleteSubtitle: '30 நாட்களையும் வெற்றிகரமாக முடித்துவிட்டீர்கள்.',
    startAgainBtn: 'மீண்டும் தொடங்கு',
    startAgainConfirm: 'உங்கள் 30 நாள் முன்னேற்றத்தை அழித்து நாள் 1-இல் இருந்து மீண்டும் தொடங்கவா?',
    confirmYes: 'ஆம், மீண்டும் தொடங்கு',
    confirmCancel: 'ரத்து செய்',
    backToPlan: 'அனைத்து 30 நாட்கள்',
    backToDrills: 'பயிற்சிகளுக்குத் திரும்பு',
    weekRowLabel: (week) => `வாரம் ${week}`,
    finalDaysRowLabel: 'நாட்கள் 29–30',
    stanceOrthodox: 'ஆர்த்தடாக்ஸ்',
    stanceSouthpaw: 'சவுத்பா',
    stanceOrthodoxDesc: 'இடது கால் முன்னால்',
    stanceSouthpawDesc: 'வலது கால் முன்னால் (கண்ணாடிப் பிரதிபலிப்பு)',
    stepsHeading: 'செய்முறை',
    commonMistakeHeading: 'பொதுவான தவறு',
    southpawTipHeading: 'சவுத்பா குறிப்பு',
    warmupLabel: 'வார்ம்-அப்',
    cooldownLabel: 'கூல்-டவுன்',
    movesLabel: 'முக்கிய நகர்வுகள்',
    writtenOnlyNote: 'கீழே உள்ள எழுத்துப் படிகளைப் பின்தொடரவும் (இந்த நகர்வுக்கான படங்கள் விரைவில் சேர்க்கப்படும்).',
    completedToast: (day) => `நாள் ${day} முடிந்தது!`,
    progressSummary: (done, total) => `${done} / ${total} நாட்கள் முடிந்தது`,
  },
};

// ---------------------------------------------------------------------------
// Guided First Screen & First-Time Walkthrough Copy (d19 Part 2)
// ---------------------------------------------------------------------------
export interface GuidedOnboardingCopy {
  step1Label: string;
  step2Label: string;
  step3Label: string;
  pointerStep1: string;
  pointerStep2: string;
  pointerStep3: string;
  roleStudentTitle: string;
  roleCoachTitle: string;
  changeRole: string;
  ageGateTitle: string;
  ageGateSubtitle: string;
  ageAdultBtn: string;
  ageUnder18Btn: string;
  guideSkip: string;
  guideNext: string;
  guideDone: string;
  guideReplayBtn: string;
  studentGuideTitle: string;
  studentGuideSteps: { title: string; detail: string }[];
  coachGuideTitle: string;
  coachGuideSteps: { title: string; detail: string }[];
}

export const GUIDED_ONBOARDING_COPY: Record<Language, GuidedOnboardingCopy> = {
  en: {
    step1Label: 'Step 1 · Health check',
    step2Label: 'Step 2 · Choose your role',
    step3Label: 'Step 3 · Sign in',
    pointerStep1: 'Tap here first',
    pointerStep2: 'Now choose one',
    pointerStep3: 'Now sign in',
    roleStudentTitle: 'Log in as a student',
    roleCoachTitle: 'Log in as a coach',
    changeRole: 'Change',
    ageGateTitle: 'Confirm your age',
    ageGateSubtitle: 'We ask this once to apply the right safety and privacy rules.',
    ageAdultBtn: 'I am 18 or older',
    ageUnder18Btn: 'I am under 18',
    guideSkip: 'Skip',
    guideNext: 'Next',
    guideDone: 'Start training',
    guideReplayBtn: 'Replay first-time guide',
    studentGuideTitle: 'Quick start (3 taps)',
    studentGuideSteps: [
      {
        title: 'Train tab',
        detail: 'Your 30-day boxing plan and coach videos live here.',
      },
      {
        title: 'Day 1',
        detail: 'Tap Day 1 to watch the coach clip and follow the drill steps.',
      },
      {
        title: 'Start',
        detail: 'Tap Start to practise with the timer, then unlock Train with AI.',
      },
    ],
    coachGuideTitle: 'Coach quick start (3 taps)',
    coachGuideSteps: [
      {
        title: 'Videos',
        detail: 'Open the Videos tab in your coach portal.',
      },
      {
        title: '30-day plan',
        detail: 'View all 30 days and see what your students watch on each day.',
      },
      {
        title: 'Replace GIF',
        detail: 'Tap Replace GIF with my video on any day to add your own clip.',
      },
    ],
  },
  // TODO(ta-review): New Tamil strings for d19 Part 2 — please review for natural phrasing.
  ta: {
    step1Label: 'படி 1 · உடல்நல சரிபார்ப்பு', // TODO(ta-review)
    step2Label: 'படி 2 · உங்கள் பங்கைத் தேர்ந்தெடுக்கவும்', // TODO(ta-review)
    step3Label: 'படி 3 · உள்நுழையவும்', // TODO(ta-review)
    pointerStep1: 'முதலில் இங்கே தட்டவும்', // TODO(ta-review)
    pointerStep2: 'இப்போது ஒன்றைத் தேர்ந்தெடுக்கவும்', // TODO(ta-review)
    pointerStep3: 'இப்போது உள்நுழையவும்', // TODO(ta-review)
    roleStudentTitle: 'மாணவராக உள்நுழைக', // TODO(ta-review)
    roleCoachTitle: 'பயிற்சியாளராக உள்நுழைக', // TODO(ta-review)
    changeRole: 'மாற்று', // TODO(ta-review)
    ageGateTitle: 'உங்கள் வயதை உறுதிப்படுத்தவும்', // TODO(ta-review)
    ageGateSubtitle: 'சரியான பாதுகாப்பு மற்றும் தனியுரிமை விதிகளுக்கு இதை ஒருமுறை கேட்கிறோம்.', // TODO(ta-review)
    ageAdultBtn: 'எனக்கு 18 அல்லது அதற்கு மேல் வயது', // TODO(ta-review)
    ageUnder18Btn: 'எனக்கு 18 வயதுக்கு கீழ்', // TODO(ta-review)
    guideSkip: 'தவிர்', // TODO(ta-review)
    guideNext: 'அடுத்து', // TODO(ta-review)
    guideDone: 'பயிற்சியைத் தொடங்கு', // TODO(ta-review)
    guideReplayBtn: 'முதல் முறை வழிகாட்டியை மீண்டும் காட்டு', // TODO(ta-review)
    studentGuideTitle: 'விரைவு தொடக்கம் (3 படிகள்)', // TODO(ta-review)
    studentGuideSteps: [
      {
        title: 'Train தாவல்', // TODO(ta-review)
        detail: 'உங்கள் 30 நாள் பயிற்சித் திட்டமும் பயிற்சியாளர் வீடியோக்களும் இங்கே உள்ளன.', // TODO(ta-review)
      },
      {
        title: 'நாள் 1', // TODO(ta-review)
        detail: 'நாள் 1-ஐத் தட்டி பயிற்சியாளர் வீடியோவையும் படிகளையும் பாருங்கள்.', // TODO(ta-review)
      },
      {
        title: 'தொடங்கு', // TODO(ta-review)
        detail: 'டைமருடன் பயிற்சி செய்ய தொடங்கு என்பதைத் தட்டவும், பிறகு Train with AI திறக்கும்.', // TODO(ta-review)
      },
    ],
    coachGuideTitle: 'பயிற்சியாளர் விரைவு தொடக்கம்', // TODO(ta-review)
    coachGuideSteps: [
      {
        title: 'Videos', // TODO(ta-review)
        detail: 'உங்கள் பயிற்சியாளர் போர்ட்டலில் Videos தாவலைத் திறக்கவும்.', // TODO(ta-review)
      },
      {
        title: '30-day plan', // TODO(ta-review)
        detail: '30 நாட்களையும் பார்த்து, மாணவர்கள் ஒவ்வொரு நாளும் காண்பதைப் பாருங்கள்.', // TODO(ta-review)
      },
      {
        title: 'Replace GIF', // TODO(ta-review)
        detail: 'எந்த நாளிலும் உங்கள் சொந்த வீடியோவைச் சேர்க்க Replace GIF என்பதைத் தட்டவும்.', // TODO(ta-review)
      },
    ],
  },
};

// ---------------------------------------------------------------------------
// Unified camera feature naming (d19 Part 3)
// ---------------------------------------------------------------------------
export interface AiFeatureNames {
  featureName: string;
  historyTitle: string;
  limitNoun: string;
}

export const AI_FEATURE_NAMES: Record<Language, AiFeatureNames> = {
  en: {
    featureName: 'Train with AI',
    historyTitle: 'AI Boxing Round',
    limitNoun: 'AI reviews',
  },
  // TODO(ta-review): Tamil localization for unified AI feature names
  ta: {
    featureName: 'Train with AI', // TODO(ta-review)
    historyTitle: 'AI Boxing Round', // TODO(ta-review)
    limitNoun: 'AI reviews', // TODO(ta-review)
  },
};

/**
 * Maps legacy saved workout titles ("AI Coach Round", "AI Box", "Live AI Box")
 * to the unified display title ("AI Boxing Round") without mutating stored data.
 */
export function formatWorkoutDisplayTitle(
  rawTitle: string | undefined | null,
  category?: string,
  lang: Language = 'en',
): string {
  const names = AI_FEATURE_NAMES[lang] ?? AI_FEATURE_NAMES.en;
  const trimmed = (rawTitle ?? '').trim();
  if (!trimmed) {
    return category === 'live_box' ? names.historyTitle : 'Boxing Training';
  }
  const lower = trimmed.toLowerCase();
  if (
    lower === 'ai coach round' ||
    lower === 'ai box round' ||
    lower === 'live ai box' ||
    lower === 'ai box' ||
    lower === 'ai coach'
  ) {
    return names.historyTitle;
  }
  return trimmed;
}
