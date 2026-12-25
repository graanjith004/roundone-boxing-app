import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  Camera,
  CameraOff,
  CheckCircle2,
  Crown,
  Lock,
  Pause,
  Play,
  RefreshCw,
  RotateCcw,
  SkipForward,
  Smartphone,
  Square,
  Trophy,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import {
  DAY_1_WORKOUT,
  WorkoutPlan,
  WorkoutSegment,
  WORKOUT_CUES,
  getCurrentMove,
  getWorkoutTotalSeconds,
} from '../data/workouts';
import { LIMITLESS_BOXING_MOVESET } from '../data/clubs';
import { getCoachMoveClip } from '../data/programs';
import { AudioQueue, loadVoiceCoach, voiceFileForFix } from '../lib/audioQueue';
import { Language, PROGRAMS_COPY, SKIP_SHEET_COPY, speechForFix, speechLocale } from '../lib/i18n';
import { RoundIntro } from '../components/RoundIntro';
import { DrillDemo } from '../components/DrillDemo';
import { CoachMovePlayer } from '../components/CoachMovePlayer';
import { ExerciseAnimation } from '../components/ExerciseAnimation';
import { FormBars } from '../components/FormBars';
import { LightingGuidanceOverlay } from '../components/LightingGuidanceOverlay';
import { SkipReasonSheet, PainSafetyModal } from '../components/SkipReasonSheet';
import { formatRoundTimer, playRoundBell, playWarningBeep } from '../live/audio';
import { Calibrator, FixCoach, FormEngine, FormSnapshot } from '../live/formScore';
import { PoseTracker } from '../live/poseTracker';
import { Stance, loadStance, saveStance } from '../live/reference';
import {
  LightingAssessment,
  LightingGuard,
  LightingSampler,
  assessLighting,
} from '../live/cameraReadiness';
import {
  FramingResult,
  LandmarkSmoother,
  PersonPresenceTracker,
  checkFraming,
  classifyCameraError,
  isLandmarkVisible,
  openSubscriptionGuardedCameraStream,
} from '../live/tracking';
import { LandmarkList, POSE_INDEX } from '../live/types';
import { toCanvasPoint } from '../live/overlay';
import { ScreenWakeLock } from '../live/wakeLock';
import { PlanStatus } from '../lib/plan';
import { assertAiCameraAccess, getFeatureFlags } from '../lib/featureAccess';
import { computeScore } from '../lib/scoring';
import { SkipReasonId, recordSkipReason, resolveSkipAction } from '../lib/skipReasons';
import type { SkippedSegmentSummary } from '../lib/activity';
import { RoundReview } from '../types';
import {
  DEFAULT_GEAR_MODE,
  DEFAULT_USER_NAME,
  GearMode,
  formatPersonalScoreLine,
  sanitizeUserName,
} from '../lib/userProfile';

export interface WorkoutScreenProps {
  workout?: WorkoutPlan;
  language?: Language;
  planStatus?: PlanStatus;
  /** True for Session 1 of the first program so live tracking stays enabled even after trial expiry. */
  allowFreeSessionLiveTracking?: boolean;
  userName?: string;
  /** Session-wide hand gear style ('bare' default or 'gloves'). Fixed once the session starts. */
  gearMode?: GearMode;
  onChangeGearMode?: (mode: GearMode) => void;
  initialSegmentIndex?: number;
  startImmediately?: boolean;
  onSegmentComplete?: (segmentId: string) => void;
  onResetSegment?: (segmentId: string) => void;
  onRoundScored?: (review: RoundReview) => void;
  onWorkoutComplete?: (summary: {
    segmentsDone: number;
    totalSec: number;
    avgFormScore?: number;
    startedAt: string;
    skippedSegments: SkippedSegmentSummary[];
  }) => void;
  onSkipReasonLogged?: (reason: SkipReasonId, segmentId: string) => void;
  onRestartDay?: () => void;
  onBackHome?: () => void;
  onOpenPlans?: () => void;
}

type WorkoutPhase = 'overview' | 'intro' | 'active' | 'complete';
type CameraGuideStep = 'setup' | 'guard' | 'drilling';

interface RoundScoreSummary {
  segmentName: string;
  score: number;
  punches: number;
}

const KIND_COLOR: Record<WorkoutSegment['kind'], string> = {
  warmup: '#ff9500',
  round: '#ff3b30',
  rest: '#34c759',
  cooldown: '#5e9eff',
};

function getLiveDrillInstruction(
  segmentId: string,
  jabs: number,
  crosses: number,
  timeLeft: number,
): { badge: string; headline: string; detail: string } {
  if (timeLeft <= 10) {
    return {
      badge: 'FINAL 10 SECONDS',
      headline: 'Strong finish! Keep your hands high!',
      detail: 'Clean, crisp punches right to the bell.',
    };
  }
  if (segmentId === 'round-1') {
    if (jabs === 0) {
      return {
        badge: 'STEP 1 · JAB',
        headline: 'Guard up → Now do a JAB!',
        detail: 'Snap your lead hand straight out and bring it right back to your chin.',
      };
    }
    return {
      badge: `JAB #${jabs} TRACKED`,
      headline: 'Great Jab! Repeat crisp Jabs until the bell',
      detail: 'Keep your rear hand glued to your cheek and exhale on every punch.',
    };
  }
  if (segmentId === 'round-2') {
    if (crosses === 0) {
      return {
        badge: 'STEP 1 · CROSS',
        headline: 'Guard up → Now do a CROSS!',
        detail: 'Pivot your back foot, turn your hip, and drive your rear hand straight.',
      };
    }
    return {
      badge: `CROSS #${crosses} TRACKED`,
      headline: 'Sharp Cross! Repeat until the timer ends',
      detail: 'Keep your lead hand protecting your jaw and snap back to guard.',
    };
  }
  // Round 3: Jab-Cross 1-2 combos
  const combos = Math.min(jabs, crosses);
  if (jabs <= crosses) {
    return {
      badge: combos > 0 ? `COMBO #${combos} · NEXT: JAB` : 'STEP 1 · JAB',
      headline: 'Now do JAB! (Lead hand straight out)',
      detail: 'Snap the jab first, then immediately follow with your Cross. Repeat 1-2 until the bell.',
    };
  }
  return {
    badge: 'STEP 2 · CROSS',
    headline: 'Now do CROSS! (Turn hip & drive rear hand)',
    detail: 'Follow your jab with a straight cross, then reset to Guard and repeat 1-2!',
  };
}

