import {
  addReply,
  addServerRows,
  chatWindow,
  NORA_MAX_CHARS,
  NORA_WINDOW,
  setDelivery,
  userMessage,
  type ChatItem,
  type ChatMessage,
  type ServerMessage,
} from '@/features/customer/domain/nora/chat';

const sent = (key: string, role: 'user' | 'assistant' | 'agent', content: string): ChatMessage => ({
  kind: 'message',
  key,
  serverId: key,
  role,
  content,
  delivery: 'sent',
  failNote: null,
});
const row = (
  id: string,
  role: ServerMessage['role'],
  content: string,
  at = '2026-12-21T10:00:00Z',
) => ({
  id,
  role,
  content,
  createdAt: at,
});

describe('chatWindow', () => {
  it('maps agent to assistant, ends with the new user text', () => {
    const items = [
      sent('a', 'user', 'Hi'),
      sent('b', 'assistant', 'Hello'),
      sent('c', 'agent', 'Agent here'),
    ];
    expect(chatWindow(items, 'More')).toEqual([
      { role: 'user', content: 'Hi' },
      { role: 'assistant', content: 'Hello' },
      { role: 'assistant', content: 'Agent here' },
      { role: 'user', content: 'More' },
    ]);
  });

  it('keeps only the last 20 turns and starts on a user turn', () => {
    const items: ChatItem[] = [];
    for (let i = 0; i < 30; i++)
      items.push(sent(`m${String(i)}`, i % 2 === 0 ? 'user' : 'assistant', `t${String(i)}`));
    const w = chatWindow(items, 'last');
    expect(w.length).toBeLessThanOrEqual(NORA_WINDOW);
    expect(w[0]?.role).toBe('user');
    expect(w[w.length - 1]).toEqual({ role: 'user', content: 'last' });
    // The last 20 are t11..t29 + last; t11 is an assistant turn, so it is dropped.
    expect(w[0]?.content).toBe('t12');
    expect(w).toHaveLength(19);
  });

  it('cuts every entry to 500 characters', () => {
    const long = 'x'.repeat(900);
    const w = chatWindow([sent('a', 'assistant', long)], long);
    // The leading assistant turn is dropped; the user text is cut.
    expect(w).toEqual([{ role: 'user', content: 'x'.repeat(NORA_MAX_CHARS) }]);
  });

  it('leaves out failed, sending and notice items', () => {
    const items: ChatItem[] = [
      sent('a', 'user', 'Hi'),
      { ...sent('b', 'user', 'lost'), serverId: null, delivery: 'failed', failNote: 'x' },
      { ...sent('c', 'user', 'going'), serverId: null, delivery: 'sending' },
      { kind: 'notice', key: 'n', text: 'Limit' },
    ];
    expect(chatWindow(items, 'again')).toEqual([
      { role: 'user', content: 'Hi' },
      { role: 'user', content: 'again' },
    ]);
  });
});

describe('addServerRows (dedupe)', () => {
  it('ignores a row already in the list', () => {
    const items = [sent('a', 'assistant', 'Hello')];
    expect(addServerRows(items, [row('a', 'assistant', 'Hello')])).toBe(items);
  });

  it('adopts a local copy with the same role and text instead of adding a second', () => {
    const local = userMessage('l1', 'Hi');
    const out = addServerRows([local], [row('s1', 'user', 'Hi')]);
    expect(out).toHaveLength(1);
    expect(out[0]).toMatchObject({ key: 'l1', serverId: 's1', delivery: 'sending' });
  });

  it('adopts a local reply that arrived first over the route', () => {
    const items = addReply(setDelivery([userMessage('l1', 'Hi')], 'l1', 'sent'), 'l1', 'Hello');
    const out = addServerRows(items, [row('s1', 'user', 'Hi'), row('s2', 'assistant', 'Hello')]);
    expect(out).toHaveLength(2);
    expect(out.map((m) => (m.kind === 'message' ? m.serverId : null))).toEqual(['s1', 's2']);
  });

  it('never adopts a failed message, and adds new rows in time order', () => {
    const failed: ChatItem = { ...userMessage('l1', 'Hi'), delivery: 'failed', failNote: 'x' };
    const out = addServerRows(
      [failed],
      [
        row('s2', 'agent', 'Later', '2026-12-21T10:05:00Z'),
        row('s1', 'user', 'Hi', '2026-12-21T10:00:00Z'),
      ],
    );
    expect(out.map((m) => m.key)).toEqual(['l1', 's1', 's2']);
  });
});

describe('addServerRows (client_id)', () => {
  const withCid = (id: string, content: string, clientId: string | null) => ({
    ...row(id, 'user', content),
    clientId,
  });

  it('matches its local copy by client_id, even with other text (html stripped)', () => {
    const local = userMessage('l1', 'Hi <b>there</b>', 'cid-1');
    const out = addServerRows([local], [withCid('s1', 'Hi there', 'cid-1')]);
    expect(out).toHaveLength(1);
    expect(out[0]).toMatchObject({ key: 'l1', serverId: 's1' });
  });

  it('a failed copy whose client_id the server has is sent after all', () => {
    const failed = setDelivery([userMessage('l1', 'Hi', 'cid-1')], 'l1', 'failed', 'Couldn’t');
    const out = addServerRows(failed, [withCid('s1', 'Hi', 'cid-1')]);
    expect(out).toHaveLength(1);
    expect(out[0]).toMatchObject({ serverId: 's1', delivery: 'sent', failNote: null });
  });

  it('a row with a client_id never takes a same-text copy with another or none', () => {
    const a = userMessage('l1', 'Hi', 'cid-1');
    const b = userMessage('l2', 'Hi');
    const out = addServerRows([a, b], [withCid('s1', 'Hi', 'cid-other')]);
    expect(out).toHaveLength(3);
    expect(out[2]).toMatchObject({ key: 's1', serverId: 's1' });
  });

  it('a row without one still matches by text', () => {
    const out = addServerRows([userMessage('l1', 'Hi', 'cid-1')], [withCid('s1', 'Hi', null)]);
    expect(out).toHaveLength(1);
    expect(out[0]).toMatchObject({ key: 'l1', serverId: 's1' });
  });
});

describe('addReply', () => {
  it('skips a reply that realtime already delivered after the user message', () => {
    const items = addServerRows([userMessage('l1', 'Hi')], [row('s2', 'assistant', 'Hello')]);
    expect(addReply(items, 'l1', 'Hello')).toBe(items);
  });

  it('adds the reply otherwise', () => {
    const out = addReply([userMessage('l1', 'Hi')], 'l1', 'Hello');
    expect(out[1]).toMatchObject({ role: 'assistant', content: 'Hello', serverId: null });
  });
});

describe('setDelivery', () => {
  it('marks one message and sets its note', () => {
    const out = setDelivery([userMessage('l1', 'Hi')], 'l1', 'failed', 'Took too long');
    expect(out[0]).toMatchObject({ delivery: 'failed', failNote: 'Took too long' });
  });
});
