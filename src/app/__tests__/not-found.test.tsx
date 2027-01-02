import { fireEvent, render, screen } from '@testing-library/react-native';
import { router } from 'expo-router';

import NotFoundRoute from '@/app/+not-found';

jest.mock('expo-router', () => ({ router: { replace: jest.fn() } }));

it('a link to nowhere says so and leads back to the start', async () => {
  const replace = jest.spyOn(router, 'replace');
  await render(<NotFoundRoute />);
  expect(screen.getByRole('header', { name: 'This page isn’t in the app' })).toBeTruthy();
  await fireEvent.press(screen.getByRole('button', { name: 'Go to the start' }));
  expect(replace).toHaveBeenCalledWith('/');
});
