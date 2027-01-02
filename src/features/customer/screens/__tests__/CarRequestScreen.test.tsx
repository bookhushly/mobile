import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { Linking, StyleSheet, type ViewStyle } from 'react-native';

import { useCarActions, useCarReview } from '@/features/customer/hooks/useCarActions';
import { useCarDraft } from '@/features/customer/hooks/useCarDraft';
import {
  useCarPayment,
  usePayOnOpen,
  type CarPayState,
} from '@/features/customer/hooks/useCarPayment';
import { useCarRequest } from '@/features/customer/hooks/useCarRequests';
import type { CarOffer, CarRequest } from '@/features/customer/schemas/carRental';
import { CarQuoteScreen } from '@/features/customer/screens/CarQuoteScreen';
import { CarRequestScreen } from '@/features/customer/screens/CarRequestScreen';
import type { WalletWay } from '@/features/customer/hooks/useWalletWay';

const mockWay = jest.fn<WalletWay, unknown[]>();
jest.mock('@/features/customer/hooks/useWalletWay', () => ({
  useWalletWay: (...asked: unknown[]) => mockWay(...asked),
}));
const WAY: WalletWay = {
  choice: null,
  picked: 'card',
  pick: jest.fn(),
  step: null,
  hasMoney: false,
  settled: true,
  updating: false,
  credited: null,
  add: jest.fn(),
};
jest.mock('expo-router', () => ({ useIsFocused: () => true }));
// Jest's window has text at 2x; the pick-up buttons' row is checked at the normal size.
jest.mock('react-native/Libraries/Utilities/useWindowDimensions', () => ({
  __esModule: true,
  default: () => ({ width: 390, height: 844, scale: 3, fontScale: 1 }),
}));
// The screens are shared (useRequestScreen, QuoteScreen) and read through the generic hooks; the
// car names wrap them, so both answer from the same mock (the kind argument is ignored).
jest.mock('@/features/customer/hooks/useCarRequests', () => {
  const one = jest.fn();
  return {
    useCarRequest: one,
    useRfqRequest: (_k: unknown, u: string, id: string): unknown => one(u, id),
  };
});
jest.mock('@/features/customer/hooks/useCarActions', () => {
  const actions = jest.fn();
  const review = jest.fn();
  return {
    useCarActions: actions,
    useRfqActions: (_k: unknown, u: string, id: string): unknown => actions(u, id),
    useCarReview: review,
    useRfqReview: (_k: unknown, u: string, id: string): unknown => review(u, id),
  };
});
jest.mock('@/features/customer/hooks/useCarPayment', () => {
  const payment = jest.fn();
  return {
    ...jest.requireActual<Record<string, unknown>>('@/features/customer/hooks/useCarPayment'),
    useCarPayment: payment,
    useRfqPayment: (_k: unknown, u: string, id: string, m: boolean): unknown => payment(u, id, m),
  };
});
jest.mock('@/features/customer/offline/carPayStore', () => ({ carPayStore: {} }));
jest.mock('@/features/customer/hooks/useCheckoutData', () => ({
  useServiceCharge: () => mockCharge(),
}));
const mockCharge = jest.fn((): { data: unknown } => ({ data: null }));
jest.mock('@/shared/api/instance', () => ({ clock: { serverNow: () => mockNow } }));
const mockNow = Date.parse('2026-12-01T10:00:00Z');

const mockRequest = jest.mocked(useCarRequest);
const mockActions = jest.mocked(useCarActions);
const mockPayment = jest.mocked(useCarPayment);

const offer = (over: Partial<CarOffer>): CarOffer => ({
  id: 'o1',
  amount: 114000,
  message: 'Full tank.',
  pricingModel: null,
  status: 'pending',
  expiresAt: null,
  imageUrls: [],
  vendor: { id: 'v1', name: 'Ikeja Car Hire', rating: 4.6, reviewCount: 22 },
  vehicle: {
    make: 'Toyota',
    model: 'Camry',
    year: 2019,
    seats: 5,
    type: 'sedan',
    imageUrls: [],
    verified: true,
    plate: null,
  },
  driver: { name: 'Tunde A.', years: 9, photoUrl: null, verified: true },
  ...over,
});

const request = (over: Partial<CarRequest>): CarRequest => ({
  id: 'r1',
  status: 'open',
  tripType: 'chauffeur',
  vehicleType: 'sedan',
  pickupState: 'Lagos',
  pickupAddress: 'Allen Avenue',
  destinationState: null,
  destinationAddress: null,
  pickupDate: '2026-12-04',
  returnDate: '2026-12-06',
  pickupTime: '09:00',
  passengers: 4,
  purpose: null,
  notes: null,
  pricingModel: null,
  urgent: false,
  expiresAt: '2026-12-04T13:00:00Z',
  createdAt: '2026-12-01T09:00:00Z',
  vendorCompletedAt: null,
  offerCount: 0,
  selectedVendor: null,
  selectedOffer: null,
  offers: [],
  ...over,
});