export const WorkoutScreen: React.FC<WorkoutScreenProps> = ({
  workout,
  language = 'en',
  planStatus,
  allowFreeSessionLiveTracking = false,
  userName = DEFAULT_USER_NAME,
  gearMode = DEFAULT_GEAR_MODE,
  onChangeGearMode,
  initialSegmentIndex = 0,
  startImmediately = false,
  onSegmentComplete,
  onResetSegment,
  onRoundScored,
  onWorkoutComplete,
  onSkipReasonLogged,
  onRestartDay,
  onBackHome,
  onOpenPlans,
}) => {
  const workoutPlan = workout ?? DAY_1_WORKOUT;
  const SEGMENTS = workoutPlan.segments;
  const TOTAL_DURATION_SEC = getWorkoutTotalSeconds(workoutPlan);
  const isDay1Workout = workoutPlan.id === DAY_1_WORKOUT.id;
  const hasCameraRounds = SEGMENTS.some((s) => s.supportsCamera);
  const programsCopy = PROGRAMS_COPY[language] ?? PROGRAMS_COPY.en;
  const skipCopy = SKIP_SHEET_COPY[language] ?? SKIP_SHEET_COPY.en;

  const displayName = sanitizeUserName(userName);
  const safeInitialIndex = Math.max(0, Math.min(SEGMENTS.length - 1, initialSegmentIndex));
  const effectiveCameraPlanStatus: PlanStatus | undefined =
    allowFreeSessionLiveTracking && planStatus && !getFeatureFlags(planStatus).aiCameraEnabled
      ? {
          ...planStatus,
          daysLeft: Math.max(1, planStatus.daysLeft),
          subscriptionStatus: 'trial',
          aiTrackingUnlocked: true,
          isDay31Locked: false,
        }
      : planStatus;
  const aiCameraEnabled = getFeatureFlags(effectiveCameraPlanStatus).aiCameraEnabled;
  const aiCameraLocked = !aiCameraEnabled;
  const planStatusRef = useRef<PlanStatus | undefined>(effectiveCameraPlanStatus);
  planStatusRef.current = effectiveCameraPlanStatus;

  const [phase, setPhase] = useState<WorkoutPhase>(startImmediately ? 'intro' : 'overview');
  const [segmentIndex, setSegmentIndex] = useState(safeInitialIndex);
  const [timeLeft, setTimeLeft] = useState(SEGMENTS[safeInitialIndex].durationSec);
  const [isPaused, setIsPaused] = useState(false);
  const [showStopConfirm, setShowStopConfirm] = useState(false);
  const [showSkipSheet, setShowSkipSheet] = useState(false);
  const [showPainSafety, setShowPainSafety] = useState(false);
  const [pausedForBreak, setPausedForBreak] = useState(false);
  const resumeAfterSkipSheetRef = useRef(false);
  const [muted, setMuted] = useState(false);
  const [lastCue, setLastCue] = useState<string>(
    isDay1Workout ? 'Tap Start Day 1 to enable coach voice' : 'Tap Start Session to enable coach voice',
  );

  // Live AI camera analysis (enabled by default during boxing rounds when subscribed; locked & disabled without subscription)
  const [useCameraForRounds, setUseCameraForRounds] = useState(aiCameraEnabled);
  const [stance, setStance] = useState<Stance>(() => loadStance());
  const [cameraActive, setCameraActive] = useState(false);
  const [cameraLoading, setCameraLoading] = useState(false);
  const [cameraStage, setCameraStage] = useState('');
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [cameraStep, setCameraStep] = useState<CameraGuideStep>('setup');
  const [framing, setFraming] = useState<FramingResult | null>(null);
  const [calibProgress, setCalibProgress] = useState(0);
  const [calibMsg, setCalibMsg] = useState<string | null>(null);
  const [trackingLost, setTrackingLost] = useState(false);
  const [lightingPaused, setLightingPaused] = useState(false);
  const [liveLighting, setLiveLighting] = useState<LightingAssessment | null>(null);
  const [snapshot, setSnapshot] = useState<FormSnapshot | null>(null);
  const [punchCount, setPunchCount] = useState(0);
  const [roundScores, setRoundScores] = useState<RoundScoreSummary[]>([]);
  const roundScoresRef = useRef<RoundScoreSummary[]>([]);
  roundScoresRef.current = roundScores;
  const workoutStartedAtRef = useRef<string>(new Date().toISOString());
  const skippedSegmentsRef = useRef<SkippedSegmentSummary[]>([]);

  const audioQueueRef = useRef<AudioQueue | null>(null);
  if (!audioQueueRef.current) {
    audioQueueRef.current = new AudioQueue({
      voice: loadVoiceCoach(),
      faultCooldownMs: 4000,
      onClipStart: (clip) => {
        setLastCue(clip.text);
      },
    });
  }

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const poseTrackerRef = useRef<PoseTracker>(new PoseTracker());
  const smootherRef = useRef<LandmarkSmoother>(new LandmarkSmoother(4));
  const presenceRef = useRef<PersonPresenceTracker>(new PersonPresenceTracker(1200));
  const lightingSamplerRef = useRef<LightingSampler>(new LightingSampler());
  const lightingGuardRef = useRef<LightingGuard>(new LightingGuard(2, 2));
  const lightingPausedRef = useRef(false);
  const lastLightingUiMsRef = useRef(-Infinity);
  const lastLightingCueMsRef = useRef(-Infinity);
  const calibratorRef = useRef<Calibrator>(new Calibrator(2000));
  const engineRef = useRef<FormEngine | null>(null);
  const coachRef = useRef<FixCoach>(new FixCoach());
  const wakeLockRef = useRef<ScreenWakeLock>(new ScreenWakeLock());
  const rafRef = useRef<number | null>(null);
  const roundStartMsRef = useRef(0);
  const lastHudMsRef = useRef(0);
  const framingOkSinceRef = useRef<number | null>(null);
  const tenSecSpokenRef = useRef(false);
  const langRef = useRef<Language>(language);
  langRef.current = language;
  const stanceRef = useRef<Stance>(stance);
  stanceRef.current = stance;
  const mutedRef = useRef(muted);
  mutedRef.current = muted;
  const cameraActiveRef = useRef(false);
  const cameraStepRef = useRef<CameraGuideStep>('setup');
  const currentSegmentRef = useRef<WorkoutSegment>(SEGMENTS[safeInitialIndex]);

  const currentSegment = SEGMENTS[segmentIndex] ?? SEGMENTS[0];
  currentSegmentRef.current = currentSegment;
  const nextSegment = segmentIndex + 1 < SEGMENTS.length ? SEGMENTS[segmentIndex + 1] : null;

  const enterDrillingPhase = useCallback((baseline: ConstructorParameters<typeof FormEngine>[0]) => {
    engineRef.current = new FormEngine(baseline, stanceRef.current);
    coachRef.current = new FixCoach();
    roundStartMsRef.current = performance.now();
    lastHudMsRef.current = 0;
    cameraStepRef.current = 'drilling';
    setCameraStep('drilling');
    setCalibMsg(null);
    setCalibProgress(100);
    setTrackingLost(false);
    const seg = currentSegmentRef.current;
    if (seg.kind === 'round' && !mutedRef.current) {
      playRoundBell();
    }
    audioQueueRef.current?.enqueue({
      file: seg.voiceStart.audio,
      text: seg.voiceStart.text,
      kind: 'cue',
      locale: speechLocale(langRef.current),
    });
  }, []);

  const stopCameraPipeline = useCallback(() => {
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (videoRef.current && videoRef.current.srcObject) {
      const stream = videoRef.current.srcObject as MediaStream;
      stream.getTracks().forEach((track) => track.stop());
      videoRef.current.srcObject = null;
    }
    const cv = canvasRef.current;
    cv?.getContext('2d')?.clearRect(0, 0, cv.width, cv.height);
    cameraActiveRef.current = false;
    cameraStepRef.current = 'setup';
    framingOkSinceRef.current = null;
    setCameraActive(false);
    setCameraLoading(false);
    setCameraStage('');
    setCameraStep('setup');
    setFraming(null);
    setCalibProgress(0);
    setCalibMsg(null);
    setTrackingLost(false);
    setLightingPaused(false);
    setLiveLighting(null);
    lightingPausedRef.current = false;
    lightingSamplerRef.current.reset();
    lightingGuardRef.current.reset();
  }, []);

  const drawSkeleton = useCallback(
    (landmarks: LandmarkList, videoDims: { width: number; height: number }) => {
      const canvas = canvasRef.current;
      if (!canvas) return;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      ctx.clearRect(0, 0, canvas.width, canvas.height);

      const connections: [number, number][] = [
        [POSE_INDEX.LEFT_SHOULDER, POSE_INDEX.RIGHT_SHOULDER],
        [POSE_INDEX.LEFT_SHOULDER, POSE_INDEX.LEFT_ELBOW],
        [POSE_INDEX.LEFT_ELBOW, POSE_INDEX.LEFT_WRIST],
        [POSE_INDEX.RIGHT_SHOULDER, POSE_INDEX.RIGHT_ELBOW],
        [POSE_INDEX.RIGHT_ELBOW, POSE_INDEX.RIGHT_WRIST],
        [POSE_INDEX.LEFT_SHOULDER, POSE_INDEX.LEFT_HIP],
        [POSE_INDEX.RIGHT_SHOULDER, POSE_INDEX.RIGHT_HIP],
        [POSE_INDEX.LEFT_HIP, POSE_INDEX.RIGHT_HIP],
      ];

      ctx.lineCap = 'round';
      ctx.lineWidth = 4;
      ctx.strokeStyle = '#34c759';

      for (const [i, j] of connections) {
        const p1 = landmarks[i];
        const p2 = landmarks[j];
        if (isLandmarkVisible(p1) && isLandmarkVisible(p2)) {
          const a = toCanvasPoint(p1, videoDims, canvas);
          const b = toCanvasPoint(p2, videoDims, canvas);
          ctx.beginPath();
          ctx.moveTo(a.x, a.y);
          ctx.lineTo(b.x, b.y);
          ctx.stroke();
        }
      }

      landmarks.forEach((lm) => {
        if (!isLandmarkVisible(lm)) return;
        const c = toCanvasPoint(lm, videoDims, canvas);
        ctx.beginPath();
        ctx.arc(c.x, c.y, 5, 0, Math.PI * 2);
        ctx.fillStyle = '#ffffff';
        ctx.fill();
      });
    },
    [],
  );

  const startCameraPipeline = useCallback(async () => {
    try {
      assertAiCameraAccess(planStatusRef.current);
    } catch (err) {
      stopCameraPipeline();
      setUseCameraForRounds(false);
      setCameraError(classifyCameraError(err));
      return;
    }

    setCameraError(null);
    setCameraLoading(true);
    setCameraStage('Opening camera...');
    setSnapshot(null);
    setPunchCount(0);
    setFraming(null);
    setCalibProgress(0);
    setCalibMsg(null);
    setTrackingLost(false);

    try {
      const stream = await openSubscriptionGuardedCameraStream(planStatusRef.current, 'user');
      if (!videoRef.current) {
        stream.getTracks().forEach((t) => t.stop());
        setCameraLoading(false);
        return;
      }
      videoRef.current.srcObject = stream;
      await videoRef.current.play();

      await poseTrackerRef.current.init((stage) => {
        setCameraStage(stage);
      });

      if (canvasRef.current) {
        canvasRef.current.width = 480;
        canvasRef.current.height = 360;
      }

      smootherRef.current.reset();
      presenceRef.current.reset();
      lightingSamplerRef.current.reset();
      lightingGuardRef.current.reset();
      lightingPausedRef.current = false;
      lastLightingUiMsRef.current = -Infinity;
      lastLightingCueMsRef.current = -Infinity;
      setLightingPaused(false);
      setLiveLighting(null);
      calibratorRef.current = new Calibrator(2000);
      framingOkSinceRef.current = null;
      engineRef.current = null;
      coachRef.current = new FixCoach();
      cameraActiveRef.current = true;
      cameraStepRef.current = 'setup';
      setCameraStep('setup');
      setCameraActive(true);
      setCameraLoading(false);
      setCameraStage('');

      const loop = () => {
        if (!cameraActiveRef.current) return;
        const video = videoRef.current;
        if (video) {
          const nowMs = performance.now();
          const raw = poseTrackerRef.current.detect(video, nowMs);
          const dims = { width: video.videoWidth || 640, height: video.videoHeight || 480 };
          const smoothed = raw ? smootherRef.current.smooth(raw) : null;
          const detailedLight = lightingSamplerRef.current.sampleDetailed(video, nowMs);
          const lightAssessment = detailedLight ? assessLighting(detailedLight) : null;
          const lightGuard = lightingGuardRef.current.update(lightAssessment);

          if (lightAssessment && nowMs - lastLightingUiMsRef.current >= 350) {
            lastLightingUiMsRef.current = nowMs;
            setLiveLighting(lightAssessment);
          }

          if (smoothed && !lightGuard.paused) {
            drawSkeleton(smoothed, dims);
          }

          if (cameraStepRef.current === 'setup') {
            const f = checkFraming(smoothed, dims.width, dims.height);
            if (lightAssessment && !lightAssessment.allowScoring) {
              setFraming({
                ...f,
                green: false,
                message: lightAssessment.guidance,
              });
              framingOkSinceRef.current = null;
              if (lightAssessment.speechCue && nowMs - lastLightingCueMsRef.current >= 8000) {
                lastLightingCueMsRef.current = nowMs;
                audioQueueRef.current?.enqueue({
                  text: lightAssessment.speechCue,
                  kind: 'fault',
                  locale: speechLocale(langRef.current),
                });
              }
            } else {
              setFraming(f);
              if (f.green) {
                framingOkSinceRef.current ??= nowMs;
                if (nowMs - framingOkSinceRef.current >= 700) {
                  cameraStepRef.current = 'guard';
                  setCameraStep('guard');
                  calibratorRef.current = new Calibrator(2000);
                  setCalibProgress(0);
                  setCalibMsg(null);
                }
              } else {
                framingOkSinceRef.current = null;
              }
            }
          } else if (cameraStepRef.current === 'guard') {
            if (lightAssessment && !lightAssessment.allowScoring) {
              setCalibMsg(lightAssessment.guidance);
              setCalibProgress(0);
              calibratorRef.current = new Calibrator(2000);
            } else {
              const st = calibratorRef.current.add(smoothed, nowMs);
              if (st.status === 'running') {
                setCalibProgress(Math.round(st.progress * 100));
              } else if (st.status === 'failed') {
                setCalibMsg(st.reason);
                setCalibProgress(0);
                calibratorRef.current = new Calibrator(2000);
              } else {
                enterDrillingPhase(st.baseline);
              }
            }
          } else {
            if (lightGuard.paused !== lightingPausedRef.current) {
              lightingPausedRef.current = lightGuard.paused;
              setLightingPaused(lightGuard.paused);
              if (lightGuard.paused) {
                const cv = canvasRef.current;
                cv?.getContext('2d')?.clearRect(0, 0, cv.width, cv.height);
              }
            }
            if (lightGuard.paused && lightAssessment?.speechCue && nowMs - lastLightingCueMsRef.current >= 8000) {
              lastLightingCueMsRef.current = nowMs;
              audioQueueRef.current?.enqueue({
                text: lightAssessment.speechCue,
                kind: 'fault',
                locale: speechLocale(langRef.current),
              });
            }
            const presence = presenceRef.current.update(!!smoothed, nowMs);
            setTrackingLost(presence.paused);
            if (smoothed && !lightGuard.paused) {
              const elapsedMs = nowMs - roundStartMsRef.current;
              const snap = engineRef.current?.update(smoothed, elapsedMs) ?? null;
              if (snap) {
                const totalPunches = snap.jabs + snap.crosses + snap.hooks + snap.uppercuts;
                setPunchCount((prev) => (prev === totalPunches ? prev : totalPunches));
                if (elapsedMs - lastHudMsRef.current >= 150 || snap.punch) {
                  lastHudMsRef.current = elapsedMs;
                  setSnapshot(snap);
                }
                const cue = coachRef.current.next(snap, elapsedMs);
                if (cue) {
                  const spoken = speechForFix(cue.key, langRef.current);
                  audioQueueRef.current?.enqueue({
                    file: voiceFileForFix(cue.key, langRef.current),
                    text: spoken,
                    kind: 'fault',
                    locale: speechLocale(langRef.current),
                  });
                }
              }
            }
          }
        }
        rafRef.current = requestAnimationFrame(loop);
      };
      rafRef.current = requestAnimationFrame(loop);
    } catch (err) {
      stopCameraPipeline();
      setCameraError(classifyCameraError(err));
    }
  }, [drawSkeleton, enterDrillingPhase, stopCameraPipeline]);

  // Automatically disable camera if subscription expires, or re-enable when subscription activates
  useEffect(() => {
    if (aiCameraLocked) {
      setUseCameraForRounds(false);
      stopCameraPipeline();
    } else {
      setUseCameraForRounds(true);
    }
  }, [aiCameraLocked, stopCameraPipeline]);

  // Ensure camera only ever runs during active boxing rounds when opted in AND AI tracking is unlocked
  useEffect(() => {
    const shouldRunCamera = !aiCameraLocked && phase === 'active' && currentSegment.supportsCamera && useCameraForRounds;
    if (shouldRunCamera && !cameraActiveRef.current && !cameraLoading && !cameraError) {
      void startCameraPipeline();
    } else if (!shouldRunCamera && (cameraActiveRef.current || cameraLoading)) {
      stopCameraPipeline();
    }
  }, [aiCameraLocked, phase, currentSegment, useCameraForRounds, cameraLoading, cameraError, startCameraPipeline, stopCameraPipeline]);

  // Clean up everything on unmount
  useEffect(() => {
    const queue = audioQueueRef.current;
    const tracker = poseTrackerRef.current;
    const wakeLock = wakeLockRef.current;
    return () => {
      queue?.stop();
      stopCameraPipeline();
      void wakeLock.release();
      tracker.close();
    };
  }, [stopCameraPipeline]);

  const recordRoundCameraStats = useCallback(
    (seg: WorkoutSegment, elapsedDurationSec: number) => {
      if (!seg.supportsCamera || !engineRef.current) return;
      const stats = engineRef.current.summary();
      if (stats.frames_scored > 0) {
        const punches = stats.jab_count + stats.cross_count + stats.hook_count + stats.uppercut_count;
        const honestScore = stats.avg_form_score;
        if (honestScore !== null) {
          setRoundScores((prev) => [...prev, { segmentName: seg.name, score: honestScore, punches }]);
        }

        // Build deterministic RoundReview so HomeScreen ("Last Round Score") updates with real tracked data
        const det = computeScore(Math.max(1, elapsedDurationSec), punches, []);
        const techBase = stats.avg_jab ?? stats.avg_cross ?? honestScore ?? 0;
        const review: RoundReview = {
          total_score: honestScore ?? 0,
          level: det.level,
          parts: {
            guard: Math.max(4, Math.min(20, Math.round((stats.avg_guard / 100) * 20))),
            stance: det.parts.stance,
            technique: Math.max(
              4,
              Math.min(20, Math.round((techBase / 100) * 20)),
            ),
            footwork: det.parts.footwork,
            work_rate: det.parts.work_rate,
          },
          punch_count: punches,
          duration_sec: Math.max(1, elapsedDurationSec),
          top_fixes:
            stats.avg_guard < 75
              ? [
                  {
                    mistake_type: 'guard_drop',
                    title: 'Keep Guard High',
                    why: 'Hands dipped below cheekbone height during the round.',
                    fix: 'Bring both fists right back to your cheekbones after every punch.',
                    drill: {
                      name: 'Cheekbone Guard Reset',
                      reps: '3 sets × 10 reps',
                      rest_sec: 30,
                      description: 'Snap each punch straight out and touch your cheekbone on return.',
                    },
                  },
                ]
              : [],
          encouragement:
            honestScore !== null
              ? `Solid ${seg.name}! You logged ${punches} clean punches with ${honestScore}% average form.`
              : `Finished ${seg.name}! Throw at least 5 clean punches next round to get a score.`,
          camera: stats,
          source: 'browser',
        };
        onRoundScored?.(review);
      }
      engineRef.current = null;
    },
    [displayName, onRoundScored],
  );

  const beginActiveSegment = useCallback(
    (idx: number, startMoveIndex: number = 0) => {
      const seg = SEGMENTS[idx];
      if (!seg) return;
      let startRemainingSec = seg.durationSec;
      if (seg.demo.type === 'card' && startMoveIndex > 0 && startMoveIndex < seg.demo.moves.length) {
        const offsetSec = seg.demo.moves
          .slice(0, startMoveIndex)
          .reduce((sum, m) => sum + m.durationSec, 0);
        startRemainingSec = Math.max(1, seg.durationSec - offsetSec);
      }
      tenSecSpokenRef.current = false;
      setShowStopConfirm(false);
      setShowSkipSheet(false);
      setPausedForBreak(false);
      setSegmentIndex(idx);
      setTimeLeft(startRemainingSec);
      setIsPaused(false);
      setCameraError(null);
      setSnapshot(null);
      setPunchCount(0);
      setPhase('active');

      void wakeLockRef.current.acquire();
      const willUseCamera = !aiCameraLocked && seg.supportsCamera && useCameraForRounds;
      if (!willUseCamera) {
        if (seg.kind === 'round' && !mutedRef.current) {
          playRoundBell();
        }
        const selectedMove =
          seg.demo.type === 'card' && seg.demo.moves[startMoveIndex]
            ? seg.demo.moves[startMoveIndex]
            : null;
        audioQueueRef.current?.enqueue({
          file: startMoveIndex === 0 ? seg.voiceStart.audio : undefined,
          text:
            startMoveIndex > 0 && selectedMove
              ? `${selectedMove.name}. ${selectedMove.cue}`
              : seg.voiceStart.text,
          kind: 'cue',
          locale: speechLocale(langRef.current),
        });
      }
    },
    [SEGMENTS, aiCameraLocked, useCameraForRounds],
  );

  const advanceAfterSegment = useCallback(
    (completedIdx: number) => {
      const completedSeg = SEGMENTS[completedIdx];
      const elapsedSecForSeg = completedSeg ? Math.max(1, completedSeg.durationSec - timeLeft) : 1;
      if (completedSeg?.supportsCamera) {
        recordRoundCameraStats(completedSeg, elapsedSecForSeg);
      }
      stopCameraPipeline();

      if (completedSeg) {
        onSegmentComplete?.(completedSeg.id);
      }

      if (completedSeg?.kind === 'round' && !mutedRef.current) {
        playRoundBell();
      }

      const nextIdx = completedIdx + 1;
      if (nextIdx >= SEGMENTS.length) {
        setPhase('complete');
        setIsPaused(false);
        void wakeLockRef.current.release();
        if (!mutedRef.current) {
          playRoundBell();
        }
        audioQueueRef.current?.enqueue({
          file: WORKOUT_CUES.greatWork.audio,
          text: WORKOUT_CUES.greatWork.text,
          kind: 'cue',
          locale: speechLocale(langRef.current),
        });
        const scores = roundScoresRef.current;
        const avgFormScore =
          scores.length > 0
            ? Math.round(scores.reduce((acc, s) => acc + s.score, 0) / scores.length)
            : undefined;
        onWorkoutComplete?.({
          segmentsDone: SEGMENTS.length,
          totalSec: TOTAL_DURATION_SEC,
          avgFormScore,
          startedAt: workoutStartedAtRef.current,
          skippedSegments: [...skippedSegmentsRef.current],
        });
        return;
      }

      const next = SEGMENTS[nextIdx];
      if (next.kind === 'rest') {
        beginActiveSegment(nextIdx);
      } else {
        setSegmentIndex(nextIdx);
        setTimeLeft(next.durationSec);
        setIsPaused(false);
        setCameraError(null);
        setPhase('intro');
      }
    },
    [SEGMENTS, TOTAL_DURATION_SEC, beginActiveSegment, onSegmentComplete, onWorkoutComplete, recordRoundCameraStats, stopCameraPipeline, timeLeft],
  );

  // Main 1-second workout countdown timer (pauses automatically while user is setting up stand / locking guard)
  const waitingForCameraReady =
    phase === 'active' &&
    currentSegment.supportsCamera &&
    !aiCameraLocked &&
    useCameraForRounds &&
    !cameraError &&
    cameraStep !== 'drilling';

  useEffect(() => {
    if (phase !== 'active' || isPaused || waitingForCameraReady || lightingPaused) return;

    const id = setInterval(() => {
      setTimeLeft((prev) => {
        const next = Math.max(0, prev - 1);
        if (next === 10 && !tenSecSpokenRef.current) {
          tenSecSpokenRef.current = true;
          if (!mutedRef.current) {
            playWarningBeep();
          }
          audioQueueRef.current?.enqueue({
            file: WORKOUT_CUES.tenSeconds.audio,
            text: WORKOUT_CUES.tenSeconds.text,
            kind: 'cue',
            locale: speechLocale(langRef.current),
          });
        }
        if (next === 0) {
          setTimeout(() => {
            advanceAfterSegment(segmentIndex);
          }, 0);
        }
        return next;
      });
    }, 1000);

    return () => clearInterval(id);
  }, [phase, isPaused, waitingForCameraReady, lightingPaused, segmentIndex, advanceAfterSegment]);

  // Tap handlers (unlock audio queue strictly on user gesture)
  const handleStartDay1 = () => {
    audioQueueRef.current?.unlock();
    audioQueueRef.current?.reset();
    workoutStartedAtRef.current = new Date().toISOString();
    skippedSegmentsRef.current = [];
    onRestartDay?.();
    setRoundScores([]);
    setSegmentIndex(0);
    setTimeLeft(SEGMENTS[0].durationSec);
    setIsPaused(false);
    setCameraError(null);
    setPhase('intro');
  };

  const handleStartCurrentIntro = (startMoveIndex?: number) => {
    audioQueueRef.current?.unlock();
    beginActiveSegment(segmentIndex, startMoveIndex ?? 0);
  };

  const handleSelectActiveMove = (moveIndex: number) => {
    if (currentSegment.demo.type !== 'card') return;
    const moves = currentSegment.demo.moves;
    if (moveIndex < 0 || moveIndex >= moves.length) return;
    const offsetSec = moves.slice(0, moveIndex).reduce((sum, m) => sum + m.durationSec, 0);
    const remainingSec = Math.max(1, currentSegment.durationSec - offsetSec);
    audioQueueRef.current?.unlock();
    audioQueueRef.current?.stop();
    tenSecSpokenRef.current = remainingSec <= 10;
    setTimeLeft(remainingSec);
    setIsPaused(false);
    const chosen = moves[moveIndex];
    audioQueueRef.current?.enqueue({
      text: `${chosen.name}. ${chosen.cue}`,
      kind: 'cue',
      locale: speechLocale(langRef.current),
    });
  };

  const handleSkipCurrent = () => {
    audioQueueRef.current?.unlock();
    audioQueueRef.current?.stop();
    setShowStopConfirm(false);
    resumeAfterSkipSheetRef.current = phase === 'active' && !isPaused;
    if (phase === 'active') {
      setIsPaused(true);
    }
    setShowSkipSheet(true);
  };

  const handleKeepGoingFromSkipSheet = () => {
    setShowSkipSheet(false);
    if (phase === 'active' && resumeAfterSkipSheetRef.current) {
      setIsPaused(false);
    }
    resumeAfterSkipSheetRef.current = false;
  };

  const handleSelectSkipReason = (reason: SkipReasonId) => {
    const seg = SEGMENTS[segmentIndex] ?? SEGMENTS[0];
    const outcome = resolveSkipAction(reason);
    if (outcome.saveReason && seg) {
      const ts = new Date().toISOString();
      recordSkipReason({
        reason,
        segmentId: seg.id,
        workoutId: workoutPlan.id,
      });
      skippedSegmentsRef.current.push({
        segmentId: seg.id,
        reason,
        timestamp: ts,
      });
      onSkipReasonLogged?.(reason, seg.id);
    }
    setShowSkipSheet(false);
    resumeAfterSkipSheetRef.current = false;

    if (outcome.action === 'pause') {
      setPausedForBreak(true);
      setIsPaused(true);
      return;
    }

    if (outcome.action === 'stop_pain') {
      setPausedForBreak(false);
      setIsPaused(true);
      audioQueueRef.current?.stop();
      stopCameraPipeline();
      void wakeLockRef.current.release();
      setShowPainSafety(true);
      return;
    }

    if (outcome.skipSegment) {
      setPausedForBreak(false);
      advanceAfterSegment(segmentIndex);
    }
  };

  const handleExitAfterPainSafety = () => {
    setShowPainSafety(false);
    audioQueueRef.current?.stop();
    stopCameraPipeline();
    void wakeLockRef.current.release();
    if (onBackHome) {
      onBackHome();
      return;
    }
    setPhase('overview');
    setSegmentIndex(0);
    setTimeLeft(SEGMENTS[0].durationSec);
    setIsPaused(false);
    setCameraError(null);
  };

  /** Immediately pauses timer & voice and asks the user to confirm exiting the workout. */
  const handleRequestStopSession = () => {
    audioQueueRef.current?.stop();
    setIsPaused(true);
    setShowStopConfirm(true);
  };

  const handleResumeAfterStopDialog = () => {
    setShowStopConfirm(false);
    setIsPaused(false);
  };

  const handleConfirmStopSession = () => {
    setShowStopConfirm(false);
    audioQueueRef.current?.stop();
    const elapsedSecForSeg = Math.max(1, currentSegment.durationSec - timeLeft);
    if (phase === 'active' && currentSegment.supportsCamera) {
      recordRoundCameraStats(currentSegment, elapsedSecForSeg);
    }
    stopCameraPipeline();
    void wakeLockRef.current.release();
    if (onBackHome) {
      onBackHome();
      return;
    }
    setPhase('overview');
    setSegmentIndex(0);
    setTimeLeft(SEGMENTS[0].durationSec);
    setIsPaused(false);
    setCameraError(null);
  };

  const handleRestartSegment = () => {
    audioQueueRef.current?.unlock();
    audioQueueRef.current?.stop();
    tenSecSpokenRef.current = false;
    setTimeLeft(currentSegment.durationSec);
    setIsPaused(false);
    setSnapshot(null);
    setPunchCount(0);
    if (currentSegment.supportsCamera && !aiCameraLocked && useCameraForRounds) {
      engineRef.current = new FormEngine(null, stanceRef.current);
      roundStartMsRef.current = performance.now();
    } else {
      audioQueueRef.current?.enqueue({
        file: currentSegment.voiceStart.audio,
        text: currentSegment.voiceStart.text,
        kind: 'cue',
        locale: speechLocale(langRef.current),
      });
    }
  };

  const handleResetSegment = () => {
    audioQueueRef.current?.stop();
    stopCameraPipeline();
    tenSecSpokenRef.current = false;
    setIsPaused(false);
    setTimeLeft(currentSegment.durationSec);
    setSnapshot(null);
    setPunchCount(0);
    setCameraError(null);
    onResetSegment?.(currentSegment.id);
    setPhase('intro');
  };

  const handleToggleMute = () => {
    audioQueueRef.current?.unlock();
    const nextMuted = audioQueueRef.current?.toggleMute() ?? !muted;
    setMuted(nextMuted);
    if (nextMuted) {
      setLastCue('Voice muted');
    } else {
      setLastCue(phase === 'active' ? currentSegment.voiceStart.text : 'Voice on');
    }
  };

  const handleStanceChange = (next: Stance) => {
    setStance(next);
    stanceRef.current = next;
    saveStance(next);
  };

  const elapsedSec = Math.max(0, currentSegment.durationSec - timeLeft);
  const segmentPct =
    currentSegment.durationSec > 0
      ? Math.min(100, Math.round((elapsedSec / currentSegment.durationSec) * 100))
      : 0;
  const activeMove = phase === 'active' ? getCurrentMove(currentSegment, elapsedSec) : null;
  const liveDrillCue = getLiveDrillInstruction(
    currentSegment.id,
    snapshot?.jabs ?? 0,
    snapshot?.crosses ?? 0,
    timeLeft,
  );

  return (
    <div style={{ padding: '14px 16px 96px 16px', maxWidth: '480px', margin: '0 auto' }}>
      {/* Top Bar */}
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          marginBottom: '12px',
          gap: '8px',
        }}
      >
        <div>
          <h2 style={{ fontSize: '20px', fontWeight: 900, margin: 0, letterSpacing: '-0.01em' }}>
            {isDay1Workout ? (
              <>
                DAY 1 <span style={{ color: '#ff3b30' }}>WORKOUT</span>
              </>
            ) : (
              workoutPlan.title.toUpperCase()
            )}
          </h2>
          <div style={{ fontSize: '11px', color: '#8e8e93', display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' }}>
            <span>
              {displayName} &bull; Guided {Math.max(1, Math.round(TOTAL_DURATION_SEC / 60))}-min session
            </span>
            {phase !== 'overview' && (
              <button
                type="button"
                onClick={() => onChangeGearMode?.(gearMode === 'gloves' ? 'bare' : 'gloves')}
                aria-label={`Switch demo to ${gearMode === 'gloves' ? 'bare hands' : 'boxing gloves'}`}
                aria-pressed={gearMode === 'gloves'}
                data-testid="workout-session-gear-pill"
                style={{
                  borderRadius: '999px',
                  padding: '3px 9px',
                  cursor: onChangeGearMode ? 'pointer' : 'default',
                  fontSize: '10px',
                  fontWeight: 800,
                  color: gearMode === 'gloves' ? '#ffb800' : '#34c759',
                  backgroundColor: gearMode === 'gloves' ? '#241a0e' : '#102216',
                  border: `1px solid ${gearMode === 'gloves' ? '#523818' : '#1f4a2c'}`,
                }}
              >
                {gearMode === 'gloves' ? 'With Gloves · tap to change' : 'Bare Hands · tap to change'}
              </button>
            )}
          </div>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
          <button
            type="button"
            onClick={handleToggleMute}
            data-testid="workout-mute-btn"
            aria-label={muted ? 'Unmute coach voice' : 'Mute coach voice'}
            style={{
              minWidth: '44px',
              minHeight: '44px',
              borderRadius: '10px',
              border: `1px solid ${muted ? '#5c2020' : '#2d2d3a'}`,
              backgroundColor: muted ? '#261414' : '#161620',
              color: muted ? '#ff6b63' : '#fff',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: '5px',
              padding: '0 10px',
              fontSize: '12px',
              fontWeight: 700,
              cursor: 'pointer',
            }}
          >
            {muted ? <VolumeX size={16} /> : <Volume2 size={16} />}
            <span>{muted ? 'Muted' : 'Voice'}</span>
          </button>

          {phase !== 'overview' && (
            <button
              type="button"
              onClick={phase === 'active' ? handleRequestStopSession : handleConfirmStopSession}
              aria-label="Stop and exit workout"
              data-testid="workout-exit-btn"
              style={{
                minWidth: '44px',
                minHeight: '44px',
                borderRadius: '10px',
                border: '1px solid #2d2d3a',
                backgroundColor: '#161620',
                color: '#a1a1aa',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                cursor: 'pointer',
              }}
            >
              <X size={18} />
            </button>
          )}
        </div>
      </div>

      {/* 7-Segment Step Bar (shown during intro & active) */}
      {(phase === 'intro' || phase === 'active') && (
        <div
          data-testid="workout-progress-strip"
          style={{ display: 'flex', gap: '4px', marginBottom: '12px' }}
        >
          {SEGMENTS.map((seg, i) => (
            <div
              key={seg.id}
              title={seg.name}
              style={{
                flex: 1,
                height: '6px',
                borderRadius: '3px',
                backgroundColor:
                  i < segmentIndex
                    ? '#34c759'
                    : i === segmentIndex
                      ? KIND_COLOR[seg.kind]
                      : '#242430',
              }}
            />
          ))}
        </div>
      )}

      {/* PHASE 1: OVERVIEW */}
      {phase === 'overview' && (
        <div data-testid="workout-overview">
          <div
            style={{
              background: 'linear-gradient(145deg, #181822 0%, #111116 100%)',
              border: '1px solid #282834',
              borderRadius: '16px',
              padding: '18px 16px',
              marginBottom: '14px',
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '6px' }}>
              <span
                style={{
                  fontSize: '11px',
                  fontWeight: 800,
                  color: '#ff9500',
                  backgroundColor: '#221a0f',
                  border: '1px solid #4a3418',
                  padding: '3px 8px',
                  borderRadius: '6px',
                }}
              >
                BEGINNER FRIENDLY
              </span>
              <span style={{ fontSize: '12px', fontWeight: 800, color: '#d1d1d6' }}>
                {formatRoundTimer(TOTAL_DURATION_SEC)} TOTAL
              </span>
            </div>
            <h3 style={{ fontSize: '22px', fontWeight: 900, margin: '6px 0 6px 0' }}>
              {workoutPlan.title}
            </h3>
            <p style={{ fontSize: '13px', color: '#a1a1aa', margin: '0 0 14px 0', lineHeight: 1.45 }}>
              {workoutPlan.subtitle}
            </p>

            {/* Session-Wide Hands Style Selector (before starting) */}
            {onChangeGearMode && (
              <div
                style={{
                  marginBottom: '12px',
                  backgroundColor: '#121218',
                  border: '1px solid #242432',
                  borderRadius: '10px',
                  padding: '8px 10px',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: '8px',
                }}
              >
                <div>
                  <div style={{ fontSize: '12px', fontWeight: 800, color: '#e4e4e7' }}>Demo Hands Style</div>
                  <div style={{ fontSize: '10px', color: '#8e8e93' }}>Applies to entire Day 1 session</div>
                </div>
                <div style={{ display: 'flex', gap: '6px' }}>
                  {(['bare', 'gloves'] as GearMode[]).map((m) => (
                    <button
                      key={m}
                      type="button"
                      onClick={() => onChangeGearMode(m)}
                      style={{
                        minHeight: '34px',
                        padding: '4px 10px',
                        borderRadius: '8px',
                        border: gearMode === m ? '1px solid #ff3b30' : '1px solid #2e2e3a',
                        backgroundColor: gearMode === m ? '#2c1414' : '#181822',
                        color: gearMode === m ? '#fff' : '#8e8e93',
                        fontSize: '11px',
                        fontWeight: 800,
                        cursor: 'pointer',
                      }}
                    >
                      {m === 'bare' ? 'Bare Hands' : 'Include Gloves'}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* Primary Start Day 1 CTA */}
            <button
              type="button"
              onClick={handleStartDay1}
              data-testid="start-day1-btn"
              className="touch-target"
              style={{
                width: '100%',
                minHeight: '54px',
                backgroundColor: '#ff3b30',
                color: '#fff',
                border: 'none',
                borderRadius: '12px',
                fontSize: '18px',
                fontWeight: 900,
                cursor: 'pointer',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: '10px',
                boxShadow: '0 4px 20px rgba(255, 59, 48, 0.4)',
                marginBottom: '12px',
              }}
            >
              <Play size={20} fill="#fff" />
              {isDay1Workout ? 'Start Day 1' : 'Start Session'}
            </button>

            {/* Optional Camera Scoring Toggle for Rounds (or Pro gate after day 30) */}
            {!hasCameraRounds ? (
              <div
                data-testid="workout-practice-session-note"
                style={{
                  width: '100%',
                  padding: '10px 12px',
                  borderRadius: '10px',
                  border: '1px solid #262634',
                  backgroundColor: '#13131b',
                  color: '#d1d1d6',
                  fontSize: '12px',
                  fontWeight: 700,
                }}
              >
                {programsCopy.practiceRoundNotice}
              </div>
            ) : aiCameraLocked ? (
              <div
                data-testid="workout-camera-pro-lock"
                style={{
                  width: '100%',
                  padding: '12px',
                  borderRadius: '12px',
                  border: '1px solid #632222',
                  backgroundColor: '#1f1314',
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '4px' }}>
                  <Lock size={15} color="#ff453a" />
                  <span style={{ fontSize: '13px', fontWeight: 800, color: '#fff' }}>
                    AI Camera Score · Pro Plan
                  </span>
                </div>
                <p style={{ fontSize: '12px', color: '#ffb3b0', margin: '0 0 10px 0', lineHeight: 1.4 }}>
                  Your 30-day Train with AI trial ended. Warm-up, rounds, cool-down, demos &amp; voice stay free forever.
                </p>
                {onOpenPlans && (
                  <button
                    type="button"
                    onClick={onOpenPlans}
                    data-testid="workout-overview-upgrade-btn"
                    style={{
                      width: '100%',
                      minHeight: '44px',
                      backgroundColor: '#ff3b30',
                      color: '#fff',
                      border: 'none',
                      borderRadius: '10px',
                      fontSize: '13px',
                      fontWeight: 800,
                      cursor: 'pointer',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      gap: '6px',
                    }}
                  >
                    <Crown size={15} />
                    Upgrade to Pro for Train with AI
                  </button>
                )}
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setUseCameraForRounds((v) => !v)}
                data-testid="overview-camera-toggle"
                style={{
                  width: '100%',
                  minHeight: '48px',
                  padding: '10px 12px',
                  borderRadius: '10px',
                  border: `1px solid ${useCameraForRounds ? '#34c759' : '#262634'}`,
                  backgroundColor: useCameraForRounds ? '#102216' : '#13131b',
                  color: '#fff',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: '10px',
                  cursor: 'pointer',
                  textAlign: 'left',
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                  {useCameraForRounds ? <Camera size={18} color="#34c759" /> : <CameraOff size={18} color="#8e8e93" />}
                  <div>
                    <div style={{ fontSize: '13px', fontWeight: 700 }}>
                      Live camera score during rounds: {useCameraForRounds ? 'ON' : 'OFF'}
                    </div>
                    <div style={{ fontSize: '11px', color: '#8e8e93' }}>
                      Warm-up, rest &amp; cool-down never use the camera.
                    </div>
                  </div>
                </div>
                <span
                  style={{
                    fontSize: '11px',
                    fontWeight: 800,
                    color: useCameraForRounds ? '#34c759' : '#a1a1aa',
                    padding: '3px 8px',
                    borderRadius: '6px',
                    backgroundColor: 'rgba(255,255,255,0.06)',
                  }}
                >
                  {useCameraForRounds ? 'ON' : 'OFF'}
                </span>
              </button>
            )}

            {hasCameraRounds && !aiCameraLocked && useCameraForRounds && (
              <div
                style={{
                  marginTop: '10px',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  backgroundColor: '#121218',
                  border: '1px solid #242432',
                  borderRadius: '10px',
                  padding: '6px 10px',
                }}
              >
                <span style={{ fontSize: '12px', fontWeight: 700, color: '#a1a1aa' }}>STANCE</span>
                <div style={{ display: 'flex', gap: '6px' }}>
                  {(['orthodox', 'southpaw'] as Stance[]).map((s) => (
                    <button
                      type="button"
                      key={s}
                      onClick={() => handleStanceChange(s)}
                      style={{
                        minHeight: '38px',
                        padding: '4px 12px',
                        borderRadius: '8px',
                        border: stance === s ? '1px solid #ff3b30' : '1px solid #2e2e3a',
                        backgroundColor: stance === s ? '#2c1414' : '#181822',
                        color: stance === s ? '#fff' : '#8e8e93',
                        fontSize: '12px',
                        fontWeight: 800,
                        cursor: 'pointer',
                        textTransform: 'capitalize',
                      }}
                    >
                      {s}
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* Segment Schedule (Clickable!) */}
          <div
            style={{
              backgroundColor: '#131317',
              border: '1px solid #23232e',
              borderRadius: '14px',
              padding: '14px',
            }}
          >
            <div style={{ fontSize: '11px', fontWeight: 800, color: '#8e8e93', letterSpacing: '0.05em', marginBottom: '10px' }}>
              SESSION BREAKDOWN (TAP ANY STEP TO START)
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
              {SEGMENTS.map((seg, i) => (
                <button
                  type="button"
                  key={seg.id}
                  onClick={() => {
                    audioQueueRef.current?.unlock();
                    setSegmentIndex(i);
                    setTimeLeft(seg.durationSec);
                    setIsPaused(false);
                    setCameraError(null);
                    setPhase('intro');
                  }}
                  data-testid={`workout-segment-row-${seg.id}`}
                  style={{
                    width: '100%',
                    textAlign: 'left',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: '10px',
                    backgroundColor: '#0e0e14',
                    border: '1px solid #22222d',
                    borderRadius: '10px',
                    padding: '10px 12px',
                    cursor: 'pointer',
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: '10px', minWidth: 0 }}>
                    <span
                      style={{
                        width: '24px',
                        height: '24px',
                        borderRadius: '50%',
                        backgroundColor: '#1a1a24',
                        border: `1px solid ${KIND_COLOR[seg.kind]}`,
                        color: KIND_COLOR[seg.kind],
                        fontSize: '11px',
                        fontWeight: 800,
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        flexShrink: 0,
                      }}
                    >
                      {i + 1}
                    </span>
                    <div style={{ minWidth: 0 }}>
                      <div style={{ fontSize: '14px', fontWeight: 800, color: '#fff' }}>{seg.name}</div>
                      <div style={{ fontSize: '11px', color: '#8e8e93', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                        {seg.supportsCamera
                          ? 'Optional live camera score'
                          : seg.kind === 'round'
                            ? programsCopy.practiceRoundNotice
                            : 'Guided timer · no camera'}
                      </div>
                    </div>
                  </div>
                  <span
                    style={{
                      fontSize: '13px',
                      fontWeight: 800,
                      color: KIND_COLOR[seg.kind],
                      flexShrink: 0,
                    }}
                  >
                    {formatRoundTimer(seg.durationSec)}
                  </span>
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Break pause banner if user paused from the skip sheet */}
      {pausedForBreak && (phase === 'intro' || (phase === 'active' && isPaused)) && (
        <div
          data-testid="break-paused-banner"
          style={{
            backgroundColor: '#221a0f',
            border: '1px solid #5a4318',
            color: '#ffd166',
            borderRadius: '12px',
            padding: '10px 12px',
            fontSize: '12px',
            fontWeight: 800,
            marginBottom: '12px',
          }}
        >
          {skipCopy.pausedForBreakNotice}
        </div>
      )}

      {/* PHASE 2: SEGMENT INTRO */}
      {phase === 'intro' && (
        <RoundIntro
          segment={currentSegment}
          stepNumber={segmentIndex + 1}
          totalSteps={SEGMENTS.length}
          language={language}
          gearMode={gearMode}
          cameraEnabled={!aiCameraLocked && useCameraForRounds}
          onToggleCamera={currentSegment.supportsCamera && !aiCameraLocked ? setUseCameraForRounds : undefined}
          onStart={handleStartCurrentIntro}
          onSkip={handleSkipCurrent}
          onStop={handleRequestStopSession}
        />
      )}

      {/* PHASE 3: ACTIVE COUNTDOWN */}
      {phase === 'active' && (
        <div data-testid="workout-active">
          {/* Big Countdown Card */}
          <div
            style={{
              backgroundColor: '#131317',
              border: `1px solid ${timeLeft <= 10 ? '#ff3b30' : '#262634'}`,
              borderRadius: '16px',
              padding: '16px',
              marginBottom: '12px',
              textAlign: 'center',
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '6px' }}>
              <span
                style={{
                  fontSize: '11px',
                  fontWeight: 800,
                  color: KIND_COLOR[currentSegment.kind],
                  letterSpacing: '0.05em',
                }}
              >
                STEP {segmentIndex + 1} OF {SEGMENTS.length}
              </span>
              <span style={{ fontSize: '12px', fontWeight: 800, color: '#e4e4e7' }}>
                {currentSegment.name}
              </span>
            </div>

            <div
              data-testid="workout-countdown"
              style={{
                fontSize: '68px',
                fontWeight: 900,
                lineHeight: 1,
                letterSpacing: '-0.02em',
                color: timeLeft <= 10 ? '#ff3b30' : waitingForCameraReady ? '#ff9500' : '#ffffff',
                margin: '8px 0 10px 0',
                fontVariantNumeric: 'tabular-nums',
              }}
            >
              {formatRoundTimer(timeLeft)}
            </div>

            {waitingForCameraReady && (
              <div
                style={{
                  display: 'inline-block',
                  backgroundColor: '#221a0f',
                  border: '1px solid #5a4318',
                  color: '#ffd166',
                  fontSize: '11px',
                  fontWeight: 800,
                  padding: '4px 10px',
                  borderRadius: '20px',
                  marginBottom: '10px',
                }}
              >
                Timer waits while you position phone &amp; lock guard
              </div>
            )}

            {timeLeft <= 10 && timeLeft > 0 && !waitingForCameraReady && (
              <div
                data-testid="ten-seconds-banner"
                style={{
                  display: 'inline-block',
                  backgroundColor: '#2e1212',
                  border: '1px solid #ff3b30',
                  color: '#ff6b63',
                  fontSize: '12px',
                  fontWeight: 900,
                  padding: '4px 10px',
                  borderRadius: '20px',
                  marginBottom: '10px',
                }}
              >
                10 SECONDS LEFT — STRONG FINISH!
              </div>
            )}

            {/* Segment progress bar */}
            <div style={{ height: '6px', backgroundColor: '#232330', borderRadius: '3px', overflow: 'hidden', marginBottom: '10px' }}>
              <div
                style={{
                  height: '100%',
                  width: `${segmentPct}%`,
                  backgroundColor: KIND_COLOR[currentSegment.kind],
                  transition: 'width 250ms linear',
                }}
              />
            </div>

            {/* Coach Voice Pill */}
            <div
              data-testid="workout-voice-cue"
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '6px',
                backgroundColor: '#0c0c12',
                border: '1px solid #262634',
                borderRadius: '20px',
                padding: '6px 12px',
                maxWidth: '100%',
              }}
            >
              {muted ? <VolumeX size={14} color="#8e8e93" /> : <Volume2 size={14} color="#ff3b30" />}
              <span
                style={{
                  fontSize: '12px',
                  fontWeight: 600,
                  color: '#d1d1d6',
                  overflow: 'hidden',
                  textOverflow: 'ellipsis',
                  whiteSpace: 'nowrap',
                }}
              >
                {lastCue}
              </span>
            </div>
          </div>

          {/* CARD-BASED SEGMENTS: WARM-UP, REST, COOL-DOWN (Action + Instruction + Bare-Hand Move Photos, NO camera) */}
          {currentSegment.demo.type === 'card' && (
            <div
              data-testid="workout-move-panel"
              style={{
                backgroundColor: '#131317',
                border: '1px solid #262634',
                borderRadius: '14px',
                padding: '14px',
                marginBottom: '12px',
              }}
            >
              {activeMove && (
                <div
                  style={{
                    backgroundColor: '#171722',
                    border: `1px solid ${KIND_COLOR[currentSegment.kind]}`,
                    borderRadius: '12px',
                    padding: '14px',
                    marginBottom: currentSegment.demo.moves.length > 1 ? '10px' : '0',
                  }}
                >
                  <div style={{ marginBottom: '12px' }}>
                    <ExerciseAnimation
                      moveName={activeMove.move.name}
                      cue={activeMove.move.cue}
                      kind={currentSegment.kind}
                      paused={isPaused}
                      images={activeMove.move.images}
                    />
                  </div>

                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '4px' }}>
                    <span style={{ fontSize: '11px', fontWeight: 800, color: KIND_COLOR[currentSegment.kind], letterSpacing: '0.05em' }}>
                      CURRENT MOVE
                    </span>
                    <span style={{ fontSize: '12px', fontWeight: 800, color: '#e4e4e7' }}>
                      {formatRoundTimer(activeMove.moveRemainingSec)} left
                    </span>
                  </div>
                  <div style={{ fontSize: '20px', fontWeight: 900, color: '#fff', marginBottom: '4px' }}>
                    {activeMove.move.name}
                  </div>
                  <div style={{ fontSize: '13px', color: '#d1d1d6', lineHeight: 1.45 }}>
                    {activeMove.move.cue}
                  </div>
                </div>
              )}

              {currentSegment.demo.moves.length > 1 && (
                <div>
                  <div style={{ fontSize: '10px', fontWeight: 800, color: '#8e8e93', letterSpacing: '0.05em', marginBottom: '6px' }}>
                    TAP ANY EXERCISE TO PLAY IT NOW
                  </div>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                    {currentSegment.demo.moves.map((m, i) => {
                      const isCurrent = activeMove?.index === i;
                      const isDone = activeMove ? i < activeMove.index : false;
                      return (
                        <button
                          type="button"
                          key={m.name}
                          data-testid={`active-move-btn-${i}`}
                          onClick={() => handleSelectActiveMove(i)}
                          aria-pressed={isCurrent}
                          style={{
                            width: '100%',
                            textAlign: 'left',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'space-between',
                            padding: '9px 11px',
                            borderRadius: '8px',
                            backgroundColor: isCurrent ? '#1e1e2c' : '#0e0e14',
                            border: `1px solid ${isCurrent ? KIND_COLOR[currentSegment.kind] : '#20202b'}`,
                            opacity: isDone ? 0.72 : 1,
                            cursor: 'pointer',
                          }}
                        >
                          <span style={{ fontSize: '13px', fontWeight: isCurrent ? 800 : 600, color: '#fff', display: 'flex', alignItems: 'center', gap: '6px' }}>
                            <Play size={11} color={isCurrent ? KIND_COLOR[currentSegment.kind] : '#8e8e93'} fill={isCurrent ? KIND_COLOR[currentSegment.kind] : 'none'} />
                            {isDone ? '✓ ' : `${i + 1}. `}
                            {m.name}
                          </span>
                          <span style={{ fontSize: '11px', fontWeight: 700, color: isCurrent ? KIND_COLOR[currentSegment.kind] : '#a1a1aa' }}>
                            {isCurrent ? 'Playing' : formatRoundTimer(m.durationSec)}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {currentSegment.kind === 'rest' && nextSegment && (
                <div
                  style={{
                    marginTop: '10px',
                    padding: '10px 12px',
                    borderRadius: '10px',
                    backgroundColor: '#101018',
                    border: '1px solid #242432',
                    fontSize: '12px',
                    color: '#a1a1aa',
                  }}
                >
                  Up next: <strong style={{ color: '#fff' }}>{nextSegment.name}</strong> ({formatRoundTimer(nextSegment.durationSec)})
                </div>
              )}
            </div>
          )}

          {/* BOXING ROUNDS:
              After viewing the mandatory demo in RoundIntro,
              - Camera-supported Jab-Cross + Subscribed (AI Camera ON): Stand Setup -> Guard Calibration -> Guided Live Scoring.
              - Otherwise (practice round, camera OFF, or no subscription): keeps the coach clip / Drill Demo + instructions without camera. */}
          {currentSegment.kind === 'round' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '12px', marginBottom: '12px' }}>
              {currentSegment.supportsCamera && !aiCameraLocked && useCameraForRounds ? (
                <div
                  data-testid="subscribed-live-camera-panel"
                  style={{
                    backgroundColor: '#131317',
                    border: '1px solid #262634',
                    borderRadius: '14px',
                    padding: '14px',
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '10px', gap: '8px' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                      <span
                        style={{
                          width: '8px',
                          height: '8px',
                          borderRadius: '50%',
                          backgroundColor:
                            cameraStep === 'drilling' && !trackingLost
                              ? '#34c759'
                              : '#ff9500',
                          display: 'inline-block',
                        }}
                      />
                      <span style={{ fontSize: '12px', fontWeight: 800, color: lightingPaused ? '#ffb800' : '#34c759', letterSpacing: '0.04em' }}>
                        {lightingPaused
                          ? 'LOW LIGHT · SCORING PAUSED'
                          : cameraStep === 'setup'
                            ? 'STEP 1: STAND & FRAME'
                            : cameraStep === 'guard'
                              ? 'STEP 2: HOLD GUARD'
                              : trackingLost
                                ? 'STEP BACK INTO VIEW'
                                : 'AI TRACKING ACTIVE'}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setCameraError(null);
                        setUseCameraForRounds(false);
                      }}
                      data-testid="active-camera-toggle"
                      style={{
                        minHeight: '34px',
                        padding: '4px 10px',
                        borderRadius: '8px',
                        border: '1px solid #34c759',
                        backgroundColor: '#102216',
                        color: '#34c759',
                        fontSize: '11px',
                        fontWeight: 700,
                        display: 'flex',
                        alignItems: 'center',
                        gap: '5px',
                        cursor: 'pointer',
                      }}
                    >
                      <Camera size={13} />
                      Camera On
                    </button>
                  </div>

                  {/* Step-by-Step Guided Coaching Banner */}
                  {cameraStep === 'setup' && (
                    <div
                      data-testid="camera-step-setup"
                      style={{
                        backgroundColor: '#101822',
                        border: '1px solid #25446b',
                        borderRadius: '10px',
                        padding: '10px 12px',
                        marginBottom: '10px',
                      }}
                    >
                      <div style={{ display: 'flex', alignItems: 'center', gap: '6px', marginBottom: '4px' }}>
                        <Smartphone size={14} color="#5e9eff" />
                        <span style={{ fontSize: '12px', fontWeight: 800, color: '#fff' }}>
                          Place phone on a stand (1.5–2 m back)
                        </span>
                      </div>
                      <div style={{ fontSize: '12px', color: '#bfdbfe', marginBottom: '8px' }}>
                        {framing?.message || 'Step back so your head, shoulders, and hands are clearly visible.'}
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          cameraStepRef.current = 'guard';
                          setCameraStep('guard');
                          calibratorRef.current = new Calibrator(2000);
                          setCalibProgress(0);
                        }}
                        data-testid="camera-skip-setup-btn"
                        style={{
                          minHeight: '34px',
                          padding: '4px 10px',
                          borderRadius: '8px',
                          border: '1px solid #3b6ca8',
                          backgroundColor: '#172638',
                          color: '#fff',
                          fontSize: '11px',
                          fontWeight: 800,
                          cursor: 'pointer',
                        }}
                      >
                        I&apos;m in position &rarr; Lock Guard
                      </button>
                    </div>
                  )}

                  {cameraStep === 'guard' && (
                    <div
                      data-testid="camera-step-guard"
                      style={{
                        backgroundColor: '#221a0f',
                        border: '1px solid #5a4318',
                        borderRadius: '10px',
                        padding: '10px 12px',
                        marginBottom: '10px',
                      }}
                    >
                      <div style={{ fontSize: '13px', fontWeight: 900, color: '#ffd166', marginBottom: '4px' }}>
                        Hands up in Guard Stance, {displayName}!
                      </div>
                      <div style={{ fontSize: '12px', color: '#e4e4e7', marginBottom: '8px' }}>
                        {calibMsg || 'Keep both fists by your cheekbones for 2 seconds to calibrate AI scoring.'}
                      </div>
                      <div style={{ height: '6px', backgroundColor: '#362814', borderRadius: '3px', overflow: 'hidden', marginBottom: '8px' }}>
                        <div style={{ height: '100%', width: `${calibProgress}%`, backgroundColor: '#34c759', transition: 'width 120ms linear' }} />
                      </div>
                      <button
                        type="button"
                        onClick={() => enterDrillingPhase(null)}
                        data-testid="camera-start-now-btn"
                        style={{
                          minHeight: '34px',
                          padding: '4px 10px',
                          borderRadius: '8px',
                          border: '1px solid #5a4318',
                          backgroundColor: '#332512',
                          color: '#ffd166',
                          fontSize: '11px',
                          fontWeight: 800,
                          cursor: 'pointer',
                        }}
                      >
                        Start Drilling Now &rarr;
                      </button>
                    </div>
                  )}

                  {cameraStep === 'drilling' && (
                    <div
                      data-testid="camera-live-drill-cue"
                      style={{
                        backgroundColor: '#161b26',
                        border: '1px solid #2e4268',
                        borderRadius: '10px',
                        padding: '10px 12px',
                        marginBottom: '10px',
                      }}
                    >
                      <div style={{ fontSize: '10px', fontWeight: 800, color: '#5e9eff', letterSpacing: '0.05em', marginBottom: '2px' }}>
                        {liveDrillCue.badge}
                      </div>
                      <div style={{ fontSize: '15px', fontWeight: 900, color: '#fff', marginBottom: '2px' }}>
                        {liveDrillCue.headline}
                      </div>
                      <div style={{ fontSize: '12px', color: '#cbd5e1' }}>
                        {liveDrillCue.detail}
                      </div>
                    </div>
                  )}

                  <div
                    style={{
                      position: 'relative',
                      width: '100%',
                      aspectRatio: '4/3',
                      backgroundColor: '#050508',
                      borderRadius: '12px',
                      overflow: 'hidden',
                      border: `1px solid ${cameraStep === 'drilling' && !trackingLost ? '#1e4a2b' : '#262634'}`,
                      marginBottom: '10px',
                    }}
                  >
                    <video
                      ref={videoRef}
                      playsInline
                      muted
                      style={{
                        display: cameraActive ? 'block' : 'none',
                        width: '100%',
                        height: '100%',
                        objectFit: 'cover',
                        transform: 'scaleX(-1)',
                      }}
                    />
                    <canvas
                      ref={canvasRef}
                      style={{
                        position: 'absolute',
                        inset: 0,
                        width: '100%',
                        height: '100%',
                        pointerEvents: 'none',
                        transform: 'scaleX(-1)',
                      }}
                    />
                    {cameraLoading && (
                      <div
                        style={{
                          position: 'absolute',
                          inset: 0,
                          backgroundColor: 'rgba(5,5,8,0.85)',
                          display: 'flex',
                          flexDirection: 'column',
                          alignItems: 'center',
                          justifyContent: 'center',
                          padding: '16px',
                          textAlign: 'center',
                        }}
                      >
                        <div style={{ fontSize: '14px', fontWeight: 800, color: '#fff' }}>
                          {cameraStage || 'Starting on-device AI camera...'}
                        </div>
                        <div style={{ fontSize: '11px', color: '#8e8e93', marginTop: '4px' }}>
                          Video never leaves your device.
                        </div>
                      </div>
                    )}
                    {cameraActive && liveLighting && (
                      <LightingGuidanceOverlay
                        assessment={liveLighting}
                        paused={lightingPaused || (!liveLighting.allowScoring && cameraStep !== 'drilling')}
                      />
                    )}
                    {!cameraActive && !cameraLoading && (
                      <div
                        style={{
                          position: 'absolute',
                          inset: 0,
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          color: '#8e8e93',
                          fontSize: '12px',
                          padding: '16px',
                          textAlign: 'center',
                        }}
                      >
                        Camera paused — round timer continues.
                      </div>
                    )}
                  </div>

                  {cameraError && (
                    <div
                      style={{
                        backgroundColor: '#2b1414',
                        border: '1px solid #632222',
                        borderRadius: '10px',
                        padding: '10px',
                        marginBottom: '10px',
                      }}
                    >
                      <div style={{ display: 'flex', alignItems: 'flex-start', gap: '8px', marginBottom: '8px' }}>
                        <AlertTriangle size={16} color="#ff453a" style={{ flexShrink: 0, marginTop: '2px' }} />
                        <div style={{ fontSize: '12px', color: '#ffbbb8' }}>{cameraError}</div>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          setCameraError(null);
                          void startCameraPipeline();
                        }}
                        style={{
                          minHeight: '34px',
                          padding: '4px 10px',
                          borderRadius: '8px',
                          border: '1px solid #7f2d2d',
                          backgroundColor: '#3a1a1a',
                          color: '#fff',
                          fontSize: '11px',
                          fontWeight: 800,
                          cursor: 'pointer',
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: '5px',
                        }}
                      >
                        <RefreshCw size={12} /> Retry Camera
                      </button>
                    </div>
                  )}

                  {/* Personalized Live Analysis Readout */}
                  <div
                    data-testid="workout-personal-analysis"
                    style={{
                      backgroundColor: '#101a14',
                      border: '1px solid #1e422b',
                      borderRadius: '10px',
                      padding: '8px 12px',
                      marginBottom: '10px',
                      fontSize: '12px',
                      fontWeight: 800,
                      color: '#a7f3d0',
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      gap: '8px',
                    }}
                  >
                    <span>
                      {snapshot
                        ? formatPersonalScoreLine(displayName, snapshot.score)
                        : `${displayName}, raise your hands into guard to track your score.`}
                    </span>
                    <span style={{ color: '#fff', whiteSpace: 'nowrap' }}>
                      {snapshot ? `${snapshot.jabs}J · ${snapshot.crosses}C` : '0 punches'}
                    </span>
                  </div>

                  {/* Live Score HUD */}
                  <div
                    data-testid="workout-camera-score"
                    style={{
                      backgroundColor: '#0e0e14',
                      border: '1px solid #262634',
                      borderRadius: '12px',
                      padding: '10px 12px',
                      display: 'flex',
                      gap: '12px',
                      alignItems: 'center',
                    }}
                  >
                    <div style={{ textAlign: 'center', minWidth: '64px' }}>
                      <div style={{ fontSize: '36px', fontWeight: 900, lineHeight: 1, color: '#fff' }}>
                        {snapshot && snapshot.score !== null ? snapshot.score : '—'}
                      </div>
                      <div style={{ fontSize: '10px', fontWeight: 800, color: '#ff9500', marginTop: '2px' }}>
                        FORM SCORE
                      </div>
                      <div style={{ fontSize: '10px', fontWeight: 700, color: '#a1a1aa', marginTop: '2px' }}>
                        {punchCount} punches
                      </div>
                    </div>
                    <div style={{ flex: 1 }}>
                      <FormBars
                        compact
                        guard={snapshot ? snapshot.guard : null}
                        stance={snapshot ? snapshot.stance : null}
                        jab={snapshot ? snapshot.jab : null}
                        cross={snapshot ? snapshot.cross : null}
                      />
                    </div>
                  </div>
                </div>
              ) : (
                <>
                  {currentSegment.demo.type === 'coach_clip' && (() => {
                    const clip = getCoachMoveClip(currentSegment.demo.moveId);
                    if (!clip) return null;
                    return (
                      <div data-testid="active-coach-clip-demo">
                        <CoachMovePlayer
                          moves={[clip]}
                          activeIndex={0}
                          onChangeIndex={() => undefined}
                          coachLabel={LIMITLESS_BOXING_MOVESET.coachName}
                          compact
                        />
                        {!currentSegment.supportsCamera && (
                          <div
                            data-testid="active-practice-round-notice"
                            style={{
                              backgroundColor: '#131317',
                              border: '1px solid #262634',
                              borderRadius: '12px',
                              padding: '10px 12px',
                              marginTop: '10px',
                              fontSize: '12px',
                              fontWeight: 800,
                              color: '#93c5fd',
                            }}
                          >
                            {programsCopy.practiceRoundNotice}
                          </div>
                        )}
                        <div
                          style={{
                            backgroundColor: '#131317',
                            border: '1px solid #262634',
                            borderRadius: '12px',
                            padding: '12px 14px',
                            marginTop: '10px',
                          }}
                        >
                          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '4px', gap: '8px' }}>
                            <span style={{ fontSize: '11px', fontWeight: 800, color: '#ff9500', letterSpacing: '0.05em' }}>
                              ROUND INSTRUCTIONS
                            </span>
                            {currentSegment.supportsCamera && !aiCameraLocked && (
                              <button
                                type="button"
                                onClick={() => {
                                  setCameraError(null);
                                  setUseCameraForRounds(true);
                                }}
                                data-testid="active-camera-toggle"
                                style={{
                                  minHeight: '32px',
                                  padding: '3px 10px',
                                  borderRadius: '8px',
                                  border: '1px solid #323244',
                                  backgroundColor: '#1b1b26',
                                  color: '#e4e4e7',
                                  fontSize: '11px',
                                  fontWeight: 700,
                                  display: 'flex',
                                  alignItems: 'center',
                                  gap: '5px',
                                  cursor: 'pointer',
                                }}
                              >
                                <CameraOff size={13} />
                                Turn AI Camera On
                              </button>
                            )}
                          </div>
                          <p style={{ margin: 0, fontSize: '13px', color: '#d1d1d6', lineHeight: 1.45 }}>
                            {currentSegment.instructions}
                          </p>
                        </div>
                      </div>
                    );
                  })()}

                  {currentSegment.demo.type === 'frames' && (
                    <div data-testid="mandatory-round-drill-demo">
                      <DrillDemo
                        drillId={currentSegment.demo.drillId}
                        title={`Drill Demo: ${currentSegment.name}`}
                        frames={currentSegment.demo.frames}
                        intervalMs={2400}
                        language={language}
                        gearMode={gearMode}
                        stance={stance}
                      />
                      <div
                        style={{
                          backgroundColor: '#131317',
                          border: '1px solid #262634',
                          borderRadius: '12px',
                          padding: '12px 14px',
                          marginTop: '-10px',
                        }}
                      >
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '4px', gap: '8px' }}>
                          <span style={{ fontSize: '11px', fontWeight: 800, color: '#ff9500', letterSpacing: '0.05em' }}>
                            ROUND INSTRUCTIONS
                          </span>
                          {currentSegment.supportsCamera && !aiCameraLocked && (
                            <button
                              type="button"
                              onClick={() => {
                                setCameraError(null);
                                setUseCameraForRounds(true);
                              }}
                              data-testid="active-camera-toggle"
                              style={{
                                minHeight: '32px',
                                padding: '3px 10px',
                                borderRadius: '8px',
                                border: '1px solid #323244',
                                backgroundColor: '#1b1b26',
                                color: '#e4e4e7',
                                fontSize: '11px',
                                fontWeight: 700,
                                display: 'flex',
                                alignItems: 'center',
                                gap: '5px',
                                cursor: 'pointer',
                              }}
                            >
                              <CameraOff size={13} />
                              Turn AI Camera On
                            </button>
                          )}
                        </div>
                        <p style={{ margin: 0, fontSize: '13px', color: '#d1d1d6', lineHeight: 1.45 }}>
                          {currentSegment.instructions}
                        </p>
                      </div>
                    </div>
                  )}

                  {currentSegment.supportsCamera && aiCameraLocked && (
                    <div
                      data-testid="workout-score-pro-screen"
                      style={{
                        backgroundColor: '#1f1314',
                        border: '1px solid #632222',
                        borderRadius: '12px',
                        padding: '10px 12px',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        gap: '10px',
                      }}
                    >
                      <div style={{ fontSize: '12px', color: '#ffb3b0', lineHeight: 1.4 }}>
                        <strong style={{ color: '#fff' }}>Live AI Camera requires a subscription.</strong> Drill demo &amp; timer stay free.
                      </div>
                      {onOpenPlans && (
                        <button
                          type="button"
                          onClick={onOpenPlans}
                          data-testid="active-camera-pro-pill"
                          style={{
                            minHeight: '36px',
                            padding: '6px 10px',
                            borderRadius: '8px',
                            border: 'none',
                            backgroundColor: '#ff3b30',
                            color: '#fff',
                            fontSize: '11px',
                            fontWeight: 800,
                            cursor: 'pointer',
                            whiteSpace: 'nowrap',
                            flexShrink: 0,
                          }}
                        >
                          Subscribe
                        </button>
                      )}
                    </div>
                  )}
                </>
              )}
            </div>
          )}

          {/* Active Segment Controls: Pause/Resume, Stop Workout, Finish/Next, Restart Segment, Reset Segment */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
            <div style={{ display: 'flex', gap: '8px' }}>
              <button
                type="button"
                onClick={() => {
                  setPausedForBreak(false);
                  setIsPaused((p) => !p);
                }}
                data-testid="workout-pause-btn"
                className="touch-target"
                style={{
                  flex: 1,
                  minHeight: '50px',
                  borderRadius: '12px',
                  border: '1px solid #323242',
                  backgroundColor: '#1a1a24',
                  color: '#fff',
                  fontSize: '14px',
                  fontWeight: 800,
                  cursor: 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: '6px',
                }}
              >
                {isPaused ? <Play size={16} fill="#fff" /> : <Pause size={16} />}
                {isPaused ? 'Resume' : 'Pause'}
              </button>

              <button
                type="button"
                onClick={handleRequestStopSession}
                data-testid="workout-stop-btn"
                className="touch-target"
                style={{
                  minHeight: '50px',
                  padding: '0 14px',
                  borderRadius: '12px',
                  border: '1px solid #523030',
                  backgroundColor: '#221414',
                  color: '#ff9995',
                  fontSize: '14px',
                  fontWeight: 800,
                  cursor: 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: '6px',
                }}
              >
                <Square size={14} fill="#ff9995" />
                Stop Workout
              </button>

              <button
                type="button"
                onClick={handleSkipCurrent}
                data-testid="workout-next-btn"
                className="touch-target"
                style={{
                  flex: 1.15,
                  minHeight: '50px',
                  borderRadius: '12px',
                  border: '1px solid #ff3b30',
                  backgroundColor: '#ff3b30',
                  color: '#fff',
                  fontSize: '14px',
                  fontWeight: 900,
                  cursor: 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: '6px',
                }}
              >
                {nextSegment
                  ? currentSegment.kind === 'round'
                    ? 'Finish Round'
                    : 'Next Segment'
                  : isDay1Workout
                    ? 'Finish Day 1'
                    : 'Finish Session'}
                <SkipForward size={16} />
              </button>
            </div>

            <div style={{ display: 'flex', gap: '8px' }}>
              <button
                type="button"
                onClick={handleRestartSegment}
                data-testid="workout-restart-segment-btn"
                style={{
                  flex: 1,
                  minHeight: '42px',
                  borderRadius: '10px',
                  border: '1px solid #2b2b3a',
                  backgroundColor: '#13131c',
                  color: '#e4e4e7',
                  fontSize: '12px',
                  fontWeight: 800,
                  cursor: 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: '6px',
                }}
              >
                <RefreshCw size={13} />
                Restart Segment
              </button>
              <button
                type="button"
                onClick={handleResetSegment}
                data-testid="workout-reset-segment-btn"
                style={{
                  flex: 1,
                  minHeight: '42px',
                  borderRadius: '10px',
                  border: '1px solid #2b2b3a',
                  backgroundColor: '#13131c',
                  color: '#a1a1aa',
                  fontSize: '12px',
                  fontWeight: 800,
                  cursor: 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: '6px',
                }}
              >
                <RotateCcw size={13} />
                Reset Segment
              </button>
            </div>
          </div>
        </div>
      )}

      {/* PHASE 4: WORKOUT COMPLETE */}
      {phase === 'complete' && (
        <div
          data-testid="workout-complete"
          style={{
            background: 'linear-gradient(145deg, #152218 0%, #111116 100%)',
            border: '1px solid #264d32',
            borderRadius: '16px',
            padding: '24px 18px',
            textAlign: 'center',
          }}
        >
          <div
            style={{
              width: '64px',
              height: '64px',
              borderRadius: '50%',
              backgroundColor: '#163320',
              border: '2px solid #34c759',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              margin: '0 auto 14px auto',
            }}
          >
            <Trophy size={32} color="#34c759" />
          </div>

          <h3 style={{ fontSize: '28px', fontWeight: 900, margin: '0 0 6px 0', color: '#fff' }}>
            Great work, {displayName}!
          </h3>
          <p style={{ fontSize: '14px', color: '#a1a1aa', margin: '0 0 18px 0' }}>
            {isDay1Workout
              ? `You completed Day 1 (${formatRoundTimer(TOTAL_DURATION_SEC)} total).`
              : `You completed ${workoutPlan.title} (${formatRoundTimer(TOTAL_DURATION_SEC)} total).`}
          </p>

          <div
            style={{
              display: 'flex',
              justifyContent: 'center',
              gap: '12px',
              marginBottom: '18px',
              flexWrap: 'wrap',
            }}
          >
            <div
              style={{
                backgroundColor: '#121218',
                border: '1px solid #252532',
                borderRadius: '10px',
                padding: '10px 16px',
              }}
            >
              <div style={{ fontSize: '11px', color: '#8e8e93', fontWeight: 700 }}>SEGMENTS</div>
              <div style={{ fontSize: '20px', fontWeight: 900, color: '#34c759', display: 'flex', alignItems: 'center', gap: '4px', justifyContent: 'center' }}>
                <CheckCircle2 size={18} /> {SEGMENTS.length}/{SEGMENTS.length}
              </div>
            </div>
            <div
              style={{
                backgroundColor: '#121218',
                border: '1px solid #252532',
                borderRadius: '10px',
                padding: '10px 16px',
              }}
            >
              <div style={{ fontSize: '11px', color: '#8e8e93', fontWeight: 700 }}>DURATION</div>
              <div style={{ fontSize: '20px', fontWeight: 900, color: '#fff' }}>
                {formatRoundTimer(TOTAL_DURATION_SEC)}
              </div>
            </div>
          </div>

          {roundScores.length > 0 && (
            <div
              style={{
                backgroundColor: '#111118',
                border: '1px solid #242432',
                borderRadius: '12px',
                padding: '12px',
                marginBottom: '18px',
                textAlign: 'left',
              }}
            >
              <div style={{ fontSize: '11px', fontWeight: 800, color: '#ff9500', marginBottom: '8px' }}>
                {displayName.toUpperCase()}&apos;S CAMERA ROUND SCORES
              </div>
              {roundScores.map((rs, idx) => (
                <div
                  key={`${rs.segmentName}-${idx}`}
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    padding: '6px 0',
                    borderTop: idx > 0 ? '1px solid #1f1f2a' : 'none',
                    fontSize: '13px',
                  }}
                >
                  <span style={{ color: '#e4e4e7', fontWeight: 700 }}>{rs.segmentName}</span>
                  <span style={{ color: '#34c759', fontWeight: 800 }}>
                    {rs.score}% &bull; {rs.punches} punches
                  </span>
                </div>
              ))}
            </div>
          )}

          <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
            <button
              type="button"
              onClick={handleStartDay1}
              data-testid="workout-restart-btn"
              className="touch-target"
              style={{
                width: '100%',
                minHeight: '50px',
                backgroundColor: '#ff3b30',
                color: '#fff',
                border: 'none',
                borderRadius: '12px',
                fontSize: '16px',
                fontWeight: 900,
                cursor: 'pointer',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: '8px',
              }}
            >
              <RotateCcw size={18} />
              {isDay1Workout ? 'Repeat Day 1' : 'Repeat Session'}
            </button>
            {onBackHome && (
              <button
                type="button"
                onClick={onBackHome}
                data-testid="workout-back-home-btn"
                style={{
                  width: '100%',
                  minHeight: '46px',
                  backgroundColor: '#1a1a24',
                  color: '#e4e4e7',
                  border: '1px solid #2e2e3c',
                  borderRadius: '12px',
                  fontSize: '14px',
                  fontWeight: 700,
                  cursor: 'pointer',
                }}
              >
                Back to Home
              </button>
            )}
          </div>
        </div>
      )}

      <SkipReasonSheet
        open={showSkipSheet}
        language={language}
        onSelectReason={handleSelectSkipReason}
        onKeepGoing={handleKeepGoingFromSkipSheet}
      />

      <PainSafetyModal
        open={showPainSafety}
        language={language}
        onExit={handleExitAfterPainSafety}
      />

      {/* Accessible Stop Workout Confirmation Dialog (timer is paused immediately upon opening) */}
      {showStopConfirm && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="stop-workout-title"
          data-testid="stop-workout-dialog"
          style={{
            position: 'fixed',
            inset: 0,
            backgroundColor: 'rgba(6, 6, 10, 0.86)',
            zIndex: 100,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: '20px',
          }}
        >
          <div
            style={{
              width: '100%',
              maxWidth: '360px',
              backgroundColor: '#14141d',
              border: '1px solid #3d2426',
              borderRadius: '18px',
              padding: '20px 18px',
              textAlign: 'center',
            }}
          >
            <div
              style={{
                width: '48px',
                height: '48px',
                borderRadius: '50%',
                backgroundColor: '#2b1414',
                border: '1px solid #632222',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                margin: '0 auto 12px auto',
              }}
            >
              <Square size={20} color="#ff453a" fill="#ff453a" />
            </div>
            <h3 id="stop-workout-title" style={{ margin: '0 0 8px 0', fontSize: '20px', fontWeight: 900, color: '#fff' }}>
              Stop Workout?
            </h3>
            <p style={{ margin: '0 0 18px 0', fontSize: '13px', color: '#a1a1aa', lineHeight: 1.5 }}>
              {phase === 'active'
                ? 'Your timer is paused. You can exit now without completing the remaining exercises, or resume where you left off.'
                : 'Exit this workout session and return to Home? You can restart anytime.'}
            </p>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
              <button
                type="button"
                onClick={handleConfirmStopSession}
                data-testid="confirm-stop-workout-btn"
                className="touch-target"
                style={{
                  width: '100%',
                  minHeight: '46px',
                  borderRadius: '12px',
                  border: 'none',
                  backgroundColor: '#ff3b30',
                  color: '#fff',
                  fontSize: '14px',
                  fontWeight: 900,
                  cursor: 'pointer',
                }}
              >
                Yes, Stop &amp; Exit Workout
              </button>
              <button
                type="button"
                onClick={handleResumeAfterStopDialog}
                data-testid="cancel-stop-workout-btn"
                className="touch-target"
                style={{
                  width: '100%',
                  minHeight: '44px',
                  borderRadius: '12px',
                  border: '1px solid #323244',
                  backgroundColor: '#1b1b26',
                  color: '#fff',
                  fontSize: '14px',
                  fontWeight: 800,
                  cursor: 'pointer',
                }}
              >
                Resume Workout
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
