import { eventFrom, vehicleFrom } from '@/features/vendor/api/mapEvents';
import type { ApiEvent, ApiVehicle } from '@/features/vendor/schemas/vendorApi';

const api = (over: Partial<ApiEvent> = {}): ApiEvent => ({
  id: 'e1',
  title: 'Lagos Jazz Night',
  starts_at: '2026-12-06T18:30:00+00:00',
  event_date: '2026-12-06',
  event_end_date: null,
  status: 'live',
  capacity: 400,
  tickets_sold: 312,
  ticket_types: [
    { name: 'Regular', capacity: 300, sold: 240 },
    { name: 'VIP', capacity: 100, sold: 72 },
  ],
  week_sales: { amount: 1_380_000, tickets: 46 },
  ...over,
});

describe('eventFrom (GET /api/vendor/events, web #252)', () => {
  it('takes the start instant (event_time is a timestamptz), and carries sales as sent', () => {
    expect(eventFrom(api())).toEqual({
      id: 'e1',
      title: 'Lagos Jazz Night',
      startsAt: '2026-12-06T18:30:00+00:00',
      timeKnown: true,
      venue: null,
      status: 'live',
      endsOn: null,
      capacity: 400,
      sold: 312,
      tickets: [
        { name: 'Regular', sold: 240, capacity: 300 },
        { name: 'VIP', sold: 72, capacity: 100 },
      ],
      soldThisWeek: 46,
      salesThisWeek: 1_380_000,
    });
  });
  it('also takes a bare time of day, and a missing or odd one as the day alone', () => {
    expect(eventFrom(api({ starts_at: '18:00' })).startsAt).toBe('2026-12-06T18:00:00+01:00');
    const dayOnly = eventFrom(api({ starts_at: null }));
    expect(dayOnly.startsAt).toBe('2026-12-06T00:00:00+01:00');
    expect(dayOnly.timeKnown).toBe(false);
    expect(eventFrom(api({ starts_at: 'evening' })).timeKnown).toBe(false);
  });
  it('an event with no date has no start; no capacity reads as no limit', () => {
    expect(eventFrom(api({ event_date: null, starts_at: null })).startsAt).toBeNull();
    const open = eventFrom(
      api({ capacity: 0, ticket_types: [{ name: null, capacity: 0, sold: 3 }] }),
    );
    expect(open.capacity).toBeNull();
    expect(open.tickets).toEqual([{ name: 'Tickets', sold: 3, capacity: null }]);
  });
  it('an untitled event still has a name to show', () => {
    expect(eventFrom(api({ title: null })).title).toBe('Untitled event');
  });
});

const car = (over: Partial<ApiVehicle> = {}): ApiVehicle => ({
  id: 'v1',
  name: '2021 Toyota Highlander',
  make: 'Toyota',
  model: 'Highlander',
  year: 2021,
  color: 'Black',
  plate_number: 'LND 214 KJ',
  type: 'SUV',
  seats: 7,
  verified: true,
  active: true,
  ...over,
});

describe('vehicleFrom (GET /api/vendor/fleet, web #252)', () => {
  it('names the vehicle, with its plate and seats', () => {
    expect(vehicleFrom(car(), 'carRental')).toEqual({
      id: 'v1',
      name: '2021 Toyota Highlander',
      detail: 'LND 214 KJ · 7 seats',
      photo: 'suv',
    });
  });
  it('skips a vehicle that is switched off', () => {
    expect(vehicleFrom(car({ active: false }), 'carRental')).toBeNull();
  });
  it('falls back to make and model, and to the service photo by type', () => {
    const v = vehicleFrom(car({ name: null, type: 'truck', seats: null }), 'logistics');
    expect(v?.name).toBe('Toyota Highlander');
    expect(v?.detail).toBe('LND 214 KJ');
    expect(v?.photo).toBe('truck');
    expect(vehicleFrom(car({ type: null }), 'carRental')?.photo).toBe('sedan');
    expect(vehicleFrom(car({ type: null }), 'logistics')?.photo).toBe('van');
  });
});

describe('eventFrom status and last day', () => {
  it('carries the web status and a multi-day event’s last day', () => {
    const e = eventFrom(api({ status: 'draft', event_end_date: '2026-12-08' }));
    expect(e.status).toBe('draft');
    expect(e.endsOn).toBe('2026-12-08');
    expect(eventFrom(api({ status: 'mystery' })).status).toBeNull();
  });
});
