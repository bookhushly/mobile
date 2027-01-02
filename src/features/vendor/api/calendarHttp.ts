import {
  blockedNights,
  bookedNights,
  planToggle,
  type Block,
  type Stay,
} from '@/features/vendor/domain/calendarBlocks';
import type { R, Requester } from '@/features/vendor/api/vendorHttpCommon';
import {
  blockCreatedBody,
  blockedDatesBody,
  nightOpenedBody,
} from '@/features/vendor/schemas/vendorApi';
import type { ApiError } from '@/shared/lib/errors';
import { isIsoDate, type IsoDate } from '@/shared/lib/lagosDay';
import { err, ok } from '@/shared/lib/result';

const ROUTE = '/api/vendor/apartments/blocked-dates';

export type CalendarMonth = { booked: IsoDate[]; blocked: IsoDate[] };

/**
 * The route's 409s by code (web #261): `dates_booked` is a guest's stay, a refusal; `dates_blocked`
 * (POST: a block already covers the night) and `conflict` (PATCH: the block changed mid-request)
 * mean another device got there first, so the calendar is redrawn, never shown as "booked".
 * Anything else (503 `lookup_failed`/`write_failed`, 429, network) comes back unchanged: try again.
 */
function byCode(e: ApiError): ApiError {
  if (e.kind !== 'conflict') return e;
  if (e.code === 'dates_booked') return { kind: 'conflict', code: 'date_booked' };
  return { kind: 'conflict', code: 'calendar_changed' };
}

/** The apartment calendar (`/api/vendor/apartments/blocked-dates`). */
export function createCalendarHttp(c: Requester, clear: () => void) {
  async function read(apartmentId: string, month: IsoDate): R<{ blocks: Block[]; stays: Stay[] }> {
    // The route reads the month before to the month after (January included, since web #261).
    const [y = '', m = ''] = month.split('-');
    const r = await c.request(
      `${ROUTE}?apartment_id=${encodeURIComponent(apartmentId)}&year=${y}&month=${String(Number(m))}`,
      { schema: blockedDatesBody },
    );
    if (!r.ok) return r;
    // Dates come back as `YYYY-MM-DD`; anything else is dropped rather than drawn on a wrong day.
    const day = (s: string) => s.slice(0, 10);
    return ok({
      blocks: r.value.blocked
        .map((b) => ({ id: b.id, start: day(b.start_date), end: day(b.end_date) }))
        .filter((b) => isIsoDate(b.start) && isIsoDate(b.end)),
      stays: r.value.booked
        .map((s) => ({ checkIn: day(s.check_in_date), checkOut: day(s.check_out_date) }))
        .filter((s) => isIsoDate(s.checkIn) && isIsoDate(s.checkOut)),
    });
  }

  return {
    async calendar(apartmentId: string, month: IsoDate): R<CalendarMonth> {
      const r = await read(apartmentId, month);
      if (!r.ok) return r;
      return ok({
        booked: bookedNights(r.value.stays, month),
        blocked: blockedNights(r.value.blocks, month),
      });
    },

    /**
     * Blocks the night or opens it, as asked; true when it ends up blocked. Reads the month fresh
     * first. The wanted state, never "the other one": after a lost answer a second tap would flip
     * a night that did get blocked, and put it back on sale.
     */
    async setBlocked(apartmentId: string, date: IsoDate, block: boolean): R<boolean> {
      clear();
      const fresh = await read(apartmentId, date);
      if (!fresh.ok) return fresh;
      const plan = planToggle(fresh.value.blocks, date);
      // Already as asked (an earlier try got through, or another device did it).
      if ((plan.kind === 'block') !== block) return ok(block);
      if (plan.kind === 'block') {
        // A guest's stay, paid or still being paid for (the route lists pending holds too), can't
        // be blocked over. Opening a blocked night is never refused for it.
        if (bookedNights(fresh.value.stays, date).includes(date))
          return err({ kind: 'conflict', code: 'date_booked' });
        const r = await c.request(ROUTE, {
          method: 'POST',
          body: { apartment_id: apartmentId, start_date: plan.start, end_date: plan.end },
          schema: blockCreatedBody,
        });
        return r.ok ? ok(true) : err(byCode(r.error));
      }
      // One call opens the night: the route removes, shortens or splits the blocks holding it, and
      // orders its writes so a failure leaves the night still blocked. `changed: false` (already
      // open) is the same outcome, so a retry is harmless.
      const r = await c.request(ROUTE, {
        method: 'PATCH',
        body: { apartment_id: apartmentId, date: plan.date },
        schema: nightOpenedBody,
      });
      return r.ok ? ok(false) : err(byCode(r.error));
    },
  };
}
