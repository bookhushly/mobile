import { postBatch } from '@/features/gate/api/batch';
import { api } from '@/shared/api/instance';
import { captureException } from '@/shared/monitoring';

import { syncOutbox } from './batchSync';
import { gateDb, hasGateDb } from './gateDb';

/**
 * Sends every event's unsent admissions, not only the one that is open. `now`: someone is waiting
 * (signing out), so items backing off go too.
 */
export async function sendWaiting(userId: string, now: boolean): Promise<void> {
  if (!(await hasGateDb(userId))) return;
  const { outbox } = await gateDb(userId);
  for (const eventId of await outbox.eventsWithUnsynced()) {
    if (now) await outbox.retryNow(eventId);
    await syncOutbox({
      store: outbox,
      eventId,
      post: (deviceId, items) => postBatch(api, eventId, deviceId, items),
      now: () => Date.now(),
      random: Math.random,
      report: captureException,
    });
  }
}
