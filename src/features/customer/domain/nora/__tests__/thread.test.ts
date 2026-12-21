import { userMessage } from '@/features/customer/domain/nora/chat';
import {
  applyOutcome,
  EMPTY_THREAD,
  freshIfClosed,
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
