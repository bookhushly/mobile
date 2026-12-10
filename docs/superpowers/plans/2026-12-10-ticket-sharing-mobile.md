# Ticket sharing — mobile implementation plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Gate staff can check reissued printed codes, online and offline. Customers can send a single ticket to a friend, accept or decline tickets sent to them, and use the tickets they receive.

**Architecture:**
- **Gate:** the printed-code version runs from the parser, through the online scan and the offline outbox, to the server, and is checked offline against the roster. This ships first (tasks 1–2) so the backend switch can be turned on.
- **Customer:** new API calls follow the `add-api-call` skill. The send and respond flows copy the transfer pattern: `useAction`, an `unsettled` latch, and a `*Outcome` mapper.

**Tech stack:** Expo SDK 57, TypeScript strict, TanStack Query, zod v4, expo-sqlite (gate DB), jest and RNTL v14 (async).

**Spec:** `docs/superpowers/specs/2026-12-10-ticket-sharing-design.md`. **Depends on:** `docs/superpowers/plans/2026-12-10-ticket-sharing-web.md`. Tasks 1–2 need only the web plan's tasks 2–3 to be deployed. Tasks 3–6 need all of it.

## Global constraints

- **Contract.** Exactly as in the web plan's Interfaces blocks and `web/docs/mobile/CUSTOMER_BOOKINGS_API.md` "Ticket sharing". Check it with `backend-contract-checker` before tasks 3 and 4.
- **Codes and statuses:**
  - **Share:** `no_account` 404, `forbidden` 403, `self` 400, and `not_eligible`, `already_used`, `sharing_closed`, `pending_exists`, `too_many_pending` 409.
  - **Respond:** `not_found` 404, and `not_pending`, `sharing_closed`, `already_used`, `sender_changed` 409.
  - **Cancel:** `not_pending` 409.
  - **Gate:** `reissued` 409.
  - **Booking actions:** `has_shared_tickets` 409.
- **Errors.** 429, 503, timeout and network errors are never shown as a refusal: they map to `rateLimited` or `uncertain`. A send or accept whose answer was lost uses the `unsettled` latch and re-reads `GET /api/tickets/shares` before saying anything.
- **Copy (exact):**
  - **Gate refusal:** "This printed ticket was replaced — ask for the current ticket".
  - **No account:** "No Bookhushly account uses that email. Ask them to sign up, then send it again."
  - **Pending:** "Waiting for {email} to accept". Action: "Cancel send".
  - **Given away:** "Sent to {email}".
  - **Incoming request:** "{name} sent you a ticket for {event}". Actions: "Accept", "Decline".
  - **Cutoff:** "Sending closes 2 hours before the event".
- **Printed QR.** The printed QR value is the server's `print_url` for that ticket (`https://bookhushly.com/t/<id>` when never reissued, `…?k=<32 hex>` after). The app never builds a keyed URL itself; `staticTicketUrl(id)` is only the fallback when the server sent no `print_url`.
- **Feature switch.** While the server's sharing switch is off, `GET /api/tickets/shares` answers 404. The app then hides "Send to a friend" and the incoming-requests section, and nothing else changes.
- **Design rules.** Hex only in `src/shared/theme`, no `fontWeight`, no `any`; follow DESIGN_SYSTEM.md. The violet accent goes only on the primary action: Send and Accept.

## Review focus

1. **A gate phone that was offline when the friend accepted, scanning the buyer's old PDF.** The roster still has no key hash, so it admits the ticket offline. That's accepted by the 2-hour cutoff, but after a delta sync it must refuse with `reissued`. Test: task 2, `delta sync then old printed code is refused`.
2. **The answer to an accept is lost on a bad network.** Never show "couldn't accept". Re-read the shares, and only then show accepted or still pending. Test: task 5, `lost accept answer rechecks shares`.
3. **A buyer opening their tickets offline after giving one away.** The wallet must not show the given-away ticket's printed QR once a sync has seen the change. Test: task 3, `wallet drops tickets held by someone else`.
4. **The friend's received ticket with no signal.** The printed fallback must show the server's keyed `print_url`, never the bare URL. Test: task 6, `received ticket fallback uses its print url`.
5. **A send to an address the server treats as "no account" (vendor, staff, unconfirmed).** Show the exact no-account copy, and keep the ticket with the sender. Test: task 4, `no_account keeps ticket and shows copy`.

