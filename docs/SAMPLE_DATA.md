# Sample-data mode (dev only)

The whole app runs against a fake backend held in memory, so every screen and state can be seen
without touching production (which has no listings yet) or creating real accounts.

## Turn it on

```bash
EXPO_PUBLIC_SAMPLE_DATA=1 npx expo start --dev-client --clear
```

`--clear` matters the first time: Expo inlines `EXPO_PUBLIC_*` values when it bundles. Leave the
variable off to use the real backend again (sign out first: a sample session means nothing there).

`src/shared/dev/sample/boot.ts` installs it before anything fetches. It only runs when `__DEV__`
is true, so release builds never include it.

## What it answers

`fetch` is replaced. Calls to the Supabase URL (auth and database) and to the API base URL are
answered from `src/shared/dev/sample/`; anything else (photos, Sentry) goes to the network. An
endpoint with no sample answer logs `[sample] no sample answer for …` and returns 404, so a gap
shows up as the app's own not-found state.

## Accounts

| Email | What it shows |
|---|---|
| `customer@sample.test` | Everything: bookings in every state, tickets, saved places, notifications |
| `new@sample.test` | A brand-new customer: every empty state |
| an account with a very long name and email (see `data/people.ts`) | Overflow and wrapping |

Any password signs in. The password `wrong-password` shows the sign-in error. Codes (new account,
password reset, guest-booking claim) are `123456`; any other code fails. Promo code `SAVE10` takes
10 % off.

## States covered

Listings are complete ones only (owner, 2026-11-15: a clean home page). Bare, broken-photo and
very-long-text listings live in the unit tests' fixtures, not here.

- Events (`data/events.ts`): on sale with several tiers, free, sold out, low stock, early bird,
  tonight, multi-day, another city (Abuja), and a past one.
- Hotels (`data/stays.ts`): one rated with many reviews and long text (with a sold-out cheaper room
  type), one with no reviews yet, and one in Abuja. "From" is the lowest bookable room
  (`hotels_with_pricing.min_room_price`, worked out from room types with rooms free).
- Apartments: weekly and monthly prices, date rules, a minimum stay and a caution deposit. Bookings
  are priced as the web prices them (`src/shared/dev/sample/pricing.ts`).
- Bookings (`data/people.ts`): events tonight, upcoming, used, free, pending payment, cancelled,
  refunded and past; hotel stays today, upcoming, staying now, checked out, long name, pending,
  cancelled and refunded; apartment stays upcoming, pending, 30 nights, completed, cancelled and
  no-show.
- Notifications (read and unread, long, with a link) and saved listings (including one whose
  listing is gone).

## Not answered yet

Sample mode has no answer for these, so they show their not-found or error state (checked
2026-12-22): car-rental, logistics and security requests (`/api/{car-rental|logistics|security}/requests`),
ticket sharing (`/api/tickets/shares`), Nora chat, and trips. Every sample account is a customer,
so the gate, receptionist and vendor modes can't be seen in sample mode.

Writes (saves, bookings, payments, read marks, profile edits) last until the app reloads. A payment
opens example.com in the browser; close it and the booking shows as paid.
