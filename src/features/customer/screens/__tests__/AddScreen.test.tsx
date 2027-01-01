import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { Pressable } from 'react-native';

import * as money from '@/features/customer/api/balanceApi';
import { useBalanceHidden } from '@/features/customer/hooks/useBalanceHidden';
import * as browser from '@/features/customer/hooks/checkoutBrowser';
import { makeQueryClient, wrapper } from '@/features/customer/hooks/__tests__/customerTestUtils';
import { topupStore } from '@/features/customer/offline/topupStore';
import type { Activity, CanAdd, StartedTopup } from '@/features/customer/schemas/balance';
import { AddScreen } from '@/features/customer/screens/AddScreen';
import { errorFromResponse, type ApiError } from '@/shared/lib/errors';
import { err, ok } from '@/shared/lib/result';
import { plainKv } from '@/shared/platform/storage';
import { Text } from '@/shared/ui';

let mockFocused = true;
jest.mock('expo-router', () => ({ useIsFocused: () => mockFocused }));
jest.mock('@/shared/platform/usePreventCapture');
jest.mock('@/shared/api/instance', () => ({
  api: {},
  clock: { serverNow: () => Date.parse('2026-12-31T13:20:00Z') },
}));
let mockIds = 0;
jest.mock('expo-crypto', () => ({
  randomUUID: () => `00000000-0000-4000-8000-${String(++mockIds).padStart(12, '0')}`,
}));
jest.mock('@/features/customer/api/balanceApi');
jest.mock('@/features/customer/hooks/checkoutBrowser');
jest.mock('@/features/customer/hooks/useProfile', () => ({
  useProfile: () => ({ profile: { name: 'Ada Obi' } }),
}));
const mockSaved = [
  {
    id: 's1',
    kind: 'hotel',
    listingId: 'h1',
    title: 'Yaba Studios',
    image: null,
    location: null,
    createdAt: '2026-12-01T00:00:00Z',
  },
];
jest.mock('@/features/customer/hooks/useSaved', () => ({ useSaved: () => ({ items: mockSaved }) }));
jest.mock('@/features/customer/hooks/useSavedFacts', () => ({
  useSavedFacts: () => ({
    facts: {
      hotel: {
        asked: new Set(['h1']),
        rows: new Map([
          [
            'h1',
            {
              id: 'h1',
              name: 'Yaba Studios',
              city: 'Lagos',
              image_urls: [],
              min_room_price: 38000,
            },
          ],
        ]),
      },
    },
  }),
}));
jest.mock('@/shared/platform/haptics', () => ({ successHaptic: jest.fn() }));

const api = jest.mocked(money);
const open = jest.mocked(browser.checkoutAndBack);
const PAGE = 'https://checkout.paystack.com/abc';
const CAN: CanAdd = {
  enabled: true,
  min: 1000,
  max: 200000,
  left_today: 5,
  room: 500000,
  methods: ['card', 'bank_transfer'],
  identity_verified: true,
  vendor: false,
  card_blocked: false,
};
const started = (over: Partial<StartedTopup> = {}): StartedTopup => ({
  id: 't1',
  amount: 20000,
  method: 'card',
  status: 'pending',
  checkout_url: PAGE,
  ...over,
});
const answered = (status: number, code: string, error = 'Said by the server.'): ApiError =>
  errorFromResponse(status, { code, error }, { get: () => null });
const newest: Activity = {
  id: 't1',
  kind: 'added',
  title: 'Money added',
  detail: null,
  photo_url: null,
  poster: false,
  amount: 20000,
  status: 'done',
  created_at: '2026-12-31T13:19:00Z',
  reference: 'BH-1',
};

