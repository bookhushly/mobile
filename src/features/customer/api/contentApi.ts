import {
  helpDoc,
  legalDoc,
  type HelpDoc,
  type LegalDoc,
  type LegalSlug,
} from '@/features/customer/schemas/content';
import type { ApiClient } from '@/shared/api/client';
import type { ApiError } from '@/shared/lib/errors';
import type { Result } from '@/shared/lib/result';

type Requester = Pick<ApiClient, 'request'>;

// Public, read-only and cached at the edge for an hour: no token is read or sent.
export function fetchLegal(
  c: Requester,
  slug: LegalSlug,
  signal?: AbortSignal,
): Promise<Result<LegalDoc, ApiError>> {
  return c.request(`/api/content/${slug}`, {
    schema: legalDoc,
    auth: false,
    ...(signal === undefined ? {} : { signal }),
  });
}

export function fetchHelp(c: Requester, signal?: AbortSignal): Promise<Result<HelpDoc, ApiError>> {
  return c.request('/api/content/help', {
    schema: helpDoc,
    auth: false,
    ...(signal === undefined ? {} : { signal }),
  });
}
