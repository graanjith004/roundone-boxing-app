import React, { useEffect, useRef, useState } from 'react';
import { Camera, Volume2, ShieldAlert, CheckCircle2, AlertTriangle, ArrowRight, Play } from 'lucide-react';
import { MistakeType, RoundEvent, RoundReview } from '../types';
import { dataService } from '../data';
import demoFrames from '../live/demo-round.json';
import {
  detectGuardDrop,
  detectElbowFlare,
  detectStanceWidth,
  detectNoHipTurn,
  detectChinUp,
  PunchTracker,
} from '../live/detectors';
import { LandmarkList, POSE_INDEX } from '../live/types';
import { PoseTracker } from '../live/poseTracker';
import { FaultGate } from '../live/faultGate';
import { toCanvasPoint } from '../live/overlay';
import { Calibrator, FixCoach, FormEngine, FormSnapshot } from '../live/formScore';
import { REFERENCE_LABEL } from '../live/reference';
import { FormBars } from '../components/FormBars';

interface LiveCoachScreenProps {
  initialDemoMode?: boolean;
  onFinishRound: (review: RoundReview) => void;
}

export const LiveCoachScreen: React.FC<LiveCoachScreenProps> = ({
  initialDemoMode = false,
  onFinishRound,
}) => {
  const [consentGiven, setConsentGiven] = useState(false);
  const [cameraActive, setCameraActive] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [demoMode, setDemoMode] = useState(initialDemoMode);
  const [timeLeft, setTimeLeft] = useState(60);
  const [isRunning, setIsRunning] = useState(false);
  const [punchCount, setPunchCount] = useState(0);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [audioCue, setAudioCue] = useState<string>('Ready');
  const [isStarting, setIsStarting] = useState(false);
  const [noPerson, setNoPerson] = useState(false);
  const [phase, setPhase] = useState<'idle' | 'calibrating' | 'running'>('idle');
  const [calibProgress, setCalibProgress] = useState(0);
  const [calibMsg, setCalibMsg] = useState<string | null>(null);
  const [snapshot, setSnapshot] = useState<FormSnapshot | null>(null);

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const eventsRef = useRef<RoundEvent[]>([]);
  const punchTrackerRef = useRef<PunchTracker>(new PunchTracker());
  const poseTrackerRef = useRef<PoseTracker>(new PoseTracker());
  const rafRef = useRef<number | null>(null);
  const elapsedRef = useRef(0);
  const finishingRef = useRef(false);
  const lastPersonMsRef = useRef(0);
  const gateRef = useRef<FaultGate>(new FaultGate(1, 0));
  const engineRef = useRef<FormEngine | null>(null);
  const coachRef = useRef<FixCoach>(new FixCoach());
  const lastHudMsRef = useRef(0);
  const phaseRef = useRef<'idle' | 'calibrating' | 'running'>('idle');
  const roundStartMsRef = useRef(0);

  // Spoken voice cue using browser SpeechSynthesis
  const speakCue = (text: string) => {
    // Fix cues come from FixCoach, which allows at most one every 4 seconds.
    setAudioCue(text);

    if ('speechSynthesis' in window) {
      window.speechSynthesis.cancel();
      const utterance = new SpeechSynthesisUtterance(text);
      utterance.rate = 1.15;
      utterance.pitch = 1.0;
      window.speechSynthesis.speak(utterance);
    }
  };

  // Draw skeleton on canvas
  const drawSkeleton = (
    landmarks: LandmarkList,
    hasFault: boolean,
    videoDims?: { width: number; height: number },
  ) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.clearRect(0, 0, canvas.width, canvas.height);

    const boneColor = hasFault ? '#ff3b30' : '#34c759';
    const jointColor = '#ffffff';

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

    ctx.lineWidth = 4;
    ctx.strokeStyle = boneColor;
    ctx.lineCap = 'round';

    for (const [i, j] of connections) {
      const p1 = landmarks[i];
      const p2 = landmarks[j];
      if (p1 && p2) {
        const a = pt(p1);
        const b = pt(p2);
        ctx.beginPath();
        ctx.moveTo(a.x, a.y);
        ctx.lineTo(b.x, b.y);
        ctx.stroke();
      }
    }

    // Draw joints
    for (const lm of landmarks) {
      if (lm) {
        ctx.fillStyle = jointColor;
        ctx.beginPath();
        const c = pt(lm);
        ctx.arc(c.x, c.y, 5, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  };

  // Start Camera
  const startCamera = async (): Promise<boolean> => {
    setCameraError(null);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'user', width: { ideal: 640 }, height: { ideal: 480 } },
        audio: false,
      });
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play();
        setCameraActive(true);
        return true;
      }
      return false;
    } catch (err) {
      console.error('Camera access error:', err);
      setCameraError('Camera access blocked. Please enable camera permission in your browser or switch to Demo Mode.');
      return false;
    }
  };

  // Stop Camera
  const stopCamera = () => {
    if (videoRef.current && videoRef.current.srcObject) {
      const stream = videoRef.current.srcObject as MediaStream;
      stream.getTracks().forEach((track) => track.stop());
      videoRef.current.srcObject = null;
    }
    setCameraActive(false);
  };

  useEffect(() => {
    // Set canvas internal resolution
    if (canvasRef.current) {
      canvasRef.current.width = 480;
      canvasRef.current.height = 640;
    }
    return () => {
      stopCamera();
      stopLoops();
      poseTrackerRef.current.close();
    };
  }, []);

  useEffect(() => {
    phaseRef.current = phase;
  }, [phase]);

  const stopLoops = () => {
    if (timerRef.current) clearInterval(timerRef.current);
    timerRef.current = null;
    if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
    rafRef.current = null;
  };

  // Handle starting a 60-second round
  const handleStartWorkout = async () => {
    if (!demoMode && !consentGiven) return;
    eventsRef.current = [];
    punchTrackerRef.current = new PunchTracker();
    finishingRef.current = false;
    elapsedRef.current = 0;
    setPunchCount(0);
    setTimeLeft(60);
    setSnapshot(null);
    setCalibMsg(null);
    setCalibProgress(0);
    setNoPerson(false);
    setCameraError(null);

    if (!demoMode) {
      // Real camera: open camera, then load the on-device pose model from /mediapipe.
      setIsStarting(true);
      const ok = cameraActive || (await startCamera());
      if (ok) {
        try {
          await poseTrackerRef.current.init();
        } catch (err) {
          console.error('Pose model load error:', err);
          setCameraError('Could not load the on-device pose model. Use Demo Mode, or reload and try again.');
          stopCamera();
          setIsStarting(false);
          return;
        }
      }
      setIsStarting(false);
      if (!ok) return;
    }

    // Camera rounds need a few consecutive frames per fault and a cooldown per fault type;
    // demo frames arrive once per second so every frame counts.
    gateRef.current = demoMode ? new FaultGate(1, 0) : new FaultGate(3, 2000);
    coachRef.current = new FixCoach();
    lastPersonMsRef.current = performance.now();

    const beginRound = (baseline: ConstructorParameters<typeof FormEngine>[0]) => {
      engineRef.current = new FormEngine(baseline);
      elapsedRef.current = 0;
      roundStartMsRef.current = performance.now();
      setPhase('running');
      setIsRunning(true);
      speakCue('Box!');

      // 1 Hz round timer (also feeds the synthetic demo frames in Demo Mode)
      timerRef.current = setInterval(() => {
        elapsedRef.current += 1;
        const elapsed = elapsedRef.current;
        setTimeLeft(Math.max(0, 60 - elapsed));
        if (demoMode) {
          const frame = demoFrames[Math.min(demoFrames.length - 1, elapsed - 1)];
          if (frame && frame.landmarks) processFrame(frame.landmarks as LandmarkList, elapsed);
        }
        if (elapsed >= 60) finishWorkout();
      }, 1000);
    };

    if (demoMode) {
      beginRound(null);
      return;
    }

    // Real camera: 3 s calibration of the boxer's own guard, then the 60 s round.
    const calibrator = new Calibrator();
    setPhase('calibrating');
    setIsRunning(true);
    setCalibMsg(null);
    setCalibProgress(0);
    speakCue('Hold your guard. Calibrating.');

    const loop = () => {
      const video = videoRef.current;
      if (video) {
        const nowMs = performance.now();
        const landmarks = poseTrackerRef.current.detect(video, nowMs);
        const dims = { width: video.videoWidth, height: video.videoHeight };
        if (landmarks) {
          lastPersonMsRef.current = nowMs;
          setNoPerson(false);
        } else if (nowMs - lastPersonMsRef.current > 1500) {
          setNoPerson(true);
          const c = canvasRef.current;
          c?.getContext('2d')?.clearRect(0, 0, c.width, c.height);
        }

        if (phaseRef.current === 'calibrating') {
          if (landmarks) drawSkeleton(landmarks, false, dims);
          const st = calibrator.add(landmarks, nowMs);
          if (st.status === 'running') {
            setCalibProgress(Math.round(st.progress * 100));
          } else if (st.status === 'failed') {
            setCalibMsg(st.reason);
            setCalibProgress(0);
            calibrator.reset();
          } else {
            beginRound(st.baseline);
          }
        } else if (landmarks) {
          processFrame(landmarks, (nowMs - roundStartMsRef.current) / 1000, dims);
        }
      }
      rafRef.current = requestAnimationFrame(loop);
    };
    rafRef.current = requestAnimationFrame(loop);
  };

  // Run landmarks through pure form detectors
  const processFrame = (
    landmarks: LandmarkList,
    ts: number,
    videoDims?: { width: number; height: number },
  ) => {
    let hasFault = false;

    // Update punch count (demo: legacy arm-extension tracker; camera: jab + cross from the form engine)
    const punches = punchTrackerRef.current.update(landmarks);
    if (demoMode) setPunchCount((prev) => (prev === punches ? prev : punches));

    // 1. Guard Drop
    const g = detectGuardDrop(landmarks, ts);
    hasFault = hasFault || !!g;
    if (gateRef.current.update('guard_drop', !!g, ts * 1000) && g) {
      addFault('guard_drop', 'Hands up!', g.severity, ts);
    }

    // 2. Elbow Flare
    const e = detectElbowFlare(landmarks, ts);
    hasFault = hasFault || !!e;
    if (gateRef.current.update('elbow_flare', !!e, ts * 1000) && e) {
      addFault('elbow_flare', 'Elbows in!', e.severity, ts);
    }

    // 3. Stance Width
    const s = detectStanceWidth(landmarks, ts);
    hasFault = hasFault || !!s;
    if (gateRef.current.update('stance_width', !!s, ts * 1000) && s) {
      addFault('stance_width', 'Wider stance!', s.severity, ts);
    }

    // 4. No Hip Turn
    const h = detectNoHipTurn(landmarks, ts);
    hasFault = hasFault || !!h;
    if (gateRef.current.update('no_hip_turn', !!h, ts * 1000) && h) {
      addFault('no_hip_turn', 'Turn the hip!', h.severity, ts);
    }

    // 5. Chin Up
    const c = detectChinUp(landmarks, ts);
    hasFault = hasFault || !!c;
    if (gateRef.current.update('chin_up', !!c, ts * 1000) && c) {
      addFault('chin_up', 'Chin down!', c.severity, ts);
    }

    // Draw live skeleton
    drawSkeleton(landmarks, hasFault, videoDims);

    // Live 0-100 training-estimate form score + spoken fixes (at most one every 4 s)
    const nowMs = ts * 1000;
    const snap = engineRef.current?.update(landmarks, nowMs) ?? null;
    if (snap) {
      if (!demoMode) {
        const n = snap.jabs + snap.crosses;
        setPunchCount((prev) => (prev === n ? prev : n));
      }
      if (nowMs - lastHudMsRef.current >= 120 || snap.punch) {
        lastHudMsRef.current = nowMs;
        setSnapshot(snap);
      }
      const cue = coachRef.current.next(snap, nowMs);
      if (cue) speakCue(cue.text);
    }
  };

  const addFault = (type: MistakeType, cue: string, severity: 'low' | 'medium' | 'high', ts: number) => {
    eventsRef.current.push({ type, severity, ts });
  };

  // Finish round and submit review
  const finishWorkout = async () => {
    if (finishingRef.current) return;
    finishingRef.current = true;
    if (phaseRef.current === 'calibrating') {
      // Cancelled before the round started: nothing to score.
      stopLoops();
      stopCamera();
      setIsRunning(false);
      setPhase('idle');
      phaseRef.current = 'idle';
      const cv = canvasRef.current;
      cv?.getContext('2d')?.clearRect(0, 0, cv.width, cv.height);
      return;
    }
    stopLoops();
    setIsRunning(false);
    setPhase('idle');
    phaseRef.current = 'idle';
    stopCamera();
    const c = canvasRef.current;
    c?.getContext('2d')?.clearRect(0, 0, c.width, c.height);
    speakCue('Time!');
    setIsSubmitting(true);

    const review = await dataService.submitRoundReview({
      durationSec: demoMode ? 60 : Math.max(1, elapsedRef.current),
      // Demo keeps its 52-punch fallback; a real camera round reports what was actually counted.
      punchCount: demoMode
        ? punchTrackerRef.current.getCount() || punchCount || 52
        : punchTrackerRef.current.getCount(),
      events: eventsRef.current,
      language: 'en',
    });

    setIsSubmitting(false);
    // Real camera rounds carry their own live-form results to the Round Summary.
    const camera = !demoMode && engineRef.current ? engineRef.current.summary() : undefined;
    onFinishRound(camera && camera.frames_scored > 0 ? { ...review, camera } : review);
  };

  return (
    <div style={{ padding: '16px 16px 90px 16px', maxWidth: '480px', margin: '0 auto' }}>
      {/* Top Bar */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '12px' }}>
        <h2 style={{ fontSize: '20px', fontWeight: 800, margin: 0, letterSpacing: '-0.01em' }}>
          LIVE <span style={{ color: '#ff3b30' }}>COACH</span>
        </h2>
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
          <span
            style={{
              fontSize: '12px',
              backgroundColor: '#1f1915',
              color: '#ff9500',
              padding: '4px 8px',
              borderRadius: '6px',
              fontWeight: 700,
            }}
          >
            {demoMode ? 'SYNTHETIC DEMO' : (cameraActive ? 'CAMERA ACTIVE' : 'CAMERA READY')}
          </span>
        </div>
      </div>

      {/* Main Viewport / Camera Box */}
      <div
        style={{
          position: 'relative',
          width: '100%',
          aspectRatio: '3/4',
          backgroundColor: '#050508',
          borderRadius: '16px',
          overflow: 'hidden',
          border: '1px solid #282834',
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'center',
          alignItems: 'center',
        }}
      >
        {/* Video Element */}
        <video
          ref={videoRef}
          playsInline
          muted
          style={{
            display: !demoMode && cameraActive ? 'block' : 'none',
            width: '100%',
            height: '100%',
            objectFit: 'cover',
            transform: 'scaleX(-1)',
          }}
        />

        {/* Skeleton Canvas Overlay */}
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
            transform: demoMode ? undefined : 'scaleX(-1)', // match the mirrored selfie video
          }}
        />

        {/* Placeholder when idle */}
        {!isRunning && (
          <div style={{ textAlign: 'center', padding: '24px', zIndex: 1 }}>
            <Camera size={48} color="#484856" style={{ marginBottom: '12px' }} />
            <h3 style={{ fontSize: '18px', fontWeight: 700, margin: '0 0 6px 0' }}>
              {demoMode ? 'Demo Mode Active' : 'Camera Ready'}
            </h3>
            <p style={{ fontSize: '13px', color: '#8e8e93', margin: 0, maxWidth: '280px' }}>
              {demoMode
                ? 'Replays 60-second sparring round with live biomechanical fault detection and spoken audio cues.'
                : 'Full body pose tracking runs on-device. Camera video never leaves this phone.'}
            </p>
          </div>
        )}

        {/* No person in frame notice */}
        {isRunning && !demoMode && noPerson && (
          <div
            style={{
              position: 'absolute',
              bottom: '16px',
              left: '12px',
              right: '12px',
              textAlign: 'center',
              backgroundColor: 'rgba(0,0,0,0.8)',
              color: '#ff9500',
              padding: '8px 12px',
              borderRadius: '8px',
              fontWeight: 700,
              fontSize: '13px',
              zIndex: 11,
            }}
          >
            No body detected. Step back so your full upper body is in frame.
          </div>
        )}

        {/* Live Audio Cue Overlay */}
        {isRunning && (
          <div
            style={{
              position: 'absolute',
              top: '16px',
              left: '16px',
              backgroundColor: 'rgba(0, 0, 0, 0.8)',
              border: '1px solid #ff3b30',
              padding: '6px 12px',
              borderRadius: '20px',
              display: 'flex',
              alignItems: 'center',
              gap: '6px',
              zIndex: 10,
            }}
          >
            <Volume2 size={16} color="#ff3b30" />
            <span style={{ fontSize: '13px', fontWeight: 800, color: '#fff' }}>{audioCue}</span>
          </div>
        )}

        {/* 60s Round Timer Overlay */}
        {isRunning && phase === 'running' && (
          <div
            style={{
              position: 'absolute',
              top: '16px',
              right: '16px',
              backgroundColor: 'rgba(0, 0, 0, 0.8)',
              border: '1px solid #333344',
              padding: '6px 14px',
              borderRadius: '12px',
              textAlign: 'center',
              zIndex: 10,
            }}
          >
            <div style={{ fontSize: '28px', fontWeight: 900, color: timeLeft <= 10 ? '#ff3b30' : '#fff', lineHeight: 1 }}>
              {timeLeft}s
            </div>
            <div style={{ fontSize: '10px', color: '#9ba1a6', fontWeight: 700 }}>PUNCHES: {punchCount}</div>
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
            <div style={{ fontSize: '16px', fontWeight: 800, color: '#fff' }}>CALIBRATING</div>
            <div style={{ fontSize: '13px', color: '#d1d1d6', margin: '6px 0 10px' }}>
              {calibMsg ?? 'Stand side-on, hold your guard still for 3 seconds.'}
            </div>
            <div style={{ height: '8px', backgroundColor: 'rgba(255,255,255,0.15)', borderRadius: '4px', overflow: 'hidden' }}>
              <div style={{ height: '100%', width: `${calibProgress}%`, backgroundColor: '#ff9500', transition: 'width 120ms linear' }} />
            </div>
          </div>
        )}

        {/* Live form score HUD */}
        {isRunning && phase === 'running' && (
          <div
            style={{
              position: 'absolute',
              bottom: '12px',
              left: '12px',
              right: '12px',
              backgroundColor: 'rgba(0,0,0,0.78)',
              border: '1px solid #333344',
              borderRadius: '12px',
              padding: '10px 12px',
              display: 'flex',
              gap: '12px',
              alignItems: 'center',
              zIndex: 10,
            }}
          >
            <div style={{ textAlign: 'center', minWidth: '64px' }}>
              <div data-testid="form-score" style={{ fontSize: '38px', fontWeight: 900, lineHeight: 1, color: '#fff' }}>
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
        )}
      </div>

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

      {/* Consent Checkbox */}
      {!demoMode && !isRunning && (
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
            style={{ width: '18px', height: '18px', accentColor: '#ff3b30', cursor: 'pointer' }}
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
            disabled={isStarting || (!demoMode && !consentGiven)}
            className="touch-target"
            style={{
              flex: 1,
              backgroundColor: (!demoMode && !consentGiven) ? '#3a3a44' : '#ff3b30',
              color: '#fff',
              border: 'none',
              borderRadius: '12px',
              fontSize: '16px',
              fontWeight: 800,
              cursor: (!demoMode && !consentGiven) ? 'not-allowed' : 'pointer',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: '8px',
            }}
          >
            <Play size={18} fill="#fff" />
            {isStarting ? 'LOADING POSE MODEL...' : demoMode ? 'START DEMO ROUND (60s)' : 'START CAMERA ROUND (60s)'}
          </button>
        ) : (
          <button
            onClick={finishWorkout}
            disabled={isSubmitting}
            className="touch-target"
            style={{
              flex: 1,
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
            {isSubmitting ? 'ANALYZING ROUND...' : phase === 'calibrating' ? 'CANCEL' : 'STOP & SCORE ROUND'}
            <ArrowRight size={18} />
          </button>
        )}
      </div>

      {/* Demo Mode switcher */}
      <div style={{ marginTop: '12px', textAlign: 'center' }}>
        <button
          onClick={() => !isRunning && setDemoMode(!demoMode)}
          disabled={isRunning}
          style={{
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