---

### Task 1: The printed-code key through the gate's online scan and outbox

> **Rework note (2026-12-10).** Tasks 1 and 2 were first built with a version number in the QR (`?v=N`, commits c830c58 and 711d600). The security review showed the buyer could forge it, so the owner chose a secret key. The text below is the final design; a rework commit converts the version code to it. `MIGRATIONS[2]` has never shipped in a build, so it is rewritten in place rather than followed by a fourth migration.

**Files:**
- Modify: `src/features/gate/domain/parseTicketCode.ts`, `src/features/gate/api/scan.ts`, `src/features/gate/api/batch.ts`, `src/features/gate/offline/schema.ts` (`MIGRATIONS[2]`), `src/features/gate/offline/outboxStore.ts`, `src/features/gate/offline/batchSync.ts`, `src/features/gate/domain/scanQueue.ts`, `src/features/gate/hooks/scanSession.ts` (or wherever "Try again" re-submits)
- Test: `src/features/gate/domain/__tests__/parseTicketCode.test.ts`, `src/features/gate/api/__tests__/scan.test.ts`, `src/features/gate/offline/__tests__/migration3.test.ts`, plus the existing outbox, batch, queue and session tests

**Interfaces:**
- **Produces:**
  - `ParsedCode = { kind: 'rotating' | 'static'; value: TicketCode; printKey: string | null }`. The key is the `k` query parameter when it is exactly 32 lowercase hex characters (`/^[0-9a-f]{32}$/`), on static codes only; null otherwise. A malformed `k` is null, never an error.
  - `submitScan(client, eventId, code: TicketCode, printKey: string | null)`: the body adds `print_key` when it isn't null.
  - `BatchItem` adds `print_key?: string`.
  - The outbox row gets a `print_key TEXT NULL` column.
  - `MIGRATIONS[2]`:
    ```sql
    ALTER TABLE outbox ADD COLUMN print_key TEXT;
    ALTER TABLE roster_ticket ADD COLUMN print_version INTEGER NOT NULL DEFAULT 1;
    ALTER TABLE roster_ticket ADD COLUMN print_key_hash TEXT;
    ALTER TABLE roster_staging ADD COLUMN print_version INTEGER NOT NULL DEFAULT 1;
    ALTER TABLE roster_staging ADD COLUMN print_key_hash TEXT;
    ```
    `ROSTER_COLUMNS` is not changed, because `MIGRATIONS[0]` embeds it.
  - The scan queue's duplicate key and the session overlay key are code + print key for static codes, and "Try again" re-submits the entry's own key, never the latest scan's.
  - The print key is a credential: never log it, never put it in Sentry breadcrumbs or analytics.

- [ ] **Step 1: Write the failing tests.**
  - `parseTicketCode('https://bookhushly.com/t/<UUID>?k=<32 hex>')` deep-equals `{kind:'static', value:'<uuid>', printKey:'<32 hex>'}`.
  - `?k=` with 31 or 33 characters, uppercase hex, or a non-hex character gives `printKey: null`; `?v=2` is ignored (`printKey: null`).
  - A BH2 code gives `printKey: null`.
  - `submitScan` with a key sends `{ticket_id, print_key}`; with null it sends no `print_key` key.
  - `migration3`: a DB at `user_version` 2 migrates to 3; existing roster rows read `print_version = 1` and `print_key_hash` null.
  - The outbox round-trips `print_key` into `BatchItem`.
  - `try again keeps the entry's own key`: scan the bare code, then the keyed code of the same ticket; "Try again" on the first entry submits no key.
- [ ] **Step 2: Run them.** Run `npx jest src/features/gate/domain/__tests__/parseTicketCode.test.ts src/features/gate/api/__tests__/scan.test.ts src/features/gate/offline/__tests__/migration3.test.ts`. Expected: FAIL.
- [ ] **Step 3: Implement.** Thread `printKey` from the scanner's parse through `scanSession` and `scanQueue` to `submitScan` and the outbox write. Every caller of `parseTicketCode` must compile.
- [ ] **Step 4: Run the gate tests.** Run `npx jest src/features/gate && npx tsc --noEmit`. Expected: PASS.
- [ ] **Step 5: Commit.**
```bash
git add src/features/gate
git commit -m "feat(gate): send the printed ticket key with each scan"
```

