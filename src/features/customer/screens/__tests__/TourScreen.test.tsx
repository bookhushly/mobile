import { act, cleanup, fireEvent, render, screen } from '@testing-library/react-native';

import { TourScreen } from '@/features/customer/screens/TourScreen';

const mockSwitches = { events: false };
jest.mock('@/shared/config/features', () => ({
  get CHECKOUT_EVENTS_ENABLED() {
    return mockSwitches.events;
  },
}));

// Fake timers: the pager FlatList's batching timer must never fire after a test (outside act()).
// Each test unmounts and flushes its pending timers before the next one starts.
beforeEach(() => {
  jest.useFakeTimers();
  mockSwitches.events = false;
});

afterEach(async () => {
  await cleanup();
  // Flushed inside act() (never cleared: React's scheduler has timers in the queue too).
  await act(async () => {
    await jest.runOnlyPendingTimersAsync();
  });
  jest.useRealTimers();
});

it('walks three pages to Get started', async () => {
  const onDone = jest.fn();
  await render(<TourScreen onDone={onDone} />);
  expect(screen.getByText('Find your place')).toBeTruthy();
  expect(screen.getByLabelText('Page 1 of 3')).toBeTruthy();
  await fireEvent.press(screen.getByRole('button', { name: 'Next' }));
  expect(screen.getByLabelText('Page 2 of 3')).toBeTruthy();
  await fireEvent.press(screen.getByRole('button', { name: 'Next' }));
  expect(screen.getByLabelText('Page 3 of 3')).toBeTruthy();
  await fireEvent.press(screen.getByRole('button', { name: 'Get started' }));
  expect(onDone).toHaveBeenCalledTimes(1);
});

it('back returns to the previous page', async () => {
  await render(<TourScreen onDone={jest.fn()} />);
  expect(screen.queryByRole('button', { name: 'Back' })).toBeNull();
  await fireEvent.press(screen.getByRole('button', { name: 'Next' }));
  await fireEvent.press(screen.getByRole('button', { name: 'Back' }));
  expect(screen.getByLabelText('Page 1 of 3')).toBeTruthy();
});

it('swiping sets the page from the scroll offset', async () => {
  await render(<TourScreen onDone={jest.fn()} />);
  const list = screen.getByTestId('tour-pager');
  await fireEvent(list, 'layout', { nativeEvent: { layout: { width: 300, height: 400 } } });
  await fireEvent(list, 'momentumScrollEnd', { nativeEvent: { contentOffset: { x: 600 } } });
  expect(screen.getByLabelText('Page 3 of 3')).toBeTruthy();
  expect(screen.getByRole('button', { name: 'Get started' })).toBeTruthy();
});

it('skip ends the tour', async () => {
  const onDone = jest.fn();
  await render(<TourScreen onDone={onDone} />);
  await fireEvent.press(screen.getByRole('button', { name: 'Skip' }));
  expect(onDone).toHaveBeenCalled();
});

it('shows a panel of app pieces over each headline, hidden from screen readers', async () => {
  await render(<TourScreen onDone={jest.fn()} />);
  for (const name of ['find', 'pay', 'showUp']) {
    // Decorative: the headline and text below say the same thing.
    expect(screen.queryByTestId(`tour-scene-${name}`)).toBeNull();
    expect(screen.getByTestId(`tour-scene-${name}`, { includeHiddenElements: true })).toBeTruthy();
  }
  for (const h of ['Find your place', 'Pay in naira', 'Show up'])
    expect(screen.getByRole('header', { name: h, includeHiddenElements: true })).toBeTruthy();
});

// UX review 2026-11-17: a screen reader moving into the next page's text would scroll the pager
// without the dots or Next knowing, so only the page on screen is readable.
it('only the page on screen is readable by a screen reader', async () => {
  await render(<TourScreen onDone={jest.fn()} />);
  expect(screen.getByRole('header', { name: 'Find your place' })).toBeTruthy();
  expect(screen.queryByRole('header', { name: 'Pay in naira' })).toBeNull();
  await fireEvent.press(screen.getByRole('button', { name: 'Next' }));
  expect(screen.getByRole('header', { name: 'Pay in naira' })).toBeTruthy();
  expect(screen.queryByRole('header', { name: 'Find your place' })).toBeNull();
});

it('says booking and payment happen in the app too once events checkout is on (P2)', async () => {
  mockSwitches.events = true;
  await render(<TourScreen onDone={jest.fn()} />);
  expect(
    screen.getByText(
      'Book and pay in the app or on bookhushly.com. You see the full price before you pay.',
      { includeHiddenElements: true },
    ),
  ).toBeTruthy();
  expect(screen.queryByText(/For now/)).toBeNull();
});

it('says payment happens on bookhushly.com for now (D15)', async () => {
  await render(<TourScreen onDone={jest.fn()} />);
  expect(
    screen.getByText(/book and pay on bookhushly\.com/, { includeHiddenElements: true }),
  ).toBeTruthy();
  expect(screen.queryByText(/crypto/)).toBeNull();
});

// The tour's Lekki two-bed showed ₦120,000 a night while the sample apartment (and Explore) say
// ₦65,000 (2026-12-23): the illustration's figures match what the app shows elsewhere.
it('prices the tour’s stays as Explore does', async () => {
  await render(<TourScreen onDone={jest.fn()} />);
  const scene = screen.getByTestId('tour-scene-find', { includeHiddenElements: true });
  expect(scene).toHaveTextContent(/₦85,000/);
  expect(scene).toHaveTextContent(/₦65,000/);
  expect(scene).not.toHaveTextContent(/₦120,000/);
});
