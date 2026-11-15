import AsyncStorage from '@react-native-async-storage/async-storage';
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';

import { DEFAULT_WATER_TARGET, PAID_PLANS, STORAGE_KEY } from '@/config';
import { BADGES, type BadgeGroup } from '@/data/badges';
import type { Equipment, Level } from '@/data/types';
import { dayKey } from '@/lib/dates';
import type { RoundReview, SavedReview } from '@/lib/review';

export interface HistoryEntry {
  id: string;
  workoutId: string;
  /** Local day, YYYY-MM-DD. */
  date: string;
  seconds: number;
  rounds: number;
  calories: number;
}

export interface Reminder {
  enabled: boolean;
  hour: number;
  minute: number;
  notificationId: string | null;
}

export interface AppState {
  onboarded: boolean;
  profile: { name: string; age: number; heightCm: number; weightKg: number; level: Level };
  /** Days a week; 0 means "at my own pace". */
  weeklyGoal: number;
  activeChallengeId: string;
  /** Number of completed days per challenge id. */
  challengeProgress: Record<string, number>;
  favourites: string[];
  history: HistoryEntry[];
  water: { date: string; glasses: number };
  waterTarget: number;
  instructor: 'male' | 'female';
  audioPref: 'preview' | 'exercise';
  soundOn: boolean;
  /** Distinct days the app was opened. */
  activeDays: string[];
  /** Badge id -> day earned. */
  badges: Record<string, string>;
  reminders: { workout: Reminder; water: Reminder };
  rating: number;
  /** True once a plan is active. Until Play billing is connected this is a test switch. */
  premium: boolean;
  equipment: Equipment;
  /** Personal invite code shown on the referral screen. */
  inviteCode: string;
  /** Gold Sparks earned for finishing a class in full or passing a form check. */
  sparks: number;
  /** Best form-check score (0 to 100) per technique id. */
  formScores: Record<string, number>;
  /** AI round reviews per technique id, newest first. */
  reviews: Record<string, SavedReview[]>;
}

const DEFAULT_STATE: AppState = {
  onboarded: false,
  profile: { name: '', age: 0, heightCm: 0, weightKg: 0, level: 'Beginner' },
  weeklyGoal: 3,
  activeChallengeId: 'beginners',
  challengeProgress: {},
  favourites: [],
  history: [],
  water: { date: dayKey(), glasses: 0 },
  waterTarget: DEFAULT_WATER_TARGET,
  instructor: 'male',
  audioPref: 'exercise',
  soundOn: true,
  activeDays: [],
  badges: {},
  reminders: {
    workout: { enabled: false, hour: 18, minute: 0, notificationId: null },
    water: { enabled: false, hour: 11, minute: 0, notificationId: null },
  },
  rating: 0,
  premium: false,
  equipment: 'none',
  inviteCode: '',
  sparks: 0,
  formScores: {},
  reviews: {},
};

export function badgeCounts(state: AppState): Record<BadgeGroup, number> {
  return {
    days: state.activeDays.length,
    workouts: state.history.length,
    rounds: state.history.reduce((sum, h) => sum + h.rounds, 0),
  };
}

/** Records today as an active day and awards any newly reached badges. */
function settle(state: AppState): AppState {
  const today = dayKey();
  let next = state;
  if (!next.inviteCode) next = { ...next, inviteCode: 'R1-' + Math.random().toString(36).slice(2, 8).toUpperCase() };
  if (!next.activeDays.includes(today)) next = { ...next, activeDays: [...next.activeDays, today] };
  if (next.water.date !== today) next = { ...next, water: { date: today, glasses: 0 } };

  const counts = badgeCounts(next);
  const earned = BADGES.filter((b) => !next.badges[b.id] && counts[b.group] >= b.target);
  if (earned.length > 0) {
    const badges = { ...next.badges };
    for (const badge of earned) badges[badge.id] = today;
    next = { ...next, badges };
  }
  return next;
}

export interface FinishedWorkout {
  workoutId: string;
  seconds: number;
  rounds: number;
  calories: number;
  /** True when every main round ran to the bell. Earns a Gold Spark. */
  perfect?: boolean;
  /** Set when the session was started from the active challenge. */
  challengeDay?: number;
}