### Task 2: Roster key hash, offline check and the `reissued` outcome

**Files:**
- Modify: `src/features/gate/schemas/roster.ts` (`rosterTicket`, `toRosterRows`), `src/features/gate/offline/rosterStore.ts` (`COLS`, `values()`, `TicketSqlRow`/`toTicket`, `DELTA_MERGE`, which must update `print_version`, `print_key_hash` and `holder_name`), `src/features/gate/domain/printKey.ts` (new), `src/features/gate/domain/offlineDecide.ts`, `src/features/gate/domain/outcome.ts` (`RefusalReason`, `fromConflict`), `src/features/gate/domain/present.ts` (`REASON`), `src/features/gate/domain/syncLine.ts` (the batch item copy for `reissued`), and `src/features/gate/schemas/batch.ts` (the item code enum)
- Test: `src/features/gate/domain/__tests__/offlineDecide.test.ts`, `printKey.test.ts`, `outcome.test.ts`, `present.test.ts`, `src/features/gate/offline/__tests__/rosterStore*.test.ts`, `src/features/gate/schemas/__tests__/roster.test.ts`

**Interfaces:**
- **Consumes:** `ParsedCode.printKey` from task 1.
- **Produces:**
  - Roster schema fields `print_version: z.number().int().min(1).default(1)` and `print_key_hash: z.string().regex(/^[0-9a-f]{64}$/).nullable().default(null)`.
  - `RosterTicket` adds `printVersion: number` and `printKeyHash: string | null`.
  - `hashPrintKey(key: string): string` in `domain/printKey.ts`: lowercase hex SHA-256 of the UTF-8 key, using `sha256` from `@noble/hashes` (already a dependency). Pure, no React.
  - `OfflineFacts` adds `printKeyHash: string | null` (the hash of the scanned key, null when the scan had no key).
  - `decideOffline` refuses `'reissued'` (not fixable) when the code is static, the ticket exists, `ticket.printKeyHash` is not null and `f.printKeyHash !== ticket.printKeyHash`. Exact match only. The check comes after the `staticNotAllowed` and null-ticket checks. When `ticket.printKeyHash` is null, a bare or keyed printed code is admitted as today.
  - `DELTA_MERGE` takes the incoming `print_version` and `print_key_hash` only when `excluded.print_version >= current print_version`, so an out-of-order delta can't bring back an old key.
  - `RefusalReason` adds `'reissued'`; `fromConflict` maps `case 'reissued'`; `REASON.reissued` is the exact gate copy.

- [ ] **Step 1: Write the failing tests.**
  - `printKey`: `hashPrintKey('abc')` equals `ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad`.
  - `offlineDecide`: roster hash set, scan without key → refused `reissued`; scan with a different key → `reissued`; scan with the matching key → admit; roster hash null, bare scan → admit; rotating code with roster hash set → admit.
  - `outcome`: a 409 `{code:'reissued'}` → refused `reissued`.
  - `present`: the title is the exact copy.
  - `roster`: missing `print_version` parses as 1 and missing `print_key_hash` as null; a hash that isn't 64 lowercase hex fails.
  - `delta sync then old printed code is refused`: write a full page with no hash, then a delta page with the same id, `print_version` 2, a hash and a new `holder_name`. `search` finds the new name, and `decideOffline` with the bare code → `reissued`.
  - `stale delta keeps the newer key`: after version 3 with hash B, a delta row at version 2 with hash A leaves hash B.
- [ ] **Step 2: Run them.** Run `npx jest src/features/gate`. Expected: FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run the gate tests and the typecheck.** Run `npx jest src/features/gate && npx tsc --noEmit`. Expected: PASS.
- [ ] **Step 5: Review.** Dispatch `offline-scan-reviewer` on the diff for tasks 1–2 and fix what it finds.
- [ ] **Step 6: Commit.**
```bash
git add src/features/gate
git commit -m "feat(gate): refuse replaced printed tickets online and offline"
```

> **Release checkpoint:** tasks 1–2 can ship on their own in a TestFlight build. The owner turns on `TICKET_SHARING_ENABLED` only once this build is what gate staff are using.

