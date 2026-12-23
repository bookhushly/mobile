import { RECOVERY_KEY } from '@/features/auth/domain/recovery';
import { recoveryPending, useAuth } from '@/features/auth/hooks/useAuth';
import { useAuthNotice } from '@/features/auth/hooks/useAuthNotice';
import { secureKv } from '@/shared/platform/secureStore';

type AuthResult = Promise<{ error: unknown }>;
const mockVerifyOtp = jest.fn<AuthResult, [unknown]>();
const mockSignInWithPassword = jest.fn<AuthResult, [unknown]>();
const mockSignOut = jest.fn<AuthResult, [unknown?]>();
const mockRemoveItem = jest.fn<Promise<void>, [string]>();

// In-memory SecureStore; the factory must not touch module-scope values eagerly (hoisting).
jest.mock('@/shared/platform/secureStore', () => {
  const m = new Map<string, string>();
  return {
    secureKv: {
      get: (k: string) => Promise.resolve(m.get(k) ?? null),
      set: (k: string, v: string) => {
        m.set(k, v);
        return Promise.resolve();
      },
      delete: (k: string) => {
        m.delete(k);
        return Promise.resolve();
      },
    },
  };
});
jest.mock('@/shared/supabase/client', () => ({
  STORAGE_KEY: 'bh-auth',
  sessionStore: { removeItem: (k: string) => mockRemoveItem(k) },
  supabase: {
    auth: {
      verifyOtp: (p: unknown) => mockVerifyOtp(p),
      signInWithPassword: (p: unknown) => mockSignInWithPassword(p),
      signOut: (o?: unknown) => mockSignOut(o),
    },
  },
}));

const signedIn = { status: 'signedIn', userId: 'u1', email: 'a@b.co' } as const;

afterEach(() => {
  jest.restoreAllMocks();
});

beforeEach(async () => {
  jest.clearAllMocks();
  await secureKv.delete(RECOVERY_KEY);
  useAuth.setState({ state: { status: 'loading' }, recovery: false });
  useAuthNotice.setState({ notice: null });
  mockSignOut.mockResolvedValue({ error: null });
  mockRemoveItem.mockResolvedValue(undefined);
});

describe('verifyCode', () => {
  it('signup: never touches the recovery marker', async () => {
    mockVerifyOtp.mockResolvedValue({ error: null });
    expect(await useAuth.getState().verifyCode('a@b.co', '123456', 'signup')).toBeNull();
    expect(mockVerifyOtp).toHaveBeenCalledWith({
      email: 'a@b.co',
      token: '123456',
      type: 'signup',
    });
    expect(useAuth.getState().recovery).toBe(false);
    expect(await recoveryPending()).toBe(false);
  });

  it('recovery: marks before verifyOtp and keeps the mark on success', async () => {
    mockVerifyOtp.mockImplementation(async () => {
      // The SIGNED_IN event fires inside verifyOtp: the marker must already be set.
      expect(useAuth.getState().recovery).toBe(true);
      expect(await recoveryPending()).toBe(true);
      return { error: null };
    });
    expect(await useAuth.getState().verifyCode('a@b.co', '123456', 'recovery')).toBeNull();
    expect(mockVerifyOtp).toHaveBeenCalledWith({
      email: 'a@b.co',
      token: '123456',
      type: 'recovery',
    });
    expect(useAuth.getState().recovery).toBe(true);
    expect(await recoveryPending()).toBe(true);
  });

  it('recovery: a bad code clears the mark and maps the error', async () => {
    mockVerifyOtp.mockResolvedValue({ error: { status: 403, code: 'otp_expired', message: 'x' } });
    expect(await useAuth.getState().verifyCode('a@b.co', '000000', 'recovery')).toBe('badCode');
    expect(useAuth.getState().recovery).toBe(false);
    expect(await recoveryPending()).toBe(false);
  });

  it('recovery: verifyOtp rejecting clears the mark and reads as transient', async () => {
    mockVerifyOtp.mockRejectedValue(new Error('network'));
    expect(await useAuth.getState().verifyCode('a@b.co', '123456', 'recovery')).toBe('transient');
    expect(useAuth.getState().recovery).toBe(false);
    expect(await recoveryPending()).toBe(false);
  });

  it('recovery: a failing marker write clears the flag and reads as transient', async () => {
    jest.spyOn(secureKv, 'set').mockRejectedValueOnce(new Error('keychain'));
    expect(await useAuth.getState().verifyCode('a@b.co', '123456', 'recovery')).toBe('transient');
    expect(useAuth.getState().recovery).toBe(false);
    expect(mockVerifyOtp).not.toHaveBeenCalled();
  });

  it('signup: verifyOtp rejecting propagates (no recovery state to undo)', async () => {
    mockVerifyOtp.mockRejectedValue(new Error('network'));
    await expect(useAuth.getState().verifyCode('a@b.co', '123456', 'signup')).rejects.toThrow();
    expect(useAuth.getState().recovery).toBe(false);
  });

  it('transient verify failures are reported as such', async () => {
    mockVerifyOtp.mockResolvedValue({ error: { status: 503, message: 'down' } });
    expect(await useAuth.getState().verifyCode('a@b.co', '123456', 'signup')).toBe('transient');
  });
});

