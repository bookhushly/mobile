import {
  handoffOutcome,
  isMissingRoute,
  personSendOutcome,
} from '@/features/customer/domain/nora/routes';
import { err, ok } from '@/shared/lib/result';

describe('isMissingRoute', () => {
  it('a 404 without a JSON code is the route missing on the deployed web', () => {
    expect(isMissingRoute({ kind: 'notFound' })).toBe(true);
  });
  it('the route’s own not_found is not', () => {
    expect(isMissingRoute({ kind: 'notFound', code: 'not_found' })).toBe(false);
    expect(isMissingRoute({ kind: 'network' })).toBe(false);
  });
});

describe('handoffOutcome', () => {
  it('handed: waiting, or a person already has it (idempotent)', () => {
    expect(handoffOutcome(ok({ status: 'pending_human' }))).toEqual({
      kind: 'handed',
      status: 'pending_human',
    });
    expect(handoffOutcome(ok({ status: 'active_human' }))).toEqual({
      kind: 'handed',
      status: 'active_human',
    });
  });

  it('a 200 naming no handed-off status is not taken as handed', () => {
    expect(handoffOutcome(ok({ status: 'bot' }))).toEqual({ kind: 'failed' });
    expect(handoffOutcome(ok({ status: 'weird' }))).toEqual({ kind: 'failed' });
  });

  it('409 wrong_status resolved: start a new conversation', () => {
    expect(
      handoffOutcome(err({ kind: 'conflict', code: 'wrong_status', body: { status: 'resolved' } })),
    ).toEqual({ kind: 'restart' });
  });

  it('JSON 404 not_found: start a new conversation', () => {
    expect(handoffOutcome(err({ kind: 'notFound', code: 'not_found' }))).toEqual({
      kind: 'restart',
    });
  });

  it('a route-not-found 404 falls back', () => {
    expect(handoffOutcome(err({ kind: 'notFound' }))).toEqual({ kind: 'missingRoute' });
  });

  it.each([
    { kind: 'auth' } as const,
    { kind: 'rateLimited' } as const,
    { kind: 'unavailable', status: 503 } as const,
    { kind: 'unavailable', status: 500, code: 'server_error' } as const,
    { kind: 'network' } as const,
    { kind: 'timeout' } as const,
    { kind: 'validation' } as const,
    { kind: 'conflict', code: 'other' } as const,
  ])('$kind is a failure to reach support, never a refusal', (e) => {
    expect(handoffOutcome(err(e))).toEqual({ kind: 'failed' });
  });
});

describe('personSendOutcome', () => {
  it('stored, with the server id', () => {
    expect(personSendOutcome(ok({ id: 'm1' }))).toEqual({ kind: 'stored', id: 'm1' });
  });

  it('a route-not-found 404 falls back', () => {
    expect(personSendOutcome(err({ kind: 'notFound' }))).toEqual({ kind: 'missingRoute' });
  });

  it('JSON 404: the conversation is gone', () => {
    expect(personSendOutcome(err({ kind: 'notFound', code: 'not_found' }))).toEqual({
      kind: 'gone',
    });
  });

  it('409 wrong_status: moved back to Nora or closed', () => {
    expect(
      personSendOutcome(err({ kind: 'conflict', code: 'wrong_status', body: { status: 'bot' } })),
    ).toEqual({ kind: 'moved', status: 'bot' });
    expect(
      personSendOutcome(
        err({ kind: 'conflict', code: 'wrong_status', body: { status: 'resolved' } }),
      ),
    ).toEqual({ kind: 'moved', status: 'resolved' });
  });

  it.each([
    { kind: 'auth' } as const,
    { kind: 'rateLimited' } as const,
    { kind: 'unavailable', status: 503 } as const,
    { kind: 'network' } as const,
    { kind: 'timeout' } as const,
    { kind: 'unknown', status: 400, code: 'bad_request' } as const,
    { kind: 'conflict', code: 'wrong_status', body: { status: 'nonsense' } } as const,
  ])('$kind is not sent, to try again, never a refusal', (e) => {
    expect(personSendOutcome(err(e))).toEqual({ kind: 'failed' });
  });
});
