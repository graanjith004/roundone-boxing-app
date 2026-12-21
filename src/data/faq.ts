/** Part 10: In-app Help & FAQ in English and Tamil (2-3 short lines per answer). */
import type { Language } from '../lib/i18n';

export interface FaqItem {
  id: string;
  q: Record<Language, string>;
  a: Record<Language, string>;
}

export const PILOT_FAQ_ITEMS: readonly FaqItem[] = [
  {
    id: 'what-is-roundone',
    q: {
      en: 'What is RoundOne?',
      ta: 'RoundOne என்றால் என்ன?',
    },
    a: {
      en: 'RoundOne is a boxing training companion that helps you practice drills, time your rounds, and stay connected with your coach and club.',
      ta: 'RoundOne என்பது பயிற்சிகள், ரவுண்ட் டைமர் மற்றும் உங்கள் பயிற்சியாளருடன் இணைந்து குத்துச்சண்டை பயிற்சி செய்ய உதவும் செயலி.',
    },
  },
  {
    id: 'camera-privacy',
    q: {
      en: 'Does my camera video leave my phone?',
      ta: 'எனது கேமரா வீடியோ எனது போனிலிருந்து வெளியே செல்லுமா?',
    },
    a: {
      en: 'No. Your camera video stays on your device and is never uploaded or stored on any server. Only numeric scores are saved if you choose to share progress.',
      ta: 'இல்லை. உங்கள் கேமரா வீடியோ உங்கள் போனிலேயே இருக்கும்; எந்த சர்வருக்கும் பதிவேற்றப்படாது. நீங்கள் அனுமதித்தால் மட்டுமே மதிப்பெண்கள் சேமிக்கப்படும்.',
    },
  },
  {
    id: 'free-and-trial',
    q: {
      en: 'What is free and what is the 14-day AI trial?',
      ta: 'எது இலவசம், 14 நாள் AI சோதனை என்றால் என்ன?',
    },
    a: {
      en: 'GIF drills, the round timer, guided sessions without camera, and club pages stay free forever. Camera AI tracking is free for 14 days from first sign-in, and stays active while you belong to an approved pilot club.',
      ta: 'GIF பயிற்சிகள், ரவுண்ட் டைமர் மற்றும் கிளப் பக்கங்கள் எப்போதும் இலவசம். கேமரா AI கண்காணிப்பு முதல் உள்நுழைவிலிருந்து 14 நாட்கள் இலவசம்; அனுமதிக்கப்பட்ட பைலட் கிளப் உறுப்பினர்களுக்கு தொடரும்.',
    },
  },
  {
    id: 'how-fees-work',
    q: {
      en: 'How do club fees work?',
      ta: 'கிளப் கட்டணங்கள் எவ்வாறு செயல்படுகின்றன?',
    },
    a: {
      en: 'You pay your monthly fee directly to your coach using their UPI ID or cash. RoundOne never takes, holds, or moves money.',
      ta: 'மாதாந்திர கட்டணத்தை உங்கள் பயிற்சியாளரின் UPI ID அல்லது பணமாக நேரடியாக செலுத்துவீர்கள். RoundOne பணத்தை கையாள்வதில்லை.',
    },
  },
  {
    id: 'what-receipt-means',
    q: {
      en: 'What does a receipt mean?',
      ta: 'ரசீது என்றால் என்ன?',
    },
    a: {
      en: 'A numbered receipt is a record created when your coach marks your direct payment as paid. You can view or save it as a PDF from your club page.',
      ta: 'நீங்கள் நேரடியாக செலுத்திய கட்டணத்தை பயிற்சியாளர் உறுதிப்படுத்தியதும் உருவாக்கப்படும் எண்ணிடப்பட்ட பதிவு இது. இதை PDF ஆக சேமிக்கலாம்.',
    },
  },
  {
    id: 'sparring-rules',
    q: {
      en: 'What are the sparring rules and cancellation policy?',
      ta: 'ஸ்பாரிங் விதிகள் மற்றும் ரத்து கொள்கை என்ன?',
    },
    a: {
      en: 'Follow your coach, wear gloves and a mouthguard, and accept the sparring waiver before your first request. Cancelling inside your club’s window (default 12 hours) is marked as a late cancel.',
      ta: 'பயிற்சியாளரைப் பின்பற்றி கையுறைகள் மற்றும் மவுத்கார்ட் அணியவும்; முதல் கோரிக்கைக்கு முன் ஒப்புதல் அளிக்கவும். 12 மணி நேரத்திற்குள் ரத்து செய்தால் தாமத ரத்தாக பதிவு செய்யப்படும்.',
    },
  },
  {
    id: 'leave-club',
    q: {
      en: 'How do I leave a club?',
      ta: 'ஒரு கிளப்பிலிருந்து எவ்வாறு வெளியேறுவது?',
    },
    a: {
      en: 'Open your club page, go to the Info tab, tap Leave club, and confirm. Leaving stops sharing your training progress with that coach.',
      ta: 'உங்கள் கிளப் பக்கத்தில் Info பகுதிக்குச் சென்று Leave club என்பதைத் தட்டி உறுதிப்படுத்தவும். வெளியேறியதும் பயிற்சி விவரம் பகிர்வு நிறுத்தப்படும்.',
    },
  },
  {
    id: 'delete-account',
    q: {
      en: 'How do I delete my account and data?',
      ta: 'எனது கணக்கு மற்றும் தரவை எவ்வாறு நீக்குவது?',
    },
    a: {
      en: 'Go to Profile and tap Delete my account. Your profile, workout logs, usage history, and club memberships will be deleted.',
      ta: 'Profile பக்கத்தில் Delete my account என்பதைத் தட்டவும். உங்கள் சுயவிவரம், பயிற்சி பதிவுகள் மற்றும் கிளப் உறுப்பினர் விவரங்கள் நீக்கப்படும்.',
    },
  },
  {
    id: 'contact',
    q: {
      en: 'Who do I contact for help?',
      ta: 'உதவிக்கு யாரைத் தொடர்பு கொள்வது?',
    },
    a: {
      en: 'For club timings, fees, or sparring, contact your coach via the club page. For RoundOne app support, email support@roundone.ai.',
      ta: 'கிளப் நேரங்கள், கட்டணம் அல்லது ஸ்பாரிங் பற்றி உங்கள் பயிற்சியாளரைத் தொடர்பு கொள்ளவும். செயலி உதவிக்கு support@roundone.ai என்ற மின்னஞ்சலுக்கு எழுதவும்.',
    },
  },
];
