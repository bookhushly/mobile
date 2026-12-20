import { createVendorHttp } from '@/features/vendor/api/vendorHttp';
import type { ApiError } from '@/shared/lib/errors';
import { err, ok, type Result } from '@/shared/lib/result';

type Call = { path: string; method?: string; body?: unknown; idempotent?: boolean };
type Reply = Result<unknown, ApiError>;

/** A fake API: answers by path (first match), records every call, and runs the real schemas. */
function fake(routes: [RegExp, Reply | ((c: Call) => Reply)][]) {
  const calls: Call[] = [];
  const c = {
    request: <T>(
      path: string,
      opts: {
        method?: string;
        body?: unknown;
        idempotent?: boolean;
        schema: { safeParse: (v: unknown) => { success: boolean; data?: T } };
      },
    ) => {
      const call: Call = {
        path,
        method: opts.method,
        body: opts.body,
        idempotent: opts.idempotent,
      };
      calls.push(call);
      const hit = routes.find(([re]) => re.test(path));
      if (hit === undefined) return Promise.resolve(err<ApiError>({ kind: 'notFound' }));
      const reply = typeof hit[1] === 'function' ? hit[1](call) : hit[1];
      if (!reply.ok) return Promise.resolve(reply);
      const p = opts.schema.safeParse(reply.value);
      return Promise.resolve(p.success ? ok(p.data as T) : err<ApiError>({ kind: 'validation' }));
    },
  };
  return { http: createVendorHttp(c), calls };
}

const offer = (over: Record<string, unknown> = {}) => ({
  id: 'o1',
  request_id: 'r1',
  request_type: 'logistics',
  amount: 85_000,
  status: 'pending',
  created_at: '2026-11-28T10:00:00Z',
  expires_at: null,
  ...over,
});
const req = {
  id: 'r1',
  status: 'open',
  service_type: 'moving',
  pickup_state: 'Lagos',
  pickup_date: '2026-12-05',
  expires_at: '2026-11-30T10:00:00Z',
  offer_count: 1,
};

