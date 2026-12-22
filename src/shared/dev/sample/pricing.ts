// How the real server prices a stay, for the sample backend. Written from the web code, not from the
// app's own estimate, so sample mode shows where the app and the server disagree:
// - apartments: lib/bookings/apartment-create.js → lib/apartments/pricing-core.js computeTotals
//   (date rules, else monthly/weekly bundles, else nightly; promo after that; priced airport code
//   only; plus the caution deposit);
// - hotels: lib/bookings/hotel-booking.js computeAuthoritativeHotelTotal (rate of this room type,
//   else base price; promo on the room; airport price, else the flat fee; paid breakfast per stay).
// Not modelled, because no sample listing has them: automatic discounts, hotel pricing rules,
// weekend markup and VAT.

type Row = Record<string, unknown>;
type Airport = { code: string | null; type: string | null };

const num = (v: unknown) => (typeof v === 'number' ? v : Number(v ?? 0)) || 0;
const priceOf = (prices: unknown, code: string | null): number =>
  code !== null && typeof prices === 'object' && prices !== null
    ? num(Reflect.get(prices, code))
    : 0;
const twiceIfBoth = (fee: number, a: Airport) => (a.type === 'both' ? fee * 2 : fee);
const percentOf = (amount: number, pct: number) => Math.round((amount * pct) / 100);

function addDays(iso: string, days: number): string {
  const [y = 0, m = 1, d = 1] = iso.slice(0, 10).split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d + days)).toISOString().slice(0, 10);
}

function stayPrice(apartment: Row, rules: readonly Row[], checkIn: string, nights: number): number {
  const nightly = num(apartment.price_per_night);
  if (rules.length > 0) {
    let total = 0;
    for (let i = 0; i < nights; i++) {
      const night = addDays(checkIn, i);
      const rule = rules.find((r) => String(r.start_date) <= night && String(r.end_date) >= night);
      total += rule === undefined ? nightly : num(rule.price_per_night);
    }
    return total;
  }
  const month = num(apartment.price_per_month);
  const week = num(apartment.price_per_week);
  if (month > 0 && nights >= 30) return Math.floor(nights / 30) * month + (nights % 30) * nightly;
  if (week > 0 && nights >= 7) return Math.floor(nights / 7) * week + (nights % 7) * nightly;
  return nights * nightly;
}

export function apartmentQuote(q: {
  apartment: Row;
  rules: readonly Row[];
  checkIn: string;
  nights: number;
  promoPercent?: number;
  airport?: Airport;
}): { subtotal: number; discount: number; airportFee: number; deposit: number; total: number } {
  const subtotal = stayPrice(q.apartment, q.rules, q.checkIn, q.nights);
  const discount = q.promoPercent === undefined ? 0 : percentOf(subtotal, q.promoPercent);
  const airportFee =
    q.airport !== undefined && q.apartment.airport_transfer_enabled === true
      ? twiceIfBoth(priceOf(q.apartment.airport_prices, q.airport.code), q.airport)
      : 0;
  const deposit = num(q.apartment.caution_deposit);
  return {
    subtotal,
    discount,
    airportFee,
    deposit,
    total: subtotal - discount + airportFee + deposit,
  };
}

export function hotelQuote(q: {
  hotel: Row;
  roomType: Row;
  rates: readonly Row[];
  breakfastOptions: readonly Row[];
  nights: number;
  rateId: string | null;
  promoPercent?: number;
  breakfast?: readonly Row[];
  airport?: Airport;
}): {
  roomTotal: number;
  breakfastTotal: number;
  airportFee: number;
  discount: number;
  total: number;
} {
  const rate = q.rates.find((r) => r.id === q.rateId && r.room_type_id === q.roomType.id);
  const night = rate !== undefined ? num(rate.price_per_night) : num(q.roomType.base_price);
  const room = night * q.nights;
  const discount = q.promoPercent === undefined ? 0 : percentOf(room, q.promoPercent);
  let airportFee = 0;
  if (q.airport !== undefined && q.hotel.airport_transfer_enabled === true) {
    const priced = priceOf(q.hotel.airport_prices, q.airport.code);
    airportFee = twiceIfBoth(priced > 0 ? priced : num(q.hotel.airport_transfer_fee), q.airport);
  }
  let breakfastTotal = 0;
  if (q.hotel.breakfast_offered === 'paid')
    for (const line of q.breakfast ?? []) {
      const option = q.breakfastOptions.find(
        (o) => o.id === line.option_id && o.is_available === true,
      );
      if (option !== undefined) breakfastTotal += num(option.price_per_person) * num(line.quantity);
    }
  return {
    roomTotal: room - discount,
    breakfastTotal,
    airportFee,
    discount,
    total: room - discount + airportFee + breakfastTotal,
  };
}

/**
 * hotels_with_pricing.min_room_price: the lowest nightly price over the hotel's bookable rooms.
 * The sample has no hotel_rooms, so a room type with free rooms stands for its rooms at its rates.
 */
export function minRoomPrice(
  hotelId: unknown,
  roomTypes: readonly Row[],
  rates: readonly Row[],
  freeRooms: Readonly<Record<string, number>>,
): number | null {
  const prices = roomTypes
    .filter((t) => t.hotel_id === hotelId && (freeRooms[String(t.id)] ?? 0) > 0)
    .flatMap((t) => {
      const own = rates.filter((r) => r.room_type_id === t.id).map((r) => num(r.price_per_night));
      return own.length > 0 ? own : [num(t.base_price)];
    })
    .filter((p) => p > 0);
  return prices.length > 0 ? Math.min(...prices) : null;
}
