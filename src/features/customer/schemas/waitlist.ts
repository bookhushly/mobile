import { z } from 'zod';

// Waitlist and follow routes (BACKEND_STATUS §7, read 2026-12-21). Only the fields the app uses.

/** GET /api/events/{id}/waitlist → `{onWaitlist, id}`: whether I'm on it. */
export const waitlistStatusBody = z
  .object({ onWaitlist: z.boolean() })
  .transform((b) => b.onWaitlist);

/** POST and DELETE /api/events/{id}/waitlist → `{success: true}`. */
export const waitlistDoneBody = z
  .object({ success: z.literal(true) })
  .transform(() => true as const);

/** POST /api/organizers/{vendorId}/follow → `{following}`: the state now. */
export const followBody = z.object({ following: z.boolean() }).transform((b) => b.following);

/** An `organizer_follows` row of mine (RLS), or none. */
export const followRow = z.object({ id: z.string() }).nullable();
