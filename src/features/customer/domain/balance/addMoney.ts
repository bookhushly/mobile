import type { SavedItem } from '@/features/customer/api/savedDb';
import { card, step, type WalletCard } from '@/features/customer/domain/balance/walletState';
import { codeOf } from '@/features/customer/domain/balance/withdraw';
import { isPaymentUrl } from '@/features/customer/domain/checkout/paymentFlow';
import {
  apartmentPriceLabel,
  eventPriceLabel,
  eventStock,
  hotelPriceLabel,
} from '@/features/customer/domain/discover';
import { firstHttpsImage, type CardPrice } from '@/features/customer/domain/listingCard';
import type { SavedFacts } from '@/features/customer/domain/savedPage';
import type { CanAdd, StartedTopup } from '@/features/customer/schemas/balance';
import type { ApiError } from '@/shared/lib/errors';
import { formatNaira } from '@/shared/lib/formatNaira';
import type { Result } from '@/shared/lib/result';

// What Add money works out before it asks, and what it says when they come back from Paystack.
// The server decides all of it again. Same rules and words as the website
// (`lib/wallet/add-view.js`).

const kobo = (naira: number): number => Math.round(naira * 100);

const WAYS = {
  card: { name: 'Card', line: 'If you withdraw it later, it goes back to this card' },
  bank_transfer: { name: 'Bank transfer', line: 'Can take a few minutes to arrive' },
} as const;
export type WayKey = keyof typeof WAYS;
export type Way = { key: WayKey; name: string; line: string };
const isWay = (key: string): key is WayKey => Object.hasOwn(WAYS, key);

/** The ways they can pay now, in the server's order. One this app can't word is left out. */
export const waysToAdd = (can: CanAdd): Way[] =>
  can.methods
    .filter(isWay)
    .filter((key) => !(key === 'card' && can.card_blocked))
    .map((key) => ({ key, ...WAYS[key] }));

const QUICK = [5000, 10000, 20000, 50000];
const USUAL = 20000;
const most = (can: CanAdd): number => Math.min(can.max, can.room);
export const quickAmounts = (can: CanAdd): number[] =>
  QUICK.filter((n) => n >= can.min && n <= most(can));
/** What is filled in when they arrive. */
export const usualAmount = (can: CanAdd): number => Math.max(can.min, Math.min(USUAL, most(can)));

/**
 * How much to suggest when a booking costs `shortBy` more than they have. `no_room`: the wallet
 * can't take all of it today, so adding wouldn't pay for the booking.
 */
export function amountToAdd(
  shortBy: number,
  can: CanAdd,
): { amount: number; note: 'minimum' | 'in_parts' | null } | { amount: null; note: 'no_room' } {
  const amount = Math.max(shortBy, can.min);
  const times = Math.ceil(kobo(amount) / kobo(can.max));
  if (kobo(amount) > kobo(can.room) || times > can.left_today)
    return { amount: null, note: 'no_room' };
  if (times > 1) return { amount: can.max, note: 'in_parts' };
  return { amount, note: amount > shortBy ? 'minimum' : null };
}

export type AddProblem = {
  code: 'no_amount' | 'below_minimum' | 'above_maximum' | 'wallet_full' | 'card_blocked';
  words: string;
};

export function addProblem(can: CanAdd, amount: number | null, method: WayKey): AddProblem | null {
  if (amount === null || !(amount > 0)) return { code: 'no_amount', words: 'Enter an amount' };
  if (kobo(amount) < kobo(can.min))
    return { code: 'below_minimum', words: `The least you can add is ${formatNaira(can.min)}` };
  if (kobo(amount) > kobo(can.max))
    return {
      code: 'above_maximum',
      words: `The most you can add at once is ${formatNaira(can.max)}`,
    };
  if (kobo(amount) > kobo(can.room))
    return {
      code: 'wallet_full',
      words: `Your wallet has room for ${formatNaira(can.room)} more`,
    };
  if (method === 'card' && can.card_blocked)
    return { code: 'card_blocked', words: 'You can’t add by card right now' };
  return null;
}

