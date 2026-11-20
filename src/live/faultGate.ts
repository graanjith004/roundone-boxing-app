import type { MistakeType } from './types';

/**
 * Turns a noisy per-frame fault signal into discrete events:
 * a fault must be present for `persistence` consecutive frames, and the
 * same fault type is not reported again within `cooldownMs`.
 */
export class FaultGate {
  private streak = new Map<MistakeType, number>();
  private lastEmit = new Map<MistakeType, number>();

  constructor(
    private readonly persistence: number,
    private readonly cooldownMs: number,
  ) {}

  /** Call once per frame per fault type. Returns true when an event should be recorded. */
  update(type: MistakeType, present: boolean, nowMs: number): boolean {
    if (!present) {
      this.streak.set(type, 0);
      return false;
    }
    const n = (this.streak.get(type) ?? 0) + 1;
    this.streak.set(type, n);
    if (n < this.persistence) return false;
    const last = this.lastEmit.get(type);
    if (last !== undefined && nowMs - last < this.cooldownMs) return false;
    this.lastEmit.set(type, nowMs);
    return true;
  }
}
