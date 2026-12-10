import { resolvePublicUrl } from './workouts';

export type ClubSpecialty =
  | 'Beginner-Friendly'
  | 'Sparring'
  | 'Conditioning'
  | 'Competition'
  | 'Womens Batch';

export type ClubVideoCategory = 'Technique' | 'Defense' | 'Conditioning' | 'Footwork';

export type ClubMoveCategory = 'Stance' | 'Footwork' | 'Punch' | 'Hook' | 'Defense';

export interface ClubMoveClip {
  id: string;
  order: number;
  name: string;
  category: ClubMoveCategory;
  level: 'Beginner' | 'Intermediate' | 'All Levels';
  durationSec: number;
  sourceStartSec: number;
  sourceEndSec: number;
  sourceTimestampLabel: string;
  /** Looping H.264 + AAC clip under public/ (e.g. clubs/limitless-boxing/01-basic-stance.mp4) */
  videoUrl: string;
  /** Poster thumbnail under public/ (e.g. clubs/limitless-boxing/01-basic-stance.jpg) */
  posterUrl: string;
  coachCue: string;
  keyPoints: string[];
  commonMistake: string;
}

export interface ClubMoveSet {
  id: string;
  title: string;
  subtitle: string;
  coachName: string;
  totalDurationSec: number;
  sourceVideoTitle: string;
  sourceVideoUrl: string;
  moves: ClubMoveClip[];
}

export interface ClubMembershipPlan {
  id: string;
  name: string;
  priceInr: number;
  cadenceLabel: string;
  perks: string[];
  recommended?: boolean;
}

export interface ClubTrainingVideo {
  id: string;
  title: string;
  coachName: string;
  durationMin: number;
  level: 'Beginner' | 'Intermediate' | 'All Levels';
  category: ClubVideoCategory;
  summary: string;
  cues: string[];
  /** Verified sequential image frames under public/drills/... or public/clubs/... */
  frames: string[];
  /** Optional real looping coach video clip under public/clubs/... */
  videoClip?: string;
  /** Optional poster thumbnail under public/clubs/... */
  poster?: string;
  /** Exact clip duration in seconds for short looping coach moves */
  durationSec?: number;
  /** Source timestamp range in coach reference video */
  sourceTimestampLabel?: string;
  /** Common mistake to avoid for this move */
  commonMistake?: string;
}

export interface ClubScheduleSlot {
  id: string;
  days: string;
  time: string;
  sessionName: string;
  coachName: string;
}

export interface ClubPart {
  id: string;
  name: string;
  detail: string;
}

export interface ClubCoach {
  name: string;
  role: string;
  experience: string;
}

export interface BoxingClub {
  id: string;
  name: string;
  area: string;
  city: string;
  /** Full street address displayed on the club detail screen when available. */
  address?: string;
  distanceKm: number;
  rating: number;
  reviewCount: number;
  memberCount: number;
  tagline: string;
  about: string;
  monthlyFeeInr: number;
  openHours: string;
  specialties: ClubSpecialty[];
  accentColor: string;
  coaches: ClubCoach[];
  parts: ClubPart[];
  schedule: ClubScheduleSlot[];
  membershipPlans: ClubMembershipPlan[];
  trainingVideos: ClubTrainingVideo[];
  /** Marks the real partner club owned by the Coach Account with curated video move sets */
  isPartnerClub?: boolean;
  /** Coach account handle displayed in Coach Portal and Club view */
  coachAccountHandle?: string;
  /** Curated short-clip coach move set (looping real video clips) */
  moveSet?: ClubMoveSet;
}

export const LIMITLESS_BOXING_CLUB_ID = 'limitless-boxing';

/** Internal-only source reference metadata (never displayed in UI). */
const LIMITLESS_BOXING_SOURCE_URL = 'https://www.youtube.com/watch?v=RracgCY_CdY';
const LIMITLESS_BOXING_SOURCE_TITLE = 'Boxing Footwork Bible — UNFC (Unga Fight Coach)';

const LEGACY_CLUB_ID_ALIASES: Readonly<Record<string, string>> = {
  'sample-club-a': LIMITLESS_BOXING_CLUB_ID,
};

const LEGACY_PLAN_ID_ALIASES: Readonly<Record<string, string>> = {
  'sca-monthly': 'lb-monthly',
  'sca-quarterly': 'lb-quarterly',
};

