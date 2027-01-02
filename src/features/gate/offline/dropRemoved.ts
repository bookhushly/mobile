import type { ScannerDb } from '@/shared/api/scannableEvents';

import { gateDb, hasGateDb } from './gateDb';

/**
 * Lists on this phone for events this person was taken off: their guests' names go, and the list
 * can't be opened with no signal any more. `liveIds` is a list the server has just sent; each
 * event missing from it is asked about by itself, so an odd empty answer never costs the door
 * its list. Unsent admissions keep theirs until they're sent. Returns how many were dropped.
 */
export async function dropRemoved(
  userId: string,
  liveIds: ReadonlySet<string>,
  db: Pick<ScannerDb, 'isListingScanner'>,
): Promise<number> {
  if (!(await hasGateDb(userId))) return 0;
  const { roster, outbox } = await gateDb(userId);
  let dropped = 0;
  for (const { id } of await roster.readyEvents(Date.now())) {
    if (liveIds.has(id)) continue;
    const still = await db.isListingScanner(id, userId);
    if (still.error || still.data !== false) continue;
    if (await outbox.hasUnsynced(id)) continue;
    await roster.drop(id);
    dropped += 1;
  }
  return dropped;
}
