import { fakeRequester } from '@/features/customer/api/__tests__/fakeRequester';
import {
  handOffRoute,
  NORA_TIMEOUT_MS,
  sendToNora,
  sendToPerson,
} from '@/features/customer/api/noraApi';

const C1 = '7d0f0c4e-1b2a-4c3d-8e9f-0a1b2c3d4e5f';
const body = {
  messages: [{ role: 'user' as const, content: 'Hi' }],
  conversationId: null,
  sessionId: 's1',
};

it('POSTs the chat once, with a 25 s timeout and no retries, and never a userId', async () => {
  const { client, calls } = fakeRequester({ body: { reply: 'Hello', conversationId: C1 } });
  const r = await sendToNora(client, body);
  expect(NORA_TIMEOUT_MS).toBe(25_000);
  expect(calls).toHaveLength(1);
  expect(calls[0]?.path).toBe('/api/support/chat');
  expect(calls[0]?.opts).toMatchObject({ method: 'POST', timeoutMs: 25_000, maxRetries: 0 });
  expect(calls[0]?.opts.idempotent).toBeUndefined();
  expect(calls[0]?.opts.body).toEqual(body);
  expect(JSON.stringify(calls[0]?.opts.body)).not.toContain('userId');
  expect(r).toEqual({ ok: true, value: { reply: 'Hello', conversationId: C1 } });
});

it('reads each flag shape the route answers with', async () => {
  for (const b of [
    { reply: 'x', error: true },
    { reply: 'x', limitReached: true },
    { reply: 'x', timeout: true, conversationId: C1 },
    { reply: 'x', error: true, conversationId: null },
  ]) {
    const { client } = fakeRequester({ body: b });
    expect(await sendToNora(client, body)).toEqual({ ok: true, value: b });
  }
});

it('a conversation id that is not a UUID is refused', async () => {
  const { client } = fakeRequester({ body: { reply: 'x', conversationId: 'c1,eq.x' } });
  expect(await sendToNora(client, body)).toEqual({ ok: false, error: { kind: 'validation' } });
});

it('reads the code, and a null reply with human_has_chat', async () => {
  for (const b of [
    { reply: null, conversationId: C1, code: 'human_has_chat' },
    { reply: 'Off', conversationId: C1, code: 'feature_off' },
    { reply: 'x', limitReached: true, code: 'rate_limited' },
  ]) {
    const { client } = fakeRequester({ body: b });
    expect(await sendToNora(client, body)).toEqual({ ok: true, value: b });
  }
});

describe('handOffRoute', () => {
  it('POSTs the handoff with no body, retryable (the server is idempotent)', async () => {
    const { client, calls } = fakeRequester({ body: { status: 'pending_human' } });
    expect(await handOffRoute(client, C1)).toEqual({
      ok: true,
      value: { status: 'pending_human' },
    });
    expect(calls[0]?.path).toBe(`/api/support/conversations/${C1}/handoff`);
    expect(calls[0]?.opts).toMatchObject({ method: 'POST', idempotent: true });
    expect(calls[0]?.opts.body).toBeUndefined();
  });

  it('never puts a non-UUID into the path', async () => {
    const { client, calls } = fakeRequester({ body: { status: 'pending_human' } });
    expect(await handOffRoute(client, '../x')).toEqual({
      ok: false,
      error: { kind: 'validation' },
    });
    expect(calls).toHaveLength(0);
  });
});

describe('sendToPerson', () => {
  it('POSTs the content with its client_id, retryable', async () => {
    const { client, calls } = fakeRequester({
      body: { id: 'm1', conversation_id: C1, role: 'user', content: 'Hi', created_at: 'x' },
    });
    const sent = { content: 'Hi', client_id: 'cid-1' };
    expect(await sendToPerson(client, C1, sent)).toEqual({ ok: true, value: { id: 'm1' } });
    expect(calls[0]?.path).toBe(`/api/support/conversations/${C1}/messages`);
    expect(calls[0]?.opts).toMatchObject({ method: 'POST', idempotent: true, body: sent });
  });

  it('never puts a non-UUID into the path', async () => {
    const { client, calls } = fakeRequester({ body: { id: 'm1' } });
    const r = await sendToPerson(client, 'x', { content: 'Hi', client_id: 'c' });
    expect(r).toEqual({ ok: false, error: { kind: 'validation' } });
    expect(calls).toHaveLength(0);
  });
});

it('a body without a reply is a validation failure', async () => {
  const { client } = fakeRequester({ body: { conversationId: C1 } });
  expect(await sendToNora(client, body)).toEqual({ ok: false, error: { kind: 'validation' } });
});
