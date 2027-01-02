import type { TodayJob, VendorToday } from '@/features/vendor/domain/today';
import {
  vendorKind,
  vendorStanding,
  type ServedKind,
  type VendorProfile,
} from '@/features/vendor/domain/vendorProfile';
import { eventsBody, fleetBody, meBody } from '@/features/vendor/schemas/vendorApi';
import { eventFrom, vehicleFrom } from '@/features/vendor/api/mapEvents';
import type { VendorEvent } from '@/features/vendor/domain/listings';
import type { Vehicle } from '@/features/vendor/domain/requests';

import { lagosToday } from '@/shared/lib/lagosDay';
import { ok } from '@/shared/lib/result';
import { TYPE } from '@/features/vendor/api/vendorHttpCommon';
import { createCalendarHttp } from '@/features/vendor/api/calendarHttp';
import { createMoneyHttp } from '@/features/vendor/api/moneyHttp';
import { createRfqHttp } from '@/features/vendor/api/rfqHttp';
import { createStaysHttp } from '@/features/vendor/api/staysHttp';
import {
  createSharedRequester,
  type R,
  type Requester,
} from '@/features/vendor/api/vendorHttpCommon';

// The live vendor layer: requests, quotes and jobs (rfqHttp), the wallet (moneyHttp), hotel and
// apartment stays (staysHttp), sharing one short-lived read cache (vendorHttpCommon).

/** The events route's largest page; a vendor's whole list is read in at most `EVENT_PAGES` of them. */
const EVENT_PAGE_SIZE = 50;
const EVENT_PAGES = 4;

export function createVendorHttp(raw: Requester, now: () => number = () => Date.now()) {
  const { c, clear } = createSharedRequester(raw, now);
  const rfq = createRfqHttp(c);
  const money = createMoneyHttp(c, rfq.jobsRaw);
  const st = createStaysHttp(c, clear);
  const cal = createCalendarHttp(c, clear);
  const { requests, jobsRaw, toJobs } = rfq;
  const { earnings } = money;
  return {
    ...rfq,
    ...money,
    ...st,
    ...cal,

    async me(): R<VendorProfile & { states: string[] }> {
      const r = await c.request('/api/vendor/me', { schema: meBody });
      if (!r.ok) return r;
      const v = r.value.vendor;
      return ok({
        id: v.id,
        name: v.business_name.trim(),
        kind: vendorKind(v.business_category),
        standing: vendorStanding({
          approved: v.approved === true,
          status: v.status,
          suspendedAt: v.suspended ? 'suspended' : null,
          rejectionReason: v.rejection_reason,
        }),
        states: v.states,
      });
    },

    /** Bookhushly's fee for this request type, from `/api/vendor/me` (web #252), as a fraction. */
    async feeRate(kind: ServedKind): R<number | null> {
      const type = TYPE[kind];
      const r = await c.request('/api/vendor/me', { schema: meBody });
      const pct = r.ok && type !== undefined ? r.value.vendor.fee_rates?.[type] : undefined;
      if (typeof pct === 'number' && pct >= 0 && pct < 100) return ok(pct / 100);
      // An older deploy without fee rates: read it off a past job, as before.
      return rfq.feeRate();
    },

    /** Vehicles a quote can name (`GET /api/vendor/fleet`, car rental and logistics). */
    async vehicles(kind: ServedKind): R<Vehicle[]> {
      if (kind !== 'carRental' && kind !== 'logistics') return ok([]);
      const r = await c.request('/api/vendor/fleet', { schema: fleetBody });
      if (!r.ok) return r;
      return ok(r.value.vehicles.map((v) => vehicleFrom(v, kind)).filter((v) => v !== null));
    },

    /** An events vendor's events (`GET /api/vendor/events`), every page up to a bound. */
    async events(): R<VendorEvent[]> {
      const all: VendorEvent[] = [];
      for (let page = 1; page <= EVENT_PAGES; page += 1) {
        const r = await c.request(
          `/api/vendor/events?page=${String(page)}&pageSize=${String(EVENT_PAGE_SIZE)}`,
          { schema: eventsBody },
        );
        if (!r.ok) return r;
        all.push(...r.value.events.map(eventFrom));
        if (r.value.events.length < EVENT_PAGE_SIZE || all.length >= r.value.count) break;
      }
      return ok(all);
    },

    async today(kind: ServedKind, nowMs: number): R<VendorToday> {
      const [reqs, e, j] = await Promise.all([requests(kind), earnings(nowMs), jobsRaw()]);
      if (!reqs.ok) return reqs;
      if (!e.ok) return e;
      if (!j.ok) return j;
      const today = lagosToday(nowMs);
      const jobs: TodayJob[] = toJobs(j.value)
        .filter((x) => x.startsAt !== '' && lagosToday(Date.parse(x.startsAt)) === today)
        .filter((x) => x.status === 'paid' || x.status === 'in_progress')
        .map((x) => ({
          id: x.id,
          requestType: x.requestType,
          title: x.title,
          startsAt: x.startsAt,
          timeKnown: x.timeKnown,
          from: x.from,
          to: x.to,
          customerName: x.customer.name,
          payout: x.payout,
          stage:
            x.status === 'paid' ? 'paid' : x.vendorCompletedAt === null ? 'inProgress' : 'done',
          photo: x.photo,
        }));
      const open = reqs.value.filter((x) => x.myOffer === null);
      return ok({
        jobs,
        requests: open,
        wallet: e.value.wallet ?? { available: 0, held: 0, heldJobs: 0 },
        month: e.value.month,
      });
    },
  };
}
