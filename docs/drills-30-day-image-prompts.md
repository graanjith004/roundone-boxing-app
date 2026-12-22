# 30-Day Drill Plan — Missing Frame Image Prompts (Higgsfield)

Generated 22 Dec 2026.

## Summary
- **Reference image for every prompt:** `public/drills/jab-cross/frame-1.png`
- **Target output:** 800x600 (4:3), WebP, under 80 KB each, saved to `public/drills/moves/<id>/frame-<n>.webp`.
- **Completed moves (mediaReady: true):** `lead-hook` (3/3 frames ready), plus reused `guard`, `jab`, `cross` from `public/drills/jab-cross/`.
- **Why 24 frames are missing:** Built-in image generation (`gemini-nano-banana-3`) hit a 5-hour quota limit (`429 RESOURCE_EXHAUSTED`) after generating 13 images (12 passed visual QA; `rear-hook/frame-2` was rejected because the rear arm was too straight). All 11 incomplete moves are marked `mediaReady: false` in `src/data/moveLibrary.ts` and render written steps without a picture until their remaining frames are added.

## Shared Style Prefix (prepend to every prompt below)
> Use `public/drills/jab-cross/frame-1.png` as the exact visual reference: same Indian male boxer, dark charcoal sleeveless athletic tank top, black athletic shorts, black boxing boots, bare hands, matte dark grey studio wall, black gym mat floor, side view facing right, identical camera height, distance, lighting, and 4:3 framing. Orthodox stance ONLY (facing right, left foot forward on the right, right foot back on the left). No text, no numbers, no logos, no arrows, no watermarks.

---

## 1. `step-in-out` — Step in, step out (`frame-1.webp` ready; 2 missing)

### `public/drills/moves/step-in-out/frame-2.webp`
Shared style prefix + Boxer has stepped forward (noticeably right of center) with his left (front) foot leading and right (back) foot sliding forward behind it, maintaining shoulder-width orthodox stance without crossing feet, knees softly bent, both bare fists up guarding his cheeks, elbows tucked.

### `public/drills/moves/step-in-out/frame-3.webp`
Shared style prefix + Boxer steps backward (noticeably left of center) with his right (back) foot leading back and left (front) foot sliding back to follow, keeping wide balanced orthodox stance without crossing feet, both bare fists up guarding his cheeks, elbows tucked.

---

## 2. `pivot` — Pivot on the front foot (`frame-1.webp` ready; 2 missing)

### `public/drills/moves/pivot/frame-2.webp`
Shared style prefix + Boxer pivots on the ball of his planted left (front) foot, swinging his right (back) foot around behind him in a wide arc so his torso rotates ~45 degrees to face slightly toward camera-right, left foot stays planted forward on its ball, both bare fists up guarding his chin.

### `public/drills/moves/pivot/frame-3.webp`
Shared style prefix + Boxer settled back into a balanced orthodox guard stance on the new angle (left foot forward, right foot back, knees softly bent, both bare fists up at cheeks, elbows tucked).

---

## 3. `rear-hook` — Rear hook (`frame-1.webp` ready; 2 missing)

### `public/drills/moves/rear-hook/frame-2.webp`
Shared style prefix + Boxer throwing a tight RIGHT (rear/near) hook horizontally at head height: right elbow raised to shoulder height and bent clearly at 90 degrees swinging across, back (right) heel visibly lifted off the mat as his right hip and shoulders rotate forward, while his LEFT (lead/far) fist stays tightly glued to his left cheek.

### `public/drills/moves/rear-hook/frame-3.webp`
Shared style prefix + Boxer returning cleanly to balanced orthodox guard stance facing right, left foot forward, right heel settled, both bare fists up at cheeks, elbows tucked.

---

## 4. `lead-uppercut` — Lead uppercut (`frame-1.webp` ready; 2 missing)

### `public/drills/moves/lead-uppercut/frame-2.webp`
Shared style prefix + Boxer driving a sharp LEFT (lead/far) uppercut upward from chest height toward chin level, left elbow bent at 90 degrees and tucked close to torso, palm of left fist facing back toward the boxer's own face, legs driving upward, while his RIGHT (near) fist stays glued to his right cheek.

### `public/drills/moves/lead-uppercut/frame-3.webp`
Shared style prefix + Boxer returning cleanly to balanced orthodox guard stance facing right, left foot forward, both bare fists up at cheeks, elbows tucked.

---

## 5. `rear-uppercut` — Rear uppercut (`frame-1.webp` ready; 2 missing)

