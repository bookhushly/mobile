import { postBatch } from '@/features/gate/api/batch';
import { api } from '@/shared/api/instance';
import { captureException } from '@/shared/monitoring';

import { syncOutbox } from './batchSync';
import { gateDb, hasGateDb } from './gateDb';

const last = new Map<string, Promise<unknown>>();

async function sendAll(userId: string, now: boolean, live: () => boolean): Promise<void> {
  if (!(await hasGateDb(userId))) return;
  const { outbox } = await gateDb(userId);
  for (const eventId of await outbox.eventsWithUnsynced()) {
    if (!live()) return;
    if (now) await outbox.retryNow(eventId);
    await syncOutbox({
      store: outbox,
      eventId,
      post: (deviceId, items) => postBatch(api, eventId, deviceId, items),
      now: () => Date.now(),
      random: Math.random,
      report: captureException,
      live,
    });
  }
}

/**
 * Sends every event's unsent admissions, not only the one that is open. `now`: someone is waiting
 * (signing out), so items backing off go too. One run at a time per person: a second call starts
 * when the first is done, so "Sync now" never reports on rows still on their way. `live` false
 * stops before the next batch: requests carry whoever is signed in, so nothing may go on once
 * this person has left.
 */
export function sendWaiting(
  userId: string,
  now: boolean,
  live: () => boolean = () => true,
): Promise<void> {
  const run = (last.get(userId) ?? Promise.resolve()).then(() => sendAll(userId, now, live));
  last.set(
    userId,
    run.catch(() => undefined),
  );
  return run;
}
