import type { FixKey } from '../live/formScore';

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
    demoToggle: string;
    stepBack: string;
    comeCloser: string;
    boxCue: string;
    timeCue: string;
    calibratingCue: string;
  }
> = {
  en: {
    headline: 'Your AI boxing coach in your pocket',
    subtitle: 'Real-time form tracking and spoken fixes while you shadowbox. No wearables, no video uploaded.',
    startRound: 'Start a round',
    step1: 'Stand back',
    step1Sub: '2–3 m away',
    step2: 'Calibrate',
    step2Sub: '3 s guard',
    step3: 'Box',
    step3Sub: 'Live fixes',
    demoToggle: 'Demo Mode (no camera replay)',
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
    demoToggle: 'டெமோ பயன்முறை (கேமரா இல்லை)',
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