### Task 3: Share API calls and the bookings data

**Files:**
- Create: `src/features/customer/schemas/ticketShares.ts`, `src/features/customer/api/ticketSharesApi.ts`
- Modify: `src/features/customer/schemas/bookings.ts` (`EVENT_BOOKING_COLUMNS` embed adds `holder_id` only, because the print key is server-only; `eventTicket`; `mineEventRow` tickets add `holder, print_url, shared_to, pending_to`; `mineBody` adds `received_tickets`), `src/features/customer/domain/tickets.ts`, `src/features/customer/domain/myBookings.ts`, `src/features/customer/hooks/useMyBookings.ts`, `src/features/customer/offline/wallet.ts`, `src/features/customer/hooks/customerKeys.ts`, `src/features/customer/domain/actionOutcome.ts`
- Test: `src/features/customer/api/__tests__/ticketSharesApi.test.ts` (uses `fakeRequester`), `src/features/customer/domain/__tests__/tickets.test.ts`, `myBookings.test.ts`, `actionOutcome.test.ts`, `src/features/customer/offline/__tests__/wallet.test.ts`

**Interfaces:**
- **API (`ticketSharesApi.ts`)**, each returning `Promise<Result<…, ApiError>>`:
  - `shareTicket(c, ticketId: string, email: string)` → `TicketShare`
  - `cancelShare(c, ticketId: string)` → `{ ok: true }`
  - `listShares(c, direction: 'incoming' | 'outgoing', signal?)` → `TicketShare[]`
  - `respondShare(c, shareId: string, accept: boolean)` → `{ status: 'accepted' | 'declined'; ticketId?: string; bookingId?: string }`
- **`TicketShare`:** `{ id, ticketId, bookingId, status: 'pending'|'accepted'|'declined'|'cancelled'|'expired', createdAt, decidedAt: string|null, toEmail: string|null, fromName: string|null, ticket: {type, index, seat: string|null}, event: {id, title, eventDate, location} }`.
- **Outcome mappers (`actionOutcome.ts`):**
  - `shareOutcome(r)`: refusals are `noAccount | self | notEligible | alreadyUsed | sharingClosed | pendingExists | tooManyPending | forbidden`.
  - `respondOutcome(r)`: refusals are `gone | sharingClosed | alreadyUsed | senderChanged`.
  - `cancelShareOutcome(r)`: the refusal is `notPending`.
  - All three use the existing `outcome()` for transient errors and 429.
  - `cancelOutcome`, `transferOutcome` and `refundOutcome` gain the refusal `hasSharedTickets`.
- **Query keys:** `customerKeys.shares(userId, direction)`.
- **Ticket data:**
  - `TicketView` adds `printUrl: string` and `away: { to: string; state: 'sent' | 'pending' } | null`.
  - `ticketsOf(row, outgoing?: readonly TicketShare[])` fills `away` from `shared_to`/`pending_to`, or from the outgoing pending shares when the row came from the database (RLS) read.
  - `ownTickets(views)` drops `away.state === 'sent'`, for the pager and the wallet.
  - `printUrl` is the server's `print_url` (validated as `https://bookhushly.com/t/<uuid>` with an optional `?k=<32 hex>`) when present, else `staticTicketUrl(id)` (unchanged). When the database read is the main source, `print_url` is merged in from the `/api/bookings/mine` call the hook already makes.
- **Received tickets:** `MyBooking` (event) adds `received: { fromName: string } | null`, and `fromReceived(group)` maps one `received_tickets` entry.
  - `useMyBookings` always merges the `received_tickets` from `/api/bookings/mine`. When the database read is the main source, it still makes the `/api/bookings/mine` call to get them.
  - The database read can't see received tickets, because RLS only shows a booking to its buyer.
- **Wallet:** wallet ticket entries store `printUrl` (it holds the key: the wallet is already in secure storage, and the key is never logged), and only `ownTickets` are saved.

- [ ] **Step 1: Write the failing tests.**
  - The API: the happy path for all four calls, every server code, 429, 503, a malformed body (`validation`), and the email sent trimmed and lowercased.
  - `ticketsOf` marks pending and sent.
  - `ownTickets` drops sent tickets.
  - `ticketsOf` uses `print_url` when present and the bare URL when not; a `print_url` on another host or with a malformed `k` is rejected by the schema.
  - `fromReceived` carries no contact fields.
  - `wallet drops tickets held by someone else`.
  - `shareOutcome` maps 404 `no_account` to `noAccount`, and 503 to `uncertain`, never to a refusal.
