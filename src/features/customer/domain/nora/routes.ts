import type { ApiError } from '@/shared/lib/errors';
import type { Result } from '@/shared/lib/result';

import { CONVERSATION_STATUSES, type ConversationStatus } from './status';

// The support routes of web PR 287 (`docs/mobile/SUPPORT_CHAT_API.md` §3–§4): the handoff and the
// messages to a person. Their answers mapped to what the chat does, pure.

/**
 * A 404 with no JSON `code`: the deployed web doesn't have the route yet (an HTML page), not the
 * route's own `not_found`. The caller then writes directly as before.
 * The fallback can go once web PR 287 is live everywhere and migration 20261221150000 is applied.
 */
export function isMissingRoute(e: ApiError): boolean {
  return e.kind === 'notFound' && e.code === undefined;
}

/** The current status a 409 `wrong_status` names, or null when it names none we know. */
function wrongStatus(e: ApiError): ConversationStatus | null {
  if (e.kind !== 'conflict' || e.code !== 'wrong_status') return null;
  const b = e.body;
  if (typeof b !== 'object' || b === null || !('status' in b)) return null;
  const s = b.status;
  return CONVERSATION_STATUSES.find((x) => x === s) ?? null;
}

export type HandoffOutcome =
  /** Waiting for a person, or a person already has it. */
  | { kind: 'handed'; status: ConversationStatus }
  /** Closed or not this user's: send to Nora again to start a new conversation, then hand off. */
  | { kind: 'restart' }
  | { kind: 'missingRoute' }
  /** Couldn't reach support (transient, a lost session, a storage failure): never a refusal. */
  | { kind: 'failed' };

export function handoffOutcome(r: Result<{ status: string }, ApiError>): HandoffOutcome {
  if (r.ok) {
    const s = CONVERSATION_STATUSES.find((x) => x === r.value.status);
    return s === undefined || s === 'bot' || s === 'resolved'
      ? { kind: 'failed' }
      : { kind: 'handed', status: s };
  }
  if (isMissingRoute(r.error)) return { kind: 'missingRoute' };
  if (r.error.kind === 'notFound') return { kind: 'restart' };
  if (wrongStatus(r.error) === 'resolved') return { kind: 'restart' };
  return { kind: 'failed' };
}

export type PersonSendOutcome =
  | { kind: 'stored'; id: string }
  | { kind: 'missingRoute' }
  /** The conversation isn't with a person any more (`bot` or `resolved`); not stored. */
  | { kind: 'moved'; status: ConversationStatus }
  /** Not this user's or gone: not stored; the next message starts a new conversation. */
  | { kind: 'gone' }
  /** Couldn't reach support: "Not sent", retried by hand with the same `client_id`. */
  | { kind: 'failed' };

export function personSendOutcome(r: Result<{ id: string }, ApiError>): PersonSendOutcome {
  if (r.ok) return { kind: 'stored', id: r.value.id };
  if (isMissingRoute(r.error)) return { kind: 'missingRoute' };
  if (r.error.kind === 'notFound') return { kind: 'gone' };
  const s = wrongStatus(r.error);
  if (s === 'bot' || s === 'resolved') return { kind: 'moved', status: s };
  return { kind: 'failed' };
}
