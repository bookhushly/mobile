import { View } from 'react-native';

import type { Category, Filters } from '@/features/customer/domain/discover';
import type { ListingCardModel } from '@/features/customer/domain/listingCard';
import { activeFilters, type FilterKey } from '@/features/customer/domain/nearMatches';
import type { ListingsWhere } from '@/features/customer/hooks/customerKeys';
import { useClosestMatches } from '@/features/customer/hooks/useClosestMatches';
import { CATEGORY_LABEL } from '@/features/customer/ui/discoverLabels';
import { Rail, RAIL_MAX } from '@/features/customer/ui/Rail';
import { borderWidth, color, radius, space } from '@/shared/theme';
import { Banner, Button, PressableScale, Text, useDensity } from '@/shared/ui';

type Props = {
  category: Category;
  where: ListingsWhere;
  filters: Filters;
  placeName: string | null;
  /** `none`: nothing matched exactly. `few`: a short exact list sits above. */
  mode: 'none' | 'few';
  /** Listings already shown above, never offered twice. */
  exclude: ReadonlySet<string>;
  nowMs: number;
  onRemoveFilter: (key: FilterKey) => void;
  isSaved: (l: ListingCardModel) => boolean;
  savedReady: boolean;
  onOpen: (l: ListingCardModel) => void;
  onToggleSaved: (l: ListingCardModel) => void;
  /** The way out when nothing close turned up either. */
  onChangeSearch: () => void;
};

// The server ranks events by the picked day, but a listing's own dates are on its page: closest
// cards never imply they're free then (web PR 270 scores no availability).
export const CHECK_DATES = 'Check your dates on the listing';

/** Why nothing matched, then (only once it's true) that the closest follow. */
function noteFor(p: Props, filtered: boolean, found: boolean, elsewhere: boolean): string {
  const kind = CATEGORY_LABEL[p.category].toLowerCase();
  if (elsewhere && found && p.placeName !== null)
    return `No ${kind} in ${p.placeName} yet. Here’s what’s closest elsewhere.`;
  const tail = found ? ' Here’s what’s closest.' : '';
  if (filtered)
    return p.placeName === null
      ? `Nothing matches all your filters yet.${tail}`
      : `Nothing in ${p.placeName} matches all your filters yet.${tail}`;
  if (p.placeName !== null) return `No ${kind} in ${p.placeName} yet.${tail}`;
  if (p.where.q !== '') return `No ${kind} match “${p.where.q}” yet.${tail}`;
  return `No ${kind} yet.${tail}`;
}

/**
 * Results never ends in a dead end (owner, 2026-11-15): when nothing matches exactly it says so in
 * one line, offers the filters most often missed as one-tap "Remove …" pills (Airbnb), and shows
 * the closest listings, each saying what it lacks. Under a short exact list the same rail follows
 * as "Close to what you asked".
 */
export function NearMatches(p: Props) {
  const d = useDensity();
  const active = activeFilters(p.category, p.filters);
  const near = useClosestMatches(p.category, p.where, p.filters, p.exclude, p.nowMs, RAIL_MAX);
  // A short exact list sits above: only lead into the extras once there are some.
  if (p.mode === 'few' && !near.found) return null;
  // Review round 1: no pills until the closest have loaded. Then the most-missed filters, or
  // (nothing close, or it failed) every filter, so there is always a way to widen the search.
  const pills = near.loading ? [] : near.found && near.pills.length > 0 ? near.pills : active;
  const datesNote = p.filters.eventDate !== undefined;
  const loadingRail = p.mode === 'none' && near.loading;
  const rail =
    near.found || loadingRail ? (
      <Rail
        title={
          near.elsewhere
            ? 'Closest elsewhere'
            : p.mode === 'none'
              ? 'Closest matches'
              : 'Close to what you asked'
        }
        emptyNote=""
        items={near.found ? near.cards.map((c) => c.card) : []}
        loading={!near.found}
        failed={false}
        error={null}
        waiting={false}
        onRetry={near.retry}
        {...(datesNote ? { note: CHECK_DATES } : {})}
        isSaved={p.isSaved}
        savedReady={p.savedReady}
        onOpen={p.onOpen}
        onToggleSaved={p.onToggleSaved}
        testID="near-closest"
      />
    ) : null;
  return (
    <View style={{ gap: space.s5 }} testID="near-matches">
      {p.mode === 'none' ? (
        <View style={{ gap: space.s5 }}>
          <View
            style={{
              gap: space.s2,
              padding: space.s5,
              borderRadius: radius.r4,
              backgroundColor: color.canvas,
            }}
          >
            <Text variant="bodyStrong" accessibilityRole="header">
              No exact matches
            </Text>
            <Text variant="bodySm" tone="textSecondary">
              {noteFor(p, active.length > 0, near.found, near.elsewhere)}
            </Text>
          </View>
          {pills.length > 0 ? (
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.s3 }}>
              {pills.map((a) => (
                <PressableScale
                  key={a.key}
                  accessibilityRole="button"
                  // Starts with the words shown, so "Remove Wi-Fi" works by voice (WCAG 2.5.3).
                  accessibilityLabel={`Remove ${a.label}, filter`}
                  onPress={() => {
                    p.onRemoveFilter(a.key);
                  }}
                >
                  <View
                    style={{
                      minHeight: d.minTarget,
                      justifyContent: 'center',
                      paddingHorizontal: space.s5,
                      borderRadius: radius.rFull,
                      borderWidth: borderWidth.hairline,
                      borderColor: color.borderStrong,
                    }}
                  >
                    <Text variant="labelSm">{`Remove “${a.label}”`}</Text>
                  </View>
                </PressableScale>
              ))}
            </View>
          ) : null}
          {near.failed ? (
            // Never pass a failed load off as "nothing close" (CLAUDE.md: transient ≠ refusal).
            <Banner
              tone="neutral"
              message="Couldn’t load what’s closest. Check your connection and try again."
              action={{ label: 'Try again', onPress: near.retry }}
              testID="near-failed"
            />
          ) : !near.loading && !near.found && active.length === 0 ? (
            // Nothing close either: the one way out.
            <Button variant="secondary" label="Change search" onPress={p.onChangeSearch} />
          ) : null}
        </View>
      ) : null}
      {rail}
    </View>
  );
}