interface Store {
  state: AppState;
  loaded: boolean;
  update: (change: (state: AppState) => AppState) => void;
  toggleFavourite: (workoutId: string) => void;
  setWater: (glasses: number) => void;
  completeWorkout: (result: FinishedWorkout) => void;
  completeChallengeDay: (day: number) => void;
  saveReview: (techniqueId: string, review: RoundReview, sample: boolean) => void;
}

const StoreContext = createContext<Store | null>(null);

export function StoreProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<AppState>(DEFAULT_STATE);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    let cancelled = false;
    AsyncStorage.getItem(STORAGE_KEY)
      .then((raw) => {
        if (cancelled) return;
        const saved = raw ? (JSON.parse(raw) as Partial<AppState>) : {};
        setState(
          settle({
            ...DEFAULT_STATE,
            ...saved,
            profile: { ...DEFAULT_STATE.profile, ...saved.profile },
            reminders: { ...DEFAULT_STATE.reminders, ...saved.reminders },
          }),
        );
      })
      .catch(() => {
        if (!cancelled) setState(settle(DEFAULT_STATE));
      })
      .finally(() => {
        if (!cancelled) setLoaded(true);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (loaded) AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(state)).catch(() => {});
  }, [state, loaded]);

  const update = useCallback((change: (state: AppState) => AppState) => {
    setState((prev) => settle(change(prev)));
  }, []);

  const store = useMemo<Store>(
    () => ({
      // While plans are off everyone gets Plus. This is applied on the way out, never saved,
      // so turning plans on later does not leave anyone unlocked by mistake.
      state: PAID_PLANS ? state : { ...state, premium: true },
      loaded,
      update,
      toggleFavourite: (workoutId) =>
        update((s) => ({
          ...s,
          favourites: s.favourites.includes(workoutId)
            ? s.favourites.filter((id) => id !== workoutId)
            : [...s.favourites, workoutId],
        })),
      setWater: (glasses) =>
        update((s) => ({ ...s, water: { date: dayKey(), glasses: Math.max(0, Math.min(30, glasses)) } })),
      completeChallengeDay: (day) =>
        update((s) => ({
          ...s,
          challengeProgress: {
            ...s.challengeProgress,
            [s.activeChallengeId]: Math.max(s.challengeProgress[s.activeChallengeId] ?? 0, day),
          },
        })),
      saveReview: (techniqueId, review, sample) =>
        update((s) => {
          const entry: SavedReview = { id: `${Date.now()}`, date: dayKey(), sample, review };
          return {
            ...s,
            // Keep the last 30 per technique so storage stays small.
            reviews: { ...s.reviews, [techniqueId]: [entry, ...(s.reviews[techniqueId] ?? [])].slice(0, 30) },
            // The older single score keeps working: it holds the best real total so far (sample results never count).
            formScores: sample
              ? s.formScores
              : { ...s.formScores, [techniqueId]: Math.max(s.formScores[techniqueId] ?? 0, review.score.total) },
          };
        }),
      completeWorkout: (result) =>
        update((s) => {
          const entry: HistoryEntry = {
            id: `${Date.now()}`,
            workoutId: result.workoutId,
            date: dayKey(),
            seconds: Math.round(result.seconds),
            rounds: result.rounds,
            calories: result.calories,
          };
          const next = { ...s, history: [...s.history, entry], sparks: s.sparks + (result.perfect ? 1 : 0) };
          if (result.challengeDay) {
            next.challengeProgress = {
              ...s.challengeProgress,
              [s.activeChallengeId]: Math.max(s.challengeProgress[s.activeChallengeId] ?? 0, result.challengeDay),
            };
          }
          return next;
        }),
    }),
    [state, loaded, update],
  );

  return <StoreContext.Provider value={store}>{children}</StoreContext.Provider>;
}

export function useStore(): Store {
  const store = useContext(StoreContext);
  if (!store) throw new Error('useStore must be used inside StoreProvider');
  return store;
}

/** Glasses logged today (0 if the saved count is from an earlier day). */
export function glassesToday(state: AppState): number {
  return state.water.date === dayKey() ? state.water.glasses : 0;
}