### `public/drills/moves/rear-uppercut/frame-2.webp`
Shared style prefix + Boxer driving a powerful RIGHT (rear/near) uppercut upward toward chin height, right elbow bent at 90 degrees tucked near ribs, palm facing back toward the boxer, back (right) heel lifted and right hip driving upward, while his LEFT (lead/far) fist stays tightly glued to his left cheek.

### `public/drills/moves/rear-uppercut/frame-3.webp`
Shared style prefix + Boxer returning cleanly to balanced orthodox guard stance facing right, left foot forward, both bare fists up at cheeks, elbows tucked.

---

## 6. `jab-body` — Jab to the body (`frame-1.webp` ready; 2 missing)

### `public/drills/moves/jab-body/frame-2.webp`
Shared style prefix + Boxer in a low bent-knee orthodox crouch (back straight, not hunched at the waist, eyes looking forward right), extending his LEFT (lead/far) arm straight out horizontally at solar-plexus/body height to the right, while his RIGHT (near) fist stays tightly glued to his right cheek.

### `public/drills/moves/jab-body/frame-3.webp`
Shared style prefix + Boxer rising back up into tall balanced orthodox guard stance facing right, left foot forward, both bare fists up at cheeks.

---

## 7. `cross-body` — Cross to the body (0/3 ready; 3 missing)

### `public/drills/moves/cross-body/frame-1.webp`
Shared style prefix + Boxer in orthodox stance facing right, bending both knees cleanly to drop his body level while keeping his torso upright and eyes looking forward right, both bare fists up guarding his cheeks.

### `public/drills/moves/cross-body/frame-2.webp`
Shared style prefix + Boxer in a low bent-knee orthodox crouch, back (right) heel lifted and hip rotated forward, driving his RIGHT (rear/near) arm straight out horizontally at stomach/body level to the right, while his LEFT (lead/far) fist stays firmly up protecting his left cheek and face.

### `public/drills/moves/cross-body/frame-3.webp`
Shared style prefix + Boxer rising back up into balanced orthodox guard stance facing right, left foot forward, both bare fists up at cheeks.

---

## 8. `slip` — Slip left and right (`frame-1.webp` ready; 2 missing)

### `public/drills/moves/slip/frame-2.webp`
Shared style prefix + Boxer slipping his head slightly off-center to his left (away from camera, over his front left knee) with subtle knee bend and shoulder turn, eyes looking forward right, BOTH bare fists staying high glued to his cheeks.

### `public/drills/moves/slip/frame-3.webp`
Shared style prefix + Boxer slipping his head slightly to his right (toward camera, over his rear right hip) with subtle knee bend and shoulder turn, eyes looking forward right, BOTH bare fists staying high glued to his cheeks.

---

## 9. `roll` — Roll under a hook (`frame-1.webp` ready; 2 missing)

### `public/drills/moves/roll/frame-2.webp`
Shared style prefix + Boxer crouched low by deeply bending his KNEES (back straight/upright, NOT bent over at the waist), dipping underneath an imaginary hook in a U-shape, eyes looking straight ahead right, both bare fists tightly guarding his cheeks.

### `public/drills/moves/roll/frame-3.webp`
Shared style prefix + Boxer rising back up out of the U-roll into balanced orthodox guard stance facing right, left foot forward, both bare fists up at cheeks.

---

## 10. `parry` — Parry the jab (0/3 ready; 3 missing)

### `public/drills/moves/parry/frame-1.webp`
Shared style prefix + Boxer in tight orthodox guard stance facing right, left foot forward, both bare fists up guarding chin/cheeks, elbows tucked.

### `public/drills/moves/parry/frame-2.webp`
Shared style prefix + Boxer in orthodox stance facing right, making a small compact defensive parry tap just inches in front of his face with his RIGHT (rear/near) open palm angled slightly inward/downward (elbow stays close to ribs, no reaching), while his LEFT (lead/far) fist stays up guarding his cheek.

### `public/drills/moves/parry/frame-3.webp`
Shared style prefix + Boxer immediately returning his right hand back into a closed fist at his cheek in balanced orthodox guard stance facing right.

---

## 11. `high-guard` — High guard block (`frame-1.webp` ready; 2 missing)

### `public/drills/moves/high-guard/frame-2.webp`
Shared style prefix + Boxer raising both bare fists tightly up against his forehead and temples to form a tight defensive shell, forearms vertical in front of his face, elbows pulled closely inward protecting his ribs and chin, peering over his knuckles with eyes forward, knees softly bent in orthodox stance.

### `public/drills/moves/high-guard/frame-3.webp`
Shared style prefix + Boxer relaxing slightly back into ready orthodox guard stance facing right, left foot forward, bare fists at cheek level, elbows tucked.
