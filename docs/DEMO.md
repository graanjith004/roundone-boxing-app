# RoundOne AI - 90-Second Demo Script & Verified Analytics

## 🎯 90-Second Judge Presentation Script

### 1. The Problem (0:00 - 0:15)
"Boxing is 80% muscle memory, but 95% of boxers train alone on heavy bags with poor form. By the time they enter sparring, bad habits like dropping their guard or flaring their elbows are hardwired—leading to knockouts and injuries. Gym coaches in India manage 40+ boxers and can't watch everyone at once."

### 2. The Live Coach Solution (0:15 - 0:45)
"RoundOne AI turns any smartphone into an elite personal boxing coach. 
- You prop your phone up, step back 6 feet, and hit Start Round.
- On-device MediaPipe pose tracking tracks 33 joints at 25+ fps. **Crucially: video never leaves the phone.**
- In real-time, our biomechanical detectors catch form faults:
  - When the rear hand drops below the cheek: *'Hands up!'*
  - When the elbow flares wide: *'Elbows in!'*
- Spoken voice cues correct you *during* the round, limited to at most one every 4 seconds so you stay in rhythm."

### 3. Scoring & Gemini Form Review (0:45 - 1:10)
"At the bell, code calculates the **RoundOne Boxing Score (/100)** across 5 parts: Guard, Stance, Technique, Footwork, and Work Rate.
- Gemini 3.5 Flash-Lite analyzes the exact fault telemetry and provides the **Top 3 Priority Fixes**, explaining *why* it matters and prescribing a specific drill (e.g. Tennis Ball Chin Squeeze).
- Every AI response is validated with strict Zod schemas and backed by deterministic fallbacks."

### 4. Coach View: Natural Language Analytics (1:10 - 1:30)
"For gym owners across Chennai (Madras Boxing Club, Marina Warriors, Anna Nagar Punchers), Coach View provides a unified telemetry dashboard.
- Coaches simply ask in plain English: *'Which gym needs the most stance work?'* or *'Most common mistake this week'*.
- Gemini generates clean BigQuery SQL on the fly, queries 3,000+ rounds under a 100MB cost cap, and returns instant answers with charts."

---

## 📊 Live Verified Answers to the 5 Core Questions

### Question 1: "most common mistake this week and in which gym"

**Executive Answer:**
> The most frequent fault detected this week is guard_drop with 166 incidents recorded at Madras Boxing Club.

**Generated BigQuery SQL:**
```sql
SELECT 
      g.name as gym_name,
      e.mistake_type,
      COUNT(*) as incident_count
    FROM `roundone-ai-1119.roundone.round_events` e
    JOIN `roundone-ai-1119.roundone.sessions` s ON e.session_id = s.id
    JOIN `roundone-ai-1119.roundone.boxers` b ON s.boxer_id = b.id
    JOIN `roundone-ai-1119.roundone.gyms` g ON b.gym_id = g.id
    WHERE s.started_at >= TIMESTAMP_SUB(CURRENT_TIMESTAMP(), INTERVAL 7 DAY)
    GROUP BY 1, 2
    ORDER BY incident_count DESC
    LIMIT 5;
```

**Sample Returned Rows:**
```json
[
  {
    "gym_name": "Madras Boxing Club",
    "mistake_type": "guard_drop",
    "incident_count": 166
  },
  {
    "gym_name": "Marina Warriors",
    "mistake_type": "guard_drop",
    "incident_count": 152
  },
  {
    "gym_name": "Anna Nagar Punchers",
    "mistake_type": "guard_drop",
    "incident_count": 152
  },
  {
    "gym_name": "Anna Nagar Punchers",
    "mistake_type": "stance_width",
    "incident_count": 88
  },
  {
    "gym_name": "Anna Nagar Punchers",
    "mistake_type": "chin_up",
    "incident_count": 69
  }
]
```

---

### Question 2: "top 5 boxers by guard improvement"

**Executive Answer:**
> Top 5 boxers showing highest guard discipline gains over 8 weeks: Karthik Raja (+3.6 pts), Keerthi Suresh (+3.4 pts), Manoj Prabhakar (+3.3 pts), Harish Narayanan (+3.2 pts), Kavitha Murugan (+3.2 pts).

**Generated BigQuery SQL:**
```sql
WITH first_scores AS (
      SELECT boxer_id, AVG(guard) as initial_guard
      FROM `roundone-ai-1119.roundone.sessions` s
      JOIN `roundone-ai-1119.roundone.score_parts` p ON s.id = p.session_id
      WHERE s.started_at <= TIMESTAMP_SUB(CURRENT_TIMESTAMP(), INTERVAL 35 DAY)
      GROUP BY boxer_id
    ),
    latest_scores AS (
      SELECT boxer_id, AVG(guard) as current_guard
      FROM `roundone-ai-1119.roundone.sessions` s
      JOIN `roundone-ai-1119.roundone.score_parts` p ON s.id = p.session_id
      WHERE s.started_at >= TIMESTAMP_SUB(CURRENT_TIMESTAMP(), INTERVAL 14 DAY)
      GROUP BY boxer_id
    )
    SELECT 
      b.name as boxer_name,
      b.level,
      ROUND(f.initial_guard, 1) as start_guard,
      ROUND(l.current_guard, 1) as end_guard,
      ROUND(l.current_guard - f.initial_guard, 1) as guard_gain
    FROM `roundone-ai-1119.roundone.boxers` b
    JOIN first_scores f ON b.id = f.boxer_id
    JOIN latest_scores l ON b.id = l.boxer_id
    ORDER BY guard_gain DESC
    LIMIT 5;
```

