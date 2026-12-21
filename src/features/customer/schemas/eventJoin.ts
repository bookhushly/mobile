import { z } from 'zod';

import { joinUrlOf } from '@/features/customer/domain/joinLink';

// GET /api/bookings/event/{id} (web PR 272): only the join link is kept out of the body. The rest
// (the booking row with its contact fields, the vendor's phone) is never parsed or cached.
const listing = z
  .object({ stream_url: z.unknown().optional(), category_data: z.unknown().optional() })
  .nullable()
  .catch(null);

export const eventJoinBody = z
  .object({ booking: z.object({ listing: listing.optional() }) })
  .transform((b) => joinUrlOf(b.booking.listing ?? null));
