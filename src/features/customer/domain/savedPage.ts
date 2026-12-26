import type { SavedItem } from '@/features/customer/api/savedDb';
import {
  apartmentPriceLabel,
  eventPriceLabel,
  eventStock,
  hotelPriceLabel,
  type EventStock,
} from '@/features/customer/domain/discover';
import {
  eventWhenLabel,
  firstHttpsImage,
  type CardPrice,
} from '@/features/customer/domain/listingCard';
import type { MyBooking } from '@/features/customer/domain/myBookings';
import type {
  SavedApartmentFacts,
  SavedEventFacts,
  SavedHotelFacts,
} from '@/features/customer/schemas/savedFacts';
import {
  daysBetween,
  isIsoDate,
  lagosToday,
  MONTHS_LONG,
  type IsoDate,
} from '@/shared/lib/lagosDay';

// The Saved tab (owner, 2026-12-25, D): built around the person. What they saved that comes up
// next leads, then saved events that fall during a stay they booked, then the rest. A saved row
// keeps only a title, a photo and a place, so dates and prices are read fresh (`SavedFacts`).
// Pure: the clock is passed in.

/** One table's read: which ids were asked for, and the rows that came back. */
export type FactsRead<T> = { asked: ReadonlySet<string>; rows: ReadonlyMap<string, T> };
/** undefined: not read (loading, offline, failed). Never the same as "no longer listed". */
export type SavedFacts = {
  event: FactsRead<SavedEventFacts> | undefined;
  hotel: FactsRead<SavedHotelFacts> | undefined;
  apartment: FactsRead<SavedApartmentFacts> | undefined;
};

export type SavedCard = {
  item: SavedItem;
  title: string;
  image: string | null;
  /** `gone`: asked for and not listed now (paused or closed). `ended`: an event that is over. */
  state: 'live' | 'unknown' | 'gone' | 'ended';
  /** Events: "Tue 26 Jan · 9:00 am · Landmark Centre". Stays: "Yaba · saved in October". */
  line: string;
  /** Said instead of a price: "Sold out", "You have tickets". */
  note: string | null;
  price: CardPrice;
};

export type SavedLead = SavedCard & {
  heading: string;
  sub: string;
  /** Two facts side by side: a small label, the fact large, a line under it. */
  left: { label: string; value: string; line: string | null } | null;
  /** The price is worded on screen; `right.line` is the venue under it. */
  right: { label: string; line: string | null } | null;
  /** Whether they booked it couldn't be read: the button must not offer to buy it again. */
  unsure: boolean;
};

export type SavedStay = {
  key: string;
  /** "Lagos": what the section is named after. */
  place: string;
  /** "You’re at The Lagoon House, 23 to 30 January" */
  line: string;
  events: (SavedCard & { tag: string })[];
};

export type SavedPage = {
  lead: SavedLead | null;
  during: SavedStay[];
  events: SavedCard[];
  stays: SavedCard[];
};

type Input = {
  items: readonly SavedItem[];
  facts: SavedFacts;
  /** Bookings from today on; null when they couldn't be read (never the same as none). */
  bookings: readonly MyBooking[] | null;
  /** Dates, prices and bookings have all answered or failed. Until then nothing leads. */
  settled: boolean;
  name: string | null;
  today: IsoDate;
  nowMs: number;
};

/** ListingNotFound's words: the vendor may only have paused it. */
const NOT_NOW = 'This listing isn’t available right now';
/** An evening event runs past midnight: it is still on until this hour of the next morning. */
const LATE_MS = 6 * 60 * 60 * 1000;
const LIVE = new Set(['Confirmed', 'Processing', 'Checked in']);
const SELLING: Partial<Record<EventStock, string>> = {
  onSale: 'Tickets still available.',
  fewLeft: 'Only a few tickets left.',
  almostSoldOut: 'Almost sold out.',
};
const NOTES: Partial<Record<EventStock, string>> = {
  soldOut: 'Sold out',
  notOnSale: 'Not on sale',
  started: 'Started',
};

const clean = (s: string | null | undefined) => {
  const t = s?.trim() ?? '';
  return t === '' ? null : t;
};
const joined = (parts: readonly (string | null)[]) =>
  parts.filter((p): p is string => p !== null).join(' · ');
const keyOf = (kind: string, id: string) => `${kind}:${id}`;

/** The first word of a saved name; an email or nothing isn't a name to greet with. */
function firstName(name: string | null): string | null {
  const first = clean(name)?.split(/\s+/)[0] ?? null;
  return first === null || first.includes('@') ? null : first;
}

/** "today", "3 days ago", "last week", "3 weeks ago", "in October", "in October 2025". */
export function savedAgo(createdAt: string, today: IsoDate): string | null {
  const ms = Date.parse(createdAt);
  if (!Number.isFinite(ms)) return null;
  const day = lagosToday(ms);
  const days = daysBetween(day, today);
  if (days <= 0) return 'today';
  if (days === 1) return 'yesterday';
  if (days < 7) return `${String(days)} days ago`;
  if (days < 14) return 'last week';
  if (days < 35) return `${String(Math.floor(days / 7))} weeks ago`;
  const month = MONTHS_LONG[Number(day.slice(5, 7)) - 1] ?? '';
  const year = day.slice(0, 4);
  return year === today.slice(0, 4) ? `in ${month}` : `in ${month} ${year}`;
}