/** The line under the amount. `spendable`: undefined while it isn't known. */
export function addHint(
  problem: AddProblem | null,
  spendable: number | undefined,
): { words: string; wrong: boolean } {
  if (problem !== null && ['below_minimum', 'above_maximum', 'wallet_full'].includes(problem.code))
    return { words: problem.words, wrong: true };
  if (spendable !== undefined)
    return { words: `You have ${formatNaira(spendable)} now`, wrong: false };
  // Unknown or hidden balance: only ask for an amount when there isn't one.
  const words = problem?.code === 'no_amount' ? problem.words : 'This goes into your wallet';
  return { words, wrong: false };
}

function stopped(can: CanAdd): WalletCard | null {
  if (!can.enabled)
    return card(
      'Adding money isn’t open yet',
      'You can still pay for bookings by card, and refunds can come to your wallet.',
    );
  if (can.left_today < 1)
    return card(
      'That’s all for today',
      'You’ve added money as many times as you can today. Try again tomorrow.',
    );
  if (can.room < can.min)
    return card('Your wallet is full', 'Use some of what’s in it first, then you can add more.');
  if (waysToAdd(can).length > 0) return null;
  return can.card_blocked
    ? card(
        'You can’t add by card right now',
        'It’s because of a disputed payment. Contact us and we’ll help you.',
        { contact: true },
      )
    : card('You can’t add money right now', 'Try again later, or contact us.', { contact: true });
}

/** The one thing the page asks for now. Nobody is asked for their NIN when they couldn't add. */
export function addStep(
  can: CanAdd,
): { show: 'stopped'; state: WalletCard } | { show: 'identity' } | { show: 'amount' } {
  const state = stopped(can);
  if (state !== null) return { show: 'stopped', state };
  return { show: can.identity_verified ? 'amount' : 'identity' };
}

/** What a top-up's key is kept under. */
export const topupName = (amount: number, method: string): string =>
  `add:${String(kobo(amount))}:${method}`;

const REFUSED = [
  'adding_off',
  'bad_request',
  'vendor_wallet',
  'identity_required',
  'wallet_locked',
  'method_off',
  'card_blocked',
  'below_minimum',
  'above_maximum',
  'daily_limit',
  'wallet_full',
];

/**
 * What an answer to starting a top-up means. Nothing is taken until they pay on Paystack's page,
 * so a finished key can be replaced at once.
 */
export function topupAnswer(
  r: Result<StartedTopup, ApiError>,
): 'open' | 'new_key' | 'ask_again' | 'refused' {
  if (r.ok) {
    if (r.value.status !== 'pending') return 'new_key';
    const url = r.value.checkout_url;
    return url !== null && isPaymentUrl(url) ? 'open' : 'ask_again';
  }
  const code = codeOf(r.error);
  if (code === 'start_again' || code === 'idempotency_key_reused') return 'new_key';
  return code !== null && REFUSED.includes(code) ? 'refused' : 'ask_again';
}

/** How often to ask while they wait. The server asks Paystack no more often than this. */
const ASK_MS = 10_000;
const WATCH_MS = 3 * 60_000;
const ENDED = ['credited', 'problem', 'expired', 'not_found'];
/** Nothing more will be learned by asking. A status this app doesn't know is not an ending. */
export const isEnded = (status: string): boolean => ENDED.includes(status);

export type TopupView = {
  show: 'confirming' | 'added' | 'again' | 'stopped';
  card: WalletCard;
  /** Ask again after this long. */
  poll: number | null;
};

