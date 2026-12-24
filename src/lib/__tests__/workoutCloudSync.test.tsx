// @vitest-environment happy-dom
import { describe, expect, it, vi, beforeEach } from 'vitest';
import { REFERENCE_SOURCE } from '../../live/reference';
import { render, screen, waitFor } from '@testing-library/react';
import {
  clearFallbackMemoryStorage,
  loadWorkouts,
  recordFinishedRound,
  saveWorkout,
} from '../activity';
import {
  FirestoreUserDoc,
  canSyncWorkoutsToCloud,
  createMemoryStoreBackend,
  saveWorkoutToCloudIfAllowed,
  syncWorkoutsOnSignIn,
} from '../firestoreStore';
import { DAY_1_WORKOUT } from '../../data/workouts';
import { AdminScreen, buildAdminUsageSummary } from '../../screens/AdminScreen';
import { createEmptyHoursArray, createEmptyScreensMap } from '../usageTimer';
import type { RoundReview } from '../../types';

function makeUser(overrides: Partial<FirestoreUserDoc> = {}): FirestoreUserDoc {
  return {
    uid: 'user-1',
    name: 'Arjun',
    email: 'arjun@example.com',
    role: 'boxer',
    clubIds: [],
    primaryClubId: null,
    coachShareConsent: null,
    ageGroup: 'adult',
    guardianConsent: null,
    usageTrackingEnabled: true,
    createdAt: '2026-12-01T00:00:00.000Z',
    ...overrides,
  };
}

