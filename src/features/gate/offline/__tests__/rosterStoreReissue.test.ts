import { decideOffline } from '@/features/gate/domain/offlineDecide';
import { parseTicketCode } from '@/features/gate/domain/parseTicketCode';
import { createRosterStore } from '@/features/gate/offline/rosterStore';
import { MIGRATIONS } from '@/features/gate/offline/schema';
import { toRosterRows } from '@/features/gate/schemas/roster';
import { migrate } from '@/shared/db/sql';
import { nodeSql } from '@/shared/db/__tests__/nodeSql';

const EV = 'e0000000-0000-4000-8000-000000000001';
const ID = '00000000-0000-4000-8000-000000000001';
const INFO = { title: null, eventDate: null, requireDynamic: false, total: 1 };
const serverTicket = (over: Record<string, unknown> = {}) => ({
  id: ID,
  ticket_type: 'Regular',
  ticket_index: 1,
  booking_id: 'b0000000-0000-4000-8000-000000000001',
  booking_status: 'confirmed',
  checked_in_at: null,
  scanned_by: null,
  by_me: null,
  holder_name: 'Buyer Person',
  phone_masked: null,
  seat: null,
  ...over,
});

function printed(url: string) {
  const p = parseTicketCode(url);
  if (p === null) throw new Error('bad fixture');
  return p;
}

const facts = (store: ReturnType<typeof createRosterStore>, printVersion: number | null) =>
  store.ticket(EV, ID).then((ticket) => ({
    ticket,
    isBookingId: false,
    requireDynamic: false,
    keys: [],
    clockSuspect: false,
    nowMs: 0,
    listUpdatedAt: 0,
    printVersion,
  }));

describe('delta sync then old printed code is refused', () => {
  it('a delta raises print_version and the holder name; the old print is then reissued', async () => {
    const db = nodeSql();
    await migrate(db, MIGRATIONS);
    const store = createRosterStore(db);

    // Full page at version 1: the server omits print_version (default 1).
    await store.beginSync(EV, 'full', '2026-12-10T10:00:00Z', INFO, [], null);
    await store.writePage(EV, 'full', toRosterRows([serverTicket()]).rows, null);
    await store.finishSync(EV, 'full');

    const old = printed(`https://bookhushly.com/t/${ID}`);
    expect(decideOffline(old.value, await facts(store, old.printVersion)).kind).toBe('admit');

    // The friend accepted: a delta page carries the same id at version 2 with the friend's name.
    await store.beginSync(EV, 'delta', '2026-12-10T11:00:00Z', INFO, null);
    await store.writePage(
      EV,
      'delta',
      toRosterRows([serverTicket({ print_version: 2, holder_name: 'Friend Person' })]).rows,
      null,
    );
    await store.finishSync(EV, 'delta');

    const found = await store.search(EV, { kind: 'name', value: 'friend' });
    expect(found.map((r) => r.holderName)).toEqual(['Friend Person']);
    expect(await store.search(EV, { kind: 'name', value: 'buyer' })).toEqual([]);
    expect((await store.ticket(EV, ID))?.printVersion).toBe(2);

    expect(decideOffline(old.value, await facts(store, old.printVersion))).toEqual({
      kind: 'outcome',
      outcome: { kind: 'refused', reason: 'reissued', fixable: false },
    });
    const current = printed(`https://bookhushly.com/t/${ID}?v=2`);
    expect(decideOffline(current.value, await facts(store, current.printVersion)).kind).toBe(
      'admit',
    );
  });

  it('a stale delta never lowers print_version', async () => {
    const db = nodeSql();
    await migrate(db, MIGRATIONS);
    const store = createRosterStore(db);
    await store.beginSync(EV, 'full', '2026-12-10T10:00:00Z', INFO, [], null);
    await store.writePage(
      EV,
      'full',
      toRosterRows([serverTicket({ print_version: 2 })]).rows,
      null,
    );
    await store.finishSync(EV, 'full');
    await store.beginSync(EV, 'delta', '2026-12-10T11:00:00Z', INFO, null);
    await store.writePage(EV, 'delta', toRosterRows([serverTicket()]).rows, null);
    await store.finishSync(EV, 'delta');
    expect((await store.ticket(EV, ID))?.printVersion).toBe(2);
  });

  it('a full resync keeps print_version', async () => {
    const db = nodeSql();
    await migrate(db, MIGRATIONS);
    const store = createRosterStore(db);
    await store.beginSync(EV, 'full', '2026-12-10T10:00:00Z', INFO, [], null);
    await store.writePage(
      EV,
      'full',
      toRosterRows([serverTicket({ print_version: 3 })]).rows,
      null,
    );
    await store.finishSync(EV, 'full');
    expect((await store.ticket(EV, ID))?.printVersion).toBe(3);
    expect((await store.search(EV, { kind: 'name', value: 'buyer' }))[0]?.printVersion).toBe(3);
  });
});
