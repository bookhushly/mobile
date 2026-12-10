import { migrate } from '@/shared/db/sql';
import { nodeSql } from '@/shared/db/__tests__/nodeSql';
import { MIGRATIONS } from '@/features/gate/offline/schema';

const COLS =
  'event_id, id, ticket_type, ticket_index, booking_id, booking_status, checked_in_at, scanned_by, by_me, holder_name, phone_masked, seat';
const VALS = "'e', 't', 'Regular', 1, 'b', 'confirmed', NULL, NULL, NULL, NULL, NULL, NULL";

it('migration 3 keeps existing rows and adds the printed version', async () => {
  const db = nodeSql();
  await migrate(db, MIGRATIONS.slice(0, 2));
  await db.run(`INSERT INTO roster_ticket (${COLS}) VALUES (${VALS})`);
  await db.run(`INSERT INTO roster_staging (${COLS}) VALUES (${VALS})`);
  await db.run(
    "INSERT INTO outbox (event_id, ticket_id, code, scanned_at, mode, app_version, state) VALUES ('e', 't', 't', 'x', 'offline', '1', 'pending')",
  );
  await migrate(db, MIGRATIONS);
  expect(await db.get<{ user_version: number }>('PRAGMA user_version')).toEqual({
    user_version: 3,
  });
  expect(await db.get('SELECT print_version FROM roster_ticket')).toEqual({ print_version: 1 });
  expect(await db.get('SELECT print_version FROM roster_staging')).toEqual({ print_version: 1 });
  expect(await db.get('SELECT ticket_id, print_version FROM outbox')).toEqual({
    ticket_id: 't',
    print_version: null,
  });
});

it('a fresh install has the printed-version columns', async () => {
  const db = nodeSql();
  await migrate(db, MIGRATIONS);
  for (const table of ['roster_ticket', 'roster_staging', 'outbox']) {
    const cols = await db.all<{ name: string }>(`SELECT name FROM pragma_table_info('${table}')`);
    expect(cols.map((c) => c.name)).toContain('print_version');
  }
});
