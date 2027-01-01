import { fireEvent, render, screen } from '@testing-library/react-native';

import { SignedOutTab } from '../SignedOutTab';

jest.mock('expo-router', () => ({ useIsFocused: () => true }));

const noop = () => undefined;

async function show(over: Partial<Parameters<typeof SignedOutTab>[0]> = {}) {
  await render(
    <SignedOutTab
      tab="bookings"
      onSignIn={noop}
      onCreateAccount={noop}
      onBrowse={noop}
      {...over}
    />,
  );
}

it('Bookings opens on a photo cover with its page title, then what the tab holds', async () => {
  await show();
  expect(screen.getByRole('header', { name: 'Bookings' })).toBeTruthy();
  expect(screen.getByRole('header', { name: 'Your bookings live here' })).toBeTruthy();
  expect(screen.getByText('What you’ll find here')).toBeTruthy();
  expect(
    screen.getByLabelText(
      'Bookings you made as a guest. Use the same email and we’ll help you add them',
    ),
  ).toBeTruthy();
});

it('Saved has its own title, words and photos', async () => {
  await show({ tab: 'saved' });
  expect(screen.getByRole('header', { name: 'Saved' })).toBeTruthy();
  expect(screen.getByRole('header', { name: 'Keep the places you like' })).toBeTruthy();
  expect(
    screen.getByRole('image', { name: 'An apartment, an event and a hotel, each saved' }),
  ).toBeTruthy();
  expect(screen.queryByText('Terms')).toBeNull();
});

it('Wallet says what it does today, and nothing about adding or withdrawing', async () => {
  await show({ tab: 'wallet' });
  expect(screen.getByRole('header', { name: 'Wallet' })).toBeTruthy();
  expect(screen.getByRole('header', { name: 'Your Bookhushly wallet' })).toBeTruthy();
  expect(screen.queryByText(/add money|withdraw/i)).toBeNull();
  // Card payments aren't in it, only the wallet's own.
  expect(screen.getByText('Every wallet payment in one list')).toBeTruthy();
});

it('Sign in and Create account call their handlers, 16 pt apart', async () => {
  const onSignIn = jest.fn();
  const onCreateAccount = jest.fn();
  await show({ onSignIn, onCreateAccount });
  expect(screen.getByTestId('signed-out-actions')).toHaveStyle({ gap: 16 });
  await fireEvent.press(screen.getByText('Sign in'));
  await fireEvent.press(screen.getByText('Create account'));
  expect(onSignIn).toHaveBeenCalledTimes(1);
  expect(onCreateAccount).toHaveBeenCalledTimes(1);
});

it.each([
  ['Hotels', 'hotels'],
  ['Apartments', 'serviced_apartments'],
  ['Events', 'events'],
])('the %s tile browses without an account', async (label, category) => {
  const onBrowse = jest.fn();
  await show({ onBrowse });
  await fireEvent.press(screen.getByRole('button', { name: label }));
  expect(onBrowse).toHaveBeenCalledWith(category);
});
