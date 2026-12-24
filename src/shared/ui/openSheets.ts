import { useEffect } from 'react';
import { Platform } from 'react-native';
import { create } from 'zustand';

/** iOS: a sheet still counts this long after it closes, while it slides away. */
export const SHEET_GONE_MS = 600;

const useOpenSheets = create<{ count: number }>(() => ({ count: 0 }));
const add = (n: number) => {
  useOpenSheets.setState((s) => ({ count: s.count + n }));
};

/** The customer app's RN Modals report themselves here while on screen (not alerts or shares). */
export function useCountSheet(visible: boolean): void {
  useEffect(() => {
    if (!visible) return;
    add(1);
    return () => {
      if (Platform.OS === 'ios') setTimeout(add, SHEET_GONE_MS, -1);
      else add(-1);
    };
  }, [visible]);
}

/**
 * True while no sheet is on screen. A sheet that opens by itself must wait for this: iOS refuses
 * to present a second one, and RN never tries again, so it would count as open but never show.
 */
export const useNoSheetOpen = (): boolean => useOpenSheets((s) => s.count === 0);