let actions: { select: jest.Mock; cancel: jest.Mock; confirmDone: jest.Mock; busy: null };
let pay: {
  state: CarPayState;
  pay: jest.Mock;
  payWithWallet: jest.Mock;
  unsure: boolean;
  checkAgain: jest.Mock;
  paymentOpen: jest.Mock;
};

function show(r: CarRequest) {
  mockRequest.mockReturnValue({
    request: r,
    loading: false,
    failed: false,
    error: null,
    refetch: jest.fn(() => Promise.resolve()),
    isStale: false,
  });
}

beforeEach(() => {
  jest.clearAllMocks();
  mockWay.mockReturnValue(WAY);
  actions = {
    select: jest.fn(() => Promise.resolve({ kind: 'ok', value: {} })),
    cancel: jest.fn(() => Promise.resolve({ kind: 'ok', value: { refund: 'none' } })),
    confirmDone: jest.fn(() => Promise.resolve({ kind: 'ok', value: {} })),
    busy: null,
  };
  mockActions.mockReturnValue(actions);
  jest.mocked(useCarReview).mockReturnValue({
    state: { kind: 'idle' },
    post: jest.fn(),
    reset: jest.fn(),
  });
  pay = {
    state: { kind: 'idle' },
    pay: jest.fn(),
    payWithWallet: jest.fn(),
    unsure: false,
    checkAgain: jest.fn(),
    paymentOpen: jest.fn(() => Promise.resolve('clear')),
  };
  mockPayment.mockReturnValue(pay);
});

const screenFor = (over: Partial<Parameters<typeof CarRequestScreen>[0]> = {}) => (
  <CarRequestScreen
    userId="u1"
    id="r1"
    onBack={jest.fn()}
    onAddMoney={jest.fn()}
    onSeeQuotes={jest.fn()}
    onAskAgain={jest.fn()}
    {...over}
  />
);