/** "23 to 30 January", "30 January to 2 February". */
export function longRange(from: IsoDate, to: IsoDate): string {
  const day = (d: IsoDate) => String(Number(d.slice(8, 10)));
  const month = (d: IsoDate) => MONTHS_LONG[Number(d.slice(5, 7)) - 1] ?? '';
  return from.slice(0, 7) === to.slice(0, 7)
    ? `${day(from)} to ${day(to)} ${month(to)}`
    : `${day(from)} ${month(from)} to ${day(to)} ${month(to)}`;
}

const dayOf = (s: string | null): IsoDate | null => {
  const d = s?.slice(0, 10) ?? '';
  return isIsoDate(d) ? d : null;
};

type Row = SavedCard & { day: IsoDate | null; start: string; stock: EventStock | null };

function eventRow(item: SavedItem, p: Input, booked: ReadonlySet<string>): Row {
  const read = p.facts.event;
  const f = read?.rows.get(item.listingId);
  const title = clean(f?.title) ?? clean(item.title) ?? 'Saved event';
  const ago = savedAgo(item.createdAt, p.today);
  const base = {
    item,
    title,
    image: firstHttpsImage(f?.media_urls ?? null) ?? firstHttpsImage([item.image ?? '']),
    note: null,
    price: null,
    day: null,
    start: '',
    stock: null,
  };
  if (f === undefined) {
    if (read?.asked.has(item.listingId) === true) return { ...base, state: 'gone', line: NOT_NOW };
    return {
      ...base,
      state: 'unknown',
      line: joined([clean(item.location), ago === null ? null : `saved ${ago}`]),
    };
  }
  const day = dayOf(f.event_date);
  const last = dayOf(f.event_end_date) ?? day;
  if (last !== null && daysBetween(last, lagosToday(p.nowMs - LATE_MS)) > 0)
    return { ...base, state: 'ended', line: 'This event has ended', day };
  const stock = eventStock(f, p.nowMs);
  return {
    ...base,
    state: 'live',
    line: joined([eventWhenLabel(f.event_date, f.event_time), clean(f.location)]),
    note: booked.has(keyOf('event', item.listingId)) ? 'You have tickets' : (NOTES[stock] ?? null),
    price: eventPriceLabel(f, p.nowMs),
    day,
    start: `${day ?? ''}${f.event_time ?? ''}`,
    stock,
  };
}

function stayCard(item: SavedItem, p: Input, booked: ReadonlySet<string>): SavedCard {
  const ago = savedAgo(item.createdAt, p.today);
  const hotel = item.kind === 'hotel' ? p.facts.hotel?.rows.get(item.listingId) : undefined;
  const flat = item.kind === 'apartment' ? p.facts.apartment?.rows.get(item.listingId) : undefined;
  const asked = (item.kind === 'hotel' ? p.facts.hotel : p.facts.apartment)?.asked;
  const f = hotel ?? flat;
  const base = {
    item,
    title: clean(f?.name) ?? clean(item.title) ?? 'Saved place',
    image: firstHttpsImage(f?.image_urls ?? null) ?? firstHttpsImage([item.image ?? '']),
    note: null,
    price: null,
  };
  if (f === undefined && asked?.has(item.listingId) === true)
    return { ...base, state: 'gone', line: NOT_NOW };
  const place = clean(flat?.area) ?? clean(f?.city) ?? clean(item.location);
  return {
    ...base,
    state: f === undefined ? 'unknown' : 'live',
    line: joined([place, ago === null ? null : `saved ${ago}`]),
    note: booked.has(keyOf(item.kind, item.listingId)) ? 'You’ve booked this' : null,
    price:
      hotel !== undefined
        ? hotelPriceLabel(hotel.min_room_price)
        : flat !== undefined
          ? apartmentPriceLabel(flat, [])
          : null,
  };
}

/** What a booking's place line names, wider last: "Ikeja, Lagos" → ["Ikeja", "Lagos"]. */
function placesOf(b: MyBooking): string[] {
  return (b.place ?? '')
    .split(',')
    .map((s) => s.trim())
    .filter((s) => s !== '')
    .map((s) => (s === 'FCT' ? 'Abuja' : s));
}
/** People say "in Lagos", not "in Ikeja"; elsewhere the city, not the state. */
function placeName(b: MyBooking, places: readonly string[]): string | null {
  for (const big of ['Lagos', 'Abuja']) if (places.includes(big)) return big;
  return (b.kind === 'hotel' ? places[0] : places[places.length - 1]) ?? null;
}
const escaped = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const STREET = '(?!\\s+(?:street|st|road|rd|crescent|close|avenue|ave|way|drive|lane)\\b)';
/**
 * An event has no city of its own, only a location in words, so it is in a place when the words
 * name it (the web's rule for events), and "Lagos Street" is not Lagos. When they don't, the event
 * is listed with the others and nothing is claimed.
 */
