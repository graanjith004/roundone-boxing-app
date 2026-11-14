import type { Stance } from './pose.ts';
import type { MistakeId, RoundStats } from './tracker.ts';

export type LiveStatus = 'idle' | 'loading' | 'ready' | 'nocamera' | 'error';

export interface LiveViewProps {
  /** While true the camera runs and the round is tracked. Setting it false ends the round. */
  running: boolean;
  stance: Stance;
  onStatus: (status: LiveStatus) => void;
  /** A short coaching cue to speak now. */
  onCue: (id: MistakeId) => void;
  /** Called about twice a second while running; `seen` is false when no body is in view. */
  onUpdate: (stats: RoundStats, seen: boolean) => void;
  /** Called once when the round ends, with the final counts. */
  onFinish: (stats: RoundStats) => void;
}
