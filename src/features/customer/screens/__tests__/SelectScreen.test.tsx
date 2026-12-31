import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { AccessibilityInfo } from 'react-native';

import {
  roomAvailability,
  serviceCharge,
  validatePromo,
} from '@/features/customer/api/checkoutApi';
import { checkoutDb } from '@/features/customer/api/checkoutDb';
import type { ApartmentListing, HotelListing } from '@/features/customer/api/listingDetailDb';
import { useCreateBooking, type CreateState } from '@/features/customer/hooks/useCreateBooking';
import { useListing } from '@/features/customer/hooks/useListing';
import { useProfile } from '@/features/customer/hooks/useProfile';
import { useSignInPrompt } from '@/features/customer/hooks/useSignInPrompt';
import {
  apartmentDetail,
  eventDetail,
  hotelDetail,
  pricingRule,
  roomRate,
  roomType,
  type EventDetail,
} from '@/features/customer/schemas/listings';
import type { CustomQuestion } from '@/features/customer/schemas/checkout';
import { SelectScreen } from '@/features/customer/screens/SelectScreen';

jest.mock('expo-router', () => ({ useIsFocused: () => true }));
// The native status bar, mounted under the 429 test's fake timers, leaves the next test hanging on
// Node 22 (CI). Select's tests don't assert on it.
jest.mock('expo-status-bar', () => ({ StatusBar: () => null }));
// Factories, not automocks: an automock loads the real module (supabase → native storage).
jest.mock('@/features/customer/hooks/useListing', () => ({ useListing: jest.fn() }));
jest.mock('@/features/customer/hooks/useProfile', () => ({ useProfile: jest.fn() }));
jest.mock('@/features/customer/hooks/useCreateBooking', () => ({ useCreateBooking: jest.fn() }));
jest.mock('@/features/customer/api/checkoutDb', () => ({
  checkoutDb: {
    eventQuestions: jest.fn(),
    hotelExtras: jest.fn(),
    apartmentExtras: jest.fn(),
    findRecentEventBooking: jest.fn(),
  },
}));
jest.mock('@/features/customer/api/checkoutApi', () => ({
  roomAvailability: jest.fn(() =>
    Promise.resolve({
      ok: true,
      value: { totalRooms: 5, bookedCount: 0, freeRooms: 5, available: true },
    }),
  ),
  serviceCharge: jest.fn(),
  validatePromo: jest.fn(),
}));
jest.mock('@/shared/api/instance', () => ({ api: {}, clock: { serverNow: () => mockNow } }));
// Controller ruling: switches are forced per test through this module.
jest.mock('@/shared/config/features', () => ({
  get CHECKOUT_STAYS_ENABLED() {
    return mockFlags.stays;
  },
  get CHECKOUT_EVENTS_ENABLED() {
    return mockFlags.events;
  },
  CHECKOUT_PAYMENTS_ENABLED: true,
  CUSTOMER_TOUR_ENABLED: true,
}));

const mockNow = Date.parse('2026-10-21T09:00:00Z'); // Wed 21 Oct, 10:00 Lagos
const mockFlags = { stays: true, events: true };

const mockListing = jest.mocked(useListing);
const mockProfile = jest.mocked(useProfile);
const mockCreate = jest.mocked(useCreateBooking);
const mockDb = jest.mocked(checkoutDb);

const ID = '0b6f1f4e-2c1a-4f6e-9a39-6f0e7d2b9c11';
const ROOM = '7d1c2b3a-4e5f-4a6b-8c7d-9e0f1a2b3c4d';

const HOTEL: HotelListing = {
  hotel: hotelDetail.parse({ id: ID, name: 'Harbour Suites' }),
  roomTypes: [
    roomType.parse({
      id: ROOM,
      hotel_id: ID,
      name: 'Deluxe king',
      max_occupancy: 2,
      base_price: 60000,
    }),
  ],
  rates: [
    roomRate.parse({
      id: 'r1',
      room_type_id: ROOM,
      beds: { king: 1 },
      price_per_night: 60000,
      is_default: true,
    }),
  ],
};
const APARTMENT: ApartmentListing = {
  apartment: apartmentDetail.parse({
    id: ID,
    name: 'Lekki loft',
    max_guests: 4,
    price_per_night: 50000,
    minimum_stay: 3,
  }),
  rules: [],
};
function event(packages: unknown[]): EventDetail {
  return eventDetail.parse({
    id: ID,
    title: 'Afrobeats night',
    active: true,
    availability: 'available',
    event_date: '2026-11-07T00:00:00',
    event_time: '2026-11-07T18:00:00+00:00',
    price: 0,
    ticket_packages: packages,
  });
}
const PAID = event([
  { name: 'Regular', price: 5000, remaining: 100, total: 100 },
  { name: 'VIP', price: 25000, remaining: 100, total: 100 },
]);
const FREE = event([{ name: 'Entry', price: 0, remaining: 100, total: 100 }]);

const PROFILE = {
  id: 'u1',
  email: 'ada@example.com',
  name: 'Ada Obi',
  phone: '+2348031234567',
  state: null,
  address: null,
};

const submit = jest.fn((..._args: unknown[]) => Promise.resolve());
const checkAgain = jest.fn(() => Promise.resolve());
function createState(state: CreateState, created: { bookingId: string } | null = null) {
  mockCreate.mockReturnValue({ submit, checkAgain, state, created });
}

const refetchListing = jest.fn(() => Promise.resolve(undefined));
function given(data: HotelListing | ApartmentListing | EventDetail, name = PROFILE.name) {
  mockListing.mockReturnValue({ data, error: false, apiError: null, refetch: refetchListing });
  mockProfile.mockReturnValue({
    profile: { ...PROFILE, name },
    loading: false,
    error: false,
    refetch: jest.fn(() => Promise.resolve()),
  });
}

const onCreated = jest.fn();
async function open(kind: 'hotel' | 'apartment' | 'event', roomTypeId: string | null = null) {
  // gcTime Infinity: no 5-minute GC timer after unmount to keep the Jest worker alive.
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: Infinity } },
  });
  const tree = () => (
    <QueryClientProvider client={client}>
      <SelectScreen
        kind={kind}
        listingId={ID}
        roomTypeId={roomTypeId}
        rateId={null}
        userId="u1"
        email="ada@example.com"
        modePending={false}
        onBack={jest.fn()}
        onCreated={onCreated}
      />
    </QueryClientProvider>
  );
  const view = await render(tree());
  return () => view.rerender(tree());
}

const continueButton = () => screen.getByRole('button', { name: 'Continue' });
const press = async (label: string, times = 1) => {
  for (let i = 0; i < times; i += 1) await fireEvent.press(screen.getByLabelText(label));
};

