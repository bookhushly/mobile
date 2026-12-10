# Sending single event tickets to friends (design)

Status: design agreed with the owner on 2026-12-10. Updated the same day after the builder check: printed codes are reissued when a friend accepts, sends close 2 hours before the start, and only customer accounts can receive. Updated again on 2026-12-10 after a security review: a reissued printed code carries a random secret, not a version number, because anyone who knows the ticket id could forge `?v=2` (owner chose this fix). Not built. Backend work is in `../web`, and the mobile work follows it.

## Why

Someone who buys several tickets for an event holds all of them on one phone. Every ticket already has its own QR code, and the gate admits tickets one at a time. But a friend who arrives separately can't get in unless the buyer is there. The only workaround is a screenshot, and that stops working within 30 seconds because the live code changes. The one transfer that exists today (`POST /api/bookings/event/{id}/transfer`) moves the whole booking.

The goal: a buyer can give one ticket to a friend. That ticket then lives in the friend's app, with its own live code, and the friend scans in alone.

## Goals

- The holder of a ticket can send that one ticket to another Bookhushly account, using the account's email address.
- The friend accepts or declines. Until they accept, the sender keeps the ticket, can still use it, and can cancel the send.
- Once the friend accepts, only they can get that ticket's live code. The ticket disappears from the sender's tickets.
- At the gate, nothing changes for staff. The scanner already shows "ticket n of m" and "n of m on this booking are in".

## Non-goals

- No sending to people without an account. No links that let anyone claim a ticket, and no guest recipients.
- No sending a ticket on again. A friend who received a ticket cannot send it to someone else, which limits resale.
- No refunds or cancellations for single tickets.
- No changes to the whole-booking transfer, apart from the guard described under Rules.
- No changes to hotel or apartment bookings.

## Anti-goals (it fails if…)

- The sender, or anyone holding an old screenshot or PDF of a given-away ticket, can still get in with it.
- One mistyped email hands a paid ticket to a stranger with no way back.
- Sending becomes a cheap way to check which email addresses have Bookhushly accounts, or a way to flood someone with notifications.
- A network failure or a 429 is shown to the user as "you can't send this ticket".

## Constraints found in the code (web `main`, read 2026-12-10)

- **Tickets have no holder of their own.** `event_tickets` has: `id, booking_id, listing_id, ticket_type, ticket_index, checked_in_at, scanned_by, created_at`. The holder is `event_bookings.customer_id`.
- **Holder checks.** Live codes (`GET /api/tickets/{id}/code`) and the per-booking codes (`GET /api/bookings/event/{id}/codes`) are refused unless the caller is `booking.customer_id`.
- **Printed QR.** The printed QR is `<base>/t/<ticket id>`, and a transfer doesn't change it. An event with `require_dynamic` refuses it (`static_not_allowed`, from `admit_ticket`). Other events accept it from anyone.
- **Offline gate phones.** These check a BH2 signature over the ticket id, not over who holds the ticket, so a change of holder doesn't affect offline checking of live codes. Offline phones decide on printed QRs from the roster.
- **Seats.** Seats are stored on the booking (`event_bookings.seat_assignments`), not on the ticket.
- **Rate limits.** Per-account limits already exist (`lib/rate-limit/account.js`, fail closed via Upstash). Push and in-app notifications go through `notifySystem` and `lib/push/*`.
- **Accounts must confirm their email.** `enable_confirmations = true` in the local `supabase/config.toml`; production still needs checking (see open items).

## Approaches considered

1. **Account required, friend accepts in the app (chosen).** The sender types the friend's email. If an account exists, the friend gets a request to accept in their app. Nothing secret travels outside the app, and screenshots stay useless. The cost: the friend must already have an account, and the sender learns whether an email has one.
2. **Claim link sent by email and tied to that address.** The friend can sign up while claiming, but the server must create, store and expire one-time secrets and send email to addresses that may have no account. That adds a spam vector and a second way in.
3. **Open link, shared on WhatsApp, first to claim wins.** The least friction, but a link posted in the wrong chat gives the ticket away, and the sender can't tell who took it.

The owner chose 1 and kept the accept step: a mistyped email that went straight through couldn't be undone.

## How it works

### For the sender

