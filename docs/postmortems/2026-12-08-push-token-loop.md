# Postmortem: "Too many tries" on a single tap (push-token loop)

**Date:** 2026-12-08 · **Found in:** TestFlight build 11 (iOS), reproduced in a Debug build on the Simulator
**Impact:** any signed-in customer with push permission flooded `POST /api/push/expo-token` (~170 requests/s). That spent the account's shared `user` rate-limit budget (30/min), so booking create (`/api/bookings/hotel|apartment`) answered **429** and the app showed "Too many tries. Wait a moment, then try again." after one tap.

## Root cause

`usePush` (`src/shared/push/usePush.ts`) registers the push token and then re-registers on `Notifications.addPushTokenListener`. Registering calls `getExpoPushTokenAsync()`, and fetching the token **fires that same listener**:

```
register() → getExpoPushTokenAsync() → push-token event → listener → register() → …
```

The loop never stopped while the user was signed in.

## Why it was hard to see

1. **The symptom was far from the cause.** The bug was in push notifications; the error showed in booking. The web's `user` tier (`lib/rate-limit/tiers.js`) is one budget per account shared by booking create, `/api/bookings/mine`, notifications, push-token routes and others, so any of them can starve the rest.
2. **The loop was silent.** Registration ignores its own failures (correct for a background task), so nothing surfaced in the UI.
3. **The server didn't treat it as an error.** The proxy's limiter (`proxy.js`) answers 429 before the route runs, so the route's error logs showed nothing.
4. **The tests couldn't catch it.** `usePush.test.tsx` mocks the listener and fires it by hand; it never modelled "fetching the token fires the listener".
5. **It only happens with a real push token:** the Simulator and real phones, not Jest.

## How it was found

| Step | Action | Result |
|---|---|---|
| 1 | Traced the wording in the app | Shown for HTTP 429 (also, separately, reused for an event's 409 `in_progress`) |
| 2 | Read the stay-booking flow | For stays, it's a real 429 |
| 3 | Read the web limiter | Shared per-account budget of 30/min, the key fact (read past at the time) |
| 4 | Theorised: per-IP fallback on a phone hotspot, Vercel firewall, Supabase limits | All plausible, none observed: **the disconnect** |
| 5 | Checked Vercel logs | Nothing; wrong layer |
| 6 | `curl` probe of the API | Limiter healthy from that connection; not the app's traffic |
| 7 | **Dev-only request tracing in the API client**, Debug build in the Simulator | 3,430 calls to `/api/push/expo-token` in ~20 s (3,406 refused with 429). Root cause in under a minute. |
| 8 | Fix with failing tests first | See below |
| 9 | Re-measure | 1 call in 45 s |

**The lesson:** steps 3–6 reasoned about where a 429 *could* come from instead of observing *which request* got it. One log line per request ended it.

The same pattern happened earlier with the password field that typed from the right. Two guesses (alignment, line height) failed; the owner's screen recording showed Arabic letters, and the cause (an Arabic keyboard on the field's default keyboard type) was obvious from it.

## Fix

- `src/shared/push/registration.ts`: `register()` is **single-flight**; a call while one is running shares its promise.
- `src/shared/push/usePush.ts`: the token listener re-registers **only when the token value changed**.
- Tests: `registration.test.ts` ("one register at a time") and `usePush.test.tsx` ("ignores a token event that repeats the same token"), both confirmed failing before the fix.
- `src/shared/api/client.ts`: **dev-only** response tracing (method, path without query, status, `x-ratelimit-*`, `x-vercel-mitigated`, `x-vercel-id`) through `log.debug`, which never prints in production.

Until the fixed build ships, force-quitting the app stops the loop on a phone.

## Checklist for the next "too many" / unexplained failure

1. Which exact request failed, and what did it send and receive? Get that before any theory.
2. Which layer produced the error: app, proxy or limiter, firewall, route, or database? Each logs somewhere different, or nowhere.
3. Is the limit shared? The culprit may be a different feature from the one showing the error.
4. What runs in the background: polling, listeners, retries, push registration, timers?
5. Can you count it? Requests per minute per route settles most arguments.
6. "Nothing in the logs" usually means the wrong layer, not that nothing happened.
7. Do the tests model how the real library behaves? A mock quieter than reality hides loops.
