import { apartmentQuote, hotelQuote, minRoomPrice } from '../pricing';

// The sample backend must price as the real server does (web lib/apartments/pricing-core.js
// computeTotals via lib/bookings/apartment-create.js; lib/bookings/hotel-booking.js
// computeAuthoritativeHotelTotal), so sample mode never shows a total production wouldn't.

const APT = {
  price_per_night: 65000,
  price_per_week: 400000,
  price_per_month: 1500000,
  caution_deposit: 100000,
  airport_transfer_enabled: true,
  airport_prices: { ikeja: 30000 },
};

describe('apartmentQuote', () => {
  it('charges nights × nightly plus the caution deposit', () => {
    expect(apartmentQuote({ apartment: APT, rules: [], checkIn: '2027-01-04', nights: 3 })).toEqual(
      { subtotal: 195000, discount: 0, airportFee: 0, deposit: 100000, total: 295000 },
    );
  });

  it('uses the weekly and monthly bundles', () => {
    const week = apartmentQuote({ apartment: APT, rules: [], checkIn: '2027-01-04', nights: 8 });
    expect(week.subtotal).toBe(400000 + 65000);
    const month = apartmentQuote({ apartment: APT, rules: [], checkIn: '2027-01-04', nights: 31 });
    expect(month.subtotal).toBe(1500000 + 65000);
  });

  it('prices rule nights by the rule, and then no bundles', () => {
    const rules = [{ start_date: '2027-01-05', end_date: '2027-01-30', price_per_night: 90000 }];
    const q = apartmentQuote({ apartment: APT, rules, checkIn: '2027-01-04', nights: 7 });
    expect(q.subtotal).toBe(65000 + 6 * 90000);
  });

  it('subtracts a percentage promo from the stay, never the deposit', () => {
    const q = apartmentQuote({
      apartment: APT,
      rules: [],
      checkIn: '2027-01-04',
      nights: 3,
      promoPercent: 10,
    });
    expect(q).toEqual({
      subtotal: 195000,
      discount: 19500,
      airportFee: 0,
      deposit: 100000,
      total: 195000 - 19500 + 100000,
    });
  });

  it('adds a priced airport transfer, twice for both ways; an unpriced code is free', () => {
    const base = { apartment: APT, rules: [], checkIn: '2027-01-04', nights: 3 };
    expect(apartmentQuote({ ...base, airport: { code: 'ikeja', type: 'both' } }).airportFee).toBe(
      60000,
    );
    expect(apartmentQuote({ ...base, airport: { code: 'lekki', type: 'pickup' } }).airportFee).toBe(
      0,
    );
    const off = { ...APT, airport_transfer_enabled: false };
    expect(
      apartmentQuote({ ...base, apartment: off, airport: { code: 'ikeja', type: 'pickup' } })
        .airportFee,
    ).toBe(0);
  });
});

const HOTEL = {
  breakfast_offered: 'paid',
  airport_transfer_enabled: true,
  airport_prices: { ikeja: 25000 },
  airport_transfer_fee: 20000,
};
const ROOM = { id: 'rt1', base_price: 85000 };
const RATES = [
  { id: 'r1', room_type_id: 'rt1', price_per_night: 85000 },
  { id: 'r2', room_type_id: 'rt1', price_per_night: 97000 },
  { id: 'rx', room_type_id: 'other', price_per_night: 1000 },
];
const BREAKFAST = [
  { id: 'b1', price_per_person: 8000, is_available: true },
  { id: 'b2', price_per_person: 30000, is_available: false },
];

describe('hotelQuote', () => {
  const base = {
    hotel: HOTEL,
    roomType: ROOM,
    rates: RATES,
    breakfastOptions: BREAKFAST,
    nights: 2,
  };

  it('uses the chosen rate of this room type, else the base price', () => {
    expect(hotelQuote({ ...base, rateId: 'r2' }).total).toBe(2 * 97000);
    expect(hotelQuote({ ...base, rateId: null }).total).toBe(2 * 85000);
    // A rate from another room type is ignored, never trusted.
    expect(hotelQuote({ ...base, rateId: 'rx' }).total).toBe(2 * 85000);
  });

  it('adds paid breakfast per stay and the airport fee, falling back to the flat fee', () => {
    const q = hotelQuote({
      ...base,
      rateId: 'r1',
      breakfast: [
        { option_id: 'b1', quantity: 2 },
        { option_id: 'b2', quantity: 2 },
      ],
      airport: { code: 'victoria-island', type: 'both' },
    });
    expect(q).toEqual({
      roomTotal: 170000,
      breakfastTotal: 16000,
      airportFee: 40000,
      discount: 0,
      total: 170000 + 16000 + 40000,
    });
  });

  it('takes a percentage promo off the room only', () => {
    const q = hotelQuote({
      ...base,
      rateId: 'r1',
      promoPercent: 10,
      breakfast: [{ option_id: 'b1', quantity: 1 }],
    });
    expect(q.discount).toBe(17000);
    expect(q.total).toBe(170000 - 17000 + 8000);
  });

  it('prices no breakfast unless the hotel sells it', () => {
    const q = hotelQuote({
      ...base,
      hotel: { ...HOTEL, breakfast_offered: 'included' },
      rateId: 'r1',
      breakfast: [{ option_id: 'b1', quantity: 2 }],
    });
    expect(q.breakfastTotal).toBe(0);
  });
});

describe('minRoomPrice', () => {
  // hotels_with_pricing.min_room_price: the lowest nightly price over rooms that can be booked.
  const types = [
    { id: 'a', hotel_id: 'h', base_price: 85000 },
    { id: 'b', hotel_id: 'h', base_price: 70000 },
    { id: 'c', hotel_id: 'other', base_price: 10000 },
  ];
  const rates = [
    { room_type_id: 'a', price_per_night: 85000 },
    { room_type_id: 'a', price_per_night: 97000 },
    { room_type_id: 'b', price_per_night: 70000 },
  ];

  it('skips sold-out room types and other hotels', () => {
    expect(minRoomPrice('h', types, rates, { a: 4, b: 0, c: 9 })).toBe(85000);
    expect(minRoomPrice('h', types, rates, { a: 4, b: 2 })).toBe(70000);
  });

  it('is null when nothing can be booked', () => {
    expect(minRoomPrice('h', types, rates, {})).toBeNull();
    expect(minRoomPrice('none', types, rates, { a: 1 })).toBeNull();
  });
});
