import { Boxer, RoundReview, WeeklyTrend } from '../types';

export const mockLastRound: RoundReview = {
  total_score: 82,
  level: 'Intermediate',
  punch_count: 58,
  duration_sec: 60,
  parts: {
    guard: 14,
    stance: 17,
    technique: 18,
    footwork: 16,
    work_rate: 17,
  },
  top_fixes: [
    {
      mistake_type: 'guard_drop',
      title: 'Right hand drops after jab',
      why: 'Leaves your left temple completely unguarded against opponent counters.',
      fix: 'Glue your right glove to your cheekbone while the left jab extends.',
      drill: {
        name: 'Tennis Ball Cheek Hold',
        reps: '3 sets x 30 jabs',
        rest_sec: 30,
        description: 'Tuck a tennis ball under your chin and keep right thumb touching cheek while snapping jabs.',
      },
    },
    {
      mistake_type: 'elbow_flare',
      title: 'Flaring right elbow before cross',
      why: 'Telegraphs your straight punch and exposes your liver/ribs.',
      fix: 'Drive straight down the pipe from the shoulder without flaring the elbow outward.',
      drill: {
        name: 'Wall Shadowboxing',
        reps: '4 sets x 20 crosses',
        rest_sec: 45,
        description: 'Stand parallel with right shoulder 2 inches from a wall; throw straight crosses without touching the wall.',
      },
    },
    {
      mistake_type: 'chin_up',
      title: 'Chin creeps up when tired',
      why: 'Exposes your jaw to knockout hooks as fatigue sets in during the final 20 seconds.',
      fix: 'Keep eyes looking through your eyebrows with chin tucked into the chest notch.',
      drill: {
        name: 'Deck of Cards Chin Squeeze',
        reps: '3 x 60s rounds',
        rest_sec: 30,
        description: 'Hold a folded playing card between chin and collarbone while shadowboxing.',
      },
    },
  ],
  encouragement: 'Heavy volume with explosive counter-punches! Clean up that rear guard and you are sparring-ready.',
};

export const mockBoxers: Boxer[] = [
  { id: 'boxer-1', gym_id: 'gym-1', gym_name: 'Madras Boxing Club', gym_area: 'Mylapore', name: 'Karthik Raja', level: 'Intermediate', joined_date: '2026-08-12', latest_score: 84, last_active: '2 hrs ago' },
  { id: 'boxer-2', gym_id: 'gym-1', gym_name: 'Madras Boxing Club', gym_area: 'Mylapore', name: 'Siva Shankar', level: 'Developing', joined_date: '2026-09-01', latest_score: 72, last_active: 'Today' },
  { id: 'boxer-3', gym_id: 'gym-2', gym_name: 'Marina Warriors', gym_area: 'Santhome', name: 'Arun Kumar', level: 'Sparring-ready', joined_date: '2026-05-10', latest_score: 91, last_active: 'Yesterday' },
  { id: 'boxer-4', gym_id: 'gym-2', gym_name: 'Marina Warriors', gym_area: 'Santhome', name: 'Priya Sundaram', level: 'Intermediate', joined_date: '2026-07-15', latest_score: 79, last_active: '3 hrs ago' },
  { id: 'boxer-5', gym_id: 'gym-3', gym_name: 'Anna Nagar Punchers', gym_area: 'Anna Nagar', name: 'Dinesh Balan', level: 'Beginner', joined_date: '2026-10-02', latest_score: 58, last_active: 'Today' },
  { id: 'boxer-6', gym_id: 'gym-3', gym_name: 'Anna Nagar Punchers', gym_area: 'Anna Nagar', name: 'Manoj Prabhakar', level: 'Developing', joined_date: '2026-09-20', latest_score: 66, last_active: '2 days ago' },
];

export const mockTrends: WeeklyTrend[] = [
  { week: 'W1', avg_score: 62, guard_avg: 11, stance_avg: 12, rounds_count: 320 },
  { week: 'W2', avg_score: 65, guard_avg: 12, stance_avg: 13, rounds_count: 350 },
  { week: 'W3', avg_score: 69, guard_avg: 13, stance_avg: 14, rounds_count: 410 },
  { week: 'W4', avg_score: 72, guard_avg: 14, stance_avg: 14, rounds_count: 440 },
  { week: 'W5', avg_score: 75, guard_avg: 15, stance_avg: 15, rounds_count: 460 },
  { week: 'W6', avg_score: 78, guard_avg: 15, stance_avg: 16, rounds_count: 510 },
  { week: 'W7', avg_score: 80, guard_avg: 16, stance_avg: 17, rounds_count: 530 },
  { week: 'W8', avg_score: 83, guard_avg: 17, stance_avg: 17, rounds_count: 580 },
];
