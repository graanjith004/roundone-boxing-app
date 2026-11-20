/**
 * Screen Wake Lock helper — keeps the phone display awake during a round.
 * Falls back silently on browsers that do not support Wake Lock.
 */

interface WakeLockSentinelLike {
  released: boolean;
  release(): Promise<void>;
}

interface NavigatorWithWakeLock {
  wakeLock?: {
    request(type: 'screen'): Promise<WakeLockSentinelLike>;
  };
}

export class ScreenWakeLock {
  private sentinel: WakeLockSentinelLike | null = null;
  private wanted = false;
  private readonly onVisibility = () => {
    if (this.wanted && typeof document !== 'undefined' && document.visibilityState === 'visible') {
      void this.acquire();
    }
  };

  async acquire(): Promise<boolean> {
    this.wanted = true;
    if (typeof document !== 'undefined') {
      document.removeEventListener('visibilitychange', this.onVisibility);
      document.addEventListener('visibilitychange', this.onVisibility);
    }
    const nav = (typeof navigator !== 'undefined' ? navigator : null) as NavigatorWithWakeLock | null;
    if (!nav?.wakeLock?.request) return false;
    try {
      this.sentinel = await nav.wakeLock.request('screen');
      return true;
    } catch {
      return false;
    }
  }

  async release(): Promise<void> {
    this.wanted = false;
    if (typeof document !== 'undefined') {
      document.removeEventListener('visibilitychange', this.onVisibility);
    }
    if (this.sentinel && !this.sentinel.released) {
      try {
        await this.sentinel.release();
      } catch {
        // Ignore release errors when tab is already hidden
      }
    }
    this.sentinel = null;
  }
}