describe('Cloud workout progress & Admin Usage view', () => {
  beforeEach(() => {
    window.localStorage.clear();
    clearFallbackMemoryStorage();
  });

  it('saves startedAt and finishedAt on finished workouts and Day 1 guided sessions', async () => {
    const backend = createMemoryStoreBackend(false);
    const adult = makeUser({ uid: 'boxer-1', ageGroup: 'adult' });
    await backend.setUser(adult);

    const startedAt = '2026-12-19T06:00:00.000Z';
    const finishedAt = '2026-12-19T06:15:00.000Z';

    const day1Record = saveWorkout({
      startedAt,
      finishedAt,
      date: '2026-12-19',
      segmentsDone: DAY_1_WORKOUT.segments.length,
      minutes: 15,
      title: DAY_1_WORKOUT.title,
      category: 'guided',
      programId: 'beginner-foundations',
      sessionNumber: 1,
      skippedSegments: [{ segmentId: 'warmup', reason: 'already_warmed_up' }],
    });

    expect(day1Record.startedAt).toBe(startedAt);
    expect(day1Record.finishedAt).toBe(finishedAt);
    expect(day1Record.programId).toBe('beginner-foundations');
    expect(day1Record.sessionNumber).toBe(1);
    expect(day1Record.skippedSegments).toHaveLength(1);

    const saved = await saveWorkoutToCloudIfAllowed(adult, day1Record, backend);
    expect(saved).toBe(true);

    const cloudList = await backend.listUserWorkouts('boxer-1');
    expect(cloudList).toHaveLength(1);
    expect(cloudList[0].startedAt).toBe(startedAt);
    expect(cloudList[0].finishedAt).toBe(finishedAt);
    expect(cloudList[0].title).toBe(DAY_1_WORKOUT.title);
  });

  it('records startedAt and finishedAt for Live AI rounds via recordFinishedRound', () => {
    const review: RoundReview = {
      total_score: 84,
      level: 'Developing',
      parts: { guard: 17, stance: 17, technique: 17, footwork: 16, work_rate: 17 },
      punch_count: 32,
      duration_sec: 180,
      top_fixes: [],
      encouragement: 'Great round!',
      camera: {
        frames_scored: 120,
        avg_form_score: 86,
        avg_guard: 85,
        avg_jab: 86,
        avg_cross: 87,
        jab_count: 20,
        cross_count: 12,
        hook_count: 0,
        uppercut_count: 0,
        calibrated: true,
        stance: 'orthodox',
        reference: REFERENCE_SOURCE,
      },
    };

    const rec = recordFinishedRound(review, {
      startedAt: '2026-12-19T07:00:00.000Z',
      now: new Date('2026-12-19T07:03:00.000Z'),
    });

    expect(rec.startedAt).toBe('2026-12-19T07:00:00.000Z');
    expect(rec.finishedAt).toBe('2026-12-19T07:03:00.000Z');
    expect(rec.avgFormScore).toBe(86);
  });

  it('uploads local workouts once after sign-in without duplicating by id', async () => {
    const backend = createMemoryStoreBackend(false);
    const user = makeUser({ uid: 'boxer-sync' });
    await backend.setUser(user);

    const w1 = saveWorkout({
      id: 'local-w-1',
      startedAt: '2026-12-18T08:00:00.000Z',
      finishedAt: '2026-12-18T08:15:00.000Z',
      date: '2026-12-18',
      segmentsDone: 5,
      minutes: 15,
      title: 'Day 1: Boxing Foundations',
      category: 'guided',
    });
    const w2 = saveWorkout({
      id: 'local-w-2',
      startedAt: '2026-12-19T08:00:00.000Z',
      finishedAt: '2026-12-19T08:10:00.000Z',
      date: '2026-12-19',
      segmentsDone: 3,
      minutes: 10,
      title: 'Live AI Boxing Round',
      category: 'live_box',
    });

    const spy = vi.spyOn(backend, 'setUserWorkout');

    const firstSync = await syncWorkoutsOnSignIn(user, backend);
    expect(firstSync.uploadedCount).toBe(2);
    expect(firstSync.workouts.map((w) => w.id)).toEqual([w1.id, w2.id]);
    expect(spy).toHaveBeenCalledTimes(2);

    // Second sign-in sync should upload 0 because both IDs are already in the cloud
    const secondSync = await syncWorkoutsOnSignIn(user, backend);
    expect(secondSync.uploadedCount).toBe(0);
    expect(spy).toHaveBeenCalledTimes(2);
    expect(loadWorkouts()).toHaveLength(2);
  });

  it('keeps workouts local only for under-18 players without guardian consent, and syncs with consent', async () => {
    const backend = createMemoryStoreBackend(false);
    const minorNoConsent = makeUser({
      uid: 'minor-1',
      ageGroup: 'under18',
      guardianConsent: false,
      usageTrackingEnabled: false,
    });
    const minorWithConsent = makeUser({
      uid: 'minor-2',
      ageGroup: 'under18',
      guardianConsent: true,
      usageTrackingEnabled: false,
    });

    expect(canSyncWorkoutsToCloud(minorNoConsent)).toBe(false);
    expect(canSyncWorkoutsToCloud(minorWithConsent)).toBe(true);

    const w = saveWorkout({
      id: 'minor-w-1',
      date: '2026-12-19',
      segmentsDone: 3,
      minutes: 12,
      title: 'Day 1: Boxing Foundations',
      category: 'guided',
    });

    expect(await saveWorkoutToCloudIfAllowed(minorNoConsent, w, backend)).toBe(false);
    expect(await backend.listUserWorkouts('minor-1')).toHaveLength(0);

    const noConsentSync = await syncWorkoutsOnSignIn(minorNoConsent, backend);
    expect(noConsentSync.uploadedCount).toBe(0);
    expect(await backend.listUserWorkouts('minor-1')).toHaveLength(0);

    expect(await saveWorkoutToCloudIfAllowed(minorWithConsent, w, backend)).toBe(true);
    expect(await backend.listUserWorkouts('minor-2')).toHaveLength(1);
  });

  it('renders the Admin Usage card with Today, Last 7 days, 24-bar hourly chart, and Top 20 players', async () => {
    const backend = createMemoryStoreBackend(true, [{ uid: 'admin-1', active: true }]);
    const adminUser = makeUser({ uid: 'admin-1', name: 'Owner Admin', email: 'admin@example.com' });
    const p1 = makeUser({ uid: 'p1', name: 'Vikram', email: 'vikram@example.com' });
    const p2 = makeUser({ uid: 'p2', name: 'Meera', email: 'meera@example.com' });
    await backend.setUser(adminUser);
    await backend.setUser(p1);
    await backend.setUser(p2);

    const todayKey = new Date().toLocaleDateString('en-CA');
    const h1 = createEmptyHoursArray();
    h1[9] = 20;
    const h2 = createEmptyHoursArray();
    h2[18] = 10;

    await backend.setUsageDay('p1', {
      uid: 'p1',
      date: todayKey,
      opens: 2,
      activeMinutes: 20,
      minutesByHour: h1,
      firstOpenAt: `${todayKey}T03:30:00.000Z`,
      lastExitAt: `${todayKey}T03:50:00.000Z`,
      visits: [
        {
          id: 'v1',
          enteredAt: `${todayKey}T03:30:00.000Z`,
          exitedAt: `${todayKey}T03:50:00.000Z`,
          activeSec: 1200,
        },
      ],
      minutesByScreen: createEmptyScreensMap(),
    });
    await backend.setUsageDay('p2', {
      uid: 'p2',
      date: todayKey,
      opens: 1,
      activeMinutes: 10,
      minutesByHour: h2,
      firstOpenAt: `${todayKey}T12:30:00.000Z`,
      lastExitAt: `${todayKey}T12:40:00.000Z`,
      visits: [
        {
          id: 'v2',
          enteredAt: `${todayKey}T12:30:00.000Z`,
          exitedAt: `${todayKey}T12:40:00.000Z`,
          activeSec: 600,
        },
      ],
      minutesByScreen: createEmptyScreensMap(),
    });
    await backend.setUserWorkout('p1', {
      uid: 'p1',
      id: 'w-p1-1',
      date: todayKey,
      startedAt: `${todayKey}T03:30:00.000Z`,
      finishedAt: `${todayKey}T03:45:00.000Z`,
      minutes: 15,
      segmentsDone: 5,
      title: 'Day 1: Boxing Foundations',
      category: 'guided',
    });

    // Verify aggregation directly
    const summary = buildAdminUsageSummary(
      await backend.listAllUsageDays(),
      await backend.listAllWorkouts(),
      await backend.listAllUsers(),
    );
    expect(summary.today.activePlayers).toBe(2);
    expect(summary.today.totalMinutes).toBe(30);
    expect(summary.today.avgMinutesPerPlayer).toBe(15);
    expect(summary.today.workoutsFinished).toBe(1);
    expect(summary.topPlayers[0].name).toBe('Vikram');
    expect(summary.topPlayers[0].minutesThisWeek).toBe(20);
    expect(summary.topPlayers[0].workoutsThisWeek).toBe(1);

    // Render AdminScreen as admin
    render(<AdminScreen user={adminUser} isAdmin={true} backend={backend} />);
    await waitFor(() => {
      expect(screen.getByTestId('admin-usage-today-box').textContent).toContain('2 players');
    });
    expect(screen.getByTestId('admin-usage-card')).toBeTruthy();
    expect(screen.getByTestId('admin-usage-hourly-chart')).toBeTruthy();
    expect(screen.getByTestId('admin-usage-hour-bar-0')).toBeTruthy();
    expect(screen.getByTestId('admin-usage-hour-bar-23')).toBeTruthy();
    expect(screen.getByTestId('admin-usage-player-row-p1').textContent).toContain('Vikram');
  });
});
