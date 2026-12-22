import { createContext, useContext, type ReactNode } from 'react';

const InTabs = createContext(false);

/**
 * Wraps a tab navigator. Its screens end at the tab bar, which already takes the bottom safe
 * area, so `Screen` must not pad for it again (it left a 34 pt white band above the bar on
 * Explore and Bookings, 2026-12-22 screenshots).
 */
export function TabScreens({ children }: { children: ReactNode }) {
  return <InTabs.Provider value>{children}</InTabs.Provider>;
}

export function useInTabs(): boolean {
  return useContext(InTabs);
}
