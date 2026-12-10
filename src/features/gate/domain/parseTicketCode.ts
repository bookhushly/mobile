import { z } from 'zod';

// Minted only here; everything downstream (queue keys, the scan POST) takes a TicketCode.
const ticketCode = z.string().min(1).max(400).brand<'TicketCode'>();
export type TicketCode = z.infer<typeof ticketCode>;

// printVersion: the `v` of a reissued printed ticket (`/t/<id>?v=N`); static codes only. The server
// refuses an older print, so it travels with the scan; anything but a whole 1..1,000,000 is null.
export type ParsedCode = {
  kind: 'rotating' | 'static';
  value: TicketCode;
  printVersion: number | null;
};

const UUID_RE = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/i;
const ROTATING_RE = /^BH[12]\./;
const VERSION_RE = /[?&]v=([^&#]*)/;
const MAX_PRINT_VERSION = 1_000_000;

function printVersionOf(value: string): number | null {
  const raw = VERSION_RE.exec(value)?.[1];
  if (raw === undefined || !/^[1-9]\d{0,6}$/.test(raw)) return null;
  const n = Number(raw);
  return n <= MAX_PRINT_VERSION ? n : null;
}

export function parseTicketCode(raw: string): ParsedCode | null {
  const value = raw.trim();
  if (ROTATING_RE.test(value)) {
    const r = ticketCode.safeParse(value);
    return r.success ? { kind: 'rotating', value: r.data, printVersion: null } : null;
  }
  if (value.length > 400) return null;
  const match = UUID_RE.exec(value);
  if (!match) return null;
  const r = ticketCode.safeParse(match[0].toLowerCase());
  return r.success ? { kind: 'static', value: r.data, printVersion: printVersionOf(value) } : null;
}
