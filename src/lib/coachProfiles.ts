import { CLUB_PLAN_MAX_STUDENTS, ClubPlanStatus } from '../config/pricing';
import { LIMITLESS_BOXING_CLUB_ID } from '../data/clubs';

export interface CoachQualification {
  id: string;
  title: string;
  issuer: string;
  year: number;
  certificateUrl?: string | null;
  /** Set ONLY by an admin; coaches can never self-verify. */
  verified: boolean;
}

export interface CoachAchievement {
  title: string;
  year: number;
}

export interface CoachExperience {
  role: string;
  place: string;
  fromYear: number;
  toYear?: number | null;
}

export interface CoachProfileDoc {
  uid: string;
  clubId?: string | null;
  displayName: string;
  photoUrl: string;
  headline: string;
  yearsCoaching: number;
  yearsBoxing: number;
  qualifications: CoachQualification[];
  specialities: string[];
  achievements: CoachAchievement[];
  experience: CoachExperience[];
  languages: string[];
  bio: string;
  introVideoUrl?: string | null;
  whatsappNumber?: string | null;
  showWhatsappOnWelcome?: boolean;
  /** Derived/admin-controlled verification flag. */
  verified: boolean;
  updatedAt: string;
}

export interface PublicClubDoc {
  clubId: string;
  name: string;
  area: string;
  city: string;
  openHours: string;
  monthlyFeeInr: number;
  tagline: string;
  ownerUid: string;
  coachName: string;
  coachPhotoUrl: string;
  coachHeadline: string;
  yearsCoaching: number;
  topQualification: string;
  verified: boolean;
  specialities: string[];
  firstAchievement: string;
  level: 'Beginner' | 'Intermediate' | 'All Levels';
  studentCount: number;
  maxStudents: number;
  isListed: boolean;
  isLimitless: boolean;
  updatedAt: string;
}

export const PUBLIC_CLUB_ALLOWED_KEYS: readonly (keyof PublicClubDoc)[] = [
  'clubId',
  'name',
  'area',
  'city',
  'openHours',
  'monthlyFeeInr',
  'tagline',
  'ownerUid',
  'coachName',
  'coachPhotoUrl',
  'coachHeadline',
  'yearsCoaching',
  'topQualification',
  'verified',
  'specialities',
  'firstAchievement',
  'level',
  'studentCount',
  'maxStudents',
  'isListed',
  'isLimitless',
  'updatedAt',
];

export const SUGGESTED_QUALIFICATIONS: readonly string[] = [
  'NIS Diploma/Certificate in Boxing (SAI)',
  'BFI Coaching Certificate (Level 1 / 2 / 3)',
  'IBA/AIBA Coach Star Level',
  'Sports Authority of India Coach',
  'First Aid / CPR',
];

export const COACH_SPECIALITIES: readonly string[] = [
  'Beginners',
  'Fitness boxing',
  'Competition/Amateur',
  'Kids',
  "Women's self-defence",
  'Strength & conditioning',
];

export const COACH_LANGUAGES: readonly string[] = [
  'Tamil',
  'English',
  'Hindi',
  'Telugu',
  'Kannada',
  'Malayalam',
];

export type JoinExperienceLevel = 'Never boxed' | 'Under 1 year' | '1–3 years' | '3+ years';
export type JoinMainGoal = 'Fitness' | 'Learn to box' | 'Competition' | 'Self-defence';
export type JoinAgeGroup = 'Under 14' | '14–17' | '18–30' | '31–45' | '45+';

export const JOIN_EXPERIENCE_LEVELS: readonly JoinExperienceLevel[] = [
  'Never boxed',
  'Under 1 year',
  '1–3 years',
  '3+ years',
];

export const JOIN_MAIN_GOALS: readonly JoinMainGoal[] = [
  'Fitness',
  'Learn to box',
  'Competition',
  'Self-defence',
];

export const JOIN_AGE_GROUPS: readonly JoinAgeGroup[] = [
  'Under 14',
  '14–17',
  '18–30',
  '31–45',
  '45+',
];

export interface FastJoinAnswers {
  name: string;
  phone: string;
  experienceLevel: JoinExperienceLevel;
  mainGoal: JoinMainGoal;
  ageGroup: JoinAgeGroup;
  hasMedicalCondition: boolean;
  medicalNote?: string | null;
  coachShareConsent: boolean;
  guardianConsent?: boolean;
  emergencyContactName?: string | null;
  emergencyContactPhone?: string | null;
  preferredBatchTime?: string | null;
}

export interface FastJoinValidationResult {
  valid: boolean;
  normalizedPhone: string | null;
  errors: Record<string, string>;
}

export interface ClubWaitlistDoc {
  uid: string;
  clubId: string;
  name: string;
  email: string;
  phone?: string | null;
  joinedAt: string;
}

