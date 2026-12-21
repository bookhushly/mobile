import { createNoraDb, type NoraClient } from '@/features/customer/api/noraDb';

jest.mock('@/shared/supabase/client', () => ({ supabase: {} }));

const C1 = '7d0f0c4e-1b2a-4c3d-8e9f-0a1b2c3d4e5f';

type Call = { table: string; op: string; values?: unknown; filters: unknown[][] };
type Answer = { data: unknown; error: { code?: string } | null; status?: number };

function fake(answers: Answer[]) {
  const calls: Call[] = [];
  const next = () =>
    Promise.resolve({ status: 200, ...(answers.shift() ?? { data: [], error: null }) });
  const query = (c: Call) => {
    const q = Object.assign(next(), {
      eq: (k: string, v: string) => (c.filters.push(['eq', k, v]), q),
      neq: (k: string, v: string) => (c.filters.push(['neq', k, v]), q),
      order: (k: string, o: { ascending: boolean }) => (
        c.filters.push(['order', k, o.ascending]),
        q
      ),
      limit: (n: number) => (c.filters.push(['limit', n]), q),
      maybeSingle: () => (c.filters.push(['single']), q),
    });
    return q;
  };
  const client: NoraClient = {
    from(table) {
      return {
        select(columns) {
          const c: Call = { table, op: `select ${columns}`, filters: [] };
          calls.push(c);
          return query(c);
        },
        insert(values) {
          const c: Call = { table, op: 'insert', values, filters: [] };
          calls.push(c);
          return { select: () => next() };
        },
        update(values) {
          const c: Call = { table, op: 'update', values, filters: [] };
          calls.push(c);
          const f = {
            eq: (k: string, v: string) => (c.filters.push(['eq', k, v]), f),
            select: () => next(),
          };
          return f;
        },
      };
    },
  };
  return { db: createNoraDb(client), calls };
}

const msg = (id: string, role: string, at: string) => ({
  id,
  role,
  content: `text ${id}`,
  created_at: at,
});

describe('thread', () => {
  it('with no conversation, resumes the newest one not resolved, and its messages oldest first', async () => {
    const { db, calls } = fake([
      { data: [{ id: C1, status: 'active_human' }], error: null },
      {
        data: [
          msg('m2', 'agent', '2026-12-21T10:01:00Z'),
          msg('m1', 'user', '2026-12-21T10:00:00Z'),
        ],
        error: null,
      },
    ]);
    const r = await db.thread('u1', null);
    expect(calls[0]).toMatchObject({ table: 'support_conversations' });
    expect(calls[0]?.filters).toEqual([
      ['eq', 'user_id', 'u1'],
      ['neq', 'status', 'resolved'],
      ['order', 'created_at', false],
      ['limit', 1],
    ]);
    expect(calls[1]).toMatchObject({ table: 'support_messages' });
    expect(calls[1]?.filters).toContainEqual(['eq', 'conversation_id', C1]);
    expect(r).toEqual({
      ok: true,
      value: {
        conversationId: C1,
        status: 'active_human',
        rows: [
          { id: 'm1', role: 'user', content: 'text m1', createdAt: '2026-12-21T10:00:00Z' },
          { id: 'm2', role: 'agent', content: 'text m2', createdAt: '2026-12-21T10:01:00Z' },
        ],
      },
    });
  });

  it('reads every column, so the agent’s name and client_id come when the database has them', async () => {
    const { db, calls } = fake([
      { data: [{ id: C1, status: 'active_human', assigned_name: 'Ada' }], error: null },
      {
        data: [
          { ...msg('m1', 'user', '2026-12-21T10:00:00Z'), client_id: 'cid-1' },
          { ...msg('m2', 'agent', '2026-12-21T10:01:00Z'), client_id: null },
        ],
        error: null,
      },
    ]);
    const r = await db.thread('u1', null);
    expect(calls.map((c) => c.op)).toEqual([
      'select id, status, assigned_name',
      'select id, role, content, created_at, client_id',
    ]);
    expect(r).toMatchObject({ ok: true, value: { assignedName: 'Ada' } });
    if (!r.ok) throw new Error('read failed');
    expect(r.value.rows[0]?.clientId).toBe('cid-1');
    expect(r.value.rows[1]).not.toHaveProperty('clientId');
  });

  it('an older database without assigned_name says nothing about it', async () => {
    const { db } = fake([
      { data: [{ id: C1, status: 'bot' }], error: null },
      { data: [], error: null },
    ]);
    const r = await db.thread('u1', null);
    if (!r.ok) throw new Error('read failed');
    expect(r.value).not.toHaveProperty('assignedName');
  });

  it('none open: an empty thread, no message read', async () => {
    const { db, calls } = fake([{ data: [], error: null }]);
    expect(await db.thread('u1', null)).toEqual({
      ok: true,
      value: { conversationId: null, status: null, rows: [] },
    });
    expect(calls).toHaveLength(1);
  });

  it('a known conversation is re-read by id, resolved included', async () => {
    const { db, calls } = fake([
      { data: { id: C1, status: 'resolved' }, error: null },
      { data: [], error: null },
    ]);
    const r = await db.thread('u1', C1);
    expect(calls[0]?.filters).toEqual([['eq', 'id', C1], ['single']]);
    expect(r).toMatchObject({ ok: true, value: { conversationId: C1, status: 'resolved' } });
  });

  it('a conversation id that is not a UUID is a validation failure', async () => {
    const { db } = fake([{ data: [{ id: 'c1', status: 'bot' }], error: null }]);
    expect(await db.thread('u1', null)).toEqual({ ok: false, error: { kind: 'validation' } });
  });

  it('a row with an unknown role is left out, not fatal', async () => {
    const { db } = fake([
      { data: [{ id: C1, status: 'bot' }], error: null },
      { data: [msg('m1', 'system', '2026-12-21T10:00:00Z')], error: null },
    ]);
    expect(await db.thread('u1', null)).toMatchObject({ ok: true, value: { rows: [] } });
  });

  it('a failed read is an error, never "no conversation"', async () => {
    const { db } = fake([{ data: null, error: { code: 'x' }, status: 503 }]);
    expect(await db.thread('u1', null)).toEqual({
      ok: false,
      error: { kind: 'unavailable', status: 503 },
    });
  });
});

describe('handOff', () => {
  it('sets pending_human on the conversation and checks a row changed', async () => {
    const { db, calls } = fake([{ data: [{ id: C1 }], error: null }]);
    expect(await db.handOff(C1)).toEqual({ ok: true, value: undefined });
    expect(calls[0]).toMatchObject({
      table: 'support_conversations',
      op: 'update',
      values: { status: 'pending_human' },
      filters: [['eq', 'id', C1]],
    });
  });

  it('no row changed is a failure', async () => {
    const { db } = fake([{ data: [], error: null }]);
    expect((await db.handOff(C1)).ok).toBe(false);
  });
});

describe('insertUserMessage', () => {
  it('inserts a trimmed user row and returns its id', async () => {
    const { db, calls } = fake([{ data: [{ id: 'm9' }], error: null }]);
    expect(await db.insertUserMessage(C1, `  ${'y'.repeat(600)} `)).toEqual({
      ok: true,
      value: 'm9',
    });
    expect(calls[0]).toMatchObject({
      table: 'support_messages',
      op: 'insert',
      values: { conversation_id: C1, role: 'user', content: 'y'.repeat(500), status: 'sent' },
    });
  });

  it('nothing written is a failure', async () => {
    const { db } = fake([{ data: [], error: null }]);
    expect((await db.insertUserMessage(C1, 'Hi')).ok).toBe(false);
  });
});
