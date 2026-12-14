import { z } from 'zod';

// Minted only here; everything downstream (queue keys, the scan POST) takes a TicketCode.
const ticketCode = z.string().min(1).max(400).brand<'TicketCode'>();
export type TicketCode = z.infer<typeof ticketCode>;

// printKey: the `k` of a reissued printed ticket (`/t/<id>?k=<32 hex>`); static codes only. It is a
// credential: it travels with the scan and is never logged. Anything but 32 lowercase hex is null.
export type ParsedCode = {
  kind: 'rotating' | 'static';
  value: TicketCode;
  printKey: string | null;
};

const UUID_RE = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/i;
const ROTATING_RE = /^BH[12]\./;
const KEY_PARAM_RE = /[?&]k=([^&#]*)/;
const PRINT_KEY_RE = /^[0-9a-f]{32}$/;

function printKeyOf(value: string): string | null {
  const raw = KEY_PARAM_RE.exec(value)?.[1];
  return raw !== undefined && PRINT_KEY_RE.test(raw) ? raw : null;
}

export function parseTicketCode(raw: string): ParsedCode | null {
  const value = raw.trim();
  if (ROTATING_RE.test(value)) {
    const r = ticketCode.safeParse(value);
    return r.success ? { kind: 'rotating', value: r.data, printKey: null } : null;
  }
  if (value.length > 400) return null;
  const match = UUID_RE.exec(value);
  if (!match) return null;
  const r = ticketCode.safeParse(match[0].toLowerCase());
  return r.success ? { kind: 'static', value: r.data, printKey: printKeyOf(value) } : null;
}
