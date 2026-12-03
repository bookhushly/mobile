import * as Location from 'expo-location';
import { Platform } from 'react-native';

import { geocodeAddress } from '@/shared/platform/geocode';

const mockGeocode = jest.mocked(Location.geocodeAsync);

afterEach(() => {
  Platform.OS = 'ios';
  mockGeocode.mockReset();
});

it('returns the first match on iOS', async () => {
  mockGeocode.mockResolvedValue([{ latitude: 6.6, longitude: 3.35 }]);
  await expect(geocodeAddress('12 Marina Rd')).resolves.toEqual({ latitude: 6.6, longitude: 3.35 });
});

it('is null with no match or for an empty address', async () => {
  mockGeocode.mockResolvedValue([]);
  await expect(geocodeAddress('nowhere')).resolves.toBeNull();
  await expect(geocodeAddress('  ')).resolves.toBeNull();
});

it('throws on a failed lookup, so it is never kept as "no match"', async () => {
  mockGeocode.mockRejectedValue(new Error('network'));
  await expect(geocodeAddress('12 Marina Rd')).rejects.toThrow('network');
});

it('never geocodes on Android (needs permission and a Google key)', async () => {
  Platform.OS = 'android';
  await expect(geocodeAddress('12 Marina Rd')).resolves.toBeNull();
  expect(mockGeocode).not.toHaveBeenCalled();
});
