import type { CardPrice } from '@/features/customer/domain/listingCard';
import { priceSpoken, spokenNaira } from '@/features/customer/ui/PriceTag';
import { formatNaira } from '@/shared/ui';

type Said = { shown: string; spoken: string };

function amount(n: number, from: boolean, night: boolean): Said {
  const shown = formatNaira(n);
  const spoken = spokenNaira(n);
  if (from && night) return { shown: `From ${shown} a night`, spoken: `From ${spoken} a night` };
  if (from) return { shown: `From ${shown}`, spoken: `From ${spoken}` };
  if (night) return { shown: `${shown} a night`, spoken: `${spoken} a night` };
  return { shown, spoken };
}

/** "₦45,000 a night", "From ₦15,000", "Free", "Free – ₦5,000": seen and spoken. */
export function savedPrice(price: CardPrice): Said | null {
  if (price === null) return null;
  if ('text' in price) return { shown: price.text, spoken: price.text };
  if ('min' in price)
    // The rule elsewhere (PriceTag): a range that starts at nothing says both ends.
    return price.min <= 0
      ? { shown: `Free – ${formatNaira(price.max)}`, spoken: priceSpoken(price) ?? '' }
      : amount(price.min, true, false);
  return amount(price.amount, 'prefix' in price, 'unit' in price);
}
