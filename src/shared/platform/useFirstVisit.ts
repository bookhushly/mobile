import { useIsFocused } from 'expo-router';
import { useState } from 'react';

/** True while the screen is in front for the first time; false for good once it is left. */
export function useFirstVisit(): boolean {
  const focused = useIsFocused();
  const [visit, setVisit] = useState<'before' | 'during' | 'over'>('before');
  if (visit === 'before' && focused) setVisit('during');
  if (visit === 'during' && !focused) setVisit('over');
  return focused && visit !== 'over';
}