export type StudentPaymentStatus = 'preview' | 'paid' | 'refunded' | 'failed';

export interface StudentPaymentDoc {
  id: string;
  clubId: string;
  coachUid: string;
  studentUid: string;
  studentFirstName: string;
  amountPaise: number;
  coachSharePaise: number;
  platformSharePaise: number;
  status: StudentPaymentStatus;
  billingMode: 'preview' | 'razorpay';
  razorpayPaymentId?: string | null;
  razorpaySubscriptionId?: string | null;
  razorpayTransferId?: string | null;
  createdAt: string;
}

export type CoachKycStatus = 'not_started' | 'pending' | 'verified' | 'action_needed';

export interface CoachPayoutDoc {
  coachUid: string;
  linkedAccountId: string | null;
  kycStatus: CoachKycStatus;
  updatedAt: string;
}

export interface ProfileCompleteness {
  percent: number;
  isSearchEligible: boolean;
  missing: string[];
  nextPrompt: string;
}

export function hasVerifiedQualification(profile: CoachProfileDoc | null | undefined): boolean {
  if (!profile) return false;
  return Boolean(
    profile.verified &&
      Array.isArray(profile.qualifications) &&
      profile.qualifications.some((q) => q.verified === true),
  );
}

export function computeProfileCompleteness(profile: Partial<CoachProfileDoc> | null | undefined): ProfileCompleteness {
  if (!profile) {
    return {
      percent: 0,
      isSearchEligible: false,
      missing: ['name', 'photo', 'experience', 'qualification'],
      nextPrompt: 'Add your photo, experience, and a qualification to appear in search.',
    };
  }

  const checks: Array<{ key: string; ok: boolean; label: string }> = [
    { key: 'displayName', ok: Boolean(profile.displayName?.trim()), label: 'your name' },
    { key: 'photoUrl', ok: Boolean(profile.photoUrl?.trim()), label: 'a profile photo' },
    { key: 'headline', ok: Boolean(profile.headline?.trim()), label: 'a headline' },
    {
      key: 'experience',
      ok: (typeof profile.yearsCoaching === 'number' && profile.yearsCoaching > 0) ||
        (Array.isArray(profile.experience) && profile.experience.length > 0),
      label: 'coaching experience',
    },
    {
      key: 'qualifications',
      ok: Array.isArray(profile.qualifications) && profile.qualifications.length > 0,
      label: 'a qualification',
    },
    {
      key: 'specialities',
      ok: Array.isArray(profile.specialities) && profile.specialities.length > 0,
      label: 'specialities',
    },
    {
      key: 'achievements',
      ok: Array.isArray(profile.achievements) && profile.achievements.length > 0,
      label: 'an achievement',
    },
    {
      key: 'languages',
      ok: Array.isArray(profile.languages) && profile.languages.length > 0,
      label: 'languages',
    },
    {
      key: 'bio',
      ok: Boolean(profile.bio?.trim()),
      label: 'a short bio',
    },
  ];

  const passed = checks.filter((c) => c.ok).length;
  const percent = Math.round((passed / checks.length) * 100);
  const missing = checks.filter((c) => !c.ok).map((c) => c.key);

  const hasPhoto = Boolean(profile.photoUrl?.trim());
  const hasExp =
    (typeof profile.yearsCoaching === 'number' && profile.yearsCoaching > 0) ||
    (Array.isArray(profile.experience) && profile.experience.length > 0);
  const hasQual = Array.isArray(profile.qualifications) && profile.qualifications.length > 0;
  const isSearchEligible = hasPhoto && hasExp && hasQual;

  let nextPrompt = 'Profile complete — visible in club search!';
  if (!hasQual) {
    nextPrompt = `Profile ${percent}% complete – add a qualification to appear in search`;
  } else if (!hasPhoto) {
    nextPrompt = `Profile ${percent}% complete – add a photo to appear in search`;
  } else if (!hasExp) {
    nextPrompt = `Profile ${percent}% complete – add your coaching experience to appear in search`;
  } else if (missing.length > 0) {
    const firstMissing = checks.find((c) => !c.ok);
    nextPrompt = `Profile ${percent}% complete – add ${firstMissing?.label ?? 'more details'}`;
  }

  return { percent, isSearchEligible, missing, nextPrompt };
}

export function isClubPlanSearchable(
  club: { status?: string; planStatus?: ClubPlanStatus; trialEndsAtMs?: number | null },
  nowMs: number = Date.now(),
): boolean {
  if (club.status === 'disabled') return false;
  if (club.planStatus === 'active') return true;
  if (club.planStatus === 'trial') {
    if (typeof club.trialEndsAtMs === 'number' && club.trialEndsAtMs > 0) {
      return nowMs < club.trialEndsAtMs;
    }
    return true;
  }
  return false;
}

