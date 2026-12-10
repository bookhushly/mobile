import type { ScanResponse } from '@/features/gate/domain/outcome';
import type { TicketCode } from '@/features/gate/domain/parseTicketCode';
import { admitBody, summaryBody, type ScanSummary } from '@/features/gate/schemas/scan';
import type { ApiClient } from '@/shared/api/client';
import type { ApiError } from '@/shared/lib/errors';
import type { Result } from '@/shared/lib/result';

// Worst case to an answer: 6 s + backoff + one 6 s retry ≈ 12.6 s (scanQueue retries a timeout once).
export const SCAN_TIMEOUT_MS = 6_000;

type Requester = Pick<ApiClient, 'request'>;

// Not idempotent on the server: never pass `idempotent: true`. The scan queue owns retries.
export function submitScan(
  client: Requester,
  eventId: string,
  code: TicketCode,
  printVersion: number | null,
): Promise<ScanResponse> {
  return client.request(`/api/events/${encodeURIComponent(eventId)}/scan`, {
    method: 'POST',
    body: { ticket_id: code, ...(printVersion === null ? {} : { print_version: printVersion }) },
    schema: admitBody,
    timeoutMs: SCAN_TIMEOUT_MS,
  });
}

export function fetchSummary(
  client: Requester,
  eventId: string,
): Promise<Result<ScanSummary, ApiError>> {
  return client.request(`/api/events/${encodeURIComponent(eventId)}/scan/summary`, {
    schema: summaryBody,
  });
}
