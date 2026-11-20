import { Boxer, RoundReview, WeeklyTrend } from '../types';
import { mockLastRound, mockBoxers, mockTrends } from './mockData';

export const dataService = {
  async getLastRound(): Promise<RoundReview> {
    return mockLastRound;
  },

  async getBoxers(): Promise<Boxer[]> {
    try {
      const res = await fetch('/api/boxers');
      if (res.ok) {
        const json = await res.json();
        if (Array.isArray(json) && json.length > 0) {
          return json;
        }
      }
    } catch {
      // Fallback cleanly to mock data when API isn't available
    }
    return mockBoxers;
  },

  async getWeeklyTrends(): Promise<WeeklyTrend[]> {
    return mockTrends;
  },

  async submitRoundReview(payload: {
    durationSec: number;
    punchCount: number;
    events: unknown[];
    language?: string;
  }): Promise<RoundReview> {
    try {
      const res = await fetch('/api/review', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      if (res.ok) {
        return await res.json();
      }
    } catch (e) {
      console.warn('API review failed, returning local computed review', e);
    }
    return mockLastRound;
  },

  async askData(question: string): Promise<{
    answer: string;
    sql: string;
    rows: Record<string, unknown>[];
  }> {
    try {
      const res = await fetch('/api/ask', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ question }),
      });
      if (res.ok) {
        return await res.json();
      }
    } catch (e) {
      console.warn('Ask data API error', e);
    }
    return {
      answer: 'Showing simulated analytics across 40 Chennai boxers. Most common fault this week was guard_drop across Madras Boxing Club.',
      sql: 'SELECT mistake_type, COUNT(*) as count FROM `roundone-ai-1119.roundone.round_events` GROUP BY 1 ORDER BY count DESC LIMIT 5;',
      rows: [
        { mistake_type: 'guard_drop', count: 482 },
        { mistake_type: 'stance_width', count: 310 },
        { mistake_type: 'elbow_flare', count: 289 },
        { mistake_type: 'no_hip_turn', count: 215 },
        { mistake_type: 'chin_up', count: 180 },
      ],
    };
  },
};
