---
paths:
  - "src/shared/ui/**"
  - "src/features/**/components/**"
  - "src/features/**/ui/**"
  - "src/features/**/containers/**"
  - "src/features/**/screens/**"
---
# Components and UI

- Light UI only. Colours/spacing/radii/type come from theme tokens through shared primitives (`Text`, `Button`, `Screen`) — no raw hex or magic numbers. Font: Hanken Grotesk; min 12 px, sentence case, semibold headings.
- React Compiler is on: write plain React. No `useMemo`/`useCallback`/`memo` by default; add only for effect-dependency stability or a profiler-proven skip, with a comment. Don't mutate props/state/refs in render. No `useEffect` for derived state or data fetching.
- Lists: virtualised (FlashList v2 / FlatList), never `ScrollView` + `.map()` for long data. Stable `keyExtractor`, no `key` on FlashList item roots, `getItemType` for mixed rows, `recyclingKey` on images.
- Images: `expo-image` with explicit size, `contentFit`, placeholder; request resized variants.
- Animate `transform`/`opacity` with Reanimated worklets only; never width/height/top/left/margin/padding; no JS-thread animation.
- Accessibility: every pressable has role + label + state; touch targets ≥ 48; outcomes use colour + icon + text + haptic; respect Dynamic Type and reduced motion.
- One component per file, named exports, ≲200 lines; container hook + presentational view. Accept `style` and `testID`.
- Strings are localisation-ready (FR-5.5, English at launch): whole sentences, never built from fragments or by pluralising with string maths; words reused across a feature live in its `*Words.ts` / `*Text.ts` modules; ₦ through `formatNaira`/`Money`, dates and times through `shared/lib/lagosDay`. No i18n library until a second language is commissioned (decision 2026-12-03).
- Before building a native control (sheet, picker, menu, switch, context menu) or anything with `@expo/ui`, load the `expo:expo-ui` skill; for platform styling (HIG, SF Symbols, native feel) load `expo:expo-native-ui`. `docs/DESIGN_SYSTEM.md` wins where they differ.
