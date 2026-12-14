# Ticket sharing — web backend implementation plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Let the holder of an event ticket send that one ticket to another customer account. The friend accepts or declines, and when they accept, the ticket's printed code is reissued.

**Architecture:**
- **Database functions:** a migration adds a holder, a printed-code version and a "holder changed" time to each ticket, plus an `event_ticket_shares` table. Every state change goes through `SECURITY DEFINER` SQL functions, so sending, accepting, declining and cancelling are each atomic.
- **Routes:** thin Next.js routes call those functions and map each `{ok:false, code}` to an HTTP status.
- **Existing code:** the scan path, roster, live-code routes, `/api/bookings/mine`, printed codes and booking actions are changed to follow the new holder and version rules.

**Tech stack:** Next.js route handlers (JS), Supabase Postgres (plpgsql), Upstash rate limits, `node --test`, and psql test scripts in `supabase/tests/`.

**Spec:** `bookhushly/mobile/docs/superpowers/specs/2026-12-10-ticket-sharing-design.md` (approved 2026-12-10). This plan runs in the **web repo**. All paths below are relative to `web/`.

## Global constraints

- **Cutoff.** The sharing cutoff is the event's start minus 2 hours, computed once in a SQL helper `ticket_sharing_cutoff(listing_id) returns timestamptz`. The start is `event_date` at `event_time` in `Africa/Lagos` when `event_time` is set, and `event_date` otherwise (check the column types first: `event_time` is `time` in one migration and `timestamptz` in the prod baseline). The mobile app computes the same start to hide Send; using `event_date` alone would close sharing at 22:00 the evening before for a date-only column. Sending, accepting and declining are refused after it with `sharing_closed`. A pending share past the cutoff counts as `expired`: the status is worked out when read, and stored lazily on the next write. **No cron job.**
- **Recipient.** The recipient must have `users.role = 'customer'`, no row in any of `hotel_staff`, `event_scanners`, `vendor_scanners` or `vendors` (the same rule as `lib/bookings/claim.js` `claimEligibility`), and `auth.users.email_confirmed_at is not null`. Every ineligible case returns the same **404 `no_account`** as a missing account. The recipient can't be the sender (400 `self`).
- **Sender.** The sender is the original buyer only: `event_tickets.holder_id is null and event_bookings.customer_id = caller`. A ticket someone received can't be sent on (403 `forbidden`).
- **Eligible ticket.** The booking must be `status = 'confirmed'` and `payment_status = 'completed'`, the ticket's `checked_in_at` must be null, and it must be before the cutoff.
- **Limits.**
  - The `ticket-share` account limit is `[50, "24 h"]`. It fails closed and is checked **before** the recipient lookup, so every attempt counts.
  - The new paths use the `user` tier.
  - At most **5** pending shares from one sender to one recipient (409 `too_many_pending`).
  - One pending share per ticket (409 `pending_exists`).
