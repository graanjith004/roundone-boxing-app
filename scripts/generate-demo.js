import fs from 'fs';
import path from 'path';

function generateCleanPose(isPunching = false, punchArm = 'left') {
  const landmarks = new Array(33).fill(null).map(() => ({ x: 0.5, y: 0.5, z: 0 }));

  // Head
  landmarks[0] = { x: 0.5, y: 0.22, z: 0 }; // Nose

  // Shoulders
  landmarks[11] = { x: 0.42, y: 0.32, z: 0 }; // Left shoulder
  landmarks[12] = { x: 0.58, y: 0.32, z: 0 }; // Right shoulder

  // Elbows (tucked tight to torso)
  landmarks[13] = { x: 0.44, y: 0.42, z: -0.05 }; // Left elbow
  landmarks[14] = { x: 0.56, y: 0.42, z: -0.05 }; // Right elbow

  // Wrists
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
  landmarks[23] = { x: 0.45, y: 0.56, z: 0.05 };
  landmarks[24] = { x: 0.55, y: 0.56, z: -0.05 };

  // Knees
  landmarks[25] = { x: 0.44, y: 0.72, z: 0.05 };
  landmarks[26] = { x: 0.56, y: 0.72, z: -0.05 };

  // Ankles (solid boxing base ~1.4x shoulder width)
  landmarks[27] = { x: 0.36, y: 0.90, z: 0.10 };
  landmarks[28] = { x: 0.64, y: 0.90, z: -0.10 };

  return landmarks;
}

const frames = [];

for (let s = 1; s <= 60; s++) {
  const isPunching = s % 2 === 0;
  const punchArm = s % 4 === 0 ? 'right' : 'left';
  const pose = generateCleanPose(isPunching, punchArm);

  // Injected fault 1 at 12s: Guard Drop
  if (s >= 12 && s <= 14) {
    pose[16] = { x: 0.55, y: 0.48, z: 0 };
  }

  // Injected fault 2 at 20s: Elbow Flare
  if (s >= 20 && s <= 22) {
    pose[14] = { x: 0.78, y: 0.36, z: 0 };
  }

  // Injected fault 3 at 28s: Stance Width (ankles collapse narrow)
  if (s >= 28 && s <= 30) {
    pose[27] = { x: 0.49, y: 0.90, z: 0 };
    pose[28] = { x: 0.51, y: 0.90, z: 0 };
  }

  // Injected fault 4 at 42s: No Hip Turn
  if (s >= 42 && s <= 44) {
    pose[16] = { x: 0.62, y: 0.30, z: -0.40 };
    pose[23].z = 0.0;
    pose[24].z = 0.0;
  }

  // Injected fault 5 at 52s: Chin Up
  if (s >= 52 && s <= 54) {
    pose[0] = { x: 0.5, y: 0.10, z: 0 };
  }

  frames.push({ ts: s, landmarks: pose });
}

const outputPath = path.resolve(process.cwd(), 'src/live/demo-round.json');
fs.writeFileSync(outputPath, JSON.stringify(frames, null, 2));
console.log(`Generated demo round with ${frames.length} frames at ${outputPath}`);