function holds(spendable: number) {
  api.getBalance.mockResolvedValue(
    ok({
      balance: spendable,
      locked: false,
      known: { spendable, on_hold: 0, owed: 0 },
      vendor: false,
    }),
  );
}
async function show(payFor: Parameters<typeof AddScreen>[0]['payFor'] = null) {
  const h = {
    onBack: jest.fn(),
    onDone: jest.fn(),
    onDetails: jest.fn(),
    onOpenListing: jest.fn(),
    onHelp: jest.fn(),
    onSignIn: jest.fn(),
    onAccount: jest.fn(),
  };
  const view = await render(
    <AddScreen
      userId="u1"
      payFor={payFor}
      {...h}
      renderWallet={(about, onAdd) => (
        <Pressable onPress={onAdd}>
          <Text>{`Wallet: ${about.heading}`}</Text>
        </Pressable>
      )}
    />,
    { wrapper: wrapper(makeQueryClient()) },
  );
  return { ...h, view };
}
const press = async (name: string) => {
  await fireEvent.press(await screen.findByRole('button', { name }));
};
const keys = () => api.startTopup.mock.calls.map(([, asked]) => asked.key);

beforeEach(async () => {
  jest.clearAllMocks();
  await plainKv.delete('bh.intents');
  await topupStore.wipe();
  useBalanceHidden.setState({ hidden: false });
  open.mockResolvedValue('back');
  api.addOptions.mockResolvedValue(ok(CAN));
  api.activityList.mockResolvedValue(ok({ data: [newest], next: null }));
  api.startTopup.mockResolvedValue(ok(started()));
  api.getTopup.mockResolvedValue(ok(started()));
  holds(52500);
});

it('pays on Paystack’s page, then shows it in the wallet once the server says so', async () => {
  const h = await show();
  expect(await screen.findByText('You have ₦52,500 now')).toBeTruthy();
  holds(72500);
  api.getTopup.mockResolvedValue(ok(started({ status: 'credited' })));
  await press('Add ₦20,000');
  expect(await screen.findByText('It’s in your wallet, Ada')).toBeTruthy();
  expect(api.startTopup).toHaveBeenCalledWith(
    {},
    { amount: 20000, method: 'card', key: expect.any(String) as string },
  );
  expect(open).toHaveBeenCalledWith(PAGE);
  expect(await screen.findByText('₦72,500')).toBeTruthy();
  expect(screen.getByText('₦52,500')).toBeTruthy(); // you had
  await fireEvent.press(
    screen.getByRole('button', { name: 'Yaba Studios, From 38,000 naira a night' }),
  );
  expect(h.onOpenListing).toHaveBeenCalledWith('hotel', 'h1');
  await press('See the details');
  expect(h.onDetails).toHaveBeenCalledWith('t1');
  await waitFor(async () => {
    expect(await topupStore.list('u1')).toEqual([]);
  });
});

it('a hidden balance isn’t told here either, before or after', async () => {
  useBalanceHidden.setState({ hidden: true });
  await show();
  expect(await screen.findByText('This goes into your wallet')).toBeTruthy();
  holds(72500);
  api.getTopup.mockResolvedValue(ok(started({ status: 'credited' })));
  await press('Add ₦20,000');
  expect(await screen.findByText('It’s in your wallet, Ada')).toBeTruthy();
  expect(screen.queryByText('Balance now')).toBeNull();
  expect(screen.queryByText('₦72,500')).toBeNull();
});

it('coming back without paying is not an error, and the same page opens again', async () => {
  await show();
  await press('Add ₦20,000');
  const wallet = await screen.findByText('Wallet: We’re confirming your ₦20,000, Ada');
  expect(await topupStore.list('u1')).toHaveLength(1);
  await fireEvent.press(wallet); // Add money
  await press('Add ₦20,000');
  await screen.findByText('Wallet: We’re confirming your ₦20,000, Ada');
  expect(new Set(keys()).size).toBe(1);
  expect(keys()).toHaveLength(2);
});

it('leaves out what they had when something else moved since', async () => {
  api.activityList.mockResolvedValue(ok({ data: [{ ...newest, id: 'other' }], next: null }));
  api.getTopup.mockResolvedValue(ok(started({ status: 'credited' })));
  await show();
  await press('Add ₦20,000');
  expect(await screen.findByText('Balance now')).toBeTruthy();
  await screen.findByText('₦52,500');
  expect(screen.queryByText('You had')).toBeNull();
});