- **Printed codes (secret key, owner's choice after the security review; a `?v=N` version was forgeable by the buyer, who knows the ticket id).**
  - A ticket never reissued has no print key; its URL stays exactly `${origin}/t/${ticketId}`.
  - Each accept writes a new key, `encode(gen_random_bytes(16), 'hex')` (32 lowercase hex), into `event_ticket_print_keys`, and the URL becomes `${origin}/t/${ticketId}?k=${key}`.
  - The key is server-only: its table has RLS on and no policies, it is never a column on `event_tickets` (the buyer can read those rows), and it never appears in the roster, logs, notifications, or any response except to the current holder.
  - When a ticket has a key, a printed scan is admitted only if the scanned key **equals** it; a missing or different key is refused with **409 `reissued`**. When it has no key, the bare URL works as today.
  - `print_version` (starts at 1, +1 per accept) is an internal counter for ordering roster updates. It is never read from a scan.
  - Live codes (BH1/BH2) skip the key check.
- **Feature switch.** The env var `TICKET_SHARING_ENABLED` must be `"true"` or the share routes return 404 `not_found`. Read-side changes ship regardless; they're inert while no share exists.
- **Rollout order:**
  1. Deploy with the switch off.
  2. Ship the mobile gate update (mobile plan, tasks 1–2) and wait for adoption.
  3. Turn the switch on.

  Gate apps older than the update send no key, so they would refuse a friend's reissued printed code as `reissued`. That is the safe direction, but it's why the switch waits for the update.
- **Response contract.** Every response uses `json`/`jsonError` from `@/lib/auth/http` with `NO_STORE` headers. Each error carries a literal `code`, which the static contract test enforces.
- **Migrations.** Use `create or replace` and `add column if not exists`. Revoke execute from `public, anon, authenticated` and grant to `service_role`. Record the migration in `docs/STAGING.md` as "NOT applied anywhere" until the owner applies it.

## Review focus

1. **The buyer's old PDF, or a URL they edited, scanned after the accept.** Old gate apps send no key; the buyer can type any `k`. The scan route and batch mode `offline` must refuse anything but the exact key; lookup and override admissions must not be refused. Test: task 2, `admit_refuses_missing_key_after_reissue`, `admit_refuses_wrong_key` and `batch_lookup_after_reissue_admits`.
2. **An accept racing a scan of the sender's live code.** If the ticket is admitted first, the accept must fail with `already_used`, and no holder may be set on an admitted ticket. Test: task 1, `accept_after_admit_refused`.
3. **Accept, decline or cancel exactly at the cutoff, and a pending row read after the cutoff.** The read must report `expired`, and the write must return `sharing_closed`, never `ok`. Test: task 1, `accept_at_cutoff_closed`, and task 5, `shares GET marks past-cutoff pending as expired`.
4. **A recipient email with different case or surrounding spaces, or the sender's own email.** The email must be normalised before lookup, and `self` checked after normalising. Test: task 4, `share POST normalises email and refuses self`.
5. **The per-booking codes route called by a friend who holds one ticket of a five-ticket booking.** They must get only their own ticket's code; the buyer must not get the code of a ticket they gave away. Test: task 5, `codes route returns only held tickets`.

---

### Task 1: Schema and share functions

**Files:**
- Create: `supabase/migrations/20261210120000_ticket_sharing.sql`
- Create: `supabase/tests/ticket_sharing.sql`
- Modify: `docs/STAGING.md` (log table, about lines 225–239)

**Interfaces:**
- **Produces the columns:**
  - `event_tickets.holder_id uuid null references public.users(id) on delete set null` (a deleted friend account hands the ticket back to the buyer; the print key stays, so old printed copies stay refused, and the buyer gets the keyed URL from `/api/bookings/mine`)
  - `event_tickets.print_version int not null default 1`
  - `event_tickets.holder_changed_at timestamptz null`
- **Produces the table** `event_ticket_print_keys(ticket_id uuid primary key references event_tickets(id) on delete cascade, print_key text not null check (print_key ~ '^[0-9a-f]{32}$'), created_at timestamptz not null default now())`, RLS enabled with no policies; all privileges revoked from `anon, authenticated`.
- **Produces the table** `event_ticket_shares(id uuid pk default gen_random_uuid(), ticket_id uuid not null references event_tickets(id) on delete cascade, from_user uuid not null, to_user uuid not null, to_email text not null, status text not null check (status in ('pending','accepted','declined','cancelled','expired')), created_at timestamptz not null default now(), decided_at timestamptz)`. It has:
  - a unique partial index on `(ticket_id) where status = 'pending'`;
  - an index on `(to_user, status)` and one on `(from_user, status)`;
  - RLS on, with a select policy `from_user = auth.uid() or to_user = auth.uid()` and no write policies.
- **Produces these functions.** Each returns `jsonb`, `{ok:true, …}` or `{ok:false, code}`:
  - `share_recipient(p_email text) returns uuid`: null unless the recipient rule in Global constraints holds.
  - `share_ticket(p_ticket_id uuid, p_from uuid, p_to_email text)` → `{ok, share:{id, ticket_id, to_email, status, created_at}}`. Codes: `not_found`, `forbidden`, `not_eligible`, `already_used`, `sharing_closed`, `no_account`, `self`, `pending_exists`, `too_many_pending`.
  - `cancel_ticket_share(p_ticket_id uuid, p_from uuid)` → `{ok}`. Codes: `not_pending`, `forbidden`.
  - `respond_ticket_share(p_share_id uuid, p_user uuid, p_accept boolean)` → `{ok, status}`. Codes: `not_found` (also when the caller isn't the recipient), `not_pending`, `sharing_closed`, `already_used`, `sender_changed`.
  - `ticket_has_shares(p_booking_id uuid) returns boolean`: true if any ticket in the booking has a `holder_id` or a pending share.

- [ ] **Step 1: Write the failing psql tests** in `supabase/tests/ticket_sharing.sql`. Use `begin;` … rollback with `pg_temp.t_record`, as in `supabase/tests/support_chat_realtime.sql`. Seed a buyer, a customer friend, a vendor-role user, a customer with an `event_scanners` row, a friend with no confirmed email, a listing with `event_date = now() + interval '1 day'`, and a confirmed, paid booking with 3 tickets. Checks:
  - `share_ok`: buyer → friend returns `ok`, and the share is `pending`.
  - `share_pending_exists`: sharing the same ticket again → `pending_exists`.
  - `recipient_rules`: the vendor, the scanner-linked customer, the unconfirmed customer and an unknown email each return `no_account`; the buyer's own email in another case (`Buyer@X.com `) → `self`.
  - `too_many_pending`: with 5 pending to the friend, a 6th → `too_many_pending` (needs 6 tickets, so seed a second booking).
  - `accept_moves_holder`: after accepting, `holder_id = friend`, `print_version = 2`, an `event_ticket_print_keys` row exists with a 32-hex key, `holder_changed_at` is not null, and the share is `accepted`. `print_key_not_readable`: as role `authenticated` with the buyer's JWT claims, `select` from `event_ticket_print_keys` returns no rows.
  - `received_cannot_resend`: the friend sharing that ticket → `forbidden`.
  - `accept_after_admit_refused`: set `checked_in_at`, then accept → `already_used`, and `holder_id` stays null.
  - `accept_at_cutoff_closed`: update `event_date = now() + interval '2 hours'`, then accept → `sharing_closed`, and the share becomes `expired`.
  - `decline_keeps_holder`: decline → status `declined`, `holder_id` null, `print_version` 1, no print key row.
  - `cancel_only_pending`: cancel after accepting → `not_pending`.
  - `has_shares`: `ticket_has_shares(booking)` is true after a share.

- [ ] **Step 2: Run the tests and confirm they fail.**
  Run: local replay (`replay-stubs.sql`, then the migrations from `20261004121044`), then `psql -v ON_ERROR_STOP=1 -d <replay db> -f supabase/tests/ticket_sharing.sql`.
  Expected: an error that `share_ticket` doesn't exist.

- [ ] **Step 3: Write the migration.**
  - Every function is `security definer set search_path = public` and locks the ticket row with `select … for update`.
  - The cutoff is `ticket_sharing_cutoff(listing_id)`, compared with `now()`. Test `cutoff_uses_event_time`: an event dated today at 19:00 Lagos is still open at 16:59 and closed at 17:00.
  - `share_recipient` reads `auth.users.email_confirmed_at` through `lower(trim(email))` on both sides.
  - `respond_ticket_share` with `p_accept` checks, in order:
    1. the share exists and the caller is its recipient;
    2. the share is pending;
    3. the cutoff hasn't passed (if it has, store `expired` and return `sharing_closed`);
    4. the ticket is unused;
    5. the sender still holds the ticket.

    On success it sets `holder_id`, increments `print_version`, upserts a new key into `event_ticket_print_keys`, sets `holder_changed_at = now()`, then sets status and `decided_at`.

- [ ] **Step 4: Run the tests and confirm they pass.** Same command. Expected: every check prints PASS.

- [ ] **Step 5: Log the migration.** Add `20261210120000_ticket_sharing` to the `docs/STAGING.md` table as "NOT applied anywhere".

- [ ] **Step 6: Commit.**
```bash
git add supabase/migrations/20261210120000_ticket_sharing.sql supabase/tests/ticket_sharing.sql docs/STAGING.md
git commit -m "feat(tickets): ticket sharing schema and share functions"
```

### Task 2: Printed-code version and holder changes in the admit functions and roster

**Files:**
- Modify: `supabase/migrations/20261210120000_ticket_sharing.sql`. Append redefinitions of `admit_ticket`, `admit_tickets_batch` and `scan_roster`. Copy their current bodies from `20261004121044_baseline_from_prod.sql:162-345`, from about line 352 onwards in the same file, and from `20261117120000_frontdesk_atomic_roster.sql:603-737`.
- Modify: `supabase/tests/ticket_sharing.sql`

**Interfaces:**
- **Consumes:** the task 1 columns.
- **Produces:**
  - `admit_ticket(p_listing_id uuid, p_ticket_id uuid, p_user_id uuid, p_is_rotating boolean default false, p_check_print boolean default false, p_print_key text default null)`. When `p_check_print` and not `p_is_rotating` and the ticket has a print key row, and `p_print_key is distinct from` that key, it returns `{ok:false, code:'reissued'}`. `p_check_print = false` means staff chose the ticket by hand (lookup, override, check-in route) and skips the check. It checks this after `static_not_allowed` and before `already_checked_in`.
  - `admit_tickets_batch` passes `p_check_print => true, p_print_key => item.print_key` for a non-rotating item in mode `offline` (a scan), and `false, null` for modes `offline_override` and `manual_lookup`.
  - `scan_roster`, for each ticket:
    - adds `print_version` and `print_key_hash` (`encode(digest(k.print_key, 'sha256'), 'hex')`, null when no key; needs `pgcrypto`, which Supabase has in `extensions`), never the key;
    - sets `holder_name` from the ticket's holder when `holder_id` is set, otherwise from the booking's customer as today;
    - its `?since=` predicate adds `or t.holder_changed_at > p_since`.
  - The old four-argument `admit_ticket` is dropped (`drop function if exists … (uuid, uuid, uuid, boolean)`) so calls aren't ambiguous.

- [ ] **Step 1: Add the failing checks.**
  - `admit_refuses_missing_key_after_reissue`: after an accept, `admit_ticket(…, false, true, null)` → `reissued`.
  - `admit_refuses_wrong_key`: `admit_ticket(…, false, true, '<another 32 hex>')` → `reissued`.
  - `admit_unchecked_skips_key`: `admit_ticket(…, false, false, null)` → `ok` (a lookup admission).
  - `admit_never_reissued_bare_ok`: on an unshared ticket, `admit_ticket(…, false, true, null)` → `ok`.
  - `batch_lookup_after_reissue_admits`: a batch item in mode `manual_lookup` with no `print_key` → `ok`; one in mode `offline` with no `print_key` → `reissued`.
  - `admit_accepts_current_key`: `admit_ticket(…, false, true, <the stored key>)` → `ok`.
  - `admit_rotating_ignores_key`: `admit_ticket(…, true, true, null)` → `ok` on a fresh reissued ticket.
  - `roster_delta_includes_holder_change`: `scan_roster(…, p_since => <before the accept>)` includes the ticket, with `print_version = 2`, `print_key_hash` = the SHA-256 hex of the stored key, no `print_key` field, and `holder_name` = the friend's name.

- [ ] **Step 2: Run the tests.** Expected: FAIL; `admit_ticket` has no fifth or sixth argument.
- [ ] **Step 3: Write the redefinitions,** then re-apply the grants for every changed signature.
- [ ] **Step 4: Run the tests.** Expected: every check passes, including task 1's.
- [ ] **Step 5: Commit.**
```bash
git add supabase/migrations/20261210120000_ticket_sharing.sql supabase/tests/ticket_sharing.sql
git commit -m "feat(scan): reissued printed codes and holder changes in roster delta"
```

### Task 3: Scan path carries the printed key

**Files:**
- Modify: `lib/scan/parse-code.js:20-26`, `app/scan/client.jsx:24`, `app/api/events/[id]/scan/route.js` (body at about line 59, RPC call at lines 103–108, `STATUS` at 33–41), `lib/scan/batch.js` (`validateBatchBody` at 49–117, `prepareBatchItems` at 129–161), and `lib/scan/refusal.js` (add a case to the switch at 71–200).
- Test: `test/scan-parse-code.test.mjs`, `test/scan-batch.test.mjs` (whichever file covers `lib/scan/batch.js` today; create it if there isn't one), `test/scan-refusal.test.mjs` (same rule).

**Interfaces:**
- **Consumes:** the `admit_ticket` `p_check_print` and `p_print_key` arguments from task 2.
- **Produces:**
  - `parseTicketCode(raw)` → `{code: string, printKey: string|null} | null`. `printKey` is the `k` query parameter when it matches `/^[0-9a-f]{32}$/` on a static code; null for BH1/BH2 tokens, for a static code without `k`, and for a malformed `k`.
  - The scan body accepts an optional `print_key` (a string matching `/^[0-9a-f]{32}$/`; anything else → 400 `bad_request`). For a non-rotating code the route calls `admit_ticket` with `p_check_print => true, p_print_key => print_key ?? null`; for a rotating code, `false, null`.
  - `app/api/events/[id]/checkin` (the manual check-in by search) passes `false, null`.
  - Batch items accept an optional `print_key`, with the same rule; a bad value makes the item `bad_item`.
  - The key is never logged (scan logs, Sentry, `scan_audit` rows).
  - `STATUS.reissued = 409`, and `describeRefusal({code:'reissued'})` returns the title "This printed ticket was replaced — ask for the current ticket".

- [ ] **Step 1: Write the failing tests.**
  - `parseTicketCode('https://bookhushly.com/t/<uuid>?k=<32 hex>')` deep-equals `{code:'<uuid>', printKey:'<32 hex>'}`.
  - A bare UUID gives `printKey:null`.
  - `?k=` with 31 characters, uppercase hex or `zz…` gives `printKey:null`; `?v=2` gives `printKey:null`.
  - A BH2 token gives `{code: token, printKey:null}`.
  - The batch validator rejects `print_key: 'abc'`.
  - `describeRefusal({code:'reissued'})` gives the title above.
- [ ] **Step 2: Run them.** Run `node --test --import ./test/helpers/register.mjs test/scan-parse-code.test.mjs`. Expected: FAIL.
- [ ] **Step 3: Implement.** Update `app/scan/client.jsx` to read `.code` and send `print_key` in its POST body.
- [ ] **Step 4: Run the whole test suite.** Run `npm test`. Expected: PASS.
- [ ] **Step 5: Commit.**
```bash
git add lib/scan/parse-code.js lib/scan/batch.js lib/scan/refusal.js app/scan/client.jsx "app/api/events/[id]/scan/route.js" test/
git commit -m "feat(scan): send and check the printed ticket version"
```

### Task 4: Share routes, limits, switch and notifications

**Files:**
- Create: `lib/tickets/share.js`, `app/api/tickets/[ticketId]/share/route.js` (POST, DELETE), `app/api/ticket-shares/[shareId]/accept/route.js`, `app/api/ticket-shares/[shareId]/decline/route.js`
- Modify: `lib/rate-limit/account.js` (`ACCOUNT_LIMITS`), `lib/rate-limit/tiers.js` (the `user` block at 221–229, placed **before** the `/code` rule at line 188 so it can't be shadowed), `lib/notifications.js` (`NOTIFICATION_TYPES`, `PUSH_WORTHY`), `lib/push/dispatch.js:23-35` (`pushDataFor` keeps `ticket_share_id`), `lib/push/preferences.js` (`TYPE_CATEGORY`), `test/helpers/vendor-gate-stubs.mjs` (or a new `test/helpers/share-stubs.mjs`) to stub `getVerifiedUser`
- Test: `test/ticket-share-routes.test.mjs`, `test/rate-limit-tiers.test.mjs`, `test/customer-bookings-routes.test.mjs` (add the new routes to `ROUTES`)

**Interfaces:**
- **Consumes:** task 1's functions.
- **Produces, in `lib/tickets/share.js`:**
  - `SHARE_STATUS: Record<string, number>`: `not_found` 404, `no_account` 404, `forbidden` 403, `self` 400, `bad_request` 400, `not_eligible` 409, `already_used` 409, `sharing_closed` 409, `pending_exists` 409, `too_many_pending` 409, `not_pending` 409, `sender_changed` 409.
  - `sharingEnabled(): boolean`
  - `normaliseEmail(s: unknown): string | null`
- **Produces, routes (Bearer or cookie session, via `getAuthUser`):**
  - `POST /api/tickets/{ticketId}/share {email}` → 201 `{share:{id, ticket_id, to_email, status:'pending', created_at}}`
  - `DELETE /api/tickets/{ticketId}/share` → 200 `{ok:true}`
  - `POST /api/ticket-shares/{shareId}/accept` → 200 `{status:'accepted', ticket_id, booking_id}`
  - `POST /api/ticket-shares/{shareId}/decline` → 200 `{status:'declined'}`
  - Order inside POST share: auth (401 `unauthorized`), switch, body, account limit, RPC.
- **Produces, notifications:**
  - New types `ticket_share_received`, `ticket_share_accepted` and `ticket_share_declined`, all push-worthy and in the `bookings` category.
  - `data` is `{ticket_share_id, booking_type:'event', booking_id}`.
  - **Copy:**
    - The recipient sees "{senderName} sent you a ticket for {event}".
    - The sender sees "{name or email} accepted your ticket for {event}" or "… declined your ticket for {event}".

- [ ] **Step 1: Write the failing route tests.** Use `fakeDb` with an `rpc` stub and the loader-hook stubs. The tests:
  - `share POST is 404 when TICKET_SHARING_ENABLED is unset`.
  - `share POST normalises email and refuses self`: `' Friend@X.com '` reaches the RPC as `'friend@x.com'`; the RPC code `self` → 400.
  - `share POST checks the account limit before the RPC`: the limiter is denied → 429, and the RPC is never called.
  - `share POST maps every RPC code by SHARE_STATUS`: a table-driven test.
  - `accept notifies the sender and passes ticket_share_id in push data`.
  - `tiers: the four new paths map to user`.
- [ ] **Step 2: Run them.** Run `node --test --import ./test/helpers/register.mjs test/ticket-share-routes.test.mjs test/rate-limit-tiers.test.mjs`. Expected: FAIL.
- [ ] **Step 3: Implement.** Set `ACCOUNT_LIMITS["ticket-share"] = [50, "24 h"]`.
- [ ] **Step 4: Run the whole suite.** Run `npm test`. Expected: PASS, including the contract checks in `customer-bookings-routes`.
- [ ] **Step 5: Commit.**
```bash
git add lib/tickets/share.js "app/api/tickets/[ticketId]/share" app/api/ticket-shares lib/rate-limit lib/notifications.js lib/push test/
git commit -m "feat(tickets): send, cancel, accept and decline ticket shares"
```

### Task 5: Reads follow the holder and the version

**Files:**
- Create: `app/api/tickets/shares/route.js` (GET)
- Modify: `app/api/tickets/[ticketId]/code/route.js:40-58`, `app/api/bookings/event/[id]/codes/route.js:55-80`, `lib/bookings/mine.js` (`EVENT_SELECT` at 16–22, `shapeEventBooking` at 76–113), `app/api/bookings/mine/route.js:46-100`, `app/api/ticket-download/route.js:31-35`, `lib/pdf/generator.js:286`, `lib/pdf/ticket.js:275-279`, `lib/pdf/client.js`, `lib/pdf/server.js`, `app/(user)/t/[ticketId]/page.jsx`
- Test: `test/ticket-share-reads.test.mjs`

**Interfaces:**
- **Consumes:** the task 1 columns and `event_ticket_print_keys`.
- **Produces:**
  - **`printedTicketUrl(origin, ticketId, printKey)`**, in `lib/tickets/share.js`. A null key gives the bare URL; a key gives `?k=<key>`. Every QR builder uses it, reading the key with the service-role client only for tickets the caller holds.
  - **Live codes.** The holder is `coalesce(ticket.holder_id, booking.customer_id)`.
    - `/code` returns 403 for anyone else.
    - `/codes` allows a caller who holds at least one ticket in the booking, and returns only the tickets the caller holds.
  - **`GET /api/tickets/shares?direction=incoming|outgoing`** → `{shares:[{id, ticket_id, booking_id, status, created_at, decided_at, to_email?, from_name?, ticket:{ticket_type, ticket_index, seat}, event:{id, title, event_date, location}}]}`.
    - A pending row past the cutoff is reported as `expired`.
    - It returns pending rows plus the last 30 days of decided rows, newest first, at most 100.
    - The recipient never sees `to_email`; the sender never sees `from_name`.
  - **`/api/bookings/mine` (events).** For the caller's own bookings, each ticket gains:
    - `holder: 'me'|'other'`
    - `print_url` (only when `holder` is `'me'`; null otherwise)
    - `shared_to: string|null` (the accepted recipient's email)
    - `pending_to: string|null`

    It also adds a top-level `received_tickets: [{booking_id, from_name, listing:{…same fields as events}, tickets:[{id, ticket_type, ticket_index, checked_in_at, seat, print_url}]}]`, grouped by booking. It includes none of the booking's contact fields.
  - **`/t/` page.** It reads `searchParams.k`. When the ticket has a print key and `k` is not exactly equal to it, it shows "This ticket was replaced" with no ticket details. The page never renders the key except inside the QR of a request that already carried it.
  - **`ticket-download`.** It builds tickets the caller holds, with their current printed URL. A buyer's download leaves out tickets they gave away.

- [ ] **Step 1: Write the failing tests.**
  - `printedTicketUrl keeps v1 unchanged`.
  - `code route allows the holder_id user and refuses the buyer after an accept`.
  - `codes route returns only held tickets` (the friend holds 1 of 5).
  - `mine adds received_tickets without contact fields`.
  - `shares GET marks past-cutoff pending as expired`.
  - `t page shows replaced for an old version` (render the server component's data function, or extract `ticketPageState(ticket, v)` and test that).
- [ ] **Step 2: Run them.** Run `node --test --import ./test/helpers/register.mjs test/ticket-share-reads.test.mjs`. Expected: FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run the whole suite.** Run `npm test`. Expected: PASS.
- [ ] **Step 5: Commit.**
```bash
git add app/api/tickets/shares "app/api/tickets/[ticketId]/code" "app/api/bookings/event/[id]/codes" lib/bookings/mine.js app/api/bookings/mine app/api/ticket-download lib/pdf "app/(user)/t" lib/tickets/share.js test/
git commit -m "feat(tickets): live codes, bookings and printed tickets follow the holder"
```

### Task 6: Guards on whole-booking actions, docs and contract

**Files:**
- Modify: `app/api/bookings/event/[id]/cancel/route.js` (before the update at line 70), `app/api/bookings/event/[id]/transfer/route.js` (after line 85), `app/api/refunds/request/route.js` (after lines 86–92), `docs/mobile/CUSTOMER_BOOKINGS_API.md` (new section "Ticket sharing" covering every route, field and code from tasks 3–5)
- Test: `test/ticket-share-guards.test.mjs`

**Interfaces:**
- **Consumes:** `ticket_has_shares(p_booking_id)` from task 1.
- **Produces:** 409 `has_shared_tickets` from cancel, transfer and refund request when any ticket has been given away. If shares are only pending, cancel and transfer first call `cancel_ticket_share` for each pending ticket, then go ahead.

- [ ] **Step 1: Write the failing tests.**
  - `cancel refuses has_shared_tickets after an accept`.
  - `cancel cancels pending shares then proceeds`.
  - `transfer refuses has_shared_tickets`.
  - `refund request refuses has_shared_tickets`.
- [ ] **Step 2: Run them.** Run `node --test --import ./test/helpers/register.mjs test/ticket-share-guards.test.mjs`. Expected: FAIL.
- [ ] **Step 3: Implement,** and write the contract section in `CUSTOMER_BOOKINGS_API.md`.
- [ ] **Step 4: Run the whole suite and lint.** Run `npm test && npm run lint`. Expected: PASS.
- [ ] **Step 5: Commit.**
```bash
git add "app/api/bookings/event/[id]" app/api/refunds/request docs/mobile/CUSTOMER_BOOKINGS_API.md test/ticket-share-guards.test.mjs
git commit -m "feat(tickets): guard whole-booking actions once tickets are shared"
```

## After the plan

- **Owner:** apply the migration to production; set `TICKET_SHARING_ENABLED=true` only after the mobile gate update (mobile plan, tasks 1–2) has shipped.
- **Item 31** (the ticket email ignoring "Require live ticket codes") is separate work and not part of this plan.
