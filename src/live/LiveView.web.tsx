import type { PoseLandmarker } from '@mediapipe/tasks-vision';
import { useEffect, useRef } from 'react';

import { colors } from '@/theme';

import { createCoach } from './coach.ts';
import type { Joint, Pose } from './pose.ts';
import { detectPose, loadPoseModel } from './poseSource.web.ts';
import { LIVE } from './thresholds.ts';
import { createTracker } from './tracker.ts';
import type { LiveViewProps } from './types.ts';

const BONES: [Joint, Joint][] = [
  ['leftShoulder', 'rightShoulder'],
  ['leftShoulder', 'leftElbow'], ['leftElbow', 'leftWrist'],
  ['rightShoulder', 'rightElbow'], ['rightElbow', 'rightWrist'],
  ['leftShoulder', 'leftHip'], ['rightShoulder', 'rightHip'], ['leftHip', 'rightHip'],
  ['leftHip', 'leftKnee'], ['leftKnee', 'leftAnkle'],
  ['rightHip', 'rightKnee'], ['rightKnee', 'rightAnkle'],
];

/** Draws the skeleton. The video is shown mirrored, so x is flipped to match. */
function drawPose(canvas: HTMLCanvasElement, pose: Pose | null) {
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  if (!pose) return;
  const at = (j: Joint) => ({ x: (1 - pose[j].x) * canvas.width, y: pose[j].y * canvas.height, ok: pose[j].score >= LIVE.minJointScore });

  ctx.lineWidth = 4;
  ctx.strokeStyle = colors.gold;
  for (const [a, b] of BONES) {
    const p = at(a);
    const q = at(b);
    if (!p.ok || !q.ok) continue;
    ctx.beginPath();
    ctx.moveTo(p.x, p.y);
    ctx.lineTo(q.x, q.y);
    ctx.stroke();
  }
  ctx.fillStyle = colors.red;
  for (const joint of Object.keys(pose) as Joint[]) {
    const p = at(joint);
    if (!p.ok) continue;
    ctx.beginPath();
    ctx.arc(p.x, p.y, 6, 0, Math.PI * 2);
    ctx.fill();
  }
}

export function LiveView(props: LiveViewProps) {
  const { running, stance } = props;
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  // The loop below reads the newest callbacks without restarting the camera.
  const callbacks = useRef(props);
  useEffect(() => {
    callbacks.current = props;
  });

  useEffect(() => {
    if (!running) return;
    const video = videoRef.current;
    const canvas = canvasRef.current;
    if (!video || !canvas) return;

    let cancelled = false;
    let frame = 0;
    let stream: MediaStream | null = null;
    const tracker = createTracker(stance);
    const coach = createCoach();
    const started = performance.now();
    let lastTime = -1;
    let lastReport = -1;

    const run = async () => {
      callbacks.current.onStatus('loading');
      try {
        if (!navigator.mediaDevices?.getUserMedia) throw new Error('no camera');
        stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'user', width: 640, height: 480 }, audio: false });
      } catch {
        if (!cancelled) callbacks.current.onStatus('nocamera');
        return;
      }
      if (cancelled) {
        stream.getTracks().forEach((t) => t.stop());
        return;
      }

      let model: PoseLandmarker;
      try {
        model = await loadPoseModel();
        video.srcObject = stream;
        await video.play();
      } catch {
        if (!cancelled) callbacks.current.onStatus('error');
        return;
      }
      if (cancelled) return;
      callbacks.current.onStatus('ready');

      const tick = () => {
        if (cancelled) return;
        frame = requestAnimationFrame(tick);
        if (video.readyState < 2 || video.videoWidth === 0) return;
        const now = (performance.now() - started) / 1000;
        if (now <= lastTime) return;
        lastTime = now;

        if (canvas.width !== video.videoWidth) {
          canvas.width = video.videoWidth;
          canvas.height = video.videoHeight;
        }
        let pose: Pose | null = null;
        try {
          pose = detectPose(model, video, now * 1000);
        } catch {
          pose = null;
        }
        drawPose(canvas, pose);

        const found = pose ? tracker.update(pose, now) : [];
        const cue = coach.hear(found, now);
        if (cue) callbacks.current.onCue(cue);
        if (now - lastReport >= 0.5) {
          lastReport = now;
          callbacks.current.onUpdate(tracker.stats(), pose !== null);
        }
      };
      tick();
    };
    run();

    return () => {
      cancelled = true;
      cancelAnimationFrame(frame);
      stream?.getTracks().forEach((t) => t.stop());
      video.srcObject = null;
      const ctx = canvas.getContext('2d');
      ctx?.clearRect(0, 0, canvas.width, canvas.height);
      callbacks.current.onFinish(tracker.stats());
    };
  }, [running, stance]);

  return (
    <div style={{ position: 'relative', width: '100%', aspectRatio: '4 / 3', borderRadius: 16, overflow: 'hidden', backgroundColor: '#000' }}>
      <video
        ref={videoRef}
        playsInline
        muted
        style={{ width: '100%', height: '100%', objectFit: 'cover', transform: 'scaleX(-1)' }}
      />
      <canvas
        ref={canvasRef}
        style={{ position: 'absolute', top: 0, left: 0, width: '100%', height: '100%', objectFit: 'cover', pointerEvents: 'none' }}
      />
    </div>
  );
}
