import { userMessage } from '@/features/customer/domain/nora/chat';
import {
  applyOutcome,
  applyPersonSend,
  EMPTY_THREAD,
  foldThread,
  freshIfClosed,
  recoverFailed,
  type NoraThread,
} from '@/features/customer/domain/nora/thread';

const start: NoraThread = { ...EMPTY_THREAD, items: [userMessage('l1', 'Hi')] };
const UNREACHABLE = "Couldn't reach Nora. Try again.";

it('answered: the message is sent, the reply added, a new conversation is Nora’s', () => {
  const t = applyOutcome(
    start,
    'l1',
    { kind: 'answered', reply: 'Hello', conversationId: 'c1' },
    UNREACHABLE,
  );
  expect(t.conversationId).toBe('c1');
  expect(t.status).toBe('bot');
  expect(t.items).toHaveLength(2);
  expect(t.items[0]).toMatchObject({ delivery: 'sent' });
  expect(t.items[1]).toMatchObject({ role: 'assistant', content: 'Hello' });
});

it('answered without storage keeps no conversation', () => {
  const t = applyOutcome(
    start,
    'l1',
    { kind: 'answered', reply: 'Hello', conversationId: null },
    UNREACHABLE,
  );
  expect(t.conversationId).toBeNull();
  expect(t.status).toBeNull();
});

it('limit: not sent, the server line as a notice, sending to Nora stops', () => {
  const t = applyOutcome(start, 'l1', { kind: 'limit', reply: 'Wait an hour' }, UNREACHABLE);
  expect(t.limited).toBe(true);
  expect(t.items[0]).toMatchObject({ delivery: 'failed', failNote: null });
  expect(t.items[1]).toMatchObject({ kind: 'notice', text: 'Wait an hour' });
});

it('failed: not sent, with the server text, keeping the conversation it named', () => {
  const t = applyOutcome(
    start,
    'l1',
    { kind: 'failed', reply: 'Too long', conversationId: 'c1' },
    UNREACHABLE,
  );
  expect(t.items[0]).toMatchObject({ delivery: 'failed', failNote: 'Too long' });
  expect(t.conversationId).toBe('c1');
});

it('unreachable: not sent, our own line', () => {
  const t = applyOutcome(start, 'l1', { kind: 'unreachable' }, UNREACHABLE);
  expect(t.items[0]).toMatchObject({ delivery: 'failed', failNote: UNREACHABLE });
  expect(t.limited).toBe(false);
});

it('human: sent, no assistant bubble, waiting for the person', () => {
  const t = applyOutcome(
    { ...start, conversationId: 'c1', status: 'bot' },
    'l1',
    { kind: 'human', conversationId: 'c1' },
    UNREACHABLE,
  );
  expect(t.items).toHaveLength(1);
  expect(t.items[0]).toMatchObject({ role: 'user', delivery: 'sent' });
  expect(t.status).toBe('pending_human');
  expect(t.conversationId).toBe('c1');
});

it('human with no conversation at all is a failure, not waiting', () => {
  const t = applyOutcome(start, 'l1', { kind: 'human', conversationId: null }, UNREACHABLE);
  expect(t.status).toBeNull();
  expect(t.conversationId).toBeNull();
  expect(t.items[0]).toMatchObject({ delivery: 'failed', failNote: UNREACHABLE });
});

it('human keeps a person who already has it', () => {
  const t = applyOutcome(
    { ...start, conversationId: 'c1', status: 'active_human' },
    'l1',
    { kind: 'human', conversationId: 'c1' },
    UNREACHABLE,
  );
  expect(t.status).toBe('active_human');
});

it('off: sent, the server’s text shown, Nora sends stop', () => {
  const t = applyOutcome(
    start,
    'l1',
    { kind: 'off', reply: 'Nora is resting', conversationId: 'c1' },
    UNREACHABLE,
  );
  expect(t.off).toBe(true);
  expect(t.conversationId).toBe('c1');
  expect(t.status).toBe('bot');
  expect(t.items[0]).toMatchObject({ delivery: 'sent' });
  expect(t.items[1]).toMatchObject({ role: 'assistant', content: 'Nora is resting' });
});

it('an existing status is kept', () => {
  const t = applyOutcome(
    { ...start, conversationId: 'c1', status: 'bot' },
    'l1',
    { kind: 'answered', reply: 'x', conversationId: 'c1' },
    UNREACHABLE,
  );
  expect(t.status).toBe('bot');
});

it('freshIfClosed starts over after a resolved conversation only', () => {
  const closed: NoraThread = { ...start, conversationId: 'c1', status: 'resolved' };
  expect(freshIfClosed(closed)).toEqual(EMPTY_THREAD);
  const open: NoraThread = { ...start, conversationId: 'c1', status: 'active_human' };
  expect(freshIfClosed(open)).toBe(open);
});

describe('a message the server already has', () => {
  const stored: NoraThread = {
    ...EMPTY_THREAD,
    conversationId: 'c1',
    status: 'bot',
    items: [{ ...userMessage('l1', 'Hi'), serverId: 's1' }],
  };

  it('a failure never marks it Not sent: sent, with the reason as a quiet line', () => {
    const t = applyOutcome(
      stored,
      'l1',
      { kind: 'failed', reply: 'Too long', conversationId: 'c1' },
      UNREACHABLE,
    );
    expect(t.items[0]).toMatchObject({ delivery: 'sent', failNote: null, serverId: 's1' });
    expect(t.items[1]).toMatchObject({ kind: 'notice', text: 'Too long' });
    const u = applyOutcome(stored, 'l1', { kind: 'unreachable' }, UNREACHABLE);
    expect(u.items[0]).toMatchObject({ delivery: 'sent' });
    expect(u.items[1]).toMatchObject({ kind: 'notice', text: UNREACHABLE });
  });
});