it('sends the amount and the way they chose, once', async () => {
  let answer: (v: Awaited<ReturnType<typeof money.startTopup>>) => void = () => undefined;
  api.startTopup.mockReturnValue(
    new Promise((r) => {
      answer = r;
    }),
  );
  await show();
  await fireEvent.press(await screen.findByRole('radio', { name: '₦50,000' }));
  await fireEvent.press(
    screen.getByRole('radio', { name: 'Bank transfer, Can take a few minutes to arrive' }),
  );
  const add = screen.getByRole('button', { name: 'Add ₦50,000' });
  await fireEvent.press(add);
  await fireEvent.press(add);
  await waitFor(() => {
    expect(api.startTopup).toHaveBeenCalledTimes(1);
  });
  await act(async () => {
    answer(ok(started()));
    await Promise.resolve();
  });
  expect(api.startTopup).toHaveBeenCalledTimes(1);
  expect(api.startTopup.mock.calls[0]?.[1]).toMatchObject({
    amount: 50000,
    method: 'bank_transfer',
  });
});

it('never opens a page that isn’t Paystack’s', async () => {
  api.startTopup.mockResolvedValue(ok(started({ checkout_url: 'https://pay.example.com/x' })));
  await show();
  await press('Add ₦20,000');
  expect(await screen.findByText('The payment page didn’t open')).toBeTruthy();
  expect(open).not.toHaveBeenCalled();
});

it('makes a new key, once, when the kept one is finished', async () => {
  api.startTopup
    .mockResolvedValueOnce(err(answered(409, 'start_again')))
    .mockResolvedValueOnce(ok(started()));
  await show();
  await press('Add ₦20,000');
  await screen.findByText('Wallet: We’re confirming your ₦20,000, Ada');
  expect(new Set(keys()).size).toBe(2);

  jest.clearAllMocks();
  api.startTopup.mockResolvedValue(err(answered(409, 'start_again')));
  await fireEvent.press(screen.getByText(/^Wallet:/));
  await press('Add ₦20,000');
  expect(await screen.findByText('The payment page didn’t open')).toBeTruthy();
  expect(api.startTopup).toHaveBeenCalledTimes(2);
});

it('sends nothing when the phone can’t keep the key, and opens nothing it can’t find again', async () => {
  const set = jest.spyOn(plainKv, 'set').mockRejectedValue(new Error('disk full'));
  await show();
  await press('Add ₦20,000');
  expect(await screen.findByText(/Free up some space/)).toBeTruthy();
  expect(api.startTopup).not.toHaveBeenCalled();
  set.mockRestore();
  const put = jest.spyOn(topupStore, 'put').mockRejectedValue(new Error('disk full'));
  await press('Add ₦20,000');
  await waitFor(() => {
    expect(api.startTopup).toHaveBeenCalledTimes(1);
  });
  expect(open).not.toHaveBeenCalled();
  put.mockRestore();
});

it('says a refusal in the server’s words, and too many tries as neither refused nor failed', async () => {
  api.startTopup.mockResolvedValueOnce(err(answered(409, 'daily_limit', 'That’s five today.')));
  await show();
  await press('Add ₦20,000');
  expect(await screen.findByText('That’s five today.')).toBeTruthy();
  api.startTopup.mockResolvedValueOnce(err(answered(429, 'rate_limited')));
  await press('Add ₦20,000');
  expect(await screen.findByText('That’s too many tries for now')).toBeTruthy();
});

it('says when a payment wasn’t finished, above the form', async () => {
  api.getTopup.mockResolvedValue(ok(started({ status: 'expired' })));
  await show();
  await press('Add ₦20,000');
  expect(await screen.findByText('This payment wasn’t finished')).toBeTruthy();
  expect(screen.getByRole('button', { name: 'Add ₦20,000' })).toBeTruthy();
});

it('asks for a NIN first, and says when adding isn’t open or can’t be read', async () => {
  api.addOptions.mockResolvedValue(ok({ ...CAN, identity_verified: false }));
  const first = await show();
  expect(await screen.findByText('First, your NIN')).toBeTruthy();
  await first.view.unmount();
  api.addOptions.mockResolvedValue(ok({ ...CAN, enabled: false }));
  const second = await show();
  expect(await screen.findByText('Adding money isn’t open yet')).toBeTruthy();
  await second.view.unmount();
  api.addOptions.mockResolvedValue(err({ kind: 'network' }));
  await show();
  expect(await screen.findByText('We can’t reach your wallet, Ada')).toBeTruthy();
});

