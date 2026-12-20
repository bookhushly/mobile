export type SignOutCheck = {
  unsynced: number;
  unsyncable: number;
  /** Offline data was written by a newer app version: unreadable here until an update. */
  appOutdated?: true;
};
export type ShiftSummary = {
  admitted: number;
  used: number;
  refused: number;
  couldntCheck: number;
  toSync: number;
};
export type SignOutGuard = {
  check: (userId: string) => Promise<SignOutCheck>;
  syncNow: (userId: string) => Promise<void>;
  wipe: (userId: string) => Promise<void>;
  summary?: (userId: string) => Promise<ShiftSummary | null>;
  resetSummary?: (userId: string) => Promise<void>;
};

// Auth asks "may this account's local data go?" without importing the gate feature (FR-3.11).
const guards: SignOutGuard[] = [];

export function registerSignOutGuard(g: SignOutGuard): void {
  if (!guards.includes(g)) guards.push(g);
}

export async function checkSignOut(userId: string): Promise<SignOutCheck> {
  let unsynced = 0;
  let unsyncable = 0;
  let appOutdated = false;
  for (const g of guards) {
    const c = await g.check(userId);
    unsynced += c.unsynced;
    unsyncable += c.unsyncable;
    if (c.appOutdated === true) appOutdated = true;
  }
  return appOutdated ? { unsynced, unsyncable, appOutdated } : { unsynced, unsyncable };
}

export async function syncBeforeSignOut(userId: string): Promise<void> {
  for (const g of guards) await g.syncNow(userId);
}

export async function wipeOnSignOut(userId: string): Promise<void> {
  for (const g of guards) {
    try {
      await g.wipe(userId);
    } catch {
      // A failed wipe leaves encrypted data behind; it must not keep the user signed in.
    }
  }
}

// The first guard with something to report wins. A failed read must never block sign-out.
export async function shiftSummary(userId: string): Promise<ShiftSummary | null> {
  try {
    for (const g of guards) {
      const s = await g.summary?.(userId);
      if (s) return s;
    }
  } catch {
    // fall through to null
  }
  return null;
}

export async function resetShiftSummary(userId: string): Promise<void> {
  for (const g of guards) await g.resetSummary?.(userId);
}

// Local data with nothing to sync (e.g. the customer's offline wallet) goes on EVERY sign-out,
// whatever the gate guards decide (keep offline data, failed check, blocked then signed out,
// abandoned reset, account deletion). Run by the auth store when the session is actually gone,
// never while sign-out is only being checked or was cancelled.
const alwaysWipes: (() => Promise<void>)[] = [];

export function registerAlwaysWipe(wipe: () => Promise<void>): void {
  if (!alwaysWipes.includes(wipe)) alwaysWipes.push(wipe);
}

// Every wipe starts at once (synchronously); one failing never stops the others or rejects.
export async function runAlwaysWipes(): Promise<void> {
  await Promise.allSettled(
    alwaysWipes.map(async (w) => {
      await w();
    }),
  );
}

// Work that needs the session itself, so it runs just before sign-out drops it (removing this
// phone's push token). Bounded: a slow or failing step never holds sign-out up.
const beforeSignOut: (() => Promise<void>)[] = [];
const BEFORE_SIGN_OUT_MS = 3_000;

export function registerBeforeSignOut(step: () => Promise<void>): void {
  if (!beforeSignOut.includes(step)) beforeSignOut.push(step);
}

export async function runBeforeSignOut(limitMs = BEFORE_SIGN_OUT_MS): Promise<void> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const limit = new Promise<void>((r) => {
    timer = setTimeout(r, limitMs);
  });
  await Promise.race([
    Promise.allSettled(
      beforeSignOut.map(async (s) => {
        await s();
      }),
    ),
    limit,
  ]);
  clearTimeout(timer);
}

// Work for after the session is gone, on every real sign-out (chosen, expired, revoked, deletion)
// but not a signed-out cold start: removing this phone's push token without a session (web #260).
// Best effort: each step is tried once and a failure never reaches sign-out.
const afterSignedOut: (() => Promise<void>)[] = [];

export function registerAfterSignedOut(step: () => Promise<void>): void {
  if (!afterSignedOut.includes(step)) afterSignedOut.push(step);
}

export async function runAfterSignedOut(): Promise<void> {
  await Promise.allSettled(
    afterSignedOut.map(async (s) => {
      await s();
    }),
  );
}

// A sign-out that couldn't finish (the session is still here): undo what ran before it.
const undone: (() => Promise<void>)[] = [];

export function registerSignOutUndone(step: () => Promise<void>): void {
  if (!undone.includes(step)) undone.push(step);
}

export async function runSignOutUndone(): Promise<void> {
  await Promise.allSettled(
    undone.map(async (s) => {
      await s();
    }),
  );
}
