import type { LiveViewProps } from './types.ts';

/**
 * Phone version. Live pose tracking on Android needs native camera and model modules,
 * which only run in a development build, not in Expo Go. Until those are added the
 * screen shows a message instead (see src/app/live/[id].tsx).
 */
export function LiveView(_props: LiveViewProps) {
  return null;
}
