import { fireEvent, render, screen } from '@testing-library/react-native';

import { SignedOutAccount } from '../SignedOutAccount';

jest.mock('expo-web-browser', () => ({
  openBrowserAsync: jest.fn(() => Promise.resolve()),
}));
jest.mock('expo-router', () => ({ useIsFocused: () => true }));

const noop = () => undefined;

async function show(over: Partial<Parameters<typeof SignedOutAccount>[0]> = {}) {
  await render(
    <SignedOutAccount
      onSignIn={noop}
      onCreateAccount={noop}
      onChatWithNora={noop}
      onHelp={noop}
      onLegal={noop}
      {...over}
    />,
  );
}

it('opens on the cover with Account, then the welcome under the photos', async () => {
  await show();
  expect(screen.getByTestId('account-cover')).toBeTruthy();
  expect(screen.getByRole('header', { name: 'Account' })).toBeTruthy();
  expect(screen.getByRole('image', { name: 'A stay, an event and an apartment' })).toBeTruthy();
  expect(screen.getByRole('header', { name: 'Welcome to Bookhushly' })).toBeTruthy();
});

it('Create account and Sign in call their handlers', async () => {
  const onSignIn = jest.fn();
  const onCreateAccount = jest.fn();
  await show({ onSignIn, onCreateAccount });
  await fireEvent.press(screen.getByText('Create account'));
  await fireEvent.press(screen.getByText('Sign in'));
  expect(onCreateAccount).toHaveBeenCalledTimes(1);
  expect(onSignIn).toHaveBeenCalledTimes(1);
});

it('says what an account gives, each as one line for a screen reader', async () => {
  await show();
  expect(screen.getByText('With an account')).toBeTruthy();
  expect(
    screen.getByLabelText('Your tickets on your phone. Shown at the gate, even with no signal'),
  ).toBeTruthy();
  expect(screen.getByLabelText(/^Save places for later\./)).toBeTruthy();
  expect(screen.getByLabelText(/^Know what’s next\./)).toBeTruthy();
});

it('keeps Help and Legal, with no sign out or delete', async () => {
  const onHelp = jest.fn();
  const onLegal = jest.fn();
  await show({ onHelp, onLegal });
  await fireEvent.press(screen.getByRole('button', { name: 'Help centre' }));
  expect(onHelp).toHaveBeenCalledTimes(1);
  await fireEvent.press(screen.getByRole('button', { name: 'Terms' }));
  expect(onLegal).toHaveBeenLastCalledWith('terms');
  await fireEvent.press(screen.getByRole('button', { name: 'Privacy policy' }));
  expect(onLegal).toHaveBeenLastCalledWith('privacy');
  expect(screen.queryByText('Sign out')).toBeNull();
  expect(screen.queryByText('Delete account')).toBeNull();
});

it('Chat with Nora asks to sign in first', async () => {
  const onChatWithNora = jest.fn();
  await show({ onChatWithNora });
  await fireEvent.press(screen.getByText('Chat with Nora'));
  expect(onChatWithNora).toHaveBeenCalledTimes(1);
});
