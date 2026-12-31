import * as Sentry from '@sentry/react-native';
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';

import * as identity from '@/features/customer/api/identityApi';
import { makeQueryClient, wrapper } from '@/features/customer/hooks/__tests__/customerTestUtils';
import { IdentityForm } from '@/features/customer/ui/wallet/IdentityForm';
import { errorFromResponse, type ApiError } from '@/shared/lib/errors';
import { err, ok } from '@/shared/lib/result';
import { plainKv } from '@/shared/platform/storage';
import { usePreventCapture } from '@/shared/platform/usePreventCapture';

jest.mock('expo-router', () => ({ useIsFocused: () => true }));
jest.mock('@/shared/platform/usePreventCapture');
jest.mock('@/shared/api/instance', () => ({
  api: {},
  clock: { serverNow: () => Date.parse('2026-12-31T13:20:00Z') },
}));
jest.mock('@/features/customer/api/identityApi');
jest.mock('@sentry/react-native', () => ({
  addBreadcrumb: jest.fn(),
  captureException: jest.fn(),
  captureMessage: jest.fn(),
}));

const api = jest.mocked(identity);
const NIN = '12345678901';
const answered = (status: number, code: string): ApiError =>
  errorFromResponse(status, { code, error: 'Said.' }, { get: () => null });

async function show() {
  const h = { onVerified: jest.fn(), onBack: jest.fn(), onHelp: jest.fn(), onSignIn: jest.fn() };
  const qc = makeQueryClient();
  await render(<IdentityForm checking={false} {...h} />, { wrapper: wrapper(qc) });
  return { ...h, qc };
}
const type = async (label: string, text: string) => {
  await fireEvent.changeText(screen.getByLabelText(label), text);
};
async function fill() {
  await type('First name', 'Ada');
  await type('Last name', 'Obi');
  await type('NIN (11 digits)', `${NIN}99`);
  await type('Date of birth', '14031994');
  await type('Phone number', '0801 234 5678');
  await type('Home address', '12 Sample Street');
  await type('City', 'Ikeja');
  await fireEvent.press(screen.getByRole('button', { name: 'State, Choose' }));
  await fireEvent.changeText(await screen.findByLabelText('Search states'), 'lag');
  await fireEvent.press(await screen.findByText('Lagos'));
}
const confirm = async () => {
  await fireEvent.press(screen.getByRole('button', { name: 'Confirm it’s me' }));
};

beforeEach(() => {
  jest.clearAllMocks();
  api.verifyIdentity.mockResolvedValue(ok(true));
  api.isVerified.mockResolvedValue(ok(false));
});

it('sends the details once, and forgets the NIN as it does', async () => {
  const set = jest.spyOn(plainKv, 'set');
  api.verifyIdentity.mockResolvedValue(err(answered(409, 'details_mismatch')));
  const h = await show();
  await fill();
  await confirm();
  expect(await screen.findByText('These details don’t match your NIN')).toBeTruthy();
  expect(api.verifyIdentity).toHaveBeenCalledWith(
    {},
    {
      first_name: 'Ada',
      last_name: 'Obi',
      nin: NIN,
      date_of_birth: '1994-03-14',
      phone: '0801 234 5678',
      address: '12 Sample Street',
      city: 'Ikeja',
      state: 'Lagos',
    },
  );
  expect(screen.getByLabelText('NIN (11 digits)').props.value).toBe('');
  expect(screen.getByLabelText('First name').props.value).toBe('Ada');
  const kept = JSON.stringify([
    set.mock.calls,
    jest.mocked(Sentry.addBreadcrumb).mock.calls,
    jest.mocked(Sentry.captureException).mock.calls,
    jest.mocked(Sentry.captureMessage).mock.calls,
    h.qc
      .getQueryCache()
      .getAll()
      .map((q) => q.state),
    h.qc
      .getMutationCache()
      .getAll()
      .map((m) => m.state),
  ]);
  expect(kept).not.toContain(NIN);
});

it('says what is missing and sends nothing', async () => {
  await show();
  await confirm();
  expect(await screen.findByText('Enter the 11 digits of your NIN')).toBeTruthy();
  expect(screen.getByText('Choose your state')).toBeTruthy();
  expect(api.verifyIdentity).not.toHaveBeenCalled();
});

it('goes on once it is confirmed', async () => {
  const h = await show();
  await fill();
  await confirm();
  expect(await screen.findByText('Your NIN is confirmed')).toBeTruthy();
  expect(h.onVerified).toHaveBeenCalledTimes(1);
});

it('after a lost answer, asks whether it went through before saying anything', async () => {
  api.verifyIdentity.mockResolvedValue(err({ kind: 'timeout' }));
  api.isVerified.mockResolvedValue(ok(true));
  const h = await show();
  await fill();
  await confirm();
  await waitFor(() => {
    expect(h.onVerified).toHaveBeenCalledTimes(1);
  });
});

it('offers a person when it isn’t accepted, and another try when it wasn’t checked', async () => {
  api.verifyIdentity.mockResolvedValueOnce(err(answered(503, 'try_later')));
  const h = await show();
  await fill();
  await confirm();
  expect(await screen.findByText('We can’t check your NIN right now')).toBeTruthy();
  expect(screen.queryByTestId('identity-help')).toBeNull();
  api.verifyIdentity.mockResolvedValueOnce(err(answered(409, 'not_accepted')));
  await type('NIN (11 digits)', NIN);
  await confirm();
  expect(await screen.findByText('We can’t accept these details')).toBeTruthy();
  await fireEvent.press(screen.getByTestId('identity-help'));
  expect(h.onHelp).toHaveBeenCalledTimes(1);
});

it('is kept out of screenshots, and says at the top that something is missing', async () => {
  await show();
  expect(usePreventCapture).toHaveBeenCalledWith('identity');
  const missed = 'Some details are missing or need another look';
  expect(screen.queryByText(missed)).toBeNull();
  await fireEvent.press(screen.getByRole('button', { name: 'Confirm it’s me' }));
  expect(screen.getByText(missed)).toBeTruthy();
});