1. On a ticket that is unused, for an event that hasn't started yet, the sender taps "Send to a friend" and types an email address.
2. The app shows "Send Ticket 2 · Regular to ade@example.com?" and the sender confirms.
3. If no customer account with a confirmed email has that address, the app says: "No Bookhushly account uses that email. Ask them to sign up, then send it again." The sender keeps the ticket.
4. If an account exists, the ticket shows "Waiting for ade@example.com to accept", with "Cancel send". Its live code still works.
5. The sender gets a notification when the friend accepts or declines. After an accept, the ticket leaves the sender's pager and the ticket list shows "Sent to ade@example.com".

### For the friend

1. The friend gets a push and in-app notification: "Daniel sent you a ticket for <event>". This opens the request, which shows the event, date, venue, ticket type, seat if there is one, and the sender's name.
2. The friend taps Accept or Decline.
3. After accepting, the ticket appears in the friend's tickets with its own live code, under that event. It shows the friend's own seat, and none of the booking's contact details.

### Rules (enforced on the server)

- **Who can send.** Only the ticket's current holder can send it: `coalesce(holder_id, booking.customer_id) = caller`, where `holder_id` is null for the buyer's own tickets. The holder must also be the original buyer: tickets someone received can't be sent on.
- **When a ticket can be sent.** The booking must be `confirmed` and `payment_status = completed`, the ticket's `checked_in_at` must be null, and it must be more than 2 hours before the event starts (the **sharing cutoff**: `event_date − 2 h`, the same instant comparison transfer and cancel use).
- **One send at a time.** A ticket can have at most one pending send. Sending again needs a cancel first.
- **The recipient.** The recipient must be a customer account whose email is confirmed, using the same eligibility rule as the claim route (`app/api/bookings/claim/_claimant.js`). Vendor-made staff and scanner logins, admin, support and receptionist accounts are excluded: they're created with the email already confirmed, and they have no customer mode in the app to accept from. An excluded account gets the same 404 `no_account` as a missing one, so the answer never reveals what kind of account an email belongs to. The recipient can't be the sender.
- **Accepting.** Accepting is one atomic step, a SQL function that locks the ticket row. It succeeds only if:
  - the send is still pending,
  - the caller is its recipient,
  - the sender still holds the ticket,
  - the ticket is unused, and
  - the sharing cutoff hasn't passed.

  Then it sets `holder_id`, issues a new printed code (a new secret print key and one added to `print_version`, below), sets `holder_changed_at = now()`, and marks the send `accepted`. If two actions race, only one wins.
