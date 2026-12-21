import { fakeRequester } from '@/features/customer/api/__tests__/fakeRequester';
import { NORA_TIMEOUT_MS, sendToNora } from '@/features/customer/api/noraApi';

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

it('a body without a reply is a validation failure', async () => {
  const { client } = fakeRequester({ body: { conversationId: C1 } });
  expect(await sendToNora(client, body)).toEqual({ ok: false, error: { kind: 'validation' } });
});
