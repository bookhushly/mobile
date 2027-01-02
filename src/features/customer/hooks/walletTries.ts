import { useSyncExternalStore } from 'react';

import type { ApiError } from '@/shared/lib/errors';
import type { Result } from '@/shared/lib/result';
import {
  walletPayAnswer,
  type WalletPayAnswer,
} from '@/features/customer/domain/checkout/walletPay';
import type { WalletPaid } from '@/features/customer/schemas/checkout';

// What became of each booking's wallet payment, kept outside its page: they can leave while it is
// being sent, or after its answer was lost, and come back to a page that starts fresh. Without
// this that page could say nothing was taken when it was.

/** Past the longest a wallet payment may take to answer (45 s). */
const LONGEST_WAIT_MS = 60_000;

/**
 * By now one that was lost has either been written down by the server or never will be: longer than
 * the server lets a request run (5 minutes).
 */
export const CANT_LAND_AFTER_MS = 6 * 60_000;

/** Each with when it was last sent (phone clock). */
const unclear = new Map<string, number>();
const sending = new Map<string, Promise<unknown>>();
const watching = new Set<() => void>();

function mark(key: string, isUnclear: boolean): void {
  const was = unclear.has(key);
  if (isUnclear) unclear.set(key, Date.now());
  else unclear.delete(key);
  if (was !== isUnclear) for (const tell of watching) tell();
}

export const walletTryKey = (userId: string, type: string, id: string) => `${userId}:${type}:${id}`;

export const walletTries = {
  /** One is being sent, or got no clear answer: it may have been taken. */
  isUnclear: (key: string): boolean => unclear.has(key),
  /**
   * For when the server has just said there is no payment: could one still turn up? Once it can't,
   * nothing was taken, and the mark goes, or a lost try would stop a cancel for good.
   */
  mayStillLand(key: string): boolean {
    const sentAt = unclear.get(key);
    if (sentAt === undefined) return false;
    if (sending.has(key) || Date.now() - sentAt < CANT_LAND_AFTER_MS) return true;
    mark(key, false);
    return false;
  },
  /** The server said how it stands. */
  clear(key: string): void {
    mark(key, false);
  },
  /**
   * Waits for one still being sent, so nothing else is asked or paid until it has answered. Not
   * for good if it hangs: it stays unclear, and the server is asked before anything is paid.
   */
  async settled(key: string): Promise<void> {
    const sent = sending.get(key);
    if (sent === undefined) return;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const enough = new Promise<void>((resolve) => {
      timer = setTimeout(resolve, LONGEST_WAIT_MS);
    });
    await Promise.race([sent, enough]);
    clearTimeout(timer);
  },
  /** Sends it, and remembers whether we know how it ended. */
  async send(
    key: string,
    pay: () => Promise<Result<WalletPaid, ApiError>>,
  ): Promise<{ r: Result<WalletPaid, ApiError>; answer: WalletPayAnswer }> {
    const before = unclear.has(key);
    mark(key, true);
    const sent = pay();
    const done = sent.then(
      () => undefined,
      () => undefined,
    );
    sending.set(key, done);
    try {
      const r = await sent;
      const answer = walletPayAnswer(r, { unsure: before });
      // Signed out says nothing about the try before it.
      const still =
        answer.next === 'try_again'
          ? answer.unsure
          : !r.ok && r.error.kind === 'auth'
            ? before
            : false;
      if (!still) mark(key, false);
      return { r, answer };
    } finally {
      if (sending.get(key) === done) sending.delete(key);
    }
  },
  /** Tests only. */
  reset(): void {
    unclear.clear();
    sending.clear();
  },
};

function watch(tell: () => void): () => void {
  watching.add(tell);
  return () => {
    watching.delete(tell);
  };
}

/** `walletTries.isUnclear`, kept current on screen. */
export const useWalletUnclear = (key: string): boolean =>
  useSyncExternalStore(watch, () => unclear.has(key));