const LEGACY_MOVE_ID_ALIASES: Readonly<Record<string, string>> = {
  'sca-move-1-stance': 'lb-move-1-stance',
  'sca-move-2-footwork': 'lb-move-2-footwork',
  'sca-move-3-jab-cross': 'lb-move-3-jab-cross',
  'sca-move-4-lead-hook': 'lb-move-4-lead-hook',
  'sca-move-5-weight-shift': 'lb-move-5-weight-shift',
  'sca-move-6-sidestep': 'lb-move-6-sidestep',
};

/** Maps legacy saved localStorage club IDs to their current canonical club ID. */
export function normalizeClubId(clubId: string | null | undefined): string | null {
  if (!clubId) return null;
  return LEGACY_CLUB_ID_ALIASES[clubId] ?? clubId;
}

/** Maps legacy saved localStorage membership plan IDs to their current canonical ID. */
export function normalizePlanId(planId: string): string {
  return LEGACY_PLAN_ID_ALIASES[planId] ?? planId;
}

/** Maps legacy saved localStorage move/video IDs to their current canonical ID. */
export function normalizeMoveId(moveId: string): string {
  return LEGACY_MOVE_ID_ALIASES[moveId] ?? moveId;
}

export const LIMITLESS_BOXING_MOVESET: ClubMoveSet = {
  id: 'limitless-boxing-fundamentals-30s',
  title: 'Coach Fundamental Move Set (30s)',
  subtitle: '6 essential stance, footwork, straight punch, hook & counter drills from Limitless Boxing',
  coachName: 'Limitless Boxing Coach',
  totalDurationSec: 30,
  sourceVideoTitle: LIMITLESS_BOXING_SOURCE_TITLE,
  sourceVideoUrl: LIMITLESS_BOXING_SOURCE_URL,
  moves: [
    {
      id: 'lb-move-1-stance',
      order: 1,
      name: 'Basic Boxing Stance & High Guard',
      category: 'Stance',
      level: 'Beginner',
      durationSec: 4.5,
      sourceStartSec: 155.3,
      sourceEndSec: 159.8,
      sourceTimestampLabel: '02:35 – 02:40',
      videoUrl: 'clubs/limitless-boxing/01-basic-stance.mp4',
      posterUrl: 'clubs/limitless-boxing/01-basic-stance.jpg',
      coachCue: 'Stagger your feet shoulder-width apart, soften your knees, tuck your chin, and glue both fists to cheekbone height.',
      keyPoints: [
        'Lead foot pointed slightly inward, rear heel slightly raised for balance.',
        'Elbows tucked close to your ribs to protect the body.',
        'Eyes looking forward over high knuckles with chin down.',
      ],
      commonMistake: 'Standing with feet on a single narrow tightrope line or dropping hands to chest level.',
    },
    {
      id: 'lb-move-2-footwork',
      order: 2,
      name: 'Double-Leg Boxing Footwork',
      category: 'Footwork',
      level: 'Beginner',
      durationSec: 5.0,
      sourceStartSec: 883.0,
      sourceEndSec: 888.0,
      sourceTimestampLabel: '14:43 – 14:48',
      videoUrl: 'clubs/limitless-boxing/02-boxing-footwork.mp4',
      posterUrl: 'clubs/limitless-boxing/02-boxing-footwork.jpg',
      coachCue: 'Glide forward and back in one rhythmic bounce on the balls of your feet without ever crossing your ankles.',
      keyPoints: [
        'Keep identical stance spacing before and after every step.',
        'Stay light on the balls of your feet — avoid flat-footed stomping.',
        'Maintain a tight high guard throughout every step in and out.',
      ],
      commonMistake: 'Hopping straight up vertically or bringing feet together so you lose balance.',
    },
    {
      id: 'lb-move-3-jab-cross',
      order: 3,
      name: 'Straight Jab & Cross (1-2 Punch)',
      category: 'Punch',
      level: 'Beginner',
      durationSec: 5.5,
      sourceStartSec: 1197.0,
      sourceEndSec: 1202.5,
      sourceTimestampLabel: '19:57 – 20:02',
      videoUrl: 'clubs/limitless-boxing/03-jab-cross.mp4',
      posterUrl: 'clubs/limitless-boxing/03-jab-cross.jpg',
      coachCue: 'Step in behind a sharp lead jab, then rotate your rear hip and shoulder to drive the straight cross down the centerline.',
      keyPoints: [
        'Snap the lead jab straight out without flaring your elbow.',
        'Keep the non-punching hand glued to your cheek at all times.',
        'Turn the rear hip and back foot as the cross extends, then snap back to guard.',
      ],
      commonMistake: 'Leaning your head past your lead knee or dropping the lead hand when firing the cross.',
    },
    {
      id: 'lb-move-4-lead-hook',
      order: 4,
      name: 'Lead Hook & Pivot Angle',
      category: 'Hook',
      level: 'Intermediate',
      durationSec: 5.0,
      sourceStartSec: 2143.5,
      sourceEndSec: 2148.5,
      sourceTimestampLabel: '35:43 – 35:48',
      videoUrl: 'clubs/limitless-boxing/04-lead-hook-pivot.mp4',
      posterUrl: 'clubs/limitless-boxing/04-lead-hook-pivot.jpg',
      coachCue: 'Raise your lead elbow level with your fist at 90 degrees and rotate your lead hip and foot together through the hook arc.',
      keyPoints: [
        'Lock your elbow at roughly 90 degrees parallel to the floor.',
        'Pivot your lead foot and turn your hips so torso power drives the hook.',
        'Keep your rear glove glued to your jaw while hooking.',
      ],
      commonMistake: 'Winding the arm way back (telegraphing) or slapping with a low dropped elbow.',
    },
    {
      id: 'lb-move-5-weight-shift',
      order: 5,
      name: 'Weight Shift & Power Counter',
      category: 'Defense',
      level: 'Intermediate',
      durationSec: 5.5,
      sourceStartSec: 2790.0,
      sourceEndSec: 2795.5,
      sourceTimestampLabel: '46:30 – 46:35',
      videoUrl: 'clubs/limitless-boxing/05-weight-shift-counter.mp4',
      posterUrl: 'clubs/limitless-boxing/05-weight-shift-counter.jpg',
      coachCue: 'Load your weight cleanly into your legs while slipping off-line, then uncoil through the hips into a sharp counter.',
      keyPoints: [
        'Bend at the knees and hips rather than folding forward at the waist.',
        'Transfer weight smoothly from front leg to back leg as you pivot and counter.',
        'Keep eyes locked forward on your opponent throughout the shift.',
      ],
      commonMistake: 'Bending the back forward with eyes looking at the floor instead of sitting into your stance.',
    },
    {
      id: 'lb-move-6-sidestep',
      order: 6,
      name: 'Side-Step Escape & Counter Hook',
      category: 'Footwork',
      level: 'Intermediate',
      durationSec: 4.5,
      sourceStartSec: 3854.5,
      sourceEndSec: 3859.0,
      sourceTimestampLabel: '64:14 – 64:19',
      videoUrl: 'clubs/limitless-boxing/06-sidestep-counter.mp4',
      posterUrl: 'clubs/limitless-boxing/06-sidestep-counter.jpg',
      coachCue: 'Fire a straight lead punch, explode laterally off the centerline with a side step, and immediately return an angled hook.',
      keyPoints: [
        'Push off the opposite foot cleanly to create a sharp new attack angle.',
        'Land balanced in stance so you can counter the instant your feet touch.',
        'Exit off the centerline instead of backing straight up.',
      ],
      commonMistake: 'Stepping sideways with crossed legs or forgetting to bring your guard back after the counter.',
    },
  ],
};

