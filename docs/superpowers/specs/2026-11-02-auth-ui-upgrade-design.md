# Auth UI upgrade and app-wide type change: design

**Status (2026-11-29):** implemented, PR #12 (merged 2026-11-17).

Date: 2026-11-02. First section of the "major UI upgrade", which proceeds section by section.

Approved mockups are throwaway HTML in `.superpowers/brainstorm/88157-1793625619/content/` (gitignored): `signin-style.html` (welcome and S1 sign-in), `auth-set.html` (other auth screens, keyboard state; apply the type from column B, not its 700 headlines) and `font-weight-test.html` (column B is the type recipe).

## Why

The owner finds the current UI bland, unprofessional and demo-like. Today's welcome screen is a text title, an illustration and two buttons, and the forms are plain pages. The owner also found the previous sans plus Source Serif "off" next to the sites Nigerian customers use, which set in clean neutral sans-serifs (Tix.africa: Avenir; Booking.com, Paystack, Travelstart: system font; Airbnb: Cereal).

Bookhushly sells events, serviced apartments and hotels, so the auth section should not read as belonging to one category.

**Success:** the auth screens look like a premium, shipped consumer product; a person sees that Bookhushly covers all three categories before signing in; nothing about how auth behaves changes.

## Goals

1. Redesign the six auth screens: welcome, sign in, sign up, email code, forgot password, new password.
2. Replace the app's typefaces with Hanken Grotesk everywhere.
3. Record the new type and imagery decisions in the docs so later sections build on them.

## Non-goals

- Redesigning any other section. Gate, receptionist and customer screens change only by inheriting the new font.
- Changing the web. It stays on the previous sans and Source Serif 4 unless the owner says otherwise, so app and web fonts differ for now.
- Changing the colour palette. Violet `#7C3AED` and ink `#1A0D4D` match the web and stay.
- Dark mode, social sign-in, a staff-specific entry point.
- `DeleteAccountScreen`, which is not part of this flow. It inherits the font only.

## Anti-goals

- Any behaviour change to auth beyond the two new back buttons: validation, error copy and taxonomy, retry and cooldown rules, existing navigation targets, session handling, and the transient-failure-is-not-a-refusal rule all stay exactly as they are.
- A form whose fields or button get hidden by the keyboard or by large OS text sizes.
- Decorative gradients, glows, chips or badges. The one allowed gradient is the legibility fade described below.
- Photos that look like Bookhushly inventory. These are brand imagery only and never appear as listings (DESIGN_SYSTEM §6).

## Decided by the owner

### Type: Hanken Grotesk, "recipe B"

Hanken Grotesk replaces both the previous sans and Source Serif 4 across the whole app. There is no serif any more.

| Role | Weight | Letter spacing |
| --- | --- | --- |
| Headlines (all `display*`, `hero`) | 600 | about -2% of size |
| Field labels | 500 | 0 |
| Buttons and text links | 600 | 0 |
| Body and input text | 400 | 0 |

Claude's call: the 500 weight applies to form field labels only, through a new field-label variant used by `Input` and the field components. The shared `label` variant stays 600, because `TextLink`, gate controls and receptionist sheets also use it and those screens should change only by inheriting the font. Other variants keep their current sizes and weights unless a row above says otherwise.

### Welcome: E2, full-bleed