- **Cutoff.** Sending, accepting and declining all close at the sharing cutoff, 2 hours before the start. Pending sends expire at the cutoff: a lazy check when anyone acts on them, plus a sweep (or a status worked out when read). An accept after the cutoff is refused with 409 `sharing_closed`. **Why 2 hours:** gate phones that go offline at doors-open only learn about holder changes when they next sync. Stopping changes well before the start gives them time to sync, so an old printed code isn't still accepted. After the cutoff, groups use the buyer's phone at the gate, as they do today.
- **Live codes.** The live code routes use `coalesce(holder_id, booking.customer_id)` as the holder. The per-booking codes route leaves out tickets the caller no longer holds.
- **Printed QRs are reissued on accept (owner's choice), with a secret key (owner's choice after the security review).**
  - **Why a secret:** the ticket id is printed on the buyer's PDF, so a version number in the URL (`?v=2`) can be typed by the buyer. Only a value the buyer has never seen can make their old copy useless.
  - A ticket that was never reissued has no print key and keeps today's exact URL, `<base>/t/<ticket id>`, so every PDF already sent still works.
  - On accept the server makes a new print key: 16 random bytes from `gen_random_bytes`, written as 32 lowercase hex characters. The printed URL becomes `<base>/t/<ticket id>?k=<key>`. Each accept replaces the key, so every earlier printed copy stops working.
  - The key is stored in its own table, `event_ticket_print_keys (ticket_id primary key, print_key, created_at)`, with RLS on and no policies, so only server code can read it. It must not be a column on `event_tickets`: the buyer can read those rows through their booking, which would hand them the friend's key. The current holder gets their printed URL from the server (`/api/bookings/mine`, the PDF, `ticket-download`). The key never appears in the roster, logs, notifications or the `/t/` page's HTML for anyone else.
  - `event_tickets.print_version` (starts at 1, one added per accept) stays, but only as an internal counter so a gate phone can order roster updates. It is never in the QR and never trusted from a scan.
  - **The gate check is an exact match.** When the ticket has a print key, a printed scan is admitted only if the scanned `k` equals it; a missing or different key is refused with a new code, `reissued` (409), worded for staff as "This printed ticket was replaced — ask for the current ticket". When the ticket has no print key, the bare URL is admitted as today.
  - **Online:** `admit_ticket` takes `p_check_print boolean default false` and `p_print_key text default null`. The scan route and the batch route (mode `offline` only) check printed scans; staff lookups, PIN overrides and the check-in route don't, because staff chose the ticket by hand.
  - **Offline:** the roster carries `print_key_hash`, the lowercase hex SHA-256 of the key (null when there is none), and the gate phone compares the SHA-256 of the scanned key with it (`@noble/hashes`). A 128-bit random key can't be recovered from its hash, so the roster, which staff phones hold, never holds a usable key.
  - The sender's old PDF, and any screenshot of it, stop working. The friend's app saves the new printed code as its offline backup, exactly as the buyer's app does today. The friend has the same no-signal fallback as the buyer.
  - The organiser's "Require live ticket codes" switch is unchanged and applies to everyone: when it's on, all printed codes are refused (`static_not_allowed`).
  - Live codes (BH1/BH2) sign the ticket id and don't change. A holder change is enforced for them by who can fetch a fresh code, so codes already fetched expire within one step (30 s plus the gate's allowed clock drift).
  - The `/t/` page with a missing or wrong key for a reissued ticket shows "This ticket was replaced" and no ticket details. The PDF download for the friend builds the current printed URL. The sender can no longer download given-away tickets.
- **Cancelling, refunding and whole-booking transfer.**
  - Once any ticket in a booking has been accepted by someone else, all three are refused with 409 `has_shared_tickets`.
  - While a send is only pending, cancelling the booking or transferring the whole booking first cancels the pending sends.
  - Refunds for single tickets remain a non-goal.

### Limits and abuse (the owner set 50 sends a day)

| Limit | Value | Stops |
|---|---|---|
| Sends per sender account | 50 per 24 h, fail closed | Checking email addresses in bulk |
| Sends per IP | `user` tier, the existing 30/min | Bursts of scripted requests |
| Pending sends to one recipient from one sender | 5 | Flooding one person with requests |
| Declines | No extra cost (the 50 already counts every send) | (builder-check call) |

Every attempt counts, including those to emails with no account, those that fail, and those later cancelled. Otherwise a sender could send and cancel to reset the count.

**Assessment.** 50 a day only matters as a way to check emails, because the "no account" message reveals whether an address has an account. Sending requires holding a confirmed, unused ticket. That costs money, except on free events, where it costs a free booking. So one account can check at most 50 addresses a day, and checking at scale needs many accounts with tickets. Sign-up is already rate-limited, so this is slower and noisier than other ways of finding out whether an email has an account. The owner accepted this.

To remove the check completely, the server would give the same answer whether or not the email has an account. That would cost the sender the "no account" message, so a mistyped email would sit as pending until the event. It is not chosen.

## Backend changes (web repo)

- **Migration.**
  - Add `event_tickets.holder_id uuid null references users(id)`.
  - Add `event_tickets.print_version int not null default 1` and `event_tickets.holder_changed_at timestamptz null`.
  - Create `event_ticket_print_keys (ticket_id uuid primary key references event_tickets on delete cascade, print_key text not null, created_at timestamptz not null default now())`, RLS on, no policies.
  - Create a new table `event_ticket_shares`: `id, ticket_id, from_user, to_user, to_email, status pending|accepted|declined|cancelled|expired, created_at, decided_at`, with a unique partial index on `(ticket_id) where status = 'pending'`.
  - Add RLS so that the sender and the recipient can read their own rows. Writes go only through routes and functions.
