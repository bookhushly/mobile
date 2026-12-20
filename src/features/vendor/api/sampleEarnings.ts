import { sampleToday } from '@/features/vendor/api/sampleToday';
import type { Activity, Earnings } from '@/features/vendor/domain/earnings';
import { isQuoteKind, type ServedKind } from '@/features/vendor/domain/vendorProfile';

// SAMPLE DATA (hotel, apartment and event vendors' Earnings, until the web ships routes for them).
// Quote vendors' sample matches the live shape: no withdraw (web #274), a default payout account.

const DAY = 86_400_000;
const iso = (ms: number) => new Date(ms).toISOString();

function walletActivity(nowMs: number): Activity[] {
  return [
    {
      id: 'a1',
      kind: 'payout',
      title: 'Fridge to Ikorodu',
      at: iso(nowMs - 3 * DAY),
      amount: 25_200,
      status: 'completed',
    },
    {
      id: 'a2',
      kind: 'withdrawal',
      title: 'To GTBank ••42',
      at: iso(nowMs - 5 * DAY),
      amount: 150_000,
      status: 'completed',
    },
    {
      id: 'a3',
      kind: 'payout',
      title: 'Office move, Ikoyi',
      at: iso(nowMs - 6 * DAY),
      amount: 120_000,
      status: 'completed',
    },
    {
      id: 'a4',
      kind: 'payout',
      title: 'Parcel to Lekki',
      at: iso(nowMs - 9 * DAY),
      amount: 18_000,
      status: 'completed',
    },
  ];
}

function bankActivity(nowMs: number): Activity[] {
  return [
    {
      id: 'b1',
      kind: 'bankPayout',
      title: 'Bookings, 3 nights',
      at: iso(nowMs - DAY),
      amount: 186_000,
      status: 'completed',
    },
    {
      id: 'b2',
      kind: 'bankPayout',
      title: 'Bookings, 2 nights',
      at: iso(nowMs - 4 * DAY),
      amount: 124_000,
      status: 'completed',
    },
  ];
}

export function sampleEarnings(kind: ServedKind, nowMs: number): Earnings {
  const month = sampleToday(kind, nowMs).month;
  if (!isQuoteKind(kind))
    return {
      rail: 'bank',
      month,
      wallet: null,
      payoutAccount: { state: 'set', bankName: 'Access Bank', last4: '0417' },
      activity: bankActivity(nowMs),
    };
  return {
    rail: 'wallet',
    month,
    wallet: sampleToday(kind, nowMs).wallet,
    payoutAccount: { state: 'set', bankName: 'GTBank', last4: '0042' },
    activity: walletActivity(nowMs),
  };
}
