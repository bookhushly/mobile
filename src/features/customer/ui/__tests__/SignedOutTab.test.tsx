import { fireEvent, render, screen } from '@testing-library/react-native';

import { SignedOutTab } from '../SignedOutTab';

const noop = () => undefined;

it('bookings copy mentions adding website bookings', async () => {
  await render(<SignedOutTab tab="bookings" onSignIn={noop} onCreateAccount={noop} />);
  expect(screen.getByText('Your bookings live here')).toBeTruthy();
  expect(
    screen.getByText(
      'Booked on the website? Sign in with the same email and we’ll help you add them.',
    ),
  ).toBeTruthy();
});

it('saved shows its own heading and no help links', async () => {
  await render(<SignedOutTab tab="saved" onSignIn={noop} onCreateAccount={noop} />);
  expect(screen.getByText('Your saved places live here')).toBeTruthy();
  expect(screen.queryByText('Terms')).toBeNull();
});

it('Sign in and Create account call their handlers', async () => {
  const onSignIn = jest.fn();
  const onCreateAccount = jest.fn();
  await render(
    <SignedOutTab tab="bookings" onSignIn={onSignIn} onCreateAccount={onCreateAccount} />,
  );
  await fireEvent.press(screen.getByText('Sign in'));
  await fireEvent.press(screen.getByText('Create account'));
  expect(onSignIn).toHaveBeenCalledTimes(1);
  expect(onCreateAccount).toHaveBeenCalledTimes(1);
});

it('opens with the tab’s page title as the header, as Explore does', async () => {
  await render(<SignedOutTab tab="saved" onSignIn={noop} onCreateAccount={noop} />);
  expect(screen.getByRole('header', { name: 'Saved' })).toBeTruthy();
  expect(screen.getByText('Your saved places live here')).toBeTruthy();
});

it('keeps 16 pt between the buttons (8 pt grid)', async () => {
  await render(<SignedOutTab tab="saved" onSignIn={noop} onCreateAccount={noop} />);
  expect(screen.getByTestId('signed-out-actions')).toHaveStyle({ gap: 16 });
});

