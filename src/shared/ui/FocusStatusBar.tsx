import { useIsFocused } from 'expo-router';
import { StatusBar, type StatusBarStyle } from 'expo-status-bar';

type Props = { style: StatusBarStyle };

/**
 * A status bar style that holds only while its screen is in front. Mounted `<StatusBar>`s stack and
 * the newest wins, and a stack screen stays mounted under the one pushed over it, so a plain
 * `style="light"` on a dark hero kept white icons over the next, white screen. Inside a navigator
 * only (`useIsFocused`).
 */
export function FocusStatusBar({ style }: Props) {
  return useIsFocused() ? <StatusBar style={style} /> : null;
}
