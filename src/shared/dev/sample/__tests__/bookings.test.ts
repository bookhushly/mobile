import { cancelRow } from '../cancel';
import { apartmentQuote, hotelQuote } from '../pricing';
import { lagosToday } from '@/shared/lib/lagosDay';

// The sample bookings must be rows the real server could have written: nights from the dates,
// totals priced the way the server prices them, refunds only of money taken, and reminders
// stamped on the day they're about.

type Row = Record<string, unknown>;
type Data = {
  people: { APARTMENT_BOOKINGS: Row[]; HOTEL_BOOKINGS: Row[]; NOTIFICATIONS: Row[] };
  stays: { APARTMENTS: Row[]; PRICING_RULES: Row[]; ROOM_TYPES: Row[]; HOTELS: Row[] };
};

// The data is built from "now" when the module loads, so load it at a chosen instant.
function loadAt(iso: string): Data {
  jest.useFakeTimers({ now: Date.parse(iso) });
  let data: Data | undefined;
  jest.isolateModules(() => {
    data = {
      people: jest.requireActual<Data['people']>('../data/people'),
      stays: jest.requireActual<Data['stays']>('../data/stays'),
    };
  });
  jest.useRealTimers();
  if (data === undefined) throw new Error('not loaded');
  return data;
}

const nightsOf = (r: Row) =>
  Math.round((Date.parse(String(r.check_out_date)) - Date.parse(String(r.check_in_date))) / 864e5);

describe('sample bookings', () => {
  const { people, stays } = loadAt('2026-12-23T11:00:00Z');

  it.each(people.APARTMENT_BOOKINGS.map((b) => [String(b.id), b]))(
    'apartment %s: nights match the dates and the total is the server price',
    (_, b) => {
      const apartment = stays.APARTMENTS.find((a) => a.id === b.apartment_id) ?? {};
      expect(b.number_of_nights).toBe(nightsOf(b));
      const q = apartmentQuote({
        apartment,
        rules: stays.PRICING_RULES.filter((r) => r.apartment_id === b.apartment_id),
        checkIn: String(b.check_in_date),
        nights: nightsOf(b),
      });
      expect(b.total_amount).toBe(q.total);
    },
  );

  it.each(people.APARTMENT_BOOKINGS.map((b) => [String(b.id), b]))(
    'apartment %s: the stay meets the apartment’s minimum stay',
    (_, b) => {
      const apartment = stays.APARTMENTS.find((a) => a.id === b.apartment_id) ?? {};
      expect(nightsOf(b)).toBeGreaterThanOrEqual(Number(apartment.minimum_stay ?? 1));
    },
  );

  it.each(people.HOTEL_BOOKINGS.map((b) => [String(b.id), b]))(
    'hotel %s: the total is the server price for its nights',
    (_, b) => {
      const q = hotelQuote({
        hotel: stays.HOTELS.find((h) => h.id === b.hotel_id) ?? {},
        roomType: stays.ROOM_TYPES.find((r) => r.id === b.room_type_id) ?? {},
        rates: [],
        breakfastOptions: [],
        nights: nightsOf(b),
        rateId: null,
      });
      expect(b.total_amount).toBe(q.total);
    },
  );
});

describe('sample notifications', () => {
  it.each(['2026-12-22T23:20:00Z', '2026-12-23T11:00:00Z', '2026-12-23T22:50:00Z'])(
    'the check-in reminder is stamped today in Lagos (now %s)',
    (now) => {
      const { people } = loadAt(now);
      const reminder = people.NOTIFICATIONS.find((n) => n.type === 'check_in_reminder');
      const at = Date.parse(String(reminder?.created_at));
      expect(lagosToday(at)).toBe(lagosToday(Date.parse(now)));
      expect(at).toBeLessThanOrEqual(Date.parse(now));
    },
  );
});

describe('cancelRow (web cancel routes)', () => {
  it('event and apartment: a paid booking becomes refunded', () => {
    const e: Row = { status: 'confirmed', payment_status: 'completed' };
    cancelRow('event', e);
    expect(e).toEqual({ status: 'cancelled', payment_status: 'refunded' });
    const a: Row = { booking_status: 'confirmed', payment_status: 'paid' };
    cancelRow('apartment', a);
    expect(a).toEqual({ booking_status: 'cancelled', payment_status: 'refunded' });
  });

  it('an unpaid booking keeps its payment status', () => {
    const e: Row = { status: 'pending', payment_status: 'pending' };
    cancelRow('event', e);
    expect(e).toEqual({ status: 'cancelled', payment_status: 'pending' });
  });

  it('hotel: only the booking status changes (the refund is on the payment row)', () => {
    const h: Row = { booking_status: 'confirmed', payment_status: 'completed' };
    cancelRow('hotel', h);
    expect(h).toEqual({ booking_status: 'cancelled', payment_status: 'completed' });
  });
});
