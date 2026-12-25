import React, { useEffect, useRef, useState } from 'react';
import {
  Camera,
  Volume2,
  AlertTriangle,
  ArrowRight,
  Play,
  RefreshCw,
  Circle,
  Download,
  Crown,
  Lock,
  ShieldCheck,
  Flame,
} from 'lucide-react';
import { MistakeType, RoundEvent, RoundReview } from '../types';
import { AI_FEATURE_NAMES } from '../lib/i18n';
import { RoundController } from '../live/roundController';
import { evaluateRoundPass } from '../live/passCriteria';
import { dataService } from '../data';
import {
  detectGuardDrop,
  detectElbowFlare,
  detectStanceWidth,
  detectNoHipTurn,
  detectChinUp,
  GuardReturnTracker,
  getFaultJointIndices,
  PunchTracker,
} from '../live/detectors';
import { LandmarkList, POSE_INDEX } from '../live/types';
import { PoseTracker } from '../live/poseTracker';
import { FaultGate } from '../live/faultGate';
import { toCanvasPoint } from '../live/overlay';
import { Calibrator, FixCoach, FixKey, FormEngine, FormSnapshot } from '../live/formScore';
import { REFERENCE_LABEL, Stance, loadStance, saveStance } from '../live/reference';
import { CameraAngle } from '../live/referenceLibrary';
import {
  CameraReadinessChecker,
  CameraReadinessReport,
  LightingAssessment,
  LightingGuard,
  LightingSampler,
  assessLighting,
} from '../live/cameraReadiness';
import { JabAssessment, LiveJabDetector } from '../live/jabAnalyzer';
import {
  AttemptProgressSummary,
  getAttemptProgressSummary,
  recordTechniqueAttempt,
} from '../live/attemptHistory';
import {
  AdaptiveLandmarkSmoother,
  PerformanceMetricsSnapshot,
  PosePerformanceMonitor,
} from '../live/performanceMonitor';
import {
  PersonPresenceTracker,
  FpsMonitor,
  LandmarkRecorder,
  openSubscriptionGuardedCameraStream,
  classifyCameraError,
  isLandmarkVisible,
} from '../live/tracking';
import { ScreenWakeLock } from '../live/wakeLock';
import { PILOT_MODE } from '../config/pilot';
import { formatRoundTimer, playWarningBeep, playRoundBell } from '../live/audio';
import { Language, UI_COPY, speechForFix, speechLocale } from '../lib/i18n';
import {
  VoiceCoach,
  VoiceMode,
  audioQueue,
  loadVoiceCoach,
  loadVoiceMode,
  saveVoiceCoach,
  saveVoiceMode,
  voiceFileForCue,
  voiceFileForFix,
} from '../lib/audioQueue';
import { FormBars } from '../components/FormBars';
import { CameraReadinessPanel } from '../components/CameraReadinessPanel';
import { LightingGuidanceOverlay } from '../components/LightingGuidanceOverlay';
import { JabScorePanel } from '../components/JabScorePanel';
import { VoiceCoachSetting } from '../components/VoiceCoachSetting';
import { HealthDisclaimer } from '../components/HealthDisclaimer';
import { MAX_MONTHLY_AI_REVIEWS, PlanStatus } from '../lib/plan';
import {
  FIRST_PROGRAM_ID,
  SUBSCRIBE_TO_CONTINUE_MESSAGE,
  getAiLockMessage,
  assertAiCameraAccess,
  canUseLiveTrackingForSession,
  getFeatureFlags,
} from '../lib/featureAccess';
import {
  DEFAULT_USER_NAME,
  formatPersonalScoreLine,
  sanitizeUserName,
} from '../lib/userProfile';

interface LiveCoachScreenProps {
  language?: Language;
  voiceCoach?: VoiceCoach;
  onChangeVoiceCoach?: (voice: VoiceCoach) => void;
  planStatus: PlanStatus;
  /** Keep Session 1 AI Box & live tracking working after free trial ends (default true). */
  allowFreeSession1?: boolean;
  aiReviewsRemaining?: number;
  userName?: string;
  healthAccepted?: boolean;
  onAcceptHealth?: () => void;
  onFinishRound: (review: RoundReview, startedAt?: string) => void;
  onOpenPlans?: () => void;
  onBackHome?: () => void;
}

type LivePhase = 'idle' | 'framing' | 'calibrating' | 'running';
type LiveSessionMode = 'jab_lab' | 'free_round';

const CAMERA_ROUND_SEC = 180; // 3-minute boxing round

const FAULT_LABEL_FOR_FIX: Record<FixKey, string> = {
  hands: 'GUARD DROP',
  elbows: 'ELBOW FLARE',
  chin: 'CHIN UP',
  stance: 'STANCE WIDTH',
  jab_reach: 'SHORT JAB',
  jab_guard: 'GUARD DROP ON JAB',
  jab_elbow: 'ELBOW FLARE ON JAB',
  cross_reach: 'SHORT CROSS',
  cross_hip: 'NO HIP TURN',
  cross_guard: 'GUARD DROP ON CROSS',
  guard_return: 'SLOW GUARD RETURN',
};

const isDebugEnabled = (): boolean => {
  if (typeof window === 'undefined') return false;
  return new URLSearchParams(window.location.search).get('debug') === '1';
};

