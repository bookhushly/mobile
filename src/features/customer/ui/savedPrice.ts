import type { CardPrice } from '@/features/customer/domain/listingCard';
import { spokenNaira } from '@/features/customer/ui/PriceTag';
import { formatNaira } from '@/shared/ui';

/** "₦45,000 a night", "From ₦15,000", "Free": a price as a sentence part, seen and spoken. */
export function savedPrice(price: CardPrice): { shown: string; spoken: string } | null {
  if (price === null) return null;
  if ('text' in price) return { shown: price.text, spoken: price.text };
  const say = (amount: number, from: boolean, night: boolean) => {
    const words = (n: string) => `${from ? 'From ' : ''}${n}${night ? ' a night' : ''}`;
    return { shown: words(formatNaira(amount)), spoken: words(spokenNaira(amount)) };
  };
  if ('min' in price)
    return price.min <= 0
      ? { shown: 'From free', spoken: 'From free' }
      : say(price.min, true, false);
  return say(price.amount, 'prefix' in price, 'unit' in price);
}