beforeEach(() => {
  jest.clearAllMocks();
  mockFlags.stays = true;
  mockFlags.events = true;
  jest.mocked(serviceCharge).mockReset();
  useSignInPrompt.setState({ reason: null, pendingSave: null });
  createState({ phase: 'idle' });
  mockDb.hotelExtras.mockResolvedValue({
    breakfastOffered: 'included',
    breakfast: [],
    airportEnabled: false,
    airportPrices: {},
    airportFee: null,
  });
  mockDb.apartmentExtras.mockResolvedValue({
    airportEnabled: false,
    airportPrices: {},
    minimumStay: 3,
  });
  mockDb.eventQuestions.mockResolvedValue([]);
});

describe('stays', () => {
  it('continue disabled until dates chosen', async () => {
    given(HOTEL);
    await open('hotel', ROOM);
    expect(await screen.findByTestId('room-summary')).toHaveTextContent(/Deluxe king/);
    expect(continueButton()).toBeDisabled();
    expect(screen.getByTestId('select-estimate')).toHaveTextContent('Add your dates');

    await fireEvent.press(screen.getByTestId('dates-row'));
    await fireEvent.press(screen.getByTestId('day-2026-10-23'));
    await fireEvent.press(screen.getByTestId('day-2026-10-25'));
    await fireEvent.press(screen.getByRole('button', { name: 'Choose · 2 nights' }));

    expect(screen.getByTestId('select-estimate')).toHaveTextContent('2 nights · about ₦120,000');
    expect(continueButton()).toBeEnabled();
    await fireEvent.press(continueButton());
    expect(submit).toHaveBeenCalledTimes(1);
    expect(submit.mock.calls[0]?.[0]).toMatchObject({
      checkIn: '2026-10-23',
      checkOut: '2026-10-25',
      adults: 1,
      rateId: 'r1',
      guest: { name: 'Ada Obi', email: 'ada@example.com', phone: '0803 123 4567' },
    });
    expect(submit.mock.calls[0]?.[1]).toEqual({ title: 'Harbour Suites', roomTypeId: ROOM });
  });

  it('no rooms for the dates turns Continue off', async () => {
    jest.mocked(roomAvailability).mockResolvedValueOnce({
      ok: true,
      value: { totalRooms: 5, bookedCount: 5, freeRooms: 0, available: false },
    });
    given(HOTEL);
    await open('hotel', ROOM);
    await fireEvent.press(await screen.findByTestId('dates-row'));
    await fireEvent.press(screen.getByTestId('day-2026-10-23'));
    await fireEvent.press(screen.getByTestId('day-2026-10-24'));
    await fireEvent.press(screen.getByRole('button', { name: 'Choose · 1 night' }));
    expect(await screen.findByText('No rooms left for these dates')).toBeTruthy();
    expect(continueButton()).toBeDisabled();
  });

  it('min nights line shows for apartments', async () => {
    given(APARTMENT);
    await open('apartment');
    expect(await screen.findByTestId('min-nights')).toHaveTextContent('At least 3 nights');
  });

  it('apartments preview a promo as apartment and send its id (W3)', async () => {
    jest.mocked(validatePromo).mockResolvedValue({
      ok: true,
      value: {
        valid: true,
        code_id: 'c1',
        code: 'STAY10',
        discount_amount: 15000,
        discounted_total: 135000,
      },
    });
    given(APARTMENT);
    await open('apartment');
    await fireEvent.press(await screen.findByTestId('dates-row'));
    await fireEvent.press(screen.getByTestId('day-2026-10-23'));
    await fireEvent.press(screen.getByTestId('day-2026-10-26'));
    await fireEvent.press(screen.getByRole('button', { name: 'Choose · 3 nights' }));
    await fireEvent.press(screen.getByTestId('promo-open'));
    await fireEvent.changeText(screen.getByTestId('promo-input'), 'STAY10');
    await fireEvent.press(screen.getByTestId('promo-apply'));
    expect(await screen.findByTestId('promo-applied')).toBeTruthy();
    expect(jest.mocked(validatePromo).mock.calls[0]?.[1]).toEqual({
      code: 'STAY10',
      service_type: 'apartment',
      service_id: ID,
      amount: 150000,
    });
    await fireEvent.press(continueButton());
    expect(submit).toHaveBeenCalledTimes(1);
    expect(submit.mock.calls[0]?.[0]).toMatchObject({
      promo: { codeId: 'c1', discount: 15000 },
    });
  });

  it('refused dates_invalid shows the words', async () => {
    given(HOTEL);
    createState({
      phase: 'refused',
      words: 'Choose check-out after check-in, from today',
      field: 'dates',
    });
    await open('hotel', ROOM);
    expect(await screen.findByTestId('dates-error')).toHaveTextContent(
      'Choose check-out after check-in, from today',
    );
    expect(screen.queryByTestId('create-refused')).toBeNull();
  });

  it('unsure shows Check again', async () => {
    given(HOTEL);
    createState({ phase: 'unsure' });
    await open('hotel', ROOM);
    expect(await screen.findByText('Couldn’t confirm your booking')).toBeTruthy();
    expect(continueButton()).toBeDisabled();
    await fireEvent.press(screen.getByRole('button', { name: 'Check again' }));
    expect(checkAgain).toHaveBeenCalledTimes(1);
  });

  it('stays switch off renders not found', async () => {
    mockFlags.stays = false;
    given(HOTEL);
    await open('hotel', ROOM);
    expect(screen.getByTestId('listing-not-found')).toBeTruthy();
    expect(mockListing).not.toHaveBeenCalled();
  });

  it('a room type that is not this hotel’s is not found', async () => {
    given(HOTEL);
    await open('hotel', null);
    expect(screen.getByTestId('listing-not-found')).toBeTruthy();
  });

  it('created hands over the booking', async () => {
    given(HOTEL);
    createState({ phase: 'idle' }, { bookingId: 'b1' });
    await open('hotel', ROOM);
    await screen.findByTestId('room-summary');
    expect(onCreated).toHaveBeenCalledTimes(1);
    expect(onCreated).toHaveBeenCalledWith('b1', false);
  });
});

