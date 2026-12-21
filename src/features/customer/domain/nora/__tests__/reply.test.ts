import { nextConversationId, sendOutcome } from '@/features/customer/domain/nora/reply';
import { err, ok } from '@/shared/lib/result';

describe('sendOutcome', () => {
  it('answered', () => {
    expect(sendOutcome(ok({ reply: 'Hi', conversationId: 'c1' }))).toEqual({
      kind: 'answered',
      reply: 'Hi',
      conversationId: 'c1',
    });
  });

  it('answered without a stored conversation', () => {
    expect(sendOutcome(ok({ reply: 'Hi', conversationId: null }))).toEqual({
      kind: 'answered',
      reply: 'Hi',
      conversationId: null,
    });
  });

  it('limit reached wins over everything', () => {
    expect(sendOutcome(ok({ reply: 'Wait', limitReached: true }))).toEqual({
      kind: 'limit',
      reply: 'Wait',
    });
  });

  it('timeout and error are failed, keeping the server text and conversation', () => {
    expect(sendOutcome(ok({ reply: 'Too long', timeout: true, conversationId: 'c1' }))).toEqual({
      kind: 'failed',
      reply: 'Too long',
      conversationId: 'c1',
    });
    expect(sendOutcome(ok({ reply: 'Down', error: true }))).toEqual({
      kind: 'failed',
      reply: 'Down',
      conversationId: null,
    });
  });

  it.each([
    { kind: 'rateLimited' } as const,
    { kind: 'unavailable', status: 503 } as const,
    { kind: 'network' } as const,
    { kind: 'timeout' } as const,
    { kind: 'validation' } as const,
    { kind: 'auth' } as const,
  ])('a transport failure ($kind) is unreachable, never a refusal', (e) => {
    expect(sendOutcome(err(e))).toEqual({ kind: 'unreachable' });
  });
});

describe('nextConversationId', () => {
  it('keeps the old id when none comes back', () => {
    expect(nextConversationId('c1', { kind: 'answered', reply: '', conversationId: null })).toBe(
      'c1',
    );
    expect(nextConversationId(null, { kind: 'failed', reply: '', conversationId: 'c2' })).toBe(
      'c2',
    );
    expect(nextConversationId('c1', { kind: 'unreachable' })).toBe('c1');
    expect(nextConversationId(null, { kind: 'limit', reply: '' })).toBeNull();
  });
});
