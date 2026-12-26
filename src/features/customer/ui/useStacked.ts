import { useWindowDimensions } from 'react-native';

const NARROW = 360;
const LARGE_TEXT = 1.2;

/** Narrow phones and larger text: facts that sit side by side go one under the other, all left. */
export function useStacked(): boolean {
  const { width, fontScale } = useWindowDimensions();
  return width < NARROW || fontScale > LARGE_TEXT;
}