The photo fills the whole screen edge to edge. Stacked at the bottom, over a dark fade: headline "Events, stays and hotels across Nigeria.", subline "Find it, book it, pay in naira.", a white "Create account" button, a white "Sign in" text link, and the terms line. The white Bookhushly wordmark sits at the top left (the owner pointed to the web's logo files; `web/public/logo-wordmark.png` recoloured white is what the mockup used).

### Forms: S1, sheet over the photo

Each form screen shows a photo band at the top with a white rounded sheet overlapping it. The sheet holds a left-aligned headline, the existing sub-copy, the fields and a violet main button. A round back button sits on the photo on sign in, sign up, email code and forgot password. `NewPasswordScreen` keeps its X (cancel) rather than a back arrow.

**Back buttons on sign up and email code are new** and the owner approved them; they are the one deliberate navigation addition. Both go back to the previous screen, as the gesture or hardware back does.

**The photo is continuous (owner's decision).** Whichever photo is showing on Welcome when the person taps stays in place, and the sheet slides up over it. This needs the current photo shared across the auth routes and a custom transition in `src/app/(auth)/_layout.tsx` instead of the default stack push. Moving between form screens keeps the same photo too. A form reached without passing through Welcome, such as a deep link into new password, uses a default photo. Under Reduce Motion, the sheet appears without sliding.

### Images

Free, licence-clean placeholder photos (Unsplash), bundled in the app and not hot-linked. They live in one folder with a list of where each came from, so the owner can swap the files later without touching code.

### Accepted from the mockup review

The owner said "this is good" to these, which were proposed by Claude:

- The photo band gets shorter as forms get longer: sign up shortest; email code, forgot and new password taller; sign in in between.
- When the keyboard opens, the photo moves away so the fields and main button stay visible.
- All five password rules stay visible on sign up. The sheet scrolls on smaller phones.
- The email code shows six separate boxes. `CodeField` already renders this over one hidden one-time-code input, so paste and autofill keep working. `ClaimSheet` in the customer section shares it, so any restyling reaches that screen too.
- The main button is white on the photo and violet on forms.
- The welcome photo slowly cycles through an event, an apartment and a hotel.
- The font change reaches gate and receptionist screens now.

## Constraints

- **Font files, native rebuild:** fonts are embedded by the `expo-font` config plugin in `app.json`, so this change requires a new dev build and store build. An OTA update cannot deliver it. Static files only, one family name per weight, never `fontWeight` (`src/shared/theme/fonts.ts`, DESIGN_SYSTEM §3). Package: `@expo-google-fonts/hanken-grotesk`, installed with `npx expo install`. The iOS PostScript name pattern is `HankenGrotesk-SemiBold`.
- **Verified font facts:** the static files have ẹ ọ ị ụ, Ẹ Ọ and the combining marks, but **no ₦ and no ṣ/Ṣ**, so those characters fall back to the system font. Digits are all 560 units wide in 400, 500 and 600, so numbers are already tabular even though the font has no `tnum` feature; `tabular` is harmless and gate counters and timers won't jitter.
- **Motion:** only transform and opacity via Reanimated, durations from motion tokens, and every animation reads `useMotionTier()` (`.claude/rules/motion.md`). Under OS Reduce Motion the welcome photo must not cycle. It also stops when unfocused or backgrounded.
- **Images:** `expo-image` with explicit size and `contentFit`. Keep bundled photos small: the app is used on low-end Android phones.
- **Accessibility:** white text must stay readable over every welcome photo, so the fade must carry the contrast rather than the photo. Touch targets at least 44 pt, min text 12 px, No new caps on OS font scaling; the existing per-variant `maxScale` values stay (Claude's call), and the sheet must cope with them. All controls keep their current accessibility labels and roles.
- **Project rules:** tokens only (no raw hex), hooks reject `fontWeight`, animated layout props and cross-feature imports. Before any Expo API use, check SDK 57 docs. Existing screen tests keep passing; tests that assert font family names (`src/features/customer/screens/__tests__/CheckInCodeScreen.test.tsx:58`) are updated to the new names.

### Claude's calls on the email code screen

`CodeScreen` keeps `autoFocus`, so the keyboard opens on arrival as it does today and one-time-code autofill stays one step away. The photo band is therefore mostly seen while the keyboard is closed, and the entry transition must handle the photo leaving straight away.

## Must check on a real device

1. **₦ next to Hanken digits.** It shows in prices in the customer section. If the mismatch is ugly, report it to the owner rather than deciding silently; options are "NGN" text or a custom-drawn ₦.
2. Recipe B at phone size. The owner chose it on a laptop browser, which draws type heavier than a phone.
3. The sheet with the keyboard open on a small Android phone and at large OS text size.
4. Layout fallout from the new font across gate, receptionist and customer screens: truncation, wrapping and button fit, since Hanken's widths differ from the previous sans's. Gate outcome screens are the priority.

## Docs to update

`CLAUDE.md` (Design section), `docs/DESIGN_SYSTEM.md` (fonts row, type table, §3 font notes, glyph gap, D7, D8 and the serif rules, plus a line allowing the photo legibility fade), `docs/MOBILE_APP_REQUIREMENTS.md` §1.3 type line, `.claude/rules/design-system.md`, `.claude/rules/components-ui.md` and `.claude/agents/ux-design-reviewer.md`. `docs/ENGINEERING_STANDARDS.md` where it names the fonts. Dated plans and specs stay as written.

Hanken Grotesk's lack of ₦ and ṣ/Ṣ reverses the earlier reason for choosing the fonts. Record that the owner made this choice deliberately, and why.

## Left to the builder

- How to build the fade without breaking rules. `expo-linear-gradient` is not installed; a bundled PNG overlay or a dependency are both acceptable. Verify against SDK 57 docs.
- Whether the photo-and-sheet layout is a new shared component (likely, `src/features/auth/components/` since only auth uses it now) and how the keyboard behaviour is implemented, within the motion rules.
- Exact band heights, sheet radius (DESIGN_SYSTEM `r4` is a good start), cycle timing and transition, and which placeholder photos, as long as all three categories are covered.
- The `notice="accountDeleted"` banner on Welcome must stay and stay readable on the photo; the builder picks its placement.
- Removing the now-unused previous sans and Source Serif packages and font files, and the `welcome` illustration if nothing else uses it.

## Changes after the 2026-11-02 critique (owner approved)

Welcome only: headline 36/40 (`displayMd`) and subline 18/26 at 500 (`lead`); spacing headline, 12, subline, 32, main button, 12, second button, 24, legal; "Sign in" becomes the white outline button; Terms and Privacy links are underlined over the photo; headline, subline and actions enter one after another with a small fade and lift, skipped under Reduce Motion. Hotel placeholder swapped for a brighter photo with its subject in the top half. The top fade holds full strength past the status bar and logo, then eases out, so both read on any photo.

Rejected from the critique because they conflict with owner decisions or the code: Fraunces or Plus Jakarta Sans (banned list), amber or terracotta buttons (violet is the brand), blurhash (photos are bundled), larger buttons on this screen alone (48 pt and 12 pt radius are app-wide).

Browsing without an account was accepted as the **next project**, separate from this one.

## Onboarding pass, 2026-11-13 (owner approved)

Benchmarked on Mobbin (iOS) against Nike, IHG, Airbnb, Expedia, Trainline, GetYourGuide, American Airlines, StubHub, Eventbrite, Meetup and Luma. The shared pattern: a logo-only opening screen on a brand colour, then a choice screen, then plain forms (9 of 11 have no photo behind the form).

- **Type rule for every onboarding screen.** Headline 600 (36 on Welcome, 32 on forms); reading text 400 (18 subline on Welcome, 16 on forms); actions 600 at 16 (buttons and every standalone link, through `TextLink size="lg"`); fine print 14 at 400 with 14/600 links (terms line, the spam hint). Two weights only: read 400, tap 600. Nothing at 12. `lead` drops from 500 to 400. Links inside the terms line sit as words (`TextLink inline`).
- **Opening screen (new).** The native splash is violet `#7C3AED` with the white mark (`assets/images/brand-mark-white.png`, 88 pt). On a cold start that lands on Welcome, `BrandIntro` carries the same picture on, holds 400 ms, then the mark grows slightly as the layer fades out over the photo. Once per launch; never when the launch landed elsewhere, so gate and receptionist starts are not delayed. Under Reduce Motion it holds, then goes without moving.
- **Welcome becomes a short onboarding (after IHG).** Three slides, one per photo: the overview on the hotel photo, then events, then apartments. Words swipe in a pager; the photo behind follows the same store (`useWelcomeSlide`). It advances every 6 s and stops for good once the person swipes or steps with a screen reader. Dots are one adjustable control ("Slides, 1 of 3"). Buttons, the browse link and the terms line stay fixed. Only the slide on screen is read out. This replaces the photo-only cycle.
- **Logo on every step.** On Welcome it moves out of the top corner into the bottom block, 40 pt, above the slide text. Every form sheet has it small (24 pt, ink) centred in the header row beside the back button.
- **Forms are a plain sheet.** Supersedes the S1 photo band and its heights: the white sheet rests 12 pt below the safe area over the dimmed Welcome photo (iOS page-sheet look), with no band to shrink when the keyboard opens. Form behaviour is unchanged.
- **Not copied:** IHG's uppercase, centred headlines (sentence case and no centred heroes stay).

Open: the app icon is still Expo's template; the logo exists only as small PNGs (170 px mark, 319 px lockup), so an SVG or large master is needed before a store build.

### Second onboarding pass, 2026-11-13 (owner approved: "all four, colour app-wide")

Benchmarked on Booking.com, Nike, IHG, Airbnb, Eventbrite and Meetup.

1. **Buttons:** full pill, 52 tall, label 16/500 (new `button` variant), 1 px outlines. Standalone links use the same 16/500.
2. **Type:** `displaySm` 28/34 at 500 (form headlines), `displayMd` 34/40 at 500 (Welcome), both about −2.5%. Supersedes recipe B for these two; larger display variants keep 600.
3. **Logo:** the mark alone (28 pt, ink) heads the form sheets; the full lockup stays on Welcome; the opening screen shows the mark.
4. **Colour, app-wide:** neutral ink `#141414`, greys `#474747` / `#6B6B6B`, borders `#8C8C8C` / `#E5E5E5`, wash `#F2F2F2`, canvas `#F7F7F7`; links ink and underlined. Violet stays for the primary action and selected state. Supersedes the violet-tinted neutrals and the "ink matches the web" choice; the web keeps its own values.
5. **Terms line** moved from Welcome to the Sign in and Create account sheets, where the agreement happens.
6. **Correction, 2026-11-14:** button labels are 17/**600**, not 500. Measured stem thickness (capital I, relative to cap height): Hanken 500 0.146, Hanken 600 0.166, Helvetica Neue Medium 0.175. Matching Nike means matching stroke, not the weight number. Standalone links stay 17/500 (`linkLg`), one step quieter than buttons.

### Forms after Airbnb, 2026-11-14 (owner asked for one close reference)

Survey of 13 apps' field titles: inside the box 8 (Airbnb, Hyatt, Expedia, Agoda, Eventbrite, StubHub, IHG, Nike), placeholder only 2, above the box 3. Reference chosen: **Airbnb** (stays and experiences, best-in-class forms). Taken from it: field title inside the box (rests as the placeholder, moves up and shrinks to 13 when focused or filled), 58 tall fields, black focus border, 24 side margins, about 32 between sections, helper text 8 under its field. Not taken: its centred headline (ours stays left-aligned).

- Shared `Input` changed app-wide (gate fields stay 64 tall via `fieldHeight`); search boxes show no title, only a placeholder (`hideLabel`).
- The old title-above-box gap was 4 pt (`s2`), which read as cramped.
- Form subline uses a named `subtitle` style, 18/26, under the 30 headline.
- The logo mark moves out of the header row to sit left-aligned above the headline at 40 pt (Nike, IHG and Eventbrite place theirs this way), 20 above the headline.

### Notifications primer, 2026-11-14 (owner: "safe to turn it on", not in production yet)

Benchmark: 7 of 10 apps (Viator, Booking.com, IHG, Turo, Tripadvisor, Airbnb, ClickUp) show their own screen before the system prompt, all with "Not now", all after sign-in rather than on a splash. The OS prompt shows only once per app, so it is spent only on a yes.

- Shown once per device (`bh.notifPrimer`, plain storage), after the first-run tour, to a signed-in customer only; never to someone browsing, gate staff or receptionists; only while the OS permission is still unanswered.
- `NotificationPrimerScreen`: headline "Stay on top of your bookings", what arrives (confirmations, payments, check-in and event reminders: all things the backend already sends), two made-up sample notifications, "Turn on notifications" (violet) and "Not now".
- "Turn on" closes the primer, then calls `requestNotificationPermission` (Android 13+ gets a `default` channel first, per SDK 57 docs). Permission only: no push token is registered until BACKEND-REQ-5.
- Supersedes FR-1.10's "asked in context, not here".

### Motion pass, 2026-11-14 (expo-animation skill rules)

- **Press:** the whole control scales to 0.97 (fill, border and label together), 100 ms in and 180 ms out, ease-out, on the UI thread. Before, only the label shrank inside a still pill. `pressRetentionOffset` 16.
- **Form sheet:** rises on the iOS sheet curve (0.32, 0.72, 0, 1) over 420 ms; the photo dims on the same curve and length. A sheet opening over another sheet stays in place and cross-fades its content (180 ms) instead of rising again. Back to Welcome slides the sheet down (300 ms) before the route changes.
- **Fields:** the title starts moving in the focus handler (same frame as the tap), ease-out, and the box keeps one size when the border thickens.
- **Opening:** native splash (violet, mark 56 pt) → identical in-app layer, which hides the splash once drawn → hold 350 ms → the mark lifts to 1.06 and fades (300 ms) → the violet dissolves (480 ms, from +120 ms) → Welcome's logo, words and actions rise in, 100 ms apart, as the violet is half gone. No ease-in anywhere. Root screens don't animate on this launch, the loading view is the same violet and mark, and the app window background is violet, so no frame of grey or a sliding card shows between them.
- **Reduce Motion:** no movement: the intro holds then goes, the sheet appears in place, presses don't scale.

### Notifications primer, second pass

After IHG and Viator: a phone in ink showing the event photo as a lock screen ("Saturday 9:41"), cropped at the bottom; two notifications arrive one after another (a first-time screen, so it earns a little delight). Headline "Know before you go".
