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
  RotateCcw,
  SkipForward,
  Trophy,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import {
  DAY_1_WORKOUT,
  WorkoutSegment,
  WORKOUT_CUES,
  getCurrentMove,
  getWorkoutTotalSeconds,
  resolvePublicUrl,
} from '../data/workouts';
import { AudioQueue, loadVoiceCoach, voiceFileForFix } from '../lib/audioQueue';
import { Language, speechForFix, speechLocale } from '../lib/i18n';
import { RoundIntro } from '../components/RoundIntro';
import { FormBars } from '../components/FormBars';
import { formatRoundTimer, playRoundBell, playWarningBeep } from '../live/audio';
import { FixCoach, FormEngine, FormSnapshot } from '../live/formScore';
import { PoseTracker } from '../live/poseTracker';
import { Stance, loadStance, saveStance } from '../live/reference';
import {
  LandmarkSmoother,
  classifyCameraError,
  isLandmarkVisible,
  openBestCameraStream,
} from '../live/tracking';
import { LandmarkList, POSE_INDEX } from '../live/types';
import { toCanvasPoint } from '../live/overlay';
import { ScreenWakeLock } from '../live/wakeLock';
import { PlanStatus } from '../lib/plan';

export interface WorkoutScreenProps {
  language?: Language;
  planStatus?: PlanStatus;
  onBackHome?: () => void;
  onOpenPlans?: () => void;
}

type WorkoutPhase = 'overview' | 'intro' | 'active' | 'complete';

interface RoundScoreSummary {
  segmentName: string;
  score: number;
  punches: number;
}

const SEGMENTS = DAY_1_WORKOUT.segments;
const TOTAL_DURATION_SEC = getWorkoutTotalSeconds(DAY_1_WORKOUT);

const KIND_COLOR: Record<WorkoutSegment['kind'], string> = {
  warmup: '#ff9500',
  round: '#ff3b30',
  rest: '#34c759',
  cooldown: '#5e9eff',
};

