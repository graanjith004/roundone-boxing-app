import fs from 'fs';
import path from 'path';

interface Landmark {
  x: number;
  y: number;
  z: number;
  visibility?: number;
}

function generateCleanPose(isPunching = false, punchArm: 'left' | 'right' = 'left'): Landmark[] {
  const landmarks: Landmark[] = new Array(33).fill(null).map(() => ({ x: 0.5, y: 0.5, z: 0 }));

  // Head
  landmarks[0] = { x: 0.5, y: 0.22, z: 0 }; // Nose

  // Shoulders (standard width ~0.2)
  landmarks[11] = { x: 0.42, y: 0.32, z: 0 }; // Left shoulder
  landmarks[12] = { x: 0.58, y: 0.32, z: 0 }; // Right shoulder

  // Elbows (tucked tight to torso, ~15 deg)
  landmarks[13] = { x: 0.44, y: 0.42, z: -0.05 }; // Left elbow
  landmarks[14] = { x: 0.56, y: 0.42, z: -0.05 }; // Right elbow

  // Wrists (high guard protecting chin at y ~0.25)
  if (isPunching && punchArm === 'left') {
    landmarks[15] = { x: 0.38, y: 0.30, z: -0.40 }; // Left extended punch
    landmarks[16] = { x: 0.54, y: 0.24, z: -0.10 }; // Right glued to cheek
  } else if (isPunching && punchArm === 'right') {
    landmarks[15] = { x: 0.46, y: 0.24, z: -0.10 }; // Left glued to cheek
    landmarks[16] = { x: 0.62, y: 0.30, z: -0.40 }; // Right extended punch
  } else {
    landmarks[15] = { x: 0.46, y: 0.24, z: -0.10 }; // Left cheek
    landmarks[16] = { x: 0.54, y: 0.24, z: -0.10 }; // Right cheek
  }

  // Hips
  landmarks[23] = { x: 0.45, y: 0.56, z: 0 };
  landmarks[24] = { x: 0.55, y: 0.56, z: 0 };

  // Knees
  landmarks[25] = { x: 0.44, y: 0.72, z: 0.05 };
  landmarks[26] = { x: 0.56, y: 0.72, z: -0.05 };

  // Ankles (solid boxing base ~1.4x shoulder width = 0.28)
  landmarks[27] = { x: 0.37, y: 0.90, z: 0.10 }; // Left ankle
  landmarks[28] = { x: 0.65, y: 0.90, z: -0.10 }; // Right ankle

  return landmarks;
}

// Generate 60 seconds with injected mistakes at realistic intervals
const frames: { ts: number; landmarks: Landmark[] }[] = [];

for (let s = 1; s <= 60; s++) {
  const isPunching = s % 2 === 0;
  const punchArm = s % 4 === 0 ? 'right' : 'left';
  const pose = generateCleanPose(isPunching, punchArm);

  // Injected fault 1 at 12s: Guard Drop (right wrist drops down to waist y=0.48)
  if (s >= 12 && s <= 14) {
    pose[16] = { x: 0.55, y: 0.48, z: 0 };
  }

  // Injected fault 2 at 20s: Elbow Flare (right elbow swings out wide to x=0.75)
  if (s >= 20 && s <= 22) {
    pose[14] = { x: 0.75, y: 0.36, z: 0 };
  }

  // Injected fault 3 at 28s: Stance Width (ankles collapse narrow to x=0.48 and x=0.52)
  if (s >= 28 && s <= 30) {
    pose[27] = { x: 0.48, y: 0.90, z: 0 };
    pose[28] = { x: 0.52, y: 0.90, z: 0 };
  }

  // Injected fault 4 at 42s: No Hip Turn (punch thrown with zero hip rotation)
  if (s >= 42 && s <= 44) {
    pose[16] = { x: 0.65, y: 0.30, z: -0.38 };
    pose[23].z = 0.0;
    pose[24].z = 0.0;
  }

  // Injected fault 5 at 52s: Chin Up (nose elevated to y=0.10, neck overextended)
  if (s >= 52 && s <= 54) {
    pose[0] = { x: 0.5, y: 0.10, z: 0 };
  }

  frames.push({ ts: s, landmarks: pose });
}

const outputPath = path.resolve(process.cwd(), 'src/live/demo-round.json');
fs.writeFileSync(outputPath, JSON.stringify(frames, null, 2));
console.log(`Generated demo round with ${frames.length} frames at ${outputPath}`);
