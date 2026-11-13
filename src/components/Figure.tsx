import { useEffect, useState } from 'react';
import { View } from 'react-native';

import { POSES, type Demo, type Pose } from '@/data/demos';

const TORSO = 52;
const NECK = 20;
const HEAD = 13;
const ARM = 26;
const LEG = 38;
const FLOOR = 200;
const RAD = Math.PI / 180;

const NUMERIC: (keyof Pose)[] = ['torso', 'x', 'lift', 'laScale', 'raScale'];
const LIMBS = ['la', 'ra', 'll', 'rl'] as const;

function mix(a: Pose, b: Pose, t: number): Pose {
  const out: Pose = { ...a };
  for (const key of LIMBS) {
    out[key] = [a[key][0] + (b[key][0] - a[key][0]) * t, a[key][1] + (b[key][1] - a[key][1]) * t];
  }
  for (const key of NUMERIC) {
    const fallback = key === 'laScale' || key === 'raScale' ? 1 : 0;
    const from = (a[key] as number | undefined) ?? fallback;
    const to = (b[key] as number | undefined) ?? fallback;
    (out[key] as number) = from + (to - from) * t;
  }
  return out;
}

type Point = { x: number; y: number };
const step = (from: Point, length: number, angle: number): Point => ({
  x: from.x + length * Math.sin(angle * RAD),
  y: from.y + length * Math.cos(angle * RAD),
});

function skeleton(pose: Pose) {
  const hip: Point = { x: 0, y: 0 };
  const up = (length: number): Point => ({ x: length * Math.sin(pose.torso * RAD), y: -length * Math.cos(pose.torso * RAD) });
  const shoulder = up(TORSO);
  const head = up(TORSO + NECK);
  const arm = (limb: [number, number], scale = 1) => {
    const elbow = step(shoulder, ARM * scale, limb[0]);
    return { elbow, hand: step(elbow, ARM * scale, limb[1]) };
  };
  const leg = (limb: [number, number]) => {
    const knee = step(hip, LEG, limb[0]);
    return { knee, foot: step(knee, LEG, limb[1]) };
  };
  const lead = { ...arm(pose.la, pose.laScale), ...leg(pose.ll) };
  const rear = { ...arm(pose.ra, pose.raScale), ...leg(pose.rl) };

  // Stand the figure on the floor: shift so its lowest point touches it.
  const lowest = Math.max(hip.y + 5, lead.foot.y, rear.foot.y, lead.hand.y, rear.hand.y, lead.knee.y, rear.knee.y);
  const dx = 100 + (pose.x ?? 0);
  const dy = FLOOR - lowest - (pose.lift ?? 0);
  const place = (p: Point): Point => ({ x: p.x + dx, y: p.y + dy });
  return {
    hip: place(hip),
    shoulder: place(shoulder),
    head: place(head),
    lead: { elbow: place(lead.elbow), hand: place(lead.hand), knee: place(lead.knee), foot: place(lead.foot) },
    rear: { elbow: place(rear.elbow), hand: place(rear.hand), knee: place(rear.knee), foot: place(rear.foot) },
  };
}

const WIDTH = 200;
const HEIGHT = 220;

/** A limb segment: a rounded bar rotated to run from a to b. */
function Bone({ a, b, color, k }: { a: Point; b: Point; color: string; k: number }) {
  const length = Math.hypot(b.x - a.x, b.y - a.y);
  const thick = 8 * k;
  return (
    <View
      style={{
        position: 'absolute',
        left: ((a.x + b.x) / 2) * k - (length * k + thick) / 2,
        top: ((a.y + b.y) / 2) * k - thick / 2,
        width: length * k + thick,
        height: thick,
        borderRadius: thick / 2,
        backgroundColor: color,
        transform: [{ rotate: Math.atan2(b.y - a.y, b.x - a.x) + 'rad' }],
      }}
    />
  );
}

function Dot({ at, r, color, border, k }: { at: Point; r: number; color: string; border?: string; k: number }) {
  return (
    <View
      style={{
        position: 'absolute',
        left: (at.x - r) * k,
        top: (at.y - r) * k,
        width: r * 2 * k,
        height: r * 2 * k,
        borderRadius: r * k,
        backgroundColor: color,
        borderWidth: border ? 2 * k : 0,
        borderColor: border,
      }}
    />
  );
}

/** Looping stick-figure demonstration of an exercise. */
export function Figure({ demo, playing = true }: { demo: Demo; playing?: boolean }) {
  const count = demo.frames.length;
  const beat = demo.beat ?? 550;
  const [time, setTime] = useState(0);
  const [box, setBox] = useState({ width: 0, height: 0 });

  useEffect(() => {
    if (!playing || count < 2) return;
    let last = Date.now();
    const timer = setInterval(() => {
      const now = Date.now();
      const dt = now - last;
      last = now;
      setTime((value) => (value + dt / beat) % count);
    }, 40);
    return () => clearInterval(timer);
  }, [playing, count, beat]);

  const index = Math.floor(time) % count;
  const fraction = time - Math.floor(time);
  // Move quickly, then hold the pose, so punches look snappy.
  const moved = Math.min(1, fraction / 0.55);
  const eased = moved * moved * (3 - 2 * moved);
  const pose = count < 2 ? POSES[demo.frames[0]] : mix(POSES[demo.frames[index]], POSES[demo.frames[(index + 1) % count]], eased);
  const s = skeleton(pose);

  const k = Math.min(box.width / WIDTH, box.height / HEIGHT);
  const back = '#C9A3A8';
  const front = '#FFFFFF';

  return (
    <View
      style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}
      onLayout={(e) => setBox({ width: e.nativeEvent.layout.width, height: e.nativeEvent.layout.height })}>
      {k > 0 ? (
        <View style={{ width: WIDTH * k, height: HEIGHT * k }}>
          <View
            style={{
              position: 'absolute',
              left: 20 * k,
              top: (FLOOR + 5) * k,
              width: 160 * k,
              height: 2,
              backgroundColor: 'rgba(255,255,255,0.25)',
            }}
          />
          {/* Rear side first so the lead side draws on top. */}
          <Bone a={s.hip} b={s.rear.knee} color={back} k={k} />
          <Bone a={s.rear.knee} b={s.rear.foot} color={back} k={k} />
          <Bone a={s.shoulder} b={s.rear.elbow} color={back} k={k} />
          <Bone a={s.rear.elbow} b={s.rear.hand} color={back} k={k} />
          <Dot at={s.rear.hand} r={8} color="#2A2A30" border={back} k={k} />

          <Bone a={s.hip} b={s.shoulder} color={front} k={k} />
          <Dot at={s.head} r={HEAD} color={front} k={k} />
          <Bone a={s.hip} b={s.lead.knee} color={front} k={k} />
          <Bone a={s.lead.knee} b={s.lead.foot} color={front} k={k} />
          <Bone a={s.shoulder} b={s.lead.elbow} color={front} k={k} />
          <Bone a={s.lead.elbow} b={s.lead.hand} color={front} k={k} />
          <Dot at={s.lead.hand} r={8} color="#111113" border={front} k={k} />
        </View>
      ) : null}
    </View>
  );
}
