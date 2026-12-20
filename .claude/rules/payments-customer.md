---
paths:
  - "src/features/customer/**"
  - "src/features/vendor/**"
---
# Customer flows, vendor money and payments

- Customer scope: hotels, apartments, events (v1), request-for-quote car rental, logistics and security (Phase 6, 2026-11-23), and trip planning (PRs #26/#27). The three request-for-quote services go through one set of hooks (`src/features/customer/hooks/rfqKinds.ts`): never copy the payment or lost-answer logic per service. No wallet payment (410 by design). RFQ writes go through the web's `/api/{car-rental|logistics|security}/requests…` routes only, never server actions or table writes.
- Trips are the one place the app writes tables directly: `trips` / `trip_services` under own-row RLS (`api/tripsDb.ts`), as the web does. Nothing there moves money; a booking joins a trip only by sending `trip_service_id`, which the server validates and may drop.
- Prices come from the server; send selections only. Signed-out people can browse, Select and see the total; booking and paying require an account (no booking create without a session), asked for in a sign-in sheet at Continue/Save (`2026-11-03-browse-without-account-design.md`). The web still allows guest checkout.
- Payments: Paystack and crypto via `expo-web-browser` (`openAuthSessionAsync`). **The redirect is never proof of payment** — confirm via `/api/payment/status/{reference}` / verify, poll with backoff, survive app kill and resume by reference, never double-charge on retry. Crypto shows its full lifecycle (waiting/confirming/partially_paid/expired/failed/finished), never "instant".
- Rotating ticket code only with `customer_id` (holder), refresh ~28 s, fall back to the static code with a notice when offline; cache ticket details for offline viewing; prevent screen capture on rotating-code screens.
- Vendor money (`src/features/vendor/`): balances, held amounts and fee rates come from the server; never compute a payout or fee and show it as fact. There is no vendor withdraw: web #274 retired it (Bookhushly pays the wallet out to the vendor's default payout account, read from `GET /api/wallet/bank-accounts`; no in-app bank capture), and a 409 `auto_payout`/`manual_payout_admin` is a refusal in plain words, never "couldn't reach". Send-quote carries a client idempotency key minted once per intent and reused on every retry of it (held for the open quote in `src/features/vendor/hooks/useVendorRequests.ts`), never re-minted on retry; a lost answer re-reads before offering to try again. A quote's amount is the vendor's own input, sent as is; the server decides what's charged.
- Many flows are blocked on web work (BACKEND_STATUS §7, §9): check before building; don't work around with server actions or admin keys.
