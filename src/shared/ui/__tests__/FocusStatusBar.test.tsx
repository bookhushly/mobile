import { render, screen } from '@testing-library/react-native';
import { useIsFocused } from 'expo-router';

import { FocusStatusBar, StatusBarCover } from '@/shared/ui/FocusStatusBar';

jest.mock('expo-router', () => ({ useIsFocused: jest.fn(() => true) }));
// The real component only talks to the native status bar; a plain view shows what was asked.
jest.mock('expo-status-bar', () => {
  const { createElement } = jest.requireActual<typeof import('react')>('react');
  const { View } = jest.requireActual<typeof import('react-native')>('react-native');
  return {
    StatusBar: ({ style }: { style?: string }) =>
      createElement(View, { testID: 'status-bar', accessibilityHint: style }),
  };
});
const mockFocused = jest.mocked(useIsFocused);

it('asks for its style while its screen is in front', async () => {
  mockFocused.mockReturnValue(true);
  await render(<FocusStatusBar style="light" />);
  expect(screen.getByTestId('status-bar')).toHaveProp('accessibilityHint', 'light');
});

// A pushed screen leaves this one mounted beneath it; a light bar kept mounted then showed white
// icons on the next, white screen (Choose tickets, 2026-12-23).
it('lets go of the status bar once another screen covers it', async () => {
  mockFocused.mockReturnValue(true);
  await render(<FocusStatusBar style="light" />);
  mockFocused.mockReturnValue(false);
  await screen.rerender(<FocusStatusBar style="light" />);
  expect(screen.queryByTestId('status-bar')).toBeNull();
});

// The tour and the notifications primer cover the tabs without being a route, so the tab beneath is
// still focused: its white icons stood on their white page (review of the Wallet tab, 2027-01-01).
it('lets go of it under a cover that isn’t a screen, and takes it back after', async () => {
  mockFocused.mockReturnValue(true);
  const page = (covered: boolean) => (
    <StatusBarCover value={covered}>
      <FocusStatusBar style="light" />
    </StatusBarCover>
  );
  await render(page(true));
  expect(screen.queryByTestId('status-bar')).toBeNull();
  await screen.rerender(page(false));
  expect(screen.getByTestId('status-bar')).toHaveProp('accessibilityHint', 'light');
});