describe('vendorHttp', () => {
  it('me: the profile and where it stands', async () => {
    const { http } = fake([
      [
        /\/api\/vendor\/me$/,
        ok({
          vendor: {
            id: 'v1',
            business_name: ' Swift ',
            business_category: 'logistics',
            approved: true,
            status: 'approved',
            suspended: false,
            rejection_reason: null,
            states: ['Lagos'],
          },
        }),
      ],
    ]);
    expect(await http.me()).toEqual({
      ok: true,
      value: {
        id: 'v1',
        name: 'Swift',
        kind: 'logistics',
        standing: { kind: 'ready' },
        states: ['Lagos'],
      },
    });
  });

  it('requests: the open list plus my offers (Quoted and Won), one row per request', async () => {
    const { http } = fake([
      [
        /\/rfq\/requests\?/,
        ok({ requests: [req], count: 1, page: 1, pageSize: 50, requestType: 'logistics' }),
      ],
      [
        /\/rfq\/offers$/,
        ok({
          offers: [
            {
              ...offer({ id: 'o2', request_id: 'r2', status: 'accepted' }),
              request: {
                type: 'logistics',
                id: 'r2',
                what: 'delivery',
                where: 'Lagos',
                when: '2026-12-01',
                status: 'matched',
              },
            },
            {
              ...offer({ id: 'o3', request_id: 'r2', status: 'withdrawn' }),
              request: {
                type: 'logistics',
                id: 'r2',
                what: 'delivery',
                where: 'Lagos',
                when: '2026-12-01',
                status: 'matched',
              },
            },
          ],
        }),
      ],
    ]);
    const r = await http.requests('logistics');
    expect(r.ok && r.value.map((x) => [x.id, x.myOffer?.status ?? null])).toEqual([
      ['r1', null],
      ['r2', 'accepted'],
    ]);
  });

  it('a hotel can’t use the request routes', async () => {
    const { http, calls } = fake([]);
    expect(await http.requests('hotel')).toEqual({
      ok: false,
      error: { kind: 'forbidden', code: 'wrong_category' },
    });
    expect(calls).toHaveLength(0);
  });

  it('send a quote: the body the route takes, with the key', async () => {
    const { http, calls } = fake([[/\/offers$/, ok({ offer: offer() })]]);
    const r = await http.sendQuote('logistics', 'r1', {
      amount: 85_000,
      message: '',
      vehicleId: null,
      idempotencyKey: 'k-12345678',
    });
    expect(r).toMatchObject({ ok: true, value: { id: 'o1', status: 'pending' } });
    expect(calls[0]).toMatchObject({
      path: '/api/vendor/rfq/requests/logistics/r1/offers',
      method: 'POST',
      body: { amount: 85_000, idempotency_key: 'k-12345678' },
    });
  });

  it('an edited amount on retry is not reported as sent: the earlier quote stands', async () => {
    const { http } = fake([
      [/\/offers$/, err({ kind: 'conflict', code: 'already_offered', body: { offer: offer() } })],
    ]);
    expect(
      (
        await http.sendQuote('logistics', 'r1', {
          amount: 90_000,
          message: '',
          vehicleId: null,
          idempotencyKey: 'k-12345678',
        })
      ).ok,
    ).toBe(false);
  });

  it('a retried quote that already arrived is a success, not "already quoted"', async () => {
    const { http } = fake([
      [/\/offers$/, err({ kind: 'conflict', code: 'already_offered', body: { offer: offer() } })],
    ]);
    expect(
      await http.sendQuote('logistics', 'r1', {
        amount: 85_000,
        message: '',
        vehicleId: null,
        idempotencyKey: 'k-12345678',
      }),
    ).toMatchObject({ ok: true, value: { id: 'o1' } });
  });

  it('withdraw a quote: finds my offer on the request, then withdraws it', async () => {
    const { http, calls } = fake([
      [/\/rfq\/requests\/logistics\/r1$/, ok({ request: req, myOffer: offer() })],
      [/\/offers\/o1\/withdraw$/, ok({ offer: offer({ status: 'withdrawn' }) })],
    ]);
    expect(await http.withdrawQuote('logistics', 'r1')).toMatchObject({
      ok: true,
      value: { status: 'withdrawn' },
    });
    expect(calls.map((c) => c.path)).toEqual([
      '/api/vendor/rfq/requests/logistics/r1',
      '/api/vendor/rfq/offers/o1/withdraw',
    ]);
  });

  it('delivered: uploads the photo to the proof folder first, then sends its address', async () => {
    const job = {
      ...req,
      status: 'in_progress',
      request_type: 'logistics',
      vendor_completed_at: '2026-11-29T09:00:00Z',
      payout_amount: 76_500,
    };
    const { http, calls } = fake([
      [/\/api\/upload$/, ok({ url: 'https://res.cloudinary.com/x/vendors/v1/proof/p.jpg' })],
      [/\/milestone$/, ok({ job })],
    ]);
    const r = await http.milestone('logistics', 'r1', 'delivered', 'file:///p.jpg');
    expect(r.ok).toBe(true);
    expect(calls[0]?.path).toBe('/api/upload');
    expect(calls[0]?.body).toBeInstanceOf(FormData);
    expect(calls[1]).toMatchObject({
      body: {
        milestone: 'delivered',
        photo_url: 'https://res.cloudinary.com/x/vendors/v1/proof/p.jpg',
      },
    });
  });

  describe('earnings', () => {
    const wallet = [/\/api\/wallet$/, ok({ data: { balance: 326_500 } })] as const;
    const txs = [/\/api\/wallet\/transactions/, ok({ data: [] })] as const;
    const jobs = [/\/api\/vendor\/rfq\/jobs/, ok({ jobs: [] })] as const;

    it('reads the payout account from /api/wallet/bank-accounts, never the legacy bank-details', async () => {
      const { http, calls } = fake([
        [
          /\/api\/wallet\/bank-accounts$/,
          ok({
            data: [
              {
                id: 'ba1',
                bank_name: 'GTBank',
                bank_code: '058',
                account_number: '0123451234',
                account_name: 'SWIFT',
                is_default: true,
              },
            ],
          }),
        ],
        [...wallet],
        [...txs],
        [...jobs],
      ]);
      const r = await http.earnings(Date.parse('2026-11-29T07:20:00Z'));
      expect(r).toMatchObject({
        ok: true,
        value: { payoutAccount: { state: 'set', bankName: 'GTBank', last4: '1234' } },
      });
      expect(calls.some((c) => c.path.includes('bank-details'))).toBe(false);
      expect(JSON.stringify(r)).not.toContain('0123451234');
    });

    it('a failed payout-account read keeps the money on screen and says it couldn’t load', async () => {
      const { http } = fake([
        [/\/api\/wallet\/bank-accounts$/, err<ApiError>({ kind: 'unavailable', status: 500 })],
        [...wallet],
        [...txs],
        [...jobs],
      ]);
      expect(await http.earnings(Date.parse('2026-11-29T07:20:00Z'))).toMatchObject({
        ok: true,
        value: { wallet: { available: 326_500 }, payoutAccount: { state: 'unknown' } },
      });
    });

    it.each([
      err<ApiError>({ kind: 'forbidden', code: 'vendor_not_approved' }),
      err<ApiError>({ kind: 'forbidden', code: 'vendor_suspended' }),
      err<ApiError>({ kind: 'forbidden' }),
    ])('a 403 on the payout account is a refusal, not “try again”: %j', async (reply) => {
      const { http } = fake([
        [/\/api\/wallet\/bank-accounts$/, reply],
        [...wallet],
        [...txs],
        [...jobs],
      ]);
      expect(await http.earnings(Date.parse('2026-11-29T07:20:00Z'))).toMatchObject({
        ok: true,
        value: { payoutAccount: { state: 'refused' } },
      });
    });
  });

  it('an apartment move sends the new status and the one it moves from, then reads it back', async () => {
    const row = {
      id: 'a1',
      booking_type: 'apartment',
      status: 'confirmed',
      booking_date: '2026-12-05',
      check_out_date: '2026-12-08',
      guests: 4,
      total_amount: 240_000,
      guest_name: 'Tolu',
      payment_status: 'completed',
      listings: { title: '2-bed suite' },
    };
    const { http, calls } = fake([
      [/\/status$/, ok({ success: true, booking: {} })],
      [/\/api\/vendor\/bookings$/, ok({ bookings: [row] })],
    ]);
    const r = await http.moveBooking('apartment', 'a1', 'confirmed', 'checked_in');
    expect(r.ok).toBe(true);
    expect(calls.find((c) => c.method === 'POST')).toMatchObject({
      path: '/api/vendor/apartment-bookings/a1/status',
      body: { status: 'checked_in', expected_status: 'confirmed' },
    });
  });

  it('a booking that moved since the vendor saw it is refused before anything is sent', async () => {
    const row = {
      id: 'a1',
      booking_type: 'apartment',
      status: 'confirmed',
      booking_date: '2026-12-05',
      check_out_date: '2026-12-08',
      guests: 4,
      total_amount: 240_000,
      guest_name: 'Tolu',
      payment_status: 'completed',
      listings: { title: '2-bed suite' },
    };
    const { http, calls } = fake([[/\/api\/vendor\/bookings$/, ok({ bookings: [row] })]]);
    expect(await http.moveBooking('apartment', 'a1', 'pending', 'cancelled')).toEqual({
      ok: false,
      error: { kind: 'conflict', code: 'stale_status' },
    });
    expect(calls.some((c) => c.method === 'POST')).toBe(false);
  });

  it('reads are shared between screens; a write drops them', async () => {
    const { http, calls } = fake([
      [/\/rfq\/jobs$/, ok({ jobs: [] })],
      [/\/start$/, err({ kind: 'conflict', code: 'wrong_status' })],
    ]);
    await http.jobs();
    await http.jobs();
    expect(calls.filter((c) => c.path === '/api/vendor/rfq/jobs')).toHaveLength(1);
    await http.startJob('logistics', 'r1');
    await http.jobs();
    expect(calls.filter((c) => c.path === '/api/vendor/rfq/jobs')).toHaveLength(2);
  });

  it('cancelling a paid stay says whether the guest’s refund went through', async () => {
    const row = (status: string) => ({
      id: 'a1',
      booking_type: 'apartment',
      status,
      booking_date: '2026-12-05',
      check_out_date: '2026-12-08',
      guests: 4,
      total_amount: 240_000,
      guest_name: 'Tolu',
      payment_status: 'completed',
      listings: { title: '2-bed suite' },
    });
    let cancelled = false;
    const { http } = fake([
      [
        /\/status$/,
        () => {
          cancelled = true;
          return ok({ success: true, booking: {}, refunded: false, refund_method: null });
        },
      ],
      [
        /\/api\/vendor\/bookings$/,
        () => ok({ bookings: [row(cancelled ? 'cancelled' : 'confirmed')] }),
      ],
    ]);
    const r = await http.moveBooking('apartment', 'a1', 'confirmed', 'cancelled');
    expect(r).toMatchObject({ ok: true, value: { status: 'cancelled', refund: 'beingFinished' } });
  });

  const stay = {
    id: 'a1',
    booking_type: 'apartment',
    status: 'confirmed',
    booking_date: '2026-12-05',
    check_out_date: '2026-12-08',
    guests: 4,
    total_amount: 240_000,
    guest_name: 'Tolu',
    payment_status: 'completed',
    listings: { title: '2-bed suite' },
  };

  it('the server refusing a stale move (409 conflict) reads as "it moved", never a failure', async () => {
    const { http } = fake([
      [
        /\/status$/,
        err({ kind: 'conflict', code: 'conflict', body: { booking_status: 'cancelled' } }),
      ],
      [/\/api\/vendor\/bookings$/, ok({ bookings: [stay] })],
    ]);
    expect(await http.moveBooking('apartment', 'a1', 'confirmed', 'checked_in')).toEqual({
      ok: false,
      error: { kind: 'conflict', code: 'stale_status' },
    });
  });

  it('a hotel stay is named by its room type when the route sends one', async () => {
    const hotel = { ...stay, booking_type: 'hotel', listings: { title: 'Harbour Suites' } };
    const { http } = fake([
      [
        /\/api\/vendor\/bookings$/,
        ok({
          bookings: [
            { ...hotel, room_type: { id: 'rt1', name: 'Deluxe king' } },
            { ...hotel, id: 'h2', room_type: null },
          ],
        }),
      ],
    ]);
    const r = await http.bookings('hotel');
    expect(r.ok && r.value.map((b) => b.unit)).toEqual(['Deluxe king', 'Harbour Suites']);
  });

  const me = (feeRates: unknown) =>
    ok({
      vendor: {
        id: 'v1',
        business_name: 'Swift',
        business_category: 'logistics',
        approved: true,
        status: 'approved',
        suspended: false,
        rejection_reason: null,
        states: ['Lagos'],
        fee_rates: feeRates,
        fee_rate: 10,
      },
    });

  it('the fee comes from the server’s rates (percent → fraction)', async () => {
    const { http } = fake([
      [/\/api\/vendor\/me$/, me({ car_rental: 10, logistics: 10, security: 12 })],
    ]);
    expect(await http.feeRate('security')).toEqual({ ok: true, value: 0.12 });
  });

  it('an older server without rates falls back to reading it off a past job', async () => {
    const { http, calls } = fake([
      [/\/api\/vendor\/me$/, me(null)],
      [/\/rfq\/jobs$/, ok({ jobs: [] })],
    ]);
    expect(await http.feeRate('logistics')).toEqual({ ok: true, value: null });
    expect(calls.some((c) => c.path === '/api/vendor/rfq/jobs')).toBe(true);
  });

  it('fleet: active vehicles only, and none for a security company', async () => {
    const v = {
      id: 'v1',
      name: '2021 Toyota Hiace',
      make: 'Toyota',
      model: 'Hiace',
      year: 2021,
      color: null,
      plate_number: 'KJA 1',
      type: 'van',
      seats: 14,
      verified: true,
      active: true,
    };
    const { http, calls } = fake([
      [
        /\/api\/vendor\/fleet$/,
        ok({ vehicles: [v, { ...v, id: 'v2', active: false }], drivers: [] }),
      ],
    ]);
    const r = await http.vehicles('logistics');
    expect(r.ok && r.value.map((x) => x.id)).toEqual(['v1']);
    expect(await http.vehicles('security')).toEqual({ ok: true, value: [] });
    expect(calls.filter((c) => c.path === '/api/vendor/fleet')).toHaveLength(1);
  });

  it('events: reads every page until the count, mapped to the app’s events', async () => {
    const event = (id: string) => ({
      id,
      title: 'Show',
      starts_at: null,
      event_date: '2026-12-06',
      event_end_date: null,
      status: 'live',
      active: true,
      visibility: 'public',
      capacity: 10,
      tickets_sold: 1,
      tickets_remaining: 9,
      ticket_types: [],
      week_sales: { amount: 0, tickets: 0 },
    });
    const page1 = Array.from({ length: 50 }, (_, i) => event(`e${String(i)}`));
    const { http, calls } = fake([
      [/page=1&/, ok({ events: page1, count: 51, page: 1, pageSize: 50, week: {} })],
      [/page=2&/, ok({ events: [event('e50')], count: 51, page: 2, pageSize: 50, week: {} })],
    ]);
    const r = await http.events();
    expect(r.ok && r.value).toHaveLength(51);
    expect(calls.map((c) => c.path)).toEqual([
      '/api/vendor/events?page=1&pageSize=50',
      '/api/vendor/events?page=2&pageSize=50',
    ]);
  });
});