export function namesPlace(location: string | null, place: string): boolean {
  return location !== null && new RegExp(`\\b${escaped(place)}\\b${STREET}`, 'i').test(location);
}

function tagFor(b: MyBooking, day: IsoDate): string {
  if (day === b.end) return 'The day you leave';
  return `Night ${String(daysBetween(b.start, day) + 1)} of your stay`;
}

function eventHeading(who: string | null, title: string, days: number): string {
  if (days <= 0) return who === null ? `${title} is today` : `${who}, ${title} is today`;
  if (days === 1) return who === null ? `${title} is tomorrow` : `${who}, ${title} is tomorrow`;
  const n = String(days);
  return who === null ? `${title} is in ${n} days` : `${who}, ${title} is in ${n} days`;
}

function leadOf(card: SavedCard, row: Row | null, p: Input, unsure: boolean): SavedLead {
  const who = firstName(p.name);
  const ago = savedAgo(card.item.createdAt, p.today);
  const saved = ago === null ? null : `You saved it ${ago}.`;
  const words = (s: (string | null)[]) => s.filter((x) => x !== null).join(' ');
  if (row !== null && row.day !== null) {
    const f = p.facts.event?.rows.get(card.item.listingId);
    const [date, time] = (eventWhenLabel(f?.event_date ?? null, f?.event_time ?? null) ?? '').split(
      ' · ',
    );
    return {
      ...card,
      heading: eventHeading(who, card.title, daysBetween(p.today, row.day)),
      sub: words([saved, row.stock === null ? null : (SELLING[row.stock] ?? null)]),
      left: { label: 'When', value: date ?? '', line: time ?? null },
      right: { label: 'Tickets', line: clean(f?.location) },
      unsure,
    };
  }
  return {
    ...card,
    heading:
      who === null
        ? `Still thinking about ${card.title}?`
        : `${who}, still thinking about ${card.title}?`,
    sub: words([saved]),
    left: null,
    right: null,
    unsure,
  };
}

const strip = ({ day: _d, start: _s, stock: _k, ...card }: Row): SavedCard => card;
/** What can still be opened first, then what is over or gone. */
const over = (c: SavedCard) => (c.state === 'gone' ? 2 : c.state === 'ended' ? 1 : 0);

export function savedPage(p: Input): SavedPage {
  const live = (p.bookings ?? []).filter((b) => b.paid && b.when !== 'past' && LIVE.has(b.status));
  const booked = new Set(
    live.flatMap((b) => (b.listingId == null ? [] : [keyOf(b.kind, b.listingId)])),
  );
  // The offline copy has no listing id, so a booking there can't be matched to what was saved.
  const unsure = (event: boolean) =>
    p.bookings === null || live.some((b) => (b.kind === 'event') === event && b.listingId == null);
  const rows = p.items
    .filter((i) => i.kind === 'event')
    .map((i) => eventRow(i, p, booked))
    // Dated ones by date; the rest keep their order (newest saved first) after them.
    .sort(
      (a, b) =>
        over(a) - over(b) ||
        Number(a.start === '') - Number(b.start === '') ||
        (a.start < b.start ? -1 : a.start > b.start ? 1 : 0),
    );
  const stays = p.items
    .filter((i) => i.kind !== 'event')
    .map((i) => stayCard(i, p, booked))
    .sort((a, b) => over(a) - over(b));

  // Only something they can still get leads: not sold out, not started, not already booked.
  const next = rows.find(
    (r) =>
      p.settled &&
      r.day !== null &&
      r.note === null &&
      r.stock !== null &&
      SELLING[r.stock] !== undefined,
  );
  // "Still thinking about it?" is only for a place they surely haven't booked.
  const stay =
    p.settled && next === undefined && !unsure(false)
      ? stays.find((s) => over(s) === 0 && s.note === null)
      : undefined;
  const lead =
    next !== undefined
      ? leadOf(strip(next), next, p, unsure(true))
      : stay !== undefined
        ? leadOf(stay, null, p, false)
        : null;

  let left = rows.filter((r) => r !== next);
  const during = live
    .filter((b) => b.kind !== 'event')
    .flatMap((b): SavedStay[] => {
      const place = placeName(b, placesOf(b));
      if (place === null || !p.settled) return [];
      const events = left.flatMap((r) => {
        const { day } = r;
        if (r.state !== 'live' || day === null || day < b.start || day > b.end) return [];
        const where = p.facts.event?.rows.get(r.item.listingId)?.location ?? null;
        return namesPlace(where, place) ? [{ row: r, tag: tagFor(b, day) }] : [];
      });
      if (events.length === 0) return [];
      left = left.filter((r) => !events.some((e) => e.row === r));
      const dates = longRange(b.start, b.end);
      return [
        {
          key: keyOf(b.kind, b.id),
          place,
          line: b.title === null ? `You’re there ${dates}` : `You’re at ${b.title}, ${dates}`,
          events: events.map((e) => ({ ...strip(e.row), tag: e.tag })),
        },
      ];
    });
  return { lead, during, events: left.map(strip), stays: stays.filter((s) => s !== stay) };
}
