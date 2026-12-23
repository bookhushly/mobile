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

// A match outside Nigeria is the geocoder guessing (every listing is in Nigeria): the map would
// open on the wrong place, or on empty sea at 0,0. The address row shows instead (2026-12-23).
it('is null for a match outside Nigeria or at 0,0', async () => {
  mockGeocode.mockResolvedValue([{ latitude: 0, longitude: 0 }]);
  await expect(geocodeAddress('22 Aguiyi Ironsi Street, Maitama, Abuja, FCT')).resolves.toBeNull();
  mockGeocode.mockResolvedValue([{ latitude: 38.9, longitude: -77.0 }]);
  await expect(geocodeAddress('22 Aguiyi Ironsi Street, Maitama, Abuja, FCT')).resolves.toBeNull();
});

it('keeps a match in Abuja', async () => {
  mockGeocode.mockResolvedValue([{ latitude: 9.0866, longitude: 7.4938 }]);
  await expect(geocodeAddress('22 Aguiyi Ironsi Street, Maitama, Abuja, FCT')).resolves.toEqual({
    latitude: 9.0866,
    longitude: 7.4938,
  });
});

it('is null for a match that is not a number', async () => {
  mockGeocode.mockResolvedValue([{ latitude: Number.NaN, longitude: 7.49 }]);
  await expect(geocodeAddress('somewhere')).resolves.toBeNull();
});
