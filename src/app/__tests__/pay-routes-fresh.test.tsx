import { render } from '@testing-library/react-native';
import type { ComponentType } from 'react';

import CarRequestRoute from '@/app/(customer)/car-rental/[id]/index';
import LogisticsRequestRoute from '@/app/(customer)/logistics/[id]/index';
import PayRoute from '@/app/(customer)/pay/[kind]/[bookingId]';
import SecurityRequestRoute from '@/app/(customer)/security/[id]/index';

const mockNav: { params: Record<string, string> } = { params: {} };
jest.mock('expo-router', () => ({
  router: { back: jest.fn(), canGoBack: () => true, replace: jest.fn(), push: jest.fn() },
  useLocalSearchParams: () => mockNav.params,
}));
jest.mock('@/features/auth/hooks/useAuth', () => ({
  useAuth: (pick: (s: { state: { status: 'signedIn'; userId: string } }) => unknown) =>
    pick({ state: { status: 'signedIn', userId: 'u1' } }),
}));

// Stand-ins that count how often the page starts fresh, which is when its payment state resets.
const mockOpened = jest.fn();
function mockPage() {
  const { useEffect } = jest.requireActual<typeof import('react')>('react');
  return function Page() {
    useEffect(() => {
      mockOpened();
    }, []);
    return null;
  };
}
jest.mock('@/features/customer/hooks/useTripScreen', () => ({ bookingForType: jest.fn() }));
jest.mock('@/features/customer/screens/PayScreen', () => ({ PayScreen: mockPage() }));
jest.mock('@/features/customer/screens/CarRequestScreen', () => ({ CarRequestScreen: mockPage() }));
jest.mock('@/features/customer/screens/LogisticsRequestScreen', () => ({
  LogisticsRequestScreen: mockPage(),
}));
jest.mock('@/features/customer/screens/SecurityRequestScreen', () => ({
  SecurityRequestScreen: mockPage(),
}));

const A = '0b6f1f4e-2c1a-4f6e-9a39-6f0e7d2b9c11';
const B = '0b6f1f4e-2c1a-4f6e-9a39-6f0e7d2b9c12';

// A link or a notification reuses a page that is already open: what happened to one payment must
// never show on another.
it.each<[string, ComponentType]>([
  ['pay', PayRoute],
  ['car rental', CarRequestRoute],
  ['logistics', LogisticsRequestRoute],
  ['security', SecurityRequestRoute],
])('%s: another booking opens its own page, the same one stays', async (_name, Route) => {
  mockOpened.mockClear();
  mockNav.params = { kind: 'hotel', bookingId: A, id: A };
  const view = await render(<Route />);
  await view.rerender(<Route />);
  expect(mockOpened).toHaveBeenCalledTimes(1);
  mockNav.params = { kind: 'hotel', bookingId: B, id: B };
  await view.rerender(<Route />);
  expect(mockOpened).toHaveBeenCalledTimes(2);
});