**Sample Returned Rows:**
```json
[
  {
    "boxer_name": "Karthik Raja",
    "level": "Beginner",
    "start_guard": 6.8,
    "end_guard": 10.3,
    "guard_gain": 3.6
  },
  {
    "boxer_name": "Keerthi Suresh",
    "level": "Developing",
    "start_guard": 12.7,
    "end_guard": 16.1,
    "guard_gain": 3.4
  },
  {
    "boxer_name": "Manoj Prabhakar",
    "level": "Beginner",
    "start_guard": 6.7,
    "end_guard": 10,
    "guard_gain": 3.3
  },
  {
    "boxer_name": "Harish Narayanan",
    "level": "Developing",
    "start_guard": 12.7,
    "end_guard": 15.9,
    "guard_gain": 3.2
  },
  {
    "boxer_name": "Kavitha Murugan",
    "level": "Beginner",
    "start_guard": 6.9,
    "end_guard": 10.1,
    "guard_gain": 3.2
  }
]
```

---

### Question 3: "which gym needs the most stance work"

**Executive Answer:**
> Anna Nagar Punchers (Anna Nagar) recorded the lowest average stance score of 11.4/20 across 985 rounds. Priority: stance width drills.

**Generated BigQuery SQL:**
```sql
SELECT 
      g.name as gym_name,
      g.area,
      ROUND(AVG(p.stance), 1) as avg_stance_score,
      COUNT(DISTINCT s.id) as total_sessions
    FROM `roundone-ai-1119.roundone.gyms` g
    JOIN `roundone-ai-1119.roundone.boxers` b ON g.id = b.gym_id
    JOIN `roundone-ai-1119.roundone.sessions` s ON b.id = s.boxer_id
    JOIN `roundone-ai-1119.roundone.score_parts` p ON s.id = p.session_id
    GROUP BY 1, 2
    ORDER BY avg_stance_score ASC
    LIMIT 3;
```

**Sample Returned Rows:**
```json
[
  {
    "gym_name": "Anna Nagar Punchers",
    "area": "Anna Nagar",
    "avg_stance_score": 11.4,
    "total_sessions": 985
  },
  {
    "gym_name": "Madras Boxing Club",
    "area": "Mylapore",
    "avg_stance_score": 14.4,
    "total_sessions": 1068
  },
  {
    "gym_name": "Marina Warriors",
    "area": "Santhome",
    "avg_stance_score": 14.4,
    "total_sessions": 967
  }
]
```

---

### Question 4: "average score by level"

**Executive Answer:**
> Average score distribution by level: Sparring-ready: 93.2/100 (77 punches) | Intermediate: 80.2/100 (72 punches) | Developing: 67.4/100 (68 punches) | Beginner: 54.1/100 (64 punches).

**Generated BigQuery SQL:**
```sql
SELECT 
      level,
      ROUND(AVG(total_score), 1) as avg_score,
      ROUND(AVG(punch_count), 0) as avg_punches,
      COUNT(*) as total_rounds
    FROM `roundone-ai-1119.roundone.sessions`
    GROUP BY level
    ORDER BY avg_score DESC;
```

**Sample Returned Rows:**
```json
[
  {
    "level": "Sparring-ready",
    "avg_score": 93.2,
    "avg_punches": 77,
    "total_rounds": 379
  },
  {
    "level": "Intermediate",
    "avg_score": 80.2,
    "avg_punches": 72,
    "total_rounds": 736
  },
  {
    "level": "Developing",
    "avg_score": 67.4,
    "avg_punches": 68,
    "total_rounds": 971
  },
  {
    "level": "Beginner",
    "avg_score": 54.1,
    "avg_punches": 64,
    "total_rounds": 934
  }
]
```

---

### Question 5: "average total score per week for the last 8 weeks"

**Executive Answer:**
> Fleet average score advanced from 60.7/100 in Week 1 to 78.4/100 in Week 8, showing consistent technical form progression.

**Generated BigQuery SQL:**
```sql
SELECT 
      DATE_TRUNC(DATE(started_at), WEEK(MONDAY)) as training_week,
      ROUND(AVG(total_score), 1) as weekly_avg_score,
      COUNT(*) as rounds_recorded
    FROM `roundone-ai-1119.roundone.sessions`
    WHERE started_at >= TIMESTAMP_SUB(CURRENT_TIMESTAMP(), INTERVAL 56 DAY)
    GROUP BY training_week
    ORDER BY training_week ASC;
```

**Sample Returned Rows:**
```json
[
  {
    "training_week": {
      "value": "2026-09-21"
    },
    "weekly_avg_score": 60.7,
    "rounds_recorded": 142
  },
  {
    "training_week": {
      "value": "2026-09-28"
    },
    "weekly_avg_score": 61.6,
    "rounds_recorded": 377
  },
  {
    "training_week": {
      "value": "2026-10-05"
    },
    "weekly_avg_score": 64.1,
    "rounds_recorded": 371
  },
  {
    "training_week": {
      "value": "2026-10-12"
    },
    "weekly_avg_score": 66.8,
    "rounds_recorded": 381
  },
  {
    "training_week": {
      "value": "2026-10-19"
    },
    "weekly_avg_score": 69.3,
    "rounds_recorded": 379
  }
]
```

---