- [ ] **Step 2: Run them.** Run `npx jest src/features/customer/api src/features/customer/domain src/features/customer/offline`. Expected: FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run the customer tests and the typecheck.** Run `npx jest src/features/customer && npx tsc --noEmit`. Expected: PASS.
- [ ] **Step 5: Commit.**
```bash
git add src/features/customer
git commit -m "feat(customer): ticket share API, received tickets and printed urls"
```

### Task 4: Send a ticket to a friend

**Files:**
- Create: `src/features/customer/ui/ShareTicketSheet.tsx` (enter an email, review, send; modelled on `TransferSheet` and `TransferReview`), `src/features/customer/hooks/useTicketShares.ts`
- Modify: `src/features/customer/ui/TicketList.tsx` (a row action and the pending or sent state), `src/features/customer/screens/BookingScreen.tsx` (wiring), `src/features/customer/ui/actionText.ts` (notices)
- Test: `src/features/customer/ui/__tests__/ShareTicketSheet.test.tsx`, `src/features/customer/ui/__tests__/TicketListShare.test.tsx`

**Interfaces:**
- **Consumes:** task 3's API, mappers, keys and `TicketView.away`.
- **Produces:**
  - **`useShareTicket(userId, ticketId)`** → `{ state, send(email), recheck, reset }`. It uses `useAction` and `unsettled`. On `done` it invalidates `bookings` and `shares(outgoing)`.
  - **`useCancelShare(userId, ticketId)`** → `{ state, cancel }`.
  - **`useSharingAvailable(userId)`** → `boolean`: false when `listShares('outgoing')` returns `notFound`, or while it's loading.
  - **`TicketList` props** add:
    - `onSend?: (t: TicketView) => void`
    - `onCancelSend?: (t: TicketView) => void`
    - `canSend: (t: TicketView) => boolean`

    `canSend` is true when sharing is available, the ticket isn't admitted, `away === null`, the booking isn't one the user received, and it's before the cutoff.
  - **Cutoff:** `sharingCutoff(eventDate: string): number` (ms) in `domain/tickets.ts`, equal to `Date.parse(eventDate) - 2 * 3_600_000`. The server's `sharing_closed` stays the authority.
  - **The sheet:**
    - It refuses the user's own emails client-side, like `ownEmails` in `TransferSheet`.
    - Its review line is "Send Ticket {n} · {type} to {email}?".
    - The send button is the violet primary.

- [ ] **Step 1: Write the failing tests.**
  - `no_account keeps ticket and shows copy`: the exact no-account copy appears and the row is still "Valid".
  - `pending row shows Waiting for and Cancel send`.
  - `sent ticket shows Sent to and no send action`.
  - `send hidden when sharing unavailable`.
  - `send hidden after cutoff`.
  - `lost send answer rechecks outgoing shares`: `shareTicket` returns `network`, then `listShares` shows pending, so the UI shows pending and never an error.
- [ ] **Step 2: Run them.** Run `npx jest src/features/customer/ui/__tests__/ShareTicketSheet.test.tsx src/features/customer/ui/__tests__/TicketListShare.test.tsx`. Expected: FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run the customer tests and the typecheck.** Run `npx jest src/features/customer && npx tsc --noEmit`. Expected: PASS.
- [ ] **Step 5: Commit.**
```bash
git add src/features/customer
git commit -m "feat(customer): send a single ticket to a friend"
```

### Task 5: Incoming requests, accept and decline, notifications

**Files:**
- Create: `src/features/customer/ui/IncomingShares.tsx`
- Modify: `src/features/customer/hooks/useTicketShares.ts`, `src/features/customer/screens/BookingsScreen.tsx` (the section at the top), `src/shared/push/pushTarget.ts`, `src/app/_layout.tsx` (`openPush`), `src/features/customer/domain/notificationTarget.ts`
- Test: `src/features/customer/ui/__tests__/IncomingShares.test.tsx`, `src/shared/push/__tests__/pushTarget.test.ts`, `src/features/customer/domain/__tests__/notificationTarget.test.ts`

