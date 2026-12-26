import { z } from 'zod';

import { read, type DbRow } from '@/features/customer/api/customerDb';
import type { FactsRead } from '@/features/customer/domain/savedPage';
import {
  SAVED_APARTMENT_COLUMNS,
  SAVED_EVENT_COLUMNS,
  SAVED_HOTEL_COLUMNS,
  savedApartmentFacts,
  savedEventFacts,
  savedHotelFacts,
  type SavedApartmentFacts,
  type SavedEventFacts,
  type SavedHotelFacts,
} from '@/features/customer/schemas/savedFacts';
import type { ApiError } from '@/shared/lib/errors';
import { ok, type Result } from '@/shared/lib/result';
import { supabase } from '@/shared/supabase/client';

export type FactsQuery = PromiseLike<DbRow> & { eq(column: string, value: string): FactsQuery };
export type FactsClient = {
  from(table: string): {
    select(columns: string): { in(column: 'id', ids: readonly string[]): FactsQuery };
  };
};
export type SavedFactsDb = {
  events(ids: readonly string[]): Promise<Result<FactsRead<SavedEventFacts>, ApiError>>;
  hotels(ids: readonly string[]): Promise<Result<FactsRead<SavedHotelFacts>, ApiError>>;
  apartments(ids: readonly string[]): Promise<Result<FactsRead<SavedApartmentFacts>, ApiError>>;
};

/** Ids travel in the URL: 100 uuids is about 4 KB, and someone can save 500 listings. */
const CHUNK = 100;
const rowId = z.object({ id: z.string() });

// Every chunk must answer: a listing missing from a failed read would look like one that closed.
async function readAll<T extends { id: string }>(
  ids: readonly string[],
  row: z.ZodType<T>,
  query: (ids: readonly string[]) => PromiseLike<DbRow>,
): Promise<Result<FactsRead<T>, ApiError>> {
  const chunks: (readonly string[])[] = [];
  for (let i = 0; i < ids.length; i += CHUNK) chunks.push(ids.slice(i, i + CHUNK));
  const results = await Promise.all(chunks.map((c) => read(query(c), z.array(z.unknown()))));
  const asked = new Set(ids);
  const rows = new Map<string, T>();
  for (const r of results) {
    if (!r.ok) return r;
    for (const raw of r.value) {
      const p = row.safeParse(raw);
      if (p.success) rows.set(p.data.id, p.data);
      else {
        // It is listed, but unreadable here: unknown, never "gone".
        const id = rowId.safeParse(raw);
        if (id.success) asked.delete(id.data.id);
      }
    }
  }
  return ok({ asked, rows });
}

// Same tables and filters as the detail pages (listingDetailDb): what they can't open isn't
// offered here either. Reads only, under RLS; ids go through `.in`, never into a filter string.
export function createSavedFactsDb(client: FactsClient): SavedFactsDb {
  return {
    events: (ids) =>
      readAll(ids, savedEventFacts, (c) =>
        client
          .from('listings')
          .select(SAVED_EVENT_COLUMNS)
          .in('id', c)
          .eq('category', 'events')
          .eq('visibility', 'public'),
      ),
    hotels: (ids) =>
      readAll(ids, savedHotelFacts, (c) =>
        client.from('hotels_with_pricing').select(SAVED_HOTEL_COLUMNS).in('id', c),
      ),
    apartments: (ids) =>
      readAll(ids, savedApartmentFacts, (c) =>
        client
          .from('serviced_apartments')
          .select(SAVED_APARTMENT_COLUMNS)
          .in('id', c)
          .eq('status', 'active'),
      ),
  };
}

const live: FactsClient = {
  from: (table) => ({
    select: (columns) => {
      const q = supabase.from(table).select<string, unknown>(columns);
      return { in: (column, ids) => q.in(column, ids) };
    },
  }),
};
export const savedFactsDb: SavedFactsDb = createSavedFactsDb(live);