export const LiveCoachScreen: React.FC<LiveCoachScreenProps> = ({
  language = 'en',
  voiceCoach,
  onChangeVoiceCoach,
  planStatus,
  allowFreeSession1 = true,
  aiReviewsRemaining = MAX_MONTHLY_AI_REVIEWS,
  userName = DEFAULT_USER_NAME,
  healthAccepted,
  onAcceptHealth,
  onFinishRound,
  onOpenPlans,
  onBackHome,
}) => {
  const displayName = sanitizeUserName(userName);
  const [healthWarning, setHealthWarning] = useState(false);
  const needsHealthCheck = healthAccepted === false;
  const features = getFeatureFlags(planStatus);
  const fullBoxAccess = features.boxDirectTrainingEnabled && features.aiCameraEnabled;
  const session1FreeAccess =
    allowFreeSession1 && canUseLiveTrackingForSession(planStatus, FIRST_PROGRAM_ID, 1);
  const accessAllowed = fullBoxAccess || session1FreeAccess;
  const effectiveCameraPlanStatus: PlanStatus =
    !fullBoxAccess && session1FreeAccess
      ? {
          ...planStatus,
          daysLeft: Math.max(1, planStatus.daysLeft),
          subscriptionStatus: 'trial',
          aiTrackingUnlocked: true,
          isDay31Locked: false,
        }
      : planStatus;

  const [localVoiceCoach, setLocalVoiceCoach] = useState<VoiceCoach>(() => voiceCoach ?? loadVoiceCoach());
  const activeVoiceCoach: VoiceCoach = voiceCoach ?? localVoiceCoach;
  const handleVoiceCoachChange = (next: VoiceCoach) => {
    setLocalVoiceCoach(next);
    saveVoiceCoach(next);
    audioQueue.setVoice(next);
    onChangeVoiceCoach?.(next);
  };
  const voiceCoachRef = useRef<VoiceCoach>(activeVoiceCoach);
  voiceCoachRef.current = activeVoiceCoach;

  const langRef = useRef<Language>(language);
  langRef.current = language;
  const planStatusRef = useRef<PlanStatus>(effectiveCameraPlanStatus);
  planStatusRef.current = effectiveCameraPlanStatus;

  const debugMode = isDebugEnabled();
  const [sessionMode, setSessionMode] = useState<LiveSessionMode>('jab_lab');
  const [cameraAngle, setCameraAngle] = useState<CameraAngle>('45-degree');
  const [cameraActive, setCameraActive] = useState(false);
  const [facingMode, setFacingMode] = useState<'user' | 'environment'>('user');
  const [stance, setStance] = useState<Stance>(() => loadStance());
  const [seatedMode, setSeatedMode] = useState<boolean>(false);
  const seatedModeRef = useRef<boolean>(seatedMode);
  seatedModeRef.current = seatedMode;
  const [voiceMode, setVoiceMode] = useState<VoiceMode>(() => loadVoiceMode());
  const roundControllerRef = useRef<RoundController>(new RoundController({ seatedMode: false }));
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [cameraPermissionDenied, setCameraPermissionDenied] = useState(false);
  const [timeLeft, setTimeLeft] = useState(CAMERA_ROUND_SEC);
  const [isRunning, setIsRunning] = useState(false);
  const [punchCount, setPunchCount] = useState(0);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [audioCue, setAudioCue] = useState<string>('Ready');
  const [faultFlash, setFaultFlash] = useState<{ label: string; cue: string } | null>(null);
  const [isStarting, setIsStarting] = useState(false);
  const [loadStage, setLoadStage] = useState<string>('');
  const [loadProgress, setLoadProgress] = useState<number>(0);
  const [personPaused, setPersonPaused] = useState(false);
  const [lightingPaused, setLightingPaused] = useState(false);
  const [liveLighting, setLiveLighting] = useState<LightingAssessment | null>(null);
  const [phase, setPhase] = useState<LivePhase>('idle');
  const [readiness, setReadiness] = useState<CameraReadinessReport | null>(null);
  const [jabAssessment, setJabAssessment] = useState<JabAssessment | null>(null);
  const [jabProgress, setJabProgress] = useState<AttemptProgressSummary>(() => getAttemptProgressSummary('jab'));
  const [liveJabPhaseLabel, setLiveJabPhaseLabel] = useState<string>('Hold Guard');
  const [calibProgress, setCalibProgress] = useState(0);
  const [calibMsg, setCalibMsg] = useState<string | null>(null);
  const [snapshot, setSnapshot] = useState<FormSnapshot | null>(null);
  const [fps, setFps] = useState(0);
  const [perfSnap, setPerfSnap] = useState<PerformanceMetricsSnapshot | null>(null);
  const [resLabel, setResLabel] = useState('');
  const [isRecordingTest, setIsRecordingTest] = useState(false);
  const [recordedCount, setRecordedCount] = useState(0);
  const [recordCaseName, setRecordCaseName] = useState('sitting-still');

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const flashTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const eventsRef = useRef<RoundEvent[]>([]);
  const punchTrackerRef = useRef<PunchTracker>(new PunchTracker());
  const guardReturnRef = useRef<GuardReturnTracker>(new GuardReturnTracker());
  const stanceRef = useRef<Stance>(stance);
  const sessionModeRef = useRef<LiveSessionMode>(sessionMode);
  sessionModeRef.current = sessionMode;
  const cameraAngleRef = useRef<CameraAngle>(cameraAngle);
  cameraAngleRef.current = cameraAngle;
  const poseTrackerRef = useRef<PoseTracker>(new PoseTracker());
  const adaptiveSmootherRef = useRef<AdaptiveLandmarkSmoother>(new AdaptiveLandmarkSmoother());
  const perfMonitorRef = useRef<PosePerformanceMonitor>(new PosePerformanceMonitor());
  const readinessCheckerRef = useRef<CameraReadinessChecker>(new CameraReadinessChecker());
  const lightingSamplerRef = useRef<LightingSampler>(new LightingSampler());
  const lightingGuardRef = useRef<LightingGuard>(new LightingGuard(2, 2));
  const lightingPausedRef = useRef(false);
  const lastLightingSpeechMsRef = useRef(-Infinity);
  const jabDetectorRef = useRef<LiveJabDetector>(
    new LiveJabDetector({ stance: stanceRef.current, cameraAngle: cameraAngleRef.current }),
  );
  const jabConfidencesRef = useRef<number[]>([]);
  const presenceRef = useRef<PersonPresenceTracker>(new PersonPresenceTracker(1000));
  const fpsMonitorRef = useRef<FpsMonitor>(new FpsMonitor(0, 15, 2000));
  const recorderRef = useRef<LandmarkRecorder>(new LandmarkRecorder());
  const wakeLockRef = useRef<ScreenWakeLock>(new ScreenWakeLock());
  const rafRef = useRef<number | null>(null);
  const roundStartedAtIsoRef = useRef<string | null>(null);
  const elapsedRef = useRef(0);
  const finishingRef = useRef(false);
  const personPausedRef = useRef(false);
  const gateRef = useRef<FaultGate>(new FaultGate(1, 0));
  const engineRef = useRef<FormEngine | null>(null);
  const coachRef = useRef<FixCoach>(new FixCoach());
  const lastHudMsRef = useRef(0);
  const lastReadinessUiMsRef = useRef(-Infinity);
  const lastFramingSpeechMsRef = useRef(-Infinity);
  const lastScoredJabMsRef = useRef(-Infinity);
  const lastUnscoredJabMsRef = useRef(-Infinity);
  const framingOkSinceRef = useRef<number | null>(null);
  const phaseRef = useRef<LivePhase>('idle');
  const roundStartMsRef = useRef(0);

  const speakCue = (text: string, file?: string) => {
    setAudioCue(text);
    audioQueue.playNow({
      file,
      text,
      locale: speechLocale(langRef.current),
      rate: 1.1,
      voice: voiceCoachRef.current,
    });
  };

  const triggerFaultFlash = (label: string, cue: string) => {
    setFaultFlash({ label, cue });
    if (flashTimerRef.current) clearTimeout(flashTimerRef.current);
    flashTimerRef.current = setTimeout(() => setFaultFlash(null), 2200);
  };

  const drawSkeleton = (
    landmarks: LandmarkList,
    redJoints: Set<number>,
    videoDims?: { width: number; height: number },
  ) => {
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
      [POSE_INDEX.LEFT_HIP, POSE_INDEX.LEFT_KNEE],
      [POSE_INDEX.LEFT_KNEE, POSE_INDEX.LEFT_ANKLE],
      [POSE_INDEX.RIGHT_HIP, POSE_INDEX.RIGHT_KNEE],
      [POSE_INDEX.RIGHT_KNEE, POSE_INDEX.RIGHT_ANKLE],
    ];

    const pt = (lm: { x: number; y: number }) =>
      videoDims ? toCanvasPoint(lm, videoDims, canvas) : { x: lm.x * canvas.width, y: lm.y * canvas.height };

    ctx.lineCap = 'round';

    for (const [i, j] of connections) {
      const p1 = landmarks[i];
      const p2 = landmarks[j];
      if (isLandmarkVisible(p1) && isLandmarkVisible(p2)) {
        const isFaultBone = redJoints.has(i) || redJoints.has(j);
        ctx.lineWidth = isFaultBone ? 5 : 4;
        ctx.strokeStyle = isFaultBone ? '#ff3b30' : '#34c759';
        const a = pt(p1);
        const b = pt(p2);
        ctx.beginPath();
        ctx.moveTo(a.x, a.y);
        ctx.lineTo(b.x, b.y);
        ctx.stroke();
      }
    }

    landmarks.forEach((lm, idx) => {
      if (!isLandmarkVisible(lm)) return;
      const c = pt(lm);
      const isRed = redJoints.has(idx);
      ctx.beginPath();
      ctx.arc(c.x, c.y, isRed ? 9 : 5, 0, Math.PI * 2);
      ctx.fillStyle = isRed ? '#ff3b30' : '#ffffff';
      ctx.fill();
      if (isRed) {
        ctx.lineWidth = 2;
        ctx.strokeStyle = '#ffffff';
        ctx.stroke();
      }
    });
  };

  const stopCamera = () => {
    if (videoRef.current && videoRef.current.srcObject) {
      const stream = videoRef.current.srcObject as MediaStream;
      stream.getTracks().forEach((track) => track.stop());
      videoRef.current.srcObject = null;
    }
    setCameraActive(false);
  };

  const stopLoops = () => {
    if (timerRef.current) clearInterval(timerRef.current);
    timerRef.current = null;
    if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
    rafRef.current = null;
    if (flashTimerRef.current) clearTimeout(flashTimerRef.current);
    flashTimerRef.current = null;
  };

  const startCamera = async (mode: 'user' | 'environment' = facingMode): Promise<boolean> => {
    setCameraError(null);
    setCameraPermissionDenied(false);
    stopCamera();
    const camStartMs = performance.now();
    try {
      // Subscription-enforced camera access — blocks expired subscriptions even if called directly.
      const stream = await openSubscriptionGuardedCameraStream(planStatusRef.current, mode);
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play();
        perfMonitorRef.current.recordCameraInit(performance.now() - camStartMs);
        const w = videoRef.current.videoWidth || 640;
        const h = videoRef.current.videoHeight || 480;
        fpsMonitorRef.current.setTierForWidth(w);
        setResLabel(`${w}x${h}`);
        setCameraActive(true);
        return true;
      }
      stream.getTracks().forEach((t) => t.stop());
      return false;
    } catch (err) {
      const errName = (err as { name?: string })?.name ?? '';
      if (errName === 'NotAllowedError' || errName === 'PermissionDeniedError' || errName === 'SecurityError') {
        setCameraPermissionDenied(true);
      }
      setCameraError(classifyCameraError(err));
      return false;
    }
  };

  const downgradeCameraResolution = async (width: number, height: number) => {
    const stream = videoRef.current?.srcObject as MediaStream | null;
    const track = stream?.getVideoTracks()[0];
    if (!track?.applyConstraints) return;
    try {
      await track.applyConstraints({ width: { ideal: width }, height: { ideal: height } });
      const settings = track.getSettings?.();
      setResLabel(`${settings?.width ?? width}x${settings?.height ?? height}`);
    } catch {
      // Ignore if device refuses mid-stream constraint changes
    }
  };

  const handleSwitchCamera = async () => {
    if (!accessAllowed) return;
    const next = facingMode === 'user' ? 'environment' : 'user';
    setFacingMode(next);
    if (cameraActive) {
      await startCamera(next);
    }
  };

  useEffect(() => {
    if (canvasRef.current) {
      canvasRef.current.width = 480;
      canvasRef.current.height = 640;
    }
    return () => {
      audioQueue.stop();
      stopCamera();
      stopLoops();
      void wakeLockRef.current.release();
      poseTrackerRef.current.close();
    };
  }, []);

  // Immediately terminate camera and live loops if subscription expires mid-session.
  useEffect(() => {
    if (!accessAllowed) {
      audioQueue.stop();
      stopCamera();
      stopLoops();
      void wakeLockRef.current.release();
      setIsRunning(false);
      setIsStarting(false);
      setPhase('idle');
      phaseRef.current = 'idle';
    }
  }, [accessAllowed]);

  useEffect(() => {
    phaseRef.current = phase;
  }, [phase]);

  const handleToggleStance = (next: Stance) => {
    setStance(next);
    stanceRef.current = next;
    saveStance(next);
    jabDetectorRef.current.setConfig({ stance: next });
  };

  const handleSelectCameraAngle = (next: CameraAngle) => {
    setCameraAngle(next);
    cameraAngleRef.current = next;
    jabDetectorRef.current.setConfig({ cameraAngle: next });
  };

  const handleRetryJab = () => {
    setJabAssessment(null);
    jabDetectorRef.current.reset();
    setLiveJabPhaseLabel('Hold Guard & Throw Jab');
  };

  const handleToggleRecordTest = () => {
    if (!recorderRef.current.isRecording) {
      recorderRef.current.start(performance.now());
      setIsRecordingTest(true);
      setRecordedCount(0);
    } else {
      const frames = recorderRef.current.stop();
      setIsRecordingTest(false);
      setRecordedCount(frames.length);
      if (frames.length > 0) {
        const safeSlug =
          recordCaseName
            .toLowerCase()
            .replace(/[^a-z0-9-]+/g, '-')
            .replace(/^-+|-+$/g, '') || 'session';
        const blob = new Blob([recorderRef.current.toJSON()], { type: 'application/json' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `roundone-landmarks-${safeSlug}-${Date.now()}.json`;
        a.click();
        URL.revokeObjectURL(url);
      }
    }
  };

  // Direct camera framing -> 3s calibration -> 3-minute live boxing round
  const beginCameraFlow = async () => {
    try {
      assertAiCameraAccess(planStatusRef.current);
    } catch (err) {
      setCameraError(classifyCameraError(err));
      setIsRunning(false);
      setPhase('idle');
      phaseRef.current = 'idle';
      return;
    }

    setIsStarting(true);
    setLoadStage('Requesting camera permission...');
    setLoadProgress(10);
    const ok = cameraActive || (await startCamera(facingMode));
    if (ok) {
      try {
        await poseTrackerRef.current.init((stage, pct) => {
          setLoadStage(stage);
          setLoadProgress(pct);
        });
        if (poseTrackerRef.current.loadDurationMs !== null) {
          perfMonitorRef.current.recordModelLoad(poseTrackerRef.current.loadDurationMs);
        }
      } catch (err) {
        console.error('Pose model load error:', err);
        setCameraError('Could not load the on-device pose model. Check your browser support or reload and try again.');
        stopCamera();
        setIsStarting(false);
        setLoadStage('');
        setIsRunning(false);
        setPhase('idle');
        phaseRef.current = 'idle';
        return;
      }
    }
    setIsStarting(false);
    setLoadStage('');
    if (!ok) {
      setIsRunning(false);
      setPhase('idle');
      phaseRef.current = 'idle';
      return;
    }

    void wakeLockRef.current.acquire();
    gateRef.current = new FaultGate(3, 2000);
    coachRef.current = new FixCoach();

    const beginRound = (baseline: ConstructorParameters<typeof FormEngine>[0]) => {
      engineRef.current = new FormEngine(baseline, stanceRef.current, seatedModeRef.current);
      elapsedRef.current = 0;
      roundStartMsRef.current = performance.now();
      setTimeLeft(CAMERA_ROUND_SEC);
      setPhase('running');
      phaseRef.current = 'running';
      setIsRunning(true);
      playRoundBell();
      speakCue(UI_COPY[langRef.current].boxCue, voiceFileForCue('box', langRef.current));

      timerRef.current = setInterval(() => {
        if (personPausedRef.current || lightingPausedRef.current) return;
        elapsedRef.current += 1;
        const remaining = Math.max(0, CAMERA_ROUND_SEC - elapsedRef.current);
        setTimeLeft(remaining);
        if (remaining === 10) {
          playWarningBeep();
          triggerFaultFlash('10 SECONDS LEFT', 'Strong finish!');
        }
        if (remaining <= 0) {
          void finishWorkout();
        }
      }, 1000);
    };

    const calibrator = new Calibrator();
    setPhase('framing');
    phaseRef.current = 'framing';
    setIsRunning(true);
    setCalibMsg(null);
    setCalibProgress(0);
    speakCue('Step inside the outline.', voiceFileForCue('step_inside', langRef.current));

    const loop = () => {
      const video = videoRef.current;
      if (video) {
        const nowMs = performance.now();
        // Adaptive frame-budget scheduler: skips inference cleanly on overloaded mobile CPUs without blocking UI
        if (!perfMonitorRef.current.shouldProcessFrame(nowMs)) {
          rafRef.current = requestAnimationFrame(loop);
          return;
        }

        const rawLandmarks = poseTrackerRef.current.detect(video, nowMs);
        if (rawLandmarks) {
          perfMonitorRef.current.recordInference(nowMs, poseTrackerRef.current.lastLatencyMs);
        } else {
          perfMonitorRef.current.recordSkippedFrame();
        }
        const dims = { width: video.videoWidth || 640, height: video.videoHeight || 480 };

        const fpsSample = fpsMonitorRef.current.tick(nowMs);
        if (debugMode && nowMs - lastHudMsRef.current >= 250) {
          setFps(fpsSample.fps);
          setPerfSnap(perfMonitorRef.current.snapshot());
        }
        if (fpsSample.shouldDowngrade && fpsSample.nextTier) {
          void downgradeCameraResolution(fpsSample.nextTier.width, fpsSample.nextTier.height);
        }

        const smoothed = rawLandmarks ? adaptiveSmootherRef.current.smooth(rawLandmarks, nowMs) : null;
        if (smoothed && recorderRef.current.isRecording) {
          recorderRef.current.record(smoothed, nowMs);
          setRecordedCount(recorderRef.current.frameCount);
        }

        const presence = presenceRef.current.update(!!smoothed, nowMs);
        if (presence.paused !== personPausedRef.current) {
          personPausedRef.current = presence.paused;
          setPersonPaused(presence.paused);
          if (presence.paused) {
            const c = canvasRef.current;
            c?.getContext('2d')?.clearRect(0, 0, c.width, c.height);
          }
        }

        // Continuous on-device lighting quality monitoring across framing, calibration, and live boxing
        const detailedLight = lightingSamplerRef.current.sampleDetailed(video, nowMs);
        const lightAssessment = detailedLight ? assessLighting(detailedLight) : null;
        const lightGuard = lightingGuardRef.current.update(lightAssessment);
        if (lightAssessment) {
          jabDetectorRef.current.setConfig({ lighting: lightAssessment });
        }

        if (phaseRef.current === 'framing') {
          if (smoothed) drawSkeleton(smoothed, new Set(), dims);
          const report = readinessCheckerRef.current.evaluate({
            landmarks: smoothed,
            nowMs,
            techniqueId: 'jab',
            stance: stanceRef.current,
            selectedAngle: cameraAngleRef.current,
            lighting: lightAssessment,
            lightingLuma: detailedLight?.meanLuma ?? null,
            videoWidth: dims.width,
            videoHeight: dims.height,
          });
          // Throttle readiness React state updates (~5.5 Hz) to keep mobile UI smooth
          if (nowMs - lastReadinessUiMsRef.current >= 180) {
            lastReadinessUiMsRef.current = nowMs;
            setReadiness(report);
          }
          if (!report.ready && nowMs - lastFramingSpeechMsRef.current >= 4500) {
            lastFramingSpeechMsRef.current = nowMs;
            const distItem = report.items.find((i) => i.id === 'framing_distance');
            if (lightAssessment && !lightAssessment.allowScoring && lightAssessment.speechCue) {
              speakCue(lightAssessment.speechCue);
            } else if (distItem?.status === 'fail' && report.primaryMessage.includes('farther')) {
              speakCue(UI_COPY[langRef.current].stepBack, voiceFileForCue('step_back', langRef.current));
            } else if (distItem?.status === 'fail' && report.primaryMessage.includes('closer')) {
              speakCue(UI_COPY[langRef.current].comeCloser, voiceFileForCue('come_closer', langRef.current));
            }
          }
          if (report.ready) {
            framingOkSinceRef.current ??= nowMs;
            if (nowMs - framingOkSinceRef.current >= 800) {
              if (sessionModeRef.current === 'jab_lab') {
                // Jab Technique Lab enters live Jab analysis directly once camera readiness passes
                beginRound(null);
              } else {
                setPhase('calibrating');
                phaseRef.current = 'calibrating';
                calibrator.reset();
                speakCue(UI_COPY[langRef.current].calibratingCue, voiceFileForCue('calibrating', langRef.current));
              }
            }
          } else {
            framingOkSinceRef.current = null;
          }
        } else if (phaseRef.current === 'calibrating') {
          if (lightAssessment && !lightAssessment.allowScoring) {
            setCalibMsg(lightAssessment.guidance);
            setCalibProgress(0);
            calibrator.reset();
          } else {
            if (smoothed) drawSkeleton(smoothed, new Set(), dims);
            const st = calibrator.add(smoothed, nowMs);
            if (st.status === 'running') {
              setCalibProgress(Math.round(st.progress * 100));
            } else if (st.status === 'failed') {
              setCalibMsg(st.reason);
              setCalibProgress(0);
              calibrator.reset();
            } else {
              beginRound(st.baseline);
            }
          }
        } else {
          // Running phase: pause scoring immediately if lighting drops, backlights, or glares mid-round!
          if (lightGuard.paused !== lightingPausedRef.current) {
            lightingPausedRef.current = lightGuard.paused;
            setLightingPaused(lightGuard.paused);
            if (lightGuard.paused) {
              jabDetectorRef.current.reset();
              const c = canvasRef.current;
              c?.getContext('2d')?.clearRect(0, 0, c.width, c.height);
            }
          }
          if (lightAssessment && nowMs - lastReadinessUiMsRef.current >= 400) {
            lastReadinessUiMsRef.current = nowMs;
            setLiveLighting(lightAssessment);
          }
          if (lightGuard.paused && lightAssessment?.speechCue && nowMs - lastLightingSpeechMsRef.current >= 8000) {
            lastLightingSpeechMsRef.current = nowMs;
            speakCue(lightAssessment.speechCue);
          }
          if (smoothed && !presence.paused && !lightGuard.paused) {
            processFrame(smoothed, (nowMs - roundStartMsRef.current) / 1000, dims);
          }
        }
      }
      rafRef.current = requestAnimationFrame(loop);
    };
    rafRef.current = requestAnimationFrame(loop);
  };

  // Start direct boxing session immediately (no beginner guided flow)
  const handleStartWorkout = async () => {
    if (needsHealthCheck) {
      setHealthWarning(true);
      if (typeof document !== 'undefined') {
        document.getElementById('pre-session-health-check')?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }
      return;
    }
    setHealthWarning(false);
    try {
      assertAiCameraAccess(planStatusRef.current);
    } catch (err) {
      setCameraError(classifyCameraError(err));
      return;
    }

    audioQueue.unlock();
    roundStartedAtIsoRef.current = new Date().toISOString();
    eventsRef.current = [];
    punchTrackerRef.current = new PunchTracker();
    guardReturnRef.current.reset();
    adaptiveSmootherRef.current.reset();
    perfMonitorRef.current.reset();
    readinessCheckerRef.current.reset();
    lightingSamplerRef.current.reset();
    lightingGuardRef.current.reset();
    lightingPausedRef.current = false;
    lastLightingSpeechMsRef.current = -Infinity;
    setLightingPaused(false);
    setLiveLighting(null);
    jabDetectorRef.current = new LiveJabDetector({
      stance: stanceRef.current,
      cameraAngle: cameraAngleRef.current,
    });
    jabConfidencesRef.current = [];
    presenceRef.current.reset();
    fpsMonitorRef.current.reset();
    finishingRef.current = false;
    personPausedRef.current = false;
    elapsedRef.current = 0;
    framingOkSinceRef.current = null;
    lastReadinessUiMsRef.current = -Infinity;
    setPunchCount(0);
    setSnapshot(null);
    setJabAssessment(null);
    setJabProgress(getAttemptProgressSummary('jab'));
    setLiveJabPhaseLabel('Hold Guard');
    setFaultFlash(null);
    setCalibMsg(null);
    setCalibProgress(0);
    setReadiness(null);
    setPersonPaused(false);
    setCameraError(null);
    setCameraPermissionDenied(false);
    setTimeLeft(CAMERA_ROUND_SEC);

    await beginCameraFlow();
  };

  const processFrame = (
    landmarks: LandmarkList,
    ts: number,
    videoDims?: { width: number; height: number },
  ) => {
    const nowMs = ts * 1000;
    const snap = engineRef.current?.update(landmarks, nowMs) ?? null;
    if (snap?.punch) {
      guardReturnRef.current.onPunchFinished(snap.punch.side, nowMs);
    }

    // Phase 8-13: Run temporal 6-phase Jab detector & realistic camera-aware scoring
    const jabTick = jabDetectorRef.current.update(landmarks, nowMs);
    if (sessionModeRef.current === 'jab_lab') {
      const phaseLabels: Record<typeof jabTick.phase, string> = {
        starting_guard: 'Guard Ready — Throw Jab',
        initiation: 'Launching Jab...',
        extension: 'Extending...',
        peak_extension: 'Peak Extension',
        retraction: 'Retracting...',
        recovery: 'Recovering to Guard',
      };
      setLiveJabPhaseLabel(phaseLabels[jabTick.phase]);
    }
    if (jabTick.completedAttempt) {
      const attempt = jabTick.completedAttempt;
      if (attempt.scored && attempt.score !== null) {
        lastScoredJabMsRef.current = nowMs;
        setJabAssessment(attempt);
        jabConfidencesRef.current.push(attempt.confidence.score);
        recordTechniqueAttempt({
          techniqueId: 'jab',
          stance: attempt.stance,
          cameraAngle: attempt.cameraAngle,
          score: attempt.score,
          confidenceLevel: attempt.confidence.level,
          confidenceScore: attempt.confidence.score,
          topGood: attempt.feedback.good[0] ?? null,
          topImprovement: attempt.feedback.needsImprovement[0] ?? null,
        });
        setJabProgress(getAttemptProgressSummary('jab'));
        if (sessionModeRef.current === 'jab_lab') {
          speakCue(`Jab score ${attempt.score}. ${attempt.feedback.nextAction}`);
        }
      } else if (
        sessionModeRef.current === 'jab_lab' &&
        nowMs - lastScoredJabMsRef.current >= 12000 &&
        nowMs - lastUnscoredJabMsRef.current >= 10000
      ) {
        // Show quiet on-screen hint occasionally in Jab Lab without spamming voice audio
        lastUnscoredJabMsRef.current = nowMs;
        setJabAssessment(attempt);
      }
    }

    const activeArms = snap?.activeArms ?? { L: false, R: false };
    punchTrackerRef.current.update(landmarks);

    const g = detectGuardDrop(landmarks, ts, activeArms) ?? guardReturnRef.current.check(landmarks, nowMs, ts);
    if (gateRef.current.update('guard_drop', !!g, nowMs) && g) {
      addFault('guard_drop', g.severity, ts);
    }

    const e = detectElbowFlare(landmarks, ts);
    if (gateRef.current.update('elbow_flare', !!e, nowMs) && e) {
      addFault('elbow_flare', e.severity, ts);
    }

    const s = detectStanceWidth(landmarks, ts);
    if (gateRef.current.update('stance_width', !!s, nowMs) && s) {
      addFault('stance_width', s.severity, ts);
    }

    const h = detectNoHipTurn(landmarks, ts, stanceRef.current);
    if (gateRef.current.update('no_hip_turn', !!h, nowMs) && h) {
      addFault('no_hip_turn', h.severity, ts);
    }

    const c = detectChinUp(landmarks, ts);
    if (gateRef.current.update('chin_up', !!c, nowMs) && c) {
      addFault('chin_up', c.severity, ts);
    }

    const redJoints = getFaultJointIndices(
      {
        guard_drop: !!g,
        elbow_flare: !!e,
        stance_width: !!s,
        no_hip_turn: !!h,
        chin_up: !!c,
      },
      stanceRef.current,
    );
    drawSkeleton(landmarks, redJoints, videoDims);

    if (snap) {
      const n = snap.jabs + snap.crosses + snap.hooks + snap.uppercuts;
      setPunchCount((prev) => (prev === n ? prev : n));
      if (nowMs - lastHudMsRef.current >= 120 || snap.punch) {
        lastHudMsRef.current = nowMs;
        setSnapshot(snap);
      }
      const cue = coachRef.current.next(snap, nowMs);
      if (cue) {
        const localized = speechForFix(cue.key, langRef.current);
        speakCue(localized, voiceFileForFix(cue.key, langRef.current));
        triggerFaultFlash(FAULT_LABEL_FOR_FIX[cue.key], localized);
      }
    }
  };

  const addFault = (type: MistakeType, severity: 'low' | 'medium' | 'high', ts: number) => {
    eventsRef.current.push({ type, severity, ts });
  };

  const finishWorkout = async () => {
    if (finishingRef.current) return;
    finishingRef.current = true;
    void wakeLockRef.current.release();

    if (phaseRef.current === 'calibrating' || phaseRef.current === 'framing') {
      stopLoops();
      stopCamera();
      setIsRunning(false);
      setPhase('idle');
      phaseRef.current = 'idle';
      setReadiness(null);
      setPersonPaused(false);
      setLightingPaused(false);
      setLiveLighting(null);
      lightingPausedRef.current = false;
      setFaultFlash(null);
      const cv = canvasRef.current;
      cv?.getContext('2d')?.clearRect(0, 0, cv.width, cv.height);
      return;
    }

    stopLoops();
    setIsRunning(false);
    setPhase('idle');
    phaseRef.current = 'idle';
    setPersonPaused(false);
    setLightingPaused(false);
    setLiveLighting(null);
    lightingPausedRef.current = false;
    setFaultFlash(null);
    stopCamera();
    const c = canvasRef.current;
    c?.getContext('2d')?.clearRect(0, 0, c.width, c.height);
    playRoundBell();
    speakCue(UI_COPY[langRef.current].timeCue, voiceFileForCue('time', langRef.current));

    setIsSubmitting(true);

    const rawCameraSummary = engineRef.current ? engineRef.current.summary() : undefined;
    const avgConf =
      jabConfidencesRef.current.length > 0
        ? Math.round(jabConfidencesRef.current.reduce((a, b) => a + b, 0) / jabConfidencesRef.current.length)
        : null;
    const cameraSummary = rawCameraSummary
      ? {
          ...rawCameraSummary,
          camera_angle: cameraAngleRef.current,
          avg_confidence: avgConf,
          confidence_level:
            avgConf === null
              ? undefined
              : avgConf >= 78
                ? ('High' as const)
                : avgConf >= 55
                  ? ('Medium' as const)
                  : ('Low' as const),
        }
      : undefined;
    const totalPunches = cameraSummary
      ? cameraSummary.jab_count +
        cameraSummary.cross_count +
        cameraSummary.hook_count +
        cameraSummary.uppercut_count
      : punchTrackerRef.current.getCount();

    // No block at the monthly limit: the server enforces it and returns the built-in review.
    const review = await dataService.submitRoundReview({
      durationSec: Math.max(1, elapsedRef.current),
      punchCount: totalPunches,
      events: eventsRef.current,
      language: langRef.current,
      roundId: roundStartedAtIsoRef.current ? `round-${Date.parse(roundStartedAtIsoRef.current)}` : undefined,
    });

    const clearRatio = roundControllerRef.current.getClearVisibilityRatio();
    const weakestTip = review.top_fixes[0]?.fix ?? null;
    const passEvaluation = cameraSummary
      ? evaluateRoundPass({
          validPunches: totalPunches,
          standingOrSeatedConfirmed: seatedModeRef.current || clearRatio >= 0.7,
          clearVisibilityRatio: clearRatio,
          score: cameraSummary.avg_form_score,
          weakestTip,
        })
      : undefined;

    setIsSubmitting(false);
    const startedAt = roundStartedAtIsoRef.current ?? undefined;
    roundStartedAtIsoRef.current = null;
    onFinishRound(
      cameraSummary && cameraSummary.frames_scored > 0
        ? { ...review, camera: cameraSummary, passEvaluation }
        : review,
      startedAt,
    );
  };

  // Hard access-control gate: even if rendered directly while subscription is expired,
  // Box direct training and AI camera functionality remain strictly blocked.
  if (!accessAllowed) {
    return (
      <div
        data-testid="box-access-blocked"
        style={{ padding: '20px 16px 96px 16px', maxWidth: '480px', margin: '0 auto' }}
      >
        <div
          style={{
            backgroundColor: '#ffffff',
            border: '1px solid #eceff5',
            borderRadius: '22px',
            padding: '24px 18px',
            textAlign: 'center',
            boxShadow: '0 10px 26px rgba(15, 23, 42, 0.05)',
          }}
        >
          <div
            style={{
              width: '56px',
              height: '56px',
              borderRadius: '50%',
              backgroundColor: '#eef2ff',
              border: '1px solid #c7d2fe',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              margin: '0 auto 14px auto',
            }}
          >
            <Lock size={24} color="#2557ff" />
          </div>
          <div style={{ fontSize: '11px', fontWeight: 800, color: '#2557ff', letterSpacing: '0.06em', marginBottom: '6px' }}>
            {PILOT_MODE ? 'AI TRACKING TRIAL ENDED' : 'SUBSCRIPTION REQUIRED'}
          </div>
          <h2 style={{ fontSize: '21px', fontWeight: 900, margin: '0 0 8px 0', color: '#111318' }}>
            Box &amp; AI Camera Locked
          </h2>
          <p data-testid="box-blocked-message" style={{ fontSize: '13px', color: '#64748b', margin: '0 0 18px 0', lineHeight: 1.5 }}>
            {getAiLockMessage()}
          </p>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
            {onOpenPlans && (
              <button
                type="button"
                onClick={onOpenPlans}
                data-testid="box-blocked-upgrade-btn"
                className="touch-target"
                style={{
                  width: '100%',
                  minHeight: '48px',
                  backgroundColor: '#2557ff',
                  color: '#ffffff',
                  border: 'none',
                  borderRadius: '14px',
                  fontSize: '15px',
                  fontWeight: 800,
                  cursor: 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: '8px',
                  boxShadow: '0 8px 20px rgba(37, 87, 255, 0.25)',
                }}
              >
                <Crown size={18} />
                View Plans &amp; Subscribe
              </button>
            )}
            {onBackHome && (
              <button
                type="button"
                onClick={onBackHome}
                data-testid="box-blocked-home-btn"
                style={{
                  width: '100%',
                  minHeight: '46px',
                  backgroundColor: '#f8fafc',
                  color: '#111318',
                  border: '1px solid #e2e8f0',
                  borderRadius: '14px',
                  fontSize: '14px',
                  fontWeight: 700,
                  cursor: 'pointer',
                }}
              >
                Go to Guided Training (Home)
              </button>
            )}
          </div>
        </div>
      </div>
    );
  }

  const mirror = facingMode === 'user';

  return (
    <div
      data-testid="box-direct-screen"
      style={{ padding: '12px 18px 144px 18px', maxWidth: '480px', margin: '0 auto', color: '#111318' }}
    >
      {/* Top Bar */}
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          marginBottom: '12px',
          gap: '8px',
          backgroundColor: '#ffffff',
          border: '1px solid #eceff5',
          borderRadius: '18px',
          padding: '12px 14px',
          boxShadow: '0 6px 18px rgba(15, 23, 42, 0.04)',
        }}
      >
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
            <Flame size={17} color="#2557ff" />
            <h2 style={{ fontSize: '18px', fontWeight: 900, margin: 0, color: '#111318', letterSpacing: '-0.01em' }}>
              BOX <span style={{ color: '#2557ff' }}>DIRECT</span>
            </h2>
          </div>
          <div style={{ fontSize: '11px', color: '#64748b', marginTop: '2px', fontWeight: 600 }}>
            {displayName} &bull; Live AI camera scoring &amp; feedback
          </div>
          {planStatus.isPro && (
            <div
              data-testid="live-ai-reviews-remaining"
              style={{
                fontSize: '11px',
                color: aiReviewsRemaining > 0 ? '#2557ff' : '#dc2626',
                marginTop: '3px',
                fontWeight: 800,
              }}
            >
              AI reviews left this month: {aiReviewsRemaining}
            </div>
          )}
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
          <button
            type="button"
            onClick={handleSwitchCamera}
            aria-label="Switch camera"
            data-testid="switch-camera"
            style={{
              minHeight: '38px',
              minWidth: '38px',
              padding: '5px 10px',
              borderRadius: '10px',
              border: '1px solid #e2e8f0',
              backgroundColor: '#f8fafc',
              color: '#111318',
              fontSize: '12px',
              fontWeight: 800,
              display: 'flex',
              alignItems: 'center',
              gap: '4px',
              cursor: 'pointer',
            }}
          >
            <RefreshCw size={13} color="#2557ff" />
            {facingMode === 'user' ? 'Front' : 'Back'}
          </button>
          <span
            data-testid="box-camera-status"
            style={{
              fontSize: '10px',
              backgroundColor: cameraActive ? '#dcfce7' : '#eef2ff',
              color: cameraActive ? '#15803d' : '#2557ff',
              border: `1px solid ${cameraActive ? '#86efac' : '#c7d2fe'}`,
              padding: '5px 9px',
              borderRadius: '999px',
              fontWeight: 800,
            }}
          >
            {cameraActive ? 'LIVE' : 'READY'}
          </span>
        </div>
      </div>

      {/* Mode, Stance & Camera Angle Controls */}
      {!fullBoxAccess && session1FreeAccess && (
        <div
          data-testid="box-session1-free-banner"
          style={{
            backgroundColor: '#eef2ff',
            border: '1px solid #c7d2fe',
            borderRadius: '12px',
            padding: '8px 12px',
            marginBottom: '10px',
            fontSize: '12px',
            fontWeight: 700,
            color: '#1e3a8a',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '8px',
          }}
        >
          <span>Free Session 1 {AI_FEATURE_NAMES.en.featureName} active. Other sessions require a subscription.</span>
          {onOpenPlans && (
            <button
              type="button"
              onClick={onOpenPlans}
              style={{
                minHeight: '28px',
                padding: '3px 9px',
                borderRadius: '8px',
                border: 'none',
                backgroundColor: '#2557ff',
                color: '#ffffff',
                fontSize: '11px',
                fontWeight: 800,
                cursor: 'pointer',
                whiteSpace: 'nowrap',
              }}
            >
              Plans
            </button>
          )}
        </div>
      )}

      {!isRunning && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', marginBottom: '12px' }}>
          {/* Training Mode Switcher */}
          <div
            style={{
              display: 'flex',
              gap: '6px',
              backgroundColor: '#ffffff',
              border: '1px solid #eceff5',
              borderRadius: '14px',
              padding: '4px',
              boxShadow: '0 4px 12px rgba(15, 23, 42, 0.04)',
            }}
          >
            {(
              [
                { id: 'jab_lab' as LiveSessionMode, label: 'Jab Technique Lab', locked: false },
                {
                  id: 'free_round' as LiveSessionMode,
                  label: fullBoxAccess ? '3-Min Free Round' : SUBSCRIBE_TO_CONTINUE_MESSAGE,
                  locked: !fullBoxAccess,
                },
              ] as const
            ).map((m) => (
              <button
                key={m.id}
                type="button"
                onClick={() => {
                  if (m.locked) {
                    onOpenPlans?.();
                    return;
                  }
                  setSessionMode(m.id);
                }}
                data-testid={`mode-${m.id}`}
                data-locked={m.locked ? 'true' : 'false'}
                style={{
                  flex: 1,
                  minHeight: '38px',
                  borderRadius: '10px',
                  border: 'none',
                  backgroundColor: sessionMode === m.id ? '#2557ff' : 'transparent',
                  color: sessionMode === m.id ? '#ffffff' : '#64748b',
                  fontSize: '12px',
                  fontWeight: 800,
                  cursor: 'pointer',
                }}
              >
                {m.label}
              </button>
            ))}
          </div>

          {/* Standing / Seated mode selector (d20 Part 1: wheelchair & seated training support) */}
          <div
            role="group"
            aria-label="Training posture"
            data-testid="seated-mode-toggle"
            style={{
              display: 'grid',
              gridTemplateColumns: '1fr 1fr',
              gap: '6px',
              backgroundColor: '#ffffff',
              border: '1px solid #eceff5',
              borderRadius: '14px',
              padding: '4px',
            }}
          >
            <button
              type="button"
              data-testid="posture-standing-btn"
              aria-pressed={!seatedMode}
              onClick={() => {
                setSeatedMode(false);
                roundControllerRef.current.setSeatedMode(false);
              }}
              style={{
                minHeight: '44px',
                borderRadius: '10px',
                border: 'none',
                backgroundColor: !seatedMode ? '#2557ff' : 'transparent',
                color: !seatedMode ? '#ffffff' : '#475569',
                fontSize: '12px',
                fontWeight: 800,
                cursor: 'pointer',
              }}
            >
              Standing
            </button>
            <button
              type="button"
              data-testid="posture-seated-btn"
              aria-pressed={seatedMode}
              onClick={() => {
                setSeatedMode(true);
                roundControllerRef.current.setSeatedMode(true);
              }}
              style={{
                minHeight: '44px',
                borderRadius: '10px',
                border: 'none',
                backgroundColor: seatedMode ? '#2557ff' : 'transparent',
                color: seatedMode ? '#ffffff' : '#475569',
                fontSize: '12px',
                fontWeight: 800,
                cursor: 'pointer',
              }}
            >
              Seated (arms only)
            </button>
          </div>
          {seatedMode && (
            <div
              data-testid="seated-mode-badge"
              style={{
                backgroundColor: '#eef2ff',
                border: '1px solid #c7d2fe',
                color: '#1e40af',
                borderRadius: '10px',
                padding: '6px 10px',
                fontSize: '12px',
                fontWeight: 800,
              }}
            >
              Seated · Scores arms and guard only
            </div>
          )}

          {/* Voice Mode Selector: On / Only important / Off (d20 Part 5) */}
          <div
            data-testid="voice-mode-selector"
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: '6px',
              backgroundColor: '#ffffff',
              border: '1px solid #eceff5',
              borderRadius: '14px',
              padding: '6px 10px',
              boxShadow: '0 4px 12px rgba(15, 23, 42, 0.04)',
              flexWrap: 'wrap',
            }}
          >
            <span style={{ fontSize: '11px', fontWeight: 900, color: '#64748b', letterSpacing: '0.04em' }}>
              VOICE
            </span>
            <div style={{ display: 'flex', gap: '4px' }}>
              {(
                [
                  { id: 'on', label: 'On' },
                  { id: 'important', label: 'Only important' },
                  { id: 'off', label: 'Off' },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  data-testid={`voice-mode-${opt.id}`}
                  aria-pressed={voiceMode === opt.id}
                  onClick={() => {
                    setVoiceMode(opt.id);
                    saveVoiceMode(opt.id);
                  }}
                  style={{
                    minHeight: '44px',
                    padding: '6px 10px',
                    borderRadius: '10px',
                    border: voiceMode === opt.id ? '1.5px solid #2557ff' : '1px solid #e2e8f0',
                    backgroundColor: voiceMode === opt.id ? '#eef2ff' : '#f8fafc',
                    color: voiceMode === opt.id ? '#2557ff' : '#475569',
                    fontSize: '12px',
                    fontWeight: 800,
                    cursor: 'pointer',
                  }}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          {/* Stance Toggle (Orthodox / Southpaw) */}
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              backgroundColor: '#ffffff',
              border: '1px solid #eceff5',
              borderRadius: '14px',
              padding: '8px 12px',
              boxShadow: '0 4px 12px rgba(15, 23, 42, 0.04)',
            }}
          >
            <span style={{ fontSize: '11px', fontWeight: 900, color: '#64748b', letterSpacing: '0.04em' }}>STANCE</span>
            <div style={{ display: 'flex', gap: '6px' }}>
              {(['orthodox', 'southpaw'] as Stance[]).map((s) => (
                <button
                  type="button"
                  key={s}
                  onClick={() => handleToggleStance(s)}
                  data-testid={`stance-${s}`}
                  style={{
                    minHeight: '36px',
                    padding: '4px 12px',
                    borderRadius: '10px',
                    border: stance === s ? '1.5px solid #2557ff' : '1px solid #e2e8f0',
                    backgroundColor: stance === s ? '#eef2ff' : '#f8fafc',
                    color: stance === s ? '#2557ff' : '#64748b',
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

          {/* Camera Angle Selector (Phase 9) */}
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              backgroundColor: '#ffffff',
              border: '1px solid #eceff5',
              borderRadius: '14px',
              padding: '8px 12px',
              gap: '8px',
              boxShadow: '0 4px 12px rgba(15, 23, 42, 0.04)',
            }}
          >
            <span style={{ fontSize: '11px', fontWeight: 900, color: '#64748b', whiteSpace: 'nowrap', letterSpacing: '0.04em' }}>
              CAMERA ANGLE
            </span>
            <div style={{ display: 'flex', gap: '5px', flex: 1, justifyContent: 'flex-end' }}>
              {(
                [
                  { id: '45-degree' as CameraAngle, label: '45° (Best)' },
                  { id: 'side' as CameraAngle, label: 'Side' },
                  { id: 'front' as CameraAngle, label: 'Front' },
                ] as const
              ).map((ang) => (
                <button
                  type="button"
                  key={ang.id}
                  onClick={() => handleSelectCameraAngle(ang.id)}
                  data-testid={`camera-angle-${ang.id}`}
                  style={{
                    minHeight: '34px',
                    padding: '4px 10px',
                    borderRadius: '10px',
                    border: cameraAngle === ang.id ? '1.5px solid #2557ff' : '1px solid #e2e8f0',
                    backgroundColor: cameraAngle === ang.id ? '#eef2ff' : '#f8fafc',
                    color: cameraAngle === ang.id ? '#2557ff' : '#64748b',
                    fontSize: '11px',
                    fontWeight: 800,
                    cursor: 'pointer',
                  }}
                >
                  {ang.label}
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Require Pre-Session Health Check before starting live session after refresh */}
      {!isRunning && needsHealthCheck && (
        <HealthDisclaimer
          userName={displayName}
          accepted={false}
          highlightWarning={healthWarning}
          onAccept={() => {
            setHealthWarning(false);
            onAcceptHealth?.();
          }}
        />
      )}

      {/* Voice Coach Setting */}
      {!isRunning && (
        <VoiceCoachSetting
          voiceCoach={activeVoiceCoach}
          language={language}
          onChangeVoiceCoach={handleVoiceCoachChange}
        />
      )}

      {/* Main Camera Viewport */}
      <div
        style={{
          display: 'flex',
          position: 'relative',
          width: '100%',
          aspectRatio: '3/4',
          backgroundColor: isRunning || isStarting ? '#111318' : '#ffffff',
          borderRadius: '22px',
          overflow: 'hidden',
          border: '1px solid #eceff5',
          boxShadow: '0 10px 26px rgba(15, 23, 42, 0.05)',
          flexDirection: 'column',
          justifyContent: 'center',
          alignItems: 'center',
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
            transform: mirror ? 'scaleX(-1)' : undefined,
          }}
        />

        <canvas
          ref={canvasRef}
          style={{
            position: 'absolute',
            top: 0,
            left: 0,
            width: '100%',
            height: '100%',
            pointerEvents: 'none',
            zIndex: 5,
            transform: mirror ? 'scaleX(-1)' : undefined,
          }}
        />

        {/* Debug FPS Corner (hidden unless ?debug=1) */}
        {debugMode && isRunning && (
          <div
            data-testid="debug-fps"
            style={{
              position: 'absolute',
              bottom: '92px',
              right: '8px',
              backgroundColor: 'rgba(0,0,0,0.75)',
              border: '1px solid #333344',
              borderRadius: '6px',
              padding: '3px 7px',
              fontSize: '10px',
              fontFamily: 'monospace',
              color: fps < 15 ? '#ff9500' : '#34c759',
              zIndex: 15,
            }}
          >
            {fps} FPS {resLabel ? `· ${resLabel}` : ''}
            {perfSnap ? ` · ${perfSnap.avgInferenceMs}ms · drop:${perfSnap.droppedFrames}` : ''}
          </div>
        )}

        {/* Model Loading Progress Overlay */}
        {isStarting && (
          <div
            data-testid="model-loading"
            style={{
              position: 'absolute',
              inset: 0,
              backgroundColor: 'rgba(5,5,8,0.88)',
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              justifyContent: 'center',
              padding: '24px',
              zIndex: 20,
              textAlign: 'center',
            }}
          >
            <div style={{ fontSize: '16px', fontWeight: 800, color: '#fff', marginBottom: '8px' }}>
              {loadStage || `Preparing ${AI_FEATURE_NAMES.en.featureName}...`}
            </div>
            <div style={{ width: '80%', height: '8px', backgroundColor: '#1f1f2a', borderRadius: '4px', overflow: 'hidden' }}>
              <div
                style={{
                  height: '100%',
                  width: `${loadProgress}%`,
                  backgroundColor: '#ff3b30',
                  transition: 'width 200ms ease',
                }}
              />
            </div>
            <div style={{ fontSize: '11px', color: '#8e8e93', marginTop: '8px' }}>
              Runs 100% on-device. Video never leaves your phone.
            </div>
          </div>
        )}

        {/* Camera Readiness Preflight Overlay (Phase 7) */}
        {isRunning && phase === 'framing' && (
          <div
            data-testid="framing-guide"
            style={{
              position: 'absolute',
              inset: 0,
              display: 'flex',
              flexDirection: 'column',
              justifyContent: 'space-between',
              padding: '54px 12px 12px 12px',
              zIndex: 11,
            }}
          >
            <div style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', pointerEvents: 'none' }}>
              <svg viewBox="0 0 240 240" style={{ width: '58%', height: '100%', maxHeight: '190px' }}>
                <ellipse
                  cx="120"
                  cy="54"
                  rx="24"
                  ry="28"
                  fill="none"
                  stroke={readiness?.ready ? '#34c759' : '#ff9500'}
                  strokeWidth="3"
                  strokeDasharray={readiness?.ready ? undefined : '8 6'}
                />
                <path
                  d="M 65 98 Q 120 84 175 98 L 185 188 L 160 192 L 154 134 L 150 225 L 90 225 L 86 134 L 80 192 L 55 188 Z"
                  fill="none"
                  stroke={readiness?.ready ? '#34c759' : '#ff9500'}
                  strokeWidth="3"
                  strokeDasharray={readiness?.ready ? undefined : '8 6'}
                />
              </svg>
            </div>
            <CameraReadinessPanel
              compact
              report={readiness}
              selectedAngle={cameraAngle}
              onSelectAngle={handleSelectCameraAngle}
            />
          </div>
        )}

        {/* Idle Camera Ready Placeholder */}
        {!isRunning && !isStarting && (
          <div style={{ textAlign: 'center', padding: '24px', zIndex: 1 }}>
            <div
              style={{
                width: '68px',
                height: '68px',
                borderRadius: '50%',
                backgroundColor: '#eef2ff',
                border: '1.5px solid #c7d2fe',
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                marginBottom: '14px',
              }}
            >
              <Camera size={32} color="#2557ff" />
            </div>
            <h3 style={{ fontSize: '20px', fontWeight: 900, margin: '0 0 6px 0', color: '#111318' }}>
              Ready to Box, {displayName}
            </h3>
            <p style={{ fontSize: '13px', color: '#64748b', margin: '0 0 14px 0', maxWidth: '280px', lineHeight: 1.5 }}>
              Place your phone on a stand at chest height ~1.5–2 m away, hold Guard Stance, then throw Jabs &amp; Crosses with live AI form scoring.
            </p>
            <div
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '6px',
                backgroundColor: '#ecfdf5',
                border: '1px solid #a7f3d0',
                color: '#15803d',
                borderRadius: '999px',
                padding: '6px 12px',
                fontSize: '11px',
                fontWeight: 800,
              }}
            >
              <ShieldCheck size={14} color="#16a34a" />
              On-device only &bull; Video never leaves your phone
            </div>
          </div>
        )}

        {/* Fault Name Flash Banner */}
        {isRunning && phase === 'running' && faultFlash && !personPaused && (
          <div
            data-testid="fault-flash"
            style={{
              position: 'absolute',
              top: '76px',
              left: '14px',
              right: '14px',
              backgroundColor: 'rgba(255, 59, 48, 0.94)',
              color: '#ffffff',
              borderRadius: '12px',
              padding: '10px 14px',
              textAlign: 'center',
              zIndex: 13,
              boxShadow: '0 4px 20px rgba(255,59,48,0.45)',
            }}
          >
            <div style={{ fontSize: '13px', fontWeight: 900, letterSpacing: '0.08em' }}>
              {faultFlash.label}
            </div>
            <div style={{ fontSize: '20px', fontWeight: 900, marginTop: '2px' }}>
              {faultFlash.cue}
            </div>
          </div>
        )}

        {/* Live Lighting Guidance Overlay (pauses scoring in dark/backlit/glaring light & warns in dim light) */}
        {isRunning && phase === 'running' && liveLighting && (
          <LightingGuidanceOverlay assessment={liveLighting} paused={lightingPaused} />
        )}

        {/* Person Lost > 1 s Pause Banner */}
        {isRunning && phase === 'running' && personPaused && !lightingPaused && (
          <div
            data-testid="person-lost-banner"
            style={{
              position: 'absolute',
              top: '40%',
              left: '16px',
              right: '16px',
              textAlign: 'center',
              backgroundColor: 'rgba(0,0,0,0.88)',
              border: '2px solid #ff9500',
              color: '#ff9500',
              padding: '16px',
              borderRadius: '14px',
              fontWeight: 800,
              fontSize: '18px',
              zIndex: 14,
            }}
          >
            Step back into view
            <div style={{ fontSize: '12px', fontWeight: 600, color: '#d1d1d6', marginTop: '4px' }}>
              Scoring paused until you return to frame
            </div>
          </div>
        )}

        {/* Live Audio Cue Pill */}
        {isRunning && (
          <div
            style={{
              position: 'absolute',
              top: '14px',
              left: '14px',
              backgroundColor: 'rgba(0, 0, 0, 0.82)',
              border: '1px solid #ff3b30',
              padding: '6px 12px',
              borderRadius: '20px',
              display: 'flex',
              alignItems: 'center',
              gap: '6px',
              zIndex: 10,
              maxWidth: '52%',
            }}
          >
            <Volume2 size={16} color="#ff3b30" style={{ flexShrink: 0 }} />
            <span style={{ fontSize: '13px', fontWeight: 800, color: '#fff', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
              {audioCue}
            </span>
          </div>
        )}

        {/* Big Round Timer & Live Punch Counter */}
        {isRunning && phase === 'running' && (
          <div
            style={{
              position: 'absolute',
              top: '14px',
              right: '14px',
              backgroundColor: 'rgba(0, 0, 0, 0.84)',
              border: `2px solid ${timeLeft <= 10 ? '#ff3b30' : '#333344'}`,
              padding: '6px 14px',
              borderRadius: '12px',
              textAlign: 'center',
              zIndex: 10,
            }}
          >
            <div
              data-testid="round-timer"
              style={{ fontSize: '34px', fontWeight: 900, color: timeLeft <= 10 ? '#ff3b30' : '#fff', lineHeight: 1 }}
            >
              {formatRoundTimer(timeLeft)}
            </div>
            <div style={{ fontSize: '11px', color: '#d1d1d6', fontWeight: 800, marginTop: '2px' }}>
              PUNCHES: {punchCount}
            </div>
          </div>
        )}

        {/* Calibration overlay */}
        {isRunning && phase === 'calibrating' && (
          <div
            style={{
              position: 'absolute',
              left: '16px',
              right: '16px',
              top: '38%',
              textAlign: 'center',
              backgroundColor: 'rgba(0,0,0,0.78)',
              border: '1px solid #ff9500',
              borderRadius: '14px',
              padding: '16px',
              zIndex: 12,
            }}
          >
            <div style={{ fontSize: '18px', fontWeight: 900, color: '#fff' }}>CALIBRATING (3s)</div>
            <div style={{ fontSize: '14px', color: '#d1d1d6', margin: '6px 0 10px' }}>
              {calibMsg ?? 'Hold your guard still for 3 seconds.'}
            </div>
            <div style={{ height: '8px', backgroundColor: 'rgba(255,255,255,0.15)', borderRadius: '4px', overflow: 'hidden' }}>
              <div style={{ height: '100%', width: `${calibProgress}%`, backgroundColor: '#ff9500', transition: 'width 120ms linear' }} />
            </div>
          </div>
        )}

        {/* Live Form Score HUD */}
        {isRunning && phase === 'running' && (
          <div
            style={{
              position: 'absolute',
              bottom: '12px',
              left: '12px',
              right: '12px',
              backgroundColor: 'rgba(0,0,0,0.82)',
              border: '1px solid #333344',
              borderRadius: '12px',
              padding: '10px 12px',
              display: 'flex',
              flexDirection: 'column',
              gap: '6px',
              zIndex: 10,
            }}
          >
            {snapshot && (
              <div
                data-testid="box-personal-analysis"
                style={{ fontSize: '12px', fontWeight: 800, color: '#a7f3d0', textAlign: 'center' }}
              >
                {sessionMode === 'jab_lab'
                  ? `${liveJabPhaseLabel} · ${cameraAngle.toUpperCase()} (${stance})`
                  : formatPersonalScoreLine(displayName, snapshot.score)}
              </div>
            )}
            <div style={{ display: 'flex', gap: '12px', alignItems: 'center' }}>
            <div style={{ textAlign: 'center', minWidth: '68px' }}>
              <div data-testid="form-score" style={{ fontSize: '42px', fontWeight: 900, lineHeight: 1, color: '#fff' }}>
                {snapshot && snapshot.score !== null ? snapshot.score : '—'}
              </div>
              <div style={{ fontSize: '9px', fontWeight: 800, color: '#ff9500', letterSpacing: '0.04em' }}>
                FORM &bull; ESTIMATE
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
        )}
      </div>

      {/* Realistic Jab Assessment, Feedback, Attempt History & Phase Comparison (Phases 10-15) */}
      {jabAssessment && (
        <JabScorePanel
          assessment={jabAssessment}
          progress={jabProgress}
          onRetry={handleRetryJab}
        />
      )}

      {/* Debug: Record Test Landmark Stream (only with ?debug=1) */}
      {debugMode && (
        <div
          style={{
            marginTop: '10px',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            backgroundColor: '#14141d',
            border: '1px dashed #3a3a50',
            borderRadius: '10px',
            padding: '8px 12px',
          }}
        >
          <div style={{ display: 'flex', flexDirection: 'column', gap: '4px', flex: 1, marginRight: '8px' }}>
            <span style={{ fontSize: '12px', color: '#a1a1aa' }}>
              Debug landmarks only (no video): {recordedCount} frames
            </span>
            <select
              aria-label="Recording case name"
              data-testid="record-case-select"
              value={recordCaseName}
              onChange={(e) => setRecordCaseName(e.target.value)}
              style={{
                backgroundColor: '#0e0e14',
                color: '#e2e8f0',
                border: '1px solid #334155',
                borderRadius: '6px',
                padding: '4px 8px',
                fontSize: '12px',
              }}
            >
              <option value="sitting-still">sitting-still</option>
              <option value="standing-still">standing-still</option>
              <option value="face-touch-glasses">face-touch-glasses</option>
              <option value="walking-in-out">walking-in-out</option>
              <option value="backlight-window">backlight-window</option>
              <option value="10-jabs-10-crosses-45deg-orthodox">10-jabs-10-crosses-45deg-orthodox</option>
              <option value="10-jabs-10-crosses-45deg-southpaw">10-jabs-10-crosses-45deg-southpaw</option>
              <option value="good-guard">good-guard</option>
            </select>
          </div>
          <button
            type="button"
            onClick={handleToggleRecordTest}
            data-testid="record-test-btn"
            style={{
              minHeight: '44px',
              padding: '4px 10px',
              borderRadius: '8px',
              border: 'none',
              backgroundColor: isRecordingTest ? '#ff3b30' : '#282838',
              color: '#fff',
              fontSize: '12px',
              fontWeight: 700,
              display: 'flex',
              alignItems: 'center',
              gap: '6px',
              cursor: 'pointer',
            }}
          >
            {isRecordingTest ? <Download size={14} /> : <Circle size={14} fill="#ff3b30" color="#ff3b30" />}
            {isRecordingTest ? 'Stop & Download JSON' : 'Record test'}
          </button>
        </div>
      )}

      {isRunning && phase === 'running' && (
        <div style={{ marginTop: '8px', fontSize: '11px', color: '#8e8e93', textAlign: 'center' }}>
          {REFERENCE_LABEL}
        </div>
      )}

      {/* Camera Permission / Hardware Error Alert */}
      {cameraError && (
        <div
          data-testid="camera-error-alert"
          role="alert"
          style={{
            marginTop: '12px',
            backgroundColor: '#fff1f2',
            border: '1px solid #fecaca',
            padding: '14px',
            borderRadius: '16px',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'flex-start', gap: '10px' }}>
            <AlertTriangle size={18} color="#ef4444" style={{ flexShrink: 0, marginTop: '2px' }} />
            <div style={{ flex: 1 }}>
              <div style={{ fontSize: '13px', fontWeight: 800, color: '#b91c1c' }}>
                {cameraPermissionDenied ? 'Camera Permission Denied' : 'Camera Unavailable'}
              </div>
              <div style={{ fontSize: '12px', color: '#7f1d1d', marginTop: '4px', lineHeight: 1.45 }}>
                {cameraError}
              </div>
              {cameraPermissionDenied && (
                <div style={{ fontSize: '11px', color: '#64748b', marginTop: '6px', lineHeight: 1.4 }}>
                  Open your browser site settings for this page, set Camera to &ldquo;Allow&rdquo;, and tap Try Camera Again.
                </div>
              )}
              <button
                type="button"
                onClick={handleStartWorkout}
                data-testid="camera-retry-btn"
                style={{
                  marginTop: '10px',
                  minHeight: '38px',
                  padding: '6px 14px',
                  borderRadius: '10px',
                  border: 'none',
                  backgroundColor: '#2557ff',
                  color: '#ffffff',
                  fontSize: '12px',
                  fontWeight: 800,
                  cursor: 'pointer',
                }}
              >
                Try Camera Again
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Primary Action Controls */}
      <div style={{ marginTop: '16px', display: 'flex', gap: '10px' }}>
        {!isRunning ? (
          <button
            type="button"
            onClick={handleStartWorkout}
            disabled={isStarting}
            className="touch-target"
            data-testid="live-start-btn"
            style={{
              flex: 1,
              minHeight: '52px',
              backgroundColor: isStarting ? '#94a3b8' : '#2557ff',
              color: '#ffffff',
              border: 'none',
              borderRadius: '16px',
              fontSize: '15px',
              fontWeight: 800,
              cursor: isStarting ? 'not-allowed' : 'pointer',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: '8px',
              boxShadow: isStarting ? 'none' : '0 10px 24px rgba(37, 87, 255, 0.28)',
            }}
          >
            <Play size={18} fill="#ffffff" />
            {isStarting
              ? 'STARTING CAMERA & AI MODEL...'
              : sessionMode === 'jab_lab'
                ? 'START JAB TECHNIQUE ANALYSIS'
                : 'START BOXING SESSION (3:00)'}
          </button>
        ) : (
          <button
            type="button"
            onClick={finishWorkout}
            disabled={isSubmitting}
            data-testid="live-stop-btn"
            className="touch-target"
            style={{
              flex: 1,
              minHeight: '52px',
              backgroundColor: '#111318',
              color: '#ffffff',
              border: 'none',
              borderRadius: '16px',
              fontSize: '15px',
              fontWeight: 800,
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: '8px',
            }}
          >
            {isSubmitting
              ? 'SCORING SESSION...'
              : phase === 'calibrating' || phase === 'framing'
                ? 'STOP WORKOUT'
                : 'STOP WORKOUT & SCORE'}
            <ArrowRight size={18} />
          </button>
        )}
      </div>
    </div>
  );
};
