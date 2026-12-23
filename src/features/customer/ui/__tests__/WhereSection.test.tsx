import { fireEvent, render, screen } from '@testing-library/react-native';
import { Linking } from 'react-native';

import { useGeocode } from '@/features/customer/hooks/useGeocode';
import { WhereSection } from '@/features/customer/ui/WhereSection';

jest.mock('@/features/customer/hooks/useGeocode', () => ({ useGeocode: jest.fn() }));
const mockGeocode = jest.mocked(useGeocode);

const props = { place: 'Ikeja, Lagos', query: '12 Marina Rd, Ikeja, Lagos' };

afterEach(() => {
  jest.restoreAllMocks();
});

it('shows a still map with a pin that opens Maps as a whole', async () => {
  const open = jest.spyOn(Linking, 'openURL').mockResolvedValue(true);
  mockGeocode.mockReturnValue({ point: { latitude: 6.6, longitude: 3.35 }, pending: false });
  await render(<WhereSection {...props} />);
  // The map itself is hidden from screen readers; the link over it is what's spoken.
  const hidden = { includeHiddenElements: true };
  expect(screen.getByTestId('map-view', hidden)).toHaveProp('scrollEnabled', false);
  expect(screen.getByTestId('map-view', hidden)).toHaveProp('zoomEnabled', false);
  expect(screen.getByTestId('map-marker', hidden)).toHaveProp('coordinate', {
    latitude: 6.6,
    longitude: 3.35,
  });
  expect(screen.getByText('12 Marina Rd, Ikeja, Lagos')).toBeTruthy();
  await fireEvent.press(screen.getByRole('link', { name: 'Ikeja, Lagos, open in Maps' }));
  expect(open).toHaveBeenCalledWith(expect.stringContaining('12%20Marina%20Rd'));
});

it('shows the address row while the address is looked up', async () => {
  mockGeocode.mockReturnValue({ point: null, pending: true });
  await render(<WhereSection {...props} />);
  expect(screen.queryByTestId('map-view', { includeHiddenElements: true })).toBeNull();
  expect(screen.getByText('Open in Maps')).toBeTruthy();
});

it('falls back to the address row with no point (Android, no match, failed lookup)', async () => {
  mockGeocode.mockReturnValue({ point: null, pending: false });
  await render(<WhereSection {...props} />);
  expect(screen.queryByTestId('map-view', { includeHiddenElements: true })).toBeNull();
  expect(screen.getByRole('link', { name: 'Ikeja, Lagos, open in Maps' })).toBeTruthy();
  expect(screen.getByText('Open in Maps')).toBeTruthy();
});

// Apple's map reports no tile failure to JS, so a map that draws no tiles would leave only a grey
// grid. The address and a plain "Open in Maps" link always sit under it (2026-12-23).
it('keeps the address and an Open in Maps link under the map', async () => {
  const open = jest.spyOn(Linking, 'openURL').mockResolvedValue(true);
  mockGeocode.mockReturnValue({ point: { latitude: 9.08, longitude: 7.49 }, pending: false });
  await render(<WhereSection {...props} />);
  expect(screen.getByText('12 Marina Rd, Ikeja, Lagos')).toBeTruthy();
  await fireEvent.press(screen.getByText('Open in Maps'));
  expect(open).toHaveBeenCalledWith(expect.stringContaining('12%20Marina%20Rd'));
});