**Interfaces:**
- **Consumes:** task 3's `listShares` and `respondShare`.
- **Produces:**
  - `useIncomingShares(userId)` → the pending `TicketShare[]`. It polls with `staleTime` 30 s and refetches on focus.
  - `useRespondShare(userId, shareId)` → `{ state, accept, decline, recheck }`. On `done` it invalidates `bookings` and `shares`.
  - `PushTarget` adds `{ kind: 'ticketShare'; shareId: string }`, read from `data.ticket_share_id` (a UUID) when `type` starts with `ticket_share_`.
    - `ticket_share_received` routes to `/bookings` with the param `share=<id>`, which scrolls to and highlights the request.
    - `ticket_share_accepted` and `ticket_share_declined` route to the booking (`booking_id`).
  - `notificationTarget` does the same for in-app notifications.

- [ ] **Step 1: Write the failing tests.**
  - It renders "{name} sent you a ticket for {event}" with Accept and Decline.
  - On accept, the request leaves the list and the bookings query is invalidated.
  - `lost accept answer rechecks shares`: `respondShare` returns `timeout`, then `listShares` shows it accepted, so it shows accepted and never an error.
  - `sharing_closed` shows the cutoff copy.
  - `pushTarget` maps `ticket_share_received`, and ignores a non-UUID id.
- [ ] **Step 2: Run them.** Run `npx jest src/features/customer/ui/__tests__/IncomingShares.test.tsx src/shared/push src/features/customer/domain/__tests__/notificationTarget.test.ts`. Expected: FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run the tests and the typecheck.** Run `npx jest src/features/customer src/shared/push && npx tsc --noEmit`. Expected: PASS.
- [ ] **Step 5: Commit.**
```bash
git add src/features/customer src/shared/push src/app/_layout.tsx
git commit -m "feat(customer): accept or decline tickets sent by friends"
```

### Task 6: Received tickets on screen, guarded actions, docs and verify

**Files:**
- Modify: `src/features/customer/hooks/useBooking.ts` (for an event id the database read can't see, fall back to the received group in the `useMyBookings` data), `src/features/customer/screens/BookingScreen.tsx` (a received booking shows "From {name}" and no manage section), `src/features/customer/screens/TicketsScreen.tsx`, `src/features/customer/ui/TicketCard.tsx` (the printed fallback uses `staticTicketUrl(ticket.id, ticket.printVersion)`), `src/features/customer/domain/bookingActions.ts` (`bookingActions()` hides transfer, cancel and refund when any ticket has `away`), `src/features/customer/ui/actionText.ts` (`hasSharedTickets` notice: "Some tickets on this booking belong to friends now, so it can't be changed."), `docs/BACKEND_STATUS.md` (record the verified contracts in §2b style, and mark §9 item 30 done on the web side)
- Test: `src/features/customer/screens/__tests__/BookingScreenReceived.test.tsx`, `src/features/customer/ui/__tests__/TicketCard.test.tsx`, `src/features/customer/domain/__tests__/bookingActions.test.ts`

**Interfaces:**
- **Consumes:** tasks 3–5.
- **Produces:** no new exports beyond those listed.

- [ ] **Step 1: Write the failing tests.**
  - A received booking renders its tickets and has no Manage section.
  - `received ticket fallback uses its print url`: offline, the friend's ticket QR value equals the server's keyed `print_url`.
  - `bookingActions` hides transfer, cancel and refund when one ticket is sent.
  - A 409 `has_shared_tickets` on cancel shows the notice, never "couldn't cancel, try again".
- [ ] **Step 2: Run them.** Run `npx jest src/features/customer`. Expected: FAIL.
- [ ] **Step 3: Implement,** and update `docs/BACKEND_STATUS.md`.
- [ ] **Step 4: Run `/verify`.** It runs `tsc`, lint, the full jest suite and expo-doctor, plus `rn-code-reviewer`, `ux-design-reviewer`, `mobile-security-reviewer` and `offline-scan-reviewer`. Expected: everything passes; fix any findings.
- [ ] **Step 5: Commit.**
```bash
git add src/features/customer docs/BACKEND_STATUS.md
git commit -m "feat(customer): received tickets, guarded booking actions and docs"
```
