import { decideOffline } from '@/features/gate/domain/offlineDecide';
import { hashPrintKey } from '@/features/gate/domain/printKey';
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

const KEY_A = 'a'.repeat(32);
const KEY_B = 'b'.repeat(32);
const HASH_A = hashPrintKey(KEY_A);
const HASH_B = hashPrintKey(KEY_B);
const url = (key?: string) =>
  `https://bookhushly.com/t/${ID}${key === undefined ? '' : `?k=${key}`}`;

const decide = async (store: ReturnType<typeof createRosterStore>, scan: string) => {
  const p = printed(scan);
  return decideOffline(p.value, {
    ticket: await store.ticket(EV, ID),
    isBookingId: false,
    requireDynamic: false,
    keys: [],
    clockSuspect: false,
    nowMs: 0,
    listUpdatedAt: 0,
    printKeyHash: p.printKey === null ? null : hashPrintKey(p.printKey),
  });
};

async function fresh() {
  const db = nodeSql();
  await migrate(db, MIGRATIONS);
  return createRosterStore(db);
}
async function full(store: ReturnType<typeof createRosterStore>, over: Record<string, unknown>) {
  await store.beginSync(EV, 'full', '2026-12-10T10:00:00Z', INFO, [], null);
  await store.writePage(EV, 'full', toRosterRows([serverTicket(over)]).rows, null);
  await store.finishSync(EV, 'full');
}
async function delta(store: ReturnType<typeof createRosterStore>, over: Record<string, unknown>) {
  await store.beginSync(EV, 'delta', '2026-12-10T11:00:00Z', INFO, null);
  await store.writePage(EV, 'delta', toRosterRows([serverTicket(over)]).rows, null);
  await store.finishSync(EV, 'delta');
}

describe('delta sync then old printed code is refused', () => {
  it('a delta raises print_version, the key hash and the holder name; the old print is then reissued', async () => {
    const store = await fresh();
    // Full page before any reissue: the server omits print_version and print_key_hash.
    await full(store, {});
    expect((await decide(store, url())).kind).toBe('admit');

    // The friend accepted: a delta page carries the same id at version 2, a key hash and the new name.
    await delta(store, { print_version: 2, print_key_hash: HASH_A, holder_name: 'Friend Person' });

    const found = await store.search(EV, { kind: 'name', value: 'friend' });
    expect(found.map((r) => r.holderName)).toEqual(['Friend Person']);
    expect(await store.search(EV, { kind: 'name', value: 'buyer' })).toEqual([]);
    const t = await store.ticket(EV, ID);
    expect(t?.printVersion).toBe(2);
    expect(t?.printKeyHash).toBe(HASH_A);

    expect(await decide(store, url())).toEqual({
      kind: 'outcome',
      outcome: { kind: 'refused', reason: 'reissued', fixable: false },
    });
    expect(await decide(store, url(KEY_B))).toEqual({
      kind: 'outcome',
      outcome: { kind: 'refused', reason: 'reissued', fixable: false },
    });
    expect((await decide(store, url(KEY_A))).kind).toBe('admit');
  });

  it('stale delta keeps the newer key', async () => {
    const store = await fresh();
    await full(store, { print_version: 3, print_key_hash: HASH_B });
    await delta(store, { print_version: 2, print_key_hash: HASH_A });
    const t = await store.ticket(EV, ID);
    expect(t?.printVersion).toBe(3);
    expect(t?.printKeyHash).toBe(HASH_B);
    expect(await decide(store, url(KEY_A))).toEqual({
      kind: 'outcome',
      outcome: { kind: 'refused', reason: 'reissued', fixable: false },
    });
    expect((await decide(store, url(KEY_B))).kind).toBe('admit');
  });

  it('a delta at the same version takes the incoming hash', async () => {
    const store = await fresh();
    await full(store, { print_version: 2, print_key_hash: HASH_A });
    await delta(store, { print_version: 2, print_key_hash: HASH_B });
    expect((await store.ticket(EV, ID))?.printKeyHash).toBe(HASH_B);
  });

  it('a full page stores version and hash, and search returns them', async () => {
    const store = await fresh();
    await full(store, { print_version: 3, print_key_hash: HASH_A });
    expect((await store.ticket(EV, ID))?.printVersion).toBe(3);
    const hit = (await store.search(EV, { kind: 'name', value: 'buyer' }))[0];
    expect(hit?.printVersion).toBe(3);
    expect(hit?.printKeyHash).toBe(HASH_A);
  });
});