describe('recoverFailed', () => {
  const failed: NoraThread = {
    ...EMPTY_THREAD,
    conversationId: 'c1',
    status: 'bot',
    items: [
      { ...userMessage('old', 'Hi'), serverId: 's0', delivery: 'sent' },
      { ...userMessage('l1', 'Hi'), delivery: 'failed', failNote: 'Too long' },
    ],
  };
  const row = (id: string, role: 'user' | 'assistant', content: string, at: string) => ({
    id,
    role,
    content,
    createdAt: at,
  });

  it('adopts a new server copy of the failed message, and its reply', () => {
    const t = recoverFailed(failed, 'l1', new Set(['s0']), [
      row('s0', 'user', 'Hi', '2026-12-21T10:00:00Z'),
      row('s1', 'user', 'Hi', '2026-12-21T10:01:00Z'),
      row('s2', 'assistant', 'Hello', '2026-12-21T10:01:05Z'),
    ]);
    expect(t.items).toHaveLength(3);
    expect(t.items[1]).toMatchObject({
      key: 'l1',
      serverId: 's1',
      delivery: 'sent',
      failNote: null,
    });
    expect(t.items[2]).toMatchObject({ role: 'assistant', content: 'Hello', serverId: 's2' });
  });

  it('a row that was there before sending is never taken for it', () => {
    const t = recoverFailed(failed, 'l1', new Set(['s0']), [
      row('s0', 'user', 'Hi', '2026-12-21T10:00:00Z'),
    ]);
    expect(t.items[1]).toMatchObject({ delivery: 'failed', serverId: null });
    expect(t.items).toHaveLength(2);
  });
});

describe('foldThread', () => {
  const snap = {
    conversationId: 'c1',
    status: 'active_human' as const,
    rows: [{ id: 's9', role: 'agent' as const, content: 'Hi', createdAt: '2026-12-21T10:00:00Z' }],
  };

  it('folds the server rows into the conversation it asked about', () => {
    const t = foldThread(EMPTY_THREAD, null, snap);
    expect(t).toMatchObject({ conversationId: 'c1', status: 'active_human' });
    expect(t.items).toHaveLength(1);
  });

  it('a conversation started meanwhile is kept as it is', () => {
    const now: NoraThread = {
      ...EMPTY_THREAD,
      conversationId: 'c2',
      items: [userMessage('l1', 'x')],
    };
    expect(foldThread(now, null, snap)).toBe(now);
  });

  it('takes the assigned name the read gives, keeps it when the read doesn’t say', () => {
    const named = foldThread(EMPTY_THREAD, null, { ...snap, assignedName: 'Ada' });
    expect(named.assignedName).toBe('Ada');
    expect(foldThread(named, 'c1', snap).assignedName).toBe('Ada');
    expect(foldThread(named, 'c1', { ...snap, assignedName: null }).assignedName).toBeNull();
  });

  it('keeps local messages that the server lacks', () => {
    const now: NoraThread = {
      ...EMPTY_THREAD,
      conversationId: 'c1',
      items: [userMessage('l1', 'x')],
    };
    expect(foldThread(now, 'c1', snap).items.map((i) => i.key)).toEqual(['l1', 's9']);
  });
});

describe('applyPersonSend', () => {
  const notes = { unreachable: 'Couldn’t reach support.', changed: 'Back with Nora.' };
  const withPerson: NoraThread = {
    ...EMPTY_THREAD,
    conversationId: 'c1',
    status: 'active_human',
    items: [userMessage('l1', 'Hi', 'cid-1')],
  };

  it('stored: sent, with the server id', () => {
    const t = applyPersonSend(withPerson, 'l1', 'c1', { kind: 'stored', id: 'm1' }, notes);
    expect(t.items[0]).toMatchObject({ delivery: 'sent', serverId: 'm1', clientId: 'cid-1' });
  });

  it('failed: not sent, to try again (with the same client_id)', () => {
    const t = applyPersonSend(withPerson, 'l1', 'c1', { kind: 'failed' }, notes);
    expect(t.items[0]).toMatchObject({
      delivery: 'failed',
      failNote: notes.unreachable,
      clientId: 'cid-1',
    });
    expect(t.status).toBe('active_human');
  });

  it('moved back to Nora: not sent, the chat is Nora’s again', () => {
    const t = applyPersonSend(withPerson, 'l1', 'c1', { kind: 'moved', status: 'bot' }, notes);
    expect(t.status).toBe('bot');
    expect(t.items[0]).toMatchObject({ delivery: 'failed', failNote: notes.changed });
  });

  it('closed: not sent, the chat is closed', () => {
    const t = applyPersonSend(withPerson, 'l1', 'c1', { kind: 'moved', status: 'resolved' }, notes);
    expect(t.status).toBe('resolved');
    expect(t.items[0]).toMatchObject({ delivery: 'failed', failNote: null });
  });

  it('gone: closed for this screen, so the next message starts a new conversation', () => {
    const t = applyPersonSend(withPerson, 'l1', 'c1', { kind: 'gone' }, notes);
    expect(t.status).toBe('resolved');
  });

  it('a status for another conversation is not applied', () => {
    const t = applyPersonSend(withPerson, 'l1', 'c0', { kind: 'moved', status: 'bot' }, notes);
    expect(t.status).toBe('active_human');
  });
});