/** What they see back from Paystack. `since`: when we began to watch. */
export function topupView({
  status,
  amount,
  method,
  name,
  since,
  now,
}: {
  status: string;
  amount: number;
  method: string;
  name: string | null;
  since: number;
  now: number;
}): TopupView {
  const to = (words: string) => (name === null || name === '' ? words : `${words}, ${name}`);
  const size = formatNaira(amount);
  switch (status) {
    case 'credited':
      return {
        show: 'added',
        poll: null,
        card: card(to('It’s in your wallet'), 'Use it to pay for any booking.'),
      };
    case 'problem':
      return {
        show: 'stopped',
        poll: null,
        card: card(
          to(`We’re looking into your ${size}`),
          'We received your payment but couldn’t add it to your wallet yet. You don’t need to pay again.',
          { contact: true },
        ),
      };
    case 'expired':
      return {
        show: 'again',
        poll: null,
        card: card(
          'This payment wasn’t finished',
          `Nothing was added. If you did pay ${size}, it still comes to your wallet when we receive it.`,
        ),
      };
    case 'not_found':
      return {
        show: 'stopped',
        poll: null,
        card: card('We couldn’t find this payment', 'Look in your wallet, or contact us.', {
          contact: true,
        }),
      };
    default: {
      const watching = now - since < WATCH_MS;
      const wait =
        method === 'bank_transfer'
          ? 'A transfer can take a few minutes.'
          : 'This is usually quick.';
      const told = watching
        ? `${wait} You can leave this page, and we’ll tell you when it’s in.`
        : 'It’s taking longer than usual. You don’t need to wait here: we’ll tell you when it’s in.';
      return {
        show: 'confirming',
        poll: watching ? ASK_MS : null,
        card: card(
          to(`We’re confirming your ${size}`),
          `${told} If you didn’t finish paying, nothing was taken.`,
          {
            steps: [
              step('You started', 'On Paystack', 'done'),
              step('We confirm it', 'With Paystack', 'now'),
              step('In your wallet', 'Soon', 'next'),
            ],
          },
        ),
      };
    }
  }
}

export type Reachable = {
  kind: SavedItem['kind'];
  id: string;
  title: string;
  image: string | null;
  price: CardPrice;
};

const SELLING = ['onSale', 'fewLeft', 'almostSoldOut'];

function reachable(item: SavedItem, facts: SavedFacts, nowMs: number): Reachable | null {
  const found = (title: string | null, images: readonly string[] | null, price: CardPrice) => ({
    kind: item.kind,
    id: item.listingId,
    title: title ?? item.title ?? 'Saved place',
    image: firstHttpsImage(images) ?? firstHttpsImage([item.image ?? '']),
    price,
  });
  switch (item.kind) {
    case 'hotel': {
      const f = facts.hotel?.rows.get(item.listingId);
      return f === undefined
        ? null
        : found(f.name, f.image_urls, hotelPriceLabel(f.min_room_price));
    }
    case 'apartment': {
      const f = facts.apartment?.rows.get(item.listingId);
      return f === undefined ? null : found(f.name, f.image_urls, apartmentPriceLabel(f, []));
    }
    case 'event': {
      const f = facts.event?.rows.get(item.listingId);
      return f === undefined || !SELLING.includes(eventStock(f, nowMs))
        ? null
        : found(f.title, f.media_urls, eventPriceLabel(f, nowMs));
    }
  }
}

/** The least it costs, or null when it has no price to compare. */
function least(price: CardPrice): number | null {
  if (price === null || 'text' in price) return null;
  const from = 'min' in price ? price.min : price.amount;
  return from > 0 ? from : null;
}

/** The two they saved last (`items` come newest first) that this much pays for, at today's prices. */
export function withinReach(
  items: readonly SavedItem[],
  facts: SavedFacts,
  spendable: number,
  nowMs: number,
): Reachable[] {
  return items
    .flatMap((item) => {
      const place = reachable(item, facts, nowMs);
      const price = place === null ? null : least(place.price);
      return place !== null && price !== null && price <= spendable ? [place] : [];
    })
    .slice(0, 2);
}
