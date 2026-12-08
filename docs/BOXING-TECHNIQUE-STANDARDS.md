# RoundOne — Standardized Boxing Technique Reference Standards (Phase 2 & 11)

> **Important Scope Notice:** This document synthesizes widely recognized boxing fundamentals from international amateur and national coaching frameworks — including **IBA (International Boxing Association)** coaching manuals, **England Boxing** technical guides, and **Boxing Canada** Long-Term Athlete Development / technical coaching materials.  
> It defines a **standardized RoundOne technique baseline** built around shared biomechanical fundamentals rather than copying any single professional boxer's idiosyncratic style. Initial scoring weights are **configurable product weights** to be calibrated against qualified boxing coaches.

---

## 1. Fundamental Principles Across Recognized Coaching Frameworks

### 1.1 Boxing Stance (Orthodox & Southpaw)
- **Orthodox:** Left foot & left hand lead (front); right foot & right hand rear (power side).
- **Southpaw:** Right foot & right hand lead (front); left foot & left hand rear (power side).
- **Base Width & Length:** Feet approximately shoulder-width to 1.5x shoulder-width apart (never lined up on a tightrope, never over-spread); rear heel slightly raised for mobility and weight distribution (~50/50 or 55/45).
- **Knee Flex & Center of Gravity:** Soft, athletic bend in both knees; weight balanced over the mid-base so the boxer can punch without falling forward.
- **Torso Alignment (Bladed Profile):** Torso turned roughly 30°–45° off center to narrow the target while allowing natural shoulder/hip rotation.

### 1.2 Guard (Defense & Launch Position)
- **Lead Hand:** Positioned near cheekbone/eyebrow height, slightly forward of the chin, ready to extend straight without dropping first.
- **Rear Hand:** Glued tightly near the rear cheek/jawbone to shield against counter-hooks and crosses.
- **Elbows:** Tucked downward near the ribcage (avoiding outward "chicken-wing" flare).
- **Chin Position:** Tucked down toward the collarbone; eyes looking forward under the brow.
- **Guard Recovery:** After any punch, the punching hand returns immediately along the same line to cheekbone guard before dropping or looping.

---

## 2. Priority Technique #1: The Jab (Lead-Arm Straight Punch)

In IBA, England Boxing, and Boxing Canada coaching manuals, the **jab** is the foundational punch for range finding, scoring, rhythm disruption, and combination setup.

### 2.1 Six Movement Phases

| Phase | Name | Key Biomechanical Markers |
| :--- | :--- | :--- |
| **1** | **Starting Guard** | Both fists at chin/cheekbone level; chin tucked; elbows close to ribs; torso upright and balanced; **no pre-punch dip/wind-up**. |
| **2** | **Initiation** | Lead fist launches directly forward from guard height (no downward loading); rear hand stays pinned to rear cheek; elbow tracks behind the fist. |
| **3** | **Extension** | Arm extends linearly along a straight target line; forearm pronates (palm down at impact); lead shoulder elevates slightly to shield the lead side of the jaw. |
| **4** | **Peak Extension** | Near-full elbow extension (**155°–175°**, avoiding locked hyperextension); shoulder-to-wrist reach near full anatomical arm length; torso remains balanced without lunging nose past lead hip; rear hand remains at cheek. |
| **5** | **Retraction** | Fist snaps straight back along the **same linear track** it traveled out (no dropping down to the chest or sweeping wide); retraction speed matches or exceeds extension speed. |
| **6** | **Recovery** | Lead hand settles completely back at guard height near the cheek/chin within the recovery window (~450–650 ms post-peak); balance restored evenly. |

### 2.2 Common Beginner Mistakes (Explicitly Detected & Explained)
1. **Telegraphing / Wind-Up Dip:** Dropping or pulling the lead hand down/back before extending.
2. **Short / T-Rex Jab (Incomplete Extension):** Stopping at <135° elbow angle or insufficient arm reach.
3. **Rear-Hand Drop:** Dropping the non-punching rear hand away from the cheek while jabbing (primary counter-punch opening).
4. **Looping Trajectory / Elbow Flare:** Flaring the lead elbow outward or arcing the fist instead of driving straight down the pipe.
5. **Lazy / Low Retraction:** Dropping the lead hand toward the chest/ribs instead of snapping straight back to the chin.
6. **Slow or Missing Guard Recovery:** Leaving the lead hand hanging low after retraction.
7. **Forward Lunge / Over-Leaning:** Throwing the head/torso forward instead of punching with arm reach and balanced base.

### 2.3 Camera-Angle Observability Matrix (Jab)

| Criterion | Initial Weight | 45-Degree (Recommended) | Side Camera | Front Camera |
| :--- | :---: | :---: | :---: | :---: |
| **Starting Guard** | 15% | Assessable | Assessable (height) | Assessable |
| **Lead-Arm Extension** | 20% | Assessable | Assessable | **Not reliably assessable** *(2D depth foreshortening)* |
| **Punch Trajectory** | 15% | Assessable | Assessable (vertical linearity) | Assessable (lateral straightness) |
| **Rear-Hand Protection** | 15% | Assessable | Assessable *only if rear wrist visible* (else Not assessable) | Assessable |
| **Retraction** | 15% | Assessable | Assessable | **Not reliably assessable** *(depth path foreshortened)* |
| **Recovery to Guard** | 10% | Assessable | Assessable | Assessable |
| **Balance** | 10% | Assessable | Assessable (forward lean) | Assessable (lateral sway) |

> When a criterion is marked **Not assessable from this camera angle**, **zero points are deducted**; the remaining observable criteria weights are re-normalized cleanly to 100%.

---

## 3. Standardized Architecture Roadmap (Next Techniques)

The exact same 6-phase temporal pipeline, torso normalization, camera-angle observability matrix, and confidence engine will extend sequentially once Jab is validated with coaches:

1. **Cross (Rear Straight):** Adds rear-foot pivot, hip/shoulder rotational transfer, lead-hand cheek protection, and centerline alignment.
2. **Lead & Rear Hook:** Evaluates bent-elbow structural lock (~80°–110°), horizontal arc plane, torso/hip rotation, and opposite-hand guard.
3. **Lead & Rear Uppercut:** Evaluates slight knee dip (not excessive waist drop), compact vertical drive, elbow tucked close to torso, and immediate guard reset.
4. **Combinations (`Jab-Cross`, `Jab-Hook`, `Jab-Cross-Hook`):** Evaluates inter-punch rhythm, hand-swap guard discipline, and post-combo recovery.

---

## 4. Phase 11 — Coach Calibration Protocol

To prevent inflated or arbitrary scoring and progressively align automated scores with qualified coaches:

1. **Calibration Tiers:**
   - `Excellent` -> Target score band **85–100**
   - `Good` -> Target score band **72–84**
   - `Acceptable` -> Target score band **58–71**
   - `Needs improvement` -> Target score band **40–57**
   - `Incorrect` -> Target score band **0–39** (or rejected as non-punch if movement is invalid)
2. **Evaluation Set Diversity:** Collect landmark-only authorized attempts across Beginners, Intermediate boxers, Experienced boxers, and Qualified coaches, covering Orthodox + Southpaw, Front + 45° + Side camera angles, varied body proportions, and slow vs fast jabs.
3. **Metrics Tracked (`evaluateCalibrationAlignment` in `src/live/jabAnalyzer.ts`):**
   - Mean Absolute Error (MAE) against coach tier midpoints
   - Tier agreement rate (% within target band)
   - Score repeatability (standard deviation across repeated similar attempts)
   - False positive rate on non-punches / wrong punches
   - Camera-angle bias & stance symmetry check