describe('events', () => {
  it('event steppers cap at 20 total and show Up to 20 tickets per booking', async () => {
    given(PAID);
    await open('event');
    expect(await screen.findByTestId('max-tickets')).toHaveTextContent(
      /Up to 20 tickets per booking/,
    );
    await press('Increase Regular', 15);
    await press('Increase VIP', 5);
    expect(screen.getByLabelText('Increase VIP')).toBeDisabled();
    expect(screen.getByLabelText('Increase Regular')).toBeDisabled();
    expect(screen.getByTestId('select-estimate')).toHaveTextContent('20 tickets₦200,000');
  });

  it('required question blocks continue with its message', async () => {
    const q: CustomQuestion = {
      id: 'q1',
      label: 'T-shirt size',
      type: 'text',
      options: [],
      required: true,
    };
    mockDb.eventQuestions.mockResolvedValue([q]);
    given(PAID);
    await open('event');
    await screen.findByTestId('questions');
    await press('Increase Regular');
    await fireEvent.press(continueButton());
    expect(screen.getByText('Answer this question')).toBeTruthy();
    expect(submit).not.toHaveBeenCalled();

    await fireEvent.changeText(screen.getByTestId('question-q1'), 'L');
    await fireEvent.press(continueButton());
    expect(submit).toHaveBeenCalledTimes(1);
    expect(submit.mock.calls[0]?.[0]).toMatchObject({ qty: { Regular: 1 }, answers: { q1: 'L' } });
  });

  it('free event shows Free and requires a name', async () => {
    given(FREE, '');
    await open('event');
    await screen.findByTestId('tickets');
    expect(screen.queryByTestId('promo-open')).toBeNull();
    await press('Increase Entry', 2);
    expect(screen.getByTestId('select-estimate')).toHaveTextContent('2 ticketsFree');
    await fireEvent.press(continueButton());
    expect(screen.getByText('Enter your name')).toBeTruthy();
    expect(submit).not.toHaveBeenCalled();

    await fireEvent.changeText(screen.getByTestId('guest-name'), 'Ada Obi');
    await fireEvent.press(continueButton());
    expect(submit).toHaveBeenCalledTimes(1);
    expect(submit.mock.calls[0]?.[1]).toMatchObject({ title: 'Afrobeats night', free: true });
  });

  it('a package-less event with an unreadable price blocks Continue and is never free (A7)', async () => {
    given(
      eventDetail.parse({
        id: ID,
        title: 'Afrobeats night',
        active: true,
        availability: 'available',
        event_date: '2026-11-07T00:00:00',
        event_time: '2026-11-07T18:00:00+00:00',
        price: 'TBA',
        ticket_packages: [],
      }),
    );
    await open('event');
    await screen.findByTestId('tickets');
    expect(screen.getByTestId('select-problem')).toHaveTextContent(
      'This event’s price isn’t available. Try again later or book on bookhushly.com.',
    );
    await fireEvent.press(continueButton());
    expect(submit).not.toHaveBeenCalled();
  });

  it('no tickets reads its words above Continue', async () => {
    given(PAID);
    await open('event');
    await screen.findByTestId('tickets');
    expect(screen.getByTestId('select-estimate')).toHaveTextContent(
      'Nothing chosen yetFrom ₦5,000',
    );
    await fireEvent.press(continueButton());
    expect(screen.getByTestId('select-problem')).toHaveTextContent('Choose at least one ticket');
    expect(submit).not.toHaveBeenCalled();
  });

  it('sold out reads Sold out with no stepper; low stock reads {n} left', async () => {
    given(
      event([
        { name: 'Regular', price: 5000, remaining: 0, total: 100 },
        { name: 'VIP', price: 25000, remaining: 4, total: 50 },
      ]),
    );
    await open('event');
    await screen.findByTestId('tickets');
    expect(screen.getByTestId('ticket-Regular')).toHaveTextContent(/Sold out/);
    expect(screen.queryByLabelText('Increase Regular')).toBeNull();
    expect(screen.getByTestId('ticket-VIP')).toHaveTextContent(/4 left/);
    // The sold-out ₦5,000 is nobody's starting price.
    expect(screen.getByTestId('select-estimate')).toHaveTextContent(/From ₦25,000/);
  });

  it('a type that sells out after it was chosen can still be taken off', async () => {
    given(PAID);
    const redraw = await open('event');
    await screen.findByTestId('tickets');
    await press('Increase Regular');
    await press('Increase VIP');
    given(
      event([
        { name: 'Regular', price: 5000, remaining: 100, total: 100 },
        { name: 'VIP', price: 25000, remaining: 0, total: 100 },
      ]),
    );
    await redraw();
    await press('Increase Regular');
    expect(screen.getByTestId('ticket-VIP')).toHaveTextContent(/Sold out/);
    expect(screen.getByLabelText('Increase VIP')).toBeDisabled();
    await press('Decrease VIP');
    expect(screen.getByTestId('select-estimate')).toHaveTextContent('2 tickets₦10,000');
    expect(screen.queryByLabelText('Decrease VIP')).toBeNull();
  });

  it('a type the organiser removed is not bought', async () => {
    given(PAID);
    const redraw = await open('event');
    await screen.findByTestId('tickets');
    await press('Increase VIP');
    given(event([{ name: 'Regular', price: 5000, remaining: 100, total: 100 }]));
    await redraw();
    await press('Increase Regular');
    await fireEvent.press(continueButton());
    expect(submit.mock.calls[0]?.[0]).toMatchObject({ qty: { Regular: 1 } });
    expect(submit.mock.calls[0]?.[0]).not.toHaveProperty('qty.VIP');
  });

  it('says each new count, and the limit when more is typed', async () => {
    const say = jest.spyOn(AccessibilityInfo, 'announceForAccessibility').mockImplementation();
    given(PAID);
    await open('event');
    await screen.findByTestId('tickets');
    await press('Increase Regular', 2);
    expect(say).toHaveBeenLastCalledWith('Regular, 2 chosen');
    await fireEvent.press(screen.getByTestId('count-Regular'));
    await fireEvent.changeText(screen.getByTestId('how-many-input'), '50');
    expect(say).toHaveBeenLastCalledWith('You can get up to 20');
    say.mockRestore();
  });

  it('a paid event hands over as paid', async () => {
    given(PAID);
    createState({ phase: 'idle' }, { bookingId: 'e1' });
    await open('event');
    await screen.findByTestId('tickets');
    expect(onCreated).toHaveBeenCalledWith('e1', false);
  });

  it('a paid event asks for no name; a free one does', async () => {
    given(PAID);
    await open('event');
    await screen.findByTestId('tickets');
    await press('Increase Regular');
    await fireEvent.press(screen.getByTestId('guest-edit'));
    expect(screen.queryByTestId('guest-name')).toBeNull();
    expect(screen.getByTestId('guest-email')).toBeTruthy();
  });

  it('their details are a summary until Edit, and stay open while they are changed', async () => {
    given(PAID);
    await open('event');
    expect(await screen.findByTestId('guest-summary')).toHaveTextContent(
      /Ada Obi.*ada@example\.com.*0803 123 4567/,
    );
    expect(screen.queryByTestId('guest-fields')).toBeNull();
    await fireEvent.press(screen.getByLabelText('Edit your details'));
    await fireEvent.changeText(screen.getByTestId('guest-email'), 'ada@');
    await fireEvent.changeText(screen.getByTestId('guest-email'), 'ada@work.ng');
    expect(screen.getByTestId('guest-email')).toHaveDisplayValue('ada@work.ng');
    await press('Increase Regular');
    await fireEvent.press(continueButton());
    expect(submit.mock.calls[0]?.[0]).toMatchObject({ guest: { email: 'ada@work.ng' } });
  });

  it('speaks to them, and their tickets gather at the top', async () => {
    given(PAID);
    await open('event');
    expect(await screen.findByText('How many of you are going, Ada?')).toBeTruthy();
    expect(screen.getByLabelText('No tickets chosen yet')).toBeTruthy();
    await press('Increase Regular', 2);
    await press('Increase VIP');
    expect(screen.getByLabelText('Your tickets so far: 3 tickets')).toBeTruthy();
    expect(screen.getAllByTestId('fan-ticket')).toHaveLength(3);
  });

  it('tapping the count takes a typed number, never past the most allowed', async () => {
    given(PAID);
    await open('event');
    await screen.findByTestId('tickets');
    await press('Increase VIP', 5);
    await fireEvent.press(screen.getByTestId('count-Regular'));
    await fireEvent.changeText(screen.getByTestId('how-many-input'), '12');
    expect(screen.getByTestId('how-many-total')).toHaveTextContent('₦60,000');
    await fireEvent.changeText(screen.getByTestId('how-many-input'), '200');
    expect(screen.getByTestId('how-many-max')).toHaveTextContent(/the most you can get/);
    await fireEvent.press(screen.getByRole('button', { name: 'Choose 15 tickets' }));
    expect(screen.getByTestId('select-estimate')).toHaveTextContent('20 tickets₦200,000');
  });

  it('closing How many keeps the count; the next opening starts from it', async () => {
    given(PAID);
    await open('event');
    await screen.findByTestId('tickets');
    await press('Increase Regular', 2);
    await fireEvent.press(screen.getByTestId('max-tickets'));
    await fireEvent.press(screen.getByRole('radio', { name: '10' }));
    await fireEvent.press(screen.getByLabelText('Close'));
    expect(screen.getByTestId('select-estimate')).toHaveTextContent('2 tickets₦10,000');
    await fireEvent.press(screen.getByTestId('count-Regular'));
    expect(screen.getByTestId('how-many-input')).toHaveDisplayValue('2');
  });

  it('a choice question is chips under its own heading, and its answer is sent', async () => {
    mockDb.eventQuestions.mockResolvedValue([
      {
        id: 'q1',
        label: 'How did you hear about it?',
        type: 'select',
        options: ['Instagram', 'A friend'],
        required: true,
      },
    ]);
    given(PAID);
    await open('event');
    expect(await screen.findByText('The organiser would like to know')).toBeTruthy();
    await press('Increase Regular');
    await fireEvent.press(continueButton());
    expect(screen.getByText('Answer this question')).toBeTruthy();
    // It may be off the screen: the footer says why Continue did nothing.
    expect(screen.getByTestId('select-problem')).toHaveTextContent(/organiser’s questions/);
    await fireEvent.press(screen.getByRole('radio', { name: 'A friend' }));
    await fireEvent.press(continueButton());
    expect(submit.mock.calls[0]?.[0]).toMatchObject({ answers: { q1: 'A friend' } });
  });

  it('a refusal re-reads the listing once for fresh stock (P11)', async () => {
    given(PAID);
    createState({ phase: 'refused', words: 'Not enough tickets left' });
    await open('event');
    await screen.findByTestId('tickets');
    expect(screen.getByTestId('create-refused')).toHaveTextContent('Not enough tickets left');
    expect(refetchListing).toHaveBeenCalledTimes(1);
  });

  it('a promo covering a paid order blocks Continue with its words', async () => {
    jest.mocked(validatePromo).mockResolvedValue({
      ok: true,
      value: {
        valid: true,
        code_id: 'c1',
        code: 'ALLFREE',
        discount_amount: 5000,
        discounted_total: 0,
      },
    });
    given(PAID);
    await open('event');
    await screen.findByTestId('tickets');
    await press('Increase Regular');
    await fireEvent.press(screen.getByTestId('promo-open'));
    await fireEvent.changeText(screen.getByTestId('promo-input'), 'ALLFREE');
    await fireEvent.press(screen.getByTestId('promo-apply'));
    expect(await screen.findByTestId('promo-applied')).toBeTruthy();
    // Still paid: the free route ignores promos (P19 amended).
    expect(screen.getByTestId('select-estimate')).toHaveTextContent('1 ticket₦5,000');
    expect(screen.getByTestId('select-problem')).toHaveTextContent(
      'This code makes your order free, which can’t be booked in the app yet. Remove the code or book on bookhushly.com.',
    );
    await fireEvent.press(continueButton());
    expect(submit).not.toHaveBeenCalled();

    await fireEvent.press(screen.getByTestId('promo-remove'));
    expect(screen.queryByTestId('select-problem')).toBeNull();
    await fireEvent.press(continueButton());
    expect(submit).toHaveBeenCalledTimes(1);
    expect(submit.mock.calls[0]?.[0]).toMatchObject({ promo: null });
    expect(submit.mock.calls[0]?.[1]).toMatchObject({ free: false });
  });

  it('a 429 keeps Continue off until the countdown ends', async () => {
    jest.useFakeTimers();
    try {
      given(PAID);
      createState({ phase: 'busy', waitSeconds: 2, words: 'Too many tries. Wait a moment' });
      await open('event');
      await screen.findByTestId('tickets');
      expect(screen.getByTestId('rate-limit-wait')).toHaveTextContent('You can try again in 0:02');
      expect(continueButton()).toBeDisabled();
      await act(async () => {
        await jest.advanceTimersByTimeAsync(2_100);
      });
      expect(continueButton()).toBeEnabled();
    } finally {
      jest.useRealTimers();
    }
  });

  it('events switch off renders not found', async () => {
    mockFlags.events = false;
    given(PAID);
    await open('event');
    expect(screen.getByTestId('listing-not-found')).toBeTruthy();
  });
});

