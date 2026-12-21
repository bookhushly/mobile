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

  it('human_has_chat with no reply: a person has the chat, never an empty bubble', () => {
    expect(sendOutcome(ok({ reply: null, conversationId: 'c1', code: 'human_has_chat' }))).toEqual({
      kind: 'human',
      conversationId: 'c1',
    });
  });

  it('feature_off: the server text, and the conversation it stored the message on', () => {
    expect(
      sendOutcome(ok({ reply: 'Nora is off', conversationId: 'c1', code: 'feature_off' })),
    ).toEqual({ kind: 'off', reply: 'Nora is off', conversationId: 'c1' });
    expect(
      sendOutcome(ok({ reply: 'Nora is off', conversationId: null, code: 'feature_off' })),
    ).toEqual({ kind: 'off', reply: 'Nora is off', conversationId: null });
  });

  it('the code wins over the flags', () => {
    expect(sendOutcome(ok({ reply: 'Wait', limitReached: true, code: 'rate_limited' }))).toEqual({
      kind: 'limit',
      reply: 'Wait',
    });
    expect(
      sendOutcome(
        ok({ reply: 'Slow', conversationId: 'c1', code: 'model_timeout', timeout: true }),
      ),
    ).toEqual({ kind: 'failed', reply: 'Slow', conversationId: 'c1' });
    expect(
      sendOutcome(ok({ reply: 'Down', conversationId: 'c1', code: 'model_unavailable' })),
    ).toEqual({ kind: 'failed', reply: 'Down', conversationId: 'c1' });
    expect(sendOutcome(ok({ reply: 'Oops', code: 'server_error', error: true }))).toEqual({
      kind: 'failed',
      reply: 'Oops',
      conversationId: null,
    });
  });

  it('an unknown code falls back to the flags', () => {
    expect(sendOutcome(ok({ reply: 'Hi', conversationId: 'c1', code: 'something_new' }))).toEqual({
      kind: 'answered',
      reply: 'Hi',
      conversationId: 'c1',
    });
    expect(sendOutcome(ok({ reply: 'Wait', code: 'something_new', limitReached: true }))).toEqual({
      kind: 'limit',
      reply: 'Wait',
    });
  });

  it('no text to show (an unknown code with a null reply) is unreachable', () => {
    expect(sendOutcome(ok({ reply: null, code: 'something_new' }))).toEqual({
      kind: 'unreachable',
    });
    expect(sendOutcome(ok({ reply: null, conversationId: 'c1' }))).toEqual({
      kind: 'unreachable',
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
    expect(nextConversationId('c1', { kind: 'human', conversationId: 'c2' })).toBe('c2');
    expect(nextConversationId('c1', { kind: 'off', reply: '', conversationId: null })).toBe('c1');
  });
});