export function isClubSearchEligible(
  club: { id: string; status?: string; planStatus?: ClubPlanStatus; trialEndsAtMs?: number | null },
  coachProfile: CoachProfileDoc | null | undefined,
  nowMs: number = Date.now(),
): boolean {
  if (!isClubPlanSearchable(club, nowMs)) return false;
  if (club.id === LIMITLESS_BOXING_CLUB_ID) return true;
  return computeProfileCompleteness(coachProfile).isSearchEligible;
}

export function buildPublicClubProjection(
  club: {
    id: string;
    name: string;
    area: string;
    city?: string;
    openHours: string;
    monthlyFeeInr: number;
    tagline: string;
    ownerUid: string;
    status?: string;
    planStatus?: ClubPlanStatus;
    trialEndsAtMs?: number | null;
    studentCount?: number;
  },
  coachProfile: CoachProfileDoc | null | undefined,
  nowMs: number = Date.now(),
): PublicClubDoc {
  const isLimitless = club.id === LIMITLESS_BOXING_CLUB_ID;
  const isListed = isClubSearchEligible(club, coachProfile, nowMs);
  const topQualification = coachProfile?.qualifications?.[0]?.title ?? (isLimitless ? 'NIS Boxing Certified' : '');
  const firstAchievement = coachProfile?.achievements?.[0]
    ? `${coachProfile.achievements[0].title} ${coachProfile.achievements[0].year}`
    : '';

  return {
    clubId: club.id,
    name: club.name,
    area: club.area,
    city: club.city || 'Chennai',
    openHours: club.openHours,
    monthlyFeeInr: Number.isFinite(club.monthlyFeeInr) ? Math.max(0, Math.round(club.monthlyFeeInr)) : 0,
    tagline: club.tagline,
    ownerUid: club.ownerUid,
    coachName: coachProfile?.displayName || (isLimitless ? 'Coach Sanmitra' : 'Head Coach'),
    coachPhotoUrl: coachProfile?.photoUrl || '',
    coachHeadline: coachProfile?.headline || `Head Coach, ${club.name}`,
    yearsCoaching: coachProfile?.yearsCoaching ?? 0,
    topQualification,
    verified: hasVerifiedQualification(coachProfile),
    specialities: coachProfile?.specialities ? [...coachProfile.specialities] : ['Beginners'],
    firstAchievement,
    level: 'All Levels',
    studentCount: typeof club.studentCount === 'number' ? Math.max(0, club.studentCount) : 0,
    maxStudents: CLUB_PLAN_MAX_STUDENTS,
    isListed,
    isLimitless,
    updatedAt: new Date(nowMs).toISOString(),
  };
}

export type FeeRangeFilter = 'all' | 'free' | 'under_1500' | '1500_3000' | 'over_3000';

export interface ClubSearchFilters {
  query?: string;
  area?: string;
  speciality?: string;
  level?: string;
  feeRange?: FeeRangeFilter;
  verifiedOnly?: boolean;
}

export function filterAndSortPublicClubs(
  clubs: ReadonlyArray<PublicClubDoc>,
  filters: ClubSearchFilters = {},
): PublicClubDoc[] {
  const q = (filters.query ?? '').trim().toLowerCase();
  const area = (filters.area ?? '').trim().toLowerCase();
  const speciality = (filters.speciality ?? '').trim().toLowerCase();
  const level = (filters.level ?? '').trim().toLowerCase();
  const feeRange = filters.feeRange ?? 'all';
  const verifiedOnly = filters.verifiedOnly === true;

  return clubs
    .filter((club) => {
      if (!club.isListed) return false;
      if (verifiedOnly && !club.verified) return false;
      if (area && area !== 'all' && !club.area.toLowerCase().includes(area) && !club.city.toLowerCase().includes(area)) {
        return false;
      }
      if (speciality && speciality !== 'all' && !club.specialities.some((s) => s.toLowerCase() === speciality)) {
        return false;
      }
      if (level && level !== 'all' && club.level.toLowerCase() !== level) {
        return false;
      }
      if (feeRange === 'free' && club.monthlyFeeInr > 0) return false;
      if (feeRange === 'under_1500' && (club.monthlyFeeInr <= 0 || club.monthlyFeeInr >= 1500)) return false;
      if (feeRange === '1500_3000' && (club.monthlyFeeInr < 1500 || club.monthlyFeeInr > 3000)) return false;
      if (feeRange === 'over_3000' && club.monthlyFeeInr <= 3000) return false;

      if (q) {
        const haystack = `${club.name} ${club.coachName} ${club.area} ${club.city} ${club.tagline}`.toLowerCase();
        if (!haystack.includes(q)) return false;
      }
      return true;
    })
    .sort((a, b) => {
      const aLim = a.isLimitless || a.clubId === LIMITLESS_BOXING_CLUB_ID;
      const bLim = b.isLimitless || b.clubId === LIMITLESS_BOXING_CLUB_ID;
      if (aLim && !bLim) return -1;
      if (!aLim && bLim) return 1;
      if (a.verified !== b.verified) return a.verified ? -1 : 1;
      return a.name.localeCompare(b.name);
    });
}