function mapMoveCategoryToVideoCategory(cat: ClubMoveCategory): ClubVideoCategory {
  if (cat === 'Footwork') return 'Footwork';
  if (cat === 'Defense' || cat === 'Stance') return 'Defense';
  return 'Technique';
}

const LIMITLESS_BOXING_TRAINING_VIDEOS: ClubTrainingVideo[] = LIMITLESS_BOXING_MOVESET.moves.map((m) => ({
  id: m.id,
  title: m.name,
  coachName: LIMITLESS_BOXING_MOVESET.coachName,
  durationMin: 1,
  durationSec: m.durationSec,
  level: m.level,
  category: mapMoveCategoryToVideoCategory(m.category),
  summary: m.coachCue,
  cues: m.keyPoints,
  frames: [m.posterUrl],
  videoClip: m.videoUrl,
  poster: m.posterUrl,
  sourceTimestampLabel: m.sourceTimestampLabel,
  commonMistake: m.commonMistake,
}));

export const BOXING_CLUBS: readonly BoxingClub[] = [
  {
    id: LIMITLESS_BOXING_CLUB_ID,
    name: 'Limitless Boxing',
    area: 'Anna Nagar West',
    city: 'Chennai',
    address: '6th Avenue, Anna Nagar West, Chennai, Tamil Nadu 600040',
    distanceKm: 0.8,
    rating: 4.9,
    reviewCount: 86,
    memberCount: 64,
    tagline: '30s real-footage stance, footwork, punch & hook move set',
    about:
      'Limitless Boxing in Anna Nagar West, Chennai — featuring real looping coach move clips covering orthodox stance, double-leg footwork, straight 1-2 punches, lead hook pivot, weight shift, and side-step counters.',
    monthlyFeeInr: 1750,
    openHours: '7:00 AM – 9:30 PM',
    specialties: ['Beginner-Friendly', 'Sparring', 'Conditioning'],
    accentColor: '#2557ff',
    isPartnerClub: true,
    coachAccountHandle: '@limitless__boxing',
    coaches: [
      {
        name: 'Limitless Boxing Coach',
        role: 'Head Coach · Limitless Boxing',
        experience: 'Stance, Footwork, Guard Discipline, Straight Punches & Hook Mechanics',
      },
    ],
    parts: [
      { id: 'mat', name: 'Footwork & Stance Mat', detail: 'Dedicated padded floor for stance, pivot & side-step drills' },
      { id: 'bags', name: 'Heavy Bag Row', detail: '8 hanging bags for 1-2 combos, hooks & weight transfer' },
      { id: 'mirror', name: 'Coach Demo & Form Wall', detail: 'Mirror wall paired with the 30s Coach Move Set' },
      { id: 'ring', name: 'Technical Sparring Zone', detail: 'Controlled angle work & counter-punching rounds' },
    ],
    schedule: [
      { id: 'lb-s1', days: 'Mon · Wed · Fri', time: '7:00 AM', sessionName: 'Stance & Double-Leg Footwork', coachName: 'Limitless Boxing Coach' },
      { id: 'lb-s2', days: 'Tue · Thu', time: '7:00 PM', sessionName: '1-2 Punches, Lead Hook & Pivots', coachName: 'Limitless Boxing Coach' },
      { id: 'lb-s3', days: 'Saturday', time: '7:30 AM', sessionName: 'Weight Shift & Side-Step Counters', coachName: 'Limitless Boxing Coach' },
    ],
    membershipPlans: [
      {
        id: 'lb-monthly',
        name: 'Limitless Boxing Monthly Pass',
        priceInr: 1750,
        cadenceLabel: 'per month',
        recommended: true,
        perks: ['Full 30s Coach Move Set (6 looping video drills)', 'All daily stance, footwork & striking batches', 'Coach progress & drill assignments'],
      },
      {
        id: 'lb-quarterly',
        name: 'Fundamentals 3-Month Pack',
        priceInr: 4600,
        cadenceLabel: 'for 3 months',
        perks: ['Save ₹650 over monthly', 'Unlimited coach move library access', 'Bi-weekly hook & footwork form checks'],
      },
    ],
    moveSet: LIMITLESS_BOXING_MOVESET,
    trainingVideos: LIMITLESS_BOXING_TRAINING_VIDEOS,
  },
  {
    id: 'gym-1',
    name: 'Madras Boxing Club',
    area: 'Mylapore',
    city: 'Chennai',
    distanceKm: 1.4,
    rating: 4.8,
    reviewCount: 142,
    memberCount: 128,
    tagline: 'Classic fundamentals, sharp guard discipline & beginner-friendly ring work',
    about:
      'One of Mylapore’s most welcoming boxing clubs. Known for structured beginner foundations, daily shadowboxing clinics, and coach-led guard drills.',
    monthlyFeeInr: 1800,
    openHours: '6:00 AM – 9:00 PM',
    specialties: ['Beginner-Friendly', 'Sparring', 'Conditioning'],
    accentColor: '#ff3b30',
    coaches: [
      { name: 'Coach Sanmitra', role: 'Head Boxing Coach', experience: '9 yrs · Fundamentals & Guard' },
      { name: 'Coach Karthikeyan', role: 'Conditioning Lead', experience: '6 yrs · Footwork & Bag Work' },
    ],
    parts: [
      { id: 'ring', name: '16ft Practice Ring', detail: 'Technical sparring & ring-craft sessions' },
      { id: 'bags', name: 'Heavy Bag Zone', detail: '12 leather heavy bags + double-end bags' },
      { id: 'mirror', name: 'Shadowboxing Mirror Wall', detail: 'Full-length stance & guard check area' },
      { id: 'recovery', name: 'Mobility & Warm-up Floor', detail: 'Skipping, shoulder prep & cool-down mats' },
    ],
    schedule: [
      { id: 's1', days: 'Mon · Wed · Fri', time: '6:30 AM', sessionName: 'Boxing Foundations & Guard', coachName: 'Coach Sanmitra' },
      { id: 's2', days: 'Tue · Thu', time: '7:00 PM', sessionName: '1-2 Combos & Heavy Bag', coachName: 'Coach Karthikeyan' },
      { id: 's3', days: 'Saturday', time: '7:30 AM', sessionName: 'Light Technical Sparring', coachName: 'Coach Sanmitra' },
    ],
    membershipPlans: [
      {
        id: 'mbc-monthly',
        name: 'Monthly Club Pass',
        priceInr: 1800,
        cadenceLabel: 'per month',
        recommended: true,
        perks: ['Unlimited club batches', 'Full club training video library', 'Weekly guard check-ins'],
      },
      {
        id: 'mbc-quarterly',
        name: 'Quarterly Fighter Pass',
        priceInr: 4800,
        cadenceLabel: 'for 3 months',
        perks: ['Save ₹600 over monthly', 'All club training videos', '2 coach sparring reviews'],
      },
    ],
    trainingVideos: [
      {
        id: 'mbc-vid-1',
        title: 'High Guard & Quick Return Drill',
        coachName: 'Coach Sanmitra',
        durationMin: 8,
        level: 'Beginner',
        category: 'Defense',
        summary: 'Snap your jab out and pull your glove straight back to your cheekbone before resetting.',
        cues: [
          'Keep both hands glued to cheekbone height.',
          'Snap the lead jab straight out without flaring your elbow.',
          'Pull the fist straight back along the exact same line.',
        ],
        frames: ['drills/jab-cross/frame-1.png', 'drills/jab-cross/frame-2.png', 'drills/jab-cross/frame-3.png', 'drills/jab-cross/frame-4.png'],
      },
      {
        id: 'mbc-vid-2',
        title: 'Mylapore 1-2 Rhythm Shadowboxing',
        coachName: 'Coach Sanmitra',
        durationMin: 10,
        level: 'All Levels',
        category: 'Technique',
        summary: 'Build smooth jab-cross hip rotation with crisp breathing and balanced stance.',
        cues: [
          'Start in balanced shoulder-width stance with chin tucked.',
          'Rotate your rear hip and pivot your back foot on the cross.',
          'Reset immediately into high guard after every 1-2.',
        ],
        frames: ['drills/jab-cross-gloves/frame-1.png', 'drills/jab-cross-gloves/frame-2.png', 'drills/jab-cross-gloves/frame-3.png', 'drills/jab-cross-gloves/frame-4.png'],
      },
      {
        id: 'mbc-vid-3',
        title: 'Pre-Session Shoulder & Footwork Flow',
        coachName: 'Coach Karthikeyan',
        durationMin: 6,
        level: 'Beginner',
        category: 'Footwork',
        summary: 'Loosen shoulders and activate light boxing steps before throwing combinations.',
        cues: [
          'Big controlled arm circles to open the shoulders.',
          'Stay light on the balls of your feet during shadow footwork.',
          'Keep your knees soft and stance width steady.',
        ],
        frames: ['drills/warmup/arm-circles-1.png', 'drills/warmup/shoulder-rolls-1.png', 'drills/warmup/shadow-footwork-1.png', 'drills/warmup/shadow-footwork-2.png'],
      },
    ],
  },
  {
    id: 'gym-2',
    name: 'Marina Warriors',
    area: 'Santhome',
    city: 'Chennai',
    distanceKm: 2.3,
    rating: 4.9,
    reviewCount: 98,
    memberCount: 95,
    tagline: 'High-tempo conditioning, competition prep & sharp counter-punching',
    about:
      'Coastal boxing gym in Santhome built for high-energy conditioning and crisp technical sparring with veteran amateur coaches.',
    monthlyFeeInr: 2200,
    openHours: '5:30 AM – 8:30 PM',
    specialties: ['Sparring', 'Competition', 'Conditioning'],
    accentColor: '#ff9500',
    coaches: [
      { name: 'Coach Bhuvanesh', role: 'Competition Coach', experience: '10 yrs · Timing & Counters' },
      { name: 'Coach Deepak', role: 'Strength & Stamina', experience: '5 yrs · Boxing HIIT' },
    ],
    parts: [
      { id: 'ring', name: 'Competition Ring', detail: 'Full 18ft ring for structured sparring' },
      { id: 'speed', name: 'Speed & Reflex Bay', detail: 'Speed bags, reflex balls & slip lines' },
      { id: 'turf', name: 'Agility Turf Strip', detail: 'Ladder footwork & explosive conditioning' },
    ],
    schedule: [
      { id: 's1', days: 'Mon – Fri', time: '6:00 AM', sessionName: 'Warriors Conditioning & Combos', coachName: 'Coach Deepak' },
      { id: 's2', days: 'Mon · Wed · Fri', time: '6:30 PM', sessionName: 'Counter-Punching & Timing', coachName: 'Coach Bhuvanesh' },
      { id: 's3', days: 'Saturday', time: '8:00 AM', sessionName: 'Open Sparring Rounds', coachName: 'Coach Bhuvanesh' },
    ],
    membershipPlans: [
      {
        id: 'mw-monthly',
        name: 'Warriors Monthly',
        priceInr: 2200,
        cadenceLabel: 'per month',
        recommended: true,
        perks: ['All conditioning & sparring classes', 'Club counter-punch video pack', 'Monthly form score check'],
      },
      {
        id: 'mw-pro',
        name: 'Competition Prep (3 mo)',
        priceInr: 5900,
        cadenceLabel: 'for 3 months',
        perks: ['Priority sparring slots', '1-on-1 corner coaching notes', 'Full video library access'],
      },
    ],
    trainingVideos: [
      {
        id: 'mw-vid-1',
        title: 'Crisp Cross Power & Hip Drive',
        coachName: 'Coach Bhuvanesh',
        durationMin: 9,
        level: 'Intermediate',
        category: 'Technique',
        summary: 'Generate clean power on your rear cross without leaning forward or dropping your lead hand.',
        cues: [
          'Keep your lead hand tucked to your cheek as the rear hand fires.',
          'Pivot the rear heel and drive your hip through.',
          'Exhale sharply and return straight to guard.',
        ],
        frames: ['drills/jab-cross-gloves/frame-2.png', 'drills/jab-cross-gloves/frame-3.png', 'drills/jab-cross-gloves/frame-4.png', 'drills/jab-cross-gloves/frame-1.png'],
      },
      {
        id: 'mw-vid-2',
        title: '3-Minute Cardio Burnout Warm-up',
        coachName: 'Coach Deepak',
        durationMin: 7,
        level: 'All Levels',
        category: 'Conditioning',
        summary: 'Raise your heart rate fast with jumping jacks and crisp boxing footwork bursts.',
        cues: [
          'Stay rhythmic and light on your toes during jumping jacks.',
          'Transition immediately into boxing stance footwork.',
          'Keep breathing controlled between bursts.',
        ],
        frames: ['drills/warmup/jumping-jacks-1.png', 'drills/warmup/jumping-jacks-2.png', 'drills/warmup/shadow-footwork-1.png', 'drills/warmup/shadow-footwork-2.png'],
      },
    ],
  },
  {
    id: 'gym-3',
    name: 'Anna Nagar Punchers',
    area: 'Anna Nagar',
    city: 'Chennai',
    distanceKm: 4.1,
    rating: 4.7,
    reviewCount: 116,
    memberCount: 110,
    tagline: 'Beginner boxing, evening fitness batches & supportive women’s sessions',
    about:
      'Spacious modern boxing club in Anna Nagar with dedicated beginner cohorts, women’s boxing batches, and mobility recovery classes.',
    monthlyFeeInr: 1600,
    openHours: '6:00 AM – 9:30 PM',
    specialties: ['Beginner-Friendly', 'Womens Batch', 'Conditioning'],
    accentColor: '#34c759',
    coaches: [
      { name: 'Coach Meena', role: 'Head Fitness & Beginner Coach', experience: '7 yrs · Foundations & Mobility' },
      { name: 'Coach Vignesh', role: 'Padwork Specialist', experience: '6 yrs · Focus Mitts' },
    ],
    parts: [
      { id: 'pads', name: 'Focus Mitt Studio', detail: 'Dedicated 1-on-1 and partner padwork space' },
      { id: 'bags', name: 'Aqua & Heavy Bags', detail: 'Low-impact aqua bags for wrist comfort' },
      { id: 'stretch', name: 'Stretch & Breathwork Deck', detail: 'Guided post-round cool-down zone' },
    ],
    schedule: [
      { id: 's1', days: 'Mon – Sat', time: '7:00 AM', sessionName: 'Beginner Boxing Basics', coachName: 'Coach Meena' },
      { id: 's2', days: 'Tue · Thu · Sat', time: '5:30 PM', sessionName: 'Women’s Boxing & Conditioning', coachName: 'Coach Meena' },
      { id: 's3', days: 'Mon · Wed · Fri', time: '7:30 PM', sessionName: 'Padwork & Combinations', coachName: 'Coach Vignesh' },
    ],
    membershipPlans: [
      {
        id: 'anp-monthly',
        name: 'Standard Monthly',
        priceInr: 1600,
        cadenceLabel: 'per month',
        recommended: true,
        perks: ['All beginner & evening batches', 'Club home-drill video library', 'Free hand-wrap workshop'],
      },
      {
        id: 'anp-flex',
        name: 'Weekend Pack (8 classes)',
        priceInr: 1100,
        cadenceLabel: 'per month',
        perks: ['Any 8 sessions per month', 'Full club video library', 'Mobility recovery access'],
      },
    ],
    trainingVideos: [
      {
        id: 'anp-vid-1',
        title: 'First-Timer Jab & Stance Blueprint',
        coachName: 'Coach Meena',
        durationMin: 8,
        level: 'Beginner',
        category: 'Technique',
        summary: 'Step-by-step stance setup and relaxed jab mechanics for brand-new boxers.',
        cues: [
          'Place lead foot forward and rear heel slightly raised.',
          'Keep elbows tucked close to your ribs.',
          'Extend the jab smoothly without shrugging shoulders.',
        ],
        frames: ['drills/jab-cross/frame-1.png', 'drills/jab-cross/frame-2.png', 'drills/jab-cross/frame-1.png', 'drills/jab-cross/frame-4.png'],
      },
      {
        id: 'anp-vid-2',
        title: 'Post-Boxing Mobility & Breathing Reset',
        coachName: 'Coach Meena',
        durationMin: 6,
        level: 'All Levels',
        category: 'Conditioning',
        summary: 'Release shoulder tension and lower your heart rate cleanly after intense rounds.',
        cues: [
          'Pull arm gently across chest for 30 seconds each side.',
          'Open chest and triceps without arching your lower back.',
          'Finish with slow nasal inhales and long exhales.',
        ],
        frames: ['drills/cooldown/shoulder-stretch-1.png', 'drills/cooldown/triceps-chest-1.png', 'drills/cooldown/hip-calf-1.png', 'drills/cooldown/recovery-breathing-1.png'],
      },
    ],
  },
  {
    id: 'gym-4',
    name: 'Adyar Fight Lab',
    area: 'Adyar',
    city: 'Chennai',
    distanceKm: 3.0,
    rating: 4.8,
    reviewCount: 79,
    memberCount: 84,
    tagline: 'Technique-first boxing lab with small-group form coaching',
    about:
      'Boutique technical boxing studio in Adyar focusing on clean footwork angles, video form breakdown, and controlled small-group batches.',
    monthlyFeeInr: 2400,
    openHours: '6:30 AM – 9:00 PM',
    specialties: ['Beginner-Friendly', 'Sparring', 'Womens Batch'],
    accentColor: '#5e9eff',
    coaches: [
      { name: 'Coach Arvind', role: 'Technical Director', experience: '11 yrs · Footwork & Angles' },
    ],
    parts: [
      { id: 'lab', name: 'Form Analysis Bay', detail: 'Tripod stations for AI camera form checks' },
      { id: 'ring', name: 'Technical Ring', detail: 'Controlled drills and partner defense work' },
    ],
    schedule: [
      { id: 's1', days: 'Mon · Wed · Fri', time: '7:00 AM', sessionName: 'Footwork & Range Control', coachName: 'Coach Arvind' },
      { id: 's2', days: 'Tue · Thu', time: '6:30 PM', sessionName: 'Defense & Slip Mechanics', coachName: 'Coach Arvind' },
    ],
    membershipPlans: [
      {
        id: 'afl-monthly',
        name: 'Lab Membership',
        priceInr: 2400,
        cadenceLabel: 'per month',
        recommended: true,
        perks: ['Small-group batches (max 10)', 'Full technical video library', 'Bi-weekly form review'],
      },
    ],
    trainingVideos: [
      {
        id: 'afl-vid-1',
        title: 'Shadow Footwork & Guard Balance',
        coachName: 'Coach Arvind',
        durationMin: 9,
        level: 'All Levels',
        category: 'Footwork',
        summary: 'Move forward, backward, and laterally without ever crossing your feet or dropping your hands.',
        cues: [
          'Lead foot steps first when moving forward; rear foot first moving back.',
          'Keep knees slightly bent and weight 50/50.',
          'Hands stay high through every pivot.',
        ],
        frames: ['drills/warmup/shadow-footwork-1.png', 'drills/warmup/shadow-footwork-2.png', 'drills/jab-cross/frame-1.png', 'drills/jab-cross/frame-2.png'],
      },
    ],
  },
  {
    id: 'gym-5',
    name: 'Velachery Ring Academy',
    area: 'Velachery',
    city: 'Chennai',
    distanceKm: 5.6,
    rating: 4.6,
    reviewCount: 64,
    memberCount: 72,
    tagline: 'Affordable neighborhood boxing club for students & working pros',
    about:
      'Community-driven boxing academy in Velachery offering early morning and late evening sessions focused on stamina, discipline, and crisp basics.',
    monthlyFeeInr: 1400,
    openHours: '5:45 AM – 9:30 PM',
    specialties: ['Beginner-Friendly', 'Conditioning'],
    accentColor: '#a855f7',
    coaches: [
      { name: 'Coach Prakash', role: 'Head Coach', experience: '8 yrs · Amateur Boxing' },
    ],
    parts: [
      { id: 'bags', name: 'Open Bag Floor', detail: '10 heavy bags & jump-rope zone' },
      { id: 'ring', name: 'Training Square', detail: 'Partner drills & group warm-ups' },
    ],
    schedule: [
      { id: 's1', days: 'Mon – Sat', time: '6:00 AM', sessionName: 'Morning Boxing Bootcamp', coachName: 'Coach Prakash' },
      { id: 's2', days: 'Mon – Fri', time: '8:00 PM', sessionName: 'After-Work Heavy Bag', coachName: 'Coach Prakash' },
    ],
    membershipPlans: [
      {
        id: 'vra-monthly',
        name: 'Community Monthly',
        priceInr: 1400,
        cadenceLabel: 'per month',
        recommended: true,
        perks: ['All morning & evening classes', 'Club home-practice videos', 'Beginner glove loaners'],
      },
    ],
    trainingVideos: [
      {
        id: 'vra-vid-1',
        title: '10-Minute After-Work Stress Buster',
        coachName: 'Coach Prakash',
        durationMin: 10,
        level: 'Beginner',
        category: 'Conditioning',
        summary: 'Quick warm-up straight into clean jab-cross combos and active recovery shakeouts.',
        cues: [
          'Shake out arms and loosen shoulders before starting.',
          'Throw rhythmic 1-2 combos for 60 seconds at a steady pace.',
          'Finish with deep recovery breaths.',
        ],
        frames: ['drills/warmup/arm-circles-2.png', 'drills/jab-cross/frame-2.png', 'drills/jab-cross/frame-3.png', 'drills/rest/shake-out-1.png'],
      },
    ],
  },
];

export function getClubById(clubId: string | null | undefined): BoxingClub | null {
  const normalized = normalizeClubId(clubId);
  if (!normalized) return null;
  return BOXING_CLUBS.find((c) => c.id === normalized) ?? null;
}

/**
 * Only Limitless Boxing (the partner club) is a real club. Every other
 * listing is invented demo content and must be labelled "SAMPLE" on screen.
 */
export function isSampleListing(club: BoxingClub): boolean {
  return !club.isPartnerClub;
}

export function getPartnerClub(): BoxingClub {
  return BOXING_CLUBS.find((c) => c.id === LIMITLESS_BOXING_CLUB_ID) ?? BOXING_CLUBS[0];
}

export function getClubMoveSetDurationSec(moves: readonly ClubMoveClip[]): number {
  return Math.round(moves.reduce((acc, m) => acc + m.durationSec, 0) * 10) / 10;
}

export function getClubAreas(): string[] {
  return Array.from(new Set(BOXING_CLUBS.map((c) => c.area)));
}

export function resolveClubFrameUrl(path: string): string {
  return resolvePublicUrl(path);
}
