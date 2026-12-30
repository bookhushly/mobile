import type { ReactNode } from 'react';
import { View } from 'react-native';

import {
  effectivePackagePrice,
  lowStockThreshold,
  ticketTiers,
  type EventStock,
} from '@/features/customer/domain/discover';
import { eventOver, eventRefund, introParts } from '@/features/customer/domain/eventPage';
import { earlyBirdNote, ticketStockWord } from '@/features/customer/domain/listingDetail';
import { plainText } from '@/features/customer/domain/plainText';
import type { EventDetail } from '@/features/customer/schemas/listings';
import { EVENT_SHEET_OVERLAP } from '@/features/customer/ui/EventHero';
import { EventHeading } from '@/features/customer/ui/EventHeading';
import { spokenNaira } from '@/features/customer/ui/PriceTag';
import { ReadMoreText } from '@/features/customer/ui/ReadMoreText';
import { borderWidth, color, layout, radius, space } from '@/shared/theme';
import { Money, SectionHeader, Text, useDensity, useWide } from '@/shared/ui';

type Props = {
  event: EventDetail;
  title: string;
  /** "In 5 days, Ada"; null once it is over. */
  soon: string | null;
  stock: EventStock;
  /** Plain text (never HTML), or null. */
  description: string | null;
  /** Costs nothing: there is no money to give back. */
  free: boolean;
  nowMs: number;
  /** Above everything else on the sheet (the test listing's note). */
  notice?: ReactNode;
  /** Who hosts it, under the name. */
  organiser: ReactNode;
};

// D12: why tickets can't be had; nothing while they can. The states rule (owner, 2026-12-26): what
// happened as a heading, then what is known, in the page itself and never a coloured box.
const STOCK_STATE: Partial<Record<EventStock, { title: string; line: string }>> = {
  soldOut: { title: 'Sold out', line: 'Every ticket type is gone.' },
  started: { title: 'This event has started', line: 'Tickets are no longer on sale.' },
  notOnSale: {
    title: 'Tickets aren’t on sale right now',
    line: 'You can save it and look again later.',
  },
};

type Ticket = {
  name: string;
  price: number;
  description: string | null;
  earlyBird: string | null;
  stock: ReturnType<typeof ticketStockWord>;
};

// Types and prices only: tickets are picked in one place, the next screen.
function TicketRow({ ticket: t }: { ticket: Ticket }) {
  const d = useDensity();
  const off = t.stock === 'Sold out';
  return (
    <View
      testID={`ticket-${t.name}`}
      accessible
      accessibilityLabel={[
        t.name,
        t.price > 0 ? `${spokenNaira(t.price)} each` : 'Free',
        t.stock,
        t.earlyBird,
        t.description,
      ]
        .filter((s) => s !== null)
        .join(', ')}
      style={{
        minHeight: d.rowMin,
        flexDirection: 'row',
        alignItems: 'center',
        gap: space.s5,
        paddingVertical: space.s5,
        borderBottomWidth: borderWidth.hairline,
        borderBottomColor: color.border,
      }}
    >
      <View style={{ flex: 1 }}>
        <Text variant="bodyStrong" tone={off ? 'textSecondary' : 'textPrimary'}>
          {t.name}
        </Text>
        {t.description !== null ? (
          <Text variant="bodySm" tone="textSecondary">
            {t.description}
          </Text>
        ) : null}
        {t.earlyBird !== null ? (
          <Text variant="bodySm" tone="successFg">
            {t.earlyBird}
          </Text>
        ) : null}
        {t.stock !== null ? (
          <Text variant="bodySm" tone={off ? 'textSecondary' : 'warningFg'}>
            {t.stock}
          </Text>
        ) : null}
      </View>
      <View style={{ alignItems: 'flex-end' }}>
        {t.price > 0 ? (
          <>
            <Money amount={t.price} variant="bodyStrong" />
            <Text variant="bodySm" tone="textSecondary">
              each
            </Text>
          </>
        ) : (
          <Text variant="bodyStrong">Free</Text>
        )}
      </View>
    </View>
  );
}

/**
 * The white sheet over the event's photo (owner, 2026-12-30, event page H): the name, the host,
 * when and where; what it is, opening with the organiser's first sentence set large; the ticket
 * types with their prices; then what comes back if plans change.
 */
export function EventBody({
  event: e,
  title,
  soon,
  stock,
  description,
  free,
  nowMs,
  notice,
  organiser,
}: Props) {
  const gutter = useWide() ? layout.tabletGutter : layout.phoneGutter;
  const threshold = lowStockThreshold(e.low_stock_threshold);
  const state =
    stock === 'started' && eventOver(e, nowMs)
      ? { title: 'This event is over', line: 'Tickets are no longer on sale.' }
      : STOCK_STATE[stock];
  // A single-tier event's implicit tier isn't a ticket type: its price is in the footer.
  const tiers = ticketTiers(e.ticket_packages);
  const refund = free ? null : eventRefund(e.refund_policy, e, nowMs);
  const intro = description === null ? null : introParts(description);
  return (
    <View
      testID="event-sheet"
      style={{
        // Over the photo's foot; the page's own gap between blocks is taken back too.
        marginTop: -(EVENT_SHEET_OVERLAP + space.s5),
        marginHorizontal: -gutter,
        paddingHorizontal: gutter,
        paddingTop: space.s7,
        // Sections sit 40 apart: this, and the 16 above each section's title.
        gap: space.s7,
        borderTopLeftRadius: radius.r4,
        borderTopRightRadius: radius.r4,
        borderCurve: 'continuous',
        backgroundColor: color.surface,
      }}
    >
      {notice}
      <EventHeading event={e} title={title} soon={soon} organiser={organiser} nowMs={nowMs} />
      {state !== undefined ? (
        <View testID="stock-state" style={{ gap: space.s2, paddingTop: space.s5 }}>
          <Text variant="title" accessibilityRole="header">
            {state.title}
          </Text>
          <Text variant="body" tone="textSecondary">
            {state.line}
          </Text>
        </View>
      ) : null}
      {intro !== null ? (
        <View style={{ gap: space.s5, paddingTop: space.s5 }}>
          {intro.lead === null ? null : (
            <Text variant="titleLg" testID="description-lead">
              {intro.lead}
            </Text>
          )}
          {intro.rest === null ? null : <ReadMoreText text={intro.rest} testID="description" />}
        </View>
      ) : null}
      {tiers.length > 0 ? (
        <View testID="tickets">
          <SectionHeader label="Tickets" />
          {tiers.map((p, i) => (
            <TicketRow
              key={`${String(i)}:${p.name}`}
              ticket={{
                name: p.name,
                price: Math.max(0, effectivePackagePrice(p, nowMs)),
                description: plainText(p.description ?? null),
                earlyBird: earlyBirdNote(p, nowMs),
                stock: ticketStockWord(p, threshold, stock),
              }}
            />
          ))}
        </View>
      ) : null}
      {refund !== null ? (
        <View testID="event-refund">
          <SectionHeader label="If your plans change" />
          <Text variant="bodyStrong">{refund.title}</Text>
          {refund.after === null ? null : (
            <Text variant="bodySm" tone="textSecondary">
              {refund.after}
            </Text>
          )}
        </View>
      ) : null}
    </View>
  );
}
