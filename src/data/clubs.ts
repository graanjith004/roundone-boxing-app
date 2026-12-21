import coachConfigJson from '../config/coach.config.json';
import {
  CLUB_PLAN_PRICE_MONTHLY_INR,
  ClubPlanStatus,
} from '../config/pricing';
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
  /** External coach-added link (YouTube or Google Drive) */
  externalUrl?: string;
  /** Source type for coach-added videos */
  sourceType?: 'clip' | 'youtube' | 'drive';
  /** Exact clip duration in seconds for short looping coach moves */
  durationSec?: number;
  /** Soft-trim window in seconds (Part 5). */
  startSec?: number | null;
  endSec?: number | null;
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
  /** Firebase Auth UID of the owning coach */
  ownerUid?: string;
  /** Lowercase emails allowed to manage this club (used for Limitless Boxing owners) */
  ownerEmails?: string[];
  /** Club availability status ('active' by default; 'disabled' when suspended by owner/admin) */
  status?: 'pending' | 'active' | 'rejected' | 'disabled';
  /** Pilot (Part 3): approved by RoundOne and shown with the Verified badge when verified. */
  pilotApproved?: boolean;
  verified?: boolean;
  /** Club page (Part 4). Empty fields are hidden. */
  coverUrl?: string | null;
  coachPhotoUrl?: string | null;
  bio?: string | null;
  batches?: { days: string; from: string; to: string }[];
  mapsUrl?: string | null;
  whatsappEnabled?: boolean;
  whatsappNumber?: string | null;
  disabledBy?: 'owner' | 'admin' | null;
  disabledByUid?: string | null;
  disabledAt?: string | null;
  disabledReason?: string | null;
  /** RoundOne club billing plan (preview only) */
  planStatus?: ClubPlanStatus;
  trialEndsAt?: string | null;
  trialEndsAtMs?: number | null;
  pricePerMonthInr?: number;
  billingPreview?: boolean;
  studentCount?: number;
}

export const LIMITLESS_BOXING_CLUB_ID = 'limitless-boxing';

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
  sourceType: 'clip',
  sourceTimestampLabel: m.sourceTimestampLabel,
  commonMistake: m.commonMistake,
}));

const LIMITLESS_COACHES_FROM_CONFIG: ClubCoach[] = (coachConfigJson.coaches ?? []).map((c) => ({
  name: c.name,
  role: `Coach · ${c.instagramHandle}`,
  experience: 'Limitless Boxing · Technique, Sparring & Form Reviews',
}));

export const LIMITLESS_BOXING_CLUB: BoxingClub = {
  id: LIMITLESS_BOXING_CLUB_ID,
  name: 'Limitless Boxing',
  area: 'Anna Nagar West',
  city: 'Chennai',
  address: '6th Avenue, Anna Nagar West, Chennai, Tamil Nadu 600040',
  bio: 'Limitless Boxing in Anna Nagar West, Chennai — structured fundamentals, double-leg footwork, straight 1-2 combos, lead hook pivots, and controlled technical sparring.',
  batches: [
    { days: 'Mon · Wed · Fri', from: '7:00 AM', to: '8:30 AM' },
    { days: 'Tue · Thu', from: '7:00 PM', to: '8:30 PM' },
    { days: 'Saturday', from: '7:30 AM', to: '9:00 AM' },
  ],
  distanceKm: 0.8,
  rating: 4.9,
  reviewCount: 0,
  memberCount: 0,
  tagline: 'Real-footage stance, footwork, straight punch, hook & counter training',
  about:
    'Limitless Boxing in Anna Nagar West, Chennai — featuring real looping coach move clips covering orthodox stance, double-leg footwork, straight 1-2 punches, lead hook pivot, weight shift, and side-step counters.',
  monthlyFeeInr: 0,
  openHours: '7:00 AM – 9:30 PM',
  planStatus: 'trial',
  pricePerMonthInr: CLUB_PLAN_PRICE_MONTHLY_INR,
  billingPreview: true,
  specialties: ['Beginner-Friendly', 'Sparring', 'Conditioning'],
  accentColor: '#2557ff',
  isPartnerClub: true,
  coachAccountHandle: '@limitless__boxing',
  coaches:
    LIMITLESS_COACHES_FROM_CONFIG.length > 0
      ? LIMITLESS_COACHES_FROM_CONFIG
      : [
          {
            name: 'Sanmitra',
            role: 'Coach · @limitless__boxing',
            experience: 'Limitless Boxing · Technique, Sparring & Form Reviews',
          },
          {
            name: 'Bhuvanesh',
            role: 'Coach · @bhuvanesh_n',
            experience: 'Limitless Boxing · Technique, Sparring & Form Reviews',
          },
        ],
  parts: [
    { id: 'mat', name: 'Footwork & Stance Mat', detail: 'Dedicated padded floor for stance, pivot & side-step drills' },
    { id: 'bags', name: 'Heavy Bag Row', detail: '8 hanging bags for 1-2 combos, hooks & weight transfer' },
    { id: 'mirror', name: 'Coach Demo & Form Wall', detail: 'Mirror wall paired with the 30s Coach Move Set' },
    { id: 'ring', name: 'Technical Sparring Zone', detail: 'Controlled angle work & counter-punching rounds' },
  ],
  schedule: [
    { id: 'lb-s1', days: 'Mon · Wed · Fri', time: '7:00 AM', sessionName: 'Stance & Double-Leg Footwork', coachName: 'Sanmitra' },
    { id: 'lb-s2', days: 'Tue · Thu', time: '7:00 PM', sessionName: '1-2 Punches, Lead Hook & Pivots', coachName: 'Bhuvanesh' },
    { id: 'lb-s3', days: 'Saturday', time: '7:30 AM', sessionName: 'Weight Shift & Side-Step Counters', coachName: 'Sanmitra' },
  ],
  membershipPlans: [
    {
      id: 'lb-monthly',
      name: 'Limitless Boxing Club Access',
      priceInr: 0,
      cadenceLabel: 'Included with club',
      recommended: true,
      perks: [
        'Full 30s Coach Move Set (6 looping video drills)',
        'All boxing programs, sessions & live tracking included',
        'Coach progress & drill assignments',
      ],
    },
  ],
  moveSet: LIMITLESS_BOXING_MOVESET,
  trainingVideos: LIMITLESS_BOXING_TRAINING_VIDEOS,
};

export const BOXING_CLUBS: readonly BoxingClub[] = [LIMITLESS_BOXING_CLUB];

export function getClubById(clubId: string | null | undefined): BoxingClub | null {
  const normalized = normalizeClubId(clubId);
  if (!normalized) return null;
  return BOXING_CLUBS.find((c) => c.id === normalized) ?? null;
}

export function getPartnerClub(): BoxingClub {
  return LIMITLESS_BOXING_CLUB;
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
