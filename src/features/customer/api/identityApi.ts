import { z } from 'zod';

import type { IdentityForm } from '@/features/customer/domain/balance/identity';
import type { ApiClient } from '@/shared/api/client';
import type { ApiError } from '@/shared/lib/errors';
import { ok, type Result } from '@/shared/lib/result';

// Checking a customer's NIN (web `docs/mobile/BOOKING_API.md` §4b-6). The NIN is only ever in the
// form and in this one request: never stored, logged or put in a query's cache.

type Requester = Pick<ApiClient, 'request'>;
const PATH = '/api/customer/kyc';
/** The registry is asked while they wait; the server gives it up to a minute. */
const ASKS_THE_REGISTRY_MS = 60_000;

/** Five tries a day, and each is paid for, so never retried here. */
export async function verifyIdentity(
  c: Requester,
  form: IdentityForm,
): Promise<Result<true, ApiError>> {
  const r = await c.request(PATH, {
    method: 'POST',
    body: form,
    schema: z.object({ status: z.literal('verified') }),
    timeoutMs: ASKS_THE_REGISTRY_MS,
  });
  return r.ok ? ok(true) : r;
}

export async function isVerified(c: Requester): Promise<Result<boolean, ApiError>> {
  const r = await c.request(PATH, {
    schema: z.object({ kyc: z.object({ status: z.string() }).nullable() }),
  });
  return r.ok ? ok(r.value.kyc?.status === 'verified') : r;
}