- **New routes.** All take a Bearer token and use the `user` tier plus the per-account limits.
  - `POST /api/tickets/{id}/share {email}` → 201 `{share}`. Error codes:
    - 404 `no_account`
    - 400 `self`, 400 `bad_request`
    - 403 `forbidden` (not the holder, or the ticket was received)
    - 409 `not_eligible`, `already_used`, `sharing_closed`, `pending_exists`
    - 429
  - `DELETE /api/tickets/{id}/share` → cancels the pending send (200, or 409 `not_pending`).
  - `GET /api/tickets/shares?direction=incoming|outgoing` → pending and recent sends, with the event, ticket type and seat. Shows the sender's name to the recipient, and the recipient's email to the sender.
  - `POST /api/ticket-shares/{id}/accept` and `/decline` → 200, or 409 with `not_pending`, `sharing_closed`, `already_used` or `sender_changed`.
- **Changed.**
  - `GET /api/tickets/{id}/code` and `GET /api/bookings/event/{id}/codes` use the holder rule.
  - `GET /api/bookings/mine` (events):
    - adds the tickets the caller received, grouped by event, with `received_from` and the seat for that ticket only;
    - marks the caller's own tickets that were given away (`shared_to`) or are pending (`pending_to`).
  - Cancel, refund and whole-booking transfer get the `has_shared_tickets` guard.
  - `admit_ticket` and the batch check-in take the printed code's key and refuse a missing or wrong one with `reissued` (exact match, above). The roster carries `print_version`, `print_key_hash` and the holder's display name, so staff searching the guest list can find the friend.
  - The roster's `?since=` update also returns tickets whose `holder_changed_at` is after `since`. Today it only returns new tickets and new check-ins, so without this, phones only learn of an accept on a full refresh.
  - The `/t/` page, the PDF and `ticket-download` use the print key; `/api/bookings/mine` returns `print_url` for each ticket the caller holds.
- **Notifications.**
  - The recipient is notified on a send.
  - The sender is notified on an accept or a decline.
  - `data` carries `ticket_share_id` and `booking_type: "event"`.
- **Web UI.** It's up to the web team whether the web dashboard offers sending. At a minimum, it must show received tickets and must not offer cancel or refund on bookings that have tickets given away.

## Mobile changes (after the backend lands)

- **Ticket card.** A "Send to a friend" action on tickets that can be sent, then a sheet to enter an email, review and send. A pending ticket shows the recipient and "Cancel send". A ticket given away shows "Sent to …" in the ticket list and leaves the pager.
- **Requests.** Incoming requests appear at the top of the tickets area and open from the notification's deep link, with Accept and Decline.
- **Received tickets.** These show in Bookings and the tickets pager like the buyer's own, but without manage actions (no cancel, refund, transfer or send).
- **Gate.**
  - `parseTicketCode` reads the printed code's `k` (exactly 32 lowercase hex characters, else none).
  - The scan and the outbox carry that key; "Try again" and the scan queue keep each scan's own key.
  - `offlineDecide` refuses a printed scan whose key hash doesn't exactly match the roster's `print_key_hash` when that is set ("This printed ticket was replaced — ask for the current ticket").
  - `outcome.ts` maps `reissued`.
  - The offline-saved ticket on the customer's phone is replaced with the new printed code after an accept, and removed from the sender's phone.
  - This touches gate scanning, so it needs the `offline-scan-reviewer`.
  - Guest-list lookup can match the holder's name.
- **Errors.** Error mapping follows the client rules: a 429, 503 or network failure is never shown as "you can't send this ticket".

## Left to the builder

- Copy, except where it's quoted above.
- Where the requests list sits on screen, as long as it's visible without digging.
- Builder-check calls: how "started" is judged (reuse transfer's instant comparison), the push payload, the shape of `/api/bookings/mine`, and blocking account deletion while someone holds a ticket received from that account.
- Exact SQL, and the printed-code version format (version 1 must stay the current URL). The migration should be idempotent, and applying it must be recorded in `docs/STAGING.md`, as the web repo already does.

## Open items to check before building

1. **Production email confirmation.** Confirm that production Supabase requires a confirmed email before an account can sign in, and that the recipient lookup only matches `email_confirmed_at is not null`.
2. **Production token format.** Confirm `TICKET_TOKEN_FORMAT=2` in production (BACKEND_STATUS §9 item 14). With BH1, offline phones can't verify live codes at all.