describe('browsing without an account', () => {
  const refetch = jest.fn(() => Promise.resolve());
  const NO_PROFILE = { profile: null, loading: false, error: false, refetch };
  const PENDING = { profile: null, loading: true, error: false, refetch };
  const FAILED = { profile: null, loading: false, error: true, refetch };
  const READY = { profile: PROFILE, loading: false, error: false, refetch };
  let signedIn: ReturnType<typeof useProfile> = PENDING;

  function browsing(data: HotelListing | ApartmentListing | EventDetail) {
    mockListing.mockReturnValue({ data, error: false, apiError: null, refetch: refetchListing });
    signedIn = PENDING;
    mockProfile.mockImplementation((userId) => (userId === '' ? NO_PROFILE : signedIn));
  }

  /** Opens signed out, or as `startAs`; `user` re-renders the same tree as that person. */
  async function openAs(
    kind: 'hotel' | 'apartment' | 'event',
    roomTypeId: string | null = null,
    startAs = '',
  ) {
    const client = new QueryClient({
      defaultOptions: { queries: { retry: false, gcTime: Infinity } },
    });
    const ui = (userId: string, modePending = false) => (
      <QueryClientProvider client={client}>
        <SelectScreen
          kind={kind}
          listingId={ID}
          roomTypeId={roomTypeId}
          rateId={null}
          userId={userId}
          email={userId === '' ? '' : 'ada@example.com'}
          modePending={modePending}
          onBack={jest.fn()}
          onCreated={onCreated}
        />
      </QueryClientProvider>
    );
    const { rerender } = await render(ui(startAs));
    return {
      user: async (userId = 'u1', modePending = false) => {
        await rerender(ui(userId, modePending));
      },
    };
  }

  const pickDates = async (from: string, to: string, label: string) => {
    await fireEvent.press(await screen.findByTestId('dates-row'));
    await fireEvent.press(screen.getByTestId(`day-${from}`));
    await fireEvent.press(screen.getByTestId(`day-${to}`));
    await fireEvent.press(screen.getByRole('button', { name: label }));
  };
  const reason = () => useSignInPrompt.getState().reason;
  const skeleton = () => screen.queryByLabelText('Loading');
  const QUESTION: CustomQuestion = {
    id: 'q1',
    label: 'T-shirt size',
    type: 'text',
    options: [],
    required: true,
  };

  describe('signed out', () => {
    it('signed out: hides the contact fields and shows the total', async () => {
      browsing(HOTEL);
      await openAs('hotel', ROOM);
      await pickDates('2026-10-23', '2026-10-25', 'Choose · 2 nights');
      expect(screen.getByTestId('select-estimate')).toHaveTextContent('2 nights · about ₦120,000');
      expect(screen.queryByTestId('guest-fields')).toBeNull();
    });

    it('signed out: hides the contact fields on an event too, keeping its questions', async () => {
      mockDb.eventQuestions.mockResolvedValue([QUESTION]);
      browsing(PAID);
      await openAs('event');
      await screen.findByTestId('questions');
      await press('Increase Regular');
      expect(screen.getByTestId('select-estimate')).toHaveTextContent('1 ticket₦5,000');
      expect(screen.getByTestId('question-q1')).toBeTruthy();
      expect(screen.queryByTestId('guest-fields')).toBeNull();
    });

    it('signed out: Continue with dates missing shows the dates problem, not the sheet', async () => {
      browsing(HOTEL);
      await openAs('hotel', ROOM);
      await screen.findByTestId('room-summary');
      expect(screen.getByTestId('select-estimate')).toHaveTextContent('Add your dates');
      expect(continueButton()).toBeDisabled();
      await fireEvent.press(continueButton());
      expect(reason()).toBeNull();
    });

    it('signed out: Continue with no tickets says so, not the sheet', async () => {
      browsing(PAID);
      await openAs('event');
      await screen.findByTestId('tickets');
      await fireEvent.press(continueButton());
      expect(screen.getByTestId('select-problem')).toHaveTextContent('Choose at least one ticket');
      expect(reason()).toBeNull();
    });

    it('signed out: an unanswered organiser question is validated before the sheet', async () => {
      mockDb.eventQuestions.mockResolvedValue([QUESTION]);
      browsing(PAID);
      await openAs('event');
      await screen.findByTestId('questions');
      await press('Increase Regular');
      await fireEvent.press(continueButton());
      expect(screen.getByText('Answer this question')).toBeTruthy();
      expect(reason()).toBeNull();

      await fireEvent.changeText(screen.getByTestId('question-q1'), 'L');
      await fireEvent.press(continueButton());
      expect(reason()).toBe('book');
      expect(submit).not.toHaveBeenCalled();
    });

    it('signed out: valid Continue asks to sign in and creates nothing (hotel)', async () => {
      browsing(HOTEL);
      await openAs('hotel', ROOM);
      await pickDates('2026-10-23', '2026-10-25', 'Choose · 2 nights');
      await fireEvent.press(continueButton());
      expect(reason()).toBe('book');
      expect(submit).not.toHaveBeenCalled();
    });

    it('signed out: valid Continue asks to sign in and creates nothing (apartment)', async () => {
      browsing(APARTMENT);
      await openAs('apartment');
      await pickDates('2026-10-23', '2026-10-26', 'Choose · 3 nights');
      await fireEvent.press(continueButton());
      expect(reason()).toBe('book');
      expect(submit).not.toHaveBeenCalled();
    });

    it('signed out: valid Continue asks to sign in and creates nothing (paid event)', async () => {
      browsing(PAID);
      await openAs('event');
      await screen.findByTestId('tickets');
      await press('Increase Regular');
      await fireEvent.press(continueButton());
      expect(reason()).toBe('book');
      expect(submit).not.toHaveBeenCalled();
    });

    it('signed out: a free event asks first and registers nothing', async () => {
      browsing(FREE);
      await openAs('event');
      await screen.findByTestId('tickets');
      await press('Increase Entry');
      expect(screen.getByTestId('select-estimate')).toHaveTextContent('1 ticketFree');
      await fireEvent.press(continueButton());
      expect(reason()).toBe('book');
      expect(submit).not.toHaveBeenCalled();
    });

    it('signed out: a promo covering a paid order still blocks, with no sheet', async () => {
      jest.mocked(validatePromo).mockResolvedValue({
        ok: true,
        value: {
          valid: true,
          code_id: 'c1',
          code: 'ALLFREE',
          discount_amount: 5000,
          discounted_total: 0,
        },
      });
      browsing(PAID);
      await openAs('event');
      await screen.findByTestId('tickets');
      await press('Increase Regular');
      await fireEvent.press(screen.getByTestId('promo-open'));
      await fireEvent.changeText(screen.getByTestId('promo-input'), 'ALLFREE');
      await fireEvent.press(screen.getByTestId('promo-apply'));
      await screen.findByTestId('promo-applied');
      await fireEvent.press(continueButton());
      expect(reason()).toBeNull();
    });
  });

  describe('signed in while the mode lookup is still running', () => {
    const waitsForMode = () => {
      expect(continueButton()).toBeDisabled();
      expect(continueButton()).toBeBusy();
      expect(screen.getByTestId('select-estimate')).toHaveTextContent('Getting your details…');
    };

    it('a stay can’t be booked until it’s known to be a customer', async () => {
      browsing(HOTEL);
      signedIn = READY;
      const { user } = await openAs('hotel', ROOM);
      await pickDates('2026-10-23', '2026-10-25', 'Choose · 2 nights');

      await user('u1', true);
      waitsForMode();
      await fireEvent.press(continueButton());
      expect(submit).not.toHaveBeenCalled();
      expect(reason()).toBeNull();

      await user('u1', false);
      expect(continueButton()).toBeEnabled();
      await fireEvent.press(continueButton());
      expect(submit).toHaveBeenCalledTimes(1);
    });

    it('an event can’t be booked until it’s known to be a customer', async () => {
      browsing(PAID);
      signedIn = READY;
      const { user } = await openAs('event');
      await screen.findByTestId('tickets');
      await press('Increase Regular');

      await user('u1', true);
      waitsForMode();
      await fireEvent.press(continueButton());
      expect(submit).not.toHaveBeenCalled();

      await user('u1', false);
      expect(continueButton()).toBeEnabled();
    });
  });

  describe('the footer total', () => {
    const percent = (value: number) => ({
      ok: true as const,
      value: {
        charge: { charge_type: 'percentage', charge_value: value, enabled: true, label: null },
      },
    });
    const estimateIs = (text: string) =>
      waitFor(() => {
        expect(screen.getByTestId('select-estimate')).toHaveTextContent(text);
      });
    const applyPromo = async (discount: number, total: number) => {
      jest.mocked(validatePromo).mockResolvedValueOnce({
        ok: true,
        value: {
          valid: true,
          code_id: 'c1',
          code: 'SAVE',
          discount_amount: discount,
          discounted_total: total,
        },
      });
      await fireEvent.press(screen.getByTestId('promo-open'));
      await fireEvent.changeText(screen.getByTestId('promo-input'), 'SAVE');
      await fireEvent.press(screen.getByTestId('promo-apply'));
      await screen.findByTestId('promo-applied');
    };

    it('hotel: adds the service charge', async () => {
      jest.mocked(serviceCharge).mockResolvedValue(percent(10));
      browsing(HOTEL);
      await openAs('hotel', ROOM);
      await pickDates('2026-10-23', '2026-10-25', 'Choose · 2 nights');
      await estimateIs('2 nights · about ₦132,000');
      expect(serviceCharge).toHaveBeenCalledWith(expect.anything(), 'hotel');
    });

    it('apartment: takes off the promo, then adds the charge on what is left', async () => {
      jest.mocked(serviceCharge).mockResolvedValue(percent(10));
      browsing(APARTMENT);
      await openAs('apartment');
      await pickDates('2026-10-23', '2026-10-26', 'Choose · 3 nights');
      await applyPromo(15000, 135000);
      await estimateIs('3 nights · about ₦148,500');
      expect(serviceCharge).toHaveBeenCalledWith(expect.anything(), 'apartment');
    });

    it('event: takes off the promo, then adds the charge on what is left', async () => {
      jest.mocked(serviceCharge).mockResolvedValue(percent(10));
      browsing(PAID);
      await openAs('event');
      await screen.findByTestId('tickets');
      await press('Increase Regular');
      await applyPromo(1000, 4000);
      await estimateIs('1 ticket₦4,400');
      expect(serviceCharge).toHaveBeenCalledWith(expect.anything(), 'event');
    });

    it('a free event stays Free, with no charge words', async () => {
      jest.mocked(serviceCharge).mockResolvedValue(percent(10));
      browsing(FREE);
      await openAs('event');
      await screen.findByTestId('tickets');
      await press('Increase Entry');
      await estimateIs('1 ticketFree');
      expect(screen.queryByTestId('charge-checking')).toBeNull();
      expect(screen.queryByTestId('charge-unknown')).toBeNull();
    });

    it('stays add priced extras, and say the figure is an estimate', async () => {
      jest.mocked(serviceCharge).mockResolvedValue(percent(10));
      mockDb.hotelExtras.mockResolvedValue({
        breakfastOffered: 'paid',
        breakfast: [{ id: 'b1', name: 'Continental', pricePerPerson: 5000 }],
        airportEnabled: false,
        airportPrices: {},
        airportFee: null,
      });
      browsing(HOTEL);
      await openAs('hotel', ROOM);
      await pickDates('2026-10-23', '2026-10-25', 'Choose · 2 nights');
      await estimateIs('2 nights · about ₦132,000');
      await press('Increase Continental');
      await estimateIs('2 nights · about ₦137,500');
    });

    it('apartment: the refundable deposit is part of the estimate', async () => {
      jest.mocked(serviceCharge).mockResolvedValue(percent(10));
      browsing({ ...APARTMENT, apartment: { ...APARTMENT.apartment, caution_deposit: 20000 } });
      await openAs('apartment');
      await pickDates('2026-10-23', '2026-10-26', 'Choose · 3 nights');
      await estimateIs('3 nights · about ₦187,000');
    });

    // The server prices apartments with weekly/monthly bundles or date rules (web pricing-core),
    // so the estimate does too.
    it('apartment: a week is priced at the weekly price', async () => {
      jest.mocked(serviceCharge).mockResolvedValue(percent(10));
      browsing({ ...APARTMENT, apartment: { ...APARTMENT.apartment, price_per_week: 300000 } });
      await openAs('apartment');
      await pickDates('2026-10-23', '2026-10-30', 'Choose · 7 nights');
      await estimateIs('7 nights · about ₦330,000');
    });

    it('apartment: a night inside a date rule is priced by the rule', async () => {
      jest.mocked(serviceCharge).mockResolvedValue(percent(10));
      browsing({
        ...APARTMENT,
        rules: [
          pricingRule.parse({
            id: 'p1',
            label: 'Festive',
            start_date: '2026-10-24',
            end_date: '2026-10-24',
            price_per_night: 80000,
          }),
        ],
      });
      await openAs('apartment');
      await pickDates('2026-10-23', '2026-10-26', 'Choose · 3 nights');
      await estimateIs('3 nights · about ₦198,000');
    });

    it.each([
      ['hotel', HOTEL, ROOM, '2 nights · about ₦120,000'],
      ['event', PAID, null, '1 ticket₦5,000'],
    ] as const)(
      '%s: a failed charge read says so beside the total',
      async (kind, data, room, line) => {
        jest.mocked(serviceCharge).mockResolvedValue({ ok: false, error: { kind: 'network' } });
        browsing(data);
        await openAs(kind, room);
        if (kind === 'hotel') await pickDates('2026-10-23', '2026-10-25', 'Choose · 2 nights');
        else {
          await screen.findByTestId('tickets');
          await press('Increase Regular');
        }
        expect(await screen.findByTestId('charge-unknown')).toHaveTextContent(
          'plus any service charge shown on Paystack',
        );
        expect(screen.getByTestId('select-estimate')).toHaveTextContent(line);
        expect(screen.queryByTestId('charge-checking')).toBeNull();
      },
    );

    it('a charge still being read says so', async () => {
      jest.mocked(serviceCharge).mockReturnValue(new Promise(() => undefined));
      browsing(PAID);
      await openAs('event');
      await screen.findByTestId('tickets');
      await press('Increase Regular');
      expect(screen.getByTestId('charge-checking')).toHaveTextContent(
        'Checking the service charge…',
      );
      expect(screen.getByTestId('select-estimate')).toHaveTextContent('1 ticket₦5,000');
    });

    it('nothing chosen yet: no charge words', async () => {
      jest.mocked(serviceCharge).mockResolvedValue({ ok: false, error: { kind: 'network' } });
      browsing(HOTEL);
      await openAs('hotel', ROOM);
      await screen.findByTestId('dates-row');
      expect(screen.queryByTestId('charge-unknown')).toBeNull();
      expect(screen.queryByTestId('charge-checking')).toBeNull();
    });
  });

  describe('after signing in on Select', () => {
    const WORDS = 'You’re signed in. Check your details, then continue.';
    let announced: jest.SpyInstance;
    beforeEach(() => {
      announced = jest.spyOn(AccessibilityInfo, 'announceForAccessibility');
    });
    afterEach(() => {
      announced.mockRestore();
    });

    it('a stay says what happened, above the fields, and announces it once', async () => {
      browsing(HOTEL);
      const { user } = await openAs('hotel', ROOM);
      expect(screen.queryByText(WORDS)).toBeNull();
      await user();
      expect(screen.queryByText(WORDS)).toBeNull();
      expect(announced).not.toHaveBeenCalled();
      signedIn = READY;
      await user();
      expect(screen.getByText(WORDS)).toBeTruthy();
      await user();
      expect(announced.mock.calls.filter(([m]) => m === WORDS)).toHaveLength(1);
    });

    it('an event says what happened and announces it', async () => {
      browsing(PAID);
      const { user } = await openAs('event');
      await screen.findByTestId('tickets');
      signedIn = READY;
      await user();
      expect(screen.getByText(WORDS)).toBeTruthy();
      expect(announced).toHaveBeenCalledWith(WORDS);
    });

    it('someone signed in from the start is told nothing', async () => {
      browsing(HOTEL);
      signedIn = READY;
      await openAs('hotel', ROOM, 'u1');
      await screen.findByTestId('guest-fields');
      expect(screen.queryByText(WORDS)).toBeNull();
      expect(announced).not.toHaveBeenCalledWith(WORDS);
    });
  });

  describe('a user appears', () => {
    it('keeps the selection when a user appears (hotel)', async () => {
      browsing(HOTEL);
      const { user } = await openAs('hotel', ROOM);
      await pickDates('2026-10-23', '2026-10-25', 'Choose · 2 nights');

      await user();
      expect(skeleton()).toBeNull();
      // Pending: no fields yet, and Continue waits for them and says why.
      expect(screen.getByTestId('select-estimate')).toHaveTextContent('Getting your details…');
      expect(screen.queryByTestId('guest-fields')).toBeNull();
      expect(continueButton()).toBeDisabled();
      expect(continueButton()).toBeBusy();
      expect(submit).not.toHaveBeenCalled();

      signedIn = READY;
      await user();
      expect(screen.getByTestId('select-estimate')).toHaveTextContent('2 nights · about ₦120,000');
      expect(continueButton()).not.toBeBusy();
    });

    it('keeps the selection when a user appears (event)', async () => {
      browsing(PAID);
      const { user } = await openAs('event');
      await screen.findByTestId('tickets');
      await press('Increase Regular', 2);

      await user();
      expect(skeleton()).toBeNull();
      expect(screen.getByTestId('select-estimate')).toHaveTextContent('Getting your details…');
      expect(continueButton()).toBeDisabled();
      expect(continueButton()).toBeBusy();

      signedIn = READY;
      await user();
      expect(screen.getByTestId('select-estimate')).toHaveTextContent('2 tickets₦10,000');
    });

    it('fills contact fields from the profile after sign-in (hotel)', async () => {
      browsing(HOTEL);
      const { user } = await openAs('hotel', ROOM);
      await pickDates('2026-10-23', '2026-10-25', 'Choose · 2 nights');
      await fireEvent.press(continueButton());
      await user();
      signedIn = READY;
      await user();

      expect(screen.getByTestId('guest-name')).toHaveDisplayValue('Ada Obi');
      expect(screen.getByTestId('guest-email')).toHaveDisplayValue('ada@example.com');
      expect(screen.getByTestId('guest-phone')).toHaveDisplayValue('0803 123 4567');
      // Never auto-submitted: the person taps Continue again.
      expect(submit).not.toHaveBeenCalled();
      await fireEvent.press(continueButton());
      expect(submit).toHaveBeenCalledTimes(1);
      expect(submit.mock.calls[0]?.[0]).toMatchObject({
        checkIn: '2026-10-23',
        checkOut: '2026-10-25',
        guest: { name: 'Ada Obi', email: 'ada@example.com', phone: '0803 123 4567' },
      });
    });

    it('fills contact fields at once when the profile is already cached', async () => {
      browsing(PAID);
      signedIn = READY;
      const { user } = await openAs('event');
      await screen.findByTestId('tickets');
      await press('Increase Regular');
      await user();
      expect(screen.getByTestId('guest-summary')).toHaveTextContent(/ada@example\.com/);
      await fireEvent.press(continueButton());
      expect(submit.mock.calls[0]?.[0]).toMatchObject({ qty: { Regular: 1 } });
    });

    it('a profile with gaps shows no errors until the next Continue', async () => {
      browsing(HOTEL);
      const { user } = await openAs('hotel', ROOM);
      await pickDates('2026-10-23', '2026-10-25', 'Choose · 2 nights');
      await fireEvent.press(continueButton());
      signedIn = { ...READY, profile: { ...PROFILE, phone: null } };
      await user();

      expect(screen.getByTestId('guest-phone')).toHaveDisplayValue('');
      expect(screen.queryByText('Enter a Nigerian number, like 0803 123 4567')).toBeNull();
      await fireEvent.press(continueButton());
      expect(screen.getByText('Enter a Nigerian number, like 0803 123 4567')).toBeTruthy();
      expect(submit).not.toHaveBeenCalled();
    });

    it('profile read failure after sign-in: fields empty and editable, selection kept', async () => {
      browsing(HOTEL);
      const { user } = await openAs('hotel', ROOM);
      await pickDates('2026-10-23', '2026-10-25', 'Choose · 2 nights');
      await fireEvent.press(continueButton());
      await user();
      signedIn = FAILED;
      await user();

      expect(screen.getByTestId('select-estimate')).toHaveTextContent('2 nights · about ₦120,000');
      expect(screen.getByTestId('guest-name')).toHaveDisplayValue('');
      expect(screen.getByTestId('guest-phone')).toHaveDisplayValue('');
      // The signed-in email is the fallback when the profile has none, as for anyone signed in.
      expect(screen.getByTestId('guest-email')).toHaveDisplayValue('ada@example.com');

      await fireEvent.press(continueButton());
      expect(screen.getByText('Enter your name')).toBeTruthy();
      expect(submit).not.toHaveBeenCalled();

      await fireEvent.changeText(screen.getByTestId('guest-name'), 'Ada Obi');
      await fireEvent.changeText(screen.getByTestId('guest-phone'), '0803 123 4567');
      await fireEvent.press(continueButton());
      expect(submit).toHaveBeenCalledTimes(1);
      expect(submit.mock.calls[0]?.[0]).toMatchObject({
        checkIn: '2026-10-23',
        guest: { name: 'Ada Obi', phone: '0803 123 4567' },
      });
    });

    it('a failed profile refetching keeps the fields up and what was typed', async () => {
      browsing(HOTEL);
      const { user } = await openAs('hotel', ROOM);
      await pickDates('2026-10-23', '2026-10-25', 'Choose · 2 nights');
      signedIn = FAILED;
      await user();
      await fireEvent.changeText(screen.getByTestId('guest-name'), 'Typed Name');

      // TanStack goes back to pending when a query with no data refetches.
      signedIn = PENDING;
      await user();
      expect(screen.getByTestId('guest-name')).toHaveDisplayValue('Typed Name');
      expect(continueButton()).toBeEnabled();

      signedIn = READY;
      await user();
      expect(screen.getByTestId('guest-name')).toHaveDisplayValue('Typed Name');
    });

    it('signed in from the start: a failed profile refetching keeps the live form', async () => {
      browsing(HOTEL);
      signedIn = FAILED;
      const { user } = await openAs('hotel', ROOM, 'u1');
      await pickDates('2026-10-23', '2026-10-25', 'Choose · 2 nights');

      // TanStack goes back to pending when a query with no data refetches. Unmounting here would
      // also lose useCreateBooking's guards against a second booking.
      signedIn = PENDING;
      await user();
      expect(skeleton()).toBeNull();
      expect(screen.getByTestId('select-estimate')).toHaveTextContent('2 nights · about ₦120,000');
    });

    it('a profile with gaps shows no event errors until the next Continue', async () => {
      browsing(PAID);
      const { user } = await openAs('event');
      await screen.findByTestId('tickets');
      await press('Increase Regular');
      await fireEvent.press(continueButton());
      expect(reason()).toBe('book');
      signedIn = { ...READY, profile: { ...PROFILE, phone: null } };
      await user();

      expect(screen.getByTestId('guest-phone')).toHaveDisplayValue('');
      expect(screen.queryByText('Enter a Nigerian number, like 0803 123 4567')).toBeNull();
      await fireEvent.press(continueButton());
      expect(screen.getByText('Enter a Nigerian number, like 0803 123 4567')).toBeTruthy();
      expect(submit).not.toHaveBeenCalled();
    });

    it('a failed profile refetching keeps an event’s fields up and what was typed', async () => {
      browsing(PAID);
      const { user } = await openAs('event');
      await screen.findByTestId('tickets');
      await press('Increase Regular');
      signedIn = FAILED;
      await user();
      await fireEvent.changeText(screen.getByTestId('guest-phone'), '0803 123 4567');

      signedIn = PENDING;
      await user();
      expect(screen.getByTestId('guest-phone')).toHaveDisplayValue('0803 123 4567');
      expect(continueButton()).toBeEnabled();

      signedIn = { ...READY, profile: { ...PROFILE, phone: '+2348099999999' } };
      await user();
      expect(screen.getByTestId('guest-phone')).toHaveDisplayValue('0803 123 4567');
      await fireEvent.press(continueButton());
      expect(submit.mock.calls[0]?.[0]).toMatchObject({
        qty: { Regular: 1 },
        guest: { phone: '0803 123 4567' },
      });
    });

    it('a free event after sign-in validates the name as usual', async () => {
      browsing(FREE);
      const { user } = await openAs('event');
      await screen.findByTestId('tickets');
      await press('Increase Entry');
      signedIn = FAILED;
      await user();
      await fireEvent.press(continueButton());
      expect(screen.getByText('Enter your name')).toBeTruthy();
      expect(submit).not.toHaveBeenCalled();
    });

    it('already signed in: skeleton then form, as today', async () => {
      browsing(HOTEL);
      const { user } = await openAs('hotel', ROOM, 'u1');
      expect(skeleton()).toBeTruthy();
      expect(screen.queryByTestId('select-continue')).toBeNull();

      signedIn = READY;
      await user();
      expect(await screen.findByTestId('guest-fields')).toBeTruthy();
      expect(skeleton()).toBeNull();
      expect(screen.getByTestId('guest-name')).toHaveDisplayValue('Ada Obi');
    });

    it('rechecks an applied promo once when a user appears', async () => {
      const promoMock = jest.mocked(validatePromo);
      promoMock.mockResolvedValue({
        ok: true,
        value: {
          valid: true,
          code_id: 'c1',
          code: 'STAY10',
          discount_amount: 15000,
          discounted_total: 135000,
        },
      });
      browsing(APARTMENT);
      const { user } = await openAs('apartment');
      await pickDates('2026-10-23', '2026-10-26', 'Choose · 3 nights');
      await fireEvent.press(screen.getByTestId('promo-open'));
      await fireEvent.changeText(screen.getByTestId('promo-input'), 'STAY10');
      await fireEvent.press(screen.getByTestId('promo-apply'));
      await screen.findByTestId('promo-applied');
      expect(promoMock).toHaveBeenCalledTimes(1);

      await user();
      signedIn = READY;
      await user();
      await user();
      expect(promoMock).toHaveBeenCalledTimes(2);
      expect(promoMock.mock.calls[1]?.[1]).toEqual({
        code: 'STAY10',
        service_type: 'apartment',
        service_id: ID,
        amount: 150000,
      });
      expect(await screen.findByTestId('promo-applied')).toBeTruthy();
      await fireEvent.press(continueButton());
      expect(submit.mock.calls[0]?.[0]).toMatchObject({ promo: { codeId: 'c1', discount: 15000 } });
    });

    it('a code refused at the recheck leaves the booking without it, in the server’s words', async () => {
      const promoMock = jest.mocked(validatePromo);
      promoMock.mockResolvedValueOnce({
        ok: true,
        value: {
          valid: true,
          code_id: 'c1',
          code: 'ONCE',
          discount_amount: 1000,
          discounted_total: 4000,
        },
      });
      promoMock.mockResolvedValueOnce({
        ok: true,
        value: { valid: false, error: 'This code has been used up' },
      });
      browsing(PAID);
      signedIn = READY;
      const { user } = await openAs('event');
      await screen.findByTestId('tickets');
      await press('Increase Regular');
      await fireEvent.press(screen.getByTestId('promo-open'));
      await fireEvent.changeText(screen.getByTestId('promo-input'), 'ONCE');
      await fireEvent.press(screen.getByTestId('promo-apply'));
      await screen.findByTestId('promo-applied');

      await user();
      expect(await screen.findByText('This code has been used up')).toBeTruthy();
      expect(screen.queryByTestId('promo-applied')).toBeNull();
      await fireEvent.press(continueButton());
      expect(submit).toHaveBeenCalledTimes(1);
      expect(submit.mock.calls[0]?.[0]).toMatchObject({ qty: { Regular: 1 }, promo: null });
    });

    it('Continue waits while the recheck is running, so the code is never dropped', async () => {
      const promoMock = jest.mocked(validatePromo);
      const applied = {
        ok: true as const,
        value: {
          valid: true as const,
          code_id: 'c1',
          code: 'STAY10',
          discount_amount: 15000,
          discounted_total: 135000,
        },
      };
      promoMock.mockResolvedValueOnce(applied);
      let answer: (r: typeof applied) => void = () => undefined;
      promoMock.mockReturnValueOnce(
        new Promise((resolve) => {
          answer = resolve;
        }),
      );
      browsing(APARTMENT);
      signedIn = READY;
      const { user } = await openAs('apartment');
      await pickDates('2026-10-23', '2026-10-26', 'Choose · 3 nights');
      await fireEvent.press(screen.getByTestId('promo-open'));
      await fireEvent.changeText(screen.getByTestId('promo-input'), 'STAY10');
      await fireEvent.press(screen.getByTestId('promo-apply'));
      await screen.findByTestId('promo-applied');

      await user();
      expect(continueButton()).toBeDisabled();
      expect(screen.getByTestId('select-estimate')).toHaveTextContent('Getting your details…');
      await act(async () => {
        answer(applied);
        await Promise.resolve();
      });
      expect(continueButton()).toBeEnabled();
      expect(screen.getByTestId('select-estimate')).toHaveTextContent('3 nights · about ₦135,000');
    });
  });
});
