import { DatabaseTooNewError } from '@/shared/db/sql';
import { registerSignOutGuard, type SignOutGuard } from '@/shared/lib/signOutGuard';

import { gateDb, hasGateDb, wipeGateDb } from './gateDb';
import { sendWaiting } from './sendWaiting';

const gateGuard: SignOutGuard = {
  async check(userId) {
    if (!(await hasGateDb(userId))) return { unsynced: 0, unsyncable: 0 };
    try {
      return await (await gateDb(userId)).outbox.totals();
    } catch (e) {
      if (e instanceof DatabaseTooNewError)
        return { unsynced: 0, unsyncable: 0, appOutdated: true };
      throw e;
    }
  },
  syncNow: (userId) => sendWaiting(userId, true),
  async summary(userId) {
    if (!(await hasGateDb(userId))) return null;
    const { device, outbox } = await gateDb(userId);
    const [tally, totals] = await Promise.all([device.tally(), outbox.totals()]);
    return { ...tally, toSync: totals.unsynced };
  },
  async resetSummary(userId) {
    if (!(await hasGateDb(userId))) return;
    await (await gateDb(userId)).device.resetTally();
  },
  wipe: wipeGateDb,
};

// Imported once for its side effect from src/app/_layout.tsx.
registerSignOutGuard(gateGuard);