/** Normalizes and validates an Indian mobile number (+91 followed by 10 digits). */
export function normalizeIndianPhone(raw: string): string | null {
  const digits = raw.replace(/\D/g, '');
  let ten = '';
  if (digits.length === 10) {
    ten = digits;
  } else if (digits.length === 12 && digits.startsWith('91')) {
    ten = digits.slice(2);
  } else if (digits.length === 11 && digits.startsWith('0')) {
    ten = digits.slice(1);
  } else {
    return null;
  }
  if (!/^[6-9]\d{9}$/.test(ten)) return null;
  return `+91${ten}`;
}

export function isMinorJoinAgeGroup(ageGroup: JoinAgeGroup): boolean {
  return ageGroup === 'Under 14' || ageGroup === '14–17';
}

export function mapJoinAgeGroupToUsageAgeGroup(ageGroup: JoinAgeGroup): 'adult' | 'under18' {
  return isMinorJoinAgeGroup(ageGroup) ? 'under18' : 'adult';
}

export function validateFastJoinForm(input: Partial<FastJoinAnswers>): FastJoinValidationResult {
  const errors: Record<string, string> = {};
  if (!input.name?.trim()) {
    errors.name = 'Please enter your name.';
  }
  const normalizedPhone = input.phone ? normalizeIndianPhone(input.phone) : null;
  if (!normalizedPhone) {
    errors.phone = 'Enter a valid 10-digit Indian phone/WhatsApp number (+91).';
  }
  if (!input.experienceLevel || !JOIN_EXPERIENCE_LEVELS.includes(input.experienceLevel)) {
    errors.experienceLevel = 'Select your experience level.';
  }
  if (!input.mainGoal || !JOIN_MAIN_GOALS.includes(input.mainGoal)) {
    errors.mainGoal = 'Select your main goal.';
  }
  if (!input.ageGroup || !JOIN_AGE_GROUPS.includes(input.ageGroup)) {
    errors.ageGroup = 'Select your age group.';
  }
  if (input.hasMedicalCondition && !input.medicalNote?.trim()) {
    errors.medicalNote = 'Please add a short note about your injury or medical condition.';
  }
  if (input.coachShareConsent !== true) {
    errors.coachShareConsent = 'Please agree to share your training summary with your coach.';
  }
  if (input.ageGroup && isMinorJoinAgeGroup(input.ageGroup) && input.guardianConsent !== true) {
    errors.guardianConsent = 'A parent or guardian must agree for boxers under 18.';
  }

  return {
    valid: Object.keys(errors).length === 0,
    normalizedPhone,
    errors,
  };
}

export function getSpotsLeftLabel(studentCount: number, maxStudents: number = CLUB_PLAN_MAX_STUDENTS): string | null {
  const spotsLeft = Math.max(0, maxStudents - Math.max(0, studentCount));
  if (spotsLeft === 0) return 'Club full';
  if (spotsLeft <= 5) return `${spotsLeft} ${spotsLeft === 1 ? 'spot' : 'spots'} left`;
  return null;
}

export const LIMITLESS_DEFAULT_COACH_PROFILE: CoachProfileDoc = {
  uid: 'limitless-head-coach',
  clubId: LIMITLESS_BOXING_CLUB_ID,
  displayName: 'Coach Sanmitra',
  photoUrl: 'https://api.dicebear.com/9.x/initials/svg?seed=CS',
  headline: 'Head Coach, Limitless Boxing',
  yearsCoaching: 10,
  yearsBoxing: 14,
  qualifications: [
    {
      id: 'lim-q1',
      title: 'NIS Diploma/Certificate in Boxing (SAI)',
      issuer: 'Sports Authority of India',
      year: 2018,
      verified: true,
    },
    {
      id: 'lim-q2',
      title: 'BFI Coaching Certificate (Level 2)',
      issuer: 'Boxing Federation of India',
      year: 2020,
      verified: true,
    },
  ],
  specialities: ['Beginners', 'Fitness boxing', 'Competition/Amateur'],
  achievements: [
    { title: 'Tamil Nadu State Gold', year: 2019 },
    { title: 'National Amateur Quarterfinalist', year: 2021 },
  ],
  experience: [
    { role: 'Head Coach', place: 'Limitless Boxing, Chennai', fromYear: 2019, toYear: null },
  ],
  languages: ['Tamil', 'English', 'Hindi'],
  bio: 'Focused on clean boxing fundamentals, footwork, and safe conditioning for beginners and amateur competitors.',
  verified: true,
  updatedAt: '2026-12-01T00:00:00.000Z',
};
