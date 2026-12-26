---
paths:
  - "src/shared/theme/**"
  - "src/shared/ui/**"
  - "src/features/**/screens/**"
  - "src/features/**/ui/**"
  - "src/features/**/containers/**"
  - "src/features/**/components/**"
---
# Design system (docs/DESIGN_SYSTEM.md)

- Screens consume **semantic theme roles** and `src/shared/ui` primitives only: never the raw palette, hex, numeric spacing/radius/font size, or `fontWeight`. Spacing from the 8 pt scale (`s2` 4 · `s3` 8 · `s5` 16 · `s7` 24 · `s8` 32 · `s9` 40 · `s10` 48 · `s11` 64; 4 is the only half-step) and any size you add is a multiple of 8; radius `r1…r4`; type from the named variants.
- Headings (DESIGN_SYSTEM §3, heading roles, 2026-12-24): three roles only. **Page title** `display` 29/600 (2026-12-26, was 36) via `Header` on tab pages (scrolls with the content) or `PageTitle` for self-drawn pages (flows, done screens); **inner page title** `headline` 20/600 on the Back/Close line via `Header` with `left`: centred when it fits, beside the button on up to two lines when long (`Header` decides; don't override); **section title** `title` 23/600 via `SectionHeader` (2026-12-25; a sheet's sections stay `headline` under its 20 title); **item title** `bodyStrong` 18/600 for names in cards and rows. Never a second title for the same page, a generic bar word for its name, or another size for one of these jobs.
- Type: major-second scale from an 18 body (14 · 16 · 18 · 20 · 23 · 26 · 29 · 36 · 41 …); line heights multiples of 4. Use the named variants, never a new size.
- 60/30/10: ~60 % white, ~30 % plain greys + ink (text, lines, canvas), ~10 % brand violet. Neutrals are never brand-tinted. Violet: the single primary button, links (violet 700, underlined), selected chips/tabs/toggles/segments/ticks, progress, focus ring, active tab, unread markers — never decoration, page/card backgrounds or status. Red = error/destructive only.
- Small violet text uses `#6D28D9`-level contrast (7.1:1); never violet-500 or muted `#9E98BB` for text. Inputs get 3:1 borders (`lineStrong`).
- Density: `customer` / `work` (receptionist) / `gate` — controls 56 / 48 / 64, targets ≥48, ≥16 apart; gate controls in the lower third.
- Money via `Money` (₦, tabular, integer amounts). Numbers that change (timers, counts) use tabular figures.
- Hanken Grotesk everywhere except warm headings: Nunito 700 (`warmTitle`/`warmTitleLg`/`warmDisplay`/`warmHero`) only on Welcome, Explore and stay/event names; never on prices, payment, forms, account, security, logistics or car rental; no third typeface, no serif; Hanken form headlines 500 at about −2.5% (larger display 600); buttons pill-shaped with 600 labels (compare stroke thickness across fonts, not weight numbers); weights by family name.
- States: skeletons mirror layout and appear after 150 ms; empty = icon + reason + one action; errors say what happened, whether money/data is safe, and the next step.
- Gate outcomes: full-screen solid dark-stop fill + large icon + word (+ haptic/audio); "Couldn't check" is neutral, never red. Copy: sentence case, verb-first, no exclamation marks/blame/jokes.
- Design references (Mobbin): follow DESIGN_SYSTEM §9 "How references are chosen". Use Tier 1 apps (Airbnb, Nike, Apple, Mindtrip, Luma, Hyatt) first and Tier 2 category leaders for domain patterns; anything else needs a stated reason. Open every screenshot before citing it; current designs only; no dark patterns. Report Tier 1 examples before counts and flag where they disagree. If Mobbin has nothing good, say so.
- Check the open decisions table (§11) before assuming a value is final; keep values behind tokens.
- Icons (DESIGN_SYSTEM §6 rules): lucide outline only (filled only for a saved heart and rating stars); informational icons ink, never violet (violet only for selected states — tick, saved heart, picked stars — and the primary action); no disc or tile behind an informational icon (a circle means a button); size follows the text beside it (24 body rows, 20 small text/buttons, 16 captions); always beside words or an accessibility label.
- To audit screens for drift (hard-coded colours, spacing, fonts, generic "native-slop" tells), load the `expo:expo-design-system` skill and check against `docs/DESIGN_SYSTEM.md`, which wins where they differ.
