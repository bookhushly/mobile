import * as Haptics from 'expo-haptics';

/**
 * A success buzz for a customer confirmation (joined a waitlist). Haptic only: unlike
 * `createFeedback`, it never loads the gate's sounds (expo-audio), so a screen can import it
 * cheaply. Never throws.
 */
export function successHaptic(): void {
  void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => undefined);
}
