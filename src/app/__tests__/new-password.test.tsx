import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { router } from 'expo-router';
import { BackHandler } from 'react-native';

import NewPasswordRoute from '@/app/(auth)/new-password';
import { resetPassword } from '@/features/auth/api/accountApi';
import { useAuth } from '@/features/auth/hooks/useAuth';
import { useAuthNotice } from '@/features/auth/hooks/useAuthNotice';

jest.mock('expo-router', () => ({
  router: { replace: jest.fn(), push: jest.fn(), back: jest.fn() },
}));
jest.mock('@/features/auth/api/accountApi', () => ({
  resetPassword: jest.fn(() => Promise.resolve({ ok: true, value: true })),
}));
jest.mock('@/shared/api/instance', () => ({ api: {} }));
jest.mock('@/shared/platform/secureStore', () => ({
  secureKv: {
    get: () => Promise.resolve(null),
    set: () => Promise.resolve(),
    delete: () => Promise.resolve(),
  },
}));
jest.mock('@/shared/supabase/client', () => ({
  STORAGE_KEY: 'bh-auth',
  sessionStore: { removeItem: () => Promise.resolve() },
  supabase: { auth: { signOut: () => Promise.resolve({ error: null }) } },
}));

const abandonRecovery = jest.fn<Promise<void>, []>();
const completeRecovery = jest.fn<Promise<boolean>, [string]>();
const replace = jest.mocked(router.replace);

beforeEach(() => {
  jest.clearAllMocks();
  abandonRecovery.mockResolvedValue(undefined);
  completeRecovery.mockResolvedValue(true);
  useAuth.setState({
    state: { status: 'signedIn', userId: 'u1', email: 'a@b.co' },
    recovery: true,
    abandonRecovery,
    completeRecovery,
  });
});

it('Cancel abandons the reset, then leaves for Welcome', async () => {
  await render(<NewPasswordRoute />);
  await fireEvent.press(screen.getByRole('button', { name: 'Cancel' }));
  await waitFor(() => {
    expect(replace).toHaveBeenCalledWith('/welcome');
  });
  expect(abandonRecovery).toHaveBeenCalledTimes(1);
  // The sign-out finished before the route left.
  expect(abandonRecovery.mock.invocationCallOrder[0]).toBeLessThan(
    replace.mock.invocationCallOrder[0] ?? 0,
  );
  expect(completeRecovery).not.toHaveBeenCalled();
});

it('Android back abandons the reset once, then leaves for Welcome', async () => {
  const back: { handler?: () => boolean } = {};
  jest.spyOn(BackHandler, 'addEventListener').mockImplementation((_e, handler) => {
    back.handler = handler as () => boolean;
    return { remove: jest.fn() };
  });
  await render(<NewPasswordRoute />);
  expect(back.handler?.()).toBe(true);
  expect(back.handler?.()).toBe(true);
  await waitFor(() => {
    expect(replace).toHaveBeenCalledWith('/welcome');
  });
  expect(abandonRecovery).toHaveBeenCalledTimes(1);
  expect(replace).toHaveBeenCalledTimes(1);
});

it('a successful save finishes the reset and never abandons it', async () => {
  await render(<NewPasswordRoute />);
  await fireEvent.changeText(screen.getByLabelText('New password'), 'Abcdefg1!');
  await fireEvent.press(screen.getByRole('button', { name: 'Save password' }));
  await waitFor(() => {
    expect(completeRecovery).toHaveBeenCalledWith('Abcdefg1!');
  });
  await screen.unmount();
  expect(abandonRecovery).not.toHaveBeenCalled();
  expect(replace).not.toHaveBeenCalled();
});

it('goes to Welcome when the password was saved but signing in with it failed', async () => {
  completeRecovery.mockResolvedValue(false);
  await render(<NewPasswordRoute />);
  await fireEvent.changeText(screen.getByLabelText('New password'), 'Abcdefg1!');
  await fireEvent.press(screen.getByRole('button', { name: 'Save password' }));
  await waitFor(() => {
    expect(replace).toHaveBeenCalledWith('/welcome');
  });
  expect(abandonRecovery).not.toHaveBeenCalled();
});

it('Android back while signing in with the saved password does not abandon the reset', async () => {
  const back: { handler?: () => boolean } = {};
  jest.spyOn(BackHandler, 'addEventListener').mockImplementation((_e, handler) => {
    back.handler = handler as () => boolean;
    return { remove: jest.fn() };
  });
  completeRecovery.mockReturnValue(new Promise(() => undefined));
  await render(<NewPasswordRoute />);
  await fireEvent.changeText(screen.getByLabelText('New password'), 'Abcdefg1!');
  await fireEvent.press(screen.getByRole('button', { name: 'Save password' }));
  await waitFor(() => {
    expect(completeRecovery).toHaveBeenCalledTimes(1);
  });
  expect(back.handler?.()).toBe(true);
  expect(abandonRecovery).not.toHaveBeenCalled();
});

it('unmounting mid-reset abandons it', async () => {
  await render(<NewPasswordRoute />);
  await screen.unmount();
  expect(abandonRecovery).toHaveBeenCalledTimes(1);
});

it('unmounting after the reset ended does nothing', async () => {
  await render(<NewPasswordRoute />);
  useAuth.setState({ recovery: false });
  await screen.unmount();
  expect(abandonRecovery).not.toHaveBeenCalled();
});

describe('while the save is in flight', () => {
  async function startSave() {
    let answer: (v: { ok: true; value: true }) => void = () => undefined;
    jest.mocked(resetPassword).mockReturnValueOnce(
      new Promise((r) => {
        answer = r;
      }),
    );
    await render(<NewPasswordRoute />);
    await fireEvent.changeText(screen.getByLabelText('New password'), 'Abcdefg1!');
    await fireEvent.press(screen.getByRole('button', { name: 'Save password' }));
    return async () => {
      await act(async () => {
        answer({ ok: true, value: true });
        await Promise.resolve();
      });
    };
  }

  beforeEach(() => {
    useAuthNotice.setState({ notice: null });
  });

  it('Cancel and Android back wait: leaving cannot undo a save already sent', async () => {
    const back: { handler?: () => boolean } = {};
    jest.spyOn(BackHandler, 'addEventListener').mockImplementation((_e, handler) => {
      back.handler = handler as () => boolean;
      return { remove: jest.fn() };
    });
    const answer = await startSave();
    expect(screen.queryByRole('button', { name: 'Cancel' })).toBeNull();
    expect(back.handler?.()).toBe(true);
    expect(abandonRecovery).not.toHaveBeenCalled();
    await answer();
    expect(completeRecovery).toHaveBeenCalledWith('Abcdefg1!');
  });

  it('taken off the screen: never signs in, and says the password was saved', async () => {
    const answer = await startSave();
    await screen.unmount();
    useAuth.setState({ state: { status: 'signedOut' }, recovery: false });
    await answer();
    expect(completeRecovery).not.toHaveBeenCalled();
    expect(useAuthNotice.getState().notice).toBe('passwordSaved');
  });

  it('leaves a later sign-in alone', async () => {
    const answer = await startSave();
    await screen.unmount();
    useAuth.setState({
      state: { status: 'signedIn', userId: 'u2', email: 'c@d.co' },
      recovery: false,
    });
    await answer();
    expect(completeRecovery).not.toHaveBeenCalled();
    expect(useAuthNotice.getState().notice).toBeNull();
  });
});
