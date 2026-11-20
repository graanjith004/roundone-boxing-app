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
} from 'lucide-react';
import { MistakeType, RoundEvent, RoundReview } from '../types';
import { dataService } from '../data';
import demoFrames from '../live/demo-round.json';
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
import {
  LandmarkSmoother,
  PersonPresenceTracker,
  checkFraming,
  FpsMonitor,
  LandmarkRecorder,
  openBestCameraStream,
  classifyCameraError,
  isLandmarkVisible,
  FramingResult,
} from '../live/tracking';
import { ScreenWakeLock } from '../live/wakeLock';
import { formatRoundTimer, playWarningBeep, playRoundBell } from '../live/audio';
import { Language, UI_COPY, speechForFix, speechLocale } from '../lib/i18n';
import {
  VoiceCoach,
  audioQueue,
  loadVoiceCoach,
  saveVoiceCoach,
  voiceFileForCue,
  voiceFileForFix,
} from '../lib/audioQueue';
import { FormBars } from '../components/FormBars';
import { DrillDemo } from '../components/DrillDemo';
import { VoiceCoachSetting } from '../components/VoiceCoachSetting';
import { PlanStatus } from '../lib/plan';

interface LiveCoachScreenProps {
  initialDemoMode?: boolean;
  language?: Language;
  voiceCoach?: VoiceCoach;
  onChangeVoiceCoach?: (voice: VoiceCoach) => void;
  planStatus?: PlanStatus;
  onFinishRound: (review: RoundReview) => void;
  onOpenPlans?: () => void;
}

type LivePhase = 'idle' | 'demo_intro' | 'framing' | 'calibrating' | 'running';