describe('recovery lifecycle', () => {
  it('finishRecovery clears the mark and stays signed in', async () => {
    useAuth.setState({ state: signedIn, recovery: true });
    await secureKv.set(RECOVERY_KEY, '1');
    await useAuth.getState().finishRecovery();
    expect(useAuth.getState().recovery).toBe(false);
    expect(await recoveryPending()).toBe(false);
    expect(useAuth.getState().state.status).toBe('signedIn');
    expect(mockSignOut).not.toHaveBeenCalled();
  });

  it('finishRecovery clears the flag even if the marker delete throws', async () => {
    useAuth.setState({ state: signedIn, recovery: true });
    jest.spyOn(secureKv, 'delete').mockRejectedValueOnce(new Error('keychain'));
    await expect(useAuth.getState().finishRecovery()).resolves.toBeUndefined();
    expect(useAuth.getState().recovery).toBe(false);
  });

  it('abandonRecovery clears the mark and signs out this device only', async () => {
    useAuth.setState({ state: signedIn, recovery: true });
    await secureKv.set(RECOVERY_KEY, '1');
    await useAuth.getState().abandonRecovery();
    expect(useAuth.getState().recovery).toBe(false);
    expect(await recoveryPending()).toBe(false);
    expect(mockSignOut).toHaveBeenCalledWith({ scope: 'local' });
    expect(useAuth.getState().state).toEqual({ status: 'signedOut' });
  });

  it('abandonRecovery keeps the reset flag and marker until this device is signed out', async () => {
    // Otherwise the root layout briefly sees "signed in, no reset" and starts a mode lookup.
    useAuth.setState({ state: signedIn, recovery: true });
    await secureKv.set(RECOVERY_KEY, '1');
    const seen: { status: string; recovery: boolean }[] = [];
    const unsub = useAuth.subscribe((s) => {
      seen.push({ status: s.state.status, recovery: s.recovery });
    });
    mockSignOut.mockImplementation(async () => {
      expect(useAuth.getState().recovery).toBe(true);
      expect(await recoveryPending()).toBe(true);
      return { error: null };
    });
    await useAuth.getState().abandonRecovery();
    unsub();
    expect(seen).not.toContainEqual({ status: 'signedIn', recovery: false });
    expect(seen.find((x) => !x.recovery)?.status).toBe('signedOut');
    expect(useAuth.getState().recovery).toBe(false);
    expect(await recoveryPending()).toBe(false);
  });

  it('abandonRecovery signs out locally even if the remote call fails', async () => {
    useAuth.setState({ state: signedIn, recovery: true });
    mockSignOut.mockRejectedValue(new Error('offline'));
    await useAuth.getState().abandonRecovery();
    expect(mockRemoveItem).toHaveBeenCalledWith('bh-auth');
    expect(useAuth.getState().state).toEqual({ status: 'signedOut' });
  });

  it('abandonRecovery ends signed out even if both remote and local sign-out throw', async () => {
    useAuth.setState({ state: signedIn, recovery: true });
    mockSignOut.mockRejectedValue(new Error('offline'));
    mockRemoveItem.mockRejectedValue(new Error('keychain'));
    await expect(useAuth.getState().abandonRecovery()).resolves.toBeUndefined();
    expect(useAuth.getState().recovery).toBe(false);
    expect(useAuth.getState().state).toEqual({ status: 'signedOut' });
  });
});