export const WorkoutScreen: React.FC<WorkoutScreenProps> = ({
  language = 'en',
  planStatus,
  onBackHome,
  onOpenPlans,
}) => {
  const aiCameraLocked = Boolean(planStatus?.isDay31Locked);
  const [phase, setPhase] = useState<WorkoutPhase>('overview');
  const [segmentIndex, setSegmentIndex] = useState(0);
  const [timeLeft, setTimeLeft] = useState(SEGMENTS[0].durationSec);
  const [isPaused, setIsPaused] = useState(false);
  const [muted, setMuted] = useState(false);
  const [lastCue, setLastCue] = useState<string>('Tap Start Day 1 to enable coach voice');

  // Optional live camera scoring (only used during boxing rounds)
  const [useCameraForRounds, setUseCameraForRounds] = useState(false);
  const [stance, setStance] = useState<Stance>(() => loadStance());
  const [cameraActive, setCameraActive] = useState(false);
  const [cameraLoading, setCameraLoading] = useState(false);
  const [cameraStage, setCameraStage] = useState('');
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [snapshot, setSnapshot] = useState<FormSnapshot | null>(null);
  const [punchCount, setPunchCount] = useState(0);
  const [roundScores, setRoundScores] = useState<RoundScoreSummary[]>([]);

  // Looping reference frame index when boxing a round with camera OFF
  const [refFrameIdx, setRefFrameIdx] = useState(0);
  const [missingRefImg, setMissingRefImg] = useState<Record<string, boolean>>({});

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
  const engineRef = useRef<FormEngine | null>(null);
  const coachRef = useRef<FixCoach>(new FixCoach());
  const wakeLockRef = useRef<ScreenWakeLock>(new ScreenWakeLock());
  const rafRef = useRef<number | null>(null);
  const roundStartMsRef = useRef(0);
  const lastHudMsRef = useRef(0);
  const tenSecSpokenRef = useRef(false);
  const langRef = useRef<Language>(language);
  langRef.current = language;
  const stanceRef = useRef<Stance>(stance);
  stanceRef.current = stance;
  const mutedRef = useRef(muted);
  mutedRef.current = muted;
  const cameraActiveRef = useRef(false);

  const currentSegment = SEGMENTS[segmentIndex] ?? SEGMENTS[0];
  const nextSegment = segmentIndex + 1 < SEGMENTS.length ? SEGMENTS[segmentIndex + 1] : null;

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
    setCameraActive(false);
    setCameraLoading(false);
    setCameraStage('');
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
    setCameraError(null);
    setCameraLoading(true);
    setCameraStage('Opening camera...');
    setSnapshot(null);
    setPunchCount(0);

    try {
      const stream = await openBestCameraStream('user');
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
      engineRef.current = new FormEngine(null, stanceRef.current);
      coachRef.current = new FixCoach();
      roundStartMsRef.current = performance.now();
      lastHudMsRef.current = 0;
      cameraActiveRef.current = true;
      setCameraActive(true);
      setCameraLoading(false);
      setCameraStage('');

      const loop = () => {
        if (!cameraActiveRef.current) return;
        const video = videoRef.current;
        if (video) {
          const nowMs = performance.now();
          const raw = poseTrackerRef.current.detect(video, nowMs);
          if (raw) {
            const smoothed = smootherRef.current.smooth(raw);
            const dims = { width: video.videoWidth || 640, height: video.videoHeight || 480 };
            drawSkeleton(smoothed, dims);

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
        rafRef.current = requestAnimationFrame(loop);
      };
      rafRef.current = requestAnimationFrame(loop);
    } catch (err) {
      stopCameraPipeline();
      setCameraError(classifyCameraError(err));
    }
  }, [drawSkeleton, stopCameraPipeline]);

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

  // Loop the reference frames slowly while boxing a round with camera OFF (or locked after day 30)
  useEffect(() => {
    if (phase !== 'active' || currentSegment.demo.type !== 'frames' || (!aiCameraLocked && useCameraForRounds)) return;
    const count = currentSegment.demo.frames.length;
    if (count <= 1) return;
    setRefFrameIdx(0);
    const id = setInterval(() => {
      setRefFrameIdx((prev) => (prev + 1) % count);
    }, 2400);
    return () => clearInterval(id);
  }, [phase, currentSegment, useCameraForRounds, aiCameraLocked]);

  const recordRoundCameraStats = useCallback((seg: WorkoutSegment) => {
    if (!seg.supportsCamera || !engineRef.current) return;
    const stats = engineRef.current.summary();
    if (stats.frames_scored > 0) {
      const punches = stats.jab_count + stats.cross_count + stats.hook_count + stats.uppercut_count;
      setRoundScores((prev) => [...prev, { segmentName: seg.name, score: stats.avg_form_score, punches }]);
    }
    engineRef.current = null;
  }, []);

  const beginActiveSegment = useCallback(
    (idx: number) => {
      const seg = SEGMENTS[idx];
      if (!seg) return;
      tenSecSpokenRef.current = false;
      setSegmentIndex(idx);
      setTimeLeft(seg.durationSec);
      setIsPaused(false);
      setCameraError(null);
      setSnapshot(null);
      setPunchCount(0);
      setPhase('active');

      void wakeLockRef.current.acquire();
      if (seg.kind === 'round' && !mutedRef.current) {
        playRoundBell();
      }
      audioQueueRef.current?.enqueue({
        file: seg.voiceStart.audio,
        text: seg.voiceStart.text,
        kind: 'cue',
        locale: speechLocale(langRef.current),
      });
    },
    [],
  );

  const advanceAfterSegment = useCallback(
    (completedIdx: number) => {
      const completedSeg = SEGMENTS[completedIdx];
      if (completedSeg?.supportsCamera) {
        recordRoundCameraStats(completedSeg);
      }
      stopCameraPipeline();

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
        return;
      }

      const next = SEGMENTS[nextIdx];
      if (next.kind === 'rest') {
        // Rest auto-starts right after a boxing round so the boxer does not need to walk to the phone
        beginActiveSegment(nextIdx);
      } else {
        setSegmentIndex(nextIdx);
        setTimeLeft(next.durationSec);
        setIsPaused(false);
        setCameraError(null);
        setPhase('intro');
      }
    },
    [beginActiveSegment, recordRoundCameraStats, stopCameraPipeline],
  );

  // Main 1-second workout countdown timer
  useEffect(() => {
    if (phase !== 'active' || isPaused) return;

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
          // Defer transition outside state updater
          setTimeout(() => {
            advanceAfterSegment(segmentIndex);
          }, 0);
        }
        return next;
      });
    }, 1000);

    return () => clearInterval(id);
  }, [phase, isPaused, segmentIndex, advanceAfterSegment]);

  // Tap handlers (unlock audio queue strictly on user gesture)
  const handleStartDay1 = () => {
    audioQueueRef.current?.unlock();
    audioQueueRef.current?.reset();
    setRoundScores([]);
    setSegmentIndex(0);
    setTimeLeft(SEGMENTS[0].durationSec);
    setIsPaused(false);
    setCameraError(null);
    setPhase('intro');
  };

  const handleStartCurrentIntro = () => {
    audioQueueRef.current?.unlock();
    beginActiveSegment(segmentIndex);
  };

  const handleSkipCurrent = () => {
    audioQueueRef.current?.unlock();
    audioQueueRef.current?.stop();
    advanceAfterSegment(segmentIndex);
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

  const handleExitToOverview = () => {
    audioQueueRef.current?.stop();
    stopCameraPipeline();
    void wakeLockRef.current.release();
    setPhase('overview');
    setSegmentIndex(0);
    setTimeLeft(SEGMENTS[0].durationSec);
    setIsPaused(false);
    setCameraError(null);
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
            DAY 1 <span style={{ color: '#ff3b30' }}>WORKOUT</span>
          </h2>
          <div style={{ fontSize: '11px', color: '#8e8e93' }}>
            Guided 13-min session &bull; {SEGMENTS.length} segments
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
              onClick={handleExitToOverview}
              aria-label="Exit workout"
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
              {DAY_1_WORKOUT.title}
            </h3>
            <p style={{ fontSize: '13px', color: '#a1a1aa', margin: '0 0 16px 0', lineHeight: 1.45 }}>
              {DAY_1_WORKOUT.subtitle}
            </p>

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
              Start Day 1
            </button>

            {/* Optional Camera Scoring Toggle for Rounds (or Pro gate after day 30) */}
            {aiCameraLocked ? (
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
                  Your 30-day AI Coach trial ended. Warm-up, rounds, cool-down, demos &amp; voice stay free forever.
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
                    Upgrade to AI Coach Pro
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

            {!aiCameraLocked && useCameraForRounds && (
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

          {/* Segment Schedule */}
          <div
            style={{
              backgroundColor: '#131317',
              border: '1px solid #23232e',
              borderRadius: '14px',
              padding: '14px',
            }}
          >
            <div style={{ fontSize: '11px', fontWeight: 800, color: '#8e8e93', letterSpacing: '0.05em', marginBottom: '10px' }}>
              SESSION BREAKDOWN
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
              {SEGMENTS.map((seg, i) => (
                <div
                  key={seg.id}
                  data-testid={`workout-segment-row-${seg.id}`}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: '10px',
                    backgroundColor: '#0e0e14',
                    border: '1px solid #22222d',
                    borderRadius: '10px',
                    padding: '10px 12px',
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
                        {seg.supportsCamera ? 'Optional live camera score' : 'Guided timer · no camera'}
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
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* PHASE 2: SEGMENT INTRO */}
      {phase === 'intro' && (
        <RoundIntro
          segment={currentSegment}
          stepNumber={segmentIndex + 1}
          totalSteps={SEGMENTS.length}
          cameraEnabled={!aiCameraLocked && useCameraForRounds}
          onToggleCamera={currentSegment.supportsCamera && !aiCameraLocked ? setUseCameraForRounds : undefined}
          onStart={handleStartCurrentIntro}
          onSkip={handleSkipCurrent}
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
                fontSize: '72px',
                fontWeight: 900,
                lineHeight: 1,
                letterSpacing: '-0.02em',
                color: timeLeft <= 10 ? '#ff3b30' : '#ffffff',
                margin: '8px 0 10px 0',
                fontVariantNumeric: 'tabular-nums',
              }}
            >
              {formatRoundTimer(timeLeft)}
            </div>

            {timeLeft <= 10 && timeLeft > 0 && (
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

          {/* CARD-BASED SEGMENTS: WARM-UP, REST, COOL-DOWN (never uses camera) */}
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
                <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                  {currentSegment.demo.moves.map((m, i) => {
                    const isCurrent = activeMove?.index === i;
                    const isDone = activeMove ? i < activeMove.index : false;
                    return (
                      <div
                        key={m.name}
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          padding: '8px 10px',
                          borderRadius: '8px',
                          backgroundColor: isCurrent ? '#1e1e2c' : '#0e0e14',
                          border: `1px solid ${isCurrent ? KIND_COLOR[currentSegment.kind] : '#20202b'}`,
                          opacity: isDone ? 0.55 : 1,
                        }}
                      >
                        <span style={{ fontSize: '13px', fontWeight: isCurrent ? 800 : 600, color: '#fff' }}>
                          {isDone ? '✓ ' : `${i + 1}. `}
                          {m.name}
                        </span>
                        <span style={{ fontSize: '11px', fontWeight: 700, color: '#a1a1aa' }}>
                          {formatRoundTimer(m.durationSec)}
                        </span>
                      </div>
                    );
                  })}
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

          {/* BOXING ROUNDS: Optional Live Camera Score OR Looping Visual Reference */}
          {currentSegment.supportsCamera && (
            <div
              style={{
                backgroundColor: '#131317',
                border: '1px solid #262634',
                borderRadius: '14px',
                padding: '14px',
                marginBottom: '12px',
              }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '10px', gap: '8px' }}>
                <span style={{ fontSize: '12px', fontWeight: 800, color: '#e4e4e7' }}>
                  {!aiCameraLocked && useCameraForRounds ? 'LIVE CAMERA SCORE' : 'ROUND FORM GUIDE'}
                </span>
                {aiCameraLocked ? (
                  <button
                    type="button"
                    onClick={onOpenPlans}
                    data-testid="active-camera-pro-pill"
                    style={{
                      minHeight: '36px',
                      padding: '4px 10px',
                      borderRadius: '8px',
                      border: '1px solid #ff3b30',
                      backgroundColor: '#2c1414',
                      color: '#fff',
                      fontSize: '11px',
                      fontWeight: 800,
                      display: 'flex',
                      alignItems: 'center',
                      gap: '5px',
                      cursor: 'pointer',
                    }}
                  >
                    <Crown size={13} color="#ffb800" />
                    Pro Camera Score
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => {
                      setCameraError(null);
                      setUseCameraForRounds((v) => !v);
                    }}
                    data-testid="active-camera-toggle"
                    style={{
                      minHeight: '36px',
                      padding: '4px 10px',
                      borderRadius: '8px',
                      border: `1px solid ${useCameraForRounds ? '#34c759' : '#323244'}`,
                      backgroundColor: useCameraForRounds ? '#102216' : '#1b1b26',
                      color: useCameraForRounds ? '#34c759' : '#e4e4e7',
                      fontSize: '12px',
                      fontWeight: 700,
                      display: 'flex',
                      alignItems: 'center',
                      gap: '6px',
                      cursor: 'pointer',
                    }}
                  >
                    {useCameraForRounds ? <Camera size={14} /> : <CameraOff size={14} />}
                    {useCameraForRounds ? 'Camera On' : 'Turn Camera On'}
                  </button>
                )}
              </div>

              {aiCameraLocked && (
                <div
                  data-testid="workout-score-pro-screen"
                  style={{
                    backgroundColor: '#1f1314',
                    border: '1px solid #632222',
                    borderRadius: '10px',
                    padding: '10px 12px',
                    marginBottom: '10px',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: '10px',
                  }}
                >
                  <div style={{ fontSize: '12px', color: '#ffb3b0', lineHeight: 1.35 }}>
                    <strong style={{ color: '#fff' }}>Camera score locked (Day 31).</strong> Workout timer &amp; voice keep running free.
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
                      Unlock Pro
                    </button>
                  )}
                </div>
              )}

              {!aiCameraLocked && useCameraForRounds ? (
                <div>
                  <div
                    style={{
                      position: 'relative',
                      width: '100%',
                      aspectRatio: '4/3',
                      backgroundColor: '#050508',
                      borderRadius: '12px',
                      overflow: 'hidden',
                      border: '1px solid #262634',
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
                          {cameraStage || 'Starting on-device camera...'}
                        </div>
                        <div style={{ fontSize: '11px', color: '#8e8e93', marginTop: '4px' }}>
                          Video never leaves your phone.
                        </div>
                      </div>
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
                        display: 'flex',
                        alignItems: 'flex-start',
                        gap: '8px',
                        marginBottom: '10px',
                      }}
                    >
                      <AlertTriangle size={16} color="#ff453a" style={{ flexShrink: 0, marginTop: '2px' }} />
                      <div style={{ fontSize: '12px', color: '#ffbbb8' }}>{cameraError}</div>
                    </div>
                  )}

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
                        {snapshot ? snapshot.score : '--'}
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
                        jab={snapshot ? snapshot.jab : null}
                        cross={snapshot ? snapshot.cross : null}
                      />
                    </div>
                  </div>
                </div>
              ) : (
                currentSegment.demo.type === 'frames' && (
                  <div>
                    {(() => {
                      const frame = currentSegment.demo.frames[refFrameIdx % currentSegment.demo.frames.length];
                      const imgUrl = resolvePublicUrl(`drills/${currentSegment.demo.drillId}/${frame.image}`);
                      return (
                        <div
                          style={{
                            position: 'relative',
                            width: '100%',
                            aspectRatio: '16/10',
                            backgroundColor: '#050508',
                            borderRadius: '10px',
                            overflow: 'hidden',
                            border: '1px solid #242430',
                            marginBottom: '10px',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                          }}
                        >
                          {missingRefImg[frame.image] ? (
                            <span style={{ fontSize: '13px', color: '#8e8e93' }}>{frame.caption}</span>
                          ) : (
                            <img
                              src={imgUrl}
                              alt={frame.caption}
                              onError={() => setMissingRefImg((prev) => ({ ...prev, [frame.image]: true }))}
                              style={{ width: '100%', height: '100%', objectFit: 'contain' }}
                            />
                          )}
                          <span
                            style={{
                              position: 'absolute',
                              bottom: '8px',
                              left: '8px',
                              backgroundColor: 'rgba(0,0,0,0.78)',
                              color: '#fff',
                              fontSize: '12px',
                              fontWeight: 800,
                              padding: '3px 8px',
                              borderRadius: '6px',
                            }}
                          >
                            {frame.caption}
                          </span>
                        </div>
                      );
                    })()}
                    <p style={{ margin: 0, fontSize: '13px', color: '#d1d1d6', lineHeight: 1.45 }}>
                      {currentSegment.instructions}
                    </p>
                  </div>
                )
              )}
            </div>
          )}

          {/* Active Segment Controls */}
          <div style={{ display: 'flex', gap: '10px' }}>
            <button
              type="button"
              onClick={() => setIsPaused((p) => !p)}
              data-testid="workout-pause-btn"
              className="touch-target"
              style={{
                flex: 1,
                minHeight: '50px',
                borderRadius: '12px',
                border: '1px solid #323242',
                backgroundColor: '#1a1a24',
                color: '#fff',
                fontSize: '15px',
                fontWeight: 800,
                cursor: 'pointer',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: '8px',
              }}
            >
              {isPaused ? <Play size={18} fill="#fff" /> : <Pause size={18} />}
              {isPaused ? 'Resume' : 'Pause'}
            </button>
            <button
              type="button"
              onClick={handleSkipCurrent}
              data-testid="workout-next-btn"
              className="touch-target"
              style={{
                flex: 1,
                minHeight: '50px',
                borderRadius: '12px',
                border: '1px solid #ff3b30',
                backgroundColor: '#291414',
                color: '#ff6b63',
                fontSize: '15px',
                fontWeight: 800,
                cursor: 'pointer',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: '8px',
              }}
            >
              {nextSegment ? 'Next Segment' : 'Finish Day 1'}
              <SkipForward size={18} />
            </button>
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
            Great work!
          </h3>
          <p style={{ fontSize: '14px', color: '#a1a1aa', margin: '0 0 18px 0' }}>
            You completed all {SEGMENTS.length} segments of Day 1 ({formatRoundTimer(TOTAL_DURATION_SEC)} total).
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
                CAMERA ROUND SCORES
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
                    {rs.score}/100 &bull; {rs.punches} punches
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
              Do Day 1 Again
            </button>
            {onBackHome && (
              <button
                type="button"
                onClick={onBackHome}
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
    </div>
  );
};