it('keeps the amount and the way they chose when they try again', async () => {
  await show();
  await fireEvent.press(await screen.findByRole('radio', { name: '₦5,000' }));
  await fireEvent.press(
    screen.getByRole('radio', { name: 'Bank transfer, Can take a few minutes to arrive' }),
  );
  api.startTopup.mockResolvedValue(ok(started({ amount: 5000, method: 'bank_transfer' })));
  await press('Add ₦5,000');
  await fireEvent.press(await screen.findByText(/^Wallet: We’re confirming your ₦5,000/));
  expect(await screen.findByRole('button', { name: 'Add ₦5,000' })).toBeTruthy();
  expect(
    screen.getByRole('radio', { name: 'Bank transfer, Can take a few minutes to arrive' }),
  ).toBeChecked();
});

it('keeps what they typed when a try after an unfinished one is refused', async () => {
  api.getTopup.mockResolvedValue(ok(started({ status: 'expired' })));
  await show();
  await press('Add ₦20,000');
  await screen.findByText('This payment wasn’t finished');
  await fireEvent.press(screen.getByRole('radio', { name: '₦10,000' }));
  api.startTopup.mockResolvedValue(err(answered(409, 'daily_limit', 'That’s five today.')));
  await press('Add ₦10,000');
  expect(await screen.findByText('That’s five today.')).toBeTruthy();
  expect(screen.getByRole('button', { name: 'Add ₦10,000' })).toBeTruthy();
});

describe('for a booking', () => {
  it('starts with what is missing, and goes back once the server says it is in', async () => {
    const onCredited = jest.fn();
    api.startTopup.mockResolvedValue(ok(started({ amount: 8000 })));
    api.getTopup.mockResolvedValue(ok(started({ amount: 8000, status: 'credited' })));
    await show({ short: 8000, onCredited });
    expect(await screen.findByText('Your booking is ₦8,000 more than you have.')).toBeTruthy();
    expect(screen.queryByRole('radio', { name: '₦20,000' })).toBeNull();
    await press('Add ₦8,000');
    await waitFor(() => {
      expect(onCredited.mock.calls).toEqual([[8000]]);
    });
    expect(screen.queryByText('It’s in your wallet, Ada')).toBeNull();
  });

  it('with another page open on top, it is noted but nothing is closed', async () => {
    const onCredited = jest.fn();
    api.startTopup.mockResolvedValue(ok(started({ amount: 8000 })));
    api.getTopup.mockResolvedValue(ok(started({ amount: 8000, status: 'credited' })));
    const h = await show({ short: 8000, onCredited });
    await screen.findByRole('button', { name: 'Add ₦8,000' });
    open.mockImplementationOnce(() => {
      mockFocused = false;
      return Promise.resolve('back');
    });
    await press('Add ₦8,000');
    await waitFor(() => {
      expect(onCredited).toHaveBeenCalledTimes(1);
    });
    expect(h.onBack).not.toHaveBeenCalled();
    mockFocused = true;
  });

  it('coming back without paying doesn’t say it is in', async () => {
    const onCredited = jest.fn();
    await show({ short: 8000, onCredited });
    await press('Add ₦8,000');
    await screen.findByText(/^Wallet: We’re confirming/);
    expect(onCredited).not.toHaveBeenCalled();
  });

  it('short by less than the least they can add', async () => {
    await show({ short: 400, onCredited: jest.fn() });
    expect(await screen.findByRole('button', { name: 'Add ₦1,000' })).toBeTruthy();
    expect(screen.getByText(/The least you can add is ₦1,000/)).toBeTruthy();
  });

  it('a wallet that can’t take enough leads back to the booking', async () => {
    const h = await show({ short: 600000, onCredited: jest.fn() });
    expect(await screen.findByText('Your wallet can’t take enough for this booking')).toBeTruthy();
    await press('Back to my booking');
    expect(h.onBack).toHaveBeenCalledTimes(1);
  });
});