describe('completeRecovery', () => {
  it('signs in with the new password before the reset ends (saving it ended the old session)', async () => {
    useAuth.setState({ state: signedIn, recovery: true });
    await secureKv.set(RECOVERY_KEY, '1');
    mockSignInWithPassword.mockImplementation(async () => {
      expect(useAuth.getState().recovery).toBe(true);
      expect(await recoveryPending()).toBe(true);
      return { error: null };
    });
    expect(await useAuth.getState().completeRecovery('Newpass1!')).toBe(true);
    expect(mockSignInWithPassword).toHaveBeenCalledWith({
      email: 'a@b.co',
      password: 'Newpass1!',
    });
    expect(useAuth.getState().recovery).toBe(false);
    expect(await recoveryPending()).toBe(false);
    expect(mockSignOut).not.toHaveBeenCalled();
  });

  it.each([
    ['returns an error', () => Promise.resolve({ error: { status: 503 } })],
    ['throws', () => Promise.reject(new Error('offline'))],
  ])('signs out and says the password was saved when the sign-in %s', async (_n, answer) => {
    useAuth.setState({ state: signedIn, recovery: true });
    await secureKv.set(RECOVERY_KEY, '1');
    mockSignInWithPassword.mockImplementation(answer);
    expect(await useAuth.getState().completeRecovery('Newpass1!')).toBe(false);
    expect(useAuth.getState().state).toEqual({ status: 'signedOut' });
    expect(useAuth.getState().recovery).toBe(false);
    expect(await recoveryPending()).toBe(false);
    expect(useAuthNotice.getState().notice).toBe('passwordSaved');
    // The server already ended that session: only the copy on this phone is left to remove.
    expect(mockSignOut).not.toHaveBeenCalled();
    expect(mockRemoveItem).toHaveBeenCalledWith('bh-auth');
  });
});

describe('checkPassword', () => {
  it('ok / wrong / transient, using the signed-in email', async () => {
    useAuth.setState({ state: signedIn });
    mockSignInWithPassword.mockResolvedValueOnce({ error: null });
    expect(await useAuth.getState().checkPassword('pw')).toBe('ok');
    expect(mockSignInWithPassword).toHaveBeenCalledWith({ email: 'a@b.co', password: 'pw' });
    mockSignInWithPassword.mockResolvedValueOnce({
      error: { status: 400, code: 'invalid_credentials' },
    });
    expect(await useAuth.getState().checkPassword('pw')).toBe('wrong');
    mockSignInWithPassword.mockResolvedValueOnce({ error: { status: 429 } });
    expect(await useAuth.getState().checkPassword('pw')).toBe('transient');
    mockSignInWithPassword.mockResolvedValueOnce({
      error: { name: 'AuthRetryableFetchError', status: 0 },
    });
    expect(await useAuth.getState().checkPassword('pw')).toBe('transient');
  });

  it('is wrong when not signed in (never calls the server)', async () => {
    expect(await useAuth.getState().checkPassword('pw')).toBe('wrong');
    expect(mockSignInWithPassword).not.toHaveBeenCalled();
  });
});

describe('signOutAfterDeletion', () => {
  it('signs out locally and sets the one-shot notice', async () => {
    useAuth.setState({ state: signedIn });
    await useAuth.getState().signOutAfterDeletion('u1');
    expect(mockSignOut).toHaveBeenCalledWith({ scope: 'local' });
    expect(useAuth.getState().state).toEqual({ status: 'signedOut' });
    expect(useAuthNotice.getState().notice).toBe('accountDeleted');
    useAuthNotice.getState().clear();
    expect(useAuthNotice.getState().notice).toBeNull();
  });
});
