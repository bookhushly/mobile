import { useIsFocused } from 'expo-router';
import { StatusBar, type StatusBarStyle } from 'expo-status-bar';
import { createContext, useContext } from 'react';

/**
 * True around screens that something other than a route covers (the tour, the notifications
 * primer): they are still focused beneath it, but the clock belongs to the cover.
 */
export const StatusBarCover = createContext(false);

type Props = { style: StatusBarStyle };

/**
 * A status bar style that holds only while its screen is in front. Mounted `<StatusBar>`s stack and
 * the newest wins, and a stack screen stays mounted under the one pushed over it, so a plain
 * `style="light"` on a dark hero kept white icons over the next, white screen. Inside a navigator
 * only (`useIsFocused`).
 */
export function FocusStatusBar({ style }: Props) {
  const covered = useContext(StatusBarCover);
  return useIsFocused() && !covered ? <StatusBar style={style} /> : null;
}
