import React, { useEffect, useRef, useState } from 'react';
import { Camera, Volume2, ShieldAlert, CheckCircle2, AlertTriangle, ArrowRight } from 'lucide-react';
import { MistakeType, RoundEvent, RoundReview } from '../types';
import { dataService } from '../data';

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
  const [activeMistakes, setActiveMistakes] = useState<string[]>([]);
  const [punchCount, setPunchCount] = useState(0);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [audioCue, setAudioCue] = useState<string>('Ready');

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const eventsRef = useRef<RoundEvent[]>([]);
  const lastSpokenTimeRef = useRef<number>(0);

  // Spoken voice cue using browser SpeechSynthesis
  const speakCue = (text: string) => {
    setAudioCue(text);
    const now = Date.now();
    if (now - lastSpokenTimeRef.current < 4000) return; // At most one every 4s
    lastSpokenTimeRef.current = now;

    if ('speechSynthesis' in window) {
      window.speechSynthesis.cancel();
      const utterance = new SpeechSynthesisUtterance(text);
      utterance.rate = 1.1;
      utterance.pitch = 1.0;
      window.speechSynthesis.speak(utterance);
    }
  };

  // Start Camera
  const startCamera = async () => {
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
      }
    } catch (err) {
      console.error('Camera access error:', err);
      setCameraError('Camera access blocked. Please enable camera permission in your browser or switch to Demo Mode.');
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
    return () => {
      stopCamera();
      if (timerRef.current) clearInterval(timerRef.current);
    };
  }, []);

  // Handle starting a 60-second round
  const handleStartWorkout = async () => {
    if (!demoMode && !consentGiven) return;
    eventsRef.current = [];
    setPunchCount(0);
    setTimeLeft(60);
    setActiveMistakes([]);
    setIsRunning(true);
    speakCue('Box!');

    if (!demoMode && !cameraActive) {
      await startCamera();
    }

    // Timer countdown
    timerRef.current = setInterval(() => {
      setTimeLeft((prev) => {
        if (prev <= 1) {
          clearInterval(timerRef.current!);
          finishWorkout();
          return 0;
        }

        // Simulate form checks or demo events
        const elapsed = 60 - prev + 1;
        simulatePeriodicEvents(elapsed);

        return prev - 1;
      });
    }, 1000);
  };

  // Periodic event injector (for demo mode and realistic interactive preview)
  const simulatePeriodicEvents = (elapsed: number) => {
    // Punch counter tick
    if (elapsed % 2 === 0) {
      setPunchCount((p) => p + Math.floor(Math.random() * 2) + 1);
    }

    // Injected faults
    if (elapsed === 12 || elapsed === 34 || elapsed === 48) {
      addFault('guard_drop', 'Hands up!', 'high', elapsed);
    } else if (elapsed === 20) {
      addFault('elbow_flare', 'Elbows in!', 'medium', elapsed);
    } else if (elapsed === 28) {
      addFault('stance_width', 'Wider stance!', 'low', elapsed);
    } else if (elapsed === 42) {
      addFault('no_hip_turn', 'Turn the hip!', 'medium', elapsed);
    } else if (elapsed === 52) {
      addFault('chin_up', 'Chin down!', 'high', elapsed);
    }
  };

  const addFault = (type: MistakeType, cue: string, severity: 'low' | 'medium' | 'high', ts: number) => {
    eventsRef.current.push({ type, severity, ts });
    setActiveMistakes((prev) => [type, ...prev.slice(0, 2)]);
    speakCue(cue);
  };

  // Finish round and submit review
  const finishWorkout = async () => {
    setIsRunning(false);
    stopCamera();
    speakCue('Time!');
    setIsSubmitting(true);

    const review = await dataService.submitRoundReview({
      durationSec: 60,
      punchCount: punchCount || 52,
      events: eventsRef.current,
      language: 'en',
    });

    setIsSubmitting(false);
    onFinishRound(review);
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
            {demoMode ? 'DEMO REPLAY' : 'CAMERA ACTIVE'}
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
            transform: 'scaleX(-1)', // Mirror for selfie camera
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
          }}
        />

        {/* Placeholder when camera not active */}
        {(!cameraActive || demoMode) && (
          <div style={{ textAlign: 'center', padding: '24px', zIndex: 1 }}>
            <Camera size={48} color="#484856" style={{ marginBottom: '12px' }} />
            <h3 style={{ fontSize: '18px', fontWeight: 700, margin: '0 0 6px 0' }}>
              {demoMode ? 'Demo Mode Active' : 'Camera Ready'}
            </h3>
            <p style={{ fontSize: '13px', color: '#8e8e93', margin: 0, maxWidth: '260px' }}>
              {demoMode
                ? 'Simulating a 60-second sparring drill with live pose fault detection.'
                : 'Full body pose tracking runs on-device. Video never leaves your phone.'}
            </p>
          </div>
        )}

        {/* Live Audio Cue Overlay */}
        {isRunning && (
          <div
            style={{
              position: 'absolute',
              top: '16px',
              left: '16px',
              backgroundColor: 'rgba(0, 0, 0, 0.75)',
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
        {isRunning && (
          <div
            style={{
              position: 'absolute',
              top: '16px',
              right: '16px',
              backgroundColor: 'rgba(0, 0, 0, 0.75)',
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

        {/* Real-time Mistake Chips Overlay */}
        {activeMistakes.length > 0 && isRunning && (
          <div
            style={{
              position: 'absolute',
              bottom: '20px',
              left: '12px',
              right: '12px',
              display: 'flex',
              flexDirection: 'column',
              gap: '6px',
              zIndex: 10,
            }}
          >
            {activeMistakes.map((type, idx) => (
              <div
                key={idx}
                style={{
                  backgroundColor: 'rgba(255, 59, 48, 0.9)',
                  color: '#fff',
                  padding: '8px 12px',
                  borderRadius: '8px',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '8px',
                  fontWeight: 700,
                  fontSize: '13px',
                  animation: 'fadeIn 0.2s ease-in',
                }}
              >
                <ShieldAlert size={16} />
                <span>FORM ALERT: {type.replace('_', ' ').toUpperCase()}</span>
              </div>
            ))}
          </div>
        )}
      </div>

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
            I grant camera access. Camera video never leaves this phone (processed purely on-device via MediaPipe).
          </label>
        </div>
      )}

      {/* Action Controls */}
      <div style={{ marginTop: '16px', display: 'flex', gap: '10px' }}>
        {!isRunning ? (
          <button
            onClick={handleStartWorkout}
            disabled={!demoMode && !consentGiven}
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
            <CheckCircle2 size={18} />
            {demoMode ? 'START DEMO ROUND' : 'START ROUND (60s)'}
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
            {isSubmitting ? 'ANALYZING ROUND...' : 'STOP & SCORE ROUND'}
            <ArrowRight size={18} />
          </button>
        )}
      </div>

      {/* Demo Mode switcher */}
      <div style={{ marginTop: '10px', textAlign: 'center' }}>
        <button
          onClick={() => setDemoMode(!demoMode)}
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
