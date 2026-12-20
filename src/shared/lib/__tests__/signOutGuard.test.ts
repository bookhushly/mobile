import {
  checkSignOut,
  registerAfterSignedOut,
  runAfterSignedOut,
  registerSignOutGuard,
  registerAlwaysWipe,
  registerBeforeSignOut,
  resetShiftSummary,
  runAlwaysWipes,
  runBeforeSignOut,
  shiftSummary,
  wipeOnSignOut,
} from '@/shared/lib/signOutGuard';

it('sums every registered guard and wipes through all of them', async () => {
  const wipe = jest.fn(() => Promise.resolve());
  registerSignOutGuard({
    check: () => Promise.resolve({ unsynced: 2, unsyncable: 1 }),
    syncNow: () => Promise.resolve(),
    wipe,
  });
  expect(await checkSignOut('u1')).toEqual({ unsynced: 2, unsyncable: 1 });
  await wipeOnSignOut('u1');
  expect(wipe).toHaveBeenCalledWith('u1');
});

describe('shift summary', () => {
  const noop = () => Promise.resolve();
  const base = {
    check: () => Promise.resolve({ unsynced: 0, unsyncable: 0 }),
    syncNow: noop,
    wipe: noop,
  };
  const s = { admitted: 1, used: 0, refused: 0, couldntCheck: 0, toSync: 0 };

  it('returns the first non-null summary and resets through the guards', async () => {
    const resetSummary = jest.fn(noop);
    registerSignOutGuard({ ...base, summary: () => Promise.resolve(null) });
    registerSignOutGuard({
      ...base,
      summary: (uid) => Promise.resolve(uid === 'u1' ? s : null),
      resetSummary,
    });
    expect(await shiftSummary('u1')).toEqual(s);
    await resetShiftSummary('u1');
    expect(resetSummary).toHaveBeenCalledWith('u1');
  });

  it('returns null when a guard throws', async () => {
    registerSignOutGuard({
      ...base,
      summary: (uid) => (uid === 'u2' ? Promise.reject(new Error('db')) : Promise.resolve(null)),
    });
    expect(await shiftSummary('u2')).toBeNull();
  });
});

describe('always-wipes', () => {
  it('runs every one, even when another rejects, and never rejects itself', async () => {
    const order: string[] = [];
    registerAlwaysWipe(() => Promise.reject(new Error('locked')));
    registerAlwaysWipe(() => {
      order.push('second');
      return Promise.resolve();
    });
    await expect(runAlwaysWipes()).resolves.toBeUndefined();
    expect(order).toEqual(['second']);
  });
  it('are not part of the gate wipe plan', async () => {
    const always = jest.fn(() => Promise.resolve());
    registerAlwaysWipe(always);
    await wipeOnSignOut('u1');
    expect(always).not.toHaveBeenCalled();
  });
});

// Last: guards can't be unregistered, so this one would flag every later check.
it('any guard whose data is from a newer app version flags the whole check', async () => {
  registerSignOutGuard({
    check: () => Promise.resolve({ unsynced: 0, unsyncable: 0, appOutdated: true }),
    syncNow: () => Promise.resolve(),
    wipe: () => Promise.resolve(),
  });
  expect(await checkSignOut('u1')).toMatchObject({ appOutdated: true });
});

describe('runBeforeSignOut (needs the session, so it runs before sign-out drops it)', () => {
  it('runs every step, and one failing doesn’t stop the others or throw', async () => {
    const ran: string[] = [];
    registerBeforeSignOut(() => {
      ran.push('a');
      return Promise.reject(new Error('offline'));
    });
    registerBeforeSignOut(() => {
      ran.push('b');
      return Promise.resolve();
    });
    await expect(runBeforeSignOut(50)).resolves.toBeUndefined();
    expect(ran).toEqual(['a', 'b']);
  });
  it('never holds sign-out up past its limit', async () => {
    registerBeforeSignOut(() => new Promise<void>(() => undefined));
    const started = Date.now();
    await runBeforeSignOut(30);
    expect(Date.now() - started).toBeLessThan(1_000);
  });
});

describe('runAfterSignedOut (the session is already gone)', () => {
  it('runs every step, and one failing doesn’t stop the others or reject', async () => {
    const a = jest.fn(() => Promise.reject(new Error('offline')));
    const b = jest.fn(() => Promise.resolve());
    registerAfterSignedOut(a);
    registerAfterSignedOut(b);
    await expect(runAfterSignedOut()).resolves.toBeUndefined();
    expect(a).toHaveBeenCalledTimes(1);
    expect(b).toHaveBeenCalledTimes(1);
  });
});
