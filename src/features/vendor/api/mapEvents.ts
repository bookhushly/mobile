import type { VendorEvent } from '@/features/vendor/domain/listings';
import type { Vehicle } from '@/features/vendor/domain/requests';
import type { PhotoKey } from '@/features/vendor/domain/today';
import type { ServedKind } from '@/features/vendor/domain/vendorProfile';
import type { ApiEvent, ApiVehicle } from '@/features/vendor/schemas/vendorApi';

// Web #252: `GET /api/vendor/events` and `GET /api/vendor/fleet` as the app's types.

const DATE = /^\d{4}-\d{2}-\d{2}$/;
const TIME = /^(\d{2}):(\d{2})(?::(\d{2}))?$/;

/**
 * When it starts. The route's `starts_at` is `listings.event_time`, a timestamptz (a full instant);
 * without it, only the day (`event_date`) is known. A bare time of day is accepted too.
 */
function start(date: string | null | undefined, time: string | null | undefined) {
  const instant = time?.trim() ?? '';
  if (instant.includes('T') && Number.isFinite(Date.parse(instant)))
    return { startsAt: instant, timeKnown: true };
  const day = date?.slice(0, 10);
  if (day === undefined || !DATE.test(day)) return { startsAt: null, timeKnown: false };
  const t = TIME.exec(instant);
  if (t === null) return { startsAt: `${day}T00:00:00+01:00`, timeKnown: false };
  return {
    startsAt: `${day}T${t[1] ?? '00'}:${t[2] ?? '00'}:${t[3] ?? '00'}+01:00`,
    timeKnown: true,
  };
}

const statusOf = (s: string | null | undefined): VendorEvent['status'] =>
  s === 'live' || s === 'draft' || s === 'inactive' || s === 'ended' ? s : null;

const limit = (n: number) => (n > 0 ? n : null);

export function eventFrom(e: ApiEvent): VendorEvent {
  return {
    id: e.id,
    title: e.title?.trim() || 'Untitled event',
    ...start(e.event_date, e.starts_at),
    venue: null,
    status: statusOf(e.status),
    endsOn:
      e.event_end_date !== null &&
      e.event_end_date !== undefined &&
      DATE.test(e.event_end_date.slice(0, 10))
        ? e.event_end_date.slice(0, 10)
        : null,
    capacity: limit(e.capacity),
    sold: e.tickets_sold,
    tickets: e.ticket_types.map((t) => ({
      name: t.name?.trim() || 'Tickets',
      sold: t.sold,
      capacity: limit(t.capacity),
    })),
    soldThisWeek: e.week_sales.tickets,
    salesThisWeek: e.week_sales.amount,
  };
}

const PHOTO_BY_TYPE: Record<string, PhotoKey> = {
  suv: 'suv',
  sedan: 'sedan',
  saloon: 'sedan',
  car: 'sedan',
  bus: 'bus',
  van: 'van',
  minivan: 'van',
  truck: 'truck',
  lorry: 'truck',
  motorcycle: 'motorcycle',
  bike: 'motorcycle',
};

/** A vehicle a quote can name; null when it's switched off. */
export function vehicleFrom(v: ApiVehicle, kind: ServedKind): Vehicle | null {
  if (v.active === false) return null;
  const made = [v.make, v.model].filter((x): x is string => Boolean(x?.trim())).join(' ');
  const name = v.name?.trim() || made || 'Vehicle';
  const seats = typeof v.seats === 'number' && v.seats > 0 ? `${String(v.seats)} seats` : null;
  const detail = [v.plate_number?.trim() || null, seats].filter((x) => x !== null).join(' · ');
  const photo =
    PHOTO_BY_TYPE[v.type?.trim().toLowerCase() ?? ''] ?? (kind === 'logistics' ? 'van' : 'sedan');
  return { id: v.id, name, detail, photo };
}
