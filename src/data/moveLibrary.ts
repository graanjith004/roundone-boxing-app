/**
 * Move library for the 30-day drill plan.
 * All frames are drawn orthodox (left foot forward) and mirrored for southpaw
 * via getDrillTransform() at render time.
 */

export type MoveId =
  | 'guard'
  | 'jab'
  | 'cross'
  | 'step-in-out'
  | 'pivot'
  | 'lead-hook'
  | 'rear-hook'
  | 'lead-uppercut'
  | 'rear-uppercut'
  | 'jab-body'
  | 'cross-body'
  | 'slip'
  | 'roll'
  | 'parry'
  | 'high-guard';

export interface DrillMove {
  id: MoveId;
  name: string;
  nameTa: string;
  /** Core coaching cue shown in orthodox terms (lead/rear or swappable left/right). */
  keyPoint: string;
  keyPointTa: string;
  /** True only when all frames for this move are verified and present in public/. */
  mediaReady: boolean;
  /** Relative paths under public/ (played in order as a looping frame demo). */
  frames: readonly string[];
}

export const MOVE_LIBRARY: Record<MoveId, DrillMove> = {
  guard: {
    id: 'guard',
    name: 'Guard and stance',
    nameTa: 'கார்ட் மற்றும் நிலைப்பாடு',
    keyPoint: 'Left foot forward, knees soft, both hands up by your cheeks, chin tucked.',
    keyPointTa: 'முன் கால் முன்னால், முழங்கால்கள் தளர்வாக, இரு கைகளும் கன்னத்தின் அருகே, தாடை கீழே.',
    mediaReady: true,
    frames: ['drills/moves/guard/frame-1.webp'],
  },
  jab: {
    id: 'jab',
    name: 'Jab',
    nameTa: 'ஜாப்',
    keyPoint: 'Snap the lead hand straight out and back; rear hand stays glued to your cheek.',
    keyPointTa: 'முன் கையை நேராக வேகமாக அடித்து திரும்ப எடுங்கள்; பின் கை கன்னத்தில் ஒட்டியிருக்கட்டும்.',
    mediaReady: true,
    frames: ['drills/moves/jab/frame-1.webp', 'drills/moves/jab/frame-2.webp', 'drills/moves/jab/frame-3.webp'],
  },
  cross: {
    id: 'cross',
    name: 'Cross',
    nameTa: 'கிராஸ்',
    keyPoint: 'Turn the rear foot and hip, drive the rear hand straight, lead hand at your cheek.',
    keyPointTa: 'பின் காலையும் இடுப்பையும் சுழற்றி பின் கையை நேராக அடியுங்கள்; முன் கை கன்னத்தில் இருக்கட்டும்.',
    mediaReady: true,
    frames: ['drills/moves/cross/frame-1.webp', 'drills/moves/cross/frame-2.webp', 'drills/moves/cross/frame-3.webp'],
  },
  'step-in-out': {
    id: 'step-in-out',
    name: 'Step in, step out',
    nameTa: 'முன்னேறி பின்வாங்கல்',
    keyPoint: 'Front foot leads going in, back foot leads going out; feet never cross.',
    keyPointTa: 'முன்னேறும்போது முன் கால் முதலில், பின்வாங்கும்போது பின் கால் முதலில்; கால்கள் குறுக்கிடக் கூடாது.',
    mediaReady: false,
    frames: [],
  },
  pivot: {
    id: 'pivot',
    name: 'Pivot on the front foot',
    nameTa: 'முன் காலில் பிவட்',
    keyPoint: 'Front foot stays planted on its ball, back foot swings round.',
    keyPointTa: 'முன் கால் விரல் பகுதியில் ஊன்றியிருக்க, பின் காலை சுற்றி நகர்த்துங்கள்.',
    mediaReady: false,
    frames: [],
  },
  'lead-hook': {
    id: 'lead-hook',
    name: 'Lead hook',
    nameTa: 'லீட் ஹூக்',
    keyPoint: 'Elbow at shoulder height, front foot and hip turn.',
    keyPointTa: 'முழங்கை தோள்பட்டை உயரத்தில் இருக்க, முன் காலும் இடுப்பும் சுழலட்டும்.',
    mediaReady: true,
    frames: [
      'drills/moves/lead-hook/frame-1.webp',
      'drills/moves/lead-hook/frame-2.webp',
      'drills/moves/lead-hook/frame-3.webp',
    ],
  },
  'rear-hook': {
    id: 'rear-hook',
    name: 'Rear hook',
    nameTa: 'ரியர் ஹூக்',
    keyPoint: 'Back heel lifts, hip turns, lead hand at the cheek.',
    keyPointTa: 'பின் குதிகால் உயர்ந்து இடுப்பு சுழலட்டும்; முன் கை கன்னத்தில் இருக்கட்டும்.',
    mediaReady: false,
    frames: [],
  },
  'lead-uppercut': {
    id: 'lead-uppercut',
    name: 'Lead uppercut',
    nameTa: 'லீட் அப்பர்கட்',
    keyPoint: 'Small knee bend, palm faces you as the lead hand drives up.',
    keyPointTa: 'முழங்காலை சிறிது மடக்கி, உள்ளங்கை உங்களைப் பார்த்தபடி முன் கையை மேல்நோக்கி அடியுங்கள்.',
    mediaReady: false,
    frames: [],
  },
  'rear-uppercut': {
    id: 'rear-uppercut',
    name: 'Rear uppercut',
    nameTa: 'ரியர் அப்பர்கட்',
    keyPoint: 'Back hip drives up, lead hand stays at the cheek.',
    keyPointTa: 'பின் இடுப்பு மேல்நோக்கி உந்த, முன் கை கன்னத்தில் இருக்கட்டும்.',
    mediaReady: false,
    frames: [],
  },
  'jab-body': {
    id: 'jab-body',
    name: 'Jab to the body',
    nameTa: 'உடலுக்கு ஜாப்',
    keyPoint: 'Knees bend, back stays straight, eyes forward.',
    keyPointTa: 'முழங்கால்களை மடக்கி, முதுகு நேராக, கண்கள் முன்னால் பார்த்தபடி அடியுங்கள்.',
    mediaReady: false,
    frames: [],
  },
  'cross-body': {
    id: 'cross-body',
    name: 'Cross to the body',
    nameTa: 'உடலுக்கு கிராஸ்',
    keyPoint: 'Knees bend, lead hand protects the face.',
    keyPointTa: 'முழங்கால்களை மடக்கி, முன் கை முகத்தைப் பாதுகாத்தபடி அடியுங்கள்.',
    mediaReady: false,
    frames: [],
  },
  slip: {
    id: 'slip',
    name: 'Slip left and right',
    nameTa: 'இடது மற்றும் வலது ஸ்லிப்',
    keyPoint: 'Head moves just outside the line, hands stay up.',
    keyPointTa: 'தலை நேர்கோட்டிலிருந்து சிறிது வெளியே நகரட்டும்; கைகள் மேலே இருக்கட்டும்.',
    mediaReady: false,
    frames: [],
  },
  roll: {
    id: 'roll',
    name: 'Roll under a hook',
    nameTa: 'ஹூக் கீழ் ரோல்',
    keyPoint: 'Bend the knees in a U shape, not the waist.',
    keyPointTa: 'இடுப்பை அல்ல, முழங்கால்களை U வடிவில் மடக்கி நகருங்கள்.',
    mediaReady: false,
    frames: [],
  },
  parry: {
    id: 'parry',
    name: 'Parry the jab',
    nameTa: 'ஜாப் பாரி (தடுத்து விலக்கல்)',
    keyPoint: 'Small tap with the rear hand, no reaching.',
    keyPointTa: 'கையை நீட்டாமல் பின் கையால் சிறிய தட்டு தட்டி விலக்குங்கள்.',
    mediaReady: false,
    frames: [],
  },
  'high-guard': {
    id: 'high-guard',
    name: 'High guard block',
    nameTa: 'ஹை கார்ட் தடுப்பு',
    keyPoint: 'Hands on the forehead, elbows in tight.',
    keyPointTa: 'கைகள் நெற்றியில், முழங்கைகள் உள்ளே இறுக்கமாக இருக்கட்டும்.',
    mediaReady: false,
    frames: [],
  },
};

export const NEW_MOVE_IDS: readonly MoveId[] = [
  'step-in-out',
  'pivot',
  'lead-hook',
  'rear-hook',
  'lead-uppercut',
  'rear-uppercut',
  'jab-body',
  'cross-body',
  'slip',
  'roll',
  'parry',
  'high-guard',
];

export const ALL_MOVE_IDS: readonly MoveId[] = ['guard', 'jab', 'cross', ...NEW_MOVE_IDS];
