# Design system

Researched 2026-10-04. **Light UI only.** Brand/direction is owner-settled (requirements §1.3); everything marked **PROPOSED** is a recommendation awaiting the owner — see §11. Contrast ratios were computed from the WCAG 2.2 relative-luminance formula. **[V]** = checked against a fetched source or the web code; **[U]** = not verified. Motion rules live in `docs/MOTION.md`.

## 1. Existing web tokens (mobile matches these unless §11 says otherwise)

Read from `../web/tailwind.config.js`, `app/globals.css`, `app/layout.js`.

| Token                       | Web value                                                                                                         |
| --------------------------- | ----------------------------------------------------------------------------------------------------------------- |
| Primary                     | `#7C3AED`                                                                                                         |
| Violet ramp 50→950          | `#F4F1FF #EBE5FF #D9CEFF #BEA6FF #9F75FF #8B5CF6 #7C3AED #6D28D9 #5B21B6 #4C1D95 #2E1065`                         |
| Ink                         | `#141414` (neutral since 2026-11-13; was violet-tinted `#1A0D4D`, still the web's)                                                                                                         |
| Tint / secondary            | `#F0EDF8`                                                                                                         |
| Border / input              | `#E0DBF0` (0.5 px)                                                                                                |
| Muted text                  | `#6B6987` (5.26:1 on white)                                                                                       |
| Radius base                 | 12 px (sm 8, md 10, lg 12, 3xl 16)                                                                                |
| Type scale (px/line-height) | 12/16, 14/20, 16/24, 18/28, 20/28, 24/32, 32/40, 40/48, 48/56, 64/68, 80/84 (display sizes use negative tracking) |
| Fonts                       | Hanken Grotesk (static 400, 500, 600) for everything; Nunito 700 for warm headings only (§3). |
| Shadows                     | one quiet system: soft / medium / hard                                                                            |
| Skeleton                    | shimmer 1.5 s, shown only after 150 ms, none under reduced motion                                                 |

`#F8F7FB` does **not** exist on web (web canvas is white) — it is a mobile-only addition (D2). The web "70/20/10" is: ~70 % neutral surface, ~20 % graphite/ink (text, headings, borders), ~10 % violet reserved for the one thing to act on (`web/docs/ui/dashboards.md`, commit `b78fff6d`).

## 2. Spacing — 8 pt grid (owner, 2026-12-22)

Every spacing and component size is a multiple of 8, with **4 as the only half-step** (icon beside its label, a title over its subline). The old off-grid steps `s1` 2, `s4` 12 and `s6` 20 were removed on 2026-12-22 and every use rounded **up** to `s2`, `s5` and `s7` (rounding up keeps the room the owner asked for on 2026-11-15). Keys keep their names so the remaining steps read the same.

| Token | px  | Use                                             |
| ----- | --- | ----------------------------------------------- |
| `s2`  | 4   | half-step: icon↔label, title↔subline            |
| `s3`  | 8   | inline gaps, chip padding, stack within a group |
| `s5`  | 16  | **screen gutter**, card inset, default stack    |
| `s7`  | 24  | roomy card inset, between groups, modal inset   |
| `s8`  | 32  | between groups on a form                        |
| `s9`  | 40  | **between sections** on customer pages          |
| `s10` | 48  | hero padding, sheet padding                     |
| `s11` | 64  | empty-state breathing room                      |

- Inset `s5–s7`; stack: related `s3`, group `s5`, section `s9`; inline `s2–s3`. A wrapper's padding ≥ the gap between its children.
- Off the grid on purpose: radii (`r3` 12 is a corner, not a space), icon glyphs (20 beside `label`/`bodySm`), 1–2 px hairlines, and platform facts (UIKit's 49 tab bar).
- Gutter 16 on phones, 24 on tablets (≥768 wide); content max-width ≈640 forms / 960 tablet panels.
- Safe areas via `react-native-safe-area-context` insets — never hard-code 34/44. Sticky bottom CTAs: `max(inset, s5)`.
- Touch targets ≥ **48** on both platforms (Android's 48 dp, and on the grid above iOS's 44 pt); WCAG 2.5.8 floor is 24 px. Extend small icons with `hitSlop`; ≥8 between adjacent targets. [V]
- Row heights: one-line 56, two-line 72, dense work row ≥64, section header 40 (all on the grid).

| Density mode | Row min             | Control height | Field height | Gap between targets | For                          |
| ------------ | ------------------- | -------------- | ------------ | ------------------- | ---------------------------- |
| `customer`   | 56–72               | 56             | 64           | 16                  | browsing, thumb scroll       |
| `work`       | 64                  | 48             | 64           | 16                  | receptionist (phone/tablet)  |
| `gate`       | full-screen results | **64**         | 72           | **16**              | gloves, sweat, sun, one hand |

Density is a token set (`density.ts`), not a multiplier.

## 3. Typography

**2026-12-22, major-second scale (owner):** body is **18** and every size is 18 × 1.125ⁿ rounded to whole points: 14 · 16 · **18** · 20 · 23 · 26 · 29 · 32 · 36 · 41 · 46 · 52 · 58 · 66. (Started at 16 the same day; the owner found it tiny. Hanken's x-height is 0.493 against SF's 0.508, so 18 Hanken reads like about 17 SF, the 2026-12-03 size.) Every line height is a multiple of 4 (the 8 pt grid's half-step): about 1.33–1.5× for reading text, about 1.25× for headings, about 1.1–1.2× for display sizes. Display tracking is −2 %; small text +0.2. Gate result and counter sizes are fixed and sit outside the reading scale. `src/shared/theme/type.ts` is the source of truth.

Nothing below 14. Sentence case, no uppercase eyebrows. Weights **400 / 500 / 600**; skip 300. Body text is never below 16.

**Two typefaces, never a third (owner, 2026-12-23).** Warmth comes from Nunito's curves, trust from Hanken's straighter, steadier forms: use warmth to welcome, and steadiness wherever money or safety is involved.

- **Nunito 700, headings only** (`warmTitle`, `warmTitleLg`, `warmDisplay`, `warmHero`): Welcome, Explore (rail titles, category tiles, promo cards) and the name of a stay or event on its page. `src/shared/theme/__tests__/warmType.test.ts` holds the list of files allowed to use it.
- **Hanken Grotesk everywhere else:** body, forms, prices, dates, buttons, navigation, labels, errors, and every heading on payment, security, logistics, car rental, account and staff screens.
- **Never** Nunito on a price, in checkout, on a security screen or in body text. No serif, script or decorative fonts.

| Token        | Size/LH | Step | Weight | Tracking | Use                                        |
| ------------ | ------- | ---- | ------ | -------- | ------------------------------------------ |
| `caption`    | 14/20   | −2   | 400    | +0.2     | meta lines, fine print                     |
| `labelSm`    | 14/20   | −2   | 600    | +0.2     | tags, one-line pills                       |
| `label`      | 16/20   | −1   | 600    | 0        | controls, chips                            |
| `fieldLabel` | 16/20   | −1   | 500    | 0        | form field labels only                     |
| `bodySm`     | 16/24   | −1   | 400    | 0        | secondary text                             |
| `body`       | 18/24   | 0    | 400    | 0        | reading text                               |
| `bodyStrong` | 18/24   | 0    | 600    | 0        | item titles: names in cards and rows       |
| `button`     | 20/28   | +1   | 600    | 0        | button labels, 56 and 64 tall              |
| `buttonSm`   | 18/24   | 0    | 600    | 0        | button labels, 48 tall (front desk)        |
| `linkLg`     | 18/24   | 0    | 500    | 0        | standalone links                           |
| `subtitle`   | 20/28   | +1   | 400    | 0        | line under a form headline                 |
| `lead`       | 20/28   | +1   | 400    | 0        | subline under a display headline           |
| `headline`   | 20/28   | +1   | 600    | 0        | inner page titles, sheet and card titles   |
| `title`      | 23/28   | +2   | 600    | −0.23    | section titles (2026-12-25)                |
| `titleLg`    | 26/32   | +3   | 600    | −0.26    |                                            |
| `displaySm`  | 29/36   | +4   | 500    | −0.58    | not a heading role (2026-12-24)            |
| `warmTitle`  | 23/28   | +2   | 700    | −0.23    | Nunito: Explore section titles, half tiles |
| `warmTitleLg` | 26/32  | +3   | 700    | −0.26    | Nunito: stay names, wide tiles             |
| `warmDisplay` | 29/36  | +4   | 700    | −0.58    | Nunito: Welcome headline, promo cards, long event names |
| `warmHero`   | 36/44   | +6   | 700    | −0.72    | Nunito: an event's name on its own page    |
| `display`    | 29/36   | +4   | 600    | −0.58    | page titles (every page), review score     |
| `displayLg`  | 41/48   | +7   | 600    | −0.82    |                                            |
| `hero`       | 66/72   | +11  | 600    | −1.32    | onboarding only                            |
| `num`        | 20/28   | +1   | 600    | 0        | tabular figures                            |
| `outcome`    | 36/44   | gate | 600    | −0.72    | gate result title, fixed size              |
| `numLg`      | 46/52   | gate | 600    | −0.92    | door counter                               |
| `numXl`      | 66/72   | gate | 600    | −1.32    | timers                                     |

- **Heading roles (owner, 2026-12-24, option 1 of the header audit):** three roles, each from one shared component, and nothing else is a heading.
  - **Page title** `display` 29/36 600 (owner, 2026-12-26: 36 read too large on a phone; 29 still stands clear of the 23 section titles): one per page, left-aligned at the top of the content, on tab pages (no Back button), flows (the step's question), done and status screens, sign-in and onboarding forms.
  - **Inner page title** (owner, 2026-12-24, layout E of the inner-title mockups): an inner page, one with a round Back or Close button, puts its title on the same line, `headline` 20/28 600, so the content starts 60 pt higher than with a title under the button. The title is centred between equal margins when it fits on one line there; a longer title moves left beside the button and wraps to a second line rather than being cut (`Header` measures this). Never a second title for the same page in the content; a page whose content opens with its own name (a stay's or event's booking) leaves the bar title empty.
  - **Section title** `title` 23/28 600 (`SectionHeader`; raised from 20 by the owner on 2026-12-25: 20 read small and matched the inner page title): the same size and spacing everywhere, checkout included; sections 40 apart, 8 from title to content. A row under it never repeats its words ("Guests" over "Guests").
  - **Item title** `bodyStrong` 18/24 600: the name inside a card or row (a place, a room, a car, a person), never the size of a section title.
  - Warm headings keep their own rule (Nunito on Welcome, Explore and a stay's or event's name on its listing page). Sheets keep their centred title until sheets are reviewed. Reverses 2026-11-14 (tab titles `displaySm`, inner titles `headline` beside Back, sections `title`) and the onboarding headline at `displaySm` 29/500; the header audit and mockups are on the Bookhushly design canvas (Header audit, Heading roles).
- **Fonts [V]:** static files only (no variable), from `@expo-google-fonts/hanken-grotesk` and `@expo-google-fonts/nunito`. One **family name per weight** (`HankenGrotesk_600SemiBold`); **never use `fontWeight`** with custom fonts [U for SDK 57]. Load via the `expo-font` **config plugin** (embedded at build, no first-frame fallback flash), so a font change needs a new native build, not an OTA update.
- **₦, ṣ and Ṣ [V]:** upstream Hanken Grotesk (3.013) has none of the three, so **our bundled files are modified copies** with them added (owner, 2026-12-23; the OFL allows it). Never replace `assets/fonts/HankenGrotesk_*.ttf` with upstream files: run `scripts/fonts/add_naira_glyphs.py` on them first. `src/shared/theme/__tests__/fontGlyphs.test.ts` fails if a bundled font lacks ₦ or a Yoruba letter. Nunito 700 has them all. A missing glyph is flagged, never left to a silent fallback.
- **Tabular numerals [V]:** Hanken Grotesk has no `tnum` feature, but its digits are all 560 units wide at 400, 500 and 600, so money, counts and timers don't jitter. The `tabular` prop stays harmless.
- **Onboarding spacing:** 24 pt side margins (`layout.formGutter`), 40 pt between groups on form sheets, 16 pt between fields, 8 pt headline to subline.
- **Onboarding type rule:** read 400, tap 600, nothing else. Headlines are page titles, `display` 29/600 (2026-12-26; 36 before that); reading text 400 (`lead` 20 on Welcome, `body` 18 on forms); buttons and standalone links 18; fine print `bodySm` 16 with 16/600 links.
- **No serif in the app.** Hanken headlines are 600 at about −2% letter spacing.
- **Dynamic Type:** keep `allowFontScaling` on; `maxFontSizeMultiplier`: body/labels 1.6, titles and page titles 1.3, displaySm/displayLg/numXl 1.0–1.15, gate result screens 1.0 (fixed huge layout). Never cap form labels/inputs below 1.3. Test iOS Accessibility 3 / Android 200 %.
- Money via one `Money` component (₦ + tabular, integer kobo/naira, `Intl en-NG`).

## 4. Colour

**Violet** is the brand (the logo's colour) and owns the 10 %. Use the web ramp: `600` fills; `700` pressed fill, **links and small violet text**; `50/100` washes. Never violet-500 for text (4.23:1).

**Neutrals (plain greys)**

| Token        | Hex       | Role                                  |
| ------------ | --------- | ------------------------------------- |
| `surface`    | `#FFFFFF` | cards, sheets, inputs                 |
| `canvas`     | `#F7F7F7` | app background (D2)                   |
| `wash`       | `#F2F2F2` | chips, secondary and disabled fills   |
| `line`       | `#E5E5E5` | decorative dividers, card borders     |
| `lineStrong` | `#8C8C8C` | input/control borders (3.36:1)        |
| `inkMuted`   | `#6B6B6B` | secondary text (5.33:1)               |
| `inkSoft`    | `#474747` | captions on fills (9.29:1)            |
| `ink`        | `#141414` | headings, body, links (18.42:1)       |

**Neutral foundation (owner decision, 2026-11-13).** Benchmarked against Booking.com, Nike and IHG: black, white and plain greys carry the UI. Every neutral used to be tinted violet, which read as generic and AI-made; they stay plain. **2026-12-22 (owner: "we pushed the brand colour away"):** violet is back as the brand's full 10 %: primary action, links (violet 700, underlined), selected chips/tabs/toggles/segments, the focus ring, progress and the active tab. Contrast rows below that name the old tinted values are historical.

**Buttons:** full pill, 56 tall (customer density; 48 work, 64 gate; on the 8 pt grid since 2026-12-22), 24 side padding (since 2026-12-24, so short labels clear the pill's curve) and 8 above and below, which only a two-line label reaches, 20 icon 8 from the label, label sized to the button, not to body text (owner, 2026-12-24: 18 read too small): `button` 20/600 at 56 and 64, `buttonSm` 18/600 at 48 (Hanken 600 has the stroke of Helvetica Neue Medium; 500 reads thin), outlines 1 px (`hairline`). On a photo: white fill with black label, or a white 1 px outline.

**Text fields (2026-11-14, after Airbnb):** the title sits inside the box: it rests where the text goes, then moves up and shrinks to 13 grey when the field is focused or filled. 64 tall (gate 72), 1 px grey border, **2 px violet when focused** (`color.focus`), red on error. Search boxes: no title, placeholder only. Forms: 24 side margins, 32 between sections (40 between groups on onboarding sheets), 16 between fields, helper text 8 below its field.

**Logo:** the full lockup on brand moments only (the opening screen and Welcome); the mark alone inside flows, left-aligned above the form headline at 40 pt, as Nike, IHG and Eventbrite do. One colour rule (owner, 2026-11-23): the logo is brand violet `#7C3AED` on white and light surfaces, white on violet (splash, intro, loading, app icon) and on photos (Welcome), and never ink or grey. Violet on white is 5.7:1. The logo is the brand mark, so this isn't a use of violet as an action colour.

**Semantic (PROPOSED — darker than web; D5)**

| Token     | Solid     | Wash      | Text on wash |
| --------- | --------- | --------- | ------------ |
| `success` | `#15803D` | `#DCFCE7` | `#14532D`    |
| `warning` | `#B45309` | `#FEF3C7` | `#78350F`    |
| `danger`  | `#B91C1C` | `#FEE2E2` | `#7F1D1D`    |
| `info`    | `#1D4ED8` | `#DBEAFE` | `#1E3A8A`    |

Web's `success-600 #16A34A` is **3.30:1** with white (fails AA) and `danger-600 #DC2626` 4.83 (barely). Mobile uses the darker stops; file the web fix.

**Computed contrast (WCAG)**

| Fg on bg                                  | Ratio              |                            |
| ----------------------------------------- | ------------------ | -------------------------- |
| `#7C3AED` / white (either way)            | **5.70**           | AA text + UI, not AAA      |
| `#6D28D9` / white                         | 7.10               | AAA — small violet text    |
| `#7C3AED` / `#F8F7FB` · `#F0EDF8`         | 5.34 · 4.93        | AA                         |
| `#8B5CF6` / white                         | 4.23               | UI only                    |
| `#1A0D4D` / white · `#F8F7FB`             | 17.37 · 16.29      | AAA                        |
| `#6B6987` / white · `#F8F7FB` · `#F0EDF8` | 5.26 · 4.93 · 4.55 | AA (don't go lighter)      |
| `#9E98BB` / white                         | 2.74               | **fails — never for text** |
| `#E0DBF0` / white                         | 1.35               | decorative only            |
| white / `#15803D` · `#166534`             | 5.02 · 7.13        | AA · AAA                   |
| white / `#B91C1C` · `#991B1B`             | 6.47 · 8.31        | AA · AAA                   |
| white / `#B45309`                         | 5.02               | AA                         |
| white / `#1D4ED8`                         | 6.70               | AA                         |

**60/30/10 mapped to tokens (owner, 2026-12-22; replaces the web's 70/20/10, D1)**

| Share                  | Tokens                                                                 | Where                                                                                              |
| ---------------------- | ---------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------- |
| ~60 % dominant         | `surface` (white)                                                      | pages, cards, sheets, whitespace                                                                   |
| ~30 % secondary        | `canvas`, `wash`, `ink`, `inkSoft`, `inkMuted`, `line`, `lineStrong`   | grey canvas and fills, text, icons, dividers, borders; the ink promo block         |
| ~10 % accent (brand)   | `violet-600/700`, `violet-50/100` washes, plus the named accents       | one primary CTA, links, selected chip/tab/toggle/segment/tick, focus ring, progress, active tab, unread markers; rating green and deal yellow tags |

The 30 % is the neutral layer, never a second hue: a coloured 30 % would undo the neutral foundation. Violet is never a page or card background, never a status colour (success/warning/danger/info carry status), and never decoration. Red = errors/destructive only. One violet *button* per screen; other violet marks are selected states and links.

**How each kind of control shows violet (2026-12-22):**
- **Solid violet:** the primary button, and the start and end days of a date range.
- **Violet wash with a 2 pt violet 700 outline and an ink label:** every chosen chip, pill and tile (filters, choices, amenities, Most wanted).
- **Violet wash with no outline:** the days between in every range calendar (stays, cars, trips, logistics, security).
- **Violet 700, underlined:** links, meaning anything that opens a page, a map, a web page or an edit.
- **Ink, underlined:** the place picker ("Lagos ⌄") and Airbnb-style underlined prices. These are choices and amounts, not links.
- **Ink:** ghost (quiet) buttons such as "Cancel booking".

**Gate exception (D9):** results are full-screen solid fills — deliberately outside 60/30/10 because they must be read from arm's length. Use the **dark** stops (`#166534`, `#991B1B`, **amber `#FBBF24` with ink text (10.4:1) for 'Already used'** (white on `#B45309` is only 5.0:1)) with white at ≥7:1 — pale washes vanish in sun. Always colour **+ large icon + word + haptic/audio** (never colour alone). **"Couldn't check" is neutral/warning, never red.** Four outcomes only: Admitted · Already used (time + by whom) · Refused (reason) · Couldn't check.

## 5. Shape and elevation

Radius: `r1` 4 (tags) · `r2` 8 (chips) · `r3` **12** (default: inputs, cards) · buttons are full pills (`rFull`, since 2026-11-13) · `r4` 16 (sheets, images) · `rFull`. Use `borderCurve: 'continuous'` on iOS [U].

**Borders first, shadows rarely** (shadows in long lists are a classic jank source [U]):

| Level           | Style                                                 |
| --------------- | ----------------------------------------------------- |
| 0 canvas        | none                                                  |
| 1 card          | `surface` + 1 px `line`, no shadow                    |
| 2 sticky/raised | `0 2 15 −3 rgba(26,13,77,.07)`; Android `elevation 2` |
| 3 sheet/menu    | `0 4 25 −5 rgba(26,13,77,.10)`; `elevation 6`         |
| 4 modal         | `0 10 40 −10 rgba(26,13,77,.15)`; `elevation 12`      |

Shadows tinted ink (`26,13,77`), never black; no violet glow.

## 6. Icons, imagery, states

- **One cross-platform outline icon set** at 1.5–2 px stroke on a 24 grid (candidate: lucide — check what web uses). `expo-symbols` is iOS-only → don't mix (D6). Sizes: 16 inline, 20 rows, 24 default, 96–160 gate results.
- **Icon rules (2026-11-15, owner: "inconsistent, the default AI template"; from Airbnb, Hyatt, Vrbo, Mindtrip, Booking and Expedia on Mobbin):**
  1. One set, one look: lucide outline at the kit stroke (1.75). Never emoji or a second set beside them, and never filled icons, except these two (owner, 2026-12-24), where the fill carries meaning: a **saved heart** (outline = not saved) and a **rating star** (the solid ink star beside a score; the stars picked in a review). Named stroke exceptions: the active customer and vendor tab (2.25, its non-colour cue; the desk tabs use a bar above the icon and stay at 1.75), full-screen outcomes (2) and the promo card's large art (1.5).
  2. Informational icons are ink (`textPrimary`); on a quiet meta line (a card's date tag, a caption), `textSecondary`. Never violet, except the selected tick and the primary action. Status colours only beside an outcome or status word.
  3. No disc, tile or border behind an informational icon (amenities, highlights, facts, event details, place lists): the bare icon, level with the first line of its text. A circle means a button (`IconButton`). Named exceptions: the promo card's large art, initials avatars, and the soft focal circle of an empty or error state (Expedia's empty Trips).
  3a. The icon pictures the exact thing the words name (owner, 2026-11-15): a plug for a generator or power (never a lightning bolt), a concierge bell for room service (never sparkles), a shower head for hot water, a ruler for size, a calendar for today. No stand-in or decorative glyph; when no icon pictures it, use a plain check. Stored amenity codes are always shown as words (`normalizeAmenities`), never as the code ("zap", "waves").
  4. Size follows the text beside it: 24 (`md`) with `body`/`bodyStrong` rows; 20 (`sm`) with `bodySm`/`label` and inside buttons; 16 (`xs`) with captions and tags; 32+ only for empty states and promos.
  5. Every icon has words next to it, except an icon button, which carries an accessibility label. One icon means one thing app-wide (e.g. `MapPin` is always a place; `ChevronRight` opens a page; `ChevronDown` opens a choice).
- Image ratios: listing card 4:3, detail gallery 16:10, thumbs 1:1, event poster whole, whatever its shape (4:5 until it is known); reserve space; `expo-image` + blurhash/`wash` placeholder; **no stock imagery posing as inventory** — no photo = neutral `wash` block + icon.
- Auth photos (`assets/images/auth/`) are brand imagery only (behind sign-in, on Explore's Hotels / Apartments / Events tiles, on the signed-out Account, Bookings and Saved tabs, on the Help centre's cover, and in the customer tour), never inventory or listings. Over them, a **legibility fade** is allowed at the top and behind the Welcome text, and at the bottom of Explore's category tiles behind the tile label (`color.scrim`, `CategoryTiles.tsx`); these, the Account cover's fade and the booking photo's foot below, are the only gradients in the app and they carry the text contrast, not the photo.
- **Account cover fade (owner, 2026-12-24, P4 on the design canvas's Profile card page):** the cover photo (their next trip's, else their last one's, else the sign-in hotel photo) runs edge to edge under the status bar with an ink tint (52 % to 40 %) behind the white page title, clear through the middle, then a slow white fade into the page so the photo has no hard foot (`color.coverFade`, `AccountCover.tsx`). The tint was 24 % at first; the title measured under 2:1 on the brightest parts of the hotel photo, so the owner took the darker one everywhere (2026-12-25). The owner asked twice for the white foot softer; keep it quiet. A cover with Back above its title holds the tint lower (`color.coverFadeLow`). Titles measure 3:1 or more on every bundled photo; a very bright listing photo can still fall short (pure white: 2.6:1).
- **Signed-in Account (owner, 2026-12-26, A1):** the cover is 208 under the status bar (320 elsewhere) and the picture rises 56 into its foot. Beside the picture, on one row: the name (`headline`), phone and state under it (`bodySm`, one under the other when they don't fit on a line), and a small tonal Edit pill that opens the one form. The text starts where the photo ends and grows down, never onto the photo. The details are not listed again on the page; a missing phone is asked for once, in that line. On narrow phones and with large text (width / font scale under 375) Edit drops its icon, so the phone number stays whole. The "Next stay" pill on the cover is `labelSm` with a 16 icon. Chat with Nora, Help centre, Terms, Privacy and data and Sign out (with the account's email under it) share one section, "Help and legal".
- **Signed-out Bookings and Saved (owner, 2026-12-25, B1):** the signed-out Account's shape. The same cover (`AccountCover` with its own title and photo), three tilted photo cards where the content will be (`PhotoFan`: blank lines on Bookings, saved hearts on Saved, brand photos only), a heading and one line, Create account + tonal Sign in, what the tab holds (`BenefitList`), then three category tiles so nobody has to sign up to go on (`BrowseTiles`). The cover's tint is Account's. Saved's cover is a 1440 wide copy of its bridge photo (`trip-cover.webp`); the 720 copy is for the small cards.
- **Signed-in Bookings (owner, 2026-12-25, L1):** the title and the bell share one line (`Header` does this on every top-level customer page whose title stays put). What happens today leads as photo cards swiped sideways (`TodayRail`: 344 wide or the full width when there is one, 200 photo, a "Today" tag, name and status pill, place, when); the card opens the booking and holds one filled button (check-in code, tickets, or Finish paying), violet on the first card and tonal after, never outlined or ghost. Then guest bookings to add, Your trips, and Upcoming / Past. Rows are a 104 photo with how soon it is ("In 12 days"), the name, the dates in words and one pill ("Finish paying" when unpaid); a past row leads with what it was. No date tiles. Request rows (cars, deliveries, security) take the same photo size and keep their quiet status line, no coloured pill.
- **Clock over a cover:** every page with `AccountCover` passes `overlayUntil={COVER_CLOCK}` (64): the clock turns dark on a white strip before the tint behind it ends.
- **Signed-in Saved (owner, 2026-12-25, D):** the page speaks to the person. The next saved event they can still get leads, on a raised card over its own photo (`AccountCover`): "Ada, Lagos Jazz Night is in 12 days", when they saved it, date and price side by side, one violet button (`SavedLeadCard`). It is never one that is sold out, started or already booked; with none, the newest saved stay leads ("Ada, still thinking about …?"). Then "While you're in Lagos": saved events during a stay they booked, tagged with the night (`SavedStayCard`), only when the event's location names the place in the heading (a shared state or area isn't enough). The page is held as a skeleton until dates, prices, bookings and the name have answered, for 2 seconds at most (`useSteadyReads`). After that the list shows with what has arrived and no lead, and stays as it is until they come back to the tab or refresh: once a list can be tapped, nothing moves under the finger. If the bookings can't be read, the button says "See the event", never "Get tickets", and no stay leads. Then the other events and "Places you'd like to stay" as rows (`SavedRow`: 104 photo, name, when it was saved, price, a bare violet heart with no disc). Dates and prices are read fresh; when that fails the rows show without a price. A listing that isn't available (paused or closed: "This listing isn't available right now") or an ended event is faded, says so and offers Remove; an evening event with no end time counts as on until 6 am. With nothing saved, or when the list can't load, it is the empty Bookings page's shape with saved hearts on the cards.
- **States on Bookings (owner, 2026-12-25):** rows shaped like the page's own bookings, not coloured boxes (`StateRow`). Bookings missing or waiting (requests that didn't load, guest bookings) keep a booking's place, with small tilted photo cards on grey (`MiniCards`, faded when a load failed) and one small tonal pill; a plain note (saved copy with Refresh, tickets sent, confirm your email) has a bare icon. The failed row names only what failed. When nothing loads, or nothing is booked yet, the page is a cover (`CoverPage`, shared with the signed-out tabs): "Your bookings are safe" with washed-out cards, Try again, then Nora and the Help centre; or "No bookings yet" with Browse, category tiles and Your trips. A failed load never reads as none (C17).
- **Booking details (owner, 2026-12-26, A made personal):** the photo runs edge to edge under the status bar with Back on it and no tint; its foot fades into the page (`BookingCover`, `color.photoFoot`), and a short white fade sits behind the phone's clock and battery only, so they read on a dark photo (`color.photoClock`; owner, 2026-12-26). The status is a white pill over the photo's foot: the icon carries the colour, then the word and how soon ("Confirmed · in 29 days", `BookingStatus`). The name is `titleLg` 26 (not a page title: 29 and 36 were too large for long hotel names), the address under it. One raised card speaks to the person and changes with the stay (`bookingMoment`, `MomentCard`): "Ada, you're spending 7 nights at …", "See you tomorrow", "Today's the day", "Night 3 of 7", "How was your week?"; it keeps the dates and one or two tonal 48 pt pills. Then Who's going (their picture, the party in words), Your room (the room's own photos in a slider when there are several, never the hotel's as a stand-in), What you paid (a green tick with "Paid"), If your plans change (the server's refund deadline, then the actions) and Need help?. The check-in code or tickets stay the one violet button in the footer, so the card never repeats it. Apartments, events, received tickets and the offline copy share the shape. Nothing is claimed that isn't known: an unpaid booking never says "all set" (it says what they chose), a night is counted only once the desk checked them in, the front-desk code is mentioned only when there is one, a part refund is never called "refunded", a refund with no amount recorded reads "Refund not confirmed", and a cancelled paid booking with no refund on record says that. Red is for Cancelled alone; Refunded, No-show and Not paid are neutral. The refund line sits under the actions, so Cancel never moves; it says the amount comes before they cancel if it can't be read. A photo that won't load leaves the page as if there were none. Card buttons stack when both don't fit.
- **Event posters (owner, 2026-12-26):** organisers upload posters, so a poster is always shown whole: never cropped to fill, never faded, no text laid over it.
- **Event page (owner, 2026-12-30, H on the canvas, after Luma and Tix):** the event's own photo sets the colours. The same photo, blurred, under a deep violet tint fills the top (`EventStage`, `color.event`; the tint is 66 % so white and gold text pass 4.5:1 on any photo). The blur is made from a 96 px copy, so it costs a low-end phone little; this is the one named exception to "no heavy blur". On it only the poster, whole (`EventPosters`; several swipe with the next one at the edge, and "1 of 3"), and Back, Share and Save as white circles. The white sheet opens with `EventHeading`: how soon it is for this person ("In 5 days, Ada"), the name (`warmDisplay` 29), "Hosted by" with the organiser's initials, a small calendar tile (48) beside the date and start, then a bare pin beside the place, with Directions as a link under the address so a long one keeps the whole width. Then what it is: the organiser's first sentence set large (`titleLg` 26/32), the rest as body; an opening over 120 characters stays body. Then the ticket types with their prices only (picked in one place, the next screen), and "If your plans change" with the refund deadline worked out from the organiser's policy. Sections 40 apart, no icon tiles, no card. The bar says "Tickets from" over the lowest price. "Add to calendar" is not built: it needs a new native module.
- **States, everywhere (owner, 2026-12-26):** the page stays and only its words change. (1) One plain heading says what happened. (2) The next line says where the money or booking is, and only what we know. (3) Steps, if they are waiting for something. (4) What they chose stays on screen. (5) One main button, then who can help. No coloured boxes and at most one status icon. Last known figures stay, with their time. Offline, help is a phone number, not a chat. Existing `Banner`s move to this as each screen is redone.
- **Happy moments (owner, 2026-12-26, "keep this design style"):** when something good has just happened (tickets bought, a stay booked), the event's or place's own photo, blurred, sets the colours; the real thing they got flies in; one stamp says it is done; a short confetti burst plays once; and it speaks to them by name. Under Reduce Motion everything is there, still.
- **Terms and Privacy (owner, 2026-12-25, T1):** one page to read from top to bottom, nothing folded: "Last updated", then a tonal "Jump to a section" pill that opens a sheet of the section names. The words come from the website (`GET /api/content/:doc`), never copied into the app. If they can't load: Try again, and "Read it on bookhushly.com". Open to everyone, so Sign in and Create account link here too.
- **Help centre (owner, 2026-12-25, H2):** a photo cover with "How can we help?" and the search on it, then the topics as rows, each opening its own page of questions that open in place. Typing swaps the topics for the matching questions, answer included. Chat with Nora closes every Help page, a failed one too.
- Loading: skeletons mirroring layout, only after 150 ms, none under Reduce Motion; inline spinners for actions.
- Empty: icon + one-line reason + one action. Error: what happened, whether data/money is safe, next step, retry; never raw codes.

## 7. UX principles by mode

**Customer** — progressive disclosure (filters in a sheet; price breakdown collapsible, **total always visible**); primary action pinned in a bottom bar (thumb zone); exact ₦ total before the Paystack handoff; lock countdown; pending state, never fake success. Forms: top labels, one column, per-field `keyboardType`, validate on blur, preserve input on error. Phone: accept `0803…`/`803…`/`+234803…` → E.164 on blur; amounts `₦` + separators, store integers; address = state → area + free-text landmark. Ticket: QR as large as possible, ink on white, auto-brightness, keep awake.

**Customer layout (Expedia reference, 2026-11-14)** — white pages. Tab pages open with their page title (`display` 29/600, see §3 Heading roles, 2026-12-26), signed in or out; inner pages carry a `headline` title on the round Back button's line (centred, or beside the button when long). Section titles are `title` 23/600 everywhere in customer flows (2026-12-25; inside a sheet, under its 20 title, sections stay `headline`) (listing sections, checkout steps; Explore rails keep `warmTitle`), with See all as a filled grey pill beside the title (`SeeAll`: "See all" and the count in a white badge, ink, the count left out where it isn't known, as on Explore's rails; owner's pick S3, 2026-12-25, replacing the violet link) and no See all on an empty section. A section with nothing keeps its title over one `bodySm` line; when every Explore section is empty, one empty state replaces them. The place lives only in the stays headings ("Hotels in Lagos ⌄": the city underlined in ink with a chevron, tap to change; 2026-11-15, after Booking.com and Airbnb), not as a separate line. Cards, photos and panels use `r4` (16 pt); thumbnails `r3`; small tags `r2`; chips and filter pills `rFull`, with a selected chip in the violet wash with a 2 pt violet 700 outline and an ink label (2026-12-22). Avatars and other decoration stay neutral: violet only on the primary action and selected states. **Exception (owner, 2026-12-08): customer picture avatars.** In Account a customer may pick one of eight illustrated people (beard, glasses, locs, older man, braids, gele, hijab, afro puff) in four skin tones, or keep their initials (the default). These are the one place outside photos with skin, hair and clothing colours, kept in `src/shared/theme/avatarColors.ts` and used only by `CustomerAvatar`; soft pastel grounds, never violet except the selected ring. Nothing is inferred or collected about who someone is: the pick stays on the phone (`person:tone`), and no gender is asked.

**Customer elevation (2026-11-14, owner: "bring each screen alive")** — researched on Mobbin (Expedia hotel pages and search, Booking/Marriott/Agoda promotions, Airbnb/Vrbo/Google Maps filters, Meetup/Lex/Eventbrite events, Trip.com/American Airlines search). Colour beyond black and white, in small, named places only (`color.accent`): a green score badge with its word (`ratingWord`: Exceptional/Excellent/Very good/Good, nothing below 3.5); a yellow tag on promotions and the event date tile. Pages stay white. (The soft place tints on popular-place tiles were removed on 2026-11-15: colour that meant nothing.) Category tiles (2026-11-15, owner's pick of four, after corner and Google Arts & Culture): big brand-photo cards (`r4`), Hotels across the row (200 tall, `titleLg`, white arrow disc) and Apartments and Events sharing the row below (180 tall, `title`; since car rentals joined on 2026-11-23, four or more tiles sit as two even rows of two and the rest as wide cards below: logistics, security, Plan a trip), each with a short white `bodySm` line; the white text sits on a fade that reaches 80 % black at the foot, so it reads on any photo. Promo cards say only true things about Bookhushly (no invented discounts or counts), as Expedia's home promo laid out like a printed ad (owner's picks, 2026-11-15): a flat colour block (ink with white text and a white pill for the lead one, at most one per screen; violet-50 with a dark pill for quieter ones; never a yellow fill: yellow is only for small deal tags and the date tile), a `displaySm` headline, one `bodySm` line and a pill with an arrow at the top left, and the icon drawn 128 pt in a deeper shade (soft grey on ink), tilted and bleeding off the bottom-right corner; no photo behind text. Sheets (2026-11-15, after Skyscanner, Agoda, BlaBlaCar): a round close button at the left, the title centred, no rule under the header; a list of choices shows the chosen one with a violet tick. "Where to?" has a search field that filters popular places (pin, name, the state underneath) and all states (map). Listing pages: rating badge on cards, Highlights as icon chips in the overview (2026-12-03), amenities as a two-column icon grid, room cards with photo, icon facts and a "Lowest price" band, events with a calendar date tile and icon rows for date, venue and organiser; booking pages lead with the place's photo. Search (owner's pick A, 2026-11-15, after Airbnb's suggested destinations): Hotels / Apartments / Events as tabs with an icon over each word (the chosen one in violet 700 with a violet line under it (2026-12-22)), one field, then recent searches and "Suggested places" as list rows (pin, the city, the areas people book in, e.g. "Lekki, Ikoyi, Victoria Island, Ikeja"); typing turns the list into matching places and areas ("Lekki · Area in Lagos", searched within Lagos), then "Search “…”" by name or address. No separate Search button. Results never end in a dead end (owner's rule, 2026-11-15): with no exact match, a canvas note says so in one line ("No exact matches" and why), each active filter becomes a "Remove “Wi-Fi”" pill, and the closest listings follow as rails headed with how they differ ("In Port Harcourt, without your filters", "Hotels with your filters, in other places", "Apartments in Port Harcourt", "Hotels in other places"); with one or two exact matches the same rails follow under "Close to what you asked". Empty rails take no room. Filters (owner's pick A, 2026-11-15, after Airbnb): titled sections with hairlines; hotels open with "Most wanted" tiles (Has a generator, Breakfast included, NIHOTOUR certified), then price per night with naira bands (Under ₦50k, ₦50k–₦100k, ₦100k+) over the min/max fields, a guests stepper, guest rating pills, and amenity pills with icons (the web's slugs, BACKEND_STATUS §9); no Sort in the sheet (it has its own pill); "Clear all" as a link beside "Show 12 hotels", the count asked half a second after the last change and "Show results" while unknown. Cards in a row line up line for line (Airbnb, TikTok, Posh, StubHub): a one-line title, then area and rating (events: date, then venue), each slot keeping its height when empty, the price pinned to the foot. List rows keep two-line titles. Listing pages (2026-11-15, owner's second picks from Mobbin, after "why are you going for the least impressive"): hotels and apartments as Airbnb's listing (the photo runs to the screen's top edge under floating round Back/Share/Save buttons, a "1 / 20" counter; a white sheet with rounded top corners rides 24 pt over the photo's foot; its content replaced on 2026-12-03 by pick A, see "Listing page refresh" below); events as Luma (an ink hero: the poster as a rounded square card, the name in white, when, where in a muted grey, then Share, Save and Directions as raised tiles; the price and "Get tickets" stay in the footer, so one primary action; plain ink, no blur). Once the page scrolls past the photo, a white bar fades in behind the floating buttons. Below the event hero (2026-11-15, Eventbrite/Posh/Luma): ticket types as cards (name, then the price with how many are left beside it, then what it includes; sold out on the canvas grey), then About, Cancellation, and "Organised by" last as a card with the organiser's initials (Eventbrite and Luma put the organiser near the end; no follow or message buttons until there is something behind them). The booking bar follows DICE (owner's pick A, 2026-11-15): events show the date and time in a small grey line on top and the price large under it (a range reads "From ₦15,000"), stays the price large; the violet button beside. A hand-off to the website keeps the summary on one line above a full-width button. Reviews as Expedia (score "4.6/5" in `display` with its word and count, then up to three equal-height review cards in a swipeable row that peeks at the edge, then "See all N reviews"; the full list in a sheet reads like Vrbo with the host's reply on a wash). Results as Airbnb's search results: a raised search pill with what was searched and the count (tap to change the search), a round filters button with a count badge, one full-width 4:3 photo card per listing (name with "★ 4.6 (47)" at its right, the place, the amount underlined), 32 between cards, and Sort as a dark pill floating over the list's foot. Bookings: see "Signed-in Bookings" in §6 (L1, 2026-12-25). Booking detail: check-in and check-out side by side, the day strong and the time under it (Booking.com). Account (owner, 2026-12-24/25, the design canvas's Profile card page: P4 + M2 + T4): the fading cover photo with the white page title and a dark "Next stay · …" pill; the picture (white ring) rises into the cover, the name and "state · email" under it, and "Edit profile" as a filled grey pill (`Button` `tonal`, no outline); then "Your journey so far" (`JourneyCard`: the newest trips done as round photo stamps with a violet tick and the next one dashed with a "Next" tag, on a dashed line, "N bookings since October 2026"; only paid, not called-off trips count, nothing is made up); Your bookings as big photo cards swiped sideways with the next peeking (`BookingRail`, 320 wide, 220 photo), the tag on the photo saying how soon ("In 28 days", "Tomorrow", "Today"; a past booking its status) and one line under the name (a stay's "22–29 Jan · 7 nights", an event's day, time and place); owner, 2026-12-25: the countdown is the useful part and keeps the card short (drawn date tiles were tried and dropped as too tall); an unpaid booking's next step stays in words; Saved as 152 square photos with the heart (`SavedRail`); each with See all to its tab, and no rail when empty; then details as read-only value rows (no Edit or Add per row), help and legal rows with leading icons, and Sign out as a row. Signed out (owner's pick O3, 2026-12-25), Account keeps the same shape (`SignedOutAccount`): the same cover with its fallback photo, three round photos (an apartment, an event, a stay) in white rings where the picture sits, "Welcome to Bookhushly" (`titleLg`) and one line, Create account (primary) and Sign in (tonal) where Edit profile sits, "With an account" as three bare-icon lines (tickets, saving, reminders), then Help and Legal as signed in. Saved and Bookings keep their empty state with the two buttons. Edit profile (owner, 2026-12-24, direction D on the design canvas's Account editing page) is one page with every field (name, phone, state, address) and one Save, so changing one detail or several is the same single flow; Back with unsaved changes asks before discarding. Select and Review-and-pay open with the place card (photo thumbnail, name, where or when). Saved cards show title and place only (no empty slots for price or rating). Text fields are 64 tall (72 gate) so the title and value never squeeze. Explore refinements (2026-11-15, after Mobbin): no page title, the search bar pinned at the top with a soft shadow (Viator, Tripadvisor, Hyatt); today's booking as Booking.com's "Upcoming trip" card (the name on its own line, what happens today under it, the action as an outlined pill); card titles on one line (owner's pick: two lines left a gap under short names; the full name is on the listing page); a stay without reviews says "No reviews yet" (never a gap); on cards the score shows with its word only ("4.6 Excellent", the count still spoken); order: categories, hotels, apartments, the weekend promo leading into Happening soon, then the offline-tickets note. Explore spacing (2026-11-15, owner: "too tight"): the top group (today banner, search, category cards) 16 apart; sections 40 apart; rail heading to cards 16; cards 16 apart; photo to title 16; card text lines 8 (8 pt grid, 2026-12-22).

**Customer, signed out** — Explore, listings and Select work with no account. Saved, Bookings and Account show a photo cover and a sign-in prompt in place of their content (§6; Account O3, Bookings and Saved B1, 2026-12-25). Continue (book) and Save open a sign-in sheet ("Sign in to book" / "Sign in to save"; "Create account", "Sign in", "Not now"): selection stays as chosen, backing out returns to Select.

**Gate** — camera first; result takes the **whole screen** (refusals hold until dismissed), dismiss target large in the lower half; controls in the lower third ≥56 pt, ≥16 apart; no precision gestures; counter + sync state always visible; no undo.

**Receptionist** — scan/type the 8-char code → confirmation summary (guest, room type, dates, payment) → one "Check in" button; blockers shown above it in words. Tablet ≥768: two-pane (list | detail), 24 gutters, `work` density.

**Microcopy** — sentence case, verb-first ("Pay ₦45,000"), plain words, no exclamation marks, no blame ("We couldn't reach the server"), no jokes on money failures or at the gate.

## 8. Tokens in code

```
src/shared/theme/  tokens.ts (private) · theme.ts (roles, textTone, surfaceTone) · type.ts · density.ts · elevation.ts · motion.ts · sizes.ts · fonts.ts · contrast.ts · index.ts
src/shared/ui/     Text · Box · Stack · Inline · Card · Icon · Money · formatNaira · Button · IconButton · ToggleButton · TextLink · Input · PasswordField · CodeField · RuleList · SearchField · PinField · Screen · Header · Sheet · ListRow · SectionHeader · SegmentedControl · Divider · StatusPill · Banner · EmptyState · ErrorState · Skeleton · SkeletonRows · Spinner · Illustration · SuccessMark · OutcomeScreen · OutcomeAction · ShellPlaceholder · DensityProvider · useDensity · useDensityName · useMotionTier · PressableScale · DateTile · DatesSheet · RangeCalendar · FilterChips · Stepper · QrCode · announce · useAnnounce · refreshColors · useTabBarPad · useWide
```

- Screens import **semantic roles only** (`color.action`, `color.outcome.admitted`), never the palette.
- `Text` is the only text renderer: variant → family/size/line-height/tracking; weight → family name; sets `maxFontSizeMultiplier`.
- `Box`/`Stack` props are token-key unions (`p="s5"`), so `p={13}` fails to compile.
- Lint/hook backstops: no hex / numeric spacing / `fontWeight` outside `src/shared/theme/` and `src/shared/ui/`; a test asserting every semantic text/background pair meets its contrast target.
- `userInterfaceStyle: "light"` is set in `app.json`.

## 9. Reference patterns (Mobbin, iOS; links returned by the tool)

### How references are chosen (owner-approved 2026-11-15)

Mobbin search ranks by text match, not quality, and a count shows what is common, not what is best. So every Mobbin lookup follows these rules.

**Tiered app list.** Owner adjusts these lists; ask before adding to Tier 1.

- **Tier 1, design leaders.** These set the bar for "premium": Airbnb, Nike, Apple, Mindtrip, Luma, Hyatt.
- **Tier 2, category leaders.** Use them for domain patterns such as booking, pricing and tickets: Expedia, Booking.com, IHG, Marriott, Vrbo, Eventbrite, StubHub, Posh, GetYourGuide, Trainline.
- **Anything else** needs a stated reason, for example "only app on Mobbin with a crypto payment screen". Mark it as outside the list.

**Every reference must pass four checks before it is cited:**

1. **Seen.** Open the screenshot itself; never judge from Mobbin's text description alone.
2. **Recent.** Use the app's current design. Skip screens that look like an older version when a newer one exists.
3. **Fits our rules.** The pattern must suit a neutral base with violet only on the main action, a light UI and Hanken type, or adapt to them without losing what made it good. Say what we take and what we leave.
4. **Honest.** No dark patterns: fake urgency, invented counts or discounts, confirm-shaming, hidden fees.

**Report the findings in this order:**

1. Our screen and what is wrong with it.
2. Up to three Tier 1 examples, with links and what each does well.
3. The count across all apps checked ("8 of 13 do X").
4. When Tier 1 and the majority disagree, say so and lean towards Tier 1 unless the majority pattern is a usability convention people rely on, such as where a close button sits.
5. One recommendation. When you haven't named a reference for an open-ended redesign, offer 3–4 directions with previews instead, each tied to a real app.

**One Page Love (2026-12-24).** The `onepagelove` MCP server searches about 9,000 hand-picked one-page websites and their sections (pricing, FAQ, how-it-works, phone mockups, footers), with each site's real hero copy where it has been extracted. Use it only for web and brand work: bookhushly.com and app-download pages, the vendor sign-up pitch, App Store screenshots, and the words on brand moments (Welcome, the tour, promo cards). Its pictures are small desktop heroes and it has no phone-app screens, so it never decides an in-app screen. Its sites are small studios outside the tiers, so each one cited needs a stated reason and must pass the same four checks; hero copy is a reference for tone and length, never copied.

**Mobbin access returned on 2026-12-24** (after a short lapse the same day): in-app references come from Mobbin again, as above.

**When Mobbin has nothing good**, say so and design from the principles above. Don't stretch a weak match. That is how the gate overlays and auth were done.

### Patterns found

Mobbin had nothing usable for scanner refused/already-used overlays, receptionist boards, notifications, auth, skeletons — those are our design, informed by the principles above.

- **Home/discover:** search pill + 3 category chips + 2–3 peeking rails; 4 tabs (Explore, Saved, Bookings, Account). [Hyatt](https://mobbin.com/screens/e9a169af-e2bf-4220-9ee8-e8747b8537a0) · [Marriott](https://mobbin.com/screens/5cb055a2-74d0-4534-81b0-0dda42d3fc57) · [Booking.com](https://mobbin.com/screens/5526430c-846d-410e-bfac-1bdae346e0e2). Skip promo banners above search.
- **Filters:** one bottom sheet, sticky CTA with live count ("Show 5 results"). [Tripadvisor](https://mobbin.com/screens/85bc9bfe-26f3-4ecc-aa6b-f05f96281f8b) · [Viator](https://mobbin.com/screens/c9f8aded-2997-45b1-8423-2f6d066b0ef8). Dates/guests: [Resy](https://mobbin.com/screens/af8acc12-bea3-4967-85fe-4285d5c115e3) (struck-through unavailable days).
- **Listing detail:** sticky price+CTA bar, gallery counter, all-in price, "You won't be charged yet" only if true. [Booking.com](https://mobbin.com/screens/1a472580-fa63-4577-801b-671f9366cf02) · [Viator](https://mobbin.com/screens/6914fe52-575b-40ae-8928-46c13eec5f5f) · [Shopee Hotels](https://mobbin.com/screens/db041c61-ac92-4208-800e-4164f3652542). Skip fake urgency.
- **Ticket selection:** tier cards + stepper, per-tier limits, total in the CTA label. [Eventbrite](https://mobbin.com/screens/da112b9a-44ec-4dc7-a91c-517565e308cb) · [Posh](https://mobbin.com/screens/8e85b4d8-8de1-4437-bd9b-79306649265a).
- **Price breakdown:** right-aligned tabular numerals, grouped lines, heavy rule above total, info icons per fee. [Vrbo](https://mobbin.com/screens/853584bf-5f6b-44de-88d4-79fc929c38bd) · [IHG](https://mobbin.com/screens/4b9f6d6b-d4af-4278-b2dc-f0919436288c).
- **Payment:** bank-transfer screen with copy button + expiry countdown + status ([Gojek](https://mobbin.com/screens/0091869f-82e7-4e3a-bceb-0990eecf5c28)); crypto with QR/copy/network warning/timer ([Kraken](https://mobbin.com/screens/5fa5cccc-f003-46c3-9f6d-7091dbf71328)); failure says whether money was taken, Retry + "Try another method" ([Zomato](https://mobbin.com/screens/2225c0f4-21e4-4ebb-a71f-1cf8aa070700)); success → one button to the ticket ([Eventbrite](https://mobbin.com/screens/87341507-48e0-40cf-a85c-93bb5b797417), [Viator](https://mobbin.com/screens/2c12d3a4-efe9-402a-af46-7a679f33fcd8) "access offline"). The pending screen must survive backgrounding (user is in their bank app); poll 5–10 s with backoff.
- **Ticket wallet:** big white QR, name + tier, actions below, stored locally. [Luma](https://mobbin.com/screens/fd60dbd4-6f2f-43e8-a2a8-dbf6954b3f59) · [Posh](https://mobbin.com/screens/70c99608-be00-4a4a-8d05-48bc9e9697bb) · [Eventbrite](https://mobbin.com/screens/9aa88ec6-82a1-46e0-ae92-df1a9c9f7306). Skip Wallet-only delivery (Android dominates).
- **My bookings:** one scroll, Upcoming first, status chips, countdown card for unpaid. [Turo](https://mobbin.com/screens/c8e09858-bb16-4cdd-881a-3191a4c5e495) · [Navan hold](https://mobbin.com/screens/dc0200de-0819-491e-b2dd-ce7b3d9d81d2) · [StubHub](https://mobbin.com/screens/eeca2a31-6a05-4bf3-97a4-c13eecf5a246).
- **Gate:** List/Scan toggle + torch + manual search + count tabs ([Luma check-in](https://mobbin.com/screens/6f2ca8bd-8c6a-4bf5-9ac7-7e2336d30ef9), [list](https://mobbin.com/screens/e02a3aa3-e02c-4019-82cf-163fa8b1eafd)); scanned/remaining bar ([Posh organiser](https://mobbin.com/screens/bccf7797-b173-44cd-8838-1044146ef00e)); viewfinder brackets + sound toggle + result sheet over a live camera ([Yuka](https://mobbin.com/screens/eee5a97d-2edb-440a-b8d7-85b477b27da1)). Luma's small toast is too quiet for a gate — ours are full-screen.
- **Receptionist:** guest-list analogues: [Partiful](https://mobbin.com/screens/1103e00c-2084-4264-b872-2e8cb313769c) (check-in button per row; confirm-to-undo sheet is fine at the desk, **never at the gate**), [Luma list](https://mobbin.com/screens/e02a3aa3-e02c-4019-82cf-163fa8b1eafd). Room board = grid of room numbers coloured by state [U].
- **Vendor mode (DECISION-11, owner-approved designs 2026-11-25/26, the "Vendor Mode Directions" artifact):** Today first: the business name, the date, the day in one line, then full-width summary rows with no icons (labels and values never wrap; at large text the value moves under the label), the next job as a photo card, request cards with time left, and this month against the same days last month as two numbers and two thin lines (never filled bars). **Owner decision 2026-11-26: on the Today screens a primary button may sit mid-page** ("Check a guest in", "Scan tickets", the apartment's side-by-side Decline / Confirm, a job card's "Open job"). It's an accepted exception to "one full-width primary at the bottom", which still holds on every other vendor screen (requests, quotes, jobs, bookings, earnings).
- **Car rental (Phase 6, owner's picks 2026-11-23, refined in the "Car Rental Directions" artifact):** asking is **1A, Airbnb-style steps**: six one-question steps (Where, When, How, Car, Details, Check), a round arrow back button top left with the progress line beside it (Close on step 1), one full-width Next whose label carries the trip length ("Next · 3 days"); Edit on the check step returns to it. Calendar after Turo/Agoda: Pick-up → Return boxes over a scrolling month grid (`RangeCalendar`, shared with the stay dates sheet), solid chosen days, a neutral grey band between. Physical choices are photos (Unsplash, `assets/images/cars/SOURCES.md`): driver vs self-drive as two photo cards, car types as Uber-style photo rows plus "Any car"; abstract choices (time, pricing, purpose) stay ink chips. Waiting is **2A, a Booking.com-style timeline** in ink and grey only (done = ink dot and tick, now = ink ring, later = grey), with the real deadline and "Ask again, with a change" when no one quoted. Choosing is **3A, Turo car-first quotes**: one big card per quote led by the car photo, lowest first; the full quote's footer stacks the total and its breakdown above a full-width button; a confirm sheet says the other quotes are declined. Booked reads top to bottom: the car, pick-up (Directions and Call side by side, stacked where "Directions" won't fit on one line, below about 380 wide; Call only once paid), return, after your trip. Bookings rows show a photo and the status as a quiet line above the name (bold when it needs you), never a coloured tag. No live map or place search until the owner's Google Cloud setup.
- **Logistics (Phase 6, owner's pick A 2026-11-23, artifact "Car Rental and Logistics" v7):** the car rental pattern in seven steps (service, pick-up, drop-off, when, item, vehicle, check). The four services are **full-width photo rows** (layout A: photo left, name and one short line, a 2 pt ink frame when chosen), like the driver cards; vehicles are photo rows with what each carries, plus "Let the company choose". Pick-up and drop-off each take an address, a landmark and the state from the list. When is the shared calendar: the first tap is pick-up, a second sets an optional "arrive by". The item step asks what it is first, then optional chips, the count and care options (value only when insuring). After paying, the timeline becomes tracking (Paid, Picked up, On the way, Delivered, with the times the company marks), with Call, a proof photo when there is one, and "Confirm it arrived". Explore shows it as a wide "Send or move something" card under the 2×2 tiles.
- **Security (Phase 6, 2026-11-25, built on the approved car rental and logistics patterns):** seven steps (service, where, when, team, bring, details, check). The five services are layout A photo rows; where is an address, landmark and state; when is the shared calendar (start, optional end) with a start time; the team step asks for how long and armed or unarmed (both required, as on the web, and what the guide price is quoted on), the number of guards (a labelled stepper; the required chips can't be cleared by a second tap); bring is the shift and what the guards come with (background checks, uniform and radios on by default as on the web, a dog, a patrol vehicle); details are optional and ask only what fits the service (event questions for events, property questions for homes and businesses), then risk and requirements. Quotes lead with the company name, service and team, with no empty photo block. The guide price reads per guard per unit (hidden for one-off and ongoing jobs). After paying: the booking (a grey shield block, not a stock photo; when, where, the team, Call) and "Confirm the job’s done". Explore shows a wide "Hire security" card.
- **Trip planning (Phase 6, owner 2026-11-26: "copy the web's version"; `docs/superpowers/plans/2026-11-26-trip-planning.md`):** four steps (where, when, services, name) on the request-flow pattern; trips open from a "Your trips" row in Bookings, under today's cards; Explore shows a wide "Plan a trip" card (`assets/images/trips/SOURCES.md`). "You're booked" (hotel, apartment, event) shows the web's two suggestions, then "Add to “{trip}”" (the newest planning trip) or "Plan a full trip", and can be hidden.
- **Small phones (device check on an iPhone SE, 2026-11-28, PRs #28–#30):** tab bars on phones with no bottom inset take `useTabBarPad`, so labels keep their descenders as text grows; calendar weekday labels cap at 1.3× so they stay on one line; Welcome's Create account / Sign in stack full width, a touch-target gap apart, wherever "Create account" would wrap.
- **Offline/error:** inline banner ([Alta](https://mobbin.com/screens/2b00c4b9-d2a6-4a6a-9d95-2aba49348be1)) unless nothing cached ([Qantas](https://mobbin.com/screens/18f77caf-19d5-4199-98b4-a36f34096d23)).

**Skip:** fake urgency, promo banners above search, chat bubbles over CTAs, jokey failure copy, Wallet-only tickets, embedded live maps/autoplay video, heavy blur/glass/shadows (except the event's own blurred photo, §6), fees revealed late, connectivity-dependent rotating-QR validation at the door, confetti at the gate.

**Low-end/data:** ≤~400 px WebP + blurhash, lazy rails, virtualised lists, minimal shadows/blur, apply filters locally and fetch on CTA, cache tickets/bookings/roster, static map image + "Open in Maps".

**Listing page refresh (owner, 2026-12-03; Mobbin was unavailable, so these follow Booking.com/Expedia patterns from memory, not fresh screenshots):** the overview under a stay's photo is **pick A**: left-aligned, the kind as a small grey line ("Hotel", "Studio apartment"), the name in `titleLg`, a pin and the place (underlined, opens Maps), apartment specs, the green score badge with its word and count (tap scrolls to reviews; "No reviews yet" otherwise), then the hotel's highlights as a sideways row of icon chips on a quiet wash, no outline, since they aren't tappable (they replace the old Highlights section). With more than one photo, each takes 90 % of the width with an 8 pt gap, so the next one peeks (events: each photo its own rounded card). "All amenities" in its sheet is one amenity per row with hairlines between (the page keeps the two-column grid, with 20 between rows). "Where you'll be" is a still Apple map with an ink pin on iOS (address geocoded on the device, no gestures, one tap opens Maps); Android, a pending or failed lookup and no match keep the address row (a failed lookup is retried once and never remembered), so the page never collapses; Android waits for the Google key.

## 10. DO / DON'T

- DO `#6D28D9` for small violet text; `#7C3AED` for fills and ≥16 semibold text. DON'T `#9E98BB` or violet-500 for text.
- DO 3:1 borders on inputs (`lineStrong`); `line` is decorative.
- DO 44/48 targets; colour + icon + text for every outcome; tabular figures for numbers.
- DON'T cap font scaling on forms; DON'T use violet for status or large fills.
- DO borders for cards, shadows for floating layers only.

## 11. Decisions (owner-answered 2026-10-04)

| #   | Decision                                                                        | Outcome                                                                                                                                |
| --- | ------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------- |
| D1  | 70/20/10 = web definition (20 % graphite/ink; violet tints are not a 20 % fill) | **Superseded 2026-12-22: 60/30/10** (§4)                                                                                                                                |
| D2  | `#F8F7FB` app canvas with white cards                                           | **Yes**                                                                                                                                |
| D3  | Heading weight 600 (brief) vs 500 (web)                                         | **600**; web may be aligned later or the difference accepted                                                                           |
| D4  | Body 16 (web parity) vs 17 (iOS)                                                | **Superseded 2026-12-22: 18** (the major-second base)                                                                                                                                 |
| D5  | Darker semantic stops than web; file web fix                                    | **Yes**                                                                                                                                |
| D6  | One cross-platform icon set vs SF Symbols on iOS                                | **One set (lucide)**                                                                                                                   |
| D7  | Missing ₦ and ṣ/Ṣ in Hanken Grotesk: system fallback vs another font            | **Add the three glyphs to our copy of Hanken** (owner, 2026-12-23; was: accept fallback, 2026-11-02) |
| D8  | Source Serif limited to ≥32 px display                                          | **Superseded**: no serif in the app (owner, 2026-11-02)                                                                                |
| D9  | Gate full-screen solid fills break 60/30/10                                     | **Yes**                                                                                                                                |
| D10 | Tablet two-pane receptionist in v1                                              | **Yes — in v1** (read from the owner's "Yes" on this row; the earlier recommendation was to defer. Confirm if that was not the intent) |

Rows D1–D9 carry no annotation from the owner, so the recommended value is treated as accepted. Keep values behind tokens so any of these stays a one-line change.

**Decisions of 2026-12-22 (owner: "8 pt grid, major second, 60 30 10"; "take any necessary decisions"):**

| #   | Decision | Outcome |
| --- | -------- | ------- |
| D11 | Off-grid spacing (2, 12, 20) | Removed; uses rounded **up** to 4, 16, 24 |
| D12 | Control heights | Customer buttons 52 → **56**; gate fields 68 → 72; min target 44 → **48**; target gap 12 → 16 |
| D13 | Type scale | Major second from **18** (16 tried first and read tiny); line heights multiples of 4 |
| D14 | Where violet returns | Links (700), selected chips/tabs/toggles/segments (600 fill), focus ring; still one violet button per screen |
| D15 | "Lowest price" room band | Was a violet fill (sales label, not an action): now the yellow deal tag on a neutral card border |
| D16 | Unread markers (bell badge, notification dot) and saved hearts | Stay violet: brand marks for "new" and "selected", small in area |
| D17 | Violet consistency after the screenshot audit | One selected look (wash + outline) for chips, pills and tiles; range bands always violet wash; ghost buttons ink; every real link violet 700. Explore/Bookings no longer pad the bottom safe area above the tab bar (`TabScreens`) |