const CAMERA_ROUND_SEC = 180; // 3-minute boxing round
const DEMO_ROUND_SEC = 60; // 60-second synthetic replay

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
  initialDemoMode = false,
  language = 'en',
  voiceCoach,
  onChangeVoiceCoach,
  planStatus,
  onFinishRound,
  onOpenPlans,
}) => {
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
  const debugMode = isDebugEnabled();
  const [consentGiven, setConsentGiven] = useState(false);
  const [cameraActive, setCameraActive] = useState(false);
  const [facingMode, setFacingMode] = useState<'user' | 'environment'>('user');
  const [stance, setStance] = useState<Stance>(() => loadStance());
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [demoMode, setDemoMode] = useState(initialDemoMode);
  const aiCameraLocked = Boolean(!demoMode && planStatus?.isDay31Locked);
  const [freeVoiceActive, setFreeVoiceActive] = useState(false);
  const [timeLeft, setTimeLeft] = useState(initialDemoMode ? DEMO_ROUND_SEC : CAMERA_ROUND_SEC);
  const [isRunning, setIsRunning] = useState(false);
  const [punchCount, setPunchCount] = useState(0);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [audioCue, setAudioCue] = useState<string>('Ready');
  const [faultFlash, setFaultFlash] = useState<{ label: string; cue: string } | null>(null);
  const [isStarting, setIsStarting] = useState(false);
  const [loadStage, setLoadStage] = useState<string>('');
  const [loadProgress, setLoadProgress] = useState<number>(0);
  const [personPaused, setPersonPaused] = useState(false);
  const [phase, setPhase] = useState<LivePhase>('idle');
  const [framing, setFraming] = useState<FramingResult | null>(null);
  const [calibProgress, setCalibProgress] = useState(0);
  const [calibMsg, setCalibMsg] = useState<string | null>(null);
  const [snapshot, setSnapshot] = useState<FormSnapshot | null>(null);
  const [fps, setFps] = useState(0);
  const [resLabel, setResLabel] = useState('');
  const [isRecordingTest, setIsRecordingTest] = useState(false);
  const [recordedCount, setRecordedCount] = useState(0);

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const flashTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const eventsRef = useRef<RoundEvent[]>([]);
  const punchTrackerRef = useRef<PunchTracker>(new PunchTracker());
  const guardReturnRef = useRef<GuardReturnTracker>(new GuardReturnTracker());
  const stanceRef = useRef<Stance>(stance);
  const poseTrackerRef = useRef<PoseTracker>(new PoseTracker());
  const smootherRef = useRef<LandmarkSmoother>(new LandmarkSmoother(4));
  const presenceRef = useRef<PersonPresenceTracker>(new PersonPresenceTracker(1000));
  const fpsMonitorRef = useRef<FpsMonitor>(new FpsMonitor(0, 15, 2000));
  const recorderRef = useRef<LandmarkRecorder>(new LandmarkRecorder());
  const wakeLockRef = useRef<ScreenWakeLock>(new ScreenWakeLock());
  const rafRef = useRef<number | null>(null);
  const elapsedRef = useRef(0);
  const finishingRef = useRef(false);
  const personPausedRef = useRef(false);
  const gateRef = useRef<FaultGate>(new FaultGate(1, 0));
  const engineRef = useRef<FormEngine | null>(null);
  const coachRef = useRef<FixCoach>(new FixCoach());
  const lastHudMsRef = useRef(0);
  const lastFramingSpeechMsRef = useRef(-Infinity);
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

  // Draw skeleton on canvas — offending joints and attached bones turn bright red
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

  const startCamera = async (mode: 'user' | 'environment' = facingMode): Promise<boolean> => {
    setCameraError(null);
    stopCamera();
    try {
      const stream = await openBestCameraStream(mode);
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play();
        const w = videoRef.current.videoWidth || 640;
        const h = videoRef.current.videoHeight || 480;
        fpsMonitorRef.current.setTierForWidth(w);
        setResLabel(`${w}x${h}`);
        setCameraActive(true);
        return true;
      }
      return false;
    } catch (err) {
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
    const next = facingMode === 'user' ? 'environment' : 'user';
    setFacingMode(next);
    if (cameraActive) {
      await startCamera(next);
    }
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

  useEffect(() => {
    phaseRef.current = phase;
  }, [phase]);

  const handleToggleStance = (next: Stance) => {
    setStance(next);
    stanceRef.current = next;
    saveStance(next);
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
        const blob = new Blob([recorderRef.current.toJSON()], { type: 'application/json' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `roundone-landmarks-${Date.now()}.json`;
        a.click();
        URL.revokeObjectURL(url);
      }
    }
  };

  // Start the camera framing -> calibration -> 3-minute round pipeline (called after DrillDemo or Skip)
  const beginCameraFlow = async () => {
    setIsStarting(true);
    setLoadStage('Opening camera...');
    setLoadProgress(10);
    const ok = cameraActive || (await startCamera(facingMode));
    if (ok) {
      try {
        await poseTrackerRef.current.init((stage, pct) => {
          setLoadStage(stage);
          setLoadProgress(pct);
        });
      } catch (err) {
        console.error('Pose model load error:', err);
        setCameraError('Could not load the on-device pose model. Use Demo Mode, or reload and try again.');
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
      engineRef.current = new FormEngine(baseline, stanceRef.current);
      elapsedRef.current = 0;
      roundStartMsRef.current = performance.now();
      setTimeLeft(CAMERA_ROUND_SEC);
      setPhase('running');
      phaseRef.current = 'running';
      setIsRunning(true);
      playRoundBell();
      speakCue(UI_COPY[langRef.current].boxCue, voiceFileForCue('box', langRef.current));

      timerRef.current = setInterval(() => {
        if (personPausedRef.current) return;
        elapsedRef.current += 1;
        const remaining = Math.max(0, CAMERA_ROUND_SEC - elapsedRef.current);
        setTimeLeft(remaining);
        if (remaining === 10) {
          playWarningBeep();
          triggerFaultFlash('10 SECONDS LEFT', 'Strong finish!');
        }
        if (remaining <= 0) finishWorkout();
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
        const rawLandmarks = poseTrackerRef.current.detect(video, nowMs);
        const dims = { width: video.videoWidth || 640, height: video.videoHeight || 480 };

        const fpsSample = fpsMonitorRef.current.tick(nowMs);
        if (debugMode && nowMs - lastHudMsRef.current >= 250) {
          setFps(fpsSample.fps);
        }
        if (fpsSample.shouldDowngrade && fpsSample.nextTier) {
          void downgradeCameraResolution(fpsSample.nextTier.width, fpsSample.nextTier.height);
        }

        const smoothed = rawLandmarks ? smootherRef.current.smooth(rawLandmarks) : null;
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

        if (phaseRef.current === 'framing') {
          if (smoothed) drawSkeleton(smoothed, new Set(), dims);
          const f = checkFraming(smoothed, dims.width, dims.height);
          setFraming(f);
          if (f.speech && nowMs - lastFramingSpeechMsRef.current >= 3500) {
            lastFramingSpeechMsRef.current = nowMs;
            const localizedFraming =
              f.status === 'too_close'
                ? UI_COPY[langRef.current].stepBack
                : f.status === 'too_far'
                  ? UI_COPY[langRef.current].comeCloser
                  : f.speech;
            const framingFile =
              f.status === 'too_close'
                ? voiceFileForCue('step_back', langRef.current)
                : f.status === 'too_far'
                  ? voiceFileForCue('come_closer', langRef.current)
                  : undefined;
            speakCue(localizedFraming, framingFile);
          }
          if (f.green) {
            framingOkSinceRef.current ??= nowMs;
            if (nowMs - framingOkSinceRef.current >= 800) {
              setPhase('calibrating');
              phaseRef.current = 'calibrating';
              calibrator.reset();
              speakCue(UI_COPY[langRef.current].calibratingCue, voiceFileForCue('calibrating', langRef.current));
            }
          } else {
            framingOkSinceRef.current = null;
          }
        } else if (phaseRef.current === 'calibrating') {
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
        } else if (smoothed && !presence.paused) {
          processFrame(smoothed, (nowMs - roundStartMsRef.current) / 1000, dims);
        }
      }
      rafRef.current = requestAnimationFrame(loop);
    };
    rafRef.current = requestAnimationFrame(loop);
  };

  // Free forever voice-guided round (no camera AI score) when 30-day trial has ended
  const beginFreeVoiceRound = () => {
    void wakeLockRef.current.acquire();
    elapsedRef.current = 0;
    setTimeLeft(CAMERA_ROUND_SEC);
    setFreeVoiceActive(true);
    setPhase('running');
    phaseRef.current = 'running';
    setIsRunning(true);
    playRoundBell();
    speakCue(UI_COPY[langRef.current].boxCue, voiceFileForCue('box', langRef.current));

    const voiceKeys: FixKey[] = ['hands', 'elbows', 'chin', 'jab_reach', 'cross_hip', 'guard_return'];
    timerRef.current = setInterval(() => {
      elapsedRef.current += 1;
      const elapsed = elapsedRef.current;
      const remaining = Math.max(0, CAMERA_ROUND_SEC - elapsed);
      setTimeLeft(remaining);
      if (remaining === 10) {
        playWarningBeep();
        triggerFaultFlash('10 SECONDS LEFT', 'Strong finish!');
      } else if (remaining > 10 && elapsed % 15 === 0) {
        const key = voiceKeys[Math.floor(elapsed / 15) % voiceKeys.length];
        speakCue(speechForFix(key, langRef.current), voiceFileForFix(key, langRef.current));
      }
      if (remaining <= 0) {
        void finishWorkout();
      }
    }, 1000);
  };

  // Handle tapping Start
  const handleStartWorkout = async () => {
    if (!demoMode && !aiCameraLocked && !consentGiven) return;
    eventsRef.current = [];
    punchTrackerRef.current = new PunchTracker();
    guardReturnRef.current.reset();
    smootherRef.current.reset();
    presenceRef.current.reset();
    fpsMonitorRef.current.reset();
    finishingRef.current = false;
    personPausedRef.current = false;
    elapsedRef.current = 0;
    framingOkSinceRef.current = null;
    setFreeVoiceActive(false);
    setPunchCount(0);
    setSnapshot(null);
    setFaultFlash(null);
    setCalibMsg(null);
    setCalibProgress(0);
    setFraming(null);
    setPersonPaused(false);
    setCameraError(null);

    if (demoMode) {
      // Demo Mode: jump straight into 60 s synthetic replay (jury fallback)
      void wakeLockRef.current.acquire();
      gateRef.current = new FaultGate(1, 0);
      coachRef.current = new FixCoach();
      engineRef.current = new FormEngine(null, stanceRef.current);
      setTimeLeft(DEMO_ROUND_SEC);
      setPhase('running');
      phaseRef.current = 'running';
      setIsRunning(true);
      playRoundBell();
      speakCue(UI_COPY[langRef.current].boxCue, voiceFileForCue('box', langRef.current));

      timerRef.current = setInterval(() => {
        elapsedRef.current += 1;
        const elapsed = elapsedRef.current;
        const remaining = Math.max(0, DEMO_ROUND_SEC - elapsed);
        setTimeLeft(remaining);
        if (remaining === 10) {
          playWarningBeep();
          triggerFaultFlash('10 SECONDS LEFT', 'Strong finish!');
        }
        const frame = demoFrames[Math.min(demoFrames.length - 1, elapsed - 1)];
        if (frame && frame.landmarks) processFrame(frame.landmarks as LandmarkList, elapsed);
        if (elapsed >= DEMO_ROUND_SEC) finishWorkout();
      }, 1000);
      return;
    }

    // Real camera mode: play Jab-Cross DrillDemo once with voice (plus Skip button), then camera -> framing -> calibrate -> 3:00 round
    setTimeLeft(CAMERA_ROUND_SEC);
    setIsRunning(true);
    setPhase('demo_intro');
    phaseRef.current = 'demo_intro';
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

    const activeArms = snap?.activeArms ?? { L: false, R: false };
    const punches = punchTrackerRef.current.update(landmarks);
    if (demoMode) setPunchCount((prev) => (prev === punches ? prev : punches));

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

    // Turn only the offending joint(s) and their connected bones red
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
      if (!demoMode) {
        const n = snap.jabs + snap.crosses + snap.hooks + snap.uppercuts;
        setPunchCount((prev) => (prev === n ? prev : n));
      }
      if (nowMs - lastHudMsRef.current >= 120 || snap.punch) {
        lastHudMsRef.current = nowMs;
        setSnapshot(snap);
      }
      // Flash fault name on screen at the exact moment voice speaks the fix (max 1 every 4 s)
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

    if (phaseRef.current === 'demo_intro' || phaseRef.current === 'calibrating' || phaseRef.current === 'framing') {
      stopLoops();
      stopCamera();
      setIsRunning(false);
      setPhase('idle');
      phaseRef.current = 'idle';
      setFraming(null);
      setPersonPaused(false);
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
    setFaultFlash(null);
    stopCamera();
    const c = canvasRef.current;
    c?.getContext('2d')?.clearRect(0, 0, c.width, c.height);
    playRoundBell();
    speakCue(UI_COPY[langRef.current].timeCue, voiceFileForCue('time', langRef.current));

    if (freeVoiceActive) {
      setFreeVoiceActive(false);
      return;
    }

    setIsSubmitting(true);

    const review = await dataService.submitRoundReview({
      durationSec: demoMode ? DEMO_ROUND_SEC : Math.max(1, elapsedRef.current),
      punchCount: demoMode
        ? punchTrackerRef.current.getCount() || punchCount || 52
        : (engineRef.current
          ? engineRef.current.summary().jab_count +
            engineRef.current.summary().cross_count +
            engineRef.current.summary().hook_count +
            engineRef.current.summary().uppercut_count
          : punchTrackerRef.current.getCount()),
      events: eventsRef.current,
      language: langRef.current,
    });

    setIsSubmitting(false);
    const camera = !demoMode && engineRef.current ? engineRef.current.summary() : undefined;
    onFinishRound(camera && camera.frames_scored > 0 ? { ...review, camera } : review);
  };

  const mirror = !demoMode && facingMode === 'user';

  return (
    <div style={{ padding: '16px 16px 90px 16px', maxWidth: '480px', margin: '0 auto' }}>
      {/* Top Bar */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '12px', gap: '8px' }}>
        <h2 style={{ fontSize: '20px', fontWeight: 800, margin: 0, letterSpacing: '-0.01em' }}>
          LIVE <span style={{ color: '#ff3b30' }}>COACH</span>
        </h2>
        <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
          {!demoMode && !aiCameraLocked && (
            <button
              onClick={handleSwitchCamera}
              aria-label="Switch camera"
              data-testid="switch-camera"
              style={{
                minHeight: '44px',
                minWidth: '44px',
                padding: '6px 10px',
                borderRadius: '8px',
                border: '1px solid #323242',
                backgroundColor: '#181822',
                color: '#fff',
                fontSize: '12px',
                fontWeight: 700,
                display: 'flex',
                alignItems: 'center',
                gap: '4px',
                cursor: 'pointer',
              }}
            >
              <RefreshCw size={14} />
              {facingMode === 'user' ? 'Front' : 'Back'}
            </button>
          )}
          <span
            style={{
              fontSize: '11px',
              backgroundColor: aiCameraLocked ? '#2b1414' : '#1f1915',
              color: aiCameraLocked ? '#ff9995' : '#ff9500',
              padding: '4px 8px',
              borderRadius: '6px',
              fontWeight: 700,
            }}
          >
            {demoMode ? 'DEMO' : aiCameraLocked ? 'PRO LOCK' : (cameraActive ? 'LIVE' : 'READY')}
          </span>
        </div>
      </div>

      {/* Stance Toggle (Orthodox / Southpaw) */}
      {!isRunning && (
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            backgroundColor: '#121217',
            border: '1px solid #23232c',
            borderRadius: '10px',
            padding: '6px 10px',
            marginBottom: '10px',
          }}
        >
          <span style={{ fontSize: '12px', fontWeight: 700, color: '#a1a1aa' }}>STANCE</span>
          <div style={{ display: 'flex', gap: '6px' }}>
            {(['orthodox', 'southpaw'] as Stance[]).map((s) => (
              <button
                key={s}
                onClick={() => handleToggleStance(s)}
                data-testid={`stance-${s}`}
                style={{
                  minHeight: '44px',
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

      {/* Voice Coach Setting (Female / Male + Play sample) */}
      {!isRunning && (
        <VoiceCoachSetting
          voiceCoach={activeVoiceCoach}
          language={language}
          onChangeVoiceCoach={handleVoiceCoachChange}
        />
      )}

      {/* Pre-round Jab-Cross DrillDemo (plays once with voice, with Skip demo button) */}
      {phase === 'demo_intro' && (
        <div data-testid="pre-round-demo">
          <DrillDemo
            title="Watch once before you box: Jab-Cross"
            intervalMs={2600}
            playOnce
            initialVoiceOn
            voiceCoach={activeVoiceCoach}
            language={language}
            onComplete={() => {
              if (aiCameraLocked) {
                beginFreeVoiceRound();
              } else {
                void beginCameraFlow();
              }
            }}
            onSkip={() => {
              if (aiCameraLocked) {
                beginFreeVoiceRound();
              } else {
                void beginCameraFlow();
              }
            }}
          />
        </div>
      )}

      {/* Main Viewport / Camera Box */}
      <div
        style={{
          display: phase === 'demo_intro' ? 'none' : 'flex',
          position: 'relative',
          width: '100%',
          aspectRatio: '3/4',
          backgroundColor: '#050508',
          borderRadius: '16px',
          overflow: 'hidden',
          border: '1px solid #282834',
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
            display: !demoMode && cameraActive ? 'block' : 'none',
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
        {debugMode && isRunning && !demoMode && (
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
              {loadStage || 'Preparing on-device coach...'}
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

        {/* Framing Guide Outline Overlay */}
        {isRunning && phase === 'framing' && (
          <div
            data-testid="framing-guide"
            style={{
              position: 'absolute',
              inset: 0,
              pointerEvents: 'none',
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              justifyContent: 'center',
              zIndex: 11,
            }}
          >
            <svg viewBox="0 0 240 320" style={{ width: '82%', height: '82%' }}>
              <ellipse
                cx="120"
                cy="62"
                rx="26"
                ry="32"
                fill="none"
                stroke={framing?.green ? '#34c759' : '#ff9500'}
                strokeWidth="3"
                strokeDasharray={framing?.green ? undefined : '8 6'}
              />
              <path
                d="M 65 110 Q 120 96 175 110 L 185 210 L 160 215 L 154 148 L 150 285 L 90 285 L 86 148 L 80 215 L 55 210 Z"
                fill="none"
                stroke={framing?.green ? '#34c759' : '#ff9500'}
                strokeWidth="3"
                strokeDasharray={framing?.green ? undefined : '8 6'}
              />
            </svg>
            <div
              style={{
                position: 'absolute',
                bottom: '16px',
                left: '16px',
                right: '16px',
                backgroundColor: 'rgba(0,0,0,0.82)',
                border: `1px solid ${framing?.green ? '#34c759' : '#ff9500'}`,
                color: framing?.green ? '#34c759' : '#fff',
                borderRadius: '10px',
                padding: '10px 12px',
                fontSize: '15px',
                fontWeight: 700,
                textAlign: 'center',
              }}
            >
              {framing?.message ?? 'Step inside the outline.'}
            </div>
          </div>
        )}

        {/* Placeholder when idle (or Pro lock screen after day 30) */}
        {!isRunning && !isStarting && (
          aiCameraLocked ? (
            <div
              data-testid="day31-pro-screen"
              style={{
                textAlign: 'center',
                padding: '24px 20px',
                zIndex: 2,
                maxWidth: '320px',
              }}
            >
              <div
                style={{
                  width: '56px',
                  height: '56px',
                  borderRadius: '50%',
                  backgroundColor: '#2b1414',
                  border: '1px solid #632222',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  margin: '0 auto 14px auto',
                }}
              >
                <Lock size={26} color="#ff453a" />
              </div>
              <div style={{ fontSize: '11px', fontWeight: 800, color: '#ffb800', letterSpacing: '0.06em', marginBottom: '6px' }}>
                30-DAY AI TRIAL ENDED
              </div>
              <h3 style={{ fontSize: '20px', fontWeight: 900, margin: '0 0 8px 0', color: '#fff' }}>
                AI Camera Score Requires Pro
              </h3>
              <p style={{ fontSize: '13px', color: '#a1a1aa', margin: '0 0 16px 0', lineHeight: 1.45 }}>
                Unlock live pose scoring and red-joint fault alerts with AI Coach Pro (₹199/mo or ₹1,499/yr).
              </p>
              {onOpenPlans && (
                <button
                  type="button"
                  onClick={onOpenPlans}
                  data-testid="live-upgrade-pro-btn"
                  className="touch-target"
                  style={{
                    width: '100%',
                    minHeight: '48px',
                    backgroundColor: '#ff3b30',
                    color: '#fff',
                    border: 'none',
                    borderRadius: '12px',
                    fontSize: '14px',
                    fontWeight: 900,
                    cursor: 'pointer',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: '8px',
                    marginBottom: '12px',
                  }}
                >
                  <Crown size={17} />
                  View Plans &amp; Unlock Pro
                </button>
              )}
              <p style={{ fontSize: '12px', color: '#34c759', margin: 0, fontWeight: 700 }}>
                Workout timer, demos &amp; voice coaching still work free below.
              </p>
            </div>
          ) : (
            <div style={{ textAlign: 'center', padding: '24px', zIndex: 1 }}>
              <Camera size={48} color="#484856" style={{ marginBottom: '12px' }} />
              <h3 style={{ fontSize: '18px', fontWeight: 700, margin: '0 0 6px 0' }}>
                {demoMode ? 'Demo Mode Active' : 'Camera Ready'}
              </h3>
              <p style={{ fontSize: '13px', color: '#8e8e93', margin: 0, maxWidth: '280px' }}>
                {demoMode
                  ? 'Replays a 60-second synthetic sparring round with live red-joint fault detection and spoken cues.'
                  : 'Prop phone at chest height 2–3 m away. Video never leaves this phone.'}
              </p>
            </div>
          )
        )}

        {/* Free Voice Workout center display (when running on Day 31 without camera) */}
        {isRunning && phase === 'running' && freeVoiceActive && (
          <div
            data-testid="free-voice-workout-panel"
            style={{ textAlign: 'center', padding: '24px 20px', zIndex: 2 }}
          >
            <Volume2 size={44} color="#34c759" style={{ marginBottom: '10px' }} />
            <div style={{ fontSize: '12px', fontWeight: 800, color: '#34c759', letterSpacing: '0.06em', marginBottom: '6px' }}>
              FREE VOICE WORKOUT ACTIVE
            </div>
            <div style={{ fontSize: '20px', fontWeight: 900, color: '#fff', marginBottom: '6px' }}>
              {audioCue}
            </div>
            <p style={{ fontSize: '12px', color: '#a1a1aa', margin: 0, maxWidth: '260px' }}>
              Round timer and spoken boxing cues stay free forever.
            </p>
          </div>
        )}

        {/* Fault Name Flash Banner — synchronized with spoken correction */}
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

        {/* Person Lost > 1 s Pause Banner */}
        {isRunning && !demoMode && phase === 'running' && personPaused && (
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

        {/* Big Round Timer & Live Punch Counter (readable from 2 m away) */}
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

        {/* Live form score HUD (or Pro upgrade strip during Day-31 free voice round) */}
        {isRunning && phase === 'running' && (
          freeVoiceActive ? (
            <div
              data-testid="camera-score-pro-banner"
              style={{
                position: 'absolute',
                bottom: '12px',
                left: '12px',
                right: '12px',
                backgroundColor: 'rgba(31, 19, 20, 0.94)',
                border: '1px solid #632222',
                borderRadius: '12px',
                padding: '10px 12px',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: '10px',
                zIndex: 10,
              }}
            >
              <div style={{ fontSize: '12px', color: '#ffb3b0', lineHeight: 1.35 }}>
                <strong style={{ color: '#fff' }}>Camera score requires Pro.</strong> Voice round stays free.
              </div>
              {onOpenPlans && (
                <button
                  type="button"
                  onClick={onOpenPlans}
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
                  View Plans
                </button>
              )}
            </div>
          ) : (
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
                gap: '12px',
                alignItems: 'center',
                zIndex: 10,
              }}
            >
              <div style={{ textAlign: 'center', minWidth: '68px' }}>
                <div data-testid="form-score" style={{ fontSize: '42px', fontWeight: 900, lineHeight: 1, color: '#fff' }}>
                  {snapshot ? snapshot.score : '--'}
                </div>
                <div style={{ fontSize: '9px', fontWeight: 800, color: '#ff9500', letterSpacing: '0.04em' }}>
                  FORM &bull; ESTIMATE
                </div>
              </div>
              <div style={{ flex: 1 }}>
                <FormBars
                  compact
                  guard={snapshot ? snapshot.guard : null}
                  jab={snapshot ? snapshot.jab : null}
                  cross={snapshot ? snapshot.cross : null}
                />
              </div>
            </div>
          )
        )}
      </div>

      {/* Debug: Record Test Landmark Stream (only with ?debug=1) */}
      {debugMode && !demoMode && (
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
          <span style={{ fontSize: '12px', color: '#a1a1aa' }}>
            Debug landmarks only (no video): {recordedCount} frames
          </span>
          <button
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

      {/* Camera Error Alert */}
      {cameraError && (
        <div
          style={{
            marginTop: '12px',
            backgroundColor: '#2b1414',
            border: '1px solid #632222',
            padding: '12px',
            borderRadius: '10px',
            display: 'flex',
            alignItems: 'flex-start',
            gap: '10px',
          }}
        >
          <AlertTriangle size={18} color="#ff453a" style={{ flexShrink: 0, marginTop: '2px' }} />
          <div>
            <div style={{ fontSize: '13px', fontWeight: 700, color: '#ff9995' }}>Camera Notice</div>
            <div style={{ fontSize: '12px', color: '#d1b2b2', marginTop: '2px' }}>{cameraError}</div>
          </div>
        </div>
      )}

      {/* Consent Checkbox (only needed when camera pose tracking is unlocked) */}
      {!demoMode && !aiCameraLocked && !isRunning && (
        <div
          style={{
            marginTop: '14px',
            display: 'flex',
            alignItems: 'center',
            gap: '10px',
            backgroundColor: '#121217',
            padding: '10px 14px',
            borderRadius: '10px',
            border: '1px solid #23232c',
          }}
        >
          <input
            id="camera-consent"
            type="checkbox"
            checked={consentGiven}
            onChange={(e) => setConsentGiven(e.target.checked)}
            style={{ width: '20px', height: '20px', accentColor: '#ff3b30', cursor: 'pointer' }}
          />
          <label htmlFor="camera-consent" style={{ fontSize: '12px', color: '#a1a1aa', cursor: 'pointer' }}>
            I grant camera access. Camera video never leaves this phone (processed purely on-device).
          </label>
        </div>
      )}

      {/* Action Controls */}
      <div style={{ marginTop: '16px', display: 'flex', gap: '10px' }}>
        {!isRunning ? (
          <button
            onClick={handleStartWorkout}
            disabled={isStarting || (!demoMode && !aiCameraLocked && !consentGiven)}
            className="touch-target"
            data-testid="live-start-btn"
            style={{
              flex: 1,
              minHeight: '48px',
              backgroundColor: (!demoMode && !aiCameraLocked && !consentGiven) ? '#3a3a44' : '#ff3b30',
              color: '#fff',
              border: 'none',
              borderRadius: '12px',
              fontSize: '16px',
              fontWeight: 800,
              cursor: (!demoMode && !aiCameraLocked && !consentGiven) ? 'not-allowed' : 'pointer',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: '8px',
            }}
          >
            <Play size={18} fill="#fff" />
            {isStarting
              ? 'LOADING POSE MODEL...'
              : demoMode
                ? 'START DEMO ROUND (1:00)'
                : aiCameraLocked
                  ? 'START FREE VOICE ROUND (3:00)'
                  : 'START ROUND (3:00)'}
          </button>
        ) : (
          <button
            onClick={finishWorkout}
            disabled={isSubmitting}
            className="touch-target"
            style={{
              flex: 1,
              minHeight: '48px',
              backgroundColor: '#32323e',
              color: '#ff453a',
              border: '1px solid #ff453a',
              borderRadius: '12px',
              fontSize: '16px',
              fontWeight: 800,
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: '8px',
            }}
          >
            {isSubmitting
              ? 'ANALYZING ROUND...'
              : phase === 'demo_intro' || phase === 'calibrating' || phase === 'framing'
                ? 'CANCEL'
                : freeVoiceActive
                  ? 'END FREE VOICE ROUND'
                  : 'STOP & SCORE ROUND'}
            <ArrowRight size={18} />
          </button>
        )}
      </div>

      {/* Demo Mode switcher */}
      <div style={{ marginTop: '12px', textAlign: 'center' }}>
        <button
          onClick={() => {
            if (!isRunning) {
              const next = !demoMode;
              setDemoMode(next);
              setTimeLeft(next ? DEMO_ROUND_SEC : CAMERA_ROUND_SEC);
            }
          }}
          disabled={isRunning}
          style={{
            minHeight: '44px',
            background: 'none',
            border: 'none',
            color: '#8e8e93',
            fontSize: '12px',
            textDecoration: 'underline',
            cursor: 'pointer',
          }}
        >
          {demoMode ? 'Switch to Real Camera Mode' : 'Switch to Synthetic Demo Mode (No Camera Needed)'}
        </button>
      </div>
    </div>
  );
};