describe('CarRequestScreen', () => {
  it('waiting: says where it went, the real deadline, and offers to cancel', async () => {
    show(request({}));
    await render(screenFor());
    expect(screen.getByText('Your request is out')).toBeTruthy();
    expect(screen.getByText('Open until Fri 4 Dec, 2:00 pm')).toBeTruthy();
    await fireEvent.press(screen.getByTestId('car-cancel'));
    await fireEvent.press(screen.getByTestId('car-cancel-confirm'));
    expect(actions.cancel).toHaveBeenCalledWith('');
  });

  it('quotes: the count and range, then one next step', async () => {
    const onSeeQuotes = jest.fn();
    show(
      request({
        offerCount: 2,
        offers: [offer({ id: 'a', amount: 156000 }), offer({ id: 'b', amount: 114000 })],
      }),
    );
    await render(screenFor({ onSeeQuotes }));
    expect(
      screen.getByText('From ₦114,000 for the 3 days. More may come until Fri 4 Dec, 2:00 pm.'),
    ).toBeTruthy();
    expect(screen.getByText('₦114,000 to ₦156,000')).toBeTruthy();
    await fireEvent.press(screen.getByRole('button', { name: 'See 2 quotes' }));
    expect(onSeeQuotes).toHaveBeenCalled();
    // Nobody has to choose a quote to be able to call it off.
    expect(screen.getByRole('button', { name: 'Cancel request' })).toBeTruthy();
  });

  it('no quotes: nothing charged, and Ask again keeps the answers with the change', async () => {
    const onAskAgain = jest.fn();
    show(request({ status: 'expired' }));
    await render(screenFor({ onAskAgain }));
    expect(screen.getByText(/Nothing was charged/)).toBeTruthy();
    await fireEvent.press(screen.getByRole('radio', { name: 'Any car' }));
    await fireEvent.press(screen.getByTestId('car-ask-again'));
    expect(onAskAgain).toHaveBeenCalled();
    const s = useCarDraft.getState();
    expect(s.step).toBe('check');
    expect(s.draft).toMatchObject({
      vehicleType: null,
      pickupState: 'Lagos',
      pickupDate: '2026-12-04',
    });
  });

  it('chosen: Pay shows the quote’s amount, and opens checkout once when asked to', async () => {
    show(
      request({
        status: 'matched',
        selectedVendor: { id: 'v1', name: 'Ikeja Car Hire', phone: null },
        selectedOffer: offer({}),
      }),
    );
    usePayOnOpen.getState().ask('r1');
    await render(screenFor());
    expect(pay.pay).toHaveBeenCalledTimes(1);
    await fireEvent.press(screen.getByRole('button', { name: 'Pay ₦114,000' }));
    expect(pay.pay).toHaveBeenCalledTimes(2);
  });

  it('while a payment may be under way, Cancel is not offered', async () => {
    mockPayment.mockReturnValue({ ...pay, state: { kind: 'notYet' } });
    show(
      request({
        status: 'matched',
        selectedVendor: { id: 'v1', name: 'Ikeja Car Hire', phone: null },
        selectedOffer: offer({}),
      }),
    );
    await render(screenFor());
    expect(screen.getByTestId('car-check-again')).toBeTruthy();
    expect(screen.queryByTestId('car-cancel')).toBeNull();
  });

  it('cancelling a paid booking says the refund has started', async () => {
    actions.cancel.mockResolvedValueOnce({ kind: 'ok', value: { refund: 'pending' } });
    show(
      request({
        status: 'paid',
        selectedVendor: { id: 'v1', name: 'Ikeja Car Hire', phone: null },
        selectedOffer: offer({}),
      }),
    );
    await render(screenFor());
    await fireEvent.press(screen.getByRole('button', { name: 'Cancel booking' }));
    await fireEvent.press(screen.getByTestId('car-cancel-confirm'));
    expect(screen.getByText('Cancelled. A refund has been started.')).toBeTruthy();
  });

  it('booked: the car, pick-up with Directions and Call, and confirm only once the company marks it done', async () => {
    show(
      request({
        status: 'in_progress',
        selectedVendor: { id: 'v1', name: 'Ikeja Car Hire', phone: '+2348011111111' },
        selectedOffer: offer({}),
      }),
    );
    await render(screenFor());
    expect(screen.getByText('Toyota Camry 2019')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Directions' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Call Ikeja Car Hire' })).toBeTruthy();
    // Side by side on a 390 pt phone (358 inside the gutters), one above the other at 360 (328).
    const row = StyleSheet.flatten(
      screen.getByTestId('car-pickup-actions').props.style as ViewStyle,
    );
    const each = StyleSheet.flatten(
      screen.getByTestId('car-directions-slot').props.style as ViewStyle,
    );
    expect(row.flexWrap).toBe('wrap');
    const pair = 2 * Number(each.flexBasis) + Number(row.columnGap);
    expect(pair).toBeLessThanOrEqual(358);
    expect(pair).toBeGreaterThan(328);
    expect(screen.getByRole('button', { name: 'Confirm trip’s done' })).toBeDisabled();
    expect(screen.getByText('Available once Ikeja Car Hire marks the trip done')).toBeTruthy();
  });

  it('a request that is not yours, or gone, says so without a retry loop', async () => {
    mockRequest.mockReturnValue({
      request: null,
      loading: false,
      failed: true,
      error: { kind: 'notFound' },
      refetch: jest.fn(() => Promise.resolve()),
      isStale: false,
    });
    await render(screenFor());
    expect(screen.getByText('This request wasn’t found')).toBeTruthy();
  });
});

describe('CarQuoteScreen', () => {
  it('shows the car first, then confirms and chooses the quote', async () => {
    const onChosen = jest.fn();
    show(request({ offerCount: 2, offers: [offer({}), offer({ id: 'o2', amount: 150000 })] }));
    await render(
      <CarQuoteScreen userId="u1" id="r1" offerId="o1" onBack={jest.fn()} onChosen={onChosen} />,
    );
    expect(screen.getByText('3 days · ₦38,000 a day')).toBeTruthy();
    await fireEvent.press(screen.getByTestId('car-choose'));
    expect(screen.getByText(/The other quote will be declined/)).toBeTruthy();
    await fireEvent.press(screen.getByTestId('car-choose-confirm'));
    expect(actions.select).toHaveBeenCalledWith('o1');
    expect(onChosen).toHaveBeenCalled();
  });

  it('a quote taken by then says so, and keeps the sheet open', async () => {
    actions.select.mockResolvedValueOnce({ kind: 'refused', code: 'offer_unavailable' });
    const onChosen = jest.fn();
    show(request({ offerCount: 1, offers: [offer({})] }));
    await render(
      <CarQuoteScreen userId="u1" id="r1" offerId="o1" onBack={jest.fn()} onChosen={onChosen} />,
    );
    await fireEvent.press(screen.getByTestId('car-choose'));
    await fireEvent.press(screen.getByTestId('car-choose-confirm'));
    expect(
      screen.getByText('That quote isn’t available any more. Choose another one.'),
    ).toBeTruthy();
    expect(onChosen).not.toHaveBeenCalled();
  });
});

