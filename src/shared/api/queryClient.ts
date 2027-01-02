import { focusManager, onlineManager, QueryClient } from '@tanstack/react-query';
import * as Network from 'expo-network';
import { AppState, Platform } from 'react-native';

import { isRetryable, type ApiError } from '@/shared/lib/errors';

function isApiError(e: unknown): e is ApiError {
  return typeof e === 'object' && e !== null && 'kind' in e;
}

export function shouldRetryQuery(failureCount: number, error: unknown): boolean {
  return failureCount < 2 && isApiError(error) && isRetryable(error);
}

export const queryClient = new QueryClient({
  defaultOptions: {
    queries: { retry: shouldRetryQuery, staleTime: 30_000, refetchOnReconnect: true },
    // A tapped save is tried now and fails now. By default TanStack holds it while the phone is
    // offline: the button spins, and the save goes out later, when nobody expects it. Reads keep
    // the default on purpose: `paused` is what shows saved tickets and gate lists at once.
    mutations: { networkMode: 'always' },
  },
});

export function setupQueryManagers(): () => void {
  const appSub = AppState.addEventListener('change', (s) => {
    if (Platform.OS !== 'web') focusManager.setFocused(s === 'active');
  });
  onlineManager.setEventListener((setOnline) => {
    void Network.getNetworkStateAsync().then((s) => {
      setOnline(s.isConnected === true);
    });
    const sub = Network.addNetworkStateListener((s) => {
      setOnline(s.isConnected === true);
    });
    return () => {
      sub.remove();
    };
  });
  return () => {
    appSub.remove();
  };
}