describe('paying a chosen quote from the wallet', () => {
  const chosen = () => {
    show(request({ status: 'matched', selectedOffer: offer({ status: 'accepted' }) }));
  };
  const ENOUGH: WalletWay = {
    ...WAY,
    choice: {
      state: 'enough',
      label: 'Wallet, ₦120,000',
      line: 'You’ll have ₦6,000 left',
      shortBy: 0,
    },
    hasMoney: true,
  };

  it('shows Pay working while the wallet is read, then leaves it to them after a while', async () => {
    jest.useFakeTimers();
    try {
      chosen();
      mockWay.mockReturnValue({ ...WAY, settled: false });
      usePayOnOpen.getState().ask('r1');
      const view = await render(screenFor());
      expect(screen.getByTestId('car-pay').props.accessibilityState).toMatchObject({ busy: true });
      await act(() => {
        jest.advanceTimersByTime(8000);
      });
      expect(screen.getByTestId('car-pay').props.accessibilityState).toMatchObject({ busy: false });
      // Read at last: too late to open a payment page over them.
      mockWay.mockReturnValue(WAY);
      await view.rerender(screenFor());
      expect(pay.pay).not.toHaveBeenCalled();
    } finally {
      jest.useRealTimers();
    }
  });

  it('Choose and pay waits for someone with money in their wallet to choose', async () => {
    chosen();
    mockWay.mockReturnValue({ ...ENOUGH, settled: false });
    usePayOnOpen.getState().ask('r1');
    const view = await render(screenFor());
    expect(pay.pay).not.toHaveBeenCalled();
    mockWay.mockReturnValue(ENOUGH);
    await view.rerender(screenFor());
    expect(pay.pay).not.toHaveBeenCalled();
    expect(usePayOnOpen.getState().id).toBeNull();
    expect(screen.getByRole('radio', { name: /^Wallet, ₦120,000/ })).toBeTruthy();
  });

  it('Pay sends the total on screen', async () => {
    chosen();
    mockWay.mockReturnValue({
      ...ENOUGH,
      picked: 'wallet',
      step: { action: 'pay', note: 'Paid straight away from your wallet', hello: null },
    });
    await render(screenFor());
    await fireEvent.press(screen.getByTestId('car-pay'));
    expect(pay.payWithWallet).toHaveBeenCalledWith(114000);
    expect(pay.pay).not.toHaveBeenCalled();
  });

  it('short: Add money', async () => {
    chosen();
    const onAddMoney = jest.fn();
    mockWay.mockReturnValue({
      ...ENOUGH,
      picked: 'wallet',
      step: {
        action: 'add',
        amount: 8000,
        shortBy: 8000,
        note: 'Add it, then come back here to pay',
        hello: null,
      },
    });
    await render(screenFor({ onAddMoney }));
    await fireEvent.press(screen.getByRole('button', { name: 'Add ₦8,000' }));
    expect(onAddMoney).toHaveBeenCalledTimes(1);
    expect(pay.payWithWallet).not.toHaveBeenCalled();
  });
});

describe('a payment that was taken but not matched', () => {
  const TAKEN =
    'We’ve got your payment, but something doesn’t match. Our team is checking it, so please don’t pay again.';
  const chosen = () => request({ status: 'matched', selectedOffer: offer({ status: 'accepted' }) });

  it('says our team is checking it, and how to reach them', async () => {
    const mail = jest.spyOn(Linking, 'openURL').mockResolvedValue(true);
    pay.state = { kind: 'notYet', taken: true };
    show(chosen());
    await render(screenFor());
    expect(screen.getByText(TAKEN)).toBeTruthy();
    expect(screen.queryByText(/Check again in a minute/)).toBeNull();
    await fireEvent.press(screen.getByTestId('car-pay-report'));
    expect(mail).toHaveBeenCalledWith(expect.stringMatching(/^mailto:/));
    mail.mockRestore();
  });

  it('one that is only not confirmed yet keeps its words', async () => {
    pay.state = { kind: 'notYet' };
    show(chosen());
    await render(screenFor());
    expect(screen.getByText(/Check again in a minute/)).toBeTruthy();
    expect(screen.queryByTestId('car-pay-report')).toBeNull();
  });

  it('can’t be cancelled: the sheet closes on the page that says why', async () => {
    pay.paymentOpen.mockResolvedValue('taken');
    show(chosen());
    await render(screenFor());
    await fireEvent.press(screen.getByTestId('car-cancel'));
    expect(screen.queryByText(/Nothing has been charged/)).toBeNull();
    await fireEvent.press(screen.getByTestId('car-cancel-confirm'));
    expect(actions.cancel).not.toHaveBeenCalled();
    expect(screen.queryByTestId('car-cancel-confirm')).toBeNull();
  });
});
